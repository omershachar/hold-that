// One key, several commands: what may share it, what a press means, and what has to move.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clash, pick, DOES } from '../src/client/keyshare.js';
import { ACTIONS, KEY, rebind, resetKeys, actionsOn, held, means, quiet } from '../src/client/keys.js';
const now = (...m) => w => m.includes(w), ALL = ACTIONS.flatMap(([, l]) => l.map(([id]) => id));

test('commands of different parts share a key and go together; opposite ones and two always-so ones of one part never do', () => {
  for (const [a, b] of [['push', 'tuck'], ['lineL', 'lineR'], ['forward', 'left'], ['squad1', 'gate'], ['use', 'reload'], ['reload', 'throw'], ['ghost', 'push'], ['lay', 'detonate']]) assert.ok(!clash(a, b) && !clash(b, a), a + ' ' + b);
  for (const [a, b] of [['forward', 'back'], ['push', 'grab'], ['reload', 'nade'], ['squad1', 'squad2'], ['follow', 'gate'], ['restart', 'push'], ['help', 'ghost'], ['map', 'mapRange']]) assert.ok(clash(a, b) && clash(b, a), a + ' ' + b);
  for (const id of Object.keys(DOES)) assert.ok(ALL.includes(id), id + ' is an action');
});
test('a press does the command whose moment it is, else the other', () => {
  assert.deepEqual(pick(['use', 'reload'], now('near', 'gun')), ['use']); assert.deepEqual(pick(['use', 'reload'], now('gun')), ['reload']);
  assert.deepEqual(pick(['reload', 'throw'], now('blade')), ['throw']); assert.deepEqual(pick(['follow', 'squad1'], now()), ['squad1', 'follow'], 'the squad is picked before it is ordered');
  assert.deepEqual(pick(['push', 'tuck', 'ghost'], now()), ['push', 'tuck']); assert.deepEqual(pick(['push', 'tuck', 'ghost'], now('out')), ['ghost']); assert.deepEqual(pick(['use', 'push'], now()), ['push']); assert.deepEqual(pick(['use'], now()), ['use'], 'alone it is asked nothing');
});
test('a key given to a second command keeps the first when they can share, and moves it when they contradict', () => {
  resetKeys(); assert.deepEqual(rebind('use', 'KeyR'), []); assert.deepEqual(actionsOn('KeyR').sort(), ['reload', 'use']); assert.deepEqual(rebind('back', 'KeyW'), ['forward']); assert.equal(KEY.forward, 'KeyS'); assert.equal(KEY.back, 'KeyW');
  assert.deepEqual(rebind('nade', 'KeyR'), ['reload']); assert.deepEqual(actionsOn('KeyR').sort(), ['nade', 'use']); assert.equal(KEY.reload, 'KeyG');
  assert.ok(ALL.every(id => KEY[id]), 'nothing is left with no key'); for (const id of ALL) for (const o of actionsOn(KEY[id])) assert.ok(!clash(id, o), id + ' ' + o); resetKeys();
});
test('a shared key held does not do what its press did not mean', () => {
  resetKeys(); rebind('use', 'KeyR'); const keys = new Set(['KeyR']); assert.ok(held(keys, 'reload')); quiet.set('KeyR', new Set(['reload'])); assert.ok(!held(keys, 'reload') && !means('KeyR', 'reload') && means('KeyR', 'use')); quiet.clear(); resetKeys();
});
