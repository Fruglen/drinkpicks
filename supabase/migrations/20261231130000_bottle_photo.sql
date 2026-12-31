-- "Make it 3D": a person's own photo of a bottle becomes its 3D bottle (Glen, December 31).
-- The phone cuts the bottle out first, so nothing behind it is sent. The photo waits in a private table
-- until the worker (tools/bottle-art) has read the label and made the 3D bottle, then it is deleted.
-- No account, name or device is kept with it.

create table if not exists private.bottle_photo (
  key text primary key references public.bottle_art (key) on delete cascade,
  photo text not null check (length(photo) between 1000 and 3000000),
  created_at timestamptz not null default now()
);
revoke all on private.bottle_photo from public, anon, authenticated;

alter table public.bottle_art add column if not exists from_photo boolean not null default false;
grant select (note, from_photo) on public.bottle_art to anon, authenticated;

create table if not exists private.bottle_art_report (
  key text not null references public.bottle_art (key) on delete cascade,
  reporter text not null,
  created_at timestamptz not null default now(),
  primary key (key, reporter)
);
revoke all on private.bottle_art_report from public, anon, authenticated;

-- A phone sends its cut-out photo (PNG, base64). Returns the bottle's status, or null when it was not taken.
create or replace function public.send_bottle_photo(p_key text, p_name text, p_category text, p_size_ml integer, p_photo text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  s text;
begin
  if p_key is null or p_key !~ '^[a-z0-9]+( [a-z0-9]+){0,11}$' or length(p_key) > 80 or length(coalesce(p_name, '')) not between 1 and 120 then
    return null;
  end if;
  -- PNG only: base64 of the PNG signature.
  if p_photo is null or length(p_photo) not between 1000 and 3000000 or left(p_photo, 11) <> 'iVBORw0KGgo' or p_photo !~ '^[A-Za-z0-9+/]+={0,2}$' then
    return null;
  end if;
  if not public.invite_rate_ok('bottle-photo:' || private.client_ip(), 20, 86400) or not public.invite_rate_ok('bottle-photo:all', 1000, 86400) then
    return null;
  end if;
  insert into public.bottle_art (key, name, category, size_ml)
  values (p_key, left(p_name, 120), left(p_category, 40), case when p_size_ml between 1 and 20000 then p_size_ml end)
  on conflict (key) do nothing;
  select b.status into s from public.bottle_art b where b.key = p_key for update;
  -- Already made, or being made right now: this photo is not needed.
  if s in ('done', 'working') then
    return s;
  end if;
  insert into private.bottle_photo as p (key, photo) values (p_key, p_photo)
  on conflict (key) do update set photo = excluded.photo, created_at = now();
  update public.bottle_art set status = 'pending', note = null, requests = least(requests + 1, 1000000), updated_at = now() where key = p_key;
  return 'pending';
end;
$$;

-- The worker reads the photo of a bottle it has claimed.
create or replace function public.bottle_photo_get(p_token text, p_key text)
returns text language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.bottle_art_worker_ok(p_token) then
    raise exception 'not allowed';
  end if;
  return (select p.photo from private.bottle_photo p where p.key = p_key);
end;
$$;

-- The worker says a finished bottle came from a person's photo, so it can be reported.
create or replace function public.bottle_art_from_photo(p_token text, p_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.bottle_art_worker_ok(p_token) then
    raise exception 'not allowed';
  end if;
  update public.bottle_art set from_photo = true where key = p_key;
  return found;
end;
$$;

-- The photo goes as soon as the bottle is finished, whatever the result.
create or replace function private.bottle_photo_done()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.bottle_photo where key = new.key;
  return new;
end;
$$;
drop trigger if exists bottle_photo_done on public.bottle_art;
create trigger bottle_photo_done after update of status on public.bottle_art
  for each row when (new.status in ('done', 'not_found') and old.status is distinct from new.status)
  execute function private.bottle_photo_done();

-- "Wrong picture": only for bottles made from a person's photo. Three different people take it down.
create or replace function public.report_bottle_art(p_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  who text := encode(extensions.digest('bottle-report:' || private.client_ip(), 'sha256'), 'hex');
begin
  if not public.invite_rate_ok('bottle-report:' || private.client_ip(), 20, 86400) then
    return false;
  end if;
  if not exists (select 1 from public.bottle_art b where b.key = p_key and b.from_photo and b.status = 'done') then
    return false;
  end if;
  insert into private.bottle_art_report (key, reporter) values (p_key, who) on conflict do nothing;
  if (select count(*) from private.bottle_art_report r where r.key = p_key) >= 3 then
    update public.bottle_art set status = 'not_found', image_webp = null, from_photo = false, note = 'reported', updated_at = now() where key = p_key;
    delete from private.bottle_art_report where key = p_key;
  end if;
  return true;
end;
$$;

revoke all on function private.bottle_photo_done() from public, anon, authenticated;
revoke all on function public.send_bottle_photo(text, text, text, integer, text) from public;
revoke all on function public.bottle_photo_get(text, text) from public;
revoke all on function public.bottle_art_from_photo(text, text) from public;
revoke all on function public.report_bottle_art(text) from public;
grant execute on function public.send_bottle_photo(text, text, text, integer, text) to anon, authenticated;
grant execute on function public.bottle_photo_get(text, text) to anon, authenticated;
grant execute on function public.bottle_art_from_photo(text, text) to anon, authenticated;
grant execute on function public.report_bottle_art(text) to anon, authenticated;
