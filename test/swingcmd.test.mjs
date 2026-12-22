// The swing as a citizen of the rules and the wire: on for one world (createWorld's `swing`), the one swing, and a blade in the air carried in the snapshot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step as step1, setCommand, sanitizeCommand, emptyCommand, drainEvents, stateHash, bind, bladePose, swordOf, TUNE, ARC } from '../src/sim/index.js';
import { pastWindup } from './helpers.mjs';
// the sweep is timed from the blade leaving: a press steps on through its wind-up
const step = pastWindup(step1);
import { createMirror, applySnapshot, encodeSnapshot, worldConfig, STRIDE } from '../src/net/protocol.js';

// two suits with blades out in the middle of the cube: `a` is the seat, looking down -z at `b`, who has no mind of its own
function duel(o = {}, gap = 2.6) {
  const w = createWorld({ map: 'steel', battle: 'duel', seats: [0], ...o }); bind(w);
  const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1);
  a.pos.set(0, 30, 0); b.pos.set(0, 30, -gap); for (const s of [a, b]) { s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.hand = 'blade'; }
  b.ai.think = 1e9; b.ai.cmd.q = [0, 0, 0, 1]; b.ai.cmd.aim = [0, 0, 1]; return { w, a, b };
}
const cmd = (w, extra) => setCommand(w, 0, Object.assign(emptyCommand(), { aim: [0, 0, -1], q: [0, 1, 0, 0] }, extra));
// press, step once, and give back the slash that came of it
const press = (w, extra) => { cmd(w, { slash: true, ...extra }); step(w); return drainEvents(w).find(e => e.type === 'slash'); };
const rest = (w, ticks) => { for (let i = 0; i < ticks; i++) { cmd(w); step(w); } drainEvents(w); };
// what a client holds after one snapshot of `w`, as it came over the wire
const mirrored = w => { const snap = JSON.parse(JSON.stringify(encodeSnapshot(w))), m = createMirror(JSON.parse(JSON.stringify(worldConfig(w)))); applySnapshot(m, snap, 0); return { m, snap }; };

test('a world made with the swing swings, while a world made without it, stepped beside it, cuts at once', () => {
  assert.equal(TUNE.swing, 0); const on = duel({ swing: true }, 1.8), off = duel(); off.a.vel.set(4, 0, 0); // passing: weightless, a cut from a standstill only reels
  cmd(on.w, { slash: true }); cmd(off.w, { slash: true }); step(on.w); step(off.w);
  assert.ok(on.a.arc, 'a blade is in the air'); assert.ok(!drainEvents(on.w).some(e => e.type === 'cut'), 'and has not landed');
  assert.ok(drainEvents(off.w).some(e => e.type === 'cut' && e.id === off.b.id), 'the other world cut on the press'); assert.equal(off.a.arc, null);
  for (let i = 0; i < ARC.wind + ARC.ticks; i++) { step(on.w); step(off.w); }
  assert.ok(drainEvents(on.w).some(e => (e.type === 'cut' || e.type === 'glance') && e.id === on.b.id), 'the swing landed later'); // (from a standstill it reels the body and freezes nothing: ARC.fly)
});

test('a command that still carries a style, as an old recording does, is sanitised to one without it', () => {
  for (const style of [1, 2, 3, 'strong']) assert.equal('style' in sanitizeCommand({ style }), false, String(style));
});

test('every swing is the one swing: its ticks, its angle and its weight are ARC\'s', () => {
  const { w, a } = duel({ swing: true }, 20), e = press(w); assert.equal(e.ticks, ARC.ticks); assert.equal(e.angle, ARC.angle); assert.equal(e.style, undefined);
  assert.equal(a.arc.ticks, ARC.ticks); assert.equal(a.arc.wt, ARC.weight); assert.ok(Math.abs(a.arc.ang - ARC.angle * Math.PI / 180) < 1e-12);
});

test('a snapshot of a soldier in the middle of a swing, unpacked into a mirror, gives the blade the pose it has in the world', () => {
  const { w, a } = duel({ swing: true }, 20); press(w, { move: [0.6, 0.8] }); rest(w, ARC.wind + 2);
  const { m } = mirrored(w), s = m.soldiers[a.id]; assert.equal(m.swing, true); assert.equal(m.tick, w.tick);
  for (const tick of [null, w.tick, w.tick + 2.5, w.tick + 99]) { const here = bladePose(a, swordOf(w), tick), there = bladePose(s, swordOf(m), tick);
    assert.ok(here.grip.distanceTo(there.grip) < 0.01 && here.tip.distanceTo(there.tip) < 0.01, `at ${tick}: ${here.tip.toArray()} and ${there.tip.toArray()}`); }
  assert.equal(s.arc.ticks, ARC.ticks); assert.equal(s.arc.th0, a.arc.th0);
});

test('a soldier who is not swinging adds nothing to the snapshot', () => {
  const { w, a } = duel({ swing: true }, 20); cmd(w); step(w);
  const { m, snap } = mirrored(w); assert.equal(snap.arcs, undefined); assert.equal(snap.s.length, w.soldiers.length * STRIDE);
  assert.equal(bladePose(m.soldiers[a.id], swordOf(m)), null);
  press(w); assert.equal(encodeSnapshot(w).arcs.length, 1, 'one row for the one blade in the air');
  rest(w, 90); assert.equal(mirrored(w).m.soldiers[a.id].arc, null, 'and none when it is over');
});

test('the state hash tells a world with the swing from one without, and a blade in the air from none', () => {
  const plain = stateHash(duel().w); assert.notEqual(stateHash(duel({ swing: true }).w), plain);
  const { w, a } = duel({ swing: true }, 20); press(w); const mid = stateHash(w); a.arc.th += 0.1; assert.notEqual(stateHash(w), mid); a.arc = null; assert.notEqual(stateHash(w), mid);
});

test('a world made with the swing replays to the same state from the same seed and commands', () => {
  const play = () => { const { w } = duel({ swing: true, seed: 5 }, 3); for (let i = 0; i < 120; i++) { cmd(w, { slash: i % 25 === 0, move: [i % 2 ? 1 : -1, 0] }); step(w); } return stateHash(w); };
  assert.equal(play(), play());
});

test('a world is the same world whether or not an old style rides on the commands', () => {
  const plain = duel({ swing: true }), styled = duel({ swing: true });
  for (let i = 0; i < 30; i++) { cmd(plain.w, { slash: i === 0 }); cmd(styled.w, { slash: i === 0, style: 3 }); step(plain.w); step(styled.w); }
  assert.equal(styled.a.style, undefined); assert.equal(stateHash(styled.w), stateHash(plain.w));
});

test('a mirror keeps a blade sweeping between two snapshots', async () => {
  const { advanceMirror } = await import('../src/net/protocol.js');
  const { w, a } = duel({ swing: true }, 8); press(w); rest(w, 3); const { m } = mirrored(w), s = m.soldiers[a.id], th = s.arc.th;
  advanceMirror(m, 0.05); assert.ok(s.arc.th > th, 'further round three ticks on'); assert.ok(s.arc.th <= s.arc.ang);
});
