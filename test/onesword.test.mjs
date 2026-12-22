// One sword for everyone: every room has the dojo's blade, its length and its swing, and a cut from any of the eight ways lands the same.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stillBots, pastWindup } from './helpers.mjs';
import { createWorld, step as step1, setCommand, emptyCommand, drainEvents, bind, swordOf, BLADE, ARC } from '../src/sim/index.js';
// the sweep is timed from the blade leaving: a press steps on through its wind-up
const step = pastWindup(step1);

const ROOMS = ['sphere', 'forest', 'dojo'];
const WAYS = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
// a duel with the swing on: the seat at y, looking down -z at a foe 2 m off who does nothing, flying at him at twice ARC.fly (slower only reels: the dojo's rule)
function duel(map, y) {
  const w = stillBots(createWorld({ map, battle: 'duel', seats: [0], seed: 3, swing: true, giants: false })); bind(w);
  const a = w.pilots[0].soldier, b = w.soldiers.find(s => s.army.side === 1);
  a.pos.set(0, y, 0); b.pos.set(0, y, -2); for (const s of [a, b]) { s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.hand = 'blade'; s.blade = true; }
  b.ai.think = 1e9; b.ai.cmd.q = [0, 0, 0, 1]; b.ai.cmd.aim = [0, 0, 1]; a.vel.set(0, 0, -2 * ARC.fly); return { w, a, b };
}
const Y = { sphere: 0, forest: 40, dojo: 0 };

for (const map of ROOMS) test(`in the ${map} a swing from each of the eight ways (up, down, the sides and the diagonals) lands on a foe in front`, () => {
  for (const move of WAYS) {
    const { w, a, b } = duel(map, Y[map]); let cut = null;
    for (let i = 0; i < ARC.ticks + 4 && !cut; i++) { const c = emptyCommand(); Object.assign(c, { aim: [0, 0, -1], q: [0, 1, 0, 0], move, slash: i === 0 }); setCommand(w, 0, c); step(w); cut = drainEvents(w).find(e => e.type === 'cut' && e.by === a.id) || null; }
    assert.ok(cut && cut.id === b.id, `${map}, move ${move}: the cut landed`); assert.ok(Object.values(b.fr).some(Boolean), `${map}, move ${move}: it froze a part`);
  }
});

test('every room has one blade: the sword\'s length for the cut on the press, the long knife\'s where the swing is on, one in the hand and no second', () => {
  for (const map of ['sphere', 'steel', 'forest', 'wilds', 'dojo', 'lab']) {
    const w = createWorld({ map, battle: 'duel', seats: [0], seed: 5 });
    assert.equal(swordOf(w), w.swing ? BLADE.knife : BLADE.reach, map);    for (const s of w.soldiers) assert.ok(!('blade2' in s), `${map}: nobody carries a second sword`);
  }
});

test('a room with gravity issues one sword and fights with the swing', () => {
  const w = createWorld({ map: 'forest', battle: 'tdm', seats: [0], seed: 5 });
  assert.equal(w.arms, 'blades'); assert.equal(w.swing, true); assert.ok(!('twin' in w)); assert.ok(w.soldiers.every(s => s.blade && s.hand === 'blade'));
});
