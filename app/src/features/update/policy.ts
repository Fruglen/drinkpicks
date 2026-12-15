// Reads the update policy: Supabase app_versions (when accounts are on) and the App Store's own
// listing. Any failure means "no prompt": the app never blocks because a check could not run.
import Constants from 'expo-constants';
import Storage from 'expo-sqlite/kv-store';
import { mergePolicy, type UpdatePolicy } from '@/lib/app-update';
import { supabase } from '@/lib/supabase';

export const APP_STORE_ID = '6843288485';
export const BUNDLE_ID = 'com.futuremk.drinkpicks';
/** Opens the App Store app straight on the Drinkpicks page. */
export const STORE_URL = `itms-apps://apps.apple.com/app/id${APP_STORE_ID}`;
export const STORE_WEB_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

const SNOOZE_KEY = 'update.snooze';
const TIMEOUT_MS = 6000;

export function currentVersion(): string {
  return Constants.expoConfig?.version ?? '0.0.0';
}

async function withTimeout<T>(p: PromiseLike<T>): Promise<T | null> {
  return Promise.race([Promise.resolve(p), new Promise<null>((r) => setTimeout(() => r(null), TIMEOUT_MS))]).catch(() => null);
}

async function serverPolicy(): Promise<Partial<UpdatePolicy> | null> {
  const sb = supabase();
  if (!sb) return null;
  const res = await withTimeout(
    sb.from('app_versions').select('min_version, latest_version, message').eq('platform', 'ios').maybeSingle(),
  );
  const row = res && !res.error ? (res.data as { min_version?: string; latest_version?: string; message?: string } | null) : null;
  if (!row) return null;
  return { minVersion: row.min_version ?? null, latestVersion: row.latest_version ?? null, message: row.message ?? null };
}

async function storeVersion(): Promise<string | null> {
  const res = await withTimeout(fetch(`https://itunes.apple.com/lookup?bundleId=${BUNDLE_ID}&country=us&t=${Date.now()}`));
  if (!res || !res.ok) return null;
  const json = (await res.json().catch(() => null)) as { results?: { version?: string }[] } | null;
  return json?.results?.[0]?.version ?? null;
}

export async function loadPolicy(): Promise<UpdatePolicy> {
  const [server, store] = await Promise.all([serverPolicy().catch(() => null), storeVersion().catch(() => null)]);
  return mergePolicy(server, store);
}

export async function readSnooze(): Promise<{ version: string; at: number } | null> {
  try {
    const raw = await Storage.getItem(SNOOZE_KEY);
    const v = raw ? (JSON.parse(raw) as { version?: string; at?: number }) : null;
    return v && typeof v.version === 'string' && typeof v.at === 'number' ? { version: v.version, at: v.at } : null;
  } catch {
    return null;
  }
}

export async function snooze(version: string): Promise<void> {
  await Storage.setItem(SNOOZE_KEY, JSON.stringify({ version, at: Date.now() })).catch(() => {});
}
