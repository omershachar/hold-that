// The kick, on the whole body: he draws up (the knee, or both, to the chest, the back rounding over them), then opens all at once: the hips drive through, the trunk throws back the other way, the arms go out against it,
// the leg lands straight, stays a moment, and everything folds home. The wind-up is the rules' (s.windup, 'kick' and 'kick2'), so what you see coming is what lands; the rest runs from the 'kick' event (s.fxK)
export const KICK_POSE = { stay: 0.12, home: [0.38, 0.55], pre: 0.14, hold: 0.62, lean: [[0.12, 0.72], [-0.25, 1.2]], crunch: [0.3, 0.75], hip: 0.5, leg: 0.84, sole: 0.1, chest: 0.17 };
const sm = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
/* into out: k, how much of the body the kick has; ch, drawn up; ex, thrown out; both: 1 with two feet. tick: the rules' clock, with the fraction of the tick this frame is past it. Null: he is not kicking.
   s.fxK: { t (ms), feet, dir, pre: a kick with no wind-up in the rules, a push off somebody: it draws up as it goes } */
export function kickPose(s, now, tick, out) {
  const W = s.windup, K = KICK_POSE, up = u => { out.ex = sm((u - K.hold) / (1 - K.hold)); out.k = sm(u / 0.42); out.ch = sm(u / 0.5) * (1 - out.ex); };
  if (W && (W.act === 'kick' || W.act === 'kick2')) { out.both = W.act === 'kick2' ? 1 : 0; out.dir = W.dir; out.live = true; up((tick - W.t0) / Math.max(1, W.t - W.t0)); return out; }
  const f = s.fxK; if (!f) return null; let e = (now - f.t) / 1000; out.both = f.feet === 2 ? 1 : 0; out.dir = f.dir; out.live = false;
  if (f.pre) { if (e < K.pre) { up(e / K.pre); return out; } e -= K.pre; }
  if (e < K.stay) { out.k = out.ex = 1; out.ch = 0; return out; }
  const r = (e - K.stay) / K.home[out.both]; if (r >= 1) { s.fxK = null; return null; }
  out.ex = 1 - sm(r * 1.7); out.k = 1 - sm((r - 0.25) / 0.75); out.ch = 0.55 * Math.sin(Math.PI * Math.min(1, r * 1.2)); return out;
}
// how far the body goes in behind the leg (m, along the kick) and how long the leg is (m), so that the sole is on his suit and not short of it or in it. d: metres from middle to middle along the kick; null, nobody there
export function kickReach(d, both, out) {
  const K = KICK_POSE, own = both ? 0.36 : 0.22; if (d == null) { out.go = own; out.leg = K.leg; return out; }
  const gap = d - K.chest - K.sole; out.go = Math.max(-0.3, Math.min(0.55, gap - K.leg)); out.leg = Math.max(0.5, Math.min(K.leg, gap - out.go)); return out;
}
