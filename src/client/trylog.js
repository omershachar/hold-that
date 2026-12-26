// The test room's black box, with no page in it, so node --test runs it: every frame of the last minute and what it was spent on, the commands your seat was given,
// and the short report made of both. The page is tryroom.js; the reports are read with node tools/try.mjs report.
import { emptyCommand, sanitizeCommand } from '../sim/index.js';

/* ---- the frames ---- */
// the parts of a frame, in the order the game's loop does them (main.js frame): the rules' ticks, the suits posed, the HUD and the camera, the effects, the picture handed to the graphics chip
export const PARTS = ['rules', 'suits', 'hud', 'effects', 'draw'];
export const KEEP = 3600; // frames kept: a minute at 60 a second
// begin(gap) opens a frame: gap is the ms since the last one began. mark(part) ends a part; end() closes it. gpu(ms) is the graphics chip's own time for a frame a few back, where the browser tells it
export function makeFrameLog(now = () => performance.now()) {
  const list = []; let f = null, at = 0, t0 = 0; const gpus = [];
  return {
    list, gpus,
    begin(gap) { const n = now(); if (f && list.length) list[list.length - 1].gap = gap; t0 = at = n; f = { gap: 0, js: 0, ticks: 0 }; for (const p of PARTS) f[p] = 0; },
    tick() { if (f) f.ticks++; },
    mark(part) { if (!f) return; const n = now(); f[part] += n - at; at = n; },
    // counts: false for a frame that is no play (a menu, a pause, the question open): those are easy to draw and would flatter the report
    end(counts = true) { if (!f) return; if (!counts) { f = null; return; } f.js = now() - t0; list.push(f); if (list.length > KEEP) list.shift(); },
    gpu(ms) { gpus.push(ms); if (gpus.length > 600) gpus.shift(); },
    clear() { list.length = 0; gpus.length = 0; f = null; },
  };
}
const pick = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))] : 0, r1 = v => Math.round(v * 10) / 10;
const sorted = a => a.slice().sort((x, y) => x - y);
// why a frame was late: the biggest part of the game's own script when the script filled most of it, else what is outside the script
export function causeOf(f, gpu = 0) {
  if (f.js >= f.gap * 0.6) return PARTS.reduce((a, p) => f[p] > f[a] ? p : a, PARTS[0]);
  return gpu > f.gap * 0.6 ? 'graphics chip' : 'outside the game (graphics chip or browser)';
}
// the frames as numbers. hz: the display's rate, so a frame is slow when it took half as long again as it should. A gap over a second is a tab left or a battle built, not a frame
export function frameReport(list, gpus = [], hz = 60) {
  const l = list.filter(f => f.gap > 0 && f.gap < 1000); if (l.length < 10) return null;
  const gaps = sorted(l.map(f => f.gap)), sum = gaps.reduce((a, b) => a + b, 0), want = 1000 / Math.min(60, hz || 60), g = sorted(gpus), gpu = g.length ? pick(g, 0.5) : 0, late = l.filter(f => f.gap > want * 1.5), why = {};
  for (const f of late) { const c = causeOf(f, gpu); why[c] = (why[c] || 0) + 1; }
  return { seconds: r1(sum / 1000), fps: r1(1000 * l.length / sum), ms: { median: r1(pick(gaps, 0.5)), p95: r1(pick(gaps, 0.95)), worst: r1(gaps[gaps.length - 1]) }, late: r1(100 * late.length / l.length), why,
    script: { median: r1(pick(sorted(l.map(f => f.js)), 0.5)), p95: r1(pick(sorted(l.map(f => f.js)), 0.95)) }, parts: Object.fromEntries(PARTS.map(p => [p, r1(l.reduce((n, f) => n + f[p], 0) / l.length)])), ticks: r1(l.reduce((n, f) => n + f.ticks, 0) / l.length),
    gpu: g.length ? { median: r1(gpu), p95: r1(pick(g, 0.95)) } : null };
}
// a browser drawing without the graphics chip: no setting of the game makes that smooth
export const softwareDrawn = name => /swiftshader|llvmpipe|softpipe|basic render|software/i.test(String(name || ''));
// the game's speed in one plain line, for the person playing
export function sayFrames(r, gpuName) {
  if (softwareDrawn(gpuName)) return 'This browser draws without your graphics chip. Turn on hardware acceleration in its settings: everything will be slow until then.';
  if (!r) return 'Play a few seconds first.'; return `${Math.round(r.fps)} frames a second. ${r.late < 2 ? 'Smooth.' : `${Math.round(r.late)} in 100 frames came late.`}`;
}

/* ---- the verdict, in words ---- */
// what the line over the fight says once a verdict was sent
export const savedLine = (verdict, ok) => `${verdict === 'good' ? 'Good' : 'Bad'}, ${ok ? 'saved.' : 'not saved. The test room did not answer.'}`;
// the keys on the screen, [key, what it does]
export const keyLine = k => [[k.good, 'good'], [k.bad, 'bad'], [k.remote, 'other places']];
// the other moments as the watch offers them: from the one after `at` round to the one before it, the one an agent asks for first
export function placesFrom(all, at = null, asked = null) { const i = all.indexOf(at), l = i < 0 ? all.slice() : [...all.slice(i + 1), ...all.slice(0, i)]; return asked && l.includes(asked) ? [asked, ...l.filter(c => c !== asked)] : l; }

/* ---- the start ---- */
// a moment waits for the player's first press unless he is in play already. locked: the page holds the pointer. going: the moment before this one was being played.
// free: he plays with no pointer to take (a phone, a pad, a browser that refused the mouse)
export const startsAtOnce = ({ locked = false, going = false, free = false } = {}) => locked || (going && free);

/* ---- the commands: with the scene they are the whole battle ---- */
const same = (a, b) => Object.is(a, b) || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => same(a[k], b[k])));
const BLANK = emptyCommand();
// a command without the fields that are an empty one's own, when the rules' sanitizer makes the same of it again, else whole
function lean(cmd) { const c = {}; for (const k of Object.keys(cmd)) if (!same(cmd[k], BLANK[k])) c[k] = cmd[k]; return same(sanitizeCommand(c), cmd) ? c : { ...cmd }; }
// rec: { log, hashes }. held: the command the seat still held when the last tick had applied it: one no different is not kept, because a replay holds a command until the next
export const makeRec = () => ({ log: [], hashes: [] });
// (a scene's own ops ride on the command of their tick, and are the scene's: kept here as well they would be done twice)
export function logCommand(rec, t, p, cmd, held = null, asked = null) { if (cmd.sbx || asked) cmd = { ...cmd, sbx: asked }; if (held && !asked && same(held, cmd)) return false; rec.log.push({ t, p, c: lean(cmd) }); return true; }
export const HASH_EVERY = 300; // ticks: often enough to say where a replay left, seldom enough to cost nothing
export function logHash(rec, w, hash) { if (w.tick % HASH_EVERY === 0) rec.hashes.push([w.tick, hash(w)]); }
// a scene recording as src/sim/scenes.js replays it
export function recording(scene, rec, w, hash) {
  const hashes = rec.hashes.slice(); if (!hashes.length || hashes[hashes.length - 1][0] !== w.tick) hashes.push([w.tick, hash(w)]);
  return { kind: 'hold-that-scene', v: 2, scene: null, world: scene, seed: w.seed, log: rec.log.slice(), ticks: w.tick, hashes };
}
