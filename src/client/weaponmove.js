// How a weapon moves in your own hands: it comes up when drawn, goes down when put away, jumps and settles when it fires, hangs back when you push off, rides canted while you fly fast, and breathes.
// The keys of the draw, the holster and the shot, and the stiffness of the recoil, are from Project A2B's free gun pack (public/licenses/gun-moves.txt).
// No DOM and no three here: numbers in, an offset out (metres and radians in the view's frame: +x right, +y up, +z to your eye), laid over the pose the hands have. It changes nothing in the rules: a shot cuts a draw short.
const D = Math.PI / 180;
// [second, x, y, z, turn about x, y, z in degrees]
export const MOVES = {
  away: { len: 0.15, keys: [[0, 0, 0, 0, 0, 0, 0], [0.05, 0.008, 0.012, 0.015, -3, 2, 4], [0.15, 0.06, -0.34, 0.08, 32, -15, -25]] },
  gun: { len: 0.34, keys: [[0, 0.05, -0.3, 0.08, 30, -14, -24], [0.14, 0.01, -0.02, 0.01, -5, 2.5, 5], [0.24, 0, 0.01, 0, 1.8, -0.8, -1.2], [0.34, 0, 0, 0, 0, 0, 0]] },
  m24: { len: 0.46, keys: [[0, 0.09, -0.36, 0.14, 34, -24, -32], [0.2, 0.015, -0.035, 0.02, -6, 4, 7], [0.34, 0, 0.012, -0.004, 2, -1, -1.5], [0.46, 0, 0, 0, 0, 0, 0]] },
  pistol: { len: 0.24, keys: [[0, 0.04, -0.26, 0.06, 26, -10, -18], [0.1, 0.008, -0.015, 0.008, -5, 2, 4], [0.17, 0, 0.008, 0, 1.5, -0.6, -1], [0.24, 0, 0, 0, 0, 0, 0]] }, // the handgun: up from the hip, quicker than the rifle
  // the sword comes over the right shoulder, its point still behind you, and goes back the same way
  blade: { len: 0.34, keys: [[0, 0.16, 0.42, 0.3, 95, 0, -20], [0.2, 0.01, 0.03, 0, 6, 0, -3], [0.34, 0, 0, 0, 0, 0, 0]] },
  sheathe: { len: 0.2, keys: [[0, 0, 0, 0, 0, 0, 0], [0.07, 0.02, 0.05, 0.02, 18, 0, -5], [0.2, 0.16, 0.42, 0.3, 95, 0, -20]] },
  grenade: { len: 0.3, keys: [[0, 0.04, -0.3, 0.05, 20, 0, -30], [0.16, 0, 0.02, 0, -6, 0, 6], [0.3, 0, 0, 0, 0, 0, 0]] },
  toss: { len: 0.32, gone: 0.09, keys: [[0, 0.02, 0.05, 0.1, 22, 0, -6], [0.09, -0.05, 0.05, -0.08, -13, 5, 4], [0.32, 0.02, -0.36, 0.06, 8, 0, 0]] },
};
// a shot: what it adds to the spring's speed (back, up) and turn (muzzle up, a little roll, its side by turns)
const KICK = { gun: { z: 0.85, y: 0.16, rx: 2.1, rz: 1.1 }, m24: { z: 2.2, y: 0.5, rx: 5.2, rz: 1.8 }, pistol: { z: 0.7, y: 0.25, rx: 2.6, rz: 1.4 } }, STIFF = 195, DAMP = 24;
const LAG = { most: 0.05, omega: 11 }, FAST = { from: 7, full: 16, x: -0.03, y: -0.045, z: 0.03, rx: -5, ry: 16, rz: 14 };
export function sample(m, t, out) {
  const k = m.keys; if (t >= m.len) return out.fill(0); let i = 0; while (i < k.length - 2 && t >= k[i + 1][0]) i++;
  let u = Math.min(1, Math.max(0, (t - k[i][0]) / (k[i + 1][0] - k[i][0]))); u = u * u * (3 - 2 * u);
  for (let j = 0; j < 6; j++) { const a = k[i][j + 1], v = a + (k[i + 1][j + 1] - a) * u; out[j] = j < 3 ? v : v * D; } return out;
}
export function makeMover() {
  const s = { shown: null, want: null, phase: null, t: 0, side: 1, quiet: 9, fast: 0, p: [0, 0, 0, 0, 0, 0], v: [0, 0, 0, 0, 0, 0], lag: [0, 0, 0], lv: [0, 0, 0] }, clip = [0, 0, 0, 0, 0, 0];
  const armed = k => !!MOVES[k] && k !== 'away' && k !== 'sheathe' && k !== 'toss';
  return {
    out: [0, 0, 0, 0, 0, 0], get phase() { return s.phase; }, get shown() { return s.shown; }, get let() { return s.phase === 'toss' && s.t >= MOVES.toss.gone; }, // let: the grenade has left the hand
    reset(kind = null) { s.shown = s.want = kind; s.phase = null; s.t = 0; s.p.fill(0); s.v.fill(0); s.lag.fill(0); s.lv.fill(0); s.fast = 0; s.quiet = 9; },
    shot(kind) { if (kind === 'grenade') { s.phase = 'toss'; s.t = 0; return; } const k = KICK[kind]; if (!k) return; if (s.phase) { s.phase = null; s.shown = s.want; } s.side = -s.side; s.quiet = 0; s.v[2] += k.z; s.v[1] += k.y; s.v[3] += k.rx; s.v[5] += k.rz * s.side; },
    // want: the weapon the rules say is in the hand. acc: the push you feel, in the view's frame (m/s^2). speed: m/s. steady: the eye is at a scope, or the hand is busy. Gives the weapon to draw
    step(dt, want, { acc = [0, 0, 0], speed = 0, steady = false, still = false, now = 0 } = {}) {
      if (want !== s.want) { const had = s.shown; s.want = want; if (still) { s.shown = want; s.phase = null; } else if (s.phase !== 'toss') { if (armed(had)) { if (s.phase !== 'away') { s.phase = 'away'; s.t = 0; } } else { s.shown = want; s.phase = armed(want) ? 'draw' : null; s.t = 0; } } }
      s.t += dt; s.quiet += dt;
      if (s.phase === 'away' && s.t >= MOVES[s.shown === 'blade' ? 'sheathe' : 'away'].len || s.phase === 'toss' && s.t >= MOVES.toss.len) { s.shown = s.want; s.t = 0; s.phase = armed(s.want) ? 'draw' : null; }
      if (s.phase === 'draw' && (!MOVES[s.shown] || s.t >= MOVES[s.shown].len)) s.phase = null;
      if (s.phase) sample(MOVES[s.phase === 'draw' ? s.shown : s.phase === 'away' && s.shown === 'blade' ? 'sheathe' : s.phase], s.t, clip); else clip.fill(0);
      const n = 4, h = Math.min(dt, 0.05) / n; for (let q = 0; q < n; q++) for (let j = 0; j < 6; j++) { s.v[j] += (-STIFF * s.p[j] - DAMP * s.v[j]) * h; s.p[j] += s.v[j] * h; }
      s.p[2] = Math.min(0.09, s.p[2]); s.p[3] = Math.min(0.24, s.p[3]);
      // it hangs back from a push: a kick off a wall, a landing, a rope's pull
      const w = LAG.omega, g = still ? 0 : steady ? 0.25 : 1; for (let j = 0; j < 3; j++) { const to = Math.max(-LAG.most, Math.min(LAG.most, -acc[j] * 0.0016)) * g; s.lv[j] += ((to - s.lag[j]) * w * w - 2 * 0.62 * w * s.lv[j]) * Math.min(dt, 0.03); s.lag[j] += s.lv[j] * Math.min(dt, 0.03); }
      const want1 = still || steady || s.phase || s.quiet < 0.8 ? 0 : Math.max(0, Math.min(1, (speed - FAST.from) / (FAST.full - FAST.from))); s.fast += (want1 - s.fast) * (1 - Math.exp(-dt * (want1 < s.fast ? 16 : 4)));
      const f = s.fast, b = still ? 0 : steady ? 0.2 : 1, o = this.out;
      o[0] = clip[0] + s.p[0] + s.lag[0] + FAST.x * f; o[1] = clip[1] + s.p[1] + s.lag[1] + FAST.y * f + Math.sin(now * 1.7) * 0.0032 * b; o[2] = clip[2] + s.p[2] + s.lag[2] + FAST.z * f;
      o[3] = clip[3] + s.p[3] + s.lag[1] * 1.6 + FAST.rx * D * f + Math.sin(now * 1.7 + 0.8) * 0.006 * b; o[4] = clip[4] + s.p[4] - s.lag[0] * 1.4 + FAST.ry * D * f; o[5] = clip[5] + s.p[5] - s.lag[0] * 1.8 + FAST.rz * D * f;
      return s.shown;
    },
  };
}
