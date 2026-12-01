const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('birdscape', {
  ready: (kind) => ipcRenderer.send('window:ready', kind),
  systemLanguage: () => ipcRenderer.invoke('settings:language'),
  load: () => ipcRenderer.invoke('settings:load'),
  save: (settings) => ipcRenderer.invoke('settings:save', settings),
  preview: () => ipcRenderer.invoke('saver:preview'),
  lastMuseumExhibit: () => ipcRenderer.invoke('museum:last-exhibit'),
  rememberMuseumExhibit: (id) => ipcRenderer.send('museum:shown', id),
  dismiss: () => ipcRenderer.send('saver:dismiss'),
  onStop: (callback) => ipcRenderer.once('saver:stop', () => callback())
});
