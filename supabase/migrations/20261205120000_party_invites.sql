-- Party invites (F2). A host makes one invite per party and sends one link.
-- Guests open the link in a browser, with no app and no login, and answer Going, Maybe or Can't go.
-- Hosts read and change their own invites through RLS. Guests never touch these tables directly:
-- the edge functions invite-public and rsvp-submit use the service role, check the token and
-- rate-limit every call. The address is only sent to a guest who answered Going or Maybe.
-- Texas: guests vote on drinks or say they'll bring one. Chip in is for extras only (never alcohol).

-- ---------------------------------------------------------------- invites
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  local_party_id text not null check (char_length(local_party_id) between 1 and 64),
  -- The party's drink list, published with the existing party link. Optional.
  party_id uuid references public.shared_party (id) on delete set null,
  share_token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  link_enabled boolean not null default true,
  title text not null check (char_length(title) between 1 and 80),
  host_name text not null default '' check (char_length(host_name) <= 60),
  starts_at timestamptz not null,
  ends_at timestamptz,
  -- Shown to everyone with the link, such as "Glen's place, Dallas".
  place_name text not null default '' check (char_length(place_name) <= 80),
  -- Shown only after a guest answers Going or Maybe.
  address text check (char_length(address) <= 200),
  description text not null default '' check (char_length(description) <= 600),
  cover_kind text not null default 'party' check (cover_kind in ('party', 'bar', 'classic', 'upload')),
  -- Path in the private invite-photos bucket when cover_kind = 'upload'.
  cover_path text check (char_length(cover_path) <= 200),
  show_drinks boolean not null default true,
  -- Chip in for extras: [{ "label": "Ice and cups", "amount": 20, "app": "venmo", "handle": "glen" }]
  chip_in jsonb not null default '[]'::jsonb check (jsonb_typeof(chip_in) = 'array' and jsonb_array_length(chip_in) <= 10),
  album_on boolean not null default false,
  playlist_url text check (playlist_url ~ '^https://music\.apple\.com/' and char_length(playlist_url) <= 300),
  playlist_title text check (char_length(playlist_title) <= 80),
  plus_ones smallint not null default 0 check (plus_ones between 0 and 1),
  -- Expo push token of the host's phone, so the host hears about new answers. Optional.
  host_push_token text check (char_length(host_push_token) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner, local_party_id),
  check (ends_at is null or ends_at > starts_at)
);
create trigger invites_touch before update on public.invites for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- answers
create table public.invite_rsvps (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid not null references public.invites (id) on delete cascade,
  -- SHA-256 (hex) of the guest's edit token. The raw token stays on the guest's device.
  edit_token_hash text not null unique check (edit_token_hash ~ '^[0-9a-f]{64}$'),
  -- The guest's random device key, so their votes and their answer belong together.
  voter_key text not null check (voter_key ~ '^[A-Za-z0-9_-]{16,64}$'),
  name text not null check (char_length(name) between 1 and 60),
  answer text not null check (answer in ('going', 'maybe', 'cant')),
  plus_ones smallint not null default 0 check (plus_ones between 0 and 1),
  bringing text not null default 'none' check (bringing in ('none', 'bottle', 'mixers', 'ice')),
  suggestion text check (char_length(suggestion) <= 80),
  note text check (char_length(note) <= 200),
  -- Expo push token, only when the guest answered in the app. Optional.
  push_token text check (char_length(push_token) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (invite_id, voter_key)
);
create index invite_rsvps_invite_idx on public.invite_rsvps (invite_id, answer);
create trigger invite_rsvps_touch before update on public.invite_rsvps for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- drink votes
create table public.invite_drink_votes (
  invite_id uuid not null references public.invites (id) on delete cascade,
  item_id uuid not null references public.shared_party_item (id) on delete cascade,
  voter_key text not null check (voter_key ~ '^[A-Za-z0-9_-]{16,64}$'),
  created_at timestamptz not null default now(),
  primary key (item_id, voter_key)
);
create index invite_drink_votes_invite_idx on public.invite_drink_votes (invite_id);

-- ---------------------------------------------------------------- activities ("What should we play?")
create table public.invite_activities (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid not null references public.invites (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 40),
  position integer not null default 0
);
create index invite_activities_invite_idx on public.invite_activities (invite_id, position);

-- One activity vote per guest per invite.
create table public.invite_activity_votes (
  invite_id uuid not null references public.invites (id) on delete cascade,
  activity_id uuid not null references public.invite_activities (id) on delete cascade,
  voter_key text not null check (voter_key ~ '^[A-Za-z0-9_-]{16,64}$'),
  created_at timestamptz not null default now(),
  primary key (invite_id, voter_key)
);

-- ---------------------------------------------------------------- polls
create table public.invite_polls (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid not null references public.invites (id) on delete cascade,
  question text not null check (char_length(question) between 1 and 120),
  options text[] not null check (array_length(options, 1) between 2 and 6),
  position integer not null default 0
);
create index invite_polls_invite_idx on public.invite_polls (invite_id, position);

create table public.invite_poll_votes (
  poll_id uuid not null references public.invite_polls (id) on delete cascade,
  voter_key text not null check (voter_key ~ '^[A-Za-z0-9_-]{16,64}$'),
  option smallint not null check (option between 0 and 5),
  created_at timestamptz not null default now(),
  primary key (poll_id, voter_key)
);

-- ---------------------------------------------------------------- links (dress code, parking, registry)
create table public.invite_links (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid not null references public.invites (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 40),
  url text not null check (url ~ '^https://' and char_length(url) <= 400),
  position integer not null default 0
);
create index invite_links_invite_idx on public.invite_links (invite_id, position);

-- ---------------------------------------------------------------- shared album
create table public.invite_photos (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid not null references public.invites (id) on delete cascade,
  path text not null unique check (char_length(path) <= 200),
  rsvp_id uuid references public.invite_rsvps (id) on delete set null,
  by_name text not null default '' check (char_length(by_name) <= 60),
  by_host boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index invite_photos_invite_idx on public.invite_photos (invite_id, created_at desc);

-- ---------------------------------------------------------------- updates from the host
create table public.invite_messages (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid not null references public.invites (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index invite_messages_invite_idx on public.invite_messages (invite_id, created_at desc);

-- ---------------------------------------------------------------- RLS: hosts only
create or replace function private.is_invite_host(p_invite uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.invites i where i.id = p_invite and i.owner = (select auth.uid()));
$$;
revoke execute on function private.is_invite_host(uuid) from public, anon;
grant execute on function private.is_invite_host(uuid) to authenticated;

alter table public.invites enable row level security;
alter table public.invite_rsvps enable row level security;
alter table public.invite_drink_votes enable row level security;
alter table public.invite_activities enable row level security;
alter table public.invite_activity_votes enable row level security;
alter table public.invite_polls enable row level security;
alter table public.invite_poll_votes enable row level security;
alter table public.invite_links enable row level security;
alter table public.invite_photos enable row level security;
alter table public.invite_messages enable row level security;

create policy "Host reads own invites" on public.invites for select to authenticated using (owner = (select auth.uid()));
create policy "Host makes invites" on public.invites for insert to authenticated with check (owner = (select auth.uid()));
create policy "Host changes own invites" on public.invites for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "Host deletes own invites" on public.invites for delete to authenticated using (owner = (select auth.uid()));

-- Guests' answers and votes: the host can read them and remove an answer. Only the functions write them.
create policy "Host reads answers" on public.invite_rsvps for select to authenticated using (private.is_invite_host(invite_id));
create policy "Host removes an answer" on public.invite_rsvps for delete to authenticated using (private.is_invite_host(invite_id));
create policy "Host reads drink votes" on public.invite_drink_votes for select to authenticated using (private.is_invite_host(invite_id));
create policy "Host reads activity votes" on public.invite_activity_votes for select to authenticated using (private.is_invite_host(invite_id));
create policy "Host reads poll votes" on public.invite_poll_votes for select to authenticated
  using (exists (select 1 from public.invite_polls p where p.id = poll_id and private.is_invite_host(p.invite_id)));

-- What the host writes on the invite.
create policy "Host manages activities" on public.invite_activities for all to authenticated
  using (private.is_invite_host(invite_id)) with check (private.is_invite_host(invite_id));
create policy "Host manages polls" on public.invite_polls for all to authenticated
  using (private.is_invite_host(invite_id)) with check (private.is_invite_host(invite_id));
create policy "Host manages links" on public.invite_links for all to authenticated
  using (private.is_invite_host(invite_id)) with check (private.is_invite_host(invite_id));
create policy "Host manages updates" on public.invite_messages for all to authenticated
  using (private.is_invite_host(invite_id)) with check (private.is_invite_host(invite_id));
create policy "Host reads photos" on public.invite_photos for select to authenticated using (private.is_invite_host(invite_id));
create policy "Host adds photos" on public.invite_photos for insert to authenticated
  with check (private.is_invite_host(invite_id) and by_host);
create policy "Host hides photos" on public.invite_photos for update to authenticated
  using (private.is_invite_host(invite_id)) with check (private.is_invite_host(invite_id));
create policy "Host deletes photos" on public.invite_photos for delete to authenticated using (private.is_invite_host(invite_id));

-- ---------------------------------------------------------------- private photo bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('invite-photos', 'invite-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

-- Paths are "{invite_id}/{file}". The host can manage files under their own invites.
-- Guests never get bucket access: they get a one-time signed upload URL and signed read URLs from the functions.
create policy "Host reads invite files" on storage.objects for select to authenticated
  using (bucket_id = 'invite-photos' and private.is_invite_host(((storage.foldername(name))[1])::uuid));
create policy "Host uploads invite files" on storage.objects for insert to authenticated
  with check (bucket_id = 'invite-photos' and private.is_invite_host(((storage.foldername(name))[1])::uuid));
create policy "Host replaces invite files" on storage.objects for update to authenticated
  using (bucket_id = 'invite-photos' and private.is_invite_host(((storage.foldername(name))[1])::uuid));
create policy "Host deletes invite files" on storage.objects for delete to authenticated
  using (bucket_id = 'invite-photos' and private.is_invite_host(((storage.foldername(name))[1])::uuid));

-- ---------------------------------------------------------------- rate limits for the guest functions
create table private.rate_hits (
  bucket text not null check (char_length(bucket) <= 200),
  window_start timestamptz not null,
  hits integer not null default 1,
  primary key (bucket, window_start)
);

-- Counts one hit and says whether the caller is still under the limit. Only the functions call it.
create or replace function public.invite_rate_ok(p_bucket text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n integer;
begin
  insert into private.rate_hits as r (bucket, window_start) values (left(p_bucket, 200), w)
  on conflict (bucket, window_start) do update set hits = r.hits + 1
  returning hits into n;
  if random() < 0.01 then
    delete from private.rate_hits where window_start < now() - interval '1 day';
  end if;
  return n <= p_limit;
end;
$$;
revoke execute on function public.invite_rate_ok(text, integer, integer) from public, anon, authenticated;
grant execute on function public.invite_rate_ok(text, integer, integer) to service_role;
