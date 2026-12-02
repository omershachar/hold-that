import test from 'node:test';
import assert from 'node:assert/strict';
import { bladesToDraw } from '../src/client/bladelist.js';

const blade = (id, state) => ({ id, state });

test('a sword thrown after the cap is full of stuck blades is still drawn, and the oldest stuck one is left out', () => {
  const list = [...Array.from({ length: 4 }, (_, i) => blade(i, 'stuck')), blade(4, 'fly')];
  const out = bladesToDraw(list, 4, []);
  assert.deepEqual(out.map(b => b.id), [4, 1, 2, 3]);
});

test('under the cap every blade is drawn, live ones first', () => {
  const out = bladesToDraw([blade(0, 'stuck'), blade(1, 'loose'), blade(2, 'in'), blade(3, 'rope')], 8, []);
  assert.deepEqual(out.map(b => b.id), [1, 3, 0, 2]);
});

test('the list it fills is reused, not grown', () => {
  const out = []; bladesToDraw([blade(0, 'fly'), blade(1, 'fly')], 8, out); const again = bladesToDraw([blade(2, 'stuck')], 8, out);
  assert.equal(again, out); assert.deepEqual(out.map(b => b.id), [2]);
});
