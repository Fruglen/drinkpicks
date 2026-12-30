import { libraryBottles, searchLibrary } from '@/lib/drink-library';
import { matchLabel } from '@/lib/label-match';
import { mergeSuggestions, type Suggestion } from '@/lib/suggestions';

const row = (name: string, over: Partial<Suggestion> = {}): Suggestion => ({ key: name, name, category: 'Vodka', catalogId: null, image: null, sizeMl: null, ...over });

test('one bottle shows once, keeps the best source and borrows a photo', () => {
  const out = mergeSuggestions([[row("Tito's Handmade Vodka", { catalogId: 'c1' })], [row('Titos Vodka', { image: 'https://x/t.png' }), row('Grey Goose')]], 5);
  expect(out).toHaveLength(2);
  expect(out[0]).toMatchObject({ catalogId: 'c1', image: 'https://x/t.png' });
});

test('"V S" and "VS" are one row', () => {
  expect(mergeSuggestions([[row('Hennessy VS')], [row('Hennessy V S'), row('Hennessy VSOP')]], 5).map((r) => r.name)).toEqual(['Hennessy VS', 'Hennessy VSOP']);
});

test('stops at the limit', () => {
  expect(mergeSuggestions([['Aperol', 'Campari', 'Fernet'].map((n) => row(n))], 2)).toHaveLength(2);
});

test.each(['Hennes', 'Don Jul', 'Casam', 'Jack Dan', 'Macall'])('typing "%s" offers bottles', (typed) => {
  expect(searchLibrary(typed, 5).length).toBeGreaterThan(0);
});

test.each([['Hennesy', /Hennessy/], ['Casamigoss', /Casamigos/], ['Jamesson', /Jameson/]])('a misspelled "%s" still finds the bottle', async (typed, want) => {
  const { candidates } = await matchLabel([typed], libraryBottles().map((b) => ({ ...b, image: null, catalogId: null })));
  expect(candidates.some((c) => want.test(c.name))).toBe(true);
});
