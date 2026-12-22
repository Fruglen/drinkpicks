import { brandBottleFor } from '@/data/brand-bottles';

// Scanned and library names carry more words than ours. They must still find the brand's own bottle,
// but never another product of the same brand (Glen, December 20: scanned bottles showed only a name).
describe('brand bottles from scanned names', () => {
  it('finds the bottle when the extra words only say where it is from or that it is the standard bottle', () => {
    const cases: [string, string][] = [
      ['Irish Whiskey Jameson (40%)', 'jameson'],
      ['Jameson Original Irish Whiskey 70cl', 'jameson'],
      ['Grey Goose Original Vodka', 'greygoose'],
      ['Grey Goose Imported Vodka', 'greygoose'],
      ['Tito Handmade Texas Vodka', 'titos'],
      ["Tito's Handmade Vodka 80 Proof", 'titos'],
      ['Absolut Vodka 40% vol', 'absolut'],
      ['Absolut Original Swedish Vodka', 'absolut'],
      ['Campari Bitters', 'campari'],
      ['Champagne veuve clicquot brut', 'veuve'],
      ['Aperol Liqueur', 'aperol'],
      ['Patrón Silver Tequila 100% de Agave', 'patron'],
      ['Baileys The Original Irish Cream', 'baileys'],
      ['Moët & Chandon Champagne Impérial Brut 12% vol', 'moet'],
      ['Tanqueray London Dry Gin Imported', 'tanqueray'],
      ['Diageo Tanqueray', 'tanqueray'],
      // The alcohol-free bottle, never the regular Heineken.
      ['Heineken 0% beer', 'heineken-00'],
      ['Heineken 0% Alc', 'heineken-00'],
      ['Heineken 5% vol', 'heineken'],
    ];
    for (const [name, slug] of cases) expect([name, brandBottleFor(name)?.slug]).toEqual([name, slug]);
  });

  it('still never shows another product of the brand', () => {
    for (const n of [
      'Jameson 18 Year Old Irish Whiskey', 'Jameson Black Barrel whisky 40%', 'Jameson Caskmates IPA edition (40%)', 'Grey Goose Altius Vodka',
      'Grey Goose le Citron Flavored Vodka', 'Absolut Grapefruit', 'Absolut Blackcurrant Vodka', 'Baileys Chocolate', 'Baileys Salted Caramel',
      'Bacardi Black Rum', 'Bacardi 8 Year Dark Bahamian Rum', 'Moet & Chandon Champagne Rosé Impérial', 'Tanqueray Gin Flor de Sevilla',
      'Tanqueray Blackcurrant Royale Distilled Gin', 'Aperol Spritz', 'Aperol Soda', 'Don julio', 'Hennessy Henny Berry', 'Campari Wild Turkey',
      'Campari Skyy Vodka', 'Hennessy Fine de Cognac', 'Heineken Silver', 'Corona Light', 'Bacardi Grey Goose Altius',
    ])
      expect([n, brandBottleFor(n)?.slug ?? null]).toEqual([n, null]);
  });

  it('picks the most specific bottle', () => {
    expect(brandBottleFor('Johnnie Walker Double Black Label Blended Scotch')?.slug).toBe('jw-double');
    expect(brandBottleFor('Hennessy V.S.O.P Privilege Cognac Imported')?.slug).toBe('hennessy-vsop');
    expect(brandBottleFor('Hennessy XO Cognac France')?.slug).toBe('hennessy-xo');
  });
});
