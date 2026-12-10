// Shared party links and public crowd lists never carry prices, sales or store deals (Texas / TABC).
// A store owner could try to post a promo as a list; this check stops it before anything is uploaded.

export const PROMO_NOTE = "Lists can't show prices, sales or store deals. Drinkpicks does not sell drinks or alcohol.";

const MONEY = /[$€£]\s?\d|\b\d+(?:[.,]\d{1,2})?\s?(?:\$|€|£|usd|dollars?|bucks)\b/i;
const PERCENT_OFF = /\b\d{1,3}\s?%\s?off\b/i;
const PROMO_WORDS =
  /\b(on sale|for sale|sale price|discounts?|promo(?:tion)?s?|promo code|coupons?|bogo|buy one,? get|free delivery|order (?:now|online|today)|shop (?:now|online)|in stock now|lowest prices?)\b/i;

/** True when the text shows a price, a percent-off or store promo wording. */
export function hasPromo(text: string | null | undefined): boolean {
  if (!text) return false;
  return MONEY.test(text) || PERCENT_OFF.test(text) || PROMO_WORDS.test(text);
}

/** The note to show when any of the texts is a promo, or null when all are fine. */
export function promoProblem(texts: (string | null | undefined)[]): string | null {
  return texts.some(hasPromo) ? PROMO_NOTE : null;
}

export class PromoError extends Error {
  constructor() {
    super(PROMO_NOTE);
    this.name = 'PromoError';
  }
}
