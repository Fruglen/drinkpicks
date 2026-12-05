-- The team's report queue also shows reported party invites and guests.
-- Hide on an invite turns its link off. Hide on a guest blocks them from that invite.

create or replace function public.admin_open_reports()
returns table (target_kind text, target_id text, reports bigint, reasons text[], notes text[], first_at timestamptz,
  title text, host_name text, preview text, hidden boolean)
language sql stable security definer set search_path = '' as $$
  with g as (
    select case when r.target_kind in ('user', 'invite', 'guest') then r.target_kind else 'list' end as kind, r.target_id as tid,
      count(*)::bigint as n, array_agg(distinct r.reason) as reasons,
      coalesce(array_agg(r.note) filter (where coalesce(r.note, '') <> ''), '{}') as notes,
      min(r.created_at) as first_at
    from public.content_report r
    where r.status = 'open'
    group by 1, 2
  )
  select g.kind, g.tid, g.n, g.reasons, g.notes, g.first_at,
    case g.kind
      when 'user' then 'Every public list by this host'
      when 'invite' then coalesce('Invite: ' || inv.title, 'Invite no longer here')
      when 'guest' then coalesce('Guest: ' || gr.name, 'Guest no longer here')
      else coalesce(p.list_title, p.title, 'Party no longer shared')
    end,
    coalesce(p.host_name, u.host_name, inv.host_name, ginv.host_name, ''),
    case g.kind
      when 'invite' then coalesce(left(inv.description, 200), '')
      when 'guest' then coalesce(gr.note, '')
      else coalesce((select string_agg(i.name, ', ' order by i.position) from public.shared_party_item i where i.party_id = p.id), '')
    end,
    case g.kind
      when 'invite' then coalesce(not inv.link_enabled, false)
      when 'guest' then coalesce(gr.approval = 'denied', false)
      else coalesce(p.hidden, u.hidden, false)
    end
  from g
  left join public.shared_party p on g.kind = 'list' and p.id::text = g.tid
  left join lateral (
    select min(sp.host_name) as host_name, bool_and(sp.hidden) as hidden
    from public.shared_party sp
    where g.kind = 'user' and sp.owner::text = g.tid and sp.is_public
  ) u on true
  left join public.invites inv on g.kind = 'invite' and inv.id::text = g.tid
  left join public.invite_rsvps gr on g.kind = 'guest' and gr.id::text = g.tid
  left join public.invites ginv on gr.invite_id = ginv.id
  where public.am_i_admin()
  order by g.first_at;
$$;

create or replace function public.admin_resolve_report(p_kind text, p_target text, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.am_i_admin() then
    raise exception 'Not allowed';
  end if;
  if p_action not in ('hide', 'dismiss') or p_kind not in ('list', 'user', 'invite', 'guest') then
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
  elsif p_kind = 'invite' then
    if p_action = 'hide' then
      update public.invites set link_enabled = false where id::text = p_target;
    end if;
    update public.content_report set status = case when p_action = 'hide' then 'actioned' else 'dismissed' end
    where target_kind = 'invite' and target_id = p_target and status = 'open';
  elsif p_kind = 'guest' then
    if p_action = 'hide' then
      update public.invite_rsvps set approval = 'denied' where id::text = p_target;
    end if;
    update public.content_report set status = case when p_action = 'hide' then 'actioned' else 'dismissed' end
    where target_kind = 'guest' and target_id = p_target and status = 'open';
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

revoke execute on function public.admin_open_reports(), public.admin_resolve_report(text, text, text) from public, anon;
grant execute on function public.admin_open_reports(), public.admin_resolve_report(text, text, text) to authenticated;
