# Aether Extension Store Family

12 complete Manifest V3 extensions, generated from `scripts/generate-extensions.cjs`.

| Extension | Category | Purpose | Upload ZIP |
| --- | --- | --- | --- |
| Aether Launcher | Work / Productivity | Fast keyboard-friendly launch pad for daily work, coding, and gaming tabs. | `dist-extensions/aether-launcher.zip` |
| Aether Focus Guard | Work / Gaming | Block distracting domains during work sprints or gaming sessions. | `dist-extensions/aether-focus-guard.zip` |
| Aether Tab Session Manager | Work | Save and restore complete tab sessions from the extension popup. | `dist-extensions/aether-tab-sessions.zip` |
| Aether Meeting Notes | Work | Fast local meeting notes with Markdown export. | `dist-extensions/aether-meeting-notes.zip` |
| Aether Clipboard Vault | Work / Coding | Save text snippets locally and copy them back instantly. | `dist-extensions/aether-clipboard-vault.zip` |
| Aether Code Snippet Vault | Coding | Store reusable code snippets by language and copy them instantly. | `dist-extensions/aether-code-snippets.zip` |
| Aether Regex Lab | Coding | Test regular expressions against sample text without leaving the browser. | `dist-extensions/aether-regex-lab.zip` |
| Aether JSON Formatter | Coding | Format, minify, and copy JSON payloads instantly. | `dist-extensions/aether-json-formatter.zip` |
| Aether Git Command Sheet | Coding | Searchable Git command reference with one-click copy. | `dist-extensions/aether-git-sheet.zip` |
| Aether Game Wiki Lookup | Gaming | Right-click any game term to search wiki results instantly. | `dist-extensions/aether-game-wiki.zip` |
| Aether Game Session Timer | Gaming | Track gaming sessions with a persistent local timer. | `dist-extensions/aether-game-timer.zip` |
| Aether Break Reminder | Work / Gaming | Local break notifications for long work or gaming sessions. | `dist-extensions/aether-break-reminder.zip` |

## Build

```bash
npm run build:extensions
npm run verify:extensions
```

Each folder under `extensions/` contains a full extension: manifest, popup HTML/CSS/JS, optional service worker, README listing copy, and 16/32/48/128 PNG icons. `extensions/catalog.json` is the machine-readable catalog consumed by AETHER's built-in Extension Store (`aether://store`).

## Publish

Upload each ZIP from `dist-extensions/` to the Chrome Web Store Developer Dashboard once to create the item and listing. Use the `README.md` inside each extension folder for the store description, feature bullets, and privacy text. After the item exists, enter its Chrome Web Store item ID in AETHER's Extension Store connector to upload and publish later versions through the Chrome Web Store API v2.

The publisher account, store listing fields, screenshots, and privacy-policy URL are configured in the dashboard; the code packages are complete before that step.
