// Signs: the only way a soldier tells another anything. A sign is a body doing something everybody can see (the arm points, beckons, waves) and an event, 'sign', that says what was shown;
// the page draws both (render.js: the arm, signfx.js: the light that says it in colour). A pilot signs with the orders he gives; a bot signs what its mind has just decided, when a teammate is near
// enough to see it. Nothing here changes a body, a command or the dice: it reads the world and emits, so every battle's stateHash is the same with signs as without.
// Kinds: 'that' (an enemy pointed out), 'hold' (a star), 'follow', 'gate', 'spread', 'lock' (the orders), 'look' (to a pilot: one is behind you), 'help' (to a pilot: my legs are frozen)
import { V3, sq } from './constants.js';
import { W, emit } from './ctx.js';
import { los } from './physics.js';
import { isActive } from './combat.js';

// every: ticks between looks at who signs (a bot thinks about three times a second). gap: seconds between one soldier's signs. toon: between two signs of one squad.
// seen: metres a sign carries (a teammate farther than that would not make it out). behind: how far behind a pilot's look an enemy has to be for 'look' (the cosine), near: and how close to him.
// pilotGap: seconds between two signs to one pilot, so a bot asks for attention now and then and never nags
export const SIGN = { every: 20, gap: 4, toon: 2.5, seen: 45, behind: -0.25, near: 22, pilotGap: 7, helpIn: 35 };
export const SIGN_KINDS = ['that', 'hold', 'follow', 'gate', 'spread', 'lock', 'look', 'help'];
const _f = V3(), _d = V3();
const starIndex = st => st ? W.stars.indexOf(st) : -1;
// to: the soldier it is for (-1 its squad). at: the soldier it points at. star: the star. which: the squad an order went to (5 every squad)
function put(s, kind, to = null, star = null, which = -1, at = null) {
  s.signT = W.time; const tc = s.army.signT || (s.army.signT = []); tc[s.toon] = W.time;
  emit('sign', { id: s.id, side: s.army.side, kind, to: to ? to.id : -1, at: at ? at.id : kind === 'that' && to ? to.id : -1, star: starIndex(star), which });
}
// a pilot's order, shown by his own body (always: he chose to say it)
export function signOrder(p, kind, star, which) { const s = p.soldier; if (!s || !isActive(s) || s.fr.arms) return; put(s, kind, null, star, which === 'all' ? 5 : which); }
// a teammate who could see s sign: a soldier of its side, not itself, within SIGN.seen, in its line of sight
function seenBy(s) { for (const m of s.army.soldiers) if (m !== s && isActive(m) && m.pos.distanceToSquared(s.pos) < sq(SIGN.seen) && los(s.pos, m.pos)) return true; return false; }
const pilotsOf = a => a.soldiers.filter(m => m.pilot != null && isActive(m));
export function signStep() {
  if (W.tick % SIGN.every || W.gravity) return; // (a room with gravity has bots of its own: forestbot.js. A duel signs nothing: nobody of one's own side sees it)
  for (const a of W.armies) { if (a.inert) continue; const pilots = pilotsOf(a);
    for (const s of a.soldiers) {
      if (s.pilot != null || !isActive(s) || s.fr.arms || s.hold || s.heldBy || W.time - (s.signT ?? -99) < SIGN.gap) continue;
      // asking a pilot for something first: help with frozen legs, an enemy behind him
      let done = false;
      for (const h of pilots) { if (W.time - (h.askedT ?? -99) < SIGN.pilotGap) continue; const dh = h.pos.distanceToSquared(s.pos); if (dh > sq(SIGN.seen) || !los(s.pos, h.pos)) continue;
        if (s.fr.legs && dh < sq(SIGN.helpIn)) { h.askedT = W.time; put(s, 'help', h); done = true; break; }
        _f.set(0, 0, 1).applyQuaternion(h.q);
        for (const a2 of W.armies) { if (a2.side === a.side || done) continue; for (const e of a2.soldiers) { if (!isActive(e) || e.pos.distanceToSquared(h.pos) > sq(SIGN.near)) continue;
          _d.subVectors(e.pos, h.pos).normalize(); if (_d.dot(_f) > SIGN.behind || !los(s.pos, e.pos)) continue; h.askedT = W.time; put(s, 'look', h, null, -1, e); done = true; break; } }
        if (done) break; }
      if (done || W.time - ((a.signT && a.signT[s.toon]) ?? -99) < SIGN.toon) continue;
      // telling the squad: the enemy it has just picked, the star it has just been sent to
      const t = s.ai.target;
      if (t && t !== s.ai.signedTarget && isActive(t)) { s.ai.signedTarget = t; if (seenBy(s)) { put(s, 'that', t); continue; } }
      const st = s.ai.star; if (st && st !== s.ai.signedStar && a.toons[s.toon] && a.toons[s.toon].find(isActive) === s) { s.ai.signedStar = st; if (seenBy(s)) put(s, 'hold', null, st); }
    }
  }
}
