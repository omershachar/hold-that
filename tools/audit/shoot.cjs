// The screen audit's walker: opens every screen of the game in every state at each screen size and takes a picture of each,
// with what a picture cannot count (small type, small touch targets, things off the screen). `mise run audit`.
//   node tools/audit/shoot.cjs [--size desk|port|land|all] [--screen title,help,...] [--out folder] [--port 8806] [--url http://...] [--minutes 45]
// It starts its own server in this process, because the lobby's screens open rooms and three of them need the server's hand
// (a battle ended from outside, the server gone). Against --url every screen that creates, joins or lists rooms (mp, watch,
// online, lost) is left out: that server may be somebody's game. Port 8790 on this machine is the live game and is refused.
const { chromium } = require('playwright');
const { ARGS, outByGiant, seedReelOff } = require('../e2e-lib.cjs');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..', '..');
const VP = { desk: { viewport: { width: 1280, height: 720 } }, port: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, land: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } };
const ALIAS = { desktop: 'desk', phone: 'port', 'phone-wide': 'land' };
const SCREENS = ['title', 'modes', 'help', 'settings', 'giants', 'first', 'mp', 'watch', 'online', 'tutorial', 'practice', 'drill', 'arenas', 'hull', 'lost'], ROOMS = ['mp', 'watch', 'online', 'lost'];
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const die = m => { console.error('audit: ' + m); process.exit(2); };
const today = new Date().toISOString().slice(0, 10);
const OUT = path.resolve(arg('out', path.join(ROOT, 'clips', 'audit-' + today))), PORT = +arg('port', 8806), URL_ = arg('url', '');
const sizes = arg('size', 'all') === 'all' ? Object.keys(VP) : arg('size').split(',').map(s => ALIAS[s] || s);
for (const s of sizes) if (!VP[s]) die(`no size "${s}". Sizes: desk (1280x720), port (phone upright, 390x844), land (phone sideways, 844x390), all`);
let PHASES = arg('screen', 'all') === 'all' ? SCREENS.slice() : arg('screen').split(',');
for (const p of PHASES) if (!SCREENS.includes(p)) die(`no screen "${p}". Screens: ${SCREENS.join(', ')}`);
if (PHASES.includes('watch') && !PHASES.includes('mp')) PHASES.unshift('mp'); // watching needs the second player the lobby's walk brings
// port 8790 on this machine is the live game, with people in it: the audit never goes near it, by any of the machine's names
const LIVE = 8790, CHECK = process.argv.includes('--check'), MIN = +arg('minutes', 45);
const mine = h => { h = h.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, ''); const me = os.hostname().toLowerCase(); return h === 'localhost' || h.endsWith('.localhost') || /^127\./.test(h) || ['::1', '0.0.0.0', '::'].includes(h) || h === me || h.startsWith(me + '.') || Object.values(os.networkInterfaces()).flat().some(i => i.address.toLowerCase() === h); };
if (!(MIN > 0)) die('--minutes takes a number of minutes above zero');
if (URL_) {
  let u; try { u = new URL(URL_); } catch { die(`"${URL_}" is not a URL. Like http://localhost:8806/`); }
  if (!/^https?:$/.test(u.protocol)) die(`"${URL_}" is not a web address. Like http://localhost:8806/`);
  if (+(u.port || (u.protocol === 'https:' ? 443 : 80)) === LIVE && mine(u.hostname)) die(`${URL_} is the live game on this machine, with real players in it. The audit does not touch it: leave --url out and it starts a server of its own.`);
  // only the screens that stay in the page: the others create, join or list rooms, and this server may be somebody's game
  const left = PHASES.filter(p => ROOMS.includes(p)); PHASES = PHASES.filter(p => !ROOMS.includes(p));
  if (left.length && !CHECK) console.log(`left out against a URL (they create, join or list rooms on that server, which may have players): ${left.join(', ')}`);
  if (!PHASES.length) die('every screen asked for opens rooms on the server, and against --url none of those is shot. Leave --url out and the audit starts a server of its own.');
} else if (PORT === LIVE) die(`port ${LIVE} is the live game's on this machine. Give the audit's own server another --port.`);
if (path.basename(OUT) === 'ui-audit') die('clips/ui-audit is the first audit and is kept: give another --out');
if (CHECK) process.exit(0); // mise run audit asks this first: are the flags sound, before a browser or a build is started
if (!URL_ && !fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) die('no dist/: npm run build first, or use mise run audit');
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));

// what a screenshot cannot count: small type, small touch targets, things off the screen, whether the main button is below the fold
function auditPage(touch) {
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && +s.opacity > 0.05; };
  const W = innerWidth, H = innerHeight, small = {}, tiny = [], off = [];
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let t;
  while ((t = tw.nextNode())) { const p = t.parentElement; if (!t.textContent.trim() || !p || !vis(p) || p.closest('[hidden]')) continue; const r = p.getBoundingClientRect(); if (r.bottom < 0 || r.top > H) continue; const fs = parseFloat(getComputedStyle(p).fontSize); if (fs < 11) { const k = `${fs}px`; (small[k] ||= []).length < 6 && small[k].push((p.id ? '#' + p.id : p.className ? '.' + String(p.className).split(' ')[0] : p.tagName.toLowerCase()) + ':' + t.textContent.trim().slice(0, 24)); } }
  for (const b of document.querySelectorAll('button,input,summary,.toon')) { if (!vis(b) || b.closest('[hidden]')) continue; const r = b.getBoundingClientRect(); if (r.bottom < 0 || r.top > H) continue; if (touch && (r.width < 40 || r.height < 40)) tiny.push(`${b.id || b.textContent.trim().slice(0, 14)} ${Math.round(r.width)}x${Math.round(r.height)}`); if (r.right > W + 1 || r.left < -1) off.push(`${b.id || b.textContent.trim().slice(0, 14)} x:${Math.round(r.left)}..${Math.round(r.right)}`); }
  const ov = [...document.querySelectorAll('.overlay')].find(o => !o.hidden); let overlay = null;
  if (ov) { const primary = ov.querySelector('.actions .btn:not(.ghost):not([hidden])'), pr = primary && vis(primary) ? primary.getBoundingClientRect() : null; overlay = { id: ov.id, scrollH: ov.scrollHeight, clientH: ov.clientHeight, pages: +(ov.scrollHeight / ov.clientHeight).toFixed(2), hOverflow: ov.scrollWidth > ov.clientWidth + 1, primary: primary ? primary.textContent : null, primaryBelowFold: pr ? pr.bottom + ov.scrollTop > H : null, buttons: [...ov.querySelectorAll('button')].filter(vis).length }; }
  const pr = document.getElementById('prompt'), cr = { x: W / 2, y: H / 2 }; let prompt = null;
  if (pr && vis(pr)) { const r = pr.getBoundingClientRect(); prompt = { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width), coversCross: r.top < cr.y + 12 && r.bottom > cr.y - 12, chars: pr.textContent.length, overlapsTouch: [...document.querySelectorAll('#touch button, #stick')].filter(b => vis(b)).filter(b => { const q = b.getBoundingClientRect(); return q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }).map(b => b.id) }; }
  return { small, tiny, off, overlay, prompt, mode: window.__holdthat && __holdthat.state.mode };
}


// the same picture twice: Math.random in the page (sparks, dust) is a seeded stream, and a menu's backdrop is held still (see still())
// what the walk holds right now, so the --minutes ceiling can stop it and keep its pictures
let live = null, over = false;
const SEEDED = () => { let a = 0x2F6E2B1; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };

async function walk(vp) {
  const metrics = {}, shots = [], errors = [], touch = vp !== 'desk';
  let app = null, url = URL_, at = 'opening the game';
  live = { vp, r: { shots, metrics, errors }, close: () => { } };
  if (!url) { const { createGameServer } = await import(path.join(ROOT, 'server', 'app.mjs')); app = createGameServer({ multiplayer: true, diagnostics: false }); await app.listen(PORT, '127.0.0.1'); url = `http://127.0.0.1:${PORT}/`; }
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ARGS });
  live.close = () => { browser.close().catch(() => { }); if (app) app.close().catch(() => { }); }; if (over) live.close();
  const open = async (opts, tag) => { const ctx = await browser.newContext({ ...opts, serviceWorkers: 'block' }), page = await ctx.newPage(); page.setDefaultTimeout(90000); if (opts.isMobile) await (await ctx.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: opts.viewport.height > opts.viewport.width ? { top: 59, bottom: 34 } : { left: 59, right: 59, bottom: 21 } }); /* (an iPhone's notch: without it Try it lay on the tabs and no picture showed it) */ await page.addInitScript(SEEDED); await page.addInitScript(seedReelOff); page.on('pageerror', e => errors.push(tag + ' PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/ERR_UNSAFE_PORT/.test(m.text())) errors.push(tag + ' ' + m.text()); }); // that one is the walk's own: it dials a dead address to picture the connect error
    await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    await page.evaluate(() => { const b = __holdthat; b.GFX.auto = false; b.QUALITY[0].scale = 0.35; b.applyQuality(0, 'audit'); }); return page; };
  const page = await open(VP[vp], vp);
  const B = (fn, arg) => page.evaluate(fn, arg);
  // a page that stops drawing (a lost WebGL context, a hidden tab) never answers requestAnimationFrame: 30 s, then say where
  const frames = (p = page, k = 2) => { let t; return Promise.race([p.evaluate(k => new Promise(r => { const f = () => (--k <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), k), new Promise((_, no) => { t = setTimeout(() => no(new Error(`the page drew no frame in 30 seconds on the screen "${at}"`)), 30000); })]).finally(() => clearTimeout(t)); };
  const until = (p, fn, ms = 15000, arg) => p.waitForFunction(fn, arg, { polling: 100, timeout: ms }).then(() => true, () => false);
  const shows = (p, id, ms = 15000) => until(p, id => !document.getElementById(id).hidden, ms, id);
  // the battle behind a menu runs on the wall clock and its camera circles with it: start it again, step it a fixed number of ticks and hold the camera, so two runs draw the same backdrop
  const still = p => p.evaluate(() => { const b = __holdthat, s = b.state; if (!s.attract || s.online) return false; const m = s.mode; b.startBattle(0, { attract: true }); s.mode = m; b.setManual(true); b.step(240); b.freecam([30, 16, 34], [0, 0, 0]); return true; }).catch(() => false);
  const shot = async (name, p = page) => { const held = await still(p); await frames(p, 3).catch(e => { if (/drew no frame/.test(e.message)) errors.push(`${name}: ${e.message}`); }); const file = `${vp}-${name}.jpg`; await p.screenshot({ path: path.join(OUT, file), type: 'jpeg', quality: 85 }); if (held) await p.evaluate(() => __holdthat.freecam(null)).catch(() => { }); try { metrics[file] = await p.evaluate(auditPage, touch); } catch (e) { } shots.push(file); console.log('shot', file); };
  // an overlay longer than the screen: one shot a screenful
  const shotScroll = async (name, id, max = 5) => { await shot(name); const pages = await B(id => { const o = document.getElementById(id); return Math.ceil((o.scrollHeight - 2) / o.clientHeight); }, id); for (let i = 1; i < Math.min(pages, max); i++) { await B(([id, i]) => { const o = document.getElementById(id); o.scrollTop = i * o.clientHeight * 0.92; }, [id, i]); await shot(`${name}-scroll${i}`); } await B(id => { document.getElementById(id).scrollTop = 0; }, id); };
  const step = async (name, fn) => { if (!PHASES.includes(name) || over) return; at = name; console.log('screen', name); try { await fn(); } catch (e) { console.log('SCREEN FAILED', name, String(e.message).split('\n')[0]); errors.push(`screen ${name}: ${String(e.message).split('\n')[0]}`); } };
  const click = sel => page.click(sel, { timeout: 40000 });
  // (the mouse is let go as Esc lets it go: a battle started by a click holds it, and held it would leave the title's buttons out of its reach)
  const toTitle = () => B(() => { __holdthat.setManual(false); __holdthat.toTitle(); if (document.pointerLockElement) document.exitPointerLock(); });
  const intoPlay = async () => { await B(() => __holdthat.skipIntro()); await until(page, () => __holdthat.state.mode === 'play', 30000); await B(() => __holdthat.setManual(true)); };
  const toEnd = async () => { await B(() => { __holdthat.step(40); __holdthat.setManual(false); }); await until(page, () => ['outro', 'end'].includes(__holdthat.state.mode), 20000); await B(() => { const o = __holdthat.state.outro; if (o) o.t = o.dur; }); return shows(page, 'end', 30000); };
  const freezeSide = side => B(side => __holdthat.world.soldiers.filter(s => s.army.side === side).forEach(s => { s.full = s.disabled = true; s.fr = { head: true, torso: true, arms: true, legs: true }; s.outT = 0; }), side);

  // Training opens in place on the title and stays as it was left: opened if it is shut, before one of its three is pressed
  const openTraining = async () => { if (await B(() => document.getElementById('trainSub').hidden)) await click('#trainMenu'); };
  await step('title', async () => { await shotScroll('title', 'title'); await openTraining(); await shot('title-training'); await click('#trainMenu'); await click('#extrasMenu'); await shot('title-extras'); await click('#extrasMenu'); await click('#creditsBtn'); await shotScroll('credits', 'credits'); await click('#creditsClose'); });
  // Modes, the one screen a battle is set up on: with each card picked in turn (the Hull first, as it opens), Dead Orbit from the Drift's side too; then the team control, a side
  // one fewer by its minus, at its least (minus off) and at its most (plus off, set through the hook: fifteen clicks otherwise), and All weapons with its line of keys
  await step('modes', async () => {
    await click('#modesBtn'); await click('#modes #modeCards [data-v="hull"]'); await shotScroll('modes', 'modes');
    for (const m of ['duel', 'tdm', 'ctf', 'survival', 'army']) { await click(`#modes #modeCards [data-v="${m}"]`); await shotScroll(`modes-${m}`, 'modes'); if (m === 'survival') { await click('#modes #modesSide [data-v="1"]'); await shot('modes-survival-drift'); await click('#modes #modesSide [data-v="0"]'); } }
    const minus = '#modes #modesTeams .stepper[data-side="0"] [data-d="-1"]', teams = () => B(() => document.getElementById('modesTeams').scrollIntoView({ block: 'center' }));
    await click('#modes #modeCards [data-v="tdm"]'); await click(minus); await teams(); await shot('modes-teams-fewer'); await click(minus); await click(minus); await teams(); await shot('modes-teams-least');
    await B(() => { const b = __holdthat; b.SET.teams[0] = 16; b.SET.teams[1] = 16; b.openModes(); }); await teams(); await shot('modes-teams-most');
    const arms = await B(() => { const b = __holdthat; b.SET.teams[0] = b.SET.teams[1] = null; b.openModes(); return document.querySelector('#modes #modeArms [aria-checked="true"]').dataset.v; });
    await click('#modes #modeArms [data-v="all"]'); await B(() => document.getElementById('modeArms').scrollIntoView({ block: 'center' })); await shot('modes-arms-all'); await click(`#modes #modeArms [data-v="${arms}"]`);
    await click('#modes #modeCards [data-v="hull"]'); await click('#modesBack');
  });
  // the key card: a screen from the title and from the pause, and over a battle that goes on (by its key: a phone has none, and reaches it through the pause)
  await step('help', async () => {
    await click('#helpBtn'); await shotScroll('help', 'help'); await click('#helpClose');
    await B(() => __holdthat.startBattle(0)); await until(page, () => __holdthat.state.mode === 'intro'); await intoPlay(); await B(() => __holdthat.step(30));
    if (!touch) { await page.keyboard.press('KeyH'); await shot('help-battle'); await page.keyboard.press('KeyH'); }
    await B(() => __holdthat.togglePause(true)); await click('#pauseHelp'); await shot('help-pause'); await click('#helpClose'); await toTitle();
  });
  await step('settings', async () => {
    await click('#settingsBtn'); await shotScroll('settings', 'settings');
    for (const tab of ['keys', 'screen', 'battle', 'sound', 'extra']) { await B(t => __holdthat.showTab(t), tab); await shotScroll(`settings-${tab}`, 'settings'); } // Settings is in tabs: each one's picture
    if (!touch) { await B(() => __holdthat.showTab('keys', 'key')); await shot('settings-keys'); await click('#keymap .keybtn'); await shot('settings-keys-listening'); await page.keyboard.press('Escape'); }
    await B(() => __holdthat.showTab('play'));
    await B(() => document.getElementById('resetSettings').scrollIntoView()); await click('#resetSettings'); await shot('settings-reset-armed'); await wait(4200); await click('#settingsClose');
  });
  // the giants' game: the title's Giants is a fight at once; its menu comes up after the first death, and from then on that fight's pause screen has Change the hunt
  await step('giants', async () => {
    await page.evaluate(() => document.getElementById('giantsBtn').click()); await until(page, () => __holdthat.state.mode === 'play', 30000); await B(() => { __holdthat.setManual(true); __holdthat.step(30); }); await shot('giants-fight');
    await B(outByGiant); await B(() => __holdthat.setManual(false)); await shows(page, 'giants', 30000); await shotScroll('giants', 'giants'); await click('#giantsBack');
    await page.evaluate(() => document.getElementById('giantsBtn').click()); await until(page, () => __holdthat.state.mode === 'play', 30000); await B(() => { __holdthat.setManual(true); __holdthat.step(30); __holdthat.togglePause(true); }); await shot('giants-pause'); await toTitle();
  });
  // the first flight: what Play is for a player who has never flown, step by step (here from Training, which starts the same flight)
  await step('first', async () => {
    await openTraining(); await click('#firstBtn'); await until(page, () => ['intro', 'play'].includes(__holdthat.state.mode)); await intoPlay();
    const count = await B(() => __holdthat.tutorial.steps.length);
    for (let i = 0; i < count; i++) { if (i === 0) await B(() => __holdthat.step(20)); await shot(`first-${i + 1}`); await B(() => __holdthat.tutorialNext()); }
    await shot('first-ready'); await toTitle();
  });

  // multiplayer: a second player (Bravo, a desktop) so the list, a shared room and watching have something in them
  let helper = null, codeH = null;
  await step('mp', async () => {
    helper = await open(VP.desk, 'helper');
    await helper.click('#mpBtn'); await helper.fill('#mpName', 'Bravo'); await helper.click('#mpConnectBtn'); await shows(helper, 'mpLobby'); await helper.click('#mpBattle button[data-v="duel"]'); await helper.click('#mpCreate'); await shows(helper, 'mpRoom');
    codeH = await helper.evaluate(() => document.getElementById('mpRoomCode').textContent);
    await click('#mpBtn'); await wait(600); await shot('mp-connect');
    await page.fill('#mpName', 'Alpha'); await page.fill('#mpServer', '127.0.0.1:9'); await click('#mpConnectBtn'); await until(page, () => /No game server answers/.test(document.getElementById('mpStatus').textContent), 15000); await shot('mp-connect-error');
    await page.fill('#mpServer', ''); await click('#mpConnectBtn'); await shows(page, 'mpLobby'); await until(page, c => !!document.querySelector(`#mpRooms button[data-code="${c}"]`), 8000, codeH); await shotScroll('mp-lobby', 'mp');
    await page.fill('#mpCode', 'ZZ'); await click('#mpJoin'); await shot('mp-lobby-badcode');
    await page.fill('#mpCode', 'ZZZZ'); await click('#mpJoin'); await wait(700); await shot('mp-lobby-noroom'); await page.fill('#mpCode', '');
    // the list of rooms is written again every three seconds, and on a slow page a real click never finds the button holding still: the click event is sent straight to it
    await page.locator(`#mpRooms button[data-code="${codeH}"]`).dispatchEvent('click'); await shows(page, 'mpRoom'); await wait(700); await shotScroll('mp-room-guest', 'mp'); await click('#mpLeave'); await shows(page, 'mpLobby');
    await click('#mpBattle button[data-v="versus"]'); await click('#mpCreate'); await shows(page, 'mpRoom'); await wait(700); await shotScroll('mp-room-host', 'mp'); await click('#mpLeave'); await shows(page, 'mpLobby');
  });
  await step('watch', async () => {
    await helper.click('#mpStart'); await until(helper, () => ['intro', 'play'].includes(__holdthat.state.mode)); await helper.evaluate(() => __holdthat.skipIntro()); await until(helper, () => __holdthat.state.mode === 'play');
    await until(page, c => { const b = document.querySelector(`#mpRooms button[data-watch="${c}"]`); return b && /live/.test(b.closest('tr').textContent); }, 8000, codeH); await shot('mp-lobby-live');
    await page.locator(`#mpRooms button[data-watch="${codeH}"]`).dispatchEvent('click'); // sent straight to the button, as in the lobby's walk
    await until(page, () => __holdthat.state.watching && __holdthat.state.mode === 'play', 20000); await wait(1500); await shot('watch');
    await click('#watchPlayers'); await shot('watch-players'); await click('#watchPlayers');
    await click('#watchFree'); await shot('watch-free'); await click('#watchFree');
    await click('#watchMenu'); await shot('watch-menu'); await B(() => __holdthat.togglePause(false));
    const w = app.rooms.world(codeH); w.time = w.def.timeLimit + 1;
    await until(page, () => ['outro', 'end'].includes(__holdthat.state.mode), 20000); await B(() => { const o = __holdthat.state.outro; if (o) o.t = o.dur; }); await shows(page, 'end', 30000); await shot('watch-end');
    await click('#retryBtn'); await shows(page, 'mpLobby'); await B(() => __holdthat.toTitle());
  });
  await step('online', async () => {
    await B(() => __holdthat.toTitle()); await click('#mpBtn'); await wait(500); if (await B(() => !document.getElementById('mpConnect').hidden)) { await page.fill('#mpName', 'Alpha'); await click('#mpConnectBtn'); } await shows(page, 'mpLobby');
    await click('#mpBattle button[data-v="duel"]'); await click('#mpCreate'); await shows(page, 'mpRoom'); const code = await B(() => document.getElementById('mpRoomCode').textContent);
    await wait(700); await click('#mpStart'); await until(page, () => __holdthat.state.mode === 'intro'); await shot('online-intro'); await B(() => __holdthat.skipIntro()); await until(page, () => __holdthat.state.mode === 'play'); await wait(1200); await shot('online-hud');
    await B(() => __holdthat.togglePause(true)); await shot('online-pause'); await B(() => __holdthat.togglePause(false));
    const w = app.rooms.world(code); w.time = w.def.timeLimit + 1;
    await until(page, () => ['outro', 'end'].includes(__holdthat.state.mode), 20000); await B(() => { const o = __holdthat.state.outro; if (o) o.t = o.dur; }); await shows(page, 'end', 30000); await shotScroll('online-end', 'end');
    await click('#menuBtn'); await until(page, () => __holdthat.state.mode === 'title');
  });

  await step('tutorial', async () => {
    await openTraining(); await click('#trainBtn'); await until(page, () => __holdthat.state.mode === 'intro'); await shot('intro-training'); await intoPlay();
    const count = await B(() => __holdthat.tutorial.steps.length);
    for (let i = 0; i < count; i++) { if (i === 0) await B(() => __holdthat.step(20)); await shot(`tut-${String(i + 1).padStart(2, '0')}`); if (i < count - 1) await B(() => __holdthat.tutorialNext()); }
    await B(() => { __holdthat.tutorialNext(); }); const ended = await toEnd(); if (ended) await shotScroll('end-training', 'end'); else console.log('training end not reached');
    await B(() => __holdthat.toTitle());
  });
  await step('practice', async () => { await openTraining(); await click('#practiceBtn'); await until(page, () => __holdthat.state.mode === 'intro'); await intoPlay(); await B(() => __holdthat.step(30)); await shot('practice'); await toTitle(); });

  await step('drill', async () => {
    await B(() => __holdthat.startBattle(0)); await until(page, () => __holdthat.state.mode === 'intro'); await wait(900); await shot('intro-drill'); await intoPlay();
    await B(() => __holdthat.step(30)); await shot('hud-drill-start');
    await B(() => __holdthat.step(600)); await shot('hud-drill-later');
    if (touch) { await page.tap('#tOrders').catch(() => { }); await frames(); if (!await B(() => document.body.classList.contains('orders-open'))) console.log('orders panel did not open by tap'); await shot('hud-orders-open'); await page.tap('#tOrders').catch(() => { }); }
    else { await page.keyboard.press('Backquote'); await shot('hud-map-hidden'); await page.keyboard.press('Backquote'); } // (the tactical map's key: it was Tab, the last weapon's now)
    await B(() => { const b = __holdthat, s = b.player; s.fr = { head: true, torso: true, arms: true, legs: true }; s.full = true; s.disabled = true; s.outT = b.world.time; b.step(90); }); await shot('hud-frozen');
    await B(() => __holdthat.togglePause(true)); await shot('pause');
    await click('#pauseSettings'); await shot('pause-settings'); await click('#settingsClose');
    await click('#pauseHelp'); await shot('pause-help'); await click('#helpClose');
    await B(() => __holdthat.togglePause(false));
    await freezeSide(0); if (await toEnd()) await shotScroll('end-loss', 'end');
    await click('#retryBtn'); await until(page, () => ['intro', 'play'].includes(__holdthat.state.mode)); await intoPlay(); await B(() => __holdthat.step(60));
    await freezeSide(1); if (await toEnd()) await shotScroll('end-win', 'end');
    await click('#menuBtn'); await until(page, () => __holdthat.state.mode === 'title'); await shot('title-after-win');
    await B(() => __holdthat.startBattle(0)); await intoPlay(); await B(() => { const w = __holdthat.world; w.time = (w.timeLimit || w.def.timeLimit || 480) + 1; }); if (await toEnd()) await shot('end-draw');
  });
  await step('arenas', async () => {
    for (const m of ['duel', 'tdm', 'ctf', 'survival']) {
      await B(m => __holdthat.startBattle(m, { side: 0 }), m); await until(page, () => __holdthat.state.mode === 'intro'); if (m === 'ctf') { await wait(900); await shot('intro-arena'); } await intoPlay();
      await B(() => __holdthat.step(45)); await shot(`hud-${m}`);
      if (m === 'survival') { await B(() => __holdthat.step(500)); await shot('hud-survival-later'); }
      if (m === 'tdm') { await B(() => { const b = __holdthat, s = b.player; s.fr = { head: true, torso: true, arms: true, legs: true }; s.full = true; s.disabled = true; s.outT = b.world.time; b.step(60); }); await shot('hud-tdm-frozen'); }
    }
    await B(() => { __holdthat.startBattle('tdm', { side: 0 }); }); await intoPlay(); await B(() => { const w = __holdthat.world; w.time = (w.timeLimit || (w.def && w.def.timeLimit) || 300) + 1; }); if (await toEnd()) await shotScroll('end-arena', 'end');
    await click('#menuBtn').catch(() => B(() => __holdthat.toTitle()));
  });
  // the Hull with every weapon carried: the weapon strip, the machine gun's marker from across the room, its prompt beside it, its panel on it (taken by the action: F, or a phone's Gun button), and the panel hot.
  // The bots are put away: one of them would take the gun
  await step('hull', async () => {
    await B(() => __holdthat.startBattle('tdm', { side: 0, map: 'hull', arms: 'all' })); await until(page, () => __holdthat.state.mode === 'intro'); await wait(900); await shot('intro-hull'); await intoPlay();
    await B(() => { const b = __holdthat, me = b.player; for (const s of b.world.soldiers) if (s !== me) { s.pos.set(40, 50, s.id * 3); s.vel.set(0, 0, 0); s.dormant = true; } me.shieldT = 1e9; b.step(30); }); await shot('hud-hull-strip');
    await B(() => { const b = __holdthat, s = b.player, g = b.world.guns[0]; s.contact = null; s.grab = false; s.vel.set(0, 0, 0); s.pos.copy(g.seat).addScaledVector(g.up, 1.5); b.step(1); }); await shot('hud-gun-prompt');
    if (touch) await page.tap('#tUse').catch(() => { }); else await page.keyboard.press('KeyF');
    await B(() => __holdthat.step(2)); if (!await B(() => __holdthat.player.mount != null)) console.log('the machine gun was not taken'); await shot('hud-gun-on');
    await B(() => { const b = __holdthat; b.world.guns[0].heat = 0.8; b.step(1); }); await shot('hud-gun-hot');
    await toTitle();
  });
  await step('lost', async () => {
    await until(page, () => __holdthat.state.mode === 'title');
    await click('#mpBtn'); await wait(500); if (await B(() => !document.getElementById('mpConnect').hidden)) { await click('#mpConnectBtn'); } await shows(page, 'mpLobby'); await click('#mpBattle button[data-v="duel"]'); await click('#mpCreate'); await shows(page, 'mpRoom'); await wait(700); await click('#mpStart'); await until(page, () => __holdthat.state.mode === 'intro'); await B(() => __holdthat.skipIntro()); await until(page, () => __holdthat.state.mode === 'play');
    if (helper) { await helper.evaluate(() => __holdthat.toTitle()); await helper.click('#mpBtn'); await wait(500); if (await helper.evaluate(() => !document.getElementById('mpConnect').hidden)) await helper.click('#mpConnectBtn'); await shows(helper, 'mpLobby'); }
    await app.close(); await until(page, () => __holdthat.state.mode === 'title' && !document.getElementById('titleNote').hidden, 20000); await shot('lost-connection-title');
    if (helper && vp === 'desk') { await until(helper, () => /Disconnected/.test(document.getElementById('mpStatus').textContent), 10000); await shot('lost-connection-lobby', helper); }
  });


  await browser.close().catch(() => { }); try { if (app) await app.close(); } catch { }
  return { shots, metrics, errors };
}

(async () => {
  // a folder holds one run; a size shot again replaces that size and leaves the others, so the sizes can be walked one at a time
  const file = path.join(OUT, 'audit.json'); let all = { sizes: {} }; try { all = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { }
  const t0 = Date.now(); let bad = 0, done = false;
  const keep = (vp, r) => {
    bad += r.errors.length; const old = PHASES.length === SCREENS.length ? null : all.sizes[vp]; // one screen shot again joins the pictures already there
    all.sizes[vp] = old ? { shots: [...new Set([...old.shots, ...r.shots])], metrics: { ...old.metrics, ...r.metrics }, errors: r.errors } : r;
    if (r.errors.length) console.log('ERRORS', JSON.stringify(r.errors, null, 1));
  };
  const finish = () => {
    if (done) return; done = true;
    all.version = require(path.join(ROOT, 'package.json')).version; all.made = new Date().toISOString();
    fs.writeFileSync(file, JSON.stringify(all, null, 1));
    const n = require('./page.cjs').build(OUT);
    console.log(`${n} pictures and index.html in ${path.relative(process.cwd(), OUT) || '.'}, ${Math.round((Date.now() - t0) / 1000)} s${bad ? `, ${bad} errors (in audit.json and on the page)` : ''}`);
    if (over) console.error(`audit: stopped at the ceiling of ${MIN} minutes (--minutes) with the walk unfinished. What it had is written.`);
    process.exit(over ? 1 : 0);
  };
  // the ceiling: the browser and the server are closed under the walk, which then falls through its screens and returns what it
  // has. A walk that does not return within 20 s of that is written from outside it.
  setTimeout(() => { over = true; if (!live) return; live.r.errors.push(`stopped at the ceiling of ${MIN} minutes (--minutes): the walk did not finish`); live.close(); const l = live; setTimeout(() => { keep(l.vp, l.r); finish(); }, 20000); }, MIN * 60000);
  for (const vp of sizes) { if (over) break; const r = await walk(vp); if (done) return; keep(vp, r); }
  finish();
})().catch(e => { console.error(e); process.exit(2); });
