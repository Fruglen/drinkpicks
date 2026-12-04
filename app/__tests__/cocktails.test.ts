import { RECIPES } from '@/data/recipes';
import { askBarDemo, matchRecipe, restockName, statusLine, tipFor, whatCanIMake, type BarBottle } from '@/lib/cocktails';

const bar: BarBottle[] = [
  { id: '1', name: 'Rémy Martin 1738', category: 'Cognac', level: 0.15 },
  { id: '2', name: 'Hennessy VS', category: 'Cognac', level: 0.6 },
  { id: '3', name: 'Don Julio Blanco', category: 'Tequila', level: 0.8 },
  { id: '4', name: 'Johnnie Walker Black', category: 'Whiskey', level: 0.45 },
  { id: '5', name: 'Jameson', category: 'Whiskey', level: 0.9 },
  { id: '6', name: 'Grey Goose', category: 'Vodka', level: 0 },
  { id: '7', name: 'Baileys', category: 'Liqueur', level: 0.5 },
  { id: '8', name: 'Moët Impérial', category: 'Champagne', level: 1 },
];
const byName = (n: string) => RECIPES.find((r) => r.name === n)!;

test('at least 80 cocktails and 20 mocktails, unique ids', () => {
  expect(RECIPES.filter((r) => !r.mocktail).length).toBeGreaterThanOrEqual(80);
  expect(RECIPES.filter((r) => r.mocktail).length).toBeGreaterThanOrEqual(20);
  expect(new Set(RECIPES.map((r) => r.id)).size).toBe(RECIPES.length);
});

test('mocktails have no alcohol', () => {
  const { INGREDIENTS } = jest.requireActual('@/data/recipes');
  for (const r of RECIPES.filter((x) => x.mocktail)) {
    for (const k of r.ingredients) expect(['mixer', 'pantry']).toContain(INGREDIENTS[k].kind);
  }
});

test('matches spirits by category: Hennessy VS counts as cognac', () => {
  const m = matchRecipe(byName('Cognac Sour'), bar);
  expect(m.missing).toEqual([]);
  expect(m.uses).toContain('Hennessy VS');
  expect(statusLine(m)).toBe('You have everything');
});

test('a missing mixer is "Need", and goes to restock by name', () => {
  const m = matchRecipe(byName('Paloma'), bar);
  expect(statusLine(m)).toBe('Need grapefruit soda');
  expect(restockName(m.missing[0])).toBe('Grapefruit soda');
});

test('an empty bottle says so and restocks that bottle', () => {
  const m = matchRecipe(byName('Screwdriver'), bar);
  expect(m.missing.map((x) => x.label)).toEqual(['vodka', 'orange juice']);
  const em = matchRecipe(byName('Vodka Soda'), bar);
  expect(statusLine(em)).toBe('Your Grey Goose is empty');
  expect(restockName(em.missing[0])).toBe('Grey Goose');
});

test('liqueurs match by name: Baileys is Irish cream, not coffee liqueur', () => {
  expect(matchRecipe(byName('Baileys on the Rocks'), bar).missing).toEqual([]);
  expect(matchRecipe(byName('Black Russian'), bar).missing.map((x) => x.label)).toEqual(['vodka', 'coffee liqueur']);
});

test('filters', () => {
  const ready = whatCanIMake(bar, 'ready');
  expect(ready.length).toBeGreaterThan(3);
  expect(ready.every((m) => m.missing.length === 0 && !m.recipe.mocktail)).toBe(true);
  expect(whatCanIMake(bar, 'need1').every((m) => m.missing.length === 1)).toBe(true);
  const na = whatCanIMake(bar, 'noAlcohol');
  expect(na.length).toBeGreaterThanOrEqual(20);
  expect(na.every((m) => m.recipe.mocktail)).toBe(true);
  expect(whatCanIMake([], 'all')).toEqual([]);
});

test('tip and ask (demo) stay short and add water', () => {
  expect(tipFor(bar)?.text).toMatch(/^Try a /);
  // When something is ready now, the tip picks it instead of one that needs a shop run.
  expect(tipFor(bar)?.match.missing).toEqual([]);
  expect(tipFor(bar)?.text).toContain('You have everything.');
  expect(tipFor([])).toBeNull();
  const a = askBarDemo('what can I make with tequila?', bar);
  expect(a).toMatch(/Margarita|Paloma|Ranch Water/);
  expect(a).toContain('water');
  expect(askBarDemo('something with no alcohol', bar)).toMatch(/Virgin|Lemonade|Tonic|Toddy|Fizz/);
});
