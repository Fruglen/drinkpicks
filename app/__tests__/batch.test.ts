/** @jest-environment node */
import { RECIPE_SPECS } from '@/data/recipe-specs';
import { RECIPES } from '@/data/recipes';
import { batchFor, batchSummary, canBatch, clampServings, formatCups, formatOz } from '@/lib/batch';

describe('batch calculator', () => {
  it('has a spec only for recipes that exist, using only their own ingredients', () => {
    const ids = new Set(RECIPES.map((r) => r.id));
    for (const [id, spec] of Object.entries(RECIPE_SPECS)) {
      expect(ids.has(id)).toBe(true);
      const recipe = RECIPES.find((r) => r.id === id)!;
      for (const m of spec) expect(recipe.ingredients).toContain(m.key);
    }
    expect(Object.keys(RECIPE_SPECS).length).toBeGreaterThanOrEqual(60);
  });

  it('scales a margarita for 10, with bottles to have and water for the pitcher', () => {
    const b = batchFor('margarita', 10)!;
    const tequila = b.pitcher.find((l) => l.key === 'tequila')!;
    expect(tequila.amount).toBe('20 oz · 2½ cups');
    expect(tequila.have).toBe('1 bottle (750 ml)');
    expect(b.pitcher.find((l) => l.key === 'lime')!.amount).toBe('10 oz · 1¼ cups');
    expect(b.pitcher.find((l) => l.key === 'lime')!.have).toBeNull();
    expect(b.atServing).toHaveLength(0);
    expect(b.dilutionOz).toBe(7.5);
    expect(b.pitcherOz).toBe(45);
  });

  it('keeps the fizzy part for each glass and needs no extra water', () => {
    const b = batchFor('moscow-mule', 20)!;
    expect(b.atServing.map((l) => l.key)).toEqual(['gingerBeer']);
    expect(b.pitcher.find((l) => l.key === 'vodka')!.have).toBe('2 bottles (750 ml)');
    expect(b.dilutionOz).toBeNull();
  });

  it('counts dashes, cans and wine bottles', () => {
    const of = batchFor('old-fashioned', 12)!;
    expect(of.pitcher.find((l) => l.key === 'bitters')!.amount).toBe('24 dashes · about 3 tsp');
    expect(batchFor('michelada', 6)!.atServing[0].have).toBe('6 cans or bottles (12 oz)');
    expect(batchFor('sangria', 10)!.pitcher.find((l) => l.key === 'redWine')!.have).toBe('2 bottles (750 ml)');
  });

  it('keeps servings in a sensible range and says no for recipes without a spec', () => {
    expect(clampServings(0)).toBe(2);
    expect(clampServings(500)).toBe(100);
    expect(clampServings(Number.NaN)).toBe(10);
    expect(canBatch('margarita')).toBe(true);
    expect(batchFor('not-a-drink', 10)).toBeNull();
  });

  it('formats amounts for a jigger and a measuring cup', () => {
    expect(formatOz(0.375)).toBe('0.5 oz');
    expect(formatOz(7.25)).toBe('7.25 oz');
    expect(formatCups(4)).toBeNull();
    expect(formatCups(8)).toBe('1 cup');
    expect(formatCups(6.1 * 2)).toBe('1½ cups');
  });

  it('writes a plain summary with no prices', () => {
    const text = batchSummary(batchFor('negroni', 8)!);
    expect(text).toBe('Negroni for 8: 8 oz gin, 8 oz Campari, 8 oz sweet vermouth.');
    expect(text).not.toMatch(/\$|price|deal/i);
  });
});
