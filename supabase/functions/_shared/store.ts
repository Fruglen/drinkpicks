// Shared pieces for the store side: who is calling, the TABC permit check, and store emails.
// Stores sign in with Supabase Auth (an emailed sign-in code). A store is separate from the people who
// sign in for it (store_members), so a partner system can act for the same store later.
import { db } from './invite.ts';

export type Caller = { id: string; email: string | null };

/** The signed-in person, or null. */
export async function caller(req: Request): Promise<Caller | null> {
  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!jwt) return null;
  const { data } = await db.auth.getUser(jwt);
  return data.user ? { id: data.user.id, email: data.user.email ?? null } : null;
}

export const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

// ------------------------------------------------------------------ TABC permit check
// TABC publishes every license and permit on the Texas open data portal (dataset 7hf9-qc9f, updated
// daily). Free, no key. TABC_API_BASE lets tests point at a stand-in.
const TABC_BASE = Deno.env.get('TABC_API_BASE') ?? 'https://data.texas.gov/resource/7hf9-qc9f.json';

// Permits that let a store sell bottles to take home.
//   P  package store (liquor, wine, beer)   Q  wine-only package store
//   BQ wine and beer retailer off-premise   BF beer retailer off-premise
export const OFF_PREMISE: Record<string, string> = {
  P: 'Package store',
  Q: 'Wine-only package store',
  BQ: 'Wine and beer retailer (off-premise)',
  BF: 'Beer retailer (off-premise)',
};

export type Permit = {
  license_id: string;
  license_type: string;
  status: string;
  expires: string | null;
  trade_name: string;
  owner: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  record: Record<string, unknown>;
};

const pick = (r: Record<string, unknown>, ...keys: string[]) => {
  for (const k of keys) {
    const v = r[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number') return String(v);
  }
  return '';
};

export function readPermit(r: Record<string, unknown>): Permit {
  const exp = pick(r, 'expiration_date', 'license_expiration_date');
  return {
    license_id: pick(r, 'license_id', 'license_number', 'permit_number'),
    license_type: pick(r, 'license_type', 'license_type_code').toUpperCase(),
    status: pick(r, 'primary_status', 'license_status', 'status'),
    expires: exp ? exp.slice(0, 10) : null,
    trade_name: pick(r, 'trade_name', 'dba_name'),
    owner: pick(r, 'owner', 'owner_name', 'legal_name'),
    address: pick(r, 'address', 'location_address', 'address_1'),
    city: pick(r, 'city', 'location_city'),
    state: (pick(r, 'state', 'location_state') || 'TX').toUpperCase(),
    zip: pick(r, 'zip', 'zip_code', 'location_zip').slice(0, 5),
    record: r,
  };
}

export type PermitCheck =
  | { ok: true; permit: Permit }
  | { ok: false; reason: 'not_found' | 'not_active' | 'expired' | 'wrong_type' | 'not_texas' | 'unavailable'; message: string };

/** Looks the permit up in TABC's public records and says whether it can sell bottles to take home today. */
export async function checkPermit(licenseId: string): Promise<PermitCheck> {
  let rows: Record<string, unknown>[];
  try {
    const url = `${TABC_BASE}?license_id=${encodeURIComponent(licenseId)}&$limit=20`;
    const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    rows = await res.json();
    if (!Array.isArray(rows)) throw new Error('shape');
  } catch {
    return { ok: false, reason: 'unavailable', message: "We couldn't reach TABC's records just now. Try again in a few minutes." };
  }
  const permits = rows.map(readPermit).filter((p) => p.license_id === licenseId);
  if (!permits.length) return { ok: false, reason: 'not_found', message: 'TABC has no permit with that number. Check the number on your permit certificate.' };
  // A permit can have more than one row over time. Use an active off-premise one if there is one.
  const today = new Date().toISOString().slice(0, 10);
  const good = permits.find((p) => OFF_PREMISE[p.license_type] && /^active\b/i.test(p.status) && (!p.expires || p.expires >= today));
  if (good) {
    if (good.state !== 'TX') return { ok: false, reason: 'not_texas', message: "That permit isn't for a Texas address." };
    if (!good.address || !good.city || !/^[0-9]{5}$/.test(good.zip)) {
      return { ok: false, reason: 'unavailable', message: "TABC's record for that permit has no full address. Email info@futuremk.com and we'll add your store by hand." };
    }
    return { ok: true, permit: good };
  }
  const p = permits[0];
  if (!OFF_PREMISE[p.license_type]) {
    return { ok: false, reason: 'wrong_type', message: `That permit (${p.license_type || 'unknown type'}) isn't for selling bottles to take home. Drinkpicks works with package stores and off-premise retailers.` };
  }
  if (p.expires && p.expires < today) return { ok: false, reason: 'expired', message: 'TABC lists that permit as expired.' };
  return { ok: false, reason: 'not_active', message: `TABC lists that permit as "${p.status || 'not active'}".` };
}

// ------------------------------------------------------------------ email
// Free tier of Resend when RESEND_API_KEY and EMAIL_FROM are set. Without them nothing is sent, and the
// alert still shows live in the store portal.
const RESEND_KEY = Deno.env.get('RESEND_API_KEY') ?? '';
const EMAIL_FROM = Deno.env.get('EMAIL_FROM') ?? '';
export const PORTAL_URL = (Deno.env.get('STORE_PORTAL_URL') ?? 'https://drinkpicks.vercel.app/stores/').replace(/\/?$/, '/');

export const emailOn = () => Boolean(RESEND_KEY && EMAIL_FROM);

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export async function sendEmail(to: string, subject: string, lines: string[], cta?: { label: string; path: string }): Promise<boolean> {
  if (!emailOn() || !to) return false;
  const link = cta ? PORTAL_URL + cta.path.replace(/^\//, '') : '';
  const text = [...lines, ...(cta ? ['', `${cta.label}: ${link}`] : []), '', 'Drinkpicks for stores'].join('\n');
  const html = `<div style="font:16px/1.5 -apple-system,Segoe UI,Inter,sans-serif;color:#140D0F;max-width:520px">
${lines.map((l) => `<p style="margin:0 0 12px">${esc(l)}</p>`).join('')}
${cta ? `<p style="margin:20px 0"><a href="${esc(link)}" style="background:#8C2A36;color:#F3EADF;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">${esc(cta.label)}</a></p>` : ''}
<p style="margin:24px 0 0;color:#6b5f5a;font-size:13px">Drinkpicks for stores. You get these because your store signed up. Turn emails off in Settings.</p></div>`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: EMAIL_FROM, to: [to], subject, text, html }),
      signal: AbortSignal.timeout(8000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Emails a set of stores and marks their alerts as emailed. */
export async function emailStores(rows: { email: string; alert_email: boolean; alert_id?: string | null }[], subject: string, lines: string[], cta?: { label: string; path: string }) {
  if (!emailOn()) return 0;
  let n = 0;
  for (const r of rows) {
    if (!r.alert_email) continue;
    if (await sendEmail(r.email, subject, lines, cta)) {
      n++;
      if (r.alert_id) await db.from('store_alerts').update({ emailed_at: new Date().toISOString() }).eq('id', r.alert_id);
    }
  }
  return n;
}

/** Runs work after the response is sent where the runtime allows it. */
export function later(p: Promise<unknown>) {
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(p.catch(() => {}));
  else p.catch(() => {});
}

export const money = (cents: number) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Postgres raises P0001 with a message written for people. Anything else stays generic. */
export function dbError(e: { code?: string; message?: string } | null): string {
  if (e?.code === 'P0001' && e.message) return e.message;
  return 'Something went wrong. Try again.';
}

/** Geocodes a store's TABC address with the free US Census geocoder. */
export async function geocodeStore(address: string, city: string, zip: string): Promise<[number, number] | null> {
  const q = `${address}, ${city}, TX ${zip}`;
  try {
    const res = await fetch(
      `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${encodeURIComponent(q)}&benchmark=Public_AR_Current&format=json`,
      { headers: { 'User-Agent': 'Drinkpicks/1.0 (https://drinkpicks.vercel.app)' }, signal: AbortSignal.timeout(6000) },
    );
    const j = await res.json();
    const m = j?.result?.addressMatches?.[0]?.coordinates;
    if (m) return [m.y, m.x];
  } catch {
    // fall through
  }
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': 'Drinkpicks/1.0 (https://drinkpicks.vercel.app)' },
      signal: AbortSignal.timeout(6000),
    });
    const j = await res.json();
    if (j?.[0]) return [Number(j[0].lat), Number(j[0].lon)];
  } catch {
    // no location: the admin can still approve, and the store is placed when the address resolves
  }
  return null;
}

// The registers a store can say it uses at sign-up, and whether it already takes app orders elsewhere.
export const CHECKOUT_SYSTEMS = new Set(['unknown', 'clover', 'square', 'korona', 'lightspeed', 'bottle_pos', 'mpower', 'liquor_pos', 'nrs', 'pos_nation', 'other', 'none']);
export const ORDER_HUBS = new Set(['unknown', 'none', 'cityhive', 'bottlecapps', 'both']);
