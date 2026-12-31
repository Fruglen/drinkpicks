// The drink registry as guests see it. Drinkpicks never sells alcohol: a claim only says
// "I'll buy this one and bring it". The guest pays the store, never Drinkpicks.
import { db } from './invite.ts';

export type RegistryItemOut = {
  id: string;
  name: string;
  category: string | null;
  image_url: string | null;
  need: number;
  host_has: number;
  claimed: number;
  open: number;
  mine: number;
  votes: number;
  voted: boolean;
  claimers: string[];
};

export type RegistryOut = {
  items: RegistryItemOut[];
  suggestions: { id: string; name: string; by: string; votes: number; voted: boolean }[];
  total: number;
  covered: number;
};

/** How many bottles still need someone: needed, minus what the host has, minus claims. Never below 0. */
export const openQty = (need: number, hostHas: number, claimed: number) => Math.max(0, need - hostHas - claimed);

export async function loadRegistry(inviteId: string, voter: string | null, showNames: boolean): Promise<RegistryOut> {
  const [items, claims, votes] = await Promise.all([
    db.from('registry_items').select('id,name,category,image_url,qty_needed,qty_host_has,status,suggested_by').eq('invite_id', inviteId).order('position').order('created_at'),
    db.from('registry_claims').select('item_id,voter_key,name').eq('invite_id', inviteId),
    db.from('registry_votes').select('item_id,voter_key').eq('invite_id', inviteId),
  ]);
  const cl = claims.data ?? [];
  const vt = votes.data ?? [];
  const rows = items.data ?? [];
  const listed = rows.filter((r) => r.status === 'listed').map((r) => {
    const mineRows = cl.filter((c) => c.item_id === r.id);
    const claimed = mineRows.length;
    return {
      id: r.id,
      name: r.name,
      category: r.category,
      image_url: r.image_url,
      need: r.qty_needed,
      host_has: r.qty_host_has,
      claimed,
      open: openQty(r.qty_needed, r.qty_host_has, claimed),
      mine: voter ? mineRows.filter((c) => c.voter_key === voter).length : 0,
      votes: vt.filter((v) => v.item_id === r.id).length,
      voted: !!voter && vt.some((v) => v.item_id === r.id && v.voter_key === voter),
      claimers: showNames ? [...new Set(mineRows.map((c) => c.name.split(/\s+/)[0]))].slice(0, 6) : [],
    };
  });
  const suggestions = rows
    .filter((r) => r.status === 'suggested')
    .map((r) => ({
      id: r.id,
      name: r.name,
      by: (r.suggested_by ?? '').split(/\s+/)[0],
      votes: vt.filter((v) => v.item_id === r.id).length,
      voted: !!voter && vt.some((v) => v.item_id === r.id && v.voter_key === voter),
    }))
    .sort((a, b) => b.votes - a.votes);
  const total = listed.reduce((n, i) => n + i.need, 0);
  const covered = listed.reduce((n, i) => n + Math.min(i.need, i.host_has + i.claimed), 0);
  return { items: listed, suggestions, total, covered };
}

/** Store search links. Same stores and links as the app's restock hand-off (src/lib/links.ts). */
export const STORE_LINKS = {
  totalwine: (q: string) => `https://www.totalwine.com/search/all?text=${encodeURIComponent(q.trim())}`,
  specs: (q: string) => `https://specsonline.com/search-results/?q=${encodeURIComponent(q.trim())}`,
} as const;
export type StoreId = keyof typeof STORE_LINKS;
