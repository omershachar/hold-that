// Looking with keys (src/client/keylook.js): the same presses at any frame rate, taps, diagonals, the turn round and the way back to level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeKeyLook, LOOK } from '../src/client/keylook.js';

const DEG = 180 / Math.PI;
// presses: [time in ms, what, ...]; the look asked fps times a second until end. In degrees
function play(presses, end, fps = 60, across) {
  const K = makeKeyLook(), left = [...presses], sum = { yaw: 0, pitch: 0 }; K.step(0, across);
  for (let i = 1; ; i++) { const now = Math.min(end, i * 1000 / fps); while (left.length && left[0][0] <= now) { const [t, what, a] = left.shift(); if (what === 'level') K.level(a / DEG, t); else if (what === 'round') K.turnRound(t); else K[what](a, t); }
    const o = K.step(now, across); sum.yaw += o.yaw * DEG; sum.pitch += o.pitch * DEG; if (now >= end) return sum; }
}
const near = (a, b, by, say) => assert.ok(Math.abs(a - b) <= by, `${say ?? ''} ${a} is not ${b}`), hold = (way, ms, from = 5) => [[from, 'press', way], [from + ms, 'release', way]];

test('the same key times give the same turn at 30, 60 and 144 frames a second', () => {
  const keys = [[7, 'press', 'right'], [150, 'press', 'up'], [333, 'release', 'right'], [401, 'press', 'slow'], [555, 'release', 'up'], [600, 'press', 'left'], [777, 'release', 'slow'], [911, 'release', 'left'], [950, 'press', 'right'], [961, 'release', 'right']];
  const [a, b, c] = [30, 60, 144].map(f => play(keys, 1200, f)); for (const o of [a, c]) { near(o.yaw, b.yaw, Math.abs(b.yaw) * 0.02); near(o.pitch, b.pitch, b.pitch * 0.02); }
});
test('a tap turns 1 to 2 degrees, however short it was, and with Look slower less than half of that', () => {
  for (const ms of [1, 7, 16, 33, 80, 100, 120]) for (const way of ['left', 'right', 'up', 'down']) { const o = play(hold(way, ms), 400), d = Math.abs(o.yaw || o.pitch); assert.ok(d >= 1 && d <= 2.0001, way + ' ' + ms + ' ms: ' + d); }
  near(play([[1, 'press', 'slow'], ...hold('right', 40)], 400).yaw, play(hold('right', 40), 400).yaw * LOOK.slow, 1e-6);
});
test('a held key is at full speed after a fifth of a second, 140 degrees a second across and 100 up, and the setting stays in its limits', () => {
  const second = (way, across) => { const at = ms => play([[0, 'press', way]], ms, 60, across); const a = at(200), b = at(1200); return Math.hypot(b.yaw - a.yaw, b.pitch - a.pitch); };
  near(second('right'), 140, 0.1); near(second('up'), 100, 0.1); near(second('right', 1000), 300, 0.1); near(second('right', 1), 60, 0.1);
});
test('two opposite keys cancel, and a diagonal is no faster than one key', () => {
  const both = play([[0, 'press', 'left'], [0, 'press', 'right']], 1000); assert.equal(both.yaw, 0);
  const one = Math.max(play(hold('right', 900), 1200).yaw, play(hold('up', 900), 1200).pitch * 1.4), two = play([[5, 'press', 'right'], [5, 'press', 'up'], [905, 'release', 'right'], [905, 'release', 'up']], 1200), share = Math.hypot(two.yaw / 140, two.pitch / 100) * 140; assert.ok(two.yaw > 0 && two.pitch > 0); assert.ok(share <= one * 1.001 && share > one * 0.95, share + ' ' + one);
});
test('Turn round is half a turn in a fifth of a second, once however often it is pressed meanwhile', () => {
  near(play([[10, 'round'], [90, 'round']], 210).yaw, 180, 1e-6); near(play([[10, 'round']], 110).yaw, 90, 1e-6, 'halfway');
});
test('the view goes level only when asked, softly, and looking up or down takes over', () => {
  near(play([[10, 'level', 40]], 310).pitch, -40, 1e-6); assert.ok(play([[10, 'level', 40]], 60).pitch > -5); assert.equal(play([], 2000).pitch, 0); assert.ok(play([[10, 'level', 40], ...hold('up', 300, 100)], 600).pitch > 0);
});
test('a window that went away lets go of every key', () => {
  const K = makeKeyLook(); K.step(0); K.press('right', 1); K.turnRound(2); K.step(50); assert.ok(K.moving); K.letGo(); assert.ok(!K.moving); assert.deepEqual(K.step(900), { yaw: 0, pitch: 0 }); assert.deepEqual(K.step(1000), { yaw: 0, pitch: 0 });
});
test('a scope slows the look keys and leaves half a turn half a turn, and neither that nor a slow look counts as the hand\'s way', () => {
  const K = makeKeyLook(), at = (t, ease) => K.step(t, 140, ease).yaw * DEG; K.step(0); K.press('right', 0); at(400); const full = at(500); near(at(600, 0.25), full / 4, 1e-6); near(K.hand.yaw * DEG, full / 4, 1e-6);
  K.press('slow', 600); at(700); assert.equal(K.hand.yaw, 0); K.letGo(); K.step(1000); K.turnRound(1000); near(at(1200, 0.25), 180, 1e-6); assert.equal(K.hand.yaw, 0);
});
