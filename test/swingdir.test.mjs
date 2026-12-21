import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flickBuffer, noteLook, flickOf, swingMove, FLICK } from '../src/client/swingdir.js';

const way = (dx, dy) => { const b = flickBuffer(); for (let i = 0; i < 5; i++) noteLook(b, dx, dy, 1000 + i * 16); return flickOf(b, 1000 + 4 * 16); };
const near = (a, b) => assert.ok(Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9, `${a} is not ${b}`);
const D = Math.SQRT1_2;

test('a mouse flicked up swings up, down down, left left and right right', () => {
  near(way(0, -10), [0, 1]); near(way(0, 10), [0, -1]); near(way(-10, 0), [-1, 0]); near(way(10, 0), [1, 0]);
});

test('a mouse flicked on a diagonal swings on that diagonal', () => {
  near(way(10, -10), [D, D]); near(way(-10, -10), [-D, D]); near(way(10, 10), [D, -D]); near(way(-10, 10), [-D, -D]);
});

test('a hand that is still, or moved too long ago, leaves the swing to the movement keys', () => {
  const b = flickBuffer(); noteLook(b, 1, 0, 1000); noteLook(b, 0, 1, 1010); assert.equal(flickOf(b, 1010), null);
  const c = flickBuffer(); noteLook(c, 0, -40, 1000); assert.equal(flickOf(c, 1000 + FLICK.ms + 1), null);
  assert.deepEqual(swingMove([0, 1], null), [0, 1]); assert.deepEqual(swingMove([0, -1], null), [0, -1]);
});

test('the movement keys keep their way: forward swings up, back down, right right, left left', () => {
  for (const m of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1]]) assert.deepEqual(swingMove(m, null), m);
});

test('a flick wins over the keys held at the press', () => { assert.deepEqual(swingMove([0, 1], [0, -1]), [0, -1]); });
