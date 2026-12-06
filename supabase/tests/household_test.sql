-- Household bar tests. One transaction, rolled back: nothing is left behind. Run:
--   supabase db query --linked -f supabase/tests/household_test.sql
begin;
create temp table results (check_name text, ok boolean) on commit drop;
create temp table ids (k text primary key, v text) on commit drop;
grant all on results, ids to authenticated;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'hh-test-a@example.com'),
  ('00000000-0000-4000-8000-0000000000b1', 'hh-test-b@example.com'),
  ('00000000-0000-4000-8000-0000000000c1', 'hh-test-c@example.com');

-- A starts a household and shares a bottle.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
insert into ids select 'h', id::text from public.create_household('Test bar', 'A');
insert into ids select 'code', join_code from public.households;
insert into public.household_items (household_id, item_id, data, updated_by)
  select v::uuid, 'item-0001', '{"name":"Topo Chico","level":1}', '00000000-0000-4000-8000-0000000000a1' from ids where k = 'h';
insert into results select 'starter sees the household and its bottle', (select count(*) from public.household_items) = 1;
insert into results select 'join code is 10 letters and digits', (select v from ids where k = 'code') ~ '^[A-Z2-9]{10}$';

-- C is not a member: sees nothing, can't write.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
insert into results select 'outsider sees no households', (select count(*) from public.households) = 0;
insert into results select 'outsider sees no bottles', (select count(*) from public.household_items) = 0;
insert into results select 'outsider sees no members', (select count(*) from public.household_members) = 0;
do $$
declare blocked boolean := false;
begin
  begin
    insert into public.household_items (household_id, item_id, data, updated_by)
      select v::uuid, 'item-evil1', '{"name":"x"}', '00000000-0000-4000-8000-0000000000c1' from ids where k = 'h';
  exception when others then blocked := true;
  end;
  insert into results values ('outsider cannot add bottles', blocked);
end $$;
do $$
declare blocked boolean := false;
begin
  begin
    perform public.join_household('WRONGCODE2', 'C');
  exception when others then blocked := true;
  end;
  insert into results values ('a wrong code does not join', blocked);
end $$;

-- B joins with the code, sees the bottle and can change it.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
select public.join_household((select v from ids where k = 'code'), 'B');
insert into results select 'member sees the shared bottle', (select count(*) from public.household_items) = 1;
update public.household_items set data = '{"name":"Topo Chico","level":0.5}', updated_by = '00000000-0000-4000-8000-0000000000b1';
insert into results select 'member can update a bottle', (select (data->>'level')::numeric = 0.5 from public.household_items);
do $$
declare blocked boolean := false;
begin
  begin
    update public.household_items set updated_by = '00000000-0000-4000-8000-0000000000a1';
    blocked := not found;
  exception when others then blocked := true;
  end;
  insert into results values ('member cannot write as someone else', blocked);
end $$;
do $$
declare n int;
begin
  delete from public.household_members where user_id = '00000000-0000-4000-8000-0000000000a1';
  get diagnostics n = row_count;
  insert into results values ('member cannot remove someone else', n = 0);
end $$;

-- A new code: the old one stops working.
insert into ids select 'code2', public.new_household_code();
insert into results select 'new code differs', (select v from ids where k = 'code2') <> (select v from ids where k = 'code');

-- B leaves, then A leaves: the household is gone.
delete from public.household_members where user_id = '00000000-0000-4000-8000-0000000000b1';
insert into results select 'after leaving, B sees nothing', (select count(*) from public.household_items) = 0;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
delete from public.household_members where user_id = '00000000-0000-4000-8000-0000000000a1';
reset role;
insert into results select 'last one out removes the household', not exists (select 1 from public.households where id = (select v::uuid from ids where k = 'h'));
insert into results select 'and its bottles', not exists (select 1 from public.household_items where household_id = (select v::uuid from ids where k = 'h'));

select check_name, ok from results;
rollback;
