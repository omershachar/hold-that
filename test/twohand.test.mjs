// Both hands on the sword, and which hand a rope may have (src/sim/twohand.js, HEAVY).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, bind, step, drainEvents, emptyCommand, stateHash, ARC, HEAVY, STEP, ropeOn, swordSide, twoHands, sanitizeCommand } from '../src/sim/index.js';
import { covers, guardStops } from '../src/sim/combat.js';
import { issueLoadout, kitOf } from '../src/sim/weapons.js';
import { createGameServer } from '../server/app.mjs';
import { wsClient } from './helpers.mjs';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig } from '../src/net/protocol.js';

// the seat at the middle of the steel room looking at a foe `at` metres ahead, both still, the sword out
function duel(at = 2, off = 0) {
  const w = createWorld({ map: 'steel', battle: 'duel', seats: [0], seed: 3, lines: 'endless' }); bind(w); const a = w.pilots[0].soldier, b = w.soldiers.find(s => s !== a);
  a.pos.set(0, 30, 0); b.pos.set(off, 30.6, -at); for (const s of [a, b]) { s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = false; s.contact = null; s.hand = 'blade'; s.blade = true; }
  b.ai.think = 1e9; b.ai.cmd = emptyCommand(); b.ai.cmd.q = [0, 0, 0, 1]; b.ai.cmd.aim = [0, 0, 1]; drainEvents(w); return { w, a, b, p: w.pilots[0] };
}
// the same with a wall ahead in a rope's reach
const byWall = () => { const d = duel(20); d.a.pos.z = -40; d.b.pos.set(20, 30, 20); return d; };
// n ticks of one command: the events they gave
const LOOK = { q: [0, 1, 0, 0], aim: [0, 0, -1] };
function hold(d, n, over) { const ev = []; for (let i = 0; i < n; i++) { Object.assign(d.p.cmd, emptyCommand(), LOOK, over, i ? { slash: false } : {}); step(d.w); ev.push(...drainEvents(d.w)); } return ev; }

test('Grab held in free flight with the sword out puts both hands on it, and letting go takes one off', () => {
  const d = duel(20); hold(d, 2, { grab: true, both: true }); assert.ok(twoHands(d.a)); hold(d, 1, {}); assert.ok(!twoHands(d.a));
  d.a.hand = 'gun'; hold(d, 2, { grab: true, both: true }); assert.ok(!twoHands(d.a), 'only the sword');
});

test('a strike with both hands takes longer than a plain one and carries the striker forward', () => {
  const d = duel(20); hold(d, 5, { grab: true, both: true }); const ev = hold(d, 30, { grab: true, both: true, slash: true }), s = ev.find(e => e.type === 'slash');
  assert.ok(s && s.heavy && s.angle === HEAVY.angle); assert.ok(HEAVY.wind + HEAVY.ticks > ARC.wind + ARC.ticks); assert.ok(d.a.vel.z < -HEAVY.lunge * 0.9, `flies on at ${-d.a.vel.z} m/s`);
  const e = duel(20); hold(e, 30, { slash: true }); assert.ok(e.a.vel.length() < 0.5, 'a plain cut does not move him');
});

const strike = (off, grab = true, at = 1.9) => { const d = duel(at, off); hold(d, 5, { grab, both: grab }); d.a.pos.set(0, 30, 0); d.a.vel.set(0, 0, 0); if (grab) assert.ok(twoHands(d.a)); const ev = hold(d, 30, { grab, both: grab, slash: true }); return { ...d, cut: ev.find(e => e.type === 'cut' && e.by === d.a.id), ev }; };

test('a blow struck true freezes the whole suit and throws the two apart far harder than one struck wide', () => {
  const t = strike(0), o = strike(0.6); assert.ok(t.cut && t.cut.perfect && t.b.full, 'true'); assert.ok(o.cut && o.cut.heavy && !o.cut.perfect && !o.b.full, 'wide');
  const back = d => d.a.vel.z, away = d => -d.b.vel.z; assert.ok(away(t) > away(o) * 1.5, `thrown at ${away(t)} against ${away(o)}`); assert.ok(back(t) > 2, `and driven back at ${back(t)} m/s`); assert.ok(back(t) > back(o) + 2, `against ${back(o)}`);
});

test('a guard stops a strike with both hands, struck true or not', () => {
  const d = duel(1.9); d.b.ai.cmd.guard = true; hold(d, 30, { grab: true, both: true }); d.a.pos.set(0, 30, 0); d.a.vel.set(0, 0, 0); hold(d, 30, { grab: true, both: true, slash: true }); assert.ok(!d.b.full && !d.b.fr.torso);
});

test('with the sword out there is one rope at a time, and the right hand\'s passes the sword to the left', () => {
  const d = byWall(); hold(d, 3, { line: -1 }); assert.ok(ropeOn(d.a, -1)); assert.equal(swordSide(d.w, d.a), 1);
  hold(d, 3, { line: 2 }); assert.ok(ropeOn(d.a, -1) && !ropeOn(d.a, 1), 'the sword\'s own hand fires none');
  hold(d, 3, {}); hold(d, 3, { line: 1 }); assert.ok(ropeOn(d.a, 1)); assert.equal(swordSide(d.w, d.a), -1); hold(d, 2, {}); assert.equal(swordSide(d.w, d.a), 1, 'and back');
  d.a.hand = 'gun'; hold(d, 3, { line: 2 }); assert.ok(ropeOn(d.a, -1) && ropeOn(d.a, 1), 'with the gun both hands have theirs'); d.a.hand = 'blade'; hold(d, 1, { line: 2 }); assert.ok(ropeOn(d.a, -1) && !ropeOn(d.a, 1), 'the sword drawn takes its hand back');
});

test('a rope fired with both hands on the sword takes one off it', () => {
  const d = byWall(); hold(d, 5, { grab: true, both: true }); assert.ok(twoHands(d.a)); hold(d, 2, { grab: true, both: true, line: -1 }); assert.ok(ropeOn(d.a, -1) && !twoHands(d.a));
  const ev = hold(d, 20, { grab: true, both: true, line: -1, slash: true }); assert.ok(!ev.some(e => e.type === 'slash' && e.heavy), 'and the strike is a plain one');
});

test('a mirror sees both hands on the sword and draws the heavy strike as long as it is', () => {
  const d = duel(20); hold(d, 5, { grab: true, both: true }); hold(d, HEAVY.wind + 3, { grab: true, both: true, slash: true }); const m = createMirror(worldConfig(d.w)); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(d.w)))); bind(d.w);
  const s = m.soldiers[d.a.id]; assert.ok(twoHands(s)); assert.ok(s.arc && s.arc.heavy && s.arc.ticks === HEAVY.ticks); assert.ok(Math.abs(s.arc.ang - d.a.arc.ang) < 1e-9); assert.equal(s.arc.t0, d.a.arc.t0);
});

test('a fight with heavy strikes and ropes replays to the same state', () => {
  const once = () => { const d = duel(2); hold(d, 5, { grab: true, both: true }); hold(d, 40, { grab: true, both: true, slash: true }); hold(d, 30, { line: 1, slash: true }); return stateHash(d.w); }; assert.equal(once(), once());
});

test('a strike with both hands does not take hold of the one it froze, so the blow still throws you back; a fresh press does', () => {
  const t = strike(0); assert.ok(t.b.full && !t.a.hold); hold(t, 2, {}); t.b.pos.copy(t.a.pos); t.b.pos.z -= 1.5; t.b.vel.copy(t.a.vel); hold(t, 2, { grab: true, both: true }); assert.equal(t.a.hold, t.b);
});

test('Grab alone, with nothing said of both hands, holds a live enemy as it did', () => { const d = duel(1.8); hold(d, 3, { grab: true }); assert.equal(d.a.hold, d.b); });

test('two players on a real server: one pushes off, puts both hands on the sword and strikes, and the other sees both', async () => {
  const app = createGameServer({ multiplayer: true, diagnostics: false }), { port } = await app.listen(0, '127.0.0.1'), a = wsClient(port), b = wsClient(port);
  try { await Promise.all([a.open, b.open]); await a.next(m => m.t === 'welcome'); await b.next(m => m.t === 'welcome'); a.send({ t: 'create', battle: 'duel', map: 'steel', arms: 'blades' }); const room = await a.next(m => m.t === 'room');
    b.send({ t: 'join', code: room.code }); await b.next(m => m.t === 'room' && m.players.length === 2); a.send({ t: 'start' }); const sa = await a.next(m => m.t === 'start'), sb = await b.next(m => m.t === 'start');
    const seen = createMirror(sb.config), look = { q: sa.side === 0 ? [0, 0, 0, 1] : [0, 1, 0, 0], aim: [0, 0, sa.side === 0 ? -1 : 1] }; let two = false, heavy = false, told = false;
    a.send({ t: 'cmd', c: { ...emptyCommand(), ...look, push: { dir: look.aim, power: 1 } } });
    for (let i = 0; i < 80 && !(two && heavy && told); i++) { const m = await b.next(m => m.t === 'snap'); applySnapshot(seen, m, 0); const s = seen.pilots[sa.pilot].soldier; two = two || twoHands(s); heavy = heavy || !!(s.arc && s.arc.heavy); told = told || (m.ev || []).some(e => e.type === 'slash' && e.heavy);
      a.send({ t: 'cmd', c: { ...emptyCommand(), ...look, grab: i > 5, both: i > 5, slash: i > 12 && i % 6 === 0 } }); }
    assert.ok(two, 'both hands on it'); assert.ok(heavy, 'the heavy strike in the air'); assert.ok(told, 'and the event says heavy');
  } finally { a.close(); b.close(); await app.close(); } });

test('forward and the press is a stab with one hand: the blade does not sweep, it goes out along the look, farther than a sweep reaches, and touches nobody to the side', () => {
  const run = (at, off, thrust) => { const d = duel(at, off); d.a.vel.set(0, 0, -3); hold(d, 1, { slash: true, thrust, move: [0, thrust ? 1 : 0] }); const kind = d.a.arc && d.a.arc.kind, seen = []; seen.push(...hold(d, 20, {}).filter(e => e.type === 'cut')); return { kind, cuts: seen.length }; };
  assert.equal(run(2, 0, true).kind, 2); assert.equal(run(2, 0, true).cuts, 1);
  let far = 0, farSweep = 0; for (let at = 1.5; at < 4; at += 0.05) { if (run(at, 0, true).cuts) far = at; if (run(at, 0, false).cuts) farSweep = at; } assert.ok(far > farSweep + 0.2, `a stab reaches ${far.toFixed(2)} m, a sweep ${farSweep.toFixed(2)}`);
  assert.equal(run(1.2, 1.4, true).cuts, 0, 'a stab is narrow'); });

test('forward and the press with both hands is the heavy strike over a longer arc, from above', () => { const d = duel(3); hold(d, 2, { grab: true, both: true }); hold(d, 1, { grab: true, both: true, slash: true, thrust: true, move: [0, 1] });
  assert.equal(d.a.arc.kind, 3); assert.ok(d.a.arc.heavy); assert.ok(Math.abs(d.a.arc.ang - HEAVY.long * Math.PI / 180) < 1e-9 && HEAVY.long > HEAVY.angle); assert.ok(d.a.arc.d[1] < -0.9, 'it comes down'); });

test('standing on something both hands close on the sword as they do in flight, in a room without gravity and on the ground of one with it', () => {
  for (const map of ['cube', 'lab']) { const w = createWorld({ map, battle: 'duel', seats: [0], seed: 3, lines: 'endless', giants: 0 }); bind(w); const a = w.pilots[0].soldier, b = w.soldiers.find(s => s !== a), d = { w, a, b, p: w.pilots[0] };
    b.ai.think = 1e9; b.ai.cmd = emptyCommand(); a.hand = 'blade'; a.blade = true; a.spin.set(0, 0, 0); a.vel.set(0, -3, 0); a.pos.set(0, map === 'cube' ? -12.5 : -13.4, 4); b.pos.set(0, a.pos.y + 6, -8); for (let i = 0; i < 240 && !(a.contact && a.vel.length() < 0.1); i++) hold(d, 1, {});
    assert.ok(a.contact, map + ': on the floor'); hold(d, 3, { grab: true, both: true }); assert.ok(twoHands(a), map + ': both hands on it'); hold(d, 1, { grab: true, both: true, slash: true }); assert.ok(a.arc && a.arc.heavy, map + ': the big strike'); hold(d, HEAVY.wind + 2, { grab: true, both: true }); assert.ok(a.vel.z < -1, map + ': and it carries him off his feet'); } });

test('both hands guard wider than one, and a shot or a cut they stop does not knock the guard down', () => {
  const wide = both => { const d = duel(2); hold(d, 20, { guard: true, grab: both, both }); const at = d.a.pos.clone(); at.x += Math.sin(1.05); at.z -= Math.cos(1.05); return { over: covers(d.a, at), ahead: covers(d.a, d.a.pos.clone().addScaledVector(d.a.aim, 1)), d }; };
  assert.equal(wide(false).over, false); assert.equal(wide(true).over, true); assert.ok(wide(false).ahead && wide(true).ahead);
  for (const both of [false, true]) { const { d } = wide(both); guardStops(d.a, d.b, 'shot', d.a.pos.clone()); assert.equal(d.a.guard, both); } });

test('a sandbox gives one suit every weapon and leaves the other with his sword, and it stays so when they come back', () => { const d = duel(3), w = createWorld({ map: 'cube', battle: 'duel', arms: 'blades', seats: [0], seed: 3, sandbox: true }); bind(w); const [a, b] = [w.pilots[0].soldier, w.soldiers.find(s => s !== w.pilots[0].soldier)]; assert.ok(d);
  Object.assign(w.pilots[0].cmd, emptyCommand(), LOOK, { sbx: [{ op: 'set', id: a.id, own: 'all', hand: 'blade' }] }); step(w); bind(w);
  const has = () => [kitOf(a, w).length, kitOf(b, w).join()]; assert.deepEqual(has(), [4, 'blade']); assert.equal(a.hand, 'blade'); issueLoadout(a, w); issueLoadout(b, w); assert.deepEqual(has(), [4, 'blade']); });

test('the side a guard faces crosses the wire, and a command with a crooked one is made straight', () => {
  const d = duel(20); hold(d, 2, { guard: true, guardAt: [0, 1] }); assert.deepEqual(d.a.guardG, [0, 1]);
  const m = createMirror(worldConfig(d.w)); applySnapshot(m, encodeSnapshot(d.w)); assert.deepEqual(m.soldiers[d.a.id].guardG, [0, 1]);
  assert.deepEqual(sanitizeCommand({ guardAt: [0, 5] }).guardAt, [0, 1]); for (const bad of [null, 'x', [], [0, 0], [NaN, 1e999]]) assert.equal(sanitizeCommand({ guardAt: bad }).guardAt, null);
});

test('in the ground duel the enemy keeps its feet: it walks at a person\'s pace, comes close and cuts, and its cuts come from more than one side', () => {
  const w = createWorld({ map: 'lab', battle: 'duel', arms: 'blades', giants: 0, seats: [0], seed: 11, diff: 1 }), me = w.pilots[0].soldier, o = w.soldiers.find(s => s !== me); let fast = 0, high = 0, cuts = 0, near = 0; const ways = new Set();
  for (let i = 0; i < 60 * 60; i++) { Object.assign(w.pilots[0].cmd, emptyCommand(), { q: [0, 0, 0, 1], aim: [0, 0, -1], grab: true }); step(w); fast = Math.max(fast, Math.hypot(o.vel.x, o.vel.z)); high = Math.max(high, o.pos.y - me.pos.y); if (o.pos.distanceTo(me.pos) < 4) near++; if (o.arc) ways.add(o.arc.t0); for (const e of drainEvents(w)) if (e.type === 'slash' && e.id === o.id) cuts++; }
  assert.ok(cuts > 5 && near > 600, `${cuts} cuts, ${near} ticks near`); assert.ok(fast < 13, `${fast} m/s`); assert.ok(high < 1.5, `${high} m up`); assert.ok(ways.size > 5);
});
