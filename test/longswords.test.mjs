// The forest's swords: one number, GRAV.sword, is how far a blade reaches in a room with gravity, a normal 2.5 m as in a weightless room (BLADE.reach) unless it is tuned.
// The lengths are written here as numbers (2.5 m, 4 m), so changing either constant fails a test and has to be meant.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, bind, cutTarget, swordOf, whipOf, GRAV, GIANT, FOREST, ARC, EYE, R, V3 } from '../src/sim/index.js';
import { makeRecorder } from '../src/sandbox/record.js';
import { replay } from '../tools/bench-replay.mjs';
import { stillBots } from './helpers.mjs';

const SWORD = 2.5, BLADE_REACH = 2.5, WHIP_REACH = 4; // the forest's sword, a weightless blade, a weightless whip
const forest = () => stillBots(createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7 }));
const weightless = () => createWorld({ map: 'dojo', battle: 'duel', seats: [0], seed: 7, swing: true });
const yawQ = ([x, , z]) => { const y = Math.atan2(-x, -z); return [0, Math.sin(y / 2), 0, Math.cos(y / 2)]; };
const ticks = (w, n, cmd) => { const ev = []; for (let i = 0; i < n; i++) { const c = emptyCommand(); if (cmd) cmd(c, i); setCommand(w, 0, c); step(w); ev.push(...drainEvents(w)); } return ev; };
// the pilot and the other soldier hang in the air facing each other (gravity pulls both alike), the other's centre `d` metres from the pilot's grip, in the middle of the pilot's swing
function apart(w, d) {
  const s = w.pilots[0].soldier, e = w.soldiers.find(m => m.army.side !== s.army.side), y = w.gravity ? 40 : 0;
  for (const m of [s, e]) { m.vel.set(0, 0, 0); m.spin.set(0, 0, 0); m.grab = false; m.contact = null; m.dormant = false; m.blade = true; m.hand = 'blade'; }
  e.ai.think = 1e9; // (a weightless bot would fight back; this one only stands there)
  s.pos.set(0, y, 0); e.pos.set(0, y, -d); // (the two grips are at the same height, so the other's centre is d from the pilot's grip)
  return { s, e };
}
const lands = (w, e) => ticks(w, 30, (c, i) => { c.aim = [0, 0, -1]; c.q = yawQ([0, 0, -1]); c.slash = i === 0; }).some(x => (x.type === 'cut' || x.type === 'glance') && x.id === e.id);

test('a forest sword is 2.5 m long, as a weightless one is, and a forest whip reaches as far as a weightless one', () => {
  assert.equal(swordOf(forest()), SWORD); assert.equal(swordOf(weightless()), BLADE_REACH);
  assert.equal(whipOf(weightless()), WHIP_REACH); assert.equal(whipOf(forest()), SWORD + WHIP_REACH - BLADE_REACH);
});

test('a forest swing and a weightless one both reach a body at 2.5 m and not beyond it', () => {
  for (const [mk, len] of [[forest, SWORD], [weightless, BLADE_REACH]]) {
    let w = mk(), { e } = apart(w, len + R - 0.3); assert.ok(lands(w, e), `${w.map}: just inside ${len} m`);
    w = mk(); ({ e } = apart(w, len + R + 0.3)); assert.ok(!lands(w, e), `${w.map}: just past ${len} m`);
  }
});

test('in the forest a sword reaches 2.5 m and no further, claws keep a weightless blade’s reach when the sword is tuned longer, and the whip reaches past the sword', () => {
  const w = forest(), { s, e } = apart(w, 0), aim = V3(0, 0, -1), at = gap => e.pos.copy(s.pos).addScaledVector(s.up, EYE).addScaledVector(aim, gap + R); bind(w);
  at(2); assert.equal(cutTarget(s, aim), e, 'a sword 2 m off');
  const was = GRAV.sword; GRAV.sword = 4; try { at(3); assert.equal(cutTarget(s, aim), e, 'a sword tuned to 4 m, 3 m off'); s.zombie = true; assert.equal(cutTarget(s, aim), null, 'claws do not: they keep a weightless blade’s reach'); s.zombie = false; } finally { GRAV.sword = was; }
  at(3.5); assert.equal(cutTarget(s, aim), null, 'a sword not 3.5 m off'); assert.equal(cutTarget(s, aim, true), e, 'a whip does');
});

test('two forest swords meet at their length: swung at each other from just under two blades apart they clash, from just over they do not', () => {
  const clash = d => { const w = forest(), { e } = apart(w, d), back = [0, 0, 1];
    e.ai.cmd.aim = back; e.ai.cmd.q = yawQ(back); e.ai.cmd.fire = true; // a bot in the forest does not think: its command is what it was given
    e.q.set(...yawQ(back)); e.aim.set(...back);
    return ticks(w, 30, (c, i) => { c.aim = [0, 0, -1]; c.q = yawQ([0, 0, -1]); c.fire = i === 0; if (i === 1) e.ai.cmd.fire = false; }).some(x => x.type === 'clash'); };
  assert.ok(clash(2 * SWORD - 0.6), 'within reach of each other'); assert.ok(!clash(2 * SWORD + 0.6), 'out of reach');
});

test('the giant’s weak spot can be cut from within the sword’s reach, and not from past its point', () => {
  const fury = GIANT.fury; GIANT.fury = 0; try { // (a calm giant: the cut at giantCut, the build of old)
  const cut = back => { const w = forest(), s = w.pilots[0].soldier, g = w.giants[0], [fx, fz] = g.face, far = GIANT.torso[2] / 2 + back; for (const h of w.giants) h.still = true;
    s.pos.set(g.pos.x - fx * far, FOREST.floor + GIANT.weakUp - (EYE - ARC.drop) + 0.1, g.pos.z - fz * far); s.vel.set(0, 0, 0); s.grab = false; s.contact = null;
    const ev = ticks(w, 30, (c, i) => { c.aim = [fx, 0, fz]; c.q = yawQ([fx, 0, fz]); c.fire = i === 0; }); return ev.find(x => x.type === 'giantDown' || (x.type === 'glance' && x.giant === 0)); };
  const near = cut(SWORD - 0.6); assert.ok(near && near.type === 'giantDown' && near.speed >= GRAV.giantCut, JSON.stringify(near));
  assert.equal(cut(SWORD + 0.2), undefined, 'past the point: nothing');
  } finally { GIANT.fury = fury; }
});

test('a sword length set in the middle of a recorded forest fight is replayed on its tick: the swing that reached only with it reaches again, and without it the replay diverges', () => {
  const w = createWorld({ map: 'forest', battle: 'duel', seats: [0], seed: 7 }), rec = makeRecorder(w, { hash: stateHash }), was = GRAV.sword; let e;
  const tick = c => { setCommand(w, 0, c || emptyCommand()); rec.before(w); step(w); rec.after(w); };
  rec.outside(() => { ({ e } = apart(w, 6)); stillBots(w); }); // 6 m off: out of a 2.5 m sword's reach, inside a 6 m one's
  try {
    for (let i = 0; i < 150; i++) {
      if (i === 30) { GRAV.sword = 6; rec.table('GRAV.sword', 6); } // what "bench set sword=6" does in the page
      tick({ ...emptyCommand(), aim: [0, 0, -1], q: yawQ([0, 0, -1]), slash: i === 40 });
    }
  } finally { GRAV.sword = was; }
  const data = JSON.parse(JSON.stringify(rec.done())), r = replay(data);
  assert.ok(Object.values(e.fr).some(Boolean) || e.staggerT > 0, 'it reached in the recording (a standing swing on the chest makes it reel: STRIKE)'); assert.equal(r.ok, true, `diverged at ${r.diverged}`); assert.ok(r.tuned.includes('GRAV.sword 6'));
  assert.ok(r.events.some(x => (x.type === 'cut' || x.type === 'glance') && x.id === e.id && x.tick > 40), 'and in the replay'); assert.equal(GRAV.sword, SWORD, 'the rules’ own length is back after it');
  for (const s of data.steps) if (s) delete s.t; assert.equal(replay(data).ok, false, 'without the set it is another fight');
});
