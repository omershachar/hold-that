// Both hands on the sword, and which hand a rope may have (src/sim/twohand.js, HEAVY).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, bind, step, drainEvents, emptyCommand, stateHash, ARC, HEAVY, STEP, ropeOn, swordSide, twoHands, sanitizeCommand } from '../src/sim/index.js';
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
