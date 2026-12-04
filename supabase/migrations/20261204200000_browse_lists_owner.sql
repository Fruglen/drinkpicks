-- Browse lists also returns the host's account id, so the app can block that host.
drop function public.browse_public_lists(text, text, integer);
create function public.browse_public_lists(city_filter text default null, kind_filter text default null, max_rows integer default 30)
returns table (id uuid, owner uuid, list_title text, kind text, kind_label text, crowd text, city text, host_name text, copies integer, items jsonb, votes bigint, is_mine boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.owner, coalesce(p.list_title, p.title), p.kind, p.kind_label, p.crowd, p.city, p.host_name, p.copies,
    coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'category', i.category, 'qty', i.qty, 'unit', i.unit) order by i.position)
      from public.shared_party_item i where i.party_id = p.id), '[]'::jsonb),
    (select count(*) from public.drink_vote v join public.shared_party_item i on i.id = v.item_id where i.party_id = p.id),
    p.owner = auth.uid()
  from public.shared_party p
  where p.is_public and not p.hidden
    and auth.uid() is not null
    and not private.is_blocked_between(p.owner, auth.uid())
    and (city_filter is null or private.norm_city(p.city) = private.norm_city(city_filter))
    and (kind_filter is null or p.kind = kind_filter)
  order by p.copies desc, p.updated_at desc
  limit least(greatest(max_rows, 1), 100);
$$;
revoke execute on function public.browse_public_lists(text, text, integer) from public, anon;
grant execute on function public.browse_public_lists(text, text, integer) to authenticated;
