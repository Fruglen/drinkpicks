-- Report a party invite (from a guest) or a guest (from the host).
-- 1. content_report takes 'invite' and 'guest' targets.
-- 2. The insert rate guard skips the service role: edge functions keep their own per-device limits,
--    and every edge call would otherwise count as one sender.

alter table public.content_report drop constraint if exists content_report_target_kind_check;
alter table public.content_report add constraint content_report_target_kind_check
  check (target_kind = any (array['party', 'list', 'user', 'invite', 'guest']));

create or replace function private.insert_rate_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who text := coalesce(auth.uid()::text, private.client_ip());
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if not public.invite_rate_ok(tg_table_name || ':' || who, case tg_table_name when 'crash_report' then 30 else 10 end, 3600) then
    raise exception 'Too many. Try again later.';
  end if;
  return new;
end;
$$;
revoke execute on function private.insert_rate_guard() from public, anon, authenticated;
