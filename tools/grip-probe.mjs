// The grip at human speeds, with no browser: node tools/grip-probe.mjs [--set HOLD.turn=2.4,ARC.stagger=0.45] [--json] [--root <checkout>]
// Two pilots in a weightless room with nothing else in it; one takes hold of the other, and each gives only the commands a person gives (a look turning at a rate, keys held
// or tapped, a cut), through setCommand like any input. It prints the goals as numbers:
//   G1 the fastest look (rad/s) the holder can steer the pair by and keep his grip: a turn of 0.8 s, and a look swung back and forth (0.8 s a swing), peak rates 0.5 to 12
//   G2 seconds a held pilot takes to twist free with the keys (held, and tapped 150 to 400 ms either way) against a holder who keeps his look; doing nothing, he stays held to the clinch
//   G3 after every slip or release above: the closing speed (m/s, as a cut reads it, blade.js closing) within a sword's reach in the first 0.45 s, against ARC.fly
//   G4 the holder cutting the one he holds, still or turning: how many cuts froze a part (should be none) and how long the reel is (ARC.stagger)
//   G5 the fastest the pair turns (rad/s) under a full twist or a full steer
// --set TABLE.key=value,...: any number in a table the sim exports (HOLD, ARC, ...), set before the runs. --root: another checkout's rules, for a before
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const root = arg('--root', null), sim = await import(root ? pathToFileURL(path.resolve(root, 'src/sim/index.js')).href : '../src/sim/index.js');
const { createWorld, step, setCommand, emptyCommand, drainEvents, bind, STEP, HOLD, ARC, BLADE, R } = sim;
for (const kv of (arg('--set', '') || '').split(',').filter(Boolean)) { const [k, v] = kv.split('='), [t, f] = k.split('.'); if (!sim[t] || !(f in sim[t])) throw new Error(`no ${k}`); sim[t][f] = Number(v); }
const json = process.argv.includes('--json'), REACT = 0.45, REACH = (sim.swordOf ? sim.swordOf({}) : BLADE.reach) + R;

// a look at yaw th (radians about up, 0 looking along -z) as a command's q and aim
const lookAt = th => ({ q: [0, Math.sin(th / 2), 0, Math.cos(th / 2)], aim: [-Math.sin(th), 0, -Math.cos(th)] });
const send = (w, id, extra) => setCommand(w, id, { ...emptyCommand(), ...extra });
// the closing speed as a cut reads it: the velocity of one against the other, less the part that draws them apart
const closing = (s, o) => { const v = s.vel.clone().sub(o.vel), l = o.pos.clone().sub(s.pos), d = l.length(), al = d > 1e-9 ? v.dot(l) / d : 0; return Math.sqrt(Math.max(0, v.lengthSq() - (al < 0 ? al * al : 0))); };
// a suit that could cut this tick if it pressed: armed, its arms free, no wait on its blade, not reeling
const canCut = (w, s) => !s.full && !s.fr.arms && !!s.blade && !(s.slashCd > 0) && !(s.staggerT > w.time);
// pilot 0 takes hold of pilot 1 from 1.5 m in clear air, both still; returns the world as the hand closes
function pair() {
  const w = createWorld({ battle: 'duel', seats: [0, 1], map: 'sphere' }); bind(w); w.stars = []; w.cover = [];
  const a = w.pilots[0].soldier, b = w.pilots[1].soldier;
  for (const s of [a, b]) { s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = false; s.contact = null; s.crawl = null; }
  a.pos.set(0, 0, 0); b.pos.set(0, 0, -1.5);
  send(w, 0, { ...lookAt(0), grab: true }); send(w, 1, lookAt(Math.PI)); step(w); drainEvents(w);
  if (a.hold !== b) throw new Error('no grip'); return { w, a, b };
}
// run a held pair for `secs`: each tick a(t) and b(t) give the two commands (t from the catch). Returns what ended the grip and when, the fastest turn, and the parting after it
function run({ w, a, b }, secs, A, B, cut) {
  let end = null, wmax = 0, lmax = 0, tired = 0, part = null; const out = { cuts: [] };
  for (let i = 0; i < Math.round(secs / STEP); i++) {
    const t = i * STEP, free = end != null;
    send(w, 0, { ...A(t, free), grab: !free || (A(t, free).grab ?? false) }); send(w, 1, free ? { ...lookAt(Math.PI) } : B(t)); step(w);
    if (a.holdS) { wmax = Math.max(wmax, a.holdS.w.length()); lmax = Math.max(lmax, a.holdS.load || 0); tired = Math.max(tired, HOLD.clinch - (a.holdS.until - a.holdS.t)); }
    for (const e of drainEvents(w)) {
      if (end && end.t === t && e.type === 'breakaway') end.type = 'clinch';
      if (!end && (e.type === 'slip' || e.type === 'release') && e.id === a.id) { end = { type: e.type, t, load: e.load }; part = { rel: b.vel.distanceTo(a.vel), spin: Math.max(a.spin.length(), b.spin.length()), close: 0, from: t, freeze: null }; }
      if ((e.type === 'cut' || e.type === 'stagger') && e.by === a.id) out.cuts.push({ type: e.type, froze: !!e.froze, t: e.t, part: e.part, held: !!a.hold, w: a.holdS ? a.holdS.w.length() : 0 });
    }
    // after the parting: the fastest closing within reach in the first REACT s, and the first moment either could cut the other with a closing speed that freezes
    if (part && !a.hold && a.pos.distanceTo(b.pos) < REACH) { if (t - part.from <= REACT) part.close = Math.max(part.close, closing(a, b), closing(b, a));
      if (part.freeze == null) for (const [s, o] of [[a, b], [b, a]]) if (canCut(w, s) && closing(s, o) >= ARC.fly) { part.freeze = +(t - part.from + STEP).toFixed(3); break; } }
  }
  if (end && end.type === 'release' && out.cuts.length) end.type = 'reel';
  return { end, wmax, lmax, tired, part, ...out };
}
const still = () => lookAt(0), rates = [0.5, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12], parts = [];
// G1: the holder's look, a turn of 0.8 s at r, or a swing back and forth with r its fastest; the one held does nothing
const g1 = rates.map(r => {
  const turn = run(pair(), 2.5, t => lookAt(r * Math.min(t, 0.8)), still), wig = run(pair(), 2.5, t => lookAt(r * 0.8 / (2 * Math.PI) * Math.sin(2 * Math.PI * t / 0.8)), still);
  // and the orchestrator's case: the one held cuts his holder 1 s in, while the holder turns
  const cut = run(pair(), 2.5, t => lookAt(r * Math.min(t, 0.8) + (t > 0.8 ? r * 0.4 * Math.sin(2 * Math.PI * (t - 0.8) / 0.8) : 0)), t => ({ ...lookAt(Math.PI), slash: Math.abs(t - 1) < STEP / 2 }));
  for (const [x, k] of [[turn, 'turn'], [wig, 'swing'], [cut, 'cut by held']]) if (x.part) parts.push({ how: `G1 ${k} ${r}`, ...x.part, end: x.end.type });
  return { r, turn: turn.end ? turn.end.t : null, wiggle: wig.end ? wig.end.t : null, wmax: Math.max(turn.wmax, wig.wmax), lmax: Math.max(turn.lmax, wig.lmax), tired: Math.max(turn.tired, wig.tired) };
});
let g1ok = 0; for (const x of g1) { if (x.turn != null || x.wiggle != null) break; g1ok = x.r; }
// G2: the one held, keys from 0.3 s after the catch (a person's reaction); the holder keeps his look
const keys = { none: () => [0, 0], 'D held': () => [1, 0], 'W held': () => [0, 1] };
for (const ms of [150, 250, 400]) { keys[`A/D ${ms}`] = t => [Math.floor(t * 1000 / ms) % 2 ? -1 : 1, 0]; keys[`W/S ${ms}`] = t => [0, Math.floor(t * 1000 / ms) % 2 ? -1 : 1]; }
const g2 = Object.entries(keys).map(([k, f]) => {
  const x = run(pair(), HOLD.clinch + 1, still, t => ({ ...lookAt(Math.PI), move: t < 0.3 ? [0, 0] : f(t - 0.3) }));
  if (x.part) parts.push({ how: `G2 ${k}`, ...x.part, end: x.end.type });
  return { keys: k, free: x.end ? +(x.end.t - (k === 'none' ? 0 : 0.3)).toFixed(2) : null, by: x.end ? x.end.type : 'held', wmax: x.wmax, lmax: x.lmax };
});
// G4: the holder cuts the one he holds 0.7 s after the catch, with the pair still, steered round at r, or twisted by the one held
const g4 = [];
for (const [k, A, B] of [['still', still, still], ...[1, 2, 3, 4].map(r => [`steer ${r}`, t => lookAt(r * t), still]), ['twisted', still, () => ({ ...lookAt(Math.PI), move: [1, 0] })]]) {
  const x = run(pair(), 2.5, (t, free) => ({ ...A(t), slash: Math.abs(t - 0.7) < STEP / 2 }), B); g4.push({ k, cuts: x.cuts, end: x.end && x.end.type });
  if (x.part) parts.push({ how: `G4 ${k}`, ...x.part, end: x.end.type });
}
const froze = g4.reduce((n, x) => n + x.cuts.filter(c => c.type === 'cut' && c.froze).length, 0), reels = g4.reduce((n, x) => n + x.cuts.filter(c => c.type === 'stagger').length, 0);
const g5 = Math.max(...g2.map(x => x.wmax), ...g1.map(x => x.wmax));
const g3 = parts.reduce((m, p) => Math.max(m, p.close), 0), g3f = parts.reduce((m, p) => p.freeze == null ? m : Math.min(m, p.freeze), Infinity);
const res = { set: arg('--set', ''), G1: g1ok, G1tired: Math.max(...g1.filter(x => x.r <= 6).map(x => x.tired)), G2: g2, G3: { maxClose: g3, firstFreeze: Number.isFinite(g3f) ? g3f : null, fly: ARC.fly, parts }, G4: { froze, reels, cuts: g4.length, stagger: ARC.stagger, holdStagger: HOLD.stagger }, G5: g5 };
if (json) console.log(JSON.stringify(res));
else {
  const f = x => x == null ? '-' : typeof x === 'number' ? x.toFixed(2) : x;
  console.log(`grip probe${res.set ? ` (${res.set})` : ''}: HOLD.turn ${HOLD.turn}, torque ${HOLD.torque}, twist ${HOLD.twist}, gripMax ${HOLD.gripMax}, clinch ${HOLD.clinch}; ARC.fly ${ARC.fly}, stagger ${ARC.stagger}`);
  console.log(`G1 steer by look, the fastest that keeps the grip: ${g1ok} rad/s`); for (const x of g1) console.log(`   look ${String(x.r).padStart(4)} rad/s: turn ${x.turn == null ? 'held' : `slipped at ${f(x.turn)} s`}, swing ${x.wiggle == null ? 'held' : `slipped at ${f(x.wiggle)} s`}, pair at most ${f(x.wmax)} rad/s, hand ${Math.round(x.lmax)} N m, clinch ${f(x.tired)} s shorter`);
  console.log('G2 twisting free against a holder who keeps his look (s from the first key):'); for (const x of g2) console.log(`   ${x.keys.padEnd(10)} ${x.free == null ? 'held' : `${x.by} at ${f(x.free)} s`}, pair at most ${f(x.wmax)} rad/s, hand ${Math.round(x.lmax)} N m`);
  console.log(`G3 parting, the fastest closing within reach in the first ${REACT} s: ${f(g3)} m/s (ARC.fly ${ARC.fly}); the soonest either could freeze the other: ${Number.isFinite(g3f) ? `${f(g3f)} s` : 'never'} (at least ${REACT})`); for (const p of parts) console.log(`   ${p.how.padEnd(20)} ${p.end.padEnd(8)} at ${f(p.from)} s: apart at ${f(p.rel)} m/s, spin ${f(p.spin)} rad/s, closing ${f(p.close)}, a freezing cut possible ${p.freeze == null ? 'never' : `at ${f(p.freeze)} s`}`);
  console.log(`G4 cutting the one you hold: ${froze} froze a part, ${reels} reels of ${g4.length} cuts; the reel ${ARC.stagger} s`); for (const x of g4) console.log(`   ${x.k.padEnd(9)} ${x.cuts.map(c => c.type === 'cut' ? `cut ${c.part} froze=${c.froze} (pair ${f(c.w)})` : `reel ${c.t} s`).join(', ') || 'nothing landed'}; then ${x.end || 'still held'}`);
  console.log(`G5 the pair's fastest turn: ${f(g5)} rad/s`);
}
