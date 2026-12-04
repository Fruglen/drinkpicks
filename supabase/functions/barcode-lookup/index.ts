// barcode-lookup: the app calls this only when a barcode is not in public.barcode_product.
// 1. Check our table again (the daily sync may have added it).
// 2. Skip codes the API did not know in the last day (barcode_miss).
// 3. Ask the Open Food Facts product API once, save the result, return it.
// Only the barcode number comes in. No personal data is read or stored.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { FIELDS, json, offFetch, toRow, validCode, type OffProduct } from '../_shared/off.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const DAY_MS = 86_400_000;
const pick = 'barcode,name,brand,category,size_ml,image_url';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  let code: unknown;
  try {
    code = (await req.json())?.barcode;
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  if (!validCode(code)) return json({ error: 'Barcode must be 6 to 14 digits' }, 400);

  const have = await db.from('barcode_product').select(pick).eq('barcode', code).maybeSingle();
  if (have.data) return json({ product: have.data, from: 'table' });

  const miss = await db.from('barcode_miss').select('tries,last_try').eq('barcode', code).maybeSingle();
  if (miss.data && Date.now() - Date.parse(miss.data.last_try) < DAY_MS) return json({ product: null, from: 'miss' });

  let product: OffProduct | null = null;
  try {
    const res = await offFetch(`/api/v2/product/${code}.json?fields=${FIELDS}`, 6000);
    if (res.ok) {
      const body = (await res.json()) as { status?: number; product?: OffProduct };
      if (body.status === 1 && body.product) product = { ...body.product, code };
    } else if (res.status !== 404) {
      return json({ product: null, from: 'api-error' }, 502);
    }
  } catch {
    return json({ product: null, from: 'api-error' }, 504);
  }

  const row = product ? toRow(product) : null;
  if (!row) {
    await db.from('barcode_miss').upsert({ barcode: code, tries: (miss.data?.tries ?? 0) + 1, last_try: new Date().toISOString() });
    return json({ product: null, from: 'api' });
  }
  await db.from('barcode_product').upsert(row);
  await db.from('barcode_miss').delete().eq('barcode', code);
  const { barcode, name, brand, category, size_ml, image_url } = row;
  return json({ product: { barcode, name, brand, category, size_ml, image_url }, from: 'api' });
});
