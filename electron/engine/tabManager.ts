import { BrowserWindow, Menu, session, WebContentsView } from 'electron';
import { store } from '../storage/store';
import { adBlocker } from './adBlocker';
import { transparencyEngine } from './transparency';
import { PageContext } from './aiService';
import { HIBERNATE_POLL_MS, TAB_HIBERNATE_MS } from './performance';

export const WEBVIEW_BACKGROUND = '#0B0C0B';
export const INCOGNITO_PARTITION = 'aether-incognito';

export interface TabGroup {
  id: string;
  name: string;
  collapsed: boolean;
}

export interface TabInfo {
  id: string;
  title: string;
  url: string;
  favicon: string;
  isLoading: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  pinned: boolean;
  isPrivate: boolean;
  groupId: string | null;
  previewDataUrl?: string;
  isSecure: boolean;
}

interface InternalTab {
  info: TabInfo;
  view: WebContentsView | null;
  lastActiveAt: number;
  hibernated: boolean;
}

export interface LayoutBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
  hideWebView?: boolean;
}

export class TabManager {
  private win: BrowserWindow | null = null;
  private tabs = new Map<string, InternalTab>();
  private tabOrder: string[] = [];
  private activeTabId: string | null = null;
  private groups = new Map<string, TabGroup>();
  private layout: LayoutBounds = { left: 0, top: 88, right: 0, bottom: 0, hideWebView: false };
  private broadcastTimer: NodeJS.Timeout | null = null;
  private hibernateTimer: NodeJS.Timeout | null = null;
  private incognitoSession: Electron.Session | null = null;

  attachWindow(win: BrowserWindow) {
    this.win = win;
    win.on('resize', () => this.updateActiveViewBounds());
    if (store.getSettings().performanceMode && !this.hibernateTimer) {
      this.hibernateTimer = setInterval(() => this.hibernateInactiveTabs(), HIBERNATE_POLL_MS);
      this.hibernateTimer.unref?.();
    }
  }

  setLayoutBounds(bounds: LayoutBounds) {
    this.layout = bounds;
    this.updateActiveViewBounds();
  }

  private getSearchUrl(query: string): string {
    const settings = store.getSettings();
    const engine = settings.searchEngine;
    const q = encodeURIComponent(query);
    switch (engine) {
      case 'duckduckgo':
        return `https://duckduckgo.com/?q=${q}`;
      case 'bing':
        return `https://www.bing.com/search?q=${q}`;
      case 'brave':
        return `https://search.brave.com/search?q=${q}`;
      case 'ecosia':
        return `https://www.ecosia.org/search?q=${q}`;
      case 'startpage':
        return `https://www.startpage.com/sp/search?query=${q}`;
      case 'yahoo':
        return `https://search.yahoo.com/search?p=${q}`;
      case 'perplexity':
        return `https://www.perplexity.ai/search?q=${q}`;
      case 'aether':
        return `aether://search?q=${q}`;
      case 'custom': {
        const custom = settings.customSearchEngines[0];
        if (custom?.urlTemplate?.includes('%s')) {
          return custom.urlTemplate.replace(/%s/g, q);
        }
        return `https://www.google.com/search?q=${q}`;
      }
      default:
        return `https://www.google.com/search?q=${q}`;
    }
  }

  private normalizeUrl(input: string): string {
    const trimmed = input.trim();
    if (!trimmed) return store.getSettings().homepage || 'aether://newtab';
    if (trimmed.startsWith('aether://')) return trimmed;
    if (/^https?:\/\//i.test(trimmed) || /^file:\/\//i.test(trimmed)) {
      if (store.getSettings().httpsOnly && trimmed.startsWith('http://')) {
        return trimmed.replace(/^http:\/\//i, 'https://');
      }
      return trimmed;
    }
    if (/^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(\/.*)?$/.test(trimmed) && !trimmed.includes(' ')) {
      return `https://${trimmed}`;
    }
    return this.getSearchUrl(trimmed);
  }

  private isVideoUrl(url: string): boolean {
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
      const isYouTube = host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be' || host === 'youtube-nocookie.com';
      const isVimeo = host === 'vimeo.com' || host.endsWith('.vimeo.com');
      const isVideoFile = /\.(mp4|webm|mkv|mov|m4v)(\?|$)/i.test(parsed.pathname);
      return isYouTube || isVimeo || isVideoFile;
    } catch {
      return false;
    }
  }

  private syncContentOpacity() {
    const active = this.activeTabId ? this.tabs.get(this.activeTabId) : null;
    transparencyEngine.setOpaqueContent(Boolean(active && this.isVideoUrl(active.info.url)));
  }

  createTab(opts?: { url?: string; isPrivate?: boolean; pinned?: boolean; groupId?: string | null }): string {
    if (!this.win) return '';
    const id = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const initialUrl = opts?.url ? this.normalizeUrl(opts.url) : store.getSettings().homepage || 'aether://newtab';
    const isPrivate = Boolean(opts?.isPrivate);

    const info: TabInfo = {
      id,
      title: initialUrl.startsWith('aether://') ? this.getInternalTitle(initialUrl) : 'New Tab',
      url: initialUrl,
      favicon: '',
      isLoading: false,
      canGoBack: false,
      canGoForward: false,
      pinned: Boolean(opts?.pinned),
      isPrivate,
      groupId: opts?.groupId || null,
      isSecure: initialUrl.startsWith('https://') || initialUrl.startsWith('aether://'),
    };

    const tab: InternalTab = { info, view: null, lastActiveAt: Date.now(), hibernated: false };
    this.tabs.set(id, tab);
    this.tabOrder.push(id);

    if (!initialUrl.startsWith('aether://')) {
      this.ensureWebView(tab);
      tab.view!.webContents.loadURL(initialUrl).catch(() => {});
    }

    this.switchTab(id);
    this.syncContentOpacity();
    return id;
  }

  private getInternalTitle(url: string): string {
    const page = url.replace('aether://', '').split('?')[0];
    switch (page) {
      case 'search':
        return 'Aether Search';
      case 'settings':
        return 'Settings';
      case 'bookmarks':
        return 'Bookmarks';
      case 'history':
        return 'History';
      case 'downloads':
        return 'Downloads';
      case 'extensions':
        return 'Extensions';
      case 'store':
        return 'Extension Store';
      case 'adblock':
        return 'Aegis Shield';
      default:
        return 'New Tab';
    }
  }

  private ensureWebView(tab: InternalTab) {
    if (tab.view || !this.win) return;

    const webPreferences: Electron.WebPreferences = {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    };

    if (tab.info.isPrivate) {
      if (!this.incognitoSession) {
        this.incognitoSession = session.fromPartition(INCOGNITO_PARTITION);
      }
      adBlocker.attachSession(this.incognitoSession);
      webPreferences.session = this.incognitoSession;
    }

    const view = new WebContentsView({ webPreferences });
    // Opaque content surface: transparent WebContentsView backgrounds make
    // video frames and dark-mode sites look see-through.
    view.setBackgroundColor(WEBVIEW_BACKGROUND);

    const wc = view.webContents;

    // Aegis Shield cosmetic filtering: hide ad containers that survive network blocking.
    wc.on('dom-ready', () => adBlocker.applyCosmetic(wc));

    wc.setWindowOpenHandler(({ url }) => {
      this.createTab({ url, isPrivate: tab.info.isPrivate, groupId: tab.info.groupId });
      return { action: 'deny' };
    });

    wc.on('did-start-loading', () => {
      tab.info.isLoading = true;
      this.broadcast();
    });

    wc.on('did-stop-loading', () => {
      tab.info.isLoading = false;
      tab.info.canGoBack = wc.navigationHistory.canGoBack();
      tab.info.canGoForward = wc.navigationHistory.canGoForward();
      this.broadcast();
    });

    wc.on('page-title-updated', (_ev, title) => {
      tab.info.title = title || tab.info.url;
      this.broadcast();
    });

    wc.on('page-favicon-updated', (_ev, favicons) => {
      if (favicons.length > 0) {
        tab.info.favicon = favicons[0];
        this.broadcast();
      }
    });

    const onNav = (url: string) => {
      // Internal pages replace the visible tab. Late navigation events from the
      // detached WebContentsView must not restore the old video URL (and opacity).
      if (tab.info.url.startsWith('aether://')) return;
      tab.info.url = url;
      tab.info.isSecure = url.startsWith('https://') || url.startsWith('aether://');
      tab.info.canGoBack = wc.navigationHistory.canGoBack();
      tab.info.canGoForward = wc.navigationHistory.canGoForward();
      if (!tab.info.isPrivate) {
        store.addHistory({ title: tab.info.title || url, url, favicon: tab.info.favicon });
      }
      this.syncContentOpacity();
      this.broadcast();
    };

    wc.on('did-navigate', (_ev, url) => onNav(url));
    wc.on('did-navigate-in-page', (_ev, url) => onNav(url));

    // Forward key shortcuts from webview to main UI
    wc.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      const ctrl = input.control || input.meta;
      if (ctrl && input.key.toLowerCase() === 't') {
        event.preventDefault();
        this.createTab();
      } else if (ctrl && input.key.toLowerCase() === 'w') {
        event.preventDefault();
        if (this.activeTabId) this.closeTab(this.activeTabId);
      } else if (ctrl && input.key.toLowerCase() === 'l') {
        event.preventDefault();
        this.win?.webContents.send('browser:shortcut', 'focus-url');
      } else if ((ctrl && input.key.toLowerCase() === 'r') || input.key === 'F5') {
        event.preventDefault();
        if (this.activeTabId) this.reload(this.activeTabId);
      } else if (ctrl && input.shift && input.key.toLowerCase() === 'n') {
        event.preventDefault();
        this.win?.webContents.send('browser:shortcut', 'incognito');
      } else if (ctrl && input.shift && input.key.toLowerCase() === 'a') {
        event.preventDefault();
        this.win?.webContents.send('browser:shortcut', 'toggle-attendent');
      } else if (ctrl && input.shift && input.key.toLowerCase() === 'm') {
        event.preventDefault();
        this.win?.webContents.send('browser:shortcut', 'mini-player');
      } else if (ctrl && input.key.toLowerCase() === 'b') {
        event.preventDefault();
        this.win?.webContents.send('browser:shortcut', 'toggle-sidebar');
      } else if (ctrl && input.key === ',') {
        event.preventDefault();
        this.navigate(tab.info.id, 'aether://settings');
      } else if (input.key === 'F11') {
        event.preventDefault();
        if (this.win) this.win.setFullScreen(!this.win.isFullScreen());
      }
    });

    tab.view = view;
  }

  switchTab(id: string) {
    if (!this.win || !this.tabs.has(id)) return;
    if (this.activeTabId && this.activeTabId !== id) {
      const prev = this.tabs.get(this.activeTabId);
      if (prev) {
        prev.lastActiveAt = Date.now();
        if (prev.view) this.win.contentView.removeChildView(prev.view);
      }
    }

    this.activeTabId = id;
    const current = this.tabs.get(id)!;
    current.lastActiveAt = Date.now();

    // Optimizer hibernates idle tabs by releasing their renderer. Rebuild the
    // view on activation so the tab behaves like a normal background tab.
    if (current.hibernated && !current.info.url.startsWith('aether://')) {
      this.ensureWebView(current);
      current.view!.webContents.loadURL(current.info.url).catch(() => {});
      current.hibernated = false;
    }

    if (current.view && !current.info.url.startsWith('aether://') && !this.layout.hideWebView) {
      if (!this.win.contentView.children.includes(current.view)) {
        this.win.contentView.addChildView(current.view);
      }
      this.updateActiveViewBounds();
    }
    this.syncContentOpacity();
    this.broadcast();
  }

  closeTab(id: string) {
    const tab = this.tabs.get(id);
    if (!tab || !this.win) return;

    if (tab.view) {
      this.win.contentView.removeChildView(tab.view);
      (tab.view.webContents as any).destroy?.();
    }

    const idx = this.tabOrder.indexOf(id);
    this.tabs.delete(id);
    this.tabOrder = this.tabOrder.filter((t) => t !== id);

    if (this.tabOrder.length === 0) {
      this.createTab();
      return;
    }

    if (this.activeTabId === id) {
      const nextId = this.tabOrder[Math.min(idx, this.tabOrder.length - 1)];
      this.activeTabId = null;
      this.switchTab(nextId);
    } else {
      this.broadcast();
    }

    void this.clearIncognitoSessionIfIdle();
  }

  getIncognitoState() {
    const privateTabs = this.tabOrder.filter((id) => this.tabs.get(id)?.info.isPrivate);
    const activeTab = this.activeTabId ? this.tabs.get(this.activeTabId) : null;
    return {
      active: Boolean(activeTab?.info.isPrivate),
      count: privateTabs.length,
      partition: INCOGNITO_PARTITION,
    };
  }

  closeIncognitoTabs(): number {
    const privateIds = this.tabOrder.filter((id) => this.tabs.get(id)?.info.isPrivate);
    for (const id of privateIds) this.closeTab(id);
    void this.clearIncognitoSessionIfIdle();
    return privateIds.length;
  }

  private async clearIncognitoSessionIfIdle(): Promise<void> {
    if (!this.incognitoSession) return;
    if (this.tabOrder.some((id) => this.tabs.get(id)?.info.isPrivate)) return;
    const sess = this.incognitoSession;
    try {
      await sess.clearStorageData();
    } catch {
      // An in-memory session that is already gone needs no cleanup.
    }
  }

  navigate(id: string, input: string) {
    const tab = this.tabs.get(id);
    if (!tab || !this.win) return;

    const url = this.normalizeUrl(input);
    tab.info.url = url;
    tab.hibernated = false;
    tab.lastActiveAt = Date.now();
    tab.info.isSecure = url.startsWith('https://') || url.startsWith('aether://');

    if (url.startsWith('aether://')) {
      tab.info.title = this.getInternalTitle(url);
      tab.info.isLoading = false;
      if (tab.view) {
        this.win.contentView.removeChildView(tab.view);
      }
      this.syncContentOpacity();
      this.broadcast();
      return;
    }

    this.ensureWebView(tab);
    if (this.activeTabId === id && !this.layout.hideWebView) {
      this.win.contentView.addChildView(tab.view!);
      this.updateActiveViewBounds();
    }
    tab.view!.webContents.loadURL(url).catch(() => {});
    this.syncContentOpacity();
    this.broadcast();
  }

  goBack(id: string) {
    const tab = this.tabs.get(id);
    if (tab?.view?.webContents.navigationHistory.canGoBack()) {
      tab.view.webContents.navigationHistory.goBack();
    }
  }

  goForward(id: string) {
    const tab = this.tabs.get(id);
    if (tab?.view?.webContents.navigationHistory.canGoForward()) {
      tab.view.webContents.navigationHistory.goForward();
    }
  }

  reload(id: string) {
    const tab = this.tabs.get(id);
    if (tab?.view && !tab.info.url.startsWith('aether://')) {
      tab.view.webContents.reload();
    }
  }

  stop(id: string) {
    const tab = this.tabs.get(id);
    tab?.view?.webContents.stop();
  }

  pinTab(id: string, pinned: boolean) {
    const tab = this.tabs.get(id);
    if (!tab) return;
    tab.info.pinned = pinned;
    // Move pinned tabs to front
    this.tabOrder = [
      ...this.tabOrder.filter((tid) => this.tabs.get(tid)?.info.pinned),
      ...this.tabOrder.filter((tid) => !this.tabs.get(tid)?.info.pinned),
    ];
    this.broadcast();
  }

  duplicateTab(id: string) {
    const tab = this.tabs.get(id);
    if (!tab) return;
    this.createTab({ url: tab.info.url, isPrivate: tab.info.isPrivate, groupId: tab.info.groupId });
  }

  async capturePreview(id: string): Promise<string | null> {
    const tab = this.tabs.get(id);
    if (!tab?.view || tab.info.url.startsWith('aether://')) return null;
    try {
      const img = await tab.view.webContents.capturePage();
      const resized = img.resize({ width: 280 });
      const dataUrl = resized.toDataURL();
      tab.info.previewDataUrl = dataUrl;
      return dataUrl;
    } catch {
      return null;
    }
  }

  createGroup(name: string): TabGroup {
    const id = `grp-${Date.now()}`;
    const group: TabGroup = { id, name: name || 'Group', collapsed: false };
    this.groups.set(id, group);
    this.broadcast();
    return group;
  }

  assignGroup(tabId: string, groupId: string | null) {
    const tab = this.tabs.get(tabId);
    if (!tab) return;
    tab.info.groupId = groupId;
    this.broadcast();
  }

  toggleGroupCollapse(groupId: string) {
    const grp = this.groups.get(groupId);
    if (!grp) return;
    grp.collapsed = !grp.collapsed;
    this.broadcast();
  }

  showContextMenu(tabId: string) {
    if (!this.win) return;
    const tab = this.tabs.get(tabId);
    if (!tab) return;

    const groups = Array.from(this.groups.values());
    const menu = Menu.buildFromTemplate([
      { label: 'Reload Tab', click: () => this.reload(tabId) },
      { label: 'Duplicate Tab', click: () => this.duplicateTab(tabId) },
      {
        label: tab.info.pinned ? 'Unpin Tab' : 'Pin Tab',
        click: () => this.pinTab(tabId, !tab.info.pinned),
      },
      { type: 'separator' },
      {
        label: 'Add to New Group',
        click: () => {
          const g = this.createGroup(`Group ${this.groups.size + 1}`);
          this.assignGroup(tabId, g.id);
        },
      },
      ...(groups.length > 0
        ? [
            {
              label: 'Move to Group',
              submenu: [
                ...groups.map((g) => ({
                  label: g.name,
                  click: () => this.assignGroup(tabId, g.id),
                })),
                { label: 'Remove from Group', click: () => this.assignGroup(tabId, null) },
              ],
            },
          ]
        : []),
      { type: 'separator' },
      { label: 'Close Tab', click: () => this.closeTab(tabId) },
    ]);
    menu.popup({ window: this.win });
  }

  updateActiveViewBounds() {
    if (!this.win || !this.activeTabId) return;
    const tab = this.tabs.get(this.activeTabId);
    if (!tab?.view) return;

    if (this.layout.hideWebView || tab.info.url.startsWith('aether://')) {
      this.win.contentView.removeChildView(tab.view);
      return;
    }

    if (!this.win.contentView.children.includes(tab.view)) {
      this.win.contentView.addChildView(tab.view);
    }

    const [winW, winH] = this.win.getContentSize();
    const x = Math.max(0, Math.round(this.layout.left));
    const y = Math.max(0, Math.round(this.layout.top));
    const width = Math.max(100, Math.round(winW - x - this.layout.right));
    const height = Math.max(100, Math.round(winH - y - this.layout.bottom));
    tab.view.setBounds({ x, y, width, height });
  }

  async extractActivePageContext(): Promise<PageContext | null> {
    if (!this.activeTabId) return null;
    const tab = this.tabs.get(this.activeTabId);
    if (!tab) return null;
    if (tab.info.isPrivate) {
      return {
        title: 'Private Tab',
        url: 'private://redacted',
        selectedText: '',
        readableText: '',
        isPrivate: true,
      };
    }
    if (!tab.view || tab.info.url.startsWith('aether://')) {
      return {
        title: tab.info.title,
        url: tab.info.url,
        selectedText: '',
        readableText: '',
        isPrivate: false,
      };
    }

    try {
      const result = await tab.view.webContents.executeJavaScript(`
        (() => {
          const selected = window.getSelection ? window.getSelection().toString() : '';
          const clone = document.body ? document.body.cloneNode(true) : null;
          if (clone) {
            clone.querySelectorAll('script, style, noscript, input[type="password"], [autocomplete*="cc-"]').forEach(el => el.remove());
          }
          const text = clone ? (clone.innerText || '').replace(/\\s+/g, ' ').trim() : '';
          return {
            title: document.title || '',
            url: location.href,
            selectedText: selected,
            readableText: text.slice(0, 12000)
          };
        })();
      `);
      return { ...result, isPrivate: false };
    } catch {
      return {
        title: tab.info.title,
        url: tab.info.url,
        selectedText: '',
        readableText: '',
        isPrivate: false,
      };
    }
  }

  getState() {
    return {
      tabs: this.tabOrder.map((id) => this.tabs.get(id)!.info),
      activeTabId: this.activeTabId,
      groups: Array.from(this.groups.values()),
    };
  }

  private hibernateInactiveTabs(): void {
    if (!this.win || !store.getSettings().performanceMode) return;
    const now = Date.now();
    let changed = false;

    for (const id of this.tabOrder) {
      if (id === this.activeTabId) continue;
      const tab = this.tabs.get(id);
      if (!tab?.view || tab.hibernated || tab.info.pinned || tab.info.isLoading) continue;
      if (this.isVideoUrl(tab.info.url)) continue;
      if (now - tab.lastActiveAt < TAB_HIBERNATE_MS) continue;

      const wc = tab.view.webContents;
      try {
        if (this.win.contentView.children.includes(tab.view)) {
          this.win.contentView.removeChildView(tab.view);
        }
        (wc as any).destroy?.();
      } catch {
        // A view that already tore down is still safe to mark hibernated.
      }
      tab.view = null;
      tab.hibernated = true;
      tab.info.isLoading = false;
      changed = true;
    }

    if (changed) this.broadcast();
  }

  private broadcast() {
    if (this.broadcastTimer) return;
    this.broadcastTimer = setTimeout(() => {
      this.broadcastTimer = null;
      if (this.win && !this.win.isDestroyed()) {
        this.win.webContents.send('tabs:updated', this.getState());
      }
    }, 30);
    this.broadcastTimer.unref?.();
  }
}

export const tabManager = new TabManager();
