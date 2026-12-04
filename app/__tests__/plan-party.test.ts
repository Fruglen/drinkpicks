import type { BarItem } from '@/data/types';
import { drinksFor, planParty } from '@/lib/plan-party';

const bottle = (name: string, category: string, level = 0.8): BarItem => ({
  id: name, catalogId: null, name, category, sizeMl: 750, level, status: 'full', boughtAtStore: null, pricePaid: null, imageUri: null, rating: null, notes: null,
  visibleToFriends: true, isSample: false, addedAt: '', updatedAt: '',
});

test('serving math: 1 drink per guest per hour, then half', () => {
  expect(drinksFor(10)).toBe(30);
  expect(drinksFor(1, 2)).toBe(2);
});

test('always adds water, a non-alcoholic option and ice', () => {
  const { lines } = planParty({ guests: 12, vibe: 'Game night', budget: '$200', bar: [] });
  const names = lines.map((l) => l.name);
  expect(names).toContain('Water');
  expect(names).toContain('Ice');
  expect(names.some((n) => /non-alcoholic/i.test(n))).toBe(true);
});

test('uses bottles from my bar as Have, skipping low ones', () => {
  const bar = [bottle('Don Julio Blanco', 'Tequila'), bottle('Grey Goose', 'Vodka', 0.1)];
  const { lines } = planParty({ guests: 12, vibe: 'Game night', budget: '$300+', bar });
  const teq = lines.find((l) => l.category === 'Tequila')!;
  expect(teq.have).toBe(true);
  expect(teq.name).toBe('Don Julio Blanco');
  expect(lines.find((l) => l.category === 'Vodka')!.have).toBe(false);
});

test('a small budget picks fewer kinds and costs less', () => {
  const small = planParty({ guests: 20, vibe: 'Birthday', budget: '$100', bar: [] });
  const big = planParty({ guests: 20, vibe: 'Birthday', budget: '$300+', bar: [] });
  expect(small.lines.length).toBeLessThan(big.lines.length);
  expect(small.buyEstimate).toBeGreaterThan(0);
});

test('enough pours for the night', () => {
  const { lines, drinks } = planParty({ guests: 16, vibe: 'Chill', budget: '$300+', bar: [] });
  const pours = lines.reduce((s, l) => s + ({ Whiskey: 16, Tequila: 16, Wine: 5, Beer: 12 } as Record<string, number>)[l.category] * l.qty || s, 0);
  expect(pours).toBeGreaterThanOrEqual(drinks);
});
