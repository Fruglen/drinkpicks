// Swap finder: when a recipe needs something you don't have, a bottle already on your
// shelf that works instead. Classic bar swaps only. Offline.
import type { IngredientKey } from '@/data/recipes';
import { fits, type BarBottle, type Missing } from './cocktails';
import { isEmpty } from './levels';

type Swap = { key: IngredientKey; note: string };

const SWAPS: Partial<Record<IngredientKey, Swap[]>> = {
  cognac: [
    { key: 'whiskey', note: 'Bourbon works. A little sweeter.' },
    { key: 'rum', note: 'An aged rum works.' },
  ],
  whiskey: [
    { key: 'cognac', note: 'Cognac works. Softer and fruitier.' },
    { key: 'rum', note: 'A dark rum works. Sweeter.' },
  ],
  tequila: [
    { key: 'mezcal', note: 'Mezcal works. It adds smoke.' },
    { key: 'vodka', note: 'Vodka works. Cleaner, no agave taste.' },
  ],
  mezcal: [{ key: 'tequila', note: 'Tequila works. No smoke.' }],
  vodka: [
    { key: 'gin', note: 'Gin works. More herbal.' },
    { key: 'tequila', note: 'Blanco tequila works.' },
    { key: 'rum', note: 'White rum works.' },
  ],
  gin: [{ key: 'vodka', note: 'Vodka works. Add a strip of lemon peel.' }],
  rum: [
    { key: 'whiskey', note: 'Bourbon works in dark rum drinks.' },
    { key: 'vodka', note: 'Vodka works in light rum drinks.' },
  ],
  campari: [{ key: 'aperol', note: 'Aperol works. Lighter and sweeter.' }],
  aperol: [{ key: 'campari', note: 'Campari works. More bitter, so use a little less.' }],
  gingerBeer: [{ key: 'gingerAle', note: 'Ginger ale works. Less spicy.' }],
  gingerAle: [{ key: 'gingerBeer', note: 'Ginger beer works. Spicier.' }],
  grapefruitJuice: [{ key: 'grapefruitSoda', note: 'Grapefruit soda works. Sweeter, with bubbles.' }],
  tripleSec: [{ key: 'cognac', note: 'No orange liqueur? A splash of cognac and orange peel gets close.' }],
};

export type SwapPick = { bottle: BarBottle; note: string };

/** A bottle on the shelf that can stand in for a missing ingredient, or null. Fullest bottle wins. */
export function swapFor(missing: Pick<Missing, 'key'>, bar: BarBottle[]): SwapPick | null {
  for (const s of SWAPS[missing.key] ?? []) {
    const bottle = bar.filter((b) => !isEmpty(b.level) && fits(s.key, b)).sort((a, b) => b.level - a.level)[0];
    if (bottle) return { bottle, note: s.note };
  }
  return null;
}

/** "Use your Bulleit instead. Bourbon works. A little sweeter." */
export const swapLine = (s: SwapPick) => `Use your ${s.bottle.name} instead. ${s.note}`;
