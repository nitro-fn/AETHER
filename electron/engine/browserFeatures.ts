import { app, BrowserWindow, dialog, session, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { store } from '../storage/store';
import { ADBLOCK_VERSION } from './adBlocker';

const BUILTIN_SHIELD_EXTENSION = {
  id: 'aether-shield',
  name: 'Aegis Shield — Ad & Tracker Blocker',
  version: ADBLOCK_VERSION,
  path: 'builtin://aegis-shield',
};

export interface DownloadItemState {
  id: string;
  filename: string;
  url: string;
  savePath: string;
  totalBytes: number;
  receivedBytes: number;
  state: 'progressing' | 'completed' | 'cancelled' | 'interrupted';
  startedAt: number;
}

class BrowserFeatures {
  private downloads = new Map<string, { item: Electron.DownloadItem; state: DownloadItemState }>();
  private mainWindow: BrowserWindow | null = null;

  init(win: BrowserWindow) {
    this.mainWindow = win;
    const defaultSession = session.defaultSession;

    // 1. Download manager
    defaultSession.on('will-download', (_event, item) => {
      const id = `dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const downloadsDir = app.getPath('downloads');
      const savePath = path.join(downloadsDir, item.getFilename());
      item.setSavePath(savePath);

      const state: DownloadItemState = {
        id,
        filename: item.getFilename(),
        url: item.getURL(),
        savePath,
        totalBytes: item.getTotalBytes(),
        receivedBytes: 0,
        state: 'progressing',
        startedAt: Date.now(),
      };

      this.downloads.set(id, { item, state });
      this.broadcastDownloads();

      item.on('updated', (_ev, dlState) => {
        state.receivedBytes = item.getReceivedBytes();
        state.totalBytes = item.getTotalBytes();
        if (dlState === 'interrupted') state.state = 'interrupted';
        this.broadcastDownloads();
      });

      item.once('done', (_ev, dlState) => {
        state.receivedBytes = item.getReceivedBytes();
        state.totalBytes = item.getTotalBytes();
        state.state = dlState === 'completed' ? 'completed' : dlState === 'cancelled' ? 'cancelled' : 'interrupted';
        this.broadcastDownloads();
      });
    });

    // 2. Permission handler
    defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
      try {
        const origin = new URL(webContents.getURL()).origin;
        const perms = store.getPermissions();
        if (perms[origin] && typeof perms[origin][permission] === 'boolean') {
          callback(perms[origin][permission]);
          return;
        }
        // Safe defaults for common media/clipboard vs prompt-worthy permissions
        const allowedByDefault = ['clipboard-read', 'fullscreen', 'pointerLock'].includes(permission);
        store.setPermission(origin, permission, allowedByDefault);
        callback(allowedByDefault);
      } catch {
        callback(false);
      }
    });

    // 3. Aegis Shield owns request filtering (built-in ad / tracker blocker).
    //    See engine/adBlocker.ts — registered on the default session at startup.

    // 4. Reload previously added unpacked Chrome extensions
    for (const extPath of store.getExtensionPaths()) {
      defaultSession.loadExtension(extPath, { allowFileAccess: false }).catch(() => {
        store.removeExtensionPath(extPath);
      });
    }
  }

  getDownloads(): DownloadItemState[] {
    return Array.from(this.downloads.values())
      .map((d) => ({ ...d.state }))
      .sort((a, b) => b.startedAt - a.startedAt);
  }

  handleDownloadAction(id: string, action: 'open' | 'folder' | 'cancel') {
    const entry = this.downloads.get(id);
    if (!entry) return;
    if (action === 'cancel' && entry.state.state === 'progressing') {
      entry.item.cancel();
    } else if (action === 'open' && entry.state.state === 'completed') {
      shell.openPath(entry.state.savePath);
    } else if (action === 'folder') {
      shell.showItemInFolder(entry.state.savePath);
    }
  }

  private broadcastDownloads() {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('downloads:updated', this.getDownloads());
    }
  }

  async clearCache() {
    await session.defaultSession.clearCache();
    return { cleared: true, timestamp: Date.now() };
  }

  getExtensions() {
    const loaded = session.defaultSession.getAllExtensions().map((ext) => ({
      id: ext.id,
      name: ext.name,
      version: ext.version,
      path: ext.path,
    }));
    return [BUILTIN_SHIELD_EXTENSION, ...loaded];
  }

  async loadExtensionFromDialog() {
    if (!this.mainWindow) return this.getExtensions();
    const res = await dialog.showOpenDialog(this.mainWindow, {
      title: 'Select Unpacked Chromium Extension Folder (with manifest.json)',
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return this.getExtensions();

    const extPath = res.filePaths[0];
    try {
      await session.defaultSession.loadExtension(extPath, { allowFileAccess: false });
      store.addExtensionPath(extPath);
    } catch (err) {
      console.error('Failed to load extension:', err);
    }
    return this.getExtensions();
  }

  async loadExtensionFromPath(extPath: string) {
    if (!fs.existsSync(path.join(extPath, 'manifest.json'))) {
      throw new Error('No manifest.json in ' + extPath);
    }
    const alreadyLoaded = session.defaultSession.getAllExtensions().some((ext) => ext.path === extPath);
    if (!alreadyLoaded) {
      await session.defaultSession.loadExtension(extPath, { allowFileAccess: false });
      store.addExtensionPath(extPath);
    }
    return this.getExtensions();
  }

  async removeExtension(id: string) {
    if (id === BUILTIN_SHIELD_EXTENSION.id) return this.getExtensions();
    const ext = session.defaultSession.getAllExtensions().find((e) => e.id === id);
    if (ext) {
      store.removeExtensionPath(ext.path);
      await session.defaultSession.removeExtension(id);
    }
    return this.getExtensions();
  }
}

export const browserFeatures = new BrowserFeatures();
