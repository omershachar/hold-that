// Everyone else stopped: the battle stands still round the people playing it (the sandbox's `still` op, sandbox.js). A body that stops hangs where it is and does nothing; what a pilot does to it meanwhile is taken:
// a shot freezes it, a cut or a push is saved up, and goes off in it the moment it is let go. A thrown blade, a grenade or a giant of theirs stands in the air with them; a pilot's own fly. No clock of the battle runs.
// The world's own time goes on, because the pilots' guards, swings and ropes are timed by it: what is stopped is read by nobody meanwhile, and its times are moved on by as long as it stood, once, when it is let go.
// w.still and a soldier's `held` are there only in a world that was stopped, so any other is as it was.
import { V3, SBX } from './constants.js';
import { W, bind } from './ctx.js';

// the times of a suit that mean something when it goes on: seconds, and ticks
const TIMES = ['respawnAt', 'shatterAt', 'pilotBackAt', 'outT', 'hitT', 'armsT0', 'guardT', 'guardDownT', 'guardCd', 'riposteT', 'staggerT'], TICKS = ['stunT', 'cutT', 'sweepT', 'windT'];
const timesOf = s => { const o = {}; for (const k of TIMES) o[k] = s[k]; for (const k of TICKS) o[k] = s[k]; return o; };
// (a rope that hangs is neither reeled in nor paid out, nor does it grow old: its numbers are put back each tick)
const ropesOf = s => [s.line, s.line2].filter(Boolean).map(l => [l, Object.fromEntries(Object.entries(l).filter(([, v]) => typeof v === 'number'))]);
const num = v => typeof v === 'number' && Number.isFinite(v);

function hold(s) { s.held = { p: s.pos.clone(), v: s.vel.clone(), w: s.spin.clone(), t: W.time, n: W.tick, was: timesOf(s), arc: s.arc, act: s.windup, ropes: ropesOf(s), tank: [s.gas, s.lines, s.trim, s.pulling] }; s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); }
// only the times it stopped with: one set meanwhile (you froze it) is already right
function free(s) {
  const h = s.held, dt = W.time - h.t, dn = W.tick - h.n; s.held = null; s.vel.add(h.v); const l = s.vel.length(); if (l > SBX.speed) s.vel.multiplyScalar(SBX.speed / l); s.spin.add(h.w);
  for (const k of TIMES) if (num(s[k]) && s[k] === h.was[k] && s[k] >= 0) s[k] += dt; for (const k of TICKS) if (num(s[k]) && s[k] === h.was[k] && s[k] >= 0) s[k] += dn;
  if (s.arc && s.arc === h.arc && num(s.arc.t0)) s.arc.t0 += dn; if (s.windup && s.windup === h.act) s.windup.t += dn;
}
export const stopped = s => !!s.held;
// on: everybody but the pilots stops. off: they go on
export function setStill(on) {
  if (on === !!W.still) return; W.still = on ? { t: W.time } : null;
  if (on) { for (const s of W.soldiers) if (s.pilot == null && !s.gone) hold(s); return; }
  for (const s of W.soldiers) if (s.held) free(s);
}
// the battle's clocks, as far as it stood: its length, the quiet since the last freeze, the next wave
function clocks(dt) { W.stopT = (W.stopT || 0) + dt; W.timeLimit += dt; W.lastFreezeT += dt; if (W.sv) { W.sv.next += dt; W.sv.waveStart += dt; } }
// what a giant is in the middle of, moved on a tick
function giantOn(g, dt) { for (const o of [g, g.act, g.kneel]) if (o) for (const k of Object.keys(o)) if ((k === 't0' || k === 'w0' || /(At|T)$/.test(k) && k !== 'T') && num(o[k]) && o[k] > 0) o[k] += dt; }
// after the commands, before the bodies move: a suit a pilot has taken over goes on, one that came in meanwhile stops, and what was done to the others is saved up
export function stillBefore(dt) {
  clocks(dt); if (W.giants) for (const g of W.giants) if (!g.down && !g.still) giantOn(g, dt);
  for (const s of W.soldiers) { if (s.pilot != null) { if (s.held) free(s); continue; } if (s.gone) continue; if (!s.held) { hold(s); continue; } gather(s); }
}
function gather(s) { const h = s.held; h.v.add(s.vel); const l = h.v.length(); if (l > SBX.speed) h.v.multiplyScalar(SBX.speed / l); h.w.add(s.spin); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); }
// after the bodies have moved: each is where it stopped again, or where the pilot who has hold of it has taken it
export function stillAfter() { for (const s of W.soldiers) { const h = s.held; if (!h) continue; if (s.heldBy && s.heldBy.pilot != null) h.p.copy(s.pos); else s.pos.copy(h.p); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); for (const [l, o] of h.ropes) if (l === s.line || l === s.line2) Object.assign(l, o); [s.gas, s.lines, s.trim, s.pulling] = h.tank; } }
// a thing in the air that somebody who is stopped let go of: it stands still too
export const hangs = owner => { const s = W.still && W.soldiers[owner]; return !!s && s.pilot == null; };
// a room's server stops everyone for its host, between two ticks (server/rooms.mjs): everyone flying is a pilot, so it is the bots that stop
export function standStill(w, on) { bind(w); setStill(on); }
