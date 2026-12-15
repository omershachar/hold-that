// Hold That desktop: the web game in its own window, served from inside the app over a private app://
// scheme (no local web server, no network needed for single player). Multiplayer connects to whatever
// server address the player enters in the game.
const { app, BrowserWindow, protocol, net, shell, Menu, ipcMain, session, safeStorage, clipboard } = require('electron');
const path = require('node:path'), fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { makeGitHub, CLIENT_ID } = require('./github.cjs');

// an AppImage that has just replaced itself on quit is run once by the updater to finish: it is not the player starting the game
if (process.env.APPIMAGE_EXIT_AFTER_INSTALL) app.exit(0);
// the saves (settings and progress: the page's localStorage) are kept here, named outright, so a new product name
// cannot move them: %APPDATA%\Hold That on Windows. Set before the lock below, which is kept in the same folder.
// Until v0.21.0 the game was "Battle Room" and kept them in a folder of that name: on the first start after the rename
// that folder becomes this one, whole, before anything opens it. If it cannot be moved or copied (a file held by a
// game still running), this start uses it where it is and the next start tries again; nothing is ever lost by trying
const DATA = path.join(app.getPath('appData'), 'Hold That'), OLD_DATA = path.join(app.getPath('appData'), 'Battle Room');
const kept = dir => fs.existsSync(path.join(dir, 'Local Storage'));
let data = DATA, moved = 'no';
if (!kept(DATA) && kept(OLD_DATA)) {
  const part = DATA + '.moving';
  try { fs.rmSync(part, { recursive: true, force: true }); fs.rmSync(DATA, { recursive: true, force: true }); } catch { }
  try { fs.renameSync(OLD_DATA, DATA); moved = 'renamed'; } catch {
    try { fs.cpSync(OLD_DATA, part, { recursive: true }); fs.renameSync(part, DATA); moved = 'copied'; }
    catch { try { fs.rmSync(part, { recursive: true, force: true }); } catch { } data = OLD_DATA; moved = 'failed'; }
  }
}
app.setPath('userData', data);

const ROOT = path.join(__dirname, 'app');
const ORIGIN = 'app://hold-that';
// Chromium keeps localStorage by the page's address, and until v0.21.0 the page's address was this one. What it holds
// is read once through a page on the old address that is never shown, and written into the new address before the
// game's page starts (carryOldSaves below, and preload.cjs). The file CARRIED says it has been done
const OLD_ORIGIN = 'app://battleroom', CARRIED = path.join(data, 'saves-carried.json');
// the same policy the game server sends, so the page cannot load anything from anywhere else
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' http: https: ws: wss:; worker-src 'self'; manifest-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'";
// Voice orders' worker alone may compile WebAssembly and build functions from strings (Vosk and its Emscripten glue), as server/app.mjs sends it
const VOICE_WORKER = /^\/assets\/voiceworker-[\w-]+\.js$/, WORKER_CSP = CSP.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'");

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();

// Updates ("Updates" in the wiki's Developer guide). feed.json holds the address of a folder of latest.yml and installers, written
// by prepare.cjs; with none the app never looks. One look a start, after the window shows; a newer version is only told to
// the page, and fetched when the player presses Update there, then put in place when the game is closed. The look fails
// silently, into update.log beside the saves; a fetch that fails is told to the page, which offers the button again.
// macOS cannot replace an unsigned app, so there the player is only told
let FEED = ''; try { FEED = String(require('./feed.json').url || ''); } catch { }
// https anywhere; plain http only from this machine, for the proof. Read as an address, so a name before an @ cannot pass for the host
let FEED_OK = false; try { const u = new URL(FEED); FEED_OK = u.protocol === 'https:' || (u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')); } catch { }
// update, once a newer version is known: { version, state, percent, ready }. state is 'out' (it can be fetched), 'manual'
// (it cannot: macOS), 'fetching' (percent 0 to 100), 'ready' (it installs on closing) or 'failed' (the fetch did, the
// press is offered again). fetchUpdate starts the fetch: the page's press is the only thing that calls it
let update = null, looked = false, fetchUpdate = null;
ipcMain.handle('version', () => app.getVersion());
// Tell us: the report becomes one file in a folder of its own in Downloads, for the player to send on: shown there at once from the form, and kept quiet from the watch, which is used in the middle of a fight. The page gives the words and never the place or the name:
// what it holds is checked when it is read (tools/inbox.mjs), so here only that it is the game's page and no bigger than a report may be
const NOTES = () => path.join(app.getPath('downloads'), 'Hold That notes'), ourPage = e => !!e.senderFrame && e.senderFrame.url.startsWith(ORIGIN + '/');
ipcMain.handle('report-folder', e => { if (ourPage(e) && fs.existsSync(NOTES())) shell.openPath(NOTES()); });
ipcMain.handle('report-save', (e, text, quiet) => {
  if (!ourPage(e) || typeof text !== 'string' || text.length > 2 * 1024 * 1024) return null;
  const name = `hold-that-report-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}.json`, file = path.join(NOTES(), name);
  try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text, { flag: 'wx' }); } catch { return null; }
  if (!quiet) shell.showItemInFolder(file); return name;
});
// Tell us on GitHub (github.cjs): the page asks, this process holds the token and does the talking. The page is told who is signed in and
// never the token. With no client id in github.cjs every answer is "off" and the page shows nothing of it
let gh = null;
const ghOff = { on: false, signedIn: false, login: '', contributor: false, code: '' }, ghReady = e => ourPage(e) && gh && gh.on;
ipcMain.handle('gh-state', e => ghReady(e) ? gh.state() : ghOff);
ipcMain.handle('gh-signin', e => ghReady(e) ? gh.signIn() : null);
ipcMain.handle('gh-signout', e => ghReady(e) ? gh.signOut() : ghOff);
// r: { kind, text, version, where }, the words only: github.cjs writes the title and the body, and posts only for a known contributor
ipcMain.handle('gh-post', (e, r) => ghReady(e) && r && typeof r === 'object' ? gh.post(r) : { ok: false, why: 'failed' });
ipcMain.handle('gh-open', (e, r) => ghReady(e) && r && typeof r === 'object' ? gh.openNew(r) : false);
// the token at rest: encrypted by the system's keyring (safeStorage) in a file beside the saves. On Linux with no keyring safeStorage would
// only obscure it, so there it is not written at all and the sign-in lasts until the game closes
const TOKEN = () => path.join(app.getPath('userData'), 'github-token.bin');
const sealed = () => { try { return safeStorage.isEncryptionAvailable() && !(process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text'); } catch { return false; } };
const tokenStore = {
  read: () => fs.existsSync(TOKEN()) && sealed() ? safeStorage.decryptString(fs.readFileSync(TOKEN())) : null,
  write: t => { if (!sealed()) return false; fs.writeFileSync(TOKEN(), safeStorage.encryptString(t), { mode: 0o600 }); return true; },
  clear: () => fs.rmSync(TOKEN(), { force: true }),
};
function startGitHub() {
  if (!CLIENT_ID) return;
  gh = makeGitHub({ store: tokenStore, open: url => shell.openExternal(url), copy: t => clipboard.writeText(t), changed: s => { for (const w of BrowserWindow.getAllWindows()) w.webContents.send('github', s); } });
  gh.load().catch(() => { });
}
ipcMain.handle('update', () => update);
// (the answer is the state after the press, so the page knows whether a fetch began)
ipcMain.handle('update-get', () => { if (fetchUpdate && update && (update.state === 'out' || update.state === 'failed')) fetchUpdate(); return update; });
function tell(version, state, percent = null) { update = { version, state, percent, ready: state === 'ready' }; for (const w of BrowserWindow.getAllWindows()) w.webContents.send('update', update); }
function lookForUpdate() {
  if (looked || !FEED_OK || !app.isPackaged) return;
  looked = true;
  const os = process.platform;
  if (os === 'linux' && !process.env.APPIMAGE) return; // a .deb belongs to the system's packages
  try {
    const eu = require('electron-updater'), file = path.join(app.getPath('userData'), 'update.log');
    fs.writeFileSync(file, '');
    const log = kind => m => fs.appendFile(file, `${new Date().toISOString()} ${kind} ${m}\n`, () => { });
    const up = new (os === 'darwin' ? eu.MacUpdater : os === 'win32' ? eu.NsisUpdater : eu.AppImageUpdater)({ provider: 'generic', url: FEED });
    up.logger = { info: log('info'), warn: log('warn'), error: log('error') };
    up.autoDownload = false; up.autoInstallOnAppQuit = true; up.allowDowngrade = false;
    // nothing is sent but the GET: electron-updater would make an id for this install and send it with every look, for
    // staged rollouts, which are not used here
    up.isUserWithinRollout = () => true; up.stagingUserIdPromise = { value: Promise.resolve('') };
    up.computeFinalHeaders = h => { delete h['x-user-staging-id']; return h; };
    const quiet = what => e => log('error')(`${what} failed: ${e && e.message || e}`);
    up.on('update-available', info => {
      if (os === 'darwin') { tell(info.version, 'manual'); return; }
      // a dropped connection or a file that does not match its sha512 rejects the fetch: into the log, and the page is told
      fetchUpdate = () => { tell(info.version, 'fetching', 0); up.downloadUpdate().catch(e => { quiet('the fetch')(e); tell(info.version, 'failed'); }); };
      tell(info.version, 'out');
    });
    up.on('download-progress', p => { const n = Math.max(0, Math.min(100, Math.round(p.percent || 0))); if (update && update.state === 'fetching' && update.percent !== n) tell(update.version, 'fetching', n); });
    up.on('update-downloaded', info => tell(info.version, 'ready'));
    up.checkForUpdates().catch(quiet('the look'));
  } catch { }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600, backgroundColor: '#101316', title: 'Hold That',
    icon: path.join(ROOT, 'icons', 'icon-512.png'), autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, preload: path.join(__dirname, 'preload.cjs') },
  });
  // the look for an update waits until the title has had the machine to itself: the page's files come through this process
  win.once('ready-to-show', () => { win.show(); setTimeout(lookForUpdate, 8000); });
  // stay on the game: links that point elsewhere open in the system browser, nothing navigates the window away
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN)) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.loadURL(`${ORIGIN}/index.html`);
  return win;
}

// The saves under the old address, for the game's page to take: null when there is nothing to carry (done before, or a
// new player). The page on the old address is empty; its preload sends what localStorage holds there. Ten seconds at
// most: a start is never held up by it, and a read that did not answer is tried again on the next start
let oldSaves = null, carrier = null;
ipcMain.on('old-saves', e => { e.returnValue = oldSaves; });
const carried = n => { try { fs.writeFileSync(CARRIED, JSON.stringify({ at: new Date().toISOString(), keys: n, folder: moved }) + '\n'); } catch { } oldSaves = null; };
ipcMain.on('old-saves-kept', (e, n) => carried(n));
function carryOldSaves() {
  if (fs.existsSync(CARRIED)) return Promise.resolve();
  return new Promise(done => {
    // o: what the old address holds; with nothing in it the carrying is over, with something it is over when the game's page has it
    const end = o => { if (!done) return; if (o && typeof o === 'object') { if (Object.keys(o).length) oldSaves = o; else carried(0); } const d = done; done = null; d(); };
    ipcMain.once('old-saves-read', (e, o) => { if (e.sender === (carrier && carrier.webContents)) end(o); });
    setTimeout(end, 10000);
    try {
      carrier = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, preload: path.join(__dirname, 'preload.cjs') } });
      carrier.webContents.on('did-fail-load', () => end());
      carrier.loadURL(`${OLD_ORIGIN}/`).catch(() => end());
    } catch { end(); }
  });
}

app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  // Electron grants a page every permission it asks for unless told otherwise. The game asks for one of these, the microphone, when a player
  // presses Record in Tell us or turns on Voice orders (and holds its key): sound alone, for the game's own page. Anything else (a bug, or anything that ever got into it) gets a refusal, not the camera or the machine's devices
  const NEVER = new Set(['media', 'geolocation', 'notifications', 'midi', 'midiSysex', 'display-capture', 'clipboard-read', 'hid', 'serial', 'usb', 'idle-detection', 'openExternal', 'window-management', 'keyboardLock']);
  const ours = url => { try { const u = new URL(url); return `${u.protocol}//${u.host}` === ORIGIN; } catch { return false; } };
  session.defaultSession.setPermissionRequestHandler((wc, permission, done, d) => done(!NEVER.has(permission) || (permission === 'media' && ours(d.requestingUrl) && !!d.mediaTypes && d.mediaTypes.length === 1 && d.mediaTypes[0] === 'audio')));
  session.defaultSession.setPermissionCheckHandler((wc, permission, origin, d) => !NEVER.has(permission) || (permission === 'media' && ours(origin) && d.mediaType === 'audio'));
  protocol.handle('app', async req => {
    // the old address serves one empty page, for carryOldSaves, and nothing of the game
    if (!req.url.startsWith(ORIGIN + '/')) return new Response('<!doctype html><meta charset="utf-8"><title></title>', { status: req.url === OLD_ORIGIN + '/' ? 200 : 404, headers: { 'content-type': 'text/html', 'content-security-policy': "default-src 'none'" } });
    const { pathname } = new URL(req.url);
    const file = path.normalize(path.join(ROOT, decodeURIComponent(pathname)));
    if (!file.startsWith(ROOT + path.sep)) return new Response('not found', { status: 404 });
    const res = await net.fetch(pathToFileURL(file).toString()).catch(() => null);
    if (!res || !res.ok) return new Response('not found', { status: 404 });
    const headers = new Headers(res.headers); headers.set('content-security-policy', VOICE_WORKER.test(pathname) ? WORKER_CSP : CSP); headers.set('x-content-type-options', 'nosniff'); if (pathname.endsWith('.wasm')) headers.set('content-type', 'application/wasm');
    return new Response(res.body, { status: 200, headers });
  });
  await carryOldSaves();
  startGitHub();
  const win = createWindow();
  // closed only now: with no window open the app would quit
  if (carrier) { carrier.destroy(); carrier = null; }
  app.on('second-instance', () => { if (win.isMinimized()) win.restore(); win.focus(); });
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
