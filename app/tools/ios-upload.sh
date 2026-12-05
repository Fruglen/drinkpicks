#!/usr/bin/env bash
# Uploads the newest local archive to App Store Connect (TestFlight) with your Xcode Apple ID.
# Run it yourself. It never submits for App Store review.
set -euo pipefail
# CocoaPods needs a UTF-8 locale (it fails with Encoding::CompatibilityError otherwise).
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
cd "$(dirname "$0")/.."

if [ -f .env.local ]; then set -a; . ./.env.local; set +a; fi
: "${APPLE_TEAM_ID:?Missing APPLE_TEAM_ID in app/.env.local}"

ARCHIVE=$(ls -dt build/*.xcarchive 2>/dev/null | head -1 || true)
[ -n "$ARCHIVE" ] || { echo "No archive found. Run: npm run ios:archive"; exit 1; }

OPTS=build/ExportOptions.plist
cp tools/ExportOptions.plist "$OPTS"
/usr/libexec/PlistBuddy -c "Set :teamID $APPLE_TEAM_ID" "$OPTS"

xcodebuild -exportArchive \
  -archivePath "$ARCHIVE" \
  -exportOptionsPlist "$OPTS" \
  -exportPath build/export \
  -allowProvisioningUpdates

echo ""
echo "Uploaded $ARCHIVE to App Store Connect."
echo "Apple emails you when it has finished processing (often 10 to 30 minutes)."
