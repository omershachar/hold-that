// Wire protocol between the room server and its clients (the browser, the desktop app, the MCP agent).
// JSON over one WebSocket. The server is authoritative: it steps the world and sends snapshots; a
// client keeps a "mirror" world built from the same config and seed (so stars, armies and soldier ids
// match) and copies each snapshot into it instead of stepping it. No DOM, no renderer.
//
//   client → server   hello {name} · list · create {battle, diff, map, arms, lines (true, false or 'endless'), team, public, fireRate?} · join {code} · side {side} · config {battle, diff}
//                     start · still {on}: the host of a battle stops everyone but the players, or lets them go on; a room whose server knows it says so (`can` in room has 'still') · cmd {c} · leave · ping {t0} · watch {code}: in a room with no seat, and it can only leave
//                     netstat {rtt, jit, gap, gapMax, corr, corrMax, fps, hz}: optional, every 2 s from a page in a live battle, its own network numbers (ms, metres, a second) for the host's status page; a server that does not know it drops it
//   server → client   welcome {id, token, v, server} · rooms {list} · room {...} · start {config, pilot, side, snap, watch?, late?}
//                     snap {...} · end {result, outcome, stats} · error {msg} · left · pong {t0} · gone {msg}: the room you were watching closed
//   a seat is taken back after a dropped connection by connecting to /ws?token=<the token from welcome>. the wiki's API page lists every field
//   a snapshot's ropes, when anyone has one out: [soldierId, x, y, z, bodyId, side], one row a rope: the anchor, the body it is on or -1, and the hand
//   a snapshot's grenades, when any is in the air: [id, x, y, z, vx, vy, vz, fuse left (s), thrower's id], one row a grenade; and `gren`, where the battle's loadout issues grenades: how many each soldier has left, in soldier order
//   a snapshot's `arms`, in a mixed battle and wherever a suit carries his own: the loadout each soldier has, in soldier order, as its place in ARMS_WIRE (MIXED.pick first), -1 the battle's
//   a snapshot's swings, when a blade is in the air: [soldierId, t0, ax, ay, az, dx, dy, dz, style], one row a swing: the tick of the press, the look and the sweep, and the style the swing started with; under gravity three more, its wind-up ticks (0 when chained; the magnet may stretch them), its lift (radians) and the share of its sweep before the look (0.5 unless the magnet moved it)
import * as THREE from 'three';
import { ROOM_SIDE_LIMIT, worldOptions, worldConfig } from './config.js';
import { bound, R, nearestSurface, SPIN, turnOwn, createWorld, bind, newStats, ropeOn, seatBlade, arcAngle, grenadesOf, aimGun, isMixed, MIXED, LOADOUTS, BARE, SLOTS, AMMO_KINDS, AMMO, freshAmmo, issueAmmo, loadoutOf, setKit, V3, ABSORB, LINE, WHIP, FLAG, ARC, arcShape, arcWind, STEP, ACT_NAMES, LOOK_ID, EXTRA_SCALE, EDGES, applyEdits } from '../sim/index.js';
const _gunAim = V3();

// a command that cannot wait for the next one sent: a press of anything that is told once (the rules' EDGES), a fresh trigger, a change of rope. The page makes 60 commands a second and sends about 30, so a press in one that is not sent would be lost
export const sendNow = (c, firing, line) => EDGES.some(k => c[k]) || !!c.fire && !firing || (c.line || 0) !== (line || 0);
// (since 49, with no new number, because a game without it plays on all the same: `fireRate` in `create`, in a room's config and in the config of `start`, 0.5, 1.5 or 2 times Normal, left out at Normal. The server fires every shot, so a page that does not know it only shows the M24's bolt at Normal's pace)
export const PROTOCOL = 57;             // 57: `slab` in the command and `slabs` in a snapshot, the ids of those whose Slab is up in the left hand; 56: `longsword` in the config of `start`, and the longsword's swings 7 (flowing on) and 8 (pressed too early) in `arcs`; 55: the shotgun (bits 28 and 30 of a soldier's flags together, its shells in `am`, its number in SLOTS), `sight` in the command, magazines whose spares never end (`cl`), and in the config of `start` `shotgun`, `ranges`, `pace`, `sights` and `clips`; 54: Comet and the giants are gone, and with them `ball` and `fly` of a snapshot and the reshaping rows for a pit and a falling tree (a room of either cannot be made any more); 53: a left-hander, the run and the handgun of everybody in one build (51 and 52 were made side by side, and neither knows the other); 52: `handgun` in the config of `start`: All weapons carries the handgun and a mixed battle deals `sidearm` (its place in ARMS_WIRE is 7, as before), and a mirror built without it would refuse slot 5; 51: the command's `left` (true or false: his own hand, the sword's; left out: as he was) and a suit's flag 1 << 27 for a left-hander, whose sword, swings and guard are a right-hander's in a mirror; the command's `sprint` (true while the key is held), read only where the room's moves have a run (sim/moves.js, run); 50: the handgun: the loadout `sidearm` (last in ARMS_WIRE, the others keep their numbers), the weapon `pistol` (the fifth of SLOTS: `slot` 5, a kit's bit 16, a loose one's kind 4), in a hand as the two bits of the M24 and the grenade together (1 << 28 and 1 << 29), its rounds a sixth entry of a suit's `am` with 8 in its bits for no magazine in it, a loose magazine's kind 2, `weapon: 'pistol'` on its shots, three to a pull; 49: the kick: the command's `kick` (1 one foot, 2 both), the delayed actions `kick` and `kick2` in `windups`, `soft` with `fire` (a grenade thrown short), Grab held on an enemy at arm's length takes him with the sword out too (TAKE), the events `kick` (`id, feet, off`: who it met, -1 nobody, `wall, speed, dir`) and `strikeWindup` with them; 48: `crouch` in a room's config: a player's Tuck with something in reach under the body is a crouch (a smaller body, a lower eye, half the pace), read off the flags a mirror already has; and the stab is struck out of a raised guard (`guard`, `thrust` and `slash` together), with kinds 4, 5 and 6 in a row of `arcs` (blade.js arcShape), `stab` on `cut`; and what a blade meets is the drawn body, a sword or a wall (sim/touch.js): the event `clang` ({ by, id, what, p, n, at }) and `own` on `cut`. 47: `guards`, the side each raised guard faces, the command's `guardAt`, `held` on `guard`; no roll; a number in a row of `arcs` for the kind of swing, none for the plain sweep (1 a heavy strike, 2 a stab, 3 a heavy strike struck forward: blade.js arcShape), the command's `thrust`, `stab` on `strikeWindup` and `slash`, and both hands on the sword in every room. 46: both hands on the sword: a soldier's flag bit 26, a ninth number 1 in a row of `arcs` (a heavy strike: HEAVY's ticks, angle and wind-up), the command's `both`, `heavy` on `strikeWindup` and `slash`, `heavy` and `perfect` on `cut`; and ARC is 7 ticks over 110 degrees, which a mirror draws by. 45: a command's `push` may carry `body`: with a foot on something, a body in reach in front of you takes the kick. And one weapon: every melee cut is the long knife's swing; a room's config (`create`, the config of `start`) has no `swing`, and a world has none to send; a game from before would draw the old 1.95 m press-cut in a room that never sent `swing`. 44: the long knife: BLADE.len 0.4 and reach 1.15, a swing ARC.wind 2 ticks drawn back then ARC.ticks 6 on a cosine (a mirror draws the blade off the same curve), and a swing in the air turns the swinger's body the other way (spin, sent as before). 43: the swing winds up: an `arcs` row is sent from the press, its t0 the tick the blade leaves (ARC.wind later), the event `strikeWindup` (`id, act: 'swing', T`) at the press and `slash` when the blade leaves, `strikeCancel` (`id, act: 'swing'`) when a stagger calls it off; the blade is BLADE.len long from the hand, BLADE.reach - BLADE.len out from the shoulder. 42: one swing: a row of `arcs` is [id, t0, ax, ay, az, dx, dy, dz] (no style), flag bits 26 and 27 are unused, a `slash` event has no `style` and the command no `style`; every swing is ARC's. 41: one sword for everyone: a row of `arcs` is [id, t0, ax, ay, az, dx, dy, dz, style] and nothing after it (no wind-up, lift or magnet's look); a `slash` event carries no `hand`, no `sword` event and no command `sword`; every room's swing is STYLES' at BLADE.reach. 40: a snapshot's events may carry `sign` (`id, side, kind, to, at, star, which`: a soldier showing something with his body, sim/signs.js), to everyone; a game from before draws none. 39: the dead talk: a page may send `say` (a line from a player out of the fight, or a watcher), which comes back to the room as a `log` event with `say: true`; a server from before refuses the message. 38: Command Mode is gone: the command's `order` takes only follow, hold, gate, spread and lock again (no `half`, `id`, `at` or `undo`), and a snapshot's `orders` row a squad is [kind, star, given] (a game from before would send orders this server refuses, and read a row short). 37: a room may be the dojo (a duel or a team fight in it), which a game from before would draw as another room. 36: Command Mode tells the truth online: a snapshot's `orders` is, for the army of the player it goes to and for no other (a watcher gets none), one row a squad of what the rules hold: [kind, star, given, fire, suppress and crouch bits, focus, lane, and while it is split its two halves' rows], from which a mirror sets each squad's order (before, only each kind went over the wire, and for both armies). A game from before would read a row as a kind. 35: Command Mode online: the command's `order` takes the kinds storm, cover, retreat (0.52.0's, which went over no wire then), watch, focus, suppress, crouch, free, aim, holdfire, split and regroup, and beside `which, kind, star` may carry `half` (0 or 1: a half of a split squad), `id` (the enemy a focus is on), `at` ([x, y, z]: the spot of a watch or a focus) and `undo` (true: an order taken back, which puts back one nobody gave). A game from before would drop every one of them. 34: a battle may be Comet, whose snapshot's arena has `ball` and `fly` (a game from before has no such battle to build). 33: a room may be one of the arenas (sim/arenas/), which a game from before has no boxes for: it would draw another room. (since 36, with no new number, because a game without them plays on all the same: a snapshot's optional `xs` ([soldier id, look id or 0, drawing scale or 0, hits left or 0] for each soldier that has one; none, no field), a snapshot's optional `ed` ([first row, rows]: the boxes of the room's world a server plug-in reshaped, sim/sandbox.js editWorld, sent once after they change and whole to a newcomer; none, no field), and the message `x` both ways, `{ t: 'x', op, ... }`, which a server with an extras folder (server/extras.mjs) answers and sends and any other server drops; a client that does not know them ignores both) (since 32, with no new number, because a game without them plays on all the same: a room's `can`, the message `still`, and a snapshot's `still` (everyone but the pilots stands: the ids of the thrown blades that hang with them) and `stopT` (how long the battle has stood, all told, in seconds, once it has)) 32: an octahedral star is held by its faces again, as before 30: no event `starCorner`. 31: delayed actions: a snapshot's `windups`, when a suit is winding one up ([soldierId, action as its place in ACT_NAMES, tick of the press, tick it lands, dx, dy, dz: the look at the press]), from which a mirror sets each soldier's `windup`; carrying a flag the slash key is the flag's strike, and the events `strikeWindup` (`id, act, T`: seconds) and `strikeCancel` (`id, act`); `slash`, `cut` and `glance` carry `act: 'flag'` when the flag struck; 30: an octahedral star is held by its edges: the event `starCorner` (`id, star, corner, from, to`: a hand changing edges at a corner, corners by physics.octaCorner's numbers, `from` and `to` each the two corners of an edge); 29: mines: a battle's `mines` (true, or absent) in `create` and in the config of `start`, a snapshot's `mines` (the ones laid: [id, x, y, z, nx, ny, nz, layer's id, when laid]) and `mineN` (how many each soldier has left, in a battle with them), the command's `lay` and `detonate`, the events `mineLaid` (`id, m, at, n`) and `mineGone` (`m, owner, by, how, at`), a `burst` with `mine` (its `g` -1), and a `shot` with `mine` when it ended on one; 28: a magazine is changed in stages: a snapshot's `am` row has a fifth number (bits: 1 the old one is dropped, not kept; 2 the gun has no magazine in it; 4 the M24 has none), a snapshot's `mags` (the magazines floating free: [id, 0 the gun's or 1 the M24's, x, y, z, vx, vy, vz, rounds]), the events `magout` (`id, weapon, n, drop, l`: the old one has left the weapon; l: the magazine it became in the room, 0 an empty one let go, -1 kept) and `magin` (`id, weapon, n`: the new one is home), `loaded` now when the weapon fires again, and a `pickup` with `mag` and `n` (one taken out of the air); 27: magazines (a config's `ammo`, the command's `reload`, a snapshot's `am`: each suit's magazines, [the gun's: in it, then each spare] and [the M24's], the seconds of a change left, and 1 while rounds are moved; 0 a suit with none); 26: the command's `take` is gone: `use` beside his own crate gives a suit back what he was issued; a blade in a suit (`in`) is seated in the frame the suit is drawn in, its tumble with it; a snapshot's `was` (as `arms`: what each suit with nothing of his own left, or a kit he picked up, was issued); and the event `bump` has `blade` when a hilt standing out of him met something; 25: weapons are things in a weightless room: a snapshot's `loose` (the weapons floating free: [id, kind as its place in SLOTS, x, y, z, vx, vy, vz, how many]) and `kit` (each suit's weapons when he picked some up or had some taken, bits of SLOTS, 0 none), `gren` also when a kit has grenades, and the events `pickup` (`id, weapon, l, at`: a loose weapon taken with Grab) and `loot` (`id, from, weapon, at`: off a frozen body held); a frozen bot in a tdm or ctf stays out 60 s by default, and a battle's `botRespawn` goes to 120; 24: grenades for everyone: a battle's `grenades` (true, or absent) in `create` and in the config of `start`, and a mirror built with it gets the snapshot's `gren` whatever the loadout; a frozen bot in a duel, tdm or ctf stays out 20 s when the battle sets no `botRespawn`; 23: frozen arms in a weightless room are no Out: the weapons go (a soldier's flag bit 30, his hand empty), and the snapshot's `arms` is sent whenever a suit carries his own (nothing, or what he took at his crate), as its place in ARMS_WIRE, -1 the battle's; the command's `take` (a loadout id, at his own crate) and the event `rearm` (`id, loadout, hand`); 22: a battle's `botRespawn` (seconds a frozen bot stays out, 1 to 60; a pilot keeps the mode's respawn) in the config of `start` when the room's world has it, and a mirror is built with it; 21: a grip that has to hold more than a hand can lets go: the event `slip` (`id, body, load`: the holder, the one held, and what the hand had to hold, N m), before its `release`; 20: the machine gun turns all the way round: each gun in a snapshot's `guns` also carries the way it points (three more numbers, a unit vector), from which a mirror turns the gun and puts its seat behind it; 19: the action, weapons by number and mixed arms dealt: the command's `use` (take and leave the machine gun, which a bot can now be on), `slot` (a weapon by its place in SLOTS) and `last` (the weapon held before), a loadout `all`, and in a mixed battle every suit is dealt its arms each time it is issued: the command's `arm` does nothing there, a snapshot has no `pick`, the event `armsNext` is gone and `arms` is sent for any suit dealt again (its `pilot` is -1 for a bot's); the team fights are 4 a side unless a room says; 18: the machine gun: on a map with guns a snapshot's `guns` (each gun's gunner, heat and seconds of jam left), from which a mirror sets each soldier's `mount`, the events `mount`, `dismount`, `jam` and `resupply`, and a `shot` event whose weapon is `mg`; 17: (also the map `hull`) endless ropes: a room's `lines` (in `create`, and in the config a mirror is built from) is true, false or the string `endless`, in which a rope fired uses none up and a soldier's lines left stay at the budget; 16: mixed arms: a loadout `mixed` in which every soldier has a loadout of its own, a snapshot's `arms` (each soldier's) and `pick` (each pilot's), the command's `arm` picks one there, and the events `arms` and `armsNext`; 15: the M24 and grenades: two loadouts (`sniper`, `grenadier`), a soldier's hand can hold an `m24` or a `grenade` (two more bits of its flags), the grenades in the air and how many each soldier has left, the events `grenade`, `bounce` and `burst`, and a `shot` event that names its weapon and the frozen suits it passed; 14: a swing in a room with gravity is shaped (a wind-up, an eased sweep, the chop lifted): a blade in the air carries its wind-up ticks and its lift; 13: the swing in a room with gravity is long (GRAV_STYLES): a mirror times the blade in the air by the world's table; 12: nobody freezes their own legs: the command has no `freezeLegs`, the end's stats no `selfFreeze`; 11: the swing: a world's `swing`, a command's `style`, each soldier's style and the blades in the air; 10: a blade held up in guard; 9: a blade in a suit; 8: two ropes a soldier, a blade on a rope; 7: a battle can have no lines; 6: lines, the whip, lines left, a stowed weapon; 5: how far a soldier's legs are coiled; 4: a battle's arms and per-side teams, hands, folds, swings and blocks, loose blades; 3: rooms have a map, pilots report their trim; 2: arena modes, blades, flags, spin
export const SAY = { max: 120, everyMs: 2000 }; // a line from the dead: characters at most, and how often one connection may say one
export const SNAP_EVERY = 3;            // ticks between snapshots: 20 Hz at the 60 Hz sim
export const MAX_MESSAGE = 16 * 1024;   // client → server; snapshots are bigger and flow the other way
export { ROOM_SIDE_LIMIT };            // humans per side (net/config.js)
export const ROOM_WATCH_LIMIT = 16;     // watchers per room
const NAME_MAX = 20;

export const cleanName = v => String(v ?? '').replace(/[^\p{L}\p{N} _.\-']/gu, '').trim().slice(0, NAME_MAX) || 'Recruit';

// how far a shotgun's loading is, two bits of the flags of `am` and `cl` from 16 up
const STAGES = [null, 'open', 'shell', 'close'], stageBits = m => Math.max(0, STAGES.indexOf(m.sgStage || null)) << 4;
const PARTS = ['head', 'torso', 'arms', 'legs'];
// a soldier's own loadout on the wire: MIXED.pick first, so a mixed battle's numbers are what they were, then the other loadouts, then nothing (frozen arms took it)
const WIRED = MIXED.pick.filter(k => k !== 'sidearm');
export const ARMS_WIRE = [...WIRED, ...Object.keys(LOADOUTS).filter(k => !WIRED.includes(k) && !LOADOUTS[k].mixed && k !== 'sidearm'), BARE, 'sidearm']; // (the handgun's loadout last: the others keep their numbers)
const KINDS = ['wall', 'star', 'gate'];
const FLAG_STATES = ['home', 'carried', 'loose'], BLADE_STATES = ['fly', 'stuck', 'loose', 'rope', 'in'];
export const STRIDE = 15;               // numbers per soldier in a snapshot
// a soldier named by the wire: only a whole-number index of the list itself, so a key like '__proto__' or 'constructor' from a hostile snapshot finds nobody and nothing is written onto a prototype
const soldierAt = (w, i) => typeof i === 'number' && Object.prototype.hasOwnProperty.call(w.soldiers, i) ? w.soldiers[i] : undefined;
// An event from the wire, let in or not. The page, the bots' narration and the last-kill film all look things up by these fields (`world.soldiers[e.id].fxKick = ...`), so each is a number or absent:
// '__proto__' there, or ['__proto__'], would write on every array the page has. Only a shot's line and whom a burst reached are places and a list (nobody looks anything up by those). A new field that names somebody gets a place here
const NAMES = ['id', 'by', 'a', 'b', 'off', 'to', 'from', 'hit', 'body', 'into', 'after', 'owner', 'star', 'gun', 'side', 'army', 'p'], LISTS = { shot: ['from', 'to'], burst: ['hit'] };
const eventFits = e => !!e && typeof e === 'object' && typeof e.type === 'string' && NAMES.every(k => e[k] == null || typeof e[k] === 'number' || !!(Object.hasOwn(LISTS, e.type) && LISTS[e.type].includes(k)));
const r3 = v => Math.round(v * 1000) / 1000;
const r4 = v => Math.round(v * 10000) / 10000;

function flagsOf(s) {
  let f = 0; PARTS.forEach((k, i) => { if (s.fr[k]) f |= 1 << i; });
  if (s.full) f |= 16; if (s.disabled) f |= 32; if (s.tucked) f |= 64; if (s.grab) f |= 128; if (s.crawl) f |= 256; if (s.contact) f |= 512;
  if (s.dormant) f |= 1024; if (s.blade) f |= 2048; if (s.brute) f |= 4096; if (s.armor > 0) f |= 8192; if (s.carry) f |= 16384; if (s.hand === 'blade') f |= 32768; if (s.absorb) f |= 65536; if (s.swing) f |= 131072; if (s.block) f |= 262144; if (s.orb) f |= 524288; if (s.block && s.block.lead === s) f |= 1048576; f |= Math.ceil(s.charge * 3) << 21; /* two bits: how far the legs are coiled */ if (s.whip) f |= 1 << 23; if (s.stowed) f |= 1 << 24; if (s.guard) f |= 1 << 25; if (s.twoT >= 0) f |= 1 << 26; /* both hands on the sword */ if (s.lefty) f |= 1 << 27; /* his own hand is the left */ if (s.hand === 'm24' || s.hand === 'pistol' || s.hand === 'shotgun') f |= 1 << 28; if (s.hand === 'grenade' || s.hand === 'pistol') f |= 1 << 29; /* (the handgun: the M24's bit and the grenade's together) */ if (!s.hand && !s.stowed || s.hand === 'shotgun') f |= 1 << 30; /* (the shotgun: this and the M24's together) nothing in the hand and nothing put away: the weapons are gone */
  return f;
}

// the squads' orders as the wire holds them, one row a squad: [kind, star (its place in w.stars, -1 none), given (1 an order somebody gave, 0 the opening place)]. Armies with
// no orders are null. `side` limits it to that side's army (the rest are null): a room sends each player his own side's only, a watcher none, so the enemy never learns what a squad was told
const orderRow = o => [o.kind, o.star ? o.star.i : -1, o.given ? 1 : 0];
export const encodeOrders = (w, side) => w.armies.map(a => a.orders && (side == null || a.side === side) ? a.orders.map(orderRow) : null);
// ... and back into a mirror's orders, which keep what they have where a row is not there
function readOrder(w, o, r) { o.kind = r[0]; o.star = r[1] >= 0 ? w.stars[r[1]] : null; o.given = !!r[2]; return o; }
// the shared part of a snapshot: every soldier as STRIDE numbers, plus gates, seats, the arena's state,
// the thrown blades and the result. Events are per client (log lines are filtered by side and pilot), so they
// are added by the caller
// edFrom: the first row of the world's reshaping (w.edLog, sim/sandbox.js editWorld) to send: by default those after the last snapshot's (server/room.mjs moves w.edSent), 0 for a newcomer
export function encodeSnapshot(w, edFrom = w.edSent || 0) {
  const s = new Array(w.soldiers.length * STRIDE);
  w.soldiers.forEach((m, i) => { const o = i * STRIDE; s[o] = r3(m.pos.x); s[o + 1] = r3(m.pos.y); s[o + 2] = r3(m.pos.z); s[o + 3] = r3(m.vel.x); s[o + 4] = r3(m.vel.y); s[o + 5] = r3(m.vel.z);
    s[o + 6] = r4(m.q.x); s[o + 7] = r4(m.q.y); s[o + 8] = r4(m.q.z); s[o + 9] = r4(m.q.w); s[o + 10] = flagsOf(m);
    s[o + 11] = r3(m.spin.x); s[o + 12] = r3(m.spin.y); s[o + 13] = r3(m.spin.z); s[o + 14] = m.hold ? m.hold.id : -1; });
  // piloted soldiers also carry what their pilot's HUD needs: the surface they touch, when they went out, fire cooldown
  const pilots = w.pilots.map(p => { const m = p.soldier, c = m.contact;
    return [p.side, m.id, p.connected ? 1 : 0, m.outT ?? -1, c ? KINDS.indexOf(c.kind) : -1, c ? r4(c.n.x) : 0, c ? r4(c.n.y) : 0, c ? r4(c.n.z) : 0, c && c.star ? c.star.i : -1, r3(m.trim), m.trimming ? 1 : 0, m.lines]; });
  const gates = w.gates.map(g => [g.corners.map(Number), g.armed ? 1 : 0]);
  const mop = w.armies.map(a => a.mopUp ? a.mopUp.enemy.id : -1);
  // a blade in a suit is sent in that suit's frame, where it went in and how it lies, with whose suit and which part: the mirror seats it on its own copy of the body every frame
  const blades = w.blades.map(b => { const p = b.state === 'in' ? b.off : b.pos, d = b.state === 'in' ? b.ldir : b.state === 'stuck' ? b.dir : b.vel, row = [b.id, BLADE_STATES.indexOf(b.state), r3(p.x), r3(p.y), r3(p.z), r3(d.x), r3(d.y), r3(d.z), b.army]; if (b.state === 'in') row.push(b.in.id, PARTS.indexOf(b.part)); return row; });
  let arena = null;
  if (w.arena) {
    const timers = []; for (const m of w.soldiers) if (m.respawnAt != null || m.reviveT > 0) timers.push([m.id, m.respawnAt != null ? r3(m.respawnAt) : -1, r3(m.reviveT)]);
    arena = { score: w.score, timers,
      flags: w.flags && w.flags.map(f => [FLAG_STATES.indexOf(f.state), f.carrier ? f.carrier.id : -1, r3(f.pos.x), r3(f.pos.y), r3(f.pos.z), r3(f.vel.x), r3(f.vel.y), r3(f.vel.z)]),
      sv: w.sv && [w.sv.wave, w.sv.phase === 'wave' ? 1 : 0, r3(w.sv.next), w.sv.left || 0, w.sv.kills] };
  }
  const snap = { tick: w.tick, time: r3(w.time), s, pilots, gates, mop, blades, arena, result: w.result, called: w.called };
  // who has a rope out, from which hand and on what. Nobody has, no field: a quiet snapshot pays nothing
  let lines = null; for (const m of w.soldiers) for (const l of [m.line, m.line2]) if (l) (lines || (lines = [])).push([m.id, r3(l.at.x), r3(l.at.y), r3(l.at.z), l.body ? l.body.id : -1, l.side]);
  if (lines) snap.lines = lines; const slabs = w.soldiers.filter(s => s.slab).map(s => s.id); if (slabs.length) snap.slabs = slabs; // (whose Slab is up; left out when nobody's is)
  // everyone but the pilots stopped (stop.js): the thrown blades that hang with them, a grenade having its thrower in its own row; and how long the battle has stood in all, which its clocks leave out
  if (w.still) snap.still = w.blades.filter(b => b.state === 'fly' && w.soldiers[b.owner] && w.soldiers[b.owner].pilot == null).map(b => b.id); if (w.stopT) snap.stopT = r3(w.stopT);
  // the blades in the air: what bladePose reads that the soldier's own row does not hold. The arc's length and angle are the one swing's, which both ends have in ARC
  let arcs = null; for (const m of w.soldiers) { const a = m.arc; if (a) (arcs || (arcs = [])).push([m.id, a.t0, r4(a.a[0]), r4(a.a[1]), r4(a.a[2]), r4(a.d[0]), r4(a.d[1]), r4(a.d[2]), ...(a.kind ? [a.kind] : [])]); }
  if (arcs) snap.arcs = arcs;
  let guards = null; for (const m of w.soldiers) if (m.guard) (guards || (guards = [])).push([m.id, Math.round(m.guardG[0] * 100) / 100, Math.round(m.guardG[1] * 100) / 100]); if (guards) snap.guards = guards; // the side each raised guard faces
  // the delayed actions on their way (windup.js): what the body is seen doing until it lands. Nobody winding up, no field
  let wu = null; for (const m of w.soldiers) { const u = m.windup; if (u) (wu || (wu = [])).push([m.id, ACT_NAMES.indexOf(u.act), u.t0, u.t, r4(u.dir[0]), r4(u.dir[1]), r4(u.dir[2])]); }
  if (wu) snap.windups = wu;
  // the grenades in the air, and how many each soldier has left where the loadout issues any. A battle without them sends neither
  if (w.grenades && w.grenades.length) snap.grenades = w.grenades.map(g => [g.id, r3(g.pos.x), r3(g.pos.y), r3(g.pos.z), r3(g.vel.x), r3(g.vel.y), r3(g.vel.z), r3(Math.max(0, g.fuse)), g.owner]);
  if (grenadesOf(w) || w.soldiers.some(m => m.kit && m.kit.includes('grenade'))) snap.gren = w.soldiers.map(m => m.grenades);
  // the mines laid, and how many each soldier has left, in a battle with them. A battle without them sends neither
  if (w.mines && w.mines.length) snap.mines = w.mines.map(m => [m.id, r3(m.pos.x), r3(m.pos.y), r3(m.pos.z), r3(m.n.x), r3(m.n.y), r3(m.n.z), m.owner, r3(m.t)]);
  if (w.minesOn) snap.mineN = w.soldiers.map(m => m.mines);
  // weapons as things (loose.js): the ones loose in the room, [id, kind as its place in SLOTS, x, y, z, vx, vy, vz, how many (grenades)], and each suit's kit of what he picked up,
  // as bits of SLOTS (1 gun, 2 blade, 4 m24, 8 grenades; 0 his loadout as issued, or nothing). None loose, nobody with a kit: neither field
  if (w.loose && w.loose.length) snap.loose = w.loose.map(l => [l.id, SLOTS.indexOf(l.kind), r3(l.pos.x), r3(l.pos.y), r3(l.pos.z), r3(l.vel.x), r3(l.vel.y), r3(l.vel.z), l.n]);
  if (w.ammo != null) snap.am = w.soldiers.map(m => m.am ? [m.am.gun ? [m.am.gun.in, ...m.am.gun.sp] : 0, m.am.m24 ? [m.am.m24.in, ...m.am.m24.sp] : 0, Math.round((m.rl || 0) * 100) / 100, m.topping ? 1 : 0, (m.rlD ? 1 : 0) | (m.am.gun && m.am.gun.no ? 2 : 0) | (m.am.m24 && m.am.m24.no ? 4 : 0) | (m.am.pistol && m.am.pistol.no ? 8 : 0) | stageBits(m), ...(m.am.pistol || m.am.shotgun ? [m.am.pistol ? [m.am.pistol.in, ...m.am.pistol.sp] : 0] : []), ...(m.am.shotgun ? [[m.am.shotgun.in, ...m.am.shotgun.sp]] : [])] : 0);
  // where the spares never end (a world made with `clips`): only who has a round out of a weapon or changes a magazine, [id, seconds left of the change, the flags of `am`, then what is in each firearm by AMMO_KINDS, -1 one he has not]. Whoever is not in it is full
  else if (w.clips) { const l = w.soldiers.filter(m => m.am && (m.rl > 0 || AMMO_KINDS.some(k => m.am[k] && (m.am[k].no || m.am[k].in < AMMO[k].mag)))); if (l.length) snap.cl = l.map(m => [m.id, Math.round((m.rl || 0) * 100) / 100, (m.rlD ? 1 : 0) | (m.am.gun && m.am.gun.no ? 2 : 0) | (m.am.m24 && m.am.m24.no ? 4 : 0) | (m.am.pistol && m.am.pistol.no ? 8 : 0) | stageBits(m), ...AMMO_KINDS.map(k => m.am[k] ? m.am[k].in : -1)]); }
  if (w.mags && w.mags.length) snap.mags = w.mags.map(l => [l.id, AMMO_KINDS.indexOf(l.kind), r3(l.pos.x), r3(l.pos.y), r3(l.pos.z), r3(l.vel.x), r3(l.vel.y), r3(l.vel.z), l.n]);
  if (w.soldiers.some(m => m.kit)) snap.kit = w.soldiers.map(m => m.kit ? m.kit.reduce((b, k) => b | 1 << SLOTS.indexOf(k), 0) : 0);
  // a mixed battle: the loadout each soldier was dealt, as its place in ARMS_WIRE
  if (isMixed(w) || w.soldiers.some(m => m.arms && w.star !== m.id)) snap.arms = w.soldiers.map(m => ARMS_WIRE.indexOf(m.arms));
  if (w.soldiers.some(m => m.arms === BARE)) snap.was = w.soldiers.map(m => m.arms === BARE ? ARMS_WIRE.indexOf(m.armsWas) : -1); // (what his crate gives back)
  // the machine guns, on a map that has some: who is on each (a soldier's id, or -1), its heat, the seconds of its jam left, and the way it points
  // soldiers with an extra (sim/extras.js): [id, look or 0, scale or 0, hits left or 0]. None has one, no field
  if (w.edLog && w.edLog.length > edFrom) snap.ed = [edFrom, w.edLog.slice(edFrom)]; // (a world reshaped from outside: its rows from edFrom on; none, no field)
  { let xs = null; for (const m of w.soldiers) if (m.look || m.scale || m.hp) (xs || (xs = [])).push([m.id, m.look || 0, m.scale ? r3(m.scale) : 0, m.hp || 0]); if (xs) snap.xs = xs; }
  if (w.guns) snap.guns = w.guns.map(g => [g.by == null ? -1 : g.by, r3(g.heat), r3(g.jam), r3(g.aim.x), r3(g.aim.y), r3(g.aim.z)]);
  return snap;
}

export { worldConfig }; // (net/config.js: the config a client needs to build an identical mirror world)
export function createMirror(config) {
  const w = createWorld({ ...worldOptions(config), freeHands: true, pilots: 0 }); // (every room is made with freeHands, so it is not sent)
  w.mirror = true; return w;
}

function ensurePilot(w, id, side) {
  let p = w.pilots[id];
  if (!p) { p = w.pilots[id] = { id, side, soldier: null, army: w.armies.find(a => a.side === side && a.commander === 'human'), cmd: null, connected: true, stats: newStats() }; }
  return p;
}

// copy a snapshot into the mirror. Positions go to s.netPos/netVel; the client's renderer extrapolates
// s.pos from them every frame (see advanceMirror), so motion stays smooth between 20 Hz snapshots
export function applySnapshot(w, snap, nowSec) {
  bind(w); w.netT = nowSec;
  const s = snap.s;
  for (let i = 0; i < w.soldiers.length; i++) {
    const m = w.soldiers[i], o = i * STRIDE; if (o + STRIDE - 1 >= s.length) break;
    if (!m.netPos) { m.netPos = V3(); m.netVel = V3(); m.pos.set(s[o], s[o + 1], s[o + 2]); }
    if ((s[o + 10] & 65536) && !m.absorb) (m.landing || (m.landing = { p: V3(), v: V3(), due: false })).p.copy(m.netPos), m.landing.v.copy(m.netVel), m.landing.due = true; // the fold starts: what the body was doing just before it, for the pilot row below
    // your own suit after a push, a rope or a let-go of yours (ownMove): a snapshot sent before the server stepped it would put you back on the old path for a round trip, so until one says it has (ack), yours stands. A server that sends no ack is believed as before
    const waits = m.waitN != null && w.selfPilot != null && m.pilot === w.selfPilot && snap.ack != null && snap.ack < m.waitN && nowSec - m.waitT < 1;
    if (!waits) { m.waitN = null; m.rebased = false; m.netPos.set(s[o], s[o + 1], s[o + 2]); m.netVel.set(s[o + 3], s[o + 4], s[o + 5]); m.vel.copy(m.netVel); m.netT = nowSec; }
    m.q.set(s[o + 6], s[o + 7], s[o + 8], s[o + 9]); m.up.set(0, 1, 0).applyQuaternion(m.q); m.fwd.set(0, 0, 1).applyQuaternion(m.q); m.aim.copy(m.fwd); // (his look is not sent: which way he faces is the nearest to it. Your own is the page's, every frame)
    const f = s[o + 10]; if (snap.arms) m.arms = ARMS_WIRE[snap.arms[i]] || (isMixed(w) ? m.arms : null); else if (!isMixed(w)) m.arms = null; if (m.arms === BARE) m.armsWas = snap.was && ARMS_WIRE[snap.was[i]] || null;
    PARTS.forEach((k, j) => { m.fr[k] = !!(f & (1 << j)); });
    m.full = !!(f & 16); m.disabled = !!(f & 32); m.tucked = !!(f & 64); m.grab = !!(f & 128); m.crawl = (f & 256) ? (m.crawl || V3()) : null;
    if (!(f & 512)) m.contact = null; else if (!m.contact) m.contact = { n: V3(0, 0, 1), kind: 'wall', star: null };
    m.dormant = !!(f & 1024); m.blade = !!(f & 2048); m.brute = !!(f & 4096); m.armor = (f & 8192) ? 1 : 0; m.carry = (f & 16384) ? (m.carry || true) : null; m.hand = m.zombie ? null : (f & 32768) ? 'blade' : ((f >> 28) & 7) === 5 ? 'shotgun' : ((f >> 28) & 3) === 3 ? 'pistol' : (f & (1 << 28)) ? 'm24' : (f & (1 << 29)) ? 'grenade' : m.blade && ((m.arms || w.arms) === 'blades') ? null : (m.arms || w.arms) === 'blades' ? null : 'gun'; m.absorb = (f & 65536) ? (m.absorb || true) : null; m.swing = (f & 131072) ? (m.swing || true) : null; m.block = (f & 262144) ? (m.block || true) : null; m.blockLead = !!(f & 1048576); m.charge = ((f >> 21) & 3) / 3; m.whip = (f & (1 << 23)) ? (m.whip || { until: snap.time + WHIP.window }) : null; m.stowed = !!(f & (1 << 24)); m.twoT = (f & (1 << 26)) ? 0 : -1; if (m.stowed || ((f >> 28) & 7) === 4) m.hand = null; m.guard = !!(f & (1 << 25)); m.lefty = !!(f & (1 << 27)); m.arc = null;
    m.load = m.carry ? FLAG.mass : 0; // the same legs as the sim: what a push promises online counts the flag
    m.spin.set(s[o + 11], s[o + 12], s[o + 13]); if (!m.tq) m.tq = new THREE.Quaternion(); m.netQ = (m.netQ || new THREE.Quaternion()).copy(m.q);
    const h = s[o + 14]; m.hold = h >= 0 ? w.soldiers[h] || null : null;
    m.pilot = null; m.crouched = false; m.respawnAt = null; m.reviveT = 0;
  }
  for (const m of w.soldiers) m.heldBy = null; for (const m of w.soldiers) if (m.hold) m.hold.heldBy = m; // who has whom, for the hints
  // the thrown blades, kept as the same objects while they live so the renderer can follow them
  w.still = snap.still ? w.still || {} : null; { const t = snap.stopT || 0; w.timeLimit += t - (w.stopT || 0); w.stopT = t; } const hung = new Set(snap.still || []);
  const prev = new Map(w.blades.map(b => [b.id, b]));
  w.blades = (snap.blades || []).map(([id, st, x, y, z, dx, dy, dz, army, host, part]) => {
    const b = prev.get(id) || { id, pos: V3(), vel: V3(), dir: V3(), army, netT: nowSec };
    if (st === 4) { const h = soldierAt(w, host); if (h) { b.state = 'in'; b.army = army; b.in = h; b.part = PARTS[part]; b.off = (b.off || V3()).set(x, y, z); b.ldir = (b.ldir || V3()).set(dx, dy, dz); b.netPos = null; seatBlade(b); return b; } } b.in = null;
    b.state = BLADE_STATES[st]; b.hung = hung.has(id); b.army = army; b.netPos = (b.netPos || V3()).set(x, y, z); b.netT = nowSec;
    if (st === 1) { b.vel.set(0, 0, 0); b.dir.set(dx, dy, dz); b.pos.set(x, y, z); } else { b.vel.set(dx, dy, dz); b.dir.copy(b.vel).normalize(); if (!prev.has(id)) b.pos.set(x, y, z); }
    return b;
  });
  // the grenades in the air, kept as the same objects while they live, as the blades are; between snapshots advanceMirror flies them
  const was = new Map((w.grenades || []).map(g => [g.id, g]));
  w.grenades = (snap.grenades || []).map(([id, x, y, z, vx, vy, vz, fuse, owner]) => {
    const g = was.get(id) || { id, owner, pos: V3(x, y, z), vel: V3(), netPos: V3() };
    g.netPos.set(x, y, z); g.vel.set(vx, vy, vz); g.fuse = g.netFuse = fuse; g.netT = nowSec; return g;
  });
  if (snap.am) snap.am.forEach((r, i) => { const m = w.soldiers[i]; if (!m) return; if (!r) { m.am = null; m.rl = m.netRl = 0; m.rlK = null; return; } const of = (a, no) => ({ in: a[0], sp: a.slice(1), no }), b = r[4] || 0; m.am = {}; if (r[0]) m.am.gun = of(r[0], !!(b & 2)); if (r[1]) m.am.m24 = of(r[1], !!(b & 4)); if (r[5]) m.am.pistol = of(r[5], !!(b & 8)); if (r[6]) m.am.shotgun = of(r[6], false); m.sgStage = STAGES[b >> 4 & 3]; m.rl = m.netRl = r[2] || 0; m.rlK = m.rl > 0 ? m.hand : null; m.rlD = !!(b & 1); m.topping = !!r[3]; });
  if (snap.gren) snap.gren.forEach((n, i) => { const m = w.soldiers[i]; if (m) m.grenades = n; });
  // the mines laid, kept as the same objects while they are there: they do not move
  const laid = new Map((w.mines || []).map(m => [m.id, m]));
  w.mines = (snap.mines || []).map(([id, x, y, z, nx, ny, nz, owner, t]) => laid.get(id) || { id, owner, army: w.soldiers[owner] ? w.soldiers[owner].army.id : -1, t, pos: V3(x, y, z), n: V3(nx, ny, nz), star: -1 });
  if (snap.mineN) snap.mineN.forEach((n, i) => { const m = w.soldiers[i]; if (m) m.mines = n; });
  // the loose weapons and magazines, kept as the same objects while they live; between snapshots advanceMirror drifts them
  const had = new Map((w.loose || []).map(l => [l.id, l])), hadM = new Map((w.mags || []).map(l => [l.id, l]));
  w.mags = (snap.mags || []).map(([id, k, x, y, z, vx, vy, vz, n]) => { const l = hadM.get(id) || { id, from: -1, t: -1e9, pos: V3(x, y, z), vel: V3(), netPos: V3() }; l.kind = AMMO_KINDS[k]; l.n = n; l.netPos.set(x, y, z); l.vel.set(vx, vy, vz); l.netT = nowSec; return l; });
  w.loose = (snap.loose || []).map(([id, k, x, y, z, vx, vy, vz, n]) => { const l = had.get(id) || { id, pos: V3(x, y, z), vel: V3(), netPos: V3() }; l.kind = SLOTS[k]; l.n = n; l.netPos.set(x, y, z); l.vel.set(vx, vy, vz); l.netT = nowSec; return l; });
  w.soldiers.forEach((m, i) => { const b = snap.kit ? snap.kit[i] || 0 : 0; if (b && m.arms === BARE) setKit(m, SLOTS.filter((k, j) => b & 1 << j), w); else m.kit = m.kitL = null; });
  if (w.clips && w.ammo == null) {
    const rows = new Map((snap.cl || []).map(r => [r[0], r]));
    for (const m of w.soldiers) { issueAmmo(m, loadoutOf(w, m).carries, w); m.netRl = 0; const r = rows.get(m.id); if (!r) continue;
      const b = r[2] || 0; AMMO_KINDS.forEach((k, j) => { const n = r[3 + j]; if (n >= 0) { const A = m.am[k] || (m.am[k] = freshAmmo(w, k)); A.in = n; A.no = !!(b & (2 << j)) && k !== 'shotgun'; } else delete m.am[k]; });
      m.rl = m.netRl = r[1] || 0; m.rlK = m.rl > 0 ? m.hand : null; m.rlD = !!(b & 1); m.sgStage = STAGES[b >> 4 & 3]; }
  }
  for (const m of w.soldiers) if (m.look || m.scale || m.hp) { m.look = undefined; m.scale = undefined; m.hp = undefined; } if (Array.isArray(snap.xs)) for (const row of snap.xs) { if (!Array.isArray(row)) continue; const [id, look, scale, hp] = row, m = Number.isInteger(id) ? soldierAt(w, id) : null; if (m) { m.look = typeof look === 'string' && LOOK_ID.test(look) ? look : undefined; m.scale = Number.isFinite(scale) && scale > 0 ? Math.max(EXTRA_SCALE[0], Math.min(EXTRA_SCALE[1], scale)) : undefined; m.hp = Number.isInteger(hp) && hp > 0 && hp <= 100000 ? hp : undefined; } } // extras (sim/extras.js)
  if (snap.guns && w.guns) { for (const m of w.soldiers) m.mount = null; snap.guns.forEach(([by, heat, jam, ax, ay, az], i) => { const g = w.guns[i]; if (!g) return; const s = by >= 0 ? soldierAt(w, by) : undefined; g.by = s ? by : null; g.heat = heat; g.jam = jam; if (ax != null) aimGun(g, _gunAim.set(ax, ay, az)); if (s) s.mount = g.id; }); }
  const ar = snap.arena;
  if (ar) {
    w.score = ar.score;
    for (const [id, resp, rv] of ar.timers) { const m = soldierAt(w, id); if (m) { m.respawnAt = resp >= 0 ? resp : null; m.reviveT = rv; } }
    if (ar.flags && w.flags) ar.flags.forEach(([st, carrier, x, y, z, vx, vy, vz], i) => { const f = w.flags[i];
      f.state = FLAG_STATES[st]; f.carrier = carrier >= 0 ? w.soldiers[carrier] : null; f.netPos = (f.netPos || V3()).set(x, y, z); f.vel.set(vx, vy, vz); f.netT = nowSec; if (f.state !== 'loose') f.pos.set(x, y, z);
      if (f.carrier) f.carrier.carry = f; });
    if (ar.sv && w.sv) { const [wave, live, next, left, kills] = ar.sv; Object.assign(w.sv, { wave, phase: live ? 'wave' : 'break', next, left, kills }); }
  }
  snap.pilots.forEach(([side, sid, connected, outT, kind, nx, ny, nz, star, trim, trimming, lines], id) => {
    const p = ensurePilot(w, id, side), m = soldierAt(w, sid); if (!m) return;
    p.soldier = m; p.connected = !!connected; if (connected) m.pilot = id; if (w.crouch) m.crouched = !!(m.pilot != null && m.tucked && m.contact && !m.fr.legs);
    m.outT = outT >= 0 ? outT : null; m.trim = trim; m.trimming = !!trimming; m.lines = lines;
    if (kind >= 0) { if (!m.contact) m.contact = { n: V3(), kind: 'wall', star: null }; m.contact.kind = KINDS[kind]; m.contact.n.set(nx, ny, nz); m.contact.star = star >= 0 ? w.stars[star] : null; }
    if (m.absorb === true && m.landing && m.landing.due && kind >= 0) noteFold(m, snap.time - w.time, nowSec);
  });
  applyLines(w, snap, nowSec);
  // a blade in the air, as the sim holds it, so bladePose(s, tick) draws it with no stepping: where it is at any tick follows from the tick of the press
  for (const [id, x, y] of snap.guards || []) { const m = soldierAt(w, id); if (m) { m.guardG[0] = x; m.guardG[1] = y; } }
  for (const [id, t0, ax, ay, az, dx, dy, dz, kind] of snap.arcs || []) { const m = soldierAt(w, id), long = !!w.longsword && !!m && !m.cop, wind = arcWind(kind | 0, long);
    if (!m) continue; const a = m.arc = { t0, a: [ax, ay, az], d: [dx, dy, dz], th: 0, th0: 0, ...arcShape(kind | 0, long), ...(wind ? { w0: t0 - wind } : {}), n: 0, q: false, out: snap.tick >= t0 };
    a.th = arcAngle(a, Math.max(0, snap.tick - t0)); a.th0 = arcAngle(a, Math.max(0, snap.tick - 1 - t0)); }
  // a wind-up as the sim holds it, so the renderer draws the raised flag from the ticks: how far through it is, (tick - t0) / (t - t0)
  for (const m of w.soldiers) m.windup = null;
  for (const [id, k, t0, t, dx, dy, dz] of snap.windups || []) { const m = soldierAt(w, id); if (m && ACT_NAMES[k]) m.windup = { act: ACT_NAMES[k], t0, t, dir: [dx, dy, dz] }; }
  w.pilots.length = snap.pilots.length;
  snap.gates.forEach(([corners, armed], i) => { const g = w.gates[i]; g.corners = corners.map(Boolean); g.armed = !!armed; });
  (snap.orders || []).forEach((rows, i) => { const a = w.armies[i]; if (rows && a.orders) rows.forEach((r, t) => { readOrder(w, a.orders[t], r); }); });
  snap.mop.forEach((id, i) => { const a = w.armies[i]; a.mopUp = id >= 0 ? { enemy: w.soldiers[id], star: null } : null; });
  w.time = snap.time; w.tick = snap.tick; w.result = snap.result; w.called = snap.called;
  if (Array.isArray(snap.ed)) applyEdits(w, snap.ed[0], snap.ed[1]); // (the room's world reshaped: the same boxes here, sim/sandbox.js)
  for (const e of snap.ev || []) if (eventFits(e)) w.events.push(e);
}

// the fold crosses the wire as one bit, and a kick out of it needs what the sim keeps (see pushExit): how hard you landed and how far through it you are. Both come from the last snapshot
// before it: into the surface is what the velocity had along the normal, and that speed over the distance left to the surface says how long ago in this interval the landing was
const _n = V3(), _f = V3();
function noteFold(m, gap, nowSec) {
  const l = m.landing, n = m.contact.n, vn = Math.max(0, -l.v.dot(n)), v0 = _f.copy(l.v).addScaledVector(n, vn).length(); l.due = false;
  const flew = vn > 1e-3 ? _n.subVectors(m.netPos, l.p).dot(n) / -vn : gap;
  const t0 = Math.max(0, Math.min(gap, gap - flew) - STEP); m.absorb = { t: t0, t0, seen: nowSec, T: Math.min(ABSORB.max, ABSORB.base + ABSORB.perSpeed * (vn + v0)), v0, vn, n: n.clone() };
}

// the ropes this snapshot says are out, hand by hand. Your own press and let-go are drawn at once (pressLine, letGoLine), so the snapshots still on their way from before the server heard them undo neither, and one hand's answer says nothing about the other's
export const LINE_ANSWER = 0.5; // seconds a press or a let-go stands with no answer
const sameLine = (a, b) => a.body === b.body && (a.body || a.at.distanceToSquared(b.at) < 1);
const dropRope = (m, l) => { if (l === m.line) { m.line = m.line2; m.line2 = null; } else if (l === m.line2) m.line2 = null; };
const putRope = (m, was, l) => { if (was && was === m.line) m.line = l; else if (was && was === m.line2) m.line2 = l; else if (!m.line) m.line = l; else m.line2 = l; };
function settleRope(w, m, side, rows, nowSec) {
  const off = m.lineOff && m.lineOff[side]; if (off) { if (nowSec - off.t < LINE_ANSWER) return; m.lineOff[side] = null; }
  const row = rows && rows.find(r => r[0] === m.id && r[5] === side), l = ropeOn(m, side);
  if (!row) { if (l && (l.pred == null || nowSec - l.pred >= LINE_ANSWER)) dropRope(m, l); return; }
  const [, x, y, z, b] = row, on = { at: V3(x, y, z), body: b >= 0 ? w.soldiers[b] || null : null };
  if (l && l.pred != null && l.was && sameLine(l.was, on) && nowSec - l.pred < LINE_ANSWER) return; // the rope this press replaced, not yet its answer
  if (l && sameLine(l, on)) { l.at.copy(on.at); l.pred = null; l.was = null; return; }
  putRope(m, l, { side, at: on.at, body: on.body, r: on.at.distanceTo(m.pos), u: 0, t: 0, e: V3(), pred: null, was: null });
}
function applyLines(w, snap, nowSec) { const up = Array.isArray(snap.slabs) ? snap.slabs : null; for (const m of w.soldiers) if (up || m.slab) m.slab = !!up && up.includes(m.id); for (const m of w.soldiers) if (snap.lines || m.line || m.line2 || m.lineOff) { settleRope(w, m, -1, snap.lines, nowSec); settleRope(w, m, 1, snap.lines, nowSec); } }
// a press answered at once from what the mirror sees (pickAnchor); it stands until the server's own rope for that hand comes back, or LINE_ANSWER passes with none
export function pressLine(m, side, a, nowSec) { const l = ropeOn(m, side), off = m.lineOff && m.lineOff[side], old = l || off; if (off) m.lineOff[side] = null; putRope(m, l, { side, at: a.at.clone(), body: a.body || null, r: a.at.distanceTo(m.pos), u: 0, t: 0, e: V3(), pred: nowSec, was: old && old.at ? { at: old.at, body: old.body } : null }); }
// that hand lets go, and what the server still says of it does not count for a moment. The other hand keeps its rope
// your own suit moved by your own press, now: it runs on from where it is drawn, at the velocity it is drawn with (or `vel`), and the snapshots still on their way from before the server
// steps command `n` do not put it back (applySnapshot)
export function ownMove(m, n, nowSec, vel = null) { m.netPos.copy(m.pos); m.netVel.copy(vel || m.drawnVel || m.netVel); m.vel.copy(m.netVel); m.netT = nowSec; m.advT = nowSec; m.waitN = n; m.waitT = nowSec; m.rebased = true; }
export function letGoLine(m, side, nowSec) { const l = ropeOn(m, side); if (l) dropRope(m, l); (m.lineOff || (m.lineOff = {}))[side] = { t: nowSec, at: l ? l.at : null, body: l ? l.body : null }; }

// dead reckoning between snapshots: nothing pulls in the room, so position + velocity x age is close to
// exact until something collides. The age is capped so a stalled connection freezes motion, not flings it
const _p = V3(), _dq = new THREE.Quaternion(), _ax = V3(), _e = V3(), _t = V3(), _c = V3(), _pq = V3(), _dc = V3();
// how a drawn body closes on where the snapshots say it should be: a share of the gap a second (1 - e^(-dt/TAU)), never faster than MIN m/s plus SHARE of its own
// speed on top of its own motion. A share of the gap a frame turned a 1 m correction on a rope into bursts of 20 to 60 m/s at 150 ms of lag (a body seen to surge and stall)
export const CORRECT = { tau: 0.12, min: 3, share: 0.5 };
// where a body on one rope is, age seconds after its snapshot: round the anchor, the radius closing at its radial speed and the angle turned as angular momentum has it (vt age / r, the exact integral). False when it is not really turning. On two ropes there is no one point to go round, and it flies straight
function swung(m, age, out) {
  const l = m.line, c = _c.copy(l.body ? l.body.pos : l.at); _e.subVectors(m.netPos, c); const r0 = _e.length(); if (r0 < 0.5) return false; _e.divideScalar(r0);
  const vr = m.netVel.dot(_e); _t.copy(m.netVel).addScaledVector(_e, -vr); const vt = _t.length(); if (vt < 1) return false; _t.divideScalar(vt);
  const r = Math.max(LINE.min * 0.5, r0 + Math.min(vr, 0) * age), a = vt * age / r;
  out.copy(c).addScaledVector(_e, r * Math.cos(a)).addScaledVector(_t, r * Math.sin(a)); return true;
}
// lead (seconds, capped at 0.15): everyone but the pilot `self` is drawn that much further on, where the server has him by the time a shot from here reaches it (the player's ping). A free body flies straight, so this is near exact but at a contact or a push. 0 is the picture as it was
/* a flight in a weightless room ends at the first thing it meets, and the server says what came of that a round trip later. Carried straight on, a body at 15 m/s was drawn 3 m inside the wall and put back in one frame. So what is worked out
   here stops at the surface and goes along it: neither a catch nor a bounce is far from that by the time the next word comes. Metres to the nearest surface are measured once a snapshot: most bodies are nowhere near one */
const _wn = V3(), _wv = V3(), SKIN = 0.03;
const meets = (w, m) => !w.gravity && !m.heldBy && !m.block && m.mount == null && !m.dormant;
function flown(m, age, out) {
  out.copy(m.netPos); let left = m.netVel.length() * age; if (m.roomT !== m.netT || !(m.roomAt && m.roomAt.equals(m.netPos))) { m.roomT = m.netT; (m.roomAt || (m.roomAt = V3())).copy(m.netPos); m.room = nearestSurface(out, _wn, R).d - R; }
  if (m.room >= left) return out.addScaledVector(m.netVel, age);
  _wv.copy(m.netVel); for (let i = 0; i < 24 && left > 1e-3; i++) { const v = _wv.length(); if (v < 0.1) break; const d = nearestSurface(out, _wn, R).d - R, into = _wv.dot(_wn); if (d < SKIN && into < -1e-6) { _wv.addScaledVector(_wn, -into); left *= _wv.length() / v; continue; } const go = Math.min(left, Math.max(d, 0.2)); out.addScaledVector(_wv, go / v); left -= go; outOf(out); }
  return out;
}
function outOf(p) { const d = nearestSurface(p, _wn, R).d; if (d < R - SKIN) p.addScaledVector(_wn, R - d); }
export function advanceMirror(w, nowSec, smooth = 1, lead = 0, self = null) {
  w.age = w.still || w.netT == null ? 0 : Math.min(Math.max(nowSec - w.netT, 0), 0.15) / STEP; // ticks since the snapshot the world stands at: what a page draws a swing by (a mirror's only; no hash reads it)
  const ahead = Math.min(Math.max(lead, 0), 0.15);
  const stands = s => !!w.still && !!s && s.pilot == null; // (stopped, stop.js: nothing of his moves on between snapshots)
  // thrown blades and a loose flag fly straight: position + velocity x age
  for (const b of w.blades) if (b.state === 'in') { if (b.in) seatBlade(b); } else if (b.state !== 'stuck' && b.netPos) { _p.copy(b.netPos).addScaledVector(b.vel, b.hung ? 0 : Math.min(nowSec - b.netT, 0.2)); b.pos.lerp(_p, b.pos.distanceToSquared(_p) > 16 ? 1 : 0.5); }
  // a grenade flies on between snapshots at the velocity it was sent with (falling, in a room with gravity), and its fuse runs down
  if (w.grenades) for (const g of w.grenades) { const age = stands(w.soldiers[g.owner]) ? 0 : Math.min(Math.max(nowSec - g.netT, 0), 0.2); _p.copy(g.netPos).addScaledVector(g.vel, age); if (w.gravity) _p.y -= 0.5 * w.gravity * age * age; g.pos.lerp(_p, g.pos.distanceToSquared(_p) > 16 ? 1 : 0.5); g.fuse = Math.max(0, g.netFuse - age); }
  for (const list of [w.loose, w.mags]) if (list) for (const l of list) { _p.copy(l.netPos).addScaledVector(l.vel, Math.min(Math.max(nowSec - l.netT, 0), 0.2)); l.pos.lerp(_p, l.pos.distanceToSquared(_p) > 16 ? 1 : 0.5); }
  if (w.flags) for (const f of w.flags) if (f.state === 'loose' && f.netPos) { _p.copy(f.netPos).addScaledVector(f.vel, Math.min(nowSec - f.netT, 0.15)); f.pos.lerp(_p, 0.5); }
  const held = bound; if (!w.gravity) bind(w); // (nearestSurface, for flown; given back at the end: a page draws a replay's world beside the one it plays in)
  for (const m of w.soldiers) {
    if (!m.netPos) continue;
    // a change of magazine runs on between snapshots, so its drawing does not step
    if (m.netRl > 0 && !stands(m)) m.rl = Math.max(0.001, m.netRl - Math.min(Math.max(nowSec - m.netT, 0), 0.15));
    // a blade in the air keeps sweeping between snapshots: where its arc would be by now, from the tick it was sent at and the time since
    if (m.arc) { const a = m.arc; a.th0 = a.th = arcAngle(a, Math.max(0, w.tick + Math.min(Math.max(nowSec - m.netT, 0), 0.15) / STEP - a.t0)); }
    // a tumbling frozen suit keeps turning between snapshots at the spin it was sent with
    // a live body's tumble is the suit's only, drawn on top of its facing: worked out here from its spin
    if (!m.full) { turnOwn(m); const wl = m.spin.length(), adt = m.advT ? Math.min(Math.max(nowSec - m.advT, 0), 0.1) : 0; if (m.hold) { if (m.tq.w < 0.9999) m.tq.slerp(_dq.identity(), Math.min(1, adt * 8)); } else if (wl > 1e-3) { _dq.setFromAxisAngle(_ax.copy(m.spin).divideScalar(wl), wl * adt); m.tq.premultiply(_dq).normalize(); if (wl < SPIN.level && !m.heldBy && !m.block) m.tq.slerp(_dq.identity(), Math.min(1, adt * SPIN.right)); } else if (!m.heldBy && m.tq.w < 0.9999) m.tq.slerp(_dq.identity(), Math.min(1, adt * 8)); }
    if (m.full && m.netQ) { const wl = m.spin.length(), age = Math.min(Math.max(nowSec - m.netT, 0), 0.15); if (wl > 1e-3) { _dq.setFromAxisAngle(_ax.copy(m.spin).divideScalar(wl), wl * age); m.q.copy(m.netQ).premultiply(_dq); m.up.set(0, 1, 0).applyQuaternion(m.q); m.fwd.set(0, 0, 1).applyQuaternion(m.q); } }
    const age = Math.min(Math.max(nowSec - m.netT, 0), m.rebased ? 1 : 0.15); // (a suit moved by its own player's press runs on from it until the server has heard it: see applySnapshot)
    // carry the body along at its velocity, then close part of any gap to the prediction: corrections
    // ease in, but a body in flight never trails behind where it should be
    const dt = m.advT ? Math.min(Math.max(nowSec - m.advT, 0), 0.1) : 0; m.advT = nowSec;
    const a = m.absorb; if (a && a.T) { a.t = Math.min(a.T, a.t0 + Math.max(nowSec - a.seen, 0)); const sp = m.vel.length(), x = a.t / a.T; if (sp > 1e-6) m.vel.multiplyScalar(m.wantGrab ? Math.exp(-5 * dt / a.T) : a.v0 * (1 - x * x * x) / sp); } // the slide runs down through the fold as it does in the sim, for a kick asked for between snapshots
    const far = (self != null && m.pilot === self) || m.rebased ? age : age + ahead; // rebased where it was drawn, which was already led
    const runs = age < (m.rebased ? 1 : 0.15), hard = meets(w, m);
    if (m.line && !m.line2 && swung(m, far, _p) && swung(m, far - dt, _pq)) { _pq.subVectors(_p, _pq); if (runs) m.pos.add(_pq); if (dt > 0) (m.drawnVel || (m.drawnVel = V3())).copy(_pq).divideScalar(dt); }
    else { if (hard && m.netVel.lengthSq() > 1) flown(m, far, _p); else _p.copy(m.netPos).addScaledVector(m.netVel, far); if (runs) m.pos.addScaledVector(m.netVel, dt); (m.drawnVel || (m.drawnVel = V3())).copy(m.netVel); }
    if (m.pos.distanceToSquared(_p) > 9 || smooth >= 1) m.pos.copy(_p); // a teleport (takeover, reset): snap, do not glide; a replay draws the snapshots as they are
    else if (CORRECT.tau <= 0) m.pos.lerp(_p, smooth);
    else if (dt > 0) { _dc.subVectors(_p, m.pos); const gap = _dc.length(), cap = (CORRECT.min + CORRECT.share * m.netVel.length()) * dt, step = Math.min(gap * (1 - Math.exp(-dt / CORRECT.tau)), cap); if (gap > 1e-9) m.pos.addScaledVector(_dc, step / gap); }
    if (hard && m.netVel.lengthSq() > 1 && m.room < 6) outOf(m.pos);
  }
  if (held && held !== w && bound === w) bind(held);
}
