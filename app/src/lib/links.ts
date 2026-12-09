// Store hand-offs. Drinkpicks never sells, prices or checks out alcohol:
// each link opens the store's own site or app, and the store sells and delivers.
// Web links: iOS opens the store's app instead when it is installed (universal links).
import type { Store } from '@/data/types';

export type HandoffItem = { name: string; qty: number; barItemId: string | null };

export const STORES: { id: Store; name: string; line: string }[] = [
  { id: 'instacart', name: 'Instacart', line: 'Your list at a store near you' },
  { id: 'ubereats', name: 'Uber Eats', line: 'Search a store that delivers' },
  { id: 'doordash', name: 'DoorDash', line: 'Search a store that delivers' },
  { id: 'totalwine', name: 'Total Wine', line: 'Find it on their site' },
  { id: 'specs', name: "Spec's", line: 'Find it on their site' },
];

export const STORE_NAME: Record<Store, string> = Object.fromEntries(STORES.map((s) => [s.id, s.name])) as Record<Store, string>;

// Said wherever the app sends someone to a store. Drinkpicks takes no money for drinks:
// people order and pay the store, then pick up there or get delivery.
export const NO_SALE_LINE = 'Drinkpicks never sells alcohol. You order and pay the store, then pick up or get delivery.';
export const ID_LINE = 'The store checks ID. Someone 21+ shows it at pickup or at the door.';

const q = (s: string) => encodeURIComponent(s.trim());

/**
 * Link for a store hand-off. Search links use the first item (stores take one search term).
 * Instacart gets a full shopping-list link from the instacart-list Edge Function once Glen
 * has a key (M3); until then it is a search for the first item.
 * totalWineAffiliateId: empty until Glen joins the program. The parameter name gets
 * confirmed then, so it is not added to the link yet.
 */
export function storeUrl(store: Store, items: HandoffItem[], _opts: { totalWineAffiliateId?: string } = {}): string {
  const first = items[0]?.name ?? '';
  switch (store) {
    case 'instacart':
      return `https://www.instacart.com/store/s?k=${q(first)}`;
    case 'ubereats':
      return `https://www.ubereats.com/search?q=${q(first)}`;
    case 'doordash':
      return `https://www.doordash.com/search/store/${q(first)}/`;
    case 'totalwine':
      return `https://www.totalwine.com/search/all?text=${q(first)}`;
    case 'specs':
      return `https://specsonline.com/search/?q=${q(first)}`;
  }
}

/** Instacart full list is not live yet: say so when the list has more than one item. */
export const needsListNote = (store: Store, items: HandoffItem[]) => store === 'instacart' && items.length > 1;
export const INSTACART_LIST_NOTE = 'Instacart opens a search for your first item. Add the rest from your list.';

// Public pages (GitHub Pages from /docs in the drinkpicks repo). Also used in App Store Connect.
export const SITE = 'https://fruglen.github.io/drinkpicks';
export const PRIVACY_URL = `${SITE}/privacy/`;
export const TERMS_URL = `${SITE}/terms/`;
export const SUPPORT_URL = `${SITE}/support/`;
export const CREDITS_URL = `${SITE}/credits/`;
export const SUPPORT_EMAIL = 'info@futuremk.com';
export const partyLink = (token: string) => `${SITE}/p/?t=${encodeURIComponent(token)}`;

// "Get home safe": opens Uber or Lyft (their app when installed, else their site) with pickup at
// where you are. Drinkpicks takes nothing from the ride; it is only a shortcut.
export type Ride = 'uber' | 'lyft';
export const RIDE_NAME: Record<Ride, string> = { uber: 'Uber', lyft: 'Lyft' };
export function rideUrl(ride: Ride): string {
  return ride === 'uber' ? 'https://m.uber.com/ul/?action=setPickup&pickup=my_location' : 'https://lyft.com/ride?id=lyft';
}

/** Show the ride buttons from an hour before the party until the next morning. */
export function rideTime(startsAt: string, now = Date.now()): boolean {
  const start = Date.parse(startsAt);
  return Number.isFinite(start) && now >= start - 3_600_000 && now <= start + 14 * 3_600_000;
}
