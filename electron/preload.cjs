const { contextBridge, ipcRenderer } = require('electron');

/**
 * The renderer never gets Node access. This bridge exposes exactly two things:
 *  - Windows auto-update (electron-updater in the main process), and
 *  - read-only cache size + safe disposable-cache cleanup.
 *
 * Nothing here exposes business data, the filesystem, the auth session or the
 * offline queue. `platform` is the runtime name, not the OS identifier, so the
 * renderer's platform detection stays stable (`process.platform` is `win32`).
 */
contextBridge.exposeInMainWorld('punalFlexBilling', {
  platform: 'electron',
  isElectron: true,
  appVersion: () => ipcRenderer.invoke('punal:app-version'),
  autoUpdate: {
    init: () => ipcRenderer.invoke('punal:auto-update:init'),
    checkForUpdates: () => ipcRenderer.invoke('punal:auto-update:check'),
    downloadUpdate: () => ipcRenderer.invoke('punal:auto-update:download'),
    quitAndInstall: () => ipcRenderer.invoke('punal:auto-update:quit-and-install'),
    updateStatus: () => ipcRenderer.invoke('punal:auto-update:status'),
    onStatus: (callback) => {
      const handler = (_event, status) => {
        try {
          callback(status);
        } catch {
          /* a broken renderer listener must not break the main process */
        }
      };
      ipcRenderer.on('punal:auto-update:status', handler);
      return () => ipcRenderer.removeListener('punal:auto-update:status', handler);
    }
  },
  cacheInfo: () => ipcRenderer.invoke('punal:cache-info'),
  clearDisposableCache: () => ipcRenderer.invoke('punal:clear-disposable-cache')
});
