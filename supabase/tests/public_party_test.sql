-- Tests for public parties: ask to come, host accepts or declines, claim a drink to bring.
-- Runs inside one transaction and rolls everything back. Run:
--   supabase db query --linked -f supabase/tests/public_party_test.sql
-- Prints one row per check; every "ok" must be true.
begin;

create temp table results (check_name text, ok boolean) on commit drop;
grant all on results to authenticated, anon;

-- H hosts a public party. G1 and G2 are guests. X is blocked by H. Ages and names are made up.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'pp-host@example.invalid'),
  ('00000000-0000-4000-8000-0000000000b1', 'pp-g1@example.invalid'),
  ('00000000-0000-4000-8000-0000000000b2', 'pp-g2@example.invalid'),
  ('00000000-0000-4000-8000-0000000000b3', 'pp-x@example.invalid');
insert into public.shared_party (id, owner, local_id, title, host_name, kind, city, is_public, list_title, party_date, place)
values ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000a1', 'pp-1', 'Ada turns 30', 'Ada', 'birthday', 'Dallas', true,
        'Birthday bar', now() + interval '5 days', '12 Elm St');
insert into public.shared_party_item (party_id, name, category, qty, unit, position, covered) values
  ('00000000-0000-4000-8000-0000000000e1', 'Hennessy VS', 'Cognac', 2, 'bottle', 0, false),
  ('00000000-0000-4000-8000-0000000000e1', 'Heineken', 'Beer', 24, 'can', 1, false),
  ('00000000-0000-4000-8000-0000000000e1', 'Ice', 'Other', 2, 'bag', 2, true);
insert into public.user_block (blocker, blocked) values ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b3');

-- ---------------- G1
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);

insert into results select 'G1 cannot read the party row directly (date stays hidden)',
  not exists (select 1 from public.shared_party where id = '00000000-0000-4000-8000-0000000000e1');
do $$ begin
  perform 1 from public.public_party_request;
  insert into results values ('requests table is closed to signed-in people', false);
exception when insufficient_privilege then
  insert into results values ('requests table is closed to signed-in people', true);
end $$;

insert into results select 'G1 sees the drinks but not the date or place',
  (x->>'party_date') is null and (x->>'place') is null and jsonb_array_length(x->'items') = 3 and (x->>'upcoming')::boolean
  from (select public.public_party('00000000-0000-4000-8000-0000000000e1') x) s;
insert into results select 'browse shows upcoming and no request yet', upcoming and my_request is null
  from public.browse_public_lists() where id = '00000000-0000-4000-8000-0000000000e1';

insert into results select 'G1 claims 1 Hennessy and is asked in at the same time',
  public.claim_public_drink('00000000-0000-4000-8000-0000000000e1', 'Hennessy VS', 'Ben', 1) = 1;
insert into results select 'G1 request is pending',
  public.public_party('00000000-0000-4000-8000-0000000000e1')->>'my_request' = 'pending';
insert into results select 'G1 asks for 5 Hennessy, gets capped at 2',
  public.claim_public_drink('00000000-0000-4000-8000-0000000000e1', 'Hennessy VS', 'Ben', 5) = 2;
do $$ begin
  perform public.claim_public_drink('00000000-0000-4000-8000-0000000000e1', 'Ice', 'Ben', 1);
  insert into results values ('G1 cannot claim a drink the host already has', false);
exception when others then
  insert into results values ('G1 cannot claim a drink the host already has', true);
end $$;
do $$ begin
  perform public.claim_public_drink('00000000-0000-4000-8000-0000000000e1', 'Grey Goose', 'Ben', 1);
  insert into results values ('G1 cannot claim a drink not on the list', false);
exception when others then
  insert into results values ('G1 cannot claim a drink not on the list', true);
end $$;
do $$ begin
  perform public.host_party_requests('00000000-0000-4000-8000-0000000000e1');
  insert into results values ('G1 cannot read the host''s request list', false);
exception when others then
  insert into results values ('G1 cannot read the host''s request list', true);
end $$;
reset role;
select set_config('pp.g1_request', (select id::text from public.public_party_request where requester = '00000000-0000-4000-8000-0000000000b1'), true);
set local role authenticated;
do $$ begin
  perform public.answer_join_request(current_setting('pp.g1_request')::uuid, true);
  insert into results values ('G1 cannot accept themselves', false);
exception when others then
  insert into results values ('G1 cannot accept themselves', true);
end $$;
reset role;
insert into results select 'G1 is still pending after trying to accept themselves',
  (select status from public.public_party_request where requester = '00000000-0000-4000-8000-0000000000b1') = 'pending';

-- ---------------- G2
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
do $$ begin
  perform public.claim_public_drink('00000000-0000-4000-8000-0000000000e1', 'Hennessy VS', 'Cam', 1);
  insert into results values ('G2 cannot claim Hennessy once G1 has all of it', false);
exception when others then
  insert into results values ('G2 cannot claim Hennessy once G1 has all of it', true);
end $$;
insert into results select 'G2 asks to come', public.ask_to_join('00000000-0000-4000-8000-0000000000e1', 'Cam') = 'pending';
insert into results select 'G2 brings 12 Heineken', public.claim_public_drink('00000000-0000-4000-8000-0000000000e1', 'Heineken', 'Cam', 12) = 12;
insert into results select 'G2 sees 2 Hennessy claimed, none of them hers',
  (i->>'claimed')::int = 2 and (i->>'mine')::int = 0
  from jsonb_array_elements(public.public_party('00000000-0000-4000-8000-0000000000e1')->'items') i where i->>'name' = 'Hennessy VS';

-- ---------------- X (blocked by the host)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b3","role":"authenticated"}', true);
insert into results select 'blocked person cannot see the party', public.public_party('00000000-0000-4000-8000-0000000000e1') is null;
do $$ begin
  perform public.ask_to_join('00000000-0000-4000-8000-0000000000e1', 'X');
  insert into results values ('blocked person cannot ask to come', false);
exception when others then
  insert into results values ('blocked person cannot ask to come', true);
end $$;

-- ---------------- Signed out
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
do $$ begin
  perform public.public_party('00000000-0000-4000-8000-0000000000e1');
  insert into results values ('signed-out people cannot open a public party', false);
exception when others then
  insert into results values ('signed-out people cannot open a public party', true);
end $$;

-- ---------------- Host
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
insert into results select 'host sees 2 requests with what each brings',
  jsonb_array_length(x) = 2 and exists (select 1 from jsonb_array_elements(x) r where r->>'name' = 'Ben' and r->'brings'->0->>'drink' = 'Hennessy VS')
  from (select public.host_party_requests('00000000-0000-4000-8000-0000000000e1') x) s;
insert into results select 'host sees the date and place', (x->>'place') = '12 Elm St' and (x->>'party_date') is not null
  from (select public.public_party('00000000-0000-4000-8000-0000000000e1') x) s;
insert into results select 'host accepts Ben',
  public.answer_join_request((select (r->>'id')::uuid from jsonb_array_elements(public.host_party_requests('00000000-0000-4000-8000-0000000000e1')) r where r->>'name' = 'Ben'), true) = 'accepted';
insert into results select 'host declines Cam',
  public.answer_join_request((select (r->>'id')::uuid from jsonb_array_elements(public.host_party_requests('00000000-0000-4000-8000-0000000000e1')) r where r->>'name' = 'Cam'), false) = 'declined';
reset role;
insert into results select 'declining Cam removed her 12 Heineken',
  not exists (select 1 from public.public_party_claim where requester = '00000000-0000-4000-8000-0000000000b2');

-- ---------------- Accepted and declined guests
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
insert into results select 'accepted Ben now sees the date and place', (x->>'place') = '12 Elm St' and (x->>'party_date') is not null
  from (select public.public_party('00000000-0000-4000-8000-0000000000e1') x) s;
insert into results select 'Ben''s requests list shows accepted with place',
  x->0->>'status' = 'accepted' and x->0->>'place' = '12 Elm St' from (select public.my_join_requests() x) s;
insert into results select 'Ben gives one Hennessy back', public.claim_public_drink('00000000-0000-4000-8000-0000000000e1', 'Hennessy VS', 'Ben', 1) = 1;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}', true);
insert into results select 'declined Cam still cannot see the place', (x->>'place') is null and x->>'my_request' = 'declined'
  from (select public.public_party('00000000-0000-4000-8000-0000000000e1') x) s;
do $$ begin
  perform public.claim_public_drink('00000000-0000-4000-8000-0000000000e1', 'Heineken', 'Cam', 1);
  insert into results values ('declined Cam cannot claim again', false);
exception when others then
  insert into results values ('declined Cam cannot claim again', true);
end $$;
select public.cancel_join('00000000-0000-4000-8000-0000000000e1');
insert into results select 'declined Cam cannot clear the decline and ask again',
  public.ask_to_join('00000000-0000-4000-8000-0000000000e1', 'Cam') = 'declined';

-- ---------------- A party that is over
reset role;
update public.shared_party set party_date = now() - interval '1 day' where id = '00000000-0000-4000-8000-0000000000e1';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
do $$ begin
  perform public.claim_public_drink('00000000-0000-4000-8000-0000000000e1', 'Heineken', 'Ben', 1);
  insert into results values ('nobody can claim after the party', false);
exception when others then
  insert into results values ('nobody can claim after the party', true);
end $$;

reset role;
select check_name, ok from results;
rollback;
