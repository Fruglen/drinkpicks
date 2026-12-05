# Drinkpicks: App Store listing and review answers

Copy these into App Store Connect. Glen does the typing there (I never change App Store Connect).

Public pages (live once GitHub Pages is on):

- Support URL: https://fruglen.github.io/drinkpicks/support/
- Support email (required, shown on the support page, privacy policy, terms and in the app under Settings, Help): info@futuremk.com
- Privacy Policy URL: https://fruglen.github.io/drinkpicks/privacy/
- Terms of Use (put in the description and in the EULA box, or use Apple's standard EULA): https://fruglen.github.io/drinkpicks/terms/
- Marketing URL (optional): https://fruglen.github.io/drinkpicks/

## App information

| Field | Value |
| --- | --- |
| Name | Drinkpicks |
| Subtitle (30 max) | Home bar & party drink planner |
| Bundle ID | com.futuremk.drinkpicks |
| Primary category | Food & Drink |
| Secondary category | Lifestyle |
| Devices | iPhone only (iPad off: `supportsTablet: false`) |
| Price | Free. No in-app purchases in 1.0 (`PURCHASES_ON = false`). |
| Content rights | Uses Open Food Facts data (Open Database License). Credit is shown in the app after a scan. |

## Promotional text (170 max)

Scan your bottles, see what is running low, and plan party drinks with friends. Guests vote from a link, no app needed. For adults 21+. Please drink responsibly.

## Description

Drinkpicks keeps track of your home bar and helps you plan the drinks for a party.

YOUR BAR
- Snap a photo of a bottle to add it. Your phone reads the label and finds the bottle. Or scan the barcode, or type the name.
- Mark how full each bottle is. See what is running low.
- Restock list with links to local stores.

PARTIES
- Pick the party type and the crowd. Get a drink list sized for your guest count.
- Friends claim what they will bring, so nothing doubles up.
- Share a link: guests see the list and vote in any browser. No app needed.
- After the party, rate the drinks and share a "what we drank" card.
- Chip-in links for food, ice, mixers and cups (Venmo, Cash App, Zelle). No money moves in the app.

COMMUNITY
- Copy drink lists other hosts shared, like "Game night for 12".
- See what parties in your city picked this week.
- Report, hide and block tools on everything people share.

HOW ORDERING WORKS
- Drinkpicks never sells, prices or delivers alcohol, and takes no money for drinks.
- Store buttons open the store's own app or website (Total Wine, Spec's, Instacart, Uber Eats, DoorDash).
- You order and pay the store directly, then pick up at the store or get delivery where it offers it. The store checks ID.

PRIVACY
- Your bar stays on your phone.
- No ads. No tracking. Usage stats can be turned off.
- Export or delete your data at any time.

For adults 21 and older. Please drink responsibly and plan your ride home.

Support: info@futuremk.com

Terms of Use: https://fruglen.github.io/drinkpicks/terms/

## Keywords (100 max, comma, no spaces)

home bar,bar inventory,cocktail,party planner,drinks,barcode,liquor,wine,beer,bottle,restock,bbq

## Age rating answers (new 2025 questionnaire)

| Question | Answer |
| --- | --- |
| Alcohol, Tobacco or Drug Use or References | Frequent |
| Medical or Treatment info | No |
| Violence, sexual content, nudity, profanity, horror | None |
| Gambling, contests, loot boxes | No |
| User-generated content | Yes (party and list names, drink names). Report, hide, block and 24-hour review are in the app. |
| Messaging and chat | No |
| Advertising | No |
| Unrestricted web access | No (only fixed links to our pages and stores) |
| Age assurance in app | Yes: 21+ birth date check at first launch; under-21 is locked out for 24 hours |

Expected result: **18+**.

## App Privacy answers ("nutrition label")

Tracking: **No**. No data is used to track people across other companies' apps or websites.

| Data type | Collected | Linked to the user | Used for tracking | Purpose |
| --- | --- | --- | --- | --- |
| Contact Info: Email Address | Yes (only if signed in) | Yes | No | App Functionality |
| User Content: Other User Content (shared party and list names, drink lists, reports, and the bar backup of signed-in users) | Yes (only when shared, or when signed in with backup on) | Yes | No | App Functionality |
| User Content: Customer Support (feedback note, optional reply email) | Yes | No | No | App Functionality |
| Usage Data: Product Interaction | Yes (user can turn off) | No | No | Analytics |
| Diagnostics: Crash Data | Yes (user can turn off) | No | No | App Functionality |

Not collected: location (city is typed by the user and only stored with a shared list), contacts, photos (the phone reads the label or barcode itself; a label photo is kept only on the phone as that bottle's picture and is never uploaded), health, financial info, purchases, identifiers like IDFA, browsing history, search history.

This matches `ios.privacyManifests` in `app/app.config.ts`.

## Review notes (paste into "Notes" in App Review Information)

> Drinkpicks is for adults 21+. On first launch, enter a birth date 21+ years ago (e.g. 01/01/1990).
>
> NO ALCOHOL SALES. Drinkpicks does not sell, price, deliver or take payment for alcohol, and has no cart or checkout. It is a planner: it tracks the bottles a person already owns and plans party drink lists. Store buttons (Total Wine, Spec's, Instacart, Uber Eats, DoorDash) leave the app and open the store's own website or app. The person orders and pays that licensed store directly, then picks up in the store or gets delivery where the store offers it. The store checks ID (21+). Drinkpicks never sees the order or the money.
>
> Guests on a party invite can claim a bottle from the host's drink list. Claiming only says "I'll bring this". The guest buys it themself at the store, the same way.
>
> Chip-in buttons open the host's own Venmo, Cash App or Zelle and are only for food, ice, mixers, cups and venue costs, never drinks. No money moves through Drinkpicks.
>
> Version 1.0 has no in-app purchases. The only thing anyone will ever pay Drinkpicks for is an optional Pro subscription for app features, through Apple In-App Purchase, in a later version.
>
> Most features work without an account. For sample data, open Settings and tap "Load sample bar" (bottles, friends and parties).
>
> To test sharing, crowd lists and trending, sign in with the demo account below (Settings, Sign in or make an account, email and password). Then:
> - Crowd lists: Parties tab, Crowd lists. Sample lists are in Houston. Tap "Copy list" to start a party from one. Tap "•••" on a list by "Drinkpicks samples" to Report, Hide or Block.
> - Share a link: open any party, tap Share a link. The link opens in Safari with no app needed.
> - Trending: Parties tab, Trending near you, city Houston. It fills as parties plan and vote, so it may be empty.
>
> User content safety (Guideline 1.2): every shared list has a "•••" menu with Report, Hide and Block. Three reports from different people hide an item at once. The developer reviews every report within 24 hours in an in-app review screen that only the developer's account can open. Terms ban abusive content. Hidden and blocked items can be undone in Settings.
>
> Account deletion: Settings, Delete my account (deletes the server account too).
>
> Support: info@futuremk.com
>
> Demo account: email and password are in App Store Connect, App Review Information, Sign-in required.

The demo email is in `app-store/REVIEW-NOTES.local.md` (git-ignored). Glen sets the password himself with `node tools/set-demo-password.mjs` (it reads the demo email from the local notes file) and types it only into App Store Connect.

Sign-in required for review: **Yes** in App Store Connect (so the demo account fields appear), because sharing and crowd lists need it. Core features work without one.

## Screenshots

iPhone 6.9" (1320 x 2868) is required. Apple scales it for smaller phones.
Suggested set, in order:

1. Bar tab with bottles and fill levels
2. Snap a bottle (label photo)
3. Restock list
4. New party: type and crowd
5. Party drink list with claims and votes
6. Party link page in Safari (guest view)
7. Recap card
8. Crowd lists

Screenshots made in the Simulator are in `app-store/screenshots/` (see the test report).
Six are uploaded (1 to 5 above, then the recap card). To upload again: `cd app && node tools/asc-screenshots.mjs <versionId> --replace`.

## Export compliance

`ITSAppUsesNonExemptEncryption = false` (HTTPS only). Answer "No" to the encryption question.
