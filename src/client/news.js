// What's new, version by version, newest first: the one source of the list behind the version on the title screen and of
// the notes of a GitHub release (tools/release-notes.mjs prints an entry as markdown). A release adds its entry here
// before the bump. Each item is one plain sentence for a player: no PR numbers, no file names.
// No DOM in this file: node --test loads it (test/news.test.mjs).
export const NEWS = [
  { v: '0.20.0', date: '2026-12-03', items: [
    'The sandbox is inside the game: Sandbox on the title opens the white weapons range, and F2 opens its panel beside the running game.',
    'Spawn giants, bots and targets where you look; pick any sword length, one or two swords, or a gun from the rack; see your last hits.',
    'Point at a bot or a giant to freeze it, remove it, or make it calm or mad. Hold, slow or step time, and undo your last change.',
    'Backspace restarts any battle of your own on the spot, and so does Restart in the pause menu.',
    'Every staged moment of the game is a scene you can load from the panel.',
    'Fixed: the game no longer stops with an error when a giant eats someone.',
  ] },
  { v: '0.19.0', date: '2026-12-03', items: [
    'The sword is snappy: it moves the moment you press, draws back, and sweeps fast. Your movement keys shape the cut: forward chops from above, back cuts upward, sideways slashes level.',
    'Dive at a giant\'s neck from behind and the swing times itself to meet it, even a moment early or late. From the front the neck never gives.',
    'Every blade in the forest is a glowing saber, drawn exactly where it hits, and the sword in your hands looks like a sword.',
    'Fights are loud: a whoosh that follows the blade, callouts for great moments (Giant down, Double, Air kill, Clean cut), a kill feed, and giants that roar with burning eyes when one of them falls.',
    'Giants feel their wounds: cut both knees and one drops to its knees; a sword thrown in its eyes blinds it; thrown swords stay in it.',
    'Duel bots reel on their ropes, dash, chop from above and chain their cuts.',
    'One Settings screen holds everything, in tabs with pictures. Save a set of numbers as a preset and make it the default.',
    'Sandbox on the title: a white weapons range with targets that stand back up, a sword lab, and every staged moment of the game.',
  ] },
  { v: '0.18.0', date: '2026-12-02', items: [
    'The forest has new rules, tuned by hand in the game: heavier gravity, faster running, stronger ropes that reach 60 m, a bigger tank that fills faster, landings that hurt only when they are really hard, and a 7.5 m sword. Tune\'s Classic set brings back the old ones.',
    'On a rope, W pulls harder and S stops the pull and saves gas. In the air, Tuck with a move key while the sidestep recharges is a dash, paid for with gas.',
    'Walking speeds up and slows down instead of starting and stopping at full speed.',
    'A sword swing in the forest takes longer and is easy to read: a faint arc shows where it will go, a trail follows the blade, and a flash marks where it lands.',
    'A cut from behind a giant reaches its neck even if the blade clips its head on the way, and from in front the neck never gives. Cutting one down lands hard, and every giant near it comes for you, madder.',
    'Two fighters on their feet cannot put each other down: one of you has to be in the air.',
    'Duel bots refill their gas on a tree near you instead of on the ground, and make closer passes.',
    'Fixed: a pilot in a giant\'s hand could be flung far too fast, pressing jump as you landed escaped a hard landing, and a giant could lift a pilot through its own body.',
  ] },
  { v: '0.17.0', date: '2026-12-01', items: [
    'The giants\' forest is on the title: fly it on ropes and a gas tank, alone with a bot in a sword duel, in a team fight, or hunting giants that run, grab and eat. A bigger forest, the deepwood, has giants that fell trees.',
    'The Giants screen picks how mad they are, calm, hungry or nightmare, or none at all for a duel or a team fight.',
    'In the forest, swords are their normal length, and a strike is decided by how you come in: your speed, your angle and your swing. The crosshair says when a swing now could put the foe down.',
    'Before you fire a rope, a ring marks the point it would catch. A rope at nothing costs that hand 0.3 s, not a whole second.',
    'Landings are more forgiving, a jump rises and keeps your walk, the tank holds 10 s, and a perch up a tree or on a roof fills it three times as fast as the ground.',
    'The hunt has an open forest of its own, with groves, lone trees and deadfall to attack from.',
    'The hint line teaches Grab, Tuck and hanging on, once each, when it matters.',
    'The forest rooms draw faster, are lit as a wood, and the bots fly and land better.',
  ] },
  { v: '0.16.0', date: '2026-12-01', items: [
    'Nobody freezes their own legs any more: the key and the button are gone.',
    'The view-roll keys and Set down are off unless you turn them on in Settings. On a phone, throwing the blade has its own button.',
    'Ctrl, Alt and the system key can no longer be bound: with a move key they were the browser\'s shortcuts, and Ctrl+W closed the tab.',
    'Behind the scenes: a forest with gravity, ropes that pull, two swords, bots that fly and fight there, and a big walled town to fly over. They are being tuned in the workbench and are not in the menus yet.',
    'Players on an older version are asked to reload before they join a room.',
  ] },
  { v: '0.15.1', date: '2026-11-30', items: [
    'Fixed: in a duel, a team battle or capture the flag, the win could go to the side that was behind when both passed the score in the same moment. The side ahead wins now.',
    'With the real swing on, the whip\'s hint and its paragraph in the help describe the swing, and a suit frozen during its whip no longer lands a cut.',
    'AI agents can pick a swing style when they cut.',
  ] },
  { v: '0.15.0', date: '2026-11-30', items: [
    'New in Settings, off until you turn it on: "Experimental: real swing". The blade sweeps through the air and takes a moment to land, and hits as hard as it is moving.',
    'Three ways to swing: fast, medium and strong. One key changes between them (N on a keyboard).',
    'Press again as a swing lands and the next one follows it, back the other way.',
    'A raised blade stops whatever lands on the front it covers. A strong swing breaks a guard; a well-timed guard still staggers the cutter.',
    'With the setting on, bots swing, guard and chain too. The host of a room chooses it for the room.',
    'It is an experiment: it may change, and the training still teaches the old cut.',
  ] },
  { v: '0.14.2', date: '2026-11-30', items: [
    'Nothing you can see yet: this version carries the next blade under the hood, switched off.',
    'In the works: a blade that really sweeps, three ways to swing it, swings that follow one another, and a guard that stops what lands on it.',
  ] },
  { v: '0.14.1', date: '2026-11-30', items: [
    'After a loss or a draw, Play again is the main button on the end screen.',
    'For hosts: starting the game makes the status page\'s key by itself, and the status command prints its link.',
    'Under the hood: the first parts of a new way to swing the blade, switched off for now.',
  ] },
  { v: '0.14.0', date: '2026-11-29', items: [
    'Menus say what they are: the heading names the screen, and every action has one name (Start, Back, Main menu, Play again, Leave room).',
    'Locked drills, medals you have not earned and the lines between rows can now be seen.',
    'The main button of a screen stays in view (Done, Back, Start, Play again).',
    'Bigger buttons on a phone, and fewer things printed on top of each other.',
    'The pause menu tells a watcher they are watching, and "Sound: on" says what it is.',
    'For hosts: a status page for a running server, behind a secret token.',
    'This list.',
  ] },
  { v: '0.13.0', date: '2026-11-29', items: [
    'A blade held up guards: it stops shots, cuts and throws from the front.',
    'Raise it just as a shot arrives and the shot goes back where you look.',
    'Raise it just as a cut arrives and the cutter is staggered; two cuts that meet shove both apart.',
  ] },
];
