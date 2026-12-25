// Magazines (constants.AMMO), in a world made with `ammo` (createWorld: the spare magazines a suit is issued; a world made without is endless, as every world was).
// A firearm fires from the magazine in it; each magazine keeps its own count. The command's `reload`, pressed, changes it for the fullest spare, in stages that are true in the rules (changeAt): the old
// magazine comes out, for a while the weapon has none (`no`), the new one goes home, and then the weapon fires again. Where no spare holds more than the one in the weapon, a press may be a tap
// (the fullest spare goes in all the same, when he lets go: relS) or the start of a hold (rounds move, and nothing is changed first). Pressed once, the old one goes back on the belt with what it holds; pressed again
// before it is out, it is dropped, which is quicker, and floats off with its rounds for anyone to take (W.mags, MAGS). An empty one is always dropped, and is nothing to the rules. A change stopped after the
// old one is out leaves the weapon without a magazine, and the next change starts from there. Held on after a change, rounds go one at a time (`top` seconds each) from the emptiest magazine into the
// fullest with room, until at most one is part full. A weapon with nothing in it starts its change by itself. A suit carries no more magazines of a weapon than it was issued (capOf):
// off a frozen body held with Grab (loose.js), or out of the air, it takes the fullest into a free place, or for its own emptiest spare, which is left behind.
import { W, emit, gauss } from './ctx.js';
import { AMMO, MAGS, EYE, V3 } from './constants.js';

export const AMMO_KINDS = ['gun', 'm24', 'pistol'];
export const ammoOn = w => w.ammo != null;
// the spares a suit is issued for a weapon, and the most magazines of it he ever carries (the one in the weapon too)
export const sparesOf = (w, kind) => Math.min(w.ammo, AMMO[kind].spares ?? w.ammo);
export const capOf = (w, kind) => 1 + sparesOf(w, kind);
// full magazines for every firearm in `carries`, and nothing for a weapon he does not carry
export function issueAmmo(s, carries, w = W) {
  if (!ammoOn(w)) return; s.am = {}; s.rl = 0; s.rlK = null; s.rlD = false; s.topT = 0; s.topping = false; s.relT = 0; s.relS = false; s.wasReload = false;
  for (const k of AMMO_KINDS) if (carries.includes(k)) s.am[k] = { in: AMMO[k].mag, sp: Array(sparesOf(w, k)).fill(AMMO[k].mag) };
}
const fullest = A => A.sp.reduce((b, n, i) => b < 0 || n > A.sp[b] ? i : b, -1);
export const roundsOf = (s, kind) => { const A = s.am && s.am[kind]; return A ? A.sp.reduce((a, b) => a + b, A.in) : 0; };
// a firearm with nothing left for it anywhere on him: false in an endless world
export const dryOf = (w, s, kind) => ammoOn(w) && !!AMMO[kind] && roundsOf(s, kind) === 0;
// is something he was issued used up: what the crate gives back (crate.missing)
export const ammoShort = (w, s, carries) => ammoOn(w) && AMMO_KINDS.some(k => carries.includes(k) && roundsOf(s, k) < AMMO[k].mag * capOf(w, k));
const canTop = (A, mag) => { const p = A.sp.filter(n => n < mag).length; return p > 1 || (p === 1 && A.in > 0 && A.in < mag); };
// one round from the emptiest spare into the weapon's magazine, or, that one full or empty, into the fullest spare with room
function topStep(A, mag) {
  let src = -1, dst = -1; A.sp.forEach((n, i) => { if (n < mag && (src < 0 || n < A.sp[src])) src = i; });
  if (A.in > 0 && A.in < mag) A.in++;
  else { A.sp.forEach((n, i) => { if (i !== src && n < mag && (dst < 0 || n > A.sp[dst])) dst = i; }); A.sp[dst]++; }
  if (--A.sp[src] === 0) A.sp.splice(src, 1);
}
// the stages of a change (AMMO's keep or drop), and how far into them a suit is: seconds since the start, or null when he is not changing. Read by the rules and by whoever draws it, on a mirror too
export const changePlan = (kind, drop) => AMMO[kind][drop ? 'drop' : 'keep'];
export const changeAt = s => s.rl > 0 && s.rlK ? changePlan(s.rlK, s.rlD).t - s.rl : null;
// the change: the fullest spare into the weapon, where it holds more than the one in it, or, asked for (`any`), whatever is in either: which one to have in is his to choose. An empty magazine, or none, is never kept; with none in the weapon the change starts where the old one is out
export function startReload(s, kind, any = false) {
  const A = s.am && s.am[kind]; if (!A || s.rl > 0) return false; const i = fullest(A); if (i < 0 || (A.sp[i] <= A.in && !(any && A.sp[i] > 0))) return false;
  A.nx = null; s.rlD = A.no ? !!A.let : A.in <= 0; const C = changePlan(kind, s.rlD); s.rl = C.t - (A.no ? C.out : 0); s.rlK = kind; emit('reload', { id: s.id, weapon: kind }); return true;
}
// pressed again before the old magazine is out: it will be dropped, not kept. The hand is as far through taking it out as it was
function dropInstead(s) {
  const A = s.am[s.rlK], K = changePlan(s.rlK, false), D = changePlan(s.rlK, true), at = K.t - s.rl; if (s.rlD || A.no || at >= K.out) return;
  s.rlD = true; s.rl = D.t - D.out * at / K.out;
}
// the old magazine leaves the weapon: onto the belt, or into the room (with rounds in it a thing anyone can take; an empty one is only told of, for whoever draws it)
function magOut(s, kind, A) {
  const n = A.in, left = !s.rlD ? -1 : n > 0 ? letGo(s, kind, n) : 0; if (!s.rlD && n > 0) { const i = fullest(A); if (i >= 0 && A.sp[i] <= n) A.nx = A.sp[i]; /* (a switch: the one just put on the belt is not the one that goes in) */ A.sp.push(n); A.sp.sort((a, b) => b - a); }
  A.in = 0; A.let = !!s.rlD; A.no = true; emit('magout', { id: s.id, weapon: kind, n, drop: s.rlD, l: left });
}
// the way a wrist throws one: ahead and to the left, hardly down, so its owner sees it go and can follow it. m/s on top of his own speed; into `out`, for the rules and for whoever draws an empty one
// where he looks: a hand on a wall leaves the body facing any way, and what he lets go has to float off where he sees it
const ahead = s => s.aim && s.aim.lengthSq() > 0.5 ? s.aim : s.fwd;
export function magThrow(s, out) { const f = ahead(s); out.crossVectors(s.up, f); const l = out.length(); if (l > 1e-3) out.multiplyScalar(0.5 / l); return out.addScaledVector(s.up, -0.1).addScaledVector(f, 0.86).multiplyScalar(MAGS.speed); }
function letGo(s, kind, n) {
  const vel = magThrow(s, V3()).add(s.vel); vel.x += gauss() * MAGS.scatter; vel.y += gauss() * MAGS.scatter; vel.z += gauss() * MAGS.scatter;
  const l = { id: ++W.magSeq, kind, n, pos: s.pos.clone().addScaledVector(s.up, EYE - 0.15).addScaledVector(ahead(s), 0.55), vel, from: s.id, t: W.time, until: W.time + MAGS.life };
  W.mags.push(l); while (W.mags.length > MAGS.max) W.mags.shift(); return l.id;
}
// may this weapon fire now, and one round less if it may. An endless world: always. Dry, it starts the change if there is a spare, and says so if there is none
export function spend(s, kind) {
  if (!ammoOn(W)) return true; const A = s.am && s.am[kind]; if (!A) return false;
  if (s.rl > 0 || s.topping) return false;
  if (A.in <= 0) { if (!startReload(s, kind)) { s.fireCd = Math.max(s.fireCd, 0.3); emit('dry', { id: s.id, weapon: kind }); } return false; }
  if (--A.in === 0) startReload(s, kind); return true;
}
// a soldier's tick of it (world.applyCommand): `held` is the command's reload. Another weapon in the hand, the hands put away or frozen arms stop a change, and it starts over
export function ammoStep(s, held, dt) {
  if (!s.am) return; const k = s.stowed ? null : s.hand, A = k && !s.fr.arms ? s.am[k] : null;
  if (s.rl > 0 && (!A || s.rlK !== k)) { s.rl = 0; s.rlK = null; s.rlD = false; }
  if (!A) { s.relT = 0; s.relS = false; s.topT = 0; s.topping = false; s.wasReload = held; return; }
  if (held && !s.wasReload) { s.relS = false; if (s.rl > 0) dropInstead(s); else s.relS = !startReload(s, k); } else if (A.in <= 0 && s.rl <= 0) startReload(s, k);
  if (!held && s.relS) { s.relS = false; if (s.relT <= AMMO.hold) startReload(s, k, true); }
  s.relT = held ? s.relT + dt : 0; s.wasReload = held; let top = false;
  if (s.rl > 0) {
    const C = changePlan(k, s.rlD), was = C.t - s.rl; s.rl -= dt; const at = C.t - s.rl;
    if (!A.no && was < C.out && at >= C.out) magOut(s, k, A);
    if (A.no && at >= C.in) { const j = A.nx == null ? -1 : A.sp.lastIndexOf(A.nx); A.in = A.sp.splice(j < 0 ? fullest(A) : j, 1)[0] || 0; A.nx = null; A.no = false; emit('magin', { id: s.id, weapon: k, n: A.in }); }
    if (s.rl <= 0) { s.rl = 0; s.rlK = null; s.rlD = false; emit('loaded', { id: s.id, weapon: k, n: A.in }); }
  }
  else if (held && s.relT > AMMO.hold && canTop(A, AMMO[k].mag)) { top = true; s.topT += dt; if (s.topT >= AMMO[k].top) { s.topT = 0; topStep(A, AMMO[k].mag); emit('top', { id: s.id, weapon: k }); } }
  if (!top) s.topT = 0; s.topping = top;
}
// a firearm changes hands (loose.js): the rounds in it go with it. unload: off the one who had it; loadedTo: to the one who has it now
export function unload(o, kind) { const A = o.am && o.am[kind]; if (!A) return 0; const n = A.in; A.in = 0; A.no = false; return n; }
export function loadedTo(s, kind, n, w = W) { if (!ammoOn(w) || !AMMO[kind]) return; if (!s.am) { s.am = {}; s.rl = 0; s.rlK = null; s.rlD = false; s.topT = 0; s.topping = false; s.relT = 0; s.relS = false; s.wasReload = false; } const A = s.am[kind] || (s.am[kind] = { in: 0, sp: [] }); if (A.in > 0) A.sp.push(A.in); A.in = n || 0; A.no = false; }
// where a magazine of `n` rounds would go on s: -1 a free place, else the index of his emptiest spare, which it is better than; null: he has no use for it
function magPlace(s, kind, n, w) {
  const A = s.am && s.am[kind]; if (!A || n <= 0) return null; if ((A.in > 0 ? 1 : 0) + A.sp.length < capOf(w, kind)) return -1;
  let e = -1; A.sp.forEach((m, i) => { if (e < 0 || m < A.sp[e]) e = i; }); return e >= 0 && A.sp[e] < n ? e : null;
}
// it goes there; returns the rounds in the one he gave for it, 0 none
function putMag(s, kind, n, place) { const A = s.am[kind], back = place >= 0 ? A.sp.splice(place, 1)[0] : 0; A.sp.push(n); A.sp.sort((a, b) => b - a); return back; }
// would s take a magazine off o, for a firearm in `has` (what s carries): the body's fullest, into a free place or for his emptiest spare. Returns { kind, n, give } or null
export function magOffer(s, o, has, w = W) {
  if (!ammoOn(w) || !o.am || !s.am) return null;
  for (const k of AMMO_KINDS) {
    const B = o.am[k]; if (!s.am[k] || !B || !has.includes(k)) continue;
    const j = fullest(B), n = Math.max(B.in, j < 0 ? 0 : B.sp[j]), give = magPlace(s, k, n, w); if (give != null) return { kind: k, n, give };
  }
  return null;
}
export function takeMag(s, o, has) {
  const m = magOffer(s, o, has); if (!m) return null; const B = o.am[m.kind];
  if (B.in === m.n) B.in = 0; else B.sp.splice(B.sp.indexOf(m.n), 1);
  const back = putMag(s, m.kind, m.n, m.give); if (back > 0) B.sp.push(back); return m;
}
// the nearest magazine floating within `range` of s that he can use, or null. His own hands busy with a change take none, and the one who dropped it not before MAGS.mine
export function magNear(s, range, has, w = W) {
  if (!ammoOn(w) || !w.mags || !w.mags.length || s.rl > 0) return null; let best = null, bd = range * range;
  for (const l of w.mags) { if (!has.includes(l.kind) || (l.from === s.id && w.time - l.t < MAGS.mine)) continue; const d = l.pos.distanceToSquared(s.pos); if (d <= bd && magPlace(s, l.kind, l.n, w) != null) { bd = d; best = l; } }
  return best;
}
// he takes it: the one he gives for it floats on in its place
export function catchMag(s, l) {
  const n = l.n, back = putMag(s, l.kind, n, magPlace(s, l.kind, n, W)); if (back > 0) { l.n = back; l.from = s.id; l.t = W.time; } else W.mags.splice(W.mags.indexOf(l), 1); return n;
}
