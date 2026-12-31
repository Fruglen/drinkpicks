-- Tests for "Make it 3D" photos. Runs inside one transaction and rolls everything back. Run:
--   supabase db query --linked -f supabase/tests/bottle_photo_test.sql
-- Prints one row per check; every "ok" must be true.
begin;
create temp table results (n serial, check_name text, ok boolean) on commit drop;
grant all on results to anon;
grant usage on sequence results_n_seq to anon;
insert into private.bottle_art_worker (token_hash) values (encode(extensions.digest('test-worker', 'sha256'), 'hex'));
create temp table t on commit drop as select 'iVBORw0KGgo' || repeat('A', 2001) as png;
grant select on t to anon;

set local role anon;
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.1"}', true);
insert into results (check_name, ok) select 'a photo is taken and the bottle waits', public.send_bottle_photo('zz test one', 'ZZ Test One', 'Tequila', 750, png) = 'pending' from t;
insert into results (check_name, ok) select 'not a PNG is refused', public.send_bottle_photo('zz test two', 'ZZ Test Two', null, null, repeat('A', 2000)) is null;
insert into results (check_name, ok) select 'a bad key is refused', public.send_bottle_photo('ZZ; drop', 'ZZ', null, null, png) is null from t;
insert into results (check_name, ok) select 'other characters are refused', public.send_bottle_photo('zz test two', 'ZZ', null, null, png || '<script>') is null from t;
do $$ begin
  perform 1 from private.bottle_photo;
  insert into results (check_name, ok) values ('photos are closed to phones', false);
exception when insufficient_privilege then insert into results (check_name, ok) values ('photos are closed to phones', true); end $$;
do $$ begin
  perform public.bottle_photo_get('wrong', 'zz test one');
  insert into results (check_name, ok) values ('only the worker reads a photo', false);
exception when others then insert into results (check_name, ok) values ('only the worker reads a photo', true); end $$;
do $$ begin
  perform public.bottle_art_from_photo('wrong', 'zz test one');
  insert into results (check_name, ok) values ('only the worker marks a photo bottle', false);
exception when others then insert into results (check_name, ok) values ('only the worker marks a photo bottle', true); end $$;
insert into results (check_name, ok) select 'the worker reads it', public.bottle_photo_get('test-worker', 'zz test one') = png from t;
insert into results (check_name, ok) select 'an unfinished bottle cannot be reported', not public.report_bottle_art('zz test one');
select public.bottle_art_from_photo('test-worker', 'zz test one');
insert into results (check_name, ok) select 'the worker finishes it', public.bottle_art_finish('test-worker', 'zz test one', 'done', 'AAAA', 0.3, 2, 1);
insert into results (check_name, ok) select 'the photo is deleted when it is done', public.bottle_photo_get('test-worker', 'zz test one') is null;
insert into results (check_name, ok) select 'a made bottle is not replaced by a photo', public.send_bottle_photo('zz test one', 'ZZ Test One', null, null, png) = 'done' from t;
insert into results (check_name, ok) select 'report 1', public.report_bottle_art('zz test one');
insert into results (check_name, ok) select 'the same person counts once', public.report_bottle_art('zz test one') and (select status = 'done' from public.bottle_art where key = 'zz test one');
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.2"}', true);
select public.report_bottle_art('zz test one');
insert into results (check_name, ok) select 'two reports keep it up', (select status = 'done' from public.bottle_art where key = 'zz test one');
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.3"}', true);
select public.report_bottle_art('zz test one');
insert into results (check_name, ok) select 'three people take it down', (select status = 'not_found' and image_webp is null from public.bottle_art where key = 'zz test one');
insert into results (check_name, ok) select 'and a new photo can be sent', public.send_bottle_photo('zz test one', 'ZZ Test One', null, null, png) = 'pending' from t;
select set_config('request.headers', '{"x-forwarded-for":"203.0.113.9"}', true);
insert into results (check_name, ok) select 'at most 20 photos a day from one address',
  (select count(*) from generate_series(1, 25) i, t where public.send_bottle_photo('zz many ' || i, 'ZZ', null, null, png) = 'pending') = 20;
reset role;
select check_name, ok from results order by n;
rollback;
