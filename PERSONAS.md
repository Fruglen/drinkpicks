# Drinkpicks personas

15 people who use Drinkpicks. Each one is a test in `app/__tests__/personas.test.ts`.
"Live" means it was also tapped through in the iPhone Simulator.
Last run: December 6, 2026, build 14 (world drinks library). All 15 logic tests pass.

| # | Persona | What they do | Logic test | Live | Bugs found |
|---|---------|--------------|------------|------|------------|
| 1 | Maya, first launch | Age gate, name, adds her first bottle by search | Pass | Pass | B13-1, B13-2, B13-3, B13-6 (fixed) |
| 2 | Derek, collector | Barcodes in every format, 60 bottles on shelves, bar stats | Pass | Not yet | B14-3 (fixed) |
| 3 | Priya, birthday host | Plans drinks from her own bar, invite, who brings what, thank-you note | Pass | Pass | B13-4 (fixed) |
| 4 | Sam, guest without the app | Picks drinks on the web invite, link lasts 30 days after the party | Pass | Pass | B13-5 (done, live test passed) |
| 5 | Leah, does not drink | Zero-proof drinks, zero-proof badge, no "drink more" | Pass | Not yet | None |
| 6 | Jordan, new phone | Backup, restore, export everything | Pass | Not yet | None |
| 7 | Tom, iPad on the counter | Ride home buttons only near party time | Pass | Not yet | None |
| 8 | Rosa, VoiceOver user | Bottle levels read out in words | Pass | Not yet | None |
| 9 | Kevin, weekend bar check | Levels, restock list, run-out warning, no-sale store link | Pass | Not yet | None |
| 10 | Nina, cocktail beginner | What can I make, one bottle short, swaps from her shelf | Pass | Not yet | None |
| 11 | Marcus, repeat host | Copies last year's party, extras with a pay link | Pass | Not yet | None |
| 12 | Grace, privacy first | Face ID re-lock, new sign-in alert, delete all data | Pass | Not yet | None |
| 13 | Luis, tried it at a bar | Tried list with stars and notes, wishlist | Pass | Not yet | None |
| 14 | Hannah, under 21 | Turned away by the age gate; future dates rejected | Pass | Pass | None |
| 15 | Ben, all year | Claim and reply reminders, month recap, holiday nudges | Pass | Not yet | None |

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
