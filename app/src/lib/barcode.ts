// Barcode lookup, in order:
// 1. The local catalog on the phone (the caller does this).
// 2. Our own copy of Open Food Facts drinks in Supabase (public.barcode_product), refreshed daily.
// 3. The barcode-lookup Edge Function, which asks the Open Food Facts API once and saves the answer.
// 4. Without Supabase (dev builds), the Open Food Facts API directly.
// Only the barcode number is sent. No personal data.
// Drink data from Open Food Facts (openfoodfacts.org), under the Open Database License (ODbL).
import { supabase } from './supabase';

export const OFF_ATTRIBUTION = 'Drink data and product photos from Open Food Facts (data: ODbL, photos: CC BY-SA).';

export type BarcodeHit = { name: string; brand: string | null; category: string; sizeMl: number | null; imageUrl?: string | null; from?: 'table' | 'api' | 'device' };

const validCode = (code: string) => /^\d{6,14}$/.test(code);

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
  [/hard-seltzer|hard seltzer|seltzer/, 'Seltzer'],
  [/\bciders?\b/, 'Cider'],
  [/beer|lager|\bales?\b|\bipa\b|pilsner|stout/, 'Beer'],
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

type Row = { barcode: string; name: string; brand: string | null; category: string; size_ml: number | null; image_url: string | null };
const fromRow = (r: Row, from: BarcodeHit['from']): BarcodeHit => ({ name: r.name, brand: r.brand, category: r.category, sizeMl: r.size_ml, imageUrl: r.image_url, from });

/** EAN-13 with a leading 0 is the same product as the 12-digit UPC-A. Try both. */
export function codeVariants(code: string): string[] {
  const c = code.trim();
  const out = [c];
  if (c.length === 12) out.push('0' + c);
  if (c.length === 13 && c.startsWith('0')) out.push(c.slice(1));
  return out;
}

export async function lookupBarcode(code: string): Promise<BarcodeHit | null> {
  if (!validCode(code)) return null;
  const sb = supabase();
  if (!sb) return lookupOpenFoodFacts(code).then((h) => (h ? { ...h, from: 'device' as const } : null));
  try {
    const { data } = await sb.from('barcode_product').select('barcode,name,brand,category,size_ml,image_url').in('barcode', codeVariants(code)).limit(1);
    if (data?.[0]) return fromRow(data[0] as Row, 'table');
    const res = await sb.functions.invoke<{ product: Row | null }>('barcode-lookup', { body: { barcode: code } });
    if (res.data?.product) return fromRow(res.data.product, 'api');
    if (!res.error) return null;
  } catch {
    // fall through to the direct lookup
  }
  return lookupOpenFoodFacts(code).then((h) => (h ? { ...h, from: 'device' as const } : null));
}
