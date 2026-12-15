// What the page can ask the app: which version this is, whether a newer one is waiting, Tell us's file, and Tell us on GitHub.
// The page stays sandboxed and its Content-Security-Policy is untouched: this runs outside the page and hands it these functions.
const { contextBridge, ipcRenderer } = require('electron');

// Carrying the saves across the rename (main.cjs, carryOldSaves). Until v0.21.0 the page's address was app://battleroom,
// and localStorage belongs to an address: on that address, in a page never shown, this only reads it and hands it over
if (location.origin === 'app://battleroom') {
  let all = {};
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); all[k] = localStorage.getItem(k); } } catch { all = null; }
  ipcRenderer.send('old-saves-read', all);
} else {
  // on the game's address, before the page's own code runs: what the old address held is written here, once, and never over a key already here
  try {
    const old = ipcRenderer.sendSync('old-saves');
    if (old) { let n = 0; for (const k of Object.keys(old)) if (localStorage.getItem(k) === null) { localStorage.setItem(k, old[k]); n++; } ipcRenderer.send('old-saves-kept', n); }
  } catch { }
  contextBridge.exposeInMainWorld('holdthatDesktop', {
    version: () => ipcRenderer.invoke('version'),
    update: () => ipcRenderer.invoke('update'), // null, or { version, state, percent }: see `update` in main.cjs
    getUpdate: () => ipcRenderer.invoke('update-get'), // the player's press: fetch the version that is out; answers the state after it
    saveReport: (text, quiet) => ipcRenderer.invoke('report-save', text, quiet === true), // Tell us: the report as one file in NOTES (main.cjs), shown in its folder unless quiet; answers the file's name, or null
    openReports: () => ipcRenderer.invoke('report-folder'), // that folder, with every note in it
    onUpdate: fn => { ipcRenderer.on('update', (e, u) => fn(u)); },
    // Tell us on GitHub (github.cjs): the page learns { on, signedIn, login, contributor, code } and never the token
    github: {
      state: () => ipcRenderer.invoke('gh-state'),
      signIn: () => ipcRenderer.invoke('gh-signin'), // { code } (also on the clipboard; GitHub's page opens in the browser), or null
      signOut: () => ipcRenderer.invoke('gh-signout'),
      post: r => ipcRenderer.invoke('gh-post', r), // a known contributor's report: { ok, url } or { ok: false, why }
      open: r => ipcRenderer.invoke('gh-open', r), // anyone else's: GitHub's new-discussion page, filled in, in the browser
      onChange: fn => { ipcRenderer.on('github', (e, s) => fn(s)); },
    },
  });
}
