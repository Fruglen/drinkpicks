import { deviceLabel, newSessions, type DeviceSession } from '@/lib/device-label';

describe('deviceLabel', () => {
  it('names the app on an iPhone', () => {
    expect(deviceLabel('Drinkpicks/12 CFNetwork/3826 Darwin/25.0.0')).toBe('Drinkpicks on iPhone');
  });
  it('names browsers', () => {
    expect(deviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15')).toBe('Safari on Mac');
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36')).toBe('Chrome on Windows');
    expect(deviceLabel('Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1')).toBe('Safari on iPad');
  });
  it('falls back plainly', () => {
    expect(deviceLabel('')).toBe('This app');
    expect(deviceLabel('curl/8')).toBe('Unknown device');
  });
});

describe('newSessions', () => {
  const s = (id: string, current = false): DeviceSession => ({ id, createdAt: '', lastUsedAt: '', userAgent: '', current });
  it('lists only sign-ins this phone has not seen, never this one', () => {
    expect(newSessions([s('a', true), s('b'), s('c')], ['b']).map((d) => d.id)).toEqual(['c']);
  });
});
