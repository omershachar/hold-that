#!/usr/bin/env node
// Replays a recorded run and lists every tick in which the physics did something to the body that its own speed does not explain, with the function that did it.
//   node tools/run-report.mjs clips/try/1.json [--json] [--over 4] [--from s] [--to s]
// Four faults: a tick that loses more than --over m/s (loss), one that turns or changes the velocity by more than that without a loss (turn), one that moves him more than JUMP metres past what his speed
// before or after it explains (moved), and a state between ground, air and wall that flips more than FLIPS times in half a second (shake).
// A loss with more than 70 percent of the speed going into a surface he touched is a real hit: head-on, counted apart. A turn or a gain his own legs made (push, jump, kick) is counted apart too, and so is a landing that only stopped his fall and left him all he had along the ground.
// The cause is not guessed: measure() watches every write to the soldier's vel, pos and state and keeps the line of src/sim that made it. "unsure": no one line did half of it.
// It exits 1 on a recording that does not replay to its hashes. measure(w, soldier) works on any world: call its tick() after each step (test/runreport.test.mjs).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createWorld, step, drainEvents, stateHash, TUNE, STEP, LINE, GRAV, TRIM, R } from '../src/sim/index.js';
import { startReplay } from '../src/sandbox/replay.js';

export const OVER = 4, JUMP = 0.25, FLIPS = 4, HEAD_ON = 0.7, WINDOW = 30;
const SEEN = 0.05; // a write smaller than this (m/s, or m) is not traced: gravity and the keys make hundreds a second
const HELPERS = new Set(['tether', 'applyImpulse', 'toward']), LEGS = new Set(['push', 'jumpUp', 'kickThrough', 'pushOffBody', 'kickOff', 'letGo']), STAGED = new Set(['applySandbox', 'editWorld', 'landEdits', 'sandboxStep']);
const TOUCHES = new Set(['bounce', 'landing', 'hitStarSurface']); // the functions that run only where he really meets a surface: hands that close on one from a reach away are not a hit
const FLAGS = ['grab', 'crawl', 'absorb', 'run', 'swing', 'roll', 'line', 'contact'];
const len = v => Math.hypot(v[0], v[1], v[2]), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], arr = v => [v.x, v.y, v.z], r2 = x => Math.round(x * 100) / 100;

// the lines of src/sim on the stack, the nearest first: [{ name, at }]
function whoWrote() {
  const was = Error.prepareStackTrace, most = Error.stackTraceLimit; Error.stackTraceLimit = 16; Error.prepareStackTrace = (e, sites) => sites; const o = {}; Error.captureStackTrace(o, whoWrote); const sites = o.stack; Error.prepareStackTrace = was; Error.stackTraceLimit = most;
  const out = []; for (const c of sites) { const f = c.getFileName() || '', i = f.indexOf('/src/sim/'); if (i >= 0) out.push({ name: c.getFunctionName() || 'top', at: f.slice(i + 1) + ':' + c.getLineNumber() }); }
  return out;
}
// every write to a vector, as [{ who, from, to }], one entry for the writes one line made in a row
function watchVector(v) {
  const now = { x: v.x, y: v.y, z: v.z }, log = []; let cur = null; const read = () => [now.x, now.y, now.z];
  for (const k of ['x', 'y', 'z']) Object.defineProperty(v, k, { configurable: true, enumerable: true, get: () => now[k], set(n) {
    if (Math.abs(n - now[k]) > SEEN) { const who = whoWrote(), at = who[0] ? who[0].at : '?'; if (!cur || cur.at !== at) { cur = { at, who, from: read(), to: null }; log.push(cur); } }
    now[k] = n; if (cur) cur.to = read(); } });
  return { log, clear() { log.length = 0; cur = null; }, off() { for (const k of ['x', 'y', 'z']) Object.defineProperty(v, k, { configurable: true, enumerable: true, writable: true, value: now[k] }); } };
}
function watchFlags(s, tick) {
  const now = {}, last = {}, log = [];
  for (const k of FLAGS) { now[k] = s[k]; Object.defineProperty(s, k, { configurable: true, enumerable: true, get: () => now[k], set(n) { if (!!n !== !!now[k]) { const w = { flag: k, on: !!n, who: whoWrote(), tick: tick() }; log.push(w); if (n) last[k] = w; } now[k] = n; } }); }
  return { last, log, off() { for (const k of FLAGS) Object.defineProperty(s, k, { configurable: true, enumerable: true, writable: true, value: now[k] }); } };
}

// what he is doing, by the world after a tick: the surface decides between ground and wall, never the word contact
const footing = (w, s) => !!s.contact && w.gravity > 0 && s.contact.n.y >= GRAV.footing;
export function stateOf(w, s) {
  if (s.roll) return 'roll'; if (s.run) return 'wall run'; if (s.absorb) return 'fold'; if (s.swing) return 'pivot';
  if (s.contact && (s.grab || s.crawl)) return !footing(w, s) ? 'hold' : s.crawl ? 'run on ground' : 'stand';
  if (footing(w, s) && !s.line && Math.abs(s.vel.dot(s.contact.n)) < 0.5) return s.vel.length() < 0.5 ? 'stand' : 'run on ground';
  return s.line ? 'rope' : 'air';
}
const placeOf = (w, s, st) => st === 'air' || st === 'rope' ? 'air' : st === 'stand' || st === 'run on ground' || footing(w, s) || s.absorb && w.gravity > 0 && s.absorb.n.y >= GRAV.footing ? 'ground' : 'wall';
const normalOf = s => { const n = s.absorb ? s.absorb.n : s.run ? s.run.n : s.contact ? s.contact.n : null; return n ? arr(n) : null; };
const split = (v, n) => { if (!n) return { speed: r2(len(v)), along: r2(len(v)), into: null }; const into = -dot(v, n); return { speed: r2(len(v)), along: r2(Math.sqrt(Math.max(0, dot(v, v) - into * into))), into: r2(into) }; };
export const keysOf = (c, pushed) => { const k = []; if (c) { const [x, y] = c.move || [0, 0]; if (y > 0.05) k.push('W'); if (y < -0.05) k.push('S'); if (x < -0.05) k.push('A'); if (x > 0.05) k.push('D'); if (c.grab) k.push('Grab'); if (c.tuck) k.push('Tuck'); if (c.line) k.push(c.line === 2 ? 'both ropes' : c.line < 0 ? 'left rope' : 'right rope'); if (c.charge > 0 && !pushed) k.push('Space held'); } if (pushed) k.push('Space'); return k.join('+') || 'none'; };

// The measure. tick() once after each step; off() gives the soldier back as he was; summary() what it all came to
export function measure(w, s, { over = OVER, keys = () => (s.pilot != null && w.pilots[s.pilot] ? w.pilots[s.pilot].cmd : null) } = {}) {
  const V = watchVector(s.vel), P = watchVector(s.pos), F = watchFlags(s, () => w.tick), faults = [], apart = [], seconds = {}, places = [], jumps = [], starts = [];
  let v0 = arr(s.vel), p0 = arr(s.pos), st0 = stateOf(w, s), n0 = normalOf(s), pushes = s.pushes, shakeEnd = -1, jump = null, stood = null, fastest = 0, atTerminal = 0, ticks = 0;
  // one line of the sim, as the report names it. A helper has its caller's name, and a hold or a crawl that physicsStep carries out has the name of whoever began it
  const label = who => { if (!who || !who.length) return { cause: 'unsure', at: '', chain: [] }; let i = 0; while (HELPERS.has(who[i].name) && who[i + 1]) i++; return { cause: who[i].name, at: who[0].at, chain: who.map(x => x.name) }; };
  const blame = (log, worth, whole, speed = true) => { let best = null, most = 0; for (const g of log) { const x = worth(g); if (x > most) { most = x; best = g; } } if (!best || most < whole / 2) return label(null);
    const l = label(best.who); l.write = best; if (l.cause !== 'physicsStep' || !speed) return l;
    const by = s.grab && len(best.to) < 1e-9 ? F.last.grab : s.crawl && F.last.crawl && w.tick - F.last.crawl.tick <= 1 ? F.last.crawl : null; return by ? { ...label(by.who), chain: [...by.who.map(x => x.name), 'physicsStep'], write: best } : l; };
  // the surface that took it. Near a corner the nearest one after the tick is another than the one he met, so the write itself says: what went is along the normal where nothing but that went
  const met = (c, n) => { const g = c.write; if (!g || !c.chain.some(x => TOUCHES.has(x))) return n; const d = sub(g.to, g.from), l = len(d); return l > 1e-6 && Math.abs(dot(g.to, d)) < 1e-6 * l * (1 + len(g.to)) ? d.map(x => x / l) : n; };
  const add = (kind, more) => { const f = { t: r2(w.tick * STEP), tick: w.tick, kind, ...more }; (f.apart ? apart : faults).push(f); return f; };
  function tick() {
    ticks++; const v = arr(s.vel), p = arr(s.pos), st = stateOf(w, s), n = normalOf(s) || n0, a = len(v0), b = len(v), dv = len(sub(v, v0)), pushed = s.pushes !== pushes, held = keysOf(keys(), pushed), told = c => ({ cause: c.cause, at: c.at, chain: c.chain });
    seconds[st] = (seconds[st] || 0) + STEP; const both = m => ({ from: st0, to: st, before: split(v0, m), after: split(v, m), keys: held });
    if (a - b > over || dv > over) {
      const loss = a - b > over, c = blame(V.log, loss ? g => len(g.from) - len(g.to) : g => len(sub(g.to, g.from)), loss ? a - b : dv), m = met(c, n), kept = c.chain.includes('weigh') && m && Math.abs(split(v0, m).along - split(v, m).along) < 0.2, hit = loss && m && -dot(v0, m) > HEAD_ON * a && c.chain.some(x => TOUCHES.has(x));
      if (!STAGED.has(c.cause)) add(loss ? 'loss' : 'turn', { size: r2(loss ? a - b : dv), ...told(c), ...both(m), apart: hit ? 'head-on' : kept ? 'landing' : !loss && LEGS.has(c.cause) ? 'own push' : null });
    }
    const d = sub(p, p0), past = Math.min(...[v0, v].map(u => len([d[0] - u[0] * STEP, d[1] - u[1] * STEP, d[2] - u[2] * STEP])));
    if (past > JUMP) { const own = g => { const m = sub(g.to, g.from); return g.who[0] && g.who[0].name === 'physicsStep' && Math.min(len(m) / (Math.max(a, b, 0.01) * STEP), 2) <= 1.05 ? 0 : len(m); }, c = blame(P.log, own, past, false); if (!STAGED.has(c.cause)) add('moved', { size: r2(past), ...told(c), ...both(n), apart: null }); }
    // the last half second of places: more than FLIPS changes is a shake, told once until it has been still for half a second
    places.push(placeOf(w, s, st)); if (places.length > WINDOW + 1) places.shift(); let flips = 0; for (let i = 1; i < places.length; i++) if (places[i] !== places[i - 1]) flips++;
    if (flips > FLIPS) { if (w.tick > shakeEnd) { const count = {}; let top = null; for (const x of F.log) if (w.tick - x.tick <= WINDOW && x.flag !== 'contact') { const l = label(x.who), k = l.cause + l.at; (count[k] = count[k] || { n: 0, l }).n++; if (!top || count[k].n > top.n) top = count[k]; }
      add('shake', { size: flips, ...(top && top.n * 2 >= flips ? top.l : label(null)), ...both(n), places: places.filter((x, i) => i && x !== places[i - 1]).join(' '), apart: null }); } shakeEnd = w.tick + WINDOW; }
    while (F.log.length && w.tick - F.log[0].tick > WINDOW) F.log.shift();
    // a jump: his legs' push off the ground, up to where he stops rising, with no rope and no wall on the way
    if (pushed && (st0 === 'stand' || st0 === 'run on ground') && w.gravity > 0 && s.vel.y > 1) jump = { t: r2(w.tick * STEP), y: p0[1], leaves: r2(s.vel.y), speed: r2(b) };
    else if (jump) { if (st !== 'air') jump = null; else if (s.vel.y <= 0) { jumps.push({ t: jump.t, height: r2(p[1] - jump.y), leaves: jump.leaves, speed: jump.speed }); jump = null; } }
    // from standing to 90 percent of the walk's own speed, W and nothing in between
    if (st === 'stand' && b < 0.5) stood = w.tick; else if (st !== 'run on ground') stood = null; else if (stood !== null && b >= 0.9 * w.mv.walk) { starts.push(r2((w.tick - stood) * STEP)); stood = null; }
    const down = -s.vel.y; if (w.gravity > 0) { fastest = Math.max(fastest, down); if (down >= GRAV.terminal * 0.98) atTerminal += STEP; }
    v0 = v; p0 = p; st0 = st; n0 = normalOf(s); pushes = s.pushes; V.clear(); P.clear();
  }
  const by = list => { const m = {}; for (const f of list) (m[f.kind + ' ' + f.cause] = m[f.kind + ' ' + f.cause] || []).push(f); return Object.values(m).sort((x, y) => y.length - x.length).map(l => ({ kind: l[0].kind, cause: l[0].cause, count: l.length, at: [...new Set(l.map(f => f.at).filter(Boolean))], worst: l.sort((x, y) => y.size - x.size).slice(0, 3) })); };
  const middle = l => l.length ? [...l].sort((x, y) => x - y)[l.length >> 1] : null;
  return { faults, apart, tick, off() { V.off(); P.off(); F.off(); },
    summary: () => ({ seconds: r2(ticks * STEP), causes: by([...faults]), headOn: by(apart.filter(f => f.apart === 'head-on')), ownPush: by(apart.filter(f => f.apart === 'own push')), states: Object.fromEntries(Object.entries(seconds).sort((x, y) => y[1] - x[1]).map(([k, x]) => [k, r2(x)])),
      toTopSpeed: { of: w.gravity > 0 ? w.mv.walk : null, times: starts, middle: middle(starts) }, jumps: { count: jumps.length, middle: middle(jumps.map(j => j.height)), most: jumps.length ? Math.max(...jumps.map(j => j.height)) : null, list: jumps }, fall: { terminal: GRAV.terminal, fastest: r2(fastest), atTerminal: r2(atTerminal) } }) };
}

// a recording (or a test room verdict with one in it), replayed to its end and no further. from, to: seconds; what is measured lies between them
export function runReport(rec, { over = OVER, from = 0, to = Infinity } = {}) {
  if (rec.verdict) rec = rec.rec; const rp = startReplay(rec, { createWorld, stateHash, TUNE, LINE, GRAV, TRIM }), w = rp.w, me = () => w.pilots[0] && w.pilots[0].soldier; let m = null, who = null;
  try {
    const parts = [];
    while (!rp.ended) {
      rp.feed(); const s = me(); if (s && s !== who && w.tick * STEP >= from) { if (m) m.off(); who = s; m = measure(w, s, { over }); parts.push(m); }
      step(w); drainEvents(w); if (m && w.tick * STEP <= to) m.tick(); else if (m) { m.off(); m = null; } rp.check();
    }
    if (m) m.off(); if (!parts.length) throw new Error('no pilot in this stretch of the recording');
    const last = parts[parts.length - 1];
    return { ok: rp.diverged === null, diverged: rp.diverged, hashes: rec.hashes.length, ticks: w.tick, gravity: w.gravity, bodies: parts.length, faults: parts.flatMap(x => x.faults), apart: parts.flatMap(x => x.apart), summary: last.summary() };
  } finally { rp.done(); }
}

const sp = x => x.into === null ? String(x.speed) : x.speed + ' (along ' + x.along + ', into ' + x.into + ')';
const line = f => String(f.t.toFixed(2)).padStart(7) + 's  ' + (f.apart || f.kind).padEnd(8) + ' ' + String(f.size).padStart(6) + '  ' + (f.from + ' > ' + f.to).padEnd(30) + ' ' + sp(f.before) + ' > ' + sp(f.after) + '  keys ' + f.keys + '  ' + f.chain.slice(0, 3).join(' < ') + (f.at ? ' ' + f.at : ' unsure') + (f.places ? '  [' + f.places + ']' : '');
export function reportText(r) {
  const S = r.summary, out = [...r.faults, ...r.apart].sort((a, b) => a.tick - b.tick).map(line), group = g => ['  ' + g.count + ' x ' + g.kind + ' ' + g.cause + '  ' + g.at.join(' '), ...g.worst.map(f => '      ' + line(f).trim())];
  out.push('', r.ok ? 'Replay: all ' + r.hashes + ' hashes equal, ' + r.ticks + ' ticks' : 'DIVERGED at tick ' + r.diverged + ': nothing after it is what was played', 'Faults: ' + r.faults.length, ...S.causes.flatMap(group), 'Head-on hits: ' + r.apart.filter(f => f.apart === 'head-on').length, ...S.headOn.flatMap(group), 'His own pushes: ' + r.apart.filter(f => f.apart === 'own push').length, 'Landings that only stopped the fall: ' + r.apart.filter(f => f.apart === 'landing').length,
    'Seconds in each state: ' + Object.entries(S.states).map(([k, v]) => k + ' ' + v).join(', '),
    'Standing to 90% of ' + S.toTopSpeed.of + ' m/s: ' + (S.toTopSpeed.middle === null ? 'never seen' : S.toTopSpeed.middle + ' s in the middle of ' + S.toTopSpeed.times.length), 'Jumps off the ground with no rope or wall: ' + S.jumps.count + (S.jumps.count ? ', middle ' + S.jumps.middle + ' m, most ' + S.jumps.most + ' m' : ''),
    'Fastest fall: ' + S.fall.fastest + ' m/s, ' + S.fall.atTerminal + ' s at terminal speed (' + S.fall.terminal + ')');
  return out.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2), opt = {}; let file = null, json = false, bad = false;
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '--json') json = true; else if (['--over', '--from', '--to'].includes(a)) { const n = Number(args[++i]); if (!Number.isFinite(n)) bad = true; opt[a.slice(2)] = n; } else if (a.startsWith('--') || file) bad = true; else file = a; }
  if (bad || !file) { console.error('usage: node tools/run-report.mjs <recording.json> [--json] [--over 4] [--from s] [--to s]'); process.exit(2); }
  let r; try { r = runReport(JSON.parse(fs.readFileSync(file, 'utf8')), opt); } catch (e) { console.error('run-report: ' + e.message); process.exit(2); }
  console.log(json ? JSON.stringify(r) : reportText(r)); process.exitCode = r.ok ? 0 : 1;
}
