import type { BarItem } from '@/data/types';
import { LOW } from './levels';

// AI party planner, demo mode: plain serving math, no network.
// A 750 ml bottle is about 16 pours of 1.5 oz. Plan about 1 drink per guest per hour for the
// first 2 hours, then half that. Always add water, a non-alcoholic option and ice.

export const VIBES = ['Chill', 'Game night', 'Birthday', 'Fancy dinner'] as const;
export type Vibe = (typeof VIBES)[number];
export const BUDGETS = ['$100', '$200', '$300+'] as const;
export type Budget = (typeof BUDGETS)[number];

export type PlanLine = {
  name: string;
  category: string;
  qty: number;
  unit: string;
  imageKey: string | null;
  have: boolean;
  barItemId: string | null;
  /** Rough store price for the whole line, used only for the "About $X to buy" estimate. */
  estimate: number;
};

type Pick = { name: string; category: string; imageKey: string | null; kind: 'spirit' | 'sparkling' | 'wine' | 'beer'; price: number };

const PICKS: Record<Vibe, Pick[]> = {
  Chill: [
    { name: 'Bourbon', category: 'Whiskey', imageKey: 'b-bourbon', kind: 'spirit', price: 32 },
    { name: 'Tequila blanco', category: 'Tequila', imageKey: 'b-tequila', kind: 'spirit', price: 35 },
    { name: 'Red wine', category: 'Wine', imageKey: 'b-redwine', kind: 'wine', price: 15 },
    { name: 'Beer, 12-pack', category: 'Beer', imageKey: null, kind: 'beer', price: 18 },
  ],
  'Game night': [
    { name: 'Tequila blanco', category: 'Tequila', imageKey: 'b-tequila', kind: 'spirit', price: 35 },
    { name: 'Irish whiskey', category: 'Whiskey', imageKey: 'b-irish', kind: 'spirit', price: 28 },
    { name: 'Vodka', category: 'Vodka', imageKey: 'b-vodka', kind: 'spirit', price: 25 },
    { name: 'Beer, 12-pack', category: 'Beer', imageKey: null, kind: 'beer', price: 18 },
  ],
  Birthday: [
    { name: 'Champagne', category: 'Champagne', imageKey: 'b-champagne', kind: 'sparkling', price: 45 },
    { name: 'Tequila blanco', category: 'Tequila', imageKey: 'b-tequila', kind: 'spirit', price: 35 },
    { name: 'Vodka', category: 'Vodka', imageKey: 'b-vodka', kind: 'spirit', price: 25 },
    { name: 'Prosecco', category: 'Sparkling', imageKey: 'b-prosecco', kind: 'sparkling', price: 15 },
  ],
  'Fancy dinner': [
    { name: 'Red wine', category: 'Wine', imageKey: 'b-redwine', kind: 'wine', price: 22 },
    { name: 'Champagne', category: 'Champagne', imageKey: 'b-champagne', kind: 'sparkling', price: 45 },
    { name: 'Cognac', category: 'Cognac', imageKey: 'b-cognac-vs', kind: 'spirit', price: 40 },
    { name: 'White wine', category: 'Wine', imageKey: null, kind: 'wine', price: 18 },
  ],
};

/** Drinks for the night: 1 per guest per hour for 2 hours, then half that for 2 more. */
export const drinksFor = (guests: number, hours = 4) => Math.ceil(guests * (Math.min(hours, 2) + Math.max(0, hours - 2) * 0.5));

const POURS = { spirit: 16, sparkling: 6, wine: 5, beer: 12 } as const;
const SHARE: Record<Vibe, Record<Pick['kind'], number>> = {
  Chill: { spirit: 0.5, sparkling: 0, wine: 0.25, beer: 0.25 },
  'Game night': { spirit: 0.55, sparkling: 0, wine: 0, beer: 0.45 },
  Birthday: { spirit: 0.5, sparkling: 0.5, wine: 0, beer: 0 },
  'Fancy dinner': { spirit: 0.2, sparkling: 0.25, wine: 0.55, beer: 0 },
};
const UNIT = { spirit: 'bottle', sparkling: 'bottle', wine: 'bottle', beer: 'pack' } as const;

const usable = (b: BarItem) => b.level >= LOW;

export function planParty(input: { guests: number; vibe: Vibe; budget: Budget; bar: BarItem[] }): { lines: PlanLine[]; buyEstimate: number; drinks: number } {
  const guests = Math.max(1, Math.round(input.guests));
  const drinks = drinksFor(guests);
  // Smaller budgets pick fewer kinds.
  const kinds = input.budget === '$100' ? 2 : input.budget === '$200' ? 3 : 4;
  const picks = PICKS[input.vibe].slice(0, kinds);
  const share = SHARE[input.vibe];
  const used = new Set<string>();
  const lines: PlanLine[] = [];

  const byKind = new Map<Pick['kind'], Pick[]>();
  for (const p of picks) byKind.set(p.kind, [...(byKind.get(p.kind) ?? []), p]);
  // Kinds the budget dropped give their share to the first kept kind.
  const keptShare = [...byKind.keys()].reduce((s, k) => s + share[k], 0) || 1;

  for (const p of picks) {
    const kindPicks = byKind.get(p.kind)!;
    const pours = (drinks * share[p.kind]) / keptShare / kindPicks.length;
    const qty = Math.max(1, Math.ceil(pours / POURS[p.kind]));
    const mine = input.bar.find((b) => !used.has(b.id) && usable(b) && b.category.toLowerCase() === p.category.toLowerCase());
    if (mine) used.add(mine.id);
    lines.push({
      name: mine ? mine.name : p.name,
      category: p.category,
      qty,
      unit: qty === 1 ? UNIT[p.kind] : UNIT[p.kind] + 's',
      imageKey: mine?.imageUri ?? p.imageKey,
      have: !!mine,
      barItemId: mine?.id ?? null,
      // If you have one bottle, you may still need more.
      estimate: mine ? Math.max(0, qty - 1) * p.price : qty * p.price,
    });
  }

  const extra = (name: string, category: string, qty: number, unit: string, each: number): PlanLine => ({ name, category, qty, unit, imageKey: null, have: false, barItemId: null, estimate: qty * each });
  lines.push(extra('Sparkling water and a non-alcoholic option', 'Non-alcoholic', Math.max(6, Math.ceil(guests * 1.5)), 'cans', 1));
  lines.push(extra('Water', 'Non-alcoholic', Math.max(1, Math.ceil(guests / 8)), 'cases', 6));
  lines.push(extra('Ice', 'Supplies', Math.max(1, Math.ceil(guests / 8)), 'bags', 4));
  lines.push(extra('Mixers and limes', 'Mixer', 1, 'set', 15));

  const buyEstimate = Math.round(lines.reduce((s, l) => s + l.estimate, 0) / 5) * 5;
  return { lines, buyEstimate, drinks };
}

// Hand-off from the planner to "Plan a party" (kept in memory only).
let pending: PlanLine[] | null = null;
export const setPendingPlan = (lines: PlanLine[] | null) => {
  pending = lines;
};
export const takePendingPlan = () => {
  const p = pending;
  pending = null;
  return p;
};
