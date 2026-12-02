// The workbench (the sandbox page): the real game in a frame that fills the window, driven from outside through its
// debug hook (window.__battleroom), so any screen or staged moment can be opened by a link. Its controls are a drawer
// over the game (the ` key or the corner button); the tuning is the game's own panel (F2 in the game). From the drawer, or from an agent's shell through the relay
// (tools/bench.mjs), a scenario is loaded, watched from outside, slowed, stepped, recorded as data and photographed.
// It ships with the game (sandbox.html is the build's second page, opened by the title's Sandbox button); the relay that lets an agent
// drive it is the dev server's alone (mise run sandbox), and without it the page works as it always did. The tuning panel it uses is the game's (src/client/tunepanel.js).
import { SITUATIONS, VARIANTS, STYLE_PICK, HOME, makeHelper } from './situations.js';
import { SCREENS } from './screens.js';
import { catalog, matches } from './catalog.js';
import { makeRecorder } from './record.js';
import { connectBench } from './bench.js';
import { KNOBS, readKnobs, knobText, knobLine } from './knobs.js';
import { makeFlight, flightNow, TIER_WORD } from './flight.js';
import { makeLab, labRow } from './lab.js';

const $ = id => document.getElementById(id);
const SIZES = { desktop: { w: 1280, h: 720, label: 'Desktop' }, phone: { w: 390, h: 844, label: 'Phone upright' }, 'phone-wide': { w: 844, h: 390, label: 'Phone sideways' } };
const SPEEDS = [1, 0.5, 0.25, 0.1];
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- the link: everything that decides what is shown lives in the address after the # ---
// the option a link with no variant opens: the group's `open`, else its first
const first = g => g.options.find(o => o.id === g.open) || g.options[0];
function readLink() {
  const q = new URLSearchParams(location.hash.slice(1)), size = SIZES[q.get('size')] ? q.get('size') : 'desktop';
  const sit = SITUATIONS.find(s => s.id === q.get('situation')), scr = SCREENS.find(s => s.id === q.get('screen'));
  const item = sit || scr || HOME, kind = scr && !sit ? 'screen' : 'situation', group = kind === 'situation' && item.variants ? VARIANTS[item.variants] : null;
  const pick = p => p.options.includes(q.get(p.key)) ? q.get(p.key) : p.open;
  return { kind, item, size, group, style: pick(STYLE_PICK.you), bot: pick(STYLE_PICK.bot), level: ['0', '2'].includes(q.get('level')) ? +q.get('level') : STYLE_PICK.level.open, variant: group ? (group.options.find(o => o.id === q.get('variant')) || first(group)) : null,
    touch: q.has('touch') ? q.get('touch') === '1' : size !== 'desktop', pad: q.get('pad') === '1', speed: SPEEDS.includes(+q.get('speed')) ? +q.get('speed') : 1, paused: q.get('paused') === '1', low: q.get('quality') === 'low',
    // the viewer: play it (or, for a staged moment, the camera the moment was staged for), fly free, or follow a soldier (who: its number; none: the first one in it)
    knobs: readKnobs(k => q.get(k)), // the tuning of a room with gravity: only what differs from the rules' own is in the link
    truth: q.get('truth') !== '0', // the sword lab's truth overlay: on unless the link says truth=0
    cam: ['free', 'follow'].includes(q.get('view')) ? q.get('view') : 'play', who: /^\d{1,3}$/.test(q.get('who') || '') ? +q.get('who') : null };
}
function link(change = {}) {
  const v = { ...view, ...change }, q = new URLSearchParams();
  q.set(v.kind, v.item.id); if (v.size !== 'desktop') q.set('size', v.size);
  const group = v.kind === 'situation' && v.item.variants ? VARIANTS[v.item.variants] : null; if (group && v.variant && group.options.includes(v.variant) && v.variant !== first(group)) q.set('variant', v.variant.id);
  if (v.kind === 'situation' && v.item.styles) for (const k of ['you', 'bot']) { const p = STYLE_PICK[k], val = v[p.key]; if (val !== p.open) q.set(p.key, val); }
  if (v.kind === 'situation' && v.item.styles && v.level !== STYLE_PICK.level.open) q.set('level', v.level);
  if (v.kind === 'situation' && v.item.knobs) for (const k of KNOBS) if (v.knobs[k.key] != null) q.set(k.key, v.knobs[k.key]);
  if (v.touch !== (v.size !== 'desktop')) q.set('touch', v.touch ? '1' : '0'); if (v.pad) q.set('pad', '1'); if (v.speed !== 1) q.set('speed', v.speed); if (v.paused) q.set('paused', '1'); if (v.low) q.set('quality', 'low');
  if (v.kind === 'situation' && v.item.lab && !v.truth) q.set('truth', '0');
  if (v.cam !== 'play') { q.set('view', v.cam); if (v.cam === 'follow' && v.who != null) q.set('who', v.who); }
  return '#' + q.toString();
}
let view = readLink();

// --- the game in its frame ---
let frame = null, run = 0, live = null; // live: { b, H, i, acc, tune } once the item is up
let rec = null, wantRec = false; const recent = []; // the recorder while a recording runs; "record the next load"; the last events, for the telemetry
// code that writes to the world from outside the rules (a situation's init, frame and tell) runs through here, so a recording keeps what it changed
const out = fn => rec && rec.on ? rec.outside(fn) : fn();
// round every tick of the game in the frame: the recorder's two halves, and the events as they happen
function onTick(w, phase) {
  const b = game(), p = K && b && b.pilot, s = p && p.soldier;
  if (LAB) LAB.tick(w, phase); // the sword lab's readout: the swings and what the events say came of them
  if (rec) { if (phase) rec.after(w); else rec.before(w); if (phase && rec.ticks >= 36000) setTimeout(stopRecording, 0); } // ten minutes is the most one recording holds
  if (s && phase) {
    // the readout: the fastest and the longest off every surface since the last restart
    FLY.tick(s); for (const e of w.events) FLY.event(e, s.id); // (the events are read here, before the game drains them)
  }
  if (phase) { for (const e of w.events) if (e.type !== 'log') recent.push(e.type + (e.id != null ? ':' + e.id : '') + (e.by != null && e.by >= 0 ? '<' + e.by : '')); if (recent.length > 24) recent.splice(0, recent.length - 24); }
}
// --- tuning: the game's own panel (src/client/tunepanel.js) does the writing; the link holds the set and the recorder hears every write ---
// K: the page's hold on the game's own copy of the rules (C, its constants module, for the readout) and the ground's height. FLY: the readout's records
let K = null; const FLY = makeFlight();
let LAB = null; // the sword lab (lab.js) while a lab situation is up: its overlay in the game's scene and its readout
// the link's set, on the game that is running (the panel writes only what differs from what is in force)
// (an option of a variant may carry knobs of its own, the hunt's fury: under the link's, which win)
function applyKnobs() { const b = game(); if (K && b && b.tune && b.world) b.tune.set({ ...(view.variant && view.variant.knobs), ...view.knobs }); }
// the flight readout's numbers (flight.js), read off the pilot's suit and the rules' GRAV as the knobs have it
function flyNow() { const b = game(), s = b && b.world && b.player; return K && s ? flightNow(s, b.world, K.C.GRAV, K.floor, FLY) : null; }
// the same for the telemetry and the checks, rounded
function flyShort() { const f = flyNow(), r = v => v == null ? null : +v.toFixed(1); if (!f) return null;
  return { height: r(f.height), speed: r(f.speed), tier: TIER_WORD[f.tier], rope: r(f.rope), gas: r(f.gas), tank: f.tank, hands: f.hands.map(h => h.state === 'cooling' ? 'cooling ' + h.left.toFixed(1) : h.state), roll: f.roll.state, stun: r(f.stun), last: f.last ? { speed: r(f.last.speed), tier: TIER_WORD[f.last.tier], rolled: f.last.rolled } : null, top: r(f.top), air: r(f.air), hits: f.hits, saved: f.saved, standing: f.standing }; }
// the readout on the page: built once in sandbox.html, and only its numbers, widths and classes are written here
const HAND_WORD = { ready: 'ready', out: 'out', cooling: '' }, ROLL_WORD = { ready: 'ready', rolling: 'rolling', locked: 'locked', cooling: 'landing only', none: 'no' };
function drawFly(f) {
  const el = $('fly'), t = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; }, top = Math.max(f.hard, f.marks[2]) * 1.05, pc = v => Math.min(100, v / top * 100).toFixed(1) + '%';
  el.dataset.tier = f.tier; t('flySpeed', f.speed.toFixed(0)); t('flyTier', f.tier ? TIER_WORD[f.tier] + ' if you hit' : ''); t('flyHeight', f.height.toFixed(0));
  $('flyBar').style.width = pc(f.speed); $('flySoft').style.left = pc(f.soft); f.marks.forEach((m, i) => { $('flyM' + (i + 1)).style.left = pc(m); });
  $('flyGasBar').style.width = Math.min(100, f.gas / f.tank * 100).toFixed(1) + '%'; t('flyGas', f.gas.toFixed(1)); $('flyGasRow').classList.toggle('low', f.gas < 1); $('flyGasRow').classList.toggle('burn', f.pulling > 0);
  f.hands.forEach((h, i) => { const e = $(i ? 'flyR' : 'flyL'); e.dataset.s = h.state; t(i ? 'flyRv' : 'flyLv', h.state === 'cooling' ? h.left.toFixed(1) + ' s' : h.state === 'out' ? h.len.toFixed(0) + ' m' : HAND_WORD[h.state]); });
  $('flyRoll').dataset.s = f.stun > 0 ? 'none' : f.roll.state; t('flyRollV', f.stun > 0 ? 'staggered ' + f.stun.toFixed(1) + ' s' : ROLL_WORD[f.roll.state] + (f.roll.left > 0 && f.roll.state !== 'rolling' ? ' ' + f.roll.left.toFixed(1) + ' s' : ''));
  const l = f.last; $('flyLast').dataset.tier = l ? l.tier : 0; t('flyLastV', l ? `${l.speed.toFixed(0)} m/s · ${l.tier ? TIER_WORD[l.tier] : 'unhurt'}${l.rolled ? ' · roll saved a tier' : ''}` : 'none yet');
  t('flyTop', f.top.toFixed(0)); t('flyAir', f.air.toFixed(1)); t('flyHits', f.hits.join(' / ')); t('flySaved', String(f.saved));
}
const game = () => frame && frame.contentWindow && frame.contentWindow.__battleroom;
// The game decides "is this a touch screen" once, as it loads, by asking the browser about the pointer. The sandbox
// answers that question for it, in the frame only, before the game's code runs.
function answerPointer(w, touch) {
  if (w.__sandboxPointer) return; const real = w.matchMedia.bind(w), say = (q, m) => ({ matches: m, media: q, onchange: null, addEventListener() { }, removeEventListener() { }, addListener() { }, removeListener() { }, dispatchEvent() { return false; } });
  w.matchMedia = q => /pointer:\s*coarse/.test(q) ? say(q, touch) : /pointer:\s*fine/.test(q) ? say(q, !touch) : real(q); w.__sandboxPointer = true;
}
// A pretend game pad, in the frame only: one nudge of a stick is what makes the game show pad hints.
function pretendPad(w, on) {
  const nav = w.navigator; if (!w.__realPads) w.__realPads = nav.getGamepads ? nav.getGamepads.bind(nav) : () => [];
  const t0 = performance.now(), btn = { pressed: false, touched: false, value: 0 };
  const pad = () => ({ id: 'Sandbox pad', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), buttons: Array.from({ length: 17 }, () => btn), axes: [performance.now() - t0 < 400 ? 0.9 : 0, 0, 0, 0] });
  try { Object.defineProperty(nav, 'getGamepads', { configurable: true, value: on ? () => [pad()] : w.__realPads }); } catch { }
}
function loadGame(touch) {
  if (frame) frame.remove();
  frame = document.createElement('iframe'); frame.id = 'game'; frame.title = 'The game'; frame.setAttribute('allow', 'fullscreen; gamepad'); $('device').appendChild(frame); fit();
  try { answerPointer(frame.contentWindow, touch); } catch { }
  frame.src = 'index.html';
  return new Promise((ok, fail) => { const t0 = performance.now(), f = frame, poll = setInterval(() => {
    if (f !== frame) { clearInterval(poll); return fail(new Error('replaced')); }
    let w = null; try { w = f.contentWindow; if (w.location.href !== 'about:blank') answerPointer(w, touch); } catch { }
    const b = w && w.__battleroom; if (b && b.state.mode === 'title') { clearInterval(poll); ok(b); }
    else if (performance.now() - t0 > 120000) { clearInterval(poll); fail(new Error('The game did not load in two minutes.')); } }, 4); });
}
// The game always fills the window. A desktop game is drawn at the window's own size, not stretched from 1280 x 720; a phone keeps its shape and is scaled to fit.
// The Full screen button gives the whole page the monitor, so the drawer, a note and the recording light come along
function fit() {
  const box = $('stage').getBoundingClientRect(), s = view.size === 'desktop' ? { w: Math.max(320, Math.round(box.width)), h: Math.max(240, Math.round(box.height)) } : SIZES[view.size], k = Math.min(box.width / s.w, box.height / s.h);
  const d = $('device'); d.style.width = s.w * k + 'px'; d.style.height = s.h * k + 'px'; d.dataset.size = view.size;
  if (frame) { frame.style.width = s.w + 'px'; frame.style.height = s.h + 'px'; frame.style.transform = `scale(${k})`; }
  $('sizeNote').textContent = `${s.w} × ${s.h}${Math.abs(k - 1) > 0.005 ? `, shown at ${Math.round(k * 100)}%` : ''}`;
}
document.addEventListener('fullscreenchange', fit);
$('full').addEventListener('click', () => { const st = document.documentElement; if (document.fullscreenElement) { document.exitFullscreen(); return; } if (!st.requestFullscreen) { $('full').textContent = 'No full screen in this browser'; return; } st.requestFullscreen().catch(() => { }); });
window.addEventListener('resize', fit);

const say = (text, bad) => { $('status').textContent = text; $('status').classList.toggle('bad', !!bad); };

async function show() {
  if (rec) stopRecording(); // a restart or another scenario ends a recording, and what it held is saved
  const recording = wantRec && readLink().kind === 'situation'; wantRec = false;
  const my = ++run; live = null; K = null; LAB = null; FLY.reset(); view = readLink(); draw(); say('Opening…'); window.__sandbox.ready = false; window.__sandbox.error = null;
  try {
    const b = await loadGame(view.touch); if (my !== run) return;
    const w = frame.contentWindow, doc = w.document;
    doc.addEventListener('keydown', drawerKey, true); doc.addEventListener('pointerdown', drawerShut, true); recent.length = 0; if (b.tap) b.tap(onTick);
    w.addEventListener('error', e => { window.__sandbox.error = String(e.message); say('The game reported an error: ' + e.message, true); });
    const style = doc.createElement('style'); style.textContent = 'html.sandbox-outside body > :not(#c) { visibility: hidden !important; } html.sandbox-staged #lockhint { display: none !important; }'; doc.head.appendChild(style);
    if (view.low) { b.GFX.auto = false; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'sandbox'); }
    if (view.pad) pretendPad(w, true);
    const gotTouch = doc.body.classList.contains('touch'); $('touchNote').hidden = gotTouch === view.touch;
    // the game's own tuning, the one copy the game in the frame reads: an option of an open decision is set there and nowhere else
    let tune = null, knobs = view.kind === 'situation' && view.item.knobs; if (view.variant || recording || knobs) { const C = b.C; tune = C.TUNE; /* (the game's own copy of the rules' constants, from its hook: a built page has no /src/ to import) */ if (view.variant && view.variant.set) view.variant.set(tune, C);
      if (knobs) K = { C, floor: -C.HY + C.R }; }
    // the panel's writes: a table or an edit of the world goes into a recording on its tick; a change made in the panel goes into the link
    // (a number the variant set, the hunt's fury, stays the variant's and out of the link, so the variant's buttons still change it)
    if (b.tune) b.tune.listen(ev => { if (my !== run) return; if (ev.t === 'change') { const own = (view.variant && view.variant.knobs) || {}, k = { ...ev.vals }; for (const key in own) if (k[key] === own[key]) delete k[key]; setView({ knobs: k }); } else if (rec && ev.t === 'table') rec.table(ev.path, ev.v); else if (rec && ev.t === 'edit') rec.edit(ev.pairs); });
    if (view.kind === 'situation') {
      const sc = view.item, H = makeHelper(b);
      // a variant's knobs that only count while a world is built (how many giants) go into the panel before it is; build() marks the world after
      if (K && view.variant && view.variant.knobs && b.tune) b.tune.set({ ...view.variant.knobs, ...view.knobs });
      b.startBattle(sc.mode, { side: 0, map: sc.map, ...(sc.team ? { team: sc.team } : {}), ...(sc.arms ? { arms: sc.arms } : {}), ...(typeof sc.lines === 'boolean' ? { lines: sc.lines } : {}) });
      if (view.variant && view.variant.build) view.variant.build(b.world);
      // a recording starts with the world, before its first tick: the tuning as this scenario has it, then every tick and every outside edit from here on
      if (recording) rec = makeRecorder(b.world, { hash: () => b.stateHash(), tune: JSON.parse(JSON.stringify(tune)), meta: { situation: sc.id, params: link().slice(1), when: new Date().toISOString(), device: `${innerWidth}x${innerHeight} ${view.touch ? 'touch' : view.pad ? 'pad' : 'keyboard'}` } });
      b.skipIntro(); b.setManual(true);
      if (K) { K.floor = (b.world.town ? b.world.town.ground : -K.C.HY) + K.C.R; /* (the wilds: height is read over the town's ground, the open ground's level too) */ applyKnobs(); } // the link's tuning, before the first tick: a recording holds it from its start
      // watching from outside, the staged camera stands aside for the game's own watching camera
      const cam0 = H.cam; H.cam = (p, look) => { if (view.cam === 'play') cam0(p, look); };
      while (b.world.tick < sc.tick) b.step(1);
      doc.documentElement.classList.toggle('sandbox-staged', !sc.play); doc.documentElement.classList.toggle('sandbox-outside', !sc.fp);
      if (sc.styles && !(view.variant && view.variant.id === 'today')) H.styles = { you: view.style, bot: view.bot, level: view.level };
      if (sc.init) out(() => sc.init(b, H));
      if (sc.lab) { LAB = makeLab(b); LAB.on = view.truth; }
      // a situation you play runs on the game's own clock, like a screen; a staged one is stepped from here, frame by frame
      // and it waits for you: the clock is held until you have taken the controls, or the bot would be on you first
      if (sc.play) { live = { b, H, i: 0, acc: 0, tune, battle: true, wait: !view.touch && !sc.watchOnly }; /* (a battle of bots only does not wait for anyone) */ if (!live.wait) b.setManual(view.paused || view.speed !== 1); }
      else { live = { b, H, i: 0, acc: 0, end: Math.round((sc.seconds + 1.5) * 30), tune, staged: true }; advance(1); }
    } else {
      const el = id => doc.getElementById(id), until = async (fn, ms = 40000) => { const t0 = performance.now(); while (!fn()) { if (my !== run) throw new Error('replaced'); if (performance.now() - t0 > ms) throw new Error('The game did not get there in time.'); await sleep(50); } };
      const u = { doc, win: w, el, until, click: sel => doc.querySelector(sel).click(),
        play: async () => { await until(() => ['intro', 'play'].includes(b.state.mode)); b.skipIntro(); await until(() => b.state.mode === 'play'); b.setManual(true); },
        toEnd: async () => { b.step(40); b.setManual(false); await until(() => ['outro', 'end'].includes(b.state.mode)); const o = b.state.outro; if (o) o.t = o.dur; await until(() => !el('end').hidden); },
        freezeSide: side => b.world.soldiers.filter(s => s.army.side === side).forEach(s => { s.full = s.disabled = true; s.fr = { head: true, torso: true, arms: true, legs: true }; s.outT = 0; }) };
      await view.item.go(b, u); if (my !== run) return;
      live = { b, u, i: 0, acc: 0, tune, battle: b.state.mode === 'play' && !b.state.paused };
      if (live.battle) b.setManual(view.paused || view.speed !== 1);
    }
    applyCam(); draw(); window.__sandbox.ready = true; tell();
  } catch (e) { if (my !== run || e.message === 'replaced') return; window.__sandbox.error = String(e.message || e); say('Could not open this: ' + (e.message || e), true); console.error(e); }
}

// one thirtieth of a second of a situation: the staged commands and the camera, then two ticks of the real rules
function advance(n) {
  if (!live || !live.H) return; const { b, H } = live, sc = view.item;
  if (!live.staged) { b.setManual(true); b.step(2 * n); return; }
  for (let k = 0; k < n && live.i < live.end; k++) { out(() => sc.frame(b, H, live.i, live.i / 30)); b.step(2); live.i++; }
}
function tell() {
  if (!live) return; let t = '';
  if (live.H) { const r = out(() => view.item.tell(live.b, live.H)); t = (live.wait ? 'The fight is waiting for you: click the room to take the controls.  ·  ' : '') + r.text + (live.staged && live.i >= live.end ? '  ·  The moment is over: press Restart to see it again.' : ''); window.__sandbox.told = r; }
  else t = 'This is the game itself: click in it and use it as a player would.';
  say(t);
}
// the game's tuning panel opens on the frame's right edge, under the readout: while it is open there, the readout stands at its left (--fly-right), or, on a short
// screen where the readout is a strip along the bottom, is centred in what the panel leaves (--fly-half). The frame is drawn scaled, so the panel's own pixels are
// scaled into the page's. An upright phone's panel is a sheet along the bottom (left 0): the readout stays where it is
function flyClear() {
  let right = 10, half = 0; const b = game();
  if (b && b.tune && b.tune.open) try { const r = frame.contentDocument.getElementById('tune').getBoundingClientRect(), f = frame.getBoundingClientRect(), k = f.width / frame.offsetWidth;
    if (r.width && r.left > 0) { const left = f.left + r.left * k; right = Math.max(10, Math.round(innerWidth - left + 10)); half = Math.max(0, Math.round((innerWidth - left) / 2)); } } catch { }
  const el = $('fly'), set = (n, v) => { if (el.style.getPropertyValue(n) !== v) el.style.setProperty(n, v); }; set('--fly-right', right + 'px'); set('--fly-half', half + 'px');
}
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; requestAnimationFrame(loop);
  $('rec').hidden = !rec; if (rec) $('rec').textContent = `Recording  ${Math.floor(rec.ticks / 3600)}:${String(Math.floor(rec.ticks / 60) % 60).padStart(2, '0')}`;
  const fl = live && view.kind === 'situation' && view.item.fly ? flyNow() : null; $('fly').hidden = !fl;
  if (fl) { drawFly(fl); flyClear(); }
  $('labOut').hidden = !LAB; if (LAB) drawLab();
  if (!live) return;
  if (live.staged) { if (!view.paused) { live.acc += dt * 30 * view.speed; const n = Math.min(4, Math.floor(live.acc)); if (n) { live.acc -= n; advance(n); tell(); } } }
  else { if (live.wait && (frame.contentDocument.pointerLockElement || view.cam !== 'play')) { live.wait = false; live.b.setManual(view.paused || view.speed !== 1); }
    if (live.battle && !live.wait && !view.paused && view.speed !== 1 && live.b.state.mode === 'play') { live.acc += dt * 60 * view.speed; const n = Math.min(8, Math.floor(live.acc)); if (n) { live.acc -= n; live.b.step(n); } } if (live.H) tell(); }
}
requestAnimationFrame(loop);

// the sword lab's readout over the game: the gap between the drawn blade and the rules' for you and the dummy, then the last swings, newest first
function drawLab() {
  const b = game(), me = b && b.player ? b.player.id : 0, gap = (id, who) => { const g = LAB.gaps[id]; if (!g) return '';
    return g.swinging ? `${who} swinging: drawn point ${g.tick.toFixed(2)} m from the rules' point this tick (${g.ahead >= 0 ? g.ahead.toFixed(2) + ' m ahead of it, on the way to the next tick' : (-g.ahead).toFixed(2) + ' m behind it'}), ${g.between.toFixed(2)} m from the nearest pose between the last two ticks (body drawn ${g.body.toFixed(2)} m off); drawn reach ${g.drawnReach} m, rules' ${g.rulesReach} m`
      : g.drawn === false ? `${who} holding: no blade drawn in the room (yours is the view model)` : `${who} holding: the rules have no blade, only the grip; the drawn point is ${g.drawnReach} m from it, the rules' reach is ${g.rulesReach} m`; };
  const dummy = live && live.H && !live.H.alone ? live.H.bot : null, lines = [gap(me, 'You'), dummy != null ? gap(dummy, 'Dummy') : ''].filter(Boolean);
  const html = lines.map(l => `<p class="gap">${l}</p>`).join('') + (LAB.log.length ? '<ol>' + LAB.log.slice(0, 6).map(r => `<li>${labRow(r, me)}</li>`).join('') + '</ol>' : '<p class="sub">No swing yet: click the room and swing, or open the drawer and press The dummy swings.</p>');
  if ($('labOut').dataset.html !== html) { $('labOut').innerHTML = html; $('labOut').dataset.html = html; }
}
// --- the page around it ---
function draw() {
  // the one list: a section heading, a group heading, its entries in their order, the screens not here yet greyed at the end of their group; the current one marked
  let sec = '', html = '';
  for (const g of catalog()) { if (g.section !== sec) { sec = g.section; html += `<h2 class="sec" data-sec="${sec}">${sec}</h2>`; }
    html += `<section class="grp" data-g="${g.id}"><h3>${g.title}</h3>` + g.rows.map(r => { const it = r.item, on = view.kind === r.kind && view.item === it, short = r.kind === 'situation' ? it.watch : r.kind === 'screen' ? it.note : 'Not here yet. ' + it.why;
      return r.kind === 'missing' ? `<div class="item off" data-f="${g.id}"><b>${it.title}</b><span>${short}</span></div>`
        : `<a class="item${on ? ' on' : ''}"${on ? ' aria-current="true"' : ''} data-f="${g.id}" href="${link({ kind: r.kind, item: it, variant: null, paused: false })}"><b>${it.title}</b><span>${short}</span></a>`; }).join('') + '</section>'; }
  $('catalog').innerHTML = html; filterList();
  $('what').textContent = view.item.title; $('watch').textContent = view.kind === 'situation' ? view.item.watch : view.item.note;
  $('sizes').innerHTML = Object.entries(SIZES).map(([k, s]) => `<a class="btn${view.size === k ? ' on' : ''}" href="${link({ size: k, touch: k !== 'desktop' })}">${s.label}</a>`).join('');
  $('touch').className = 'btn' + (view.touch ? ' on' : ''); $('touch').href = link({ touch: !view.touch }); $('touch').textContent = view.touch ? 'Touch: on' : 'Touch: off';
  $('pad').className = 'btn' + (view.pad ? ' on' : ''); $('pad').href = link({ pad: !view.pad }); $('pad').textContent = view.pad ? 'Game pad hints: on' : 'Game pad hints: off';
  $('pause').textContent = view.paused ? 'Play' : 'Pause'; $('pause').href = link({ paused: !view.paused }); $('pause').className = 'btn' + (view.paused ? ' on' : '');
  $('speeds').innerHTML = SPEEDS.map(s => `<a class="btn${view.speed === s ? ' on' : ''}" href="${link({ speed: s })}">${s === 1 ? 'Full speed' : s === 0.5 ? 'Half' : s === 0.25 ? 'Quarter' : 'Tenth'}</a>`).join('');
  $('cams').innerHTML = [['play', view.kind === 'situation' && !view.item.play ? 'As staged' : 'Play'], ['free', 'Free camera'], ['follow', 'Follow']].map(([k, l]) => `<a class="btn${view.cam === k ? ' on' : ''}" href="${link({ cam: k })}">${l}</a>`).join('');
  $('camNote').textContent = view.cam === 'free' ? 'Free camera: click the game, then W A S D fly and a drag looks around. V goes back to following.' : view.cam === 'follow' ? 'Following a soldier from behind: the arrow keys or Next and Previous change which, a drag looks around it. Your own suit gets no orders while you watch.' : '';
  $('record').textContent = rec ? 'Stop and save' : 'Record'; $('record').classList.toggle('on', !!rec); $('record').disabled = view.kind !== 'situation';
  const g = view.group; $('variants').hidden = !g;
  if (g) { $('variantTitle').textContent = `${g.head || `Open decision (issue #${g.issue})`}: ${g.title}`; $('variantOptions').innerHTML = g.options.map(o => `<a class="btn${view.variant === o ? ' on' : ''}" href="${link({ variant: o })}">${o.label}</a>`).join(''); $('variantNote').textContent = view.variant.note; }
  // the fighting styles and the bot's level: three rows, shown with the real swing only (today's cut has no style)
  const st = view.kind === 'situation' && view.item.styles && !(view.variant && view.variant.id === 'today'); $('styles').hidden = !st;
  if (st) { for (const k of ['you', 'bot']) { const p = STYLE_PICK[k]; $(k === 'you' ? 'styleYou' : 'styleBot').innerHTML = p.options.map(o => `<a class="btn${view[p.key] === o ? ' on' : ''}" href="${link({ [p.key]: o })}">${o[0].toUpperCase() + o.slice(1)}</a>`).join(''); }
    $('styleNote').textContent = `You: ${STYLE_PICK.note[view.style]} The bot: ${STYLE_PICK.note[view.bot]} A change takes hold at the next swing; nothing restarts.`;
    const lv = STYLE_PICK.level; $('styleLevel').innerHTML = lv.options.map(o => `<a class="btn${view.level === o.id ? ' on' : ''}" href="${link({ level: o.id })}">${o.label}</a>`).join('');
    $('levelNote').textContent = `The bot's level: ${lv.options.find(o => o.id === view.level).note} A change takes hold at once; nothing restarts.`; }
  // the tuning is the game's own panel: here only what is changed, as one line, and the way to open it
  // the sword lab's own row: the sword's length (the tuning panel's knob, in the link like any other), the truth overlay, the dummy's swing
  const lb = view.kind === 'situation' && !!view.item.lab; $('lab').hidden = !lb;
  if (lb) { const b = game(), def = b && b.tune && b.tune.def ? b.tune.def.sword : 7.5, cur = view.knobs.sword ?? def;
    $('labLen').innerHTML = [2.5, 5, def, 10, 12].filter((v, i, a) => a.indexOf(v) === i).sort((x, y) => x - y).map(v => { const k = { ...view.knobs }; if (v === def) delete k.sword; else k.sword = v; return `<a class="btn${cur === v ? ' on' : ''}" href="${link({ knobs: k })}">${v} m${v === def ? ' (the rules\' own)' : ''}</a>`; }).join('');
    $('labTruth').className = 'btn' + (view.truth ? ' on' : ''); $('labTruth').href = link({ truth: !view.truth }); $('labTruth').textContent = view.truth ? 'Truth overlay: on' : 'Truth overlay: off';
    $('labSwing').disabled = view.item.id !== 'lab'; }
  const kn = view.kind === 'situation' && !!view.item.knobs; $('knobs').hidden = !kn;
  if (kn) { const line = knobLine(view.knobs); $('knobLine').textContent = line || 'Nothing is changed: these are the rules\' own numbers.'; $('knobCopy').disabled = !line; }
  $('link').value = location.origin + location.pathname + link(); document.title = `${view.item.title} · Battle Room workbench`;
}
// the filter at the top of the list: every word typed must be in an entry's title, id, room or group; a heading with nothing left under it goes too
function filterList() {
  const text = $('filter').value, rows = catalog(); let shown = 0; const secs = {};
  for (const g of rows) { const el = $('catalog').querySelector(`section[data-g="${g.id}"]`); if (!el) continue; const items = el.querySelectorAll('.item'); let n = 0;
    g.rows.forEach((r, i) => { const ok = matches(r, g, text); items[i].hidden = !ok; if (ok) n++; }); el.hidden = !n; shown += n; secs[g.section] = (secs[g.section] || 0) + n; }
  for (const h of $('catalog').querySelectorAll('h2.sec')) h.hidden = !secs[h.dataset.sec];
  $('none').hidden = shown > 0;
}
$('filter').addEventListener('input', filterList);
$('filter').addEventListener('keydown', e => { if (e.key === 'Escape' && $('filter').value) { e.stopPropagation(); $('filter').value = ''; filterList(); } });
// what must reload the game, and what only changes how it is shown or how fast it runs
const heavy = v => [v.kind, v.item.id, v.variant && v.variant.id, v.touch, v.pad, v.low].join('|');
function onLink() {
  const was = view, now = readLink();
  if (heavy(was) !== heavy(now)) return show();
  view = now; draw(); fit(); applyCam(); applyKnobs(); if (LAB) LAB.on = view.truth;
  if (live && live.H && live.H.styles) { live.H.styles.you = view.style; live.H.styles.bot = view.bot; live.H.styles.level = view.level; tell(); } // a style or the bot's level changes on the duel that is running (tell puts it on the suits)
  if (live && !live.staged && live.battle && !live.wait) live.b.setManual(view.paused || view.speed !== 1);
}
window.addEventListener('hashchange', onLink);
// a change to the link made by code (a button that is not a link, an order from the relay): in the address and in force at once
function setView(change) { const h = link(change); if (h === location.hash) return; history.replaceState(null, '', h); onLink(); }

// --- the viewer: the game's own watching camera, on a battle of your own ---
function applyCam() {
  const b = live && live.b; if (!b || !b.spectate || !b.world) return; const on = view.cam !== 'play' || (view.kind === 'situation' && !!view.item.watchOnly); // a battle of bots only is always watched
  if (on) b.freecam(null);
  if (b.spectate(on) !== on || !on) return; // not in a battle (a menu screen): nothing to watch
  if ((view.cam === 'free') !== b.watch.free) b.toggleFree();
  if (view.cam === 'follow' && view.who != null && b.watch.following !== view.who) b.follow(view.who);
}
for (const [id, d] of [['next', 1], ['prev', -1]]) $(id).addEventListener('click', () => turnTo(d));
function turnTo(d) { setView({ cam: 'follow', who: null }); const b = live && live.b; if (b && b.cycleFollow && b.watch && b.state.watching) b.cycleFollow(d); }

// --- the drawer ---
function setDrawer(on) { document.body.classList.toggle('drawer', on); if (on) { try { const d = frame && frame.contentDocument; if (d && d.pointerLockElement) d.exitPointerLock(); } catch { } $('close').focus({ preventScroll: true }); } else if (frame) { try { frame.contentWindow.focus(); } catch { } } }
// the ` key, in this page or in the game's frame (the frame has the keyboard while you play). Not while typing a name into the game
function drawerKey(e) { if (e.code !== 'Backquote' || /^(INPUT|TEXTAREA)$/.test(e.target.tagName || '')) return; e.preventDefault(); e.stopPropagation(); setDrawer(!document.body.classList.contains('drawer')); }
window.addEventListener('keydown', drawerKey, true);
$('open').addEventListener('click', () => setDrawer(true)); $('close').addEventListener('click', () => setDrawer(false));
// a click on the game closes the drawer; a pick from the lists closes it too, so the thing picked is what you see
$('stage').addEventListener('pointerdown', () => setDrawer(false)); const drawerShut = () => { if (document.body.classList.contains('drawer')) setDrawer(false); }; // the frame swallows its own clicks, so show() listens inside it too
$('list').addEventListener('click', e => { if (e.target.closest('a.item')) setDrawer(false); });
{ const q = new URLSearchParams(location.hash.slice(1)); setDrawer(!q.has('situation') && !q.has('screen')); }

// --- a note from the agent ---
function note(text) { $('noteText').textContent = text; $('note').hidden = !text; }
$('noteOk').addEventListener('click', () => { note(''); try { frame.contentWindow.focus(); } catch { } });

// --- recording: start restarts the scenario and records it from its first tick; stop hands it to the relay, which writes clips/bench/ ---
function startRecording() { if (view.kind !== 'situation') { note('Only a situation can be recorded, not a screen. Pick one from the drawer.'); return; } wantRec = true; show(); }
async function stopRecording() {
  if (!rec) return; const r = rec; rec = null; draw();
  const data = r.done({ told: window.__sandbox.told ? window.__sandbox.told.text : null }), secs = (data.ticks / 60).toFixed(0);
  try { if (!relay.up) throw new Error('no relay'); const a = await relay.post('recording', { rec: data }); if (!a.ok) throw new Error(a.error || 'refused'); $('recNote').textContent = `Saved ${secs} s as ${a.file.split('/').slice(-3).join('/')}`; }
  catch (e) { // no relay to take it: it becomes a download, so nothing recorded is lost
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })), a = document.createElement('a'); a.href = url; a.download = `${data.situation}-${data.when.replace(/[:.]/g, '-')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    $('recNote').textContent = `The relay did not take it (${e.message}), so ${secs} s were saved as a download.`; }
}
$('record').addEventListener('click', () => { if (rec) stopRecording(); else startRecording(); });

// --- one picture of the game's canvas, as the owner's graphics card drew it: at most 960 wide ---
// asked for from inside the frame's own animation frame, which runs after the game's and so reads the picture just drawn
function takeShot() { return new Promise((ok, no) => { const w = frame && frame.contentWindow, c = w && w.document.getElementById('c'); if (!c) return no(new Error('no game is up'));
  w.requestAnimationFrame(() => { try { const k = Math.min(1, 960 / c.width), o = document.createElement('canvas'); o.width = Math.round(c.width * k); o.height = Math.round(c.height * k); o.getContext('2d').drawImage(c, 0, 0, o.width, o.height); ok(o.toDataURL('image/jpeg', 0.82)); } catch (e) { no(e); } }); }); }

// --- the relay: an agent on this machine drives this page (node tools/bench.mjs) ---
const relay = connectBench({
  info: () => { const b = game(); return { situation: view.item.id, kind: view.kind, params: link().slice(1), size: `${innerWidth}x${innerHeight}`, device: view.touch ? 'touch' : view.pad ? 'pad' : 'keyboard', fps: b && b.fps ? Math.round(b.fps) : null, view: view.cam === 'follow' && b && b.watch ? `follow ${b.watch.following}` : view.cam, speed: view.speed, paused: view.paused, recording: rec ? rec.ticks : 0, tuning: K ? knobText(view.knobs) : '', ready: window.__sandbox.ready, error: window.__sandbox.error }; },
  tele: () => { const b = game(); if (!b || !b.world) return { mode: b ? b.state.mode : 'loading' };
    const s = (b.state.watching && !b.watch.free ? b.world.soldiers[b.watch.following] : null) || b.player, r3 = v => v.toArray().map(x => +x.toFixed(2));
    return { tick: b.world.tick, mode: b.state.mode, pos: s ? r3(s.pos) : null, speed: s ? +s.vel.length().toFixed(2) : null, hand: s ? s.hand || 'nothing' : null, fly: view.item.fly ? flyShort() : null, state: s ? (s.full ? 'frozen whole' : Object.keys(s.fr).filter(k => s.fr[k]).map(k => k + ' frozen').join(', ')) : '', view: view.cam === 'play' ? null : b.watch.free ? 'free' : 'follow ' + b.watch.following, events: recent.splice(0) }; },
  order(m) {
    if (m.t === 'load') { setDrawer(false); if ('#' + m.hash === location.hash) show(); else location.hash = m.hash; }
    else if (m.t === 'say') note(m.text);
    else if (m.t === 'set') { if (view.kind !== 'situation' || !view.item.knobs) return; const knobs = { ...view.knobs }; for (const [k, v] of Object.entries(m.knobs || {})) { if (v === null || (game() && game().tune && v === game().tune.def[k])) delete knobs[k]; else knobs[k] = v; } setView({ knobs }); }
    else if (m.t === 'view') { if (m.mode === 'next' || m.mode === 'prev') turnTo(m.mode === 'next' ? 1 : -1); else setView({ cam: m.mode, who: m.mode === 'follow' ? m.who : null }); }
    else if (m.t === 'speed') setView(m.speed === 0 ? { paused: true } : { paused: false, speed: m.speed });
    else if (m.t === 'step') $('step').click();
    else if (m.t === 'restart') show();
    else if (m.t === 'record') { if (m.what === 'start') startRecording(); else stopRecording(); }
    else if (m.t === 'shot') takeShot().then(jpeg => relay.post('shot', { jpeg, situation: view.item.id })).catch(e => console.error(e));
  },
  state(up, why) { $('relay').textContent = up ? 'An agent on this machine can drive this page: the relay is connected.' : why === 'lost' ? 'The relay went away; the page tries again by itself.' : 'No relay here: this page was not started by mise run sandbox, so no agent can drive it. Everything else works.'; },
});
$('restart').addEventListener('click', () => show());
// the dummy swings once, in its style: the lab presses for it on the next tick (lab.js)
$('labSwing').addEventListener('click', () => { if (LAB && live && live.H && !live.H.alone) LAB.press = live.H.bot; setDrawer(false); });
$('knobReset').addEventListener('click', () => setView({ knobs: {} }));
// the game's own tuning panel, opened in the frame (F2 there does the same)
$('knobOpen').addEventListener('click', () => { const b = game(); setDrawer(false); if (b && b.toggleTune && !(b.tune && b.tune.open)) b.toggleTune(); });
// the changed numbers as one line of name=value pairs, for the clipboard: what to paste to the agent, or after "node tools/bench.mjs set"
$('knobCopy').addEventListener('click', async () => { const line = knobLine(view.knobs), b = $('knobCopy'); if (!line) return; try { await navigator.clipboard.writeText(line); } catch { const r = document.createRange(); r.selectNodeContents($('knobLine')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); document.execCommand && document.execCommand('copy'); } b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy these numbers'; }, 1500); });
$('step').addEventListener('click', () => { if (!view.paused) location.hash = link({ paused: true }); if (!live) return; if (live.staged) { advance(1); tell(); } else if (live.battle) { live.b.setManual(true); live.b.step(2); } });
$('copy').addEventListener('click', async () => { $('link').select(); try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = 'Copied'; } catch { document.execCommand && document.execCommand('copy'); $('copy').textContent = 'Copied'; } setTimeout(() => { $('copy').textContent = 'Copy link'; }, 1500); });

// for tools/sandbox-check.cjs and for an agent at the console: what is up, and a way to run a situation forward without waiting
window.__sandbox = { ready: false, error: null, told: null, SITUATIONS, SCREENS, VARIANTS, get view() { return view; }, get game() { return game(); }, get live() { return live; }, get rec() { return rec; }, get relay() { return relay; }, get knobs() { const b = game(); return K && b && b.tune ? b.tune.values() : null; }, get fly() { return flyShort(); }, get flight() { return FLY; }, get lab() { return LAB; }, startRecording, stopRecording, takeShot, restart: () => show(), setView, setDrawer, note,
  advance(n) { advance(n); tell(); return window.__sandbox.told; }, shows() { return live && !live.H ? !!view.item.shows(live.b, live.u) : null; }, link };
show();
