#!/usr/bin/env bash
# Builds a signed Release archive of Drinkpicks on this Mac. No cloud build service.
# Needs: Xcode signed in to your Apple ID (Xcode > Settings > Accounts), CocoaPods,
# and APPLE_TEAM_ID in app/.env.local.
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

xcodebuild \
  -workspace "$WORKSPACE" \
  -scheme "$SCHEME" \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE" \
  -allowProvisioningUpdates \
  DEVELOPMENT_TEAM="$APPLE_TEAM_ID" \
  CODE_SIGN_STYLE=Automatic \
  archive

echo ""
echo "Done. Archive: app/$ARCHIVE (build $BUILD)"
echo "Next: npm run ios:upload   (or open Xcode > Window > Organizer > Distribute App)"
