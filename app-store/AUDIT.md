# App Store Review Guidelines audit: Drinkpicks 1.0

Date: December 4, 2026. iPhone only. No iPad, Apple Watch, Mac or Vision builds.

Legend: FIXED = changed in this pass. OK = already met. GLEN = needs Glen (account, money or a decision).

## 1. Safety

| Guideline | Status | Notes |
| --- | --- | --- |
| 1.1 Objectionable content | OK | No user photos are shared. Shared text is short (titles, drink names). |
| 1.2 User-generated content | FIXED | Report, Hide and Block on every shared list (in app) and Report on the guest web page. Terms ban abuse with zero tolerance. Three reports from different people hide an item at once. Hidden and blocked items can be undone in Settings. |
| 1.2 Act on reports within 24 hours | FIXED | Glen checks reports every day. Settings shows "Review reports" only on his account. It lists open reports with Hide and Dismiss buttons. The server refuses everyone else (`private.app_admin`). GLEN: sign in once so his account can be added as admin. |
| 1.4.3 Alcohol: no encouraging excess | OK | No "drink more" copy. "Please drink responsibly" and the ride-home tip are on Settings, the recap card, the web page and the share screen. A report reason "Pushes unsafe drinking" exists. |
| 1.4.3 / 5 Age gate | FIXED | Birth-date check at first launch (not a one-tap "I'm 21"). Under 21 is locked out for 24 hours. Only the confirmation date is stored. The web page also asks. |
| 1.5 Developer info | FIXED | Support email info@futuremk.com on the support page, privacy policy, terms, the listing and in the app (Settings, Help, Email support). In-app feedback too. |
| 1.6 Data security | OK | Row level security on every table. Anon can only call the four share-page functions and `log_events`. |

## 2. Performance

| Guideline | Status | Notes |
| --- | --- | --- |
| 2.1 Complete app, no placeholders | FIXED | Scan tab was a placeholder: now a real screen. Paywall said "Coming soon": purchases are off and the route sends people to Settings. Removed "coming with accounts", "snap your shelf" and demo-AI labels. |
| 2.1 Demo account | FIXED | Demo account made in Supabase with a public list, plus sample crowd lists by a second sample account so Report, Hide and Block can be tried. GLEN: set its password with `node tools/set-demo-password.mjs` (it reads the demo email from the local notes file) and type it into App Store Connect. |
| 2.3 Accurate metadata | FIXED | Friends tab offered Public/Friends/Private bar sharing that did nothing. Now says the bar stays on the phone and "Share my bar" sends a text list. Welcome screen now lists only features that work. Removed a party "Only guests can see this list" toggle that did nothing. Restock history no longer says "Sent to" a store. Settings no longer says sign-in backs up the bar. |
| 2.1 No dead buttons | FIXED | Barcode scanner close button was invisible and did nothing (style bug in `Press`). Fixed, plus a "Type the name instead" path. |
| 2.3.1 Hidden features | OK | Photo AI is off for launch (`isDemoAI`), with no UI pointing to it. |
| 2.4.1 iPad | OK | Updated December 10: the app now runs on iPad (`supportsTablet: true`), all four orientations, centered column on wide screens. 13-inch iPad screenshots are uploaded. |
| 2.5.1 Public APIs only | OK | Expo SDK 58 modules. |
| 2.5.4 Background modes | FIXED | Updated December 10: builds up to 22 declared the `audio` background mode (added by the expo-audio plugin by default). Turned off in build 23 (`enableBackgroundPlayback: false`). None now. |
| 2.5.14 / 5.1.1 Permissions only when used | FIXED | Turned off the expo-audio and image-picker microphone permissions. The image picker is used only for "Choose a photo" in Snap a bottle; it uses Apple's photo picker, which asks for no library access (a purpose text is still set in case iOS asks). Camera text says what it is for. Denied camera shows a "type the name" path and an Open Settings button. |

## 3. Business

| Guideline | Status | Notes |
| --- | --- | --- |
| 3.1.1 In-app purchase | OK | No purchases in 1.0 (`PURCHASES_ON = false`). If Pro is turned on later it must use StoreKit (RevenueCat). |
| 3.1.4 / 3.2.2 Alcohol sales | OK | No sales or checkout in the app. Find at a store opens a search on Total Wine, Spec's or Instacart outside the app; the store sells, takes payment and checks ID. |
| 3.2.1 Person-to-person payments | OK | Chip-in opens Venmo, Cash App or Zelle. No money moves in the app. Food, ice, mixers, cups and venue only (Texas TABC). |

## 4. Design

| Guideline | Status | Notes |
| --- | --- | --- |
| 4.0 / 4.2 Minimum function | OK | Bar tracking, barcode scan, restock, party planning, share links, recaps. |
| 4.8 Sign in with Apple | FIXED | Added (native button, Supabase id-token flow). Email sign-in also offered. Google button is not shown until a Google client exists. |

## 5. Legal and privacy

| Guideline | Status | Notes |
| --- | --- | --- |
| 5.1.1 Privacy policy link | FIXED | https://drinkpicks.vercel.app/privacy (in app: Settings, Help). |
| 5.1.1(v) Account deletion | OK | Settings, Delete all my data: deletes the server account and linked data. |
| 5.1.2 Data use, App Privacy label | FIXED | Answers in `app-store/README.md`, matched by the privacy manifest. |
| Privacy manifest (required-reason APIs) | FIXED | `ios.privacyManifests` in `app/app.config.ts`. |
| 5.1.1 Analytics consent | OK | No tracking (no IDFA, no ATT prompt needed). Usage stats can be turned off in Settings. |
| 5.2 Third-party content | OK | Open Food Facts credit (ODbL) shown after a scan. |
| 5.3 Gaming, contests | OK | None. |

## Screens checked in the Simulator

See `app-store/TEST-REPORT.md`. iPhone 16e fully checked. iPhone SE (smallest) and iPhone 18 Pro Max (largest) still need a pass once Glen allows the Simulator panel for them.
