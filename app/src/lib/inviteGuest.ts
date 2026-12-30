// A guest opening an invite inside the app: drinkpicks://invite/{token}?claim={item}&e={edit}&g={personal}
// Same edge functions as the web page: no sign-in needed. The edit token that lets this phone change
// its answer is kept on the phone only. When the web page sends a guest here it passes their edit token
// (e=) or personal link code (g=) along, so the app is the same guest and not a second one.
// Drinkpicks never sells alcohol: a claim only says "I'll buy this one at the store and bring it".
import { SecureKV as Storage } from '@/lib/secure-kv';
import { deviceKey } from './community';
import type { Answer, Bringing } from './invites';
import type { DrinkPref } from './drink-prefs';
import { currentPushToken, enablePush } from './push';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const TOKEN_RE = /^[0-9a-f]{32}$/;
export const ITEM_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EDIT_RE = /^[A-Za-z0-9_-]{40,64}$/;
const PERSONAL_RE = /^[A-Za-z0-9_-]{20,40}$/;

export type GuestAnswer = Answer | 'invited';
export type Store = 'totalwine' | 'specs';

export type RegistryItem = {
  id: string;
  name: string;
  category: string | null;
  image_url: string | null;
  need: number;
  host_has: number;
  claimed: number;
  open: number;
  mine: number;
  votes: number;
  voted: boolean;
  claimers: string[];
};
export type Registry = {
  items: RegistryItem[];
  suggestions: { id: string; name: string; by: string; votes: number; voted: boolean }[];
  total: number;
  covered: number;
};

export type PickedStore = {
  name: string;
  address: string | null;
  city: string | null;
  zip: string | null;
  phone: string | null;
  pickup_note: string | null;
  lat: number | null;
  lon: number | null;
  ready_at: string | null;
  pickup_by: string | null;
  status: 'new' | 'accepted' | 'ready' | 'completed';
  prices: Record<string, number>;
};

export type GuestView = {
  invite: {
    status: 'active' | 'canceled';
    replies_paused: boolean;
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
    has_address: boolean;
    forecast: { temp: number; unit: string; short: string } | null;
    description: string;
    cover_kind: 'party' | 'bar' | 'classic' | 'upload' | 'color' | 'emoji';
    cover_value: string | null;
    cover_url: string | null;
    cover_alt: string | null;
    extra_guests_max: number;
    ask_kids: boolean;
    approve_guests: boolean;
    playlist: { url: string; title: string; collab: boolean } | null;
    chip_in_links: { app: string; handle: string }[];
  };
  counts: { going: number; maybe: number; cant: number };
  guests: { name: string; ini: string; answer: GuestAnswer; note: string | null; plus: number; avatar: string | null }[];
  registry: Registry | null;
  /** The store the host picked, for guests who are in. Prices are cents per bottle, by registry item. */
  store?: PickedStore | null;
  notes: { body: string; kind: string; author_name: string; created_at: string }[];
  me: {
    name: string;
    answer: GuestAnswer;
    approval: 'approved' | 'pending' | 'denied';
    plus_ones: number;
    kids: number;
    bringing: Bringing;
    drinks?: string[];
    note: string | null;
    email: string | null;
    host_changed_at: string | null;
    can_invite_others?: boolean;
  } | null;
  need_email?: boolean;
};

export class InviteError extends Error {
  constructor(
    message: string,
    public status: number,
    public body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

const editKey = (token: string) => `invite_edit_${token}`;
const personalKey = (token: string) => `invite_g_${token}`;

type Fn = 'invite-public' | 'rsvp-submit' | 'registry-claim' | 'store-click';

async function call<T>(fn: Fn, body: Record<string, unknown>): Promise<T> {
  if (!url || !anonKey) throw new InviteError('Invites are not set up in this build.', 0);
  const res = await fetch(`${url}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new InviteError(json.error ?? 'Something went wrong. Try again.', res.status, json as Record<string, unknown>);
  return json;
}

async function base(token: string) {
  return {
    token,
    voter_key: await deviceKey(),
    edit_token: (await Storage.getItem(editKey(token))) ?? undefined,
    personal: (await Storage.getItem(personalKey(token))) ?? undefined,
  };
}

/** Keeps who this guest is, from a link the web page handed over, so the app answers as the same guest. */
export async function adoptGuest(token: string, ids: { edit?: string | null; personal?: string | null }): Promise<void> {
  if (!TOKEN_RE.test(token)) return;
  if (ids.edit && EDIT_RE.test(ids.edit)) await Storage.setItem(editKey(token), ids.edit);
  if (ids.personal && PERSONAL_RE.test(ids.personal)) await Storage.setItem(personalKey(token), ids.personal);
}

export type Attending = { token: string; title: string; startsAt: string; host: string; canceled: boolean };
const ATTENDING_KEY = 'invites_attending';

/** Invites this phone opened as a guest, newest party first, for the Events home's Attending. */
export async function listAttending(): Promise<Attending[]> {
  try {
    const list = JSON.parse((await Storage.getItem(ATTENDING_KEY)) ?? '[]') as Attending[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function remember(token: string, v: GuestView) {
  if (!v.invite?.title) return;
  const rest = (await listAttending()).filter((a) => a.token !== token);
  const next = [{ token, title: v.invite.title, startsAt: v.invite.starts_at, host: v.invite.host_name, canceled: v.invite.status === 'canceled' }, ...rest]
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
    .slice(0, 50);
  await Storage.setItem(ATTENDING_KEY, JSON.stringify(next));
}

export async function forgetAttending(token: string): Promise<void> {
  await Storage.setItem(ATTENDING_KEY, JSON.stringify((await listAttending()).filter((a) => a.token !== token)));
}

export async function openInvite(token: string): Promise<GuestView> {
  const v = await call<GuestView>('invite-public', await base(token));
  await remember(token, v).catch(() => {});
  return v;
}

export type AnswerInput = { name: string; answer: Answer; plusOnes: number; kids: number; bringing: Bringing; drinks: DrinkPref[]; note: string; email: string };

export async function answerInvite(token: string, a: AnswerInput): Promise<void> {
  const out = a.answer === 'cant';
  const r = await call<{ edit_token?: string }>('rsvp-submit', {
    ...(await base(token)),
    action: 'answer',
    name: a.name.trim(),
    answer: a.answer,
    plus_ones: out ? 0 : a.plusOnes,
    kids: out ? 0 : a.kids,
    bringing: out ? 'none' : a.bringing,
    drinks: out ? [] : a.drinks,
    note: a.note.trim(),
    email: a.email.trim().toLowerCase(),
    // Already allowed on this phone: the host's notes and changes reach this guest too.
    push_token: (await currentPushToken()) ?? undefined,
  });
  if (r.edit_token) await Storage.setItem(editKey(token), r.edit_token);
}

/**
 * After a guest answers Going or Maybe: ask once to hear about notes, changes and the party being canceled.
 * Returns true when this phone will get pushes for this invite.
 */
export async function followInvite(token: string): Promise<boolean> {
  const push = await enablePush();
  if (!push) return false;
  await call('rsvp-submit', { ...(await base(token)), action: 'push', push_token: push });
  return true;
}

/** Takes this guest off the invite. Their bottles go back on the registry. */
/** Report this invite to the Drinkpicks team. Works without an account. */
export async function reportInvite(token: string, reason: string, note: string): Promise<void> {
  await call('rsvp-submit', { ...(await base(token)), action: 'report', reason, note: note.trim() });
}

export async function leaveInvite(token: string): Promise<void> {
  await call('rsvp-submit', { ...(await base(token)), action: 'leave' });
  await Storage.removeItem(editKey(token));
  await Storage.removeItem(personalKey(token));
  await forgetAttending(token);
}

async function registry(token: string, action: 'claim' | 'unclaim' | 'vote' | 'suggest', extra: Record<string, unknown>): Promise<Registry> {
  const r = await call<{ registry: Registry }>('registry-claim', { ...(await base(token)), action, ...extra });
  return r.registry;
}

export const claimBottle = (token: string, itemId: string) => registry(token, 'claim', { item_id: itemId });
export const unclaimBottle = (token: string, itemId: string) => registry(token, 'unclaim', { item_id: itemId });
export const voteDrink = (token: string, itemId: string, on: boolean) => registry(token, 'vote', { item_id: itemId, on });
export const suggestDrink = (token: string, name: string) => registry(token, 'suggest', { name });

/** Counts the store tap for the host and gives back the store's search page for the bottle. */
export async function storeLink(token: string, store: Store, itemId: string): Promise<string> {
  const r = await call<{ url: string }>('store-click', { token, store, item_id: itemId, voter_key: await deviceKey() });
  return r.url;
}

export type InviteLink = { token: string; claim: string | null; edit: string | null; personal: string | null };

/** Reads an invite link (the web page's or the app's) and gives back what it points at. */
export function parseInviteLink(text: string): InviteLink | null {
  const m = text.match(/(?:\/i\/?\?(?:[^\s#]*&)?t=|drinkpicks:\/\/invite\/)([0-9a-f]{32})/i);
  if (!m) return null;
  const q = (name: string, re: RegExp) => {
    const v = text.match(new RegExp(`[?&]${name}=([^&#\\s]+)`))?.[1] ?? null;
    return v && re.test(decodeURIComponent(v)) ? decodeURIComponent(v) : null;
  };
  return { token: m[1].toLowerCase(), claim: q('claim', ITEM_RE), edit: q('e', EDIT_RE), personal: q('g', PERSONAL_RE) };
}
