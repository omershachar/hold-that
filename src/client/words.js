// The words the game builds in code, in one table keyed by the screen they are on. An entry is a string, a function of
// what it needs to know (a), or, when it names a key or a control, { key, pad, touch }: what a keyboard, a pad and a
// phone each read. Nothing here rewrites a sentence written for another device: each form is written out.
// Key names come from the live key map (keys.js), so a rebind reaches every sentence; what cannot be rebound is in FIXED.
// No DOM and no renderer in this file: node --test loads it (test/words.test.mjs).
// Not here: the briefings in src/sim/battles.js (the MCP server reads them too; only the tips that name a key have their
// forms here), the long line of an action in keys.js (its tooltip in Settings > Keys), and the static markup of index.html.
import { KEY, LEFT_MOUSE, readyFor, mirrorKey, enterFor, keyName, kbd, kbdMove, padName, touchName, input } from './keys.js'; import { SET } from './settings.js';

export const form = () => input.pad ? 'pad' : input.touch ? 'touch' : 'key';
// say(entry, a, as): the entry in the form in hand, or in the form named
export const say = (e, a = {}, as = form()) => { const v = e && typeof e === 'object' ? e[as] : e; return typeof v === 'function' ? v(a) : v; };
// the mouse and Esc: on no key map, so named once, here. Played without a mouse (keys.js KEYBOARDS), what the mouse does is on keys, and those are named
const onKey = (ids, mouse) => input.noMouse && ids.every(id => KEY[id]) ? ids.map(id => keyName(KEY[id])).join(' ') : mouse;
export const FIXED = { get fire() { return onKey(['fire'], 'LMB'); }, get blade() { return onKey(['blade'], 'RMB'); }, get scope() { return `hold ${FIXED.blade}`; }, get look() { return onKey(['lookL', 'lookU', 'lookD', 'lookR'], 'Mouse'); }, get kick() { return onKey(['kick'], 'press the wheel'); }, pause: 'Esc', tell: 'F5', netstat: 'Shift+N' };
// the key that skips a step: Enter, unless a key map without a mouse has it for something of the game's. Then the numpad's, or none (and the chip is left out)
const enterKey = () => input.noMouse ? enterFor('skip') : 'Enter';
const key = id => keyName(KEY[id]), chip = t => `<kbd>${t}</kbd>`, wasd = () => ['forward', 'left', 'back', 'right'].map(key).join('');
// the squads' keys as one cap, the first squad's to the one for all of them (5–0 until somebody moves them), and the weapons' numbers the same way
export const squadKeys = () => `${key('squad1')}–${key('squadAll')}`;
// an order's key: his own for it, or the orders' key and its number in the list. (left: the numbers are turned over with the rest when the mouse is in his left hand)
const ORDER_AT = ['follow', 'hold', 'gate', 'spread', 'lock'], orderCaps = id => KEY[id] ? [key(id)] : [key('orders'), keyName(readyFor(SET) === LEFT_MOUSE ? mirrorKey(`Digit${ORDER_AT.indexOf(id) + 1}`) : `Digit${ORDER_AT.indexOf(id) + 1}`)], orderKey = id => orderCaps(id).join(' '), orderChips = id => orderCaps(id).map(chip).join('');
const slotKeys = () => `${key('slot1')}–${key('slot6')}`;
// one sentence for all three, whose chips (kbd, kbdMove) already name the device in hand
const all = f => ({ key: f, pad: f, touch: f });
// counting in words: once, twice, 3 times
export const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
// what the downs' lines read when they are not told (a test reads every entry with nothing in hand)
const downs0 = a => ({ a: 0, b: 0, to: 0, respawn: 5, gates: true, ...a });
// what cuts: the trigger with the blade in hand, the blade's own button otherwise
// (a cut is the fire button with the sword in the hand: out of the hand, the key that draws it comes first. A phone's Sword button draws it and cuts)
const drawKey = () => kbd(KEY.slot2 ? 'slot2' : 'last'), cutKey = a => (a.bladeOut ? '' : drawKey()) + chip(FIXED.fire), cutPad = a => (a.bladeOut ? '' : kbd('last')) + kbd('fire');
const cutTouch = a => a.noCut ? '' : a.claws ? ` · tap ${chip('Claw')}` : a.bladeOut ? ` · tap ${chip('Cut')}` : a.blade ? ` · ${chip(touchName('blade'))} cut` : '';

// three steps of the tutorial whose forms differ by one name only: b is that name
const guardSay = b => `With the sword in your hand, hold ${b} to block.`;
const cutRopeSay = b => `Fire a rope, look along it and ${b} to cut it.`, cutRopeOut = b => `Fire a rope, look along it and cut it with ${b}, the sword in your hand.`;
const gateSay = b => `Fly through the enemy gate. Frozen, ${b} jumps you to a squadmate.`;

// Modes: "3 bots", "1 bot"; and who is against whom, from how many are on each side
const botsLine = n => `${n} ${n === 1 ? 'bot' : 'bots'}`;
const aSide = a => { const o = a.ours ?? 4, t = a.theirs ?? o; return o === t ? `${o} a side` : `${o} against ${t}`; };
const sidesLine = a => { const o = a.ours ?? 6, t = a.theirs ?? 6; return `${o > 1 ? `You and ${botsLine(o - 1)}` : 'You'} against ${t === 1 ? 'one bot' : t}`; };

// the line under the real swing's row in Settings
const SWING_LINE = 'The sword sweeps the way you move it and takes a moment to land. Press again as a swing ends to chain the next. An experiment: it may change or go away';
export const WORDS = {
  // Headings and buttons: the small line above (eyebrow), the heading, and what each button is called on that screen.
  // index.html names the entry (data-w="pause.resume") and carries the same words, for the moment before main.js fills it in. One action has one name on every screen:
  // Start, Back, Main menu, Play again, Resume, Leave room. "Back to the room" and "Back to Multiplayer" say where they go, which is not where Play again goes
  // name: the game's name, in the two words the wordmark colours apart; joined by a space, it is the page's title. This is the one place it is written for the game's own screens
  // the games that wait on a roof (gameplay.js): the name by its marker and as it begins, what it is played to, and how it ends
  games: { name: { duel: 'Duel', team: 'Team Deathmatch', flag: 'Capture the Flag' }, to: n => 'First to ' + n, go: 'Fight', won: 'You won', lost: 'You lost', left: 'You left' },
  // by a seat (src/sim/seat.js)
  vine: all(() => `${kbd('lineR')} Hold to take the vine`),
  sit: all(() => `${kbd('use')} Sit`), sitBtn: { down: ['Sit', 'down'], up: ['Stand', 'up'] },
  // the police's car, driven by you (driveplay.js)
  car: { take: { wheel: all(() => `${kbd('use')} Drive`), mate: all(() => `${kbd('use')} Ride`), top: all(() => `${kbd('use')} Hang on`) },
    keys: { wheel: all(() => `${kbd('push')} up · ${kbd('tuck')} down · ${kbd('use')} out`), mate: all(() => `${kbd('push')} climb on top · ${kbd('use')} out`), top: all(() => `${kbd('push')} jump off · ${kbd('use')} get in`) }, slip: all(() => 'Slipping') },
  ride: { title: 'Two in the police car', rule: 'One drives. The other sits beside, or hangs on top.' },
  chase: { held: 'They have you', hidden: 'Out of sight', end: { caught: ['Caught', ''], broke: ['Run', 'Your hands are cuffed.'], jail: ['Jail', ''], still: ['Jail', 'You are still here.'], hands: ['Your hands', 'He broke them. No more ropes.'], out: ['Out', ''], free: ['Free', 'They gave up. For now.'], cuffed: ['Cuffed', 'Your friend can still free you.'], mate: ['Your friend is cuffed', 'Stand close to free them.'], loose: ['Free again', ''], lost: ['Both caught', 'Again in a moment.'], pair: ['You both got away', 'Again in a moment.'] },
    you: 'you', after: 'Police after', wanted: 'Wanted',
    call: { ring: ['Calling the police', w => w], come: ['Police on the way', w => 'For ' + w], hunt: ['Police after', w => w], held: ['Arrested', w => w], jail: ['In jail for good', w => w], you: ['Police after you', () => ''] },
    pull: 'Break free',
    // what they say to him, one after another each time (chaseplay.js speaks them and writes them): shouted after him, thrown down, eye to eye, as the cuffs go on, dragged up, at the car, in it, walked to his cell and thrown in, and when he has got away and is caught again
    // to be let out of the cell he says these to the guard, one a press; the guard's answer, and the street
    sorry: { ask: 'Tell the guard', key: () => kbd('use') },
    says: { sorry: ['I am sorry.', "I won't do it again.", 'I am a piece of shit.'], agreed: ['Yes, you are.'], saw: ['I saw that, asshole!', 'Hey! What the fuck did you just do?', 'You hit him! Stay right there!'], stop: ['Stop right there, asshole!', 'Get back here, you little shit!', "You can't run forever!", 'Police! On the ground, now!', 'You are so fucked!'], down: ['Get on the fucking ground!', 'Stay down, you piece of shit!'], look: ['Look at me. Look at me!', 'Eyes on me, asshole.'], threat: ["I'm going to fuck you up.", "You're fucked. You hear me?", 'Nobody is coming for you.'],
      cuffs: ["You're under arrest, you piece of shit!", "You're under arrest, asshole. Hands behind you!"], up: ['Get up! Move your ass!', 'On your feet, shithead!'], car: ['Get in the fucking car!', 'Get in, asshole!'], broke: ["He's loose! Get that asshole!", 'Stop him!'], again: ['You think you can run from me?', 'Big mistake, asshole.', 'Now I am really going to hurt you.'],
      ride: ['Shut up back there.', 'We got the little shit. Bringing him in.', 'Take a good look outside. You will not see it again.', 'Crying already?', 'Enjoy the ride, asshole.', 'Nobody runs from us. Nobody.', 'I hope you like small rooms.'], sit: ['Sit the fuck down!', 'Touch that cage again. Try me.', 'Hands off the bars!'], walk: ['Keep walking, shithead.', 'Move your ass!'], desk: ['Another one? Cell one. Throw the key away.', 'Look who stopped running.'], cell: ['Rot in there, you piece of shit.', 'Welcome home, asshole.'],
      // in the cell: the guard as he passes the bars, and the one who shares it, in this order and once (hurt: after they broke his hands)
      // a rope on the guard: as he comes in, while they beat him (film: the one with the phone), and going out, said into the dark
      rope: ['You want to play, asshole?', 'Open it. Open the fucking door!'], beat: ['Give me those hands!', 'Not so fast now, are you?', 'Stay down, you piece of shit!', 'You like ropes? You like ropes?!', 'Again. Hit him again!'], film: ['Smile for the camera, shithead!', 'Hold him still, I am filming.'], left: ['Throw a rope now, asshole.', 'Clean yourself up. You look like shit.'],
      pass: ['Still here? Good.', 'What are you looking at, asshole?', 'Sleep well, shithead.', 'Nobody asked about you today.', 'Get away from the bars!'], mate: ['First night?', 'I ran too. Three of them, same as you.', 'Do not throw a rope at him. He breaks hands.', 'The door only opens for them.', 'You get used to the light.'], hurt: ['I told you.', 'Can you move your fingers?', 'Lie still. They like it when you move.'] },
    mate: 'Friend', mateCuffed: 'Free them', cuffed: 'Cuffed', cutting: 'Hold on' },
  // two players on one machine (duo.js)
  duo: { title: 'Two players', ways: ['Together', 'Against each other'], games: { police: 'The police', city: 'The Open City', roofs: 'The Rooftops', ride: 'The police car', sword: 'Sword duel', playground: 'Playground' }, who: ['Left: player 1', 'Right: player 2'], with: [{ mouse: 'Keyboard and mouse', keys: 'Keyboard only', pad: 'Controller' }, { keys: 'Keyboard', pad: 'Controller' }], mouse: 'The mouse looks, its buttons are the hands: sword, ropes.',
    // the controller's line: found (its name shortened; odd: with no standard layout), not yet, not yet on a page that is not https, and on a page that may not ask at all
    found: name => `Found: ${name}.`, odd: 'Its buttons may be in other places.', press: 'Press a button on the controller.', plain: 'Nothing happens? Open the game on https or localhost.', deaf: 'This page cannot use controllers. Open the game on https or localhost.',
    gone: ['Player 1: controller lost', 'Player 2: controller lost'], again: 'Turn it on and press a button. Or play on with these keys:', useKeys: 'Use the keyboard', own: 'One keyboard or two: each player keeps to their own keys.',
    // a game's one line: played together, and against each other
    rules: { police: ['Three of them hold you and you are cuffed. Your friend frees you by standing close. Stay out of sight together and you both get away.'], playground: ['A street, walls and ropes, and nobody after you.'], city: ['The whole city, the two of you.'], roofs: ['Roofs, ropes and a police car, the two of you.'], ride: ['One drives, the other rides.'], sword: ['Two against two, swords only. First to five.', 'One against one, swords only. First to five.'],
      duel: ['Two against two. First to five.', 'One against one. First to five.'], survival: ['Hold the fort together. Ten waves.'], army: ['You are both in the same army.'], command: ['You share one army, against targets that never fight.'], any: ['You are on the same team.', 'You each have a team.'] },
    does: { move: 'Move', look: 'Look', run: 'Run', jump: 'Jump', hands: 'Left and right hand: sword, ropes', roll: 'Crouch, or roll as you land', stow: 'Sword away, or out again', ropes: 'Ropes, with the sword out', rope: 'Rope, with the sword out', kick: 'Kick', use: 'Into the car, or out' },
    doesSpace: { run: 'Hold on', jump: 'Push off', hands: 'Left and right hand: weapon, ropes', roll: 'Tuck', stow: 'Weapon away, or out again', ropes: 'Ropes', rope: 'Rope' }, doesDojo: { run: 'Both hands on the sword', roll: 'Crouch' },
    start: 'Start', wait: 'Getting ready', back: 'Back', paused: 'Paused',
    // a screen each: the second player's window, where it goes, and that it is waiting
    screens: ['One screen', 'Two screens'], open: 'Open the second screen', allow: 'If the browser asks to see your screens, choose Allow', place: 'Drag player 2\'s window to the other screen and click it', two: 'Player 2' },
  // two players on two computers (pair.js): the link, what is waited for, and why there is no session
  pair: { talk: { hint: () => `Hold ${key('talk')} to talk`, you: 'You', listening: 'Listening', none: 'Heard nothing', far: 'Too far away to be heard', ask: 'Allow the microphone', nomic: 'No microphone allowed', plain: a => a ? `To talk, open ${a}` : 'To talk, open this page by its https address' },
    far: 'Two computers', invite: 'Play here with a friend', send: 'Send this link to your friend. Only the two of you can come in.', copy: 'Copy', copied: 'Copied', wait: 'Waiting for your friend', here: 'Your friend is here. Either of you can start.', link: 'Connecting', away: 'Your friend is gone. The game waits.', paused: 'Your friend paused', fresh: 'A new session', reload: 'Load again',
    no: { full: 'Two are in this session already.', gone: 'This session is over.', busy: 'No room for another session now.', elsewhere: 'You opened this session on another page.', version: 'The two of you have different versions of the game.' } },
  title: { name: ['Hold', 'That'], play: 'Play', modes: 'Modes', mode: 'Mode', map: 'Map', prev: 'Previous', next: 'Next', multiplayer: 'Multiplayer', sandbox: 'Sandbox', sandboxLine: 'Alone in a small cube with every weapon, to try the keys', playground: 'Playground', chase: 'Run from the police', pair: 'Two players', city: 'City', cityLine: 'Swing between towers and climb them', training: 'Training', first: 'First flight', tutorial: 'Full training', practice: 'Practice', sword: 'Sword duel', swordLine: 'One against one in the Dojo, swords only', help: 'Help', lab: 'Bot Lab', board: 'Board', settings: 'Settings', teaser: 'Teaser',
    // the sub-lines under Training's and Extras' items: what each one starts, in a few words
    firstLine: 'Five short steps: look, push off, catch, shoot, the gate', tutorialLine: 'Every move, one lesson at a time', practiceLine: 'Free practice: shoot, kick and hold the balls',
    extras: 'Extras', labLine: 'Watch the bots think, and jump into one',
    // the strip under the menu: whose game it is first, then the Credits page
    by: 'Made by', credits: 'Credits', flyIn: 'Fly in' },
  // the Credits page (credits.js): the contributors first, each a row with a picture (pic: a file in public/; none: the initial), the owner the first of them; then what the game is built with. Names are as their people write them
  credits: {
    eyebrow: 'Thank you', heading: 'Credits', owner: 'Omer Shachar', ownerRole: 'Designed and built the game',
    people: 'Contributors', made: 'Built with', source: 'The code is on GitHub', sourceWhere: 'github.com/omershachar/hold-that', licence: 'Hold That is free software under the MIT licence.', licences: 'Read the licence', back: 'Back',
    rows: [
      { who: 'Omer Shachar', what: 'Designed and built the game', pic: 'people/omer.png', href: 'https://github.com/omershachar' },
      { who: 'Claude, by Anthropic', what: 'AI did most of the work: the code, the graphics, the sounds, the music and the words', href: 'https://claude.com/claude-code' },
      { who: 'Hillel', what: 'Gameplay and feel: how a body moves, pushes and catches in the physics', href: 'https://github.com/hillelron2001-netizen' },
      { who: 'Zohar', what: 'The idea for left-handed play, and for playing with the keyboard alone, on a laptop with no mouse' },
      { who: 'Hagai', what: 'Broke the game with a command control far too complicated for it, and so found the deeper bugs in its foundations' },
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
  // Modes: the one screen a single-player battle is set up on: a card a mode, a card a room, and the few choices left, with Start always live.
  // A fight's name is the rules' own (MODES); the two cards the rules have no one name for are named here. Every number in a line comes from the rules' tables (setupscreen.js, chooser.js)
  modes: {
    heading: 'Modes', start: 'Start', back: 'Back',
    room: 'Map', side: 'Your side', arms: 'Arms', bots: 'Bots', ropes: 'Ropes', teams: 'Teams',
    // how long a frozen bot's body stays in the room (the duel and the team fights): a choice's name from its seconds (a.s; none: the mode's own), and the line under the row
    bodies: 'Bodies stay', bodiesOpts: a => `${a.s ?? a.normal ?? 60} s`, nades: 'Grenades', nadesOpts: a => a.on ? 'On' : 'Off', mines: 'Mines', minesOpts: a => a.on ? 'On' : 'Off', fireRate: 'Fire rate', rates: { 0.5: 'Slow', 1: 'Normal', 1.5: 'Fast', 2: 'Max' }, mags: 'Magazines', magsOpts: a => a.n ? `${a.n}` : 'Endless', magsNote: 'How many each gun starts with, the one in it too, and the most you can carry. The M24 gets two of five rounds.', bodiesNote: 'Frozen bots float this long. Grab one as a shield, or for its weapons.',
    names: { army: 'Armies', hull: 'The Hull', command: 'Command Range' },
    // a card's one line: what you do and how many a side. a: ours and theirs (how many), scoreTo, waves
    cards: {
      army: a => `Two armies, ${a.ours ?? 40} a side. Freeze them all or take their gate.`,
      duel: a => `One against one. First to ${a.scoreTo ?? 5}.`,
      tdm: a => `${aSide(a)}. First to ${a.scoreTo ?? 30} freezes.`,
      ctf: a => `${aSide(a)}. Bring their flag home.`,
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
      gun: a => `Gun: a shot every ${a.n ?? 0} s`, m24: a => `M24: a shot every ${a.n ?? 0} s, dead straight when braced`, pistol: a => `Handgun: three shots a pull, a pull every ${a.n ?? 0} s`, blade: a => `Sword: a cut every ${a.n ?? 0} s`, grenade: a => `${a.n ?? 0} grenades, a ${a.m ?? 0} s fuse`,
      shotgun: () => 'Two-round wide blast, short range, slowest reload.', own: () => 'Every soldier carries their own', deal: a => `The bots are issued: ${(a.n || []).join(', ')}`, swap: a => `A new pick is in your hands within ${a.n ?? 0} s of a suit`,
    },
  },
  // the board everybody shares (board.js). why: what stopped a change, by the server's word for it
  board: { heading: 'Board', name: 'Your name', tags: 'Who it is for', back: 'Back', bare: 'Nothing here yet. Press a plus.', areas: { draft: 'Drafts', todo: 'To do', doing: 'Doing', done: 'Done' }, addTo: ({ area = '' } = {}) => `A new note in ${area}`, save: 'Keep', cancel: 'Cancel', away: 'Put away', close: 'Close', copyLink: 'Copy link', linkCopied: 'Link copied', linkGone: 'That note is not on the board any more.', gone: 'Put away.', undo: 'Bring it back', undoMove: 'Undo', moveTo: 'Move to', older: ({ n = 0 } = {}) => `${n} older`, nobody: 'Somebody', live: 'Live', history: 'History', link: 'link', today: 'today', days: ({ n = 0 } = {}) => `${n} d`, parts: { board: 'Board', watch: 'Slab', tell: 'Tell us', bots: 'Bots', rooms: 'Rooms', ghost: 'Ghost', lab: 'Bot Lab', touch: 'Phone and pad', arms: 'Arms', look: 'Look', menu: 'Menus', friends: 'Friends' }, say: 'Answer', says: ({ n = 0 } = {}) => n === 1 ? '1 answer' : `${n} answers`,
    voiceNote: 'Voice note', voice: { record: 'Say it', stop: 'Stop', discard: 'Discard', send: 'Send', pause: 'Pause', play: ({ s = '' } = {}) => `Play, ${s}`, asking: 'Allow the microphone to go on.', none: 'This browser cannot record here. Type it instead.', blocked: 'The microphone is blocked. Allow it for this page, or type it instead.', nomic: 'No microphone found. Type it instead.', empty: 'Nothing was recorded. Try again, or type it.', big: 'That recording is too long. Keep it under a minute.', sending: 'Sending…', often: 'Too many recordings. Wait a few minutes.', lost: 'No connection. The recording was not sent.' },
    newLane: 'A new column', laneName: 'Name of the column', laneAdd: 'Add', unlane: ({ area = '' } = {}) => `Take ${area} away`, zoomIn: 'Closer', zoomOut: 'Farther', fit: 'Fit all', real: 'Full size',
    why: { full: 'The board is full. Put something away first.', lanes: 'There are enough new columns. Take an empty one away first.', same: 'There is a column with that name.', busy: 'Move its notes out first.', lane: 'That column was taken away.', gone: 'Somebody put that note away.', changed: 'Somebody changed this note while you wrote. Close it again to use yours.', since: 'Somebody changed it since.', often: 'Too many changes. Wait a few minutes.', lost: 'No connection. It was not kept.' } },
  news: { open: 'What\'s new', eyebrow: 'The latest versions', eyebrowAll: 'Every version', heading: 'What\'s new', all: 'Every version', back: 'Back' },
  // the download panel, from a version in What's new (getgame.js). Each step is true of what desktop/package.json builds: the files are not signed, and nothing here ever turns a system's protection off
  get: {
    open: 'Download', openLabel: v => `Download version ${v}`, eyebrow: 'Download', heading: v => `Version ${v}`, pick: 'Your computer', go: 'Download', back: 'Back', how: 'How to install', know: 'Good to know',
    kinds: { win: 'Windows', appimage: 'Linux AppImage', deb: 'Linux .deb', mac: 'Mac' }, systems: { win: 'Windows', linux: 'Linux', mac: 'Mac' }, size: mb => `${mb} MB`, about: mb => `about ${mb} MB`,
    missing: ({ system, last }) => `This version has no ${system} file.${last ? ` The newest one with it is ${last}.` : ''} The latest version plays in the browser.`,
    from: 'The file comes from this project\'s releases on GitHub. It is not signed, so your computer may warn you. Go on only with a file from there.',
    phone: 'This download is for a computer, not a phone or a tablet.', phonePlay: 'On this device, play in the browser. It has the latest version.',
    steps: {
      win: () => [{ text: 'Close Hold That if it is open. Then open the file you downloaded.' }, { text: 'Windows may stop it, because the file is not signed. Press More info, then Run anyway.' }, { text: 'Follow the installer. It puts Hold That on the desktop and in the Start menu.' }],
      appimage: file => [{ text: 'Open a terminal in the folder with the file.' }, { text: 'Let the file run:', code: `chmod +x ${file}` }, { text: 'Start the game:', code: `./${file}` }, { text: 'On Ubuntu or Debian, if it does not start, take the .deb instead.' }],
      deb: file => [{ text: 'For Ubuntu and Debian. Open a terminal in the folder with the file.' }, { text: 'Install it:', code: `sudo apt install ./${file}` }, { text: 'Start Hold That from your apps.' }],
      mac: () => [{ text: 'You need a Mac with an Apple chip (M1 or newer).' }, { text: 'Open the file and drag Hold That to Applications.' }, { text: 'Open Hold That. The Mac may stop it, because Apple has not checked it.' }, { text: 'Then go to System Settings, Privacy & Security, and press Open Anyway. If it is not there, play in the browser.' }],
    },
    replaces: 'It takes the place of the version you have.', beside: 'It runs from its own file. A version you installed stays.',
    saves: 'Your saves and settings stay.', savesOlder: 'Your saves and settings stay, but an older version may change a few settings.',
    offline: 'It is too old to play online with today\'s version.', noUpdate: 'It does not update itself. For a new version, download again.',
  },
  // the desktop app only, beside the version on the title: a newer version that is out, the button that fetches it (again: after a fetch that failed), the fetch as it runs, and the version fetched. On a Mac it is only named
  update: {
    ready: ({ version }) => `Version ${version} is ready. It installs when you close the game.`, out: ({ version }) => `Version ${version} is out.`, button: 'Update', again: 'Try again',
    fetching: ({ version, percent }) => percent == null ? `Fetching version ${version}.` : `Fetching version ${version}: ${percent}%`, failed: ({ version }) => `Version ${version} was not fetched.`,
  },
  // the key card (Help): a small see-through window of keys over the battle. Its rows are KEYCARD, below the table. more: where the how and why is taught; shut: what closes it in a battle
  help: { heading: 'Keys', back: 'Back', more: 'Training shows you how.',
    shut: { key: () => `${KEY.help ? `${chip(key('help'))} or ` : ''}${chip(FIXED.pause)} closes`, pad: () => `${chip(padName('help'))} closes`, touch: '' } },
  mp: { eyebrow: 'Shared room', heading: 'Multiplayer', back: 'Back', disconnect: 'Back', start: 'Start', leave: 'Leave room', swingOn: 'Real swing: on', noRopes: 'no ropes', endlessRopes: 'endless ropes', fireRate: a => `${a.name ?? ''} fire rate`, copyLink: 'Copy link', linkCopied: 'Link copied', share: 'Come and play with me', joining: a => `Joining room ${a.code ?? ''}…`, lost: 'Connection lost, trying again…', roomGone: 'That room has closed or the code is wrong.', lostEnd: 'Lost the connection to the room.' },
  // the network readout of an online battle (Shift+N, netstat.js): what this page sees of its connection, the last 2 s. Before the slash the mean, after it the worst
  netstat: { head: 'Network', wait: 'measuring…', rows: m => [['Ping', `${m.rtt} ms`], ['Jitter', `${m.jit} ms`], ['Snapshots', `${m.gap} / ${m.gapMax} ms`], ['Picture jump', `${m.corr.toFixed(2)} / ${m.corrMax.toFixed(2)} m`], ['Frames', `${m.fps} a second`], ['Commands', `${m.hz} a second`]] },
  // modes: after the training, on to the Modes screen; coop: an army battle in a shared room, by its number (a: n); against: a team fight's sides, yours first (a: ours, theirs)
  end: { modes: 'Modes', army: 'Armies', coop: a => `Co-op ${a.n ?? 1}`, against: a => `${a.ours ?? 4} against ${a.theirs ?? 4}`, again: 'Play again', againArena: 'Play again', toRoom: 'Back to the room', toMp: 'Back to Multiplayer', menu: 'Main menu' },
  // the last freeze of a battle, shown again as it ends (lastkill.js), and the clip of it. tag: over the caption, `final` when that freeze ended the battle; line: who did it to whom
  // (a: by, who, full; by is empty when nobody did); with: what did it, by lastkill.js's names; grav: the same in a room with gravity, where nothing freezes. skip: the way out.
  // watch: the end screen's button when the replay was not shown; again: when it was. save, share: the clip, and the phone's share sheet once the file is made
  // the debrief under the verdict (debrief.js): the tiles' names, in a room with gravity where nobody freezes too (grav); usual: under a number, the player's own mean in battles of the
  // kind; first: under it when there is none yet; time: the line of the battle, its marks (a: t, weapon); kept: what is kept and where
  debrief: { kills: 'Freezes', outs: 'Times out', acc: 'Accuracy', head: 'Head hits', knife: 'Sword hits', gravKills: 'Put down', gravOuts: 'Times down',
    usual: a => `usual ${a.v ?? 0}`, first: 'no usual yet', best: 'your best', time: 'The battle', killMark: a => `${a.t ?? '0:00'} · you got one${a.weapon ? ` · ${a.weapon}` : ''}`, outMark: a => `${a.t ?? '0:00'} · you were out${a.weapon ? ` · ${a.weapon}` : ''}`,
    kept: a => a.n > 1 ? `Compared with your last ${a.n} battles of this kind, kept on this device.` : a.n === 1 ? 'Compared with your last battle of this kind, kept on this device.' : 'Kept on this device, for the next one.', more: 'All numbers' },
  replay: {
    tag: { final: 'Final freeze', last: 'Last freeze' }, line: a => !a.by ? `${a.who} ${a.full ? 'frozen' : 'disabled'}` : `${a.by} ${a.full ? 'froze' : 'disabled'} ${a.who}`,
    grav: { tag: { final: 'Final blow', last: 'Last blow' }, line: a => !a.by ? `${a.who} went down` : `${a.by} put ${a.who} down`, watch: 'Watch the last blow' },
    with: { shotgun: 'Shotgun', gun: 'Flash gun', m24: 'M24', pistol: 'Handgun', mg: 'Machine gun', blade: 'Sword', thrown: 'Thrown sword', grenade: 'Grenade', back: 'Their own shot, sent back' },
    skip: { key: 'Any key: skip', pad: 'Any button: skip', touch: 'Tap: skip' },
    quick: { key: 'Space: pause · any other key: back', pad: 'Any button: back', touch: 'Tap: pause' },
    studio: { play: 'Play', pause: 'Pause', prev: 'One step back', next: 'One step on', close: 'Back to the fight', where: 'Where in the replay', look: 'Drag to look round · wheel to come nearer', note: 'What is wrong here?', send: 'Send', sending: 'Sending', sent: 'Sent, with this picture', failed: 'It did not arrive. Send it again' },
    none: 'Nothing to replay yet', online: 'Replay works in your own battles only', watch: 'Watch the last freeze', again: 'Watch again', save: 'Save the clip', saving: 'Making the clip', share: 'Share the clip', saved: 'Clip saved', cut: 'No clip. The game left the screen', failed: 'No clip. This browser cannot record',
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
      0: { key: () => `Tuck with ${key('tuck')} and come at them feet first: your legs take the hits. Order a squad to hold a star (${orderKey('hold')}) and they will shoot from cover.`,
        pad: () => `Tuck with ${padName('tuck')} and come at them feet first: your legs take the hits. Order a squad to hold a star (${padName('hold')}) and they will shoot from cover.`,
        touch: () => `Tap ${touchName('tuck')} and come at them feet first: your legs take the hits. Order a squad to hold a star (Orders) and they will shoot from cover.` },
      1: { key: () => `Their commander chases what it sees. Send one squad loud around a flank (${orderKey('spread')}), and when their guards leave the gate, rush it with another (${orderKey('gate')}). Four corners, then one through.`,
        pad: () => `Their commander chases what it sees. Send one squad loud around a flank (${padName('spread')}), and when their guards leave the gate, rush it with another (${padName('gate')}). Four corners, then one through.`,
        touch: 'Their commander chases what it sees. Send one squad loud around a flank (Orders), and when their guards leave the gate, rush it with another (Orders). Four corners, then one through.' },
      command: { key: () => `Look at a star and press ${orderKey('hold')}: your squad goes there and holds it. ${orderKey('follow')} calls them back to you.`,
        pad: () => `Look at a star and press ${padName('hold')}: your squad goes there and holds it. ${padName('follow')} calls them back to you.`,
        touch: 'Look at a star and give an order (Orders): your squad goes there and holds it.' },
      tdm: { key: () => `A frozen body is cover you can carry: drift into one, hold ${key('grab')}, and it drifts with you. Push off it to send it one way and yourself the other.`,
        pad: () => `A frozen body is cover you can carry: drift into one, hold ${padName('grab')}, and it drifts with you. Push off it to send it one way and yourself the other.`,
        touch: () => `A frozen body is cover you can carry: drift into one, hold ${touchName('grab')}, and it drifts with you. Push off it to send it one way and yourself the other.` },
      ctf: { key: 'Throw the flag to a teammate further down the room (the sword key while carrying). Touch your own dropped flag to send it home.',
        pad: () => `Throw the flag to a teammate further down the room (${padName('blade')} while carrying). Touch your own dropped flag to send it home.`,
        touch: 'Throw the flag to a teammate further down the room (hold the Flag button while carrying). Touch your own dropped flag to send it home.' },
      survival: { key: () => `A head or torso hit shatters a Drifter. Brutes take two. Hold ${key('grab')} next to a frozen teammate for a second and a half to thaw them; everyone thaws between waves.`,
        pad: () => `A head or torso hit shatters a Drifter. Brutes take two. Hold ${padName('grab')} next to a frozen teammate for a second and a half to thaw them; everyone thaws between waves.`,
        touch: () => `A head or torso hit shatters a Drifter. Brutes take two. Hold ${touchName('grab')} next to a frozen teammate for a second and a half to thaw them; everyone thaws between waves.` },
    },
  },
  // the notes under three settings. A desktop reads the keyboard's whatever is in hand, as it always has
  settings: {
    eyebrow: 'Suit fitting', heading: 'Settings', back: 'Back',
    trim: { key: () => `In the air ${wasd()} steers a little. Off: a flight is a straight line, by the book`, pad: () => `In the air ${padName('forward').replace(' ↑', '')} steers a little. Off: a flight is a straight line, by the book`, touch: () => `In the air the ${touchName('forward').replace(' ↑', '')} steers a little. Off: a flight is a straight line, by the book` },
    // the real swing, an experiment: the line under its row
    swing: { key: () => SWING_LINE, pad: () => SWING_LINE, touch: () => SWING_LINE },
    hints: { key: 'What you can do right now, in your own keys', pad: 'What you can do right now, in your own keys', touch: 'What you can do right now, by the buttons on screen' },
  },
  pause: {
    // a watcher pauses nothing, so their menu's heading says what they are doing and has no small line above it. Whoever is
    // in a room on a server, seated or watching, reads Leave room on the button that takes them out of it; alone it is Main menu
    cops: n => n ? `Call the police (${n} here)` : 'Call the police', eyebrow: 'Hold position', eyebrowWatching: '', heading: 'Paused', headingWatching: 'Watching', resume: 'Resume', settings: 'Settings', replay: 'Last strike', help: 'Help', leave: 'Main menu', leaveRoom: 'Leave room',
    watching: { key: `The battle goes on. ${FIXED.pause} to go back.`, pad: `The battle goes on. ${FIXED.pause} to go back.`, touch: 'The battle goes on. Tap outside to go back.' },
    online: 'The battle goes on. You hold still.',
    alone: 'The battle waits for you.',
    restart: 'Restart', sure: 'Sure?',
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
    say: { 'app-cops': ['police', 'cops', 'the police'], 'cops-on': ['police after me', 'more police', 'add police', 'more cops', 'add a cop', 'call the police'], 'app-whom': ['wanted', 'tag', 'go after', 'police after'], 'cops-off': ['no police', 'police away', 'no cops', 'send them away'], run: ['run away', 'the chase'], 'app-suit': ['suits', 'clothes', 'uniform', 'uniforms'], ours: ['our colour', 'my colour', 'team colour'], theirs: ['enemy colour'], plain: ['undress', 'normal suits'], mags: ['magazine', 'ammo', 'bullets'], bodies: ['bodies', 'frozen bodies'], mapRange: ['map range', 'map zoom', 'map size'], free: ['always listen', 'listen to me'], freeze: ['freeze', 'freeze them', 'freeze time', 'stop time', 'stop everyone', 'everybody stop', 'everyone stop'], thaw: ['unfreeze', 'let go', 'start time', 'freeze off', 'everybody go', 'release them', 'melt'], with: ['with you', 'friends', 'friend', 'teammates', 'my team', 'allies', 'ours'], against: ['against you', 'enemies', 'enemy', 'bad guys', 'theirs', 'against'], skill: ['difficulty', 'bots', 'smarter', 'level'], gravity: ['heavy', 'weight'], endless: ['endless', 'no limit', 'forever'], clear: ['empty the room', 'clear the room', 'everybody out', 'empty', 'remove everyone'], mend: ['heal', 'heal me', 'fix me'], nades: ['grenade', 'bombs'], mines: ['mine'],
      'app-friends': ['rooms', 'online rooms', 'play with friends'], newroom: ['new room', 'make a room', 'create a room', 'invite friends'], begin: ['begin', 'start the room'], out: ['leave room'], 'app-room': ['rooms', 'where'], 'app-places': ['place', 'places'], 'app-sand': ['sandbox', 'sand'], 'app-people': ['bots', 'men'], 'app-world': ['the world'], 'app-me': ['myself'], 'app-try': ['new things'], 'place-cube': ['enter the sandbox', 'the sandbox room', 'small cube'], 'place-dojo': ['the dojo'], 'place-city': ['the city'], 'place-opencity': ['the open city'], 'place-rooftops': ['the rooftops', 'roofs'], 'ping-ride': ['police car', 'the car'], 'ping-great': ['great tree', 'the tree', 'big tree'], 'app-kit': ['arms', 'weapons', 'weapon', 'guns'], 'room-steel': ['cube', 'steel'], 'room-sphere': ['sphere'], 'room-deep': ['deep'], 'room-hull': ['the ship deck'], 'arms-standard': ['gun and sword', 'gun and knife'], 'arms-guns': ['only guns'], 'arms-blades': ['swords', 'only swords', 'blades', 'knives', 'only knives'], 'arms-sniper': ['rifle', 'rifles', 'snipers'], 'arms-grenadier': ['grenadiers'], 'arms-all': ['everything', 'all the weapons'], 'arms-mixed': ['mix'],
      'app-play': ['game'], again: ['restart', 'try again', 'start over', 'start battle', 'restart battle'], pause: ['stop', 'wait', 'pause the game'], resume: ['continue', 'go on'], leave: ['quit', 'leave', 'exit', 'main menu'], all: ['screen', 'all'], rings: ['circles'], preview: ['circles'], comic: ['comic look', 'comics', 'comic book'], musicOn: ['song'], music: ['music', 'music volume'], sfx: ['sound', 'sounds'], sens: ['mouse'], fov: ['wide view', 'field of view'], quality: ['graphics'], 'mode-hull': ['hull'], 'mode-tdm': ['deathmatch', 'team death match', 'death match', 'team deathmatch'], 'mode-ctf': ['capture flag', 'flag', 'flags'], mapTurn: ['map turning', 'turning map'], 'to-mp': ['online'], 'to-news': ['news'], 'to-help': ['keys'], note: ['send a note', 'take a note', 'tell us something'] },
    open: 'One moment', listen: 'Let go to send', sent: ['On its way', 'Press to undo'], going: ['Sending'], us: 'Send it to us', saved: ['Saved'], kept: ['Kept', 'Press to undo'], undone: ['Taken back'], failed: ['Kept safe', 'It goes by itself'], again: ['Sending'], done: ['We have it'], hint: ['Hold', 'and talk'],
    none: ['No microphone', 'Let go to choose'], quiet: ['Nothing heard', 'Hold and speak'], ask: ['Not allowed yet', 'Let go to choose'],
    roll: 'Roll for more', broken: 'Broken', unfair: 'Unfair', idea: 'Idea', love: 'Love it', hear: 'Let the Slab hear you', notes: 'Your notes',
    apps: { cops: 'Police', 'cops-on': 'Send after me', whom: 'Send after', metres: ({ n = 0 } = {}) => `${n} m`, 'cops-off': 'Send away', run: 'Run from the police', freeze: 'Freeze everyone', thaw: 'Let them go', room: 'Room', sand: 'Sandbox', places: 'Places', people: 'People', world: 'World', me: 'Me', ping: 'Ping', placed: { cube: 'Cube', dojo: 'Dojo', playground: 'Playground', city: 'City', opencity: 'Open City', rooftops: 'Rooftops' }, pings: { duel: 'City duel', team: 'Team fight', flag: 'Flag', ride: 'Police car', banana: 'Banana', ape: 'Gorilla', great: 'Great Tree' }, kit: 'Weapons', with: 'Friends', against: 'Enemies', skill: 'Skill', gravity: 'Gravity', endless: 'No end', clear: 'Remove everyone', mend: 'Mend me', nades: 'Grenades', mines: 'Mines', free: 'Say "slab"', suit: 'Suits', ours: 'Your colour', theirs: 'Their colour', cloth: 'Cloth', accent: 'Visor', plain: 'As they were', endlessMags: 'Endless', reach: 'Map reach', reaches: { near: 'Near', mid: 'Middle', room: 'All' }, friends: 'Friends', newroom: 'Open a room', begin: 'Start', copied: 'Copied', link: 'Copy link', out: 'Leave the room',
      screen: 'Screen', all: 'Everything', rings: 'Rings', map: 'Map', orders: 'Orders', play: 'Play', go: 'Go to', resume: 'Resume', look: 'Look', sound: 'Sound', tell: 'Tell us', arrange: 'Arrange', back: 'Back', up: 'Up', down: 'Down', hide: 'Hide', show: 'Show', on: 'On', off: 'Off',
      again: 'Start again', pause: 'Pause', leave: 'Leave battle', view: 'View', aim: 'Aim', music: 'Music', volume: 'Volume', sfx: 'Effects', mute: 'Mute', exp: 'Experiments', set: 'Settings', allset: 'All settings', shut: 'Close', less: 'Less', more: 'More' },
    // under the phone until it has been used a few times
    keys: { key: grab => [['Wheel', grab ? 'Change' : 'Choose'], ...(grab ? [] : [['Click', 'Open']]), ['Right click', 'Back'], ...(KEY.watch ? [[key('watch'), 'Close']] : [])], pad: grab => [['D-pad', grab ? 'Change' : 'Choose'], ...(grab ? [] : [['A', 'Open']]), ['B', 'Back']] },
  },
  // the watch's Experiments app (experiments.js): one word or two for each, the drafts keep the names they had under their switches
  exp: { names: { grabuse: 'Shift', hands: 'Hands', wheel: 'Wheel', mines: 'Mines', brace: 'Brace', prone: 'Lie flat', capstalk: 'Caps', firstMinute: 'First minute' } },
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
    skip: { key: () => enterKey() ? `Skip ${chip(enterKey())}` : 'Skip', pad: () => `Skip ${chip(padName('skip'))}`, touch: 'Skip' },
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
    skipStep: { key: () => enterKey() ? `Skip step ${chip(enterKey())}` : 'Skip step', pad: () => `Skip step ${chip(padName('skip'))}`, touch: 'Skip step' },
    backStep: { key: () => input.noMouse && actionOf('ArrowLeft') ? 'Back a step' : `Back a step ${chip('←')}`, pad: 'Back a step', touch: 'Back a step' },
    steps: {
      look: { t: 'Look around', s: { key: () => input.noMouse ? `Press ${FIXED.look} to look around.` : `Move the ${FIXED.look.toLowerCase()} to look around.`, pad: () => `Move the ${padName('look')} to look around.`, touch: 'Drag anywhere to look around.' } },
      push: { t: 'Push off the wall', s: all(() => `${kbd('push')} pushes you where you look.`) },
      catch: { t: 'Catch a star', s: all(() => `Drift into a star and hold ${kbd('grab')} to stop.`) },
      crawl: { t: 'Crawl along it', s: all(a => `${a.auto ? `${kbdMove()} crawls` : `Hold ${kbd('grab')} and use ${kbdMove()} to crawl`} along the star.`) }, // (auto: Auto grab is on, so the star holds you by itself)
      longPush: { t: 'A long push', s: all(() => `Hold ${kbd('push')}, then let go for a big push.`) },
      trim: { t: 'Steer in the air', s: all(() => `${kbdMove()} in the air steers you.`) },
      kick: { t: 'Kick through', s: all(() => `${kbd('push')} as you land and you leave where you look.`) },
      swing: { t: 'Swing round a star', s: all(() => `Hold ${kbd('grab')} flying past a star to swing round.`) },
      rope: { t: 'Fire a rope', s: all(() => `Hold ${kbd('lineL')} or ${kbd('lineR')} at a star to reel in.`) },
      ropes: { t: 'Two ropes', s: { key: () => `Hold ${kbd('lineL')}, turn, and hold ${kbd('lineR')} too.`,
        pad: () => `Hold ${kbd('lineR')}, turn, and press ${kbd('line2')} too.`,
        touch: () => `Hold ${kbd('lineL')}, turn, and hold ${kbd('lineR')} too.` } },
      whip: { t: 'The whip', s: a => `Let go of a rope above ${a.whipMin} m/s and cut: speed freezes the whole suit.` },
      balls: { t: 'The flying balls', s: { key: () => `${chip(FIXED.fire)} fires. Light five red-seamed balls.`,
        pad: () => `${padName('fire')} to fire. Light five red-seamed balls.`,
        touch: () => `Tap ${chip(touchName('fire'))} to fire. Light five red-seamed balls.` } },
      kickBall: { t: 'Kick off a ball', s: all(() => `${kbd('push')} as a ball comes close kicks off it.`) },
      shield: { t: 'Hold a body as a shield', s: all(() => `Hold ${kbd('grab')} by a ball: it takes your hits. ${kbd('push')} throws it.`) },
      tuck: { t: 'Knees up', s: all(() => `${kbd('tuck')} pulls your knees up to take hits.`) },
      level: { t: 'Level again', s: all(() => `${kbd('tuck')} twice, quickly, and your view is level again.`) },
      blade: { t: 'Draw your sword', s: { key: () => `${drawKey()} draws the sword, ${chip(FIXED.fire)} cuts. ${kbd('last')} swaps back.`,
        pad: () => `${kbd('last')} draws the sword, ${kbd('fire')} cuts. ${kbd('last')} swaps back.`,
        touch: () => `${chip(touchName('blade'))} draws the sword and cuts. ${kbd('last')} swaps back.` } },
      guard: { t: 'Guard', s: { key: () => guardSay(chip(FIXED.blade)), pad: () => guardSay(padName('blade')), touch: () => guardSay(chip(touchName('blade'))) } },
      cutRope: { t: 'Cut a rope', s: { key: () => cutRopeOut(chip(FIXED.fire)), pad: () => cutRopeOut(kbd('fire')), touch: () => cutRopeSay(chip(touchName('blade'))) } },
      hands: { t: 'Both hands free', s: all(() => `${kbd('stow')} puts your weapon away to catch better.`) },
      order: { t: 'Give an order', s: { key: () => `Look at a star and press ${orderChips('hold')}: your squad holds it.`,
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
    mapRange: { key: a => `${{ near: 'Near', mid: 'Middle', room: 'Whole room' }[a.range] || 'Middle'}${KEY.mapRange ? ` · ${key('mapRange')}` : ''}`, pad: a => ({ near: 'Near', mid: 'Middle', room: 'Whole room' }[a.range] || 'Middle'), touch: a => ({ near: 'Near', mid: 'Middle', room: 'Whole room' }[a.range] || 'Middle') },
    ordersNone: 'No order',
    // who your orders go to, and the keys that pick (a: n, a squad's number, or 0 for all of them)
    ordersTo: { key: a => `Orders to ${a.n ? `squad ${a.n}` : 'all squads'} · ${key('orders')}${a.up ? ' next squad' : ''}`, pad: a => `Orders to ${a.n ? `squad ${a.n}` : 'all squads'} · ${padName('toons')} next squad`, touch: a => `Orders to ${a.n ? `squad ${a.n}` : 'all squads'}` },
    flagTaken: { key: () => `Their flag · hold ${FIXED.blade} throws`, pad: () => `Their flag · hold ${padName('blade')} throws`, touch: 'Their flag · hold Flag throws' },
    holdFort: { key: () => `Hold the fort · ${key('grab')} thaws a friend`, pad: () => `Hold the fort · ${padName('grab')} thaws a friend`, touch: () => `Hold the fort · ${touchName('grab')} thaws a friend` },
    // the keyboard's is in small letters, whatever the key
    catchHint: { key: () => ` · ${key('grab').toLowerCase()} catch`, pad: () => ` · ${padName('grab')} catch`, touch: () => ` · ${touchName('grab')} catch` },
    // Inspect, inside the ghost: the shot's name (shots.js), and a browser that cannot film
    inspect: { shots: { orbit: 'You', wide: 'Wide', chase: 'Chase', close: 'Close', fp: 'Eyes' }, cannot: 'This browser cannot film' },
    // the ghost (ghost.js): out of your body once you are out
    ghost: {
      leave: { key: () => `${key('ghost')} · leave your body and fly`, pad: 'L3 and R3 together · leave your body and fly', touch: '' },
      keys: { key: a => a.hold ? `Let go to throw${input.noMouse ? '' : ' · wheel nearer or farther'}` : a.who ? `${input.noMouse ? `Hold ${FIXED.fire} take · ${FIXED.blade}` : 'Hold click take · right click'} ${a.out ? 'thaw' : 'freeze'} · ${key('push')} enter` : `${key('grab')} fast · ${key('tuck')} stop time · ${key('lineL')} ${key('lineR')} slower and back, faster · ${key('push')} ${a.back ? 'back to your body' : 'nearest teammate'}`, pad: a => a.hold ? 'Let go to throw · D-pad ↑ ↓ farther or nearer' : a.who ? `Hold ${padName('fire')} take · ${padName('blade')} ${a.out ? 'thaw' : 'freeze'} · ${padName('push')} enter` : `${padName('grab')} fast · ${padName('tuck')} stop time · D-pad ← → slower and back, faster · ${padName('push')} ${a.back ? 'back to your body' : 'nearest teammate'}`, touch: a => a.hold ? 'Let go to throw' : a.who ? 'Hold Take to carry' : `Enter: ${a.back ? 'back to your body' : 'nearest teammate'}` },
      btn: { take: 'Take', throw: 'Throw', enter: 'Enter', freeze: 'Freeze', thaw: 'Thaw', fast: 'Fast', stop: 'Stop time', go: 'Go', slower: ['Slower', 'time'], faster: ['Faster', 'time'], back: ['Back', 'time'], backFaster: ['Back', 'faster'], here: ['Stop', 'here'], ghost: 'Be a ghost', out: 'Leave this body' },
      online: () => { const k = enterFor('talk'); return 'You fly until your body comes back' + (k ? ` · ${k} to say something` : ''); },
      sayHint: 'Say something to everyone here',
      // the back of the menu, in the room of a battle flown into from the title (menuback.js): the one word that reads the right way from behind it
      menuBack: 'Menu',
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
  // the hint line: what the situation you are in lets you do. a: contact, bladeOut, blade, claws, clip (a weapon put away), noCut, trim, rope (a rope to spare)
  // the word by the crosshair for what your blade just did (the real swing, an experiment)
  hit: { glanced: 'Glanced off', slow: 'Too slow', struck: 'Your sword was hit', own: 'Hit by their own sword' },
  // the word beside the crosshair while a swing started now could decide (a room with gravity): on a foe
  cue: { foe: 'Strike' },
  /* the weapons crate (cratepick.js): the chip under the crosshair while your arms are frozen (a: left, seconds to the thaw), (crate) beside your crate with
     something missing, the marker's word, a phone's button, and the line when your weapons are back */
  crate: { frozen: a => a.left != null ? `Arms frozen<b>${a.left.toFixed(1)}</b>` : 'Arms frozen', mark: 'Your weapons', took: 'Weapons back', touchBtn: ['Use', 'the crate'], thawed: 'Arms thawed',
    crate: all(() => `${kbd('use')} Get your weapons back`),
    // beside it with every weapon and only rounds gone
    rounds: all(() => `${kbd('use')} Fill your magazines`) },
  // the feed's line as the whip comes on (feed.whip): it promises nothing but your speed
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
    took: { shotgun: 'Shotgun', gun: 'Gun', blade: 'Sword', m24: 'M24', grenade: 'Grenade', pistol: 'Handgun' }, busy: 'Hands busy. Stop to shoot',
    // magazines (the rules' ammo.js): the suit panel's line (a: n in the weapon, spare: the others' counts, changing, topping), the words by the crosshair and the feed's line for one taken off a frozen body
    ammo: { label: 'Rounds', line: a => `${a.changing ? 'Changing' : a.topping ? `${a.n ?? 0} · topping up` : a.n ?? 0}${a.spare && a.spare.length ? ` | ${a.spare.join(' · ')}` : ''}`, dry: 'Empty', out: 'No rounds left', changing: 'Changing magazine', sorted: 'Magazines topped up',
      // the rounds panel (roundsview.js): what a change is doing, stage by stage, what to press when it is empty, and what the spares add up to (a: n rounds, mags)
      stage: { out: 'Taking it out', drop: 'Dropping it', in: 'New one in', ready: 'Ready', top: 'Topping up', none: 'No rounds left', press: { key: () => `${kbd('reload')} Reload`, pad: () => `${kbd('reload')} Reload`, touch: 'Reload' } }, spare: a => a.mags ? `${a.n ?? 0} spare` : 'No spares',
      took: a => `Took a magazine: ${a.n ?? 0} rounds`, btn: 'Reload', btnSmall: 'hold: top up' },
    label: { m24: 'Rifle', grenade: 'Grenades' }, kitLabel: 'Arms', kit: a => a.next ? `${a.carry} · next suit: ${a.next}` : `${a.carry}`, now: a => `You drew: ${a.carry}`, next: a => `Your next suit carries: ${a.carry}.`, btn: {shotgun: 'Shotgun',  gun: 'Gun', m24: 'Rifle', grenade: 'Grenade', blade: 'Sword', pistol: 'Handgun' },
    m24: a => !a.inHand ? 'M24 slung' : a.bolt ? 'M24 · bolt' : a.scoped ? 'M24 · scoped' : 'M24 · ready',
    grenade: a => !a.n ? 'None left' : `${a.n} left${a.inHand ? ' · in hand' : ''}`,
    throwBtn: a => a.n ? `Throw ${a.n}` : 'Throw',
    burst: a => !a.n ? 'Burst · nobody caught' : `Burst · ${a.n} caught`,
    thrown: a => a.n ? `Grenade away. ${a.n} left.` : 'Grenade away. That was the last.',
    // mines (a battle with them): the suit panel's line (a: n carried, laid: how many of yours are in the room), and the feed's lines for your own
    mines: { label: 'Mines', line: a => `${a.n ?? 0} left${a.laid ? ` · ${a.laid} laid` : ''}`, laid: a => a.n ? `Mine laid. ${a.n} left.` : 'Mine laid. That was the last.', off: 'Mine set off.', lost: 'One of your mines went off.' },
    through: a => a.n > 1 ? `Through ${a.n} frozen suits.` : 'Through a frozen suit.',
  },
  feed: { whip: 'Whip on · swing fast' },
  // the callouts: one big word high over the crosshair for a great moment of yours in a room with gravity (juice.js decides which). Shown in capitals by style.css
  callout: { air: 'Air kill', dash: 'Dash strike' },
  // the kill feed's lines in a room with gravity. a: who (the one it happened to: 'you' or the HUD's label), by (the one who did it: 'you' or a label)
  kill: {
    put: a => `${capital(a.by ?? 'a foe')} put ${a.who ?? 'you'} down`,
  },
  // the phone's battle screen, three ways (touchlook.js): the picker in Settings, the one button of Two thumbs (its word under the icon), its More pill, and the faint line of Gestures
  touchLook: { label: 'Style', tip: 'On a phone. Classic: every button. Two thumbs: one button that is what matters now. Gestures: no buttons.', names: { classic: 'Classic', a: 'Two thumbs', b: 'Gestures' },
    act: { take: 'Take over', push: 'Push', grab: 'Grab', use: 'Take it', fire: 'Fire', cut: 'Cut', rope: 'Rope', none: '' }, more: 'More', map: 'Map', weapon: 'Weapon', close: 'Close',
    teach: { fire: 'Tap to fire', push: 'Hold, aim, let go: push off', rope: 'Double-tap a star: rope. Tap again: let go', swap: 'Swipe up the weapons: change weapon', more: 'Two fingers: more' } },
  // A room with gravity (the City, the Playground, the dojo). The word by the crosshair for what a landing did (by the impact event's tier) and for a rope that
  // missed or broke; what the surfaces are called there; the status line's first words; and the hint line. a: gas (false: the tank is empty)
  grav: {
    impact: { none: 'Rolled clear', stagger: 'Staggered', legs: 'Legs hurt', full: 'Down' }, rolled: 'rolled', miss: 'Rope missed', broke: 'Rope broke',
    // by the box's part (the sim's star.part), and for what has none: the room's floor (ground), its walls (edge), a block (a box with no part: the dojo)
    surface: { ground: 'the ground', wall: 'the town wall', building: 'a house',
      roof: 'a roof', tower: 'a tower', bridge: 'a bridge', edge: 'the edge', block: 'a block' },
    // the feed's line when a landing puts a suit down: what it hit, when the page knew (a: who, 'you' or a label), and when it did not. A surface not named here is the one above, capitalised
    tookDown: { edge: 'A wall' }, hitHard: a => `${!a.who || a.who === 'you' ? 'You' : a.who} hit hard: down`,
    status: { stand: 'Standing on', hold: 'Holding', climb: 'Climbing', lean: 'Against', rope: 'On a rope', air: 'In the air', stun: 'Staggered' }, gas: 'Gas',
    hints: {
      stun: 'Staggered',
      rope: a => a.gas ? 'Let go to fly on' : 'Gas empty · land to refill',
      air: { key: () => `${kbd('lineL') + kbd('lineR')} rope`, pad: () => `${kbd('lineR')} rope`, touch: () => `${kbd('lineL')} rope` },
      hold: all(() => `${kbdMove()} climb · ${kbd('push')} jump off`),
      lean: all(() => `${kbd('grab')} hold on`),
      // the wall press (wallwalk.js), shown only with a wall within reach. keys: what begins the player's own combo; hold: the way that lasts only while it is held
      wall: a => `${a.keys} · on the wall`, wallOn: a => `${a.keys} · off the wall`, view: a => `${a.keys} · the wall is your floor`, viewOn: a => `${a.keys} · level again`,
      // legs hurt: no jump and no roll, a slower walk; the ropes still work
      hurtGround: { key: () => `Legs hurt · ${kbd('lineL') + kbd('lineR')} rope`, pad: () => `Legs hurt · ${kbd('lineR')} rope`, touch: () => `Legs hurt · ${kbd('lineL')} rope` },
      hurtAir: { key: () => `Legs hurt · ${kbd('lineL') + kbd('lineR')} rope`, pad: () => `Legs hurt · ${kbd('lineR')} rope`, touch: () => `Legs hurt · ${kbd('lineL')} rope` },
      run: { key: () => `${kbdMove()} run · ${kbd('grab')} sprint · ${kbd('push')} jump · ${kbd('lineL') + kbd('lineR')} rope`, pad: () => `${kbdMove()} run · ${kbd('grab')} sprint · ${kbd('push')} jump · ${kbd('lineR')} rope`, touch: () => `${kbd('grab')} sprint · ${kbd('push')} jump` },
      ground: { key: () => `${kbd('push')} jump · ${kbd('lineL') + kbd('lineR')} rope`, pad: () => `${kbd('push')} jump · ${kbd('lineR')} rope`, touch: () => `${kbd('push')} jump · ${kbd('lineL')} rope` },
    },
  },
  // the fights of a room with gravity, where there is no gate to take: the objective box, the scoreboard, the markers and the end screen.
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
    guard: { key: a => `${input.noMouse ? 'Hold a look key to turn' : 'Mouse turns'} the sword · ${kbd('forward')} + ${cutKey(a)} stab`, pad: a => `Guard up · forward + ${cutPad(a)} stab`, touch: () => `Guard up · ${chip('Cut')} cut` },
    knocked: 'Knocked aside',
    whip: { key: a => `Whip on · ${cutKey(a)} cut`, pad: a => `Whip on · ${cutPad(a)} cut`, touch: a => `Whip on${cutTouch(a)}` },
    // the same moment with the real swing on (an experiment): the whip promises nothing, the speed you meet them at does
    whipSwing: { key: a => `Whip on · ${cutKey(a)} swing fast`, pad: a => `Whip on · ${cutPad(a)} swing fast`, touch: a => `Whip on${cutTouch(a)}` },
    hooked: { key: a => `Roped · ${cutKey(a)} cut it`, pad: a => `Roped · ${cutPad(a)} cut it`, touch: a => `Roped · ${chip(a.bladeOut ? 'Cut' : touchName('blade'))} cut it` },
    onRope: 'Let go to fly off',
    holdBody: all(a => a.contact ? `${kbd('grab')} drop it` : `${kbd('push')} throw · ${kbd('grab')} drop`),
    clinch: { key: a => `${kbd('push')} throw off · ${cutKey(a)} cut`, pad: a => `${kbd('push')} throw off · ${cutPad(a)} cut`, touch: a => `${kbd('push')} throw off${cutTouch(a)}` },
    // the sword out: what Grab does with it, and the two ways to strike forward
    swordOne: { key: () => `${kbd('grab')} heavy cut · hold ${chip(FIXED.blade)} block`, pad: () => `${kbd('grab')} heavy cut`, touch: () => `${kbd('grab')} heavy cut` },
    swordTwo: { key: a => `Heavy cut · ${kbd('forward')} + ${cutKey(a)} long strike · hold ${chip(FIXED.blade)} block`, pad: a => `Heavy cut · forward + ${cutPad(a)} long strike`, touch: () => 'Heavy cut · wider block' },
    replay: { key: () => KEY.replay ? `${kbd('replay')} replay` : '', pad: () => '', touch: () => '' },
    noBlade: 'Take a sword off a frozen body',
    inReach: all(() => `${kbd('push')} kick off · ${kbd('grab')} grab`),
    flying: { key: a => `${kbd('grab')} catch · ${a.rope ? `${kbd('lineL') + kbd('lineR')} rope` : `${kbd('push')} kick on landing`}`,
      pad: a => `${kbd('grab')} catch · ${a.rope ? `${kbd('lineR')} rope` : `${kbd('push')} kick on landing`}`,
      touch: () => `${kbd('grab')} catch · ${kbd('push')} kick on landing` },
    handsFree: all(a => a.clip ? `Hands free · ${kbd('stow')} weapon back` : 'Hands free'),
    charge: { key: () => `Hold ${kbd('push')} to charge · ${KEY.help ? `${kbd('help')} keys` : `${chip(FIXED.pause)} menu`}`, pad: () => `Hold ${kbd('push')} to charge · ${kbd('help')} keys`, touch: () => `Hold ${kbd('push')} to charge · ${kbd('help')} keys` },
  },
  // the one Settings screen: its tabs, and a word or two for each control; a tooltip (tip) is a few words or nothing
  set: {
    heading: 'Settings', back: 'Back', reset: 'Reset', resetSure: 'Again to reset', here: 'Saved in this browser.',
    tabs: { play: 'Play', keys: 'Keys', screen: 'Display', battle: 'Battle', sound: 'Sound', extra: 'Extras' },
    // Keys, by what is in the player's hands
    devs: { touch: 'Phone', key: 'Keyboard', pad: 'Controller', combo: 'Combos', voice: 'Voice' },
    padKeys: { start: 'Layout', standard: 'Standard', classic: 'Classic', hold: 'hold', twice: 'twice', holds: 'Hold', twices: 'Twice' },
    // the panel at a controller's button, where it says something else than the one at a key
    padPanel: { alone: 'Press', withs: 'With…', none: 'No button', other: 'Another button', press: 'Press its new button. Two together make a pair. Start cancels.', take: a => `Replace ${a.what ?? ''}`, lost: a => `${a.a ?? ''} is on no button now.` },
    // the ready key map for playing without a mouse (keys.js KEYBOARDS)
    keyboards: { arrows: 'WASD and arrows' }, moreKeys: 'More keys',
    noMouse: { label: 'Play without a mouse', mouse: 'Off', back: 'Changed · put back', off: 'Not in use', turn: 'Turn speed', help: 'Aim help', helpTip: 'Helps up and down while you aim with keys.' },
    // the keyboard and the controller drawn (keydraw.js): the line over them
    draw: { idle: 'Press a key to see what it does. Click one to change it.', live: 'Press a key: it plays. Click one here to change it.', nothing: 'Nothing on it.', orElse: ', or else ', onceOut: a => `${a.b ?? ''}. Once you are out: ${a.a ?? ''}`, combo: 'A combo.', stays: 'Stays here.', browser: 'The browser keeps this one.', out: 'Pause', tell: 'Tell us', mouse: 'Left fires, right is the sword, the wheel kicks.' },
    live: { go: 'Try it', done: 'Done', still: 'Freeze everyone', view: 'From behind', mouse: 'Click the room to aim', locked: 'Esc frees the mouse' },
    // the bots' skill, one name everywhere: the stored values are the same 0, 1, 2 as before (SET.diff, a level in Tune)
    bots: 'Bots', levels: ['Easy', 'Even', 'Hard'], room: 'Room', arms: 'Arms', myArms: 'Your arms', myArmsTip: 'What you carry in a Mixed battle.', ropes: 'Ropes', ropesOpts: { on: 'On', off: 'Off', endless: 'Endless' }, teams: 'Teams', yours: 'Yours', theirs: 'Theirs', auto: 'Auto',
    mouse: 'Aim', stick: 'Stick', stickSwap: 'Swap sticks', thumb: 'Look', thumbTip: 'Two thumbs and Gestures: how fast a drag turns you.', fov: 'View', invert: 'Invert Y', autoGrab: 'Auto grab', autoGrabTip: 'On: every surface stops you. Off: only while you hold Grab.', lefty: 'Left-handed', leftyTip: 'Gun and sword in your left hand.', mouseIn: 'Mouse in', mouseRight: 'Right hand', mouseLeft: 'Left hand', mouseTip: 'Left hand: the same keys, turned over for your right. I J K L to move.', comic: 'Comic', comicTip: 'Flat colours, ink lines, printed dots.', robot: 'Annoying robot', robotTip: 'It follows you in your own battles and comments on everything.', signs: 'Signs', signsTip: 'Lines and rings that show where a sign points.', shotLines: 'Shot lines', shotLinesTip: 'A line of light from the gun to where the shot goes.', third: 'Third person', thirdTip: 'See yourself from behind.', surface: 'Feet down', surfaceTip: 'The surface you hold is your floor.', motion: 'Motion', motionTip: 'Off: no shake, steadier view.',
    quality: 'Quality', qualityTip: a => a && a.name ? `Now ${a.name} at ${a.scale}x${a.auto ? ' (auto)' : ''}.` : 'Auto picks for this machine.',
    map: 'Map', mapTurns: 'Turns', mapFixed: 'Fixed', mapReach: 'Map shows', mapNear: 'Near', mapMid: 'Middle', mapRoom: 'Whole room', mapTip: 'Turns: ahead is up. Fixed: the far gate is up.', ordersOpen: 'Orders', ordersTip: 'Keep the orders panel open.',
    hud: { label: 'Layout', arrange: 'Arrange', own: 'Yours', done: 'Done', hide: 'Hide', show: 'Show', help: 'Drag a panel, or N for the next. Its corner or the wheel sizes it. Arrows move it, H hides it.', presets: { standard: 'Standard', corners: 'Corners', cockpit: 'Cockpit', bare: 'Bare' },
      panels: { left: 'Objective', compass: 'Compass', gatehud: 'Score', mapbox: 'Map', killfeed: 'Hits', suit: 'Suit', rounds: 'Rounds', orders: 'Orders', wstrip: 'Weapons', feed: 'Messages' } },
    // the phone's own buttons (touchkeys.js)
    keys: { label: 'Your buttons', open: 'Change', start: 'Start from', presets: { mine: 'Mine', standard: 'Standard', xbox: 'Xbox', playstation: 'PlayStation', switch: 'Switch' }, own: 'Its own', all: 'All', everyOne: 'All buttons', try: 'Try it', hide: 'Put away', show: 'Put back', hideAll: 'Put all away', showAll: 'Put all back', swap: 'Swap', undo: 'Undo', reset: 'Reset', bar: 'Move bar', done: 'Done', size: 'Size', help: 'Drag to move. Tap to change. Pinch to size.',
      tabs: { size: 'Size', shape: 'Shape', colour: 'Colour', clear: 'Fade', symbol: 'Symbol' }, shapes: { round: 'Round', soft: 'Soft', square: 'Square', hex: 'Six sides' }, faces: { both: 'Both', sym: 'Symbol', word: 'Word' }, colours: { '': 'As made', blue: 'Blue', ice: 'Ice', green: 'Green', amber: 'Amber', red: 'Red', violet: 'Violet', white: 'White' },
      // what the panel More opens says (touchgroups.js); the editor's way to the combos
      groups: 'Combos', count: a => a.n === 1 ? '1 step' : `${a.n ?? 0} steps`, who: a => a.n ? `Squad ${a.n}` : 'Everyone', back: 'Back', empty: 'Nothing here yet', orders: { hold: 'Hold that star', gate: 'Rush the gate', follow: 'Follow me', spread: 'Spread out', lock: 'Lock on me' },
      names: { stick: 'Move', tFire: 'Fire', tPush: 'Push', tGrab: 'Grab', tBlade: 'Sword', tTuck: 'Tuck', tKick: 'Kick', tThrow: 'Throw, Scope', tOrders: 'Orders', tLineL: 'Left rope', tLineR: 'Right rope', tStow: 'Hands', tUse: 'Gun', tReload: 'Reload', tNade: 'Grenade', tPause: 'Pause', tAll: 'More', xGun: 'Gun out', xKnife: 'Sword out', xRifle: 'M24 out', xNades: 'Grenades out', xPistol: 'Handgun out', xShotgun: 'Shotgun out', xWall: 'Wall', xView: 'View', xLast: 'Last weapon', xScope: 'Scope', xLay: 'Lay a mine', xBoom: 'Set off mines', xThird: 'Third person', xMap: 'Map', xCops: 'Add police' } },
    // one press that does several things (combopage.js)
    // the panel at a key (keypanel.js)
    panel: { alone: 'Alone', nothing: 'Nothing on it yet. Choose below.', none: 'No key', other: 'Another key', off: 'Take off', edit: 'Change', grow: 'Add a step', withs: '', undo: 'Undo', close: 'Close', cancel: 'Cancel', combos: 'Combos', fresh: 'New combo', press: 'Press its new key. Hold Shift, Ctrl or Alt for a pair.', browser: 'The browser keeps that one. Press another.', warn: 'The browser listens to Ctrl and Alt too. Ctrl+W closes the tab.', freeFirst: 'Take it off first.',
      taken: a => `${a.k ?? ''} is taken: ${a.what ?? ''}.`, both: 'Keep both', swap: a => `Swap. ${a.what ?? ''} → ${a.k ?? ''}`, take: a => `Take it. ${a.what ?? ''} → no key`, now: a => a.k ? `${a.a ?? ''} is on ${a.k} now.` : `${a.a ?? ''} has no key now.`, says: 'You say', voice: 'Voice orders', voiceOn: 'Voice on', voiceOff: 'Voice off' },
    combos: { names: { tThrow: 'Throw sword', tUse: 'Use', tBlade: 'Cut' }, new: 'New combo', fresh: a => `Combo ${a.n ?? 1}`, ready: 'Ready made', readyNames: { pull: 'Both ropes', rush: 'Rush', split: 'Split up', duck: 'Throw, tuck', wall: 'Wall', view: 'View' }, name: 'Name', symbol: 'Symbol', back: 'All combos', del: 'Delete', gone: a => `${a.name || 'Combo'} is gone.`, undo: 'Undo', try: 'Try it',
      steps: 'Steps', first: 'Tap what it should do, in order.', tapStep: 'Tap a step to change it.', add: { moves: 'Moves', arms: 'Weapons', orders: 'Orders' }, cut: 'Take out', sooner: 'Sooner', later: 'Later',
      when: 'When', whens: ['Together', 'Next', '½ s', '1 s', '2 s'], hold: 'Press', holds: ['Tap', '½ s', '1 s', 'Held'], whoLabel: 'Who', everyone: 'All', who: a => a.n ? `Squad ${a.n}` : 'Everyone',
      phone: 'Phone', noRoom: 'Two thumbs and Gestures have no place for it.', place: 'Place it', move: 'Move it',
      tap: 'A tap', doesAll: 'Does it all', opens: 'Opens it', setup: 'Your setup', copy: 'Copy as a code', paste: 'Paste a code', codeLabel: 'Setup code', codeHere: 'Paste it here', copied: 'Copied. Paste it on another device, or send it to a friend.', copyIt: 'Copy this code.', taken: 'That setup is on.', badCode: 'That is not a setup code.' },
    teaser: 'Teaser',
    // your settings, to share (sharepage.js, sharesays.js)
    share: { title: 'Your settings', name: 'Your name', none: 'Nothing changed yet.', share: 'Share', copy: 'Copy', paste: 'Paste', here: 'Paste settings here', all: 'Make this everyone\'s default', own: 'Back to the game\'s own', every: 'Everyone\'s default', everyNone: 'The game\'s own.', lane: 'Settings', shared: 'On the Board.', see: 'Show', copied: 'Copied.', copyIt: 'Copy this.', taken: 'These settings are on.', undo: 'Undo', bad: 'These are not settings.', allDone: 'Everyone\'s default now.', ownDone: 'The game\'s own is everyone\'s default.', notHost: 'Only the host can set it.', lost: 'No connection. Try again.', use: 'Use', on: 'on', off: 'off', nades: 'Grenades', mines: 'Mines', mags: 'Magazines', fireRate: 'Fire rate', exp: 'Experiments' },
    watch: 'Slab', get watchTip() { return `${key('watch')} opens it. Hold ${key('watch')} and talk to it.`; },
    journey: 'Play moments', journeyTip: 'Help improve the game: send anonymous play moments. No name, no address.',
    hints: 'Hints', rings: 'Rings', ringsTip: 'Where a rope catches and you land.',
    aimReach: 'Aim assist reach', aimReachTip: 'How far off an enemy your sight fixes from (for you and bots). 0 is off.',
    aimHold: 'Aim assist hold', aimHoldTip: 'How long it stays while still, and how fast a target must move to break it.',
    music: 'Music', effects: 'Effects', police: 'Police', mute: 'Mute', defaultKeys: 'Default keys',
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
  // the gorilla of the Open City (src/sim/gorilla.js, src/client/gorillaplay.js), by what the rules say of him
  gorilla: { come: 'A gorilla is loose in the city', home: 'A gorilla sits on a tall tree in the wood', woke: 'You touched her tree', after: 'The gorilla is after you', grab: 'She has you', landed: 'She is coming again', took: 'Give the banana to the gorilla', friend: 'The gorilla is your friend now', left: 'She went back to her tree. A new banana hangs on another', take: all(() => `${kbd('use')} take the banana`), give: all(() => `${kbd('use')} give her the banana`), btn: { take: ['Take', 'banana'], give: ['Give', 'banana'] } },
  // the annoying companion robot (src/sim/robot.js, src/client/robotplay.js): short, dry, polite remarks
  robot: {
    name: 'Unit 7',
    greet: ['Unit 7 assigned. Try not to embarrass us.'],
    block: ['Hello.', 'Just checking your posture.', 'Am I in the way? Good.', 'Eye contact builds trust.'],
    miss: ['Close. Geometrically speaking.', 'The wall did not deserve that.', 'Have you tried aiming?', 'Bold warning shot.'],
    idle: ['Take your time. I am in no rush.', 'Admiring the architecture?', 'I can wait. I have no lungs.'],
    hit: ['I am trying to help.', 'Rude.', 'My warranty does not cover that.', 'Noted. Still staying.'],
    hurt: ['That looked avoidable.', 'You are supposed to dodge those.', 'Not my best student.'],
    kill: ['Acceptable.', 'I distracted them. You are welcome.', 'Lucky angle.'],
    back: ['I am back. Do not do that again.', 'Missed me?', 'Returning to optimal annoyance range.'],
  },
};
/* The key card (Help), and the one list of what a player can do: every action once, with the two or three words that say what it does.
   The card shows them under four heads; Settings > Keys names its rows from the same list (keyLabel). No key is written here: a row's caps are read
   from the live key map for the device in hand (keyCap), so a rebind, a pad or a phone changes the card and nothing else has to.
   A row: id (an action of keys.js, one of FIXED's, or a few together: move, ropes, orders), name (its row in Settings > Keys), does (the card's words),
   grav (the same in a room with gravity), if (shown only when the battle has it: ropes, sword, swap, scope, own, squads, noMouse: played with the keyboard alone, nade: grenades carried, mg: a machine gun, mines: a battle with mines) */
export const KEYCARD = [
  ['Move', [
    { id: 'look', does: 'look' },
    { id: 'lookSlow', does: 'look slower', if: 'noMouse' },
    { id: 'turnBack', does: 'turn round', if: 'noMouse' },
    { id: 'levelView', does: 'look level', if: 'noMouse' },
    { id: 'move', does: 'crawl · steer in air', grav: 'walk · climb' },
    { id: 'push', name: 'Push', does: 'push off · kick', grav: 'jump' },
    { id: 'grab', name: 'Grab', does: 'grab · brake · swing', grav: 'hold on' },
    { id: 'tuck', name: 'Tuck', does: 'knees up, or crouch' },
    { id: 'kick', does: 'kick · held: both feet' },
    { id: 'ropes', does: 'ropes, a hand each', if: 'ropes' },
    { id: 'level', does: 'twice: level your view' },
  ]],
  ['Weapons', [
    { id: 'fire', does: 'fire · cut', gunOnly: 'fire', bladeOnly: 'cut' },
    { id: 'blade', does: 'sword in hand: hold to block', if: 'blade' },
    { id: 'scope', does: 'aim: the rifle\'s sights, the M24\'s scope', if: 'gun' },
    { id: 'use', name: 'Use', does: 'your weapons back, at your crate', if: 'crate' },
    { id: 'use', name: 'Use', does: 'take or leave the machine gun', if: 'mg' },
    { id: 'slots', does: 'a weapon by its number', if: 'swap' },
    { id: 'last', name: 'Last weapon', does: 'the weapon before', if: 'swap' },
    { id: 'nade', name: 'Grenade', does: 'throw a grenade', if: 'nade' },
    { id: 'lay', name: 'Lay a mine', does: 'lay a mine', if: 'mines' },
    { id: 'detonate', name: 'Set off mines', does: 'in the air: set off your mines', if: 'mines' },
    { id: 'throw', name: 'Throw', does: 'sword in hand: throw it', if: 'blade' },
    { id: 'reload', name: 'Reload', does: 'reload, twice: drop, hold: fill' },
    { id: 'stow', name: 'Hands', does: 'hands free' },
  ]],
  ['Squad', [
    { id: 'toons', does: 'pick a squad', if: 'squads' },
    { id: 'orders', name: 'Orders', does: 'order a squad: a number picks', if: 'squads' },
    { id: 'follow', name: 'Follow me', does: 'follow me', if: 'squadKeys' },
    { id: 'hold', name: 'Hold star', does: 'hold that star', if: 'squadKeys' },
    { id: 'gate', name: 'Rush gate', does: 'rush the gate', if: 'squadKeys' },
    { id: 'spread', name: 'Spread', does: 'spread out', if: 'squadKeys' },
    { id: 'lock', name: 'Lock on', does: 'fly as one block', if: 'squadKeys' },
    { id: 'talk', name: 'Speak an order', does: 'hold, say an order', if: 'voice' },
  ]],
  ['Game', [
    { id: 'help', name: 'Help', does: 'this card' },
    { id: 'replay', name: 'Replay', does: 'once out: the last strike', if: 'own' },
    { id: 'view', name: 'Third person', does: 'third person on or off' },
    { id: 'ghost', name: 'Ghost', does: 'out of the fight: be a ghost' },
    { id: 'map', name: 'Map', does: 'map' },
    { id: 'mapRange', name: 'Map range', does: 'map: near, middle, all' },
    { id: 'pause', does: 'pause' },
    { id: 'watch', does: 'talk to whoever makes this', if: 'tell' },
    { id: 'mute', name: 'Sound', does: 'sound on or off' },
    { id: 'restart', name: 'Restart', does: 'restart', if: 'own' },
    { id: 'netstat', does: 'network readout', if: 'online' },
  ]],
];
// the rows of Settings > Keys that are one of several on the card: the four of the move keys, the two ropes
const KEY_NAMES = { squadNext: 'Next squad', inspect: 'Inspect', film: 'Film it', watch: 'Slab', forward: 'Forward', back: 'Back', left: 'Left', right: 'Right', lineL: 'Rope left', lineR: 'Rope right',
  reload: 'Reload', slot1: 'Weapon 1 · gun', slot2: 'Weapon 2 · sword', slot3: 'Weapon 3 · M24', slot4: 'Weapon 4 · grenades', slot5: 'Weapon 5 · handgun', slot6: 'Weapon 6 · shotgun', squad1: 'Squad 1', squad2: 'Squad 2', squad3: 'Squad 3', squad4: 'Squad 4', squad5: 'Squad 5', squadAll: 'All squads',
  lookL: 'Look left', lookR: 'Look right', lookU: 'Look up', lookD: 'Look down', lookSlow: 'Look slower', turnBack: 'Turn round', levelView: 'Look level', fire: 'Fire', blade: 'Sword', kick: 'Kick' };
export const keyLabel = id => KEY_NAMES[id] || KEYCARD.flatMap(([, rows]) => rows).find(r => r.id === id)?.name;
// several controls on one row, by the device: a pad has one rope button, only a phone has an Orders button, only a keyboard has the weapons' numbers and a key a squad.
// a.slots: the numbers this battle's arms answer to (the places in the rules' SLOTS that are carried), all five when not told
// a.watch: the watch is worn, and its key held talks to it; without it F5 opens the Tell us form
const TOGETHER = { watch: (f, a) => f === 'key' ? a.watch ? kbd('watch') : chip(FIXED.tell) : '', move: () => kbdMove(), level: () => kbd('tuck'), ropes: () => kbd('lineL') + kbd('lineR'), orders: f => f === 'key' ? kbd('orders') : f === 'touch' ? chip(touchName('follow').split(':')[0]) : '',
  slots: (f, a) => f === 'key' ? (a.slots || [1, 2, 3, 4, 5]).map(n => kbd(`slot${n}`)).join('') : '', toons: f => f === 'key' ? KEY.squad1 && KEY.squadAll ? chip(squadKeys()) : '' : kbd('toons') };
// a row's key caps for the device in hand, or nothing when that device has no control for it (a phone has no map key)
// (a phone reaches the card through the pause, whose own row says so: it gets no row for the card itself)
export const keyCap = (id, f = form(), a = {}) => TOGETHER[id] ? TOGETHER[id](f, a) : f === 'touch' && id === 'help' ? '' : f === 'key' ? (FIXED[id] ? chip(FIXED[id]) : KEY[id] ? kbd(id) : '') : (f === 'pad' ? padName(id) : touchName(id)) ? kbd(id) : '';
// the card's markup. a: what this battle has (ropes, gun, blade, swap, scope, own, squads, crate, mg, slots), grav (a room with gravity)
export const keyCard = (a = {}) => { const f = form(), has = { ...a, squadKeys: a.squads && f !== 'touch', noMouse: input.noMouse && f === 'key' };
  return KEYCARD.map(([head, rows]) => { const li = rows.filter(r => !r.if || has[r.if]).map(r => [f === 'touch' && r.id === 'fire' && a.gun === false ? chip('Cut') : keyCap(r.id, f, a), (a.grav && r.grav) || (!a.blade && r.gunOnly) || (a.gun === false && r.bladeOnly) || r.does]).filter(([cap]) => cap).map(([cap, does]) => `<li><span class="caps">${cap}</span><span>${does}</span></li>`).join(''); return li ? `<section><h3>${head}</h3><ul>${li}</ul></section>` : ''; }).join(''); };
/* A room with gravity: the HUD's words there. Nothing here is read in a room without gravity.
   s is the pilot's soldier as the sim has it (contact, grab, crawl, line, line2, gas); stunned: a stagger is running */
// what a surface is called: a box by its part (a box with no part, or one this table does not know, is a block); the room's own
// floor, a face that points up, is the ground, and anything else of the room is its edge
export const gravSurfaceKey = (kind, star, ny) => kind === 'star' && star ? (Object.hasOwn(WORDS.grav.surface, star.part) && star.part !== 'edge' ? star.part : 'block') : ny >= 0.7 ? 'ground' : 'edge';
// which of the situations the pilot is in: one word for the hint line
const gravState = (s, stunned, runs) => stunned ? 'stun' : s.contact ? (runs && s.contact.n.y >= 0.7 ? 'run' : s.crawl ? 'climb' : s.contact.n.y >= 0.7 ? 'stand' : s.grab ? 'hold' : 'lean') : s.line || s.line2 ? 'rope' : 'air';
// the hint line
// (runs: the room's moves have a run and a sprint, sim/moves.js)
export const gravHint = (s, stunned, runs = false) => { const st = gravState(s, stunned, runs), H = WORDS.grav.hints; return say(st === 'stun' ? H.stun : s.fr && s.fr.legs && st !== 'rope' ? (st === 'air' ? H.hurtAir : H.hurtGround) : st === 'rope' ? H.rope : st === 'air' ? H.air : st === 'run' ? H.run : st === 'stand' ? H.ground : st === 'lean' ? H.lean : H.hold, { gas: s.gas > 0 }); };
// the feed's line for a landing that put a suit down: where: the surface it hit (gravSurfaceKey), or null
const capital = t => t && t[0].toUpperCase() + t.slice(1);
export const tookDown = (where, who) => { const w = where && (WORDS.grav.tookDown[where] || capital(WORDS.grav.surface[where])); return w ? `${w} took ${who} down` : WORDS.grav.hitHard({ who }); };
// the word by the crosshair for an impact: its tier, and whether a roll took one off
export const gravImpact = e => { const w = WORDS.grav.impact[e.tier] || ''; return e.rolled && e.tier !== 'none' ? `${w} · ${WORDS.grav.rolled}` : w; };
/* What a hit does, in a room with gravity. The rules are the same in every room (a limb's suit locks, a whole suit is out until it is
   back at its gate), but it is not space: there a hit hurts a limb, a suit that is out is down, and it gets back up. Every line the page shows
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
// is this a room with gravity : the one question every word of theirs asks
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
