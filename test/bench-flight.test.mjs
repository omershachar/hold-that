// The workbench's flight readout (src/sandbox/flight.js) against a real forest world, and a recorded flight with three of the new numbers turned mid-run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, setCommand, stateHash, emptyCommand, GRAV } from '../src/sim/index.js';
import { makeRecorder } from '../src/sandbox/record.js';
import { makeFlight, flightNow, tierAt, TIER_WORD } from '../src/sandbox/flight.js';
import { replay } from '../tools/bench-replay.mjs';
import { stillBots } from './helpers.mjs';

const UP = { aim: [0, 1, 0], q: [Math.SQRT1_2, 0, 0, Math.SQRT1_2] };

test('a speed is coloured by the tier it would be into a surface, and the steps move with the numbers', () => {
  assert.deepEqual([0, GRAV.hurt - 0.1, GRAV.hurt, GRAV.hurtLegs - 0.1, GRAV.hurtLegs, GRAV.hurtFull - 0.1, GRAV.hurtFull, 60].map(v => TIER_WORD[tierAt(v, GRAV)]), ['safe', 'safe', 'stagger', 'stagger', 'legs hurt', 'legs hurt', 'down', 'down']);
  assert.equal(tierAt(17, { ...GRAV, hurt: 18 }), 0);
});

test('a flight on a rope, a fall and a landing: the readout shows the hand out then cooling, the tank burning, and the landing as the last hit; with pull, gas and hurt changed on the way it replays to the same hashes', () => {
  const was = { ...GRAV }, w = createWorld({ battle: 'duel', map: 'forest', seats: [0], seed: 7 }), rec = makeRecorder(w, { hash: stateHash, meta: { situation: 'forest' } }), me = w.pilots[0].soldier, F = makeFlight();
  const floor = me.pos.y, seen = { out: false, cooling: false, burn: false, top: 0 };
  rec.outside(() => { stillBots(w); me.pos.set(0, floor + 55, 0); me.vel.set(0, 0, 0); me.grab = false; me.contact = null; }); // staged in the air under the roof, as a situation's init stages
  const set = (name, v) => { GRAV[name] = v; rec.table('GRAV.' + name, v); };
  try {
    for (let i = 0; i < 420; i++) {
      if (i === 20) set('pull', 70); if (i === 40) set('gas', 12); if (i === 60) set('hurt', 6);
      setCommand(w, 0, { ...emptyCommand(), ...UP, line: i < 50 ? 1 : 0 }); rec.before(w); step(w); rec.after(w);
      F.tick(me); for (const e of w.events) F.event(e, me.id); w.events.length = 0;
      const f = flightNow(me, w, GRAV, floor, F); seen.top = Math.max(seen.top, f.speed);
      if (f.hands[1].state === 'out') { seen.out = true; assert.ok(f.hands[1].len > 3); assert.equal(f.hands[0].state, 'ready'); } if (f.hands[1].state === 'cooling') { seen.cooling = true; assert.ok(f.hands[1].left > 0 && f.hands[1].left <= GRAV.refire + 1e-9); }
      if (f.pulling) { seen.burn = true; assert.ok(f.gas < f.tank); }
    }
    const f = flightNow(me, w, GRAV, floor, F);
    assert.ok(seen.out && seen.cooling && seen.burn, JSON.stringify(seen)); assert.equal(f.tank, 12);
    assert.ok(f.last && f.last.speed >= 6 && f.last.tier >= 1 && f.last.tier === tierAt(f.last.speed, GRAV) && !f.last.rolled, 'the landing is the last hit: ' + JSON.stringify(f.last));
    assert.equal(f.hits.reduce((a, b) => a + b, 0) >= 1, true); assert.ok(f.top >= seen.top - 1e-9 && f.air > 1); assert.ok(Math.abs(f.height) < 0.6 || !f.standing);
  } finally { Object.assign(GRAV, was); }
  const data = JSON.parse(JSON.stringify(rec.done())), r = replay(data);
  assert.equal(r.ok, true, `diverged at ${r.diverged}`); assert.deepEqual(r.tuned, ['GRAV.pull 70', 'GRAV.gas 12', 'GRAV.hurt 6']); assert.ok(r.counts.impact >= 1);
  assert.deepEqual({ ...GRAV }, was, 'the rules\' own numbers are back');
  // the pull was part of what was played: without that change it is another flight
  for (const s of data.steps) if (s && s.t) s.t = s.t.filter(([p]) => p !== 'GRAV.pull'); assert.equal(replay(data).ok, false);
});
