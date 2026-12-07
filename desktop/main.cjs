// Battle Room desktop: the web game in its own window, served from inside the app over a private app://
// scheme (no local web server, no network needed for single player). Multiplayer connects to whatever
// server address the player enters in the game.
const { app, BrowserWindow, protocol, net, shell, Menu, ipcMain } = require('electron');
const path = require('node:path'), fs = require('node:fs');
const { pathToFileURL } = require('node:url');

// an AppImage that has just replaced itself on quit is run once by the updater to finish: it is not the player starting the game
if (process.env.APPIMAGE_EXIT_AFTER_INSTALL) app.exit(0);
// the saves (settings and progress: the page's localStorage) are kept here, named outright, so a new product name
// cannot move them: %APPDATA%\Battle Room on Windows. Set before the lock below, which is kept in the same folder
app.setPath('userData', path.join(app.getPath('appData'), 'Battle Room'));

const ROOT = path.join(__dirname, 'app');
const ORIGIN = 'app://battleroom';
// the same policy the game server sends, so the page cannot load anything from anywhere else
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' http: https: ws: wss:; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'";

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

if (!app.requestSingleInstanceLock()) app.quit();

// Updates ("Updates" in CONTRIBUTING.md). feed.json holds the address of a folder of latest.yml and installers, written
// by prepare.cjs; with none the app never looks. One look a start, after the window shows; a newer version is fetched in
// the background and put in place when the game is closed. Whatever fails (no network, no file, a bad file) fails
// silently, into update.log beside the saves. macOS cannot replace an unsigned app, so there the player is only told
let FEED = ''; try { FEED = String(require('./feed.json').url || ''); } catch { }
// https anywhere; plain http only from this machine, for the proof. Read as an address, so a name before an @ cannot pass for the host
let FEED_OK = false; try { const u = new URL(FEED); FEED_OK = u.protocol === 'https:' || (u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')); } catch { }
let update = null, looked = false; // update: { version, ready } once a newer version is known
ipcMain.handle('version', () => app.getVersion());
ipcMain.handle('update', () => update);
function tell(version, ready) { update = { version, ready }; for (const w of BrowserWindow.getAllWindows()) w.webContents.send('update', update); }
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
    up.autoDownload = os !== 'darwin'; up.autoInstallOnAppQuit = true; up.allowDowngrade = false;
    // nothing is sent but the GET: electron-updater would make an id for this install and send it with every look, for
    // staged rollouts, which are not used here
    up.isUserWithinRollout = () => true; up.stagingUserIdPromise = { value: Promise.resolve('') };
    up.computeFinalHeaders = h => { delete h['x-user-staging-id']; return h; };
    up.on('update-available', info => { if (os === 'darwin') tell(info.version, false); });
    up.on('update-downloaded', info => tell(info.version, true));
    // the look's answer carries the fetch as a promise of its own: a dropped connection or a file that does not match
    // its sha512 rejects that one, and it must end in the log too, not as an error nobody caught
    const quiet = what => e => log('error')(`${what} failed: ${e && e.message || e}`);
    up.checkForUpdates().then(r => { if (r && r.downloadPromise) r.downloadPromise.catch(quiet('the fetch')); }, quiet('the look'));
  } catch { }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 600, backgroundColor: '#101316', title: 'Stillfall',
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

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle('app', async req => {
    const { pathname } = new URL(req.url);
    const file = path.normalize(path.join(ROOT, decodeURIComponent(pathname)));
    if (!file.startsWith(ROOT + path.sep)) return new Response('not found', { status: 404 });
    const res = await net.fetch(pathToFileURL(file).toString()).catch(() => null);
    if (!res || !res.ok) return new Response('not found', { status: 404 });
    const headers = new Headers(res.headers); headers.set('content-security-policy', CSP); headers.set('x-content-type-options', 'nosniff');
    return new Response(res.body, { status: 200, headers });
  });
  const win = createWindow();
  app.on('second-instance', () => { if (win.isMinimized()) win.restore(); win.focus(); });
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
