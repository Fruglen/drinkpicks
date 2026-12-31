// Supabase client (database, email sign-in, storage).
// Off until EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are set in app/.env.local.
// Only the publishable (anon) key ships in the app; Row Level Security protects every table.
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { SecureKV as Storage } from '@/lib/secure-kv';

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
export { authErrorText } from './sign-in-errors';

/** The signed-in session, or null. Updates on sign-in and sign-out. */
export function useSession(): Session | null {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    const sb = supabase();
    if (!sb) return;
    let alive = true;
    sb.auth.getSession().then(({ data }) => {
      if (alive) setSession(data.session);
    });
    const { data } = sb.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return session;
}

export async function signOut(): Promise<void> {
  await (await import('./push-device')).forgetPushDevice();
  await supabase()?.auth.signOut();
}

/** Signs out on every phone and computer this account is signed in on, this one too. */
export async function signOutEverywhere(): Promise<void> {
  const sb = supabase();
  if (!sb) return;
  await (await import('./push-device')).forgetPushDevice();
  const { error } = await sb.auth.signOut({ scope: 'global' });
  if (error) throw error;
}

/** Deletes the account on the server (every row cascades), then signs out on this phone. */
export async function deleteMyAccount(): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error('Accounts are off');
  // Invite photo files are not rows, so they don't cascade: remove them first.
  await (await import('./invites')).deleteAllInviteFiles().catch(() => {});
  const { error } = await sb.rpc('delete_my_account');
  if (error) throw error;
  await sb.auth.signOut({ scope: 'local' });
}

/** The iPhone client ID from Google Cloud (project "drinkpicks"). A public ID, not a secret. */
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';
/** True when this build can offer Sign in with Google. */
export const googleSignInOn = GOOGLE_IOS_CLIENT_ID.length > 0;

/**
 * Sign in with Google (Google's own sheet), then hand Google's id token to Supabase.
 * Asks only for name and email. Returns the first name, or null if the user cancelled.
 */
export async function signInWithGoogle(): Promise<{ name: string | null } | null> {
  const sb = supabase();
  if (!sb || !googleSignInOn) throw new Error('Sign-in is off');
  const G = await import('@react-native-google-signin/google-signin');
  G.GoogleSignin.configure({ iosClientId: GOOGLE_IOS_CLIENT_ID });
  let res;
  try {
    res = await G.GoogleSignin.signIn();
  } catch (e) {
    if (G.isErrorWithCode(e) && (e.code === G.statusCodes.SIGN_IN_CANCELLED || e.code === G.statusCodes.IN_PROGRESS)) return null;
    throw e;
  }
  if (!G.isSuccessResponse(res)) return null;
  const token = res.data.idToken;
  if (!token) throw new Error('Google did not return a sign-in token');
  const { error } = await sb.auth.signInWithIdToken({ provider: 'google', token });
  if (error) throw error;
  return { name: res.data.user.givenName ?? res.data.user.name ?? null };
}

/**
 * Sign in with Apple (native sheet), then hand Apple's id token to Supabase.
 * A random nonce is hashed for Apple and sent raw to Supabase, which checks they match.
 * Returns the display name Apple gave (first sign-in only), or null if the user cancelled.
 */
export async function signInWithApple(): Promise<{ name: string | null } | null> {
  const sb = supabase();
  if (!sb) throw new Error('Sign-in is off');
  const Apple = await import('expo-apple-authentication');
  const Crypto = await import('expo-crypto');
  const raw = Crypto.randomUUID() + Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw);
  let cred;
  try {
    cred = await Apple.signInAsync({
      requestedScopes: [Apple.AppleAuthenticationScope.FULL_NAME, Apple.AppleAuthenticationScope.EMAIL],
      nonce: hashed,
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return null;
    throw e;
  }
  if (!cred.identityToken) throw new Error('Apple did not return a sign-in token');
  const { error } = await sb.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: raw });
  if (error) throw error;
  return { name: cred.fullName?.givenName ?? null };
}
