const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

app.disableHardwareAcceleration();

const now = Date.now();
const tabId = 'tab_smoke_1';

const settings = {
  theme: 'dark',
  accentColor: '',
  backgroundColor: '',
  transparencyEnabled: true,
  windowOpacity: 0.94,
  backdropMaterial: 'acrylic',
  verticalTabs: false,
  sidebarOpen: false,
  searchEngine: 'google',
  homepage: 'aether://newtab',
  blockTrackers: true,
  httpsOnly: false,
  hardwareAcceleration: true,
  showTabPreviews: true,
  compactMode: false,
};

const tabsState = {
  tabs: [
    {
      id: tabId,
      title: 'New Tab',
      url: 'aether://newtab',
      favicon: '',
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      pinned: false,
      isPrivate: false,
      groupId: null,
      isSecure: true,
    },
  ],
  groups: [],
  activeTabId: tabId,
};

function registerStubs() {
  const handlers = {
    'window:get-state': () => ({ isMaximized: false, isFullScreen: false }),
    'window:set-layout-bounds': () => true,
    'settings:get': () => settings,
    'settings:update': (_e, patch) => Object.assign(settings, patch),
    'tabs:list': () => tabsState,
    'tabs:create': () => tabsState,
    'tabs:switch': () => tabsState,
    'tabs:navigate': () => tabsState,
    'bookmarks:list': () => [],
    'history:list': () => [],
    'downloads:list': () => [],
    'reading:list': () => [],
    'saved:list': () => [],
    'extensions:list': () => [],
    'extension-store:list': () => ({ version: 1, source: 'smoke', items: [] }),
    'extension-store:install': () => ({ ok: false, extensions: [] }),
    'extension-store:open-source': () => ({ ok: false }),
    'extension-store:open-external': () => ({ ok: true }),
    'webstore:status': () => ({ configured: false, itemIds: {}, catalogItems: 0, apiVersion: 'v2' }),
    'webstore:configure': () => ({ configured: false, itemIds: {}, catalogItems: 0, apiVersion: 'v2' }),
    'webstore:publish': () => ({ ok: false }),
    'webstore:fetch-status': () => ({ ok: false }),
    'permissions:list': () => [],
    'transparency:capabilities': () => ({ supportsBackgroundMaterial: false }),
    'transparency:set': () => settings,
    'ai:conversations': () => [],
    'ai:config-get': () => ({ provider: 'gemini', model: '', hasKey: false, apiKeyMasked: '', baseUrl: '' }),
  };
  for (const [channel, fn] of Object.entries(handlers)) {
    ipcMain.handle(channel, fn);
  }
}

app.whenReady().then(async () => {
  registerStubs();

  const win = new BrowserWindow({
    width: 1380,
    height: 880,
    show: false,
    backgroundColor: '#090A09',
    webPreferences: {
      preload: path.join(__dirname, '..', 'dist-electron', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const logs = [];
  win.webContents.on('console-message', (_e, level, message) => {
    if (level >= 2) logs.push(`[console:${level}] ${message.split('\n')[0]}`);
  });
  win.webContents.on('render-process-gone', (_e, d) => logs.push(`[gone] ${JSON.stringify(d)}`));
  win.webContents.on('did-fail-load', (_e, code, desc) => logs.push(`[fail-load] ${code} ${desc}`));
  win.webContents.on('preload-error', (_e, p, err) => logs.push(`[preload] ${p} ${err.message}`));

  await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  await new Promise((r) => setTimeout(r, 2000));

  const result = await win.webContents.executeJavaScript(`(() => {
    const shell = document.querySelector('.aether-shell');
    const cs = shell ? getComputedStyle(shell) : null;
    const clock = [...document.querySelectorAll('div')].find((d) => /^\\d{2}:\\d{2}$/.test(d.textContent || ''));
    return {
      theme: document.documentElement.getAttribute('data-theme'),
      textLen: document.body.innerText.length,
      text: document.body.innerText.replace(/\\s+/g, ' ').slice(0, 220),
      shellBg: cs ? cs.backgroundColor : null,
      bodyColor: getComputedStyle(document.body).color,
      rootChildren: document.getElementById('root')?.children.length ?? -1,
      clock: clock ? clock.textContent : null,
      timezonePills: [...document.querySelectorAll('button')].filter((b) => /^(ET|PT|CT|MT|Any)$/.test(b.textContent || '')).length,
      calendarCells: document.querySelectorAll('[style*="grid-template-columns"] > div').length,
      hasAetherApi: !!window.aether,
      dragRule: [...document.styleSheets].some((s) => {
        try { return [...s.cssRules].some((r) => (r.cssText || '').includes('-webkit-app-region: drag')); } catch { return false; }
      }),
    };
  })()`);

  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(__dirname, '..', 'smoke.png'), img.toPNG());

  console.log('SMOKE_RESULT ' + JSON.stringify({ result, logs }));
  app.quit();
});
