# Drinkpicks 1.0: Simulator test report

Date: December 4, 2026. Debug build (dev client) on iOS 27.0 Simulator.
Updated December 5, 2026: photo scan tested with a Release build on the iPhone 18 Pro Max Simulator.
Updated again December 5, 2026 for build 3: bottle photos, beer packs, Google sign-in and sign-in errors.
Build 4, December 5, 2026: party invites and a Sign in with Apple fix (one request at a time, so a second tap can't cancel the first). Unit tests pass (131). The guest web page was tested in a browser. The invite screens were not walked in the Simulator for this build.

## Devices

| Device | Screen | Status |
| --- | --- | --- |
| iPhone 16e | 6.1", 390 x 844 pt | Tested, every tab and the screens below |
| iPhone SE (3rd gen) | 4.7", 375 x 667 pt, smallest | Tested: welcome, 21+ check, name, start, all five tabs, Settings, Help. Everything fits and scrolls. |
| iPhone 18 Pro Max | 6.9", 440 x 956 pt, largest | Tested: My Bar, Scan tab, Add a bottle, photo scan (label photo to bottle added) |

iPad is off (`supportsTablet: false`), so no iPad layout ships.

## Screens checked on iPhone 16e

Legend: OK = works, no crash, no dead button. FIXED = was broken, fixed in this pass.

| Screen | Result | Notes |
| --- | --- | --- |
| Welcome and 21+ birth-date gate | OK | Checked earlier in this pass |
| My Bar tab | OK | "Only you" badge, filters, bottle grid |
| Bottle detail | OK | "Include in Share my bar" toggle |
| Scan tab | FIXED | Was a placeholder. Now "Snap a bottle" first, then barcode, type a name, and update how full. Tab icon is now a camera. |
| Barcode scanner, camera not allowed | FIXED | Close button was invisible and dead. Now shows and works. Added "Type the name instead". |
| Add a bottle form | OK | Opens on "Snap the bottle". "Scan the barcode instead" link below it. |
| Photo scan, local match | OK (Pro Max) | Don Julio Reposado label photo: found, selected, 750 ml set. Text read in about 1.5 s. |
| Photo scan, online match | OK (Pro Max) | Crown Royal Regal Apple label photo: found in our Supabase drinks list, Whiskey and 1.75 L set, added to My Bar. |
| Photo scan, sideways photo | OK (Pro Max) | Tito's label stored sideways with a rotate tag (like real iPhone photos): read upright, found and selected. |
| Photo scan, slow shrink step | FIXED | The separate photo shrink step sometimes stalled for over 8 s. Removed. The text reader now shrinks and turns the photo itself (patches/expo-text-extractor). |
| Photo scan, choose a photo | FIXED | Apple's photo picker opened behind the camera screen and the app froze. The camera screen now closes first. "Looking it up" now shows only after a photo is chosen. |
| Photo scan, real photo kept | OK (Pro Max, build 3) | Picked a Tito's label photo: found, added, and the shelf tile shows that photo, not a stock picture. The picker now opens when the camera screen has fully closed, not after a fixed timer. |
| Beer, seltzer and cider by the pack | OK (Pro Max, build 3) | Heineken added and counted by the pack, end to end. |
| Parties tab | OK | Plan the drinks, Crowd lists, Trending, my parties, invited, friends' past parties |
| Party detail (host) | FIXED | "Only guests can see this list" toggle did nothing. Removed. |
| Party: Share a link (signed out) | OK | Shows sign-in prompt |
| Party: Chip in for extras | OK | Food, ice, mixers, cups, venue only |
| Party: Plan the drinks | OK | Builds a list, adds to the party |
| Past party recap | OK | Star rating, recap card, "Use this list for my party" opens a new party |
| New party | OK | Opened from a copied list |
| Crowd lists (signed out) | OK | Sign-in gate |
| Trending (signed out) | OK | Sign-in gate |
| Sign in | OK | Native Sign in with Apple button and email |
| Sign in with Google | OK (Pro Max, build 3) | Button matches Apple's size and shape. Opens Apple's "wants to use accounts.google.com" prompt. Cancel goes back quietly. |
| Sign-in errors | OK (Pro Max, build 3) | Apple or Google errors show under their buttons with a plain fix and a small error code. VoiceOver reads them out. The Simulator has no Apple Account, so Apple sign-in itself can only be tried on a phone. |
| Friends tab | OK | Share my bar, wishlist, groups, sample friends marked, Send an invite opens the share sheet |
| Restock tab | FIXED | History said "Sent to Total Wine" though nothing is sent. Now "Opened Total Wine". Store links open Safari. |
| Settings | FIXED | Account text claimed sign-in backs up and shares the bar. Now says what sign-in really does. Send feedback sheet works. Help links open. |

## Fixed on the iPhone SE

- Birth year box was too narrow, so "1990" showed as "990". The date boxes now share the row width (all phones).
- The name box showed "Glen" as a sample name. Now "Alex".
- Settings, Help now has "Email support, info@futuremk.com". With no Mail app it shows the address instead.

## Not tapped in the Simulator

1. Signed-in flows: make a party link, publish a crowd list, copy a list, report, hide, block, trending data. Making a test account needs Glen's OK. The server side of these was tested with direct calls (load, vote, unvote, rate, report, bad token, anon table read is refused) and the live party web page was tested in a browser.
2. Real camera shutter (photo scan and barcode). The Simulator has no camera. The same label reader was tested through "Choose a photo".
3. Review reports screen. It needs an admin account signed in. The server side was tested: a non-admin gets nothing and is refused, the admin sees grouped reports, Hide hides the list and closes its reports.

## Small-screen check by code review

- Every screen scrolls (`Screen` uses a ScrollView), so nothing is cut off on a 667 pt tall phone.
- Hero images on Welcome and My Bar now shrink with screen height (`app/src/app/welcome.tsx`, `app/src/app/(tabs)/bar.tsx`).
- Widest fixed element is the recap card at 270 pt and the scanner frame at 280 pt. Both fit in 375 pt.

## Screenshots for App Store Connect

Done December 5, 2026 on the iPhone 18 Pro Max Simulator (1320 x 2868), status bar set to 9:41 and full battery.
Uploaded to the 1.0 version page with `node tools/asc-screenshots.mjs <versionId>`. Apple accepted all 6.

1. `01-my-bar.png` My Bar with bottles and fill levels
2. `02-snap-a-bottle.png` Snap a bottle: label photo found Tito's
3. `03-restock.png` Restock list
4. `04-parties.png` Parties
5. `05-party-drink-list.png` Party drink list with claims
6. `06-party-recap.png` Past party recap with ratings

## Server test data

The test account, test party, test report, test votes and test web events made during this pass were deleted from Supabase. All counts are now 0.

## Checks

- TypeScript: no errors.
- Lint: clean.
- Jest: 114 of 114 pass in 15 suites (5 new sign-in error tests).
