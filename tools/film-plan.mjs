// Where a film cuts, and to what: tools/bench-film.mjs plans the whole film before it draws a frame, from the events a
// replay in Node found (tools/bench-replay.mjs). Plain data in, plain data out, so node --test can read it.
//   chase  behind and above the followed soldier (the game's own watching camera)
//   orbit  a slow circle round the followed soldier and whoever it fights
//   wide   high and back, framing the fighters
//   fp     the followed soldier's own view
export const SHOTS = ['chase', 'orbit', 'wide', 'fp'];

// what an event is worth to a film: the shot it reads best in, the soldier it is about, and how long the shot before must
// have run before it may cut for this (a rope catches something every few tenths of a second: alone it is a weak reason)
const STRONG = 2, WEAK = 4; // seconds
export function interest(e) {
  const who = v => (Number.isInteger(v) && v >= 0 ? v : null);
  switch (e.type) {
    case 'cut': return { shot: 'orbit', who: who(e.by) ?? who(e.id), wait: STRONG, why: 'a cut' };
    case 'clash': return { shot: 'orbit', who: who(e.won) ?? who(e.a), wait: STRONG, why: 'a clash' };
    case 'giantDown': return { shot: 'wide', who: who(e.by), wait: STRONG, why: 'a giant down' };
    case 'impact': return e.tier === 'legs' || e.tier === 'full' ? { shot: 'chase', who: who(e.id), wait: STRONG, why: 'a big impact' } : null;
    case 'slam': return { shot: 'chase', who: who(e.id), wait: STRONG, why: 'a big impact' };
    case 'freeze': return e.full ? { shot: 'wide', who: who(e.by) ?? who(e.id), wait: STRONG, why: 'a suit frozen' } : null;
    case 'line': return e.body >= 0 ? { shot: 'chase', who: who(e.id), wait: STRONG, why: 'a rope on a body' } : { shot: 'chase', who: who(e.id), wait: WEAK, why: 'a rope catch' };
    default: return null;
  }
}

// --shots: 'auto' (cut on events between all four), 'auto,chase,wide' (on events between those), or a plain list
// ('wide,chase'): each in order for an equal share of the film
export function parseShots(s) {
  const l = String(s || 'auto').split(',').map(x => x.trim()).filter(Boolean), auto = l.includes('auto'), pick = l.filter(x => x !== 'auto');
  const bad = pick.filter(x => !SHOTS.includes(x)); if (bad.length) throw new Error(`no such shot: ${bad.join(', ')} (shots: ${SHOTS.join(', ')}, auto)`);
  return { auto: auto || !pick.length, shots: pick.length ? pick : [...SHOTS] };
}

// events: [{ tick, type, ... }] (ticks of 1/60 s); from, to: ticks; follow: a soldier's id, or 'auto' (whoever the
// event is about). Returns the film's shots in order, [{ tick, shot, who, why }]: who null means the page picks the
// soldier nearest the action. No shot is shorter than minGap seconds, and none longer than maxLen with nothing in it.
export function planCuts(events, { from = 0, to, shots = SHOTS, auto = true, follow = 'auto', lead = 0.5, minGap = 2, maxLen = 6, hz = 60 } = {}) {
  const fixed = follow === 'auto' ? null : follow, sec = x => Math.round(x * hz);
  if (!auto) { // a plain list: an equal share each, in order
    const per = Math.floor((to - from) / shots.length);
    return shots.map((shot, i) => ({ tick: from + i * per, shot, who: fixed, why: 'in order' }));
  }
  const first = shots.includes('chase') ? 'chase' : shots[0], out = [{ tick: from, shot: first, who: fixed, why: 'start' }];
  const last = () => out[out.length - 1], next = s => shots[(shots.indexOf(s) + 1) % shots.length];
  const cut = (tick, shot, who, why) => { const c = last(); if (shot === c.shot) shot = next(shot); if (shot === c.shot && (who ?? c.who) === c.who) return; out.push({ tick, shot, who: fixed ?? who ?? c.who, why }); };
  // a long while with nothing worth a cut: the next shot in turn, but never so late that the one after it would be short
  const idle = until => { while (until - last().tick > sec(maxLen) && until - (last().tick + sec(maxLen)) >= sec(minGap)) cut(last().tick + sec(maxLen), next(last().shot), null, 'a while with nothing'); };
  for (const e of [...events].sort((a, b) => a.tick - b.tick)) {
    const it = interest(e); if (!it) continue;
    const at = e.tick - sec(lead); // the cut comes just before the thing, so it is seen coming
    if (at < from || at >= to) continue;
    if (to - at < sec(minGap)) break; // the last shot must be long enough too
    idle(at);
    if (at - last().tick < sec(Math.max(minGap, it.wait))) continue;
    cut(at, shots.includes(it.shot) ? it.shot : next(last().shot), it.who, it.why);
  }
  idle(to);
  return out;
}
