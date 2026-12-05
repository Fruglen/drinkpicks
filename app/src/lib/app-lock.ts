// App Lock: ask for Face ID (or Touch ID, or the phone passcode) when Drinkpicks opens.
// Off by default. The choice lives only on this phone (kv, not backed up).
import * as LocalAuthentication from 'expo-local-authentication';
import type { Db } from '@/data/db';
import * as repo from '@/data/repos';

const KEY = 'app_lock';
/** Coming back within this long does not ask again. */
export const GRACE_MS = 60_000;

export async function isLockOn(db: Db): Promise<boolean> {
  return (await repo.kvGet(db, KEY)) === '1';
}

export async function setLockOn(db: Db, on: boolean): Promise<void> {
  await repo.kvSet(db, KEY, on ? '1' : null);
}

/** "Face ID", "Touch ID" or "Passcode", for button labels. */
export async function unlockName(): Promise<string> {
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync().catch((): LocalAuthentication.AuthenticationType[] => []);
  const enrolled = await LocalAuthentication.isEnrolledAsync().catch(() => false);
  if (enrolled && types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) return 'Face ID';
  if (enrolled && types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) return 'Touch ID';
  return 'Passcode';
}

/** True when this phone has Face ID, Touch ID or at least a passcode set up. */
export async function canLock(): Promise<boolean> {
  const level = await LocalAuthentication.getEnrolledLevelAsync().catch(() => LocalAuthentication.SecurityLevel.NONE);
  return level !== LocalAuthentication.SecurityLevel.NONE;
}

/** Shows the Face ID (or passcode) prompt. True when the person passed. */
export async function unlock(promptMessage = 'Unlock Drinkpicks'): Promise<boolean> {
  try {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage, fallbackLabel: 'Use Passcode', disableDeviceFallback: false });
    return r.success;
  } catch {
    return false;
  }
}

/** Should the app lock again, given when it went to the background? */
export function shouldRelock(backgroundAt: number | null, now: number, graceMs = GRACE_MS): boolean {
  return backgroundAt != null && now - backgroundAt >= graceMs;
}
