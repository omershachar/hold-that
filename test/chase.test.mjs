// The chase (src/sim/chase.js): the police after one player in the Playground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, PLAY, CHASE } from '../src/sim/index.js';
import { playScene, recordScene, replayScene } from '../src/sim/scenes.js';
import { caseById } from '../src/sandbox/cases.js';

const scene = caseById('chase').scene, at = (p, seed = 1) => ({ ...scene, world: { ...scene.world, seed }, ops: { 60: [...scene.ops[60], { op: 'set', id: 0, at: p, vel: [0, 0, 0] }] } });
const until = (w, secs, done) => { const said = []; while (w.time < secs && !done(w)) { step(w); for (const e of drainEvents(w)) if (e.type === 'chase') said.push(e.what); } return said; };

test('somebody who stands still in the street is caught, and wakes up in the cell with nothing in his hands', () => {
  const w = playScene(at(PLAY.stops[0].at)), said = until(w, 90, w => w.chase.phase === 'jail'), me = w.pilots[0].soldier, J = PLAY.jail, story = said.filter(x => x !== 'cop' && x !== 'car');
  // a rod takes his sword first; only then do hands hold him; the car takes him
  assert.equal(story[0], 'shock'); assert.deepEqual(story.filter(x => x !== 'shock'), ['caught', 'board', 'jail']); assert.equal(me.hand, null); assert.equal(me.blade, false);
  // and he stays there, whatever he runs at
  for (let i = 0; i < 600; i++) { const c = emptyCommand(), a = i / 95; c.aim = [Math.cos(a), 0, Math.sin(a)]; c.move = [0, 1]; c.sprint = true; c.charge = i % 40 < 10 ? 1 : 0; c.line = i % 60 < 30 ? 1 : 0; setCommand(w, 0, c); step(w); }
  assert.ok(me.pos.x > J.x[0] && me.pos.x < J.x[1] && me.pos.z > J.z[0] && me.pos.z < J.z[1], 'in the cell: ' + me.pos.toArray());
});
test('a roof, a terrace and the top of a wall are no safe place: they come up after him', () => {
  for (const p of [PLAY.stops[4].at, [-79, PLAY.floor + 50, 0], [-100, PLAY.floor + 29.1, -80]]) { const w = playScene(at(p)); until(w, 90, w => w.chase.phase !== 'run'); assert.equal(w.chase.phase, 'caught', 'at ' + p); }
});
test('once they have seen him and lost him for long enough he is free', () => {
  const w = playScene(at(PLAY.stops[0].at)); w.chase.met = true;
  // (every one of them held out of sight: nobody sees him)
  const said = until(w, 60, w => { w.chase.next = Infinity; return w.chase.phase !== 'run'; }); assert.deepEqual(said, ['free']); assert.ok(w.time >= CHASE.lose);
});
test('nobody is held with his sword on him: a rod knocks it away, and it lies in the room', () => {
  const w = playScene(at(PLAY.stops[0].at)), me = w.pilots[0].soldier; let lost = 0;
  until(w, 60, w => { if (me.blade) assert.equal(w.chase.grip, 0); else lost = lost || w.time; return !!lost && w.time > lost + 0.2; });
  assert.ok(lost, 'he lost it'); assert.ok(w.blades.some(b => b.owner === me.id), 'it is in the room'); assert.ok(w.chase.grip < 1);
});
test('a world that does not ask has no police, and the Playground no cell', () => {
  const w = createWorld({ battle: 'duel', map: 'playground', seats: [0], sandbox: true, seed: 3 }); assert.equal(w.chase, undefined); assert.ok(!w.stars.some(s => s.part === 'bar'));
});
test('a chase replays to the same hashes', () => { const { rec } = recordScene(scene, [], { tick: 900 }), r = replayScene(rec); assert.ok(r.ok, 'left at ' + r.diverged); });
