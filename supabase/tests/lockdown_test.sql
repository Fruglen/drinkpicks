-- Attack tests for the database lock-down. Runs inside one transaction and rolls everything back,
-- so it leaves nothing behind. Run:  supabase db query --linked -f supabase/tests/lockdown_test.sql
-- Prints one row per check; every "ok" must be true.
begin;

create temp table results (check_name text, ok boolean) on commit drop;
grant all on results to authenticated, anon;

-- Three made-up people: A sends B a friend request; C is a stranger with a friends-only bar.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'lockdown-a@example.invalid'),
  ('00000000-0000-4000-8000-00000000000b', 'lockdown-b@example.invalid'),
  ('00000000-0000-4000-8000-00000000000c', 'lockdown-c@example.invalid');
update public.profile set visibility = 'friends' where id = '00000000-0000-4000-8000-00000000000c';
insert into public.friendship (user_id, friend_user_id, status) values ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000b', 'pending');
insert into public.shared_party (id, owner, local_id, title, host_name, kind, is_public, hidden, hidden_reason)
values ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-00000000000a', 'lockdown-1', 'Test list', 'A', 'birthday', true, true, 'reports');
insert into public.bar_backup (user_id, data) values ('00000000-0000-4000-8000-00000000000c', '{"app":"Drinkpicks"}');

-- As B (signed in).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);

do $$ begin
  update public.friendship set user_id = '00000000-0000-4000-8000-00000000000c', status = 'accepted'
  where friend_user_id = '00000000-0000-4000-8000-00000000000b';
  insert into results values ('friendship: B cannot move a request to C', false);
exception when others then
  insert into results values ('friendship: B cannot move a request to C', true);
end $$;

do $$ begin
  update public.friendship set status = 'accepted' where friend_user_id = '00000000-0000-4000-8000-00000000000b';
  insert into results select 'friendship: B can still accept', exists (select 1 from public.friendship where status = 'accepted' and user_id = '00000000-0000-4000-8000-00000000000a');
exception when others then
  insert into results values ('friendship: B can still accept', false);
end $$;

insert into results select 'profile: B cannot read stranger C', not exists (select 1 from public.profile where id = '00000000-0000-4000-8000-00000000000c');
insert into results select 'bar_backup: B cannot read C''s backup', not exists (select 1 from public.bar_backup);

do $$ begin
  insert into public.bar_backup (user_id, data) values ('00000000-0000-4000-8000-00000000000c', '{}');
  insert into results values ('bar_backup: B cannot write C''s backup', false);
exception when others then
  insert into results values ('bar_backup: B cannot write C''s backup', true);
end $$;

-- As A, the list owner.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
update public.shared_party set hidden = false, copies = 999, title = 'Renamed' where id = '00000000-0000-4000-8000-0000000000f1';
insert into results select 'shared_party: owner cannot unhide a hidden list', hidden and copies = 0 and title = 'Renamed' from public.shared_party where id = '00000000-0000-4000-8000-0000000000f1';

-- Signed out.
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin
  perform 1 from public.bar_item limit 1;
  insert into results values ('anon: cannot read bar_item', false);
exception when insufficient_privilege then
  insert into results values ('anon: cannot read bar_item', true);
end $$;
do $$ begin
  perform 1 from public.bar_backup limit 1;
  insert into results values ('anon: cannot read bar_backup', false);
exception when insufficient_privilege then
  insert into results values ('anon: cannot read bar_backup', true);
end $$;
insert into results select 'anon: can still read barcodes', (select count(*) >= 0 from public.barcode_product);

reset role;
select check_name, ok from results;
rollback;
