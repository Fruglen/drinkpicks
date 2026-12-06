// Secrets on this phone (round 3, item 48): the sign-in session, the vote key and party edit
// tokens live in the iPhone keychain, not in a plain file. Same shape as expo-sqlite/kv-store,
// so it plugs into Supabase auth. Values move over from the old plain store the first time
// they are read. Long values (the session) are split into pieces the keychain takes well.
import Storage from 'expo-sqlite/kv-store';
import * as SecureStore from 'expo-secure-store';

// Readable after the first unlock, so a background refresh still works. Travels in encrypted
// backups to a new phone, like the bar database key.
const OPTS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };
const PIECE = 1800;

/** Keychain names allow letters, digits and . - _ only. */
export function keyName(key: string): string {
  return 'kv.' + key.replace(/[^A-Za-z0-9._-]/g, (c) => '_' + c.charCodeAt(0).toString(16));
}

async function readSecure(key: string): Promise<string | null> {
  const name = keyName(key);
  const head = await SecureStore.getItemAsync(name, OPTS);
  if (head === null) return null;
  const m = /^~(\d+)$/.exec(head);
  if (!m) return head;
  let out = '';
  for (let i = 0; i < Number(m[1]); i++) {
    const part = await SecureStore.getItemAsync(`${name}.${i}`, OPTS);
    if (part === null) return null; // torn write: treat as missing
    out += part;
  }
  return out;
}

async function removeSecure(key: string): Promise<void> {
  const name = keyName(key);
  const head = await SecureStore.getItemAsync(name, OPTS);
  const m = head ? /^~(\d+)$/.exec(head) : null;
  await SecureStore.deleteItemAsync(name, OPTS);
  if (m) for (let i = 0; i < Number(m[1]); i++) await SecureStore.deleteItemAsync(`${name}.${i}`, OPTS);
}

async function writeSecure(key: string, value: string): Promise<void> {
  await removeSecure(key);
  const name = keyName(key);
  if (value.length <= PIECE && !value.startsWith('~')) {
    await SecureStore.setItemAsync(name, value, OPTS);
    return;
  }
  const parts = Math.ceil(value.length / PIECE);
  for (let i = 0; i < parts; i++) await SecureStore.setItemAsync(`${name}.${i}`, value.slice(i * PIECE, (i + 1) * PIECE), OPTS);
  await SecureStore.setItemAsync(name, `~${parts}`, OPTS);
}

export const SecureKV = {
  async getItem(key: string): Promise<string | null> {
    const v = await readSecure(key);
    if (v !== null) return v;
    // First read after the update: move it out of the plain store.
    const old = await Storage.getItem(key);
    if (old === null) return null;
    await writeSecure(key, old);
    await Storage.removeItem(key);
    return old;
  },
  async setItem(key: string, value: string): Promise<void> {
    await writeSecure(key, value);
    await Storage.removeItem(key);
  },
  async removeItem(key: string): Promise<void> {
    await removeSecure(key);
    await Storage.removeItem(key);
  },
};
