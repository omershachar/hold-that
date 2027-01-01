// The ghost's own part: how he flies, whom he has under his crosshair, where his hand is, and how fast time runs. No DOM and no renderer, so tests can run it. What he does to the battle is the rules' (src/sim/ghost.js)
// steady, fast: m/s. acc: how quickly he comes to a speed (1/s). out: metres he may go beyond the room's walls
export const FLY = { steady: 16, fast: 70, acc: 4.5, out: 25, rise: 5 };
// how fast time runs, from stopped up. Stopped is the rules' own stop (stop.js): everyone stands still, and he does not
export const TIMES = [0, 0.15, 0.4, 1, 2.5], NORMAL = 3;
// reach: metres. cone: degrees off the crosshair a body is still meant. body: metres round it that always count. come: one taken from further than this is drawn in to it. near, far: how close and how far his hand holds one. throwBy: how much of the hand's own speed a thrown body gets, at most `most` m/s
export const MIND = { reach: 220, cone: 2.2, body: 1.5, near: 4, come: 16, far: 90, throwBy: 1.25, most: 45, push: 24 };

export const makeGhost = () => ({ on: false, p: [0, 0, 0], v: [0, 0, 0], time: NORMAL, was: NORMAL, hold: null, power: false, t: 0 });
const len = v => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
// out of the body: from its eyes, rising off it
export function leave(G, at, up, power) { Object.assign(G, { on: true, p: [...at], v: up.map(x => x * FLY.rise), hold: null, power, t: 0 }); return G; }
// fly: keys [right, up, forward] each -1 to 1, in the look's own frame (look: { r, u, f }). half: half the room's size
export function fly(G, look, keys, fast, dt, half) {
  const want = [0, 1, 2].map(i => look.r[i] * keys[0] + look.u[i] * keys[1] + look.f[i] * keys[2]), l = len(want), sp = fast ? FLY.fast : FLY.steady, k = 1 - Math.exp(-dt * FLY.acc); G.t += dt;
  for (let i = 0; i < 3; i++) { const to = l > 1 ? want[i] / l * sp : want[i] * sp; if (l > 0.01 || G.t > 0.8) G.v[i] += (to - G.v[i]) * k; G.p[i] += G.v[i] * dt; const hi = (half.hi ? half.hi[i] : half[i]) + FLY.out, lo = (half.lo ? half.lo[i] : -half[i]) - FLY.out; if (G.p[i] > hi || G.p[i] < lo) { G.p[i] = Math.max(lo, Math.min(hi, G.p[i])); G.v[i] = 0; } }
  return G;
}
// whom the crosshair means: the body nearest the line of the look, inside the cone or a body's width of it. bodies: [{ id, at: [x, y, z] }]
export function pick(p, f, bodies) {
  let best = null, bs = Infinity; for (const b of bodies) { const d = [b.at[0] - p[0], b.at[1] - p[1], b.at[2] - p[2]], along = d[0] * f[0] + d[1] * f[1] + d[2] * f[2]; if (along < 0.5 || along > MIND.reach) continue;
    const off = Math.sqrt(Math.max(0, d[0] * d[0] + d[1] * d[1] + d[2] * d[2] - along * along)), may = Math.max(MIND.body, along * Math.tan(MIND.cone * Math.PI / 180)); if (off > may) continue; const s = off / may + along * 0.004; if (s < bs) { bs = s; best = { id: b.id, dist: along }; } }
  return best;
}
export function take(G, b) { G.hold = { id: b.id, dist: Math.min(MIND.come, Math.max(MIND.near, b.dist)), at: null, v: [0, 0, 0] }; return G.hold; }
// the point his hand holds a body at, and how fast that point moves: what a throw is made of. Time that runs slowly moves the hand no slower
export function handAt(G, f, dt) {
  const h = G.hold, at = [0, 1, 2].map(i => G.p[i] + f[i] * h.dist); if (h.at && dt > 0) { const k = Math.min(1, dt * 14); for (let i = 0; i < 3; i++) h.v[i] += ((at[i] - h.at[i]) / dt - h.v[i]) * k; } h.at = at; return at;
}
// let go: the speed it flies off with. A hand held still still lets it drop gently where it was
export function letGo(G) { const v = G.hold ? G.hold.v.map(x => x * MIND.throwBy) : [0, 0, 0], l = len(v); G.hold = null; return l > MIND.most ? v.map(x => x * MIND.most / l) : v; }
export function reel(G, notches) { if (G.hold) G.hold.dist = Math.min(MIND.far, Math.max(MIND.near, G.hold.dist * Math.pow(1.15, notches))); }
// time: slower (-1), faster (1) or stop and go (0). It answers what it runs at now
export function turnTime(G, d) { if (d === 0) { if (G.time === 0) G.time = G.was || NORMAL; else { G.was = G.time; G.time = 0; } } else G.time = Math.min(TIMES.length - 1, Math.max(0, G.time + d)); return TIMES[G.time]; }
