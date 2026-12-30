import React, { useEffect, useRef, useState } from 'react';
import { Glasses } from 'lucide-react';
import { WindowControls } from './components/WindowControls';
import { TabBar } from './components/TabBar';
import { NavBar } from './components/NavBar';
import { Sidebar } from './components/Sidebar';
import { NewTabPage } from './components/NewTabPage';
import { SettingsPage } from './components/SettingsPage';
import { ExtensionStorePage } from './components/ExtensionStorePage';
import { ShieldPage } from './components/ShieldPage';
import { SearchPage } from './components/SearchPage';
import { AttendentPanel } from './components/AttendentPanel';
import { IncognitoOverlay } from './components/IncognitoOverlay';
import { UpdateNotification } from './components/UpdateNotification';
import { playIncognitoShh } from './utils/incognitoSound';
import { IntroOverlay } from './components/IntroOverlay';
import {
  AdBlockSnapshot,
  BookmarkItem,
  BrowserSettings,
  DownloadItem,
  ExtensionInfo,
  HistoryItem,
  MiniPlayerState,
  ReadingListItem,
  SavedSiteItem,
  TabGroup,
  TabInfo,
} from './types';

function isYouTubeUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./i, '').toLowerCase();
    return (
      host === 'youtube.com' ||
      host.endsWith('.youtube.com') ||
      host === 'youtu.be' ||
      host === 'youtube-nocookie.com' ||
      host === 'youtube.googleapis.com'
    );
  } catch {
    return false;
  }
}

type Rgb = [number, number, number];

const THEME_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;
const ACCENT_PROPERTIES = ['--accent-warm', '--user-accent', '--user-accent-rgb'] as const;
const BACKGROUND_PROPERTIES = [
  '--bg-canvas',
  '--bg-canvas-glass',
  '--bg-chrome',
  '--bg-chrome-glass',
  '--bg-surface',
  '--bg-surface-hover',
  '--bg-elevated',
  '--bg-tab-active',
  '--text-primary',
  '--text-secondary',
  '--text-muted',
  '--border-hairline',
  '--border-strong',
  '--shadow-glass',
] as const;

function colorToRgb(hex: string): Rgb | null {
  const value = String(hex || '').trim();
  if (!THEME_COLOR_PATTERN.test(value)) return null;
  return [
    parseInt(value.slice(1, 3), 16),
    parseInt(value.slice(3, 5), 16),
    parseInt(value.slice(5, 7), 16),
  ];
}

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function mixRgb(base: Rgb, target: Rgb, amount: number): Rgb {
  return [
    clampChannel(base[0] * (1 - amount) + target[0] * amount),
    clampChannel(base[1] * (1 - amount) + target[1] * amount),
    clampChannel(base[2] * (1 - amount) + target[2] * amount),
  ];
}

function rgba(rgb: Rgb, alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function luminance(rgb: Rgb): number {
  const channels = rgb.map((value) => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : Math.pow((normalized + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function cssUrl(value: string): string {
  if (!value) return 'none';
  return `url("${value.replace(/"/g, '%22').replace(/[\r\n]/g, '')}")`;
}

function cssFit(fit: BrowserSettings['backgroundImageFit']): string {
  if (fit === 'stretch') return '100% 100%';
  if (fit === 'tile') return 'auto';
  return fit;
}

function applyThemeSettings(settings: BrowserSettings): void {
  const root = document.documentElement;
  root.setAttribute('data-theme', settings.theme);
  root.style.colorScheme = settings.theme;
  root.style.setProperty('--bg-custom-image', cssUrl(settings.backgroundImage));
  root.style.setProperty('--bg-custom-image-size', cssFit(settings.backgroundImageFit));
  root.style.setProperty('--bg-custom-image-repeat', settings.backgroundImageFit === 'tile' ? 'repeat' : 'no-repeat');
  root.style.setProperty('--bg-custom-image-position', settings.backgroundImagePosition);
  root.style.setProperty('--bg-custom-image-opacity', String(settings.backgroundImageOpacity));
  root.style.setProperty('--bg-custom-image-blur', `${settings.backgroundImageBlur}px`);

  const accent = colorToRgb(settings.accentColor);
  if (accent) {
    const accentHex = String(settings.accentColor).trim().toLowerCase();
    root.style.setProperty('--accent-warm', accentHex);
    root.style.setProperty('--user-accent', accentHex);
    root.style.setProperty('--user-accent-rgb', accent.join(', '));
  } else {
    ACCENT_PROPERTIES.forEach((property) => root.style.removeProperty(property));
  }

  const background = colorToRgb(settings.backgroundColor);
  if (!background) {
    BACKGROUND_PROPERTIES.forEach((property) => root.style.removeProperty(property));
    return;
  }

  const lightBackground = luminance(background) > 0.42;
  const chromeBase = lightBackground ? mixRgb(background, [0, 0, 0], 0.06) : mixRgb(background, [255, 255, 255], 0.08);
  const surfaceBase = lightBackground ? mixRgb(background, [0, 0, 0], 0.1) : mixRgb(background, [255, 255, 255], 0.18);
  const elevatedBase = lightBackground ? mixRgb(background, [255, 255, 255], 0.35) : mixRgb(background, [255, 255, 255], 0.06);

  const tokens: Record<(typeof BACKGROUND_PROPERTIES)[number], string> = {
    '--bg-canvas': String(settings.backgroundColor).trim().toLowerCase(),
    '--bg-canvas-glass': rgba(background, 0.72),
    '--bg-chrome': rgba(chromeBase, 0.96),
    '--bg-chrome-glass': rgba(chromeBase, 0.62),
    '--bg-surface': rgba(surfaceBase, 0.55),
    '--bg-surface-hover': lightBackground ? 'rgba(23, 24, 23, 0.12)' : 'rgba(255, 255, 255, 0.14)',
    '--bg-elevated': rgba(elevatedBase, 0.9),
    '--bg-tab-active': rgba(surfaceBase, 0.68),
    '--text-primary': lightBackground ? '#171817' : '#E8E7E2',
    '--text-secondary': lightBackground ? '#343532' : '#B8B8B3',
    '--text-muted': '#777873',
    '--border-hairline': lightBackground ? 'rgba(23, 24, 23, 0.14)' : 'rgba(232, 231, 226, 0.14)',
    '--border-strong': lightBackground ? 'rgba(23, 24, 23, 0.28)' : 'rgba(232, 231, 226, 0.26)',
    '--shadow-glass': lightBackground ? '0 20px 50px rgba(23, 24, 23, 0.16)' : '0 20px 50px rgba(9, 10, 9, 0.55)',
  };

  BACKGROUND_PROPERTIES.forEach((property) => root.style.setProperty(property, tokens[property]));
}

const DEFAULT_SETTINGS: BrowserSettings = {
  theme: 'dark',
  accentColor: '',
  backgroundColor: '',
  backgroundImage: '',
  backgroundImageFit: 'cover',
  backgroundImagePosition: 'center',
  backgroundImageOpacity: 0.45,
  backgroundImageBlur: 0,
  transparencyEnabled: true,
  windowOpacity: 0.94,
  backdropMaterial: 'acrylic',
  verticalTabs: false,
  sidebarOpen: false,
  searchEngine: 'google',
  customSearchEngines: [],
  homepage: 'aether://newtab',
  blockTrackers: true,
  httpsOnly: false,
  hardwareAcceleration: true,
  showTabPreviews: true,
  compactMode: false,
  performanceMode: false,
  vpnEnabled: false,
  vpnProtocol: 'socks5',
  vpnHost: '',
  vpnPort: 1080,
  vpnBypassHosts: '<local>;localhost;127.0.0.1;::1',
  tabShape: 'rounded',
  tabWidth: 132,
  tabMinWidth: 86,
  tabMaxWidth: 210,
  tabHeight: 32,
  tabSpacing: 2,
  tabRadius: 9,
  tabFontSize: 12,
  tabFontWeight: 400,
  tabFontFamily: '',
  tabFontStyle: 'normal',
  tabTextTransform: 'none',
  tabLetterSpacing: 0,
  tabTextColor: '',
  tabInactiveOpacity: 0.78,
  tabBackgroundMode: 'theme',
  tabBackgroundColor: '',
  tabBackgroundImage: '',
  tabBackgroundFit: 'cover',
  tabBackgroundPosition: 'center',
  tabBackgroundOpacity: 0.82,
  tabBackgroundBlur: 0,
  tabBackgroundBrightness: 1,
  tabBorderWidth: 1,
  tabBorderColor: '',
  tabShadow: 0,
  tabIndicator: 'none',
  tabHoverEffect: 'fade',
  tabAnimation: 'smooth',
  tabShowFavicon: true,
  tabShowTitle: true,
  tabShowCloseButton: true,
  tabCloseOnHover: true,
  tabShowGroupLabels: true,
  tabShowSecureIcon: false,
  tabFaviconSize: 14,
  tabPreviewWidth: 240,
  tabPreviewHeight: 150,
  tabPreviewDelay: 320,
  tabPreviewOpacity: 0.94,
  tabStripBackgroundMode: 'theme',
  tabStripBackgroundColor: '',
  tabStripBackgroundImage: '',
  tabStripBackgroundOpacity: 0.5,
  tabStripBlur: 18,
  verticalTabWidth: 224,
  verticalTabHeight: 32,
  verticalTabGap: 4,
  verticalTabAlign: 'left',
};

export const App: React.FC = () => {
  const [tabs, setTabs] = useState<TabInfo[]>([]);
  const [groups, setGroups] = useState<TabGroup[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [settings, setSettings] = useState<BrowserSettings>(DEFAULT_SETTINGS);
  const [attendentOpen, setAttendentOpen] = useState(false);
  const [shield, setShield] = useState<AdBlockSnapshot | null>(null);
  const [miniState, setMiniState] = useState<MiniPlayerState>({
    open: false,
    pinned: true,
    sourceUrl: '',
    videoId: '',
  });
  const miniStateRef = useRef<MiniPlayerState>(miniState);
  miniStateRef.current = miniState;
  const [winState, setWinState] = useState<{ isMaximized: boolean; isFullScreen: boolean }>({
    isMaximized: false,
    isFullScreen: false,
  });
  const [incognitoCue, setIncognitoCue] = useState(0);
  const [incognitoState, setIncognitoState] = useState<{
    active: boolean;
    count: number;
    partition: string;
  }>({ active: false, count: 0, partition: 'aether-incognito' });
  const openIncognitoRef = useRef<() => void>(() => {});
  const syncIncognitoRef = useRef<() => void>(() => {});

  const [updateStatus, setUpdateStatus] = useState<any>(null);
  const [updatePromptOpen, setUpdatePromptOpen] = useState(false);
  const [updateBusy, setUpdateBusy] = useState(false);
  const ignoredUpdateRef = useRef<string | null>(null);
  const [showIntro, setShowIntro] = useState(() => {
    try {
      if (localStorage.getItem('aether:introDone')) return false;
      if ((navigator as any).webdriver) return false;
      if (window.location.search.includes('noIntro')) return false;
      localStorage.setItem('aether:introDone', '1');
      return true;
    } catch { return false; }
  });
  const [introKey, setIntroKey] = useState(0);
  const finishIntro = () => {
    try { localStorage.setItem('aether:introDone', '1'); } catch {}
    setShowIntro(false);
  };
  const replayIntro = () => {
    try { localStorage.removeItem('aether:introDone'); } catch {}
    setAttendentOpen(false);
    setShowIntro(false);
    window.setTimeout(() => {
      setIntroKey((k) => k + 1);
      setShowIntro(true);
    }, 80);
  };

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [readingList, setReadingList] = useState<ReadingListItem[]>([]);
  const [savedSites, setSavedSites] = useState<SavedSiteItem[]>([]);
  const [extensions, setExtensions] = useState<ExtensionInfo[]>([]);

  const urlInputRef = useRef<HTMLInputElement>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) || null;
  const activeTabRef = useRef<TabInfo | null>(activeTab);
  activeTabRef.current = activeTab;
  const isInternalPage = Boolean(activeTab?.url.startsWith('aether://'));
  const incognitoActive = Boolean(activeTab?.isPrivate);
  const incognitoCount = tabs.filter((tab) => tab.isPrivate).length;

  // Drive the CSS variable layer. Without this attribute every theme token is undefined.
  useEffect(() => {
    applyThemeSettings(settings);
  }, [settings]);

  const applyUpdateStatus = (status: any) => {
    setUpdateStatus(status);
    const version = status?.update?.version || status?.stagedVersion || null;
    if (status?.state === 'available' || status?.state === 'downloaded') {
      if (version && ignoredUpdateRef.current !== version) setUpdatePromptOpen(true);
      return;
    }
    if (status?.state === 'up-to-date' || status?.state === 'skipped') setUpdatePromptOpen(false);
  };

  // Initial load & IPC listeners
  useEffect(() => {
    if (!window.aether) return;

    window.aether.browser.getSettings().then(setSettings);
    window.aether.tabs.list().then((s: any) => {
      setTabs(s.tabs || []);
      setGroups(s.groups || []);
      setActiveTabId(s.activeTabId || null);
    });
    window.aether.window.getState().then(setWinState);
    window.aether.browser.getBookmarks().then(setBookmarks);
    window.aether.browser.getHistory().then(setHistory);
    window.aether.browser.getDownloads().then(setDownloads);
    window.aether.browser.getReadingList().then(setReadingList);
    window.aether.browser.getSavedSites().then(setSavedSites);
    window.aether.browser.getExtensions().then(setExtensions);
    window.aether.miniPlayer?.state?.().then(setMiniState);
    window.aether.incognito?.state?.().then(setIncognitoState);
    window.aether.update?.status?.().then(applyUpdateStatus);

    const unsubTabs = window.aether.tabs.onUpdated((s: any) => {
      setTabs(s.tabs || []);
      setGroups(s.groups || []);
      setActiveTabId(s.activeTabId || null);
      window.aether.browser.getHistory().then(setHistory);
      syncIncognitoRef.current();
    });
    const unsubWin = window.aether.window.onStateChange(setWinState);
    const unsubDl = window.aether.browser.onDownloadUpdated(setDownloads);
    const unsubShield = window.aether.adblock?.onUpdate?.((next: AdBlockSnapshot) => setShield(next));
    window.aether.adblock?.getState?.().then((next: AdBlockSnapshot) => setShield(next));
    const unsubMini = window.aether.miniPlayer?.onStateChange?.((next: MiniPlayerState) => setMiniState(next));
    const unsubUpdate = window.aether.update?.onStateChange?.(applyUpdateStatus);
    const unsubSettings = window.aether.browser?.onSettingsChanged?.((next: BrowserSettings) => setSettings(next));
    const unsubShortcut = window.aether.browser.onShortcut((action: string) => {
      if (action === 'focus-url') urlInputRef.current?.focus();
      else if (action === 'toggle-attendent') setAttendentOpen((v) => !v);
      else if (action === 'incognito') openIncognitoRef.current();
      else if (action === 'mini-player') {
        const url = activeTabRef.current?.url;
        if (url && isYouTubeUrl(url)) window.aether.miniPlayer?.open?.(url);
        else if (miniStateRef.current.open && miniStateRef.current.sourceUrl) {
          window.aether.miniPlayer?.open?.(miniStateRef.current.sourceUrl);
        }
      } else if (action === 'toggle-sidebar') {
        setSettings((prev) => {
          const next = { ...prev, sidebarOpen: !prev.sidebarOpen };
          window.aether.browser.updateSettings({ sidebarOpen: next.sidebarOpen });
          return next;
        });
      }
    });

    return () => {
      unsubTabs?.();
      unsubWin?.();
      unsubDl?.();
      unsubSettings?.();
      unsubShortcut?.();
      unsubShield?.();
      unsubMini?.();
      unsubUpdate?.();
    };
  }, []);

  // Ctrl+Shift+N also works while focus is on the Aether UI. Webview focus is
  // handled by tabManager's before-input-event bridge above.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        openIncognitoRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Synchronize native WebContentsView bounds with UI layout
  useEffect(() => {
    if (!window.aether) return;
    const titleHeight = settings.verticalTabs ? 38 : Math.max(38, settings.tabHeight + 6);
    const top = titleHeight + 46;
    const left = (settings.sidebarOpen ? 280 : 0) + (settings.verticalTabs ? settings.verticalTabWidth : 0);
    const right = attendentOpen ? 370 : 0;
    window.aether.window.setLayoutBounds({
      left,
      top,
      right,
      bottom: 0,
      hideWebView: isInternalPage,
    });
  }, [
    settings.sidebarOpen,
    settings.verticalTabs,
    settings.tabHeight,
    settings.verticalTabWidth,
    attendentOpen,
    isInternalPage,
  ]);

  const updateSettings = async (patch: Partial<BrowserSettings>) => {
    const updated = await window.aether.browser.updateSettings(patch);
    setSettings(updated);
  };

  const setTransparency = async (opts: {
    enabled: boolean;
    opacity: number;
    material: BrowserSettings['backdropMaterial'];
  }) => {
    const updated = await window.aether.transparency.setMode(opts);
    setSettings(updated);
  };

  const navigateActive = (url: string) => {
    if (activeTab) {
      window.aether.tabs.navigate(activeTab.id, url);
    } else {
      window.aether.tabs.create({ url });
    }
  };

  const ignoreUpdate = () => {
    const version = updateStatus?.update?.version || updateStatus?.stagedVersion || null;
    if (version) ignoredUpdateRef.current = version;
    setUpdatePromptOpen(false);
  };

  const updateNow = async () => {
    const version = updateStatus?.update?.version || updateStatus?.stagedVersion || null;
    if (!version || !window.aether?.update) return;
    setUpdateBusy(true);
    try {
      let status = updateStatus;
      if (status?.state !== 'downloaded') status = await window.aether.update.download();
      applyUpdateStatus(status);
      if (status?.state === 'downloaded' || status?.stagedVersion) {
        const installed = await window.aether.update.install();
        applyUpdateStatus(installed);
      }
    } catch (error) {
      setUpdateStatus((prev: any) => ({ ...(prev || {}), error: String(error) }));
    } finally {
      setUpdateBusy(false);
    }
  };

  const syncIncognitoState = async () => {
    const next = await window.aether.incognito?.state?.();
    if (next) setIncognitoState(next);
  };

  const openIncognito = async () => {
    playIncognitoShh();
    const next = (await window.aether.incognito?.open?.()) || (await window.aether.window.openPrivateWindow());
    if (next) setIncognitoState(next);
    setIncognitoCue((cue) => cue + 1);
  };

  const closeIncognito = async () => {
    const next = await window.aether.incognito?.closeAll?.();
    if (next) setIncognitoState(next);
  };

  openIncognitoRef.current = openIncognito;
  syncIncognitoRef.current = syncIncognitoState;

  const openMiniPlayer = () => {
    const url = activeTab?.url || '';
    if (miniState.open && miniState.sourceUrl) {
      window.aether.miniPlayer?.open?.(miniState.sourceUrl);
    } else if (isYouTubeUrl(url)) {
      window.aether.miniPlayer?.open?.(url);
    }
  };

  const isBookmarked = Boolean(activeTab && bookmarks.some((b) => b.url === activeTab.url));

  const toggleBookmark = async () => {
    if (!activeTab || activeTab.url.startsWith('aether://')) return;
    const existing = bookmarks.find((b) => b.url === activeTab.url);
    if (existing) {
      setBookmarks(await window.aether.browser.removeBookmark(existing.id));
    } else {
      setBookmarks(
        await window.aether.browser.addBookmark({
          title: activeTab.title || activeTab.url,
          url: activeTab.url,
          favicon: activeTab.favicon,
        })
      );
    }
  };

  const internalParts = (activeTab?.url || '').replace('aether://', '').split('?');
  const internalPageName = internalParts[0] || 'newtab';
  const internalQuery = new URLSearchParams(internalParts[1] || '');

  return (
    <div
      className={`aether-shell ${settings.transparencyEnabled ? 'transparent-mode' : ''} ${
        incognitoActive ? 'incognito-mode' : ''
      } ${settings.backgroundImage ? 'custom-background' : ''}`}
    >
      {showIntro && <IntroOverlay key={String(showIntro)} onDone={finishIntro} />}
      {incognitoCue > 0 && <IncognitoOverlay cue={incognitoCue} />}

      {updatePromptOpen && updateStatus && (
        <UpdateNotification
          version={updateStatus.update?.version || updateStatus.stagedVersion || 'available'}
          notes={updateStatus.update?.notes || ''}
          progress={updateStatus.progress || 0}
          busy={updateBusy || updateStatus.state === 'downloading' || updateStatus.state === 'installing'}
          error={updateStatus.error || null}
          onIgnore={ignoreUpdate}
          onUpdate={updateNow}
        />
      )}

      {/* Custom Frameless Title Bar + Horizontal Tabs */}
      <div
        className="drag-region"
        style={{
          height: settings.verticalTabs ? 38 : Math.max(38, settings.tabHeight + 6),
          display: 'flex',
          alignItems: 'center',
          paddingLeft: 12,
          paddingRight: 8,
          gap: 10,
          borderBottom: settings.verticalTabs ? '1px solid var(--border-hairline)' : 'none',
          background: settings.transparencyEnabled ? 'var(--bg-chrome-glass)' : 'var(--bg-chrome)',
          backdropFilter: 'blur(24px)',
          flexShrink: 0,
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: '0.22em',
            color: 'var(--text-secondary)',
            paddingRight: 6,
            flexShrink: 0,
          }}
        >
          AETHER
        </div>

        {incognitoActive && (
          <div
            className="incognito-badge"
            title={`${incognitoCount} incognito tab${incognitoCount === 1 ? '' : 's'} â€” ${incognitoState.partition}`}
          >
            <Glasses size={11} /> Incognito
          </div>
        )}

        {!settings.verticalTabs ? (
          <TabBar
            tabs={tabs}
            groups={groups}
            activeTabId={activeTabId}
            vertical={false}
            customization={settings}
            showPreviews={settings.showTabPreviews}
            onSelect={(id) => window.aether.tabs.switch(id)}
            onClose={(id) => window.aether.tabs.close(id)}
            onNewTab={() => window.aether.tabs.create()}
            onContextMenu={(id) => window.aether.tabs.showContextMenu(id)}
            onToggleGroup={(gid) => window.aether.tabs.toggleGroupCollapse(gid)}
            onRequestPreview={(id) => window.aether.tabs.capturePreview(id)}
          />
        ) : (
          <div style={{ flex: 1 }} />
        )}

        <WindowControls isMaximized={winState.isMaximized} isFullScreen={winState.isFullScreen} />
      </div>

      {/* Navigation Bar */}
      <NavBar
        activeTab={activeTab}
        settings={settings}
        isBookmarked={isBookmarked}
        attendentOpen={attendentOpen}
        miniPlayerOpen={miniState.open}
        miniPlayerPinned={miniState.pinned}
        miniAvailable={Boolean((activeTab && isYouTubeUrl(activeTab.url)) || miniState.open)}
        onOpenMiniPlayer={openMiniPlayer}
        shieldBlocked={shield?.stats.sessionBlocked ?? 0}
        urlInputRef={urlInputRef}
        onNavigate={navigateActive}
        onBack={() => activeTab && window.aether.tabs.goBack(activeTab.id)}
        onForward={() => activeTab && window.aether.tabs.goForward(activeTab.id)}
        onReload={() => activeTab && window.aether.tabs.reload(activeTab.id)}
        onStop={() => activeTab && window.aether.tabs.stop(activeTab.id)}
        onToggleBookmark={toggleBookmark}
        onToggleSidebar={() => updateSettings({ sidebarOpen: !settings.sidebarOpen })}
        onOpenInternal={(page) => navigateActive(page)}
        onToggleTheme={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
        onToggleTransparency={() =>
          setTransparency({
            enabled: !settings.transparencyEnabled,
            opacity: settings.windowOpacity,
            material: settings.backdropMaterial,
          })
        }
        onOpacityChange={(val) =>
          setTransparency({
            enabled: true,
            opacity: val,
            material: settings.backdropMaterial,
          })
        }
        onToggleAttendent={() => setAttendentOpen((v) => !v)}
      />

      {/* Main Content Area */}
      <div style={{ flex: 1, display: 'flex', minHeight: 0, position: 'relative' }}>
        {settings.verticalTabs && (
          <TabBar
            tabs={tabs}
            groups={groups}
            activeTabId={activeTabId}
            vertical={true}
            customization={settings}
            showPreviews={settings.showTabPreviews}
            onSelect={(id) => window.aether.tabs.switch(id)}
            onClose={(id) => window.aether.tabs.close(id)}
            onNewTab={() => window.aether.tabs.create()}
            onContextMenu={(id) => window.aether.tabs.showContextMenu(id)}
            onToggleGroup={(gid) => window.aether.tabs.toggleGroupCollapse(gid)}
            onRequestPreview={(id) => window.aether.tabs.capturePreview(id)}
          />
        )}

        {settings.sidebarOpen && (
          <Sidebar
            bookmarks={bookmarks}
            history={history}
            downloads={downloads}
            readingList={readingList}
            savedSites={savedSites}
            extensions={extensions}
            onNavigate={navigateActive}
            onRemoveBookmark={async (id) => setBookmarks(await window.aether.browser.removeBookmark(id))}
            onClearHistory={async () => setHistory(await window.aether.browser.clearHistory())}
            onRemoveReading={async (id) => setReadingList(await window.aether.browser.removeReadingList(id))}
            onRemoveSaved={async (id) => setSavedSites(await window.aether.browser.removeSavedSite(id))}
            onDownloadAction={(id, action) => window.aether.browser.downloadAction(id, action)}
            onOpenSettings={() => navigateActive('aether://settings')}
          />
        )}

        {/* Viewport: either internal aether:// page or transparent hole for WebContentsView */}
        <div style={{ flex: 1, display: 'flex', minWidth: 0, position: 'relative' }}>
          {(!activeTab || (isInternalPage && internalPageName === 'newtab')) && (
            <NewTabPage
              settings={settings}
              bookmarks={bookmarks}
              isPrivate={Boolean(activeTab?.isPrivate)}
              onNavigate={navigateActive}
              onOpenAttendent={() => setAttendentOpen(true)}
              onOpenPrivate={openIncognito}
              onCloseIncognito={closeIncognito}
              onOpenSettings={() => navigateActive('aether://settings')}
            />
          )}

          {isInternalPage && internalPageName === 'adblock' && (
            <ShieldPage currentUrl={activeTab?.url || ''} onNavigate={navigateActive} />
          )}

          {isInternalPage && internalPageName === 'search' && (
            <SearchPage
              url={activeTab?.url || 'aether://search'}
              onNavigate={navigateActive}
              onOpenSettings={() => navigateActive('aether://settings?section=aether')}
            />
          )}

          {isInternalPage && internalPageName === 'store' && (
            <ExtensionStorePage onOpenExtensions={() => navigateActive('aether://extensions')} />
          )}

          {isInternalPage &&
            internalPageName !== 'newtab' &&
            internalPageName !== 'adblock' &&
            internalPageName !== 'search' &&
            internalPageName !== 'store' && (
            <SettingsPage
              initialSection={
                (internalQuery.get('section') as any) ||
                (internalPageName === 'downloads'
                  ? 'downloads'
                  : internalPageName === 'extensions'
                  ? 'extensions'
                  : 'appearance')
              }
              settings={settings}
              downloads={downloads}
              extensions={extensions}
              onUpdateSettings={updateSettings}
              onSetTransparency={setTransparency}
              onDownloadAction={(id, action) => window.aether.browser.downloadAction(id, action)}
              onLoadExtension={async () => setExtensions(await window.aether.browser.loadExtension())}
              onRemoveExtension={async (id) => setExtensions(await window.aether.browser.removeExtension(id))}
            />
          )}
        </div>

        {/* ATTENDENT AI Companion Panel */}
        {attendentOpen && <AttendentPanel onClose={() => setAttendentOpen(false)} onReplayIntro={() => { try { localStorage.removeItem('aether:introDone'); } catch {} setAttendentOpen(false); setShowIntro(false); setTimeout(() => setShowIntro(true), 60); }} />}
      </div>
    </div>
  );
};
