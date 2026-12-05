import { cleanShelf, shelfOptions, shelvesInUse } from '@/lib/shelves';
import { shelfLifeDays } from '@/lib/bar-insights';

test('shelves in use come first, then the common ones', () => {
  const bar = [{ location: 'Kitchen' }, { location: 'Den' }, { location: 'Den' }, { location: null }];
  expect(shelfOptions(bar).slice(0, 4)).toEqual(['Den', 'Kitchen', 'Bar cart', 'Cabinet']);
  expect(shelvesInUse(bar)).toEqual(['Den', 'Kitchen']);
  expect(shelvesInUse([{ location: null }])).toEqual([]);
});

test('typed shelf names are tidied', () => {
  expect(cleanShelf('  bar   cart ')).toBe('Bar cart');
  expect(cleanShelf('   ')).toBeNull();
});

test('opened mixers go off fast', () => {
  expect(shelfLifeDays('Mixer', 'Fever-Tree Tonic')).toBe(3);
  expect(shelfLifeDays('Mixer', 'Fresh lime juice')).toBe(7);
  expect(shelfLifeDays('Mixer', 'Orgeat')).toBeNull();
});
