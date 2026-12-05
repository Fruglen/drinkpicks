import { swapFor, swapLine } from '@/lib/swaps';

const bar = [
  { id: 'a', name: 'Bulleit Bourbon', category: 'Whiskey', level: 0.6 },
  { id: 'b', name: 'Tito’s', category: 'Vodka', level: 0 },
  { id: 'c', name: 'Canada Dry Ginger Ale', category: 'Non-alcoholic', level: 1 },
];

test('finds a bottle on the shelf that stands in', () => {
  const s = swapFor({ key: 'cognac' }, bar);
  expect(s?.bottle.id).toBe('a');
  expect(swapLine(s!)).toBe('Use your Bulleit Bourbon instead. Bourbon works. A little sweeter.');
  expect(swapFor({ key: 'gingerBeer' }, bar)?.bottle.id).toBe('c');
});

test('empty bottles and unknown ingredients give no swap', () => {
  expect(swapFor({ key: 'gin' }, bar)).toBeNull();
  expect(swapFor({ key: 'tomato' }, bar)).toBeNull();
});
