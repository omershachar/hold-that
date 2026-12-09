// The words the game builds in code, in one table keyed by the screen they are on. An entry is a string, a function of
// what it needs to know (a), or, when it names a key or a control, { key, pad, touch }: what a keyboard, a pad and a
// phone each read. Nothing here rewrites a sentence written for another device: each form is written out.
// Key names come from the live key map (keys.js), so a rebind reaches every sentence; what cannot be rebound is in FIXED.
// No DOM and no renderer in this file: node --test loads it (test/words.test.mjs).
// Not here: the briefings in src/sim/battles.js (the MCP server reads them too; only the tips that name a key have their
// forms here), the long line of an action in keys.js (its tooltip in Settings > Keys), and the static markup of index.html.
import { KEY, keyName, kbd, kbdMove, padName, touchName, input } from './keys.js';
import { GRAV, MIXED } from '../sim/index.js';

export const form = () => input.pad ? 'pad' : input.touch ? 'touch' : 'key';
// say(entry, a, as): the entry in the form in hand, or in the form named
export const say = (e, a = {}, as = form()) => { const v = e && typeof e === 'object' ? e[as] : e; return typeof v === 'function' ? v(a) : v; };
// the mouse and Esc: on no key map, so named once, here
export const FIXED = { fire: 'LMB', blade: 'RMB', scope: 'hold RMB', look: 'Mouse', pause: 'Esc' };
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
const guardSay = b => `With the blade out, hold ${b}: the blade is up and stops shots and cuts from the front. Raised just in time, it sends a shot back.`;
const cutRopeSay = b => `Fire a rope and, still looking along it, ${b}: a swing cuts any rope it passes close to, yours or anyone's.`;
const gateSay = b => `Cross the room and fly through the enemy gate. If your suit locks, ${b} jumps you into a squadmate.`;

// Modes: "3 bots", "1 bot"; and who is against whom, from how many are on each side
const botsLine = n => `${n} ${n === 1 ? 'bot' : 'bots'}`;
const aSide = a => { const o = a.ours ?? 4, t = a.theirs ?? o; return o === t ? `${o} a side` : `${o} against ${t}`; };
const sidesLine = a => { const o = a.ours ?? 6, t = a.theirs ?? 6; return `${o > 1 ? `You and ${botsLine(o - 1)}` : 'You'} against ${t === 1 ? 'one bot' : t}`; };

export const WORDS = {
  // Headings and buttons: the small line above (eyebrow), the heading, and what each button is called on that screen.
  // index.html names the entry (data-w="pause.resume") and carries the same words, for the moment before main.js fills it in. One action has one name on every screen:
  // Start, Back, Main menu, Play again, Resume, Leave room. "Back to the room" and "Back to Multiplayer" say where they go, which is not where Play again goes
  // name: the game's name, in the two words the wordmark colours apart; joined by a space, it is the page's title. This is the one place it is written for the game's own screens
  title: { name: ['Hold', 'That'], play: 'Play', modes: 'Modes', multiplayer: 'Multiplayer', training: 'Training', first: 'First flight', tutorial: 'Full training', practice: 'Practice', help: 'Help', settings: 'Settings', sandbox: 'Sandbox' },
  // Modes: the one screen a single-player battle is set up on: a card a mode, a card a room, and the few choices left, with Start always live.
  // A fight's name is the rules' own (MODES); the two cards the rules have no one name for are named here. Every number in a line comes from the rules' tables (setupscreen.js, chooser.js)
  modes: {
    heading: 'Modes', start: 'Start', back: 'Back',
    room: 'Room', side: 'Your side', arms: 'Arms', bots: 'Bots', ropes: 'Ropes', teams: 'Teams',
    names: { army: 'Armies', hull: 'The Hull' },
    // a card's one line: what you do and how many a side. a: ours and theirs (how many), scoreTo, waves
    cards: {
      army: a => `Two armies, ${a.ours ?? 40} a side. Freeze them all or take their gate.`,
      duel: a => `One against one. First to ${a.scoreTo ?? 5}.`,
      tdm: a => `${aSide(a)}. First to ${a.scoreTo ?? 30} freezes.`,
      ctf: a => `${aSide(a)}. Bring their flag home.`,
      survival: a => `${a.ours ?? 4} hold the fort. ${a.waves ?? 10} waves.`,
      hull: a => `${aSide(a)} on a ship, with a machine gun.`,
    },
    // the title's line under Play: what one press starts. a: name (the card's), ours and theirs where the card is sized
    play: a => `${a.name ?? ''}${a.ours ? ` · ${a.ours} against ${a.theirs ?? a.ours}` : ''}`,
    // the sides as figures: whose row it is, the Drift's row (it has no size: it comes in waves), and what minus and plus are called
    yours: 'Yours', theirs: 'Theirs', waves: a => `${a.waves ?? 10} waves`, fewer: a => `One fewer: ${a.who ?? 'yours'}`, more1: a => `One more: ${a.who ?? 'yours'}`,
    // what Start starts, in one line: who against whom, and how it is won. a: ours and theirs (how many), foes (their armies' names), scoreTo, waves, bots (Easy, Even, Hard), side
    line: {
      army: a => `You lead squad 1 of Kestrel Army, ${a.ours ?? 40}, against ${a.foes ?? 'Condor Army'}, ${a.theirs ?? 40}. Freeze them all, or put five through their gate. Bots: ${a.bots ?? 'Even'}.`,
      duel: a => `${sidesLine(a)}. First to ${a.scoreTo ?? 5} freezes. Bots: ${a.bots ?? 'Even'}.`,
      tdm: a => `${sidesLine(a)}. First to ${a.scoreTo ?? 30} freezes, or the lead when the clock runs out. Bots: ${a.bots ?? 'Even'}.`,
      ctf: a => `${sidesLine(a)}. First to bring their flag home ${a.scoreTo ?? 3} times. Bots: ${a.bots ?? 'Even'}.`,
      survival: a => a.side === 1 ? `You are one of the Drift: no gun, claws on the trigger, faster pushes, and back out of a vent five seconds after you shatter. The survivors are bots. Bots: ${a.bots ?? 'Even'}.`
        : `${(a.ours ?? 4) > 1 ? `You and ${botsLine((a.ours ?? 4) - 1)}` : 'You alone'} hold the fort against ${a.waves ?? 10} waves of the Drift. Bots: ${a.bots ?? 'Even'}.`,
      hull: a => `${sidesLine(a)}, on the top of a ship, each with whatever arms they are dealt. First to ${a.scoreTo ?? 30} freezes. Bots: ${a.bots ?? 'Even'}.`,
    },
    // a room's card: its size, and the line under the row for the one that is picked
    size: a => `${a.gates ?? 120} m · ${a.stars ?? 0} stars`,
    rooms: { steel: 'Flat walls and box stars: the old drill hall.', sphere: 'A glass ball of stars, both gates in sight.', deep: 'A wall of stars across the waist. No way to see across.', hull: 'The top of a ship out in the dark, and a machine gun on the bridge.' },
    roomFixed: 'This one is fought on the Hull.', armsFixed: 'The Hull is fought with mixed arms.',
    // under Arms when it is Mixed: nobody picks, the player neither
    mixed: 'Everyone is dealt a weapon at random each time they come back. You too.',
    // under Arms when it is All weapons: how one gets into your hand
    allNote: { key: () => `${chip(slotKeys())} put one in your hand · ${chip(key('last'))} goes back to the last one`, pad: () => `${chip(padName('swap'))} steps through them`, touch: 'The weapon button steps through them' },
    facts: {
      gun: a => `Gun: a shot every ${a.n ?? 0} s`, m24: a => `M24: a shot every ${a.n ?? 0} s, dead straight when braced`, blade: a => `Blade: a cut every ${a.n ?? 0} s`, grenade: a => `${a.n ?? 0} grenades, a ${a.m ?? 0} s fuse`,
      own: () => 'Every soldier carries their own', deal: a => `The bots are issued: ${(a.n || []).join(', ')}`, swap: a => `A new pick is in your hands within ${a.n ?? 0} s of a suit`,
    },
  },
  news: { open: 'What\'s new', eyebrow: 'The latest versions', heading: 'What\'s new', back: 'Back' },
  // the desktop app only, beside the version on the title: a newer version that is out, the button that fetches it (again: after a fetch that failed), the fetch as it runs, and the version fetched. On a Mac it is only named
  update: {
    ready: ({ version }) => `Version ${version} is ready. It installs when you close the game.`, out: ({ version }) => `Version ${version} is out.`, button: 'Update', again: 'Try again',
    fetching: ({ version, percent }) => percent == null ? `Fetching version ${version}.` : `Fetching version ${version}: ${percent}%`, failed: ({ version }) => `Version ${version} was not fetched.`,
  },
  // the key card (Help): a small see-through window of keys over the battle. Its rows are KEYCARD, below the table. more: where the how and why is taught; shut: what closes it in a battle
  help: { heading: 'Keys', back: 'Back', more: 'Training teaches the how and why.',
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
      alone: { name: 'Alone', line: a => `You against every giant in the room, nobody beside you. Kill them all inside ${a.minutes ?? 8} minutes.` },
      hunt: { name: 'Hunt the giants', line: a => `You and ${(a.team ?? 4) - 1} bots against every giant in the room. Kill them all inside ${a.minutes ?? 8} minutes.` },
      duel: { name: 'Duel', line: a => `You against one bot, first to ${a.scoreTo ?? 5} downs. ${a.giants === false ? 'No giants: just the two of you.' : 'The giants are in the trees too.'}` },
      tdm: { name: 'Team fight', line: a => `${a.team ?? 4} against ${a.team ?? 4}, first to ${a.scoreTo ?? 30} downs. ${a.giants === false ? 'No giants: just the two sides.' : 'The giants are in the trees too.'}` },
    },
    // the fury row's fourth choice (the duel and the team fight only), the line under it when it is picked, and why a hunt cannot have it
    furies: ['Calm', 'Hungry', 'Nightmare'], none: 'No giants', noneShort: 'The room is empty but for the bots and you.', furyLines: ['They walk, swat and grab.', 'They sprint, smell you and eat whoever they hold.', 'Faster still, quicker blows, keener noses.'],
    noneLine: 'No giants: the room is empty but for the bots and you. Nothing grabs or eats anyone; only blades decide.',
    noneHunt: 'No giants is for the duel and the team fight: a hunt is the giants.', levels: ['Easy', 'Even', 'Hard'],
    best: a => `Best here: ${a.rank ?? ''} · ${a.score ?? 0}`,
  },
  mp: { eyebrow: 'Shared room', heading: 'Multiplayer', back: 'Back', disconnect: 'Back', start: 'Start', leave: 'Leave room', swingOn: 'Real swing: on', noRopes: 'no ropes', endlessRopes: 'endless ropes' },
  // modes: after the training, on to the Modes screen; coop: an army battle in a shared room, by its number (a: n); against: a team fight's sides, yours first (a: ours, theirs)
  end: { modes: 'Modes', army: 'Armies', coop: a => `Co-op ${a.n ?? 1}`, against: a => `${a.ours ?? 4} against ${a.theirs ?? 4}`, again: 'Play again', againArena: 'Play again', toRoom: 'Back to the room', toMp: 'Back to Multiplayer', menu: 'Main menu' },
  // the last freeze of a battle, shown again as it ends (lastkill.js), and the clip of it. tag: over the caption, `final` when that freeze ended the battle; line: who did it to whom
  // (a: by, who, full; by is empty when nobody did); with: what did it, by lastkill.js's names; grav: the same in a room with gravity, where nothing freezes. skip: the way out.
  // watch: the end screen's button when the replay was not shown; again: when it was. save, share: the clip, and the phone's share sheet once the file is made
  replay: {
    tag: { final: 'Final freeze', last: 'Last freeze' }, line: a => !a.by ? `${a.who} ${a.full ? 'frozen' : 'disabled'}` : `${a.by} ${a.full ? 'froze' : 'disabled'} ${a.who}`,
    grav: { tag: { final: 'Final blow', last: 'Last blow' }, line: a => !a.by ? `${a.who} went down` : `${a.by} put ${a.who} down`, watch: 'Watch the last blow' },
    with: { gun: 'Flash gun', m24: 'M24', mg: 'Machine gun', blade: 'Blade', thrown: 'Thrown blade', grenade: 'Grenade', back: 'Their own shot, sent back' },
    skip: { key: 'Any key: skip', pad: 'Any button: skip', touch: 'Tap: skip' },
    watch: 'Watch the last freeze', again: 'Watch again', save: 'Save the clip', saving: 'Making the clip', share: 'Share the clip', saved: 'Clip saved', cut: 'No clip: the game left the screen while it was made', failed: 'No clip: this browser would not record it',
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
      tdm: { key: () => `A frozen body is cover you can carry: drift into one, hold ${key('grab')}, and it drifts with you. Push off it to send it one way and yourself the other.`,
        pad: () => `A frozen body is cover you can carry: drift into one, hold ${padName('grab')}, and it drifts with you. Push off it to send it one way and yourself the other.`,
        touch: () => `A frozen body is cover you can carry: drift into one, hold ${touchName('grab')}, and it drifts with you. Push off it to send it one way and yourself the other.` },
      ctf: { key: 'Throw the flag to a teammate further down the room (the blade key while carrying). Touch your own dropped flag to send it home.',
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
    autoCatch: { key: () => `Off: hold ${key('grab')} to catch, fast arrivals ricochet`, pad: () => `Off: hold ${padName('grab')} to catch, fast arrivals ricochet`, touch: () => `Off: hold ${touchName('grab')} to catch, fast arrivals ricochet` },
    trim: { key: () => `In the air ${wasd()} steers a little. Off: a flight is a straight line, by the book`, pad: () => `In the air ${padName('forward').replace(' ↑', '')} steers a little. Off: a flight is a straight line, by the book`, touch: () => `In the air the ${touchName('forward').replace(' ↑', '')} steers a little. Off: a flight is a straight line, by the book` },
    // the real swing, an experiment: the row's name, and the line under it. a: the key or button that changes the style
    swingLabel: 'Experimental: real swing',
    swing: { key: () => `The blade sweeps and takes a moment to land. Three styles, fast, medium and strong: ${key('style')} changes yours. Press again as a swing ends to chain the next. An experiment: it may change or go away`,
      pad: () => `The blade sweeps and takes a moment to land. Three styles, fast, medium and strong: ${padName('style')} changes yours. Press again as a swing ends to chain the next. An experiment: it may change or go away`,
      touch: () => `The blade sweeps and takes a moment to land. Three styles, fast, medium and strong: the ${touchName('style')} button by the blade changes yours. Tap again as a swing ends to chain the next. An experiment: it may change or go away` },
    // Set down and the roll keys: off unless asked for. The row's name, and the line under it
    rollLabel: 'Roll and Set down keys',
    rollKeys: { key: () => `On: ${key('setdown')} turns you so the enemy gate is under your feet, and ${key('rollL')} and ${key('rollR')} roll the view`, pad: () => `On: ${padName('setdown')} turns you so the enemy gate is under your feet`, touch: () => `On: a ${touchName('setdown')} button turns you so the enemy gate is under your feet` },
    // a key refused while binding (keys.js BROWSER_KEYS): the browser's own, and the binding goes on listening
    browserKey: 'Ctrl, Alt and the system key belong to the browser: with a move key they are its shortcuts (Ctrl+W closes the tab). Press another key.',
    hints: { key: 'What you can do right now, in your own keys', pad: 'What you can do right now, in your own keys', touch: 'What you can do right now, by the buttons on screen' },
  },
  pause: {
    // a watcher pauses nothing, so their menu's heading says what they are doing and has no small line above it. Whoever is
    // in a room on a server, seated or watching, reads Leave room on the button that takes them out of it; alone it is Main menu
    eyebrow: 'Hold position', eyebrowWatching: '', heading: 'Paused', headingWatching: 'Watching', resume: 'Resume', settings: 'Settings', help: 'Help', leave: 'Main menu', leaveRoom: 'Leave room',
    watching: { key: `The battle goes on. ${FIXED.pause} or a click outside to go back to it.`, pad: `The battle goes on. ${FIXED.pause} or a click outside to go back to it.`, touch: 'The battle goes on. Tap outside to go back to it.' },
    online: 'The battle goes on without you: your soldier holds still until you are back.',
    alone: 'Your body keeps drifting. The battle does not.',
    restart: 'Restart', sandbox: 'Sandbox panel',
  },
  // the Sandbox panel (sbxpanel.js): tabs of tiles, few words. The Rules tab is the Feel cards (tune)
  sbx: {
    heading: 'Sandbox', tabs: { spawn: 'Spawn', rules: 'Rules', world: 'World', scenes: 'Scenes', weapons: 'Weapons' },
    giant: 'Giant', bot: 'Bot', target: 'Target', weapon: 'Sword', place: 'Place where I look', size: 'Size', fury: 'Fury', side: 'Side', level: 'Level',
    sizes: ['8 m', '15 m', '25 m'], furies: ['Calm', 'Hungry', 'Mad'], levels: ['Easy', 'Even', 'Hard'], sides: ['Ours', 'Theirs'], still: 'Still', mover: 'Mover',
    gravity: 'Gravity', gravities: ['Off', 'Low', 'Forest', 'Heavy'], watch: 'Watch the bots',
    hold: 'Hold', run: 'Run', half: '½', quarter: '¼', step: 'Step', restart: 'Restart', undo: 'Undo', rebuilding: 'Rebuilding…', undoFar: 'Undone from the start of the scene: it has run too long to keep your own moves',
    save: 'Save to a file', load: 'Load a file', loaded: a => `Loaded: ${a?.name ?? 'a scene'}`, bad: 'Not a scene file', diverged: a => `Replayed, but it went its own way at tick ${a?.t ?? '?'}`,
    arms: { twin: 'Two swords', blades: 'One sword', guns: 'Gun', standard: 'Gun and sword', sniper: 'Sniper', grenadier: 'Grenadier' }, sword: 'Sword length', style: 'Style', styles: { fast: 'Fast', medium: 'Medium', strong: 'Strong' },
    hits: 'Last hits', hitHead: 'What|Where|m/s|Bite|Came to', noHits: 'Hit something: it shows here.',
    hit: { target: 'Target', bot: 'Bot', giant: 'Giant', cut: 'Cut', glance: 'Glance', shot: 'Shot', clash: 'Clash', froze: 'Frozen', held: 'Stood', none: '—', out: 'Out', won: 'Won', lost: 'Lost', down: 'Down', hangs: 'Arm hangs', lame: 'Lamed',
      part: { arms: 'Arm', arm: 'Arm', legs: 'Legs', body: 'Body', head: 'Head', torso: 'Body', nape: 'Nape', knee: 'Knee', blade: 'Blade' } },
    look: { giant: a => `Giant · ${a?.size ?? '?'} m`, bot: a => `Bot · ${a?.side ?? ''}`, target: 'Target', freeze: 'Freeze', thaw: 'Thaw', remove: 'Remove', give: 'Give' },
    count: a => `${a?.giants ?? 0} giants · ${a?.bots ?? 0} bots · ${a?.targets ?? 0} targets · tick ${a?.tick ?? 0}`,
    noGiant: 'Giants stand only where there is gravity.', online: 'The sandbox is a battle of your own.',
    // the sword lab's truth (lab.js): its switch in the World tab, and its readout over the game
    truth: 'Truth', lab: {
      you: 'You', suit: a => `Suit ${a?.id ?? '?'}`, none: 'No swing yet.',
      swinging: a => `${a?.who ?? '?'}: drawn point ${a?.tick ?? '?'} m from the rules' this tick (${(a?.ahead ?? 0) >= 0 ? `${a?.ahead ?? 0} m ahead` : `${-a.ahead} m behind`}), ${a?.between ?? '?'} m from the nearest pose between ticks; reach drawn ${a?.drawnReach ?? '?'} m, rules ${a?.rulesReach ?? '?'} m`,
      held: a => `${a?.who ?? '?'} holding: the rules have only the grip; drawn point ${a?.drawnReach ?? '?'} m from it, rules' reach ${a?.rulesReach ?? '?'} m`, noBlade: a => `${a?.who ?? '?'} holding: no blade drawn`,
    },
  },
  // the Launch Room: a step is its title (t) and what to do (s). a: min (the slowest swing), whipMin, whipWindow, round (the room)
  // the first flight: a new player's first Play. A step is a title of at most four words (t) and one line of at most 60 characters that begins with the control (s);
  // ready stands for a moment before the fight starts; skip names what skips it
  first: {
    name: 'First flight', ready: 'You are ready.', readyLine: 'The fight starts now.',
    steps: {
      look: { t: 'Look around', s: { key: () => `${chip(FIXED.look)} Move it to look around`, pad: () => `${chip(padName('look'))} Look around`, touch: () => `${chip('Drag')} anywhere to look around` } },
      push: { t: 'Push off the wall', s: all(() => `${kbd('push')} Push off toward where you look`) },
      catch: { t: 'Catch a star', s: all(() => `${kbd('push')} Aim at the marked star and push · ${kbd('grab')} holds on`) },
      balls: { t: 'Open fire', s: { key: () => `${chip(FIXED.fire)} Fire at the red balls: the nearest is marked`, pad: () => `${chip(padName('fire'))} Fire at the red balls: the nearest is marked`, touch: () => `${chip(touchName('fire'))} Fire at the red balls: the nearest is marked` } },
      gate: { t: 'Through the far gate', s: all(() => `${kbd('push')} Aim at the gate's mark and push`) },
    },
    // the marks of the first flight and of the first battle, and that battle's plain objective. a: colour (the enemy side's, a word)
    marks: { star: 'Star', ball: 'Ball', gate: 'Gate', enemy: 'Enemy' }, objective: a => `Freeze the ${a.colour ?? 'red'} army`, objectiveLine: 'Hit = frozen. Freeze them all.', turn: 'Turn sideways for the whole room',
    skip: { key: () => `Skip ${chip('Enter')}`, pad: () => `Skip ${chip(padName('skip'))}`, touch: 'Skip' },
  },
  // the full training: a step is one idea in at most 140 characters, the control first. The keys alone are on the key card (Help)
  tutorial: {
    skipStep: { key: () => `Skip step ${chip('Enter')}`, pad: () => `Skip step ${chip(padName('skip'))}`, touch: 'Skip step' },
    backStep: { key: () => `Back a step ${chip('←')}`, pad: 'Back a step', touch: 'Back a step' },
    steps: {
      look: { t: 'Look around', s: { key: () => `Move the ${FIXED.look.toLowerCase()}. Your head turns and your body follows.`, pad: () => `Move the ${padName('look')}. Your head turns and your body follows.`, touch: 'Drag anywhere. Your head turns and your body follows.' } },
      push: { t: 'Push off the wall', s: all(() => `${kbd('push')} pushes you off toward where you look. You keep that speed until something stops you.`) },
      catch: { t: 'Catch a star', s: all(a => `${kbd('grab')} holds on. Drift into a star and your hands catch it; near anything at ${a.min} m/s or under, holding it stops you dead.`) },
      crawl: { t: 'Crawl along it', s: { key: a => `${kbdMove()} moves you hand over hand across the surface, round its edges too. ${a.roll ? `${kbd('rollL')} ${kbd('rollR')} roll the view.` : ''}`, pad: () => `${kbdMove()} moves you hand over hand across the surface, round its edges too.`, touch: () => `${kbdMove()} moves you hand over hand across the surface, round its edges too.` } },
      longPush: { t: 'A long push', s: all(() => `Hold ${kbd('push')} to coil your legs, and let go at full charge: as fast as legs will send you.`) },
      trim: { t: 'Trim your flight', s: all(() => `${kbdMove()} in the air fires your trim jets: steer onto a star, or brake. Touching anything refills them.`) },
      kick: { t: 'Kick through', s: all(() => `${kbd('push')} just as you land on a star, and you leave where you look with most of your speed.`) },
      swing: { t: 'Swing round a star', s: all(a => `Hold ${kbd('grab')} as you fly close past a star faster than ${a.min} m/s: you go round it. Let go to fly off.`) },
      rope: { t: 'Fire a rope', s: all(() => `Hold ${kbd('lineL')} or ${kbd('lineR')} looking at a star: a rope reels you to your crosshair. Let go to fly off.`) },
      ropes: { t: 'Two ropes', s: { key: () => `Hold ${kbd('lineL')}, turn, and hold ${kbd('lineR')} too: a rope from each hand, on two things.`,
        pad: () => `Hold ${kbd('lineR')}, turn, and press ${kbd('line2')} for the other hand: a rope from each hand, on two things.`,
        touch: () => `Hold ${kbd('lineL')}, turn, and hold ${kbd('lineR')} too: a rope from each hand, on two things.` } },
      whip: { t: 'The whip', s: a => `Let go of a rope above ${a.whipMin} m/s with a blade on you: the whip is on for ${a.whipWindow} seconds, and your next cut reaches further.` },
      balls: { t: 'The flying balls', s: { key: () => `${chip(FIXED.fire)} fires. The dark balls with red seams are your targets: a hit lights one blue. Light five.`,
        pad: () => `${padName('fire')} to fire. The dark balls with red seams are your targets: a hit lights one blue. Light five.`,
        touch: () => `Tap ${chip(touchName('fire'))}: a hit lights a ball blue. The dark balls with red seams are your targets. Light five.` } },
      kickBall: { t: 'Kick off a ball', s: all(() => `${kbd('push')} as a ball comes in reach: you kick off it, and you and the ball go opposite ways.`) },
      shield: { t: 'Hold a body as a shield', s: all(() => `Hold ${kbd('grab')} next to a ball or anyone frozen: it is in your hands and takes the shots meant for you. ${kbd('push')} throws it.`) },
      setdown: { t: 'Set your down', s: all(() => `${kbd('setdown')} rolls your body so the far gate is under your feet. Look down to see the enemy.`) },
      tuck: { t: 'Knees up', s: all(() => `${kbd('tuck')} tucks your legs in front of your chest, where they take the hits meant for it.`) },
      blade: { t: 'Draw your blade', s: { key: () => `${chip(FIXED.blade)} draws the blade and cuts; while it is out your trigger cuts too. ${kbd('swap')} swaps back. ${kbd('throw')} throws it.`,
        pad: () => `${padName('blade')} draws the blade and cuts; while it is out your trigger cuts too. ${kbd('swap')} swaps back. ${kbd('throw')} throws it.`,
        touch: () => `${chip(touchName('blade'))} draws it and cuts; while it is out ${chip(touchName('fire'))} reads ${chip('Cut')} and the gun is away. ${kbd('swap')} swaps back. ${kbd('throw')} throws it.` } },
      guard: { t: 'Guard', s: { key: () => guardSay(chip(FIXED.blade)), pad: () => guardSay(padName('blade')), touch: () => guardSay(chip(touchName('blade'))) } },
      cutRope: { t: 'Cut a rope', s: { key: () => cutRopeSay(chip(FIXED.blade)), pad: () => cutRopeSay(padName('blade')), touch: () => cutRopeSay(chip(touchName('blade'))) } },
      hands: { t: 'Both hands free', s: all(() => `${kbd('stow')} puts your weapon on its clip: free hands catch faster flights and crawl faster. Again takes it back out.`) },
      order: { t: 'Give an order', s: { key: () => `${kbd('hold')} while you look at a star: your squad holds it. ${chip(squadKeys())} picks a squad: the last is all of them.`,
        pad: () => `${kbd('hold')} while you look at a star: your squad holds it. ${chip(padName('toons'))} steps through the squads.`,
        touch: 'Look at a star and press <kbd>Orders</kbd>, then Hold that star: your squad holds it. The row on the panel picks a squad.' } },
      gate: { t: 'Through the far gate', s: { key: () => gateSay(kbd('push')), pad: () => gateSay(kbd('push')), touch: () => gateSay(chip(touchName('fire'))) } },
    },
    cleared: 'Launch Room cleared',
    practice: 'Free practice',
    practiceStart: { key: `Shoot the balls, kick off them, hold them. ${FIXED.pause} to leave.`, pad: () => `Shoot the balls, kick off them, hold them. ${padName('pause')} to leave.`, touch: () => `Shoot the balls, kick off them, hold them. ${touchName('pause')} to leave.` },
    practiceCount: { key: a => `${a.kills} lit · ${a.kicks} kicks · ${a.swings} swings. ${FIXED.pause} to leave.`, pad: a => `${a.kills} lit · ${a.kicks} kicks · ${a.swings} swings. ${padName('pause')} to leave.`, touch: a => `${a.kills} lit · ${a.kicks} kicks · ${a.swings} swings. ${touchName('pause')} to leave.` },
  },
  // lines on the HUD that name a control
  hud: {
    // where the HUD counts ropes, in a battle whose ropes are endless
    endless: '∞',
    // who your orders go to, and the keys that pick (a: n, a squad's number, or 0 for all of them)
    ordersTo: a => `Orders to: ${a.n ? `squad ${a.n}` : 'all squads'} · ${key('squad1')}–${key('squad5')} select · ${key('squadAll')} all`,
    flagTaken: { key: () => `You have their flag. Bring it to yours. Hold ${FIXED.blade} to throw it.`, pad: () => `You have their flag. Bring it to yours. Hold ${padName('blade')} to throw it.`, touch: 'You have their flag. Bring it to yours. Hold the Flag button to throw it.' },
    holdFort: { key: () => `Hold the fort. ${key('grab')} beside a frozen teammate thaws them.`, pad: () => `Hold the fort. ${padName('grab')} beside a frozen teammate thaws them.`, touch: () => `Hold the fort. ${touchName('grab')} beside a frozen teammate thaws them.` },
    // the keyboard's is in small letters, whatever the key
    catchHint: { key: () => ` · hold ${key('grab').toLowerCase()} to catch`, pad: () => ` · hold ${padName('grab')} to catch`, touch: () => ` · hold ${touchName('grab')} to catch` },
    takeOver: { key: a => `${key('push')} · take over ${a.who}`, pad: a => `${padName('push')} · take over ${a.who}`, touch: a => `Tap ${touchName('fire')} · take over ${a.who}` },
    // held by another suit (main.js updateHeld): who has you, and the two ways out, twisting against the grip or pushing off it. a: who
    held: { t: a => `Held by ${a.who ?? 'a suit'}`, s: all(() => `twist with ${kbdMove()} · push off with ${kbd('push')}`), log: a => `${a.who ?? 'A suit'} has hold of you.` },
    thaw: { t: a => `Thaw ${a.who}`, s: { key: a => `Hold ${chip(key('grab'))} beside them · ${a.pct}%`, pad: a => `Hold ${chip(padName('grab'))} beside them · ${a.pct}%`, touch: a => `Hold ${chip(touchName('grab'))} beside them · ${a.pct}%` } },
  },
  // the hint line: what the situation you are in lets you do. a: contact, bladeOut, blade, claws, noCut, trim, rope (a rope to spare)
  // the word by the crosshair for what your blade just did (the real swing, an experiment)
  hit: { glanced: 'Glanced off' },
  // the word beside the crosshair while a swing started now could decide (a room with gravity): on a foe, and on a giant's nape
  cue: { foe: 'Strike', nape: 'Nape' },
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
    label: { m24: 'Rifle', grenade: 'Grenades' }, kitLabel: 'Arms', kit: a => a.next ? `${a.carry} · next suit: ${a.next}` : `${a.carry}`, now: a => `You drew: ${a.carry}`, next: a => `Your next suit carries: ${a.carry}.`, btn: { gun: 'Gun', m24: 'Rifle', grenade: 'Grenade', blade: 'Blade' },
    m24: a => !a.inHand ? 'M24 slung' : a.bolt ? 'M24 · bolt' : a.scoped ? 'M24 · scoped' : 'M24 · ready',
    grenade: a => !a.n ? 'None left' : `${a.n} left${a.inHand ? ' · in hand' : ''}`,
    throwBtn: a => a.n ? `Throw ${a.n}` : 'Throw',
    burst: a => !a.n ? 'Burst · nobody caught' : `Burst · ${a.n} caught`,
    thrown: a => a.n ? `Grenade away. ${a.n} left.` : 'Grenade away. That was the last.',
    through: a => a.n > 1 ? `Through ${a.n} frozen suits.` : 'Through a frozen suit.',
  },
  feed: { whip: a => a.swing ? `The whip is on: no jets. Meet them at ${a.strong} m/s or more and a swing that lands freezes the whole suit.` : 'The whip is on: the next cut goes through anything. No jets.' },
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
      stun: 'staggered: no rope, no jump, no cut',
      rope: a => a.gas ? 'hold the rope: it pulls · let go to fly on with your speed' : 'tank empty: the rope holds but does not pull · stand or hold on to refill',
      air: { key: () => `hold ${kbd('lineL') + kbd('lineR')} rope · ${kbd('tuck')} just before you land rolls · ${kbd('tuck')} with ${kbdMove()} sidesteps`,
        pad: () => `${kbd('lineR')} rope · ${kbd('tuck')} just before you land rolls · ${kbd('tuck')} with ${kbdMove()} sidesteps`,
        touch: () => `hold ${kbd('lineL')} or ${kbd('lineR')} · ${kbd('tuck')} just before you land rolls · ${kbd('tuck')} with ${kbdMove()} sidesteps` },
      hold: all(() => `${kbdMove()} climb · ${kbd('push')} jump off · let go of ${kbd('grab')} to drop`),
      lean: all(() => `hold ${kbd('grab')} to hold on`),
      // legs hurt: no jump and no roll, a slower walk; the ropes still work
      hurtGround: { key: () => `legs hurt · ${kbdMove()} walk, slower · hold ${kbd('lineL') + kbd('lineR')} rope`, pad: () => `legs hurt · ${kbdMove()} walk, slower · ${kbd('lineR')} rope`, touch: () => `legs hurt · ${kbdMove()} walk, slower · hold ${kbd('lineL')} or ${kbd('lineR')}` },
      hurtAir: { key: () => `legs hurt: no roll · hold ${kbd('lineL') + kbd('lineR')} rope`, pad: () => `legs hurt: no roll · ${kbd('lineR')} rope`, touch: () => `legs hurt: no roll · hold ${kbd('lineL')} or ${kbd('lineR')}` },
      ground: { key: () => `${kbdMove()} walk · ${kbd('push')} jump · hold ${kbd('lineL') + kbd('lineR')} rope · ${kbd('tuck')} with ${kbdMove()} rolls`,
        pad: () => `${kbdMove()} walk · ${kbd('push')} jump · ${kbd('lineR')} rope · ${kbd('tuck')} with ${kbdMove()} rolls`,
        touch: () => `${kbdMove()} walk · ${kbd('push')} jump · hold ${kbd('lineL')} or ${kbd('lineR')} · ${kbd('tuck')} with ${kbdMove()} rolls` },
    },
    // the lessons (coach.js): the hint line's words the first time a moment needs one, until the player has done it
    // rush: Grab held within GRAV.landFrom of a rope's anchor brakes the flight to GRAV.landSpeed, under the first impact, and a hand catches that (gravity.js ropePull);
    // shown only when that holds now (coach.js ropeRush: gas, arms free, no stagger, under brakeMost). hard: shown after a stagger only (legs whole, so Tuck works). Tuck pressed GRAV.rollBefore ticks before the contact or rollAfter after takes one tier off, under rollMost (gravity.js settle). hang: the hold hint, and a perch fills the tank at GRAV.perch
    lessons: {
      rush: all(() => `hold ${kbd('grab')} before the trunk: the rope brakes you and you hang on`),
      hard: all(() => `next time, ${kbd('tuck')} just before you land rolls it a step softer (under ${GRAV.rollMost} m/s)`),
      hang: all(() => `hanging on: ${kbdMove()} climb · ${kbd('push')} jump off · let go of ${kbd('grab')} to drop · up a tree the tank fills fast`),
    },
  },
  // the fights of a room with gravity, where there is no gate to take: the objective box, the scoreboard, the markers and the end screen.
  // hunt: the pilots against the giants. a: left, dead (giants), eaten (hunters eaten, the whole side), cut (m/s at the nape), time ('3:42')
  hunt: {
    t: a => (a = hunt0(a), `${a.left} ${giants(a.left)} left · ${a.dead} dead`),
    s: a => (a = hunt0(a), `Cut the back of a neck at ${a.cut} m/s or faster. ${a.eaten ? `Eaten ${times(a.eaten)}` : 'Nobody eaten yet'}.`),
    ours: 'Dead', theirs: 'Left', marker: 'Giant', map: 'Tactical · giants in orange', inRoom: a => `${a.name ?? 'Hunt'}. ${a.n ?? 0} giants in the trees.`,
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
    s: a => (a = downs0(a), `${a.to ? '' : 'No score ends it. '}A suit that is down gets up ${a.gates ? 'at its gate' : 'where its side started'} after ${a.respawn} s.`),
  },
  hints: {
    letGo: all(() => `${kbd('push')} let go and drift off`),
    blockLead: all(a => `${a.contact ? `${kbd('push')} launch the block · ` : ''}any other order breaks it`),
    blockRank: all(() => `${kbd('grab')} let go`),
    swing: all(() => `let go of ${kbd('grab')} to fly off · ${kbd('push')} kick off`),
    landing: all(() => `${kbd('push')} kick through · hold ${kbd('grab')} to brake`),
    guard: { key: () => `guard up · ${FIXED.fire} cuts · ${kbd('throw')} throws`, pad: () => `guard up · ${kbd('fire')} cuts · ${kbd('throw')} throws`, touch: () => `guard up · ${chip('Cut')} cuts · ${kbd('throw')} throws` },
    knocked: 'blade knocked down',
    whip: { key: a => `whip on · ${cutKey(a)} cut · no jets`, pad: a => `whip on · ${cutPad(a)} cut · no jets`, touch: a => `whip on${cutTouch(a)} · no jets` },
    // the same moment with the real swing on (an experiment): the whip promises nothing, the speed you meet them at does
    whipSwing: { key: a => `whip on · no jets · ${cutKey(a)} swing · speed is what cuts`, pad: a => `whip on · no jets · ${cutPad(a)} swing · speed is what cuts`, touch: a => `whip on · no jets${cutTouch(a)} · speed is what cuts` },
    hooked: { key: a => `a rope is on you · look along it, ${cutKey(a)} cuts it`, pad: a => `a rope is on you · look along it, ${cutPad(a)} cuts it`, touch: a => `a rope is on you · look along it, ${chip(a.bladeOut ? 'Cut' : touchName('blade'))} cuts it` },
    onRope: 'let go of the rope to fly off',
    holdBody: all(a => `${a.contact ? '' : `${kbd('push')} throw it · `}look to swing it · let go of ${kbd('grab')} to drop it`),
    clinch: { key: a => `${kbd('push')} throw them off · ${kbdMove()} climb round · ${cutKey(a)} cut`, pad: a => `${kbd('push')} throw them off · ${kbdMove()} climb round · ${cutPad(a)} cut`, touch: a => `${kbd('push')} throw them off · ${kbdMove()} climb round${cutTouch(a)}` },
    noBlade: 'no blade: touch that frozen body to take its blade',
    inReach: all(() => `${kbd('push')} kick off · ${kbd('grab')} grab`),
    flying: { key: a => `${a.trim ? `${kbdMove()} trim · ` : ''}${kbd('push')} on landing to keep going · ${kbd('grab')} to swing past${a.rope ? ` · ${kbd('lineL') + kbd('lineR')} rope` : ''}`,
      pad: a => `${a.trim ? `${kbdMove()} trim · ` : ''}${kbd('push')} on landing to keep going · ${kbd('grab')} to swing past${a.rope ? ` · ${kbd('lineR')} rope` : ''}`,
      touch: a => `${a.trim ? `${kbdMove()} trim · ` : ''}${kbd('push')} on landing to keep going · ${kbd('grab')} to swing past` },
    handsFree: { key: () => `hands free · ${kbd('stow')} or ${FIXED.fire} takes the weapon out`, pad: () => `hands free · ${kbd('stow')} or ${kbd('fire')} takes the weapon out`, touch: () => `hands free · ${kbd('stow')} or ${kbd('fire')} takes the weapon out` },
    charge: all(() => `hold ${kbd('push')} to charge · ${kbd('help')} keys`),
  },
  // the tuning panel (tunepanel.js): a battle of your own in a room with gravity. The cards' and the numbers' own words are in tune.js
  // the one Settings screen: its tabs, and a word or two for each control. What a control does is said in its tooltip (tip), seen on hover or focus
  set: {
    heading: 'Settings', back: 'Back', reset: 'Reset', resetSure: 'Again to reset', here: 'Kept in this browser only. Reset puts every setting back.',
    tabs: { play: 'Play', feel: 'Feel', presets: 'Presets', look: 'Look', screen: 'Screen', sound: 'Sound', hands: 'Hands', keys: 'Keys' },
    // the bots' skill, one name everywhere: the stored values are the same 0, 1, 2 as before (SET.diff, the giants' pick, a level in Feel)
    bots: 'Bots', levels: ['Easy', 'Even', 'Hard'], room: 'Room', arms: 'Arms', myArms: 'Your arms', myArmsTip: `What you carry in a Mixed battle. Changed in a battle, it is in your hands in the first ${MIXED.swapFor} seconds of a suit, and otherwise comes with your next suit.`, ropes: 'Ropes', ropesOpts: { on: 'On', off: 'Off', endless: 'Endless' }, teams: 'Teams', yours: 'Yours', theirs: 'Theirs', auto: 'Auto',
    kit: 'Kit', kits: { bare: 'Bare', full: 'Full kit' }, kitTip: 'Bare: guns only, no ropes, no trim, The Sphere: a flight is a straight line. Full kit: everything on.',
    mouse: 'Aim', stick: 'Stick', fov: 'View', invert: 'Invert Y', shake: 'Shake', shakeTip: 'The camera kicks and shakes with a push, a hit, a landing.',
    quality: 'Quality', qualities: ['Auto', 'Low', 'Medium', 'High'], qualityTip: a => a && a.name ? `Now ${a.name} at ${a.scale}x scale${a.auto ? ' (auto)' : ''}.` : 'Auto picks for this machine.',
    gore: 'Gore', goreTip: 'Blood and torn bodies when a giant eats. Off: dust, and every body stays whole.', hints: 'Hints', callouts: 'Callouts', calloutsTip: 'Big words for a great moment: Giant down, Air kill.',
    ropeRing: 'Rope ring', ropeRingTip: 'Where a rope would catch: the crosshair and a ring.', landRing: 'Land ring', landRingTip: 'Where a push or a drift will land you.',
    music: 'Music', effects: 'Effects', mute: 'Mute', muteTip: 'Every sound off, until you turn it back on.',
    catch: 'Auto-catch', trim: 'Trim', roll: 'Roll keys', swing: 'Real swing', defaultKeys: 'Default keys',
    // Feel: which battles the tuning is used in, said by an icon; its tooltip
    feelWhere: 'Used in battles of your own. Shield works in any room; the other cards need a room with gravity. Online battles keep the rules\' own numbers.',
    feelOff: 'Not used in this battle: it is online or a lesson.',
    feelPart: 'This battle is weightless: only the Shield card is used. The other cards need a room with gravity.',
  },
  // Feel: a short name for each of tune.js's knobs (its long label and what it does are the tooltip), and each card's
  feel: {
    cardOff: 'Not used in this weightless battle. These numbers need a room with gravity.',
    cards: { fall: 'Fall', ropes: 'Ropes', gas: 'Gas', hurt: 'Hurt', roll: 'Roll', swords: 'Swords', tuck: 'Shield', giants: 'Giants', bots: 'Bots' },
    names: { g: 'Gravity', jump: 'Jump', walk: 'Walk', air: 'Air steer', airmax: 'Steer budget', pull: 'Pull', kick: 'Catch kick', soft: 'Top speed', rope: 'Reach', refire: 'Reload',
      miss: 'Miss cost', power: 'Pull fade', pullMost: 'Two-rope pull', hard: 'Speed cap', breakG: 'Snap turn', near: 'Hold zone', landFrom: 'Brake from', landSpeed: 'Brake to',
      gas: 'Tank', refill: 'Refill', hurt: 'Stagger', hurtLegs: 'Legs', hurtFull: 'Down', stagger: 'Stagger time',
      rollBefore: 'Early tuck', rollAfter: 'Late tuck', rollKeep: 'Speed kept', rollMost: 'Too fast', rollLock: 'Lockout', rollTicks: 'Roll time', rollBurst: 'Burst', rollR: 'Ball size', rollSmall: 'Small for', rollCd: 'Cooldown', rollGround: 'Roll length',
      sword: 'Length', limb: 'Bite', decide: 'Takedown', fly: 'Run-in', reelFor: 'Reel', giantCut: 'Neck cut', clashWindow: 'Clash time', cutWindup: 'Windup', tapTicks: 'Tap',
      tuckCone: 'Cover', tuckShove: 'Shove', tuckMg: 'Machine gun', tuckSpin: 'Turn', tuckLift: 'Held up',
      fury: 'Fury', sight: 'Sight', sprint: 'Sprint', reach: 'Arms', hold: 'Hold', fell: 'Tree tearing', count: 'Count',
      botsK: 'Level', botsC: 'Level', early: 'Timing', misjudge: 'Let-go', commit: 'Commit', feint: 'Feint', cruise: 'Height', low: 'Gas kept' },
    // the small pictures' bars
    meter: { pull: 'Pull', tank: 'Tank', ground: 'Ground', perch: 'Perch', jump: 'Jump', body: 'Body', window: 'Tuck', cover: 'Cover', shove: 'Shot', mgShove: 'Machine gun' },
    advanced: 'Advanced', reset: 'Reset',
    // which side's bots are stronger, as arrows to the side columns (left: the first side): the whole label is the tooltip
    strong: { kestrel: '◀', even: '=', condor: '▶' }, link: '🔗',
  },
  // Presets: the tiles, the one made the default marked with a star
  presets: { save: 'Save', name: 'Name', makeDefault: '★ Make default', rename: 'Rename', del: 'Delete', sure: 'Sure?', copy: 'Copy', copied: 'Copied' },
  tune: {
    open: 'Tune', eyebrow: 'Tuning · this battle', heading: 'Tune', done: 'Done',
    how: 'Open a card and move a slider: the battle changes at once. The white notch on each scale is the rules\' own number; a dot marks one you changed. A reload puts the rules\' own back; My sets keeps what you like.',
    under: a => a && a.v != null ? `< ${a.v} m/s · ${a.h} m` : '<', from: a => a && a.v != null ? `${a.v} m/s · ${a.h} m` : '',
    off: 'Tuning works in a battle of your own, not in a lesson.',
    whole: 'Whole set', thisCard: 'This card', reset: 'Reset', more: a => `More${a && a.n ? ` (${a.n})` : ''}`, changed: a => a && a.n ? `${a.n} changed` : '', was: a => `was ${a && a.v != null ? a.v : 'as built'}`,
    run: 'Running', held: 'Paused', speed: 'Full speed|Half|Quarter', gore: 'Gore on|Gore off', watch: 'Watch the bots', watching: 'Watching', prev: 'Previous', next: 'Next', free: 'Free camera',
    score: 'Score while you watch', scoreRow: 'Hits|Downs|Fell', level: 'Level',
    botsBoth: 'Both sides: the rules keep one table of what a bot can do, so these move every bot (each level keeps its own step from the middle one).',
    mine: 'My sets', mineWhat: 'Keep numbers you like under a name. They stay in this browser.', name: 'A name for these numbers', save: 'Save', load: 'Load', del: 'Delete', sure: 'Sure?', none: 'Nothing saved yet.',
    copy: 'Copy', copyWhat: 'One line to paste to the agent, and a link that opens the sandbox\'s forest with these numbers.', copyLine: 'Copy line', copyLink: 'Copy sandbox link', copied: 'Copied', nothing: 'Nothing changed: the rules\' own numbers.',
  },
};
/* The key card (Help), and the one list of what a player can do: every action once, with the two or three words that say what it does.
   The card shows them under four heads; Settings > Keys names its rows from the same list (keyLabel). No key is written here: a row's caps are read
   from the live key map for the device in hand (keyCap), so a rebind, a pad or a phone changes the card and nothing else has to.
   A row: id (an action of keys.js, one of FIXED's, or a few together: move, ropes, rolls, orders), name (its row in Settings > Keys), does (the card's words),
   grav (the same in a room with gravity), if (shown only when the battle has it: ropes, blade, swap, scope, style, roll, own, squads, mg: a machine gun) */
export const KEYCARD = [
  ['Move', [
    { id: 'look', does: 'look' },
    { id: 'move', does: 'crawl · trim in air', grav: 'walk · climb' },
    { id: 'push', name: 'Push', does: 'push off · kick', grav: 'jump' },
    { id: 'grab', name: 'Grab', does: 'grab · brake · swing', grav: 'hold on' },
    { id: 'tuck', name: 'Tuck', does: 'knees up: a shield', grav: 'roll a landing' },
    { id: 'ropes', does: 'ropes, a hand each', if: 'ropes' },
    { id: 'setdown', name: 'Set down', does: 'their gate under your feet', if: 'roll' },
    { id: 'rolls', does: 'roll the view', if: 'roll' },
  ]],
  ['Weapons', [
    { id: 'fire', does: 'fire · cut', gunOnly: 'fire', bladeOnly: 'cut' },
    { id: 'blade', does: 'blade · hold to guard', if: 'blade' },
    { id: 'scope', does: 'scope', if: 'scope' },
    { id: 'use', name: 'Use', does: 'take or leave the machine gun', if: 'mg' },
    { id: 'slots', does: 'a weapon by its number', if: 'swap' },
    { id: 'last', name: 'Last weapon', does: 'the weapon before', if: 'swap' },
    { id: 'swap', name: 'Swap', does: 'next weapon', if: 'swap' },
    { id: 'throw', name: 'Throw', does: 'throw the blade', if: 'blade' },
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
  ]],
  ['Game', [
    { id: 'help', name: 'Help', does: 'this card' },
    { id: 'map', name: 'Map', does: 'map' },
    { id: 'pause', does: 'pause' },
    { id: 'mute', name: 'Sound', does: 'sound on or off' },
    { id: 'restart', name: 'Restart', does: 'restart', if: 'own' },
    { id: 'tune', name: 'Sandbox', does: 'sandbox panel', if: 'own' },
  ]],
];
// the rows of Settings > Keys that are one of several on the card: the four of the move keys, the two ropes, the two rolls
const KEY_NAMES = { forward: 'Forward', back: 'Back', left: 'Left', right: 'Right', lineL: 'Rope left', lineR: 'Rope right', rollL: 'Roll left', rollR: 'Roll right',
  slot1: 'Weapon 1 · gun', slot2: 'Weapon 2 · blade', slot3: 'Weapon 3 · M24', slot4: 'Weapon 4 · grenades', squad1: 'Squad 1', squad2: 'Squad 2', squad3: 'Squad 3', squad4: 'Squad 4', squad5: 'Squad 5', squadAll: 'All squads' };
export const keyLabel = id => KEY_NAMES[id] || KEYCARD.flatMap(([, rows]) => rows).find(r => r.id === id)?.name;
// several controls on one row, by the device: a pad has one rope button and no roll, only a phone has an Orders button, only a keyboard has the weapons' numbers and a key a squad.
// a.slots: the numbers this battle's arms answer to (the places in the rules' SLOTS that are carried), all four when not told
const TOGETHER = { move: () => kbdMove(), ropes: f => f === 'pad' ? kbd('lineR') : kbd('lineL') + kbd('lineR'), rolls: f => f === 'key' ? kbd('rollL') + kbd('rollR') : '', orders: f => f === 'touch' ? chip(touchName('follow').split(':')[0]) : '',
  slots: (f, a) => f === 'key' ? (a.slots || [1, 2, 3, 4]).map(n => kbd(`slot${n}`)).join('') : '', toons: f => f === 'key' ? chip(squadKeys()) : kbd('toons') };
// a row's key caps for the device in hand, or nothing when that device has no control for it (a phone has no map key, a pad no roll)
// (a phone reaches the card through the pause, whose own row says so: it gets no row for the card itself)
export const keyCap = (id, f = form(), a = {}) => TOGETHER[id] ? TOGETHER[id](f, a) : f === 'touch' && id === 'help' ? '' : f === 'key' ? (FIXED[id] ? chip(FIXED[id]) : KEY[id] ? kbd(id) : '') : (f === 'pad' ? padName(id) : touchName(id)) ? kbd(id) : '';
// the card's markup. a: what this battle has (ropes, gun, blade, swap, scope, style, roll, own, squads, mg, slots), grav (a room with gravity)
export const keyCard = (a = {}) => { const f = form(), has = { ...a, squadKeys: a.squads && f !== 'touch' };
  return KEYCARD.map(([head, rows]) => { const li = rows.filter(r => !r.if || has[r.if]).map(r => [f === 'touch' && r.id === 'fire' && a.gun === false ? chip('Cut') : keyCap(r.id, f, a), (a.grav && r.grav) || (!a.blade && r.gunOnly) || (a.gun === false && r.bladeOnly) || r.does]).filter(([cap]) => cap).map(([cap, does]) => `<li><span class="caps">${cap}</span><span>${does}</span></li>`).join(''); return li ? `<section><h3>${head}</h3><ul>${li}</ul></section>` : ''; }).join(''); };
/* A room with gravity: the HUD's words there. Nothing here is read in a room without gravity.
   s is the pilot's soldier as the sim has it (contact, grab, crawl, line, line2, gas); stunned: a stagger is running */
// what a surface is called: a box by its part (a trunk a giant tore down is a stump; a box with no part, or one this table does not know, is a block); the room's own
// floor, a face that points up, is the ground, and anything else of the room is its edge
export const gravSurfaceKey = (kind, star, ny) => kind === 'star' && star ? (star.part === 'trunk' && star.felled ? 'stump' : Object.hasOwn(WORDS.grav.surface, star.part) && star.part !== 'edge' ? star.part : 'block') : ny >= 0.7 ? 'ground' : 'edge';
export const gravSurface = (kind, star, ny) => WORDS.grav.surface[gravSurfaceKey(kind, star, ny)];
const gravWhere = s => gravSurface(s.contact.kind, s.contact.star, s.contact.n.y);
// which of the situations the pilot is in: one word for the status line and for the hint line
export const gravState = (s, stunned) => stunned ? 'stun' : s.contact ? (s.crawl ? 'climb' : s.contact.n.y >= 0.7 ? 'stand' : s.grab ? 'hold' : 'lean') : s.line || s.line2 ? 'rope' : 'air';
// the status line's first words: 'Standing on the ground', 'Holding a trunk', 'On a rope', 'In the air'
export const gravStatus = (s, stunned) => { const st = gravState(s, stunned), w = WORDS.grav.status[st]; return s.contact && st !== 'stun' ? `${w} ${gravWhere(s)}` : w; };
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
  ['Legs frozen: Push only lets go of a star', 'Legs hurt: Push only lets go of a hold'],
  ['they stay frozen until this suit is out', 'they stay hurt until you are down'],
  ['freezes the whole suit', 'puts the whole suit down'],
  ['through frozen limbs', 'through hurt limbs'],
  ['Frozen shield', 'Hurt, a shield'],
  ['You are frozen. A teammate can thaw you.', 'You are down. A teammate can help you up.'],
  ['You are frozen. Your squads still take orders.', 'You are down. Your squads still take orders.'],
  ['You are frozen.', 'You are down.'],
  ['Thawed. Back at your gate, a moment of grace.', 'Back up, at your gate: a moment of grace.'],
  ['Your legs thaw.', 'Back up: your legs work again.'],
  ['thawing at your gate', 'getting up at your gate'],
  ['Frozen suits thaw at their gate after', 'A suit that is down gets up at its gate after'],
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
