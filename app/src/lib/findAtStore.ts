// "Find at a store": opens a store's own site with one bottle searched (Glen, December 31). Drinkpicks shows no
// price, takes no order and gets nothing from it: the store sells, takes the payment and checks ID.
import { Linking } from 'react-native';
import type { Store } from '@/data/types';
import { track } from './analytics';
import { storeUrl } from './links';

export const FIND_AT_A_STORE = 'Find at a store';

export const FIND_STORES: { id: Extract<Store, 'totalwine' | 'specs' | 'instacart'>; name: string; line: string }[] = [
  { id: 'totalwine', name: 'Total Wine', line: 'Search their site' },
  { id: 'specs', name: "Spec's", line: 'Search their site. Texas only' },
  { id: 'instacart', name: 'Instacart', line: 'Search stores near you' },
];

/** Only the bottle name goes in the link. False when the store could not open. */
export async function findAtStore(store: (typeof FIND_STORES)[number]['id'], name: string, where: 'restock' | 'invite'): Promise<boolean> {
  track('store_link_opened', { store, where });
  try {
    await Linking.openURL(storeUrl(store, [{ name, qty: 1, barItemId: null }]));
    return true;
  } catch {
    return false;
  }
}
