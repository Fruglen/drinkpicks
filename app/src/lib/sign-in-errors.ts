// Plain words for sign-in errors. Apple and Google errors also show their short code,
// so a tester can tell us exactly what went wrong.

const GENERIC = 'Something went wrong. Try again.';

/** Email and password errors from Supabase. */
export function authErrorText(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'That email and password do not match.';
  if (m.includes('email not confirmed')) return 'Open the email we sent you and tap the link first.';
  if (m.includes('already registered')) return 'That email already has an account. Sign in instead.';
  if (m.includes('rate limit')) return 'Too many tries. Wait a minute and try again.';
  if (m.includes('network')) return 'No connection. Try again when you are online.';
  return GENERIC;
}

/**
 * Apple or Google sign-in errors. `text` is the plain hint people read first.
 * `detail` is the short error code, shown small underneath so a tester can report it.
 */
export function providerErrorText(provider: 'Apple' | 'Google', e: unknown): { text: string; detail: string | null } {
  const err = (e ?? {}) as { code?: string | number; message?: string };
  const message = typeof err.message === 'string' ? err.message : String(e);
  const plain = authErrorText(message);
  if (plain !== GENERIC) return { text: plain, detail: null };
  const code = err.code != null ? String(err.code) : '';
  const m = message.toLowerCase();
  let hint = 'Try again, or use your email.';
  if (provider === 'Apple' && (code === 'ERR_REQUEST_UNKNOWN' || code === 'ERR_REQUEST_FAILED' || m.includes('1000'))) {
    hint = 'Check you are signed in to your Apple Account in Settings, then try again.';
  } else if (m.includes('audience') || m.includes('provider is not enabled') || m.includes('nonce')) {
    hint = 'Our server turned this sign-in down. Use your email for now.';
  }
  const detail = [code, message].filter((s) => s && s !== 'undefined').join(': ').slice(0, 140);
  return { text: `${provider} sign-in did not work. ${hint}`, detail: detail ? `Error: ${detail}` : null };
}
