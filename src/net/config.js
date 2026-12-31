// The world's config, spelled once. cleanRoomConfig turns what a client asked for into the config a room keeps (and sends in `room`);
// worldOptions turns a config, from a room, from `start` or from a record, into what createWorld is given. A new world option is added
// here and nowhere else: test/world-config.test.mjs checks that a mirror built from a room's config is the room's world. No DOM, no sockets.
import { BATTLES, MODES, MAPS, DEFAULT_MAP, LOADOUTS, DEFAULT_ARMS, AMMO, DOJO_BATTLES, cleanBotRespawn, cleanFireRate } from '../sim/index.js';

export const ROOM_SIDE_LIMIT = 8;       // humans per side

export const validBattle = b => b === 'versus' || (typeof b === 'string' && Object.hasOwn(MODES, b)) || (Number.isInteger(b) && b >= 0 && b < BATTLES.length);
// battles with two sides of people: versus and every arena mode (Dead Orbit: survivors and the Drift)
export const twoSided = b => b === 'versus' || (typeof b === 'string' && Object.hasOwn(MODES, b));
export const sideLimit = b => b === 'duel' ? 1 : ROOM_SIDE_LIMIT;

// sizes asked for by a client: two whole numbers, clamped, or none at all. A null is a side left on Auto
export const cleanTeam = t => Array.isArray(t) && t.length === 2 && t.every(n => n === null || Number.isInteger(n)) && t.some(n => n !== null) ? t.map(n => n === null ? null : Math.max(1, Math.min(40, n))) : null;

// a client's create message, cleaned: every field is one the sim knows or its default
// (the dojo, a development room, is open online for what it holds: a duel or a team fight)
export function cleanRoomConfig(m) {
  const battle = validBattle(m.battle) ? m.battle : 'versus', diff = [0, 1, 2].includes(m.diff) ? m.diff : 1;
  return { battle, diff, map: typeof m.map === 'string' && (Object.hasOwn(MAPS, m.map) || m.map === 'dojo' && DOJO_BATTLES.includes(battle)) ? m.map : DEFAULT_MAP, arms: typeof m.arms === 'string' && Object.hasOwn(LOADOUTS, m.arms) ? m.arms : DEFAULT_ARMS, lines: m.lines === 'endless' ? 'endless' : m.lines !== false, team: cleanTeam(m.team), botRespawn: cleanBotRespawn(m.botRespawn), grenades: m.grenades === true, mines: m.mines === true, ...(Number.isInteger(m.ammo) && m.ammo >= 0 && m.ammo <= AMMO.most ? { ammo: m.ammo } : {}), ...(cleanFireRate(m.fireRate) !== 1 ? { fireRate: m.fireRate } : {}) };
}

// what createWorld is given for a config. The seed, the seats, the mind and the like are the caller's to add; `team` is the config's own sizes
export const worldOptions = c => ({ battle: c.battle, diff: c.diff, seed: c.seed, team: c.team ?? undefined, map: c.map, arms: c.arms, lines: c.lines, botRespawn: c.botRespawn, fireRate: c.fireRate, grenades: c.grenades === true, ammo: c.ammo, mines: c.mines === true, brace: c.brace === true, prone: c.prone === true, crouch: c.crouch === true, stance: c.stance === true, freeHands: c.freeHands === true, handgun: c.handgun === true, shotgun: c.shotgun === true, ranges: c.ranges === true, pace: c.pace === true, sights: c.sights === true, clips: c.clips === true, longsword: c.longsword === true, moves: c.moves, gloves: c.gloves === true, wind: c.wind === true });

// the config a client needs to build an identical mirror world (an arena's team size decides its soldier ids), read back off a world: worldOptions' own fields, so that createMirror(worldConfig(w)) is w
export const worldConfig = w => ({ battle: w.battle, diff: w.diffIdx, seed: w.seed, versus: w.versus, team: w.team, map: w.map, arms: w.arms, lines: w.lines, ...(w.botRespawn != null ? { botRespawn: w.botRespawn } : {}), ...(w.fireRate ? { fireRate: w.fireRate } : {}), ...(w.grenadesOn ? { grenades: true } : {}), ...(w.ammo != null ? { ammo: w.ammo } : {}), ...(w.minesOn ? { mines: true } : {}), ...(w.brace ? { brace: true } : {}), ...(w.prone ? { prone: true } : {}), ...(w.crouch ? { crouch: true } : {}), ...(w.stance ? { stance: true } : {}), ...(w.handgun ? { handgun: true } : {}), ...(w.shotgun ? { shotgun: true } : {}), ...(w.ranges ? { ranges: true } : {}), ...(w.pace ? { pace: true } : {}), ...(w.sights ? { sights: true } : {}), ...(w.clips ? { clips: true } : {}), ...(w.longsword ? { longsword: true } : {}), ...(w.moves ? { moves: w.moves } : {}), ...(w.gloves ? { gloves: true } : {}), ...(w.wind ? { wind: true } : {}) });
