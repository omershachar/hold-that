// The Command Range (battle 'command', battles.COMMAND_RANGE): the drill's own army under the player's orders, and frozen target suits on stars instead of an enemy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setCommand, emptyCommand, drainEvents, stateHash, freezePart, bind, countActive, COMMAND_RANGE, GATE_Z, V3 } from '../src/sim/index.js';
import { run, stillBots } from './helpers.mjs';

const range = (o = {}) => createWorld({ battle: 'command', map: 'steel', seed: 1, ...o });
const targets = w => w.soldiers.filter(s => s.army.side === 1);
const toonGap = (w, t, st) => { const m = w.armies[0].toons[t].filter(s => s.pilot == null); return m.reduce((k, s) => k + s.pos.distanceTo(st.c), 0) / m.length; };

test('the Command Range has only our army and six frozen targets', () => {
  for (const map of ['steel', 'sphere']) {
    const w = stillBots(range({ map })), [ours, them] = w.armies; assert.equal(w.map, map); assert.equal(w.armies.length, 2);
    assert.equal(ours.soldiers.length, 40); assert.equal(ours.commander, 'human'); assert.equal(w.pilots.length, 1); assert.equal(them.soldiers.length, COMMAND_RANGE.targets);
    const gate = V3(0, 0, GATE_Z[0]), far = targets(w).map(s => s.home.distanceTo(gate));
    assert.ok(far.every(d => d >= COMMAND_RANGE.near) && Math.max(...far) - Math.min(...far) > 20, `near and far: ${far.map(Math.round)}`);
    run(w, 30); // (past the time any frozen arms or legs come back)
    assert.ok(targets(w).every(s => s.fr.arms && s.fr.legs && !s.full && !s.hand && s.pos.distanceTo(s.home) < 0.1), 'still frozen, empty-handed, where they stood');
  }
});

test('the Command Range takes how many targets from its targets option, within one and COMMAND_RANGE.most', () => {
  assert.equal(targets(range({ targets: 3 })).length, 3); assert.equal(targets(range({ targets: 999 })).length, COMMAND_RANGE.most); assert.equal(targets(range({ targets: 'x' })).length, COMMAND_RANGE.targets);
});

test('an order in the Command Range moves the squad as in the drill', () => {
  for (const battle of ['command', 0]) {
    const w = range({ battle }), st = battle === 'command' ? targets(w)[5].ai.star : w.cover.slice().sort((a, b) => a.c.z - b.c.z)[0], gap = toonGap(w, 2, st), c = emptyCommand();
    c.order = { which: 2, kind: 'hold', star: st.i }; setCommand(w, 0, c); run(w, 1 / 60); setCommand(w, 0, emptyCommand());
    assert.equal(w.armies[0].orders[2].star, st); assert.equal(drainEvents(w).filter(e => e.type === 'order').length, 1);
    run(w, 20); assert.ok(toonGap(w, 2, st) < gap - 25, `${battle}: squad 2 from ${gap.toFixed(0)} m to ${toonGap(w, 2, st).toFixed(0)} m off the star`);
  }
});

test('the Command Range never ends: no clock, no win with every target Out, while the drill ends on the same', () => {
  for (const battle of ['command', 0]) {
    const w = stillBots(range({ battle })); w.timeLimit = 1; bind(w); for (const s of targets(w)) if (!s.full) freezePart(s, 'torso', null);
    assert.equal(countActive(w, 1), 0); run(w, 2);
    if (battle === 'command') assert.equal(w.result, null); else assert.ok(w.result, 'the drill ends');
  }
});

test('a target shot Out in the Command Range stands again frozen on its star COMMAND_RANGE.back seconds later', () => {
  const w = stillBots(range()), t = targets(w)[2]; bind(w); freezePart(t, 'head', null); t.pos.x += 3; drainEvents(w);
  run(w, COMMAND_RANGE.back - 0.1); assert.ok(t.full, 'still Out just before');
  run(w, 0.2); assert.ok(!t.full && t.fr.arms && t.fr.legs && t.pos.distanceTo(t.home) < 0.05, 'frozen arms and legs again, on its star');
  assert.deepEqual(drainEvents(w).filter(e => e.type === 'targetBack').map(e => e.id), [t.id]);
});

test('a Command Range world stepped a minute hashes the same twice', () => {
  const h = () => stateHash(run(range(), 60)); assert.equal(h(), h());
});
