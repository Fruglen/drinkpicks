-- Notifications for public parties. Invites already had them; public parties did not.
--   The host hears when someone asks to come or offers a drink.
--   A guest hears when the host accepts them. A decline shows in the app only.
-- Each thing is told once. The edge function public-party-notify takes the alert here and sends it.

create table if not exists public.push_device (
  token text primary key check (token ~ '^apns:(prod|dev):[0-9a-f]{64,200}$'),
  user_id uuid not null references auth.users (id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index if not exists push_device_user_idx on public.push_device (user_id, updated_at desc);
alter table public.push_device enable row level security;
revoke all on public.push_device from public, anon, authenticated;
grant select, delete on public.push_device to service_role;

-- This phone, for the signed-in person. A phone that changes account moves with it.
create or replace function public.save_push_device(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  insert into public.push_device (token, user_id) values (p_token, auth.uid())
  on conflict (token) do update set user_id = excluded.user_id, updated_at = now();
  delete from public.push_device d where d.user_id = auth.uid() and d.token not in (
    select k.token from public.push_device k where k.user_id = auth.uid() order by k.updated_at desc limit 10);
end;
$$;

create or replace function public.forget_push_device(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_device where token = p_token and user_id = auth.uid();
$$;

alter table public.public_party_request add column if not exists asked_told_at timestamptz;
alter table public.public_party_request add column if not exists accepted_told_at timestamptz;
alter table public.public_party_claim add column if not exists told_at timestamptz;
-- What happened before this change is old news.
update public.public_party_request set asked_told_at = now() where asked_told_at is null;
update public.public_party_request set accepted_told_at = now() where accepted_told_at is null and status = 'accepted';
update public.public_party_claim set told_at = now() where told_at is null;

-- What the host has not been told yet about this guest. Marks it as told. Null when there is nothing new.
create or replace function public.take_host_alert(p_guest uuid, p_list uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.shared_party;
  r public.public_party_request;
  asked boolean := false;
  drinks jsonb;
begin
  select * into p from public.shared_party where id = p_list and is_public and not hidden;
  if p.id is null or p.owner = p_guest or not private.party_upcoming(p.party_date)
    or private.is_blocked_between(p.owner, p_guest) then
    return null;
  end if;
  select * into r from public.public_party_request where party_id = p.id and requester = p_guest for update;
  if r.id is null or r.status = 'declined' then
    return null;
  end if;
  if r.asked_told_at is null then
    asked := r.status = 'pending';
    update public.public_party_request set asked_told_at = now() where id = r.id;
  end if;
  with told as (
    update public.public_party_claim c set told_at = now()
    where c.party_id = p.id and c.requester = p_guest and c.told_at is null
    returning c.drink, c.qty)
  select jsonb_agg(jsonb_build_object('drink', drink, 'qty', qty) order by drink) into drinks from told;
  if not asked and drinks is null then
    return null;
  end if;
  return jsonb_build_object('title', coalesce(p.list_title, p.title), 'name', r.name, 'asked', asked,
    'drinks', coalesce(drinks, '[]'::jsonb), 'local_id', p.local_id,
    'tokens', coalesce((select jsonb_agg(d.token) from public.push_device d where d.user_id = p.owner), '[]'::jsonb));
end;
$$;

-- The guest's "you're in", once. Only the host of that party can cause it.
create or replace function public.take_guest_alert(p_host uuid, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  p public.shared_party;
  r public.public_party_request;
begin
  select q.* into r from public.public_party_request q join public.shared_party s on s.id = q.party_id
  where q.id = p_request and s.owner = p_host for update of q;
  if r.id is null or r.status <> 'accepted' or r.accepted_told_at is not null then
    return null;
  end if;
  select * into p from public.shared_party where id = r.party_id;
  if not p.is_public or p.hidden or not private.party_upcoming(p.party_date) or private.is_blocked_between(p_host, r.requester) then
    return null;
  end if;
  update public.public_party_request set accepted_told_at = now() where id = r.id;
  return jsonb_build_object('title', coalesce(p.list_title, p.title), 'host', p.host_name, 'party_id', p.id,
    'tokens', coalesce((select jsonb_agg(d.token) from public.push_device d where d.user_id = r.requester), '[]'::jsonb));
end;
$$;

revoke execute on function public.save_push_device(text), public.forget_push_device(text),
  public.take_host_alert(uuid, uuid), public.take_guest_alert(uuid, uuid) from public, anon, authenticated;
grant execute on function public.save_push_device(text), public.forget_push_device(text) to authenticated;
grant execute on function public.take_host_alert(uuid, uuid), public.take_guest_alert(uuid, uuid) to service_role;
