import { INGREDIENTS, RECIPES, type Ingredient, type IngredientKey, type Recipe } from '@/data/recipes';
import { isEmpty } from './levels';

// "What can I make?": match local recipes to the bottles in My Bar. Offline, no AI.
// Spirits match by category (Hennessy VS counts as cognac). Liqueurs match by name.
// Pantry items (citrus, syrup, soda water, ice...) are assumed. Other mixers show as "Need".

export type BarBottle = { id: string; name: string; category: string; level: number };
export type Missing = { key: IngredientKey; label: string; emptyBottle: BarBottle | null };
export type Match = { recipe: Recipe; missing: Missing[]; uses: string[]; barIds: string[]; labels: string[] };

export const FILTERS = ['all', 'ready', 'need1', 'noAlcohol'] as const;
export type Filter = (typeof FILTERS)[number];
export const FILTER_LABELS: Record<Filter, string> = { all: 'All', ready: 'Ready now', need1: 'Need 1 thing', noAlcohol: 'No alcohol' };

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

/** Does this bottle count as the ingredient? Takes a key or the ingredient itself. */
export function fits(key: IngredientKey | Ingredient, b: BarBottle): boolean {
  const ing: Ingredient = typeof key === 'string' ? INGREDIENTS[key] : key;
  const name = norm(b.name);
  const cat = norm(b.category);
  if (ing.names?.some((n) => name.includes(norm(n)))) return true;
  if (ing.kind === 'spirit') return !!ing.categories?.includes(cat);
  if (ing.kind === 'mixer') return name.includes(norm(ing.label));
  return false;
}

export function matchRecipe(recipe: Recipe, bar: BarBottle[]): Match {
  const missing: Missing[] = [];
  const uses: string[] = [];
  const barIds: string[] = [];
  const labels: string[] = [];
  for (const key of recipe.ingredients) {
    const ing: Ingredient = INGREDIENTS[key];
    if (key === 'ice') continue;
    labels.push(ing.label);
    if (ing.kind === 'pantry') {
      uses.push(ing.label);
      continue;
    }
    const candidates = bar.filter((b) => fits(ing, b));
    // Use the fullest bottle that fits.
    const full = candidates.filter((b) => !isEmpty(b.level)).sort((a, b) => b.level - a.level)[0];
    if (full) {
      uses.push(full.name);
      barIds.push(full.id);
    } else {
      uses.push(ing.label);
      missing.push({ key, label: ing.label, emptyBottle: candidates[0] ?? null });
    }
  }
  return { recipe, missing, uses, barIds, labels };
}

/** "You have everything", "Need grapefruit soda", "Your Grey Goose is empty", "Need 2 things" */
export function statusLine(m: Match): string {
  if (!m.missing.length) return 'You have everything';
  if (m.missing.length > 1) return `Need ${m.missing.length} things: ${m.missing.map((x) => x.label).join(', ')}`;
  const x = m.missing[0];
  return x.emptyBottle ? `Your ${x.emptyBottle.name} is empty` : `Need ${x.label}`;
}

/** Name for the restock list: the empty bottle, or the missing item. */
export const restockName = (x: Missing) => (x.emptyBottle ? x.emptyBottle.name : x.label.charAt(0).toUpperCase() + x.label.slice(1));

const rank = (a: Match, b: Match) => a.missing.length - b.missing.length || a.recipe.minutes - b.recipe.minutes || a.recipe.name.localeCompare(b.recipe.name);

export function whatCanIMake(bar: BarBottle[], filter: Filter, recipes: Recipe[] = RECIPES): Match[] {
  const all = recipes.map((r) => matchRecipe(r, bar));
  if (filter === 'noAlcohol') return all.filter((m) => m.recipe.mocktail).sort(rank);
  const drinks = all.filter((m) => !m.recipe.mocktail && m.barIds.length > 0);
  if (filter === 'ready') return drinks.filter((m) => m.missing.length === 0).sort(rank);
  if (filter === 'need1') return drinks.filter((m) => m.missing.length === 1).sort(rank);
  return drinks.filter((m) => m.missing.length <= 2).sort(rank);
}

/** Picks AI tip card (demo): a ready drink that uses a liqueur or the fullest bottle. */
export function tipFor(bar: BarBottle[]): { match: Match; text: string } | null {
  const ready = whatCanIMake(bar, 'all').filter((m) => m.missing.length <= 1);
  if (!ready.length) return null;
  // Prefer something you can make right now (a real cocktail over a pour), then one that needs one thing.
  const now = ready.filter((m) => m.missing.length === 0);
  const pick = now.find((m) => m.recipe.minutes >= 3) ?? now[0] ?? ready.find((m) => m.recipe.minutes >= 5) ?? ready[0];
  const used = bar.find((b) => pick.barIds.includes(b.id));
  const need = pick.missing.length ? ` You need ${pick.missing[0].label}.` : ' You have everything.';
  return { match: pick, text: `Try a ${pick.recipe.name}. You have the ${used?.name ?? 'bottle'}.${need} Takes about ${pick.recipe.minutes} minutes.` };
}

const STOP = new Set(['what', 'can', 'make', 'with', 'the', 'and', 'for', 'have', 'some', 'something', 'drink', 'drinks', 'tonight', 'good', 'easy', 'any', 'idea', 'ideas', 'cocktail', 'cocktails', 'how', 'about', 'should', 'could', 'would', 'my', 'bar', 'using', 'use', 'like', 'want', 'need', 'please', 'give', 'suggest', 'party', 'guests', 'that', 'this', 'from', 'are', 'you', 'there']);

/** "Ask Picks AI" in demo mode: answers from the local list only. */
export function askBarDemo(question: string, bar: BarBottle[]): string {
  const q = norm(question);
  if (!q) return '';
  const words = q.split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/s$/, ''));
  const tokens = (m: Match) => norm([m.recipe.name, ...m.uses, ...m.labels].join(' ')).split(/[^a-z0-9]+/);
  const hit = (m: Match) => {
    const t = tokens(m);
    return words.some((w) => t.some((x) => x === w || x.startsWith(w)));
  };
  const all = RECIPES.map((r) => matchRecipe(r, bar));
  const wantsNoAlcohol = /no alcohol|non.?alcoholic|mocktail|sober|not drinking|zero proof/.test(q);
  const pool = wantsNoAlcohol ? all.filter((m) => m.recipe.mocktail) : all;
  const hits = pool
    .filter(hit)
    .sort((a, b) => Number(b.barIds.length > 0) - Number(a.barIds.length > 0) || rank(a, b))
    .slice(0, 3);
  const picks = hits.length ? hits : pool.filter((m) => !m.missing.length && (wantsNoAlcohol || m.barIds.length)).sort(rank).slice(0, 3);
  if (!picks.length) return 'I could not find a match in your bar. Try the No alcohol filter for ideas with what is in the kitchen.';
  const lines = picks.map((m) => `${m.recipe.name}: ${statusLine(m).toLowerCase()}.`);
  return `${lines.join(' ')} Keep water on the table too.`;
}
