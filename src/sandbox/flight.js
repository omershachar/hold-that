// The workbench's flight readout, without its page: what a pilot in a room with gravity has right now (gas, each hand's rope, speed against the
// impact tiers, height, the roll) and the records since the last restart. No DOM in here and nothing imported: the page and node --test both use it.
// G is the rules' GRAV as it is in force (the tuning knobs write it), so a changed number shows at once.

// what a speed straight into a surface would do: 0 nothing, 1 a stagger, 2 legs hurt, 3 the whole suit down (the rules' own tiers, IMPACT_TIERS)
export const tierAt = (v, G) => v >= G.hurtFull ? 3 : v >= G.hurtLegs ? 2 : v >= G.hurt ? 1 : 0;
export const TIER_WORD = ['safe', 'stagger', 'legs hurt', 'down'], TIER_OF = { none: 0, stagger: 1, legs: 2, full: 3 };

// the records: fed every tick (tick) and every event of the world (event), from the page's tap
export function makeFlight() {
  const F = { top: 0, air: 0, longest: 0, hits: [0, 0, 0, 0], saved: 0, last: null, miss: 0, broke: 0,
    reset() { F.top = F.air = F.longest = F.saved = F.miss = F.broke = 0; F.hits = [0, 0, 0, 0]; F.last = null; },
    // s: the pilot's soldier, after a tick
    tick(s) { const v = s.vel.length(); if (v > F.top) F.top = v; F.air = s.contact || s.full ? 0 : F.air + 1; if (F.air > F.longest) F.longest = F.air; },
    // e: an event of the world; me: the pilot's soldier id. An impact's tier is what it came to after a roll; rolled: the roll took one tier off
    event(e, me) { if (e.id !== me) return;
      if (e.type === 'impact') { const tier = TIER_OF[e.tier] ?? 0; F.hits[tier]++; if (e.rolled) F.saved++; F.last = { speed: e.speed, tier, rolled: !!e.rolled }; }
      else if (e.type === 'linemiss') F.miss++; else if (e.type === 'ropebreak') F.broke++; },
  };
  return F;
}

// one hand's rope: out (with its length), cooling (with the seconds left before it fires again), or ready. i: 0 the left hand, 1 the right
function hand(s, i, time) {
  const l = [s.line, s.line2].find(r => r && (r.side < 0 ? 0 : 1) === i);
  if (l) { const at = l.body ? l.body.pos : l.at; return { state: 'out', len: at.distanceTo(s.pos), left: 0 }; }
  const left = (s.handT ? s.handT[i] : 0) - time; return left > 0 ? { state: 'cooling', len: null, left } : { state: 'ready', len: null, left: 0 };
}
// the roll (Tuck): rolling; locked (a press that met nothing: no roll at all for a moment); cooling (the burst is not back yet: a landing roll still works); ready; none (frozen legs or a stagger)
function roll(s, w, G) {
  if (s.full || s.fr.legs || w.tick < s.stunT) return { state: 'none', left: 0 };
  if (s.roll) return { state: 'rolling', left: Math.max(0, s.roll.end - w.tick) / 60, kind: s.roll.kind };
  const lock = (s.rollTry + G.rollLock - w.tick) / 60; if (lock > 0) return { state: 'locked', left: lock };
  const cd = s.rollCd - w.time; return cd > 0 ? { state: 'cooling', left: cd } : { state: 'ready', left: 0 };
}
// everything the readout shows. s: the pilot's soldier; w: the world; floor: the height of a suit standing on the ground; F: makeFlight()
export function flightNow(s, w, G, floor, F) {
  const speed = s.vel.length(), stun = Math.max(0, s.stunT - w.tick) / 60;
  return { height: s.pos.y - floor, speed, tier: tierAt(speed, G), soft: G.soft, hard: G.hard, marks: [G.hurt, G.hurtLegs, G.hurtFull],
    gas: Math.max(0, s.gas), tank: G.gas, pulling: s.pulling || 0, hands: [hand(s, 0, w.time), hand(s, 1, w.time)], roll: roll(s, w, G), stun, standing: !!s.contact,
    last: F.last, top: F.top, air: F.longest / 60, hits: F.hits.slice(1), saved: F.saved, miss: F.miss, broke: F.broke,
    rope: (() => { const l = s.line || s.line2; return l ? (l.body ? l.body.pos : l.at).distanceTo(s.pos) : null; })() };
}
