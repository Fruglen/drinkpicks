// Hunt list (future feature 40): bottles that are hard to find. Many are "allocated": stores get a
// few a year and sell them by lottery, raffle or on a drop day. Drinkpicks only keeps the list and
// the person's own notes. It never sells, prices or reserves a bottle (Texas rules).
import type { WishlistItem } from '@/data/types';

/** Well-known allocated bottles, matched by words in the name (lowercase). */
const ALLOCATED: string[][] = [
  ['pappy'], ['van winkle'], ["blanton"], ['weller'], ['e.h. taylor'], ['eh taylor'], ['stagg'], ['eagle rare 17'], ['eagle rare'],
  ['thomas h. handy'], ['sazerac 18'], ['elijah craig 18'], ['old forester birthday'], ['four roses limited'], ['booker', 'reserve'],
  ['king of kentucky'], ['michter', '10'], ['michter', 'toasted'], ['parker', 'heritage'], ['buffalo trace antique'],
  ['don julio 1942'], ['clase azul ultra'], ['fortaleza'], ['yamazaki'], ['hibiki'], ['hakushu'], ['macallan 18'], ['macallan 25'],
  ['louis xiii'], ['dom pérignon p2'], ['krug'], ['screwball', 'jalapeño'],
];

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’]/g, '');

/** True for bottles that are usually sold by lottery, raffle or allocation. */
export function isAllocated(name: string): boolean {
  const n = norm(name);
  return ALLOCATED.some((words) => words.every((w) => n.includes(norm(w))));
}

/** The plain tip under a hunted bottle. */
export function huntTip(name: string): string {
  return isAllocated(name)
    ? 'Often sold by lottery or on drop days. Ask your store when their next one is.'
    : 'Hard to find near you? Ask your store if they can order it.';
}

/** Hunted bottles first (oldest hunt first, it has waited longest), then the rest of the wishlist. */
export function splitHunt(list: WishlistItem[]): { hunting: WishlistItem[]; wishes: WishlistItem[] } {
  return {
    hunting: list.filter((w) => w.hunting).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    wishes: list.filter((w) => !w.hunting),
  };
}
