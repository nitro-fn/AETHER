# Aether iOS Target

Aether's Electron engine does not run on iOS. This target is a native SwiftUI + WebKit browser shell that keeps the Aether identity and core browsing path while using Apple's required WebKit engine.

## Included

- Native tab strip and address bar.
- Persistent tabs and private tabs backed by a non-persistent `WKWebsiteDataStore`.
- DuckDuckGo / Google / Bing search normalization.
- Basic third-party tracker blocking through `WKContentRuleList`.
- Aether app icon generated from the existing brand asset.
- `window.aether` bridge shim for any bundled React screens.
- Xcode project and archive/export script.

## Not included on iOS

- Electron main process and `WebContentsView`.
- Windows DWM opacity/transparency controls.
- Registry-backed default browser registration.
- Desktop extensions and native download manager.
- Custom Chromium launch switches.

## Requirements

- macOS with Xcode 15 or newer.
- Apple ID.
- Apple Developer Program membership for TestFlight, ad-hoc, App Store, or device installation.
- A provisioning profile that includes the target iPhone UDID for development/ad-hoc exports.

## Build an IPA

From macOS:

```bash
cd aether-browser
chmod +x scripts/build-ios.sh
IOS_TEAM_ID=YOUR_TEAM_ID IOS_PROVISIONING_PROFILE="Aether Development" ./scripts/build-ios.sh
```

The script:

1. Runs `npm run build` when `dist/` is missing or stale.
2. Copies `dist/` into `ios/AetherIOS/WebAssets`.
3. Archives `AetherIOS.xcodeproj` with `xcodebuild`.
4. Exports `AetherIOS.ipa` to `build/ios/ipa`.

For TestFlight or App Store:

```bash
IOS_EXPORT_METHOD=app-store IOS_TEAM_ID=YOUR_TEAM_ID IOS_PROVISIONING_PROFILE="Aether App Store" ./scripts/build-ios.sh
```

## Install on iPhone

Development/ad-hoc IPA:

- Apple Configurator
- Xcode Devices and Simulators
- MDM
- TestFlight for registered testers

App Store/TestFlight:

- Upload the `.ipa` with Xcode Organizer or Transporter.
- Add testers in App Store Connect.
- Install through the TestFlight app.

## Default browser

iOS controls default browser selection through system Settings. Aether opens Settings; iOS performs the signed selection. There is no registry-style programmatic default write on iOS.
