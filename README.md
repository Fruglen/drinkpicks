# Drinkpicks

The AI bar that keeps track for you. iPhone app built with Expo (React Native, TypeScript, Expo Router).

- App code: `app/`
- Design kit (the spec): `design-kit/`
- Server (Supabase, milestone 3): `supabase/`
- Work not tracked in Linear: `TICKETS.md`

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
npm run ios        # builds a dev app and opens it in the Simulator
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
