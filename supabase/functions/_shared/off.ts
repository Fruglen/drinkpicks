// Open Food Facts helpers shared by barcode-lookup and barcode-sync.
// Data from Open Food Facts (https://world.openfoodfacts.org), Open Database License (ODbL 1.0).
// OFF asks every app to send a User-Agent that names it.

export const OFF = 'https://world.openfoodfacts.org';
export const USER_AGENT = 'Drinkpicks/1.0 (https://github.com/Fruglen/drinkpicks)';
export const FIELDS = 'code,product_name,brands,categories_tags,quantity,image_front_small_url,last_modified_t';

export type OffProduct = {
  code?: string;
  product_name?: string;
  brands?: string;
  categories_tags?: string[];
  quantity?: string;
  image_front_small_url?: string;
  last_modified_t?: number;
};

export type BarcodeRow = {
  barcode: string;
  name: string;
  brand: string | null;
  category: string;
  size_ml: number | null;
  image_url: string | null;
  source: 'openfoodfacts';
  source_modified_at: string | null;
  updated_at: string;
};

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
  [/liqueur|amaro|aperitif/, 'Liqueur'],
  [/vermouth/, 'Vermouth'],
  [/cider/, 'Cider'],
  [/beer|lager|\bale\b|stout|ipa/, 'Beer'],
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
  return Number.isFinite(ml) && ml > 0 && ml < 100000 ? Math.round(ml) : null;
}

/** Barcodes are stored without leading-zero padding differences: keep OFF's code as given. */
export const validCode = (c: unknown): c is string => typeof c === 'string' && /^[0-9]{6,14}$/.test(c);

/** Some shop listings put the price in the name ("Helles 500ml 2,19€"). Drinkpicks never shows prices: cut from there. */
export function stripPrice(name: string): string {
  return name
    .replace(/(\s|^)(\d+([.,]\d+)?\s?(€|eur\b|usd\b|\$)|[€$]\s?\d|\d+[.,]\d{2}\s?e\b).*$/i, '')
    .replace(/\s+\d+([.,]\d+)?\s?(ml|cl|l|liter|litre)\s*$/i, '')
    .trim();
}

export function toRow(p: OffProduct, now = new Date()): BarcodeRow | null {
  const name0 = stripPrice(p.product_name?.trim() ?? '');
  if (!validCode(p.code) || !name0) return null;
  const brand = p.brands?.split(',')[0]?.trim() || null;
  const name = brand && !name0.toLowerCase().includes(brand.toLowerCase()) ? `${brand} ${name0}` : name0;
  return {
    barcode: p.code,
    name: name.slice(0, 200),
    brand,
    category: guessCategory(`${(p.categories_tags ?? []).join(' ')} ${name0}`),
    size_ml: parseSizeMl(p.quantity),
    image_url: p.image_front_small_url?.startsWith('https://') ? p.image_front_small_url : null,
    source: 'openfoodfacts',
    source_modified_at: p.last_modified_t ? new Date(p.last_modified_t * 1000).toISOString() : null,
    updated_at: now.toISOString(),
  };
}

export async function offFetch(path: string, timeoutMs = 8000): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(`${OFF}${path}`, { headers: { 'User-Agent': USER_AGENT }, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
