// Host gift helper (future feature 34): pick a bottle for the friend who is hosting you.
// Built only from what the friend shares with you (their bar) and the app's own catalog.
// No prices, no stores, no buying: Drinkpicks only suggests; people buy at any store (Texas rules).
import { CATALOG } from '@/data/catalog';
import { brandBottleFor } from '@/data/brand-bottles';
import type { Friend, FriendBottle } from '@/data/types';

export type GiftReason = 'refill' | 'favorite-kind' | 'next-step' | 'zero-proof';

export type GiftIdea = {
  name: string;
  category: string;
  reason: GiftReason;
  /** Plain words: "Running low on their shelf", "They have 4 whiskeys". */
  why: string;
};

/** Kinds that people give as a step up from what is on the shelf. */
const STEP_UP: Record<string, string[]> = {
  Cognac: ['Hennessy XO', 'Rémy Martin VSOP', 'Hennessy VSOP'],
  Whiskey: ['Macallan 12', 'Lagavulin 16', 'Johnnie Walker Blue', 'Glenlivet 12'],
  Tequila: ['Clase Azul Reposado', 'Don Julio 1942', 'Don Julio Reposado'],
  Vodka: ['Belvedere', 'Grey Goose'],
  Gin: ["Hendrick's"],
  Rum: ['Diplomático Reserva'],
  Champagne: ['Dom Pérignon', 'Veuve Clicquot'],
};

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const LOW = 0.25;
const KEEP_OUT = new Set(['Mixer', 'Garnish', 'Other']);

/** The kind the friend has the most of, ignoring mixers. */
export function favoriteKind(bar: FriendBottle[]): { kind: string; count: number } | null {
  const counts = new Map<string, number>();
  for (const b of bar) if (!KEEP_OUT.has(b.category)) counts.set(b.category, (counts.get(b.category) ?? 0) + 1);
  const top = [...counts].sort((a, z) => z[1] - a[1] || a[0].localeCompare(z[0]))[0];
  return top ? { kind: top[0], count: top[1] } : null;
}

const catalogFor = (name: string) => CATALOG.find((c) => norm(c.name) === norm(name)) ?? null;

/**
 * Up to `max` ideas, best first:
 * 1. a favorite bottle that is running low or empty (they already love it),
 * 2. a step up in the kind they collect, that they don't have yet,
 * 3. other bottles of that kind with a real brand picture,
 * 4. a zero-proof bottle when their bar has one, so non-drinkers are thought of too.
 */
export function giftIdeas(friend: Pick<Friend, 'name' | 'bar'>, max = 6): GiftIdea[] {
  const have = new Set(friend.bar.map((b) => norm(b.name)));
  const out: GiftIdea[] = [];
  const add = (idea: GiftIdea) => {
    if (out.length >= max || out.some((o) => norm(o.name) === norm(idea.name))) return;
    out.push(idea);
  };

  const low = friend.bar
    .filter((b) => !KEEP_OUT.has(b.category) && b.level <= LOW)
    .sort((a, z) => a.level - z.level || a.name.localeCompare(z.name));
  for (const b of low) add({ name: b.name, category: b.category, reason: 'refill', why: b.level <= 0 ? 'Empty on their shelf' : 'Running low on their shelf' });

  const fav = favoriteKind(friend.bar);
  if (fav) {
    const many = `They have ${fav.count} ${fav.kind === 'Whiskey' ? (fav.count === 1 ? 'whiskey' : 'whiskeys') : fav.kind.toLowerCase()}`;
    for (const name of STEP_UP[fav.kind] ?? []) {
      const c = catalogFor(name);
      if (c && !have.has(norm(c.name))) add({ name: c.name, category: c.category, reason: 'next-step', why: `${many}. A step up for the collection` });
    }
    for (const c of CATALOG) {
      if (c.category === fav.kind && !have.has(norm(c.name)) && brandBottleFor(c.name)) add({ name: c.name, category: c.category, reason: 'favorite-kind', why: many });
    }
  }

  if (friend.bar.some((b) => b.category === 'Non-alcoholic')) {
    const na = CATALOG.find((c) => c.category === 'Non-alcoholic' && !have.has(norm(c.name)));
    if (na) add({ name: na.name, category: na.category, reason: 'zero-proof', why: 'They keep zero-proof drinks too' });
  }
  return out;
}
