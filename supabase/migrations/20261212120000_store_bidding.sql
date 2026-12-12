-- Store bidding (S1). Liquor stores near a party see its drink list and quote a price for it.
-- The host compares the quotes and picks one store. Guests then buy the bottles they claimed at that
-- store's counter and show ID there. Drinkpicks never sells alcohol, never holds money for it and
-- never takes a share of an alcohol sale: stores pay a flat fee for the service (see store_fee_config).
--
-- How it fits together
-- - A store is a business with a real, active TABC off-premise permit (checked by the store-signup
--   edge function against TABC's public license records), then approved by a Drinkpicks admin.
-- - Who signs in for a store (store_members) is kept apart from the store itself, so a partner
--   system such as City Hive can act for the same store later with its own key.
-- - Every store action goes through one API (the store-api edge function), which calls the private
--   functions below with the store it resolved. Nothing here trusts a store id sent by a browser.
-- - Stores never see the host's name, the party title, the address or guests' names in open lists.
--   They see the date, a pickup deadline, the distance, a guest-count band and the drinks.
-- - Texas package stores sell Monday to Saturday, 10 AM to 9 PM, and close Sundays, New Year's Day,
--   Thanksgiving and Christmas (and the Monday after a Sunday New Year's Day or Christmas). Ready
--   and pickup times must fall in those hours.

-- ---------------------------------------------------------------- helpers
create or replace function private.miles_between(lat1 double precision, lon1 double precision, lat2 double precision, lon2 double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 3958.8 * 2 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lon2 - lon1) / 2), 2))));
$$;

-- True on days Texas package stores must stay closed all day.
create or replace function private.tx_closed_day(d date)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  nov1 date := make_date(extract(year from d)::int, 11, 1);
  thanksgiving date := nov1 + ((4 - extract(dow from nov1)::int + 7) % 7) + 21;
begin
  if extract(dow from d) = 0 then return true; end if;                       -- Sunday
  if to_char(d, 'MM-DD') in ('01-01', '12-25') then return true; end if;     -- New Year's Day, Christmas
  if d = thanksgiving then return true; end if;
  -- New Year's Day or Christmas on a Sunday: closed the Monday after too.
  if extract(dow from d) = 1 and to_char(d - 1, 'MM-DD') in ('01-01', '12-25') then return true; end if;
  return false;
end;
$$;

-- True when a package store may be open at this moment (10:00 to 21:00 Central, open days only).
create or replace function private.tx_store_open(ts timestamptz)
returns boolean language sql immutable set search_path = '' as $$
  select not private.tx_closed_day((ts at time zone 'America/Chicago')::date)
     and (ts at time zone 'America/Chicago')::time between time '10:00' and time '21:00';
$$;

-- The latest moment at or before ts when stores are open: the default "pick up by" for a party.
create or replace function private.tx_last_open_at_or_before(ts timestamptz)
returns timestamptz language plpgsql immutable set search_path = '' as $$
declare
  loc timestamp := ts at time zone 'America/Chicago';
  d date := loc::date;
  i integer;
begin
  if private.tx_store_open(ts) then return ts; end if;
  -- Same day after closing time: 9 PM that day.
  if loc::time > time '21:00' and not private.tx_closed_day(d) then
    return (d + time '21:00') at time zone 'America/Chicago';
  end if;
  for i in 1..10 loop
    if not private.tx_closed_day(d - i) then
      return ((d - i) + time '21:00') at time zone 'America/Chicago';
    end if;
  end loop;
  return null;
end;
$$;

grant execute on function private.tx_store_open(timestamptz), private.tx_last_open_at_or_before(timestamptz),
  private.tx_closed_day(date), private.miles_between(double precision, double precision, double precision, double precision)
  to authenticated, service_role;

-- ---------------------------------------------------------------- fees (set by Drinkpicks, one row)
-- Default: a flat monthly listing fee after a free trial. A flat fee per picked-up order can be turned
-- on. A percentage of alcohol sales stays off until a lawyer says it's allowed (percent_allowed).
create table private.store_fee_config (
  id boolean primary key default true check (id),
  mode text not null default 'monthly' check (mode in ('monthly', 'per_order', 'monthly_and_per_order', 'percent')),
  monthly_cents integer not null default 7900 check (monthly_cents between 0 and 1000000),
  founding_monthly_cents integer not null default 4900 check (founding_monthly_cents between 0 and 1000000),
  per_order_cents integer not null default 0 check (per_order_cents between 0 and 100000),
  percent_bps integer not null default 0 check (percent_bps between 0 and 3000),
  percent_allowed boolean not null default false,
  trial_days integer not null default 60 check (trial_days between 0 and 365),
  updated_at timestamptz not null default now(),
  check (mode <> 'percent' or percent_allowed)
);
insert into private.store_fee_config default values;

-- ---------------------------------------------------------------- stores
create table public.stores (
  id uuid primary key default gen_random_uuid(),
  -- The name shown to hosts. Starts as the TABC trade name.
  name text not null check (char_length(name) between 1 and 80),
  -- TABC permit, as checked against TABC's public license records.
  tabc_license_id text not null unique check (tabc_license_id ~ '^[0-9]{5,12}$'),
  tabc_license_type text not null check (char_length(tabc_license_type) between 1 and 6),
  tabc_trade_name text not null default '' check (char_length(tabc_trade_name) <= 160),
  tabc_owner text not null default '' check (char_length(tabc_owner) <= 160),
  tabc_status text not null default '' check (char_length(tabc_status) <= 80),
  tabc_expires date,
  tabc_checked_at timestamptz not null default now(),
  tabc_record jsonb not null default '{}'::jsonb,
  -- Where the store is: from the TABC record, not typed by the store.
  address text not null check (char_length(address) between 1 and 200),
  city text not null check (char_length(city) between 1 and 80),
  zip text not null check (zip ~ '^[0-9]{5}$'),
  lat double precision check (lat between -90 and 90),
  lon double precision check (lon between -180 and 180),
  phone text not null check (phone ~ '^\+?[0-9 ().-]{10,20}$'),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 160),
  website text check (website ~ '^https://' and char_length(website) <= 200),
  -- How far the store will serve, in miles.
  serve_radius_mi smallint not null default 10 check (serve_radius_mi between 1 and 30),
  -- What guests should know at pickup, such as "Ask at the register for Drinkpicks orders".
  pickup_note text not null default '' check (char_length(pickup_note) <= 200),
  alert_email boolean not null default true,
  -- The store can pause new party lists without leaving.
  accepting boolean not null default true,
  -- pending: waiting for a Drinkpicks person. approved: live. paused: by Drinkpicks. rejected.
  status text not null default 'pending' check (status in ('pending', 'approved', 'paused', 'rejected')),
  review_note text not null default '' check (char_length(review_note) <= 300),
  approved_at timestamptz,
  fee_tier text not null default 'founding' check (fee_tier in ('founding', 'standard', 'waived')),
  trial_ends_at timestamptz,
  -- Later: 'cityhive', 'bottlecapps'. The portal is the first channel.
  channel text not null default 'portal' check (channel in ('portal', 'cityhive', 'bottlecapps', 'other')),
  -- Which register the store rings sales on, asked at sign-up. It decides how a won order can reach the
  -- register later (Clover takes unpaid orders; the rest scan the barcode pick list).
  checkout_system text not null default 'unknown' check (checkout_system in ('unknown', 'clover', 'square', 'korona',
    'lightspeed', 'bottle_pos', 'mpower', 'liquor_pos', 'nrs', 'pos_nation', 'other', 'none')),
  checkout_other text not null default '' check (char_length(checkout_other) <= 60),
  -- Whether the store already takes app orders through City Hive or Bottlecapps.
  order_hub text not null default 'unknown' check (order_hub in ('unknown', 'none', 'cityhive', 'bottlecapps', 'both')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index stores_status_idx on public.stores (status) where status = 'approved';
create trigger stores_touch before update on public.stores for each row execute function public.touch_updated_at();

-- Who can sign in for a store. One person can belong to more than one store.
create table public.store_members (
  store_id uuid not null references public.stores (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'owner' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  primary key (store_id, user_id)
);
create index store_members_user_idx on public.store_members (user_id);

-- An owner adds staff by email. The person joins the store the next time they sign in with that email.
create table public.store_member_invites (
  store_id uuid not null references public.stores (id) on delete cascade,
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 160),
  role text not null default 'staff' check (role in ('owner', 'staff')),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (store_id, email)
);
create index store_member_invites_email_idx on public.store_member_invites (email);

create or replace function private.is_store_member(p_store uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.store_members m where m.store_id = p_store and m.user_id = (select auth.uid()));
$$;
grant execute on function private.is_store_member(uuid) to authenticated;

-- ---------------------------------------------------------------- the host opens a party list to stores
alter table public.invites
  add column quotes_on boolean not null default false,
  add column quotes_opened_at timestamptz,
  -- After this, stores can't send or change quotes. The host can still pick.
  add column quotes_close_at timestamptz,
  -- When guests need to have picked up the bottles. Always inside Texas store hours.
  add column pickup_by timestamptz,
  add column picked_bid_id uuid;

-- ---------------------------------------------------------------- quotes
create table public.party_bids (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid not null references public.invites (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  -- active: the host can pick it. won and lost: decided. withdrawn: the store took it back.
  status text not null default 'active' check (status in ('active', 'won', 'lost', 'withdrawn')),
  subtotal_cents integer not null default 0 check (subtotal_cents between 0 and 100000000),
  items_covered smallint not null default 0,
  items_total smallint not null default 0,
  ready_at timestamptz not null,
  note text not null default '' check (char_length(note) <= 200),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (invite_id, store_id)
);
create index party_bids_store_idx on public.party_bids (store_id, status);
create index party_bids_invite_idx on public.party_bids (invite_id, status);
create trigger party_bids_touch before update on public.party_bids for each row execute function public.touch_updated_at();

alter table public.invites add constraint invites_picked_bid_fk
  foreign key (picked_bid_id) references public.party_bids (id) on delete set null;
create index invites_picked_bid_idx on public.invites (picked_bid_id);
create index invites_quotes_idx on public.invites (quotes_close_at) where quotes_on;

-- One line per drink on the list. A null price means the store can't fill it.
create table public.party_bid_items (
  bid_id uuid not null references public.party_bids (id) on delete cascade,
  item_id uuid not null references public.registry_items (id) on delete cascade,
  qty smallint not null check (qty between 1 and 50),
  unit_price_cents integer check (unit_price_cents between 1 and 500000),
  available boolean not null default true,
  -- A bottle the store suggests instead, such as "Espolon Blanco 750 ml".
  swap_name text check (char_length(swap_name) <= 80),
  -- The bottle's barcode (UPC or EAN) at this store, so staff can scan the pick list into any register.
  barcode text check (barcode ~ '^[0-9]{6,14}$'),
  primary key (bid_id, item_id),
  check (not available or unit_price_cents is not null)
);
create index party_bid_items_item_idx on public.party_bid_items (item_id);

-- What a store last charged for a drink, and its barcode, so the next bid fills in by itself.
create table public.store_products (
  store_id uuid not null references public.stores (id) on delete cascade,
  name_key text not null check (char_length(name_key) between 1 and 120),
  unit_price_cents integer check (unit_price_cents between 1 and 500000),
  barcode text check (barcode ~ '^[0-9]{6,14}$'),
  updated_at timestamptz not null default now(),
  primary key (store_id, name_key)
);

-- ---------------------------------------------------------------- the picked order
create table public.store_orders (
  id uuid primary key default gen_random_uuid(),
  bid_id uuid not null unique references public.party_bids (id) on delete cascade,
  invite_id uuid not null references public.invites (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  -- new: picked. accepted: the store said yes. ready: bottles set aside. completed: picked up.
  -- declined: the store can't fill it after all. canceled: the host changed their mind.
  status text not null default 'new' check (status in ('new', 'accepted', 'ready', 'completed', 'declined', 'canceled')),
  ready_at timestamptz not null,
  status_note text not null default '' check (char_length(status_note) <= 200),
  -- Where the order went, for partner systems later. 'portal' today.
  channel text not null default 'portal' check (channel in ('portal', 'cityhive', 'bottlecapps', 'other')),
  external_ref text check (char_length(external_ref) <= 120),
  accepted_at timestamptz,
  ready_marked_at timestamptz,
  completed_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index store_orders_store_idx on public.store_orders (store_id, status);
create index store_orders_invite_idx on public.store_orders (invite_id);
create trigger store_orders_touch before update on public.store_orders for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- alerts for stores (live in the portal, and email)
create table public.store_alerts (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  kind text not null check (kind in ('new_party', 'party_changed', 'party_canceled', 'bid_won', 'bid_lost', 'order_canceled', 'store_approved', 'store_paused')),
  invite_id uuid references public.invites (id) on delete cascade,
  bid_id uuid references public.party_bids (id) on delete cascade,
  order_id uuid references public.store_orders (id) on delete cascade,
  title text not null check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 300),
  read_at timestamptz,
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);
create index store_alerts_store_idx on public.store_alerts (store_id, created_at desc);
create index store_alerts_invite_idx on public.store_alerts (invite_id);
create index store_alerts_bid_idx on public.store_alerts (bid_id);
create index store_alerts_order_idx on public.store_alerts (order_id);

-- ---------------------------------------------------------------- ratings from hosts
create table public.store_ratings (
  order_id uuid primary key references public.store_orders (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  invite_id uuid not null references public.invites (id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  note text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index store_ratings_store_idx on public.store_ratings (store_id);
create index store_ratings_invite_idx on public.store_ratings (invite_id);

-- ---------------------------------------------------------------- what each store owes Drinkpicks
-- A record only. Nothing here charges a card. Billing on the web comes later.
create table public.store_fees (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  kind text not null check (kind in ('monthly', 'per_order')),
  order_id uuid references public.store_orders (id) on delete set null,
  period_start date,
  amount_cents integer not null check (amount_cents between 0 and 1000000),
  status text not null default 'due' check (status in ('due', 'waived', 'paid')),
  created_at timestamptz not null default now(),
  unique (store_id, kind, period_start),
  unique (order_id)
);
create index store_fees_store_idx on public.store_fees (store_id, created_at desc);

-- ---------------------------------------------------------------- access
alter table public.stores enable row level security;
alter table public.store_members enable row level security;
alter table public.store_member_invites enable row level security;
alter table public.party_bids enable row level security;
alter table public.party_bid_items enable row level security;
alter table public.store_orders enable row level security;
alter table public.store_alerts enable row level security;
alter table public.store_ratings enable row level security;
alter table public.store_fees enable row level security;
alter table public.store_products enable row level security;

create policy "Members read their store" on public.stores for select to authenticated using (private.is_store_member(id));
create policy "Members read their prices" on public.store_products for select to authenticated using (private.is_store_member(store_id));
create policy "Members read their memberships" on public.store_members for select to authenticated using (user_id = (select auth.uid()));
create policy "Store or host reads quotes" on public.party_bids for select to authenticated
  using (private.is_store_member(store_id) or private.is_invite_host(invite_id));
create policy "Store or host reads quote lines" on public.party_bid_items for select to authenticated
  using (exists (select 1 from public.party_bids b where b.id = bid_id and (private.is_store_member(b.store_id) or private.is_invite_host(b.invite_id))));
create policy "Store or host reads orders" on public.store_orders for select to authenticated
  using (private.is_store_member(store_id) or private.is_invite_host(invite_id));
create policy "Members read alerts" on public.store_alerts for select to authenticated using (private.is_store_member(store_id));
create policy "Members mark alerts read" on public.store_alerts for update to authenticated
  using (private.is_store_member(store_id)) with check (private.is_store_member(store_id));
create policy "Store or host reads ratings" on public.store_ratings for select to authenticated
  using (private.is_store_member(store_id) or private.is_invite_host(invite_id));
create policy "Members read fees" on public.store_fees for select to authenticated using (private.is_store_member(store_id));

revoke all on public.store_member_invites from anon, authenticated;
revoke all on public.stores, public.store_members, public.party_bids, public.party_bid_items, public.store_orders,
  public.store_alerts, public.store_ratings, public.store_fees, public.store_products from anon, authenticated;
grant select on public.stores, public.store_members, public.party_bids, public.party_bid_items, public.store_orders,
  public.store_alerts, public.store_ratings, public.store_fees, public.store_products to authenticated;
grant update (read_at) on public.store_alerts to authenticated;

-- Hosts can't set the quote columns on an invite themselves. The functions below do.
create or replace function private.invite_quotes_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.quotes_on := old.quotes_on;
    new.quotes_opened_at := old.quotes_opened_at;
    new.quotes_close_at := old.quotes_close_at;
    new.pickup_by := old.pickup_by;
    new.picked_bid_id := old.picked_bid_id;
  end if;
  return new;
end;
$$;
create trigger invites_quotes_guard before update on public.invites for each row execute function private.invite_quotes_guard();

-- Live updates in the store portal and the host's app.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.store_alerts, public.party_bids, public.store_orders;
  end if;
end;
$$;

-- ---------------------------------------------------------------- shared pieces
create or replace function private.store_alert(p_store uuid, p_kind text, p_title text, p_body text,
  p_invite uuid default null, p_bid uuid default null, p_order uuid default null)
returns uuid language sql security definer set search_path = '' as $$
  insert into public.store_alerts (store_id, kind, title, body, invite_id, bid_id, order_id)
  values (p_store, p_kind, left(p_title, 120), left(coalesce(p_body, ''), 300), p_invite, p_bid, p_order)
  returning id;
$$;

-- Bottles still to buy for each drink on a party's list.
create or replace function private.party_buy_list(p_invite uuid)
returns table (item_id uuid, name text, category text, image_url text, qty integer, pos integer)
language sql stable security definer set search_path = '' as $$
  select r.id, r.name, r.category, r.image_url, greatest(r.qty_needed - r.qty_host_has, 0)::integer, r.position
  from public.registry_items r
  where r.invite_id = p_invite and r.status = 'listed' and r.qty_needed - r.qty_host_has > 0
  order by r.position, r.created_at;
$$;

-- How many people are coming, as a band, so stores can plan without seeing names.
create or replace function private.guest_band(p_invite uuid)
returns text language sql stable security definer set search_path = '' as $$
  with n as (
    select coalesce(sum(1 + coalesce(plus_ones, 0)), 0) + 1 as people
    from public.invite_rsvps where invite_id = p_invite and answer in ('going', 'maybe')
  )
  select case when people <= 5 then 'Up to 5' when people <= 10 then '6 to 10' when people <= 20 then '11 to 20'
              when people <= 40 then '21 to 40' else 'Over 40' end from n;
$$;

create or replace function private.local_label(ts timestamptz)
returns text language sql immutable set search_path = '' as $$
  select trim(to_char(ts at time zone 'America/Chicago', 'Dy Mon FMDD, FMHH12:MI AM'));
$$;

-- The key a store's price memory uses for a drink name: trimmed, lower case, single spaces.
create or replace function private.product_key(p_name text)
returns text language sql immutable set search_path = '' as $$
  select left(regexp_replace(lower(trim(coalesce(p_name, ''))), '\s+', ' ', 'g'), 120);
$$;

create or replace function private.store_rating(p_store uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('avg', round(avg(stars)::numeric, 1), 'count', count(*))
  from public.store_ratings where store_id = p_store;
$$;

-- Is this party open to quotes right now, and is the store close enough?
create or replace function private.party_open_for(p_store uuid, p_invite uuid)
returns double precision language sql stable security definer set search_path = '' as $$
  select private.miles_between(s.lat, s.lon, i.lat, i.lon)
  from public.stores s, public.invites i
  where s.id = p_store and i.id = p_invite
    and s.status = 'approved' and s.accepting and s.lat is not null
    and i.quotes_on and i.status = 'active' and i.picked_bid_id is null
    and i.quotes_close_at > now() and i.pickup_by > now() and i.lat is not null
    and private.miles_between(s.lat, s.lon, i.lat, i.lon) <= s.serve_radius_mi;
$$;

-- ---------------------------------------------------------------- the store side (called by store-api)
-- Party lists this store can quote on now, nearest pickup first, with the store's own quote if any.
create or replace function public.store_parties(p_store uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(p order by p->>'pickup_by'), '[]'::jsonb) from (
    select jsonb_build_object(
      'invite_id', i.id,
      'party_at', i.starts_at,
      'party_label', private.local_label(i.starts_at),
      'pickup_by', i.pickup_by,
      'pickup_label', private.local_label(i.pickup_by),
      'quotes_close_at', i.quotes_close_at,
      'miles', round(private.miles_between(s.lat, s.lon, i.lat, i.lon)::numeric, 1),
      'guests', private.guest_band(i.id),
      'items', (select coalesce(jsonb_agg(jsonb_build_object('item_id', b.item_id, 'name', b.name, 'category', b.category,
                  'image_url', b.image_url, 'qty', b.qty,
                  -- What this store charged for the same drink last time, and its barcode.
                  'last_price_cents', sp.unit_price_cents, 'barcode', sp.barcode) order by b.pos), '[]'::jsonb)
                from private.party_buy_list(i.id) b
                left join public.store_products sp on sp.store_id = s.id and sp.name_key = private.product_key(b.name)),
      'other_quotes', (select count(*) from public.party_bids x where x.invite_id = i.id and x.store_id <> s.id and x.status = 'active'),
      'my_quote', (select jsonb_build_object('bid_id', q.id, 'status', q.status, 'subtotal_cents', q.subtotal_cents,
                     'ready_at', q.ready_at, 'note', q.note, 'revision', q.revision, 'updated_at', q.updated_at,
                     'lines', (select coalesce(jsonb_agg(jsonb_build_object('item_id', l.item_id, 'qty', l.qty,
                        'unit_price_cents', l.unit_price_cents, 'available', l.available, 'swap_name', l.swap_name,
                        'barcode', l.barcode)), '[]'::jsonb)
                        from public.party_bid_items l where l.bid_id = q.id))
                   from public.party_bids q where q.invite_id = i.id and q.store_id = s.id)
    ) as p
    from public.stores s
    join public.invites i on i.quotes_on and i.status = 'active' and i.picked_bid_id is null
      and i.quotes_close_at > now() and i.pickup_by > now() and i.lat is not null
    where s.id = p_store and s.status = 'approved' and s.accepting and s.lat is not null
      and private.miles_between(s.lat, s.lon, i.lat, i.lon) <= s.serve_radius_mi
      and exists (select 1 from private.party_buy_list(i.id))
  ) t;
$$;

-- Send or change a quote.
-- p_lines: [{ "item_id": uuid, "unit_price_cents": int|null, "available": bool, "swap_name": text|null, "barcode": text|null }]
create or replace function public.store_quote(p_store uuid, p_invite uuid, p_lines jsonb, p_ready_at timestamptz, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  inv record;
  miles double precision;
  v_bid uuid;
  old_status text;
  line jsonb;
  it record;
  v_price integer;
  v_avail boolean;
  v_swap text;
  v_code text;
  covered integer := 0;
  total integer := 0;
  subtotal bigint := 0;
begin
  miles := private.party_open_for(p_store, p_invite);
  if miles is null then raise exception 'This party list is closed to quotes.' using errcode = 'P0001'; end if;
  select * into inv from public.invites where id = p_invite for update;
  if p_ready_at is null then raise exception 'Pick a ready time.' using errcode = 'P0001'; end if;
  if not private.tx_store_open(p_ready_at) then
    raise exception 'Ready times must be when stores may be open: Monday to Saturday, 10 AM to 9 PM.' using errcode = 'P0001';
  end if;
  if p_ready_at > inv.pickup_by then
    raise exception 'Pick a ready time on or before the pickup deadline.' using errcode = 'P0001';
  end if;
  if p_ready_at < now() + interval '30 minutes' then
    raise exception 'Give yourself at least 30 minutes to get the order ready.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) > 100 then
    raise exception 'Bad quote lines.' using errcode = 'P0001';
  end if;

  select id, status into v_bid, old_status from public.party_bids where invite_id = p_invite and store_id = p_store for update;
  if v_bid is not null and old_status in ('won', 'lost') then
    raise exception 'This party already picked a store.' using errcode = 'P0001';
  end if;
  if v_bid is null then
    insert into public.party_bids (invite_id, store_id, ready_at, note)
    values (p_invite, p_store, p_ready_at, left(coalesce(trim(p_note), ''), 200)) returning id into v_bid;
  else
    update public.party_bids set status = 'active', ready_at = p_ready_at, note = left(coalesce(trim(p_note), ''), 200),
      revision = revision + 1 where id = v_bid;
    delete from public.party_bid_items where bid_id = v_bid;
  end if;

  for it in select * from private.party_buy_list(p_invite) loop
    total := total + 1;
    select l into line from jsonb_array_elements(p_lines) l where l->>'item_id' = it.item_id::text limit 1;
    v_avail := coalesce((line->>'available')::boolean, line is not null) and line is not null;
    v_price := case when jsonb_typeof(line->'unit_price_cents') = 'number' then (line->>'unit_price_cents')::numeric::integer end;
    v_swap := nullif(left(trim(coalesce(line->>'swap_name', '')), 80), '');
    if v_avail and (v_price is null or v_price < 1 or v_price > 500000) then
      raise exception 'Every drink you can fill needs a price between $0.01 and $5,000.' using errcode = 'P0001';
    end if;
    if not v_avail then v_price := null; end if;
    v_code := nullif(regexp_replace(coalesce(line->>'barcode', ''), '[^0-9]', '', 'g'), '');
    if v_code is not null and v_code !~ '^[0-9]{6,14}$' then
      raise exception 'A barcode should be 6 to 14 digits.' using errcode = 'P0001';
    end if;
    insert into public.party_bid_items (bid_id, item_id, qty, unit_price_cents, available, swap_name, barcode)
    values (v_bid, it.item_id, it.qty, v_price, v_avail, v_swap, v_code);
    if v_avail then
      covered := covered + 1;
      subtotal := subtotal + v_price::bigint * it.qty;
      -- Remember the price and barcode for next time. A swap is a different bottle, so it isn't remembered.
      if v_swap is null then
        insert into public.store_products (store_id, name_key, unit_price_cents, barcode)
        values (p_store, private.product_key(it.name), v_price, v_code)
        on conflict (store_id, name_key) do update set unit_price_cents = excluded.unit_price_cents,
          barcode = coalesce(excluded.barcode, public.store_products.barcode), updated_at = now();
      end if;
    end if;
  end loop;

  if total = 0 then raise exception 'This party has no drinks left to buy.' using errcode = 'P0001'; end if;
  if covered = 0 then raise exception 'Price at least one drink to send a quote.' using errcode = 'P0001'; end if;
  update public.party_bids set subtotal_cents = subtotal, items_covered = covered, items_total = total where id = v_bid;

  return jsonb_build_object('bid_id', v_bid, 'subtotal_cents', subtotal, 'items_covered', covered, 'items_total', total,
    'is_new', old_status is null or old_status = 'withdrawn', 'host_push', inv.host_push_token, 'invite_title', inv.title);
end;
$$;

create or replace function public.store_withdraw(p_store uuid, p_bid uuid)
returns boolean language sql security definer set search_path = '' as $$
  with u as (
    update public.party_bids set status = 'withdrawn' where id = p_bid and store_id = p_store and status = 'active' returning 1
  ) select exists (select 1 from u);
$$;

-- Quotes this store sent, newest first: waiting, won or lost. A lost quote shows the winning total, nothing else.
create or replace function public.store_quote_history(p_store uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(q order by (q->>'updated_at') desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'bid_id', b.id, 'invite_id', b.invite_id, 'status', b.status, 'subtotal_cents', b.subtotal_cents,
      'items_covered', b.items_covered, 'items_total', b.items_total,
      'ready_at', b.ready_at, 'ready_label', private.local_label(b.ready_at),
      'party_label', private.local_label(i.starts_at), 'guests', private.guest_band(i.id),
      'quotes_close_at', i.quotes_close_at, 'updated_at', b.updated_at,
      'winning_cents', case when b.status = 'lost' then (select w.subtotal_cents from public.party_bids w where w.id = i.picked_bid_id) end,
      'order_id', (select so.id from public.store_orders so where so.bid_id = b.id)
    ) as q
    from public.party_bids b join public.invites i on i.id = b.invite_id
    where b.store_id = p_store and b.updated_at > now() - interval '60 days'
    order by b.updated_at desc limit 200
  ) t;
$$;

-- Party orders, sales and win rate for this week and this month (Central time).
create or replace function public.store_earnings(p_store uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with bounds as (
    select (date_trunc('week', now() at time zone 'America/Chicago')) at time zone 'America/Chicago' as wk,
           (date_trunc('month', now() at time zone 'America/Chicago')) at time zone 'America/Chicago' as mo
  ), per as (
    select 'week' as k, wk as since from bounds union all select 'month', mo from bounds
  )
  select jsonb_object_agg(per.k, jsonb_build_object(
    'since', per.since,
    'orders', (select count(*) from public.store_orders so where so.store_id = p_store and so.status = 'completed' and so.completed_at >= per.since),
    'sales_cents', (select coalesce(sum(b.subtotal_cents), 0) from public.store_orders so join public.party_bids b on b.id = so.bid_id
                    where so.store_id = p_store and so.status = 'completed' and so.completed_at >= per.since),
    'quotes', (select count(*) from public.party_bids b where b.store_id = p_store and b.created_at >= per.since and b.status in ('won', 'lost')),
    'won', (select count(*) from public.party_bids b where b.store_id = p_store and b.created_at >= per.since and b.status = 'won'),
    'open', (select count(*) from public.store_orders so where so.store_id = p_store and so.status in ('new', 'accepted', 'ready'))
  ))
  from per;
$$;

-- The store's orders: picked quotes, with what each guest is coming to buy (first names only).
create or replace function public.store_order_list(p_store uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(o order by (o->>'ready_at')), '[]'::jsonb) from (
    select jsonb_build_object(
      'order_id', so.id, 'status', so.status, 'ready_at', so.ready_at, 'ready_label', private.local_label(so.ready_at),
      'pickup_by', i.pickup_by, 'pickup_label', private.local_label(i.pickup_by),
      'party_label', private.local_label(i.starts_at), 'guests', private.guest_band(i.id),
      'host_first_name', split_part(coalesce(nullif(trim(i.host_name), ''), 'Host'), ' ', 1),
      'subtotal_cents', b.subtotal_cents, 'status_note', so.status_note, 'created_at', so.created_at,
      'lines', (select coalesce(jsonb_agg(jsonb_build_object(
                  'item_id', l.item_id, 'name', r.name, 'qty', l.qty, 'unit_price_cents', l.unit_price_cents,
                  'available', l.available, 'swap_name', l.swap_name, 'barcode', l.barcode,
                  'claimed_by', (select coalesce(jsonb_agg(split_part(c.name, ' ', 1) order by c.created_at), '[]'::jsonb)
                                 from public.registry_claims c where c.item_id = l.item_id)
                ) order by r.position), '[]'::jsonb)
                from public.party_bid_items l join public.registry_items r on r.id = l.item_id where l.bid_id = b.id),
      'rating', (select jsonb_build_object('stars', sr.stars, 'note', sr.note) from public.store_ratings sr where sr.order_id = so.id)
    ) as o
    from public.store_orders so
    join public.party_bids b on b.id = so.bid_id
    join public.invites i on i.id = so.invite_id
    where so.store_id = p_store
      and (so.status in ('new', 'accepted', 'ready') or so.updated_at > now() - interval '30 days')
  ) t;
$$;

-- Bring the host's other quotes back when an order falls through before pickup.
create or replace function private.reopen_after_order(p_invite uuid)
returns void language sql security definer set search_path = '' as $$
  update public.invites set picked_bid_id = null where id = p_invite;
  update public.party_bids b set status = 'active'
  from public.invites i
  where b.invite_id = p_invite and i.id = p_invite and b.status = 'lost' and i.pickup_by > now();
$$;

-- new -> accepted -> ready -> completed. The store may decline a new or accepted order.
create or replace function public.store_set_order(p_store uuid, p_order uuid, p_status text, p_note text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  o record;
  ok boolean;
  inv record;
begin
  select * into o from public.store_orders where id = p_order and store_id = p_store for update;
  if not found then raise exception 'No such order.' using errcode = 'P0001'; end if;
  ok := (o.status = 'new' and p_status in ('accepted', 'declined'))
     or (o.status = 'accepted' and p_status in ('ready', 'declined'))
     or (o.status = 'ready' and p_status = 'completed');
  if not ok then raise exception 'That order can''t move to %.', p_status using errcode = 'P0001'; end if;
  update public.store_orders set status = p_status, status_note = left(coalesce(trim(p_note), ''), 200),
    accepted_at = case when p_status = 'accepted' then now() else accepted_at end,
    ready_marked_at = case when p_status = 'ready' then now() else ready_marked_at end,
    completed_at = case when p_status = 'completed' then now() else completed_at end,
    closed_at = case when p_status in ('completed', 'declined') then now() else closed_at end
  where id = p_order;
  if p_status = 'declined' then
    update public.party_bids set status = 'withdrawn' where id = o.bid_id;
    perform private.reopen_after_order(o.invite_id);
  end if;
  select title, host_push_token into inv from public.invites where id = o.invite_id;
  return jsonb_build_object('order_id', p_order, 'status', p_status, 'host_push', inv.host_push_token, 'invite_title', inv.title);
end;
$$;

-- Per-order fee when an order is picked up, if that fee is turned on.
create or replace function private.store_order_fee()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cfg record;
  s record;
begin
  if new.status = 'completed' and old.status is distinct from 'completed' then
    select * into cfg from private.store_fee_config where id;
    select fee_tier, trial_ends_at into s from public.stores where id = new.store_id;
    if cfg.mode in ('per_order', 'monthly_and_per_order') and cfg.per_order_cents > 0 then
      insert into public.store_fees (store_id, kind, order_id, amount_cents, status)
      values (new.store_id, 'per_order', new.id, cfg.per_order_cents,
              case when s.fee_tier = 'waived' or (s.trial_ends_at is not null and s.trial_ends_at > now()) then 'waived' else 'due' end)
      on conflict (order_id) do nothing;
    end if;
  end if;
  return new;
end;
$$;
create trigger store_orders_fee after update of status on public.store_orders for each row execute function private.store_order_fee();

-- Monthly listing fees for one month. A Drinkpicks admin (or a scheduled job) runs it once a month.
create or replace function public.accrue_monthly_fees(p_month date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  cfg record;
  n integer;
  m date := date_trunc('month', p_month)::date;
begin
  select * into cfg from private.store_fee_config where id;
  if cfg.mode not in ('monthly', 'monthly_and_per_order') then return 0; end if;
  insert into public.store_fees (store_id, kind, period_start, amount_cents, status)
  select s.id, 'monthly', m,
         case when s.fee_tier = 'founding' then cfg.founding_monthly_cents else cfg.monthly_cents end,
         case when s.fee_tier = 'waived' or (s.trial_ends_at is not null and s.trial_ends_at >= (m + interval '1 month')) then 'waived' else 'due' end
  from public.stores s
  where s.status = 'approved' and s.approved_at < (m + interval '1 month')
  on conflict (store_id, kind, period_start) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- What the store sees about its plan.
create or replace function public.store_billing(p_store uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'mode', c.mode,
    'monthly_cents', case when s.fee_tier = 'founding' then c.founding_monthly_cents when s.fee_tier = 'waived' then 0 else c.monthly_cents end,
    'per_order_cents', case when c.mode in ('per_order', 'monthly_and_per_order') then c.per_order_cents else 0 end,
    'fee_tier', s.fee_tier, 'trial_ends_at', s.trial_ends_at,
    'due_cents', (select coalesce(sum(amount_cents), 0) from public.store_fees f where f.store_id = s.id and f.status = 'due'),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('kind', f.kind, 'period_start', f.period_start, 'amount_cents', f.amount_cents,
                 'status', f.status, 'created_at', f.created_at) order by f.created_at desc), '[]'::jsonb)
               from (select * from public.store_fees where store_id = s.id order by created_at desc limit 12) f))
  from public.stores s, private.store_fee_config c
  where s.id = p_store and c.id;
$$;

-- Fee settings, read and changed by Drinkpicks admins through store-api.
create or replace function public.store_fee_config_get()
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(c) - 'id' from private.store_fee_config c where c.id;
$$;

-- percent_allowed is left out on purpose: it changes only by hand in the database, after a lawyer says yes.
create or replace function public.store_fee_config_set(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update private.store_fee_config set
    mode = coalesce(p->>'mode', mode),
    monthly_cents = coalesce((p->>'monthly_cents')::integer, monthly_cents),
    founding_monthly_cents = coalesce((p->>'founding_monthly_cents')::integer, founding_monthly_cents),
    per_order_cents = coalesce((p->>'per_order_cents')::integer, per_order_cents),
    percent_bps = coalesce((p->>'percent_bps')::integer, percent_bps),
    trial_days = coalesce((p->>'trial_days')::integer, trial_days),
    updated_at = now()
  where id;
exception when check_violation then
  raise exception 'Those fee settings aren''t allowed. A percentage of sales stays off until a lawyer says yes.' using errcode = 'P0001';
end;
$$;

-- ---------------------------------------------------------------- signing a store up (called by store-signup)
create or replace function public.store_create(p_user uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  sid uuid;
begin
  if exists (select 1 from public.stores where tabc_license_id = p->>'tabc_license_id') then
    raise exception 'This permit is already on Drinkpicks. Ask the person who signed it up to add you.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.store_members where user_id = p_user) >= 10 then
    raise exception 'Too many stores on one account.' using errcode = 'P0001';
  end if;
  insert into public.stores (name, tabc_license_id, tabc_license_type, tabc_trade_name, tabc_owner, tabc_status, tabc_expires,
    tabc_record, address, city, zip, lat, lon, phone, email, website, serve_radius_mi, pickup_note,
    checkout_system, checkout_other, order_hub)
  values (left(p->>'name', 80), p->>'tabc_license_id', p->>'tabc_license_type', coalesce(p->>'tabc_trade_name', ''),
    coalesce(p->>'tabc_owner', ''), coalesce(p->>'tabc_status', ''), nullif(p->>'tabc_expires', '')::date,
    coalesce(p->'tabc_record', '{}'::jsonb), p->>'address', p->>'city', p->>'zip',
    nullif(p->>'lat', '')::double precision, nullif(p->>'lon', '')::double precision,
    p->>'phone', lower(p->>'email'), nullif(p->>'website', ''), coalesce((p->>'serve_radius_mi')::smallint, 10),
    coalesce(p->>'pickup_note', ''), coalesce(nullif(p->>'checkout_system', ''), 'unknown'),
    left(coalesce(trim(p->>'checkout_other'), ''), 60), coalesce(nullif(p->>'order_hub', ''), 'unknown'))
  returning id into sid;
  insert into public.store_members (store_id, user_id, role) values (sid, p_user, 'owner');
  return sid;
end;
$$;

-- Settings a store may change itself.
create or replace function public.store_update(p_store uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.stores set
    name = coalesce(nullif(left(trim(p->>'name'), 80), ''), name),
    phone = coalesce(nullif(trim(p->>'phone'), ''), phone),
    email = coalesce(nullif(lower(trim(p->>'email')), ''), email),
    website = case when p ? 'website' then nullif(trim(p->>'website'), '') else website end,
    serve_radius_mi = coalesce((p->>'serve_radius_mi')::smallint, serve_radius_mi),
    pickup_note = case when p ? 'pickup_note' then left(coalesce(trim(p->>'pickup_note'), ''), 200) else pickup_note end,
    alert_email = coalesce((p->>'alert_email')::boolean, alert_email),
    accepting = coalesce((p->>'accepting')::boolean, accepting),
    checkout_system = coalesce(nullif(p->>'checkout_system', ''), checkout_system),
    checkout_other = case when p ? 'checkout_other' then left(coalesce(trim(p->>'checkout_other'), ''), 60) else checkout_other end,
    order_hub = coalesce(nullif(p->>'order_hub', ''), order_hub)
  where id = p_store;
end;
$$;

-- ---------------------------------------------------------------- Drinkpicks admins
create or replace function public.is_app_admin(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.app_admin a where a.user_id = p_user);
$$;

create or replace function public.admin_store_list()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', s.id, 'name', s.name, 'status', s.status, 'tabc_license_id', s.tabc_license_id, 'tabc_license_type', s.tabc_license_type,
    'tabc_trade_name', s.tabc_trade_name, 'tabc_owner', s.tabc_owner, 'tabc_status', s.tabc_status, 'tabc_expires', s.tabc_expires,
    'tabc_checked_at', s.tabc_checked_at, 'address', s.address, 'city', s.city, 'zip', s.zip, 'phone', s.phone, 'email', s.email,
    'website', s.website, 'serve_radius_mi', s.serve_radius_mi, 'fee_tier', s.fee_tier, 'review_note', s.review_note,
    'created_at', s.created_at, 'approved_at', s.approved_at,
    'checkout_system', s.checkout_system, 'checkout_other', s.checkout_other, 'order_hub', s.order_hub,
    'signed_up_by', (select u.email from public.store_members m join auth.users u on u.id = m.user_id
                     where m.store_id = s.id and m.role = 'owner' order by m.created_at limit 1)
  ) order by (s.status = 'pending') desc, s.created_at desc), '[]'::jsonb)
  from public.stores s;
$$;

create or replace function public.admin_review_store(p_store uuid, p_action text, p_note text, p_fee_tier text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s record;
  cfg record;
begin
  select * into s from public.stores where id = p_store for update;
  if not found then raise exception 'No such store.' using errcode = 'P0001'; end if;
  select * into cfg from private.store_fee_config where id;
  if p_action = 'approve' then
    update public.stores set status = 'approved', approved_at = coalesce(approved_at, now()),
      trial_ends_at = coalesce(trial_ends_at, now() + make_interval(days => cfg.trial_days)),
      fee_tier = coalesce(p_fee_tier, fee_tier), review_note = left(coalesce(p_note, ''), 300)
    where id = p_store;
    perform private.store_alert(p_store, 'store_approved', 'You''re approved', 'Party lists near you will show up here as hosts send them.');
  elsif p_action = 'reject' then
    update public.stores set status = 'rejected', review_note = left(coalesce(p_note, ''), 300) where id = p_store;
  elsif p_action = 'pause' then
    update public.stores set status = 'paused', review_note = left(coalesce(p_note, ''), 300) where id = p_store;
    perform private.store_alert(p_store, 'store_paused', 'Drinkpicks paused your store', coalesce(p_note, ''));
  elsif p_action = 'fee_tier' then
    update public.stores set fee_tier = p_fee_tier where id = p_store;
  else
    raise exception 'Bad action.' using errcode = 'P0001';
  end if;
  return jsonb_build_object('id', p_store, 'email', s.email, 'name', s.name, 'action', p_action);
end;
$$;

-- ---------------------------------------------------------------- the host side
-- Open the party's drink list to nearby stores. The party-quotes edge function finds the place on the
-- map first. Returns the stores told, so the function can email them.
create or replace function public.host_open_quotes(p_user uuid, p_invite uuid, p_pickup_by timestamptz, p_hours integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  inv record;
  pick timestamptz;
  close_at timestamptz;
  told jsonb;
begin
  select * into inv from public.invites where id = p_invite for update;
  if not found or inv.owner <> p_user then raise exception 'Only the host can do that.' using errcode = 'P0001'; end if;
  if inv.status <> 'active' then raise exception 'Send the invite first.' using errcode = 'P0001'; end if;
  if inv.picked_bid_id is not null then raise exception 'You already picked a store.' using errcode = 'P0001'; end if;
  if inv.lat is null then raise exception 'Add where the party is so nearby stores can see it.' using errcode = 'P0001'; end if;
  if not exists (select 1 from private.party_buy_list(p_invite)) then
    raise exception 'Add drinks to buy first.' using errcode = 'P0001';
  end if;
  pick := coalesce(p_pickup_by, private.tx_last_open_at_or_before(inv.starts_at));
  if pick is null or not private.tx_store_open(pick) then
    raise exception 'Pick a pickup time when stores are open: Monday to Saturday, 10 AM to 9 PM.' using errcode = 'P0001';
  end if;
  if pick > inv.starts_at then raise exception 'Pickup has to be before the party.' using errcode = 'P0001'; end if;
  if pick < now() + interval '2 hours' then
    raise exception 'Stores need at least 2 hours. Pick a later pickup time.' using errcode = 'P0001';
  end if;
  if p_hours not in (1, 2, 4, 8, 12, 24, 48) then raise exception 'Bad quote window.' using errcode = 'P0001'; end if;
  close_at := least(now() + make_interval(hours => p_hours), pick - interval '1 hour');
  if close_at < now() + interval '30 minutes' then
    raise exception 'That leaves stores too little time. Pick a later pickup time.' using errcode = 'P0001';
  end if;

  update public.invites set quotes_on = true, quotes_opened_at = coalesce(quotes_opened_at, now()),
    quotes_close_at = close_at, pickup_by = pick
  where id = p_invite;

  with near as (
    select s.id, s.name, s.email, s.alert_email,
           round(private.miles_between(s.lat, s.lon, inv.lat, inv.lon)::numeric, 1) as miles
    from public.stores s
    where s.status = 'approved' and s.accepting and s.lat is not null
      and private.miles_between(s.lat, s.lon, inv.lat, inv.lon) <= s.serve_radius_mi
      -- Tell each store about a party once.
      and not exists (select 1 from public.store_alerts a where a.store_id = s.id and a.invite_id = p_invite and a.kind = 'new_party')
  ), alerted as (
    select n.*, private.store_alert(n.id, 'new_party', 'New party list ' || n.miles || ' mi away',
      'Pickup by ' || private.local_label(pick) || '. Quotes close ' || private.local_label(close_at) || '.', p_invite) as alert_id
    from near n
  )
  select coalesce(jsonb_agg(jsonb_build_object('store_id', id, 'name', name, 'email', email, 'alert_email', alert_email,
    'miles', miles, 'alert_id', alert_id)), '[]'::jsonb) into told from alerted;

  return jsonb_build_object('pickup_by', pick, 'quotes_close_at', close_at, 'stores', told);
end;
$$;

create or replace function public.host_close_quotes(p_user uuid, p_invite uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.invites set quotes_close_at = least(coalesce(quotes_close_at, now()), now())
  where id = p_invite and owner = p_user and quotes_on;
  if not found then raise exception 'Only the host can do that.' using errcode = 'P0001'; end if;
end;
$$;

-- Pick one quote. The others are told they weren't picked.
create or replace function public.host_pick(p_user uuid, p_bid uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b record;
  inv record;
  oid uuid;
  stores jsonb;
begin
  select * into b from public.party_bids where id = p_bid for update;
  if not found then raise exception 'That quote is gone.' using errcode = 'P0001'; end if;
  select * into inv from public.invites where id = b.invite_id for update;
  if inv.owner <> p_user then raise exception 'Only the host can do that.' using errcode = 'P0001'; end if;
  if inv.picked_bid_id is not null then raise exception 'You already picked a store. Cancel it first to pick another.' using errcode = 'P0001'; end if;
  if b.status <> 'active' then raise exception 'That store took its quote back.' using errcode = 'P0001'; end if;
  if inv.pickup_by <= now() then raise exception 'The pickup time has passed.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.stores where id = b.store_id and status = 'approved') then
    raise exception 'That store is not taking orders right now.' using errcode = 'P0001';
  end if;

  update public.party_bids set status = 'won' where id = p_bid;
  update public.party_bids set status = 'lost' where invite_id = b.invite_id and id <> p_bid and status = 'active';
  insert into public.store_orders (bid_id, invite_id, store_id, ready_at) values (p_bid, b.invite_id, b.store_id, b.ready_at)
  on conflict (bid_id) do update set status = 'new', closed_at = null, status_note = ''
  returning id into oid;
  update public.invites set picked_bid_id = p_bid, quotes_close_at = least(quotes_close_at, now()) where id = b.invite_id;

  perform private.store_alert(b.store_id, 'bid_won', 'You won a party order',
    'Ready by ' || private.local_label(b.ready_at) || '. Accept it so guests know it''s set.', b.invite_id, p_bid, oid);
  perform private.store_alert(x.store_id, 'bid_lost', 'The host picked another store',
    'The picked quote was ' || to_char(b.subtotal_cents / 100.0, 'FM$999,990.00') || ' before tax. Yours was '
      || to_char(x.subtotal_cents / 100.0, 'FM$999,990.00') || '.', b.invite_id, x.id)
  from public.party_bids x where x.invite_id = b.invite_id and x.status = 'lost' and x.id <> p_bid
    and not exists (select 1 from public.store_alerts a where a.bid_id = x.id and a.kind = 'bid_lost' and a.created_at > now() - interval '1 minute');

  select coalesce(jsonb_agg(jsonb_build_object('store_id', s.id, 'name', s.name, 'email', s.email, 'alert_email', s.alert_email,
    'won', x.id = p_bid)), '[]'::jsonb) into stores
  from public.party_bids x join public.stores s on s.id = x.store_id
  where x.invite_id = b.invite_id and (x.id = p_bid or x.status = 'lost');

  return jsonb_build_object('order_id', oid, 'stores', stores);
end;
$$;

-- The host cancels the picked store before pickup. Other quotes come back.
create or replace function public.host_cancel_order(p_user uuid, p_invite uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  o record;
begin
  select so.* into o from public.store_orders so join public.invites i on i.id = so.invite_id
  where so.invite_id = p_invite and i.owner = p_user and so.status in ('new', 'accepted', 'ready')
  for update of so;
  if not found then raise exception 'There''s no open order to cancel.' using errcode = 'P0001'; end if;
  update public.store_orders set status = 'canceled', status_note = left(coalesce(p_reason, ''), 200), closed_at = now() where id = o.id;
  update public.party_bids set status = 'withdrawn' where id = o.bid_id;
  perform private.reopen_after_order(p_invite);
  perform private.store_alert(o.store_id, 'order_canceled', 'A host canceled their order',
    coalesce(nullif(trim(p_reason), ''), 'No need to set the bottles aside.'), p_invite, o.bid_id, o.id);
  return (select jsonb_build_object('store_id', s.id, 'email', s.email, 'alert_email', s.alert_email, 'name', s.name)
          from public.stores s where s.id = o.store_id);
end;
$$;

-- Everything the host sees about store quotes for one party. Signed-in host only.
create or replace function public.host_party_quotes(p_invite uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  inv record;
begin
  select * into inv from public.invites where id = p_invite;
  if not found or inv.owner <> (select auth.uid()) then raise exception 'Only the host can see quotes.' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'quotes_on', inv.quotes_on,
    'open', inv.quotes_on and inv.quotes_close_at > now() and inv.picked_bid_id is null,
    'quotes_close_at', inv.quotes_close_at,
    'pickup_by', inv.pickup_by,
    'default_pickup_by', private.tx_last_open_at_or_before(inv.starts_at),
    'has_place', inv.lat is not null or coalesce(nullif(trim(inv.address), ''), nullif(trim(inv.place_name), '')) is not null,
    'stores_in_range', (select count(*) from public.stores s where s.status = 'approved' and s.accepting and s.lat is not null and inv.lat is not null
                         and private.miles_between(s.lat, s.lon, inv.lat, inv.lon) <= s.serve_radius_mi),
    'stores_told', (select count(*) from public.store_alerts a where a.invite_id = p_invite and a.kind = 'new_party'),
    'picked_bid_id', inv.picked_bid_id,
    'order', (select jsonb_build_object('order_id', so.id, 'status', so.status, 'ready_at', so.ready_at, 'status_note', so.status_note,
               'rating', (select sr.stars from public.store_ratings sr where sr.order_id = so.id))
              from public.store_orders so where so.invite_id = p_invite and so.status not in ('canceled', 'declined')
              order by so.created_at desc limit 1),
    'quotes', (select coalesce(jsonb_agg(q order by (q->>'status') = 'won' desc, (q->>'items_covered')::int desc, (q->>'subtotal_cents')::int), '[]'::jsonb) from (
      select jsonb_build_object(
        'bid_id', b.id, 'status', b.status, 'subtotal_cents', b.subtotal_cents, 'items_covered', b.items_covered, 'items_total', b.items_total,
        'ready_at', b.ready_at, 'note', b.note, 'updated_at', b.updated_at, 'revision', b.revision,
        'store', jsonb_build_object('id', s.id, 'name', s.name, 'address', s.address, 'city', s.city, 'zip', s.zip, 'phone', s.phone,
          'website', s.website, 'pickup_note', s.pickup_note, 'lat', s.lat, 'lon', s.lon,
          'miles', round(private.miles_between(s.lat, s.lon, inv.lat, inv.lon)::numeric, 1),
          'permit', s.tabc_license_type || ' ' || s.tabc_license_id, 'rating', private.store_rating(s.id)),
        'list_changed', exists (select 1 from private.party_buy_list(p_invite) pl
                                left join public.party_bid_items l on l.bid_id = b.id and l.item_id = pl.item_id
                                where l.item_id is null or l.qty <> pl.qty),
        'lines', (select coalesce(jsonb_agg(jsonb_build_object('item_id', l.item_id, 'name', r.name, 'qty', l.qty,
                    'unit_price_cents', l.unit_price_cents, 'available', l.available, 'swap_name', l.swap_name) order by r.position), '[]'::jsonb)
                  from public.party_bid_items l join public.registry_items r on r.id = l.item_id where l.bid_id = b.id)
      ) as q
      from public.party_bids b join public.stores s on s.id = b.store_id
      where b.invite_id = p_invite and b.status in ('active', 'won', 'lost')
    ) t)
  );
end;
$$;
revoke all on function public.host_party_quotes(uuid) from public, anon;
grant execute on function public.host_party_quotes(uuid) to authenticated;

-- The host rates the store after pickup.
create or replace function public.host_rate_store(p_order uuid, p_stars integer, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  o record;
begin
  select so.* into o from public.store_orders so join public.invites i on i.id = so.invite_id
  where so.id = p_order and i.owner = (select auth.uid());
  if not found then raise exception 'Only the host can rate this store.' using errcode = 'P0001'; end if;
  if o.status not in ('ready', 'completed') then raise exception 'Rate the store after pickup.' using errcode = 'P0001'; end if;
  insert into public.store_ratings (order_id, store_id, invite_id, stars, note)
  values (p_order, o.store_id, o.invite_id, p_stars, left(coalesce(p_note, ''), 300))
  on conflict (order_id) do update set stars = excluded.stars, note = excluded.note;
end;
$$;
revoke all on function public.host_rate_store(uuid, integer, text) from public, anon;
grant execute on function public.host_rate_store(uuid, integer, text) to authenticated;

-- What a guest needs to buy at the picked store. Used by invite-public (service role).
create or replace function public.invite_picked_store(p_invite uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', s.name, 'address', s.address, 'city', s.city, 'zip', s.zip, 'phone', s.phone, 'pickup_note', s.pickup_note,
    'lat', s.lat, 'lon', s.lon, 'ready_at', so.ready_at, 'pickup_by', i.pickup_by, 'status', so.status,
    'prices', (select coalesce(jsonb_object_agg(l.item_id, l.unit_price_cents) filter (where l.available), '{}'::jsonb)
               from public.party_bid_items l where l.bid_id = b.id))
  from public.invites i
  join public.party_bids b on b.id = i.picked_bid_id
  join public.stores s on s.id = b.store_id
  join public.store_orders so on so.bid_id = b.id and so.status in ('new', 'accepted', 'ready', 'completed')
  where i.id = p_invite;
$$;

-- ---------------------------------------------------------------- when a party changes
create or replace function private.invite_store_watch()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'canceled' and old.status is distinct from 'canceled' then
    update public.party_bids set status = 'withdrawn' where invite_id = new.id and status = 'active';
    perform private.store_alert(so.store_id, 'party_canceled', 'A party was canceled', 'No need to set the bottles aside.', new.id, so.bid_id, so.id)
    from public.store_orders so where so.invite_id = new.id and so.status in ('new', 'accepted', 'ready');
    update public.store_orders set status = 'canceled', status_note = 'The party was canceled.', closed_at = now()
    where invite_id = new.id and status in ('new', 'accepted', 'ready');
    new.quotes_close_at := least(coalesce(new.quotes_close_at, now()), now());
    new.picked_bid_id := null;
  elsif new.starts_at is distinct from old.starts_at and new.quotes_on then
    perform private.store_alert(x.store_id, 'party_changed', 'A party you quoted moved',
      'It now starts ' || private.local_label(new.starts_at) || '. Check your ready time.', new.id, x.id)
    from public.party_bids x where x.invite_id = new.id and x.status in ('active', 'won');
  end if;
  return new;
end;
$$;
create trigger invites_store_watch before update of status, starts_at on public.invites
for each row execute function private.invite_store_watch();

-- ---------------------------------------------------------------- who may call what
-- Helpers stay private. The functions the edge functions call live in public (PostgREST only serves
-- public) but only the server's service role may run them: browsers can't call them directly.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'private' and p.proname in ('store_alert', 'party_buy_list', 'guest_band', 'store_rating',
             'party_open_for', 'reopen_after_order', 'local_label', 'invite_quotes_guard', 'invite_store_watch', 'store_order_fee', 'product_key'))
       or (n.nspname = 'public' and p.proname in ('store_parties', 'store_quote', 'store_withdraw', 'store_order_list',
             'store_set_order', 'accrue_monthly_fees', 'store_billing', 'store_create', 'store_update', 'is_app_admin',
             'admin_store_list', 'admin_review_store', 'host_open_quotes', 'host_close_quotes', 'host_pick',
             'host_cancel_order', 'invite_picked_store', 'store_fee_config_get', 'store_fee_config_set',
             'store_quote_history', 'store_earnings'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end;
$$;
