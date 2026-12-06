/** @jest-environment node */
// Secrets move from the plain store into the keychain, long values split into pieces.
const mockKeychain = new Map<string, string>();
const mockPlain = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 0,
  getItemAsync: async (k: string) => mockKeychain.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => {
    if (!/^[A-Za-z0-9._-]+$/.test(k)) throw new Error('bad key ' + k);
    if (v.length > 2048) throw new Error('too long');
    mockKeychain.set(k, v);
  },
  deleteItemAsync: async (k: string) => {
    mockKeychain.delete(k);
  },
}));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockPlain.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockPlain.set(k, v),
    removeItem: async (k: string) => void mockPlain.delete(k),
  },
}));

import { keyName, SecureKV } from '@/lib/secure-kv';

beforeEach(() => {
  mockKeychain.clear();
  mockPlain.clear();
});

describe('keychain store', () => {
  it('keeps a long sign-in session in pieces and reads it back whole', async () => {
    const session = JSON.stringify({ access_token: 'a'.repeat(1500), refresh_token: 'r'.repeat(900), user: { id: 'u1' } });
    await SecureKV.setItem('sb-wtw-auth-token', session);
    expect(await SecureKV.getItem('sb-wtw-auth-token')).toBe(session);
    expect([...mockKeychain.values()].every((v) => v.length <= 2048)).toBe(true);
    await SecureKV.removeItem('sb-wtw-auth-token');
    expect(mockKeychain.size).toBe(0);
  });

  it('moves an old value out of the plain store on first read', async () => {
    mockPlain.set('vote_key', 'abc123');
    expect(await SecureKV.getItem('vote_key')).toBe('abc123');
    expect(mockPlain.has('vote_key')).toBe(false);
    expect(mockKeychain.get(keyName('vote_key'))).toBe('abc123');
  });

  it('shortens a long value to a short one without leftovers', async () => {
    await SecureKV.setItem('k', 'x'.repeat(5000));
    await SecureKV.setItem('k', 'short');
    expect(await SecureKV.getItem('k')).toBe('short');
    expect(mockKeychain.size).toBe(1);
  });

  it('makes key names the keychain accepts', () => {
    expect(keyName('invite:edit/ab cd')).toMatch(/^[A-Za-z0-9._-]+$/);
    expect(keyName('a:b')).not.toBe(keyName('a/b'));
  });

  it('keeps a value that starts with ~ safe', async () => {
    await SecureKV.setItem('t', '~3');
    expect(await SecureKV.getItem('t')).toBe('~3');
  });
});
