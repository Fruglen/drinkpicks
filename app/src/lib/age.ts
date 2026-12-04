// Neutral age gate: people type their birth date (we never suggest an answer) and must be 21+.
// Only "confirmed on <date>" is saved. The birth date itself is never stored or sent.

export const MIN_AGE = 21;
export const AGE_BLOCK_KEY = 'age_blocked_until';

/** Whole years between a birth date and `now`. Null when the date is not real. */
export function ageOn(year: number, month: number, day: number, now = new Date()): number | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const birth = new Date(year, month - 1, day);
  if (birth.getFullYear() !== year || birth.getMonth() !== month - 1 || birth.getDate() !== day) return null;
  if (birth > now) return null;
  let age = now.getFullYear() - year;
  if (now.getMonth() < month - 1 || (now.getMonth() === month - 1 && now.getDate() < day)) age -= 1;
  return age;
}

export function checkAge(y: string, m: string, d: string, now = new Date()): 'ok' | 'under' | 'invalid' {
  const age = ageOn(Number(y), Number(m), Number(d), now);
  if (age === null || age > 120) return 'invalid';
  return age >= MIN_AGE ? 'ok' : 'under';
}

/** After an under-21 answer the gate stays closed for a day, so the answer can't just be retried. */
export const blockedUntil = (now = new Date()) => new Date(now.getTime() + 24 * 3_600_000).toISOString();
