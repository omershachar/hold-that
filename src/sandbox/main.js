// The sandbox page: the real game in a frame, driven from outside through its debug hook (window.__battleroom), so any
// screen or staged moment can be opened by a link. Nothing here is part of the game: it is served by the dev server
// only (mise run sandbox) and never built into dist/.
import { SITUATIONS, VARIANTS, makeHelper } from './situations.js';
import { SCREENS, MISSING } from './screens.js';

const $ = id => document.getElementById(id);
const SIZES = { desktop: { w: 1280, h: 720, label: 'Desktop' }, phone: { w: 390, h: 844, label: 'Phone upright' }, 'phone-wide': { w: 844, h: 390, label: 'Phone sideways' } };
const SPEEDS = [1, 0.5, 0.25, 0.1];
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- the link: everything that decides what is shown lives in the address after the # ---
function readLink() {
  const q = new URLSearchParams(location.hash.slice(1)), size = SIZES[q.get('size')] ? q.get('size') : 'desktop';
  const sit = SITUATIONS.find(s => s.id === q.get('situation')), scr = SCREENS.find(s => s.id === q.get('screen'));
  const item = sit || scr || SITUATIONS[0], kind = scr && !sit ? 'screen' : 'situation', group = kind === 'situation' && item.variants ? VARIANTS[item.variants] : null;
  return { kind, item, size, group, variant: group ? (group.options.find(o => o.id === q.get('variant')) || group.options[0]) : null,
    touch: q.has('touch') ? q.get('touch') === '1' : size !== 'desktop', pad: q.get('pad') === '1', speed: SPEEDS.includes(+q.get('speed')) ? +q.get('speed') : 1, paused: q.get('paused') === '1', low: q.get('quality') === 'low' };
}
function link(change = {}) {
  const v = { ...view, ...change }, q = new URLSearchParams();
  q.set(v.kind, v.item.id); if (v.size !== 'desktop') q.set('size', v.size);
  const group = v.kind === 'situation' && v.item.variants ? VARIANTS[v.item.variants] : null; if (group && v.variant && group.options.includes(v.variant) && v.variant !== group.options[0]) q.set('variant', v.variant.id);
  if (v.touch !== (v.size !== 'desktop')) q.set('touch', v.touch ? '1' : '0'); if (v.pad) q.set('pad', '1'); if (v.speed !== 1) q.set('speed', v.speed); if (v.paused) q.set('paused', '1'); if (v.low) q.set('quality', 'low');
  return '#' + q.toString();
}
let view = readLink();

// --- the game in its frame ---
let frame = null, run = 0, live = null; // live: { b, H, i, acc, tune } once the item is up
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
function fit() {
  const s = SIZES[view.size], box = $('stage').getBoundingClientRect(), k = Math.min(1, (box.width - 28) / s.w, (box.height - 28) / s.h);
  const d = $('device'); d.style.width = s.w * k + 'px'; d.style.height = s.h * k + 'px'; d.dataset.size = view.size;
  if (frame) { frame.style.width = s.w + 'px'; frame.style.height = s.h + 'px'; frame.style.transform = `scale(${k})`; }
  $('sizeNote').textContent = `${s.w} × ${s.h}${k < 0.995 ? `, shown at ${Math.round(k * 100)}%` : ''}`;
}
window.addEventListener('resize', fit);

const say = (text, bad) => { $('status').textContent = text; $('status').classList.toggle('bad', !!bad); };

async function show() {
  const my = ++run; live = null; view = readLink(); draw(); say('Opening…'); window.__sandbox.ready = false; window.__sandbox.error = null;
  try {
    const b = await loadGame(view.touch); if (my !== run) return;
    const w = frame.contentWindow, doc = w.document;
    w.addEventListener('error', e => { window.__sandbox.error = String(e.message); say('The game reported an error: ' + e.message, true); });
    const style = doc.createElement('style'); style.textContent = 'html.sandbox-outside body > :not(#c) { visibility: hidden !important; } html.sandbox-staged #lockhint { display: none !important; }'; doc.head.appendChild(style);
    if (view.low) { b.GFX.auto = false; b.QUALITY[0].scale = 0.3; b.applyQuality(0, 'sandbox'); }
    if (view.pad) pretendPad(w, true);
    const gotTouch = doc.body.classList.contains('touch'); $('touchNote').hidden = gotTouch === view.touch;
    // the game's own tuning, the one copy the game in the frame reads: an option of an open decision is set there and nowhere else
    let tune = null; if (view.variant) { tune = (await new w.Function("return import('/src/sim/constants.js')")()).TUNE; if (my !== run) return; view.variant.set(tune); }
    if (view.kind === 'situation') {
      const sc = view.item, H = makeHelper(b);
      b.startBattle(sc.mode, { side: 0 }); b.skipIntro(); b.setManual(true);
      while (b.world.tick < sc.tick) b.step(1);
      doc.documentElement.classList.add('sandbox-staged'); doc.documentElement.classList.toggle('sandbox-outside', !sc.fp);
      if (sc.init) sc.init(b, H);
      live = { b, H, i: 0, acc: 0, end: Math.round((sc.seconds + 1.5) * 30), tune }; advance(1);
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
    window.__sandbox.ready = true; tell();
  } catch (e) { if (my !== run || e.message === 'replaced') return; window.__sandbox.error = String(e.message || e); say('Could not open this: ' + (e.message || e), true); console.error(e); }
}

// one thirtieth of a second of a situation: the staged commands and the camera, then two ticks of the real rules
function advance(n) {
  if (!live || !live.H) return; const { b, H } = live, sc = view.item;
  for (let k = 0; k < n && live.i < live.end; k++) { sc.frame(b, H, live.i, live.i / 30); b.step(2); live.i++; }
}
function tell() {
  if (!live) return; let t = '';
  if (live.H) { const r = view.item.tell(live.b, live.H); t = r.text + (live.i >= live.end ? '  ·  The moment is over: press Restart to see it again.' : ''); window.__sandbox.told = r; }
  else t = 'This is the game itself: click in it and use it as a player would.';
  say(t);
}
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; requestAnimationFrame(loop);
  if (!live) return;
  if (live.H) { if (!view.paused) { live.acc += dt * 30 * view.speed; const n = Math.min(4, Math.floor(live.acc)); if (n) { live.acc -= n; advance(n); tell(); } } }
  else if (live.battle && !view.paused && view.speed !== 1 && live.b.state.mode === 'play') { live.acc += dt * 60 * view.speed; const n = Math.min(8, Math.floor(live.acc)); if (n) { live.acc -= n; live.b.step(n); } }
}
requestAnimationFrame(loop);

// --- the page around it ---
function draw() {
  const row = (kind, it) => `<a class="item${view.kind === kind && view.item === it ? ' on' : ''}" href="${link({ kind, item: it, variant: null, paused: false })}"><b>${it.title}</b><span>${kind === 'situation' ? it.watch : it.note}</span></a>`;
  $('situations').innerHTML = SITUATIONS.map(s => row('situation', s)).join('');
  $('screens').innerHTML = SCREENS.map(s => row('screen', s)).join('') + MISSING.map(m => `<div class="item off"><b>${m.title}</b><span>Not here yet. ${m.why}</span></div>`).join('');
  $('what').textContent = view.item.title; $('watch').textContent = view.kind === 'situation' ? view.item.watch : view.item.note;
  $('sizes').innerHTML = Object.entries(SIZES).map(([k, s]) => `<a class="btn${view.size === k ? ' on' : ''}" href="${link({ size: k, touch: k !== 'desktop' })}">${s.label}</a>`).join('');
  $('touch').className = 'btn' + (view.touch ? ' on' : ''); $('touch').href = link({ touch: !view.touch }); $('touch').textContent = view.touch ? 'Touch: on' : 'Touch: off';
  $('pad').className = 'btn' + (view.pad ? ' on' : ''); $('pad').href = link({ pad: !view.pad }); $('pad').textContent = view.pad ? 'Game pad hints: on' : 'Game pad hints: off';
  $('pause').textContent = view.paused ? 'Play' : 'Pause'; $('pause').href = link({ paused: !view.paused }); $('pause').className = 'btn' + (view.paused ? ' on' : '');
  $('speeds').innerHTML = SPEEDS.map(s => `<a class="btn${view.speed === s ? ' on' : ''}" href="${link({ speed: s })}">${s === 1 ? 'Full speed' : s === 0.5 ? 'Half' : s === 0.25 ? 'Quarter' : 'Tenth'}</a>`).join('');
  const g = view.group; $('variants').hidden = !g;
  if (g) { $('variantTitle').textContent = `Open decision (issue #${g.issue}): ${g.title}`; $('variantOptions').innerHTML = g.options.map(o => `<a class="btn${view.variant === o ? ' on' : ''}" href="${link({ variant: o })}">${o.label}</a>`).join(''); $('variantNote').textContent = view.variant.note; }
  $('link').value = location.origin + location.pathname + link(); document.title = `${view.item.title} · Battle Room sandbox`;
  const on = document.querySelector('.item.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
}
// what must reload the game, and what only changes how it is shown or how fast it runs
const heavy = v => [v.kind, v.item.id, v.variant && v.variant.id, v.touch, v.pad, v.low].join('|');
window.addEventListener('hashchange', () => {
  const was = view, now = readLink();
  if (heavy(was) !== heavy(now)) return show();
  view = now; draw(); fit();
  if (live && !live.H && live.battle) live.b.setManual(view.paused || view.speed !== 1);
});
$('restart').addEventListener('click', () => show());
$('step').addEventListener('click', () => { if (!view.paused) location.hash = link({ paused: true }); if (!live) return; if (live.H) { advance(1); tell(); } else if (live.battle) { live.b.setManual(true); live.b.step(2); } });
$('copy').addEventListener('click', async () => { $('link').select(); try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = 'Copied'; } catch { document.execCommand && document.execCommand('copy'); $('copy').textContent = 'Copied'; } setTimeout(() => { $('copy').textContent = 'Copy link'; }, 1500); });

// for tools/sandbox-check.cjs and for an agent at the console: what is up, and a way to run a situation forward without waiting
window.__sandbox = { ready: false, error: null, told: null, SITUATIONS, SCREENS, VARIANTS, get view() { return view; }, get game() { return game(); }, get live() { return live; },
  advance(n) { advance(n); tell(); return window.__sandbox.told; }, shows() { return live && !live.H ? !!view.item.shows(live.b, live.u) : null; }, link };
show();
