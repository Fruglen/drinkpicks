// End-to-end test for store bidding, against a LOCAL Supabase stack only (never the live project).
//
//   1. supabase start, then supabase db reset (applies every migration)
//   2. python3 supabase/tests/store-bidding/tabc_stand_in.py    (stands in for TABC's open data; port 8787)
//   3. supabase functions serve --env-file <file with TABC_API_BASE=http://<docker gateway>:8787/r.json>
//   4. API_URL=... ANON_KEY=... SERVICE_ROLE_KEY=... DB_URL=... node supabase/tests/store-bidding/e2e.mjs
//
// The free geocoders can't be reached from every test machine, so the test puts the stores and the party
// on the map with SQL, the way the geocoder would. Everything else runs through the real edge functions.
import { createClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const API = process.env.API_URL ?? 'http://127.0.0.1:54321';
const ANON = process.env.ANON_KEY;
const SERVICE = process.env.SERVICE_ROLE_KEY;
const DB_URL = process.env.DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
if (!ANON || !SERVICE) throw new Error('Set ANON_KEY and SERVICE_ROLE_KEY');
if (!/127\.0\.0\.1|localhost/.test(API + DB_URL)) throw new Error('Local stack only.');

const admin = createClient(API, SERVICE, { auth: { persistSession: false } });
const sql = (q) => execFileSync('psql', [DB_URL, '-Atqc', q], { encoding: 'utf8' }).trim();

let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) passed++;
  else failures.push(`${name}${detail === undefined ? '' : ` -> ${JSON.stringify(detail).slice(0, 400)}`}`);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

async function user(tag) {
  const email = `e2e-${tag}-${Date.now()}@example.invalid`;
  const password = `pw-${crypto.randomUUID()}`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const c = createClient(API, ANON, { auth: { persistSession: false } });
  const s = await c.auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  return { id: data.user.id, email, jwt: s.data.session.access_token, client: c };
}

async function call(fn, who, body) {
  const res = await fetch(`${API}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: ANON, ...(who ? { authorization: `Bearer ${who.jwt}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

// Central time helper: an ISO string for a wall-clock time in Texas.
function central(y, mo, d, h, mi = 0) {
  const guess = new Date(Date.UTC(y, mo - 1, d, h + 6, mi));
  const shown = new Date(guess.toLocaleString('en-US', { timeZone: 'America/Chicago' }));
  const diff = shown.getHours() - h;
  return new Date(guess.getTime() - diff * 3600e3).toISOString();
}
// The next Saturday at least 5 days out, so every time below is in the future and on an open day.
const base = new Date();
base.setUTCDate(base.getUTCDate() + 5);
base.setUTCDate(base.getUTCDate() + ((6 - base.getUTCDay() + 7) % 7));
const [Y, M, D] = [base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate()];
const partyAt = central(Y, M, D, 19);
const readyGood = central(Y, M, D, 15);
const readySunday = central(Y, M, D + 1, 14);
const readyLate = central(Y, M, D, 20); // after the 7 PM pickup, while stores are still open

// ------------------------------------------------------------------ people
const host = await user('host');
const ownerA = await user('store-a');
const ownerB = await user('store-b');
const ownerFar = await user('store-far');
const ownerBar = await user('bar');
const boss = await user('admin');
const stranger = await user('stranger');
sql(`insert into private.app_admin (user_id) values ('${boss.id}')`);

// ------------------------------------------------------------------ sign-up and the TABC check
let r = await call('store-signup', null, { action: 'check', tabc_license_id: '900001' });
check('signup needs a login', r.status === 401, r);
r = await call('store-signup', ownerBar, { action: 'check', tabc_license_id: '900003' });
check('a bar permit (MB) is refused', r.status === 422 && r.body.reason === 'wrong_type', r);
r = await call('store-signup', ownerBar, { action: 'check', tabc_license_id: '900004' });
check('an expired permit is refused', r.status === 422 && r.body.reason === 'expired', r);
r = await call('store-signup', ownerBar, { action: 'check', tabc_license_id: '123456' });
check('an unknown permit is refused', r.status === 422 && r.body.reason === 'not_found', r);
r = await call('store-signup', ownerA, { action: 'check', tabc_license_id: '900001' });
check('check shows what TABC has on file', r.status === 200 && r.body.permit.city === 'PLANO' && r.body.permit.zip === '75093', r);

r = await call('store-signup', ownerA, { action: 'create', tabc_license_id: '900001', name: 'Store A', phone: '(972) 555-0101', serve_radius_mi: 10 });
check('sign-up asks which checkout system the store uses', r.status === 400 && /checkout system/.test(r.body.error), r);
r = await call('store-signup', ownerA, { action: 'create', tabc_license_id: '900001', name: 'Store A', phone: '(972) 555-0101', serve_radius_mi: 10, checkout_system: 'clover', order_hub: 'none' });
check('store A signs up', r.status === 200 && r.body.store_id, r);
const storeA = r.body.store_id;
r = await call('store-signup', ownerB, { action: 'create', tabc_license_id: '900002', phone: '972-555-0102', email: 'b-alerts@example.invalid', serve_radius_mi: 8, checkout_system: 'other', checkout_other: 'Cash register', order_hub: 'cityhive' });
check('store B signs up with the TABC trade name', r.status === 200, r);
const storeB = r.body.store_id;
r = await call('store-signup', ownerFar, { action: 'create', tabc_license_id: '900005', phone: '512-555-0103', serve_radius_mi: 30, checkout_system: 'square' });
const storeFar = r.body.store_id;
r = await call('store-signup', stranger, { action: 'create', tabc_license_id: '900001', phone: '972-555-0199', checkout_system: 'none' });
check('the same permit can\'t sign up twice', r.status === 409, r);
check('the checkout system and order hub are saved', sql(`select checkout_system||'|'||checkout_other||'|'||order_hub from public.stores where id='${storeB}'`) === 'other|Cash register|cityhive');
check('the address comes from TABC, not the form', sql(`select address||'|'||city||'|'||zip||'|'||name from public.stores where id='${storeB}'`) === '200 TEST AVE|RICHARDSON|75080|TEST STORE B');

// Put the stores on the map (Plano, Richardson, Austin), as the geocoder would.
sql(`update public.stores set lat=33.0198, lon=-96.6989 where id='${storeA}'; update public.stores set lat=32.9483, lon=-96.7299 where id='${storeB}'; update public.stores set lat=30.2672, lon=-97.7431 where id='${storeFar}';`);

r = await call('store-api', ownerA, { action: 'parties' });
check('a pending store sees no parties', r.status === 200 && r.body.status === 'pending' && r.body.parties.length === 0, r);

// ------------------------------------------------------------------ Drinkpicks approves
r = await call('store-api', ownerA, { action: 'admin_stores' });
check('a store owner can\'t use admin actions', r.status === 403, r);
r = await call('store-api', boss, { action: 'admin_stores' });
check('admin sees the pending stores', r.status === 200 && r.body.stores.filter((s) => s.status === 'pending').length >= 3, r.status);
for (const id of [storeA, storeB, storeFar]) {
  r = await call('store-api', boss, { action: 'admin_review', store_id: id, do: 'approve' });
  check(`admin approves ${id === storeA ? 'A' : id === storeB ? 'B' : 'Far'}`, r.status === 200, r);
}
check('approval starts the 60-day free trial', sql(`select (trial_ends_at::date - approved_at::date) from public.stores where id='${storeA}'`) === '60');

// ------------------------------------------------------------------ the host's party
const inviteId = sql(`insert into public.invites (owner, local_party_id, title, host_name, starts_at, place_name, address, lat, lon, geo_query, status, registry_on, time_zone)
  values ('${host.id}', 'e2e-party-${Date.now()}', 'Secret title', 'Hosty McHost', '${partyAt}', 'Home', '1 Host Way, Plano, TX 75093', 33.0300, -96.7000, '1 Host Way, Plano, TX 75093', 'active', true, 'America/Chicago') returning id`).split('\n')[0];
const items = sql(`insert into public.registry_items (invite_id, name, category, qty_needed, qty_host_has, status, position) values
  ('${inviteId}', 'Tito''s Handmade Vodka 750 ml', 'vodka', 3, 1, 'listed', 0),
  ('${inviteId}', 'Espolon Blanco 750 ml', 'tequila', 2, 0, 'listed', 1),
  ('${inviteId}', 'La Marca Prosecco 750 ml', 'bubbly', 4, 0, 'listed', 2),
  ('${inviteId}', 'Ice', 'other', 1, 1, 'listed', 3) returning id`).split('\n');
const [vodka, tequila, prosecco] = items;
sql(`insert into public.registry_claims (item_id, invite_id, voter_key, name) values ('${tequila}', '${inviteId}', 'e2e_voter_key_000001', 'Dana Guest')`);

r = await call('party-quotes', stranger, { action: 'open', invite_id: inviteId });
check('only the host can open quotes', r.status === 403, r);
r = await call('party-quotes', host, { action: 'open', invite_id: inviteId, hours: 4 });
check('host sends the list to nearby stores', r.status === 200 && r.body.stores_told === 2, r);
check('pickup defaults to the party start (a Saturday, stores are open then)', r.body.pickup_by && Math.abs(Date.parse(r.body.pickup_by) - Date.parse(partyAt)) < 1000, r.body);
r = await call('party-quotes', host, { action: 'open', invite_id: inviteId, hours: 4 });
check('opening again doesn\'t alert the same stores twice', r.status === 200 && sql(`select count(*) from public.store_alerts where invite_id='${inviteId}' and kind='new_party'`) === '2', r);

// ------------------------------------------------------------------ live alerts (Supabase Realtime)
const liveA = [];
const ch = ownerA.client
  .channel('e2e-alerts')
  .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'store_alerts', filter: `store_id=eq.${storeA}` }, (p) => liveA.push(p.new));
await new Promise((ok, no) => {
  const t = setTimeout(() => no(new Error('realtime did not subscribe')), 15000);
  ch.subscribe((s) => s === 'SUBSCRIBED' && (clearTimeout(t), ok()));
});
// The first subscription after a reset starts Realtime's replication, which takes a few seconds.
// Send a probe alert until it arrives, so the real check below isn't racing the start-up.
for (let i = 0; i < 20 && !liveA.some((a) => a.title === 'e2e probe'); i++) {
  sql(`select private.store_alert('${storeA}', 'party_changed', 'e2e probe', '')`);
  await new Promise((ok) => setTimeout(ok, 1000));
}
check('Realtime delivers store A\'s alerts to store A', liveA.some((a) => a.title === 'e2e probe'), liveA);

// ------------------------------------------------------------------ stores see the list
r = await call('store-api', ownerA, { action: 'parties' });
const pA = r.body.parties?.[0];
check('store A (in range) sees the party list', r.status === 200 && r.body.parties.length === 1 && pA.invite_id === inviteId, r);
check('store A sees only what is left to buy', pA && pA.items.length === 3 && pA.items.find((i) => i.item_id === vodka)?.qty === 2, pA?.items);
const leaked = JSON.stringify(pA ?? {});
check('store A never sees the title, host name or address', !/Secret title|Hosty|Host Way|Dana/.test(leaked), leaked.slice(0, 300));
r = await call('store-api', ownerFar, { action: 'parties' });
check('the Austin store (out of range) sees nothing', r.status === 200 && r.body.parties.length === 0, r);
const { data: peek } = await ownerA.client.from('invites').select('id').eq('id', inviteId);
check('store A can\'t read the invite table', Array.isArray(peek) && peek.length === 0, peek);

// ------------------------------------------------------------------ quotes
const linesA = [
  { item_id: vodka, unit_price_cents: 2299 },
  { item_id: tequila, unit_price_cents: 2699 },
  { item_id: prosecco, unit_price_cents: 1399 },
];
r = await call('store-api', ownerA, { action: 'quote', invite_id: inviteId, lines: linesA, ready_at: readySunday });
check('a Sunday ready time is refused', r.status === 400 && /Monday to Saturday/.test(r.body.error), r);
r = await call('store-api', ownerA, { action: 'quote', invite_id: inviteId, lines: linesA, ready_at: readyLate });
check('a ready time after pickup is refused', r.status === 400 && /pickup deadline/.test(r.body.error), r);
r = await call('store-api', ownerA, { action: 'quote', invite_id: inviteId, lines: [{ item_id: vodka, unit_price_cents: 0 }], ready_at: readyGood });
check('a zero price is refused', r.status === 400, r);
r = await call('store-api', ownerA, { action: 'quote', invite_id: inviteId, lines: linesA, ready_at: readyGood, note: 'Ask at the register' });
check('store A quotes the whole list', r.status === 200 && r.body.subtotal_cents === 2 * 2299 + 2 * 2699 + 4 * 1399 && r.body.items_covered === 3, r);
const bidA = r.body.bid_id;
r = await call('store-api', ownerA, { action: 'parties' });
check('the next bid starts from the last price the store charged', r.body.parties?.[0]?.items.find((i) => i.item_id === vodka)?.last_price_cents === 2299, r.body.parties?.[0]?.items);
r = await call('store-api', ownerB, {
  action: 'quote', invite_id: inviteId, ready_at: readyGood,
  lines: [{ item_id: vodka, unit_price_cents: 2199, barcode: '082000727606' }, { item_id: tequila, available: false, swap_name: 'Lunazul Blanco 750 ml' }, { item_id: prosecco, unit_price_cents: 1299 }],
});
check('store B quotes two of three, with a swap', r.status === 200 && r.body.items_covered === 2 && r.body.subtotal_cents === 2 * 2199 + 4 * 1299, r);
const bidB = r.body.bid_id;
check('a bottle\'s barcode is kept on the quote line', sql(`select barcode from public.party_bid_items where bid_id='${bidB}' and item_id='${vodka}'`) === '082000727606');
check('the store remembers price and barcode, but not a swap', sql(`select count(*)||'|'||max(barcode) from public.store_products where store_id='${storeB}'`) === '2|082000727606');
r = await call('store-api', ownerB, { action: 'quote', invite_id: inviteId, ready_at: readyGood, lines: [{ item_id: vodka, unit_price_cents: 2199, barcode: '12ab' }] });
check('a bad barcode is dropped, not saved', r.status === 200 && sql(`select coalesce(barcode, '-') from public.party_bid_items where bid_id='${bidB}' and item_id='${vodka}'`) === '-', r);
r = await call('store-api', ownerB, {
  action: 'quote', invite_id: inviteId, ready_at: readyGood,
  lines: [{ item_id: vodka, unit_price_cents: 2199, barcode: '082000727606' }, { item_id: tequila, available: false, swap_name: 'Lunazul Blanco 750 ml' }, { item_id: prosecco, unit_price_cents: 1299 }],
});
r = await call('store-api', ownerFar, { action: 'quote', invite_id: inviteId, lines: linesA, ready_at: readyGood });
check('an out-of-range store can\'t quote', r.status === 400, r);
r = await call('store-api', ownerA, { action: 'quote', invite_id: inviteId, lines: linesA.map((l) => ({ ...l, unit_price_cents: l.unit_price_cents - 100 })), ready_at: readyGood });
check('store A can lower its quote', r.status === 200 && r.body.bid_id === bidA, r);
check('a changed quote counts as a new revision', sql(`select revision from public.party_bids where id='${bidA}'`) === '2');

const { data: bOwn } = await ownerB.client.from('party_bids').select('id,store_id');
check('store B can read only its own quote', bOwn?.length === 1 && bOwn[0].id === bidB, bOwn);
r = await call('store-api', ownerB, { action: 'parties' });
check('stores see how many others quoted, not their prices', r.body.parties[0].other_quotes === 1 && !JSON.stringify(r.body).includes(String(2 * 2199 - 2 * 100)), r.body.parties?.[0]?.other_quotes);

// ------------------------------------------------------------------ the host compares and picks
const hq = await host.client.rpc('host_party_quotes', { p_invite: inviteId });
check('host sees both quotes side by side', !hq.error && hq.data.quotes.length === 2, hq.error ?? hq.data);
const qA = hq.data?.quotes.find((q) => q.bid_id === bidA);
check('the quote shows store, distance, totals and lines', qA && qA.store.name === 'Store A' && qA.store.miles > 0 && qA.lines.length === 3 && qA.items_total === 3, qA);
check('the full-coverage quote is listed first', hq.data?.quotes[0].bid_id === bidA, hq.data?.quotes.map((q) => q.items_covered));
const sq = await ownerA.client.rpc('host_party_quotes', { p_invite: inviteId });
check('a store can\'t read the host\'s quote view', !!sq.error, sq.data);
const direct = await host.client.rpc('host_pick', { p_user: host.id, p_bid: bidA });
check('host_pick can\'t be called from a browser', !!direct.error, direct.data);

r = await call('party-quotes', stranger, { action: 'pick', invite_id: inviteId, bid_id: bidA });
check('a stranger can\'t pick', r.status === 403, r);
r = await call('party-quotes', host, { action: 'pick', invite_id: inviteId, bid_id: bidA });
check('host picks store A', r.status === 200 && r.body.order_id, r);
let orderA = r.body.order_id;
check('store B is marked not picked', sql(`select status from public.party_bids where id='${bidB}'`) === 'lost');
r = await call('store-api', ownerB, { action: 'quotes' });
const histB = r.body.quotes?.find((q) => q.bid_id === bidB);
check('a lost quote shows the winning total and nothing else', histB?.status === 'lost' && histB.winning_cents === 2 * 2199 + 2 * 2599 + 4 * 1299 && !JSON.stringify(r.body).includes('Store A'), histB);
check('store B gets a "picked another store" alert', sql(`select count(*) from public.store_alerts where store_id='${storeB}' and kind='bid_lost'`) === '1');
r = await call('store-api', ownerA, { action: 'parties' });
check('the picked party leaves the open list', r.body.parties.length === 0, r.body);
r = await call('store-api', ownerB, { action: 'quote', invite_id: inviteId, lines: linesA, ready_at: readyGood });
check('no more quotes after a pick', r.status === 400, r);

await new Promise((ok) => setTimeout(ok, 2500));
check('store A got the win live (Realtime)', liveA.some((a) => a.kind === 'bid_won' && a.order_id === orderA), liveA.map((a) => a.kind));
await ownerA.client.removeChannel(ch);

// Guests see where to buy and the prices.
const ps = await admin.rpc('invite_picked_store', { p_invite: inviteId });
check('guests get the picked store, its address and prices', !ps.error && ps.data.name === 'Store A' && ps.data.prices[vodka] === 2199 && ps.data.address === '100 TEST ST', ps.error ?? ps.data);

// The host's app reads quotes straight from the database (host_party_quotes).
const afterPick = await host.client.rpc('host_party_quotes', { p_invite: inviteId });
const pickedA = afterPick.data?.quotes?.find((q) => q.bid_id === bidA);
check('the host app sees the pick, the order and the picked store\'s prices', !afterPick.error && afterPick.data.picked_bid_id === bidA && afterPick.data.order?.status === 'new' && !afterPick.data.open && pickedA?.lines.some((l) => l.item_id === vodka && l.unit_price_cents === 2199), afterPick.error ?? afterPick.data);

// A guest who is going sees where to buy on the invite, with the store's price for their bottle.
const guestEdit = 'e2e-guest-edit-token-0123456789abcdefghijklmnop';
sql(`insert into public.invite_rsvps (invite_id, edit_token_hash, voter_key, name, answer) values ('${inviteId}', '${createHash('sha256').update(guestEdit).digest('hex')}', 'e2e_voter_key_000001', 'Dana Guest', 'going')`);
const shareToken = sql(`select share_token from public.invites where id='${inviteId}'`);
r = await call('invite-public', null, { token: shareToken, edit_token: guestEdit });
check('a going guest sees the picked store and its prices on the invite', r.status === 200 && r.body.store?.name === 'Store A' && r.body.store.prices[tequila] === 2599 && r.body.registry?.items.find((i) => i.id === tequila)?.mine === 1, r.body.store ?? r);
r = await call('invite-public', null, { token: shareToken });
check('someone with only the link does not see the store', r.status === 200 && !r.body.store, r.body.store);

// ------------------------------------------------------------------ cancel and re-pick
r = await call('party-quotes', host, { action: 'cancel', invite_id: inviteId, reason: 'Changed my mind' });
check('host cancels store A', r.status === 200, r);
check('store B\'s quote comes back', sql(`select status from public.party_bids where id='${bidB}'`) === 'active');
check('store A is told', sql(`select count(*) from public.store_alerts where store_id='${storeA}' and kind='order_canceled'`) === '1');
r = await call('party-quotes', host, { action: 'pick', invite_id: inviteId, bid_id: bidA });
check('a canceled store\'s quote can\'t be picked again', r.status === 400, r);
r = await call('party-quotes', host, { action: 'pick', invite_id: inviteId, bid_id: bidB });
check('host picks store B instead', r.status === 200, r);
const orderB = r.body.order_id;

// ------------------------------------------------------------------ the store fills the order
r = await call('store-api', ownerA, { action: 'order', order_id: orderB, status: 'accepted' });
check('store A can\'t touch store B\'s order', r.status === 400, r);
r = await call('store-api', ownerB, { action: 'orders' });
const o = r.body.orders?.find((x) => x.order_id === orderB);
check('store B sees the order with the host\'s first name only', o && o.host_first_name === 'Hosty' && !JSON.stringify(o).includes('McHost'), o);
check('the order shows who claimed what (first names)', o?.lines.find((l) => l.item_id === tequila)?.claimed_by?.[0] === 'Dana', o?.lines);
r = await call('store-api', ownerB, { action: 'order', order_id: orderB, status: 'ready' });
check('an order can\'t skip accepting', r.status === 400, r);
for (const s of ['accepted', 'ready', 'completed']) {
  r = await call('store-api', ownerB, { action: 'order', order_id: orderB, status: s });
  check(`store B marks the order ${s}`, r.status === 200, r);
}
r = await host.client.rpc('host_rate_store', { p_order: orderB, p_stars: 5, p_note: 'Fast and friendly' });
check('host rates the store', !r.error, r.error);
r = await call('store-api', ownerB, { action: 'earnings' });
check('earnings count the picked-up order and its sales', r.status === 200 && r.body.earnings.month.orders === 1 && r.body.earnings.month.sales_cents === 2 * 2199 + 4 * 1299 && r.body.earnings.month.won >= 1, r.body);
r = await call('store-api', ownerB, { action: 'orders' });
check('the order keeps each bottle\'s barcode for the register', r.body.orders?.find((x) => x.order_id === orderB)?.lines.find((l) => l.item_id === vodka)?.barcode === '082000727606', r.body.orders?.[0]?.lines);
const again = await host.client.rpc('host_party_quotes', { p_invite: inviteId });
check('the rating shows on the host\'s view', again.data?.order?.rating === 5, again.data?.order);

// ------------------------------------------------------------------ fees: a record only, nothing is charged
r = await call('store-api', ownerB, { action: 'billing' });
check('billing shows the founding rate during the trial', r.status === 200 && r.body.billing.monthly_cents === 4900 && r.body.billing.due_cents === 0, r.body);
r = await call('store-api', boss, { action: 'admin_fee_config', set: { mode: 'percent' } });
check('a percentage fee stays off until a lawyer says yes', r.status === 400, r);
const month = new Date().toISOString().slice(0, 7);
r = await call('store-api', boss, { action: 'admin_accrue', month });
check('monthly fees are recorded as waived during the trial', r.status === 200 && sql(`select string_agg(distinct status, ',') from public.store_fees where kind='monthly'`) === 'waived', r);

// ------------------------------------------------------------------ settings and team
r = await call('store-api', ownerA, { action: 'settings', serve_radius_mi: 50 });
check('radius over 30 miles is refused', r.status === 400, r);
r = await call('store-api', ownerA, { action: 'settings', serve_radius_mi: 12, pickup_note: 'Ask at the register for Drinkpicks orders' });
check('owner changes radius and pickup note', r.status === 200, r);
r = await call('store-api', ownerA, { action: 'member_add', email: stranger.email });
check('owner adds a staff email', r.status === 200, r);
r = await call('store-api', stranger, { action: 'me' });
check('staff joins the store on next sign-in', r.body.stores?.some((s) => s.id === storeA && s.role === 'staff'), r.body);
r = await call('store-api', stranger, { action: 'settings', serve_radius_mi: 5 });
check('staff can\'t change settings', r.status === 403, r);

// ------------------------------------------------------------------ a canceled party
const inv2 = sql(`insert into public.invites (owner, local_party_id, title, host_name, starts_at, place_name, address, lat, lon, geo_query, status, registry_on)
  values ('${host.id}', 'e2e-party2-${Date.now()}', 'Two', 'Host', '${partyAt}', 'Home', '2 Host Way, Plano, TX 75093', 33.03, -96.70, '2 Host Way, Plano, TX 75093', 'active', true) returning id`).split('\n')[0];
sql(`insert into public.registry_items (invite_id, name, qty_needed, status) values ('${inv2}', 'Topo Chico 12 pack', 2, 'listed')`);
r = await call('party-quotes', host, { action: 'open', invite_id: inv2, hours: 2 });
check('second party opens', r.status === 200, r);
const item2 = sql(`select id from public.registry_items where invite_id='${inv2}'`);
r = await call('store-api', ownerA, { action: 'quote', invite_id: inv2, lines: [{ item_id: item2, unit_price_cents: 1599 }], ready_at: readyGood });
const bid2 = r.body.bid_id;
await host.client.from('invites').update({ status: 'canceled', quotes_on: false, picked_bid_id: bidA }).eq('id', inv2);
check('canceling the party withdraws open quotes', sql(`select status from public.party_bids where id='${bid2}'`) === 'withdrawn');
check('a host can\'t set quote columns by hand', sql(`select quotes_on::text || coalesce(picked_bid_id::text, '-') from public.invites where id='${inv2}'`) === 'true-');

// ------------------------------------------------------------------ signed out
const anon = createClient(API, ANON, { auth: { persistSession: false } });
const { data: anonStores } = await anon.from('stores').select('id');
check('signed-out visitors can\'t read stores', !anonStores || anonStores.length === 0, anonStores);

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log(failures.join('\n'));
  process.exit(1);
}
process.exit(0);
