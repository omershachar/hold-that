// The score: per-map adaptive soundtracks, all synthesized in WebAudio.
// Every map and mode has its own harmonic mode, chord progression, timbre, and tension rhythm, all from the seven notes of D major (Ionian, Dorian, Phrygian, Lydian, Mixolydian, Aeolian).
// Title and battle are one timeline, and tension only adds a soft pulse and a little brightness: the music stays under the effects, which carry information.
// Seven notes hold two semitones, F# against G and C# against D. Inside FORM no chord with F# follows one with G and C# stays out, so its cross-fades are clean; the other themes do put such chords side by side
// (F#m then G in The Deep), and so can a change of theme, and for the XFADE seconds both sound they rub a little. A new chord is chosen with that in mind.
// planBar is the notes as a pure function, so a test can check them with no browser. A small fixed number of voices sound at once.

export const BPM = 66, BEAT = 60 / BPM, BAR = 4 * BEAT, CHORD_BARS = 2, XFADE = 3, AHEAD = 2, BED_AHEAD = 16, MARGIN = .02;

const ch = (name, bass, pad, bell) => ({ name, bass, pad, bell });

// Shared modal voicings (all pitch classes in {1,2,4,6,7,9,11})
const D   = [57, 62, 64, 66], Bm  = [57, 59, 62, 66], A4  = [57, 62, 64, 71], G   = [55, 59, 62, 69],
      Em  = [55, 59, 62, 64], Fsm = [54, 57, 61, 64], A   = [57, 61, 64, 69], D2  = [50, 57, 62, 66],
      Bm2 = [54, 59, 62, 69], G2  = [55, 59, 62, 66], Em2 = [52, 59, 62, 66];

export const FORM = [
  ch('D', 50, D, [74, 76, 78]), ch('Bm', 47, Bm, [78, 74, 71]), ch('A4', 45, A4, [71, 69, 74]), ch('G', 43, G, [74, 71, 69]),
  ch('Em', 40, Em, [71, 74, 76]), ch('A4', 45, A4, [76, 74, 71]), ch('D', 50, D, [69, 74, 76]), ch('Bm', 47, Bm, [78, 74, 71]),
  ch('A4', 45, A4, [69, 71, 74]), ch('Em', 40, Em, [76, 71, 74]), ch('G', 43, G, [74, 71, 69]), ch('A4', 45, A4, [71, 74, 76]),
];

// Per-map soundtrack palettes: distinct mode, chords, bell pattern, filter colour, bass timbre, pulse character
export const THEMES = {
  // The Sphere (D Ionian): weightless, shimmering glass-dome minimalism
  sphere: {
    form: FORM,
    bellBeats: [1, 4, 6], bellLen: 2.6, bellType: 'sine',
    padType: 'sawtooth', bassType: 'triangle', pulseType: 'triangle',
    filter: 640, filterRise: 520, pulsePeak: 0.14, baseMotion: 0,
  },
  // Steel Cube (B Aeolian): brooding, tight industrial tactical tension
  steel: {
    form: [
      ch('Bm', 47, Bm2, [71, 74, 73]), ch('G', 43, G, [71, 69, 66]), ch('Em', 40, Em2, [71, 74, 76]), ch('F#m', 42, Fsm, [73, 71, 69]),
      ch('Bm', 47, Bm, [74, 71, 66]), ch('A', 45, A4, [73, 71, 69]), ch('G', 43, G2, [74, 71, 69]), ch('F#m', 42, Fsm, [73, 69, 66]),
    ],
    bellBeats: [0.5, 3, 5.5], bellLen: 1.8, bellType: 'triangle',
    padType: 'sawtooth', bassType: 'sawtooth', pulseType: 'square',
    filter: 490, filterRise: 480, pulsePeak: 0.13, baseMotion: 0.08,
  },
  // The Deep (F# Phrygian): dark cavernous synth-noir with distant sonar chimes
  deep: {
    form: [
      ch('F#m', 42, Fsm, [78, 73, 71]), ch('G', 43, G2, [79, 74, 71]), ch('Em', 40, Em, [76, 71, 69]), ch('F#m', 42, Fsm, [73, 78, 76]),
      ch('Bm', 47, Bm2, [74, 71, 66]), ch('G', 43, G, [71, 69, 66]), ch('Em', 40, Em2, [74, 71, 67]), ch('F#m', 42, Fsm, [73, 71, 66]),
    ],
    bellBeats: [2, 6], bellLen: 3.4, bellType: 'sine',
    padType: 'triangle', bassType: 'sine', pulseType: 'sine',
    filter: 410, filterRise: 440, pulsePeak: 0.16, baseMotion: 0.04,
  },
  // The Hull (A Mixolydian): bold, driving heroic ship-deck action
  hull: {
    form: [
      ch('A', 45, A, [76, 73, 74]), ch('G', 43, G, [74, 71, 69]), ch('D', 50, D2, [74, 78, 81]), ch('A4', 45, A4, [76, 74, 73]),
      ch('Bm', 47, Bm, [78, 74, 71]), ch('G', 43, G2, [74, 71, 74]), ch('D', 50, D, [76, 74, 71]), ch('A', 45, A, [73, 76, 74]),
    ],
    bellBeats: [0, 2.5, 5], bellLen: 2.0, bellType: 'triangle',
    padType: 'sawtooth', bassType: 'sawtooth', pulseType: 'triangle',
    filter: 720, filterRise: 560, pulsePeak: 0.17, baseMotion: 0.12,
  },
  // Sword Duel / Dojo (E Dorian): razor-sharp minimalist standoff with plucked harmonic accents
  dojo: {
    form: [
      ch('Em', 40, Em2, [76, 79, 78]), ch('A4', 45, A4, [76, 74, 71]), ch('D', 50, D, [74, 76, 78]), ch('Bm', 47, Bm, [74, 71, 69]),
      ch('Em', 40, Em, [79, 76, 74]), ch('G', 43, G, [74, 71, 69]), ch('A4', 45, A4, [73, 74, 76]), ch('Em', 40, Em2, [71, 74, 76]),
    ],
    bellBeats: [1.5, 5], bellLen: 1.4, bellType: 'triangle',
    padType: 'triangle', bassType: 'sine', pulseType: 'sine',
    filter: 560, filterRise: 460, pulsePeak: 0.14, baseMotion: 0,
  },
  // Dead Orbit (Survival / Horror): unsettling dark pedal & heartbeat pulse
  orbit: {
    form: [
      ch('F#m', 42, Fsm, [73, 71, 67]), ch('G', 43, G2, [74, 71, 66]), ch('F#m', 42, Fsm, [71, 69, 66]), ch('Em', 40, Em, [71, 67, 64]),
      ch('Bm', 47, Bm2, [71, 69, 66]), ch('G', 43, G, [69, 67, 66]), ch('Em', 40, Em2, [71, 69, 64]), ch('F#m', 42, Fsm, [73, 71, 69]),
    ],
    bellBeats: [3, 6.5], bellLen: 2.8, bellType: 'sine',
    padType: 'sawtooth', bassType: 'sawtooth', pulseType: 'sine',
    filter: 370, filterRise: 390, pulsePeak: 0.18, baseMotion: 0.15,
  },
  // City / Rooftops / Playground (G Lydian): upbeat, airy kinetic parkour groove
  city: {
    form: [
      ch('G', 43, G2, [74, 78, 76]), ch('A', 45, A, [76, 73, 74]), ch('Bm', 47, Bm, [78, 74, 71]), ch('D', 50, D, [76, 74, 71]),
      ch('Em', 40, Em2, [74, 76, 79]), ch('A4', 45, A4, [76, 74, 73]), ch('G', 43, G, [74, 71, 74]), ch('D', 50, D2, [78, 76, 74]),
    ],
    bellBeats: [0.5, 2.5, 5.5], bellLen: 1.9, bellType: 'sine',
    padType: 'sawtooth', bassType: 'triangle', pulseType: 'triangle',
    filter: 740, filterRise: 500, pulsePeak: 0.15, baseMotion: 0.12,
  },
  // Police Chase (B Minor urgent pursuit): gritty, tight relentless drive
  chase: {
    form: [
      ch('Bm', 47, Bm2, [74, 73, 71]), ch('A', 45, A, [73, 71, 69]), ch('G', 43, G2, [71, 74, 76]), ch('F#m', 42, Fsm, [73, 76, 73]),
      ch('Em', 40, Em, [76, 74, 71]), ch('F#m', 42, Fsm, [73, 71, 69]), ch('G', 43, G, [74, 76, 78]), ch('A', 45, A4, [76, 74, 73]),
    ],
    bellBeats: [0, 2, 4.5], bellLen: 1.2, bellType: 'triangle',
    padType: 'sawtooth', bassType: 'sawtooth', pulseType: 'square',
    filter: 520, filterRise: 620, pulsePeak: 0.16, baseMotion: 0.35,
  },
};

// Which theme a world has. The chase is its phase and not whether one sees him this moment (chase.seen): they are after him until nobody has seen him for CHASE.lose seconds (sim/chase.js), so a corner
// turned does not flip the music; and the arrest is the end of the same chase. The city's maps come before the sword duel, for every one of them is made as a duel, most of them with swords
export function themeFor(world) {
  if (!world) return 'sphere';
  const { map, chase } = world;
  if (chase && (chase.phase === 'run' || chase.phase === 'caught')) return 'chase';
  if (map === 'city' || map === 'playground' || map === 'rooftops' || map === 'opencity') return 'city';
  if (map === 'penthouse') return 'sphere'; // (the calm one, the title's)
  if (world.arena === 'survival') return 'orbit';
  if (map === 'dojo' || (world.arena === 'duel' && world.arms === 'blades')) return 'dojo';
  if (map === 'steel' || map === 'cube') return 'steel';
  if (map === 'deep') return 'deep';
  if (map === 'hull') return 'hull';
  return 'sphere';
}

const PULSE_LEN = .36;
const themeOf = name => THEMES[name] || THEMES.sphere;
const chordIndex = (bar, form = FORM) => Math.floor(bar / CHORD_BARS) % form.length;
export const chordAt = (bar, theme = 'sphere') => { const f = themeOf(theme).form; return f[chordIndex(bar, f)]; };

// One bar: [{ kind, at (seconds into the bar), len, m, ... }]. motion is 0..1, how much of the battle's pulse is in; enter brings the pads and the bass in mid-chord after a gap
export function planBar(bar, { motion = 0, enter = false, theme = 'sphere' } = {}) {
  const th = themeOf(theme), c = chordAt(bar, theme), inChord = bar % CHORD_BARS, top = inChord === 0, notes = [];
  if (top || enter) c.pad.forEach((m, voice) => notes.push({ kind: 'pad', at: 0, len: (CHORD_BARS - inChord) * BAR + XFADE, m, voice }));
  if (top || enter) notes.push({ kind: 'bass', at: 0, len: (CHORD_BARS - inChord) * BAR, m: c.bass });
  c.bell.forEach((m, i) => {
    const bb = th.bellBeats[i]; if (bb === undefined) return;
    const b = bb - inChord * 4;
    if (b >= 0 && b < 4) notes.push({ kind: 'bell', at: b * BEAT, len: th.bellLen, m });
  });
  if (motion >= .1) {
    const step = motion >= .55 ? .5 : 1;
    for (let b = 0; b < 4; b += step) {
      // slight rhythmic accent pattern per theme while keeping pulse under 6 notes/sec
      const m = (theme === 'chase' || theme === 'steel') && b % 1 ? c.bass + 12 : c.pad[0];
      notes.push({ kind: 'pulse', at: b * BEAT, len: PULSE_LEN, m, peak: b % 1 ? .68 : 1 });
    }
  }
  return notes;
}

// The end of a battle: a soft chord and two bell notes, or one and one
export const STING_LEN = 2.2;
export function stingPlan(win) {
  return win ? [{ m: 62, at: 0, len: 2.2 }, { m: 66, at: .1, len: 2.1 }, { m: 69, at: .2, len: 2 }, { m: 74, at: .4, len: 1.7, bell: true }, { m: 78, at: .8, len: 1.4, bell: true }]
    : [{ m: 50, at: 0, len: 2 }, { m: 59, at: .1, len: 1.9 }, { m: 62, at: .2, len: 1.8 }, { m: 66, at: .3, len: 1.7 }, { m: 71, at: .7, len: 1.4, bell: true }];
}

// Which bar starts are due. A bar whose moment has passed is skipped whole, never crammed in late, and the grid stays where the audio clock says it is
export function dueBars(nextAt, now, ahead = AHEAD, len = BAR, margin = MARGIN) {
  const skipped = nextAt < now + margin ? Math.ceil((now + margin - nextAt) / len) : 0, play = []; nextAt += skipped * len;
  while (nextAt < now + ahead) { play.push(nextAt); nextAt += len; }
  return { play, skipped, nextAt };
}

// The title's far-away battle: the shots of span k (DISTANT_SPAN seconds of the audio clock), from a seed and nothing else, so the same seed is the same battle.
// A span holds one volley of one to four shots from one side of the room, or nothing: [{ at (seconds into the span), pan, pitch, level }], never two closer than DISTANT_GAP
export const DISTANT_SPAN = 6, DISTANT_GAP = .14;
export function distantPlan(seed, k) {
  let s = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(k + 1, 0xc2b2ae35)) >>> 0;
  const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  if (r() < .3) return [];
  const n = 1 + Math.floor(r() * 4), side = r() < .5 ? -1 : 1, shots = []; let at = r() * (DISTANT_SPAN - 2.2);
  for (let i = 0; i < n; i++) { shots.push({ at, pan: side * (.55 + .4 * r()), pitch: .7 + .6 * r(), level: .35 + .65 * r() }); at += DISTANT_GAP + .5 * r(); }
  return shots;
}

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const CURVE = 32, FADE_IN = new Float32Array(CURVE), FADE_OUT = new Float32Array(CURVE); // equal power, so a cross-fade has no dip or bump
for (let i = 0; i < CURVE; i++) { const x = i / (CURVE - 1) * Math.PI / 2; FADE_IN[i] = Math.sin(x); FADE_OUT[i] = Math.cos(x); }
FADE_IN[0] = 0; FADE_OUT[CURVE - 1] = 0;
const LEVEL = .41, LOW = .5, DARK = .6, PAD_LEVEL = .05, BASS_PEAK = .06, BELL_PEAK = .032; // under the effects, which carry information
// What a mode is as a level: 'off' is silent, 'low' (a battle lost or drawn) half as loud, every other mode the music as it is
export const modeLevel = mode => mode === 'off' ? 0 : mode === 'low' ? LEVEL * LOW : LEVEL;

export function createScore(ctx, out) {
  let mode = 'off', theme = 'sphere', want = 'sphere', tension = 0, motion = 0, bar = 0, pulseBar = 0, nextAt = 0, lastTone = 0, toneAt = 0, padChord = -1, padUntil = 0, holdUntil = 0, silent = false, lastGain = -1, voices = 0, skipped = 0;
  const log = [];
  const node = (type, props, dest) => { const n = ctx['create' + type](); for (const k in props) n[k].value = props[k]; if (dest) n.connect(dest); return n; };
  const filter = (type, frequency, Q, dest) => { const f = node('BiquadFilter', { frequency, Q }, dest); f.type = type; return f; };
  const band = node('Gain', { gain: 0 }, out), mix = node('Gain', { gain: 1 }, band), stingBus = node('Gain', { gain: 1 }, out);
  const damp = filter('lowpass', 1800, .5, null), wet = node('Gain', { gain: .32 }, band), fb = node('Gain', { gain: .36 }), dl = node('Delay', { delayTime: .31 }), dr = node('Delay', { delayTime: .47 });
  // the room is two long soft echoes on the music's own bus: a slider at 0 must not leave a tail running through the effects' reverb
  mix.connect(damp); damp.connect(dl); damp.connect(dr); dl.connect(wet); dr.connect(wet); dr.connect(fb); fb.connect(damp);
  const pan = (p, dest = mix) => node('StereoPanner', { pan: p }, dest);
  // the filter breathes, very slowly: it is what keeps a long chord from sounding parked
  const lfo = node('Oscillator', { frequency: .06 }), lfoG = node('Gain', { gain: 70 }); lfo.connect(lfoG); lfo.start();
  // Everything a theme sounds through is its own, its filters and its pulse too, and all of it ends in one gain: a new theme gets a new bed, and the old one goes out in its own colour. src: what it has laid
  const makeBed = () => {
    const all = node('Gain', { gain: 1 }, mix), padF = filter('lowpass', 640, .5, all), padBus = node('Gain', { gain: PAD_LEVEL }, padF), pulseG = node('Gain', { gain: 0 }, all); lfoG.connect(padF.frequency);
    return { all, padF, padL: pan(-.32, padBus), padR: pan(.32, padBus), bassF: filter('lowpass', 320, .5, all), bellBus: pan(.15, all), pulseG, pulseF: filter('lowpass', 880, .6, pulseG), src: [] };
  };
  let bed = makeBed(), laying = null;

  const tone = (type, m, at, end, dest, det = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = mtof(m); o.detune.value = det; o.connect(dest); o.start(at); o.stop(end); voices++; if (laying) laying.push({ o, end }); };
  // every envelope starts at 0 and ends at 0, and takes its time doing both: no clicks
  const gainEnv = (at, a, peak, len, dest) => { const g = ctx.createGain(); g.gain.value = 0; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + a); g.gain.exponentialRampToValueAtTime(peak * .03, at + len - .06); g.gain.linearRampToValueAtTime(0, at + len); g.connect(dest); return g; };
  const pad = (n, at) => {
    const th = themeOf(theme), g = ctx.createGain(); g.gain.value = 0; g.gain.setValueCurveAtTime(FADE_IN, at, XFADE); g.gain.setValueCurveAtTime(FADE_OUT, at + n.len - XFADE, XFADE); g.connect(n.voice % 2 ? bed.padR : bed.padL);
    tone(th.padType, n.m, at, at + n.len + .01, g, -4.5); tone(th.padType, n.m, at, at + n.len + .01, g, 4.5);
  };
  const bell = (m, at, len, peak, dest) => {
    const th = themeOf(theme), g = gainEnv(at, .02, peak, len, dest), g2 = gainEnv(at, .02, peak * .2, len * .5, dest);
    tone(th.bellType, m, at, at + len + .01, g); tone('sine', m + 12, at, at + len * .5 + .01, g2);
  };
  const play = {
    pad,
    bass: (n, at) => tone(themeOf(theme).bassType, n.m, at, at + n.len + .01, gainEnv(at, .9, BASS_PEAK, n.len, bed.bassF)),
    bell: (n, at) => bell(n.m, at, n.len, BELL_PEAK, bed.bellBus),
    pulse: (n, at) => tone(themeOf(theme).pulseType, n.m, at, at + n.len + .01, gainEnv(at, .025, n.peak, n.len, bed.pulseF)),
  };

  // the log is kept in the order it sounds: the pulse is laid late, under bars already laid
  const note = (n, t, by, b) => { laying = bed.src; play[n.kind](n, t); laying = null; let i = log.length; while (i && log[i - 1].at > t) i--; log.splice(i, 0, { kind: n.kind, m: n.m, at: t, by, bar: b }); };
  // Another theme. The bed is laid BED_AHEAD seconds ahead, so left alone it would play on for up to that long under the new one's pulse: it is faded out over XFADE and its sources stopped there,
  // and the new one enters on the next beat, at the top of a chord, so a pulse that is going keeps its step. The bar count only goes on, never back. With nothing sounding there is nothing to fade
  function change(now) {
    theme = want; padChord = -1; if (!nextAt || now > padUntil) return;
    const old = bed, first = now + .06, at = nextAt - Math.floor((nextAt - first) / BEAT) * BEAT, end = at + XFADE; bed = makeBed();
    old.all.gain.setValueCurveAtTime(FADE_OUT, at, XFADE); const live = old.src.filter(s => s.end > now), gone = () => { old.all.disconnect(); lfoG.disconnect(old.padF.frequency); }; let left = live.length; if (!left) gone();
    for (const s of live) { s.o.onended = () => { if (!--left) gone(); }; if (s.end > end) s.o.stop(end + .02); }
    for (let i = log.length; i--;) if (log[i].at >= at) log.splice(i, 1); // (what the new bed plays instead)
    bar = pulseBar = Math.ceil(pulseBar / CHORD_BARS) * CHORD_BARS; nextAt = at; padUntil = 0; bed.padF.frequency.value = lastTone = colour(); toneAt = now;
  }
  // the pads, the bass and the bell are the same in every mode, so they are laid BED_AHEAD seconds ahead: a main thread stalled for less than that (a big room being built) loses nothing
  function playBed(at, now) {
    const th = themeOf(theme), c = chordIndex(bar, th.form), enter = padChord !== c || at >= padUntil - XFADE;
    for (const n of planBar(bar, { enter, theme })) { const t = at + n.at; note(n, t, now, bar); if (n.kind === 'pad') { padChord = c; padUntil = t + n.len; } }
    if (log.length > 400) log.splice(0, log.length - 400); bed.src = bed.src.filter(s => s.end > now);
  }
  // the mode is a level and a colour, written the moment it changes and never waiting for a bar: 'off' is silent, 'low' (a battle lost) is half as loud and darker, anything else is the music as it is
  const colour = () => { const th = themeOf(theme); return th.filter * (mode === 'low' ? DARK : 1) + th.filterRise * motion; };
  // the pulse follows the battle's tension by the bar, so it is laid only AHEAD seconds ahead, and comes and goes over several bars
  function playPulse(b, at, now) {
    const th = themeOf(theme), aim = mode === 'battle' ? Math.max(th.baseMotion, tension) : 0;
    motion += (aim - motion) * .35; if (motion < .005) motion = 0;
    bed.pulseG.gain.setTargetAtTime(th.pulsePeak * motion, at, 2);
    bed.padF.frequency.setTargetAtTime(lastTone = colour(), toneAt = at, 3);
    for (const n of planBar(b, { motion, theme })) if (n.kind === 'pulse') note(n, at + n.at, now, b);
  }
  function fade(now) {
    const hold = now < holdUntil, g = silent || hold ? 0 : modeLevel(mode);
    if (g !== lastGain) { band.gain.setTargetAtTime(g, now, g ? 1.5 : silent ? .03 : hold ? .35 : 1.2); lastGain = g; } // never cancels: each target starts from wherever the gain is, so there is no jump
    if (colour() !== lastTone) bed.padF.frequency.setTargetAtTime(lastTone = colour(), toneAt = Math.max(now, toneAt + .01), 1.5); // after the last one written, or that one would undo it
  }
  // call often: lays down the bars that begin in the next BED_AHEAD seconds, on the audio clock, and the pulse of those in the next AHEAD
  function update(now) {
    silent = false; if (want !== theme) change(now); fade(now); if (mode === 'off') return;
    if (!nextAt || (nextAt < now && now > padUntil)) { nextAt = now + .06; pulseBar = bar; } // nothing is sounding, so there is no grid to keep
    const d = dueBars(nextAt, now, BED_AHEAD); bar += d.skipped; skipped += d.skipped; nextAt = d.nextAt;
    for (const at of d.play) { playBed(at, now); bar++; }
    const p = dueBars(nextAt - (bar - pulseBar) * BAR, now); pulseBar += p.skipped;
    for (const at of p.play) { if (pulseBar < bar) playPulse(pulseBar, at, now); pulseBar++; }
  }
  // the end of a battle, over the top: the music steps back for one soft chord and comes back on its own
  function sting(win, now) {
    holdUntil = now + STING_LEN; fade(now);
    const f = filter('lowpass', win ? 1500 : 800, .5, stingBus), at = now + .03;
    for (const n of stingPlan(win)) { if (n.bell) bell(n.m, at + n.at, n.len, BELL_PEAK * 1.3, f); else tone('triangle', n.m, at + n.at, at + n.at + n.len + .01, gainEnv(at + n.at, .25, win ? .05 : .042, n.len, f)); }
  }
  return {
    update, sting,
    silence(now) { silent = true; fade(now); },
    setMode(m) { mode = m; },
    setTheme(th) { want = THEMES[th] ? th : 'sphere'; }, // (the change is update's: it knows the time)
    setTension(v) { tension = v; },
    get mode() { return mode; }, get theme() { return theme; }, get voices() { return voices; }, get bar() { return bar; }, get skipped() { return skipped; }, log,
  };
}

// The score through the same chain the live game uses, faster than real time, for checks. `plan(seconds)` is what the game would be telling it then; stall is a stretch where the timer never fired
export async function renderScore(seconds, plan, { rate = 44100, level = .7, stall = null, theme = 'sphere' } = {}) {
  const ctx = new OfflineAudioContext(2, Math.round(seconds * rate), rate);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ctx.destination);
  const master = ctx.createGain(); master.gain.value = .8; master.connect(comp);
  const bus = ctx.createGain(); bus.gain.value = level; bus.connect(master);
  const score = createScore(ctx, bus), stung = new Set();
  score.setTheme(theme);
  for (let now = 0; now < seconds; now += .25) {
    if (stall && now >= stall.at && now < stall.at + stall.dur) continue;
    const p = plan(now);
    if (p.theme) score.setTheme(p.theme);
    score.setMode(p.mode); score.setTension(p.tension);
    if (p.sting != null && !stung.has(p.sting)) { stung.add(p.sting); score.sting(p.sting === 'win', now); }
    if (p.silence) score.silence(now); else score.update(now);
  }
  const buf = await ctx.startRendering();
  return { left: buf.getChannelData(0), right: buf.getChannelData(1), rate, voices: score.voices, skipped: score.skipped, log: score.log };
}
