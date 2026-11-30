import { app, shell } from 'electron';
import { spawn } from 'child_process';
import { createHash } from 'crypto';
import { once } from 'events';
import * as fs from 'fs';
import * as path from 'path';
import { finished } from 'stream/promises';
import { store } from '../storage/store';

const DEFAULT_FEED_URL = 'https://api.github.com/repos/nitro-fn/AETHER/releases/latest';
const DEFAULT_FALLBACK_FEED_URL = 'https://github.com/nitro-fn/AETHER/releases/latest/download/latest.json';
const UPDATE_DIR = () => path.join(app.getPath('userData'), 'updates');

export type UpdateState =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'skipped'
  | 'error';

export interface UpdateAsset {
  name: string;
  url: string;
  size: number | null;
  sha256: string | null;
  checksumUrl: string | null;
}

export interface UpdateRelease {
  version: string;
  tag: string;
  name: string;
  notes: string;
  publishedAt: string;
  installer: UpdateAsset;
}

export interface UpdateStatus {
  state: UpdateState;
  currentVersion: string;
  stagedVersion: string | null;
  update: Omit<UpdateRelease, 'installer'> & {
    installer: {
      name: string;
      size: number | null;
      verified: boolean;
    };
  } | null;
  progress: number;
  downloadedPath: string | null;
  lastCheckedAt: number | null;
  error: string | null;
  autoCheck: boolean;
  autoDownload: boolean;
  skippedVersion: string | null;
  feed: string;
  feedSource: string | null;
  platform: NodeJS.Platform;
  canInstall: boolean;
}

const envFeedUrl = process.env.AETHER_UPDATE_FEED_URL || '';
const feedUrl = envFeedUrl || DEFAULT_FEED_URL;
const envFallbackFeedUrl = process.env.AETHER_UPDATE_FALLBACK_FEED_URL || '';
const fallbackFeedUrl = envFallbackFeedUrl || DEFAULT_FALLBACK_FEED_URL;

function envBool(name: string): boolean | null {
  const value = process.env[name];
  if (value === undefined) return null;
  return !['0', 'false', 'off', 'no'].includes(value.trim().toLowerCase());
}

const autoCheckOverride = envBool('AETHER_UPDATE_AUTO_CHECK');
const autoDownloadOverride = envBool('AETHER_UPDATE_AUTO_DOWNLOAD');

let state: UpdateState = 'idle';
let progress = 0;
let lastError: string | null = null;
let availableRelease: UpdateRelease | null = null;
let checking = false;
let downloading = false;
let sink: ((status: UpdateStatus) => void) | null = null;
let lastFeedSource: string | null = null;

function asObject(value: any): Record<string, any> {
  return value && typeof value === 'object' ? value : {};
}

function text(value: any, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

export function normalizeVersion(value: any): string {
  return text(value).replace(/^v/i, '').trim();
}

function compareVersions(left: string, right: string): number {
  const parse = (value: string) =>
    normalizeVersion(value)
      .split(/[-+]/)[0]
      .split('.')
      .map((part) => Number.parseInt(part, 10) || 0);
  const a = parse(left);
  const b = parse(right);
  for (let i = 0; i < 4; i += 1) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

function cleanHash(value: any): string | null {
  const raw = text(value).replace(/^sha256:/i, '').replace(/\s+/g, '').toLowerCase();
  return /^[a-f0-9]{64}$/.test(raw) ? raw : null;
}

function resolveUrl(value: any, base: string): string | null {
  const raw = text(value);
  if (!raw) return null;
  try {
    return new URL(raw, base).toString();
  } catch {
    return null;
  }
}

function assetHeaders(url: string): Record<string, string> {
  const headers: Record<string, string> = { 'User-Agent': 'Aether-Updater/1.0' };
  if (/\/releases\/assets\/\d+/.test(url)) headers.Accept = 'application/octet-stream';
  return headers;
}

function parseAssets(raw: any, assetBase: string): UpdateAsset[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const asset = asObject(item);
    const name = text(asset.name || asset.filename);
    return {
      name,
      // GitHub's API asset `url` returns JSON metadata, not the binary. Prefer the
      // explicit download URL so the updater never hashes the metadata document.
      url: resolveUrl(asset.browser_download_url || asset.download_url || asset.url, assetBase) || '',
      size: Number.isFinite(Number(asset.size || asset.size_bytes)) ? Number(asset.size || asset.size_bytes) : null,
      sha256: cleanHash(asset.sha256 || asset.digest),
      checksumUrl: resolveUrl(asset.checksumUrl || asset.checksum_url, assetBase),
    };
  }).filter((asset) => asset.name && asset.url);
}

export function parseUpdateFeed(
  payload: any,
  base = DEFAULT_FEED_URL,
  assetBase = base
): UpdateRelease | null {
  const data = asObject(payload);
  const tag = text(data.tag_name || data.tag);
  const version = normalizeVersion(data.version || tag);
  if (!version) return null;

  const assets = parseAssets(data.assets, assetBase);
  const executables = assets.filter((asset) => /\.exe$/i.test(asset.name));
  const expected = `aether-setup-${version}.exe`.toLowerCase();
  const installer =
    executables.find((asset) => asset.name.toLowerCase() === expected)
    || executables.find((asset) => /setup/i.test(asset.name))
    || executables.find((asset) => /aether/i.test(asset.name))
    || executables[0];
  if (!installer) return null;

  const sidecarName = installer.name + '.sha256';
  const sidecar = assets.find((asset) => asset.name.toLowerCase() === sidecarName.toLowerCase());
  const rootHash = cleanHash(data.sha256 || data.digest);
  const installerHash = cleanHash(installer.sha256);

  return {
    version,
    tag: tag || `v${version}`,
    name: text(data.name, `AETHER ${version}`),
    notes: text(data.body || data.notes || data.releaseNotes),
    publishedAt: text(data.published_at || data.publishedAt),
    installer: {
      ...installer,
      sha256: installerHash || rootHash,
      checksumUrl: installer.checksumUrl || (sidecar ? sidecar.url : null),
    },
  };
}

function hashFile(filePath: string): Promise<string> {
  const hash = createHash('sha256');
  const stream = fs.createReadStream(filePath);
  return new Promise<string>((resolve, reject) => {
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function fetchJson(url: string): Promise<any> {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Aether-Updater/1.0',
      Accept: 'application/vnd.github+json, application/json',
    },
  });
  if (!response.ok) throw new Error(`Update feed returned HTTP ${response.status}`);
  return response.json();
}

function feedVersion(payload: any): string {
  const data = asObject(payload);
  return normalizeVersion(data.version || data.tag_name || data.tag);
}

function assetBaseFromFeedUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.pathname = parsed.pathname.replace(/[^/]*$/, '');
    parsed.search = '';
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return url;
  }
}

interface FeedSnapshot {
  payload: any;
  base: string;
  assetBase: string;
  source: string;
}

async function loadReleaseForUpdate(): Promise<{
  release: UpdateRelease | null;
  version: string;
  source: string;
}> {
  const sources: Array<() => Promise<FeedSnapshot>> = [
    async () => ({
      payload: await fetchJson(feedUrl),
      base: feedUrl,
      assetBase: feedUrl,
      source: 'github-api',
    }),
    async () => {
      const url = fallbackFeedUrl;
      return {
        payload: await fetchJson(url),
        base: url,
        assetBase: assetBaseFromFeedUrl(url),
        source: 'release-asset',
      };
    },
  ];

  let firstError: Error | null = null;
  let missingVersion = '';

  for (const load of sources) {
    try {
      const snapshot = await load();
      const version = feedVersion(snapshot.payload);
      const release = parseUpdateFeed(snapshot.payload, snapshot.base, snapshot.assetBase);
      if (release) return { release, version: version || release.version, source: snapshot.source };
      if (version && compareVersions(version, app.getVersion()) > 0) {
        missingVersion = version;
        continue;
      }
      return { release: null, version, source: snapshot.source };
    } catch (error) {
      if (!firstError) firstError = error instanceof Error ? error : new Error(String(error));
    }
  }

  if (missingVersion) {
    throw new Error(
      `Release v${missingVersion} has no Windows installer asset. ` +
      `Publish Aether-Setup-${missingVersion}.exe and its SHA-256 sidecar to the release.`
    );
  }
  if (firstError) throw firstError;
  throw new Error('Update feed returned no usable release');
}

async function resolveChecksum(release: UpdateRelease): Promise<string> {
  if (release.installer.sha256) return release.installer.sha256;
  if (release.installer.checksumUrl) {
    const response = await fetch(release.installer.checksumUrl, {
      headers: assetHeaders(release.installer.checksumUrl),
    });
    if (!response.ok) throw new Error(`Checksum asset returned HTTP ${response.status}`);
    const body = await response.text();
    const match = body.match(/\b[a-f0-9]{64}\b/i);
    if (match) return match[0].toLowerCase();
  }
  throw new Error('Release has no SHA-256 checksum for the installer');
}

function emitState(): void {
  const status = buildStatus();
  sink?.(status);
}

function effectiveAutoCheck(): boolean {
  return autoCheckOverride === null ? store.getUpdatePreferences().autoCheck : autoCheckOverride;
}

function effectiveAutoDownload(): boolean {
  return autoDownloadOverride === null ? store.getUpdatePreferences().autoDownload : autoDownloadOverride;
}

function stagedVersion(): string | null {
  const prefs = store.getUpdatePreferences();
  if (!prefs.downloadedVersion || !prefs.downloadedPath) return null;
  if (!fs.existsSync(prefs.downloadedPath)) return null;
  if (compareVersions(prefs.downloadedVersion, app.getVersion()) <= 0) return null;
  if (prefs.skippedVersion === prefs.downloadedVersion) return null;
  return prefs.downloadedVersion;
}

function publicUpdate(release: UpdateRelease | null): UpdateStatus['update'] {
  if (!release) return null;
  return {
    version: release.version,
    tag: release.tag,
    name: release.name,
    notes: release.notes,
    publishedAt: release.publishedAt,
    installer: {
      name: release.installer.name,
      size: release.installer.size,
      verified: Boolean(release.installer.sha256 || release.installer.checksumUrl),
    },
  };
}

export function buildStatus(): UpdateStatus {
  const prefs = store.getUpdatePreferences();
  const staged = stagedVersion();
  let displayState = state;
  if (displayState === 'downloaded' && !staged) displayState = 'available';
  if (displayState === 'available' && prefs.skippedVersion && availableRelease?.version === prefs.skippedVersion) {
    displayState = 'skipped';
  }
  return {
    state: displayState,
    currentVersion: app.getVersion(),
    stagedVersion: staged,
    update: publicUpdate(availableRelease),
    progress,
    downloadedPath: staged ? prefs.downloadedPath : null,
    lastCheckedAt: prefs.lastCheckedAt,
    error: lastError,
    autoCheck: effectiveAutoCheck(),
    autoDownload: effectiveAutoDownload(),
    skippedVersion: prefs.skippedVersion,
    feed: feedUrl,
    feedSource: lastFeedSource,
    platform: process.platform,
    canInstall: Boolean(staged && process.platform === 'win32' && app.isPackaged),
  };
}

export function setUpdaterSink(fn: (status: UpdateStatus) => void): void {
  sink = fn;
}

export async function checkForUpdates(options: { auto?: boolean } = {}): Promise<UpdateStatus> {
  if (checking || downloading) return buildStatus();
  checking = true;
  state = 'checking';
  lastError = null;
  emitState();

  try {
    const loaded = await loadReleaseForUpdate();
    lastFeedSource = loaded.source;
    store.updateUpdatePreferences({ lastCheckedAt: Date.now() });
    const release = loaded.release;

    if (!release || compareVersions(release.version, app.getVersion()) <= 0) {
      availableRelease = null;
      state = 'up-to-date';
      progress = 100;
      emitState();
      return buildStatus();
    }

    availableRelease = release;
    progress = 0;
    if (store.getUpdatePreferences().skippedVersion === release.version) {
      state = 'skipped';
      emitState();
      return buildStatus();
    }

    state = 'available';
    emitState();

    if (options.auto && effectiveAutoDownload()) {
      checking = false;
      return downloadUpdate();
    }
    return buildStatus();
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    state = 'error';
    emitState();
    return buildStatus();
  } finally {
    checking = false;
    emitState();
  }
}

async function downloadAsset(release: UpdateRelease, onProgress: (percent: number) => void): Promise<string> {
  const checksum = await resolveChecksum(release);
  const targetDir = UPDATE_DIR();
  fs.mkdirSync(targetDir, { recursive: true });

  const safeName = path.basename(release.installer.name).replace(/[^A-Za-z0-9._-]/g, '_');
  const finalPath = path.join(targetDir, `${release.version}-${safeName}`);
  const tempPath = `${finalPath}.part`;

  if (fs.existsSync(finalPath) && (await hashFile(finalPath)) === checksum) {
    onProgress(100);
    return finalPath;
  }
  if (fs.existsSync(tempPath)) fs.rmSync(tempPath, { force: true });

  const response = await fetch(release.installer.url, {
    headers: assetHeaders(release.installer.url),
  });
  if (!response.ok) throw new Error(`Installer download returned HTTP ${response.status}`);
  const contentType = response.headers.get('content-type') || '';
  if (/json|text\/html/i.test(contentType)) {
    throw new Error('Installer download returned metadata instead of a binary');
  }

  const total = release.installer.size || Number(response.headers.get('content-length')) || 0;
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Installer download returned no body');

  const output = fs.createWriteStream(tempPath);
  let received = 0;
  let lastEmit = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      if (!output.write(chunk)) await once(output, 'drain');
      received += chunk.length;
      const now = Date.now();
      if (now - lastEmit > 80) {
        lastEmit = now;
        onProgress(total > 0 ? Math.min(99, Math.round((received * 100) / total)) : 0);
      }
    }
    output.end();
    await finished(output);
  } catch (error) {
    output.destroy();
    if (fs.existsSync(tempPath)) fs.rmSync(tempPath, { force: true });
    throw error;
  }

  const actual = await hashFile(tempPath);
  if (actual !== checksum) {
    fs.rmSync(tempPath, { force: true });
    throw new Error(`Downloaded installer failed SHA-256 verification (expected ${checksum}, got ${actual})`);
  }
  fs.renameSync(tempPath, finalPath);
  onProgress(100);
  return finalPath;
}

export async function downloadUpdate(): Promise<UpdateStatus> {
  if (downloading) return buildStatus();
  if (!availableRelease) await checkForUpdates();
  if (!availableRelease) return buildStatus();

  downloading = true;
  state = 'downloading';
  progress = 0;
  lastError = null;
  emitState();

  try {
    const filePath = await downloadAsset(availableRelease, (percent) => {
      progress = percent;
      emitState();
    });
    const checksum = await hashFile(filePath);
    store.updateUpdatePreferences({
      downloadedVersion: availableRelease.version,
      downloadedPath: filePath,
      downloadedSha256: checksum,
    });
    state = 'downloaded';
    progress = 100;
    return buildStatus();
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    state = availableRelease ? 'available' : 'error';
    return buildStatus();
  } finally {
    downloading = false;
    emitState();
  }
}

function removeStagedFile(): void {
  const prefs = store.getUpdatePreferences();
  if (!prefs.downloadedPath) return;
  for (const candidate of [prefs.downloadedPath, `${prefs.downloadedPath}.part`]) {
    try {
      if (fs.existsSync(candidate)) fs.rmSync(candidate, { force: true });
    } catch {
      // A stale staged file left behind is harmless; the store still forgets it.
    }
  }
}

function psQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export async function installUpdate(): Promise<UpdateStatus> {
  const version = stagedVersion();
  const prefs = store.getUpdatePreferences();
  if (!version || !prefs.downloadedPath || !fs.existsSync(prefs.downloadedPath)) {
    throw new Error('No verified update is staged on this device');
  }

  if (process.platform !== 'win32' || !app.isPackaged) {
    await shell.openPath(path.dirname(prefs.downloadedPath));
    return buildStatus();
  }

  const installDir = path.dirname(app.getPath('exe'));
  const script = [
    `$aetherPid = ${process.pid}`,
    '$aetherProc = Get-Process -Id $aetherPid -ErrorAction SilentlyContinue',
    'while ($aetherProc -and -not $aetherProc.HasExited) { Start-Sleep -Milliseconds 250; $aetherProc.Refresh() }',
    `Start-Process -FilePath ${psQuote(prefs.downloadedPath)} -ArgumentList @('/silent', ${psQuote(installDir)}, '/no-default', '/launch') -Wait`,
  ].join('; ');

  const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();

  state = 'installing';
  progress = 100;
  emitState();
  setTimeout(() => app.exit(0), 250);
  return buildStatus();
}

export function skipUpdate(): UpdateStatus {
  const version = availableRelease?.version || stagedVersion();
  if (version) store.updateUpdatePreferences({ skippedVersion: version });
  removeStagedFile();
  store.clearDownloadedUpdate();
  availableRelease = null;
  state = 'skipped';
  progress = 0;
  lastError = null;
  emitState();
  return buildStatus();
}

export function discardUpdate(): UpdateStatus {
  removeStagedFile();
  store.clearDownloadedUpdate();
  state = availableRelease ? 'available' : 'up-to-date';
  progress = 0;
  lastError = null;
  emitState();
  return buildStatus();
}

export function setAutoCheck(enabled: boolean): UpdateStatus {
  store.updateUpdatePreferences({ autoCheck: Boolean(enabled) });
  emitState();
  return buildStatus();
}

export function setAutoDownload(enabled: boolean): UpdateStatus {
  store.updateUpdatePreferences({ autoDownload: Boolean(enabled) });
  emitState();
  return buildStatus();
}

export function startAutoCheck(delayMs = 6000): void {
  if (!effectiveAutoCheck()) return;
  const timer = setTimeout(() => {
    void checkForUpdates({ auto: true });
  }, delayMs);
  timer.unref?.();
}
