-- Invite links that run out and can be replaced.
-- 1. link_expires_at: when the link stops working. Null means the default: 30 days after the party.
-- 2. rotate_invite_link(): the host makes a new link. The old one stops working at once.
--    Guests who already replied keep their place; the host shares the new link with them.

alter table public.invites
  add column if not exists link_expires_at timestamptz;

comment on column public.invites.link_expires_at is
  'When the share link stops working. Null: 30 days after the party ends (see private.invite_link_ends).';

-- When a link stops working: the host's own date, or 30 days after the party.
create or replace function private.invite_link_ends(i public.invites)
returns timestamptz
language sql stable set search_path = '' as $$
  select coalesce(
    i.link_expires_at,
    coalesce(i.ends_at, i.starts_at + interval '1 day') + interval '30 days'
  );
$$;

create or replace function public.rotate_invite_link(p_invite uuid)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  t text := encode(extensions.gen_random_bytes(16), 'hex');
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not public.invite_rate_ok('rotate:' || auth.uid()::text, 10, 3600) then
    raise exception 'Too many. Try again later.' using errcode = 'P0001';
  end if;
  update public.invites set share_token = t, link_enabled = true
   where id = p_invite and owner = auth.uid();
  if not found then
    raise exception 'Not your party' using errcode = '42501';
  end if;
  return t;
end $$;

revoke all on function public.rotate_invite_link(uuid) from public, anon;
grant execute on function public.rotate_invite_link(uuid) to authenticated;
