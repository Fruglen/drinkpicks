-- The full drinks library on the server (Glen, December 6): the same 63,000+ drinks the app
-- ships offline, so search and scans can ask the server first and new drinks reach every
-- phone without an app update. Names, kinds, sizes, strength and barcodes only: no prices.
-- Loaded by app/tools/upload-drink-library.mjs. Anyone can read it; only the server writes.
create extension if not exists pg_trgm with schema extensions;

create table public.drink_library (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 200),
  brand text check (brand is null or char_length(brand) <= 120),
  category text not null default 'Other' check (char_length(category) <= 40),
  size_ml integer check (size_ml is null or size_ml between 1 and 100000),
  abv numeric(4, 1) check (abv is null or abv between 0 and 100),
  barcodes text[] not null default '{}' check (cardinality(barcodes) <= 40),
  photo text check (photo is null or photo ~ '^[a-z]{2,3}\.[0-9]+$'),
  country text check (country is null or char_length(country) <= 8),
  search_key text not null check (char_length(search_key) <= 240),
  updated_at timestamptz not null default now(),
  unique (search_key, size_ml)
);

create index drink_library_barcodes_idx on public.drink_library using gin (barcodes);
create index drink_library_search_idx on public.drink_library using gin (search_key extensions.gin_trgm_ops);

alter table public.drink_library enable row level security;
create policy "Anyone can read the drinks library" on public.drink_library for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.drink_library from anon, authenticated;
grant select on public.drink_library to anon, authenticated;

-- Search: every word must appear in the drink's search key (letters and digits only).
create or replace function public.search_drinks(q text, max_rows integer default 25)
returns setof public.drink_library
language sql
stable
security invoker
set search_path = ''
as $$
  select d.*
  from public.drink_library d
  where char_length(trim(q)) between 2 and 80
    and (
      select bool_and(d.search_key like '%' || w || '%')
      from unnest(string_to_array(regexp_replace(lower(trim(q)), '[^a-z0-9 ]', '', 'g'), ' ')) as w
      where w <> ''
    )
  order by (d.search_key like regexp_replace(lower(trim(q)), '[^a-z0-9 ]', '', 'g') || '%') desc,
           char_length(d.search_key)
  limit least(greatest(coalesce(max_rows, 25), 1), 50);
$$;
revoke all on function public.search_drinks(text, integer) from public;
grant execute on function public.search_drinks(text, integer) to anon, authenticated;
