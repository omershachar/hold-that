// The sandbox's scenes: a staged moment of play, or a battle the title starts, kept as data and nothing else, so the rules' tests, the page and a
// recording all build the same world from it. A scene is
//   { id, title, group, world, tick, ops, log, setup }
//   world: createWorld's config (always sandbox: true and one seat; the seed is the battle's own unless it names one)
//   tick: the world is played up to this tick before anyone sees it (a battle's moment); ops and log ticks are the world's own, from 0
//   ops: { [tick]: [sbx ops] } sent by pilot 0 just before that tick is stepped (at most SBX.most a tick). They place puppets, clear the room, lift the clock
//   log: [{ t, p, c }] the scene's own commands for a seat (a pilot's keys: the guard you raise in the guard-shot-eyes scene), before anything of yours
//   setup: what only the page does, in words (the camera; the styles); null when there is nothing
// Ids are the battle's own (soldier 0 is the seat's, then the rest of its side, then the other side), so a scene names who it places by id.
// Restart, undo and a recording are all a replay of (scene, log): the world is never edited from outside the rules, only by commands.
import { createWorld, step, setCommand, stateHash } from './world.js';
import { sandboxReset } from './sandbox.js';
import { SBX } from './constants.js';
import { PLAY } from './playground.js';

const FAR = [300, 300, 300]; // out of the fight: a watched scene's own seat is held here
const park = (id = 0) => ({ op: 'set', id, at: FAR, frozen: true });
const unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); }; // (a face is sent as a unit, so the sanitizer leaves it to the last bit)
const puppet = (id, at, face, more = {}) => ({ op: 'set', id, at, face: unit(face), puppet: true, ...more });
const keys = (id, cmd) => ({ op: 'set', id, cmd });
const staged = { battle: 'tdm', seats: [0], sandbox: true };
const duelIn = (map, more = {}) => ({ battle: 'duel', map, seats: [0], sandbox: true, ...more });
const endless = { op: 'endless' };

// the star the rope scenes swing round in the tdm room: the big one 22 to 34 m from (0, 14, 0) most nearly level with it (star 70 of that room)
const STAR = [20.98, 18.54, -18];
// the way a suit at (0, 14, 0) drifts sideways to that star: up x (STAR - o), as a unit
const SIDE = [-0.651, 0, -0.759];
const along = (k, o = [0, 14, 0]) => o.map((v, i) => +(v + SIDE[i] * k).toFixed(3));

export const SCENES = [
  // --- the sandbox: one player in the cube, two dummies that stand again (src/client/sbxroom.js keeps them and the bag full), no score and no end ---
  { id: 'sandbox', title: 'The sandbox: you alone in the cube with every weapon and two dummies', group: 'sandbox', world: { battle: 'duel', map: 'cube', arms: 'all', grenades: true, mines: true, seats: [0], sandbox: true }, tick: 60,
    ops: { 59: [{ op: 'bot', at: [4, -2, -3], side: 1, level: null }], 60: [{ op: 'set', id: 1, at: [0, 0, -6], face: [0, 0, 1], frozen: true }, { op: 'set', id: 2, at: [4, -2, -3], face: unit([-0.5, 0.3, 0.8]), frozen: true }, endless] }, // (every op by tick 60, the last the world is played to before a page takes it: a page's own command on a later tick would replace them)
    setup: 'The keys on the screen, the setups and the hologram, from the page.' },
  // --- a battle the title starts, as it starts it, with the clock lifted where the situation lifted it ---
  { id: 'duel-swing', title: 'You against one bot, with blades, in the dojo', group: 'dojo', world: duelIn('dojo', { arms: 'blades' }), tick: 60,
    ops: { 60: [{ op: 'set', id: 0, at: [0, 0, 6], hand: 'blade' }, { op: 'set', id: 1, at: [0, 0, -6], face: [0, 0, 1], hand: 'blade' }, endless] }, setup: 'The styles and the bot\'s level, from the page.' },
  { id: 'duel-swing-big', title: 'The same duel in the big room', group: 'dojo', world: duelIn(undefined, { arms: 'blades' }), tick: 60, ops: { 60: [endless] }, setup: 'Where the two start: the clearest spot near the middle, found by the page.' },
  { id: 'forest', title: 'The forest: just fly', group: 'forest', world: duelIn('forest'), tick: 60, ops: { 60: [{ op: 'set', id: 0, at: [2, -43.93, 2] }, { op: 'clear', keep: [] }, endless] } },
  { id: 'city', title: 'The city: just swing', group: 'city', world: duelIn('city'), tick: 60, ops: { 60: [{ op: 'set', id: 0, at: [22, -78.93, 26], face: [0, 0, -1] }, { op: 'clear', keep: [] }, endless] } },
  { id: 'city2', title: 'The city: just swing', group: 'city', world: duelIn('city', { crouch: true, freeHands: true, roll: true, reelRope: true, wallMoves: true }), tick: 60, ops: { 60: [{ op: 'set', id: 0, at: [22, -78.93, 26], face: [0, 0, -1] }, { op: 'clear', keep: [] }, endless] } },
  { id: 'city3', title: 'The city: just swing', group: 'city', world: duelIn('city', { crouch: true, freeHands: true, roll: true, arms: 'all', handgun: true, seed: 11, diff: 1, lines: 'endless', moves: 'weight', gloves: true }), tick: 60, ops: { 60: [{ op: 'set', id: 0, at: [22, -78.93, 26], face: [0, 0, -1] }, { op: 'clear', keep: [] }, endless] } }, // (the city as it is played now, in the body with weight the Playground has, and grip gloves to climb with; 'city' and 'city2' stay as recordings of them need them)
  { id: 'chase', title: 'Run from the police', group: 'city', world: duelIn('playground', { arms: 'blades', handgun: true, seed: 11, diff: 1, crouch: true, freeHands: true, roll: true, lines: 'endless', moves: 'weight', chase: true }), tick: 60, ops: { 60: [{ op: 'clear', keep: [0] }, endless, { op: 'set', id: 0, at: PLAY.stops[0].at, vel: [0, 0, 0], face: PLAY.stops[0].face }] } },
  { id: 'playground', title: 'The Playground: a place for every move', group: 'city', world: duelIn('playground', { arms: 'all', handgun: true, seed: 11, diff: 1, crouch: true, freeHands: true, roll: true, lines: 'endless', moves: 'weight' }), tick: 60, ops: { 60: [{ op: 'clear', keep: [0] }, endless, { op: 'set', id: 0, at: PLAY.stops[0].at, vel: [0, 0, 0], face: PLAY.stops[0].face }] } },
  { id: 'forest-duel', title: 'The forest: you against one bot', group: 'forest', world: duelIn('forest'), tick: 60,
    ops: { 60: [{ op: 'set', id: 0, at: [2, -43.93, 2] }, { op: 'set', id: 1, at: [2, -43.93, -18], face: [0, 0, 1] }, endless] } },
  { id: 'forest-watch', title: 'The forest: watch four bots against four', group: 'forest', world: { battle: 'tdm', map: 'forest', seats: [0], sandbox: true }, tick: 60,
    ops: { 60: [park(), { op: 'clear', keep: [1, 2, 3, 4, 6, 7, 8, 9] }, endless] }, setup: 'Watched with the game\'s own camera.' },
  { id: 'steel-watch', title: 'The Steel Cube: watch four bots against four', group: 'battles', world: { battle: 'tdm', map: 'steel', seats: [0], sandbox: true }, tick: 60,
    ops: { 60: [park(), { op: 'clear', keep: [1, 2, 3, 4, 6, 7, 8, 9] }, endless] }, setup: 'Watched with the game\'s own camera.' },
  { id: 'wilds', title: 'The wilds: Hollowgate and the forests, just fly', group: 'wilds', world: duelIn('wilds'), tick: 60, ops: { 60: [{ op: 'clear', keep: [] }, endless] } },
  { id: 'wilds-battle', title: 'The wilds: four against four, bots', group: 'wilds', world: { battle: 'tdm', map: 'wilds', team: 4, arms: 'blades', seats: [0], sandbox: true }, tick: 60, ops: { 60: [endless] } },
  { id: 'deepwood', title: 'The deepwood: the old forest and its giants, just fly', group: 'deepwood', world: duelIn('deepwood'), tick: 60, ops: { 60: [{ op: 'clear', keep: [] }, endless] } },
  // the fights the Giants screen offers, as it builds them: no ops at all
  ...[['forest-tdm', 'forest', 'tdm', 4, 'The forest: team fight, you and three bots against four'], ['forest-hunt', 'forest', 'hunt', 4, 'The forest: the hunt'],
    ['wilds-duel', 'wilds', 'duel', 1, 'The wilds: you against one bot'], ['wilds-hunt', 'wilds', 'hunt', 4, 'The wilds: the hunt'],
    ['deepwood-duel', 'deepwood', 'duel', 1, 'The deepwood: you against one bot'], ['deepwood-tdm', 'deepwood', 'tdm', 4, 'The deepwood: team fight, you and three bots against four'],
    ['deepwood-hunt', 'deepwood', 'hunt', 4, 'The deepwood: the hunt']].map(([id, map, battle, team, title]) => ({ id, title, group: map, world: { battle, map, team, arms: 'blades', lines: true, seats: [0], sandbox: true }, tick: 60, ops: {} })),
  // --- staged between two puppets: A (6, the other side) and B (1) in the tdm room, your own seat held out of the way ---
  { id: 'guard-shot', title: 'A guard against a shot', group: 'guards', world: staged, tick: 60,
    ops: { 60: [{ op: 'clear', keep: [1, 6] }, park(), puppet(1, [-3, 14, 0], [1, 0, 0], { hand: 'blade' }), puppet(6, [3, 14, 0], [-1, 0, 0])],
      84: [keys(1, { guard: true })], 132: [keys(6, { fire: true })], 136: [keys(1, { guard: false })], 204: [keys(1, { guard: true })], 208: [keys(6, { fire: true })], 282: [keys(1, { guard: false })] } },
  { id: 'guard-shot-eyes', title: 'The same guard, through your own eyes', group: 'guards', world: staged, tick: 60,
    ops: { 60: [{ op: 'clear', keep: [0, 6] }, { op: 'set', id: 0, at: [0, 14, 0] }, puppet(6, [0.6, 14.1, -7], [0, 0, 1]), keys(6, { at: [0, 14.3, 0] })], 168: [keys(6, { fire: true })] },
    log: [{ t: 88, p: 0, c: { swap: true } }, { t: 89, p: 0, c: {} }, { t: 164, p: 0, c: { guard: true } }, { t: 260, p: 0, c: {} }] },
  { id: 'parry', title: 'A guard against a cut, then a thrown blade', group: 'guards', world: staged, tick: 60,
    ops: { 60: [{ op: 'clear', keep: [1, 6] }, park(), puppet(1, [-1.1, 14, 0], [1, 0, 0], { hand: 'blade' }), puppet(6, [1.1, 14, 0], [-1, 0, 0], { hand: 'blade' })],
      108: [keys(1, { guard: true })], 112: [keys(6, { slash: true })], 118: [keys(1, { at: [1.1, 14, 0] })], 132: [keys(1, { guard: false })], 152: [keys(1, { throw: true })] } },
  { id: 'clash', title: 'Two blades clashing', group: 'clashes', world: staged, tick: 60,
    ops: { 60: [{ op: 'clear', keep: [1, 6] }, park(), puppet(1, [-2, 14, 0], [1, 0, 0], { hand: 'blade', vel: [0.8, 0, 0] }), puppet(6, [2, 14, 0], [-1, 0, 0], { hand: 'blade', vel: [-0.8, 0, 0] })],
      124: [keys(1, { slash: true }), keys(6, { slash: true })] } },
  { id: 'clash-late', title: 'Two blades, one a moment late', group: 'clashes', world: staged, tick: 60,
    ops: { 60: [{ op: 'clear', keep: [1, 6] }, park(), puppet(1, [-2, 14, 0], [1, 0, 0], { hand: 'blade', vel: [0.8, 0, 0] }), puppet(6, [2, 14, 0], [-1, 0, 0], { hand: 'blade', vel: [-0.8, 0, 0] })],
      124: [keys(6, { slash: true })], 130: [keys(1, { slash: true })] } },
  { id: 'rope-swing', title: 'A rope swing', group: 'ropes', world: staged, tick: 60,
    ops: { 60: [{ op: 'clear', keep: [1] }, park(), puppet(1, [0, 14, 0], [1, 0, 0], { vel: SIDE.map(v => v * 7) }), keys(1, { at: STAR })], 100: [keys(1, { at: STAR, line: 1 })], 244: [keys(1, { line: 0 })] } },
  { id: 'whip-guard', title: 'A whip cut into a guard', group: 'ropes', world: staged, tick: 60,
    ops: { 60: [{ op: 'clear', keep: [1, 6] }, park(), puppet(6, along(-5), SIDE, { hand: 'blade', vel: SIDE.map(v => v * 10) }), puppet(1, [9.91, 18.48, -24.67], [-0.464, -0.174, 0.869], { hand: 'blade' })],
      76: [keys(1, { guard: true })], 90: [keys(6, { at: STAR, line: 1 })], 144: [keys(6, { line: 0 })], 169: [keys(6, { at: [9.91, 18.48, -24.67], slash: true })] },
    setup: 'Where the guard stands and when the cut comes were found by a rehearsal of the same swing.' },
  { id: 'frozen-suit', title: 'A frozen suit', group: 'freezes', world: staged, tick: 60,
    ops: { 60: [{ op: 'clear', keep: [1, 6] }, park(), puppet(1, [-2.5, 14, 0], [1, 0, 0]), puppet(6, [4.5, 14, 0], [-1, 0, 0]), keys(6, { at: [-2.5, 13.45, 0] })],
      108: [keys(6, { fire: true })], 110: [keys(6, { at: [-2.5, 14, 0] })], 156: [keys(6, { fire: true })], 204: [keys(6, { fire: true })], 252: [keys(6, { fire: true })], 300: [keys(6, { fire: true })], 348: [keys(6, { fire: true })] } },
  // --- a bot battle as it happens, at a fixed moment of it: no ops, only how far it is played first ---
  { id: 'battle-opening', title: 'A battle opens', group: 'battles', world: staged, tick: 186, ops: {}, setup: 'The camera follows soldier 2.' },
  { id: 'battle-blades', title: 'Bots fighting with blades', group: 'battles', world: staged, tick: 1060, ops: {}, setup: 'The camera circles soldier 1.' },
  { id: 'battle-gun', title: 'A bot is shot in a real battle', group: 'battles', world: staged, tick: 3640, ops: {}, setup: 'The camera follows soldier 1.' },
].map(s => ({ log: [], setup: null, ...s, world: { crouch: true, freeHands: true, handgun: true, roll: true, ...s.world } })); // (today's sword, as every battle the game makes)
export const SCENE = Object.fromEntries(SCENES.map(s => [s.id, s]));

/* ---- a scene played: restart, undo and a recording are each a replay of (scene, log) ---- */
// A log entry is { t, p, c }: pilot p's command c, given just before tick t is stepped. A pilot's command stays until the next one (as a seat's does);
// c.sbx is an op list the pilot sent. The scene's own ops go first on their tick, then its own log, then yours.
export const sceneOf = s => typeof s === 'string' ? SCENE[s] || null : s;
function byTick(scene, log) {
  const at = new Map(), add = (t, e) => { if (!at.has(t)) at.set(t, []); at.get(t).push(e); };
  for (const t of Object.keys(scene.ops || {})) add(+t, { p: 0, c: null, sbx: scene.ops[t] });
  for (const e of scene.log || []) add(e.t, e);
  for (const e of log) add(e.t, e);
  return at;
}
// the world of a scene, its own ops and log and then yours applied, stepped to `tick`; when it is not given, to just after the scene's start (its tick, with that tick's ops done) or the last tick your log names.
// old: the world this one replaces, when there is one: the numbers its rule ops wrote into the rules' tables go back first, so the new world starts from the rules' own.
// hashes(w) is called after every step, for a recording
export function playScene(scene, log = [], { tick, old, seed, each } = {}) {
  scene = sceneOf(scene); if (!scene) throw new Error('no such scene');
  if (old) sandboxReset(old);
  const end = tick ?? Math.max((scene.tick || 0) + 1, ...log.map(e => e.t + 1)), feed = sceneFeeder(scene, log);
  const w = createWorld({ ...scene.world, ...(seed != null ? { seed } : {}) });
  while (w.tick < end) { feed(w); step(w); if (each) each(w); }
  return w;
}
// what a scene and a log give the world just before each step: feed(w) before step(w). The page's replay (src/sandbox/replay.js) uses it too
export function sceneFeeder(scene, log = []) {
  const at = byTick(sceneOf(scene), log);
  return w => { for (const e of at.get(w.tick) || []) { const p = w.pilots[e.p]; if (!p) continue; if (e.sbx) setCommand(w, e.p, { ...p.cmd, sbx: e.sbx }); else setCommand(w, e.p, e.c); } };
}
// A recording: { kind: 'hold-that-scene', v: 2, scene, world, seed, log, ticks, hashes } and nothing else. scene: the id it was played from, or null for a world
// config of its own (world), which then holds everything; seed: the world's; hashes: [tick, stateHash] every `every` ticks and at the end, the proof a replay is the same battle
// (tidy: keep recordScene: makes the recordings the replay is tested on)
export function recordScene(scene, log, { tick, every = 60, old } = {}) {
  const s = sceneOf(scene), hashes = [], w = playScene(s, log, { tick, old, each: w => { if (w.tick % every === 0) hashes.push([w.tick, stateHash(w)]); } });
  if (!hashes.length || hashes[hashes.length - 1][0] !== w.tick) hashes.push([w.tick, stateHash(w)]);
  const rec = { kind: 'hold-that-scene', v: 2, scene: SCENE[s.id] === s ? s.id : null, world: SCENE[s.id] === s ? null : s, seed: w.seed, log, ticks: w.tick, hashes };
  return { rec, w };
}
// the scene a recording was played from: one of SCENES by its id, or the scene it carries whole
export const sceneOfRecording = r => r.scene ? SCENE[r.scene] || null : r.world;
export const isSceneRecording = r => !!r && r.kind === 'hold-that-scene' && r.v === 2 && Array.isArray(r.log) && Array.isArray(r.hashes) && (typeof r.scene === 'string' || !!r.world);
// a recording played again: { w, ok, diverged: the first tick whose hash differs or null, lastGood }. old: as playScene's
export function replayScene(rec, { old } = {}) {
  if (!isSceneRecording(rec)) throw new Error('not a scene recording');
  const scene = sceneOfRecording(rec); if (!scene) throw new Error(`no scene ${rec.scene}`);
  const want = new Map(rec.hashes); let diverged = null, lastGood = -1;
  const w = playScene(scene, rec.log, { tick: rec.ticks, old, seed: rec.seed, each: w => { if (diverged != null || !want.has(w.tick)) return; if (want.get(w.tick) === stateHash(w)) lastGood = w.tick; else diverged = w.tick; } });
  return { w, ok: diverged === null, diverged, lastGood };
}
// a scene's op lists, each within what one command carries
// (tidy: keep sceneOpsFit: the tests hold every scene to it)
export const sceneOpsFit = s => Object.values(s.ops || {}).every(l => l.length <= SBX.most);
