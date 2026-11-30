// The forest's numbers, measured in a real world with no browser: node tools/forest-probe.mjs [--seed n]
// The room, its trees and the lanes between them, and what gravity does to one pilot: a fall, a swing, a jump, a walk.
import { createWorld, step, setCommand, emptyCommand, bind, GRAV, FOREST, LINE, STEP, H, HX, HY, R, PUSH_MAX } from '../src/sim/index.js';

const arg = process.argv.indexOf('--seed'), seed = arg > 0 ? Number(process.argv[arg + 1]) : undefined;
const make = () => { const w = createWorld({ map: 'forest', battle: 'duel', seats: [0], ...(Number.isFinite(seed) ? { seed } : {}) }); return { w, s: w.pilots[0].soldier }; };
const put = (s, x, y, z) => { s.pos.set(x, y, z); s.vel.set(0, 0, 0); s.grab = false; s.contact = null; s.crawl = null; s.absorb = null; };
const floor = () => -HY + R;
// every tick: the command (made by cmd from the tick's number), a step, and stop when until says so. Returns the seconds it took
function play(w, seconds, cmd, until) { for (let i = 0; i < seconds / STEP; i++) { const c = emptyCommand(); if (cmd) cmd(c, i); setCommand(w, 0, c); step(w); if (until && until()) return (i + 1) * STEP; } return seconds; }

const { w } = make(); bind(w);
const trunks = w.stars.filter(st => st.part === 'trunk'), boughs = w.stars.filter(st => st.part === 'bough');
const gaps = trunks.map(a => Math.min(...trunks.filter(b => b !== a).map(b => Math.hypot(a.c.x - b.c.x, a.c.z - b.c.z))) - FOREST.thick);
const tall = trunks.map(t => t.h.y * 2);

// a fall of 50 m, from rest, to the ground
let m = make(); put(m.s, 0, floor() + 50, 0);
const fall = play(m.w, 10, null, () => m.s.pos.y <= floor() + 1e-6);
// a 30 m rope, let go of level with what it is on: the speed at the bottom
m = make(); put(m.s, 0, 0, 30); m.s.line = { side: 1, at: m.s.pos.clone().set(0, 0, 0), body: null, r: 30, u: 0, t: 0, v0: 0 }; m.s.wasLine = 1;
let swing = 0; play(m.w, 6, c => { c.line = 1; }, () => { swing = Math.max(swing, m.s.vel.length()); return m.s.pos.z < 0; });
// a full push straight up off the ground
m = make(); put(m.s, 0, floor(), 0); play(m.w, 1);
let top = -Infinity; play(m.w, 5, (c, i) => { if (i === 0) c.push = { dir: [0, 1, 0], power: 1 }; }, () => { top = Math.max(top, m.s.pos.y); return false; });
// the move keys on the ground, for five seconds
m = make(); put(m.s, 0, floor(), 0); play(m.w, 1); const from = m.s.pos.clone();
play(m.w, 5, c => { c.move = [0, 1]; }); const walk = m.s.pos.distanceTo(from) / 5;

const g = w.gravity, f = (x, d = 1) => x.toFixed(d);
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
  ['rope', `${LINE.range} m, ${LINE.budget} a flight, winds ${LINE.reel} m/s while Tuck is held`],
];
const wide = Math.max(...rows.map(r => r[0].length));
for (const [k, v] of rows) console.log(k.padEnd(wide + 2) + v);
