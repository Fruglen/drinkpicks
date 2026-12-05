// store-click: counts a tap on a store button on the drink registry and answers with the store's page.
// POST { token, store: 'totalwine' | 'specs', item_id?, voter_key? }  -> { url }
// Drinkpicks never sells alcohol. The store sells it; the guest orders and pays the store directly,
// then picks up or gets delivery. Only the tap is kept (no order, price or money), so the host can
// see which store guests used. Later a store partner code can go on these links.
import { db, inviteByToken, json, KEY_RE, preflight, underLimit, UUID_RE } from '../_shared/invite.ts';
import { STORE_LINKS, type StoreId } from '../_shared/registry.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await underLimit(req, 'store', 60))) return json({ error: 'Too many tries. Wait a minute and try again.' }, 429);
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  const store = (['totalwine', 'specs'] as StoreId[]).find((s) => s === b.store);
  if (!store) return json({ error: 'Unknown store' }, 400);
  const inv = await inviteByToken(b.token);
  if (!inv) return json({ error: 'This invite link is off, expired or wrong.' }, 404);
  let name = '';
  let itemId: string | null = null;
  if (typeof b.item_id === 'string' && UUID_RE.test(b.item_id)) {
    const it = await db.from('registry_items').select('id,name').eq('id', b.item_id).eq('invite_id', inv.id).maybeSingle();
    if (it.data) {
      itemId = it.data.id;
      name = it.data.name;
    }
  }
  const voter = typeof b.voter_key === 'string' && KEY_RE.test(b.voter_key) ? b.voter_key : null;
  await db.from('store_clicks').insert({ invite_id: inv.id, item_id: itemId, store, voter_key: voter });
  return json({ url: STORE_LINKS[store](name) });
});
