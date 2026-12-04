const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = process.cwd();
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const store = read('electron/storage/store.ts');
const tabManager = read('electron/engine/tabManager.ts');
const settings = read('src/components/SettingsPage.tsx');
const nav = read('src/components/NavBar.tsx');
const preload = read('electron/preload.ts');
const main = read('electron/main.ts');
const types = read('src/types.ts');
const app = read('src/App.tsx');

for (const [name, text, needle] of [
  ['store searchEngine', store, "searchEngine: enumSetting("],
  ['store customSearchEngines', store, "customSearchEngines:"],
  ['store vpn', store, "vpnEnabled: boolSetting("],
  ['tabManager custom', tabManager, "case 'custom':"],
  ['tabManager brave', tabManager, "case 'brave':"],
  ['settings vpn section', settings, "section === 'vpn'"],
  ['settings custom engine', settings, "Custom search engine"],
  ['nav placeholder', nav, "Search with ${settings.searchEngine"],
  ['preload vpn', preload, "vpn: {"],
  ['main vpn handlers', main, "ipcMain.handle('vpn:status'"],
  ['main apply vpn', main, "await applyVpnFromSettings();"],
  ['types vpn', types, "vpnProtocol: VpnProtocol;"],
  ['app defaults vpn', app, "vpnEnabled: false,"],
]) {
  assert(text.includes(needle), `${name} missing ${needle}`);
}
console.log('ok');
