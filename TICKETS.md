# Drinkpicks tickets not in Linear

Linear's free plan stopped new issues at GLE-275 ("exceeded the free issue limit for this workspace").
These tickets live here until Glen upgrades Linear or archives old issues. Same labels and milestones as Linear.
Linear project: https://linear.app/glen-fru/project/drinkpicks-ios-app-4be9aaff2030

Legend: **[Claude]** = Claude can do. **[Glen]** = Needs Glen.

## Decisions (from Glen)

- **Builds are local only.** No Expo cloud builds (EAS cloud asks for a paid plan). Build with `npm run ios:archive` (Expo prebuild + Xcode archive) and upload with `npm run ios:upload` or Xcode Organizer, using Glen's Apple Developer account. Steps: `README.md`.
- **Backend is Supabase** for database, auth and storage.
- **Sign-in:** Supabase email sign-in for now and in all TestFlight builds. Apple + Google sign-in come before App Store submission (ticket A1).

## M1: First TestFlight build (changes)

- [x] **L1 [Claude] Switch builds to local.** Local-only `eas.json` (no cloud, local version source), `build-number.json` counter, `tools/ios-archive.sh`, `tools/ios-upload.sh`, README steps. Replaces the `npx testflight` / `eas build --auto-submit` plan in GLE-246.
- [ ] **L2 [Glen] Install CocoaPods.** Needed by `expo prebuild` and Xcode. Command: `brew install cocoapods`.
- [ ] **L3 [Glen] Sign in to Xcode.** Xcode > Settings > Accounts > + > Apple ID.
- [ ] **L4 [Glen] Team ID.** Put `APPLE_TEAM_ID=...` in `app/.env.local`.
- [ ] **L5 [Glen] Create the app record** in App Store Connect (bundle ID `com.futuremk.drinkpicks`, SKU `drinkpicks`).

## M2: Every screen plus Picks AI

- [ ] **[Claude] Pro paywall "Coming soon".** `/paywall` in the house style. Pro $3.99/month or $29.99/year, Party Pass $4.99. Purchases OFF; buttons say "Coming soon"; everything unlocked in TestFlight.
- [ ] **[Claude] Empty, loading and error states** for every screen, in the same style (e.g. empty My Bar: empty shelf + "Snap your shelf to fill it").
- [ ] **[Claude] Accessibility and feel pass.** 44pt targets, VoiceOver labels on every icon and bottle, AA contrast, Dynamic Type to XL, Reduce Motion, press scale, haptics, clink setting.
- [ ] **[Claude] M2 checklist + TestFlight build 2** (local archive; Glen uploads).

## M3: Accounts, cloud sync and live AI (Supabase)

- [ ] **[Claude] Supabase schema and migrations with RLS** (section 10 tables; users read their own rows plus what friends may see).
- [ ] **[Claude] Supabase email sign-in.** Email + password and magic link, sign out, delete account. This is the only sign-in in TestFlight builds.
- [ ] **[Claude] Sync engine.** Local-first SQLite, push/pull to Supabase.
- [ ] **[Claude] Supabase Storage** for bottle photos (private bucket, owner-only RLS; EXIF stripped on device).
- [ ] **[Claude] Real friends and groups.**
- [ ] **[Claude] Party invite links + small guest web page** (RSVP, suggest, vote, claim without the app).
- [ ] **[Claude] Edge Functions with a provider interface:** scan-shelf, scan-label.
- [ ] **[Claude] Edge Functions:** ask-bar, plan-party, suggest-drinks.
- [ ] **[Claude] Edge Function:** instacart-list.
- [ ] **[Claude] Server-side scan limits** (3 a month free; none in TestFlight).
- [ ] **[Claude] TestFlight build 3** (local archive; Glen uploads).

## Before App Store submission

- [ ] **A1 [Claude] Sign in with Apple and Sign in with Google through Supabase Auth.** Build both together: Apple requires Sign in with Apple when Google sign-in is offered (App Review Guideline 4.8). Native Apple button (`expo-apple-authentication`) and Google sign-in, both exchanging the ID token with Supabase Auth. Keep email sign-in. Keep TestFlight builds on email only until this is done.
- [ ] **A2 [Glen] Apple and Google sign-in setup.** Turn on the "Sign in with Apple" capability for `com.futuremk.drinkpicks`; make a Services ID and key for Supabase; make Google OAuth client IDs (iOS + web) in Google Cloud; paste the IDs into the Supabase Auth providers page yourself.
- [ ] **A3 [Glen] Decide when to submit for App Store review.** Glen submits; Claude never does.

## M4: Extra features

- [ ] [Claude] Home screen widget ("2 bottles low", next party countdown)
- [ ] [Claude] App Intents: Siri, Shortcuts, Spotlight ("Do I already have it?")
- [ ] [Claude] Voice add
- [ ] [Claude] iMessage app to claim bottles in a group chat
- [ ] [Claude] Host gift helper (friends' wishlists)
- [ ] [Claude] Party templates (birthday, Thanksgiving, game day)
- [ ] [Claude] Batch calculator (scale a cocktail for 20)
- [ ] [Claude] Non-alcoholic shelf and "not drinking" guest option
- [ ] [Claude] Food pairing
- [ ] [Claude] Ride-home reminder with an Uber link
- [ ] [Claude] Tasting-night score cards
- [ ] [Claude] Hunt list for rare bottles
- [ ] [Claude] Party-day Live Activity countdown
- [ ] [Claude] Bar value and insurance export (CSV/PDF)
- [ ] [Claude] Badges and "Bar Wrapped"
- [ ] [Claude] Shareable bar card image
- [ ] [Claude] Activity feed
- [ ] [Claude] StoreKit purchases behind one flag that stays OFF

## M5: Needs a partner or a lawyer

- [ ] [Glen] Partner-store one-tap ordering (flag OFF)
- [ ] [Glen] Price comparison across stores (flag OFF)
- [ ] [Glen] Split a store payment between guests (each guest pays the store; flag OFF)
- [ ] [Glen] Bartender booking (flag OFF)

## Needs Glen (keys, accounts, decisions)

- [ ] Supabase project URL + anon key (free project)
- [ ] Gemini API key, set as a Supabase secret by Glen
- [ ] Instacart Developer Platform key
- [ ] Affiliate programs (Total Wine, Instacart, Uber)
- [ ] In-app purchase products + Apple Paid Apps agreement (Glen accepts it himself)
- [ ] Ask a Texas lawyer or TABC the two questions (partner-store fee; chip-in rules)
- [ ] Talk to 10 DFW home bar owners
- [ ] Upgrade Linear or archive old issues, so these tickets can move into Linear
