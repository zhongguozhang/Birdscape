const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('birdscape', {
  ready: (kind) => ipcRenderer.send('window:ready', kind),
  systemLanguage: () => ipcRenderer.invoke('settings:language'),
  load: () => ipcRenderer.invoke('settings:load'),
  save: (settings) => ipcRenderer.invoke('settings:save', settings),
  loginStatus: () => ipcRenderer.invoke('login:state'),
  setLogin: (on) => ipcRenderer.invoke('login:set', on),
  preview: (in3D) => ipcRenderer.invoke('saver:preview', in3D),
  lastMuseumExhibit: () => ipcRenderer.invoke('museum:last-exhibit'),
  rememberMuseumExhibit: (id) => ipcRenderer.send('museum:shown', id),
  currentMirrorExhibit: () => ipcRenderer.invoke('museum:mirror-current'),
  onMirrorExhibit: (callback) => {
    const listener = (_event, id) => callback(id);
    ipcRenderer.on('museum:mirror', listener);
    return () => ipcRenderer.removeListener('museum:mirror', listener);
  },
  dismiss: () => ipcRenderer.send('saver:dismiss'),
  onStop: (callback) => ipcRenderer.once('saver:stop', () => callback())
});
