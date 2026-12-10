# DRINKPICKS: FULL BUILD BRIEF FOR CLAUDE CODE

You are building **Drinkpicks**, an iPhone app, from an approved design. The owner is Glen, a UI/UX designer and data scientist in Richardson, Texas. Glen has dyslexia: when you talk to him, use short sentences, number every step, and put anything he must type in its own code block.

**First goal:** a working build of Drinkpicks installed on Glen's iPhone through **TestFlight (internal testing only)**. This is NOT an App Store release. Do not submit for App Store review.

**Definition of done for the first TestFlight build:**
1. Every feature you build works in the iOS Simulator, checked by you screen by screen.
2. Automated tests pass.
3. The app is configured for a TestFlight build.
4. You give Glen the exact steps only he can do (sign-ins and clicks), and he installs it on his phone.

Work through this brief in order. Keep going without asking unless a rule below says to stop.

---

## 0. Ground rules (read first, follow always)

**You may do without asking:** create and edit files inside the project folder, install npm packages into the project, run builds, tests and the Simulator, make local git commits, and fix your own bugs.

**Stop and ask Glen first before you:**
- install anything system-wide (Homebrew packages, CocoaPods globally, Maestro, Xcode components, a new Node version);
- create any account, project or paid resource anywhere (Expo, Supabase, Instacart, Google AI, Apple, RevenueCat, GitHub);
- spend money, start a trial, or turn on any paid plan;
- push code to GitHub or any remote;
- change anything in App Store Connect or the Apple Developer portal.

**Never do, even if asked:**
- submit the app for App Store review or external TestFlight review (that is Glen's decision, and his to do). One exception, decided by Glen on December 10, 2026: he told Claude three times, in his own words, to send version 1.0 (build 23) to App Review. That covers that one submission only; every later one needs Glen to ask again;
- type, ask for, store or print Glen's Apple ID password, 2FA codes or any password. When a command needs a sign-in, stop and tell Glen to run that command himself;
- hardcode an API key or secret in app code, or commit `.env` files;
- accept terms, agreements or contracts for Glen (Apple's Paid Apps agreement, Instacart's terms, and so on).

**Glen has asked you to use Linear (section 0.5).** Creating the Drinkpicks project, labels, milestones and tickets in his Linear workspace, and updating them, is allowed without asking. Don't create a new Linear workspace or team, and don't invite anyone.

**Texas alcohol rules are hard product rules (section 9). Do not build anything that breaks them, even if the prototype shows it.**

---

## 0.4 If this is a new session (resuming)

Progress depends on Glen's credits, not on time. If a session ends before everything is done, the next session picks up where the last one stopped:
1. Read this whole brief again.
2. Open the Linear project "Drinkpicks iOS app" (or `TICKETS.md` if Linear isn't used) and read the latest project update and ticket comments.
3. Check the code and git log match what Linear says is done.
4. Continue from the first open ticket in build order that does NOT have the **Needs Glen** label. Don't redo finished tickets and don't recreate the project or tickets.

---

## 0.5 Linear: plan and track the whole build

Glen wants this run like a real project. Linear is the source of truth for what's done, what's next and what needs him.

**Step A: check Linear responds.** Glen's Linear is already connected to Claude Code. Make one quick read call (for example, list teams) to confirm, then go on. If it fails, keep the tickets in a local `TICKETS.md` and tell Glen in one line.

**Step B: set up the project.** Find Glen's team (ask which one if there are several). Create a Linear project **"Drinkpicks iOS app"** with a one-paragraph description and these milestones, in order:
1. **M1: First TestFlight build** (project setup, design system, the 14 easy features, Simulator testing, TestFlight)
2. **M2: Every screen plus Picks AI** (demo AI mode) + second TestFlight build
3. **M3: Accounts, cloud sync and live AI** + third TestFlight build
4. **M4: Extra features** (widget, Siri, iMessage, gift helper, templates and the rest in section 11)
5. **M5: Needs a partner or a lawyer** (built behind switched-off flags)

Create labels: **Needs Glen** (red), **Claude can do** (green), **Design**, **AI**, **Backend**, **Testing**, **Release**, **Texas rules**.

**Step C: create every ticket before you write app code.** One ticket per unit of work, covering every section of this brief: setup, design system components, each screen, each feature, each AI function, each data table group, each test area, each TestFlight step, and every feature in M2 to M5 (section 11). Each ticket has a clear title, a short description, acceptance criteria as a checklist, the milestone, labels and a priority. In M1, order them so these come first:
- the 14 easy features: (1) 21+ check at sign-up, (2) My Bar with hand-added bottles, (3) Full/Half/Low/Empty status, (4) barcode scan, (5) public/private bar, (6) ratings and tasting notes, (7) wishlist, (8) weekend reminder, (9) shopping list from low and empty bottles, (10) restock links to Instacart/Uber Eats/DoorDash/Total Wine/Spec's, (11) share my bar link, (12) claim a bottle for a party, (13) chip-in links for non-alcohol costs, (14) cocktails you can make now;
- then Simulator testing and the first TestFlight build.

**Tickets that need Glen** get the **Needs Glen** label, are assigned to Glen, and say in plain words exactly what he must do and why. At least these:
- Confirm the bundle ID
- Make a free Expo account and sign in during the build
- Apple ID sign-in, certificates and upload (`npx testflight`)
- Add himself as an internal tester in App Store Connect and install from TestFlight
- Create a free Supabase project and share its URL and anon key
- Get a Gemini API key and set it as a Supabase secret
- Apply for an Instacart Developer Platform key
- Apply to affiliate programs (Total Wine, Instacart, Uber)
- Set up in-app purchase products and accept Apple's Paid Apps agreement
- Ask a Texas alcohol lawyer or TABC the two open questions (partner-store fee, chip-in rules)
- Talk to 10 home bar owners in Dallas–Fort Worth
- Decide when to submit for App Store review

**Step D: work the tickets.** Take the highest-priority ticket that does NOT need Glen. Move it to **In Progress**, build it, test it, then move it to **Done** with a short comment (what changed, how you tested it, the commit hash). If you hit something that needs Glen, comment on the ticket what you need, add the **Needs Glen** label, move to the next ticket, and keep going. Never sit waiting while other "Claude can do" tickets remain. If you find new work, create a ticket for it.

**Step E: keep Glen informed without flooding him.** When M1 is done, and whenever you've run out of work you can do without him, post one short summary (in this chat and as a Linear project update): what's done, what's next, and the list of **Needs Glen** tickets with one line each.

---

## 1. Inputs: where the design lives

The design is final and approved. Build it faithfully. Glen said the design is good enough to launch.

1. **Design kit folder** (Glen unzipped it next to this project as `design-kit/`):
   - `design-kit/prototype-screens/*.dc.html`: the 16 prototype screens. Each file is HTML with inline styles (exact colors, sizes, radii, spacing), `{{...}}` template slots, and a `class Component` script that holds the sample data and interaction logic. Read every file before you write UI code. Treat them as the pixel spec and the behavior spec.
   - `design-kit/prototype-screens/canvas.json`: screen order and grouping.
   - `design-kit/images/`: AI-generated bottle and shelf photos (no brand labels, safe to ship). `IMAGE-SOURCES.md` says which photo stands for which bottle.
   - `design-kit/COLORS.md`: the color tokens.
2. **Live prototype** (for Glen to compare against, and for you if you have a browser tool): https://claude.ai/artifact/CFcn74bqo99DsfVrJ5Aiak
3. **Figma (optional):** Glen has a Figma team named "Drinkpick". If a Figma MCP server is connected, you may look at it for reference, but **the prototype files above win** wherever they differ. If Figma is not connected, don't ask for it.

If anything in the prototype conflicts with section 9 (Texas rules), section 9 wins. The two known conflicts (Reorder checkout and Chip in) are already redesigned in section 6.

---

## 2. Stack (decided, do not re-debate)

- **Expo (latest stable SDK, currently SDK 58) + React Native + TypeScript**, using **Expo Router** for navigation.
- **EAS Build + EAS Submit** for the TestFlight build. Why: `npx testflight` (or `eas build --platform ios --auto-submit`) creates the signing certificate and provisioning profile, builds in the cloud and uploads to TestFlight in one command, so Glen doesn't have to fight Xcode signing. It also works even if Glen's Mac setup is incomplete.
- **Local-first data:** `expo-sqlite` (with a thin typed repository layer) so every feature works offline, even before the backend is connected.
- **Supabase (M3; goes live when Glen gives the project keys):** Auth, Postgres with Row Level Security, Storage, and Edge Functions. Edge Functions are where ALL AI and partner API keys live.
- **AI:** Google Gemini API (vision) called only from a Supabase Edge Function. Keep the model id in an environment variable `GEMINI_MODEL`; check Google's current docs for the right vision model. Write a provider interface so Claude (Anthropic) or another provider can be swapped in.
- **Libraries:** `expo-image`, `expo-camera` (photos and barcodes), `expo-image-picker`, `expo-haptics`, `expo-notifications` (local notifications only), `expo-linear-gradient`, `expo-blur`, `react-native-reanimated`, `react-native-gesture-handler`, `react-native-svg`, `@expo-google-fonts/dm-serif-display`, `@expo-google-fonts/inter`, `zustand` for state, `zod` for validating every AI response, `jest-expo` + `@testing-library/react-native` for tests.
- Run `npx expo-doctor` after setup and fix every warning.

---

## 3. Step 0: check the machine

Run these and report results in one short list:

```
sw_vers; uname -m; node -v; npm -v; xcodebuild -version; xcrun simctl list devices available | head -20; npx --yes eas-cli --version
```

- If Node is below the version the current Expo SDK requires (SDK 58 needs Node 22.13+, 24.3+ or 26+), stop and tell Glen how to update it. Don't install it yourself.
- If Xcode or a Simulator is missing: you cannot do Simulator testing. Tell Glen in one line, then continue with everything else and rely on automated tests plus his phone via TestFlight.
- If this is not a Mac at all: same as above. EAS builds in the cloud, so TestFlight still works.

---

## 4. Project setup

1. Create the app in `./app` with `npx create-expo-app@latest app --template` (TypeScript, Expo Router). Initialize git and commit.
2. `app.json` / `app.config.ts`:
   - name `Drinkpicks`, slug `drinkpicks`, scheme `drinkpicks`
   - `ios.bundleIdentifier`: `com.futuremk.drinkpicks` (Glen's company is FutureMK LLC). Ask Glen to confirm this one value before the first build, because it can't be changed once the app exists in App Store Connect.
   - `ios.buildNumber` "1", version "1.0.0", iPhone only (`supportsTablet: false`), portrait only
   - `ios.config.usesNonExemptEncryption: false` (standard HTTPS only), so TestFlight doesn't stop at "Missing Compliance"
   - `userInterfaceStyle: "dark"` (the app is dark only)
   - Permission strings in plain words: camera ("Drinkpicks uses the camera to scan your bottles and shelf."), photo library ("Choose a photo of your shelf so Picks AI can add your bottles."), notifications are requested in-app at the weekend-check step, not at launch.
3. `eas.json` with `development`, `preview` and `production` profiles. `production` must have `"distribution": "store"` and `"autoIncrement": true`.
4. App icon and splash: make a 1024×1024 PNG icon with no transparency: a brass (#C5A26B) bottle-shoulder outline whose fill line forms a mountain peak, on oxblood (#6B1A26) to ink (#140D0F). Splash: ink background with the same mark. Generate them with code (SVG rendered to PNG via a dev-only script), not with external services.
5. `.gitignore` includes `.env*`, `node_modules`, `ios/`, `android/` (we use prebuild on EAS).
6. Folder structure:
```
app/            Expo Router routes (tabs + stacks)
src/design/     tokens.ts, typography.ts, components/ (Button, Chip, Card, Segmented, BottleTile, ShelfRow, LiquidLine, PicksAILabel, Ring, Avatar, TabBar, Toast, Sheet)
src/data/       sqlite schema, migrations, repositories, seed.ts
src/features/   bar/, scan/, restock/, parties/, friends/, ai/, paywall/, settings/
src/lib/        ai-client.ts, links.ts (store hand-offs), notifications.ts, analytics.ts (no-op for now)
supabase/       migrations/, functions/ (M3)
__tests__/
```

---

## 5. Design system (exact)

**Feel:** a premium home bar at night. Dark walnut shelves lit low, oxblood and brass. One brand color, one metal accent, warm neutrals. **No neon, no colored glows, no purple "AI" color, no generic gradients.** It must feel designed, not "vibe coded".

**Colors (tokens.ts):**
| Token | Hex | Use |
|---|---|---|
| ink | #140D0F | screen background |
| deepInk | #0D0809 | photo stages, shelf backs |
| surface | #1E1416 | cards |
| raised | #2C1E21 | chips, inputs, card borders |
| line | #3A282C | hairlines |
| burgundy | #8C2A36 | primary buttons, center Scan tab |
| oxblood | #6B1A26 | brand surfaces, avatars |
| oxbloodDark | #4A1A22 | banner borders, tinted cards |
| brass | #C5A26B | icons, active labels, rings, outline buttons, selected chips |
| champagne | #E2CDA4 | Picks AI marks and highlights |
| cream | #F3EADF | main text, text on burgundy |
| mist | #BCADA3 | secondary text |
| dust | #8E7E77 | hints, captions, inactive tabs |
| wineRose | #D98F97 | low or empty stock |
| sage | #A9BBA5 | done, saved, delivered |
| tabBar | #100A0B | tab bar background, top border #2A1D20 |
| selectedChipText | #1C1012 | text on brass chips |
| chipText | #E6D9CC | unselected chip text |

**Type:** DM Serif Display (400) for screen titles and bottle names, like a label: 34/1.1 for screen titles, 40–46 for hero titles. Inter for everything else: H2 18/700, body 15–16, secondary 15/1.4 mist, captions 12–13. Support Dynamic Type up to at least XL without clipping.

**Components (match the prototype):**
- Card: surface, 1px raised border, radius 16.
- Primary button: burgundy, cream 16/700 text, min height 52, radius 26 (pill). Secondary: transparent, 1.5px brass border, brass 16/600 text.
- Chips: radius 999, raised background; selected = brass background with #1C1012 text.
- Segmented Full / Half / Low / Empty: selected Low or Empty uses wineRose, others brass.
- Picks AI label: champagne 13/700 sparkle icon + "Picks AI". Every AI-made suggestion carries it.
- Back link: chevron + label, 44pt min height.
- Tab bar: My Bar, Parties, **Scan** (center: 52pt burgundy circle raised 22pt above the bar, cream sparkle icon), Friends, Restock. Active = brass, inactive = dust, labels 12/600, 64pt min width, 48pt min height.
- **Signature element, the lit shelf:** bottle photos stand on a walnut shelf strip (10pt tall, vertical gradient #55202A → #2A1216, soft shadow, 1px cream 12% top highlight) over a back wall of #0F090A with a soft oxblood radial light from below (rgba(150,44,58,0.26)). Photos fade at the left and right edges with a horizontal mask (transparent → opaque at 14% → opaque at 86% → transparent).
- **Liquid line:** every bottle shows its real fill level as a vertical bar of liquid (brass, or wineRose when below 25%). Animate level changes with a gentle spring. Empty bottles show at 38% opacity, desaturated.
- Motion and feel: press scale 0.97; light haptic when a bottle is added; success haptic when a list gets fully covered; a soft "clink" sound on adding a bottle (respect the silent switch; make it a setting). Respect Reduce Motion.
- Accessibility: every tap target ≥ 44pt, VoiceOver labels on all icons and bottle tiles ("Rémy Martin 1738, cognac, 15 percent left, low"), contrast AA on all text.

---

## 6. Screens and features

Build each screen to match its prototype file. Use the sample data from each file's `Component` as **seed data** (a "Load sample bar" option in onboarding and Settings, so Glen can demo it), but real users start empty.

Routes (Expo Router):
```
/welcome  /(tabs)/bar  /(tabs)/parties  /(tabs)/scan  /(tabs)/friends  /(tabs)/restock
/bottle/[id]  /add-bottle  /weekend-check  /cocktails
/party/[id]  /party/[id]/claim/[itemId]  /party/[id]/extras  /party/past/[id]  /party/plan-ai
/friend/[id]  /wishlist  /settings  /paywall
```
Every route must also open from a deep link `drinkpicks://...` so you can test each screen in the Simulator with `xcrun simctl openurl booted drinkpicks://bottle/1`.

1. **Welcome** (`Welcome.dc.html`): hero "Drinkpicks", "The AI bar that keeps track for you.", three feature rows. Footer: primary "I'm 21 or older. Let's go", secondary "I already have an account", "Please drink responsibly." The app is unusable until the user confirms they are 21+ (store the confirmation and date). Then a 2-step setup: name, and "Start empty / Load sample bar / Snap my shelf".
2. **My Bar** (`Main.dc.html`): "Good evening, {name}", counts ("8 bottles · 1 low · 1 empty"), the lit shelf of bottle photos with liquid lines, category chips (All, Cognac, Whiskey, Tequila, Vodka, Champagne, Liqueur, plus any the user has), "Friends can see" badge when shared, Weekend bar check card, Picks AI run-out card (only when a prediction exists, section 7), tiles "Snap my shelf" and "What can I make?", "Refill soon" list with Restock buttons. Add button top right.
3. **Add a bottle** (`AddBottle.dc.html`): "Scan the label" (camera: barcode first, then label photo to AI), "Or search" (local catalog + Open Food Facts barcode lookup, results with photo, kind, Selected state), Size chips (750 ml, 1 L, 1.75 L, other), "Where did you buy it?" chips (Total Wine, Spec's, Other), optional price paid, "Add to My Bar". Manual entry must always work with no network.
4. **Bottle detail** (`Bottle.dc.html`): big photo with liquid line, name in serif, "Cognac · 750 ml", status, "How full is it?" Full/Half/Low/Empty (plus a fine slider), bought at, added date, "Friends can see it" toggle, "Restock this bottle", "Add to a party list". Add: star rating, tasting notes, Delete bottle (with confirm).
5. **Weekend bar check** (`WeekendCheck.dc.html`): every bottle with the 4-way segmented control. Footer: "{n} bottles are low", "Restock now", "Save my bar". Saving writes level history. Also offer "Snap one photo instead" (AI scan).
6. **Restock** (replaces the prototype's Reorder + Orders checkout; see section 9). Tab and screen:
   - "Your restock list": low and empty bottles auto-added, quantity steppers, add or remove items, "Already have it?" check against My Bar.
   - "Where to buy" cards, each a hand-off that leaves the app: **Instacart** (shopping-list link, section 8), **Uber Eats**, **DoorDash**, **Total Wine** (website search link for that bottle), **Spec's** (website search). Show the line "The store sells and delivers. Someone 21+ must show ID at the door."
   - No prices, totals, fees, tax or a "Place order" button inside Drinkpicks. Remove the prototype's "Demo only" checkout.
   - "Did it arrive?" history (from `Tracking.dc.html`): each hand-off is logged as "Sent to Instacart, Dec 4". Button "I got it. Add to My Bar" sets those bottles to Full and logs it.
7. **Friends** (`Friends.dc.html`): "Who can see my bar?" Public / Friends / Private (**default Private**), explanation line, groups (Family, Weekend crew), friends' bars list, "Add a friend" via share-sheet invite link. Until M3 sync is live, sample friends are clearly marked as samples.
8. **A friend's bar** (`FriendBar.dc.html`): their shelf with liquid lines, heart to add to your Wishlist, "See {name}'s past parties".
9. **Wishlist**: hearted bottles; feeds the host gift helper (M4).
10. **Parties** (`Parties.dc.html`): "Plan with AI" button, My party card with a covered-progress ring ("5 of 7 drinks covered"), I'm invited, Friends' past parties.
11. **Party page** (`PartyPlan.dc.html`): date block, title, time and place, guest avatars and RSVP counts, covered progress, tabs "Drink list" and "Suggestions" (guests suggest drinks, ▲ vote, host taps Add), "Only guests can see this list" toggle, "Copy drinks from a past party", footer "Send the list to friends" (iOS share sheet with an invite text and link). Each drink line shows one of: From your bar, {Name} is bringing it, {Name} is gifting it, or **Needs someone** with a "Claim it" button. Replace the prototype's "$40 of $65 raised" lines: no money is pooled for alcohol.
12. **Claim or gift a bottle** (replaces `Chipin.dc.html` for drinks): bottle photo and name, "For {party}". Two choices: "I'll bring it" (marks claimed by me) and "Send it as a gift" (opens the Restock hand-off for that one bottle, delivered to the host's address by the store; the host shows ID at the door). Keep the prototype's ring visual and "Who's covering it" list.
13. **Chip in for extras** (`/party/[id]/extras`, reuses the Chipin visual): only for non-alcohol costs (food, ice, mixers, cups, venue). Host sets items and amounts and their Venmo or Cash App handle. Guests tap "Pay {host} on Venmo" / "Cash App" (opens that app via its public link). Drinkpicks only tracks who said they paid; the host confirms. A visible note: "Chip in is for food and supplies. Drinks are claimed or gifted, not paid for here."
14. **Past party** (`PastParty.dc.html`): what they served with quantities and "Went fast" tags, "Use this list for my party".
15. **AI shelf scan** (`AIScan.dc.html`, the Scan tab): camera with a frame guide ("Fit the whole shelf in the frame"), shutter, or pick from library. Thinking state "Reading labels and fill levels…". Result: the photo with numbered brass tags over each found bottle, list "Found {n} bottles" with name, "About 15% full · running low", confidence chip **Sure** (sage) or **Check** (champagne) with 2–3 alternative names to choose from, edit any row, then "Add all {n} to My Bar" (updates existing bottles instead of duplicating). Fill levels are suggestions the user confirms with one tap.
16. **What can I make?** (`Cocktails.dc.html`): "Picked from the {n} bottles in your bar", filter chips All / Ready now / Need 1 thing, a Picks AI tip card, drink rows with time, ingredients, status ("You have everything" in sage, or the missing item in wineRose with "Add to restock list"). **Include mocktails** and a "No alcohol" filter. "Ask Picks AI" text field (section 7).
17. **AI party planner** (`PartyAI.dc.html`): guests stepper ("Including you"), vibe chips (Chill, Game night, Birthday, Fancy dinner), budget chips ($100, $200, $300+), "Build my drink list", thinking state, result list with quantities and Have / Buy tags, "About ${cost} to buy" (an estimate, labeled as one), "Use this list" creates the party drink list. Always include water, a non-alcoholic option, and ice.
18. **Settings**: name, 21+ confirmation date, weekend check day and time (default Thursday 6 PM), sound and haptics, "Load sample bar", "How Picks AI uses your photos" (photos are sent to Google's Gemini API to read labels; nothing else is shared), Export my data (JSON), Delete all my data, Privacy, "Please drink responsibly" with a ride-home tip.
19. **Pro paywall** (`/paywall`, designed in the same style): Drinkpicks Pro $3.99/month or $29.99/year (unlimited AI scans, fill guesses, run-out warnings, AI party planner), Party Pass $4.99 per big party. **Purchases are OFF**: in TestFlight builds every feature is unlocked and the buttons say "Coming soon". StoreKit is coded in M4 behind one flag that stays off. Don't create products in App Store Connect.
20. **Weekend reminder:** local notification on the chosen day and time: "Weekend bar check: snap one photo or tap what ran low." Skip it if the bar was updated in the last 3 days. Ask for notification permission only when the user turns it on. Never send "drink now" style messages.

Empty states, loading states and error states must be designed for every screen in the same style (e.g. empty My Bar: the shelf with no bottles and "Snap your shelf to fill it").

---

## 7. AI features (Picks AI)

All AI calls go: app → `src/lib/ai-client.ts` → Supabase Edge Function → Gemini. The key never ships in the app.

**Until Glen provides keys, run in "demo AI" mode:** `ai-client.ts` returns realistic canned responses (built from the prototype data) after a short delay, and the UI shows a small "Demo AI" tag. Everything must be testable in demo mode. When `EXPO_PUBLIC_SUPABASE_URL` and the function are present, it switches to live mode automatically.

Edge Functions (TypeScript, Deno) in `supabase/functions/`:
1. **`scan-shelf`**: input JPEG (resize on device to max 1600px, strip EXIF/location). Output, validated with zod:
   `{ bottles: [{ name, brand, category, sizeMl|null, fillEstimate 0..1, fillBucket: "full"|"half"|"low"|"empty", confidence 0..1, box: {x,y,w,h} normalized 0..1, alternatives: string[] }] }`.
   Prompt the model to return JSON only, to list every visible bottle left to right, to say when it is unsure instead of guessing, and to estimate fill level from the visible liquid line. Confidence below 0.75 shows **Check**.
2. **`scan-label`**: one bottle photo → same bottle object. Used by Add a bottle.
3. **`ask-bar`**: question + compact inventory → short answer, optional suggested drinks, optional restock items.
4. **`plan-party`**: guests, vibe, budget, inventory → drink list with quantities and have/buy, using serving math (a 750 ml bottle ≈ 16 pours of 1.5 oz; plan about 1 drink per guest per hour for the first hours, less after), always adding water, ice and a non-alcoholic option.
5. **`suggest-drinks`**: inventory → creative ideas beyond the local recipe list.

**Local logic, not AI:**
- **Cocktail matcher:** ship a local JSON of at least 80 classic cocktails and 20 mocktails (name, ingredients with spirit category, steps, time, glass). Match by category so "Hennessy VS" counts as cognac. Works offline.
- **Run-out warning:** from level history, compute a per-bottle use rate (needs at least 3 readings over 7+ days). Show "Your {bottle} runs out in about {n} days" only when that is before a planned party or within 7 days, with "Restock" and "Not now". Never phrase it as encouragement to drink.

**AI safety rules (put them in every system prompt):** never encourage drinking more or drinking now; no content for anyone under 21; suggest water and non-alcoholic options at parties; no medical advice; no brand favoritism or paid placement; keep answers short.

**Usage limits:** free users get 3 shelf scans a month (counted server-side once M3 is live). In TestFlight builds, no limits.

---

## 8. Ordering hand-offs (`src/lib/links.ts`)

Drinkpicks never sells, prices or checks out alcohol. It hands the list to a licensed seller.
- **Instacart:** Edge Function `instacart-list` calls the Instacart Developer Platform "Create shopping list page" API (see docs.instacart.com/developer_platform_api) with the restock items and returns the link; the app opens it. Key: `INSTACART_API_KEY` as a Supabase secret. **Until Glen has a key**, open an Instacart search URL for the first item and show "Full list link coming soon".
- **Uber Eats, DoorDash:** open their apps or websites with a search for the bottle name (use Linking.canOpenURL, fall back to web).
- **Total Wine:** website search URL for the bottle (affiliate tag comes from a config value `TOTALWINE_AFFILIATE_ID`, empty until Glen joins the program).
- **Spec's:** website search URL.
- Log every hand-off locally (store, items, time) for the "Did it arrive?" list.

---

## 9. Texas / TABC product rules (hard rules)

1. Drinkpicks **never sells alcohol, never takes payment for alcohol, and never buys alcohol for a user.** Checkout always happens at the licensed store or delivery app.
2. **No pooled cash for alcohol.** Guests claim a bottle (bring it) or gift it through a store. Chip in money is only for food, ice, mixers, cups and the venue, and Drinkpicks never holds that money (Venmo or Cash App links only).
3. **No alcohol coupons, discounts, rebates or "deal" badges.** No paid placement favoring one store.
4. Every user confirms they are 21 or older before using the app. ID is checked by the store at delivery.
5. No notifications or copy that push drinking more or now. Keep "Please drink responsibly" and a ride-home tip.
6. Privacy: say plainly that shelf photos go to Google for reading; offer data export and delete; never sell personal data.
These follow Glen's research notes; they are product guardrails, not legal advice.

---

## 10. Data model

**Local SQLite, mirrored in Supabase Postgres (M3) with RLS so users only read their own rows plus what friends are allowed to see:**
- `profile` (id, name, age_confirmed_at, weekend_check_day, weekend_check_time, sound_on, visibility default 'private')
- `catalog_bottle` (id, name, brand, category, default_size_ml, barcode, image)
- `bar_item` (id, catalog_id|null, name, category, size_ml, level 0..1, status, bought_at_store, price_paid|null, image_uri, rating|null, notes, visible_to_friends, added_at, updated_at, deleted_at)
- `level_reading` (id, bar_item_id, level, source 'tap'|'scan'|'restock', created_at)
- `wishlist_item` (id, name, category, from_friend_id|null, created_at)
- `friend`, `friend_group`, `friend_group_member`
- `party` (id, title, date_time, place, host_id, guests_only_list, created_at)
- `party_guest` (id, party_id, name, rsvp)
- `party_item` (id, party_id, name, qty, source 'from_bar'|'claimed'|'gifted'|'needed', claimed_by)
- `party_suggestion` (id, party_id, name, suggested_by, votes)
- `party_extra` (id, party_id, label, amount, payee_handle, payee_app 'venmo'|'cashapp', paid_by_json)
- `restock_list_item` (id, bar_item_id|null, name, qty)
- `handoff_log` (id, store, items_json, created_at, received_at|null)
- `scan_log` (id, created_at, bottles_found, mode 'demo'|'live')
Write migrations with versions. Add repository functions with unit tests.

---

## 11. Build order: one continuous run

Glen wants the whole app built in one continuous run, feature after feature, in this order. There is no time limit and no deadline: keep building until every ticket you can do without Glen is done. Don't stop between milestones and don't wait for him while any "Claude can do" ticket is open. When a milestone is ready for a TestFlight build, prepare it, give Glen the build command, and keep working on the next tickets while he runs it.

**M1: first TestFlight build (start here, so Glen has the app on his phone first)**
1. Project setup, design system, tab bar, My Bar with the lit shelf and liquid lines (get the signature look right first).
2. Welcome and 21+ gate; Add bottle (manual + barcode); Bottle detail with status, rating and notes; Weekend check and the reminder.
3. Restock list, hand-off links and "Did it arrive?".
4. Public/private bar setting and share-my-bar link; wishlist.
5. Party page with claim a bottle and chip-in links for extras; What can I make (local matcher).
6. Polish against the prototype files, section 12 testing for these features, then section 13 (first TestFlight build).

**M2: every screen plus Picks AI (demo AI mode) → TestFlight build 2**
7. AI shelf scan (camera, library), AI party planner, Ask Picks AI, run-out warnings.
8. Parties tab, suggestions and votes, gift a bottle, past parties.
9. Friends, groups, friend's bar.
10. Settings, paywall ("Coming soon"), sample data.
11. Full section 12 checklist, then a new build (`eas build --platform ios --profile production --auto-submit`, with Glen's yes). TestFlight gets it automatically.

**M3: accounts, cloud sync and live AI → TestFlight build 3**
12. Write all of it now: Supabase schema and migrations with RLS, Sign in with Apple and email, sync engine (local-first, then push/pull), real friends and groups, party invite links with a small guest web page (RSVP, suggest, vote, claim without the app), Edge Functions for every AI feature and the Instacart list, server-side scan limits. Test against mocks.
13. It goes live as soon as Glen creates a free Supabase project and gives you the URL and anon key (a **Needs Glen** ticket). With his yes, use the Supabase MCP or CLI to apply migrations and deploy functions; he sets the secret keys himself.

**M4: the extra features (build them all in this run)**
14. Home screen widget ("2 bottles low", next party countdown); "Do I already have it?" through Siri, Shortcuts and Spotlight (App Intents); voice add; iMessage app to claim bottles in a group chat; host gift helper (uses friends' wishlists); party templates (birthday, Thanksgiving, game day); batch calculator (scale a cocktail for 20); non-alcoholic shelf and a "not drinking" guest option; food pairing; ride-home reminder with an Uber link; tasting-night score cards; hunt list for rare bottles; party-day Live Activity countdown; bar value and insurance export (CSV/PDF); badges and "Bar Wrapped" (your year in drinks); shareable bar card image; activity feed. Use Expo config plugins for native targets (widget, iMessage, App Intents).
15. StoreKit purchases for Pro and Party Pass, fully coded behind one flag that stays OFF. Switching it on is a **Needs Glen** ticket (he creates the products and accepts Apple's agreements himself).

**M5: needs a partner or a lawyer first**
16. Build the screens and code behind feature flags that stay OFF, and mark each ticket **Needs Glen**: one-tap ordering through a partner Dallas store, price comparison across stores, splitting a store payment between guests (each guest pays the store), bartender booking.

At the end of every milestone, run the section 12 checklist for what changed, update Linear, and post the short summary from section 0.5 Step E.

## 12. Test everything in the Simulator before any TestFlight build

The free EAS plan has a small monthly build allowance, so a TestFlight build should only happen after everything passes here.

1. **Automated tests** (`npm test`): repositories, run-out math, cocktail matcher, party serving math, zod schemas for every AI response (including bad and partial JSON), link builders, Texas rules (unit tests asserting no price, checkout or pooled-alcohol-payment UI exists on restock, claim and extras screens). TypeScript strict with zero errors; ESLint clean.
2. **Run on the Simulator:** `npx expo run:ios` (a development build; Expo Go may not support the newest SDK yet). Use an iPhone 16-class simulator and also a small one (iPhone SE size) to check layouts.
3. **Walk every screen** with deep links (`xcrun simctl openurl booted drinkpicks://...`) and take a screenshot of each (`xcrun simctl io booted screenshot screens/<name>.png`). Look at each screenshot next to its prototype file and fix differences in color, spacing, type and layout.
4. **Feature checklist**, each must pass, and you report it as a table (feature, how tested, result):
   - 21+ gate blocks the app until confirmed; persists after restart
   - Load sample bar; start empty; empty states look right
   - Add bottle by search and by manual entry; barcode path handles "not found"
   - Change fill level on detail and in weekend check; liquid line animates; counts update; level history saved
   - Restock list auto-fills from low/empty; quantities; every hand-off opens the right URL; "I got it" refills bottles
   - AI scan in demo mode with a library photo (load `design-kit/images/shelf-hero.jpg` into the Simulator with `xcrun simctl addmedia booted ...`); Check chips resolve; "Add all" updates without duplicates
   - What can I make: filters, mocktails, missing item goes to restock list
   - AI party planner builds a list; "Use this list" creates a party
   - Party: suggestions, votes, claim, gift hand-off, extras with Venmo/Cash App links, share sheet
   - Friends: visibility default Private; toggles; friend's bar heart → wishlist
   - Weekend reminder schedules on the chosen day; skips when recently updated
   - Settings: export JSON, delete all data, sound toggle
   - Paywall shows "Coming soon", nothing can be bought
   - App restarts with all data intact; no crash with airplane mode on
   - VoiceOver labels present on tab bar, bottle tiles and all icon buttons; Dynamic Type XL doesn't clip
5. Fix every failure and re-run until the whole checklist passes. Commit after each fixed area.
6. If Simulator testing is impossible on this machine (section 3), say so and list which items were covered by automated tests only.

---

## 13. TestFlight: prepare, then hand over to Glen

**You prepare:**
1. `app.json`/`app.config.ts` and `eas.json` as in section 4; version 1.0.0, build number auto-increments.
2. A release-mode check: `npx expo export --platform ios` succeeds; `npx expo-doctor` clean.
3. A `WHAT_TO_TEST.md` with 6–8 short lines Glen can paste into TestFlight's "What to Test".
4. Commit everything.

**Then STOP and give Glen these steps, numbered, in plain words (he does them himself):**

Before the first build (one time):
1. Make sure the **TestFlight** app is installed on your iPhone (free, from the App Store).
2. Make a free account at **expo.dev** if you don't have one. (You do this yourself.)
3. Confirm the bundle ID `com.futuremk.drinkpicks` or tell me the one you want.

Build and upload (in a separate Terminal window, inside the `app` folder):
4. Run:
```
npx testflight
```
   (If that is not available, run `npx eas-cli@latest build --platform ios --profile production --auto-submit`.)
5. When asked, sign in to **Expo** with your Expo account.
6. When asked, sign in with your **Apple ID** (the one on your Apple Developer account) and enter the 2-factor code on your phone. Choose your team if asked.
7. When asked to generate a **Distribution Certificate** and **Provisioning Profile**, choose **Yes** (let EAS handle it).
8. If asked to create the app in App Store Connect, say **Yes**. If the name "Drinkpicks" is taken, use "Drinkpicks: Home Bar".
9. Wait for the build to finish and for Apple's email saying the build is ready.

Put it on your phone:
10. Open **appstoreconnect.apple.com** → My Apps → Drinkpicks → **TestFlight** tab.
11. If the build says **Missing Compliance**, click it and answer that the app uses no non-exempt encryption (it is already set in the app, so this usually won't show).
12. Under **Internal Testing**, click **+**, make a group called "Me", add yourself (and anyone on your team), and add the build to the group.
13. On your iPhone, open the TestFlight invite email or the TestFlight app, tap **Install**, then open Drinkpicks.

**After Glen installs it:** ask him to try the checklist in `WHAT_TO_TEST.md` and send screenshots of anything off. For each new build, he only repeats step 4 (or you run `eas build --platform ios --profile production --auto-submit` if he is already signed in and says yes).

Do not submit to App Store review. Do not add external testers. Those are Glen's decisions.

---

## 14. Secrets and config

- `.env` (never committed): `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` (public by design, safe in the app). Provide `.env.example` with empty values.
- Supabase secrets (server only, set by Glen with `supabase secrets set`, you give him the command with placeholders): `GEMINI_API_KEY`, `GEMINI_MODEL`, `INSTACART_API_KEY`.
- EAS: production env values set with `eas env` only for the two public Supabase values.
- When Glen pastes a key into the chat, put it only in the right ignored file or secret store and never echo it back.

---

## 15. How to report back to Glen

At the end of each milestone, send one short report:
1. First line: done or not, and what he needs to do next.
2. The feature checklist table from section 12.
3. The numbered TestFlight steps from section 13.
4. What is in demo mode and what keys would switch it to live.
5. Anything you changed from the prototype and why (expected: Restock hand-off instead of checkout, Claim/Gift instead of pooled money, Restock tab label).
Keep sentences short. No jargon without a plain explanation.

Start now with section 3.
