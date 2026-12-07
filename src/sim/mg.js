// The machine gun (constants.MG, battles.HULL.guns): an emplacement a soldier takes with the action (the command's `use`) and leaves with it, fires with the trigger until he leaves, pushes off or is put Out,
// and whose crate refills his grenades. A pilot who holds Grab on a fresh press beside it is on it too, for as long as he holds. A world has guns only on a map whose data places some: every other world has no `guns` at all.
import { W, emit } from './ctx.js';
import { V3, MG } from './constants.js';
import { fireRay, spreadDir, lowerGuard } from './combat.js';
import { releaseLine } from './line.js';
import { grenadesOf } from './weapons.js';

const _a = V3(), _h = V3(), _d = V3(), _o = V3();
// a map's guns as the world holds them: where it stands and which way is up off its deck, where its gunner sits and its muzzle is, who is on it (a soldier's id, or null), its heat (0 to 1),
// the seconds of a jam left, and the seconds to its next shot
export const makeGuns = list => list.map(({ pos, up }, id) => { const p = V3().fromArray(pos), u = V3().fromArray(up).normalize(); return { id, pos: p, up: u, seat: p.clone().addScaledVector(u, MG.seat), muzzle: p.clone().addScaledVector(u, MG.muzzle), by: null, heat: 0, jam: 0, cd: 0 }; });
// can this soldier take a gun: hands that work and are free. Frozen legs do not matter at a gun
export const canMount = s => !s.full && !s.fr.arms && !s.carry && !s.hold && !s.heldBy && !s.block && !s.zombie && s.mount == null;
// the free gun within reach of a soldier in world `w`, or null (a world with no guns has none)
export function gunInReach(w, s) { for (const g of w.guns || []) if (g.by == null && s.pos.distanceTo(g.seat) <= MG.reach) return g; return null; }
const sit = (s, g) => { s.pos.copy(g.seat); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = true; };
// latched: taken with the action, so he stays on it with no button held
function mount(s, g, latched) {
  for (const l of [s.line2, s.line]) if (l) releaseLine(s, false, l);
  lowerGuard(s); s.arc = null; s.windT = -1; s.cutT = -1; s.cutAim = null; s.absorb = null; s.swing = null; s.crawl = null; s.kickBuf = null; s.charge = 0; s.mount = g.id; s.latched = latched; g.by = s.id; sit(s, g);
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
// the gunner's aim: kept to the side of the deck the gun stands on. One that points below MG.low is brought up to it, the way it was heading
function aimOf(g, aim, fwd, out) {
  out.copy(aim).normalize(); const d = out.dot(g.up); if (d >= MG.low) return out;
  _h.copy(out).addScaledVector(g.up, -d); if (_h.lengthSq() < 1e-8) _h.copy(fwd).addScaledVector(g.up, -fwd.dot(g.up)); if (_h.lengthSq() < 1e-8) _h.set(g.up.y, g.up.z, g.up.x).addScaledVector(g.up, -g.up.dot(_h));
  return out.copy(_h.normalize()).multiplyScalar(Math.sqrt(1 - MG.low * MG.low)).addScaledVector(g.up, MG.low);
}
/* a soldier's command at a gun, before anything else it asks for. True: he is seated and the command has been used: the trigger was the gun's, and nothing else of his is done.
   False: he is not on a gun (or has just left one), and the command goes on as any other. The action (`use`) takes the gun in reach and leaves the one he is on, for anyone, a bot too.
   `piloted`: a pilot's fresh press of Grab takes it as well, and letting Grab go leaves a gun taken that way. The command's `use` is used up here either way */
export function gunSeat(s, c, piloted, dt) {
  const use = !!c.use; c.use = false;
  if (s.mount == null) { if (!((use || (piloted && c.grab && !s.wasGrab)) && canMount(s))) return false; const g = gunInReach(W, s); if (!g) return false; mount(s, g, use); }
  else if (use || (!s.latched && !c.grab)) { dismount(s, 'let go'); return false; }
  else if (c.push) { dismount(s, 'push'); return false; }
  const g = W.guns[s.mount]; sit(s, g);
  if (c.fire && g.jam <= 0 && g.cd <= 1e-9) {
    g.cd = Math.max(g.cd, -dt) + MG.cd; g.heat += MG.heat;
    fireRay(s, _o.copy(g.muzzle), spreadDir(aimOf(g, _a.fromArray(c.aim), s.fwd, _a), MG.spread, _d), null, false, false, 'mg');
    if (g.heat >= 1) { g.heat = 1; g.jam = MG.jam; emit('jam', { gun: g.id, id: s.id }); }
  }
  c.fire = false; c.slash = c.throw = c.swap = c.stow = c.last = false; c.slot = 0; s.charge = 0; s.crawl = null; s.trimming = false; s.kickBuf = null; s.wasGrab = true; s.wasLine = c.line; if (s.fireCd > 0) s.fireCd -= dt;
  return true;
}
// each tick, after everything that can freeze a suit: the gun cools, a jam runs down, a gunner put Out this tick is off it, and one still on it is where the seat is
export function gunsStep(dt) {
  for (const g of W.guns) {
    g.heat = Math.max(0, g.heat - MG.cool * dt); if (g.jam > 0) g.jam = Math.max(0, g.jam - dt); if (g.cd > -dt) g.cd -= dt;
    if (g.by == null) continue; const s = W.soldiers[g.by];
    if (s.full || s.fr.arms || s.dormant) dismount(s, 'out'); else sit(s, g);
  }
}
