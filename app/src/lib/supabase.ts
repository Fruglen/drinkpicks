// Supabase client (database, email sign-in, storage).
// Off until EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are set in app/.env.local.
// Only the publishable (anon) key ships in the app; Row Level Security protects every table.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import Storage from 'expo-sqlite/kv-store';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseOn = () => !!url && !!anonKey;

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient | null {
  if (!isSupabaseOn()) return null;
  if (!client) {
    client = createClient(url, anonKey, {
      auth: { storage: Storage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    });
    // Refresh the session only while the app is in front.
    AppState.addEventListener('change', (s) => {
      if (s === 'active') client?.auth.startAutoRefresh();
      else client?.auth.stopAutoRefresh();
    });
  }
  return client;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 8;

/** Plain-words messages for the sign-in screen. */
export function authErrorText(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'That email and password do not match.';
  if (m.includes('email not confirmed')) return 'Open the email we sent you and tap the link first.';
  if (m.includes('already registered')) return 'That email already has an account. Sign in instead.';
  if (m.includes('rate limit')) return 'Too many tries. Wait a minute and try again.';
  if (m.includes('network')) return 'No connection. Try again when you are online.';
  return 'Something went wrong. Try again.';
}
