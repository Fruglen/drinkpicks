-- 3D bottles made on request (Glen, December 20). When a scanned bottle has no 3D bottle in the app,
-- the phone asks for one here. A worker (tools/bottle-art, run by GitHub Actions) finds a real front
-- photo of that exact bottle, cuts it out, renders it in 3D and stores the picture here. Every phone
-- whose bar has that bottle then shows it. Real photos of the real bottle only; a bottle the worker
-- cannot find a clean photo for stays a name plate (status not_found).
--
-- key: the bottle name reduced the way the app does it (canonical() in src/data/brand-bottles.ts).

create table if not exists public.bottle_art (
  key text primary key check (key ~ '^[a-z0-9]+( [a-z0-9]+){0,11}$' and length(key) <= 80),
  name text not null check (length(name) between 1 and 120),
  category text check (category is null or length(category) <= 40),
  size_ml integer check (size_ml is null or size_ml between 1 and 20000),
  status text not null default 'pending' check (status in ('pending', 'working', 'done', 'not_found')),
  -- The picture: a see-through WebP 640 pixels tall, trimmed to the bottle, as base64.
  image_webp text check (image_webp is null or length(image_webp) <= 700000),
  h real, n real, d real,
  source_page text check (source_page is null or length(source_page) <= 500),
  requests integer not null default 1,
  tries integer not null default 0,
  note text check (note is null or length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.bottle_art enable row level security;
drop policy if exists "bottle art is public" on public.bottle_art;
create policy "bottle art is public" on public.bottle_art for select using (true);
revoke all on public.bottle_art from anon, authenticated;
grant select (key, name, status, image_webp, h, n, d, updated_at) on public.bottle_art to anon, authenticated;

-- The worker's key, stored only as its SHA-256 (the key itself is a GitHub Actions secret).
create table if not exists private.bottle_art_worker (token_hash text primary key);
revoke all on private.bottle_art_worker from public, anon, authenticated;
-- The worker key is added once, outside this file (tools/bottle-art/README.md, "Worker key").

create or replace function private.bottle_art_worker_ok(p_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_token is not null and exists (
    select 1 from private.bottle_art_worker w where w.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  );
$$;

-- A phone asks for the 3D bottle of a bottle it has. Returns the status. Safe to call again and again.
create or replace function public.request_bottle_art(p_key text, p_name text, p_category text default null, p_size_ml integer default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  s text;
begin
  if p_key is null or p_key !~ '^[a-z0-9]+( [a-z0-9]+){0,11}$' or length(p_key) > 80 or length(coalesce(p_name, '')) not between 1 and 120 then
    return null;
  end if;
  -- At most 60 asks an hour from one internet address.
  if not public.invite_rate_ok('bottle-art:' || private.client_ip(), 60, 3600) then
    return null;
  end if;
  insert into public.bottle_art as b (key, name, category, size_ml)
  values (p_key, left(p_name, 120), left(p_category, 40), case when p_size_ml between 1 and 20000 then p_size_ml end)
  on conflict (key) do update set
    requests = least(b.requests + 1, 1000000),
    -- A bottle not found is looked for again a week later.
    status = case when b.status = 'not_found' and b.updated_at < now() - interval '7 days' then 'pending' else b.status end,
    updated_at = case when b.status = 'not_found' and b.updated_at < now() - interval '7 days' then now() else b.updated_at end
  returning status into s;
  return s;
end;
$$;

-- How many bottles wait (the worker checks this before it starts Blender).
create or replace function public.bottle_art_waiting()
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.bottle_art
  where status = 'pending' or (status = 'working' and updated_at < now() - interval '2 hours');
$$;

-- The worker takes up to p_limit waiting bottles, most asked first.
create or replace function public.bottle_art_claim(p_token text, p_limit integer default 10)
returns table (key text, name text, category text, size_ml integer, tries integer)
language plpgsql security definer set search_path = '' as $$
begin
  if not private.bottle_art_worker_ok(p_token) then
    raise exception 'not allowed';
  end if;
  return query
  update public.bottle_art b set status = 'working', tries = b.tries + 1, updated_at = now()
  where b.key in (
    select x.key from public.bottle_art x
    where x.status = 'pending' or (x.status = 'working' and x.updated_at < now() - interval '2 hours')
    order by x.requests desc, x.created_at
    limit greatest(1, least(coalesce(p_limit, 10), 50))
    for update skip locked
  )
  returning b.key, b.name, b.category, b.size_ml, b.tries;
end;
$$;

-- The worker hands back a finished bottle (done) or says no clean photo was found (not_found).
create or replace function public.bottle_art_finish(p_token text, p_key text, p_status text, p_image_webp text default null,
  p_h real default null, p_n real default null, p_d real default null, p_source_page text default null, p_note text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.bottle_art_worker_ok(p_token) then
    raise exception 'not allowed';
  end if;
  if p_status not in ('done', 'not_found') or (p_status = 'done' and (p_image_webp is null or p_h is null)) then
    raise exception 'bad status';
  end if;
  update public.bottle_art set
    status = p_status,
    image_webp = case when p_status = 'done' then p_image_webp else image_webp end,
    h = coalesce(p_h, h), n = coalesce(p_n, n), d = coalesce(p_d, d),
    source_page = left(p_source_page, 500), note = left(p_note, 300), updated_at = now()
  where key = p_key;
  return found;
end;
$$;

revoke all on function private.bottle_art_worker_ok(text) from public, anon, authenticated;
revoke all on function public.request_bottle_art(text, text, text, integer) from public;
revoke all on function public.bottle_art_waiting() from public;
revoke all on function public.bottle_art_claim(text, integer) from public;
revoke all on function public.bottle_art_finish(text, text, text, text, real, real, real, text, text) from public;
grant execute on function public.request_bottle_art(text, text, text, integer) to anon, authenticated;
grant execute on function public.bottle_art_waiting() to anon, authenticated;
grant execute on function public.bottle_art_claim(text, integer) to anon, authenticated;
grant execute on function public.bottle_art_finish(text, text, text, text, real, real, real, text, text) to anon, authenticated;
