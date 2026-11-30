// Is the sandbox (sandbox.html) showing what it says? Starts its own dev server on a free port, opens every situation
// and every screen, reads the game's world to see the staged thing is really there, and keeps one small picture each.
//   node tools/sandbox-check.cjs [--out clips/sandbox-check] [--only guard-shot,title] [--minutes 15]
// Not part of the smoke check: it is for whoever changes the sandbox or a situation.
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
    const page = await (await browser.newContext({ viewport: { width: 1500, height: 900 }, serviceWorkers: 'block' })).newPage(); page.setDefaultTimeout(120000);
    page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_CONNECTION|WebSocket/.test(m.text())) errors.push(m.text()); });
    const base = `http://127.0.0.1:${port}/sandbox.html`;
    await page.goto(base + '#screen=none-yet&quality=low&paused=1'); await page.waitForFunction(() => window.__sandbox, null, { timeout: 60000 });
    const lists = await page.evaluate(() => ({ situations: __sandbox.SITUATIONS.map(s => ({ id: s.id, map: s.map || null, duel: s.id.startsWith('duel-swing'), forest: s.map === 'forest' && !s.watchOnly, /* (a battle of bots only has no pilot to fly: its own tell says it is watched) */ n: Math.round(s.seconds * 30), variants: s.variants ? __sandbox.VARIANTS[s.variants].options.map(o => o.id) : [null] })), screens: __sandbox.SCREENS.map(s => s.id) }));
    // open one view by its link, as a person would, and wait until the sandbox says it is up
    const open = async hash => { const e0 = errors.length; await page.evaluate(h => { __sandbox.ready = false; location.hash = h; }, hash + '&quality=low&paused=1'); await page.waitForFunction(() => __sandbox.ready || __sandbox.error, null, { polling: 200, timeout: 120000 }); return { error: await page.evaluate(() => __sandbox.error), errors: errors.slice(e0) }; };
    const shot = async name => { await page.evaluate(() => new Promise(r => { const w = document.getElementById('game').contentWindow; let n = 3; const f = () => (--n <= 0 ? r() : w.requestAnimationFrame(f)); w.requestAnimationFrame(f); })); await page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 45 }); };
    const sizeOf = { 'guard-shot-eyes': 'phone-wide', title: 'phone', 'hud-tdm': 'phone-wide', pause: 'phone' };
    for (const s of lists.situations) for (const v of s.variants) {
      if (only && !only.includes(s.id)) continue;
      const name = s.id + (v && v !== s.variants[0] ? '-' + v : ''), size = sizeOf[s.id];
      const o = await open(`situation=${s.id}${v ? '&variant=' + v : ''}${size ? '&size=' + size : ''}${s.duel && v === 'swing' ? '&level=2' : ''}`);
      // the swing, latched tick by tick in the page: one press from the pilot, and whether a blade was on its arc and when it was done
      // and the room the duel is held in, and how far apart the two are as it opens: a duel in the dojo is in the dojo, and its two suits are in sight of each other
      const sw = s.duel ? await page.evaluate(() => { const b = __sandbox.game, w = b.world, foe = w.soldiers.find(m => m.army.side !== b.player.army.side), map = w.map, apart = +b.player.pos.distanceTo(foe.pos).toFixed(1); b.setManual(true); b.bladeSlash(); let on = -1, off = -1; for (let k = 1; k <= 40; k++) { b.step(1); const a = !!b.player.arc; if (a && on < 0) on = k; if (!a && on >= 0 && off < 0) off = k; } return { on, off, map, apart, label: (d => d.querySelector('#hitlabel.show') ? d.querySelector('#hitlabel').textContent : '')(document.getElementById('game').contentDocument) }; }) : null;
      // the styles, changed by the link on the duel that is running: a strong swing lasts longer than a fast one, and a second press late in a medium swing starts a second swing the tick the first ends.
      // Each is latched tick by tick in the page: `len` the ticks a blade was on its arc, `gap` the ticks with no blade between the two swings of a chain, `n` the second swing's place in it.
      // The bot is put out of the fight while they are measured (it would cut a swing short, or freeze the pilot), and back where it was after
      // The bot's level: the duel was opened with level=2 in its link, so the bot's brain holds 2 as it starts; then, with the bot parked, the link changes it to 0 on the running duel
      let sty = null, lvl = null; if (sw && v === 'swing') { sty = {}; lvl = { start: await page.evaluate(() => { const b = __sandbox.game; return b.world.soldiers.find(m => m.army.side !== b.player.army.side).ai.level; }) };
        await page.evaluate(() => { const b = __sandbox.game, e = b.world.soldiers.find(m => m.army.side !== b.player.army.side); window.__foe = { e, pos: e.pos.clone(), vel: e.vel.clone(), think: e.ai.think }; e.pos.set(300, 300, 300); e.vel.set(0, 0, 0); e.dormant = true; e.ai.think = 1e9; });
        const style = async name => { await page.evaluate(h => { location.hash = h; }, await page.evaluate(n => __sandbox.link({ style: n }), name)); await page.waitForFunction(n => __sandbox.game.player.style === n && __sandbox.view.style === n, name, { polling: 100, timeout: 20000 }); };
        for (const name of ['fast', 'strong', 'medium']) { await style(name);
          sty[name] = await page.evaluate(chain => { const b = __sandbox.game, p = b.player; b.setManual(true); b.step(45); b.bladeSlash(); let on = -1, off = -1, t0 = -1, second = -1, gap = 0, n = -1, st = '';
            for (let k = 1; k <= 90 && off < 0; k++) { b.step(1); const a = p.arc; if (a && on < 0) { on = k; t0 = a.t0; st = a.st; } if (a && on >= 0 && a.t0 !== t0 && second < 0) { second = k; n = a.n; } if (!a && on >= 0) { if (chain && second < 0 && k - on < 30) gap++; else off = k; } if (chain && a && second < 0 && k - on === 12) b.bladeSlash(); }
            return { st, len: second > 0 ? second - on : off - on, second: second > 0, gap, n, told: __sandbox.advance(0) }; }, name === 'medium'); }
        await page.evaluate(h => { location.hash = h; }, await page.evaluate(() => __sandbox.link({ level: 0 }))); await page.waitForFunction(() => window.__foe.e.ai.level === 0, null, { polling: 100, timeout: 20000 }).catch(() => { });
        lvl.live = await page.evaluate(() => window.__foe.e.ai.level); lvl.told = ((await page.evaluate(() => __sandbox.advance(0))).text.match(/level: [a-z ]+/) || [])[0]; lvl.link = await page.evaluate(() => __sandbox.link());
        await style('medium'); await page.evaluate(() => { const f = window.__foe, e = f.e; e.pos.copy(f.pos); e.vel.copy(f.vel); e.dormant = false; e.ai.think = f.think; }); }
      // the forest: its trunks are there and gravity is on; let go under a bough the pilot falls; a rope fired by the real key into the bough pulls him up while it is held; let go, he falls again.
      // Each is read in the page as it is stepped. The mouse is moved before the click, or taking the pointer would turn the look
      let fo = null; if (s.forest) { await page.mouse.move(750, 450); await wait(100); await page.mouse.click(750, 450); await wait(400);
        const frames = () => page.evaluate(() => new Promise(r => { const f = document.getElementById('game').contentWindow; let n = 3; const g = () => (--n <= 0 ? r() : f.requestAnimationFrame(g)); f.requestAnimationFrame(g); }));
        // (staged twice with frames between: in a headless browser the first event after the pointer is taken turns the look once, whatever it was set to)
        const stage = () => page.evaluate(() => { const b = __sandbox.game, w = b.world, p = b.player; if (b.state.paused) b.togglePause(); b.setManual(true);
          for (const o of w.soldiers) if (o !== p) o.dormant = true; // since bots fly in the forest (#176) a duel's bot comes at you and staggers the rope test: this check is about your rope, so it sleeps
          const bough = w.stars.filter(st => st.part === 'bough').sort((a, c) => Math.hypot(a.c.x, a.c.z) - Math.hypot(c.c.x, c.c.z))[0];
          const trunk = w.stars.filter(st => st.part === 'trunk').sort((a, c) => Math.hypot(a.c.x - bough.c.x, a.c.z - bough.c.z) - Math.hypot(c.c.x - bough.c.x, c.c.z - bough.c.z))[0], away = Math.sign(bough.c.z - trunk.c.z); // under the half of the bough away from its trunk: the small swing the rope gives must not reach the trunk
          p.pos.set(bough.c.x, bough.min.y - 14, bough.c.z + away * 2.5); p.vel.set(0, 0, 0); p.grab = false; p.contact = null; b.P.setDown = null; b.P.bodyQ.identity(); b.P.pitch = 1.5;
          if (p.line || p.line2) return null; const y0 = p.pos.y; b.step(30); return { trunks: w.stars.filter(st => st.part === 'trunk').length, boughs: w.stars.filter(st => st.part === 'bough').length, gravity: w.gravity, fell: +(y0 - p.pos.y).toFixed(2), under: +(bough.min.y - p.pos.y).toFixed(1) }; });
        await stage(); await frames(); await frames(); fo = await stage(); if (!fo) throw new Error('the forest check could not stage the pilot under a bough');
        await frames(); await page.keyboard.down('KeyE'); await frames();
        Object.assign(fo, await page.evaluate(() => { const b = __sandbox.game, p = b.player; b.step(2); const roped = !!(p.line || p.line2), y1 = p.pos.y; let kept = roped; for (let k = 0; k < 18; k++) { b.step(1); kept = kept && !!(p.line || p.line2); } return { roped, held: kept, rose: +(p.pos.y - y1).toFixed(2) }; })); await frames(); fo.readout = await page.evaluate(() => __sandbox.fly);
        await page.keyboard.up('KeyE'); await frames();
        Object.assign(fo, await page.evaluate(() => { const b = __sandbox.game, p = b.player; b.step(2); const letGo = !(p.line || p.line2); let top = p.pos.y; for (let k = 0; k < 150; k++) { b.step(1); top = Math.max(top, p.pos.y); } return { letGo, fellAgain: +(top - p.pos.y).toFixed(2), told: __sandbox.advance(0).text }; })); }
      // the wilds: the map is there with its town, and a rope fired by the real key from the town square catches a roof. The pilot stands in the square looking at the
      // middle of the near edge of the nearest flat roof in a rope's reach (a flat roof stands half a metre out past its house's walls, so nothing is in front of it)
      let wi = null; if (s.id === 'wilds') { await page.mouse.move(750, 450); await wait(100); await page.mouse.click(750, 450); await wait(400);
        const frames = () => page.evaluate(() => new Promise(r => { const f = document.getElementById('game').contentWindow; let n = 3; const g = () => (--n <= 0 ? r() : f.requestAnimationFrame(g)); f.requestAnimationFrame(g); }));
        const stage = () => page.evaluate(() => { const b = __sandbox.game, w = b.world, p = b.player, t = w.town, V = b.THREE.Vector3; if (b.state.paused) b.togglePause(); b.setManual(true); b.freecam(null);
          for (const o of w.soldiers) if (o !== p) o.dormant = true;
          if (!t) return { town: false };
          const sx = (t.square[0] + t.square[2]) / 2, sz = (t.square[1] + t.square[3]) / 2; p.pos.set(sx, t.ground + 0.52, sz); p.vel.set(0, 0, 0); p.line = p.line2 = null; b.step(2);
          const eye = p.pos.clone().add(new V(0, 0.6, 0)), edge = st => { const dx = sx - st.c.x, dz = sz - st.c.z, ax = Math.abs(dx) / st.h.x > Math.abs(dz) / st.h.z; return ax ? new V(st.c.x + Math.sign(dx) * (st.h.x + 0.02), st.c.y, st.c.z) : new V(st.c.x, st.c.y, st.c.z + Math.sign(dz) * (st.h.z + 0.02)); };
          const roof = w.stars.filter(st => st.part === 'roof' && Math.abs(st.h.y - 0.5) < 0.01).map(st => ({ st, at: edge(st) })).filter(o => o.at.distanceTo(eye) < 40).sort((a, c) => a.at.distanceTo(eye) - c.at.distanceTo(eye))[0];
          if (!roof) return { town: true, roof: false }; const d = roof.at.clone().sub(eye), flat = Math.hypot(d.x, d.z);
          b.P.bodyQ.setFromAxisAngle(new V(0, 1, 0), Math.atan2(-d.x, -d.z)); b.P.pitch = Math.atan2(d.y, flat); b.P.setDown = null; window.__roof = roof.st;
          return { town: true, houses: t.houses, roofs: w.stars.filter(st => st.part === 'roof').length, map: w.map, gravity: w.gravity, roof: true, far: +roof.at.distanceTo(eye).toFixed(1) }; });
        await stage(); await frames(); await frames(); wi = await stage(); if (!wi.roof) throw new Error('the wilds check found no flat roof within a rope of the square: ' + JSON.stringify(wi));
        await frames(); await page.keyboard.down('KeyE'); await frames();
        Object.assign(wi, await page.evaluate(() => { const b = __sandbox.game, p = b.player, R = window.__roof; b.step(2); const l = p.line || p.line2; if (!l) return { roped: false };
          const inR = l.at.x > R.min.x - 0.1 && l.at.x < R.max.x + 0.1 && l.at.y > R.min.y - 0.1 && l.at.y < R.max.y + 0.1 && l.at.z > R.min.z - 0.1 && l.at.z < R.max.z + 0.1; return { roped: true, onRoof: inR, at: l.at.toArray().map(v => +v.toFixed(1)) }; }));
        await page.keyboard.up('KeyE'); await frames(); }
      // the course: the room is there with its ten rings and nine pads, and a rope fired by the real key from the start pad at the underside of the beam ahead catches the beam
      let co = null; if (s.id === 'course') { await page.mouse.move(750, 450); await wait(100); await page.mouse.click(750, 450); await wait(400);
        const frames = () => page.evaluate(() => new Promise(r => { const f = document.getElementById('game').contentWindow; let n = 3; const g = () => (--n <= 0 ? r() : f.requestAnimationFrame(g)); f.requestAnimationFrame(g); }));
        const stage = () => page.evaluate(() => { const b = __sandbox.game, w = b.world, p = b.player, C = w.course, V = b.THREE.Vector3; if (b.state.paused) b.togglePause(); b.setManual(true); b.freecam(null);
          if (!C) return { course: false }; const pad = C.pads[0]; p.pos.set(pad.c.x, pad.max.y + 1.07, pad.c.z); p.vel.set(0, 0, 0); p.line = p.line2 = null; b.step(2);
          const beam = w.stars.filter(st => st.part === 'bridge').sort((a, c) => a.c.distanceTo(p.pos) - c.c.distanceTo(p.pos))[0]; window.__beam = beam;
          const d = new V(beam.c.x, beam.min.y, beam.c.z + 0.5).sub(p.pos.clone().add(new V(0, 0.62, 0))), flat = Math.hypot(d.x, d.z);
          b.P.bodyQ.setFromAxisAngle(new V(0, 1, 0), Math.atan2(-d.x, -d.z)); b.P.pitch = Math.atan2(d.y, flat); b.P.setDown = null;
          return { course: true, map: w.map, gravity: w.gravity, rings: C.rings.length, pads: C.pads.length, onPad: !!(p.contact && p.contact.star === pad), far: +d.length().toFixed(1) }; });
        await stage(); await frames(); await frames(); co = await stage();
        await frames(); await page.keyboard.down('KeyE'); await frames();
        Object.assign(co, await page.evaluate(() => { const b = __sandbox.game, p = b.player, B = window.__beam; b.step(2); const l = p.line || p.line2; if (!l) return { roped: false };
          const on = l.at.x > B.min.x - 0.1 && l.at.x < B.max.x + 0.1 && l.at.y > B.min.y - 0.1 && l.at.y < B.max.y + 0.1 && l.at.z > B.min.z - 0.1 && l.at.z < B.max.z + 0.1; return { roped: true, onBeam: on, clock: b.world.course.t0 >= 0 }; }));
        await page.keyboard.up('KeyE'); await frames(); }
      // the picture two thirds of the way through, the verdict at the end
      const mid = await page.evaluate(n => __sandbox.advance(n), Math.round(s.n * 0.66)); await shot('situation-' + name);
      const end = await page.evaluate(n => __sandbox.advance(n), s.n + 45);
      let ok = !o.error && !o.errors.length && end && end.ok;
      if (s.id === 'clash') ok = ok && (v === 'window' || (end.clashed && !end.hurt));
      if (s.id === 'clash-late') ok = ok && (v === 'windup' ? end.clashed && !end.hurt : v === 'window' ? true : !end.clashed && end.hurt);
      // the whip was earned by letting go of the rope, it was spent on a suit with its guard up and facing it, and the cut landed (today's rule, #108)
      // today's cut starts no arc; a real swing starts one on the press and it is over within 30 ticks
      if (sw) ok = ok && (v === 'today' ? sw.on < 0 : sw.on >= 1 && sw.off > sw.on && sw.off <= 30) && (s.map ? sw.map === s.map : sw.map !== 'dojo') && sw.apart < 20;
      if (sty) ok = ok && sty.fast.st === 'fast' && sty.strong.st === 'strong' && sty.strong.len > sty.fast.len && sty.medium.second && sty.medium.gap === 0 && sty.medium.n === 1 && sty.medium.told.counts.chains >= 1;
      if (lvl) ok = ok && lvl.start === 2 && lvl.live === 0 && lvl.told === 'level: easier' && /level=0/.test(lvl.link);
      if (s.id === 'whip-guard') ok = ok && end.armed && end.guarded && end.landed;
      if (fo) ok = ok && fo.trunks === 36 && fo.boughs === 6 && fo.gravity > 0 && fo.fell > 0.8 && fo.roped && fo.held && fo.rose > 2 && fo.readout && fo.readout.rope > 5 && fo.letGo && fo.fellAgain > 1;
      if (s.id === 'wilds') ok = ok && wi && wi.map === 'wilds' && wi.town && wi.houses > 0 && wi.gravity > 0 && wi.roped && wi.onRoof;
      if (s.id === 'course') ok = ok && co && co.map === 'course' && co.gravity > 0 && co.rings === 10 && co.pads === 9 && co.onPad && co.roped && co.onBeam && co.clock;
      if (s.id === 'wilds-battle') ok = ok && end.houses > 0 && end.arms === 'twin' && /of the other side's 4/.test(end.text);
      check(`situation ${name}: ${end ? end.text : o.error}`, !!ok, o.error || o.errors[0] || fo || wi || co || (sty ? { ...sw, fast: sty.fast.len, strong: sty.strong.len, chain: { second: sty.medium.second, gap: sty.medium.gap, n: sty.medium.n }, counts: sty.medium.told.counts, level: lvl } : sw) || (mid && mid.text));
    }
    for (const id of lists.screens) {
      if (only && !only.includes(id)) continue;
      const size = sizeOf[id], o = await open(`screen=${id}${size ? '&size=' + size : ''}`), shows = !o.error && await page.evaluate(() => __sandbox.shows());
      await shot('screen-' + id + (size ? '-' + size : ''));
      check(`screen ${id} is up${size ? ' at ' + size : ''}`, !o.error && !o.errors.length && shows, o.error || o.errors[0]);
    }
    check('no page errors', errors.length === 0, errors.slice(0, 5));
  } catch (e) { console.error(e); failed++; }
  clearTimeout(deadline); console.log(`\n${total - failed}/${total} passed; pictures in ${OUT}`);
  await stop(failed ? 1 : 0);
})();
