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

export type TabShape = 'flat' | 'soft' | 'rounded' | 'pill';
export type TabBackgroundMode = 'theme' | 'solid' | 'glass' | 'gradient' | 'image';
export type TabIndicator = 'none' | 'underline' | 'top' | 'glow' | 'border';
export type TabHoverEffect = 'fade' | 'lift' | 'glow' | 'slide';
export type TabAnimation = 'instant' | 'snap' | 'smooth' | 'elastic';
export type TabTextTransform = 'none' | 'uppercase' | 'lowercase' | 'capitalize';
export type BackgroundFit = 'cover' | 'contain' | 'stretch' | 'tile';
export type BackgroundPosition = 'center' | 'top' | 'bottom' | 'left' | 'right';
export type SearchEnginePreset = 'google' | 'duckduckgo' | 'bing' | 'brave' | 'ecosia' | 'startpage' | 'yahoo' | 'perplexity' | 'aether' | 'custom';
export type VpnProtocol = 'http' | 'https' | 'socks4' | 'socks5';

export interface CustomSearchEngine {
  id: string;
  name: string;
  urlTemplate: string;
  suggestionUrl?: string;
}

export interface BrowserSettings {
  theme: 'dark' | 'light';
  accentColor: string;
  backgroundColor: string;
  backgroundImage: string;
  backgroundImageFit: BackgroundFit;
  backgroundImagePosition: BackgroundPosition;
  backgroundImageOpacity: number;
  backgroundImageBlur: number;
  transparencyEnabled: boolean;
  windowOpacity: number;
  backdropMaterial: 'acrylic' | 'mica' | 'tabbed' | 'none';
  verticalTabs: boolean;
  sidebarOpen: boolean;
  searchEngine: SearchEnginePreset;
  customSearchEngines: CustomSearchEngine[];
  homepage: string;
  blockTrackers: boolean;
  httpsOnly: boolean;
  hardwareAcceleration: boolean;
  showTabPreviews: boolean;
  compactMode: boolean;
  performanceMode: boolean;
  vpnEnabled: boolean;
  vpnProtocol: VpnProtocol;
  vpnHost: string;
  vpnPort: number;
  vpnBypassHosts: string;
  tabShape: TabShape;
  tabWidth: number;
  tabMinWidth: number;
  tabMaxWidth: number;
  tabHeight: number;
  tabSpacing: number;
  tabRadius: number;
  tabFontSize: number;
  tabFontWeight: number;
  tabFontFamily: string;
  tabFontStyle: 'normal' | 'italic';
  tabTextTransform: TabTextTransform;
  tabLetterSpacing: number;
  tabTextColor: string;
  tabInactiveOpacity: number;
  tabBackgroundMode: TabBackgroundMode;
  tabBackgroundColor: string;
  tabBackgroundImage: string;
  tabBackgroundFit: BackgroundFit;
  tabBackgroundPosition: BackgroundPosition;
  tabBackgroundOpacity: number;
  tabBackgroundBlur: number;
  tabBackgroundBrightness: number;
  tabBorderWidth: number;
  tabBorderColor: string;
  tabShadow: number;
  tabIndicator: TabIndicator;
  tabHoverEffect: TabHoverEffect;
  tabAnimation: TabAnimation;
  tabShowFavicon: boolean;
  tabShowTitle: boolean;
  tabShowCloseButton: boolean;
  tabCloseOnHover: boolean;
  tabShowGroupLabels: boolean;
  tabShowSecureIcon: boolean;
  tabFaviconSize: number;
  tabPreviewWidth: number;
  tabPreviewHeight: number;
  tabPreviewDelay: number;
  tabPreviewOpacity: number;
  tabStripBackgroundMode: 'theme' | 'solid' | 'gradient' | 'image';
  tabStripBackgroundColor: string;
  tabStripBackgroundImage: string;
  tabStripBackgroundOpacity: number;
  tabStripBlur: number;
  verticalTabWidth: number;
  verticalTabHeight: number;
  verticalTabGap: number;
  verticalTabAlign: 'left' | 'center' | 'right';
}

export interface BookmarkItem {
  id: string;
  title: string;
  url: string;
  favicon?: string;
  folder?: string;
  createdAt: number;
}

export interface HistoryItem {
  id: string;
  title: string;
  url: string;
  favicon?: string;
  visitedAt: number;
}

export interface ReadingListItem {
  id: string;
  title: string;
  url: string;
  excerpt?: string;
  addedAt: number;
}

export interface SavedSiteItem {
  id: string;
  title: string;
  url: string;
  favicon?: string;
  savedAt: number;
}

export interface DownloadItem {
  id: string;
  filename: string;
  url: string;
  savePath: string;
  totalBytes: number;
  receivedBytes: number;
  state: 'progressing' | 'completed' | 'cancelled' | 'interrupted';
  startedAt: number;
}

export interface PasswordEntry {
  id: string;
  origin: string;
  username: string;
  password: string;
  updatedAt: number;
}

export interface ExtensionInfo {
  id: string;
  name: string;
  version: string;
  path: string;
}

export interface ExtensionStoreItem {
  id: string;
  name: string;
  category: string;
  description: string;
  storeDescription: string;
  features: string[];
  privacy: string;
  permissions: string[];
  sourcePath: string;
  zipPath: string;
  chromeStoreId: string;
}

export interface ExtensionStoreCatalog {
  version: number;
  source: string;
  items: ExtensionStoreItem[];
}

export interface WebStoreStatus {
  configured: boolean;
  publisherId: string;
  clientId: string;
  clientSecretSet: boolean;
  refreshTokenSet: boolean;
  encryptionAvailable: boolean;
  itemIds: Record<string, string>;
  configuredItems: number;
  catalogItems: number;
  configPath: string;
  updatedAt: number;
  apiVersion: string;
}

export type AdBlockCategory = 'ads' | 'trackers' | 'annoyances' | 'malware' | 'telemetry';
export type AdBlockLevel = 'balanced' | 'strict' | 'aggressive';

export interface AdBlockEvent {
  id: string;
  url: string;
  targetHost: string;
  pageHost: string;
  category: AdBlockCategory;
  resourceType: string;
  rule: string;
  ts: number;
}

export interface AdBlockRuleCounts {
  ads: number;
  trackers: number;
  annoyances: number;
  malware: number;
  telemetry: number;
}

export interface AdBlockSnapshot {
  enabled: boolean;
  level: AdBlockLevel;
  categories: Record<AdBlockCategory, boolean>;
  allowlist: string[];
  stats: {
    totalBlocked: number;
    dataSavedBytes: number;
    byCategory: Record<AdBlockCategory, number>;
    byHost: Record<string, number>;
    sessionBlocked: number;
  };
  recent: AdBlockEvent[];
  ruleCounts: AdBlockRuleCounts;
  version: string;
  engine: string;
}

export interface MiniPlayerState {
  open: boolean;
  pinned: boolean;
  sourceUrl: string;
  videoId: string;
}

export interface AIMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface AIConversation {
  id: string;
  title: string;
  messages: AIMessage[];
  updatedAt: number;
}

declare global {
  interface Window {
    aether: any;
  }
}
