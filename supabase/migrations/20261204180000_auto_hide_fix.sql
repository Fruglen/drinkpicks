-- A shared party and its public list are the same thing: count reports on both together.
create or replace function private.auto_hide_reported()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  select count(distinct coalesce(reporter::text, reporter_key)) into n
  from public.content_report
  where target_id = new.target_id and status = 'open'
    and (target_kind = new.target_kind or (new.target_kind in ('party', 'list') and target_kind in ('party', 'list')));
  if n >= 3 and new.target_kind in ('party', 'list') then
    update public.shared_party set hidden = true, hidden_reason = 'reports' where id::text = new.target_id;
  elsif n >= 3 and new.target_kind = 'user' then
    update public.shared_party set hidden = true, hidden_reason = 'reports' where owner::text = new.target_id and is_public;
  end if;
  return new;
end;
$$;
revoke execute on function private.auto_hide_reported() from public, anon, authenticated;
