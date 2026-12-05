import { claimReminderAt, nextRecapAt, nextReminderAt, rsvpNudgeAt } from '@/lib/reminder';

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

describe('claimReminderAt', () => {
  // 2026-12-12 is a Saturday.
  const sat = new Date(2026, 11, 12, 20, 0).toISOString();

  it('reminds on the Friday before a Saturday party, at 10 AM', () => {
    const at = claimReminderAt(sat, tue)!;
    expect(at.getDay()).toBe(5);
    expect(at.getDate()).toBe(11);
    expect(at.getHours()).toBe(10);
  });

  it('uses the party day when that Friday has passed', () => {
    const at = claimReminderAt(sat, new Date(2026, 11, 11, 18, 0))!;
    expect(at.getDate()).toBe(12);
    expect(at.getHours()).toBe(10);
  });

  it('a Friday-night party gets its reminder that morning', () => {
    const fri = new Date(2026, 11, 11, 20, 0).toISOString();
    expect(claimReminderAt(fri, tue)!.getDate()).toBe(11);
  });

  it('nothing when it is too late', () => {
    expect(claimReminderAt(sat, new Date(2026, 11, 12, 15, 0))).toBeNull();
    expect(claimReminderAt('not a date', tue)).toBeNull();
  });
});

test('monthly recap goes out at 6 PM on the 1st of next month', () => {
  const at = nextRecapAt(new Date(2026, 11, 5, 14, 0));
  expect([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours()]).toEqual([2027, 0, 1, 18]);
});

describe('rsvpNudgeAt', () => {
  it('asks at 6 PM three days before the party', () => {
    const at = rsvpNudgeAt('2026-12-19T20:00:00', new Date('2026-12-05T12:00:00'))!;
    expect(at.getDate()).toBe(16);
    expect(at.getHours()).toBe(18);
  });
  it('waits at least 12 hours after the invite was opened', () => {
    const now = new Date('2026-12-17T12:00:00');
    const at = rsvpNudgeAt('2026-12-19T20:00:00', now)!;
    expect(at.getTime()).toBe(now.getTime() + 12 * 3600_000);
  });
  it('gives up when the party is too close', () => {
    expect(rsvpNudgeAt('2026-12-06T02:00:00', new Date('2026-12-05T12:00:00'))).toBeNull();
    expect(rsvpNudgeAt('nope', new Date())).toBeNull();
  });
});
