// The strike cue (src/client/strikecue.js): the crosshair lights when a swing started now could decide, as the graded strike reads it (STRIKE), and for a giant's nape as napeNeed does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, STRIKE, STYLES, stylesOf, GRAV, EYE, ARC, swordOf, arcAngle, STEP } from '../src/sim/index.js';
import { stillBots } from './helpers.mjs';
import { strikeCue, pointSpeed, sweepSpeed, sweepTicks } from '../src/client/strikecue.js';

// the pilot hangs at height looking down -Z; the foe hangs `d` metres ahead. Both still unless given a velocity; the giants are laid down out of the way
function stage(vel = [0, 0, 0], d = 2.5, style = 'medium') {
  const w = stillBots(createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7 })), s = w.pilots[0].soldier, e = w.soldiers.find(m => m.army.side !== s.army.side);
  for (const g of w.giants || []) g.down = true;
  for (const m of [s, e]) { m.vel.set(0, 0, 0); m.blade = true; m.hand = 'blade'; m.dormant = false; m.contact = null; } // (hanging: nothing underfoot, or the spawn's footing would read as both on their feet)
  s.style = style; s.pos.set(0, 40, 0); s.aim.set(0, 0, -1); e.pos.set(0, 40, -d); s.vel.set(...vel);
  return { w, s, e };
}

test('the cue stays dark standing still in reach of a foe, and lights flying in on one fast enough, at the strike\'s own numbers, the light blade only where its bite reaches decide', () => {
  const still = stage(); let c = strikeCue(still.w, still.s); assert.equal(c.kind, 'foe'); assert.equal(c.on, false, 'standing: no flight behind it');
  const fast = stage([0, 0, -(STRIKE.fly + 1)]); c = strikeCue(fast.w, fast.s); assert.equal(c.on, true, JSON.stringify({ close: c.close, bite: c.bite }));
  const med = stylesOf(fast.w).medium; assert.ok(Math.abs(c.bite - (sweepSpeed(med, swordOf(fast.w)) + STRIKE.fly + 1) * med.weight) < 1e-9, 'the swing at the point at its fastest plus the flight, times the style\'s weight (the room\'s own styles: stylesOf)');
  const slow = stage([0, 0, -(STRIKE.fly - 1)]); assert.equal(strikeCue(slow.w, slow.s).on, false, 'just under fly');
  const leaving = stage([0, 0, 20]); assert.equal(strikeCue(leaving.w, leaving.s).on, false, 'flying away from it counts for nothing');
  const fastStyle = stage([0, 0, -(STRIKE.fly + 1)], 2.5, 'fast'), lb = strikeCue(fastStyle.w, fastStyle.s); assert.equal(lb.on, lb.bite >= STRIKE.decide, `the light blade's bite ${lb.bite} against decide`);
});

test('the cue reads the snappy swing at its fastest tick, as the rules turn it: about twice its mean, at the wind-up and half the sweep after the press', () => {
  const w = createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7 }), len = swordOf(w);
  for (const st of Object.values(stylesOf(w))) {
    const a = { ticks: st.ticks, ang: st.angle * Math.PI / 180, pk: st.peak, w: st.wind, bk: st.back * Math.PI / 180 }, e = st.wind + Math.round(st.ticks / 2); // the tick that ends at the look
    const top = Math.max(arcAngle(a, e) - arcAngle(a, e - 1), arcAngle(a, e + 1) - arcAngle(a, e)) / STEP * len;
    assert.ok(Math.abs(sweepSpeed(st, len) - top) < 1e-9, `${st.angle}: ${sweepSpeed(st, len)} against ${top}`);
    assert.ok(sweepSpeed(st, len) > 1.8 * pointSpeed(st, len), 'well over the mean');
    assert.ok(Math.abs(sweepTicks(st) - (st.wind + st.ticks / 2)) <= 0.5, `${sweepTicks(st)} ticks to the look`);
  }
});

test('the cue sees nothing behind the look, out of reach, or in a room with no gravity', () => {
  const far = stage([0, 0, -20], 30); assert.equal(strikeCue(far.w, far.s).kind, null);
  const behind = stage([0, 0, -20]); behind.e.pos.set(0, 40, 2.5); assert.equal(strikeCue(behind.w, behind.s).kind, null);
  const zero = stage([0, 0, -20]); zero.w.gravity = 0; assert.equal(strikeCue(zero.w, zero.s).on, false);
});

test('a giant\'s nape in reach lights the cue diving in on it, and not from ten metres back', () => {
  const { w, s, e } = stage(); e.pos.set(500, 40, 500); const g = w.giants[0]; assert.ok(g, 'the forest has giants'); g.down = false;
  const b = g.weak; s.pos.set((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, b.max.z + 1.5); s.aim.set(0, 0, -1);
  s.vel.set(0, -20, 0); const c = strikeCue(w, s); assert.equal(c.kind, 'nape'); assert.equal(c.on, true, JSON.stringify({ bite: c.bite, need: c.need })); assert.ok(c.need >= GRAV.giantCut);
  s.pos.z += 10; assert.equal(strikeCue(w, s).kind, null, 'ten metres back it is out of reach');
});

test('in front of a giant the cue never lights for its nape, since the rules only cut it from behind the middle of its body', () => {
  const { w, s, e } = stage(); e.pos.set(500, 40, 500); const g = w.giants[0]; g.down = false; const b = g.weak, my = (b.min.y + b.max.y) / 2;
  s.pos.set(g.pos.x + g.face[0] * 3, my, g.pos.z + g.face[1] * 3); s.aim.set(-g.face[0], 0, -g.face[1]); s.vel.set(-g.face[0] * 20, -5, -g.face[1] * 20);
  assert.notEqual(strikeCue(w, s).kind, 'nape');
});

// against the rules themselves: the pilot hangs at 40 m looking down -Z, flying at `vel`; the foe hangs still at [x, z] at the grip's height (as test/strike.test.mjs stages it).
// The cue is read, then one swing is pressed through a command and the world stepped: what it did is the rules' answer
function pressed(vel, [x, z], prep = () => {}) {
  const w = stillBots(createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7 })), s = w.pilots[0].soldier, e = w.soldiers.find(m => m.army.side !== s.army.side);
  for (const g of w.giants || []) g.down = true;
  for (const m of [s, e]) { m.vel.set(0, 0, 0); m.spin.set(0, 0, 0); m.grab = false; m.contact = null; m.dormant = false; m.blade = true; m.hand = 'blade'; m.guard = false; }
  e.ai.think = 1e9; s.pos.set(0, 40, 0); s.aim.set(0, 0, -1); e.pos.set(x, 40 + EYE - ARC.drop, z); s.vel.set(...vel); prep(s);
  const lit = strikeCue(w, s).on, ev = [];
  for (let i = 0; i < 30; i++) { const c = emptyCommand(); c.aim = [0, 0, -1]; c.q = [0, 0, 0, 1]; c.slash = i === 0; c.style = 2; setCommand(w, 0, c); step(w); ev.push(...drainEvents(w)); }
  return { lit, decided: ev.some(x => x.type === 'cut' && x.id === e.id && x.whip) };
}

test('the rules agree with the cue: lit flying past a foe, the swing pressed then decides; dark standing, or in the wait after a swing, it does not', () => {
  const fly = pressed([-20, 0, 0], [-3, -2]); assert.deepEqual(fly, { lit: true, decided: true });
  const still = pressed([0, 0, 0], [0, -1.8]); assert.deepEqual(still, { lit: false, decided: false });
  const wait = pressed([-20, 0, 0], [-3, -2], s => { s.slashCd = 1; }); assert.deepEqual(wait, { lit: false, decided: false }, 'a press in the wait starts nothing');
});
