-- Checks that a shared party keeps only the host's first name. Runs inside one transaction and rolls
-- everything back. Run:  supabase db query --linked -f supabase/tests/public_first_name_test.sql
-- Prints one row per check; every "ok" must be true.
begin;

create temp table results (check_name text, ok boolean) on commit drop;
grant all on results to authenticated;

insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000d1', 'first-name@example.invalid');

-- As that person (signed in), the way an older app version sends it.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);

insert into public.shared_party (local_id, title, host_name, kind) values ('first-1', 'Test list', '  Mary   Ann Lee', 'other');
insert into results select 'new list keeps the first name only', host_name = 'Mary' from public.shared_party where local_id = 'first-1';
update public.shared_party set host_name = 'Ana Lopez' where local_id = 'first-1';
insert into results select 'changed list keeps the first name only', host_name = 'Ana' from public.shared_party where local_id = 'first-1';
update public.shared_party set host_name = '' where local_id = 'first-1';
insert into results select 'no name stays empty', host_name = '' from public.shared_party where local_id = 'first-1';

reset role;
insert into results select 'no shared list has a full name', not exists (select 1 from public.shared_party where host_name ~ '\S\s+\S');

select * from results;
rollback;
