// Where a soldier wants to be: one function for each kind of battle. Each returns { goal, arrive } and leaves its reason (sense.because)
import { GATE_Z, enemyGateZ, R, PUSH_MAX, STAR, PISTOL, V3 } from '../constants.js';
import { W, rand } from '../ctx.js';
import { los, nearestStar, bodyInReach } from '../physics.js';
import { isActive } from '../combat.js';
import { armedBody } from '../blade.js';
import { armsOf } from '../weapons.js';
import { REVIVE_REACH } from '../modes.js';
import { because, enemyList, nearestFoe } from './sense.js';
import { holdStar, coverPointForStar, fortPoint } from './places.js';
import { _tg, _tv, _tn, _v } from './scratch.js';
import { RUSH, FLOW } from './steer.js';
import { thinksNew } from './choose.js';
import { chooseSpot, chooseStar, duckSpot } from './squad.js';
import { cometGoal } from './comet.js';

const LOOT_SEEK = 14, LOOT_SEEK_DRILL = 5; // how far a bot with no blade will go out of its way for a frozen body's; in a drill it has orders to keep
export function aiArmyGoal(s) {
  if (s.ai.lockLead) return because(s, 'join-block') && { goal: s.ai.lockLead.pos.clone(), arrive: 3 }; // gathering on the block's leader
  if ((s.ai.lockHold || 0) > W.time) return because(s, 'lead-block') && { goal: s.pos.clone(), arrive: 99 }; // and the leader stays put for them
  const st = s.ai.star, foeZ = enemyGateZ(s.army.side), f = Math.sign(foeZ);
  if (st) { const hide = thinksNew(s) && duckSpot(s, st); if (hide) return because(s, 'duck') && { goal: hide, arrive: 0.8 }; because(s, 'squad-star'); s.ai.cmd.tuck = false; return { goal: (thinksNew(s) && chooseSpot(s, st)) || holdStar(s, st, foeZ, s.idx), arrive: 2.2 }; }
  // no star assigned: drive straight toward the enemy gate wall in a line, which is what a conventional army does
  because(s, 'straight-at-gate'); const k = s.idx; return { goal: V3((k % 4 - 1.5) * 3 + s.toon * 2, ((k >> 2) - 0.5) * 3 + (s.toon - 2) * 4, foeZ - f * (R + 0.5)), arrive: 3 };
}
// two of the other side close together, in sight and in a throw's range of the star: the nearer to it of the nearest such pair, or null
export function bunch(s) {
  const list = enemyList(s.army); let best = null, bd = Infinity;
  for (const e of list) { if (!isActive(e)) continue; const d = e.pos.distanceTo(s.pos); if (d < STAR.lobAt[0] || d > STAR.lobAt[1] || d >= bd) continue;
    if (list.some(o => o !== e && isActive(o) && o.pos.distanceToSquared(e.pos) < STAR.bunch * STAR.bunch) && los(s.pos, e.pos)) { bd = d; best = e; } }
  return best;
}
export function starGoal(s) {
  const a = s.ai, shot = W.time - (a.shotT ?? -9) < STAR.flinch, here = s.contact && s.contact.star;
  // wherever a flight sets it down is its perch, as long as that is not their gate: a rifle's kick and a rope take it off the line it left on
  if (!s.contact) a.flew = true; else if (a.flew && s.grab && a.hunt && !a.passing && s.pos.distanceToSquared(_tg.set(0, 0, GATE_Z[1 - s.army.side])) > STAR.gateOff * STAR.gateOff) { a.flew = false; a.hunt = s.pos.clone(); }
  const on = !!a.hunt && !a.passing && !!s.contact && s.pos.distanceToSquared(a.hunt) < STAR.onPerch * STAR.onPerch;
  if (on && a.perchT == null) { a.perchT = W.time; a.perchShots = 0; }
  // on its perch: it stays for a shot or two, unless it is fired at
  // (its hand stays closed on it: a rifle fired from an open hand kicks the shooter off)
  if (on) { if (!(a.shotT > a.perchT && W.time - a.perchT >= STAR.nerve) && a.perchShots < STAR.shots && W.time - a.perchT < a.stay) { if (!bodyInReach(s)) a.press = true; return { goal: s.pos.clone(), arrive: 99 }; } }
  else if (a.hunt && W.time <= a.huntT) return { goal: a.hunt, arrive: 2.4 };
  const foes = enemyList(s.army).filter(isActive); if (!foes.length) return null;
  const gate = _tg.set(0, 0, GATE_Z[1 - s.army.side]), off2 = STAR.gateOff * STAR.gateOff, edge = !shot && !s.fr.legs && !s.fr.head && !s.fr.torso; a.perchT = null; a.passing = false; a.flew = false;
  // the pass, now and then: straight at where the nearest will be, a blade's length to one side, and on beyond it; never into their gate
  if (edge && s.contact && s.blade && rand() < STAR.passChance) { const e = nearestFoe(s), d = e.pos.distanceTo(s.pos);
    if (d < STAR.passIn && d > STAR.pass && e.pos.distanceToSquared(gate) > off2 && los(s.pos, e.pos)) { const p = _tv.copy(e.pos).addScaledVector(e.vel, d / PUSH_MAX); _tn.subVectors(p, s.pos).normalize(); const side = V3().crossVectors(_tn, s.up); if (side.lengthSq() < 0.01) side.set(1, 0, 0);
      const goal = p.clone().addScaledVector(_tn, STAR.beyond).addScaledVector(side.normalize(), STAR.aside); if (goal.distanceToSquared(gate) > off2) { a.hunt = goal; a.huntT = W.time + STAR.passFor; a.passing = true; return { goal, arrive: 2.4 }; } } }
  // the next perch: the rim of a star a launch away, off their gate, no enemy inside the rifle's distance of it and as many in its sight as can be
  // (the face of the star that looks at them: coverPointForStar's is the one away from the z it is given, so it is given theirs mirrored)
  let best = null, bs = -Infinity, fz = 0; for (const e of foes) fz += e.pos.z / foes.length;
  for (const st of W.cover) { if (st === here) continue; const p = coverPointForStar(st, 2 * st.c.z - fz, s.idx + st.i), L = p.distanceTo(s.pos); if (L < STAR.hopLen[0] || L > STAR.hopLen[1] || p.distanceToSquared(gate) < off2) continue;
    let dn = Infinity, see = 0; for (const e of foes) { const d = e.pos.distanceTo(p); if (d < dn) dn = d; if (see < STAR.see && d >= STAR.stand[0] && d <= STAR.stand[2] && los(p, e.pos)) see++; } if (dn < STAR.stand[0]) continue;
    const sc = see * STAR.seeW - Math.max(0, dn - STAR.stand[1]) * STAR.farW - (los(s.pos, p) ? 0 : STAR.blindW) + rand() * STAR.whim; if (sc > bs) { bs = sc; best = p; } }
  if (!best) { const e = nearestFoe(s), st = nearestStar(_v.lerpVectors(s.pos, e.pos, STAR.back), x => x !== here); best = st ? coverPointForStar(st, e.pos.z, s.idx) : s.pos.clone(); }
  a.hunt = best; a.huntT = W.time + STAR.fly; a.stay = STAR.hop[0] + rand(STAR.hop[1]); return { goal: best, arrive: 2.4 };
}
export function arenaGoal(s) {
  if (s.zombie) { const t = s.ai.target; because(s, 'smells-you'); return t ? { goal: _v.copy(t.pos).addScaledVector(t.vel, 0.5).clone(), arrive: 0.3 } : { goal: V3(0, 0, 0), arrive: 6 }; }
  if (W.star === s.id && !s.carry) { s.ai.cmd.tuck = true; return starGoal(s); } // the star hunts whatever the mode; with a flag in its hands it takes it home as anyone does
  if (W.arena === 'ctf') return ctfGoal(s);
  if (W.arena === 'comet') return cometGoal(s);
  if (W.arena === 'survival') return survivorGoal(s);
  return huntGoal(s);
}
// the new mind in a fight of a few: it stands and shoots from where it has cover, charges only someone a charge is good against (frozen arms, looking away, or busy with a teammate), and otherwise goes to the star that is best for its side:
// a gun's distance from the enemy, not far to fly, not a teammate's, and looking at him from another side than they do
const HUNT = { stand: 20, fight: 30, charge: 34, odds: 0.75, again: 4, away: 0.2, hop: 60, stay: [4, 3]  };
function newHunt(s) {
  const a = s.ai, t = a.target; a.cmd.tuck = true;
  if (t && isActive(t) && s.contact) { const d = t.pos.distanceTo(s.pos);
    if (W.time > (a.chargeT || 0) && d < HUNT.charge && s.blade && !s.fr.legs) { a.chargeT = W.time + HUNT.again;
      const open = t.fr.arms || _v.subVectors(s.pos, t.pos).normalize().dot(t.fwd) < HUNT.away || s.army.soldiers.some(m => m !== s && isActive(m) && m.ai.target === t && m.pos.distanceToSquared(t.pos) < d * d * 1.5);
      if (open && rand() < HUNT.odds) a.rushT = W.time; }
    if (W.time - (a.rushT ?? -9) < 5 && d < 55) return because(s, 'charge') && { goal: t.pos.clone().addScaledVector(t.vel, d / RUSH.lead), arrive: 0.3 };
    if (d < HUNT.fight) { const st = s.contact.star, hide = st && duckSpot(s, st); if (hide) return because(s, 'duck') && { goal: hide, arrive: 0.8 }; const p = st && !st.minor && chooseSpot(s, st); return because(s, 'firefight') && { goal: p || s.pos.clone(), arrive: p ? 2.2 : 99 }; } }
  if (!a.hunt || W.time > a.huntT || s.pos.distanceTo(a.hunt) < (s.absorb ? FLOW.far : 2.6)) {
    const e = t && isActive(t) ? t : nearestFoe(s); if (!e) return null; const here = s.contact && s.contact.star, held = [], foes = enemyList(s.army).filter(isActive);
    for (const m of s.army.soldiers) if (m !== s && isActive(m)) { const st = (m.pilot == null && m.ai.huntStar) || (m.contact && m.contact.star); if (st) held.push(st); }
    const st = chooseStar(W.cover.filter(x => x !== here && x.c.distanceTo(s.pos) < HUNT.hop), s.pos, e.pos, held, foes, W.handgun && s.hand === 'pistol' ? PISTOL.stand : HUNT.stand) || nearestStar(_v.lerpVectors(s.pos, e.pos, 0.6), x => x !== here);
    a.huntStar = st; a.hunt = st ? coverPointForStar(st, e.pos.z, s.idx) : e.pos.clone(); a.huntT = W.time + HUNT.stay[0] + rand(HUNT.stay[1]); }
  because(s, 'star-for-the-side'); return { goal: a.hunt, arrive: 2.4 };
}
function huntGoal(s) {
  if (thinksNew(s)) return newHunt(s);
  const t = s.ai.target; s.ai.cmd.tuck = true;
  if (t && s.contact) {
    const d = t.pos.distanceTo(s.pos);
    // sometimes a bot with its blade charges a close target instead of trading shots
    if (W.time > (s.ai.rushT || 0) + 5 && d < 50) { if (rand() < 0.7) s.ai.rushT = W.time; else s.ai.rushT = W.time - 4; }
    if (W.time - (s.ai.rushT || -9) < 5 && d < 55) return because(s, 'rush') && { goal: t.pos.clone().addScaledVector(t.vel, d / RUSH.lead), arrive: 0.3 };
    if (d < 22) return because(s, 'firefight') && { goal: s.pos.clone(), arrive: 99 }; // in a firefight: hold on and shoot
  }
  if (!s.ai.hunt || W.time > s.ai.huntT || s.pos.distanceTo(s.ai.hunt) < (s.absorb ? FLOW.far : 2.6)) { // landing by the star it was after: the next one, without stopping
    const e = nearestFoe(s); if (!e) return null;
    const st = nearestStar(_v.lerpVectors(s.pos, e.pos, 0.6), x => x !== (s.contact && s.contact.star));
    s.ai.hunt = st ? coverPointForStar(st, e.pos.z, s.idx) : e.pos.clone(); s.ai.huntT = W.time + 5 + rand(3);
  }
  because(s, 'star-toward-them'); return { goal: s.ai.hunt, arrive: 2.4 };
}
function ctfGoal(s) {
  const side = s.army.side, mine = W.flags[side], theirs = W.flags[1 - side]; s.ai.cmd.tuck = true;
  if (theirs.carrier === s) return because(s, 'flag-home') && { goal: mine.home, arrive: 0.3 };
  const defender = s.idx % 3 === 2;
  if (mine.state === 'carried' && (defender || mine.carrier.pos.distanceTo(s.pos) < 30)) { const c = mine.carrier; because(s, 'stop-thief'); return { goal: c.pos.clone().addScaledVector(c.vel, 0.6), arrive: 0.3 }; }
  if (mine.state === 'loose' && (defender || mine.pos.distanceTo(s.pos) < 40)) return because(s, 'our-flag-loose') && { goal: mine.pos.clone(), arrive: 0.2 };
  if (!defender) {
    if (theirs.state === 'carried') { const c = theirs.carrier, k = s.idx; because(s, 'escort'); return { goal: c.pos.clone().add(V3((k % 2 ? 1 : -1) * 4, (k % 3 - 1) * 4, 0)), arrive: 3 }; } // escort
    if (s.ai.target && s.contact && s.ai.target.pos.distanceTo(s.pos) < 20 && rand() < 0.5) return because(s, 'firefight') && { goal: s.pos.clone(), arrive: 99 };
    because(s, 'take-flag'); return { goal: theirs.pos.clone(), arrive: 0.2 };
  }
  because(s, 'guard-flag'); const st = nearestStar(_v.copy(mine.home).setZ(mine.home.z * 0.7)) || W.cover[0];
  return { goal: coverPointForStar(st, enemyGateZ(side), s.idx), arrive: 2.2 };
}
function survivorGoal(s) {
  s.ai.cmd.tuck = true;
  let mate = null, md = 35 * 35; for (const m of s.army.soldiers) if (m !== s && m.outT != null) { const d2 = m.pos.distanceToSquared(s.pos); if (d2 < md) { md = d2; mate = m; } }
  if (mate) {
    if (md < REVIVE_REACH * REVIVE_REACH) { const o = bodyInReach(s); if (s.ai.cmd.grab || !o || o.full) s.ai.helpT = W.time + 0.5; } // holding on beside them is what thaws them
    const z = nearestFoe(mate, 10); if (!z) return because(s, 'thaw-mate') && { goal: mate.pos.clone(), arrive: 1.6 };
  }
  because(s, 'hold-fort'); return { goal: fortPoint(W.stars[0], s.idx), arrive: 2.2 };
}
// blades only: there is nothing to do but close, and the unarmed go for the nearest blade first, loose or on a frozen body
export function meleeGoal(s) {
  s.ai.cmd.tuck = true;
  if (!s.blade) { let best = null, bd = Infinity; for (const b of W.blades) { if (b.state === 'fly') continue; const d = b.pos.distanceToSquared(s.pos); if (d < bd) { bd = d; best = b; } } const o = armedBody(s, best ? Math.sqrt(bd) : Infinity); if (o) best = o; if (best) return because(s, 'find-blade') && { goal: best.pos.clone(), arrive: 0.5 }; }
  const t = nearestFoe(s); if (!t) return null; const d = t.pos.distanceTo(s.pos);
  because(s, 'close-in'); return { goal: t.pos.clone().addScaledVector(t.vel, d / 9), arrive: 0.3 };
}
// anywhere else, only an armed body close by and in sight is worth the detour
export function lootGoal(s) {
  if (s.blade || (armsOf(W, s) === 'blades' && W.arena !== 'ctf' && W.arena !== 'comet')) return null;
  const o = armedBody(s, W.arena ? LOOT_SEEK : LOOT_SEEK_DRILL); return o && los(s.pos, o.pos) ? { goal: o.pos.clone(), arrive: 0.5 } : null;
}
