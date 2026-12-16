// Settings → Presets without its page: the tiles, saving, renaming, deleting, the default a battle of your own starts with, and As built.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GRAV, LINE, TRIM, PUSH_MAX, GIANT, STRIKE, TUCK } from '../src/sim/index.js';
import { BOT_FOREST } from '../src/sim/forestbot.js';
import { PRESETS, knobDefaults } from '../src/client/tune.js';
import { makePresets, tileBars, BUILT_ID } from '../src/client/presets.js';

const DEF = knobDefaults({ GRAV, LINE, TRIM, PUSH_MAX, BOT_FOREST, GIANT, STRIKE, TUCK });
// a store as the game's (JSON in, JSON out), over a plain object: what a reload would read back
const memory = (data = {}) => ({ data, get(k, d) { return k in data ? JSON.parse(data[k]) : d; }, set(k, v) { data[k] = JSON.stringify(v); } });
const BRUTAL = PRESETS.find(p => p.id === 'brutal').vals;

test('a saved set made the default is what the next start loads, read back from the store as a reload would', () => {
  const store = memory(), P = makePresets(store), id = P.save('Heavy', { g: 18, gas: 5 });
  assert.equal(P.makeDefault(id), true); assert.equal(P.defaultId(), 's:Heavy');
  const again = makePresets(memory({ ...store.data })); // a reload: a new page, the same browser's storage
  assert.deepEqual(again.startVals(), { g: 18, gas: 5 });
  assert.equal(again.makeDefault('s:nobody'), false, 'a tile that is not there cannot be the default');
});

test('a stored default that no longer exists, or junk in the store, is As built', () => {
  assert.equal(makePresets(memory({ tuneDefault: '"s:gone"' })).defaultId(), BUILT_ID);
  assert.equal(makePresets(memory({ tuneDefault: '42', tuneSets: '"junk"' })).defaultId(), BUILT_ID);
});
