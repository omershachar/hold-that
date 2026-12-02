// The fight's loud moments, decided with no DOM, no WebAudio and no renderer, so node --test runs them (test/juice.test.mjs):
// which callout a tick's events earn, the tone of a blade through the air, and how bright a giant's eyes burn with its rage.
import { GIANT, GRAV_STYLES, clamp } from '../sim/constants.js';

// how long apart two of your giants may fall and still count as one run (DOUBLE, TRIPLE), and how soon after your dash a down is a DASH STRIKE (world seconds)
export const CALLOUT = { chain: 6, dash: 1, ms: 1200 };
// the callouts from the strongest down: when one tick earns several, the first of these is the one shown
export const CALLOUT_ORDER = ['triple', 'double', 'dash', 'air', 'clean', 'giant', 'blind', 'kneel'];

/* createCallouts(): one a battle. take(events, ctx) reads one batch of events (one drain of the world) and returns the key of the callout it earns
   (a key of WORDS.callout), or null. ctx: { me (your soldier's id, -1 for none), time (world seconds), air (you are off the ground now), foe (id => a soldier on the other side),
   grav (a room with gravity: the callouts are the forest's, and nothing is called anywhere else) }.
   GIANT DOWN: a giant your cut dropped. DOUBLE, TRIPLE: the second, the third (or more) within CALLOUT.chain s of the one before. AIR KILL: a foe put Out by you while you are off the ground.
   DASH STRIKE: a giant or a foe down by you within CALLOUT.dash s of your dash. CLEAN CUT: a cut of yours that decided (decisive: it froze the whole suit).
   KNEECAPPED: your cut lamed a giant's second knee and dropped it to its knees (giantKneel). BLINDED: your blade put out a giant's last eye (giantBlind with blind) */
export function createCallouts() {
  let lastGiant = -1e9, run = 0, dashT = -1e9;
  return {
    take(events, ctx) {
      if (!ctx || !ctx.grav || !(ctx.me >= 0)) return null;
      let best = -1; const pick = k => { const i = CALLOUT_ORDER.indexOf(k); if (best < 0 || i < best) best = i; };
      for (const e of events) {
        if (e.type === 'roll' && e.kind === 'dash' && e.id === ctx.me) dashT = ctx.time;
        else if (e.type === 'giantDown' && e.by === ctx.me) { run = ctx.time - lastGiant <= CALLOUT.chain ? run + 1 : 1; lastGiant = ctx.time; pick(run >= 3 ? 'triple' : run === 2 ? 'double' : 'giant'); if (ctx.time - dashT <= CALLOUT.dash) pick('dash'); }
        else if (e.type === 'out' && e.by === ctx.me && e.id !== ctx.me && ctx.foe && ctx.foe(e.id)) { if (ctx.time - dashT <= CALLOUT.dash) pick('dash'); if (ctx.air) pick('air'); }
        else if (e.type === 'cut' && e.by === ctx.me && e.speed != null && decisive(e)) pick('clean');
        else if (e.type === 'giantKneel' && e.by === ctx.me) pick('kneel');
        else if (e.type === 'giantBlind' && e.blind && e.by === ctx.me) pick('blind');
      }
      return best < 0 ? null : CALLOUT_ORDER[best];
    },
    reset() { lastGiant = -1e9; run = 0; dashT = -1e9; },
  };
}

// a cut that decided: it froze, and froze the whole suit (the strong band, or the torso or the head), as tools/duel-probe.mjs counts 'decisive'. The cut's speed is the blade's, not the bite, so it says nothing here
export const decisive = e => e.type === 'cut' && !!e.froze && (!!e.whip || e.part === 'torso' || e.part === 'head');

/* why a suit went Out, for the kill feed's one line: createOutCauses() one a battle; take(events, time) reads one batch of events and keeps, for each Out in it, its cause, read back by causeOf(id).
   eaten: a giant's bite in the same tick (the bite froze it). crushed: a giant's fist closed on it (giantCrush). swatted: a giant's hand or foot sent it flying within OUT_SWAT s, and the landing put it down.
   fell: a landing put it down (an impact whose tier is full, this tick). cut: another put it down (by). self: by itself. other: anything else (a frozen weightless suit, a wall) */
export const OUT_SWAT = 3;
export function createOutCauses() {
  const swatT = new Map(), cause = new Map();
  return {
    take(events, time) {
      cause.clear(); let outs = false;
      for (const e of events) { if (e.type === 'giantSwat') swatT.set(e.id, time); else if (e.type === 'out') outs = true; }
      if (!outs) return cause;
      for (const e of events) { if (e.type !== 'out') continue; const id = e.id; let c = 'other';
        if (events.some(x => x.type === 'giantEat' && x.victim === id)) c = 'eaten';
        else if (events.some(x => x.type === 'giantCrush' && x.id === id)) c = 'crushed';
        else if (e.by >= 0) c = e.by === id ? 'self' : 'cut';
        else if (swatT.has(id) && time - swatT.get(id) <= OUT_SWAT) c = 'swatted';
        else if (events.some(x => x.type === 'impact' && x.id === id && x.tier === 'full')) c = 'fell';
        cause.set(id, c); }
      return cause;
    },
    causeOf(id) { return cause.get(id) || 'other'; },
    reset() { swatT.clear(); cause.clear(); },
  };
}

/* a blade's whoosh voice following one soldier's swings: A holds the arc it last read (t0, th), when (t, ms) and the speed it found (v). airTrack(A, arc, now) reads the arc and returns its point's angular speed
   (radians a second). A new arc (a new t0: a fresh swing, or the next in a chain in the same voice) starts again from where its blade is, at no speed: never the jump from the last swing's end */
export function airTrack(A, arc, now) {
  if (arc.t0 !== A.t0) { A.t0 = arc.t0; A.th = arc.th; A.t = now; A.v = 0; return 0; }
  if (arc.th !== A.th) { const dt = (now - A.t) / 1000; if (dt > 0.001) A.v = Math.abs(arc.th - A.th) / dt; A.th = arc.th; A.t = now; } else if (now - A.t > 80) A.v = 0; // (the sim moves it 60 times a second; a frame between ticks keeps the last speed, a blade held still for longer has none)
  return A.v;
}

/* the whoosh of a blade through the air, from how fast its point moves (speed, m/s) and how heavy the style is (weight: the room's style table's, read against its fast and strong: styles, GRAV_STYLES unless given),
   at how far through its sweep it is (p, 0..1). Written into out (no allocation: it is read every frame): f the band's centre (Hz), q its narrowness, g the noise's level,
   sub the level of a low tone under it and sf that tone's pitch. A heavy blade is a deep, wide, loud whoosh with a body under it; a light fast one a thin quick hiss */
export function whooshTone(speed, weight, p, out, styles = GRAV_STYLES) {
  const v = Math.max(0, speed || 0), heavy = clamp(((weight || 0) - styles.fast.weight) / (styles.strong.weight - styles.fast.weight), 0, 1), /* (where the weight sits between the room's lightest and heaviest style: the tables' own numbers change with tuning) */ swell = 0.55 + 0.45 * Math.sin(Math.PI * clamp(p || 0, 0, 1)), k = Math.min(1.3, v / 16);
  out.f = clamp(220 + v * 120 * (1.3 - 0.9 * heavy), 180, 4200); out.q = 0.7 + 2 * (1 - heavy);
  out.g = k * k * (0.1 + 0.09 * heavy) * swell; out.sub = heavy * Math.min(1, v / 14) ** 2 * 0.14 * swell; out.sf = 48 + v * 2.2;
  return out;
}

// how bright a giant's eyes burn (0..1) `age` seconds after it was enraged with `rage` (the giantRage event's): its fury fades as the rules fade it (GIANT.rage.add every GIANT.rage.fade s),
// and the eyes with it. A calm giant (rage 0) only turns on the one who cut: its eyes flare and die in CALM_GLOW s
export const CALM_GLOW = 4;
export function eyeGlow(rage, age) {
  if (!(age >= 0)) return 0;
  if (!(rage > 0)) return age < CALM_GLOW ? 0.8 * (1 - age / CALM_GLOW) : 0;
  return clamp(2 * (rage - age * GIANT.rage.add / GIANT.rage.fade), 0, 1);
}
