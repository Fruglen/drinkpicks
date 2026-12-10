# Drinkpicks

The AI bar that keeps track for you. iPhone app built with Expo (React Native, TypeScript, Expo Router).

- App code: `app/` (screens in `app/src/app/`, data in `app/src/data/`, design system in `app/src/design/`, logic in `app/src/lib/`)
- Briefs and design (the spec): `design-kit/`
  - `CLAUDE-CODE-PROMPT.md`: the main build brief (rules, screens, milestones M1 to M5)
  - `FOLLOW-UP-1-CATEGORIES-AND-PARTY-SCAN.md`: the first update (F1)
  - `prototype-screens/*.dc.html`: the screen prototypes; `COLORS.md`, `images/`
- Server (Supabase, milestone 3): `supabase/`
- Tickets: Linear project "Drinkpicks iOS app". Linear's free plan is full, so newer tickets live in `TICKETS.md` and are mirrored as Linear documents ("Tickets over Linear's free limit", "F1 tickets (first update)"). Keep `TICKETS.md` current in every push.

## Rules every developer keeps

1. **Texas / TABC rules** (main brief section 9). The app never sells, prices or checks out alcohol. No pooled cash for alcohol: guests claim a bottle or gift it through a store. Chip-in is only for food, ice, mixers, cups and venue, through Venmo or Cash App links; Drinkpicks never holds money. No coupons, deals or paid placement. Everyone confirms 21+. No "drink more" or "drink now" wording. Keep "Please drink responsibly."
2. **No secrets in git.** Keys go in `app/.env.local` (ignored) or Supabase secrets. Copy `app/.env.example` to start. Never commit `.env` files, `.p8`, `.p12` or provisioning profiles.
3. **Privacy.** Say plainly that shelf photos go to Google (Gemini). Users can export and delete their data.
4. **Builds are local** (below). Only Glen submits to the App Store, or Claude when Glen asks for that one submission in his own words (he did for version 1.0, build 23, on December 10, 2026).
5. Commit messages name the ticket (for example `F1-2: beer packs with Had 1/2/3 and undo`). Never force-push `main`.

## Builds are local, on this Mac

We do **not** use Expo's cloud build service. Every build is made on this Mac with Xcode and uploaded from this Mac to TestFlight with Glen's own Apple Developer account.

### One-time setup

1. Install CocoaPods (Xcode uses it to fetch native code):

   ```bash
   brew install cocoapods
   ```

2. Open Xcode. Go to **Xcode > Settings > Accounts**. Click **+** and sign in with your Apple ID.
3. Find your Team ID: developer.apple.com > Account > Membership details. It is 10 letters and numbers.
4. Make the file `app/.env.local` with this one line (use your Team ID):

   ```bash
   APPLE_TEAM_ID=ABCDE12345
   ```

5. Create the app in App Store Connect (appstoreconnect.apple.com > Apps > **+** > New App):
   - Platform: iOS
   - Name: Drinkpicks
   - Bundle ID: `com.futuremk.drinkpicks` (if it is not in the list yet, run step 1 of "Each build" first: the archive registers it)
   - SKU: `drinkpicks`

### Each build

1. Build the archive (about 10 to 20 minutes the first time):

   ```bash
   cd app && npm run ios:archive
   ```

2. Upload it to TestFlight:

   ```bash
   npm run ios:upload
   ```

   Or in Xcode: **Window > Organizer**, pick the newest archive, **Distribute App > App Store Connect > Upload**.

3. Wait for Apple's email that the build has finished processing (often 10 to 30 minutes).
4. In App Store Connect: **TestFlight > Internal Testing**. Add yourself as a tester and add the build.
5. On your iPhone: install the **TestFlight** app and tap **Install** next to Drinkpicks.

Notes:
- Each archive adds 1 to the build number in `app/build-number.json`. Commit that file after an upload.
- If you are asked to sign in, that is Xcode or Apple asking you. Sign in yourself. Never paste a password into the chat.
- `npm run ios:upload` only uploads to TestFlight. It never submits the app for App Store review.
- Optional: `eas build --platform ios --local --profile production` also builds on this Mac, but it needs an Expo account. The Xcode path above does not.

## Develop

```bash
cd app
npm install
cp .env.example .env.local   # fill in values when you have them; empty = demo mode
npx expo run:ios   # builds a dev app and opens it in the Simulator (same as npm run ios)
npm test           # unit tests
npm run typecheck
npm run lint
```

Deep links open any screen in the Simulator, for example:

```bash
xcrun simctl openurl booted drinkpicks://bottle/1
```

## Sign-in plan

- Now and in TestFlight builds: Supabase email sign-in.
- Before App Store submission: add Sign in with Apple and Sign in with Google (through Supabase Auth). Apple requires Sign in with Apple when Google sign-in is offered, so both ship together. See `TICKETS.md`.
