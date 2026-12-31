# Drinkpicks tickets not in Linear

Linear's free plan stopped new issues at GLE-275 ("exceeded the free issue limit for this workspace").
These tickets live here until Glen upgrades Linear or archives old issues. Same labels and milestones as Linear.
Linear project: https://linear.app/glen-fru/project/drinkpicks-ios-app-4be9aaff2030

Legend: **[Claude]** = Claude can do. **[Glen]** = Needs Glen.

## Decisions (from Glen)

- **Builds are local only.** No Expo cloud builds (EAS cloud asks for a paid plan). Build with `npm run ios:archive` (Expo prebuild + Xcode archive) and upload with `npm run ios:upload` or Xcode Organizer, using Glen's Apple Developer account. Steps: `README.md`.
- **Backend is Supabase** for database, auth and storage.
- **Sign-in:** Supabase email sign-in for now and in all TestFlight builds. Apple + Google sign-in come before App Store submission (ticket A1).

## Version 1.1.0 (December 30, 2026): the New Year update

Glen, December 30: "All the features for new year should be added." Branch `feat/new-year-build`.

- [x] **NY-1 Open work merged.** PR 15 (Vercel only builds the website branch), 16 (privacy policy), 17 (clean photo uploads, first names in public), 14 and 12 (last 36 brand bottles, build 27), the Expo SDK 58 patch updates (B23-3), the emerald accent and button effects, the please-update screen, store bidding (host quotes in the app), and U1 public parties and in-app party links.
- [x] **NY-2 Bar Wrapped (feature 48).** "Your 2026 at the bar": bottles added, new kinds, parties hosted, guests welcomed, top rated, as a card to share. On My Bar in December and January, and from Bar stats. Counts only, never amounts drunk.
- [x] **NY-3 Batch calculator (feature 45).** "Make a batch for a group" on a recipe in What can I make?: standard specs for 70+ drinks, water for the pitcher, the fizzy part for each glass, bottles to have.
- [x] **NY-4 Host gift helper (feature 34).** From a friend's bar or a friend's party: refills of favorites running low, a step up in the kind they collect, real catalog bottles. Save to the wishlist. No prices or stores.
- [x] **NY-5 Bar value and insurance list (feature 44).** Bar stats adds up the prices you typed in and exports every bottle as a CSV file.
- [x] **NY-6 Hunt list (feature 40).** Rare bottles on the wishlist, with your own notes; allocated bottles get a lottery and drop-day tip. Local migration 6.
- [x] **NY-7 Tasting night score cards (feature 41).** Everyone scores each drink 1 to 5, blind if the host wants; results ranked. Local migration 7.
- [x] **NY-8 Siri file in git.** The root `.gitignore` line `ios/` also hid `app/plugins/ios/DrinkpicksShortcuts.swift`, so the Siri file was only on the Mac. Now `/ios/`. The file is committed.
- [x] **NY-9 Two server changes (Glen's yes, December 30).** `20261211000000_public_party_requests.sql` and `20261215090000_app_versions.sql` applied to the live project. Public parties checks: 31 of 31 pass on the live database (rolled back). When 1.1.0 is in the App Store, set `app_versions.latest_version` to 1.1.0 so older phones see the update card.
- [x] **NY-10 First-name change (PR 17, Glen's yes, December 30).** `20261226120000_public_first_name.sql` applied: the 3 lists already shared now show first names only, and new ones are trimmed by the server. The Mac's `first-name-change.local.sh` is no longer needed.
- [x] **NY-11 Native extras.** Home screen and lock screen widgets (32), party-day countdown on the lock screen and Dynamic Island (37), iMessage app (38) and voice add with a bottle name (43). Two new iOS targets made by `app/plugins/with-native-extras.js`; Swift files in `app/plugins/extras`; the bridge is `app/modules/drinkpicks-extras`. The extras get only low bottle names, party names and times, and drink lists, never prices, notes or places. With App Lock on, names are hidden. Checked in the Simulator on December 30.
- [x] **NY-13 Fixes found while testing.** Return could save a drink without its last letter ("Aperol" as "Aper"); fixed in the shared text field. Changing the day on an invite now also changes the party, so the party page, widget and countdown agree.
- [x] **NY-14 Store quotes on for 1.1.0 (Glen, December 30).** `STORE_QUOTES_ON = true` in `app/src/lib/flags.ts`. The listing, review notes, privacy page and terms now describe it. The lawyer check (U1-7) is still open. The privacy page and terms go live when this is merged, so merge before the App Store submission.
- [x] **NY-15 Bottle suggestions while you type, everywhere (Glen, December 30).** On Add a bottle the suggestions loaded behind the button and the keyboard; now the search box moves to the top. Restock, Hunt list, party drinks and both "Suggest a drink" boxes had none; now one tap on a suggestion adds it. Close misspellings work too ("Hennesy"). Shared code: `app/src/features/search`.
- [x] **NY-16 Package audit clean again.** New reports against `node-forge` and `domutils` failed the audit on main. `node-forge` updated; `domutils` pinned to 4.1.2 in `overrides` (`app/package.json`) until `react-native-svg` ships it.
- [ ] **NY-12 TestFlight build 28** on the Mac (`npm run ios:archive && npm run ios:upload`). Glen, December 30: test the whole build, then submit it to App Store review as an update.
- [x] **NY-17 More cognacs in search (Glen, December 31).** The bottle list comes from Oregon's sales list, which leaves out Hine, Pierre Ferrand, Branson, Landy and others. `app/src/data/cognacs.json` adds 109 cognacs from 32 houses. Ships in the build after 28.
- [x] **NY-18 Web image search for 3D bottles: not doing.** Glen (December 31): no paid search and no card anywhere. Bottles come from free photo sources and people's own photos instead (NY-20, NY-21).
- [ ] **NY-20 "Make it 3D".** A bottle with no 3D picture can be photographed; the phone cuts it out and the worker renders it for everyone. Built for the next update. Left: apply `20261231130000_bottle_photo.sql`, try it on a real iPhone (the simulator cannot cut out photos).
- [ ] **NY-21 Add 3D bottles little by little.** The hourly job asks for 8 well-known drinks when nobody is waiting. Starts when this is merged to main.
- [ ] **NY-22 Stores.** Each bottle on Restock, and each bottle a guest is bringing, has "Find at a store": Total Wine, Spec's or Instacart, each a search on the store's own site. Before the release with this button: publish the matching privacy text on the website. The whole-list button and the `instacart-list` function are built and stay hidden until Instacart gives a key. **[Glen]** apply when Instacart takes applications again (closed on December 31).
- [ ] **NY-23 Invites on the main website.** `/i` and `/p` on drinkpicks.vercel.app, redesigned (branch `feat/invites-on-website`). **Publish it before the update goes out**: the app now makes links to it. The GitHub pages stay for older invites.
- [ ] **NY-24 Privacy, terms and support pages on the main website** must match `docs/` before the update: the app now opens them there.
- [ ] **NY-25 Public party alerts.** The host is told when someone asks to come or brings a drink; a guest is told when accepted. Built. Left: apply `20261231140000_public_party_alerts.sql`, deploy `public-party-notify`, try it with two signed-in phones. Tapping a store quote alert now opens the quotes too.
- [x] **NY-26 Beer top-ups.** +1, +6, +12 and +24 add to what is left (4 left and a 12-pack is 16). "New pack" used to throw the 4 away.
- [x] **NY-27 Save a drink you liked at a party.** On the invite and the shared party after it starts. Goes on the Tried out list.

## U1: First update after 1.0 (merged into main December 30, 2026)

Glen, December 10: "Guests should need the app. That's the way we'll get the app downloaded." Built on a branch while build 23 waits for Apple. Nothing here is deployed.

- [x] **U1-1 Guests need the app.** The party web page (docs/p) shows only the party name, the 21+ gate, Get Drinkpicks and Open in Drinkpicks. The list, votes and stars are in the app (`p/[token]`). Welcome's Paste button also takes party links. The invite page (docs/i) is unchanged and still shows the registry drinks without the app.
- [x] **U1-2 App Store switch in one place.** `APP_STORE_LIVE` in `app/src/lib/links.ts` and `live` in `docs/app-store.js`. Both on since December 30: 1.0 is in the App Store.
- [x] **U1-3 Public parties: ask to come, host accepts or declines.** Migration `20261211000000_public_party_requests.sql`. Date and place show only to the host and accepted people. Public lists are no longer readable straight from the table. Tests: `supabase db query --linked -f supabase/tests/public_party_test.sql` (31 checks).
- [x] **U1-4 Bring a drink from a public party.** Guests tap Bring on a drink; it also asks to come. The host sees who brings what on the Share link page. Declining someone frees their drinks.
- [x] **U1-5 Store offers: replaced by store bidding (B-SB, December 12).** The first store-offer draft (store_offer, store_chat tables, `STORE_OFFERS_ON`) was never deployed and was removed on December 30 when this branch was merged; store bidding is the live version.
- [ ] **U1-6 [Glen] Deploy order.** Apply both migrations to Supabase before the update ships: the app sends `place` with public lists and calls the new functions.
- [ ] **U1-7 [Glen] Lawyer check before store quotes go on for everyone.** Texas has no final rule on apps that stores pay. A flat fee per lead or a flat subscription is the safer shape; never a cut of drink sales, and no brand or wholesaler money. Also ask whether stores may show prices (SHOW_STORE_QUOTES).
- [ ] **U1-8 No push alerts yet.** Hosts, guests and stores see requests, offers and messages when they open the app.

## M1: First TestFlight build (changes)

- [x] **L1 [Claude] Switch builds to local.** Local-only `eas.json` (no cloud, local version source), `build-number.json` counter, `tools/ios-archive.sh`, `tools/ios-upload.sh`, README steps. Replaces the `npx testflight` / `eas build --auto-submit` plan in GLE-246.
- [x] **L2 Install CocoaPods.** Installed with Homebrew (1.17.0), Glen's go-ahead.
- [x] **M1 screens built and tested in the Simulator (Dec 4).** My Bar, Restock, Scan, Parties (host, guest, claim, gift, extras, Plan with AI, past party, "Use this list"), Friends (bars, visibility, groups), Wishlist, What can I make? (filters, Ask), Settings. Fixes: Press flex sizing, one-bottle titles, default party day, friend shelf centering, ready-first Picks AI tip, shelf shadow.
- [x] **Delete account on the server.** `delete_my_account()` tested in a rolled-back transaction: the user and every row go. Signed-out callers can't run it.
- [ ] **L3 [Glen] Sign in to Xcode.** Xcode > Settings > Accounts > + > Apple ID.
- [ ] **L4 [Glen] Team ID.** Put `APPLE_TEAM_ID=...` in `app/.env.local`.
- [ ] **L5 [Glen] Create the app record** in App Store Connect (bundle ID `com.futuremk.drinkpicks`, SKU `drinkpicks`).

## F1: first update

Milestone "F1: Categories, packs and party scan (first update)" in Linear. Linear refused new issues (free limit), so the tickets live here and in the Linear document "F1 tickets (first update)". Brief: `design-kit/FOLLOW-UP-1-CATEGORIES-AND-PARTY-SCAN.md`. Start F1 after the first TestFlight build (M1) is uploaded or handed to Glen.

### F1-0 GitHub: repo, secrets check, push, README
Get the repo link from Glen, check for secrets, push all code, write a README for any developer, and push after every ticket (brief 0.1).
- [x] Glen pasted the link: https://github.com/Fruglen/drinkpicks
- [x] GitHub sign-in checked (`gh auth status`: signed in)
- [x] `.gitignore` covers `.env*`, `*.p8`, `*.p12`, `*.mobileprovision`, `credentials.json`, `google-services*`, `GoogleService-Info.plist`, `node_modules`, `ios/`, `android/`, `.expo/`
- [x] Git history scanned for keys: nothing real found
- [x] `git remote add origin <link>`, pushed `main`, confirmed with `git ls-remote origin` (b1feee1)
- [x] README for any developer; `.env.example` with empty values
- [ ] Push after every finished ticket; never force-push `main`

Labels: Release, Claude can do · Priority: Urgent · Status: Done (keep pushing after every ticket)

### F1-1 Categories: list, migration, barcode map, catalog
- [ ] `src/data/categories.ts`: every category from brief section 1 (id, label, group, styles, trackBy, isAlcoholic, cocktailFamily, defaultSizes, matchTerms)
- [ ] Sizes per category, always an "Other" choice; brass line icons (spirit, wine, can, pack, mixer)
- [ ] Migration: `category_id`, `style`, `track_by`, `pack_size`, `count_left`, `container`, `unit_size_oz` on `bar_item` and `catalog_bottle`; old free-text categories mapped to ids, unknown kept as "Other" with the old label
- [ ] `src/data/barcode-categories.ts`: Open Food Facts tags to ids, pack size from quantity text ("12 x 12 fl oz")
- [ ] Generic catalog entries for every category, no brand logos
- [ ] Tests: ids unique, every category has sizes, migration on the sample bar, barcode map

Labels: Backend, Claude can do · Priority: Urgent · Status: Todo

### F1-2 Packs and cans with a count
- [ ] Carton scan reads pack size (4 to 36 or other), container (can or bottle), unit size; result shows "12-pack of 12 oz cans" with chips to fix it
- [ ] Same beer again: "Add to your {name}?" adds the pack count, no second item
- [ ] "Had 1 / Had 2 / Had 3 / Other" on Bottle detail and as a long-press on the shelf tile, Undo toast for 5 seconds, stepper, "Full pack again"
- [ ] "8 of 12 cans left" / "17 left"; status Full / Low (25% of one pack or less) / Empty
- [ ] Liquid line filled to countLeft / packSize; VoiceOver "Lone Star, lager, 8 of 12 cans left"
- [ ] Weekend bar check uses a stepper for count items
- [ ] Restock in packs ("1 × 12-pack"), added when Low or Empty
- [ ] Each "Had N" writes a level reading (source 'tap')
- [ ] Neutral words only: no streaks or totals per night
- [ ] Tests: Had N, Undo, adding packs, status rule

Labels: Design, Texas rules, Claude can do · Priority: Urgent · Status: Todo

### F1-3 Can, bottle-pack and carton shelf photos
- [ ] Generated by code in the house style of `design-kit/images/`, no brand labels, no outside image services
- [ ] Used on the lit shelf for count items

Labels: Design, Claude can do · Priority: High · Status: Todo

### F1-4 Chips built from the user's bar
- [ ] "All" plus one chip per category the user has (Empty counts, deleted doesn't); most bottles first, then list order
- [ ] New category: slide-in, light haptic, toast "New shelf: Beer"; respects Reduce Motion
- [ ] Last bottle deleted: chip goes; selected chip falls back to All
- [ ] Header "8 bottles · 2 packs · 1 low"
- [ ] Optional "By type" grouped view (default off)
- [ ] Same chips on Weekend check, Restock, Friend's bar, Want to buy
- [ ] Empty bar line: "Scan any drink: liquor, wine, beer or mixers."

Labels: Design, Claude can do · Priority: Urgent · Status: Todo

### F1-5 Add a bottle: category picker, styles, sizes
- [ ] Category picker with search and groups as sections; AI or barcode result pre-selects
- [ ] Style chips (optional), Size chips per category, pack size chips for count items
- [ ] Custom category name under Other shows as its own chip

Labels: Design, Claude can do · Priority: Urgent · Status: Todo

### F1-6 AI: categories, styles, packs
- [ ] zod enum of category ids from `categories.ts` in `scan-label` and `scan-shelf`; optional style, trackBy, packSize, countLeft, container, unitSizeOz
- [ ] Ids and matchTerms in the system prompt; unsure: "other" with up to 3 alternatives and **Check**
- [ ] Mixed shelves: Add all creates the right category, updates instead of duplicating
- [ ] Demo responses for a beer fridge and a wine rack
- [ ] Tests: unknown category, bad JSON

Labels: AI, Claude can do · Priority: High · Status: Todo

### F1-7 Cocktail matcher: families, mixers, beer and wine drinks
- [ ] Matcher uses cocktailFamily (Bourbon/Scotch/Whiskey as whiskey, Cognac as brandy)
- [ ] Mixers count as ingredients (tonic, ginger beer, club soda, bitters, simple syrup)
- [ ] Add michelada, shandy, mimosa, sangria, Aperol spritz, kir royale and NA versions

Labels: AI, Claude can do · Priority: High · Status: Todo

### F1-8 Party scan: "Seen it, want it"
- [ ] Scan tab mode switch "Add to my bar" / "Save to buy later", remembers the last mode
- [ ] "Liked a drink here? Scan it" on Party page and Past party
- [ ] Single-bottle camera: barcode first, then label photo; guide "Point at one bottle or can."
- [ ] Result card: photo, name, category, style, Picks AI with Sure / Check
- [ ] "Already in your bar?": "You have it: about 40% left" + "Add to my restock list"
- [ ] Note pre-filled "Tried at {party}, {date}"
- [ ] Remind me chips: This weekend (default), Next time I restock, Pick a date, No reminder
- [ ] "Save to my buy list", toast "Saved. We'll remind you {when}.", light haptic
- [ ] No prices, deals or checkout

Labels: Design, Texas rules, Claude can do · Priority: Urgent · Status: Todo

### F1-9 Party scan privacy crop and offline save
- [ ] Keep only a crop of the bottle (AI box, else center crop); people cut out; EXIF and location stripped; full photo never kept
- [ ] Nothing shared with the host or guests
- [ ] Offline: save crop + typed name, "We'll read the label when you're back online", read later; never lose a save

Labels: Texas rules, Claude can do · Priority: Urgent · Status: Todo

### F1-10 Want to buy list and buy-list reminders
- [ ] Wishlist screen titled "Want to buy" (route stays `/wishlist`); source line ("Tried at Mike's party", "From Ana's bar", "Added by you")
- [ ] Actions: Add to restock list, Change reminder, I bought it (to My Bar as Full, reminder ends), Remove
- [ ] "I got it. Add to My Bar" in Restock removes a matching buy-list item and its reminder
- [ ] My Bar card and Weekend check footer: "3 drinks on your buy list"
- [ ] Data: `wishlist_item` gets category_id, style, image_uri, barcode, source, party_id, note, remind_at, remind_mode, notification_id, bought_at, pending_scan (versioned migration, repository functions, tests)
- [ ] Reminder text "Still want {name}? You saved it at {party}. Tap to add it to your restock list." (no-party version too)
- [ ] Bundle same-day reminders into one ("3 drinks on your buy list"), at most one per day
- [ ] Quiet hours 9 PM to 9 AM (move to 9 AM); never on the party night
- [ ] Tap opens `drinkpicks://wishlist?item={id}`; actions "Remind me next week" and "Add to restock list"
- [ ] Cancel when bought or removed; permission asked the first time a reminder needs it
- [ ] Settings toggle "Buy-list reminders"
- [ ] Tests: bundling, quiet hours, party-night rule, cancel on bought; Texas test (no price, deal or checkout)

Labels: Backend, Texas rules, Claude can do · Priority: Urgent · Status: Todo

### F1-11 Home screen quick action "Save a drink I like"
- [ ] Use `expo-quick-actions` only if it works with Expo SDK 58; otherwise skip and note it here

Labels: Design, Claude can do · Priority: Low · Status: Todo

### F1-12 F1 tests, Simulator walk, release notes
- [ ] Unit tests from brief section 7.1
- [ ] Simulator walk from brief section 7.2, screenshots of every new or changed screen
- [ ] `WHATS_NEW.md` (3 to 5 short lines), `WHAT_TO_TEST.md` updated
- [ ] Version: 1.1.0 if 1.0.0 was submitted, else keep 1.0.0 and bump the build number

Labels: Testing, Claude can do · Priority: High · Status: Todo

### F1-13 Next TestFlight build with F1
- [ ] Glen runs the build command or says yes to Claude running it; App Store submission is Glen's

Labels: Release, Needs Glen · Priority: High · Status: Todo

### F1-14 Try party scan and a beer pack in real life
- [ ] Glen tries both and says what feels off

Labels: Needs Glen · Priority: Medium · Status: Todo

## M2: Every screen plus Picks AI

- [ ] **[Claude] Pro paywall "Coming soon".** `/paywall` in the house style. Pro $3.99/month or $29.99/year, Party Pass $4.99. Purchases OFF; buttons say "Coming soon"; everything unlocked in TestFlight.
- [ ] **[Claude] Empty, loading and error states** for every screen, in the same style (e.g. empty My Bar: empty shelf + "Snap your shelf to fill it").
- [ ] **[Claude] Accessibility and feel pass.** 44pt targets, VoiceOver labels on every icon and bottle, AA contrast, Dynamic Type to XL, Reduce Motion, press scale, haptics, clink setting.
- [ ] **[Claude] M2 checklist + TestFlight build 2** (local archive; Glen uploads).

## M3: Accounts, cloud sync and live AI (Supabase)

- [x] **[Claude] Supabase schema and migrations with RLS** (section 10 tables; users read their own rows plus what friends may see). `supabase/migrations/20261204120000_core_schema.sql`, tested on local Postgres with owner / friend / stranger. Applied to the live project `drinkpicks` (ref wtwsgpeluvzedixeaarl, Legacy of Faith account; first applied to qenfnyeyhumehwmhkgig, now unused) with a second migration (private helpers, `delete_my_account()`); RLS re-tested live.
- [ ] **[Claude] Supabase email sign-in.** Email + password and magic link, sign out, delete account. This is the only sign-in in TestFlight builds. *Started:* `src/lib/supabase.ts` and `/sign-in` (email + password, new account, plain-words errors). Still to do: magic link, sign out and delete account in Settings, email confirm link back into the app.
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
- [x] **A3 [Glen] Decide when to submit for App Store review.** Decided December 10, 2026: Glen told Claude to send version 1.0 (build 23) to App Review, after the full check in B23-2. Later submissions still need Glen to ask each time.

## F2: Party invites (Glen, December 5, 2026)

Design: the 7-screen canvas Glen shared (Drinks are set, Make the invite, Preview and send, Who's coming, Guest opens the link, Guest answers, After the party).
The existing party flow (AI planner, call list, trending, plan a party, drinks) stays as it is. The invite starts after the drinks.
Texas rule kept: guests vote on drinks or say they'll bring one; chip in is for extras only (food, ice, mixers, cups, venue), never for alcohol.

- [x] **F2-1 Database.** `invites`, `invite_rsvps`, `invite_drink_votes`, `invite_activities` and votes, `invite_polls` and votes, `invite_links`, `invite_photos` (private bucket), `invite_messages`. RLS: hosts only. A rate-limit table for the guest functions.
- [x] **F2-2 Guest functions.** `invite-public` (read the invite by token) and `rsvp-submit` (answer, change the answer, vote, suggest a drink, add a photo). No login. Rate-limited by IP and token. The address is only sent after the guest answers Going or Maybe.
- [x] **F2-3 App: Drinks are set.** One new card on the party screen when the host has drinks: "Drinks are set". It opens the screen with one button, "Make the invite".
- [x] **F2-4 App: Make the invite.** Background (party photo, your bar, classic, upload), name, date and time, place and private address, description. Optional: drink list, chip in, shared album, Apple Music playlist, activity vote, poll, links, plus-ones (max 1).
- [x] **F2-5 App: Preview and send.** One link by Messages, the share sheet, copy link, or QR code. Turn the link off.
- [x] **F2-6 Guest web page `/i/`.** Full-bleed cover, host, faces of who's going, drinks with vote, chip in for extras, activities, poll, playlist, album, links. Going / Maybe / Can't go fixed at the bottom. Address after answering. Smart App Banner, Download Drinkpicks card with Open in Drinkpicks, never blocking the answer. Open Graph card.
- [x] **F2-7 App: Who's coming.** Going, Maybe, No reply, Can't. Remind the no-replies and update everyone through Messages (free). Post an update on the invite page.
- [x] **F2-8 App: open an invite.** `drinkpicks://invite/{token}` opens the invite in the app; a guest can answer there.
- [x] **F2-9 After the party.** Photo wall, what's left in your bar, restock through the existing Restock flow.
- [x] **F2-10 Tests and TestFlight build 4.** 131 tests pass. Build 4 uploaded December 5, 2026, with the Sign in with Apple double-tap fix.
- [ ] **F2-11 Simulator walk of the invite screens.** Skipped for build 4 so it could ship now. Walk Drinks are set, Make the invite, Send, Who's coming, After the party and `drinkpicks://invite/{token}`.

Needs Glen before it can be finished:
- [ ] **F2-G1 A web host for the invite page** (free Cloudflare Workers, or a domain). GitHub Pages can't make a different iMessage card for each invite, can't serve `/i/{token}` paths, and can't host the file Apple needs for universal links. Until then: `/i/?t={token}` links, one shared iMessage card, and "Open in Drinkpicks" uses the app's own link.
- [ ] **F2-G2 Associated Domains** for universal links (Apple Developer portal), after F2-G1.
- [ ] **F2-G3 Push notifications** (Expo push needs an Expo project and an Apple push key). Until then the host updates guests through Messages.
- [ ] **F2-G4 MusicKit** (a MusicKit key in the Apple Developer portal) to pick a playlist inside the app. Until then the host pastes an Apple Music playlist link.
- [ ] **F2-G5 App Store campaign token (`pt`)** from App Store Connect, App Analytics, Campaign generator. Until then links carry `ct=invite` only.
- [ ] **F2-G6 Paid SMS or Party Pass gating:** not used. Ask Glen first.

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

- [x] Pick the Supabase project for Drinkpicks. Done: new free project `drinkpicks`. Tables applied and `app/.env.local` filled.
- [x] Sign the Supabase CLI in to the account that owns `drinkpicks`. Done: the `drinkpicks://` sign-in redirect is set.
- [ ] **Email sender (SMTP).** Supabase's built-in email only reaches team members, about 2 an hour. Real people (testers) do not get the confirm or reset email until a free sender like Resend or Brevo is set up in Supabase, Authentication, SMTP. Needs a free account and a sender check (Glen).
- [ ] Gemini API key, set as a Supabase secret by Glen
- [ ] Instacart Developer Platform key
- [ ] Affiliate programs (Total Wine, Instacart, Uber)
- [ ] In-app purchase products + Apple Paid Apps agreement (Glen accepts it himself)
- [ ] Ask a Texas lawyer or TABC the two questions (partner-store fee; chip-in rules)
- [ ] Talk to 10 DFW home bar owners
- [ ] Upgrade Linear or archive old issues, so these tickets can move into Linear
- [ ] Free disk space on the Mac (96% full, swap nearly full): the Simulator stalls until then
- [ ] Fix the `ai.openclaw.gateway` crash loop (load about 550): run `openclaw doctor --fix` or stop it with `launchctl bootout`
- [ ] Move the F1 milestone right after M1 in Linear (the Linear tool can't reorder milestones)

## Build 5 (December 5, 2026)
- [x] **B5-1 Bottle level on the photo.** The level buttons and slider darken the bottle's body above the liquid and ease a soft glowing line to the new level. Reduce Motion: a short plain move.
- [x] **B5-2 Product photos (free).** 76 of 112 catalog bottles get an Open Food Facts photo, checked by eye. Others keep the label photo.
- [x] **B5-3 Picks AI with Gemini.** `picks-ai` Edge Function deployed with rate limits. Waits for a Gemini API key (Glen) and `EXPO_PUBLIC_AI_LIVE=1` in a later build.


## Build 10 (December 5, 2026): scan and search fixes from tester feedback
- [x] **B10-1 Drinks library.** About 2,950 bottles ship in the app (from the Oregon Liquor & Cannabis Commission's public list: names, kinds, sizes, proof; no prices). Search shows matches from the first letter, apostrophes or not. Rebuild with `node app/tools/build-drink-library.mjs`.
- [x] **B10-2 Photo scan finds more bottles.** Label words are matched against the catalog plus the library, so flavors like Jack Daniel's Tennessee Apple are found.
- [x] **B10-3 Barcodes the app learns.** An unknown barcode opens search; the bottle picked is saved to `barcode_tip` (barcode and bottle only) through the `barcode-learn` Edge Function, so the next scan finds it.
- [x] **B10-4 Scanner.** Light button, distance tip, help after 8 seconds, UPC-E codes expanded, camera opens after the screen slides in.
- [ ] **B10-5 Check on a real phone.** Scan 5 bottles at home (barcode and photo), including Jack Daniel's, and note any misses.
- [x] **B10-6 Party alerts.** Host: "Every bottle is covered" on the last claim, and a day-before note listing bottles still needed (10 AM party time). Guests who said Going or Maybe: "Today" on party day. Hourly `party-reminders` cron. Sends once the APNs key is set.

## Build 11 (December 5, 2026): round 2 features and the database lock-down
- [x] **B11-1 Bar stats.** New screen from My Bar: bottles, kinds, how much was poured, your favorite, poured the most, by kind, and what you paid (your own prices, only you see them).
- [x] **B11-2 Use soon.** Opened wine, bubbly, vermouth and cream liqueurs show "Best within N days" on My Bar, Bar stats and the bottle page, from the first time the level dropped.
- [x] **B11-3 Bottle page.** "Goes well with" three food ideas, and "Share this bottle": a card with photo, name, stars and your notes (never price or level), previewed before sharing.
- [x] **B11-4 Holiday nudges.** A week before the Super Bowl, the Fourth of July and New Year's Eve, at 6 PM: plan the drinks. Off with party reminders.
- [x] **B11-5 Get home safe.** Uber and Lyft buttons on the party page and the guest invite, from an hour before the party until the next morning.
- [x] **B11-6 Party themes.** Seven starting drink lists (Taco night, Whiskey tasting, Wine and cheese, Tiki, Game day, Bubbly brunch, Holiday). Each has a drink without alcohol. Shelf bottles count as yours.
- [x] **B11-7 Share my wishlist.** Sends the list by text or any app, as gift ideas.
- [x] **B11-8 Cloud backup.** Signed-in people get their bar, parties and friends backed up to their account (`bar_backup`, owner-only). Restore offer after sign-in on an empty phone; Settings has the switch, Back up now and Restore. An empty new phone never overwrites a backup. Turning it off deletes the copy. Privacy page and App Privacy notes updated.
- [x] **B11-9 Database lock-down.** Checked every table, policy, storage bucket and server function. Fixed: a friend request could be rewritten to fake a friendship and read a stranger's bar; a list owner could un-hide a list moderators hid; signed-out users had table grants (RLS still blocked them). Attack tests: `supabase db query --linked -f supabase/tests/lockdown_test.sql` (all rows must be true).
- [ ] **B11-10 Glen: leaked-password check.** Supabase's check against leaked passwords needs the paid Pro plan. Decide later.

## Build 20 (December 9, 2026): the brands' own bottles on the bar
- [x] **B20-1 Brand bottles on the 3D bar (Glen, December 9).** Each bottle on the shelf is the brand's own bottle picture (from the brands' official photos on drinkpicks.vercel.app), made into a clean 3D bottle: real outline, real label, no photo background, no stretching. 30 brands are in (`app/assets/bottles`, `app/src/data/brand-bottles.ts`). Names match exactly, so Hennessy XO never shows the VS bottle. Checked every bottle in screenshots in Chrome and in iPhone Safari (iOS WebKit).
- [x] **B20-2 A photo only identifies the bottle (Glen, December 9).** Scanning or photographing a bottle names it; the photo is never saved or used. "Add a photo" is gone from the bottle page. Photos kept by older builds are deleted when the app starts.
- [x] **B20-3 Name plate for bottles with no brand picture.** A brass plate with the bottle's name stands on the shelf instead. Its tap area covers the plate and the space above it. The bottle page shows the glass mark, also when a web photo can't load. Tito's crowd photo (a sample bottle in a hand) was dropped.
- [x] **B20-5 Share my bar links to the website (Glen, December 9).** Share my bar and Invite a friend now link to https://drinkpicks.vercel.app, which says Drinkpicks is coming soon to the App Store. Party and invite pages stay on the GitHub site.
- [x] **B20-6 Switch the share link to the App Store page.** Done December 30 with `APP_STORE_LIVE`. When Drinkpicks is approved, change `INVITE_URL` in `app/src/lib/share.ts` to the App Store link, and the website's "Coming soon" to a download button.
- [x] **B20-4 More brand pictures [Glen].** 87 catalog bottles got a name plate. Glen asked on December 11 for real photos from the brands' own websites; build 24 added 51 of them (B24-1, B24-2). The 36 still missing, with the reason for each: MISSING-BOTTLE-PHOTOS.md.

## Build 24 (December 12, 2026): the brands' own bottles for 51 more catalog bottles

Version 1.0 (build 23) stays in App Review untouched. Build 24 goes to TestFlight only.

- [x] **B24-1 35 more real brand bottles.** Each is the brand's own photo from the brand's own website, cut out on this Mac the same way as Don Julio Reposado and Heineken. Cans stand at real can height. A bottle can now carry a word its name must also have (`must`), so Balcones Texas Single Malt does not show for Balcones Bourbon, and Dolin Dry does not show for Dolin Rouge.
- [x] **B24-2 16 more real brand bottles (second pass).** Tito's, Macallan 12, Glenlivet 12, Lagavulin 16, Martell Blue Swift, Jim Beam, Don Julio Blanco, Beefeater, Captain Morgan Spiced, Malibu, Kahlúa, Cointreau, Budweiser, Sierra Nevada Pale Ale, White Claw and High Noon. 76 of 112 catalog bottles now show their real bottle; 83 brand pictures in all. Every photo address is in design-kit/images/brand-bottles/SOURCES.md. Tests (37 suites, 288 tests), types and lint clean; all 51 checked on the 3D bar.
- [x] **B24-3 The last 36 bottles.** Done in build 27 (B27-1).

## Build 27 (December 21, 2026): every catalog bottle has its real picture

- [x] **B27-1 The last 36 catalog bottles.** Glen asked for real brand pictures for the rest, with no stand-ins. 11 are from the brand's own website; 25 are the brand's studio photo as shown by a shop, a distributor or Open Food Facts, because the brand's site had no clean one. All 112 catalog bottles now show their real bottle; 119 brand pictures in all. Addresses: design-kit/images/brand-bottles/SOURCES.md. The brand's other products (for example Tecate Light or Bumbu XO) still get a name plate.

## Build 23 (December 10, 2026): last fixes before App Store review

- [x] **B23-1 Background audio mode removed (App Review 2.5.4).** The expo-audio plugin turns on the iOS `audio` background mode unless told not to, so every build so far said the app plays audio in the background. It does not: the only sound is a short clink while the app is open. Apple rejects apps that declare a background mode they do not use. Now `enableBackgroundPlayback: false` in app.config.ts. app-store/AUDIT.md said "None" for background modes; that was wrong until this build.
- [x] **B23-2 Full check and live persona pass (Glen, December 10).** Tests (37 suites, 286 tests), types and lint are clean (lint had 5 errors in helper scripts, fixed). App Store Connect record checked field by field through the API: nothing missing but the demo password and the App Privacy answers. Privacy, support, terms and marketing pages all load. Live in the Simulator with a clean install: age gate turns away under 21 (persona 14), first launch and first bottle by search (1), real brand bottle on the shelf and low flag (18), restock list with the no-sale line (9), plan a party and add a bottle from the bar (3, 17, 20). iPad: portrait and landscape use the centered column (7).
- [x] **B23-3 Expo patch updates.** Done December 26, 2026 with `npx expo install --fix`: 18 packages moved to the versions SDK 58 expects (expo 58.1.5, react-native 0.88.2, expo-router 58.1.2, react-native-screens 4.31.0, react-native-worklets 0.13.3, @expo/ui 58.2.1, jest-expo 58.0.18 and the expo-* modules). `expo install --check` is clean, tsc has no errors, ESLint has no errors, and all 295 Jest tests pass. Not yet built for iOS: the next archive (`bash tools/ios-archive.sh`) runs a fresh prebuild with these versions, so try that build on a phone before sending it to App Review.
- [x] **B23-4 Build 23 on version 1.0.** Archived on this Mac, uploaded, processed by Apple (VALID) and attached to version 1.0 in place of build 22. No background modes in its Info.plist. App Privacy was published by Glen on December 10 (five data types, as in app-store/README.md). Left before Add for Review: the demo account password in App Review Information (Glen types it).
- [x] **B23-5 Version 1.0 (build 23) sent to App Review.** December 10, 2026, through the App Store Connect API, on Glen's word (A3). State: Waiting for Review. Release type is Manual: after Apple approves, Glen presses Release. The demo password was set by Glen with `node tools/set-demo-password.mjs`, which now also fills App Store Connect, shows a star per key and needs 8 characters.

## Build 22 (December 9, 2026): check before App Store review
Full check before submitting (Glen, December 9): 278 tests, type check and lint pass. Backend sign-in, barcode lookup and Picks AI answer. Website, privacy and support pages load. Every tab, welcome, the 21+ birth date check, onboarding, Settings, export and Delete all my data walked in the Simulator.
- [x] **B22-1 Photo wording matches B20-2.** The camera and photo library permission texts, the Scan tip and the privacy policy said a label photo is kept as the bottle's picture. Since B20-2 the photo is read on the phone, then deleted, and never saved or uploaded. All now say that.
- [x] **B22-2 Welcome screen claimed ordering.** "Order from a local store you pick" is gone (Drinkpicks takes no orders). Now: "Stay stocked. Get a heads-up before a bottle runs out. Keep a list to take to any store."
- [x] **B22-3 Party list photo for 2 or more bottles.** "Moët Impérial × 2" showed a glass icon because the count was part of the name used to find the photo. The photo is now found by the bottle name.
- [x] **B22-4 App Store notes and new screenshots.** app-store/README.md now matches the app (real bottles, no saved label photos). New screenshots with real bottles are in app-store/screenshots/b22/. Not uploaded: App Store Connect changes are Glen's.
- [x] **B22-5 App Store Connect text is out of date.** Done December 10 at Glen's request: description, promo text and review notes now match app-store/README.md. Before: The live description still says "Restock list with links to stores" and "Scan the barcode". The review notes mention "Load sample bar" and "Store buttons", which the app no longer has. Paste the text from app-store/README.md.
- [ ] **B22-6 Review sign-in (Glen).** "Sign-in required" is off in App Store Connect and no demo account is filled in. Sharing, crowd lists and Picks AI need an account. December 10: "Sign-in required" is on and the demo email is filled in. Left for Glen: type the demo password into App Store Connect (Claude never types passwords), check the privacy label, then Add for Review and Submit.
- [x] **B22-7 No prices or store deals in shared lists (persona 16, store owner).** A store owner could post "Patrón $29.99" or "20% off" as a party link, a public crowd list or a guest suggestion. The app now stops it before upload with: "Lists can't show prices, sales or store deals. Drinkpicks does not sell drinks or alcohol." The web invite and the server check the same. The server copy needs Glen to deploy registry-claim.
- [x] **B22-8 Give a claimed bottle back (persona 21).** Once a guest claimed a bottle, its row could not be tapped, so "I can't bring it after all" was out of reach. Claimed rows open again.
- [x] **B22-9 Suggest box under the keyboard (persona 22).** Typing "Suggest a drink" hid the box under the keyboard and the Send the invite button. Every screen now lifts the text box being typed in above both.
- [x] **B22-10 Eight new personas (Glen, December 9).** Store owner, organizer, bar on the phone, bar sharer, party creator, friend who claims, friend who suggests, guests who bring nothing or can't come. See PERSONAS.md.
- [x] **B22-11 13-inch iPad screenshots.** App Store Connect refused Add for Review: the app runs on iPad, so Apple wants 13-inch iPad screenshots. Four are in app-store/screenshots/ipad/ (My Bar, Restock, Parties, Party drink list; 2064 x 2752, from the iPad Pro 13-inch Simulator) and uploaded to version 1.0. Upload again with `cd app && node tools/asc-screenshots.mjs <versionId> --ipad --replace`.
- [x] **B22-12 3D shelf showed name plates on first open (found on the iPad Simulator).** On a cold start all 8 brand bottles drew as name plates: WebKit failed to decode the pictures (`'WEBP' ... initImage[0] failed err=-50`), three tries each. A tap that changed the shelf drew the real bottles. Fixed in build 23: pictures are decoded one at a time, and when a picture that was handed over still comes out as a name plate, the shelf draws itself again a moment later (up to 4 times). Checked on the iPad Simulator from a cold start: the bottles appear with no tap.

## Build 21 (December 9, 2026): Don Julio Reposado and Heineken on the bar
- [x] **B21-1 Don Julio Reposado and Heineken bottles (Glen, December 9).** Glen's build 20 shelf showed only name plates for his two bottles. Glen allowed downloading the official pictures from donjulio.com and heineken.com; both are now clean 3D brand bottles (32 brands in all). Checked in the Simulator: both stand on the shelf right after adding them.
- [x] **B21-2 Shelf retries a picture that fails to load.** WebKit sometimes fails to decode a brand picture once; the bar now tries again (three times) and never keeps a failed picture as a name plate for the rest of the session.

## Build 19 (December 9, 2026): launch build, real bottles, share my bar
- [x] **B19-1 My Bar header back to the build 17 look (Glen, December 9).** The lit walnut shelves picture is back. The real cabinet photo stays on the welcome screen and invite covers.
- [x] **B19-2 Real bottles on the 3D bar (Glen, December 9).** Each bottle is built in 3D from its real photo: the outline in the photo is its shape and the photo is its skin, so the real label shows. No drawn bottles or drawn labels anywhere. A photo that can't be cut out cleanly stands on the shelf as the photo. A bottle with no photo shows "Add a photo" (camera or photo library on the bottle page).
- [x] **B19-3 Clean brand bottle photos.** Replaced by B20-1 and B20-4. Many free crowd photos are the wrong variant or have busy backgrounds. Glen allowed brand images; collecting them was blocked by the session's safety check. Needs Glen: allow it, or supply the images. List: MISSING-BOTTLE-PHOTOS.md.
- [x] **B19-4 Share my bar (Glen, December 9).** My Bar > Share my bar sends a picture of the 3D shelf with the real bottles, "This is my bar", and an invite to build your own bar in Drinkpicks. Friends > Share my bar opens the same thing.
- [x] **B19-5 Launch build has no demo bits (Glen, December 9).** No sample bar, sample parties or sample friends. No buying: store buttons, gifting and price estimates are gone until partner stores come in a later update.
- [x] **B19-6 "Drinkpicks does not sell drinks or alcohol" (Glen, December 9).** Said plainly in the app, terms, privacy, support, web invites, the App Store description and the review notes.

## Build 18 (December 8, 2026): real photos everywhere

- [x] **B18-1 Real photos for the sample bottles (Glen, December 8).** Don Julio Blanco, Johnnie Walker Black and Hennessy XO use free Wikimedia Commons photos, cropped to the bottle and hosted at /bottles/. Casamigos Reposado and Don Julio Reposado use Open Food Facts photos. Each has its source, author and licence in `app/src/data/hand-picked-photos.json` and docs/PRODUCT-PHOTOS.md. No brand website photos.
- [ ] **B18-2 Del Maguey Vida photo.** No free photo shows a label we can confirm is Vida, so it keeps the drawn bottle. Add one if a clear free photo turns up (Open Food Facts product 7503047936149 has no photo yet). Needs no one.
- [x] **B18-3 Real scene photos.** The AI-made welcome, My Bar and invite cover photos are replaced with real CC BY 2.0 photos from Wikimedia Commons: a warmly lit bottle cabinet and two hands toasting. The web invite covers and link preview card are redone from the same photos. lineup.jpg is deleted.
- [x] **B18-4 Photo credits.** Settings > Help > Photo credits opens the new public credits page (/credits/), naming every photographer and licence.

## Build 17 (December 6, 2026): the 3D bar
- [x] **B17-1 My Bar as a 3D back bar (Glen, December 6).** Every bottle is drawn in 3D: its real shape (62 best-selling brands have their own bottle shape, glass, cap and label colours; other bottles get the shape for their kind), real glass with reflections, and the liquid at its real level. Dark or painted glass shows a percentage instead. Walnut shelves with brass edges and warm LED light in front of a backlit onyx wall.
- [x] **B17-2 Top shelf first.** The priciest kinds stand on the top shelves and cheaper ones lower down. No prices are stored or shown.
- [x] **B17-3 Counts on the shelf.** 2 or 3 of the same bottle stand behind the open one, with "×2" or "×3" on the shelf. A beer or seltzer pack shows 1 in front and 3 behind, with how many are left.
- [x] **B17-4 Still easy to use.** Each bottle has a button over it, so taps and VoiceOver work as before. "Show as a list" brings back the flat shelf.
- [x] **B17-5 Party nudge.** "Have friends over" card on My Bar opens a new party. Party screens are unchanged.
- [ ] **B17-6 Exact bottle replicas.** Brand photos are copyrighted and free photos are label close-ups, so bottles are built from measured shapes, not scanned. Next step: use the owner's own bottle photo as the label. Needs no one; planned.

## Build 16 (December 6, 2026): encrypted storage, Siri, drinks library on the server
- [x] **B16-1 Encrypted bar database (round 3, item 48).** The bar, parties and friends on the phone are stored with SQLCipher (256-bit key made on the phone, kept in the iPhone keychain). Phones on an older build copy their plain database into the encrypted one once, then the plain file is deleted.
- [x] **B16-2 Secrets in the keychain.** The sign-in session, the vote key and party edit tokens moved from a plain file into the iPhone keychain. They move over by themselves on first use, so nobody is signed out.
- [x] **B16-3 Siri and Shortcuts (round 3, item 27).** "Scan a bottle in Drinkpicks", "Open my bar in Drinkpicks", "Add a bottle in Drinkpicks", "Show my restock list in Drinkpicks". Also in Spotlight, the Shortcuts app and the Action button. iOS 18 or later.
- [x] **B16-4 Drinks library on the server.** All 63,617 drinks are in Supabase (`drink_library`, read-only for the app, with `search_drinks` search). 40,152 barcodes are in `barcode_product`, so the server barcode lookup finds them. No prices. Reload with `node app/tools/upload-drink-library.mjs`. The offline copy stays in the app.

## Build 15 (December 6, 2026): forgot password and the household bar
- [x] **B15-1 Forgot password.** "Forgot password?" on sign-in sends a reset link. The link opens Drinkpicks on a "Choose a new password" screen, then My Bar. Tested live with a test account (deleted after).
- [x] **B15-2 Confirm link opens the app.** The sign-up confirm email now opens Drinkpicks and signs you in. "Send the confirm link again" shows when sign-in says the email is not confirmed. Old or used links show "Link did not work" with a way back.
- [x] **B15-3 Link bounce.** After saving a new password the app no longer jumps back to the password screen.
- [x] **B15-4 Household bar (round 3, item 34).** Settings, Household bar: start one or join with a 10-letter code or link. Everyone in it sees and updates the same bottles and levels. Prices and local photos stay on the phone that added them. Sample bottles are never shared. The later edit wins. Leaving keeps a copy of every bottle; the last one out removes the household from the server. Up to 8 people. Database tests: `supabase db query --linked -f supabase/tests/household_test.sql` (all rows must be true). Tested live: start, share, leave.
- [ ] **B15-5 Household bar with two phones.** Needs a second account. Test with Glen's brother once he is on TestFlight.

## Build 14 (December 6, 2026): world drinks library
- [x] **B14-1 World drinks library.** 63,618 drinks ship inside the app (6 MB, works offline): 29,800 beers, 18,200 wines, 1,800 whiskeys, 1,900 liqueurs, 1,200 ciders, 2,500 drinks without alcohol and every other kind, from 63 countries. 33,000 of them have barcodes (41,000 barcodes in all), so a scan finds them with no internet. Free, open sources only: the full Open Food Facts export (ODbL), Wikidata (CC0) and the Oregon list. Rebuild with `node app/tools/build-world-drinks.mjs`.
- [x] **B14-2 Scans use it.** Barcode: our catalog, then the world library on the phone, then the server and Open Food Facts live. Photo scan: label words are matched against the world library too.
- [x] **B14-3 No prices, ever.** Some shop listings had the price in the product name ("2,19 €"). Cut out in the library, the live lookups, the online search and the server. A test checks the library has no money amounts.
- [x] **B14-4 Server sync goes worldwide.** The daily Open Food Facts sync now takes new drinks from every country, not only the US.
- [x] **B14-5 Same bottle once.** Near-duplicate names are merged in the library and in search (B13-6).

## Build 13 (December 6, 2026): 15 persona test fixes
15 Drinkpicks personas tested against the real app logic (`app/__tests__/personas.test.ts`, 16 tests). Maya, Hannah and Priya were also run live in the Simulator.
- [x] **B13-1 Birth date boxes move forward.** Month jumps to day, day jumps to year. (Maya)
- [x] **B13-2 Search results show above the keyboard.** Add a bottle lifts the search box to the top when you tap it. (Maya)
- [x] **B13-3 Shelf filter shows only kinds you own.** No more Cognac or Whiskey chips with only vodka on the shelf. The row hides with one kind. (Maya)
- [x] **B13-4 Party guest line is honest.** "Planning for about 10 guests" until invites go out, not "10 guests invited". (Priya)
- [x] **B13-5 Web guest flow live test.** Done December 6 with a test host account (deleted after). Sam's RSVP, +1, what he brings, drink picks, registry vote, activity vote, poll vote and suggestion all reached the host. The 21+ gate and the get-the-app claim sheet work.
- [x] **B13-6 Same bottle three ways in search.** Fixed in build 14: one row per bottle ("Tito's Handmade Vodka").

## Build 12 (December 6, 2026): round 3 features and security
- [x] **B12-1 Face ID lock.** Settings > Privacy and security > App Lock. Covers the app in the app switcher; asks again after a minute away.
- [x] **B12-2 Invite links end.** A link works until 30 days after the party. The host sees the end date and can make a new link (the old one stops working).
- [x] **B12-3 Rate limits.** Report, feedback, link and sign-out actions have per-person limits on the server. Test: `supabase db query --linked -f supabase/tests/rate_limits_test.sql`.
- [x] **B12-4 GitHub scans.** Dependabot, CodeQL, gitleaks secret scan, npm audit and the tests run on every push.
- [x] **B12-5 Guest drink picks.** Guests tap what they like (beer, wine, cocktails, no alcohol and more) in the app and on the web invite. The host sees "What guests like".
- [x] **B12-6 Report and block.** Guests report an invite (app and web, no account). Hosts report or block a guest. The team's report queue shows both; Hide turns the link off or blocks the guest.
- [x] **B12-7 Shelves.** Each bottle can have a shelf (Bar cart, Kitchen, Fridge and your own). My Bar filters by shelf. New kinds: Mixer and Garnish. Opened mixers show in Use soon.
- [x] **B12-8 Tried out.** A list of drinks had at a bar or restaurant, with stars, notes and a wishlist heart.
- [x] **B12-9 Swap finder.** A recipe one bottle short suggests a bottle on your shelf that works instead.
- [x] **B12-10 Menu card.** A printable drink menu for the party. No prices. Mixers left off.
- [x] **B12-11 Thank-you notes.** Three tones, to everyone or one guest, naming what they brought.
- [x] **B12-12 Host badges and monthly recap.** Badges on Bar stats; none count drinking. A recap note at 6 PM on the 1st.
- [x] **B12-13 Privacy at a glance.** What is on the phone, in the account, who sees what, and the switches.
- [x] **B12-14 Add to Calendar.** On the party page for hosts and guests (the system sheet; no calendar access asked).
- [x] **B12-15 Reply reminder.** A guest who opened an invite but did not answer gets one reminder with Going, Maybe and Can't make it buttons. Part of party reminders.
- [x] **B12-16 Signed-in devices.** Settings lists every device on the account and signs out one or all. An alert shows when the account signs in somewhere new.

### Round 3 items not built (and why)
- [ ] **26 Invite rewards / Pro.** Needs the Paid Apps agreement in App Store Connect (Glen).
- [x] **34 Shared household bar.** Built in build 15 (B15-4).
- [x] **27 Siri, 48 encrypted storage.** Built in build 16.
- [ ] **31 Restock autopilot, 36 price history, 37 group pickup order.** Texas rules (TABC): no pricing or ordering of alcohol. Not built.
- [ ] **32 Partner store map, 50 photo screening.** Need paid services.
- [ ] **35 Apple Watch, 45 App Attest.** Need Apple Developer portal steps (Glen).
