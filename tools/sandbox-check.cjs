// Is the in-game sandbox showing what it says? Starts its own dev server on a free port, opens the game, loads every sandbox scene through its hook
// (window.__battleroom.sandbox), reads the world to see the scene is really there, and keeps one small picture each; then the panel's Truth switch,
// and every screen preview (src/sandbox/screens.js: each drives the real game to a screen, as a player's clicks would).
//   node tools/sandbox-check.cjs [--out clips/sandbox-check] [--only forest,lab,title] [--minutes 15]
// Not part of the smoke check: it is for whoever changes the sandbox, a scene or a screen preview.
const fs = require('fs'), path = require('path'), net = require('net'), { spawn } = require('child_process');
const { launch } = require('./e2e-lib.cjs');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const OUT = path.resolve(arg('--out', 'clips/sandbox-check')), only = arg('--only', '') ? arg('--only').split(',') : null, ROOT = path.join(__dirname, '..');
const freePort = () => new Promise((ok, no) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }).on('error', no); });
const taken = port => new Promise(ok => { const c = net.connect(port, '127.0.0.1').on('connect', () => { c.destroy(); ok(true); }).on('error', () => ok(false)); });
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const port = +arg('--port', 0) || await freePort();
  if (port === 8790) { console.error('sandbox-check: port 8790 is the live game'); process.exit(2); }
  // vite by its own file, never through npx: killing the wrapper would leave the server running. The proxy points nowhere, so no game server is touched
  const vite = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, env: { ...process.env, API_TARGET: 'http://127.0.0.1:9' }, stdio: 'ignore' });
  let browser = null, failed = 0, total = 0; const errors = [];
  const stop = async code => { try { if (browser) await browser.close(); } catch { } vite.kill('SIGTERM'); for (let i = 0; i < 20 && await taken(port); i++) await wait(250); if (await taken(port)) { vite.kill('SIGKILL'); await wait(500); } console.log(`dev server stopped; port ${port} is ${await taken(port) ? 'STILL IN USE' : 'free'}`); process.exit(code); };
  // stopped from outside (Ctrl-C, a timeout, a kill): the dev server goes with it, or it would keep its port
  let stopping = false; for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.on(sig, () => { if (stopping) return; stopping = true; console.log(`FAIL  stopped by ${sig}`); stop(code); });
  const deadline = setTimeout(() => { console.log('FAIL  out of time'); stop(2); }, +arg('--minutes', 15) * 60e3);
  const check = (name, ok, detail) => { total++; if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); };
  try {
    for (let i = 0; !await taken(port); i++) { if (i > 80) throw new Error('the dev server did not start'); await wait(250); }
    browser = await launch();
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(120000);
    page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_CONNECTION|WebSocket/.test(m.text())) errors.push(m.text()); });
    const base = `http://127.0.0.1:${port}/`;
    const boot = async () => { await page.goto(base); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 200, timeout: 120000 }); await page.evaluate(() => { const b = __battleroom; b.GFX.auto = false; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'check'); }); };
    const frames = (n = 3) => page.evaluate(n => new Promise(r => { const f = () => (--n <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
    const shot = async name => { await frames(); await page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 45 }); };
    await boot();
    const scenes = await page.evaluate(() => __battleroom.sandbox.scenes);
    check('the hook lists the range and the rules\' scenes', scenes[0] === 'range' && scenes.length > 20, scenes.length);
    // a link that names a scene opens it, with the tuning numbers it names (the tuning panel's Copy link)
    await page.goto('about:blank'); await page.goto(base + '#sandbox=forest&g=18'); await page.waitForFunction(() => window.__battleroom && __battleroom.sandbox.scene === 'forest', null, { polling: 200, timeout: 120000 }).catch(() => { });
    const linked = await page.evaluate(() => ({ scene: __battleroom.sandbox.scene, g: __battleroom.world.gravity, vals: __battleroom.tune.vals }));
    check('a link #sandbox=forest&g=18 opens the forest scene with gravity 18', linked.scene === 'forest' && linked.g === 18 && linked.vals.g === 18, linked);
    await page.goto('about:blank'); await boot();
    for (const id of scenes) {
      if (only && !only.includes(id)) continue; const e0 = errors.length;
      const r = await page.evaluate(id => { const b = __battleroom, sb = b.sandbox; sb.load(id); b.setManual(true); const w = b.world, t0 = w.tick; b.step(120);
        const part = k => w.stars.filter(st => st.part === k).length;
        return { scene: sb.scene, sandbox: !!w.sandbox, ran: w.tick - t0, arena: w.arena, map: w.map, gravity: w.gravity, trunks: part('trunk'), boughs: part('bough'), houses: w.town ? w.town.houses : 0, giants: (w.giants || []).length, lab: !!sb.lab, mode: b.state.mode }; }, id);
      // the duels with blades: one press starts a real swing, and it is over within 30 ticks
      let sw = null; if (id.startsWith('duel-swing')) sw = await page.evaluate(() => { const b = __battleroom; b.bladeSlash(); let on = -1, off = -1; for (let k = 1; k <= 40; k++) { b.step(1); const a = !!(b.player && b.player.arc); if (a && on < 0) on = k; if (!a && on >= 0 && off < 0) off = k; } return { on, off }; });
      await shot('scene-' + id);
      let ok = r.scene === id && r.sandbox && r.ran === 120 && errors.length === e0;
      if (id === 'range') ok = ok && r.arena === 'range';
      if (['forest', 'forest-duel'].includes(id)) ok = ok && r.gravity > 0 && r.trunks === 36 && r.boughs === 6;
      if (id === 'wilds') ok = ok && r.map === 'wilds' && r.houses > 0 && r.gravity > 0;
      if (id.startsWith('lab')) ok = ok && r.map === 'lab' && r.lab && await page.evaluate(() => !document.getElementById('sbxLab').hidden && /drawn|swing|holding/i.test(document.getElementById('sbxLab').textContent));
      if (sw) ok = ok && sw.on >= 1 && sw.off > sw.on && sw.off <= 30;
      check(`scene ${id}`, !!ok, { ...r, ...(sw ? { swing: sw } : {}), errors: errors.slice(e0, e0 + 2) });
    }
    // the panel's Truth switch, in the World tab: the sword lab's overlay and readout on any sandbox, and off again
    if (!only || only.includes('truth')) {
      const t = await page.evaluate(async () => { const b = __battleroom, q = s => document.querySelector(s); b.sandbox.load('forest-duel'); b.toggleTune(); q('#tune .sbx-tabs button[data-tab="world"]').click();
        const before = !!b.sandbox.lab; q('#sbxTruth').click(); b.step(4); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const on = { lab: !!b.sandbox.lab, pressed: q('#sbxTruth').getAttribute('aria-pressed'), readout: !q('#sbxLab').hidden }; return { before, on }; });
      await shot('panel-truth');
      const off = await page.evaluate(() => { document.querySelector('#sbxTruth').click(); return { lab: !!__battleroom.sandbox.lab, readout: !document.getElementById('sbxLab').hidden }; });
      check('the World tab\'s Truth switch turns the sword lab\'s overlay and readout on and off', !t.before && t.on.lab && t.on.pressed === 'true' && t.on.readout && !off.lab && !off.readout, { ...t, off });
    }
    // the screen previews, each from a fresh page
    const screens = await page.evaluate(async () => (await import('/src/sandbox/screens.js')).SCREENS.map(s => s.id));
    for (const id of screens) {
      if (only && !only.includes(id)) continue; const e0 = errors.length; await boot();
      const r = await page.evaluate(async id => { const { SCREENS } = await import('/src/sandbox/screens.js'), sc = SCREENS.find(s => s.id === id), b = __battleroom, doc = document, el = x => doc.getElementById(x), sleep = ms => new Promise(r => setTimeout(r, ms));
        const until = async (fn, ms = 40000) => { const t0 = performance.now(); while (!fn()) { if (performance.now() - t0 > ms) throw new Error('the game did not get there in time'); await sleep(50); } };
        const u = { doc, win: window, el, until, click: sel => doc.querySelector(sel).click(),
          play: async () => { await until(() => ['intro', 'play'].includes(b.state.mode)); b.skipIntro(); await until(() => b.state.mode === 'play'); b.setManual(true); },
          toEnd: async () => { b.step(40); b.setManual(false); await until(() => ['outro', 'end'].includes(b.state.mode)); const o = b.state.outro; if (o) o.t = o.dur; await until(() => !el('end').hidden); },
          freezeSide: side => b.world.soldiers.filter(s => s.army.side === side).forEach(s => { s.full = s.disabled = true; s.fr = { head: true, torso: true, arms: true, legs: true }; s.outT = 0; }) };
        try { await sc.go(b, u); return { shows: !!sc.shows(b, u) }; } catch (e) { return { error: String(e.message || e) }; } }, id);
      await shot('screen-' + id);
      check(`screen ${id} is up`, !r.error && r.shows && errors.length === e0, r.error || errors[e0]);
    }
    check('no page errors', errors.length === 0, errors.slice(0, 5));
  } catch (e) { console.error(e); failed++; }
  clearTimeout(deadline); console.log(`\n${total - failed}/${total} passed; pictures in ${OUT}`);
  await stop(failed ? 1 : 0);
})();
