// Which bottle stands where on the 3D bar. Pure: no drawing here, so it is easy to test.
// Rules (Glen, December 6): the priciest kinds go on the top shelves, cheaper ones lower down,
// with no prices anywhere. The same bottle owned 2 or 3 times stands as copies behind the front
// one, and the count is shown on the shelf. A beer pack shows 1 bottle in front and 3 behind.
import { clampLevel } from '@/lib/levels';
import { bottleLook, labelWords, type Look } from './looks';

export type ShelfBottle = { id: string; name: string; category: string; level: number; packSize?: number | null; imageUri?: string | null };

export type Slot = {
  key: string;
  /** The bottle in front: the open one (lowest level). Taps open it. */
  front: ShelfBottle;
  ids: string[];
  /** How many of this bottle are owned. */
  count: number;
  /** Copies drawn behind the front one (0 to 2), or 3 for a pack. */
  behind: number;
  pack: boolean;
  look: Look;
  level: number;
  words: [string, string];
};

const KIND_ORDER = ['Cognac', 'Champagne', 'Whiskey', 'Tequila', 'Mezcal', 'Vodka', 'Gin', 'Rum', 'Liqueur', 'Vermouth', 'Sparkling', 'Wine', 'Beer', 'Cider', 'Seltzer'];
const rank = (c: string) => (KIND_ORDER.includes(c) ? KIND_ORDER.indexOf(c) : KIND_ORDER.length);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Same bottles together, priciest first. */
export function slotsFor(bottles: readonly ShelfBottle[]): Slot[] {
  const groups = new Map<string, ShelfBottle[]>();
  for (const b of bottles) {
    const k = `${norm(b.name)}|${b.category}`;
    const g = groups.get(k);
    if (g) g.push(b);
    else groups.set(k, [b]);
  }
  const slots: Slot[] = [];
  for (const [key, g] of groups) {
    const sorted = [...g].sort((a, b) => clampLevel(a.level) - clampLevel(b.level));
    const front = sorted[0];
    const pack = (front.packSize ?? 0) > 1;
    slots.push({
      key,
      front,
      ids: sorted.map((b) => b.id),
      count: g.length,
      behind: pack ? 3 : Math.min(2, g.length - 1),
      pack,
      look: bottleLook(front.name, front.category),
      level: clampLevel(front.level),
      words: labelWords(front.name),
    });
  }
  return slots.sort((a, b) => b.look.tier - a.look.tier || rank(a.front.category) - rank(b.front.category) || a.front.name.localeCompare(b.front.name));
}

/** How many bottles stand on one shelf for a screen this wide (points). */
export function perShelf(width: number): number {
  return Math.max(3, Math.min(7, Math.floor(width / 92)));
}

/** Slots cut into shelves, top shelf first. */
export function shelvesFor(slots: readonly Slot[], per: number): Slot[][] {
  const out: Slot[][] = [];
  for (let i = 0; i < slots.length; i += per) out.push(slots.slice(i, i + per));
  return out;
}

/** Bottle spacing and shelf height in the 3D bar (about metres). */
export const SLOT_W = 0.19;
export const SHELF_GAP = 0.42;

/** Width over height of the 3D drawing for this many shelves. The view is sized to match. */
export function barAspect(per: number, shelves: number) {
  return (per * SLOT_W + 0.08) / (shelves * SHELF_GAP + 0.05);
}

/** The photo shows the bottle full, so an open bottle shows how much is left as a percentage. */
export const showsPercent = (s: Slot) => !s.pack && s.level < 0.95;
