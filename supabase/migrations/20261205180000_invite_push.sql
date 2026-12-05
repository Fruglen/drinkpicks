-- Push and sharing onward.
-- 1. Guests may share the invite link onward by default (Apple Invites works this way). The host can still
--    turn it off for one guest in Who's coming. With Approve guests on, people they share it with wait for approval.
alter table public.invite_rsvps alter column can_invite_others set default true;
update public.invite_rsvps set can_invite_others = true where can_invite_others = false and added_by_host = false;
-- 2. Push tokens are Apple device tokens now ("apns:prod:<hex>"), sent straight to Apple. Old Expo tokens never worked
--    (no Expo project), so clear them.
update public.invites set host_push_token = null where host_push_token is not null and host_push_token not like 'apns:%';
update public.invite_rsvps set push_token = null where push_token is not null and push_token not like 'apns:%';
