import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, stateHash, drainEvents, setCommand, emptyCommand, SIGN } from '../src/sim/index.js';
import { signAlpha, signHand, marked, SIGN_LOOK } from '../src/client/signfx.js';

const signsOf = (w, secs) => { const out = []; for (let i = 0; i < secs * 60; i++) { step(w); for (const e of drainEvents(w)) if (e.type === 'sign') out.push(e); } return out; };

test('Bots show their squad the enemy they pick and the star they are sent to, as signs', () => {
  const s = signsOf(createWorld({ battle: 0, seed: 3 }), 30);
  assert.ok(s.some(e => e.kind === 'that' && e.at >= 0), 'an enemy pointed out'); assert.ok(s.some(e => e.kind === 'hold' && e.star >= 0), 'a star to hold');
});
test('Signs change nothing in a battle: it steps to the same hash with the bots signing and without', () => {
  const run = every => { const was = SIGN.every; SIGN.every = every; try { const w = createWorld({ battle: 1, seed: 5 }); for (let i = 0; i < 40 * 60; i++) step(w); return stateHash(w); } finally { SIGN.every = was; } };
  assert.equal(run(20), run(1e9));
});
test('A pilot who gives an order signs it with his own body, naming the squad it went to', () => {
  const w = createWorld({ battle: 0, seed: 2 }); step(w); drainEvents(w);
  setCommand(w, 0, { ...emptyCommand(), order: { which: 2, kind: 'spread', star: -1 } }); step(w);
  const e = drainEvents(w).find(x => x.type === 'sign'); assert.ok(e, 'a sign'); assert.equal(e.kind, 'spread'); assert.equal(e.which, 2); assert.equal(e.id, w.pilots[0].soldier.id);
});
test('A sign comes in quickly, holds, fades over its last third and is gone at the end of its life', () => {
  const L = SIGN_LOOK.that.life; assert.equal(signAlpha('that', -0.1), 0); assert.equal(signAlpha('that', 0.5), 1); assert.ok(signAlpha('that', L * 0.9) < 0.5); assert.equal(signAlpha('that', L), 0);
});
test('Pointing puts the hand an arm straight out along the line to what is shown', () => {
  const out = { x: 0, y: 0, z: 0 }; signHand('point', { x: 0.2, y: 0.4, z: 0 }, { x: 0, y: 0, z: 1 }, 0, out); assert.ok(Math.abs(out.z - 0.62) < 1e-9 && out.x === 0.2);
});
test('An order marks the members of the squad it went to, the signer left out, and every squad for 5', () => {
  const a = { toons: [[{ id: 1 }, { id: 2 }], [{ id: 3 }, { id: 4, full: true }]] };
  assert.deepEqual(marked(a, 1, null).map(m => m.id), [3]); assert.deepEqual(marked(a, 5, a.toons[0][0]).map(m => m.id), [2, 3]); assert.deepEqual(marked(a, -1, null), []);
});
