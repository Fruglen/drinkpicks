-- Tests for public party notifications. Runs inside one transaction and rolls everything back. Run:
--   supabase db query --linked -f supabase/tests/public_party_alerts_test.sql
-- Prints one row per check; every "ok" must be true.
begin;
create temp table results (n serial, check_name text, ok boolean) on commit drop;
grant all on results to authenticated;
grant usage on sequence results_n_seq to authenticated;
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'pa-host@example.invalid'),
  ('00000000-0000-4000-8000-0000000000b1', 'pa-g1@example.invalid'),
  ('00000000-0000-4000-8000-0000000000b3', 'pa-x@example.invalid');
insert into public.shared_party (id, owner, local_id, title, host_name, kind, city, is_public, list_title, party_date, place)
values ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000a1', 'pa-1', 'Ada turns 30', 'Ada', 'birthday', 'Dallas', true, 'Birthday bar', now() + interval '5 days', '12 Elm St');
insert into public.shared_party_item (party_id, name, category, qty, unit, position, covered) values
  ('00000000-0000-4000-8000-0000000000e1', 'Hennessy VS', 'Cognac', 2, 'bottle', 0, false);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select public.save_push_device('apns:prod:' || repeat('a', 64));
do $$ begin
  perform public.save_push_device('nonsense');
  insert into results (check_name, ok) values ('a bad token is refused', false);
exception when others then insert into results (check_name, ok) values ('a bad token is refused', true); end $$;
do $$ begin
  perform 1 from public.push_device;
  insert into results (check_name, ok) values ('tokens cannot be read by people', false);
exception when insufficient_privilege then insert into results (check_name, ok) values ('tokens cannot be read by people', true); end $$;
do $$ begin
  perform public.take_host_alert('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000e1');
  insert into results (check_name, ok) values ('people cannot take alerts themselves', false);
exception when insufficient_privilege then insert into results (check_name, ok) values ('people cannot take alerts themselves', true); end $$;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
select public.save_push_device('apns:prod:' || repeat('b', 64));
select public.forget_push_device('apns:prod:' || repeat('a', 64));
select public.claim_public_drink('00000000-0000-4000-8000-0000000000e1', 'Hennessy VS', 'Ben Ola', 2);
reset role;
insert into results (check_name, ok) select 'nobody can remove another person''s phone', exists (select 1 from public.push_device where token = 'apns:prod:' || repeat('a', 64));

create temp table a on commit drop as select public.take_host_alert('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000e1') x;
insert into results (check_name, ok) select 'the host is told who asks and what they bring',
  (x->>'asked')::boolean and x->>'name' = 'Ben Ola' and x->'drinks' = '[{"qty": 2, "drink": "Hennessy VS"}]'::jsonb
  and x->'tokens' = jsonb_build_array('apns:prod:' || repeat('a', 64)) and x->>'local_id' = 'pa-1' from a;
insert into results (check_name, ok) select 'only once', public.take_host_alert('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000e1') is null;
insert into results (check_name, ok) select 'a stranger who did not ask causes nothing', public.take_host_alert('00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000e1') is null;
insert into results (check_name, ok) select 'no "you''re in" before the host accepts',
  public.take_guest_alert('00000000-0000-4000-8000-0000000000a1', (select id from public.public_party_request where party_id = '00000000-0000-4000-8000-0000000000e1')) is null;
update public.public_party_request set status = 'accepted' where party_id = '00000000-0000-4000-8000-0000000000e1';
insert into results (check_name, ok) select 'another person cannot send it',
  public.take_guest_alert('00000000-0000-4000-8000-0000000000b3', (select id from public.public_party_request where party_id = '00000000-0000-4000-8000-0000000000e1')) is null;
insert into results (check_name, ok) select 'the guest is told, without the date or place',
  (select y->'tokens' = jsonb_build_array('apns:prod:' || repeat('b', 64)) and y::text not like '%Elm%' and not y ? 'party_date'
   from (select public.take_guest_alert('00000000-0000-4000-8000-0000000000a1', (select id from public.public_party_request where party_id = '00000000-0000-4000-8000-0000000000e1')) y) s);
insert into results (check_name, ok) select 'and only once',
  public.take_guest_alert('00000000-0000-4000-8000-0000000000a1', (select id from public.public_party_request where party_id = '00000000-0000-4000-8000-0000000000e1')) is null;
insert into public.user_block (blocker, blocked) values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b1');
update public.public_party_claim set told_at = null;
insert into results (check_name, ok) select 'blocked people cause no alerts', public.take_host_alert('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000e1') is null;
select check_name, ok from results order by n;
rollback;
