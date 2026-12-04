import { nextReminderAt } from '@/lib/reminder';

// Local-time dates. 2026-12-01 is a Tuesday.
const tue = new Date(2026, 11, 1, 9, 0);

describe('nextReminderAt', () => {
  it('picks the coming Thursday at 6 PM', () => {
    const at = nextReminderAt(tue, 5, '18:00', null);
    expect(at.getDay()).toBe(4);
    expect(at.getDate()).toBe(3);
    expect(at.getHours()).toBe(18);
  });

  it('rolls to next week when today is the day but the time has passed', () => {
    const thuNight = new Date(2026, 11, 3, 19, 0);
    expect(nextReminderAt(thuNight, 5, '18:00', null).getDate()).toBe(10);
  });

  it('fires later today when the time has not passed', () => {
    const thuMorning = new Date(2026, 11, 3, 8, 0);
    expect(nextReminderAt(thuMorning, 5, '18:00', null).getDate()).toBe(3);
  });

  it('skips a week when the bar was updated in the 3 days before', () => {
    const updated = new Date(2026, 11, 1, 20, 0).toISOString(); // Tue night
    expect(nextReminderAt(tue, 5, '18:00', updated).getDate()).toBe(10);
  });

  it('does not skip when the last update is older than 3 days', () => {
    const updated = new Date(2026, 10, 29, 12, 0).toISOString(); // Sun before
    expect(nextReminderAt(tue, 5, '18:00', updated).getDate()).toBe(3);
  });

  it('handles Sunday (1) and Saturday (7)', () => {
    expect(nextReminderAt(tue, 1, '10:30', null).getDay()).toBe(0);
    expect(nextReminderAt(tue, 7, '10:30', null).getDay()).toBe(6);
  });
});
