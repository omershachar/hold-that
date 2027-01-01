// The Sphere, and every other arena, inside a giant building of the Open City (src/sim/halls.js): in by its gate, no weight inside, out by either gate, and all of it one recording
import test from 'node:test';
import assert from 'node:assert/strict';
import { step, setCommand, stateHash, drainEvents, OPEN, openLayout, shownWorld, rootWorld, V3 } from '../src/sim/index.js';
import { playScene, recordScene, replayScene, SCENE } from '../src/sim/scenes.js';

const S = OPEN.halls[0], MAP_HALF = { sphere: 60, steel: 60, hull: 90, deep: 110 };
const face = z => ({ aim: [0, 0, z], q: z < 0 ? [0, 0, 0, 1] : [0, 1, 0, 0] });
const begin = () => { const w = playScene('open-sphere', [], { tick: 90 }); drainEvents(w); return w; };
const walkIn = (w, to = 1) => { let n = 0; while (!w.inner && n++ < 1200) { setCommand(w, 0, { ...face(to), move: [0, 1] }); step(w); } return n; };

test('he walks in at the gate and is in the Sphere with no weight, his speed and his look with him', () => {
  const w = begin(), me = w.pilots[0].soldier; walkIn(w); const I = w.inner; assert.ok(I, 'never got in'); assert.equal(shownWorld(w), I); assert.equal(rootWorld(I), w);
  const s = I.pilots[0].soldier; assert.equal(I.map, 'sphere'); assert.equal(I.gravity, 0); assert.ok(w.gravity > 0); assert.ok(s.pos.z > 60 && s.pos.z < 63, 'at ' + s.pos.z); assert.ok(s.aim.z < -0.9 && s.vel.z < -5, 'not on his way in');
  const y = s.pos.y; for (let i = 0; i < 60; i++) { setCommand(w, 0, face(-1)); step(w); } assert.ok(Math.abs(s.pos.y - y) < 1, 'he fell'); assert.ok(s.pos.z < 58, 'he did not drift into the room'); assert.ok(I.soldiers.length > 2, 'nobody to fight'); assert.ok(me.pos.z < S.at[1]);
});
test('the city stands still while he is inside, and he comes out of the door he leaves by, on his feet', () => {
  for (const side of [1, -1]) {
    const w = begin(), me = w.pilots[0].soldier; walkIn(w); const s = w.inner.pilots[0].soldier, t = w.time, tick = w.tick, people = w.soldiers.filter(o => o !== me).map(o => o.pos.clone());
    for (let i = 0; i < 90; i++) { setCommand(w, 0, face(-1)); step(w); } assert.equal(w.time, t); assert.equal(w.tick, tick + 90); w.soldiers.filter(o => o !== me).forEach((o, i) => assert.ok(o.pos.equals(people[i])));
    s.pos.set(0, 0, side * 59); s.vel.set(0, 0, side * 9); for (let i = 0; i < 60 && w.inner; i++) { setCommand(w, 0, face(side)); step(w); } assert.equal(w.inner, null, 'still inside');
    const out = side > 0 ? -1 : 1; assert.ok((me.pos.z - S.at[1]) * out > 63, 'the wrong door'); assert.ok(me.vel.z * out > 5, 'his speed was lost'); for (let i = 0; i < 90; i++) { setCommand(w, 0, { ...face(out), move: [0, 1] }); step(w); }
    assert.equal(w.inner, null, 'he went back in by himself'); assert.ok(me.pos.y < OPEN.floor + 1.5, 'he is not on the ground'); assert.ok((me.pos.z - S.at[1]) * out > 72, 'he did not walk out');
  }
});
test('the room he left is the same room when he comes back', () => { const w = begin(); walkIn(w); const I = w.inner, s = I.pilots[0].soldier; s.pos.set(0, 0, 61); s.vel.set(0, 0, 9); while (w.inner) { setCommand(w, 0, face(1)); step(w); } const t = I.time; for (let i = 0; i < 30; i++) { setCommand(w, 0, face(-1)); step(w); } assert.equal(I.time, t); walkIn(w); assert.equal(w.inner, I); });
test('a recording of the city plays back what was played inside', () => {
  const log = [{ t: 90, p: 0, c: { ...face(1), move: [0, 1] } }, { t: 560, p: 0, c: { ...face(-1), kick: 1, fire: true } }, { t: 700, p: 0, c: { ...face(-1), line: 1 } }], { rec, w } = recordScene('open-sphere', log, { tick: 1100 }); assert.ok(w.inner, 'he was never inside'); const again = replayScene(rec); assert.ok(again.ok, 'parted at ' + again.diverged);
  const other = playScene('open-sphere', log.slice(0, 1), { tick: 1100 }); assert.notEqual(stateHash(other), stateHash(w), 'the hash does not see the room');
});
test('a trigger held down inside is recorded once and plays back as it was held', () => {
  const w = begin(); walkIn(w); const held = () => ({ ...face(-1), move: [0, 0], fire: true }); setCommand(w, 0, held()); step(w); for (let i = 0; i < 20; i++) { setCommand(w, 0, held()); step(w); } assert.equal(w.pilots[0].cmd.fire, w.inner.pilots[0].cmd.fire); assert.equal(w.pilots[0].cmd.fire, false, 'the city still shows a press the room has used');
});
test('he comes out with frozen legs still frozen, clear of the door\'s sides, with no rope left on him, and never holding a sword he threw away', () => {
  const w = begin(); walkIn(w); const I = w.inner, s = I.pilots[0].soldier, me = w.pilots[0].soldier, o = I.soldiers.find(x => x !== s); s.pos.set(4.4, 0, 60.5); s.vel.set(0, 0, 9); s.fr.legs = true; s.hitT = I.time; s.blade = false; s.hand = 'gun';
  while (w.inner) { setCommand(w, 0, face(1)); step(w); } assert.ok(me.fr.legs); assert.ok(Math.abs(me.pos.x - S.at[0]) < 3); assert.equal(me.hand, 'blade'); me.fr.legs = false; for (let i = 0; i < 20; i++) { setCommand(w, 0, face(-1)); step(w); } walkIn(w); assert.equal(w.inner, I); assert.ok(o); assert.equal(s.hand, 'gun'); assert.ok(!s.fr.legs);
});
test('the building changes nothing else in the city, and stands inside it', () => { const a = openLayout(11).boxes, b = openLayout(11, true).boxes, key = x => x.join(), had = new Set(a.map(key)), added = b.filter(x => !had.has(key(x))); assert.ok(added.length && added.every(x => /^(hall|hill)/.test(x[6]))); for (const x of added) assert.ok(x[1] + x[4] / 2 <= 75 && Math.abs(x[0]) + x[3] / 2 <= 416); assert.ok(SCENE.opencity.world.halls); });
test('every building is walked into from its own moment, over clear ground, and flown out of by both doors', () => {
  for (const [k, B] of OPEN.halls.entries()) for (const side of k ? [1, -1] : [1]) {
    const w = playScene('open-' + B.map, [], { tick: 90 }), me = w.pilots[0].soldier, to = me.pos.z < B.at[1] ? 1 : -1; drainEvents(w); walkIn(w, to); const I = w.inner; assert.ok(I, B.map + ': never got in'); assert.equal(I.map, B.map); assert.equal(I.gravity, 0);
    const s = I.pilots[0].soldier, h = MAP_HALF[B.map]; assert.ok(s.pos.z > h && s.pos.z < h + 3 && s.vel.z < -5 && s.aim.z < -0.9, `${B.map}: not in by his own side's gate, at ${s.pos.z}`); s.pos.set(0, 0, side * (h - 1)); s.vel.set(0, 0, side * 9); for (let i = 0; i < 60 && w.inner; i++) { setCommand(w, 0, face(side)); step(w); }
    assert.equal(w.inner, null, B.map + ': still inside'); const out = B.front ? side : -side; for (let i = 0; i < 240; i++) { setCommand(w, 0, { ...face(out), move: [0, 1] }); step(w); } assert.equal(w.inner, null); assert.ok((me.pos.z - B.at[1]) * out > B.side[1] + 12, `${B.map}: he did not walk away from the door`);
  }
});
test('no bough hangs where a building took its tree, and every tree stands on the ground or a hill', () => {
  const { boxes } = openLayout(11, true), meets = (a, b, m) => [0, 1, 2].every(i => Math.abs(a[i] - b[i]) <= (a[i + 3] + b[i + 3]) / 2 + m), of = p => boxes.filter(b => b[6] === p), trunks = of('trunk'), hills = of('hill');
  for (const b of of('bough')) assert.ok(trunks.some(t => meets(b, t, 0.1)), 'a bough in the air at ' + b.slice(0, 3)); for (const t of trunks) { const y = t[1] - t[4] / 2; assert.ok(y <= OPEN.floor + 0.1 || hills.some(h => meets([t[0], y, t[2], t[3], 0, t[5]], h, 0.1)), 'a tree in the air at ' + t.slice(0, 3)); }
});
