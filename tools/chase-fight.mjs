// How a fight with the police goes for a player who stands and fights with his sword, with no browser: node tools/chase-fight.mjs [--seeds 20] [--seconds 90] [--from 1] [--react 0.2] [--root <checkout>] [--json f]
// The scene `chase` (src/sim/scenes.js) at each seed, its one player driven by commands alone: he stands where he is, faces the nearest policeman, raises his guard `react` seconds after a rod that will reach him
// starts its wind-up, laid across its sweep, cuts at the chest of the nearest one in reach when no rod is coming, and with no sword walks to where it lies. He never runs.
// The clock starts when the first policeman is inside 5 m. lost: seconds until a rod first knocks the sword out of his hand. caught: seconds until he is caught, the median of all (one never caught counts as the whole time).
// free: the share never caught. cut/min: policemen put out a minute of fight. blows, blocked: rod blows a fight that landed on him, and that his guard stopped. worst: the most policemen inside 5 m of him at once.
// --root: another checkout's rules, for a before.
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const root = arg('--root', null), at = f => root ? pathToFileURL(path.resolve(root, f)).href : '../' + f;
const { createWorld, step, setCommand, emptyCommand, drainEvents, sideOf, STEP, R, EYE, BLADE } = await import(at('src/sim/index.js')), { SCENE, sceneFeeder } = await import(at('src/sim/scenes.js'));
const seeds = Number(arg('--seeds', 20)), secs = Number(arg('--seconds', 90)), from = Number(arg('--from', 1)), react = Number(arg('--react', 0.2)), json = arg('--json', null);
const NEAR = 5, REACH = R + BLADE.knife + 0.5, CUT = 2.1, CHEST = 0.25;
const mid = a => a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : NaN, f1 = x => Number.isFinite(x) ? x.toFixed(1) : '-', pc = x => Math.round(100 * x) + '%';
const up = s => !s.full && !s.dormant && !s.disabled;
// the body upright, facing the way he looks over the ground (a command's q is a camera's, looking along -Z)
function look(c, x, y, z) { const l = Math.hypot(x, y, z); if (l < 1e-6) return; c.aim = [x / l, y / l, z / l]; const g = Math.hypot(x, z); if (g < 1e-6) return; const cos = -z / g, yy = Math.sqrt(Math.max(0, (1 - cos) / 2)); c.q = [0, x > 0 ? -yy : yy, 0, Math.sqrt(Math.max(0, (1 + cos) / 2))]; }

function fight(seed) {
  const scene = SCENE.chase, w = createWorld({ ...scene.world, seed }), feed = sceneFeeder(scene), me = () => w.pilots[0].soldier, seen = new Map();
  const r = { seed, t0: null, lost: null, caught: null, cut: 0, blows: 0, blocked: 0, parried: 0, worst: 0, end: 0 }; let pressed = false;
  while (w.time < 400 && w.chase.phase === 'run' && (r.t0 == null || w.time - r.t0 < secs)) {
    feed(w); const s = me(), cops = w.chase.cops.filter(up).map(o => ({ o, d: o.pos.distanceTo(s.pos) })).sort((a, b) => a.d - b.d), near = cops.filter(x => x.d < NEAR).length;
    if (near && r.t0 == null) r.t0 = w.time; r.worst = Math.max(r.worst, near);
    if (w.tick > scene.tick) {
      const c = emptyCommand(), n = cops[0]; let slash = false;
      if (n) look(c, n.o.pos.x - s.pos.x, 0, n.o.pos.z - s.pos.z);
      // (the sword in his hand from the start, as a player who means to fight has it)
      if (s.blade && s.hand !== 'blade' && w.tick % 30 === 2) c.slot = 2;
      if (!s.blade) { const b = w.blades.find(b => b.owner === s.id); if (b) { look(c, b.pos.x - s.pos.x, 0, b.pos.z - s.pos.z); c.move = [0, 1]; c.sprint = true; } }
      else {
        // a rod on its way that will reach him: seen `react` seconds after its wind-up began
        let th = null; for (const x of cops) { const a = x.o.arc; if (!a) { seen.delete(x.o.id); continue; } if (seen.get(x.o.id)?.t0 !== a.t0) seen.set(x.o.id, { t0: a.t0, t: w.time }); if (!th && x.d < REACH && w.time - seen.get(x.o.id).t >= react - 1e-9) th = x.o; }
        if (th && !s.arc) { look(c, th.pos.x - s.pos.x, th.pos.y + CHEST - s.pos.y - EYE, th.pos.z - s.pos.z); c.guard = true; const g = sideOf(s, { x: th.arc.d[0], y: th.arc.d[1], z: th.arc.d[2] }); if (g) c.guardAt = g; }
        else if (n && n.d < CUT) { look(c, n.o.pos.x - s.pos.x, n.o.pos.y + CHEST - s.pos.y - EYE, n.o.pos.z - s.pos.z); slash = !pressed && !s.arc && s.slashCd <= 0 && !(s.staggerT > w.time); c.slash = slash; c.move = [-1, 0]; }
      }
      pressed = slash; setCommand(w, 0, c);
    }
    step(w);
    for (const e of drainEvents(w)) {
      if (e.type === 'chase' && e.what === 'shock' && e.id === s.id) { r.blows++; if (e.disarmed && r.lost == null) r.lost = w.time - r.t0; }
      else if (e.type === 'chase' && e.what === 'caught') r.caught = w.time - r.t0;
      else if (e.type === 'guard' && e.id === s.id && e.kind === 'cut') { r.blocked++; if (e.keen) r.parried++; }
      else if (e.type === 'out' && e.by === s.id) r.cut++;
    }
  }
  r.end = r.t0 == null ? 0 : w.time - r.t0; return r;
}
const runs = []; for (let seed = from; seed < from + seeds; seed++) runs.push(fight(seed));
const met = runs.filter(r => r.t0 != null), mins = met.reduce((a, r) => a + r.end, 0) / 60, sum = k => met.reduce((a, r) => a + r[k], 0);
const out = { seeds, seconds: secs, react, met: met.length, lost: mid(met.map(r => r.lost ?? secs)), neverLost: met.filter(r => r.lost == null).length / met.length, caught: mid(met.map(r => r.caught ?? secs)), free: met.filter(r => r.caught == null).length / met.length,
  cutMin: sum('cut') / mins, blows: sum('blows') / met.length, blocked: sum('blocked') / met.length, parried: sum('parried') / met.length, worst: Math.max(...met.map(r => r.worst)), worstMid: mid(met.map(r => r.worst)), runs };
console.log('| fights | lost s (median) | never lost | caught s (median) | never caught | cut/min | blows landed a fight | blocked a fight (parried) | worst inside 5 m (median) |\n|---|---|---|---|---|---|---|---|---|');
console.log(`| ${out.met} | ${f1(out.lost)} | ${pc(out.neverLost)} | ${f1(out.caught)} | ${pc(out.free)} | ${f1(out.cutMin)} | ${f1(out.blows)} | ${f1(out.blocked)} (${f1(out.parried)}) | ${out.worst} (${out.worstMid}) |`);
if (json) fs.writeFileSync(json, JSON.stringify(out, null, 1));
