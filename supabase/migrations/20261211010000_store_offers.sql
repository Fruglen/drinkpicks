-- Store offers (Glen, December 10): licensed liquor stores see party drink lists in their city and
-- send an offer. The host and the guests bringing drinks read the offers, chat with a store in the
-- app, then go to that store and buy there. Drinkpicks never sells alcohol, never takes payment for
-- drinks and never earns per drink. A chat a guest opens with a store is counted as a lead, so stores
-- can later pay a flat fee per lead or a flat subscription (not built: no billing in this file).
--
-- Stores are checked by hand: a store signs up with its TABC permit number and stays "pending" until
-- an admin verifies it. Only verified stores see lists or send offers.
-- Stores never see a party's title, date and time, place or guests. They see the party type, the day,
-- the guest count, the city and the drink list.

-- ---------------------------------------------------------------- hosts choose to let stores see the list
alter table public.shared_party add column if not exists open_to_stores boolean not null default false;

-- ---------------------------------------------------------------- stores
create table public.liquor_store (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  -- TABC permit or license number as printed, e.g. P123456 or BG-123456. Checked by hand.
  permit text not null check (permit ~ '^[A-Za-z]{1,3}[- ]?[0-9]{4,9}$'),
  address text not null check (char_length(address) between 5 and 160),
  city text not null check (char_length(city) between 2 and 60),
  phone text check (char_length(phone) <= 30),
  status text not null default 'pending' check (status in ('pending', 'verified', 'suspended')),
  created_at timestamptz not null default now(),
  verified_at timestamptz
);
create index liquor_store_city_idx on public.liquor_store (lower(city)) where status = 'verified';

create table public.store_offer (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.shared_party (id) on delete cascade,
  store_id uuid not null references public.liquor_store (id) on delete cascade,
  note text not null check (char_length(note) between 1 and 500),
  ready_by date,
  -- Optional total for the whole list. The app hides it until a lawyer okays showing store prices.
  quote_total numeric(10, 2) check (quote_total >= 0 and quote_total < 100000),
  status text not null default 'open' check (status in ('open', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (party_id, store_id)
);

-- One chat per offer and customer (the host or a guest). Creating one counts as a lead for the store.
create table public.store_chat (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.store_offer (id) on delete cascade,
  customer uuid not null references auth.users (id) on delete cascade,
  customer_name text not null check (char_length(customer_name) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (offer_id, customer)
);

create table public.store_message (
  id bigint generated always as identity primary key,
  chat_id uuid not null references public.store_chat (id) on delete cascade,
  from_store boolean not null,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index store_message_chat_idx on public.store_message (chat_id, id);

alter table public.liquor_store enable row level security;
alter table public.store_offer enable row level security;
alter table public.store_chat enable row level security;
alter table public.store_message enable row level security;
-- No policies: read and written only by the functions below.
revoke all on public.liquor_store, public.store_offer, public.store_chat, public.store_message from public, anon, authenticated;

-- In a chat, each side can report and block the other as a person (content_report 'user', user_block),
-- so the existing report review and blocking cover stores too.

-- ---------------------------------------------------------------- helpers
create or replace function private.my_verified_store()
returns public.liquor_store language sql stable security definer set search_path = '' as $$
  select s.* from public.liquor_store s where s.owner = auth.uid() and auth.uid() is not null and s.status = 'verified';
$$;
revoke execute on function private.my_verified_store() from public, anon, authenticated;

-- May this person read the offers on this party? The host, or a guest who asked to come and was not declined.
create or replace function private.can_see_offers(party uuid, who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select who is not null and exists (
    select 1 from public.shared_party p
    where p.id = party and not p.hidden and (
      p.owner = who
      or (p.is_public and exists (select 1 from public.public_party_request r where r.party_id = p.id and r.requester = who and r.status <> 'declined'))
    )
  );
$$;
revoke execute on function private.can_see_offers(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- store sign-up
create or replace function public.register_store(store_name text, permit_number text, street_address text, store_city text, store_phone text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  old public.liquor_store;
  p text := upper(regexp_replace(btrim(coalesce(permit_number, '')), '\s+', '', 'g'));
begin
  if me is null then
    raise exception 'Sign in first';
  end if;
  select * into old from public.liquor_store where owner = me;
  if found and old.status = 'suspended' then
    raise exception 'This store is suspended. Write to support.';
  end if;
  insert into public.liquor_store (owner, name, permit, address, city, phone)
  values (me, btrim(store_name), p, btrim(street_address), btrim(store_city), nullif(btrim(coalesce(store_phone, '')), ''))
  on conflict (owner) do update set
    name = excluded.name, address = excluded.address, city = excluded.city, phone = excluded.phone, permit = excluded.permit,
    -- A new permit number or address needs a new check.
    status = case when public.liquor_store.permit <> excluded.permit or public.liquor_store.address <> excluded.address then 'pending' else public.liquor_store.status end,
    verified_at = case when public.liquor_store.permit <> excluded.permit or public.liquor_store.address <> excluded.address then null else public.liquor_store.verified_at end;
  return (select status from public.liquor_store where owner = me);
end;
$$;

create or replace function public.my_store()
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(s) - 'owner' from public.liquor_store s where s.owner = auth.uid() and auth.uid() is not null;
$$;

-- ---------------------------------------------------------------- the store's side
-- Upcoming party lists in the store's city that the host opened to stores (or made public).
create or replace function public.store_party_lists()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s public.liquor_store := private.my_verified_store();
begin
  if s.id is null then
    raise exception 'Only verified stores can see party lists';
  end if;
  return coalesce((
    select jsonb_agg(x order by x->>'party_day' nulls last)
    from (
      select jsonb_build_object(
        'id', p.id,
        'list_title', case when p.is_public then coalesce(p.list_title, p.title) end,
        'kind', p.kind, 'kind_label', p.kind_label, 'city', p.city, 'guest_count', p.guest_count,
        'party_day', (p.party_date at time zone 'America/Chicago')::date,
        'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category, 'qty', i.qty, 'unit', i.unit, 'covered', i.covered) order by i.position)
          from public.shared_party_item i where i.party_id = p.id), '[]'::jsonb),
        'bringing', (select count(distinct c.requester) from public.public_party_claim c where c.party_id = p.id),
        'my_offer', (select jsonb_build_object('note', o.note, 'ready_by', o.ready_by, 'quote_total', o.quote_total, 'status', o.status)
          from public.store_offer o where o.party_id = p.id and o.store_id = s.id)
      ) x
      from public.shared_party p
      where (p.is_public or p.open_to_stores) and not p.hidden
        and private.party_upcoming(p.party_date)
        and private.norm_city(p.city) = private.norm_city(s.city)
        and not private.is_blocked_between(p.owner, s.owner)
        and exists (select 1 from public.shared_party_item i where i.party_id = p.id and not i.covered)
      limit 100
    ) q), '[]'::jsonb);
end;
$$;

create or replace function public.send_store_offer(party uuid, offer_note text, ready date default null, total numeric default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.liquor_store := private.my_verified_store();
begin
  if s.id is null then
    raise exception 'Only verified stores can send offers';
  end if;
  if not exists (
    select 1 from public.shared_party p
    where p.id = party and (p.is_public or p.open_to_stores) and not p.hidden and private.party_upcoming(p.party_date)
      and private.norm_city(p.city) = private.norm_city(s.city) and not private.is_blocked_between(p.owner, s.owner)
  ) then
    raise exception 'Not found';
  end if;
  if not public.invite_rate_ok('store_offer:' || s.id, 60, 3600) then
    raise exception 'Too many offers. Try again later.';
  end if;
  insert into public.store_offer (party_id, store_id, note, ready_by, quote_total)
  values (party, s.id, btrim(offer_note), ready, total)
  on conflict (party_id, store_id) do update set note = excluded.note, ready_by = excluded.ready_by, quote_total = excluded.quote_total,
    status = 'open', updated_at = now();
end;
$$;

create or replace function public.withdraw_store_offer(party uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.liquor_store := private.my_verified_store();
begin
  if s.id is null then
    raise exception 'Only verified stores can send offers';
  end if;
  update public.store_offer set status = 'withdrawn', updated_at = now() where party_id = party and store_id = s.id;
end;
$$;

-- ---------------------------------------------------------------- the customer's side
create or replace function public.party_store_offers(party uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if not private.can_see_offers(party, me) then
    raise exception 'Not found';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id, 'store_id', s.id, 'store', s.name, 'address', s.address, 'city', s.city, 'phone', s.phone,
      'note', o.note, 'ready_by', o.ready_by, 'quote_total', o.quote_total, 'updated_at', o.updated_at,
      'chat', (select c.id from public.store_chat c where c.offer_id = o.id and c.customer = me)
    ) order by o.updated_at desc)
    from public.store_offer o join public.liquor_store s on s.id = o.store_id
    where o.party_id = party and o.status = 'open' and s.status = 'verified'
      and not private.is_blocked_between(me, s.owner)), '[]'::jsonb);
end;
$$;

-- Start (or reopen) my chat with the store behind an offer. Returns the chat id.
create or replace function public.open_store_chat(offer uuid, my_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  o public.store_offer;
  s public.liquor_store;
  cid uuid;
  nm text := left(btrim(coalesce(my_name, '')), 60);
begin
  select * into o from public.store_offer where id = offer and status = 'open';
  if not found or not private.can_see_offers(o.party_id, me) then
    raise exception 'Not found';
  end if;
  select * into s from public.liquor_store where id = o.store_id and status = 'verified';
  if not found or private.is_blocked_between(me, s.owner) or s.owner = me then
    raise exception 'Not found';
  end if;
  select id into cid from public.store_chat where offer_id = offer and customer = me;
  if cid is not null then
    return cid;
  end if;
  if nm = '' then
    raise exception 'Add your name first';
  end if;
  insert into public.store_chat (offer_id, customer, customer_name) values (offer, me, nm) returning id into cid;
  return cid;
end;
$$;

-- ---------------------------------------------------------------- chat (both sides)
create or replace function private.chat_side(chat uuid, who uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when c.customer = who then 'customer' when s.owner = who and s.status = 'verified' then 'store' end
  from public.store_chat c
  join public.store_offer o on o.id = c.offer_id
  join public.liquor_store s on s.id = o.store_id
  where c.id = chat and who is not null and not private.is_blocked_between(c.customer, s.owner);
$$;
revoke execute on function private.chat_side(uuid, uuid) from public, anon, authenticated;

create or replace function public.store_chat_messages(chat uuid, after_id bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  side text := private.chat_side(chat, auth.uid());
begin
  if side is null then
    raise exception 'Not found';
  end if;
  return (
    select jsonb_build_object(
      'me', side, 'store', s.name, 'store_id', s.id, 'store_owner', s.owner, 'address', s.address, 'phone', s.phone,
      'customer_name', c.customer_name, 'customer', case when side = 'store' then c.customer end,
      'kind', p.kind, 'kind_label', p.kind_label, 'party_day', (p.party_date at time zone 'America/Chicago')::date,
      'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'mine', m.from_store = (side = 'store'), 'body', m.body, 'at', m.created_at) order by m.id)
        from public.store_message m where m.chat_id = c.id and m.id > coalesce(after_id, 0)), '[]'::jsonb)
    )
    from public.store_chat c
    join public.store_offer o on o.id = c.offer_id
    join public.liquor_store s on s.id = o.store_id
    join public.shared_party p on p.id = o.party_id
    where c.id = chat
  );
end;
$$;

create or replace function public.send_store_message(chat uuid, message text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  side text := private.chat_side(chat, auth.uid());
  mid bigint;
begin
  if side is null then
    raise exception 'Not found';
  end if;
  if not public.invite_rate_ok('store_msg:' || auth.uid(), 120, 3600) then
    raise exception 'Too many messages. Try again later.';
  end if;
  insert into public.store_message (chat_id, from_store, body) values (chat, side = 'store', btrim(message)) returning id into mid;
  return mid;
end;
$$;

-- The store's inbox: every chat with the last message.
create or replace function public.store_inbox()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s public.liquor_store := private.my_verified_store();
begin
  if s.id is null then
    raise exception 'Only verified stores have an inbox';
  end if;
  return coalesce((
    select jsonb_agg(x order by x->>'last_at' desc nulls last)
    from (
      select jsonb_build_object(
        'id', c.id, 'customer_name', c.customer_name, 'kind', p.kind, 'kind_label', p.kind_label,
        'party_day', (p.party_date at time zone 'America/Chicago')::date,
        'last', (select m.body from public.store_message m where m.chat_id = c.id order by m.id desc limit 1),
        'last_at', coalesce((select max(m.created_at) from public.store_message m where m.chat_id = c.id), c.created_at)
      ) x
      from public.store_chat c
      join public.store_offer o on o.id = c.offer_id
      join public.shared_party p on p.id = o.party_id
      where o.store_id = s.id and not private.is_blocked_between(c.customer, s.owner)
    ) q), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------- admin: check stores by hand, count leads
create or replace function public.admin_stores()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.am_i_admin() then
    raise exception 'Not allowed';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'name', s.name, 'permit', s.permit, 'address', s.address, 'city', s.city, 'phone', s.phone, 'status', s.status, 'created_at', s.created_at,
      'leads_30d', (select count(*) from public.store_chat c join public.store_offer o on o.id = c.offer_id where o.store_id = s.id and c.created_at > now() - interval '30 days'),
      'offers_30d', (select count(*) from public.store_offer o where o.store_id = s.id and o.created_at > now() - interval '30 days')
    ) order by (s.status = 'pending') desc, s.created_at)
    from public.liquor_store s), '[]'::jsonb);
end;
$$;

create or replace function public.admin_set_store_status(store uuid, new_status text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.am_i_admin() then
    raise exception 'Not allowed';
  end if;
  if new_status not in ('pending', 'verified', 'suspended') then
    raise exception 'Bad status';
  end if;
  update public.liquor_store set status = new_status, verified_at = case when new_status = 'verified' then now() end where id = store;
end;
$$;

revoke execute on function public.register_store(text, text, text, text, text), public.my_store(), public.store_party_lists(),
  public.send_store_offer(uuid, text, date, numeric), public.withdraw_store_offer(uuid), public.party_store_offers(uuid),
  public.open_store_chat(uuid, text), public.store_chat_messages(uuid, bigint), public.send_store_message(uuid, text),
  public.store_inbox(), public.admin_stores(), public.admin_set_store_status(uuid, text)
  from public, anon;
grant execute on function public.register_store(text, text, text, text, text), public.my_store(), public.store_party_lists(),
  public.send_store_offer(uuid, text, date, numeric), public.withdraw_store_offer(uuid), public.party_store_offers(uuid),
  public.open_store_chat(uuid, text), public.store_chat_messages(uuid, bigint), public.send_store_message(uuid, text),
  public.store_inbox(), public.admin_stores(), public.admin_set_store_status(uuid, text)
  to authenticated;
