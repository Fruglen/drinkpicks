-- Tests for store offers: verified stores see party lists in their city, send offers, and chat with
-- the host or a guest. Runs inside one transaction and rolls everything back. Run:
--   supabase db query --linked -f supabase/tests/store_offers_test.sql
-- Prints one row per check; every "ok" must be true.
begin;

create temp table results (check_name text, ok boolean) on commit drop;
grant all on results to authenticated, anon;

-- H hosts; G is a guest; S is a Dallas store; T is a store still waiting for its check; O is an outsider.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'so-host@example.invalid'),
  ('00000000-0000-4000-8000-0000000000b1', 'so-guest@example.invalid'),
  ('00000000-0000-4000-8000-0000000000c1', 'so-store@example.invalid'),
  ('00000000-0000-4000-8000-0000000000c2', 'so-store2@example.invalid'),
  ('00000000-0000-4000-8000-0000000000d1', 'so-outsider@example.invalid');
insert into public.shared_party (id, owner, local_id, title, host_name, kind, city, is_public, list_title, party_date, place, guest_count)
values ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000a1', 'so-1', 'Ada turns 30', 'Ada', 'birthday', 'Dallas', true,
        'Birthday bar', now() + interval '5 days', '12 Elm St', 30),
       ('00000000-0000-4000-8000-0000000000e2', '00000000-0000-4000-8000-0000000000a1', 'so-2', 'Private game night', 'Ada', 'game_night', 'Dallas', false,
        null, now() + interval '3 days', '12 Elm St', 8),
       ('00000000-0000-4000-8000-0000000000e3', '00000000-0000-4000-8000-0000000000a1', 'so-3', 'Closed party', 'Ada', 'other', 'Dallas', false,
        null, now() + interval '3 days', null, 8);
update public.shared_party set open_to_stores = true where id = '00000000-0000-4000-8000-0000000000e2';
insert into public.shared_party_item (party_id, name, category, qty, unit, position, covered) values
  ('00000000-0000-4000-8000-0000000000e1', 'Hennessy VS', 'Cognac', 2, 'bottle', 0, false),
  ('00000000-0000-4000-8000-0000000000e2', 'Modelo', 'Beer', 24, 'can', 0, false),
  ('00000000-0000-4000-8000-0000000000e3', 'Tito''s', 'Vodka', 1, 'bottle', 0, false);

-- ---------------- Stores sign up
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
insert into results select 'store signs up and waits for a check',
  public.register_store('Elm Liquor', 'p 123456', '400 Elm St, Dallas, TX', 'Dallas', null) = 'pending';
do $$ begin
  perform public.store_party_lists();
  insert into results values ('a store waiting for its check sees no lists', false);
exception when others then
  insert into results values ('a store waiting for its check sees no lists', true);
end $$;
do $$ begin
  perform public.admin_set_store_status((public.my_store()->>'id')::uuid, 'verified');
  insert into results values ('a store cannot verify itself', false);
exception when others then
  insert into results values ('a store cannot verify itself', true);
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
do $$ begin
  perform public.register_store('Bad Permit', 'not a permit', '1 Main St, Dallas', 'Dallas', null);
  insert into results values ('a made-up permit number is refused', false);
exception when others then
  insert into results values ('a made-up permit number is refused', true);
end $$;
insert into results select 'second store signs up', public.register_store('Main Spirits', 'BG-654321', '1 Main St, Dallas', 'Dallas', null) = 'pending';

-- ---------------- Admin verifies S
reset role;
update public.liquor_store set status = 'verified', verified_at = now() where owner = '00000000-0000-4000-8000-0000000000c1';
insert into results select 'permit is stored in one form', permit = 'P123456' from public.liquor_store where owner = '00000000-0000-4000-8000-0000000000c1';

-- ---------------- S, verified
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
insert into results select 'store cannot read store tables directly', not has_table_privilege('authenticated', 'public.store_offer', 'select') and not has_table_privilege('authenticated', 'public.store_message', 'select');
insert into results select 'store sees the public list and the list opened to stores, not the closed one',
  jsonb_array_length(x) = 2 and not exists (select 1 from jsonb_array_elements(x) e where e->>'id' = '00000000-0000-4000-8000-0000000000e3')
  from (select public.store_party_lists() x) s;
insert into results select 'store never sees the place, the time or a private title',
  not exists (select 1 from jsonb_array_elements(public.store_party_lists()) e where e ? 'place' or e ? 'party_date' or e->>'list_title' = 'Private game night');
select public.send_store_offer('00000000-0000-4000-8000-0000000000e1', 'All in stock. Ready for pickup Friday after 2.', (current_date + 4), 89.50);
insert into results select 'store sees its own offer', (e->'my_offer'->>'status') = 'open'
  from jsonb_array_elements(public.store_party_lists()) e where e->>'id' = '00000000-0000-4000-8000-0000000000e1';
do $$ begin
  perform public.send_store_offer('00000000-0000-4000-8000-0000000000e3', 'Hi', null, null);
  insert into results values ('store cannot offer on a closed party', false);
exception when others then
  insert into results values ('store cannot offer on a closed party', true);
end $$;

-- ---------------- T, still pending
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c2","role":"authenticated"}', true);
do $$ begin
  perform public.send_store_offer('00000000-0000-4000-8000-0000000000e1', 'Cheaper here', null, null);
  insert into results values ('a pending store cannot send an offer', false);
exception when others then
  insert into results values ('a pending store cannot send an offer', true);
end $$;

-- ---------------- Outsider O
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
do $$ begin
  perform public.party_store_offers('00000000-0000-4000-8000-0000000000e1');
  insert into results values ('someone who did not ask to come cannot read offers', false);
exception when others then
  insert into results values ('someone who did not ask to come cannot read offers', true);
end $$;

-- ---------------- Guest G asks to come, reads the offer, chats
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
select public.claim_public_drink('00000000-0000-4000-8000-0000000000e1', 'Hennessy VS', 'Ben', 1);
insert into results select 'guest bringing a drink sees the store offer', jsonb_array_length(x) = 1 and x->0->>'store' = 'Elm Liquor'
  from (select public.party_store_offers('00000000-0000-4000-8000-0000000000e1') x) s;
select set_config('so.chat', public.open_store_chat((public.party_store_offers('00000000-0000-4000-8000-0000000000e1')->0->>'id')::uuid, 'Ben')::text, true);
insert into results select 'opening the chat again gives the same chat',
  public.open_store_chat((public.party_store_offers('00000000-0000-4000-8000-0000000000e1')->0->>'id')::uuid, 'Ben')::text = current_setting('so.chat');
select public.send_store_message(current_setting('so.chat')::uuid, 'Do you have 1 Hennessy VS for Friday?');

-- ---------------- Store answers
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
insert into results select 'store inbox shows Ben''s chat', x->0->>'customer_name' = 'Ben' and x->0->>'last' like 'Do you have%'
  from (select public.store_inbox() x) s;
select public.send_store_message(current_setting('so.chat')::uuid, 'Yes, it will be at the front counter.');

-- ---------------- Guest reads the answer; outsider cannot
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
insert into results select 'guest reads both messages in order', jsonb_array_length(x->'messages') = 2 and (x->'messages'->0->>'mine')::boolean and not (x->'messages'->1->>'mine')::boolean
  from (select public.store_chat_messages(current_setting('so.chat')::uuid) x) s;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
do $$ begin
  perform public.store_chat_messages(current_setting('so.chat')::uuid);
  insert into results values ('an outsider cannot read the chat', false);
exception when others then
  insert into results values ('an outsider cannot read the chat', true);
end $$;

-- ---------------- Host sees offers on both open parties
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
insert into results select 'host sees the offer', jsonb_array_length(public.party_store_offers('00000000-0000-4000-8000-0000000000e1')) = 1;

-- ---------------- Blocking ends the chat
reset role;
insert into public.user_block (blocker, blocked) values ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000c1');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
do $$ begin
  perform public.send_store_message(current_setting('so.chat')::uuid, 'Still there?');
  insert into results values ('a blocked store cannot message the guest', false);
exception when others then
  insert into results values ('a blocked store cannot message the guest', true);
end $$;

-- ---------------- Admin
reset role;
insert into private.app_admin (user_id) values ('00000000-0000-4000-8000-0000000000d1');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
insert into results select 'admin sees stores with 1 lead for Elm Liquor',
  exists (select 1 from jsonb_array_elements(public.admin_stores()) e where e->>'name' = 'Elm Liquor' and (e->>'leads_30d')::int = 1);

reset role;
select check_name, ok from results;
rollback;
