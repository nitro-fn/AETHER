import { BrowserWindow } from 'electron';
import * as path from 'path';
import { tabManager, WEBVIEW_BACKGROUND } from './tabManager';

export interface MiniPlayerState {
  open: boolean;
  pinned: boolean;
  sourceUrl: string;
  videoId: string;
}

const MINI_CSS = `
html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #000000 !important;
}
#aether-mini-bar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 32px;
  z-index: 2147483647;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  box-sizing: border-box;
  background: linear-gradient(180deg, rgba(8,9,8,0.97), rgba(8,9,8,0.78));
  color: #E8E7E2;
  font-family: 'Segoe UI', system-ui, sans-serif;
  font-size: 10px;
  letter-spacing: 0.14em;
  border-bottom: 1px solid rgba(232,231,226,0.14);
  -webkit-user-select: none;
}
.aether-mini-drag {
  flex: 1;
  height: 100%;
  display: flex;
  align-items: center;
  -webkit-app-region: drag;
}
.aether-mini-title {
  pointer-events: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.aether-mini-btn {
  -webkit-app-region: no-drag;
  height: 22px;
  min-width: 24px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid rgba(232,231,226,0.22);
  background: rgba(27,28,26,0.92);
  color: #E8E7E2;
  font-size: 10px;
  letter-spacing: 0.08em;
  cursor: pointer;
}
.aether-mini-btn:hover { background: rgba(58,59,55,0.95); }
.aether-mini-btn[data-aether="close"] { color: #F19A8D; }
`;

const MINI_SCRIPT = `(() => {
  if (document.getElementById('aether-mini-bar') || !window.aetherMini || !document.body) return;
  const makeButton = (action, label) => {
    const b = document.createElement('button');
    b.className = 'aether-mini-btn';
    b.setAttribute('data-aether', action);
    b.textContent = label;
    return b;
  };

  const bar = document.createElement('div');
  bar.id = 'aether-mini-bar';

  const drag = document.createElement('div');
  drag.className = 'aether-mini-drag';
  const title = document.createElement('span');
  title.className = 'aether-mini-title';
  title.textContent = 'AETHER // YOUTUBE MINI';
  drag.appendChild(title);
  bar.appendChild(drag);

  const open = makeButton('open', 'OPEN TAB');
  const pin = makeButton('pin', 'PIN');
  const minimize = makeButton('minimize', '—');
  const close = makeButton('close', '×');
  bar.appendChild(open);
  bar.appendChild(pin);
  bar.appendChild(minimize);
  bar.appendChild(close);
  document.body.appendChild(bar);

  const refresh = async () => {
    const s = await window.aetherMini.getState();
    pin.textContent = s.pinned ? 'PINNED' : 'PIN';
    pin.setAttribute('aria-pressed', String(s.pinned));
  };
  refresh();
  window.aetherMini.onStateChange(refresh);

  close.onclick = () => window.aetherMini.close();
  minimize.onclick = () => window.aetherMini.minimize();
  open.onclick = () => window.aetherMini.openSource();
  pin.onclick = () => window.aetherMini.togglePin();
  return 'aether-mini-bar-ready';
})();`;

export function extractYouTubeVideoId(input: string): string {
  if (!input) return '';
  try {
    const url = new URL(input);
    const host = url.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be' || host === 'youtube.googleapis.com') {
      const id = url.pathname.split('/').filter(Boolean)[0] || '';
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
    }

    const isYouTube = host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtube-nocookie.com';
    if (isYouTube) {
      if (url.pathname === '/watch') {
        const id = url.searchParams.get('v') || '';
        return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
      }
      const match = url.pathname.match(/^\/(embed|shorts|live|v)\/([A-Za-z0-9_-]{11})/);
      return match ? match[2] : '';
    }
  } catch {
    const match = input.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/);
    return match ? match[1] : '';
  }
  return '';
}

function buildEmbedUrl(videoId: string): string {
  return `https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
}

class MiniPlayerManager {
  private win: BrowserWindow | null = null;
  private mainWindow: BrowserWindow | null = null;
  private sourceUrl = '';
  private videoId = '';
  private pinned = true;

  attachMainWindow(win: BrowserWindow) {
    this.mainWindow = win;
  }

  getState(): MiniPlayerState {
    return {
      open: Boolean(this.win && !this.win.isDestroyed()),
      pinned: this.pinned,
      sourceUrl: this.sourceUrl,
      videoId: this.videoId,
    };
  }

  open(inputUrl: string): MiniPlayerState {
    const videoId = extractYouTubeVideoId(inputUrl);
    if (!videoId) return this.getState();

    const embedUrl = buildEmbedUrl(videoId);
    this.sourceUrl = inputUrl || `https://www.youtube.com/watch?v=${videoId}`;
    this.videoId = videoId;

    if (this.win && !this.win.isDestroyed()) {
      if (!this.win.webContents.getURL().startsWith(embedUrl)) {
        this.win.webContents.loadURL(embedUrl).catch(() => {});
      }
      this.win.focus();
      this.emitState();
      return this.getState();
    }

    const iconPath = path.join(__dirname, '../../assets/icon.png');
    const win = new BrowserWindow({
      width: 520,
      height: 312,
      minWidth: 340,
      minHeight: 220,
      frame: false,
      transparent: false,
      backgroundColor: '#000000',
      alwaysOnTop: this.pinned,
      skipTaskbar: false,
      resizable: true,
      hasShadow: true,
      icon: iconPath,
      title: 'Aether YouTube Mini Player',
      webPreferences: {
        preload: path.join(__dirname, '../miniPreload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        autoplayPolicy: 'no-user-gesture-required',
        backgroundThrottling: false,
      },
    });

    win.setAspectRatio(16 / 9);
    win.setAlwaysOnTop(this.pinned, 'floating');
    win.setBackgroundColor('#000000');
    win.setOpacity(1);

    const injectMiniUi = () => {
      win.webContents.insertCSS(MINI_CSS).catch(() => {});
      win.webContents.executeJavaScript(MINI_SCRIPT, true).catch(() => {});
    };

    win.webContents.on('dom-ready', injectMiniUi);
    win.webContents.on('did-finish-load', injectMiniUi);
    win.webContents.on('did-navigate-in-page', injectMiniUi);

    win.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      const key = input.key.toLowerCase();
      if (input.key === 'Escape') {
        event.preventDefault();
        this.close();
      } else if (input.control && input.shift && key === 't') {
        event.preventDefault();
        this.togglePin();
      } else if (input.control && input.shift && key === 'o') {
        event.preventDefault();
        this.openSource();
      } else if (input.control && input.shift && key === 'm') {
        event.preventDefault();
        this.minimize();
      }
    });

    win.on('closed', () => {
      this.win = null;
      this.emitState();
    });

    this.win = win;
    win.loadURL(embedUrl).catch(() => {});
    win.focus();
    this.emitState();
    return this.getState();
  }

  close() {
    if (this.win && !this.win.isDestroyed()) this.win.close();
    this.win = null;
    this.emitState();
  }

  minimize() {
    if (this.win && !this.win.isDestroyed()) this.win.minimize();
  }

  togglePin(): boolean {
    this.pinned = !this.pinned;
    if (this.win && !this.win.isDestroyed()) {
      this.win.setAlwaysOnTop(this.pinned, 'floating');
      this.win.webContents.send('mini:state-changed', this.getState());
    }
    this.emitState();
    return this.pinned;
  }

  openSource() {
    const url = this.sourceUrl || `https://www.youtube.com/watch?v=${this.videoId || 'dQw4w9WgXcQ'}`;
    tabManager.createTab({ url });
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      if (this.mainWindow.isMinimized()) this.mainWindow.restore();
      this.mainWindow.focus();
    }
  }

  private emitState() {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send('mini:state-changed', this.getState());
    }
  }
}

export const miniPlayer = new MiniPlayerManager();
