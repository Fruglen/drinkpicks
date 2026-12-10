# Drinkpicks personas

23 people who use Drinkpicks. Personas 1 to 15 are tests in `app/__tests__/personas.test.ts`,
16 to 23 in `app/__tests__/personas-2.test.ts`.
"Live" means it was also tapped through in the iPhone Simulator.
Last run: December 10, 2026, build 23 check. All 23 persona tests pass (286 tests in all).
Live on December 10 with a clean install: personas 1, 3, 9, 14, 17, 18, 20 on iPhone, persona 7 on iPad (portrait and landscape).

| # | Persona | What they do | Logic test | Live | Bugs found |
|---|---------|--------------|------------|------|------------|
| 1 | Maya, first launch | Age gate, name, adds her first bottle by search | Pass | Pass | B13-1, B13-2, B13-3, B13-6 (fixed) |
| 2 | Derek, collector | Barcodes in every format, 60 bottles on shelves, bar stats | Pass | Not yet | B14-3 (fixed) |
| 3 | Priya, birthday host | Plans drinks from her own bar, invite, who brings what, thank-you note | Pass | Pass | B13-4 (fixed) |
| 4 | Sam, guest without the app | Picks drinks on the web invite, link lasts 30 days after the party | Pass | Pass | B13-5 (done, live test passed) |
| 5 | Leah, does not drink | Zero-proof drinks, zero-proof badge, no "drink more" | Pass | Not yet | None |
| 6 | Jordan, new phone | Backup, restore, export everything | Pass | Not yet | None |
| 7 | Tom, iPad on the counter | Ride home buttons only near party time | Pass | Pass | None |
| 8 | Rosa, VoiceOver user | Bottle levels read out in words | Pass | Not yet | None |
| 9 | Kevin, weekend bar check | Levels, restock list, run-out warning, no-sale store link | Pass | Pass | None |
| 10 | Nina, cocktail beginner | What can I make, one bottle short, swaps from her shelf | Pass | Not yet | None |
| 11 | Marcus, repeat host | Copies last year's party, extras with a pay link | Pass | Not yet | None |
| 12 | Grace, privacy first | Face ID re-lock, new sign-in alert, delete all data | Pass | Not yet | None |
| 13 | Luis, tried it at a bar | Tried list with stars and notes, wishlist | Pass | Not yet | None |
| 14 | Hannah, under 21 | Turned away by the age gate; future dates rejected | Pass | Pass | None |
| 15 | Ben, all year | Claim and reply reminders, month recap, holiday nudges | Pass | Not yet | None |
| 16 | Omar, store owner | Tries to post a sale or prices as a party link or crowd list | Pass | Not yet | B22-7 (fixed) |
| 17 | Dana, organizer | Plans drinks for 20, shopping list with no prices and no checkout | Pass | Pass | None |
| 18 | Chris, bar on his phone | Adds popular bottles; they stand as real brand bottles; low ones flagged | Pass | Pass | None |
| 19 | Zoe, shares her bar | Sends her bottle list with the 21+ note and "Please drink responsibly" | Pass | Pass | None |
| 20 | Andre, creates and shares a party | Drink list, invite text and a link friends can open | Pass | Pass | None |
| 21 | Ana, friend who claims | Claims a bottle, then gives it back | Pass | Pass | B22-8 (fixed) |
| 22 | Kofi, friend who suggests | Suggests his best drinks, friends vote, host adds the top one | Pass | Pass | B22-9 (fixed), B22-7 |
| 23 | Mia and Leo, guests | Mia comes with a plus-one, not bringing a bottle; Leo can't come | Pass | Not yet | None |

## Bugs

| Bug | Persona | What was wrong | Status |
|-----|---------|----------------|--------|
| B13-1 | 1 Maya | Birth date boxes did not move to the next box | Fixed, build 13 |
| B13-2 | 1 Maya | Search results hidden under the keyboard | Fixed, build 13 |
| B13-3 | 1 Maya | Shelf filter showed kinds she does not own | Fixed, build 13 |
| B13-4 | 3 Priya | Said "10 guests invited" before any invite was sent | Fixed, build 13 |
| B13-5 | 4 Sam | Web guest flow not run live | Done December 6: passed live with a test host account (deleted after) |
| B13-6 | 1 Maya | Same bottle shows three ways in search (Tito's) | Fixed, build 14 |
| B14-3 | 2 Derek | Some barcode results could show a shop price in the name | Fixed, build 14 |
| B22-7 | 16 Omar, 22 Kofi | A party link, crowd list or guest suggestion could carry prices or store deals | Fixed, build 22 (server copy needs Glen's deploy) |
| B22-8 | 21 Ana | After claiming a bottle, the guest could not open it again to give it back | Fixed, build 22 |
| B22-9 | 22 Kofi | Typing a suggestion: the text box was hidden under the keyboard | Fixed, build 22 |
