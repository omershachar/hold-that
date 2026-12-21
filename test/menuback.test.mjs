import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paneOf, through, MENU_BACK } from '../src/client/menuback.js';

// a camera at the origin looking down -z: the pane stands 3 m ahead, the battle beyond it
const pane = paneOf([0, 0, 0], [0, 0, 0, 1], 70, 16 / 9);

test('the pane of the menu stands ahead of where the camera was, as big as the view there', () => {
  assert.deepEqual(pane.c.map(v => +v.toFixed(6)), [0, 0, -MENU_BACK.d]);
  assert.ok(Math.abs(pane.hh - 3 * Math.tan(35 * Math.PI / 180)) < 1e-9 && Math.abs(pane.hw - pane.hh * 16 / 9) < 1e-9);
});

test('flying through the pane from the battle side is a way back to the menu; from the menu side, beside it or short of it is not', () => {
  assert.equal(through(pane, [0, 0, -5], [0, 0, -2]), true, 'from the battle, through its middle');
  assert.equal(through(pane, [1, 1, -4], [1, 1, -1]), true, 'off the middle, still inside');
  assert.equal(through(pane, [0, 0, -2], [0, 0, -5]), false, 'outward, as he leaves the menu');
  assert.equal(through(pane, [20, 0, -5], [20, 0, -2]), false, 'past its edge');
  assert.equal(through(pane, [0, 0, -9], [0, 0, -4]), false, 'not yet at it');
  assert.equal(through(pane, [0, 0, -30], [0, 0, 5]), true, 'a fast ghost that crosses it in one frame');
});
