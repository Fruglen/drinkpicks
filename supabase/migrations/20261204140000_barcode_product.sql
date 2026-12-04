-- Drinks barcode database, copied from Open Food Facts (ODbL 1.0).
-- Data from Open Food Facts, https://world.openfoodfacts.org, under the Open Database License.
-- Our copy is a derived database: it stays under ODbL (share-alike) and must keep the attribution.
--
-- The app reads this table directly (public read). Only Edge Functions write to it, with the
-- service role: `barcode-sync` (daily, from pg_cron) and `barcode-lookup` (a single miss).

create table public.barcode_product (
  barcode text primary key check (barcode ~ '^[0-9]{6,14}$'),
  name text not null check (char_length(name) between 1 and 200),
  brand text,
  category text not null default 'Other',
  size_ml integer check (size_ml is null or size_ml > 0),
  image_url text,
  source text not null default 'openfoodfacts' check (source in ('openfoodfacts', 'drinkpicks')),
  source_modified_at timestamptz,
  updated_at timestamptz not null default now()
);
create index barcode_product_updated_idx on public.barcode_product (updated_at desc);

alter table public.barcode_product enable row level security;
create policy "Anyone can read drink barcodes" on public.barcode_product for select to anon, authenticated using (true);
-- No insert, update or delete policy: only the service role (Edge Functions) writes.

-- Barcodes the API did not know, so we do not ask again for a day.
create table public.barcode_miss (
  barcode text primary key check (barcode ~ '^[0-9]{6,14}$'),
  tries integer not null default 1,
  last_try timestamptz not null default now()
);
alter table public.barcode_miss enable row level security;
-- No policies: service role only.

-- Where the daily sync left off.
create table public.barcode_sync_state (
  id integer primary key default 1 check (id = 1),
  last_run timestamptz,
  newest_seen timestamptz,
  rows_upserted integer not null default 0,
  note text
);
insert into public.barcode_sync_state (id) values (1);
alter table public.barcode_sync_state enable row level security;
-- No policies: service role only.

revoke insert, update, delete on public.barcode_product from anon, authenticated;
revoke all on public.barcode_miss, public.barcode_sync_state from anon, authenticated;
