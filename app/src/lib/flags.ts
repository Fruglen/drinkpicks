// Launch switches. Purchases stay off until Glen sets up the in-app products in App Store
// Connect himself; until then nothing about Pro or Party Pass is shown (no "coming soon").
export const PURCHASES_ON = false;

// Store offers (Glen, December 10): licensed liquor stores offer to fill a party's drink list and
// chat with the host or guests, who then buy at the store. Drinkpicks never sells alcohol.
// STORE_OFFERS_ON shows the store screens and offers. Turn it on only after the store_offers
// server change is deployed and a Texas alcohol lawyer has okayed stores paying a flat fee per lead.
export const STORE_OFFERS_ON = false;
// A store's total price for a list. Hidden until a lawyer okays showing store prices in the app.
export const SHOW_STORE_QUOTES = false;
