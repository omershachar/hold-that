// Drill definitions and star layouts. Pure data plus a seeded layout generator.
import { mulberry } from './constants.js';

export const OUR_ARMY = { name: 'Kestrel Army', short: 'Kestrel', color: 0x4f9fd8 };
// the side-1 army when it is commanded by people (versus)
export const RIVAL_ARMY = { name: 'Condor Army', short: 'Condor', color: 0xc8431f };

export const DIFF = [
  { name: 'Launchie', enemyAcc: 0.8, enemyReact: 1.35, ourAcc: 1.15 },
  { name: 'Soldier', enemyAcc: 1, enemyReact: 1, ourAcc: 1 },
  { name: 'Commander', enemyAcc: 1.25, enemyReact: 0.8, ourAcc: 0.85 },
];

export const BATTLES = [
  {
    name: 'Standard Army', eyebrow: 'Drill 1 of 3 · both gates open together', intro: 'Condor Army is in the room',
    enemies: [{ name: 'Condor Army', color: 0xc8431f, accuracy: 0.6, reaction: 0.8, preset: 'gate', doctrine: 'line' }],
    stars: 'balanced', seed: 11,
    text: 'Condor Army comes through its gate the moment you come through yours. They fight the way the manual says: in a line, upright, with the far wall as their floor. Their torsos are wide open.',
    tip: 'Press R so the enemy gate is down, tuck with C and come at them feet first. Order a toon to hold a star (X) and they will shoot from cover.',
  },
  {
    name: 'They Were Here First', eyebrow: 'Drill 2 of 3 · the enemy was let in early', intro: 'Hornet Army owns the stars',
    enemies: [{ name: 'Hornet Army', color: 0xd9a21b, accuracy: 0.52, reaction: 1.0, preset: 'setup', doctrine: 'cover' }],
    stars: 'forward', seed: 23,
    text: 'The teachers opened Hornet\'s gate ten minutes before yours. They own every star in the middle of the room and are already waiting behind them, feet toward you. A straight attack dies in the open.',
    tip: 'Their commander chases what it sees. Send one toon loud around a flank (B), and when their guards leave the gate, rush it with another (G). Four corners, then one through.',
  },
  {
    name: 'Two Armies', eyebrow: 'Drill 3 of 3 · eighty against forty', intro: 'Lynx and Raptor, both at once',
    enemies: [{ name: 'Lynx Army', color: 0x8c66d6, accuracy: 0.38, reaction: 1.0, preset: 'setup', doctrine: 'cover' }, { name: 'Raptor Army', color: 0xd13a6c, accuracy: 0.36, reaction: 1.1, preset: 'gate', doctrine: 'line' }],
    stars: 'wall', seed: 37,
    text: 'Two armies at once, which the rules never forbade. Lynx holds the star wall in the centre; Raptor pours in behind them. You cannot freeze eighty soldiers. You do not have to. The battle is over when five of yours are at their gate.',
    tip: 'Freeze your own legs (F) to become a drifting shield and gun platform. Spend a toon as a screen, send the rest straight to the gate and ignore everything else.',
  },
];

export const TRAINING = { name: 'Launch Room', eyebrow: 'Training · no enemy, five dummies', intro: 'Learn to move before you learn to fight', enemies: [{ name: 'Dummies', color: 0xa8865a, accuracy: 0, reaction: 9, preset: 'dummy', doctrine: 'cover' }], stars: 'training', seed: 3 };

// versus: two human-commanded armies, a mirrored star field, no AI commander on either side
export const VERSUS = { name: 'Mirror Room', eyebrow: 'Versus · army against army', intro: 'Kestrel and Condor, both led by people', stars: 'balanced', seed: 51, versus: true, enemies: [],
  text: 'Two armies, both led by players. The star field is mirrored through the centre, so neither gate has the better approach. Every soldier nobody pilots fights for the toon orders their side gives.',
  tip: 'Whoever holds the middle stars sees the most of the room. Whoever ignores the middle and works the gate rule may not need to.' };

export const battleDef = b => b === 'train' ? TRAINING : b === 'versus' ? VERSUS : BATTLES[b] || BATTLES[0];

export function starLayout(kind, seed) {
  const r = mulberry(seed); const out = []; const add = (x, y, z, s, sy, sz) => out.push([x, y, z, s, sy || s, sz || s]);
  if (kind === 'balanced') {
    for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * 70, y = (r() - 0.5) * 70, z = -18 + (r() - 0.5) * 40, s = 5 + r() * 6; add(x, y, z, s, s * (0.7 + r() * 0.6), s); add(-x, -y, -z, s, s * (0.7 + r() * 0.6), s); }
    add(0, 0, 0, 10, 10, 8);
  } else if (kind === 'forward') {
    for (let i = 0; i < 5; i++) { const x = (r() - 0.5) * 72, y = (r() - 0.5) * 72, z = 10 + r() * 28, s = 5 + r() * 6; add(x, y, z, s, s * (0.8 + r() * 0.5), s); }
    for (let i = 0; i < 4; i++) { const x = (r() - 0.5) * 70, y = (r() - 0.5) * 70, z = -12 + r() * 24, s = 6 + r() * 6; add(x, y, z, s, s, s); }
    add(0, -14, 24, 9, 7, 9); add(0, 16, -34, 8, 8, 8); add(-26, 0, -42, 7, 10, 7); add(26, 4, -40, 7, 9, 7);
  } else if (kind === 'training') {
    add(0, -8, 40, 8, 6, 8); add(14, 6, 26, 7, 7, 7); add(-12, 10, 8, 8, 8, 8); add(0, -4, -20, 10, 8, 8); add(18, -16, -40, 7, 7, 7); add(-20, 14, -44, 7, 7, 7);
  } else {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { if ((i + j) % 3 === 1) continue; add(-33 + i * 22 + (r() - 0.5) * 6, -22 + j * 22 + (r() - 0.5) * 6, -6 + (r() - 0.5) * 10, 7 + r() * 4, 7 + r() * 4, 6 + r() * 3); }
    add(0, 0, -34, 12, 8, 6); add(-28, 24, -38, 7, 7, 7); add(30, -26, -36, 7, 7, 7); add(-24, -30, 26, 8, 8, 8); add(26, 30, 24, 8, 8, 8); add(0, 34, 12, 6, 6, 6);
  }
  return out;
}
