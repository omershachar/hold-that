// The bots' reason codes (src/sim/mind/sense.js `because`, `chance`, and a squad's `why` in commanderStep) in words a person reads. Codes are kept in a recording as their place in CODES: add at the end only
export const REASONS = {
  '': ['No reason yet', 'Has not thought about it yet.'],
  'opening': ['Opening star', 'Nobody has given this squad an order, so it stays on the star it started for.'],
  'order-follow': ['Ordered: follow', 'Keeping a place round its leader.'],
  'order-hold': ['Ordered: hold', 'Holding the star it was sent to.'],
  'order-gate': ['Ordered: gate', 'Taking the corners of the enemy gate, or waiting beside it to go through.'],
  'order-spread': ['Ordered: spread', 'On a star of its own near the rest of the squad.'],
  'order-lock': ['Ordered: lock on', 'Flying to its leader to grip on.'],
  'leader-lost': ['Leader lost', 'The one it followed is out, so it holds the nearest star.'],
  'mop-up': ['Hunting the last ones', 'Few enemies are left, so it goes looking from star to star.'],
  'join-block': ['Joining a block', 'Flying to the soldier the block is forming on.'],
  'lead-block': ['Leading a block', 'Staying put while the others grip on.'],
  'in-block': ['In a block', 'Holding on to the others. The block flies as one body.'],
  'squad-star': ['To the squad\'s star', 'The commander gave its squad a star. It takes its place behind it.'],
  'straight-at-gate': ['Straight at the gate', 'Its squad has no star, so it flies in line at the enemy gate.'],
  'star-toward-them': ['Closing star by star', 'Going to a star on the way to the nearest enemy.'],
  'rush': ['Rushing', 'Charging its target with the blade. A roll of the dice decided it: 7 times in 10 it goes.'],
  'firefight': ['Standing and shooting', 'The enemy is close, so it holds on and shoots.'],
  'flag-home': ['Bringing the flag home', 'Has the enemy flag.'],
  'stop-thief': ['After the flag thief', 'An enemy has our flag.'],
  'our-flag-loose': ['Saving our flag', 'Our flag is drifting. Touching it sends it home.'],
  'escort': ['Escorting the flag', 'Flying beside the teammate who has the flag.'],
  'take-flag': ['Going for their flag', 'An attacker: straight at the enemy flag.'],
  'guard-flag': ['Guarding our flag', 'Every third soldier stays home.'],
  'thaw-mate': ['Thawing a teammate', 'A frozen teammate is near and nobody is on top of them.'],
  'hold-fort': ['Holding the fort', 'On its place round the middle star.'],
  'smells-you': ['Hunting the living', 'Goes for the nearest survivor, seen or not.'],
  'find-blade': ['Looking for a blade', 'Unarmed, so it goes for the nearest one.'],
  'fetch-blade': ['Fetching a blade', 'One is close by, on a frozen body.'],
  'close-in': ['Closing in', 'Blades only: there is nothing to do but get close.'],
  'held': ['In a grip', 'Somebody is holding it, and it fights to get out.'],
  'rearm': ['Going to rearm', 'Has no weapon.'],
  'machine-gun': ['On the machine gun', 'Manning the gun.'],
  'the-star': ['The star player', 'Moves by rules of its own.'],
  'nothing': ['Nothing to do', 'Found no goal at all.'],
  // a target
  'shot-at-us': ['It shot at us', 'This enemy fired at its squad.'],
  'at-our-gate': ['It is at our gate', 'An enemy on the gate comes before everyone else.'],
  'nearest': ['Nearest in sight', 'The closest enemy it can see. It does not know who its teammates aim at.'],
  'few-left': ['Few are left', 'Eight or fewer enemies remain, so it looks across the whole room.'],
  // a move by chance
  'stuck': ['Stuck: jumped anywhere', 'Four pushes brought it no closer, so it jumped in a random direction.'],
  'no-way-round': ['Blocked: jumped anywhere', 'It found no way round the star in front, so it took a random direction.'],
  // a commander's word for a squad
  'stay': ['Staying', 'No better star found.'],
  'settling': ['Settling in', 'Landing on its star before it may move on.'],
  'guard-gate': ['Guarding the gate', 'This squad stays by its own gate.'],
  'guards-chase': ['Guards gone hunting', 'A big group was seen far from the gate, so the guards left it.'],
  'toward-their-gate': ['Toward their gate', 'Nobody has been seen for 8 seconds, so it moves on their gate.'],
  'toward-seen': ['Toward the enemy seen', 'Going to a star near where enemies were last seen.'],
  'hold': ['Holding its star', 'Told at the start to hold, and only shifts if enemies come near.'],
  // the new mind
  'best-shot': ['Best shot', 'Near, in sight, and not already taken by its teammates.'],
  'with-others': ['Helping a teammate', 'One or two teammates are on this enemy already. Together they finish the job.'],
  'long-shot': ['A long shot', 'Nobody is near, so it shoots across the room.'],
  'cover-first': ['Cover first', 'Its turn to cross has not come, so the squad waits behind a star by its own gate.'],
  'duck': ['Behind the star', 'Its gun is not ready and somebody sees it, so it goes round the star and comes back for the shot.'],
  'charge': ['Charging', 'A charge is good now: the enemy has no weapon, looks away, or is busy with a teammate.'],
  'star-for-the-side': ['To a better star', 'A gun\'s distance from the enemy, not taken by a teammate, and from another side than theirs.'],
  'fighting-here': ['Fighting from here', 'Enough of the squad has someone to shoot at, so it stays behind its star for now.'],
  // not a bot's: a player jumped into this body
  'you': ['You', 'You jumped in. Nobody else decides for this body.'],
};
export const CODES = Object.keys(REASONS);
const at = new Map(CODES.map((c, i) => [c, i]));
export const codeIndex = c => at.get(c || '') ?? 0;
export const shortOf = i => REASONS[CODES[i]]?.[0] ?? '';
export const longOf = i => REASONS[CODES[i]]?.[1] ?? '';
