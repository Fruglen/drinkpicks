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
    for (const n of [
      'Johnnie Walker Red', 'Absolut Citron', 'Patrón Reposado', 'Grey Goose La Poire', 'Tanqueray No. Ten', 'Jameson Black Barrel',
      'Moët Rosé Impérial', 'Don Julio Añejo', 'Heineken 0.0', 'Heineken Silver', 'Hennessy Paradis', 'Rémy Martin XO', 'Rémy Martin 1738',
      'Bulleit Bourbon', 'Crown Royal Regal Apple', 'Cîroc Peach', 'Ketel One Botanical', 'Espolòn Reposado', 'Herradura Silver', '1800 Reposado',
      'Mount Gay XO', 'Corona Light', 'Modelo Negra', 'Truly Lemonade', 'Lagunitas Little Sumpin', 'Samuel Adams Summer Ale', 'Shiner Light Blonde',
      'Garrison Brothers Cowboy Bourbon', 'Meiomi Chardonnay', 'Busch', 'Natural Ice',
      'Jim Beam Black', 'Macallan 18', 'Macallan 12 Sherry Oak', 'Glenlivet 18', 'Lagavulin 8', 'Captain Morgan Black Spiced', 'Malibu Pineapple',
      'Beefeater Pink', 'Kahlúa Salted Caramel', 'Bud Light', 'Budweiser Zero', 'Sierra Nevada Hazy Little Thing', 'White Claw Surge', 'Martell VS',
      "Tito's Handmade Vodka Pink",
    ])
      expect(brandBottleFor(n)).toBeNull();
  });

  it('keeps a bottle to its own product where the kind words would let another one match', () => {
    expect(brandBottleFor('Balcones Texas Single Malt Whisky')?.slug).toBe('balcones');
    for (const n of ['Balcones Texas Bourbon', 'Balcones Texas Pot Still Bourbon', 'Balcones Baby Blue', 'Balcones']) expect(brandBottleFor(n)).toBeNull();
    expect(brandBottleFor('Dolin Dry Vermouth de Chambéry 750ml')?.slug).toBe('dolin-dry');
    for (const n of ['Dolin Rouge Vermouth', 'Dolin Blanc', 'Dolin Vermouth', 'Dolin']) expect(brandBottleFor(n)).toBeNull();
  });

  // The catalog bottles that got the brand's own photo on December 11, by catalog name.
  const FROM_BRAND_SITES: [string, string][] = [
    ['1800 Silver', '1800-silver'],
    ["Angel's Envy", 'angelsenvy'],
    ['Angry Orchard Crisp Apple', 'angryorchard'],
    ['Balcones Texas Single Malt', 'balcones'],
    ['Buffalo Trace', 'buffalotrace'],
    ['Bulleit Rye', 'bulleit-rye'],
    ['Busch Light', 'buschlight'],
    ['Cîroc', 'ciroc'],
    ['Corona Extra', 'corona-extra'],
    ['Corona Premier', 'corona-premier'],
    ['Crown Royal', 'crownroyal'],
    ['Disaronno', 'disaronno'],
    ['Dolin Dry Vermouth', 'dolin-dry'],
    ['Don Julio 1942', 'donjulio-1942'],
    ["D'USSÉ VSOP", 'dusse-vsop'],
    ['Espolòn Blanco', 'espolon-blanco'],
    ['Garrison Brothers Small Batch', 'garrison'],
    ['Grand Marnier', 'grandmarnier'],
    ['Hennessy VSOP', 'hennessy-vsop'],
    ['Hennessy XO', 'hennessy-xo'],
    ['Herradura Reposado', 'herradura-reposado'],
    ['Ketel One', 'ketelone'],
    ['Lagunitas IPA', 'lagunitas'],
    ['Lone Star', 'lonestar'],
    ['Martini & Rossi Sweet Vermouth', 'martini-rosso'],
    ['Meiomi Pinot Noir', 'meiomi'],
    ['Modelo Especial', 'modelo-especial'],
    ['Mount Gay Eclipse', 'mountgay'],
    ['Natural Light', 'naturallight'],
    ['Rémy Martin VSOP', 'remy-vsop'],
    ['Samuel Adams Boston Lager', 'samadams'],
    ['Shiner Bock', 'shiner'],
    ['Truly Hard Seltzer', 'truly'],
    ['Tullamore D.E.W.', 'tullamore'],
    ['Voodoo Ranger IPA', 'voodooranger'],
    // December 12, second pass.
    ['Beefeater', 'beefeater'],
    ['Budweiser', 'budweiser'],
    ['Captain Morgan Spiced', 'captainmorgan'],
    ['Cointreau', 'cointreau'],
    ['Don Julio Blanco', 'donjulio-blanco'],
    ['Glenlivet 12', 'glenlivet-12'],
    ['High Noon Sun Sips', 'highnoon'],
    ['Jim Beam', 'jimbeam'],
    ['Kahlúa', 'kahlua'],
    ['Lagavulin 16', 'lagavulin-16'],
    ['Macallan 12', 'macallan-12'],
    ['Malibu', 'malibu'],
    ['Martell Blue Swift', 'martell-blueswift'],
    ['Sierra Nevada Pale Ale', 'sierranevada'],
    ["Tito's Handmade Vodka", 'titos'],
    ['White Claw Hard Seltzer', 'whiteclaw'],
  ];
  it('shows the brand photo for each catalog bottle that has one, and only its own', () => {
    const names = new Set(CATALOG.map((c) => c.name));
    for (const [name, slug] of FROM_BRAND_SITES) {
      expect(names.has(name)).toBe(true);
      expect(brandBottleFor(name)?.slug).toBe(slug);
    }
    expect(brandBottleFor('Hennessy V.S.O.P Privilège Cognac')?.slug).toBe('hennessy-vsop');
    expect(brandBottleFor('Hennessy X.O')?.slug).toBe('hennessy-xo');
    expect(brandBottleFor('Hennessy VS')?.slug).toBe('hennessy');
    expect(brandBottleFor('Don Julio 1942 Añejo Tequila')?.slug).toBe('donjulio-1942');
    expect(brandBottleFor('Don Julio Reposado')?.slug).toBe('donjulio-reposado');
  });

  it('covers the catalog bottles that have a brand photo, each with a real size', () => {
    const covered = CATALOG.filter((c) => brandBottleFor(c.name));
    expect(covered).toHaveLength(25 + FROM_BRAND_SITES.length);
    expect(BRAND_BOTTLE_SLUGS).toHaveLength(32 + FROM_BRAND_SITES.length);
    for (const slug of BRAND_BOTTLE_SLUGS) {
      const b = brandBottleFor(BRAND_BOTTLE_NAMES[slug][0]);
      expect(b?.slug).toBe(slug);
      // The shortest real container is a 12 oz can, about 0.12 m.
      expect(b!.h).toBeGreaterThan(0.1);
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
