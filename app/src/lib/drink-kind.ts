// Guess what a drink is from its name: "Guinness" is beer, "Hennessy" is cognac.
// Used to turn free-text likes ("my friends drink Rémy 1738") into list lines with sensible
// quantities. Unknown names count as spirits, the safest guess for pours per bottle.

export type DrinkKind = 'spirit' | 'beer' | 'wine' | 'sparkling';

const RULES: { re: RegExp; kind: DrinkKind; category: string }[] = [
  { re: /\b(champagne|mo[eë]t|veuve|prosecco|cava|ros[eé] bubbly|sparkling|ace of spades|armand|lu[cç] belaire|belaire|mumm|ciroc rose)\b/i, kind: 'sparkling', category: 'Sparkling' },
  { re: /\b(beer|lager|ipa|ale|stout|pilsner|guinness|stella|heineken|corona|modelo|michelob|bud ?light|budweiser|coors|miller|dos equis|pacifico|tecate|red stripe|star lager|peroni|blue moon|white claw|truly|seltzer|presidente|carib|kalik|banks)\b/i, kind: 'beer', category: 'Beer' },
  { re: /\b(wine|merlot|cabernet|pinot|chardonnay|sauvignon|riesling|malbec|zinfandel|moscato|sangria|ros[eé]|stella rosa)\b/i, kind: 'wine', category: 'Wine' },
  { re: /\b(cognac|hennessy|r[eé]my|1738|d'?uss[eé]|courvoisier|martell|hine|brandy)\b/i, kind: 'spirit', category: 'Cognac' },
  { re: /\b(tequila|don julio|patr[oó]n|casamigos|1942|herradura|espol[oó]n|clase azul|jose cuervo|teremana|reposado|a[nñ]ejo|mezcal)\b/i, kind: 'spirit', category: 'Tequila' },
  { re: /\b(whisk(e)?y|bourbon|scotch|jameson|crown royal|jack daniel'?s|johnnie walker|buchanan'?s|maker'?s mark|glenfiddich|macallan|woodford|bulleit|jim beam|old parr|chivas)\b/i, kind: 'spirit', category: 'Whiskey' },
  { re: /\b(vodka|tito'?s|ciroc|c[iî]roc|grey goose|absolut|smirnoff|ketel one|belvedere)\b/i, kind: 'spirit', category: 'Vodka' },
  { re: /\b(rum|bacardi|appleton|wray|captain morgan|malibu|mount gay|havana|don q|flor de ca[nñ]a|kraken|sailor jerry)\b/i, kind: 'spirit', category: 'Rum' },
  { re: /\b(gin|tanqueray|hendrick'?s|bombay|beefeater)\b/i, kind: 'spirit', category: 'Gin' },
];

export function drinkKind(name: string, category?: string | null): { kind: DrinkKind; category: string } {
  // Drop accents first: "D'ussé" becomes "D'usse", so word edges work.
  const text = `${name} ${category ?? ''}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const r of RULES) if (r.re.test(text)) return { kind: r.kind, category: category || r.category };
  return { kind: 'spirit', category: category || 'Spirit' };
}

/** Servings in one unit of each kind: a 750 ml bottle of spirits is about 16 pours of 1.5 oz. */
export const POURS: Record<DrinkKind, number> = { spirit: 16, sparkling: 6, wine: 5, beer: 12 };
export const UNIT: Record<DrinkKind, string> = { spirit: 'bottle', sparkling: 'bottle', wine: 'bottle', beer: 'pack' };
/** Rough store price per unit, only for the "About $X to buy" estimate. */
export const PRICE: Record<DrinkKind, number> = { spirit: 35, sparkling: 30, wine: 16, beer: 18 };
