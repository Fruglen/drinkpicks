-- What a guest likes to drink, picked when they answer the invite. Only the host sees it
-- (other guests never get it from invite-public). It helps the host plan; nothing is sold.
alter table public.invite_rsvps
  add column if not exists drinks text[] not null default '{}';

alter table public.invite_rsvps
  drop constraint if exists invite_rsvps_drinks_check;
alter table public.invite_rsvps
  add constraint invite_rsvps_drinks_check check (
    cardinality(drinks) <= 11
    and drinks <@ array['beer','wine','bubbly','cocktails','whiskey','tequila','vodka','rum','gin','seltzer','na']::text[]
  );
