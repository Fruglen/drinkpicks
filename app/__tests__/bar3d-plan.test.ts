import { bottleLook, labelWords, lookFor } from '@/bar3d/looks';
import { perShelf, shelvesFor, showsPercent, slotsFor, type ShelfBottle } from '@/bar3d/plan';

const b = (id: string, name: string, category: string, level = 1, packSize: number | null = null): ShelfBottle => ({ id, name, category, level, packSize });

describe('bottle looks', () => {
  it('finds the brand, most specific first', () => {
    expect(lookFor("Tito's Handmade Vodka")?.shape).toBe('vodka');
    expect(lookFor('Don Julio 1942 Añejo')?.shape).toBe('tall');
    expect(lookFor('Don Julio Blanco')?.shape).toBe('tequila');
    expect(lookFor('Moët & Chandon Impérial')?.tier).toBe(3);
    expect(lookFor('Johnnie Walker Blue Label')?.opaque).toBe(true);
    expect(lookFor('Johnnie Walker Black Label')?.opaque).toBeFalsy();
  });
  it('falls back to a look for the kind', () => {
    expect(lookFor('Some Small Batch Rye')).toBeNull();
    expect(bottleLook('Some Small Batch Rye', 'Whiskey').shape).toBe('square');
    expect(bottleLook('House Red', 'Wine').opaque).toBe(true);
    expect(bottleLook('Lime Seltzer', 'Seltzer').shape).toBe('can');
  });
  it('splits label words into brand and the rest', () => {
    expect(labelWords("Tito's Handmade Vodka")).toEqual(["Tito's", 'HANDMADE VODKA']);
    expect(labelWords('Grey Goose Vodka')).toEqual(['Grey Goose', 'VODKA']);
    expect(labelWords('Aperol')).toEqual(['Aperol', '']);
    expect(labelWords('Moët & Chandon Impérial')).toEqual(['Moët & Chandon', 'IMPÉRIAL']);
  });
});

describe('shelf plan', () => {
  it('puts the priciest bottles on the top shelves and shows no prices', () => {
    const slots = slotsFor([b('1', 'Modelo Especial', 'Beer', 1, 12), b('2', 'Hennessy V.S', 'Cognac'), b('3', "Tito's Handmade Vodka", 'Vodka')]);
    expect(slots.map((s) => s.front.name)).toEqual(['Hennessy V.S', "Tito's Handmade Vodka", 'Modelo Especial']);
    expect(JSON.stringify(slots)).not.toMatch(/price|\$/i);
  });
  it('stands copies of the same bottle behind the open one, with the count', () => {
    const [s] = slotsFor([b('a', "Tito's Handmade Vodka", 'Vodka', 1), b('b', "Tito's Handmade Vodka", 'Vodka', 0.4), b('c', "TITO'S handmade vodka", 'Vodka', 1), b('d', "Tito's Handmade Vodka", 'Vodka', 1)]);
    expect(s.count).toBe(4);
    expect(s.front.id).toBe('b');
    expect(s.level).toBe(0.4);
    expect(s.behind).toBe(2);
  });
  it('shows a pack as 1 in front and 3 behind', () => {
    const [s] = slotsFor([b('m', 'Modelo Especial', 'Beer', 0.5, 12)]);
    expect(s.pack).toBe(true);
    expect(s.behind).toBe(3);
    expect(showsPercent(s)).toBe(false);
  });
  it('shows a percentage for an open bottle, not a full one (the photo shows it full)', () => {
    const slots = slotsFor([b('w', 'Josh Cellars Cabernet', 'Wine', 0.6), b('v', "Tito's Handmade Vodka", 'Vodka', 1)]);
    const wine = slots.find((s) => s.front.id === 'w')!, vodka = slots.find((s) => s.front.id === 'v')!;
    expect(showsPercent(wine)).toBe(true);
    expect(showsPercent(vodka)).toBe(false);
  });
  it('fits more bottles per shelf on wider screens and cuts shelves', () => {
    expect(perShelf(320)).toBe(3);
    expect(perShelf(402)).toBe(4);
    expect(perShelf(900)).toBe(7);
    const slots = slotsFor(Array.from({ length: 9 }, (_, i) => b(String(i), `Bottle ${i}`, 'Vodka')));
    expect(shelvesFor(slots, 4).map((r) => r.length)).toEqual([4, 4, 1]);
  });
});
