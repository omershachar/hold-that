// The weapons crate on the HUD (src/client/cratepick.js): the chip's state through a freeze, the thaw and a rearm, and what it offers beside the crate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, freezePart, bind, crateAt, GATE_Z, ARMS, R } from '../src/sim/index.js';
import { armsState } from '../src/client/cratepick.js';
import { run } from './helpers.mjs';

const hold = (w, seconds, extra = {}) => run(w, seconds, () => setCommand(w, 0, { ...emptyCommand(), ...extra }));
function duel(map = 'steel') { const w = createWorld({ battle: 'duel', seats: [0], seed: 3, map }); bind(w); const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1); b.ai.think = 1e9; b.pos.set(30, 30, 0); return { w, a, b }; }
const toCrate = (w, a) => { const c = crateAt(w, 0); a.pos.set(c.x + 1, c.y, GATE_Z[0] - (R + 0.05)); a.vel.set(0, 0, 0); hold(w, 0.2, { grab: true }); };

test('the chip counts the frozen arms down to the thaw, then says nothing until he is beside his crate', () => {
  const { w, a, b } = duel(); assert.equal(armsState(w, a), null, 'armed: nothing to say');
  freezePart(a, 'arms', b); hold(w, 1); const f = armsState(w, a); assert.equal(f.kind, 'frozen'); assert.ok(Math.abs(f.left - (ARMS.thaw - 1)) < 0.05, `${f.left}`);
  assert.equal(armsState(w, { ...a, armsT0: undefined, fr: a.fr, arms: a.arms }, w.time - 2).left.toFixed(1), (ARMS.thaw - 2).toFixed(1), 'a mirror counts from when it saw the freeze');
  hold(w, ARMS.thaw); assert.equal(armsState(w, a), null, 'hands free: no banner');
  toCrate(w, a); assert.deepEqual(armsState(w, a), { kind: 'crate' });
  setCommand(w, 0, { ...emptyCommand(), use: true }); step(w); assert.equal(armsState(w, a), null); assert.equal(a.hand, 'gun');
});

test('beside the crate the chip offers nothing to a suit that has everything, and a suit short of one weapon its weapons back; in a room with gravity there is no chip', () => {
  const { w, a } = duel(); toCrate(w, a); assert.equal(armsState(w, a), null); a.blade = false; assert.deepEqual(armsState(w, a), { kind: 'crate' });
  const m = createWorld({ battle: 'duel', seats: [0], seed: 3, map: 'steel', ammo: 2 }); bind(m); const c = m.pilots[0].soldier; m.soldiers.find(s => s.army.side === 1).ai.think = 1e9; toCrate(m, c); assert.equal(armsState(m, c), null);
  c.am.gun.in = 3; assert.deepEqual(armsState(m, c), { kind: 'rounds' }, 'every weapon there and rounds gone: it offers rounds, not weapons'); c.blade = false; assert.deepEqual(armsState(m, c), { kind: 'crate' });
  const g = duel('forest'); g.a.blade = false; assert.equal(armsState(g.w, g.a), null);
});

test('an agent is told its arms are frozen, then that both hands are free, where its crate is, and its use rearms it there', async () => {
  const { AgentView, observe } = await import('../src/agent/agent.js');
  const { w, a, b } = duel(), v = new AgentView(); v.faceRoom(0); freezePart(a, 'arms', b);
  assert.equal(observe(w, 0, v).you.state, 'arms frozen'); hold(w, ARMS.thaw + 0.1); toCrate(w, a);
  const you = observe(w, 0, v).you; assert.equal(you.state, 'active'); assert.equal(you.in_hand, 'nothing: both hands free'); assert.equal(you.crate.in_reach, true);
  v.edges.use = true; setCommand(w, 0, v.command(w, 0)); step(w); assert.equal(a.hand, 'gun'); assert.equal(observe(w, 0, v).you.state, 'active');
});
