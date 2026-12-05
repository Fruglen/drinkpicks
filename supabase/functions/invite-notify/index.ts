// invite-notify: the host (or a cohost) tells guests about something they did in the app.
// Signed in only. POST { invite_id, kind, rsvp_id?, text? }  (invite_id may be left out when rsvp_id is sent)
//   note       everyone going or maybe: the host's note
//   changed    everyone going or maybe: what changed (time, place)
//   canceled   everyone who answered: the party is canceled
//   restored   everyone who answered: the party is back on
//   approved   one guest (rsvp_id): their request to come was approved
//   answer     one guest (rsvp_id): the host changed their answer
//   removed    one guest (rsvp_id): call this before deleting the guest
// Pushes go straight to Apple (see _shared/invite.ts). Without the APNs key nothing is sent, and that is fine.
import { db, json, preflight, pushMany, pushTo, underLimit, UUID_RE } from '../_shared/invite.ts';

const KINDS = ['note', 'changed', 'canceled', 'restored', 'approved', 'answer', 'removed'] as const;
type Kind = (typeof KINDS)[number];
const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const label = (a: string) => (a === 'going' ? 'Going' : a === 'maybe' ? 'Maybe' : 'Not going');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await underLimit(req, 'notify', 30))) return json({ error: 'Too many tries. Wait a minute.' }, 429);

  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: who } = await db.auth.getUser(jwt);
  const user = who.user;
  if (!user) return json({ error: 'Sign in first.' }, 401);

  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  const kind = KINDS.find((k) => k === b.kind) as Kind | undefined;
  if (!kind) return json({ error: 'Bad request' }, 400);
  let inviteId = typeof b.invite_id === 'string' && UUID_RE.test(b.invite_id) ? b.invite_id : null;
  if (!inviteId && typeof b.rsvp_id === 'string' && UUID_RE.test(b.rsvp_id)) {
    const r = await db.from('invite_rsvps').select('invite_id').eq('id', b.rsvp_id).maybeSingle();
    inviteId = r.data?.invite_id ?? null;
  }
  if (!inviteId) return json({ error: 'Bad request' }, 400);

  const { data: inv } = await db.from('invites').select('id,owner,title,host_name,share_token,status').eq('id', inviteId).maybeSingle();
  if (!inv) return json({ error: 'No such invite' }, 404);
  if (inv.owner !== user.id) {
    const co = await db.from('invite_cohosts').select('id').eq('invite_id', inv.id).eq('user_id', user.id).maybeSingle();
    if (!co.data) return json({ error: 'Only the host can do that.' }, 403);
  }

  const title = inv.title || 'Party';
  const host = (inv.host_name || 'The host').split(/\s+/)[0];
  const data = { url: `/invite/${inv.share_token}` };

  if (kind === 'approved' || kind === 'answer' || kind === 'removed') {
    if (typeof b.rsvp_id !== 'string' || !UUID_RE.test(b.rsvp_id)) return json({ error: 'Pick a guest' }, 400);
    const { data: g } = await db.from('invite_rsvps').select('push_token,answer').eq('id', b.rsvp_id).eq('invite_id', inv.id).maybeSingle();
    if (!g) return json({ ok: true, sent: 0 });
    const body =
      kind === 'approved' ? `You're in. ${host} approved your request.` : kind === 'answer' ? `${host} changed your answer to ${label(g.answer)}.` : `${host} took you off this invite.`;
    await pushTo(g.push_token, title, body, kind === 'removed' ? { url: '/parties' } : data);
    return json({ ok: true, sent: g.push_token ? 1 : 0 });
  }

  const everyone = kind === 'canceled' || kind === 'restored';
  let q = db.from('invite_rsvps').select('push_token').eq('invite_id', inv.id).eq('approval', 'approved').not('push_token', 'is', null);
  q = everyone ? q.neq('answer', 'invited') : q.in('answer', ['going', 'maybe']);
  const { data: guests } = await q.limit(500);
  const text = clean(b.text, 160);
  const body =
    kind === 'note'
      ? `${host}: ${text || 'posted a note.'}`
      : kind === 'changed'
        ? `Party details changed. ${text}`.trim()
        : kind === 'canceled'
          ? `${host} canceled this party.`
          : `${title} is back on.`;
  const tokens = (guests ?? []).map((g) => g.push_token as string);
  await pushMany(tokens, kind === 'canceled' ? `Canceled: ${title}` : title, body, data);
  return json({ ok: true, sent: tokens.length });
});
