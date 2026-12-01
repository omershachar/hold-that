// The forest's numbers, measured in a real world with no browser: node tools/forest-probe.mjs [--seed n]
// The room, its trees and the lanes between them, and what gravity does to one pilot: a fall, a swing, a jump, a walk,
// and the powered rope: how fast it gets you moving, how far two hands take you, what a fall costs, how long a tank lasts.
import { createWorld, step, setCommand, emptyCommand, drainEvents, bind, ropeOn, sweepEnv, GRAV, GIANT, FOREST, LINE, EYE, STEP, H, HX, HY, R, PUSH_MAX, V3 } from '../src/sim/index.js';

const arg = process.argv.indexOf('--seed'), seed = arg > 0 ? Number(process.argv[arg + 1]) : undefined;
// (the bot stands still: these lines are the pilot's alone; an inert army's brain does nothing)
const make = () => { const w = createWorld({ map: 'forest', battle: 'duel', seats: [0], ...(Number.isFinite(seed) ? { seed } : {}) }); for (const a of w.armies) a.inert = true; return { w, s: w.pilots[0].soldier }; };
const put = (s, x, y, z) => { s.pos.set(x, y, z); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.crawl = null; s.absorb = null; };
const floor = () => -HY + R;
// every tick: the command (made by cmd from the tick's number), a step, and stop when until says so. Returns the seconds it took
function play(w, seconds, cmd, until) { for (let i = 0; i < seconds / STEP; i++) { const c = emptyCommand(); if (cmd) cmd(c, i); setCommand(w, 0, c); step(w); if (until && until()) return (i + 1) * STEP; } return seconds; }

const { w } = make(); bind(w); const f = (x, d = 1) => x.toFixed(d);
const trunks = w.stars.filter(st => st.part === 'trunk'), boughs = w.stars.filter(st => st.part === 'bough');
const gaps = trunks.map(a => Math.min(...trunks.filter(b => b !== a).map(b => Math.hypot(a.c.x - b.c.x, a.c.z - b.c.z))) - FOREST.thick);
const tall = trunks.map(t => t.h.y * 2);

// a fall of 50 m, from rest, to the ground
let m = make(); put(m.s, 0, floor() + 50, 0);
const fall = play(m.w, 10, null, () => m.s.pos.y <= floor() + 1e-6);
// a 30 m rope with an empty tank, let go of level with what it is on: the speed at the bottom
m = make(); put(m.s, 0, 0, 30); m.s.gas = 0; m.s.line = { side: 1, at: m.s.pos.clone().set(0, 0, 0), body: null, r: 30, u: 0, t: 0, v0: 0 }; m.s.wasLine = 1;
let swing = 0; play(m.w, 6, c => { c.line = 1; }, () => { swing = Math.max(swing, m.s.vel.length()); return m.s.pos.z < 0; });
// a full push straight up off the ground
m = make(); put(m.s, 0, floor(), 0); play(m.w, 1);
let top = -Infinity; play(m.w, 5, (c, i) => { if (i === 0) c.push = { dir: [0, 1, 0], power: 1 }; }, () => { top = Math.max(top, m.s.pos.y); return false; });
// the move keys on the ground, for five seconds
m = make(); put(m.s, 0, floor(), 0); play(m.w, 1); const from = m.s.pos.clone();
play(m.w, 5, c => { c.move = [0, 1]; }); const walk = m.s.pos.distanceTo(from) / 5;

// one rope from standing, on the trunk whose side is nearest 40 m away, 30 m up it: the seconds to 35 m/s
m = make(); put(m.s, 0, floor(), 0); play(m.w, 1);
const eye0 = V3(0, floor() + EYE, 0), up30 = trunks.map(t => V3(t.c.x, floor() + 30, t.c.z).sub(eye0)).sort((a, b) => Math.abs(a.length() - 40) - Math.abs(b.length() - 40))[0], far = up30.length(), aim35 = up30.clone().normalize().toArray();
let fastest = 0; const to35 = play(m.w, 6, c => { c.aim = aim35; c.line = 1; }, () => { fastest = Math.max(fastest, m.s.vel.length()); return fastest >= 35 || !m.s.line; });
// a fall from rest: the speed into the ground and what it does
const drop = h => { const d = make(); put(d.s, 0, floor() + h, 0); let hit = null; play(d.w, 8, null, () => { hit = hit || drainEvents(d.w).find(e => e.type === 'impact'); return !!hit; }); return hit ? `${f(hit.speed)} m/s, ${hit.tier}` : 'nothing'; };
// one rope straight to a trunk from 40 m off, standing in the open middle: the speed it meets the trunk at and what that does, without Grab and with it (held once clear of the ground)
const straight = grab => { const d = make(); put(d.s, 0, floor(), 0); play(d.w, 1); const eye = V3(0, floor() + EYE, 0); let aim = null, hit = null, tier = 'nothing';
  for (const t of [...trunks].sort((p, q) => Math.hypot(q.c.x, q.c.z) - Math.hypot(p.c.x, p.c.z))) { const dh = Math.hypot(t.c.x, t.c.z) - FOREST.thick / 2; if (dh > 38) continue; const y = eye.y + Math.sqrt(1600 - dh * dh); if (y < t.max.y - 2) { aim = V3(t.c.x, y, t.c.z).sub(eye).normalize().toArray(); break; } }
  play(d.w, 8, (c, i) => { c.aim = aim; c.line = 1; c.grab = grab && i > 20; }, () => { if (d.s.hit && !hit) hit = d.s.hit.speed; const e = drainEvents(d.w).find(e => e.type === 'impact'); if (e) tier = e.tier; return hit != null && !d.s.hit; });
  return hit == null ? 'never arrived' : `${f(hit)} m/s, ${tier}${d.s.grab ? ', holding the trunk' : ''}`; };
// two hands round the forest for 10 s, flown by a short script: a ring round the middle of the room, each hand in turn on a trunk ahead and to its own side, above the pilot,
// let go before the trunk is reached, once it is no longer ahead, or when the flight is faster than Grab could stop (PASS.top). No new rope while the flight is fast enough.
// And what a careful pilot does: Grab, with a rope still in hand, when the flight is about to meet something, which brakes it to a speed that hurts nobody
const PASS = { ring: 36, side: 5, near: 15, from: 20, ahead: 8, above: 14, fast: 28, top: 33, low: 22 };
m = make(); play(m.w, 1); bind(m.w);
{ const s = m.s, eye = V3(), to = V3(), fw = V3(), rt = V3(), keys = [false, false]; let path = 0, at10 = null, empty = null, top = 0, end = null, fired = 0, braked = 0; const hits = [], last = s.pos.clone(), start = s.pos.clone();
  play(m.w, 30, (c, i) => {
    fw.set(-s.pos.z, 0, s.pos.x); if (fw.lengthSq() < 1) fw.set(1, 0, 0); fw.normalize(); rt.set(-fw.z, 0, fw.x); // round the middle, and the right of that
    const sp = s.vel.length(), meets = sp > 1 ? sweepEnv(s.pos, to.copy(s.vel).divideScalar(sp), R) : Infinity, brake = sp > GRAV.hurt - 2 && meets < GRAV.landFrom + 2 && meets < (sp * sp - GRAV.landSpeed * GRAV.landSpeed) / (2 * GRAV.pull) + 5;
    c.grab = brake; if (brake) braked++;
    for (const h of [0, 1]) { const l = ropeOn(s, h ? 1 : -1);
      if (l) { to.subVectors(l.at, s.pos); if (!brake && (to.length() < PASS.near || to.dot(fw) < 2 || sp > PASS.top)) keys[h] = false; continue; }
      if (keys[h]) { keys[h] = false; continue; } // it came off, or caught nothing: the key comes up
      if (i % 6 !== h * 3 || m.w.time < s.handT[h] || (!brake && sp > PASS.fast && s.pos.y > floor() + PASS.low && !(s.vel.y < -8 && !s.line))) continue;
      eye.copy(s.pos); eye.y += EYE; let bs = Infinity, best = null;
      const any = s.vel.y < -8 && !s.line; // falling with nothing in hand: any trunk will do
      for (const t of trunks) { to.set(t.c.x, Math.min(t.max.y - 3, Math.max(floor() + PASS.low + 6, s.pos.y + PASS.above)), t.c.z).sub(eye); const d = to.length(), side = to.dot(rt); if (d > LINE.range - 2 || (any ? d < 8 : d < PASS.from || to.dot(fw) < PASS.ahead || (side > 0) !== (h === 1) || Math.abs(side) < PASS.side)) continue;
        const score = d + 1.5 * Math.abs(Math.hypot(t.c.x, t.c.z) - PASS.ring); if (score < bs) { bs = score; best = to.clone().divideScalar(d).toArray(); } }
      if (best) { c.aim = best; keys[h] = true; fired++; }
    }
    c.line = keys[0] && keys[1] ? 2 : keys[1] ? 1 : keys[0] ? -1 : 0;
  }, () => {
    const t = m.w.time - 1; path += s.pos.distanceTo(last); last.copy(s.pos); top = Math.max(top, s.vel.length());
    for (const e of drainEvents(m.w)) if (e.type === 'impact' && e.id === s.id) hits.push(`${e.tier} at ${f(t)} s (${f(e.speed)} m/s)`);
    if (!at10 && t >= 10) at10 = [path, s.pos.distanceTo(start)]; if (empty == null && s.gas <= 0) empty = t;
    if (s.full || s.fr.legs) { end = t; return true; } return false;
  });
  m.flight = { at10, path, empty, top, end, hits, gas: s.gas, fired, braked }; }
const fl = m.flight;

// two level-1 bots in a duel for 60 s (src/sim/forestbot.js): what each one did, a minute of it
const duel = (() => { const d = createWorld({ map: 'forest', battle: 'duel', pilots: 0, ...(Number.isFinite(seed) ? { seed } : {}) }); d.soldiers.forEach(s => { s.ai.level = 1; });
  const st = d.soldiers.map(() => ({ ropes: 0, air: 0, top: 0, swings: 0, hits: 0, imp: [] }));
  for (let i = 0; i < 3600; i++) { step(d); for (const e of drainEvents(d)) { const x = st[e.id]; if (!x) continue; if (e.type === 'line') x.ropes++; if (e.type === 'slash') x.swings++; if (e.type === 'impact') x.imp.push(e.tier); if (e.type === 'freeze' && e.by >= 0 && e.by !== e.id) st[e.by].hits++; }
    d.soldiers.forEach((s, k) => { if (!s.contact) st[k].air++; st[k].top = Math.max(st[k].top, s.vel.length()); }); }
  return { st, score: d.score }; })();
const each = fn => duel.st.map(fn).join('; ');
// four bots of each level in a 90 s forest hunt against the giants: giants killed, bots eaten, rescues (a teammate freed by a cut at the nape of the giant holding them)
const hunt = level => { const h = createWorld({ map: 'forest', battle: 'hunt', pilots: 0, ...(Number.isFinite(seed) ? { seed } : {}) }); h.soldiers.forEach(s => { s.ai.level = level; }); let k = 0, e = 0, r = 0;
  for (let i = 0; i < 90 * 60 && !h.result; i++) { step(h); for (const ev of drainEvents(h)) { if (ev.type === 'giantDown') k++; if (ev.type === 'giantCrush') e++; if (ev.type === 'giantFree' && ev.how === 'nape') r++; } }
  return `${k} giants killed, ${e} bots eaten, ${r} rescues`; };
const g = w.gravity;
const rows = [
  ['seed', String(w.seed)],
  ['room', `${HX * 2} x ${HY * 2} x ${H * 2} m (x, y up, z gate to gate)`],
  ['gravity', `${f(g, 2)} m/s2`],
  ['trunks', `${trunks.length}, ${FOREST.thick} m thick, ${f(Math.min(...tall))} to ${f(Math.max(...tall))} m tall`],
  ['boughs', `${boughs.length}, ${f(Math.min(...boughs.map(b => b.c.y - FOREST.floor)))} to ${f(Math.max(...boughs.map(b => b.c.y - FOREST.floor)))} m up`],
  ['narrowest lane', `${f(Math.min(...gaps))} m (a trunk to its nearest neighbour)`],
  ['widest lane', `${f(Math.max(...gaps))} m`],
  ['fall of 50 m', `${f(fall, 2)} s (${f(Math.sqrt(100 / g), 2)} s by the numbers)`],
  ['30 m swing from level', `${f(swing)} m/s at the bottom (${f(Math.sqrt(2 * g * 30))} by the numbers)`],
  ['jump, full push', `${f(top - floor())} m (${f(PUSH_MAX * PUSH_MAX / (2 * g))} by the numbers)`],
  ['walking', `${f(walk, 2)} m/s (GRAV.walk ${GRAV.walk})`],
  ['rope', `${LINE.range} m; a kick of ${GRAV.kick} m/s, then ${GRAV.pull} m/s2 (${GRAV.power} W/kg), ${GRAV.pullMost} m/s2 for two; a hand fires again after ${GRAV.refire} s`],
  ['standing to 35 m/s, one rope', fastest >= 35 ? `${f(to35, 2)} s (on a trunk ${f(far)} m off)` : `never: ${f(fastest)} m/s at most in ${f(to35, 2)} s (on a trunk ${f(far)} m off)`],
  ['fall of 20 m', drop(20)],
  ['fall of 40 m', drop(40)],
  ['straight to a trunk from 40 m', straight(false)],
  ['the same with Grab held', straight(true)],
  ['giants', `${w.giants.length}, ${GIANT.height} m tall, cut at ${GRAV.giantCut} m/s, back after ${GRAV.giantBack} s`],
  ['two-hand flight, 10 s', fl.at10 ? `${f(fl.at10[0])} m flown (${f(fl.at10[0] / 10)} m/s)` : `over after ${f(fl.end)} s and ${f(fl.path)} m`],
  ['two-hand flight, in all', `${fl.fired} ropes, ${f(fl.braked / 60)} s on the brake, ${fl.end == null ? 'whole after 30 s' : 'over at ' + f(fl.end) + ' s'}, ${f(fl.top)} m/s at most; ${fl.hits.join(', ') || 'no impact'}`],
  ['bot duel, ropes a minute', each(x => String(x.ropes))],
  ['bot duel, time airborne', each(x => `${f(x.air / 36, 0)}%`)],
  ['bot duel, top speed', each(x => `${f(x.top)} m/s`)],
  ['bot duel, swings and hits', each(x => `${x.swings} swings, ${x.hits} hit`) + `; score ${duel.score.join(':')}`],
  ['bot duel, self-impacts', each(x => ['stagger', 'legs', 'full'].map(t => `${x.imp.filter(y => y === t).length} ${t}`).join(', '))],
  ['hunt, level 0, 90 s', hunt(0)],
  ['hunt, level 1, 90 s', hunt(1)],
  ['hunt, level 2, 90 s', hunt(2)],
  ['a full tank', `${GRAV.gas} s of one rope's pull; in that flight ${fl.empty == null ? 'never empty (' + f(fl.gas) + ' s left)' : 'empty after ' + f(fl.empty) + ' s'}`],
];
const wide = Math.max(...rows.map(r => r[0].length));
for (const [k, v] of rows) console.log(k.padEnd(wide + 2) + v);
