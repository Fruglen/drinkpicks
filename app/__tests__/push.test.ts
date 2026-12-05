jest.mock('expo-notifications', () => ({}));
jest.mock('@/lib/notifications', () => ({ askReminderPermission: jest.fn() }));
import { weekendBody, REMINDER_BODY } from '@/lib/reminder';
import { pushTokenFrom } from '@/lib/push';

const hex = 'ab'.repeat(32);

describe('push tokens', () => {
  it('tags Apple tokens with the push environment', () => {
    expect(pushTokenFrom('ios', hex, false)).toBe(`apns:prod:${hex}`);
    expect(pushTokenFrom('ios', hex.toUpperCase(), true)).toBe(`apns:dev:${hex}`);
  });
  it('rejects anything else', () => {
    expect(pushTokenFrom('android', hex, false)).toBeNull();
    expect(pushTokenFrom('ios', 'short', false)).toBeNull();
    expect(pushTokenFrom('ios', 42, false)).toBeNull();
  });
});

describe('weekend reminder text', () => {
  it('names empty bottles first', () => {
    expect(weekendBody([{ name: 'Tito’s', level: 0 }, { name: 'Patrón', level: 0.1 }])).toBe('Tito’s is empty. Update your bar or add it to Restock.');
  });
  it('names low bottles', () => {
    expect(weekendBody([{ name: 'A', level: 0.1 }, { name: 'B', level: 0.12 }, { name: 'C', level: 0.05 }, { name: 'D', level: 1 }])).toBe(
      'A, B and 1 more are running low. Take a minute to update your bar.',
    );
  });
  it('falls back to the general reminder', () => {
    expect(weekendBody([{ name: 'A', level: 1 }])).toBe(REMINDER_BODY);
    expect(weekendBody([])).toBe(REMINDER_BODY);
  });
});
