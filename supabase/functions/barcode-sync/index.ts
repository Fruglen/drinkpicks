// barcode-sync: keeps public.barcode_product in step with Open Food Facts.
// Runs daily from pg_cron (see migration 20261204150000_barcode_sync_cron.sql).
// It asks OFF's search API for alcoholic drinks sold in the US, newest edits first, and stops at
// the first product older than the last run. mode=seed walks pages by popularity for a first fill.
// OFF allows about 10 search calls a minute, so pages are spaced 6.5 s apart.
// Called only with the cron secret in the x-cron-secret header.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { FIELDS, json, offFetch, toRow, type BarcodeRow, type OffProduct } from '../_shared/off.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const SECRET = Deno.env.get('CRON_SECRET') ?? '';
const PAGE_SIZE = 100;
const GAP_MS = 6500;
const MAX_PAGES = 6; // stays inside the Edge Function time limit, with retries
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** OFF answers 401 past page 10 of a search, so a seed walks one category at a time. */
const LAST_PAGE = 10;
const CATS = new Set(['alcoholic-beverages', 'beers', 'wines', 'spirits', 'ciders', 'liqueurs', 'sparkling-wines', 'hard-seltzers']);

const searchPath = (cat: string, sort: string, page: number) =>
  `/api/v2/search?categories_tags=en:${cat}&countries_tags=en:united-states&fields=${FIELDS}&sort_by=${sort}&page_size=${PAGE_SIZE}&page=${page}`;

function same(a: string, b: string) {
  const x = new Uint8Array(new TextEncoder().encode(a));
  const y = new Uint8Array(new TextEncoder().encode(b));
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}

Deno.serve(async (req) => {
  if (!SECRET || !same(req.headers.get('x-cron-secret') ?? '', SECRET)) return json({ error: 'Not allowed' }, 401);
  const url = new URL(req.url);
  const seed = url.searchParams.get('mode') === 'seed';
  const startPage = Math.max(1, Number(url.searchParams.get('page') ?? 1) || 1);
  const cat = CATS.has(url.searchParams.get('cat') ?? '') ? url.searchParams.get('cat')! : 'alcoholic-beverages';
  const pages = Math.min(MAX_PAGES, Math.max(1, Number(url.searchParams.get('pages') ?? MAX_PAGES) || MAX_PAGES));

  const state = await db.from('barcode_sync_state').select('newest_seen,rows_upserted').eq('id', 1).single();
  const since = state.data?.newest_seen ? Date.parse(state.data.newest_seen) : 0;
  let newest = since;
  let upserted = 0;
  let lastPage = startPage - 1;
  let done = false;
  let pageCount = 0;
  let problem: string | null = null;

  for (let page = startPage; page < startPage + pages && !done; page++) {
    if (page > startPage) await sleep(GAP_MS);
    let products: OffProduct[] = [];
    try {
      // OFF sends 503 or 429 when busy: wait and try again, up to 3 times.
      let res = await offFetch(searchPath(cat, seed ? 'unique_scans_n' : 'last_modified_t', page), 20000);
      for (let i = 0; i < 3 && (res.status === 503 || res.status === 429); i++) {
        await sleep(12000 * (i + 1));
        res = await offFetch(searchPath(cat, seed ? 'unique_scans_n' : 'last_modified_t', page), 20000);
      }
      if (!res.ok) {
        problem = `OFF answered ${res.status}`;
        break;
      }
      const body = (await res.json()) as { products?: OffProduct[]; page_count?: number; count?: number };
      products = body.products ?? [];
      pageCount = Math.ceil((body.count ?? 0) / PAGE_SIZE);
    } catch (e) {
      problem = `OFF did not answer: ${e instanceof Error ? e.message : String(e)}`;
      break;
    }
    lastPage = page;
    if (!products.length) {
      done = true;
      break;
    }
    const now = new Date();
    const rows: BarcodeRow[] = [];
    for (const p of products) {
      const t = (p.last_modified_t ?? 0) * 1000;
      if (!seed && since && t <= since) {
        done = true;
        break;
      }
      newest = Math.max(newest, t);
      const row = toRow(p, now);
      if (row) rows.push(row);
    }
    if (rows.length) {
      const { error } = await db.from('barcode_product').upsert(rows, { onConflict: 'barcode' });
      if (error) return json({ error: error.message, page }, 500);
      upserted += rows.length;
    }
    if (page >= pageCount || page >= LAST_PAGE) done = true;
  }

  await db
    .from('barcode_sync_state')
    .update({
      last_run: new Date().toISOString(),
      newest_seen: newest ? new Date(newest).toISOString() : null,
      rows_upserted: (state.data?.rows_upserted ?? 0) + upserted,
      note: `${seed ? 'seed ' + cat : 'daily'} pages ${startPage}-${lastPage} of ${pageCount}${done ? ', done' : ''}${problem ? ', ' + problem : ''}`,
    })
    .eq('id', 1);
  return json({ upserted, lastPage, pageCount, done, problem });
});
