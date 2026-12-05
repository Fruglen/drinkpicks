-- Hosting tools, matched to how Apple Invites works (F3), in Drinkpicks' own look.
-- Drafts, edit after sending, cancel and restore, pause replies, cohosts, guest management,
-- requests (Approve guests), notes to everyone, richer polls and guest profiles.

-- ---------------------------------------------------------------- invites
alter table public.invites
  add column status text not null default 'active' check (status in ('draft', 'active', 'canceled')),
  add column canceled_at timestamptz,
  add column time_zone text not null default 'America/Chicago' check (char_length(time_zone) between 1 and 64),
  -- The name guests see for the place, like "Glen's rooftop". place_name stays the area ("Dallas").
  add column place_label text check (char_length(place_label) <= 80),
  add column replies_paused boolean not null default false,
  add column extra_guests_max smallint not null default 1 check (extra_guests_max between 0 and 10),
  add column ask_kids boolean not null default false,
  add column show_invited_before_reply boolean not null default false,
  -- Hide the cover from anyone who opens the general link, not a personal one.
  add column hide_cover_preview boolean not null default false,
  add column cover_alt text check (char_length(cover_alt) <= 200),
  -- Text for the link preview card in Messages.
  add column link_title text check (char_length(link_title) <= 80),
  add column link_description text check (char_length(link_description) <= 200),
  -- Who can see and add to the shared album: everyone going, or only chosen guests (others can ask).
  add column album_access text not null default 'going' check (album_access in ('going', 'chosen')),
  add column playlist_collab boolean not null default false;

-- Old invites kept their single plus-one setting.
update public.invites set extra_guests_max = plus_ones;

-- ---------------------------------------------------------------- answers
-- The answer from 20261205130000 is replaced by a three-way state, so Deny is not the same as waiting.
alter table public.invite_rsvps drop column approved;
alter table public.invite_rsvps
  add column approval text not null default 'approved' check (approval in ('approved', 'pending', 'denied')),
  add column kids smallint not null default 0 check (kids between 0 and 20),
  -- The name and photo the guest chose to show other guests. name stays what the host sees.
  add column display_name text check (char_length(display_name) <= 60),
  add column avatar_path text check (char_length(avatar_path) <= 200),
  add column can_invite_others boolean not null default false,
  add column added_by_host boolean not null default false,
  -- A personal link for this guest (?g=…). The host can copy it any time, so it is kept as is.
  add column personal_code text unique check (personal_code ~ '^[A-Za-z0-9_-]{20,40}$'),
  -- Optional, for notes from the host by email.
  add column email text check (char_length(email) <= 200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- Set when the host changes this guest's answer, so the guest is told on their next visit.
  add column host_changed_at timestamptz,
  add column album_request boolean not null default false,
  add column album_allowed boolean not null default false;

-- Up to 10 extra guests now, and a host can add someone who hasn't answered yet ('invited').
alter table public.invite_rsvps drop constraint if exists invite_rsvps_plus_ones_check;
alter table public.invite_rsvps add constraint invite_rsvps_plus_ones_check check (plus_ones between 0 and 10);
alter table public.invite_rsvps drop constraint if exists invite_rsvps_answer_check;
alter table public.invite_rsvps add constraint invite_rsvps_answer_check check (answer in ('going', 'maybe', 'cant', 'invited'));
alter table public.invites drop constraint if exists invites_plus_ones_check;
alter table public.invites add constraint invites_plus_ones_check check (plus_ones between 0 and 10);

-- What a host (or cohost, below) may change on a guest's answer.
drop policy if exists "Host approves answers" on public.invite_rsvps;
revoke update on public.invite_rsvps from authenticated;
grant update (approval, answer, plus_ones, kids, can_invite_others, name, host_changed_at, album_allowed, album_request)
  on public.invite_rsvps to authenticated;
grant insert on public.invite_rsvps to authenticated;

-- ---------------------------------------------------------------- cohosts (up to 5)
-- A cohost is a guest who answered. To act as cohost they open a one-time cohost link in the app,
-- signed in, which ties their account to this row.
create table public.invite_cohosts (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid not null references public.invites (id) on delete cascade,
  rsvp_id uuid references public.invite_rsvps (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  user_id uuid references auth.users (id) on delete set null,
  claim_code text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),
  created_at timestamptz not null default now(),
  unique (invite_id, rsvp_id),
  unique (invite_id, user_id)
);
create index invite_cohosts_user_idx on public.invite_cohosts (user_id);
alter table public.invite_cohosts enable row level security;

create or replace function private.is_invite_cohost(p_invite uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.invite_cohosts c where c.invite_id = p_invite and c.user_id = (select auth.uid()));
$$;
revoke execute on function private.is_invite_cohost(uuid) from public, anon;
grant execute on function private.is_invite_cohost(uuid) to authenticated;

-- Host or cohost.
create or replace function private.can_run_invite(p_invite uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_invite_host(p_invite) or private.is_invite_cohost(p_invite);
$$;
revoke execute on function private.can_run_invite(uuid) from public, anon;
grant execute on function private.can_run_invite(uuid) to authenticated;

create or replace function private.cohost_limit_check()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.invite_cohosts where invite_id = new.invite_id) >= 5 then
    raise exception 'An invite can have up to 5 cohosts';
  end if;
  return new;
end;
$$;
create trigger cohost_limit before insert on public.invite_cohosts for each row execute function private.cohost_limit_check();

-- Only the host adds and removes cohosts. A cohost can see the other cohosts.
create policy "Host and cohosts read cohosts" on public.invite_cohosts for select to authenticated using (private.can_run_invite(invite_id));
create policy "Host adds cohosts" on public.invite_cohosts for insert to authenticated with check (private.is_invite_host(invite_id));
create policy "Host removes cohosts" on public.invite_cohosts for delete to authenticated using (private.is_invite_host(invite_id));

-- A signed-in person turns a cohost link into cohost rights on this invite. Returns the invite id.
create or replace function public.claim_cohost(p_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first'; end if;
  select id, invite_id, user_id into c from public.invite_cohosts where claim_code = p_code for update;
  if not found then raise exception 'This cohost link is wrong or was removed'; end if;
  if c.user_id is not null and c.user_id <> (select auth.uid()) then raise exception 'Someone already used this cohost link'; end if;
  update public.invite_cohosts set user_id = (select auth.uid()) where id = c.id;
  return c.invite_id;
end;
$$;
revoke execute on function public.claim_cohost(text) from public, anon;
grant execute on function public.claim_cohost(text) to authenticated;

-- Cohosts can read the invite and change its details, but not delete it, add cohosts,
-- or change the album or playlist. Only these fields go through.
create policy "Cohosts read invites" on public.invites for select to authenticated using (private.is_invite_cohost(id));
create or replace function public.cohost_update_invite(p_invite uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_invite_cohost(p_invite) then raise exception 'Not a cohost of this invite'; end if;
  update public.invites set
    title = coalesce(p->>'title', title),
    starts_at = coalesce((p->>'starts_at')::timestamptz, starts_at),
    ends_at = case when p ? 'ends_at' then (p->>'ends_at')::timestamptz else ends_at end,
    all_day = coalesce((p->>'all_day')::boolean, all_day),
    time_zone = coalesce(p->>'time_zone', time_zone),
    place_name = coalesce(p->>'place_name', place_name),
    place_label = case when p ? 'place_label' then p->>'place_label' else place_label end,
    address = case when p ? 'address' then p->>'address' else address end,
    description = coalesce(p->>'description', description)
  where id = p_invite;
end;
$$;
revoke execute on function public.cohost_update_invite(uuid, jsonb) from public, anon;
grant execute on function public.cohost_update_invite(uuid, jsonb) to authenticated;

-- Hosts and cohosts manage guests (read, add, edit, remove) and links. The old host-only policies go.
drop policy if exists "Host reads answers" on public.invite_rsvps;
drop policy if exists "Host removes an answer" on public.invite_rsvps;
create policy "Hosts read answers" on public.invite_rsvps for select to authenticated using (private.can_run_invite(invite_id));
create policy "Hosts add guests" on public.invite_rsvps for insert to authenticated with check (private.can_run_invite(invite_id) and added_by_host);
create policy "Hosts change answers" on public.invite_rsvps for update to authenticated
  using (private.can_run_invite(invite_id)) with check (private.can_run_invite(invite_id));
create policy "Hosts remove guests" on public.invite_rsvps for delete to authenticated using (private.can_run_invite(invite_id));
drop policy if exists "Host manages links" on public.invite_links;
create policy "Hosts manage links" on public.invite_links for all to authenticated
  using (private.can_run_invite(invite_id)) with check (private.can_run_invite(invite_id));
create policy "Cohosts read registry" on public.registry_items for select to authenticated using (private.is_invite_cohost(invite_id));
create policy "Cohosts read claims" on public.registry_claims for select to authenticated using (private.is_invite_cohost(invite_id));

-- ---------------------------------------------------------------- notes to everyone
-- Replaces invite_messages. Shown on the invite to everyone; the app also pushes it to guests who
-- answered in the app, and the host can email it from their own phone.
create table public.invite_notes (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid not null references public.invites (id) on delete cascade,
  author_name text not null default '' check (char_length(author_name) <= 60),
  by_cohost boolean not null default false,
  -- 'note' from the host. 'changed', 'canceled', 'restored' are written by the app when the event changes.
  kind text not null default 'note' check (kind in ('note', 'changed', 'canceled', 'restored')),
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index invite_notes_invite_idx on public.invite_notes (invite_id, created_at desc);
alter table public.invite_notes enable row level security;
create policy "Hosts read notes" on public.invite_notes for select to authenticated using (private.can_run_invite(invite_id));
create policy "Hosts write notes" on public.invite_notes for insert to authenticated with check (private.can_run_invite(invite_id));
create policy "Host deletes notes" on public.invite_notes for delete to authenticated using (private.is_invite_host(invite_id));
insert into public.invite_notes (invite_id, body, created_at) select invite_id, body, created_at from public.invite_messages;

-- ---------------------------------------------------------------- polls
alter table public.invite_polls
  add column allow_multiple boolean not null default false,
  add column closes_at timestamptz,
  -- 'everyone' sees the counts, or only the 'host'.
  add column results text not null default 'everyone' check (results in ('everyone', 'host'));
-- Multiple choice: one row per picked answer.
alter table public.invite_poll_votes drop constraint invite_poll_votes_pkey;
alter table public.invite_poll_votes add primary key (poll_id, voter_key, option);
