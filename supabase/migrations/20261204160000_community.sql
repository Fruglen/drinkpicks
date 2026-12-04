-- Community features: party share links, public crowd lists, votes, recaps (ratings),
-- local trending, top hosts, and the safety tools that come with them (report, block, hide,
-- auto-hide). Plus crash reports and in-app feedback.
--
-- Texas / TABC: nothing here prices, sells or pays for alcohol. No money columns.
-- Privacy: guests who open a share link without the app are anonymous. They send only a random
-- device key (made in their browser) so one person gets one vote. No names, emails or IPs.
-- drink_signal is anonymous on purpose (no user id, no party id) so it can train a future
-- drink-prediction model without tracing anything back to a person.

-- ---------------------------------------------------------------- shared parties and lists
create table public.shared_party (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  local_id text not null check (char_length(local_id) between 1 and 64),
  share_token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  title text not null check (char_length(title) between 1 and 80),
  host_name text not null default '' check (char_length(host_name) <= 60),
  kind text not null default 'other' check (kind in ('birthday', 'wedding', 'ceremony', 'graduation', 'game_night', 'other')),
  kind_label text check (char_length(kind_label) <= 40),
  crowd text check (crowd in ('african', 'black_american', 'hispanic', 'caribbean', 'mixed', 'other')),
  city text check (char_length(city) <= 60),
  party_date timestamptz,
  guest_count integer check (guest_count between 1 and 1000),
  -- Public crowd list: shown in Browse lists, with this title ("Nigerian wedding").
  is_public boolean not null default false,
  list_title text check (char_length(list_title) <= 60),
  hidden boolean not null default false,
  hidden_reason text,
  copies integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner, local_id)
);
create index shared_party_public_idx on public.shared_party (is_public, hidden, city);

create table public.shared_party_item (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references public.shared_party (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  category text not null default 'Other' check (char_length(category) <= 40),
  qty integer not null default 1 check (qty between 1 and 999),
  unit text check (char_length(unit) <= 20),
  position integer not null default 0,
  covered boolean not null default false
);
create index shared_party_item_party_idx on public.shared_party_item (party_id, position);

-- One vote per device per drink. voter_key is random, made by the guest's browser or app.
create table public.drink_vote (
  item_id uuid not null references public.shared_party_item (id) on delete cascade,
  voter_key text not null check (voter_key ~ '^[A-Za-z0-9_-]{16,64}$'),
  created_at timestamptz not null default now(),
  primary key (item_id, voter_key)
);

-- Recap: guests rate what they drank, 1 to 5.
create table public.drink_rating (
  item_id uuid not null references public.shared_party_item (id) on delete cascade,
  rater_key text not null check (rater_key ~ '^[A-Za-z0-9_-]{16,64}$'),
  stars smallint not null check (stars between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (item_id, rater_key)
);

alter table public.shared_party enable row level security;
alter table public.shared_party_item enable row level security;
alter table public.drink_vote enable row level security;
alter table public.drink_rating enable row level security;

-- ---------------------------------------------------------------- safety
create table public.user_block (
  blocker uuid not null default auth.uid() references auth.users (id) on delete cascade,
  blocked uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
alter table public.user_block enable row level security;
create policy "See my blocks" on public.user_block for select to authenticated using (blocker = auth.uid());
create policy "Block someone" on public.user_block for insert to authenticated with check (blocker = auth.uid());
create policy "Unblock someone" on public.user_block for delete to authenticated using (blocker = auth.uid());

create table public.content_report (
  id uuid primary key default gen_random_uuid(),
  reporter uuid default auth.uid() references auth.users (id) on delete set null,
  reporter_key text check (reporter_key ~ '^[A-Za-z0-9_-]{16,64}$'),
  target_kind text not null check (target_kind in ('party', 'list', 'user')),
  target_id text not null check (char_length(target_id) between 1 and 64),
  reason text not null check (reason in ('abuse', 'hate', 'sexual', 'spam', 'underage', 'unsafe_drinking', 'other')),
  note text check (char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at timestamptz not null default now(),
  check (reporter is not null or reporter_key is not null)
);
create unique index content_report_once_user on public.content_report (reporter, target_kind, target_id) where reporter is not null;
create unique index content_report_once_key on public.content_report (reporter_key, target_kind, target_id) where reporter_key is not null;
alter table public.content_report enable row level security;
create policy "See my reports" on public.content_report for select to authenticated using (reporter = auth.uid());
create policy "Report content" on public.content_report for insert to authenticated
  with check (reporter = auth.uid() and status = 'open');

-- ---------------------------------------------------------------- crash reports and feedback
create table public.crash_report (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  message text not null check (char_length(message) between 1 and 2000),
  stack text check (char_length(stack) <= 8000),
  fatal boolean not null default false,
  app_version text check (char_length(app_version) <= 30),
  os text check (char_length(os) <= 30),
  created_at timestamptz not null default now()
);
alter table public.crash_report enable row level security;
create policy "Send a crash report" on public.crash_report for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  message text not null check (char_length(message) between 1 and 2000),
  reply_to text check (char_length(reply_to) <= 200),
  app_version text check (char_length(app_version) <= 30),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
create policy "Send feedback" on public.feedback for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

-- ---------------------------------------------------------------- anonymous drink signals
-- For trending and a future prediction model. No user id, no party id, no device key.
create table public.drink_signal (
  id bigint generated always as identity primary key,
  drink text not null check (char_length(drink) between 2 and 80),
  event text not null check (event in ('planned', 'voted', 'rated', 'copied', 'claimed')),
  stars smallint check (stars between 1 and 5),
  kind text check (kind in ('birthday', 'wedding', 'ceremony', 'graduation', 'game_night', 'other')),
  crowd text check (crowd in ('african', 'black_american', 'hispanic', 'caribbean', 'mixed', 'other')),
  city text check (char_length(city) <= 60),
  guests_band text check (guests_band in ('1-10', '11-25', '26-50', '51+')),
  created_on date not null default current_date
);
create index drink_signal_city_day_idx on public.drink_signal (lower(city), created_on);
alter table public.drink_signal enable row level security;
-- No policies: written and read only by the functions below.

-- ---------------------------------------------------------------- helpers (private schema)
create or replace function private.norm_city(c text)
returns text language sql immutable set search_path = '' as $$
  select nullif(lower(trim(regexp_replace(coalesce(c, ''), '\s+', ' ', 'g'))), '');
$$;

create or replace function private.guests_band(n integer)
returns text language sql immutable set search_path = '' as $$
  select case when n is null then null when n <= 10 then '1-10' when n <= 25 then '11-25' when n <= 50 then '26-50' else '51+' end;
$$;

create or replace function private.is_blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select a is not null and b is not null and exists (
    select 1 from public.user_block where (blocker = a and blocked = b) or (blocker = b and blocked = a)
  );
$$;
revoke execute on function private.is_blocked_between(uuid, uuid) from public, anon;
grant execute on function private.is_blocked_between(uuid, uuid) to authenticated;
revoke execute on function private.norm_city(text), private.guests_band(integer) from public;

-- Shared parties: owners manage their own. Signed-in people can read public, visible lists
-- from people they have not blocked (and who have not blocked them).
create policy "Owner manages shared party" on public.shared_party for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());
create policy "Read public lists" on public.shared_party for select to authenticated
  using (is_public and not hidden and not private.is_blocked_between(owner, auth.uid()));

create policy "Owner manages items" on public.shared_party_item for all to authenticated
  using (exists (select 1 from public.shared_party p where p.id = party_id and p.owner = auth.uid()))
  with check (exists (select 1 from public.shared_party p where p.id = party_id and p.owner = auth.uid()));
create policy "Read items of public lists" on public.shared_party_item for select to authenticated
  using (exists (select 1 from public.shared_party p where p.id = party_id and p.is_public and not p.hidden
    and not private.is_blocked_between(p.owner, auth.uid())));

-- Owners can see the votes and ratings on their own parties. Everyone else goes through the
-- functions below, which return counts only.
create policy "Owner reads votes" on public.drink_vote for select to authenticated
  using (exists (select 1 from public.shared_party_item i join public.shared_party p on p.id = i.party_id where i.id = item_id and p.owner = auth.uid()));
create policy "Owner reads ratings" on public.drink_rating for select to authenticated
  using (exists (select 1 from public.shared_party_item i join public.shared_party p on p.id = i.party_id where i.id = item_id and p.owner = auth.uid()));

-- Three different people report the same thing: hide it until someone reviews it.
create or replace function private.auto_hide_reported()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  select count(distinct coalesce(reporter::text, reporter_key)) into n
  from public.content_report
  where target_kind = new.target_kind and target_id = new.target_id and status = 'open';
  if n >= 3 and new.target_kind in ('party', 'list') then
    update public.shared_party set hidden = true, hidden_reason = 'reports'
    where id::text = new.target_id or share_token = new.target_id;
  elsif n >= 3 and new.target_kind = 'user' then
    update public.shared_party set hidden = true, hidden_reason = 'reports'
    where owner::text = new.target_id and is_public;
  end if;
  return new;
end;
$$;
create trigger content_report_auto_hide after insert on public.content_report
  for each row execute function private.auto_hide_reported();

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger shared_party_touch before update on public.shared_party
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------- functions for the share link
-- Anyone with the link (no account) can view the party and vote. Hidden parties show nothing.
create or replace function public.get_shared_party(token text, viewer_key text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  p public.shared_party;
begin
  select * into p from public.shared_party where share_token = token and not hidden;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'title', p.title, 'host_name', p.host_name, 'kind', p.kind, 'kind_label', p.kind_label,
    'party_date', p.party_date, 'guest_count', p.guest_count,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'name', i.name, 'category', i.category, 'qty', i.qty, 'unit', i.unit, 'covered', i.covered,
        'votes', (select count(*) from public.drink_vote v where v.item_id = i.id),
        'my_vote', viewer_key is not null and exists (select 1 from public.drink_vote v where v.item_id = i.id and v.voter_key = viewer_key),
        'stars', (select round(avg(r.stars)::numeric, 1) from public.drink_rating r where r.item_id = i.id),
        'ratings', (select count(*) from public.drink_rating r where r.item_id = i.id),
        'my_stars', (select r.stars from public.drink_rating r where r.item_id = i.id and r.rater_key = viewer_key)
      ) order by i.position, i.name)
      from public.shared_party_item i where i.party_id = p.id), '[]'::jsonb)
  );
end;
$$;

create or replace function public.vote_shared_item(token text, item uuid, voter_key text, up boolean default true)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  p public.shared_party;
  drink text;
begin
  if voter_key !~ '^[A-Za-z0-9_-]{16,64}$' then
    raise exception 'Bad key';
  end if;
  select sp.* into p from public.shared_party sp join public.shared_party_item i on i.party_id = sp.id
  where sp.share_token = token and i.id = item and not sp.hidden;
  if not found then
    raise exception 'Not found';
  end if;
  if up then
    insert into public.drink_vote (item_id, voter_key) values (item, voter_key) on conflict do nothing;
    if found then
      select name into drink from public.shared_party_item where id = item;
      insert into public.drink_signal (drink, event, kind, crowd, city, guests_band)
      values (drink, 'voted', p.kind, p.crowd, private.norm_city(p.city), private.guests_band(p.guest_count));
    end if;
  else
    delete from public.drink_vote where item_id = item and drink_vote.voter_key = vote_shared_item.voter_key;
  end if;
  return (select count(*) from public.drink_vote where item_id = item);
end;
$$;

create or replace function public.rate_shared_item(token text, item uuid, rater_key text, stars integer)
returns numeric language plpgsql security definer set search_path = '' as $$
declare
  p public.shared_party;
  drink text;
begin
  if rater_key !~ '^[A-Za-z0-9_-]{16,64}$' or stars not between 1 and 5 then
    raise exception 'Bad rating';
  end if;
  select sp.* into p from public.shared_party sp join public.shared_party_item i on i.party_id = sp.id
  where sp.share_token = token and i.id = item and not sp.hidden;
  if not found then
    raise exception 'Not found';
  end if;
  insert into public.drink_rating (item_id, rater_key, stars) values (item, rater_key, stars)
  on conflict on constraint drink_rating_pkey do update set stars = excluded.stars, created_at = now();
  select name into drink from public.shared_party_item where id = item;
  insert into public.drink_signal (drink, event, stars, kind, crowd, city, guests_band)
  values (drink, 'rated', stars, p.kind, p.crowd, private.norm_city(p.city), private.guests_band(p.guest_count));
  return (select round(avg(r.stars)::numeric, 1) from public.drink_rating r where r.item_id = item);
end;
$$;

-- Report from the share page (no account). Counted per device key.
create or replace function public.report_shared_party(token text, reporter_key text, reason text, note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  pid uuid;
begin
  select id into pid from public.shared_party where share_token = token;
  if pid is null then
    return;
  end if;
  insert into public.content_report (reporter, reporter_key, target_kind, target_id, reason, note)
  values (auth.uid(), case when auth.uid() is null then reporter_key end, 'party', pid::text, reason, left(note, 500))
  on conflict do nothing;
end;
$$;

-- ---------------------------------------------------------------- public lists, trending, hosts
create or replace function public.browse_public_lists(city_filter text default null, kind_filter text default null, max_rows integer default 30)
returns table (id uuid, list_title text, kind text, kind_label text, crowd text, city text, host_name text, copies integer, items jsonb, votes bigint, is_mine boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, coalesce(p.list_title, p.title), p.kind, p.kind_label, p.crowd, p.city, p.host_name, p.copies,
    coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category, 'qty', i.qty, 'unit', i.unit) order by i.position)
      from public.shared_party_item i where i.party_id = p.id), '[]'::jsonb),
    (select count(*) from public.drink_vote v join public.shared_party_item i on i.id = v.item_id where i.party_id = p.id),
    p.owner = auth.uid()
  from public.shared_party p
  where p.is_public and not p.hidden
    and auth.uid() is not null
    and not private.is_blocked_between(p.owner, auth.uid())
    and (city_filter is null or private.norm_city(p.city) = private.norm_city(city_filter))
    and (kind_filter is null or p.kind = kind_filter)
  order by p.copies desc, p.updated_at desc
  limit least(greatest(max_rows, 1), 100);
$$;

-- Copy a public list into your own party. Counts the copy and records anonymous signals.
create or replace function public.copy_public_list(list uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.shared_party;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  select * into p from public.shared_party where id = list and is_public and not hidden
    and not private.is_blocked_between(owner, auth.uid());
  if not found then
    raise exception 'Not found';
  end if;
  if p.owner <> auth.uid() then
    update public.shared_party set copies = copies + 1 where id = list;
    insert into public.drink_signal (drink, event, kind, crowd, city, guests_band)
    select i.name, 'copied', p.kind, p.crowd, private.norm_city(p.city), private.guests_band(p.guest_count)
    from public.shared_party_item i where i.party_id = p.id;
  end if;
  return jsonb_build_object('kind', p.kind, 'kind_label', p.kind_label, 'crowd', p.crowd, 'title', coalesce(p.list_title, p.title),
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category, 'qty', i.qty, 'unit', i.unit) order by i.position)
      from public.shared_party_item i where i.party_id = p.id), '[]'::jsonb));
end;
$$;

-- The app records what a host planned (no names, no party id). At most 20 drinks per call.
create or replace function public.record_drink_signals(drinks text[], event text, kind text default null, crowd text default null, city text default null, guests integer default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  if event not in ('planned', 'claimed') then
    raise exception 'Bad event';
  end if;
  insert into public.drink_signal (drink, event, kind, crowd, city, guests_band)
  select left(trim(d), 80), event, kind, crowd, private.norm_city(city), private.guests_band(guests)
  from unnest(drinks[1:20]) as d
  where char_length(trim(d)) >= 2;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Drinks trending in a city over the last N days. A drink needs at least 3 signals to show,
-- so a single party can't be picked out.
create or replace function public.trending_drinks(city_name text, days integer default 7, max_rows integer default 10)
returns table (drink text, score bigint, avg_stars numeric)
language sql stable security definer set search_path = '' as $$
  select min(s.drink), count(*), round(avg(s.stars)::numeric, 1)
  from public.drink_signal s
  where private.norm_city(s.city) = private.norm_city(city_name)
    and s.created_on >= current_date - least(greatest(days, 1), 31)
  group by lower(s.drink)
  having count(*) >= 3
  order by count(*) desc, min(s.drink)
  limit least(greatest(max_rows, 1), 25);
$$;

-- Top hosts in a city: people whose public lists others copied most in the last 30 days.
-- Only hosts who chose to publish a public list appear. Shows the name they published under.
create or replace function public.top_hosts(city_name text, max_rows integer default 5)
returns table (host_name text, lists bigint, copies bigint)
language sql stable security definer set search_path = '' as $$
  select min(p.host_name), count(*), sum(p.copies)
  from public.shared_party p
  where p.is_public and not p.hidden and p.host_name <> ''
    and private.norm_city(p.city) = private.norm_city(city_name)
    and p.updated_at >= now() - interval '30 days'
    and (auth.uid() is null or not private.is_blocked_between(p.owner, auth.uid()))
  group by p.owner
  having sum(p.copies) > 0
  order by sum(p.copies) desc, count(*) desc
  limit least(greatest(max_rows, 1), 20);
$$;

-- ---------------------------------------------------------------- grants
revoke all on public.drink_signal, public.drink_vote, public.drink_rating from anon;
revoke insert, update, delete on public.drink_vote, public.drink_rating from authenticated;
revoke all on public.shared_party, public.shared_party_item, public.user_block, public.content_report from anon;
revoke select, update, delete on public.crash_report, public.feedback from anon, authenticated;

revoke execute on function public.get_shared_party(text, text), public.vote_shared_item(text, uuid, text, boolean),
  public.rate_shared_item(text, uuid, text, integer), public.report_shared_party(text, text, text, text),
  public.browse_public_lists(text, text, integer), public.copy_public_list(uuid),
  public.record_drink_signals(text[], text, text, text, text, integer), public.trending_drinks(text, integer, integer),
  public.top_hosts(text, integer) from public;
grant execute on function public.get_shared_party(text, text), public.vote_shared_item(text, uuid, text, boolean),
  public.rate_shared_item(text, uuid, text, integer), public.report_shared_party(text, text, text, text)
  to anon, authenticated;
grant execute on function public.browse_public_lists(text, text, integer), public.copy_public_list(uuid),
  public.record_drink_signals(text[], text, text, text, text, integer), public.trending_drinks(text, integer, integer),
  public.top_hosts(text, integer) to authenticated;

revoke execute on function private.auto_hide_reported(), private.touch_updated_at() from public, anon, authenticated;
