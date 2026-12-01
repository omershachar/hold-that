// Where a film cuts, and to what: tools/bench-film.mjs plans the whole film before it draws a frame, from the events a
// replay in Node found (tools/bench-replay.mjs). Plain data in, plain data out, so node --test can read it.
//   chase  behind and above the followed soldier (the game's own watching camera)
//   orbit  a slow circle round the followed soldier and whoever it fights
//   two    a two-shot: both who matter (a duel, a giant and its prey) on screen, the action in the middle third
//   wide   low and back (25-40 m off, 10-20 m up), framing the fighters
//   fp     the followed soldier's own view, the horizon level (a look mostly at the sky is filmed as a chase instead)
//   giant  low on the ground looking up at a giant, its prey in the frame
//   face   close on a giant's face as it eats
export const SHOTS = ['chase', 'orbit', 'two', 'wide', 'fp', 'giant', 'face'];
// the shots a film turns through when nothing happens: the giants' two are only for a giant's own moments
const TURN = ['chase', 'two', 'wide', 'fp', 'orbit'];

// what an event is worth to a film: the shot it reads best in, the soldier it is about (who), the other one that matters
// (with, a soldier; giant, a giant), and how long the shot before must have run before it may cut for this (a rope
// catches something every few tenths of a second: alone it is a weak reason). A big event's shot holds against lesser ones
const STRONG = 2, WEAK = 4; // seconds
export function interest(e) {
  const who = v => (Number.isInteger(v) && v >= 0 ? v : null), gi = v => (Number.isInteger(v) && v >= 0 ? v : null);
  switch (e.type) {
    case 'cut': return { shot: 'two', who: who(e.by) ?? who(e.id), with: who(e.id), wait: STRONG, why: 'a cut' };
    case 'clash': return { shot: 'two', who: who(e.won) ?? who(e.a), with: who(e.won) === who(e.b) ? who(e.a) : who(e.b), wait: STRONG, why: 'a clash' };
    case 'giantDown': return { shot: 'wide', who: who(e.by), giant: gi(e.giant), wait: STRONG, big: true, why: 'a giant down' };
    case 'giantScream': return { shot: 'giant', who: null, giant: gi(e.giant), wait: STRONG, why: 'a giant screams' };
    case 'giantLeap': return e.phase === 'up' ? { shot: 'giant', who: who(e.id), giant: gi(e.giant), wait: STRONG, why: 'a giant leaps' } : null;
    case 'giantGrab': return { shot: 'giant', who: who(e.id), giant: gi(e.giant), wait: STRONG, why: 'a giant grabs' };
    case 'giantEat': return { shot: 'face', who: who(e.victim), giant: gi(e.giant), wait: STRONG, big: true, late: 1.5, why: 'a giant eats' };
    case 'treeFall': return { shot: 'giant', who: null, giant: gi(e.by), fall: e.at && e.dir ? { at: e.at, dir: e.dir, len: e.len || 40, h: e.h || 60 } : undefined, wait: STRONG, big: true, why: 'a tree felled' }; // (fall: filmed side-on, the whole trunk going over)
    case 'giantSniff': return e.phase === 'down' ? { shot: 'giant', who: null, giant: gi(e.giant), wait: WEAK, why: 'a giant sniffs' } : null;
    case 'impact': return e.tier === 'legs' || e.tier === 'full' ? { shot: 'chase', who: who(e.id), wait: STRONG, why: 'a big impact' } : null;
    case 'slam': return { shot: 'chase', who: who(e.id), wait: STRONG, why: 'a big impact' };
    case 'freeze': return e.full ? { shot: 'wide', who: who(e.by) ?? who(e.id), wait: STRONG, why: 'a suit frozen' } : null;
    case 'line': return e.body >= 0 ? { shot: 'chase', who: who(e.id), wait: STRONG, why: 'a rope on a body' } : { shot: 'chase', who: who(e.id), wait: WEAK, why: 'a rope catch' };
    default: return null;
  }
}

// --shots: 'auto' (cut on events between all of them), 'auto,chase,wide' (on events between those), or a plain list
// ('wide,chase'): each in order for an equal share of the film
export function parseShots(s) {
  const l = String(s || 'auto').split(',').map(x => x.trim()).filter(Boolean), auto = l.includes('auto'), pick = l.filter(x => x !== 'auto');
  const bad = pick.filter(x => !SHOTS.includes(x)); if (bad.length) throw new Error(`no such shot: ${bad.join(', ')} (shots: ${SHOTS.join(', ')}, auto)`);
  return { auto: auto || !pick.length, shots: pick.length ? pick : [...SHOTS] };
}

// events: [{ tick, type, ... }] (ticks of 1/60 s); from, to: ticks; follow: a soldier's id, or 'auto' (whoever the
// event is about). Returns the film's shots in order, [{ tick, shot, who, with, giant, why }]: who null means the page
// picks the soldier nearest the action. No shot is shorter than minGap seconds, none longer than maxLen with nothing in
// it, a big event's shot holds bigHold seconds against lesser events (up to maxLen while its giant keeps at it), and no
// cut falls in a bite (from a little before a giantEat to a little after it): it waits until the bite is over.
export function planCuts(events, { from = 0, to, shots = SHOTS, auto = true, follow = 'auto', lead = 0.5, minGap = 2, maxLen = 6, bigHold = 4, hz = 60 } = {}) {
  const fixed = follow === 'auto' ? null : follow, sec = x => Math.round(x * hz);
  if (!auto) { // a plain list: an equal share each, in order
    const per = Math.floor((to - from) / shots.length);
    return shots.map((shot, i) => ({ tick: from + i * per, shot, who: fixed, with: null, giant: null, why: 'in order' }));
  }
  const sorted = [...events].sort((a, b) => a.tick - b.tick);
  const bites = sorted.filter(e => e.type === 'giantEat').map(e => [e.tick - sec(0.3), e.tick + sec(0.5)]);
  const afterBites = t => { for (const [a, b] of bites) if (t > a && t < b) t = b; return t; };
  const turn = TURN.filter(s => shots.includes(s)), cycle = turn.length ? turn : shots;
  const first = shots.includes('chase') ? 'chase' : cycle[0], out = [{ tick: from, shot: first, who: fixed, with: null, giant: null, why: 'start' }];
  // something worth a cut in the first seconds: the film opens on it rather than cutting to it a moment in
  const soon = sorted.find(e => e.type !== 'line' && e.tick >= from && e.tick < from + sec(minGap) && interest(e) && shots.includes(interest(e).shot));
  if (soon) { const it = interest(soon); out[0] = { tick: from, shot: it.shot, who: fixed ?? it.who ?? null, with: it.with ?? null, giant: it.giant ?? null, ...(it.fall ? { fall: it.fall } : {}), why: it.why }; }
  const last = () => out[out.length - 1], next = s => cycle[(cycle.indexOf(s) + 1) % cycle.length] ?? cycle[0];
  let holdTo = -1, holdGiant = null, holdMax = -1; // a big event's shot: no lesser cut before holdTo; its own giant's events keep it to holdMax
  if (soon && interest(soon).big) { holdTo = from + sec(bigHold); holdMax = from + sec(maxLen); holdGiant = interest(soon).giant ?? null; }
  const cut = (tick, shot, it, why) => {
    tick = afterBites(tick); if (tick - last().tick < sec(minGap) || to - tick < sec(minGap)) return false;
    const c = last(), who = fixed ?? it.who ?? null, giant = it.giant ?? null, same = shot === c.shot && (shot === 'giant' || shot === 'face' ? giant === c.giant : true);
    if (same) { if (shot === 'giant' || shot === 'face' || shot === 'two') return false; shot = next(shot); }
    if (shot === c.shot && !(shot === 'giant' || shot === 'face') && (who ?? c.who) === c.who) return false;
    out.push({ tick, shot, who: who ?? (shot === 'giant' || shot === 'face' ? null : c.who), with: it.with ?? null, giant, ...(it.fall ? { fall: it.fall } : {}), why }); return true;
  };
  // a long while with nothing worth a cut: the next shot in turn, but never so late that the one after it would be short
  const idle = until => {
    while (until - last().tick > sec(maxLen)) {
      const at = afterBites(last().tick + sec(maxLen)); if (until - at < sec(minGap)) break;
      out.push({ tick: at, shot: next(last().shot), who: fixed ?? last().who, with: null, giant: null, why: 'a while with nothing' });
    }
  };
  for (const e of sorted) {
    const it = interest(e); if (!it) continue;
    const at = e.tick - sec(lead); // the cut comes just before the thing, so it is seen coming
    if (at < from || at >= to) continue;
    if (to - at < sec(minGap)) break; // the last shot must be long enough too
    if (holdGiant !== null && it.giant === holdGiant && at < holdMax) { holdTo = Math.max(holdTo, Math.min(holdMax, e.tick + sec(1))); continue; } // its giant still at it: the shot stays
    idle(at);
    if (at < holdTo && !it.big) continue;
    let when = at;
    if (at - last().tick < sec(Math.max(minGap, it.wait))) { if (!it.late) continue; when = last().tick + sec(Math.max(minGap, it.wait)); if (when > e.tick + sec(it.late)) continue; } // a big moment may come in a little late rather than not at all
    const ok = cut(when, shots.includes(it.shot) ? it.shot : next(last().shot), it, it.why);
    if (ok && it.big) { const t = last().tick; holdTo = t + sec(bigHold); holdMax = t + sec(maxLen); holdGiant = it.giant ?? null; }
  }
  idle(to);
  return out;
}
