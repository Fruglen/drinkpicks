// One switch for "get the app" on the web pages that use it (the party page, docs/p/).
// Flip live to true once Apple approves Drinkpicks. Until then the button goes to the website,
// which says Drinkpicks is coming soon. The app has the same switch: APP_STORE_LIVE in
// app/src/lib/links.ts. Flip both together.
window.DRINKPICKS_APP = {
  live: false,
  appStoreUrl: 'https://apps.apple.com/app/id6843288485',
  websiteUrl: 'https://drinkpicks.vercel.app',
};
