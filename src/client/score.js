// The score: a small big band, every note written here and every sound synthesized. One 32-bar tune (A A B A in G minor)
// runs through the whole game: lighter on the title, and in battle the band fills in as tension rises.
// A chorus of the written head, then a chorus where the trumpet makes up its own line and the walking bass never repeats.
// Bars are scheduled a little ahead of the clock; the sections share their filters, so a note costs one oscillator and one gain.

const Q = { m7: [0, 3, 7, 10], d7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], hd: [0, 3, 6, 10], b9: [0, 4, 7, 10, 13] };
const ch = (r, q) => ({ r, q: Q[q], tens: q === 'b9' ? [13, 15] : q === 'hd' ? [5, 14] : [14, 9, 5] });
const Gm = ch(7, 'm7'), C7 = ch(0, 'd7'), Eb = ch(3, 'maj7'), Am = ch(9, 'hd'), D9 = ch(2, 'b9'), Bb = ch(10, 'maj7'), Ab7 = ch(8, 'd7'), Bb7 = ch(10, 'd7'), Eb7 = ch(3, 'd7'), F7 = ch(5, 'd7');
const SEC_A = [[Gm], [Gm, C7], [Eb], [Am, D9], [Gm], [Bb, Ab7], [Am, D9], [Gm, D9]], SEC_B = [[Bb7], [Bb7], [Eb7], [Eb7], [C7], [F7], [Ab7], [D9]];
export const FORM = [...SEC_A, ...SEC_A, ...SEC_B, ...SEC_A];
export const chordAt = (bar, beat) => { const c = FORM[bar % 32]; return c[c.length > 1 && beat >= 2 ? 1 : 0]; };

// the head: [beat, midi note, length in beats]; off-beat eighths get swung when played
const HEAD_A = [
  [[.5, 74, .4], [1, 70, .4], [1.5, 72, .4], [2, 74, .9], [3.5, 78, .4]],
  [[0, 79, .4], [1.5, 76, .4], [2, 74, .4], [2.5, 72, .4], [3, 70, .9]],
  [[.5, 67, .4], [1, 70, .4], [1.5, 74, .4], [2, 75, 1.4], [3.5, 74, .4]],
  [[0, 72, .9], [1.5, 75, .4], [2, 78, .9], [3, 74, .4], [3.5, 72, .4]],
  [[0, 70, .4], [.5, 67, .4], [1.5, 74, .4], [2.5, 79, .4], [3, 77, .4], [3.5, 74, .4]],
  [[0, 77, .4], [.5, 74, .9], [2, 75, .4], [2.5, 72, .4], [3, 78, .4], [3.5, 75, .4]],
];
const END_1 = [[[0, 72, .9], [1.5, 69, .4], [2, 66, .4], [2.5, 69, .4], [3, 72, .4], [3.5, 75, .4]], [[0, 74, 1.9], [2.5, 70, .4], [3, 69, .4], [3.5, 66, .4]]];
const END_2 = [[[0, 72, .4], [.5, 74, .4], [1, 75, .4], [1.5, 74, .4], [2.5, 78, .4], [3, 74, .4]], [[0, 67, .4], [1, 70, .4], [2, 74, .4], [2.5, 78, .3]]];
const HEAD_B = [
  [[0, 77, .4], [.5, 77, .4], [1, 74, .4], [1.5, 77, .9]],
  [[.5, 79, .4], [1, 80, .4], [1.5, 79, .4], [2, 77, .9], [3.5, 74, .4]],
  [[0, 79, .4], [.5, 79, .4], [1, 75, .4], [1.5, 79, .9]],
  [[.5, 80, .4], [1, 82, .4], [1.5, 80, .4], [2, 79, .9], [3.5, 75, .4]],
  [[0, 76, .4], [.5, 79, .4], [1, 82, 1.4], [3, 79, .4], [3.5, 76, .4]],
  [[0, 77, .4], [.5, 81, .4], [1, 84, 1.4], [3, 81, .4], [3.5, 77, .4]],
  [[0, 78, .4], [.5, 80, .4], [1, 84, .4], [1.5, 87, .9], [3, 84, .4], [3.5, 80, .4]],
  [[0, 78, .4], [.5, 81, .4], [1, 84, .4], [1.5, 86, .9], [3, 87, .4], [3.5, 84, .4]],
];
export const HEAD = [...HEAD_A, ...END_1, ...HEAD_A, ...END_2, ...HEAD_B, ...HEAD_A, ...END_2];
// the low brass's sly aside, over the bars that sit on G minor: a flat five that does not belong there
const ASIDE = [[1.5, 46, .4], [2, 49, .4], [2.5, 48, .4], [3.5, 43, .3]];
// where the band stabs in a bar, by bar of the eight
const STABS = [[[1.5, .3], [2.5, .3]], [[3.5, .4]], [[.5, .3]], [[1.5, .3], [3.5, .4]], [[1.5, .3], [2.5, .3]], [[2.5, .3], [3.5, .4]], [[.5, .3], [1.5, .3]], [[.5, .3], [1.5, .3], [2.5, .9]]];
const COMP = [[[0, .35], [1.5, .35]], [[.5, .3], [2.5, .35]], [[1.5, .35], [3.5, .3]], [[2.5, .35]]];
const STYLE = { title: { bpm: 124, swing: .66, gain: .6 }, battle: { bpm: 168, swing: .61, gain: .6 } }; // gain: under the effects, which carry information

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const pcOf = m => ((m % 12) + 12) % 12;
const near = (pc, around, lo, hi) => { let m = around + ((pc - pcOf(around) + 18) % 12) - 6; while (m < lo) m += 12; while (m > hi) m -= 12; return m; };
// close position around a centre, the way a section stacks a chord: third and seventh first
const voicing = (c, centre, n = 4) => [c.q[1], c.q[3], c.q[2], c.tens[0]].slice(0, n).map(iv => near(pcOf(c.r + iv), centre, centre - 6, centre + 6));

// the walking line for one bar: chord roots on the strong beats, a chromatic step into the next bar
export function walkBar(bar, from, rng, twoFeel = false) {
  const a = chordAt(bar, 0), b = chordAt(bar, 2), next = chordAt(bar + 1, 0), LO = 36, HI = 53;
  const n0 = near(a.r, from, LO, HI), n2 = a === b ? near(pcOf(a.r + (rng() < .6 ? a.q[2] : a.q[1])), n0 + (rng() < .5 ? 3 : -3), LO, HI) : near(b.r, n0, LO, HI);
  if (twoFeel) return [[0, n0, 1.7], [2, n2, 1.7]];
  const n4 = near(next.r, n2, LO, HI), n1 = near(pcOf(a.r + a.q[rng() < .5 ? 1 : 2]), n0 + (rng() < .5 ? 4 : -2), LO, HI);
  let n3 = n4 + (rng() < .5 ? 1 : -1); if (n3 > HI) n3 = n4 - 1; else if (n3 < LO) n3 = n4 + 1;
  return [[0, n0, .92], [1, n1, .92], [2, n2, .92], [3, n3, .88]];
}

export function createScore(ctx, out, noise, rng = Math.random) {
  let mode = 'off', tension = 0, t = 0, nextBar = 0, bar = 0, bass = 43, solo = 74, dir = 1, holdUntil = 0, lastGain = -1, restart = true, voices = 0;
  const node = (type, props, dest) => { const n = ctx['create' + type](); for (const k in props) n[k].value = props[k]; if (dest) n.connect(dest); return n; };
  const filter = (type, frequency, Q, dest) => { const f = node('BiquadFilter', { frequency, Q }, dest); f.type = type; return f; };
  const band = node('Gain', { gain: 0 }, out), mix = node('Gain', { gain: 1 }, band), stingBus = node('Gain', { gain: 1 }, out);
  // the room is two short echoes, on the band's own bus: a slider at 0 must not leave a tail running through the effects' reverb
  const damp = filter('lowpass', 2400, .5, null), wet = node('Gain', { gain: .16 }, band), fb = node('Gain', { gain: .22 });
  const dl = node('Delay', { delayTime: .031 }), dr = node('Delay', { delayTime: .047 }); mix.connect(damp); damp.connect(dl); damp.connect(dr); dl.connect(wet); dr.connect(wet); dr.connect(fb); fb.connect(damp);
  const pan = (p, dest = mix) => node('StereoPanner', { pan: p }, dest);
  const bassBus = filter('lowpass', 820, .7, band), keys = pan(-.22), piano = filter('lowpass', 1500, .4, pan(-.28));
  const trumpetPan = pan(-.1), trumpetGain = node('Gain', { gain: .5 }, trumpetPan), mute = filter('bandpass', 1500, 1.1, trumpetGain), muteLo = filter('highpass', 620, .5, mute);
  const brassPan = pan(.18), lowBrass = filter('lowpass', 900, .6, pan(.26)), saxes = filter('lowpass', 1050, .4, pan(-.34));
  const rideF = filter('bandpass', 7800, 2.2, pan(.32)), hatF = filter('highpass', 7000, .6, pan(-.14)), snareF = filter('bandpass', 2300, .55, pan(.06)), kickBus = node('Gain', { gain: 1 }, mix), tomBus = pan(-.05);

  const note = (type, m, at, len, peak, dest, a = .01, r = .05, det = 0) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), end = at + Math.max(a + .01, len); o.type = type; o.frequency.value = mtof(m); o.detune.value = det;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + a); g.gain.setValueAtTime(peak, end); g.gain.linearRampToValueAtTime(0, end + r);
    o.connect(g); g.connect(dest); o.start(at); o.stop(end + r + .01); voices++; return o;
  };
  const hit = (dest, at, len, peak, a = .002) => {
    const n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = noise;
    g.gain.setValueAtTime(.0001, at); g.gain.linearRampToValueAtTime(peak, at + a); g.gain.exponentialRampToValueAtTime(.0001, at + a + len);
    n.connect(g); g.connect(dest); n.start(at, rng() * Math.max(0, 1.9 - a - len), a + len + .02); voices++;
  };
  const pluck = (m, at, len, peak) => { // a string let go: a quick swell of wood, then it dies away under the finger
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = mtof(m); o.detune.setValueAtTime(28, at); o.detune.linearRampToValueAtTime(0, at + .05);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + .007); g.gain.exponentialRampToValueAtTime(peak * .42, at + len * .55); g.gain.linearRampToValueAtTime(0, at + len);
    o.connect(g); g.connect(bassBus); o.start(at); o.stop(at + len + .01); voices++;
  };
  const kick = (at, peak, dest = kickBus) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(82, at); o.frequency.exponentialRampToValueAtTime(46, at + .09); g.gain.setValueAtTime(peak, at); g.gain.exponentialRampToValueAtTime(.0001, at + .16); o.connect(g); g.connect(dest); o.start(at); o.stop(at + .18); voices++; };
  const tom = (at, m, peak) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(mtof(m) * 1.35, at); o.frequency.exponentialRampToValueAtTime(mtof(m), at + .06); g.gain.setValueAtTime(peak, at); g.gain.exponentialRampToValueAtTime(.0001, at + .22); o.connect(g); g.connect(tomBus); o.start(at); o.stop(at + .24); voices++; };
  // a muted trumpet: a saw through the mute's narrow horn. It leans up into a note and shakes the long ones
  const trumpet = (m, at, len, peak, open) => {
    const o = note('sawtooth', m, at, len, peak, muteLo, .018, .05);
    o.detune.setValueAtTime(-32, at); o.detune.linearRampToValueAtTime(0, at + .045);
    if (len > .45) for (let v = at + .2, s = 1; v < at + len; v += .085, s = -s) o.detune.linearRampToValueAtTime(s * 11, v);
    if (open) note('sawtooth', m, at, len, peak * .7, muteLo, .018, .05, 7);
  };
  const vibes = (m, at, peak) => { note('sine', m, at, .02, peak, keys, .003, .85); note('sine', m + 24, at, .01, peak * .16, keys, .002, .3); };
  // one chord from the section: the filter opens for the attack, which is most of what makes it read as brass
  const stab = (c, at, len, peak, bright, centre = 66) => {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .9; f.frequency.setValueAtTime(700, at); f.frequency.linearRampToValueAtTime(bright, at + .035); f.frequency.linearRampToValueAtTime(bright * .55, at + len + .04); f.connect(brassPan);
    for (const m of voicing(c, centre)) note('sawtooth', m, at, len, peak, f, .012, .05);
    note('sawtooth', near(c.r, centre - 14, 44, 58), at, len, peak * .8, lowBrass, .014, .05);
  };

  function playBar(at) {
    const S = STYLE[mode], spb = 60 / S.bpm, inChorus = bar % 32, of8 = inChorus % 8, soloChorus = bar % 64 >= 32, battle = mode === 'battle', head = HEAD[inChorus];
    const sw = b => { const i = Math.floor(b), f = b - i; return at + (i + (f <= .5 ? f * 2 * S.swing : S.swing + (f - .5) * 2 * (1 - S.swing))) * spb; };
    t += (tension - t) * .5;
    const bright = battle ? 1500 + t * 2300 : 1200, bodyT = battle ? t : 0;
    trumpetGain.gain.setTargetAtTime((battle ? .34 + t * .3 : .24), at, .15); mute.frequency.setTargetAtTime(battle ? 1400 + t * 700 : 1250, at, .15);

    // rhythm section: it never stops
    for (const [b, m, len] of walkBar(bar, bass, rng, !battle)) { pluck(m, sw(b), len * spb, battle ? .15 + bodyT * .02 : .14); bass = m; }
    for (const b of [0, 1, 1.5, 2, 3, 3.5]) hit(rideF, sw(b), b % 1 ? .07 : .13, (b === 1 || b === 3 ? .1 : .07) * (battle ? 1 + bodyT * .6 : .75));
    for (const b of [1, 3]) hit(hatF, sw(b), .035, battle ? .05 : .028);
    for (const b of [0, 2]) hit(snareF, at + b * spb, spb * 1.5, battle ? .022 + bodyT * .012 : .016, spb * .42); // the brushes going round
    if (battle) {
      for (let b = 0; b < 4; b++) kick(at + b * spb, .025 + bodyT * .04);
      for (const b of [1, 3]) hit(snareF, sw(b), .07, .05 + bodyT * .1);
      if (bodyT > .35 && rng() < .7) hit(snareF, sw(rng() < .5 ? 2.5 : .5), .05, .03 + bodyT * .03);
    }

    // harmony: a light comp, the saxes under it as things heat up, then the whole band
    const pat = COMP[Math.floor(rng() * COMP.length)];
    for (const [b, len] of pat) { const c = chordAt(bar, b); if (battle) for (const m of voicing(c, 60, 3)) note('triangle', m, sw(b), len * spb, .085, piano, .004, .06); else for (const m of voicing(c, 66, 3)) vibes(m, sw(b), .05); }
    if (battle && t > .5) { const c = FORM[inChorus]; c.forEach((ct, k) => { const start = at + (c.length > 1 ? k * 2 : 0) * spb, len = (c.length > 1 ? 2 : 4) * spb - .04; for (const m of voicing(ct, 62)) note('triangle', m, start, len, .034 + (t - .5) * .06, saxes, .14, .1); }); }
    if (battle && t > .34) { const k = t > .72 ? 1 : .72; for (const [b, len] of STABS[of8]) { if (of8 % 2 && t < .55) continue; stab(chordAt(bar, b), sw(b), len * spb, .09 * k + t * .04, bright); } }
    if (battle && t > .3 && FORM[inChorus].length === 1 && FORM[inChorus][0] === Gm) for (const [b, m, len] of ASIDE) note('sawtooth', m, sw(b), len * spb, .1 + t * .05, lowBrass, .012, .05);

    // the tune: a bar of it, or of the trumpet's own line
    if (battle || !soloChorus) {
      const bridge = inChorus >= 16 && inChorus < 24;
      if (battle && soloChorus && inChorus < 24 && !bridge) soloBar(sw, spb);
      else if (battle && soloChorus && bridge) for (const [b, m, len] of head) { const c = chordAt(bar, b); for (const v of voicing(c, m - 4, 2)) note('sawtooth', v, sw(b), len * spb, .08 + t * .05, lowBrass, .012, .05); }
      else if (!battle && !bridge) for (const [b, m] of head) vibes(m, sw(b), .17);
      else for (const [b, m, len] of head) trumpet(m, sw(b), len * spb, .36, battle && t > .72);
    }

    // the kit announces the turn into each new eight, and the top of the form when it is hot
    if (battle && of8 === 7 && t > .55) { let m = 50; for (const b of [2.5, 3, 3.5]) { tom(sw(b), m, .1 + t * .08); m -= 4; } }
    if (battle && (restart || (inChorus === 0 && t > .7))) { hit(hatF, at, 1.1, .1, .004); kick(at, .12); }
    restart = false; bar++;
  }
  function soloBar(sw, spb) {
    if (bar % 4 === 3) { const c = chordAt(bar, 0), m = near(pcOf(c.r + c.q[1]), solo, 67, 82); trumpet(m, sw(0), .4 * spb, .34); trumpet(m + 1, sw(.5), .35 * spb, .3); trumpet(m, sw(1), .9 * spb, .36); solo = m; return; }
    for (let b = 0; b < 4; b += .5) {
      if (rng() > .48 + t * .34) continue;
      if (rng() < .25) dir = -dir; const c = chordAt(bar, b), step = dir * (1 + Math.floor(rng() * 3)); let m = solo + step;
      if (b % 1 === 0) { let best = m, gap = 99; for (const iv of c.q) { const v = near(pcOf(c.r + iv), m, 64, 86), d = Math.abs(v - m); if (d < gap) { gap = d; best = v; } } m = best; }
      if (m > 85 || m < 65) { dir = -dir; m = solo - step; }
      trumpet(m, sw(b), (rng() < .15 ? .9 : .4) * spb, .34); solo = m;
    }
  }
  function fade(now) { const g = mode === 'off' || now < holdUntil ? 0 : STYLE[mode].gain; if (g !== lastGain) { band.gain.cancelScheduledValues(now); band.gain.setTargetAtTime(g, now, g ? .2 : .05); lastGain = g; } }
  // call often: lays down the bars that begin in the next moment. A throttled tab or a held-off band picks up cleanly where the clock is
  function update(now) {
    fade(now); if (mode === 'off') { nextBar = 0; return; } if (now < holdUntil) return;
    if (!nextBar || now > nextBar + .1) { nextBar = now + .06; restart = true; }
    while (nextBar < now + 1.6) { playBar(nextBar); nextBar += 4 * 60 / STYLE[mode].bpm; }
  }
  // the end of a battle, over the top of everything: the band drops out and takes one bow
  function sting(win, now) {
    holdUntil = now + 2.3; fade(now); nextBar = 0; bar = 0;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = win ? 3400 : 1500; f.Q.value = .7; f.connect(stingBus);
    const hat = filter('highpass', 7000, .6, stingBus), snare = filter('bandpass', 2300, .55, stingBus); // the band's own bus is fading out under this
    const brass = (m, at, len, peak, r = .12) => note('sawtooth', m, at, len, peak, f, .012, r), k = win ? .058 : .05;
    const beat = .3; let at = now + .03;
    for (const [c, b] of [[Am, 0], [D9, 1.5]]) { for (const m of voicing(c, 64)) brass(m, at + b * beat, .22, k); hit(snare, at + b * beat, .08, .12); kick(at + b * beat, .16, stingBus); }
    at += 2.5 * beat;
    if (win) { for (const m of [43, 55, 59, 62, 67, 71, 74]) brass(m, at, 1.2, k, .35); brass(83, at + .12, 1.05, k * .9, .4); hit(hat, at, 1.5, .13, .004); kick(at, .26, stingBus); }
    else {
      for (const m of [46, 53, 58, 62]) brass(m, at, .9, k, .4);
      const o = brass(43, at, 1.1, k * 1.5, .3); o.detune.setValueAtTime(0, at + .15); o.detune.linearRampToValueAtTime(-700, at + 1.15); // the trombone gives up
      f.frequency.setValueAtTime(1500, at); f.frequency.linearRampToValueAtTime(420, at + 1.2); hit(snare, at + 1.25, .04, .1);
    }
  }
  return {
    update, sting,
    silence(now) { if (lastGain !== 0) { band.gain.cancelScheduledValues(now); band.gain.setValueAtTime(0, now); lastGain = 0; } nextBar = 0; },
    setMode(m) { if (m === mode) return; if (m === 'battle' || mode === 'off') { bar = 0; restart = true; t = tension; } mode = m; nextBar = m === 'off' ? 0 : nextBar; },
    setTension(v) { tension = v; },
    get mode() { return mode; }, get voices() { return voices; }, get bar() { return bar; },
  };
}

// The score through the same chain the live game uses, faster than real time, for checks. `plan(seconds)` is what the game would be telling it then
export async function renderScore(seconds, plan, rng, rate = 44100, musicLevel = .7) {
  const ctx = new OfflineAudioContext(2, Math.round(seconds * rate), rate);
  const noise = ctx.createBuffer(1, rate * 2, rate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rng() * 2 - 1;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ctx.destination);
  const master = ctx.createGain(); master.gain.value = .8; master.connect(comp);
  const bus = ctx.createGain(); bus.gain.value = musicLevel; bus.connect(master);
  const score = createScore(ctx, bus, noise, rng), stung = new Set(); const started = performance.now();
  for (let now = 0; now < seconds; now += .25) { const p = plan(now); score.setMode(p.mode); score.setTension(p.tension); if (p.sting != null && !stung.has(p.sting)) { stung.add(p.sting); score.sting(p.sting === 'win', now); } score.update(now); }
  const buf = await ctx.startRendering();
  return { left: buf.getChannelData(0), right: buf.getChannelData(1), rate, voices: score.voices, renderMs: performance.now() - started };
}
