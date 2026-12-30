#!/usr/bin/env bash
# Builds a signed Release archive of Drinkpicks on this Mac. No cloud build service.
# Needs: CocoaPods, APPLE_TEAM_ID in app/.env.local, and either the App Store Connect API key there
# (ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH) or Xcode signed in to your Apple ID (Xcode > Settings > Accounts).
set -euo pipefail
# CocoaPods needs a UTF-8 locale (it fails with Encoding::CompatibilityError otherwise).
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
cd "$(dirname "$0")/.."

if [ -f .env.local ]; then set -a; . ./.env.local; set +a; fi
if [ -z "${APPLE_TEAM_ID:-}" ]; then
  echo "Missing APPLE_TEAM_ID. Add this line to app/.env.local:  APPLE_TEAM_ID=YOURTEAMID"
  exit 1
fi
command -v pod >/dev/null || { echo "CocoaPods is not installed. Run: brew install cocoapods"; exit 1; }

node tools/bump-build.mjs
BUILD=$(node tools/bump-build.mjs --show)

npx expo prebuild --platform ios --clean

WORKSPACE=$(ls -d ios/*.xcworkspace | head -1)
SCHEME=$(basename "$WORKSPACE" .xcworkspace)
mkdir -p build
ARCHIVE="build/Drinkpicks-build-$BUILD.xcarchive"

# Use an App Store Connect API key when app/.env.local has one (skips Xcode's Apple ID sign-in).
AUTH=()
if [ -n "${ASC_KEY_ID:-}" ] && [ -n "${ASC_ISSUER_ID:-}" ] && [ -f "${ASC_KEY_PATH:-}" ]; then
  AUTH=(-authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
  echo "Using the App Store Connect API key."
fi

xcodebuild \
  -workspace "$WORKSPACE" \
  -scheme "$SCHEME" \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE" \
  -allowProvisioningUpdates \
  ${AUTH[@]+"${AUTH[@]}"} \
  DEVELOPMENT_TEAM="$APPLE_TEAM_ID" \
  CODE_SIGN_STYLE=Automatic \
  archive

echo ""
echo "Done. Archive: app/$ARCHIVE (build $BUILD)"
echo "Next: npm run ios:upload   (or open Xcode > Window > Organizer > Distribute App)"
