// What's new, version by version, newest first: the one source of the list behind the version on the title screen and of
// the notes of a GitHub release (tools/release-notes.mjs prints an entry as markdown). A release adds its entry here
// before the bump. Each item is one plain sentence for a player: no PR numbers, no file names.
// No DOM in this file: node --test loads it (test/news.test.mjs).
export const NEWS = [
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
