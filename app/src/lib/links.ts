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
export const NO_SALE_LINE = 'Drinkpicks does not sell drinks or alcohol. Buy them at a store near you.';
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
      return `https://specsonline.com/search-results/?q=${q(first)}`;
  }
}

/** Instacart full list is not live yet: say so when the list has more than one item. */
export const needsListNote = (store: Store, items: HandoffItem[]) => store === 'instacart' && items.length > 1;
export const INSTACART_LIST_NOTE = 'Instacart opens a search for your first item. Add the rest from your list.';

/** One bottle on Instacart: a search there, in its app when installed. Prices, checkout and ID are Instacart's. */
export const instacartUrl = (name: string) => storeUrl('instacart', [{ name, qty: 1, barItemId: null }]);

// The Drinkpicks website (Vercel project "drinkpicks", git branch "website"). Every public link starts here,
// so moving to a new domain name is this one line. Invites sent before build 29 point to GitHub Pages (/docs),
// which stays online for them.
export const SITE = 'https://drinkpicks.vercel.app';
export const PRIVACY_URL = `${SITE}/privacy`;
export const TERMS_URL = `${SITE}/terms`;
export const SUPPORT_URL = `${SITE}/support`;
export const CREDITS_URL = `${SITE}/credits`;
export const SUPPORT_EMAIL = 'info@futuremk.com';
/** The party link guests get. It opens a small page with the party name and a button to get the app. */
export const partyLink = (token: string) => `${SITE}/p?t=${encodeURIComponent(token)}`;
/** The app's own link for a shared party. The drink list, votes and stars are only in the app. */
export const partyAppLink = (token: string) => `drinkpicks://p/${encodeURIComponent(token)}`;
export const PARTY_TOKEN_RE = /^[0-9a-f]{24}$/;

/** Reads a party link (the web page's or the app's) and gives back its token. */
export function parsePartyLink(text: string): string | null {
  const m = text.match(/(?:\/p\/?\?(?:[^\s#]*&)?t=|drinkpicks:\/\/p\/)([0-9a-f]{24})(?![0-9a-f])/i);
  return m ? m[1].toLowerCase() : null;
}

// ---------------------------------------------------------------- App Store switch
// On since Drinkpicks went live on the App Store. Off sends "get the app" links to the website instead. The web pages
// have the same switch in docs/app-store.js: flip both together.
export const APP_STORE_LIVE = true;
export const APP_STORE_ID = '6843288485';
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;
export const WEBSITE_URL = SITE;
/** Where "get Drinkpicks" goes: the App Store once live, the website before that. */
export const GET_APP_URL = APP_STORE_LIVE ? APP_STORE_URL : WEBSITE_URL;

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
