import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, setCommand, step, drainEvents, LOADOUTS, MIXED, isMixed } from '../src/sim/index.js';
import { myPick, picksFor, armToSend, kitLine } from '../src/client/arms.js';
import { WORDS, say } from '../src/client/words.js';

const mixed = () => createWorld({ battle: 0, seed: 7, arms: 'mixed' });

test('The picker is offered only when the battle\'s arms is Mixed, with the five picks by their names', () => {
  assert.equal(picksFor('standard'), null); assert.equal(picksFor('nothing'), null);
  assert.deepEqual(picksFor('mixed'), MIXED.pick.map(id => [id, LOADOUTS[id].name]));
  assert.ok(!picksFor('mixed').some(([id]) => id === 'mixed'));
});

test('A saved pick that is not one of the five falls back to the unpicked loadout', () => {
  assert.equal(myPick({ myArms: 'sniper' }), 'sniper'); assert.equal(myPick({ myArms: 'mixed' }), MIXED.unpicked); assert.equal(myPick({}), MIXED.unpicked);
});

test('The pick is sent once at the start of a mixed battle, again when it changes, and never in another battle', () => {
  const w = mixed(), p = w.pilots[0];
  assert.equal(armToSend(w, p, 'sniper', null), 'sniper'); assert.equal(armToSend(w, p, 'sniper', 'sniper'), null); assert.equal(armToSend(w, p, 'guns', 'sniper'), 'guns');
  assert.equal(armToSend(w, null, 'sniper', null), null); assert.equal(armToSend(w, p, 'mixed', null), null);
  const plain = createWorld({ battle: 0, seed: 7 }); assert.equal(armToSend(plain, plain.pilots[0], 'sniper', null), null);
});

test('The HUD names what the suit was dealt, a pick changes nothing and says nothing, and the line still reads a next suit when it is told one', () => {
  const w = mixed(), p = w.pilots[0], s = p.soldier; assert.ok(isMixed(w)); const dealt = s.arms;
  assert.deepEqual(kitLine(w, p, s), { id: dealt, carry: LOADOUTS[dealt].name, next: null });
  setCommand(w, 0, { arm: dealt === 'sniper' ? 'guns' : 'sniper' }); step(w);
  assert.ok(!drainEvents(w).some(e => e.type === 'arms' || e.type === 'armsNext' || e.type === 'deny')); assert.equal(s.arms, dealt);
  assert.deepEqual(kitLine(w, p, s), { id: dealt, carry: LOADOUTS[dealt].name, next: null });
  assert.equal(say(WORDS.arm.kit, { carry: 'Sniper', next: 'Grenadier' }), 'Sniper · next suit: Grenadier');
  const plain = createWorld({ battle: 0, seed: 7 }); assert.equal(kitLine(plain, plain.pilots[0], plain.pilots[0].soldier), null);
});
