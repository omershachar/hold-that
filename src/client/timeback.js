// Time running backwards, for a ghost in a battle of his own. Two things together: the picture is the last seconds' own snapshots (lastkill.js's record) shown the other way round, and the battle he comes out in is the real
// one, built again from its first tick by everything he did in it (src/lab/timeline.js) up to the second he stops at. So what had happened after it has not happened: he may be back in his own body, not hit yet.
// The battle is built while the picture runs, a slice a frame, so there is little left to do when he stops. No DOM and no renderer: tests run it
import { createWorld, step, drainEvents, stateHash, emptyCommand, setCommand, jumpIn, jumpOut, applyOps, STEP } from '../sim/index.js';
import { recordSnaps } from './lastkill.js';
import { applySnapshot, advanceMirror } from '../net/protocol.js';
import { newLine, upTo, keepLine, playLine } from '../lab/timeline.js';
const sim = { jumpIn, jumpOut, applyOps, setCommand, emptyCommand, stateHash };

// keep: seconds of the past there are to run back through. every: ticks between two hashes, which prove that the battle built again is the same one. least: ticks it must be possible to go back
export const BACK = { keep: 24, every: 120, least: 30, rates: [1, 2.5] };
// a battle's own story from its first tick: cfg is what createWorld was given. from: the first tick he may go back to
export const makeTale = (cfg, line = newLine(cfg), K = keepLine(sim, line), from = 1) => ({ line, K, from, hashes: [] });
export function tell(T, w) { T.K.keep(w); if (w.tick % BACK.every === 0) T.hashes.push([w.tick, stateHash(w)]); }

// R: the record of the last seconds. Null when there is nothing to go back through, or the battle has suits in it that its config does not make
export function startBack(T, R, real, mirror) {
  const snaps = recordSnaps(R).filter(s => s.tick >= T.from && s.tick <= real.tick); if (snaps.length < 2 || real.tick - snaps[0].tick < BACK.least || !mirror) return null;
  mirror.pilots = real.pilots.map(p => ({ ...p, soldier: mirror.soldiers[p.soldier.id] || mirror.soldiers[0], army: mirror.armies.find(a => a.id === p.army.id) || mirror.armies[0] }));
  const B = { T, snaps, i: snaps.length - 1, world: mirror, t: real.tick, first: snaps[0].tick, rate: 0, build: null, feed: null, ok: true }; B.build = createWorld({ ...T.line.cfg, own: true }); B.feed = playLine(sim, upTo(T.line, real.tick)); show(B); return B;
}
// the picture of the tick it is at: the snapshot before it, carried on to it
function show(B) { let i = B.snaps.length - 1; while (i > 0 && B.snaps[i].tick > B.t) i--; const s = B.snaps[i], w = B.world; applySnapshot(w, { ...s, ev: null }, s.tick * STEP); for (const m of w.soldiers) if (m.netPos) m.pos.copy(m.netPos); advanceMirror(w, B.t * STEP, 1); w.time = B.t * STEP; w.tick = Math.round(B.t); w.events.length = 0; }
// the real battle, as far as `tick`, for as long as `ms` allows; true when it is there. Where it passes a hash it must be the same
function build(B, tick, ms) {
  const w = B.build, t0 = performance.now(); let n = 0; while (w.tick < tick) { B.feed(w); step(w); if (w.tick % BACK.every === 0) { const h = B.T.hashes.find(x => x[0] === w.tick); if (h && h[1] !== stateHash(w)) B.ok = false; drainEvents(w); } if ((++n & 7) === 0 && performance.now() - t0 > ms) break; }
  return w.tick >= tick;
}
export function runBack(B, dt, ms = 8) { B.t = Math.max(B.first, B.t - dt / STEP * BACK.rates[B.rate]); show(B); build(B, B.first, ms); return B.t > B.first; }
// he stops here. Until it answers it is not there yet: { world, tale } is the battle to go on with, false when it did not come out the same
export function endBack(B, ms = 40) {
  const tick = Math.round(B.t); if (!B.ok) return false; if (!build(B, tick, ms)) return null; if (!B.ok) return false; drainEvents(B.build);
  const line = upTo(B.T.line, tick), tale = makeTale(line.cfg, line, keepLine(sim, line, true), B.T.from); tale.hashes = B.T.hashes.filter(h => h[0] <= tick); return { world: B.build, tale, tick };
}

// the feed's lines (each with the tick it was written at) that are still true when he stops at `tick`: what was written after it was undone with the seconds, and is dropped. Order kept
export const stillTrue = (lines, tick) => lines.filter(l => !(l.tick > tick));
