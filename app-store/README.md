# Drinkpicks: App Store listing and review answers

Copy these into App Store Connect. Glen does the typing there (I never change App Store Connect).

Public pages (live once GitHub Pages is on):

- Support URL: https://fruglen.github.io/drinkpicks/support/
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
- Scan the barcode on a bottle to add it. Or type the name.
- Mark how full each bottle is. See what is running low.
- Restock list with links to stores. Drinkpicks never sells alcohol.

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

PRIVACY
- Your bar stays on your phone.
- No ads. No tracking. Usage stats can be turned off.
- Export or delete your data at any time.

For adults 21 and older. Please drink responsibly and plan your ride home.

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
| User Content: Other User Content (shared party and list names, drink lists, reports) | Yes (only when shared) | Yes | No | App Functionality |
| User Content: Customer Support (feedback note, optional reply email) | Yes | No | No | App Functionality |
| Usage Data: Product Interaction | Yes (user can turn off) | No | No | Analytics |
| Diagnostics: Crash Data | Yes (user can turn off) | No | No | App Functionality |

Not collected: location (city is typed by the user and only stored with a shared list), contacts, photos (camera reads barcodes, nothing saved), health, financial info, purchases, identifiers like IDFA, browsing history, search history.

This matches `ios.privacyManifests` in `app/app.config.ts`.

## Review notes (paste into "Notes" in App Review Information)

> Drinkpicks is for adults 21+. On first launch, enter a birth date 21+ years ago (e.g. 01/01/1990).
>
> The app does not sell alcohol and takes no payments. Store buttons open outside stores. Chip-in buttons open Venmo, Cash App or Zelle and are only for food, ice, mixers, cups and venue costs.
>
> Most features work without an account. To test sharing, crowd lists and trending, tap Settings, Sign in, and use Sign in with Apple, or the demo account below.
>
> User content safety (Guideline 1.2): every shared list has a "•••" menu with Report, Hide and Block. Three reports from different people hide an item at once. We review reports within 24 hours. Terms ban abusive content. Hidden and blocked items can be undone in Settings.
>
> Account deletion: Settings, Delete all my data (deletes the server account too).
>
> Demo account: (Glen adds email and password here; do not commit them)

Sign-in required for review: **No** (core features work without one). Give the demo account anyway.

## Screenshots

iPhone 6.9" (1320 x 2868) is required. Apple scales it for smaller phones.
Suggested set, in order:

1. Bar tab with bottles and fill levels
2. Scan a barcode
3. Restock list
4. New party: type and crowd
5. Party drink list with claims and votes
6. Party link page in Safari (guest view)
7. Recap card
8. Crowd lists

Screenshots made in the Simulator are in `app-store/screenshots/` (see the test report).

## Export compliance

`ITSAppUsesNonExemptEncryption = false` (HTTPS only). Answer "No" to the encryption question.
