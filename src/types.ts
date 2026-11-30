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

export interface BrowserSettings {
  theme: 'dark' | 'light';
  accentColor: string;
  backgroundColor: string;
  transparencyEnabled: boolean;
  windowOpacity: number;
  backdropMaterial: 'acrylic' | 'mica' | 'tabbed' | 'none';
  verticalTabs: boolean;
  sidebarOpen: boolean;
  searchEngine: 'google' | 'duckduckgo' | 'bing' | 'perplexity' | 'aether';
  homepage: string;
  blockTrackers: boolean;
  httpsOnly: boolean;
  hardwareAcceleration: boolean;
  showTabPreviews: boolean;
  compactMode: boolean;
  performanceMode: boolean;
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
