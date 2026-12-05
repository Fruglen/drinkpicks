// rsvp-submit: every change a guest makes on an invite. No login.
// POST { token, voter_key, action, edit_token?, ... }
//   answer        { name, answer, plus_ones?, bringing?, suggestion?, note?, push_token? }  -> { edit_token? }
//                 First answer: the server makes an edit token and returns it once. Later: send it to change the answer.
//   vote_drink    { item_id, on }        one vote per device per drink
//   vote_activity { activity_id | null } one activity per device
//   vote_poll     { poll_id, option | null }
//   photo_url     { edit_token }         a one-time upload URL for the shared album (Going only, once it opens)
//   photo_done    { edit_token, path }   records the photo after the upload
// Texas: there is no money in here. Chip in links straight to the host's Venmo, Cash App or Zelle, for extras only.
import {
  albumOpen,
  BUCKET,
  db,
  inviteByToken,
  json,
  KEY_RE,
  newEditToken,
  preflight,
  pushTo,
  rsvpByEditToken,
  sha256,
  shortName,
  underInviteLimit,
  underLimit,
  UUID_RE,
  type InviteRow,
} from '../_shared/invite.ts';

const ANSWERS = ['going', 'maybe', 'cant'] as const;
const BRINGING = ['none', 'bottle', 'mixers', 'ice'] as const;
const MAX_PHOTOS_PER_GUEST = 30;

type Body = Record<string, unknown>;
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await underLimit(req, 'write', 30))) return json({ error: 'Too many tries. Wait a minute and try again.' }, 429);

  let b: Body;
  try {
    b = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  const inv = await inviteByToken(b.token);
  if (!inv) return json({ error: 'This invite link is off or wrong. Ask the host for a new one.' }, 404);
  if (!(await underInviteLimit(inv.id, 'write', 2000))) return json({ error: 'This invite is busy. Try again soon.' }, 429);
  const voter = typeof b.voter_key === 'string' && KEY_RE.test(b.voter_key) ? b.voter_key : null;
  if (!voter) return json({ error: 'Missing device key' }, 400);

  switch (b.action) {
    case 'answer':
      return answer(inv, voter, b);
    case 'vote_drink':
      return voteDrink(inv, voter, b);
    case 'vote_activity':
      return voteActivity(inv, voter, b);
    case 'vote_poll':
      return votePoll(inv, voter, b);
    case 'photo_url':
      return photoUrl(inv, b);
    case 'photo_done':
      return photoDone(inv, b);
    default:
      return json({ error: 'Unknown action' }, 400);
  }
});

async function answer(inv: InviteRow, voter: string, b: Body) {
  const name = text(b.name, 60);
  const ans = ANSWERS.find((a) => a === b.answer);
  if (!name) return json({ error: 'Add your name.' }, 400);
  if (!ans) return json({ error: 'Pick Going, Maybe or Can’t go.' }, 400);
  const row = {
    name,
    answer: ans,
    plus_ones: ans === 'cant' ? 0 : Math.min(inv.plus_ones, Math.max(0, Number(b.plus_ones) || 0)),
    bringing: ans === 'cant' ? 'none' : BRINGING.find((x) => x === b.bringing) ?? 'none',
    suggestion: text(b.suggestion, 80) || null,
    note: text(b.note, 200) || null,
    push_token: typeof b.push_token === 'string' && b.push_token.length <= 200 ? b.push_token : null,
  };

  const mine = await rsvpByEditToken(inv.id, b.edit_token);
  if (mine) {
    const { error } = await db.from('invite_rsvps').update(row).eq('id', mine.id);
    if (error) return json({ error: 'Could not save. Try again.' }, 500);
    if (mine.answer !== ans) await pushTo(inv.host_push_token, inv.title, `${shortName(name)} changed to ${label(ans)}`, { invite: inv.id });
    return json({ ok: true });
  }

  const taken = await db.from('invite_rsvps').select('id').eq('invite_id', inv.id).eq('voter_key', voter).maybeSingle();
  if (taken.data) return json({ error: 'This phone already answered. Open the invite from the same browser to change it.' }, 409);
  const editToken = newEditToken();
  const { error } = await db.from('invite_rsvps').insert({ ...row, invite_id: inv.id, voter_key: voter, edit_token_hash: await sha256(editToken) });
  if (error) return json({ error: 'Could not save. Try again.' }, 500);
  await pushTo(inv.host_push_token, inv.title, `${shortName(name)}: ${label(ans)}`, { invite: inv.id });
  return json({ ok: true, edit_token: editToken });
}

const label = (a: string) => (a === 'going' ? 'Going' : a === 'maybe' ? 'Maybe' : 'Can’t go');

async function voteDrink(inv: InviteRow, voter: string, b: Body) {
  if (!inv.show_drinks || !inv.party_id) return json({ error: 'No drink list on this invite' }, 400);
  if (typeof b.item_id !== 'string' || !UUID_RE.test(b.item_id)) return json({ error: 'Bad drink' }, 400);
  const item = await db.from('shared_party_item').select('id').eq('id', b.item_id).eq('party_id', inv.party_id).maybeSingle();
  if (!item.data) return json({ error: 'That drink is not on this list' }, 404);
  const res = b.on
    ? await db.from('invite_drink_votes').upsert({ invite_id: inv.id, item_id: b.item_id, voter_key: voter }, { onConflict: 'item_id,voter_key', ignoreDuplicates: true })
    : await db.from('invite_drink_votes').delete().eq('item_id', b.item_id).eq('voter_key', voter);
  return res.error ? json({ error: 'Could not save the vote' }, 500) : json({ ok: true });
}

async function voteActivity(inv: InviteRow, voter: string, b: Body) {
  if (b.activity_id === null) {
    await db.from('invite_activity_votes').delete().eq('invite_id', inv.id).eq('voter_key', voter);
    return json({ ok: true });
  }
  if (typeof b.activity_id !== 'string' || !UUID_RE.test(b.activity_id)) return json({ error: 'Bad activity' }, 400);
  const act = await db.from('invite_activities').select('id').eq('id', b.activity_id).eq('invite_id', inv.id).maybeSingle();
  if (!act.data) return json({ error: 'That activity is not on this invite' }, 404);
  const { error } = await db
    .from('invite_activity_votes')
    .upsert({ invite_id: inv.id, activity_id: b.activity_id, voter_key: voter, created_at: new Date().toISOString() }, { onConflict: 'invite_id,voter_key' });
  return error ? json({ error: 'Could not save the vote' }, 500) : json({ ok: true });
}

async function votePoll(inv: InviteRow, voter: string, b: Body) {
  if (typeof b.poll_id !== 'string' || !UUID_RE.test(b.poll_id)) return json({ error: 'Bad poll' }, 400);
  const poll = await db.from('invite_polls').select('id,options').eq('id', b.poll_id).eq('invite_id', inv.id).maybeSingle();
  if (!poll.data) return json({ error: 'That poll is not on this invite' }, 404);
  if (b.option === null) {
    await db.from('invite_poll_votes').delete().eq('poll_id', b.poll_id).eq('voter_key', voter);
    return json({ ok: true });
  }
  const option = Number(b.option);
  if (!Number.isInteger(option) || option < 0 || option >= (poll.data.options as string[]).length) return json({ error: 'Bad choice' }, 400);
  const { error } = await db.from('invite_poll_votes').upsert({ poll_id: b.poll_id, voter_key: voter, option }, { onConflict: 'poll_id,voter_key' });
  return error ? json({ error: 'Could not save the vote' }, 500) : json({ ok: true });
}

async function guestForAlbum(inv: InviteRow, b: Body) {
  const me = await rsvpByEditToken(inv.id, b.edit_token);
  if (!me || me.answer !== 'going') return { err: json({ error: 'Answer Going to add photos.' }, 403) };
  if (!albumOpen(inv)) return { err: json({ error: 'The album opens on the day of the party.' }, 403) };
  return { me };
}

async function photoUrl(inv: InviteRow, b: Body) {
  const { me, err } = await guestForAlbum(inv, b);
  if (err) return err;
  const { count } = await db.from('invite_photos').select('id', { count: 'exact', head: true }).eq('rsvp_id', me!.id);
  if ((count ?? 0) >= MAX_PHOTOS_PER_GUEST) return json({ error: `You can add up to ${MAX_PHOTOS_PER_GUEST} photos.` }, 403);
  const path = `${inv.id}/${crypto.randomUUID()}.jpg`;
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) return json({ error: 'Could not start the upload' }, 500);
  return json({ path, upload_url: data.signedUrl, token: data.token });
}

async function photoDone(inv: InviteRow, b: Body) {
  const { me, err } = await guestForAlbum(inv, b);
  if (err) return err;
  const path = typeof b.path === 'string' ? b.path : '';
  if (!new RegExp(`^${inv.id}/[0-9a-f-]{36}\\.jpg$`).test(path)) return json({ error: 'Bad photo' }, 400);
  const file = path.split('/')[1];
  const listed = await db.storage.from(BUCKET).list(inv.id, { search: file, limit: 1 });
  if (!listed.data?.some((f) => f.name === file)) return json({ error: 'The photo did not upload. Try again.' }, 400);
  const { error } = await db.from('invite_photos').insert({ invite_id: inv.id, path, rsvp_id: me!.id, by_name: shortName(me!.name) });
  return error ? json({ error: 'Could not save the photo' }, 500) : json({ ok: true });
}
