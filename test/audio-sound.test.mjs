// The effects as the audio graph they build (test/fake-audio.mjs), with nothing heard
import test from 'node:test';
import assert from 'node:assert/strict';
import { fakeContext } from './fake-audio.mjs';

const ctx = fakeContext(), later = globalThis.setTimeout; globalThis.document = { hidden: false }; globalThis.window = { AudioContext: function () { return ctx; } };
const { Audio } = await import('../src/client/audio.js');
globalThis.setTimeout = () => 0; Audio.init(); globalThis.setTimeout = later; // (the music's own clock would keep this file running)
// what one sound builds
const made = (name, ...args) => { const n = ctx.made.length; Audio[name](...args); return ctx.made.slice(n); }, SHAPED = ['zap', 'pop', 'shotgun', 'rifle', 'mg', 'iceBurst', 'cleave', 'whipLand', 'ropeCut', 'slam'];
const into = (nodes, d) => nodes.filter(n => n.to.includes(d)), loudest = g => Math.max(...g.gain.sets.map(s => s[0]));

test('silence through the shaper of a shot is silence, and the shot is taken apart when its last source has ended', () => {
  const nodes = made('zap', 1, 0), s = nodes.find(n => n.kind === 'WaveShaper'), c = s.curve, last = c.length - 1;
  assert.equal(c.length % 2, 1); assert.equal(c[last / 2], 0); for (let i = 0; i <= last; i++) assert.ok(Math.abs(c[i] + c[last - i]) < 1e-6, `the curve is lopsided at ${i}`);
  const src = nodes.filter(n => n.t0 != null), whole = [s, s.to[0], ...nodes.filter(n => n.kind === 'StereoPanner')]; src.slice(1).forEach(n => n.onended()); assert.ok(whole.every(n => !n.cut), 'one source still sounds'); src[0].onended(); assert.ok(whole.every(n => n.cut));
});

test('a shot goes into its shaper as hard from far as from near, and its volume comes after', () => {
  for (const name of SHAPED) { ctx.currentTime += 1; const [near, far] = [1, 0.1].map(vol => { const n = made(name, vol, 0), s = n.find(k => k.kind === 'WaveShaper'); return { into: into(n, s).map(loudest), after: s.to[0].gain.value }; });
    assert.deepEqual(far.into, near.into, name); assert.ok(Math.abs(far.after / near.after - 0.1) < 1e-9, name); }
});

test('a far sound is muffled whichever it is, and a far shotgun leaves the music alone', () => {
  const muffled = nodes => nodes.some(n => n.kind === 'BiquadFilter' && n.type === 'lowpass' && Math.abs(n.frequency.value - 18000 * 0.09 ** 0.9) < 1);
  for (const name of [...SHAPED, 'mgHit', 'jam', 'magOut', 'magIn', 'magReady', 'lob', 'nadeBounce', 'mineLay', 'freeze', 'shatter', 'hurt', 'slash', 'clink', 'parry', 'clash', 'glance', 'whip', 'lineFire', 'lineLatch', 'lineOff', 'snag', 'pushOff', 'thud', 'bump', 'handCatch', 'splash', 'growl', 'sgOpen', 'sgShell', 'sgClose', 'slip', 'bolt', 'tick']) {
    ctx.currentTime += 1; Audio.setDist(0.9); assert.ok(muffled(made(name, 1, 0)), `${name} sounds the same from 100 m`); ctx.currentTime += 1; assert.ok(!muffled(made(name, 1, 0)), `${name} near`); }
  const ducks = () => ctx.made.reduce((k, n) => k + (n.gain ? n.gain.sets.filter(([v]) => v > 0.7 && v < 0.8).length : 0), 0), a = ducks(); Audio.setDist(0.9); Audio.shotgun(1, 0); assert.equal(ducks(), a); Audio.shotgun(1, 0); assert.equal(ducks(), a + 1);
});
