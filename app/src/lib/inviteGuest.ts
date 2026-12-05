// A guest opening an invite inside the app (drinkpicks://invite/{token}).
// Same edge functions as the web page: no sign-in needed. The edit token that lets this phone
// change its answer is kept on the phone only.
import Storage from 'expo-sqlite/kv-store';
import { deviceKey } from './community';
import type { Answer, Bringing } from './invites';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const TOKEN_RE = /^[0-9a-f]{32}$/;

export type GuestView = {
  invite: {
    title: string;
    host_name: string;
    starts_at: string;
    ends_at: string | null;
    place_name: string;
    address: string | null;
    has_address: boolean;
    description: string;
    cover_kind: 'party' | 'bar' | 'classic' | 'upload';
    cover_url: string | null;
    plus_ones: number;
    playlist: { url: string; title: string } | null;
  };
  counts: { going: number; maybe: number };
  faces: { name: string; ini: string }[];
  drinks: { id: string; name: string; category: string | null; qty: number; unit: string | null; covered: boolean; votes: number; voted: boolean }[];
  messages: { body: string; created_at: string }[];
  me: { name: string; answer: Answer; plus_ones: number; bringing: Bringing; suggestion: string | null } | null;
};

export class InviteError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

const editKey = (token: string) => `invite_edit_${token}`;

async function call<T>(fn: 'invite-public' | 'rsvp-submit', body: Record<string, unknown>): Promise<T> {
  if (!url || !anonKey) throw new InviteError('Invites are not set up in this build.', 0);
  const res = await fetch(`${url}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${anonKey}` },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new InviteError(json.error ?? 'Something went wrong. Try again.', res.status);
  return json;
}

async function base(token: string) {
  return { token, voter_key: await deviceKey(), edit_token: (await Storage.getItem(editKey(token))) ?? undefined };
}

export async function openInvite(token: string): Promise<GuestView> {
  return call<GuestView>('invite-public', await base(token));
}

export async function answerInvite(
  token: string,
  a: { name: string; answer: Answer; plusOnes: number; bringing: Bringing; suggestion: string; note: string },
): Promise<void> {
  const cant = a.answer === 'cant';
  const r = await call<{ edit_token?: string }>('rsvp-submit', {
    ...(await base(token)),
    action: 'answer',
    name: a.name.trim(),
    answer: a.answer,
    plus_ones: cant ? 0 : a.plusOnes,
    bringing: cant ? 'none' : a.bringing,
    suggestion: cant ? '' : a.suggestion.trim(),
    note: a.note.trim(),
  });
  if (r.edit_token) await Storage.setItem(editKey(token), r.edit_token);
}

export async function voteDrink(token: string, itemId: string, on: boolean): Promise<void> {
  await call('rsvp-submit', { ...(await base(token)), action: 'vote_drink', item_id: itemId, on });
}
