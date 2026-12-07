// The draw: the weapon coming up into the hand as the intro hands over to play.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAW, drawIn } from '../src/client/drawin.js';

const HANDS = ['gun', 'm24', 'grenade', 'blade', undefined], steps = hand => Array.from({ length: 70 }, (_, i) => drawIn(i * DRAW.dur / 70, hand));

test('the draw is under a second, starts with the hands out of the view and ends with the weapon simply in hand', () => {
  assert.ok(DRAW.dur > 0.3 && DRAW.dur < 1);
  for (const hand of HANDS) {
    assert.equal(drawIn(-0.2, hand).rise, 1, 'before it begins the weapon is on its clip'); assert.equal(drawIn(0, hand).rise, 1);
    assert.equal(drawIn(DRAW.dur, hand), null); assert.equal(drawIn(DRAW.dur + 5, hand), null); assert.equal(drawIn(NaN, hand), null, 'a clock that is not one draws nothing odd');
    const last = drawIn(DRAW.dur - 1e-6, hand); assert.ok(Math.abs(last.rise) < 1e-3 && Math.abs(last.roll) < 1e-3 && Math.abs(last.ignite - 1) < 1e-3 && Math.abs(last.lamp - 1) < 1e-3 && last.bolt < 1e-3, `${hand} ends where play shows it: nothing jumps`);
  }
});

test('the hands come up once and settle: never back down out of the view, and only a little past their place', () => {
  for (const hand of HANDS) { const r = steps(hand).map(d => d.rise); assert.ok(Math.min(...r) > -0.12, `${hand} ${Math.min(...r)}`); assert.ok(r[35] < 0.25, 'most of the way up by half time'); for (let i = 1; i < 30; i++) assert.ok(r[i] <= r[i - 1] + 1e-9, 'rising'); }
});

test('each weapon has its own flourish: the gun levels and its sight flashes, a blade lights along its length, the M24\'s bolt closes', () => {
  const gun = steps('gun'), blade = steps('blade'), m24 = steps('m24');
  assert.ok(gun[5].roll > 0.3 && gun[5].lamp === 0, 'the gun comes up canted and dark'); assert.ok(Math.max(...gun.map(d => d.lamp)) > 2, 'its sight flashes as it settles'); assert.ok(gun.every(d => d.ignite === 1 && d.bolt === 0));
  assert.equal(blade[10].ignite, 0, 'the blade comes up dark'); assert.ok(blade[50].ignite > 0.3 && blade[50].ignite < 1); for (let i = 1; i < 70; i++) assert.ok(blade[i].ignite >= blade[i - 1].ignite); assert.ok(blade.every(d => d.roll === 0 && d.lamp === 1));
  assert.equal(m24[10].bolt, 1); assert.ok(m24[69].bolt < 0.01); assert.ok(steps(undefined).every(d => d.roll === 0 && d.ignite === 1), 'open hands just come up');
});

test('with the motion setting off there is no draw: the weapon is in hand from the first frame', () => {
  for (const hand of HANDS) for (const t of [-1, 0, 0.3, 2]) assert.equal(drawIn(t, hand, false), null);
});
