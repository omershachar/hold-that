// Looking with keys: held keys in, a turn out. No DOM, no WebGL: main.js tells it when each key went down and up and asks once a frame, node --test checks it (test/keylook.test.mjs).
// A key is all or nothing where a mouse is not, so the speed grows while it is held: a tap is a nudge small enough to aim with, a hold gets round quickly.
// It goes by the keys' own times (event.timeStamp, ms), not by the frames that saw them: the same press is the same turn at any frame rate, and one shorter than a frame is not lost.

/* degrees and seconds. across: the full speed to the sides (the setting, least to most); upDown: up and down as a share of it. A press owes a nudge, paid over tap seconds even if the key is up by then, and creeps on
   at creep while it is held: together 1 to 2 degrees for a tap (up to 120 ms, as long as a person's tap is), and an eighth of the full speed. From there to the full speed by the time `full`. slow: what Look slower leaves of it. round, level: how long those two take. gap: the longest wait between two frames that still counts */
export const LOOK = { across: 140, least: 60, most: 300, upDown: 100 / 140, nudge: 1, creep: 25 / 3, tap: 0.12, full: 0.2, slow: 0.4, round: 0.2, level: 0.3, gap: 0.25 };
const RAD = Math.PI / 180, SLICE = 0.002, soft = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const WAYS = { left: ['x', -1], right: ['x', 1], up: ['y', 1], down: ['y', -1] };
const axis = () => ({ neg: false, pos: false, dir: 0, t: 0, owed: 0, pay: 0, way: 0 });
const speedAt = (t, full) => { if (t < LOOK.tap) return LOOK.creep; const from = LOOK.creep + LOOK.nudge / LOOK.tap; return from + (full - from) * soft((t - LOOK.tap) / (LOOK.full - LOOK.tap)); };

export function makeKeyLook() {
  let x = axis(), y = axis(), slow = false, at = null, events = [], round = null, level = null; const hand = { yaw: 0, pitch: 0 };
  function set(a, sign, down) {
    if (sign < 0) a.neg = down; else a.pos = down; const dir = a.pos - a.neg; if (dir === a.dir) return; a.dir = dir; a.t = 0;
    if (dir) { a.owed = (a.way === dir ? a.owed : 0) + LOOK.nudge; a.way = dir; a.pay = a.owed / LOOK.tap; } else if (a.neg) a.owed = 0;
  }
  function happen({ id, down, pitch }) {
    if (id === 'round') round ||= { t: 0, T: LOOK.round, by: Math.PI }; else if (id === 'level') level = { t: 0, T: LOOK.level, by: -pitch }; else if (id === 'slow') slow = down; else set(id[0] === 'x' ? x : y, id[1], down);
  }
  // how far one axis goes in h seconds at this moment, in degrees
  const goes = (a, full, h) => { let d = 0; if (a.owed > 0) { const p = Math.min(a.owed, a.pay * h); a.owed = a.owed - p < 1e-9 ? 0 : a.owed - p; d += a.way * p; } if (a.dir) { d += a.dir * speedAt(a.t + h / 2, full) * h; a.t += h; } return d; };
  const eased = (e, h) => { const was = soft(e.t / e.T); e.t += h; return e.by * (soft(e.t / e.T) - was); };
  function run(out, s, across, ease) {
    const up = across * LOOK.upDown, n = Math.ceil(s / SLICE - 1e-6), h = s / n;
    for (let i = 0; i < n; i++) {
      const dx = goes(x, across, h), dy = goes(y, up, h), fx = Math.abs(dx) / across, fy = Math.abs(dy) / up, k = (dx && dy ? Math.max(fx, fy) / Math.hypot(fx, fy) : 1) * (slow ? LOOK.slow : 1) * ease * RAD; if (!slow) { hand.yaw += dx * k; hand.pitch += dy * k; }
      out.yaw += dx * k; out.pitch += dy * k; if (round) { out.yaw += eased(round, h); if (round.t >= round.T - 1e-9) round = null; }
      if (level && y.dir) level = null; if (level) { out.pitch += eased(level, h); if (level.t >= level.T - 1e-9) level = null; }
    }
  }
  const tell = (when, e) => { if (Number.isFinite(when)) events.push({ ...e, when }); };
  return {
    // a key down or up at a time in ms: 'left', 'right', 'up', 'down', or 'slow'. A key's repeats change nothing
    press(way, when) { tell(when, { id: WAYS[way] || 'slow', down: true }); }, release(way, when) { tell(when, { id: WAYS[way] || 'slow', down: false }); },
    // half a turn, to the right. Asked again while it is on its way, it is still one
    turnRound(when) { tell(when, { id: 'round' }); },
    // back to level from this pitch (radians, up is more). Looking up or down with the keys takes over from it
    level(pitch, when) { tell(when, { id: 'level', pitch }); },
    // the turn since the last step, in radians: yaw to the right, pitch up. across: the setting, degrees a second. ease: what a scope leaves of the look keys' speed; half a turn stays half a turn
    step(now, across = LOOK.across, ease = 1) {
      const out = { yaw: 0, pitch: 0 }; hand.yaw = hand.pitch = 0; across = Math.min(LOOK.most, Math.max(LOOK.least, Number.isFinite(across) ? across : LOOK.across)); events.sort((a, b) => a.when - b.when);
      if (at === null) at = Math.min(now, events.length ? events[0].when : now); at = Math.max(at, now - LOOK.gap * 1000);
      while (events.length && events[0].when <= now) { const e = events.shift(); if (e.when > at) { run(out, (e.when - at) / 1000, across, ease); at = e.when; } happen(e); }
      if (now > at) { run(out, (now - at) / 1000, across, ease); at = now; } return out;
    },
    // of the last step, what a hand would have done: the four look keys and no more. Turning round, going level and a slow careful look steer no blade (swingdir.js)
    get hand() { return hand; },
    get moving() { return !!(x.dir || y.dir || x.owed || y.owed || round || level || events.length); },
    // the window went away, or the battle did: no key is down, and nothing is on its way
    letGo() { x = axis(); y = axis(); slow = false; at = null; events = []; round = level = null; hand.yaw = hand.pitch = 0; },
  };
}
