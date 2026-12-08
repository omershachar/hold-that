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

test('the tiles are the four built-in presets, then the saved sets, newest first, and a new player starts As built', () => {
  const P = makePresets(memory());
  assert.deepEqual(P.all().map(t => t.name), ['As built', 'Floaty', 'Classic', 'Brutal']);
  assert.equal(P.defaultId(), BUILT_ID); assert.deepEqual(P.startVals(), {});
  P.save('Heavy', { g: 18 }); P.save('Light', { g: 5 });
  assert.deepEqual(P.all().map(t => t.name), ['As built', 'Floaty', 'Classic', 'Brutal', 'Light', 'Heavy']);
  assert.ok(P.all().slice(4).every(t => t.own) && P.all().slice(0, 4).every(t => !t.own));
});

test('a saved set made the default is what the next start loads, read back from the store as a reload would', () => {
  const store = memory(), P = makePresets(store), id = P.save('Heavy', { g: 18, gas: 5 });
  assert.equal(P.makeDefault(id), true); assert.equal(P.defaultId(), 's:Heavy');
  const again = makePresets(memory({ ...store.data })); // a reload: a new page, the same browser's storage
  assert.deepEqual(again.startVals(), { g: 18, gas: 5 });
  assert.equal(again.makeDefault('s:nobody'), false, 'a tile that is not there cannot be the default');
});

test('a built-in preset can be the default, and As built made the default again starts with the rules\' own numbers', () => {
  const P = makePresets(memory());
  P.makeDefault('b:brutal'); assert.deepEqual(P.startVals(), BRUTAL);
  P.makeDefault(BUILT_ID); assert.deepEqual(P.startVals(), {});
});

test('renaming the default keeps it the default; deleting it puts As built back; a built-in is neither renamed nor deleted', () => {
  const P = makePresets(memory()), id = P.save('Heavy', { g: 18 }); P.makeDefault(id);
  const id2 = P.rename(id, 'Very heavy'); assert.equal(id2, 's:Very heavy'); assert.equal(P.defaultId(), id2); assert.deepEqual(P.startVals(), { g: 18 });
  assert.equal(P.rename('b:brutal', 'Mine'), null); assert.equal(P.drop('b:brutal'), false);
  assert.equal(P.drop(id2), true); assert.equal(P.defaultId(), BUILT_ID); assert.deepEqual(P.startVals(), {});
});

test('a rename onto a name another set has is refused, and both sets are still there', () => {
  const P = makePresets(memory()), a = P.save('Heavy', { g: 18 }); P.save('Light', { g: 5 });
  assert.equal(P.rename(a, 'Light'), null); assert.deepEqual(P.saved().map(s => s.name).sort(), ['Heavy', 'Light']); assert.deepEqual(P.find('s:Light').vals, { g: 5 });
});

test('a stored default that no longer exists, or junk in the store, is As built', () => {
  assert.equal(makePresets(memory({ tuneDefault: '"s:gone"' })).defaultId(), BUILT_ID);
  assert.equal(makePresets(memory({ tuneDefault: '42', tuneSets: '"junk"' })).defaultId(), BUILT_ID);
});

test('the tile in force is found by its numbers, and a tile\'s bars are what it changes, each on its slider\'s scale', () => {
  const P = makePresets(memory());
  assert.equal(P.current({}, DEF), BUILT_ID); assert.equal(P.current(BRUTAL, DEF), 'b:brutal'); assert.equal(P.current({ g: 3 }, DEF), null);
  const bars = tileBars(BRUTAL, DEF); assert.equal(bars.length, 5); assert.ok(bars.every(b => b.at >= 0 && b.at <= 100 && b.was >= 0 && b.was <= 100));
  assert.deepEqual(tileBars({}, DEF), []);
});
