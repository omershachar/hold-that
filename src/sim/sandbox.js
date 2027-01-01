// The sandbox: a battle of your own changed from inside, by the command's `sbx` field, one op or a short list of them (SBX.most) a command.
// Only a world made with createWorld({ sandbox: true }), or { own: true }, honours it, and nothing but a page makes one: a room server builds its worlds from a
// config that has no such field (server/rooms.mjs), so online the field is refused with `deny`.
//
//   { op: 'bot', at, side: 0 | 1, level: 0..2 }                         a bot that fights for that side (level: its own, the world's difficulty when left out)
//   { op: 'cop' } | { op: 'cop', off: true }                             a policeman more, near the player who asks, in any room and at any moment (police.js); off: every one put in this way goes
//   { op: 'cop', call: id }                                             the police are called on that suit: they come for him, take him to jail, and he is out of the battle for good
//     cuff: true                                                       (what the game sends) he is cuffed and held by both arms on the way; without it they are as they were in 0.84.0, for its recordings
//   { op: 'cop', after: id | null }                                     they all go after that suit from now on; null: after the player who asks
//     brawl: true (bot and cop)                                        in a city where games wait (games.js) nobody is hurt but in a game: this lets who is put in this way, and the player against him, fight all the same
//   { op: 'weapon', at, kind: 'blade' }                                 a sword lying loose, for anyone with a free hand to pick up
//   { op: 'remove', id }                                                a suit (not a pilot's) taken out of the room
//   { op: 'set', id, frozen, level, weapon, at,                         frozen: held still where it is, its brain off;
//     face, vel, hand, puppet, cmd }                                    level: a bot's; weapon: a loadout (LOADOUTS) issued to the suit (the room's from then on); own: one suit's own loadout, kept through every time it comes back, the room's left as it is; at: moved there;
//                                                                       face: [x, y, z], the way it looks; vel: [x, y, z], its velocity (m/s, at most SBX.speed); whole: true, thawed whole first, with no spawn grace; ice: 'arms' | 'legs' | 'torso', that part frozen as a shot would; gun: n, put on the world's machine gun n; spin: [x, y, z], its body's turn (rad/s, each at most SPIN.max); hand: 'blade' drawn or 'gun';
//                                                                       puppet: its brain off but free to move, doing only what cmd says; cmd: a puppet's keys { guard, grab, line, fire, slash, throw, at }
//                                                                       (guard, grab and line held until changed; fire, slash and throw once; at: [x, y, z], a point it turns to look at)
//   { op: 'box', at: [x, y, z], r }                                    every box that meets the ball of radius r round `at` taken out: ropes on it break, whoever stands on it or holds it lets go,
//   { op: 'box', add: [x, y, z, sx, sy, sz], part }                     a box put in, its middle and its sides, part 'rock' | 'log' | 'wall' | 'bridge' (rock when left out): solid and anchorable, a handhold, no cover an army holds
//     seat: yaw                                                        and a seat: a player beside it sits down on top of it with Use, facing (sin yaw, 0, cos yaw) (seat.js; not in a room on a server)
//   { op: 'clear', keep: [ids] }                                        every suit out of the room but these and the pilots' (as remove takes one out)
//     all: true                                                        the men of a city's games too, and the people in its streets: no game waits there any more, and nobody comes in again. Without it both stay, as they did in every recording made before it
//   { op: 'still', on }                                                 everyone but the pilots stops, or goes on (stop.js)
//   { op: 'gorilla', at, after: [pilots] } | { op: 'gorilla', off: true }   the gorilla let into the Open City, or taken out (gorilla.js). at left out: on top of her tree, until somebody touches it. after: the only pilots he runs after, those who are playing (left out: everyone but who sent it; a cell kept for one who is not among them is given to whom he brings); sent again while he is there, only that list changes
//   { op: 'item', add: item }                                             a sword as data into this world's table of them (items.js); only in a world made with `items`
//   { op: 'item', id, give: 'name@version' }                            that one in a soldier's hand, and his again whenever he is issued a sword; null: the usual one. One who has no sword now, or no hands for it, has it the next time he is issued one
//   { op: 'ghost', into } | { op: 'hand', id, to }                       a player who is Out leaves his body, enters another, or moves one from afar (ghost.js)
//   { op: 'kit', arms, grenades, mines, mags }                          what everyone carries from now on, issued at once: a loadout, grenades for all, mines for all, spare magazines (-1: guns that never run out), each left as it is when left out
//   { op: 'bodies', s }                                                 how long a frozen bot stays out, in seconds (null: the mode's own), where bots come back
//   { op: 'endless', on }                                                   no score and no clock ends the battle
//   { op: 'prone', on }                                                 lying flat (world.js proneRule) on or off for this world; off, whoever lies stands up
//   { op: 'brace', on }                                                 the brace draft (brace.js) on or off for this world (the sandbox's drafts row); off, every suit's brace is let go
//   { op: 'crouch', on }                                                the crouch on or off for this world: a player's Tuck held on a floor, a wall or a star lowers the body; off, every suit stands
//   { op: 'gravity', g }                                                the world's gravity, 0..GRAV.most
//   { op: 'rule', key, value }                                          a tuning number: a table's ('GRAV.pull', 'BOT_GRAVITY.cruise.1': the paths the Tune knobs write),
//                                                                       'bots.0' / 'bots.1' (every bot of that side's level) or 'world.gravity'
// Each op answers with an `sbx` event: { op, ok, ...what it made or changed } or { op, ok: false, why }.
// A table is module-wide: a rule op changes it for every world on the page. sandboxReset(w) puts back every number this world's rule ops changed.
import { takeWheel } from './car.js';
import { standUp } from './seat.js';
import { putGorilla, dropGorilla } from './gorilla.js';
import { Quaternion } from 'three';
import { GREAT, VINE, onGreat } from './greattree.js';
import { V3, GRAV, LINE, TRIM, TUCK, SHOT, SPIN, SBX, AMMO, R, H, HX, HY, SPHERE_R, qFromUnit } from './constants.js';
import { clipsOn, freshAmmo } from './ammo.js';
import { OUR_ARMY, RIVAL_ARMY, BOT_RESPAWN, cleanBotRespawn } from './battles.js';
import { BOT_GRAVITY } from './gravitybot.js';
import { LOADOUTS, isMixed, issueLoadout } from './weapons.js';
import { W, bind, emit } from './ctx.js';
import { giveMoves } from './moves.js';
import { makeSoldier, makeArmy, rearm, attach } from './world.js';
import { faceBody, initOrders, botCommand } from './ai.js';
import { gridOf, near, changeBox, appendBox } from './grid.js';
import { sleep, thaw, resetFlags } from './modes.js';
import { mount, dismount } from './mg.js';
import { releaseBody } from './physics.js';
import { releaseLine } from './line.js';
import { lowerGuard, freezePart } from './combat.js';
import { setStill } from './stop.js';
import { checkItem, putItem, itemKey } from './items.js';
import { ghostOp, handOp } from './ghost.js';
import { addCop, callOn, callOff, tagFor, copsNow, COPS } from './police.js';

// the tables a rule op may write, by name
const TABLES = { LINE, GRAV, TRIM, BOT_GRAVITY, TUCK, SHOT };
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
const OPS = {
  cop: o => ({ ...(o.off === true ? { op: 'cop', off: true } : int(o.call, 0, 1e6) != null ? { op: 'cop', call: o.call, ...(o.cuff === true ? { cuff: true } : {}) } : o.after === null || int(o.after, 0, 1e6) != null ? { op: 'cop', after: o.after } : { op: 'cop' }), ...(o.brawl === true ? { brawl: true } : {}) }),
  bot: o => { const at = place(o.at); if (!at) return null; return { op: 'bot', at, side: o.side === 0 ? 0 : 1, level: int(o.level, 0, 2), ...(o.brawl === true ? { brawl: true } : {}) }; },
  weapon: o => { const at = place(o.at); return at && SBX.lying.includes(o.kind) ? { op: 'weapon', at, kind: o.kind } : null; },
  remove: o => { const id = int(o.id, 0, 1e6); return id != null ? { op: 'remove', id } : null; },
  set: o => { const id = int(o.id, 0, 1e6), out = { op: 'set', id }; if (id == null) return null;
    if (typeof o.frozen === 'boolean') out.frozen = o.frozen;
    else if (Array.isArray(o.go) && o.go.length === 2 && o.go.every(num)) out.go = o.go.map(v => clamp(v, -SBX.far, SBX.far));
    const lv = int(o.level, 0, 2); if (lv != null) out.level = lv; if (typeof o.weapon === 'string' && Object.hasOwn(LOADOUTS, o.weapon) && !LOADOUTS[o.weapon].mixed) out.weapon = o.weapon; if (typeof o.own === 'string' && Object.hasOwn(LOADOUTS, o.own) && !LOADOUTS[o.own].mixed) out.own = o.own;
    const at = place(o.at); if (at) out.at = at; const f = dir(o.face); if (f) out.face = f; const v = place(o.vel); if (v) out.vel = speed(v); const sp = place(o.spin); if (sp) out.spin = sp.map(x => clamp(x, -SPIN.max, SPIN.max));
    if (SBX.hands.includes(o.hand)) out.hand = o.hand; if (typeof o.puppet === 'boolean') out.puppet = o.puppet; if (o.whole === true) out.whole = true; if (['arms', 'legs', 'torso'].includes(o.ice)) out.ice = o.ice; const gun = int(o.gun, 0, 3); if (gun != null) out.gun = gun; const c = keys(o.cmd); if (c) out.cmd = c;
    return Object.keys(out).length > 2 ? out : null; },
  clear: o => Array.isArray(o.keep) ? { op: 'clear', keep: o.keep.slice(0, SBX.keep).map(v => int(v, 0, 1e6)).filter(v => v != null), ...(o.all === true ? { all: true } : {}) } : o.keep == null ? { op: 'clear', keep: [], ...(o.all === true ? { all: true } : {}) } : null,
  ghost: o => o.into === null ? { op: 'ghost', into: null } : int(o.into, 0, 1e6) != null ? { op: 'ghost', into: o.into } : null,
  hand: o => { const id = int(o.id, 0, 1e6), to = place(o.to); return id != null && to ? { op: 'hand', id, to } : null; },
  prone: o => typeof o.on === 'boolean' ? { op: 'prone', on: o.on } : null,
  brace: o => typeof o.on === 'boolean' ? { op: 'brace', on: o.on } : null,
  crouch: o => typeof o.on === 'boolean' ? { op: 'crouch', on: o.on } : null,
  wheel: () => ({ op: 'wheel' }),
  item: o => { if (o.add !== undefined) { const { item } = checkItem(o.add); return item ? { op: 'item', add: item } : null; } const id = int(o.id, 0, 1e6); return id != null && (o.give === null || typeof o.give === 'string' && o.give.length < 80) ? { op: 'item', id, give: o.give } : null; },
  gorilla: o => { if (o.off === true) return { op: 'gorilla', off: true }; const at = o.at == null ? null : place(o.at), after = Array.isArray(o.after) ? [...new Set(o.after.slice(0, 8).map(v => int(v, 0, 63)).filter(v => v != null))] : null; return at || o.at == null ? { op: 'gorilla', ...(at && { at }), ...(after && { after }) } : null; },
  still: o => typeof o.on === 'boolean' ? { op: 'still', on: o.on } : null,
  kit: o => { const out = { op: 'kit' }; if (typeof o.arms === 'string' && Object.hasOwn(LOADOUTS, o.arms)) out.arms = o.arms; for (const k of ['grenades', 'mines']) if (typeof o[k] === 'boolean') out[k] = o[k]; const n = int(o.mags, -1, AMMO.most); if (n != null) out.mags = n; return Object.keys(out).length > 1 ? out : null; },
  bodies: o => o.s === null || cleanBotRespawn(o.s) != null ? { op: 'bodies', s: o.s } : null,
  endless: o => o.on === false ? { op: 'endless', on: false } : { op: 'endless' },
  gravity: o => num(o.g) ? { op: 'gravity', g: clamp(o.g, 0, GRAV.most) } : null,
  box: o => { const B = SBX.box;
    if (Array.isArray(o.add) && o.add.length === 6 && o.add.every(num)) return { op: 'box', add: o.add.map((v, i) => i < 3 ? clamp(v, -SBX.far, SBX.far) : clamp(v, B.size[0], B.size[1])), part: B.parts.includes(o.part) ? o.part : 'rock', ...(num(o.seat) && { seat: clamp(o.seat, -2 * Math.PI, 2 * Math.PI) }) };
    if (Array.isArray(o.away)) return o.away.length && o.away.length <= B.most && o.away.every(n => Number.isInteger(n) && n >= 0) ? { op: 'box', away: [...new Set(o.away)] } : null; // (boxes that were put in, by their numbers, taken out again)
    const at = place(o.at); return at && num(o.r) ? { op: 'box', at, r: clamp(o.r, 0.1, B.r) } : null; },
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
// the army a side's sandbox bots fight in: one of their own a side, made the first time, that thinks and that no commander orders about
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
  else { const far = W.great && p.x > HX - m && onGreat(p.x, p.z); p.x = clamp(p.x, m - HX, far ? GREAT.x[1] - m : HX - m); p.y = clamp(p.y, (W.groundAt ? W.groundAt(p.x, p.z) : -HY) + m, (W.great ? GREAT.top : HY) - m); }
  return p.toArray();
}
function addBot(o) {
  const a = botArmy(o.side), s = makeSoldier(W, a, 0, a.soldiers.length); issueLoadout(s, W); a.soldiers.push(s); a.toons[0].push(s); W.soldiers.push(s);
  s.sbxBot = true; s.home = V3(...inRoom(o.at, R)); s.backAt = null; s.pos.copy(s.home); s.vel.set(0, 0, 0); s.grab = true; s.ai.level = o.level; s.ai.think = 0; faceBody(s); return s;
}
// a suit held still (frozen) stays where it is, whatever pushes it, and does nothing of its own
function hold(s, on) {
  if (on) { s.pin = s.pos.clone(); s.vel.set(0, 0, 0); s.ai.think = 1e9; s.ai.cmd = botCommand(); s.crawl = null; } else { s.pin = null; s.ai.think = 0; }
}
// the way a suit looks, on the command it is steered by (a pilot's is its own input's): the command's q is a camera's, looking along -Z
const _d = V3(), _f = V3(), _q = new Quaternion(), FWD = V3(0, 0, -1);
function look(s, d) {
  _f.set(...d); if (_f.z > 0.9999) _q.set(0, 1, 0, 0); else qFromUnit(_q, FWD, _f);
  const c = s.ai.cmd; c.q = _q.toArray(); c.aim = _f.toArray(); s.aim.copy(_f);
}
// an item into the table, or into a hand (items.js). A sword already in his hand is changed for it, and whatever he was doing with that one stops
function itemOp(p, o) {
  if (!W.items) return no(p, 'item', 'No items in this world'); if (o.add) { const why = putItem(W.items, o.add); return why ? no(p, 'item', why) : say(p, 'item', { add: itemKey(o.add) }); }
  const s = suit(o.id); if (!s || s.zombie || s.orb) return no(p, 'item', 'Nobody there'); if (o.give !== null && !Object.hasOwn(W.items, o.give)) return no(p, 'item', 'No such item');
  s.mine = o.give; const ready = s.blade && !s.full && !s.fr.arms && !s.carry; if (ready) { s.item = o.give; s.arc = null; s.arcEnd = null; lowerGuard(s); s.hand = 'blade'; s.stowed = false; }
  return say(p, 'item', { id: s.id, give: o.give, hand: ready });
}
function setSuit(p, o, s) {
  const done = {}; if (o.whole) { if (s.mount != null) dismount(s, 'let go'); thaw(s); s.shieldT = -99; done.whole = true; }
  if (o.at) { s.pos.set(...o.at); s.vel.set(0, 0, 0); s.contact = null; s.crawl = null; if (s.home) s.home.copy(s.pos); if (s.pin) s.pin.copy(s.pos); done.at = o.at; }
  if (o.frozen != null) { hold(s, o.frozen); done.frozen = o.frozen; }
  if (o.level != null) { s.ai.level = o.level; done.level = o.level; }
  if (o.weapon && !isMixed(W)) { rearm(s, o.weapon); done.weapon = o.weapon; }
  if (o.own && !isMixed(W)) { (W.ownArms || (W.ownArms = {}))[s.id] = { arms: o.own, hand: o.hand || null }; issueLoadout(s, W); done.own = o.own; }
  if (o.vel) { s.vel.set(...o.vel); done.vel = o.vel; } // (a suit held still stays held: the hold takes it back off)
  if (o.ice) { freezePart(s, o.ice, null); done.ice = o.ice; }
  if (o.spin) { s.spin.set(...o.spin); done.spin = o.spin; }
  if (o.hand) { if (o.hand === 'blade') { s.blade = true; s.stowed = false; } s.hand = o.hand; if (clipsOn(W) && AMMO[o.hand] && s.am && !s.am[o.hand]) s.am[o.hand] = freshAmmo(W, o.hand); done.hand = o.hand; }
  if (o.puppet != null) { s.puppet = o.puppet; if (o.puppet) { s.ai.cmd = botCommand(); s.ai.coil = null; s.crawl = null; s.grab = false; s.contact = null; s.swing = null; } done.puppet = o.puppet; }
  if (o.gun != null) { const g = W.guns && W.guns[o.gun]; if (!g || g.by != null && g.by !== s.id) return no(p, 'set', 'No free machine gun there'); if (g.by !== s.id) { if (s.mount != null) dismount(s, 'let go'); mount(s, g, true); } done.gun = o.gun; }
  if (o.face) { look(s, o.face); done.face = o.face; }
  if (o.cmd) { if (!s.puppet || s.pilot != null) return no(p, 'set', 'Only a puppet takes keys'); const c = s.ai.cmd, k = o.cmd;
    if (k.at) { _d.set(...k.at).sub(s.pos); if (_d.lengthSq() > 1e-12) look(s, _d.normalize().toArray()); }
    for (const f of ['guard', 'grab', 'line', 'fire', 'slash', 'throw']) if (k[f] != null) c[f] = k[f]; done.cmd = k; }
  return say(p, 'set', { id: s.id, ...done });
}
/* ---- the room's boxes changed: taken out, put in. Each change of boxes is written in W.edits ({ kind, n, x0, z0, x1, z1 }: what and where, over the
   ground), which the hash folds in and the page redraws from (render.js); a world no op changed has none ---- */
const SINK = -1000, _nb = [];
const takeable = b => b.part !== 'gone';
// a box about to go: a rope on it (or bent round it, or with its end in it) breaks, and whoever stood on it or held it is in the air
const inside = (b, p, m) => Math.max(b.min.x - p.x, p.x - b.max.x, b.min.y - p.y, p.y - b.max.y, b.min.z - p.z, p.z - b.max.z) < m;
function letFall(b) {
  for (const o of W.soldiers) {
    for (const l of [o.line, o.line2]) { if (!l || l.body) continue; if ((l.wraps && l.wraps.some(w => w.st === b)) || inside(b, l.at, l.vine !== undefined ? VINE.off + 0.1 : 0.3)) { const side = l.side; releaseLine(o, false, l); emit('ropebreak', { id: o.id, side, g: 0, tree: b.i }); } }
    if (o.sits === b.i) standUp(o);
    if (o.contact && o.contact.star === b) { o.contact = null; o.grab = false; o.crawl = null; o.absorb = null; o.swing = null; }
  }
}
// box b gone for good: whatever was on it lets go, and it is sunk far under the room, a speck, where nothing meets it
function sink(b) { letFall(b); if (b.seat !== undefined) { delete b.seat; W.seats = W.seats.filter(i => i !== b.i); } b.part = 'gone'; changeBox(W.stars, b, b.c.x, SINK, b.c.z, 0.05, 0.05, 0.05); if (TOUCH) TOUCH.add(b); }
// boxes taken out, in the order of the list; the cover an army holds loses them. Returns the rectangle they stood on, or null for none
function takeBoxes(list) {
  const out = list.filter(takeable); if (!out.length) return null; const done = out.sort((a, b) => a.i - b.i), r = { x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
  for (const b of done) { r.x0 = Math.min(r.x0, b.min.x); r.z0 = Math.min(r.z0, b.min.z); r.x1 = Math.max(r.x1, b.max.x); r.z1 = Math.max(r.z1, b.max.z); }
  for (const b of done) sink(b); if (W.cover.some(b => b.part === 'gone')) W.cover = W.cover.filter(b => b.part !== 'gone'); r.n = done.length; return r;
}
const edit = (kind, r) => { (W.edits || (W.edits = [])).push({ kind, n: r.n, x0: r.x0, z0: r.z0, x1: r.x1, z1: r.z1 }); };
// a box put in at the end of the list, filed in the grid where it is (grid.js appendBox: no grid built again)
function putIn(x, y, z, sx, sy, sz, part) {
  const c = V3(x, y, z), h = V3(sx / 2, sy / 2, sz / 2), st = { i: W.stars.length, c, h, min: c.clone().sub(h), max: c.clone().add(h), part };
  W.stars.push(st); appendBox(W.stars, st); st.put = true; W.added = (W.added || 0) + 1; W.putEver = (W.putEver || 0) + 1; if (TOUCH) TOUCH.add(st); return st;
}
// the boxes whose footprint meets [ax, bx] x [az, bz], copied out of the grid (taking boxes out changes its cells)
const boxesIn = (ax, az, bx, bz) => Array.from(near(gridOf(W), ax, az, bx, bz, _nb), k => W.stars[k]);
function boxOp(p, o) {
  if (W.round && (o.add || !TOUCH)) return no(p, 'box', 'Only in a room of boxes'); // (a glass-ball room: only a world reshaped from outside (editWorld) loses its stars, and none is put in)
  if (o.add) { if ((W.added || 0) >= SBX.box.added || (W.putEver || 0) >= SBX.box.ever) return no(p, 'box', 'No more boxes here'); const [x, y, z, sx, sy, sz] = o.add, st = putIn(x, y, z, sx, sy, sz, o.part);
    if (o.seat !== undefined && !TOUCH) { st.seat = o.seat; (W.seats || (W.seats = [])).push(st.i); } // (not in a room on a server: its people are not told of seats)
    edit('add', { n: 1, x0: st.min.x, z0: st.min.z, x1: st.max.x, z1: st.max.z }); return say(p, 'box', { add: st.i, part: o.part }); }
  if (o.away) { const got = takeBoxes(o.away.map(i => W.stars[i]).filter(b => b && b.put)); if (!got) return no(p, 'box', 'Nothing there to take out'); W.added -= got.n; edit('box', got); return say(p, 'box', { away: got.n }); }
  const [x, y, z] = o.at, r = o.r, meets = b => { const dx = x - clamp(x, b.min.x, b.max.x), dy = y - clamp(y, b.min.y, b.max.y), dz = z - clamp(z, b.min.z, b.max.z); return dx * dx + dy * dy + dz * dz < r * r; };
  const got = takeBoxes(boxesIn(x - r, z - r, x + r, z + r).filter(b => takeable(b) && meets(b)).slice(0, SBX.box.most)); if (!got) return no(p, 'box', 'Nothing there to take out');
  edit('box', got); return say(p, 'box', { n: got.n });
}
/* ---- a live world reshaped from outside its battle (beside/services/extras/extras.mjs: a server plug-in's own call, never a player's command): the box op above in any world, a room's included.
   Every change is written in w.edLog as rows a room's people are sent (net/protocol.js, a snapshot's `ed`) and a mirror copies (applyEdits):
     [0, star, x, y, z, hx, hy, hz, part]   a box as it is now (star === the list's length: one put in)
   A glass-ball room (the Sphere, the Deep, the Hull) is made of stars: there a box op takes its stars and pieces out, and nothing is put in. A world nobody reshaped has no edLog ---- */
let TOUCH = null; const EDIT_PARTS = new Set(['gone', ...SBX.box.parts]);
const e3 = v => Math.round(v * 1000) / 1000;
// o: { op: 'box', ... } as a sandbox op. Returns what the op answers ({ ok, ... }) and how many rows it wrote, or null for an op that is not one of them
export function editWorld(w, raw) {
  const o = raw && raw.op === 'box' ? OPS.box(raw) : null; if (!o) return null;
  bind(w); const ev = w.events.length, rows = []; let said = null; TOUCH = new Set();
  try { apply(null, o); } finally {
    for (const b of [...TOUCH].sort((a, c) => a.i - c.i)) rows.push([0, b.i, e3(b.c.x), e3(b.c.y), e3(b.c.z), e3(b.h.x), e3(b.h.y), e3(b.h.z), b.part || '']);
    TOUCH = null;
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
      let b = stars[i]; if (!b) { const c = V3(x, y, z), h = V3(hx, hy, hz); b = { i, c, h, min: c.clone().sub(h), max: c.clone().add(h) }; stars.push(b); appendBox(stars, b); }
      else { grow(b); changeBox(stars, b, x, y, z, hx, hy, hz); }
      if (part) b.part = part; else delete b.part; grow(b); rect.n++; continue; }
  }
  w.edIn = had + n; if (rect.n) (w.edits || (w.edits = [])).push({ kind: 'net', n: rect.n, x0: rect.x0, z0: rect.z0, x1: rect.x1, z1: rect.z1 });
  return n;
}
// a table's number by its path, only where a number already is. Returns false when there is none
function writeRule(key, v) {
  const p = key.split('.'); let o = TABLES[p[0]];
  for (let i = 1; i < p.length - 1; i++) { if (!o || typeof o !== 'object' || !Object.hasOwn(o, p[i])) return false; o = o[p[i]]; }
  const f = p[p.length - 1]; if (!o || typeof o !== 'object' || !Object.hasOwn(o, f) || typeof o[f] !== 'number') return false;
  const was = W.sbxWas || (W.sbxWas = {}); if (!Object.hasOwn(was, key)) was[key] = o[f]; o[f] = v; return true;
}
export function takeOut(s) {
  for (const l of [s.line, s.line2]) if (l) releaseLine(s, false, l); if (s.hold) releaseBody(s); lowerGuard(s); s.arc = null;
  sleep(s); s.gone = true; s.pin = null; s.backAt = null; s.puppet = false; s.ai.think = 1e9;
}
function apply(p, o) {
  const op = o.op; if (o.brawl && W.games) W.brawl = true;
  if (op === 'bot') { const s = addBot(o); return say(p, op, { id: s.id, side: o.side, level: o.level, at: s.pos.toArray() }); }
  if (op === 'cop') {
    if (o.call !== undefined) { const why = callOn(p, o.call, o.cuff); return why ? no(p, op, why) : say(p, op, { n: copsNow(W), call: o.call }); }
    if (o.off) { if (!W.chase) callOff(); if (W.chase) return no(p, op, 'They go when they lose you'); for (const s of W.police || []) if (!s.gone) takeOut(s); W.police = []; delete W.wanted; W.enemyCache.clear(); return say(p, op, { n: 0 }); }
    if (o.after !== undefined) { const why = tagFor(p, o.after); return why ? no(p, op, why) : say(p, op, { n: copsNow(W), after: o.after }); }
    if (W.police && copsNow(W) >= COPS.most) { const s = W.police.find(x => !x.gone && x.full); if (s) takeOut(s); } // (one who is out makes room)
    const why = addCop(p); return why ? no(p, op, why) : say(p, op, { n: copsNow(W) + (W.chase ? W.chase.owed | 0 : 0) }); }
  if (op === 'weapon') { const b = { id: W.bladeSeq++, owner: -1, army: -1, state: 'loose', t: W.time, pos: V3(...inRoom(o.at, SBX.clear.weapon)), vel: V3(), dir: V3(0, -1, 0) }; W.blades.push(b); return say(p, op, { kind: o.kind, b: b.id, at: b.pos.toArray() }); }
  if (op === 'remove') {
    const s = suit(o.id); if (!s || s.gone) return no(p, op, 'No such suit'); if (s.pilot != null) return no(p, op, 'A pilot\'s suit stays');
    takeOut(s); return say(p, op, { id: s.id });
  }
  if (op === 'set') {
    const s = suit(o.id); return s && !s.gone ? setSuit(p, o, s) : no(p, op, 'No such suit');
  }
  if (op === 'clear') { const keep = new Set(o.keep); let n = 0; for (const s of W.soldiers) if (!s.gone && s.pilot == null && (!s.gamer || o.all) && !keep.has(s.id)) { takeOut(s); n++; }
    if (o.all) { if (W.games) { if (W.flags) resetFlags(); for (const s of W.soldiers) delete s.gamer; W.games = W.flags = null; W.score[0] = W.score[1] = 0; } if (W.people) { W.people.list.length = 0; W.people.most = 0; } W.enemyCache.clear(); }
    return say(p, op, { n }); }
  if (op === 'ghost') { const from = p.soldier.id, why = ghostOp(p, o.into, attach); return why ? no(p, op, why) : say(p, op, { into: o.into, from, home: p.home ?? null }); }
  if (op === 'hand') { const s = suit(o.id); return !s || s.gone || s.orb || s.dormant || s.pilot != null ? no(p, op, 'Nobody to take hold of') : handOp(s, o.to); } // (no word when it works: it is sent every tick)
  if (op === 'wheel') { if (!W.car || W.car.bot === undefined || W.car.by != null) return no(p, op, 'No car with a free wheel'); const s = addBot({ side: p.side, level: 0, at: W.car.pos.toArray() }); s.grab = false; takeWheel(s); return say(p, op, { id: s.id }); }
  if (op === 'item') return itemOp(p, o);
  if (op === 'gorilla') { if (o.off) return dropGorilla(W) ? say(p, op, { on: false }) : no(p, op, 'No gorilla here'); if (W.map !== 'opencity' || !(W.gravity > 0)) return no(p, op, 'He lives in the Open City'); putGorilla(W, o.at || null, o.after || null, W.pilots.indexOf(p)); return say(p, op, { on: true }); }
  if (op === 'still') { setStill(o.on); return say(p, op, { on: o.on }); }
  if (op === 'kit') { const L = o.arms ? LOADOUTS[o.arms] : null; if (L) W.arms = o.arms;
    for (const k of ['grenades', 'mines']) if (o[k] != null) { if (o[k]) W[k + 'On'] = true; else delete W[k + 'On']; }
    if (o.mags != null) { if (o.mags < 0) { delete W.ammo; W.mags = []; for (const s of W.soldiers) { s.am = null; s.rl = 0; s.rlK = null; s.topping = false; } } else W.ammo = o.mags; }
    for (const s of W.soldiers) if (!s.gone && !s.zombie && !s.orb && !s.army.inert && s.mount == null) { lowerGuard(s); s.arc = null; s.windup = null; s.windT = -1; s.cutT = -1; s.cutAim = null; s.fireCd = 0; issueLoadout(s); }
    return say(p, op, { arms: W.arms, grenades: !!W.grenadesOn, mines: !!W.minesOn, mags: W.ammo ?? -1 }); }
  if (op === 'bodies') { if (!W.arena || W.def.respawn == null || W.gravity > 0) return no(p, op, 'Nobody floats there'); const out = o.s ?? (W.def.team === 1 ? null : BOT_RESPAWN.out); if (out == null) delete W.botOut; else W.botOut = out; return say(p, op, { s: out }); }
  if (op === 'endless') { // (off: the limits it had, the clock no further on than it was)
    const was = W.limits; if (o.on === false) { if (!was) return no(p, op, 'It has its limits'); W.def = was.def; W.timeLimit = was.timeLimit; W.stopT = (W.stopT || 0) + W.time - was.t; W.timeLimit += W.time - was.t; W.limits = null; return say(p, op, { on: false }); }
    if (!was) W.limits = { def: W.def, timeLimit: W.timeLimit, t: W.time }; W.def = { ...W.def, scoreTo: Infinity, timeLimit: Infinity }; W.timeLimit = Infinity; return say(p, op, {}); }
  if (op === 'crouch') { if (o.on) W.crouch = true; else { delete W.crouch; for (const s of W.soldiers) s.crouched = false; } return say(p, op, { on: !!W.crouch }); }
  if (op === 'prone') { if (o.on) W.prone = true; else { delete W.prone; for (const s of W.soldiers) { s.prone = false; s.tuckT = 0; } } return say(p, op, { on: !!W.prone }); }
  if (op === 'brace') { if (o.on) W.brace = true; else { delete W.brace; for (const s of W.soldiers) s.braceT = -1; } return say(p, op, { on: !!W.brace }); }
  if (op === 'box') return boxOp(p, o);
  if (op === 'gravity') { W.gravity = o.g; giveMoves(W); return say(p, op, { g: o.g }); }
  if (op === 'rule') {
    const [t, f] = o.key.split('.');
    if (t === 'world') { if (f !== 'gravity') return no(p, op, 'No such number'); W.gravity = Math.min(o.value, GRAV.most); giveMoves(W); return say(p, op, { key: o.key, value: W.gravity }); }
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
