import { alphaCutout } from '@/bar3d/cutout';
import { BRAND_BOTTLE_NAMES, BRAND_BOTTLE_SLUGS, brandBottleFor, canonical } from '@/data/brand-bottles';
import { CATALOG } from '@/data/catalog';

describe('brand bottles', () => {
  it('finds the brand bottle for its exact product, however it is written', () => {
    expect(brandBottleFor('Hennessy VS')?.slug).toBe('hennessy');
    expect(brandBottleFor('Hennessy V.S Cognac 750ml')?.slug).toBe('hennessy');
    expect(brandBottleFor("Jack Daniel's Old No. 7 Tennessee Whiskey")?.slug).toBe('jack');
    expect(brandBottleFor('Moët & Chandon Impérial Brut')?.slug).toBe('moet');
    expect(brandBottleFor('Glenfiddich 12 Year Old Single Malt Scotch Whisky')?.slug).toBe('glenfiddich');
    expect(brandBottleFor('Tanqueray London Dry Gin 1L')?.slug).toBe('tanqueray');
    expect(brandBottleFor('Patrón Silver Tequila')?.slug).toBe('patron');
  });

  it('never shows another bottle of the same brand', () => {
    for (const n of ['Hennessy XO', 'Hennessy VSOP', 'Johnnie Walker Red', 'Absolut Citron', 'Patrón Reposado', 'Grey Goose La Poire', 'Tanqueray No. Ten', 'Jameson Black Barrel', 'Moët Rosé Impérial', 'Don Julio Blanco', 'Don Julio 1942', 'Heineken 0.0', 'Heineken Silver'])
      expect(brandBottleFor(n)).toBeNull();
  });

  it('covers the catalog bottles the website has a photo of, each with a real size', () => {
    const covered = CATALOG.filter((c) => brandBottleFor(c.name));
    expect(covered.length).toBeGreaterThanOrEqual(25);
    expect(BRAND_BOTTLE_SLUGS).toHaveLength(32);
    for (const slug of BRAND_BOTTLE_SLUGS) {
      const b = brandBottleFor(BRAND_BOTTLE_NAMES[slug][0]);
      expect(b?.slug).toBe(slug);
      expect(b!.h).toBeGreaterThan(0.15);
    }
    expect(canonical('Bacardí Superior White Rum')).toBe('bacardi superior white');
  });
});

describe('alphaCutout', () => {
  it('reads a bottle outline from a see-through picture, base first', () => {
    // A 20 x 40 picture: a 10-wide body (rows 10-39) under a 4-wide neck (rows 0-9).
    const w = 20, h = 40, d = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const inside = y < 10 ? x >= 8 && x < 12 : x >= 5 && x < 15;
        if (inside) d[(y * w + x) * 4 + 3] = 255;
      }
    const cut = alphaCutout(d, w, h)!;
    expect(cut.rows[0].v).toBe(1);
    expect(cut.rows[0].hw).toBeCloseTo(0.25);
    expect(cut.rows[cut.rows.length - 1].hw).toBeCloseTo(0.1);
    expect(cut.rows.every((r) => Math.abs(r.c - 0.5) < 1e-9)).toBe(true);
    expect(cut.aspect).toBeCloseTo(4);
  });

  it('gives null for an empty picture', () => {
    expect(alphaCutout(new Uint8Array(16 * 16 * 4), 16, 16)).toBeNull();
  });
});
