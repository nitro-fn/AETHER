# AETHER

A low-resource Chromium browser shell with a monochromatic titanium/glass interface, incognito entrance choreography, Aegis Shield, Attendent AI, Aether Search, a floating YouTube mini player, and a reversible one-click performance profile.

## Build

```powershell
npm install
npm run build
npm run build:installer
```

The installer is emitted to `C:\Users\user\Downloads\Aether-Setup-1.0.0.exe` by default and is a single self-contained executable. It extracts an Electron runtime payload, brands `Aether.exe`, registers the uninstall entry, and creates optional shortcuts.

## Verification

```powershell
npm run verify
npm run verify:search
npm run verify:shield
npm run verify:cosmetic
npm run verify:mini
npm run verify:incognito
npm run verify:perf
npm run verify:installed
npm run verify:default
npm run build:extensions
npm run verify:extensions
```

`verify:installed` performs a silent install with `/no-shortcuts /no-default`, boots the packaged app over CDP, checks the browser bridges, then uninstalls. `verify:default` checks the signed Windows `UserChoiceLatest` associations and installer status output. `verify:extensions` checks every generated Manifest V3 package, icon, ZIP, and JavaScript source file.

## Performance profile

`Optimize Browser` persists a low-overhead settings profile, applies Chromium launch switches, and cold-restarts the app. Idle tabs hibernate after 90 seconds, tab broadcasts are coalesced, ad-block statistics flush is throttled, and desktop clock updates are reduced to 15-second intervals. `Restore standard profile` reverses the profile and restarts again.

## Incognito

`Ctrl + Shift + N` opens a private tab backed by a shared in-memory Electron partition. Private tabs render the hat/glasses entrance animation, play the generated `shh` cue, show an incognito badge, redact AI page context, and never write visited URLs to Aether history.

## Default browser

Aether registers the `AetherHTML` ProgId, URL/file capabilities, `RegisteredApplications` entry, StartMenuInternet client, and `App Paths` key. Windows 8+ forbids programmatic writes to signed `UserChoice` values, so the installer and the in-app **Default Browser** section hand off to Windows Settings at `ms-settings:defaultapps?registeredAppUser=Aether`, where Windows performs the signed association write. Aether registers `http` and `https` protocol clients at startup so incoming links are routed to the app.

Installer switches:

- `/silent <dir> [/no-shortcuts] [/no-default] [/launch]` — unattended install.
- `/set-default <path-to-Aether.exe>` — refresh registration and open the Windows default-apps page.
- `/default-browser-status` — prints `1` when HTTP and HTTPS resolve to `AetherHTML`, otherwise `0`.
- `/uninstall <dir> [/silent]` — remove shortcuts, registry entries, and schedule directory cleanup.

## Extension store family

`scripts/generate-extensions.cjs` produces 12 complete Manifest V3 extensions for work, coding, and gaming. Each generated folder under `extensions/` contains a manifest, popup, service worker where needed, store listing copy, and 16/32/48/128 PNG icons.

```powershell
npm run build:extensions
npm run verify:extensions
```

Upload-ready ZIPs land in `dist-extensions/`, plus `aether-extension-store-pack.zip` containing the whole family. See `extensions/README.md` for the catalog and per-extension store copy.

| Extension | Category |
| --- | --- |
| Aether Launcher | Work / Productivity |
| Aether Focus Guard | Work / Gaming |
| Aether Tab Session Manager | Work |
| Aether Meeting Notes | Work |
| Aether Clipboard Vault | Work / Coding |
| Aether Code Snippet Vault | Coding |
| Aether Regex Lab | Coding |
| Aether JSON Formatter | Coding |
| Aether Git Command Sheet | Coding |
| Aether Game Wiki Lookup | Gaming |
| Aether Game Session Timer | Gaming |
| Aether Break Reminder | Work / Gaming |

Publishing to the Chrome Web Store requires the publisher account, dashboard listing fields, screenshots, and privacy-policy URL. The generated ZIPs are complete before that step.

## iOS / iPhone

`ios/AetherIOS.xcodeproj` is a native SwiftUI + WebKit browser target. iOS does not run the Electron engine, so this target preserves the Aether shell and core browsing path through Apple's required WebKit engine.

Build an IPA on macOS with Xcode and an Apple Developer team:

```bash
chmod +x scripts/build-ios.sh
IOS_TEAM_ID=YOUR_TEAM_ID IOS_PROVISIONING_PROFILE="Aether Development" ./scripts/build-ios.sh
```

The IPA is emitted to `build/ios/ipa/AetherIOS.ipa`. See `ios/README.md` for TestFlight, ad-hoc, and App Store export settings.

## Third-party notices

`tools/UserChoiceLatestHash.exe` is used by the focused verification script to validate Windows 11 `UserChoiceLatest` hashes. Source and license details are in `tools/THIRD_PARTY_NOTICES.md`.
<img width="1377" height="875" alt="Screenshot 2026-11-28 163735" src="https://github.com/user-attachments/assets/11eb08c4-7300-456c-b679-140a622a182b" />

