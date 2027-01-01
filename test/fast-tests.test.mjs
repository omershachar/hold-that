import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AREAS, wanted } from '../tools/fast-tests.mjs';
const slow = JSON.parse(fs.readFileSync(new URL('./slow.json', import.meta.url), 'utf8'));
test('a change to a part of the game runs the slow tests of that part, and a change to a word runs none', () => {
  assert.deepEqual(wanted(['src/client/words.js', 'AGENTS.md'], slow), []);
  for (const f of ['src/sim/ai.js', 'src/sim/chase.js', 'src/sim/people.js', 'src/sim/world.js', 'src/client/reelshow.js', 'server/pair.mjs']) assert.ok(wanted([f], slow).length, f);
  assert.ok(wanted(['src/sim/chase.js'], slow).length < slow.length / 2); assert.ok(AREAS.length);
});
