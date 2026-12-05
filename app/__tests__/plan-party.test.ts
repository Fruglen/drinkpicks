import type { BarItem } from '@/data/types';
import { parseLikes } from '@/lib/crowd';
import { drinkKind } from '@/lib/drink-kind';
import { defaultTitle, kindLabel } from '@/lib/party-kinds';
import { drinksFor, favoritesFrom, planParty } from '@/lib/plan-party';

const bottle = (name: string, category: string, level = 0.8): BarItem => ({
  id: name, catalogId: null, name, category, sizeMl: 750, packSize: null, level, status: 'full', boughtAtStore: null, pricePaid: null, imageUri: null, rating: null, notes: null,
  visibleToFriends: true, isSample: false, addedAt: '', updatedAt: '', location: null,
});

test('serving math: 1 drink per guest per hour, then half', () => {
  expect(drinksFor(10)).toBe(30);
  expect(drinksFor(1, 2)).toBe(2);
});

test('always adds water, a non-alcoholic option and ice', () => {
  const { lines } = planParty({ guests: 12, kind: 'game_night', budget: '$200', bar: [] });
  const names = lines.map((l) => l.name);
  expect(names).toContain('Water');
  expect(names).toContain('Ice');
  expect(names.some((n) => /non-alcoholic/i.test(n))).toBe(true);
});

test('uses bottles from my bar as Have, skipping low ones', () => {
  const bar = [bottle('Don Julio Blanco', 'Tequila'), bottle('Grey Goose', 'Vodka', 0.1)];
  const { lines } = planParty({ guests: 12, kind: 'game_night', budget: '$300+', bar });
  const teq = lines.find((l) => l.category === 'Tequila')!;
  expect(teq.have).toBe(true);
  expect(teq.name).toBe('Don Julio Blanco');
  expect(lines.find((l) => l.category === 'Vodka')!.have).toBe(false);
});

test('a small budget picks fewer kinds and costs less', () => {
  const small = planParty({ guests: 20, kind: 'birthday', budget: '$100', bar: [] });
  const big = planParty({ guests: 20, kind: 'birthday', budget: '$300+', bar: [] });
  expect(small.lines.length).toBeLessThan(big.lines.length);
  expect(small.buyEstimate).toBeGreaterThan(0);
});

test('enough pours for the night', () => {
  const { lines, drinks } = planParty({ guests: 16, kind: 'other', budget: '$300+', bar: [] });
  const pours = lines.reduce((s, l) => s + ({ Whiskey: 16, Tequila: 16, Wine: 5, Beer: 12, Vodka: 16, Champagne: 6, Sparkling: 6, Cognac: 16 } as Record<string, number>)[l.category] * l.qty || s, 0);
  expect(pours).toBeGreaterThanOrEqual(drinks);
});

test('every party type makes a list', () => {
  for (const kind of ['birthday', 'wedding', 'ceremony', 'graduation', 'game_night', 'other'] as const) {
    const { lines } = planParty({ guests: 30, kind, budget: '$200', bar: [] });
    expect(lines.filter((l) => l.reason !== 'For everyone').length).toBe(4);
  }
  expect(kindLabel('other', 'Housewarming')).toBe('Housewarming');
  expect(defaultTitle('game_night')).toBe('Game Night');
  expect(defaultTitle('other', '')).toBe('Get-together');
});

test("drinks the host's friends like come first, then guests' shelves", () => {
  const favorites = favoritesFrom([
    [{ name: 'Hennessy VS', category: 'Cognac' }, { name: 'Jameson', category: 'Whiskey' }],
    [{ name: 'Hennessy VS', category: 'Cognac' }],
  ]);
  expect(favorites[0]).toEqual({ name: 'Hennessy VS', category: 'Cognac', count: 2 });
  const { lines } = planParty({ guests: 20, kind: 'birthday', budget: '$200', bar: [], likes: ['Guinness'], guestFavorites: favorites });
  expect(lines[0]).toMatchObject({ name: 'Guinness', category: 'Beer', reason: 'Your friends like it' });
  expect(lines[1]).toMatchObject({ name: 'Hennessy VS', reason: '2 guests have it' });
});

test('the optional crowd adds its usual picks after what guests like', () => {
  const { lines } = planParty({ guests: 40, kind: 'wedding', budget: '$300+', bar: [], crowd: 'african' });
  const names = lines.map((l) => l.name);
  expect(names).toEqual(expect.arrayContaining(['Guinness', 'Hennessy VS', 'Rémy Martin 1738']));
  expect(lines.find((l) => l.name === 'Guinness')!.reason).toBe('Often at parties like this');
  // No crowd: party-type picks only.
  const plain = planParty({ guests: 40, kind: 'wedding', budget: '$300+', bar: [] });
  expect(plain.lines.map((l) => l.name)).not.toContain('Guinness');
});

test('a bottle on my bar with the same name counts as Have', () => {
  const bar = [bottle('Hennessy VS', 'Cognac')];
  const { lines } = planParty({ guests: 10, kind: 'other', budget: '$200', bar, likes: ['Hennessy'] });
  expect(lines[0]).toMatchObject({ name: 'Hennessy VS', have: true, reason: 'From your bar' });
});

test('drink kinds from names', () => {
  expect(drinkKind('Guinness').kind).toBe('beer');
  expect(drinkKind("D'ussé VSOP")).toEqual({ kind: 'spirit', category: 'Cognac' });
  expect(drinkKind('Moët Impérial').kind).toBe('sparkling');
  expect(drinkKind('Don Julio Reposado').category).toBe('Tequila');
  expect(drinkKind('Something new').kind).toBe('spirit');
  expect(parseLikes('Guinness, hennessy;Guinness\n  Don Julio ,x')).toEqual(['Guinness', 'hennessy', 'Don Julio']);
});

test('drinks only one guest has leave room for the crowd picks', () => {
  const shelves = [[{ name: 'Bumbu' }, { name: 'Hennessy XO' }, { name: 'Aperol' }], [{ name: 'Jameson' }, { name: 'Kahlua' }]];
  const { lines } = planParty({ guests: 10, kind: 'other', budget: '$200', bar: [], guestFavorites: favoritesFrom(shelves), crowd: 'african' });
  const main = lines.filter((l) => l.reason !== 'For everyone');
  expect(main.filter((l) => l.reason === 'A guest has it')).toHaveLength(2);
  expect(main.some((l) => l.reason === 'Often at parties like this')).toBe(true);
});
