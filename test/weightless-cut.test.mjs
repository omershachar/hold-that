// Weightless, a cut freezes a part only with a flight behind it (ARC.fly). One with none, standing or holding the foe, only reels it: with the real swing and with the cut that lands at once (the default).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, ARC } from '../src/sim/index.js';

const frozen = s => Object.values(s.fr).some(Boolean);
const cmd = (w, extra) => { const c = emptyCommand(); Object.assign(c, { aim: [0, 0, -1], q: [0, 1, 0, 0] }, extra); setCommand(w, 0, c); };
// two suits with blades out in the middle of the steel cube, `a` the seat looking down -z at `b`, which does nothing
function duel(at, swing = true) {
  const w = createWorld({ map: 'steel', battle: 'duel', seats: [0], swing }); bind(w);
  const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1);
  a.pos.set(0, 30, 0); b.pos.set(...at); for (const s of [a, b]) { s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.hand = 'blade'; }
  b.ai.think = 1e9; b.ai.cmd.q = [0, 0, 0, 1]; b.ai.cmd.aim = [0, 0, 1]; return { w, a, b };
}

test('a pilot who holds a foe with Grab and cuts it again and again never freezes a part: it reels once, and is not reeled again while it reels', () => {
  const { w, a, b } = duel([0, 30, -1.5]); cmd(w, { grab: true }); step(w); assert.equal(a.hold, b, 'the grip closed');
  let bites = 0, staggers = 0, again = 0, late = 0;
  for (let i = 0; i < 150; i++) {
    const reeling = b.staggerT > w.time; cmd(w, { grab: true, slash: i % 2 === 0 }); step(w);
    for (const e of drainEvents(w)) { if (e.type === 'glance' && e.id === b.id && e.speed >= ARC.weak) { bites++; if (reeling) late++; } if (e.type === 'stagger' && e.id === b.id) { staggers++; if (reeling) again++; } if (e.type === 'cut' && e.id === b.id) assert.fail(`a cut froze the ${e.part}`); }
  }
  assert.equal(a.hold, null, 'the reel shoves the two apart harder than a hand holds (grip.test.mjs), and they leave too fast to be caught again'); assert.ok(bites >= 2 && late >= 1, `${bites} cuts bit, ${late} while it reeled`); assert.ok(!frozen(b), 'nothing frozen');
  assert.ok(staggers >= 1, 'it reeled'); assert.equal(again, 0, 'never while it already reeled');
});

test('a suit already reeling, cut by a pilot standing still, is only shoved', () => {
  const { w, b } = duel([0, 30, -2.6]); b.staggerT = w.time + 1; const until = b.staggerT; cmd(w, { slash: true }); let ev = [];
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
test('with the swing off, a pilot who holds a foe with Grab and clicks again and again never freezes a part: it reels, and the reel shoves it out of the grip', () => {
  const { w, a, b } = duel([0, 30, -1.5], false); cmd(w, { grab: true }); step(w); assert.equal(a.hold, b, 'the grip closed');
  let cuts = 0, staggers = 0, again = 0, late = 0;
  for (let i = 0; i < 150; i++) {
    const reeling = b.staggerT > w.time; cmd(w, { grab: true, slash: i % 2 === 0 }); step(w);
    for (const e of drainEvents(w)) { if (e.type === 'glance' && e.id === b.id) { cuts++; if (reeling) late++; } if (e.type === 'stagger' && e.id === b.id) { staggers++; if (reeling) again++; } if (e.type === 'cut' && e.id === b.id) assert.fail(`a cut froze the ${e.part}`); }
  }
  assert.equal(a.hold, null, 'the reel shoves the two apart harder than a hand holds (grip.test.mjs), and they leave too fast to be caught again'); assert.ok(cuts >= 2, `${cuts} cuts landed`); assert.ok(!frozen(b), 'nothing frozen');
  assert.ok(staggers >= 1, 'it reeled'); assert.equal(again, 0, 'never while it already reeled');
});

test('with the swing off, a cut made on a pass at 4 m/s still freezes the part it lands on', () => {
  const { w, a, b } = duel([0, 30, -2.4], false); a.vel.set(4, 0, 0); cmd(w, { slash: true }); step(w); const cut = drainEvents(w).find(e => e.type === 'cut' && e.id === b.id);
  assert.ok(cut && cut.froze && !cut.whip, 'it froze a part'); assert.ok(b.fr[cut.part]);
});
