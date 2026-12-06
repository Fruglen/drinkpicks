// Links from Drinkpicks sign-in emails: "Confirm your email" and "Reset your password".
// The email link goes to Supabase, which sends the phone to drinkpicks://auth#access_token=...&type=recovery
// (or #error_code=otp_expired when the link is old). The app turns that into a signed-in session.
import { supabase } from './supabase';

/** Where sign-in emails send people back to. Must match the Supabase Auth redirect list (drinkpicks://**). */
export const AUTH_REDIRECT = 'drinkpicks://auth';

export type AuthLink =
  | { kind: 'session'; accessToken: string; refreshToken: string; type: 'recovery' | 'signup' | 'other' }
  | { kind: 'error'; text: string };

/** Reads a sign-in email link. Null when the URL is not one (any other drinkpicks:// link). */
export function parseAuthLink(url: string | null | undefined): AuthLink | null {
  if (!url) return null;
  const hash = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  // Tokens come after #; Supabase puts some errors after ?. Read both.
  const p = new URLSearchParams(query);
  for (const [k, v] of new URLSearchParams(hash)) p.set(k, v);
  const accessToken = p.get('access_token');
  const refreshToken = p.get('refresh_token');
  const errorCode = p.get('error_code') ?? p.get('error');
  if (accessToken && refreshToken) {
    const t = p.get('type');
    return { kind: 'session', accessToken, refreshToken, type: t === 'recovery' ? 'recovery' : t === 'signup' || t === 'email' ? 'signup' : 'other' };
  }
  if (errorCode) return { kind: 'error', text: authLinkErrorText(errorCode, p.get('error_description') ?? '') };
  return null;
}

/** Plain words for a link that did not work. */
export function authLinkErrorText(code: string, description = ''): string {
  const c = `${code} ${description}`.toLowerCase();
  if (c.includes('expired') || c.includes('otp')) return 'That link has expired or was already used. Ask for a new one below.';
  if (c.includes('access_denied')) return 'That link did not work. Ask for a new one below.';
  return 'That link did not work. Try again, or ask for a new one below.';
}

/** Signs in with the tokens from the email link. */
export async function signInFromLink(link: Extract<AuthLink, { kind: 'session' }>): Promise<{ email: string | null }> {
  const sb = supabase();
  if (!sb) throw new Error('Accounts are off');
  const { data, error } = await sb.auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken });
  if (error) throw error;
  return { email: data.user?.email ?? null };
}

/** Sends the "Reset your password" email. Says nothing about whether the email has an account. */
export async function sendPasswordReset(email: string): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error('Accounts are off');
  const { error } = await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: AUTH_REDIRECT });
  if (error) throw error;
}

/** Sends the "Confirm your email" email again. */
export async function resendConfirm(email: string): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error('Accounts are off');
  const { error } = await sb.auth.resend({ type: 'signup', email: email.trim().toLowerCase(), options: { emailRedirectTo: AUTH_REDIRECT } });
  if (error) throw error;
}

/** Saves a new password for the signed-in account (after a reset link). */
export async function setNewPassword(password: string): Promise<void> {
  const sb = supabase();
  if (!sb) throw new Error('Accounts are off');
  const { error } = await sb.auth.updateUser({ password });
  if (error) throw error;
}

// The link that opened the app, kept until the /auth screen reads it.
let pending: AuthLink | null = null;
export function setPendingAuthLink(l: AuthLink | null) {
  pending = l;
}
export function takePendingAuthLink(): AuthLink | null {
  const l = pending;
  pending = null;
  return l;
}

// Each link is used once. The URL that opened the app stays the same after we leave /auth,
// so remember which ones were handled, or the app would bounce back to /auth.
const handledUrls = new Set<string>();
/** True the first time for a URL, false after. */
export function firstTimeFor(url: string): boolean {
  if (handledUrls.has(url)) return false;
  handledUrls.add(url);
  return true;
}
export function markHandled(url: string | null | undefined) {
  if (url) handledUrls.add(url);
}
