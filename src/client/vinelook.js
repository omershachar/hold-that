// How a vine of the Great Tree hangs (where: sim/greattree.js vinesOf), with no renderer in it: straight down while nobody has it; from its bough to the hand of who swings on it, and the rest of it trailing under the hand; and let go, it swings itself to rest. greatroom.js makes a mesh of it
export const VINELOOK = { rows: 15, over: 4, bend: 0.9, take: 0.14, sway: 1.1, calm: 0.45, trail: 0.05, most: 1.2 };
const len = (x, y, z) => Math.hypot(x, y, z) || 1e-9;
// one that hangs still: long: metres of it. d: how far down it the hand is, or was. dir: the way from its bough to the hand. rest: the way what is under the hand goes
export const newVine = long => ({ long, held: false, still: true, u: 0, d: long * 0.5, dir: [0, -1, 0], rest: [0, -1, 0], sx: 0, sz: 0, vx: 0, vz: 0, hand: null, way: null });
const toward = (a, x, y, z, k) => { const l = len(x, y, z); for (const [i, t] of [x / l, y / l, z / l].entries()) a[i] += (t - a[i]) * k; const m = len(...a); for (let i = 0; i < 3; i++) a[i] /= m; };

// dt seconds on. hand: where the hand on it is, from its bough, or null. way: the bends between the two, from its bough down, where it lies round another bough. False: it hangs still, and nothing of it is to be drawn again
export function stepVine(V, hand, dt, way = null) {
  const L = VINELOOK; V.way = hand && way ? way.slice(0, L.rows - 4) : null;
  if (hand) { if (!V.held) { V.held = true; V.u = 0; V.hand = null; } V.still = false; V.u = Math.min(1, V.u + dt / L.take); const d = len(...hand), k = V.u, w = V.hand, q = dt > 1e-4 ? L.trail / dt : 0;
    const back = w ? hand.map((h, i) => (w[i] - h) * q) : [0, 0, 0], m = len(...back), c = m > L.most ? L.most / m : 1; /* (it trails behind a fast hand, never over it) */
    V.hand = [...hand]; V.d = d; toward(V.rest, back[0] * c, back[1] * c * 0.3 - 1, back[2] * c, 1 - Math.exp(-dt * 6));
    // (the hand closes on it where it hangs, and has it with him a moment later)
    if (k < 1) toward(V.dir, hand[0], hand[1], hand[2], k); else for (let i = 0; i < 3; i++) V.dir[i] = hand[i] / d; return true; }
  if (V.still) return false;
  if (V.held) { V.held = false; V.hand = null; const y = Math.max(0.35, -V.dir[1]); V.sx = V.dir[0] / y; V.sz = V.dir[2] / y; V.vx = V.vz = 0; }
  for (const [s, v] of [['sx', 'vx'], ['sz', 'vz']]) { V[v] += (-V[s] * L.sway * L.sway - V[v] * L.calm * 2) * dt; V[s] += V[v] * dt; }
  if (Math.abs(V.sx) + Math.abs(V.sz) + Math.abs(V.vx) + Math.abs(V.vz) < 0.004) { V.still = true; V.sx = V.sz = V.vx = V.vz = 0; V.dir = [0, -1, 0]; V.rest = [0, -1, 0]; return true; }
  toward(V.dir, V.sx, -1, V.sz, 1 - Math.exp(-dt * 9)); toward(V.rest, V.sx, -1, V.sz, 1 - Math.exp(-dt * 3)); return true;
}
// its rows, from the bough down: out(i, x, y, z, s, near) from its bough; s: metres along it, near: metres along it to the hand (Infinity: no hand on it)
export function vineRows(V, out) {
  if (V.way) return bentRows(V, out);
  const { rows, over, bend } = VINELOOK, d = V.d, tail = Math.max(0.5, V.long - d), [x, y, z] = V.dir, r = V.rest;
  for (let i = 0; i < rows; i++) { if (i <= over) { const s = d * i / over; out(i, x * s, y * s, z * s, s, V.held ? d - s : Infinity); continue; }
    const q = (i - over) / (rows - 1 - over), e = tail * q * q, a = bend * (1 - Math.exp(-e / bend)), b = e - a; out(i, x * (d + a) + r[0] * b, y * (d + a) + r[1] * b, z * (d + a) + r[2] * b, d + e, V.held ? e : Infinity); }
}
// the same where it lies round a bough on its way to the hand: a row at every bend, so that it goes through no wood, and from the hand down as ever
function bentRows(V, out) {
  const { rows, bend } = VINELOOK, P = [[0, 0, 0], ...V.way, V.hand], n = P.length - 1, gap = (a, b) => len(b[0] - a[0], b[1] - a[1], b[2] - a[2]); let d = 0; for (let i = 0; i < n; i++) d += gap(P[i], P[i + 1]);
  let s = 0; P.forEach(([x, y, z], i) => { if (i) s += gap(P[i - 1], P[i]); out(i, x, y, z, s, d - s); });
  const [x, y, z] = V.hand, w = P[n - 1], l = gap(w, V.hand), r = V.rest, tail = Math.max(0.5, V.long - d); for (let i = n + 1; i < rows; i++) { const q = (i - n) / (rows - 1 - n), e = tail * q * q, a = bend * (1 - Math.exp(-e / bend)), b = e - a; out(i, x + (x - w[0]) / l * a + r[0] * b, y + (y - w[1]) / l * a + r[1] * b, z + (z - w[2]) / l * a + r[2] * b, d + e, e); }
}
