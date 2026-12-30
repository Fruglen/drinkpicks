// Tasting night score cards (future feature 41). Each taster gives each drink 1 to 5 stars,
// then the table ranks the drinks. Scores stay on the host's phone. Tasting is about taste:
// the screen keeps "Please drink responsibly" and never counts how much anyone drank.
import type { PartyGuest, PartyItem, TastingScore } from '@/data/types';

export const ME = 'You';

export type TastingResult = { item: PartyItem; average: number; count: number; label: string };

/** Who can score: the host, then guests who said yes or maybe and are drinking. */
export function tasters(guests: PartyGuest[]): string[] {
  const names = guests.filter((g) => (g.rsvp === 'yes' || g.rsvp === 'maybe') && !g.notDrinking).map((g) => g.name.trim()).filter(Boolean);
  return [ME, ...names.filter((n, i) => n !== ME && names.indexOf(n) === i)];
}

/** "Pour 1", "Pour 2": names hidden until the reveal, in list order. */
export const pourLabel = (i: number) => `Pour ${i + 1}`;

/** Drinks ranked by their average score, then by how many people scored them. Unscored drinks last. */
export function tastingResults(items: PartyItem[], scores: TastingScore[], blind = false): TastingResult[] {
  const byItem = new Map<string, number[]>();
  for (const s of scores) byItem.set(s.itemId, [...(byItem.get(s.itemId) ?? []), s.score]);
  return items
    .map((item, i) => {
      const list = byItem.get(item.id) ?? [];
      const average = list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : 0;
      return { item, average, count: list.length, label: blind ? pourLabel(i) : item.name };
    })
    .sort((a, b) => b.average - a.average || b.count - a.count || a.label.localeCompare(b.label));
}

export function scoreFor(scores: TastingScore[], itemId: string, taster: string): number {
  return scores.find((s) => s.itemId === itemId && s.taster === taster)?.score ?? 0;
}
