# DRINKPICKS FOLLOW-UP 1 (FIRST UPDATE): EVERY DRINK CATEGORY, BEER PACKS + PARTY SCAN

This is the next feature brief for **Drinkpicks**. It comes after the main build brief, `design-kit/CLAUDE-CODE-PROMPT.md`. Glen has dyslexia: when you talk to him, use short sentences, number every step, and put anything he must type in its own code block.

**What this adds, in Glen's words:** "When a new user signs in, they can go to their bar... add drinks to their bar by just scanning the drinks. They can add beer, liquor, wine, any drink." "You only see the categories that you've added to your bar. And if you want to add a new category, it's just a simple scan a bottle." "If I go to a party and I like this drink, I can just scan it and add it... Then I'll get a reminder to buy it." "If I'm to scan a beer carton... with 12 packs, 24 packs, or six packs... it can also update me the amount of beers that are left... I've drank three beers and it updates it."

So there are three features:
1. **Every drink category** (spirits, wine, beer, cider, seltzer, ready-to-drink, non-alcoholic, mixers). My Bar only shows chips for categories the user actually has. Scanning or adding a bottle of a new kind makes its chip appear.
2. **Packs and cans with a count** (6, 12, 24 packs and more): scan the carton, see how many are left, and tap "Had 3" to update it.
3. **Party scan ("Seen it, want it")**: at a party, scan a bottle you like, save it to your buy list, and get a reminder to buy it.

**This is the first update after launch.** Glen wants Drinkpicks out this weekend. The first TestFlight build (M1) goes up as planned; this brief goes into the very next build, so it ships as the first update.

---

## 0. Before you start

### 0.1 GitHub first (Glen asked for this)

Glen wants all the code on GitHub, so any developer or any other tool can pick up where this left off. This changes one rule of the main brief: **pushing to Glen's own Drinkpicks repo is now allowed without asking**, after the setup below. Pushing anywhere else still needs his yes.

1. **Ask Glen for the repo link.** He creates the empty repo himself on github.com (the name was said on a voice call, so don't guess it). Ask in one line: "Paste the link to the empty GitHub repo you made for Drinkpicks." Never create a repo, an organization or an account for him. While you wait, keep working on tickets; do the push once he answers.
2. **Sign-in is Glen's.** Check with `gh auth status` or `git ls-remote <repo link>`. If it isn't signed in, give him this to run himself, and wait (never ask for or type his password or a token):
```
gh auth login
```
3. **Before the first push, check for secrets.** `.gitignore` must cover `.env*`, `*.p8`, `*.p12`, `*.mobileprovision`, `credentials.json`, `google-services*`, `GoogleService-Info.plist`, `node_modules`, `ios/`, `android/`, `.expo/`. Search the whole git history for keys (`git log -p | grep -iE "api[_-]?key|secret|BEGIN PRIVATE KEY|sk-|AIza"`). If anything real turns up, stop and tell Glen before you push; don't rewrite history without his yes.
4. **Connect and push:** `git remote add origin <repo link>`, then push `main` with all existing commits (and tags if any). Read the remote back (`git ls-remote origin`) to confirm.
5. **From now on:** after every finished ticket, commit with a clear message that names the ticket (e.g. `F1-2: beer packs with Had 1/2/3 and undo`) and push. Never force-push to `main`.
6. **Keep it easy to pick up:** add or update `README.md` with what Drinkpicks is, how to run it (`npm install`, `npx expo run:ios`), where the briefs live (`design-kit/`), where tickets live (Linear, `tickets.md` and the Linear documents), and the rules any developer must keep (Texas rules, no secrets in git). Add `.env.example` with empty values. Keep `tickets.md` current in every push.
7. This is ticket 0 in section 6 (**Needs Glen** until he pastes the link).

### 0.2 Brief and code

1. **Save this brief** in the project as `design-kit/FOLLOW-UP-1-CATEGORIES-AND-PARTY-SCAN.md` (create the file if Glen pasted it into the chat), and commit it. A later session reads it from there.
2. **Read `design-kit/CLAUDE-CODE-PROMPT.md` again.** Its rules still hold here, unchanged except for the GitHub change in 0.1: section 0 (ground rules: what you may do, what needs Glen's yes, what you never do), section 0.4 (resuming), section 9 (Texas / TABC rules), section 14 (secrets), section 15 (how to report). The design system in section 5 and the stack in section 2 still apply. Don't add new libraries unless this brief names them.
3. **Read the code** before you change it: `src/data/` (schema, migrations, repositories, seed), `src/features/bar/`, `src/features/scan/`, `src/features/restock/`, `src/features/parties/`, `src/features/friends/`, `src/lib/notifications.ts`, `src/lib/ai-client.ts`, `supabase/functions/scan-shelf` and `scan-label`, and the cocktail JSON. Build on what is there. Don't rebuild finished screens.
4. **When to build this:** finish M1 and its first TestFlight build step first. As soon as that build is uploaded (or handed to Glen to run), start this brief **before the rest of M2**, so the next build carries these features. If M1 isn't done yet when Glen pastes this, finish M1 first; don't stop halfway through it. After F1 is done, go back to M2 and the rest of the main brief.
5. **App Store:** submitting for App Store review stays Glen's decision and his to do (main brief section 0). For this update you prepare everything: bump the version to the next minor version (e.g. 1.0.0 → 1.1.0) if 1.0.0 has already been submitted, otherwise keep the version and let the build number go up; write `WHATS_NEW.md` with 3–5 short lines for the App Store "What's New" box; update `WHAT_TO_TEST.md` for TestFlight.

---

## 0.5 Linear

Linear is still the source of truth.

1. Open the Linear project **"Drinkpicks iOS app"**. Don't create a new project, team or workspace, and don't upgrade the Linear plan.
2. Create one new milestone: **"F1: Categories, packs and party scan (first update)"**, placed right after M1.
3. **Check for duplicates first:** search the project and the local `tickets.md` for these titles before creating them. If a session already made them, use those.
4. **Linear's free workspace hit its issue limit during the first build (39 issues).** Use the same pattern as the first build:
   - Try to create each ticket in section 6 as a Linear issue. Closing finished tickets does not free space, so expect this to fail.
   - Every ticket that Linear won't take goes in the local `tickets.md`, under a heading **"F1: first update"**, in the same format as the other overflow tickets there (title, description, acceptance checklist, labels, priority, status).
   - Mirror that F1 section as a Linear document in the project, titled **"F1 tickets (first update)"**. Update the document whenever a ticket's status changes, in the same commit step as `tickets.md`.
5. Each ticket has a short description, acceptance criteria as a checklist, the milestone, labels (**Claude can do**, **Needs Glen**, **Design**, **AI**, **Backend**, **Testing**, **Release**, **Texas rules**) and a priority.
6. Work them as before: highest-priority ticket without **Needs Glen** → In Progress → build → test → Done with a short comment (what changed, how you tested, commit hash). If something needs Glen, note what you need, add **Needs Glen**, move on. Never sit waiting while a "Claude can do" ticket is open.
7. There are **no time frames** in this brief. Build in order until every ticket you can do is done.
8. **Resuming:** if a session ends, Glen starts a new one and pastes this brief again. Read Linear, `tickets.md` and the "F1 tickets (first update)" document, find the first open F1 ticket without **Needs Glen**, and continue. Don't recreate tickets.

---

## 1. The category list

This list comes from how Total Wine groups its store (its site map, liquor guide and non-alcoholic pages, read Dec 4, 2026). Spec's site only showed its spirits list (bourbon, gin, rum, tequila, vodka), which this list covers. **Left out on purpose:** THC-infused drinks, cigars, gift cards, glassware, and anything about deals.

Three levels:
- **Group** (7): used to organize the picker.
- **Category** (the chip on My Bar).
- **Style** (optional detail on a bottle, shown on Bottle detail and used for search and cocktails).

| Group | Category (chip) | Styles (optional) | Tracked by |
|---|---|---|---|
| Spirits | Bourbon | Small batch, Single barrel, Bottled in bond, Wheated | level |
| Spirits | Whiskey | Rye, American, Tennessee, Irish, Canadian, Japanese, White / moonshine | level |
| Spirits | Scotch | Single malt, Blended, Blended malt | level |
| Spirits | Cognac | VS, VSOP, XO | level |
| Spirits | Brandy | Armagnac, Calvados, American brandy, Pisco, Grappa | level |
| Spirits | Tequila | Blanco, Reposado, Añejo, Extra añejo, Cristalino, Flavored | level |
| Spirits | Mezcal | Joven, Reposado, Añejo | level |
| Spirits | Vodka | Unflavored, Flavored | level |
| Spirits | Gin | London dry, American, Sloe, Flavored | level |
| Spirits | Rum | Silver, Gold, Dark, Aged, Spiced, Flavored | level |
| Spirits | Liqueur | Coffee, Cream, Orange / triple sec, Herbal, Nut / amaretto, Fruit / schnapps, Chocolate, Aperitif / amaro | level |
| Wine | Red wine | Cabernet Sauvignon, Pinot Noir, Merlot, Malbec, Syrah / Shiraz, Zinfandel, Tempranillo, Red blend, Other | level |
| Wine | White wine | Chardonnay, Sauvignon Blanc, Pinot Grigio, Riesling, Moscato, Other | level |
| Wine | Rosé | Dry, Sweet, Sparkling | level |
| Wine | Champagne & sparkling | Champagne, Prosecco, Cava, Crémant, Sparkling red, Other | level |
| Wine | Dessert & fortified | Port, Sherry, Madeira, Marsala, Ice wine, Other | level |
| Wine | Sake & plum wine | Sake, Plum wine | level |
| Wine | Fruit wine & sangria | Fruit wine, Sangria, Mead | level |
| Beer | Lager & pilsner | Light lager, American lager, Pilsner, Mexican lager, Märzen / Oktoberfest, Bock, Dark lager | count |
| Beer | IPA & pale ale | IPA, Hazy IPA, Pale ale, Double IPA | count |
| Beer | Stout & porter | Dry stout, Milk stout, Imperial stout, Porter | count |
| Beer | Wheat & other ales | Wheat / hefeweizen, Blonde, Amber, Brown, Belgian, Sour, Other | count |
| Cider & seltzer | Hard cider | Apple, Pear, Rosé, Other | count |
| Cider & seltzer | Hard seltzer | (none) | count |
| Ready to drink | Canned cocktails | Vodka, Tequila, Whiskey, Rum, Gin, Wine-based, Malt-based | count |
| Non-alcoholic | Zero-proof spirits | (none) | level |
| Non-alcoholic | NA beer | (none) | count |
| Non-alcoholic | NA wine & sparkling | (none) | level |
| Non-alcoholic | Mocktails | Canned, Mix | count |
| Mixers & extras | Mixers | Tonic, Club soda, Ginger beer, Soda, Juice, Cocktail mix, Syrup, Bitters, Other | count or level (bitters and syrups: level) |
| (any) | Other | free text | level |

**Rules for the list:**
1. Put it in `src/data/categories.ts` as typed data: `{ id, label, group, styles[], trackBy: 'level' | 'count', isAlcoholic, cocktailFamily, defaultSizes[], matchTerms[] }`. `matchTerms` are words the AI, barcode lookup and search use to map a product to a category (e.g. Lager: "lager, pilsner, pils, helles, light beer").
2. **`cocktailFamily`** lets the cocktail matcher treat Bourbon, Scotch and Whiskey as whiskey, Cognac as brandy, and so on. A Hennessy VS still counts as cognac and as brandy.
3. **Sizes per category** (the Size chips on Add a bottle): spirits 50 ml, 375 ml, 750 ml, 1 L, 1.75 L; wine 375 ml, 750 ml, 1.5 L, 3 L box; beer / cider / seltzer / canned cocktails / NA beer: 12 oz, 16 oz, 19.2 oz plus pack size 1, 4, 6, 12, 15, 24, 30; mixers: by the bottle or by the pack. Always an "Other" choice.
4. **Category icons:** simple brass line icons in the existing style (bottle shapes: spirit, wine, can, pack, mixer). No colored icons per category.
5. Keep "Other" so nothing ever blocks a user. A user can type their own category name under Other; it shows as its own chip.

---

## 2. My Bar: only show what the user has

1. **Chips are built from the user's own bar**, not a fixed list. Show "All", then one chip per category that has at least one bottle (Empty bottles still count; deleted ones don't). Order: most bottles first, then the order in section 1.
2. **A new category appears by itself.** When a bottle of a new category is added (by barcode, label scan, shelf scan, search, or by hand), the chip appears with a gentle slide-in, a light haptic, and a toast: "New shelf: Beer". Respect Reduce Motion.
3. When the last bottle of a category is deleted, its chip goes away. If that chip was selected, switch to All.
4. **Header counts** use the right words: "8 bottles · 2 packs · 1 low". Packs and cans are counted as packs, not bottles.
5. **Grouped view (optional toggle, default off):** "By type" shows the shelf in sections by group (Spirits, Wine, Beer...). Only groups the user has.
6. Use the same "only what you have" chips on **Weekend bar check, Restock, A friend's bar** (built from that friend's visible bottles) and the **Wishlist**.
7. **Empty bar** keeps its empty state, plus a line: "Scan any drink: liquor, wine, beer or mixers."

---

## 3. Packs and cans with a count

Fill level doesn't make sense for a 12-pack. Categories with `trackBy: 'count'` track how many are left.

1. **Scanning a carton:** a barcode or label scan of a carton reads the pack size and container. Pack sizes: 4, 6, 8, 12, 15, 18, 20, 24, 30, 36, or other. Container: can or bottle. The AI (`scan-label`, `scan-shelf`) returns `packSize`, `container` ('can' | 'bottle') and `unitSizeOz`; the barcode map gets them from the product's quantity text when it can (e.g. "12 x 12 fl oz"). The result card shows **"12-pack of 12 oz cans"** with chips to fix it. A new pack starts with all of them left.
2. **Same beer, more packs:** scanning or adding the same beer again asks "Add to your Lone Star?" and adds the new pack's count to what's left (e.g. 5 left + a 12-pack = 17 left), instead of making a second item.
3. **"Had some" quick update:** on Bottle detail and as a long-press action on the shelf tile, a row of chips **"Had 1" "Had 2" "Had 3" "Other"**. One tap takes that many off and shows an Undo toast for 5 seconds. Also a stepper (−/+) to set the exact count, and **"Full pack again"**. Neutral words only: no streaks, totals per night, or anything that rewards drinking more (main brief section 9).
4. **Display:** "8 of 12 cans left" (or "17 left" when more than one pack was added). Status rule: Full = a full pack or more, Low = 25% of one pack or less, Empty = 0.
5. **Liquid line for count items:** keep the same vertical bar, filled to `countLeft / packSize` (capped at full). VoiceOver: "Lone Star, lager, 8 of 12 cans left".
6. **Weekend bar check for count items:** a stepper instead of the four-way control.
7. **Shelf photo:** a pack or can photo on the lit shelf. Add a generated can, bottle-pack and carton photo to `assets/` in the same style as `design-kit/images/` (no brand labels). Make them with code or reuse the existing method; don't use outside image services.
8. **Restock math uses packs** ("1 × 12-pack"), and a pack goes on the restock list when it's Low or Empty.
9. **Data:** `count_left`, `pack_size`, `container`, `unit_size_oz` on `bar_item`; each "Had N" writes a `level_reading` with source `'tap'` so the run-out warning works for packs too.

---

## 4. Adding drinks of any kind

1. **Add a bottle** gets a **category picker**: a search box plus the groups from section 1 as sections, each category as a chip. The AI or barcode result pre-selects it; the user can change it. Then **Style** chips (optional) and the **Size** chips for that category.
2. **Barcode path:** map Open Food Facts category tags to category ids (for example `en:beers`, `en:lagers`, `en:ipa`, `en:red-wines`, `en:sparkling-wines`, `en:whiskies`, `en:tonic-water`). Put the map in `src/data/barcode-categories.ts` with tests. If nothing maps, fall back to the label photo, then to the picker.
3. **AI (`scan-label` and `scan-shelf`):** the `category` field must be one of the category ids (zod enum built from `categories.ts`), plus optional `style`, `trackBy`, `packSize` and `countLeft` (for count items). Put the full id list and the `matchTerms` in the system prompt. If the model isn't sure of the category, it returns `"other"` with up to 3 `alternatives`; the result shows **Check** as before. Add a beer fridge and a wine rack example to the demo AI responses so every new path works in demo mode.
4. **Shelf scan** must handle mixed shelves: liquor bottles, wine bottles, beer packs and cans, mixers. "Add all" creates the right category for each and updates existing items instead of duplicating.
5. **Local catalog seed:** add generic entries for every category (e.g. "Lager, 12-pack of 12 oz cans", "Cabernet Sauvignon, 750 ml", "Tonic water, 4-pack") so search works offline. No brand logos.
6. **Migration:** add `category_id`, `style`, `track_by`, `pack_size`, `count_left`, `container`, `unit_size_oz` to `bar_item` and `catalog_bottle`. Map existing free-text categories to ids (Cognac → cognac, Whiskey → whiskey, Tequila → tequila, Vodka → vodka, Champagne → champagne-sparkling, Liqueur → liqueur, anything else → other with the old text kept as the label). Test the migration on the sample bar.
7. **Cocktail matcher:** use `cocktailFamily`, and count Mixers as ingredients (tonic, ginger beer, club soda, bitters, simple syrup), so "Need 1 thing" gets smarter. Add cocktails and mocktails that use beer, wine and sparkling (michelada, shandy, mimosa, sangria, Aperol spritz, kir royale, and NA versions).

---

## 5. Party scan: "Seen it, want it"

**The story:** Glen is at a party. He tries a drink he likes. He opens Drinkpicks, scans the bottle, saves it to his buy list, and later gets a reminder to buy it.

### 5.1 Where it starts
1. **Scan tab:** add a mode switch at the top: **"Add to my bar"** (today's shelf and bottle scan) and **"Save to buy later"** (one bottle). Remember the last mode.
2. **Party page** (for guests and the host): a button **"Liked a drink here? Scan it"**. Also on Past party.
3. **Home screen quick action** (long-press the app icon): "Save a drink I like". Uses `expo-quick-actions` if it works with the current SDK; if not, skip it and note that on the ticket.

### 5.2 The scan
1. Camera opens in single-bottle mode: barcode first, then label photo (`scan-label`), same as Add a bottle. Frame guide text: "Point at one bottle or can."
2. **Privacy at someone else's party:** keep only a cropped image of the bottle (use the AI `box`, or a center crop if there is none), strip EXIF and location, and never keep the full photo. If the photo shows people, the crop must cut them out. Nothing is shared with the host or other guests.
3. **Offline:** if there's no network, save the cropped photo and let the user type a name. Mark it "We'll read the label when you're back online" and run `scan-label` later. Never lose a save.

### 5.3 The result card
1. Photo, name, category, style (with **Picks AI** label and **Sure / Check** like the shelf scan).
2. **"Already in your bar?"** check: if a matching bar item exists, show "You have it: about 40% left" with a button "Add to my restock list" instead.
3. A note field, pre-filled when started from a party: "Tried at {party name}, {date}". The user can edit it.
4. **Remind me** chips: **This weekend** (default: the user's weekend check day and time), **Next time I restock** (no notification; it shows at the top of the Restock list), **Pick a date**, **No reminder**.
5. Primary button **"Save to my buy list"**. Then a toast "Saved. We'll remind you {when}." and a light haptic.
6. No prices, no deals, no "buy now" checkout. Buying always goes through the Restock hand-offs (main brief section 8).

### 5.4 The buy list (upgrade the existing Wishlist)
1. Keep one list. On screen, title it **"Want to buy"**; keep the route `/wishlist`.
2. Each item shows its photo, name, category, and where it came from: "Tried at Mike's party", "From Ana's bar" (the existing heart), or "Added by you".
3. Actions on each item: **Add to restock list**, **Change reminder**, **I bought it** (moves it to My Bar as Full, ends its reminder), **Remove**.
4. When "I got it. Add to My Bar" in Restock covers a buy-list item, that item leaves the list and its reminder is cancelled.
5. My Bar shows a small card when the list isn't empty: "3 drinks on your buy list", opening `/wishlist`. Weekend bar check shows the same line in its footer.
6. Chips on this screen follow section 2 (only categories on the list).

### 5.5 Reminders (local notifications, `src/lib/notifications.ts`)
1. Local notifications only, same as the weekend reminder. Ask for permission the first time someone picks a reminder that needs it, not at launch.
2. Text: **"Still want {name}? You saved it at {party}. Tap to add it to your restock list."** Without a party: "Still want {name}? Tap to add it to your restock list."
3. **Never** write anything that pushes drinking more or drinking now (main brief section 9). These are shopping reminders.
4. **Bundle:** if several reminders fall on the same day, send one: "3 drinks on your buy list". At most one buy-list notification per day.
5. **Quiet hours:** never between 9 PM and 9 AM; move it to 9 AM the next day. Never on the night of the party it was saved at.
6. Tapping opens `drinkpicks://wishlist?item={id}` (or the list when bundled).
7. Notification actions: "Remind me next week" and "Add to restock list".
8. Skip a reminder if the item was bought or removed. Keep notification ids in the data so they can be cancelled.
9. Settings: a toggle "Buy-list reminders" (on by default once permission is given).

### 5.6 Data
- `wishlist_item`: add `category_id`, `style`, `image_uri`, `barcode`, `source` ('friend' | 'party_scan' | 'manual'), `party_id|null`, `note`, `remind_at|null`, `remind_mode` ('weekend' | 'restock' | 'date' | 'none'), `notification_id|null`, `bought_at|null`, `pending_scan` (boolean, for offline saves).
- Migration with a version number, repository functions, unit tests.
- When M3 sync exists, sync this table with the same Row Level Security rules as the rest: only the owner reads it.

---

## 6. Tickets for milestone F1 (create in this order)

Fewer, bigger tickets, so they fit in Linear or in `tickets.md` without clutter. Each ticket's acceptance checklist lists the matching points from sections 1–5.

0. GitHub: get the repo link from Glen, check for secrets, push all code, README for any developer, push after every ticket (section 0.1) — Release, **Needs Glen** until he pastes the link
1. Categories: `categories.ts`, migration of old categories, barcode tag map, catalog entries, with tests — Backend
2. Packs and cans: carton scan, pack size and container, "Had 1/2/3" with Undo, adding packs to the same beer, liquid line, weekend check stepper, restock in packs — Design
3. Can, bottle-pack and carton shelf photos in the house style — Design
4. Chips built from the user's bar ("New shelf" toast, grouped view) on My Bar, Weekend check, Restock, Friend's bar and Want to buy — Design
5. Add a bottle: category picker, style chips, sizes and pack sizes per category — Design
6. AI: category enum, styles, pack size and container in `scan-label` and `scan-shelf`; demo responses for a beer fridge and a wine rack — AI
7. Cocktail matcher: families, mixers as ingredients, beer/wine cocktails and mocktails — AI
8. Party scan: Scan tab "Save to buy later" mode, Party page and Past party button, result card with "Already in your bar?" and Remind me chips — Design
9. Party scan privacy crop (no people, no location) and offline save queue — Texas rules
10. Want to buy list and buy-list reminders (bundle, quiet hours, deep link, actions, cancel, Settings toggle) — Backend
11. Home screen quick action (only if it works with the current SDK) — Design
12. Tests and Simulator walk for F1 (section 7), `WHATS_NEW.md` and `WHAT_TO_TEST.md` — Testing
13. Next TestFlight build with F1 — Release, **Needs Glen** (he runs the build command or says yes to you running it; App Store submission is his)
14. Try party scan and a beer pack in real life and say what feels off — **Needs Glen**

---

## 7. Test before any TestFlight build

Add to the section 12 checklist of the main brief and report it as a table (feature, how tested, result):
1. Unit tests: category list (every id unique, every category has sizes), migration of old categories, barcode map (including pack size from quantity text), pack math (Had N, Undo, adding packs, status rule), zod enum for AI responses (including an unknown category and bad JSON), count math, reminder scheduling (bundling, quiet hours, party-night rule, cancel on bought), and a Texas test that the party scan and buy list show no price, deal or checkout.
2. Simulator:
   - Start empty → add a beer 12-pack by search → the "Lager & pilsner" chip appears with the toast. Delete it → the chip goes away.
   - Load sample bar → old categories still show correctly after the migration.
   - Shelf scan in demo mode with a mixed shelf (liquor, wine, a beer pack) → right categories, no duplicates.
   - Pack: add a 12-pack of cans → "12 of 12 cans left". Tap "Had 3" → 9 left, Undo works. Keep going until Low, then Empty; it shows up on the Restock list as "1 × 12-pack". Add a second 12-pack of the same beer → counts add up, no second item.
   - Shelf scan or label scan of a 24-pack carton in demo mode → "24-pack of 12 oz cans".
   - Party scan from the Party page → result card → Save → item on Want to buy with "Tried at {party}".
   - Reminder: set "Pick a date" one minute ahead (use a test time override in dev builds) → notification arrives, tap opens the item. Two items same day → one bundled notification.
   - Airplane mode → party scan saves with a typed name; back online → label read runs.
   - "I bought it" → item moves to My Bar as Full; its reminder is gone.
   - VoiceOver on the new chips, stepper and result card; Dynamic Type XL doesn't clip.
3. Screenshot every new or changed screen (`xcrun simctl io booted screenshot`) and compare it with the design tokens and the prototype style.

---

## 8. When you finish F1

Post one short summary in this chat and as a Linear project update:
1. First line: done or not, and what Glen needs to do next.
2. The test table from section 7.
3. The **Needs Glen** tickets, one line each.
4. Anything you changed from this brief and why.
5. The GitHub link and the last pushed commit.
6. The paste-ready lines from `WHATS_NEW.md`, so Glen can submit the update himself when he chooses.

Start now with section 0.1.
