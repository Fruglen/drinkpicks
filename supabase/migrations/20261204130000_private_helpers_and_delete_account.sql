-- 1. Move the two sharing helpers out of the API schema, so nobody can call them through
--    /rest/v1/rpc. Policies keep working (they point at the function, not its name).
-- 2. delete_my_account(): lets a signed-in user delete their own account and all their rows
--    (every table cascades from auth.users). Called from Settings > Delete account.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

alter function public.are_friends(uuid, uuid) set schema private;
alter function public.can_see_bar(uuid, uuid) set schema private;

-- can_see_bar names are_friends in its body, so rewrite it with the new schema.
create or replace function private.can_see_bar(owner uuid, viewer uuid)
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
        or (p.visibility = 'friends' and private.are_friends(owner, viewer)))
  );
$$;

revoke execute on function private.are_friends(uuid, uuid) from public, anon;
revoke execute on function private.can_see_bar(uuid, uuid) from public, anon;
grant execute on function private.are_friends(uuid, uuid) to authenticated;
grant execute on function private.can_see_bar(uuid, uuid) to authenticated;

create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = me;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
