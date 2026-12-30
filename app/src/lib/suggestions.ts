import { sameBottleKey } from './world-drinks';

/** One row in the list that appears while you type: our catalog first, then the bottle library, the world drinks library, then our online drinks table. */
export type Suggestion = { key: string; name: string; category: string; catalogId: string | null; image: string | null; sizeMl: number | null };

/**
 * One row per bottle, best source first. "Tito's", "Titos Vodka" and "Tito's Handmade Vodka" are one bottle.
 * If the first match has no photo and a later source has a real one, the row gets that photo.
 */
export function mergeSuggestions(sources: Suggestion[][], limit: number): Suggestion[] {
  const seen = new Map<string, Suggestion>();
  for (const s of sources.flat()) {
    // Without spaces, so "Hennessy V S" and "Hennessy VS" are one row.
    const k = sameBottleKey(s.name).replace(/ /g, '');
    if (!k) continue;
    const first = seen.get(k);
    if (!first) seen.set(k, { ...s });
    else if (!first.image && s.image) first.image = s.image;
  }
  return [...seen.values()].slice(0, limit);
}
