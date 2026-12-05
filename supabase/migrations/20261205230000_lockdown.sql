-- Database lock-down (round 2). Found by checking every table, policy and server function.
--
-- 1. friendship: the person a friend request was sent to could rewrite the row's user_id while
--    accepting it, making a fake "accepted" friendship with anyone and then reading that person's
--    friends-only bar and profile. Now they can only change the status, and never who it is between.
-- 2. shared_party: an owner could set hidden = false and bring back a list that moderators or
--    reports had hidden, or raise its "copies" count. Those columns are now server-only.
-- 3. The anon role (no sign-in) had table grants on most tables. Row level security already
--    blocked it, but grants are a second wall: anon now keeps only what it needs.

-- 1. friendship
revoke update on public.friendship from authenticated;
grant update (status) on public.friendship to authenticated;

create or replace function private.friendship_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id or new.friend_user_id is distinct from old.friend_user_id then
    raise exception 'A friendship cannot be moved to other people';
  end if;
  if old.status = 'accepted' and new.status <> 'accepted' then
    raise exception 'Remove the friendship instead';
  end if;
  return new;
end;
$$;

drop trigger if exists friendship_guard on public.friendship;
create trigger friendship_guard before update on public.friendship
for each row execute function private.friendship_guard();

-- 2. shared_party: moderation and counters are set only by the server (security definer functions
--    run as their owner, not as "authenticated", so they still can).
create or replace function private.shared_party_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.hidden := false;
      new.hidden_reason := null;
      new.copies := 0;
    else
      new.hidden := old.hidden;
      new.hidden_reason := old.hidden_reason;
      new.copies := old.copies;
      new.owner := old.owner;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists shared_party_guard on public.shared_party;
create trigger shared_party_guard before insert or update on public.shared_party
for each row execute function private.shared_party_guard();

-- 3. anon: no table access except reading the barcode lists and sending feedback or a crash report.
--    (Party links work through functions that check the link token, not through tables.)
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke all on public.%I from anon', t.tablename);
  end loop;
end;
$$;
grant select on public.barcode_product, public.barcode_tip to anon;
grant insert on public.crash_report, public.feedback to anon;

-- New tables start with no anon access; a migration grants it on purpose when needed.
alter default privileges in schema public revoke all on tables from anon;
