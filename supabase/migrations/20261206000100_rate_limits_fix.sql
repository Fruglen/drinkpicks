-- Fix: the rate counter lives in public.invite_rate_ok (not private). Same functions as 20261206000000.
-- (Execute on it stays revoked from clients; these security definer functions call it as owner.)

-- The caller's internet address, from the request headers PostgREST passes in. "none" when absent.
create or replace function private.client_ip()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(trim(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)), ''),
    'none'
  );
$$;

CREATE OR REPLACE FUNCTION public.log_events(events jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  n integer;
begin
  -- At most 120 uploads an hour from one internet address.
  if not public.invite_rate_ok('events:' || private.client_ip(), 120, 3600) then
    return 0;
  end if;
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
$function$;

CREATE OR REPLACE FUNCTION public.rate_shared_item(token text, item uuid, rater_key text, stars integer)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  p public.shared_party;
  drink text;
begin
  -- At most 60 ratings in 10 minutes from one internet address.
  if not public.invite_rate_ok('rate:' || private.client_ip(), 60, 600) then
    raise exception 'Too many ratings. Try again in a few minutes.';
  end if;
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
$function$;

CREATE OR REPLACE FUNCTION public.record_drink_signals(drinks text[], event text, kind text DEFAULT NULL::text, crowd text DEFAULT NULL::text, city text DEFAULT NULL::text, guests integer DEFAULT NULL::integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  n integer;
begin
  -- At most 30 an hour per account, so one person can't push a drink up Trending.
  if not public.invite_rate_ok('signals:' || auth.uid()::text, 30, 3600) then
    return 0;
  end if;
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
$function$;

CREATE OR REPLACE FUNCTION public.report_shared_party(token text, reporter_key text, reason text, note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid uuid;
begin
  -- At most 10 reports an hour from one internet address.
  if not public.invite_rate_ok('report:' || private.client_ip(), 10, 3600) then
    raise exception 'Too many reports. Try again later.';
  end if;
  select id into pid from public.shared_party where share_token = token;
  if pid is null then
    return;
  end if;
  insert into public.content_report (reporter, reporter_key, target_kind, target_id, reason, note)
  values (auth.uid(), case when auth.uid() is null then reporter_key end, 'party', pid::text, reason, left(note, 500))
  on conflict do nothing;
end;
$function$;

CREATE OR REPLACE FUNCTION public.vote_shared_item(token text, item uuid, voter_key text, up boolean DEFAULT true)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  p public.shared_party;
  drink text;
begin
  -- At most 60 votes in 10 minutes from one internet address.
  if not public.invite_rate_ok('vote:' || private.client_ip(), 60, 600) then
    raise exception 'Too many votes. Try again in a few minutes.';
  end if;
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
$function$;

-- Feedback, crash reports and content reports are plain inserts: limit them with a trigger.
create or replace function private.insert_rate_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who text := coalesce(auth.uid()::text, private.client_ip());
begin
  if not public.invite_rate_ok(tg_table_name || ':' || who, case tg_table_name when 'crash_report' then 30 else 10 end, 3600) then
    raise exception 'Too many. Try again later.';
  end if;
  return new;
end;
$$;
revoke execute on function private.insert_rate_guard() from public, anon, authenticated;

drop trigger if exists feedback_rate on public.feedback;
create trigger feedback_rate before insert on public.feedback for each row execute function private.insert_rate_guard();
drop trigger if exists crash_report_rate on public.crash_report;
create trigger crash_report_rate before insert on public.crash_report for each row execute function private.insert_rate_guard();
drop trigger if exists content_report_rate on public.content_report;
create trigger content_report_rate before insert on public.content_report for each row execute function private.insert_rate_guard();
