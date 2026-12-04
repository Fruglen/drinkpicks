import type { LevelReading } from '@/data/types';

const DAY = 86_400_000;

/**
 * Use rate in "bottle fraction per day" from level history, or null when there isn't enough data.
 * Needs at least 3 readings spanning 7+ days since the last refill. Least-squares slope.
 */
export function consumptionRate(readings: Pick<LevelReading, 'level' | 'createdAt'>[]): number | null {
  const sorted = [...readings].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  // Only readings since the last refill (a level going up starts a new run).
  let start = 0;
  for (let i = 1; i < sorted.length; i++) if (sorted[i].level > sorted[i - 1].level + 0.02) start = i;
  const run = sorted.slice(start);
  if (run.length < 3) return null;
  const t0 = Date.parse(run[0].createdAt);
  const xs = run.map((r) => (Date.parse(r.createdAt) - t0) / DAY);
  if (xs[xs.length - 1] < 7) return null;
  const ys = run.map((r) => r.level);
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  if (den === 0) return null;
  const slope = num / den;
  return slope < -0.001 ? -slope : null;
}

export type RunOut = { barItemId: string; name: string; daysLeft: number; beforeParty: { title: string; dateTime: string } | null };

/**
 * Run-out warnings to show: only when the bottle runs out within 7 days, or before a planned party.
 * Empty bottles are excluded (they are already in Refill soon).
 */
export function runOutWarnings(
  bar: { id: string; name: string; level: number }[],
  readings: Pick<LevelReading, 'barItemId' | 'level' | 'createdAt'>[],
  parties: { title: string; dateTime: string; isMine: boolean }[],
  now = Date.now(),
): RunOut[] {
  const upcoming = parties
    .filter((p) => p.isMine && Date.parse(p.dateTime) > now)
    .sort((a, b) => a.dateTime.localeCompare(b.dateTime))[0];
  const out: RunOut[] = [];
  for (const b of bar) {
    if (b.level <= 0) continue;
    const rate = consumptionRate(readings.filter((r) => r.barItemId === b.id));
    if (!rate) continue;
    const daysLeft = Math.max(1, Math.round(b.level / rate));
    const runsOutAt = now + daysLeft * DAY;
    const beforeParty = upcoming && runsOutAt < Date.parse(upcoming.dateTime) ? { title: upcoming.title, dateTime: upcoming.dateTime } : null;
    if (daysLeft <= 7 || beforeParty) out.push({ barItemId: b.id, name: b.name, daysLeft, beforeParty });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}
