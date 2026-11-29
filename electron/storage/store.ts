import { app, safeStorage } from 'electron';
import * as fs from 'fs';
import * as path from 'path';

export interface BrowserSettings {
  theme: 'dark' | 'light';
  accentColor: string;
  backgroundColor: string;
  transparencyEnabled: boolean;
  windowOpacity: number; // 0.35 to 1.0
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

export type AdBlockCategory = 'ads' | 'trackers' | 'annoyances' | 'malware' | 'telemetry';
export type AdBlockLevel = 'balanced' | 'strict' | 'aggressive';

export interface AdBlockStats {
  totalBlocked: number;
  dataSavedBytes: number;
  byCategory: Record<AdBlockCategory, number>;
  byHost: Record<string, number>;
}

export interface AdBlockState {
  enabled: boolean;
  level: AdBlockLevel;
  categories: Record<AdBlockCategory, boolean>;
  allowlist: string[];
  stats: AdBlockStats;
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

export interface PasswordEntry {
  id: string;
  origin: string;
  username: string;
  encryptedPassword: string; // base64 from safeStorage
  updatedAt: number;
}

export type AIProvider = 'aether' | 'auto' | 'gemini' | 'openai' | 'anthropic' | 'custom';

export interface AIConfig {
  provider: AIProvider;
  model: string;
  encryptedApiKey: string;
  baseUrl?: string;
}

export interface AetherSearchConfig {
  enabled: boolean;
  encryptedApiKey: string;
  cx: string;
}

export interface UpdatePreferences {
  autoCheck: boolean;
  autoDownload: boolean;
  lastCheckedAt: number | null;
  skippedVersion: string | null;
  downloadedVersion: string | null;
  downloadedPath: string | null;
  downloadedSha256: string | null;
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

interface StoreData {
  settings: BrowserSettings;
  bookmarks: BookmarkItem[];
  history: HistoryItem[];
  readingList: ReadingListItem[];
  savedSites: SavedSiteItem[];
  permissions: Record<string, Record<string, boolean>>;
  passwords: PasswordEntry[];
  aiConfig: AIConfig;
  aiConversations: AIConversation[];
  aetherSearch: AetherSearchConfig;
  extensionPaths: string[];
  adblock: AdBlockState;
  update: UpdatePreferences;
  performanceBackup?: Partial<BrowserSettings>;
}

const EMPTY_CATEGORY_COUNTS: Record<AdBlockCategory, number> = {
  ads: 0,
  trackers: 0,
  annoyances: 0,
  malware: 0,
  telemetry: 0,
};

const DEFAULT_ADBLOCK: AdBlockState = {
  enabled: true,
  level: 'balanced',
  categories: {
    ads: true,
    trackers: true,
    annoyances: true,
    malware: true,
    telemetry: true,
  },
  allowlist: [],
  stats: {
    totalBlocked: 0,
    dataSavedBytes: 0,
    byCategory: { ...EMPTY_CATEGORY_COUNTS },
    byHost: {},
  },
};


function normalizeAdBlock(input: any): AdBlockState {
  const src = input && typeof input === 'object' ? input : {};
  const stats = src.stats && typeof src.stats === 'object' ? src.stats : {};
  const byCategory = stats.byCategory && typeof stats.byCategory === 'object' ? stats.byCategory : {};
  const byHost = stats.byHost && typeof stats.byHost === 'object' ? stats.byHost : {};
  const categories = src.categories && typeof src.categories === 'object' ? src.categories : {};
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_ADBLOCK.enabled,
    level: ['balanced', 'strict', 'aggressive'].includes(src.level) ? src.level : DEFAULT_ADBLOCK.level,
    categories: {
      ads: categories.ads !== false,
      trackers: categories.trackers !== false,
      annoyances: categories.annoyances !== false,
      malware: categories.malware !== false,
      telemetry: categories.telemetry !== false,
    },
    allowlist: Array.isArray(src.allowlist)
      ? src.allowlist.filter((h: unknown) => typeof h === 'string' && h.length > 0).slice(0, 500)
      : [],
    stats: {
      totalBlocked: Number(stats.totalBlocked) || 0,
      dataSavedBytes: Number(stats.dataSavedBytes) || 0,
      byCategory: {
        ads: Number(byCategory.ads) || 0,
        trackers: Number(byCategory.trackers) || 0,
        annoyances: Number(byCategory.annoyances) || 0,
        malware: Number(byCategory.malware) || 0,
        telemetry: Number(byCategory.telemetry) || 0,
      },
      byHost,
    },
  };
}

const AI_PROVIDERS: AIProvider[] = ['aether', 'auto', 'gemini', 'openai', 'anthropic', 'custom'];

function normalizeAIConfig(input: any): AIConfig {
  const src = input && typeof input === 'object' ? input : {};
  return {
    provider: AI_PROVIDERS.includes(src.provider) ? src.provider : DEFAULT_DATA_FALLBACK_AI.provider,
    model: typeof src.model === 'string' && src.model.trim() ? src.model : DEFAULT_DATA_FALLBACK_AI.model,
    encryptedApiKey: typeof src.encryptedApiKey === 'string' ? src.encryptedApiKey : '',
    baseUrl: typeof src.baseUrl === 'string' ? src.baseUrl : '',
  };
}

const DEFAULT_DATA_FALLBACK_AI: AIConfig = {
  provider: 'aether',
  model: 'aether-core-1',
  encryptedApiKey: '',
  baseUrl: '',
};

const DEFAULT_AETHER_SEARCH: AetherSearchConfig = {
  enabled: true,
  encryptedApiKey: '',
  cx: '',
};

function normalizeAetherSearch(input: any): AetherSearchConfig {
  const src = input && typeof input === 'object' ? input : {};
  return {
    enabled: src.enabled !== false,
    encryptedApiKey: typeof src.encryptedApiKey === 'string' ? src.encryptedApiKey : '',
    cx: typeof src.cx === 'string' ? src.cx : '',
  };
}

const DEFAULT_UPDATE: UpdatePreferences = {
  autoCheck: true,
  autoDownload: false,
  lastCheckedAt: null,
  skippedVersion: null,
  downloadedVersion: null,
  downloadedPath: null,
  downloadedSha256: null,
};

function normalizeUpdate(input: any): UpdatePreferences {
  const src = input && typeof input === 'object' ? input : {};
  return {
    autoCheck: src.autoCheck !== false,
    autoDownload: src.autoDownload === true,
    lastCheckedAt: Number.isFinite(src.lastCheckedAt) ? Number(src.lastCheckedAt) : null,
    skippedVersion: typeof src.skippedVersion === 'string' && src.skippedVersion ? src.skippedVersion : null,
    downloadedVersion: typeof src.downloadedVersion === 'string' && src.downloadedVersion ? src.downloadedVersion : null,
    downloadedPath: typeof src.downloadedPath === 'string' && src.downloadedPath ? src.downloadedPath : null,
    downloadedSha256: typeof src.downloadedSha256 === 'string' && src.downloadedSha256 ? src.downloadedSha256 : null,
  };
}

function normalizeThemeColor(input: any): string {
  const value = typeof input === 'string' ? input.trim().toLowerCase() : '';
  return /^#[0-9a-f]{6}$/.test(value) ? value : '';
}

const DEFAULT_SETTINGS: BrowserSettings = {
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
  performanceMode: false,
};

const DEFAULT_DATA: StoreData = {
  settings: DEFAULT_SETTINGS,
  bookmarks: [
    {
      id: 'bm-1',
      title: 'Wikipedia',
      url: 'https://www.wikipedia.org',
      createdAt: Date.now(),
    },
    {
      id: 'bm-2',
      title: 'GitHub',
      url: 'https://github.com',
      createdAt: Date.now(),
    },
  ],
  history: [],
  readingList: [],
  savedSites: [],
  permissions: {},
  passwords: [],
  aiConfig: {
    provider: 'aether',
    model: 'aether-core-1',
    encryptedApiKey: '',
    baseUrl: '',
  },
  aiConversations: [],
  aetherSearch: DEFAULT_AETHER_SEARCH,
  extensionPaths: [],
  adblock: DEFAULT_ADBLOCK,
  update: DEFAULT_UPDATE,
};

class PersistentStore {
  private filePath: string;
  private data: StoreData;

  constructor() {
    const userData = app.getPath('userData');
    this.filePath = path.join(userData, 'aether-store.json');
    this.data = this.load();
  }

  private load(): StoreData {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        return {
          ...DEFAULT_DATA,
          ...parsed,
          settings: {
            ...DEFAULT_SETTINGS,
            ...(parsed.settings || {}),
            searchEngine: ['google', 'duckduckgo', 'bing', 'perplexity', 'aether'].includes(
              parsed.settings?.searchEngine
            )
              ? parsed.settings.searchEngine
              : DEFAULT_SETTINGS.searchEngine,
            accentColor: normalizeThemeColor(parsed.settings?.accentColor),
            backgroundColor: normalizeThemeColor(parsed.settings?.backgroundColor),
            performanceMode: parsed.settings?.performanceMode === true,
          },
          aiConfig: normalizeAIConfig(parsed.aiConfig),
          aetherSearch: normalizeAetherSearch(parsed.aetherSearch),
          adblock: normalizeAdBlock(parsed.adblock),
          update: normalizeUpdate(parsed.update),
        };
      }
    } catch {
      // Fallback to defaults if store is corrupted
    }
    return structuredClone(DEFAULT_DATA);
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to persist store:', err);
    }
  }

  encryptSecret(plain: string): string {
    if (!plain) return '';
    if (safeStorage.isEncryptionAvailable()) {
      return safeStorage.encryptString(plain).toString('base64');
    }
    return Buffer.from(plain, 'utf-8').toString('base64');
  }

  decryptSecret(encoded: string): string {
    if (!encoded) return '';
    try {
      const buf = Buffer.from(encoded, 'base64');
      if (safeStorage.isEncryptionAvailable()) {
        return safeStorage.decryptString(buf);
      }
      return buf.toString('utf-8');
    } catch {
      return '';
    }
  }

  getSettings(): BrowserSettings {
    return this.data.settings;
  }

  updateSettings(patch: Partial<BrowserSettings>): BrowserSettings {
    const safePatch: Partial<BrowserSettings> = { ...patch };
    if ('accentColor' in safePatch) safePatch.accentColor = normalizeThemeColor(safePatch.accentColor);
    if ('backgroundColor' in safePatch) safePatch.backgroundColor = normalizeThemeColor(safePatch.backgroundColor);
    this.data.settings = { ...this.data.settings, ...safePatch };
    this.save();
    return this.data.settings;
  }

  getBookmarks(): BookmarkItem[] {
    return this.data.bookmarks;
  }

  addBookmark(item: Omit<BookmarkItem, 'id' | 'createdAt'>): BookmarkItem[] {
    const existing = this.data.bookmarks.find((b) => b.url === item.url);
    if (!existing) {
      this.data.bookmarks.unshift({
        ...item,
        id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      });
      this.save();
    }
    return this.data.bookmarks;
  }

  removeBookmark(id: string): BookmarkItem[] {
    this.data.bookmarks = this.data.bookmarks.filter((b) => b.id !== id);
    this.save();
    return this.data.bookmarks;
  }

  getHistory(): HistoryItem[] {
    return this.data.history;
  }

  addHistory(item: Omit<HistoryItem, 'id' | 'visitedAt'>): void {
    if (!item.url || item.url.startsWith('aether://')) return;
    this.data.history.unshift({
      ...item,
      id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      visitedAt: Date.now(),
    });
    if (this.data.history.length > 500) {
      this.data.history = this.data.history.slice(0, 500);
    }
    this.save();
  }

  clearHistory(): HistoryItem[] {
    this.data.history = [];
    this.save();
    return [];
  }

  getReadingList(): ReadingListItem[] {
    return this.data.readingList;
  }

  addReadingList(item: Omit<ReadingListItem, 'id' | 'addedAt'>): ReadingListItem[] {
    if (!this.data.readingList.some((r) => r.url === item.url)) {
      this.data.readingList.unshift({
        ...item,
        id: `rl-${Date.now()}`,
        addedAt: Date.now(),
      });
      this.save();
    }
    return this.data.readingList;
  }

  removeReadingList(id: string): ReadingListItem[] {
    this.data.readingList = this.data.readingList.filter((r) => r.id !== id);
    this.save();
    return this.data.readingList;
  }

  getSavedSites(): SavedSiteItem[] {
    return this.data.savedSites;
  }

  addSavedSite(item: Omit<SavedSiteItem, 'id' | 'savedAt'>): SavedSiteItem[] {
    if (!this.data.savedSites.some((s) => s.url === item.url)) {
      this.data.savedSites.unshift({
        ...item,
        id: `ss-${Date.now()}`,
        savedAt: Date.now(),
      });
      this.save();
    }
    return this.data.savedSites;
  }

  removeSavedSite(id: string): SavedSiteItem[] {
    this.data.savedSites = this.data.savedSites.filter((s) => s.id !== id);
    this.save();
    return this.data.savedSites;
  }

  getPermissions(): Record<string, Record<string, boolean>> {
    return this.data.permissions;
  }

  setPermission(origin: string, permission: string, allowed: boolean): Record<string, Record<string, boolean>> {
    if (!this.data.permissions[origin]) {
      this.data.permissions[origin] = {};
    }
    this.data.permissions[origin][permission] = allowed;
    this.save();
    return this.data.permissions;
  }

  getPasswords(): Array<{ id: string; origin: string; username: string; password: string; updatedAt: number }> {
    return this.data.passwords.map((p) => ({
      id: p.id,
      origin: p.origin,
      username: p.username,
      password: this.decryptSecret(p.encryptedPassword),
      updatedAt: p.updatedAt,
    }));
  }

  savePassword(entry: { origin: string; username: string; password: string }) {
    const encryptedPassword = this.encryptSecret(entry.password);
    const existing = this.data.passwords.find(
      (p) => p.origin === entry.origin && p.username === entry.username
    );
    if (existing) {
      existing.encryptedPassword = encryptedPassword;
      existing.updatedAt = Date.now();
    } else {
      this.data.passwords.unshift({
        id: `pw-${Date.now()}`,
        origin: entry.origin,
        username: entry.username,
        encryptedPassword,
        updatedAt: Date.now(),
      });
    }
    this.save();
    return this.getPasswords();
  }

  deletePassword(id: string) {
    this.data.passwords = this.data.passwords.filter((p) => p.id !== id);
    this.save();
    return this.getPasswords();
  }

  getAIConfig(): { provider: AIConfig['provider']; model: string; apiKey: string; baseUrl?: string } {
    return {
      provider: this.data.aiConfig.provider,
      model: this.data.aiConfig.model,
      apiKey: this.decryptSecret(this.data.aiConfig.encryptedApiKey),
      baseUrl: this.data.aiConfig.baseUrl || '',
    };
  }

  setAIConfig(config: {
    provider: AIConfig['provider'];
    model: string;
    apiKey: string;
    baseUrl?: string;
    keepKey?: boolean;
  }) {
    const keepKey = Boolean(config.keepKey) && !config.apiKey;
    this.data.aiConfig = {
      provider: AI_PROVIDERS.includes(config.provider) ? config.provider : 'auto',
      model: config.model && config.model.trim() ? config.model.trim() : 'auto',
      encryptedApiKey: keepKey
        ? this.data.aiConfig.encryptedApiKey
        : this.encryptSecret(config.apiKey || ''),
      baseUrl: config.baseUrl || '',
    };
    this.save();
    return {
      provider: this.data.aiConfig.provider,
      model: this.data.aiConfig.model,
      hasKey: Boolean(this.decryptSecret(this.data.aiConfig.encryptedApiKey)),
      baseUrl: this.data.aiConfig.baseUrl,
    };
  }

  getAetherSearchConfig(): { enabled: boolean; apiKey: string; cx: string } {
    return {
      enabled: this.data.aetherSearch.enabled,
      apiKey: this.decryptSecret(this.data.aetherSearch.encryptedApiKey),
      cx: this.data.aetherSearch.cx || '',
    };
  }

  setAetherSearchConfig(config: {
    enabled?: boolean;
    cx?: string;
    apiKey?: string;
    clearKey?: boolean;
  }): { enabled: boolean; apiKey: string; cx: string } {
    const keepKey = !config.clearKey && (!config.apiKey || config.apiKey.length === 0);
    this.data.aetherSearch = {
      enabled: typeof config.enabled === 'boolean' ? config.enabled : this.data.aetherSearch.enabled,
      encryptedApiKey: keepKey
        ? this.data.aetherSearch.encryptedApiKey
        : this.encryptSecret(config.apiKey || ''),
      cx: typeof config.cx === 'string' ? config.cx.trim() : this.data.aetherSearch.cx,
    };
    this.save();
    return this.getAetherSearchConfig();
  }

  getAIConversations(): AIConversation[] {
    return this.data.aiConversations;
  }

  saveAIConversation(conv: AIConversation): AIConversation[] {
    const idx = this.data.aiConversations.findIndex((c) => c.id === conv.id);
    if (idx >= 0) {
      this.data.aiConversations[idx] = conv;
    } else {
      this.data.aiConversations.unshift(conv);
    }
    this.save();
    return this.data.aiConversations;
  }

  deleteAIConversation(id: string): AIConversation[] {
    this.data.aiConversations = this.data.aiConversations.filter((c) => c.id !== id);
    this.save();
    return this.data.aiConversations;
  }

  getExtensionPaths(): string[] {
    return this.data.extensionPaths;
  }

  addExtensionPath(extPath: string): void {
    if (!this.data.extensionPaths.includes(extPath)) {
      this.data.extensionPaths.push(extPath);
      this.save();
    }
  }

  removeExtensionPath(extPath: string): void {
    this.data.extensionPaths = this.data.extensionPaths.filter((p) => p !== extPath);
    this.save();
  }

  // --- Aegis Shield (built-in ad / tracker blocker) ---

  getAdBlock(): AdBlockState {
    return this.data.adblock;
  }

  updateAdBlock(patch: Partial<Pick<AdBlockState, 'enabled' | 'level' | 'categories' | 'allowlist'>>): AdBlockState {
    this.data.adblock = {
      ...this.data.adblock,
      ...patch,
      categories: { ...this.data.adblock.categories, ...(patch.categories || {}) },
      stats: this.data.adblock.stats,
    };
    this.save();
    return this.data.adblock;
  }

  bumpAdBlock(host: string, category: AdBlockCategory, bytes: number): void {
    const stats = this.data.adblock.stats;
    stats.totalBlocked += 1;
    stats.dataSavedBytes += Math.max(0, Math.round(bytes));
    stats.byCategory[category] = (stats.byCategory[category] || 0) + 1;
    if (host) {
      stats.byHost[host] = (stats.byHost[host] || 0) + 1;
      const keys = Object.keys(stats.byHost);
      if (keys.length > 600) {
        const trimmed: Record<string, number> = {};
        for (const k of keys.sort((a, b) => stats.byHost[b] - stats.byHost[a]).slice(0, 400)) {
          trimmed[k] = stats.byHost[k];
        }
        stats.byHost = trimmed;
      }
    }
  }

  resetAdBlockStats(): AdBlockState {
    this.data.adblock.stats = {
      totalBlocked: 0,
      dataSavedBytes: 0,
      byCategory: { ...EMPTY_CATEGORY_COUNTS },
      byHost: {},
    };
    this.save();
    return this.data.adblock;
  }

  getUpdatePreferences(): UpdatePreferences {
    return this.data.update;
  }

  updateUpdatePreferences(patch: Partial<UpdatePreferences>): UpdatePreferences {
    this.data.update = { ...this.data.update, ...patch };
    this.save();
    return this.data.update;
  }

  clearDownloadedUpdate(): void {
    this.data.update.downloadedVersion = null;
    this.data.update.downloadedPath = null;
    this.data.update.downloadedSha256 = null;
    this.save();
  }

  getPerformanceBackup(): Partial<BrowserSettings> {
    return this.data.performanceBackup || {};
  }

  setPerformanceBackup(backup: Partial<BrowserSettings>): void {
    this.data.performanceBackup = backup;
    this.save();
  }

  clearPerformanceBackup(): void {
    delete this.data.performanceBackup;
    this.save();
  }

  flush(): void {
    this.save();
  }
}

export const store = new PersistentStore();
