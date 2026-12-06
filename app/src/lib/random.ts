// Random strings from the phone's secure random source (not Math.random, which can be guessed).
import { getRandomValues } from 'expo-crypto';

function bytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  // Web Crypto when the runtime has it (Node in tests), else the phone's native secure random (expo-crypto).
  const web = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  if (web?.getRandomValues) web.getRandomValues(out);
  else getRandomValues(out);
  return out;
}

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** Letters and digits, evenly spread (bytes 248 and up are skipped so no letter is more likely). */
export function randomString(len: number): string {
  let s = '';
  while (s.length < len) {
    for (const b of bytes(len * 2)) {
      if (b >= 248) continue;
      s += ABC[b % ABC.length];
      if (s.length === len) break;
    }
  }
  return s;
}

/** RFC 4122 version 4 id. */
export function randomUuid(): string {
  const b = bytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
