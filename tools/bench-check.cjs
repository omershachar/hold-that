// Does the workbench work in a real page? Starts its own dev server of the game with the relay (BENCH=1) on a free port, opens the game and
// checks, with the real command line (tools/bench.mjs) wherever an agent would use it, that each order reaches the game's sandbox
// (window.__battleroom.sandbox, through src/client/benchlink.js): status, load, a recording made by real input that replays in Node to the same
// hashes, the view, the clock, the tuning, a note, a picture, the telemetry.
//   node tools/bench-check.cjs [--out clips/bench-check] [--port 5180] [--minutes 10]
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
  const deadline = setTimeout(() => { console.log('FAIL  out of time'); stop(2); }, +arg('--minutes', 10) * 60e3);
  const check = (name, ok, detail) => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); };
  // the real command line, as an agent runs it
  const bench = (...a) => new Promise(ok => { const c = spawn(process.execPath, [path.join(ROOT, 'tools/bench.mjs'), ...a, '--url', url], { cwd: ROOT }); let out = ''; c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; }); c.on('close', code => ok({ code, out: out.trim() })); });
  try {
    for (let i = 0; !await taken(port); i++) { if (i > 80) throw new Error('the dev server did not start'); await wait(250); }
    browser = await launch();
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }), page = await ctx.newPage(); page.setDefaultTimeout(120000);
    page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_CONNECTION|WebSocket/.test(m.text())) errors.push(m.text()); });
    const shot = name => page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 60 });
    const scene = id => page.waitForFunction(id => __battleroom.sandbox.scene === id && __battleroom.state.mode === 'play', id, { polling: 100, timeout: 60000 }).then(() => true, () => false);
    await page.goto(url + '/'); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 200, timeout: 120000 });
    await page.evaluate(() => { const b = __battleroom; b.GFX.auto = false; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'check'); });
    let st = null; for (let i = 0; i < 40; i++) { st = await bench('status'); if (/situation|title|scene/.test(st.out) && !/No game/.test(st.out)) break; await wait(300); }
    check('"bench status" lists the game: what it shows, its size, its controls, whether it records', st.code === 0 && /1280x720/.test(st.out) && /keyboard/.test(st.out) && /not recording/.test(st.out), st.out);

    // --- load, and a recording started and stopped from the command line, played with real input, replayed in Node ---
    const ld = await bench('load', 'duel-swing'); check('"bench load duel-swing" opens that scene in the game', ld.code === 0 && await scene('duel-swing'), ld.out);
    const bad = await bench('load', 'no-such-thing'); check('"bench load" with a name that is not a scene is refused', bad.code === 1 && /no scene/.test(bad.out), bad.out);
    const started = await bench('record', 'start'); await page.waitForFunction(() => __battleroom.sandbox.recording >= 0 && __battleroom.state.mode === 'play', null, { timeout: 20000 }).catch(() => { });
    await page.mouse.click(640, 360); await wait(300); const t0 = await page.evaluate(() => __battleroom.world.tick);
    const K = page.keyboard, M = page.mouse;
    await K.down('KeyW'); await wait(900); await M.move(700, 340, { steps: 4 }); await M.down(); await wait(120); await M.up(); await wait(900); await K.up('KeyW');
    await K.down('Space'); await wait(500); await K.up('Space'); await wait(700); await M.down(); await wait(120); await M.up(); await wait(500);
    await K.down('KeyD'); await M.move(560, 380, { steps: 4 }); await wait(800); await M.down(); await wait(120); await M.up(); await K.up('KeyD'); await wait(1500);
    const played = await page.evaluate(() => ({ ticks: __battleroom.sandbox.recording, tick: __battleroom.world.tick }));
    const stopped = await bench('record', 'stop'), file = (stopped.out.match(/^\S+\.json$/m) || [])[0];
    check('"bench record start" restarts the scene recording, and real input moves the clock', started.code === 0 && played.ticks > 120 && played.tick - t0 > 120, { ...played, t0 });
    check('"bench record stop" saves the recording under clips/bench/', stopped.code === 0 && !!file && /clips\/bench\//.test(file) && fs.existsSync(path.resolve(ROOT, file)), stopped.out.split('\n')[0]);
    if (file) { const r = spawnSync(process.execPath, [path.join(ROOT, 'tools/bench-replay.mjs'), path.resolve(ROOT, file), '--json'], { encoding: 'utf8' }); let j = {}; try { j = JSON.parse(r.stdout); } catch { }
      check('the recording replays in Node to the same hashes, and the replay saw the swings', r.status === 0 && j.ok === true && j.ticks >= played.ticks && j.checks >= 3 && j.tally.swings >= 1, { ok: j.ok, diverged: j.diverged, ticks: j.ticks, checks: j.checks, swings: j.tally && j.tally.swings, err: (r.stderr || '').slice(0, 200) }); }

    // --- the view and the clock ---
    const vw = await bench('view', 'follow', '1'); await wait(300); const v1 = await page.evaluate(() => ({ watching: __battleroom.state.watching, following: __battleroom.watch.following }));
    const back = await bench('view', 'play'); await wait(300); const v2 = await page.evaluate(() => __battleroom.state.watching);
    check('"bench view follow 1" watches soldier 1 with the game\'s own camera, and "view play" takes the seat back', vw.code === 0 && back.code === 0 && v1.watching && v1.following === 1 && !v2, { v1, v2 });
    await bench('speed', '0'); const p0 = await page.evaluate(() => __battleroom.world.tick); await wait(700); const p1 = await page.evaluate(() => __battleroom.world.tick); await bench('step'); await wait(200); const p2 = await page.evaluate(() => __battleroom.world.tick);
    check('"bench speed 0" holds the clock; "bench step" moves it two ticks', p1 === p0 && p2 === p0 + 2, { p0, p1, p2 });
    const rate = async s => { await bench('speed', s); await wait(300); const a = await page.evaluate(() => [__battleroom.world.tick, performance.now()]); await wait(2500); const b = await page.evaluate(() => [__battleroom.world.tick, performance.now()]); return (b[0] - a[0]) / ((b[1] - a[1]) / 1000); };
    const full = await rate('1'), quarter = await rate('0.25'); await bench('speed', '1');
    check('"bench speed 0.25" runs the clock at about a quarter of full speed', quarter > 3 && quarter < full * 0.6, { full: +full.toFixed(1), quarter: +quarter.toFixed(1) });

    // --- the tuning, a note, a picture, the telemetry ---
    await bench('load', 'forest'); await scene('forest'); const set = await bench('set', 'g=18', 'walk=7'); await page.waitForFunction(() => __battleroom.world.gravity === 18, null, { polling: 100, timeout: 20000 }).catch(() => { });
    const k = await page.evaluate(() => ({ g: __battleroom.world.gravity, vals: __battleroom.tune.vals })), st2 = await bench('status'), nope = await bench('set', 'g=heavy');
    check('"bench set g=18 walk=7" changes the running forest at once, "bench status" shows it, and a value that is not a number is refused', set.code === 0 && k.g === 18 && k.vals.walk === 7 && /tuning g 18/.test(st2.out) && nope.code === 1 && /takes a number/.test(nope.out), { k, status: st2.out });
    const sy = await bench('say', 'Try a strong swing off a rope.'); await wait(300); const said = await page.evaluate(() => document.getElementById('feed').textContent); await shot('desktop-note');
    check('"bench say" puts the note on the screen', sy.code === 0 && /Try a strong swing off a rope\./.test(said), said);
    const sh = await bench('shot'), pic = (sh.out.match(/^\S+\.jpg$/m) || [])[0], abs = pic && path.resolve(ROOT, pic);
    // not black: the picture is read back in the page and its brightness measured
    const seen = abs && fs.existsSync(abs) ? await page.evaluate(async src => { const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]; return { w: im.width, h: im.height, mean: +(sum / (d.length / 4) / 3).toFixed(1) }; }, 'data:image/jpeg;base64,' + fs.readFileSync(abs).toString('base64')) : null;
    check('"bench shot" saves a picture of the game at most 960 wide, and it is not black', sh.code === 0 && !!seen && seen.w <= 960 && seen.w >= 300 && seen.mean > 4, { pic, ...seen });
    if (abs && fs.existsSync(abs)) fs.copyFileSync(abs, path.join(OUT, 'bench-shot.jpg'));
    const wt = await bench('watch', '--seconds', '3'), lines = wt.out.split('\n').filter(l => /^tick \d+/.test(l));
    check('"bench watch" prints the telemetry as it comes: the tick, where the suit is and how fast', lines.length >= 5 && /at -?\d/.test(lines[0]) && /m\/s/.test(lines[0]), { lines: lines.length, first: lines[0] });
    check('no page errors', errors.length === 0, errors.slice(0, 3).map(e => e.slice(0, 200)));
  } catch (e) { console.error(e); failed++; }
  clearTimeout(deadline); console.log(`\n${total - failed}/${total} passed; pictures in ${OUT}`);
  await stop(failed ? 1 : 0);
})();
