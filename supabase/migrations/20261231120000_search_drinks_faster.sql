-- Drink search over the bigger library (Glen, December 31): about 245,000 drinks instead of 63,000.
-- The old version checked every row. This one first narrows by the longest typed word, which can use
-- the trigram index, then checks the other words. Same name, arguments, order and access as before.
create or replace function public.search_drinks(q text, max_rows integer default 25)
returns setof public.drink_library
language sql
stable
security invoker
set search_path = ''
as $$
  with typed as (
    select t.phrase, w.words, w.longest
    from (select trim(regexp_replace(lower(trim(q)), '[^a-z0-9 ]', '', 'g')) as phrase) t,
    lateral (
      select array_agg(x) as words, (array_agg(x order by char_length(x) desc))[1] as longest
      from unnest(string_to_array(t.phrase, ' ')) as x
      where x <> ''
    ) w
    where char_length(trim(q)) between 2 and 80
  )
  select d.*
  from typed t
  join public.drink_library d on d.search_key like '%' || t.longest || '%'
  where (select bool_and(d.search_key like '%' || x || '%') from unnest(t.words) as x)
  order by (d.search_key like t.phrase || '%') desc, char_length(d.search_key), d.search_key
  limit least(greatest(coalesce(max_rows, 25), 1), 50);
$$;
revoke all on function public.search_drinks(text, integer) from public;
grant execute on function public.search_drinks(text, integer) to anon, authenticated;
