-- The host (or a cohost) can give a guest a personal link (?g=…) and edit the guest's note.
-- Other columns on an answer stay as granted in 20261205140000.
grant update (personal_code, note, plus_ones) on public.invite_rsvps to authenticated;
