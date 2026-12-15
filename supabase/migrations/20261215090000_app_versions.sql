-- "Please update" policy, read by the app on launch (features/update).
-- min_version: below it, the app shows a full screen that sends people to the App Store.
-- latest_version: above the running version, the app shows a small card people can put off.
-- Anyone may read (no personal data); only the service role writes.
create table if not exists public.app_versions (
  platform text primary key check (platform in ('ios', 'android')),
  min_version text,
  latest_version text,
  message text check (message is null or char_length(message) <= 200),
  updated_at timestamptz not null default now()
);

alter table public.app_versions enable row level security;

drop policy if exists "app_versions readable by everyone" on public.app_versions;
create policy "app_versions readable by everyone" on public.app_versions
  for select to anon, authenticated using (true);

insert into public.app_versions (platform, min_version, latest_version)
values ('ios', '1.0.0', '1.0.1')
on conflict (platform) do nothing;
