// invite-public: what a guest sees when they open an invite link. No login.
// POST { token, voter_key?, edit_token? }
// The address is only included for a guest whose edit token shows they answered Going or Maybe.
// Guests' names are shortened ("Chris T."). Photos and an uploaded cover come as short-lived signed URLs.
import { albumOpen, BUCKET, db, initials, inviteByToken, json, KEY_RE, preflight, rsvpByEditToken, shortName, underLimit } from '../_shared/invite.ts';

const SIGNED_SECONDS = 3600;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await underLimit(req, 'read', 120))) return json({ error: 'Too many tries. Wait a minute and try again.' }, 429);

  let body: { token?: unknown; voter_key?: unknown; edit_token?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  const inv = await inviteByToken(body.token);
  if (!inv) return json({ error: 'This invite link is off or wrong. Ask the host for a new one.' }, 404);
  const voter = typeof body.voter_key === 'string' && KEY_RE.test(body.voter_key) ? body.voter_key : null;
  const me = await rsvpByEditToken(inv.id, body.edit_token);

  const [rsvps, items, drinkVotes, acts, actVotes, polls, links, messages] = await Promise.all([
    db.from('invite_rsvps').select('name,answer,plus_ones,created_at').eq('invite_id', inv.id).order('created_at'),
    inv.show_drinks && inv.party_id
      ? db.from('shared_party_item').select('id,name,category,qty,unit,covered,position').eq('party_id', inv.party_id).order('position')
      : Promise.resolve({ data: [] as { id: string; name: string; category: string; qty: number; unit: string | null; covered: boolean }[] }),
    db.from('invite_drink_votes').select('item_id,voter_key').eq('invite_id', inv.id),
    db.from('invite_activities').select('id,label').eq('invite_id', inv.id).order('position'),
    db.from('invite_activity_votes').select('activity_id,voter_key').eq('invite_id', inv.id),
    db.from('invite_polls').select('id,question,options').eq('invite_id', inv.id).order('position'),
    db.from('invite_links').select('label,url').eq('invite_id', inv.id).order('position'),
    db.from('invite_messages').select('body,created_at').eq('invite_id', inv.id).order('created_at', { ascending: false }).limit(5),
  ]);

  const answers = rsvps.data ?? [];
  const going = answers.filter((r) => r.answer === 'going');
  const count = (rows: { answer: string; plus_ones: number }[]) => rows.reduce((n, r) => n + 1 + (r.plus_ones || 0), 0);

  const votes = drinkVotes.data ?? [];
  const drinks = (items.data ?? []).map((it) => ({
    id: it.id,
    name: it.name,
    category: it.category,
    qty: it.qty,
    unit: it.unit,
    covered: it.covered,
    votes: votes.filter((v) => v.item_id === it.id).length,
    voted: !!voter && votes.some((v) => v.item_id === it.id && v.voter_key === voter),
  }));

  const av = actVotes.data ?? [];
  const activities = (acts.data ?? []).map((a) => ({
    id: a.id,
    label: a.label,
    votes: av.filter((v) => v.activity_id === a.id).length,
    mine: !!voter && av.some((v) => v.activity_id === a.id && v.voter_key === voter),
  }));

  const pollIds = (polls.data ?? []).map((p) => p.id);
  const pv = pollIds.length ? (await db.from('invite_poll_votes').select('poll_id,voter_key,option').in('poll_id', pollIds)).data ?? [] : [];
  const pollsOut = (polls.data ?? []).map((p) => ({
    id: p.id,
    question: p.question,
    options: p.options as string[],
    counts: (p.options as string[]).map((_, i) => pv.filter((v) => v.poll_id === p.id && v.option === i).length),
    mine: voter ? pv.find((v) => v.poll_id === p.id && v.voter_key === voter)?.option ?? null : null,
  }));

  let cover: string | null = null;
  if (inv.cover_kind === 'upload' && inv.cover_path) {
    const s = await db.storage.from(BUCKET).createSignedUrl(inv.cover_path, SIGNED_SECONDS);
    cover = s.data?.signedUrl ?? null;
  }

  // The shared album: only guests who said Going see and add photos, and only once it opens.
  const open = albumOpen(inv);
  let photos: { url: string; by: string }[] = [];
  if (open && me?.answer === 'going') {
    const rows = (await db.from('invite_photos').select('path,by_name').eq('invite_id', inv.id).eq('hidden', false).order('created_at', { ascending: false }).limit(60)).data ?? [];
    if (rows.length) {
      const signed = await db.storage.from(BUCKET).createSignedUrls(rows.map((r) => r.path), SIGNED_SECONDS);
      photos = (signed.data ?? []).flatMap((s, i) => (s.signedUrl ? [{ url: s.signedUrl, by: rows[i].by_name }] : []));
    }
  }

  const answered = me && (me.answer === 'going' || me.answer === 'maybe');
  return json({
    invite: {
      title: inv.title,
      host_name: inv.host_name,
      starts_at: inv.starts_at,
      ends_at: inv.ends_at,
      place_name: inv.place_name,
      address: answered ? inv.address : null,
      has_address: !!inv.address,
      description: inv.description,
      cover_kind: inv.cover_kind,
      cover_url: cover,
      plus_ones: inv.plus_ones,
      playlist: inv.playlist_url ? { url: inv.playlist_url, title: inv.playlist_title || 'Party playlist' } : null,
      album: inv.album_on ? { open, can_add: open && me?.answer === 'going', photos } : null,
      chip_in: inv.chip_in ?? [],
    },
    counts: { going: count(going), maybe: count(answers.filter((r) => r.answer === 'maybe')) },
    faces: going.slice(0, 12).map((r) => ({ name: shortName(r.name), ini: initials(r.name) })),
    drinks,
    activities,
    polls: pollsOut,
    links: links.data ?? [],
    messages: messages.data ?? [],
    me: me ? { name: me.name, answer: me.answer, plus_ones: me.plus_ones, bringing: me.bringing, suggestion: me.suggestion } : null,
  });
});
