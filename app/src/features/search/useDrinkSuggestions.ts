import { useEffect, useMemo, useState } from 'react';
import * as repo from '@/data/repos';
import type { CatalogBottle } from '@/data/types';
import { stripPrice } from '@/lib/barcode';
import { libraryBottles, searchLibrary } from '@/lib/drink-library';
import { matchLabel, normalize } from '@/lib/label-match';
import { supabase } from '@/lib/supabase';
import { mergeSuggestions, type Suggestion } from '@/lib/suggestions';
import { loadWorldDrinks, onWorldDrinksReady, photoUrl, searchWorld, worldDrinksReady } from '@/lib/world-drinks';
import { useStore } from '@/state/store';
import { useQuery } from '@/state/useQuery';

type Late = { q: string; rows: Suggestion[] };
const NONE: Late = { q: '', rows: [] };

/** Bottles in our online drinks table (mostly beer, wine and imports) whose name has the typed words. */
async function searchOnline(q: string): Promise<Suggestion[]> {
  const sb = supabase();
  const words = normalize(q).split(' ').filter((w) => w.length >= 2).slice(0, 4);
  if (!sb || !words.length) return [];
  try {
    let req = sb.from('barcode_product').select('name,category,size_ml,image_url');
    // Words are a-z and 0-9 only (see normalize), so they are safe inside the filter.
    for (const w of words) req = req.ilike('name', `%${w}%`);
    const { data } = await req.limit(8);
    return ((data ?? []) as { name: string; category: string; size_ml: number | null; image_url: string | null }[]).map((r) => ({
      key: `online-${r.name}`, name: stripPrice(r.name) || r.name, category: r.category, catalogId: null, image: r.image_url, sizeMl: r.size_ml,
    }));
  } catch {
    return [];
  }
}

type LibraryRow = { name: string; category: string; size_ml: number | null; barcodes: string[] | null; photo: string | null };

/** The full drinks library on our server: about 245,000 drinks, with the wines and beers that are too many to keep on the phone. */
async function searchFullLibrary(q: string): Promise<Suggestion[]> {
  const sb = supabase();
  const typed = normalize(q);
  if (!sb || typed.length < 3) return [];
  try {
    const { data } = await sb.rpc('search_drinks', { q: typed, max_rows: 12 });
    return ((data ?? []) as LibraryRow[]).map((r) => ({
      key: `full-${r.name}`, name: r.name, category: r.category, catalogId: null, image: r.barcodes?.[0] && r.photo ? photoUrl(r.barcodes[0], r.photo) : null, sizeMl: r.size_ml,
    }));
  } catch {
    return [];
  }
}

/** "Hennesy" or "Patrn": the closest bottles we know, for when nothing has exactly what was typed. */
async function searchClose(q: string): Promise<Suggestion[]> {
  const db = useStore.getState().db;
  const catalog = db ? await repo.searchCatalog(db, '', 500) : [];
  const { candidates } = await matchLabel([q], [
    ...catalog.map((c) => ({ name: c.name, brand: c.brand, category: c.category, sizeMl: c.defaultSizeMl, image: c.image, catalogId: c.id })),
    ...libraryBottles().map((b) => ({ name: b.name, brand: b.brand, category: b.category, sizeMl: b.sizeMl, image: null, catalogId: null })),
  ]);
  return candidates.map((c) => ({ key: `close-${c.name}`, name: c.name, category: c.category, catalogId: c.catalogId, image: c.image, sizeMl: c.sizeMl }));
}

/** Bottles to offer while someone types a name. `paused` stops the slower searches once they have picked one. */
export function useDrinkSuggestions(query: string, { limit = 12, paused = false }: { limit?: number; paused?: boolean } = {}): Suggestion[] {
  const q = query.trim();
  const results = useQuery((db) => (q ? repo.searchCatalog(db, q, 6) : Promise.resolve([] as CatalogBottle[])), [q]);
  // The world drinks library loads in the background the first time someone types.
  const [worldReady, setWorldReady] = useState(worldDrinksReady());
  const typing = !!q;
  useEffect(() => {
    if (worldReady || !typing) return;
    const stop = onWorldDrinksReady(() => setWorldReady(true));
    loadWorldDrinks().then((ok) => ok && setWorldReady(true));
    return stop;
  }, [worldReady, typing]);

  const onPhone = useMemo(() => {
    if (!q) return [];
    return mergeSuggestions([
      (results ?? []).map((r) => ({ key: r.id, name: r.name, category: r.category, catalogId: r.id, image: r.image, sizeMl: r.defaultSizeMl })),
      searchLibrary(q, 10).map((b) => ({ key: `lib-${b.name}`, name: b.name, category: b.category, catalogId: null, image: null, sizeMl: b.sizeMl })),
      searchWorld(q, 10).map((w) => ({ key: `world-${w.name}`, name: w.name, category: w.category, catalogId: null, image: w.imageUrl, sizeMl: w.sizeMl })),
    ], limit);
    // worldReady: search again once the world library has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, results, worldReady, limit]);

  const [online, setOnline] = useState<Late>(NONE);
  const [close, setClose] = useState<Late>(NONE);
  const nothing = onPhone.length === 0;
  useEffect(() => {
    if (q.length < 3 || paused) return;
    let live = true;
    const t = setTimeout(() => {
      Promise.all([searchFullLibrary(q), searchOnline(q)]).then((found) => live && setOnline({ q, rows: found.flat() }));
      if (nothing && q.length >= 4) searchClose(q).then((rows) => live && setClose({ q, rows })).catch(() => {});
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, paused, nothing]);

  return useMemo(
    () => mergeSuggestions([onPhone, online.q === q ? online.rows : [], nothing && close.q === q ? close.rows : []], limit),
    [onPhone, online, close, nothing, q, limit],
  );
}
