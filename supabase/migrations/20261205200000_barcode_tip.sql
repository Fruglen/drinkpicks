-- Barcodes people taught the app. When a scan finds nothing, the person picks or types the bottle,
-- and the app sends back only the barcode and that bottle's name, kind and size (no account, no device id).
-- The next person who scans the same barcode gets the name with the most votes.
-- Our own data (not Open Food Facts). Public read, written only by the barcode-learn Edge Function.

create table public.barcode_tip (
  barcode text not null check (barcode ~ '^[0-9]{8,14}$'),
  name_key text not null check (char_length(name_key) between 2 and 120),
  name text not null check (char_length(name) between 2 and 120),
  category text not null default 'Other' check (char_length(category) <= 30),
  size_ml integer check (size_ml is null or (size_ml > 0 and size_ml < 20000)),
  votes integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (barcode, name_key)
);
create index barcode_tip_votes_idx on public.barcode_tip (barcode, votes desc);

alter table public.barcode_tip enable row level security;
create policy "Anyone can read taught barcodes" on public.barcode_tip for select to anon, authenticated using (true);
revoke insert, update, delete on public.barcode_tip from anon, authenticated;

-- Adds one vote for a name, or the name itself. Service role only (called by barcode-learn).
create or replace function public.barcode_tip_add(p_barcode text, p_name text, p_category text, p_size_ml integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  k text := left(regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', ' ', 'g'), 120);
begin
  insert into public.barcode_tip as t (barcode, name_key, name, category, size_ml)
  values (p_barcode, trim(k), left(trim(p_name), 120), coalesce(nullif(p_category, ''), 'Other'), p_size_ml)
  on conflict (barcode, name_key) do update
    set votes = t.votes + 1, updated_at = now(),
        category = excluded.category, size_ml = coalesce(excluded.size_ml, t.size_ml);
end $$;
revoke execute on function public.barcode_tip_add(text, text, text, integer) from public, anon, authenticated;
grant execute on function public.barcode_tip_add(text, text, text, integer) to service_role;
