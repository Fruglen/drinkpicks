// Weekend bar check reminder timing. Pure, unit tested (no expo imports).
import { isEmpty, isLow } from './levels';
export const REMINDER_ID = 'weekend-check';
export const REMINDER_BODY = 'Weekend bar check: snap one photo or tap what ran low.';

/**
 * The weekend reminder's text. It names the bottles that are empty or low, so the person knows what to
 * update or put on their restock list. No "drink more" wording: it is about keeping the bar list right.
 */
export function weekendBody(bottles: { name: string; level: number }[]): string {
  const empty = bottles.filter((b) => isEmpty(b.level)).map((b) => b.name);
  const low = bottles.filter((b) => isLow(b.level) && !isEmpty(b.level)).map((b) => b.name);
  const names = (list: string[]) => (list.length > 2 ? `${list.slice(0, 2).join(', ')} and ${list.length - 2} more` : list.join(' and '));
  if (empty.length) return `${names(empty)} ${empty.length === 1 ? 'is' : 'are'} empty. Update your bar or add ${empty.length === 1 ? 'it' : 'them'} to Restock.`;
  if (low.length) return `${names(low)} ${low.length === 1 ? 'is' : 'are'} running low. Take a minute to update your bar.`;
  return REMINDER_BODY;
}
const DAY = 24 * 60 * 60 * 1000;
/** Skip a reminder if the bar was updated this recently before it would fire. */
export const SKIP_IF_UPDATED_WITHIN = 3 * DAY;

/**
 * Next time the reminder should fire.
 * weekday: 1 = Sunday ... 7 = Saturday. hhmm: "18:00".
 * If the bar was updated within 3 days before that time, move on a week.
 */
export function nextReminderAt(now: Date, weekday: number, hhmm: string, lastUpdate: string | null): Date {
  const [h, m] = hhmm.split(':').map((n) => Number(n) || 0);
  const at = new Date(now);
  at.setHours(h, m, 0, 0);
  at.setDate(at.getDate() + ((weekday - 1 - now.getDay() + 7) % 7));
  if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 7);
  if (lastUpdate) {
    const last = new Date(lastUpdate).getTime();
    while (Number.isFinite(last) && at.getTime() - last < SKIP_IF_UPDATED_WITHIN) at.setDate(at.getDate() + 7);
  }
  return at;
}

/**
 * When to remind a guest to buy the bottle they claimed: the Friday before the party at 10 am
 * (or the party day at 10 am when the party is on a Friday or sooner than that Friday).
 * Null when that time has passed or is under an hour away.
 */
export function claimReminderAt(startsAt: string, now: Date): Date | null {
  const party = new Date(startsAt);
  if (Number.isNaN(party.getTime())) return null;
  const at = new Date(party);
  at.setHours(10, 0, 0, 0);
  // Back to the Friday on or before the party day.
  at.setDate(at.getDate() - ((at.getDay() - 5 + 7) % 7));
  const soon = now.getTime() + 60 * 60 * 1000;
  if (at.getTime() < soon) {
    const day = new Date(party);
    day.setHours(10, 0, 0, 0);
    if (day.getTime() >= soon && day.getTime() < party.getTime()) return day;
    return null;
  }
  return at.getTime() < party.getTime() ? at : null;
}

/** The next 1st-of-the-month recap, at 6 PM. */
export function nextRecapAt(now = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth() + 1, 1, 18, 0, 0);
}
