// Pictures of the soldiers in the real game, the same poses from the same places every time, to lay a body beside the one before it:
//   node tools/body-shots.cjs <url of your own server> <out folder> [--suits cadet,trooper] [--poses stand,cut] [--comic 0|1] [--size 420x520]
// One sheet a suit (<out>/<suit>.jpg): a row a pose, and across it the front, half round, the side, the back, and a close look at the joint the pose is hardest on. The url is never the live game's (:8790).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), { launch, flownPlayers } = require('./e2e-lib.cjs');
const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, [url, out] = argv;
if (!url || !out || /:(8790|5174)\b/.test(url)) { console.error('usage: node tools/body-shots.cjs <url of your own server> <out folder> [--suits a,b] [--poses a,b] [--comic 0|1]'); process.exit(2); }
const suits = arg('--suits', 'cadet,trooper,scout,unit,kit').split(','), [W, H] = arg('--size', '420x520').split('x').map(Number), comic = arg('--comic', null);
// hand: what he holds; vel: how he flies; cmd: held on his command; steps: ticks before the picture; until: or the moment it is taken at; near: what the close look is at, in his own frame, and from where
const POSES = {
  stand: { hand: 'gun', near: [[0, 0.3, 0], [0.7, 0.3, 1.1]] },
  fly: { hand: 'gun', vel: [2, 1.5, 11], near: [[0, -0.3, 0], [0.9, -0.1, 0.9]] },
  sword: { hand: 'blade', near: [[-0.25, 0.35, 0.4], [-0.9, 0.6, 1.2]] },
  two: { hand: 'blade', cmd: { both: true }, steps: 12, near: [[0, 0.4, 0.4], [0.5, 0.7, 1.4]] },
  cut: { hand: 'blade', cut: 0.5, near: [[-0.3, 0.45, 0.35], [-1.0, 0.7, 1.1]] },
  reach: { hand: 'blade', cut: 0.95, near: [[-0.2, 0.45, 0.35], [-0.5, 1.2, 1.0]] },
  guard: { hand: 'blade', cmd: { guard: true }, steps: 20, near: [[0, 0.45, 0.35], [-0.7, 0.6, 1.3]] },
  tuck: { hand: 'gun', cmd: { tuck: true }, steps: 30, near: [[0, -0.1, 0.2], [1.0, 0.1, 0.9]] },
};
const poses = arg('--poses', Object.keys(POSES).join(',')).split(',');
(async () => {
  fs.mkdirSync(out, { recursive: true }); const b = await launch(); flownPlayers(b);
  for (const suit of suits) {
    const c = await b.newContext({ viewport: { width: 1536, height: 769 }, deviceScaleFactor: 1.25 }); await c.addInitScript(s => localStorage.setItem('hold-that.settings', JSON.stringify(s)), { sfx: 0, music: 0, musicOn: 0, suit, ...(comic == null ? {} : { comic: +comic }) });
    const p = await c.newPage(); p.on('pageerror', e => console.log(suit, 'PAGE', e.message)); await p.goto(url); await p.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250, timeout: 120000 });
    await p.addStyleTag({ content: 'body > :not(#c) { visibility: hidden !important; } #lockhint { display: none !important; }' });
    await p.evaluate(() => { const h = __holdthat; h.GFX.auto = false; h.applyQuality(h.QUALITY.length - 1, 'film'); h.startBattle('tdm', { side: 0, map: 'steel' }); h.skipIntro(); h.setManual(true); h.step(30); }); const cells = [];
    for (const name of poses) { const P = POSES[name];
      const got = await p.evaluate(P => { const h = __holdthat, V = h.THREE.Vector3, w = h.world, m = w.soldiers.find(s => s.id === 1), o = new V(0, 14, 0); let n = 0;
        for (const s of w.soldiers) if (s !== m) { s.pos.set(300 + 6 * n++, 300, 300); s.vel.set(0, 0, 0); s.dormant = true; if (s.ai) s.ai.think = 1e9; }
        const c = m.ai.cmd; m.ai.think = 1e9; m.pos.copy(o); m.vel.set(0, 0, 0); m.spin.set(0, 0, 0); m.grab = false; m.contact = null; m.crawl = null; m.arc = null; m.hand = P.hand; m.blade = true; m.stowed = false;
        Object.assign(c, { q: [0, 1, 0, 0], aim: [0, 0, 1], move: [0, 0], push: null, fire: false, guard: false, slash: false, throw: false, line: 0, grab: false, autoCatch: false, tuck: false, both: false }, P.cmd); m.q.set(0, 0, 0, 1); if (m.rq) m.rq.copy(m.q); m.up.set(0, 1, 0);
        const hold = () => { m.ai.think = 1e9; m.pos.copy(o); Object.assign(c, P.cmd); }; for (let i = 0; i < (P.steps || 4); i++) { hold(); h.step(1); }
        if (P.cut) { c.slash = true; let k = 0; do { hold(); h.step(1); c.slash = k < 2; k++; } while (k < 90 && !(m.arc && m.arc.out && (h.world.tick - m.arc.t0) / (m.arc.ticks || 10) >= P.cut)); }
        m.pos.copy(o); m.vel.set(...(P.vel || [0, 0, 0])); window.__me = m; return { hand: m.hand, arc: !!m.arc, two: m.twoT, guard: !!m.guard, tuck: !!m.tucked, q: m.q.toArray().map(v => +v.toFixed(2)) }; }, P);
      console.log(suit, name, JSON.stringify(got));
      for (const [i, at] of [[0, 0, 3.6], [2.3, 0.6, 2.7], [3.6, 0, 0], [-1.2, 0.5, -3.3], null].entries()) { // the last: the close look
        await p.evaluate(([at, near]) => { const m = window.__me, q = m.q, o = m.pos, V = o.constructor, L = a => new V(...a).applyQuaternion(q).add(o); const pos = at ? L(at) : L(near[0]).add(new V(...near[1]).applyQuaternion(q)), t = at ? L([0, 0, 0.1]) : L(near[0]); __holdthat.freecam(pos.toArray(), t.toArray(), [0, 1, 0]); }, [at, P.near]);
        await p.waitForTimeout(i ? 160 : 1200); const f = path.join(out, `.${suit}-${name}-${i}.png`), k = 0.95; await p.screenshot({ path: f, clip: { x: 768 - W * k / 2, y: 384 - H * k / 2, width: W * k, height: H * k } }); cells.push(f); } }
    execFileSync('montage', [...cells, '-tile', '5x', '-geometry', '+3+3', '-background', '#333', '-quality', '90', path.join(out, suit + '.jpg')]); for (const f of cells) fs.unlinkSync(f); console.log(path.join(out, suit + '.jpg')); await c.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
