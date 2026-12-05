jest.mock('expo-local-authentication', () => ({}));
import { GRACE_MS, shouldRelock } from '@/lib/app-lock';

test('locks again only after a minute away', () => {
  expect(shouldRelock(null, 1_000_000)).toBe(false);
  expect(shouldRelock(1_000_000, 1_000_000 + GRACE_MS - 1)).toBe(false);
  expect(shouldRelock(1_000_000, 1_000_000 + GRACE_MS)).toBe(true);
});
