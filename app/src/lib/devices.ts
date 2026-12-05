// Signed-in devices (Settings > Devices). Reads the account's sessions through my_sessions(),
// signs one out through end_my_session(). Remembers which sign-ins this phone has seen, so a new
// one shows an alert once.
import type { Db } from '@/data/db';
import * as repo from '@/data/repos';
import { newSessions, type DeviceSession } from './device-label';
import { supabase } from './supabase';

const SEEN_KEY = 'seen_sessions';

export async function listDevices(): Promise<DeviceSession[]> {
  const sb = supabase();
  if (!sb) return [];
  const { data, error } = await sb.rpc('my_sessions');
  if (error) throw error;
  return ((data ?? []) as { id: string; created_at: string; last_used_at: string; user_agent: string; current: boolean }[]).map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    lastUsedAt: r.last_used_at,
    userAgent: r.user_agent,
    current: !!r.current,
  }));
}

export async function signOutDevice(id: string): Promise<boolean> {
  const sb = supabase();
  if (!sb) return false;
  const { data, error } = await sb.rpc('end_my_session', { p_session: id });
  if (error) throw error;
  return !!data;
}

async function seenIds(db: Db): Promise<string[] | null> {
  const raw = await repo.kvGet(db, SEEN_KEY);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : null;
  } catch {
    return null;
  }
}

/** Marks every listed sign-in as seen. */
export async function markSeen(db: Db, sessions: DeviceSession[]): Promise<void> {
  await repo.kvSet(db, SEEN_KEY, JSON.stringify(sessions.map((s) => s.id).slice(0, 40)));
}

/**
 * Sign-ins since this phone last looked. The first check only remembers what is there,
 * so signing in on a new phone never warns about the old ones.
 */
export async function checkNewSignIns(db: Db): Promise<DeviceSession[]> {
  const sessions = await listDevices();
  const seen = await seenIds(db);
  await markSeen(db, sessions);
  if (!seen) return [];
  return newSessions(sessions, seen);
}
