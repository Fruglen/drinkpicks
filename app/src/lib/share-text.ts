// Plain text people send from the app. Kept here so it is easy to test and to keep the tone right.

/** "Bottles on my wishlist" message: a gift list friends can shop from themselves. */
export function wishlistMessage(names: string[]): string {
  const list = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
  if (!list.length) return '';
  return [`Bottles on my Drinkpicks wishlist${list.length > 1 ? ` (${list.length})` : ''}:`, ...list.map((n) => `• ${n}`), '', 'Gift ideas, if you ever need one.'].join('\n');
}
