-- Usage analytics: which features people use, and whether they come back for their bar,
-- for parties, or both. Our own table, no third-party service.
--
-- No personal data: no user id, no email, no names, no free text, no IP, no location.
-- install_id is a random id made on the phone (reset when the app is reinstalled or the user
-- opts out and back in). It is never joined to the account. Users can turn analytics off in
-- Settings; the app then sends nothing.
-- Raw events are deleted after 13 months.

create table public.app_event (
  id bigint generated always as identity primary key,
  install_id text not null check (install_id ~ '^[A-Za-z0-9_-]{16,64}$'),
  session_id text not null check (session_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  name text not null,
  area text not null check (area in ('bar', 'party', 'pro', 'app')),
  screen text check (char_length(screen) <= 60),
  props jsonb not null default '{}'::jsonb check (pg_column_size(props) <= 512),
  app_version text check (char_length(app_version) <= 30),
  os text check (os in ('ios', 'android', 'web')),
  created_at timestamptz not null default now()
);
create index app_event_time_idx on public.app_event (created_at);
create index app_event_install_idx on public.app_event (install_id, created_at);
alter table public.app_event enable row level security;
-- No policies: the app writes only through log_events(); nobody reads through the API.
revoke all on public.app_event from anon, authenticated;

-- Allowed events and which part of the app they belong to.
create or replace function private.event_area(event_name text)
returns text language sql immutable set search_path = '' as $$
  select case
    when event_name in ('bar_opened', 'bottle_added', 'bottle_scanned', 'shelf_scanned', 'restock_tapped', 'reorder_tapped', 'level_updated') then 'bar'
    when event_name in ('party_created', 'party_planned_ai', 'guest_joined', 'drink_claimed', 'drink_voted', 'recap_rated', 'recap_shared',
                        'party_link_shared', 'crowd_list_published', 'crowd_list_copied', 'chip_in_added', 'chip_in_pay_tapped', 'trending_viewed') then 'party'
    when event_name in ('pro_viewed', 'party_pass_viewed') then 'pro'
    when event_name in ('app_opened', 'screen_view') then 'app'
  end;
$$;

-- Screens count toward bar or party use too.
create or replace function private.screen_area(screen_name text)
returns text language sql immutable set search_path = '' as $$
  select case
    when screen_name ~ '^/(bar|restock|scan|add-bottle|bottle|wishlist|cocktails|weekend-check)' then 'bar'
    when screen_name ~ '^/(parties|party|lists|trending)' then 'party'
    when screen_name ~ '^/paywall' then 'pro'
    else 'app'
  end;
$$;

-- The app sends events in small batches (at most 50). Unknown names and big props are dropped.
create or replace function public.log_events(events jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if jsonb_typeof(events) <> 'array' then
    return 0;
  end if;
  insert into public.app_event (install_id, session_id, name, area, screen, props, app_version, os, created_at)
  select e->>'install_id', e->>'session_id', e->>'name',
    case when e->>'name' = 'screen_view' then private.screen_area(e->>'screen') else private.event_area(e->>'name') end,
    left(e->>'screen', 60),
    case when jsonb_typeof(e->'props') = 'object' and pg_column_size(e->'props') <= 512 then e->'props' else '{}'::jsonb end,
    left(e->>'app_version', 30), e->>'os',
    -- Trust the phone's clock only within the last 3 days (events wait offline).
    greatest(least(coalesce((e->>'at')::timestamptz, now()), now()), now() - interval '3 days')
  from jsonb_array_elements(events) with ordinality as t(e, i)
  where i <= 50
    and private.event_area(e->>'name') is not null
    and (e->>'install_id') ~ '^[A-Za-z0-9_-]{16,64}$'
    and (e->>'session_id') ~ '^[A-Za-z0-9_-]{8,64}$'
    and coalesce(e->>'os', 'ios') in ('ios', 'android', 'web');
  get diagnostics n = row_count;
  return n;
exception when others then
  return 0;
end;
$$;
revoke execute on function public.log_events(jsonb) from public;
grant execute on function public.log_events(jsonb) to anon, authenticated;
revoke execute on function private.event_area(text), private.screen_area(text) from public;

-- Dashboard numbers. Only the database owner can run this (tools/analytics-dashboard.mjs runs it
-- with Glen's Supabase CLI sign-in). Not callable from the app.
create or replace function private.analytics_summary(days integer default 28)
returns jsonb language sql stable set search_path = '' as $$
  with ev as (
    select * from public.app_event where created_at >= now() - make_interval(days => days)
  ),
  per_install as (
    select install_id,
      count(distinct created_at::date) as active_days,
      count(distinct created_at::date) filter (where area = 'bar') as bar_days,
      count(distinct created_at::date) filter (where area = 'party') as party_days,
      min(created_at) as first_seen, max(created_at) as last_seen
    from ev group by install_id
  ),
  seg as (
    select *, case
      when bar_days > 0 and party_days > 0 then 'both'
      when bar_days > 0 then 'bar_only'
      when party_days > 0 then 'party_only'
      else 'browsing_only' end as segment
    from per_install
  )
  select jsonb_build_object(
    'days', days,
    'generated_at', now(),
    'installs', (select count(*) from per_install),
    'events', (select count(*) from ev),
    'segments', coalesce((select jsonb_agg(x) from (
      select segment, count(*) as installs,
        round(avg(active_days), 1) as avg_active_days,
        round(avg(bar_days), 1) as avg_bar_days,
        round(avg(party_days), 1) as avg_party_days,
        round(100.0 * count(*) filter (where last_seen - first_seen >= interval '7 days') / greatest(count(*), 1), 0) as came_back_after_7_days_pct
      from seg group by segment order by count(*) desc) x), '[]'::jsonb),
    'area_by_week', coalesce((select jsonb_agg(x) from (
      select date_trunc('week', created_at)::date as week,
        count(distinct install_id) filter (where area = 'bar') as bar_users,
        count(distinct install_id) filter (where area = 'party') as party_users,
        count(distinct install_id) as all_users
      from ev group by 1 order by 1) x), '[]'::jsonb),
    'features', coalesce((select jsonb_agg(x) from (
      select name, area, count(*) as times, count(distinct install_id) as installs
      from ev where name not in ('screen_view', 'app_opened')
      group by name, area order by count(*) desc) x), '[]'::jsonb),
    'screens', coalesce((select jsonb_agg(x) from (
      select screen, count(*) as views, count(distinct install_id) as installs
      from ev where name = 'screen_view'
      group by screen order by count(*) desc limit 20) x), '[]'::jsonb)
  );
$$;
revoke execute on function private.analytics_summary(integer) from public, anon, authenticated;

-- Keep 13 months of raw events.
select cron.schedule('app-event-cleanup', '40 3 * * *', $$delete from public.app_event where created_at < now() - interval '13 months'$$);
