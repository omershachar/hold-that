// Magazines (constants.AMMO), in a world made with `ammo` (createWorld: the spare magazines a suit is issued; a world made without is endless, as every world was).
// A firearm fires from the magazine in it; each magazine keeps its own count. The command's `reload`, pressed, puts the fullest spare in (`swap` seconds) and the one that came
// out goes back on the belt with what it holds; held on after that, rounds go one at a time (`top` seconds each) from the emptiest magazine into the fullest with room, until at
// most one is part full. The last round out starts the change by itself. An empty magazine is let go. A suit carries no more magazines of a weapon than it was issued (capOf):
// off a frozen body held with Grab (loose.js) it takes the body's fullest into a free place, or for its own emptiest spare, which stays on the body.
import { W, emit } from './ctx.js';
import { AMMO } from './constants.js';

export const AMMO_KINDS = ['gun', 'm24'];
export const ammoOn = w => w.ammo != null;
// the spares a suit is issued for a weapon, and the most magazines of it he ever carries (the one in the weapon too)
export const sparesOf = (w, kind) => Math.min(w.ammo, AMMO[kind].spares ?? w.ammo);
export const capOf = (w, kind) => 1 + sparesOf(w, kind);
export const magOf = kind => AMMO[kind].mag;
// full magazines for every firearm in `carries`, and nothing for a weapon he does not carry
export function issueAmmo(s, carries, w = W) {
  if (!ammoOn(w)) return; s.am = {}; s.rl = 0; s.rlK = null; s.topT = 0; s.topping = false; s.relT = 0; s.wasReload = false;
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
// the change: the fullest spare into the weapon, where it holds more than the one in it
export function startReload(s, kind) {
  const A = s.am && s.am[kind]; if (!A || s.rl > 0) return false; const i = fullest(A); if (i < 0 || A.sp[i] <= A.in) return false;
  s.rl = AMMO[kind].swap; s.rlK = kind; emit('reload', { id: s.id, weapon: kind }); return true;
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
  if (s.rl > 0 && (!A || s.rlK !== k)) { s.rl = 0; s.rlK = null; }
  if (!A) { s.relT = 0; s.topT = 0; s.topping = false; s.wasReload = held; return; }
  if (held && !s.wasReload) startReload(s, k);
  s.relT = held ? s.relT + dt : 0; s.wasReload = held; let top = false;
  if (s.rl > 0) { s.rl -= dt; if (s.rl <= 0) { s.rl = 0; s.rlK = null; const n = A.sp.splice(fullest(A), 1)[0]; if (A.in > 0) A.sp.push(A.in); A.in = n; A.sp.sort((a, b) => b - a); emit('loaded', { id: s.id, weapon: k, n }); } }
  else if (held && s.relT > AMMO.hold && canTop(A, AMMO[k].mag)) { top = true; s.topT += dt; if (s.topT >= AMMO[k].top) { s.topT = 0; topStep(A, AMMO[k].mag); emit('top', { id: s.id, weapon: k }); } }
  if (!top) s.topT = 0; s.topping = top;
}
// a firearm changes hands (loose.js): the rounds in it go with it. unload: off the one who had it; loadedTo: to the one who has it now
export function unload(o, kind) { const A = o.am && o.am[kind]; if (!A) return 0; const n = A.in; A.in = 0; return n; }
export function loadedTo(s, kind, n, w = W) { if (!ammoOn(w) || !AMMO[kind]) return; if (!s.am) { s.am = {}; s.rl = 0; s.rlK = null; s.topT = 0; s.topping = false; s.relT = 0; s.wasReload = false; } const A = s.am[kind] || (s.am[kind] = { in: 0, sp: [] }); if (A.in > 0) A.sp.push(A.in); A.in = n || 0; }
// would s take a magazine off o, for a firearm in `has` (what s carries): the body's fullest, into a free place or for his emptiest spare. Returns { kind, n, give } or null
export function magOffer(s, o, has, w = W) {
  if (!ammoOn(w) || !o.am || !s.am) return null;
  for (const k of AMMO_KINDS) {
    const A = s.am[k], B = o.am[k]; if (!A || !B || !has.includes(k)) continue;
    const j = fullest(B), n = Math.max(B.in, j < 0 ? 0 : B.sp[j]); if (n <= 0) continue;
    if ((A.in > 0 ? 1 : 0) + A.sp.length < capOf(w, k)) return { kind: k, n, give: -1 };
    let e = -1; A.sp.forEach((m, i) => { if (e < 0 || m < A.sp[e]) e = i; });
    if (e >= 0 && A.sp[e] < n) return { kind: k, n, give: e };
  }
  return null;
}
export function takeMag(s, o, has) {
  const m = magOffer(s, o, has); if (!m) return null; const A = s.am[m.kind], B = o.am[m.kind];
  if (B.in === m.n) B.in = 0; else B.sp.splice(B.sp.indexOf(m.n), 1);
  if (m.give >= 0) { const back = A.sp.splice(m.give, 1)[0]; if (back > 0) B.sp.push(back); }
  A.sp.push(m.n); A.sp.sort((a, b) => b - a); if (A.in === 0 && s.hand === m.kind && !s.stowed) startReload(s, m.kind);
  return m;
}
