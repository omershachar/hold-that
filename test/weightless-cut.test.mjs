// Weightless, a cut freezes a part only with a flight behind it (ARC.fly), or with a hand on the foe, which braces it as a flight does. One with neither, standing still in the air, only reels it: with the real swing and with the cut that lands at once (the default).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step as step1, setCommand, emptyCommand, drainEvents, bind, ARC, BLADE } from '../src/sim/index.js';
import { pastWindup } from './helpers.mjs';
// the sweep is timed from the blade leaving: a press steps on through its wind-up
const step = pastWindup(step1);

const frozen = s => Object.values(s.fr).some(Boolean);
const cmd = (w, extra) => { const c = emptyCommand(); Object.assign(c, { aim: [0, 0, -1], q: [0, 1, 0, 0] }, extra); setCommand(w, 0, c); };
// two suits with blades out in the middle of the steel cube, `a` the seat looking down -z at `b`, which does nothing
// the duels were staged for a 2.5 m sword: a body is put as far inside today's reach (BLADE.reach) as it was inside that one, along the line from the cutter
const closer = (a, b) => { const d = b.pos.clone().sub(a.pos), l = d.length(), k = 2.5 - BLADE.knife; if (l - k > 1.2) b.pos.copy(a.pos).addScaledVector(d, (l - k) / l); };
function duel(at, swing = true) {
  const w = createWorld({ map: 'steel', battle: 'duel', seats: [0], swing }); bind(w);
  const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1);
  a.pos.set(0, 30, 0); b.pos.set(...at); closer(a, b); for (const s of [a, b]) { s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.hand = 'blade'; }
  b.ai.think = 1e9; b.ai.cmd.q = [0, 0, 0, 1]; b.ai.cmd.aim = [0, 0, 1]; return { w, a, b };
}

test('a pilot who holds a foe with Grab and cuts him freezes the part the cut lands on, nothing reels, and the grip holds', () => {
  const { w, a, b } = duel([0, 30, -1.5]); cmd(w, { grab: true }); step(w); assert.equal(a.hold, b, 'the grip closed');
  let cut = null, staggers = 0; for (let i = 0; i < 40 && !cut; i++) { cmd(w, { grab: true, slash: i === 0 }); step(w); for (const e of drainEvents(w)) { if (e.type === 'cut' && e.id === b.id) cut = e; if (e.type === 'stagger') staggers++; } }
  assert.ok(cut && cut.froze, 'a part froze'); assert.ok(b.fr[cut.part]); assert.equal(staggers, 0); assert.equal(a.hold, b, 'still held');
});

test('a suit already reeling, cut by a pilot standing still, is only shoved', () => {
  // b off to the seat's sword side, as the swing's pivot is (the shoulder, ARC.side right of the body), so the blade meets it as squarely as it met a body ahead when the pivot was on the axis
  const { w, b } = duel([2 * ARC.side, 30, -2.6]); b.staggerT = w.time + 1; const until = b.staggerT; cmd(w, { slash: true }); let ev = [];
  for (let i = 0; i < ARC.ticks + 2; i++) { step(w); ev.push(...drainEvents(w)); }
  assert.ok(ev.some(e => e.type === 'glance' && e.id === b.id && e.speed >= ARC.weak), 'the blade bit'); assert.ok(!ev.some(e => e.type === 'stagger' || e.type === 'cut'));
  assert.equal(b.staggerT, until, 'the reel is not made longer'); assert.ok(!frozen(b)); assert.ok(b.vel.z < -0.5, 'shoved');
});

test('a cut made on a pass, closing at a typical bot pass of 4 m/s, still freezes the part it lands on', () => {
  const { w, a, b } = duel([0, 30, -3.5]); a.vel.set(0, 0, -4); cmd(w, { slash: true }); let cut = null;
  for (let i = 0; i < ARC.ticks + 2 && !cut; i++) { step(w); cut = drainEvents(w).find(e => e.type === 'cut' && e.id === b.id); }
  assert.ok(cut && cut.froze && !cut.whip, 'it froze a part'); assert.ok(b.fr[cut.part]);
});

/* the cut that lands at once, the default with the swing off (blade.js slash) */
test('with the swing off, a pilot who holds a foe with Grab and clicks freezes the part the cut lands on, nothing reels, and the grip holds', () => {
  const { w, a, b } = duel([0, 30, -1.5], false); cmd(w, { grab: true }); step(w); assert.equal(a.hold, b, 'the grip closed');
  cmd(w, { grab: true, slash: true }); step(w); const ev = drainEvents(w), cut = ev.find(e => e.type === 'cut' && e.id === b.id);
  assert.ok(cut && cut.froze, `a part froze: ${ev.map(e => e.type)}`); assert.ok(!ev.some(e => e.type === 'stagger')); assert.equal(a.hold, b, 'still held');
});

test('with the swing off, a cut made on a pass at 4 m/s still freezes the part it lands on', () => {
  const { w, a, b } = duel([0, 30, -2.4], false); a.vel.set(4, 0, 0); cmd(w, { slash: true }); step(w); const cut = drainEvents(w).find(e => e.type === 'cut' && e.id === b.id);
  assert.ok(cut && cut.froze && !cut.whip, 'it froze a part'); assert.ok(b.fr[cut.part]);
});
