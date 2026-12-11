// Community features that need the server: party share links, votes and recap ratings,
// public crowd lists, local trending and top hosts, plus report and block.
// All of them need an account (Supabase), except guests opening a share link on the web.
// No money and no prices anywhere (Texas / TABC). Votes and ratings use a random device key.
import { PromoError, promoProblem } from './no-promo';
import { SecureKV as Storage } from '@/lib/secure-kv';
import type { Party, PartyItem } from '@/data/types';
import type { Crowd } from './crowd';
import type { PartyKind } from './party-kinds';
import { randomString } from './random';
import { supabase } from './supabase';

export const REPORT_REASONS = [
  { id: 'abuse', label: 'Bullying or harassment' },
  { id: 'hate', label: 'Hate or slurs' },
  { id: 'sexual', label: 'Sexual content' },
  { id: 'underage', label: 'Someone under 21' },
  { id: 'unsafe_drinking', label: 'Pushes unsafe drinking' },
  { id: 'spam', label: 'Spam or ads' },
  { id: 'other', label: 'Something else' },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]['id'];

export class NeedsAccount extends Error {
  constructor() {
    super('Sign in to use this');
  }
}

async function client() {
  const sb = supabase();
  if (!sb) throw new NeedsAccount();
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new NeedsAccount();
  return { sb, userId: data.session.user.id };
}

export async function isSignedIn(): Promise<boolean> {
  const sb = supabase();
  if (!sb) return false;
  const { data } = await sb.auth.getSession();
  return !!data.session;
}

/** A random key for this phone, used for one vote / one rating per drink. Not linked to the account. */
export async function deviceKey(): Promise<string> {
  const k = await Storage.getItem('vote_key');
  if (k) return k;
  const s = randomString(32);
  await Storage.setItem('vote_key', s);
  return s;
}

export type ShareOptions = { hostName: string; city: string | null; isPublic: boolean; listTitle: string | null };

/**
 * Upload the party and its drink list, so the share link shows the current list.
 * Returns the remote id and the link token. Claimed-by names are not uploaded, only "covered".
 */
export async function shareParty(party: Party, items: PartyItem[], o: ShareOptions): Promise<{ id: string; token: string }> {
  if (promoProblem([party.title, o.listTitle, ...items.map((it) => it.name)])) throw new PromoError();
  const { sb } = await client();
  const { data, error } = await sb
    .from('shared_party')
    .upsert(
      {
        local_id: party.id,
        title: party.title.slice(0, 80),
        host_name: o.hostName.slice(0, 60),
        kind: party.kind,
        kind_label: party.kindLabel,
        crowd: party.crowd,
        city: o.city?.trim().slice(0, 60) || null,
        party_date: party.dateTime,
        guest_count: Math.max(1, Math.min(1000, party.guestCount || 1)),
        is_public: o.isPublic,
        list_title: o.isPublic ? o.listTitle?.trim().slice(0, 60) || null : null,
      },
      { onConflict: 'owner,local_id' },
    )
    .select('id, share_token')
    .single();
  if (error) throw error;
  const id = data.id as string;
  const del = await sb.from('shared_party_item').delete().eq('party_id', id);
  if (del.error) throw del.error;
  if (items.length) {
    const rows = items.slice(0, 100).map((it, i) => ({
      party_id: id, name: it.name.slice(0, 80), category: (it.category || 'Other').slice(0, 40),
      qty: Math.max(1, Math.min(999, it.qty || 1)), unit: it.unit?.slice(0, 20) ?? null, position: i, covered: it.source !== 'needed',
    }));
    const ins = await sb.from('shared_party_item').insert(rows);
    if (ins.error) throw ins.error;
  }
  return { id, token: data.share_token as string };
}

export async function stopSharing(remoteId: string): Promise<void> {
  const { sb } = await client();
  const { error } = await sb.from('shared_party').delete().eq('id', remoteId);
  if (error) throw error;
}

export type SharedItem = { id: string; name: string; category: string; qty: number; unit: string | null; covered: boolean; votes: number; my_vote: boolean; stars: number | null; ratings: number; my_stars: number | null };
export type SharedParty = { title: string; host_name: string; kind: PartyKind; kind_label: string | null; party_date: string | null; guest_count: number | null; items: SharedItem[] };

/** A shared party counts as over three hours after it starts: then guests rate instead of vote. */
export function isPartyOver(partyDate: string | null, now = Date.now()): boolean {
  if (!partyDate) return false;
  const t = Date.parse(partyDate);
  return Number.isFinite(t) && t < now - 3 * 3600 * 1000;
}

export async function getSharedParty(token: string): Promise<SharedParty | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data, error } = await sb.rpc('get_shared_party', { token, viewer_key: await deviceKey() });
  if (error) throw error;
  return (data as SharedParty | null) ?? null;
}

/** Vote for a drink on a shared party (or take the vote back). Returns the new count. */
export async function voteShared(token: string, itemId: string, up: boolean): Promise<number> {
  const sb = supabase();
  if (!sb) throw new NeedsAccount();
  const { data, error } = await sb.rpc('vote_shared_item', { token, item: itemId, voter_key: await deviceKey(), up });
  if (error) throw error;
  return Number(data ?? 0);
}

/** Report a shared party from its link. Works without an account (counted per device key). */
export async function reportSharedParty(token: string, reason: ReportReason, note?: string): Promise<void> {
  const sb = supabase();
  if (!sb) throw new NeedsAccount();
  const { error } = await sb.rpc('report_shared_party', { token, reporter_key: await deviceKey(), reason, note: note?.slice(0, 500) || null });
  if (error) throw error;
}

export async function rateShared(token: string, itemId: string, stars: number): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  const { error } = await sb.rpc('rate_shared_item', { token, item: itemId, rater_key: await deviceKey(), stars });
  if (error) throw error;
}

export type PublicList = { id: string; owner: string; list_title: string; kind: PartyKind; kind_label: string | null; crowd: Crowd | null; city: string | null; host_name: string; copies: number; items: { name: string; category: string; qty: number; unit: string | null }[]; votes: number; is_mine: boolean };

export async function browseLists(city: string | null, kind: PartyKind | null): Promise<PublicList[]> {
  const { sb } = await client();
  const { data, error } = await sb.rpc('browse_public_lists', { city_filter: city?.trim() || null, kind_filter: kind, max_rows: 40 });
  if (error) throw error;
  return (data ?? []) as PublicList[];
}

export async function copyList(id: string): Promise<{ kind: PartyKind; kind_label: string | null; crowd: Crowd | null; title: string; items: PublicList['items'] }> {
  const { sb } = await client();
  const { data, error } = await sb.rpc('copy_public_list', { list: id });
  if (error) throw error;
  return data;
}

export async function trending(city: string): Promise<{ drinks: { drink: string; score: number; avg_stars: number | null }[]; hosts: { host_name: string; lists: number; copies: number }[] }> {
  const { sb } = await client();
  const [d, h] = await Promise.all([sb.rpc('trending_drinks', { city_name: city, days: 7, max_rows: 10 }), sb.rpc('top_hosts', { city_name: city, max_rows: 5 })]);
  if (d.error) throw d.error;
  if (h.error) throw h.error;
  return { drinks: d.data ?? [], hosts: h.data ?? [] };
}

/** Anonymous: drink names with the party type, crowd and city only. Never names of people. */
export async function recordPlanned(drinks: string[], kind: PartyKind, crowd: Crowd | null, city: string | null, guests: number): Promise<void> {
  try {
    const { sb } = await client();
    await sb.rpc('record_drink_signals', { drinks: drinks.slice(0, 20), event: 'planned', kind, crowd, city, guests });
  } catch {
    // signed out or offline: skip, it is only for trending
  }
}

export async function report(kind: 'party' | 'list' | 'user' | 'invite' | 'guest', targetId: string, reason: ReportReason, note?: string): Promise<void> {
  const { sb, userId } = await client();
  const { error } = await sb.from('content_report').insert({ reporter: userId, target_kind: kind, target_id: targetId, reason, note: note?.slice(0, 500) || null });
  // Reporting the same thing twice is fine.
  if (error && error.code !== '23505') throw error;
}

export async function blockUser(userId: string): Promise<void> {
  const { sb, userId: me } = await client();
  if (userId === me) return;
  const { error } = await sb.from('user_block').insert({ blocker: me, blocked: userId });
  if (error && error.code !== '23505') throw error;
}

export async function unblockUser(userId: string): Promise<void> {
  const { sb, userId: me } = await client();
  const { error } = await sb.from('user_block').delete().eq('blocker', me).eq('blocked', userId);
  if (error) throw error;
}

// ---------------------------------------------------------------- report review (app owner only)
// The server checks the admin list on every call. Hiding the Settings row is only for looks.

export type OpenReport = {
  target_kind: 'list' | 'user' | 'invite' | 'guest';
  target_id: string;
  reports: number;
  reasons: ReportReason[];
  notes: string[];
  first_at: string;
  title: string;
  host_name: string;
  preview: string;
  hidden: boolean;
};

export async function amIAdmin(): Promise<boolean> {
  try {
    const { sb } = await client();
    const { data, error } = await sb.rpc('am_i_admin');
    return !error && data === true;
  } catch {
    return false;
  }
}

export async function openReports(): Promise<OpenReport[]> {
  const { sb } = await client();
  const { data, error } = await sb.rpc('admin_open_reports');
  if (error) throw error;
  return (data ?? []) as OpenReport[];
}

export async function resolveReport(r: Pick<OpenReport, 'target_kind' | 'target_id'>, action: 'hide' | 'dismiss'): Promise<void> {
  const { sb } = await client();
  const { error } = await sb.rpc('admin_resolve_report', { p_kind: r.target_kind, p_target: r.target_id, p_action: action });
  if (error) throw error;
}
