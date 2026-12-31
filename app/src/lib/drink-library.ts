// The drinks library: about 3,000 bottle names that ship inside the app, so search shows matches
// while you type (even offline) and the photo scan has real bottles to match a label against.
// Built by tools/build-drink-library.mjs from the Oregon Liquor & Cannabis Commission's public list
// of every spirit sold in Oregon. Names, kinds, sizes and proof only; no prices.
// That list has few cognacs, so data/cognacs.json adds the main houses. It is kept by hand and is
// not touched when the library is rebuilt.
import cognacs from '@/data/cognacs.json';
import data from '@/data/drink-library.json';
import { normalize } from './label-match';

export const LIBRARY_ATTRIBUTION = "Bottle names from the Oregon Liquor & Cannabis Commission's public product list.";

export type LibraryBottle = { name: string; brand: string | null; category: string; sizeMl: number; proof: number | null };

type Raw = { n: string; k: string; b?: string; s?: number; p?: number };

let cache: { bottle: LibraryBottle; key: string; words: string[] }[] | null = null;

function all() {
  if (!cache) {
    const listed = new Set((data.items as Raw[]).map((r) => normalize(r.n)));
    const extra = (cognacs.items as Raw[]).filter((r) => !listed.has(normalize(r.n)));
    cache = [...(data.items as Raw[]), ...extra].map((r) => {
      const bottle: LibraryBottle = { name: r.n, brand: r.b ?? null, category: r.k, sizeMl: r.s ?? 750, proof: r.p ?? null };
      const key = normalize(r.n);
      return { bottle, key, words: key.split(' ') };
    });
  }
  return cache;
}

/** Every bottle in the library (for the photo scan). */
export function libraryBottles(): LibraryBottle[] {
  return all().map((e) => e.bottle);
}

/**
 * Bottles whose name has every typed word, best first: the name starts with what was typed,
 * then a word starts with it, then it is anywhere in a word. "jack d" finds Jack Daniel's.
 */
export function searchLibrary(query: string, limit = 12): LibraryBottle[] {
  const q = normalize(query);
  if (!q) return [];
  const typed = q.split(' ');
  const last = typed[typed.length - 1];
  const done = typed.slice(0, -1);
  const scored: { b: LibraryBottle; s: number; len: number }[] = [];
  for (const e of all()) {
    // Finished words must each be the start of a word; the word still being typed may be part of one.
    if (!done.every((w) => e.words.some((x) => x.startsWith(w)))) continue;
    let s: number;
    if (e.key.startsWith(q)) s = 3;
    else if (e.words.some((x) => x.startsWith(last))) s = 2;
    else if (e.key.includes(last)) s = 1;
    else continue;
    // Bottles over regular kinds (canned cocktails are "Other") come first.
    if (e.bottle.category !== 'Other') s += 0.5;
    scored.push({ b: e.bottle, s, len: e.key.length });
  }
  return scored
    .sort((a, b) => b.s - a.s || a.len - b.len)
    .slice(0, limit)
    .map((x) => x.b);
}
