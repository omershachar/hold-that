// The view on odd screens: upright phones see more of the room, phones on their side stop stretching, and desktop ratios do not change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { viewFov, PORTRAIT_ACROSS, WIDE_ASPECT, TALLEST } from '../src/client/view.js';

const across = (fov, aspect) => Math.atan(Math.tan(fov * Math.PI / 360) * aspect) * 360 / Math.PI;
const near = (a, b, d = 1e-9) => assert.ok(Math.abs(a - b) < d, `${a} vs ${b}`);
const SLIDER = []; for (let f = 60; f <= 110; f++) SLIDER.push(f);

test('16:9 and the desktop ratios give back the setting exactly, at every slider value', () => {
  for (const f of SLIDER) for (const a of [16 / 9, 1280 / 720, 1920 / 1080, 16 / 10, 3 / 2, 4 / 3, 5 / 4]) assert.equal(viewFov(f, a), f);
});

test('without the wide cap a maximized browser and an ultra-wide monitor keep the setting too', () => {
  for (const f of SLIDER) for (const a of [1920 / 950, 1366 / 650, 21 / 9, 32 / 9]) assert.equal(viewFov(f, a, false), f);
});

test('an upright phone sees the portrait floor across, whatever the setting below it', () => {
  for (const a of [390 / 844, 0.5, 9 / 16]) near(across(viewFov(80, a), a), PORTRAIT_ACROSS);
  assert.ok(viewFov(80, 390 / 844) > 80 && across(80, 390 / 844) < 45, 'it was a keyhole, and it widens');
});

test('a setting already wider than the floor is kept, and a sliver of a window stops widening', () => {
  assert.equal(viewFov(110, 1), 110);
  assert.equal(viewFov(80, 0.1), TALLEST);
});

test('a phone on its side shows what the setting shows at 16:9, no more', () => {
  for (const f of SLIDER) for (const a of [844 / 390, 2.5, 21 / 9]) { near(across(viewFov(f, a), a), across(f, WIDE_ASPECT)); assert.ok(viewFov(f, a) < f); }
});

test('there is no jump either side of 16:9 or of the floor', () => {
  near(viewFov(80, WIDE_ASPECT + 1e-9), 80, 1e-6);
  const edge = Math.tan(PORTRAIT_ACROSS * Math.PI / 360) / Math.tan(40 * Math.PI / 180);
  near(viewFov(80, edge + 1e-9), viewFov(80, edge - 1e-9), 1e-6);
});
