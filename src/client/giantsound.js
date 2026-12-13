/* The giants' sounds (src/sim/giants.js events), synthesized like every other sound (audio.js), on any AudioContext: the live one, or an OfflineAudioContext that records them.
   No DOM and no window here, so node --test runs it on a stand-in context and counts its nodes (test/giantsound.test.mjs).
   Every sound keeps its nodes in a bag of its own: each source is stopped when it is scheduled, and when the bag's last source has ended every node in it is disconnected, so
   nothing lingers behind a sound and stats.made - stats.freed is what is playing right now. size: 0, 1, 2 (8, 15, 25 m), the bigger the lower and the longer.
   gore: off keeps every sound but the wet ones (the crunch and the tear of a bite, the wet in a breath); a bite with it off is only the jaw closing */

// how loud a giant's sound is d metres off: a giant carries further than a pilot (audio's own sounds die at 110 m), the biggest furthest
export const giantRange = size => 130 + 70 * (size | 0);
export const giantFalloff = (d, size = 1) => Math.max(0, 1 - d / giantRange(size)) ** 1.6;
// the names play() knows, for the recordings and the checks
export const GIANT_SOUNDS = ['step', 'stomp', 'breath', 'scream', 'sting', 'eat', 'treeFall', 'treeLand', 'sniff', 'snort', 'laugh'];

import { leadOf } from './soundgate.js';
export function giantVoice(ctx, { bus, verb, noise }) {
  const stats = { made: 0, freed: 0, sounds: 0, by: {} };
  let curve = null;
  const rnd = Math.random;
  // a bag: the nodes of one sound; free() lets them all go once its last source has ended
  function bag(name) { stats.sounds++; stats.by[name] = (stats.by[name] || 0) + 1; return { nodes: [], live: 0 }; }
  const keep = (B, n) => { B.nodes.push(n); stats.made++; return n; };
  function free(B) { for (const n of B.nodes) { try { n.disconnect(); } catch (e) { } } stats.freed += B.nodes.length; B.nodes = []; }
  function run(B, src, t0, t1) { B.live++; src.onended = () => { src.onended = null; if (--B.live === 0) free(B); }; src.start(t0); src.stop(t1); return src; }
  const gain = (B, v = 1) => { const g = keep(B, ctx.createGain()); g.gain.value = v; return g; };
  const filt = (B, type, f, q = 1) => { const b = keep(B, ctx.createBiquadFilter()); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const osc = (B, type, f) => { const o = keep(B, ctx.createOscillator()); o.type = type; o.frequency.value = f; return o; };
  const hiss = B => { const n = keep(B, ctx.createBufferSource()); n.buffer = noise; n.loop = true; n.loopStart = rnd(); return n; };
  // where a sound goes: panned, and a share of it into the room's reverb
  function out(B, pan, wet) { const p = keep(B, ctx.createStereoPanner()); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(bus); if (wet > 0 && verb) { const w = gain(B, wet); p.connect(w); w.connect(verb); } return p; }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(peak, 0.0002), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  // a noise burst through a filter, enveloped
  function burst(B, dest, t, dur, type, f, peak, q = 1, a = 0.003) { const n = hiss(B), b = filt(B, type, f, q), g = gain(B, 0); env(g, t, a, peak, dur); n.connect(b); b.connect(g); g.connect(dest); run(B, n, t, t + a + dur + 0.05); return b; }
  // a tone gliding from f0 to f1, enveloped
  function tone(B, dest, t, type, f0, f1, glide, a, peak, d) { const o = osc(B, type, f0), g = gain(B, 0); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + glide); env(g, t, a, peak, d); o.connect(g); g.connect(dest); run(B, o, t, t + a + d + 0.05); return o; }
  // the throat's distortion: a soft clip that folds a little past the knee (a voice pushed past what it can carry)
  function shaper(B, drive) { if (!curve) { curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(3 * x) * 0.8 + 0.2 * Math.sin(5 * x); } } const s = keep(B, ctx.createWaveShaper()); s.curve = curve; s.oversample = '2x'; const pre = gain(B, drive); pre.connect(s); return [pre, s]; }

  const S = {
    // a footfall: a low thump you feel more than hear, a rumble of the ground after it; bigger, lower and longer
    step(B, t, vol, pan, size) { const k = 1 + size * 0.6, p = out(B, pan, 0.6), f0 = 58 / k;
      tone(B, p, t, 'sine', f0 * 1.7, f0 * 0.42, 0.4 * k, 0.008, 1.0 * vol, 0.55 * k);
      tone(B, p, t + 0.01, 'sine', f0 * 0.9, f0 * 0.35, 0.6 * k, 0.03, 0.5 * vol, 0.9 * k); // (the sub under it)
      burst(B, p, t, 0.35 * k, 'lowpass', 180 / k, 0.5 * vol, 0.7); burst(B, p, t + 0.08, 0.9 * k, 'lowpass', 110 / k, 0.35 * vol, 0.5, 0.12); // the ground rolling after it
      burst(B, p, t + 0.012, 0.07, 'bandpass', 520, 0.07 * vol, 0.8); },
    // a stomp: the footfall harder, the ground cracking round it, and a long roll
    stomp(B, t, vol, pan, size) { const k = 1 + size * 0.6, p = out(B, pan, 1); S.step(B, t, vol * 1.25, pan, size);
      tone(B, p, t, 'triangle', 46, 17, 1.0 * k, 0.004, 0.8 * vol, 1.3 * k);
      burst(B, p, t, 0.6 * k, 'lowpass', 380, 0.6 * vol, 0.7); burst(B, p, t + 0.15, 1.6 * k, 'lowpass', 140, 0.4 * vol, 0.5, 0.2);
      for (let i = 0; i < 7; i++) burst(B, p, t + 0.02 + rnd() * 0.35, 0.05 + rnd() * 0.08, 'bandpass', 900 + rnd() * 2200, (0.06 + rnd() * 0.06) * vol, 3); }, // (cracks)
    // one breath of a giant close by: in through the nose, out through the mouth, slow; with gore on, wet in the throat
    breath(B, t, vol, pan, size, o) { const k = 1 + size * 0.4, p = out(B, pan, 0.5);
      const inh = burst(B, p, t, 0.9 * k, 'bandpass', 420, 0.5 * vol, 1.6, 0.7 * k); inh.frequency.setValueAtTime(380, t); inh.frequency.linearRampToValueAtTime(950, t + 0.9 * k);
      const t2 = t + 1.25 * k, exh = burst(B, p, t2, 1.3 * k, 'lowpass', 520, 0.9 * vol, 2.5, 0.18); exh.frequency.setValueAtTime(560, t2); exh.frequency.exponentialRampToValueAtTime(190, t2 + 1.4 * k);
      tone(B, p, t2, 'sawtooth', 52 / k, 44 / k, 1.2 * k, 0.2, 0.05 * vol, 1.1 * k); // (a growl under the out-breath)
      if (o.gore) { // the wet: a narrow band of noise wobbling fast in the throat, and drops
        const n = hiss(B), b = filt(B, 'bandpass', 320, 9), g = gain(B, 0), lfo = osc(B, 'square', 11), lg = gain(B, 140); lfo.connect(lg); lg.connect(b.frequency); env(g, t2, 0.15, 0.6 * vol, 1.2 * k);
        n.connect(b); b.connect(g); g.connect(p); run(B, n, t2, t2 + 1.6 * k); run(B, lfo, t2, t2 + 1.6 * k);
        for (let i = 0; i < 4; i++) { const td = t2 + 0.1 + rnd() * 1.1 * k; tone(B, p, td, 'sine', 900 + rnd() * 500, 300, 0.04, 0.002, 0.07 * vol, 0.05); } } },
    // a scream: a voice far too big and far too human, rising, breaking, distorted, then falling away; the bigger, the lower and the longer
    scream(B, t, vol, pan, size) { const k = 1 + size * 0.45, D = 2.1 * k, f0 = 190 / k, p = out(B, pan, 1.1), [pre, sh] = shaper(B, 2.4), post = gain(B, 0);
      post.gain.setValueAtTime(0.0001, t); post.gain.linearRampToValueAtTime(0.5 * vol, t + 0.18); post.gain.setValueAtTime(0.5 * vol, t + D * 0.55); post.gain.exponentialRampToValueAtTime(0.0001, t + D);
      const F = [[700, 420, 5, 1], [1150, 820, 7, 0.6], [2700, 2500, 10, 0.25]].map(([a, b, q, l]) => { const bp = filt(B, 'bandpass', a, q), g = gain(B, l * 2.2); bp.frequency.setValueAtTime(a, t); bp.frequency.linearRampToValueAtTime(b, t + D); sh.connect(bp); bp.connect(g); g.connect(post); return bp; }); // the vowel: "aah" closing to "ooh"
      const vib = osc(B, 'sine', 5.3), vg = gain(B, f0 * 0.05); vib.connect(vg); run(B, vib, t, t + D + 0.1);
      for (const [type, m, dt] of [['sawtooth', 1, 0], ['sawtooth', 1.012, 0.03], ['square', 0.5, 0.01]]) { const o = osc(B, type, f0 * m), og = gain(B, type === 'square' ? 0.35 : 0.5); vg.connect(o.frequency);
        o.frequency.setValueAtTime(f0 * m * 0.8, t + dt); o.frequency.exponentialRampToValueAtTime(f0 * m * 1.45, t + D * 0.35); o.frequency.setValueAtTime(f0 * m * 1.3, t + D * 0.42); // (the voice breaks)
        o.frequency.exponentialRampToValueAtTime(f0 * m * 0.62, t + D); o.connect(og); og.connect(pre); run(B, o, t + dt, t + D + 0.1); }
      burst(B, pre, t, D * 0.9, 'bandpass', 1600, 0.5, 0.8, 0.2); // (the breath through it)
      post.connect(p); tone(B, p, t, 'sine', f0 * 0.5, f0 * 0.32, D, 0.2, 0.2 * vol, D * 0.8); }, // (the chest)
    // the sting the first time one sees you: a blow, a low cluster swelling under a thin whine that rises and never resolves
    sting(B, t, vol) { const p = out(B, 0, 1.2);
      tone(B, p, t, 'sine', 90, 30, 0.5, 0.004, 0.55 * vol, 0.7); burst(B, p, t, 0.25, 'lowpass', 900, 0.3 * vol, 0.7);
      for (const [f, d] of [[41, 0], [43.7, 0.04], [61.5, 0.1]]) { const o = osc(B, 'sawtooth', f), lp = filt(B, 'lowpass', 90), g = gain(B, 0); lp.frequency.setValueAtTime(90, t); lp.frequency.linearRampToValueAtTime(460, t + 1.6);
        g.gain.setValueAtTime(0.0001, t + d); g.gain.linearRampToValueAtTime(0.22 * vol, t + 0.9); g.gain.exponentialRampToValueAtTime(0.0001, t + 3); o.connect(lp); lp.connect(g); g.connect(p); run(B, o, t + d, t + 3.1); }
      const w = osc(B, 'sine', 1180), wg = gain(B, 0); w.frequency.linearRampToValueAtTime(1290, t + 2.6); wg.gain.setValueAtTime(0.0001, t); wg.gain.linearRampToValueAtTime(0.04 * vol, t + 1.2); wg.gain.exponentialRampToValueAtTime(0.0001, t + 2.8); w.connect(wg); wg.connect(p); run(B, w, t, t + 2.9); },
    // a bite: the jaw closing; with gore on, bone crunching in it and then the tear as the head pulls away, wet
    eat(B, t, vol, pan, size, o) { const p = out(B, pan, 0.45);
      tone(B, p, t, 'sine', 120, 50, 0.15, 0.003, 0.5 * vol, 0.22); burst(B, p, t, 0.08, 'lowpass', 700, 0.3 * vol); // (the jaw)
      if (!o.gore) return;
      for (let i = 0; i < 9; i++) { const ti = t + 0.02 + i * 0.035 + rnd() * 0.03; burst(B, p, ti, 0.03 + rnd() * 0.04, 'bandpass', 900 + rnd() * 2400, (0.32 + rnd() * 0.2) * vol, 2.5); if (i % 3 === 0) tone(B, p, ti, 'sine', 200, 70, 0.06, 0.002, 0.18 * vol, 0.07); } // crunch: bone
      const t2 = t + 0.38, n = hiss(B), bp = filt(B, 'bandpass', 3200, 2.2), g = gain(B, 0), am = osc(B, 'square', 34), ag = gain(B, 0.5); // the tear: cloth and worse, ripping in jerks
      bp.frequency.setValueAtTime(3200, t2); bp.frequency.exponentialRampToValueAtTime(550, t2 + 0.6); env(g, t2, 0.04, 0.75 * vol, 0.6); am.frequency.linearRampToValueAtTime(12, t2 + 0.6); const jerk = gain(B, 0.5); am.connect(ag); ag.connect(jerk.gain); // (the jerks in a stage of their own, under the envelope, so they end with it)
      n.connect(bp); bp.connect(jerk); jerk.connect(g); g.connect(p); run(B, n, t2, t2 + 0.75); run(B, am, t2, t2 + 0.75);
      const sq = burst(B, p, t2 + 0.05, 0.45, 'lowpass', 400, 0.3 * vol, 6, 0.02); sq.frequency.setValueAtTime(700, t2 + 0.05); sq.frequency.exponentialRampToValueAtTime(160, t2 + 0.5); }, // (the squelch under it)
    // a trunk going: the wood creaking in jerks as it leans, splinters, and (treeLand) the crash as it lands
    treeFall(B, t, vol, pan, size, o) { const T = Math.max(0.8, Math.min(4, o.T || 1.6)), p = out(B, pan, 0.9);
      const c = osc(B, 'sawtooth', 75), bp = filt(B, 'bandpass', 520, 9), g = gain(B, 0), am = osc(B, 'square', 7), ag = gain(B, 0.45), jit = osc(B, 'sine', 3.1), jg = gain(B, 9);
      c.frequency.setValueAtTime(95, t); c.frequency.linearRampToValueAtTime(58, t + T); bp.frequency.setValueAtTime(700, t); bp.frequency.linearRampToValueAtTime(380, t + T); am.frequency.setValueAtTime(5, t); am.frequency.linearRampToValueAtTime(26, t + T);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.75 * vol, t + 0.25); g.gain.setValueAtTime(0.75 * vol, t + T * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + T);
      const jerk = gain(B, 0.55); am.connect(ag); ag.connect(jerk.gain); jit.connect(jg); jg.connect(c.frequency); c.connect(bp); bp.connect(jerk); jerk.connect(g); g.connect(p); for (const s of [c, am, jit]) run(B, s, t, t + T + 0.05);
      for (let i = 0; i < 6; i++) burst(B, p, t + 0.1 + rnd() * T * 0.9, 0.03 + rnd() * 0.05, 'highpass', 1800 + rnd() * 2500, (0.1 + rnd() * 0.08) * vol, 1.5); }, // (splinters)
    treeLand(B, t, vol, pan, size) { const p = out(B, pan, 1.1);
      tone(B, p, t, 'sine', 80, 24, 0.7, 0.004, 0.9 * vol, 1.0); burst(B, p, t, 0.9, 'lowpass', 600, 0.7 * vol, 0.7); burst(B, p, t + 0.1, 1.8, 'lowpass', 160, 0.45 * vol, 0.5, 0.2);
      for (let i = 0; i < 12; i++) burst(B, p, t + rnd() * 0.6, 0.04 + rnd() * 0.12, 'bandpass', 600 + rnd() * 3000, (0.08 + rnd() * 0.1) * vol, 2); }, // (branches snapping)
    // sniffing: three short pulls of air through a nose the size of a door, rising
    sniff(B, t, vol, pan, size) { const k = 1 + size * 0.3, p = out(B, pan, 0.6);
      for (let i = 0; i < 3; i++) { const ti = t + i * 0.2 * k, b = burst(B, p, ti, 0.13 * k, 'bandpass', 900, (1.2 + i * 0.25) * vol, 2.2, 0.05); b.frequency.setValueAtTime(700 / k, ti); b.frequency.linearRampToValueAtTime(1900 / k, ti + 0.15 * k); } },
    // the snort that ends it (giantSniff's snap): air blown out hard with a growl in it
    snort(B, t, vol, pan, size) { const k = 1 + size * 0.4, p = out(B, pan, 0.7);
      const b = burst(B, p, t, 0.35 * k, 'lowpass', 900, 1.0 * vol, 3, 0.01); b.frequency.setValueAtTime(1100, t); b.frequency.exponentialRampToValueAtTime(240, t + 0.35 * k);
      const o = tone(B, p, t, 'sawtooth', 95 / k, 60 / k, 0.3 * k, 0.01, 0.16 * vol, 0.3 * k), lfo = osc(B, 'sine', 31), lg = gain(B, 14); lfo.connect(lg); lg.connect(o.frequency); run(B, lfo, t, t + 0.4 * k); },
    // a laugh, dry and slow: four breaths of a voice, each lower, closing
    laugh(B, t, vol, pan, size) { const k = 1 + size * 0.45, p = out(B, pan, 0.35), f0 = 120 / k;
      for (let i = 0; i < 4; i++) { const ti = t + i * 0.26 * k, o = osc(B, 'sawtooth', f0 * (1 - i * 0.06)), f1 = filt(B, 'bandpass', 640 - i * 40, 5), f2 = filt(B, 'bandpass', 1050, 7), g = gain(B, 0), m = gain(B, 1.4);
        o.frequency.setValueAtTime(f0 * (1.08 - i * 0.06), ti); o.frequency.exponentialRampToValueAtTime(f0 * (0.9 - i * 0.06), ti + 0.18 * k); env(g, ti, 0.025, 0.8 * vol, 0.16 * k);
        o.connect(f1); o.connect(f2); f1.connect(m); f2.connect(m); m.connect(g); g.connect(p); run(B, o, ti, ti + 0.25 * k); burst(B, p, ti, 0.14 * k, 'bandpass', 1400, 0.07 * vol, 1, 0.01); } },
  };
  // play a sound now (or at `at` on the context's clock); o: { gore, T }. Returns how many nodes it made
  function play(name, vol = 1, pan = 0, size = 1, o = {}, at = null) {
    const f = S[name]; if (!f || vol < 0.02) return 0; const B = bag(name), t = at ?? ctx.currentTime + leadOf(ctx.baseLatency); f(B, t, vol, pan, Math.max(0, Math.min(2, size | 0)), o);
    if (!B.live) free(B); return B.nodes.length;
  }
  return { play, stats };
}
