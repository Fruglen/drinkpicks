// Barcode lookup: local catalog first (caller), then Open Food Facts, then manual entry.
// Only the barcode number is sent. No personal data.

export type BarcodeHit = { name: string; brand: string | null; category: string; sizeMl: number | null };

const CATEGORY_WORDS: [RegExp, string][] = [
  [/cognac|brandy|armagnac/, 'Cognac'],
  [/whisk(e)?y|bourbon|scotch|rye/, 'Whiskey'],
  [/tequila/, 'Tequila'],
  [/mezcal/, 'Mezcal'],
  [/vodka/, 'Vodka'],
  [/\bgin\b|gins/, 'Gin'],
  [/\brum\b|rums/, 'Rum'],
  [/champagne/, 'Champagne'],
  [/prosecco|sparkling|cava/, 'Sparkling'],
  [/wine/, 'Wine'],
  [/liqueur|cream-liqueur|amaro|aperitif/, 'Liqueur'],
  [/vermouth/, 'Vermouth'],
  [/beer|lager|ale/, 'Beer'],
  [/non-alcoholic|alcohol-free|soda|juice|water/, 'Non-alcoholic'],
];

export function guessCategory(text: string): string {
  const t = text.toLowerCase();
  for (const [re, cat] of CATEGORY_WORDS) if (re.test(t)) return cat;
  return 'Other';
}

export function parseSizeMl(q: string | undefined | null): number | null {
  if (!q) return null;
  const m = q.toLowerCase().replace(',', '.').match(/([\d.]+)\s*(ml|cl|l)\b/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const ml = m[2] === 'l' ? n * 1000 : m[2] === 'cl' ? n * 10 : n;
  return Number.isFinite(ml) && ml > 0 ? Math.round(ml) : null;
}

export async function lookupOpenFoodFacts(code: string, timeoutMs = 6000): Promise<BarcodeHit | null> {
  if (!/^\d{6,14}$/.test(code)) return null;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,categories_tags,quantity`, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Drinkpicks/1.0 (iOS app)' },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { status?: number; product?: { product_name?: string; brands?: string; categories_tags?: string[]; quantity?: string } };
    const p = body.product;
    if (body.status !== 1 || !p?.product_name) return null;
    const brand = p.brands?.split(',')[0]?.trim() || null;
    const name = brand && !p.product_name.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${p.product_name}` : p.product_name;
    return { name: name.trim(), brand, category: guessCategory(`${(p.categories_tags ?? []).join(' ')} ${p.product_name}`), sizeMl: parseSizeMl(p.quantity) };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}
