// The world drinks library that ships in the app (assets/data/drinks.tsv).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseWorldDrinks, parseWorldDrinksSlowly, photoUrl, sameBottleKey, searchWorld, setWorldDrinksText, worldByBarcode, worldCandidates, worldDrinkCount, worldPhotoFor } from '@/lib/world-drinks';

const text = readFileSync(join(__dirname, '..', 'assets', 'data', 'drinks.tsv'), 'utf8');

beforeAll(() => setWorldDrinksText(text));
afterAll(() => setWorldDrinksText(null));

describe('world drinks library', () => {
  it('is large and covers beer, wine and spirits', () => {
    expect(worldDrinkCount()).toBeGreaterThan(50000);
    const kinds = new Set(text.split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t')[2]));
    for (const k of ['Beer', 'Wine', 'Whiskey', 'Vodka', 'Gin', 'Rum', 'Tequila', 'Liqueur', 'Cider', 'Champagne', 'Non-alcoholic']) expect(kinds).toContain(k);
  });

  it('loads in slices to the same library, and lets other work run in between', async () => {
    let turns = 0;
    const tick = setInterval(() => turns++, 0);
    const slow = await parseWorldDrinksSlowly(text, 4);
    clearInterval(tick);
    const fast = parseWorldDrinks(text);
    expect(slow.keys).toEqual(fast.keys);
    expect(slow.byCode.size).toBe(fast.byCode.size);
    expect(slow.photoByKey.size).toBe(fast.photoByKey.size);
    expect(turns).toBeGreaterThan(5);
  });

  it('has no prices', () => {
    // Store names like "Leader Price" are fine; money amounts are not.
    expect(text).not.toMatch(/\$\s?\d|€\s?\d|\d\s?€|\bUSD\b|\bEUR\b/);
  });

  it('finds drinks from many countries while typing', () => {
    expect(searchWorld('guinness').some((d) => /guinness/i.test(d.name))).toBe(true);
    expect(searchWorld('heineken').some((d) => /heineken/i.test(d.name))).toBe(true);
    expect(searchWorld('jameson').some((d) => /jameson/i.test(d.name))).toBe(true);
    expect(searchWorld('moet').some((d) => /mo[eë]t/i.test(d.name))).toBe(true);
    expect(searchWorld('tito').some((d) => /tito/i.test(d.name))).toBe(true);
  });

  it('finds the real product photo of a bottle by name, said either way', () => {
    expect(worldPhotoFor('La Marca Prosecco')).toMatch(/^https:\/\/images\.openfoodfacts\.org\/images\/products\/.+\.400\.jpg$/);
    expect(worldPhotoFor("Tito's")).toBe(worldPhotoFor("Tito's Handmade Vodka"));
    expect(worldPhotoFor('Zzqxw Made Up Spirit')).toBeNull();
  });

  it('needs two letters and returns nothing for nonsense', () => {
    expect(searchWorld('g')).toEqual([]);
    expect(searchWorld('zzqxw')).toEqual([]);
  });

  it('finds a drink by barcode in any spelling (EAN-13 or UPC-A)', () => {
    const line = text.split('\n').find((l) => /^Tito's Handmade Vodka\t/.test(l))!;
    const code = line.split('\t')[5].split(',')[0];
    expect(worldByBarcode(code)?.name).toBe("Tito's Handmade Vodka");
    if (code.length === 13 && code.startsWith('0')) expect(worldByBarcode(code.slice(1))?.name).toBe("Tito's Handmade Vodka");
    expect(worldByBarcode('0000000000000')).toBeNull();
    expect(worldByBarcode('abc')).toBeNull();
  });

  it('builds Open Food Facts photo links from the barcode', () => {
    expect(photoUrl('5000213002339', 'fr.8')).toBe('https://images.openfoodfacts.org/images/products/500/021/300/2339/front_fr.8.400.jpg');
    expect(photoUrl('01810622', 'en.19')).toBe('https://images.openfoodfacts.org/images/products/01810622/front_en.19.400.jpg');
    expect(photoUrl('123', 'en.1')).toBeNull();
  });

  it('gives the photo scan only drinks that share a label word', () => {
    const c = worldCandidates(['guinness', 'draught']);
    expect(c.length).toBeGreaterThan(0);
    expect(c.length).toBeLessThan(500);
    expect(c[0].name.toLowerCase()).toContain('guinness');
  });
});

describe('same bottle, said differently (B13-6)', () => {
  it("treats Tito's three ways as one bottle", () => {
    expect(sameBottleKey("Tito's")).toBe('titos');
    expect(sameBottleKey('Titos Vodka')).toBe('titos');
    expect(sameBottleKey("Tito's Handmade Vodka")).toBe('titos');
  });

  it('keeps different bottles apart', () => {
    expect(sameBottleKey('Bulleit Bourbon')).not.toBe(sameBottleKey('Bulleit Rye'));
    expect(sameBottleKey("Jack Daniel's Tennessee Honey")).not.toBe(sameBottleKey("Jack Daniel's"));
  });

  it('never returns an empty key', () => {
    expect(sameBottleKey('Vodka')).toBe('vodka');
  });
});

describe('no prices in looked-up names', () => {
  it('cuts shop prices out of product names', () => {
    const { stripPrice } = jest.requireActual('@/lib/barcode') as typeof import('@/lib/barcode');
    expect(stripPrice('Edeka Paulaner Weißbier kristallklar 500ml 1.29€ 1l 2.58€')).toBe('Edeka Paulaner Weißbier kristallklar');
    expect(stripPrice('Erdinger Helles 2,19 €')).toBe('Erdinger Helles');
    expect(stripPrice('Bud Light $9.99 12 pack')).toBe('Bud Light');
    expect(stripPrice("Jack Daniel's Old No. 7")).toBe("Jack Daniel's Old No. 7");
    expect(stripPrice('Leader Price Cidre doux')).toBe('Leader Price Cidre doux');
  });
});
