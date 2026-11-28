#!/usr/bin/env node
// How a phone draws, on an emulated phone at dpr 3: the real composer target at each quality, picked by real CDP touches; Dead Orbit's GPU memory over restarts; auto quality climbing and stopping;
// the title's calm 30 fps. Software rendering can't reach 55 fps, so the climb is judged on forceFps through the real frame loop. No real phone has run this, and a phone's GPU frame times can't be measured here.
//   node tools/e2e-render.cjs [url]        CHROME=<binary> uses another Chromium. tools/e2e.cjs runs it too
const { wait, frames } = require('./e2e-lib.cjs');


async function renderChecks({ browser, url, check, watch }) {
  const phone = async (settings, viewport = { width: 844, height: 390 }) => {
    const ctx = await browser.newContext({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
    await ctx.addInitScript(s => { localStorage.setItem('battleroom.settings', JSON.stringify(s)); }, settings);
    const page = await ctx.newPage(); watch(page); const cdp = await ctx.newCDPSession(page);
    await page.goto(url); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    const tap = async sel => { const b = await page.locator(sel).evaluate(e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); const t = Date.now() / 1000;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [b], timestamp: t }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: t + 0.06 }); await wait(250); };
    return { ctx, page, tap, B: (fn, arg) => page.evaluate(fn, arg) };
  };
  const target = B => B(() => { const b = __battleroom, rt = b.composer.renderTarget1, c = b.renderer.domElement; return { level: b.GFX.level, target: [Math.floor(rt.width), Math.floor(rt.height)], samples: rt.samples, canvas: [c.width, c.height], note: document.getElementById('qualityNote').textContent }; });
  const same = t => t.target[0] === t.canvas[0] && t.target[1] === t.canvas[1];
  // the page's own requestAnimationFrame hands the real frame() a display's timestamps, slowly, starting from the game's first request. __jump(ms) puts a gap in front of the next frame
  const clocked = hz => { const real = window.requestAnimationFrame.bind(window), each = Math.max(1, Math.round(hz / 30)); let queue = []; window.__n = 0; window.__jump = ms => { window.__clock += ms; };
    window.requestAnimationFrame = f => { if (window.__clock === undefined) window.__clock = performance.now(); queue.push(f); return 0; }; const tick = () => { for (let k = 0; k < each && window.__clock !== undefined; k++) { const q = queue; queue = []; window.__clock += 1000 / hz; window.__n++; for (const f of q) f(window.__clock); } real(tick); }; real(tick); };

  /* ---------- the composer draws what Settings says ---------- */
  { const { ctx, page, tap, B } = await phone({ quality: 0 });
    await tap('#settingsBtn');
    for (const [v, canvas, samples, say] of [[1, [844, 390], 0, 'Medium at 1.00x'], [2, [1266, 585], 4, 'High at 1.50x'], [1, [844, 390], 0, 'Medium at 1.00x'], [0, [633, 292], 0, 'Low at 0.75x']]) {
      await tap(`#sQuality button[data-v="${v}"]`); await frames(page, 2); const t = await target(B);
      check(`render: tapping ${say.split(' ')[0]}: the composer's target is the canvas, ${canvas.join('x')} at dpr 3, and Settings says so`, t.level === v && same(t) && t.canvas[0] === canvas[0] && t.canvas[1] === canvas[1] && t.samples === samples && t.note.includes(say), t); }
    // turning the phone keeps the scale
    await tap('#sQuality button[data-v="1"]'); await page.setViewportSize({ width: 390, height: 844 }); await wait(400); await frames(page, 2); let t = await target(B);
    check('render: Medium, turned upright: still 1x', same(t) && t.canvas[0] === 390 && t.canvas[1] === 844, t);
    await tap('#sQuality button[data-v="2"]'); await frames(page, 2); await page.setViewportSize({ width: 844, height: 390 }); await wait(400); await frames(page, 2); t = await target(B);
    check('render: High, turned on its side: still 1.5x', same(t) && t.canvas[0] === 1266 && t.canvas[1] === 585, t);
    await ctx.close(); }

  /* ---------- Dead Orbit's vents leave nothing behind ---------- */
  { const { ctx, page, B } = await phone({ quality: 0 });
    const start = async n => { await B(n => __battleroom.startBattle(n, { side: 0 }), n); await frames(page, 3); return B(() => { const b = __battleroom, seen = new Set(); let vents = 0; b.camera.parent.traverse(o => { if (o.geometry && o.geometry.parameters && o.geometry.parameters.radiusTop === 2.2) { vents++; seen.add(o.geometry); } }); return { ...b.renderer.info.memory, vents, discs: seen.size }; }); };
    await start('survival'); const runs = []; for (let i = 0; i < 4; i++) runs.push(await start('survival'));
    check('render: Dead Orbit, three more restarts: geometries and textures stay level, ten vents on one shared disc', runs.every(r => r.geometries === runs[0].geometries && r.textures === runs[0].textures && r.vents === 10 && r.discs === 1), runs);
    const other = await start('tdm'); check('render: another battle has no vents', other.vents === 0, other);
    await ctx.close(); }

  /* ---------- auto quality: a real Settings tap, the real frame loop, a stated frame rate ---------- */
  { const { ctx, page, tap, B } = await phone({ quality: 1 });
    await B(() => __battleroom.forceFps(60)); await tap('#settingsBtn'); await tap('#sQuality button[data-v="-1"]'); await tap('#settingsClose');
    const auto = await B(() => ({ auto: __battleroom.GFX.auto, level: __battleroom.GFX.level, mode: __battleroom.state.mode })); check('render: tapping Auto on a phone starts at Medium', auto.auto && auto.level === 1 && auto.mode === 'title', auto);
    await wait(18000); const calm = await B(() => ({ level: __battleroom.GFX.level, streak: __battleroom.GFX.highStreak })); check('render: 18 s at 60 fps on the calm title do not climb: it only draws half its frames', calm.level === 1 && calm.streak === 0, calm);
    await B(() => { const b = __battleroom; b.startBattle('tdm', { side: 0 }); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __battleroom.state.mode === 'play', null, { polling: 100, timeout: 30000 });
    const t0 = Date.now(); await wait(12000); const early = await target(B); check('render: 12 s of play at 60 fps: not yet', early.level === 1 && same(early), early);
    // Auto quality judges a second only when no frame in it took longer than one (a longer gap is boot, or a phone waking). A runner whose software renderer is slower than that can never be judged,
    // up or down: then these say so and stand aside, and are not failures. The decisions themselves are in test/autoquality.test.mjs
    const worstFrame = () => B(() => new Promise(r => { let last = performance.now(), worst = 0, n = 0; const f = () => { const now = performance.now(); worst = Math.max(worst, now - last); last = now; if (++n < 12) requestAnimationFrame(f); else r(+(worst / 1000).toFixed(2)); }; requestAnimationFrame(f); }));
    const tooSlow = async what => { const g = await worstFrame(); if (g <= 0.9) return false; console.log(`SKIP  render: ${what}: a frame takes ${g} s here, and auto quality judges no second with a frame over one second in it`); return true; };
    const climbed = await page.waitForFunction(() => __battleroom.GFX.level === 2, null, { polling: 100, timeout: 120000 }).then(() => true, () => false);
    if (climbed || !(await tooSlow('the climb to High'))) {
      const took = (Date.now() - t0) / 1000; await frames(page, 2); const up = await target(B);
      check('render: about 15 s at 60 fps climbs to High, and the composer goes with it', took >= 13 && up.level === 2 && same(up) && up.canvas[0] === 1266 && up.samples === 4, { seconds: +took.toFixed(1), ...up });
      await B(() => __battleroom.forceFps(30)); const stepped = await page.waitForFunction(() => __battleroom.GFX.level === 1, null, { polling: 100, timeout: 180000 }).then(() => true, () => false);
      if (stepped || !(await tooSlow('the step back to Medium'))) {
        await frames(page, 2); const down = await target(B);
        check('render: slow seconds step back to Medium at 1x, and the feed says so', down.level === 1 && same(down) && down.canvas[0] === 844 && await B(() => __battleroom.GFX.stepped && /Graphics set to Medium/.test(document.getElementById('feed').textContent)), down);
        await B(() => __battleroom.forceFps(60)); await wait(20000); const stay = await B(() => ({ level: __battleroom.GFX.level, streak: __battleroom.GFX.highStreak })); check('render: 20 s back at 60 fps: it stays at Medium for the session', stay.level === 1 && stay.streak === 0, stay);
      }
    }
    await ctx.close(); }

  /* ---------- the calm title. A real 60 Hz can't happen on software rendering, so the real frame() runs on the clock above: drawn frames, the fps and the sim's time are all read against that clock ---------- */
  const rates = async (touch, hz, seconds) => { const ctx = await browser.newContext({ viewport: { width: 320, height: 180 }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => localStorage.setItem('battleroom.settings', JSON.stringify({ quality: 0 }))); await ctx.addInitScript(clocked, hz);
    const page = await ctx.newPage(); watch(page); await page.goto(url); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    const read = () => page.evaluate(() => ({ clock: __clock, n: __n, drawn: __battleroom.renderer.info.render.frame, sim: __battleroom.world.time, fps: __battleroom.fps, attract: __battleroom.state.attract }));
    const a = await read(); await page.waitForFunction(end => __clock >= end, a.clock + seconds * 1000, { polling: 250, timeout: 300000 }); const e = await read(); await ctx.close(); const s = (e.clock - a.clock) / 1000;
    return { hz, display: +((e.n - a.n) / s).toFixed(1), drawn: +((e.drawn - a.drawn) / s).toFixed(1), simPerSecond: +((e.sim - a.sim) / s).toFixed(2), fps: +e.fps.toFixed(1), attract: e.attract }; };
  for (const hz of [60, 120, 30]) { const r = await rates(true, hz, 2.5);
    check(`render: a phone at ${hz} Hz draws the title at about 30 fps, its battle keeps real time, and fps reads ${hz}, not the drawn rate`, r.attract && Math.abs(r.drawn - 30) <= 2 && Math.abs(r.simPerSecond - 1) <= 0.1 && Math.abs(r.fps - hz) <= hz * 0.1, r); }
  const plain = await rates(false, 60, 1.5); check('render: a desktop still draws every frame of the title', plain.attract && Math.abs(plain.drawn - 60) <= 3 && Math.abs(plain.simPerSecond - 1) <= 0.1, plain);
  /* ---------- a size change draws at once on the calm title, where the next frame might have been skipped ---------- */
  { const ctx = await browser.newContext({ viewport: { width: 320, height: 180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }); await ctx.addInitScript(() => localStorage.setItem('battleroom.settings', JSON.stringify({ quality: 0 }))); await ctx.addInitScript(clocked, 60);
    const page = await ctx.newPage(); watch(page); await page.goto(url); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title', null, { polling: 250, timeout: 90000 });
    // from the frame just after a draw, does the very next frame draw?
    const nextDraws = act => page.evaluate(act => new Promise(done => { const b = __battleroom, info = b.renderer.info.render; let was = info.frame; const seek = () => { if (info.frame === was) { was = info.frame; return requestAnimationFrame(seek); } const f = info.frame; if (act === 'quality') b.applyQuality(0, 'check'); if (act === 'resize') dispatchEvent(new Event('resize')); requestAnimationFrame(() => done(info.frame - f)); }; requestAnimationFrame(seek); }), act);
    const none = await nextDraws(null), quality = await nextDraws('quality'), size = await nextDraws('resize');
    check('render: on the calm title the frame after a draw is skipped, unless the quality or the size just changed', none === 0 && quality === 1 && size === 1, { none, quality, size });
    await ctx.close(); }

  /* ---------- the real fps measure with real gaps in the clock: no forceFps here ---------- */
  { const ctx = await browser.newContext({ viewport: { width: 320, height: 180 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }); await ctx.addInitScript(() => localStorage.setItem('battleroom.settings', JSON.stringify({ quality: -1, map: 'steel' }))); await ctx.addInitScript(clocked, 60);
    const page = await ctx.newPage(); watch(page); await page.goto(url); await page.waitForFunction(() => window.__battleroom && __battleroom.state.mode === 'title' && __n > 5, null, { polling: 250, timeout: 90000 });
    const G = () => page.evaluate(() => { const g = __battleroom.GFX; return { auto: g.auto, level: g.level, stepped: g.stepped, low: g.lowStreak, high: g.highStreak, fps: +__battleroom.fps.toFixed(1) }; });
    const jump = async ms => { await page.evaluate(ms => { __jump(ms); window.__at = __n; }, ms); await page.waitForFunction(() => __n >= __at + 4, null, { polling: 50, timeout: 60000 }); };
    for (const ms of [3000, 1500, 1200, 20000]) await jump(ms); const woke = await G();
    check('render: gaps of 3, 1.5, 1.2 and 20 s, as a boot or waking the phone would leave, are no slow seconds', woke.auto && woke.level === 1 && !woke.stepped && woke.low === 0, woke);
    await page.evaluate(() => { const b = __battleroom; b.startBattle('tdm', { side: 0 }); b.skipIntro(); b.setManual(true); }); await page.waitForFunction(() => __battleroom.state.mode === 'play' && __battleroom.GFX.highStreak >= 1, null, { polling: 100, timeout: 240000 });
    await jump(1500); const long = await G(); check('render: a gap over a second ends the climb\'s run without counting as slow', long.high === 0 && long.low === 0 && long.level === 1 && !long.stepped, long);
    await page.waitForFunction(() => __battleroom.GFX.highStreak >= 1, null, { polling: 100, timeout: 240000 }); await page.evaluate(() => __jump(600)); await page.waitForFunction(() => __battleroom.GFX.lowStreak === 1, null, { polling: 50, timeout: 240000 }); const hitch = await G();
    check('render: a 0.6 s hitch counts at its real length: a slow second, not a smooth one', hitch.high === 0 && hitch.low === 1 && hitch.fps < 42 && hitch.level === 1, hitch);
    await ctx.close(); }
}

module.exports = { renderChecks };

if (require.main === module) require('./e2e-lib.cjs').run('render', renderChecks);
