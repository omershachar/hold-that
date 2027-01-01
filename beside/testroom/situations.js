// The sandbox's situations: staged moments of play, one definition each, the source of the scenes (src/sim/scenes.js) and of the advert:
// tools/advert/film.cjs films the ones that carry `advert`, in the real game.
// A situation is { id, title, watch, mode, map, tick, seconds, fp, init, frame, tell } (map: a development room to hold it in; the game's chosen room when it is not given):
//   init(b, H) runs once after the battle has been stepped to world.tick === tick; frame(b, H, i, t) runs before each
//   thirtieth of a second (two ticks) and sets the camera and any staged commands; tell(b, H) says in plain words what
//   the world holds right now, and ok: whether the thing the situation is about has happened.
//   play: true is a situation you play yourself: init sets the scene, then the game runs on its own clock with the
//   normal controls and no frame() is called; tell() is still read, every frame.
// init, frame and tell may only use b (window.__holdthat of the game) and H (the helper below): film.cjs sends
// their source text into another page, so nothing from this file's scope comes along.

import { SCENES, SCENE } from '../../src/sim/index.js';

// The helper that places and commands bots. Self-contained for the same reason: only b comes in.
export function makeHelper(b) {
  const V = b.THREE.Vector3;
  const H = { V, v: (x, y, z) => new V(x, y, z), S: id => b.world.soldiers[id], st: {},
    // where a soldier will be when the frame is drawn (the sim moves two ticks between setting the camera and drawing)
    at: s => s.pos.clone().addScaledVector(s.vel, 1 / 30),
    cam(p, look) { b.freecam(p.toArray(), look.toArray()); },
    // a camera that eases toward where it is asked to be
    ease(p, look, k = 0.2) { const st = H.st; st.p = st.p ? st.p.lerp(p, k) : p.clone(); st.l = st.l ? st.l.lerp(look, Math.min(1, k * 2)) : look.clone(); H.cam(st.p, st.l); },
    // park everyone but these ids far away, still and out of the fight
    park(keep) { let n = 0; for (const m of b.world.soldiers) if (!keep.includes(m.id)) { m.pos.set(300 + 6 * n++, 300, 300); m.vel.set(0, 0, 0); m.dormant = true; if (m.ai) { m.ai.think = 1e9; m.ai.cmd.fire = false; m.ai.cmd.push = null; m.ai.cmd.move = [0, 0]; } } },
    // a bot put somewhere, facing a direction, holding still, doing only what the scene tells it
    place(id, pos, face, hand) { const m = b.world.soldiers[id], c = m.ai.cmd, d = new V(...face).normalize(); m.pos.set(...pos); m.vel.set(0, 0, 0); m.spin.set(0, 0, 0); m.grab = false; m.contact = null; m.crawl = null; m.swing = null; m.shieldT = -99; m.ai.think = 1e9;
      // the command's q is a camera's, looking along -Z: the body faces where it looks
      const q = new b.THREE.Quaternion().setFromUnitVectors(new V(0, 0, -1), d); if (d.z > 0.9999) q.set(0, 1, 0, 0);
      c.q = q.toArray(); c.aim = d.toArray(); c.move = [0, 0]; c.push = null; c.fire = false; c.guard = false; c.slash = false; c.throw = false; c.line = 0; c.grab = false; c.autoCatch = false; c.tuck = false; if (hand) m.hand = hand; return m; },
    aim(id, toward) { const m = b.world.soldiers[id]; m.ai.cmd.aim = toward.clone().sub(m.pos).normalize().toArray(); },
    // which parts of a suit are frozen, in words; in a room with gravity (the City) a hit hurts and a whole suit is down, as the game says there
    ice: s => { const parts = Object.keys(s.fr).filter(k => s.fr[k]).join(' and '), g = b.world.gravity > 0; return s.full ? (g ? 'down' : 'frozen whole') : parts ? (g ? 'hurt in the ' : 'frozen in the ') + parts : g ? 'unhurt' : 'not frozen'; },
  };
  return H;
}

// Two blades meeting. late: how many thirtieths of a second the second cut comes after the first
const clashInit = (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 2.0, o.y, o.z], [1, 0, 0], 'blade').vel.set(0.8, 0, 0); H.place(6, [o.x + 2.0, o.y, o.z], [-1, 0, 0], 'blade').vel.set(-0.8, 0, 0); H.done = -1; H.seen = false; };
const clashTell = (b, H) => { const A = H.S(6), B = H.S(1); if (A.clashT >= 0 || B.clashT >= 0) H.seen = true; if (!H.hurt && (A.full || B.full || Object.values(A.fr).some(Boolean) || Object.values(B.fr).some(Boolean))) H.hurt = `left suit ${H.ice(B)}, right suit ${H.ice(A)}`; const hurt = !!H.hurt; // kept: a frozen suit is thawed and sent back in after a few seconds
  return { ok: H.done >= 0, clashed: H.seen, hurt, text: H.done < 0 ? 'The two are closing, swords out.' : H.seen ? `The swords met: both were shoved apart${hurt ? `, but one cut had already landed (${H.hurt}).` : ' and nobody froze.'}` : hurt ? `No clash: a cut landed (${H.hurt}).` : 'Both have cut; nothing has landed yet.' }; };

// The duel you play yourself, with blades only and no score or clock to end it. In the dojo the two start where its rules put a duel,
// 12 m apart across the middle; in a big room, 6 m apart at the clearest spot near the middle that still has a star within a rope's reach
const duelInit = (b, H) => { const w = b.world, s = b.player, e = w.soldiers.find(m => m.army.side !== s.army.side), dojo = w.map === 'dojo'; H.bot = e.id;
  w.arms = 'blades'; w.def = { ...w.def, scoreTo: Infinity, timeLimit: Infinity }; w.timeLimit = Infinity;
  const rad = st => st.s || (st.h ? Math.max(st.h.x, st.h.y, st.h.z) : 6), gap = p => Math.min(...w.stars.map(st => st.c.distanceTo(p) - rad(st)));
  let o = H.v(0, 0, 0), best = Infinity; if (!dojo) for (let x = -24; x <= 24; x += 4) for (let y = -24; y <= 24; y += 4) for (let z = -24; z <= 24; z += 4) { const p = H.v(x, y, z), g = gap(p), score = g + p.length() * 0.05; if (g >= 6 && score < best) { best = score; o = p; } }
  H.o = o; H.near = +gap(o).toFixed(1);
  for (const m of [s, e]) { m.pos.copy(o); m.vel.set(0, 0, 0); m.spin.set(0, 0, 0); m.grab = false; m.contact = null; m.crawl = null; m.swing = null; m.shieldT = -99; m.blade = true; m.stowed = false; m.hand = 'blade'; }
  const half = dojo ? 6 : 3; s.pos.z += half; e.pos.z -= half; b.P.bodyQ.identity(); b.P.pitch = 0; b.freecam(null);
  e.q.set(0, 1, 0, 0); e.ai.cmd.q = [0, 1, 0, 0]; e.ai.cmd.aim = [0, 0, 1];
  // where the game's own count of your swings stood as the duel opened (one sword, one swing: no style to pick)
  H.cuts0 = b.pilot.stats.cuts; H.n0 = { ...b.swings }; };
// what the duel says while it runs: where the two of you are, and the game's own count of your swings since it opened
const duelTell = (b, H) => { const s = b.player, e = H.S(H.bot), n = b.swings, n0 = H.n0, d = k => n[k] - n0[k], base = `You are ${s ? H.ice(s) : 'out'}; the bot is ${H.ice(e)}, ${s ? s.pos.distanceTo(e.pos).toFixed(0) : '?'} m away. Your cuts that bit: ${b.pilot.stats.cuts - H.cuts0}`;
  return { ok: b.state.mode === 'play' && !!s && !!e, level: e.ai ? e.ai.level : null, counts: { swings: d('swings'), chains: d('chains'), bites: d('bites'), strong: d('strong'), glances: d('glances'), clashes: d('clashes'), won: d('won') },
    text: `${base}${d('strong') ? ` (${d('strong')} of them as hard as a whip)` : ''}. Swings: ${d('swings')}, ${d('chains')} of them chained. Glanced off: ${d('glances')}. Clashes: ${d('clashes')}${d('clashes') ? `, ${d('won')} won` : ''}.` }; };

const HOW_PANEL = 'The panel on the right edge is yours alone: speed (it turns yellow, orange and red at the three impact speeds; the blue mark on its bar is the top speed a pull gives), height, gas, each hand’s rope, your last hit and your records. '
  + 'The Tuning box in this drawer changes every one of these numbers while you fly.';

// The situations as the page runs them; each is a scene of the rules' (src/sim/scenes.js), whose title and group it takes, and carries it as `scene`:
// step 3 of the sandbox moves the page onto the scenes, and init then sends the scene's ops instead of writing the world
const STAGED = [
  // --- played by you: the real swing, an experiment ---
  { id: 'duel-swing', group: 'dojo', rank: 1, play: true, fp: true, map: 'dojo', title: 'You against one bot, with swords, in the dojo',
    watch: 'You play this one: click the room and fight. The room is the dojo, made for trying a fight: white, 28 m wall to wall, a grey line every 2 m, six grey blocks to rope to. You start 12 m apart. Both of you hold a sword and nothing else, and the bot fights as it does in any duel. Try: a cut while standing still; a cut with a movement key held, which picks the way the sword sweeps; a cut at the end of a rope swing; a rope fired into the bot and a cut as it pulls you together; a cut at the same moment as the bot. Press again late in a swing and the next follows it at once, back the other way. A frozen suit thaws back at its own end; Restart puts you face to face again.',
    mode: 'duel', tick: 60, seconds: 3, init: duelInit, tell: duelTell },
  { id: 'duel-swing-big', group: 'dojo', rank: 2, play: true, fp: true, title: 'The same duel in the big room',
    watch: 'The same fight in the room the game is played in, to compare: you start 6 m apart near the middle, with a star within a rope\u2019s reach. A frozen suit thaws back at its own gate, a long way off; Restart puts you face to face again.',
    mode: 'duel', tick: 60, seconds: 3, init: duelInit, tell: duelTell },
  { id: 'sandbox', group: 'sandbox', rank: 1, play: true, fp: true, map: 'cube', title: 'The sandbox: you alone in the cube with every weapon and two dummies',
    watch: 'You play this one: the Steel Cube made 28 m wall to wall, with six handholds. Every weapon is in your bag and none runs out; two dummies stand where they were put and stand again after a hit. No bots, no score, no clock.',
    mode: 'duel', tick: 60, seconds: 3, init: (b, H) => { const w = b.world; w.def = { ...w.def, scoreTo: Infinity, timeLimit: Infinity }; w.timeLimit = Infinity; } },
  { id: 'city', group: 'city', rank: 1, play: true, fp: true, map: 'city', fly: true, knobs: true, title: 'The city: just swing',
    watch: 'You play this one, alone: click the room and swing. The city is 320 m by 320 m, towers up to 120 m, streets between them, ledges and roofs. Hold Grab on a wall and climb: the wall is your floor. Tuck twice, quickly, and your view is level again. ' + HOW_PANEL,
    mode: 'duel', tick: 60, seconds: 3, init: (b, H) => { const w = b.world; w.def = { ...w.def, scoreTo: Infinity, timeLimit: Infinity }; w.timeLimit = Infinity; H.y0 = -78.93; }, tell: (b, H) => { const w = b.world, s = b.player; return { ok: b.state.mode === 'play' && !!s && w.map === 'city' && w.gravity > 0, gravity: w.gravity, text: !s ? 'You are out.' : `${(s.pos.y - H.y0).toFixed(0)} m up, ${s.vel.length().toFixed(1)} m/s.` }; } },
  // (the city as it is played now, scene 'city2': its rope reels and a wall can be kicked off, createWorld's reelRope and wallMoves)
  { id: 'city2', group: 'city', rank: 1, play: true, fp: true, map: 'city', fly: true, knobs: true, title: 'The city: just swing',
    watch: 'You play this one, alone: click the room and swing. The city is 320 m by 320 m, towers up to 120 m, streets between them, ledges and roofs. Hold Grab on a wall and climb: the wall is your floor. Tuck twice, quickly, and your view is level again. Jump at a wall and push again as you meet it: a wall kick. ' + HOW_PANEL,
    mode: 'duel', tick: 60, seconds: 3, init: (b, H) => { const w = b.world; w.def = { ...w.def, scoreTo: Infinity, timeLimit: Infinity }; w.timeLimit = Infinity; H.y0 = -78.93; }, tell: (b, H) => { const w = b.world, s = b.player; return { ok: b.state.mode === 'play' && !!s && w.map === 'city' && w.gravity > 0, gravity: w.gravity, text: !s ? 'You are out.' : `${(s.pos.y - H.y0).toFixed(0)} m up, ${s.vel.length().toFixed(1)} m/s.` }; } },
  // (the city in the body with weight, scene 'city3': the one the menu opens)
  { id: 'city3', group: 'city', rank: 1, play: true, fp: true, map: 'city', fly: true, knobs: true, title: 'The city: just swing',
    watch: 'You play this one, alone: click the room and swing. The city is 320 m by 320 m, towers up to 120 m, streets between them, ledges and roofs. Shift sprints, Q and E are the ropes, W winds one in. Run at a wall and you run along it; a rope up a wall and you run up it. ' + HOW_PANEL,
    mode: 'duel', tick: 60, seconds: 3, init: (b, H) => { const w = b.world; w.def = { ...w.def, scoreTo: Infinity, timeLimit: Infinity }; w.timeLimit = Infinity; H.y0 = -78.93; }, tell: (b, H) => { const w = b.world, s = b.player; return { ok: b.state.mode === 'play' && !!s && w.map === 'city' && w.gravity > 0, gravity: w.gravity, text: !s ? 'You are out.' : `${(s.pos.y - H.y0).toFixed(0)} m up, ${s.vel.length().toFixed(1)} m/s.` }; } },
  { id: 'chase', group: 'city', rank: 1, play: true, fp: true, map: 'playground', title: 'Run from the police',
    watch: 'You play this one: the police come for you in the Playground. A rod knocks your sword away, three seconds in their hands and their car takes you to the cell. Stay out of their sight long enough and you are free. ' + HOW_PANEL,
    mode: 'duel', tick: 60, seconds: 3, tell: b => { const w = b.world, C = w.chase; return { ok: b.state.mode === 'play' && !!C, phase: C && C.phase, text: C ? `${C.cops.length} after you, ${C.phase}.` : 'No chase.' }; } },
  { id: 'pair', group: 'city', rank: 2, play: false, fp: true, map: 'playground', title: 'Two players run from the police',
    watch: 'Two on one machine: from the title, Two players, one screen. Here the second one stands where he starts.',
    mode: 'duel', tick: 60, seconds: 3, tell: b => { const w = b.world, C = w.chase; return { ok: b.state.mode === 'play' && !!C && !!C.men, phase: C && C.phase, text: C ? `${C.cops.length} after them, ${C.phase}.` : 'No chase.' }; } },
  { id: 'pairfree', group: 'city', rank: 2, play: false, fp: true, map: 'playground', title: 'Two players in the Playground, nobody after them',
    watch: 'Two on one machine: from the title, Two players, Playground. Here the second one stands where he starts.',
    mode: 'duel', tick: 60, seconds: 3, tell: b => ({ ok: b.state.mode === 'play' && !b.world.chase && b.world.pilots.length === 2, text: `${b.world.pilots.length} players, nobody after them.` }) },
  { id: 'pairroofs', group: 'city', rank: 2, play: false, fp: true, map: 'rooftops', title: 'Two players on the Rooftops',
    watch: 'Two on one machine: from the title, Two players, The Rooftops. Here the second one stands where he starts.',
    mode: 'duel', tick: 60, seconds: 3, tell: b => ({ ok: b.state.mode === 'play' && !b.world.chase && b.world.pilots.length === 2, text: `${b.world.pilots.length} players, nobody after them.` }) },
  { id: 'paircity', group: 'city', rank: 2, play: false, fp: true, map: 'opencity', title: 'Two players in the Open City',
    watch: 'Two on one machine: from the title, Two players, The Open City. Here the second one stands where he starts.',
    mode: 'duel', tick: 60, seconds: 3, tell: b => ({ ok: b.state.mode === 'play' && b.world.chase.phase === 'free' && b.world.pilots.length === 2, text: `${b.world.pilots.length} players, nobody after them.` }) },
  { id: 'sharedcity', group: 'city', rank: 2, play: false, fp: true, map: 'opencity', title: 'Three in the Open City',
    watch: 'Two on one machine: from the title, Two players, The Open City. Here the second one stands where he starts.',
    mode: 'duel', tick: 60, seconds: 3, tell: b => ({ ok: b.state.mode === 'play' && b.world.chase.phase === 'free' && b.world.pilots.length === 2, text: `${b.world.pilots.length} players, nobody after them.` }) },
  { id: 'playground', group: 'city', rank: 1, play: true, fp: true, map: 'playground', fly: true, knobs: true, title: 'The Playground: a place for every move',
    watch: 'You play this one, alone: a street, a long wall, an alley, ledges and a roof, in a loop. Shift sprints, Q and E are the ropes, W winds one in. Run at a wall and you run along it; a rope up a wall and you run up it. ' + HOW_PANEL,
    mode: 'duel', tick: 60, seconds: 3, init: (b, H) => { const w = b.world; w.def = { ...w.def, scoreTo: Infinity, timeLimit: Infinity }; w.timeLimit = Infinity; H.y0 = b.player.pos.y; }, tell: (b, H) => { const w = b.world, s = b.player; return { ok: b.state.mode === 'play' && !!s && w.map === 'playground' && w.gravity > 0, gravity: w.gravity, text: !s ? 'You are out.' : `${(s.pos.y - H.y0).toFixed(0)} m up, ${s.vel.length().toFixed(1)} m/s.` }; } },
  { id: 'ride', group: 'city', rank: 1, play: true, fp: true, map: 'opencity', title: 'Two in the police car',
    watch: 'You play this one: the car stands before you. One drives, the other sits beside or hangs on top. Two of you: duo.html?ride. ' + HOW_PANEL,
    mode: 'duel', tick: 60, seconds: 3, tell: b => { const w = b.world, s = w.pilots[0].soldier; return { ok: b.state.mode === 'play' && !!w.car && w.car.top !== undefined, text: s.drives ? 'In the car.' : 'On foot.' }; } },
  { id: 'opencity', group: 'city', rank: 1, play: true, fp: true, map: 'opencity', title: 'The Open City',
    watch: 'You play this one: the old town is over the river, the towers with the games are to your left, the street with the police station is behind you, and the wood is up the river. Run, climb, swing, swim, or take the car that stands beside you. ' + HOW_PANEL,
    mode: 'duel', tick: 60, seconds: 3, tell: b => { const w = b.world, s = w.pilots[0].soldier; return { ok: b.state.mode === 'play' && w.stars.length > 1000, text: s.swim ? 'Swimming.' : 'On land.' }; } },
  ...[['open-duel', 'A duel in the open city', 'a man waits on the roof before you. Step into the ring.'], ['open-team', 'Team Deathmatch in the open city', 'step into the ring. Your side is one short.'], ['open-flag', 'Capture the Flag in the open city', 'your flag is before you, theirs is on the far tower.'], ['open-sphere', 'The Sphere, inside the city', 'walk in at the gate of the great building: no weight inside. Fly out of a gate and you are back in the street.'], ['open-steel', 'The Steel Cube, inside the city', 'walk in at the gate of the great building with the square light: no weight inside. Fly out of a gate and you are back in the city.'], ['open-hull', 'The Hull, inside the city', 'walk in at the gate of the low, broad building by the river: a ship in open space is inside. Fly out of a gate and you are back in the city.'], ['open-deep', 'The Deep, inside the city', 'walk in at the gate of the tall building in the north wood: the biggest room of all is inside. Fly out of a gate and you are back in the city.'], ['open-ride', 'Ride the police car', 'he drives. Use gets you in, or hold on to its roof.']].map(([id, title, watch]) => ({ id, group: 'city', rank: 1, play: true, fp: true, map: 'opencity', title, watch: `You play this one: ${watch} ` + HOW_PANEL,
    mode: 'duel', tick: 60, seconds: 3, tell: b => { const w = b.world; return { ok: b.state.mode === 'play' && w.map === 'opencity' && !!(w.games || w.car), text: w.games ? w.games.phase : 'The car.' }; } })),
  { id: 'penthouse', group: 'city', rank: 1, play: true, fp: true, map: 'penthouse', title: 'The Penthouse: a home high over a city',
    watch: 'You play this one: one big room, and nobody else in it. Walk about, look out of the windows, and sit down on the couch with Use. ' + HOW_PANEL,
    mode: 'duel', tick: 60, seconds: 3, tell: b => { const s = b.world.pilots[0].soldier; return { ok: b.state.mode === 'play' && !s.hand && !b.world.result, text: s.sits == null ? 'He stands.' : 'He sits.' }; } },
  { id: 'rooftops', group: 'city', rank: 1, play: true, fp: true, map: 'rooftops', title: 'The Rooftops: a duel on a roof',
    watch: 'You play this one: a man waits on the roof across the street. Run and jump over, step into his ring, and it is first to three. On the next roof two teams wait the same way, and on the far tower to your left your side stands by its flag. ' + HOW_PANEL,
    mode: 'duel', tick: 60, seconds: 3, tell: b => { const w = b.world, G = w.games; return { ok: b.state.mode === 'play' && !!G, phase: G && G.phase, text: G ? `${G.phase}, ${w.score.join(' to ')}.` : 'No game.' }; } },
  // --- staged between two bots: A (6, the other army) and B (1) ---
  { id: 'guard-shot', group: 'guards', rank: 1, advert: 'ret', title: 'A guard against a shot', watch: 'The left suit raises its sword just as the shot arrives, and the shot goes back and freezes the shooter. The second time the guard goes up early, so it only blocks.',
    mode: 'tdm', tick: 60, seconds: 4.7,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 3, o.y, o.z], [1, 0, 0], 'blade'); H.place(6, [o.x + 3, o.y, o.z], [-1, 0, 0]); },
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o;
      if (i === 12) cb.guard = true; ca.fire = i === 36 || i === 68; if (i === 38) cb.guard = false; if (i === 66) cb.guard = true; if (i === 105) cb.guard = false;
      H.cam(H.v(o.x - 1.0 + t * 0.25, o.y + 0.5, o.z + 5.5 - t * 0.1), H.v(o.x, o.y - 0.1, o.z));
      if ([37, 70, 139].includes(i)) return { i, A: Object.keys(A.fr).filter(k => A.fr[k]).join() + (A.full ? ' FULL' : ''), Bg: B.guard }; },
    tell: (b, H) => { const A = H.S(6), B = H.S(1), hit = A.full || Object.values(A.fr).some(Boolean); return { ok: hit && H.ice(B) === 'not frozen', text: `Guard is ${B.guard ? 'up' : 'down'}. The shooter is ${H.ice(A)}; the guarding suit is ${H.ice(B)}.` }; } },
  { id: 'guard-shot-eyes', group: 'guards', rank: 2, advert: 'fp', title: 'The same guard, through your own eyes', watch: 'You are the one guarding, with the battle screen on. The sword comes out, goes up as the shot comes, and the shot is sent back.',
    mode: 'tdm', tick: 60, seconds: 4.2, fp: true,
    init: (b, H) => { H.park([0, 6]); const o = H.o = H.v(0, 14, 0), s = b.player; s.pos.copy(o); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = false; s.contact = null; s.crawl = null; s.shieldT = -99; b.P.bodyQ.identity(); b.P.pitch = 0; b.freecam(null);
      H.place(6, [o.x + 0.6, o.y + 0.1, o.z - 7], [0, 0, 1]); },
    frame: (b, H, i, t) => { const A = H.S(6), s = b.player; s.vel.set(0, 0, 0); H.aim(6, s.pos.clone().addScaledVector(s.up, 0.3));
      if (i === 14) b.swapWeapon(); if (i === 52) { b.P.bladeHold = 1; b.P.pendingGuard = true; } A.ai.cmd.fire = i === 54; if (i === 100) b.P.bladeHold = null;
      if ([13, 30, 53, 56, 60, 110].includes(i)) return { i, hand: s.hand, guard: s.guard, A: Object.keys(A.fr).filter(k => A.fr[k]).join() + (A.full ? ' FULL' : ''), label: (document.getElementById('hitLabel') || {}).textContent }; },
    tell: (b, H) => { const A = H.S(6), s = b.player, hit = A.full || Object.values(A.fr).some(Boolean); return { ok: hit && H.ice(s) === 'not frozen', text: `You hold the ${s.hand || 'nothing'}; guard is ${s.guard ? 'up' : 'down'}. The shooter is ${H.ice(A)}; you are ${H.ice(s)}.` }; } },
  { id: 'parry', group: 'guards', rank: 3, advert: 'parry', title: 'A guard against a cut, then a thrown sword', watch: 'The right suit cuts. The left one raises its guard in time, the cut is turned and the cutter is left off balance; then the left one throws its sword.',
    mode: 'tdm', tick: 60, seconds: 3.9,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 1.1, o.y, o.z], [1, 0, 0], 'blade'); H.place(6, [o.x + 1.1, o.y, o.z], [-1, 0, 0], 'blade'); },
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o, d = A.pos.distanceTo(B.pos), mid = A.pos.clone().add(B.pos).multiplyScalar(0.5);
      if (i === 24) cb.guard = true; ca.slash = i === 26; if (i === 36) cb.guard = false; if (i > 28) H.aim(1, H.at(A)); cb.throw = i === 46;
      H.ease(H.v(mid.x + 0.6, o.y + 0.6, o.z + 3.5 + d * 0.38), mid, 0.2);
      if ([27, 54, 116].includes(i)) return { i, A: Object.keys(A.fr).filter(k => A.fr[k]).join() + (A.full ? ' FULL' : ''), Bg: B.guard, Bblade: B.blade, d: +d.toFixed(2) }; },
    tell: (b, H) => { const A = H.S(6), B = H.S(1); return { ok: !B.blade && H.ice(B) === 'not frozen', text: `The guarding suit is ${H.ice(B)} and ${B.blade ? 'still holds its blade' : 'has thrown its blade'}. The cutter is ${H.ice(A)}.` }; } },
  { id: 'clash', group: 'clashes', rank: 1, advert: 'clash', title: 'Two swords clashing', watch: 'Both suits cut at the very same instant. The swords meet, both are shoved apart and nobody freezes. This is the only way a clash happens today.',
    mode: 'tdm', tick: 60, seconds: 3.7, init: clashInit,
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o, d = A.pos.distanceTo(B.pos);
      const go = H.done < 0 && d <= 2.3 && i > 10; if (go) H.done = i; ca.slash = cb.slash = go;
      H.cam(H.v(o.x + 0.4, o.y + 0.5, o.z + 3.9 + t * 0.4), H.v(o.x, o.y + 0.1, o.z));
      if (go || i === 110) return { i, d: +d.toFixed(2), Av: +A.vel.x.toFixed(2), Bv: +B.vel.x.toFixed(2), clashT: A.clashT }; },
    tell: clashTell },
  { id: 'clash-late', group: 'clashes', rank: 2, title: 'Two swords, one a moment late', watch: 'The left suit cuts a tenth of a second after the right one. Today that is no clash: the swords miss each other, and the cut that arrives in reach lands. Switch the option above to see what each other rule would do with the same moment.',
    mode: 'tdm', tick: 60, seconds: 3.7, init: clashInit,
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o, d = A.pos.distanceTo(B.pos);
      const go = H.done < 0 && d <= 2.3 && i > 10; if (go) H.done = i; ca.slash = go; cb.slash = H.done >= 0 && i === H.done + 3;
      H.cam(H.v(o.x + 0.4, o.y + 0.5, o.z + 3.9 + t * 0.4), H.v(o.x, o.y + 0.1, o.z)); },
    tell: clashTell },
  { id: 'rope-swing', group: 'ropes', rank: 1, advert: 'rope', title: 'A rope swing', watch: 'A suit drifting sideways fires a rope into a far star. The rope goes tight and bends the flight into a swing around the star; then the rope is let go.',
    mode: 'tdm', tick: 60, seconds: 3.5,
    init: (b, H) => { H.park([1]); const o = H.o = H.v(0, 14, 0), m = H.place(1, [o.x, o.y, o.z], [1, 0, 0]);
      // the big star 22 to 34 m away that is most nearly level with it
      const pick = b.world.stars.filter(st => st.s > 4 && st.c.distanceTo(o) > 22 && st.c.distanceTo(o) < 34).sort((x, y) => Math.abs(x.c.y - o.y) - Math.abs(y.c.y - o.y))[0];
      H.star = pick; const to = H.to = pick.c.clone().sub(o).normalize(), side = H.side = H.v(0, 1, 0).cross(to).normalize(); m.vel.copy(side).multiplyScalar(7);
      // a bot only keeps a rope while it has someone to run down: give it one, far behind it
      const far = b.world.soldiers[7]; far.dormant = false; far.pos.copy(o).addScaledVector(to, -200); m.ai.target = far; m.ai.lineFor = 99; },
    frame: (b, H, i, t) => { const B = H.S(1), cb = B.ai.cmd, p = H.at(B), to = H.star.c.clone().sub(B.pos), dist = to.length(); to.normalize();
      if (i <= 20) { cb.aim = to.toArray(); cb.q = new b.THREE.Quaternion().setFromUnitVectors(H.v(0, 0, -1), to).toArray(); }
      // the rope itself is set as the sim's fireLine sets it: a bot's own brain lifts the key before a staged press can land
      if (i === 20) { const hit = B.pos.clone().addScaledVector(to, dist - H.star.s * 0.55); B.line = { side: 1, at: hit, body: null, r: hit.distanceTo(B.pos), u: 0, t: 0, v0: B.vel.length() }; B.lines--; B.wasLine = 1; cb.line = 1; B.ai.lineFor = 99; H.roped = true; }
      if (i === 92) cb.line = 0;
      // the camera starts behind and to one side, and goes along at six tenths of the flight, so the rope and the star stay in the picture
      const base = H.o.clone().addScaledVector(H.to, -6).addScaledVector(H.side, -3).add(H.v(0, 2, 0)).add(p.clone().sub(H.o).multiplyScalar(0.72));
      H.ease(base, p.clone().lerp(H.star.c, 0.2), 0.2);
      if (i % 30 === 0) return { i, line: !!B.line, v: +B.vel.length().toFixed(1), dist: +dist.toFixed(1) }; },
    tell: (b, H) => { const B = H.S(1); return { ok: !!H.roped, text: `${B.line ? 'The rope is out and holding.' : H.roped ? 'The rope has been let go.' : 'No rope yet.'} Speed ${B.vel.length().toFixed(1)} m/s, ${H.star.c.distanceTo(B.pos).toFixed(0)} m from the star.` }; } },
  { id: 'whip-guard', group: 'ropes', rank: 2, title: 'A whip cut into a guard', watch: 'The right suit holds its sword up in guard. The other swings in on a rope, lets go at speed, which arms the whip, and cuts into the guard from the front. Watch whether the guard stops the cut, and what happens to each of them.',
    mode: 'tdm', tick: 60, seconds: 2.8,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0), A = H.place(6, [o.x, o.y, o.z], [1, 0, 0], 'blade'), ROPE = 15, HELD = 27; H.ROPE = ROPE; H.HELD = HELD;
      const pick = b.world.stars.filter(st => st.s > 4 && st.c.distanceTo(o) > 22 && st.c.distanceTo(o) < 34).sort((x, y) => Math.abs(x.c.y - o.y) - Math.abs(y.c.y - o.y))[0];
      const to = pick.c.clone().sub(o).normalize(), side = H.v(0, 1, 0).cross(to).normalize(), hit = o.clone().addScaledVector(to, pick.c.distanceTo(o) - pick.s * 0.55);
      // a bot only keeps a rope while it has someone to run down: give it one, far overhead, where it never flies at them
      const far = b.world.soldiers[2]; far.dormant = false; far.pos.copy(o).add(H.v(0, 200, 0)); A.ai.target = far;
      // the rope is set as the sim's fireLine sets it (a bot's own brain lifts the key before a staged press can land); letting go is the real key coming up
      H.rope = () => { A.line = { side: 1, at: hit.clone(), body: null, r: hit.distanceTo(A.pos), u: 0, t: 0, v0: A.vel.length() }; A.lines--; A.wasLine = 1; A.ai.cmd.line = 1; A.ai.lineFor = 99; };
      // a rehearsal nobody sees: the same swing, held as long, to learn where it lets go and which way it flies then. The guard is put on that line
      A.vel.copy(side).multiplyScalar(10); H.rope(); for (let k = 0; k < HELD; k++) b.step(2);
      const p = A.pos.clone(), sp = A.vel.length(), f = H.f = A.vel.clone().normalize(), g = p.clone().addScaledVector(f, sp * 0.55); A.line = null; A.lines++; A.wasLine = 0;
      H.place(6, o.clone().addScaledVector(side, -10 * ROPE / 30).toArray(), side.toArray(), 'blade').vel.copy(side).multiplyScalar(10); A.ai.target = far;
      H.place(1, g.toArray(), f.clone().negate().toArray(), 'blade');
      // side-on: the camera stands level with the two, square to the flight
      H.perp = H.v(0, 1, 0).cross(f).normalize(); if (H.perp.z < 0) H.perp.negate();
      H.plan = { speed: +sp.toFixed(1), guardAt: g.toArray().map(x => +x.toFixed(1)), clear: +Math.min(...b.world.stars.map(st => st.c.distanceTo(g) - st.s)).toFixed(1) }; },
    frame: (b, H, i, t) => { const A = H.S(6), G = H.S(1), ca = A.ai.cmd, cg = G.ai.cmd, now = b.world.time, d = A.pos.distanceTo(G.pos); let note;
      // everything the page says is kept as it happens: a frozen suit is thawed and sent back in a few seconds later
      if (A.whip && !H.armed) H.armed = { speed: A.vel.length() };
      if (H.cut && !H.cut.after) note = H.cut.after = { whip: !!A.whip, guard: G.guard, g: H.ice(G), a: H.ice(A), gStag: G.staggerT > now, aStag: A.staggerT > now, gv: +G.vel.length().toFixed(1), av: +A.vel.length().toFixed(1) };
      if (i === 8) cg.guard = true; if (i === H.ROPE) H.rope(); if (i === H.ROPE + H.HELD) ca.line = 0;
      const go = !!H.armed && !H.cut && d <= 3.6;
      if (!H.cut) { // it looks where it flies, and at the guard when it cuts; the guard looks at it all the way in
        const look = go ? G.pos.clone().sub(A.pos).normalize() : A.vel.clone().normalize(); ca.aim = look.toArray(); ca.q = new b.THREE.Quaternion().setFromUnitVectors(H.v(0, 0, -1), look).toArray(); H.aim(1, H.at(A));
        if (go) H.cut = { i, guard: G.guard, facing: +(-G.aim.dot(look)).toFixed(2), whip: !!A.whip, g: H.ice(G), speed: A.vel.length() }; }
      ca.slash = go;
      const pa = H.at(A), pg = H.at(G), mid = pa.clone().add(pg).multiplyScalar(0.5); H.ease(mid.clone().addScaledVector(H.perp, 4 + Math.min(d, 20) * 0.42).add(H.v(0, 0.6, 0)), mid, 0.25);
      if (i === 0) return H.plan; if (note) return { i, cut: H.cut }; },
    tell: (b, H) => { const c = H.cut, a = c && c.after, armed = !!H.armed, guarded = !!c && c.whip && c.guard && c.facing > 0.9, landed = !!a && c.g === 'not frozen' && a.g !== 'not frozen', yes = x => x ? 'was' : 'was not';
      return { ok: guarded && !!a, armed, guarded, landed, text: !armed ? 'The right suit has its guard up. The other is swinging in on its rope; the whip is not armed yet.'
        : !a ? `The rope was let go at ${H.armed.speed.toFixed(0)} m/s: the whip is armed, and the guard is ${H.S(1).guard ? 'up' : 'down'}.`
        : `The whip was armed at ${H.armed.speed.toFixed(0)} m/s and cut into a guard that was ${c.guard ? 'up' : 'down'}, from the front. ${landed ? `The guard did not stop it: the guarding suit was ${a.g} and shoved away at ${a.gv} m/s` : `The guard stopped it: the guarding suit was ${a.g}`}, and its guard was ${a.guard ? 'still up' : 'down'} afterwards. The guarding suit ${yes(a.gStag)} staggered; the cutter ${yes(a.aStag)} staggered and was ${a.a}, flying on at ${a.av} m/s.` }; } },
  { id: 'frozen-suit', group: 'freezes', rank: 1, title: 'A frozen suit', watch: 'The far suit shoots the near one until the whole suit is ice. Watch how many shots it takes, and what happens to a frozen suit a few seconds later.',
    mode: 'tdm', tick: 60, seconds: 6,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 2.5, o.y, o.z], [1, 0, 0]); H.place(6, [o.x + 4.5, o.y, o.z], [-1, 0, 0]); H.shots = 0; },
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), o = H.o; B.vel.multiplyScalar(0.9);
      // the first shot at the legs, then the chest until it is over
      const at = B.pos.clone().addScaledVector(B.up, H.shots ? 0 : -0.55); H.aim(6, at); if (B.full) H.iced = true;
      const fire = i > 20 && i % 24 === 0 && !B.full; A.ai.cmd.fire = fire; if (fire) H.shots++;
      H.cam(H.v(o.x - 3.6, o.y + 0.7, o.z + 3.6), H.v(o.x - 2.2, o.y, o.z)); },
    tell: (b, H) => { const B = H.S(1); if (B.full) H.iced = true; return { ok: !!H.iced, text: `${H.shots} shot${H.shots === 1 ? '' : 's'} fired. The near suit ${H.iced && !B.full ? 'was frozen whole, has been thawed, and is now' : 'is'} ${H.ice(B)}.` }; } },

  // --- a bot battle as it happens (team deathmatch, seed fixed, so a tick is always the same moment) ---
  { id: 'battle-opening', group: 'battles', rank: 1, advert: 'open', title: 'A battle opens', watch: 'Three seconds into a team battle between bots, following one soldier as the armies leave their gates.',
    mode: 'tdm', tick: 186, seconds: 4.4,
    frame: (b, H, i, t) => { const s = H.S(2), p = H.at(s), d = s.vel.length() > 0.5 ? s.vel.clone().normalize() : s.fwd.clone(); H.ease(p.clone().addScaledVector(d, -5).add(H.v(0.8, 1.5, 0)), p.clone().addScaledVector(d, 2), 0.2); },
    tell: (b, H) => ({ ok: b.world.tick >= 186 && b.state.mode === 'play', text: `${b.world.time.toFixed(1)} seconds into the battle.` }) },
  { id: 'battle-blades', group: 'battles', rank: 3, advert: 'melee', title: 'Bots fighting with swords', watch: 'Eighteen seconds into the same battle: a close fight with swords between bots, circled by the camera. It takes a moment to open, because the battle is played out up to here first.',
    mode: 'tdm', tick: 1060, seconds: 4.4,
    frame: (b, H, i, t) => { const s = H.S(1), p = H.at(s), a = 2.3 + t * 0.35; H.ease(p.clone().add(H.v(Math.cos(a) * 4.2, 1.1, Math.sin(a) * 4.2)), p, 0.3); },
    tell: (b, H) => ({ ok: b.world.tick >= 1060 && b.state.mode === 'play', text: `${b.world.time.toFixed(1)} seconds into the battle. The followed soldier is ${H.ice(H.S(1))}.` }) },
  { id: 'battle-gun', group: 'battles', rank: 2, advert: 'gunfreeze', title: 'A bot is shot in a real battle', watch: 'A minute into the same battle, following one soldier as shots come in. It takes a moment to open, because the battle is played out up to here first.',
    mode: 'tdm', tick: 3640, seconds: 2.9,
    frame: (b, H, i, t) => { const s = H.S(1), p = H.at(s), d = s.vel.length() > 0.5 ? s.vel.clone().normalize() : s.fwd.clone(); H.ease(p.clone().addScaledVector(d, -4.5).add(H.v(1.2, 1.3, 0)), p, 0.25); },
    tell: (b, H) => ({ ok: b.world.tick >= 3640 && b.state.mode === 'play', text: `${b.world.time.toFixed(1)} seconds into the battle. The followed soldier is ${H.ice(H.S(1))}.` }) },  // the Steel Cube with bots in it, for render-probe and for judging the cube's look
  { id: 'steel-watch', group: 'battles', rank: 4, play: true, fp: true, map: 'steel', watchOnly: true, title: 'The Steel Cube: watch four bots against four',
    watch: 'Four bots a side fight in the Steel Cube and you watch with the game\'s own camera (the arrow keys change whom).',
    mode: 'tdm', tick: 60, seconds: 3, init: (b, H) => { const w = b.world, keep = [0, 1].flatMap(side => w.soldiers.filter(m => m !== b.player && m.ai && m.army.side === side).slice(0, 4).map(m => m.id));
      w.def = { ...w.def, scoreTo: Infinity, timeLimit: Infinity }; w.timeLimit = Infinity; H.park(keep); },
    tell: b => ({ ok: b.state.watching && b.world.soldiers.filter(m => m.ai && !m.dormant).length === 8, text: 'Four bots a side, watched.' }) },
];
export const SITUATIONS = STAGED.map(s => ({ ...s, title: SCENE[s.id].title, group: SCENE[s.id].group, scene: SCENE[s.id] }));
export { SCENES, SCENE };

// A grip on a live enemy, filmed to judge how it looks (no sandbox scene: only tools/advert/film.cjs knows it). In the steel room, weightless,
// 12 m out from the middle star (7 m clear of every star), the holder drifts 3 m into the other suit with Grab held and takes hold, then its look sweeps a quarter turn over 2 s and the pair follows it; 0.7 s
// in, the one held twists against the sweep with all it has (A), until the hand slips; a quarter second after, it looks away from the holder and kicks off him, while the holder keeps Grab down and his look on it.
// view: 'side' (holder 1, held 6, a camera above and beside the pair), 'held' (you are held, by 6) or 'holder' (you hold 6). Bots are puppets: nothing but the scene moves them
const gripInit = (b, H) => { const o = H.o = H.v(0, 0, 12), s = b.player, V = H.view; H.slip = null;
  H.bId = V === 'holder' ? s.id : V === 'held' ? 6 : 1; H.aId = V === 'held' ? s.id : 6; H.park([H.bId, H.aId]); H.g = null; H.cut = null;
  const put = (id, pos, face) => { const d = H.v(...face).normalize(); if (id !== s.id) { const m = H.place(id, pos, face, 'blade'); m.puppet = true; m.ai.cmd.grab = false; return m; }
    s.pos.set(...pos); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = false; s.contact = null; s.crawl = null; s.swing = null; s.shieldT = -99; s.dormant = false; s.blade = true; s.stowed = false; s.hand = 'blade';
    b.P.bodyQ.setFromUnitVectors(H.v(0, 0, -1), d); b.P.pitch = 0; b.freecam(null); return s; };
  put(H.bId, [o.x - 1.5, o.y, o.z], [1, 0, 0]).vel.set(1.2, 0, 0); put(H.aId, [o.x + 1.5, o.y, o.z], [-1, 0, 0]); };
const gripFrame = (b, H, i, t) => { const A = H.S(H.aId), B = H.S(H.bId), me = b.player, w = b.world, o = H.o, deg = v => Math.round(Math.atan2(v.z, v.x) * 180 / Math.PI);
  const look = (m, d) => { d.normalize(); if (m === me) b.P.bodyQ.setFromUnitVectors(H.v(0, 0, -1), d); else { m.ai.cmd.aim = d.toArray(); m.ai.cmd.q = new b.THREE.Quaternion().setFromUnitVectors(H.v(0, 0, -1), d).toArray(); } };
  // where the suit is drawn facing (its look turned by its tumble, as render.js draws it), and how far the tumble has turned it, in degrees
  const body = m => { const q = m.q.clone().multiply(m.tq), f = H.v(0, 0, 1).applyQuaternion(q); return `${deg(f)}/${Math.round(2 * Math.acos(Math.min(1, Math.abs(m.tq.w))) * 180 / Math.PI)}`; };
  const key = (code, on) => { if (on) b.keys.add(code); else b.keys.delete(code); };
  if (H.g == null && B.hold === A) { H.g = i; H.phi0 = Math.atan2(A.pos.z - B.pos.z, A.pos.x - B.pos.x); }
  const k = H.g == null ? -1 : i - H.g, sweep = k < 0 ? 0 : Math.min(1, k / 120), phi = H.phi0 + Math.PI / 2 * (sweep * sweep * (3 - 2 * sweep));
  if (k >= 0 && H.slip == null && B.hold !== A) H.slip = k; const j = H.slip == null ? -1 : k - H.slip; // ticks since the hand slipped
  // Grab held all along; the look on the other suit until the grip closes, then sweeping a quarter turn, and back on the other suit once the hand has slipped
  if (B === me) key('ShiftLeft', true); else B.ai.cmd.grab = true;
  if (k < 0 || j >= 0) look(B, A.pos.clone().sub(B.pos)); else look(B, H.v(Math.cos(phi), 0, Math.sin(phi)));
  // the one held: A (against the sweep) as hard as it goes until the hand slips, then a look away from the holder and a kick off him
  const twist = k >= 42 && j < 0; if (A === me) key('KeyA', twist); else A.ai.cmd.move = twist ? [-1, 0] : [0, 0];
  if (j >= 15 && j < 30) look(A, A.pos.clone().sub(B.pos));
  if (j === 20) { if (A === me) b.pushDown(); else A.ai.cmd.push = { dir: A.pos.clone().sub(B.pos).normalize().toArray(), power: 1, kick: true }; } else if (j === 24 && A === me) b.pushUp(); else if (A !== me) A.ai.cmd.push = null;
  if (H.view === 'side') { const mid = H.at(A).add(H.at(B)).multiplyScalar(0.5); H.ease(H.v(o.x - 1, o.y + 3, o.z + 4), mid, 0.3); }
  if (i === 0 || [0, 15, 30, 42, 50, 60, 80, 100, 120].includes(k) || [0, 10, 20, 25, 40, 60].includes(j)) {
    const d = A.pos.clone().sub(B.pos); return { i, k, j, ...(i === 0 ? { clear: +Math.min(...w.stars.map(st => st.c.distanceTo(o) - (st.h ? Math.max(st.h.x, st.h.y, st.h.z) : st.s || 0))).toFixed(1) } : {}), d: +d.length().toFixed(2), grip: B.hold === A ? `${B.id} holds ${A.id}` : B.hold ? `${B.id} holds ${B.hold.id}` : 'none',
      line: deg(d), Blook: deg(B.fwd), Alook: deg(A.fwd), Bbody: body(B), Abody: body(A), A: H.ice(A), B: H.ice(B), Astag: A.staggerT > w.time, Bstag: B.staggerT > w.time }; } };
const gripAs = view => new Function('b', 'H', `H.view = ${JSON.stringify(view)}; return (${gripInit})(b, H);`);
const grip = (advert, view, fp) => ({ id: 'grip-' + view, advert, title: 'A grip', mode: 'tdm', map: 'steel', tick: 60, seconds: 4.4, fp, init: gripAs(view), frame: gripFrame });
const FILM = [grip('grip', 'side', false), grip('gripheld', 'held', true), grip('gripholder', 'holder', true)];

// the advert's scenes, by the names tools/advert/film.cjs knows them by
export const ADVERT = Object.fromEntries([...SITUATIONS, ...FILM].filter(s => s.advert).map(s => [s.advert, s]));
