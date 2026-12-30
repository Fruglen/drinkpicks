-- Party links and public crowd lists show the host's first name only. The app says so, but it sent the
-- name exactly as typed in Settings. The server now trims it too, so older app versions are covered.

create or replace function private.first_name(full_name text)
returns text language sql immutable set search_path = '' as $$
  select left(coalesce(substring(full_name from '\S+'), ''), 60);
$$;
revoke execute on function private.first_name(text) from public, anon;
grant execute on function private.first_name(text) to authenticated;

create or replace function private.shared_party_first_name()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.host_name := private.first_name(new.host_name);
  return new;
end;
$$;

drop trigger if exists shared_party_first_name on public.shared_party;
create trigger shared_party_first_name before insert or update on public.shared_party
  for each row execute function private.shared_party_first_name();

-- Lists that are already shared. The date trigger is off for this, so old lists don't look new in Trending.
alter table public.shared_party disable trigger shared_party_touch;
update public.shared_party set host_name = private.first_name(host_name)
where host_name is distinct from private.first_name(host_name);
alter table public.shared_party enable trigger shared_party_touch;
