// Verifies the in-app Extension Store surface and Chrome Web Store connector wiring.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const exists = (relative) => fs.existsSync(path.join(root, relative));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

assert(exists('extensions/catalog.json'), 'extensions/catalog.json missing');
const catalog = JSON.parse(read('extensions/catalog.json'));
assert(catalog.version === 1, 'Store catalog version mismatch');
assert(Array.isArray(catalog.items) && catalog.items.length >= 12, 'Store catalog has fewer than 12 items');
for (const item of catalog.items) {
  assert(item.id && item.name && item.category, 'Store catalog item has incomplete identity');
  assert(fs.existsSync(path.join(root, item.sourcePath)), item.id + ' source folder missing');
  assert(fs.existsSync(path.join(root, item.zipPath)), item.id + ' upload ZIP missing');
}

const main = read('electron/main.ts');
for (const channel of [
  'extension-store:list',
  'extension-store:install',
  'extension-store:open-source',
  'extension-store:open-external',
  'webstore:status',
  'webstore:configure',
  'webstore:publish',
  'webstore:fetch-status',
]) {
  assert(main.includes(`'${channel}'`), 'Missing IPC handler: ' + channel);
}

const preload = read('electron/preload.ts');
for (const method of [
  'extensionStore: {',
  'install: (id: string)',
  'openSource: (id: string)',
  'webstore: {',
  'publish: (id: string',
  'fetchStatus: (id: string)',
]) {
  assert(preload.includes(method), 'Missing preload bridge: ' + method);
}

const app = read('src/App.tsx');
assert(app.includes("import { ExtensionStorePage }"), 'App does not import ExtensionStorePage');
assert(app.includes("internalPageName === 'store'"), 'App does not route aether://store');
assert(app.includes("internalPageName !== 'store'"), 'App catch-all would shadow aether://store');

const page = read('src/components/ExtensionStorePage.tsx');
for (const marker of [
  'Aether Extension Store',
  'Chrome Web Store connector',
  'extensionStore.install',
  'webstore.publish',
  'webstore.fetchStatus',
  'chrome.google.com/webstore/devconsole',
]) {
  assert(page.includes(marker), 'ExtensionStorePage missing: ' + marker);
}

const nav = read('src/components/NavBar.tsx');
assert(nav.includes("onOpenInternal('aether://store')"), 'NavBar has no Extension Store button');

const sidebar = read('src/components/Sidebar.tsx');
assert(sidebar.includes("'store'"), 'Sidebar has no store section');
assert(sidebar.includes("onNavigate('aether://store')"), 'Sidebar has no Extension Store link');

const titles = read('electron/engine/tabManager.ts');
assert(titles.includes("case 'store':"), 'Internal tab title missing for store');

const installer = read('scripts/build-installer.cjs');
assert(installer.includes("'extensions'"), 'Installer does not package extensions');
assert(installer.includes("'dist-extensions'"), 'Installer does not package upload ZIPs');

const engine = read('electron/engine/extensionStore.ts');
for (const marker of [
  'chromewebstore.googleapis.com',
  '/upload/v2/',
  ':publish',
  ':fetchStatus',
  'chromewebstore',
  'safeStorage',
]) {
  assert(engine.includes(marker), 'Connector engine missing: ' + marker);
}

console.log('Verified Aether Extension Store UI, catalog, packaging, and Chrome Web Store API v2 connector wiring.');
