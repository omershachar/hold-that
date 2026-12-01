// Does the workbench work in a real page? Starts its own dev server with the relay (BENCH=1) on a free port, opens the
// sandbox page and checks, with the real command line (tools/bench.mjs) wherever an agent would use it: the layout and
// the drawer, a recording made by real input that replays in Node to the same hashes, the viewer, and the relay's orders.
//   node tools/bench-check.cjs [--out clips/bench-check] [--port 5180] [--minutes 14]
// Not part of the smoke check: it is for whoever changes the workbench. Recordings and the shot go to clips/bench/.
const fs = require('fs'), path = require('path'), net = require('net'), { spawn, spawnSync } = require('child_process');
const { launch } = require('./e2e-lib.cjs');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const ROOT = path.join(__dirname, '..'), OUT = path.resolve(arg('--out', 'clips/bench-check'));
const freePort = () => new Promise((ok, no) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }).on('error', no); });
const taken = port => new Promise(ok => { const c = net.connect(port, '127.0.0.1').on('connect', () => { c.destroy(); ok(true); }).on('error', () => ok(false)); });
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const port = +arg('--port', 0) || await freePort(), url = `http://127.0.0.1:${port}`;
  if (port === 8790) { console.error('bench-check: port 8790 is the live game'); process.exit(2); }
  if (await taken(port)) { console.error(`bench-check: port ${port} is in use`); process.exit(2); }
  const vite = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, env: { ...process.env, API_TARGET: 'http://127.0.0.1:9', BENCH: '1' }, stdio: 'ignore' });
  let browser = null, failed = 0, total = 0; const errors = [];
  const stop = async code => { try { if (browser) await browser.close(); } catch { } vite.kill('SIGTERM'); for (let i = 0; i < 20 && await taken(port); i++) await wait(250); if (await taken(port)) { vite.kill('SIGKILL'); await wait(500); } console.log(`dev server stopped; port ${port} is ${await taken(port) ? 'STILL IN USE' : 'free'}`); process.exit(code); };
  let stopping = false; for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.on(sig, () => { if (stopping) return; stopping = true; console.log(`FAIL  stopped by ${sig}`); stop(code); });
  const deadline = setTimeout(() => { console.log('FAIL  out of time'); stop(2); }, +arg('--minutes', 14) * 60e3);
  const check = (name, ok, detail) => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); };
  // the real command line, as an agent runs it
  const bench = (...a) => new Promise(ok => { const c = spawn(process.execPath, [path.join(ROOT, 'tools/bench.mjs'), ...a, '--url', url], { cwd: ROOT }); let out = ''; c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; }); c.on('close', code => ok({ code, out: out.trim() })); });
  try {
    for (let i = 0; !await taken(port); i++) { if (i > 80) throw new Error('the dev server did not start'); await wait(250); }
    browser = await launch();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }), page = await ctx.newPage(); page.setDefaultTimeout(120000);
    page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_CONNECTION|WebSocket/.test(m.text())) errors.push(m.text()); });
    const ready = () => page.waitForFunction(() => window.__sandbox && (__sandbox.ready || __sandbox.error), null, { polling: 200, timeout: 120000 });
    // a link, then Restart: a link that differs only in the view or the speed reloads nothing by itself
    const open = async hash => { await page.evaluate(h => { location.hash = h; }, hash); await wait(200); await page.evaluate(() => { __sandbox.ready = false; document.getElementById('restart').click(); }); await ready(); };
    const shot = name => page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 60 });
    const drawer = () => page.evaluate(() => document.body.classList.contains('drawer'));

    // --- the layout: the game is the window, the drawer is over it ---
    await page.goto(`${url}/sandbox.html#situation=duel-swing&quality=low`); await page.waitForFunction(() => window.__sandbox); await ready();
    const lay = await page.evaluate(() => { const f = document.getElementById('game').getBoundingClientRect(); return { w: Math.round(f.width), h: Math.round(f.height), x: Math.round(f.left), y: Math.round(f.top), inner: [document.getElementById('game').contentWindow.innerWidth, document.getElementById('game').contentWindow.innerHeight] }; });
    check('the game fills the window, and a link that names a situation opens with the drawer closed', lay.w === 1280 && lay.h === 720 && lay.x === 0 && lay.y === 0 && lay.inner[0] === 1280 && !(await drawer()), lay);
    await page.waitForFunction(() => __sandbox.relay.up, null, { timeout: 20000 }).catch(() => { });
    check('the page is connected to the relay', await page.evaluate(() => __sandbox.relay.up));
    await wait(600); await shot('desktop-closed');
    await page.keyboard.press('Backquote'); const opened = await drawer(); await wait(400); await shot('desktop-open');
    await page.mouse.click(900, 400); await wait(200); const shut = !(await drawer());
    await page.keyboard.press('Backquote'); const viaGame = await drawer(); await page.keyboard.press('Backquote'); // the game's frame has the keyboard after the click (F2 there is the game's own tuning panel)
    check('the ` key opens the drawer, a click on the game closes it, and the ` key pressed inside the game opens it again', opened && shut && viaGame && !(await drawer()), { opened, shut, viaGame });
    await page.setViewportSize({ width: 844, height: 390 }); await wait(800); await shot('phone-wide-closed'); await page.evaluate(() => __sandbox.setDrawer(true)); await wait(400); await shot('phone-wide-open'); await page.evaluate(() => __sandbox.setDrawer(false));
    const small = await page.evaluate(() => { const f = document.getElementById('game').getBoundingClientRect(), o = document.getElementById('open').getBoundingClientRect(); return { w: Math.round(f.width), h: Math.round(f.height), button: [Math.round(o.width), Math.round(o.height)] }; });
    check('in a window 844 x 390 the game still fills it and the corner button is big enough for a finger', small.w === 844 && small.h === 390 && small.button[0] >= 40 && small.button[1] >= 40, small);
    await page.setViewportSize({ width: 1280, height: 720 }); await wait(500);

    // --- a recording, started and stopped from the command line, played with real input, replayed in Node ---
    const started = await bench('record', 'start'); await page.waitForFunction(() => __sandbox.rec && __sandbox.ready, null, { polling: 200, timeout: 120000 });
    await page.mouse.click(640, 360); await page.waitForFunction(() => __sandbox.live && !__sandbox.live.wait, null, { timeout: 20000 }).catch(() => { });
    const took = await page.evaluate(() => !__sandbox.live.wait), t0 = await page.evaluate(() => __sandbox.game.world.tick);
    const K = page.keyboard, M = page.mouse;
    await K.down('KeyW'); await wait(900); await M.move(700, 340, { steps: 4 }); await M.down(); await wait(120); await M.up(); await wait(900); await K.up('KeyW');
    await K.down('Space'); await wait(500); await K.up('Space'); await wait(700); await M.down(); await wait(120); await M.up(); await wait(500);
    await M.down({ button: 'right' }); await wait(900); await M.up({ button: 'right' }); await K.down('KeyD'); await M.move(560, 380, { steps: 4 }); await wait(800); await M.down(); await wait(120); await M.up(); await K.up('KeyD');
    await K.down('KeyS'); await wait(1200); await M.down(); await wait(120); await M.up(); await wait(1500); await K.up('KeyS'); await wait(1500);
    const light = await page.evaluate(() => ({ shown: !document.getElementById('rec').hidden, text: document.getElementById('rec').textContent, ticks: __sandbox.rec.ticks, played: __sandbox.game.world.tick }));
    const stopped = await bench('record', 'stop'), file = (stopped.out.match(/^\S+\.json$/m) || [])[0];
    check('"bench record start" restarts the scenario recording, the red light shows, and real input moves the clock', started.code === 0 && took && light.shown && light.played - t0 > 200, { ...light, t0, took });
    check('"bench record stop" saves the recording under clips/bench/', stopped.code === 0 && !!file && /clips\/bench\//.test(file) && fs.existsSync(path.resolve(ROOT, file)), stopped.out.split('\n')[0]);
    if (file) { const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/bench-replay.mjs'), path.resolve(ROOT, file), '--json'], { encoding: 'utf8' }); let j = {}; try { j = JSON.parse(r.stdout); } catch { }
      check('the recording replays in Node to the same hashes, and the replay saw the swings', r.status === 0 && j.ok === true && j.ticks >= light.ticks && j.checks >= 10 && j.tally.swings >= 1, { ok: j.ok, diverged: j.diverged, lastGood: j.lastGood, ticks: j.ticks, checks: j.checks, tally: j.tally, topSpeed: j.topSpeed, err: (r.stderr || '').slice(0, 200) }); }

    // --- the viewer ---
    const seat = () => page.evaluate(() => { const b = __sandbox.game, d = document.getElementById('game').contentDocument; return { watching: b.state.watching, mine: b.player ? b.player.id : null, following: b.watch.following, free: b.watch.free, tick: b.world.tick, bar: !d.getElementById('watchbar').hidden, body: d.body.classList.contains('watching'), touch: d.getElementById('touch').hidden, hud: !d.getElementById('hud').hidden, cross: d.getElementById('cross').hidden }; });
    // a staged battle between bots, opened watching: the staged camera stands aside for the game's own
    await open('situation=battle-opening&quality=low&view=follow'); await wait(1500);
    const f0 = await seat(); await page.click('#open'); await page.click('#next'); const f1 = await seat(); await page.click('#prev'); const f2 = await seat(); await page.evaluate(() => __sandbox.setDrawer(false)); await wait(300); await shot('desktop-follow');
    check('a link with view=follow opens a staged battle watched with the game\'s own camera, and Next and Previous change who is followed', f0.watching && f0.bar && f0.following >= 0 && f1.following !== f0.following && f2.following === f0.following && f0.tick > 60, { f0: f0.following, f1: f1.following, f2: f2.following, tick: f0.tick });
    await page.evaluate(() => __sandbox.setView({ cam: 'free' })); const fr = await seat(); await page.evaluate(() => __sandbox.setView({ cam: 'play' })); const staged = await page.evaluate(() => { __sandbox.advance(2); return { watching: __sandbox.game.state.watching }; });
    check('the free camera, and back to the moment as it was staged', fr.watching && fr.free && !staged.watching, { free: fr.free, staged });
    // the duel you play: leave your seat to watch, and take it back
    await open('situation=duel-swing&quality=low&level=0'); await page.mouse.click(640, 360); await page.waitForFunction(() => !__sandbox.live.wait, null, { timeout: 20000 }).catch(() => { }); await wait(500);
    const before = await seat(); await page.evaluate(() => __sandbox.setView({ cam: 'follow' })); await wait(400); const away = await seat(); await page.evaluate(() => __sandbox.setView({ cam: 'play' })); await wait(400); const back = await seat();
    check('watching your own duel and taking the seat back: the watching bar comes and goes, the suit is yours throughout, the HUD and the touch layer are as they were', !before.watching && away.watching && away.bar && away.body && away.mine === before.mine && !back.watching && !back.bar && !back.body && back.mine === before.mine && back.touch === before.touch && back.hud === before.hud && back.cross === before.cross && back.tick > away.tick, { before, away, back });
    await page.evaluate(() => __sandbox.setView({ cam: 'follow', paused: true })); await wait(300); const p0 = await seat(); await wait(700); const p1 = await seat();
    await page.evaluate(() => document.getElementById('step').click()); const p2 = await seat();
    check('paused, the clock stands still; One frame moves it two ticks', p1.tick === p0.tick && p2.tick === p0.tick + 2, { p0: p0.tick, p1: p1.tick, p2: p2.tick });
    const rate = async change => { await page.evaluate(c => __sandbox.setView(c), change); await wait(300); const a = await page.evaluate(() => [__sandbox.game.world.tick, performance.now()]); await wait(2500); const b = await page.evaluate(() => [__sandbox.game.world.tick, performance.now()]); return (b[0] - a[0]) / ((b[1] - a[1]) / 1000); };
    const fullRate = await rate({ paused: false, speed: 1 }), quarter = await rate({ speed: 0.25 });
    check('a quarter speed runs the clock at about a quarter of full speed', quarter > 5 && quarter < 24 && quarter < fullRate * 0.6, { fullRate: +fullRate.toFixed(1), quarter: +quarter.toFixed(1) });
    // restart: the same scenario, the same seed. Stepped by hand the same number of ticks, the two worlds are the same world
    const again = async () => { await page.evaluate(() => { __sandbox.ready = false; document.getElementById('restart').click(); }); await ready(); return page.evaluate(() => { const b = __sandbox.game; b.setManual(true); while (b.world.tick < 400) b.step(1); return { tick: b.world.tick, hash: b.stateHash(), seed: b.world.seed }; }); };
    await page.evaluate(() => __sandbox.setView({ paused: true, speed: 1 })); const r1 = await again(), r2 = await again();
    check('Restart gives the same battle: the same seed, and the same world 400 ticks in', r1.seed === r2.seed && r1.hash === r2.hash && r1.tick === 400, { r1, r2 });

    // --- the relay's orders, by the command line ---
    const st = await bench('status'); check('"bench status" lists this page: its situation, size, controls and whether it records', st.code === 0 && /situation duel-swing/.test(st.out) && /1280x720/.test(st.out) && /keyboard/.test(st.out) && /not recording/.test(st.out), st.out);
    const ld = await bench('load', 'clash', 'quality=low'); await page.waitForFunction(() => __sandbox.view.item.id === 'clash' && __sandbox.ready, null, { polling: 200, timeout: 120000 }).catch(() => { });
    check('"bench load clash" loads it on the page', ld.code === 0 && await page.evaluate(() => __sandbox.view.item.id === 'clash' && __sandbox.ready), ld.out);
    const bad = await bench('load', 'no-such-thing'); check('"bench load" with a name that is not a situation is refused', bad.code === 1 && /no situation or screen/.test(bad.out));
    const sy = await bench('say', 'Try a strong swing off a rope.'), noted = await page.evaluate(() => ({ shown: !document.getElementById('note').hidden, text: document.getElementById('noteText').textContent })); await shot('desktop-note');
    await page.click('#noteOk'); check('"bench say" puts the note on the screen, and Got it takes it away', sy.code === 0 && noted.shown && noted.text === 'Try a strong swing off a rope.' && await page.evaluate(() => document.getElementById('note').hidden), noted);
    const vw = await bench('view', 'follow', '6'), sp = await bench('speed', '0.5'); await wait(300); const drove = await page.evaluate(() => ({ cam: __sandbox.view.cam, who: __sandbox.view.who, following: __sandbox.game.watch.following, speed: __sandbox.view.speed }));
    check('"bench view follow 6" and "bench speed 0.5" drive the viewer', vw.code === 0 && sp.code === 0 && drove.cam === 'follow' && drove.following === 6 && drove.speed === 0.5, drove);
    const wt = await bench('watch', '--seconds', '3'), lines = wt.out.split('\n').filter(l => /^tick \d+/.test(l));
    check('"bench watch" prints the telemetry as it comes: the tick, where the suit is and how fast', lines.length >= 5 && /at -?\d/.test(lines[0]) && /m\/s/.test(lines[0]), { lines: lines.length, first: lines[0], last: lines[lines.length - 1] });
    const sh = await bench('shot'), pic = (sh.out.match(/^\S+\.jpg$/m) || [])[0], abs = pic && path.resolve(ROOT, pic);
    // not black: the picture is read back in the page and its brightness measured
    const seen = abs && fs.existsSync(abs) ? await page.evaluate(async src => { const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let sum = 0, lit = 0; for (let i = 0; i < d.length; i += 4) { const l = d[i] + d[i + 1] + d[i + 2]; sum += l; if (l > 90) lit++; } return { w: im.width, h: im.height, mean: +(sum / (d.length / 4) / 3).toFixed(1), lit: +(lit / (d.length / 4)).toFixed(3) }; }, 'data:image/jpeg;base64,' + fs.readFileSync(abs).toString('base64')) : null;
    check('"bench shot" saves a picture of the game at most 960 wide, and it is not black', sh.code === 0 && !!seen && seen.w <= 960 && seen.w >= 300 && seen.mean > 4 && seen.lit > 0.002, { pic, ...seen });
    if (abs && fs.existsSync(abs)) fs.copyFileSync(abs, path.join(OUT, 'bench-shot.jpg'));
    // --- the tuning knobs of the forest: by the link, by the command line, on the world that is running, and in the status ---
    const lf = await bench('load', 'forest', 'quality=low', 'paused=1', 'pull=55'); await page.waitForFunction(() => __sandbox.view.item.id === 'forest' && __sandbox.ready, null, { polling: 200, timeout: 120000 }).catch(() => { });
    const k0 = await page.evaluate(() => ({ knobs: __sandbox.knobs, g: __sandbox.game.world.gravity, tick: __sandbox.game.world.tick, shown: !document.getElementById('knobs').hidden, fly: !document.getElementById('fly').hidden }));
    const set = await bench('set', 'g=14', 'walk=7', 'hurtLegs=25'); await page.waitForFunction(() => __sandbox.game.world.gravity === 14, null, { polling: 100, timeout: 20000 }).catch(() => { });
    const k1 = await page.evaluate(async () => { const C = await new (document.getElementById('game').contentWindow.Function)("return import('/src/sim/constants.js')")(); const r = { knobs: __sandbox.knobs, g: __sandbox.game.world.gravity, tick: __sandbox.game.world.tick, walk: C.GRAV.walk, tank0: C.GRAV.gas, pull: C.GRAV.pull, hurtLegs: C.GRAV.hurtLegs, link: __sandbox.link(), line: document.getElementById('knobLine').textContent, fly: __sandbox.fly, gas: document.getElementById('flyGas').textContent, hands: document.getElementById('flyLv').textContent + '/' + document.getElementById('flyRv').textContent };
      // the game's own tuning panel, opened from the drawer: a card a group, a slider a knob, and the link's numbers on them
      document.getElementById('knobOpen').click(); const d = document.getElementById('game').contentDocument, q = sel => d.querySelector(sel);
      return { ...r, panel: !q('#tune').hidden, cards: d.querySelectorAll('#tune .tune-card').length, sliders: d.querySelectorAll('#tune input[type=range]').length, folded: q('#tune .tune-tabs button[data-c="fall"]').classList.contains('set'), out: q('#tune label[data-k="g"] output').textContent, slider: q('#tune label[data-k="g"] input').value }; });
    await wait(700); const st2 = await bench('status'), nope = await bench('set', 'g=heavy');
    check('a link opens the forest with pull=55; "bench set g=14 walk=7 hurtLegs=25" changes the running world and the rules\' tables in the page at once, with no restart; the drawer, the link and "bench status" show it; a value that is not a number is refused',
      lf.code === 0 && k0.shown && k0.fly && k0.knobs.pull === 55 && k0.g > 9 && set.code === 0 && k1.g === 14 && k1.walk === 7 && k1.pull === 55 && k1.hurtLegs === 25 && k1.tick >= k0.tick && k1.tick < k0.tick + 600 && /g=14/.test(k1.link) && /walk=7/.test(k1.link) && /pull=55/.test(k1.link) && /^1\.43x as built$/.test(k1.out) && k1.slider === '14' && /tuning g 14 · walk 7 · pull 55 · hurtLegs 25/.test(st2.out) && nope.code === 1 && /takes a number/.test(nope.out), { k0, k1, status: st2.out, set: set.out });
    check('the drawer opens the game\'s own tuning panel (eight cards and My sets, a slider a number, a dot on a card with a change) and shows the changed set as one line to copy; the readout shows the tank and both hands',
      k1.panel && k1.cards === 9 && k1.sliders >= 40 && k1.line === 'g=14 walk=7 pull=55 hurtLegs=25' && k1.folded && !!k1.fly && k1.fly.tank === k1.tank0 && k1.fly.gas > 0 && k1.fly.hands.join() === 'ready,ready' && k1.fly.roll === 'ready' && parseFloat(k1.gas) > 0 && k1.hands === 'ready/ready', { line: k1.line, panel: k1.panel, cards: k1.cards, sliders: k1.sliders, folded: k1.folded, fly: k1.fly, gas: k1.gas, hands: k1.hands });
    check('no page errors', errors.length === 0, errors.slice(0, 5));
  } catch (e) { console.error(e); failed++; }
  clearTimeout(deadline); console.log(`\n${total - failed}/${total} passed; pictures in ${OUT}`);
  await stop(failed ? 1 : 0);
})();
