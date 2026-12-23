// The M24's scope and the blade button: what a press means with each weapon in hand, on each kind of control, and the numbers the view and the grenade's lamp are drawn from.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCOPE, canScope, bladePress, tapSwaps, scopeEase, scopeFov, scopeLook, boltLeft, fuseBlink } from '../src/client/scope.js';
import { createWorld, bind, nextWeapon, GRENADE } from '../src/sim/index.js';

const suit = (hand, more = {}) => ({ hand, fr: {}, ...more });

test('with the M24 in hand the blade button is the scope, and with anything else it is what it was', () => {
  assert.equal(bladePress(suit('m24')), 'scope');
  assert.equal(bladePress(suit('gun')), 'aim'); assert.equal(bladePress(suit('gun'), false), 'cut');
  assert.equal(bladePress(suit('grenade')), 'soft', 'a short throw'); assert.equal(bladePress(suit('grenade'), false), 'cut', 'a phone keeps its way to the blade');
  assert.equal(bladePress(suit('blade')), 'guard');
  assert.equal(bladePress(suit(null)), 'cut');
  assert.equal(bladePress(null), null);
});

test('a phone\'s Blade button never scopes: it is the phone\'s only way from the rifle to the blade', () => {
  assert.equal(bladePress(suit('m24'), false), 'cut');
  assert.equal(bladePress(suit('blade'), false), 'guard');
});

test('a flag carrier and the Drift\'s claws keep their timed press, M24 or not', () => {
  assert.equal(bladePress(suit('m24', { carry: true })), 'timed');
  assert.equal(bladePress(suit(null, { zombie: true })), 'timed');
});

test('only an M24 in a hand that works can be scoped', () => {
  assert.equal(canScope(suit('m24')), true);
  for (const s of [suit('gun'), suit('blade'), suit('grenade'), suit(null), suit('m24', { full: true }), suit('m24', { fr: { arms: true } }), suit('m24', { carry: true }), suit('m24', { dormant: true }), suit('m24', { zombie: true }), null]) assert.equal(canScope(s), false);
});

test('a tap of a phone\'s Blade button swaps from the blade and from a grenade, when the swap goes somewhere that is not the blade', () => {
  assert.equal(tapSwaps(suit('blade'), 'gun'), true);
  assert.equal(tapSwaps(suit('blade'), 'm24'), true);
  assert.equal(tapSwaps(suit('blade'), 'grenade'), true);
  assert.equal(tapSwaps(suit('grenade'), 'gun'), true);
  assert.equal(tapSwaps(suit('grenade'), 'blade'), false, 'the press draws the blade itself');
  assert.equal(tapSwaps(suit('blade'), null), false);
  assert.equal(tapSwaps(suit('gun'), 'blade'), false);
  assert.equal(tapSwaps(suit('m24'), 'blade'), false);
});

test('on a phone the taps go round every weapon of the real loadouts and come back to the first', () => {
  for (const [arms, round] of [['sniper', ['m24', 'blade']], ['grenadier', ['gun', 'blade', 'grenade']], ['standard', ['gun', 'blade']]]) {
    const w = createWorld({ battle: 'tdm', arms, seats: [0] }), s = w.pilots[0].soldier; bind(w);
    const seen = [s.hand];
    for (let i = 0; i < round.length; i++) {
      const nx = nextWeapon(s);
      // the tap: a swap where tapSwaps says so, otherwise the press that draws the blade
      if (tapSwaps(s, nx)) s.hand = nx; else { assert.equal(bladePress(s, false), 'cut', `${arms}: from ${s.hand} the press draws the blade`); s.hand = 'blade'; }
      seen.push(s.hand);
    }
    assert.deepEqual(seen, [...round, round[0]], arms);
  }
});

test('the scope narrows the view by its zoom, and the look slows by the same', () => {
  const half = f => Math.tan(f * Math.PI / 360);
  assert.equal(scopeFov(80, 0), 80);
  assert.ok(Math.abs(half(80) / half(scopeFov(80, 1)) - SCOPE.zoom) < 1e-9);
  assert.ok(scopeFov(80, 0.5) < 80 && scopeFov(80, 0.5) > scopeFov(80, 1));
  assert.equal(scopeLook(0), 1); assert.equal(scopeLook(1), 1 / SCOPE.zoom); assert.equal(scopeLook(7), 1 / SCOPE.zoom);
});

test('the scope comes in and goes out in a fraction of a second, and lands exactly on its ends', () => {
  let k = 0; for (let i = 0; i < 30; i++) k = scopeEase(k, true, 1 / 60); assert.equal(k, 1);
  for (let i = 0; i < 30; i++) k = scopeEase(k, false, 1 / 60); assert.equal(k, 0);
  assert.ok(scopeEase(0, true, 1 / 60) > 0 && scopeEase(0, true, 1 / 60) < 1);
});

test('the bolt reads from 1, just fired, to 0, ready, and never outside', () => {
  assert.equal(boltLeft(1.5, 1.5), 1); assert.equal(boltLeft(0.75, 1.5), 0.5); assert.equal(boltLeft(0, 1.5), 0); assert.equal(boltLeft(-3, 1.5), 0); assert.equal(boltLeft(9, 1.5), 1);
});

test('a grenade\'s lamp blinks faster as its fuse runs down', () => {
  const flips = (from, to) => { let n = 0, was = fuseBlink(from, GRENADE.fuse); for (let f = from; f >= to; f -= 0.001) { const on = fuseBlink(f, GRENADE.fuse); if (on !== was) n++; was = on; } return n; };
  const first = flips(GRENADE.fuse, GRENADE.fuse / 2), last = flips(GRENADE.fuse / 2, 0);
  assert.ok(first >= 2, `it blinks from the throw (${first})`); assert.ok(last > first * 1.5, `and faster at the end (${first} then ${last})`);
});
