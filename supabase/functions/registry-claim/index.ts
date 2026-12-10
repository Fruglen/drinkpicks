// registry-claim: a guest claims, gives back, suggests or votes on a drink on the invite's registry. No login.
// POST { token, voter_key, edit_token? | personal?, action, ... }
//   claim    { item_id }  one bottle per tap. The database locks the item, so the last bottle goes to one guest.
//   unclaim  { item_id }  gives one of your bottles back
//   suggest  { name }     adds a drink for the host to look at (up to 3 per guest, 30 per invite)
//   vote     { item_id, on }
// A guest must have answered (not Not going) to claim. Drinkpicks never sells alcohol: a claim only says
// "I'll buy this one at the store and bring it". No price, order or money is ever stored.
import { closedReason, currentGuest, db, inviteByToken, json, KEY_RE, openBottles, preflight, pushTo, hostUrl, shortName, underInviteLimit, underLimit, UUID_RE, type InviteRow } from '../_shared/invite.ts';
import { loadRegistry } from '../_shared/registry.ts';

type Body = Record<string, unknown>;
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!(await underLimit(req, 'registry', 40))) return json({ error: 'Too many tries. Wait a minute and try again.' }, 429);
  let b: Body;
  try {
    b = await req.json();
  } catch {
    return json({ error: 'Bad JSON' }, 400);
  }
  const inv = await inviteByToken(b.token);
  if (!inv) return json({ error: 'This invite link is off, expired or wrong. Ask the host for a new one.' }, 404);
  if (!inv.registry_on) return json({ error: 'This invite has no drink registry.' }, 400);
  const closed = closedReason(inv);
  if (closed) return json({ error: closed }, 403);
  if (!(await underInviteLimit(inv.id, 'registry', 1500))) return json({ error: 'This invite is busy. Try again soon.' }, 429);
  const me = await currentGuest(inv.id, b);
  const voter = me?.voter_key ?? (typeof b.voter_key === 'string' && KEY_RE.test(b.voter_key) ? b.voter_key : null);
  if (!voter) return json({ error: 'Missing device key' }, 400);

  let res: Response | null = null;
  switch (b.action) {
    case 'claim':
      res = await claim(inv, me, b);
      break;
    case 'unclaim':
      res = await unclaim(inv, voter, b);
      break;
    case 'suggest':
      res = await suggest(inv, voter, me?.name ?? text(b.name_from, 60), b);
      break;
    case 'vote':
      res = await vote(inv, voter, b);
      break;
    default:
      return json({ error: 'Unknown action' }, 400);
  }
  if (res) return res;
  // Every change answers with the fresh registry, so the page shows the new counts at once.
  return json({ ok: true, registry: await loadRegistry(inv.id, voter, inv.show_guest_list) });
});

const itemId = (b: Body) => (typeof b.item_id === 'string' && UUID_RE.test(b.item_id) ? b.item_id : null);

async function claim(inv: InviteRow, me: Awaited<ReturnType<typeof currentGuest>>, b: Body) {
  if (!me || me.answer === 'invited') return json({ error: 'Answer the invite first, then claim a bottle.', need_answer: true }, 403);
  if (me.answer === 'cant') return json({ error: 'You said Not going. Change your answer to claim a bottle.' }, 403);
  if (me.approval !== 'approved') return json({ error: `${inv.host_name || 'The host'} hasn't approved you yet.` }, 403);
  const id = itemId(b);
  if (!id) return json({ error: 'Bad drink' }, 400);
  const { data, error } = await db.rpc('registry_claim', { p_invite: inv.id, p_item: id, p_voter: me.voter_key, p_name: me.name, p_rsvp: me.id });
  if (error) return json({ error: 'Could not claim it. Try again.' }, 500);
  if (data === -1) return json({ error: 'Someone just claimed the last one.', full: true }, 409);
  if (data === -2) return json({ error: 'That drink is not on this registry.' }, 404);
  if (data === -3) return json({ error: 'You already claimed 6 of these.' }, 409);
  const item = await db.from('registry_items').select('name').eq('id', id).maybeSingle();
  // data is the claims left on that bottle after this one: 0 means it just got covered. Then check the whole list.
  const all = data === 0 ? await openBottles(inv.id) : null;
  const done = all?.listed && all.open.length === 0;
  await pushTo(
    inv.host_push_token,
    inv.title,
    done ? `${shortName(me.name)} claimed ${item.data?.name ?? 'a bottle'}. Every bottle is covered now.` : `${shortName(me.name)} claimed ${item.data?.name ?? 'a bottle'}`,
    { url: hostUrl(inv) },
  );
  return null;
}

async function unclaim(inv: InviteRow, voter: string, b: Body) {
  const id = itemId(b);
  if (!id) return json({ error: 'Bad drink' }, 400);
  const one = await db.from('registry_claims').select('id').eq('invite_id', inv.id).eq('item_id', id).eq('voter_key', voter).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (!one.data) return json({ error: 'You have not claimed this one.' }, 404);
  const { error } = await db.from('registry_claims').delete().eq('id', one.data.id);
  if (error) return json({ error: 'Could not give it back. Try again.' }, 500);
  const [item, who] = await Promise.all([
    db.from('registry_items').select('name').eq('id', id).maybeSingle(),
    db.from('invite_rsvps').select('name').eq('invite_id', inv.id).eq('voter_key', voter).maybeSingle(),
  ]);
  await pushTo(inv.host_push_token, inv.title, `${shortName(who.data?.name ?? 'A guest')} gave back ${item.data?.name ?? 'a bottle'}. It's open again.`, { url: hostUrl(inv) });
  return null;
}

// Same rule as the app (app/src/lib/no-promo.ts): no prices, sales or store deals on a registry (Texas / TABC).
const PROMO = /[$€£]\s?\d|\b\d+(?:[.,]\d{1,2})?\s?(?:usd|dollars?|bucks)\b|\b\d{1,3}\s?%\s?off\b|\b(on sale|for sale|sale price|discounts?|promo(?:tion)?s?|promo code|coupons?|bogo|buy one,? get|free delivery|order (?:now|online|today)|shop (?:now|online)|in stock now|lowest prices?)\b/i;

async function suggest(inv: InviteRow, voter: string, by: string, b: Body) {
  const name = text(b.name, 80);
  if (name.length < 2) return json({ error: 'Type the drink you want.' }, 400);
  if (PROMO.test(name)) return json({ error: "Suggestions can't show prices, sales or store deals." }, 400);
  const [mine, all, same] = await Promise.all([
    db.from('registry_items').select('id', { count: 'exact', head: true }).eq('invite_id', inv.id).eq('suggested_key', voter),
    db.from('registry_items').select('id', { count: 'exact', head: true }).eq('invite_id', inv.id).eq('status', 'suggested'),
    db.from('registry_items').select('id,status').eq('invite_id', inv.id).ilike('name', name.replace(/[%_]/g, '')).maybeSingle(),
  ]);
  if (same.data) {
    // Already there: count it as a vote instead.
    await db.from('registry_votes').upsert({ item_id: same.data.id, invite_id: inv.id, voter_key: voter }, { onConflict: 'item_id,voter_key', ignoreDuplicates: true });
    return null;
  }
  if ((mine.count ?? 0) >= 3) return json({ error: 'You can suggest up to 3 drinks.' }, 409);
  if ((all.count ?? 0) >= 30) return json({ error: 'The host has a lot of suggestions already.' }, 409);
  const ins = await db
    .from('registry_items')
    .insert({ invite_id: inv.id, name, status: 'suggested', qty_needed: 0, suggested_by: by.slice(0, 60) || null, suggested_key: voter, position: 1000 })
    .select('id')
    .single();
  if (ins.error) return json({ error: 'Could not add it. Try again.' }, 500);
  await db.from('registry_votes').insert({ item_id: ins.data.id, invite_id: inv.id, voter_key: voter });
  await pushTo(inv.host_push_token, inv.title, `New drink idea: ${name}`, { url: hostUrl(inv) });
  return null;
}

async function vote(inv: InviteRow, voter: string, b: Body) {
  const id = itemId(b);
  if (!id) return json({ error: 'Bad drink' }, 400);
  const item = await db.from('registry_items').select('id').eq('id', id).eq('invite_id', inv.id).maybeSingle();
  if (!item.data) return json({ error: 'That drink is not on this registry.' }, 404);
  const r = b.on
    ? await db.from('registry_votes').upsert({ item_id: id, invite_id: inv.id, voter_key: voter }, { onConflict: 'item_id,voter_key', ignoreDuplicates: true })
    : await db.from('registry_votes').delete().eq('item_id', id).eq('voter_key', voter);
  return r.error ? json({ error: 'Could not save the vote.' }, 500) : null;
}
