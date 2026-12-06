// Links from "Confirm your email" and "Reset your password" emails.
import { AUTH_REDIRECT, parseAuthLink, setPendingAuthLink, takePendingAuthLink } from '@/lib/auth-links';

describe('sign-in email links', () => {
  it('reads a password reset link', () => {
    const l = parseAuthLink('drinkpicks://auth#access_token=aaa&expires_in=3600&refresh_token=bbb&token_type=bearer&type=recovery');
    expect(l).toEqual({ kind: 'session', accessToken: 'aaa', refreshToken: 'bbb', type: 'recovery' });
  });

  it('reads a confirm email link, also on the old sign-in path', () => {
    expect(parseAuthLink('drinkpicks://auth#access_token=a&refresh_token=b&type=signup')).toMatchObject({ kind: 'session', type: 'signup' });
    expect(parseAuthLink('drinkpicks://sign-in#access_token=a&refresh_token=b&type=signup')).toMatchObject({ kind: 'session', type: 'signup' });
  });

  it('says plainly when a link expired or was used', () => {
    const l = parseAuthLink('drinkpicks://auth#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
    expect(l).toEqual({ kind: 'error', text: 'That link has expired or was already used. Ask for a new one below.' });
    expect(parseAuthLink('drinkpicks://auth?error=access_denied&error_code=otp_expired')).toMatchObject({ kind: 'error' });
  });

  it('ignores every other app link', () => {
    expect(parseAuthLink('drinkpicks://invite/abc')).toBeNull();
    expect(parseAuthLink('drinkpicks://wishlist?item=1')).toBeNull();
    expect(parseAuthLink(null)).toBeNull();
  });

  it('hands a link to the /auth screen once', () => {
    setPendingAuthLink({ kind: 'error', text: 'x' });
    expect(takePendingAuthLink()).toEqual({ kind: 'error', text: 'x' });
    expect(takePendingAuthLink()).toBeNull();
  });

  it('sends people back to a path the Supabase redirect list allows', () => {
    expect(AUTH_REDIRECT).toMatch(/^drinkpicks:\/\//);
  });
});

describe('each email link is used once', () => {
  it('lets the app leave the reset screen without bouncing back', () => {
    const { firstTimeFor, markHandled } = jest.requireActual('@/lib/auth-links') as typeof import('@/lib/auth-links');
    const url = 'drinkpicks://auth#access_token=z&refresh_token=y&type=recovery';
    markHandled(url);
    expect(firstTimeFor(url)).toBe(false);
    expect(firstTimeFor('drinkpicks://auth#access_token=new&refresh_token=y&type=recovery')).toBe(true);
  });
});
