import { authErrorText, providerErrorText } from '@/lib/sign-in-errors';

describe('sign-in errors', () => {
  it('keeps plain email errors', () => {
    expect(authErrorText('Invalid login credentials')).toBe('That email and password do not match.');
    expect(authErrorText('boom')).toBe('Something went wrong. Try again.');
  });

  it('shows the Apple code and an iCloud hint', () => {
    const t = providerErrorText('Apple', { code: 'ERR_REQUEST_UNKNOWN', message: 'The authorization attempt failed for an unknown reason' });
    expect(t).toContain('Apple sign-in did not work.');
    expect(t).toContain('Apple Account in Settings');
    expect(t).toContain('ERR_REQUEST_UNKNOWN');
  });

  it('says when the server turned the token down', () => {
    const t = providerErrorText('Google', new Error('Unacceptable audience in id_token'));
    expect(t).toContain('Our server turned this sign-in down');
    expect(t).toContain('audience');
  });

  it('uses the plain words when there are some', () => {
    expect(providerErrorText('Apple', new Error('Network request failed'))).toBe('No connection. Try again when you are online.');
  });

  it('copes with odd values', () => {
    expect(providerErrorText('Google', 'weird')).toContain('(weird)');
    expect(providerErrorText('Google', null)).toContain('Google sign-in did not work.');
  });
});
