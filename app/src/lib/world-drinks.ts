// The world drinks library: about 90,000 beers, wines, spirits, ciders and mixers from many countries,
// about 33,000 of them with barcodes. It ships inside the app (assets/data/drinks.tsv), so search and
// barcode scans work offline and cost nothing.
// Built by tools/build-world-drinks.mjs from free, open data:
// Open Food Facts (ODbL, photos CC BY-SA), Wikidata (CC0) and the Oregon Liquor & Cannabis Commission list;
// tools/add-official-registers.mjs adds the drinks US states have approved. About 156,000 more, mostly wine
// and beer, are only on the server (search_drinks).
// Names, makers, kinds, sizes, ABV, barcodes and a photo id only. No prices.
import { codeVariants } from './barcode';
import { normalize } from './label-match';

export const WORLD_ATTRIBUTION = 'Drinks from Open Food Facts (ODbL, photos CC BY-SA), Wikidata (CC0) and public records of Oregon, Connecticut, Texas and Montgomery County, Maryland.';

export type WorldDrink = {
  name: string;
  brand: string | null;
  category: string;
  sizeMl: number | null;
  abv: number | null;
  barcodes: string[];
  imageUrl: string | null;
  country: string | null;
};

type Library = {
  drinks: WorldDrink[];
  keys: string[];
  /** First two letters of every word in a key, to the drinks that have such a word. */
  byStart: Map<string, number[]>;
  byCode: Map<string, number>;
  /** Same-bottle key to its product photo. */
  photoByKey: Map<string, string>;
};

let lib: Library | null = null;
let loading: Promise<boolean> | null = null;
const listeners = new Set<() => void>();

/** Open Food Facts photo URL from the barcode and the photo id ("fr.6"). */
export function photoUrl(code: string, photo: string): string | null {
  const m = photo.match(/^([a-z]{2,3})\.(\d+)$/);
  if (!m || !/^\d{8,14}$/.test(code)) return null;
  const path = code.length > 8 ? `${code.padStart(13, '0').slice(0, 3)}/${code.padStart(13, '0').slice(3, 6)}/${code.padStart(13, '0').slice(6, 9)}/${code.padStart(13, '0').slice(9)}` : code;
  return `https://images.openfoodfacts.org/images/products/${path}/front_${m[1]}.${m[2]}.400.jpg`;
}

/** Turns the library file into memory. Lines starting with # are notes. */
export function parseWorldDrinks(text: string): Library {
  const lib = emptyLibrary();
  addLines(lib, text.split('\n'));
  return lib;
}

/** The same, a slice at a time with a pause between slices, so typing never freezes while 92,000 drinks load. */
export async function parseWorldDrinksSlowly(text: string, sliceMs = 8): Promise<Library> {
  const lib = emptyLibrary();
  let from = 0;
  while (from < text.length) {
    const start = Date.now();
    while (from < text.length && Date.now() - start < sliceMs) {
      // About 200 lines, cut at a line end.
      let to = from + 16_000 < text.length ? text.indexOf('\n', from + 16_000) : text.length;
      if (to < 0) to = text.length;
      addLines(lib, text.slice(from, to).split('\n'));
      from = to + 1;
    }
    await new Promise((next) => setTimeout(next, 0));
  }
  return lib;
}

const emptyLibrary = (): Library => ({ drinks: [], keys: [], byStart: new Map(), byCode: new Map(), photoByKey: new Map() });

function addLines({ drinks, keys, byStart, byCode, photoByKey }: Library, lines: string[]): void {
  for (const line of lines) {
    if (!line || line.startsWith('#')) continue;
    const f = line.split('\t');
    if (f.length < 10 || !f[0]) continue;
    const i = drinks.length;
    const codes = f[5] ? f[5].split(',') : [];
    drinks.push({
      name: f[0],
      brand: f[1] || null,
      category: f[2] || 'Other',
      sizeMl: f[3] ? Number(f[3]) || null : null,
      abv: f[4] ? Number(f[4]) || null : null,
      barcodes: codes,
      imageUrl: codes[0] && f[6] ? photoUrl(codes[0], f[6]) : null,
      country: f[7] || null,
    });
    const key = f[9] || normalize(f[0]);
    keys.push(key);
    const seen = new Set<string>();
    for (const w of key.split(' ')) {
      const s = w.slice(0, 2);
      if (!s || seen.has(s)) continue;
      seen.add(s);
      const list = byStart.get(s);
      if (list) list.push(i);
      else byStart.set(s, [i]);
    }
    for (const c of codes) if (!byCode.has(c)) byCode.set(c, i);
    const photo = drinks[i].imageUrl;
    const same = photo ? sameBottleKey(f[0]) : '';
    if (photo && same && !photoByKey.has(same)) photoByKey.set(same, photo);
  }
}

/** For tests and tools: use this text as the library. */
export function setWorldDrinksText(text: string | null) {
  lib = text == null ? null : parseWorldDrinks(text);
  loading = null;
  listeners.forEach((l) => l());
}

/** Loads the library from the app bundle once, in the background. True when it is ready. */
export function loadWorldDrinks(): Promise<boolean> {
  if (lib) return Promise.resolve(true);
  if (!loading) {
    loading = (async () => {
      try {
        // Required here, not at the top, so tests and tools never load the 6 MB file through the bundler.
        const { Asset } = await import('expo-asset');
        const { File } = await import('expo-file-system');
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- a bundled file, the Expo way
        const asset = Asset.fromModule(require('../../assets/data/drinks.tsv'));
        await asset.downloadAsync();
        if (!asset.localUri) return false;
        const text = await new File(asset.localUri).text();
        lib = await parseWorldDrinksSlowly(text);
        listeners.forEach((l) => l());
        return true;
      } catch {
        loading = null;
        return false;
      }
    })();
  }
  return loading;
}

export function worldDrinksReady(): boolean {
  return lib !== null;
}

/** Called once when the library finishes loading. Returns a function that stops listening. */
export function onWorldDrinksReady(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * The real product photo of a drink, found by its name in the library ("Tito's" and "Tito's Handmade Vodka"
 * are one bottle). Null when the library has no photo of it, or has not loaded yet.
 */
export function worldPhotoFor(name: string): string | null {
  if (!lib) return null;
  const key = sameBottleKey(name);
  return key ? (lib.photoByKey.get(key) ?? null) : null;
}

export function worldDrinkCount(): number {
  return lib?.drinks.length ?? 0;
}

/**
 * Drinks whose name (or maker) has every typed word, best first, the same rules as the bottle library:
 * the name starts with what was typed, then a word starts with it, then it is inside a word.
 * Needs two letters; until the library has loaded it finds nothing.
 */
export function searchWorld(query: string, limit = 10): WorldDrink[] {
  if (!lib) return [];
  const q = normalize(query);
  if (q.length < 2) return [];
  const typed = q.split(' ');
  const last = typed[typed.length - 1];
  const done = typed.slice(0, -1);
  // Start from the drinks that have a word starting like the longest finished word (or the first word).
  const anchor = [...done].sort((a, b) => b.length - a.length)[0] ?? (last.length >= 2 ? last : null);
  if (!anchor || anchor.length < 2) return [];
  const pool = lib.byStart.get(anchor.slice(0, 2)) ?? [];
  const scored: { i: number; s: number; len: number }[] = [];
  for (const i of pool) {
    const key = lib.keys[i];
    const words = key.split(' ');
    if (!done.every((w) => words.some((x) => x.startsWith(w)))) continue;
    let s: number;
    if (key.startsWith(q)) s = 3;
    else if (words.some((x) => x.startsWith(last))) s = 2;
    else if (last.length >= 3 && key.includes(last)) s = 1;
    else continue;
    const d = lib.drinks[i];
    // Bottles people know first: ones with a barcode and photo, then regular kinds.
    if (d.barcodes.length) s += 0.3;
    if (d.imageUrl) s += 0.2;
    if (d.category !== 'Other') s += 0.2;
    scored.push({ i, s, len: key.length });
  }
  return scored
    .sort((a, b) => b.s - a.s || a.len - b.len)
    .slice(0, limit)
    .map((x) => lib!.drinks[x.i]);
}

/** The drink with this barcode (UPC-A, UPC-E or EAN-13, any spelling), or null. */
export function worldByBarcode(code: string): WorldDrink | null {
  if (!lib || !/^\d{6,14}$/.test(code)) return null;
  for (const c of codeVariants(code)) {
    const i = lib.byCode.get(c);
    if (i !== undefined) return lib.drinks[i];
  }
  return null;
}

/**
 * For the photo scan: drinks with a word that matches one of these label words (whole word, 3 letters or more).
 * Keeps the label matcher fast with 90,000 drinks.
 */
export function worldCandidates(labelWords: string[], max = 4000): WorldDrink[] {
  if (!lib) return [];
  const want = new Set(labelWords.map((w) => normalize(w)).filter((w) => w.length >= 3));
  const hits = new Map<number, number>();
  for (const w of want) {
    for (const i of lib.byStart.get(w.slice(0, 2)) ?? []) {
      if (lib.keys[i].split(' ').includes(w)) hits.set(i, (hits.get(i) ?? 0) + 1);
    }
  }
  return [...hits]
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([i]) => lib!.drinks[i]);
}

// ---------- Same bottle, said differently (B13-6) ----------
const FILLER = new Set(['the', 'handmade', 'original', 'brand', 'premium', 'vodka', 'gin', 'rum', 'tequila', 'whiskey', 'whisky', 'liqueur', 'wine', 'beer', 'cider', 'mezcal', 'cognac', 'brandy', 'champagne', 'seltzer']);

/**
 * One key for names that are the same bottle: "Tito's", "Titos Vodka" and "Tito's Handmade Vodka" all give "titos".
 * Filler words and kind words are dropped. Search shows one row per key.
 */
export function sameBottleKey(name: string): string {
  const words = normalize(name).split(' ').filter(Boolean);
  const core = words.filter((w) => !FILLER.has(w));
  return (core.length ? core : words).join(' ');
}
