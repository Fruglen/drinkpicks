-- Cloud backup of the bar: one row per signed-in person, holding their on-phone data as JSON.
-- Only its owner can read, write or delete it. Deleting the account deletes the backup (cascade).
create table public.bar_backup (
  user_id uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  data jsonb not null,
  app_version text,
  bottles int not null default 0 check (bottles >= 0),
  updated_at timestamptz not null default now(),
  -- 2 MB is far more than any bar needs; it stops the table being used as free storage.
  constraint bar_backup_size check (pg_column_size(data) < 2000000)
);

alter table public.bar_backup enable row level security;

create policy "Own backup: read" on public.bar_backup for select to authenticated using ((select auth.uid()) = user_id);
create policy "Own backup: add" on public.bar_backup for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Own backup: change" on public.bar_backup for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Own backup: delete" on public.bar_backup for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.bar_backup from anon;
grant select, insert, update, delete on public.bar_backup to authenticated;
