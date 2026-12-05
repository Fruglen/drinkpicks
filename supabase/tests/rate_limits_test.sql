-- Rate-limit tests. One transaction, rolled back. Run:
--   supabase db query --linked -f supabase/tests/rate_limits_test.sql
begin;
create temp table results (check_name text, ok boolean) on commit drop;
grant all on results to anon, authenticated;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.77, 10.0.0.1"}', true);

-- Usage events still go in under the limit.
insert into results select 'log_events works under the limit',
  public.log_events('[{"name":"app_opened","install_id":"test-install-0000001","session_id":"sess00001","os":"ios","props":{}}]'::jsonb) = 1;

-- Feedback: the 11th in an hour from one address is refused.
do $$
declare i int; okc int := 0; refused boolean := false;
begin
  for i in 1..11 loop
    begin
      insert into public.feedback (message) values ('rate test ' || i);
      okc := okc + 1;
    exception when others then
      refused := true;
    end;
  end loop;
  insert into results values ('feedback: first 10 go in, the 11th is refused', refused and okc = 10);
end $$;

reset role;
select check_name, ok from results;
rollback;
