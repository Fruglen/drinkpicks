-- Indexes for the invite foreign keys the performance advisor flagged.
create index invite_activity_votes_activity_idx on public.invite_activity_votes (activity_id);
create index invite_photos_rsvp_idx on public.invite_photos (rsvp_id);
create index invites_party_idx on public.invites (party_id);
