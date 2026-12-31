// public-party-notify: tells a public party's host that someone asks to come or brings a drink,
// and tells a guest that the host accepted them. Signed in only.
//   POST { party_id }     sent by the guest after asking to come or offering a drink
//   POST { request_id }   sent by the host after accepting someone
// The database decides what is new and marks it as told, so nothing is sent twice and the caller
// cannot choose the words. Without the APNs key nothing is sent, and that is fine.
import { db, json, listNames, preflight, pushMany, shortName, underLimit, UUID_RE } from '../_shared/invite.ts';

type HostAlert = { title: string; name: string; asked: boolean; drinks: { drink: string; qty: number }[]; local_id: string; tokens: string[] };
type GuestAlert = { title: string; host: string; party_id: string; tokens: string[] };

const LOCAL_ID = /^[A-Za-z0-9_-]{1,64}$/;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await underLimit(req, 'pp-notify', 30))) return json({ error: 'Too many tries. Wait a minute.' }, 429);

  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: who } = await db.auth.getUser(jwt);
  if (!who.user) return json({ error: 'Sign in first.' }, 401);
  const me = who.user.id;

  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }

  if (typeof b?.party_id === 'string' && UUID_RE.test(b.party_id)) {
    // Asking, taking it back and asking again must not ring the host's phone all day.
    const { data: ok, error: limited } = await db.rpc('invite_rate_ok', { p_bucket: `pp-notify:${me}:${b.party_id}`, p_limit: 6, p_window_seconds: 86400 });
    if (!limited && ok !== true) return json({ ok: true });
    const { data, error } = await db.rpc('take_host_alert', { p_guest: me, p_list: b.party_id });
    if (error) return json({ error: 'Try again later.' }, 500);
    const a = data as HostAlert | null;
    if (a) {
      const name = shortName(a.name);
      const drinks = listNames(a.drinks.map((d) => (d.qty > 1 ? `${d.qty} ${d.drink}` : d.drink)));
      const text = a.asked ? (drinks ? `${name} asks to come and will bring ${drinks}` : `${name} asks to come`) : `${name} will bring ${drinks}`;
      await pushMany(a.tokens, a.title, text, { url: LOCAL_ID.test(a.local_id) ? `/party/${a.local_id}/share` : '/parties' });
    }
    return json({ ok: true });
  }

  if (typeof b?.request_id === 'string' && UUID_RE.test(b.request_id)) {
    const { data, error } = await db.rpc('take_guest_alert', { p_host: me, p_request: b.request_id });
    if (error) return json({ error: 'Try again later.' }, 500);
    const a = data as GuestAlert | null;
    if (a) await pushMany(a.tokens, a.title, `You're in. ${a.host || 'The host'} accepted you. Tap for the date and place.`, { url: `/public-party/${a.party_id}` });
    return json({ ok: true });
  }
  return json({ error: 'Bad request' }, 400);
});
