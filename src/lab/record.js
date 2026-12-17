// A battle of bots, recorded: ten times a second where everyone is, what each aims at, where each is going and why, and what each commander thinks. The rules run once; whoever looks (the Bot Lab's page,
// tools/bot-report.mjs) reads the recording, so a battle can be stopped, stepped and run backwards. No DOM. The rules are handed in (sim), so another checkout's can be recorded the same way
import { codeIndex } from './reasons.js';
import { playLine } from './timeline.js';

export const EVERY = 6; // ticks between two frames
// numbers a soldier takes in a frame. f: x y z and the x y z of its goal. i: state, target, why, aimWhy, star held, moves made by chance so far. q: how its body is turned
export const F = 6, I = 6;
export const FULL = 1, OUT = 2, LEGS = 4, ARMS = 8, HOLDS = 16, AWAY = 32, COIL = 64, BLOCK = 128, HASGOAL = 256;
const NONE = -1, r1 = x => Math.round(x * 10) / 10;

// cfg: what createWorld takes (seed, battle, map, minds...). line: a timeline of it (timeline.js): the same battle with a player in it for a while. most: seconds at which a battle nobody has won is left
export function newRecording(sim, cfg, { most = 300, line = null } = {}) {
  const w = sim.createWorld({ pilots: 0, ...cfg, ...(line && { own: true }) }), play = line && playLine(sim, line), n = w.soldiers.length;
  const rec = {
    cfg, line, same: null, you: [], every: EVERY / 60, n, frames: 0, f: [], i: [], q: [], orders: [], shots: [], outs: [], notes: [], score: [], done: false, result: null, time: 0, w,
    room: { round: w.round, H: sim.H, HX: sim.HX, HY: sim.HY, R: sim.SPHERE_R, gates: [sim.GATE_Z[0], sim.GATE_Z[1]] },
    stars: w.stars.map(s => ({ i: s.i, c: s.c.toArray(), s: s.s || 0, h: s.h.toArray(), minor: !!s.minor })),
    armies: w.armies.map(a => ({ id: a.id, side: a.side, name: a.short, color: a.color, commander: a.commander, arena: !!w.arena, toons: a.toons.map(t => t.map(s => s.id)) })),
    who: w.soldiers.map(s => ({ side: s.army.side, army: s.army.id, toon: s.toon, idx: s.idx })),
  };
  const frame = () => {
    if (play) play.hands(w); // (moved at this second: the picture of this second has him there)
    const f = new Float32Array(n * F), it = new Int16Array(n * I), q4 = new Float32Array(n * 4);
    for (let k = 0; k < n; k++) { const s = w.soldiers[k], a = s.ai, mine = s.pilot != null, g = mine ? null : a.goal, o = k * F, q = k * I;
      f[o] = s.pos.x; f[o + 1] = s.pos.y; f[o + 2] = s.pos.z; q4[k * 4] = s.q.x; q4[k * 4 + 1] = s.q.y; q4[k * 4 + 2] = s.q.z; q4[k * 4 + 3] = s.q.w; if (g) { f[o + 3] = g.x; f[o + 4] = g.y; f[o + 5] = g.z; }
      it[q] = (s.full ? FULL : 0) | (s.disabled || s.full ? OUT : 0) | (s.fr.legs ? LEGS : 0) | (s.fr.arms ? ARMS : 0) | (s.contact ? HOLDS : 0) | (s.dormant || s.gone ? AWAY : 0) | (a.coil ? COIL : 0) | (s.block ? BLOCK : 0) | (g ? HASGOAL : 0);
      it[q + 1] = !mine && a.target && a.target.id < n && !s.full && !a.target.full ? a.target.id : NONE; it[q + 2] = codeIndex(mine ? 'you' : a.why); it[q + 3] = !mine && a.target ? codeIndex(a.aimWhy) : 0;
      it[q + 4] = s.contact && s.contact.star ? s.contact.star.i : NONE; it[q + 5] = Math.min(a.odd || 0, 32767); }
    const p = w.pilots[0]; rec.you.push(p && p.connected && !p.ghost ? p.soldier.id : NONE); rec.f.push(f); rec.q.push(q4); rec.i.push(it); rec.score.push(w.score ? [w.score[0], w.score[1]] : null);
    if (rec.frames % 5 === 0) rec.orders.push(w.armies.map(a => a.commander === 'ai'
      ? { seen: w.time - a.cmd.intelT < 8 ? [...a.cmd.intel.toArray().map(r1), a.cmd.intelN] : null, toons: a.cmd.toons.map(T => [T.star ? T.star.i : NONE, codeIndex(T.why)]) }
      : { seen: null, toons: (a.orders || []).map(o => [!w.arena && o.star ? o.star.i : NONE, w.arena ? 0 : codeIndex(o.given ? 'order-' + o.kind : 'opening')]) }));
    rec.frames++; rec.time = w.time;
  };
  frame();
  // run the rules for as long as `ms` allows (all of it when unset). True once the battle is over
  rec.run = (ms = Infinity) => {
    const t0 = ms === Infinity ? 0 : performance.now();
    while (!rec.done) {
      for (let k = 0; k < EVERY; k++) {
        if (play) play(w); sim.step(w); if (line && line.check && w.tick === line.check[0]) rec.same = sim.stateHash(w) === line.check[1];
        for (const e of sim.drainEvents(w)) {
          if (e.type === 'shot') rec.shots.push({ t: w.time, by: e.id, hit: e.hit, full: !!e.full, from: e.from.map(r1), to: e.to.map(r1) });
          else if (e.type === 'out') rec.outs.push({ t: w.time, id: e.id, by: e.by });
          else if (e.type === 'log' && (e.side == null || e.cls === 'enemy' || e.side === 0)) rec.notes.push({ t: w.time, text: e.text });
        }
      }
      frame();
      if (w.result || w.time >= most) { rec.done = true; rec.result = w.result ? { winner: w.result.winner ?? w.result.side ?? null, how: w.result.how ?? w.result.why ?? null } : { winner: null, how: 'time' }; }
      if (ms !== Infinity && performance.now() - t0 > ms) break;
    }
    return rec.done;
  };
  return rec;
}
export const recordBattle = (sim, cfg, o) => { const r = newRecording(sim, cfg, o); r.run(); return r; };

// how many of a side are still in the fight in frame k
export function standing(rec, k) { const it = rec.i[k], c = [0, 0]; for (let s = 0; s < rec.n; s++) if (!(it[s * I] & (OUT | AWAY))) c[rec.who[s].side]++; return c; }
