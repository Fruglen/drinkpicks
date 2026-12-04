-- Report review for the app owner (Guideline 1.2: act on reports within 24 hours).
-- Admins are listed in private.app_admin, which the API cannot reach. Add an admin with:
--   insert into private.app_admin (user_id) select id from auth.users where email = '<their email>';
-- The app shows "Review reports" in Settings only when am_i_admin() is true, and the two
-- admin functions refuse everyone else on the server, so hiding the button is not the guard.

create table private.app_admin (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
revoke all on private.app_admin from public, anon, authenticated;

create function public.am_i_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (select 1 from private.app_admin a where a.user_id = auth.uid());
$$;

-- Open reports, one row per reported thing. A party and its public list count as one thing.
create function public.admin_open_reports()
returns table (target_kind text, target_id text, reports bigint, reasons text[], notes text[], first_at timestamptz,
  title text, host_name text, preview text, hidden boolean)
language sql stable security definer set search_path = '' as $$
  with g as (
    select case when r.target_kind = 'user' then 'user' else 'list' end as kind, r.target_id as tid,
      count(*)::bigint as n, array_agg(distinct r.reason) as reasons,
      coalesce(array_agg(r.note) filter (where coalesce(r.note, '') <> ''), '{}') as notes,
      min(r.created_at) as first_at
    from public.content_report r
    where r.status = 'open'
    group by 1, 2
  )
  select g.kind, g.tid, g.n, g.reasons, g.notes, g.first_at,
    case when g.kind = 'user' then 'Every public list by this host' else coalesce(p.list_title, p.title, 'Party no longer shared') end,
    coalesce(p.host_name, u.host_name, ''),
    coalesce((select string_agg(i.name, ', ' order by i.position) from public.shared_party_item i where i.party_id = p.id), ''),
    coalesce(p.hidden, u.hidden, false)
  from g
  left join public.shared_party p on g.kind = 'list' and p.id::text = g.tid
  left join lateral (
    select min(sp.host_name) as host_name, bool_and(sp.hidden) as hidden
    from public.shared_party sp
    where g.kind = 'user' and sp.owner::text = g.tid and sp.is_public
  ) u on true
  where public.am_i_admin()
  order by g.first_at;
$$;

-- Hide: take the content down and close its reports.
-- Dismiss: the content is fine. Close its reports and undo an automatic hide.
create function public.admin_resolve_report(p_kind text, p_target text, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.am_i_admin() then
    raise exception 'Not allowed';
  end if;
  if p_action not in ('hide', 'dismiss') or p_kind not in ('list', 'user') then
    raise exception 'Bad request';
  end if;
  if p_kind = 'user' then
    if p_action = 'hide' then
      update public.shared_party set hidden = true, hidden_reason = 'admin' where owner::text = p_target and is_public;
    else
      update public.shared_party set hidden = false, hidden_reason = null where owner::text = p_target and hidden_reason = 'reports';
    end if;
    update public.content_report set status = case when p_action = 'hide' then 'actioned' else 'dismissed' end
    where target_kind = 'user' and target_id = p_target and status = 'open';
  else
    if p_action = 'hide' then
      update public.shared_party set hidden = true, hidden_reason = 'admin' where id::text = p_target;
    else
      update public.shared_party set hidden = false, hidden_reason = null where id::text = p_target and hidden_reason = 'reports';
    end if;
    update public.content_report set status = case when p_action = 'hide' then 'actioned' else 'dismissed' end
    where target_kind in ('party', 'list') and target_id = p_target and status = 'open';
  end if;
end;
$$;

revoke execute on function public.am_i_admin(), public.admin_open_reports(), public.admin_resolve_report(text, text, text) from public, anon;
grant execute on function public.am_i_admin(), public.admin_open_reports(), public.admin_resolve_report(text, text, text) to authenticated;
