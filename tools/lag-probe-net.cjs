// Online cuts under lag, measured: two browsers in one blades-only duel in the dojo, through tools/lag-relay.mjs, at each one-way lag in turn.
//   node tools/lag-probe-net.cjs [--lags 0,50,100,150] [--trials 10] [--jitter 0] [--stall 0] [--port 8812] [--relay 8813] [--speed 4] [--victim 2] [--miss 1.2] [--fire-at 2] [--dash 0] [--json out.json]
// It starts the game server on dist/ in this process (npm run build first) on --port, and the relay on --relay in front of it; both pages play through the relay. Ports 8790 and 5174 are refused.
// A trial: on the server the attacker (Alpha) is set flying at --speed m/s along a line and the victim (Bravo) the other way at --victim m/s, --miss metres to the side, to pass each other two seconds on.
// Page A, every frame it draws, turns Alpha's look onto where it draws Bravo, and clicks (playerFire, the left click) once when it draws him closer than --fire-at metres and still coming.
// --dash 3: half a second before the pass the victim goes 3 m/s faster along his line on the server, as a push would; a steady flight is what the page's dead reckoning gets right.
// The server judges the cut. Read per lag: how many cuts landed (any part of Bravo frozen), the server's verdict (cut, glance, miss), and how far page A's Bravo is from the server's Bravo, at the click
// and over the whole pass (the same clock: page and server are on this machine). The trial's bodies are placed on the server's world in this process, as the debug hook places them in a page; the cut is the page's click
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url'), { launch, flownPlayers, seedSettings, GPU, wait } = require(path.join(__dirname, 'e2e-lib.cjs'));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const LAGS = arg('--lags', '0,50,100,150').split(',').map(Number), TRIALS = +arg('--trials', 10), JIT = +arg('--jitter', 0), STALL = +arg('--stall', 0);
const PORT = +arg('--port', 8812), RELAY = +arg('--relay', 8813), VA = +arg('--speed', 4), VB = +arg('--victim', 2), MISS = +arg('--miss', 1.2), FIRE_AT = +arg('--fire-at', 2), JSON_OUT = arg('--json', null), TURN = +arg('--dash', 0);
if ([PORT, RELAY].some(p => p === 8790 || p === 5174)) { console.error('refused: ports 8790 and 5174 are the live game'); process.exit(2); }
if (!fs.existsSync(path.join(__dirname, '..', 'dist', 'index.html'))) { console.error('no dist/: npm run build first'); process.exit(2); }
const T = 2, Y = 4; // seconds to the pass, and the height of the line: clear of the dojo's six stars
const at = (a, p) => a.length ? a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : NaN;
const f2 = x => Number.isFinite(x) ? x.toFixed(2) : '-';
const wall = () => performance.timeOrigin + performance.now();
const imp = f => import(pathToFileURL(path.join(__dirname, '..', f)).href);

(async () => {
  const [{ createGameServer }, { createRelay }, { bind }, { thaw }] = await Promise.all([imp('server/app.mjs'), imp('tools/lag-relay.mjs'), imp('src/sim/ctx.js'), imp('src/sim/modes.js')]);
  const app = createGameServer({ multiplayer: true, events: true, logDir: fs.mkdtempSync(path.join(require('os').tmpdir(), 'lagprobe-')) });
  await app.listen(PORT, '127.0.0.1');
  const relay = createRelay({ to: 'http://127.0.0.1:' + PORT, port: RELAY }); await relay.listen();
  const url = 'http://127.0.0.1:' + RELAY + '/';
  const browser = await launch(); flownPlayers(browser);
  const open = async name => { const c = await browser.newContext({ viewport: { width: 960, height: 540 }, serviceWorkers: 'block' }); await c.addInitScript(seedSettings, { quality: 0 }); const p = await c.newPage(); p.setDefaultTimeout(90000);
    p.on('pageerror', e => console.error(name, 'page error:', e.message));
    await p.goto(url); await p.waitForFunction(() => window.__holdthat && __holdthat.state.mode === 'title', null, { polling: 250 });
    await p.click('#mpBtn'); await p.waitForFunction(() => !document.getElementById('mpConnect').hidden || !document.getElementById('mpLobby').hidden, null, { polling: 100 });
    if (await p.isVisible('#mpConnect')) { await p.fill('#mpName', name); await p.click('#mpConnectBtn'); }
    await p.waitForFunction(() => !document.getElementById('mpLobby').hidden, null, { polling: 100 }); return p; };
  const pa = await open('Alpha'), pb = await open('Bravo');
  await pa.click('#mpLobby #mpBattle button[data-v="dojo"]'); await pa.click('#mpLobby #mpCreate'); await pa.waitForFunction(() => !document.getElementById('mpRoom').hidden, null, { polling: 100 });
  const code = await pa.evaluate(() => document.getElementById('mpRoomCode').textContent);
  await pb.waitForFunction(c => !!document.querySelector('#mpRooms button[data-code="' + c + '"]'), code, { polling: 100 }); await pb.locator('#mpRooms button[data-code="' + code + '"]').dispatchEvent('click');
  await pa.waitForFunction(() => document.querySelectorAll('#mpRoom #mpSides li:not(.away)').length === 2, null, { polling: 100 }); await pa.click('#mpRoom #mpStart');
  for (const p of [pa, pb]) { await p.waitForFunction(() => ['intro', 'play'].includes(__holdthat.state.mode), null, { polling: 100 }); await p.evaluate(() => __holdthat.skipIntro()); await p.waitForFunction(() => __holdthat.state.mode === 'play', null, { polling: 100 }); }
  const w = app.rooms.world(code), aId = await pa.evaluate(() => __holdthat.player.id), bId = await pb.evaluate(() => __holdthat.player.id), A = w.soldiers[aId], B = w.soldiers[bId];
  w.def = { ...w.def, timeLimit: Infinity, scoreTo: Infinity }; // the probe plays as long as it needs: no end of the match comes in the middle of it
  console.log(GPU ? 'GPU' : 'SOFTWARE', '| room', code, w.map, w.battle, '| Alpha', aId, A.hand, '| Bravo', bId, B.hand, '| soldiers', w.soldiers.length);
  // page A: each frame, the look onto the drawn Bravo, the click when he is close and coming, and what was drawn, with the time
  await pa.evaluate(([aId, bId, FIRE_AT]) => { const b = __holdthat, T3 = b.THREE, m = new T3.Matrix4(), up = new T3.Vector3(0, 1, 0);
    window.__R = { on: false, fired: null, s: [], last: Infinity };
    b.onDraw(w => { const R = window.__R; if (!R.on) return; const a = w.soldiers[aId], v = w.soldiers[bId], t = performance.timeOrigin + performance.now(), d = a.pos.distanceTo(v.pos);
      m.lookAt(a.pos, v.pos, up); b.P.bodyQ.setFromRotationMatrix(m); b.P.pitch = 0;
      R.s.push([t, a.pos.x, a.pos.y, a.pos.z, v.pos.x, v.pos.y, v.pos.z]);
      if (!R.fired && d < FIRE_AT && d < R.last && v.pos.x > a.pos.x - 0.5) { b.playerFire(); R.fired = { t, d }; }
      R.last = d; }); }, [aId, bId, FIRE_AT]);
  const place = (s, x, z, vx) => { bind(w); thaw(s); s.shieldT = -99; s.pos.set(x, Y, z); s.vel.set(vx, 0, 0); s.spin.set(0, 0, 0); s.grab = false; s.contact = null; s.crawl = null; };
  const rows = [], runs = [];
  for (const ms of LAGS) {
    relay.set({ ms, jitter: JIT, stall: STALL }); await wait(1500);
    const trials = [];
    for (let k = 0; k < TRIALS; k++) {
      // a quiet start: both far apart and still, so the page draws nothing near before the trial's bodies reach it
      place(A, -VA * T, 0, VA); place(B, VB * T, MISS, -VB); w.score = [0, 0];
      const t0 = wall(), srv = [], ev = []; let arr = null, landed = null, turned = false;
      await pa.evaluate(() => { const R = window.__R; R.s = []; R.fired = null; R.last = Infinity; R.on = true; });
      const poll = setInterval(() => { const t = wall(); srv.push([t, A.pos.x, A.pos.y, A.pos.z, B.pos.x, B.pos.y, B.pos.z]);
        if (w.events !== arr) { arr = w.events; const push = arr.push.bind(arr); arr.push = (...e) => { for (const x of e) if (['slash', 'cut', 'glance', 'clash', 'block', 'out', 'freeze'].includes(x.type) && (x.id === aId || x.id === bId || x.by === aId || x.target === bId || x.to === bId)) ev.push({ type: x.type, part: x.part, id: x.id, wall: wall() }); return push(...e); }; }
        if (TURN && !turned && t > t0 + (T - 0.5) * 1000) { turned = true; B.vel.x -= TURN; }
        if (landed == null && (B.full || B.fr.head || B.fr.torso || B.fr.arms || B.fr.legs)) landed = t; }, 4);
      await wait((T + 1.3) * 1000 + 2 * ms);
      clearInterval(poll);
      const R = await pa.evaluate(() => { const R = window.__R; R.on = false; return { fired: R.fired, s: R.s }; });
      // the server's Bravo at a page's time: the poll's samples, read at the nearest
      const srvAt = t => { let i = srv.findIndex(x => x[0] >= t); if (i < 0) i = srv.length - 1; return srv[i]; };
      const off = R.s.filter(x => x[0] > t0 + 300 + 2 * ms + 100 && x[0] < t0 + (T + 0.8) * 1000).map(x => { const s = srvAt(x[0]); return Math.hypot(x[4] - s[4], x[5] - s[5], x[6] - s[6]); });
      let fire = null; if (R.fired) { const s = srvAt(R.fired.t), d = R.s.find(x => x[0] >= R.fired.t) || R.s[R.s.length - 1]; fire = { drawn: R.fired.d, server: Math.hypot(s[1] - s[4], s[2] - s[5], s[3] - s[6]), offB: Math.hypot(d[4] - s[4], d[5] - s[5], d[6] - s[6]), offA: Math.hypot(d[1] - s[1], d[2] - s[2], d[3] - s[3]) }; }
      const sw = ev.find(e => e.type === 'slash' && e.id === aId), verdict = ev.some(e => e.type === 'cut' || e.type === 'freeze' || e.type === 'out') || landed ? 'cut' : ev.some(e => e.type === 'glance') ? 'glance' : ev.some(e => e.type === 'block' || e.type === 'clash') ? 'block' : sw ? 'miss' : R.fired ? 'no swing' : 'no click';
      if (sw && R.fired) { const s = srvAt(sw.wall); fire && (fire.atSwing = Math.hypot(s[1] - s[4], s[2] - s[5], s[3] - s[6])); fire && (fire.delay = sw.wall - R.fired.t); }
      trials.push({ fired: !!R.fired, landed: landed != null, verdict, fire, offMed: at(off, 0.5), offs: off.length, events: ev.map(e => e.type) });
      bind(w); thaw(B); thaw(A); w.score = [0, 0]; place(A, -VA * T, 0, 0); place(B, VB * T, MISS, 0); await wait(400 + 2 * ms);
    }
    const fired = trials.filter(t => t.fired), fo = fired.map(t => t.fire), allOff = trials.map(t => t.offMed).filter(Number.isFinite);
    const row = { ms, trials: TRIALS, clicks: fired.length, cuts: trials.filter(t => t.landed).length, glances: trials.filter(t => t.verdict === 'glance').length, misses: trials.filter(t => t.verdict === 'miss').length,
      offFire: at(fo.map(f => f.offB), 0.5), offPass: at(allOff, 0.5), offA: at(fo.map(f => f.offA), 0.5), drawn: at(fo.map(f => f.drawn), 0.5), server: at(fo.map(f => f.server), 0.5), atSwing: at(fo.map(f => f.atSwing).filter(Number.isFinite), 0.5), delay: at(fo.map(f => f.delay).filter(Number.isFinite), 0.5) };
    rows.push(row); runs.push({ ms, trials });
    console.log('lag', ms, 'ms:', trials.map(t => t.verdict).join(' '));
  }
  console.log('\nAlpha ' + VA + ' m/s past Bravo ' + VB + ' m/s, ' + MISS + ' m apart' + (TURN ? ', dashing ' + TURN + ' m/s faster 0.5 s before the pass' : '') + '; click under ' + FIRE_AT + ' m drawn; jitter ' + JIT + ' ms, stall ' + STALL + '. Distances in m (medians), times in ms');
  console.log('| one way | clicks | cuts | glances | misses | B drawn vs server at click | over the pass | A drawn vs server | A-B drawn at click | A-B on server at click | at server swing | click to swing |\n|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) console.log('| ' + r.ms + ' | ' + r.clicks + '/' + r.trials + ' | ' + r.cuts + ' | ' + r.glances + ' | ' + r.misses + ' | ' + f2(r.offFire) + ' | ' + f2(r.offPass) + ' | ' + f2(r.offA) + ' | ' + f2(r.drawn) + ' | ' + f2(r.server) + ' | ' + f2(r.atSwing) + ' | ' + (Number.isFinite(r.delay) ? Math.round(r.delay) : '-') + ' |');
  if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify({ when: new Date().toISOString(), gpu: GPU, setup: { speed: VA, victim: VB, miss: MISS, fireAt: FIRE_AT, dash: TURN, jitter: JIT, stall: STALL, trials: TRIALS }, rows, runs }, null, 1));
  await browser.close(); await relay.close(); await app.close();
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
