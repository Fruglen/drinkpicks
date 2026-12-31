// One switch for "get the app" on the web pages that use it (the party page, docs/p/).
// On since Drinkpicks went live on the App Store. Off sends the button to the website instead.
// The app has the same switch: APP_STORE_LIVE in app/src/lib/links.ts. Flip both together.
window.DRINKPICKS_APP = {
  live: true,
  appStoreUrl: 'https://apps.apple.com/app/id6843288485',
  websiteUrl: 'https://drinkpicks.vercel.app',
};
