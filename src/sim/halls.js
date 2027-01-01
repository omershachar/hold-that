/* The arenas inside the Open City's giant buildings (opencity.js: OPEN.halls). Each is the weightless room it always was, a world of its own with its own battle, held by the city's (`w.inner`) and stepped by the city's step:
   through a building's gate he is taken out of one and put into the other with his place in the tunnel, his speed, his look and what was in his hand. Only one of the two runs: while he is inside the city stands still,
   its clock too (its ticks go on, for a recording is counted in them), and a room he has left stands still until he is back in it.
   A command and its sandbox ops go to the world he is in. Only in a world made with `halls: true`, and for one player: the two worlds and the way between them are all in the city's stateHash, so a recording of the city holds what was played inside */
import * as THREE from 'three';
import { W, bind } from './ctx.js';
import { H, V3, R, GAME_GUNS, GAME_MIND } from './constants.js';
import { OPEN } from './opencity.js';
import { DEFAULT_ARMS, SLOTS, WEAPONS, carries } from './weapons.js';
import { overGate, releaseBody } from './physics.js';
import { releaseLine } from './line.js';
import { lowerGuard } from './combat.js';

// a gate leads through `past` metres into its tunnel, and he comes out of the other `clear` metres further on, so he does not go back by standing still. floor: how far under the middle of a gate the city's ground is
export const HALL = { past: 3, clear: 1, floor: 4 };
const _x = V3(), _z = V3(), _m = new THREE.Matrix4(), Y = OPEN.floor;
export const startHalls = w => { w.halls = OPEN.halls.map(() => null); w.inner = null; };
// the world he is in, and the one a recording is of
export const shownWorld = w => w && w.inner || w;
export const rootWorld = w => w && w.outer || w;

// the city and a room look at each other from behind: the building's north door (toward -z) is the room's gate at +z. A half turn about the vertical, the same both ways.
// A building with `front: 1` has its front door on the south side (+z): the two lie the same way and nothing turns. Either way the front door is his own side's gate, so he does not walk in among the others
export const hallTurns = S => !(S.front > 0);
const turned = v => { v.x = 0 - v.x; v.z = 0 - v.z; return v; };
const turnedQ = q => q.set(q.z, q.w, 0 - q.x, 0 - q.y);
// may he go: on his own feet or drifting, his hands free of ice, and nobody else's. A frozen body meets the tunnel's end as it always did
const free = s => !s.full && !s.fr.arms && !s.dormant && !s.gone && !s.drives && !s.nabbed && !s.heldBy && !s.zombie;
// which building's tunnel he is through in, or -1. (`half`: from the middle of the building to where one world becomes the other)
const half = S => S.half + HALL.past;
const goesIn = s => { if (!free(s)) return -1; return OPEN.halls.findIndex(S => Math.abs(s.pos.x - S.at[0]) < S.gate / 2 && Math.abs(s.pos.z - S.at[1]) < half(S) && s.pos.y > Y && s.pos.y < Y + S.gate); };
const goesOut = s => free(s) && Math.abs(s.pos.z) > H + HALL.past && overGate(s.pos.x, s.pos.y);

// nothing he had begun, and no rope or hand on him, waits in the world he leaves (W is that one)
export function letGoAll(s) {
  for (const o of W.soldiers) for (const l of [o.line, o.line2]) if (l && (o === s || l.body === s)) releaseLine(o, false, l); if (s.hold) releaseBody(s); if (s.heldBy) releaseBody(s.heldBy); lowerGuard(s);
  s.arc = null; s.crawl = null; s.contact = null; s.grab = false; s.absorb = null; s.swing = null; s.block = null; s.burst = null; s.windup = null; s.windT = -1; s.cutT = -1; s.cutAim = null; s.kickBuf = null; s.whip = null; s.roll = null; s.run = null; s.glove = null; s.hop = undefined; s.hit = null; s.stunT = -1; s.prone = false; s.crouched = false; s.tucked = false; s.tuckT = 0; s.noProne = false;
  if (W.stance) { s.slide = null; s.dive = false; s.wantCrouch = false; s.crouchTap = false; } // (he comes out on his feet)
}
// what goes with him: his speed, his look, frozen legs and how long they have been, and what he holds, if the suit there has it. The place is the caller's
function carryOver(from, to, was, w, S) {
  const turns = hallTurns(S); to.vel.copy(from.vel); to.spin.set(0, 0, 0); to.q.copy(from.q); for (const k of ['up', 'fwd', 'aim']) to[k].copy(from[k]); if (turns) { turnedQ(to.q); for (const k of ['vel', 'up', 'fwd', 'aim']) turned(to[k]); }
  to.fr.legs = from.fr.legs; to.hitT = w.time - (was.time - from.hitT); to.lefty = from.lefty; if (was.items) { w.items = was.items; to.item = from.item; to.mine = from.mine; } // (one table of items for the city and its halls)
  const has = k => !!k && carries(w, k, to) && WEAPONS[k].has(to), any = () => SLOTS.find(has) || null, k = from.stowed ? from.handWas : from.hand;
  to.stowed = !!from.stowed && has(k); to.handWas = to.stowed ? k : null; to.hand = to.stowed || !k ? null : has(k) ? k : any();
}
function enter(w, k, build) {
  const S = OPEN.halls[k], s = w.pilots[0].soldier; letGoAll(s); let I = w.halls[k];
  if (!I) { // the room as the game makes it, with its battle on and no end to it
    I = w.halls[k] = build({ map: S.map, battle: S.battle, arms: DEFAULT_ARMS, seats: [0], seed: (Math.imul(w.seed >>> 0, 31) + k + 1) >>> 0, diff: w.diff, lines: w.lines, sandbox: w.sandbox, own: w.own, crouch: true, stance: true, freeHands: true, handgun: true, ...GAME_GUNS, roll: true, mind: GAME_MIND });
    I.def = { ...I.def, scoreTo: Infinity, timeLimit: Infinity }; I.timeLimit = Infinity; I.sbxWas = w.sbxWas || (w.sbxWas = {}); Object.defineProperty(I, 'outer', { value: w, enumerable: false });
  }
  bind(I); const p = I.pilots[0], t = p.soldier; letGoAll(t); carryOver(s, t, w, I, S); const dx = s.pos.x - S.at[0], south = s.pos.z > S.at[1];
  t.pos.set(hallTurns(S) ? 0 - dx : dx, s.pos.y - Y - HALL.floor, (south === hallTurns(S) ? -1 : 1) * (H + HALL.past - HALL.clear)); p.cmd = { ...w.pilots[0].cmd, sbx: null }; p.consumed = true; w.inner = I;
}
function leave(w) {
  const I = w.inner, k = w.halls.indexOf(I), S = OPEN.halls[k], t = I.pilots[0].soldier, s = w.pilots[0].soldier, turns = hallTurns(S), side = t.pos.z > 0 === turns ? -1 : 1; letGoAll(t);
  bind(w); carryOver(t, s, I, w, S); const wide = S.gate / 2 - R - 0.02, x = Math.max(-wide, Math.min(wide, t.pos.x)); s.pos.set(turns ? S.at[0] - x : S.at[0] + x, Math.min(Y + S.gate - R - 0.02, Math.max(Y + R + 0.02, t.pos.y + HALL.floor + Y)), S.at[1] + side * (half(S) + HALL.clear)); t.vel.set(0, 0, 0);
  // where there is a ground heads are up, whichever way up he drifted out
  _z.copy(s.aim); _z.y = 0; if (_z.lengthSq() < 1e-6) _z.set(0, 0, side); _z.normalize(); s.up.set(0, 1, 0); s.fwd.copy(_z); _x.crossVectors(s.up, _z); _m.makeBasis(_x, s.up, _z); s.q.setFromRotationMatrix(_m); w.inner = null;
}
// one tick of the city and of what is inside it. one(w, dt): a world's own tick; build: createWorld
export function hallsTick(w, dt, one, build) {
  const I = w.inner, p = w.pilots[0];
  if (I) {
    const q = I.pilots[0]; if (!p.consumed) { q.cmd = p.cmd; q.consumed = false; p.consumed = true; /* (one command, not a copy: the rules clear its presses in place, and a recording asks the city's what is left of it) */ } q.connected = p.connected;
    one(I, dt); w.tick++; if (goesOut(q.soldier)) leave(w);
  } else { one(w, dt); const k = goesIn(p.soldier); if (k >= 0) enter(w, k, build); }
  bind(w); return w;
}
// what a hash of the city folds in while he is inside: which room, and the room's own hash
export function hallsMix(w, mix, hash) { if (!w.inner) return; mix(w.halls.indexOf(w.inner) + 1); const h = hash(w.inner); mix(parseInt(h.slice(0, 4), 16)); mix(parseInt(h.slice(4), 16)); }
