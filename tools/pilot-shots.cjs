// Pictures of the pilots in a room with gravity (the forest), staged through the debug hook on a dev server you name, and what drawing them costs:
//   node tools/pilot-shots.cjs <url> [--out clips/pilot-look/after] [--only 1,3]
// a pilot from behind on a rope, the same pilot from the side, one from the front close, first person, the two sides at 80 m, a pilot in a giant's hand, the two sides at 20, 80 and 120 m (8).
// Then a forest duel framed at Low and at High: triangles, draw calls, and the milliseconds of JavaScript a frame and in drawing the bodies, printed and written to cost.json. Refuses the live game's port (8790)
const path = require('path'), fs = require('fs'), { chromium } = require('playwright');
const argv = process.argv.slice(2), url = argv.find(a => /^https?:/.test(a)), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
if (!url) { console.error('usage: node tools/pilot-shots.cjs <dev server url> [--out dir] [--only 1,2]'); process.exit(2); }
if (/:8790(\/|$)/.test(url)) { console.error('refused: 8790 is the live game'); process.exit(2); }
const OUT = path.resolve(arg('--out', 'clips/pilot-look')), only = arg('--only', null), want = n => !only || only.split(',').includes(String(n));
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(180000);
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  // every frame's JavaScript, timed round the game's own frame callback, and what the renderer drew in it
  await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__frames = [];
    window.requestAnimationFrame = cb => raf(ts => { const t0 = performance.now(); cb(ts); const b = window.__battleroom; if (b && b.renderer) window.__frames.push({ ms: performance.now() - t0, tri: b.renderer.info.render.triangles, calls: b.renderer.info.render.calls }); if (window.__frames.length > 400) window.__frames.shift(); }); });
  await page.goto(url.replace(/\/?$/, '/')); await page.waitForFunction(() => window.__battleroom && window.__battleroom.startBattle);
  const B = (fn, a) => page.evaluate(fn, a);
  const shot = async (name, wait = 900) => { await page.waitForTimeout(wait); const f = path.join(OUT, name + '.jpg'); await page.screenshot({ path: f, type: 'jpeg', quality: 88 }); console.log(f); };
  await B(() => { const b = window.__battleroom; b.GFX.auto = false; b.applyQuality(2, 'shots'); });
  // a battle, still: both swords out on every suit, the brains off, the HUD hidden
  const start = (battle, map) => B(([battle, map]) => { const b = window.__battleroom; b.startBattle(battle, { map }); b.skipIntro(); b.setManual(true); for (const id of ['hud', 'lockhint', 'mute', 'cross']) { const h = document.getElementById(id); if (h) h.style.visibility = 'hidden'; }
    const w = b.world; w.twin = true; w.arms = 'twin'; w.swing = true;
    for (const m of w.soldiers) { m.blade = m.blade2 = true; m.stowed = false; m.hand = 'blade'; m.shieldT = -99; if (m.ai) { m.ai.think = 1e9; m.ai.lineFor = 99; const c = m.ai.cmd; c.move = [0, 0]; c.push = null; c.fire = false; c.line = 0; c.grab = false; } }
    window.__put = (m, p, face) => { const V = b.THREE.Vector3, d = new V(...face).normalize(); m.pos.set(...p); m.vel.set(0, 0, 0); m.contact = null; m.crawl = null; m.swing = null; m.grab = false;
      const q = new b.THREE.Quaternion().setFromUnitVectors(new V(0, 0, -1), d); if (d.z > 0.9999) q.set(0, 1, 0, 0); m.q.copy(q); if (m.ai) { m.ai.cmd.q = q.toArray(); m.ai.cmd.aim = d.toArray(); } m.rq = null; m.rpos = null; return m; };
  }, [battle, map]);
  // a pilot swinging on a rope from a trunk at 32 m/s, the tank half spent
  const onRope = () => B(() => { const b = window.__battleroom, w = b.world, V = b.THREE.Vector3, e = w.soldiers.find(m => m.army.side === 1), p = b.player;
    window.__put(p, [60, -43.9, 60], [0, 0, -1]);
    const T = w.stars.filter(s => s.part === 'trunk').sort((a, c) => Math.hypot(a.c.x, a.c.z) - Math.hypot(c.c.x, c.c.z))[0], at = new V(T.c.x + T.h.x, -45 + 34, T.c.z);
    window.__put(e, [at.x + 16, at.y - 16, at.z + 6], [0, 0, -1]); e.vel.set(-7, 4, -37); e.gas = 3;
    e.line = { side: 1, at: at.clone(), body: null, r: at.distanceTo(e.pos), u: 0, t: 0, v0: e.vel.length() }; e.lines--; e.wasLine = 1; e.ai.cmd.line = 1;
    for (let i = 0; i < 8; i++) b.step(1); window.__e = e; return { v: e.vel.length().toFixed(1), gas: e.gas.toFixed(2), line: !!e.line, pulling: e.pulling }; });
  const follow = (back, up, side) => B(([back, up, side]) => { const b = window.__battleroom, e = window.__e, V = b.THREE.Vector3, f = e.vel.clone().normalize(), s = new V().crossVectors(f, new V(0, 1, 0)).normalize(), at = e.pos.clone().addScaledVector(e.vel, 1 / 30);
    b.freecam(at.clone().addScaledVector(f, -back).addScaledVector(s, side).add(new V(0, up, 0)).toArray(), at.clone().addScaledVector(f, back > 0 ? 1.5 : 0).toArray()); }, [back, up, side]);

  if (want(1) || want(2)) {
    await start('duel', 'forest'); console.log('rope', JSON.stringify(await onRope()));
    if (want(1)) { await follow(4.5, 1.2, 0.9); await shot('1-rope-from-behind'); }
    if (want(2)) { await follow(0.01, 0.6, 7); await shot('2-rope-from-the-side'); }
  }
  if (want(3)) { // standing, three quarters from the front, close
    await start('duel', 'forest');
    await B(() => { const b = window.__battleroom, w = b.world, e = w.soldiers.find(m => m.army.side === 1), y = -43.9; window.__put(b.player, [60, y, 60], [0, 0, -1]); window.__put(e, [2, y, -6], [0.35, 0, 1]); e.gas = 4.5; b.step(2);
      b.freecam([3.3, y + 0.45, -3.7], [2, y + 0.05, -6]); });
    await shot('3-front-close', 1400);
    await B(() => { const b = window.__battleroom, y = -43.9; b.freecam([0.4, y + 0.6, -8.6], [2, y + 0.05, -6]); }); await shot('3b-back-close', 1200);
  }
  if (want(4)) { // first person, standing, looking a little down into the forest
    await start('duel', 'forest');
    await B(() => { const b = window.__battleroom, w = b.world, e = w.soldiers.find(m => m.army.side === 1), y = -43.9; b.freecam(null); window.__put(b.player, [2, y, 2], [0, 0, -1]); b.P.bodyQ.identity(); b.P.pitch = -0.12; window.__put(e, [2, y, -14], [0, 0, 1]); b.step(2); });
    await shot('4-first-person', 1600);
  }
  if (want(5)) { // the two sides, side by side in the air, from 80 m
    await start('tdm', 'forest'); // (your own body is not drawn: a bot of each side)
    await B(() => { const b = window.__battleroom, w = b.world, me = b.player, p = w.soldiers.find(m => m.army.side === 0 && m !== me), e = w.soldiers.find(m => m.army.side === 1), y = -45 + 14;
      w.soldiers.forEach((m, i) => { if (m !== p && m !== e) { m.pos.set(300 + 6 * i, 300, 300); m.dormant = true; } });
      window.__put(p, [0, y, 0], [1, 0, 0.3]); window.__put(e, [2.5, y, 0], [-1, 0, 0.3]); p.vel.set(14, 0, 0); e.vel.set(-14, 0, 0);
      b.freecam([1.2, y + 2, 80], [1.2, y, 0]); });
    await shot('5-two-sides-at-80m', 1400);
    await B(() => { const b = window.__battleroom, y = -45 + 14; b.freecam([1.2, y + 1, 20], [1.2, y, 0]); }); await shot('5b-two-sides-at-20m', 1000);
  }
  if (want(8)) { // the two sides at range: 20, 80 and 120 m against the sky between the trunks, and 80 m from above against the ground
    await start('tdm', 'forest');
    await B(() => { const b = window.__battleroom, w = b.world, me = b.player, p = w.soldiers.find(m => m.army.side === 0 && m !== me), e = w.soldiers.find(m => m.army.side === 1), y = -45 + 14;
      w.soldiers.forEach((m, i) => { if (m !== p && m !== e) { m.pos.set(300 + 6 * i, 300, 300); m.dormant = true; } });
      window.__put(p, [0, y, 0], [1, 0, 0.3]); window.__put(e, [3, y, 0], [-1, 0, 0.3]); p.vel.set(14, 0, 0); e.vel.set(-14, 0, 0); });
    for (const d of [20, 80, 120]) { await B(d => { const b = window.__battleroom, y = -45 + 14; b.freecam([1.5, y + 1.5, d], [1.5, y, 0]); }, d); await shot(`8-range-${d}m`, 1200); }
    await B(() => { const b = window.__battleroom, y = -45 + 14; b.freecam([1.5, y + 45, 68], [1.5, y, 0]); }); await shot('8-range-80m-above', 1200);
  }
  if (want(6)) { // a pilot in a giant's hand
    await start('hunt', 'forest');
    const act = await B(() => { const b = window.__battleroom, w = b.world, g = w.giants[0], f = g.face, me = b.player, p = w.soldiers.find(m => m !== me); for (const h of w.giants) h.still = h !== g; // a bot in the hand: your own body is not drawn
      w.soldiers.forEach((s, i) => { if (s !== p) { s.pos.set(300 + 6 * i, 300, 300); s.dormant = true; } });
      const at = [g.pos.x + f[0] * 6, g.pos.y + 10, g.pos.z + f[1] * 6];
      for (let i = 0; i < 600; i++) { if (!p.inHand) { p.pos.set(...at); p.vel.set(0, 0, 0); p.contact = null; } b.step(1); if (g.act && g.act.kind === 'hold' && (w.time - g.act.t0) > 0.4) break; }
      const h = g.arms[g.act && g.act.arm || 0].hand; b.freecam([h.x - f[1] * 4.5 + f[0] * 2.5, h.y + 1.2, h.z + f[0] * 4.5 + f[1] * 2.5], [h.x, h.y + 0.3, h.z]); return g.act && g.act.kind; });
    console.log('giant', act); await shot('6-in-a-giants-hand', 1500);
  }
  if (want(7)) { // the cost: a forest duel with both bots fighting, framed on the bot, at Low and at High
    const cost = {};
    for (const [lv, name] of [[0, 'low'], [2, 'high']]) {
      await B(lv => { const b = window.__battleroom; b.applyQuality(lv, 'cost'); b.startBattle('duel', { map: 'forest' }); b.skipIntro(); b.setManual(true); }, lv);
      await B(() => { const b = window.__battleroom; for (let i = 0; i < 600; i++) b.step(1); }); // into the fight
      cost[name] = await B(async () => { const b = window.__battleroom, w = b.world, e = w.soldiers.find(m => m.army.side === 1), V = b.THREE.Vector3; const a0 = { ...b.anim }; window.__frames.length = 0; const raf = window.requestAnimationFrame;
        for (let i = 0; i < 90; i++) { b.step(2); const p = b.player.pos, d = e.pos.clone().sub(p); d.y = 0; d.normalize(); b.freecam(p.clone().addScaledVector(d, -6).add(new V(0, 2.5, 0)).toArray(), e.pos.toArray()); await new Promise(ok => raf(ok)); }
        const F = window.__frames.slice(10), med = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
        return { frames: F.length, jsMedian: +med(F.map(f => f.ms)).toFixed(2), jsMean: +(F.reduce((s, f) => s + f.ms, 0) / F.length).toFixed(2), bodiesMs: +((b.anim.ms - a0.ms) / Math.max(1, b.anim.n - a0.n)).toFixed(3), triMedian: med(F.map(f => f.tri)), callsMedian: med(F.map(f => f.calls)), callsMax: Math.max(...F.map(f => f.calls)) }; });
      // and the bodies alone: the two pilots from 4 m, nothing else changing
      cost[name].still = await B(async () => { const b = window.__battleroom, w = b.world, y = -43.9, raf = window.requestAnimationFrame; for (const m of w.soldiers) { m.ai.think = 1e9; } window.__put = window.__put || null;
        w.soldiers[0].pos.set(0, y, 0); w.soldiers[1].pos.set(1.5, y, 0); for (const m of w.soldiers) { m.vel.set(0, 0, 0); m.rpos = null; }
        b.freecam([0.75, y + 0.5, 4], [0.75, y, 0]);
        const look = async () => { window.__frames.length = 0; for (let i = 0; i < 24; i++) await new Promise(ok => raf(ok)); const F = window.__frames.slice(6), s = [...F].sort((x, z) => x.tri - z.tri); return s[Math.floor(s.length / 2)]; };
        const shown = await look(); let per = 0, meshes = 0; // a body's triangles: every instanced mesh drawn once a soldier
        b.camera.parent.traverse(o => { if (o.isInstancedMesh && o.visible && o.count === w.soldiers.length && o.instanceMatrix.count >= 16) { const g = o.geometry; per += (g.index ? g.index.count : g.attributes.position.count) / 3; meshes++; } });
        return { tri: shown.tri, calls: shown.calls, triPerPilot: per, meshesPerPilot: meshes }; });
      console.log(name, JSON.stringify(cost[name]));
    }
    fs.writeFileSync(path.join(OUT, 'cost.json'), JSON.stringify(cost, null, 1));
  }
  console.log(errors.length ? 'PAGE ERRORS ' + errors.slice(0, 5).join(' | ') : 'no page errors');
  await browser.close();
})();
