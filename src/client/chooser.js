// Battle setup with no DOM in it: what a room's card draws and says, what an arms card draws and says, and the battle the title's Hull button starts.
// Every number comes from the rules' own tables (the layouts, LOADOUTS, MIXED, gunGap, BLADE, GRENADE). node --test loads this file (test/chooser.test.mjs).
import { isArenaRoom, MAPS, BOX_MAPS, MODES, LOADOUTS, MIXED, gunGap, cleanFireRate, BLADE, GRENADE, HULL, createWorld, setRoomSize, L, SPHERE_R, H, HX } from '../sim/index.js';

// the fight Battle setup and the Hull button start: the team fight
export const SETUP_BATTLE = 'tdm';
// the title's Hull button: a team fight on the Hull with mixed arms. The player's own loadout is the saved pick (arms.js myPick), sent as in any mixed battle
export const hullBattle = () => ({ battle: SETUP_BATTLE, opts: { map: 'hull', arms: 'mixed' } });
/* a room seen from above, the gates left and right: { round, half, stars: [[z, x, half size z, half size x, box]], pieces: [[z, x, half z, half x, part]], guns: [[z, x]] }.
   The stars are the team fight's, read off a world built the way a battle builds it; the pieces are the Hull's ship, lowest first so the bridge is drawn over the deck.
   `back` is the room being played: building a world sets the sim's one room size, and it is put back after. `battle` is the fight whose stars are drawn (Modes
   draws the picked one's: a drill's field is not a duel's); a world costs about a millisecond to build */
export function roomPlan(map, back, battle = SETUP_BATTLE) {
  const w = createWorld({ battle, seats: [], map }), round = !BOX_MAPS.includes(map), out = { map, round, half: round ? SPHERE_R : Math.max(H, HX), z: H, x: HX, gates: L, stars: [], pieces: [], guns: [] };
  for (const s of w.stars) { if (s.part) out.pieces.push([s.c.z, s.c.x, s.h.z, s.h.x, s.part, s.c.y + s.h.y]); else out.stars.push([s.c.z, s.c.x, s.s || s.h.z, s.s || s.h.x, !s.s]); }
  out.pieces.sort((a, b) => a[5] - b[5]);
  if (map === 'hull') out.guns = HULL.guns.map(g => [g.pos[2], g.pos[0]]);
  if (back) setRoomSize(back);
  return out;
}
const f1 = n => +n.toFixed(1);
// the plan as an <svg>: the wall, the stars, the ship over them (it is what the room is named for), the gun, the two gates (ours left, theirs right)
export function planSvg(p) {
  const R = p.half, V = R * 1.06, w = R / 60;
  const wall = p.round ? `<circle class="wall" r="${f1(R)}"/>` : `<rect class="wall" x="${-p.z}" y="${-p.x}" width="${2 * p.z}" height="${2 * p.x}"/>`;
  const gate = (side, cls) => `<rect class="gate ${cls}" x="${f1(side * p.gates / 2 - 1.5 * w)}" y="${f1(-6 * w)}" width="${f1(3 * w)}" height="${f1(12 * w)}"/>`;
  const star = ([z, x, hz, hx, box]) => box ? `<rect class="st" x="${f1(z - hz)}" y="${f1(x - hx)}" width="${f1(2 * hz)}" height="${f1(2 * hx)}"/>` : `<path class="st" d="M${f1(z - hz)} ${f1(x)}L${f1(z)} ${f1(x - hx)}L${f1(z + hz)} ${f1(x)}L${f1(z)} ${f1(x + hx)}Z"/>`;
  const piece = ([z, x, hz, hx, part]) => `<rect class="pc ${part}" x="${f1(z - hz)}" y="${f1(x - hx)}" width="${f1(2 * hz)}" height="${f1(2 * hx)}"/>`;
  const gun = ([z, x]) => `<circle class="mg" cx="${f1(z)}" cy="${f1(x)}" r="${f1(3.2 * w)}"/><path class="mgx" d="M${f1(z - 6 * w)} ${f1(x)}H${f1(z + 6 * w)}M${f1(z)} ${f1(x - 6 * w)}V${f1(x + 6 * w)}"/>`;
  return `<svg class="plan" viewBox="${f1(-V)} ${f1(-V)} ${f1(2 * V)} ${f1(2 * V)}" aria-hidden="true">${wall}${p.stars.map(star).join('')}${p.pieces.map(piece).join('')}${p.guns.map(gun).join('')}${gate(-1, 'ours')}${gate(1, 'theirs')}</svg>`;
}
// what a room's card says in numbers: metres gate to gate, how many stars, how many machine guns
export const roomFacts = p => ({ gates: p.gates, stars: isArenaRoom(p.map) ? 0 : p.stars.length, // (an arena is blocks or rocks: their number says nothing)
  guns: p.guns.length });
export const ROOM_IDS = Object.keys(MAPS), ARMS_IDS = Object.keys(LOADOUTS);

// what one weapon's line reads from: [which line, the number in it]. r: the battle's fire rate, which the guns' waits follow
const wait = (kind, r) => { const f = cleanFireRate(r); return +gunGap(f === 1 ? null : { fireRate: f }, kind).toFixed(2); };
const WEAPON_FACT = { gun: (l, r) => ['gun', wait('gun', r)], m24: (l, r) => ['m24', wait('m24', r)], pistol: (l, r) => ['pistol', wait('pistol', r)], blade: () => ['blade', BLADE.cd], grenade: l => ['grenade', l.grenades || 0, GRENADE.fuse] };
/* an arms card: { id, name, mixed, carries: the weapons drawn, facts: [[line, number, number]] }, two or three facts.
   Mixed draws every weapon a pick can carry, and its facts are that each soldier carries their own, what the bots are dealt, and how long a changed pick takes */
export function armsCard(id, rate = 1) {
  const l = LOADOUTS[id]; if (!l) return null;
  if (l.mixed) { const all = [...new Set(MIXED.pick.flatMap(k => LOADOUTS[k].carries))], deal = [...new Set(MIXED.deal)].map(k => LOADOUTS[k].name);
    return { id, name: l.name, mixed: true, carries: all, facts: [['own'], ['deal', deal], ['swap', MIXED.swapFor]] }; }
  return { id, name: l.name, mixed: false, carries: l.carries.slice(), facts: l.carries.map(k => WEAPON_FACT[k] ? WEAPON_FACT[k](l, rate) : null).filter(Boolean).slice(0, 3) };
}
// a weapon's silhouette, drawn in a 48 by 20 box: the flash gun, the blade, the M24, a grenade
const SHAPES = {
  gun: '<path d="M4 5h30v3h6v3H26v2h-6l-2 6h-7l2-8H4z"/>',
  blade: '<path d="M2 10l4-2h4V6h2v2h30l4 2-4 2H12v2h-2v-2H6z"/>',
  m24: '<path d="M1 9h9l3-2h12V5h9v2h3v1h10v2H37v1H22l-2 2h-7l-2 4H5l2-5H1z"/>',
  pistol: '<path d="M10 5h24v2h3v4H23v2h-5l-2 6h-6l2-8h-2z"/>',
  grenade: '<path d="M20 4h6v3h-2v2a6 6 0 1 1-4 0V7h0z"/><path d="M26 5h5l2 4h-2l-1-2h-4z"/>',
};
export const weaponIcon = k => SHAPES[k] ? `<svg class="wp ${k}" viewBox="0 0 48 20" aria-hidden="true">${SHAPES[k]}</svg>` : '';
