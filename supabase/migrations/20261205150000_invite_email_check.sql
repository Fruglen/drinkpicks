-- Confirm guest email (off by default). When on, the shared group link asks a guest for their email and a
-- 6-digit code (Supabase Auth email OTP) before it shows the invite. Personal links (?g=…) skip it.
alter table public.invites add column confirm_guest_email boolean not null default false;
-- The email a guest confirmed with a code, so the host knows it is real.
alter table public.invite_rsvps add column email_confirmed boolean not null default false;
