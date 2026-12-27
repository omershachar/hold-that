// The chase (src/sim/chase.js): the police after one player in the Playground.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, emptyCommand, drainEvents, PLAY, CHASE, WARDEN, ARC, STEP } from '../src/sim/index.js';
import { playScene, recordScene, replayScene } from '../src/sim/scenes.js';
import { caseById } from '../src/sandbox/cases.js';

const scene = caseById('chase').scene, at = (p, seed = 1) => ({ ...scene, world: { ...scene.world, seed }, ops: { 60: [...scene.ops[60], { op: 'set', id: 0, at: p, vel: [0, 0, 0] }] } });
const until = (w, secs, done) => { const said = []; while (w.time < secs && !done(w)) { step(w); for (const e of drainEvents(w)) if (e.type === 'chase') said.push(e.what); } return said; };

test('somebody who stands still in the street is caught, and wakes up in the cell with nothing in his hands', () => {
  const w = playScene(at(PLAY.stops[0].at)), said = until(w, 150, w => w.chase.phase === 'jail'), me = w.pilots[0].soldier, J = PLAY.jail, story = said.filter(x => !['cop', 'car', 'stage', 'shock'].includes(x));
  // a rod takes his sword first; only then do hands hold him; then the car, the station's gate, and in
  assert.equal(said.find(x => x !== 'cop' && x !== 'car'), 'shock'); assert.deepEqual(story, ['caught', 'board', 'gate', 'thrown', 'gate', 'jail']); assert.equal(w.chase.gate, false); assert.equal(me.hand, null); assert.equal(me.blade, false);
  // and he stays there, whatever he runs at
  for (let i = 0; i < 600; i++) { const c = emptyCommand(), a = i / 95; c.aim = [Math.cos(a), 0, Math.sin(a)]; c.move = [0, 1]; c.sprint = true; c.charge = i % 40 < 10 ? 1 : 0; c.line = i % 60 < 30 ? 1 : 0; setCommand(w, 0, c); step(w); }
  assert.ok(me.pos.x > J.x[0] && me.pos.x < J.x[1] && me.pos.z > J.z[0] && me.pos.z < J.z[1], 'in the cell: ' + me.pos.toArray());
});
test('a roof, a terrace and the top of a wall are no safe place: they come up after him', () => {
  for (const p of [PLAY.stops[4].at, [-79, PLAY.floor + 50, 0], [-100, PLAY.floor + 29.1, -80]]) { const w = playScene(at(p)); until(w, 120, w => w.chase.phase !== 'run'); assert.equal(w.chase.phase, 'caught', 'at ' + p); }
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
test('pulling against them all the way changes nothing but how long it takes, and fewer than three never have him', () => {
  const w = playScene(at(PLAY.stops[0].at)), me = w.pilots[0].soldier; let zaps = 0, few = 0;
  while (w.time < 200 && w.chase.phase !== 'jail') { if (w.chase.phase === 'caught') { const c = emptyCommand(); c.aim = [0, 0, 1]; c.move = [1, -1]; c.slash = w.tick % 20 < 2; setCommand(w, 0, c); } else if (w.chase.on < CHASE.need && w.chase.grip > CHASE.short + 1e-9) few++; step(w); for (const e of drainEvents(w)) if (e.type === 'chase' && e.what === 'zap') zaps++; }
  assert.equal(w.chase.phase, 'jail'); assert.ok(zaps > 2, 'the rod answered'); assert.equal(few, 0); assert.equal(me.blade, false);
});
test('the three who walk him face the way they walk, all the way to the car and to the cell', () => {
  const w = playScene(at(PLAY.stops[0].at)); let ticks = 0, away = 0;
  while (w.time < 150 && w.chase.phase !== 'jail') { step(w); const C = w.chase; if (C.stage !== 'march' && C.stage !== 'walk') continue; if (w.time - C.stT < 0.5) continue; // (half a second to turn round)
    for (const s of C.holders) { ticks++; const l = Math.hypot(s.aim.x, s.aim.z) || 1; if ((s.aim.x * C.dir.x + s.aim.z * C.dir.z) / l < 0.8) away++; } }
  assert.equal(w.chase.phase, 'jail'); assert.ok(ticks > 600, 'they walked: ' + ticks); assert.equal(away, 0, away + ' of ' + ticks + ' looks were not along the way');
});
test('nobody turns like a top while the rules walk him: the three who hold him stand upright and look where they face, and so does he', () => {
  // (they stand closer than two bodies: every tick pushes them apart, and a push off the middle is a spin)
  const w = playScene(scene), C = w.chase, me = w.pilots[0].soldier; let seen = 0, worst = 0, who = '';
  while (w.time < 75 && C.phase !== 'jail') { const c = emptyCommand(); if (w.tick < 360) { c.move = [0, 1]; c.sprint = true; } setCommand(w, 0, c); step(w); drainEvents(w); if (C.phase !== 'caught' || w.time - C.caughtT < 1 || C.stage === 'load' || C.stage === 'fly' || C.stage === 'thrown') continue;
    for (const s of [me, ...C.holders]) { if (s.dormant) continue; const off = 2 * Math.acos(Math.min(1, Math.abs(s.tq.w))); seen++; if (off > worst) { worst = off; who = C.stage + ' ' + s.id; } } }
  assert.ok(seen > 1000, 'he was walked to the cell: ' + seen); assert.ok(worst < 0.1, 'turned ' + worst.toFixed(2) + ' rad off where he faces, at ' + who);
});
test('each of the three gets to his own place, whichever side of him he was on when they caught him: one at each arm, and the third behind him, never stuck in front', () => {
  for (let k = 0; k < 6; k++) { const w = playScene({ ...scene, world: { ...scene.world, seed: 1 + k } }), C = w.chase, stop = 200 + 40 * k; let n = 0;
    while (w.time < 60 && !(C.stage === 'march' && w.time - C.stT > 0.4)) { const c = emptyCommand(); if (w.tick < stop) { c.move = [0, 1]; c.sprint = true; } setCommand(w, 0, c); step(w); drainEvents(w); }
    assert.equal(C.stage, 'march', 'seed ' + (1 + k)); const at = C.holders.map(s => { const x = s.pos.x - C.at.x, z = s.pos.z - C.at.z; n++; return [x * C.dir.x + z * C.dir.z, x * C.dir.z - z * C.dir.x]; }), said = 'seed ' + (1 + k) + ' ' + JSON.stringify(at.map(p => p.map(v => +v.toFixed(2))));
    assert.equal(n, 3); assert.ok(at[0][0] > 0 && at[1][0] > 0 && at[0][1] > 0.7 && at[1][1] < -0.7, 'one at each arm: ' + said); assert.ok(at[2][0] < -1, 'one behind: ' + said); }
});
test('a world made with chase: jail begins in the cell, with the inmates in theirs and a guard in the corridor; hurt, he has no rope', () => {
  for (const mode of ['jail', 'hurt']) { const w = playScene({ ...scene, world: { ...scene.world, chase: mode } }); until(w, 4, () => false); const C = w.chase, me = w.pilots[0].soldier, J = PLAY.jail;
    assert.equal(C.phase, 'jail'); assert.equal(C.inmates.length, J.inmates.length); assert.ok(C.guard && !C.guard.dormant); assert.equal(!!me.noHands, mode === 'hurt'); assert.equal(!!me.prone, mode === 'hurt');    const c = emptyCommand(); c.aim = [0, 0, 1]; c.line = 1; setCommand(w, 0, c); until(w, 5, () => false); assert.equal(!!(me.line || me.line2), mode === 'jail', mode); }
});
test('while he has his sword only a few policemen at a time have the turn to swing, and only they wind a rod up', () => {
  const w = playScene(at(PLAY.stops[0].at)), me = w.pilots[0].soldier; let turns = 0, most = 0, others = 0;
  while (w.time < 40 && me.blade) { step(w); const go = w.chase.cops.filter(s => s.cop && s.cop.go); most = Math.max(most, go.length); turns += go.length; for (const e of drainEvents(w)) if (e.type === 'strikeWindup' && !go.some(s => s.id === e.id) && e.id !== me.id) others++; }
  assert.ok(turns > 0, 'somebody had a turn'); assert.ok(most <= CHASE.turns[0], most + ' at once'); assert.equal(others, 0);
});
test('a rod is drawn back for CHASE.wind ticks where everybody can read it, far longer than a sword', () => {
  const w = playScene(at(PLAY.stops[0].at)), me = w.pilots[0].soldier, winds = []; let lost = 0;
  while (w.time < 40 && !lost) { step(w); for (const e of drainEvents(w)) if (e.type === 'strikeWindup' && e.id !== me.id) winds.push([w.time, e.T]); else if (e.type === 'chase' && e.what === 'shock') lost = w.time; }
  assert.ok(winds.length && lost, 'a rod was swung and landed'); for (const [, T] of winds) assert.ok(Math.abs(T - CHASE.wind * STEP) < 1e-9); assert.ok(CHASE.wind >= 6 * ARC.wind);
  // the blow that took his sword came no sooner than its wind-up after it was shown
  assert.ok(lost - winds[0][0] >= CHASE.wind * STEP - 1e-9, 'shown at ' + winds[0][0] + ', landed at ' + lost);
});
test('a policeman whose swing is over gives the turn up and rests before he has another', () => {
  const w = playScene(at(PLAY.stops[0].at)), me = w.pilots[0].soldier; let gave = 0; const had = new Set();
  while (w.time < 40 && me.blade) { step(w); for (const s of w.chase.cops) { if (!s.cop) continue; if (s.cop.go) had.add(s.id); else if (had.delete(s.id) && s.cop.swung) { gave++; assert.ok(s.cop.restT > w.time + CHASE.rest - 0.1, 'he rests'); } } }
  assert.ok(gave > 0, 'a turn was given up');
});
test('the guard who comes in calls three more: two beat him with the guard, one only films, he loses his hands and his legs, goes down in the middle of the cell where boots come too, the guard has the last blow, and they go out and shut the gate', () => {
  const w = playScene({ ...scene, world: { ...scene.world, chase: 'beat' } }), me = w.pilots[0].soldier, J = PLAY.jail, said = [], blows = []; let most = 0, out = false, filmed = 0;
  while (w.time < 60) { step(w); for (const e of drainEvents(w)) if (e.type === 'chase') { said.push(e.what); if (e.what === 'blow') blows.push(e); } const C = w.chase; if (C.angry === 'beat') { most = Math.max(most, [C.guard, ...C.gang].filter(s => s !== C.filmer && s.pos.distanceTo(me.pos) < 2.6).length); if (C.filmer && C.filmer.cop.film) filmed++; } if (me.pos.z > J.z[1] || me.pos.x < J.x[0] || me.pos.x > J.x[1]) out = true; if (said.includes('left') && !C.angry) break; }
  const C = w.chase, by = new Set(blows.map(e => e.by));
  assert.deepEqual(said.filter(x => ['angry', 'hands', 'left'].includes(x)), ['angry', 'hands', 'left']); assert.ok(blows.length >= 12, 'blows ' + blows.length); assert.equal(most, 3); assert.equal(by.size, 3); assert.ok(filmed > 120, 'filmed ' + filmed);
  assert.ok(me.noHands && me.fr.legs && !out); assert.ok(me.prone && blows.find(e => e.down).n === WARDEN.legs, 'down from the blow that takes his legs'); assert.ok(blows.some(e => e.how === 'boot') && blows.every(e => e.how !== 'boot' || e.down), 'boots only once he is down'); assert.equal(blows.at(-1).how, 'last'); assert.equal(blows.at(-1).by, C.guard.id);
  assert.ok(blows.slice(1).every(e => e.at[0] >= J.x[0] + WARDEN.mid - 1e-6 && e.at[0] <= J.x[1] - WARDEN.mid + 1e-6 && e.at[2] <= J.z[1] - WARDEN.mid + 1e-6), 'never in a corner'); assert.equal(C.gate, false); assert.equal(C.angry, null); assert.ok(w.time < 45, 'over at ' + w.time);
});
test('a world that does not ask has no police, and the Playground no cell', () => {
  const w = createWorld({ battle: 'duel', map: 'playground', seats: [0], sandbox: true, seed: 3 }); assert.equal(w.chase, undefined); assert.ok(!w.stars.some(s => s.part === 'bar'));
});
test('a chase replays to the same hashes', () => { const { rec } = recordScene(scene, [], { tick: 900 }), r = replayScene(rec); assert.ok(r.ok, 'left at ' + r.diverged); });
