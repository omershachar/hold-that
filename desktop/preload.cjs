// The one thing the page can ask the app: which version this is, and whether a newer one is waiting. The page stays
// sandboxed and its Content-Security-Policy is untouched: this runs outside the page and hands it three functions.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('battleroomDesktop', {
  version: () => ipcRenderer.invoke('version'),
  update: () => ipcRenderer.invoke('update'), // null, or { version, ready }: ready when it installs on closing the game
  onUpdate: fn => { ipcRenderer.on('update', (e, u) => fn(u)); },
});
