// store-signup: a liquor store signs up for Drinkpicks. Signed in (the store's own login), POST:
//   { action: 'check', tabc_license_id }                       -> what TABC's records say, before signing up
//   { action: 'create', tabc_license_id, name?, phone, email?, website?, serve_radius_mi?, pickup_note?,
//     checkout_system, checkout_other?, order_hub? }
// The permit must be an active Texas off-premise permit in TABC's public records. The address comes from
// that record, never from the form. The store then waits for a Drinkpicks person to approve it.
import { db, json, preflight, underLimit } from '../_shared/invite.ts';
import { caller, checkPermit, CHECKOUT_SYSTEMS, clean, dbError, emailOn, geocodeStore, OFF_PREMISE, ORDER_HUBS, sendEmail } from '../_shared/store.ts';

const ADMIN_EMAIL = Deno.env.get('STORE_ADMIN_EMAIL') ?? '';
const PERMIT_RE = /^[0-9]{5,12}$/;
const PHONE_RE = /^\+?[0-9 ().-]{10,20}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await underLimit(req, 'store-signup', 10))) return json({ error: 'Too many tries. Wait a minute.' }, 429);

  const me = await caller(req);
  if (!me) return json({ error: 'Sign in first.' }, 401);

  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }

  const permitId = clean(b.tabc_license_id, 20).replace(/[^0-9]/g, '');
  if (!PERMIT_RE.test(permitId)) return json({ error: 'Enter the permit number from your TABC certificate (numbers only).' }, 400);

  const { data: taken } = await db.from('stores').select('id').eq('tabc_license_id', permitId).maybeSingle();
  if (taken) return json({ error: 'This permit is already on Drinkpicks. Ask the person who signed it up to add you.' }, 409);

  const check = await checkPermit(permitId);
  if (!check.ok) return json({ error: check.message, reason: check.reason }, check.reason === 'unavailable' ? 503 : 422);
  const p = check.permit;
  const found = {
    tabc_license_id: p.license_id,
    license_type: p.license_type,
    license_label: OFF_PREMISE[p.license_type],
    trade_name: p.trade_name,
    owner: p.owner,
    address: p.address,
    city: p.city,
    zip: p.zip,
    expires: p.expires,
    status: p.status,
  };
  if (b.action === 'check') return json({ ok: true, permit: found });
  if (b.action !== 'create') return json({ error: 'Bad request' }, 400);

  const phone = clean(b.phone, 20);
  if (!PHONE_RE.test(phone)) return json({ error: 'Enter the store phone number.' }, 400);
  const email = (clean(b.email, 160) || me.email || '').toLowerCase();
  if (!EMAIL_RE.test(email)) return json({ error: 'Enter an email for order alerts.' }, 400);
  const website = clean(b.website, 200);
  if (website && !/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(website)) return json({ error: 'Website must start with https://' }, 400);
  const radius = Number(b.serve_radius_mi ?? 10);
  if (!Number.isInteger(radius) || radius < 1 || radius > 30) return json({ error: 'Pick a distance from 1 to 30 miles.' }, 400);
  const checkout = typeof b.checkout_system === 'string' ? b.checkout_system : '';
  if (!CHECKOUT_SYSTEMS.has(checkout) || checkout === 'unknown') return json({ error: 'Pick the checkout system you ring sales on.' }, 400);
  const hub = typeof b.order_hub === 'string' && ORDER_HUBS.has(b.order_hub) ? b.order_hub : 'unknown';
  const name = clean(b.name, 80) || p.trade_name || p.owner;
  if (!name) return json({ error: 'Enter the store name.' }, 400);

  const geo = await geocodeStore(p.address, p.city, p.zip);
  const { data: storeId, error } = await db.rpc('store_create', {
    p_user: me.id,
    p: {
      name,
      tabc_license_id: p.license_id,
      tabc_license_type: p.license_type,
      tabc_trade_name: p.trade_name,
      tabc_owner: p.owner,
      tabc_status: p.status,
      tabc_expires: p.expires ?? '',
      tabc_record: p.record,
      address: p.address,
      city: p.city,
      zip: p.zip,
      lat: geo ? String(geo[0]) : '',
      lon: geo ? String(geo[1]) : '',
      phone,
      email,
      website,
      serve_radius_mi: radius,
      pickup_note: clean(b.pickup_note, 200),
      checkout_system: checkout,
      checkout_other: checkout === 'other' ? clean(b.checkout_other, 60) : '',
      order_hub: hub,
    },
  });
  if (error) return json({ error: dbError(error) }, 400);

  if (emailOn() && ADMIN_EMAIL) {
    await sendEmail(ADMIN_EMAIL, `New store to review: ${name}`, [
      `${name} signed up with TABC permit ${p.license_type} ${p.license_id}.`,
      `${p.address}, ${p.city} ${p.zip}. TABC status: ${p.status}.`,
      `Checkout: ${checkout === 'other' ? clean(b.checkout_other, 60) || 'other' : checkout}. App orders elsewhere: ${hub}.`,
    ], { label: 'Review stores', path: '#admin' });
  }
  return json({ ok: true, store_id: storeId, located: Boolean(geo), permit: found });
});
