// The showreel: short clips of all-bot battles in which one soldier (the star, createWorld's `star`) takes the other side apart with everything it carries. Every soldier is a bot and a world replays
// bit for bit, so a clip is a config, a seed and two ticks (showreel-data.js, written by the scout: `node tools/showreel-scout.mjs --write`). What is in here is how a run is read (who the star put out,
// with what, from how far, and who shot at it) and how clips are cut from it and scored. The scout picks clips with it and a test holds each chosen clip to its recorded kills and hash.
import { createWorld, step, drainEvents, stateHash } from './world.js';
import { firearmOf } from './weapons.js';
import { bind } from './ctx.js';
import { GATE_Z } from './constants.js';
export { SHOWREEL } from './showreel-data.js';

/* REEL: how a run is read and scored. hz: ticks a second. launch: m/s a push must leave at to be a moment (a crawl's shove is not a launch), and the speed a cut must be made at to be a cut in flight.
   near: metres from the star a shot aimed at somebody of its side must pass within to be a near miss. first, gap, bucket, free, score, most: a whole run's score (reelScore).
   clip: how clips are cut. least, most: seconds long. lead, tail: seconds kept before its first kill and after its last. back: seconds before the lead in which a launch or a rope is worth starting on.
   close: metres between the star and a victim under which a kill films as a fight and not as specks. latest: the last tick a clip may start at (the page steps a world to there before it shows it).
   What a clip must be: with a rifle kill and a launch in it, the rifle making at least `rifle` of its kills, the star with nothing frozen from start to end, and at most `door` kills at the door:
   of an enemy back in play under `fresh` s, or within `home` m of its own gate. long: metres from which a rifle kill is a sniper's. crowd: metres between two victims under which they film as a heap
   (a grenade's are meant to). open: seconds from the start in which the reel's first clip has a rifle kill, the star seen clear from `cam` m behind its look, no suit within `clear` m of that line.
   clipScore: what each thing in a clip is worth: a kill (`kills` of them at most), kills a second, a rifle kill, one from `long` m or more, one made in flight, each weapon after the first, a launch, a rope,
   a cut in flight, a grenade that reached someone, a shot aimed at the star (`fires` at most), a near miss (`nears` at most), the share of kills made close; and what it costs: a victim in a heap, a kill
   at the door, each second of `from` */
export const REEL = { hz: 60, seconds: 180, launch: 6, near: 3, first: 15, gap: 25, bucket: 15, free: 0.9,
  score: { kill: 2, bucket: 4, cut: 6, launch: 0.3, rope: 1, metre: 0.01, seen: 3, out: 15, late: 10, wait: 1, decided: 60, unfree: 40 }, most: { kill: 30, cut: 3, launch: 40, rope: 8, metre: 2000 },
  clip: { least: 8, most: 20, lead: 3, tail: 1.5, back: 3, close: 40, latest: 3600, rifle: 0.5, door: 1, fresh: 5, home: 14, long: 25, crowd: 6, open: 4, cam: 5, clear: 3 },
  clipScore: { kill: 4, kills: 5, rate: 40, rifle: 5, long: 6, air: 8, weapon: 8, launch: 5, rope: 5, pass: 12, burst: 10, fire: 0.8, fires: 10, near: 1.5, nears: 6, close: 18, heap: 8, door: 10, from: 0.1 } };

const r1 = v => Math.round(v * 10) / 10, at = p => [r1(p.x), r1(p.y), r1(p.z)];
// who a run could star: every suit of `side` whose firearm is the M24, or the one the world was made with (createWorld's `star`)
export const reelStars = (w, side = 0) => w.star != null ? [w.star] : w.soldiers.filter(s => s.army.side === side && firearmOf(w, s) === 'm24').map(s => s.id);

/* one run of `ticks` ticks of an all-bot world made from `config` and `seed`. For each star it could have: its kills (an enemy it put out: tick, victim, weapon, metres off, whether it was flying), its cuts, shots,
   launches, ropes, metres flown, the ticks it was out, the ticks an enemy fired with it as its target (`fire`), and the moments worth a camera. For the whole room: which weapons were seen, the tick it was
   decided at (null: still open), and the hash at the end. hashAt: ticks to take the hash at as well (`hashes`, by tick) */
export function reelRun(config, seed, ticks = REEL.seconds * REEL.hz, { hashAt = [] } = {}) {
  const w = createWorld({ ...config, seed }); bind(w);
  const ids = reelStars(w), S = new Map(ids.map(id => [id, { id, kills: [], cuts: 0, shots: 0, hits: 0, launches: 0, ropes: 0, metres: 0, outs: 0, outTicks: 0, fire: [], moments: [], last: w.soldiers[id].pos.clone() }]));
  const seen = { gun: 0, m24: 0, blade: 0, throw: 0, grenade: 0, burst: 0, rope: 0, mg: 0 }, side = id => w.soldiers[id] ? w.soldiers[id].army.side : -1, hashes = {}, want = new Set(hashAt);
  const flying = s => !s.contact && s.vel.length() >= REEL.launch, C = REEL.clip, back = new Map(), home = s => Math.hypot(s.pos.x, s.pos.y, s.pos.z - GATE_Z[s.army.side]) < C.home;
  for (const st of S.values()) { st.clear = new Uint8Array(ticks + 1); st.hurt = []; st.was = true; }
  let decided = null;
  for (let i = 0; i < ticks; i++) {
    step(w); const evs = drainEvents(w), t = w.tick;
    for (const e of evs) {
      const st = S.get(e.type === 'cut' || e.type === 'bladehit' || e.type === 'burst' || e.type === 'out' ? e.by : e.id);
      if (e.type === 'shot') {
        seen[e.weapon === 'm24' ? 'm24' : e.weapon === 'mg' ? 'mg' : 'gun']++;
        if (st && e.weapon !== 'mg') { st.shots++; if (e.hit >= 0 && side(e.hit) !== side(e.id) && !e.absorbed) { st.hits++; st.moments.push({ t, kind: 'hit', by: e.id, on: e.hit, weapon: e.weapon || 'gun', at: at(w.soldiers[e.hit].pos) }); } }
        // a shot from the other side: aimed at a star (its bot's target), and how near it it passed
        for (const me of S.values()) { const s = w.soldiers[me.id], sh = w.soldiers[e.id]; if (!sh || sh.army.side === s.army.side || s.outT != null) continue;
          const aimed = sh.ai && sh.ai.target === s; if (aimed) me.fire.push(t);
          if (e.hit !== s.id) { const ax = e.to[0] - e.from[0], ay = e.to[1] - e.from[1], az = e.to[2] - e.from[2], L2 = ax * ax + ay * ay + az * az || 1, k = Math.max(0, Math.min(1, ((s.pos.x - e.from[0]) * ax + (s.pos.y - e.from[1]) * ay + (s.pos.z - e.from[2]) * az) / L2));
            const d = Math.hypot(e.from[0] + ax * k - s.pos.x, e.from[1] + ay * k - s.pos.y, e.from[2] + az * k - s.pos.z); if (d < REEL.near) me.moments.push({ t, kind: 'near', by: e.id, on: s.id, at: at(s.pos) }); }
          else me.moments.push({ t, kind: 'struck', by: e.id, on: s.id, part: e.part, at: at(s.pos) }); }
      }
      else if (e.type === 'cut' && e.id >= 0 && !e.claw) { if (e.froze) seen.blade++; if (st && e.froze && side(e.id) !== side(e.by)) { st.cuts++; st.moments.push({ t, kind: 'cut', by: e.by, on: e.id, flying: flying(w.soldiers[e.by]), at: e.at.map(r1) }); } }
      else if (e.type === 'throw') seen.throw++;
      else if (e.type === 'grenade') { seen.grenade++; if (st) st.moments.push({ t, kind: 'grenade', by: e.id, at: at(w.soldiers[e.id].pos) }); }
      else if (e.type === 'burst') { if (e.hit.length) seen.burst++; if (st) { const on = e.hit.filter(id => side(id) !== side(e.by)); if (on.length) st.moments.push({ t, kind: 'burst', by: e.by, on, at: e.at.map(r1) }); } }
      else if (e.type === 'line') { seen.rope++; if (st) { st.ropes++; st.moments.push({ t, kind: 'swing', by: e.id, at: e.at.map(r1) }); } }
      else if (e.type === 'push' && st && e.speed >= REEL.launch) { st.launches++; st.moments.push({ t, kind: 'launch', by: e.id, speed: r1(e.speed), at: at(w.soldiers[e.id].pos) }); }
      else if (e.type === 'respawn') { back.set(e.id, t); if (S.has(e.id)) S.get(e.id).moments.push({ t, kind: 'up', by: e.id, at: at(w.soldiers[e.id].pos) }); }
      else if (e.type === 'out') {
        if (S.has(e.id)) { const me = S.get(e.id); me.outs++; me.moments.push({ t, kind: 'down', by: e.by, on: e.id, at: at(w.soldiers[e.id].pos) }); }
        if (st && e.id !== e.by && side(e.id) !== side(e.by)) {
          // what did it: the event of this tick that names the two of them
          const shot = evs.find(x => x.type === 'shot' && x.id === e.by && x.hit === e.id);
          const how = evs.some(x => x.type === 'cut' && x.by === e.by && x.id === e.id) ? 'blade' : evs.some(x => x.type === 'bladehit' && x.by === e.by && x.id === e.id) ? 'throw' : evs.some(x => x.type === 'burst' && x.by === e.by && x.hit.includes(e.id)) ? 'grenade' : shot ? shot.weapon || 'gun' : 'other';
          // (fresh: the victim came back into play under C.fresh s ago; home: it is within C.home m of its own gate. Either is a kill at the door)
          const me = w.soldiers[e.by], v = w.soldiers[e.id], k = { t, kind: 'kill', by: e.by, on: e.id, weapon: how, range: r1(me.pos.distanceTo(v.pos)), flying: flying(me), at: at(v.pos) };
          if (back.has(e.id) && t - back.get(e.id) < C.fresh * REEL.hz) k.fresh = true; if (home(v)) k.home = true;
          st.kills.push(k); st.moments.push(k);
        }
      }
    }
    for (const st of S.values()) { const s = w.soldiers[st.id]; if (s.outT != null) st.outTicks++; const d = s.pos.distanceTo(st.last); if (!s.contact && d < 5) st.metres += d; st.last.copy(s.pos); // (a step of 5 m is a suit put back at its gate, not a flight)
      // a landing; the ticks any of it is frozen (`hurt`, as [from, to] runs); and whether a camera C.cam m behind its look would see it with no suit within C.clear m of the line between them
      const on = !!s.contact; if (on && !st.was && s.outT == null) st.moments.push({ t, kind: 'perch', perch: true, by: s.id, at: at(s.pos) }); st.was = on;
      if (s.outT != null || s.fr.head || s.fr.torso || s.fr.arms || s.fr.legs) { const h = st.hurt[st.hurt.length - 1]; if (h && h[1] === t - 1) h[1] = t; else st.hurt.push([t, t]); }
      let clear = 1; for (const o of w.soldiers) { if (o === s || o.dormant) continue; const rx = o.pos.x - s.pos.x, ry = o.pos.y - s.pos.y, rz = o.pos.z - s.pos.z, k = Math.max(0, Math.min(C.cam, -(rx * s.aim.x + ry * s.aim.y + rz * s.aim.z)));
        if (Math.hypot(rx + s.aim.x * k, ry + s.aim.y * k, rz + s.aim.z * k) < C.clear) { clear = 0; break; } } st.clear[t] = clear; }
    if (decided == null && w.result) decided = t;
    if (want.has(t)) hashes[t] = stateHash(w);
  }
  const stars = [...S.values()].map(({ last, was, ...st }) => ({ ...st, metres: Math.round(st.metres) }));
  return { seed: w.seed, ticks, decided, seen, hash: stateHash(w), hashes, stars };
}

// the numbers a star is judged by over a whole run, and its score: kills spread over the slices of the run, cuts, movement, the room's variety, less what spoils a reel (the star out, a long wait, a battle decided)
export function reelScore(run, st) {
  const K = REEL, sc = K.score, hz = K.hz, kt = st.kills.map(k => k.t), edges = [0, ...kt, run.ticks];
  const first = kt.length ? kt[0] / hz : null, gap = Math.max(...edges.slice(1).map((t, i) => t - edges[i])) / hz, buckets = new Set(kt.map(t => Math.floor(t / (K.bucket * hz)))).size;
  const by = {}; for (const k of st.kills) by[k.weapon] = (by[k.weapon] || 0) + 1;
  const free = 1 - st.outTicks / run.ticks, variety = ['gun', 'm24', 'blade', 'grenade', 'rope'].filter(k => run.seen[k] > 0).length + (run.seen.mg > 0 ? 1 : 0);
  const n = { kill: st.kills.length, cut: st.cuts, launch: st.launches, rope: st.ropes, metre: st.metres }, cap = k => Math.min(n[k], K.most[k]);
  const score = cap('kill') * sc.kill + buckets * sc.bucket + cap('cut') * sc.cut + cap('launch') * sc.launch + cap('rope') * sc.rope + cap('metre') * sc.metre + variety * sc.seen
    - st.outs * sc.out - (first == null || first > K.first ? sc.late : 0) - Math.max(0, gap - K.gap) * sc.wait - (run.decided != null ? sc.decided : 0) - (free < K.free ? sc.unfree : 0);
  return { score: Math.round(score * 10) / 10, kills: st.kills.length, by, first: first == null ? null : r1(first), gap: r1(gap), buckets, free: Math.round(free * 1000) / 1000, variety, fireAMinute: r1(st.fire.length / (run.ticks / hz / 60)) };
}

/* the clips a star's run could be cut into: every run of its kills that fits a clip, from a little before the first (earlier still when a launch or a rope leads into it) to a little after the last,
   that is what a clip must be (REEL.clip). Each: from, to (ticks), its moments, its kills by weapon, and what it shows: `needs` it meets (m24, gun: a kill with it; pass: a cut in flight; grenade: one of its
   own that reached someone; swing: a rope; air: a rifle kill in flight), the `story` no two clips of a reel may share, `opens`: it could open the reel, and its score (REEL.clipScore) */
export function reelClips(run, st) {
  const C = REEL.clip, sc = REEL.clipScore, hz = REEL.hz, K = st.kills, out = [], downs = st.moments.filter(m => m.kind === 'down' || m.kind === 'up').map(m => m.t);
  for (let i = 0; i < K.length; i++) for (let j = i; j < K.length; j++) {
    let from = Math.max(0, K[i].t - C.lead * hz), to = K[j].t + Math.round(C.tail * hz); if (to - from > C.most * hz) break;
    const lead = st.moments.find(m => (m.kind === 'launch' || m.kind === 'swing') && m.t >= from - C.back * hz && m.t < from); if (lead && to - (lead.t - hz / 2) <= C.most * hz) from = Math.max(0, lead.t - hz / 2);
    if (to - from < C.least * hz) to = from + C.least * hz; if (to > run.ticks || from > C.latest || downs.some(t => t >= from - hz && t <= to) || (run.decided != null && run.decided <= to)) continue;
    if ((st.hurt || []).some(h => h[0] <= to && h[1] >= from)) continue;
    const ms = st.moments.filter(m => m.t >= from && m.t <= to), kills = ms.filter(m => m.kind === 'kill'), by = {}; for (const k of kills) by[k.weapon] = (by[k.weapon] || 0) + 1;
    const has = k => ms.some(m => m.kind === k), launches = ms.filter(m => m.kind === 'launch').length, rifle = kills.filter(k => k.weapon === 'm24'), door = kills.filter(k => k.fresh || k.home).length;
    if (!rifle.length || !launches || rifle.length < kills.length * C.rifle || door > C.door) continue;
    const pass = ms.some(m => m.kind === 'cut' && m.flying), burst = has('burst'), fire = st.fire.filter(t => t >= from && t <= to).length, near = ms.filter(m => m.kind === 'near').length;
    const close = kills.filter(k => k.range <= C.close).length / kills.length, secs = (to - from) / hz, weapons = Object.keys(by).length + (burst && !by.grenade ? 1 : 0);
    const far = (a, b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]), heap = kills.filter(k => k.weapon !== 'grenade' && kills.some(o => o !== k && o.weapon !== 'grenade' && far(k, o) < C.crowd)).length;
    const long = rifle.filter(k => k.range >= C.long).length, air = rifle.some(k => k.flying), opens = !!(st.clear && st.clear[from]) && rifle.some(k => k.t <= from + C.open * hz);
    const needs = ['m24', by.gun && 'gun', pass && 'pass', burst && 'grenade', has('swing') && 'swing', air && 'air'].filter(Boolean);
    const score = Math.min(kills.length, sc.kills) * sc.kill + kills.length / secs * sc.rate + rifle.length * sc.rifle + long * sc.long + (air ? sc.air : 0) + (weapons - 1) * sc.weapon + sc.launch + (has('swing') ? sc.rope : 0) + (pass ? sc.pass : 0) + (burst ? sc.burst : 0)
      + Math.min(fire, sc.fires) * sc.fire + Math.min(near, sc.nears) * sc.near + close * sc.close - heap * sc.heap - door * sc.door - from / hz * sc.from;
    out.push({ from, to, star: st.id, score: r1(score), kills: kills.length, by, needs, story: [...Object.keys(by).sort(), ...needs.filter(k => k === 'pass' || k === 'grenade' || k === 'swing' || k === 'air')].join('+'),
      launches, fire, near, door, heap, opens, range: r1(kills.reduce((n, k) => n + k.range, 0) / kills.length), rifleRange: r1(rifle.reduce((n, k) => n + k.range, 0) / rifle.length), moments: ms });
  }
  return out;
}
