// "Add to Calendar" for a party: iOS's own event sheet opens filled in, and the person taps Add.
// The system sheet needs no calendar permission. Nothing is read from the calendar.
import { createEventInCalendarAsync } from 'expo-calendar/legacy';

export type CalendarParty = { title: string; startsAt: string; endsAt?: string | null; allDay?: boolean; place?: string | null; link?: string | null };

/** Opens the Calendar sheet. Returns true when the person saved the event. */
export async function addPartyToCalendar(p: CalendarParty): Promise<boolean> {
  const start = new Date(p.startsAt);
  const end = p.endsAt ? new Date(p.endsAt) : new Date(start.getTime() + 4 * 3600_000);
  const r = await createEventInCalendarAsync({
    title: p.title,
    startDate: start,
    endDate: end,
    allDay: !!p.allDay,
    location: p.place ?? undefined,
    url: p.link ?? undefined,
    notes: p.link ? `Invite: ${p.link}\nPlease drink responsibly.` : 'Please drink responsibly.',
  });
  return r.action === 'saved';
}
