// The sandbox: a battle of your own changed from inside, by the command's `sbx` field, one op or a short list of them (SBX.most) a command.
// Only a world made with createWorld({ sandbox: true }), or { own: true }, honours it, and nothing but a page makes one: a room server builds its worlds from a
// config that has no such field (server/rooms.mjs), so online the field is refused with `deny`, as the range's `arm` is anywhere else.
//
//   { op: 'giant', at: [x, y, z], size: 0..2, fury: 0..2, face: 0..3 }  a giant standing on the ground under `at` (fury: its own, the room's when left out). A spawn's `at` beyond a wall is put inside the room (SBX.clear)
//   { op: 'bot', at, side: 0 | 1, level: 0..2 }                         a bot that fights for that side (level: its own, the world's difficulty when left out)
//   { op: 'target', at, mover: { half, speed } }                        a target in the range; a mover walks across the room at at's z and height
//   { op: 'weapon', at, kind: 'blade' }                                 a sword lying loose, for anyone with a free hand to pick up
//   { op: 'remove', id } | { op: 'remove', giant }                      a suit (not a pilot's) or a giant taken out of the room
//   { op: 'set', id | giant, frozen, calm, fury, level, weapon, at,    frozen: held still where it is, its brain off (a giant: it stands); calm: a giant's own fury 0, or back to the room's;
//     face, vel, hand, puppet, cmd }                                    level: a bot's; weapon: a loadout (LOADOUTS, DEV_LOADOUTS) issued to the suit, as the range's `arm`; at: moved there;
//                                                                       face: [x, y, z], the way it looks; vel: [x, y, z], its velocity (m/s, at most SBX.speed); whole: true, thawed whole first, with no spawn grace; ice: 'arms' | 'legs' | 'torso', that part frozen as a shot would; gun: n, put on the world's machine gun n; spin: [x, y, z], its body's turn (rad/s, each at most SPIN.max); hand: 'blade' drawn or 'gun';
//                                                                       puppet: its brain off but free to move, doing only what cmd says; cmd: a puppet's keys { guard, grab, line, fire, slash, throw, at }
//                                                                       (guard, grab and line held until changed; fire, slash and throw once; at: [x, y, z], a point it turns to look at)
//   { op: 'set', giant, go | strike | follow | stop | order: null }     a giant's order, in place of its own choice until another or order: null: go: [x, z], walks there and stands;
//                                                                       strike: a soldier's id, hunts and strikes him; follow: { id, d }, keeps d m from him; stop: true, stands where it is
//   { op: 'box', at: [x, y, z], r }                                    every box that meets the ball of radius r round `at` taken out: ropes on it break, whoever stands on it or holds it lets go,
//                                                                       a trunk takes its boughs with it. Never the ground or a river's bed (dig lowers the ground), a giant, or a tree still falling. At most SBX.box.most a op
//   { op: 'box', add: [x, y, z, sx, sy, sz], part }                     a box put in, its middle and its sides, part 'rock' | 'log' | 'wall' | 'bridge' (rock when left out): solid and anchorable, a handhold, no cover an army holds
//   { op: 'dig', at: [x, y, z], r, depth, steps }                       a stepped pit in the ground of a big room (wilds, deepwood) round at's x and z: each SBX.dig.cell column within r lowered by depth,
//                                                                       less in `steps` even steps out to the rim; what stood on a lowered column goes with it, and the room's ground height (groundAt) reads the pit.
//                                                                       A river's bed is never dug. A world holds at most SBX.dig.pits pits: one more is refused (the oldest stay as they are)
//   { op: 'fell', at: [x, y, z], dir: [x, z] }                          the standing trunk nearest `at` (within SBX.fell m of it) torn down as a giant tears one down: it falls along x or z, whichever of dir is the larger, and lands as a log
//   { op: 'clear', keep: [ids] }                                        every suit out of the room but these and the pilots' (as remove takes one out)
//   { op: 'still', on }                                                 everyone but the pilots stops, or goes on (stop.js)
//   { op: 'ghost', into } | { op: 'hand', id, to }                       a player who is Out leaves his body, enters another, or moves one from afar (ghost.js)
//   { op: 'ride', id }                                                  Command Mode's jump: the player, standing, flies a teammate in the fight instead; his suit goes back to its bot
//   { op: 'kit', arms, grenades, mines, mags }                          what everyone carries from now on, issued at once: a loadout, grenades for all, mines for all, spare magazines (-1: guns that never run out), each left as it is when left out
//   { op: 'bodies', s }                                                 how long a frozen bot stays out, in seconds (null: the mode's own), where bots come back
//   { op: 'endless', on }                                                   no score and no clock ends the battle
//   { op: 'brace', on }                                                 the brace draft (brace.js) on or off for this world (the sandbox's drafts row); off, every suit's brace is let go
//   { op: 'crouch', on }                                                the crouch draft on or off for this world (the sandbox's drafts row): Tuck held on a floor, a wall or a star lowers the body; off, every suit stands
//   { op: 'gravity', g }                                                the world's gravity, 0..GRAV.most
//   { op: 'rule', key, value }                                          a tuning number: a table's ('GRAV.pull', 'GIANT.fury', 'BOT_FOREST.cruise.1': the paths the Tune knobs write),
//                                                                       'bots.0' / 'bots.1' (every bot of that side's level) or 'world.gravity'
// Each op answers with an `sbx` event: { op, ok, ...what it made or changed } or { op, ok: false, why }.
// A table is module-wide: a rule op changes it for every world on the page. sandboxReset(w) puts back every number this world's rule ops changed.
import { Quaternion } from 'three';
import { V3, GRAV, LINE, TRIM, GIANT, STRIKE, TUCK, SHOT, SPIN, SBX, AMMO, R, H, HX, HY, SPHERE_R } from './constants.js';
import { FOREST, OUR_ARMY, RIVAL_ARMY, TARGETS_ARMY, BOT_RESPAWN, cleanBotRespawn } from './battles.js';
import { LOADOUTS, DEV_LOADOUTS, isMixed, isTwin, issueLoadout } from './weapons.js';
import { BOT_FOREST } from './forestbot.js';
import { WILDS } from './wilds.js';
import { DEEPWOOD } from './deepwood.js';
import { W, bind, emit } from './ctx.js';
import { makeSoldier, makeArmy, rearm, attach } from './world.js';
import { faceBody, initOrders, botCommand, handBack } from './ai.js';
import { addGiant, putGiant, removeGiant, letFall, boughsOf, fellable, fellTree } from './giants.js';
import { gridOf, near, changeBox, appendBox } from './grid.js';
import { rangeSuit, sleep, thaw } from './modes.js';
import { mount, dismount } from './mg.js';
import { releaseBody } from './physics.js';
import { releaseLine } from './line.js';
import { lowerGuard, freezePart, isActive } from './combat.js';
import { setStill } from './stop.js';
import { ghostOp, handOp } from './ghost.js';

// the tables a rule op may write, by the names the Tune knobs use (src/client/tune.js TABLES)
const TABLES = { LINE, GRAV, TRIM, BOT_FOREST, GIANT, FOREST, WILDS, DEEPWOOD, STRIKE, TUCK, SHOT };
const KEY = /^[A-Za-z_]+(\.[A-Za-z0-9_]+){1,3}$/;

/* ---- the command's field, sanitized: anything malformed is dropped, never thrown ---- */
const num = v => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const place = a => Array.isArray(a) && a.length === 3 && a.every(num) ? a.map(v => clamp(v, -SBX.far, SBX.far)) : null;
const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b ? v : null;
const dir = a => { const p = place(a); if (!p) return null; const l = Math.hypot(...p); return l > 1e-6 ? (Math.abs(l - 1) < 1e-9 ? p : p.map(v => v / l)) : null; }; // (a unit as it came, so an op replays to the last bit)
const speed = v => { const l = Math.hypot(...v); return l > SBX.speed ? v.map(x => x * SBX.speed / l) : v; };
// a puppet's keys: held ones as booleans or a rope hand, edges only when pressed, and a point to look at
const keys = c => { if (!c || typeof c !== 'object') return null; const out = {};
  for (const k of ['guard', 'grab']) if (typeof c[k] === 'boolean') out[k] = c[k]; if (c.line === 0 || c.line === 1 || c.line === -1 || c.line === 2) out.line = c.line;
  for (const k of ['fire', 'slash', 'throw']) if (c[k] === true) out[k] = true; const at = place(c.at); if (at) out.at = at; return Object.keys(out).length ? out : null; };
const ref = (o, out) => { const id = int(o.id, 0, 1e6), g = int(o.giant, 0, 1e6); if ((id == null) === (g == null)) return false; if (id != null) out.id = id; else out.giant = g; return true; };
const OPS = {
  giant: o => { const at = place(o.at); if (!at) return null; return { op: 'giant', at, size: int(o.size, 0, 2) ?? 1, fury: num(o.fury) ? clamp(o.fury, 0, 2) : null, face: int(o.face, 0, 3) ?? 0 }; },
  bot: o => { const at = place(o.at); if (!at) return null; return { op: 'bot', at, side: o.side === 0 ? 0 : 1, level: int(o.level, 0, 2) }; },
  target: o => { const at = place(o.at); if (!at) return null; const m = o.mover, M = SBX.mover;
    return { op: 'target', at, mover: m && typeof m === 'object' && num(m.half) && num(m.speed) ? { half: clamp(m.half, M.half[0], M.half[1]), speed: clamp(m.speed, M.speed[0], M.speed[1]) } : null }; },
  weapon: o => { const at = place(o.at); return at && SBX.lying.includes(o.kind) ? { op: 'weapon', at, kind: o.kind } : null; },
  remove: o => { const out = { op: 'remove' }; return ref(o, out) ? out : null; },
  set: o => { const out = { op: 'set' }; if (!ref(o, out)) return null;
    if (typeof o.frozen === 'boolean') out.frozen = o.frozen; if (typeof o.calm === 'boolean') out.calm = o.calm; if (num(o.fury)) out.fury = clamp(o.fury, 0, 2);
    if (o.order === null) out.order = null; else if (o.stop === true) out.stop = true; else if (int(o.strike, 0, 1e6) != null) out.strike = o.strike;
    else if (o.follow && typeof o.follow === 'object' && int(o.follow.id, 0, 1e6) != null && num(o.follow.d)) out.follow = { id: o.follow.id, d: clamp(o.follow.d, 0, SBX.far) };
    else if (Array.isArray(o.go) && o.go.length === 2 && o.go.every(num)) out.go = o.go.map(v => clamp(v, -SBX.far, SBX.far));
    const lv = int(o.level, 0, 2); if (lv != null) out.level = lv; if (typeof o.weapon === 'string' && (Object.hasOwn(LOADOUTS, o.weapon) && !LOADOUTS[o.weapon].mixed || Object.hasOwn(DEV_LOADOUTS, o.weapon))) out.weapon = o.weapon;
    const at = place(o.at); if (at) out.at = at; const f = dir(o.face); if (f) out.face = f; const v = place(o.vel); if (v) out.vel = speed(v); const sp = place(o.spin); if (sp) out.spin = sp.map(x => clamp(x, -SPIN.max, SPIN.max));
    if (SBX.hands.includes(o.hand)) out.hand = o.hand; if (typeof o.puppet === 'boolean') out.puppet = o.puppet; if (o.whole === true) out.whole = true; if (['arms', 'legs', 'torso'].includes(o.ice)) out.ice = o.ice; const gun = int(o.gun, 0, 3); if (gun != null) out.gun = gun; const c = keys(o.cmd); if (c) out.cmd = c;
    return Object.keys(out).length > 2 ? out : null; },
  clear: o => Array.isArray(o.keep) ? { op: 'clear', keep: o.keep.slice(0, SBX.keep).map(v => int(v, 0, 1e6)).filter(v => v != null) } : o.keep == null ? { op: 'clear', keep: [] } : null,
  ghost: o => o.into === null ? { op: 'ghost', into: null } : int(o.into, 0, 1e6) != null ? { op: 'ghost', into: o.into } : null,
  ride: o => int(o.id, 0, 1e6) != null ? { op: 'ride', id: o.id } : null,
  hand: o => { const id = int(o.id, 0, 1e6), to = place(o.to); return id != null && to ? { op: 'hand', id, to } : null; },
  brace: o => typeof o.on === 'boolean' ? { op: 'brace', on: o.on } : null,
  crouch: o => typeof o.on === 'boolean' ? { op: 'crouch', on: o.on } : null,
  still: o => typeof o.on === 'boolean' ? { op: 'still', on: o.on } : null,
  kit: o => { const out = { op: 'kit' }; if (typeof o.arms === 'string' && Object.hasOwn(LOADOUTS, o.arms)) out.arms = o.arms; for (const k of ['grenades', 'mines']) if (typeof o[k] === 'boolean') out[k] = o[k]; const n = int(o.mags, -1, AMMO.most); if (n != null) out.mags = n; return Object.keys(out).length > 1 ? out : null; },
  bodies: o => o.s === null || cleanBotRespawn(o.s) != null ? { op: 'bodies', s: o.s } : null,
  endless: o => o.on === false ? { op: 'endless', on: false } : { op: 'endless' },
  gravity: o => num(o.g) ? { op: 'gravity', g: clamp(o.g, 0, GRAV.most) } : null,
  box: o => { const B = SBX.box;
    if (Array.isArray(o.add) && o.add.length === 6 && o.add.every(num)) return { op: 'box', add: o.add.map((v, i) => i < 3 ? clamp(v, -SBX.far, SBX.far) : clamp(v, B.size[0], B.size[1])), part: B.parts.includes(o.part) ? o.part : 'rock' };
    const at = place(o.at); return at && num(o.r) ? { op: 'box', at, r: clamp(o.r, 0.1, B.r) } : null; },
  dig: o => { const at = place(o.at), D = SBX.dig; if (!at || !num(o.r) || !num(o.depth)) return null; return { op: 'dig', at, r: clamp(o.r, D.r[0], D.r[1]), depth: clamp(o.depth, D.depth[0], D.depth[1]), steps: int(o.steps, 1, D.steps) ?? 3 }; },
  fell: o => { const at = place(o.at); if (!at || !Array.isArray(o.dir) || o.dir.length !== 2 || !o.dir.every(num) || (o.dir[0] === 0 && o.dir[1] === 0)) return null; return { op: 'fell', at, dir: o.dir.map(v => clamp(v, -1e3, 1e3)) }; },
  rule: o => { if (typeof o.key !== 'string' || !KEY.test(o.key) || !num(o.value)) return null; const t = o.key.split('.')[0];
    return Object.hasOwn(TABLES, t) || t === 'bots' || t === 'world' ? { op: 'rule', key: o.key, value: clamp(o.value, 0, SBX.rule) } : null; },
};
// one op, or a list of them, as it came -> a list of at most SBX.most clean ops, or null when none is left
export function sanitizeSbx(raw) {
  const list = Array.isArray(raw) ? raw.slice(0, SBX.most) : raw && typeof raw === 'object' ? [raw] : [];
  const out = []; for (const o of list) { if (!o || typeof o !== 'object' || typeof o.op !== 'string' || !Object.hasOwn(OPS, o.op)) continue; const c = OPS[o.op](o); if (c) out.push(c); }
  return out.length ? out : null;
}

/* ---- applied, in the tick, by the pilot who sent it (world.applyPilot) ---- */
const say = (p, op, data) => emit('sbx', { pilot: p ? p.id : -1, op, ok: true, ...data });
const no = (p, op, why) => emit('sbx', { pilot: p ? p.id : -1, op, ok: false, why });
const suit = id => W.soldiers[id] || null;
const giantOf = i => { const g = W.giants && W.giants[i]; return g && !g.gone ? g : null; };
const inRange = () => W.arena === 'range';
// the army a side's sandbox bots fight in: one of their own a side, made the first time, that thinks (an army of the range's does not) and that no commander orders about
function botArmy(side) {
  const k = W.sbxArmies || (W.sbxArmies = [null, null]); if (k[side] != null) return W.armies[k[side]];
  const a = makeArmy(W, side ? RIVAL_ARMY : OUR_ARMY, W.armies.length, side, 'sandbox'); initOrders(a); k[side] = a.id; return a;
}
// A place brought inside the room's walls, m clear of them: a box room's six walls and the ground where it has one, a ball's glass and its two flat hubs.
// A place already inside comes back as it was given, to the bit, so a scene that spawns inside the room replays as it did
const _in = V3();
function inRoom(at, m) {
  const p = _in.set(...at); p.z = clamp(p.z, m - H, H - m);
  if (W.round) { const l = p.length(); if (l > SPHERE_R - m) p.multiplyScalar((SPHERE_R - m) / l); }
  else { p.x = clamp(p.x, m - HX, HX - m); p.y = clamp(p.y, (W.groundAt ? W.groundAt(p.x, p.z) : -HY) + m, HY - m); }
  return p.toArray();
}
// a giant stands as far from a wall as it may walk to one (giants.js free): half its body and SBX.clear.giant
function addGiantIn(o) {
  const at = inRoom(o.at, 0), g = addGiant(W, at[0], at[2], o.face, o.size), to = inRoom(at, GIANT.torso[0] / 2 * g.kw + SBX.clear.giant);
  if (to[0] !== at[0] || to[2] !== at[2]) putGiant(W, g, to[0], to[2]); return g;
}
function addBot(o) {
  const a = botArmy(o.side), s = makeSoldier(W, a, 0, a.soldiers.length); issueLoadout(s, W); a.soldiers.push(s); a.toons[0].push(s); W.soldiers.push(s);
  s.sbxBot = true; s.home = V3(...inRoom(o.at, R)); s.path = null; s.backAt = null; s.pos.copy(s.home); s.vel.set(0, 0, 0); s.grab = true; s.ai.level = o.level; s.ai.think = 0; faceBody(s); return s;
}
// a target of the range: standing where it is put, or walking its path across the room at that place's z and height over the floor
function addTarget(o) {
  const a = W.armies.find(x => x.side === 1 && x.name === TARGETS_ARMY.name), floor = -HY + R + 0.02;
  const at = inRoom(o.at, R); // (a mover's path is as wide as the room at the most)
  return rangeSuit(W, a, V3(...at), o.mover ? [at[2], Math.max(0, at[1] - floor), Math.min(o.mover.half, HX - R), o.mover.speed, 0] : null, true);
}
// a suit held still (frozen) stays where it is, whatever pushes it, and does nothing of its own
function hold(s, on) {
  if (on) { s.pin = s.pos.clone(); s.vel.set(0, 0, 0); s.ai.think = 1e9; s.ai.cmd = botCommand(); s.crawl = null; } else { s.pin = null; s.ai.think = 0; }
}
// the way a suit looks, on the command it is steered by (a pilot's is its own input's): the command's q is a camera's, looking along -Z
const _d = V3(), _f = V3(), _q = new Quaternion(), FWD = V3(0, 0, -1);
function look(s, d) {
  _f.set(...d); if (_f.z > 0.9999) _q.set(0, 1, 0, 0); else _q.setFromUnitVectors(FWD, _f);
  const c = s.ai.cmd; c.q = _q.toArray(); c.aim = _f.toArray(); s.aim.copy(_f);
}
function setSuit(p, o, s) {
  const done = {}; if (o.whole) { if (s.mount != null) dismount(s, 'let go'); thaw(s); s.shieldT = -99; done.whole = true; }
  if (o.at) { s.pos.set(...o.at); s.vel.set(0, 0, 0); s.contact = null; s.crawl = null; s.path = null; if (s.home) s.home.copy(s.pos); if (s.pin) s.pin.copy(s.pos); done.at = o.at; }
  if (o.frozen != null) { hold(s, o.frozen); done.frozen = o.frozen; }
  if (o.level != null) { s.ai.level = o.level; done.level = o.level; }
  if (o.weapon && !isMixed(W)) { rearm(s, o.weapon); done.weapon = o.weapon; }
  if (o.vel) { s.vel.set(...o.vel); done.vel = o.vel; } // (a suit held still stays held: the hold takes it back off)
  if (o.ice) { freezePart(s, o.ice, null); done.ice = o.ice; }
  if (o.spin) { s.spin.set(...o.spin); done.spin = o.spin; }
  if (o.hand) { if (o.hand === 'blade') { s.blade = true; s.stowed = false; } s.hand = o.hand; done.hand = o.hand; }
  if (o.puppet != null) { s.puppet = o.puppet; if (o.puppet) { s.ai.cmd = botCommand(); s.ai.coil = null; s.crawl = null; s.grab = false; s.contact = null; s.swing = null; } done.puppet = o.puppet; }
  if (o.gun != null) { const g = W.guns && W.guns[o.gun]; if (!g || g.by != null && g.by !== s.id) return no(p, 'set', 'No free machine gun there'); if (g.by !== s.id) { if (s.mount != null) dismount(s, 'let go'); mount(s, g, true); } done.gun = o.gun; }
  if (o.face) { look(s, o.face); done.face = o.face; }
  if (o.cmd) { if (!s.puppet || s.pilot != null) return no(p, 'set', 'Only a puppet takes keys'); const c = s.ai.cmd, k = o.cmd;
    if (k.at) { _d.set(...k.at).sub(s.pos); if (_d.lengthSq() > 1e-12) look(s, _d.normalize().toArray()); }
    for (const f of ['guard', 'grab', 'line', 'fire', 'slash', 'throw']) if (k[f] != null) c[f] = k[f]; done.cmd = k; }
  return say(p, 'set', { id: s.id, ...done });
}
// a giant's own fury: its temper times the room's (giants.js fz). The madness itself (sprints, smell, eating) is the room's: in a calm room a giant's fury changes nothing
const temperFor = f => GIANT.fury > 0 ? f / GIANT.fury : 1;
function setGiant(p, o, g) {
  const done = {}, ord = o.go ? { go: [...o.go] } : o.strike != null ? { strike: o.strike } : o.follow ? { follow: { ...o.follow } } : o.stop ? { stop: true } : o.order === null ? null : undefined;
  const who = ord ? ord.strike ?? (ord.follow && ord.follow.id) : null; if (who != null && !suit(who)) return no(p, 'set', 'No such suit');
  // (an order taken back gives the giant its own choice again, from standing)
  if (ord !== undefined) { if (!ord && g.order) { g.hunt = 0; g.target = -1; g.waitT = W.time + 2; } g.order = ord; done.order = ord; }
  if (o.at && putGiant(W, g, o.at[0], o.at[2])) done.at = g.pos.toArray();
  if (o.frozen != null) { g.still = o.frozen; if (o.frozen) { g.act = null; g.hunt = 0; g.target = -1; } done.frozen = o.frozen; }
  if (o.calm != null || o.fury != null) { g.kind.temper = o.calm ? 0 : temperFor(o.fury ?? GIANT.fury); done.fury = GIANT.fury * g.kind.temper; }
  return say(p, 'set', { giant: g.i, ...done });
}
/* ---- the room's boxes changed: taken out, put in, the ground dug, a tree felled. Each change of boxes is written in W.edits ({ kind, n, x0, z0, x1, z1 }: what and where, over the
   ground), which the hash folds in and the page redraws from (render.js); a world no op changed has none ---- */
const SINK = -1000, KEEP = { ground: 1, bed: 1, giant: 1, gone: 1 }, _nb = [];
const takeable = b => !KEEP[b.part] && !(b.felled && !b.felled.landed);
// box b gone for good: whatever was on it lets go, and it is sunk far under the room, a speck, where nothing meets it (as a felled tree's boughs are)
function sink(b) { letFall(b); b.part = 'gone'; changeBox(W.stars, b, b.c.x, SINK, b.c.z, 0.05, 0.05, 0.05); if (TOUCH) TOUCH.add(b); }
// boxes taken out (a trunk with its boughs), in the order of the list; the cover an army holds loses them. Returns the rectangle they stood on, or null for none
function takeBoxes(list) {
  const out = new Set(); for (const b of list) { if (!takeable(b) || out.has(b)) continue; out.add(b); if (b.part === 'trunk') for (const c of boughsOf(b)) if (takeable(c)) out.add(c); }
  if (!out.size) return null; const done = [...out].sort((a, b) => a.i - b.i), r = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
  for (const b of done) { r.x0 = Math.min(r.x0, b.min.x); r.z0 = Math.min(r.z0, b.min.z); r.x1 = Math.max(r.x1, b.max.x); r.z1 = Math.max(r.z1, b.max.z); }
  for (const b of done) sink(b); if (W.cover.some(b => b.part === 'gone')) W.cover = W.cover.filter(b => b.part !== 'gone'); r.n = done.length; return r;
}
const edit = (kind, r) => { (W.edits || (W.edits = [])).push({ kind, n: r.n, x0: r.x0, z0: r.z0, x1: r.x1, z1: r.z1 }); };
// a box put in at the end of the list, filed in the grid where it is (grid.js appendBox: no grid built again)
function putIn(x, y, z, sx, sy, sz, part) {
  const c = V3(x, y, z), h = V3(sx / 2, sy / 2, sz / 2), st = { i: W.stars.length, c, h, min: c.clone().sub(h), max: c.clone().add(h), part }; if (part === 'ground') st.minor = true;
  W.stars.push(st); appendBox(W.stars, st); W.added = (W.added || 0) + 1; if (TOUCH) TOUCH.add(st); return st;
}
// the boxes whose footprint meets [ax, bx] x [az, bz], copied out of the grid (taking boxes out changes its cells)
const boxesIn = (ax, az, bx, bz) => Array.from(near(gridOf(W), ax, az, bx, bz, _nb), k => W.stars[k]);
function boxOp(p, o) {
  if (W.round && (o.add || !TOUCH)) return no(p, 'box', 'Only in a room of boxes'); // (a glass-ball room: only a world reshaped from outside (editWorld) loses its stars, and none is put in)
  if (o.add) { if ((W.added || 0) >= SBX.box.added) return no(p, 'box', 'No more boxes here'); const [x, y, z, sx, sy, sz] = o.add, st = putIn(x, y, z, sx, sy, sz, o.part);
    edit('add', { n: 1, x0: st.min.x, z0: st.min.z, x1: st.max.x, z1: st.max.z }); return say(p, 'box', { add: st.i, part: o.part }); }
  const [x, y, z] = o.at, r = o.r, meets = b => { const dx = x - clamp(x, b.min.x, b.max.x), dy = y - clamp(y, b.min.y, b.max.y), dz = z - clamp(z, b.min.z, b.max.z); return dx * dx + dy * dy + dz * dz < r * r; };
  const got = takeBoxes(boxesIn(x - r, z - r, x + r, z + r).filter(b => takeable(b) && meets(b)).slice(0, SBX.box.most)); if (!got) return no(p, 'box', 'Nothing there to take out');
  edit('box', got); return say(p, 'box', { n: got.n });
}
// a stepped pit: every ground box it meets cut into the rest of the box (up to four boxes round the pit's square) and the square's columns, at their new heights, merged where they are level.
// groundAt reads W.dig, the pit's columns by their cell, before the room's own ground
const cellKey = (i, j) => (i + 32768) * 65536 + (j + 32768);
function lay(base) { // (the first pit: the room's ground height read through the pits from now on)
  const dig = new Map(); Object.defineProperty(W, 'dig', { value: dig, enumerable: false, configurable: true });
  Object.defineProperty(W, 'groundAt', { value: (x, z) => { const v = dig.get(cellKey(Math.floor(x / SBX.dig.cell), Math.floor(z / SBX.dig.cell))); return v !== undefined ? v : base(x, z); }, enumerable: false, configurable: true });
}
function digOp(p, o) {
  const D = SBX.dig, C = D.cell, [x, , z] = o.at, { r, depth, steps } = o;
  if (!W.groundAt || W.round) return no(p, 'dig', 'No ground to dig here');
  if (W.edits && W.edits.filter(e => e.kind === 'dig').length >= D.pits) return no(p, 'dig', `No more pits here (${D.pits} at most)`);
  const i0 = Math.floor((x - r) / C), i1 = Math.floor((x + r) / C), j0 = Math.floor((z - r) / C), j1 = Math.floor((z + r) / C), X0 = i0 * C, X1 = (i1 + 1) * C, Z0 = j0 * C, Z1 = (j1 + 1) * C;
  // how far each column of the square goes down: depth in the middle, a step less each `r / steps` out, nothing past r
  const drop = (i, j) => { const d = Math.hypot((i + 0.5) * C - x, (j + 0.5) * C - z); return d < r ? depth * Math.ceil(steps * (1 - d / r)) / steps : 0; };
  const on = a => Math.abs(a / C - Math.round(a / C)) < 1e-6; // (a ground box on the columns' grid: every room's is)
  const ground = boxesIn(X0, Z0, X1, Z1).filter(b => b.part === 'ground' && b.max.x > X0 + 1e-6 && b.min.x < X1 - 1e-6 && b.max.z > Z0 + 1e-6 && b.min.z < Z1 - 1e-6 && on(b.min.x) && on(b.max.x) && on(b.min.z) && on(b.max.z));
  const lowered = [], made = [], was = W.stars.length;
  for (const g of ground) {
    const gx0 = g.min.x, gx1 = g.max.x, gz0 = g.min.z, gz1 = g.max.z, ox0 = Math.max(gx0, X0), ox1 = Math.min(gx1, X1), oz0 = Math.max(gz0, Z0), oz1 = Math.min(gz1, Z1), y0 = g.min.y, top = g.max.y, least = y0 + D.keep;
    const a0 = Math.round(ox0 / C), a1 = Math.round(ox1 / C) - 1, b0 = Math.round(oz0 / C), b1 = Math.round(oz1 / C) - 1, H = [];
    let any = false; for (let j = b0; j <= b1; j++) { const row = []; for (let i = a0; i <= a1; i++) { const d = drop(i, j), t = d > 0 ? Math.max(least, top - d) : top; if (t < top) any = true; row.push(t); } H.push(row); }
    if (!any) continue;
    sink(g); const box = (ax, az, bx, bz, t) => { if (bx > ax && bz > az) made.push(putIn((ax + bx) / 2, (y0 + t) / 2, (az + bz) / 2, bx - ax, t - y0, bz - az, 'ground')); };
    // the rest of the box, round the square: the strips beside it whole along z, then the pieces before and behind it
    box(gx0, gz0, ox0, gz1, top); box(ox1, gz0, gx1, gz1, top); box(ox0, gz0, ox1, oz0, top); box(ox0, oz1, ox1, gz1, top);
    // the square: runs of level columns along x, a run carried on down the rows while the next row has the same run
    let open = []; const close = l => { for (const u of l) box(u.a * C, u.b * C, (u.e + 1) * C, (u.f + 1) * C, u.t); };
    for (let j = b0; j <= b1; j++) { const row = H[j - b0], runs = []; for (let i = a0; i <= a1;) { let e = i; while (e + 1 <= a1 && row[e + 1 - a0] === row[i - a0]) e++; runs.push({ a: i, e, t: row[i - a0] }); i = e + 1; }
      const next = []; for (const u of runs) { const k = open.findIndex(v => v.a === u.a && v.e === u.e && v.t === u.t); if (k >= 0) { const v = open.splice(k, 1)[0]; v.f = j; next.push(v); } else next.push({ ...u, b: j, f: j }); }
      close(open); open = next; }
    close(open);
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) { const t = H[j - b0][i - a0]; if (t < top) lowered.push([i, j, t, top]); }
  }
  if (!lowered.length) return no(p, 'dig', 'No ground to dig there');
  if (!W.dig) lay(W.groundAt); for (const [i, j, t] of lowered) { W.dig.set(cellKey(i, j), t); if (TOUCH) PITS.push([i, j, t]); }
  // what stood on a lowered column (its footprint's middle over it, its foot no higher than a metre over the old ground) goes with the ground under it
  const cols = new Map(lowered.map(([i, j, , top]) => [cellKey(i, j), top])), stood = boxesIn(X0, Z0, X1, Z1).filter(b => { if (b.i >= was || !takeable(b)) return false; const t = cols.get(cellKey(Math.floor(b.c.x / C), Math.floor(b.c.z / C))); return t !== undefined && b.min.y < t + 1; });
  const gone = takeBoxes(stood); edit('dig', { n: made.length + (gone ? gone.n : 0), x0: Math.min(X0, gone ? gone.x0 : X0), z0: Math.min(Z0, gone ? gone.z0 : Z0), x1: Math.max(X1, gone ? gone.x1 : X1), z1: Math.max(Z1, gone ? gone.z1 : Z1) });
  return say(p, 'dig', { at: [x, z], columns: lowered.length, boxes: made.length, gone: gone ? gone.n : 0 });
}
function fellOp(p, o) {
  const [x, y, z] = o.at, R0 = SBX.fell; let best = null, bd = Infinity;
  for (const b of boxesIn(x - R0, z - R0, x + R0, z + R0)) { if (!fellable(b)) continue; const d = Math.hypot(x - clamp(x, b.min.x, b.max.x), y - clamp(y, b.min.y, b.max.y), z - clamp(z, b.min.z, b.max.z)); if (d <= R0 && d < bd) { bd = d; best = b; } }
  if (!best) return no(p, 'fell', 'No standing trunk there');
  const [dx, dz] = o.dir, dir = Math.abs(dx) >= Math.abs(dz) ? [dx < 0 ? -1 : 1, 0] : [0, dz < 0 ? -1 : 1];
  const boughs = TOUCH ? boughsOf(best) : null; fellTree(null, best, dir); if (TOUCH) { TOUCH.add(best); for (const b of boughs) TOUCH.add(b); FALLS.push(best.felled); }
  return say(p, 'fell', { star: best.i, dir });
}
/* ---- a live world reshaped from outside its battle (server/extras.mjs: a server plug-in's own call, never a player's command): the box, dig and fell ops above in any world, a room's included.
   Every change is written in w.edLog as rows a room's people are sent (net/protocol.js, a snapshot's `ed`) and a mirror copies (applyEdits):
     [0, star, x, y, z, hx, hy, hz, part]   a box as it is now (star === the list's length: one put in)
     [1, i, j, top]                          a pit's column (SBX.dig.cell a side) and the ground height there
     [2, star, dx, dz, t0, T, h, th, len, x, z, y0]   a trunk falling (as giants.js fellTree writes it); it lands as a log when the world's clock reaches t0 + T
   A glass-ball room (the Sphere, the Deep, the Hull) has no ground and no trunks: there a box op takes its stars and pieces out, and nothing is put in. A world nobody reshaped has no edLog ---- */
let TOUCH = null; const PITS = [], FALLS = [], EDIT_OPS = { box: 1, dig: 1, fell: 1 }, EDIT_PARTS = new Set(['gone', 'ground', 'bed', 'rock', 'log', 'wall', 'bridge', 'trunk', 'bough', 'root', 'stump']);
const e3 = v => Math.round(v * 1000) / 1000;
// o: { op: 'box' | 'dig' | 'fell', ... } as a sandbox op. Returns what the op answers ({ ok, ... }) and how many rows it wrote, or null for an op that is not one of them
export function editWorld(w, raw) {
  const o = raw && EDIT_OPS[raw.op] ? OPS[raw.op](raw) : null; if (!o) return null;
  bind(w); const ev = w.events.length, rows = []; let said = null; TOUCH = new Set(); PITS.length = 0; FALLS.length = 0;
  try { apply(null, o); } finally {
    for (const b of [...TOUCH].sort((a, c) => a.i - c.i)) rows.push([0, b.i, e3(b.c.x), e3(b.c.y), e3(b.c.z), e3(b.h.x), e3(b.h.y), e3(b.h.z), b.part || '']);
    for (const [i, j, t] of PITS) rows.push([1, i, j, e3(t)]);
    for (const f of FALLS) rows.push([2, f.star, f.dir[0], f.dir[1], f.t0, f.T, f.h, f.th, f.len, f.x, f.z, f.y0]);
    TOUCH = null; PITS.length = 0; FALLS.length = 0;
    for (let k = w.events.length - 1; k >= ev; k--) if (w.events[k].type === 'sbx') { said = said || w.events[k]; w.events.splice(k, 1); } // (the op's own answer is the caller's, not the room's)
    if (rows.length) (w.edLog || (w.edLog = [])).push(...rows);
  }
  return { ...(said || { ok: false }), rows: rows.length };
}
// rows from w.edLog, copied into a mirror of the world they were written in, in order; `from` the place of the first in the log. Rows it has already are skipped, and a gap stops it
export function applyEdits(w, from, rows) {
  if (!Number.isInteger(from) || from < 0 || !Array.isArray(rows)) return 0; const had = w.edIn || 0; if (from > had) return 0;
  bind(w); const fin = (...a) => a.every(Number.isFinite), stars = w.stars, rect = { n: 0, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity }, grow = b => { if (b.min.y < SINK / 2) return; rect.x0 = Math.min(rect.x0, b.min.x); rect.z0 = Math.min(rect.z0, b.min.z); rect.x1 = Math.max(rect.x1, b.max.x); rect.z1 = Math.max(rect.z1, b.max.z); };
  let n = 0;
  for (let k = had - from; k < rows.length; k++) {
    const r = rows[k]; n++; if (!Array.isArray(r)) continue;
    if (r[0] === 0) { const [, i, x, y, z, hx, hy, hz, part] = r; if (!Number.isInteger(i) || i < 0 || i > stars.length || !fin(x, y, z, hx, hy, hz) || !EDIT_PARTS.has(part) && part !== '') continue;
      let b = stars[i]; if (!b) { const c = V3(x, y, z), h = V3(hx, hy, hz); b = { i, c, h, min: c.clone().sub(h), max: c.clone().add(h) }; if (part === 'ground') b.minor = true; stars.push(b); appendBox(stars, b); }
      else { grow(b); changeBox(stars, b, x, y, z, hx, hy, hz); }
      if (part) b.part = part; else delete b.part; grow(b); rect.n++; continue; }
    if (r[0] === 1) { const [, i, j, t] = r; if (!Number.isInteger(i) || !Number.isInteger(j) || !fin(t) || !w.groundAt) continue; if (!w.dig) lay(w.groundAt); w.dig.set(cellKey(i, j), t); const C = SBX.dig.cell;
      rect.x0 = Math.min(rect.x0, i * C); rect.z0 = Math.min(rect.z0, j * C); rect.x1 = Math.max(rect.x1, (i + 1) * C); rect.z1 = Math.max(rect.z1, (j + 1) * C); continue; }
    if (r[0] === 2) { const [, star, dx, dz, t0, T, h, th, len, x, z, y0] = r, st = stars[star]; if (!st || !fin(dx, dz, t0, T, h, th, len, x, z, y0)) continue;
      const rec = { star, dir: [dx, dz], by: -1, t0, T, h, th, len, x, z, y0, boughs: [], landed: false }; st.felled = rec; (w.felled || (w.felled = [])).push(rec); continue; }
  }
  w.edIn = had + n; if (rect.n || rect.x1 > rect.x0) (w.edits || (w.edits = [])).push({ kind: 'net', n: rect.n, x0: rect.x0, z0: rect.z0, x1: rect.x1, z1: rect.z1 });
  return n;
}
// a mirror's trunks a row felled, landed as logs once its clock (the snapshot's) has reached their time: the box as giants.js landTree lays it
export function landEdits(w) {
  if (!w.felled) return; for (const rec of w.felled) { if (rec.landed || rec.by >= 0 || w.time < rec.t0 + rec.T) continue; const st = w.stars[rec.star]; if (!st) continue; bind(w);
    const sg = rec.dir[0] || rec.dir[1], h2 = rec.th / 2, hl = (rec.len + h2) / 2, mid = sg * (rec.len - h2) / 2, cy = rec.y0 + h2; st.part = 'log'; rec.landed = true;
    if (rec.dir[0]) changeBox(w.stars, st, rec.x + mid, cy, rec.z, hl, h2, h2); else changeBox(w.stars, st, rec.x, cy, rec.z + mid, h2, h2, hl);
    (w.edits || (w.edits = [])).push({ kind: 'net', n: 1, x0: st.min.x, z0: st.min.z, x1: st.max.x, z1: st.max.z }); }
}
// a table's number by its path, only where a number already is. Returns false when there is none
function writeRule(key, v) {
  const p = key.split('.'); let o = TABLES[p[0]];
  for (let i = 1; i < p.length - 1; i++) { if (!o || typeof o !== 'object' || !Object.hasOwn(o, p[i])) return false; o = o[p[i]]; }
  const f = p[p.length - 1]; if (!o || typeof o !== 'object' || !Object.hasOwn(o, f) || typeof o[f] !== 'number') return false;
  const was = W.sbxWas || (W.sbxWas = {}); if (!Object.hasOwn(was, key)) was[key] = o[f]; o[f] = v; return true;
}
function takeOut(s) {
  for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l); if (s.hold) releaseBody(s); lowerGuard(s); s.arc = null;
  sleep(s); s.gone = true; s.path = null; s.pin = null; s.backAt = null; s.puppet = false; s.ai.think = 1e9;
}
function apply(p, o) {
  const op = o.op;
  if (op === 'giant') { if (!(W.gravity > 0)) return no(p, op, 'Giants stand only where there is gravity'); const g = addGiantIn(o);
    if (o.fury != null) g.kind.temper = temperFor(o.fury); return say(p, op, { giant: g.i, at: g.pos.toArray(), size: o.size, fury: GIANT.fury * g.kind.temper }); }
  if (op === 'bot') { const s = addBot(o); return say(p, op, { id: s.id, side: o.side, level: o.level, at: s.pos.toArray() }); }
  if (op === 'target') { if (!inRange()) return no(p, op, 'Targets stand only in the range'); const s = addTarget(o); return say(p, op, { id: s.id, mover: !!s.path, at: s.pos.toArray() }); }
  if (op === 'weapon') { const b = { id: W.bladeSeq++, owner: -1, army: -1, state: 'loose', t: W.time, pos: V3(...inRoom(o.at, SBX.clear.weapon)), vel: V3(), dir: V3(0, -1, 0) }; W.blades.push(b); return say(p, op, { kind: o.kind, b: b.id, at: b.pos.toArray() }); }
  if (op === 'remove') {
    if (o.giant != null) { const g = giantOf(o.giant); if (!g) return no(p, op, 'No such giant'); removeGiant(W, g); return say(p, op, { giant: g.i }); }
    const s = suit(o.id); if (!s || s.gone) return no(p, op, 'No such suit'); if (s.pilot != null) return no(p, op, 'A pilot\'s suit stays');
    takeOut(s); return say(p, op, { id: s.id });
  }
  if (op === 'set') {
    if (o.giant != null) { const g = giantOf(o.giant); return g ? setGiant(p, o, g) : no(p, op, 'No such giant'); }
    const s = suit(o.id); return s && !s.gone ? setSuit(p, o, s) : no(p, op, 'No such suit');
  }
  if (op === 'clear') { const keep = new Set(o.keep); let n = 0; for (const s of W.soldiers) if (!s.gone && s.pilot == null && !keep.has(s.id)) { takeOut(s); n++; } return say(p, op, { n }); }
  if (op === 'ghost') { const from = p.soldier.id, why = ghostOp(p, o.into, attach); return why ? no(p, op, why) : say(p, op, { into: o.into, from, home: p.home ?? null }); }
  if (op === 'ride') { const s = suit(o.id), from = p.soldier; if (!s || s.gone || s.orb || s.dormant || !isActive(s)) return no(p, op, 'Nobody there'); if (s.army !== p.army) return no(p, op, 'Not one of yours'); if (s.pilot != null) return no(p, op, 'Somebody is in there'); if (p.ghost || p.home != null) return no(p, op, 'Not while you are out of your body');
    if (from.pilot === p.id) { handBack(from, p.cmd); from.ai.think = 0; from.ai.goal = null; from.ai.target = null; } attach(p, s); return say(p, op, { id: s.id, from: from.id }); }
  if (op === 'hand') { const s = suit(o.id); return !s || s.gone || s.orb || s.dormant || s.pilot != null ? no(p, op, 'Nobody to take hold of') : handOp(s, o.to); } // (no word when it works: it is sent every tick)
  if (op === 'still') { setStill(o.on); return say(p, op, { on: o.on }); }
  if (op === 'kit') { const L = o.arms ? LOADOUTS[o.arms] : null; if (L) { W.arms = o.arms; W.twin = isTwin(W); }
    for (const k of ['grenades', 'mines']) if (o[k] != null) { if (o[k]) W[k + 'On'] = true; else delete W[k + 'On']; }
    if (o.mags != null) { if (o.mags < 0) { delete W.ammo; W.mags = []; for (const s of W.soldiers) { s.am = null; s.rl = 0; s.rlK = null; s.topping = false; } } else W.ammo = o.mags; }
    for (const s of W.soldiers) if (!s.gone && !s.zombie && !s.orb && !s.army.inert && s.mount == null) { lowerGuard(s); s.arc = null; s.windup = null; s.windT = -1; s.cutT = -1; s.cutAim = null; s.guardN = 0; s.tapped = false; s.fireCd = 0; issueLoadout(s); }
    return say(p, op, { arms: W.arms, grenades: !!W.grenadesOn, mines: !!W.minesOn, mags: W.ammo ?? -1 }); }
  if (op === 'bodies') { if (!W.arena || W.def.respawn == null || W.gravity > 0) return no(p, op, 'Nobody floats there'); const out = o.s ?? (W.def.team === 1 ? null : BOT_RESPAWN.out); if (out == null) delete W.botOut; else W.botOut = out; return say(p, op, { s: out }); }
  if (op === 'endless') { // (off: the limits it had, the clock no further on than it was)
    const was = W.limits; if (o.on === false) { if (!was) return no(p, op, 'It has its limits'); W.def = was.def; W.timeLimit = was.timeLimit; W.stopT = (W.stopT || 0) + W.time - was.t; W.timeLimit += W.time - was.t; W.limits = null; return say(p, op, { on: false }); }
    if (!was) W.limits = { def: W.def, timeLimit: W.timeLimit, t: W.time }; W.def = { ...W.def, scoreTo: Infinity, timeLimit: Infinity }; W.timeLimit = Infinity; return say(p, op, {}); }
  if (op === 'crouch') { if (o.on) W.crouch = true; else { delete W.crouch; for (const s of W.soldiers) s.crouched = false; } return say(p, op, { on: !!W.crouch }); }
  if (op === 'brace') { if (o.on) W.brace = true; else { delete W.brace; for (const s of W.soldiers) s.braceT = -1; } return say(p, op, { on: !!W.brace }); }
  if (op === 'box') return boxOp(p, o);
  if (op === 'dig') return digOp(p, o);
  if (op === 'fell') return fellOp(p, o);
  if (op === 'gravity') { W.gravity = o.g; return say(p, op, { g: o.g }); }
  if (op === 'rule') {
    const [t, f] = o.key.split('.');
    if (t === 'world') { if (f !== 'gravity') return no(p, op, 'No such number'); W.gravity = Math.min(o.value, GRAV.most); return say(p, op, { key: o.key, value: W.gravity }); }
    if (t === 'bots') { const side = f === '0' ? 0 : f === '1' ? 1 : -1, lv = Math.round(o.value); if (side < 0 || lv > 2) return no(p, op, 'No such number'); for (const s of W.soldiers) if (s.army.side === side && s.pilot == null) s.ai.level = lv; return say(p, op, { key: o.key, value: lv }); }
    return writeRule(o.key, o.value) ? say(p, op, { key: o.key, value: o.value }) : no(p, op, 'No such number');
  }
}
export function applySandbox(p, ops) { for (const o of ops) apply(p, o); }
// after the bodies have moved: a suit held still is put back where it was held
export function sandboxStep() { for (const s of W.soldiers) if (s.pin) { s.pos.copy(s.pin); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); } }
// every table number this world's rule ops changed, back to what it was before the first of them. For the page, when its sandbox battle ends
export function sandboxReset(w) {
  bind(w); const was = w.sbxWas; if (!was) return 0; let n = 0;
  for (const key of Object.keys(was)) { const p = key.split('.'); let o = TABLES[p[0]]; for (let i = 1; i < p.length - 1; i++) o = o[p[i]]; o[p[p.length - 1]] = was[key]; n++; }
  w.sbxWas = null; return n;
}
