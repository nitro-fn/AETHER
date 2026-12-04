import { contextBridge, ipcRenderer } from 'electron';

export type AetherAPI = typeof api;

const api = {
  // Window controls
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    toggleFullscreen: () => ipcRenderer.invoke('window:fullscreen'),
    getState: () => ipcRenderer.invoke('window:get-state'),
    setLayoutBounds: (bounds: { left: number; top: number; right: number; bottom: number; hideWebView?: boolean }) =>
      ipcRenderer.invoke('window:set-layout-bounds', bounds),
    openPrivateWindow: () => ipcRenderer.invoke('window:open-private'),
    onStateChange: (cb: (state: { isMaximized: boolean; isFullScreen: boolean }) => void) => {
      const listener = (_: unknown, state: { isMaximized: boolean; isFullScreen: boolean }) => cb(state);
      ipcRenderer.on('window:state-changed', listener);
      return () => ipcRenderer.removeListener('window:state-changed', listener);
    },
  },

  // Incognito mode
  incognito: {
    state: () => ipcRenderer.invoke('incognito:state'),
    open: () => ipcRenderer.invoke('incognito:open'),
    closeAll: () => ipcRenderer.invoke('incognito:close-all'),
  },

  // Transparency engine
  transparency: {
    setMode: (opts: { enabled: boolean; opacity: number; material: 'acrylic' | 'mica' | 'tabbed' | 'none' }) =>
      ipcRenderer.invoke('transparency:set', opts),
    getCapabilities: () => ipcRenderer.invoke('transparency:capabilities'),
    getState: () => ipcRenderer.invoke('transparency:get-state'),
  },

  // One-click performance optimizer
  performance: {
    status: () => ipcRenderer.invoke('performance:status'),
    optimize: () => ipcRenderer.invoke('performance:optimize'),
    restore: () => ipcRenderer.invoke('performance:restore'),
  },

  // Default browser registration and Windows Settings handoff
  defaultBrowser: {
    status: () => ipcRenderer.invoke('defaultBrowser:status'),
    set: () => ipcRenderer.invoke('defaultBrowser:set'),
    openSettings: () => ipcRenderer.invoke('defaultBrowser:settings'),
  },

  vpn: {
    status: () => ipcRenderer.invoke('vpn:status'),
    set: (config: {
      enabled?: boolean;
      protocol?: 'http' | 'https' | 'socks4' | 'socks5';
      host?: string;
      port?: number;
      bypassHosts?: string;
    }) => ipcRenderer.invoke('vpn:set', config),
  },

  // Self-updater: GitHub Releases check, verified download, staged install
  update: {
    status: () => ipcRenderer.invoke('update:status'),
    check: () => ipcRenderer.invoke('update:check'),
    download: () => ipcRenderer.invoke('update:download'),
    install: () => ipcRenderer.invoke('update:install'),
    discard: () => ipcRenderer.invoke('update:discard'),
    skip: () => ipcRenderer.invoke('update:skip'),
    setAutoCheck: (enabled: boolean) => ipcRenderer.invoke('update:set-auto-check', enabled),
    setAutoDownload: (enabled: boolean) => ipcRenderer.invoke('update:set-auto-download', enabled),
    onStateChange: (cb: (status: any) => void) => {
      const listener = (_: unknown, status: any) => cb(status);
      ipcRenderer.on('update:state', listener);
      return () => ipcRenderer.removeListener('update:state', listener);
    },
  },

  // Tab management
  tabs: {
    list: () => ipcRenderer.invoke('tabs:list'),
    create: (opts?: { url?: string; isPrivate?: boolean; pinned?: boolean; groupId?: string }) =>
      ipcRenderer.invoke('tabs:create', opts),
    close: (id: string) => ipcRenderer.invoke('tabs:close', id),
    switch: (id: string) => ipcRenderer.invoke('tabs:switch', id),
    navigate: (id: string, input: string) => ipcRenderer.invoke('tabs:navigate', id, input),
    goBack: (id: string) => ipcRenderer.invoke('tabs:back', id),
    goForward: (id: string) => ipcRenderer.invoke('tabs:forward', id),
    reload: (id: string) => ipcRenderer.invoke('tabs:reload', id),
    stop: (id: string) => ipcRenderer.invoke('tabs:stop', id),
    pin: (id: string, pinned: boolean) => ipcRenderer.invoke('tabs:pin', id, pinned),
    duplicate: (id: string) => ipcRenderer.invoke('tabs:duplicate', id),
    capturePreview: (id: string) => ipcRenderer.invoke('tabs:preview', id),
    createGroup: (name: string) => ipcRenderer.invoke('tabs:group-create', name),
    assignGroup: (tabId: string, groupId: string | null) => ipcRenderer.invoke('tabs:group-assign', tabId, groupId),
    toggleGroupCollapse: (groupId: string) => ipcRenderer.invoke('tabs:group-toggle', groupId),
    showContextMenu: (tabId: string) => ipcRenderer.invoke('tabs:context-menu', tabId),
    onUpdated: (cb: (payload: any) => void) => {
      const listener = (_: unknown, payload: any) => cb(payload);
      ipcRenderer.on('tabs:updated', listener);
      return () => ipcRenderer.removeListener('tabs:updated', listener);
    },
  },

  // YouTube mini player
  miniPlayer: {
    open: (url: string) => ipcRenderer.invoke('mini:open', url),
    close: () => ipcRenderer.invoke('mini:close'),
    state: () => ipcRenderer.invoke('mini:state'),
    togglePin: () => ipcRenderer.invoke('mini:toggle-pin'),
    minimize: () => ipcRenderer.invoke('mini:minimize'),
    openSource: () => ipcRenderer.invoke('mini:open-source'),
    onStateChange: (cb: (state: any) => void) => {
      const listener = (_: unknown, state: any) => cb(state);
      ipcRenderer.on('mini:state-changed', listener);
      return () => ipcRenderer.removeListener('mini:state-changed', listener);
    },
  },

  // Browser data & features
  browser: {
    getSettings: () => ipcRenderer.invoke('settings:get'),
    updateSettings: (patch: Record<string, any>) => ipcRenderer.invoke('settings:update', patch),
    onSettingsChanged: (cb: (settings: any) => void) => {
      const listener = (_: unknown, settings: any) => cb(settings);
      ipcRenderer.on('settings:changed', listener);
      return () => ipcRenderer.removeListener('settings:changed', listener);
    },
    getBookmarks: () => ipcRenderer.invoke('bookmarks:list'),
    addBookmark: (item: { title: string; url: string; favicon?: string; folder?: string }) =>
      ipcRenderer.invoke('bookmarks:add', item),
    removeBookmark: (id: string) => ipcRenderer.invoke('bookmarks:remove', id),
    getHistory: () => ipcRenderer.invoke('history:list'),
    clearHistory: () => ipcRenderer.invoke('history:clear'),
    getReadingList: () => ipcRenderer.invoke('reading:list'),
    addReadingList: (item: { title: string; url: string; excerpt?: string }) => ipcRenderer.invoke('reading:add', item),
    removeReadingList: (id: string) => ipcRenderer.invoke('reading:remove', id),
    getSavedSites: () => ipcRenderer.invoke('saved:list'),
    addSavedSite: (item: { title: string; url: string; favicon?: string }) => ipcRenderer.invoke('saved:add', item),
    removeSavedSite: (id: string) => ipcRenderer.invoke('saved:remove', id),
    getDownloads: () => ipcRenderer.invoke('downloads:list'),
    downloadAction: (id: string, action: 'open' | 'folder' | 'cancel') =>
      ipcRenderer.invoke('downloads:action', id, action),
    onDownloadUpdated: (cb: (downloads: any[]) => void) => {
      const listener = (_: unknown, downloads: any[]) => cb(downloads);
      ipcRenderer.on('downloads:updated', listener);
      return () => ipcRenderer.removeListener('downloads:updated', listener);
    },
    getPermissions: () => ipcRenderer.invoke('permissions:list'),
    setPermission: (origin: string, permission: string, allowed: boolean) =>
      ipcRenderer.invoke('permissions:set', origin, permission, allowed),
    clearCache: () => ipcRenderer.invoke('cache:clear'),
    getPasswords: () => ipcRenderer.invoke('passwords:list'),
    savePassword: (entry: { origin: string; username: string; password: string }) =>
      ipcRenderer.invoke('passwords:save', entry),
    deletePassword: (id: string) => ipcRenderer.invoke('passwords:delete', id),
    getExtensions: () => ipcRenderer.invoke('extensions:list'),
    loadExtension: () => ipcRenderer.invoke('extensions:load'),
    removeExtension: (id: string) => ipcRenderer.invoke('extensions:remove', id),
    onShortcut: (cb: (action: string) => void) => {
      const listener = (_: unknown, action: string) => cb(action);
      ipcRenderer.on('browser:shortcut', listener);
      return () => ipcRenderer.removeListener('browser:shortcut', listener);
    },
  },

  // First-party extension catalog and Chrome Web Store publishing bridge.
  extensionStore: {
    list: () => ipcRenderer.invoke('extension-store:list'),
    install: (id: string) => ipcRenderer.invoke('extension-store:install', id),
    openSource: (id: string) => ipcRenderer.invoke('extension-store:open-source', id),
    openExternal: (url: string) => ipcRenderer.invoke('extension-store:open-external', url),
  },

  webstore: {
    status: () => ipcRenderer.invoke('webstore:status'),
    configure: (config: {
      publisherId?: string;
      clientId?: string;
      clientSecret?: string;
      refreshToken?: string;
      itemIds?: Record<string, string>;
    }) => ipcRenderer.invoke('webstore:configure', config),
    publish: (id: string, options?: {
      staged?: boolean;
      skipReview?: boolean;
      blockOnWarnings?: boolean;
      deployPercentage?: number;
    }) => ipcRenderer.invoke('webstore:publish', id, options || {}),
    fetchStatus: (id: string) => ipcRenderer.invoke('webstore:fetch-status', id),
  },

  // Aegis Shield â€” built-in ad / tracker blocker
  adblock: {
    getState: () => ipcRenderer.invoke('adblock:get-state'),
    setEnabled: (enabled: boolean) => ipcRenderer.invoke('adblock:set-enabled', enabled),
    setLevel: (level: 'balanced' | 'strict' | 'aggressive') => ipcRenderer.invoke('adblock:set-level', level),
    setCategory: (category: string, enabled: boolean) =>
      ipcRenderer.invoke('adblock:set-category', category, enabled),
    addSite: (host: string) => ipcRenderer.invoke('adblock:add-site', host),
    removeSite: (host: string) => ipcRenderer.invoke('adblock:remove-site', host),
    toggleSite: (host: string) => ipcRenderer.invoke('adblock:toggle-site', host),
    clearStats: () => ipcRenderer.invoke('adblock:clear-stats'),
    onUpdate: (cb: (state: any) => void) => {
      const listener = (_: unknown, state: any) => cb(state);
      ipcRenderer.on('adblock:updated', listener);
      return () => ipcRenderer.removeListener('adblock:updated', listener);
    },
  },

  // Attendent AI Companion
  ai: {    sendMessage: (payload: {
      conversationId: string;
      message: string;
      includePageContext: boolean;
      includeTabsContext: boolean;
    }) => ipcRenderer.invoke('ai:send', payload),
    getConversations: () => ipcRenderer.invoke('ai:conversations'),
    saveConversation: (conv: any) => ipcRenderer.invoke('ai:conversation-save', conv),
    deleteConversation: (id: string) => ipcRenderer.invoke('ai:conversation-delete', id),
    getConfig: () => ipcRenderer.invoke('ai:config-get'),
    setConfig: (config: {
      provider: 'aether' | 'auto' | 'gemini' | 'openai' | 'anthropic' | 'custom';
      model: string;
      apiKey: string;
      baseUrl?: string;
      keepKey?: boolean;
    }) => ipcRenderer.invoke('ai:config-set', config),
    getPageContext: () => ipcRenderer.invoke('ai:page-context'),
  },

  // Aether Search â€” branded Google search with Attendent answers
  search: {
    config: () => ipcRenderer.invoke('search:aether-config-get'),
    setConfig: (config: {
      enabled?: boolean;
      cx?: string;
      apiKey?: string;
      clearKey?: boolean;
    }) => ipcRenderer.invoke('search:aether-config-set', config),
    run: (query: string) => ipcRenderer.invoke('search:aether', query),
  },
};

contextBridge.exposeInMainWorld('aether', api);
