// Weapons as things in a weightless room (constants.LOOSE). Frozen arms knock what a suit carried out of his hands: each weapon floats free with his speed and a little
// scatter, bounces off the walls and the stars, and is anyone's with working hands who holds Grab with it in reach. A frozen body held with Grab hands over what it
// carries, one weapon every LOOSE.every seconds, so taking them is a choice to stay. No new key: Grab is the hand, as on a wall, a body or the crate
import { W, bind, emit, gauss } from './ctx.js';
import { V3, LOOSE, MAGS } from './constants.js';
import { kitOf, loseWeapon, gainWeapon, disarm } from './weapons.js';
import { nearestSurface } from './physics.js';
import { unload, loadedTo, takeMag, magOffer, magNear, catchMag } from './ammo.js';

const _n = V3();
// hands that can take a weapon: working arms, nothing else in them that rules it out
export const canPick = s => !s.full && !s.fr.arms && !s.zombie && !s.orb && !s.dormant && !s.carry && s.mount == null && !s.inHand;
// would s take this kind: one of each, grenades up to LOOSE.grenades
const wants = (s, kind) => kind === 'grenade' ? s.grenades < LOOSE.grenades : !kitOf(s).includes(kind);
// a body whose weapons can be taken: frozen whole, a soldier (not a drifter or an orb), carrying something
export const lootable = o => o.full && !o.zombie && !o.orb && !o.dormant && kitOf(o).length > 0;

// frozen arms (combat.freezePart): everything he carried leaves his hands, then he is disarmed. Under gravity nothing is dropped (an Out there)
export function dropWeapons(s) {
  if (!W.gravity) for (const kind of kitOf(s)) {
    const n = kind === 'grenade' ? s.grenades : 1; if (n <= 0) continue;
    const vel = s.vel.clone(); vel.x += gauss() * LOOSE.scatter; vel.y += gauss() * LOOSE.scatter; vel.z += gauss() * LOOSE.scatter;
    const off = V3(gauss(), gauss(), gauss()); if (off.lengthSq() < 1e-6) off.set(0, 1, 0);
    W.loose.push({ id: W.looseSeq++, kind, n, r: unload(s, kind), pos: s.pos.clone().addScaledVector(off.normalize(), LOOSE.out), vel, from: s.id, until: Math.max(W.time, s.respawnAt ?? W.time) + LOOSE.life });
  }
  while (W.loose.length > LOOSE.max) W.loose.shift(); // (the oldest go first)
  disarm(s);
}

// the nearest loose weapon within `range` of s that he would take, or null; `w` so a client or a bot can ask
export function looseNear(s, range, w = W) {
  bind(w); let best = null, bd = range * range;
  for (const l of w.loose) { if (!wants(s, l.kind)) continue; const d = l.pos.distanceToSquared(s.pos); if (d <= bd) { bd = d; best = l; } }
  return best;
}
// the nearest frozen body within `range` carrying a weapon s would take, or null
export function lootNear(s, range, w = W) {
  bind(w); let best = null, bd = range * range;
  for (const o of w.soldiers) { if (o === s || !(lootable(o) && kitOf(o).some(k => wants(s, k)) || o.full && !o.zombie && !o.orb && !o.dormant && magOffer(s, o, kitOf(s), w))) continue; const d = o.pos.distanceToSquared(s.pos); if (d <= bd) { bd = d; best = o; } }
  return best;
}

// drift, bounce, and go when their time is up: weapons and magazines alike, each `r` round
function drift(list, r, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const l = list[i]; if (W.time > l.until) { list.splice(i, 1); continue; }
    l.pos.addScaledVector(l.vel, dt);
    const near = nearestSurface(l.pos, _n, 0); if (near.d < r) { const vn = l.vel.dot(_n); if (vn < 0) l.vel.addScaledVector(_n, -(1 + LOOSE.bounce) * vn); l.pos.addScaledVector(_n, r - near.d); }
  }
}
export function looseStep(dt) {
  drift(W.loose, LOOSE.r, dt); drift(W.mags, MAGS.r, dt);
  if (W.gravity) return;
  for (const s of W.soldiers) {
    if (!s.wantGrab || !canPick(s) || W.time < (s.lootT ?? -1)) continue;
    // a frozen body in his hand: what it carries, after a moment's hold, one weapon at a time
    const o = s.hold;
    if (o && o.full && !o.zombie && !o.orb && !o.dormant && W.time - s.holdS.t >= LOOSE.every) {
      const kind = kitOf(o).find(k => wants(s, k));
      if (kind) {
        const r = unload(o, kind); loseWeapon(o, kind, gainWeapon(s, kind, kind === 'grenade' ? o.grenades : 1)); loadedTo(s, kind, r); s.lootT = W.time + LOOSE.every; // (grenades his hand has no room for stay on the body)
        emit('loot', { id: s.id, from: o.id, weapon: kind, at: o.pos.toArray() }); continue;
      }
      // then his magazines (ammo.js): the fullest he has, one at a time, into a free place or for the holder's emptiest
      const m = takeMag(s, o, kitOf(s)); if (m) { s.lootT = W.time + LOOSE.every; emit('loot', { id: s.id, from: o.id, mag: m.kind, n: m.n, at: o.pos.toArray() }); }
      continue;
    }
    // or the nearest loose one in reach
    const l = looseNear(s, LOOSE.reach);
    // no weapon for him: a magazine floating in reach
    if (!l) { const m = magNear(s, LOOSE.reach, kitOf(s)); if (m) { const at = m.pos.toArray(), id = m.id, n = catchMag(s, m); s.lootT = W.time + LOOSE.every; emit('pickup', { id: s.id, mag: m.kind, n, l: id, at }); } continue; }
    const took = gainWeapon(s, l.kind, l.n); if (!took) continue; loadedTo(s, l.kind, l.r); l.n -= took; s.lootT = W.time + LOOSE.every;
    if (l.n <= 0) W.loose.splice(W.loose.indexOf(l), 1);
    emit('pickup', { id: s.id, weapon: l.kind, l: l.id, at: l.pos.toArray() });
  }
}
