// Party invites (F2). The host makes one invite per party and sends one link.
// Guests open the link in a browser (docs/i/), with no app and no login.
// The host side reads and writes Supabase through RLS. Guests go through the invite-public and
// rsvp-submit edge functions. Texas: chip in is for extras only; drinks get votes, never money.
import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import type { Party, PartyExtra, PartyGuest, PartyItem } from '@/data/types';
import { NeedsAccount } from './community';
import { dayDate, time } from './format';
import { SITE } from './links';
import { supabase } from './supabase';

export const APP_STORE_ID = '6843288485';
export const BUCKET = 'invite-photos';

export type CoverKind = 'party' | 'bar' | 'classic' | 'upload' | 'color' | 'emoji';
export type Answer = 'going' | 'maybe' | 'cant';
export type Bringing = 'none' | 'bottle' | 'mixers' | 'ice';

export type InviteDraft = {
  title: string;
  startsAt: string;
  placeName: string;
  address: string;
  description: string;
  cover: CoverKind;
  /** A photo the host just picked (local file). Uploaded on save. */
  coverUri: string | null;
  /** The uploaded cover already on the server. */
  coverPath: string | null;
  showDrinks: boolean;
  chipIn: boolean;
  albumOn: boolean;
  playlistUrl: string;
  playlistTitle: string;
  activities: string[];
  poll: { question: string; options: string[] } | null;
  links: { label: string; url: string }[];
  plusOnes: 0 | 1;
};

export type Invite = { id: string; token: string; linkEnabled: boolean; draft: InviteDraft };

export type Rsvp = {
  id: string;
  name: string;
  answer: Answer;
  plusOnes: number;
  bringing: Bringing;
  suggestion: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
};

// ---------------------------------------------------------------- pure helpers (unit tested)

/** The link guests open. One link per party. */
export const inviteLink = (token: string) => `${SITE}/i/?t=${encodeURIComponent(token)}`;

/** The app's own link, used by "Open in Drinkpicks" until universal links are set up. */
export const inviteAppLink = (token: string) => `drinkpicks://invite/${encodeURIComponent(token)}`;

/** App Store link with a campaign, so installs from invites can be counted. pt is added once Glen has it. */
export function appStoreLink(campaign: string, providerToken?: string | null): string {
  const q = new URLSearchParams({ ct: campaign.slice(0, 40) });
  if (providerToken) q.set('pt', providerToken);
  return `https://apps.apple.com/app/apple-store/id${APP_STORE_ID}?${q.toString()}`;
}

/** Only Apple Music links are allowed for the playlist. */
export function isAppleMusicLink(url: string): boolean {
  return /^https:\/\/music\.apple\.com\/[^\s]+$/.test(url.trim());
}

/** Links on the invite must be https. Adds https:// to a bare address like "maps.apple.com/...". */
export function cleanLink(url: string): string | null {
  let u = url.trim();
  if (!u) return null;
  if (!/^[a-z]+:\/\//i.test(u)) u = `https://${u}`;
  if (!/^https:\/\/[^\s/]+\.[^\s]+$/.test(u) || u.length > 400) return null;
  return u;
}

/** Chip in for extras, from the party's Extras. Never alcohol (the Extras screen already blocks it). */
export function chipInFromExtras(extras: PartyExtra[]) {
  return extras.slice(0, 10).map((e) => ({ label: e.label.slice(0, 60), amount: Math.round(e.amount * 100) / 100, app: e.payeeApp, handle: e.payeeHandle.slice(0, 80) }));
}

/** People coming, counting plus-ones. */
export function headCount(rsvps: Pick<Rsvp, 'answer' | 'plusOnes'>[], answer: Answer = 'going'): number {
  return rsvps.filter((r) => r.answer === answer).reduce((n, r) => n + 1 + (r.plusOnes || 0), 0);
}

const firstWord = (s: string) => s.trim().split(/\s+/)[0]?.toLowerCase() ?? '';

/**
 * The host's own guest list (on this phone) against the answers. A guest counts as answered when
 * their first name matches an answer's first name. Everyone else is "No reply".
 */
export function noReplies(guests: Pick<PartyGuest, 'name'>[], rsvps: Pick<Rsvp, 'name'>[]): string[] {
  const answered = new Set(rsvps.map((r) => firstWord(r.name)));
  return guests.map((g) => g.name).filter((n) => n.trim() && !answered.has(firstWord(n)));
}

export function draftFromParty(party: Party, items: PartyItem[], extras: PartyExtra[]): InviteDraft {
  return {
    title: party.title,
    startsAt: party.dateTime,
    placeName: party.place && party.place !== 'Your place' ? party.place : party.hostName ? `${party.hostName}'s place` : 'My place',
    address: '',
    description: '',
    cover: 'party',
    coverUri: null,
    coverPath: null,
    showDrinks: items.length > 0,
    chipIn: extras.length > 0,
    albumOn: true,
    playlistUrl: '',
    playlistTitle: '',
    activities: [],
    poll: null,
    links: [],
    plusOnes: 1,
  };
}

/** What the host can still fix before sending. Empty means ready. */
export function draftProblems(d: InviteDraft): string[] {
  const out: string[] = [];
  if (!d.title.trim()) out.push('Add a name for the invite.');
  if (!d.placeName.trim()) out.push('Add where the party is.');
  if (d.playlistUrl.trim() && !isAppleMusicLink(d.playlistUrl)) out.push('The playlist must be an Apple Music link.');
  if (d.links.some((l) => l.url.trim() && !cleanLink(l.url))) out.push('One of the links does not look right.');
  if (d.poll && (!d.poll.question.trim() || d.poll.options.filter((o) => o.trim()).length < 2)) out.push('A poll needs a question and two answers.');
  return out;
}

/** One short line for the invite: "You're invited: Birthday, Tue, Dec 8 · 8 PM". The link goes with it. */
export function inviteLine(d: Pick<InviteDraft, 'title' | 'startsAt'>): string {
  return `You're invited: ${d.title}, ${dayDate(d.startsAt)} · ${time(d.startsAt)}`;
}

/** The text for Messages or a copy: the short line and the link, which shows as a card. */
export function inviteMessage(d: Pick<InviteDraft, 'title' | 'startsAt'>, link: string): string {
  return `${inviteLine(d)}\n${link}`;
}

// ---------------------------------------------------------------- server (host only)

async function client() {
  const sb = supabase();
  if (!sb) throw new NeedsAccount();
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new NeedsAccount();
  return sb;
}

type InviteRow = {
  id: string;
  share_token: string;
  link_enabled: boolean;
  title: string;
  starts_at: string;
  place_name: string;
  address: string | null;
  description: string;
  cover_kind: CoverKind;
  cover_path: string | null;
  show_drinks: boolean;
  chip_in: unknown[];
  album_on: boolean;
  playlist_url: string | null;
  playlist_title: string | null;
  plus_ones: number;
};

/** The invite for this party, or null if there is none yet. */
export async function getInvite(localPartyId: string): Promise<Invite | null> {
  const sb = await client();
  const { data, error } = await sb.from('invites').select('*').eq('local_party_id', localPartyId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const r = data as InviteRow;
  const [acts, polls, links] = await Promise.all([
    sb.from('invite_activities').select('label').eq('invite_id', r.id).order('position'),
    sb.from('invite_polls').select('question,options').eq('invite_id', r.id).order('position').limit(1),
    sb.from('invite_links').select('label,url').eq('invite_id', r.id).order('position'),
  ]);
  const poll = polls.data?.[0];
  return {
    id: r.id,
    token: r.share_token,
    linkEnabled: r.link_enabled,
    draft: {
      title: r.title,
      startsAt: r.starts_at,
      placeName: r.place_name,
      address: r.address ?? '',
      description: r.description,
      cover: r.cover_kind,
      coverUri: null,
      coverPath: r.cover_path,
      showDrinks: r.show_drinks,
      chipIn: (r.chip_in ?? []).length > 0,
      albumOn: r.album_on,
      playlistUrl: r.playlist_url ?? '',
      playlistTitle: r.playlist_title ?? '',
      activities: (acts.data ?? []).map((a) => a.label as string),
      poll: poll ? { question: poll.question as string, options: poll.options as string[] } : null,
      links: (links.data ?? []).map((l) => ({ label: l.label as string, url: l.url as string })),
      plusOnes: r.plus_ones ? 1 : 0,
    },
  };
}

/** Puts the party's drink list on the server (the same list the party link uses). Returns its id. */
async function publishDrinks(sb: NonNullable<ReturnType<typeof supabase>>, party: Party, items: PartyItem[], hostName: string): Promise<string> {
  const have = await sb.from('shared_party').select('id').eq('local_id', party.id).maybeSingle();
  let id = have.data?.id as string | undefined;
  if (!id) {
    const ins = await sb
      .from('shared_party')
      .insert({
        local_id: party.id,
        title: party.title.slice(0, 80),
        host_name: hostName.slice(0, 60),
        kind: party.kind,
        kind_label: party.kindLabel,
        party_date: party.dateTime,
        guest_count: Math.max(1, Math.min(1000, party.guestCount || 1)),
      })
      .select('id')
      .single();
    if (ins.error) throw ins.error;
    id = ins.data.id as string;
  }
  const del = await sb.from('shared_party_item').delete().eq('party_id', id);
  if (del.error) throw del.error;
  if (items.length) {
    const rows = items.slice(0, 100).map((it, i) => ({
      party_id: id,
      name: it.name.slice(0, 80),
      category: (it.category || 'Other').slice(0, 40),
      qty: Math.max(1, Math.min(999, it.qty || 1)),
      unit: it.unit?.slice(0, 20) ?? null,
      position: i,
      covered: it.source !== 'needed',
    }));
    const add = await sb.from('shared_party_item').insert(rows);
    if (add.error) throw add.error;
  }
  return id!;
}

async function uploadCover(sb: NonNullable<ReturnType<typeof supabase>>, inviteId: string, uri: string): Promise<string> {
  const path = `${inviteId}/cover-${Date.now()}.jpg`;
  const bytes = await new File(uri).bytes();
  const { error } = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
  return path;
}

/** Makes or updates the invite. Returns the invite with its link token. */
export async function saveInvite(party: Party, items: PartyItem[], extras: PartyExtra[], d: InviteDraft, hostName: string): Promise<Invite> {
  const sb = await client();
  const partyId = d.showDrinks && items.length ? await publishDrinks(sb, party, items, hostName) : null;
  const row = {
    local_party_id: party.id,
    party_id: partyId,
    title: d.title.trim().slice(0, 80),
    host_name: hostName.trim().slice(0, 60),
    starts_at: d.startsAt,
    place_name: d.placeName.trim().slice(0, 80),
    address: d.address.trim().slice(0, 200) || null,
    description: d.description.trim().slice(0, 600),
    cover_kind: d.cover,
    show_drinks: d.showDrinks,
    chip_in: d.chipIn ? chipInFromExtras(extras) : [],
    album_on: d.albumOn,
    playlist_url: isAppleMusicLink(d.playlistUrl) ? d.playlistUrl.trim() : null,
    playlist_title: d.playlistUrl.trim() ? d.playlistTitle.trim().slice(0, 80) || null : null,
    plus_ones: d.plusOnes,
  };
  const up = await sb.from('invites').upsert(row, { onConflict: 'owner,local_party_id' }).select('id, share_token, link_enabled').single();
  if (up.error) throw up.error;
  const id = up.data.id as string;

  let coverPath = d.coverPath;
  if (d.cover === 'upload' && d.coverUri) {
    coverPath = await uploadCover(sb, id, d.coverUri);
    if (d.coverPath && d.coverPath !== coverPath) await sb.storage.from(BUCKET).remove([d.coverPath]);
  }
  if (coverPath !== d.coverPath || d.cover !== 'upload') {
    await sb.from('invites').update({ cover_path: d.cover === 'upload' ? coverPath : null }).eq('id', id);
  }

  // Activities, poll and links: replace them. Votes on removed activities go with them.
  const acts = d.activities.map((a) => a.trim()).filter(Boolean).slice(0, 8);
  const oldActs = (await sb.from('invite_activities').select('id,label').eq('invite_id', id)).data ?? [];
  const keepLabels = new Set(acts.map((a) => a.toLowerCase()));
  const drop = oldActs.filter((a) => !keepLabels.has((a.label as string).toLowerCase())).map((a) => a.id as string);
  if (drop.length) await sb.from('invite_activities').delete().in('id', drop);
  for (const [i, label] of acts.entries()) {
    const same = oldActs.find((a) => (a.label as string).toLowerCase() === label.toLowerCase());
    if (same) await sb.from('invite_activities').update({ label, position: i }).eq('id', same.id);
    else await sb.from('invite_activities').insert({ invite_id: id, label: label.slice(0, 40), position: i });
  }

  const oldPoll = (await sb.from('invite_polls').select('id,question,options').eq('invite_id', id).limit(1)).data?.[0];
  const opts = d.poll?.options.map((o) => o.trim()).filter(Boolean).slice(0, 6) ?? [];
  if (!d.poll || opts.length < 2) {
    if (oldPoll) await sb.from('invite_polls').delete().eq('id', oldPoll.id);
  } else if (!oldPoll || oldPoll.question !== d.poll.question.trim() || JSON.stringify(oldPoll.options) !== JSON.stringify(opts)) {
    // A changed poll starts again, so old votes can't point at the wrong answer.
    if (oldPoll) await sb.from('invite_polls').delete().eq('id', oldPoll.id);
    await sb.from('invite_polls').insert({ invite_id: id, question: d.poll.question.trim().slice(0, 120), options: opts.map((o) => o.slice(0, 60)) });
  }

  await sb.from('invite_links').delete().eq('invite_id', id);
  const links = d.links.flatMap((l, i) => {
    const url = cleanLink(l.url);
    return url && l.label.trim() ? [{ invite_id: id, label: l.label.trim().slice(0, 40), url, position: i }] : [];
  });
  if (links.length) await sb.from('invite_links').insert(links);

  return { id, token: up.data.share_token as string, linkEnabled: up.data.link_enabled as boolean, draft: { ...d, coverUri: null, coverPath } };
}

/** A short-lived link to the host's uploaded cover photo. */
export async function coverUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const sb = await client();
  const { data } = await sb.storage.from(BUCKET).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export async function setLinkEnabled(inviteId: string, on: boolean): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('invites').update({ link_enabled: on }).eq('id', inviteId);
  if (error) throw error;
}

export async function listAnswers(inviteId: string): Promise<Rsvp[]> {
  const sb = await client();
  const { data, error } = await sb
    .from('invite_rsvps')
    .select('id,name,answer,plus_ones,bringing,suggestion,note,created_at,updated_at')
    .eq('invite_id', inviteId)
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    answer: r.answer as Answer,
    plusOnes: r.plus_ones,
    bringing: r.bringing as Bringing,
    suggestion: r.suggestion,
    note: r.note,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

/** Posts an update on the invite page. Guests see it next time they open the link. */
export async function postUpdate(inviteId: string, body: string): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('invite_messages').insert({ invite_id: inviteId, body: body.trim().slice(0, 500) });
  if (error) throw error;
}

export async function listPhotos(inviteId: string): Promise<{ id: string; url: string; by: string }[]> {
  const sb = await client();
  const { data } = await sb.from('invite_photos').select('id,path,by_name').eq('invite_id', inviteId).eq('hidden', false).order('created_at', { ascending: false }).limit(100);
  const rows = data ?? [];
  if (!rows.length) return [];
  const signed = await sb.storage.from(BUCKET).createSignedUrls(rows.map((r) => r.path as string), 3600);
  return (signed.data ?? []).flatMap((s, i) => (s.signedUrl ? [{ id: rows[i].id as string, url: s.signedUrl, by: rows[i].by_name as string }] : []));
}

/** The host adds a photo to the shared album from the phone. */
export async function addHostPhoto(inviteId: string, uri: string, hostName: string): Promise<void> {
  const sb = await client();
  const path = `${inviteId}/${Crypto.randomUUID()}.jpg`;
  const bytes = await new File(uri).bytes();
  const up = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg' });
  if (up.error) throw up.error;
  const { error } = await sb.from('invite_photos').insert({ invite_id: inviteId, path, by_name: hostName.slice(0, 60), by_host: true });
  if (error) throw error;
}

export async function hidePhoto(photoId: string): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('invite_photos').update({ hidden: true }).eq('id', photoId);
  if (error) throw error;
}

/** Deletes the invite, its answers and every photo file. Used when the host deletes it or the account. */
export async function deleteInvite(inviteId: string): Promise<void> {
  const sb = await client();
  const files = (await sb.storage.from(BUCKET).list(inviteId, { limit: 1000 })).data ?? [];
  if (files.length) await sb.storage.from(BUCKET).remove(files.map((f) => `${inviteId}/${f.name}`));
  const { error } = await sb.from('invites').delete().eq('id', inviteId);
  if (error) throw error;
}

/** Before the account is deleted: remove the photo files of every invite (the rows go with the account). */
export async function deleteAllInviteFiles(): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { data } = await sb.from('invites').select('id');
  for (const r of data ?? []) {
    const files = (await sb.storage.from(BUCKET).list(r.id as string, { limit: 1000 })).data ?? [];
    if (files.length) await sb.storage.from(BUCKET).remove(files.map((f) => `${r.id}/${f.name}`));
  }
}
