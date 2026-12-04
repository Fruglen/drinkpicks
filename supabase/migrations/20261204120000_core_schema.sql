-- Drinkpicks core schema (M1 features, ready for M3 sync).
-- Mirrors the local SQLite schema in app/src/data/migrations.ts.
-- Every user-owned row has user_id = auth.uid(). Row Level Security on every table:
-- users read and write only their own rows; friends can read a shared bar (see bar_item policy).
-- Ids are text so the app's local ids sync unchanged.
-- Texas rules: no price, cart, order or payment tables for alcohol. party_extra is for
-- food, ice, mixers, cups and venue only, paid outside the app (Venmo / Cash App links).

-- ---------------------------------------------------------------- profile
create table public.profile (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  age_confirmed_at timestamptz,
  onboarded boolean not null default false,
  weekend_check_on boolean not null default false,
  weekend_check_day smallint not null default 5 check (weekend_check_day between 1 and 7),
  weekend_check_time text not null default '18:00' check (weekend_check_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  sound_on boolean not null default true,
  haptics_on boolean not null default true,
  visibility text not null default 'private' check (visibility in ('public', 'friends', 'private')),
  venmo_handle text,
  cashapp_handle text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- A profile row is made for every new account (email sign-in).
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profile (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- friends (accounts)
-- Real friendships between accounts. A row per direction once accepted.
create table public.friendship (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  friend_user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (user_id, friend_user_id),
  check (user_id <> friend_user_id)
);
create index friendship_friend_idx on public.friendship (friend_user_id);

-- True when viewer and owner are accepted friends (either direction).
create function public.are_friends(owner uuid, viewer uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendship f
    where f.status = 'accepted'
      and ((f.user_id = owner and f.friend_user_id = viewer)
        or (f.user_id = viewer and f.friend_user_id = owner))
  );
$$;

-- Who may see this owner's bar: public, or friends when set to friends.
create function public.can_see_bar(owner uuid, viewer uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select owner = viewer or exists (
    select 1 from public.profile p
    where p.id = owner
      and (p.visibility = 'public'
        or (p.visibility = 'friends' and public.are_friends(owner, viewer)))
  );
$$;

-- ---------------------------------------------------------------- catalog (shared, read-only)
create table public.catalog_bottle (
  id text primary key,
  name text not null,
  brand text,
  category text not null,
  default_size_ml integer check (default_size_ml > 0),
  barcode text,
  image text
);
create index catalog_bottle_barcode_idx on public.catalog_bottle (barcode);

-- ---------------------------------------------------------------- bar
create table public.bar_item (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  catalog_id text references public.catalog_bottle (id) on delete set null,
  name text not null,
  category text not null,
  size_ml integer check (size_ml > 0),
  level real not null default 1 check (level between 0 and 1),
  status text not null default 'full' check (status in ('full', 'half', 'low', 'empty')),
  bought_at_store text,
  price_paid numeric(10, 2) check (price_paid >= 0), -- the user's own note of what they paid; never shown to others
  image_uri text,
  rating smallint check (rating between 1 and 5),
  notes text,
  visible_to_friends boolean not null default true,
  is_sample boolean not null default false,
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index bar_item_user_idx on public.bar_item (user_id) where deleted_at is null;
create index bar_item_catalog_idx on public.bar_item (catalog_id);

create table public.level_reading (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bar_item_id text not null references public.bar_item (id) on delete cascade,
  level real not null check (level between 0 and 1),
  source text not null check (source in ('tap', 'scan', 'restock')),
  created_at timestamptz not null default now()
);
create index level_reading_item_idx on public.level_reading (bar_item_id, created_at);
create index level_reading_user_idx on public.level_reading (user_id);

create table public.wishlist_item (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  category text,
  image_uri text,
  from_friend_id text,
  created_at timestamptz not null default now()
);
create index wishlist_item_user_idx on public.wishlist_item (user_id);

-- ---------------------------------------------------------------- friends (contacts, groups)
-- The user's own friend list as shown in the app (includes sample friends until sync).
create table public.friend (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  friend_user_id uuid references auth.users (id) on delete set null,
  name text not null,
  initials text not null,
  color text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index friend_user_idx on public.friend (user_id);
create index friend_friend_user_idx on public.friend (friend_user_id);

create table public.friend_group (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  is_sample boolean not null default false
);
create index friend_group_user_idx on public.friend_group (user_id);

create table public.friend_group_member (
  group_id text not null references public.friend_group (id) on delete cascade,
  friend_id text not null references public.friend (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (group_id, friend_id)
);
create index friend_group_member_friend_idx on public.friend_group_member (friend_id);
create index friend_group_member_user_idx on public.friend_group_member (user_id);

-- ---------------------------------------------------------------- parties
create table public.party (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade, -- the host
  title text not null,
  date_time timestamptz not null,
  place text,
  guests_only_list boolean not null default true,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index party_user_idx on public.party (user_id, date_time);

create table public.party_guest (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  party_id text not null references public.party (id) on delete cascade,
  guest_user_id uuid references auth.users (id) on delete set null,
  name text not null,
  initials text,
  color text,
  rsvp text not null default 'invited' check (rsvp in ('yes', 'maybe', 'no', 'invited')),
  not_drinking boolean not null default false
);
create index party_guest_party_idx on public.party_guest (party_id);
create index party_guest_user_idx on public.party_guest (user_id);

-- Drinks are covered from the host's bar, claimed (a guest brings it) or gifted through a
-- store. Never paid for in Drinkpicks.
create table public.party_item (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  party_id text not null references public.party (id) on delete cascade,
  name text not null,
  category text,
  image_key text,
  qty integer not null default 1 check (qty > 0),
  unit text,
  source text not null default 'needed' check (source in ('from_bar', 'claimed', 'gifted', 'needed')),
  claimed_by text,
  bar_item_id text references public.bar_item (id) on delete set null,
  went_fast boolean not null default false,
  sort integer not null default 0
);
create index party_item_party_idx on public.party_item (party_id);
create index party_item_user_idx on public.party_item (user_id);
create index party_item_bar_item_idx on public.party_item (bar_item_id);

create table public.party_suggestion (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  party_id text not null references public.party (id) on delete cascade,
  name text not null,
  image_key text,
  suggested_by text not null,
  votes integer not null default 0 check (votes >= 0),
  added boolean not null default false,
  created_at timestamptz not null default now()
);
create index party_suggestion_party_idx on public.party_suggestion (party_id);
create index party_suggestion_user_idx on public.party_suggestion (user_id);

-- Chip-in for non-alcohol costs only (food, ice, mixers, cups, venue). Money moves in
-- Venmo or Cash App, never through Drinkpicks.
create table public.party_extra (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  party_id text not null references public.party (id) on delete cascade,
  label text not null,
  amount numeric(10, 2) not null check (amount >= 0),
  payee_handle text not null,
  payee_app text not null check (payee_app in ('venmo', 'cashapp')),
  paid_by jsonb not null default '[]'::jsonb
);
create index party_extra_party_idx on public.party_extra (party_id);
create index party_extra_user_idx on public.party_extra (user_id);

-- ---------------------------------------------------------------- restock
create table public.restock_list_item (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bar_item_id text references public.bar_item (id) on delete cascade,
  name text not null,
  category text,
  qty integer not null default 1 check (qty between 1 and 24),
  dismissed boolean not null default false,
  created_at timestamptz not null default now()
);
create index restock_list_item_user_idx on public.restock_list_item (user_id);
create index restock_list_item_bar_item_idx on public.restock_list_item (bar_item_id);

-- A hand-off to a store's own site or app (the store sells and delivers).
create table public.handoff_log (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  store text not null check (store in ('instacart', 'ubereats', 'doordash', 'totalwine', 'specs')),
  items jsonb not null,
  created_at timestamptz not null default now(),
  received_at timestamptz
);
create index handoff_log_user_idx on public.handoff_log (user_id, created_at);

-- ---------------------------------------------------------------- scans
create table public.scan_log (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  bottles_found integer not null check (bottles_found >= 0),
  mode text not null check (mode in ('demo', 'live'))
);
create index scan_log_user_idx on public.scan_log (user_id, created_at);

-- ---------------------------------------------------------------- updated_at
create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create trigger profile_touch before update on public.profile for each row execute function public.touch_updated_at();
create trigger bar_item_touch before update on public.bar_item for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- Row Level Security
alter table public.profile enable row level security;
alter table public.friendship enable row level security;
alter table public.catalog_bottle enable row level security;
alter table public.bar_item enable row level security;
alter table public.level_reading enable row level security;
alter table public.wishlist_item enable row level security;
alter table public.friend enable row level security;
alter table public.friend_group enable row level security;
alter table public.friend_group_member enable row level security;
alter table public.party enable row level security;
alter table public.party_guest enable row level security;
alter table public.party_item enable row level security;
alter table public.party_suggestion enable row level security;
alter table public.party_extra enable row level security;
alter table public.restock_list_item enable row level security;
alter table public.handoff_log enable row level security;
alter table public.scan_log enable row level security;

-- profile: own row, plus the profile of anyone whose bar you may see (name on their bar,
-- and their Venmo / Cash App handle for a party chip-in).
create policy "profile: read own or visible" on public.profile
  for select to authenticated
  using (id = (select auth.uid()) or public.can_see_bar(id, (select auth.uid())));
create policy "profile: update own" on public.profile
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- friendship: both people see the row; only the sender creates it; the receiver accepts.
create policy "friendship: read mine" on public.friendship
  for select to authenticated
  using (user_id = (select auth.uid()) or friend_user_id = (select auth.uid()));
create policy "friendship: send" on public.friendship
  for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');
create policy "friendship: accept" on public.friendship
  for update to authenticated
  using (friend_user_id = (select auth.uid())) with check (friend_user_id = (select auth.uid()));
create policy "friendship: remove" on public.friendship
  for delete to authenticated
  using (user_id = (select auth.uid()) or friend_user_id = (select auth.uid()));

-- catalog: everyone signed in reads; nobody writes from the app.
create policy "catalog: read" on public.catalog_bottle
  for select to authenticated using (true);

-- bar_item: owner does everything; friends (or anyone, when public) read bottles marked
-- visible, never deleted ones.
create policy "bar_item: owner all" on public.bar_item
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "bar_item: shared read" on public.bar_item
  for select to authenticated
  using (visible_to_friends and deleted_at is null and public.can_see_bar(user_id, (select auth.uid())));

-- Owner-only tables.
create policy "level_reading: owner all" on public.level_reading for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "wishlist_item: owner all" on public.wishlist_item for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "friend: owner all" on public.friend for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "friend_group: owner all" on public.friend_group for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "friend_group_member: owner all" on public.friend_group_member for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "party: owner all" on public.party for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "party_guest: owner all" on public.party_guest for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "party_item: owner all" on public.party_item for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "party_suggestion: owner all" on public.party_suggestion for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "party_extra: owner all" on public.party_extra for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "restock_list_item: owner all" on public.restock_list_item for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "handoff_log: owner all" on public.handoff_log for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "scan_log: owner all" on public.scan_log for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Helper functions are not callable directly by anonymous visitors.
revoke execute on function public.are_friends(uuid, uuid) from public, anon;
revoke execute on function public.can_see_bar(uuid, uuid) from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.are_friends(uuid, uuid) to authenticated;
grant execute on function public.can_see_bar(uuid, uuid) to authenticated;
