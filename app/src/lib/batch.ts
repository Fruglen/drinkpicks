// Batch calculator (future feature 45): scale one cocktail for a group, with how many bottles to
// have on hand. Pure math on the standard specs, so it is easy to test. No prices, ever.
import { RECIPE_SPECS, type Measure } from '@/data/recipe-specs';
import { INGREDIENTS, RECIPES, type IngredientKey, type Recipe } from '@/data/recipes';

const ML_PER_OZ = 29.5735;
const BOTTLE_OZ = 750 / ML_PER_OZ; // a standard 750 ml bottle, about 25.4 oz
const CAN_OZ = 12;

/** Poured into each glass when serving, so the batch stays fizzy. */
const BUBBLY = new Set<IngredientKey>(['soda', 'tonic', 'gingerBeer', 'gingerAle', 'cola', 'grapefruitSoda', 'champagne', 'prosecco', 'beer']);
/** Sold by the 750 ml bottle. */
const BY_BOTTLE = new Set<IngredientKey>(['champagne', 'prosecco', 'redWine']);

export const BATCH_SIZES = [6, 10, 20, 30] as const;
export const MIN_SERVINGS = 2;
export const MAX_SERVINGS = 100;

export type BatchLine = {
  key: IngredientKey;
  label: string;
  /** "40 oz · 5 cups", "16 dashes". */
  amount: string;
  /** "2 bottles (750 ml)", "4 cans": what to have on hand. Null for kitchen items. */
  have: string | null;
  totalOz: number;
};

export type Batch = {
  recipe: Recipe;
  servings: number;
  /** Mixed ahead in a pitcher or bowl. */
  pitcher: BatchLine[];
  /** Added to each glass when serving. */
  atServing: BatchLine[];
  /** Cold water to stir in when the batch is not shaken drink by drink. Null for fizzy drinks. */
  dilutionOz: number | null;
  /** The whole pitcher, water included, for picking a container. */
  pitcherOz: number;
};

export function canBatch(recipeId: string): boolean {
  return !!RECIPE_SPECS[recipeId];
}

export const batchableRecipes = (): Recipe[] => RECIPES.filter((r) => canBatch(r.id));

export function clampServings(n: number): number {
  if (!Number.isFinite(n)) return BATCH_SIZES[1];
  return Math.max(MIN_SERVINGS, Math.min(MAX_SERVINGS, Math.round(n)));
}

/** Rounds to the nearest quarter ounce, so the numbers can be poured with a jigger or cup. */
const quarter = (n: number) => Math.round(n * 4) / 4;

function ozText(oz: number): string {
  const r = quarter(oz);
  const n = Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/0$/, '');
  return `${n} oz`;
}

/** 8 oz to a cup. Shown from 8 oz up, to the nearest quarter cup. */
function cupsText(oz: number): string | null {
  if (oz < 8) return null;
  const cups = Math.round((oz / 8) * 4) / 4;
  const whole = Math.floor(cups);
  const frac = cups - whole;
  const f = frac === 0.25 ? '¼' : frac === 0.5 ? '½' : frac === 0.75 ? '¾' : '';
  const n = `${whole || ''}${f}` || '0';
  return `${n} ${cups === 1 ? 'cup' : 'cups'}`;
}

function haveText(key: IngredientKey, oz: number): string | null {
  const kind = INGREDIENTS[key].kind;
  if (key === 'beer') {
    const cans = Math.ceil(oz / CAN_OZ - 1e-9);
    return `${cans} ${cans === 1 ? 'can or bottle' : 'cans or bottles'} (12 oz)`;
  }
  if (kind === 'spirit' || kind === 'liqueur' || BY_BOTTLE.has(key)) {
    const bottles = Math.ceil(oz / BOTTLE_OZ - 1e-9);
    return `${bottles} ${bottles === 1 ? 'bottle' : 'bottles'} (750 ml)`;
  }
  return null;
}

function line(m: Measure, servings: number): BatchLine {
  const label = INGREDIENTS[m.key].label;
  if (m.dashes) {
    const dashes = m.dashes * servings;
    // About 8 dashes to a teaspoon. Big batches read better in teaspoons.
    const amount = dashes >= 16 ? `${dashes} dashes · about ${Math.round((dashes / 8) * 2) / 2} tsp` : `${dashes} ${dashes === 1 ? 'dash' : 'dashes'}`;
    return { key: m.key, label, amount, have: null, totalOz: 0 };
  }
  const totalOz = (m.oz ?? 0) * servings;
  const cups = cupsText(totalOz);
  return { key: m.key, label, amount: cups ? `${ozText(totalOz)} · ${cups}` : ozText(totalOz), have: haveText(m.key, totalOz), totalOz };
}

/** Scales a recipe. Returns null when the recipe has no standard spec yet. */
export function batchFor(recipeId: string, servings: number): Batch | null {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  const spec = RECIPE_SPECS[recipeId];
  if (!recipe || !spec) return null;
  const n = clampServings(servings);
  const lines = spec.map((m) => line(m, n));
  const pitcher = lines.filter((l) => !BUBBLY.has(l.key));
  const atServing = lines.filter((l) => BUBBLY.has(l.key));
  const still = pitcher.reduce((s, l) => s + l.totalOz, 0);
  // Shaking or stirring each drink adds about a fifth water. A pitcher needs it added by hand.
  const dilutionOz = atServing.length === 0 && still > 0 ? quarter(still * 0.2) : null;
  return { recipe, servings: n, pitcher, atServing, dilutionOz, pitcherOz: quarter(still + (dilutionOz ?? 0)) };
}

/** One line for VoiceOver and sharing: "Margarita for 10: 20 oz tequila, ...". */
export function batchSummary(b: Batch): string {
  const parts = [...b.pitcher, ...b.atServing].map((l) => `${l.amount.split(' · ')[0]} ${l.label}`);
  return `${b.recipe.name} for ${b.servings}: ${parts.join(', ')}.`;
}

export { ozText as formatOz, cupsText as formatCups };
