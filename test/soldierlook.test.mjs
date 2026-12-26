import test from 'node:test'; import assert from 'node:assert/strict';
import { soldierLook } from '../src/client/kitlook.js'; import { mapGravity } from '../src/sim/index.js';

test('The City draws the regular soldier, though it has gravity, whatever the suit setting says', () => {
  for (const suit of ['base', 'cadet', 'kit', undefined]) assert.equal(soldierLook('city', mapGravity('city'), false, suit), 'body');
});
test('The other rooms with gravity still draw the pilot', () => {
  for (const map of ['forest', 'wilds', 'deepwood', 'lab']) { assert.ok(mapGravity(map) > 0, map); assert.equal(soldierLook(map, mapGravity(map), false, 'base'), 'pilot', map); }
});
test('The rooms without gravity are drawn as before: the body, the kit when the setting asks, the plain suit where no kit is worn', () => {
  for (const map of ['steel', 'sphere', 'deep', 'hull', 'dojo', 'cube']) { assert.equal(soldierLook(map, 0, false, 'base'), 'body', map); assert.equal(soldierLook(map, 0, false, 'kit'), 'kit', map); }
  assert.equal(soldierLook('nowhere', 0, false, 'base'), 'plain'); assert.equal(soldierLook('forest', 14, true, 'base'), 'plain');
});
