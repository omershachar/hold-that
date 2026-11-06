#!/usr/bin/env node
// The battle's flow around the battle: endings, lost connections, a lobby left open. Menus are real clicks and keys through real rooms on a real server.
// That server runs here, in this process, on dist/ (build first), because these checks end its battles (the clock runs out) and shut it down. The debug hook only
// changes the moment (a clock, the manual sim) and reads back the effect; the network's timing is changed by holding a message or a close back in the page.
//   node tools/e2e-flow.cjs        CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { chromium } = require('playwright');

const wait = ms => new Promise(r => setTimeout(r, ms));
const frames = (page, n = 3) => page.evaluate(n => new Promise(r => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

// a slow link, in the page: __lag.end holds back the server's `end` message, __lag.close a socket's close event
function slowLink() {
  window.__lag = { end: 0, close: 0 };
  const WS = window.WebSocket, later = (ms, f, e) => ms ? setTimeout(() => f(e), ms) : f(e);
  window.WebSocket = class extends WS {
    set onmessage(f) { super.onmessage = e => later(/^\{"t":"end"/.test(e.data) ? __lag.end : 0, f, e); }
    set onclose(f) { super.onclose = e => later(__lag.close, f, e); }
  };
}

async function flowChecks({ browser, check, watch }) {
  const { createGameServer } = await import('../server/app.mjs');
  const serve = async () => { const app = createGameServer({ multiplayer: true, diagnostics: false }), { port } = await app.listen(0, '127.0.0.1'); return { app, url: `http://127.0.0.1:${port}/` }; };
  const open = async url => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await ctx.addInitScript(slowLink);
    const page = await ctx.newPage(); watch(page);
    await page.goto(url); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    return page;
  };
  const shows = (page, id, ms = 8000) => page.waitForFunction(id => !document.getElementById(id).hidden, id, { polling: 100, timeout: ms }).then(() => true, () => false);
  const until = (page, fn, ms = 8000, arg) => page.waitForFunction(fn, arg, { polling: 100, timeout: ms }).then(() => true, () => false);
  const toLobby = async (page, name = 'Alpha') => { await page.click('#mpBtn'); await page.fill('#mpName', name); await page.click('#mpConnectBtn'); return shows(page, 'mpLobby'); };
  const makeRoom = async (page, battle = 'duel') => { await page.click(`#mpBattle button[data-v="${battle}"]`); await page.click('#mpCreate'); await shows(page, 'mpRoom'); return page.evaluate(() => document.getElementById('mpRoomCode').textContent); };
  const startRoom = async page => { await page.click('#mpStart'); return until(page, () => __battleroom.state.mode === 'intro'); };
  const intoPlay = async page => { await page.keyboard.press('Enter'); return until(page, () => __battleroom.state.mode === 'play'); };
  // the room's battle runs out of time, on the server
  const runOut = (app, code) => { const w = app.rooms.world(code); w.time = w.def.timeLimit + 1; };
  const overMenus = {
    intro: async () => { },
    play: async page => { await intoPlay(page); },
    pause: async page => { await intoPlay(page); await page.keyboard.press('Escape'); await until(page, () => __battleroom.state.mode === 'pause'); },
    help: async page => { await overMenus.pause(page); await page.click('#pauseHelp'); await until(page, () => __battleroom.state.mode === 'help'); },
    settings: async page => { await overMenus.pause(page); await page.click('#pauseSettings'); await until(page, () => __battleroom.state.mode === 'settings'); },
  };

  /* ---------- an online battle ends, whatever the player has open ---------- */
  {
    const { app, url } = await serve(), page = await open(url);
    for (const over of ['pause', 'help', 'settings', 'intro']) {
      await toLobby(page); const code = await makeRoom(page); await startRoom(page); await overMenus[over](page);
      const before = await page.evaluate(() => __battleroom.state.mode);
      runOut(app, code);
      const ended = await shows(page, 'end', 20000);
      const seen = await page.evaluate(() => { const s = __battleroom.state; return { mode: s.mode, paused: s.paused, verdict: document.getElementById('verdict').textContent, how: document.getElementById('endHow').textContent, retry: document.getElementById('retryBtn').textContent }; });
      check(`flow: a battle that ends during ${over} reaches the end screen`, before === over && ended && seen.mode === 'end' && !seen.paused && seen.verdict === 'Draw' && /^Time\./.test(seen.how) && seen.retry === 'Back to the room', { before, ended, seen });
      if (!ended) await page.evaluate(() => __battleroom.toTitle()); else await page.click('#menuBtn');
      await until(page, () => __battleroom.state.mode === 'title');
    }

    /* ---------- an arena's end screen scores it as an arena, when the server's totals come late ---------- */
    await toLobby(page); const code = await makeRoom(page); await startRoom(page); await intoPlay(page);
    await page.evaluate(() => { __lag.end = 1000; }); runOut(app, code);
    const ended = await shows(page, 'end', 20000), medals = await page.evaluate(() => [...document.querySelectorAll('#medals .medal')].map(m => m.textContent));
    await page.evaluate(() => { __lag.end = 0; });
    check('flow: an online arena shows arena medals when `end` arrives after the last snapshot', ended && medals.includes('Blade work') && !medals.includes('Gate rule'), { ended, medals });
    await page.context().close(); await app.close();
  }

  /* ---------- the attract battle rolls over behind a menu, and the menu stays alive ---------- */
  {
    const { app, url } = await serve(), page = await open(url), guest = await open(url);
    const rollOver = async page => { await page.evaluate(() => { const b = __battleroom; window.__old = b.world; b.world.time = 401; }); return until(page, () => __battleroom.world !== window.__old); };
    await toLobby(page); const code = await makeRoom(page);
    const rolled = await rollOver(page), mode = await page.evaluate(() => __battleroom.state.mode);
    check('flow: the attract battle rolls over behind a room, and the screen is still the room', rolled && mode === 'mp', { rolled, mode });
    await toLobby(guest, 'Bravo'); await guest.fill('#mpCode', code); await guest.click('#mpJoin');
    check('flow: after the rollover a player who joins appears in the room', await until(page, () => /Bravo/.test(document.getElementById('mpSides').textContent)));
    await page.click('#mpLeave');
    check('flow: after the rollover Leave room goes back to the lobby', await shows(page, 'mpLobby'));
    await rollOver(page);
    await guest.click('#mpLeave'); await shows(guest, 'mpLobby'); const code2 = await makeRoom(guest);
    check('flow: after the rollover the room list keeps updating', await until(page, code2 => !!document.querySelector(`#mpRooms button[data-code="${code2}"]`), 10000, code2), code2);
    await guest.context().close(); await page.context().close();
    const alone = await open(url), onTitle = () => until(alone, () => __battleroom.state.mode === 'title' && !document.getElementById('title').hidden);
    await rollOver(alone);
    check('flow: the title itself stays the title through a rollover', await alone.evaluate(() => __battleroom.state.mode === 'title'));
    await alone.click('#settingsBtn'); await rollOver(alone); await alone.keyboard.press('Escape');
    check('flow: after the rollover Esc still closes settings', await onTitle());
    await alone.reload(); await alone.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    await alone.click('#helpBtn'); await rollOver(alone); await alone.keyboard.press('Escape');
    check('flow: after the rollover Esc still closes help', await onTitle());
    await alone.context().close(); await app.close();
  }

  /* ---------- the charge ring, in a second battle ---------- */
  {
    const { app, url } = await serve(), page = await open(url);
    const ring = () => page.evaluate(() => { const c = document.getElementById('charge'), s = getComputedStyle(c); return { on: c.classList.contains('on'), display: s.display, opacity: +s.opacity }; });
    const held = async () => { await page.keyboard.down('Space'); await frames(page, 4); await wait(400); const r = await ring(); await page.keyboard.up('Space'); return r; };
    const shown = r => r.on && r.display !== 'none' && r.opacity > 0;
    await page.evaluate(() => __battleroom.startBattle(0)); await intoPlay(page);
    const first = await held();
    check('flow: holding push shows the charge ring in a first battle', shown(first), first);
    // the battle ends with a charge still held: the ring goes with the crosshair
    await page.keyboard.down('Space'); await frames(page, 4);
    await page.evaluate(() => { const w = __battleroom.world; w.time = w.timeLimit + 1; }); const ended = await shows(page, 'end', 20000), atEnd = await ring(); await page.keyboard.up('Space');
    check('flow: no ring is left on the screen after a battle ends mid-charge', ended && (atEnd.display === 'none' || !atEnd.on), atEnd);
    await page.click('#retryBtn'); await shows(page, 'brief'); await page.click('#launchBtn'); await until(page, () => __battleroom.state.mode === 'intro'); const again = await intoPlay(page);
    await frames(page, 3); const idle = await ring();
    check('flow: nothing held, no ring in the next battle', again && !idle.on && idle.opacity === 0, { again, idle });
    const second = await held();
    check('flow: holding push shows the charge ring in the next battle', shown(second), second);
    await page.context().close(); await app.close();
  }

  /* ---------- each battle's beams in its own armies' colours ---------- */
  {
    const { app, url } = await serve(), page = await open(url);
    const beamsOf = () => page.evaluate(() => {
      const b = __battleroom, tones = b.world.armies.map(a => new b.THREE.Color(a.color).multiplyScalar(1.6)), own = (c, t) => Math.abs(c.r - t.r) + Math.abs(c.g - t.g) + Math.abs(c.b - t.b) < 0.01;
      const count = tones.map(() => 0); let stray = 0;
      for (let i = 0; i < 6000 && !count.slice(1).some(Boolean); i++) { b.beams.length = 0; b.step(1); for (const m of b.beams) { const k = tones.findIndex(t => own(m.color, t)); if (k < 0) stray++; else count[k]++; } if (stray) break; if (b.world.result) break; }
      return { count, stray, armies: b.world.armies.map(a => a.short) };
    });
    await page.evaluate(() => __battleroom.setManual(true));
    const attract = await beamsOf();
    check('flow: the attract battle fires in its own colours (and so has seen army 1)', attract.count[1] > 0 && attract.stray === 0, attract);
    for (const n of [1, 2]) {
      await page.evaluate(n => { const b = __battleroom; b.startBattle(n); b.skipIntro(); }, n); await until(page, () => __battleroom.state.mode === 'play');
      const seen = await beamsOf();
      check(`flow: drill ${n + 1}'s enemy fires in its own colour, not the last battle's`, seen.count.slice(1).some(Boolean) && seen.stray === 0, seen);
    }
    await page.context().close(); await app.close();
  }

  /* ---------- the connection is lost, whatever the player has open ---------- */
  for (const over of ['intro', 'play', 'pause', 'help', 'settings']) {
    const { app, url } = await serve(), page = await open(url);
    await toLobby(page); await makeRoom(page); await startRoom(page); await overMenus[over](page);
    if (over === 'play') { await page.mouse.click(640, 360); await until(page, () => !!document.pointerLockElement, 3000); }
    const before = await page.evaluate(() => __battleroom.state.mode), locked = await page.evaluate(() => !!document.pointerLockElement);
    await app.close();
    const back = await until(page, () => __battleroom.state.mode === 'title' && !document.getElementById('title').hidden, 8000);
    const seen = await page.evaluate(() => { const n = document.getElementById('titleNote'); return { mode: __battleroom.state.mode, online: __battleroom.state.online, note: n ? n.textContent : null, noteShown: !!n && !n.hidden && n.getBoundingClientRect().height > 0, intro: document.getElementById('introcard').hidden }; });
    check(`flow: connection lost during ${over}: back on the title, with the reason on it`, before === over && back && !seen.online && seen.intro && seen.noteShown && /lost the connection/i.test(seen.note), { before, back, seen });
    if (over === 'play') check('flow: the connection lost with the mouse locked lets go of the mouse', locked && await until(page, () => !document.pointerLockElement, 3000), { locked });
    if (over === 'play' && seen.noteShown) { await page.click('#title .eyebrow'); check('flow: a click on the title clears the reason', await page.evaluate(() => document.getElementById('titleNote').hidden)); }
    await page.context().close();
  }
  {
    const { app, url } = await serve(), page = await open(url);
    await toLobby(page); const code = await makeRoom(page); await startRoom(page); await intoPlay(page); runOut(app, code);
    const ended = await shows(page, 'end', 20000); await app.close(); await wait(1000);
    check('flow: the connection lost on the end screen leaves the end screen up', ended && await page.evaluate(() => __battleroom.state.mode === 'end' && !document.getElementById('end').hidden));
    await page.context().close();
  }

  /* ---------- a refusal in the lobby is seen, on a phone's screen too ---------- */
  {
    const { app, url } = await serve(), page = await open(url); await page.setViewportSize({ width: 390, height: 844 });
    const said = async () => { await until(page, () => document.getElementById('mpStatus').textContent); return page.evaluate(() => { const e = document.getElementById('mpStatus'), r = e.getBoundingClientRect(), at = document.elementFromPoint(r.left + 2, r.top + r.height / 2); return { text: e.textContent, seen: r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && at === e }; }); };
    await toLobby(page);
    await page.fill('#mpCode', 'ZZZZ'); await page.click('#mpJoin'); const noRoom = await said();
    check('flow: joining a code with no room says so, in view at 390x844', noRoom.seen && /No room/.test(noRoom.text), noRoom);
    await page.click('#mpCreate'); await shows(page, 'mpRoom');
    const left = await page.evaluate(() => { const b = document.getElementById('mpLeave'), r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, status: document.getElementById('mpStatus').textContent }; });
    await page.mouse.click(left.x, left.y); await wait(150);
    check('flow: a tap on Leave room as the room appears does not walk out, and the refusal is gone', await page.evaluate(() => !document.getElementById('mpRoom').hidden) && !left.status, left);
    await page.click('#mpLeave'); await shows(page, 'mpLobby'); await page.click('#mpCreate'); const cool = await said();
    check('flow: the cooldown on making rooms says so', cool.seen && /Wait a moment/.test(cool.text), cool);
    await wait(2100); await page.click('#mpLeave').catch(() => { }); await page.dblclick('#mpCreate'); await shows(page, 'mpRoom'); await wait(400);
    const twice = await page.evaluate(() => ({ status: document.getElementById('mpStatus').textContent, room: !document.getElementById('mpRoom').hidden }));
    check('flow: a double tap on Create makes the room with no refusal', twice.room && !twice.status, twice);
    await page.context().close(); await app.close();
  }
  {
    const app = createGameServer({ multiplayer: true, diagnostics: false, maxRooms: 1 }), { port } = await app.listen(0, '127.0.0.1'), url = `http://127.0.0.1:${port}/`;
    const a = await open(url), b = await open(url); await b.setViewportSize({ width: 390, height: 844 });
    await toLobby(a); await a.click('#mpCreate'); await shows(a, 'mpRoom'); await toLobby(b, 'Bravo'); await b.click('#mpCreate');
    await until(b, () => document.getElementById('mpStatus').textContent);
    const st = await b.evaluate(() => { const e = document.getElementById('mpStatus'), r = e.getBoundingClientRect(); return { text: e.textContent, seen: r.height > 0 && r.top >= 0 && r.bottom <= innerHeight }; });
    check('flow: a full server says so in the lobby', st.seen && /server is full/.test(st.text), st);
    await a.context().close(); await b.context().close(); await app.close();
  }

  /* ---------- connecting and disconnecting ---------- */
  {
    const { app, url } = await serve(), page = await open(url);
    await toLobby(page); await page.click('#mpDisconnect'); await wait(800);
    const status = await page.evaluate(() => document.getElementById('mpStatus').textContent);
    check('flow: Disconnect is not reported as a lost connection', status === '' && await page.evaluate(() => !document.getElementById('mpConnect').hidden), status);
    // Disconnect then Connect on a slow link: the old socket's close arrives after the new one is up
    await page.evaluate(() => { __lag.close = 2500; }); await page.click('#mpConnectBtn'); await shows(page, 'mpLobby'); await page.click('#mpDisconnect'); await page.click('#mpConnectBtn'); const up = await shows(page, 'mpLobby'); await wait(3000);
    await page.click('#mpCreate', { timeout: 3000 }).catch(() => { });
    check('flow: an old socket closing late leaves the new connection working', up && await shows(page, 'mpRoom'), { up });
    await page.context().close(); await app.close();
  }
  {
    const { app, url } = await serve(), page = await open(url);
    await page.route('**/api/info', async r => { await wait(400); await r.continue(); });
    await page.click('#mpBtn'); await page.fill('#mpName', 'Alpha'); await page.dblclick('#mpConnectBtn');
    const up = await shows(page, 'mpLobby'); await wait(1000);
    const { clients } = app.rooms.stats();
    check('flow: a double click on Connect opens one connection, not two', up && clients === 1, { up, clients });
    await page.context().close(); await app.close();
  }
}

module.exports = { flowChecks };

if (require.main === module) (async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const _ctx = browser.newContext.bind(browser);
  browser.newContext = async o => { const c = await _ctx(o); await c.addInitScript(() => { try { if (!localStorage.getItem('battleroom.settings')) localStorage.setItem('battleroom.settings', JSON.stringify({ quality: 0, map: 'steel' })); } catch { } }); return c; };
  let failed = 0, total = 0; const errors = [];
  const check = (name, ok, detail) => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); };
  const watch = page => { page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); };
  await flowChecks({ browser, check, watch });
  check('flow: no console errors or page errors', errors.length === 0, errors.slice(0, 5));
  await browser.close();
  console.log(`\n${total - failed}/${total} passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
