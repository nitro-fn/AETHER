# AETHER

A low-resource Chromium browser shell with a monochromatic titanium/glass interface, incognito entrance choreography, Aegis Shield, Attendent AI, Aether Search, a floating YouTube mini player, and a reversible one-click performance profile.

## Build

```powershell
npm install
npm run build
npm run build:installer
```

The installer is emitted to `C:\Users\user\Downloads\Aether-Setup-<version>.exe` by default and is a single self-contained executable. It extracts an Electron runtime payload, brands `Aether.exe`, registers the uninstall entry, and creates optional shortcuts.

- **Animated welcome tour** - hand-drawn Attendent flies in, spins, lands, then gives a one-time browser walkthrough (replay from Attendent panel)

## Verification

```powershell
npm run verify
npm run verify:search
npm run verify:ai
npm run verify:shield
npm run verify:cosmetic
npm run verify:mini
npm run verify:incognito
npm run verify:perf
npm run verify:installed
npm run verify:default
npm run verify:update
npm run verify:tabs
npm run build:extensions
npm run verify:extensions
```

`verify:ai` clears external credentials, boots the real app, and drives Attendent through the preload bridge to confirm Aether Core answers without an API key, calculates, explains concepts, handles questions outside its fact base, blocks cheat requests, blocks roleplay requests, and gives page-context guidance. `verify:installed` performs a silent install with `/no-shortcuts /no-default`, boots the packaged app over CDP, checks the browser bridges, then uninstalls. `verify:default` verifies Aether ProgId/capability registration, installer status output, App Paths resolution, and the signed Windows `UserChoiceLatest` hashes. `verify:update` serves a local GitHub-style release feed and installer, then drives the real preload bridge through check, verified download, state events, staged file cleanup, discard, missing-asset error reporting, and fallback feed recovery. `verify:tabs` boots the real app and checks tab geometry, shape, typography, images, borders, persistence, and live CSS application. `verify:extensions` checks every generated Manifest V3 package, icon, ZIP, and JavaScript source file.

## Search engines & VPN

`Settings -> Search & Homepage` supports preset engines (Aether Search, Google, DuckDuckGo, Bing, Brave Search, Ecosia, Startpage, Yahoo, Perplexity) and a custom engine. Custom engines use a URL template with `%s` as the query placeholder. The selected engine is used for address-bar queries; `aether://search` remains available for Aether Search.

`Settings -> VPN & Proxy` adds built-in browser proxy/VPN routing through Chromium session proxy settings. Configure protocol (`SOCKS5`, `SOCKS4`, `HTTPS`, `HTTP`), host, port, and bypass hosts. Aether applies the proxy to the browser session; it does not provision a VPN account or run a tunnel service itself.

## Appearance

`Settings â†’ Appearance & Theme` sets the accent color and browser background independently of dark/light mode. Accent swatches and a color picker write `accentColor`; background swatches and a color picker write `backgroundColor`. A custom canvas derives chrome, surface, border, shadow, and text tokens from its luminance so light and dark custom backgrounds stay readable. `Custom Browser Background` accepts an uploaded image or URL and exposes fit, position, opacity, and blur controls. `Reset theme colors` clears both overrides and restores the current theme defaults.

`Settings â†’ Tab Customization` controls the tab strip and vertical rail: tab shape, fixed or adaptive width, height, minimum and maximum width, corner radius, spacing, material, surface color, opacity, glass blur, brightness, inactive opacity, borders, shadow, active indicator, hover effect, animations, typography, and favicon/title/close/group/secure-button visibility. Each tab, the horizontal strip, and the vertical rail can use a custom uploaded image or URL with fit and position controls. `Reset tab styles` restores the stock tab appearance. Geometry changes update the titlebar height and native window bounds so draggable space stays aligned with the configured tab height and rail width.

## Performance profile

`Optimize Browser` persists a low-overhead settings profile, applies Chromium launch switches, and cold-restarts the app. Idle tabs hibernate after 90 seconds, tab broadcasts are coalesced, ad-block statistics flush is throttled, and desktop clock updates are reduced to 15-second intervals. `Restore standard profile` reverses the profile and restarts again.

## Incognito

`Ctrl + Shift + N` opens a private tab backed by a shared in-memory Electron partition. Private tabs render the hat/glasses entrance animation, play the generated `shh` cue, show an incognito badge, redact AI page context, and never write visited URLs to Aether history.

## Default browser

Aether registers the `AetherHTML` ProgId, URL/file capabilities, `RegisteredApplications` entry, StartMenuInternet client, and `App Paths` key. Windows 8+ forbids programmatic writes to signed `UserChoice` values, so the installer and the in-app **Default Browser** section hand off to Windows Settings at `ms-settings:defaultapps?registeredAppUser=Aether`, where Windows performs the signed association write. Aether registers `http` and `https` protocol clients at startup so incoming links are routed to the app.

Installer switches:

- `/silent <dir> [/no-shortcuts] [/no-default] [/launch]` â€” unattended install.
- `/set-default <path-to-Aether.exe>` â€” refresh registration and open the Windows default-apps page.
- `/default-browser-status` â€” prints `1` when HTTP and HTTPS resolve to `AetherHTML`, otherwise `0`.
- `/uninstall <dir> [/silent]` â€” remove shortcuts, registry entries, and schedule directory cleanup.

## Aether Core AI

Attendent runs on **Aether Core** by default. The engine lives in `electron/engine/localAI.ts` and runs entirely in the Electron main process: no API key, account, model download, or network request is needed for normal answers. It handles general explanations, definitions, arithmetic including compact forms such as `5x5`, unit conversion, date/time, extractive summarization of page or selected text, open-tab comparison, writing cleanup, and local code recipes for JavaScript, TypeScript, Python, C++, SQL, CSS, and HTML. Answers are short by default; ask for an explanation to get the longer form. A question with no local fact entry gets a direct clarification instead of a long generic template.

Cheating requests and roleplay requests are stopped before any provider call. Cheat requests get study or explanation help instead; roleplay requests keep Attendent in its own voice. External Gemini, OpenAI, Anthropic, and OpenAI-compatible providers remain optional overrides in Settings, and a failed remote call falls back to Aether Core.

## Self-updater

The **Updates** section in Settings checks `https://api.github.com/repos/nitro-fn/AETHER/releases/latest` six seconds after launch when auto-check is enabled. If the API is rate-limited or unavailable, it falls back to the `latest.json` asset attached to the latest GitHub release. A new version raises a startup notification reading `update the app` with **Ignore** and **Update now**; **Ignore** dismisses it for the current session only, so the next launch prompts again, while **Update now** downloads the GitHub installer, verifies its checksum, and starts the silent reinstall. It compares the release tag against `app.getVersion()`, selects `Aether-Setup-<version>.exe`, resolves the `.sha256` sidecar asset, stores the installer in `%APPDATA%\aether-browser\updates`, and launches a silent reinstall after the staged file is verified. Download resolution prefers `browser_download_url` over GitHub's API metadata `url`, rejects JSON or HTML responses, and reports expected and actual hashes on mismatch. A newer release without an installer asset surfaces an explicit error instead of falsely reporting that AETHER is up to date. Settings also exposes **Download update** plus **Install & restart** for manual control. `Skip this version`, `Discard installer`, auto-check, and auto-download are persisted in the browser store.

`AETHER_UPDATE_FEED_URL` points the updater at an alternative GitHub-compatible feed. `AETHER_UPDATE_AUTO_CHECK=0` and `AETHER_UPDATE_AUTO_DOWNLOAD=1` override stored preferences for managed rollouts. `verify:update` uses both overrides against a local feed and does not touch the production release channel.

Prepare and publish a release asset set after `npm run build:installer`:

```powershell
npm run release:prepare
$env:GITHUB_TOKEN = "github-token-with-repo-scope"
npm run release:publish
```

`release:prepare` copies `Aether-Setup-<version>.exe` from Downloads into `release/`, writes `Aether-Setup-<version>.exe.sha256`, `latest.json`, and `RELEASE_NOTES.md`. `release:publish` creates or updates the `v<version>` GitHub Release and uploads the installer, checksum, feed, and notes. The checksum sidecar is the trust anchor â€” releases without it are rejected by the updater.

## Extension store family

`scripts/generate-extensions.cjs` produces 12 complete Manifest V3 extensions for work, coding, and gaming. Each generated folder under `extensions/` contains a manifest, popup, service worker where needed, store listing copy, and 16/32/48/128 PNG icons.

```powershell
npm run build:extensions
npm run verify:extensions
npm run verify:store
```

Upload-ready ZIPs land in `dist-extensions/`, plus `aether-extension-store-pack.zip` containing the whole family. `extensions/catalog.json` is the machine-readable catalog used by the built-in store at `aether://store`. See `extensions/README.md` for the catalog and per-extension store copy.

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

The in-app Extension Store is reachable from the toolbar store icon, the Sidebar **Store** tile, or `aether://store`. It installs the bundled unpacked extensions into the Chromium session and opens their generated source folders.

The **Google connector** tab talks to Chrome Web Store API v2. It stores the publisher ID, OAuth client ID, client secret, refresh token, and per-extension item IDs in the Aether user-data folder using OS encryption where available. It can fetch item status and upload/publish updates to existing items. Google's API cannot create the first listing, so each ZIP must be uploaded once in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole); paste the resulting item ID into the connector to automate later releases. Dashboard listing fields, screenshots, and the privacy-policy URL are also configured there.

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

