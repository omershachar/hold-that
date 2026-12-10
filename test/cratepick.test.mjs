// The weapons crate on the HUD (src/client/cratepick.js): the chip's state through a freeze, the thaw and a rearm, and when the pick at the crate is open.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, freezePart, bind, crateAt, GATE_Z, ARMS, R, LOADOUTS } from '../src/sim/index.js';
import { PICK, pickAt, pickStep, pickName, pickOpen, armsState } from '../src/client/cratepick.js';
import { run } from './helpers.mjs';

const hold = (w, seconds, extra = {}) => run(w, seconds, () => setCommand(w, 0, { ...emptyCommand(), ...extra }));
function duel(map = 'steel') { const w = createWorld({ battle: 'duel', seats: [0], seed: 3, map }); bind(w); const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1); b.ai.think = 1e9; b.pos.set(30, 30, 0); return { w, a, b }; }
const toCrate = (w, a) => { const c = crateAt(w, 0); a.pos.set(c.x + 1, c.y, GATE_Z[0] - (R + 0.05)); a.vel.set(0, 0, 0); hold(w, 0.2, { grab: true }); };

test('the pick offers every loadout a suit can take, by name, and never the mixed deal', () => {
  assert.ok(PICK.length >= 5 && !PICK.includes('mixed')); for (const id of PICK) assert.equal(pickName(id), LOADOUTS[id].name);
  assert.equal(pickAt(1), PICK[0]); assert.equal(pickAt(PICK.length + 1), null);
  assert.equal(pickStep(0, -1), PICK.length - 1); assert.equal(pickStep(PICK.length - 1, 1), 0);
});

test('the chip counts the frozen arms down to the thaw, then says unarmed until a loadout is taken at the crate', () => {
  const { w, a, b } = duel(); assert.equal(armsState(w, a), null, 'armed: nothing to say');
  freezePart(a, 'arms', b); hold(w, 1); const f = armsState(w, a); assert.equal(f.kind, 'frozen'); assert.ok(Math.abs(f.left - (ARMS.thaw - 1)) < 0.05, `${f.left}`);
  assert.equal(armsState(w, { ...a, armsT0: undefined, fr: a.fr, arms: a.arms }, w.time - 2).left.toFixed(1), (ARMS.thaw - 2).toFixed(1), 'a mirror counts from when it saw the freeze');
  hold(w, ARMS.thaw); assert.deepEqual(armsState(w, a), { kind: 'bare', near: false });
  toCrate(w, a); assert.deepEqual(armsState(w, a), { kind: 'bare', near: true }); assert.ok(pickOpen(w, a, true)); assert.ok(!pickOpen(w, a, false), 'no Grab, no pick');
  setCommand(w, 0, { ...emptyCommand(), grab: true, take: pickAt(4) }); step(w); assert.equal(armsState(w, a), null); assert.equal(a.arms, pickAt(4));
});

test('the pick is shut with frozen arms, away from the crate, and in a room with gravity', () => {
  const { w, a, b } = duel(); toCrate(w, a); assert.ok(pickOpen(w, a, true), 'an armed suit may change his loadout there');
  freezePart(a, 'arms', b); assert.ok(!pickOpen(w, a, true)); a.pos.set(0, 0, 0); hold(w, ARMS.thaw + 0.1); assert.ok(!pickOpen(w, a, true));
  const g = duel('forest'); assert.ok(!pickOpen(g.w, g.a, true)); assert.equal(armsState(g.w, g.a), null);
});

test('an agent is told its arms are frozen, then that it is unarmed, where its crate is, and its take rearms it there', async () => {
  const { AgentView, observe } = await import('../src/agent/agent.js');
  const { w, a, b } = duel(), v = new AgentView(); v.faceRoom(0); freezePart(a, 'arms', b);
  assert.equal(observe(w, 0, v).you.state, 'arms frozen'); hold(w, ARMS.thaw + 0.1); toCrate(w, a);
  const you = observe(w, 0, v).you; assert.equal(you.state, 'unarmed: take a loadout at your crate'); assert.equal(you.crate.in_reach, true);
  v.grab = true; v.edges.take = 'sniper'; setCommand(w, 0, v.command(w, 0)); step(w); assert.equal(a.hand, 'm24'); assert.equal(observe(w, 0, v).you.state, 'active');
});
