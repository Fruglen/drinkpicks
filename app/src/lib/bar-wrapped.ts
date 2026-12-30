// Bar Wrapped: your year at the home bar, as one shareable card (future feature 48).
// Plain counts from the phone's own data: bottles added, new kinds, parties hosted, top rated.
// Neutral words only. Never how much anyone drank, never streaks, never "drink more" (Texas rules).
import type { BarItem, Party } from '@/data/types';

export type Wrapped = {
  year: number;
  /** Bottles added this year that are still on the shelf or were finished. */
  added: number;
  /** Kinds the person had never had before this year, in the order they first showed up. */
  newKinds: string[];
  /** The kind they added most this year. */
  topKind: { kind: string; count: number } | null;
  /** Their best-rated bottle added or rated this year. */
  topRated: BarItem | null;
  /** Parties they hosted that already happened this year. */
  hosted: number;
  /** Guests across those parties, as the host counted them. */
  guests: number;
  /** The biggest party they hosted this year. */
  biggest: Party | null;
  /** Parties they went to as a guest. */
  attended: number;
  /** Months with at least one new bottle or party. */
  busiestMonth: string | null;
  /** Enough to show a card: at least one bottle or one party this year. */
  hasStory: boolean;
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const inYear = (iso: string, year: number) => {
  const d = new Date(iso);
  return !Number.isNaN(d.getTime()) && d.getFullYear() === year;
};

/**
 * The year to wrap on a given day: the current year from December 1, and last year in January
 * (people look back over New Year's). Any other month wraps the year so far.
 */
export function wrappedYear(now: Date): number {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

/** Wrapped shows on My Bar from December 1 to January 31. Bar stats always links to it. */
export function wrappedSeason(now: Date): boolean {
  return now.getMonth() === 11 || now.getMonth() === 0;
}

export function barWrapped(bar: BarItem[], parties: Party[], year: number, now: Date): Wrapped {
  const real = bar.filter((b) => !b.isSample);
  const added = real.filter((b) => inYear(b.addedAt, year));
  const before = new Set(real.filter((b) => new Date(b.addedAt).getFullYear() < year).map((b) => b.category));

  const newKinds: string[] = [];
  for (const b of [...added].sort((a, z) => a.addedAt.localeCompare(z.addedAt))) {
    if (!before.has(b.category) && !newKinds.includes(b.category)) newKinds.push(b.category);
  }

  const kinds = new Map<string, number>();
  for (const b of added) kinds.set(b.category, (kinds.get(b.category) ?? 0) + 1);
  const topKindEntry = [...kinds].sort((a, z) => z[1] - a[1] || a[0].localeCompare(z[0]))[0];

  const rated = real
    .filter((b) => (b.rating ?? 0) > 0 && (inYear(b.addedAt, year) || inYear(b.updatedAt, year)))
    .sort((a, z) => (z.rating ?? 0) - (a.rating ?? 0) || z.updatedAt.localeCompare(a.updatedAt));

  const past = parties.filter((p) => !p.isSample && inYear(p.dateTime, year) && Date.parse(p.dateTime) <= now.getTime());
  const hosted = past.filter((p) => p.isMine);
  const biggest = [...hosted].sort((a, z) => z.guestCount - a.guestCount || z.dateTime.localeCompare(a.dateTime))[0] ?? null;

  const perMonth = new Array<number>(12).fill(0);
  for (const b of added) perMonth[new Date(b.addedAt).getMonth()]++;
  for (const p of past) perMonth[new Date(p.dateTime).getMonth()]++;
  const top = Math.max(...perMonth);
  const busiestMonth = top > 0 ? MONTHS[perMonth.indexOf(top)] : null;

  return {
    year,
    added: added.length,
    newKinds,
    topKind: topKindEntry ? { kind: topKindEntry[0], count: topKindEntry[1] } : null,
    topRated: rated[0] ?? null,
    hosted: hosted.length,
    guests: hosted.reduce((s, p) => s + Math.max(0, p.guestCount), 0),
    biggest: biggest && biggest.guestCount > 0 ? biggest : null,
    attended: past.filter((p) => !p.isMine).length,
    busiestMonth,
    hasStory: added.length > 0 || past.length > 0,
  };
}

/** The lines on the card, in order. Each one is short enough for a phone screen. */
export function wrappedLines(w: Wrapped): { big: string; label: string }[] {
  const lines: { big: string; label: string }[] = [];
  if (w.added) lines.push({ big: String(w.added), label: w.added === 1 ? 'bottle added to your bar' : 'bottles added to your bar' });
  if (w.newKinds.length) lines.push({ big: String(w.newKinds.length), label: w.newKinds.length === 1 ? `new kind: ${w.newKinds[0]}` : `new kinds, like ${w.newKinds.slice(0, 2).join(' and ')}` });
  if (w.hosted) lines.push({ big: String(w.hosted), label: w.hosted === 1 ? 'party hosted' : 'parties hosted' });
  if (w.guests) lines.push({ big: String(w.guests), label: w.guests === 1 ? 'guest welcomed' : 'guests welcomed' });
  if (w.attended) lines.push({ big: String(w.attended), label: w.attended === 1 ? "friend's party" : "friends' parties" });
  return lines;
}

/** One sentence for VoiceOver and the share text. */
export function wrappedSentence(w: Wrapped): string {
  if (!w.hasStory) return `Nothing on your bar from ${w.year} yet.`;
  const bits = wrappedLines(w).map((l) => `${l.big} ${l.label}`);
  const list = bits.length > 1 ? `${bits.slice(0, -1).join(', ')} and ${bits[bits.length - 1]}` : bits[0];
  return `Your ${w.year} at the bar: ${list}.`;
}
