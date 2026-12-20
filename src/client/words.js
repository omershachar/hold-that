// The words the game builds in code, in one table keyed by the screen they are on. An entry is a string, a function of
// what it needs to know (a), or, when it names a key or a control, { key, pad, touch }: what a keyboard, a pad and a
// phone each read. Nothing here rewrites a sentence written for another device: each form is written out.
// Key names come from the live key map (keys.js), so a rebind reaches every sentence; what cannot be rebound is in FIXED.
// No DOM and no renderer in this file: node --test loads it (test/words.test.mjs).
// Not here: the briefings in src/sim/battles.js (the MCP server reads them too; only the tips that name a key have their
// forms here), the long line of an action in keys.js (its tooltip in Settings > Keys), and the static markup of index.html.
import { KEY, keyName, kbd, kbdMove, padName, touchName, input } from './keys.js';

export const form = () => input.pad ? 'pad' : input.touch ? 'touch' : 'key';
// say(entry, a, as): the entry in the form in hand, or in the form named
export const say = (e, a = {}, as = form()) => { const v = e && typeof e === 'object' ? e[as] : e; return typeof v === 'function' ? v(a) : v; };
// the mouse and Esc: on no key map, so named once, here
export const FIXED = { fire: 'LMB', blade: 'RMB', scope: 'hold RMB', look: 'Mouse', pause: 'Esc', watch: 'hold the wheel', tell: 'F5', netstat: 'Shift+N' };
const key = id => keyName(KEY[id]), chip = t => `<kbd>${t}</kbd>`, wasd = () => ['forward', 'left', 'back', 'right'].map(key).join('');
// the squads' keys as one cap, the first squad's to the one for all of them (5–0 until somebody moves them), and the weapons' numbers the same way
export const squadKeys = () => `${key('squad1')}–${key('squadAll')}`;
const slotKeys = () => `${key('slot1')}–${key('slot4')}`;
// one sentence for all three, whose chips (kbd, kbdMove) already name the device in hand
const all = f => ({ key: f, pad: f, touch: f });
// counting in words: once, twice, 3 times; one giant, two giants
export const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
const giants = n => n === 1 ? 'giant' : 'giants';
// what the hunt's and the downs' lines read when they are not told (a test reads every entry with nothing in hand)
const hunt0 = a => ({ left: 0, dead: 0, eaten: 0, cut: 12, time: '0:00', ...a }), downs0 = a => ({ a: 0, b: 0, to: 0, respawn: 5, gates: true, ...a });
// what cuts: the trigger with the blade in hand, the blade's own button otherwise
const cutKey = a => a.bladeOut ? FIXED.fire : FIXED.blade, cutPad = a => kbd(a.bladeOut ? 'fire' : 'blade');
const cutTouch = a => a.noCut ? '' : a.claws ? ` · tap ${chip('Claw')}` : a.bladeOut ? ` · tap ${chip('Cut')}` : a.blade ? ` · ${chip(touchName('blade'))} cut` : '';

// three steps of the tutorial whose forms differ by one name only: b is that name
const guardSay = b => `Hold ${b} to raise the blade and block.`;
const cutRopeSay = b => `Fire a rope, look along it and ${b} to cut it.`;
const gateSay = b => `Fly through the enemy gate. Frozen, ${b} jumps you to a squadmate.`;

// Modes: "3 bots", "1 bot"; and who is against whom, from how many are on each side
const botsLine = n => `${n} ${n === 1 ? 'bot' : 'bots'}`;
const aSide = a => { const o = a.ours ?? 4, t = a.theirs ?? o; return o === t ? `${o} a side` : `${o} against ${t}`; };
const sidesLine = a => { const o = a.ours ?? 6, t = a.theirs ?? 6; return `${o > 1 ? `You and ${botsLine(o - 1)}` : 'You'} against ${t === 1 ? 'one bot' : t}`; };

export const WORDS = {
  // Headings and buttons: the small line above (eyebrow), the heading, and what each button is called on that screen.
  // index.html names the entry (data-w="pause.resume") and carries the same words, for the moment before main.js fills it in. One action has one name on every screen:
  // Start, Back, Main menu, Play again, Resume, Leave room. "Back to the room" and "Back to Multiplayer" say where they go, which is not where Play again goes
  // name: the game's name, in the two words the wordmark colours apart; joined by a space, it is the page's title. This is the one place it is written for the game's own screens
  title: { name: ['Hold', 'That'], play: 'Play', modes: 'Modes', mode: 'Mode', map: 'Map', prev: 'Previous', next: 'Next', multiplayer: 'Multiplayer', sandbox: 'Sandbox', sandboxLine: 'Alone in a small cube with every weapon, to try the keys', training: 'Training', first: 'First flight', tutorial: 'Full training', practice: 'Practice', sword: 'Sword duel', swordLine: 'One against one in the Dojo, blades only', help: 'Help', lab: 'Bot Lab', board: 'Board', settings: 'Settings', dress: 'Dressing room', suit: 'Suit', teaser: 'Teaser',
    // the sub-lines under Training's and Extras' items: what each one starts, in a few words
    firstLine: 'Five short steps: look, push off, catch, shoot, the gate', tutorialLine: 'Every move, one lesson at a time', practiceLine: 'Free practice: shoot, kick and hold the balls',
    extras: 'Extras', about: 'About us', labLine: 'Watch the bots think, and jump into one', hagayLine: "Hagai's idea for leading a whole army",
    // the strip under the menu: whose game it is first, then the Credits page
    by: 'Made by', credits: 'Credits' },
  // the Credits page (credits.js): the contributors first, each a row with a picture (pic: a file in public/; none: the initial), the owner the first of them; then what the game is built with. Names are as their people write them
  credits: {
    eyebrow: 'Thank you', heading: 'Credits', owner: 'Omer Shachar', ownerRole: 'Designed and built the game',
    people: 'Contributors', made: 'Built with', source: 'The code is on GitHub', sourceWhere: 'github.com/omershachar/hold-that', licence: 'Hold That is free software under the MIT licence.', licences: 'Read the licence', back: 'Back',
    rows: [
      { who: 'Omer Shachar', what: 'Designed and built the game', pic: 'people/omer.png', href: 'https://github.com/omershachar' },
      { who: 'Hagai', what: 'The command system: leading a squad, then a whole army' },
      { who: 'Hillel', what: 'Gameplay and feel: how a body moves, pushes and catches in the physics' },
      { who: 'Everyone who played', what: 'Every bug, idea and note sent with Tell us and the Board' },
    ],
    // lic: its text in public/licenses/, which every build carries
    built: [
      { who: 'three.js', what: 'Everything drawn · MIT', lic: 'three' },
      { who: 'Quaternius', what: 'Sci-Fi Essentials Kit: the rifles, grenade and mine · CC0', lic: 'guns' },
      { who: 'Project A2B', what: 'Low-Poly 3D Gun Pack: how a weapon is drawn and kicks · MIT', lic: 'gun-moves' },
      { who: 'Kenney', what: 'Particle Pack: sparks and smoke · CC0', lic: 'particles' },
      { who: 'Kay Lousberg', what: 'Space Base Bits: the shape of the Cargo Bay · CC0' },
      { who: 'Big Shoulders Display, IBM Plex Mono', what: 'The type · SIL Open Font License', lic: 'big-shoulders-display' },
      { who: "Alpha Cephei, Ciaran O'Reilly, Lichess", what: 'Vosk: voice orders · Apache 2.0', lic: 'vosk' },
      { who: 'Piper and LibriTTS-R', what: "The teaser's radio voices · CC BY 4.0", lic: 'teaser' },
      { who: 'ws, Electron', what: 'The server and the desktop app · MIT' },
    ],
  },
  // a teaser in the menu (teaser.js): its one line, and the close button's name for a screen reader
  teaser: { line: 'It has been spotted.', close: 'Close' },
  // the sandbox (sbxroom.js, sbxui.js): all pictures. The only words: the one a key says while it is held (short), the three setups' names under their small keyboards, and a draft's one word under its switch (a draft's row in sbxdrafts.js)
  sbx: {
    short: { forward: 'Fwd', back: 'Back', left: 'Left', right: 'Right', push: 'Push', grab: 'Grab', tuck: 'Tuck', lineL: 'Rope L', lineR: 'Rope R', setdown: 'Level', rollL: 'Roll L', rollR: 'Roll R', stow: 'Hands', use: 'Use', slot1: 'Gun', slot2: 'Blade', slot3: 'M24', slot4: 'Nades',
      reload: 'Reload', last: 'Last', nade: 'Nade', lay: 'Mine', detonate: 'Boom', throw: 'Throw', style: 'Style', follow: 'Follow', hold: 'Hold', gate: 'Rush', spread: 'Spread', lock: 'Lock', talk: 'Talk', squad1: 'Sq 1', squad2: 'Sq 2', squad3: 'Sq 3', squad4: 'Sq 4', squad5: 'Sq 5', squadAll: 'Sq all',
      ghost: 'Ghost', help: 'Keys', map: 'Map', mapRange: 'Reach', mute: 'Mute', tune: 'Tune', restart: 'Again', orders: 'Orders', fire: 'Fire', blade: 'Blade', watch: 'Watch', holo: 'Holo', wheel: 'Weapon', hands: 'Hands', brace: 'Brace' },
    setups: { today: 'Today', standard: 'Standard', mine: 'Yours' },
    drafts: { grabuse: 'Shift', hands: 'Hands', ropes: 'Ropes', wheel: 'Wheel', mines: 'Mines', brace: 'Brace', crouch: 'Crouch', uprightuse: 'Upright', capstalk: 'Caps', holo: 'Holo' },
  },
  dress: { heading: 'Dressing room', ours: 'Yours', theirs: 'Theirs', army: 'Army', squad: 'Squad', man: 'Soldier', me: 'You', head: 'Head', torso: 'Body', pack: 'Pack', limbs: 'Limbs', color: 'Army colour', second: 'Suit', accent: 'Accent', bulk: 'Build', big: 'Head size', mix: 'Mix', reset: 'Reset', done: 'Done', prev: 'Before', next: 'Next', any: 'Any colour' },
  // Modes: the one screen a single-player battle is set up on: a card a mode, a card a room, and the few choices left, with Start always live.
  // A fight's name is the rules' own (MODES); the two cards the rules have no one name for are named here. Every number in a line comes from the rules' tables (setupscreen.js, chooser.js)
  modes: {
    heading: 'Modes', start: 'Start', back: 'Back',
    room: 'Map', side: 'Your side', arms: 'Arms', bots: 'Bots', ropes: 'Ropes', teams: 'Teams',
    // how long a frozen bot's body stays in the room (the duel and the team fights): a choice's name from its seconds (a.s; none: the mode's own), and the line under the row
    bodies: 'Bodies stay', bodiesOpts: a => `${a.s ?? a.normal ?? 60} s`, nades: 'Grenades', nadesOpts: a => a.on ? 'On' : 'Off', mines: 'Mines', minesOpts: a => a.on ? 'On' : 'Off', mags: 'Magazines', magsOpts: a => a.n ? `${a.n}` : 'Endless', magsNote: 'How many each gun starts with, the one in it too, and the most you can carry. The M24 gets two of five rounds.', bodiesNote: 'Frozen bots float this long. Grab one as a shield, or for its weapons.',
    names: { army: 'Armies', hull: 'The Hull', command: 'Command Range' },
    // a card's one line: what you do and how many a side. a: ours and theirs (how many), scoreTo, waves
    cards: {
      army: a => `Two armies, ${a.ours ?? 40} a side. Freeze them all or take their gate.`,
      duel: a => `One against one. First to ${a.scoreTo ?? 5}.`,
      tdm: a => `${aSide(a)}. First to ${a.scoreTo ?? 30} freezes.`,
      ctf: a => `${aSide(a)}. Bring their flag home.`,
      comet: a => `${aSide(a)}. Throw the comet through their rings.`,
      survival: a => `${a.ours ?? 4} hold the fort. ${a.waves ?? 10} waves.`,
      hull: a => `${aSide(a)} on a ship, with a machine gun.`,
      command: a => `Your ${a.ours ?? 40} and targets that never fight. Practise your orders.`,
    },
    // the title's line under Play: what one press starts. a: name (the card's), ours and theirs where the card is sized
    play: a => `${a.name ?? ''}${a.ours ? ` · ${a.ours} against ${a.theirs ?? a.ours}` : ''}`,
    // the sides as figures: whose row it is, the Drift's row (it has no size: it comes in waves), and what minus and plus are called
    yours: 'Yours', theirs: 'Theirs', waves: a => `${a.waves ?? 10} waves`, fewer: a => `One fewer: ${a.who ?? 'yours'}`, more1: a => `One more: ${a.who ?? 'yours'}`,
    // what Start starts, in one line: who against whom, and how it is won. a: ours and theirs (how many), foes (their armies' names), scoreTo, waves, bots (Easy, Even, Hard), side
    line: {
      army: a => `${a.ours ?? 40} against ${a.theirs ?? 40}. Freeze them all or take their gate. ${a.bots ?? 'Even'} bots.`,
      duel: a => `${sidesLine(a)}. First to ${a.scoreTo ?? 5}. ${a.bots ?? 'Even'} bots.`,
      tdm: a => `${sidesLine(a)}. First to ${a.scoreTo ?? 30} freezes. ${a.bots ?? 'Even'} bots.`,
      ctf: a => `${sidesLine(a)}. Bring their flag home ${times(a.scoreTo ?? 3)}. ${a.bots ?? 'Even'} bots.`,
      comet: a => `${sidesLine(a)}. First to ${a.scoreTo ?? 100} points: ${a.ring ?? 10} a ring, ${a.fly ?? 30} the firefly. ${a.bots ?? 'Even'} bots.`,
      survival: a => a.side === 1 ? `You are the Drift. Claws, no gun, and you come back. ${a.bots ?? 'Even'} bots.`
        : `${(a.ours ?? 4) > 1 ? `You and ${botsLine((a.ours ?? 4) - 1)}` : 'You alone'} against ${a.waves ?? 10} waves. ${a.bots ?? 'Even'} bots.`,
      hull: a => `${sidesLine(a)} on a ship. First to ${a.scoreTo ?? 30} freezes. ${a.bots ?? 'Even'} bots.`,
      command: a => `Your army of ${a.ours ?? 40} and ${a.theirs ?? 6} still targets. No end.`,
    },
    // a room's card: its size, and the line under the row for the one that is picked
    size: a => `${a.gates ?? 120} m${a.stars ? ` · ${a.stars} stars` : ''}`,
    rooms: { steel: 'Flat walls and boxes.', sphere: 'A glass ball. Both gates in sight.', deep: 'A wall of stars in the middle.', hull: 'A ship\'s deck, with a machine gun.',
      'cargo-bay': 'Rows of stacked containers. Aisles, corners and gaps.', reactor: 'Two tubes, one inside the other. The windows do not line up.', 'asteroid-field': 'Big rocks, no straight line anywhere.',
      skyline: 'Streets between towers, from the floor and from the roof.', canyon: 'A deep cut with bridges. A tunnel through each cliff.', hive: 'Small cells with a hole in every wall. Close and fast.', wheel: 'A hub, a rim and spokes. Run round and arrive behind them.', colonnade: 'Rows of pillars and one wide aisle.', wreck: 'A ship broken in two. Fight inside it or climb round it.' },
    roomFixed: 'This one is fought on the Hull. Pick another room for a team fight there.', armsFixed: 'The Hull is fought with mixed arms.',
    // under Arms when it is Mixed: nobody picks, the player neither
    mixed: 'Everyone gets a random weapon.',
    // under Arms when it is All weapons: how one gets into your hand
    allNote: { key: () => `${chip(slotKeys())} pick one · ${chip(key('last'))} last one`, pad: () => `${chip(padName('last'))} last weapon`, touch: 'The weapon button swaps' },
    facts: {
      gun: a => `Gun: a shot every ${a.n ?? 0} s`, m24: a => `M24: a shot every ${a.n ?? 0} s, dead straight when braced`, blade: a => `Blade: a cut every ${a.n ?? 0} s`, grenade: a => `${a.n ?? 0} grenades, a ${a.m ?? 0} s fuse`,
      own: () => 'Every soldier carries their own', deal: a => `The bots are issued: ${(a.n || []).join(', ')}`, swap: a => `A new pick is in your hands within ${a.n ?? 0} s of a suit`,
    },
  },
  // the board everybody shares (board.js). why: what stopped a change, by the server's word for it
  board: { heading: 'Board', name: 'Your name', back: 'Back', bare: 'Nothing here yet. Press a plus.', areas: { draft: 'Drafts', todo: 'To do', doing: 'Doing', done: 'Done' }, addTo: ({ area = '' } = {}) => `A new note in ${area}`, save: 'Keep', cancel: 'Cancel', away: 'Put away', gone: 'Put away.', undo: 'Bring it back', nobody: 'Somebody', live: 'Live', history: 'History', link: 'link', today: 'today', days: ({ n = 0 } = {}) => `${n} d`, parts: { board: 'Board', watch: 'Watch', tell: 'Tell us', bots: 'Bots', rooms: 'Rooms', ghost: 'Ghost', lab: 'Bot Lab', touch: 'Phone and pad', arms: 'Arms', look: 'Look', menu: 'Menus', friends: 'Friends' }, say: 'Answer', says: ({ n = 0 } = {}) => n === 1 ? '1 answer' : `${n} answers`,
    voiceNote: 'Voice note', voice: { record: 'Say it', stop: 'Stop', discard: 'Discard', send: 'Send', pause: 'Pause', play: ({ s = '' } = {}) => `Play, ${s}`, asking: 'Allow the microphone to go on.', none: 'This browser cannot record here. Type it instead.', blocked: 'The microphone is blocked. Allow it for this page, or type it instead.', nomic: 'No microphone found. Type it instead.', empty: 'Nothing was recorded. Try again, or type it.', big: 'That recording is too long. Keep it under a minute.', sending: 'Sending…', often: 'Too many recordings. Wait a few minutes.', lost: 'No connection. The recording was not sent.' },
    newLane: 'A new column', laneName: 'Name of the column', laneAdd: 'Add', unlane: ({ area = '' } = {}) => `Take ${area} away`, zoomIn: 'Closer', zoomOut: 'Farther', fit: 'Fit all', real: 'Full size',
    why: { full: 'The board is full. Put something away first.', lanes: 'There are enough new columns. Take an empty one away first.', same: 'There is a column with that name.', busy: 'Move its notes out first.', lane: 'That column was taken away.', gone: 'Somebody put that note away.', changed: 'Somebody changed this note while you wrote. Close it again to use yours.', often: 'Too many changes. Wait a few minutes.', lost: 'No connection. It was not kept.' } },
  news: { open: 'What\'s new', eyebrow: 'The latest versions', heading: 'What\'s new', back: 'Back' },
  // the desktop app only, beside the version on the title: a newer version that is out, the button that fetches it (again: after a fetch that failed), the fetch as it runs, and the version fetched. On a Mac it is only named
  update: {
    ready: ({ version }) => `Version ${version} is ready. It installs when you close the game.`, out: ({ version }) => `Version ${version} is out.`, button: 'Update', again: 'Try again',
    fetching: ({ version, percent }) => percent == null ? `Fetching version ${version}.` : `Fetching version ${version}: ${percent}%`, failed: ({ version }) => `Version ${version} was not fetched.`,
  },
  // the key card (Help): a small see-through window of keys over the battle. Its rows are KEYCARD, below the table. more: where the how and why is taught; shut: what closes it in a battle
  help: { heading: 'Keys', back: 'Back', more: 'Training shows you how.',
    shut: { key: () => `${chip(key('help'))} or ${chip(FIXED.pause)} closes`, pad: () => `${chip(padName('help'))} closes`, touch: '' } },
  // the giants' screen (the title's Giants, field.js): the rooms with gravity, single player. a for a room: n (giants); for a fight: team, scoreTo, minutes
  giants: {
    button: 'Giants', heading: 'Giants', start: 'Start', keep: 'Keep fighting', back: 'Back', change: 'Change the hunt',
    where: 'Where', what: 'Fight', fury: 'The giants', bots: 'The bots',
    maps: {
      forest: { name: 'Forest', short: a => `Small and close. ${a.n === 0 ? 'No giants' : `${a.n ?? 5} giants`}.`, line: a => `A square wood of tall trunks and boughs, close and quick. ${a.n === 0 ? 'No giants' : `${a.n ?? 5} giants`}.` },
      wilds: { name: 'Wilds', short: a => `Hills round a walled town. ${a.n === 0 ? 'No giants' : `${a.n ?? 16} giants`}.`, line: a => `A kilometre of hills, rivers and woods round a walled town. ${a.n === 0 ? 'No giants' : `${a.n ?? 16} giants outside the wall`}.` },
      deepwood: { name: 'Deepwood', short: a => `Two kilometres of old trees. ${a.n === 0 ? 'No giants' : `${a.n ?? 30} giants`}.`, line: a => `Two kilometres of old forest, trees 150 m tall and no town. ${a.n === 0 ? 'No giants' : `${a.n ?? 30} giants`}.` },
    },
    modes: {
      alone: { name: 'Alone', line: a => `You alone against every giant. ${a.minutes ?? 8} minutes.` },
      hunt: { name: 'Hunt the giants', line: a => `You and ${(a.team ?? 4) - 1} bots against every giant. ${a.minutes ?? 8} minutes.` },
      duel: { name: 'Duel', line: a => `You against one bot. First to ${a.scoreTo ?? 5}. ${a.giants === false ? 'No giants.' : 'Giants too.'}` },
      tdm: { name: 'Team fight', line: a => `${a.team ?? 4} against ${a.team ?? 4}. First to ${a.scoreTo ?? 30}. ${a.giants === false ? 'No giants.' : 'Giants too.'}` },
    },
    // the fury row's fourth choice (the duel and the team fight only), the line under it when it is picked, and why a hunt cannot have it
    furies: ['Calm', 'Hungry', 'Nightmare'], none: 'No giants', noneShort: 'Just the bots and you.', furyLines: ['They walk, swat and grab.', 'They run, and they eat.', 'Faster and hungrier.'],
    noneHunt: 'A hunt needs giants.', levels: ['Easy', 'Even', 'Hard'],
    best: a => `Best here: ${a.rank ?? ''} · ${a.score ?? 0}`,
  },
  mp: { eyebrow: 'Shared room', heading: 'Multiplayer', back: 'Back', disconnect: 'Back', start: 'Start', leave: 'Leave room', swingOn: 'Real swing: on', noRopes: 'no ropes', endlessRopes: 'endless ropes', copyLink: 'Copy link', linkCopied: 'Link copied', share: 'Come and play with me', joining: a => `Joining room ${a.code ?? ''}…`, lost: 'Connection lost, trying again…', roomGone: 'That room has closed or the code is wrong.', lostEnd: 'Lost the connection to the room.' },
  // the network readout of an online battle (Shift+N, netstat.js): what this page sees of its connection, the last 2 s. Before the slash the mean, after it the worst
  netstat: { head: 'Network', wait: 'measuring…', rows: m => [['Ping', `${m.rtt} ms`], ['Jitter', `${m.jit} ms`], ['Snapshots', `${m.gap} / ${m.gapMax} ms`], ['Picture jump', `${m.corr.toFixed(2)} / ${m.corrMax.toFixed(2)} m`], ['Frames', `${m.fps} a second`], ['Commands', `${m.hz} a second`]] },
  // modes: after the training, on to the Modes screen; coop: an army battle in a shared room, by its number (a: n); against: a team fight's sides, yours first (a: ours, theirs)
  end: { modes: 'Modes', army: 'Armies', coop: a => `Co-op ${a.n ?? 1}`, against: a => `${a.ours ?? 4} against ${a.theirs ?? 4}`, again: 'Play again', againArena: 'Play again', toRoom: 'Back to the room', toMp: 'Back to Multiplayer', menu: 'Main menu' },
  // the last freeze of a battle, shown again as it ends (lastkill.js), and the clip of it. tag: over the caption, `final` when that freeze ended the battle; line: who did it to whom
  // (a: by, who, full; by is empty when nobody did); with: what did it, by lastkill.js's names; grav: the same in a room with gravity, where nothing freezes. skip: the way out.
  // watch: the end screen's button when the replay was not shown; again: when it was. save, share: the clip, and the phone's share sheet once the file is made
  // the debrief under the verdict (debrief.js): the tiles' names, in a room with gravity where nobody freezes too (grav); usual: under a number, the player's own mean in battles of the
  // kind; first: under it when there is none yet; time: the line of the battle, its marks (a: t, weapon); kept: what is kept and where
  debrief: { kills: 'Freezes', outs: 'Times out', acc: 'Accuracy', head: 'Head hits', knife: 'Blade hits', gravKills: 'Put down', gravOuts: 'Times down',
    usual: a => `usual ${a.v ?? 0}`, first: 'no usual yet', best: 'your best', time: 'The battle', killMark: a => `${a.t ?? '0:00'} · you got one${a.weapon ? ` · ${a.weapon}` : ''}`, outMark: a => `${a.t ?? '0:00'} · you were out${a.weapon ? ` · ${a.weapon}` : ''}`,
    kept: a => a.n > 1 ? `Compared with your last ${a.n} battles of this kind, kept on this device.` : a.n === 1 ? 'Compared with your last battle of this kind, kept on this device.' : 'Kept on this device, for the next one.', more: 'All numbers' },
  replay: {
    tag: { final: 'Final freeze', last: 'Last freeze' }, line: a => !a.by ? `${a.who} ${a.full ? 'frozen' : 'disabled'}` : `${a.by} ${a.full ? 'froze' : 'disabled'} ${a.who}`,
    grav: { tag: { final: 'Final blow', last: 'Last blow' }, line: a => !a.by ? `${a.who} went down` : `${a.by} put ${a.who} down`, watch: 'Watch the last blow' },
    with: { gun: 'Flash gun', m24: 'M24', mg: 'Machine gun', blade: 'Blade', thrown: 'Thrown blade', grenade: 'Grenade', back: 'Their own shot, sent back' },
    skip: { key: 'Any key: skip', pad: 'Any button: skip', touch: 'Tap: skip' },
    watch: 'Watch the last freeze', again: 'Watch again', save: 'Save the clip', saving: 'Making the clip', share: 'Share the clip', saved: 'Clip saved', cut: 'No clip. The game left the screen', failed: 'No clip. This browser cannot record',
    local: 'Made on this device. Nothing is uploaded.',
  },
  // the button's name and, after the colon, how it stands now: a press changes it
  sound: { on: 'Sound: on', off: 'Sound: off' },
  intro: {
    skip: { key: 'Click to skip', pad: () => `${padName('push')} to skip`, touch: 'Tap to skip' },
  },
  // the tips of src/sim/battles.js that name a key, by drill number or arena mode. The keyboard form reads the same as the
  // sim's own with the keys nobody has moved (the test holds the two together). A pad reads its own buttons
  brief: {
    tips: {
      0: { key: () => `Tuck with ${key('tuck')} and come at them feet first: your legs take the hits. Order a squad to hold a star (${key('hold')}) and they will shoot from cover.`,
        pad: () => `Tuck with ${padName('tuck')} and come at them feet first: your legs take the hits. Order a squad to hold a star (${padName('hold')}) and they will shoot from cover.`,
        touch: () => `Tap ${touchName('tuck')} and come at them feet first: your legs take the hits. Order a squad to hold a star (Orders) and they will shoot from cover.` },
      1: { key: () => `Their commander chases what it sees. Send one squad loud around a flank (${key('spread')}), and when their guards leave the gate, rush it with another (${key('gate')}). Four corners, then one through.`,
        pad: () => `Their commander chases what it sees. Send one squad loud around a flank (${padName('spread')}), and when their guards leave the gate, rush it with another (${padName('gate')}). Four corners, then one through.`,
        touch: 'Their commander chases what it sees. Send one squad loud around a flank (Orders), and when their guards leave the gate, rush it with another (Orders). Four corners, then one through.' },
      command: { key: () => `Look at a star and press ${key('hold')}: your squad goes there and holds it. ${key('follow')} calls them back to you.`,
        pad: () => `Look at a star and press ${padName('hold')}: your squad goes there and holds it. ${padName('follow')} calls them back to you.`,
        touch: 'Look at a star and give an order (Orders): your squad goes there and holds it.' },
      tdm: { key: () => `A frozen body is cover you can carry: drift into one, hold ${key('grab')}, and it drifts with you. Push off it to send it one way and yourself the other.`,
        pad: () => `A frozen body is cover you can carry: drift into one, hold ${padName('grab')}, and it drifts with you. Push off it to send it one way and yourself the other.`,
        touch: () => `A frozen body is cover you can carry: drift into one, hold ${touchName('grab')}, and it drifts with you. Push off it to send it one way and yourself the other.` },
      ctf: { key: 'Throw the flag to a teammate further down the room (the blade key while carrying). Touch your own dropped flag to send it home.',
        pad: () => `Throw the flag to a teammate further down the room (${padName('blade')} while carrying). Touch your own dropped flag to send it home.`,
        touch: 'Throw the flag to a teammate further down the room (hold the Flag button while carrying). Touch your own dropped flag to send it home.' },
      comet: { key: () => `Touch the comet to take it. ${FIXED.fire} or ${FIXED.blade} throws it: from in front of their ring, close, and aim through the middle. A frozen carrier lets it go.`,
        pad: () => `Touch the comet to take it. ${padName('fire')} or ${padName('blade')} throws it: from in front of their ring, close, and aim through the middle. A frozen carrier lets it go.`,
        touch: 'Touch the comet to take it. Fire throws it: from in front of their ring, close, and aim through the middle. A frozen carrier lets it go.' },
      survival: { key: () => `A head or torso hit shatters a Drifter. Brutes take two. Hold ${key('grab')} next to a frozen teammate for a second and a half to thaw them; everyone thaws between waves.`,
        pad: () => `A head or torso hit shatters a Drifter. Brutes take two. Hold ${padName('grab')} next to a frozen teammate for a second and a half to thaw them; everyone thaws between waves.`,
        touch: () => `A head or torso hit shatters a Drifter. Brutes take two. Hold ${touchName('grab')} next to a frozen teammate for a second and a half to thaw them; everyone thaws between waves.` },
    },
  },
  // the notes under three settings. A desktop reads the keyboard's whatever is in hand, as it always has
  settings: {
    eyebrow: 'Suit fitting', heading: 'Settings', back: 'Back',
    autoCatch: { key: () => `Off: hold ${key('grab')} to catch, fast arrivals ricochet`, pad: () => `Off: hold ${padName('grab')} to catch, fast arrivals ricochet`, touch: () => `Off: hold ${touchName('grab')} to catch, fast arrivals ricochet` },
    trim: { key: () => `In the air ${wasd()} steers a little. Off: a flight is a straight line, by the book`, pad: () => `In the air ${padName('forward').replace(' ↑', '')} steers a little. Off: a flight is a straight line, by the book`, touch: () => `In the air the ${touchName('forward').replace(' ↑', '')} steers a little. Off: a flight is a straight line, by the book` },
    // the real swing, an experiment: the line under its row. a: the key or button that changes the style
    swing: { key: () => `The blade sweeps and takes a moment to land. Three styles, fast, medium and strong: ${key('style')} changes yours. Press again as a swing ends to chain the next. An experiment: it may change or go away`,
      pad: () => `The blade sweeps and takes a moment to land. Three styles, fast, medium and strong: ${padName('style')} changes yours. Press again as a swing ends to chain the next. An experiment: it may change or go away`,
      touch: () => `The blade sweeps and takes a moment to land. Three styles, fast, medium and strong: the ${touchName('style')} button by the blade changes yours. Tap again as a swing ends to chain the next. An experiment: it may change or go away` },
    // Set down and the roll keys: off unless asked for. The line under its row
    rollKeys: { key: () => `On: tap ${key('setdown')} to turn upright; hold it and move the mouse to roll`, pad: () => `On: ${padName('setdown')} turns you upright`, touch: () => `On: a ${touchName('setdown')} button turns you upright` },
    // a key refused while binding (keys.js BROWSER_KEYS): the browser's own, and the binding goes on listening
    browserKey: 'Ctrl, Alt and the system key belong to the browser: with a move key they are its shortcuts (Ctrl+W closes the tab). Press another key.',
    hints: { key: 'What you can do right now, in your own keys', pad: 'What you can do right now, in your own keys', touch: 'What you can do right now, by the buttons on screen' },
  },
  pause: {
    // a watcher pauses nothing, so their menu's heading says what they are doing and has no small line above it. Whoever is
    // in a room on a server, seated or watching, reads Leave room on the button that takes them out of it; alone it is Main menu
    eyebrow: 'Hold position', eyebrowWatching: '', heading: 'Paused', headingWatching: 'Watching', resume: 'Resume', settings: 'Settings', help: 'Help', leave: 'Main menu', leaveRoom: 'Leave room',
    watching: { key: `The battle goes on. ${FIXED.pause} to go back.`, pad: `The battle goes on. ${FIXED.pause} to go back.`, touch: 'The battle goes on. Tap outside to go back.' },
    online: 'The battle goes on. You hold still.',
    alone: 'The battle waits for you.',
    restart: 'Restart',
  },
  // jumped in from the Bot Lab (jumpin.js). name: whose body, clock: the second of the battle
  jump: {
    build: ({ name = '', clock = '0:00' } = {}) => `${name} at ${clock}`, you: ({ name = '', clock = '0:00' } = {}) => `You are ${name} at ${clock}`,
    wait: d => d === 'touch' ? 'Time stands still. Touch anything to start it' : 'Time stands still. Look round, then move or shoot to start it', back: d => d === 'touch' ? 'Menu: back to the lab' : `${FIXED.pause}: back to the lab`,
    again: 'Again from that second', leave: 'Back to the lab', paused: 'What you played so far is kept in the lab as a timeline.',
  },
  // Tell us (F5, or the pause's button): a player reports a bug or an idea. With a server behind the page it is sent; in the desktop game it is saved as a file they pass on
  // the watch on your wrist (wristdraw.js): a face is one or two short lines
  watch: {
    talk: 'Say it', listenFree: 'Click to send', listenTouch: 'Tap to send', deaf: ['Cannot hear'], miss: 'Say that again', quiet: ['Heard nothing', 'Hold and talk'], ready: ['Ready', 'Hold and talk'], talkOff: 'Talk to it', turnOn: 'Turn on', squad: ({ n = 0 } = {}) => n === 'all' ? 'All squads' : `Squad ${n + 1}`, note: 'Say a note',
    // other ways to say a row (its id: the words), besides its own name
    say: { 'app-suit': ['suits', 'clothes', 'uniform', 'uniforms'], ours: ['our colour', 'my colour', 'team colour'], theirs: ['enemy colour'], mix: ['mix the suits', 'surprise me', 'random suits'], plain: ['undress', 'normal suits'], mags: ['magazine', 'ammo', 'bullets'], bodies: ['bodies', 'frozen bodies'], mapRange: ['map range', 'map zoom', 'map size'], free: ['always listen', 'listen to me'], freeze: ['freeze', 'freeze them', 'freeze time', 'stop time', 'stop everyone', 'everybody stop', 'everyone stop'], thaw: ['unfreeze', 'let go', 'start time', 'freeze off', 'everybody go', 'release them', 'melt'], with: ['friends', 'friend', 'teammates', 'my team', 'allies', 'ours'], against: ['enemies', 'enemy', 'bad guys', 'theirs', 'against'], skill: ['difficulty', 'bots', 'smarter', 'level'], gravity: ['heavy', 'weight'], endless: ['endless', 'no limit', 'forever'], clear: ['clear the room', 'everybody out', 'empty', 'remove everyone'], mend: ['heal', 'heal me', 'fix me'], giant: ['giant', 'monster'], nades: ['grenade', 'bombs'], mines: ['mine'],
      'app-friends': ['rooms', 'online rooms', 'play with friends'], newroom: ['new room', 'make a room', 'create a room', 'invite friends'], begin: ['begin', 'start the room'], out: ['leave room'], 'app-room': ['place', 'places', 'where'], 'app-sand': ['sandbox', 'sand'], sbx: ['enter the sandbox', 'the sandbox room'], 'app-kit': ['weapons', 'weapon', 'guns'], 'room-steel': ['cube', 'steel'], 'room-sphere': ['sphere'], 'room-deep': ['deep'], 'room-hull': ['the ship deck'], 'room-forest': ['forest', 'woods'], 'room-wilds': ['wilds', 'castle', 'town'], 'room-deepwood': ['old forest', 'giants'], 'room-dojo': ['dojo'], 'arms-standard': ['gun and sword'], 'arms-guns': ['only guns'], 'arms-blades': ['swords', 'only swords', 'blades'], 'arms-sniper': ['rifle', 'rifles', 'snipers'], 'arms-grenadier': ['grenadiers'], 'arms-all': ['everything', 'all the weapons'], 'arms-mixed': ['mix'],
      'app-play': ['game'], again: ['restart', 'try again', 'start over', 'start battle', 'restart battle'], pause: ['stop', 'wait', 'pause the game'], resume: ['continue', 'go on'], leave: ['quit', 'leave', 'exit', 'main menu'], all: ['screen', 'all'], rings: ['circles'], preview: ['circles'], comic: ['comic look', 'comics', 'comic book'], musicOn: ['song'], music: ['music', 'music volume'], sfx: ['sound', 'sounds'], sens: ['mouse'], fov: ['wide view', 'field of view'], quality: ['graphics'], 'mode-hull': ['hull'], 'mode-tdm': ['deathmatch', 'team death match', 'death match', 'team deathmatch'], 'mode-ctf': ['capture flag', 'flag', 'flags'], mapTurn: ['map turning', 'turning map'], 'to-dress': ['wardrobe'], 'to-mp': ['online'], 'to-news': ['news'], 'to-help': ['keys'], note: ['send a note', 'take a note', 'tell us something'] },
    open: 'One moment', listen: 'Let go to send', sent: ['On its way', 'Press to undo'], going: ['Sending'], us: 'Send it to us', saved: ['Saved'], kept: ['Kept', 'Press to undo'], undone: ['Taken back'], failed: ['Kept safe', 'It goes by itself'], again: ['Sending'], done: ['We have it'], hint: ['Hold', 'and talk'],
    none: ['No microphone', 'Let go to choose'], quiet: ['Nothing heard', 'Hold and speak'], ask: ['Not allowed yet', 'Let go to choose'],
    roll: 'Roll for more', broken: 'Broken', unfair: 'Unfair', idea: 'Idea', love: 'Love it', hear: 'Let the watch hear you', notes: 'Your notes',
    apps: { freeze: 'Freeze everyone', thaw: 'Let them go', room: 'Room', sand: 'Sandbox', kit: 'Arms', with: 'With you', against: 'Against you', skill: 'Skill', gravity: 'Gravity', endless: 'No end', clear: 'Empty the room', mend: 'Mend me', giant: 'A giant', nades: 'Grenades', mines: 'Mines', sbx: 'Enter the sandbox', duel: 'The Dojo', free: 'Say "watch"', suit: 'Suits', ours: 'Your colour', theirs: 'Their colour', cloth: 'Cloth', accent: 'Visor', mix: 'Mix them all', plain: 'As they were', endlessMags: 'Endless', reach: 'Map reach', reaches: { near: 'Near', mid: 'Middle', room: 'All' }, friends: 'Friends', newroom: 'Open a room', begin: 'Start', copied: 'Copied', link: 'Copy link', out: 'Leave the room',
      screen: 'Screen', all: 'Everything', rings: 'Rings', map: 'Map', orders: 'Orders', play: 'Play', go: 'Go to', resume: 'Resume', look: 'Look', sound: 'Sound', tell: 'Tell us', arrange: 'Arrange', back: 'Back', up: 'Up', down: 'Down', hide: 'Hide', show: 'Show', on: 'On', off: 'Off',
      again: 'Start again', pause: 'Pause', leave: 'Leave battle', view: 'View', aim: 'Aim', music: 'Music', volume: 'Volume', sfx: 'Effects', mute: 'Mute' },
  },
  tell: {
    open: 'Tell us', heading: 'Tell us', kinds: { bug: 'Bug', idea: 'Idea', other: 'Other' }, text: 'What happened?', picture: 'The battle as you saw it',
    record: 'Record', stop: 'Stop', again: 'Record again', live: ({ s = 0 } = {}) => `Recording, ${s} s`, kept: ({ s = 0 } = {}) => `${s} s recorded`, noMic: 'No microphone. Type it instead.',
    who: 'Your name', name: 'Name', contact: 'How to reach you',
    send: 'Send', save: 'Save', close: 'Back', play: 'Play', pause: 'Stop playing', discard: 'Discard',
    nothingHeard: 'Nothing heard. Hold and speak, or type it.', recording: 'Press Stop first. Then you can send it.', ready: ({ s = 0 } = {}) => `${s} s recorded. Play it, then press Send, or Discard.`,
    boardAsk: 'Want others to see it and answer?', board: 'Put it on the Board', boardDiff: 'The Board is open to everyone on this server. Tell us goes only to the people who make the game.',
    note: 'The developer gets your words, your voice and this picture.', noteFile: 'Saves one file. Send it to the developer: your words, your voice, this picture.',
    empty: 'Type or record something first.', sending: 'Sending…', sent: 'Sent. Thank you.', saved: ({ file = '' } = {}) => `Saved: ${file}. Now send us that file.`,
    failed: 'Not sent. Try again.', full: 'Not sent: the inbox is full.', often: 'Too many notes right now. Put it on the Board instead.', notSaved: 'Not saved. Try again.',
    // Tell us on GitHub, the desktop game only (desktop/github.cjs): sign in, then a contributor posts, anyone else gets GitHub's page filled in
    gh: { signIn: 'Sign in to GitHub', code: ({ code = '' } = {}) => `Your code: ${code}. It is copied.`, waiting: 'Waiting for GitHub', post: 'Post on GitHub', sure: 'Post it',
      public: ({ login = '' } = {}) => `Public on GitHub, as @${login}.`, posting: 'Posting…', posted: 'Posted: ', open: 'Open on GitHub', opened: 'Opened in your browser.',
      noPlace: ({ name = '', file = '' } = {}) => `No ${name} on GitHub yet. Saved: ${file}.`, failed: 'Not posted. Try again.', notIn: 'Not signed in.', out: 'Sign out', as: ({ login = '' } = {}) => `@${login}` },
    mine: 'Your reports', status: { new: 'received', working: 'being worked on', asked: 'a question for you', 'in-review': 'nearly done', playable: 'ready to try', merged: 'in the game', declined: 'closed' },
  },
  // the Launch Room: a step is its title (t) and what to do (s). a: min (the slowest swing), whipMin, whipWindow, round (the room)
  // the first flight: a new player's first Play. A step is a title of at most four words (t) and one line of at most 60 characters that begins with the control (s);
  // ready stands for a moment before the fight starts; skip names what skips it
  first: {
    name: 'First flight', ready: 'You are ready.', readyLine: 'The fight starts now.',
    steps: {
      look: { t: 'Look around', s: { key: () => `${chip(FIXED.look)} Look around`, pad: () => `${chip(padName('look'))} Look around`, touch: () => `${chip('Drag')} anywhere to look around` } },
      push: { t: 'Push off the wall', s: all(() => `${kbd('push')} Push off where you look`) },
      catch: { t: 'Catch a star', s: all(() => `${kbd('push')} Push to the marked star · ${kbd('grab')} hold on`) },
      balls: { t: 'Open fire', s: { key: () => `${chip(FIXED.fire)} Shoot the red balls`, pad: () => `${chip(padName('fire'))} Shoot the red balls`, touch: () => `${chip(touchName('fire'))} Shoot the red balls` } },
      gate: { t: 'Through the far gate', s: all(() => `${kbd('push')} Push to the far gate`) },
    },
    // the marks of the first flight and of the first battle, and that battle's plain objective. a: colour (the enemy side's, a word)
    marks: { star: 'Star', ball: 'Ball', gate: 'Gate', enemy: 'Enemy' }, objective: a => `Freeze the ${a.colour ?? 'red'} army`, objectiveLine: 'One hit freezes. Freeze them all.', turn: 'Turn sideways for the whole room',
    skip: { key: () => `Skip ${chip('Enter')}`, pad: () => `Skip ${chip(padName('skip'))}`, touch: 'Skip' },
  },
  // the first minute (firstminute.js, a draft): three prompts in the Launch Room, each a title of at most four words (t) and one line of at most 60 characters that begins with the control (s); back: said when the room starts again after a drift
  firstMinute: {
    steps: {
      push: { t: 'Push off the wall', s: all(() => `${kbd('push')} Push off where you look`) },
      glide: { t: 'Glide', s: all(() => 'Let go. Nothing slows you down') },
      catch: { t: 'Stop at a star', s: all(() => `Drift into the marked star · ${kbd('grab')} hold on`) },
    },
    back: 'Back at the wall. Push off again.',
  },
  // the full training: a step is one idea in at most 140 characters, the control first. The keys alone are on the key card (Help)
  tutorial: {
    skipStep: { key: () => `Skip step ${chip('Enter')}`, pad: () => `Skip step ${chip(padName('skip'))}`, touch: 'Skip step' },
    backStep: { key: () => `Back a step ${chip('←')}`, pad: 'Back a step', touch: 'Back a step' },
    steps: {
      look: { t: 'Look around', s: { key: () => `Move the ${FIXED.look.toLowerCase()} to look around.`, pad: () => `Move the ${padName('look')} to look around.`, touch: 'Drag anywhere to look around.' } },
      push: { t: 'Push off the wall', s: all(() => `${kbd('push')} pushes you where you look.`) },
      catch: { t: 'Catch a star', s: all(() => `Drift into a star and hold ${kbd('grab')} to stop.`) },
      crawl: { t: 'Crawl along it', s: { key: a => `${kbdMove()} crawls along the star.${a.roll ? ` Hold ${kbd('setdown')} and move the mouse to roll.` : ''}`, pad: () => `${kbdMove()} crawls along the star.`, touch: () => `${kbdMove()} crawls along the star.` } },
      longPush: { t: 'A long push', s: all(() => `Hold ${kbd('push')}, then let go for a big push.`) },
      trim: { t: 'Steer in the air', s: all(() => `${kbdMove()} in the air steers you.`) },
      kick: { t: 'Kick through', s: all(() => `${kbd('push')} as you land and you leave where you look.`) },
      swing: { t: 'Swing round a star', s: all(() => `Hold ${kbd('grab')} flying past a star to swing round.`) },
      rope: { t: 'Fire a rope', s: all(() => `Hold ${kbd('lineL')} or ${kbd('lineR')} at a star to reel in.`) },
      ropes: { t: 'Two ropes', s: { key: () => `Hold ${kbd('lineL')}, turn, and hold ${kbd('lineR')} too.`,
        pad: () => `Hold ${kbd('lineR')}, turn, and press ${kbd('line2')} too.`,
        touch: () => `Hold ${kbd('lineL')}, turn, and hold ${kbd('lineR')} too.` } },
      whip: { t: 'The whip', s: a => `Let go of a rope above ${a.whipMin} m/s: your next cut reaches further.` },
      balls: { t: 'The flying balls', s: { key: () => `${chip(FIXED.fire)} fires. Light five red-seamed balls.`,
        pad: () => `${padName('fire')} to fire. Light five red-seamed balls.`,
        touch: () => `Tap ${chip(touchName('fire'))} to fire. Light five red-seamed balls.` } },
      kickBall: { t: 'Kick off a ball', s: all(() => `${kbd('push')} as a ball comes close kicks off it.`) },
      shield: { t: 'Hold a body as a shield', s: all(() => `Hold ${kbd('grab')} by a ball: it takes your hits. ${kbd('push')} throws it.`) },
      setdown: { t: 'Turn upright', s: { key: () => `Tap ${kbd('setdown')}: upright. Hold it and move the mouse: roll.`, pad: () => `${kbd('setdown')} turns you upright.`, touch: () => `${kbd('setdown')} turns you upright.` } },
      tuck: { t: 'Knees up', s: all(() => `${kbd('tuck')} pulls your knees up to take hits.`) },
      blade: { t: 'Draw your blade', s: { key: () => `${chip(FIXED.blade)} draws the blade and cuts. ${kbd('last')} swaps back.`,
        pad: () => `${padName('blade')} draws the blade and cuts. ${kbd('last')} swaps back.`,
        touch: () => `${chip(touchName('blade'))} draws the blade and cuts. ${kbd('last')} swaps back.` } },
      guard: { t: 'Guard', s: { key: () => guardSay(chip(FIXED.blade)), pad: () => guardSay(padName('blade')), touch: () => guardSay(chip(touchName('blade'))) } },
      cutRope: { t: 'Cut a rope', s: { key: () => cutRopeSay(chip(FIXED.blade)), pad: () => cutRopeSay(padName('blade')), touch: () => cutRopeSay(chip(touchName('blade'))) } },
      hands: { t: 'Both hands free', s: all(() => `${kbd('stow')} puts your weapon away to catch better.`) },
      order: { t: 'Give an order', s: { key: () => `Look at a star and press ${kbd('hold')}: your squad holds it.`,
        pad: () => `Look at a star and press ${kbd('hold')}: your squad holds it.`,
        touch: 'Look at a star, press <kbd>Orders</kbd>, then Hold that star.' } },
      gate: { t: 'Through the far gate', s: { key: () => gateSay(kbd('push')), pad: () => gateSay(kbd('push')), touch: () => gateSay(chip(touchName('fire'))) } },
    },
    cleared: 'Launch Room cleared',
    practice: 'Free practice',
    practiceStart: { key: `Shoot, kick and hold the balls. ${FIXED.pause} leaves.`, pad: () => `Shoot, kick and hold the balls. ${padName('pause')} leaves.`, touch: () => `Shoot, kick and hold the balls. ${touchName('pause')} leaves.` },
    practiceCount: { key: a => `${a.kills} lit · ${a.kicks} kicks · ${a.swings} swings · ${FIXED.pause} leaves`, pad: a => `${a.kills} lit · ${a.kicks} kicks · ${a.swings} swings · ${padName('pause')} leaves`, touch: a => `${a.kills} lit · ${a.kicks} kicks · ${a.swings} swings · ${touchName('pause')} leaves` },
  },
  // lines on the HUD that name a control
  hud: {
    // where the HUD counts ropes, in a battle whose ropes are endless
    endless: '∞',
    // under the tactical map: how far it reaches, and the key that changes it (a: range). On the folded orders panel, when the squads were told different things or nothing
    mapRange: { key: a => `${{ near: 'Near', mid: 'Middle', room: 'Whole room' }[a.range] || 'Middle'} · ${key('mapRange')}`, pad: a => ({ near: 'Near', mid: 'Middle', room: 'Whole room' }[a.range] || 'Middle'), touch: a => ({ near: 'Near', mid: 'Middle', room: 'Whole room' }[a.range] || 'Middle') },
    ordersNone: 'No order',
    // who your orders go to, and the keys that pick (a: n, a squad's number, or 0 for all of them)
    ordersTo: a => `Orders to ${a.n ? `squad ${a.n}` : 'all squads'} · ${key('squad1')}–${key('squad5')} pick · ${key('squadAll')} all`,
    flagTaken: { key: () => `Their flag · hold ${FIXED.blade} throws`, pad: () => `Their flag · hold ${padName('blade')} throws`, touch: 'Their flag · hold Flag throws' },
    // Comet (MODES.comet): what the objective box says, the line when you take the comet, and the log's lines. a: us, them (points), to (the score that wins), who (a name, or 'you'), you (it was you), n (points), a and b (the score, yours first)
    comet: {
      t: a => `Comet ${a.us ?? 0} – ${a.them ?? 0} · to ${a.to ?? 100}`,
      carry: a => a.who === 'you' ? 'You have the comet · throw it through their ring' : a.who ? `${a.ours ? 'Ours' : 'Theirs'}: ${a.who} has the comet` : a.wait ? 'The comet is back in the middle' : 'The comet is loose',
      fly: 'The firefly is out',
      taken: { key: () => `The comet · ${FIXED.fire} throws`, pad: () => `The comet · ${padName('fire')} throws`, touch: 'The comet · Fire throws' },
      goal: a => `${a.you ? 'You score' : `${a.who ?? 'Someone'} scores`} through a ring: ${a.n ?? 10}. ${a.a ?? 0} to ${a.b ?? 0}`,
      caught: a => `${a.you ? 'You' : a.who ?? 'Someone'} caught the firefly: ${a.n ?? 30}. ${a.a ?? 0} to ${a.b ?? 0}`,
      flyUp: 'The firefly is out. Touch it for thirty.',
      ball: 'The comet', rings: 'Their rings', ownRings: 'Our rings', firefly: 'The firefly',
      hand: 'Comet in hand', btn: 'Comet', btnSub: 'tap: throw', end: 'Goals', endFly: 'Points',
    },
    holdFort: { key: () => `Hold the fort · ${key('grab')} thaws a friend`, pad: () => `Hold the fort · ${padName('grab')} thaws a friend`, touch: () => `Hold the fort · ${touchName('grab')} thaws a friend` },
    // the keyboard's is in small letters, whatever the key
    catchHint: { key: () => ` · ${key('grab').toLowerCase()} catch`, pad: () => ` · ${padName('grab')} catch`, touch: () => ` · ${touchName('grab')} catch` },
    // the ghost (ghost.js): out of your body once you are out
    ghost: {
      leave: { key: () => `${key('ghost')} · leave your body and fly`, pad: 'L3 and R3 together · leave your body and fly', touch: '' },
      keys: { key: a => a.hold ? 'Let go to throw · wheel nearer or farther' : a.who ? `Hold click take · right click ${a.out ? 'thaw' : 'freeze'} · ${key('push')} enter` : `${key('grab')} fast · ${key('tuck')} stop time · ${key('lineL')} ${key('lineR')} slower and back, faster · ${key('push')} ${a.back ? 'back to your body' : 'nearest teammate'}`, pad: a => a.hold ? 'Let go to throw · D-pad ↑ ↓ farther or nearer' : a.who ? `Hold ${padName('fire')} take · ${padName('blade')} ${a.out ? 'thaw' : 'freeze'} · ${padName('push')} enter` : `${padName('grab')} fast · ${padName('tuck')} stop time · D-pad ← → slower and back, faster · ${padName('push')} ${a.back ? 'back to your body' : 'nearest teammate'}`, touch: a => a.hold ? 'Let go to throw' : a.who ? 'Hold Take to carry' : `Enter: ${a.back ? 'back to your body' : 'nearest teammate'}` },
      btn: { take: 'Take', throw: 'Throw', enter: 'Enter', freeze: 'Freeze', thaw: 'Thaw', fast: 'Fast', stop: 'Stop time', go: 'Go', slower: ['Slower', 'time'], faster: ['Faster', 'time'], back: ['Back', 'time'], backFaster: ['Back', 'faster'], here: ['Stop', 'here'], ghost: 'Be a ghost', out: 'Leave this body' },
      online: 'You fly until your body comes back',
      time: a => a.x === 0 ? 'Time stopped' : a.x === 1 ? '' : `Time × ${a.x}`,
      back: ({ s = 0, x = 1, end = false, busy = false } = {}) => busy ? 'One moment' : end ? `As far back as it goes: ${s.toFixed(0)} s` : `Time runs back${x > 1 ? ' fast' : ''}: ${s.toFixed(1)} s`,
      backKeys: { key: () => `${key('tuck')} go on from here · ${key('lineR')} stop here · ${key('lineL')} faster back`, pad: () => `${padName('tuck')} go on from here · D-pad → stop here · D-pad ← faster back`, touch: 'Go on from here, or stop here' },
      noBack: 'Time cannot run back here', alive: 'You are back in your body', waits: 'Time stands still until you move or shoot',
      inside: { key: a => `You are ${a.who} · ${key('ghost')} to leave`, pad: a => `You are ${a.who} · L3 and R3 together to leave`, touch: a => `You are ${a.who}` },
    },
    takeOver: { key: a => `${key('push')} · take over ${a.who}`, pad: a => `${padName('push')} · take over ${a.who}`, touch: a => `Tap ${touchName('fire')} · take over ${a.who}` },
    // held by another suit (main.js updateHeld): who has you, and the way out. a: who. The bar is the only line that says it: no feed line, no hint
    held: { t: a => `Held by ${a.who ?? 'a suit'}`, s: all(() => `${kbdMove()} twist free`) },
    // the feed's line when you take hold of a suit, and when your grip fails because you came in too fast (a: who)
    grip: { took: a => `You hold ${a.who ?? 'a suit'}`, slip: 'Too fast to hold' },
    thaw: { t: a => `Thaw ${a.who}`, s: { key: a => `Hold ${chip(key('grab'))} beside them · ${a.pct}%`, pad: a => `Hold ${chip(padName('grab'))} beside them · ${a.pct}%`, touch: a => `Hold ${chip(touchName('grab'))} beside them · ${a.pct}%` } },
  },
  // the hint line: what the situation you are in lets you do. a: contact, bladeOut, blade, claws, noCut, trim, rope (a rope to spare)
  // the word by the crosshair for what your blade just did (the real swing, an experiment)
  hit: { glanced: 'Glanced off' },
  // the word beside the crosshair while a swing started now could decide (a room with gravity): on a foe, and on a giant's nape
  cue: { foe: 'Strike', nape: 'Nape' },
  /* the weapons crate (cratepick.js): the chip under the crosshair while your arms are frozen (a: left, seconds to the thaw) (bare) once they are empty, (crate) beside your crate with
     something missing, the marker's word, a phone's button, and the line when your weapons are back */
  crate: { frozen: a => a.left != null ? `Arms frozen<b>${a.left.toFixed(1)}</b>` : 'Arms frozen', bare: { key: () => `Hold ${key('grab')}: take a floating weapon`, pad: () => `Hold ${padName('grab')}: take a floating weapon`, touch: () => `Hold ${touchName('grab')}: take a floating weapon` }, mark: 'Your weapons', took: 'Weapons back', touchBtn: ['Use', 'the crate'], thawed: 'Arms thawed',
    crate: all(() => `${kbd('use')} Get your weapons back`),
    // beside it with every weapon and only rounds gone
    rounds: all(() => `${kbd('use')} Fill your magazines`) },
  // the feed's line as the whip comes on. a: swing (the real swing is on), strong (the speed two suits must meet at, m/s)
  // the M24 and the grenades: the suit panel's weapon line (label, m24, grenade), a phone's buttons (btn: what a tap of Blade swaps to; throwBtn: Fire with a grenade in hand),
  // the word by the crosshair for your own burst, and the feed's lines for your throw and for a shot through frozen suits
  arm: {
    // the Hull's machine gun: the HUD's line while you are on it, and what the feed says of it
    /* take: the prompt beside a free one; leave and fire: the two controls under its panel while you are on it; mark: its marker's word; heat and jammed: the panel's bar and its warning (a: jam, seconds left);
       off: the feed's line when you leave or are put off it; ours and theirs: the feed's line when somebody else takes it (a: who); orders: who the HUD says your orders go to (a: n, a squad's number, or none for all) */
    mg: { take: all(() => `${kbd('use')} Take the machine gun`), leave: all(() => `${kbd('use')} leave`), fire: { key: () => `${chip(FIXED.fire)} fire`, pad: () => `${chip(padName('fire'))} fire`, touch: () => `${chip(touchName('fire'))} fire` },
      mark: 'Machine gun', heat: 'Heat', jammed: a => `Jammed · ${(a.jam ?? 0).toFixed(1)} s`, off: 'Off the machine gun.', out: 'Knocked off the machine gun.', theirs: a => `${a.who ?? 'An enemy'} is on the machine gun.`,
      touchBtn: { take: ['Use', 'the gun'], leave: ['Leave', 'the gun'] },
      label: 'Machine gun', line: a => a.jam ? `Jammed · ${a.jam.toFixed(1)} s` : `Heat ${a.pct}% · ${a.word || 'cool'}`, on: 'On the machine gun.', jam: 'The gun has jammed: let it cool.', jamLabel: 'Jammed',
      resupply: a => a.n > 1 ? `The crate gives you ${a.n} grenades.` : 'The crate gives you a grenade.' },
    // the feed's one word for a weapon you took, out of the air or off a frozen body
    took: { gun: 'Gun', blade: 'Blade', m24: 'M24', grenade: 'Grenade' }, busy: 'Hands busy. Stop to shoot',
    // magazines (the rules' ammo.js): the suit panel's line (a: n in the weapon, spare: the others' counts, changing, topping), the words by the crosshair and the feed's line for one taken off a frozen body
    ammo: { label: 'Rounds', line: a => `${a.changing ? 'Changing' : a.topping ? `${a.n ?? 0} · topping up` : a.n ?? 0}${a.spare && a.spare.length ? ` | ${a.spare.join(' · ')}` : ''}`, dry: 'Empty', out: 'No rounds left', changing: 'Changing magazine', sorted: 'Magazines topped up',
      // the rounds panel (roundsview.js): what a change is doing, stage by stage, what to press when it is empty, and what the spares add up to (a: n rounds, mags)
      stage: { out: 'Taking it out', drop: 'Dropping it', in: 'New one in', ready: 'Ready', top: 'Topping up', none: 'No rounds left', press: { key: () => `${kbd('reload')} Reload`, pad: () => `${kbd('reload')} Reload`, touch: 'Reload' } }, spare: a => a.mags ? `${a.n ?? 0} spare` : 'No spares',
      took: a => `Took a magazine: ${a.n ?? 0} rounds`, btn: 'Reload', btnSmall: 'hold: top up' },
    label: { m24: 'Rifle', grenade: 'Grenades' }, kitLabel: 'Arms', kit: a => a.next ? `${a.carry} · next suit: ${a.next}` : `${a.carry}`, now: a => `You drew: ${a.carry}`, next: a => `Your next suit carries: ${a.carry}.`, btn: { gun: 'Gun', m24: 'Rifle', grenade: 'Grenade', blade: 'Blade' },
    m24: a => !a.inHand ? 'M24 slung' : a.bolt ? 'M24 · bolt' : a.scoped ? 'M24 · scoped' : 'M24 · ready',
    grenade: a => !a.n ? 'None left' : `${a.n} left${a.inHand ? ' · in hand' : ''}`,
    throwBtn: a => a.n ? `Throw ${a.n}` : 'Throw',
    burst: a => !a.n ? 'Burst · nobody caught' : `Burst · ${a.n} caught`,
    thrown: a => a.n ? `Grenade away. ${a.n} left.` : 'Grenade away. That was the last.',
    // mines (a battle with them): the suit panel's line (a: n carried, laid: how many of yours are in the room), and the feed's lines for your own
    mines: { label: 'Mines', line: a => `${a.n ?? 0} left${a.laid ? ` · ${a.laid} laid` : ''}`, laid: a => a.n ? `Mine laid. ${a.n} left.` : 'Mine laid. That was the last.', off: 'Mine set off.', lost: 'One of your mines went off.' },
    through: a => a.n > 1 ? `Through ${a.n} frozen suits.` : 'Through a frozen suit.',
  },
  feed: { whip: a => a.swing ? 'Whip on · swing fast' : 'Whip on · next cut goes through' },
  // the callouts: one big word high over the crosshair for a great moment of yours in a room with gravity (juice.js decides which). Shown in capitals by style.css
  callout: { giant: 'Giant down', double: 'Double', triple: 'Triple', air: 'Air kill', dash: 'Dash strike', clean: 'Clean cut', kneel: 'Kneecapped', blind: 'Blinded' },
  // the word by the crosshair when your blade wounds a giant: a knee cut through, an eye put out, its last eye
  wound: { knee: 'Its knee gives', eye: 'An eye out', blind: 'It is blind' },
  // the kill feed's lines in a room with gravity. a: who (the one it happened to: 'you' or the HUD's label), by (the one who did it: 'you' or a label)
  kill: {
    giant: a => `${capital(a.who ?? 'you')} cut down a giant`,
    eaten: a => `A giant ate ${a.who ?? 'you'}`,
    crushed: a => `A giant crushed ${a.who ?? 'you'}`,
    swatted: a => `A giant swatted ${a.who ?? 'you'} down`,
    kneel: a => `${capital(a.who ?? 'you')} brought a giant to its knees`,
    blind: a => `${capital(a.who ?? 'you')} blinded a giant`,
    put: a => `${capital(a.by ?? 'a foe')} put ${a.who ?? 'you'} down`,
  },
  // the fighting style of your swing, after the blade's line on the HUD (the real swing, an experiment)
  style: { fast: 'fast', medium: 'medium', strong: 'strong' },
  // the phone's style button: the style in hand, short enough for the button, and the small word under it; and the line the feed prints when you change it
  styleBtn: { fast: 'Fast', medium: 'Med', strong: 'Strong', note: 'style' },
  styleSet: a => `Blade style: ${WORDS.style[a.style] || WORDS.style.medium}`,
  // the phone's battle screen, three ways (touchlook.js): the picker in Settings, the one button of Two thumbs (its word under the icon), its More pill, and the faint line of Gestures
  touchLook: { label: 'Buttons', tip: 'On a phone. Classic: every button. Two thumbs: one button that is what matters now. Gestures: no buttons.', names: { classic: 'Classic', a: 'Two thumbs', b: 'Gestures' },
    act: { take: 'Take over', push: 'Push', grab: 'Grab', use: 'Take it', fire: 'Fire', cut: 'Cut', none: '' }, more: 'More', map: 'Map', weapon: 'Weapon', close: 'Close',
    teach: { fire: 'Tap to fire', push: 'Hold, aim, let go: push off', rope: 'Double-tap a star: rope. Tap again: let go', swap: 'Swipe up the weapons: change weapon', more: 'Two fingers: more' } },
  // A room with gravity (the forest, a development room). The word by the crosshair for what a landing did (by the impact event's tier) and for a rope that
  // missed or broke; what the surfaces are called there; the status line's first words; and the hint line. a: gas (false: the tank is empty)
  grav: {
    impact: { none: 'Rolled clear', stagger: 'Staggered', legs: 'Legs hurt', full: 'Down' }, rolled: 'rolled', miss: 'Rope missed', broke: 'Rope broke',
    // by the box's part (the sim's star.part: forest, wilds, deepwood), and for what has none: the room's floor (ground), its walls (edge), a block (a box with no part: the dojo)
    surface: { ground: 'the ground', bed: 'a riverbed', trunk: 'a trunk', stump: 'a stump', bough: 'a bough', root: 'a root', log: 'a log', rock: 'a rock', wall: 'the town wall', building: 'a house',
      roof: 'a roof', tower: 'a tower', bridge: 'a bridge', giant: 'a giant', edge: 'the edge', block: 'a block' },
    // the feed's line when a landing puts a suit down: what it hit, when the page knew (a: who, 'you' or a label), and when it did not. A surface not named here is the one above, capitalised
    tookDown: { edge: 'A wall' }, hitHard: a => `${!a.who || a.who === 'you' ? 'You' : a.who} hit hard: down`,
    status: { stand: 'Standing on', hold: 'Holding', climb: 'Climbing', lean: 'Against', rope: 'On a rope', air: 'In the air', stun: 'Staggered' }, gas: 'Gas',
    hints: {
      stun: 'Staggered',
      rope: a => a.gas ? 'Let go to fly on' : 'Gas empty · land to refill',
      air: { key: () => `${kbd('lineL') + kbd('lineR')} rope · ${kbd('tuck')} roll on landing`, pad: () => `${kbd('lineR')} rope · ${kbd('tuck')} roll on landing`, touch: () => `${kbd('lineL')} rope · ${kbd('tuck')} roll on landing` },
      hold: all(() => `${kbdMove()} climb · ${kbd('push')} jump off`),
      lean: all(() => `${kbd('grab')} hold on`),
      // legs hurt: no jump and no roll, a slower walk; the ropes still work
      hurtGround: { key: () => `Legs hurt · ${kbd('lineL') + kbd('lineR')} rope`, pad: () => `Legs hurt · ${kbd('lineR')} rope`, touch: () => `Legs hurt · ${kbd('lineL')} rope` },
      hurtAir: { key: () => `Legs hurt · ${kbd('lineL') + kbd('lineR')} rope`, pad: () => `Legs hurt · ${kbd('lineR')} rope`, touch: () => `Legs hurt · ${kbd('lineL')} rope` },
      ground: { key: () => `${kbd('push')} jump · ${kbd('lineL') + kbd('lineR')} rope · ${kbd('tuck')} roll`, pad: () => `${kbd('push')} jump · ${kbd('lineR')} rope · ${kbd('tuck')} roll`, touch: () => `${kbd('push')} jump · ${kbd('lineL')} rope · ${kbd('tuck')} roll` },
    },
    // the lessons (coach.js): the hint line's words the first time a moment needs one, until the player has done it
    // rush: Grab held within GRAV.landFrom of a rope's anchor brakes the flight to GRAV.landSpeed, under the first impact, and a hand catches that (gravity.js ropePull);
    // shown only when that holds now (coach.js ropeRush: gas, arms free, no stagger, under brakeMost). hard: shown after a stagger only (legs whole, so Tuck works). Tuck pressed GRAV.rollBefore ticks before the contact or rollAfter after takes one tier off, under rollMost (gravity.js settle). hang: the hold hint, and a perch fills the tank at GRAV.perch
    lessons: {
      rush: all(() => `Hold ${kbd('grab')} before the trunk to hang on`),
      hard: all(() => `${kbd('tuck')} just before landing to roll`),
      hang: all(() => `${kbdMove()} climb · trees refill your gas`),
    },
  },
  // the fights of a room with gravity, where there is no gate to take: the objective box, the scoreboard, the markers and the end screen.
  // hunt: the pilots against the giants. a: left, dead (giants), eaten (hunters eaten, the whole side), cut (m/s at the nape), time ('3:42')
  hunt: {
    t: a => (a = hunt0(a), `${a.left} ${giants(a.left)} left · ${a.dead} dead`),
    s: a => (a = hunt0(a), `Cut them on the neck. ${a.eaten ? `Eaten ${times(a.eaten)}` : 'Nobody eaten yet'}.`),
    ours: 'Dead', theirs: 'Left', marker: 'Giant', map: 'Tactical · giants in orange', inRoom: a => `${a.n ?? 0} giants in the trees`,
    verdict: { win: 'All dead', loss: 'Time' },
    won: a => (a = hunt0(a), `All giants dead in ${a.time}${a.eaten ? `, eaten ${times(a.eaten)}` : ', and nobody eaten'}.`),
    lost: a => (a = hunt0(a), `${a.eaten ? `Eaten ${times(a.eaten)}` : 'Nobody eaten'}, and the time ran out with ${a.left} ${giants(a.left)} left.`),
    awards: { first: 'First neck', three: 'Three necks', whole: 'Every giant', uneaten: 'Never eaten', fast: 'Under five minutes', clean: 'No hunter eaten' },
    rows: { time: 'Hunt time', dead: 'Giants dead', mine: 'Necks you cut', eaten: 'Hunters eaten', meEaten: 'Times you were eaten', cuts: 'Blade cuts landed', pushes: 'Jumps · best' },
  },
  // a duel or a team fight there: what the score is, and where a suit that is down gets up. a: a, b (the score, yours first), to (the score that wins, or none), respawn (s), gates (the room has them)
  downs: {
    map: 'Tactical · their side up', mapGates: 'Tactical · enemy gate up',
    t: a => (a = downs0(a), `Downs ${a.a} – ${a.b}${a.to ? ` · first to ${a.to}` : ''}`),
    s: a => (a = downs0(a), `${a.to ? '' : 'No score limit. '}Back up after ${a.respawn} s.`),
  },
  hints: {
    letGo: all(() => `${kbd('push')} let go`),
    kneesUp: all(() => `Knees up: ${kbd('tuck')} to unfold, then ${kbd('push')}`),
    blockLead: all(a => a.contact ? `${kbd('push')} launch the block` : 'Any order breaks the block'),
    blockRank: all(() => `${kbd('grab')} let go`),
    swing: all(() => `${kbd('grab')} release · ${kbd('push')} kick off`),
    landing: all(() => `${kbd('push')} kick on · ${kbd('grab')} brake`),
    guard: { key: () => `Guard up · ${chip(FIXED.fire)} cut`, pad: () => `Guard up · ${kbd('fire')} cut`, touch: () => `Guard up · ${chip('Cut')} cut` },
    knocked: 'Blade knocked down',
    whip: { key: a => `Whip on · ${chip(cutKey(a))} cut`, pad: a => `Whip on · ${cutPad(a)} cut`, touch: a => `Whip on${cutTouch(a)}` },
    // the same moment with the real swing on (an experiment): the whip promises nothing, the speed you meet them at does
    whipSwing: { key: a => `Whip on · ${chip(cutKey(a))} swing fast`, pad: a => `Whip on · ${cutPad(a)} swing fast`, touch: a => `Whip on${cutTouch(a)}` },
    hooked: { key: a => `Roped · ${chip(cutKey(a))} cut it`, pad: a => `Roped · ${cutPad(a)} cut it`, touch: a => `Roped · ${chip(a.bladeOut ? 'Cut' : touchName('blade'))} cut it` },
    onRope: 'Let go to fly off',
    holdBody: all(a => a.contact ? `${kbd('grab')} drop it` : `${kbd('push')} throw · ${kbd('grab')} drop`),
    clinch: { key: a => `${kbd('push')} throw off · ${chip(cutKey(a))} cut`, pad: a => `${kbd('push')} throw off · ${cutPad(a)} cut`, touch: a => `${kbd('push')} throw off${cutTouch(a)}` },
    noBlade: 'Take a blade off a frozen body',
    inReach: all(() => `${kbd('push')} kick off · ${kbd('grab')} grab`),
    flying: { key: a => `${kbd('grab')} catch · ${a.rope ? `${kbd('lineL') + kbd('lineR')} rope` : `${kbd('push')} kick on landing`}`,
      pad: a => `${kbd('grab')} catch · ${a.rope ? `${kbd('lineR')} rope` : `${kbd('push')} kick on landing`}`,
      touch: () => `${kbd('grab')} catch · ${kbd('push')} kick on landing` },
    handsFree: all(() => `Hands free · ${kbd('stow')} weapon back`),
    charge: all(() => `Hold ${kbd('push')} to charge · ${kbd('help')} keys`),
  },
  // the tuning panel (tunepanel.js): a battle of your own in a room with gravity. The cards' and the numbers' own words are in tune.js
  // the one Settings screen: its tabs, and a word or two for each control; a tooltip (tip) is a few words or nothing
  set: {
    heading: 'Settings', back: 'Back', reset: 'Reset', resetSure: 'Again to reset', here: 'Saved in this browser.',
    tabs: { play: 'Play', look: 'Controls', screen: 'Display', sound: 'Sound', voice: 'Voice', keys: 'Keys', extra: 'Extras' },
    // the bots' skill, one name everywhere: the stored values are the same 0, 1, 2 as before (SET.diff, the giants' pick, a level in Tune)
    bots: 'Bots', levels: ['Easy', 'Even', 'Hard'], room: 'Room', arms: 'Arms', myArms: 'Your arms', myArmsTip: 'What you carry in a Mixed battle.', ropes: 'Ropes', ropesOpts: { on: 'On', off: 'Off', endless: 'Endless' }, teams: 'Teams', yours: 'Yours', theirs: 'Theirs', auto: 'Auto',
    mouse: 'Aim', stick: 'Stick', thumb: 'Look', thumbTip: 'Two thumbs and Gestures: how fast a drag turns you.', fov: 'View', invert: 'Invert Y', comic: 'Comic', comicTip: 'Flat colours, ink lines, printed dots.', motion: 'Motion', motionTip: 'Off: no shake, steadier view.',
    quality: 'Quality', qualityTip: a => a && a.name ? `Now ${a.name} at ${a.scale}x${a.auto ? ' (auto)' : ''}.` : 'Auto picks for this machine.',
    map: 'Map', mapTurns: 'Turns', mapFixed: 'Fixed', mapTip: 'Turns: ahead is up. Fixed: the far gate is up.', ordersOpen: 'Orders', ordersTip: 'Keep the orders panel open.',
    hud: { label: 'Layout', arrange: 'Arrange', own: 'Yours', done: 'Done', hide: 'Hide', show: 'Show', help: 'Drag a panel. Its corner or the wheel sizes it. Arrows move it, H hides it.', presets: { standard: 'Standard', corners: 'Corners', cockpit: 'Cockpit', bare: 'Bare' },
      panels: { left: 'Objective', compass: 'Compass', gatehud: 'Score', mapbox: 'Map', killfeed: 'Hits', suit: 'Suit', rounds: 'Rounds', orders: 'Orders', wstrip: 'Weapons', feed: 'Messages' } },
    teaser: 'Teaser',
    watch: 'Watch', watchTip: 'On your wrist. Press the mouse wheel.',
    holo: 'Hologram', holoTip: 'Light above your hand in place of the watch: the same wheel, the same keys. Esc puts it away.',
    journey: 'Play moments', journeyTip: 'Help improve the game: send anonymous play moments. No name, no address.',
    brace: 'Brace', braceTip: 'In free flight, hold Grab to bring your other hand to the weapon: a rifle is steadier, a blade is held in both hands. Single player only.',
    firstMinute: 'First minute', firstMinuteTip: 'A new player lands in a quiet room, learns one move in three prompts, then plays an easy bot match.',
    hints: 'Hints', rings: 'Rings', ringsTip: 'Where a rope catches and you land.',
    music: 'Music', effects: 'Effects', mute: 'Mute', defaultKeys: 'Default keys',
    // Voice orders (voiceorders.js): the switch, what it is doing, and a field for each order's words, which start as the order's name below (voicewords.js)
    voice: { on: 'Voice orders', tip: { key: () => `Hold ${key('talk')} and say an order. Heard here, sent nowhere. The microphone stays open while you play.`, pad: 'Needs a keyboard: hold a key and say an order.', touch: 'Needs a keyboard: hold a key and say an order.' }, words: 'Your words',
      // the badge in play while the talk key is held, and what was heard after it is let go
      listening: 'Listening', heard: a => `Heard "${a.t ?? ""}"`, nothing: 'Heard nothing', notOrder: 'not an order',
      orders: { follow: 'Follow me', hold: 'Hold that star', gate: 'Rush the gate', spread: 'Spread out', lock: 'Lock on me' },
      getting: a => `Getting the words: ${a.mb ?? 0} of ${a.of ?? '?'} MB`, starting: 'Getting ready…', ready: 'Ready.', noMic: 'No microphone allowed.', failed: 'Could not get the words. Try again later.', missing: 'Not in this build.',
      // who hears you: the built-in recogniser, or your own dictation typing into a field (voiceorders.js, main.js's dictation)
      by: 'Listener', builtIn: 'Built-in', own: 'Your own',
      tipOwn: { key: () => `Press ${key('talk')}, then dictate an order.`, pad: 'Needs a keyboard: press a key, then dictate an order.', touch: 'Tap Say in Orders, then the keyboard\'s microphone.' },
      byTip: 'Your own: your dictation types it. Voice Access and Voice Control can also press the order keys.', say: 'Say' },
  },
  // Tune: a short name for each of tune.js's knobs (its longer name is the tooltip), and each card's
  feel: {
    cardOff: 'Not used without gravity.',
    cards: { fall: 'Fall', ropes: 'Ropes', gas: 'Gas', hurt: 'Hurt', roll: 'Roll', swords: 'Swords', tuck: 'Shield', giants: 'Giants', bots: 'Bots' },
    names: { g: 'Gravity', jump: 'Jump', walk: 'Walk', air: 'Air steer', airmax: 'Steer limit', pull: 'Pull', kick: 'Catch kick', soft: 'Top speed', rope: 'Reach', refire: 'Reload',
      miss: 'Miss wait', power: 'Pull fade', pullMost: 'Two-rope pull', hard: 'Max speed', breakG: 'Snap turn', near: 'Hold range', landFrom: 'Brake from', landSpeed: 'Brake to',
      gas: 'Tank', refill: 'Refill', hurt: 'Stagger', hurtLegs: 'Legs', hurtFull: 'Down', stagger: 'Stagger time',
      rollBefore: 'Early tuck', rollAfter: 'Late tuck', rollKeep: 'Speed kept', rollMost: 'Too fast', rollLock: 'Miss wait', rollTicks: 'Roll time', rollBurst: 'Burst', rollR: 'Ball size', rollSmall: 'Small time', rollCd: 'Cooldown', rollGround: 'Roll length',
      sword: 'Length', limb: 'Hurt speed', decide: 'Down speed', fly: 'Charge speed', reelFor: 'Reel time', giantCut: 'Neck cut', clashWindow: 'Clash time', cutWindup: 'Windup', tapTicks: 'Tap',
      tuckCone: 'Cover', shotKick: 'Kick', shotMg: 'Gun kick', shotM24: 'M24 kick', shotSpin: 'Spin', shotMgSpin: 'Gun spin', tuckLift: 'Lift',
      fury: 'Fury', sight: 'Sight', sprint: 'Sprint', reach: 'Arms', hold: 'Hold', fell: 'Tree pull', count: 'Count',
      botsK: 'Level', botsC: 'Level', early: 'Timing', misjudge: 'Mistakes', commit: 'Commit', feint: 'Feint', cruise: 'Height', low: 'Gas kept' },
    // the small pictures' bars
    meter: { pull: 'Pull', tank: 'Tank', ground: 'Ground', perch: 'Perch', jump: 'Jump', body: 'Body', window: 'Tuck', cover: 'Cover', shove: 'Hit', mgShove: 'Gun / s' },
    advanced: 'More', reset: 'Reset',
    // which side's bots are stronger, as arrows to the side columns (left: the first side): the whole label is the tooltip
    strong: { kestrel: '◀', even: '=', condor: '▶' }, link: '🔗',
  },
  // the sets, at the foot of the Tune panel: the tiles, the one made the default marked with a star
  presets: { heading: 'Sets', save: 'Save', name: 'Name', makeDefault: '★ Default', rename: 'Rename', del: 'Delete', sure: 'Sure?', copy: 'Copy', copied: 'Copied' },
  tune: {
    heading: 'Tune', done: 'Done',
    under: a => a && a.v != null ? `< ${a.v} m/s · ${a.h} m` : '<', from: a => a && a.v != null ? `${a.v} m/s · ${a.h} m` : '',
    off: 'Tune works in your own battles.',
    run: 'Running', held: 'Paused', speed: 'Full speed|Half|Quarter', watch: 'Watch the bots', watching: 'Watching', prev: 'Previous', next: 'Next', free: 'Free camera',
    score: 'Score', scoreRow: 'Hits|Downs|Fell', copyLink: 'Copy link',
  },
  // Command Mode and the Hagai page (command.js, commandview.js): the command system, concept by Hagai. A side in Armies is five squads of eight
  hagay: {
    btn: 'Command system', hud: 'Command', hint: 'Press Caps Lock: Command Mode', hintTouch: 'Tap Command: the whole room, and orders to every squad',
    mode: 'Command mode', tabs: { soldier: 'Soldier', squad: 'Squad', army: 'Army' }, leave: 'Caps: leave · wheel in: your squad · Tab: mark group', leaveTouch: 'Close to leave',
    time: ({ x = 1 } = {}) => `Time × ${x}`, slow: 'Single player: time slows while you command', online: 'Online: real time · your suit grabs the first star it meets and tucks in',
    squads: 'Squads', squad: ({ n = 1 } = {}) => `Squad ${n}`, all: 'The whole army', groups: 'Mark groups · click one', idle: 'no order',
    given: 'Orders given', none: 'Nothing yet. Pick a squad (5 to 9, 0 for all), hold Q or W and click a star.', undo: 'Ctrl+Z takes back the last order', undoTouch: 'Undo takes back the last order',
    who: ({ n = 0 } = {}) => n ? String(n) : 'army', line: ({ who = '', what = '', where = '' } = {}) => `${who} · ${what}${where ? ' ' + where : ''} · keys`,
    markOnly: ({ m = '' } = {}) => `mark ${m} · no order yet`,
    kinds: { hold: 'hold', storm: 'storm', cover: 'take cover', retreat: 'retreat', watch: 'watch', focus: 'focus', suppress: 'suppress', crouch: 'crouch', free: 'free fire', aim: 'on my aim', holdfire: 'hold fire', split: 'split', regroup: 'regroup', follow: 'follow me', gate: 'rush the gate', spread: 'spread out', lock: 'one block' },
    crouched: 'crouched', suppressing: 'suppressing', halves: 'split',
    bar: { marks: 'Marks · key + click', hold: 'Hold', storm: 'Storm', watch: 'Watch', focus: 'Focus', empty: 'Empty mark', emptyKey: 'click', orders: 'Orders · anywhere', cover: 'Cover', retreat: 'Retreat', go: 'Last mark',
      suppress: 'Suppress', crouch: 'Crouch', fire: 'Fire mode', split: 'Split', regroup: 'Regroup', jump: 'Fly the one you picked', close: 'Close', undo: 'Undo', chord: ({ k = 'P' } = {}) => `In play: hold ${k} with A F E S D C Z X` },
    ourGate: 'Our gate', theirGate: 'Their gate', noMark: 'Lay a mark first', noPick: 'Click one of your soldiers first', back: 'Taken back', ridden: ({ n = '' } = {}) => `You fly ${n} now`,
    frozen: 'Your suit is frozen. Click one of yours, then Enter: you fly them', noJumpOnline: 'Online you keep your own suit', hit: 'Your suit is hit',
    lead: ({ n = '' } = {}) => `Leading squad ${n}`, leadKeys: ({ up = '.', down = ',' } = {}) => `${down} drops · ${up} climbs · Caps: Command Mode`,
    page: {
      eyebrow: 'The command system', heading: 'Hagai', credit: 'Concept by Hagai',
      lead: 'You are the army. Fly one suit, steer a squad, or command all forty, and move between them without leaving the fight.',
      ladder: 'The ladder', today: 'Works today', part: 'Part of it today', next: 'Next',
      rungs: [
        { name: 'Soldier', size: '1', state: 'today', text: 'You fly one suit with your own hands. Your squads keep the last order you gave them.' },
        { name: 'Fragment', size: '4', state: 'part', text: 'Z splits a squad in two, 2-A and 2-B, each taking orders of its own; X joins them again. Leading a half yourself comes next.' },
        { name: 'Squad', size: '8', state: 'today', text: 'Climb one level (. or the Squad tab): your squad keeps shape round you and the view sits wider behind it. Comma drops back.' },
        { name: 'Army', size: '40', state: 'today', text: 'Command Mode: the whole room from outside, every order to all forty or to one squad, and a jump into any of your soldiers. Online too, in real time.' },
      ],
      keys: 'The keys', keyRows: [
        ['Caps Lock', 'Command Mode, open and close (Esc closes it too). Alone, time slows to 0.15 while it is open; online the room keeps real time and your suit grabs a star and tucks in'],
        ['. and ,', 'Climb and drop a level: soldier, squad, army. In Command Mode the wheel does it too (in play the wheel is your weapons), and so do the tabs at the top'],
        ['5 to 9, 0', 'Who: one squad, or 0 for the whole army. Press a split squad\'s key again for its halves, A then B'],
        ['Q + click', 'Hold: go to that star, take it, defend it'], ['W + click', 'Storm: push in and take it, fighting all the way'],
        ['R + click', 'Watch this lane: cover from where they are, fire at whatever crosses the line to the mark'], ['T + click', 'Focus fire: click an enemy (or a spot), everyone who can see him shoots him'],
        ['Click', 'An empty mark of the group you picked: A1, A2, B1 ...'],
        ['A', 'Take cover: behind the nearest star, away from fire'], ['F', 'Retreat: back to the star by your own gate'], ['E', 'Go: attack the last mark laid'],
        ['S', 'Suppressing fire: steady fire to keep their heads down'], ['D', 'Crouch: knees up, a smaller target and a slower suit; again to stand'],
        ['C', 'Fire mode: free fire, on my aim (where you aim), hold fire (not one shot)'], ['Z / X', 'Split the squad into two halves / regroup it'],
        ['Ctrl+Z', 'Take back the last order'], ['Click a soldier, Enter', 'Fly that suit; your own goes back to its bot. When your suit is frozen, Command Mode opens for this by itself'],
        ['Hold P + a letter', 'Every order that needs no place, in normal play, without Command Mode (G is the grenade, so it is P)'],
      ],
      picture: 'A squad told to storm B1', nextHead: 'Coming next',
      nextList: ['Orders by voice: "Two, storm Bravo one."', 'People as squad leaders online, under a human commander', 'The 10 against 10 mode: one squad a side, from soldier to leader', 'Leading a half of a split squad yourself'],
      try: 'Try it', tryNote: 'An Armies battle, forty a side. Press Caps Lock in it.', back: 'Back',
    },
  },
};
/* The key card (Help), and the one list of what a player can do: every action once, with the two or three words that say what it does.
   The card shows them under four heads; Settings > Keys names its rows from the same list (keyLabel). No key is written here: a row's caps are read
   from the live key map for the device in hand (keyCap), so a rebind, a pad or a phone changes the card and nothing else has to.
   A row: id (an action of keys.js, one of FIXED's, or a few together: move, ropes, rolls, orders), name (its row in Settings > Keys), does (the card's words),
   grav (the same in a room with gravity), if (shown only when the battle has it: ropes, blade, swap, scope, style, roll, own, squads, nade: grenades carried, mg: a machine gun, mines: a battle with mines) */
export const KEYCARD = [
  ['Move', [
    { id: 'look', does: 'look' },
    { id: 'move', does: 'crawl · steer in air', grav: 'walk · climb' },
    { id: 'push', name: 'Push', does: 'push off · kick', grav: 'jump' },
    { id: 'grab', name: 'Grab', does: 'grab · brake · swing', grav: 'hold on' },
    { id: 'tuck', name: 'Tuck', does: 'knees up', grav: 'roll a landing' },
    { id: 'ropes', does: 'ropes, a hand each', if: 'ropes' },
    { id: 'setdown', name: 'Upright', does: 'turn upright', if: 'roll' },
    { id: 'rolls', does: 'roll the view', if: 'roll' },
  ]],
  ['Weapons', [
    { id: 'fire', does: 'fire · cut', gunOnly: 'fire', bladeOnly: 'cut' },
    { id: 'blade', does: 'blade · hold to guard', if: 'blade' },
    { id: 'scope', does: 'aim: the rifle\'s sights, the M24\'s scope', if: 'gun' },
    { id: 'use', name: 'Use', does: 'your weapons back, at your crate', if: 'crate' },
    { id: 'use', name: 'Use', does: 'take or leave the machine gun', if: 'mg' },
    { id: 'slots', does: 'a weapon by its number', if: 'swap' },
    { id: 'last', name: 'Last weapon', does: 'the weapon before', if: 'swap' },
    { id: 'nade', name: 'Grenade', does: 'throw a grenade', if: 'nade' },
    { id: 'lay', name: 'Lay a mine', does: 'lay a mine', if: 'mines' },
    { id: 'detonate', name: 'Set off mines', does: 'set off your mines', if: 'mines' },
    { id: 'throw', name: 'Throw', does: 'throw the blade', if: 'blade' },
    { id: 'reload', name: 'Reload', does: 'reload, twice: drop, hold: fill' },
    { id: 'stow', name: 'Hands', does: 'hands free' },
    { id: 'style', name: 'Style', does: 'blade style', if: 'style' },
  ]],
  ['Squad', [
    { id: 'toons', does: 'pick a squad', if: 'squads' },
    { id: 'orders', does: 'order your squad', if: 'squads' },
    { id: 'follow', name: 'Follow me', does: 'follow me', if: 'squadKeys' },
    { id: 'hold', name: 'Hold star', does: 'hold that star', if: 'squadKeys' },
    { id: 'gate', name: 'Rush gate', does: 'rush the gate', if: 'squadKeys' },
    { id: 'spread', name: 'Spread', does: 'spread out', if: 'squadKeys' },
    { id: 'lock', name: 'Lock on', does: 'fly as one block', if: 'squadKeys' },
    { id: 'talk', name: 'Speak an order', does: 'hold, say an order', if: 'voice' },
  ]],
  ['Game', [
    { id: 'help', name: 'Help', does: 'this card' },
    { id: 'ghost', name: 'Ghost', does: 'out of the fight: be a ghost' },
    { id: 'map', name: 'Map', does: 'map' },
    { id: 'mapRange', name: 'Map range', does: 'map: near, middle, all' },
    { id: 'pause', does: 'pause' },
    { id: 'watch', does: 'talk to whoever makes this', if: 'tell' },
    { id: 'mute', name: 'Sound', does: 'sound on or off' },
    { id: 'restart', name: 'Restart', does: 'restart', if: 'own' },
    { id: 'tune', name: 'Tuning', does: 'tuning panel', if: 'own' },
    { id: 'netstat', does: 'network readout', if: 'online' },
  ]],
];
// the rows of Settings > Keys that are one of several on the card: the four of the move keys, the two ropes, the two rolls
const KEY_NAMES = { forward: 'Forward', back: 'Back', left: 'Left', right: 'Right', lineL: 'Rope left', lineR: 'Rope right', rollL: 'Roll left', rollR: 'Roll right',
  reload: 'Reload', slot1: 'Weapon 1 · gun', slot2: 'Weapon 2 · blade', slot3: 'Weapon 3 · M24', slot4: 'Weapon 4 · grenades', squad1: 'Squad 1', squad2: 'Squad 2', squad3: 'Squad 3', squad4: 'Squad 4', squad5: 'Squad 5', squadAll: 'All squads' };
export const keyLabel = id => KEY_NAMES[id] || KEYCARD.flatMap(([, rows]) => rows).find(r => r.id === id)?.name;
// several controls on one row, by the device: a pad has one rope button and no roll, only a phone has an Orders button, only a keyboard has the weapons' numbers and a key a squad.
// a.slots: the numbers this battle's arms answer to (the places in the rules' SLOTS that are carried), all four when not told
// a.watch: the watch is worn, and the wheel held talks to it; without it F5 opens the Tell us form
const TOGETHER = { watch: (f, a) => f === 'key' ? chip(a.watch ? FIXED.watch : FIXED.tell) : '', move: () => kbdMove(), ropes: f => f === 'pad' ? kbd('lineR') : kbd('lineL') + kbd('lineR'), rolls: f => f === 'key' ? kbd('rollL') + kbd('rollR') : '', orders: f => f === 'touch' ? chip(touchName('follow').split(':')[0]) : '',
  slots: (f, a) => f === 'key' ? (a.slots || [1, 2, 3, 4]).map(n => kbd(`slot${n}`)).join('') : '', toons: f => f === 'key' ? chip(squadKeys()) : kbd('toons') };
// a row's key caps for the device in hand, or nothing when that device has no control for it (a phone has no map key, a pad no roll)
// (a phone reaches the card through the pause, whose own row says so: it gets no row for the card itself)
export const keyCap = (id, f = form(), a = {}) => TOGETHER[id] ? TOGETHER[id](f, a) : f === 'touch' && id === 'help' ? '' : f === 'key' ? (FIXED[id] ? chip(FIXED[id]) : KEY[id] ? kbd(id) : '') : (f === 'pad' ? padName(id) : touchName(id)) ? kbd(id) : '';
// the card's markup. a: what this battle has (ropes, gun, blade, swap, scope, style, roll, own, squads, crate, mg, slots), grav (a room with gravity)
export const keyCard = (a = {}) => { const f = form(), has = { ...a, squadKeys: a.squads && f !== 'touch' };
  return KEYCARD.map(([head, rows]) => { const li = rows.filter(r => !r.if || has[r.if]).map(r => [f === 'touch' && r.id === 'fire' && a.gun === false ? chip('Cut') : keyCap(r.id, f, a), (a.grav && r.grav) || (!a.blade && r.gunOnly) || (a.gun === false && r.bladeOnly) || r.does]).filter(([cap]) => cap).map(([cap, does]) => `<li><span class="caps">${cap}</span><span>${does}</span></li>`).join(''); return li ? `<section><h3>${head}</h3><ul>${li}</ul></section>` : ''; }).join(''); };
/* A room with gravity: the HUD's words there. Nothing here is read in a room without gravity.
   s is the pilot's soldier as the sim has it (contact, grab, crawl, line, line2, gas); stunned: a stagger is running */
// what a surface is called: a box by its part (a trunk a giant tore down is a stump; a box with no part, or one this table does not know, is a block); the room's own
// floor, a face that points up, is the ground, and anything else of the room is its edge
export const gravSurfaceKey = (kind, star, ny) => kind === 'star' && star ? (star.part === 'trunk' && star.felled ? 'stump' : Object.hasOwn(WORDS.grav.surface, star.part) && star.part !== 'edge' ? star.part : 'block') : ny >= 0.7 ? 'ground' : 'edge';
export const gravSurface = (kind, star, ny) => WORDS.grav.surface[gravSurfaceKey(kind, star, ny)];
// which of the situations the pilot is in: one word for the hint line
const gravState = (s, stunned) => stunned ? 'stun' : s.contact ? (s.crawl ? 'climb' : s.contact.n.y >= 0.7 ? 'stand' : s.grab ? 'hold' : 'lean') : s.line || s.line2 ? 'rope' : 'air';
// the hint line
export const gravHint = (s, stunned) => { const st = gravState(s, stunned), H = WORDS.grav.hints; return say(st === 'stun' ? H.stun : s.fr && s.fr.legs && st !== 'rope' ? (st === 'air' ? H.hurtAir : H.hurtGround) : st === 'rope' ? H.rope : st === 'air' ? H.air : st === 'stand' ? H.ground : st === 'lean' ? H.lean : H.hold, { gas: s.gas > 0 }); };
// the feed's line for a landing that put a suit down: where: the surface it hit (gravSurface's key), or null
const capital = t => t && t[0].toUpperCase() + t.slice(1);
export const tookDown = (where, who) => { const w = where && (WORDS.grav.tookDown[where] || capital(WORDS.grav.surface[where])); return w ? `${w} took ${who} down` : WORDS.grav.hitHard({ who }); };
// the word by the crosshair for an impact: its tier, and whether a roll took one off
export const gravImpact = e => { const w = WORDS.grav.impact[e.tier] || ''; return e.rolled && e.tier !== 'none' ? `${w} · ${WORDS.grav.rolled}` : w; };
/* What a hit does, in a room with gravity (the forest). The rules are the same in every room (a limb's suit locks, a whole suit is out until it is
   back at its gate), but a forest is not space: there a hit hurts a limb, a suit that is out is down, and it gets back up. Every line the page shows
   in a room with gravity goes through gravSay, which rewrites the frozen words by this table, the most particular phrase first; a room with no
   gravity is never rewritten, so its words are the ones written above and in main.js. The sim's own names (fr.legs, full, freeze, thaw) do not change */
export const GRAV_SAY = [
  ['freezes the whole suit', 'puts the whole suit down'],
  ['through frozen limbs', 'through hurt limbs'],
  ['Frozen shield', 'Hurt, a shield'],
  ['You are frozen', 'You are down'], [/\bfroze your\b/g, 'hurt your'], [/^Your (\w+) froze$/g, 'Your $1 took a hit'],
  ['Legs thawed', 'Legs work again'], ['Legs frozen · no push', 'Legs hurt · no jump'],
  ['ARMS FROZEN', 'ARMS HURT'], ['FROZEN', 'DOWN'],
  [/\b(legs|arms) frozen\b/g, '$1 hurt'], [/\bLegs frozen\b/g, 'Legs hurt'], [/\bArms frozen\b/g, 'Arms hurt'],
  [/\b(head|torso) frozen\b/g, '$1 hurt'],
  [/\bfrozen (body|teammate|enemy|suit|soldier)/g, 'downed $1'], [/\bFrozen (body|teammate|enemy|suit|soldier)/g, 'Downed $1'],
  [/ frozen by /g, ' downed by '], [/\bfull freezes\b/g, 'downs'],
  [/\bfreezes\b/g, 'downs'], [/\bFreezes\b/g, 'Downs'], [/\bfreeze\b/g, 'down'], [/\bFreeze\b/g, 'Down'],
  [/\bfrozen\b/g, 'down'], [/\bFrozen\b/g, 'Down'],
  [/\bthawed you\b/g, 'helped you up'], [/\bthawed\b/g, 'helped up'], [/\bthawing you\b/g, 'helping you up'], [/\bthaw you\b/g, 'help you up'],
  [/\bthaw them\b/g, 'help them up'], [/\bthaws them\b/g, 'helps them up'], [/\bthaw a teammate\b/g, 'help a teammate up'],
  [/\beveryone thaws\b/g, 'everyone gets up'], [/\bthaws\b/g, 'gets up'], [/\bthaw\b/g, 'help up'], [/\bThaw\b/g, 'Help up'],
  [/\bice\b/g, 'steel'], [/\bIce\b/g, 'Steel'],
];
// a line as a room with gravity says it (grav: world.gravity > 0); with none, the line exactly as it came.
// names: the players' and armies' names the line may hold. A name is a name ("Frozen Fox" stays "Frozen Fox"): each is set aside before the rewrite and put back after it
// is this a room with gravity (the forest): the one question every forest word asks
export const gravityOn = w => !!w && w.gravity > 0;
// a line as the page prints it in world w: its armies' names (and any player names given) kept as they are
export const sayIn = (w, t, names = []) => gravityOn(w) ? gravSay(t, true, [...names, ...w.armies.flatMap(a => [a.name, a.short])]) : t;
export const gravSay = (t, grav, names = []) => {
  if (!grav || typeof t !== 'string') return t;
  const kept = []; let s = t;
  for (const n of [...new Set(names)].filter(n => n && s.includes(n)).sort((a, b) => b.length - a.length)) s = s.replaceAll(n, () => `\u0001${kept.push(n) - 1}\u0002`);
  s = GRAV_SAY.reduce((s, [from, to]) => s.replaceAll(from, to), s);
  return s.replace(/\u0001(\d+)\u0002/g, (_, i) => kept[+i]);
};
// a battle's tip: the form here when it names a key, the sim's own words when it does not
export const tipFor = (id, def) => WORDS.brief.tips[id] ? say(WORDS.brief.tips[id]) : def.tip;
// the HUD's blade line: with the real swing on (an experiment), the fighting style of the swing follows it; with it off, nothing does
// with two swords (a room with gravity), the line's first words: how many are still in hand
export const swordsWord = n => n > 1 ? 'Two swords' : 'One sword';
export const bladeWord = (base, style, swingOn) => swingOn && WORDS.style[style] ? `${base} · ${WORDS.style[style]}` : base;
