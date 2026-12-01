import test from 'node:test';
import assert from 'node:assert/strict';
import { giantVoice, giantFalloff, giantRange, GIANT_SOUNDS } from '../src/client/giantsound.js';

// a stand-in for an AudioContext: nodes that remember what they are connected to, sources that remember start and stop, and a clock that fires their ends
function fakeCtx() {
  const all = [], sources = [];
  const param = v => ({ value: v, setValueAtTime() { }, linearRampToValueAtTime() { }, exponentialRampToValueAtTime() { }, setTargetAtTime() { }, cancelScheduledValues() { } });
  const node = extra => { const n = { out: new Set(), connect(d) { n.out.add(d); return d; }, disconnect() { n.out.clear(); n.gone = true; }, ...extra }; all.push(n); return n; };
  const source = extra => { const n = node({ start(t) { n.t0 = t; }, stop(t) { n.t1 = t; }, onended: null, ...extra }); sources.push(n); return n; };
  const ctx = { currentTime: 0, sampleRate: 48000,
    createGain: () => node({ gain: param(1) }), createBiquadFilter: () => node({ frequency: param(350), Q: param(1), type: 'lowpass' }), createStereoPanner: () => node({ pan: param(0) }),
    createWaveShaper: () => node({ curve: null }), createOscillator: () => source({ frequency: param(440), type: 'sine' }), createBufferSource: () => source({ buffer: null, loop: false }) };
  // the clock runs to t: every source that has stopped by then ends, once
  ctx.run = t => { ctx.currentTime = t; for (const s of sources) if (!s.ended && s.t1 != null && s.t1 <= t) { s.ended = true; if (s.onended) s.onended(); } };
  return { ctx, all, sources };
}

test('a giant is heard further than a pilot, the biggest furthest, and fades to nothing at its range', () => {
  assert.equal(giantFalloff(0, 1), 1); assert.equal(giantFalloff(giantRange(1), 1), 0); assert.equal(giantFalloff(500, 2), 0);
  assert.ok(giantRange(0) > 110 && giantRange(2) > giantRange(1) && giantRange(1) > giantRange(0));
  assert.ok(giantFalloff(100, 2) > giantFalloff(100, 0), 'a big giant at 100 m is louder than a small one');
  assert.ok(giantFalloff(50, 1) > giantFalloff(80, 1), 'nearer is louder');
});

test('every giant sound stops every source it starts, and once they have ended every node it made is let go', () => {
  for (const name of GIANT_SOUNDS) for (const gore of [true, false]) {
    const { ctx, all, sources } = fakeCtx(), bus = { connect() { } }, v = giantVoice(ctx, { bus, verb: bus, noise: {} });
    const made = v.play(name, 1, 0.3, 2, { gore, T: 2 });
    assert.ok(made > 0 && sources.length > 0, `${name} makes nodes`);
    assert.ok(sources.every(s => s.t0 != null && s.t1 != null && s.t1 > s.t0), `${name}: every source is started and stopped`);
    assert.equal(v.stats.made, all.length, `${name}: the count sees every node`);
    ctx.run(1); ctx.run(10);
    assert.equal(v.stats.freed, v.stats.made, `${name} (gore ${gore}): ${v.stats.made} made, ${v.stats.freed} let go`);
    assert.ok(all.every(n => n.gone && n.out.size === 0), `${name}: every node disconnected`);
  }
});

test('gore off keeps every sound but the wet ones: a bite is only the jaw, a breath has no wet in it', () => {
  const nodes = (name, gore) => { const { ctx } = fakeCtx(), bus = { connect() { } }; return giantVoice(ctx, { bus, verb: bus, noise: {} }).play(name, 1, 0, 1, { gore }); };
  assert.ok(nodes('eat', false) < nodes('eat', true) / 3, 'a bite with gore off is much less');
  assert.ok(nodes('breath', false) < nodes('breath', true));
  for (const name of ['step', 'stomp', 'scream', 'sting', 'treeFall', 'sniff', 'laugh']) assert.equal(nodes(name, false), nodes(name, true), `${name} is the same with gore off`);
});

test('a sound too quiet to hear makes nothing, and many overlapping sounds still all let go', () => {
  const { ctx } = fakeCtx(), bus = { connect() { } }, v = giantVoice(ctx, { bus, verb: bus, noise: {} });
  assert.equal(v.play('step', 0.01), 0); assert.equal(v.stats.made, 0);
  for (let i = 0; i < 200; i++) { ctx.currentTime = i * 0.3; v.play(GIANT_SOUNDS[i % GIANT_SOUNDS.length], 1, 0, i % 3, { gore: i % 2 === 0 }); if (i % 10 === 0) ctx.run(ctx.currentTime); }
  ctx.run(1e4); assert.equal(v.stats.freed, v.stats.made, `${v.stats.made} made over 200 sounds, ${v.stats.freed} let go`);
});
