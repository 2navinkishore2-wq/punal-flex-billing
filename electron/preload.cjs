const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('punalFlexBilling', {
  platform: process.platform,
  isElectron: true
});
