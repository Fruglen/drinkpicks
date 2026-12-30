// store-api: the one way stores use Drinkpicks. The store web portal calls it today; a partner system
// (City Hive, Bottlecapps) can call the same actions later with its own key, because every action works
// on a store id that this function resolves itself, never on one the caller is trusted to send.
//
// Signed in, POST { action, store_id?, ... }. store_id may be left out when the person has one store.
//   me                                   who you are, your stores, pending invites joined, admin or not
//   parties                              party lists you can quote on now
//   quote      { invite_id, lines[], ready_at, note? }
//   withdraw   { bid_id }
//   quotes                               your recent quotes and how they ended (lost ones show the winning total)
//   earnings                             party orders, sales and win rate this week and this month
//   orders                               picked orders, with what each guest is coming to buy
//   order      { order_id, status: accepted|ready|completed|declined, note? }
//   alerts     { before? }               newest 50
//   alerts_read { ids?: [] }             all when ids is left out
//   settings   { name?, phone?, email?, website?, serve_radius_mi?, pickup_note?, alert_email?, accepting?,
//                checkout_system?, checkout_other?, order_hub? }
//   billing
//   members / member_add { email, role? } / member_remove { user_id? , email? }    owners only for changes
// Drinkpicks admins:
//   admin_stores / admin_review { store_id, do: approve|reject|pause|fee_tier, note?, fee_tier? }
//   admin_fee_config { set?: {...} } / admin_accrue { month: 'YYYY-MM' }
import { db, json, preflight, pushTo, underLimit, UUID_RE } from '../_shared/invite.ts';
import { type Caller, caller, CHECKOUT_SYSTEMS, clean, dbError, emailStores, geocodeStore, later, money, ORDER_HUBS } from '../_shared/store.ts';

type Body = Record<string, unknown>;
type Member = { store_id: string; role: 'owner' | 'staff' };

const ADMIN_ACTIONS = new Set(['admin_stores', 'admin_review', 'admin_fee_config', 'admin_accrue']);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await underLimit(req, 'store-api', 120))) return json({ error: 'Too many tries. Wait a minute.' }, 429);

  const me = await caller(req);
  if (!me) return json({ error: 'Sign in first.' }, 401);
  let b: Body;
  try {
    b = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  const action = typeof b.action === 'string' ? b.action : '';

  try {
    if (action === 'me') return json(await whoAmI(me));
    if (ADMIN_ACTIONS.has(action)) {
      const { data: isAdmin } = await db.rpc('is_app_admin', { p_user: me.id });
      if (isAdmin !== true) return json({ error: 'Not allowed.' }, 403);
      return await admin(action, b, me);
    }

    const m = await membership(me, b.store_id);
    if ('error' in m) return json({ error: m.error }, m.status);
    return await storeAction(action, b, m, me);
  } catch (e) {
    console.error('store-api', action, e);
    return json({ error: 'Something went wrong. Try again.' }, 500);
  }
});

async function whoAmI(me: Caller) {
  // Join any store that invited this email.
  if (me.email) {
    const { data: invites } = await db.from('store_member_invites').select('store_id,role').eq('email', me.email.toLowerCase());
    for (const inv of invites ?? []) {
      await db.from('store_members').upsert({ store_id: inv.store_id, user_id: me.id, role: inv.role }, { onConflict: 'store_id,user_id', ignoreDuplicates: true });
      await db.from('store_member_invites').delete().eq('store_id', inv.store_id).eq('email', me.email.toLowerCase());
    }
  }
  const { data: rows } = await db
    .from('store_members')
    .select('role, stores(id,name,status,review_note,tabc_license_id,tabc_license_type,tabc_expires,address,city,zip,phone,email,website,serve_radius_mi,pickup_note,alert_email,accepting,lat,fee_tier,trial_ends_at,approved_at,checkout_system,checkout_other,order_hub)')
    .eq('user_id', me.id);
  const { data: isAdmin } = await db.rpc('is_app_admin', { p_user: me.id });
  const stores = (rows ?? [])
    .map((r) => {
      // deno-lint-ignore no-explicit-any
      const s = (r as any).stores;
      return s ? { ...s, located: s.lat != null, lat: undefined, role: r.role } : null;
    })
    .filter(Boolean);
  return { user: { id: me.id, email: me.email }, stores, admin: isAdmin === true };
}

async function membership(me: Caller, storeId: unknown): Promise<Member | { error: string; status: number }> {
  let q = db.from('store_members').select('store_id,role').eq('user_id', me.id);
  if (typeof storeId === 'string' && UUID_RE.test(storeId)) q = q.eq('store_id', storeId);
  const { data } = await q.limit(2);
  if (!data?.length) return { error: 'No store on this login yet.', status: 403 };
  if (data.length > 1) return { error: 'Pick a store.', status: 400 };
  return data[0] as Member;
}

async function approvedStore(storeId: string) {
  const { data } = await db.from('stores').select('id,name,status,lat,email,alert_email').eq('id', storeId).single();
  return data;
}

async function storeAction(action: string, b: Body, m: Member, me: Caller): Promise<Response> {
  const sid = m.store_id;
  switch (action) {
    case 'parties': {
      const s = await approvedStore(sid);
      if (s?.status !== 'approved') return json({ parties: [], status: s?.status ?? 'pending' });
      const { data, error } = await db.rpc('store_parties', { p_store: sid });
      if (error) return json({ error: dbError(error) }, 400);
      return json({ parties: data ?? [], status: 'approved', located: s.lat != null });
    }

    case 'quote': {
      if (typeof b.invite_id !== 'string' || !UUID_RE.test(b.invite_id)) return json({ error: 'Bad request' }, 400);
      if (!Array.isArray(b.lines) || b.lines.length > 100) return json({ error: 'Bad quote lines.' }, 400);
      const lines = b.lines
        .filter((l): l is Body => !!l && typeof l === 'object' && typeof (l as Body).item_id === 'string' && UUID_RE.test((l as Body).item_id as string))
        .map((l) => ({
          item_id: l.item_id,
          available: l.available !== false,
          unit_price_cents: Number.isInteger(l.unit_price_cents) ? l.unit_price_cents : null,
          swap_name: clean(l.swap_name, 80) || null,
          barcode: typeof l.barcode === 'string' && /^[0-9]{6,14}$/.test(l.barcode.trim()) ? l.barcode.trim() : null,
        }));
      const readyAt = typeof b.ready_at === 'string' && !Number.isNaN(Date.parse(b.ready_at)) ? new Date(b.ready_at).toISOString() : null;
      if (!readyAt) return json({ error: 'Pick a ready time.' }, 400);
      const { data, error } = await db.rpc('store_quote', { p_store: sid, p_invite: b.invite_id, p_lines: lines, p_ready_at: readyAt, p_note: clean(b.note, 200) });
      if (error) return json({ error: dbError(error) }, 400);
      const r = data as { bid_id: string; subtotal_cents: number; items_covered: number; items_total: number; is_new: boolean; host_push: string | null; invite_title: string | null };
      const { data: inv } = await db.from('invites').select('local_party_id').eq('id', b.invite_id).single();
      const s = await approvedStore(sid);
      later(
        pushTo(
          r.host_push,
          r.is_new ? 'New store quote' : 'A store updated its quote',
          `${s?.name ?? 'A store'}: ${money(r.subtotal_cents)} before tax for ${r.items_covered} of ${r.items_total} drinks.`,
          { url: inv?.local_party_id ? `/party/${inv.local_party_id}/quotes` : '/parties' },
        ),
      );
      return json({ ok: true, bid_id: r.bid_id, subtotal_cents: r.subtotal_cents, items_covered: r.items_covered, items_total: r.items_total });
    }

    case 'withdraw': {
      if (typeof b.bid_id !== 'string' || !UUID_RE.test(b.bid_id)) return json({ error: 'Bad request' }, 400);
      const { data } = await db.rpc('store_withdraw', { p_store: sid, p_bid: b.bid_id });
      return data === true ? json({ ok: true }) : json({ error: 'That quote can\'t be taken back now.' }, 400);
    }

    case 'quotes': {
      const { data, error } = await db.rpc('store_quote_history', { p_store: sid });
      if (error) return json({ error: dbError(error) }, 400);
      return json({ quotes: data ?? [] });
    }

    case 'earnings': {
      const { data, error } = await db.rpc('store_earnings', { p_store: sid });
      if (error) return json({ error: dbError(error) }, 400);
      return json({ earnings: data });
    }

    case 'orders': {
      const { data, error } = await db.rpc('store_order_list', { p_store: sid });
      if (error) return json({ error: dbError(error) }, 400);
      return json({ orders: data ?? [] });
    }

    case 'order': {
      if (typeof b.order_id !== 'string' || !UUID_RE.test(b.order_id)) return json({ error: 'Bad request' }, 400);
      const status = typeof b.status === 'string' ? b.status : '';
      if (!['accepted', 'ready', 'completed', 'declined'].includes(status)) return json({ error: 'Bad status' }, 400);
      const { data, error } = await db.rpc('store_set_order', { p_store: sid, p_order: b.order_id, p_status: status, p_note: clean(b.note, 200) });
      if (error) return json({ error: dbError(error) }, 400);
      const r = data as { host_push: string | null; invite_title: string | null };
      const s = await approvedStore(sid);
      const { data: o } = await db.from('store_orders').select('invite_id, invites(local_party_id)').eq('id', b.order_id).single();
      // deno-lint-ignore no-explicit-any
      const local = (o as any)?.invites?.local_party_id;
      const text =
        status === 'accepted'
          ? `${s?.name} accepted your order.`
          : status === 'ready'
            ? `${s?.name} has your bottles ready for pickup.`
            : status === 'completed'
              ? `${s?.name} marked your order picked up.`
              : `${s?.name} can't fill your order after all. Your other quotes are back.`;
      later(pushTo(r.host_push, r.invite_title || 'Your party', text, { url: local ? `/party/${local}/quotes` : '/parties' }));
      return json({ ok: true, status });
    }

    case 'alerts': {
      let q = db.from('store_alerts').select('id,kind,invite_id,bid_id,order_id,title,body,read_at,created_at').eq('store_id', sid);
      if (typeof b.before === 'string' && !Number.isNaN(Date.parse(b.before))) q = q.lt('created_at', b.before);
      const { data } = await q.order('created_at', { ascending: false }).limit(50);
      const { count } = await db.from('store_alerts').select('id', { count: 'exact', head: true }).eq('store_id', sid).is('read_at', null);
      return json({ alerts: data ?? [], unread: count ?? 0 });
    }

    case 'alerts_read': {
      let q = db.from('store_alerts').update({ read_at: new Date().toISOString() }).eq('store_id', sid).is('read_at', null);
      if (Array.isArray(b.ids)) q = q.in('id', b.ids.filter((x): x is string => typeof x === 'string' && UUID_RE.test(x)).slice(0, 200));
      await q;
      return json({ ok: true });
    }

    case 'settings': {
      if (m.role !== 'owner') return json({ error: 'Only the store owner can change settings.' }, 403);
      const p: Record<string, unknown> = {};
      if (typeof b.name === 'string') p.name = clean(b.name, 80);
      if (typeof b.phone === 'string') {
        if (!/^\+?[0-9 ().-]{10,20}$/.test(b.phone.trim())) return json({ error: 'Enter a phone number.' }, 400);
        p.phone = b.phone.trim();
      }
      if (typeof b.email === 'string') {
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email.trim())) return json({ error: 'Enter an email.' }, 400);
        p.email = b.email.trim();
      }
      if (typeof b.website === 'string') {
        const w = b.website.trim();
        if (w && !/^https:\/\/\S+$/i.test(w)) return json({ error: 'Website must start with https://' }, 400);
        p.website = w;
      }
      if (b.serve_radius_mi !== undefined) {
        const r = Number(b.serve_radius_mi);
        if (!Number.isInteger(r) || r < 1 || r > 30) return json({ error: 'Pick a distance from 1 to 30 miles.' }, 400);
        p.serve_radius_mi = r;
      }
      if (typeof b.pickup_note === 'string') p.pickup_note = clean(b.pickup_note, 200);
      if (typeof b.alert_email === 'boolean') p.alert_email = b.alert_email;
      if (typeof b.accepting === 'boolean') p.accepting = b.accepting;
      if (typeof b.checkout_system === 'string') {
        if (!CHECKOUT_SYSTEMS.has(b.checkout_system)) return json({ error: 'Pick a checkout system.' }, 400);
        p.checkout_system = b.checkout_system;
      }
      if (typeof b.checkout_other === 'string') p.checkout_other = clean(b.checkout_other, 60);
      if (typeof b.order_hub === 'string') {
        if (!ORDER_HUBS.has(b.order_hub)) return json({ error: 'Bad order hub.' }, 400);
        p.order_hub = b.order_hub;
      }
      const { error } = await db.rpc('store_update', { p_store: sid, p });
      if (error) return json({ error: dbError(error) }, 400);
      return json({ ok: true });
    }

    case 'billing': {
      const { data, error } = await db.rpc('store_billing', { p_store: sid });
      if (error) return json({ error: dbError(error) }, 400);
      return json({ billing: data });
    }

    case 'members': {
      const { data } = await db.from('store_members').select('user_id,role,created_at').eq('store_id', sid);
      const people = await Promise.all(
        (data ?? []).map(async (r) => {
          const { data: u } = await db.auth.admin.getUserById(r.user_id);
          return { user_id: r.user_id, role: r.role, email: u.user?.email ?? '', you: r.user_id === me.id };
        }),
      );
      const { data: inv } = await db.from('store_member_invites').select('email,role,created_at').eq('store_id', sid);
      return json({ members: people, invited: inv ?? [] });
    }

    case 'member_add': {
      if (m.role !== 'owner') return json({ error: 'Only the store owner can add people.' }, 403);
      const email = clean(b.email, 160).toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: 'Enter an email.' }, 400);
      const role = b.role === 'owner' ? 'owner' : 'staff';
      const { count } = await db.from('store_member_invites').select('email', { count: 'exact', head: true }).eq('store_id', sid);
      if ((count ?? 0) >= 20) return json({ error: 'Too many people waiting to join.' }, 400);
      const { error } = await db.from('store_member_invites').upsert({ store_id: sid, email, role, invited_by: me.id });
      if (error) return json({ error: 'Could not add that email.' }, 400);
      return json({ ok: true });
    }

    case 'member_remove': {
      if (m.role !== 'owner') return json({ error: 'Only the store owner can remove people.' }, 403);
      if (typeof b.email === 'string') {
        await db.from('store_member_invites').delete().eq('store_id', sid).eq('email', b.email.toLowerCase());
        return json({ ok: true });
      }
      if (typeof b.user_id !== 'string' || !UUID_RE.test(b.user_id)) return json({ error: 'Bad request' }, 400);
      if (b.user_id === me.id) return json({ error: 'You can\'t remove yourself.' }, 400);
      await db.from('store_members').delete().eq('store_id', sid).eq('user_id', b.user_id);
      return json({ ok: true });
    }
  }
  return json({ error: 'Unknown action' }, 400);
}

async function admin(action: string, b: Body, _me: Caller): Promise<Response> {
  if (action === 'admin_stores') {
    const { data, error } = await db.rpc('admin_store_list');
    if (error) return json({ error: dbError(error) }, 400);
    return json({ stores: data ?? [] });
  }
  if (action === 'admin_review') {
    if (typeof b.store_id !== 'string' || !UUID_RE.test(b.store_id)) return json({ error: 'Bad request' }, 400);
    const act = typeof b.do === 'string' ? b.do : '';
    if (!['approve', 'reject', 'pause', 'fee_tier'].includes(act)) return json({ error: 'Bad action' }, 400);
    const tier = ['founding', 'standard', 'waived'].includes(b.fee_tier as string) ? (b.fee_tier as string) : null;
    if (act === 'fee_tier' && !tier) return json({ error: 'Pick a fee tier.' }, 400);
    if (act === 'approve') {
      // A store has to be on the map before it can see nearby parties.
      const { data: s } = await db.from('stores').select('lat,address,city,zip').eq('id', b.store_id).single();
      if (s && s.lat == null) {
        const geo = await geocodeStore(s.address, s.city, s.zip);
        if (!geo) return json({ error: 'We couldn\'t find this store\'s address on the map. Try again in a minute.' }, 400);
        await db.from('stores').update({ lat: geo[0], lon: geo[1] }).eq('id', b.store_id);
      }
    }
    const { data, error } = await db.rpc('admin_review_store', { p_store: b.store_id, p_action: act, p_note: clean(b.note, 300), p_fee_tier: tier });
    if (error) return json({ error: dbError(error) }, 400);
    const r = data as { email: string; name: string };
    if (act === 'approve') {
      later(emailStores([{ email: r.email, alert_email: true }], `${r.name} is live on Drinkpicks`, [
        `${r.name} is approved. Party lists near you will show up in your Drinkpicks store portal as hosts send them.`,
        'Keep the portal open, or watch your email, so you can quote while the list is open.',
      ], { label: 'Open the store portal', path: '' }));
    } else if (act === 'reject' || act === 'pause') {
      later(emailStores([{ email: r.email, alert_email: true }], act === 'reject' ? 'About your Drinkpicks sign-up' : 'Drinkpicks paused your store', [
        act === 'reject' ? `We couldn't approve ${r.name} for Drinkpicks.` : `Drinkpicks paused ${r.name}. You won't see new party lists for now.`,
        ...(clean(b.note, 300) ? [clean(b.note, 300)] : []),
        'Questions? Reply to info@futuremk.com.',
      ]));
    }
    return json({ ok: true });
  }
  if (action === 'admin_fee_config') {
    const set = b.set && typeof b.set === 'object' ? (b.set as Body) : null;
    if (set) {
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      for (const k of ['monthly_cents', 'founding_monthly_cents', 'per_order_cents', 'percent_bps', 'trial_days']) {
        if (set[k] !== undefined) {
          if (!Number.isInteger(set[k])) return json({ error: `${k} must be a whole number.` }, 400);
          patch[k] = set[k];
        }
      }
      if (typeof set.mode === 'string') patch.mode = set.mode;
      // percent_allowed is only changed in the database by hand, after a lawyer says yes.
      const { error } = await db.rpc('store_fee_config_set', { p: patch });
      if (error) return json({ error: dbError(error) }, 400);
    }
    const { data } = await db.rpc('store_fee_config_get');
    return json({ config: data });
  }
  if (action === 'admin_accrue') {
    const mo = typeof b.month === 'string' && /^[0-9]{4}-[0-9]{2}$/.test(b.month) ? `${b.month}-01` : null;
    if (!mo) return json({ error: 'Pick a month.' }, 400);
    const { data, error } = await db.rpc('accrue_monthly_fees', { p_month: mo });
    if (error) return json({ error: dbError(error) }, 400);
    return json({ ok: true, added: data });
  }
  return json({ error: 'Unknown action' }, 400);
}
