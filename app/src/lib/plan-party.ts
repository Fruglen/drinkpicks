import type { BarItem } from '@/data/types';
import type { Crowd } from './crowd';
import { CROWD_PICKS } from './crowd';
import { drinkKind, POURS, PRICE, UNIT, type DrinkKind } from './drink-kind';
import { LOW } from './levels';
import { kindLabel, type PartyKind } from './party-kinds';
import type { Prediction } from './predict';

// Party drink list, built on the phone with plain rules (no network).
// Order of trust: drinks the host says their friends like, then drinks guests on the app have,
// then a plugged-in prediction model (lib/predict.ts), then the optional crowd picks, then
// picks for the party type. The host's own bar covers what it can.
// Serving math: about 1 drink per guest per hour for the first 2 hours, then half that.
// Water, a non-alcoholic option and ice are always on the list.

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
  /** Why it is on the list, in plain words. */
  reason: string;
  /** Rough store price for the whole line, used only for the "About $X to buy" estimate. */
  estimate: number;
};

export type GuestFavorite = { name: string; category?: string | null; count: number };

export type PlanInput = {
  guests: number;
  kind: PartyKind;
  customKind?: string | null;
  budget: Budget;
  bar: BarItem[];
  /** Names the host typed: "my friends drink Guinness and Hennessy". */
  likes?: string[];
  /** Drinks that guests on the app have on their shelves, with how many guests have each. */
  guestFavorites?: GuestFavorite[];
  /** Optional, about the party as a whole. */
  crowd?: Crowd | null;
  /** From a prediction model, when one is plugged in. */
  predicted?: Prediction[];
};

type Tier = 'like' | 'shared' | 'guest' | 'model' | 'crowd' | 'kind';
type Candidate = { name: string; category: string; kind: DrinkKind; imageKey: string | null; reason: string; generic: boolean; tier: Tier };

const generic = (name: string, category: string, imageKey: string | null): Omit<Candidate, 'reason'> => ({ name, category, kind: drinkKind(name, category).kind, imageKey, generic: true, tier: 'kind' });

const DEFAULTS: Record<PartyKind, Omit<Candidate, 'reason'>[]> = {
  birthday: [generic('Champagne', 'Champagne', 'b-champagne'), generic('Tequila blanco', 'Tequila', 'b-tequila'), generic('Vodka', 'Vodka', 'b-vodka'), generic('Beer, 12-pack', 'Beer', null), generic('Prosecco', 'Sparkling', 'b-prosecco')],
  wedding: [generic('Champagne', 'Champagne', 'b-champagne'), generic('Red wine', 'Wine', 'b-redwine'), generic('White wine', 'Wine', null), generic('Bourbon', 'Whiskey', 'b-bourbon'), generic('Vodka', 'Vodka', 'b-vodka'), generic('Beer, 12-pack', 'Beer', null)],
  ceremony: [generic('Prosecco', 'Sparkling', 'b-prosecco'), generic('Red wine', 'Wine', 'b-redwine'), generic('White wine', 'Wine', null), generic('Cognac', 'Cognac', 'b-cognac-vs')],
  graduation: [generic('Prosecco', 'Sparkling', 'b-prosecco'), generic('Tequila blanco', 'Tequila', 'b-tequila'), generic('Beer, 12-pack', 'Beer', null), generic('Vodka', 'Vodka', 'b-vodka')],
  game_night: [generic('Tequila blanco', 'Tequila', 'b-tequila'), generic('Irish whiskey', 'Whiskey', 'b-irish'), generic('Vodka', 'Vodka', 'b-vodka'), generic('Beer, 12-pack', 'Beer', null)],
  other: [generic('Bourbon', 'Whiskey', 'b-bourbon'), generic('Tequila blanco', 'Tequila', 'b-tequila'), generic('Red wine', 'Wine', 'b-redwine'), generic('Beer, 12-pack', 'Beer', null)],
};

/** How the night's drinks split between kinds, for each party type. */
const SHARE: Record<PartyKind, Record<DrinkKind, number>> = {
  birthday: { spirit: 0.5, sparkling: 0.3, wine: 0, beer: 0.2 },
  wedding: { spirit: 0.35, sparkling: 0.25, wine: 0.25, beer: 0.15 },
  ceremony: { spirit: 0.3, sparkling: 0.3, wine: 0.4, beer: 0 },
  graduation: { spirit: 0.45, sparkling: 0.2, wine: 0, beer: 0.35 },
  game_night: { spirit: 0.55, sparkling: 0, wine: 0, beer: 0.45 },
  other: { spirit: 0.5, sparkling: 0, wine: 0.25, beer: 0.25 },
};
/** A kind the party type skips still gets this share when it makes the list. */
const MIN_SHARE = 0.15;

/** Drinks for the night: 1 per guest per hour for 2 hours, then half that for 2 more. */
export const drinksFor = (guests: number, hours = 4) => Math.ceil(guests * (Math.min(hours, 2) + Math.max(0, hours - 2) * 0.5));

export const linesFor = (budget: Budget) => (budget === '$100' ? 3 : budget === '$200' ? 4 : 6);

const usable = (b: BarItem) => b.level >= LOW;
export const normName = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const sameDrink = (a: string, b: string) => {
  const x = normName(a);
  const y = normName(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
};


export function candidatesFor(input: PlanInput): Candidate[] {
  const out: Candidate[] = [];
  const push = (c: Candidate) => {
    if (!out.some((o) => sameDrink(o.name, c.name))) out.push(c);
  };
  const specific = (name: string, category: string | null | undefined, reason: string, tier: Tier): Candidate => {
    const k = drinkKind(name, category);
    return { name, category: k.category, kind: k.kind, imageKey: null, reason, generic: false, tier };
  };
  for (const n of input.likes ?? []) push(specific(n, null, 'Your friends like it', 'like'));
  for (const g of [...(input.guestFavorites ?? [])].sort((a, b) => b.count - a.count)) {
    push(g.count > 1 ? specific(g.name, g.category, `${g.count} guests have it`, 'shared') : specific(g.name, g.category, 'A guest has it', 'guest'));
  }
  for (const p of input.predicted ?? []) push(specific(p.name, p.category, 'Picked for this party', 'model'));
  if (input.crowd) for (const n of CROWD_PICKS[input.crowd]) push(specific(n, null, 'Often at parties like this', 'crowd'));
  const label = kindLabel(input.kind, input.customKind).toLowerCase();
  for (const d of DEFAULTS[input.kind]) push({ ...d, reason: `Good for a ${label}` });
  return out;
}

/**
 * Pick the lines. What the host typed and drinks several guests share always make it.
 * A drink only one guest has fills at most half the list, so the crowd and party picks still
 * show. Past that, no more than half the lines of one kind (spirits, beer, wine, sparkling).
 */
function choose(cands: Candidate[], max: number): Candidate[] {
  const picked: Candidate[] = [];
  const half = Math.max(1, Math.ceil(max / 2));
  const count = (f: (c: Candidate) => boolean) => picked.filter(f).length;
  for (const c of cands) {
    if (picked.length >= max) break;
    if (c.tier === 'like' || c.tier === 'shared') picked.push(c);
    else if (c.tier === 'guest') {
      if (count((p) => p.tier === 'guest') < half) picked.push(c);
    } else if (count((p) => p.kind === c.kind) < half) picked.push(c);
  }
  for (const c of cands) {
    if (picked.length >= max) break;
    if (!picked.includes(c)) picked.push(c);
  }
  return picked;
}

export function planParty(input: PlanInput): { lines: PlanLine[]; buyEstimate: number; drinks: number } {
  const guests = Math.max(1, Math.round(input.guests));
  const drinks = drinksFor(guests);
  const chosen = choose(candidatesFor(input), linesFor(input.budget));

  const kinds = [...new Set(chosen.map((c) => c.kind))];
  const base = SHARE[input.kind];
  const weight = (k: DrinkKind) => Math.max(base[k], MIN_SHARE);
  const total = kinds.reduce((s, k) => s + weight(k), 0) || 1;

  const used = new Set<string>();
  const lines: PlanLine[] = chosen.map((c) => {
    const sameKind = chosen.filter((x) => x.kind === c.kind).length;
    const pours = (drinks * weight(c.kind)) / total / sameKind;
    const qty = Math.max(1, Math.ceil(pours / POURS[c.kind]));
    const mine = input.bar.find(
      (b) => !used.has(b.id) && usable(b) && (sameDrink(b.name, c.name) || (c.generic && b.category.toLowerCase() === c.category.toLowerCase())),
    );
    if (mine) used.add(mine.id);
    const unit = UNIT[c.kind];
    return {
      name: mine ? mine.name : c.name,
      category: c.category,
      qty,
      unit: qty === 1 ? unit : unit + 's',
      imageKey: mine?.imageUri ?? c.imageKey,
      have: !!mine,
      barItemId: mine?.id ?? null,
      reason: mine ? 'From your bar' : c.reason,
      // If you have one bottle, you may still need more.
      estimate: (mine ? Math.max(0, qty - 1) : qty) * PRICE[c.kind],
    };
  });

  const extra = (name: string, category: string, qty: number, unit: string, each: number): PlanLine => ({
    name, category, qty, unit, imageKey: null, have: false, barItemId: null, reason: 'For everyone', estimate: qty * each,
  });
  lines.push(extra('Sparkling water and a non-alcoholic option', 'Non-alcoholic', Math.max(6, Math.ceil(guests * 1.5)), 'cans', 1));
  lines.push(extra('Water', 'Non-alcoholic', Math.max(1, Math.ceil(guests / 8)), 'cases', 6));
  lines.push(extra('Ice', 'Supplies', Math.max(1, Math.ceil(guests / 8)), 'bags', 4));
  lines.push(extra('Mixers and limes', 'Mixer', 1, 'set', 15));

  const buyEstimate = Math.round(lines.reduce((s, l) => s + l.estimate, 0) / 5) * 5;
  return { lines, buyEstimate, drinks };
}

/** Count drinks across guests' shelves: "Hennessy VS" on 3 shelves becomes count 3. */
export function favoritesFrom(shelves: { name: string; category?: string | null }[][]): GuestFavorite[] {
  const map = new Map<string, GuestFavorite>();
  for (const shelf of shelves) {
    const seen = new Set<string>();
    for (const b of shelf) {
      const key = normName(b.name);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const cur = map.get(key);
      if (cur) cur.count += 1;
      else map.set(key, { name: b.name, category: b.category ?? null, count: 1 });
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count).slice(0, 10);
}

// Hand-off from the planner to "Plan a party" (kept in memory only).
export type PendingPlan = { lines: PlanLine[]; kind: PartyKind; customKind: string | null; crowd: Crowd | null; likes: string[] };
let pending: PendingPlan | null = null;
export const setPendingPlan = (p: PendingPlan | null) => {
  pending = p;
};
export const takePendingPlan = () => {
  const p = pending;
  pending = null;
  return p;
};
