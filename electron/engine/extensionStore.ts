import { app, safeStorage, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { browserFeatures } from './browserFeatures';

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

interface StoreCatalog {
  version: number;
  source: string;
  items: ExtensionStoreItem[];
}

interface SecretBox {
  value: string;
  encrypted: boolean;
}

interface PersistedWebStoreConfig {
  publisherId: string;
  clientId: string;
  clientSecret: SecretBox;
  refreshToken: SecretBox;
  itemIds: Record<string, string>;
  updatedAt: number;
}

interface WebStoreConfigInput {
  publisherId?: string;
  clientId?: string;
  clientSecret?: string;
  refreshToken?: string;
  itemIds?: Record<string, string>;
}

interface PublishOptions {
  staged?: boolean;
  skipReview?: boolean;
  blockOnWarnings?: boolean;
  deployPercentage?: number;
}

const WEBSTORE_SCOPE = 'https://www.googleapis.com/auth/chromewebstore';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const WEBSTORE_API = 'https://chromewebstore.googleapis.com';

function normalizeItemId(value: string): string {
  const input = String(value || '').trim();
  if (!input) return '';
  if (/^[a-p]{32}$/.test(input)) return input;
  try {
    const url = new URL(input);
    const match = url.pathname.match(/\/detail\/([a-p]{32})/i);
    if (match) return match[1];
  } catch { }
  return input;
}

function isSafeId(id: string): boolean {
  return /^[a-z0-9-]+$/.test(id);
}

class ExtensionStoreEngine {
  private token: { value: string; expiresAt: number } | null = null;

  private getRoot(): string {
    if (app.isPackaged) return path.join((process as any).resourcesPath, 'app');
    return path.join(__dirname, '..', '..');
  }

  private getCatalogPath(): string {
    return path.join(this.getRoot(), 'extensions', 'catalog.json');
  }

  private getConfigPath(): string {
    return path.join(app.getPath('userData'), 'aether-webstore.json');
  }

  private readCatalog(): StoreCatalog {
    const catalogPath = this.getCatalogPath();
    if (!fs.existsSync(catalogPath)) {
      return { version: 1, source: 'missing', items: [] };
    }
    const parsed = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
    return {
      version: Number(parsed.version || 1),
      source: String(parsed.source || ''),
      items: Array.isArray(parsed.items) ? parsed.items : [],
    };
  }

  private requireItem(id: string): ExtensionStoreItem {
    if (!isSafeId(id)) throw new Error('Invalid extension id');
    const item = this.readCatalog().items.find((entry) => entry.id === id);
    if (!item) throw new Error('Extension not found in Aether store catalog: ' + id);
    return item;
  }

  private resolveSourcePath(id: string): string {
    const item = this.requireItem(id);
    const target = path.resolve(this.getRoot(), item.sourcePath);
    const expected = path.resolve(this.getRoot(), 'extensions', id);
    if (target !== expected || !fs.existsSync(target)) {
      throw new Error('Bundled extension source is missing for ' + id);
    }
    return target;
  }

  private resolveZipPath(id: string): string {
    const item = this.requireItem(id);
    const target = path.resolve(this.getRoot(), item.zipPath);
    const expected = path.resolve(this.getRoot(), 'dist-extensions', id + '.zip');
    if (target !== expected || !fs.existsSync(target)) {
      throw new Error('Upload ZIP is missing for ' + id);
    }
    return target;
  }

  private emptyConfig(): PersistedWebStoreConfig {
    return {
      publisherId: '',
      clientId: '',
      clientSecret: { value: '', encrypted: false },
      refreshToken: { value: '', encrypted: false },
      itemIds: {},
      updatedAt: 0,
    };
  }

  private readConfig(): PersistedWebStoreConfig {
    const configPath = this.getConfigPath();
    if (!fs.existsSync(configPath)) return this.emptyConfig();
    try {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      const base = this.emptyConfig();
      return {
        publisherId: String(parsed.publisherId || ''),
        clientId: String(parsed.clientId || ''),
        clientSecret: parsed.clientSecret && typeof parsed.clientSecret === 'object' ? parsed.clientSecret : base.clientSecret,
        refreshToken: parsed.refreshToken && typeof parsed.refreshToken === 'object' ? parsed.refreshToken : base.refreshToken,
        itemIds: parsed.itemIds && typeof parsed.itemIds === 'object' ? parsed.itemIds : {},
        updatedAt: Number(parsed.updatedAt || 0),
      };
    } catch {
      return this.emptyConfig();
    }
  }

  private seal(value: string): SecretBox {
    if (!value) return { value: '', encrypted: false };
    if (safeStorage.isEncryptionAvailable()) {
      return { value: safeStorage.encryptString(value).toString('base64'), encrypted: true };
    }
    return { value, encrypted: false };
  }

  private openSecret(box: SecretBox): string {
    if (!box || !box.value) return '';
    if (!box.encrypted) return box.value;
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('Encrypted Chrome Web Store credentials cannot be opened on this device');
    }
    return safeStorage.decryptString(Buffer.from(box.value, 'base64'));
  }

  private writeConfig(input: WebStoreConfigInput): PersistedWebStoreConfig {
    const current = this.readConfig();
    const itemIds: Record<string, string> = { ...current.itemIds };
    for (const [key, value] of Object.entries(input.itemIds || {})) {
      if (isSafeId(key)) {
        const normalized = normalizeItemId(String(value || ''));
        if (normalized) itemIds[key] = normalized;
        else delete itemIds[key];
      }
    }

    const next: PersistedWebStoreConfig = {
      publisherId: String(input.publisherId ?? current.publisherId).trim(),
      clientId: String(input.clientId ?? current.clientId).trim(),
      clientSecret: input.clientSecret ? this.seal(input.clientSecret.trim()) : current.clientSecret,
      refreshToken: input.refreshToken ? this.seal(input.refreshToken.trim()) : current.refreshToken,
      itemIds,
      updatedAt: Date.now(),
    };

    fs.mkdirSync(path.dirname(this.getConfigPath()), { recursive: true });
    fs.writeFileSync(this.getConfigPath(), JSON.stringify(next, null, 2) + '\n', { mode: 0o600 });
    this.token = null;
    return next;
  }

  list() {
    return this.readCatalog();
  }

  configure(input: WebStoreConfigInput) {
    this.writeConfig(input || {});
    return this.status();
  }

  status() {
    const config = this.readConfig();
    const clientSecretSet = Boolean(config.clientSecret.value);
    const refreshTokenSet = Boolean(config.refreshToken.value);
    const configuredItems = Object.values(config.itemIds).filter((id) => normalizeItemId(id)).length;
    return {
      configured: Boolean(config.publisherId && config.clientId && clientSecretSet && refreshTokenSet),
      publisherId: config.publisherId,
      clientId: config.clientId,
      clientSecretSet,
      refreshTokenSet,
      encryptionAvailable: safeStorage.isEncryptionAvailable(),
      itemIds: config.itemIds,
      configuredItems,
      catalogItems: this.readCatalog().items.length,
      configPath: this.getConfigPath(),
      updatedAt: config.updatedAt,
      apiVersion: 'v2',
    };
  }

  async openSource(id: string) {
    const sourcePath = this.resolveSourcePath(id);
    const result = await shell.openPath(sourcePath);
    return { ok: !result, path: sourcePath, error: result || '' };
  }

  async openExternal(url: string) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error('Invalid URL');
    }
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Unsupported URL protocol');
    await shell.openExternal(parsed.toString());
    return { ok: true, url: parsed.toString() };
  }

  async install(id: string) {
    const sourcePath = this.resolveSourcePath(id);
    const extensions = await browserFeatures.loadExtensionFromPath(sourcePath);
    return { ok: true, id, path: sourcePath, extensions };
  }

  private async getAccessToken(): Promise<string> {
    const now = Date.now();
    if (this.token && this.token.expiresAt > now + 30_000) return this.token.value;

    const config = this.readConfig();
    if (!config.clientId || !config.clientSecret.value || !config.refreshToken.value) {
      throw new Error('Chrome Web Store connector is not configured');
    }

    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: config.clientId,
      client_secret: this.openSecret(config.clientSecret),
      refresh_token: this.openSecret(config.refreshToken),
      scope: WEBSTORE_SCOPE,
    });

    const response = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const text = await response.text();
    if (!response.ok) throw new Error('Google OAuth token request failed (' + response.status + '): ' + text.slice(0, 600));

    let data: any;
    try { data = JSON.parse(text); } catch { throw new Error('Google OAuth returned a non-JSON response'); }
    if (!data.access_token) throw new Error('Google OAuth response did not include an access token');
    this.token = {
      value: String(data.access_token),
      expiresAt: now + Math.max(60, Number(data.expires_in || 3600) - 60) * 1000,
    };
    return this.token.value;
  }

  private async readResponse(response: Response): Promise<any> {
    const text = await response.text();
    if (!text) return {};
    try { return JSON.parse(text); } catch { return { text }; }
  }

  private async wait(ms: number) {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  async fetchStatus(id: string) {
    const config = this.readConfig();
    const itemId = normalizeItemId(config.itemIds[id] || this.requireItem(id).chromeStoreId);
    if (!config.publisherId || !itemId) throw new Error('Set the publisher ID and this extension\'s Chrome Web Store item ID first');
    const token = await this.getAccessToken();
    const name = `publishers/${encodeURIComponent(config.publisherId)}/items/${encodeURIComponent(itemId)}`;
    const response = await fetch(`${WEBSTORE_API}/v2/${name}:fetchStatus`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await this.readResponse(response);
    if (!response.ok) throw new Error('Chrome Web Store status request failed (' + response.status + '): ' + JSON.stringify(data).slice(0, 600));
    return { ok: true, id, itemId, status: data };
  }

  async publish(id: string, options: PublishOptions = {}) {
    const item = this.requireItem(id);
    const config = this.readConfig();
    const itemId = normalizeItemId(config.itemIds[id] || item.chromeStoreId);
    if (!config.publisherId || !itemId) {
      throw new Error('Set the publisher ID and this extension\'s Chrome Web Store item ID first. New items must be created once in the Developer Dashboard.');
    }

    const token = await this.getAccessToken();
    const zipPath = this.resolveZipPath(id);
    const name = `publishers/${encodeURIComponent(config.publisherId)}/items/${encodeURIComponent(itemId)}`;
    const bytes = fs.readFileSync(zipPath);

    const uploadResponse = await fetch(`${WEBSTORE_API}/upload/v2/${name}:upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/zip',
      },
      body: bytes as unknown as BodyInit,
    });
    let upload: any = await this.readResponse(uploadResponse);
    if (!uploadResponse.ok) {
      throw new Error('Chrome Web Store upload failed (' + uploadResponse.status + '): ' + JSON.stringify(upload).slice(0, 800));
    }

    if (upload?.uploadState === 'UPLOAD_IN_PROGRESS') {
      const deadline = Date.now() + 60_000;
      while (Date.now() < deadline) {
        await this.wait(1500);
        const statusResult = await this.fetchStatus(id);
        const state = statusResult.status?.lastAsyncUploadState;
        if (state && state !== 'UPLOAD_IN_PROGRESS') break;
      }
    }

    const publishBody = {
      publishType: options.staged ? 'STAGED_PUBLISH' : 'DEFAULT_PUBLISH',
      deployInfos: [{ deployPercentage: Number(options.deployPercentage ?? 100) }],
      skipReview: Boolean(options.skipReview),
      blockOnWarnings: Boolean(options.blockOnWarnings),
    };

    const publishResponse = await fetch(`${WEBSTORE_API}/v2/${name}:publish`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(publishBody),
    });
    const published: any = await this.readResponse(publishResponse);
    if (!publishResponse.ok) {
      throw new Error('Chrome Web Store publish failed (' + publishResponse.status + '): ' + JSON.stringify(published).slice(0, 800));
    }

    return {
      ok: true,
      id,
      itemId,
      zipPath,
      upload,
      published,
      listingUrl: `https://chromewebstore.google.com/detail/${itemId}`,
    };
  }
}

export const extensionStore = new ExtensionStoreEngine();
