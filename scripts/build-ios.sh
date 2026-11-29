#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PROJECT="$ROOT/ios/AetherIOS.xcodeproj"
SCHEME="AetherIOS"
BUNDLE_ID="com.aether.browser"
ARCHIVE="$ROOT/build/ios/AetherIOS.xcarchive"
EXPORT_DIR="$ROOT/build/ios/ipa"
EXPORT_OPTIONS="$ROOT/ios/ExportOptions.generated.plist"

METHOD="${IOS_EXPORT_METHOD:-development}"
TEAM="${IOS_TEAM_ID:-YOUR_TEAM_ID}"
PROFILE="${IOS_PROVISIONING_PROFILE:-Aether Development}"

if [[ "$(uname)" != "Darwin" ]]; then
  echo "iOS archives must be built on macOS with Xcode installed." >&2
  exit 1
fi

if ! command -v xcodebuild >/dev/null 2>&1; then
  echo "xcodebuild not found. Install Xcode and run 'xcode-select --install'." >&2
  exit 1
fi

if [[ "$TEAM" == "YOUR_TEAM_ID" ]]; then
  echo "Set IOS_TEAM_ID to your Apple Developer Team ID." >&2
  exit 1
fi

if [[ ! -f "$ROOT/dist/index.html" ]]; then
  (cd "$ROOT" && npm run build)
fi

rm -rf "$ROOT/ios/AetherIOS/WebAssets"
mkdir -p "$ROOT/ios/AetherIOS/WebAssets"
cp -R "$ROOT/dist/." "$ROOT/ios/AetherIOS/WebAssets/"

mkdir -p "$(dirname "$ARCHIVE")"
rm -rf "$ARCHIVE" "$EXPORT_DIR"
mkdir -p "$EXPORT_DIR"

cat > "$EXPORT_OPTIONS" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>compileBitcode</key>
  <false/>
  <key>destination</key>
  <string>export</string>
  <key>method</key>
  <string>${METHOD}</string>
  <key>signingStyle</key>
  <string>automatic</string>
  <key>teamID</key>
  <string>${TEAM}</string>
  <key>provisioningProfiles</key>
  <dict>
    <key>${BUNDLE_ID}</key>
    <string>${PROFILE}</string>
  </dict>
</dict>
</plist>
EOF

xcodebuild \
  -project "$PROJECT" \
  -scheme "$SCHEME" \
  -configuration Release \
  -destination "generic/platform=iOS" \
  -archivePath "$ARCHIVE" \
  DEVELOPMENT_TEAM="$TEAM" \
  clean archive

xcodebuild \
  -exportArchive \
  -archivePath "$ARCHIVE" \
  -exportOptionsPlist "$EXPORT_OPTIONS" \
  -exportPath "$EXPORT_DIR"

echo "IPA $EXPORT_DIR/AetherIOS.ipa"
