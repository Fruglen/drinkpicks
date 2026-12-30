// Store quotes for a party (host side). Liquor stores near the party quote the drink list; the host picks one,
// and guests buy their bottles at that store. Drinkpicks never sells alcohol.
// Server: public.host_party_quotes, public.host_rate_store and the party-quotes edge function.
import { NeedsAccount } from './community';
import { STORE_QUOTES_ON } from './flags';
import { supabase } from './supabase';

export type QuoteLine = { itemId: string; name: string; qty: number; unitCents: number | null; available: boolean; swapName: string | null };

export type QuoteStore = {
  id: string;
  name: string;
  address: string;
  city: string;
  zip: string;
  phone: string | null;
  website: string | null;
  pickupNote: string | null;
  lat: number | null;
  lon: number | null;
  miles: number | null;
  rating: { avg: number; count: number } | null;
};

export type Quote = {
  bidId: string;
  status: 'active' | 'won' | 'lost';
  subtotalCents: number;
  covered: number;
  total: number;
  readyAt: string | null;
  note: string;
  updatedAt: string;
  listChanged: boolean;
  store: QuoteStore;
  lines: QuoteLine[];
};

export type OrderStatus = 'new' | 'accepted' | 'ready' | 'completed';

export type PartyQuotes = {
  on: boolean;
  open: boolean;
  closeAt: string | null;
  pickupBy: string | null;
  defaultPickupBy: string | null;
  hasPlace: boolean;
  storesInRange: number;
  storesTold: number;
  pickedBidId: string | null;
  order: { id: string; status: OrderStatus; readyAt: string | null; note: string | null; rating: number | null } | null;
  quotes: Quote[];
};

/** How long quotes stay open, in hours. Matches the party-quotes function. */
export const QUOTE_HOURS = [2, 4, 12, 24, 48] as const;
export type QuoteHours = (typeof QUOTE_HOURS)[number];

type Sb = NonNullable<ReturnType<typeof supabase>>;

async function client(): Promise<Sb> {
  const sb = supabase();
  if (!sb) throw new NeedsAccount();
  const { data } = await sb.auth.getSession();
  if (!data.session) throw new NeedsAccount();
  return sb;
}

/** True when the server has no store quotes yet (the update is not live). The screen and its entry then stay hidden. */
export class QuotesOff extends Error {}

const num = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v));

function rating(v: unknown): QuoteStore['rating'] {
  if (!v || typeof v !== 'object') return null;
  const r = v as { avg?: unknown; count?: unknown };
  const count = Number(r.count ?? 0);
  return count > 0 ? { avg: Number(r.avg ?? 0), count } : null;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function parse(d: any): PartyQuotes {
  return {
    on: !!d.quotes_on,
    open: !!d.open,
    closeAt: d.quotes_close_at ?? null,
    pickupBy: d.pickup_by ?? null,
    defaultPickupBy: d.default_pickup_by ?? null,
    hasPlace: !!d.has_place,
    storesInRange: Number(d.stores_in_range ?? 0),
    storesTold: Number(d.stores_told ?? 0),
    pickedBidId: d.picked_bid_id ?? null,
    order: d.order
      ? { id: d.order.order_id, status: d.order.status, readyAt: d.order.ready_at ?? null, note: d.order.status_note ?? null, rating: num(d.order.rating) }
      : null,
    quotes: (d.quotes ?? []).map((q: any) => ({
      bidId: q.bid_id,
      status: q.status,
      subtotalCents: Number(q.subtotal_cents ?? 0),
      covered: Number(q.items_covered ?? 0),
      total: Number(q.items_total ?? 0),
      readyAt: q.ready_at ?? null,
      note: q.note ?? '',
      updatedAt: q.updated_at,
      listChanged: !!q.list_changed,
      store: {
        id: q.store.id,
        name: q.store.name,
        address: q.store.address ?? '',
        city: q.store.city ?? '',
        zip: q.store.zip ?? '',
        phone: q.store.phone ?? null,
        website: q.store.website ?? null,
        pickupNote: q.store.pickup_note ?? null,
        lat: num(q.store.lat),
        lon: num(q.store.lon),
        miles: num(q.store.miles),
        rating: rating(q.store.rating),
      },
      lines: (q.lines ?? []).map((l: any) => ({
        itemId: l.item_id,
        name: l.name,
        qty: Number(l.qty ?? 1),
        unitCents: num(l.unit_price_cents),
        available: !!l.available,
        swapName: l.swap_name || null,
      })),
    })),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const missing = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function|does not exist/i.test(e.message ?? ''));

/** Where quotes stand for this invite. Throws QuotesOff when quotes are switched off or the server has none. */
export async function getPartyQuotes(inviteId: string): Promise<PartyQuotes> {
  if (!STORE_QUOTES_ON) throw new QuotesOff();
  const sb = await client();
  const { data, error } = await sb.rpc('host_party_quotes', { p_invite: inviteId });
  if (missing(error)) throw new QuotesOff();
  if (error) throw new Error(error.message);
  return parse(data);
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const sb = await client();
  const { data, error } = await sb.functions.invoke('party-quotes', { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    if (ctx?.status === 404) throw new QuotesOff();
    const j = ctx ? await ctx.json().catch(() => null) : null;
    throw new Error(j?.error || 'That did not go through. Try again in a moment.');
  }
  return data as T;
}

/** Ask stores near the party to quote the drink list. */
export const openQuotes = (inviteId: string, hours: QuoteHours, pickupBy?: string) =>
  call<{ ok: true; pickup_by: string; quotes_close_at: string; stores_told: number }>({ action: 'open', invite_id: inviteId, hours, pickup_by: pickupBy });

/** Stop taking new quotes. Quotes already in stay. */
export const closeQuotes = (inviteId: string) => call<{ ok: true }>({ action: 'close', invite_id: inviteId });

/** Pick a store. Guests then see it on the invite. */
export const pickQuote = (inviteId: string, bidId: string) => call<{ ok: true; order_id: string }>({ action: 'pick', invite_id: inviteId, bid_id: bidId });

/** Undo the pick (the store is told). Quotes can open again after. */
export const cancelPick = (inviteId: string, reason?: string) => call<{ ok: true }>({ action: 'cancel', invite_id: inviteId, reason });

/** Rate the store after pickup, 1 to 5. */
export async function rateStore(orderId: string, stars: number, note = ''): Promise<void> {
  const sb = await client();
  const { error } = await sb.rpc('host_rate_store', { p_order: orderId, p_stars: stars, p_note: note });
  if (error) throw new Error(error.message);
}

/** Calls back when a quote or the order changes. Returns the stop function. */
export function watchQuotes(inviteId: string, onChange: () => void): () => void {
  const sb = supabase();
  if (!sb) return () => {};
  const ch = sb
    .channel(`quotes:${inviteId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'party_bids', filter: `invite_id=eq.${inviteId}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'store_orders', filter: `invite_id=eq.${inviteId}` }, onChange)
    .subscribe();
  return () => {
    sb.removeChannel(ch);
  };
}

export const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** The cheapest quote that covers the most bottles. Null with fewer than two quotes. */
export function bestQuote(qs: Quote[]): string | null {
  const live = qs.filter((q) => q.status === 'active');
  if (live.length < 2) return null;
  const top = Math.max(...live.map((q) => q.covered));
  return live.filter((q) => q.covered === top).sort((a, b) => a.subtotalCents - b.subtotalCents)[0].bidId;
}
