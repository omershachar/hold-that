// The sandbox page: the real game in a frame, driven from outside through its debug hook (window.__battleroom), so any
// screen or staged moment can be opened by a link. Nothing here is part of the game: it is served by the dev server
// only (mise run sandbox) and never built into dist/.
import { SITUATIONS, VARIANTS, STYLE_PICK, makeHelper } from './situations.js';
import { SCREENS, MISSING } from './screens.js';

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
  const item = sit || scr || SITUATIONS[0], kind = scr && !sit ? 'screen' : 'situation', group = kind === 'situation' && item.variants ? VARIANTS[item.variants] : null;
  const pick = p => p.options.includes(q.get(p.key)) ? q.get(p.key) : p.open;
  return { kind, item, size, group, style: pick(STYLE_PICK.you), bot: pick(STYLE_PICK.bot), level: ['0', '2'].includes(q.get('level')) ? +q.get('level') : STYLE_PICK.level.open, variant: group ? (group.options.find(o => o.id === q.get('variant')) || first(group)) : null,
    touch: q.has('touch') ? q.get('touch') === '1' : size !== 'desktop', pad: q.get('pad') === '1', speed: SPEEDS.includes(+q.get('speed')) ? +q.get('speed') : 1, paused: q.get('paused') === '1', low: q.get('quality') === 'low' };
}
function link(change = {}) {
  const v = { ...view, ...change }, q = new URLSearchParams();
  q.set(v.kind, v.item.id); if (v.size !== 'desktop') q.set('size', v.size);
  const group = v.kind === 'situation' && v.item.variants ? VARIANTS[v.item.variants] : null; if (group && v.variant && group.options.includes(v.variant) && v.variant !== first(group)) q.set('variant', v.variant.id);
  if (v.kind === 'situation' && v.item.styles) for (const k of ['you', 'bot']) { const p = STYLE_PICK[k], val = v[p.key]; if (val !== p.open) q.set(p.key, val); }
  if (v.kind === 'situation' && v.item.styles && v.level !== STYLE_PICK.level.open) q.set('level', v.level);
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
// Full screen: the stage alone fills the monitor. A desktop game is then drawn at the monitor's own size, not stretched from 1280 x 720; a phone keeps its shape and is scaled up to fit
const full = () => document.fullscreenElement === $('stage');
function fit() {
  const f = full(), box = $('stage').getBoundingClientRect(), pad = f ? 0 : 28, s = f && view.size === 'desktop' ? { w: Math.round(box.width), h: Math.round(box.height) } : SIZES[view.size], k = Math.min(f ? Infinity : 1, (box.width - pad) / s.w, (box.height - pad) / s.h);
  const d = $('device'); d.style.width = s.w * k + 'px'; d.style.height = s.h * k + 'px'; d.dataset.size = view.size;
  if (frame) { frame.style.width = s.w + 'px'; frame.style.height = s.h + 'px'; frame.style.transform = `scale(${k})`; }
  $('sizeNote').textContent = `${s.w} × ${s.h}${Math.abs(k - 1) > 0.005 ? `, shown at ${Math.round(k * 100)}%` : ''}`;
}
document.addEventListener('fullscreenchange', fit);
$('full').addEventListener('click', () => { const st = $('stage'); if (!st.requestFullscreen) { $('full').textContent = 'No full screen in this browser'; return; } st.requestFullscreen().catch(() => { }); });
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
    let tune = null; if (view.variant) { const C = await new w.Function("return import('/src/sim/constants.js')")(); tune = C.TUNE; if (my !== run) return; view.variant.set(tune, C); }
    if (view.kind === 'situation') {
      const sc = view.item, H = makeHelper(b);
      b.startBattle(sc.mode, { side: 0, map: sc.map }); b.skipIntro(); b.setManual(true);
      while (b.world.tick < sc.tick) b.step(1);
      doc.documentElement.classList.toggle('sandbox-staged', !sc.play); doc.documentElement.classList.toggle('sandbox-outside', !sc.fp);
      if (sc.styles && !(view.variant && view.variant.id === 'today')) H.styles = { you: view.style, bot: view.bot, level: view.level };
      if (sc.init) sc.init(b, H);
      // a situation you play runs on the game's own clock, like a screen; a staged one is stepped from here, frame by frame
      // and it waits for you: the clock is held until you have taken the controls, or the bot would be on you first
      if (sc.play) { live = { b, H, i: 0, acc: 0, tune, battle: true, wait: !view.touch }; if (!live.wait) b.setManual(view.paused || view.speed !== 1); }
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
    window.__sandbox.ready = true; tell();
  } catch (e) { if (my !== run || e.message === 'replaced') return; window.__sandbox.error = String(e.message || e); say('Could not open this: ' + (e.message || e), true); console.error(e); }
}

// one thirtieth of a second of a situation: the staged commands and the camera, then two ticks of the real rules
function advance(n) {
  if (!live || !live.H) return; const { b, H } = live, sc = view.item;
  if (!live.staged) { b.setManual(true); b.step(2 * n); return; }
  for (let k = 0; k < n && live.i < live.end; k++) { sc.frame(b, H, live.i, live.i / 30); b.step(2); live.i++; }
}
function tell() {
  if (!live) return; let t = '';
  if (live.H) { const r = view.item.tell(live.b, live.H); t = (live.wait ? 'The fight is waiting for you: click the room to take the controls.  ·  ' : '') + r.text + (live.staged && live.i >= live.end ? '  ·  The moment is over: press Restart to see it again.' : ''); window.__sandbox.told = r; }
  else t = 'This is the game itself: click in it and use it as a player would.';
  say(t);
}
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now; requestAnimationFrame(loop);
  if (!live) return;
  if (live.staged) { if (!view.paused) { live.acc += dt * 30 * view.speed; const n = Math.min(4, Math.floor(live.acc)); if (n) { live.acc -= n; advance(n); tell(); } } }
  else { if (live.wait && frame.contentDocument.pointerLockElement) { live.wait = false; live.b.setManual(view.paused || view.speed !== 1); }
    if (live.battle && !live.wait && !view.paused && view.speed !== 1 && live.b.state.mode === 'play') { live.acc += dt * 60 * view.speed; const n = Math.min(8, Math.floor(live.acc)); if (n) { live.acc -= n; live.b.step(n); } } if (live.H) tell(); }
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
  if (g) { $('variantTitle').textContent = `${g.head || `Open decision (issue #${g.issue})`}: ${g.title}`; $('variantOptions').innerHTML = g.options.map(o => `<a class="btn${view.variant === o ? ' on' : ''}" href="${link({ variant: o })}">${o.label}</a>`).join(''); $('variantNote').textContent = view.variant.note; }
  // the fighting styles and the bot's level: three rows, shown with the real swing only (today's cut has no style)
  const st = view.kind === 'situation' && view.item.styles && !(view.variant && view.variant.id === 'today'); $('styles').hidden = !st;
  if (st) { for (const k of ['you', 'bot']) { const p = STYLE_PICK[k]; $(k === 'you' ? 'styleYou' : 'styleBot').innerHTML = p.options.map(o => `<a class="btn${view[p.key] === o ? ' on' : ''}" href="${link({ [p.key]: o })}">${o[0].toUpperCase() + o.slice(1)}</a>`).join(''); }
    $('styleNote').textContent = `You: ${STYLE_PICK.note[view.style]} The bot: ${STYLE_PICK.note[view.bot]} A change takes hold at the next swing; nothing restarts.`;
    const lv = STYLE_PICK.level; $('styleLevel').innerHTML = lv.options.map(o => `<a class="btn${view.level === o.id ? ' on' : ''}" href="${link({ level: o.id })}">${o.label}</a>`).join('');
    $('levelNote').textContent = `The bot's level: ${lv.options.find(o => o.id === view.level).note} A change takes hold at once; nothing restarts.`; }
  $('link').value = location.origin + location.pathname + link(); document.title = `${view.item.title} · Battle Room sandbox`;
  const on = document.querySelector('.item.on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
}
// what must reload the game, and what only changes how it is shown or how fast it runs
const heavy = v => [v.kind, v.item.id, v.variant && v.variant.id, v.touch, v.pad, v.low].join('|');
window.addEventListener('hashchange', () => {
  const was = view, now = readLink();
  if (heavy(was) !== heavy(now)) return show();
  view = now; draw(); fit();
  if (live && live.H && live.H.styles) { live.H.styles.you = view.style; live.H.styles.bot = view.bot; live.H.styles.level = view.level; tell(); } // a style or the bot's level changes on the duel that is running (tell puts it on the suits)
  if (live && !live.staged && live.battle && !live.wait) live.b.setManual(view.paused || view.speed !== 1);
});
$('restart').addEventListener('click', () => show());
$('step').addEventListener('click', () => { if (!view.paused) location.hash = link({ paused: true }); if (!live) return; if (live.staged) { advance(1); tell(); } else if (live.battle) { live.b.setManual(true); live.b.step(2); } });
$('copy').addEventListener('click', async () => { $('link').select(); try { await navigator.clipboard.writeText($('link').value); $('copy').textContent = 'Copied'; } catch { document.execCommand && document.execCommand('copy'); $('copy').textContent = 'Copied'; } setTimeout(() => { $('copy').textContent = 'Copy link'; }, 1500); });

// for tools/sandbox-check.cjs and for an agent at the console: what is up, and a way to run a situation forward without waiting
window.__sandbox = { ready: false, error: null, told: null, SITUATIONS, SCREENS, VARIANTS, get view() { return view; }, get game() { return game(); }, get live() { return live; },
  advance(n) { advance(n); tell(); return window.__sandbox.told; }, shows() { return live && !live.H ? !!view.item.shows(live.b, live.u) : null; }, link };
show();
