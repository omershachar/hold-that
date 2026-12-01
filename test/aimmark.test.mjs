// The rope's mark: a ring where a rope would catch, sized by its distance within limits, and shown only to a pilot in a running battle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markSize, markShown, MARK, aimMoved, keepAim } from '../src/client/aimmark.js';

test('the ring keeps its size on screen from 5 m to 40 m, and stops at its floor and ceiling', () => {
  assert.equal(markSize(5) / 5, markSize(40) / 40);
  assert.equal(markSize(0.5), MARK.min); assert.equal(markSize(500), MARK.max);
  assert.equal(markSize(45), MARK.max);
});

test('the ring is hidden with no anchor, with the hint off, paused, watching, or outside a battle', () => {
  const on = { playing: true, watching: false, paused: false, hint: 1, aim: { at: {} } };
  assert.equal(markShown(on), true);
  for (const k of [{ aim: null }, { hint: 0 }, { paused: true }, { watching: true }, { playing: false }]) assert.equal(markShown({ ...on, ...k }), false, JSON.stringify(k));
});

test('the rope is looked up again at once after a turn of 2 degrees or a step of 0.6 m, and not for less', () => {
  const v = (x, y, z) => ({ x, y, z }), a = d => v(Math.sin(d * Math.PI / 180), 0, -Math.cos(d * Math.PI / 180)), last = keepAim({}, v(0, 0, 0), a(0));
  assert.equal(aimMoved({}, v(0, 0, 0), a(0)), true, 'never looked up');
  assert.equal(aimMoved(last, v(0.3, 0, 0), a(1)), false);
  assert.equal(aimMoved(last, v(0, 0, 0), a(2)), true);
  assert.equal(aimMoved(last, v(0, 0.6, 0), a(0)), true);
});
