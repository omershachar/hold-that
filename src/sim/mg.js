// The machine gun (constants.MG, battles.HULL.guns): an emplacement a soldier takes with the action (the command's `use`) and leaves with it, fires with the trigger until he leaves, pushes off or is put Out,
// and whose crate refills his grenades. A pilot who holds Grab on a fresh press beside it is on it too, for as long as he holds. A world has guns only on a map whose data places some: every other world has no `guns` at all.
import { W, emit } from './ctx.js';
import { V3, MG, FIRE_RATE, gunGap, owed, dsin, dcos } from './constants.js';
import { fireRay, castShot, spreadDir, lowerGuard, hitR } from './combat.js';
import { releaseLine } from './line.js';
import { grenadesOf } from './weapons.js';

const _a = V3(), _h = V3(), _d = V3(), _o = V3(), _f = V3();
// would a shot from this gun along `dir` (unit) land on one of the gunner's own side, or might it: a bot holds its burst then (mind/hands.js). The line itself, and any of his side within MG.bot.clear degrees of it
// as far as the line goes before the ship stops it, or MG.bot.range where a body does (a shot that misses him flies on): the gun's spread is what puts a shot on a friend who is only near the line
export function gunOnFriend(s, g, dir) {
  const c = castShot(s, g.muzzle, _f.copy(dir)); if (c.hit && c.hit.army === s.army) return true; const far = c.hit ? Math.max(c.t, MG.bot.range) : c.t, a = MG.bot.clear * Math.PI / 180, k = dsin(a) / dcos(a);
  for (const m of s.army.soldiers) { if (m === s || m.dormant) continue; const along = _o.subVectors(m.pos, g.muzzle).dot(dir); if (along <= 0 || along > far + hitR(W, m)) continue; const r = hitR(W, m) + along * k; if (_o.lengthSq() - along * along < r * r) return true; }
  return false;
}
// a map's guns as the world holds them: where it stands and which way is up off its deck, the way it points (`aim`, a unit vector), where its gunner sits (behind it: the seat goes round the mount as the gun turns)
// and its muzzle is (the top of the mount, which does not move), who is on it (a soldier's id, or null), its heat (0 to 1), the seconds of a jam left, and the seconds to its next shot. A new gun points level
export const makeGuns = list => list.map(({ pos, up }, id) => { const p = V3().fromArray(pos), u = V3().fromArray(up).normalize();
  const g = { id, pos: p, up: u, aim: V3(), seat: p.clone().addScaledVector(u, MG.seat), muzzle: p.clone().addScaledVector(u, MG.muzzle), by: null, heat: 0, jam: 0, cd: 0 };
  aimGun(g, _h.set(u.y, u.z, u.x).addScaledVector(u, -u.dot(_h))); return g; });
/* turn a gun to an aim (any length; none at all leaves it as it is): all the way round its up, straight up, and down to MG.low, where one that points lower is brought up the way it was heading.
   The seat is MG.back behind the mount, opposite the way the gun points across its deck; an aim within MG.plumb of straight up or down has no such way, and the seat stays where it was.
   It reads no world: a mirror turns its guns with it from a snapshot. Returns the gun's aim */
export function aimGun(g, aim) {
  const out = g.aim; if (_h.copy(aim).lengthSq() < 1e-12) return out; out.copy(_h.normalize()); const d = out.dot(g.up);
  _h.addScaledVector(g.up, -d); if (_h.lengthSq() < MG.plumb * MG.plumb) { if (d >= MG.low) return out; _h.copy(g.pos).addScaledVector(g.up, MG.seat).sub(g.seat); if (_h.lengthSq() < 1e-12) return out.copy(g.up); }
  _h.normalize(); if (d < MG.low) out.copy(_h).multiplyScalar(Math.sqrt(1 - MG.low * MG.low)).addScaledVector(g.up, MG.low);
  g.seat.copy(g.pos).addScaledVector(g.up, MG.seat).addScaledVector(_h, -MG.back); return out;
}
// can this soldier take a gun: hands that work and are free. Frozen legs do not matter at a gun
export const canMount = s => !s.full && !s.fr.arms && !s.carry && !s.hold && !s.heldBy && !s.block && !s.zombie && s.mount == null;
// the free gun within reach of a soldier in world `w`, or null (a world with no guns has none)
export function gunInReach(w, s) { for (const g of w.guns || []) if (g.by == null && s.pos.distanceTo(g.seat) <= MG.reach) return g; return null; }
const sit = (s, g) => { s.pos.copy(g.seat); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = true; };
// latched: taken with the action, so he stays on it with no button held
export function mount(s, g, latched) {
  for (const l of [s.line2, s.line]) if (l) releaseLine(s, false, l);
  lowerGuard(s); s.arc = null; s.windT = -1; s.cutT = -1; s.cutAim = null; s.absorb = null; s.run = null; s.swing = null; s.crawl = null; s.kickBuf = null; s.charge = 0; s.mount = g.id; s.latched = latched; g.by = s.id; sit(s, g);
  emit('mount', { id: s.id, gun: g.id });
  // the crate: up to what his own loadout issues, and not again for a while
  const n = grenadesOf(W, s) - s.grenades; if (n > 0 && !(W.time < s.crateT)) { s.grenades += n; s.crateT = W.time + MG.crate; emit('resupply', { id: s.id, gun: g.id, n }); }
}
export function dismount(s, why) {
  const g = W.guns[s.mount]; s.mount = null; s.latched = false; if (g && g.by === s.id) g.by = null; if (why !== 'push') s.grab = false;
  emit('dismount', { id: s.id, gun: g ? g.id : -1, why });
}
// a gunner who is Out (frozen whole, or in the arms) is off the gun where he is
export function gunCheck(s) { if (s.full || s.fr.arms) dismount(s, 'out'); }
/* a soldier's command at a gun, before anything else it asks for. True: he is seated and the command has been used: the trigger was the gun's, and nothing else of his is done.
   False: he is not on a gun (or has just left one), and the command goes on as any other. The action (`use`) takes the gun in reach and leaves the one he is on, for anyone, a bot too.
   `piloted`: a pilot's fresh press of Grab takes it as well, and letting Grab go leaves a gun taken that way. The command's `use` is used up here either way */
export function gunSeat(s, c, piloted, dt) {
  const use = !!c.use; c.use = false;
  if (s.mount == null) { if (!((use || (piloted && c.grab && !s.wasGrab)) && canMount(s))) return false; const g = gunInReach(W, s); if (!g) return false; mount(s, g, use); }
  else if (use || (!s.latched && !c.grab)) { dismount(s, 'let go'); return false; }
  else if (c.push) { dismount(s, 'push'); return false; }
  // the gun goes where he looks every tick, fired or not, and he goes round behind it. Nothing but what is in the line stops the shot (combat.fireRay: the ship, a star, a body that is not his own)
  const g = W.guns[s.mount]; aimGun(g, _a.fromArray(c.aim)); sit(s, g);
  if (c.fire && g.jam <= 0 && g.cd <= 1e-9) {
    // (another fire rate: a bullet heats it as much less as there are more of them, so it jams after the same seconds of fire)
    g.cd = (W.fireRate ? owed(g.cd) : Math.max(g.cd, -dt)) + gunGap(W, 'mg'); g.heat += MG.heat / (W.fireRate || 1);
    fireRay(s, _o.copy(g.muzzle), spreadDir(g.aim, MG.spread, _d), null, false, false, 'mg');
    if (g.heat >= 1) { g.heat = 1; g.jam = MG.jam; emit('jam', { gun: g.id, id: s.id }); }
  }
  c.fire = false; c.slash = c.throw = c.swap = c.stow = c.last = false; c.slot = 0; s.charge = 0; s.crawl = null; s.trimming = false; s.kickBuf = null; s.wasGrab = true; s.wasLine = c.line; if (s.fireCd > 0) s.fireCd -= dt;
  return true;
}
// each tick, after everything that can freeze a suit: the gun cools, a jam runs down, a gunner put Out this tick is off it, and one still on it is where the seat is
export function gunsStep(dt) {
  for (const g of W.guns) {
    g.heat = Math.max(0, g.heat - MG.cool * dt); if (g.jam > 0) g.jam = Math.max(0, g.jam - dt); if (g.cd > (W.fireRate ? 1e-6 - FIRE_RATE.carry : -dt)) g.cd -= dt;
    if (g.by == null) continue; const s = W.soldiers[g.by];
    if (s.full || s.fr.arms || s.dormant) dismount(s, 'out'); else sit(s, g);
  }
}
