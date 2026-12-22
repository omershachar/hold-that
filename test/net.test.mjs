// The room server end to end: a real HTTP server on a free port, real WebSocket clients, the lobby,
// a started battle, commands in, snapshots out, applied into a mirror world the way the browser does.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createGameServer } from '../server/app.mjs';
import { createMirror, applySnapshot, advanceMirror, encodeSnapshot, worldConfig, pressLine, letGoLine, LINE_ANSWER, PROTOCOL, STRIDE, SNAP_EVERY } from '../src/net/protocol.js';
import { emptyCommand, createWorld, setCommand, step, bind, pushExit, canLine, ropeOn, V3, STEP, WHIP, PUSH_MIN, PUSH_MAX, KICK_POWER, R } from '../src/sim/index.js';
import { sleep } from './helpers.mjs';

const app = createGameServer({ multiplayer: true, diagnostics: false, maxSoldiers: 1e6, maxSoldiersPerIp: 1e6 });
const { port } = await app.listen(0, '127.0.0.1');
after(() => app.close());
const base = `http://127.0.0.1:${port}`;

function client(token) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws${token ? '?token=' + token : ''}`); const inbox = []; const waiters = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); inbox.push(m); for (const w of waiters.slice()) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.res(m); } };
  const next = (pred, ms = 4000) => { const hit = inbox.find(pred); if (hit) { inbox.splice(inbox.indexOf(hit), 1); return Promise.resolve(hit); }
    return new Promise((res, rej) => { const w = { pred: m => { if (pred(m)) { inbox.splice(inbox.indexOf(m), 1); return true; } return false; }, res }; waiters.push(w); setTimeout(() => rej(new Error('timeout waiting')), ms); }); };
  const open = new Promise(r => { ws.onopen = r; });
  return { ws, inbox, next, open, send: m => ws.send(JSON.stringify(m)) };
}

test('/api/info says what the server offers; diagnostics are off by default', async () => {
  const info = await (await fetch(base + '/api/info')).json();
  assert.equal(info.protocol, PROTOCOL); assert.equal(info.multiplayer, true); assert.equal(info.diagnostics, false);
  assert.equal((await fetch(base + '/logs')).status, 404, 'no log viewer unless diagnostics are on');
  assert.equal((await fetch(base + '/log', { method: 'POST', body: '{}' })).status, 405);
  assert.equal((await fetch(base + '/%2e%2e/package.json')).status, 404, 'no path traversal');
});

test('two players: lobby, sides, start, commands and snapshots into a mirror world', async () => {
  const a = client(), b = client(); await Promise.all([a.open, b.open]);
  const wa = await a.next(m => m.t === 'welcome'); await b.next(m => m.t === 'welcome');
  a.send({ t: 'hello', name: 'Alpha\n<script>' }); b.send({ t: 'hello', name: 'Bravo' });
  a.send({ t: 'create', battle: 'versus', diff: 1 });
  const room = await a.next(m => m.t === 'room');
  assert.match(room.code, /^[A-HJ-NP-Z]{4}$/); assert.equal(room.host, wa.id); assert.equal(room.players[0].name, 'Alphascript', 'names are sanitized');
  b.send({ t: 'list' }); const list = await b.next(m => m.t === 'rooms'); assert.ok(list.list.some(r => r.code === room.code));
  b.send({ t: 'join', code: room.code.toLowerCase() });
  const joined = await b.next(m => m.t === 'room' && m.players.length === 2);
  assert.deepEqual(joined.players.map(p => p.side).sort(), [0, 1], 'versus balances sides');
  b.send({ t: 'start' }); // not the host: ignored
  a.send({ t: 'start' });
  const sa = await a.next(m => m.t === 'start'), sb = await b.next(m => m.t === 'start');
  assert.equal(sa.config.battle, 'versus'); assert.notEqual(sa.pilot, sb.pilot);
  const mirror = createMirror(sa.config);
  let snap = await a.next(m => m.t === 'snap'); applySnapshot(mirror, snap, 0);
  assert.equal(mirror.pilots.length, 2); const me = mirror.pilots[sa.pilot].soldier;
  assert.equal(me.army.side, sa.side); assert.ok(me.contact, 'starts on the wall');
  const c = emptyCommand(); c.push = { dir: [0, 0, sa.side === 0 ? -1 : 1], power: 1 }; a.send({ t: 'cmd', c });
  for (let i = 0; i < 6; i++) { snap = await a.next(m => m.t === 'snap'); applySnapshot(mirror, snap, 0); }
  assert.ok(me.vel.length() > 14, `the push reached the server and came back: ${me.vel.length().toFixed(2)} m/s`);
  assert.ok(snap.tick > 0 && snap.s.length === mirror.soldiers.length * STRIDE);
  a.ws.close(); b.ws.close();
});

test('a dropped player can rejoin a live battle with its token and gets its seat back', async () => {
  const a = client(); await a.open; const w = await a.next(m => m.t === 'welcome');
  a.send({ t: 'create', battle: 0, diff: 0 }); const room = await a.next(m => m.t === 'room');
  a.send({ t: 'start' }); const s1 = await a.next(m => m.t === 'start');
  a.ws.close(); await new Promise(r => setTimeout(r, 150));
  const a2 = client(w.token); await a2.open; await a2.next(m => m.t === 'welcome');
  a2.send({ t: 'join', code: room.code }); const s2 = await a2.next(m => m.t === 'start');
  assert.equal(s2.pilot, s1.pilot); assert.ok(s2.late);
  a2.ws.close();
});

test('garbage on the socket is ignored, and the connection survives it', async () => {
  const a = client(); await a.open; await a.next(m => m.t === 'welcome');
  for (const junk of ['not json', '[]', '{"t":"__proto__"}', '{"t":"constructor"}', '{"t":"cmd","c":{"q":"x"}}', JSON.stringify({ t: 'join', code: { $gt: '' } })]) a.ws.send(junk);
  a.send({ t: 'ping', t0: 7 }); const pong = await a.next(m => m.t === 'pong'); assert.equal(pong.t0, 7);
  a.ws.close();
});

test('the end of an online battle reaches every player with its outcome and their own stats', async () => {
  const a = client(), b = client(); await Promise.all([a.open, b.open]); await a.next(m => m.t === 'welcome'); await b.next(m => m.t === 'welcome');
  a.send({ t: 'create', battle: 'versus' }); const room = await a.next(m => m.t === 'room');
  b.send({ t: 'join', code: room.code }); await b.next(m => m.t === 'room' && m.players.length === 2);
  a.send({ t: 'start' }); const sa = await a.next(m => m.t === 'start'); await b.next(m => m.t === 'start');
  const w = app.rooms.world(room.code);
  for (const s of w.soldiers) if (s.army.side !== sa.side) { s.full = s.disabled = true; s.outT = 0; }
  const ea = await a.next(m => m.t === 'end'), eb = await b.next(m => m.t === 'end');
  assert.equal(ea.outcome, 'win'); assert.equal(eb.outcome, 'loss'); assert.equal(ea.result.how, 'freeze');
  assert.ok(ea.stats && typeof ea.stats.shots === 'number');
  const over = await a.next(m => m.t === 'room' && m.state === 'over'); assert.ok(over);
  a.ws.close(); b.ws.close();
});

test('a seat whose player went to another room reads as gone, can\'t inherit the host, and a broken room closes no socket elsewhere', async () => {
  const a = client(), b = client(), c = client(); await Promise.all([a.open, b.open, c.open]);
  for (const [x, name] of [[a, 'Alpha'], [b, 'Bravo'], [c, 'Charlie']]) { await x.next(m => m.t === 'welcome'); x.send({ t: 'hello', name }); }
  a.send({ t: 'create', battle: 'versus', diff: 1 }); const room = await a.next(m => m.t === 'room');
  b.send({ t: 'join', code: room.code }); await a.next(m => m.t === 'room' && m.players.length === 2);
  c.send({ t: 'join', code: room.code }); await a.next(m => m.t === 'room' && m.players.length === 3);
  a.send({ t: 'start' }); await a.next(m => m.t === 'start'); await b.next(m => m.t === 'start'); await c.next(m => m.t === 'start');
  // Bravo moves on, into a room of their own, with their seat in the first kept
  await sleep(2100); b.send({ t: 'create', battle: 'versus', diff: 1 });
  const left = await a.next(m => m.t === 'room' && m.code === room.code && m.players.some(p => p.name === 'Bravo' && !p.connected));
  assert.equal(left.players.find(p => p.name === 'Charlie').connected, true);
  a.send({ t: 'leave' }); const passed = await c.next(m => m.t === 'room' && m.code === room.code && m.host !== left.host);
  assert.equal(passed.players.find(p => p.id === passed.host).name, 'Charlie', 'the host goes to someone still in the room');
  // a world too broken to send: the sockets close, but only those still in it
  const closed = new Promise(r => { c.ws.addEventListener('close', e => r(e.code)); });
  app.rooms.world(room.code).soldiers = null;
  assert.equal(await Promise.race([closed, sleep(4000).then(() => 'still open')]), 1011);
  await sleep(100); assert.equal(b.ws.readyState, WebSocket.OPEN, 'Bravo, in another room, keeps their connection');
  b.ws.close(); a.ws.close();
});

/* ---------- lines and folds across the wire, with no sockets: the same encode and apply the room and the browser use ---------- */
function lineRoom() { // two seats in an empty steel room
  const w = createWorld({ battle: 'tdm', pilots: 2, seats: [0, 1], map: 'steel', seed: 3 }); bind(w); w.stars = []; w.cover = [];
  const a = w.pilots[0].soldier, b = w.pilots[1].soldier;
  for (const s of w.soldiers) if (s !== a && s !== b) { s.dormant = true; s.pos.set(500, 500, 500); }
  for (const s of [a, b]) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.shieldT = -9; } a.pos.set(0, 0, -30); b.pos.set(-40, 0, 0);
  const m = createMirror(worldConfig(w)); m.stars = []; m.cover = []; return { w, a, b, m };
}
const send = (w, line, extra = {}) => setCommand(w, 0, { ...emptyCommand(), trim: false, autoCatch: true, q: [0, 0, 0, 1], aim: [0, 0, -1], line, ...extra });
const wire = (w, m, now = 0) => { const snap = JSON.parse(JSON.stringify(encodeSnapshot(w))); applySnapshot(m, snap, now); bind(w); return snap; };

test('a quiet snapshot has no lines field; a line in one reaches the mirror, whose body and side are right, and lines left and the whip with it', () => {
  const { w, a, m } = lineRoom(); assert.ok(PROTOCOL >= 8);
  assert.ok(!('lines' in encodeSnapshot(w)), 'a quiet snapshot pays nothing');
  send(w, 1); step(w); assert.ok(a.line); const snap = wire(w, m); const ma = m.soldiers[a.id];
  assert.equal(snap.lines.length, 1); assert.equal(snap.lines[0].length, 6); assert.equal(snap.lines[0][0], a.id); assert.equal(snap.lines[0][5], 1);
  assert.ok(ma.line.at.distanceTo(a.line.at) < 0.01); assert.equal(ma.line.body, null); assert.equal(ma.lines, a.lines); send(w, 0); step(w); wire(w, m); assert.equal(ma.line, null, 'and let go'); assert.ok(!ma.whip);
  a.line = null; a.whip = { until: w.time + WHIP.window }; const f = encodeSnapshot(w); applySnapshot(m, f, 0); bind(w); assert.ok(ma.whip); assert.ok(Math.abs(ma.whip.until - a.whip.until) < 0.01, 'its countdown');
  assert.equal((f.s[a.id * STRIDE + 10] >> 21) & 3, 0, 'the coil bits are not touched');
  a.whip = null; applySnapshot(m, encodeSnapshot(w), 0); bind(w); assert.equal(ma.whip, null);
});

test('a stowed weapon crosses as a flag: two free hands on the mirror, and back', () => {
  const { w, a, m } = lineRoom(), ma = m.soldiers[a.id]; send(w, 0, { stow: true }); step(w); assert.equal(a.stowed, true); wire(w, m); assert.equal(ma.stowed, true); assert.equal(ma.hand, null);
  send(w, 0, { fire: true }); step(w); assert.equal(a.stowed, false); wire(w, m); assert.equal(ma.stowed, false); assert.equal(ma.hand, a.hand); assert.ok(ma.hand);
});

test('a guard crosses as a flag: the mirror has the blade up, and down again', () => {
  const { w, a, m } = lineRoom(), ma = m.soldiers[a.id]; send(w, 0, { guard: true }); step(w); step(w); assert.equal(a.guard, true); wire(w, m); assert.equal(ma.guard, true); assert.equal(ma.hand, 'blade');
  send(w, 0, {}); step(w); wire(w, m); assert.equal(ma.guard, false);
});

test('a press is drawn at once and stands against snapshots from before it; the answer takes over; with no answer it goes', () => {
  const { w, a, m } = lineRoom(); const ma = m.soldiers[a.id]; wire(w, m, 0);
  pressLine(ma, 1, { at: V3(60, 0, 0), body: null }, 1); assert.ok(ma.line);
  wire(w, m, 1.1); assert.ok(ma.line, 'an old snapshot does not undo it');
  send(w, 1); step(w); wire(w, m, 1.2); assert.ok(ma.line.at.distanceTo(a.line.at) < 0.01, 'the answer is the server\'s anchor'); assert.equal(ma.line.pred, null);
  letGoLine(ma, 1, 1.3); assert.equal(ma.line, null); wire(w, m, 1.35); assert.equal(ma.line, null, 'a let-go stands against the rope still in the post');
  send(w, 0); step(w); wire(w, m, 1.4); assert.equal(ma.line, null);
  pressLine(ma, 1, { at: V3(60, 0, 0), body: null }, 2); wire(w, m, 2 + LINE_ANSWER + 0.01); assert.equal(ma.line, null, 'refused: it comes down');
});

test('two ropes cross as two rows, each with its hand; the mirror has them by hand, not by where they lie', () => {
  const { w, a, m } = lineRoom(), ma = m.soldiers[a.id]; send(w, -1); step(w); send(w, 2, { aim: [Math.SQRT1_2, 0, -Math.SQRT1_2] }); step(w); assert.ok(a.line && a.line2);
  const snap = wire(w, m), rows = snap.lines; assert.equal(rows.length, 2); for (const r of rows) { assert.equal(r.length, 6); assert.equal(r[0], a.id); }
  assert.deepEqual(rows.map(r => r[5]).sort(), [-1, 1]); assert.equal(ropeOn(ma, -1).side, -1); assert.equal(ropeOn(ma, 1).side, 1);
  for (const side of [-1, 1]) assert.ok(ropeOn(ma, side).at.distanceTo(ropeOn(a, side).at) < 0.01, 'its own anchor');
  // the anchor lies on the left of the body, the hand is the right: the row says, and the geometry has no vote
  const { w: w2, a: a2, m: m2 } = lineRoom(), ma2 = m2.soldiers[a2.id]; a2.pos.set(-30, 0, -30); send(w2, 1, { aim: [-1, 0, 0] }); step(w2); wire(w2, m2); assert.equal(ma2.line.side, 1);
  // the first let go: the second becomes the first, on both sides of the wire, and keeps its hand
  send(w, 1, { aim: [Math.SQRT1_2, 0, -Math.SQRT1_2] }); step(w); wire(w, m); assert.equal(ma.line.side, 1); assert.equal(ma.line2, null); assert.equal(ropeOn(ma, -1), null);
});

test('each hand answers for itself: one let go and the other pressed, in one frame, and old snapshots undo neither', () => {
  const { w, a, m } = lineRoom(), ma = m.soldiers[a.id]; a.pos.set(0, 0, -40); send(w, 1); step(w); wire(w, m, 0); assert.equal(ma.line.side, 1);
  letGoLine(ma, 1, 1); pressLine(ma, -1, { at: V3(60, 40, -40), body: null }, 1); const mine = ropeOn(ma, -1); assert.equal(ropeOn(ma, 1), null);
  wire(w, m, 1.1); assert.equal(ropeOn(ma, 1), null, 'the right hand\'s rope still in the post stays down'); assert.equal(ropeOn(ma, -1), mine, 'and the left stands with no row yet');
  send(w, -1, { aim: [0, Math.SQRT1_2, -Math.SQRT1_2] }); step(w); wire(w, m, 1.2); assert.equal(a.line.side, -1); assert.equal(ma.line.side, -1); assert.ok(ma.line.at.distanceTo(a.line.at) < 0.01); assert.equal(ma.line.pred, null); assert.equal(ma.line2, null);
});

test('a press of the second hand leaves the first alone, and a let-go of the first leaves the second; a re-press after a let-go does not take the old rope for its answer', () => {
  const { w, a, m } = lineRoom(), ma = m.soldiers[a.id]; a.pos.set(0, 0, -40); send(w, 1); step(w); wire(w, m, 0); const first = ropeOn(ma, 1);
  pressLine(ma, -1, { at: V3(60, 40, -40), body: null }, 1); wire(w, m, 1.1); assert.equal(ropeOn(ma, 1), first, 'the first is the server\'s, and the row says so'); assert.ok(ropeOn(ma, -1).pred != null, 'the second still waits');
  letGoLine(ma, 1, 1.15); wire(w, m, 1.2); assert.equal(ropeOn(ma, 1), null); assert.ok(ropeOn(ma, -1), 'the second is untouched');
  pressLine(ma, 1, { at: V3(60, -40, -40), body: null }, 1.25); const again = ropeOn(ma, 1); wire(w, m, 1.3); assert.equal(ropeOn(ma, 1), again, 'the old rope still in the post is not its answer');
});

test('a cut crosses: the row goes with the mirror\'s rope, the key still down, and a blade on a rope reaches the mirror in that state', () => {
  const { w, a, m } = lineRoom(), ma = m.soldiers[a.id]; a.pos.set(0, 0, -30); send(w, 1); step(w); wire(w, m, 0); assert.ok(ma.line);
    // (the knife cuts the rope as it leaves, ARC.wind ticks after the press)
  send(w, 1, { slash: true }); step(w); send(w, 1); step(w); step(w); const snap = wire(w, m, 0.05); assert.equal(a.line, null); assert.equal(ma.line, null, 'gone from the mirror'); assert.ok(!('lines' in snap));
  const b2 = lineRoom(); b2.a.pos.set(0, 0, -30); send(b2.w, 1); step(b2.w); const at = b2.a.line.at; b2.w.blades.push({ id: 9, owner: b2.b.id, army: b2.b.army.id, state: 'loose', t: -9, pos: b2.a.pos.clone().lerp(at, 0.5), vel: V3(), dir: V3(0, 0, 1) });
  send(b2.w, 1); step(b2.w); assert.equal(b2.w.blades[0].state, 'rope'); wire(b2.w, b2.m, 0); assert.equal(b2.m.blades[0].state, 'rope');
});

test('on two ropes a mirror does not bend the flight round either: straight dead reckoning', () => {
  const { w, a, m } = lineRoom(), ma = m.soldiers[a.id]; a.pos.set(0, 0, 0); a.vel.set(0, 0, -20); wire(w, m, 0); ma.pos.copy(ma.netPos);
  ma.line = { side: 1, at: V3(12, 0, 0), body: null, r: 12, u: 0, t: 0, e: V3(), pred: 0, was: null }; advanceMirror(m, 0.01, 1); advanceMirror(m, 0.06, 1); const bent = ma.pos.clone();
  const x = lineRoom(), mx = x.m.soldiers[x.a.id]; x.a.pos.set(0, 0, 0); x.a.vel.set(0, 0, -20); wire(x.w, x.m, 0); mx.pos.copy(mx.netPos);
  mx.line = { side: 1, at: V3(12, 0, 0), body: null, r: 12, u: 0, t: 0, e: V3(), pred: 0, was: null }; mx.line2 = { side: -1, at: V3(-12, 0, 0), body: null, r: 12, u: 0, t: 0, e: V3(), pred: 0, was: null }; advanceMirror(x.m, 0.01, 1); advanceMirror(x.m, 0.06, 1);
  assert.ok(Math.abs(mx.pos.x) < 1e-6, `straight, ${mx.pos.x}`); assert.ok(Math.abs(mx.pos.z + 20 * 0.06) < 1e-6); assert.ok(bent.x > 1e-3, `one rope bends it, ${bent.x}`);
});

test('a fast swing between snapshots follows the arc: closer to the server than the straight line it replaces, by more the later the snapshot is', () => {
  for (const every of [SNAP_EVERY, SNAP_EVERY * 2, SNAP_EVERY * 3]) { // on time, and a snapshot that came late
    const { w, a, m } = lineRoom(); a.pos.set(0, 0, 0); a.vel.set(0, 0, -24); a.line = { side: 1, at: V3(12, 0, 0), body: null, r: 12, u: 0, t: 0, e: V3(-1, 0, 0) }; w.pilots[0].soldier.wasLine = 1;
    const ma = m.soldiers[a.id]; let bent = 0, straight = 0, n = 0, now = 0; wire(w, m, now); ma.pos.copy(a.pos);
    for (let i = 0; i < 60; i++) { send(w, 1); step(w); now += STEP; if (i % every === 0) wire(w, m, now); advanceMirror(m, now, 1); bind(w); // (1: the prediction itself, not the easing onto it)
      if (i > 2 * every) { bent += ma.pos.distanceTo(a.pos); straight += ma.netPos.clone().addScaledVector(ma.netVel, now - ma.netT).distanceTo(a.pos); n++; } }
    bent /= n; straight /= n; console.log(`swing at ${a.vel.length().toFixed(1)} m/s, a snapshot every ${every * STEP * 1000 | 0} ms: mirror off by ${bent.toFixed(3)} m on the arc, ${straight.toFixed(3)} m straight`);
    assert.ok(a.line, 'still on it'); assert.ok(bent < straight, `${bent} against ${straight}`);
  }
});

test('the online preview and predicted kick out of a fold: the mirror notes the landing from its own velocity and the contact normal, close to the sim', () => {
  const dir = V3(0, 0.6, 0.8).normalize(), legs = PUSH_MIN + (PUSH_MAX - PUSH_MIN) * KICK_POWER; let worst = 0, sum = 0, n = 0, naive = 0, worstAt = { off: 0 };
  for (const [vn, vt] of [[8, 0], [15, 0], [12, 9], [20, 12], [6, 14]]) for (let phase = 0; phase < SNAP_EVERY; phase++) {
    const { w, a, m } = lineRoom(); a.pos.set(0, 0, -60 + R + vn * 0.35 + phase * vn * STEP / 3); a.vel.set(vt, 0, -vn); const ma = m.soldiers[a.id]; let now = 0; wire(w, m, now);
    for (let i = 0; i < 90; i++) {
      send(w, 0); step(w); now += STEP; if (i % SNAP_EVERY === 0) wire(w, m, now); advanceMirror(m, now, 0.35); bind(w);
      if (!a.absorb || !ma.absorb) continue; if (ma.absorb === true) assert.fail('the fold was not noted');
      const n0 = a.contact.n, real = pushExit(a, dir, legs, n0, null, V3()), mirror = pushExit(ma, dir, legs, n0, null, V3()), off = real.distanceTo(mirror);
      const bare = pushExit({ ...ma, absorb: true, vel: ma.vel, mass: ma.mass, load: ma.load }, dir, legs, n0, null, V3()); naive += bare.distanceTo(real);
      worst = Math.max(worst, off); sum += off; n++; if (off > worstAt.off) worstAt = { vn, vt, phase, off: +off.toFixed(2), t: +a.absorb.t.toFixed(3), mt: +ma.absorb.t.toFixed(3), T: +a.absorb.T.toFixed(3) };
      assert.ok(Math.abs(ma.absorb.T - a.absorb.T) < 0.02, `fold length ${ma.absorb.T} against ${a.absorb.T}`); assert.ok(Math.abs(ma.absorb.vn - a.absorb.vn) < 1e-3, 'arrival speed');
    }
  }
  console.log(`kick out of a fold, ${n} moments: mirror off by ${(sum / n).toFixed(2)} m/s on average, ${worst.toFixed(2)} m/s at worst; with no note of the landing ${(naive / n).toFixed(2)} m/s ${JSON.stringify(worstAt)}`);
  assert.ok(n > 50); assert.ok(sum / n < 0.4, `${sum / n}`); assert.ok(worst < 2, `${worst}`); assert.ok(sum * 3 < naive, 'far better than not noting it');
});

test('A player with no name is called Recruit, and the easiest bot level has the same name.', async () => {
  const { cleanName } = await import('../src/net/protocol.js'), { DIFF } = await import('../src/sim/battles.js');
  assert.equal(cleanName(''), 'Recruit'); assert.equal(cleanName('<>'), 'Recruit'); assert.equal(cleanName(' Ada '), 'Ada');
  assert.equal(DIFF[0].name, 'Recruit');
});

test('between two snapshots a mirror says how far it is past the last one, in ticks, so a swing is drawn on from it and not in steps', () => {
  const cfg = { battle: 'duel', seats: [0], seed: 5, map: 'steel', crouch: true }, w = createWorld(cfg), m = createMirror(worldConfig(w)); step(w); applySnapshot(m, encodeSnapshot(w), 10);
  advanceMirror(m, 10); assert.equal(m.age, 0); advanceMirror(m, 10 + 2 * STEP); assert.ok(Math.abs(m.age - 2) < 1e-6); advanceMirror(m, 11); assert.ok(m.age <= 9.001, 'a room gone quiet does not run on for ever');
});
