// Party invites (F2/F3). The host makes one invite per party and sends one link.
// Guests open the link in a browser (docs/i/) with no app and no login, or in the app.
// The host side reads and writes Supabase through RLS (hosts and cohosts). Guests go through the
// invite-public, rsvp-submit, registry-claim and store-click edge functions.
// Texas: chip in is for extras only. Drinks are on the registry: a guest claims a bottle, buys it
// at the store and brings it. Drinkpicks never sells alcohol and takes no money for it.
import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import type { Party, PartyExtra, PartyGuest, PartyItem, PayApp } from '@/data/types';
import { cleanPhoto } from './clean-photo';
import { NeedsAccount } from './community';
import { cleanPrefs, type DrinkPref } from './drink-prefs';
import { dayDate, time } from './format';
import { APP_STORE_ID, SITE } from './links';
import { supabase } from './supabase';

export { APP_STORE_ID } from './links';
export const BUCKET = 'invite-photos';

export type CoverKind = 'party' | 'bar' | 'classic' | 'upload' | 'color' | 'emoji';
export type TitleStyle = 'classic' | 'modern' | 'wide';
export type InviteStatus = 'draft' | 'active' | 'canceled';
export type Answer = 'going' | 'maybe' | 'cant';
export type Bringing = 'none' | 'bottle' | 'mixers' | 'ice';
export type Approval = 'approved' | 'pending' | 'denied';
export type ChipInLink = { app: PayApp; handle: string };
export type Poll = { question: string; options: string[]; multiple: boolean; closesAt: string | null; hostOnly: boolean };

export type InviteDraft = {
  title: string;
  titleStyle: TitleStyle;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  timeZone: string;
  /** The area, like "Dallas". Everyone with the link sees it. */
  placeName: string;
  /** The place's own name, like "Glen's rooftop". */
  placeLabel: string;
  address: string;
  description: string;
  cover: CoverKind;
  /** For 'color' a palette id, for 'emoji' the emoji. */
  coverValue: string | null;
  coverAlt: string;
  /** A photo the host just picked (local file). Uploaded on save. */
  coverUri: string | null;
  /** The uploaded cover already on the server. */
  coverPath: string | null;
  registryOn: boolean;
  chipIn: boolean;
  chipInLinks: ChipInLink[];
  albumOn: boolean;
  albumAccess: 'going' | 'chosen';
  playlistUrl: string;
  playlistTitle: string;
  playlistCollab: boolean;
  activities: string[];
  poll: Poll | null;
  links: { label: string; url: string }[];
  linkTitle: string;
  linkDescription: string;
  /** Extra guests each guest may bring, 0 to 10. */
  extraGuests: number;
  askKids: boolean;
  approveGuests: boolean;
  showGuestList: boolean;
  showInvitedFirst: boolean;
  repliesPaused: boolean;
  hideCover: boolean;
  confirmEmail: boolean;
};

export type Invite = {
  id: string;
  token: string;
  linkEnabled: boolean;
  /** When the share link stops working (30 days after the party unless the host set a date). */
  linkEndsAt: string;
  status: InviteStatus;
  isHost: boolean;
  draft: InviteDraft;
};

export type Rsvp = {
  id: string;
  name: string;
  displayName: string | null;
  answer: Answer | 'invited';
  approval: Approval;
  plusOnes: number;
  kids: number;
  bringing: Bringing;
  /** What they like to drink. Only the host sees it. */
  drinks: DrinkPref[];
  suggestion: string | null;
  note: string | null;
  email: string | null;
  canInviteOthers: boolean;
  addedByHost: boolean;
  personalCode: string | null;
  albumRequest: boolean;
  albumAllowed: boolean;
  createdAt: string;
  updatedAt: string;
};

export type HostRegistryItem = {
  id: string;
  localItemId: string | null;
  name: string;
  need: number;
  hostHas: number;
  claims: { name: string; at: string }[];
  stores: { totalwine: number; specs: number };
  open: number;
};
export type HostRegistry = { items: HostRegistryItem[]; suggestions: { id: string; name: string; by: string }[]; total: number; covered: number };

// ---------------------------------------------------------------- pure helpers (unit tested)

/** The link guests open. One link per party. */
export const inviteLink = (token: string) => `${SITE}/i/?t=${encodeURIComponent(token)}`;

/** A guest's own link: it skips the email check and opens as that guest. */
export const personalLink = (token: string, code: string) => `${inviteLink(token)}&g=${encodeURIComponent(code)}`;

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

/** The host's pay handles from their Extras, one per app, for the Chip in buttons. */
export function payLinksFromExtras(extras: PartyExtra[]): ChipInLink[] {
  const seen = new Set<PayApp>();
  return extras.flatMap((e) => (e.payeeHandle.trim() && !seen.has(e.payeeApp) && seen.add(e.payeeApp) ? [{ app: e.payeeApp, handle: e.payeeHandle.trim().slice(0, 80) }] : [])).slice(0, 3);
}

/** A pay handle as people type it: no @ or $ in front, no spaces. */
export const cleanHandle = (h: string) => h.trim().replace(/^[@$]+/, '').replace(/\s+/g, '').slice(0, 80);

/** People coming, counting their extra guests. Only answers the host let in. */
export function headCount(rsvps: (Pick<Rsvp, 'answer' | 'plusOnes'> & { approval?: Approval })[], answer: Answer = 'going'): number {
  return rsvps.filter((r) => r.answer === answer && (r.approval ?? 'approved') === 'approved').reduce((n, r) => n + 1 + (r.plusOnes || 0), 0);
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

const PALETTE_BY_KIND: Record<string, { color: string; emoji: string }> = {
  birthday: { color: 'rose', emoji: '🎂' },
  game: { color: 'night', emoji: '🏈' },
  holiday: { color: 'sage', emoji: '🎄' },
  dinner: { color: 'brass', emoji: '🍷' },
  wedding: { color: 'rose', emoji: '🥂' },
};

/**
 * Picks AI's background idea for a party: a color and an emoji that fit its kind and name.
 * Runs on the phone, free, with no image service.
 */
export function suggestCover(party: Pick<Party, 'title' | 'kind'>): { color: string; emoji: string } {
  const t = party.title.toLowerCase();
  if (/birthday|bday/.test(t)) return PALETTE_BY_KIND.birthday;
  if (/game|super bowl|football|watch/.test(t)) return PALETTE_BY_KIND.game;
  if (/christmas|holiday|friendsgiving|thanksgiving|new year/.test(t)) return PALETTE_BY_KIND.holiday;
  if (/dinner|wine|tasting/.test(t)) return PALETTE_BY_KIND.dinner;
  if (/wedding|engage|shower/.test(t)) return PALETTE_BY_KIND.wedding;
  return PALETTE_BY_KIND[party.kind] ?? { color: 'wine', emoji: '🥂' };
}

export function draftFromParty(party: Party, items: PartyItem[], extras: PartyExtra[]): InviteDraft {
  return {
    title: party.title,
    titleStyle: 'classic',
    startsAt: party.dateTime,
    endsAt: null,
    allDay: false,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Chicago',
    placeName: party.place && party.place !== 'Your place' ? party.place : party.hostName ? `${party.hostName}'s place` : 'My place',
    placeLabel: '',
    address: '',
    description: '',
    cover: 'party',
    coverValue: null,
    coverAlt: '',
    coverUri: null,
    coverPath: null,
    registryOn: items.length > 0,
    chipIn: extras.length > 0,
    chipInLinks: payLinksFromExtras(extras),
    albumOn: true,
    albumAccess: 'going',
    playlistUrl: '',
    playlistTitle: '',
    playlistCollab: false,
    activities: [],
    poll: null,
    links: [],
    linkTitle: '',
    linkDescription: '',
    extraGuests: 1,
    askKids: false,
    approveGuests: false,
    showGuestList: true,
    showInvitedFirst: false,
    repliesPaused: false,
    hideCover: false,
    confirmEmail: false,
  };
}

/** What the host can still fix before sending. Empty means ready. */
export function draftProblems(d: InviteDraft): string[] {
  const out: string[] = [];
  if (!d.title.trim()) out.push('Add a name for the invite.');
  if (!d.placeName.trim()) out.push('Add where the party is.');
  if (d.endsAt && Date.parse(d.endsAt) <= Date.parse(d.startsAt)) out.push('The end time must be after the start.');
  if (d.playlistUrl.trim() && !isAppleMusicLink(d.playlistUrl)) out.push('The playlist must be an Apple Music link.');
  if (d.links.some((l) => l.url.trim() && !cleanLink(l.url))) out.push('One of the links does not look right.');
  if (d.poll && (!d.poll.question.trim() || d.poll.options.filter((o) => o.trim()).length < 2)) out.push('A poll needs a question and two answers.');
  return out;
}

/** The registry rows for a party's drinks: how many are needed and how many the host already has. */
export function registryRows(items: Pick<PartyItem, 'id' | 'name' | 'category' | 'qty' | 'source'>[]) {
  return items.slice(0, 60).map((it, i) => {
    const need = Math.max(1, Math.min(50, Math.round(it.qty || 1)));
    // From the host's bar, or a friend in the app already said they'd bring it: covered.
    const hostHas = it.source === 'needed' ? 0 : need;
    return { local_item_id: it.id, name: it.name.trim().slice(0, 80) || 'Drink', category: it.category?.slice(0, 40) ?? null, qty_needed: need, qty_host_has: hostHas, position: i, status: 'listed' as const };
  });
}

/** What changed that guests should hear about, in one line. Empty when nothing they'd care about changed. */
export function changeSummary(before: InviteDraft, after: InviteDraft): string {
  const parts: string[] = [];
  if (before.startsAt !== after.startsAt || before.allDay !== after.allDay || before.endsAt !== after.endsAt) {
    parts.push(after.allDay ? `New day: ${dayDate(after.startsAt)}, all day` : `New time: ${dayDate(after.startsAt)} · ${time(after.startsAt)}`);
  }
  if (before.placeName.trim() !== after.placeName.trim() || before.placeLabel.trim() !== after.placeLabel.trim()) parts.push(`New place: ${[after.placeLabel, after.placeName].filter((s) => s.trim()).join(', ')}`);
  else if (before.address.trim() !== after.address.trim()) parts.push('The address changed');
  if (before.title.trim() !== after.title.trim()) parts.push(`New name: ${after.title.trim()}`);
  return parts.join('. ').slice(0, 480);
}

/** One short line for the invite: "You're invited: Birthday, Tue, Dec 8 · 8 PM". The link goes with it. */
export function inviteLine(d: Pick<InviteDraft, 'title' | 'startsAt'>): string {
  return `You're invited: ${d.title}, ${dayDate(d.startsAt)} · ${time(d.startsAt)}`;
}

/** The text for Messages or a copy: the short line and the link, which shows as a card. */
export function inviteMessage(d: Pick<InviteDraft, 'title' | 'startsAt'>, link: string): string {
  return `${inviteLine(d)}\n${link}`;
}

/** A random personal link code (24 URL-safe characters). */
export function newCode(len = 24): string {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  return Array.from(Crypto.getRandomBytes(len), (b) => abc[b & 63]).join('');
}

// ---------------------------------------------------------------- server (host and cohosts)

type Sb = NonNullable<ReturnType<typeof supabase>>;

async function client(): Promise<Sb> {
  const sb = supabase();
  if (!sb) throw new NeedsAccount();
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new NeedsAccount();
  return sb;
}

type InviteRow = {
  id: string;
  owner: string;
  share_token: string;
  link_enabled: boolean;
  link_expires_at: string | null;
  status: InviteStatus;
  title: string;
  title_style: TitleStyle;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  time_zone: string;
  place_name: string;
  place_label: string | null;
  address: string | null;
  description: string;
  cover_kind: CoverKind;
  cover_value: string | null;
  cover_alt: string | null;
  cover_path: string | null;
  registry_on: boolean;
  chip_in: unknown[];
  chip_in_links: ChipInLink[] | null;
  album_on: boolean;
  album_access: 'going' | 'chosen';
  playlist_url: string | null;
  playlist_title: string | null;
  playlist_collab: boolean;
  link_title: string | null;
  link_description: string | null;
  extra_guests_max: number;
  ask_kids: boolean;
  approve_guests: boolean;
  show_guest_list: boolean;
  show_invited_before_reply: boolean;
  replies_paused: boolean;
  hide_cover_preview: boolean;
  confirm_guest_email: boolean;
};

async function toInvite(sb: Sb, r: InviteRow): Promise<Invite> {
  const [acts, polls, links, me] = await Promise.all([
    sb.from('invite_activities').select('label').eq('invite_id', r.id).order('position'),
    sb.from('invite_polls').select('question,options,allow_multiple,closes_at,results').eq('invite_id', r.id).order('position').limit(1),
    sb.from('invite_links').select('label,url').eq('invite_id', r.id).order('position'),
    sb.auth.getUser(),
  ]);
  const poll = polls.data?.[0];
  return {
    id: r.id,
    token: r.share_token,
    linkEnabled: r.link_enabled,
    linkEndsAt: linkEndsAt(r),
    status: r.status,
    isHost: me.data.user?.id === r.owner,
    draft: {
      title: r.title,
      titleStyle: r.title_style,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      allDay: r.all_day,
      timeZone: r.time_zone,
      placeName: r.place_name,
      placeLabel: r.place_label ?? '',
      address: r.address ?? '',
      description: r.description,
      cover: r.cover_kind,
      coverValue: r.cover_value,
      coverAlt: r.cover_alt ?? '',
      coverUri: null,
      coverPath: r.cover_path,
      registryOn: r.registry_on,
      chipIn: (r.chip_in ?? []).length > 0,
      chipInLinks: r.chip_in_links ?? [],
      albumOn: r.album_on,
      albumAccess: r.album_access,
      playlistUrl: r.playlist_url ?? '',
      playlistTitle: r.playlist_title ?? '',
      playlistCollab: r.playlist_collab,
      activities: (acts.data ?? []).map((a) => a.label as string),
      poll: poll
        ? { question: poll.question as string, options: poll.options as string[], multiple: !!poll.allow_multiple, closesAt: (poll.closes_at as string | null) ?? null, hostOnly: poll.results === 'host' }
        : null,
      links: (links.data ?? []).map((l) => ({ label: l.label as string, url: l.url as string })),
      linkTitle: r.link_title ?? '',
      linkDescription: r.link_description ?? '',
      extraGuests: r.extra_guests_max,
      askKids: r.ask_kids,
      approveGuests: r.approve_guests,
      showGuestList: r.show_guest_list,
      showInvitedFirst: r.show_invited_before_reply,
      repliesPaused: r.replies_paused,
      hideCover: r.hide_cover_preview,
      confirmEmail: r.confirm_guest_email,
    },
  };
}

/** The invite for this party, or null if there is none yet. */
export async function getInvite(localPartyId: string): Promise<Invite | null> {
  const sb = await client();
  const { data: u } = await sb.auth.getUser();
  const { data, error } = await sb.from('invites').select('*').eq('local_party_id', localPartyId).eq('owner', u.user?.id ?? '').maybeSingle();
  if (error) throw error;
  return data ? toInvite(sb, data as InviteRow) : null;
}

export async function getInviteById(inviteId: string): Promise<Invite | null> {
  const sb = await client();
  const { data, error } = await sb.from('invites').select('*').eq('id', inviteId).maybeSingle();
  if (error) throw error;
  return data ? toInvite(sb, data as InviteRow) : null;
}

export type InviteSummary = { id: string; localPartyId: string; token: string; title: string; startsAt: string; status: InviteStatus; isHost: boolean };

/** Every invite this account hosts or cohosts, for the Events home. */
export async function listMyInvites(): Promise<InviteSummary[]> {
  const sb = await client();
  const { data: u } = await sb.auth.getUser();
  const { data, error } = await sb.from('invites').select('id,owner,local_party_id,share_token,title,starts_at,status').order('starts_at', { ascending: false }).limit(200);
  if (error) throw error;
  return (data ?? []).map((r) => ({ id: r.id, localPartyId: r.local_party_id, token: r.share_token, title: r.title, startsAt: r.starts_at, status: r.status as InviteStatus, isHost: r.owner === u.user?.id }));
}

/** The bytes of a photo to upload, without hidden details like where it was taken. */
async function photoBytes(uri: string): Promise<Uint8Array<ArrayBuffer>> {
  const copy = new File(await cleanPhoto(uri));
  const bytes = await copy.bytes();
  try {
    copy.delete();
  } catch {
    // It is in the cache folder, which the phone clears by itself.
  }
  return bytes;
}

async function uploadCover(sb: Sb, inviteId: string, uri: string): Promise<string> {
  const path = `${inviteId}/cover-${Date.now()}.jpg`;
  const bytes = await photoBytes(uri);
  const { error } = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: true });
  if (error) throw error;
  return path;
}

/** Puts the party's drinks on the invite's registry. Claims on drinks that stay are kept. */
async function syncRegistry(sb: Sb, inviteId: string, items: PartyItem[]): Promise<void> {
  const rows = registryRows(items).map((r) => ({ ...r, invite_id: inviteId }));
  const old = (await sb.from('registry_items').select('id,local_item_id').eq('invite_id', inviteId).eq('status', 'listed')).data ?? [];
  const keep = new Set(rows.map((r) => r.local_item_id));
  const drop = old.filter((o) => o.local_item_id && !keep.has(o.local_item_id as string)).map((o) => o.id as string);
  if (drop.length) await sb.from('registry_items').delete().in('id', drop);
  if (rows.length) {
    const up = await sb.from('registry_items').upsert(rows, { onConflict: 'invite_id,local_item_id' });
    if (up.error) throw up.error;
  }
}

/**
 * Makes or updates the invite. send: true makes a draft live; false keeps a new invite as a draft.
 * When a live invite's day, time or place changes, a note tells the guests.
 */
export async function saveInvite(party: Party, items: PartyItem[], extras: PartyExtra[], d: InviteDraft, hostName: string, send = true): Promise<Invite> {
  const sb = await client();
  const before = await getInvite(party.id).catch(() => null);
  const status: InviteStatus = before?.status === 'canceled' ? 'canceled' : before?.status === 'active' || send ? 'active' : 'draft';
  const row = {
    local_party_id: party.id,
    status,
    title: d.title.trim().slice(0, 80),
    title_style: d.titleStyle,
    host_name: hostName.trim().slice(0, 60),
    starts_at: d.startsAt,
    ends_at: d.allDay ? null : d.endsAt,
    all_day: d.allDay,
    time_zone: d.timeZone.slice(0, 64) || 'America/Chicago',
    place_name: d.placeName.trim().slice(0, 80),
    place_label: d.placeLabel.trim().slice(0, 80) || null,
    address: d.address.trim().slice(0, 200) || null,
    description: d.description.trim().slice(0, 600),
    cover_kind: d.cover,
    cover_value: d.cover === 'color' || d.cover === 'emoji' ? (d.coverValue ?? '').slice(0, 40) || null : null,
    cover_alt: d.coverAlt.trim().slice(0, 200) || null,
    show_drinks: d.registryOn,
    registry_on: d.registryOn,
    chip_in: d.chipIn ? chipInFromExtras(extras) : [],
    chip_in_links: d.chipIn ? d.chipInLinks.map((l) => ({ app: l.app, handle: cleanHandle(l.handle) })).filter((l) => l.handle).slice(0, 3) : [],
    album_on: d.albumOn,
    album_access: d.albumAccess,
    playlist_url: isAppleMusicLink(d.playlistUrl) ? d.playlistUrl.trim() : null,
    playlist_title: d.playlistUrl.trim() ? d.playlistTitle.trim().slice(0, 80) || null : null,
    playlist_collab: d.playlistCollab,
    link_title: d.linkTitle.trim().slice(0, 80) || null,
    link_description: d.linkDescription.trim().slice(0, 200) || null,
    plus_ones: Math.min(10, Math.max(0, d.extraGuests)),
    extra_guests_max: Math.min(10, Math.max(0, d.extraGuests)),
    ask_kids: d.askKids,
    approve_guests: d.approveGuests,
    show_guest_list: d.showGuestList,
    show_invited_before_reply: d.showInvitedFirst,
    replies_paused: d.repliesPaused,
    hide_cover_preview: d.hideCover,
    confirm_guest_email: d.confirmEmail,
  };
  const up = await sb.from('invites').upsert(row, { onConflict: 'owner,local_party_id' }).select('id, share_token, link_enabled, link_expires_at, starts_at, ends_at, status').single();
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

  if (d.registryOn) await syncRegistry(sb, id, items);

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
  const pollRow = d.poll ? { allow_multiple: d.poll.multiple, closes_at: d.poll.closesAt, results: d.poll.hostOnly ? 'host' : 'everyone' } : null;
  if (!d.poll || opts.length < 2) {
    if (oldPoll) await sb.from('invite_polls').delete().eq('id', oldPoll.id);
  } else if (!oldPoll || oldPoll.question !== d.poll.question.trim() || JSON.stringify(oldPoll.options) !== JSON.stringify(opts)) {
    // A changed poll starts again, so old votes can't point at the wrong answer.
    if (oldPoll) await sb.from('invite_polls').delete().eq('id', oldPoll.id);
    await sb.from('invite_polls').insert({ invite_id: id, question: d.poll.question.trim().slice(0, 120), options: opts.map((o) => o.slice(0, 60)), ...pollRow });
  } else {
    await sb.from('invite_polls').update(pollRow!).eq('id', oldPoll.id);
  }

  await sb.from('invite_links').delete().eq('invite_id', id);
  const links = d.links.flatMap((l, i) => {
    const url = cleanLink(l.url);
    return url && l.label.trim() ? [{ invite_id: id, label: l.label.trim().slice(0, 40), url, position: i }] : [];
  });
  if (links.length) await sb.from('invite_links').insert(links);

  const saved: InviteDraft = { ...d, coverUri: null, coverPath };
  if (before?.status === 'active') {
    const change = changeSummary(before.draft, saved);
    if (change) await postNote(id, `${change}.`, 'changed', hostName);
  }
  return {
    id,
    token: up.data.share_token as string,
    linkEnabled: up.data.link_enabled as boolean,
    linkEndsAt: linkEndsAt(up.data as { link_expires_at: string | null; starts_at: string; ends_at: string | null }),
    status: up.data.status as InviteStatus,
    isHost: true,
    draft: saved,
  };
}

/** A short-lived link to the host's uploaded cover photo. */
export async function coverUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const sb = await client();
  const { data } = await sb.storage.from(BUCKET).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

const DAY = 86_400_000;

/** When a share link stops working: the host's date, or 30 days after the party. Same rule as the server. */
export function linkEndsAt(r: { link_expires_at: string | null; starts_at: string; ends_at: string | null }): string {
  if (r.link_expires_at) return r.link_expires_at;
  const end = r.ends_at ? Date.parse(r.ends_at) : Date.parse(r.starts_at) + DAY;
  return new Date(end + 30 * DAY).toISOString();
}

/** A new share link. The old one stops working at once. Returns the new token. */
export async function rotateInviteLink(inviteId: string): Promise<string> {
  const sb = await client();
  const { data, error } = await sb.rpc('rotate_invite_link', { p_invite: inviteId });
  if (error) throw error;
  return data as string;
}

export async function setLinkEnabled(inviteId: string, on: boolean): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('invites').update({ link_enabled: on }).eq('id', inviteId);
  if (error) throw error;
}

export async function setRepliesPaused(inviteId: string, paused: boolean): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('invites').update({ replies_paused: paused }).eq('id', inviteId);
  if (error) throw error;
}

/** Cancel or restore. Guests see it on the invite, replies stop, and the title is struck through. */
export async function setCanceled(inviteId: string, canceled: boolean, hostName: string): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('invites').update({ status: canceled ? 'canceled' : 'active', canceled_at: canceled ? new Date().toISOString() : null }).eq('id', inviteId);
  if (error) throw error;
  await postNote(inviteId, canceled ? 'This party is canceled.' : 'Good news: the party is back on.', canceled ? 'canceled' : 'restored', hostName);
}

/** A copy of the invite for another party: same look and settings, no guests, answers or photos. */
export async function duplicateInvite(inv: Invite, party: Party, items: PartyItem[], extras: PartyExtra[], hostName: string): Promise<Invite> {
  return saveInvite(party, items, extras, { ...inv.draft, title: `${inv.draft.title} (copy)`.slice(0, 80), coverUri: null, coverPath: null, cover: inv.draft.cover === 'upload' ? 'party' : inv.draft.cover }, hostName, false);
}

const RSVP_COLS = 'id,name,display_name,answer,approval,plus_ones,kids,bringing,drinks,suggestion,note,email,can_invite_others,added_by_host,personal_code,album_request,album_allowed,created_at,updated_at';

export async function listAnswers(inviteId: string): Promise<Rsvp[]> {
  const sb = await client();
  const { data, error } = await sb.from('invite_rsvps').select(RSVP_COLS).eq('invite_id', inviteId).order('updated_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    displayName: r.display_name,
    answer: r.answer,
    approval: r.approval,
    plusOnes: r.plus_ones,
    kids: r.kids,
    bringing: r.bringing,
    drinks: cleanPrefs(r.drinks),
    suggestion: r.suggestion,
    note: r.note,
    email: r.email,
    canInviteOthers: r.can_invite_others,
    addedByHost: r.added_by_host,
    personalCode: r.personal_code,
    albumRequest: r.album_request,
    albumAllowed: r.album_allowed,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

/** Changes a guest's answer or extra guests. The guest sees "The host changed your answer". */
export async function setGuestAnswer(rsvpId: string, patch: { answer?: Answer | 'invited'; plusOnes?: number; kids?: number }): Promise<void> {
  const sb = await client();
  const row: Record<string, unknown> = { host_changed_at: new Date().toISOString() };
  if (patch.answer) row.answer = patch.answer;
  if (patch.plusOnes !== undefined) row.plus_ones = Math.max(0, Math.min(10, patch.plusOnes));
  if (patch.kids !== undefined) row.kids = Math.max(0, Math.min(20, patch.kids));
  const { error } = await sb.from('invite_rsvps').update(row).eq('id', rsvpId);
  if (error) throw error;
  // A guest moved to Not going gives their bottles back.
  if (patch.answer === 'cant') await sb.from('registry_claims').delete().eq('rsvp_id', rsvpId);
  if (patch.answer && patch.answer !== 'invited') await notifyGuests({ kind: 'answer', rsvp_id: rsvpId });
}

export async function setApproval(rsvpId: string, approval: Approval): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('invite_rsvps').update({ approval }).eq('id', rsvpId);
  if (error) throw error;
  if (approval === 'denied') await sb.from('registry_claims').delete().eq('rsvp_id', rsvpId);
  if (approval === 'approved') await notifyGuests({ kind: 'approved', rsvp_id: rsvpId });
}

export async function setCanInviteOthers(rsvpId: string, on: boolean): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('invite_rsvps').update({ can_invite_others: on }).eq('id', rsvpId);
  if (error) throw error;
}

export async function setAlbumAllowed(rsvpId: string, on: boolean): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('invite_rsvps').update({ album_allowed: on, album_request: false }).eq('id', rsvpId);
  if (error) throw error;
}

/** Takes a guest off the invite. Their bottles go back on the registry. */
export async function removeGuest(rsvpId: string): Promise<void> {
  const sb = await client();
  // Before the row goes: the push needs the guest's token.
  await notifyGuests({ kind: 'removed', rsvp_id: rsvpId });
  await sb.from('registry_claims').delete().eq('rsvp_id', rsvpId);
  const { error } = await sb.from('invite_rsvps').delete().eq('id', rsvpId);
  if (error) throw error;
}

/** Adds someone without sending them anything. The host can set their answer by hand. Returns their personal code. */
export async function addGuest(inviteId: string, name: string, answer: Answer | 'invited', plusOnes = 0): Promise<string> {
  const sb = await client();
  const hash = Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
  const code = newCode();
  const { error } = await sb.from('invite_rsvps').insert({
    invite_id: inviteId,
    name: name.trim().slice(0, 60),
    answer,
    plus_ones: Math.max(0, Math.min(10, plusOnes)),
    added_by_host: true,
    approval: 'approved',
    personal_code: code,
    // Nobody holds an edit token for this row: the guest opens it with their personal link.
    edit_token_hash: hash,
    voter_key: `host-${newCode(20)}`,
  });
  if (error) throw error;
  return code;
}

/** The guest's personal link code, made the first time the host asks for it. */
export async function personalCodeFor(rsvp: Pick<Rsvp, 'id' | 'personalCode'>): Promise<string> {
  if (rsvp.personalCode) return rsvp.personalCode;
  const sb = await client();
  const code = newCode();
  const { error } = await sb.from('invite_rsvps').update({ personal_code: code }).eq('id', rsvp.id);
  if (error) throw error;
  return code;
}

export type Note = { id: string; body: string; kind: string; authorName: string; createdAt: string };

/** A note to everyone on the invite. It shows on the invite in the browser and in the app, and guests get a push. */
export async function postNote(inviteId: string, body: string, kind: 'note' | 'changed' | 'canceled' | 'restored' = 'note', authorName = ''): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('invite_notes').insert({ invite_id: inviteId, body: body.trim().slice(0, 500), kind, author_name: authorName.trim().slice(0, 60) });
  if (error) throw error;
  await notifyGuests({ invite_id: inviteId, kind, text: body });
}

type NotifyKind = 'note' | 'changed' | 'canceled' | 'restored' | 'approved' | 'answer' | 'removed';

/** Tells guests by push (invite-notify). Never fails the host's action: a missed push is fine. */
async function notifyGuests(body: { kind: NotifyKind; invite_id?: string; rsvp_id?: string; text?: string }): Promise<void> {
  try {
    const sb = await client();
    await sb.functions.invoke('invite-notify', { body });
  } catch {
    // The guest still sees it on the invite.
  }
}

/** Saves this phone's push token on the host's invite, so the host hears when guests answer or claim. */
export async function saveHostPushToken(inviteId: string, token: string): Promise<void> {
  const sb = await client();
  await sb.from('invites').update({ host_push_token: token }).eq('id', inviteId);
}

export async function listNotes(inviteId: string): Promise<Note[]> {
  const sb = await client();
  const { data } = await sb.from('invite_notes').select('id,body,kind,author_name,created_at').eq('invite_id', inviteId).order('created_at', { ascending: false }).limit(30);
  return (data ?? []).map((n) => ({ id: n.id, body: n.body, kind: n.kind, authorName: n.author_name, createdAt: n.created_at }));
}

export async function deleteNote(noteId: string): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('invite_notes').delete().eq('id', noteId);
  if (error) throw error;
}

/** Kept for the older screens: a note from the host. */
export const postUpdate = (inviteId: string, body: string) => postNote(inviteId, body, 'note');

export type Cohost = { id: string; rsvpId: string | null; name: string; claimCode: string; joined: boolean };

export async function listCohosts(inviteId: string): Promise<Cohost[]> {
  const sb = await client();
  const { data } = await sb.from('invite_cohosts').select('id,rsvp_id,name,claim_code,user_id').eq('invite_id', inviteId).order('created_at');
  return (data ?? []).map((c) => ({ id: c.id, rsvpId: c.rsvp_id, name: c.name, claimCode: c.claim_code, joined: !!c.user_id }));
}

/** Makes a guest who answered a cohost (up to 5). They open the cohost link in the app to start. */
export async function addCohost(inviteId: string, rsvp: Pick<Rsvp, 'id' | 'name'>): Promise<Cohost> {
  const sb = await client();
  const { data, error } = await sb.from('invite_cohosts').insert({ invite_id: inviteId, rsvp_id: rsvp.id, name: rsvp.name.slice(0, 60) }).select('id,rsvp_id,name,claim_code,user_id').single();
  if (error) throw new Error(/5 cohosts/.test(error.message) ? 'An invite can have up to 5 cohosts.' : error.message);
  return { id: data.id, rsvpId: data.rsvp_id, name: data.name, claimCode: data.claim_code, joined: !!data.user_id };
}

export async function removeCohost(cohostId: string): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('invite_cohosts').delete().eq('id', cohostId);
  if (error) throw error;
}

/** The cohost link: opens in the app, which ties the signed-in account to the cohost row. */
export const cohostLink = (code: string) => `drinkpicks://cohost/${encodeURIComponent(code)}`;

export async function claimCohost(code: string): Promise<string> {
  const sb = await client();
  const { data, error } = await sb.rpc('claim_cohost', { p_code: code });
  if (error) throw new Error(error.message);
  return data as string;
}

/** A cohost changes the details they're allowed to: name, time, place and description. */
export async function cohostUpdate(inviteId: string, d: InviteDraft): Promise<void> {
  const sb = await client();
  const { error } = await sb.rpc('cohost_update_invite', {
    p_invite: inviteId,
    p: {
      title: d.title.trim().slice(0, 80),
      starts_at: d.startsAt,
      ends_at: d.allDay ? null : d.endsAt,
      all_day: d.allDay,
      time_zone: d.timeZone,
      place_name: d.placeName.trim().slice(0, 80),
      place_label: d.placeLabel.trim().slice(0, 80) || null,
      address: d.address.trim().slice(0, 200) || null,
      description: d.description.trim().slice(0, 600),
    },
  });
  if (error) throw error;
}

/** The registry as the host sees it: who claimed each bottle, and which store buttons were tapped. */
export async function hostRegistry(inviteId: string): Promise<HostRegistry> {
  const sb = await client();
  const [items, claims, clicks] = await Promise.all([
    sb.from('registry_items').select('id,local_item_id,name,qty_needed,qty_host_has,status,suggested_by,position').eq('invite_id', inviteId).order('position'),
    sb.from('registry_claims').select('item_id,name,created_at').eq('invite_id', inviteId).order('created_at'),
    sb.from('store_clicks').select('item_id,store').eq('invite_id', inviteId).limit(2000),
  ]);
  const listed = (items.data ?? []).filter((i) => i.status === 'listed');
  const out: HostRegistryItem[] = listed.map((i) => {
    const mine = (claims.data ?? []).filter((c) => c.item_id === i.id).map((c) => ({ name: c.name as string, at: c.created_at as string }));
    const taps = (clicks.data ?? []).filter((c) => c.item_id === i.id);
    const need = i.qty_needed as number;
    const has = i.qty_host_has as number;
    return {
      id: i.id,
      localItemId: i.local_item_id,
      name: i.name,
      need,
      hostHas: has,
      claims: mine,
      stores: { totalwine: taps.filter((c) => c.store === 'totalwine').length, specs: taps.filter((c) => c.store === 'specs').length },
      open: Math.max(0, need - has - mine.length),
    };
  });
  const total = out.reduce((n, i) => n + i.need, 0);
  const covered = out.reduce((n, i) => n + Math.min(i.need, i.hostHas + i.claims.length), 0);
  const suggestions = (items.data ?? []).filter((i) => i.status === 'suggested').map((i) => ({ id: i.id as string, name: i.name as string, by: (i.suggested_by as string) ?? '' }));
  return { items: out, suggestions, total, covered };
}

/** Puts a guest's idea on the registry (1 needed). */
export async function acceptSuggestion(itemId: string): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('registry_items').update({ status: 'listed', qty_needed: 1 }).eq('id', itemId);
  if (error) throw error;
}

export async function dropSuggestion(itemId: string): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('registry_items').delete().eq('id', itemId);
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
  const bytes = await photoBytes(uri);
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

/** The first send makes a draft live. A canceled invite stays canceled. */
export async function publishInvite(inviteId: string): Promise<void> {
  const sb = await client();
  const { error } = await sb.from('invites').update({ status: 'active' }).eq('id', inviteId).eq('status', 'draft');
  if (error) throw error;
}

/** "Subject" and body for an email invite from the host's own mail app. */
export function inviteEmail(d: Pick<InviteDraft, 'title' | 'startsAt'>, link: string, host: string): { subject: string; body: string } {
  return { subject: `${host ? `${host} invited you: ` : "You're invited: "}${d.title}`, body: `${inviteLine(d)}\n\nAnswer here: ${link}\n\nPlease drink responsibly.` };
}
