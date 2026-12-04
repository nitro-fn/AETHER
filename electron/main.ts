import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { execFileSync } from 'child_process';
import { store } from './storage/store';
import { transparencyEngine } from './engine/transparency';
import { tabManager } from './engine/tabManager';
import { browserFeatures } from './engine/browserFeatures';
import { extensionStore } from './engine/extensionStore';
import { adBlocker } from './engine/adBlocker';
import { createMainWindow } from './engine/windowManager';
import { miniPlayer } from './engine/miniPlayer';
import { queryAttendentAI, resolveAIProvider } from './engine/aiService';
import { runAetherSearch } from './engine/aetherSearch';
import { applyVpnFromSettings, getVpnStatus } from './engine/vpn';
import {
  applyOptimizationProfile,
  applyPerformanceSwitches,
  getPerformanceStatus,
  restoreStandardProfile,
  schedulePerformanceRestart,
} from './engine/performance';
import {
  buildStatus,
  checkForUpdates,
  discardUpdate,
  downloadUpdate,
  installUpdate,
  setAutoCheck,
  setAutoDownload,
  setUpdaterSink,
  skipUpdate,
  startAutoCheck,
} from './engine/updater';

// Must run before app.ready: Chromium ignores these switches once launched.
if (store.getSettings().performanceMode) applyPerformanceSwitches();

const isDev = !app.isPackaged && process.env.NODE_ENV === 'development';
let mainWindow: BrowserWindow | null = null;

const AETHER_PROG_ID = 'AetherHTML';
const DEFAULT_APPS_URL = 'ms-settings:defaultapps?registeredAppUser=Aether';

function registerProtocolClients() {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  for (const scheme of ['http', 'https']) {
    try { app.setAsDefaultProtocolClient(scheme, process.execPath, []); } catch { }
  }
}

registerProtocolClients();

function extractUrlFromArgv(argv: string[]): string | null {
  return argv.find((arg) => /^(https?:\/\/|aether:\/\/)/i.test(arg)) || null;
}

function focusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
}

function openUrlInBrowser(url: string) {
  const navigate = () => {
    focusMainWindow();
    const state = tabManager.getState();
    const active = state.tabs.find((tab) => tab.id === state.activeTabId);
    if (active && (active.url === 'aether://newtab' || !active.url)) {
      tabManager.navigate(active.id, url);
    } else {
      tabManager.createTab({ url });
    }
  };

  if (!mainWindow || mainWindow.isDestroyed()) {
    mainWindow = createMainWindow(isDev);
    adBlocker.init(mainWindow);
    miniPlayer.attachMainWindow(mainWindow);
  }
  if (mainWindow.webContents.isLoading()) {
    mainWindow.webContents.once('did-finish-load', navigate);
  } else {
    navigate();
  }
}

function readWindowsChoiceProgId(assoc: string): string | null {
  const isProtocol = !assoc.startsWith('.');
  const base = isProtocol
    ? `HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\${assoc}`
    : `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\${assoc}`;

  // Windows 11 keeps the effective choice in UserChoiceLatest; older builds use UserChoice.
  for (const suffix of ['UserChoiceLatest', 'UserChoice']) {
    try {
      const output = execFileSync('reg', ['query', `${base}\\${suffix}`, '/s'], {
        encoding: 'utf8',
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      const match = output.match(/ProgId\s+REG_SZ\s+(\S+)/i);
      if (match) return match[1];
    } catch { }
  }
  return null;
}

function getDefaultBrowserStatus() {
  if (process.platform !== 'win32') {
    const http = app.isDefaultProtocolClient('http');
    const https = app.isDefaultProtocolClient('https');
    return { isDefault: http && https, http: http ? AETHER_PROG_ID : null, https: https ? AETHER_PROG_ID : null, html: null };
  }
  const http = readWindowsChoiceProgId('http');
  const https = readWindowsChoiceProgId('https');
  const html = readWindowsChoiceProgId('.html');
  return { isDefault: http === AETHER_PROG_ID && https === AETHER_PROG_ID, http, https, html };
}

async function requestDefaultBrowser() {
  if (process.platform === 'win32') {
    await shell.openExternal(DEFAULT_APPS_URL);
    return { openedSettings: true, status: getDefaultBrowserStatus() };
  }
  const ok = app.setAsDefaultProtocolClient('http') && app.setAsDefaultProtocolClient('https');
  return { openedSettings: false, ok, status: getDefaultBrowserStatus() };
}

if (!store.getSettings().hardwareAcceleration) {
  app.disableHardwareAcceleration();
}

app.whenReady().then(async () => {
  mainWindow = createMainWindow(isDev);
  adBlocker.init(mainWindow);
  miniPlayer.attachMainWindow(mainWindow);

  setUpdaterSink((status) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) window.webContents.send('update:state', status);
    }
  });
  startAutoCheck();
  await applyVpnFromSettings();

  const initialUrl = extractUrlFromArgv(process.argv);

  // Open initial tab once renderer is ready
  mainWindow.webContents.once('did-finish-load', () => {
    if (initialUrl) {
      openUrlInBrowser(initialUrl);
    } else if (tabManager.getState().tabs.length === 0) {
      tabManager.createTab({ url: store.getSettings().homepage || 'aether://newtab' });
    }
  });

  registerIpcHandlers();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createMainWindow(isDev);
      adBlocker.init(mainWindow);
      miniPlayer.attachMainWindow(mainWindow);
    }
  });
});

app.on('second-instance', (_event, argv) => {
  const url = extractUrlFromArgv(argv);
  if (url) openUrlInBrowser(url);
  else focusMainWindow();
});

app.on('open-url', (event, url) => {
  event.preventDefault();
  openUrlInBrowser(url);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  adBlocker.shutdown();
});

function registerIpcHandlers() {
  // Window controls
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
    return mainWindow.isMaximized();
  });
  ipcMain.handle('window:close', () => mainWindow?.close());
  ipcMain.handle('window:fullscreen', () => {
    if (!mainWindow) return false;
    mainWindow.setFullScreen(!mainWindow.isFullScreen());
    return mainWindow.isFullScreen();
  });
  ipcMain.handle('window:get-state', () => ({
    isMaximized: mainWindow?.isMaximized() ?? false,
    isFullScreen: mainWindow?.isFullScreen() ?? false,
  }));
  ipcMain.handle('window:set-layout-bounds', (_ev, bounds) => {
    tabManager.setLayoutBounds(bounds);
  });
  ipcMain.handle('window:open-private', () => {
    const id = tabManager.createTab({ isPrivate: true, url: 'aether://newtab' });
    return { id, ...tabManager.getIncognitoState() };
  });

  // Incognito mode uses one shared in-memory session across all private tabs.
  ipcMain.handle('incognito:state', () => tabManager.getIncognitoState());
  ipcMain.handle('incognito:open', () => {
    const id = tabManager.createTab({ isPrivate: true, url: 'aether://newtab' });
    return { id, ...tabManager.getIncognitoState() };
  });
  ipcMain.handle('incognito:close-all', () => {
    const closed = tabManager.closeIncognitoTabs();
    return { closed, ...tabManager.getIncognitoState() };
  });

  // YouTube mini player â€” independent always-on-top window for desktop multitasking.
  ipcMain.handle('mini:open', (_ev, url) => miniPlayer.open(String(url || '')));
  ipcMain.handle('mini:close', () => miniPlayer.close());
  ipcMain.handle('mini:state', () => miniPlayer.getState());
  ipcMain.handle('mini:toggle-pin', () => miniPlayer.togglePin());
  ipcMain.handle('mini:minimize', () => miniPlayer.minimize());
  ipcMain.handle('mini:open-source', () => miniPlayer.openSource());

  // Transparency engine
  ipcMain.handle('transparency:set', (_ev, opts) => {
    const updated = store.updateSettings({
      transparencyEnabled: opts.enabled,
      windowOpacity: opts.opacity,
      backdropMaterial: opts.material,
    });
    if (mainWindow) {
      transparencyEngine.apply(mainWindow, {
        enabled: updated.transparencyEnabled,
        opacity: updated.windowOpacity,
        material: updated.backdropMaterial,
      });
    }
    return updated;
  });
  ipcMain.handle('transparency:capabilities', () => transparencyEngine.getCapabilities());
  ipcMain.handle('transparency:get-state', () => transparencyEngine.getState());

  // Tab management
  ipcMain.handle('tabs:list', () => tabManager.getState());
  ipcMain.handle('tabs:create', (_ev, opts) => tabManager.createTab(opts));
  ipcMain.handle('tabs:close', (_ev, id) => tabManager.closeTab(id));
  ipcMain.handle('tabs:switch', (_ev, id) => tabManager.switchTab(id));
  ipcMain.handle('tabs:navigate', (_ev, id, input) => tabManager.navigate(id, input));
  ipcMain.handle('tabs:back', (_ev, id) => tabManager.goBack(id));
  ipcMain.handle('tabs:forward', (_ev, id) => tabManager.goForward(id));
  ipcMain.handle('tabs:reload', (_ev, id) => tabManager.reload(id));
  ipcMain.handle('tabs:stop', (_ev, id) => tabManager.stop(id));
  ipcMain.handle('tabs:pin', (_ev, id, pinned) => tabManager.pinTab(id, pinned));
  ipcMain.handle('tabs:duplicate', (_ev, id) => tabManager.duplicateTab(id));
  ipcMain.handle('tabs:preview', (_ev, id) => tabManager.capturePreview(id));
  ipcMain.handle('tabs:group-create', (_ev, name) => tabManager.createGroup(name));
  ipcMain.handle('tabs:group-assign', (_ev, tabId, groupId) => tabManager.assignGroup(tabId, groupId));
  ipcMain.handle('tabs:group-toggle', (_ev, groupId) => tabManager.toggleGroupCollapse(groupId));
  ipcMain.handle('tabs:context-menu', (_ev, tabId) => tabManager.showContextMenu(tabId));

  // One-click optimizer â€” persists a low-overhead profile and cold-restarts
  // so Chromium switches and window composition settings take effect.
  const applyCurrentTransparency = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const s = store.getSettings();
    transparencyEngine.apply(
      mainWindow,
      { enabled: s.transparencyEnabled, opacity: s.windowOpacity, material: s.backdropMaterial },
      true
    );
  };

  ipcMain.handle('performance:status', () => getPerformanceStatus());
  ipcMain.handle('performance:optimize', () => {
    const status = applyOptimizationProfile();
    applyCurrentTransparency();
    schedulePerformanceRestart();
    return { ok: true, restarting: true, status };
  });
  ipcMain.handle('performance:restore', () => {
    const status = restoreStandardProfile();
    applyCurrentTransparency();
    schedulePerformanceRestart();
    return { ok: true, restarting: true, status };
  });

  // Default browser integration â€” Windows 11 requires the Settings handoff for
  // the signed UserChoiceLatest write; the app owns registration and URL intake.
  ipcMain.handle('defaultBrowser:status', () => getDefaultBrowserStatus());
  ipcMain.handle('defaultBrowser:set', () => requestDefaultBrowser());
  ipcMain.handle('defaultBrowser:settings', () => shell.openExternal(DEFAULT_APPS_URL));

  // Updater â€” GitHub Releases feed, staged installer, checksum verification.
  ipcMain.handle('update:status', () => buildStatus());
  ipcMain.handle('update:check', () => checkForUpdates());
  ipcMain.handle('update:download', () => downloadUpdate());
  ipcMain.handle('update:install', () => installUpdate());
  ipcMain.handle('update:discard', () => discardUpdate());
  ipcMain.handle('update:skip', () => skipUpdate());
  ipcMain.handle('update:set-auto-check', (_ev, enabled) => setAutoCheck(Boolean(enabled)));
  ipcMain.handle('update:set-auto-download', (_ev, enabled) => setAutoDownload(Boolean(enabled)));

  // Settings & Browser data
  ipcMain.handle('settings:get', () => store.getSettings());
  ipcMain.handle('settings:update', async (_ev, patch) => {
    const settings = store.updateSettings(patch);
    if (patch && (patch.vpnEnabled !== undefined || patch.vpnProtocol !== undefined || patch.vpnHost !== undefined || patch.vpnPort !== undefined || patch.vpnBypassHosts !== undefined)) {
      await applyVpnFromSettings();
    }
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) win.webContents.send('settings:changed', settings);
    });
    return settings;
  });

  ipcMain.handle('vpn:status', () => getVpnStatus());
  ipcMain.handle('vpn:set', async (_ev, config) => {
    store.updateSettings(config || {});
    const status = await applyVpnFromSettings();
    const settings = store.getSettings();
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) win.webContents.send('settings:changed', settings);
    });
    return status;
  });
  ipcMain.handle('bookmarks:list', () => store.getBookmarks());
  ipcMain.handle('bookmarks:add', (_ev, item) => store.addBookmark(item));
  ipcMain.handle('bookmarks:remove', (_ev, id) => store.removeBookmark(id));
  ipcMain.handle('history:list', () => store.getHistory());
  ipcMain.handle('history:clear', () => store.clearHistory());
  ipcMain.handle('reading:list', () => store.getReadingList());
  ipcMain.handle('reading:add', (_ev, item) => store.addReadingList(item));
  ipcMain.handle('reading:remove', (_ev, id) => store.removeReadingList(id));
  ipcMain.handle('saved:list', () => store.getSavedSites());
  ipcMain.handle('saved:add', (_ev, item) => store.addSavedSite(item));
  ipcMain.handle('saved:remove', (_ev, id) => store.removeSavedSite(id));
  ipcMain.handle('downloads:list', () => browserFeatures.getDownloads());
  ipcMain.handle('downloads:action', (_ev, id, action) => browserFeatures.handleDownloadAction(id, action));
  ipcMain.handle('permissions:list', () => store.getPermissions());
  ipcMain.handle('permissions:set', (_ev, origin, perm, allowed) => store.setPermission(origin, perm, allowed));
  ipcMain.handle('cache:clear', () => browserFeatures.clearCache());
  ipcMain.handle('passwords:list', () => store.getPasswords());
  ipcMain.handle('passwords:save', (_ev, entry) => store.savePassword(entry));
  ipcMain.handle('passwords:delete', (_ev, id) => store.deletePassword(id));
  ipcMain.handle('extensions:list', () => browserFeatures.getExtensions());
  ipcMain.handle('extensions:load', () => browserFeatures.loadExtensionFromDialog());
  ipcMain.handle('extensions:remove', (_ev, id) => browserFeatures.removeExtension(id));

  // First-party Extension Store and Chrome Web Store connector.
  ipcMain.handle('extension-store:list', () => extensionStore.list());
  ipcMain.handle('extension-store:install', (_ev, id) => extensionStore.install(id));
  ipcMain.handle('extension-store:open-source', (_ev, id) => extensionStore.openSource(id));
  ipcMain.handle('extension-store:open-external', (_ev, url) => extensionStore.openExternal(url));
  ipcMain.handle('webstore:status', () => extensionStore.status());
  ipcMain.handle('webstore:configure', (_ev, config) => extensionStore.configure(config));
  ipcMain.handle('webstore:publish', (_ev, id, options) => extensionStore.publish(id, options || {}));
  ipcMain.handle('webstore:fetch-status', (_ev, id) => extensionStore.fetchStatus(id));

  // Aegis Shield â€” built-in ad / tracker blocker
  ipcMain.handle('adblock:get-state', () => adBlocker.getState());
  ipcMain.handle('adblock:set-enabled', (_ev, enabled) => adBlocker.setEnabled(Boolean(enabled)));
  ipcMain.handle('adblock:set-level', (_ev, level) => adBlocker.setLevel(level));
  ipcMain.handle('adblock:set-category', (_ev, category, enabled) => adBlocker.setCategory(category, Boolean(enabled)));
  ipcMain.handle('adblock:add-site', (_ev, host) => adBlocker.addSite(host));
  ipcMain.handle('adblock:remove-site', (_ev, host) => adBlocker.removeSite(host));
  ipcMain.handle('adblock:toggle-site', (_ev, host) => adBlocker.toggleSite(host));
  ipcMain.handle('adblock:clear-stats', () => adBlocker.clearStats());

  // Attendent AI
  ipcMain.handle('ai:config-get', () => {
    const cfg = store.getAIConfig();
    const activeProvider = resolveAIProvider(cfg);
    return {
      provider: cfg.provider,
      activeProvider,
      engine: activeProvider === 'aether' ? 'Aether Core' : activeProvider,
      model: activeProvider === 'aether' && (cfg.model === 'auto' || !cfg.model) ? 'aether-core-1' : cfg.model,
      hasKey: Boolean(cfg.apiKey),
      apiKeyMasked: cfg.apiKey ? `${cfg.apiKey.slice(0, 4)}â€¢â€¢â€¢â€¢${cfg.apiKey.slice(-4)}` : '',
      baseUrl: cfg.baseUrl,
    };
  });
  ipcMain.handle('ai:config-set', (_ev, config) => store.setAIConfig(config));
  ipcMain.handle('ai:conversations', () => store.getAIConversations());
  ipcMain.handle('ai:conversation-save', (_ev, conv) => store.saveAIConversation(conv));
  ipcMain.handle('ai:conversation-delete', (_ev, id) => store.deleteAIConversation(id));
  ipcMain.handle('ai:page-context', () => tabManager.extractActivePageContext());
  ipcMain.handle('ai:send', async (_ev, payload) => {
    const convs = store.getAIConversations();
    const conv = convs.find((c) => c.id === payload.conversationId);
    const history = conv ? conv.messages.map((m) => ({ role: m.role, content: m.content })) : [];

    const pageContext = payload.includePageContext ? await tabManager.extractActivePageContext() : null;
    const tabState = tabManager.getState();
    const openTabs = payload.includeTabsContext
      ? tabState.tabs.map((t) => ({
          id: t.id,
          title: t.title,
          url: t.url,
          active: t.id === tabState.activeTabId,
          isPrivate: t.isPrivate,
        }))
      : [];

    return queryAttendentAI({
      history,
      userMessage: payload.message,
      pageContext,
      openTabs,
    });
  });

  // Aether Search â€” Google results + Attendent synthesis
  const sanitizeSearchConfig = () => {
    const cfg = store.getAetherSearchConfig();
    return {
      enabled: cfg.enabled,
      cx: cfg.cx,
      hasKey: Boolean(cfg.apiKey),
      apiKeyMasked: cfg.apiKey ? `${cfg.apiKey.slice(0, 4)}â€¢â€¢â€¢â€¢${cfg.apiKey.slice(-4)}` : '',
    };
  };

  ipcMain.handle('search:aether-config-get', () => sanitizeSearchConfig());
  ipcMain.handle('search:aether-config-set', (_ev, config) => {
    store.setAetherSearchConfig(config || {});
    return sanitizeSearchConfig();
  });
  ipcMain.handle('search:aether', async (_ev, query) => runAetherSearch(String(query || '')));
}
