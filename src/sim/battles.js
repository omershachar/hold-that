// Drill definitions and star layouts. Pure data plus a seeded layout generator.
import { mulberry, dsin, dcos } from './constants.js';

export const OUR_ARMY = { name: 'Kestrel Army', short: 'Kestrel', color: 0x4f9fd8 };
// the side-1 army when it is commanded by people (versus)
export const RIVAL_ARMY = { name: 'Condor Army', short: 'Condor', color: 0xc8431f };

export const DIFF = [
  { name: 'Recruit', enemyAcc: 0.8, enemyReact: 1.35, ourAcc: 1.15 },
  { name: 'Soldier', enemyAcc: 1, enemyReact: 1, ourAcc: 1 },
  { name: 'Commander', enemyAcc: 1.25, enemyReact: 0.8, ourAcc: 0.85 },
];

export const BATTLES = [
  {
    name: 'Standard Army', eyebrow: 'Drill 1 of 3 · both gates open together', intro: 'Condor Army is in the room',
    enemies: [{ name: 'Condor Army', color: 0xc8431f, accuracy: 0.6, reaction: 0.8, preset: 'gate', doctrine: 'line' }],
    stars: 'balanced', seed: 11,
    text: 'Condor Army comes through its gate the moment you come through yours. They fight the way the manual says: in a line, upright, with the far wall as their floor. Their torsos are wide open.',
    tip: 'Tuck with C and come at them feet first: your legs take the hits. Order a squad to hold a star (Z 2) and they will shoot from cover.',
  },
  {
    name: 'They Were Here First', eyebrow: 'Drill 2 of 3 · the enemy was let in early', intro: 'Hornet Army owns the stars',
    enemies: [{ name: 'Hornet Army', color: 0xd9a21b, accuracy: 0.52, reaction: 1.0, preset: 'setup', doctrine: 'cover' }],
    stars: 'forward', seed: 23,
    text: 'The teachers opened Hornet\'s gate ten minutes before yours. They own every star in the middle of the room and are already waiting behind them, feet toward you. A straight attack dies in the open.',
    tip: 'Their commander chases what it sees. Send one squad loud around a flank (Z 4), and when their guards leave the gate, rush it with another (Z 3). Four corners, then one through.',
  },
  {
    name: 'Two Armies', eyebrow: 'Drill 3 of 3 · eighty against forty', intro: 'Lynx and Raptor, both at once',
    enemies: [{ name: 'Lynx Army', color: 0x8c66d6, accuracy: 0.38, reaction: 1.0, preset: 'setup', doctrine: 'cover' }, { name: 'Raptor Army', color: 0xd13a6c, accuracy: 0.36, reaction: 1.1, preset: 'gate', doctrine: 'line' }],
    stars: 'wall', seed: 37,
    text: 'Two armies at once, which the rules never forbade. Lynx holds the star wall in the centre; Raptor pours in behind them. You cannot freeze eighty soldiers. You do not have to. The battle is over when five of yours are at their gate.',
    tip: 'Spend a squad as a screen, send the rest straight to the gate and ignore everything else.',
  },
];

export const TRAINING = { name: 'Launch Room', eyebrow: 'Training · no enemy, five flying targets', intro: 'Learn to move before you learn to fight', enemies: [{ name: 'Targets', color: 0xa8865a, accuracy: 0, reaction: 9, preset: 'dummy', doctrine: 'cover' }], stars: 'training', seed: 3 };

// versus: two human-commanded armies, a mirrored star field, no AI commander on either side
export const VERSUS = { name: 'Mirror Room', eyebrow: 'Versus · army against army', intro: 'Kestrel and Condor, both led by people', stars: 'balanced', seed: 51, versus: true, enemies: [],
  text: 'Two armies, both led by players. The star field is mirrored through the centre, so neither gate has the better approach. Every soldier nobody pilots fights for the squad orders their side gives.',
  tip: 'Whoever holds the middle stars sees the most of the room. Whoever ignores the middle and works the gate rule may not need to.' };

// Arena modes: small teams, respawns, a score to reach. Every seat nobody takes is a bot. `arena` names the rule set
// in modes.js; `team` is the default size of each side (a room grows it to fit its players)
export const HORDE_ARMY = { name: 'The Drift', short: 'Drift', color: 0x8fd14f };
export const MODES = {
  duel: { name: 'Duel', eyebrow: 'Arena · one against one', intro: 'Two suits. One room. First to five.', arena: 'duel', team: 1, scoreTo: 5, respawn: 3, timeLimit: 300, stars: 'duel', seed: 61,
    text: 'One soldier against one. A suit frozen whole, by a hit to the body or the head, scores, and thaws back at its own gate three seconds later. The blade is worth carrying in: one cut ends a duel the gun has been dragging out.',
    tip: 'Throw the blade only when they cannot dodge: right after they push off, when their path is a straight line. You will not get it back until you respawn.' },
  tdm: { name: 'Team Deathmatch', eyebrow: 'Arena · four against four', intro: 'Thirty freezes wins it', arena: 'tdm', team: 4, scoreTo: 30, respawn: 4, timeLimit: 420, stars: 'arena', seed: 67,
    text: 'Two squads, endless thaws. Every enemy suit you lock is a point, every one of yours is a point for them. Thirty wins; when the clock runs out, the lead does.',
    tip: 'A frozen body is cover you can carry: drift into one, hold Shift, and it drifts with you. Push off it to send it one way and yourself the other.' },
  ctf: { name: 'Capture the Flag', eyebrow: 'Arena · four against four', intro: 'Take theirs. Keep yours.', arena: 'ctf', team: 4, scoreTo: 3, respawn: 5, timeLimit: 600, stars: 'arena', seed: 73,
    text: 'Each flag floats in the mouth of its gate. Touch theirs to take it, bring it to yours while yours is home. Frozen carriers drop it where they drift. A flag can be thrown: eight kilos, so you go backward when it goes forward.',
    tip: 'Throw the flag to a teammate further down the room (the blade key while carrying). Touch your own dropped flag to send it home.' },
  comet: { name: 'Comet', eyebrow: 'Arena · four against four', intro: 'Through their rings. Catch the firefly.', arena: 'comet', team: 4, scoreTo: 100, respawn: 4, timeLimit: 420, stars: 'arena', seed: 89,
    text: 'One comet floats in the room. Touch it to carry it, throw it, pass it. Through one of their three rings from the front: ten points. Now and then a firefly flits through the middle: whoever touches it takes thirty. A frozen carrier lets the comet go.',
    tip: 'Fire or cut while carrying to throw. Throw from in front of a ring, close: a comet that grazes the hoop does not count.' },
  survival: { name: 'Dead Orbit', eyebrow: 'Survival · waves of the Drift', intro: 'They come out of the vents', arena: 'survival', team: 4, waves: 10, stars: 'hive', seed: 79,
    text: 'Something has been living in the room\'s ventilation. It wears old suits, it has no gun, and it does not stop. Every wave more crawl out of the walls. Hold the middle, keep each other thawed, and last ten waves. Or join the Drift and pull them apart.',
    tip: 'A head or torso hit shatters a Drifter. Brutes take two. Hold Shift next to a frozen teammate for a second and a half to thaw them; everyone thaws between waves.' },
};
export const ARENA_SIDES = { survival: ['Survivors', 'The Drift'], hunt: ['Hunters', 'The Giants'] };
// giants: true on a battle's data (the hunt, the range's one still target) is what puts giants in a room with gravity; every other battle (a duel, a team fight, a flag) is played there with none,
// so nothing but the fighters decides it. createWorld's giants: true asks for them anyway (tools, tests), giants: false takes them away (never from a hunt)
// modes only a room with gravity holds (the forest, the wilds), kept out of MODES so no weightless menu, room server or agent offers them. hunt: one side's pilots and their bots
// against the giants (giants.js). A giant dropped is a point (score[0]); a pilot a giant puts Down is out for `respawn` seconds and a point to the giants (score[1]). scoreTo giants wins it; the clock running out loses it
export const GRAVITY_MODES = {
  hunt: { name: 'Hunt', eyebrow: 'Gravity · the pilots against the giants', intro: 'Something is walking in the trees', arena: 'hunt', team: 4, scoreTo: 6, respawn: 5, timeLimit: 480, stars: 'arena', seed: 83, giants: true,
    text: 'The giants are awake. They see you from far off, they walk to you, they swat you out of the air and close their hands on you. Get behind one and cut the back of its neck, fast: it falls, and stays down half a minute. Six down wins it.',
    tip: 'A giant turns to keep its neck from you, and its head turns faster than its body: come in from behind and above, on a rope, at speed. Caught in a hand? Swing your sword.' },
};

/* The big rooms (the wilds, the deepwood), where a fight laid out over the whole map never happens: it is brought to the players (bigmaps.js, giants.js).
   ring: metres from the hunters' start, least to most, that a hunt's first giants stand at; first: how many of the room's giants stand there; the rest wait out at `from` m and come in waves,
   one every `every` s (least, most), `count` of them a wave (least, most), walking in at `pace` times a hunting walk. quiet: seconds a giant hears nothing before it goes to where the hunters
   were last heard (a loud pilot: giants.js loud). near: metres apart at most that the two sides of a duel or a team fight start; clear: metres round a spot with nothing standing in it, and step: no step of the ground in it higher (m).
   edge: metres off the room's walls inside which a bot's goal never lies */
export const BIG = { maps: ['wilds', 'deepwood'], ring: [150, 300], first: { wilds: 6, deepwood: 8 }, from: [420, 560], every: [60, 90], count: [2, 3], pace: 2, quiet: 20, near: 200, clear: 8, step: 4.5, edge: 80 };

export const battleDef = b => b === 'train' ? TRAINING : b === 'range' ? RANGE : b === 'command' ? COMMAND_RANGE : b === 'versus' ? VERSUS : MODES[b] || (Object.hasOwn(GRAVITY_MODES, b) ? GRAVITY_MODES[b] : null) || BATTLES[b] || BATTLES[0];
// botRespawn (a battle's setting): seconds a frozen bot's suit stays out, floating in the room, before it thaws at its gate. Seconds in [min, max]; anything else is unset (the mode's respawn).
// Only the weightless rooms' fights that respawn (MODES: duel, tdm, ctf) take it (under gravity a body drops to the floor, no shield); a pilot always comes back after the mode's own respawn.
// out: seconds a frozen bot stays out there when the battle does not say: long enough to fly to his body, take hold of it and use it, short enough that a side keeps its fighters
// (at 60, in the Sphere's four a side one side was down to one man or none two thirds of the time; at 20 about a fifth: tools/pace-probe.mjs)
export const BOT_RESPAWN = { min: 1, max: 120, out: 20 };
export const cleanBotRespawn = x => (typeof x === 'number' && Number.isFinite(x) && x >= BOT_RESPAWN.min && x <= BOT_RESPAWN.max ? x : null);
export const isArena = b => !!MODES[b] || Object.hasOwn(GRAVITY_MODES, b) || b === 'range';

// The sphere's star field: octahedra of every size set in rings around the gate-to-gate axis, mirrored through the
// centre, and often in touching clusters. Each entry is [x, y, z, half-diagonal]. Half-diagonals under MINOR_STAR are
// handholds: they collide and can be caught, but no army takes cover on one
export const MINOR_STAR = 3;
export function sphereLayout(kind, seed) {
  const r = mulberry(seed), out = [];
  const add = (x, y, z, s) => out.push([x, y, z, s]);
  const ring = (z, rad, n, s, phase = 0) => { for (let i = 0; i < n; i++) { const a = phase + i / n * Math.PI * 2; add(dcos(a) * rad, dsin(a) * rad, z, s); } };
  const both = (z, rad, n, s, phase = 0) => { ring(z, rad, n, s, phase); ring(-z, rad, n, s, phase + Math.PI / n); };
  // a big star with smaller ones touching its faces, the way the room's clusters sit
  const cluster = (x, y, z, s, n = 2) => { add(x, y, z, s); const d = [[1, 1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, 1]]; for (let i = 0; i < n; i++) { const k = d[(i + Math.floor(r() * 4)) % 4], t = s * 0.5, g = (s + t) / 3; add(x + k[0] * g, y + k[1] * g, z + k[2] * g, t); } };
  // every battle keeps the two big stars and the handholds flanking each gate, which is what the room looks like from its door
  const gates = () => { for (const sg of [1, -1]) { add(-13, 0, sg * 50, 6); add(13, 0, sg * 50, 6); add(0, -12, sg * 54, 2); add(0, 12, sg * 54, 2); add(-9, -9, sg * 50, 1.6); add(9, -9, sg * 50, 1.6); add(-9, 9, sg * 50, 1.6); add(9, 9, sg * 50, 1.6); ring(sg * 44, 28, 10, 1.7, sg > 0 ? 0.2 : 0.5); ring(sg * 36, 42, 12, 2, 0.1); } };
  if (kind === 'hive') {
    add(0, 0, 0, 13); // the fort, always first
    ring(0, 24, 4, 4, Math.PI / 4); both(20, 30, 6, 4.5); both(40, 26, 6, 2.2, 0.4); gates();
  } else if (kind === 'training') {
    gates(); cluster(0, -8, 34, 5, 2); add(14, 8, 18, 4); add(-14, 10, 4, 5); add(0, -6, -14, 6); cluster(18, -14, -32, 4, 1); add(-20, 12, -34, 4); add(6, 16, 26, 1.8); add(-8, -14, 14, 1.8); add(-20, -4, 24, 2);
  } else if (kind === 'duel') {
    gates(); add(-8, 0, 0, 5); add(8, 0, 0, 5); both(24, 26, 4, 4.5, 0.5); both(14, 38, 5, 2.2, 0.2);
  } else if (kind === 'forward') {
    // the middle of the room is theirs: a thick ring of big stars ahead of you, little on your side of it
    gates(); ring(12, 22, 5, 6, 0.3); ring(26, 32, 6, 5, 0.1); ring(-6, 30, 6, 5.5, 0.5); ring(36, 14, 3, 4, 0.2); ring(-30, 24, 5, 4.5, 0); ring(-42, 18, 4, 2.2, 0.6); ring(44, 26, 4, 2.2, 0.3);
  } else if (kind === 'wall') {
    // a disc of stars across the waist of the room, with a gap or two to find
    gates(); ring(-4, 14, 6, 6, 0); ring(-4, 30, 10, 6, 0.3); ring(-4, 46, 12, 5, 0.1); add(0, 0, -4, 6); both(34, 30, 4, 4.5, 0.4); ring(-32, 16, 3, 5, 0.2);
  } else if (kind === 'arena') {
    gates(); add(0, 0, 0, 7); ring(0, 22, 3, 4, 0.5); both(18, 28, 6, 5, 0.2); both(32, 34, 5, 4, 0.7); both(8, 44, 5, 2.4, 0.1); for (let i = 0; i < 4; i++) { const a = r() * 6.28, rad = 20 + r() * 16, z = 10 + r() * 24; cluster(dcos(a) * rad, dsin(a) * rad, z, 3.2, 1); cluster(-dcos(a) * rad, -dsin(a) * rad, -z, 3.2, 1); }
  } else { // balanced
    gates(); add(0, 0, 0, 6); both(14, 22, 6, 5.5, 0.15); both(30, 34, 8, 5, 0.4); both(6, 46, 8, 3.2, 0.2); both(40, 20, 4, 2.2, 0.6);
    for (let i = 0; i < 3; i++) { const a = r() * 6.28, rad = 16 + r() * 18, z = 16 + r() * 20; cluster(dcos(a) * rad, dsin(a) * rad, z, 3.4, 2); cluster(-dcos(a) * rad, -dsin(a) * rad, -z, 3.4, 2); }
  }
  return out;
}

/* The Hull (constants: ROOM_SIZE.hull): the top of a ship in open space, 180 m gate to gate, a crossing of 12 s at a full push against the Sphere's 8.
   The ship lies along the gate-to-gate axis under the middle of the room, its deck at y = -10: boxes, each [x, y, z, size x, size y, size z, part]. Round and over it, octahedra
   as the Sphere's but bigger and in more sizes, each [x, y, z, half-diagonal]. `half` is written once and turned half a turn about the upright axis (x, z to -x, -z) for the other gate,
   so the ship stays under both sides; `mid` is its own other half. `guns` are on the middle, belonging to neither side. `deck` is what an army does not hold: the body, the keel and the side fins. The first star is the biggest (a fort stands on it).
   Every piece standing on the deck touches it, and no two pieces are closer than a body is wide without touching */
export const HULL = {
  mid: { stars: [[0, 38, 0, 16]], pieces: [[0, -16, 0, 30, 12, 124, 'hull'], [0, -25, 0, 14, 6, 80, 'keel'], [0, -1, 0, 10, 18, 12, 'bridge'], [0, 10, 0, 16, 4, 8, 'bridge']] },
  half: {
    stars: [[-40, 8, 22, 14], [0, -52, 26, 13], [36, 30, 46, 12], [24, 14, 14, 9], [-48, -24, 44, 9], [-18, 22, 50, 8], [50, -10, 8, 8], [18, 4, 76, 7], [-18, 4, 76, 7],
      [-30, 44, 20, 6.5], [-20, -44, 56, 6.5], [56, 20, 30, 6.5], [26, 52, 28, 5], [-60, 30, 40, 5], [0, 10, 70, 5], [-22, 6, 36, 4.5], [20, 2, 34, 4.5], [0, 16, 30, 4.5], [34, -36, 30, 4.5], [-56, -4, 56, 4.5],
      [-10, 26, 60, 3.2], [30, -30, 60, 3.2], [-32, -40, 12, 3.2], [44, 4, 58, 3.2], [22, -4, 20, 1.6], [-22, -4, 20, 1.6], [0, -34, 50, 2.2], [0, 24, 12, 1.6], [12, 18, 54, 2.2], [-34, -8, 66, 2.2], [0, -14, 78, 2], [0, 14, 82, 2]],
    rings: [[80, 30, 8, 1.8, 0.2], [66, 46, 10, 2.2, 0.1]],
    pieces: [[10, -8, 24, 8, 4, 20, 'deck'], [-10, -8, 24, 8, 4, 20, 'deck'], [6, -7.5, 44, 5, 5, 5, 'cargo'], [-7, -7, 48, 6, 6, 4, 'cargo'], [11, -8.5, 54, 5, 3, 5, 'turret'], [19, -16, 48, 8, 2, 14, 'fin'], [-19, -16, 48, 8, 2, 14, 'fin'], [0, -4, 58, 2, 12, 8, 'fin']],
  },
  deck: ['hull', 'keel'],
  // the machine guns (constants.MG, mg.js): where each stands and which way is up off its deck. One, on top of the bridge tower's head, at the centre of the room
  guns: [{ pos: [0, 12, 0], up: [0, 1, 0] }],
};
// the hull's layout: { stars, pieces }, the same whatever the battle
export function hullLayout() {
  const { mid, half } = HULL, stars = mid.stars.map(s => s.slice()), pieces = mid.pieces.map(p => p.slice()), turn = e => [-e[0] || 0, e[1], -e[2] || 0, ...e.slice(3)];
  const hs = half.stars.map(s => s.slice()); for (const [z, rad, n, s, ph] of half.rings) for (let i = 0; i < n; i++) { const a = ph + i / n * Math.PI * 2; hs.push([dcos(a) * rad, dsin(a) * rad, z, s]); }
  for (const s of hs) stars.push(s, turn(s)); for (const p of half.pieces) pieces.push(p, turn(p));
  return { stars, pieces };
}

/* The Deep: 220 m gate to gate, and no way to see across it. A thick wall of stars across the waist with three gaps, walled
   lanes either side of the axis, a bastion in front of each gate, and thickets to work through. Point-symmetric, so neither side
   has the better room. The waist decides the battle: whoever holds the gaps sees both ways */
const GAP_ANGLES = [0.6, 2.7, 4.8];
export const WAIST_GAPS = GAP_ANGLES.map(g => [dcos(g) * 58, dsin(g) * 58]); // the middle of each gap, on the wall's plane
export function deepLayout(kind, seed) {
  const r = mulberry(seed), half = [], all = [];
  const add = (x, y, z, s) => half.push([x, y, z, s]);
  const ring = (z, rad, n, s, ph = 0, gap = 0) => { for (let i = 0; i < n; i++) { if (gap && i % gap === 0) continue; const a = ph + i / n * Math.PI * 2; add(dcos(a) * rad, dsin(a) * rad, z, s); } };
  // the bastion: two big stars flanking the door, a screen ahead of them, handholds all round
  add(-20, 0, 94, 9); add(20, 0, 94, 9); add(0, -20, 92, 7); add(0, 20, 92, 7); ring(78, 16, 6, 5, 0.3); ring(96, 34, 10, 2, 0.1);
  // the lanes: a wall of big stars each side, leaving a corridor along the axis and flanks beyond
  for (const z of [62, 46, 30]) for (const sx of [-1, 1]) { add(sx * 18, -10, z, 8); add(sx * 18, 10, z, 8); add(sx * 42, (r() - 0.5) * 30, z + 6, 7); }
  // thickets in the flanks: dense, slow, and hard to see through
  for (let i = 0; i < 26; i++) { const a = r() * 6.283, rad = 50 + r() * 34, z = 14 + r() * 64, s = 2 + r() * 3.5; if (Math.hypot(rad, z) + s < 108) add(dcos(a) * rad, dsin(a) * rad, z, s); }
  // cover in the open centre of each half
  for (let i = 0; i < 8; i++) { const a = r() * 6.283, rad = 6 + r() * 28, z = 12 + r() * 12; add(dcos(a) * rad, dsin(a) * rad, z, 3.5 + r() * 2); }
  for (const [x, y, z, s] of half) { all.push([x, y, z, s]); all.push([-x, -y, -z, s]); }
  // the waist: one wall, three gaps in it, belonging to neither side
  const wall = []; for (const [rad, n, s] of [[0, 1, 8], [18, 8, 7.5], [36, 13, 7.5], [54, 19, 7.5], [72, 24, 7.5], [90, 30, 7]]) for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + rad * 0.01, x = dcos(a) * rad, y = dsin(a) * rad;
    if (GAP_ANGLES.some(g => Math.abs(Math.atan2(dsin(a - g), dcos(a - g))) < 0.3) && rad > 20 && rad < 80) continue;
    wall.push([x, y, 0, s]);
  }
  if (kind === 'hive') return [[0, 0, 0, 16], ...all, ...wall.filter(w => Math.hypot(w[0], w[1]) > 20)]; // Dead Orbit's fort, always first
  return [...all, ...wall];
}

// The dojo: six small box stars, the same from either gate and mirrored through the centre, with the middle of the room and the line between
// the gates left open. One to each side at the waist, and one over and one under each duellist's start (constants.DUEL_START). Each entry is
// [x, y, z, size]; the same field whatever the battle
export const DOJO_STARS = [[9, 0, 0, 3], [-9, 0, 0, 3], [0, 9, 6, 3], [0, -9, 6, 3], [0, 9, -6, 3], [0, -9, -6, 3]];
export const DOJO_BATTLES = ['duel', 'tdm']; // what the dojo holds, and the forest; anything else asked for there is played in the default room
export const dojoLayout = () => DOJO_STARS.map(([x, y, z, s]) => [x, y, z, s, s, s]);
// The cube (the sandbox's room): the Steel Cube's look at 28 m, six small handholds, point symmetric like every room, the line between the gates clear. Each entry is [x, y, z, size]
export const CUBE_STARS = [[8, 6, 6, 2], [-8, -6, -6, 2], [8, -6, -6, 2], [-8, 6, 6, 2], [0, 9, -8, 1.6], [0, -9, 8, 1.6]];
export const cubeLayout = () => CUBE_STARS.map(([x, y, z, s]) => [x, y, z, s, s, s]);

/* The lab (constants: ROOM_SIZE.lab, GROUND_START.lab): a bare white room with gravity, for trying swords. No boxes at all: its floor, walls and ceiling are the room's own, footing and anchors as the forest's are.
   battles: what it holds; anything else asked for there is played in the default room. giant: the one giant [x, z, facing (quarter turns from +x), size], standing on the floor in the middle and looking at side 0's end.
   color: the room's surfaces, for the page to draw (the rules see no colour) */
export const LAB = { battles: ['duel', 'range'], giant: [0, 0, 1, 1], color: 0xf2f2ee };

/* The range: the lab's other battle (asked for anywhere, it is played in the lab), where weapons are tried. No score and no end: it runs until it is left. Any loadout in LOADOUTS, changed while it runs by the command's `arm` (world.js).
   at: z of the pilots' line, standing on the floor and looking down the room toward -z. rows: metres from that line to each row of standing targets; per: targets a row; gap: metres between two of a row, row by row.
   movers: targets on a fixed path across the room (x), back and forth at a steady speed, each [z, height of its feet over the floor (0 walks), half the path's width, m/s, where on the path it starts (0..1)].
   back: seconds after a suit has a part frozen (a target, a mover or a pilot) that it stands again whole where it stood (a mover on its path, a pilot on its start); giantBack: seconds a giant cut down lies before it stands again.
   giant: [x, z, facing (quarter turns from +x), size], standing still at the far end facing the pilots (giants.js still: it senses nothing and does nothing, and can be cut).
   color: the targets' suits, for the page */
export const RANGE = { name: 'The Range', eyebrow: 'Lab · every weapon, targets that stand again', intro: 'Try a weapon', arena: 'range', team: 1, stars: 'arena', seed: 89,
  text: 'A white room full of targets that never fight back. Rows of suits stand at five, ten, twenty and forty metres, four more walk and fly across the room, and a giant waits at the far end. Anything frozen stands again a moment later.',
  tip: 'Pick a weapon from the rack: a sword or a gun.',
  at: 26, rows: [5, 10, 20, 40], per: 4, gap: [2.5, 3, 4, 6], movers: [[12, 0, 22, 3, 0], [2, 0, 24, 4, 0.5], [-6, 4, 20, 5, 0.25], [-11, 9, 26, 6, 0.75]],
  back: 1.5, giantBack: 5, giant: [0, -22, 1, 1], color: 0xa8865a, giants: true };
export const TARGETS_ARMY = { name: 'Targets', short: 'Targets', color: RANGE.color };

/* The Command Range (battle 'command'): the drill's own army, the player and forty under his orders, and no enemy but still target suits to send squads against. No win, no end, no clock.
   targets: how many when the world does not say (createWorld's targets), most: the most it takes. near: metres from our gate a target's star is at least, so none stands among our opening stars.
   back: seconds a target shot Out floats there before it stands again on its star, arms and legs frozen as before (modes.js targetsStep). The targets' legs and arms are frozen from the start and never thaw: they never move or shoot */
export const COMMAND_RANGE = { name: 'The Command Range', eyebrow: 'Practice · your army, targets that never fight', intro: 'Practise your orders', stars: 'balanced', seed: 97, endless: true,
  enemies: [{ name: 'Targets', color: RANGE.color, accuracy: 0, reaction: 9, preset: 'targets', doctrine: 'cover' }],
  text: 'Your army and nobody else. Target suits stand frozen on stars across the room, near and far. Send a squad to one and watch them go.',
  tip: 'Point at a star and give the order: the squad goes there and takes it.',
  targets: 6, most: 20, near: 30, back: 5 };

/* The forest: trunks on a grid with every one moved a little by the seed, the same from either end (mirrored through the room's middle), and a few boughs.
   n: trunks a row, and rows. pitch: metres between grid points. jitter: the most a trunk is moved, each way. thick, tall: a trunk's side and its height, least to most.
   boughs: how many on each half. bough: [length out from its trunk's middle, thickness]. boughAt: its height over the ground, least to most (under the shortest trunk's top). floor: the ground's y.
   With 21 m and 3 m the trunks of a row stand 15 to 27 m apart, 12 to 24 m of air between them, and the lines x = 0 and z = 0 have at least 6 m clear each side. Boughs run along z, so x = 0 is open to the sky */
export const FOREST = { n: 6, pitch: 21, jitter: 3, thick: 3, tall: [50, 80], boughs: 3, bough: [10, 2], boughAt: [35, 45], floor: -45, giants: 5 };
// each entry is [x, y, z, size x, size y, size z, 'trunk' | 'bough']
export function forestLayout(seed) {
  const F = FOREST, r = mulberry(seed), half = [], out = [], at = i => (i - (F.n - 1) / 2) * F.pitch, jit = () => (r() * 2 - 1) * F.jitter;
  for (let j = 0; j < F.n / 2; j++) for (let i = 0; i < F.n; i++) half.push([at(i) + jit(), at(j) + jit(), F.tall[0] + r() * (F.tall[1] - F.tall[0])]);
  const trunk = (x, z, t) => out.push([x, F.floor + t / 2, z, F.thick, t, F.thick, 'trunk']);
  for (const [x, z, t] of half) { trunk(x, z, t); trunk(-x, -z, t); }
  for (let k = 0; k < F.boughs; k++) {
    const [x, z] = half[Math.floor(r() * half.length)], sg = r() < 0.5 ? -1 : 1, y = F.floor + F.boughAt[0] + r() * (F.boughAt[1] - F.boughAt[0]), [len, th] = F.bough;
    out.push([x, y, z + sg * len / 2, th, th, len, 'bough']); out.push([-x, y, -z - sg * len / 2, th, th, len, 'bough']);
  }
  return out;
}

/* The hunt's forest (the forest's `hunt` battle only; the duel and the team fight keep forestLayout): open meadows the giants cross in plain sight, with cover round them to strike from.
   The room is the forest's (160 m square), the hunters start in its clear strip at z = +GROUND_START, and the giants keep to the middle (giants.js free). Every place is a spot moved up to `jitter` m by the seed.
   groves: tight rings of `grove[0]` trunks `grove[1]` m round a hollow middle (gaps a pilot slips through and a giant does not), each trunk moved `grove[2]` m, `tall` m high: to hide in and perch on, over a giant's reach.
   lone: big trees standing alone in the meadows, `lone[0]` thick and `lone[1]` tall, each with `lone[2]` boughs (0 to 2) `bough` [long, thick] at `boughAt` m over the ground (least, most), the first along z and the second along x: perches over the giants' paths, over a giant's reach (giants.js giantTop).
   logs: deadfall lying on the ground, each two logs in an L [long along x, long along z], `logTh` m thick, low enough for a giant to step over (under a quarter of its height) and high enough to hide a pilot on the ground.
   meadows: where the giants first stand, in pairs through the room's middle as the forest's do (giants.js makeGiants), moved up to `jitter` m; middle: where the odd one stands.
   Spots are half the room: each is used as given and turned through the middle, so neither end has more.
   The anchors are kept in a rope's reach (they were laid out for 45 m, LINE.range; GRAV.rope is 60 m now): nearly every point of the giants' ground is under 30 m from a trunk or bough 6 m over it (the far corners of the hunters' strip are the most, about 45).
   The same number of boxes as the forest's 36 trunks and 6 boughs: 34 trunks (30 in groves, 4 alone), 4 boughs, 4 logs */
export const HUNT_WOOD = { jitter: 3, grove: [5, 6.5, 1], tall: [64, 80], groves: [[-46, 26], [46, 30], [0, 36]], lone: [5, 80, 1], lones: [[-20, 4], [-60, -12]], bough: [10, 2], boughAt: [30, 36],
  logTh: 3, logs: [[-34, -6, 14, 9]], meadows: [[-26, 18], [-64, 4], [28, -40]], middle: [0, 0] };
export function huntWoodLayout(seed) {
  const T = HUNT_WOOD, r = mulberry(Math.imul((seed >>> 0) ^ 0x4a7e5, 0x9E3779B1)), out = [], jit = (k = T.jitter) => (r() * 2 - 1) * k, both = b => { out.push(b); out.push([-b[0], b[1], -b[2], b[3], b[4], b[5], b[6]]); }, F = FOREST;
  const mirror = list => list.map(([x, z]) => [x + jit(), z + jit()]);
  for (const [cx, cz] of mirror(T.groves)) { const [n, rad, j] = T.grove, a0 = r() * 2 * Math.PI;
    for (let i = 0; i < n; i++) { const a = a0 + i / n * 2 * Math.PI, t = T.tall[0] + r() * (T.tall[1] - T.tall[0]); both([cx + dcos(a) * rad + jit(j), F.floor + t / 2, cz + dsin(a) * rad + jit(j), F.thick, t, F.thick, 'trunk']); } }
  for (const [x, z] of mirror(T.lones)) { const [th, t] = T.lone, [len, bt] = T.bough, sg = r() < 0.5 ? -1 : 1, ys = [0, 1].map(() => F.floor + T.boughAt[0] + r() * (T.boughAt[1] - T.boughAt[0]));
    both([x, F.floor + t / 2, z, th, t, th, 'trunk']); if (T.lone[2] > 0) both([x, ys[0], z + sg * (th + len) / 2, bt, bt, len, 'bough']); if (T.lone[2] > 1) both([x - sg * (th + len) / 2, ys[1], z, len, bt, bt, 'bough']); }
  for (const [x0, z0, lx, lz] of T.logs) { const x = x0 + jit(), z = z0 + jit(), y = F.floor + T.logTh / 2, sx = r() < 0.5 ? -1 : 1, sz = r() < 0.5 ? -1 : 1;
    both([x + sx * lx / 2, y, z, lx, T.logTh, T.logTh, 'log']); both([x, y, z + sz * (lz / 2 + T.logTh / 2), T.logTh, T.logTh, lz, 'log']); }
  return out;
}

export function starLayout(kind, seed) {
  const r = mulberry(seed); const out = []; const add = (x, y, z, s, sy, sz) => out.push([x, y, z, s, sy || s, sz || s]);
  if (kind === 'balanced') {
    for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * 70, y = (r() - 0.5) * 70, z = -18 + (r() - 0.5) * 40, s = 5 + r() * 6; add(x, y, z, s, s * (0.7 + r() * 0.6), s); add(-x, -y, -z, s, s * (0.7 + r() * 0.6), s); }
    add(0, 0, 0, 10, 10, 8);
  } else if (kind === 'forward') {
    for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * 72, y = (r() - 0.5) * 72, z = 10 + r() * 28, s = 5 + r() * 6; add(x, y, z, s, s * (0.8 + r() * 0.5), s); }
    for (let i = 0; i < 4; i++) { const x = (r() - 0.5) * 70, y = (r() - 0.5) * 70, z = -12 + r() * 24, s = 6 + r() * 6; add(x, y, z, s, s, s); }
    add(0, -14, 24, 9, 7, 9); add(0, 16, -34, 8, 8, 8); add(-26, 0, -42, 7, 10, 7); add(26, 4, -40, 7, 9, 7);
  } else if (kind === 'duel') {
    // a small mirrored field: cover near each gate and a contested pair in the middle
    for (let i = 0; i < 4; i++) { const x = (r() - 0.5) * 60, y = (r() - 0.5) * 60, z = 8 + r() * 30, s = 5 + r() * 4; add(x, y, z, s, s * (0.7 + r() * 0.6), s); add(-x, -y, -z, s, s * (0.7 + r() * 0.6), s); }
    add(-7, 0, 0, 6, 9, 6); add(7, 0, 0, 6, 9, 6);
  } else if (kind === 'arena') {
    for (let i = 0; i < 7; i++) { const x = (r() - 0.5) * 80, y = (r() - 0.5) * 80, z = 6 + r() * 34, s = 5 + r() * 5; add(x, y, z, s, s * (0.7 + r() * 0.6), s); add(-x, -y, -z, s, s * (0.7 + r() * 0.6), s); }
    add(0, 0, 0, 8, 14, 5); add(0, 18, 0, 5, 5, 5); add(0, -18, 0, 5, 5, 5);
  } else if (kind === 'hive') {
    // a fort in the middle the survivors can hold, and scattered rocks the Drift hops between
    add(0, 0, 0, 12, 12, 12); add(0, 0, 13, 8, 4, 6); add(0, 0, -13, 8, 4, 6); add(13, 0, 0, 6, 4, 8); add(-13, 0, 0, 6, 4, 8);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + r() * 0.4, rr = 30 + r() * 14, s = 4 + r() * 4; add(dcos(a) * rr, (r() - 0.5) * 70, dsin(a) * rr, s, s, s); }
  } else if (kind === 'training') {
    add(0, -8, 40, 8, 6, 8); add(14, 6, 26, 7, 7, 7); add(-12, 10, 8, 8, 8, 8); add(0, -4, -20, 10, 8, 8); add(18, -16, -40, 7, 7, 7); add(-20, 14, -44, 7, 7, 7);
  } else {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { if ((i + j) % 3 === 1) continue; add(-33 + i * 22 + (r() - 0.5) * 6, -22 + j * 22 + (r() - 0.5) * 6, -6 + (r() - 0.5) * 10, 7 + r() * 4, 7 + r() * 4, 6 + r() * 3); }
    add(0, 0, -34, 12, 8, 6); add(-28, 24, -38, 7, 7, 7); add(30, -26, -36, 7, 7, 7); add(-24, -30, 26, 8, 8, 8); add(26, 30, 24, 8, 8, 8); add(0, 34, 12, 6, 6, 6);
  }
  return out;
}
