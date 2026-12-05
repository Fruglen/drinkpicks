// barcode-learn: a person scanned a barcode we did not know, then picked or typed the bottle.
// POST { barcode, name, category?, size_ml? }. Only these four values come in: no account, no device id.
// Saved to public.barcode_tip so the next scan of that barcode finds the bottle. Rate-limited by IP.
import { db, json, preflight, underLimit } from '../_shared/invite.ts';

const KINDS = ['Cognac', 'Whiskey', 'Tequila', 'Mezcal', 'Vodka', 'Gin', 'Rum', 'Liqueur', 'Vermouth', 'Champagne', 'Sparkling', 'Wine', 'Beer', 'Seltzer', 'Cider', 'Non-alcoholic', 'Other'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await underLimit(req, 'barcode-learn', 20))) return json({ error: 'Too many tries. Wait a minute.' }, 429);

  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  const barcode = typeof b.barcode === 'string' && /^[0-9]{8,14}$/.test(b.barcode) ? b.barcode : null;
  const name = typeof b.name === 'string' ? b.name.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
  const category = KINDS.find((k) => k === b.category) ?? 'Other';
  const size = typeof b.size_ml === 'number' && Number.isInteger(b.size_ml) && b.size_ml > 0 && b.size_ml < 20000 ? b.size_ml : null;
  if (!barcode || name.length < 2 || !/[a-z]/i.test(name)) return json({ error: 'Bad request' }, 400);

  const { error } = await db.rpc('barcode_tip_add', { p_barcode: barcode, p_name: name, p_category: category, p_size_ml: size });
  if (error) return json({ error: 'Could not save' }, 500);
  return json({ ok: true });
});
