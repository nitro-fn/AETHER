import { BrowserWindow } from 'electron';
import * as path from 'path';
import { store } from '../storage/store';
import { transparencyEngine } from './transparency';
import { tabManager } from './tabManager';
import { browserFeatures } from './browserFeatures';

export function createMainWindow(isDev: boolean): BrowserWindow {
  const settings = store.getSettings();

  const iconPath = path.join(__dirname, '../../assets/icon.png');

  const win = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 920,
    minHeight: 620,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#090A09',
    icon: iconPath,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Apply initial transparency & Windows 11 DWM backdrop material
  win.once('ready-to-show', () => {
    transparencyEngine.apply(
      win,
      {
        enabled: settings.transparencyEnabled,
        opacity: settings.windowOpacity,
        material: settings.backdropMaterial,
      },
      true
    );
    win.show();
  });

  const emitWindowState = () => {
    if (!win.isDestroyed()) {
      win.webContents.send('window:state-changed', {
        isMaximized: win.isMaximized(),
        isFullScreen: win.isFullScreen(),
      });
    }
  };

  win.on('maximize', emitWindowState);
  win.on('unmaximize', emitWindowState);
  win.on('enter-full-screen', emitWindowState);
  win.on('leave-full-screen', emitWindowState);

  tabManager.attachWindow(win);
  browserFeatures.init(win);

  if (isDev) {
    win.loadURL('http://localhost:5173').catch(() => {
      win.loadFile(path.join(__dirname, '../../dist/index.html'));
    });
  } else {
    win.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  return win;
}
