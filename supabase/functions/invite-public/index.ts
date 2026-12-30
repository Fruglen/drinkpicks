// invite-public: what a guest sees when they open an invite link. No login.
// POST { token, voter_key?, edit_token?, personal? }
// The address and map are only included for a guest who answered Going or Maybe and was approved.
// Guests' names are shortened ("Chris T.") unless they chose a name to show. Photos, avatars and an
// uploaded cover come as short-lived signed URLs.
import { albumAccess, albumOpen, BUCKET, confirmedEmail, currentGuest, db, initials, inviteByToken, json, KEY_RE, preflight, shownName, underLimit } from '../_shared/invite.ts';
import { ensureGeo, forecastFor } from '../_shared/place.ts';
import { loadRegistry } from '../_shared/registry.ts';

const SIGNED_SECONDS = 3600;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await underLimit(req, 'read', 120))) return json({ error: 'Too many tries. Wait a minute and try again.' }, 429);

  let body: { token?: unknown; voter_key?: unknown; edit_token?: unknown; personal?: unknown; email_jwt?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  const inv = await inviteByToken(body.token);
  if (!inv) return json({ error: 'This invite link is off, expired or wrong. Ask the host for a new one.' }, 404);
  const me = await currentGuest(inv.id, body);
  // Confirm guest email: the shared link shows only the title until the guest confirms with a code.
  if (inv.confirm_guest_email && !me && !(await confirmedEmail(body.email_jwt))) {
    return json({ need_email: true, invite: { title: inv.title, host_name: inv.host_name, status: inv.status } });
  }
  const voter = me?.voter_key ?? (typeof body.voter_key === 'string' && KEY_RE.test(body.voter_key) ? body.voter_key : null);
  const replied = !!me && me.answer !== 'invited';
  const approved = !!me && me.approval === 'approved';
  const inside = replied && approved && (me!.answer === 'going' || me!.answer === 'maybe');

  const [rsvps, acts, actVotes, polls, links, notes, registry] = await Promise.all([
    db.from('invite_rsvps').select('id,name,display_name,answer,approval,plus_ones,kids,note,avatar_path,created_at').eq('invite_id', inv.id).order('created_at'),
    db.from('invite_activities').select('id,label').eq('invite_id', inv.id).order('position'),
    db.from('invite_activity_votes').select('activity_id,voter_key').eq('invite_id', inv.id),
    db.from('invite_polls').select('id,question,options,allow_multiple,closes_at,results').eq('invite_id', inv.id).order('position'),
    db.from('invite_links').select('label,url').eq('invite_id', inv.id).order('position'),
    db.from('invite_notes').select('body,kind,author_name,created_at').eq('invite_id', inv.id).order('created_at', { ascending: false }).limit(10),
    inv.registry_on ? loadRegistry(inv.id, voter, inv.show_guest_list) : Promise.resolve(null),
  ]);

  const answers = (rsvps.data ?? []).filter((r) => r.approval === 'approved');
  const count = (a: string) => answers.filter((r) => r.answer === a).reduce((n, r) => n + 1 + (r.plus_ones || 0), 0);

  // The guest list: off when the host hides it, and before replying only if the host allows it.
  const showList = inv.show_guest_list && (replied || inv.show_invited_before_reply);
  let guests: { name: string; ini: string; answer: string; note: string | null; plus: number; avatar: string | null }[] = [];
  if (showList) {
    const shown = answers.filter((r) => r.answer !== 'invited' || inv.show_invited_before_reply).slice(0, 80);
    const paths = shown.map((r) => r.avatar_path).filter((p): p is string => !!p);
    const signed = paths.length ? (await db.storage.from(BUCKET).createSignedUrls(paths, SIGNED_SECONDS)).data ?? [] : [];
    const urlFor = (p: string | null) => (p ? signed[paths.indexOf(p)]?.signedUrl ?? null : null);
    guests = shown.map((r) => ({ name: shownName(r), ini: initials(r.display_name || r.name), answer: r.answer, note: r.note, plus: r.plus_ones, avatar: urlFor(r.avatar_path) }));
  }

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
    multiple: p.allow_multiple,
    closes_at: p.closes_at,
    closed: !!p.closes_at && Date.parse(p.closes_at) <= Date.now(),
    // Counts stay with the host when the host chose "Only I see results".
    counts: p.results === 'host' ? null : (p.options as string[]).map((_, i) => pv.filter((v) => v.poll_id === p.id && v.option === i).length),
    mine: voter ? pv.filter((v) => v.poll_id === p.id && v.voter_key === voter).map((v) => v.option) : [],
  }));

  // The cover: hidden on the general link when the host asks for that.
  const coverHidden = inv.hide_cover_preview && !me;
  let cover: string | null = null;
  if (!coverHidden && inv.cover_kind === 'upload' && inv.cover_path) {
    const s = await db.storage.from(BUCKET).createSignedUrl(inv.cover_path, SIGNED_SECONDS);
    cover = s.data?.signedUrl ?? null;
  }

  // The shared album: guests who said Going (or the ones the host chose), once it opens.
  const open = albumOpen(inv);
  const canSee = albumAccess(inv, me);
  let photos: { url: string; by: string }[] = [];
  if (open && canSee) {
    const rows = (await db.from('invite_photos').select('path,by_name').eq('invite_id', inv.id).eq('hidden', false).order('created_at', { ascending: false }).limit(60)).data ?? [];
    if (rows.length) {
      const signed = await db.storage.from(BUCKET).createSignedUrls(rows.map((r) => r.path), SIGNED_SECONDS);
      photos = (signed.data ?? []).flatMap((s, i) => (s.signedUrl ? [{ url: s.signedUrl, by: rows[i].by_name }] : []));
    }
  }

  // Map and forecast. The exact spot only for guests who are in; the forecast for everyone.
  const geo = inv.status === 'active' ? await ensureGeo(inv) : null;
  const forecast = geo ? await forecastFor(geo.lat, geo.lon, inv.starts_at) : null;

  // The store the host picked, for guests who are in: where to buy the bottles they claimed, and its prices.
  const store = inside && inv.registry_on && inv.status === 'active' ? ((await db.rpc('invite_picked_store', { p_invite: inv.id })).data ?? null) : null;

  let myAvatar: string | null = null;
  if (me?.avatar_path) myAvatar = (await db.storage.from(BUCKET).createSignedUrl(me.avatar_path, SIGNED_SECONDS)).data?.signedUrl ?? null;

  return json({
    invite: {
      status: inv.status,
      replies_paused: inv.replies_paused,
      title: inv.title,
      title_style: inv.title_style,
      host_name: inv.host_name,
      starts_at: inv.starts_at,
      ends_at: inv.ends_at,
      all_day: inv.all_day,
      time_zone: inv.time_zone,
      place_name: inv.place_name,
      place_label: inv.place_label,
      address: inside ? inv.address : null,
      has_address: !!inv.address,
      map: inside && geo ? geo : null,
      forecast,
      description: inv.description,
      cover_kind: coverHidden ? 'classic' : inv.cover_kind,
      cover_value: coverHidden ? null : inv.cover_value,
      cover_url: cover,
      cover_alt: inv.cover_alt,
      extra_guests_max: inv.extra_guests_max,
      ask_kids: inv.ask_kids,
      approve_guests: inv.approve_guests,
      playlist: inv.playlist_url ? { url: inv.playlist_url, title: inv.playlist_title || 'Party playlist', collab: inv.playlist_collab && replied } : null,
      album: inv.album_on ? { open, can_add: open && canSee, can_ask: !canSee && replied && inv.album_access === 'chosen', asked: !!me?.album_request, photos } : null,
      chip_in: inv.chip_in ?? [],
      chip_in_links: inv.chip_in_links ?? [],
    },
    counts: { going: count('going'), maybe: count('maybe'), cant: count('cant') },
    guests,
    registry,
    store,
    activities,
    polls: pollsOut,
    links: links.data ?? [],
    notes: notes.data ?? [],
    me: me
      ? {
          name: me.name,
          display_name: me.display_name,
          avatar: myAvatar,
          answer: me.answer,
          approval: me.approval,
          plus_ones: me.plus_ones,
          kids: me.kids,
          bringing: me.bringing,
          drinks: me.drinks ?? [],
          suggestion: me.suggestion,
          note: me.note,
          email: me.email,
          can_invite_others: me.can_invite_others,
          host_changed_at: me.host_changed_at,
        }
      : null,
  });
});
