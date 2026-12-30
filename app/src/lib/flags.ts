// Launch switches. Purchases stay off until Glen sets up the in-app products in App Store
// Connect himself; until then nothing about Pro or Party Pass is shown (no "coming soon").
export const PURCHASES_ON = false;

/**
 * Store quotes: stores near the host price the party's drink list. The server part is live, but this stays off
 * until the lawyer check is done (ticket U1-7), because the App Store listing says the app has no drink prices.
 * Turning it on also means changing the listing and the review notes in app-store/README.md.
 */
export const STORE_QUOTES_ON = false;
