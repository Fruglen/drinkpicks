-- Round 3, item 34: a shared household bar.
-- People who live together keep one bar. Each phone keeps its own copy (local-first) and swaps
-- changes through household_items. Only members can read or write a household's rows.
-- Join with a one-time code the first member shares (Messages, or typed in Settings).
-- Facts about bottles only (name, kind, size, level, shelf, notes). No prices are shared.

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Our bar' check (char_length(name) between 1 and 40),
  -- 10 letters and digits; a member can make a new one (the old one stops working).
  join_code text not null unique check (join_code ~ '^[A-Z2-9]{10}$'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 60),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
-- One household per person.
create unique index household_members_one_each on public.household_members (user_id);

create table public.household_items (
  household_id uuid not null references public.households (id) on delete cascade,
  -- The bottle's id on the phone that added it. The same id on every member's phone.
  item_id text not null check (item_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  data jsonb not null check (pg_column_size(data) <= 4000),
  deleted boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  -- Set by the server on every write, so phones with wrong clocks still agree on order.
  updated_at timestamptz not null default now(),
  primary key (household_id, item_id)
);
create index household_items_changes on public.household_items (household_id, updated_at);

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_items enable row level security;

create or replace function private.my_household()
returns uuid
language sql stable security definer set search_path = '' as $$
  select household_id from public.household_members where user_id = auth.uid()
$$;
revoke all on function private.my_household() from public, anon;
grant execute on function private.my_household() to authenticated;

-- Members see their household (name, join code) and each other.
create policy households_read on public.households for select to authenticated
  using (id = (select private.my_household()));
create policy households_rename on public.households for update to authenticated
  using (id = (select private.my_household())) with check (id = (select private.my_household()));

create policy members_read on public.household_members for select to authenticated
  using (household_id = (select private.my_household()));
-- Leaving: a member removes only themself.
create policy members_leave on public.household_members for delete to authenticated
  using (user_id = (select auth.uid()));
create policy members_rename_self on public.household_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy items_read on public.household_items for select to authenticated
  using (household_id = (select private.my_household()));
create policy items_insert on public.household_items for insert to authenticated
  with check (household_id = (select private.my_household()) and updated_by = (select auth.uid()));
create policy items_update on public.household_items for update to authenticated
  using (household_id = (select private.my_household()))
  with check (household_id = (select private.my_household()) and updated_by = (select auth.uid()));

grant select, update on public.households to authenticated;
grant select, delete, update (name) on public.household_members to authenticated;
grant select, insert, update on public.household_items to authenticated;

-- The server sets the time of every change.
create or replace function private.household_item_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger household_item_stamp before insert or update on public.household_items
  for each row execute function private.household_item_stamp();

-- The last member out takes the household (and its bottles) with them.
create or replace function private.household_cleanup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.household_members where household_id = old.household_id) then
    delete from public.households where id = old.household_id;
  end if;
  return old;
end $$;
create trigger household_cleanup after delete on public.household_members
  for each row execute function private.household_cleanup();

create or replace function private.household_code()
returns text language plpgsql volatile set search_path = '' as $$
declare
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea := extensions.gen_random_bytes(10);
  s text := '';
begin
  for i in 0..9 loop
    s := s || substr(abc, (get_byte(b, i) % 32) + 1, 1);
  end loop;
  return s;
end $$;

-- Start a household. Returns its id and join code.
create or replace function public.create_household(p_name text, p_member_name text)
returns table (id uuid, join_code text)
language plpgsql security definer set search_path = '' as $$
declare
  h uuid;
  c text;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if exists (select 1 from public.household_members m where m.user_id = auth.uid()) then
    raise exception 'You are already in a household' using errcode = 'P0001';
  end if;
  if not public.invite_rate_ok('household:' || auth.uid()::text, 5, 3600) then
    raise exception 'Too many. Try again later.' using errcode = 'P0001';
  end if;
  c := private.household_code();
  insert into public.households (name, join_code, created_by)
    values (left(coalesce(nullif(trim(p_name), ''), 'Our bar'), 40), c, auth.uid())
    returning households.id into h;
  insert into public.household_members (household_id, user_id, name)
    values (h, auth.uid(), left(coalesce(trim(p_member_name), ''), 60));
  return query select h, c;
end $$;

-- Join with a code. Wrong codes are rate limited so codes can't be guessed.
create or replace function public.join_household(p_code text, p_member_name text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  h uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not public.invite_rate_ok('household-join:' || auth.uid()::text, 10, 3600) then
    raise exception 'Too many tries. Try again later.' using errcode = 'P0001';
  end if;
  select hh.id into h from public.households hh where hh.join_code = upper(trim(p_code));
  if h is null then
    raise exception 'That code did not work' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.household_members m where m.user_id = auth.uid() and m.household_id <> h) then
    raise exception 'Leave your household first' using errcode = 'P0001';
  end if;
  if (select count(*) from public.household_members m where m.household_id = h) >= 8 then
    raise exception 'This household is full' using errcode = 'P0001';
  end if;
  insert into public.household_members (household_id, user_id, name)
    values (h, auth.uid(), left(coalesce(trim(p_member_name), ''), 60))
    on conflict do nothing;
  return h;
end $$;

-- A new join code; the old one stops working.
create or replace function public.new_household_code()
returns text
language plpgsql security definer set search_path = '' as $$
declare
  c text := private.household_code();
begin
  update public.households set join_code = c where id = private.my_household();
  if not found then
    raise exception 'You are not in a household' using errcode = '42501';
  end if;
  return c;
end $$;

revoke all on function public.create_household(text, text) from public, anon;
revoke all on function public.join_household(text, text) from public, anon;
revoke all on function public.new_household_code() from public, anon;
revoke all on function private.household_code() from public, anon, authenticated;
grant execute on function public.create_household(text, text) to authenticated;
grant execute on function public.join_household(text, text) to authenticated;
grant execute on function public.new_household_code() to authenticated;
