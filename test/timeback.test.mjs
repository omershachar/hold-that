// Time running backwards (src/client/timeback.js): the battle he comes out in is the one it was at that second
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, stateHash, freezePart, isActive, bind } from '../src/sim/index.js';
import { LASTKILL, makeRecord, recordBegin, recordTick, recordEvents, recordBack, recordSnaps, replayWorld, ownConfig } from '../src/client/lastkill.js';
import { BACK, makeTale, tell, startBack, runBack, endBack, stillTrue } from '../src/client/timeback.js';
const cfg = { own: true, battle: 'tdm', diff: 1, seats: [0], seed: 11, map: 'steel' };
// as the page plays it: commands that change all the time, the story and the record kept, until he is hit and leaves his body
const game = (secs, hitAt) => {
  const w = createWorld(cfg), T = makeTale(cfg), R = makeRecord({ ...LASTKILL, keep: BACK.keep }), hashes = new Map(); recordBegin(R, w, ownConfig(w));
  const tick = (i, sbx) => { setCommand(w, 0, { ...emptyCommand(), aim: [Math.sin(i / 40), 0, -Math.cos(i / 40)], fire: i % 50 === 0, move: [0, i % 80 < 30 ? 1 : 0], grab: i % 90 > 60, sbx }); tell(T, w); step(w); recordEvents(R, drainEvents(w), w); recordTick(R, w); hashes.set(w.tick, stateHash(w)); };
  for (let i = 0; i < secs * 60; i++) tick(i, i === hitAt ? [{ op: 'set', id: w.pilots[0].soldier.id, ice: 'torso' }] : i === hitAt + 60 ? [{ op: 'ghost', into: null }] : i === hitAt + 90 ? [{ op: 'still', on: true }] : undefined);
  return { w, T, R, hashes, tick };
};
const back = (g, secs) => { const B = startBack(g.T, g.R, g.w, replayWorld(g.R, g.w.soldiers)); assert.ok(B); while (g.w.tick - B.t < secs * 60 && runBack(B, 1 / 60)); let r; while ((r = endBack(B)) === null); return { B, r }; };

test('a ghost who lets time run back past the hit is in his body again, in the very battle it was', () => {
  const g = game(12, 480), p = g.w.pilots[0]; assert.ok(p.ghost && g.w.still); const { r } = back(g, 5); assert.ok(r); assert.equal(stateHash(r.world), g.hashes.get(r.tick)); const q = r.world.pilots[0]; assert.ok(!q.ghost); assert.ok(isActive(q.soldier)); assert.ok(!r.world.still);
});
test('a little way back he is a ghost still, and the story goes on from there and can be run back again', () => {
  const g = game(12, 300), a = back(g, 2).r; assert.ok(a.world.pilots[0].ghost); assert.equal(stateHash(a.world), g.hashes.get(a.tick)); recordBack(g.R, a.tick); assert.ok(recordSnaps(g.R).every(s => s.tick <= a.tick)); assert.ok(g.R.count > 100);
  const h = new Map(), w = a.world; for (let i = 0; i < 300; i++) { setCommand(w, 0, { ...emptyCommand(), sbx: i === 5 ? [{ op: 'still', on: false }] : i > 20 && i < 60 ? [{ op: 'hand', id: 6, to: [0, 3, 0] }] : undefined }); tell(a.tale, w); step(w); drainEvents(w); recordTick(g.R, w); h.set(w.tick, stateHash(w)); }
  const b = back({ w, T: a.tale, R: g.R }, 3).r; assert.ok(b); assert.ok(b.tick > a.tick); assert.equal(stateHash(b.world), h.get(b.tick));
});
test('it goes no further back than the seconds kept, and a battle that was changed from outside is not passed off as the same', () => {
  const g = game(30, 1700), { B, r } = back(g, 99); assert.ok(g.w.tick - B.t > 20 * 60 && g.w.tick - B.t <= BACK.keep * 60 + 10); assert.ok(r);
  const f = game(12, 480); f.T.hashes[2][1] ^= 1; assert.equal(back(f, 1).r, false);
});
test('the picture on the way back is where they were', () => {
  const w = createWorld(cfg), T = makeTale(cfg), R = makeRecord({ ...LASTKILL, keep: BACK.keep }), at = []; recordBegin(R, w, ownConfig(w)); for (let i = 0; i < 600; i++) { setCommand(w, 0, emptyCommand()); tell(T, w); step(w); drainEvents(w); recordTick(R, w); at[w.tick] = w.soldiers.map(s => s.pos.toArray()); }
  const B = startBack(T, R, w, replayWorld(R, w.soldiers)); for (let n = 0; n < 300; n++) { runBack(B, 1 / 60); const t = Math.round(B.t); B.world.soldiers.forEach((s, i) => assert.ok(Math.hypot(...s.pos.toArray().map((v, k) => v - at[t][i][k])) < 1.5, `${t} ${i}`)); }
});
// the feed after time has run back (issue 88): what was written after the second he stops at is undone with it
test('the feed keeps only the lines written at or before the tick he stops at', () => {
  const lines = [{ tick: 100, t: 'a' }, { tick: 250, t: 'b' }, { tick: 300, t: 'c' }, { tick: 420, t: 'd' }];
  assert.deepEqual(stillTrue(lines, 300).map(l => l.t), ['a', 'b', 'c'], 'at the stop tick itself is still true');
  assert.deepEqual(stillTrue(lines, 99), [], 'back before every line: none left');
  assert.deepEqual(stillTrue(lines, 1000).map(l => l.t), ['a', 'b', 'c', 'd'], 'nothing undone: nothing dropped');
  assert.deepEqual(stillTrue([{ t: 'x' }], 5).map(l => l.t), ['x'], 'a line with no tick is kept');
});
