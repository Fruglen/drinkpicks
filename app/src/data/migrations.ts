import type { Db } from './db';

// Versioned migrations. Never edit a shipped one: add a new version.
export const migrations: { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
CREATE TABLE IF NOT EXISTS profile (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  age_confirmed_at TEXT,
  onboarded INTEGER NOT NULL DEFAULT 0,
  weekend_check_on INTEGER NOT NULL DEFAULT 0,
  weekend_check_day INTEGER NOT NULL DEFAULT 5,
  weekend_check_time TEXT NOT NULL DEFAULT '18:00',
  sound_on INTEGER NOT NULL DEFAULT 1,
  haptics_on INTEGER NOT NULL DEFAULT 1,
  visibility TEXT NOT NULL DEFAULT 'private',
  venmo_handle TEXT,
  cashapp_handle TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS catalog_bottle (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  brand TEXT,
  category TEXT NOT NULL,
  default_size_ml INTEGER,
  barcode TEXT,
  image TEXT
);
CREATE INDEX IF NOT EXISTS idx_catalog_barcode ON catalog_bottle(barcode);
CREATE TABLE IF NOT EXISTS bar_item (
  id TEXT PRIMARY KEY,
  catalog_id TEXT,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  size_ml INTEGER,
  level REAL NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'full',
  bought_at_store TEXT,
  price_paid REAL,
  image_uri TEXT,
  rating INTEGER,
  notes TEXT,
  visible_to_friends INTEGER NOT NULL DEFAULT 1,
  is_sample INTEGER NOT NULL DEFAULT 0,
  added_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE TABLE IF NOT EXISTS level_reading (
  id TEXT PRIMARY KEY,
  bar_item_id TEXT NOT NULL,
  level REAL NOT NULL,
  source TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reading_item ON level_reading(bar_item_id, created_at);
CREATE TABLE IF NOT EXISTS wishlist_item (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT,
  image_uri TEXT,
  from_friend_id TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS friend (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  initials TEXT NOT NULL,
  color TEXT,
  bar_json TEXT NOT NULL DEFAULT '[]',
  party_count INTEGER NOT NULL DEFAULT 0,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS friend_group (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_sample INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS friend_group_member (
  group_id TEXT NOT NULL,
  friend_id TEXT NOT NULL,
  PRIMARY KEY (group_id, friend_id)
);
CREATE TABLE IF NOT EXISTS party (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  date_time TEXT NOT NULL,
  place TEXT,
  host_id TEXT,
  host_name TEXT,
  is_mine INTEGER NOT NULL DEFAULT 1,
  guest_count INTEGER NOT NULL DEFAULT 0,
  guests_only_list INTEGER NOT NULL DEFAULT 1,
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS party_guest (
  id TEXT PRIMARY KEY,
  party_id TEXT NOT NULL,
  name TEXT NOT NULL,
  initials TEXT,
  color TEXT,
  rsvp TEXT NOT NULL DEFAULT 'invited',
  not_drinking INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS party_item (
  id TEXT PRIMARY KEY,
  party_id TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT,
  image_key TEXT,
  qty INTEGER NOT NULL DEFAULT 1,
  unit TEXT,
  source TEXT NOT NULL DEFAULT 'needed',
  claimed_by TEXT,
  bar_item_id TEXT,
  went_fast INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS party_suggestion (
  id TEXT PRIMARY KEY,
  party_id TEXT NOT NULL,
  name TEXT NOT NULL,
  image_key TEXT,
  suggested_by TEXT NOT NULL,
  votes INTEGER NOT NULL DEFAULT 0,
  voted INTEGER NOT NULL DEFAULT 0,
  added INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS party_extra (
  id TEXT PRIMARY KEY,
  party_id TEXT NOT NULL,
  label TEXT NOT NULL,
  amount REAL NOT NULL,
  payee_handle TEXT NOT NULL,
  payee_app TEXT NOT NULL,
  paid_by_json TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS restock_list_item (
  id TEXT PRIMARY KEY,
  bar_item_id TEXT,
  name TEXT NOT NULL,
  category TEXT,
  qty INTEGER NOT NULL DEFAULT 1,
  dismissed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS handoff_log (
  id TEXT PRIMARY KEY,
  store TEXT NOT NULL,
  items_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  received_at TEXT
);
CREATE TABLE IF NOT EXISTS scan_log (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  bottles_found INTEGER NOT NULL,
  mode TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`,
  },
  {
    // Party types, the optional crowd and liked drinks, sharing, recaps, community safety.
    version: 2,
    sql: `
ALTER TABLE party ADD COLUMN kind TEXT NOT NULL DEFAULT 'other';
ALTER TABLE party ADD COLUMN kind_label TEXT;
ALTER TABLE party ADD COLUMN crowd TEXT;
ALTER TABLE party ADD COLUMN likes_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE party ADD COLUMN share_token TEXT;
ALTER TABLE party ADD COLUMN remote_id TEXT;
ALTER TABLE party ADD COLUMN published_at TEXT;
ALTER TABLE party_item ADD COLUMN rating INTEGER;
ALTER TABLE profile ADD COLUMN city TEXT;
ALTER TABLE profile ADD COLUMN zelle_handle TEXT;
ALTER TABLE profile ADD COLUMN terms_accepted_at TEXT;
CREATE TABLE IF NOT EXISTS hidden_content (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  target TEXT NOT NULL,
  label TEXT,
  blocked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS hidden_content_target ON hidden_content(kind, target);
`,
  },
  {
    // Beer, seltzer and cider are counted by the pack (level = left / pack_size). NULL means a bottle.
    version: 3,
    sql: `
ALTER TABLE bar_item ADD COLUMN pack_size INTEGER;
`,
  },
  {
    // Where a bottle lives ("Bar cart", "Kitchen"), and drinks tried out at a bar or restaurant.
    version: 4,
    sql: `
ALTER TABLE bar_item ADD COLUMN location TEXT;
CREATE TABLE IF NOT EXISTS tried_drink (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  place TEXT,
  rating INTEGER,
  notes TEXT,
  tried_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`,
  },
  {
    // Shared household bar: what each bottle looked like the last time it was swapped with the household.
    version: 5,
    sql: `
CREATE TABLE IF NOT EXISTS household_sync (
  item_id TEXT PRIMARY KEY,
  stamp TEXT NOT NULL
);
`,
  },
  {
    // Hunt list: wishlist bottles that are hard to find, with the person's own notes (where they looked, drop days).
    version: 6,
    sql: `
ALTER TABLE wishlist_item ADD COLUMN hunting INTEGER NOT NULL DEFAULT 0;
ALTER TABLE wishlist_item ADD COLUMN hunt_note TEXT;
`,
  },
  {
    // Tasting night score cards: each taster scores each drink on the party list, 1 to 5.
    version: 7,
    sql: `
CREATE TABLE IF NOT EXISTS tasting_score (
  id TEXT PRIMARY KEY,
  party_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  taster TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
  note TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE (party_id, item_id, taster)
);
CREATE INDEX IF NOT EXISTS tasting_score_party ON tasting_score (party_id);
`,
  },
];

export const LATEST_VERSION = migrations[migrations.length - 1].version;

export async function migrate(db: Db): Promise<number> {
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  let current = row?.user_version ?? 0;
  for (const m of migrations) {
    if (m.version <= current) continue;
    await db.tx(async () => {
      await db.exec(m.sql);
      await db.exec(`PRAGMA user_version = ${m.version}`);
    });
    current = m.version;
  }
  return current;
}
