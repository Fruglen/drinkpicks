#!/usr/bin/env bash
# Builds a signed Release archive of Drinkpicks on this Mac. No cloud build service.
# Needs: CocoaPods, APPLE_TEAM_ID in app/.env.local, and Xcode signed in to your Apple ID (Xcode > Settings > Accounts).
# Xcode's automatic signing refuses the App Store Connect API key for this team, so it is off by default.
# ASC_SIGN=1 tries it anyway.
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

# Expo's dev launcher asks for the local network, which the App Store app never uses. Its own clean-up step can run
# before Xcode writes the final Info.plist, so take the keys out here.
PLIST=$(ls ios/*/Info.plist | grep -v "Widget\|Messages\|Tests" | head -1)
/usr/libexec/PlistBuddy -c "Delete :NSBonjourServices" "$PLIST" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Delete :NSLocalNetworkUsageDescription" "$PLIST" 2>/dev/null || true

WORKSPACE=$(ls -d ios/*.xcworkspace | head -1)
SCHEME=$(basename "$WORKSPACE" .xcworkspace)
mkdir -p build
ARCHIVE="build/Drinkpicks-build-$BUILD.xcarchive"

AUTH=()
if [ "${ASC_SIGN:-0}" = 1 ] && [ -n "${ASC_KEY_ID:-}" ] && [ -n "${ASC_ISSUER_ID:-}" ] && [ -f "${ASC_KEY_PATH:-}" ]; then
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

if grep -aq "Expo Dev Launcher" "$ARCHIVE"/Products/Applications/*.app/Info.plist; then
  echo "Stop: the archive still asks for the local network for Expo Dev Launcher. Do not upload it."
  exit 1
fi

echo ""
echo "Done. Archive: app/$ARCHIVE (build $BUILD)"
echo "Next: npm run ios:upload   (or open Xcode > Window > Organizer > Distribute App)"
