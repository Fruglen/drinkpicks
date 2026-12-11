-- Public parties: the drink list is public, the party is not.
-- Signed-in people can ask to come to a public party and say which drink they will bring.
-- The host accepts or declines each person. The date and the place show only to the host
-- and to people the host accepted. Declining someone also removes what they said they'd bring.
-- No buying, no prices: people bring drinks themselves (Texas / TABC).

-- Where the party is, in the host's own words (optional). Never shown on the public list.
alter table public.shared_party add column if not exists place text check (char_length(place) <= 120);

-- Public lists are read only through the server functions below, so the date and the place
-- can stay hidden. Owners keep full access to their own rows.
drop policy if exists "Read public lists" on public.shared_party;
drop policy if exists "Read items of public lists" on public.shared_party_item;

create table public.public_party_request (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.shared_party (id) on delete cascade,
  requester uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  unique (party_id, requester)
);
create index public_party_request_requester_idx on public.public_party_request (requester, created_at desc);

-- Drinks are keyed by name, because the host's list is re-uploaded (new item ids) on every change.
create table public.public_party_claim (
  party_id uuid not null references public.shared_party (id) on delete cascade,
  drink text not null check (char_length(drink) between 1 and 80),
  requester uuid not null references auth.users (id) on delete cascade,
  qty integer not null check (qty between 1 and 20),
  created_at timestamptz not null default now(),
  primary key (party_id, drink, requester)
);

alter table public.public_party_request enable row level security;
alter table public.public_party_claim enable row level security;
-- No policies: read and written only by the functions below.
revoke all on public.public_party_request, public.public_party_claim from public, anon, authenticated;

-- ---------------------------------------------------------------- helpers
-- A party is upcoming until three hours after it starts (same rule as the app's isPartyOver).
create or replace function private.party_upcoming(d timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select d is null or d > now() - interval '3 hours';
$$;
revoke execute on function private.party_upcoming(timestamptz) from public, anon;
grant execute on function private.party_upcoming(timestamptz) to authenticated;

-- The public party a signed-in person may see: public, not hidden, and no block either way.
create or replace function private.visible_public_party(list uuid)
returns public.shared_party language sql stable security definer set search_path = '' as $$
  select p.* from public.shared_party p
  where p.id = list and p.is_public and not p.hidden
    and auth.uid() is not null
    and not private.is_blocked_between(p.owner, auth.uid());
$$;
revoke execute on function private.visible_public_party(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- reading a public party
create or replace function public.public_party(list uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p public.shared_party;
  me uuid := auth.uid();
  req public.public_party_request;
  insider boolean;
begin
  if me is null then
    raise exception 'Sign in first';
  end if;
  p := private.visible_public_party(list);
  if p.id is null then
    return null;
  end if;
  select * into req from public.public_party_request where party_id = p.id and requester = me;
  insider := p.owner = me or req.status = 'accepted';
  return jsonb_build_object(
    'id', p.id, 'title', coalesce(p.list_title, p.title), 'host_name', p.host_name, 'host', p.owner,
    'kind', p.kind, 'kind_label', p.kind_label, 'crowd', p.crowd, 'city', p.city, 'guest_count', p.guest_count,
    'is_mine', p.owner = me,
    'upcoming', private.party_upcoming(p.party_date),
    'my_request', req.status,
    'party_date', case when insider then p.party_date end,
    'place', case when insider then p.place end,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', i.name, 'category', i.category, 'qty', i.qty, 'unit', i.unit, 'covered', i.covered,
        'claimed', coalesce((select sum(c.qty) from public.public_party_claim c where c.party_id = p.id and c.drink = i.name), 0),
        'mine', coalesce((select c.qty from public.public_party_claim c where c.party_id = p.id and c.drink = i.name and c.requester = me), 0)
      ) order by i.position, i.name)
      from public.shared_party_item i where i.party_id = p.id), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------- asking to come
create or replace function public.ask_to_join(list uuid, my_name text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  p public.shared_party;
  me uuid := auth.uid();
  nm text := left(btrim(coalesce(my_name, '')), 60);
  existing text;
begin
  if me is null then
    raise exception 'Sign in first';
  end if;
  if nm = '' then
    raise exception 'Add your name first';
  end if;
  p := private.visible_public_party(list);
  if p.id is null then
    raise exception 'Not found';
  end if;
  if p.owner = me then
    raise exception 'This is your party';
  end if;
  if not private.party_upcoming(p.party_date) then
    raise exception 'This party is over';
  end if;
  select status into existing from public.public_party_request where party_id = p.id and requester = me;
  if existing is not null then
    if existing = 'pending' then
      update public.public_party_request set name = nm where party_id = p.id and requester = me;
    end if;
    return existing;
  end if;
  if (select count(*) from public.public_party_request where requester = me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Too many requests today. Try again tomorrow.';
  end if;
  insert into public.public_party_request (party_id, requester, name) values (p.id, me, nm);
  return 'pending';
end;
$$;

-- Take back a request (and anything I said I'd bring). Works for any status except declined,
-- so a declined person cannot clear the decline and ask again.
create or replace function public.cancel_join(list uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in first';
  end if;
  delete from public.public_party_claim where party_id = list and requester = me;
  delete from public.public_party_request where party_id = list and requester = me and status <> 'declined';
end;
$$;

-- Say I'll bring a drink (how_many 1-20), change the number, or give it back (how_many 0).
-- Asks to come at the same time if I have not asked yet. Returns how many I now bring.
create or replace function public.claim_public_drink(list uuid, drink text, my_name text, how_many integer)
returns integer language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  p public.shared_party;
  me uuid := auth.uid();
  it public.shared_party_item;
  others integer;
  n integer := greatest(0, least(coalesce(how_many, 0), 20));
  st text;
begin
  if me is null then
    raise exception 'Sign in first';
  end if;
  p := private.visible_public_party(list);
  if p.id is null then
    raise exception 'Not found';
  end if;
  if p.owner = me then
    raise exception 'This is your party';
  end if;
  if n = 0 then
    delete from public.public_party_claim c where c.party_id = p.id and c.drink = claim_public_drink.drink and c.requester = me;
    return 0;
  end if;
  if not private.party_upcoming(p.party_date) then
    raise exception 'This party is over';
  end if;
  select * into it from public.shared_party_item i where i.party_id = p.id and i.name = claim_public_drink.drink limit 1;
  if not found then
    raise exception 'That drink is not on the list';
  end if;
  if it.covered then
    raise exception 'The host already has this one';
  end if;
  select status into st from public.public_party_request where party_id = p.id and requester = me;
  if st = 'declined' then
    raise exception 'The host did not accept your request';
  end if;
  if st is null then
    perform public.ask_to_join(p.id, my_name);
  end if;
  select coalesce(sum(c.qty), 0) into others from public.public_party_claim c
  where c.party_id = p.id and c.drink = it.name and c.requester <> me;
  n := least(n, it.qty - others);
  if n <= 0 then
    raise exception 'Someone is already bringing all of this one';
  end if;
  insert into public.public_party_claim (party_id, drink, requester, qty) values (p.id, it.name, me, n)
  on conflict (party_id, drink, requester) do update set qty = excluded.qty;
  insert into public.drink_signal (drink, event, kind, crowd, city, guests_band)
  values (it.name, 'claimed', p.kind, p.crowd, private.norm_city(p.city), private.guests_band(p.guest_count));
  return n;
end;
$$;

-- ---------------------------------------------------------------- the host's side
-- Everyone who asked, with what each one said they'd bring. Host only.
create or replace function public.host_party_requests(list uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.shared_party where id = list and owner = auth.uid()) then
    raise exception 'Not found';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'name', r.name, 'status', r.status, 'created_at', r.created_at,
      'brings', coalesce((select jsonb_agg(jsonb_build_object('drink', c.drink, 'qty', c.qty) order by c.drink)
        from public.public_party_claim c where c.party_id = r.party_id and c.requester = r.requester), '[]'::jsonb)
    ) order by (r.status = 'pending') desc, r.created_at)
    from public.public_party_request r
    where r.party_id = list and not private.is_blocked_between(auth.uid(), r.requester)), '[]'::jsonb);
end;
$$;

create or replace function public.answer_join_request(req uuid, accept boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  r public.public_party_request;
begin
  select r2.* into r from public.public_party_request r2
  join public.shared_party p on p.id = r2.party_id
  where r2.id = req and p.owner = auth.uid() and auth.uid() is not null;
  if not found then
    raise exception 'Not found';
  end if;
  update public.public_party_request set status = case when accept then 'accepted' else 'declined' end, answered_at = now()
  where id = r.id;
  if not accept then
    delete from public.public_party_claim where party_id = r.party_id and requester = r.requester;
  end if;
  return case when accept then 'accepted' else 'declined' end;
end;
$$;

-- ---------------------------------------------------------------- my requests
create or replace function public.my_join_requests()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'title', coalesce(p.list_title, p.title), 'host_name', p.host_name, 'kind', p.kind, 'kind_label', p.kind_label,
    'status', r.status, 'upcoming', private.party_upcoming(p.party_date),
    'party_date', case when r.status = 'accepted' then p.party_date end,
    'place', case when r.status = 'accepted' then p.place end,
    'brings', coalesce((select jsonb_agg(jsonb_build_object('drink', c.drink, 'qty', c.qty) order by c.drink)
      from public.public_party_claim c where c.party_id = p.id and c.requester = r.requester), '[]'::jsonb)
  ) order by r.created_at desc), '[]'::jsonb)
  from public.public_party_request r
  join public.shared_party p on p.id = r.party_id
  where r.requester = auth.uid() and auth.uid() is not null and not p.hidden;
$$;

-- ---------------------------------------------------------------- browse: show upcoming and my request
drop function public.browse_public_lists(text, text, integer);
create function public.browse_public_lists(city_filter text default null, kind_filter text default null, max_rows integer default 30)
returns table (id uuid, owner uuid, list_title text, kind text, kind_label text, crowd text, city text, host_name text, copies integer, items jsonb, votes bigint, is_mine boolean, upcoming boolean, my_request text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.owner, coalesce(p.list_title, p.title), p.kind, p.kind_label, p.crowd, p.city, p.host_name, p.copies,
    coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category, 'qty', i.qty, 'unit', i.unit) order by i.position)
      from public.shared_party_item i where i.party_id = p.id), '[]'::jsonb),
    (select count(*) from public.drink_vote v join public.shared_party_item i on i.id = v.item_id where i.party_id = p.id),
    p.owner = auth.uid(),
    private.party_upcoming(p.party_date),
    (select r.status from public.public_party_request r where r.party_id = p.id and r.requester = auth.uid())
  from public.shared_party p
  where p.is_public and not p.hidden
    and auth.uid() is not null
    and not private.is_blocked_between(p.owner, auth.uid())
    and (city_filter is null or private.norm_city(p.city) = private.norm_city(city_filter))
    and (kind_filter is null or p.kind = kind_filter)
  order by p.copies desc, p.updated_at desc
  limit least(greatest(max_rows, 1), 100);
$$;

revoke execute on function public.browse_public_lists(text, text, integer), public.public_party(uuid),
  public.ask_to_join(uuid, text), public.cancel_join(uuid), public.claim_public_drink(uuid, text, text, integer),
  public.host_party_requests(uuid), public.answer_join_request(uuid, boolean), public.my_join_requests()
  from public, anon;
grant execute on function public.browse_public_lists(text, text, integer), public.public_party(uuid),
  public.ask_to_join(uuid, text), public.cancel_join(uuid), public.claim_public_drink(uuid, text, text, integer),
  public.host_party_requests(uuid), public.answer_join_request(uuid, boolean), public.my_join_requests()
  to authenticated;
