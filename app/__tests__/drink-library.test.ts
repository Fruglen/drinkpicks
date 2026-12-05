import { CATALOG } from '@/data/catalog';
import data from '@/data/drink-library.json';
import { libraryBottles, searchLibrary } from '@/lib/drink-library';
import { rankBottles } from '@/lib/label-match';

jest.mock('@/lib/supabase', () => ({ supabase: () => null }));

const names = (q: string, n = 12) => searchLibrary(q, n).map((b) => b.name);

describe('drinks library', () => {
  it('ships thousands of bottles with names and kinds, and no prices', () => {
    expect(data.items.length).toBeGreaterThan(2000);
    for (const i of data.items.slice(0, 200)) {
      expect(typeof i.n).toBe('string');
      expect(typeof i.k).toBe('string');
      expect(Object.keys(i).every((k) => ['n', 'k', 'b', 's', 'p'].includes(k))).toBe(true);
    }
  });

  it('shows bottles while you type, apostrophes or not', () => {
    expect(names('jack d')[0]).toMatch(/^Jack Daniel's/);
    expect(names('jack daniels').some((n) => /Tennessee Apple/.test(n))).toBe(true);
    expect(names('jack daniels apple')).toContain("Jack Daniel's Tennessee Apple");
    expect(names('crown royal')[0]).toBe('Crown Royal');
    expect(names('titos').some((n) => /^Tito's/.test(n))).toBe(true);
    expect(names('')).toEqual([]);
  });

  it('puts names that start with what you typed first', () => {
    const r = names('don julio', 30);
    expect(r.length).toBeGreaterThan(3);
    expect(r.every((n) => n.startsWith('Don Julio'))).toBe(true);
  });

  it('lets the photo scan find a flavor that is not in the built-in catalog', () => {
    const lib = libraryBottles().map((b) => ({ ...b, image: null, catalogId: null }));
    const top = rankBottles(["JACK DANIEL'S", 'TENNESSEE', 'APPLE', 'WHISKEY', 'SPECIALTY', '35% ALC/VOL'], lib)[0];
    expect(top?.name).toBe("Jack Daniel's Tennessee Apple");
    const honey = rankBottles(['Jack', "Daniel's", 'TENNESSEE HONEY', 'Liqueur blended with Jack Daniel’s'], lib)[0];
    expect(honey?.name).toBe("Jack Daniel's Tennessee Honey");
  });

  it('still picks the classic bottle from a plain Old No. 7 label, by a clear lead', () => {
    const cat = CATALOG.map((c) => ({ name: c.name, brand: c.brand, category: c.category, sizeMl: c.defaultSizeMl, image: c.image, catalogId: 'c' }));
    const lib = libraryBottles().map((b) => ({ ...b, image: null, catalogId: null }));
    const [top, next] = rankBottles(["JACK DANIEL'S", 'Old No.7', 'BRAND', 'TENNESSEE', 'SOUR MASH', 'WHISKEY', '40% alc./vol.'], [...cat, ...lib]);
    expect(top?.name).toBe("Jack Daniel's Old No. 7");
    expect(top!.score - (next?.score ?? 0)).toBeGreaterThanOrEqual(1);
  });
});
