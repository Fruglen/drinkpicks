// Photo scan: match the words the phone read off a bottle label against our drinks.
// The photo never leaves the phone. Apple's on-device text reader turns it into lines of text,
// and only a few label words are used to search our own drinks table (barcode_product).
import { guessCategory, parseSizeMl } from './barcode';
import { supabase } from './supabase';

export type LabelCandidate = { name: string; brand: string | null; category: string; sizeMl: number | null; image: string | null; catalogId: string | null; score: number };
type Bottle = Omit<LabelCandidate, 'score'>;

// Words that are on many labels and say nothing about which bottle it is.
const NOISE = new Set([
  'the', 'and', 'of', 'by', 'with', 'for', 'est', 'since', 'co', 'company', 'inc', 'ltd', 'llc', 'product', 'imported', 'import', 'importer',
  'distilled', 'distillery', 'distilling', 'distillers', 'bottled', 'bottle', 'produced', 'made', 'aged', 'old', 'fine', 'quality', 'original', 'premium',
  'alc', 'vol', 'proof', 'alcohol', 'ml', 'cl', 'l', 'liter', 'litre', 'usa', 'us', 'texas', 'kentucky', 'mexico', 'france', 'scotland', 'ireland',
  'tennessee', 'sour', 'mash', 'label', 'brand', 'handcrafted', 'batch', 'small', 'year', 'years',
  'spirit', 'spirits', 'whisky', 'whiskey', 'vodka', 'tequila', 'gin', 'rum', 'cognac', 'brandy', 'mezcal', 'wine', 'beer', 'liqueur', 'straight', 'blended', 'bourbon', 'scotch', 'single', 'malt',
]);

/** Lowercase, no accents, no apostrophes ("Tito’s" becomes "titos"), other marks become spaces. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’'`´]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const tokens = (s: string) => normalize(s).split(' ').filter(Boolean);

/** True when two words are the same, allowing one wrong letter in longer words (the reader can misread). */
function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** Joined words too, so "JOHNNIE" "WALKER" on two lines still matches, and "DONJULIO" matches "don julio". */
function labelWords(lines: string[]): string[] {
  const words = lines.flatMap(tokens);
  const pairs = words.slice(1).map((w, i) => words[i] + w);
  return [...words, ...pairs];
}

const has = (words: string[], w: string) => words.some((x) => near(x, w));

/** How well one bottle fits the label. 0 means it does not fit. */
export function scoreBottle(words: string[], b: Pick<Bottle, 'name' | 'brand'>): number {
  const brandToks = tokens(b.brand ?? '');
  const brandHit = brandToks.length > 0 && (brandToks.every((t) => has(words, t)) || has(words, brandToks.join('')));
  const rest = tokens(b.name).filter((t) => !brandToks.includes(t));
  const specific = rest.filter((t) => !NOISE.has(t));
  const hits = specific.filter((t) => has(words, t)).length;
  if (!brandHit && hits < 2) return 0;
  // A matching brand counts most. Each matching detail ("1942", "Reposado") adds, each missing one takes a little away.
  return (brandHit ? 3 : 0) + hits - 0.25 * (specific.length - hits);
}

/** Ranks bottles against the label and drops near-duplicate names. Best first. */
export function rankBottles(lines: string[], bottles: Bottle[], limit = 5): LabelCandidate[] {
  const words = labelWords(lines);
  const seen = new Set<string>();
  return bottles
    .map((b) => ({ ...b, score: scoreBottle(words, b) }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score || Number(!!b.catalogId) - Number(!!a.catalogId) || a.name.length - b.name.length)
    .filter((c) => {
      const k = normalize(c.name);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, limit);
}

/** The few label words worth searching for: long, not noise, not numbers. Longest first. */
export function searchWords(lines: string[], max = 4): string[] {
  const out: string[] = [];
  for (const w of [...new Set(lines.flatMap(tokens))].sort((a, b) => b.length - a.length)) {
    if (w.length < 4 || /^\d+$/.test(w) || NOISE.has(w)) continue;
    out.push(w);
    if (out.length >= max) break;
  }
  return out;
}

/** A starting point for the name box when nothing matched: the biggest words on the label. */
export function guessName(lines: string[]): string {
  const line = lines.map((l) => l.trim()).filter((l) => /[a-z]{3}/i.test(l) && !/\d+\s*(ml|cl|proof|%)/i.test(l))[0] ?? '';
  return line
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .slice(0, 60);
}

type Row = { name: string; brand: string | null; category: string; size_ml: number | null; image_url: string | null };

/** Bottles in our Supabase drinks table that mention any of the label words. Empty when offline. */
async function searchOurDrinks(words: string[]): Promise<Bottle[]> {
  const sb = supabase();
  if (!sb || !words.length) return [];
  // Words are a-z and 0-9 only (see normalize), so they are safe inside the filter.
  const or = words.flatMap((w) => [`name.ilike.%${w}%`, `brand.ilike.%${w}%`]).join(',');
  try {
    const { data } = await sb.from('barcode_product').select('name,brand,category,size_ml,image_url').or(or).limit(60);
    return ((data ?? []) as Row[]).map((r) => ({ name: r.name, brand: r.brand, category: r.category, sizeMl: r.size_ml, image: r.image_url, catalogId: null }));
  } catch {
    return [];
  }
}

/** Matches label text against the phone's catalog first, then our drinks table. */
export async function matchLabel(lines: string[], localCatalog: Bottle[]): Promise<{ candidates: LabelCandidate[]; guess: string; category: string; sizeMl: number | null }> {
  const text = lines.join(' ');
  const local = rankBottles(lines, localCatalog);
  const remote = (local[0]?.score ?? 0) >= 4 ? [] : rankBottles(lines, await searchOurDrinks(searchWords(lines)));
  const candidates = rankBottles(lines, [...local, ...remote]);
  return { candidates, guess: guessName(lines), category: guessCategory(text), sizeMl: parseSizeMl(text) };
}
