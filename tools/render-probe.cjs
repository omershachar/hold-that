// How much a frame costs to draw, per room and graphics level: draw calls, triangles, JS ms a frame (the render call in brackets) and the whole frame with the software GPU.
//   node tools/render-probe.cjs --port <port> [--maps forest-watch,wilds-battle,deepwood,duel-swing-big@0] [--frames 40] [--repo <checkout>] [--json out.json]
// A map is a sandbox situation id; `id@0,2` measures it only at those levels (0 Low, 1 Medium, 2 High; all three when none is named).
// It starts its own Vite on the port (refusing 8790, the live game), on --repo (default: this checkout, so another checkout can be measured the same way), and stops it.
// Auto quality is turned off before measuring: it would change the level in the middle of a measurement. Headless Chromium draws in software, so the frame ms is
// only good for comparing two runs on the same machine; draw calls and triangles are exact. Run it alone: another browser job on the machine skews the ms
const path = require('path'), fs = require('fs'), { spawn } = require('child_process'), net = require('net');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const port = +arg('--port', 0), repo = path.resolve(arg('--repo', path.join(__dirname, '..'))), N = +arg('--frames', 40), out = arg('--json', null);
if (!port) { console.error('usage: node tools/render-probe.cjs --port <port> [--maps a,b@0,2] [--frames 40] [--repo dir] [--json out]'); process.exit(2); }
if (port === 8790) { console.error('refused: 8790 is the live game'); process.exit(2); }
const RUNS = arg('--maps', 'forest-watch,wilds-battle,deepwood,duel-swing-big@0').split(',').reduce((a, s) => { if (/^\d$/.test(s) && a.length) a[a.length - 1].qs.push(+s); else { const [id, q] = s.split('@'); a.push({ id, qs: q != null ? [+q] : [] }); } return a; }, []).map(r => ({ ...r, qs: r.qs.length ? r.qs : [0, 1, 2] }));
const { launch } = require(path.join(__dirname, 'e2e-lib.cjs'));
const wait = ms => new Promise(r => setTimeout(r, ms));
const taken = p => new Promise(ok => { const c = net.connect(p, '127.0.0.1').on('connect', () => { c.destroy(); ok(true); }).on('error', () => ok(false)); });
const QN = ['Low', 'Medium', 'High'];
(async () => {
  if (await taken(port)) { console.error(`port ${port} is taken`); process.exit(2); }
  const vite = spawn(process.execPath, [path.join(repo, 'node_modules/vite/bin/vite.js'), '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: repo, env: { ...process.env, API_TARGET: 'http://127.0.0.1:9' }, stdio: 'ignore' });
  const res = []; let browser, failed = false;
  try {
    for (let i = 0; !await taken(port); i++) { if (i > 240) throw new Error('vite did not start'); await wait(250); }
    browser = await launch();
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(300000);
    page.on('pageerror', e => console.error('page error:', e.message));
    await page.goto(`http://127.0.0.1:${port}/sandbox.html#screen=none-yet&paused=1`); await page.waitForFunction(() => window.__sandbox, null, { timeout: 120000 });
    for (const { id, qs } of RUNS) {
      await page.evaluate(h => { __sandbox.ready = false; __sandbox.error = null; location.hash = h; }, `situation=${id}&paused=1`);
      await page.waitForFunction(() => __sandbox.ready || __sandbox.error, null, { polling: 200, timeout: 300000 });
      const err = await page.evaluate(() => __sandbox.error && String(__sandbox.error)); if (err) { console.error(id + ': ' + err); failed = true; continue; }
      for (const q of qs) {
        // time every frame: the frame callback (JS), the render calls inside it, and the frame with a 1-pixel read that waits for the GPU to finish
        await page.evaluate(q => { const b = __sandbox.game, w = document.getElementById('game').contentWindow; b.GFX.auto = false; b.applyQuality(q, 'probe'); b.setManual(true); if (b.state.paused) b.togglePause();
          w.__T = { render: 0, frame: 0, wall: 0, n: 0, info: null, on: false }; if (w.__wrapped) return; w.__wrapped = true;
          const wr = (o, k) => { if (!o) return; const f = o[k].bind(o); o[k] = (...a) => { if (w.__depth) return f(...a); w.__depth = 1; const t = w.performance.now(); try { return f(...a); } finally { w.__depth = 0; w.__T.render += w.performance.now() - t; } }; };
          wr(b.composer, 'render'); wr(b.renderer, 'render');
          const raf = w.__raf = w.requestAnimationFrame.bind(w), gl = b.renderer.getContext(), px = new Uint8Array(4);
          w.requestAnimationFrame = cb => raf(ts => { const t = w.performance.now(); cb(ts); const t1 = w.performance.now(); b.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const T = w.__T;
            if (T.on) { T.frame += t1 - t; T.wall += w.performance.now() - t; T.n++; const i = b.renderer.info; T.calls = Math.max(T.calls || 0, i.render.calls); T.tri = Math.max(T.tri || 0, i.render.triangles); } }); }, q);
        const frames = n => page.evaluate(n => new Promise(r => { const b = __sandbox.game, w = document.getElementById('game').contentWindow; let k = 0; const f = () => { if (++k > n) return r(); b.step(1); w.__raf(f); }; w.__raf(f); }), n);
        await frames(15); // shaders compile, chunks build
        await page.evaluate(() => { const T = document.getElementById('game').contentWindow.__T; Object.assign(T, { render: 0, frame: 0, wall: 0, n: 0, calls: 0, tri: 0, on: true }); });
        await frames(N);
        const T = await page.evaluate(() => { const w = document.getElementById('game').contentWindow, b = __sandbox.game, T = w.__T; T.on = false; return { ...T, level: b.GFX.level }; });
        if (T.level !== q) console.error(`${id}: asked for level ${q}, measured at ${T.level}`);
        const row = { map: id, q, frames: T.n, calls: T.calls, tri: T.tri, jsMs: +(T.frame / T.n).toFixed(2), renderMs: +(T.render / T.n).toFixed(2), frameMs: +(T.wall / T.n).toFixed(1) };
        res.push(row); console.error(JSON.stringify(row));
      }
    }
  } catch (e) { console.error(e.stack || e); failed = true; }
  finally {
    try { await browser.close(); } catch { } vite.kill('SIGTERM'); await wait(1500); if (await taken(port)) vite.kill('SIGKILL');
    if (out) fs.writeFileSync(out, JSON.stringify(res, null, 1));
    console.log('| Map | Quality | Draw calls | Triangles | JS ms a frame (render call) | Frame ms |\n|---|---|---|---|---|---|');
    for (const r of res) console.log(`| ${r.map} | ${QN[r.q]} | ${r.calls} | ${(r.tri / 1000).toFixed(0)}k | ${r.jsMs} (${r.renderMs}) | ${r.frameMs} |`);
    process.exit(failed ? 1 : 0);
  }
})();
