// The test room's moments (mise run try): what the owner plays to judge a change, and what `node tools/try.mjs check` runs by itself. No DOM, no renderer.
// A case is { id, title, look: what should happen, in one plain sentence, scene }. The scene is staged by the rules' own ops (src/sim/scenes.js says how), so what was played replays
// to the same hashes from the scene and the commands alone. `tick` is where the owner takes over: a fight starts in its middle, not at its gates.
// A change adds or rewrites the cases that show it; a case nobody needs any more is deleted.
import { PLAY, GAME_GUNS, ROOFS, OPEN, SCENE } from '../../src/sim/index.js';
const S = 60;
const every = (from, step, until, ops) => { const o = {}; for (let t = from, k = 0; t <= until; t += step, k++) o[t] = ops(k); return o; };
const fight = (id, title, look, world, tick, ops = {}) => ({ id, title, name: title, room: 'Battles', look, scene: { id: 'case-' + id, title, world: { seats: [0], seed: 11, crouch: true, freeHands: true, handgun: true, ...GAME_GUNS, roll: true, lines: 'endless', sandbox: true, ...world }, tick, ops, log: [] } });
// a sword duel: he has a sword and nothing else, you have every weapon, the sword in your hand, so the wheel and the number keys work as they do in the game
const duel = (id, title, look, map, more = {}) => fight(id, title, look, { battle: 'duel', map, arms: 'blades', diff: 1, ...more }, S, { [S]: [{ op: 'set', id: 0, own: 'all', hand: 'blade' }] });
const END = 10 * 60 * S; // a staged moment repeats for ten minutes

// The white room: the dojo, a bare cube 28 m wall to wall, six small boxes in it (battles.DOJO_STARS). Nobody in it but you and men who do nothing by themselves: every `secs` seconds they are whole again and back in
// their places, so the same thing can be tried over and over. men(k): what the k-th round sets; first: ops of the first round alone; again: of every later one
// (room: the moments of one room stand together on the remote, under its name; `name` is what it calls each)
const white = (id, name, look, { room = 'White room', arms = 'all', map = 'dojo', n = 3, secs = 6, first = [], again = [], men, guns }) => { const foes = Array.from({ length: n }, (_, i) => TEAM + i);
  const title = room + ': ' + name.toLowerCase(); return { id, title, name, room, look, scene: { id: 'case-' + id, title, world: { battle: 'tdm', map, team: TEAM, seats: [0], seed: 11, crouch: true, freeHands: true, handgun: true, ...GAME_GUNS, roll: true, arms, botRespawn: 10, lines: 'endless', sandbox: true, ...(guns ? { guns } : {}) }, tick: S, log: [],
    ops: every(S, secs * S, END, k => [...(k ? [] : [{ op: 'clear', keep: [0, ...foes] }, { op: 'endless' }, ...first]), ...men(k, foes).map((m, i) => ({ op: 'set', id: foes[i], whole: true, puppet: true, vel: [0, 0, 0], spin: [0, 0, 0], face: [0, 0, 1], ...m })), ...(k ? again : [])]) } }; };
const TEAM = 4, you = (at, more = {}) => ({ op: 'set', id: 0, at, face: [0, 0, -1], ...more });

const suit = (id, name, look, o) => white(id, name, look, { room: 'The new suit', ...o });
const float = () => [{ at: [0, 0, -3] }, { at: [-4, 2, -8] }, { at: [4, -2, -8] }];

// a place to move about in: nobody in it but you, every weapon, ropes without end. The room's own row of moves.js says how a body moves there, or `moves` does by its name
const alone = (id, title, look, room, world, me, keep = [0]) => ({ ...fight(id, title, look, { battle: 'duel', arms: 'all', diff: 1, ...world }, S, { [S]: [{ op: 'clear', keep }, { op: 'endless' }, { op: 'set', id: 0, ...me }] }), room });
// a moment that is a scene of the game's own (src/sim/scenes.js), played as it is
const staged = (id, look, room) => { const { title, world, tick, ops } = SCENE[id]; return { id, title, name: title, room, look, scene: { id: 'case-' + id, title, world, tick, ops, log: [] } }; };
const play = (id, title, look, more = {}) => alone(id, title, look, 'Playground', { map: 'playground', ...more }, { at: PLAY.stops[0].at, vel: [0, 0, 0], face: PLAY.stops[0].face });
const city = (id, title, look, me) => alone(id, title, look, 'City', { map: 'city', moves: 'weight', wind: true }, { face: [0, 0, -1], ...me });
// the moment the test room opens on when its address names none (?case=list: its list)
export const OPENS_ON = 'open-view';
export const CASES = [
  // the chase (2026-12-27): the police are after you
  { ...play('chase', 'Run from the police', 'Stay out of their sight, or they get you.', { moves: 'weight', wind: true, rough: true, footwork: true, arms: 'blades', chase: true }), room: 'The chase' },
  // the Playground (2026-12-26): a loop with a place for every move, and the same place without gravity
  play('play-ground', 'The Playground', 'A street, a long wall, an alley, ledges and a roof.', { moves: 'weight', wind: true }),
  play('play-space', 'The Playground, no gravity', 'The same place with no gravity.', { gravity: 0 }),
  // Graphic material upgrade (Pack C + Pack D, 2026-12-31): sculpted suits, visors, crystal ice, zero-G puffs/contrails, OLED watch, plus sky/sea/dome atmosphere, gate light shafts, dust motes, Hull beacons & crisp HUD
  { ...fight('gfx-materials', 'Graphic material upgrade', 'Sculpted suits, crystal ice, dome sheen, gate shafts, dust motes, sun-glint towers & crisp HUD.', { battle: 'tdm', map: 'sphere', arms: 'all', diff: 1, team: 4 }, 6 * S), room: 'Graphics', day: '2026-12-31', time: '18:10', notes: [
    { when: '2026-12-31 · 17:00', title: 'Pack C — Sculpted Suits, Visors, Crystal Ice & Zero-G Life',
      what: 'Matte cloth undersuit, satin armor, glossy helmet, dark rubber, metallic accent trim, holographic visors with diagonal glint, faceted crystal ice with a 0.3 s sweeping freeze wave, bruised gravity armor, zero-G boot puffs, pack-vent charge glow, twin contrails past 14 m/s, metallic 1P forearm guards, and an OLED sapphire watch lens.',
      how: 'Procedural PBR material contrast and screen-space crystal facets (dFdx/dFdy) in figuredraw.js, reused arc trail pool for contrails in render.js, and animated glass sheen in wristdraw.js — zero extra texture bloat.' },
    { when: '2026-12-31 · 18:10', title: 'Pack D — World Atmosphere & HUD Polish',
      what: 'Sun-glinting glass skyscrapers and animated sunlit ocean in City and Playground, rooftop contact shadows snapped under boots, glossy Police Cruiser and Police Station finishes, grounded Hull contact shading with blinking deck beacons, Sphere glass-dome sheen, volumetric team-colored gate light shafts, 160 drifting zero-G dust motes, dark-outlined crosshair, and a circular tactical radar bezel.',
      how: 'Lightweight onBeforeCompile shaders in cityroom.js and hull.js, shared reflection finishes in copcar.js and station.js, additive Fresnel dome and gate shafts in sphere.js, GPU-animated dust motes in render.js, and CSS HUD polish in style.css.' },
    { when: '2026-12-31 · 18:45', title: 'Always On Permanently',
      what: 'Locked permanently ON for every player (automatically overriding older OFF saves) and removed redundant toggles from Settings → Display, the watch, and the Test Room.',
      how: 'Locked defaults and startup state in settings.js and render.js.' },
  ] },
  // Pack A comic look + two-handed weapon grips & rope-swinging hands (2026-12-31; Pack B removed per director review)
  { ...fight('gfx-upgrade', 'Pack A + two-handed grips', 'Per-arena comic palettes, interior ink, distance fade, two-handed grips on every firearm, and upgraded rope-swinging hands.', { battle: 'tdm', map: 'sphere', arms: 'all', diff: 1, team: 4 }, 6 * S), room: 'Graphics', day: '2026-12-31', time: '15:30', notes: [
    { when: '2026-12-31 · 11:30', title: 'Pack A — Per-Arena Comic Look & Distance Depth',
      what: 'Distinct 5-band comic palettes for each arena (The Sphere, Steel Cube, The Hull, City, Dojo), finer colored interior ink lines, distance haze with far-ink fade, subtle edge vignette, and Standard-mode room color grades (Pack B effects removed after review).',
      how: 'Single-pass post-processing shader in post.js driven by per-arena palette data in steellook.js at the same resolution — zero extra textures or geometry.' },
    { when: '2026-12-31 · 15:30', title: 'Two-Handed Weapon Grips & Rope-Swinging Hands',
      what: 'All 4 firearms (Rifle, Sniper, Shotgun, Handgun) held with both hands at hipfire and ADS in 1P and 3P with live shotgun pump tracking; upgraded rope-swinging hands with dynamic overhead reach, cast-to-catch finger snap, tension tremor, and swing inertia.',
      how: 'Added anatomical fore, cup, and rope poses in handmodel.js, fixed ground-standing grab detection in main.js, locked the 1P support hand to each weapon frame in render.js, and added two-handed low-ready carry in gunhold.js.' },
    { when: '2026-12-31 · 18:45', title: 'Always On Permanently (With Motion)',
      what: 'Locked New look (Pack A) and Motion permanently ON for all players and removed their toggles from Settings → Display and the watch.',
      how: 'Locked defaults and startup state in settings.js, render.js, and main.js.' },
  ] },
  // the annoying robot companion (2026-12-30): floats beside you in space, photobombs your view, and comments on everything
  { ...alone('robot', 'The annoying robot', 'It follows you in space, gets in your face, and comments on everything. Shoot or slash it to swat it away.', 'Companion', { map: 'sphere', robot: true }, { at: [0, 0, 14], vel: [0, 0, 0], face: [0, 0, -1] }, [0, 1]), room: 'Companion' },
  // the Open City (2026-12-30): every one of those places in one, a river between them
  { ...alone('open-city', 'The open city', 'The old town is over the river, the towers are to your left.', 'The Open City', { map: 'opencity', brink: true, moves: 'weight', wind: true, rough: true, footwork: true, arms: 'blades', games: true, car: 'shared', people: true, chase: 'calm', halls: true }, { at: OPEN.start.at, vel: [0, 0, 0], face: OPEN.start.face }, [0, 1]), room: 'The Open City' },
  { ...staged('open-sphere', 'Walk in at the gate: no weight inside. Fly out of a gate and you are back in the street.', 'The Open City'), day: '2027-01-01', time: '00:40' },
  { ...staged('open-steel', 'The wood east of the towers: walk in at the gate under the square light. No weight inside. Fly out of a gate and you are back.', 'The Open City'), day: '2027-01-01', time: '03:05' },
  { ...staged('open-hull', 'The low, broad building by the river: walk in and you are at a ship in open space. Fly out of a gate and you are back.', 'The Open City'), day: '2027-01-01', time: '03:40' },
  { ...staged('open-deep', 'The tall building in the north wood: walk in, and the biggest room of all is inside. Fly out of a gate and you are back.', 'The Open City'), day: '2027-01-01', time: '04:00' },
  // the end of the world (cityrim.js): said here and nowhere a player reads, for it is his to find
  { ...alone('open-edge', 'The edge of the city', 'Run straight on and jump the low wall. Again: ride the river out, or take the car.', 'The Open City', { map: 'opencity', brink: true, moves: 'weight', wind: true, rough: true, footwork: true, arms: 'blades', games: true, car: 'shared', people: true, chase: 'calm', halls: true }, { at: [306, OPEN.floor + 1.07, -90], vel: [0, 0, 0], face: [1, 0, 0] }, [0, 1]), room: 'The Open City', day: '2027-01-01', time: '01:30' },
  { ...alone('open-map', 'The map of the city', 'The small map stands up now. Open Map on the phone: the whole city, and the wheel brings it nearer.', 'The Open City', { map: 'opencity', brink: true, moves: 'weight', wind: true, rough: true, footwork: true, arms: 'blades', games: true, car: 'shared', people: true, chase: 'calm', halls: true }, { at: OPEN.start.at, vel: [0, 0, 0], face: OPEN.start.face }, [0, 1]), room: 'The Open City', day: '2027-01-01', time: '02:10' },
  { ...alone('open-view', 'The view from the long roof', 'The test room opens here, on the long roof by the towers. F6, then List: every other moment.', 'The Open City', { map: 'opencity', brink: true, moves: 'weight', wind: true, rough: true, footwork: true, arms: 'blades', games: true, car: 'shared', people: true, chase: 'calm', halls: true }, { at: [-123, OPEN.start.at[1], -86.8], vel: [0, 0, 0], face: [0.95, -0.07, -0.3] }, [0, 1]), room: 'The Open City', day: '2027-01-01', time: '05:15' },
  // (these four are scenes of the game's own, which the watch's Try opens too)
  ...[['open-duel', 'He waits on the roof before you.'], ['open-team', 'Step into the ring. Your side is one short.'], ['open-flag', 'Your flag is before you, theirs is on the far tower.'], ['open-ride', 'He drives. Use gets you in, or hold on to its roof.']].map(([id, look]) => staged(id, look, 'The Open City')),
  { ...alone('open-police', 'The police at their station', 'Nobody is after you. Hit one and they are. Say sorry in the cell and you are back in the city.', 'The Open City', { map: 'opencity', brink: true, moves: 'weight', wind: true, rough: true, footwork: true, arms: 'blades', games: true, car: 'shared', people: true, chase: 'calm' }, { at: [PLAY.east.x - 11, PLAY.floor + 1.07, (PLAY.jail.door.z[0] + PLAY.jail.door.z[1]) / 2 + 2.8], vel: [0, 0, 0], face: [1, 0, 0] }, [0, 1]), room: 'The Open City' },
  { ...alone('open-people', 'People in the streets', 'Take the car and go down to the street. A slow bump makes one angry, a hard hit kills.', 'The Open City', { map: 'opencity', brink: true, moves: 'weight', wind: true, rough: true, footwork: true, arms: 'blades', games: true, car: 'shared', people: true, chase: 'calm' }, { at: [OPEN.car.at[0] + 1.2, OPEN.start.at[1], OPEN.car.at[2] + 2.5], vel: [0, 0, 0], face: [0, 0, -1] }, [0, 1]), room: 'The Open City' },
  { ...alone('shotgun', 'The shotgun in the street', 'A blast, close only. Hold the right button: its sight. R: a shell at a time. 1 to 6: every weapon.', 'The Open City', { map: 'opencity', brink: true, moves: 'weight', wind: true, rough: true, footwork: true, arms: 'all', games: true, car: 'shared', people: true, chase: 'calm' }, { at: [...PLAY.stops[0].at], vel: [0, 0, 0], face: [0, 0, 1], hand: 'shotgun' }, [0, 1]), room: 'The Open City' },
  { ...alone('open-chase', 'The police in the open city', 'They are after you. Over the river, or into it.', 'The Open City', { map: 'opencity', brink: true, moves: 'weight', wind: true, rough: true, footwork: true, arms: 'blades', games: true, car: 'shared', people: true, chase: true }, { at: PLAY.stops[0].at, vel: [0, 0, 0], face: PLAY.stops[0].face }, [0, 1]), room: 'The Open City' },
  // the Rooftops (2026-12-30): a small city with a man waiting for a duel on a roof
  { ...alone('roof-car', 'Drive the police car', 'It stands on the roof before you. Use gets you in and out. It goes where you look.', 'The Rooftops', { map: 'rooftops', moves: 'weight', wind: true, arms: 'blades', games: true, car: true }, { at: [ROOFS.start.at[0] - 5, ROOFS.start.at[1], ROOFS.start.at[2] + 3], vel: [0, 0, 0], face: [0, 0, -1] }, [0, 1]), room: 'The Rooftops' },
  { ...alone('roof-flag', 'Capture the Flag over the city', 'Your flag is before you, theirs is on the far tower. Bring it home.', 'The Rooftops', { map: 'rooftops', moves: 'weight', wind: true, arms: 'blades', games: true, car: true }, { at: [ROOFS.spots[2].at[0] - 12, ROOFS.spots[2].at[1], 0], vel: [0, 0, 0], face: [1, 0, 0] }, [0, 1]), room: 'The Rooftops' },
  { ...alone('roof-team', 'Team Deathmatch on a roof', 'Two teams wait on the next roof. Yours is one short.', 'The Rooftops', { map: 'rooftops', moves: 'weight', wind: true, arms: 'blades', games: true, car: true }, { at: [ROOFS.spots[0].at[0] + 10, ROOFS.spots[0].at[1], 0], vel: [0, 0, 0], face: [1, 0, 0] }, [0, 1]), room: 'The Rooftops' },
  { ...alone('roof-duel', 'A duel on a roof', 'He waits on the roof across the street.', 'The Rooftops', { map: 'rooftops', moves: 'weight', wind: true, arms: 'blades', games: true, car: true }, { at: ROOFS.start.at, vel: [0, 0, 0], face: ROOFS.start.face }, [0, 1]), room: 'The Rooftops' },
  // the cell (2026-12-27): the guard has had enough, and he does not come alone
  { ...play('chase-cell', 'The cell', 'The guard comes in, and he calls the others.', { moves: 'weight', wind: true, rough: true, footwork: true, arms: 'blades', chase: 'beat' }), room: 'The chase' },
  // the city (2026-12-25): nobody in it but you, ropes without end
  city('city-swing', 'The city: swing', 'Hold E to swing, Q is the other hand. W winds the rope in, S lets it out.', { at: [22, -44, 138], vel: [0, 4, -20] }),
  city('city-kick', 'The city: wall kick', 'Jump at a wall, look across and up, Space again as you touch it.', { at: [44, -78.93, -8], vel: [0, 0, 0], face: [1, 0, 0] }),
  city('city-climb', 'The city: climb', 'At the wall: Shift, Ctrl and C. Shift and V makes it your floor.', { at: [45, -78.93, 66], vel: [0, 0, 0] }),
  // the handgun (2026-12-24): quick, three rounds a pull, wide at range. The men only float there
  white('handgun', 'Handgun', 'A burst of three a click. Hold Shift: your other hand steadies it. Hold the right button: its sight. Tap R: a new clip.', { room: 'Handgun', arms: 'sidearm', secs: 8, first: [{ op: 'kit', arms: 'sidearm', mags: 2 }, you([0, 0, 9], { hand: 'pistol', vel: [0, 0, 0] })], men: float }),
  white('handgun-bots', 'Handgun on the others', 'Three men with handguns who only float there: look at how they hold it, out in front in both hands.', { room: 'Handgun', arms: 'sidearm', secs: 8, first: [you([0, 0, 5], { hand: 'blade', vel: [0, 0, 0] })], men: () => [{ at: [0, 0, 1], face: [0, 0, 1] }, { at: [-2, 0, 0], face: [1, 0, 0] }, { at: [2, 0.5, 0], face: [0, 0, -1] }] }),
  // the new suit (2026-12-23): its body, the sword on its back, and one thing for each of Grab, Use and the three mouse buttons
  suit('suit-kick', 'Kick', 'Press the middle mouse button: one foot. Hold it a moment: both feet, harder. A new man is in front of you every 5 seconds.', { n: 1, secs: 5, first: [you([0, 0, 8], { hand: 'gun', vel: [0, 0, 0] })],
    again: [{ op: 'set', id: 0, at: [0, 0, 8], vel: [0, 0, 0], spin: [0, 0, 0] }], men: () => [{ at: [0, 0, 6.6] }] }),
  suit('suit-swap', 'Change weapons', 'Turn the wheel, or press 1 to 5. The sword comes from your back, the handgun from your hip. The comma key shows you from behind.', { secs: 8, first: [you([0, 0, 9], { hand: 'gun', vel: [0, 0, 0] })], men: float }),
  suit('suit-hands', 'Free hands', 'Press Y to put your weapon away. Then hold the left or the right button: a rope from that hand. C twice levels your view.', { map: 'sphere', n: 1, secs: 20, first: [you([0, 0, 9], { hand: 'gun', vel: [0, 0, 0] })], men: () => [{ at: [0, 0, -12] }] }),
  suit('suit-grab', 'Grab with the sword out', 'He is close enough to touch: hold Shift and your free hand takes him. Space throws him.', { n: 1, secs: 8, first: [you([0, 0, 8], { hand: 'blade', vel: [0, 0, 0] })],
    again: [{ op: 'set', id: 0, at: [0, 0, 8], vel: [0, 0, 0], spin: [0, 0, 0] }], men: () => [{ at: [0, 0, 6.7] }] }),
  suit('suit-nade', 'Two ways to throw', 'Left button: a far throw. Right button: a short, soft one. It leaves your hand.', { secs: 8, first: [you([0, 0, 9], { hand: 'grenade', vel: [0, 0, 0] })], men: float }),
  suit('suit-aim', 'Aim from behind', 'Press the comma key to see yourself, then hold the right button: the view comes in over your shoulder.', { secs: 8, first: [you([0, 0, 9], { hand: 'gun', vel: [0, 0, 0] })], men: float }),
  white('mags', 'Switch magazines', 'Shoot a little, tap R, shoot a little, tap R again: your two magazines change places. Hold R instead to move the rounds into one.', { secs: 8, first: [{ op: 'kit', arms: 'all', mags: 1 }, you([0, 0, 9], { hand: 'gun', vel: [0, 0, 0] })], men: () => [{ at: [0, 0, -3] }, { at: [-4, 2, -8] }, { at: [4, -2, -8] }] }),
  // space is the main game (2026-12-22): its fights come first. The sword is tried in small rooms, where you are at each other at once
  white('sword-floor', 'Sword, standing', 'Hold the right button to block, then W and click: a stab. Your block is open until the sword is back.', { map: 'cube', secs: 5, first: [you([0, -12.95, 3], { hand: 'blade', vel: [0, 0, 0] })],
    men: () => [{ at: [0, -12.95, 0], hand: 'blade', cmd: { grab: true } }, { at: [-3, -12.95, -1], hand: 'blade', cmd: { grab: true } }, { at: [3, -11.5, -1], hand: 'blade' }] }),
  { ...duel('new-sword', 'The new sword', 'Click to cut. Click again just as it ends: the next is faster. The end of the blade hits hardest. Clicking nonstop is slow.', 'cube'), day: '2026-12-31', time: '03:12' },
  duel('sword-small', 'Sword duel, small room', 'Right button blocks, the mouse turns the sword. Both hands across the cut hold; anything less is knocked aside.', 'cube'),
  duel('duel', 'Sword duel in space', 'Your sword and arm look right as you fly, turn and cut, and a cut lands when you are close enough.', 'steel'),
  duel('duel-sphere', 'Sword duel in the glass ball', 'The same sword, with stars to push off and nothing square around you.', 'sphere'),
  fight('army-steel', '40 against 40, Steel Cube', 'It runs smoothly. Grab someone and look around: your own body stays out of the way.', { battle: 0, map: 'steel', diff: 1 }, 10 * S),
  fight('army', '40 against 40', 'It runs smoothly, and the sound stays clear in the middle of the fight.', { battle: 0, map: 'sphere', diff: 1 }, 10 * S),
  fight('team', 'Team fight, 4 against 4', 'Both sides keep their fighters: a frozen bot is back after 20 seconds.', { battle: 'tdm', map: 'sphere', diff: 1, team: 4 }, 8 * S),
  fight('hull', 'The Hull', 'The gun on the tower throws men off the ship. So does the enemy\'s, with you.', { battle: 'tdm', map: 'hull', arms: 'all', diff: 1, team: 4 }, 6 * S),
  duel('dojo-sword', 'Sword duel in the white room', 'The sword you liked, unchanged: the one every room now has.', 'dojo'),
  white('watch', 'Talk to the watch', 'Hold F5 down and talk, then let go. Keep shooting and moving while you talk.', { secs: 8, first: [you([0, 0, 9], { vel: [0, 0, 0] })], men: () => [{ at: [0, 0, -3] }, { at: [-4, 2, -8] }, { at: [4, -2, -8] }] }),
  white('mg', 'Machine gun', 'A short burst throws a man across the room. The one holding the floor goes too, once he is frozen.', { guns: [{ pos: [5, -14, 11], up: [0, 1, 0] }], secs: 5, first: [you([5, -13, 11.7], { gun: 0 })],
    men: () => [{ at: [1, -8, 0] }, { at: [7, -6, -3] }, { at: [4, -13.45, -3], cmd: { grab: true } }] }),
  white('arms', 'Every weapon', 'Gun, sword, rifle and grenades, on men who only float there. They are back every 8 seconds.', { secs: 8, first: [you([0, 0, 9], { vel: [0, 0, 0] })], men: () => [{ at: [0, 0, -3] }, { at: [-4, 2, -8] }, { at: [4, -2, -8] }] }),
  white('stuck', 'Sword in a body', 'Throw your sword with T. It goes in deep, swings him round when it hits things, and floats on when he is gone.', { arms: 'blades', secs: 16, first: [you([0, 0, 4], { hand: 'blade', vel: [0, 0, 0] })], again: [{ op: 'set', id: 0, hand: 'blade' }],
    men: () => [{ at: [0, 0, -6], spin: [0, 0.8, 0] }, { at: [-5, 2, -9], spin: [0.8, 0, 0] }, { at: [5, -2, -9], spin: [0, -0.8, 0] }] }),
  white('box', 'Get your weapons back', 'Your arms freeze and your weapons float off. After 4 seconds grab one, or go to your box and press F.', { arms: 'grenadier', n: 1, secs: 25, first: [you([0, 0, 6], { vel: [0, 0, 0], ice: 'arms' })], again: [{ op: 'set', id: 0, whole: true, ice: 'arms' }], men: () => [{ at: [0, 0, -9] }] }),
  white('spin', 'Spinning enemies', 'Each one steadies within about 3 seconds. A shot counts for the part you see, even upside down.', { arms: 'guns', n: 4, first: [you([0, 0, 10], { vel: [0, 0, 0] })],
    men: () => [0, 1, 2, 3].map(i => ({ at: [(i - 1.5) * 4, 0, -5 - (i % 2) * 4], spin: [[6, 0, 0], [0, 0, 6], [4, 4, 0], [-4, 0, 4]][i] })) }),
  white('sword', 'Cut as he arrives', 'Click a little early: the cut still lands if he enters the swing. "Missed" shows only when it really missed.', { arms: 'blades', n: 1, secs: 4,
    // from ahead and a little to one side; you are put back in your place with him
    first: [you([0, 0, 8], { hand: 'blade' })], again: [{ op: 'set', id: 0, at: [0, 0, 8], spin: [0, 0, 0] }], men: k => [{ at: [[-1.2, 0, 1.2][k % 3], 0, -12], vel: [[0.6, 0, -0.6][k % 3], 0, 11], hand: 'blade' }] }),
];
// the day each came, for the list: the newest day stands first and open, the others are folded under it (tryroom.js). A room's day, or a moment's own `day`; every one has one (test/tryroom.test.mjs)
const DAYS = { Graphics: '2026-12-31', Companion: '2026-12-31', 'The Open City': '2026-12-30', 'The Rooftops': '2026-12-30', 'The chase': '2026-12-27', Playground: '2026-12-26', City: '2026-12-25', Handgun: '2026-12-24', 'The new suit': '2026-12-23', Battles: '2026-12-22', 'White room': '2026-12-22' };
export const dayOf = c => c.day || DAYS[c.room] || '';
/* what is new and is no staged moment: it opens the game itself. `opens` is what the page does (tryroom.js): two, the card for two players; talk, a place to talk in; sandbox. Take one out when it is no longer new */
export const NEW = [
  { id: 'talk', day: '2026-12-31', time: '02:46', name: 'Talk and hear yourself', look: 'Hold V, speak English, let go. The game says your words out loud.', opens: 'talk' },
  { id: 'two', day: '2026-12-31', time: '02:20', name: 'Two players', look: 'Send the link to your friend. Hold V to talk to each other.', opens: 'two' },
  { id: 'sandbox', day: '2026-12-31', time: '01:30', name: 'The sandbox, in order', look: 'Press B for the watch, then Sandbox: places, people, world, me, police.', opens: 'sandbox' },
];
/* the list by days, the newest first: [{ day, items }], what is new before the moments */
// in a day the newest stands first, by `time` (when it came to the test room); those with none come after, in the order they are written in
export function byDay(cases = CASES, news = NEW) { const m = new Map(); for (const c of [...news, ...cases]) { const d = dayOf(c); if (!m.has(d)) m.set(d, []); m.get(d).push(c); } return [...m].sort(([a], [b]) => a < b ? 1 : -1).map(([day, items]) => ({ day, items: items.sort((a, b) => (b.time || '').localeCompare(a.time || '')) })); }
// what identifies a version of a moment or new item: its day, plus its hour when it has one; changing either makes it untried again
export const stampOf = c => `${dayOf(c)} ${c.time || ''}`.trim();
export function untried(seen = {}, cases = CASES, news = NEW) { return byDay(cases, news).flatMap(d => d.items).filter(c => !seen || seen[c.id] !== stampOf(c)); }
// a browser's first visit: every item from before the newest day counts as already seen, so only the newest day's items show NEW
export function firstSeen(cases = CASES, news = NEW) { const o = {}; for (const d of byDay(cases, news).slice(1)) for (const c of d.items) o[c.id] = stampOf(c); return o; }
export const caseById = id => CASES.find(c => c.id === id) || null;
