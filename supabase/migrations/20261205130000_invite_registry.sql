-- Drink registry and invite settings (F3).
-- The registry is the hero of an invite, like a shower registry: the host lists the party's drinks with how
-- many are needed and how many the host already has. A guest claims one bottle per tap and buys it
-- themself at a store (Total Wine or Spec's). Drinkpicks never sells alcohol and takes no money for it.
-- Guests never touch these tables directly: the registry-claim and store-click edge functions use the
-- service role, check the invite token and rate-limit every call. Hosts manage their own rows through RLS.

-- ---------------------------------------------------------------- invite settings
alter table public.invites
  add column title_style text not null default 'classic' check (title_style in ('classic', 'modern', 'wide')),
  add column all_day boolean not null default false,
  add column approve_guests boolean not null default false,
  add column show_guest_list boolean not null default true,
  add column registry_on boolean not null default true,
  -- The host's own pay links for Chip in: [{ "app": "venmo", "handle": "glen" }]. Extras only, never drinks.
  add column chip_in_links jsonb not null default '[]'::jsonb
    check (jsonb_typeof(chip_in_links) = 'array' and jsonb_array_length(chip_in_links) <= 3),
  -- For cover_kind 'color' a palette id, for 'emoji' up to a few emoji.
  add column cover_value text check (char_length(cover_value) <= 40),
  -- Where the party is, for the forecast and the map. Set by the server from the address or place.
  add column lat double precision check (lat between -90 and 90),
  add column lon double precision check (lon between -180 and 180),
  add column geo_query text check (char_length(geo_query) <= 300);

alter table public.invites drop constraint if exists invites_cover_kind_check;
alter table public.invites add constraint invites_cover_kind_check
  check (cover_kind in ('party', 'bar', 'classic', 'upload', 'color', 'emoji'));

-- With Approve guests on, a new answer waits for the host. The address shows only once approved.
alter table public.invite_rsvps add column approved boolean not null default true;

-- The host can approve an answer, and change nothing else on it.
revoke update on public.invite_rsvps from authenticated;
grant update (approved) on public.invite_rsvps to authenticated;
create policy "Host approves answers" on public.invite_rsvps for update to authenticated
  using (private.is_invite_host(invite_id)) with check (private.is_invite_host(invite_id));

-- ---------------------------------------------------------------- registry items
create table public.registry_items (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid not null references public.invites (id) on delete cascade,
  -- The party item on the host's phone this row comes from. Null for a guest's suggestion.
  local_item_id text check (char_length(local_item_id) <= 64),
  name text not null check (char_length(name) between 1 and 80),
  category text check (char_length(category) <= 40),
  image_url text check (image_url ~ '^https://' and char_length(image_url) <= 400),
  qty_needed smallint not null default 1 check (qty_needed between 0 and 50),
  qty_host_has smallint not null default 0 check (qty_host_has between 0 and 50),
  -- 'listed' is on the registry. 'suggested' came from a guest and waits for the host.
  status text not null default 'listed' check (status in ('listed', 'suggested')),
  suggested_by text check (char_length(suggested_by) <= 60),
  suggested_key text check (suggested_key ~ '^[A-Za-z0-9_-]{16,64}$'),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  unique (invite_id, local_item_id)
);
create index registry_items_invite_idx on public.registry_items (invite_id, status, position);

-- One row per bottle a guest said they'll buy and bring.
create table public.registry_claims (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.registry_items (id) on delete cascade,
  invite_id uuid not null references public.invites (id) on delete cascade,
  voter_key text not null check (voter_key ~ '^[A-Za-z0-9_-]{16,64}$'),
  rsvp_id uuid references public.invite_rsvps (id) on delete set null,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);
create index registry_claims_item_idx on public.registry_claims (item_id);
create index registry_claims_invite_idx on public.registry_claims (invite_id, voter_key);
create index registry_claims_rsvp_idx on public.registry_claims (rsvp_id);

-- Guests vote on drinks they want, listed or suggested. One vote per device per drink.
create table public.registry_votes (
  item_id uuid not null references public.registry_items (id) on delete cascade,
  invite_id uuid not null references public.invites (id) on delete cascade,
  voter_key text not null check (voter_key ~ '^[A-Za-z0-9_-]{16,64}$'),
  created_at timestamptz not null default now(),
  primary key (item_id, voter_key)
);
create index registry_votes_invite_idx on public.registry_votes (invite_id);

-- Taps on a store button, so the host (and later a store partner) can see what was bought where.
-- No order, price or money is ever stored: the store sells, Drinkpicks only opens its page.
create table public.store_clicks (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid not null references public.invites (id) on delete cascade,
  item_id uuid references public.registry_items (id) on delete set null,
  store text not null check (store in ('totalwine', 'specs')),
  voter_key text check (voter_key ~ '^[A-Za-z0-9_-]{16,64}$'),
  created_at timestamptz not null default now()
);
create index store_clicks_invite_idx on public.store_clicks (invite_id, created_at);
create index store_clicks_item_idx on public.store_clicks (item_id);

alter table public.registry_items enable row level security;
alter table public.registry_claims enable row level security;
alter table public.registry_votes enable row level security;
alter table public.store_clicks enable row level security;

create policy "Host manages registry" on public.registry_items for all to authenticated
  using (private.is_invite_host(invite_id)) with check (private.is_invite_host(invite_id));
create policy "Host reads claims" on public.registry_claims for select to authenticated using (private.is_invite_host(invite_id));
create policy "Host removes a claim" on public.registry_claims for delete to authenticated using (private.is_invite_host(invite_id));
create policy "Host reads registry votes" on public.registry_votes for select to authenticated using (private.is_invite_host(invite_id));
create policy "Host reads store taps" on public.store_clicks for select to authenticated using (private.is_invite_host(invite_id));

-- ---------------------------------------------------------------- claim one bottle, safely
-- Locks the item so two guests can't take the last bottle at once.
-- Returns how many are still open after this claim, or -1 when none are open, -2 when the item
-- is not on this registry, -3 when this guest already claimed 6 of it.
create or replace function public.registry_claim(p_invite uuid, p_item uuid, p_voter text, p_name text, p_rsvp uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  it record;
  taken integer;
  mine integer;
begin
  select id, qty_needed, qty_host_has into it
  from public.registry_items
  where id = p_item and invite_id = p_invite and status = 'listed'
  for update;
  if not found then return -2; end if;
  select count(*) into taken from public.registry_claims where item_id = p_item;
  if it.qty_needed - it.qty_host_has - taken <= 0 then return -1; end if;
  select count(*) into mine from public.registry_claims where item_id = p_item and voter_key = p_voter;
  if mine >= 6 then return -3; end if;
  insert into public.registry_claims (item_id, invite_id, voter_key, rsvp_id, name)
  values (p_item, p_invite, p_voter, p_rsvp, left(p_name, 60));
  return it.qty_needed - it.qty_host_has - taken - 1;
end;
$$;
revoke execute on function public.registry_claim(uuid, uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.registry_claim(uuid, uuid, text, text, uuid) to service_role;
