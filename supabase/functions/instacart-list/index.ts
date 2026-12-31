// instacart-list: turns a restock list into one Instacart shopping list page.
// Needs the INSTACART_API_KEY secret, which Instacart gives after it approves the app. Without it this answers
// { ready: false } and the app hides the button. Only drink names and counts are sent to Instacart: no name,
// account, address or price. Instacart shows the stores and prices, sells, checks ID and delivers.
import { db, json, preflight, sha256 } from '../_shared/invite.ts';

const KEY = Deno.env.get('INSTACART_API_KEY') ?? '';
const BASE = Deno.env.get('INSTACART_BASE_URL') ?? 'https://connect.instacart.com';

type Item = { name: string; qty: number };

const under = async (bucket: string, limit: number, seconds: number) => {
  const { data, error } = await db.rpc('invite_rate_ok', { p_bucket: bucket, p_limit: limit, p_window_seconds: seconds });
  return !error && data === true;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  let body: { check?: unknown; items?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  if (body?.check === true) return json({ ready: !!KEY });
  if (!KEY) return json({ error: 'not_set_up' }, 503);

  const items: Item[] = (Array.isArray(body?.items) ? body.items : [])
    .slice(0, 50)
    .map((i: Record<string, unknown>) => ({
      name: typeof i?.name === 'string' ? i.name.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 120) : '',
      qty: typeof i?.qty === 'number' && Number.isFinite(i.qty) ? Math.max(1, Math.min(24, Math.round(i.qty))) : 1,
    }))
    .filter((i: Item) => i.name);
  if (!items.length) return json({ error: 'Nothing on the list.' }, 400);

  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'none';
  if (!(await under(`instacart:${await sha256(ip)}`, 20, 3600))) return json({ error: 'Too many tries. Try again later.' }, 429);

  try {
    const res = await fetch(`${BASE}/idp/v1/products/products_link`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        title: 'My Drinkpicks restock list',
        link_type: 'shopping_list',
        expires_in: 7,
        line_items: items.map((i) => ({ name: i.name, display_text: i.name, line_item_measurements: [{ quantity: i.qty, unit: 'each' }] })),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return json({ error: 'Instacart did not answer. Try again.' }, 502);
    const url = ((await res.json()) as { products_link_url?: string }).products_link_url ?? '';
    if (!/^https:\/\/([a-z0-9-]+\.)*instacart\.com\//.test(url)) return json({ error: 'Instacart did not answer. Try again.' }, 502);
    return json({ url });
  } catch {
    return json({ error: 'Instacart did not answer. Try again.' }, 504);
  }
});
