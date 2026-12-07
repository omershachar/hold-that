// The sandbox's screens: each one drives the real game, in the frame, to a screen or a state of one, the way a player's
// clicks would (or, where playing to it would take minutes, by the debug hook). go(b, u) gets the game's hook and a few
// helpers: u.click(selector), u.until(fn, ms), u.el(id), u.play() (past the intro, into the battle, clock held),
// u.toEnd() (let the battle end and bring up the end screen), u.freezeSide(side). shows(b, u) is true when the screen
// is really up: tools/sandbox-check.cjs reads it.
const up = id => (b, u) => !u.el(id).hidden;
const hud = mode => ({ go: async (b, u) => { b.startBattle(mode, { side: 0 }); await u.play(); b.step(45); }, shows: b => b.state.mode === 'play' && !!b.world && !!b.player });
const frozen = b => { const s = b.player; s.fr = { head: true, torso: true, arms: true, legs: true }; s.full = true; s.disabled = true; s.outT = b.world.time; };

export const SCREENS = [
  { id: 'title', group: 'menus', rank: 1, title: 'Title', note: 'The first screen, with a battle drifting behind it.', go: async () => { }, shows: (b, u) => b.state.mode === 'title' && !u.el('title').hidden },
  { id: 'help', group: 'menus', rank: 3, title: 'How to play', note: 'The help page, opened from the title.', go: async (b, u) => { u.click('#helpBtn'); }, shows: up('help') },
  { id: 'settings', group: 'menus', rank: 4, title: 'Settings', note: 'The settings page, opened from the title.', go: async (b, u) => { u.click('#settingsBtn'); }, shows: up('settings') },
  { id: 'settings-keys', group: 'menus', rank: 5, title: 'Settings: the keys', note: 'The list of keys, opened. On a touch screen there are no keys to show.', go: async (b, u) => { u.click('#settingsBtn'); b.showTab('keys'); }, shows: up('settings') },
  { id: 'arena', group: 'menus', rank: 7, title: 'Modes: a fight picked', note: 'Modes with Dead Orbit picked: the side to fight on is the one choice a fight adds.', go: async (b, u) => { u.click('#modesBtn'); u.click('#modes #modeCards [data-v="survival"]'); }, shows: (b, u) => !u.el('modes').hidden && b.modesPick.mode === 'survival' },
  { id: 'brief', group: 'menus', rank: 6, title: 'Modes: the next drill', note: 'Modes on a drill, with its story and Start, as the end screen’s Next drill opens it.', go: async (b, u) => { b.openModes({ mode: 'drill', drill: 1 }); }, shows: (b, u) => !u.el('modes').hidden && b.modesPick.mode === 'drill' && b.modesPick.drill === 1 },
  { id: 'modes', group: 'menus', rank: 2, title: 'Modes', note: 'The one screen a battle is set up on: a card a mode, a card a room, the arms, the bots and Start, opened from the title.', go: async (b, u) => { u.click('#modesBtn'); }, shows: (b, u) => b.state.mode === 'modes' && !u.el('modes').hidden },
  { id: 'giants', group: 'menus', rank: 8, title: 'Giants: changing the hunt', note: 'The giants’ menu. The title’s Giants starts a fight at once; this comes up after your first death (here a giant is let at you), and after that from the fight’s pause screen.', go: async (b, u) => { u.click('#giantsBtn'); await u.play(); b.togglePause(true);
    if (!u.el('pauseGiants').hidden) { u.click('#pauseGiants'); return; } b.togglePause(false); const w = b.world, s = b.player; // not seen yet in this visit: stood at the feet of the nearest giant until it has put you Out, and the menu follows
    for (let n = 0; n < 3600 && !s.full; n++) { const g = w.giants.filter(g => !g.down).sort((x, y) => x.pos.distanceTo(s.pos) - y.pos.distanceTo(s.pos))[0]; if (g) { s.pos.set(g.pos.x, s.pos.y, g.pos.z + 3); s.vel.set(0, 0, 0); } b.step(1); }
    b.setManual(false); await u.until(() => !u.el('giants').hidden); }, shows: (b, u) => b.state.mode === 'giants' && !u.el('giants').hidden },
  { id: 'mp-connect', group: 'menus', rank: 9, title: 'Multiplayer: your name and the server', note: 'The first multiplayer screen, before anything is connected.', go: async (b, u) => { u.click('#mpBtn'); await u.until(() => !u.el('mp').hidden); }, shows: (b, u) => !u.el('mp').hidden && !u.el('mpConnect').hidden },
  { id: 'mp-error', group: 'menus', rank: 10, title: 'Multiplayer: no server there', note: 'What the screen says when the address has no game server behind it.', go: async (b, u) => { u.click('#mpBtn'); await u.until(() => !u.el('mp').hidden); const f = u.el('mpServer'); f.value = '127.0.0.1:9'; f.dispatchEvent(new u.win.Event('input', { bubbles: true })); u.click('#mpConnectBtn'); await u.until(() => /No game server answers/.test(u.el('mpStatus').textContent), 20000); }, shows: (b, u) => /No game server answers/.test(u.el('mpStatus').textContent) },
  { id: 'intro', group: 'battle', rank: 1, title: 'The card before a battle', note: 'The card that names the drill while the room opens.', go: async (b, u) => { b.startBattle(0); await u.until(() => b.state.mode === 'intro'); b.setManual(true); }, shows: b => b.state.mode === 'intro' },
  { id: 'training', group: 'battle', rank: 3, title: 'Training: the first step', note: 'The start of the training course, with its first instruction.', go: async (b, u) => { u.click('#trainMenu'); u.click('#trainBtn'); await u.play(); b.step(20); }, shows: (b, u) => b.state.mode === 'play' && b.state.training && !b.tutorial.first && !u.el('prompt').hidden },
  { id: 'first-flight', group: 'battle', rank: 2, title: 'First flight: the first step', note: 'What Play starts for a player who has never flown: five steps, then the drill. Opened here from Training, which starts the same flight.', go: async (b, u) => { u.click('#trainMenu'); u.click('#firstBtn'); await u.play(); b.step(20); }, shows: (b, u) => b.state.mode === 'play' && b.state.training && b.tutorial.first && b.tutorial.steps.length === 5 && !u.el('prompt').hidden },
  { id: 'hud-drill', group: 'battle', rank: 4, title: 'Battle screen: a drill', note: 'What you see while fighting a drill: the crosshair, your suit, the map, your orders.', ...hud(0) },
  { id: 'hud-duel', group: 'battle', rank: 5, title: 'Battle screen: duel', note: 'One against one.', ...hud('duel') },
  { id: 'hud-tdm', group: 'battle', rank: 6, title: 'Battle screen: team battle', note: 'Two teams, the score at the top.', ...hud('tdm') },
  { id: 'hud-ctf', group: 'battle', rank: 7, title: 'Battle screen: flags', note: 'Capture the flag, with the flags’ state at the top.', ...hud('ctf') },
  { id: 'hud-survival', group: 'battle', rank: 8, title: 'Battle screen: survival', note: 'Waves of the Drift, with the wave count at the top.', ...hud('survival') },
  { id: 'hud-frozen', group: 'battle', rank: 9, title: 'Battle screen: you are frozen', note: 'What the screen shows when your whole suit is ice. Your suit is set frozen directly here; nobody shot it.', go: async (b, u) => { b.startBattle('tdm', { side: 0 }); await u.play(); b.step(45); frozen(b); b.step(90); }, shows: b => b.state.mode === 'play' && b.player.full },
  { id: 'pause', group: 'battle', rank: 10, title: 'Pause', note: 'The pause menu over a drill.', go: async (b, u) => { b.startBattle(0); await u.play(); b.step(30); b.togglePause(true); }, shows: up('pause') },
  { id: 'end-win', group: 'end', rank: 1, title: 'End of a battle: won', note: 'The end screen after the whole enemy army is frozen.', go: async (b, u) => { b.startBattle(0); await u.play(); b.step(60); u.freezeSide(1); await u.toEnd(); }, shows: (b, u) => !u.el('end').hidden && b.state.result.result === 'win' },
  { id: 'end-loss', group: 'end', rank: 2, title: 'End of a battle: lost', note: 'The end screen after your whole army is frozen.', go: async (b, u) => { b.startBattle(0); await u.play(); b.step(60); u.freezeSide(0); await u.toEnd(); }, shows: (b, u) => !u.el('end').hidden && b.state.result.result === 'loss' },
  { id: 'end-draw', group: 'end', rank: 3, title: 'End of a battle: time ran out', note: 'The end screen when the clock ends a drill with nobody routed.', go: async (b, u) => { b.startBattle(0); await u.play(); const w = b.world; w.time = (w.timeLimit || (w.def && w.def.timeLimit) || 480) + 1; await u.toEnd(); }, shows: (b, u) => !u.el('end').hidden },
  { id: 'end-arena', group: 'end', rank: 4, title: 'End of an arena battle', note: 'The end screen of a team battle that ran out of time, with the standings.', go: async (b, u) => { b.startBattle('tdm', { side: 0 }); await u.play(); const w = b.world; w.time = (w.timeLimit || (w.def && w.def.timeLimit) || 300) + 1; await u.toEnd(); }, shows: (b, u) => !u.el('end').hidden },
];

// The drawer's groups of screens, in its order; each screen (and each missing one) names its group and its place in it (`rank`). A missing one is shown greyed, after the rest of its group
export const SCREEN_GROUPS = [
  { id: 'menus', section: 'Screens', title: 'Menus' },
  { id: 'battle', section: 'Screens', title: 'Battle screens' },
  { id: 'end', section: 'Screens', title: 'End screens' },
];

// Screens the sandbox cannot open yet, and why. Listed greyed out so nobody thinks they were forgotten.
export const MISSING = [
  { group: 'menus', rank: 11, title: 'Multiplayer: the list of rooms', why: 'Needs a room server to connect to. The sandbox does not start one.' },
  { group: 'menus', rank: 12, title: 'Multiplayer: a room, as host and as guest', why: 'Needs a room server and a second player in the room.' },
  { group: 'battle', rank: 13, title: 'Watching a battle, and its end', why: 'Needs a room server with a battle going on in it.' },
  { group: 'battle', rank: 12, title: 'An online battle, its pause and its end', why: 'Needs a room server.' },
  { group: 'battle', rank: 14, title: 'Lost connection', why: 'Needs a room server to stop while you are in it.' },
  { group: 'battle', rank: 11, title: 'Training: steps two onward, and its end', why: 'Reachable, but not built yet: each step needs its own entry.' },
  { group: 'menus', rank: 13, title: 'Settings: waiting for a key, and reset armed', why: 'Reachable, but not built yet.' },
];
