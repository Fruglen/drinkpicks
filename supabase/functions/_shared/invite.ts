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
  title: string;
  host_name: string;
  starts_at: string;
  ends_at: string | null;
  place_name: string;
  address: string | null;
  description: string;
  cover_kind: 'party' | 'bar' | 'classic' | 'upload';
  cover_path: string | null;
  show_drinks: boolean;
  chip_in: { label: string; amount: number; app: string; handle: string }[];
  album_on: boolean;
  playlist_url: string | null;
  playlist_title: string | null;
  plus_ones: number;
  host_push_token: string | null;
};

/** The invite for a token, or null if the token is wrong or the host turned the link off. */
export async function inviteByToken(token: unknown): Promise<InviteRow | null> {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
  const { data } = await db.from('invites').select('*').eq('share_token', token).maybeSingle();
  if (!data || !data.link_enabled) return null;
  return data as InviteRow;
}

export type RsvpRow = {
  id: string;
  invite_id: string;
  voter_key: string;
  name: string;
  answer: 'going' | 'maybe' | 'cant';
  plus_ones: number;
  bringing: string;
  suggestion: string | null;
  note: string | null;
};

export async function rsvpByEditToken(inviteId: string, editToken: unknown): Promise<RsvpRow | null> {
  if (typeof editToken !== 'string' || !EDIT_RE.test(editToken)) return null;
  const { data } = await db
    .from('invite_rsvps')
    .select('id,invite_id,voter_key,name,answer,plus_ones,bringing,suggestion,note')
    .eq('invite_id', inviteId)
    .eq('edit_token_hash', await sha256(editToken))
    .maybeSingle();
  return (data as RsvpRow) ?? null;
}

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

/** Sends a push through Expo. Quietly does nothing without a token. */
export async function pushTo(token: string | null | undefined, title: string, body: string, data: Record<string, string>) {
  if (!token || !/^ExponentPushToken\[[A-Za-z0-9_-]+\]$/.test(token)) return;
  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ to: token, title, body, data, sound: 'default' }),
    });
  } catch {
    // A missed push is fine: the host sees the answer in the app.
  }
}
