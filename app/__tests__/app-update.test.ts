import { compareVersions, decideUpdate, mergePolicy, SNOOZE_MS, type UpdatePolicy } from '@/lib/app-update';

const policy = (p: Partial<UpdatePolicy>): UpdatePolicy => ({ minVersion: null, latestVersion: null, message: null, ...p });
const NOW = 1_800_000_000_000;

test('compares versions by number, not text', () => {
  expect(compareVersions('1.0.10', '1.0.9')).toBe(1);
  expect(compareVersions('1.0', '1.0.0')).toBe(0);
  expect(compareVersions('0.9.9', '1.0.0')).toBe(-1);
  expect(compareVersions('2.1.0', '2.0.12')).toBe(1);
});

test('nothing when current is the newest', () => {
  expect(decideUpdate('1.0.1', policy({ latestVersion: '1.0.1' }), null, NOW)).toEqual({ kind: 'none' });
});

test('soft card for a newer version, hidden for 3 days after Not now', () => {
  const p = policy({ latestVersion: '1.0.2' });
  expect(decideUpdate('1.0.1', p, null, NOW)).toEqual({ kind: 'soft', latest: '1.0.2' });
  expect(decideUpdate('1.0.1', p, { version: '1.0.2', at: NOW - 1000 }, NOW)).toEqual({ kind: 'none' });
  expect(decideUpdate('1.0.1', p, { version: '1.0.2', at: NOW - SNOOZE_MS }, NOW)).toEqual({ kind: 'soft', latest: '1.0.2' });
  // Putting off an older version does not hide a newer one.
  expect(decideUpdate('1.0.1', policy({ latestVersion: '1.0.3' }), { version: '1.0.2', at: NOW }, NOW).kind).toBe('soft');
});

test('hard screen below the minimum, and Not now cannot skip it', () => {
  const p = policy({ minVersion: '1.0.2', latestVersion: '1.0.3' });
  expect(decideUpdate('1.0.1', p, { version: '1.0.3', at: NOW }, NOW)).toEqual({ kind: 'hard', latest: '1.0.3' });
  expect(decideUpdate('1.0.2', p, null, NOW).kind).toBe('soft');
});

test('a minimum above the newest version is ignored, so a typo never locks everyone out', () => {
  expect(decideUpdate('1.0.1', policy({ minVersion: '9.0.0', latestVersion: '1.0.1' }), null, NOW)).toEqual({ kind: 'none' });
});

test('bad data never blocks', () => {
  expect(decideUpdate('1.0.1', mergePolicy({ minVersion: 'banana', latestVersion: '' }, 'x.y'), null, NOW)).toEqual({ kind: 'none' });
});

test('the App Store listing and the server row: the newer latest wins, minimum only from the server', () => {
  expect(mergePolicy({ minVersion: '1.0.0', latestVersion: '1.0.1' }, '1.0.2')).toEqual({ minVersion: '1.0.0', latestVersion: '1.0.2', message: null });
  expect(mergePolicy(null, '1.0.2')).toEqual({ minVersion: null, latestVersion: '1.0.2', message: null });
});
