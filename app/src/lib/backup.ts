// Cloud backup of the bar. Signed-in people get their bar, parties and friends copied to their account
// (Supabase table bar_backup, only they can read it), so a new or reset phone gets it all back.
// On by default once signed in; one switch in Settings turns it off and deletes the copy.
import Constants from 'expo-constants';
import type { Db } from '@/data/db';
import * as repo from '@/data/repos';
import { supabase } from './supabase';

const OFF_KEY = 'backup_off';
const AT_KEY = 'backup_at';
/** Back up at most this often on its own (Settings has "Back up now"). */
const EVERY_MS = 30 * 60_000;

export type BackupInfo = { bottles: number; updatedAt: string };

async function userId(): Promise<string | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.user.id ?? null;
}

export async function isBackupOn(db: Db): Promise<boolean> {
  return (await repo.kvGet(db, OFF_KEY)) !== '1';
}

export async function lastBackupAt(db: Db): Promise<string | null> {
  return repo.kvGet(db, AT_KEY);
}

/** Copies this phone's data to the account. Returns when it was saved, or null when not signed in. */
export async function backupNow(db: Db): Promise<string | null> {
  const sb = supabase();
  const uid = await userId();
  if (!sb || !uid) return null;
  const { data, bottles } = await repo.backupData(db);
  const at = new Date().toISOString();
  const { error } = await sb
    .from('bar_backup')
    .upsert({ user_id: uid, data, bottles, app_version: Constants.expoConfig?.version ?? null, updated_at: at }, { onConflict: 'user_id' });
  if (error) throw error;
  await repo.kvSet(db, AT_KEY, at);
  return at;
}

/** Quiet backup when the app goes to the background: signed in, switched on, not done in the last 30 minutes. */
export async function maybeBackup(db: Db, now = Date.now()): Promise<void> {
  if (!(await isBackupOn(db))) return;
  const last = await lastBackupAt(db);
  if (last && now - Date.parse(last) < EVERY_MS) return;
  // A new or reset phone with no bottles of its own must never wipe a good backup before
  // the person has had the chance to restore it.
  const own = await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM bar_item WHERE is_sample = 0');
  if (!own?.n) {
    const info = await backupInfo().catch(() => null);
    if (info && info.bottles > 0) return;
  }
  await backupNow(db).catch(() => {});
}

/** The account's backup: how many bottles and when. Null when there is none or not signed in. */
export async function backupInfo(): Promise<BackupInfo | null> {
  const sb = supabase();
  if (!sb || !(await userId())) return null;
  const { data, error } = await sb.from('bar_backup').select('bottles, updated_at').maybeSingle();
  if (error || !data) return null;
  return { bottles: data.bottles as number, updatedAt: data.updated_at as string };
}

/** Puts the account's backup on this phone, replacing what is here. Returns the bottle count. */
export async function restoreBackup(db: Db): Promise<number> {
  const sb = supabase();
  if (!sb || !(await userId())) throw new Error('Sign in first');
  const { data, error } = await sb.from('bar_backup').select('data').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('No backup yet');
  const n = await repo.restoreData(db, data.data as Record<string, unknown>);
  await repo.kvSet(db, AT_KEY, new Date().toISOString());
  return n;
}

/** Turns backup on or off. Off also deletes the copy on the server. */
export async function setBackupOn(db: Db, on: boolean): Promise<void> {
  await repo.kvSet(db, OFF_KEY, on ? '0' : '1');
  if (on) {
    await backupNow(db).catch(() => {});
    return;
  }
  const sb = supabase();
  if (sb && (await userId())) {
    const { error } = await sb.from('bar_backup').delete().not('user_id', 'is', null);
    if (error) throw error;
  }
  await repo.kvSet(db, AT_KEY, null);
}
