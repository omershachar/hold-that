// The test room's moments (mise run try): what the owner plays to judge a change, and what `node tools/try.mjs check` runs by itself. No DOM, no renderer.
// A case is { id, title, look: what should happen, in one plain sentence, scene }. The scene is staged by the rules' own ops (src/sim/scenes.js says how), so what was played replays
// to the same hashes from the scene and the commands alone. `tick` is where the owner takes over: a fight starts in its middle, not at its gates.
// A change adds or rewrites the cases that show it; a case nobody needs any more is deleted.
const S = 60;
const every = (from, step, until, ops) => { const o = {}; for (let t = from, k = 0; t <= until; t += step, k++) o[t] = ops(k); return o; };
const fight = (id, title, look, world, tick) => ({ id, title, look, scene: { id: 'case-' + id, title, world: { seats: [0], seed: 11, sandbox: true, ...world }, tick, ops: {}, log: [] } });
const END = 10 * 60 * S; // a staged moment repeats for ten minutes

export const CASES = [
  fight('army', '40 against 40', 'It runs smoothly, even when you turn fast through the middle of the fight.', { battle: 0, map: 'sphere', diff: 1 }, 10 * S),
  fight('team', 'Team fight, 4 against 4', 'Both sides keep their fighters: a frozen bot is back after 20 seconds.', { battle: 'tdm', map: 'sphere', diff: 1, team: 4 }, 8 * S),
  { id: 'spin', title: 'Spinning enemies', look: 'Each one steadies within about 3 seconds. A shot counts for the part you see, even upside down.',
    scene: { id: 'case-spin', title: 'Spinning enemies', world: { battle: 'tdm', map: 'sphere', team: 4, seats: [0], seed: 11, arms: 'guns', botRespawn: 2, sandbox: true }, tick: S, log: [],
      // four men in a row, thrown round again every six seconds, each a different way
      ops: every(S, 6 * S, END, k => [...(k ? [] : [{ op: 'clear', keep: [0, 4, 5, 6, 7] }, { op: 'set', id: 0, at: [0, 14, 0], face: [0, 0, -1] }, { op: 'endless' }]),
        ...[4, 5, 6, 7].map((id, i) => ({ op: 'set', id, at: [(i - 1.5) * 5, 14, -13 - (i % 2) * 5], vel: [0, 0, 0], puppet: true, face: [0, 0, 1], spin: [[6, 0, 0], [0, 0, 6], [4, 4, 0], [-4, 0, 4]][i] }))]) } },
  { id: 'sword', title: 'Sword: cut as he arrives', look: 'Click a little early: the cut still lands if he enters the swing. "Missed" shows only when it really missed.',
    scene: { id: 'case-sword', title: 'Sword: cut as he arrives', world: { battle: 'duel', map: 'sphere', seats: [0], seed: 11, arms: 'blades', botRespawn: 2, sandbox: true }, tick: S, log: [],
      // he flies at you every five seconds, from ahead and a little to one side
      ops: every(S, 5 * S, END, k => [...(k ? [] : [{ op: 'endless' }]), { op: 'set', id: 0, at: [0, 14, 0], ...(k ? {} : { face: [0, 0, -1] }), hand: 'blade' },
        { op: 'set', id: 1, at: [[-1.2, 0, 1.2][k % 3], 14, -20], vel: [[0.6, 0, -0.6][k % 3], 0, 11], puppet: true, face: [0, 0, 1], hand: 'blade' }]) } },
  fight('duel', 'Sword duel against a bot', 'Cuts land when you are close enough, and two cuts that meet clash.', { battle: 'duel', map: 'steel', arms: 'blades', diff: 1 }, S),
  fight('hull', 'The Hull, with the machine gun', 'Being hit throws you round, and you can fight again in a few seconds.', { battle: 'tdm', map: 'hull', arms: 'all', diff: 1, team: 4 }, 6 * S),
  fight('forest', 'Forest duel', 'Nothing changed on purpose here. Say so if it feels different.', { battle: 'duel', map: 'forest', diff: 1 }, S),
];
export const caseById = id => CASES.find(c => c.id === id) || null;
