// Bar stats, "use soon" for opened bottles that go off, food pairing, and holiday reminders.
// Plain logic on the bar and its level history, so it is easy to test. All on the phone.
import type { BarItem, LevelReading } from '@/data/types';

const DAY = 86_400_000;

/* ---------------- stats ---------------- */

export type BarStats = {
  bottles: number;
  kinds: { kind: string; count: number }[];
  /** What the person typed in as "Price paid", added up. Null when they never typed one. */
  paid: number | null;
  paidCount: number;
  favorite: BarItem | null;
  /** Bottles poured the most, measured in "bottles": a full bottle poured to empty is 1. */
  mostPoured: { item: BarItem; poured: number }[];
  totalPoured: number;
};

/** How much was poured from one bottle: every drop between readings, refills ignored. */
export function pouredFrom(readings: Pick<LevelReading, 'level' | 'createdAt'>[]): number {
  let poured = 0;
  for (let i = 1; i < readings.length; i++) {
    const d = readings[i - 1].level - readings[i].level;
    if (d > 0) poured += d;
  }
  return poured;
}

export function barStats(bar: BarItem[], readings: LevelReading[]): BarStats {
  const byItem = groupReadings(readings);
  const kinds = new Map<string, number>();
  for (const b of bar) kinds.set(b.category, (kinds.get(b.category) ?? 0) + 1);
  const priced = bar.filter((b) => b.pricePaid != null && b.pricePaid > 0);
  const rated = bar.filter((b) => (b.rating ?? 0) > 0).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || b.updatedAt.localeCompare(a.updatedAt));
  const poured = bar.map((item) => ({ item, poured: pouredFrom(byItem.get(item.id) ?? []) })).filter((p) => p.poured >= 0.05);
  poured.sort((a, b) => b.poured - a.poured);
  return {
    bottles: bar.length,
    kinds: [...kinds].map(([kind, count]) => ({ kind, count })).sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind)),
    paid: priced.length ? Math.round(priced.reduce((s, b) => s + (b.pricePaid ?? 0), 0) * 100) / 100 : null,
    paidCount: priced.length,
    favorite: rated[0] ?? null,
    mostPoured: poured.slice(0, 3),
    totalPoured: Math.round(poured.reduce((s, p) => s + p.poured, 0) * 10) / 10,
  };
}

function groupReadings(readings: LevelReading[]): Map<string, LevelReading[]> {
  const m = new Map<string, LevelReading[]>();
  for (const r of [...readings].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const list = m.get(r.barItemId) ?? [];
    list.push(r);
    m.set(r.barItemId, list);
  }
  return m;
}

/* ---------------- opened bottles that go off ---------------- */

/** Days a bottle stays good once opened, or null for spirits that keep. */
export function shelfLifeDays(category: string, name = ''): number | null {
  const n = name.toLowerCase();
  if (/cream|baileys|rumchata|rum chata|eggnog|advocaat|amarula/.test(n)) return 180;
  if (category === 'Sparkling' || category === 'Champagne') return 3;
  if (category === 'Wine') return /port|sherry|madeira|marsala/.test(n) ? 28 : 5;
  if (category === 'Vermouth') return 60;
  if (category === 'Mixer') {
    if (/juice|lime|lemon|orange|pineapple|cranberry|grapefruit/.test(n)) return 7;
    if (/tonic|soda|ginger|cola|coke|sprite|club|seltzer|bitter lemon/.test(n)) return 3;
  }
  return null;
}

/** When the bottle was first poured from: the first reading below full. */
export function openedAt(readings: Pick<LevelReading, 'level' | 'createdAt'>[]): string | null {
  return readings.find((r) => r.level < 0.97)?.createdAt ?? null;
}

export type GoingOff = { item: BarItem; openedAt: string; daysLeft: number };

/** Opened bottles that go off and are close to it (or past it). Most urgent first. */
export function goingOff(bar: BarItem[], readings: LevelReading[], now = Date.now(), withinDays = 2): GoingOff[] {
  const byItem = groupReadings(readings);
  const out: GoingOff[] = [];
  for (const item of bar) {
    if (item.packSize || item.level <= 0.02) continue;
    const life = shelfLifeDays(item.category, item.name);
    if (!life) continue;
    const opened = openedAt(byItem.get(item.id) ?? []);
    if (!opened) continue;
    const daysLeft = Math.ceil((Date.parse(opened) + life * DAY - now) / DAY);
    if (daysLeft <= withinDays) out.push({ item, openedAt: opened, daysLeft });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

export function goingOffLine(u: Pick<GoingOff, 'daysLeft'>): string {
  if (u.daysLeft < 0) return 'Past its best. Taste before you pour.';
  if (u.daysLeft === 0) return 'Best today.';
  return u.daysLeft === 1 ? 'Best within a day.' : `Best within ${u.daysLeft} days.`;
}

/* ---------------- food pairing ---------------- */

const PAIRINGS: [RegExp, string[]][] = [
  [/peat|islay|laphroaig|lagavulin|ardbeg/, ['Smoked salmon', 'Blue cheese', 'Dark chocolate']],
  [/cognac|brandy|armagnac/, ['Dark chocolate', 'Aged gouda', 'Roasted nuts']],
  [/bourbon|tennessee|rye|whisk/, ['BBQ brisket', 'Pecan pie', 'Aged cheddar']],
  [/mezcal/, ['Orange slices with chili salt', 'Tacos al pastor', 'Grilled corn']],
  [/tequila/, ['Fresh guacamole', 'Shrimp ceviche', 'Street tacos']],
  [/rum/, ['Jerk chicken', 'Grilled pineapple', 'Coconut shrimp']],
  [/gin/, ['Cucumber sandwiches', 'Oysters', 'Fish and chips']],
  [/vodka/, ['Smoked fish', 'Pickles', 'Caviar on blini']],
  [/champagne|sparkling|prosecco|cava/, ['Potato chips', 'Fried chicken', 'Oysters']],
  [/cream|baileys|kahl/, ['Brownies', 'Cheesecake', 'Coffee']],
  [/liqueur|amaro|aperitif/, ['Olives', 'Salted almonds', 'Prosciutto']],
  [/cabernet|merlot|malbec|red|pinot noir|zinfandel|syrah/, ['Steak', 'Mushroom pasta', 'Hard cheese']],
  [/wine|chardonnay|sauvignon|riesling|pinot grigio|rose/, ['Grilled fish', 'Goat cheese', 'Roast chicken']],
  [/ipa|pale ale/, ['Spicy wings', 'Curry', 'Burgers']],
  [/stout|porter|negra/, ['Chocolate cake', 'Oysters', 'Beef stew']],
  [/beer|lager|pils|seltzer|cider/, ['Pizza', 'Pretzels', 'Fish tacos']],
];

/** Three snacks or dishes that go well with a bottle. Never empty. */
export function pairingsFor(category: string, name = ''): string[] {
  const text = `${name} ${category}`.toLowerCase();
  for (const [re, foods] of PAIRINGS) if (re.test(text)) return foods;
  return ['Cheese board', 'Salted nuts', 'Sliders'];
}

/* ---------------- holidays ---------------- */

export type Holiday = { id: 'new_years' | 'super_bowl' | 'july_4'; name: string; date: Date; line: string };

/** The nth weekday (0 = Sunday) of a month, local time. */
function nthWeekday(year: number, month: number, weekday: number, n: number): Date {
  const first = new Date(year, month, 1, 12);
  const offset = (weekday - first.getDay() + 7) % 7;
  return new Date(year, month, 1 + offset + (n - 1) * 7, 12);
}

/** Party days we remind people about, in a year. The Super Bowl is the second Sunday in February. */
export function holidays(year: number): Holiday[] {
  return [
    { id: 'super_bowl', name: 'Super Bowl Sunday', date: nthWeekday(year, 1, 0, 2), line: 'Game day is a week out. Set the drink list and invite the crew.' },
    { id: 'july_4', name: 'Fourth of July', date: new Date(year, 6, 4, 12), line: 'The Fourth is a week out. Plan the cookout drinks.' },
    { id: 'new_years', name: "New Year's Eve", date: new Date(year, 11, 31, 12), line: "New Year's Eve is a week out. Plan the drinks and send the invites." },
  ];
}

/** Reminders a week before each coming holiday, at 6 PM, for the next 12 months. */
export function holidayReminders(now = new Date()): { holiday: Holiday; at: Date }[] {
  const out: { holiday: Holiday; at: Date }[] = [];
  for (const y of [now.getFullYear(), now.getFullYear() + 1]) {
    for (const h of holidays(y)) {
      const at = new Date(h.date.getFullYear(), h.date.getMonth(), h.date.getDate() - 7, 18, 0, 0);
      if (at.getTime() > now.getTime() && at.getTime() - now.getTime() < 366 * DAY) out.push({ holiday: h, at });
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/* ---------------- monthly report ---------------- */

export type MonthReport = {
  /** "November" */
  month: string;
  /** True for a month that is over (shown in the first days of the next one). */
  past: boolean;
  added: number;
  newKinds: string[];
  hosted: number;
};

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * A short look at the month: bottles added, new kinds and parties hosted.
 * In the first 3 days of a month it looks back at the month before.
 */
export function monthReport(
  bar: Pick<BarItem, 'category' | 'addedAt' | 'isSample'>[],
  parties: { dateTime: string; isMine: boolean; isSample: boolean }[],
  now = new Date(),
): MonthReport {
  const past = now.getDate() <= 3;
  const start = new Date(now.getFullYear(), now.getMonth() - (past ? 1 : 0), 1);
  const end = past ? new Date(now.getFullYear(), now.getMonth(), 1) : now;
  const inMonth = (iso: string) => {
    const t = Date.parse(iso);
    return t >= start.getTime() && t < end.getTime();
  };
  const own = bar.filter((b) => !b.isSample);
  const before = new Set(own.filter((b) => Date.parse(b.addedAt) < start.getTime()).map((b) => b.category));
  const added = own.filter((b) => inMonth(b.addedAt));
  return {
    month: MONTH_NAMES[start.getMonth()],
    past,
    added: added.length,
    newKinds: [...new Set(added.map((b) => b.category))].filter((k) => !before.has(k)).sort(),
    hosted: parties.filter((p) => p.isMine && !p.isSample && inMonth(p.dateTime)).length,
  };
}
