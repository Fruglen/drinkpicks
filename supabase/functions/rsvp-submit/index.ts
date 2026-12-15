// rsvp-submit: every change a guest makes on an invite. No login.
// POST { token, voter_key, action, edit_token?, ... }
//   answer        { name, answer, plus_ones?, kids?, bringing?, drinks?, suggestion?, note?, email?, push_token? }  -> { edit_token? }
//                 First answer: the server makes an edit token and returns it once. Later: send it (or the
//                 personal link code as personal) to change the answer. With Approve guests on, a new answer waits.
//   report        { reason, note? }       report this invite to the Drinkpicks team
//   push          { push_token }         this phone's Apple push token, so the guest hears about notes and changes
//   leave         {}                     takes the guest off the invite, with their claims and votes
//   profile       { display_name?, avatar: 'start' | 'done' | 'remove', path? }  the name and photo other guests see
//   album_request {}                     asks the host for album access (album set to chosen guests)
//   vote_activity { activity_id | null } one activity per device
//   vote_poll     { poll_id, option, on } multiple choice adds or removes; single choice replaces
//   photo_url     { edit_token }         a one-time upload URL for the shared album (Going only, once it opens)
//   photo_done    { edit_token, path }   records the photo after the upload
// Texas: there is no money in here. Chip in links straight to the host's Venmo, Cash App or Zelle, for extras only.
import {
  albumAccess,
  albumOpen,
  BUCKET,
  closedReason,
  confirmedEmail,
  currentGuest,
  db,
  inviteByToken,
  json,
  KEY_RE,
  newEditToken,
  preflight,
  pushTo,
  hostUrl,
  isPushToken,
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
  if (!inv) return json({ error: 'This invite link is off, expired or wrong. Ask the host for a new one.' }, 404);
  if (!(await underInviteLimit(inv.id, 'write', 2000))) return json({ error: 'This invite is busy. Try again soon.' }, 429);
  const voter = typeof b.voter_key === 'string' && KEY_RE.test(b.voter_key) ? b.voter_key : null;
  if (!voter) return json({ error: 'Missing device key' }, 400);

  switch (b.action) {
    case 'answer':
      return answer(inv, voter, b);
    case 'push':
      return savePush(inv, b);
    case 'leave':
      return leave(inv, b);
    case 'profile':
      return profile(inv, b);
    case 'album_request':
      return albumRequest(inv, b);
    case 'vote_activity':
      return voteActivity(inv, voter, b);
    case 'vote_poll':
      return votePoll(inv, voter, b);
    case 'photo_url':
      return photoUrl(inv, b);
    case 'photo_done':
      return photoDone(inv, b);
    case 'report':
      return reportInvite(req, inv, voter, b);
    default:
      return json({ error: 'Unknown action' }, 400);
  }
});

async function answer(inv: InviteRow, voter: string, b: Body) {
  const closed = closedReason(inv);
  if (closed) return json({ error: closed }, 403);
  const name = text(b.name, 60);
  const ans = ANSWERS.find((a) => a === b.answer);
  if (!name) return json({ error: 'Add your name.' }, 400);
  if (!ans) return json({ error: 'Pick Going, Maybe or Not going.' }, 400);
  const email = text(b.email, 200).toLowerCase();
  const out = ans === 'cant';
  const row = {
    name,
    answer: ans,
    plus_ones: out ? 0 : Math.min(inv.extra_guests_max, Math.max(0, Math.floor(Number(b.plus_ones) || 0))),
    kids: out || !inv.ask_kids ? 0 : Math.min(20, Math.max(0, Math.floor(Number(b.kids) || 0))),
    bringing: out ? 'none' : BRINGING.find((x) => x === b.bringing) ?? 'none',
    // What they like to drink. Only kept when sent, so an older app doesn't wipe it.
    ...(Array.isArray(b.drinks) ? { drinks: out ? [] : drinkPicks(b.drinks) } : {}),
    suggestion: text(b.suggestion, 80) || null,
    note: text(b.note, 200) || null,
    email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null,
    // Only set when sent, so answering from the web page doesn't wipe the app's token.
    ...(isPushToken(b.push_token) ? { push_token: b.push_token } : {}),
  };
  const said = `${shortName(name)}: ${label(ans)}${row.plus_ones ? ` +${row.plus_ones}` : ''}`;

  const mine = await currentGuest(inv.id, b);
  if (mine) {
    if (mine.approval === 'denied') return json({ error: 'The host can’t take more guests on this invite.' }, 403);
    const { error } = await db.from('invite_rsvps').update({ ...row, host_changed_at: null }).eq('id', mine.id);
    if (error) return json({ error: 'Could not save. Try again.' }, 500);
    if (mine.answer !== ans || mine.plus_ones !== row.plus_ones) await pushTo(inv.host_push_token, inv.title, said, { url: hostUrl(inv) });
    // A guest who said Not going gives their bottles back, so someone else can claim them.
    if (out) await db.from('registry_claims').delete().eq('invite_id', inv.id).eq('voter_key', mine.voter_key);
    return json({ ok: true });
  }

  // Confirm guest email: a new answer on the shared link needs the confirmed email.
  const confirmed = await confirmedEmail(b.email_jwt);
  if (inv.confirm_guest_email && !confirmed) return json({ error: 'Confirm your email first.', need_email: true }, 403);
  const taken = await db.from('invite_rsvps').select('id').eq('invite_id', inv.id).eq('voter_key', voter).maybeSingle();
  if (taken.data) return json({ error: 'This phone already answered. Open the invite from the same browser to change it.' }, 409);
  const editToken = newEditToken();
  const approval = inv.approve_guests ? 'pending' : 'approved';
  const { error } = await db.from('invite_rsvps').insert({ ...row, ...(confirmed ? { email: confirmed, email_confirmed: true } : {}), approval, invite_id: inv.id, voter_key: voter, edit_token_hash: await sha256(editToken) });
  if (error) return json({ error: 'Could not save. Try again.' }, 500);
  await pushTo(inv.host_push_token, inv.title, approval === 'pending' ? `${shortName(name)} asks to come` : said, { url: hostUrl(inv) });
  return json({ ok: true, edit_token: editToken, approval });
}

const REASONS = ['spam', 'abuse', 'hate', 'sexual', 'underage', 'unsafe_drinking', 'other'];

/** A guest reports this invite (spam, abuse...). Reviewed by the Drinkpicks team. 3 an hour per device. */
async function reportInvite(req: Request, inv: InviteRow, voter: string, b: Body) {
  const reason = REASONS.find((r) => r === b.reason);
  if (!reason) return json({ error: 'Pick a reason.' }, 400);
  const { data: ok } = await db.rpc('invite_rate_ok', { p_bucket: `report:${voter}`, p_limit: 3, p_window_seconds: 3600 });
  if (ok === false) return json({ error: 'Thanks, we already have your report.' }, 429);
  const { error } = await db.from('content_report').insert({ reporter_key: voter, target_kind: 'invite', target_id: inv.id, reason, note: text(b.note, 500) || null });
  if (error) return json({ error: 'Could not send the report. Try again.' }, 500);
  return json({ ok: true });
}

const DRINKS = ['beer', 'wine', 'bubbly', 'cocktails', 'whiskey', 'tequila', 'vodka', 'rum', 'gin', 'seltzer', 'na'];

/** Known drink kinds only, each once. */
function drinkPicks(list: unknown[]): string[] {
  return DRINKS.filter((d) => list.includes(d));
}

async function savePush(inv: InviteRow, b: Body) {
  const me = await currentGuest(inv.id, b);
  if (!me) return json({ error: 'Answer the invite first.' }, 403);
  if (!isPushToken(b.push_token)) return json({ error: 'Bad push token' }, 400);
  await db.from('invite_rsvps').update({ push_token: b.push_token }).eq('id', me.id);
  return json({ ok: true });
}

async function leave(inv: InviteRow, b: Body) {
  const me = await currentGuest(inv.id, b);
  if (!me) return json({ error: 'You are not on this invite.' }, 404);
  await Promise.all([
    db.from('registry_claims').delete().eq('invite_id', inv.id).eq('voter_key', me.voter_key),
    db.from('registry_votes').delete().eq('invite_id', inv.id).eq('voter_key', me.voter_key),
    db.from('invite_activity_votes').delete().eq('invite_id', inv.id).eq('voter_key', me.voter_key),
  ]);
  if (me.avatar_path) await db.storage.from(BUCKET).remove([me.avatar_path]);
  const { error } = await db.from('invite_rsvps').delete().eq('id', me.id);
  if (error) return json({ error: 'Could not leave. Try again.' }, 500);
  await pushTo(inv.host_push_token, inv.title, `${shortName(me.name)} left the invite`, { url: hostUrl(inv) });
  return json({ ok: true });
}

async function profile(inv: InviteRow, b: Body) {
  const me = await currentGuest(inv.id, b);
  if (!me || me.answer === 'invited') return json({ error: 'Answer the invite first.' }, 403);
  if (typeof b.display_name === 'string') {
    await db.from('invite_rsvps').update({ display_name: text(b.display_name, 60) || null }).eq('id', me.id);
  }
  if (b.avatar === 'start') {
    const path = `${inv.id}/avatar-${crypto.randomUUID()}.jpg`;
    const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error || !data) return json({ error: 'Could not start the upload' }, 500);
    return json({ path, upload_url: data.signedUrl, token: data.token });
  }
  if (b.avatar === 'done') {
    const path = typeof b.path === 'string' ? b.path : '';
    if (!new RegExp(`^${inv.id}/avatar-[0-9a-f-]{36}\\.jpg$`).test(path)) return json({ error: 'Bad photo' }, 400);
    const file = path.split('/')[1];
    const listed = await db.storage.from(BUCKET).list(inv.id, { search: file, limit: 1 });
    if (!listed.data?.some((f) => f.name === file)) return json({ error: 'The photo did not upload. Try again.' }, 400);
    if (me.avatar_path) await db.storage.from(BUCKET).remove([me.avatar_path]);
    await db.from('invite_rsvps').update({ avatar_path: path }).eq('id', me.id);
  }
  if (b.avatar === 'remove' && me.avatar_path) {
    await db.storage.from(BUCKET).remove([me.avatar_path]);
    await db.from('invite_rsvps').update({ avatar_path: null }).eq('id', me.id);
  }
  return json({ ok: true });
}

async function albumRequest(inv: InviteRow, b: Body) {
  const me = await currentGuest(inv.id, b);
  if (!me || me.answer !== 'going') return json({ error: 'Answer Going to ask for the album.' }, 403);
  await db.from('invite_rsvps').update({ album_request: true }).eq('id', me.id);
  await pushTo(inv.host_push_token, inv.title, `${shortName(me.name)} asks to join the album`, { url: hostUrl(inv) });
  return json({ ok: true });
}

const label = (a: string) => (a === 'going' ? 'Going' : a === 'maybe' ? 'Maybe' : 'Not going');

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
  const poll = await db.from('invite_polls').select('id,options,allow_multiple,closes_at').eq('id', b.poll_id).eq('invite_id', inv.id).maybeSingle();
  if (!poll.data) return json({ error: 'That poll is not on this invite' }, 404);
  if (poll.data.closes_at && Date.parse(poll.data.closes_at) <= Date.now()) return json({ error: 'This poll is closed.' }, 403);
  if (b.option === null) {
    await db.from('invite_poll_votes').delete().eq('poll_id', b.poll_id).eq('voter_key', voter);
    return json({ ok: true });
  }
  const option = Number(b.option);
  if (!Number.isInteger(option) || option < 0 || option >= (poll.data.options as string[]).length) return json({ error: 'Bad choice' }, 400);
  if (b.on === false) {
    await db.from('invite_poll_votes').delete().eq('poll_id', b.poll_id).eq('voter_key', voter).eq('option', option);
    return json({ ok: true });
  }
  if (!poll.data.allow_multiple) await db.from('invite_poll_votes').delete().eq('poll_id', b.poll_id).eq('voter_key', voter);
  const { error } = await db.from('invite_poll_votes').upsert({ poll_id: b.poll_id, voter_key: voter, option }, { onConflict: 'poll_id,voter_key,option', ignoreDuplicates: true });
  return error ? json({ error: 'Could not save the vote' }, 500) : json({ ok: true });
}

async function guestForAlbum(inv: InviteRow, b: Body) {
  const me = await currentGuest(inv.id, b);
  if (!me || !albumAccess(inv, me)) return { err: json({ error: 'Answer Going to add photos.' }, 403) };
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
