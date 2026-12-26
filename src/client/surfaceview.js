// Your up is the surface you are on: the view turns until the wall, ceiling, star or tower you hold is your floor, and stays that way when you let go. No DOM and no renderer: node --test runs it against
// the real rules (test/surfaceview.test.mjs). main.js gives it the body's turn (q, whose Y is your up), the look's pitch and what you touch, once a frame; it writes both back.
// What it copies: one press that lines you up with the floor (Dead Space 2, Shattered Horizon), a view that follows so you need not (Super Mario Galaxy), a turn of the up held to so many degrees a second.
import { Quaternion, Vector3 } from 'three';

/* turn: the fastest the view turns by itself (degrees a second), acc: the fastest it gathers that and gives it back (a second, a second), jerk: the fastest that push itself comes and goes (a second, a second, a second), which is what the
   stomach feels; level: the same for the way back you ask for, and its push also stops a turn when you aim; tight: how closely it keeps to a way up that moves; calm: with the Motion setting off.
   dwell: how long a surface must be yours before the view answers (a kick through a wall is over sooner). A new way up is believed once it has lasted `sure` seconds, or where there is gravity, and so houses with ledges, `over` metres of climbing (`late` seconds at most): two walls
   of a corner taking turns and a ledge you climb over leave the view alone. Believed, it is followed as it turns, until it has kept still for `rest` seconds. slack: less than this is no new way up;
   corner: more than this in one frame is another surface; air: how long after the last footing a room with gravity turns you upright. aim: what a degree of the look moved costs beside a degree of roll, when a landing chooses how to turn */
export const SV = { turn: 140, acc: 450, jerk: 8000, level: 240, levelAcc: 800, levelJerk: 14000, tight: 20, calm: 0.6, dwell: 0.12, corner: 20, sure: 0.18, over: 3.8, late: 0.5, slack: 0.5, rest: 0.25, air: 0.25, aim: 4, levelAim: 8, still: 0.35, low: -1.9, high: 1.45,
  lift: { from: -0.85, to: -0.6, wait: 0.35, rate: 0.9 }, tap: 320 };
const RAD = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _f = new Vector3(), _u = new Vector3(), _q = new Quaternion(), _p = new Quaternion(), _e = new Quaternion(), _d = new Quaternion(), _t = new Quaternion(), _s = new Vector3();

/* q, p: what was written last, so a look since then is seen as what it is. to, tp: where the view is going. w, a: how the picture turns now, an angular velocity, and how that changes; pr, pa: the same for the pitch handed over (x only). up: the way up it goes by. on: turning. landed: this hold's landing has been answered.
   lift: a landing face-on, and the look not moved since */
export const newSurfaceView = () => ({ q: new Quaternion(), p: 0, to: new Quaternion(), tp: 0, fresh: true, chase: false, restT: 0, w: new Vector3(), a: new Vector3(), pr: new Vector3(), pa: new Vector3(), on: false, fast: false, up: new Vector3(0, 1, 0), touchT: 0, airT: 0, jumpT: 0, cand: new Vector3(), stillT: 0, landed: false, lift: false, level: false, rate: 0 });
const stop = S => { for (const v of [S.w, S.a, S.pr, S.pa]) v.set(0, 0, 0); };
export function resetSurfaceView(S) { S.fresh = true; S.on = S.landed = S.lift = S.level = S.fast = S.chase = false; stop(S); S.touchT = S.airT = S.jumpT = S.stillT = S.rate = 0; }

const camera = (out, q, p) => out.copy(q).multiply(_p.setFromAxisAngle(X, p));
const angleOf = q => 2 * Math.atan2(Math.hypot(q.x, q.y, q.z), Math.abs(q.w));
// a unit a turned onto a unit b the shortest way; from one way to its opposite there is no shortest, and it goes over the axis given
function between(out, a, b, over) { const d = a.dot(b); if (d < -0.9999) return out.setFromAxisAngle(_c.copy(over).addScaledVector(a, -over.dot(a)).normalize(), Math.PI); return out.setFromUnitVectors(a, b); }

/* a turn as a train starts and stops: x is what is left to turn, w its speed, a its push. The speed wanted falls with what is left, the push wanted falls with the speed still missing, and the push itself only changes so fast.
   In small steps of its own, so it is the same turn at any frame rate; all three carry over from frame to frame, so a way up that moves bends the turn and never starts it again. Returns, in m, how far this frame turns */
const ramp = (m, k, most) => m < most / k / k ? k * m : Math.sqrt(2 * most * (m - most / k / k / 2)); // (straight near the end, then what a steady push can still stop)
const cut = (v, most) => { const l = v.length(); return l > most ? v.multiplyScalar(most / l) : v; }, size = (v, to) => { const l = v.length(); return l > 1e-12 ? v.multiplyScalar(to(l) / l) : v; };
function ease(m, x, w, a, most, acc, jerk, busy, dt) {
  const n = Math.max(1, Math.ceil(dt * 240 - 1e-6)), h = dt / n, g = SV.tight * 1.5, k = SV.tight / 2.25; m.set(0, 0, 0);
  for (let i = 0; i < n; i++) {
    if (busy) _s.set(0, 0, 0); else size(_s.copy(x).sub(m).addScaledVector(w, -0.75 / SV.tight), l => Math.min(most, ramp(l, k, acc)));
    size(_s.sub(w), l => Math.min(acc, ramp(l, g / 2, jerk * 0.7))); a.addScaledVector(cut(_s.sub(a).multiplyScalar(2 * g), jerk), h); w.addScaledVector(a, h); m.addScaledVector(w, h); }
  return m;
}

/* a landing: of all the ways to stand on n, the one that moves the picture least. Roll makes people sick first, so it is what is saved, but the spot you look at is worth more still (SV.aim): flying at a wall costs
   nothing at all (you look down at your new floor, the top of the screen is the way on), and past a wall it is one roll about the crosshair. Writes S.to and S.tp */
function land(S, q, p, n, low, high) {
  const aim = low > SV.low ? SV.levelAim : SV.aim; camera(_q, q, p); const look = _f.set(0, 0, -1).applyQuaternion(_q), inv = _q.clone().invert();
  _u.set(0, 1, 0).applyQuaternion(q); between(_d, _u, n, _a.set(1, 0, 0).applyQuaternion(q)); const base = _d.clone().multiply(q); let best = Infinity, bs = 0, bp = 0;
  const cost = psi => { _t.setFromAxisAngle(Y, psi).premultiply(base); _b.copy(look).applyQuaternion(_e.copy(_t).invert()); const tp = clamp(Math.atan2(_b.y, -_b.z), low, high); // (the pitch that brings this one nearest to the spot looked at)
    camera(_e, _t, tp); _b.set(0, 0, -1).applyQuaternion(_e); const off = Math.acos(clamp(_b.dot(look), -1, 1)), all = angleOf(_e.multiply(inv)), c = all * all + (aim * aim - 1) * off * off; if (c < best - 1e-9) { best = c; bs = psi; bp = tp; } };
  for (let i = 0; i < 72; i++) cost(i * 5 * RAD); for (let step = 2.5; step > 0.02; step /= 2) { const at = bs; cost(at - step * RAD); cost(at + step * RAD); }
  S.to.setFromAxisAngle(Y, bs).premultiply(base).normalize(); S.tp = bp;
}

// the way back: level with the surface you are on, or with the room. The next frames turn there
export function levelView(S) { S.level = true; S.lift = false; }

/* one frame. on: the setting (off: only the way back works). q, pitch: the view, the look already in it. contact: its n, or null. crawling: hands or feet are taking you along it, at speed. busy: aiming, a shot, a cut, anything the
   view must not move under. gravity: the room has an up of its own, for whoever holds nothing. footing: under gravity, what is stood on. ahead: how much of forward the keys ask for. Returns the pitch; q is written over */
export function stepSurfaceView(S, { on, q, pitch, n = null, crawling = false, speed = 0, busy = false, gravity = false, footing = 0.7, ahead = 0, motion = true, dt }) {
  if (S.fresh) { S.q.copy(q); S.to.copy(q); S.p = S.tp = pitch; S.up.set(0, 1, 0).applyQuaternion(q); S.fresh = false; }
  // the look since the last frame is the player's, and it goes into where the view is going as it went into the view. A turn no look can make (a new body, a room faced) starts all over
  _d.copy(S.q).invert().multiply(q); const dp = pitch - S.p; let looked = angleOf(_d) + Math.abs(dp);
  if (angleOf(_d) > 1e-6) { if (Math.hypot(_d.x, _d.z) > 0.02) { S.to.copy(q); S.tp = pitch; stop(S); S.on = S.landed = S.lift = false; looked = 0; } else S.to.multiply(_d).normalize(); }
  S.tp = clamp(S.tp + dp, SV.low, SV.high); S.stillT = looked > 1e-4 ? 0 : S.stillT + dt; if (Math.abs(dp) > 0.004) S.lift = false;
  // what up is now: the surface held; under gravity what is stood on is level, and so is nothing at all, a moment after the last hold
  let up = null; const settled = n && S.touchT >= SV.dwell;
  if (n) { S.touchT += dt; S.airT = 0; if (on && settled) up = gravity && n.y >= footing ? Y : n; } else { S.touchT = 0; S.landed = false; S.airT += dt; if (on && gravity && S.airT >= SV.air) up = Y; }
  if (S.level) { S.level = false; const by = on && n ? (gravity && n.y >= footing ? Y : n) : Y; land(S, q, pitch, _c.copy(by).clone(), -1.45, SV.high); if (on && n && S.tp < -0.2) S.tp = -0.2; S.up.copy(by); S.landed = true; S.on = true; S.fast = true; S.lift = false; }
  else if (up) {
    _u.set(0, 1, 0).applyQuaternion(S.to); const off = _u.angleTo(up);
    if (off > 1e-4) {
      const from = S.up.angleTo(up) / RAD, another = S.landed && n && (from > SV.corner || !S.chase && from > SV.slack); if (another && gravity && S.cand.angleTo(up) > SV.corner * RAD) { S.cand.copy(up); S.jumpT = 0; } S.jumpT = another ? S.jumpT + dt : 0; // (the round of a ledge is no surface: under gravity the count begins again with every new way)
      if (another && from > SV.corner) S.chase = false;
      if (!another || S.jumpT >= (gravity ? Math.max(SV.sure, Math.min(SV.late, SV.over / Math.max(speed, 0.1))) : SV.sure)) {
        if (!crawling && (!S.landed || another) && off > 0.02) { land(S, q, pitch, up.clone(), SV.low, SV.high); S.lift = !!n && S.tp < SV.lift.from; S.fast = false; }
        else S.to.premultiply(between(_e, _u, up, _a.set(1, 0, 0).applyQuaternion(S.to))).normalize(); // (hands going round an edge: the whole view goes round with them)
        if (another) S.chase = true; S.restT = S.up.angleTo(up) > 1e-3 ? 0 : S.restT + dt; S.up.copy(up); S.jumpT = 0; S.on = true; S.landed = !!n; }
    } else { S.jumpT = 0; S.landed = !!n; if ((S.restT += dt) > SV.rest) S.chase = false; }
  }
  const turning = _u.set(0, 1, 0).applyQuaternion(q).angleTo(S.up) > 0.02; // (a landing first, then the look; round an edge the two go together, for they turn opposite ways and the picture moves less)
  // you landed looking straight into your new floor, and now you go along it: the look comes up, slowly, to where you are going, unless you have looked somewhere yourself
  if (S.lift && on && motion && !busy && n && (!turning || S.chase) && ahead > 0.5 && S.stillT > SV.lift.wait) { S.tp = Math.min(SV.lift.to, S.tp + SV.lift.rate * dt); S.on = true; if (S.tp >= SV.lift.to) S.lift = false; }
  // the turn itself (ease): never above SV.turn, held still under an aim. The picture turns the shortest way there; meanwhile the pitch is handed over, which is not seen (the body turns
  // one way under the look and the pitch the other)
  S.rate = 0; let out = pitch;
  if (S.on) {
    camera(_q, q, pitch); camera(_e, S.to, S.tp).multiply(_t.copy(_q).invert()); if (_e.w < 0) _e.set(-_e.x, -_e.y, -_e.z, -_e.w);
    const calm = (motion ? 1 : SV.calm) * RAD, quick = S.fast || busy, most = (S.fast ? SV.level : SV.turn) * calm, acc = (quick ? SV.levelAcc : SV.acc) * calm, jerk = (quick ? SV.levelJerk : SV.jerk) * calm, cam = angleOf(_e), lean = S.tp - pitch;
    _a.set(_e.x, _e.y, _e.z); if (cam > 1e-7) _a.setLength(cam); else _a.set(0, 0, 0); ease(_b, _a, S.w, S.a, most, acc, jerk, busy, dt); out = pitch + ease(_c, _a.set(lean, 0, 0), S.pr, S.pa, most, acc, jerk, busy, dt).x;
    const w = _b.length(); if (w > 1e-9) _q.premultiply(_t.setFromAxisAngle(_b.divideScalar(w), w)); S.rate = S.w.length() / RAD;
    if (!busy && cam < 1e-3 && Math.abs(lean) < 1e-3 && S.w.length() < 0.01) { S.on = S.fast = false; stop(S); } // (what is left is less than a pixel: a jump onto it would be a jerk)
    q.copy(_q).multiply(_p.setFromAxisAngle(X, -out)).normalize();
  }
  S.q.copy(q); S.p = out; return out;
}

/* the way the move keys go on a surface, so that it is always the way the picture shows: W is up the floor the view stands on, or is turning to stand on, never "where you look", which says nothing when you look into the wall.
   Written as an aim for the rules (crawlAxes): along the surface, W. Returns how much of the way sideways to send: 1, and 0 while the
   view is still more than a quarter turn from standing there, when the screen's right would take you left (the rules take right from the body's own right) */
export function surfaceWay(S, q, n, out) {
  _u.set(0, 1, 0).applyQuaternion(S.to); between(_e, _u, n, _a.set(1, 0, 0).applyQuaternion(S.to)).multiply(S.to);
  out.set(0, 0, -1).applyQuaternion(_e); _a.set(1, 0, 0).applyQuaternion(_e); _b.crossVectors(out, n); if (_b.dot(_c.set(1, 0, 0).applyQuaternion(q)) < 0) _b.negate(); return _b.dot(_a) < 0 ? 0 : 1;
}

/* the same keys with a view that stays level (Feet down off, a room with gravity): W is where you look, and up the wall you face, as the rules have it (crawlAxes). But hands that go from one surface on to the next with the keys held carry on round the
   corner: up a wall, out under its ledge, up over it. Where you look says nothing there (under the ledge it says back into the wall, and you hung there). The look has its say again once it has turned WAY.look, or says the same.
   keep: with the wall as the floor (wallview.js) the view stays as it is past a ledge, and on the ledge's top and underside ahead says nothing: the way he was going goes on there too, until he looks elsewhere.
   C: from newClimbWay, look: a unit way, n: the surface, or null when nothing is held or no key is down. Writes the way of W along the surface; false when the rules are to be left to it */
export const WAY = { corner: 20, look: 45, same: 0.9, face: 0.3 };
export const newClimbWay = () => ({ on: false, carry: false, n: new Vector3(), w: new Vector3(), at: new Vector3() });
export function climbWay(C, n, look, q, out, keep = false) {
  if (!n) { C.on = C.carry = false; return false; }
  _c.copy(look).addScaledVector(n, -look.dot(n)); if (keep && _c.length() >= WAY.face) C.at.copy(look);
  else if (keep && C.on && C.at.angleTo(look) < WAY.look * RAD) { between(_e, C.n, n, C.w); C.w.applyQuaternion(_e); C.w.addScaledVector(n, -C.w.dot(n)).normalize(); C.n.copy(n); C.carry = true; out.copy(C.w); return true; }
  if (_c.length() < WAY.face) { _a.set(1, 0, 0).applyQuaternion(q); _c.crossVectors(_a, look); _c.addScaledVector(n, -_c.dot(n)); } // (face on, the top of the screen)
  const plain = _c.length() > 1e-3; if (plain) _c.normalize();
  if (C.on && C.n.angleTo(n) > WAY.corner * RAD) { between(_e, C.n, n, C.w); C.w.applyQuaternion(_e); C.carry = true; C.at.copy(look); }
  if (C.carry) { C.w.addScaledVector(n, -C.w.dot(n)); if (C.w.length() < 0.1 || C.at.angleTo(look) > WAY.look * RAD || plain && _c.dot(C.w.normalize()) > WAY.same) C.carry = false; }
  if (!C.carry) { if (!plain) { C.on = false; return false; } C.w.copy(_c); }
  C.on = true; C.n.copy(n); out.copy(C.w); return C.carry;
}

// two quick presses of one control, and nothing else asked of it: true on the second
export function doubleTap(T, now, gap = SV.tap) { const two = now - T.at < gap; T.at = two ? -1e9 : now; return two; }
// Where there is gravity the view is the player's own and nobody else's: its up is the world's up, and Feet down turns nothing there (the owner, 2026-12-26: a wall that turned the view made him dizzy).
export const surfaceTurns = (setting, gravity) => !!setting && !gravity;
// the shake a bump gives the view, by its speed: none where there is gravity, where walking into a wall and every landing is a bump
export const bumpShake = (speed, gravity) => gravity ? 0 : Math.min(0.6, speed / 12);
