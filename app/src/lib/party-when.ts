// The day and time choices when planning a party. Today is offered while there is still an hour left to start.
export const PARTY_HOURS = [17, 18, 19, 20, 21, 22, 23] as const;

export const partyHourLabel = (h: number) => `${h % 12 || 12} PM`;

/** The start hours still open on a day. `dayOffset` 0 is today, when hours that have begun are gone. */
export function openHours(dayOffset: number | null, now: Date): number[] {
  return dayOffset === 0 ? PARTY_HOURS.filter((h) => h > now.getHours()) : [...PARTY_HOURS];
}

/** The first day to offer: 0 (today) while an hour is left, or 1 (tomorrow). */
export function firstDay(now: Date): 0 | 1 {
  return openHours(0, now).length ? 0 : 1;
}

/** The chosen hour if it is still open that day, or the next one that is. Null when the day has none left. */
export function hourFor(dayOffset: number | null, hour: number, now: Date): number | null {
  const open = openHours(dayOffset, now);
  return open.includes(hour) ? hour : (open.find((h) => h > hour) ?? open[0] ?? null);
}

/** The start of the party, in the phone's time zone. Counts calendar days, so a clock change does not move it. */
export function partyStart(dayOffset: number, hour: number, now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, hour);
}
