/* A giant gorilla loose in the Open City: he runs after a player over streets and roofs, climbs what is in his way and leaps the gaps. Whom he catches he lifts over his head and throws across the city, and runs at again; after THROWS of those he carries him
   to the police station and hands him over (chase.js, bringIn). On a tree of the wood hangs a banana: whoever takes it (Use) and gives it to him (Use, beside him) has him for a friend, and he beats whoever that one fights.
   Let in with no place said, she has a home: the crown of one of the tallest trees of the wood, far from the streets. There she sits, and comes only after whoever touches her tree; when the police have him, when he is dead, or when she has not caught him for `tire` seconds, she climbs up again, and it takes a new touch to bring her down.
   Put in and taken out by the sandbox's op `gorilla` and by nothing else, so a world without him hashes as it did.
   Where he stands is the highest top under his feet (topAt), never anything between, so he is never inside a box: under a roof you are out of his reach. Everything he keeps is a number, a vector or his own dice, and a soldier is a number too (keep.js, copy.js). A leap, his or that of whom he throws,
   is an arc laid beforehand and looked along, never the physics: it cannot miss */
import { V3, R, H, HX, HY, mulberry, dsin, dcos } from './constants.js';
import { W, emit, bind } from './ctx.js';
import { gridOf, near } from './grid.js';
import { los } from './physics.js';
import { wetAt, OPEN } from './opencity.js';
import { PLAY } from './playground.js';
import { letGoAll } from './halls.js';
import { getOut } from './car.js';
import { standUp } from './seat.js';
import { freezePart, isActive } from './combat.js';
import { inHands, bringIn } from './chase.js';
import { scare, hitPerson, MOOD } from './people.js';

// half: half his footprint; tall: to the top of his head, and arms: where he holds somebody, over his feet. run, far, rush: how fast he runs, runs when he is farther than `long`, and comes at you inside `close`; climb: up a wall. step: what he goes over without climbing
// reach: how far he grabs, beside him and up. g: how a leap falls. gap: how far he leaps. lift, wind, beat: seconds he lifts you, looks where to throw, beats his chest. throws: how many before the police. flight: how far he throws at least; flap: g of it
// home: where her tree stands, about. tire: seconds from the touch, or from when she last had him, after which she lets him go whom she cannot catch
// fed: seconds she is somebody's friend for a banana. pick: how near you take it or give it. keep: how near he stays to a friend. hit: how near he strikes, and how often
export const GORILLA = { half: 1.8, tall: 6.5, arms: 7.4, run: 15, far: 30, long: 90, rush: 18, close: 22, climb: 11, step: 1.3, reach: [3.6, 8], g: 24, gap: 34, lift: 0.8, wind: 0.7, search: 4, beat: 3, throws: 2, flight: 250, flap: 20,
  fed: 600, pick: 3.4, give: 8, keep: 9, hit: [4.6, 0.8], carry: 75, think: 20, look: 30, roof: 8, rest: 15, home: [369, -47], tire: 90 };
export const APE = { run: 0, lift: 1, wind: 2, beat: 3, carry: 4, sit: 5, eat: 6, smash: 7 }; // (what he is about)
export const GAIT = { stand: 0, run: 1, climb: 2, leap: 3, fall: 4 }; // (how he moves)
const SKIP = new Set(['leaf', 'bough', 'gone']), _a = V3(), _b = V3(), _c = V3(), list = [], TURNS = [0, 0.5, -0.5, 1, -1, 1.57, -1.57], clampTo = (v, m) => Math.max(-m, Math.min(m, v));
const soldier = id => id >= 0 ? W.soldiers[id] || null : null, pilotOf = i => { const p = W.pilots[i]; return p ? p.soldier : null; }, flat = (a, b) => { const x = a.x - b.x, z = a.z - b.z; return Math.sqrt(x * x + z * z); };

// the highest top in the square of half side r about a place; no box there: the river's bed
function topAt(x, z, r = GORILLA.half) {
  const ids = near(gridOf(W), x - r, z - r, x + r, z + r, list), S = W.stars; let y = -HY;
  for (let k = 0; k < ids.length; k++) { const b = S[ids[k]]; if (b.max.y <= y || b.min.x >= x + r || b.max.x <= x - r || b.min.z >= z + r || b.max.z <= z - r || SKIP.has(b.part) || b.h.x < 0.5 && b.h.z < 0.5) continue; y = b.max.y; }
  return y;
}
// (for the page, a tool and a test: which world is said)
export const topOf = (w, x, z, r) => { bind(w); return topAt(x, z, r); };
const inside = (x, z) => Math.abs(x) < HX - 4 && Math.abs(z) < H - 4, tooHigh = y => y + GORILLA.tall > HY - 1;
const on = (arc, k, out) => { out.lerpVectors(arc.a, arc.b, k); out.y += 4 * arc.up * k * (1 - k); return out; }; // (a place on an arc, k from 0 to 1)
// is the way of an arc free, for somebody of half side r
function clearArc(arc, r, n = 16) { for (let i = 1; i < n; i++) { on(arc, i / n, _c); if (_c.y > HY - 2 || topAt(_c.x, _c.z, r) > _c.y + 0.1) return false; } return true; }
// an arc from a to b, its ticks by how high it goes: up to the top, down from there
function arcOf(a, b, up, g) { const hi = Math.max(up + Math.max(0, b.y - a.y) * 0.5, 0.5), t = 2 * Math.sqrt(2 * hi / g); return { a: a.clone(), b: b.clone(), up, t0: W.tick, n: Math.max(12, Math.round(t * 60)) }; }

const tell = (what, more) => emit('gorilla', { what, id: -1, ...more, pos: W.gorilla.pos.toArray() });
const mode = m => { const G = W.gorilla; G.mode = m; G.t = W.tick; }, age = () => (W.tick - W.gorilla.t) / 60;

/* ---- put in, taken out ---- */
// after: the pilots he may run after, by number; null: everyone but who put him in
export function putGorilla(w, at, after, by) {
  bind(w); const G = w.gorilla; if (G) { G.after = after; if (after == null) G.but = by; return; }
  const mine = { home: null, tree: -1, perch: false }; if (!at) { findHome(mine); mine.perch = true; } const home = mine.home, from = at || home.toArray(); const g = w.gorilla = { ...mine, roused: w.pilots.map(() => -1), spent: w.pilots.map(() => 0), pos: V3(clampTo(from[0], HX - 6), 0, clampTo(from[2], H - 6)), dir: V3(0, 0, 1), way: V3(0, 0, 1), mode: APE.sit, t: w.tick, gait: GAIT.stand, vy: 0, arc: null, prey: -1, after, but: by, held: -1, thrown: null, count: w.pilots.map(() => 0), wait: w.pilots.map(() => 0), best: 1e9, bestT: w.tick, friend: -1, friendT: 0, foes: [], away: false, turn: false, ate: false, foe: null, from: null, struck: 0, banana: null, rng: mulberry((w.seed ^ 0x474f52) >>> 0) };
  g.pos.y = home ? home.y : topAt(g.pos.x, g.pos.z); if (home) g.dir.set(-1, 0, 0); hangBanana(g); tell(home ? 'home' : 'come');
}
export function dropGorilla(w) { bind(w); const G = w.gorilla; if (!G) return false; letDown(G); if (G.thrown) land(G, true); tell('gone'); delete w.gorilla; return true; }
// her tree: the trunk's number is kept (G.tree), and what grows out of it and over it is asked of the boxes as they are now, so a world read from a text, which has nothing but what is written in it, answers as the one it was written from
const GROWS = new Set(['root', 'bough', 'leaf']), grownOn = (t, b) => b === t || GROWS.has(b.part) && b.min.x < t.max.x + 0.3 && b.max.x > t.min.x - 0.3 && b.min.z < t.max.z + 0.3 && b.max.z > t.min.z - 0.3, trunkOf = G => { const t = G.tree >= 0 ? W.stars[G.tree] : null; return t && t.part === 'trunk' ? t : null; };
// her place is the top of it. The trunk taken out of the world: the next one, as near as there is to where the first stood; none left: the ground there. Whatever she sat on has changed: she is not on it any more, and goes there
function findHome(G) {
  let t = trunkOf(G); if (!t) { let bd = Infinity; for (const b of W.stars) { if (b.part !== 'trunk' || b.h.x < 2.5) continue; const x = b.c.x - GORILLA.home[0], z = b.c.z - GORILLA.home[1], d = x * x + z * z; if (d < bd) { bd = d; t = b; } } G.tree = t ? t.i : -1; }
  const x = t ? t.c.x : GORILLA.home[0], z = t ? t.c.z : GORILLA.home[1]; let y = t ? t.max.y : topAt(x, z); if (t) { const S = W.stars, ids = near(gridOf(W), t.min.x - 0.3, t.min.z - 0.3, t.max.x + 0.3, t.max.z + 0.3, list); for (let k = 0; k < ids.length; k++) { const b = S[ids[k]]; if (b.max.y > y && grownOn(t, b)) y = b.max.y; } }
  if (!G.home) G.home = V3(x, y, z); else if (G.home.x !== x || G.home.y !== y || G.home.z !== z) { G.home.set(x, y, z); G.perch = false; }
}
// whoever touches it, with his body or with a rope that holds on to it
function atTree(G, s) {
  const t = trunkOf(G); if (!t) return false; const S = W.stars, meets = (p, m) => { if (flat(p, G.home) >= 40) return false; const ids = near(gridOf(W), p.x - m, p.z - m, p.x + m, p.z + m, list); for (let k = 0; k < ids.length; k++) { const b = S[ids[k]]; if (p.x > b.min.x - m && p.x < b.max.x + m && p.y > b.min.y - m && p.y < b.max.y + m && p.z > b.min.z - m && p.z < b.max.z + m && grownOn(t, b)) return true; } return false; };
  return meets(s.pos, R + 0.3) || [s.line, s.line2].some(l => l && l.at && !l.body && !l.car && meets(l.at, 0.2));
}
// roused: the tick from which each player is hunted, -1 for none; no touch moves it, only her having him does. spent: she has done with him, and until he has left the tree his being in it is no new touch. A friend's company keeps her from all of them
function watchTree(G) {
  let lost = false; W.pilots.forEach((p, i) => { const s = p.soldier, touch = !s.gone && atTree(G, s); if (!touch) G.spent[i] = 0;
    if (G.roused[i] >= 0) { const out = s.gone || s.full || inHands(s); if (!out && (G.held === s.id || G.thrown && G.thrown.id === s.id)) G.roused[i] = W.tick; else if (out || W.tick - G.roused[i] > GORILLA.tire * 60) { G.roused[i] = -1; G.spent[i] = touch ? 1 : 0; if (G.prey === s.id) { G.prey = -1; lost = true; } } return; }
    if (!touch || G.spent[i] || G.friend >= 0 || !fair(s) || (G.after ? !G.after.includes(i) : i === G.but) || W.tick < (G.wait[i] || 0)) return; G.roused[i] = W.tick; tell('woke', { id: s.id }); });
  if (lost) choose(G);
}
// down to somebody far below, beside him, from a roof's edge over his head or from her tree: an arc that begins level, as of one who steps off, so it clears the edge. Nothing free there: false
function dropTo(G, s) {
  const y = G.pos.y; _a.subVectors(s.pos, G.pos).setY(0); if (_a.lengthSq() < 0.01) _a.copy(G.dir); _a.normalize();
  for (const l of [2.8, 5, 8, 12, 17]) for (const a of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, 3.1]) { const n = dsin(a), c = dcos(a), x = s.pos.x + (_a.x * c - _a.z * n) * l, z = s.pos.z + (_a.x * n + _a.z * c) * l, h = topAt(x, z); if (!inside(x, z) || h > s.pos.y + 3 || h > y - 4) continue; _b.set(x, h, z); const arc = arcOf(G.pos, _b, (y - h) / 4 + 2, GORILLA.g); if (!clearArc(arc, GORILLA.half, 40)) continue; G.arc = arc; G.gait = GAIT.leap; G.dir.set(x - G.pos.x, 0, z - G.pos.z); if (G.dir.lengthSq() < 0.01) G.dir.copy(_a); G.dir.normalize(); tell('leap'); return true; }
  return false;
}
// home again: to the tree, up its trunk, and through the leaves on to the crown
function goHome(G, dt) {
  const q = GORILLA, P = G.pos, t = trunkOf(G); if (!G.arc && flat(P, G.home) < 1.2 && P.y >= (t ? t.max.y : G.home.y) - 0.05) { G.gait = GAIT.climb; P.x += (G.home.x - P.x) * 0.1; P.z += (G.home.z - P.z) * 0.1; P.y += clampTo(G.home.y - P.y, q.climb * dt); if (Math.abs(P.y - G.home.y) > 1e-6) return; P.copy(G.home); G.perch = true; G.gait = GAIT.stand; G.dir.set(-1, 0, 0); mode(APE.sit); return; }
  if (G.mode !== APE.run) mode(APE.run); go(G, G.home, flat(P, G.home) > q.long ? q.far : q.run, 1, dt);
}
// the banana's tree: first the slimmer one nearest the streets; after that (`from`: where it hung) another of them, by his dice, with open ground before it. Its place is at a hand's height
function hangBanana(g, from = null) {
  const slim = W.stars.filter(b => b.part === 'trunk' && b.h.x <= 2 && b.h.x >= 0.9), at = b => V3(b.min.x - 0.5, Math.max(b.min.y, OPEN.floor) + 2.6, b.c.z); let t = null;
  if (from) for (let n = 0; n < 60 && !t; n++) { const b = slim[Math.floor(g.rng() * slim.length)]; if (!b) break; const p = at(b); if (p.distanceTo(from) > 40 && inside(p.x - 3, p.z) && !wetAt(p.x - 1.5, p.z) && Math.abs(topAt(p.x - 1, p.z, 0.4) - (p.y - 2.6)) < 1) t = b; }
  if (!t) { let bd = Infinity; for (const b of slim) { const dx = b.c.x - 186, dz = b.c.z + 20, d = dx * dx + dz * dz; if (d < bd) { bd = d; t = b; } } }
  g.banana = t ? { at: at(t), by: -1, back: 0 } : null;
}
// a friendship is over (he is dead, he has left, or its time is up): home she goes, and a new banana hangs on another tree. One let in at a place has no home: she takes the tree for hers now. He who was her friend has a start, as one out of the cell has
function part(G) { const me = pilotOf(G.friend); G.wait[G.friend] = W.tick + GORILLA.rest * 60; G.friend = -1; if (!G.home) findHome(G); G.foes = []; G.foe = null; G.prey = -1; G.roused.fill(-1); G.count.fill(0); hangBanana(G, G.banana && G.banana.at); tell('left', { id: me ? me.id : -1 }); }

/* ---- the banana: Use takes it, Use beside him gives it. True: the key has been used ---- */
export function gorillaUse(s, p) {
  const G = W.gorilla, B = G.banana, i = W.pilots.indexOf(p); if (!B || s.full) return false; // (in his hands too: he puts him down for it)
  if (B.by === i) { if (flat(s.pos, G.pos) > GORILLA.give || Math.abs(s.pos.y - G.pos.y) > GORILLA.give) return false;
    if (G.friend >= 0) return false; B.by = -1; B.back = 1e12; letDown(G); G.friend = i; G.friendT = W.tick; G.roused.fill(-1); G.perch = false; G.foes = []; G.prey = -1; G.count.fill(0); if (G.arc) G.ate = true; else mode(APE.eat); tell('friend', { id: s.id }); return true; }
  if (B.by >= 0 || W.tick < B.back || s.pos.distanceTo(B.at) > GORILLA.pick) return false;
  B.by = i; tell('took', { id: s.id }); return true;
}
// whoever he has, let down beside him
function letDown(G) { const s = soldier(G.held); G.held = -1; if (!s) return; const x = G.pos.x + G.dir.x * 3.4, z = G.pos.z + G.dir.z * 3.4, h = topAt(x, z, R), y = G.pos.y + 0.3; if (h <= y && h > y - 3 && inside(x, z)) s.pos.set(x, h + R + 0.1, z); else s.pos.set(G.pos.x, y + R, G.pos.z); s.vel.set(0, 0, 0); s.stunT = W.tick; }

/* ---- whom ---- */
const fair = s => !!s && !s.gone && !s.full && !s.dormant && !s.drives && s.adrift == null && !inHands(s);
const hunted = (G, i) => i !== G.friend && (!G.home || G.roused[i] >= 0) && (G.after ? G.after.includes(i) : i !== G.but) && !(W.tick < (G.wait[i] || 0)) && !(G.thrown && G.thrown.id === pilotOf(i).id);
function choose(G) {
  if (G.friend >= 0) { const me = pilotOf(G.friend); G.foes = G.foes.filter(f => W.tick < f.till && (f.person ? W.people && W.people.list.some(p => p.id === f.id && p.mood !== MOOD.dead && p.mood !== MOOD.down) : fair(soldier(f.id)) && isActive(soldier(f.id))));
    // (the police, while they are after his friend or have him)
    const C = W.chase, mine = C && me && (C.phase === 'run' && (!C.men || C.men[G.friend].wanted) || C.phase === 'caught' && (!C.men || C.who === G.friend)); if (mine) for (const s of C.cops) if (!s.dormant && isActive(s) && s.pos.distanceTo(me.pos) < 45) addFoe(G, s.id, false);
    let best = null, bd = Infinity; for (const f of G.foes) { const at = placeOf(f); if (!at || f.id === (G.thrown ? G.thrown.id : -1) && !f.person) continue; const d = at.distanceTo(G.pos); if (d < bd) { bd = d; best = f; } } G.foe = best ? { id: best.id, person: best.person } : null; G.prey = best && !best.person ? best.id : -1; return; }
  G.foe = null; const was = soldier(G.prey); let id = -1, bd = Infinity; W.pilots.forEach((p, i) => { const s = p.soldier; if (!fair(s) || !hunted(G, i)) return; const d = s.pos.distanceTo(G.pos) * (s === was ? 0.45 : 1); if (d < bd) { bd = d; id = s.id; } });
  if (id !== G.prey) { G.prey = id; G.best = 1e9; G.bestT = W.tick; if (id >= 0) tell('after', { id }); }
}
const _f = V3(), placeOf = f => { if (!f.person) { const s = soldier(f.id); return s ? s.pos : null; } const p = W.people && W.people.list.find(q => q.id === f.id); return p ? _f.set(p.x, p.y + 1, p.z) : null; };
function addFoe(G, id, person) { const me = pilotOf(G.friend); if (!person && (id < 0 || me && id === me.id)) return; const f = G.foes.find(x => x.id === id && x.person === person), till = W.tick + 30 * 60; if (f) f.till = till; else { G.foes.push({ id, person, till }); } }
// whoever his friend strikes, and whoever strikes his friend: read from what this tick has said
function watchFights(G) {
  const me = pilotOf(G.friend); if (!me) return;
  for (let i = W.events.length - 1; i >= 0; i--) { const e = W.events[i]; if (e.t !== W.time) break; let a = -1, b = -1;
    if (e.type === 'shot') { a = e.id; b = e.hit; if (a === me.id && e.person != null) addFoe(G, e.person, true); } else if (e.type === 'cut' || e.type === 'freeze') { a = e.by; b = e.id; } else if (e.type === 'kick') { a = e.id; b = e.off; } else if (e.type === 'person' && e.by === me.id && (e.what === 'stumble' || e.what === 'angry')) addFoe(G, e.id, true); else continue;
    if (a === me.id && b >= 0) addFoe(G, b, false); else if (b === me.id && a >= 0) addFoe(G, a, false); }
}

/* ---- the way ---- */
// seconds to go `len` metres along (x, z), and from the end of it to the goal: a wall costs half of what climbing it takes, for he likes to
function cost(G, x, z, len, to) { const q = GORILLA; let y = G.pos.y, t = 0; for (let d = 3; d <= len; d += 3) { const px = G.pos.x + x * d, pz = G.pos.z + z * d; if (!inside(px, pz)) return Infinity; const h = topAt(px, pz); if (tooHigh(h)) return Infinity; t += 3 / q.run + Math.max(0, h - y) / q.climb * 0.5; y = h; } _a.set(G.pos.x + x * len, 0, G.pos.z + z * len); return t + flat(_a, to) / q.run; }
function steer(G, to) {
  const q = GORILLA, d = flat(G.pos, to); if (d < 0.5) return; const x = (to.x - G.pos.x) / d, z = (to.z - G.pos.z) / d, len = Math.min(q.look, d); if (d < G.best - 2) { G.best = d; G.bestT = W.tick; } else if (d > G.best + 30) { G.best = d; G.bestT = W.tick; }
  if (W.tick - G.bestT > 240 || d < 6) { if (W.tick - G.bestT > 540) { G.best = d; G.bestT = W.tick; } G.way.set(x, 0, z); if (cost(G, x, z, Math.min(6, len), to) < Infinity) return; } // (no nearer for a while: straight at it, over whatever is there)
  let best = Infinity; for (const a of TURNS) { const s = dsin(a), c = dcos(a), wx = x * c - z * s, wz = x * s + z * c, v = cost(G, wx, wz, len, to) + Math.abs(a) * 0.1 - (wx * G.way.x + wz * G.way.z) * 0.25; if (v < best) { best = v; _b.set(wx, 0, wz); } } if (best < Infinity) G.way.copy(_b);
}
// over the edge before him: another roof in reach, or down to the ground near whom he wants
function leapFrom(G, to) {
  const q = GORILLA, y = G.pos.y, d = flat(G.pos, to); let best = null, bs = -Infinity; for (let l = 6; l <= q.gap; l += 2) { const x = G.pos.x + G.way.x * l, z = G.pos.z + G.way.z * l; if (!inside(x, z)) break; const h = topAt(x, z); if (tooHigh(h) || h > y + 7) continue; _b.set(x, h, z); const off = Math.abs(l - d), level = h > y - 10;
    const s = (level ? 30 : 0) + (to.y < y - 6 && off < 5 ? 45 : 0) - l * 0.4 - (wetAt(x, z) && h < OPEN.floor - 1 ? 25 : 0) - Math.max(0, y - h) * 0.1; if (s <= bs) continue; const up = 2.5 + l * 0.14 + Math.max(0, h - y) * 0.6, arc = arcOf(G.pos, _b, up, q.g); if (clearArc(arc, q.half)) { bs = s; best = arc; } }
  return best;
}
// straight up at somebody over his head
function hopAt(G, up) { const arc = arcOf(G.pos, G.pos, up, GORILLA.g); if (!clearArc(arc, GORILLA.half, 4)) return false; G.arc = arc; G.gait = GAIT.leap; tell('leap'); return true; }
// one tick of going to a place at v. True: he is there
function go(G, to, v, stop, dt) {
  const q = GORILLA, P = G.pos;
  if (G.arc) { const k = (W.tick - G.arc.t0) / G.arc.n; if (k < 1) { on(G.arc, k, P); return false; } P.copy(G.arc.b); G.arc = null; G.gait = GAIT.stand; P.y = Math.max(P.y, topAt(P.x, P.z)); scare(P.x, P.z, 30); tell('land'); return false; }
  const under = topAt(P.x, P.z); if (P.y > under + 0.01 && G.gait !== GAIT.climb) { G.gait = GAIT.fall; G.vy += q.g * dt; P.y = Math.max(under, P.y - G.vy * dt); if (P.y > under) return false; if (G.vy > 8) tell('land'); G.vy = 0; } else G.vy = 0;
  const d = flat(P, to); if (d <= stop) { G.gait = P.y > under + 0.01 ? GAIT.fall : GAIT.stand; if (d > 0.3) G.dir.set((to.x - P.x) / d, 0, (to.z - P.z) / d); return true; }
  if (W.tick % q.think === 0 || G.turn) { steer(G, to); G.turn = false; }
  const st = Math.min(v * dt, d), x = P.x + G.way.x * st, z = P.z + G.way.z * st, h = topAt(x, z); G.dir.copy(G.way);
  if (!inside(x, z) || tooHigh(h)) { G.turn = true; G.gait = GAIT.stand; const s = G.rng() < 0.5 ? 1 : -1; G.way.set(-G.way.z * s, 0, G.way.x * s); return false; }
  if (h > P.y + q.step) { G.gait = GAIT.climb; P.y = Math.min(h, P.y + q.climb * dt); if (P.y < h) return false; }
  else if (h < P.y - q.step * 2) { const arc = leapFrom(G, to); if (arc) { G.arc = arc; G.gait = GAIT.leap; tell('leap'); return false; } }
  else { G.gait = GAIT.run; P.y = Math.max(h, P.y - q.climb * dt * 2); }
  if (G.gait === GAIT.climb) G.gait = GAIT.run; P.x = x; P.z = z; if (P.y < h) P.y = h; return false;
}

/* ---- his hands ---- */
function mayGrab(G, s) { const q = GORILLA, up = s.pos.y - G.pos.y; if (flat(s.pos, G.pos) > q.reach[0] || up < -1.5 || up > q.reach[1] + 1) return false; _a.set(G.pos.x, Math.max(G.pos.y + 2, Math.min(G.pos.y + q.tall, s.pos.y)), G.pos.z); return los(_a, s.pos); }
function grab(G, s) { if (s.drives) getOut(W, s); if (s.sits != null) standUp(s); letGoAll(s); G.held = s.id; G.from = s.pos.clone(); mode(APE.lift); tell('grab', { id: s.id }); }
function hold(G) {
  const s = soldier(G.held); if (!s) return null; if (!fair(s)) { G.held = -1; s.stunT = W.tick; return null; }
  const q = GORILLA; _a.set(G.pos.x + G.dir.x * 0.4, G.pos.y + q.arms, G.pos.z + G.dir.z * 0.4); if (G.mode === APE.lift) s.pos.lerpVectors(G.from, _a, Math.min(1, age() / q.lift)); else s.pos.copy(_a); s.vel.set(0, 0, 0); s.stunT = W.tick + 3; return s;
}
// one place a tick is looked at, until one will do: a dry street far away, and nothing in the air on the way
function aimThrow(G, s) {
  const q = GORILLA, x = (G.rng() * 2 - 1) * (HX - 24), z = (G.rng() * 2 - 1) * (H - 24), up = 25 + G.rng() * 110; _b.set(x, 0, z); if (flat(_b, G.pos) < q.flight || wetAt(x, z)) return null; const h = topAt(x, z, 1.5); if (h > OPEN.floor + 1 || h < OPEN.floor - 1) return null; _b.y = h + R + 0.4;
  const arc = arcOf(s.pos, _b, up, q.flap); return clearArc(arc, 1.5, Math.ceil(flat(arc.a, arc.b) / 2)) ? arc : null; // (looked at every 2 m: a tower is 20 wide)
}
function fling(G, s, arc) { G.held = -1; G.thrown = { id: s.id, arc }; const i = s.pilot; if (i != null) G.count[i] = (G.count[i] || 0) + 1; G.dir.set(arc.b.x - arc.a.x, 0, arc.b.z - arc.a.z).normalize(); mode(APE.beat); tell('throw', { id: s.id, to: arc.b.toArray() }); }
function land(G, now) { const { id, arc } = G.thrown, s = soldier(id); G.thrown = null; if (!s) return; if (now) s.pos.copy(arc.b); s.vel.set(0, -1, 0); s.stunT = W.tick + 30; tell('landed', { id }); }
function flight(G) { const { id, arc } = G.thrown, s = soldier(id), k = (W.tick - arc.t0) / arc.n; if (!fair(s)) { G.thrown = null; return; } on(arc, Math.min(1, k), s.pos); s.vel.set(0, 0, 0); s.stunT = W.tick + 3; if (k >= 1) land(G, false); }
// a blow with the flat of his hand: whoever gets it flies
function smash(G, f) {
  const at = placeOf(f); if (!at) return; const me = pilotOf(G.friend); _a.subVectors(at, G.pos).setY(0); if (_a.lengthSq() < 1e-6) _a.copy(G.dir); _a.normalize(); G.dir.copy(_a); G.struck = W.tick; tell('smash', { id: f.person ? -1 : f.id, person: f.person ? f.id : -1 });
  if (f.person) { const p = W.people.list.find(q => q.id === f.id); if (p) hitPerson(p, null, { x: _a.x * 14, z: _a.z * 14 }, false); return; }
  const s = soldier(f.id); if (!s) return; if (s.sits != null) standUp(s); if (!s.cop) letGoAll(s); freezePart(s, 'torso', null); s.contact = s.crawl = s.run = s.absorb = null; s.grab = false; s.vel.set(_a.x * 17, 9, _a.z * 17); s.stunT = W.tick + 90; if (s.cop) s.cop.downT = W.time + 2.5; else if (me) s.staggerT = W.time + 1.5;
}

// the battle stands still (stop.js): so does he, and whom he holds or has thrown stays where he is. All his times are moved on by the tick
export function gorillaStill() {
  const G = W.gorilla; G.t++; G.bestT++; G.friendT++; for (let i = 0; i < G.roused.length; i++) if (G.roused[i] >= 0) G.roused[i]++; if (G.struck) G.struck++; if (G.arc) G.arc.t0++; if (G.thrown) G.thrown.arc.t0++; if (G.banana && G.banana.back) G.banana.back++; for (let i = 0; i < G.wait.length; i++) if (G.wait[i]) G.wait[i]++; for (const f of G.foes) f.till++;
  if (G.thrown) flight(G); hold(G);
}
/* ---- a tick of him, after the bodies have moved and before anybody thinks ---- */
export function gorillaStep(dt) {
  const G = W.gorilla, q = GORILLA, P = G.pos; if (G.thrown) flight(G); if (G.friend >= 0) { const me = pilotOf(G.friend); if (!me || me.gone || me.full || W.tick - G.friendT > q.fed * 60) part(G); else watchFights(G); }
  const B = G.banana; if (B && B.by >= 0) { const s = pilotOf(B.by); if (!s || s.gone || s.full || G.after && !G.after.includes(B.by) && B.by !== G.but) { B.by = -1; B.back = W.tick + 120; } }
  for (let i = 0; i < W.pilots.length; i++) if (inHands(pilotOf(i))) G.wait[i] = W.tick + q.rest * 60; // (out of the cell he has a start)
  if (G.home) { if (W.tick % 30 === 0 || G.tree >= 0 && !trunkOf(G)) findHome(G); watchTree(G); }
  const s = hold(G), t = age();
  if (G.held < 0 && (G.mode === APE.lift || G.mode === APE.wind || G.mode === APE.carry)) mode(APE.run);
  if (G.mode === APE.lift || G.mode === APE.wind || G.mode === APE.beat || G.mode === APE.eat) { const air = G.arc || P.y > topAt(P.x, P.z) + 0.01; if (air) { if (G.gait === GAIT.climb) G.gait = GAIT.fall; go(G, P, 0, 1, dt); } else G.gait = GAIT.stand; }
  switch (G.mode) {
    case APE.lift: if (t >= q.lift) mode(s.pilot != null && (G.count[s.pilot] || 0) >= q.throws && G.friend < 0 && W.chase ? APE.carry : APE.wind); return;
    case APE.wind: { if (t < q.wind || G.arc) return; const arc = aimThrow(G, s); if (arc) { fling(G, s, arc); return; } if (t > q.search) { if (s.pilot != null) G.count[s.pilot] = (G.count[s.pilot] || 0) + 1; const id = s.id; letDown(G); mode(APE.beat); tell('down', { id }); } return; }
    case APE.carry: { _f.set(PLAY.jail.pad[0], 0, PLAY.jail.pad[1]); if (go(G, _f, q.run, 2, dt) && !G.arc) { const i = s.pilot, id = s.id; G.held = -1; s.stunT = W.tick; if (bringIn(s, G.after)) { G.count[i] = 0; G.wait[i] = W.tick + q.rest * 60; G.prey = -1; G.roused[i] = -1; mode(APE.beat); tell('gave', { id }); } else { G.held = id; mode(APE.wind); } return; } hold(G); if (t > q.carry) mode(APE.wind); return; }
    case APE.beat: if (t >= q.beat) mode(APE.run); return;
    case APE.eat: if (t >= 2.5) mode(APE.run); return;
  }
  if (G.ate && !G.arc) { G.ate = false; mode(APE.eat); return; }
  if (W.tick % 30 === 0 || G.prey >= 0 && !fair(soldier(G.prey))) choose(G);
  if (W.tick % 30 === 15 && !G.perch) scare(P.x, P.z, 26);
  const foe = G.friend >= 0 ? G.foe : null, prey = foe ? null : soldier(G.prey);
  if (foe) { const at = placeOf(foe), o = foe.person ? null : soldier(foe.id); if (!at) { G.foe = null; return; } _b.copy(at); const d = flat(_b, P), far = d > q.long;
    if (o && o.pilot != null) { if (mayGrab(G, o)) { G.foes = G.foes.filter(f => f.person || f.id !== o.id); G.foe = null; grab(G, o); return; } } else if (d < q.hit[0] && Math.abs(_b.y - P.y) < q.tall + 1 && W.tick - G.struck > q.hit[1] * 60) { smash(G, foe); G.foes = G.foes.filter(f => f.id !== foe.id || f.person !== foe.person); G.foe = null; W.tick % 30 && choose(G); return; }
    mode(APE.run); go(G, at, far ? q.far : q.rush, q.hit[0] - 1, dt); return; }
  if (G.friend >= 0) { const me = pilotOf(G.friend); if (!me || me.gone) { G.friend = -1; return; } const d = flat(me.pos, P); G.mode = APE.run; if (G.gait <= GAIT.run && d < 3.2) { if (d > 0.1) _a.subVectors(P, me.pos).setY(0).normalize(); else _a.copy(G.dir).negate(); _f.copy(P).addScaledVector(_a, 6); G.turn = true; go(G, _f, 5, 0.5, dt); return; } /* (he gives him room) */ if (G.arc || G.gait === GAIT.climb || d > q.keep + (G.gait === GAIT.stand ? 5 : 0) || P.y > topAt(P.x, P.z) + 0.01) go(G, me.pos, d > 60 ? q.far : q.run, q.keep, dt); else { G.gait = GAIT.stand; if (d > 1) { _a.subVectors(me.pos, P).setY(0).normalize(); G.dir.copy(_a); } } return; }
  if (G.perch) { if (!prey) { P.copy(G.home); return; } G.perch = false; if (prey.pos.y < P.y - 12) dropTo(G, prey); }
  if (!prey && G.home) { goHome(G, dt); return; }
  if (!prey) { if (G.mode !== APE.sit) mode(APE.sit); _f.set(PLAY.jail.pad[0], 0, PLAY.jail.pad[1]); const near = G.away || flat(P, _f) < 25; if (near) { _f.x -= 55; _f.z += 35; } /* (not before the station's door, where they let him out) */ G.away = near && !go(G, near ? _f : P, q.run, 2, dt); if (!near) go(G, P, 0, 1, dt); if (W.tick - G.t > 600 && !G.arc) mode(APE.beat); return; }
  if (G.mode !== APE.run) mode(APE.run);
  if (mayGrab(G, prey)) { grab(G, prey); return; }
  const d = flat(prey.pos, P), up = prey.pos.y - P.y;
  if (!G.arc && d < 3 && up > q.reach[1] && up < q.reach[1] + 14 && W.tick % 40 === 0 && P.y <= topAt(P.x, P.z) + 0.01 && hopAt(G, up - q.reach[1] + 3)) return;
  if (!G.arc && d < 4 && up < -6 && W.tick % 20 === 0 && P.y <= topAt(P.x, P.z) + 0.01 && dropTo(G, prey)) return;
  go(G, prey.pos, d > q.long ? q.far : d < q.close ? q.rush : q.run, 1, dt);
}
export function gorillaMix(w, mix) { const G = w.gorilla; mix(-43); mix(G.pos.x); mix(G.pos.y); mix(G.pos.z); mix(G.way.x); mix(G.way.z); mix(G.mode); mix(G.gait); mix(G.t); mix(G.prey); mix(G.held); mix(G.perch ? 1 : 0); mix(G.friend); mix(G.friendT); mix(G.foes.length); mix(G.thrown ? G.thrown.id + 1 : 0); if (G.arc) { mix(G.arc.t0); mix(G.arc.b.x); mix(G.arc.b.y); mix(G.arc.b.z); } if (G.banana) { const B = G.banana; mix(B.by); mix(B.back); mix(B.at.x); mix(B.at.y); mix(B.at.z); } mix(G.tree); if (G.home) { mix(G.home.x); mix(G.home.y); mix(G.home.z); } for (let i = 0; i < w.pilots.length; i++) { mix(G.count[i] || 0); mix(G.wait[i] || 0); mix(G.roused[i]); mix(G.spent[i]); } }
