// The bar database on the phone, encrypted with SQLCipher (round 3, item 48).
// The 256-bit key is made on this phone and kept in the iPhone keychain. Phones on an older
// build have a plain drinkpicks.db: it is copied into the encrypted file once, then deleted.
import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import type { Db, Param } from './db';

const PLAIN = 'drinkpicks.db';
const SECURE = 'drinkpicks-secure.db';
const KEY_NAME = 'db_key_v1';
const MOVED = 'db_moved_v1';
// Readable after the first unlock (background work), and kept in encrypted backups so a
// restored phone can still open its bar.
const OPTS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** The key, made once. A keychain error is thrown, never answered with a new key. */
async function dbKey(): Promise<{ key: string; isNew: boolean }> {
  const k = await SecureStore.getItemAsync(KEY_NAME, OPTS);
  if (k && /^[0-9a-f]{64}$/.test(k)) return { key: k, isNew: false };
  const key = toHex(getRandomBytes(32));
  await SecureStore.setItemAsync(KEY_NAME, key, OPTS);
  return { key, isNew: true };
}

function dbPath(name: string): string {
  const dir = decodeURI(String(SQLite.defaultDatabaseDirectory).replace(/^file:\/\//, '')).replace(/\/$/, '');
  return `${dir}/${name}`;
}

async function tryDelete(name: string) {
  try {
    await SQLite.deleteDatabaseAsync(name);
  } catch {
    // Not there.
  }
}

/** Copies an old plain database into the encrypted file, once. */
async function moveOldDb(key: string): Promise<boolean> {
  if ((await SecureStore.getItemAsync(MOVED, OPTS)) === '1') return false;
  const plain = await SQLite.openDatabaseAsync(PLAIN);
  const tables = (await plain.getFirstAsync<{ n: number }>("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table'"))?.n ?? 0;
  if (tables > 0) {
    const version = (await plain.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
    await plain.execAsync('PRAGMA wal_checkpoint(TRUNCATE);');
    await tryDelete(SECURE); // half-finished copy from an interrupted try
    const path = dbPath(SECURE).replace(/'/g, "''");
    await plain.execAsync(
      `ATTACH DATABASE '${path}' AS secure KEY "x'${key}'"; SELECT sqlcipher_export('secure'); PRAGMA secure.user_version = ${Number(version)}; DETACH DATABASE secure;`,
    );
  }
  await SecureStore.setItemAsync(MOVED, '1', OPTS);
  await plain.closeAsync();
  await tryDelete(PLAIN);
  return tables > 0;
}

async function openSecure(key: string): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(SECURE);
  await db.execAsync(`PRAGMA key = "x'${key}'";`);
  await db.getFirstAsync('SELECT count(*) FROM sqlite_master'); // fails if the key is wrong
  return db;
}

let opening: Promise<Db> | null = null;

/** Opens the bar database once per app run. */
export function openExpoDb(): Promise<Db> {
  opening ??= openOnce().catch((e) => {
    opening = null;
    throw e;
  });
  return opening;
}

async function openOnce(): Promise<Db> {
  const { key, isNew } = await dbKey();
  const moved = await moveOldDb(key);
  let db: SQLite.SQLiteDatabase;
  try {
    db = await openSecure(key);
  } catch (e) {
    // A brand-new key can't open an old encrypted file (keychain lost, e.g. a phone restored
    // from an unencrypted backup). That file can never be read again: start fresh, and the
    // cloud backup restore offer brings the bar back for signed-in people.
    if (!isNew || moved) throw e;
    await tryDelete(SECURE);
    db = await openSecure(key);
  }
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params: Param[] = []) => {
      await db.runAsync(sql, params);
    },
    all: <T,>(sql: string, params: Param[] = []) => db.getAllAsync<T>(sql, params),
    first: async <T,>(sql: string, params: Param[] = []) => (await db.getFirstAsync<T>(sql, params)) ?? null,
    tx: (fn) => db.withTransactionAsync(fn),
  };
}
