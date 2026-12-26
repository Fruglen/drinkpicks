// Plain text people send from the app. Kept here so it is easy to test and to keep the tone right.

/** "Bottles on my wishlist" message: a gift list friends can shop from themselves. */
export function wishlistMessage(names: string[]): string {
  const list = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  if (!list.length) return '';
  return [`Bottles on my Drinkpicks wishlist${list.length > 1 ? ` (${list.length})` : ''}:`, ...list.map((n) => `• ${n}`), '', 'Gift ideas, if you ever need one.'].join('\n');
}

export const THANKS_TONES = ['warm', 'short', 'fun'] as const;
export type ThanksTone = (typeof THANKS_TONES)[number];
export const THANKS_TONE_LABEL: Record<ThanksTone, string> = { warm: 'Warm', short: 'Short', fun: 'Fun' };

/** "Glen Smith" is "Glen". The only part of a name that goes on anything public. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? '';

/** "the Hennessy", "the Hennessy and the tonic", "the Hennessy, the lime and the ice" */
function broughtList(items: string[]): string {
  const list = [...new Set(items.map((s) => s.trim()).filter(Boolean))].map((s) => `the ${s}`);
  if (list.length <= 1) return list[0] ?? '';
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/**
 * A thank-you after the party. To everyone when no guest is given, or to one guest by first name,
 * with a thanks for what they brought. Never about drinking more; it ends with the photos link when there is one.
 */
export function thanksMessage(o: { tone: ThanksTone; title: string; guest?: string; brought?: string[]; link?: string | null; host?: string }): string {
  const who = o.guest ? firstName(o.guest) : '';
  const brought = broughtList(o.brought ?? []);
  const hi = who ? `${who}, thank` : 'Thank';
  let body: string;
  switch (o.tone) {
    case 'short':
      body = `${hi}s for coming to ${o.title}!${brought ? ` And for bringing ${brought}.` : ''}`;
      break;
    case 'fun':
      body = `${who ? `${who}! ` : ''}${o.title} was a good one, and you made it better.${brought ? ` Thanks for bringing ${brought}.` : ''} Same time next year?`;
      break;
    default:
      body = `${hi} you for coming to ${o.title}. It meant a lot to have you there.${brought ? ` Thank you for bringing ${brought}, too.` : ''} Hope you got home safe.`;
  }
  const sign = o.host?.trim() ? `\n– ${firstName(o.host)}` : '';
  const photos = o.link ? `\n\nPhotos from the night: ${o.link}` : '';
  return `${body}${sign}${photos}`;
}
