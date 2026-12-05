-- Signed-in devices for Settings > Devices: each session of the signed-in person, newest first,
-- with the app or browser it came from and when it was last used. The IP is never returned.
-- end_my_session signs one of them out (its refresh tokens go with it).

create or replace function public.my_sessions()
returns table (id uuid, created_at timestamptz, last_used_at timestamptz, user_agent text, current boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id,
         s.created_at,
         coalesce(s.refreshed_at at time zone 'UTC', s.updated_at, s.created_at) as last_used_at,
         left(coalesce(s.user_agent, ''), 200) as user_agent,
         s.id::text = coalesce(auth.jwt() ->> 'session_id', '') as current
  from auth.sessions s
  where s.user_id = auth.uid()
    and (s.not_after is null or s.not_after > now())
  order by 3 desc
  limit 20;
$$;

create or replace function public.end_my_session(p_session uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  n int;
begin
  if auth.uid() is null then
    raise exception 'Sign in first';
  end if;
  if not public.invite_rate_ok('end_session:' || auth.uid()::text, 20, 3600) then
    raise exception 'Too many tries. Wait a bit and try again.';
  end if;
  delete from auth.sessions where id = p_session and user_id = auth.uid();
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

revoke all on function public.my_sessions() from public, anon;
revoke all on function public.end_my_session(uuid) from public, anon;
grant execute on function public.my_sessions() to authenticated;
grant execute on function public.end_my_session(uuid) to authenticated;
