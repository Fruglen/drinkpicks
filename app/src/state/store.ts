import { create } from 'zustand';
import type { Db } from '@/data/db';
import * as repo from '@/data/repos';
import { CATALOG } from '@/data/catalog';
import { loadSampleData } from '@/data/seed';
import type { BarItem, Friend, FriendGroup, HandoffEntry, LevelReading, Party, Profile, RestockItem, WishlistItem } from '@/data/types';
import { setFeelSettings } from '@/lib/feel';

type State = {
  db: Db | null;
  ready: boolean;
  /** Bumped after every write so screens that read the DB directly reload. */
  version: number;
  profile: Profile | null;
  bar: BarItem[];
  readings: LevelReading[];
  restock: RestockItem[];
  handoffs: HandoffEntry[];
  wishlist: WishlistItem[];
  friends: Friend[];
  groups: FriendGroup[];
  parties: Party[];
  init: (db: Db) => Promise<void>;
  refresh: () => Promise<void>;
  /** Run a write against the DB, then reload everything. */
  mutate: <T>(fn: (db: Db) => Promise<T>) => Promise<T>;
  loadSamples: () => Promise<void>;
};

export const useStore = create<State>((set, get) => ({
  db: null,
  ready: false,
  version: 0,
  profile: null,
  bar: [],
  readings: [],
  restock: [],
  handoffs: [],
  wishlist: [],
  friends: [],
  groups: [],
  parties: [],
  init: async (db) => {
    await repo.seedCatalog(db, CATALOG);
    set({ db });
    await get().refresh();
    set({ ready: true });
  },
  refresh: async () => {
    const db = get().db;
    if (!db) return;
    await repo.syncAutoRestock(db);
    const [profile, bar, readings, restock, handoffs, wishlist, friends, groups, parties] = await Promise.all([
      repo.getProfile(db), repo.listBar(db), repo.listReadings(db), repo.listRestock(db), repo.listHandoffs(db),
      repo.listWishlist(db), repo.listFriends(db), repo.listGroups(db), repo.listParties(db),
    ]);
    setFeelSettings({ sound: profile.soundOn, haptics: profile.hapticsOn });
    set((s) => ({ profile, bar, readings, restock, handoffs, wishlist, friends, groups, parties, version: s.version + 1 }));
  },
  mutate: async (fn) => {
    const db = get().db;
    if (!db) throw new Error('Database not ready');
    const out = await fn(db);
    await get().refresh();
    return out;
  },
  loadSamples: async () => {
    await get().mutate((db) => loadSampleData(db));
  },
}));

export const useDb = () => {
  const db = useStore((s) => s.db);
  if (!db) throw new Error('Database not ready');
  return db;
};
