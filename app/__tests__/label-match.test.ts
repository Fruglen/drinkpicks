import { guessName, matchLabel, normalize, rankBottles, scoreBottle, searchWords } from '@/lib/label-match';

let mockRows: Record<string, unknown>[] = [];
const mockOr = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: () => ({
    from: () => ({ select: () => ({ or: (f: string) => { mockOr(f); return { limit: async () => ({ data: mockRows }) }; } }) }),
  }),
}));

const b = (name: string, brand: string, category = 'Other', catalogId: string | null = 'c') => ({ name, brand, category, sizeMl: null, image: null, catalogId });
const CATALOG = [
  b("Tito's Handmade Vodka", "Tito's", 'Vodka'),
  b('Don Julio Blanco', 'Don Julio', 'Tequila'),
  b('Don Julio Reposado', 'Don Julio', 'Tequila'),
  b('Don Julio 1942', 'Don Julio', 'Tequila'),
  b('Johnnie Walker Black', 'Johnnie Walker', 'Whiskey'),
  b('Johnnie Walker Red', 'Johnnie Walker', 'Whiskey'),
  b('Hennessy VS', 'Hennessy', 'Cognac'),
];

describe('label match', () => {
  it('normalizes accents and apostrophes', () => {
    expect(normalize('Tito’s Handmade')).toBe('titos handmade');
    expect(normalize('Patrón  Añejo')).toBe('patron anejo');
  });

  it("finds Tito's from typical label lines", () => {
    const top = rankBottles(['TITO’S', 'HANDMADE', 'VODKA', 'AUSTIN, TEXAS', '40% ALC/VOL', '750 ML'], CATALOG)[0];
    expect(top?.name).toBe("Tito's Handmade Vodka");
  });

  it('picks the right expression of a brand', () => {
    expect(rankBottles(['DON JULIO', 'REPOSADO', 'TEQUILA'], CATALOG)[0]?.name).toBe('Don Julio Reposado');
    expect(rankBottles(['Don Julio', '1942', 'Añejo Tequila'], CATALOG)[0]?.name).toBe('Don Julio 1942');
    expect(rankBottles(['JOHNNIE', 'WALKER', 'BLACK LABEL', 'AGED 12 YEARS'], CATALOG)[0]?.name).toBe('Johnnie Walker Black');
  });

  it('copes with one misread letter and words run together', () => {
    expect(rankBottles(['HENNESSV', 'VERY SPECIAL', 'COGNAC'], CATALOG)[0]?.name).toBe('Hennessy VS');
    expect(rankBottles(['DONJULIO', 'BLANCO'], CATALOG)[0]?.name).toBe('Don Julio Blanco');
  });

  it('finds nothing on a label it does not know', () => {
    expect(rankBottles(['SMALL BATCH', 'GRAPEFRUIT SODA'], CATALOG)).toEqual([]);
    expect(scoreBottle(['vodka'], { name: "Tito's Handmade Vodka", brand: "Tito's" })).toBe(0);
  });

  it('chooses search words and a name guess', () => {
    expect(searchWords(['TITO’S', 'HANDMADE', 'VODKA', '750 ML', 'AUSTIN, TEXAS'])).toEqual(['handmade', 'austin', 'titos']);
    expect(guessName(['750 ML', 'BALCONES', 'Texas Single Malt'])).toBe('Balcones');
  });

  it('searches our drinks table when the phone catalog has no match', async () => {
    mockRows = [{ name: 'Crown Royal Regal Apple', brand: 'Crown Royal', category: 'Whiskey', size_ml: 1750, image_url: 'https://images.openfoodfacts.org/images/products/crown.jpg' }];
    const r = await matchLabel(['CROWN ROYAL', 'REGAL APPLE', '1.75 L'], CATALOG);
    expect(mockOr).toHaveBeenCalled();
    expect(r.candidates[0]?.name).toBe('Crown Royal Regal Apple');
    expect(r.sizeMl).toBe(1750);
    expect(r.candidates[0]?.image).toBe('https://images.openfoodfacts.org/images/products/crown.jpg');
  });
});
