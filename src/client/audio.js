// All sound is synthesized with WebAudio: effects, a steel-room reverb, ventilation hum, and the music in score.js.
import { clamp } from '../sim/index.js';
import { SET } from './settings.js';
import { createScore, renderScore, distantPlan, DISTANT_SPAN } from './score.js';
import { leadOf, mgAt } from './soundgate.js';

const STAGE_FAR = 0.06, STAGE_WET = 0.12, STAGE_LP = 700, STAGE_OPEN = 18000; // the effects behind the title: the dry level, the send into the far reverb, the low-pass, and the low-pass wide open
export const MUSIC_HERE = { on: true }; // off in the second half of a game for two (duoseat.js): one music for one room
const FAR_PEAK = 0.1; // the title's far-away shots, before their low-pass: well under the music
export const Audio = (() => {
  let ctx = null, master = null, sfxBus = null, uiBus = null, sfxOut = null, stageG = null, stageF = null, stageW = null, verbFar = null, farStage = true, musicBus = null, verb = null, noise = null, muted = false, humG = null;
  function init() {
    if (ctx) { wake(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(comp);
    sfxBus = ctx.createGain(); sfxBus.gain.value = SET.sfx / 100;
    /* the stage every effect goes through on its way out. Behind the title and its menus the battle on screen is far away: STAGE_FAR of its level through a low-pass, and most of what is heard
       is a second reverb. far(false) opens it for a battle of your own. Its three values only ever glide, so nothing clicks. A menu's click goes round it (uiBus), on the same slider */
    sfxOut = ctx.createGain(); sfxOut.connect(master); uiBus = ctx.createGain(); uiBus.gain.value = SET.sfx / 100; uiBus.connect(master);
    stageF = ctx.createBiquadFilter(); stageF.type = 'lowpass'; stageF.Q.value = 0.4; stageF.frequency.value = farStage ? STAGE_LP : STAGE_OPEN; stageG = ctx.createGain(); stageG.gain.value = farStage ? STAGE_FAR : 1;
    stageW = ctx.createGain(); stageW.gain.value = farStage ? STAGE_WET : 0; sfxBus.connect(stageF); stageF.connect(stageG); stageG.connect(sfxOut); stageF.connect(stageW);
    musicBus = ctx.createGain(); musicBus.gain.value = musicLevel(); musicBus.connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // a big steel room: synthetic impulse response for the reverb send
    const ir = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const b = ir.getChannelData(ch); for (let i = 0; i < b.length; i++) { const t = i / ctx.sampleRate; b[i] = (Math.random() * 2 - 1) * Math.exp(-t * 2.6) * (t < 0.01 ? t * 100 : 1) * (1 + 0.3 * Math.sin(i * 0.002 + ch)); } }
    verb = ctx.createConvolver(); verb.buffer = ir; verbFar = ctx.createConvolver(); verbFar.buffer = ir; stageW.connect(verbFar); verbFar.connect(sfxOut); const vg = ctx.createGain(); vg.gain.value = 0.28; verb.connect(vg); vg.connect(sfxBus);
    // ventilation hum of a very large room
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.type = 'sawtooth'; o2.type = 'sawtooth'; o1.frequency.value = 47; o2.frequency.value = 50.5;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 130;
    humG = ctx.createGain(); humG.gain.value = 0.0; o1.connect(lp); o2.connect(lp); lp.connect(humG); humG.connect(sfxBus); o1.start(); o2.start();
    const air = ctx.createBufferSource(); air.buffer = noise; air.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.4;
    const ag = ctx.createGain(); ag.gain.value = 0.014; air.connect(bp); bp.connect(ag); ag.connect(humG); air.start();
    humG.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 2);
    Music.start();
  }
  // a page that opens silent is 'suspended'; a call or an app switch on iOS leaves it 'interrupted'. Only a real gesture or the page's return brings either back
  let held = false; // (a game for two is open over this one: together.js)
  function wake() { if (ctx && ctx.state !== 'running' && !document.hidden && !held) ctx.resume().catch(() => { }); }
  // the audio clock stops with the page: the score asks for nothing while it is away, and what it had laid down plays on from there, with no backlog
  function pageShown() { if (!ctx) return; if (document.hidden || held) ctx.suspend().then(wake, () => { }); else wake(); } // back before the suspend settled: wake once it has
  function hold(on) { held = on; pageShown(); }
  const soon = () => ctx.currentTime + leadOf(ctx.baseLatency); // when a sound asked for now begins (soundgate.js)
  const ok = () => ctx && !muted && !document.hidden && !held;
  let vac = false; const musicLevel = () => !vac && SET.musicOn && MUSIC_HERE.on ? SET.music / 100 : 0;
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(Math.max(peak, 0.0002), t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function out(pan, wet = 0.6) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); p.connect(sfxBus); if (wet > 0) { const w = ctx.createGain(); w.gain.value = wet; p.connect(w); w.connect(verb); } return p; }
  function burst(t, dur, filterType, freq, peak, dest, q = 1) { const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; const f = ctx.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q; const g = ctx.createGain(); env(g, t, 0.003, peak, dur); n.connect(f); f.connect(g); g.connect(dest); n.start(t, Math.random() * Math.max(0, noise.duration - dur - 0.05)); n.stop(t + dur + 0.05); }
  // (k: how much higher and shorter. pop: one round of the handgun, three to a pull, so each is quieter than the flash gun's)
  function pop(vol = 1, pan = 0) { zap(vol * 0.7, pan, 1.5); }
  function zap(vol = 1, pan = 0, k = 1) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.5);
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(2400 * k, t); o.frequency.exponentialRampToValueAtTime(240 * k, t + 0.1 / k);
    const g = ctx.createGain(); env(g, t, 0.003, 0.14 * vol, 0.12 / k); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.2);
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.setValueAtTime(900 * k, t); o2.frequency.exponentialRampToValueAtTime(90 * k, t + 0.18 / k); const g2 = ctx.createGain(); env(g2, t, 0.002, 0.12 * vol, 0.16 / k); o2.connect(g2); g2.connect(p); o2.start(t); o2.stop(t + 0.25);
    burst(t, 0.06, 'highpass', 3500, 0.07 * vol, p); }
  // the M24: a crack, a long low report under it and the room answering, so it is never taken for the flash gun's zap
  // the machine gun: one short dry crack a shot, evenly spaced (soundgate.mgAt), so 14 shots a second are a steady rattle and two guns at once are not a wall
  let mgT = 0;
  function mg(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = mgAt(soon(), mgT); if (t < 0) return; mgT = t; const p = out(pan, 0.35);
    burst(t, 0.035, 'bandpass', 1500 + Math.random() * 500, 0.3 * vol, p, 0.8); burst(t, 0.07, 'lowpass', 300, 0.28 * vol, p);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.07); const g = ctx.createGain(); env(g, t, 0.002, 0.4 * vol, 0.07); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.1); } // (the weight of it: a low knock under every crack)
  // a machine-gun bullet landing on a suit: a short flat smack
  function mgHit(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.2); burst(t, 0.04, 'bandpass', 700, 0.3 * vol, p, 1.2); burst(t, 0.02, 'highpass', 3000, 0.1 * vol, p); }
  // a jam: the bolt stops on metal, then a hiss of heat
  function jam(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.5);
    burst(t, 0.05, 'bandpass', 900, 0.4 * vol, p, 3); burst(t + 0.07, 0.04, 'bandpass', 640, 0.3 * vol, p, 3); burst(t + 0.12, 0.7, 'highpass', 5200, 0.1 * vol, p); }
  function rifle(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.9);
    burst(t, 0.05, 'highpass', 2200, 0.3 * vol, p); burst(t, 0.45, 'lowpass', 520, 0.34 * vol, p);
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.32);
    const g = ctx.createGain(); env(g, t, 0.002, 0.26 * vol, 0.38); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.5);
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.setValueAtTime(95, t); o2.frequency.exponentialRampToValueAtTime(34, t + 0.5); const g2 = ctx.createGain(); env(g2, t, 0.004, 0.4 * vol, 0.55); o2.connect(g2); g2.connect(p); o2.start(t); o2.stop(t + 0.7); }
    function shotgun(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.95); burst(t, 0.08, 'highpass', 1800, 0.36 * vol, p); burst(t, 0.22, 'bandpass', 900, 0.38 * vol, p, 0.6); burst(t, 0.5, 'lowpass', 360, 0.52 * vol, p); const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.28); const g = ctx.createGain(); env(g, t, 0.002, 0.55 * vol, 0.38); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.45); }
  // the bolt worked after a shot: two small clacks, up and back, then forward and down. k: how long it takes, a share of Normal's wait (the battle's fire rate)
  function bolt(vol = 1, pan = 0, k = 1) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(0.2, 0.15); for (const [d, f] of [[0.28, 2600], [0.5, 1700], [0.95, 2100], [1.12, 3000]]) burst(t + d * k, 0.03, 'bandpass', f, 0.1 * vol, p, 3); }
  // a magazine: out of the weapon (a catch, then it slides), and home into it (a thump, then the catch), each at the moment the rules move it; and the bolt let forward, ready
  function magOut(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.15); burst(t, 0.02, 'bandpass', 3400, 0.22 * vol, p, 3); burst(t + 0.035, 0.11, 'bandpass', 1500, 0.1 * vol, p, 1.4); burst(t + 0.12, 0.03, 'bandpass', 900, 0.12 * vol, p, 2); }
  function magIn(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.15); burst(t, 0.05, 'lowpass', 420, 0.5 * vol, p); burst(t, 0.03, 'bandpass', 1300, 0.28 * vol, p, 2); burst(t + 0.05, 0.02, 'bandpass', 3100, 0.2 * vol, p, 4); }
  function magReady(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.2); burst(t, 0.03, 'bandpass', 2100, 0.16 * vol, p, 3); burst(t + 0.07, 0.035, 'bandpass', 2900, 0.22 * vol, p, 3);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(620, t + 0.08); o.frequency.exponentialRampToValueAtTime(1240, t + 0.2); const g = ctx.createGain(); env(g, t + 0.08, 0.01, 0.035 * vol, 0.14); o.connect(g); g.connect(p); o.start(t + 0.08); o.stop(t + 0.3); }
  // a grenade leaving the hand, one coming back off the room, and the burst: a sharp crack of ice with a falling ring under it
  function lob(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.3); burst(t, 0.16, 'bandpass', 900, 0.12 * vol, p, 0.8);
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(1800, t + 0.02); const g = ctx.createGain(); env(g, t + 0.02, 0.002, 0.05 * vol, 0.05); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.12); }
  function tick(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.5);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(700, t + 0.06); const g = ctx.createGain(); env(g, t, 0.002, 0.16 * vol, 0.08); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.15); burst(t, 0.03, 'highpass', 3000, 0.08 * vol, p); }
  function iceBurst(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 1);
    burst(t, 0.07, 'highpass', 1800, 0.34 * vol, p); burst(t, 0.7, 'bandpass', 3200, 0.2 * vol, p, 1.5); burst(t, 0.5, 'lowpass', 300, 0.3 * vol, p);
    for (let i = 0; i < 6; i++) { const o = ctx.createOscillator(); o.type = 'triangle'; const f0 = 700 * (1 + i * 0.41); o.frequency.setValueAtTime(f0 * 1.6, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.2, t + 0.7);
      const g = ctx.createGain(); env(g, t + i * 0.012, 0.004, 0.07 * vol, 0.7); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.95); } }
  function freeze(vol = 1, pan = 0, full = false) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.8);
    burst(t, full ? 0.5 : 0.25, 'bandpass', 2600, 0.14 * vol, p, 2);
    for (let i = 0; i < (full ? 5 : 3); i++) { const o = ctx.createOscillator(); o.type = 'triangle'; const f0 = (full ? 900 : 1300) * (1 + i * 0.37); o.frequency.setValueAtTime(f0, t + i * 0.03); o.frequency.exponentialRampToValueAtTime(f0 * (full ? 0.12 : 0.32), t + i * 0.03 + (full ? 0.5 : 0.22));
      const g = ctx.createGain(); env(g, t + i * 0.03, 0.01, 0.08 * vol, full ? 0.55 : 0.25); o.connect(g); g.connect(p); o.start(t + i * 0.03); o.stop(t + 0.9); } }
  // a hit in a room with gravity : no ice, a dull blow to a body. A whole suit down adds a second, lower one as it slumps
  function hurt(vol = 1, pan = 0, full = false) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.3);
    for (let i = 0; i < (full ? 2 : 1); i++) { const t0 = t + i * 0.16, o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(i ? 70 : 130, t0); o.frequency.exponentialRampToValueAtTime(i ? 30 : 45, t0 + 0.18);
      const g = ctx.createGain(); env(g, t0, 0.004, (i ? 0.3 : 0.38) * vol, 0.22); o.connect(g); g.connect(p); o.start(t0); o.stop(t0 + 0.35); burst(t0, 0.09, 'lowpass', i ? 400 : 700, 0.16 * vol, p); } }
  function thud(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.4);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.16);
    const g = ctx.createGain(); env(g, t, 0.005, 0.35 * vol, 0.2); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.3); burst(t, 0.08, 'lowpass', 900, 0.1 * vol, p); }
  // a longsword going in: the edge's short hiss, and a blow to the body under it, lower and longer the harder it struck (k, 0 to 1)
  function cleave(vol = 1, pan = 0, k = 0.5) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.5);
    burst(t, 0.05, 'highpass', 2400, 0.2 * vol, p); burst(t, 0.1 + 0.1 * k, 'lowpass', 900 - 350 * k, 0.3 * vol, p);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(150 - 45 * k, t); o.frequency.exponentialRampToValueAtTime(48 - 14 * k, t + 0.14 + 0.1 * k);
    const g = ctx.createGain(); env(g, t, 0.004, 0.42 * vol, 0.18 + 0.14 * k); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.45); }
  // into water: the slap, the rush of it closing, and drops coming down
  // no air round him (airplay.js): the city's sound and the music are gone at once, and what is left is his own blood, which goes round the stage as a menu's click does
  function vacuum(on) { if (!ctx || on === vac) return; vac = on; glide(sfxOut.gain, on ? 0.015 : 1); glide(musicBus.gain, musicLevel()); }
  function pulse(vol = 1) { if (!ok()) return; const t = soon(); for (const [at, f, v] of [[0, 58, 0.9], [0.13, 46, 0.6]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f, t + at); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + at + 0.14); g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(v * vol, t + at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.18); o.connect(g); g.connect(uiBus); o.start(t + at); o.stop(t + at + 0.2); } }
  function splash(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.6); burst(t, 0.09, 'lowpass', 700, 0.4 * vol, p); burst(t + 0.02, 0.55, 'bandpass', 900, 0.32 * vol, p, 0.7); burst(t + 0.12, 0.9, 'highpass', 2600, 0.1 * vol, p); }
  function bump(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.7);
    burst(t, 0.12, 'lowpass', 500, 0.3 * vol, p);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.25);
    const g = ctx.createGain(); env(g, t, 0.004, 0.25 * vol, 0.3); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.4); }
  function crawlTick(vol = 1) { if (!ok()) return; const t = soon(), p = out(0, 0.3); burst(t, 0.05, 'bandpass', 1200, 0.05 * vol, p, 3); }
  // the chase (chaseplay.js), as loud as Settings has the police (SET.police): one round of a siren, two notes; a policeman's whistle; a cell door
  function siren(vol = 0.4, pan = 0) { vol *= SET.police / 100; if (!ok() || vol < 0.004) return; const t = soon(), p = out(pan, 0.5); for (const [k, f] of [[0, 620], [0.52, 465]]) { const o = ctx.createOscillator(), l = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; l.type = 'lowpass'; l.frequency.value = 1500; g.gain.setValueAtTime(0.0001, t + k); g.gain.linearRampToValueAtTime(vol * 0.16, t + k + 0.04); g.gain.setValueAtTime(vol * 0.16, t + k + 0.46); g.gain.linearRampToValueAtTime(0.0001, t + k + 0.53); o.connect(l); l.connect(g); g.connect(p); o.start(t + k); o.stop(t + k + 0.56); } }
  // the call: the tone of a phone that rings at the other end, and one picked up (a click, then a voice too far off to make out)
  // somebody in the street says something nobody can make out: syllables of a throat behind two formants. vol: 0 to 1, seed: whose voice, mood: 0 to himself, 1 angry (higher, louder, faster), 2 hit (one falling groan)
  function mumble(vol, seed = 0, mood = 0) {
    if (!ok() || !(vol > 0.02)) return; const p = out(0, 0.12), hz = 88 + (seed % 97) * (seed % 2 ? 0.7 : 1.4), n = mood === 2 ? 1 : 3 + (seed % 4), long = mood === 2 ? 0.5 : mood === 1 ? 0.13 : 0.17; let t = soon();
    for (let i = 0; i < n; i++) { const o = ctx.createOscillator(), g = ctx.createGain(), k = hz * (mood === 1 ? 1.45 : 1) * (0.9 + Math.random() * 0.25), len = long * (0.8 + Math.random() * 0.5); o.type = 'sawtooth'; o.frequency.setValueAtTime(k * (mood === 2 ? 1.5 : 1), t); o.frequency.linearRampToValueAtTime(k * (mood === 2 ? 0.7 : 0.92), t + len);
      for (const [f, a] of [[320 + Math.random() * 420, 1], [900 + Math.random() * 1100, 0.45]]) { const l = ctx.createBiquadFilter(); l.type = 'bandpass'; l.Q.value = 5; l.frequency.setValueAtTime(f, t); l.frequency.linearRampToValueAtTime(f * (0.8 + Math.random() * 0.4), t + len); const b = ctx.createGain(); b.gain.value = a; o.connect(l); l.connect(b); b.connect(g); }
      env(g, t, 0.02, vol * (mood ? 0.6 : 0.35), len); g.connect(p); o.start(t); o.stop(t + len + 0.1); t += len * (i % 3 === 2 ? 1.6 : 1.05); }
  }
  function dial(up = false) { if (!ok()) return; const t = soon(), p = out(0, 0.2); if (up) { burst(t, 0.03, 'bandpass', 2600, 0.12, p, 1); for (let i = 0; i < 9; i++) { const o = ctx.createOscillator(), l = ctx.createBiquadFilter(), g = ctx.createGain(), k = t + 0.12 + i * 0.105; o.type = 'sawtooth'; o.frequency.setValueAtTime(105 + Math.random() * 55, k); o.frequency.linearRampToValueAtTime(95 + Math.random() * 40, k + 0.09); l.type = 'bandpass'; l.frequency.value = 700 + Math.random() * 1300; l.Q.value = 3; env(g, k, 0.01, 0.22, 0.08); o.connect(l); l.connect(g); g.connect(p); o.start(k); o.stop(k + 0.12); } return; }
    for (const f of [440, 480]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.03); g.gain.setValueAtTime(0.09, t + 0.75); g.gain.linearRampToValueAtTime(0.0001, t + 0.8); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.85); } }
  function whistle(vol = 0.5, pan = 0) { vol *= SET.police / 100; if (!ok() || vol < 0.004) return; const t = soon(), p = out(pan, 0.5), o = ctx.createOscillator(), w = ctx.createOscillator(), d = ctx.createGain(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = 2350; w.frequency.value = 34; d.gain.value = 130; w.connect(d); d.connect(o.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 0.12, t + 0.03); g.gain.setValueAtTime(vol * 0.12, t + 0.5); g.gain.linearRampToValueAtTime(0.0001, t + 0.62); o.connect(g); g.connect(p); o.start(t); w.start(t); o.stop(t + 0.65); w.stop(t + 0.65); }
  function cellDoor(vol = 1) { if (!ok()) return; const t = soon(), p = out(0, 0.9); for (const [f, d, v] of [[92, 0.5, 0.5], [331, 1.1, 0.16], [547, 0.9, 0.12], [1260, 0.5, 0.06]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = f < 100 ? 'triangle' : 'square'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(p); o.start(t); o.stop(t + d + 0.05); } }
  function click() { if (!ok()) return; const t = soon(), p = ctx.createStereoPanner(); p.connect(uiBus); const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 1400; const g = ctx.createGain(); env(g, t, 0.002, 0.05, 0.04); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.08); }
  function chime(n = 0) { if (!ok()) return; const t = soon(), p = out(0, 0.8); const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 660 * Math.pow(1.19, n); const g = ctx.createGain(); env(g, t, 0.01, 0.16, 0.7); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.9); }
  function radio(n = 3) { // an acknowledgement blip over the suit radio
    if (!ok()) return; const t = soon(), p = out(0.3, 0.1); const bpf = ctx.createBiquadFilter(); bpf.type = 'bandpass'; bpf.frequency.value = 1800; bpf.Q.value = 2; bpf.connect(p);
    for (let i = 0; i < n; i++) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 900 + Math.random() * 500; const g = ctx.createGain(); env(g, t + i * 0.07, 0.005, 0.05, 0.05); o.connect(g); g.connect(bpf); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.08); }
    burst(t, n * 0.07, 'bandpass', 2200, 0.03, p, 1); }
  function fanfare(win) { if (!ok()) return; const t = soon(), p = out(0, 0.9);
    const notes = win ? [220, 277, 330, 440, 554, 660] : [220, 207, 185, 165, 110];
    notes.forEach((f, i) => { const o = ctx.createOscillator(); o.type = win ? 'triangle' : 'sawtooth'; o.frequency.value = f; const g = ctx.createGain(); env(g, t + i * 0.12, 0.02, 0.12, win ? 1.4 : 1.8); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800; o.connect(lp); lp.connect(g); g.connect(p); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 2.2); }); }
  // the wind of your own speed (a room with gravity), and the hum of a rope that pulls: built the first time there is any, then only turned up and down.
  // Quiet on purpose: at the top speed it sits under the effects. Called every frame, it only writes a new level when the level has moved
  // on: in a battle with gravity. Off, the noise and the oscillators are stopped and let go, and made again the next time there is wind
  let windG = null, windF = null, humR = null, windSrc = [], windAt = -1, humAt = -1;
  function wind(level = 0, pull = 0, on = true) {
    if (!ctx) return;
    if (!on) { if (windG) { for (const n of windSrc) { try { n.stop(); } catch (e) { } n.disconnect(); } windG.disconnect(); humR.disconnect(); windG = windF = humR = null; windSrc = []; windAt = humAt = -1; } return; }
    if (!ok()) level = pull = 0; if (!windG && level <= 0 && pull <= 0) return;
    if (!windG) { const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 500; windF.Q.value = 0.6; windG = ctx.createGain(); windG.gain.value = 0; n.connect(windF); windF.connect(windG); windG.connect(sfxBus); n.start();
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(); o.type = 'triangle'; o.frequency.value = 118; o2.type = 'sine'; o2.frequency.value = 236.7; lp.type = 'lowpass'; lp.frequency.value = 900; humR = ctx.createGain(); humR.gain.value = 0; o.connect(lp); o2.connect(lp); lp.connect(humR); humR.connect(sfxBus); o.start(); o2.start(); windSrc = [n, o, o2]; }
    const t = ctx.currentTime;
    if (Math.abs(level - windAt) > 0.02) { windAt = level; windG.gain.setTargetAtTime(0.09 * level * level, t, 0.25); windF.frequency.setTargetAtTime(380 + 1500 * level, t, 0.3); }
    if (Math.abs(pull - humAt) > 0.02) { humAt = pull; humR.gain.setTargetAtTime(0.018 * pull, t, 0.06); }
  }
  // one breath of a man who has run: in, a little higher, and out
  function breath(vol = 1) { if (!ok()) return; const t = soon(), p = out(0, 0.1); burst(t, 0.2, 'bandpass', 1500, 0.05 * vol, p, 1.1); burst(t + 0.27, 0.34, 'bandpass', 760, 0.085 * vol, p, 0.9); }
  function whoosh(vol = 1) { if (!ok()) return; const t = soon(), p = out(0, 0.5); const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2400, t + 1.2); f.Q.value = 0.7; const g = ctx.createGain(); env(g, t, 0.6, 0.12 * vol, 1.2); n.connect(f); f.connect(g); g.connect(p); n.start(t); n.stop(t + 2.2); }
  // the ice blade through the air: a bright filtered swish; claws are lower and rougher
  // rise: how many swings came before this one in a chain; each lifts it three semitones, so a combo is heard climbing
  function slash(vol = 1, pan = 0, claw = false, rise = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.35), up = 2 ** (Math.min(4, rise || 0) / 4);
    const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = claw ? 1.5 : 4;
    f.frequency.setValueAtTime((claw ? 500 : 1800) * up, t); f.frequency.exponentialRampToValueAtTime((claw ? 1400 : 7000) * up, t + 0.16);
    const g = ctx.createGain(); env(g, t, 0.03, (claw ? 0.22 : 0.18) * vol, 0.16); n.connect(f); f.connect(g); g.connect(p); n.start(t); n.stop(t + 0.3);
    if (!claw) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(3200 * up, t + 0.05); o.frequency.exponentialRampToValueAtTime(5200 * up, t + 0.2); const g2 = ctx.createGain(); env(g2, t + 0.05, 0.01, 0.03 * vol, 0.25); o.connect(g2); g2.connect(p); o.start(t + 0.05); o.stop(t + 0.4); }
    else { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(90, t); o.frequency.linearRampToValueAtTime(60, t + 0.25); const g2 = ctx.createGain(); env(g2, t, 0.02, 0.08 * vol, 0.25); o.connect(g2); g2.connect(p); o.start(t); o.stop(t + 0.35); } }
  // a blade driven into the steel: a ringing metallic clink
  function clink(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.9);
    for (const [f, d] of [[2630, 0.6], [3910, 0.45], [5270, 0.3]]) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = ctx.createGain(); env(g, t, 0.002, 0.07 * vol, d); o.connect(g); g.connect(p); o.start(t); o.stop(t + d + 0.1); }
    burst(t, 0.03, 'highpass', 4000, 0.1 * vol, p); }
  // ice breaking apart
  function shatter(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.7);
    for (let i = 0; i < 6; i++) burst(t + i * 0.025 + Math.random() * 0.02, 0.06, 'bandpass', 2500 + Math.random() * 4000, 0.09 * vol, p, 3);
    burst(t, 0.3, 'lowpass', 700, 0.12 * vol, p); }
  // something wet and wrong unfolding out of a vent
  function growl(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.8);
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(70 + Math.random() * 20, t); o.frequency.linearRampToValueAtTime(48, t + 0.7);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 23; const lg = ctx.createGain(); lg.gain.value = 18; lfo.connect(lg); lg.connect(o.frequency);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; const g = ctx.createGain(); env(g, t, 0.15, 0.14 * vol, 0.7);
    o.connect(f); f.connect(g); g.connect(p); o.start(t); lfo.start(t); o.stop(t + 1); lfo.stop(t + 1); burst(t, 0.5, 'bandpass', 300, 0.06 * vol, p, 1); }
  // the wave horn: two detuned low brass tones
  function horn() { if (!ok()) return; const t = soon(), p = out(0, 0.9);
    for (const f of [73.4, 110, 110.8]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(1100, t + 0.5);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.25); g.gain.setValueAtTime(0.09, t + 1.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      o.connect(lp); lp.connect(g); g.connect(p); o.start(t); o.stop(t + 1.9); } }
  // a line leaving the shoulder: a quick rising zip of cable
  function lineFire(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.4);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(500, t); o.frequency.exponentialRampToValueAtTime(2800, t + 0.07); const g = ctx.createGain(); env(g, t, 0.003, 0.1 * vol, 0.09); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.14);
    burst(t, 0.07, 'highpass', 3000, 0.06 * vol, p); }
  // letting go: the cable falling slack
  function lineOff(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.3);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(1500, t); o.frequency.exponentialRampToValueAtTime(420, t + 0.06); const g = ctx.createGain(); env(g, t, 0.002, 0.08 * vol, 0.07); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.12); }
  // a rope cut: a snap, and the cable twanging away
  function ropeCut(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.5);
    burst(t, 0.025, 'highpass', 4000, 0.22 * vol, p);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(1900, t); o.frequency.exponentialRampToValueAtTime(240, t + 0.22); const g = ctx.createGain(); env(g, t, 0.002, 0.12 * vol, 0.24); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.3); }
  // a blade catching on a rope: one small tick of ice on cable
  function snag(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.3);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(3100, t); o.frequency.exponentialRampToValueAtTime(1900, t + 0.04); const g = ctx.createGain(); env(g, t, 0.001, 0.07 * vol, 0.06); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.09); }
  // the whip: a crack, and a rising whine anyone near can place
  function whip(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.7);
    burst(t, 0.03, 'highpass', 2500, 0.35 * vol, p);
    const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(800, t); f.frequency.exponentialRampToValueAtTime(5200, t + 0.4); const g = ctx.createGain(); env(g, t, 0.02, 0.2 * vol, 0.45); n.connect(f); f.connect(g); g.connect(p); n.start(t); n.stop(t + 0.55);
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(1500, t + 0.5); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; const g2 = ctx.createGain(); env(g2, t, 0.05, 0.09 * vol, 0.5); o.connect(lp); lp.connect(g2); g2.connect(p); o.start(t); o.stop(t + 0.65); }
  // a whip landing: the blade going through, and the ice ringing after it
  function whipLand(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.8);
    burst(t, 0.05, 'highpass', 1800, 0.35 * vol, p); burst(t, 0.3, 'lowpass', 600, 0.25 * vol, p);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.25); const g = ctx.createGain(); env(g, t, 0.003, 0.4 * vol, 0.3); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.4);
    for (const [f, d] of [[1760, 0.7], [2630, 0.5]]) { const r = ctx.createOscillator(); r.type = 'sine'; r.frequency.value = f; const rg = ctx.createGain(); env(rg, t, 0.002, 0.07 * vol, d); r.connect(rg); rg.connect(p); r.start(t); r.stop(t + d + 0.1); } }
  /* the blade through the air for as long as a swing sweeps (main.js bladeAir): a voice made when the swing starts, a looping noise through a band-pass and a low sine under it,
     its level and pitch written every frame from how fast the point moves (juice.js whooshTone), and only when they have moved; let go when the swing ends.
     Muted or hidden, it is written silent and goes on being written, so it comes back where the blade is */
  function airStart() { if (!ctx) return null; const t = ctx.currentTime, p = ctx.createStereoPanner(), w = ctx.createGain(); w.gain.value = 0.35; p.connect(sfxBus); p.connect(w); w.connect(verb);
    const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; n.loopStart = Math.random(); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 1;
    const g = ctx.createGain(); g.gain.value = 0; const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 60; const og = ctx.createGain(); og.gain.value = 0;
    n.connect(f); f.connect(g); g.connect(p); o.connect(og); og.connect(p); n.start(t); o.start(t); return { n, o, f, g, og, p, w, at: [-1, -1, -1, -1, -9] }; }
  function air(h, vol, pan, T) { if (!h || !ctx) return; const t = ctx.currentTime, a = h.at, v = ok() ? vol : 0;
    if (Math.abs(v * T.g - a[0]) > 0.002) { a[0] = v * T.g; h.g.gain.setTargetAtTime(a[0], t, 0.025); }
    if (Math.abs(v * T.sub - a[1]) > 0.002) { a[1] = v * T.sub; h.og.gain.setTargetAtTime(a[1], t, 0.04); }
    if (Math.abs(T.f - a[2]) > a[2] * 0.03) { a[2] = T.f; h.f.frequency.setTargetAtTime(T.f, t, 0.03); h.f.Q.setTargetAtTime(T.q, t, 0.05); h.o.frequency.setTargetAtTime(T.sf, t, 0.05); }
    if (Math.abs(pan - a[4]) > 0.05) { a[4] = pan; h.p.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.03); } }
  function airStop(h) { if (!h || !ctx) return; const t = ctx.currentTime; h.g.gain.setTargetAtTime(0, t, 0.05); h.og.gain.setTargetAtTime(0, t, 0.06); try { h.n.stop(t + 0.4); h.o.stop(t + 0.4); } catch (e) { }
    h.n.onended = () => { for (const k of ['n', 'o', 'f', 'g', 'og', 'p', 'w']) h[k].disconnect(); }; }
  // a slam: the whole body into the steel, low and long
  function slam(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.9);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(26, t + 0.45); const g = ctx.createGain(); env(g, t, 0.004, 0.7 * vol, 0.55); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.7);
    burst(t, 0.2, 'lowpass', 700, 0.5 * vol, p); burst(t, 0.04, 'bandpass', 1900, 0.2 * vol, p, 1.5); }
  // a hand closing on a swing: a short gloved slap
  function handCatch(vol = 1, pan = 0) { if (!ok() || vol < 0.02) return; const t = soon(), p = out(pan, 0.4);
    burst(t, 0.05, 'bandpass', 950, 0.28 * vol, p, 1.2); const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.07); const g = ctx.createGain(); env(g, t, 0.002, 0.16 * vol, 0.08); o.connect(g); g.connect(p); o.start(t); o.stop(t + 0.14); }
  /* the title's far-away battle: a volley of laser shots now and then from somewhere deep in the school, under the music. The shots are planned from the audio clock alone
     (score.js distantPlan: span k of the clock is always the same volley for one seed), a span laid as it comes within two seconds, each a soft falling tone through one low-pass and mostly into the room's reverb.
     Every envelope starts and ends at 0, and leaving the title closes one gain slowly, so nothing clicks. It is an effect: the effects' slider at 0 and mute silence it. The battle behind the title is far away too (the stage above), so these are thin: every other span, past the stage */
  let farG = null, farF = null, farLvl = null, farK = -1, farOn = false, farShots = 0; const farSeed = Date.now() & 0x7fffffff;
  function farShot(at, s) { const p = ctx.createStereoPanner(), o = ctx.createOscillator(), g = ctx.createGain(); p.pan.value = s.pan; o.type = 'triangle'; farShots++;
    o.frequency.setValueAtTime(1500 * s.pitch, at); o.frequency.exponentialRampToValueAtTime(170 * s.pitch, at + 0.24);
    g.gain.value = 0; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(FAR_PEAK * s.level, at + 0.03); g.gain.exponentialRampToValueAtTime(FAR_PEAK * s.level * 0.02, at + 0.36); g.gain.linearRampToValueAtTime(0, at + 0.42);
    o.connect(g); g.connect(p); p.connect(farF); o.start(at); o.stop(at + 0.44); o.onended = () => { g.disconnect(); p.disconnect(); }; }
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
  function toggleMute() { muted = !muted; if (master) glide(master.gain, muted ? 0 : 0.8); return muted; }
  // the effects' stage: far (the title's battle behind a menu) or open (a battle of your own). Down slowly, about a second and a half; up in under half a second
  function far(on) { farStage = !!on; if (!ctx) return; const t = ctx.currentTime, tc = on ? 0.5 : 0.13; stageG.gain.setTargetAtTime(on ? STAGE_FAR : 1, t, tc); stageF.frequency.setTargetAtTime(on ? STAGE_LP : STAGE_OPEN, t, tc); stageW.gain.setTargetAtTime(on ? STAGE_WET : 0, t, tc); }
  function applyVolumes() { if (uiBus) glide(uiBus.gain, SET.sfx / 100); if (farLvl) glide(farLvl.gain, SET.sfx / 100); if (sfxBus) glide(sfxBus.gain, SET.sfx / 100); if (musicBus) glide(musicBus.gain, musicLevel()); }
  // what is coming out of a bus right now, for the browser checks
  const probes = new Map();
  function levelOf(bus) { if (!ctx) return 0; if (!probes.has(bus)) { const a = ctx.createAnalyser(); a.fftSize = 2048; bus.connect(a); probes.set(bus, a); } const a = probes.get(bus), d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); return Math.max(...d.map(Math.abs)); }

  /* the score lives in score.js; this keeps time for it, and stops asking for notes while the music is turned off */
  const Music = (() => {
    let score = null, mode = 'off', tension = 0;
    function start() { if (score || !ctx) return; score = createScore(ctx, musicBus); score.setMode(mode); score.setTension(tension); tick(); }
    function tick() { if (!ctx) return; setTimeout(tick, 250); distant(mode === 'title'); if (musicLevel() > 0) score.update(ctx.currentTime); else score.silence(ctx.currentTime); }
    return { start, setMode(m) { mode = m; if (score) score.setMode(m); }, setTension(v) { tension = clamp(v, 0, 1); if (score) score.setTension(tension); },
      // the result of a battle: the music's own soft chord, or the effects' fanfare if the music is off
      sting(win) { if (score && musicLevel() > 0 && !muted) score.sting(win, ctx.currentTime); else fanfare(win); },
      level() { return levelOf(musicBus); },
      render(seconds, plan, opts) { return renderScore(seconds, plan, opts); },
      get mode() { return mode; }, get tension() { return tension; }, get voices() { return score ? score.voices : 0; }, get skipped() { return score ? score.skipped : 0; }, get farShots() { return farShots; }, farLevel() { return farG ? levelOf(farG) : 0; }, get log() { return score ? score.log : []; } };
  })();
  // everything that is heard, as a stream a recorder can take (the clip of the last freeze): made the first time it is asked for, null before any sound has been made
  // how loud a microphone is, 0 to 1, for the watch's bars: it is only measured, never played
  function hear(stream) { if (!ctx) return { level: () => 0, stop() { } }; const a = ctx.createAnalyser(), s = ctx.createMediaStreamSource(stream), d = new Uint8Array(a.fftSize = 512); s.connect(a);
    return { level() { a.getByteTimeDomainData(d); let m = 0; for (const v of d) m += (v - 128) * (v - 128); return Math.min(1, Math.sqrt(m / d.length) / 128 * 5); }, stop() { s.disconnect(); } }; }
  // the sound a clip records: one destination, kept with its track (a stopped track cannot be had again), fed by the master only while a clip records
  let tapOut = null, tapOn = false;
  function tap() { if (!ctx || !master) return null; if (!tapOut) tapOut = ctx.createMediaStreamDestination(); if (!tapOn) { master.connect(tapOut); tapOn = true; } return tapOut.stream; }
  function untap() { if (!tapOn) return; tapOn = false; try { master.disconnect(tapOut); } catch (e) { } }
  // how the sound is doing, for the test room's report: the browser's own count of holes in it, where it tells
  function health() { if (!ctx) return null; const p = ctx.playbackStats || ctx.playoutStats || null; return { state: ctx.state, rate: ctx.sampleRate, buffer: Math.round((ctx.baseLatency || 0) * 1000), holes: p ? p.underrunEvents ?? p.fallbackFramesEvents ?? null : null, lost: p ? p.underrunDuration ?? (p.fallbackFramesDuration != null ? p.fallbackFramesDuration / 1000 : null) : null, skippedBars: Music.skipped, off: muted ? 'muted' : SET.sfx === 0 ? 'effects at 0' : '' }; }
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
  return { get muted() { return muted; }, splash, vacuum, pulse, siren, dial, mumble, whistle, cellDoor, chirp, health, hear, hold, tap, untap, init, wind, zap, pop, rifle, shotgun, mg, mgHit, jam, bolt, magOut, magIn, magReady, lob, tick, iceBurst, freeze, hurt, thud, cleave, bump, crawlTick, click, chime, radio, fanfare, whoosh, slash, clink, shatter, growl, horn, lineFire, lineOff, ropeCut, snag, whip, whipLand, slam, handCatch, airStart, air, airStop, breath, toggleMute, applyVolumes, pageShown, far, Music, sfxLevel: () => levelOf(sfxBus), outLevel: () => levelOf(sfxOut), get farStage() { return farStage; }, get muted() { return muted; }, get ready() { return !!ctx; }, get state() { return ctx ? ctx.state : null; } };
})();
export const Music = Audio.Music;
