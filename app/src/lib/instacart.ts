// Opens someone's whole restock list on Instacart (Glen, December 31). One bottle at a time is lib/findAtStore.ts. Drinkpicks shows no price, takes no
// order and gets nothing from it: Instacart and the store sell, check ID and deliver.
import { Linking } from 'react-native';
import { track } from './analytics';
import { supabase } from './supabase';

const open = (url: string) =>
  Linking.openURL(url).then(
    () => true,
    () => false,
  );

/** Only Instacart's own https pages. */
export const isInstacartLink = (url: unknown): url is string => typeof url === 'string' && /^https:\/\/([a-z0-9-]+\.)*instacart\.com\//.test(url);

let ready: boolean | null = null;

/** The whole list on one Instacart page needs a key from Instacart. Until the server has one, this is false and the button stays hidden. */
export async function instacartListReady(): Promise<boolean> {
  if (ready != null) return ready;
  const sb = supabase();
  if (!sb) return false;
  try {
    const { data, error } = await sb.functions.invoke<{ ready?: boolean }>('instacart-list', { body: { check: true } });
    if (error) return false;
    ready = data?.ready === true;
    return ready;
  } catch {
    return false;
  }
}

/** Opens the whole list on Instacart. False when it could not. */
export async function openInstacartList(items: { name: string; qty: number }[]): Promise<boolean> {
  const sb = supabase();
  if (!sb || !items.length) return false;
  try {
    const { data } = await sb.functions.invoke<{ url?: string }>('instacart-list', { body: { items: items.slice(0, 50).map((i) => ({ name: i.name.slice(0, 120), qty: i.qty })) } });
    if (!isInstacartLink(data?.url)) return false;
    track('store_link_opened', { store: 'instacart', where: 'restock_list' });
    return open(data.url);
  } catch {
    return false;
  }
}
