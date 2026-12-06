// Shared household bar (round 3, item 34).
// People who live together keep one bar. Every phone keeps its own full copy (it works offline) and
// swaps changes with the household on the server: pull what others changed, then push our own.
// A change is noticed by its stamp (updated_at|deleted_at) differing from the last stamp swapped.
// When both phones changed the same bottle, the later edit wins.
// Shared: name, kind, size, pack, level, shelf, rating, notes, store, web photo. Never prices.
import type { Db } from '@/data/db';
import * as repo from '@/data/repos';
import { NeedsAccount } from './community';
import { bucketFor } from './levels';
import { supabase } from './supabase';

const HH_KEY = 'household_id';
const PULL_KEY = 'household_pulled_at';

export type Household = { id: string; name: string; joinCode: string; members: { userId: string; name: string; isMe: boolean }[] };

/** The bottle facts the household shares. */
export type SharedBottle = {
  name: string;
  category: string;
  catalogId: string | null;
  sizeMl: number | null;
  packSize: number | null;
  level: number;
  rating: number | null;
  notes: string | null;
  location: string | null;
  store: string | null;
  imageUrl: string | null;
  addedAt: string;
  updatedAt: string;
};

type BarRow = {
  id: string;
  catalog_id: string | null;
  name: string;
  category: string;
  size_ml: number | null;
  pack_size: number | null;
  level: number;
  rating: number | null;
  notes: string | null;
  location: string | null;
  bought_at_store: string | null;
  image_uri: string | null;
  is_sample: number;
  added_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export const stampOf = (r: Pick<BarRow, 'updated_at' | 'deleted_at'>) => `${r.updated_at}|${r.deleted_at ?? ''}`;

const clean = (s: string | null | undefined, n: number) => (s == null ? null : String(s).slice(0, n) || null);

/** A bar row as the household sees it. Local photos stay on the phone; only web photos go along. */
export function toShared(r: BarRow): SharedBottle {
  return {
    name: r.name.slice(0, 120),
    category: r.category.slice(0, 40),
    catalogId: clean(r.catalog_id, 80),
    sizeMl: r.size_ml,
    packSize: r.pack_size,
    level: Math.max(0, Math.min(1, r.level)),
    rating: r.rating,
    notes: clean(r.notes, 500),
    location: clean(r.location, 40),
    store: clean(r.bought_at_store, 80),
    imageUrl: r.image_uri && /^https:\/\//.test(r.image_uri) ? r.image_uri.slice(0, 400) : null,
    addedAt: r.added_at,
    updatedAt: r.updated_at,
  };
}

/** Reads a shared bottle from the server, ignoring anything malformed. Null when it can't be used. */
export function fromShared(d: unknown): SharedBottle | null {
  if (!d || typeof d !== 'object') return null;
  const o = d as Record<string, unknown>;
  const str = (v: unknown, n: number) => (typeof v === 'string' && v.trim() ? v.slice(0, n) : null);
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const name = str(o.name, 120);
  if (!name) return null;
  const now = new Date().toISOString();
  const img = str(o.imageUrl, 400);
  return {
    name,
    category: str(o.category, 40) ?? 'Other',
    catalogId: str(o.catalogId, 80),
    sizeMl: num(o.sizeMl),
    packSize: num(o.packSize),
    level: Math.max(0, Math.min(1, num(o.level) ?? 1)),
    rating: num(o.rating),
    notes: str(o.notes, 500),
    location: str(o.location, 40),
    store: str(o.store, 80),
    imageUrl: img && /^https:\/\//.test(img) ? img : null,
    addedAt: str(o.addedAt, 40) ?? now,
    updatedAt: str(o.updatedAt, 40) ?? now,
  };
}

const bucket = (level: number): string => bucketFor(level);

/** Puts a household bottle into this phone's bar. Keeps this phone's own price and friends switch. */
export async function applyShared(db: Db, itemId: string, d: SharedBottle | null, deleted: boolean): Promise<void> {
  const local = await db.first<BarRow>('SELECT * FROM bar_item WHERE id = ?', [itemId]);
  if (deleted) {
    if (local && !local.deleted_at) await db.run('UPDATE bar_item SET deleted_at = ? WHERE id = ?', [new Date().toISOString(), itemId]);
  } else if (d) {
    if (local) {
      await db.run(
        `UPDATE bar_item SET catalog_id = ?, name = ?, category = ?, size_ml = ?, pack_size = ?, level = ?, status = ?, rating = ?, notes = ?,
           location = ?, bought_at_store = ?, image_uri = COALESCE(?, image_uri), updated_at = ?, deleted_at = NULL WHERE id = ?`,
        [d.catalogId, d.name, d.category, d.sizeMl, d.packSize, d.level, bucket(d.level), d.rating, d.notes, d.location, d.store, d.imageUrl, d.updatedAt, itemId],
      );
    } else {
      await db.run(
        `INSERT INTO bar_item (id, catalog_id, name, category, size_ml, pack_size, level, status, rating, notes, location, bought_at_store, image_uri,
           visible_to_friends, is_sample, added_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`,
        [itemId, d.catalogId, d.name, d.category, d.sizeMl, d.packSize, d.level, bucket(d.level), d.rating, d.notes, d.location, d.store, d.imageUrl, d.addedAt, d.updatedAt],
      );
    }
  }
  const now = await db.first<BarRow>('SELECT updated_at, deleted_at FROM bar_item WHERE id = ?', [itemId]);
  if (now) await db.run('INSERT OR REPLACE INTO household_sync (item_id, stamp) VALUES (?, ?)', [itemId, stampOf(now)]);
}

/** Bottles changed on this phone since they were last swapped (samples never go). */
export async function localChanges(db: Db): Promise<BarRow[]> {
  return db.all<BarRow>(
    `SELECT b.* FROM bar_item b LEFT JOIN household_sync s ON s.item_id = b.id
      WHERE b.is_sample = 0 AND (s.stamp IS NULL OR s.stamp <> (b.updated_at || '|' || COALESCE(b.deleted_at, '')))
        AND NOT (s.stamp IS NULL AND b.deleted_at IS NOT NULL)
      LIMIT 500`,
  );
}

export async function myHouseholdId(db: Db): Promise<string | null> {
  return repo.kvGet(db, HH_KEY);
}

type Sb = NonNullable<ReturnType<typeof supabase>>;
async function signedIn(): Promise<{ sb: Sb; uid: string }> {
  const sb = supabase();
  if (!sb) throw new NeedsAccount();
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new NeedsAccount();
  return { sb, uid: data.session.user.id };
}

/** The household this account is in (from the server), or null. */
export async function getHousehold(): Promise<Household | null> {
  const { sb, uid } = await signedIn();
  const m = await sb.from('household_members').select('household_id').eq('user_id', uid).maybeSingle();
  if (m.error) throw m.error;
  if (!m.data) return null;
  const id = m.data.household_id as string;
  const [h, members] = await Promise.all([
    sb.from('households').select('id,name,join_code').eq('id', id).single(),
    sb.from('household_members').select('user_id,name,joined_at').eq('household_id', id).order('joined_at'),
  ]);
  if (h.error) throw h.error;
  return {
    id,
    name: h.data.name as string,
    joinCode: h.data.join_code as string,
    members: (members.data ?? []).map((x) => ({ userId: x.user_id as string, name: (x.name as string) || 'Someone', isMe: x.user_id === uid })),
  };
}

/** Starts a household and shares this phone's bar with it. */
export async function createHousehold(db: Db, name: string, memberName: string): Promise<string> {
  const { sb } = await signedIn();
  const { data, error } = await sb.rpc('create_household', { p_name: name, p_member_name: memberName });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { id: string; join_code: string };
  await startUsing(db, row.id);
  return row.join_code;
}

/** Joins with a code. This phone's bottles join the shared bar too. */
export async function joinHousehold(db: Db, code: string, memberName: string): Promise<void> {
  const { sb } = await signedIn();
  const { data, error } = await sb.rpc('join_household', { p_code: normalizeCode(code), p_member_name: memberName });
  if (error) throw new Error(joinErrorText(error.message));
  await startUsing(db, data as string);
}

async function startUsing(db: Db, id: string) {
  await repo.kvSet(db, HH_KEY, id);
  await repo.kvSet(db, PULL_KEY, null);
  // Every bottle on this phone is new to the household.
  await db.run('DELETE FROM household_sync');
}

/** Leaves the household. This phone keeps its copy of every bottle. */
export async function leaveHousehold(db: Db): Promise<void> {
  const { sb, uid } = await signedIn();
  const id = await myHouseholdId(db);
  if (id) {
    const { error } = await sb.from('household_members').delete().eq('household_id', id).eq('user_id', uid);
    if (error) throw error;
  }
  await forget(db);
}

async function forget(db: Db) {
  await repo.kvSet(db, HH_KEY, null);
  await repo.kvSet(db, PULL_KEY, null);
  await db.run('DELETE FROM household_sync');
}

/** A new join code; the old one stops working. */
export async function newJoinCode(): Promise<string> {
  const { sb } = await signedIn();
  const { data, error } = await sb.rpc('new_household_code');
  if (error) throw error;
  return data as string;
}

export async function renameHousehold(id: string, name: string): Promise<void> {
  const { sb } = await signedIn();
  const { error } = await sb.from('households').update({ name: name.trim().slice(0, 40) || 'Our bar' }).eq('id', id);
  if (error) throw error;
}

export const normalizeCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
export const householdLink = (code: string) => `drinkpicks://household/${encodeURIComponent(code)}`;
export const prettyCode = (c: string) => (c.length === 10 ? `${c.slice(0, 5)}-${c.slice(5)}` : c);

export function joinErrorText(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('did not work')) return 'That code did not work. Check it, or ask for a new one.';
  if (m.includes('full')) return 'This household is full (8 people).';
  if (m.includes('leave your household')) return 'You are in another household. Leave it first in Settings.';
  if (m.includes('too many')) return 'Too many tries. Try again in an hour.';
  if (m.includes('network') || m.includes('fetch')) return 'No connection. Try again when you are online.';
  return 'Could not join. Try again.';
}

/**
 * Swaps changes with the household: pull what others changed, then push this phone's changes.
 * Returns how many bottles changed on this phone (so the screen can refresh), or null when not in one.
 */
export async function syncHousehold(db: Db): Promise<{ pulled: number; pushed: number } | null> {
  const id = await myHouseholdId(db);
  if (!id) return null;
  const { sb, uid } = await signedIn();

  // Removed, or the household is gone: stop, keep the bottles.
  const still = await sb.from('household_members').select('household_id').eq('household_id', id).eq('user_id', uid).maybeSingle();
  if (still.error) throw still.error;
  if (!still.data) {
    await forget(db);
    return null;
  }

  let pulled = 0;
  const since = await repo.kvGet(db, PULL_KEY);
  for (let page = 0; page < 20; page++) {
    let q = sb.from('household_items').select('item_id,data,deleted,updated_at').eq('household_id', id).order('updated_at').limit(500);
    const from = (await repo.kvGet(db, PULL_KEY)) ?? since;
    if (from) q = q.gt('updated_at', from);
    const { data, error } = await q;
    if (error) throw error;
    if (!data?.length) break;
    const mine = new Map((await localChanges(db)).map((r) => [r.id, r]));
    await db.tx(async () => {
      for (const row of data) {
        const itemId = row.item_id as string;
        const d = fromShared(row.data);
        const pending = mine.get(itemId);
        // Both changed it: the later edit wins (ours gets pushed below).
        if (pending && d && pending.updated_at > d.updatedAt) continue;
        await applyShared(db, itemId, d, !!row.deleted);
        pulled++;
      }
      await repo.kvSet(db, PULL_KEY, data[data.length - 1].updated_at as string);
    });
    if (data.length < 500) break;
  }

  const changes = await localChanges(db);
  if (changes.length) {
    const rows = changes.map((r) => ({ household_id: id, item_id: r.id, data: toShared(r), deleted: !!r.deleted_at, updated_by: uid }));
    const { error } = await sb.from('household_items').upsert(rows, { onConflict: 'household_id,item_id' });
    if (error) throw error;
    await db.tx(async () => {
      for (const r of changes) await db.run('INSERT OR REPLACE INTO household_sync (item_id, stamp) VALUES (?, ?)', [r.id, stampOf(r)]);
    });
  }
  return { pulled, pushed: changes.length };
}
