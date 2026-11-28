import { contextBridge, ipcRenderer } from 'electron';

export interface AetherMiniState {
  open: boolean;
  pinned: boolean;
  sourceUrl: string;
  videoId: string;
}

const miniApi = {
  getState: () => ipcRenderer.invoke('mini:state'),
  close: () => ipcRenderer.invoke('mini:close'),
  minimize: () => ipcRenderer.invoke('mini:minimize'),
  openSource: () => ipcRenderer.invoke('mini:open-source'),
  togglePin: () => ipcRenderer.invoke('mini:toggle-pin'),
  onStateChange: (cb: (state: AetherMiniState) => void) => {
    const listener = (_: unknown, state: AetherMiniState) => cb(state);
    ipcRenderer.on('mini:state-changed', listener);
    return () => ipcRenderer.removeListener('mini:state-changed', listener);
  },
};

contextBridge.exposeInMainWorld('aetherMini', miniApi);
