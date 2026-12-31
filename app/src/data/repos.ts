import { newId, nowIso } from '@/lib/id';
import { isCrowd, type Crowd } from '@/lib/crowd';
import { bucketFor, clampLevel, leftOf, needsRestock } from '@/lib/levels';
import { isPartyKind, type PartyKind } from '@/lib/party-kinds';
import type { Db } from './db';
import { productPhotoFor } from './product-photos';
import type {
  BarItem, CatalogBottle, Friend, FriendBottle, FriendGroup, HandoffEntry, HiddenContent, HiddenKind, ItemSource, LevelReading, NewBarItem, Party,
  PartyExtra, PartyGuest, PartyItem, PartySuggestion, PayApp, Profile, ReadingSource, RestockItem, Rsvp, ScanLog, Store,
  TastingScore, Visibility, WishlistItem,
} from './types';

type Row = Record<string, any>;
const b = (v: unknown) => v === 1 || v === true;
const i = (v: boolean) => (v ? 1 : 0);
const json = <T,>(s: string | null | undefined, fallback: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : fallback;
  } catch {
    return fallback;
  }
};

/* ---------------- profile ---------------- */
const PROFILE_ID = 'me';
const toProfile = (r: Row): Profile => ({
  id: r.id,
  name: r.name,
  ageConfirmedAt: r.age_confirmed_at,
  onboarded: b(r.onboarded),
  weekendCheckOn: b(r.weekend_check_on),
  weekendCheckDay: r.weekend_check_day,
  weekendCheckTime: r.weekend_check_time,
  soundOn: b(r.sound_on),
  hapticsOn: b(r.haptics_on),
  visibility: r.visibility as Visibility,
  venmoHandle: r.venmo_handle,
  cashappHandle: r.cashapp_handle,
  zelleHandle: r.zelle_handle ?? null,
  city: r.city ?? null,
  termsAcceptedAt: r.terms_accepted_at ?? null,
  createdAt: r.created_at,
});

export async function getProfile(db: Db): Promise<Profile> {
  let r = await db.first<Row>('SELECT * FROM profile WHERE id = ?', [PROFILE_ID]);
  if (!r) {
    await db.run('INSERT INTO profile (id, created_at) VALUES (?, ?)', [PROFILE_ID, nowIso()]);
    r = await db.first<Row>('SELECT * FROM profile WHERE id = ?', [PROFILE_ID]);
  }
  return toProfile(r!);
}

const profileCols: Record<keyof Omit<Profile, 'id' | 'createdAt'>, string> = {
  name: 'name', ageConfirmedAt: 'age_confirmed_at', onboarded: 'onboarded', weekendCheckOn: 'weekend_check_on',
  weekendCheckDay: 'weekend_check_day', weekendCheckTime: 'weekend_check_time', soundOn: 'sound_on', hapticsOn: 'haptics_on',
  visibility: 'visibility', venmoHandle: 'venmo_handle', cashappHandle: 'cashapp_handle', zelleHandle: 'zelle_handle', city: 'city', termsAcceptedAt: 'terms_accepted_at',
};

export async function updateProfile(db: Db, patch: Partial<Omit<Profile, 'id' | 'createdAt'>>): Promise<Profile> {
  await getProfile(db);
  const sets: string[] = [];
  const vals: (string | number | null)[] = [];
  for (const [k, v] of Object.entries(patch)) {
    const col = profileCols[k as keyof typeof profileCols];
    if (!col || v === undefined) continue;
    sets.push(`${col} = ?`);
    vals.push(typeof v === 'boolean' ? i(v) : (v as string | number | null));
  }
  if (sets.length) await db.run(`UPDATE profile SET ${sets.join(', ')} WHERE id = ?`, [...vals, PROFILE_ID]);
  return getProfile(db);
}

/* ---------------- bar ---------------- */
const toBarItem = (r: Row): BarItem => ({
  id: r.id,
  catalogId: r.catalog_id,
  name: r.name,
  category: r.category,
  sizeMl: r.size_ml,
  packSize: r.pack_size ?? null,
  level: r.level,
  status: bucketFor(r.level),
  boughtAtStore: r.bought_at_store,
  pricePaid: r.price_paid,
  imageUri: r.image_uri,
  rating: r.rating,
  notes: r.notes,
  visibleToFriends: b(r.visible_to_friends),
  isSample: b(r.is_sample),
  addedAt: r.added_at,
  updatedAt: r.updated_at,
  location: r.location ?? null,
});

export async function listBar(db: Db): Promise<BarItem[]> {
  const rows = await db.all<Row>('SELECT * FROM bar_item WHERE deleted_at IS NULL ORDER BY added_at ASC, rowid ASC');
  return rows.map(toBarItem);
}

export async function getBarItem(db: Db, id: string): Promise<BarItem | null> {
  const r = await db.first<Row>('SELECT * FROM bar_item WHERE id = ? AND deleted_at IS NULL', [id]);
  return r ? toBarItem(r) : null;
}

export async function addReading(db: Db, barItemId: string, level: number, source: ReadingSource, at = nowIso()) {
  await db.run('INSERT INTO level_reading (id, bar_item_id, level, source, created_at) VALUES (?, ?, ?, ?, ?)', [newId(), barItemId, clampLevel(level), source, at]);
}

export async function addBarItem(db: Db, input: NewBarItem, at = nowIso()): Promise<BarItem> {
  const id = newId();
  const level = clampLevel(input.level ?? 1);
  await db.run(
    `INSERT INTO bar_item (id, catalog_id, name, category, size_ml, pack_size, level, status, bought_at_store, price_paid, image_uri, visible_to_friends, is_sample, added_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, input.catalogId ?? null, input.name.trim(), input.category, input.sizeMl ?? null, input.packSize ?? null, level, bucketFor(level), input.boughtAtStore ?? null,
      input.pricePaid ?? null, input.imageUri ?? null, i(input.visibleToFriends ?? true), i(!!input.isSample), at, at],
  );
  await addReading(db, id, level, 'tap', at);
  return (await getBarItem(db, id))!;
}

export type BarPatch = Partial<Pick<BarItem, 'name' | 'category' | 'sizeMl' | 'packSize' | 'boughtAtStore' | 'pricePaid' | 'imageUri' | 'rating' | 'notes' | 'visibleToFriends' | 'location'>>;
const barCols: Record<keyof BarPatch, string> = {
  name: 'name', category: 'category', sizeMl: 'size_ml', boughtAtStore: 'bought_at_store', pricePaid: 'price_paid',
  imageUri: 'image_uri', packSize: 'pack_size', rating: 'rating', notes: 'notes', visibleToFriends: 'visible_to_friends', location: 'location',
};

export async function updateBarItem(db: Db, id: string, patch: BarPatch): Promise<void> {
  const sets: string[] = [];
  const vals: (string | number | null)[] = [];
  for (const [k, v] of Object.entries(patch)) {
    const col = barCols[k as keyof BarPatch];
    if (!col || v === undefined) continue;
    sets.push(`${col} = ?`);
    vals.push(typeof v === 'boolean' ? i(v) : (v as string | number | null));
  }
  if (!sets.length) return;
  await db.run(`UPDATE bar_item SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`, [...vals, nowIso(), id]);
}

/** Change a bottle's level and record it in the level history. */
export async function setLevel(db: Db, id: string, level: number, source: ReadingSource = 'tap', at = nowIso()): Promise<void> {
  const l = clampLevel(level);
  await db.run('UPDATE bar_item SET level = ?, status = ?, updated_at = ? WHERE id = ?', [l, bucketFor(l), at, id]);
  await addReading(db, id, l, source, at);
}

/** More beer, seltzer or cider: what is left plus the new ones is the new full count. 4 left and a 12-pack is 16. */
export async function addToPack(db: Db, id: string, more: number): Promise<void> {
  const [row] = await db.all<Row>('SELECT level, pack_size FROM bar_item WHERE id = ?', [id]);
  if (!row?.pack_size) return;
  const total = Math.min(999, leftOf(row.level, row.pack_size) + Math.max(1, Math.round(more)));
  await db.run('UPDATE bar_item SET pack_size = ? WHERE id = ?', [total, id]);
  await setLevel(db, id, 1, 'tap');
}

export async function deleteBarItem(db: Db, id: string): Promise<void> {
  await db.run('UPDATE bar_item SET deleted_at = ? WHERE id = ?', [nowIso(), id]);
  await db.run('DELETE FROM restock_list_item WHERE bar_item_id = ?', [id]);
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export async function findBarItemByName(db: Db, name: string): Promise<BarItem | null> {
  const all = await listBar(db);
  const n = norm(name);
  return all.find((x) => norm(x.name) === n) ?? null;
}

/** Add a scanned bottle, or update the level of a bottle you already have (no duplicates). */
export async function upsertScanned(db: Db, input: NewBarItem): Promise<{ item: BarItem; updated: boolean }> {
  const existing = await findBarItemByName(db, input.name);
  if (existing) {
    await setLevel(db, existing.id, input.level ?? existing.level, 'scan');
    return { item: (await getBarItem(db, existing.id))!, updated: true };
  }
  const item = await addBarItem(db, input);
  await db.run("UPDATE level_reading SET source = 'scan' WHERE bar_item_id = ?", [item.id]);
  return { item, updated: false };
}

export async function lastBarUpdate(db: Db): Promise<string | null> {
  const r = await db.first<{ t: string | null }>('SELECT MAX(created_at) AS t FROM level_reading');
  return r?.t ?? null;
}

export async function listReadings(db: Db, barItemId?: string): Promise<LevelReading[]> {
  const rows = barItemId
    ? await db.all<Row>('SELECT * FROM level_reading WHERE bar_item_id = ? ORDER BY created_at ASC', [barItemId])
    : await db.all<Row>('SELECT * FROM level_reading ORDER BY created_at ASC');
  return rows.map((r) => ({ id: r.id, barItemId: r.bar_item_id, level: r.level, source: r.source, createdAt: r.created_at }));
}

/* ---------------- catalog ---------------- */
// The product photo wins over the kind's bundled photo. Read at runtime, so phones with an older catalog get it too.
const toCatalog = (r: Row): CatalogBottle => ({ id: r.id, name: r.name, brand: r.brand, category: r.category, defaultSizeMl: r.default_size_ml, barcode: r.barcode, image: productPhotoFor(r.name) ?? r.image });

export async function seedCatalog(db: Db, items: Omit<CatalogBottle, 'id'>[]): Promise<void> {
  // Adds bottles the phone doesn't have yet. Existing rows keep their ids, so bar items stay linked.
  const have = new Set((await db.all<{ name: string }>('SELECT name FROM catalog_bottle')).map((r) => r.name));
  const missing = items.filter((c) => !have.has(c.name));
  if (!missing.length) return;
  await db.tx(async () => {
    for (const c of missing) {
      await db.run('INSERT INTO catalog_bottle (id, name, brand, category, default_size_ml, barcode, image) VALUES (?, ?, ?, ?, ?, ?, ?)', [
        newId(), c.name, c.brand, c.category, c.defaultSizeMl, c.barcode, c.image,
      ]);
    }
  });
}

export async function searchCatalog(db: Db, q: string, limit = 20): Promise<CatalogBottle[]> {
  const words = norm(q).split(' ').filter(Boolean);
  const all = (await db.all<Row>('SELECT * FROM catalog_bottle ORDER BY name')).map(toCatalog);
  if (!words.length) return all.slice(0, limit);
  return all
    .filter((c) => {
      const hay = norm(`${c.name} ${c.brand ?? ''} ${c.category}`);
      return words.every((w) => hay.includes(w));
    })
    .slice(0, limit);
}

export async function catalogByBarcode(db: Db, code: string): Promise<CatalogBottle | null> {
  const r = await db.first<Row>('SELECT * FROM catalog_bottle WHERE barcode = ?', [code]);
  return r ? toCatalog(r) : null;
}

/* ---------------- wishlist ---------------- */
const toWish = (r: Row): WishlistItem => ({ id: r.id, name: r.name, category: r.category, imageUri: r.image_uri, fromFriendId: r.from_friend_id, createdAt: r.created_at, hunting: b(r.hunting), huntNote: r.hunt_note ?? null });

export async function listWishlist(db: Db): Promise<WishlistItem[]> {
  return (await db.all<Row>('SELECT * FROM wishlist_item ORDER BY created_at DESC, rowid DESC')).map(toWish);
}

export async function toggleWish(db: Db, w: { name: string; category?: string | null; imageUri?: string | null; fromFriendId?: string | null }): Promise<boolean> {
  const existing = await db.first<Row>('SELECT id FROM wishlist_item WHERE name = ?', [w.name]);
  if (existing) {
    await db.run('DELETE FROM wishlist_item WHERE id = ?', [existing.id]);
    return false;
  }
  await db.run('INSERT INTO wishlist_item (id, name, category, image_uri, from_friend_id, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
    newId(), w.name, w.category ?? null, w.imageUri ?? null, w.fromFriendId ?? null, nowIso(),
  ]);
  return true;
}

/** Marks a wishlist bottle as one to hunt for (hard to find), with the person's own note. */
export async function setHunt(db: Db, id: string, hunting: boolean, note?: string | null) {
  if (note === undefined) await db.run('UPDATE wishlist_item SET hunting = ? WHERE id = ?', [hunting ? 1 : 0, id]);
  else await db.run('UPDATE wishlist_item SET hunting = ?, hunt_note = ? WHERE id = ?', [hunting ? 1 : 0, note?.trim().slice(0, 300) || null, id]);
}

/** Adds a bottle straight to the hunt list, or marks the one already on the wishlist. */
export async function addHunt(db: Db, name: string, category: string | null = null): Promise<string> {
  const clean = name.trim().slice(0, 80);
  const existing = await db.first<Row>('SELECT id FROM wishlist_item WHERE name = ?', [clean]);
  if (existing) {
    await db.run('UPDATE wishlist_item SET hunting = 1 WHERE id = ?', [existing.id]);
    return existing.id;
  }
  const id = newId();
  await db.run('INSERT INTO wishlist_item (id, name, category, image_uri, from_friend_id, created_at, hunting) VALUES (?, ?, ?, NULL, NULL, ?, 1)', [id, clean, category, nowIso()]);
  return id;
}

export async function removeWish(db: Db, id: string) {
  await db.run('DELETE FROM wishlist_item WHERE id = ?', [id]);
}

/* ---------------- friends ---------------- */
const toFriend = (r: Row): Friend => ({
  id: r.id, name: r.name, initials: r.initials, color: r.color, bar: json<FriendBottle[]>(r.bar_json, []), partyCount: r.party_count,
  isSample: b(r.is_sample), createdAt: r.created_at,
});

export async function listFriends(db: Db): Promise<Friend[]> {
  return (await db.all<Row>('SELECT * FROM friend ORDER BY created_at ASC, rowid ASC')).map(toFriend);
}
export async function getFriend(db: Db, id: string): Promise<Friend | null> {
  const r = await db.first<Row>('SELECT * FROM friend WHERE id = ?', [id]);
  return r ? toFriend(r) : null;
}
export async function addFriend(db: Db, f: { name: string; initials?: string; color?: string; bar?: FriendBottle[]; partyCount?: number; isSample?: boolean; id?: string }): Promise<string> {
  const id = f.id ?? newId();
  const initials = f.initials ?? f.name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  await db.run('INSERT INTO friend (id, name, initials, color, bar_json, party_count, is_sample, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
    id, f.name, initials, f.color ?? null, JSON.stringify(f.bar ?? []), f.partyCount ?? 0, i(!!f.isSample), nowIso(),
  ]);
  return id;
}

export async function listGroups(db: Db): Promise<FriendGroup[]> {
  const groups = await db.all<Row>('SELECT * FROM friend_group ORDER BY rowid');
  const members = await db.all<Row>('SELECT * FROM friend_group_member');
  return groups.map((g) => ({ id: g.id, name: g.name, isSample: b(g.is_sample), memberIds: members.filter((m) => m.group_id === g.id).map((m) => m.friend_id) }));
}
export async function addGroup(db: Db, name: string, memberIds: string[] = [], isSample = false): Promise<string> {
  const id = newId();
  await db.run('INSERT INTO friend_group (id, name, is_sample) VALUES (?, ?, ?)', [id, name, i(isSample)]);
  for (const m of memberIds) await db.run('INSERT OR IGNORE INTO friend_group_member (group_id, friend_id) VALUES (?, ?)', [id, m]);
  return id;
}
export async function removeFriend(db: Db, id: string) {
  await db.run('DELETE FROM friend_group_member WHERE friend_id = ?', [id]);
  await db.run('DELETE FROM friend WHERE id = ?', [id]);
}
export async function deleteGroup(db: Db, id: string) {
  await db.run('DELETE FROM friend_group_member WHERE group_id = ?', [id]);
  await db.run('DELETE FROM friend_group WHERE id = ?', [id]);
}
export async function setGroupMember(db: Db, groupId: string, friendId: string, on: boolean) {
  if (on) await db.run('INSERT OR IGNORE INTO friend_group_member (group_id, friend_id) VALUES (?, ?)', [groupId, friendId]);
  else await db.run('DELETE FROM friend_group_member WHERE group_id = ? AND friend_id = ?', [groupId, friendId]);
}

/* ---------------- parties ---------------- */
const toParty = (r: Row): Party => ({
  id: r.id, title: r.title, dateTime: r.date_time, place: r.place, hostId: r.host_id, hostName: r.host_name, isMine: b(r.is_mine),
  guestCount: r.guest_count, guestsOnlyList: b(r.guests_only_list), isSample: b(r.is_sample),
  kind: isPartyKind(r.kind) ? r.kind : 'other', kindLabel: r.kind_label ?? null, crowd: isCrowd(r.crowd) ? r.crowd : null,
  likes: json<string[]>(r.likes_json, []), shareToken: r.share_token ?? null, remoteId: r.remote_id ?? null, publishedAt: r.published_at ?? null,
  createdAt: r.created_at,
});
const toGuest = (r: Row): PartyGuest => ({ id: r.id, partyId: r.party_id, name: r.name, initials: r.initials, color: r.color, rsvp: r.rsvp, notDrinking: b(r.not_drinking) });
const toItem = (r: Row): PartyItem => ({
  id: r.id, partyId: r.party_id, name: r.name, category: r.category, imageKey: r.image_key, qty: r.qty, unit: r.unit, source: r.source,
  claimedBy: r.claimed_by, barItemId: r.bar_item_id, wentFast: b(r.went_fast), rating: r.rating ?? null, sort: r.sort,
});
const toSuggestion = (r: Row): PartySuggestion => ({
  id: r.id, partyId: r.party_id, name: r.name, imageKey: r.image_key, suggestedBy: r.suggested_by, votes: r.votes, voted: b(r.voted), added: b(r.added), createdAt: r.created_at,
});
const toExtra = (r: Row): PartyExtra => ({
  id: r.id, partyId: r.party_id, label: r.label, amount: r.amount, payeeHandle: r.payee_handle, payeeApp: r.payee_app, paidBy: json(r.paid_by_json, []),
});

export async function listParties(db: Db): Promise<Party[]> {
  return (await db.all<Row>('SELECT * FROM party ORDER BY date_time ASC')).map(toParty);
}
export async function getParty(db: Db, id: string): Promise<Party | null> {
  const r = await db.first<Row>('SELECT * FROM party WHERE id = ?', [id]);
  return r ? toParty(r) : null;
}
type NewParty = {
  title: string; dateTime: string; place?: string | null; hostName?: string | null; isMine?: boolean; guestCount?: number; isSample?: boolean; id?: string;
  kind?: PartyKind; kindLabel?: string | null; crowd?: Crowd | null; likes?: string[];
};
export async function createParty(db: Db, p: NewParty): Promise<string> {
  const id = p.id ?? newId();
  await db.run(
    'INSERT INTO party (id, title, date_time, place, host_id, host_name, is_mine, guest_count, guests_only_list, is_sample, kind, kind_label, crowd, likes_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)',
    [
      id, p.title, p.dateTime, p.place ?? null, p.isMine === false ? null : PROFILE_ID, p.hostName ?? null, i(p.isMine ?? true), p.guestCount ?? 0, i(!!p.isSample),
      p.kind ?? 'other', p.kind === 'other' ? (p.kindLabel?.trim() || null) : null, p.crowd ?? null, JSON.stringify(p.likes ?? []), nowIso(),
    ],
  );
  return id;
}
type PartyPatch = Partial<Pick<Party, 'title' | 'dateTime' | 'place' | 'guestsOnlyList' | 'guestCount' | 'kind' | 'kindLabel' | 'crowd' | 'likes' | 'shareToken' | 'remoteId' | 'publishedAt'>>;
export async function updateParty(db: Db, id: string, patch: PartyPatch) {
  const map: Record<string, string> = {
    title: 'title', dateTime: 'date_time', place: 'place', guestsOnlyList: 'guests_only_list', guestCount: 'guest_count', kind: 'kind', kindLabel: 'kind_label',
    crowd: 'crowd', likes: 'likes_json', shareToken: 'share_token', remoteId: 'remote_id', publishedAt: 'published_at',
  };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || !map[k]) continue;
    const val = Array.isArray(v) ? JSON.stringify(v) : typeof v === 'boolean' ? i(v) : (v as string | number | null);
    await db.run(`UPDATE party SET ${map[k]} = ? WHERE id = ?`, [val, id]);
  }
}
export async function deleteParty(db: Db, id: string) {
  for (const t of ['party_guest', 'party_item', 'party_suggestion', 'party_extra', 'tasting_score']) await db.run(`DELETE FROM ${t} WHERE party_id = ?`, [id]);
  await db.run('DELETE FROM party WHERE id = ?', [id]);
}

export async function listGuests(db: Db, partyId: string) {
  return (await db.all<Row>('SELECT * FROM party_guest WHERE party_id = ? ORDER BY rowid', [partyId])).map(toGuest);
}
export async function addGuest(db: Db, partyId: string, g: { name: string; initials?: string; color?: string; rsvp?: Rsvp; notDrinking?: boolean }) {
  await db.run('INSERT INTO party_guest (id, party_id, name, initials, color, rsvp, not_drinking) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    newId(), partyId, g.name, g.initials ?? g.name.slice(0, 2).toUpperCase(), g.color ?? null, g.rsvp ?? 'invited', i(!!g.notDrinking),
  ]);
}

export async function listItems(db: Db, partyId: string) {
  return (await db.all<Row>('SELECT * FROM party_item WHERE party_id = ? ORDER BY sort, rowid', [partyId])).map(toItem);
}
export async function getItem(db: Db, id: string) {
  const r = await db.first<Row>('SELECT * FROM party_item WHERE id = ?', [id]);
  return r ? toItem(r) : null;
}
export async function addItem(db: Db, partyId: string, it: { name: string; category?: string | null; imageKey?: string | null; qty?: number; unit?: string | null; source?: ItemSource; claimedBy?: string | null; barItemId?: string | null; wentFast?: boolean }) {
  const max = await db.first<{ m: number | null }>('SELECT MAX(sort) AS m FROM party_item WHERE party_id = ?', [partyId]);
  const id = newId();
  await db.run(
    'INSERT INTO party_item (id, party_id, name, category, image_key, qty, unit, source, claimed_by, bar_item_id, went_fast, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [id, partyId, it.name, it.category ?? null, it.imageKey ?? null, it.qty ?? 1, it.unit ?? null, it.source ?? 'needed', it.claimedBy ?? null, it.barItemId ?? null, i(!!it.wentFast), (max?.m ?? -1) + 1],
  );
  return id;
}
/** Claim a drink ("I'll bring it") or mark it gifted. Never involves money. */
export async function setItemSource(db: Db, itemId: string, source: ItemSource, claimedBy: string | null) {
  await db.run('UPDATE party_item SET source = ?, claimed_by = ? WHERE id = ?', [source, claimedBy, itemId]);
}
export async function removeItem(db: Db, itemId: string) {
  await db.run('DELETE FROM party_item WHERE id = ?', [itemId]);
}
export async function copyItems(db: Db, fromPartyId: string, toPartyId: string) {
  const items = await listItems(db, fromPartyId);
  const existing = new Set((await listItems(db, toPartyId)).map((x) => norm(x.name)));
  for (const it of items) {
    if (existing.has(norm(it.name))) continue;
    await addItem(db, toPartyId, { name: it.name, category: it.category, imageKey: it.imageKey, qty: it.qty, unit: it.unit, source: 'needed' });
  }
}

export async function listSuggestions(db: Db, partyId: string) {
  return (await db.all<Row>('SELECT * FROM party_suggestion WHERE party_id = ? ORDER BY votes DESC, created_at ASC', [partyId])).map(toSuggestion);
}
export async function addSuggestion(db: Db, partyId: string, name: string, suggestedBy: string, votes = 0, imageKey: string | null = null) {
  await db.run('INSERT INTO party_suggestion (id, party_id, name, image_key, suggested_by, votes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    newId(), partyId, name.trim(), imageKey, suggestedBy, votes, nowIso(),
  ]);
}
export async function toggleVote(db: Db, id: string) {
  await db.run('UPDATE party_suggestion SET votes = votes + CASE voted WHEN 1 THEN -1 ELSE 1 END, voted = 1 - voted WHERE id = ?', [id]);
}
export async function acceptSuggestion(db: Db, id: string) {
  const r = await db.first<Row>('SELECT * FROM party_suggestion WHERE id = ?', [id]);
  if (!r || r.added) return;
  await addItem(db, r.party_id, { name: r.name, imageKey: r.image_key, source: 'needed' });
  await db.run('UPDATE party_suggestion SET added = 1 WHERE id = ?', [id]);
}

export async function listExtras(db: Db, partyId: string) {
  return (await db.all<Row>('SELECT * FROM party_extra WHERE party_id = ? ORDER BY rowid', [partyId])).map(toExtra);
}
export async function addExtra(db: Db, partyId: string, e: { label: string; amount: number; payeeHandle: string; payeeApp: PayApp }) {
  await db.run('INSERT INTO party_extra (id, party_id, label, amount, payee_handle, payee_app) VALUES (?, ?, ?, ?, ?, ?)', [
    newId(), partyId, e.label.trim(), Math.round(e.amount * 100) / 100, e.payeeHandle.replace(/^[@$]/, ''), e.payeeApp,
  ]);
}
export async function removeExtra(db: Db, id: string) {
  await db.run('DELETE FROM party_extra WHERE id = ?', [id]);
}
/** Track who said they paid (money goes person to person on Venmo/Cash App; Drinkpicks never holds it). */
export async function markExtraPaid(db: Db, id: string, name: string, confirmed = false) {
  const r = await db.first<Row>('SELECT paid_by_json FROM party_extra WHERE id = ?', [id]);
  if (!r) return;
  const list = json<{ name: string; confirmed: boolean }[]>(r.paid_by_json, []);
  const at = list.findIndex((p) => p.name === name);
  if (at >= 0) list[at] = { name, confirmed: confirmed || list[at].confirmed };
  else list.push({ name, confirmed });
  await db.run('UPDATE party_extra SET paid_by_json = ? WHERE id = ?', [JSON.stringify(list), id]);
}

/* ---------------- restock ---------------- */
const toRestock = (r: Row): RestockItem => ({ id: r.id, barItemId: r.bar_item_id, name: r.name, category: r.category, qty: r.qty, createdAt: r.created_at });

export async function listRestock(db: Db): Promise<RestockItem[]> {
  return (await db.all<Row>('SELECT * FROM restock_list_item WHERE dismissed = 0 ORDER BY created_at ASC, rowid ASC')).map(toRestock);
}
export async function addRestock(db: Db, it: { name: string; category?: string | null; barItemId?: string | null; qty?: number }): Promise<void> {
  const existing = it.barItemId
    ? await db.first<Row>('SELECT * FROM restock_list_item WHERE bar_item_id = ?', [it.barItemId])
    : await db.first<Row>('SELECT * FROM restock_list_item WHERE bar_item_id IS NULL AND name = ?', [it.name]);
  if (existing) {
    await db.run('UPDATE restock_list_item SET dismissed = 0 WHERE id = ?', [existing.id]);
    return;
  }
  await db.run('INSERT INTO restock_list_item (id, bar_item_id, name, category, qty, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
    newId(), it.barItemId ?? null, it.name, it.category ?? null, Math.max(1, it.qty ?? 1), nowIso(),
  ]);
}
export async function setRestockQty(db: Db, id: string, qty: number) {
  await db.run('UPDATE restock_list_item SET qty = ? WHERE id = ?', [Math.max(1, Math.min(24, Math.round(qty))), id]);
}
/** Remove from the list. Auto-added (low) bottles stay dismissed so they don't come straight back. */
export async function removeRestock(db: Db, id: string) {
  const r = await db.first<Row>('SELECT bar_item_id FROM restock_list_item WHERE id = ?', [id]);
  if (r?.bar_item_id) await db.run('UPDATE restock_list_item SET dismissed = 1 WHERE id = ?', [id]);
  else await db.run('DELETE FROM restock_list_item WHERE id = ?', [id]);
}
/** Low and empty bottles are added to the restock list automatically. */
export async function syncAutoRestock(db: Db): Promise<void> {
  const bar = await listBar(db);
  for (const item of bar) {
    const row = await db.first<Row>('SELECT * FROM restock_list_item WHERE bar_item_id = ?', [item.id]);
    if (needsRestock(item.level)) {
      if (!row) await addRestock(db, { name: item.name, category: item.category, barItemId: item.id });
    } else if (row) {
      await db.run('DELETE FROM restock_list_item WHERE id = ?', [row.id]);
    }
  }
}

/** "Got it": the bottle goes back to Full (or joins My Bar if it is new) and leaves the restock list. */
export async function gotRestockItem(db: Db, id: string, at = nowIso()): Promise<void> {
  const r = await db.first<Row>('SELECT * FROM restock_list_item WHERE id = ?', [id]);
  if (!r) return;
  await db.tx(async () => {
    const existing = r.bar_item_id ? await getBarItem(db, r.bar_item_id) : await findBarItemByName(db, r.name);
    if (existing) await setLevel(db, existing.id, 1, 'restock', at);
    else {
      const created = await addBarItem(db, { name: r.name, category: r.category ?? 'Other', level: 1 }, at);
      await db.run("UPDATE level_reading SET source = 'restock' WHERE bar_item_id = ?", [created.id]);
    }
    await db.run('DELETE FROM restock_list_item WHERE id = ?', [id]);
  });
}

/* ---------------- hand-offs ("Did it arrive?") ---------------- */
const toHandoff = (r: Row): HandoffEntry => ({ id: r.id, store: r.store, items: json(r.items_json, []), createdAt: r.created_at, receivedAt: r.received_at });

export async function logHandoff(db: Db, store: Store, items: HandoffEntry['items'], at = nowIso()): Promise<string> {
  const id = newId();
  await db.run('INSERT INTO handoff_log (id, store, items_json, created_at) VALUES (?, ?, ?, ?)', [id, store, JSON.stringify(items), at]);
  return id;
}
export async function listHandoffs(db: Db): Promise<HandoffEntry[]> {
  return (await db.all<Row>('SELECT * FROM handoff_log ORDER BY created_at DESC, rowid DESC')).map(toHandoff);
}
/** "I got it. Add to My Bar": bottles go to Full, new ones are added, and they leave the restock list. */
export async function markReceived(db: Db, handoffId: string, at = nowIso()): Promise<number> {
  const r = await db.first<Row>('SELECT * FROM handoff_log WHERE id = ?', [handoffId]);
  if (!r || r.received_at) return 0;
  const entry = toHandoff(r);
  let n = 0;
  await db.tx(async () => {
    for (const it of entry.items) {
      const existing = it.barItemId ? await getBarItem(db, it.barItemId) : await findBarItemByName(db, it.name);
      if (existing) {
        await setLevel(db, existing.id, 1, 'restock', at);
        await db.run('DELETE FROM restock_list_item WHERE bar_item_id = ?', [existing.id]);
      } else {
        const rs = await db.first<Row>('SELECT category FROM restock_list_item WHERE name = ?', [it.name]);
        const created = await addBarItem(db, { name: it.name, category: rs?.category ?? 'Other', level: 1 }, at);
        await db.run("UPDATE level_reading SET source = 'restock' WHERE bar_item_id = ?", [created.id]);
        await db.run('DELETE FROM restock_list_item WHERE bar_item_id IS NULL AND name = ?', [it.name]);
      }
      n++;
    }
    await db.run('UPDATE handoff_log SET received_at = ? WHERE id = ?', [at, handoffId]);
  });
  return n;
}

/* ---------------- scans ---------------- */
export async function logScan(db: Db, bottlesFound: number, mode: 'demo' | 'live') {
  await db.run('INSERT INTO scan_log (id, created_at, bottles_found, mode) VALUES (?, ?, ?, ?)', [newId(), nowIso(), bottlesFound, mode]);
}
export async function listScans(db: Db): Promise<ScanLog[]> {
  return (await db.all<Row>('SELECT * FROM scan_log ORDER BY created_at DESC')).map((r) => ({ id: r.id, createdAt: r.created_at, bottlesFound: r.bottles_found, mode: r.mode }));
}

/* ---------------- key/value ---------------- */
export async function kvGet(db: Db, key: string): Promise<string | null> {
  return (await db.first<{ value: string }>('SELECT value FROM kv WHERE key = ?', [key]))?.value ?? null;
}
export async function kvSet(db: Db, key: string, value: string | null) {
  if (value === null) await db.run('DELETE FROM kv WHERE key = ?', [key]);
  else await db.run('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
}

/** Recap: rate a drink 1 to 5 after the party (0 clears it). */
export async function setItemRating(db: Db, itemId: string, rating: number) {
  const r = Math.max(0, Math.min(5, Math.round(rating)));
  await db.run('UPDATE party_item SET rating = ? WHERE id = ?', [r || null, itemId]);
}

/* ---------------- hide and block (community safety) ---------------- */
const toHidden = (r: Row): HiddenContent => ({ id: r.id, kind: r.kind, target: r.target, label: r.label, blocked: b(r.blocked), createdAt: r.created_at });

export async function listHidden(db: Db): Promise<HiddenContent[]> {
  return (await db.all<Row>('SELECT * FROM hidden_content ORDER BY created_at DESC')).map(toHidden);
}
export async function hide(db: Db, kind: HiddenKind, target: string, label: string | null, blocked = false) {
  await db.run(
    'INSERT INTO hidden_content (id, kind, target, label, blocked, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(kind, target) DO UPDATE SET blocked = MAX(blocked, excluded.blocked), label = COALESCE(excluded.label, label)',
    [newId(), kind, target, label, i(blocked), nowIso()],
  );
}
export async function unhide(db: Db, id: string) {
  await db.run('DELETE FROM hidden_content WHERE id = ?', [id]);
}

/* ---------------- tried out ---------------- */
// Drinks tried at a bar or restaurant, to remember what was good. Only on this phone (and in backup).

export type TriedDrink = { id: string; name: string; place: string | null; rating: number | null; notes: string | null; triedAt: string };

const toTried = (r: Row): TriedDrink => ({ id: r.id, name: r.name, place: r.place, rating: r.rating, notes: r.notes, triedAt: r.tried_at });

export async function listTried(db: Db): Promise<TriedDrink[]> {
  return (await db.all<Row>('SELECT * FROM tried_drink ORDER BY tried_at DESC, rowid DESC')).map(toTried);
}

export async function addTried(db: Db, t: { name: string; place?: string | null; rating?: number | null; notes?: string | null; triedAt?: string }): Promise<string> {
  const id = newId();
  const at = nowIso();
  await db.run('INSERT INTO tried_drink (id, name, place, rating, notes, tried_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
    id, t.name.trim().slice(0, 80), t.place?.trim().slice(0, 80) || null, t.rating ?? null, t.notes?.trim().slice(0, 300) || null, t.triedAt ?? at, at, at,
  ]);
  return id;
}

export async function updateTried(db: Db, id: string, t: { name: string; place: string | null; rating: number | null; notes: string | null }) {
  await db.run('UPDATE tried_drink SET name = ?, place = ?, rating = ?, notes = ?, updated_at = ? WHERE id = ?', [
    t.name.trim().slice(0, 80), t.place?.trim().slice(0, 80) || null, t.rating, t.notes?.trim().slice(0, 300) || null, nowIso(), id,
  ]);
}

export async function deleteTried(db: Db, id: string) {
  await db.run('DELETE FROM tried_drink WHERE id = ?', [id]);
}

/* ---------------- tasting night ---------------- */
const toScore = (r: Row): TastingScore => ({ id: r.id, partyId: r.party_id, itemId: r.item_id, taster: r.taster, score: r.score, note: r.note ?? null, updatedAt: r.updated_at });

export async function listScores(db: Db, partyId: string): Promise<TastingScore[]> {
  return (await db.all<Row>('SELECT * FROM tasting_score WHERE party_id = ? ORDER BY rowid', [partyId])).map(toScore);
}

/** Sets one taster's score for one drink (1 to 5). A score of 0 takes it away. */
export async function setScore(db: Db, partyId: string, itemId: string, taster: string, score: number, note?: string | null) {
  const who = taster.trim().slice(0, 40);
  if (!who) return;
  const n = Math.round(score);
  if (n < 1) {
    await db.run('DELETE FROM tasting_score WHERE party_id = ? AND item_id = ? AND taster = ?', [partyId, itemId, who]);
    return;
  }
  await db.run(
    `INSERT INTO tasting_score (id, party_id, item_id, taster, score, note, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (party_id, item_id, taster) DO UPDATE SET score = excluded.score, note = COALESCE(excluded.note, tasting_score.note), updated_at = excluded.updated_at`,
    [newId(), partyId, itemId, who, Math.min(5, n), note?.trim().slice(0, 200) || null, nowIso()],
  );
}

/* ---------------- export / delete ---------------- */
const USER_TABLES = [
  'profile', 'bar_item', 'level_reading', 'wishlist_item', 'friend', 'friend_group', 'friend_group_member', 'party', 'party_guest',
  'party_item', 'party_suggestion', 'party_extra', 'restock_list_item', 'handoff_log', 'scan_log', 'hidden_content', 'kv', 'tried_drink', 'tasting_score',
] as const;

export async function exportAll(db: Db): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = { app: 'Drinkpicks', exportedAt: nowIso(), schemaVersion: 2 };
  for (const t of USER_TABLES) out[t] = await db.all<Row>(`SELECT * FROM ${t}`);
  return out;
}

export async function deleteAll(db: Db) {
  await db.tx(async () => {
    for (const t of USER_TABLES) await db.run(`DELETE FROM ${t}`);
  });
}

/* ---------------- cloud backup ---------------- */
// What goes in a backup: the person's bar, parties, friends and settings. Not logs, not this phone's
// own keys (kv), and not sample data.
export const BACKUP_TABLES = USER_TABLES.filter((t) => t !== 'kv' && t !== 'scan_log' && t !== 'handoff_log');
const SAMPLE_TABLES = new Set(['bar_item', 'friend', 'friend_group', 'party']);

export async function backupData(db: Db): Promise<{ data: Record<string, unknown>; bottles: number }> {
  const data: Record<string, unknown> = { app: 'Drinkpicks', backedUpAt: nowIso(), schemaVersion: 2 };
  let bottles = 0;
  for (const t of BACKUP_TABLES) {
    const rows = await db.all<Row>(`SELECT * FROM ${t}`);
    data[t] = SAMPLE_TABLES.has(t) ? rows.filter((r) => !r.is_sample) : rows;
    if (t === 'bar_item') bottles = (data[t] as Row[]).length;
  }
  return { data, bottles };
}

/** Puts a backup back on this phone, replacing what is here. Columns this version doesn't know are skipped. */
export async function restoreData(db: Db, data: Record<string, unknown>): Promise<number> {
  if (data?.app !== 'Drinkpicks') throw new Error('Not a Drinkpicks backup');
  let bottles = 0;
  await db.tx(async () => {
    for (const t of BACKUP_TABLES) await db.run(`DELETE FROM ${t}`);
    for (const t of BACKUP_TABLES) {
      const rows = Array.isArray(data[t]) ? (data[t] as Row[]) : [];
      if (!rows.length) continue;
      const known = new Set((await db.all<{ name: string }>(`PRAGMA table_info(${t})`)).map((c) => c.name));
      for (const r of rows) {
        const cols = Object.keys(r).filter((k) => known.has(k));
        if (!cols.length) continue;
        const vals = cols.map((k) => {
          const v = r[k];
          return v == null ? null : typeof v === 'number' || typeof v === 'string' ? v : typeof v === 'boolean' ? (v ? 1 : 0) : JSON.stringify(v);
        });
        await db.run(`INSERT OR REPLACE INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, vals);
      }
      if (t === 'bar_item') bottles = rows.length;
    }
  });
  return bottles;
}

export async function clearSamples(db: Db) {
  await db.tx(async () => {
    const ids = await db.all<{ id: string }>('SELECT id FROM bar_item WHERE is_sample = 1');
    for (const { id } of ids) {
      await db.run('DELETE FROM level_reading WHERE bar_item_id = ?', [id]);
      await db.run('DELETE FROM restock_list_item WHERE bar_item_id = ?', [id]);
    }
    await db.run('DELETE FROM bar_item WHERE is_sample = 1');
    const parties = await db.all<{ id: string }>('SELECT id FROM party WHERE is_sample = 1');
    for (const { id } of parties) await deleteParty(db, id);
    await db.run('DELETE FROM friend_group_member WHERE friend_id IN (SELECT id FROM friend WHERE is_sample = 1)');
    await db.run('DELETE FROM friend WHERE is_sample = 1');
    await db.run('DELETE FROM friend_group WHERE is_sample = 1');
  });
}

/** A copy of a party for its invite's Duplicate: same name, place, drinks and extras, a week later, no guests. */
export async function duplicateParty(db: Db, partyId: string): Promise<string | null> {
  const p = await getParty(db, partyId);
  if (!p) return null;
  const id = await createParty(db, {
    title: `${p.title} (copy)`.slice(0, 80),
    dateTime: new Date(Date.parse(p.dateTime) + 7 * 86_400_000).toISOString(),
    place: p.place,
    hostName: p.hostName,
    isMine: true,
    guestCount: p.guestCount,
    kind: p.kind,
    kindLabel: p.kindLabel,
    crowd: p.crowd,
    likes: p.likes,
  });
  for (const it of await listItems(db, partyId)) await addItem(db, id, { name: it.name, category: it.category, imageKey: it.imageKey, qty: it.qty, unit: it.unit, source: it.source === 'from_bar' ? 'from_bar' : 'needed', barItemId: it.barItemId });
  for (const e of await listExtras(db, partyId)) await addExtra(db, id, { label: e.label, amount: e.amount, payeeHandle: e.payeeHandle, payeeApp: e.payeeApp });
  return id;
}
