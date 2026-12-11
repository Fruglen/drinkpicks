// Store offers: licensed liquor stores offer to fill a party's drink list, then chat with the host or
// a guest, who goes to the store and buys there. Drinkpicks never sells alcohol, never takes payment
// for drinks and never earns per drink. Stores are checked by hand (TABC permit) before they see lists.
import type { PartyKind } from './party-kinds';
import { supabase } from './supabase';
import { NeedsAccount } from './community';

async function sb() {
  const c = supabase();
  if (!c) throw new NeedsAccount();
  const { data } = await c.auth.getSession();
  if (!data.session) throw new NeedsAccount();
  return c;
}

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const c = await sb();
  const { data, error } = await c.rpc(fn, args ?? {});
  if (error) throw error;
  return data as T;
}

export type StoreStatus = 'pending' | 'verified' | 'suspended';
export type MyStore = { id: string; name: string; permit: string; address: string; city: string; phone: string | null; status: StoreStatus };
export type StoreForm = { name: string; permit: string; address: string; city: string; phone: string };

/** TABC permits and licenses look like P123456 or BG-123456. The team still checks each one by hand. */
export const PERMIT_RE = /^[A-Za-z]{1,3}[- ]?[0-9]{4,9}$/;

/** What is missing from the store form, in words, or null when it can be sent. */
export function storeFormProblem(f: StoreForm): string | null {
  if (f.name.trim().length < 2) return 'Add the store name.';
  if (!PERMIT_RE.test(f.permit.trim())) return 'Add the TABC permit number as printed, like P123456.';
  if (f.address.trim().length < 5) return 'Add the store address.';
  if (f.city.trim().length < 2) return 'Add the city.';
  return null;
}

export const registerStore = (f: StoreForm) =>
  call<StoreStatus>('register_store', { store_name: f.name.trim(), permit_number: f.permit.trim(), street_address: f.address.trim(), store_city: f.city.trim(), store_phone: f.phone.trim() || null });

export const myStore = () => call<MyStore | null>('my_store');

export type StoreOfferDraft = { note: string; ready_by: string | null; quote_total: number | null; status: 'open' | 'withdrawn' };
export type StorePartyList = {
  id: string; list_title: string | null; kind: PartyKind; kind_label: string | null; city: string | null; guest_count: number | null;
  /** The day only (Central time). Stores never see the time, the place or the guests. */
  party_day: string | null;
  items: { name: string; category: string; qty: number; unit: string | null; covered: boolean }[];
  bringing: number;
  my_offer: StoreOfferDraft | null;
};
export const storePartyLists = () => call<StorePartyList[]>('store_party_lists');
export const sendOffer = (partyId: string, note: string, readyBy: string | null, total: number | null) =>
  call<void>('send_store_offer', { party: partyId, offer_note: note.trim().slice(0, 500), ready: readyBy, total });
export const withdrawOffer = (partyId: string) => call<void>('withdraw_store_offer', { party: partyId });

export type StoreOffer = {
  id: string; store_id: string; store: string; address: string; city: string; phone: string | null;
  note: string; ready_by: string | null; quote_total: number | null; updated_at: string; chat: string | null;
};
export const partyOffers = (remotePartyId: string) => call<StoreOffer[]>('party_store_offers', { party: remotePartyId });
export const openChat = (offerId: string, myName: string) => call<string>('open_store_chat', { offer: offerId, my_name: myName.trim().slice(0, 60) });

export type ChatMessage = { id: number; mine: boolean; body: string; at: string };
export type Chat = {
  me: 'customer' | 'store'; store: string; store_id: string; store_owner: string; address: string; phone: string | null;
  customer_name: string; customer: string | null; kind: PartyKind; kind_label: string | null; party_day: string | null; messages: ChatMessage[];
};
export const chatMessages = (chatId: string, afterId = 0) => call<Chat>('store_chat_messages', { chat: chatId, after_id: afterId });
export const sendMessage = (chatId: string, body: string) => call<number>('send_store_message', { chat: chatId, message: body.trim().slice(0, 1000) });

export type InboxRow = { id: string; customer_name: string; kind: PartyKind; kind_label: string | null; party_day: string | null; last: string | null; last_at: string };
export const storeInbox = () => call<InboxRow[]>('store_inbox');

export type AdminStore = MyStore & { created_at: string; leads_30d: number; offers_30d: number };
export const adminStores = () => call<AdminStore[]>('admin_stores');
export const setStoreStatus = (id: string, status: StoreStatus) => call<void>('admin_set_store_status', { store: id, new_status: status });

/** Merge new chat messages into what is shown, by id, oldest first. */
export function mergeMessages(have: ChatMessage[], fresh: ChatMessage[]): ChatMessage[] {
  const seen = new Set(have.map((m) => m.id));
  return [...have, ...fresh.filter((m) => !seen.has(m.id))].sort((a, b) => a.id - b.id);
}

/** A short line about a store's offer for the customer. Prices only when the switch allows it. */
export function offerLine(o: Pick<StoreOffer, 'ready_by' | 'quote_total'>, showQuotes: boolean, fmtDay: (iso: string) => string): string {
  return [o.ready_by ? `Ready ${fmtDay(o.ready_by)}` : null, showQuotes && o.quote_total != null ? `$${o.quote_total.toFixed(2)} for the list` : null].filter(Boolean).join(' · ');
}

/** Days a store can say the list will be ready: today through the party day (at most 14 days). */
export function readyDays(partyDay: string | null, today = new Date()): string[] {
  const out: string[] = [];
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  for (let i = 0; i < 14; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (partyDay && iso > partyDay.slice(0, 10)) break;
    out.push(iso);
  }
  return out;
}
