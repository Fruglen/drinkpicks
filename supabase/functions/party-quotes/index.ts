// party-quotes: the host asks nearby liquor stores to quote on the party's drink list, then picks one.
// Signed in (the host). POST { action, invite_id, ... }
//   open    { pickup_by?: ISO time, hours?: 1|2|4|8|12|24|48 }   send the list to stores near the party
//   close                                                        stop taking quotes (the host can still pick)
//   pick    { bid_id }                                           pick one store; the others are told
//   cancel  { reason? }                                          drop the picked store before pickup
// Reading quotes and rating a store are plain database calls from the app (host_party_quotes, host_rate_store).
// Stores only ever see the date, the pickup time, the distance, a guest-count band and the drinks.
import { db, type InviteRow, json, preflight, underLimit, UUID_RE } from '../_shared/invite.ts';
import { ensureGeo } from '../_shared/place.ts';
import { caller, clean, dbError, emailStores, later, money } from '../_shared/store.ts';

const HOURS = [1, 2, 4, 8, 12, 24, 48];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await underLimit(req, 'party-quotes', 30))) return json({ error: 'Too many tries. Wait a minute.' }, 429);
  const me = await caller(req);
  if (!me) return json({ error: 'Sign in first.' }, 401);

  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  if (typeof b.invite_id !== 'string' || !UUID_RE.test(b.invite_id)) return json({ error: 'Bad request' }, 400);
  const { data: inv } = await db.from('invites').select('*').eq('id', b.invite_id).maybeSingle<InviteRow>();
  if (!inv || inv.owner !== me.id) return json({ error: 'Only the host can do that.' }, 403);

  switch (b.action) {
    case 'open': {
      const geo = await ensureGeo(inv);
      if (!geo) return json({ error: 'We couldn\'t find the party\'s address on the map. Add a full street address and try again.' }, 400);
      const hours = HOURS.includes(Number(b.hours)) ? Number(b.hours) : 4;
      const pickup = typeof b.pickup_by === 'string' && !Number.isNaN(Date.parse(b.pickup_by)) ? new Date(b.pickup_by).toISOString() : null;
      const { data, error } = await db.rpc('host_open_quotes', { p_user: me.id, p_invite: inv.id, p_pickup_by: pickup, p_hours: hours });
      if (error) return json({ error: dbError(error) }, 400);
      const r = data as { pickup_by: string; quotes_close_at: string; stores: { store_id: string; email: string; alert_email: boolean; miles: number; alert_id: string }[] };
      later(
        Promise.all(
          r.stores.map((s) =>
            emailStores([s], `New party list ${s.miles} mi away`, [
              `A host ${s.miles} miles from your store wants quotes on their party drinks.`,
              `Pickup by ${fmt(r.pickup_by)}. Quotes close ${fmt(r.quotes_close_at)}.`,
            ], { label: 'See the list and quote', path: `#party/${inv.id}` }),
          ),
        ),
      );
      return json({ ok: true, pickup_by: r.pickup_by, quotes_close_at: r.quotes_close_at, stores_told: r.stores.length });
    }

    case 'close': {
      const { error } = await db.rpc('host_close_quotes', { p_user: me.id, p_invite: inv.id });
      if (error) return json({ error: dbError(error) }, 400);
      return json({ ok: true });
    }

    case 'pick': {
      if (typeof b.bid_id !== 'string' || !UUID_RE.test(b.bid_id)) return json({ error: 'Pick a quote.' }, 400);
      const { data: bid } = await db.from('party_bids').select('invite_id,subtotal_cents,ready_at').eq('id', b.bid_id).maybeSingle();
      if (!bid || bid.invite_id !== inv.id) return json({ error: 'That quote is gone.' }, 404);
      const { data, error } = await db.rpc('host_pick', { p_user: me.id, p_bid: b.bid_id });
      if (error) return json({ error: dbError(error) }, 400);
      const r = data as { order_id: string; stores: { email: string; alert_email: boolean; won: boolean }[] };
      later(
        (async () => {
          await emailStores(r.stores.filter((s) => s.won), 'You won a party order', [
            `A host picked your quote of ${money(bid.subtotal_cents)} before tax.`,
            `Have it ready by ${fmt(bid.ready_at)}. Guests pay at your counter and show ID there.`,
          ], { label: 'Accept the order', path: `#order/${r.order_id}` });
          await emailStores(r.stores.filter((s) => !s.won), 'The host picked another store', [
            'Thanks for quoting. The host went with another store this time.',
          ]);
        })(),
      );
      return json({ ok: true, order_id: r.order_id });
    }

    case 'cancel': {
      const { data, error } = await db.rpc('host_cancel_order', { p_user: me.id, p_invite: inv.id, p_reason: clean(b.reason, 200) });
      if (error) return json({ error: dbError(error) }, 400);
      const s = data as { email: string; alert_email: boolean } | null;
      if (s) later(emailStores([s], 'A host canceled their order', ['No need to set the bottles aside for this party.']));
      return json({ ok: true });
    }
  }
  return json({ error: 'Unknown action' }, 400);
});

function fmt(iso: string) {
  return new Date(iso).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
