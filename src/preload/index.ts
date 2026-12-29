import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('antrax', {
  getStatus: () => ipcRenderer.invoke('launcher:get-status'),
  login: () => ipcRenderer.invoke('launcher:login'),
  play: () => ipcRenderer.invoke('launcher:play'),
  logout: () => ipcRenderer.invoke('launcher:logout'),
  openDiscord: () => ipcRenderer.invoke('launcher:open-discord'),
  openApp: () => ipcRenderer.invoke('launcher:open-app'),
  openLogs: () => ipcRenderer.invoke('launcher:open-logs'),
  getServerStatus: () => ipcRenderer.invoke('launcher:server-status'),
  getSettings: () => ipcRenderer.invoke('launcher:get-settings'),
  setSettings: (patch: { ramGb?: number; windowMode?: 'fullscreen' | 'windowed'; performance?: 'normal' | 'modest'; presence?: boolean }) => ipcRenderer.invoke('launcher:set-settings', patch),
  repair: () => ipcRenderer.invoke('launcher:repair'),
  copyReport: () => ipcRenderer.invoke('launcher:copy-report'),
  skinsList: () => ipcRenderer.invoke('launcher:skins-list'),
  skinsAdd: (payload: { name: string; variant: 'classic' | 'slim'; base64: string }) => ipcRenderer.invoke('launcher:skins-add', payload),
  skinsRemove: (id: string) => ipcRenderer.invoke('launcher:skins-remove', id),
  skinsCurrent: () => ipcRenderer.invoke('launcher:skins-current'),
  skinsImportCurrent: () => ipcRenderer.invoke('launcher:skins-import-current'),
  skinsApply: (payload: { id: string; variant?: 'classic' | 'slim' }) => ipcRenderer.invoke('launcher:skins-apply', payload),
  skinsDownload: (payload: { base64: string; suggestedName?: string }) => ipcRenderer.invoke('launcher:skins-download', payload),
  newsList: () => ipcRenderer.invoke('launcher:news-list'),
  minimizeWindow: () => ipcRenderer.invoke('launcher:window-minimize'),
  closeWindow: () => ipcRenderer.invoke('launcher:window-close'),
  getWhatsNew: () => ipcRenderer.invoke('launcher:get-whats-new'),
  markWhatsNewSeen: () => ipcRenderer.invoke('launcher:whats-new-seen'),
  getUpdate: () => ipcRenderer.invoke('launcher:get-update'),
  checkUpdate: () => ipcRenderer.invoke('launcher:check-update'),
  installUpdate: () => ipcRenderer.invoke('launcher:install-update'),
  onUpdate: (callback: (data: { state: string; version?: string; percent?: number }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, data: { state: string; version?: string; percent?: number }) => callback(data);
    ipcRenderer.on('launcher:update', listener);
    return () => ipcRenderer.removeListener('launcher:update', listener);
  },
  onProgress: (callback: (data: { stage: string; message: string; percent?: number; action?: string }) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, data: { stage: string; message: string; percent?: number; action?: string }) => callback(data);
    ipcRenderer.on('launcher:progress', listener);
    return () => ipcRenderer.removeListener('launcher:progress', listener);
  }
});
