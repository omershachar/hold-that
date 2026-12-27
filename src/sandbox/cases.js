// The test room's moments (mise run try): what the owner plays to judge a change, and what `node tools/try.mjs check` runs by itself. No DOM, no renderer.
// A case is { id, title, look: what should happen, in one plain sentence, scene }. The scene is staged by the rules' own ops (src/sim/scenes.js says how), so what was played replays
// to the same hashes from the scene and the commands alone. `tick` is where the owner takes over: a fight starts in its middle, not at its gates.
// A change adds or rewrites the cases that show it; a case nobody needs any more is deleted.
import { PLAY } from '../sim/index.js';
const S = 60;
const every = (from, step, until, ops) => { const o = {}; for (let t = from, k = 0; t <= until; t += step, k++) o[t] = ops(k); return o; };
const fight = (id, title, look, world, tick, ops = {}) => ({ id, title, name: title, room: 'Battles', look, scene: { id: 'case-' + id, title, world: { seats: [0], seed: 11, crouch: true, freeHands: true, handgun: true, roll: true, lines: 'endless', sandbox: true, ...world }, tick, ops, log: [] } });
// a sword duel: he has a sword and nothing else, you have every weapon, the sword in your hand, so the wheel and the number keys work as they do in the game
const duel = (id, title, look, map, more = {}) => fight(id, title, look, { battle: 'duel', map, arms: 'blades', diff: 1, ...more }, S, { [S]: [{ op: 'set', id: 0, own: 'all', hand: 'blade' }] });
const END = 10 * 60 * S; // a staged moment repeats for ten minutes

// The white room: the dojo, a bare cube 28 m wall to wall, six small boxes in it (battles.DOJO_STARS). Nobody in it but you and men who do nothing by themselves: every `secs` seconds they are whole again and back in
// their places, so the same thing can be tried over and over. men(k): what the k-th round sets; first: ops of the first round alone; again: of every later one
// (room: the moments of one room stand together on the remote, under its name; `name` is what it calls each)
const white = (id, name, look, { room = 'White room', arms = 'all', map = 'dojo', n = 3, secs = 6, first = [], again = [], men, guns }) => { const foes = Array.from({ length: n }, (_, i) => TEAM + i);
  const title = room + ': ' + name.toLowerCase(); return { id, title, name, room, look, scene: { id: 'case-' + id, title, world: { battle: 'tdm', map, team: TEAM, seats: [0], seed: 11, crouch: true, freeHands: true, handgun: true, roll: true, arms, botRespawn: 10, lines: 'endless', sandbox: true, ...(guns ? { guns } : {}) }, tick: S, log: [],
    ops: every(S, secs * S, END, k => [...(k ? [] : [{ op: 'clear', keep: [0, ...foes] }, { op: 'endless' }, ...first]), ...men(k, foes).map((m, i) => ({ op: 'set', id: foes[i], whole: true, puppet: true, vel: [0, 0, 0], spin: [0, 0, 0], face: [0, 0, 1], ...m })), ...(k ? again : [])]) } }; };
const TEAM = 4, you = (at, more = {}) => ({ op: 'set', id: 0, at, face: [0, 0, -1], ...more });

const suit = (id, name, look, o) => white(id, name, look, { room: 'The new suit', ...o });
const float = () => [{ at: [0, 0, -3] }, { at: [-4, 2, -8] }, { at: [4, -2, -8] }];

// a place to move about in: nobody in it but you, every weapon, ropes without end. The room's own row of moves.js says how a body moves there, or `moves` does by its name
const alone = (id, title, look, room, world, me) => ({ ...fight(id, title, look, { battle: 'duel', arms: 'all', diff: 1, ...world }, S, { [S]: [{ op: 'clear', keep: [0] }, { op: 'endless' }, { op: 'set', id: 0, ...me }] }), room });
const play = (id, title, look, more = {}) => alone(id, title, look, 'Playground', { map: 'playground', ...more }, { at: PLAY.stops[0].at, vel: [0, 0, 0], face: PLAY.stops[0].face });
const city = (id, title, look, me) => alone(id, title, look, 'City', { map: 'city', moves: 'weight' }, { face: [0, 0, -1], ...me });
export const CASES = [
  // the chase (2026-12-27): the police are after you
  { ...play('chase', 'Run from the police', 'Stay out of their sight, or they get you.', { moves: 'weight', arms: 'blades', chase: true }), room: 'The chase' },
  // the Playground (2026-12-26): a loop with a place for every move, and the same place without gravity
  play('play-ground', 'The Playground', 'A street, a long wall, an alley, ledges and a roof.', { moves: 'weight' }),
  play('play-space', 'The Playground, no gravity', 'The same place with no gravity.', { gravity: 0 }),
  // the cell (2026-12-27): the guard has had enough, and he does not come alone
  { ...play('chase-cell', 'The cell', 'The guard comes in, and he calls the others.', { moves: 'weight', arms: 'blades', chase: 'beat' }), room: 'The chase' },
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
  // space is the main game (2026-12-22): its fights come first, the forest last. The sword is tried in small rooms, where you are at each other at once
  white('sword-floor', 'Sword, standing', 'Hold the right button to block, then W and click: a stab. Your block is open until the sword is back.', { map: 'cube', secs: 5, first: [you([0, -12.95, 3], { hand: 'blade', vel: [0, 0, 0] })],
    men: () => [{ at: [0, -12.95, 0], hand: 'blade', cmd: { grab: true } }, { at: [-3, -12.95, -1], hand: 'blade', cmd: { grab: true } }, { at: [3, -11.5, -1], hand: 'blade' }] }),
  duel('sword-small', 'Sword duel, small room', 'Right button blocks, the mouse turns the blade. Both hands across the cut hold; anything less is knocked aside.', 'cube'),
  duel('sword-ground', 'Sword duel on the ground', 'Block with both hands, the mouse turns the blade across his cut. N replays; Space there pauses it for a note.', 'lab', { giants: 0 }),
  duel('duel', 'Sword duel in space', 'Your sword and arm look right as you fly, turn and cut, and a cut lands when you are close enough.', 'steel'),
  duel('duel-sphere', 'Sword duel in the glass ball', 'The same sword, with stars to push off and nothing square around you.', 'sphere'),
  fight('army-steel', '40 against 40, Steel Cube', 'It runs smoothly. Grab someone and look around: your own body stays out of the way.', { battle: 0, map: 'steel', diff: 1 }, 10 * S),
  fight('army', '40 against 40', 'It runs smoothly, and the sound stays clear in the middle of the fight.', { battle: 0, map: 'sphere', diff: 1 }, 10 * S),
  fight('team', 'Team fight, 4 against 4', 'Both sides keep their fighters: a frozen bot is back after 20 seconds.', { battle: 'tdm', map: 'sphere', diff: 1, team: 4 }, 8 * S),
  fight('hull', 'The Hull', 'The gun on the tower throws men off the ship. So does the enemy\'s, with you.', { battle: 'tdm', map: 'hull', arms: 'all', diff: 1, team: 4 }, 6 * S),
  duel('dojo-sword', 'Sword duel in the white room', 'The sword you liked, unchanged: the one every room now has.', 'dojo'),
  // one sword for everyone (2026-12-21): the same blade and swing in the forest as in the white room, landing from all eight ways
  duel('forest-sword', 'Sword duel in the forest', 'The same sword as in the white room: one blade, its length and swing, and a cut lands from any of the eight ways.', 'forest'),
  duel('blade-100', 'Knife C: 1 m blade', 'Reach 1.75 m: close to the old sword (1.2 m, 1.95).', 'forest', { blade: 1.0 }),
  white('watch', 'Talk to the watch', 'Hold F5 down and talk, then let go. Keep shooting and moving while you talk.', { secs: 8, first: [you([0, 0, 9], { vel: [0, 0, 0] })], men: () => [{ at: [0, 0, -3] }, { at: [-4, 2, -8] }, { at: [4, -2, -8] }] }),
  white('mg', 'Machine gun', 'A short burst throws a man across the room. The one holding the floor goes too, once he is frozen.', { guns: [{ pos: [5, -14, 11], up: [0, 1, 0] }], secs: 5, first: [you([5, -13, 11.7], { gun: 0 })],
    men: () => [{ at: [1, -8, 0] }, { at: [7, -6, -3] }, { at: [4, -13.45, -3], cmd: { grab: true } }] }),
  white('arms', 'Every weapon', 'Gun, sword, rifle and grenades, on men who only float there. They are back every 8 seconds.', { secs: 8, first: [you([0, 0, 9], { vel: [0, 0, 0] })], men: () => [{ at: [0, 0, -3] }, { at: [-4, 2, -8] }, { at: [4, -2, -8] }] }),
  white('stuck', 'Blade in a body', 'Throw your blade with T. It goes in deep, swings him round when it hits things, and floats on when he is gone.', { arms: 'blades', secs: 16, first: [you([0, 0, 4], { hand: 'blade', vel: [0, 0, 0] })], again: [{ op: 'set', id: 0, hand: 'blade' }],
    men: () => [{ at: [0, 0, -6], spin: [0, 0.8, 0] }, { at: [-5, 2, -9], spin: [0.8, 0, 0] }, { at: [5, -2, -9], spin: [0, -0.8, 0] }] }),
  white('box', 'Get your weapons back', 'Your arms freeze and your weapons float off. After 4 seconds grab one, or go to your box and press F.', { arms: 'grenadier', n: 1, secs: 25, first: [you([0, 0, 6], { vel: [0, 0, 0], ice: 'arms' })], again: [{ op: 'set', id: 0, whole: true, ice: 'arms' }], men: () => [{ at: [0, 0, -9] }] }),
  white('spin', 'Spinning enemies', 'Each one steadies within about 3 seconds. A shot counts for the part you see, even upside down.', { arms: 'guns', n: 4, first: [you([0, 0, 10], { vel: [0, 0, 0] })],
    men: () => [0, 1, 2, 3].map(i => ({ at: [(i - 1.5) * 4, 0, -5 - (i % 2) * 4], spin: [[6, 0, 0], [0, 0, 6], [4, 4, 0], [-4, 0, 4]][i] })) }),
  white('sword', 'Cut as he arrives', 'Click a little early: the cut still lands if he enters the swing. "Missed" shows only when it really missed.', { arms: 'blades', n: 1, secs: 4,
    // from ahead and a little to one side; you are put back in your place with him
    first: [you([0, 0, 8], { hand: 'blade' })], again: [{ op: 'set', id: 0, at: [0, 0, 8], spin: [0, 0, 0] }], men: k => [{ at: [[-1.2, 0, 1.2][k % 3], 0, -12], vel: [[0.6, 0, -0.6][k % 3], 0, 11], hand: 'blade' }] }),
];
export const caseById = id => CASES.find(c => c.id === id) || null;
