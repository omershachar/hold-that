// All sound is synthesized with WebAudio: layered weapons & reloads, physical ropes & movement, distinct sword tiers, per-map room acoustics, and the adaptive map soundtracks in score.js.
import { clamp } from '../sim/index.js';
import { SET } from './settings.js';
import { createScore, renderScore, distantPlan, DISTANT_SPAN } from './score.js';
import { leadOf, mgAt } from './soundgate.js';

const STAGE_FAR = 0.06, STAGE_WET = 0.12, STAGE_LP = 700, STAGE_OPEN = 18000; // the effects behind the title: dry level, send into far reverb, low-pass, and open
export const MUSIC_HERE = { on: true }; // off in the second half of a game for two (duoseat.js): one music for one room
const FAR_PEAK = 0.1; // the title's far-away shots, before their low-pass: well under the music

// Per-map room acoustics: reverb length, decay, brightness, early reflection tone, wet send scale, and ambient bed profile
const ROOMS = {
  sphere:   { dur: 2.3, decay: 2.7, damp: 6400, wet: 0.27, f1: 58, f2: 61.2, lp: 155, airF: 1100, airQ: 0.5, airG: 0.011, hum: 0.042 },
  steel:    { dur: 2.4, decay: 2.5, damp: 3600, wet: 0.30, f1: 47, f2: 50.5, lp: 130, airF: 680,  airQ: 0.45, airG: 0.014, hum: 0.050 },
  deep:     { dur: 3.9, decay: 1.8, damp: 2100, wet: 0.38, f1: 36, f2: 38.4, lp: 95,  airF: 420,  airQ: 0.6,  airG: 0.016, hum: 0.055 },
  hull:     { dur: 0.9, decay: 5.2, damp: 2400, wet: 0.14, f1: 41, f2: 43.1, lp: 110, airF: 320,  airQ: 0.7,  airG: 0.008, hum: 0.045 },
  dojo:     { dur: 1.7, decay: 3.2, damp: 4600, wet: 0.24, f1: 55, f2: 55.6, lp: 120, airF: 850,  airQ: 0.5,  airG: 0.007, hum: 0.025 },
  city:     { dur: 1.4, decay: 3.8, damp: 4200, wet: 0.18, f1: 52, f2: 54.0, lp: 115, airF: 920,  airQ: 0.35, airG: 0.018, hum: 0.032 },
  home:     { dur: 0.5, decay: 6.0, damp: 5200, wet: 0.08, f1: 52, f2: 52.6, lp: 90,  airF: 360,  airQ: 0.3,  airG: 0.005, hum: 0.010 }, // (the penthouse: a room with the city far under it)
};
const roomKey = map => map === 'sphere' ? 'sphere' : map === 'deep' ? 'deep' : map === 'hull' ? 'hull' : map === 'dojo' ? 'dojo' : (map === 'city' || map === 'playground' || map === 'rooftops' || map === 'opencity') ? 'city' : map === 'penthouse' ? 'home' : 'steel';

export const Audio = (() => {
  let ctx = null, master = null, sfxBus = null, uiBus = null, sfxOut = null, subF = null, stageG = null, stageF = null, stageW = null;
  let verbFar = null, farStage = true, musicBus = null, musicDuck = null, verb = null, verbG = null, verbLp = null, noise = null, driveCurve = null, muted = false;
  let humG = null, humO1 = null, humO2 = null, humLp = null, airBp = null, airG = null, curRoom = 'steel', underwater = false, nextDist = 0;
  const irCache = new Map();

  function makeIR(cfg) {
    const len = Math.floor(ctx.sampleRate * cfg.dur), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const b = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / ctx.sampleRate;
        const early = (i === Math.floor(0.017 * ctx.sampleRate) || i === Math.floor(0.031 * ctx.sampleRate) || i === Math.floor(0.047 * ctx.sampleRate)) ? 0.35 : 0;
        b[i] = ((Math.random() * 2 - 1) * Math.exp(-t * cfg.decay) * (t < 0.008 ? t * 125 : 1) * (1 + 0.25 * Math.sin(i * 0.0018 + ch * 1.4))) + early * (ch ? -1 : 1);
      }
    }
    return ir;
  }
  function makeDrive(k = 2.6) {
    // an odd number of points, so the middle one is exactly 0: with an even number silence comes out as a small steady push, and every shot starts and ends with a click
    const n = 513, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (2 * i) / (n - 1) - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); }
    return c;
  }

  function init() {
    if (ctx) { wake(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -13; comp.knee.value = 14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.16; comp.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.82; master.connect(comp);
    sfxBus = ctx.createGain(); sfxBus.gain.value = SET.sfx / 100;
    // underwater low-pass sits before stage filter; wide open on land, ~420 Hz submerged
    subF = ctx.createBiquadFilter(); subF.type = 'lowpass'; subF.Q.value = 0.65; subF.frequency.value = underwater ? 420 : STAGE_OPEN;
    /* the stage every effect goes through on its way out. Behind the title and its menus the battle on screen is far away: STAGE_FAR of its level through a low-pass, and most of what is heard
       is a second reverb. far(false) opens it for a battle of your own. Its three values only ever glide, so nothing clicks. A menu's click goes round it (uiBus), on the same slider */
    sfxOut = ctx.createGain(); sfxOut.connect(master);
    uiBus = ctx.createGain(); uiBus.gain.value = SET.sfx / 100; uiBus.connect(master);
    stageF = ctx.createBiquadFilter(); stageF.type = 'lowpass'; stageF.Q.value = 0.4; stageF.frequency.value = farStage ? STAGE_LP : STAGE_OPEN;
    stageG = ctx.createGain(); stageG.gain.value = farStage ? STAGE_FAR : 1;
    stageW = ctx.createGain(); stageW.gain.value = farStage ? STAGE_WET : 0;
    sfxBus.connect(subF); subF.connect(stageF); stageF.connect(stageG); stageG.connect(sfxOut); stageF.connect(stageW);

    musicDuck = ctx.createGain(); musicDuck.gain.value = 1; musicDuck.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = musicLevel(); musicBus.connect(musicDuck);

    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    driveCurve = makeDrive(2.8);

    const cfg = ROOMS[curRoom] || ROOMS.steel;
    const ir = makeIR(cfg); irCache.set(curRoom, ir);
    verb = ctx.createConvolver(); verb.buffer = ir;
    verbLp = ctx.createBiquadFilter(); verbLp.type = 'lowpass'; verbLp.frequency.value = cfg.damp;
    verbG = ctx.createGain(); verbG.gain.value = cfg.wet;
    verb.connect(verbLp); verbLp.connect(verbG); verbG.connect(sfxBus);

    verbFar = ctx.createConvolver(); verbFar.buffer = ir; stageW.connect(verbFar); verbFar.connect(sfxOut);

    // Room ambient bed (tuned per map via setRoom)
    humO1 = ctx.createOscillator(); humO2 = ctx.createOscillator();
    humO1.type = 'sawtooth'; humO2.type = 'sawtooth'; humO1.frequency.value = cfg.f1; humO2.frequency.value = cfg.f2;
    humLp = ctx.createBiquadFilter(); humLp.type = 'lowpass'; humLp.frequency.value = cfg.lp;
    humG = ctx.createGain(); humG.gain.value = 0.0;
    humO1.connect(humLp); humO2.connect(humLp); humLp.connect(humG); humG.connect(sfxBus);
    humO1.start(); humO2.start();
    const air = ctx.createBufferSource(); air.buffer = noise; air.loop = true;
    airBp = ctx.createBiquadFilter(); airBp.type = 'bandpass'; airBp.frequency.value = cfg.airF; airBp.Q.value = cfg.airQ;
    airG = ctx.createGain(); airG.gain.value = cfg.airG;
    air.connect(airBp); airBp.connect(airG); airG.connect(humG); air.start();
    humG.gain.linearRampToValueAtTime(cfg.hum, ctx.currentTime + 2);
    Music.start();
  }

  let held = false; // (a game for two is open over this one: together.js)
  // a page that opens silent is 'suspended'; a call or an app switch on iOS leaves it 'interrupted'. Only a real gesture or the page's return brings either back
  function wake() { if (ctx && ctx.state !== 'running' && !document.hidden && !held) ctx.resume().catch(() => { }); }
  // the audio clock stops with the page: the score asks for nothing while it is away, and what it had laid down plays on from there, with no backlog. (back before the suspend settled: wake once it has)
  function pageShown() { if (!ctx) return; if (document.hidden || held) ctx.suspend().then(wake, () => { }); else wake(); }
  function hold(on) { held = on; pageShown(); }
  const soon = () => ctx.currentTime + leadOf(ctx.baseLatency); // when a sound asked for now begins (soundgate.js)
  const ok = () => ctx && !muted && !document.hidden && !held;
  let vac = false; const musicLevel = () => !vac && SET.musicOn && MUSIC_HERE.on ? SET.music / 100 : 0;
  const jit = (r = 0.04) => 1 + (Math.random() * 2 - 1) * r;

  function setRoom(map) {
    const k = roomKey(map);
    if (k === curRoom && ctx) return;
    curRoom = k;
    if (!ctx) return;
    const cfg = ROOMS[k] || ROOMS.steel, t = ctx.currentTime;
    let ir = irCache.get(k); if (!ir) { ir = makeIR(cfg); irCache.set(k, ir); }
    verb.buffer = ir;
    verbLp.frequency.setTargetAtTime(cfg.damp, t, 0.25);
    verbG.gain.setTargetAtTime(cfg.wet, t, 0.25);
    humO1.frequency.setTargetAtTime(cfg.f1, t, 0.6);
    humO2.frequency.setTargetAtTime(cfg.f2, t, 0.6);
    humLp.frequency.setTargetAtTime(cfg.lp, t, 0.6);
    airBp.frequency.setTargetAtTime(cfg.airF, t, 0.6);
    airBp.Q.setTargetAtTime(cfg.airQ, t, 0.6);
    airG.gain.setTargetAtTime(cfg.airG, t, 0.6);
    humG.gain.setTargetAtTime(cfg.hum, t, 0.8);
  }

  function setUnderwater(on) {
    on = !!on;
    if (on === underwater) return;
    underwater = on;
    if (!ctx || !subF) return;
    subF.frequency.setTargetAtTime(on ? 420 : STAGE_OPEN, ctx.currentTime, on ? 0.08 : 0.14);
  }

  function duck(amt = 0.22, holdSec = 0.16) {
    if (!ctx || !musicDuck || !ok()) return;
    const t = soon(), g = musicDuck.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(clamp(1 - amt, 0.55, 1), t, 0.015);
    g.setTargetAtTime(1, t + holdSec, 0.22);
  }

  function env(g, t, a, peak, d) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  // how far off the next sound is, 0 to 1: main.js sfx sets it before the sound and clears it after. Every sound takes it as its own default, so its level, its muffling and its duck all know it
  function setDist(d = 0) { nextDist = clamp(d || 0, 0, 1); }

  // Distance-aware stereo output: dist in [0, 1] rolls off highs naturally and increases room echo
  function out(pan, wet = 0.6, dist = nextDist) {
    nextDist = 0;
    const p = ctx.createStereoPanner(), nodes = [p]; p.pan.value = clamp(pan, -1, 1); p.shot = { left: 0, driven: false, nodes };
    const d = clamp(dist || 0, 0, 1);
    const dryDest = d > 0.08 ? (() => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 18000 * Math.pow(0.09, d); f.Q.value = 0.5; f.connect(sfxBus); nodes.push(f); return f; })() : sfxBus;
    p.connect(dryDest);
    const wAmt = wet > 0 ? clamp(wet + d * 0.35, 0, 1.15) : 0;
    if (wAmt > 0) { const w = ctx.createGain(); w.gain.value = wAmt; p.connect(w); w.connect(verb); nodes.push(w); }
    return p;
  }

  // The bite of a shot: what goes into it is at the level the sound was made at, whatever its volume, and the volume comes after. Before it, a quiet shot would leave the curve nearly as loud as a near one
  function drive(dest, vol) {
    const s = ctx.createWaveShaper(), g = ctx.createGain(); s.curve = driveCurve; s.oversample = 'none'; g.gain.value = vol; s.connect(g); g.connect(dest);
    s.shot = dest.shot; s.shot.driven = true; s.shot.nodes.push(s, g); return s;
  }
  // a shot with a shaper in it is taken apart when its last source has ended: a machine gun would leave fourteen a second. Only those: everything in them is laid by burst, tone and partials, which count
  // themselves here, and the other sounds have sources of their own that this count does not know
  function counted(o, dest) { const k = dest.shot; if (!k) return; k.left++; o.onended = () => { if (!--k.left && k.driven) for (const n of k.nodes) n.disconnect(); }; }

  function burst(t, dur, filterType, freq, peak, dest, q = 1) {
    const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true;
    const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); env(g, t, 0.0025, peak, dur);
    n.connect(f); f.connect(g); g.connect(dest); counted(n, dest);
    n.start(t, Math.random() * Math.max(0, noise.duration - dur - 0.05));
    n.stop(t + dur + 0.05);
  }

  function tone(type, f0, f1, t, a, peak, d, dest) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + Math.max(0.01, a + d * 0.85));
    const g = ctx.createGain(); env(g, t, a, peak, d);
    o.connect(g); g.connect(dest); counted(o, dest); o.start(t); o.stop(t + a + d + 0.06);
  }

  // Metallic modal ring helper (multiple inharmonic partials with natural decay)
  function partials(t, list, vol, dest, type = 'sine', scale = 1) {
    for (const [f, d, a] of list) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f * scale;
      const g = ctx.createGain(); env(g, t, 0.002, a * vol, d);
      o.connect(g); g.connect(dest); counted(o, dest); o.start(t); o.stop(t + d + 0.06);
    }
  }

  // === WEAPONS ===

  // the sounds that go through drive(): what brings each back to about the peak it had before it had a shaper, for they are mixed with all the others. Made at full level the flash gun is three times that and the handgun four
  const LOUD = { zap: 0.4, pop: 0.3, shotgun: 0.65, rifle: 0.65, mg: 0.7, iceBurst: 0.7, cleave: 0.8, whipLand: 0.65, ropeCut: 0.4, slam: 0.8 };

  // Flash Gun: crisp tactical cryo-pulse (sharp plasma snap + punchy mid body + subtle capacitor sweep)
  function zap(vol = 1, pan = 0, k = 1, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), v = vol * LOUD.zap, p = out(pan, 0.45, dist), dr = drive(p, v), j = jit(0.04) * k;
    burst(t, 0.028 / k, 'highpass', 3800 * j, 0.24, dr);
    burst(t, 0.075 / k, 'bandpass', 1450 * j, 0.26, dr, 1.1);
    tone('sawtooth', 1650 * j, 190 * j, t, 0.002, 0.14, 0.095 / k, dr);
    tone('sine', 340 * j, 82 * j, t, 0.002, 0.28 * v, 0.11 / k, p);
    tone('triangle', 2900 * j, 1100 * j, t + 0.01, 0.003, 0.055 * v, 0.09 / k, p);
  }

  // Pistol (3-round burst): completely distinct high-velocity sidearm with crisp mechanical slide snap
  function pop(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), v = vol * LOUD.pop, p = out(pan, 0.4, dist), dr = drive(p, v), j = jit(0.045);
    burst(t, 0.022, 'highpass', 3200 * j, 0.26, dr);
    burst(t, 0.055, 'bandpass', 1750 * j, 0.30, dr, 1.3);
    tone('sine', 260 * j, 74 * j, t, 0.0015, 0.30 * v, 0.07, p);
    burst(t + 0.024, 0.02, 'bandpass', 4400 * j, 0.11 * v, p, 3.2); // crisp slide-snap
  }

  // Break-Action Sci-Fi Shotgun: massive twin-barrel blast + scattering cryo-pellet sizzle + chest sub-kick
  function shotgun(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), v = vol * LOUD.shotgun, p = out(pan, 0.95, dist), dr = drive(p, v), j = jit(0.035);
    if (dist < 0.25) duck(0.24 * vol, 0.18);
    burst(t, 0.06, 'highpass', 2100 * j, 0.44, dr);
    burst(t, 0.19, 'bandpass', 880 * j, 0.50, dr, 0.65);
    burst(t, 0.48, 'lowpass', 340 * j, 0.56, dr);
    tone('sine', 155 * j, 28, t, 0.002, 0.64 * v, 0.34, p);
    tone('sawtooth', 220 * j, 46, t, 0.002, 0.24, 0.22, dr);
    // scattering pellet / cryo plasma tail
    for (let i = 0; i < 3; i++) burst(t + 0.03 + i * 0.028, 0.08, 'bandpass', (2600 + i * 950) * j, 0.11 * v, p, 2.2);
  }

  // Bespoke break-action shotgun reload stages: crack open, slide brass shell in, snap barrels shut
  function sgOpen(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.2, dist), j = jit(0.03);
    burst(t, 0.022, 'bandpass', 3200 * j, 0.26 * vol, p, 3.5); // thumb latch release
    burst(t + 0.04, 0.12, 'bandpass', 950 * j, 0.22 * vol, p, 1.4); // heavy barrel hinge swing
    tone('triangle', 520 * j, 210 * j, t + 0.045, 0.006, 0.14 * vol, 0.11, p);
    burst(t + 0.16, 0.03, 'bandpass', 2400 * j, 0.15 * vol, p, 4); // spent hull ejector click
  }
  function sgShell(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.18, dist), j = jit(0.04);
    burst(t, 0.065, 'bandpass', 1400 * j, 0.22 * vol, p, 1.8); // shell sliding into tube
    tone('sine', 310 * j, 190 * j, t + 0.03, 0.004, 0.20 * vol, 0.075, p); // hollow chamber thump
    burst(t + 0.065, 0.02, 'bandpass', 3600 * j, 0.24 * vol, p, 4.5); // brass rim seating clink
  }
  function sgClose(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.28, dist), j = jit(0.03);
    burst(t, 0.045, 'lowpass', 480 * j, 0.45 * vol, p); // heavy barrel snap-shut
    burst(t + 0.015, 0.03, 'bandpass', 1900 * j, 0.34 * vol, p, 2.5);
    tone('sine', 210 * j, 78 * j, t, 0.002, 0.32 * vol, 0.11, p);
    partials(t + 0.035, [[2850, 0.09, 0.11], [4120, 0.06, 0.07]], vol, p, 'sine', j); // crisp steel lock
  }

  // M24 Sniper Rifle: supersonic whip-crack + deep cannon boom + rolling tail
  // (never to be taken for the flash gun: a crack, a long low report under it and the room answering)
  function rifle(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), v = vol * LOUD.rifle, p = out(pan, 0.98, dist), dr = drive(p, v), j = jit(0.025);
    if (dist < 0.3) duck(0.26 * vol, 0.22);
    burst(t, 0.032, 'highpass', 2900 * j, 0.42, dr); // supersonic crack
    burst(t, 0.16, 'bandpass', 1100 * j, 0.40, dr, 0.8);
    burst(t, 0.55, 'lowpass', 460 * j, 0.42, dr);
    tone('sawtooth', 480 * j, 46, t, 0.002, 0.28, 0.34, dr);
    tone('sine', 115 * j, 30, t, 0.003, 0.48 * v, 0.54, p);
    partials(t + 0.01, [[1920, 0.14, 0.06], [3180, 0.09, 0.04]], v, p, 'sine', j); // barrel ring
  }

  // 4-step metallic bolt cycle (unlock, pull back, brass ping, lock forward)
  // k: how long it takes, a share of Normal's wait (the battle's fire rate)
  function bolt(vol = 1, pan = 0, k = 1) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan || 0.2, 0.18), j = jit(0.03);
    const steps = [[0.24, 2800, 0.025, 0.16], [0.46, 1550, 0.055, 0.15], [0.90, 2150, 0.045, 0.17], [1.08, 3300, 0.025, 0.22]];
    for (const [d, f, dur, a] of steps) burst(t + d * k, dur, 'bandpass', f * j, a * vol, p, 3.2);
    partials(t + 0.52 * k, [[4400, 0.12, 0.045], [6100, 0.08, 0.03]], vol, p, 'sine', j); // spent brass eject
  }

  // Mounted Machine Gun: heavy autocannon rhythm + mechanical bolt clatter + optional heat pitch rise
  // one short dry crack a shot, evenly spaced (soundgate.mgAt), so 14 shots a second are a steady rattle and two guns at once are not a wall
  let mgT = 0;
  function mg(vol = 1, pan = 0, heat = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = mgAt(soon(), mgT); if (t < 0) return; mgT = t;
    const v = vol * LOUD.mg, p = out(pan, 0.38, dist), dr = drive(p, v), h = clamp(heat || 0, 0, 1), j = jit(0.05) * (1 + h * 0.22);
    burst(t, 0.034, 'bandpass', (1450 + Math.random() * 450) * j, 0.34, dr, 0.9);
    burst(t, 0.072, 'lowpass', 320 * j, 0.32, dr);
    tone('sine', 165 * j, 42, t, 0.002, 0.44 * v, 0.072, p);
    if (h > 0.45) tone('triangle', 980 * j, 620 * j, t, 0.003, 0.06 * h * v, 0.045, p); // rising heat stress
    if (Math.random() < 0.45) partials(t + 0.045, [[4800, 0.05, 0.03]], v, p, 'sine', jit(0.08)); // brass clink
  }
  function mgHit(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.22, dist), j = jit(0.06);
    burst(t, 0.042, 'bandpass', 760 * j, 0.34 * vol, p, 1.3);
    burst(t, 0.02, 'highpass', 3200 * j, 0.14 * vol, p);
    tone('sine', 180 * j, 65, t, 0.002, 0.22 * vol, 0.05, p);
  }
  // a jam: the bolt stops on metal, then a hiss of heat
  function jam(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.5, dist);
    burst(t, 0.05, 'bandpass', 920, 0.44 * vol, p, 3.2);
    burst(t + 0.07, 0.045, 'bandpass', 600, 0.34 * vol, p, 3.2);
    partials(t, [[1420, 0.18, 0.12], [2280, 0.12, 0.08]], vol, p, 'square'); // bolt lock seize
    burst(t + 0.11, 0.85, 'highpass', 4800, 0.14 * vol, p); // hot steam hiss
  }

  // Standard magazine reload sounds (upgraded crisp mechanical layers)
  // (each at the moment the rules move it: out of the weapon, home into it, and the bolt let forward)
  function magOut(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.16, dist), j = jit(0.03);
    burst(t, 0.02, 'bandpass', 3500 * j, 0.24 * vol, p, 3.2);
    burst(t + 0.032, 0.11, 'bandpass', 1550 * j, 0.12 * vol, p, 1.5);
    burst(t + 0.12, 0.03, 'bandpass', 880 * j, 0.14 * vol, p, 2);
  }
  function magIn(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.18, dist), j = jit(0.03);
    burst(t, 0.05, 'lowpass', 440 * j, 0.52 * vol, p);
    tone('sine', 190 * j, 75, t, 0.002, 0.22 * vol, 0.065, p);
    burst(t, 0.03, 'bandpass', 1350 * j, 0.30 * vol, p, 2.2);
    burst(t + 0.048, 0.022, 'bandpass', 3300 * j, 0.24 * vol, p, 4.2);
  }
  function magReady(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.22, dist), j = jit(0.03);
    burst(t, 0.03, 'bandpass', 2200 * j, 0.18 * vol, p, 3.2);
    burst(t + 0.068, 0.035, 'bandpass', 3100 * j, 0.26 * vol, p, 3.4);
    tone('sine', 640 * j, 1280 * j, t + 0.075, 0.008, 0.045 * vol, 0.14, p);
  }

  // Distinct dry-fire click per gun class, weapon swap foley, and sniper scope focus hush
  function dryFire(weapon = 'gun', vol = 1, pan = 0) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.15), j = jit(0.04);
    if (weapon === 'shotgun') {
      burst(t, 0.026, 'bandpass', 1300 * j, 0.24 * vol, p, 2.6);
      tone('triangle', 420 * j, 180 * j, t, 0.002, 0.14 * vol, 0.045, p);
    } else if (weapon === 'm24') {
      burst(t, 0.02, 'bandpass', 2600 * j, 0.24 * vol, p, 4);
      partials(t, [[3100, 0.05, 0.08]], vol, p, 'sine', j);
    } else {
      burst(t, 0.018, 'bandpass', 3600 * j, 0.20 * vol, p, 3.5);
    }
  }
  function swap(weapon = 'gun', vol = 0.8) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(0.15, 0.18), j = jit(0.04);
    if (weapon === 'blade') {
      burst(t, 0.11, 'bandpass', 3400 * j, 0.12 * vol, p, 3.5);
      partials(t + 0.02, [[2950, 0.22, 0.05], [4420, 0.16, 0.035]], vol, p, 'sine', j);
    } else if (weapon === 'shotgun' || weapon === 'm24') {
      burst(t, 0.08, 'lowpass', 620 * j, 0.18 * vol, p);
      burst(t + 0.05, 0.025, 'bandpass', 2100 * j, 0.14 * vol, p, 3);
    } else {
      burst(t, 0.055, 'bandpass', 1600 * j, 0.12 * vol, p, 1.5);
      burst(t + 0.035, 0.018, 'bandpass', 3100 * j, 0.11 * vol, p, 3);
    }
  }
  function scopeIn(on = true) {
    if (!ok()) return;
    const t = soon(), p = out(0, 0.1);
    burst(t, 0.09, 'bandpass', on ? 1400 : 900, 0.055, p, 1.2);
    tone('sine', on ? 520 : 680, on ? 720 : 480, t, 0.01, 0.025, 0.08, p);
  }

  // === GRENADES, MINES & CRYO-FREEZE ===

  function lob(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.3, dist);
    burst(t, 0.15, 'bandpass', 880, 0.16 * vol, p, 0.9); // arm whoosh
    tone('sine', 1650, 2150, t + 0.018, 0.002, 0.065 * vol, 0.055, p); // arming chirp
  }
  function nadeBounce(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.55, dist), j = jit(0.08);
    partials(t, [[1920, 0.12, 0.14], [3260, 0.08, 0.09], [4900, 0.05, 0.05]], vol, p, 'triangle', j);
    burst(t, 0.022, 'highpass', 3400, 0.09 * vol, p);
  }
  function mineLay(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.35, dist);
    burst(t, 0.032, 'lowpass', 540, 0.34 * vol, p); // magnetic clack
    burst(t, 0.02, 'bandpass', 2400, 0.22 * vol, p, 3);
    tone('sine', 880, 1320, t + 0.055, 0.004, 0.09 * vol, 0.11, p); // low arming ping
  }
  function iceBurst(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), v = vol * LOUD.iceBurst, p = out(pan, 1, dist), dr = drive(p, v);
    if (dist < 0.45) duck(0.28 * vol, 0.25);
    burst(t, 0.075, 'highpass', 1900, 0.38, dr);
    burst(t, 0.72, 'bandpass', 3400, 0.24 * v, p, 1.6);
    burst(t, 0.52, 'lowpass', 280, 0.38, dr);
    tone('sine', 120, 26, t, 0.003, 0.52 * v, 0.45, p); // sub-zero shockwave
    // crystalline shatter cascade
    for (let i = 0; i < 7; i++) {
      const f0 = 780 * (1 + i * 0.43) * jit(0.05);
      tone('triangle', f0 * 1.5, f0 * 0.22, t + i * 0.015, 0.003, 0.075 * v, 0.65, p);
    }
  }
  function freeze(vol = 1, pan = 0, full = false, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.8, dist), j = jit(0.05);
    burst(t, full ? 0.52 : 0.24, 'bandpass', 2900 * j, 0.16 * vol, p, 2.2);
    // rapid crystalline lock-in crackles
    const n = full ? 6 : 3;
    for (let i = 0; i < n; i++) {
      const f0 = (full ? 980 : 1400) * (1 + i * 0.39) * jit(0.04);
      tone('triangle', f0, f0 * (full ? 0.16 : 0.38), t + i * 0.026, 0.004, 0.085 * vol, full ? 0.5 : 0.2, p);
    }
    if (full) tone('sine', 118, 36, t + 0.02, 0.004, 0.34 * vol, 0.32, p); // heavy cryo-lock thump
  }
  function shatter(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.75, dist);
    for (let i = 0; i < 7; i++) {
      const at = t + i * 0.022 + Math.random() * 0.025;
      burst(at, 0.055, 'bandpass', 2600 + Math.random() * 4400, 0.11 * vol, p, 3.2);
      if (i < 4) partials(at, [[2400 + i * 720, 0.14, 0.045]], vol, p, 'sine', jit(0.07));
    }
    burst(t, 0.28, 'lowpass', 650, 0.16 * vol, p);
  }

  // === SWORD, MELEE & IMPACTS ===

  // a hit in a room with gravity: no ice, a dull blow to a body. A whole suit down adds a second, lower one as it slumps
  function hurt(vol = 1, pan = 0, full = false, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.3, dist), j = jit(0.05);
    for (let i = 0; i < (full ? 2 : 1); i++) {
      const t0 = t + i * 0.16;
      tone('sine', (i ? 74 : 138) * j, i ? 28 : 44, t0, 0.004, (i ? 0.32 : 0.42) * vol, 0.22, p);
      burst(t0, 0.09, 'lowpass', i ? 380 : 720, 0.20 * vol, p);
    }
  }
  // a longsword going in: the edge's short hiss, and a blow to the body under it, lower and longer the harder it struck (k, 0 to 1)
  function cleave(vol = 1, pan = 0, k = 0.5, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), v = vol * LOUD.cleave, p = out(pan, 0.55, dist), dr = drive(p, v), j = jit(0.04);
    burst(t, 0.055, 'highpass', 2600 * j, 0.24 * v, p); // sharp edge hiss
    burst(t, 0.1 + 0.1 * k, 'lowpass', 920 - 340 * k, 0.34, dr);
    tone('sine', (160 - 45 * k) * j, 44 - 12 * k, t, 0.003, 0.46 * v, 0.18 + 0.14 * k, p);
    partials(t, [[2200, 0.14, 0.05 * k]], v, p, 'triangle', j); // subtle cryo-bite
  }
  // the blade through the air; claws are lower and rougher. rise: how many swings came before this one in a chain; each lifts it three semitones, so a combo is heard climbing
  function slash(vol = 1, pan = 0, claw = false, rise = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.35, dist), up = 2 ** (Math.min(4, Math.max(-3, rise || 0)) / 4) * jit(0.03);
    const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = claw ? 1.5 : 3.6;
    f.frequency.setValueAtTime((claw ? 480 : 1650) * up, t);
    f.frequency.exponentialRampToValueAtTime((claw ? 1450 : 6800) * up, t + 0.15);
    const g = ctx.createGain(); env(g, t, 0.024, (claw ? 0.24 : 0.20) * vol, 0.16);
    n.connect(f); f.connect(g); g.connect(p); n.start(t); n.stop(t + 0.3);
    if (!claw) {
      tone('sine', 3000 * up, 4900 * up, t + 0.04, 0.01, 0.035 * vol, 0.22, p); // crystalline steel shimmer
    } else {
      tone('sawtooth', 94 * jit(0.05), 54, t, 0.02, 0.10 * vol, 0.24, p);
    }
  }
  // Standard steel block / wall clang (now with organic pitch jitter + rich inharmonic partials)
  function clink(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.85, dist), j = jit(0.06);
    partials(t, [[2480, 0.52, 0.08], [3810, 0.38, 0.065], [5340, 0.24, 0.045]], vol, p, 'sine', j);
    burst(t, 0.03, 'highpass', 3800 * j, 0.14 * vol, p);
  }
  // Perfect Parry / Shot Deflected: iconic ringing harmonic steel bell + sub-bass shockwave
  function parry(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.95, dist), j = jit(0.025);
    if (dist < 0.35) duck(0.22 * vol, 0.18);
    partials(t, [[1760, 0.95, 0.11], [2640, 0.85, 0.095], [3520, 0.65, 0.07], [5280, 0.45, 0.05]], vol, p, 'sine', j);
    tone('sine', 160, 42, t, 0.002, 0.38 * vol, 0.24, p); // dopamine sub-punch
    burst(t, 0.035, 'highpass', 4200, 0.22 * vol, p);
  }
  // Sword Clash: sparking double-ringing metallic grind
  function clash(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.9, dist), j = jit(0.05);
    partials(t, [[2150, 0.65, 0.09], [2290, 0.62, 0.08], [3620, 0.48, 0.07], [5490, 0.32, 0.05]], vol, p, 'triangle', j);
    burst(t, 0.09, 'bandpass', 4600 * j, 0.22 * vol, p, 2.2); // blade scrape sparks
    tone('sine', 210, 72, t, 0.002, 0.26 * vol, 0.14, p);
  }
  // Glancing Blow: thin brief metallic scrape
  function glance(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.45, dist), j = jit(0.07);
    burst(t, 0.07, 'bandpass', 3200 * j, 0.15 * vol, p, 3.2);
    partials(t, [[2850, 0.14, 0.045], [4350, 0.1, 0.03]], vol, p, 'sine', j);
  }
  // the whip: a crack, and a rising whine anyone near can place
  function whip(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.72, dist);
    burst(t, 0.032, 'highpass', 2600, 0.38 * vol, p);
    const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(760, t); f.frequency.exponentialRampToValueAtTime(5400, t + 0.38);
    const g = ctx.createGain(); env(g, t, 0.018, 0.22 * vol, 0.42); n.connect(f); f.connect(g); g.connect(p); n.start(t); n.stop(t + 0.52);
    tone('sawtooth', 250, 1550, t, 0.04, 0.10 * vol, 0.46, p);
  }
  // a whip landing: the blade going through, and the ice ringing after it
  function whipLand(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), v = vol * LOUD.whipLand, p = out(pan, 0.85, dist), dr = drive(p, v);
    if (dist < 0.35) duck(0.22 * vol, 0.16);
    burst(t, 0.05, 'highpass', 1900, 0.36, dr);
    burst(t, 0.28, 'lowpass', 580, 0.28, dr);
    tone('sine', 138, 36, t, 0.003, 0.46 * v, 0.3, p);
    partials(t, [[1760, 0.72, 0.08], [2630, 0.52, 0.06]], v, p, 'sine', jit(0.03));
  }

  /* the blade through the air for as long as a swing sweeps (main.js bladeAir): a voice made when the swing starts, a looping noise through a band-pass and a low sine under it,
     its level and pitch written every frame from how fast the point moves (juice.js whooshTone), and only when they have moved; let go when the swing ends.
     Muted or hidden, it is written silent and goes on being written, so it comes back where the blade is */
  function airStart() {
    if (!ctx) return null;
    const t = ctx.currentTime, p = ctx.createStereoPanner(), w = ctx.createGain(); w.gain.value = 0.35; p.connect(sfxBus); p.connect(w); w.connect(verb);
    const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; n.loopStart = Math.random();
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 1;
    const g = ctx.createGain(); g.gain.value = 0;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 60;
    const og = ctx.createGain(); og.gain.value = 0;
    n.connect(f); f.connect(g); g.connect(p); o.connect(og); og.connect(p); n.start(t); o.start(t);
    return { n, o, f, g, og, p, w, at: [-1, -1, -1, -1, -9] };
  }
  function air(h, vol, pan, T) {
    if (!h || !ctx) return;
    const t = ctx.currentTime, a = h.at, v = ok() ? vol : 0;
    if (Math.abs(v * T.g - a[0]) > 0.002) { a[0] = v * T.g; h.g.gain.setTargetAtTime(a[0], t, 0.025); }
    if (Math.abs(v * T.sub - a[1]) > 0.002) { a[1] = v * T.sub; h.og.gain.setTargetAtTime(a[1], t, 0.04); }
    if (Math.abs(T.f - a[2]) > a[2] * 0.03) { a[2] = T.f; h.f.frequency.setTargetAtTime(T.f, t, 0.03); h.f.Q.setTargetAtTime(T.q, t, 0.05); h.o.frequency.setTargetAtTime(T.sf, t, 0.05); }
    if (Math.abs(pan - a[4]) > 0.05) { a[4] = pan; h.p.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.03); }
  }
  function airStop(h) {
    if (!h || !ctx) return;
    const t = ctx.currentTime; h.g.gain.setTargetAtTime(0, t, 0.05); h.og.gain.setTargetAtTime(0, t, 0.06);
    try { h.n.stop(t + 0.4); h.o.stop(t + 0.4); } catch (e) { }
    h.n.onended = () => { for (const k of ['n', 'o', 'f', 'g', 'og', 'p', 'w']) h[k].disconnect(); };
  }

  // === ROPES, MOVEMENT & VEHICLES ===

  // Pneumatic grapple launch + fast spooling cable zip
  function lineFire(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.4, dist), j = jit(0.05);
    burst(t, 0.038, 'bandpass', 1800 * j, 0.24 * vol, p, 1.2); // pneumatic THWIP
    tone('sine', 240 * j, 95 * j, t, 0.002, 0.18 * vol, 0.05, p); // launcher kick
    tone('triangle', 620 * j, 3100 * j, t + 0.01, 0.004, 0.095 * vol, 0.085, p); // spooling cable zip
    burst(t + 0.015, 0.075, 'highpass', 3400 * j, 0.085 * vol, p);
  }
  // Anchor latch: crisp metallic CLANK or glassy TINK when the grapple bites
  function lineLatch(vol = 1, pan = 0, surface = 'steel', dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.5, dist), j = jit(0.06);
    if (surface === 'sphere') {
      partials(t, [[2800, 0.14, 0.09], [4350, 0.10, 0.065]], vol, p, 'sine', j);
    } else {
      partials(t, [[1420, 0.16, 0.11], [2380, 0.12, 0.08]], vol, p, 'triangle', j);
      tone('sine', 220 * j, 90, t, 0.002, 0.20 * vol, 0.06, p);
    }
    burst(t, 0.024, 'bandpass', 2600 * j, 0.18 * vol, p, 2.5);
  }
  // Rope shot that caught nothing: loose cable whiff-retract
  function lineMiss(vol = 0.8, pan = 0) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.2);
    burst(t, 0.09, 'bandpass', 1100, 0.10 * vol, p, 1.4);
    tone('sine', 950, 320, t + 0.02, 0.005, 0.06 * vol, 0.11, p);
  }
  function lineOff(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.3, dist), j = jit(0.05);
    tone('sine', 1650 * j, 380 * j, t, 0.002, 0.09 * vol, 0.08, p);
    burst(t, 0.035, 'bandpass', 2200 * j, 0.08 * vol, p, 2.5); // reel-in click
  }
  // Rope cut / snap: metallic whip-twang (sharp snap + multi-harmonic pitch-dropping cable resonance)
  function ropeCut(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), v = vol * LOUD.ropeCut, p = out(pan, 0.58, dist), dr = drive(p, v), j = jit(0.05);
    burst(t, 0.026, 'highpass', 3800 * j, 0.30, dr); // cable snap
    tone('sawtooth', 1420 * j, 190 * j, t, 0.002, 0.16, 0.26, dr); // metallic twang
    tone('triangle', 2680 * j, 340 * j, t + 0.004, 0.002, 0.10 * v, 0.22, p); // harmonic whip
    tone('sine', 340 * j, 95 * j, t, 0.002, 0.16 * v, 0.14, p);
  }
  // a blade catching on a rope: one small tick of ice on cable
  function snag(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.3, dist), j = jit(0.06);
    tone('sine', 3200 * j, 1850 * j, t, 0.001, 0.085 * vol, 0.065, p);
    burst(t, 0.02, 'highpass', 4200, 0.06 * vol, p);
  }

  // Zero-G push-off & landings (surface-aware: steel magnetic release vs glass tap vs concrete thud)
  function pushOff(vol = 1, pan = 0, surface = 'steel', dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.4, dist), j = jit(0.06);
    tone('sine', (surface === 'sphere' ? 145 : 112) * j, 36, t, 0.004, 0.38 * vol, 0.19, p);
    burst(t, 0.075, 'lowpass', surface === 'sphere' ? 1200 : 820, 0.14 * vol, p);
    if (surface === 'steel' || surface === 'hull') burst(t, 0.028, 'bandpass', 2100 * j, 0.10 * vol, p, 2.5); // magnetic boot release
  }
  function thud(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.4, dist), j = jit(0.06);
    tone('sine', 114 * j, 36, t, 0.004, 0.36 * vol, 0.19, p);
    burst(t, 0.075, 'lowpass', 880 * j, 0.12 * vol, p);
  }
  function bump(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.65, dist), j = jit(0.06);
    burst(t, 0.11, 'lowpass', 520 * j, 0.30 * vol, p);
    tone('sine', 74 * j, 28, t, 0.004, 0.28 * vol, 0.28, p);
  }
  function slam(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), v = vol * LOUD.slam, p = out(pan, 0.9, dist), dr = drive(p, v);
    if (dist < 0.3) duck(0.20 * vol, 0.16);
    tone('sine', 98, 24, t, 0.004, 0.72 * v, 0.52, p);
    burst(t, 0.20, 'lowpass', 680, 0.52, dr);
    burst(t, 0.045, 'bandpass', 1850, 0.24 * v, p, 1.5);
  }
  function handCatch(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.38, dist), j = jit(0.06);
    burst(t, 0.048, 'bandpass', 980 * j, 0.28 * vol, p, 1.3);
    tone('sine', 245 * j, 108 * j, t, 0.002, 0.18 * vol, 0.075, p);
  }
  function slip(vol = 0.8, pan = 0) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.25);
    burst(t, 0.11, 'bandpass', 1750, 0.14 * vol, p, 2.2);
  }
  function trimJet(vol = 0.7, pan = 0) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.2), j = jit(0.08);
    burst(t, 0.065, 'highpass', 3600 * j, 0.085 * vol, p); // micro-thruster gas puff
    burst(t, 0.055, 'bandpass', 1400 * j, 0.05 * vol, p, 1.2);
  }
  function crawlTick(vol = 1) { if (!ok()) return; const t = soon(), p = out(0, 0.28); burst(t, 0.045, 'bandpass', 1200 * jit(0.08), 0.055 * vol, p, 3); }
  // into water: the slap, the rush of it closing, and drops coming down
  function splash(vol = 1, pan = 0, dist = nextDist) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.6, dist);
    burst(t, 0.09, 'lowpass', 680, 0.42 * vol, p);
    burst(t + 0.02, 0.56, 'bandpass', 920, 0.34 * vol, p, 0.7);
    burst(t + 0.12, 0.92, 'highpass', 2600, 0.12 * vol, p);
  }

  // no air round him (airplay.js): the city's sound and the music are gone at once, and what is left is his own blood, which goes round the stage as a menu's click does
  function vacuum(on) { if (!ctx || on === vac) return; vac = on; glide(sfxOut.gain, on ? 0.015 : 1); glide(musicBus.gain, musicLevel()); }
  function pulse(vol = 1) { if (!ok()) return; const t = soon(); for (const [at, f, v] of [[0, 58, 0.9], [0.13, 46, 0.6]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f, t + at); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + at + 0.14); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(v * vol, t + at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.18); o.connect(g); g.connect(uiBus); o.start(t + at); o.stop(t + at + 0.2); } }

  // Dynamic wind & live tension rope hum (pitch climbs with swing speed and rope pull!)
  // built the first time there is any, then only turned up and down. Quiet on purpose: at the top speed it sits under the effects. Called every frame, it only writes a new level when the level has moved
  // on: in a battle with gravity. Off, the noise and the oscillators are stopped and let go, and made again the next time there is wind
  let windG = null, windF = null, humR = null, humRO1 = null, humRO2 = null, windSrc = [], windAt = -1, humAt = -1;
  function wind(level = 0, pull = 0, on = true) {
    if (!ctx) return;
    if (!on) {
      if (windG) {
        for (const n of windSrc) { try { n.stop(); } catch (e) { } n.disconnect(); }
        windG.disconnect(); humR.disconnect(); windG = windF = humR = humRO1 = humRO2 = null; windSrc = []; windAt = humAt = -1;
      }
      return;
    }
    if (!ok()) level = pull = 0;
    if (!windG && level <= 0 && pull <= 0) return;
    if (!windG) {
      const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true;
      windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 500; windF.Q.value = 0.6;
      windG = ctx.createGain(); windG.gain.value = 0; n.connect(windF); windF.connect(windG); windG.connect(sfxBus); n.start();
      humRO1 = ctx.createOscillator(); humRO2 = ctx.createOscillator(); const lp = ctx.createBiquadFilter();
      humRO1.type = 'triangle'; humRO1.frequency.value = 118;
      humRO2.type = 'sawtooth'; humRO2.frequency.value = 236.7;
      lp.type = 'lowpass'; lp.frequency.value = 1100;
      humR = ctx.createGain(); humR.gain.value = 0;
      humRO1.connect(lp); humRO2.connect(lp); lp.connect(humR); humR.connect(sfxBus);
      humRO1.start(); humRO2.start(); windSrc = [n, humRO1, humRO2];
    }
    const t = ctx.currentTime;
    if (Math.abs(level - windAt) > 0.02) {
      windAt = level;
      windG.gain.setTargetAtTime(0.095 * level * level, t, 0.22);
      windF.frequency.setTargetAtTime(360 + 1650 * level, t, 0.25);
    }
    if (Math.abs(pull - humAt) > 0.02) {
      humAt = pull;
      humR.gain.setTargetAtTime(0.024 * pull, t, 0.05);
      const base = 110 + 135 * pull + 55 * level; // live tension wire pitch rises with pull & speed!
      humRO1.frequency.setTargetAtTime(base, t, 0.06);
      humRO2.frequency.setTargetAtTime(base * 2.008, t, 0.06);
    }
  }

  // Continuous speed-reactive hover-turbine hum for the flying police car
  let carG = null, carO1 = null, carO2 = null, carF = null, carAt = -1;
  function carHum(speed = 0, near = 0, on = true) {
    if (!ctx) return;
    if (!on || near <= 0.02) {
      if (carG) {
        try { carO1.stop(); carO2.stop(); } catch (e) { }
        carO1.disconnect(); carO2.disconnect(); carF.disconnect(); carG.disconnect();
        carG = carO1 = carO2 = carF = null; carAt = -1;
      }
      return;
    }
    if (!ok()) near = 0;
    if (!carG) {
      carO1 = ctx.createOscillator(); carO2 = ctx.createOscillator();
      carO1.type = 'sawtooth'; carO2.type = 'triangle';
      carO1.frequency.value = 78; carO2.frequency.value = 156.8;
      carF = ctx.createBiquadFilter(); carF.type = 'lowpass'; carF.frequency.value = 340; carF.Q.value = 1.4;
      carG = ctx.createGain(); carG.gain.value = 0;
      carO1.connect(carF); carO2.connect(carF); carF.connect(carG); carG.connect(sfxBus);
      carO1.start(); carO2.start();
    }
    const sp = clamp(speed / 32, 0, 1), k = sp * 10 + near;
    if (Math.abs(k - carAt) > 0.05) {
      carAt = k; const t = ctx.currentTime;
      const base = 74 + sp * 96;
      carO1.frequency.setTargetAtTime(base, t, 0.09);
      carO2.frequency.setTargetAtTime(base * 2.01, t, 0.09);
      carF.frequency.setTargetAtTime(280 + sp * 920, t, 0.1);
      carG.gain.setTargetAtTime((0.022 + 0.038 * sp) * clamp(near, 0, 1), t, 0.12);
    }
  }

  // one breath of a man who has run: in, a little higher, and out
  function breath(vol = 1) { if (!ok()) return; const t = soon(), p = out(0, 0.1); burst(t, 0.2, 'bandpass', 1500, 0.05 * vol, p, 1.1); burst(t + 0.27, 0.34, 'bandpass', 760, 0.085 * vol, p, 0.9); }
  function whoosh(vol = 1) { if (!ok()) return; const t = soon(), p = out(0, 0.5); const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2400, t + 1.2); f.Q.value = 0.7; const g = ctx.createGain(); env(g, t, 0.6, 0.12 * vol, 1.2); n.connect(f); f.connect(g); g.connect(p); n.start(t); n.stop(t + 2.2); }

  // === POLICE, STREET, ROBOT, MONSTERS & UI ===

  // the chase (chaseplay.js), as loud as Settings has the police (SET.police): one round of a siren, two notes; a policeman's whistle; a cell door
  function siren(vol = 0.4, pan = 0) { vol *= SET.police / 100; if (!ok() || vol < 0.004) return; const t = soon(), p = out(pan, 0.5); for (const [k, f] of [[0, 620], [0.52, 465]]) { const o = ctx.createOscillator(), l = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = 1500; g.gain.setValueAtTime(0.0001, t + k); g.gain.linearRampToValueAtTime(vol * 0.16, t + k + 0.04); g.gain.setValueAtTime(vol * 0.16, t + k + 0.46); g.gain.linearRampToValueAtTime(0.0001, t + k + 0.53); o.connect(l); l.connect(g); g.connect(p); o.start(t + k); o.stop(t + k + 0.56); } }
  // somebody in the street says something nobody can make out: syllables of a throat behind two formants. vol: 0 to 1, seed: whose voice, mood: 0 to himself, 1 angry (higher, louder, faster), 2 hit (one falling groan)
  function mumble(vol, seed = 0, mood = 0) {
    if (!ok() || !(vol > 0.02)) return; const p = out(0, 0.12), hz = 88 + (seed % 97) * (seed % 2 ? 0.7 : 1.4), n = mood === 2 ? 1 : 3 + (seed % 4), long = mood === 2 ? 0.5 : mood === 1 ? 0.13 : 0.17; let t = soon();
    for (let i = 0; i < n; i++) { const o = ctx.createOscillator(), g = ctx.createGain(), k = hz * (mood === 1 ? 1.45 : 1) * (0.9 + Math.random() * 0.25), len = long * (0.8 + Math.random() * 0.5); o.type = 'sawtooth'; o.frequency.setValueAtTime(k * (mood === 2 ? 1.5 : 1), t); o.frequency.linearRampToValueAtTime(k * (mood === 2 ? 0.7 : 0.92), t + len);
      for (const [f, a] of [[320 + Math.random() * 420, 1], [900 + Math.random() * 1100, 0.45]]) { const l = ctx.createBiquadFilter(); l.type = 'bandpass'; l.Q.value = 5; l.frequency.setValueAtTime(f, t); l.frequency.linearRampToValueAtTime(f * (0.8 + Math.random() * 0.4), t + len); const b = ctx.createGain(); b.gain.value = a; o.connect(l); l.connect(b); b.connect(g); }
      env(g, t, 0.02, vol * (mood ? 0.6 : 0.35), len); g.connect(p); o.start(t); o.stop(t + len + 0.1); t += len * (i % 3 === 2 ? 1.6 : 1.05); }
  }
  // the call: the tone of a phone that rings at the other end, and one picked up (a click, then a voice too far off to make out)
  function dial(up = false) { if (!ok()) return; const t = soon(), p = out(0, 0.2); if (up) { burst(t, 0.03, 'bandpass', 2600, 0.12, p, 1); for (let i = 0; i < 9; i++) { const o = ctx.createOscillator(), l = ctx.createBiquadFilter(), g = ctx.createGain(), k = t + 0.12 + i * 0.105; o.type = 'sawtooth'; o.frequency.setValueAtTime(105 + Math.random() * 55, k); o.frequency.linearRampToValueAtTime(95 + Math.random() * 40, k + 0.09); l.type = 'bandpass'; l.frequency.value = 700 + Math.random() * 1300; l.Q.value = 3; env(g, k, 0.01, 0.22, 0.08); o.connect(l); l.connect(g); g.connect(p); o.start(k); o.stop(k + 0.12); } return; }
    for (const f of [440, 480]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.03); g.gain.setValueAtTime(0.09, t + 0.75); g.gain.linearRampToValueAtTime(0.0001, t + 0.8); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.85); } }
  function whistle(vol = 0.5, pan = 0) { vol *= SET.police / 100; if (!ok() || vol < 0.004) return; const t = soon(), p = out(pan, 0.5), o = ctx.createOscillator(), w = ctx.createOscillator(), d = ctx.createGain(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = 2350; w.frequency.value = 34; d.gain.value = 130; w.connect(d); d.connect(o.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 0.12, t + 0.03); g.gain.setValueAtTime(vol * 0.12, t + 0.5); g.gain.linearRampToValueAtTime(0.0001, t + 0.62); o.connect(g); g.connect(p); o.start(t); w.start(t); o.stop(t + 0.65); w.stop(t + 0.65); }
  function cellDoor(vol = 1) { if (!ok()) return; const t = soon(), p = out(0, 0.9); for (const [f, d, v] of [[92, 0.5, 0.5], [331, 1.1, 0.16], [547, 0.9, 0.12], [1260, 0.5, 0.06]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = f < 100 ? 'triangle' : 'square'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(p); o.start(t); o.stop(t + d + 0.05); } }
  // something wet and wrong unfolding out of a vent
  function growl(vol = 1, pan = 0, dist = nextDist) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.85, dist);
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(68 + Math.random() * 20, t); o.frequency.linearRampToValueAtTime(44, t + 0.72);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 25; const lg = ctx.createGain(); lg.gain.value = 20; lfo.connect(lg); lg.connect(o.frequency);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 620; const g = ctx.createGain(); env(g, t, 0.14, 0.16 * vol, 0.72);
    o.connect(f); f.connect(g); g.connect(p); o.start(t); lfo.start(t); o.stop(t + 1); lfo.stop(t + 1); burst(t, 0.5, 'bandpass', 290, 0.07 * vol, p, 1); }
  // the gorilla: a roar out of a big chest, long seconds of it
  function roar(vol = 1, long = 1.4) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(0, 0.9);
    for (const [hz, v] of [[74, 0.3], [111, 0.16], [151, 0.1]]) { const o = ctx.createOscillator(), l = ctx.createOscillator(), lg = ctx.createGain(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(hz * 0.8, t); o.frequency.linearRampToValueAtTime(hz * 1.5, t + long * 0.25); o.frequency.linearRampToValueAtTime(hz * 0.6, t + long); l.frequency.value = 31; lg.gain.value = hz * 0.3; l.connect(lg); lg.connect(o.frequency);
      f.type = 'lowpass'; f.frequency.setValueAtTime(350, t); f.frequency.linearRampToValueAtTime(1300, t + long * 0.3); f.frequency.linearRampToValueAtTime(260, t + long); f.Q.value = 3; env(g, t, 0.08, v * vol, long); o.connect(f); f.connect(g); g.connect(p); o.start(t); l.start(t); o.stop(t + long + 0.3); l.stop(t + long + 0.3); }
    burst(t, long * 0.8, 'bandpass', 420, 0.16 * vol, p, 0.8); }
  // the wave horn: two detuned low brass tones
  function horn() { if (!ok()) return; const t = soon(), p = out(0, 0.95); duck(0.28, 1.4);
    for (const f of [55, 73.4, 110, 110.9]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(260, t); lp.frequency.linearRampToValueAtTime(1150, t + 0.55);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.085, t + 0.25); g.gain.setValueAtTime(0.085, t + 1.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
      o.connect(lp); lp.connect(g); g.connect(p); o.start(t); o.stop(t + 2.0); } }

  // Crisp, minimal UI sounds (separated from combat ticks/bounces)
  function click() { if (!ok()) return; const t = soon(), p = ctx.createStereoPanner(); p.connect(uiBus); tone('triangle', 1550, 920, t, 0.0015, 0.055, 0.032, p); }
  function tick(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.35); tone('triangle', 1480 * jit(0.04), 760, t, 0.002, 0.14 * vol, 0.065, p); burst(t, 0.022, 'highpass', 3200, 0.06 * vol, p); }
  function chime(n = 0) { if (!ok()) return; const t = soon(), p = out(0, 0.78); const f = 587.33 * Math.pow(1.12246, n); tone('sine', f, f, t, 0.008, 0.14, 0.65, p); tone('sine', f * 2, f * 2, t, 0.008, 0.032, 0.35, p); }
  // an acknowledgement blip over the suit radio
  function radio(n = 3) {
    if (!ok()) return; const t = soon(), p = out(0.3, 0.1); const bpf = ctx.createBiquadFilter(); bpf.type = 'bandpass'; bpf.frequency.value = 1800; bpf.Q.value = 2; bpf.connect(p);
    for (let i = 0; i < n; i++) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 900 + Math.random() * 500; const g = ctx.createGain(); env(g, t + i * 0.07, 0.005, 0.05, 0.05); o.connect(g); g.connect(bpf); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.08); }
    burst(t, n * 0.07, 'bandpass', 2200, 0.03, p, 1);
  }
  function fanfare(win) {
    if (!ok()) return; const t = soon(), p = out(0, 0.9);
    const notes = win ? [293.7, 370, 440, 587.3, 740, 880] : [293.7, 246.9, 220, 185, 146.8];
    notes.forEach((f, i) => { const o = ctx.createOscillator(); o.type = win ? 'triangle' : 'sawtooth'; o.frequency.value = f; const g = ctx.createGain(); env(g, t + i * 0.11, 0.02, 0.11, win ? 1.4 : 1.7); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700; o.connect(lp); lp.connect(g); g.connect(p); o.start(t + i * 0.11); o.stop(t + i * 0.11 + 2.1); });
  }
  // a small companion robot's dry two-tone chirp (talk, block, dry, hit)
  function chirp(kind = 'talk', vol = 0.6, pan = 0) {
    if (!ok() || vol < 0.02) return;
    const t = soon(), p = out(pan, 0.35), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = kind === 'hit' ? 'sawtooth' : 'triangle';
    if (kind === 'hit') { o.frequency.setValueAtTime(980, t); o.frequency.exponentialRampToValueAtTime(220, t + 0.16); env(g, t, 0.004, 0.22 * vol, 0.18); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.22); }
    else if (kind === 'block') { o.frequency.setValueAtTime(620, t); o.frequency.setValueAtTime(920, t + 0.06); env(g, t, 0.004, 0.18 * vol, 0.14); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.18); }
    else if (kind === 'dry') { o.frequency.setValueAtTime(520, t); o.frequency.setValueAtTime(360, t + 0.07); env(g, t, 0.004, 0.16 * vol, 0.15); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.19); }
    else { o.frequency.setValueAtTime(720, t); o.frequency.setValueAtTime(840, t + 0.05); env(g, t, 0.004, 0.15 * vol, 0.12); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.16); }
  }

  /* the title's far-away battle: a volley of laser shots now and then from somewhere deep in the school, under the music. The shots are planned from the audio clock alone
     (score.js distantPlan: span k of the clock is always the same volley for one seed), a span laid as it comes within two seconds, each a soft falling tone through one low-pass and mostly into the room's reverb.
     Every envelope starts and ends at 0, and leaving the title closes one gain slowly, so nothing clicks. It is an effect: the effects' slider at 0 and mute silence it. The battle behind the title is far away too (the stage above), so these are thin: every other span, past the stage */
  let farG = null, farF = null, farLvl = null, farK = -1, farOn = false, farShots = 0; const farSeed = Date.now() & 0x7fffffff;
  function farShot(at, s) {
    const p = ctx.createStereoPanner(), o = ctx.createOscillator(), g = ctx.createGain(); p.pan.value = s.pan; o.type = 'triangle'; farShots++;
    o.frequency.setValueAtTime(1500 * s.pitch, at); o.frequency.exponentialRampToValueAtTime(170 * s.pitch, at + 0.24);
    g.gain.value = 0; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(FAR_PEAK * s.level, at + 0.03); g.gain.exponentialRampToValueAtTime(FAR_PEAK * s.level * 0.02, at + 0.36); g.gain.linearRampToValueAtTime(0, at + 0.42);
    o.connect(g); g.connect(p); p.connect(farF); o.start(at); o.stop(at + 0.44); o.onended = () => { g.disconnect(); p.disconnect(); };
  }
  function distant(on) {
    if (!ctx) return; const t = ctx.currentTime; on = on && ok() && SET.sfx > 0;
    if (!farG) { if (!on) return; farG = ctx.createGain(); farG.gain.value = 0; farF = ctx.createBiquadFilter(); farF.type = 'lowpass'; farF.frequency.value = 650; farF.Q.value = 0.4; farF.connect(farG);
      const dry = ctx.createGain(), wet = ctx.createGain(), lvl = ctx.createGain(); lvl.gain.value = SET.sfx / 100; farLvl = lvl; dry.gain.value = 0.2; wet.gain.value = 0.5; farG.connect(lvl); lvl.connect(dry); dry.connect(sfxOut); lvl.connect(wet); wet.connect(verbFar); }
    if (on !== farOn) { farOn = on; farG.gain.setTargetAtTime(on ? 1 : 0, t, on ? 0.6 : 0.2); }
    if (!on) return;
    for (let k = Math.max(farK + 1, Math.floor(t / DISTANT_SPAN)); k * DISTANT_SPAN < t + 2; k++) { farK = k; if (k % 2 === 0) for (const s of distantPlan(farSeed, k)) { const at = k * DISTANT_SPAN + s.at; if (at > t + 0.05) farShot(at, s); } }
  }

  // a volume change glides for a moment and lands exactly on the value: writing the gain directly clicks
  function glide(p, v) { const t = ctx.currentTime; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(v, t + 0.05); }
  function toggleMute() { muted = !muted; if (master) glide(master.gain, muted ? 0 : 0.82); return muted; }
  // the effects' stage: far (the title's battle behind a menu) or open (a battle of your own). Down slowly, about a second and a half; up in under half a second
  function far(on) { farStage = !!on; if (!ctx) return; const t = ctx.currentTime, tc = on ? 0.5 : 0.13; stageG.gain.setTargetAtTime(on ? STAGE_FAR : 1, t, tc); stageF.frequency.setTargetAtTime(on ? STAGE_LP : STAGE_OPEN, t, tc); stageW.gain.setTargetAtTime(on ? STAGE_WET : 0, t, tc); }
  function applyVolumes() { if (uiBus) glide(uiBus.gain, SET.sfx / 100); if (farLvl) glide(farLvl.gain, SET.sfx / 100); if (sfxBus) glide(sfxBus.gain, SET.sfx / 100); if (musicBus) glide(musicBus.gain, musicLevel()); }
  // what is coming out of a bus right now, for the browser checks
  const probes = new Map();
  function levelOf(bus) { if (!ctx) return 0; if (!probes.has(bus)) { const a = ctx.createAnalyser(); a.fftSize = 2048; bus.connect(a); probes.set(bus, a); } const a = probes.get(bus), d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); return Math.max(...d.map(Math.abs)); }

  /* the score lives in score.js; this keeps time for it, and stops asking for notes while the music is turned off */
  const Music = (() => {
    let score = null, mode = 'off', tension = 0, theme = 'sphere';
    function start() { if (score || !ctx) return; score = createScore(ctx, musicBus); score.setTheme(theme); score.setMode(mode); score.setTension(tension); tick(); }
    function tick() { if (!ctx) return; setTimeout(tick, 250); distant(mode === 'title'); if (musicLevel() > 0) score.update(ctx.currentTime); else score.silence(ctx.currentTime); }
    return {
      start,
      setMode(m) { mode = m; if (score) score.setMode(m); },
      setTension(v) { tension = clamp(v, 0, 1); if (score) score.setTension(tension); },
      setTheme(th) { theme = th || 'sphere'; if (score) score.setTheme(theme); },
      // the result of a battle: the music's own soft chord, or the effects' fanfare if the music is off
      sting(win) { if (score && musicLevel() > 0 && !muted) score.sting(win, ctx.currentTime); else fanfare(win); },
      level() { return levelOf(musicBus); },
      render(seconds, plan, opts) { return renderScore(seconds, plan, opts); },
      get mode() { return mode; }, get tension() { return tension; }, get theme() { return theme; },
      get voices() { return score ? score.voices : 0; }, get skipped() { return score ? score.skipped : 0; },
      get farShots() { return farShots; }, farLevel() { return farG ? levelOf(farG) : 0; }, get log() { return score ? score.log : []; },
    };
  })();

  // how loud a microphone is, 0 to 1, for the watch's bars: it is only measured, never played
  function hear(stream) { if (!ctx) return { level: () => 0, stop() { } }; const a = ctx.createAnalyser(), s = ctx.createMediaStreamSource(stream), d = new Uint8Array(a.fftSize = 512); s.connect(a);
    return { level() { a.getByteTimeDomainData(d); let m = 0; for (const v of d) m += (v - 128) * (v - 128); return Math.min(1, Math.sqrt(m / d.length) / 128 * 5); }, stop() { s.disconnect(); } }; }
  // the sound a clip records: one destination, kept with its track (a stopped track cannot be had again), fed by the master only while a clip records
  let tapOut = null, tapOn = false;
  function tap() { if (!ctx || !master) return null; if (!tapOut) tapOut = ctx.createMediaStreamDestination(); if (!tapOn) { master.connect(tapOut); tapOn = true; } return tapOut.stream; }
  function untap() { if (!tapOn) return; tapOn = false; try { master.disconnect(tapOut); } catch (e) { } }
  // how the sound is doing, for the test room's report: the browser's own count of holes in it, where it tells
  function health() { if (!ctx) return null; const p = ctx.playbackStats || ctx.playoutStats || null; return { state: ctx.state, rate: ctx.sampleRate, buffer: Math.round((ctx.baseLatency || 0) * 1000), holes: p ? p.underrunEvents ?? p.fallbackFramesEvents ?? null : null, lost: p ? p.underrunDuration ?? (p.fallbackFramesDuration != null ? p.fallbackFramesDuration / 1000 : null) : null, skippedBars: Music.skipped, off: muted ? 'muted' : SET.sfx === 0 ? 'effects at 0' : '' }; }

  return {
    setRoom, setUnderwater, setDist, carHum, sgOpen, sgShell, sgClose, dryFire, swap, scopeIn,
    lineLatch, lineMiss, slip, trimJet, pushOff, parry, clash, glance, mineLay, nadeBounce,
    splash, vacuum, pulse, siren, dial, mumble, whistle, cellDoor, chirp, health, hear, hold, tap, untap,
    init, wind, zap, pop, rifle, shotgun, mg, mgHit, jam, bolt, magOut, magIn, magReady,
    lob, tick, iceBurst, freeze, hurt, thud, cleave, bump, crawlTick, click, chime, radio,
    fanfare, whoosh, slash, clink, shatter, growl, roar, horn, lineFire, lineOff, ropeCut, snag,
    whip, whipLand, slam, handCatch, airStart, air, airStop, breath, toggleMute, applyVolumes,
    pageShown, far, Music, sfxLevel: () => levelOf(sfxBus), outLevel: () => levelOf(sfxOut),
    get farStage() { return farStage; }, get muted() { return muted; }, get ready() { return !!ctx; },
    get state() { return ctx ? ctx.state : null; }, get room() { return curRoom; },
  };
})();
export const Music = Audio.Music;
