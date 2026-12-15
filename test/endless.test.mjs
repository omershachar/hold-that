// Endless ropes: a battle made with lines: 'endless' never runs a soldier in flight out of ropes. Nothing else about a rope changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, stateHash, canLine, endlessLines, STEP, LINE } from '../src/sim/index.js';
import { createMirror, applySnapshot, encodeSnapshot, worldConfig, PROTOCOL } from '../src/net/protocol.js';

// two pilots in an empty steel room with no stars, the first drifting in the open 30 m from the middle
function room(lines, extra = {}) {
  const w = createWorld({ battle: 'tdm', team: 6, pilots: 2, seats: [0, 1], map: 'steel', seed: 3, ...(lines === undefined ? {} : { lines }), ...extra }); bind(w); w.stars = []; w.cover = [];
  const a = w.pilots[0].soldier, b = w.pilots[1].soldier;
  for (const s of w.soldiers) if (s !== a && s !== b) { s.dormant = true; s.pos.set(500, 500, 500); }
  for (const s of [a, b]) { s.grab = false; s.contact = null; s.vel.set(0, 0, 0); s.shieldT = -9; } a.pos.set(0, 0, -30); b.pos.set(0, 40, 0);
  return { w, a };
}
const cmd = (w, i, c) => setCommand(w, i, { ...emptyCommand(), trim: false, autoCatch: true, q: [0, 0, 0, 1], aim: [0, 0, -1], ...c });
// press and let go n times in one flight: how many ropes went out, and every deny that came
function volley(w, a, n) { let fired = 0; const denies = [];
  for (let k = 0; k < n; k++) { cmd(w, 0, { line: 1 }); step(w); if (a.line) fired++; cmd(w, 0, { line: 0 }); step(w); assert.equal(a.contact, null, 'still in flight'); denies.push(...drainEvents(w).filter(e => e.why).map(e => e.why)); }
  return { fired, denies }; }
// a battle of bots and one pilot who fires a rope every second, for a hash that has ropes in it
// (six a side: the team fight's size when the hashes below were taken)
function played(cfg, ticks = 600) { const w = createWorld({ battle: 'tdm', team: 6, pilots: 1, seats: [0], map: 'steel', seed: 7, ...cfg }); let ropes = 0;
  for (let i = 0; i < ticks; i++) { cmd(w, 0, { line: i % 60 < 30 ? 1 : 0, move: [0, 0.5] }); step(w); ropes += drainEvents(w).filter(e => e.type === 'line').length; }
  return { w, ropes, hash: stateHash(w) }; }

test('in an endless world a soldier fires five ropes in one flight without touching anything and is never denied', () => {
  const { w, a } = room('endless'); assert.equal(w.lines, 'endless'); assert.ok(endlessLines(w)); assert.ok(LINE.budget < 5);
  const { fired, denies } = volley(w, a, 5); assert.equal(fired, 5); assert.deepEqual(denies, []);
  assert.equal(a.lines, LINE.budget, 'the count a soldier shows stays at the budget'); assert.equal(canLine(a), true); assert.equal(w.pilots[0].stats.lines, 5, 'each is still counted in the stats');
});

test('in an endless world both hands can hold a rope at once and the count still stays at the budget', () => {
  const { w, a } = room('endless'); cmd(w, 0, { line: -1 }); step(w); cmd(w, 0, { line: 2, aim: [0, Math.SQRT1_2, -Math.SQRT1_2] }); step(w);
  assert.ok(a.line && a.line2, 'two ropes out'); assert.equal(a.lines, LINE.budget);
});

test('in a normal world the third rope of a flight is denied as before', () => {
  for (const lines of [undefined, true]) { const { w, a } = room(lines); assert.equal(w.lines, true); assert.equal(endlessLines(w), false);
    const { fired, denies } = volley(w, a, 3); assert.equal(fired, LINE.budget); assert.equal(a.lines, 0); assert.deepEqual(denies, ['No ropes left: touch something']); }
});

test('a world made with lines false still has no ropes, and any other value falls back to ropes with a budget', () => {
  const { w, a } = room(false); assert.equal(w.lines, false); assert.equal(endlessLines(w), false); const { fired, denies } = volley(w, a, 2); assert.equal(fired, 0); assert.ok(denies.every(d => /No ropes in this battle/.test(d)) && denies.length);
  for (const odd of ['Endless', 'yes', 1, 0, null, {}]) { const o = createWorld({ battle: 'tdm', pilots: 0, seed: 1, lines: odd }); assert.equal(o.lines, true, `${JSON.stringify(odd)}`); }
});

test('a frozen arm stops a rope in an endless world as in any other', () => {
  const { w, a } = room('endless'); a.fr.arms = true; assert.equal(canLine(a), false); const { fired } = volley(w, a, 2); assert.equal(fired, 0);
});

test('an endless room with gravity spends gas on a rope and leaves the count alone, as a normal one does', () => {
  for (const lines of ['endless', true]) { const { w, a } = room(lines, { gravity: 5 }); a.pos.set(0, 0, -30); const gas = a.gas; cmd(w, 0, { line: 1 }); step(w);
    assert.ok(a.line, `a rope with lines ${lines}`); assert.ok(a.gas < gas, 'the rope cost gas'); assert.equal(a.lines, LINE.budget); }
});

test('a mirror made from an endless room\'s config is endless, through the JSON it crosses the wire as', () => {
  const { w, a } = room('endless'); const config = JSON.parse(JSON.stringify(worldConfig(w))); assert.equal(config.lines, 'endless');
  const m = createMirror(config); assert.equal(m.lines, 'endless'); assert.ok(endlessLines(m));
  volley(w, a, 3); cmd(w, 0, { line: 1 }); step(w); applySnapshot(m, JSON.parse(JSON.stringify(encodeSnapshot(w))), 0);
  assert.equal(m.soldiers[a.id].lines, LINE.budget, 'the mirror shows a full count'); assert.ok(m.soldiers[a.id].line, 'and the fourth rope');
  assert.equal(createMirror(JSON.parse(JSON.stringify(worldConfig(room(true).w)))).lines, true); assert.equal(createMirror(JSON.parse(JSON.stringify(worldConfig(room(false).w)))).lines, false);
  assert.ok(PROTOCOL >= 17);
});

test('an endless world replays to the same hash from its seed and command log', () => {
  const one = played({ lines: 'endless' }), two = played({ lines: 'endless' }); assert.equal(one.hash, two.hash); assert.ok(one.ropes > LINE.budget, `${one.ropes} ropes`);
  const flight = lines => { const { w, a } = room(lines); volley(w, a, 3); for (let i = 0; i < 60; i++) { cmd(w, 0, { line: 1 }); step(w); } return stateHash(w); };
  assert.equal(flight('endless'), flight('endless')); assert.notEqual(flight('endless'), flight(true), 'and a flight whose fourth rope pulls is not the normal one');
});

test('a normal world hashes after 600 ticks exactly as it did before endless ropes existed', () => {
  const p = played({}); assert.ok(p.ropes > 0, 'ropes were fired in it'); assert.equal(p.hash, '31036070'); assert.equal(played({ lines: true }).hash, '31036070'); // (taken again when a hand came to refuse a catch it could not hold (catchLoad): it was 298f5dda. taken again when a grip came to close on the drawn suit and slip under more than a hand holds (physics.holdStep): it was 57a59da7, and before the joint 57278a97) (Taken again when a thrown blade came to weigh 5 kg, BLADE.mass: it was 98e5bea2)
  // (taken again when a shot stopped by tucked legs came to shove their holder: it was 3aa63283. taken again when every shot came to kick the body it hits, constants.SHOT: the first was 17883317, the drill 0c3848f9)
  // (the bots' Sphere taken again when an octahedral star came to be held by its edges (physics.js: edgeCrawl, edgeGlue, #3): it was 87c70aad)
  const bots = createWorld({ battle: 0, pilots: 0, seed: 11 }); for (let i = 0; i < 600; i++) step(bots); assert.equal(stateHash(bots), '7aedf3ad'); // (taken again when weapons came loose (loose.js) and a frozen bot to stay out 60 s (BOT_RESPAWN.out): it was e35eb0a6; taken again when frozen arms stopped being an Out and took the weapons instead, combat.freezePart: it was 3cb8c45c; taken again when a frozen suit's turn came to be capped (SPIN.frozen) and a frozen bot to stay out 20 s (BOT_RESPAWN.out): it was 1265d612)
  const { w, a } = room(true); volley(w, a, 4); for (let i = 0; i < 592; i++) step(w); assert.equal(w.tick, 600); assert.equal(stateHash(w), '1248fd9d', 'a flight that ran out of ropes');
});
