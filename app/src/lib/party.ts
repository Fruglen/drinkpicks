import type { Party, PartyGuest, PartyItem, PayApp } from '@/data/types';
import { dayDate, money, time } from './format';

// Party rules (Texas / TABC): drinks are covered from the host's bar, claimed (a guest brings
// it) or gifted through a store. Nobody pays for alcohol in Drinkpicks. Chip-in money is only
// for food, ice, mixers, cups and venue, and goes person to person on Venmo or Cash App.

export const CHIP_IN_NOTE = 'Chip in is for food and supplies. Drinks are claimed or gifted, not paid for here.';
export const GIFT_NOTE = 'You pay the store, not Drinkpicks. The store delivers to the host, who shows ID at the door.';

/** A party counts as past once it is 12 hours old. */
const PAST_AFTER_MS = 12 * 3_600_000;
export const isPast = (p: Pick<Party, 'dateTime'>, now: number) => Date.parse(p.dateTime) + PAST_AFTER_MS < now;

export const isCovered = (it: Pick<PartyItem, 'source'>) => it.source !== 'needed';

export function coverage(items: Pick<PartyItem, 'source'>[]): { covered: number; total: number; value: number } {
  const total = items.length;
  const covered = items.filter(isCovered).length;
  return { covered, total, value: total ? covered / total : 0 };
}

export const coverageLine = (items: Pick<PartyItem, 'source'>[]) => {
  const { covered, total } = coverage(items);
  return total ? `${covered} of ${total} drinks covered` : 'No drinks on the list yet';
};

/** "Ginger beer × 24 cans", "Moët Impérial × 2". One bottle is just the name. */
export function itemTitle(it: Pick<PartyItem, 'name' | 'qty' | 'unit'>): string {
  if (it.qty <= 1 && (!it.unit || it.unit === 'bottle')) return it.name;
  return `${it.name} × ${it.qty}${it.unit ? ' ' + it.unit : ''}`;
}

/** "From your bar", "Ada is bringing it", "You're gifting it", "Needs someone" */
export function itemNote(it: Pick<PartyItem, 'source' | 'claimedBy'>, me: string, hostName?: string | null): string {
  const who = it.claimedBy;
  const isMe = !!who && who === me;
  switch (it.source) {
    case 'from_bar':
      return hostName ? `From ${hostName}'s bar` : 'From your bar';
    case 'claimed':
      return isMe ? "You're bringing it" : `${who ?? 'A guest'} is bringing it`;
    case 'gifted':
      return isMe ? "You're gifting it" : `${who ?? 'A guest'} is gifting it`;
    default:
      return 'Needs someone';
  }
}

export function rsvpCounts(guests: Pick<PartyGuest, 'rsvp'>[]) {
  const going = guests.filter((g) => g.rsvp === 'yes').length;
  const maybe = guests.filter((g) => g.rsvp === 'maybe').length;
  const waiting = guests.filter((g) => g.rsvp === 'invited').length;
  return { going, maybe, waiting };
}

const cleanHandle = (h: string) => h.trim().replace(/^[@$]/, '');

/**
 * Public pay links. They open the Venmo or Cash App app (or website). Drinkpicks never
 * holds the money and never sees the payment.
 */
export function payUrl(app: PayApp, handle: string, amount: number, note: string): string {
  const h = encodeURIComponent(cleanHandle(handle));
  const amt = (Math.round(amount * 100) / 100).toFixed(2);
  if (app === 'venmo') return `https://venmo.com/${h}?txn=pay&amount=${amt}&note=${encodeURIComponent(note)}`;
  if (app === 'cashapp') return `https://cash.app/$${h}/${amt}`;
  // Zelle has no public pay link. Guests pay from their own bank app to the host's email or phone.
  return 'https://www.zellepay.com/how-it-works';
}

export const PAY_APP_NAME: Record<PayApp, string> = { venmo: 'Venmo', cashapp: 'Cash App', zelle: 'Zelle' };
export const PAY_HANDLE_PREFIX: Record<PayApp, string> = { venmo: '@', cashapp: '$', zelle: '' };

/** Even share of one extra between the people going (host included). */
export const shareOf = (amount: number, people: number) => Math.ceil((amount / Math.max(1, people)) * 100) / 100;

/** Text for the iOS share sheet ("Send the list to friends"). No prices, no money for drinks. */
export function inviteText(p: Pick<Party, 'title' | 'dateTime' | 'place'>, items: Pick<PartyItem, 'name' | 'qty' | 'unit' | 'source' | 'claimedBy'>[], me: string): string {
  const open = items.filter((i) => !isCovered(i));
  const lines = [
    `You're invited: ${p.title}`,
    `${dayDate(p.dateTime)} · ${time(p.dateTime)}${p.place ? ' · ' + p.place : ''}`,
  ];
  if (items.length) {
    lines.push('', 'Drink list:');
    for (const it of items) lines.push(`• ${itemTitle(it)}: ${itemNote(it, me)}`);
  }
  if (open.length) lines.push('', `${open.length === 1 ? '1 drink needs' : `${open.length} drinks need`} someone. Claim one in Drinkpicks.`);
  lines.push('', 'Must be 21+. Please drink responsibly and plan a ride home.');
  return lines.join('\n');
}

/** Totals for the extras card: "$85 of extras · 1 of 2 paid". */
export function extrasLine(extras: { amount: number; paidBy: { confirmed: boolean }[] }[]): string {
  if (!extras.length) return 'No extras yet';
  const total = extras.reduce((s, e) => s + e.amount, 0);
  return `${money(total)} of food and supplies`;
}

const ALCOHOL_WORDS = /\b(alcohol|booze|liquor|spirits?|vodka|tequila|mezcal|whisk(e)?y|bourbon|scotch|rum|gin|cognac|brandy|wine|beer|champagne|prosecco|seltzers?|hard seltzer|sake|bottles?|shots?|cocktails?|drinks?)\b/i;
/** Chip-in is only for food and supplies. Block extras that name alcohol. */
export const looksLikeAlcohol = (label: string) => ALCOHOL_WORDS.test(label.replace(/\b(ginger|root) beer\b/gi, 'soda'));
export const EXTRA_IDEAS = ['Food', 'Ice', 'Mixers', 'Cups and plates', 'Venue'] as const;
