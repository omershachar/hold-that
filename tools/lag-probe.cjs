// Does the game feel laggy, as a player gets it: real play in real time on the GPU, every frame timed.
//   node tools/lag-probe.cjs <url> [--sizes 1280x720,1920x1080,2560x1440,1920x1080@1.5] [--plays tdm:sphere,tdm:steel,hull,army] [--q 0,1,2 | auto] [--seconds 20] [--profile out.cpuprofile] [--cpu 2]
// The url is a server of your own with a fresh build (the live game's ports are refused). A size is css pixels, @ the display's scale. A play is a battle and its room; hull is the Hull with its arms; army is the 40 a side drill.
// --cpu 2: a processor half as fast as this one, which is what a laptop on its battery is.
// The pilot looks round, pushes and fires, so his own effects are in the count. fps: frames drawn a second. p50, p95, p99, worst: ms between two frames. >33, >100: how many gaps were longer than that (a stutter, a freeze).
// js: ms of script a frame, the median and the 99th in a hundred. first5: the worst gap in the first five seconds of play, where shaders are still being built. programs: shader programs built during play (each one is a hitch). level: the quality at the end
const path = require('path'), fs = require('fs'), { launch, flownPlayers, GPU, wait } = require(path.join(__dirname, 'e2e-lib.cjs'));
const url = process.argv[2], arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
if (!url || url.startsWith('--')) { console.error('usage: node tools/lag-probe.cjs <url of a server of your own> [--sizes ..] [--plays ..] [--q 2|auto] [--seconds 20]'); process.exit(2); }
if (['8790', '5174'].includes(new URL(url).port)) { console.error('refused: that is the live game'); process.exit(2); }
const sizes = arg('--sizes', '1920x1080').split(','), plays = arg('--plays', 'tdm:sphere').split(','), qs = arg('--q', '2').split(','), secs = +arg('--seconds', 20), prof = arg('--profile', null), slow = +arg('--cpu', 1), third = +arg('--third', 0); // (--third 1: played in third person)
const at = (a, p) => a.length ? a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN;
(async () => {
  const browser = await launch(); flownPlayers(browser);
  console.log(`${GPU ? 'GPU' : 'SOFTWARE'}, ${secs} s a row\n| Size | Play | Set | fps | p50 | p95 | p99 | worst | >33 | >100 | js p50/p99 | first5 | programs | level |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|`);
  for (const size of sizes) for (const play of plays) for (const q of qs) {
    const [wh, dpr = 1] = size.split('@'), [width, height] = wh.split('x').map(Number);
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: +dpr, serviceWorkers: 'block' }), page = await ctx.newPage(); page.setDefaultTimeout(120000);
    page.on('pageerror', e => console.error('page error:', e.message));
    // the frame's script time: every animation frame callback, measured from outside the game
    await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__L = { on: false, js: [] }; window.requestAnimationFrame = cb => raf(t => { const a = performance.now(); cb(t); if (window.__L.on) window.__L.js.push(performance.now() - a); }); window.__raf = raf; });
    if (slow > 1) { const c = await ctx.newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate', { rate: slow }); }
    await page.goto(url); await page.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { timeout: 120000 }); await wait(2500);
    const cdp = prof ? await ctx.newCDPSession(page) : null; if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); }
    await page.evaluate(([play, q, third]) => { __holdthat.SET.third = third;
      const b = __holdthat, [mode, map] = play.split(':'); if (q === 'auto') b.GFX.auto = true; else { b.GFX.auto = false; b.applyQuality(+q, 'probe'); }
      if (mode === 'army') b.startBattle(0, map ? { map } : {}); else if (mode === 'hull') b.startBattle('tdm', { side: 0, map: 'hull', arms: 'all' }); else b.startBattle(mode, { side: 0, ...(map ? { map } : {}) });
      b.skipIntro();
    }, [play, q, third]);
    await page.waitForFunction(() => __holdthat.state.mode === 'play'); if (cdp) await cdp.send('Profiler.start');
    const r = await page.evaluate(secs => new Promise(ok => {
      const b = __holdthat, L = window.__L, gaps = [], p0 = b.renderer.info.programs.length; let last = 0, t0 = 0, next = 0, k = 0; L.js.length = 0; L.on = true;
      const f = t => { if (!t0) { t0 = last = t; } else { gaps.push([t - t0, t - last]); last = t; }
        try { b.look(6, Math.sin(t / 700) * 2); if (t > next && b.state.mode === 'play') { next = t + 350; k++; if (k % 4 === 0) b.pushDown(); else if (k % 4 === 1) b.pushUp(); else b.playerFire(); } } catch (e) { window.__err = String(e); }
        if (t - t0 < secs * 1000) window.__raf(f); else { L.on = false; ok({ gaps, js: L.js, programs: b.renderer.info.programs.length - p0, level: b.QUALITY[b.GFX.level].name, err: window.__err, px: [b.canvas?.width || document.getElementById('c').width, document.getElementById('c').height] }); } };
      window.__raf(f); }), secs);
    if (cdp) { const { profile } = await cdp.send('Profiler.stop'); fs.writeFileSync(prof, JSON.stringify(profile)); }
    if (r.err) console.error('input:', r.err);
    const g = r.gaps.map(x => x[1]), f1 = x => Number.isFinite(x) ? x.toFixed(1) : '-';
    console.log(`| ${size} | ${play} | ${q} | ${f1(1000 * g.length / g.reduce((a, b) => a + b, 0))} | ${f1(at(g, 0.5))} | ${f1(at(g, 0.95))} | ${f1(at(g, 0.99))} | ${f1(Math.max(...g))} | ${g.filter(x => x > 33.5).length} | ${g.filter(x => x > 100).length} | ${f1(at(r.js, 0.5))}/${f1(at(r.js, 0.99))} | ${f1(Math.max(...r.gaps.filter(x => x[0] < 5000).map(x => x[1])))} | ${r.programs} | ${r.level} ${r.px.join('x')} |`);
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
