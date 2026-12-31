// Shared helpers for the guest invite functions (invite-public, rsvp-submit).
// Guests have no account. They prove who they are with a random edit token the server gave them,
// which is stored here only as a SHA-256 hash. Every call is rate-limited by IP and by invite.
import { createClient } from 'npm:@supabase/supabase-js@2';

export const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

export const BUCKET = 'invite-photos';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

export const preflight = () => new Response(null, { status: 204, headers: CORS });

export const TOKEN_RE = /^[0-9a-f]{32}$/;
export const KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;
export const EDIT_RE = /^[A-Za-z0-9_-]{40,64}$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function newEditToken(): string {
  const a = new Uint8Array(32);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for') ?? '';
  return (fwd.split(',')[0] || req.headers.get('cf-connecting-ip') || 'unknown').trim().slice(0, 64);
}

/** True while the caller is under the limit. Counts the hit. Fails open only if the database errors. */
export async function underLimit(req: Request, scope: string, perIpPerMinute: number): Promise<boolean> {
  const ipHash = (await sha256(clientIp(req))).slice(0, 24);
  const { data, error } = await db.rpc('invite_rate_ok', { p_bucket: `${scope}:ip:${ipHash}`, p_limit: perIpPerMinute, p_window_seconds: 60 });
  if (error) return true;
  return data === true;
}

export async function underInviteLimit(inviteId: string, scope: string, perHour: number): Promise<boolean> {
  const { data, error } = await db.rpc('invite_rate_ok', { p_bucket: `${scope}:inv:${inviteId}`, p_limit: perHour, p_window_seconds: 3600 });
  if (error) return true;
  return data === true;
}

export type InviteRow = {
  id: string;
  owner: string;
  party_id: string | null;
  link_enabled: boolean;
  link_expires_at: string | null;
  status: 'draft' | 'active' | 'canceled';
  title: string;
  title_style: 'classic' | 'modern' | 'wide';
  host_name: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  time_zone: string;
  place_name: string;
  place_label: string | null;
  address: string | null;
  description: string;
  cover_kind: 'party' | 'bar' | 'classic' | 'upload' | 'color' | 'emoji';
  cover_value: string | null;
  cover_path: string | null;
  cover_alt: string | null;
  hide_cover_preview: boolean;
  show_drinks: boolean;
  registry_on: boolean;
  chip_in: { label: string; amount: number; app: string; handle: string }[];
  chip_in_links: { app: string; handle: string }[];
  album_on: boolean;
  album_access: 'going' | 'chosen';
  playlist_url: string | null;
  playlist_title: string | null;
  playlist_collab: boolean;
  plus_ones: number;
  extra_guests_max: number;
  ask_kids: boolean;
  approve_guests: boolean;
  show_guest_list: boolean;
  show_invited_before_reply: boolean;
  replies_paused: boolean;
  confirm_guest_email: boolean;
  lat: number | null;
  lon: number | null;
  geo_query: string | null;
  host_push_token: string | null;
  local_party_id: string;
};

/** The invite for a token, or null if the token is wrong, the link is off or it is still a draft. Canceled invites still open. */
export async function inviteByToken(token: unknown): Promise<InviteRow | null> {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
  const { data } = await db.from('invites').select('*').eq('share_token', token).maybeSingle();
  if (!data || !data.link_enabled || data.status === 'draft') return null;
  if (linkExpired(data as InviteRow)) return null;
  return data as InviteRow;
}

const DAY = 86_400_000;

/** When the share link stops working: the host's date, or 30 days after the party. Keep in step with private.invite_link_ends. */
export function linkEndsAt(inv: Pick<InviteRow, 'link_expires_at' | 'ends_at' | 'starts_at'>): number {
  if (inv.link_expires_at) return Date.parse(inv.link_expires_at);
  const end = inv.ends_at ? Date.parse(inv.ends_at) : Date.parse(inv.starts_at) + DAY;
  return end + 30 * DAY;
}

export function linkExpired(inv: Pick<InviteRow, 'link_expires_at' | 'ends_at' | 'starts_at'>, now = Date.now()): boolean {
  return now > linkEndsAt(inv);
}

/** Why a guest can't change anything right now, or null when they can. */
export function closedReason(inv: Pick<InviteRow, 'status' | 'replies_paused' | 'host_name'>): string | null {
  if (inv.status === 'canceled') return 'This party was canceled.';
  if (inv.replies_paused) return `${inv.host_name || 'The host'} paused replies for now.`;
  return null;
}

export type RsvpRow = {
  id: string;
  invite_id: string;
  voter_key: string;
  name: string;
  display_name: string | null;
  answer: 'going' | 'maybe' | 'cant' | 'invited';
  approval: 'approved' | 'pending' | 'denied';
  plus_ones: number;
  kids: number;
  bringing: string;
  drinks: string[] | null;
  suggestion: string | null;
  note: string | null;
  email: string | null;
  avatar_path: string | null;
  can_invite_others: boolean;
  added_by_host: boolean;
  host_changed_at: string | null;
  album_request: boolean;
  album_allowed: boolean;
  personal_code: string | null;
};

const RSVP_COLS =
  'id,invite_id,voter_key,name,display_name,answer,approval,plus_ones,kids,bringing,suggestion,note,email,avatar_path,can_invite_others,added_by_host,host_changed_at,album_request,album_allowed,personal_code,drinks';
export const PERSONAL_RE = /^[A-Za-z0-9_-]{20,40}$/;

export async function rsvpByEditToken(inviteId: string, editToken: unknown): Promise<RsvpRow | null> {
  if (typeof editToken !== 'string' || !EDIT_RE.test(editToken)) return null;
  const { data } = await db.from('invite_rsvps').select(RSVP_COLS).eq('invite_id', inviteId).eq('edit_token_hash', await sha256(editToken)).maybeSingle();
  return (data as RsvpRow) ?? null;
}

/** The guest a personal link (?g=…) belongs to. */
export async function rsvpByPersonalCode(inviteId: string, code: unknown): Promise<RsvpRow | null> {
  if (typeof code !== 'string' || !PERSONAL_RE.test(code)) return null;
  const { data } = await db.from('invite_rsvps').select(RSVP_COLS).eq('invite_id', inviteId).eq('personal_code', code).maybeSingle();
  return (data as RsvpRow) ?? null;
}

/** The guest making this call: their edit token first, else their personal link. */
export async function currentGuest(inviteId: string, b: { edit_token?: unknown; personal?: unknown }): Promise<RsvpRow | null> {
  return (await rsvpByEditToken(inviteId, b.edit_token)) ?? (await rsvpByPersonalCode(inviteId, b.personal));
}

/** Can this guest see and add to the shared album? */
export function albumAccess(inv: Pick<InviteRow, 'album_on' | 'album_access'>, me: Pick<RsvpRow, 'answer' | 'approval' | 'album_allowed'> | null): boolean {
  if (!inv.album_on || !me || me.answer !== 'going' || me.approval !== 'approved') return false;
  return inv.album_access === 'going' || me.album_allowed;
}

/** The name other guests see. */
export const shownName = (r: Pick<RsvpRow, 'name' | 'display_name'>) => r.display_name?.trim() || shortName(r.name);

/** The shared album opens two hours before the party starts. */
export function albumOpen(inv: Pick<InviteRow, 'album_on' | 'starts_at'>, now = Date.now()): boolean {
  return inv.album_on && now >= Date.parse(inv.starts_at) - 2 * 3600_000;
}

/** "Chris Taylor" -> "Chris T." for the faces row. Guests' full names stay with the host. */
export function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

// ------------------------------------------------------------------ push
// Free: straight to Apple (APNs) with a token-based .p8 key, no Expo account or paid service.
// Device tokens look like "apns:prod:<hex>" (TestFlight / App Store) or "apns:dev:<hex>" (debug builds).
// Without the APNS_* secrets the push is skipped: hosts and guests still see everything in the app.
const APNS_TOPIC = 'com.futuremk.drinkpicks';
const APNS_RE = /^apns:(prod|dev):([0-9a-f]{64,200})$/;
let apnsJwt: { token: string; at: number } | null = null;

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function apnsAuth(): Promise<string | null> {
  const pem = Deno.env.get('APNS_KEY');
  const kid = Deno.env.get('APNS_KEY_ID');
  const team = Deno.env.get('APNS_TEAM_ID');
  if (!pem || !kid || !team) return null;
  const now = Math.floor(Date.now() / 1000);
  // Apple wants the same token reused for 20 to 60 minutes.
  if (apnsJwt && now - apnsJwt.at < 40 * 60) return apnsJwt.token;
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const enc = new TextEncoder();
  const head = b64url(enc.encode(JSON.stringify({ alg: 'ES256', kid })));
  const claims = b64url(enc.encode(JSON.stringify({ iss: team, iat: now })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${head}.${claims}`));
  apnsJwt = { token: `${head}.${claims}.${b64url(sig)}`, at: now };
  return apnsJwt.token;
}

/** Push to one device. Quietly does nothing without a token or without the APNs key. */
export async function pushTo(token: string | null | undefined, title: string, body: string, data: Record<string, string>) {
  const m = token?.match(APNS_RE);
  if (!m) return;
  try {
    const auth = await apnsAuth();
    if (!auth) return;
    const host = m[1] === 'prod' ? 'api.push.apple.com' : 'api.sandbox.push.apple.com';
    const res = await fetch(`https://${host}/3/device/${m[2]}`, {
      method: 'POST',
      headers: { authorization: `bearer ${auth}`, 'apns-topic': APNS_TOPIC, 'apns-push-type': 'alert', 'apns-priority': '10' },
      // "body" is where the app's notification library reads custom data.
      body: JSON.stringify({ aps: { alert: { title: title.slice(0, 80), body: body.slice(0, 180) }, sound: 'default' }, body: data, ...data }),
    });
    // A dead token (app deleted) is cleared so we stop trying it.
    if (res.status === 410 || res.status === 400) {
      const why = (await res.json().catch(() => ({}))) as { reason?: string };
      if (res.status === 410 || why.reason === 'BadDeviceToken') await forgetToken(token!);
    }
  } catch {
    // A missed push is fine: the host and guests see everything in the app.
  }
}

export async function pushMany(tokens: (string | null | undefined)[], title: string, body: string, data: Record<string, string>) {
  await Promise.all([...new Set(tokens.filter(Boolean))].slice(0, 500).map((t) => pushTo(t, title, body, data)));
}

async function forgetToken(token: string) {
  await Promise.all([
    db.from('invites').update({ host_push_token: null }).eq('host_push_token', token),
    db.from('invite_rsvps').update({ push_token: null }).eq('push_token', token),
    db.from('push_device').delete().eq('token', token),
  ]);
}

export const isPushToken = (t: unknown): t is string => typeof t === 'string' && APNS_RE.test(t);

/** Where a tap on a host's notification opens: Who's coming for that party. */
export const hostUrl = (inv: { local_party_id?: string | null }) =>
  inv.local_party_id ? `/party/${inv.local_party_id}/invite/guests` : '/parties';

/**
 * With Confirm guest email on, a guest on the shared link must show a Supabase session from the email code.
 * Returns the confirmed email, or null. Guests on a personal link, or who already answered, don't need it.
 */
export async function confirmedEmail(jwt: unknown): Promise<string | null> {
  if (typeof jwt !== 'string' || jwt.length < 20 || jwt.length > 4000) return null;
  const { data } = await db.auth.getUser(jwt);
  return data.user?.email_confirmed_at && data.user.email ? data.user.email.toLowerCase() : null;
}

/**
 * What is still open on an invite's drink list: bottles nobody is bringing yet.
 * `listed` is false when the invite has no drink list (then there is nothing to cover).
 */
export async function openBottles(inviteId: string): Promise<{ listed: boolean; open: { name: string; left: number }[] }> {
  const items = await db.from('registry_items').select('id,name,qty_needed,qty_host_has').eq('invite_id', inviteId).eq('status', 'listed').limit(200);
  const rows = (items.data ?? []) as { id: string; name: string; qty_needed: number; qty_host_has: number }[];
  const needing = rows.filter((r) => r.qty_needed - r.qty_host_has > 0);
  if (!needing.length) return { listed: rows.length > 0, open: [] };
  const claims = await db.from('registry_claims').select('item_id').eq('invite_id', inviteId).limit(2000);
  const got = new Map<string, number>();
  for (const c of (claims.data ?? []) as { item_id: string }[]) got.set(c.item_id, (got.get(c.item_id) ?? 0) + 1);
  const open = needing
    .map((r) => ({ name: r.name, left: r.qty_needed - r.qty_host_has - (got.get(r.id) ?? 0) }))
    .filter((r) => r.left > 0);
  return { listed: true, open };
}

/** "Hennessy VS, Tito's and 2 more" */
export function listNames(names: string[], max = 2): string {
  if (names.length <= max) return names.length === 2 ? `${names[0]} and ${names[1]}` : names.join(', ');
  return `${names.slice(0, max).join(', ')} and ${names.length - max} more`;
}
