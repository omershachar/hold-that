// The sandbox's situations: staged moments of play, one definition each, the source of the scenes (src/sim/scenes.js) and of the advert:
// tools/advert/film.cjs films the ones that carry `advert`, in the real game.
// A situation is { id, title, watch, mode, map, tick, seconds, fp, init, frame, tell } (map: a development room to hold it in; the game's chosen room when it is not given):
//   init(b, H) runs once after the battle has been stepped to world.tick === tick; frame(b, H, i, t) runs before each
//   thirtieth of a second (two ticks) and sets the camera and any staged commands; tell(b, H) says in plain words what
//   the world holds right now, and ok: whether the thing the situation is about has happened.
//   play: true is a situation you play yourself: init sets the scene, then the game runs on its own clock with the
//   normal controls and no frame() is called; tell() is still read, every frame.
// init, frame and tell may only use b (window.__holdthat of the game) and H (the helper below): film.cjs sends
// their source text into another page, so nothing from this file's scope comes along.

import { SCENES, SCENE } from '../sim/scenes.js';

// The helper that places and commands bots. Self-contained for the same reason: only b comes in.
export function makeHelper(b) {
  const V = b.THREE.Vector3;
  const H = { V, v: (x, y, z) => new V(x, y, z), S: id => b.world.soldiers[id], st: {},
    // where a soldier will be when the frame is drawn (the sim moves two ticks between setting the camera and drawing)
    at: s => s.pos.clone().addScaledVector(s.vel, 1 / 30),
    cam(p, look) { b.freecam(p.toArray(), look.toArray()); },
    // a camera that eases toward where it is asked to be
    ease(p, look, k = 0.2) { const st = H.st; st.p = st.p ? st.p.lerp(p, k) : p.clone(); st.l = st.l ? st.l.lerp(look, Math.min(1, k * 2)) : look.clone(); H.cam(st.p, st.l); },
    // park everyone but these ids far away, still and out of the fight
    park(keep) { let n = 0; for (const m of b.world.soldiers) if (!keep.includes(m.id)) { m.pos.set(300 + 6 * n++, 300, 300); m.vel.set(0, 0, 0); m.dormant = true; if (m.ai) { m.ai.think = 1e9; m.ai.cmd.fire = false; m.ai.cmd.push = null; m.ai.cmd.move = [0, 0]; } } },
    // a bot put somewhere, facing a direction, holding still, doing only what the scene tells it
    place(id, pos, face, hand) { const m = b.world.soldiers[id], c = m.ai.cmd, d = new V(...face).normalize(); m.pos.set(...pos); m.vel.set(0, 0, 0); m.spin.set(0, 0, 0); m.grab = false; m.contact = null; m.crawl = null; m.swing = null; m.shieldT = -99; m.ai.think = 1e9;
      // the command's q is a camera's, looking along -Z: the body faces where it looks
      const q = new b.THREE.Quaternion().setFromUnitVectors(new V(0, 0, -1), d); if (d.z > 0.9999) q.set(0, 1, 0, 0);
      c.q = q.toArray(); c.aim = d.toArray(); c.move = [0, 0]; c.push = null; c.fire = false; c.guard = false; c.slash = false; c.throw = false; c.line = 0; c.grab = false; c.autoCatch = false; c.tuck = false; if (hand) m.hand = hand; return m; },
    aim(id, toward) { const m = b.world.soldiers[id]; m.ai.cmd.aim = toward.clone().sub(m.pos).normalize().toArray(); },
    // which parts of a suit are frozen, in words; in a room with gravity (the forest) a hit hurts and a whole suit is down, as the game says there
    ice: s => { const parts = Object.keys(s.fr).filter(k => s.fr[k]).join(' and '), g = b.world.gravity > 0; return s.full ? (g ? 'down' : 'frozen whole') : parts ? (g ? 'hurt in the ' : 'frozen in the ') + parts : g ? 'unhurt' : 'not frozen'; },
  };
  return H;
}

// Two blades meeting. late: how many thirtieths of a second the second cut comes after the first
const clashInit = (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 2.0, o.y, o.z], [1, 0, 0], 'blade').vel.set(0.8, 0, 0); H.place(6, [o.x + 2.0, o.y, o.z], [-1, 0, 0], 'blade').vel.set(-0.8, 0, 0); H.done = -1; H.seen = false; };
const clashTell = (b, H) => { const A = H.S(6), B = H.S(1); if (A.clashT >= 0 || B.clashT >= 0) H.seen = true; if (!H.hurt && (A.full || B.full || Object.values(A.fr).some(Boolean) || Object.values(B.fr).some(Boolean))) H.hurt = `left suit ${H.ice(B)}, right suit ${H.ice(A)}`; const hurt = !!H.hurt; // kept: a frozen suit is thawed and sent back in after a few seconds
  return { ok: H.done >= 0, clashed: H.seen, hurt, text: H.done < 0 ? 'The two are closing, blades out.' : H.seen ? `The blades met: both were shoved apart${hurt ? `, but one cut had already landed (${H.hurt}).` : ' and nobody froze.'}` : hurt ? `No clash: a cut landed (${H.hurt}).` : 'Both have cut; nothing has landed yet.' }; };

// The duel you play yourself, with blades only and no score or clock to end it. In the dojo the two start where its rules put a duel,
// 12 m apart across the middle; in a big room, 6 m apart at the clearest spot near the middle that still has a star within a rope's reach
const duelInit = (b, H) => { const w = b.world, s = b.player, e = w.soldiers.find(m => m.army.side !== s.army.side), dojo = w.map === 'dojo'; H.bot = e.id;
  w.arms = 'blades'; w.def = { ...w.def, scoreTo: Infinity, timeLimit: Infinity }; w.timeLimit = Infinity;
  const rad = st => st.s || (st.h ? Math.max(st.h.x, st.h.y, st.h.z) : 6), gap = p => Math.min(...w.stars.map(st => st.c.distanceTo(p) - rad(st)));
  let o = H.v(0, 0, 0), best = Infinity; if (!dojo) for (let x = -24; x <= 24; x += 4) for (let y = -24; y <= 24; y += 4) for (let z = -24; z <= 24; z += 4) { const p = H.v(x, y, z), g = gap(p), score = g + p.length() * 0.05; if (g >= 6 && score < best) { best = score; o = p; } }
  H.o = o; H.near = +gap(o).toFixed(1);
  for (const m of [s, e]) { m.pos.copy(o); m.vel.set(0, 0, 0); m.spin.set(0, 0, 0); m.grab = false; m.contact = null; m.crawl = null; m.swing = null; m.shieldT = -99; m.blade = true; m.stowed = false; m.hand = 'blade'; }
  const half = dojo ? 6 : 3; s.pos.z += half; e.pos.z -= half; b.P.bodyQ.identity(); b.P.pitch = 0; b.freecam(null);
  e.q.set(0, 1, 0, 0); e.ai.cmd.q = [0, 1, 0, 0]; e.ai.cmd.aim = [0, 0, 1];
  // the fighting styles (H.styles, from the link; the page changes it while the duel runs) and where the game's own count of your swings stood as the duel opened
  H.styles = H.styles || null; H.seed = 61; H.botT0 = -2; H.botStyle = 'medium'; H.cuts0 = b.pilot.stats.cuts; H.n0 = { ...b.swings }; if (H.styles) { s.style = H.styles.you; if (H.styles.bot !== 'varies') e.style = H.styles.bot; if (e.ai) e.ai.level = H.styles.level ?? 1; } };
// Every frame: the styles are put on the two suits again (a swing reads its soldier's style as it starts, so a change takes hold at the next swing, and a thaw cannot lose it),
// and the bot's level on its brain (ai.level: 0 easier, 1 the owner's own, 2 harder; the rules read it), so a click changes it at once and a thawed or replaced bot keeps it.
// A bot whose style varies gets its next one after each swing it starts, from dice of the duel's own (seeded, so a restart repeats them)
const duelTell = (b, H) => { const s = b.player, e = H.S(H.bot), st = H.styles, n = b.swings, n0 = H.n0, d = k => n[k] - n0[k], base = `You are ${s ? H.ice(s) : 'out'}; the bot is ${H.ice(e)}, ${s ? s.pos.distanceTo(e.pos).toFixed(0) : '?'} m away. Your cuts that bit: ${b.pilot.stats.cuts - H.cuts0}`;
  if (!st) return { ok: b.state.mode === 'play' && !!s && !!e, text: base + '.' }; // today's cut: no swing, no style
  if (s) s.style = st.you; const lv = st.level ?? 1; if (e.ai) e.ai.level = lv;
  if (st.bot !== 'varies') H.botStyle = e.style = st.bot; else { if (H.botT0 === -2 || (e.arc && e.arc.t0 !== H.botT0)) { H.botT0 = e.arc ? e.arc.t0 : -1; H.seed = (Math.imul(H.seed, 1664525) + 1013904223) >>> 0; H.botStyle = ['fast', 'medium', 'strong'][(H.seed >>> 16) % 3]; } e.style = H.botStyle; }
  return { ok: b.state.mode === 'play' && !!s && !!e, style: s ? s.style : null, bot: e.style, level: e.ai ? e.ai.level : null, counts: { swings: d('swings'), chains: d('chains'), bites: d('bites'), strong: d('strong'), glances: d('glances'), clashes: d('clashes'), won: d('won') },
    text: `${base}${d('strong') ? ` (${d('strong')} of them as hard as a whip)` : ''}. Your style: ${st.you}; the bot's: ${e.arc && e.arc.st ? e.arc.st : e.style}${st.bot === 'varies' ? ' (it varies)' : ''}. The bot's level: ${['easy', 'even', 'hard'][lv]}. Swings: ${d('swings')}, ${d('chains')} of them chained. Glanced off: ${d('glances')}. Clashes: ${d('clashes')}${d('clashes') ? `, ${d('won')} won` : ''}.` }; };

// The forest: a room with gravity, flown on the two ropes. You stand on the ground at the middle of the room, in the open lane between the trunks (2 m off the room's centre lines, which are drawn on the ground), with a blade in hand.
// alone: the bot is parked out of the room; else it stands on the ground 20 m in front of you. No score and no clock ends it
const forestInit = alone => (b, H) => { const w = b.world, s = b.player, e = w.soldiers.find(m => m.army.side !== s.army.side); H.bot = e.id; H.alone = alone;
  // no gun in the forest: a sword in each hand, as its room issues, and the real swing on for this world (a cut is the blade's arc, as hard as it is moving).
  w.arms = 'twin'; w.twin = true; w.swing = true; w.def = { ...w.def, scoreTo: Infinity, timeLimit: Infinity }; w.timeLimit = Infinity;
  const y = s.pos.y; // it starts standing on the ground at its own end: that height is the ground's
  for (const m of [s, e]) { m.vel.set(0, 0, 0); m.spin.set(0, 0, 0); m.crawl = null; m.swing = null; m.shieldT = -99; m.blade = m.blade2 = true; m.stowed = false; m.hand = 'blade'; }
  s.pos.set(2, y, 2); b.P.bodyQ.identity(); b.P.pitch = 0; b.freecam(null);
  if (alone) H.park([s.id]); else { e.pos.set(2, y, -18); e.q.set(0, 1, 0, 0); e.ai.cmd.q = [0, 1, 0, 0]; e.ai.cmd.aim = [0, 0, 1]; }
  H.y0 = y; H.trunks = w.stars.filter(st => st.part === 'trunk').length; H.boughs = w.stars.filter(st => st.part === 'bough').length; };
const forestTell = (b, H) => { const w = b.world, s = b.player, e = H.S(H.bot), l = s && (s.line || s.line2), up = s ? s.pos.y - H.y0 : 0;
  return { ok: b.state.mode === 'play' && !!s && w.map === 'forest' && w.gravity > 0 && H.trunks > 0, gravity: w.gravity, trunks: H.trunks, boughs: H.boughs,
    text: !s ? 'You are out.' : `Gravity ${w.gravity.toFixed(2)} m/s². You are ${s.contact ? (up < 0.5 ? 'on the ground' : `holding on, ${up.toFixed(0)} m up`) : l ? `on a rope ${l.at.distanceTo(s.pos).toFixed(0)} m long, ${up.toFixed(0)} m up` : `in the air, ${up.toFixed(0)} m up`}, moving at ${s.vel.length().toFixed(1)} m/s.${H.alone ? '' : ` The bot is ${H.ice(e)}, ${s.pos.distanceTo(e.pos).toFixed(0)} m away.`}` }; };
const HOW_MOVE = 'How you move here. There is gravity, and the two ropes are how you get about. '
  + 'Ropes: hold a rope key (left or right hand) while looking at a trunk or a bough. The rope jolts you toward where it bit and then pulls you hard for as long as you hold it; let go and you keep all the speed it gave you. Two ropes pull together. A rope never gets longer, so it also swings you. A hand can fire again a moment after its rope comes off, and a shot at nothing makes that hand wait a little longer. '
  + 'Gas: pulling burns the tank, about six seconds of pull. It refills only while you have footing: standing on the ground or a bough, or holding a trunk. With an empty tank a rope still holds and swings you, but does not pull. '
  + 'Too fast: what counts is your speed into the surface as you meet it, trunk or ground. Under 12 m/s nothing happens; from 12 you are staggered for half a second (no rope, no jump, no cut, and your ropes come off); from 20 your legs are hurt (you walk slower and cannot jump or roll; your ropes and swords still work); from 28 you are down: you fall limp and get up at your own end a few seconds later. '
  + 'Tuck is the roll: press it just before you land (or a blink after) and the landing counts one step lighter, and you keep most of your speed along the ground. A press that meets nothing locks the roll for a moment, so do not hammer it, and no roll saves a landing at 36 m/s or more. With a move key held, Tuck in the air is a short sidestep, and on the ground a roll 4 m that way. '
  + 'Grab: a trunk does not hold you by itself any more. Hold Grab as you touch it to hold on; then the move keys climb it slowly and a push jumps off. On the ground the move keys walk and a push is your jump. '
  + 'You carry a blade and no gun, and the blade swings in a real arc. ';
const HOW_PANEL = 'The panel on the right edge is yours alone: speed (it turns yellow, orange and red at the three impact speeds; the blue mark on its bar is the top speed a pull gives), height, gas, each hand’s rope, the roll, your last hit and your records. '
  + 'The Tuning box in this drawer changes every one of these numbers while you fly.';
const FOREST_HOW = HOW_MOVE + 'Reading the room: the pale rings on the trunks are 10 m apart, the ground has a faint line every 2 m and a strong one every 10, and the dark spot on the ground is straight under you. ' + HOW_PANEL;
const WILDS_HOW = HOW_MOVE + 'Reading the place: the ground is in blocks 4 m wide and 4 m high, a storey of a house is 4 m, the pale rings on the trunks are 10 m apart, and the dark spot on the ground is straight under you. '
  + 'A rope bites on a trunk or a bough, and in the town on a house, a roof, a tower, a bridge or the wall. The tactical map (Tab) shows 500 m round you: the town, its wall, the trees and the giants (orange). ' + HOW_PANEL;

// The wilds: the forest made big. A kilometre square of blocky ground with hills, two rivers and forests of tall trees, and in the middle the walled town, Hollowgate.
// You start standing in the town's square, where your side starts. alone: everyone else is parked out of the room; else it is a battle of four against four,
// your side round you in the square and the other side outside the south gate. No score and no clock ends it
const wildsInit = alone => (b, H) => { const w = b.world, s = b.player; H.alone = alone; H.y0 = w.town ? w.town.ground : s.pos.y;
  if (alone) { w.arms = 'twin'; w.twin = true; w.swing = true; for (const m of [s]) { m.vel.set(0, 0, 0); m.blade = m.blade2 = true; m.stowed = false; m.hand = 'blade'; } H.park([s.id]); }
  w.def = { ...w.def, scoreTo: Infinity, timeLimit: Infinity }; w.timeLimit = Infinity; b.P.bodyQ.identity(); b.P.pitch = 0; b.freecam(null);
  const t = w.town; H.houses = t ? t.houses : 0; H.roofs = w.stars.filter(st => st.part === 'roof').length; H.trunks = w.stars.filter(st => st.part === 'trunk').length; };
const wildsTell = (b, H) => { const w = b.world, s = b.player, t = w.town, l = s && (s.line || s.line2), gy = s && w.groundAt ? w.groundAt(s.pos.x, s.pos.z) : H.y0, up = s ? s.pos.y - 0.5 - gy : 0;
  const far = s && t ? Math.hypot(s.pos.x - t.x, s.pos.z - t.z) : 0, where = !t ? '' : far < 26 ? 'in the town square' : far < t.r - 8 ? `in Hollowgate, ${far.toFixed(0)} m from the square` : far < t.r ? 'on the town wall' : `outside the wall, ${(far - t.r).toFixed(0)} m from it`;
  const foes = w.soldiers.filter(m => s && m.army.side !== s.army.side && !m.dormant), up_ = foes.filter(m => !m.full).length;
  return { ok: b.state.mode === 'play' && !!s && w.map === 'wilds' && w.gravity > 0 && !!t && H.houses > 0, gravity: w.gravity, houses: H.houses, roofs: H.roofs, trunks: H.trunks, arms: w.arms,
    text: !s ? 'You are out.' : `Gravity ${w.gravity.toFixed(2)} m/s². You are ${where}, ${s.contact ? (up < 0.6 ? 'standing' : `holding on, ${up.toFixed(0)} m up`) : l ? `on a rope ${l.at.distanceTo(s.pos).toFixed(0)} m long, ${up.toFixed(0)} m up` : `in the air, ${up.toFixed(0)} m up`}, moving at ${s.vel.length().toFixed(1)} m/s.${H.alone ? '' : ` ${up_} of the other side's ${foes.length} ${up_ === 1 ? 'is' : 'are'} up.`}` }; };
const WILDS_IS = 'The place is the wilds: a kilometre square of ground made of blocks 4 m wide, with hills, two rivers, and forests of trees 30 to 80 m tall; the edge of the map is lost in the haze. '
  + 'In the middle is Hollowgate, a walled town 300 m across: a ring wall 50 m high with a gate in the north and one in the south, two main streets that cross at the square, alleys, houses of two to six storeys with flat or stepped roofs, plank bridges between some of them, and two stone towers. '
  + 'Outside the wall are sixteen giants of three sizes (8, 15 and 25 m), in the clearings and on the open ground. They hunt you: they see you from 120 m, walk to you, swat you out of the air, close a hand on you (swing your sword to cut free) and stomp. They never come into the town. A fast cut through the flushed patch at the back of the neck drops one for half a minute. ';

// A fight in a room with gravity built as the game's Giants screen builds it (src/client/field.js fieldPlan): the arena mode, the room, a side's size,
// a sword in each hand and the ropes, and the real rules of that fight (its score, its clock, its giants). The fury is the hunt's variant, written into the tuning panel
const fieldInit = (b, H) => { const w = b.world, s = b.player; H.map = w.map; H.y0 = s && w.groundAt ? w.groundAt(s.pos.x, s.pos.z) : s ? s.pos.y : 0; b.P.bodyQ.identity(); b.P.pitch = 0; b.freecam(null); };
const fieldTell = (b, H) => { const w = b.world, s = b.player, hunt = w.arena === 'hunt', gy = s && w.groundAt ? w.groundAt(s.pos.x, s.pos.z) : H.y0, up = s ? s.pos.y - 0.5 - gy : 0;
  const fury = b.tune ? b.tune.values().fury : null, giants = w.giants || [], dropped = giants.filter(g => g.down || g.dead).length;
  const foes = w.soldiers.filter(m => s && m.army.side !== s.army.side && !m.dormant), standing = foes.filter(m => !m.full).length, near = s && giants.length ? Math.min(...giants.filter(g => !g.dead).map(g => Math.hypot(g.pos.x - s.pos.x, g.pos.z - s.pos.z))) : null;
  return { ok: b.state.mode === 'play' && !!s && w.map === H.map && w.gravity > 0 && (!hunt || giants.length > 0), map: w.map, arena: w.arena, gravity: w.gravity, giants: giants.length, dropped, fury, foes: foes.length, arms: w.arms,
    text: !s ? 'You are out.' : `You are ${s.contact ? (up < 0.6 ? 'standing' : `holding on, ${up.toFixed(0)} m up`) : `in the air, ${up.toFixed(0)} m up`}, moving at ${s.vel.length().toFixed(1)} m/s. `
      + (hunt ? `${giants.length} giants, ${dropped} of them down; ${near != null && isFinite(near) ? `the nearest ${near.toFixed(0)} m away` : 'none in sight'}. Fury ${fury == null ? '?' : fury}.` : `${standing} of the other side's ${foes.length} ${standing === 1 ? 'is' : 'are'} up.`) }; };
// what the Giants screen sets for each fight; the text a hunt's description shares
const FIELD = { duel: { mode: 'duel', team: 1 }, tdm: { mode: 'tdm', team: 4 }, hunt: { mode: 'hunt', team: 4 } };
const field = (id, map, kind, rank, title, watch) => ({ id, group: map, rank, play: true, fp: true, map, fly: true, knobs: true, ...FIELD[kind], arms: 'twin', lines: true, ...(kind === 'hunt' ? { variants: 'fury' } : {}),
  title, watch, tick: 60, seconds: 3, init: fieldInit, tell: fieldTell });
const HUNT_IS = 'The hunt, as the Giants screen starts it: you and three bots against the room’s giants. Get behind one and cut the back of its neck, fast: it falls. Six down wins it; the clock running out loses it. The switch above sets how mad the giants are. ';


// The sword lab: the lab, a small white room with gravity and nothing in it (battles.LAB), to try swords in. You stand on the ground with a dummy suit (the bot, asleep: it does only what the lab tells it)
// 8 m in front of you, side-on, and one giant standing calm 20 m away (lab), or start 6 m behind that giant's back (lab-giant). Every giant stands where it is and sees nobody
// (sight and feel 0 in this page's rules, and its wandering held), so nothing comes for you. The sword's length is the tuning panel's; the styles are the rows below; one sword or two is the switch.
// The overlay and the readout are the page's (lab.js): they need the page, not only b and H, so they are not in here
const labInit = behind => (b, H) => { const w = b.world, s = b.player, e = w.soldiers.find(m => m.army.side !== s.army.side), V = H.V; H.bot = e.id; H.alone = behind;
  w.arms = 'twin'; w.twin = w.labTwin !== false; w.swing = true; w.def = { ...w.def, scoreTo: Infinity, timeLimit: Infinity }; w.timeLimit = Infinity;
  const C = b.C; C.GIANT.sight = 0; C.GIANT.feel = 0; C.GIANT.fury = 0; // (this page's copy of the rules only: the frame is loaded again for every situation)
  const y = s.pos.y, gs = w.giants || [], g = gs.slice().sort((p, q) => Math.hypot(p.pos.x, p.pos.z) - Math.hypot(q.pos.x, q.pos.z))[0]; H.giant = g ? g.i : -1;
  for (const gi of gs) { gi.hunt = 0; gi.target = -1; gi.waitT = w.time + 1e6; gi.oddAt = 1e9; }
  for (const m of [s, e]) { m.vel.set(0, 0, 0); m.spin.set(0, 0, 0); m.crawl = null; m.swing = null; m.shieldT = -99; m.blade = true; m.blade2 = w.twin; m.stowed = false; m.hand = 'blade'; }
  const face = g ? new V(g.face[0], 0, g.face[1]) : new V(0, 0, 1), at = g ? new V(g.pos.x, y, g.pos.z) : new V(2, y, -18);
  const me = behind ? at.clone().addScaledVector(face, -6) : at.clone().addScaledVector(face, 20), toG = at.clone().sub(me).setY(0).normalize();
  s.pos.copy(me); b.P.bodyQ.setFromUnitVectors(new V(0, 0, -1), toG); b.P.pitch = 0; b.freecam(null);
  if (behind) H.park([s.id]); else { const side = new V(toG.z, 0, -toG.x); e.army.inert = true; /* (asleep: its brain does nothing, and its command is only what the lab writes. Side-on, its sweep starting on the side away from you) */ H.place(e.id, me.clone().addScaledVector(toG, 8).toArray(), side.toArray(), 'blade'); e.blade = true; e.blade2 = w.twin; }
  H.y0 = y; H.styles = H.styles || null; };
const labTell = (b, H) => { const w = b.world, s = b.player, e = H.S(H.bot), g = H.giant >= 0 ? w.giants[H.giant] : null, st = H.styles;
  for (const gi of w.giants || []) if (!gi.down && (gi.hunt || gi.target >= 0)) { gi.hunt = 0; gi.target = -1; gi.waitT = w.time + 1e6; } // a giant that was struck forgets it: the lab's giants stand
  if (st && s) s.style = st.you; if (st && e && st.bot !== 'varies') e.style = st.bot;
  const len = b.sim.swordOf(w), dg = g && s ? Math.hypot(g.pos.x - s.pos.x, g.pos.z - s.pos.z) : null;
  return { ok: b.state.mode === 'play' && !!s && w.gravity > 0 && w.swing && (!g || g.hunt === 0), sword: len, twin: w.twin, giant: g ? g.i : null, giantDist: dg, dummy: !H.alone && e && !e.dormant ? e.id : null,
    text: !s ? 'You are out.' : `Sword ${len.toFixed(2)} m, ${w.twin ? 'one in each hand' : 'one'}; your style ${s.style}. ${!H.alone && e && !e.dormant ? `The dummy is ${H.ice(e)}, ${s.pos.distanceTo(e.pos).toFixed(1)} m away. ` : ''}${g ? `The giant stands ${dg.toFixed(0)} m away${g.down ? ', down' : ''}.` : 'No giant here.'}` }; };
const LAB_IS = 'The sword lab, under gravity: try a sword and see what the rules see. The magenta capsule is the blade as the rules test it (from the grip to the point, as thick as two blades must come to clash), the faint ones the poses the rules test between the last tick and this one; the magenta wire ball round a suit is what a blade must reach to hit it; on a giant the amber wire boxes are its body and the red one the back of its neck. A sword only held is nothing to the rules: only its grip is marked. The readout at the top left says what each swing did, as the events tell it, and how far the drawn point is from the rules’ point. ';
// The situations as the page runs them; each is a scene of the rules' (src/sim/scenes.js), whose title and group it takes, and carries it as `scene`:
// step 3 of the sandbox moves the page onto the scenes, and init then sends the scene's ops instead of writing the world
const STAGED = [
  // --- the sword lab: first in the list ---
  { id: 'lab', group: 'lab', rank: 1, play: true, fp: true, map: 'lab', knobs: true, styles: true, lab: true, variants: 'labSwords', title: 'Sword lab: a dummy and a giant',
    watch: 'You play this one: click the room and swing. ' + LAB_IS + 'The dummy stands 8 m in front of you, side-on (your sword is 7.5 m from the grip, so a step closer reaches it); the button The dummy swings makes it swing once in its style, so you can watch a blade from outside. The giant stands calm 20 m beyond it.',
    mode: 'duel', tick: 60, seconds: 3, init: labInit(false), tell: labTell },
  { id: 'lab-giant', group: 'lab', rank: 2, play: true, fp: true, map: 'lab', knobs: true, styles: true, lab: true, variants: 'labSwords', title: 'Sword lab: behind a giant',
    watch: 'You play this one: click the room and swing. ' + LAB_IS + 'You start 6 m behind a giant that stands calm, looking away: fly up to the back of its neck and cut, and the readout says what the rules made of it.',
    mode: 'duel', tick: 60, seconds: 3, init: labInit(true), tell: labTell },
  // --- played by you: the real swing, an experiment ---
  { id: 'duel-swing', group: 'dojo', rank: 1, variants: 'swing', styles: true, play: true, fp: true, map: 'dojo', title: 'You against one bot, with blades, in the dojo',
    watch: 'You play this one: click the room and fight. The room is the dojo, made for trying a fight: white, 28 m wall to wall, a grey line every 2 m, six grey blocks to rope to. You start 12 m apart. Both of you hold a blade and nothing else, and the bot fights as it does in any duel. Try: a cut while standing still; a cut with a movement key held, which picks the way the blade sweeps; a cut at the end of a rope swing; a rope fired into the bot and a cut as it pulls you together; a cut at the same moment as the bot. Press again late in a swing and the next follows it at once, back the other way. The style buttons below change how you and the bot swing, without restarting. A frozen suit thaws back at its own end; Restart puts you face to face again.',
    mode: 'duel', tick: 60, seconds: 3, init: duelInit, tell: duelTell },
  { id: 'duel-swing-big', group: 'dojo', rank: 2, variants: 'swing', styles: true, play: true, fp: true, title: 'The same duel in the big room',
    watch: 'The same fight in the room the game is played in, to compare: you start 6 m apart near the middle, with a star within a rope\u2019s reach. A frozen suit thaws back at its own gate, a long way off; Restart puts you face to face again.',
    mode: 'duel', tick: 60, seconds: 3, init: duelInit, tell: duelTell },
  // --- played by you: the forest, a room with gravity (a second module of the game, in development) ---
  { id: 'forest', group: 'forest', rank: 1, play: true, fp: true, map: 'forest', fly: true, knobs: true, title: 'The forest: just fly',
    watch: 'You play this one, alone: click the room and fly. The room is the forest: 160 m by 160 m and 90 m high, thirty-six trunks 50 to 80 m tall, a few boughs, a ground and an open sky. You start on the ground in the middle with a blade and both ropes; nobody else is here. ' + FOREST_HOW,
    mode: 'duel', tick: 60, seconds: 3, init: forestInit(true), tell: forestTell },
  { id: 'forest-duel', group: 'forest', rank: 2, home: true, variants: 'giants', play: true, fp: true, map: 'forest', fly: true, knobs: true, title: 'The forest: you against one bot',
    watch: 'The same room with one bot in it, on the ground 20 m in front of you. The bot flies and fights: it swings on its ropes, comes at you, cuts as it passes and comes round again. A suit that is down gets back up on the ground at its own end. ' + FOREST_HOW,
    mode: 'duel', tick: 60, seconds: 3, init: forestInit(false), tell: forestTell },
  { id: 'forest-watch', group: 'forest', rank: 4, play: true, fp: true, map: 'forest', knobs: true, watchOnly: true, title: 'The forest: watch four bots against four',
    watch: 'Four bots a side fight in the forest and you watch with the game\'s own camera (the arrow keys change whom). Open the tuning panel (F2) and change the bots and the rules while they fight: its Bots card has a level a side, and the score while you watch.',
    mode: 'tdm', tick: 60, seconds: 3, init: (b, H) => { const w = b.world, keep = [0, 1].flatMap(side => w.soldiers.filter(m => m !== b.player && m.ai && m.army.side === side).slice(0, 4).map(m => m.id));
      w.arms = 'twin'; w.twin = true; w.swing = true; w.def = { ...w.def, scoreTo: Infinity, timeLimit: Infinity }; w.timeLimit = Infinity; for (const id of keep) Object.assign(w.soldiers[id], { blade: true, blade2: true, stowed: false, hand: 'blade' }); H.park(keep); },
    tell: b => ({ ok: b.state.watching && b.world.soldiers.filter(m => m.ai && !m.dormant).length === 8, text: `Four bots a side, watched${b.tune ? `; score: ${b.tune.score.map((s, i) => `${['Kestrel', 'Condor'][i]} ${s.hits} hits, ${s.downs} downs, ${s.fell} fell`).join(' · ')}` : ''}.` }) },
  // --- played by you: the wilds, the forest made big, with the walled town Hollowgate ---
  { id: 'wilds', group: 'wilds', rank: 1, play: true, fp: true, map: 'wilds', fly: true, knobs: true, title: 'The wilds: Hollowgate and the forests, just fly',
    watch: 'You play this one, alone: click the room and fly. ' + WILDS_IS + 'You start standing in the town square with a sword in each hand and both ropes; nobody else is here. Fly up over the roofs to see the wall, go out through a gate and over the river to find the giants. ' + WILDS_HOW,
    mode: 'duel', tick: 60, seconds: 3, init: wildsInit(true), tell: wildsTell },
  { id: 'wilds-battle', group: 'wilds', rank: 3, play: true, fp: true, map: 'wilds', fly: true, knobs: true, team: 4, arms: 'twin', title: 'The wilds: four against four, bots',
    watch: 'You play this one: click the room and fight. ' + WILDS_IS + 'Everyone carries a sword in each hand and no gun. You and three bots of your side start in the town square; the four of the other side start outside the south gate and come for you. A suit that is down gets back up where its side started. ' + WILDS_HOW,
    mode: 'tdm', tick: 60, seconds: 3, init: wildsInit(false), tell: wildsTell },
  // --- played by you: the deepwood, an old forest of giant trees two kilometres across ---
  { id: 'deepwood', group: 'deepwood', rank: 1, play: true, fp: true, map: 'deepwood', fly: true, knobs: true, title: 'The deepwood: the old forest and its giants, just fly',
    watch: 'You play this one, alone: click the room and fly. The place is the deepwood: two kilometres square of old forest and no town. Among ordinary trees stand giant ones, 100 to 150 m tall and 6 to 10 m thick, with roots spread round their feet and long boughs to swing from; '
      + 'old logs lie on the ground, piles of rock stand in the open, a deep gorge with a river in its bottom crosses the whole map, and a shallow river crosses it the other way. You start standing in a clearing; there are a dozen clearings. '
      + 'Thirty giants of three sizes live here, one in each clearing and the rest among the trees. When they hunt nobody they do odd things: sniff the ground, follow the scent you leave where you touch anything, stare at nothing, sit, rock, turn their head right round, laugh. '
      + 'Hide on a trunk and a giant shakes it, then tears it down: the tree falls and lies as a log, and anything under it is hit. ' + WILDS_HOW,
    mode: 'duel', tick: 60, seconds: 3, init: (b, H) => { const w = b.world, s = b.player; wildsInit(true)(b, H); H.y0 = w.groundAt ? w.groundAt(s.pos.x, s.pos.z) : s.pos.y; H.big = w.stars.filter(st => st.part === 'trunk' && st.max.y - st.min.y >= 100).length; },
    tell: (b, H) => { const w = b.world, s = b.player, gy = s && w.groundAt ? w.groundAt(s.pos.x, s.pos.z) : H.y0, up = s ? s.pos.y - 0.5 - gy : 0, near = s ? w.giants.filter(g => !g.down && Math.hypot(g.pos.x - s.pos.x, g.pos.z - s.pos.z) < 150) : [];
      return { ok: b.state.mode === 'play' && !!s && w.map === 'deepwood' && w.gravity > 0 && H.big > 100 && w.giants.length >= 20, gravity: w.gravity, giants: w.giants.length, big: H.big, trunks: H.trunks, felled: (w.felled || []).length,
        text: !s ? 'You are out.' : `${H.big} giant trees, ${w.giants.length} giants, ${(w.felled || []).length} trees felled. You are ${s.contact ? (up < 0.6 ? 'standing' : `holding on, ${up.toFixed(0)} m up`) : `in the air, ${up.toFixed(0)} m up`}; ${near.length ? `${near.length} giant${near.length === 1 ? '' : 's'} within 150 m (${near.map(g => g.mode).join(', ')})` : 'no giant within 150 m'}.` }; } },
  // --- played by you: the fights the Giants screen offers that the entries above do not, each built as that screen builds it ---
  field('forest-tdm', 'forest', 'tdm', 3, 'The forest: team fight, you and three bots against four', 'You play this one: click the room and fight. The forest’s team fight as the Giants screen starts it: four a side, a sword in each hand and both ropes, by its own score and clock. ' + FOREST_HOW),
  field('forest-hunt', 'forest', 'hunt', 5, 'The forest: the hunt', 'You play this one: click the room and hunt. The forest has a layout of its own for the hunt: open meadows the giants cross in plain sight, groves, lone trees and deadfall to strike from. ' + HUNT_IS + FOREST_HOW),
  field('wilds-duel', 'wilds', 'duel', 2, 'The wilds: you against one bot', 'You play this one: click the room and fight. The wilds’ duel as the Giants screen starts it: you and one bot, a sword in each hand and both ropes, started near each other, by its own score and clock. ' + WILDS_IS + WILDS_HOW),
  field('wilds-hunt', 'wilds', 'hunt', 4, 'The wilds: the hunt', 'You play this one: click the room and hunt. ' + HUNT_IS + WILDS_IS + WILDS_HOW),
  field('deepwood-duel', 'deepwood', 'duel', 2, 'The deepwood: you against one bot', 'You play this one: click the room and fight. The deepwood’s duel as the Giants screen starts it: you and one bot, a sword in each hand and both ropes, started near each other, by its own score and clock. ' + WILDS_HOW),
  field('deepwood-tdm', 'deepwood', 'tdm', 3, 'The deepwood: team fight, you and three bots against four', 'You play this one: click the room and fight. The deepwood’s team fight as the Giants screen starts it: four a side, a sword in each hand and both ropes, by its own score and clock. ' + WILDS_HOW),
  field('deepwood-hunt', 'deepwood', 'hunt', 4, 'The deepwood: the hunt', 'You play this one: click the room and hunt, among the giant trees. ' + HUNT_IS + WILDS_HOW),
  // --- staged between two bots: A (6, the other army) and B (1) ---
  { id: 'guard-shot', group: 'guards', rank: 1, advert: 'ret', title: 'A guard against a shot', watch: 'The left suit raises its blade just as the shot arrives, and the shot goes back and freezes the shooter. The second time the guard goes up early, so it only blocks.',
    mode: 'tdm', tick: 60, seconds: 4.7,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 3, o.y, o.z], [1, 0, 0], 'blade'); H.place(6, [o.x + 3, o.y, o.z], [-1, 0, 0]); },
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o;
      if (i === 12) cb.guard = true; ca.fire = i === 36 || i === 68; if (i === 38) cb.guard = false; if (i === 66) cb.guard = true; if (i === 105) cb.guard = false;
      H.cam(H.v(o.x - 1.0 + t * 0.25, o.y + 0.5, o.z + 5.5 - t * 0.1), H.v(o.x, o.y - 0.1, o.z));
      if ([37, 70, 139].includes(i)) return { i, A: Object.keys(A.fr).filter(k => A.fr[k]).join() + (A.full ? ' FULL' : ''), Bg: B.guard }; },
    tell: (b, H) => { const A = H.S(6), B = H.S(1), hit = A.full || Object.values(A.fr).some(Boolean); return { ok: hit && H.ice(B) === 'not frozen', text: `Guard is ${B.guard ? 'up' : 'down'}. The shooter is ${H.ice(A)}; the guarding suit is ${H.ice(B)}.` }; } },
  { id: 'guard-shot-eyes', group: 'guards', rank: 2, advert: 'fp', title: 'The same guard, through your own eyes', watch: 'You are the one guarding, with the battle screen on. The blade comes out, goes up as the shot comes, and the shot is sent back.',
    mode: 'tdm', tick: 60, seconds: 4.2, fp: true,
    init: (b, H) => { H.park([0, 6]); const o = H.o = H.v(0, 14, 0), s = b.player; s.pos.copy(o); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = false; s.contact = null; s.crawl = null; s.shieldT = -99; b.P.bodyQ.identity(); b.P.pitch = 0; b.freecam(null);
      H.place(6, [o.x + 0.6, o.y + 0.1, o.z - 7], [0, 0, 1]); },
    frame: (b, H, i, t) => { const A = H.S(6), s = b.player; s.vel.set(0, 0, 0); H.aim(6, s.pos.clone().addScaledVector(s.up, 0.3));
      if (i === 14) b.swapWeapon(); if (i === 52) { b.P.bladeHold = 1; b.P.pendingGuard = true; } A.ai.cmd.fire = i === 54; if (i === 100) b.P.bladeHold = null;
      if ([13, 30, 53, 56, 60, 110].includes(i)) return { i, hand: s.hand, guard: s.guard, A: Object.keys(A.fr).filter(k => A.fr[k]).join() + (A.full ? ' FULL' : ''), label: (document.getElementById('hitLabel') || {}).textContent }; },
    tell: (b, H) => { const A = H.S(6), s = b.player, hit = A.full || Object.values(A.fr).some(Boolean); return { ok: hit && H.ice(s) === 'not frozen', text: `You hold the ${s.hand || 'nothing'}; guard is ${s.guard ? 'up' : 'down'}. The shooter is ${H.ice(A)}; you are ${H.ice(s)}.` }; } },
  { id: 'parry', group: 'guards', rank: 3, advert: 'parry', title: 'A guard against a cut, then a thrown blade', watch: 'The right suit cuts. The left one raises its guard in time, the cut is turned and the cutter is left off balance; then the left one throws its blade.',
    mode: 'tdm', tick: 60, seconds: 3.9,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 1.1, o.y, o.z], [1, 0, 0], 'blade'); H.place(6, [o.x + 1.1, o.y, o.z], [-1, 0, 0], 'blade'); },
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o, d = A.pos.distanceTo(B.pos), mid = A.pos.clone().add(B.pos).multiplyScalar(0.5);
      if (i === 24) cb.guard = true; ca.slash = i === 26; if (i === 36) cb.guard = false; if (i > 28) H.aim(1, H.at(A)); cb.throw = i === 46;
      H.ease(H.v(mid.x + 0.6, o.y + 0.6, o.z + 3.5 + d * 0.38), mid, 0.2);
      if ([27, 54, 116].includes(i)) return { i, A: Object.keys(A.fr).filter(k => A.fr[k]).join() + (A.full ? ' FULL' : ''), Bg: B.guard, Bblade: B.blade, d: +d.toFixed(2) }; },
    tell: (b, H) => { const A = H.S(6), B = H.S(1); return { ok: !B.blade && H.ice(B) === 'not frozen', text: `The guarding suit is ${H.ice(B)} and ${B.blade ? 'still holds its blade' : 'has thrown its blade'}. The cutter is ${H.ice(A)}.` }; } },
  { id: 'clash', group: 'clashes', rank: 1, advert: 'clash', variants: 'clash', title: 'Two blades clashing', watch: 'Both suits cut at the very same instant. The blades meet, both are shoved apart and nobody freezes. This is the only way a clash happens today.',
    mode: 'tdm', tick: 60, seconds: 3.7, init: clashInit,
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o, d = A.pos.distanceTo(B.pos);
      const go = H.done < 0 && d <= 2.3 && i > 10; if (go) H.done = i; ca.slash = cb.slash = go;
      H.cam(H.v(o.x + 0.4, o.y + 0.5, o.z + 3.9 + t * 0.4), H.v(o.x, o.y + 0.1, o.z));
      if (go || i === 110) return { i, d: +d.toFixed(2), Av: +A.vel.x.toFixed(2), Bv: +B.vel.x.toFixed(2), clashT: A.clashT }; },
    tell: clashTell },
  { id: 'clash-late', group: 'clashes', rank: 2, variants: 'clash', title: 'Two blades, one a moment late', watch: 'The left suit cuts a tenth of a second after the right one. Today that is no clash: the first cut simply lands. Switch the option above to see what each other rule would do with the same moment.',
    mode: 'tdm', tick: 60, seconds: 3.7, init: clashInit,
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), ca = A.ai.cmd, cb = B.ai.cmd, o = H.o, d = A.pos.distanceTo(B.pos);
      const go = H.done < 0 && d <= 2.3 && i > 10; if (go) H.done = i; ca.slash = go; cb.slash = H.done >= 0 && i === H.done + 3;
      H.cam(H.v(o.x + 0.4, o.y + 0.5, o.z + 3.9 + t * 0.4), H.v(o.x, o.y + 0.1, o.z)); },
    tell: clashTell },
  { id: 'rope-swing', group: 'ropes', rank: 1, advert: 'rope', title: 'A rope swing', watch: 'A suit drifting sideways fires a rope into a far star. The rope goes tight and bends the flight into a swing around the star; then the rope is let go.',
    mode: 'tdm', tick: 60, seconds: 3.5,
    init: (b, H) => { H.park([1]); const o = H.o = H.v(0, 14, 0), m = H.place(1, [o.x, o.y, o.z], [1, 0, 0]);
      // the big star 22 to 34 m away that is most nearly level with it
      const pick = b.world.stars.filter(st => st.s > 4 && st.c.distanceTo(o) > 22 && st.c.distanceTo(o) < 34).sort((x, y) => Math.abs(x.c.y - o.y) - Math.abs(y.c.y - o.y))[0];
      H.star = pick; const to = H.to = pick.c.clone().sub(o).normalize(), side = H.side = H.v(0, 1, 0).cross(to).normalize(); m.vel.copy(side).multiplyScalar(7);
      // a bot only keeps a rope while it has someone to run down: give it one, far behind it
      const far = b.world.soldiers[7]; far.dormant = false; far.pos.copy(o).addScaledVector(to, -200); m.ai.target = far; m.ai.lineFor = 99; },
    frame: (b, H, i, t) => { const B = H.S(1), cb = B.ai.cmd, p = H.at(B), to = H.star.c.clone().sub(B.pos), dist = to.length(); to.normalize();
      if (i <= 20) { cb.aim = to.toArray(); cb.q = new b.THREE.Quaternion().setFromUnitVectors(H.v(0, 0, -1), to).toArray(); }
      // the rope itself is set as the sim's fireLine sets it: a bot's own brain lifts the key before a staged press can land
      if (i === 20) { const hit = B.pos.clone().addScaledVector(to, dist - H.star.s * 0.55); B.line = { side: 1, at: hit, body: null, r: hit.distanceTo(B.pos), u: 0, t: 0, v0: B.vel.length() }; B.lines--; B.wasLine = 1; cb.line = 1; B.ai.lineFor = 99; H.roped = true; }
      if (i === 92) cb.line = 0;
      // the camera starts behind and to one side, and goes along at six tenths of the flight, so the rope and the star stay in the picture
      const base = H.o.clone().addScaledVector(H.to, -6).addScaledVector(H.side, -3).add(H.v(0, 2, 0)).add(p.clone().sub(H.o).multiplyScalar(0.72));
      H.ease(base, p.clone().lerp(H.star.c, 0.2), 0.2);
      if (i % 30 === 0) return { i, line: !!B.line, v: +B.vel.length().toFixed(1), dist: +dist.toFixed(1) }; },
    tell: (b, H) => { const B = H.S(1); return { ok: !!H.roped, text: `${B.line ? 'The rope is out and holding.' : H.roped ? 'The rope has been let go.' : 'No rope yet.'} Speed ${B.vel.length().toFixed(1)} m/s, ${H.star.c.distanceTo(B.pos).toFixed(0)} m from the star.` }; } },
  { id: 'whip-guard', group: 'ropes', rank: 2, title: 'A whip cut into a guard', watch: 'The right suit holds its blade up in guard. The other swings in on a rope, lets go at speed, which arms the whip, and cuts into the guard from the front. Watch whether the guard stops the cut, and what happens to each of them.',
    mode: 'tdm', tick: 60, seconds: 2.8,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0), A = H.place(6, [o.x, o.y, o.z], [1, 0, 0], 'blade'), ROPE = 15, HELD = 27; H.ROPE = ROPE; H.HELD = HELD;
      const pick = b.world.stars.filter(st => st.s > 4 && st.c.distanceTo(o) > 22 && st.c.distanceTo(o) < 34).sort((x, y) => Math.abs(x.c.y - o.y) - Math.abs(y.c.y - o.y))[0];
      const to = pick.c.clone().sub(o).normalize(), side = H.v(0, 1, 0).cross(to).normalize(), hit = o.clone().addScaledVector(to, pick.c.distanceTo(o) - pick.s * 0.55);
      // a bot only keeps a rope while it has someone to run down: give it one, far overhead, where it never flies at them
      const far = b.world.soldiers[2]; far.dormant = false; far.pos.copy(o).add(H.v(0, 200, 0)); A.ai.target = far;
      // the rope is set as the sim's fireLine sets it (a bot's own brain lifts the key before a staged press can land); letting go is the real key coming up
      H.rope = () => { A.line = { side: 1, at: hit.clone(), body: null, r: hit.distanceTo(A.pos), u: 0, t: 0, v0: A.vel.length() }; A.lines--; A.wasLine = 1; A.ai.cmd.line = 1; A.ai.lineFor = 99; };
      // a rehearsal nobody sees: the same swing, held as long, to learn where it lets go and which way it flies then. The guard is put on that line
      A.vel.copy(side).multiplyScalar(10); H.rope(); for (let k = 0; k < HELD; k++) b.step(2);
      const p = A.pos.clone(), sp = A.vel.length(), f = H.f = A.vel.clone().normalize(), g = p.clone().addScaledVector(f, sp * 0.55); A.line = null; A.lines++; A.wasLine = 0;
      H.place(6, o.clone().addScaledVector(side, -10 * ROPE / 30).toArray(), side.toArray(), 'blade').vel.copy(side).multiplyScalar(10); A.ai.target = far;
      H.place(1, g.toArray(), f.clone().negate().toArray(), 'blade');
      // side-on: the camera stands level with the two, square to the flight
      H.perp = H.v(0, 1, 0).cross(f).normalize(); if (H.perp.z < 0) H.perp.negate();
      H.plan = { speed: +sp.toFixed(1), guardAt: g.toArray().map(x => +x.toFixed(1)), clear: +Math.min(...b.world.stars.map(st => st.c.distanceTo(g) - st.s)).toFixed(1) }; },
    frame: (b, H, i, t) => { const A = H.S(6), G = H.S(1), ca = A.ai.cmd, cg = G.ai.cmd, now = b.world.time, d = A.pos.distanceTo(G.pos); let note;
      // everything the page says is kept as it happens: a frozen suit is thawed and sent back in a few seconds later
      if (A.whip && !H.armed) H.armed = { speed: A.vel.length() };
      if (H.cut && !H.cut.after) note = H.cut.after = { whip: !!A.whip, guard: G.guard, g: H.ice(G), a: H.ice(A), gStag: G.staggerT > now, aStag: A.staggerT > now, gv: +G.vel.length().toFixed(1), av: +A.vel.length().toFixed(1) };
      if (i === 8) cg.guard = true; if (i === H.ROPE) H.rope(); if (i === H.ROPE + H.HELD) ca.line = 0;
      const go = !!H.armed && !H.cut && d <= 3.6;
      if (!H.cut) { // it looks where it flies, and at the guard when it cuts; the guard looks at it all the way in
        const look = go ? G.pos.clone().sub(A.pos).normalize() : A.vel.clone().normalize(); ca.aim = look.toArray(); ca.q = new b.THREE.Quaternion().setFromUnitVectors(H.v(0, 0, -1), look).toArray(); H.aim(1, H.at(A));
        if (go) H.cut = { i, guard: G.guard, facing: +(-G.aim.dot(look)).toFixed(2), whip: !!A.whip, g: H.ice(G), speed: A.vel.length() }; }
      ca.slash = go;
      const pa = H.at(A), pg = H.at(G), mid = pa.clone().add(pg).multiplyScalar(0.5); H.ease(mid.clone().addScaledVector(H.perp, 4 + Math.min(d, 20) * 0.42).add(H.v(0, 0.6, 0)), mid, 0.25);
      if (i === 0) return H.plan; if (note) return { i, cut: H.cut }; },
    tell: (b, H) => { const c = H.cut, a = c && c.after, armed = !!H.armed, guarded = !!c && c.whip && c.guard && c.facing > 0.9, landed = !!a && c.g === 'not frozen' && a.g !== 'not frozen', yes = x => x ? 'was' : 'was not';
      return { ok: guarded && !!a, armed, guarded, landed, text: !armed ? 'The right suit has its guard up. The other is swinging in on its rope; the whip is not armed yet.'
        : !a ? `The rope was let go at ${H.armed.speed.toFixed(0)} m/s: the whip is armed, and the guard is ${H.S(1).guard ? 'up' : 'down'}.`
        : `The whip was armed at ${H.armed.speed.toFixed(0)} m/s and cut into a guard that was ${c.guard ? 'up' : 'down'}, from the front. ${landed ? `The guard did not stop it: the guarding suit was ${a.g} and shoved away at ${a.gv} m/s` : `The guard stopped it: the guarding suit was ${a.g}`}, and its guard was ${a.guard ? 'still up' : 'down'} afterwards. The guarding suit ${yes(a.gStag)} staggered; the cutter ${yes(a.aStag)} staggered and was ${a.a}, flying on at ${a.av} m/s.` }; } },
  { id: 'frozen-suit', group: 'freezes', rank: 1, title: 'A frozen suit', watch: 'The far suit shoots the near one until the whole suit is ice. Watch how many shots it takes, and what happens to a frozen suit a few seconds later.',
    mode: 'tdm', tick: 60, seconds: 6,
    init: (b, H) => { H.park([1, 6]); const o = H.o = H.v(0, 14, 0); H.place(1, [o.x - 2.5, o.y, o.z], [1, 0, 0]); H.place(6, [o.x + 4.5, o.y, o.z], [-1, 0, 0]); H.shots = 0; },
    frame: (b, H, i, t) => { const A = H.S(6), B = H.S(1), o = H.o; B.vel.multiplyScalar(0.9);
      // the first shot at the legs, then the chest until it is over
      const at = B.pos.clone().addScaledVector(B.up, H.shots ? 0 : -0.55); H.aim(6, at); if (B.full) H.iced = true;
      const fire = i > 20 && i % 24 === 0 && !B.full; A.ai.cmd.fire = fire; if (fire) H.shots++;
      H.cam(H.v(o.x - 3.6, o.y + 0.7, o.z + 3.6), H.v(o.x - 2.2, o.y, o.z)); },
    tell: (b, H) => { const B = H.S(1); if (B.full) H.iced = true; return { ok: !!H.iced, text: `${H.shots} shot${H.shots === 1 ? '' : 's'} fired. The near suit ${H.iced && !B.full ? 'was frozen whole, has been thawed, and is now' : 'is'} ${H.ice(B)}.` }; } },

  // --- a bot battle as it happens (team deathmatch, seed fixed, so a tick is always the same moment) ---
  { id: 'battle-opening', group: 'battles', rank: 1, advert: 'open', title: 'A battle opens', watch: 'Three seconds into a team battle between bots, following one soldier as the armies leave their gates.',
    mode: 'tdm', tick: 186, seconds: 4.4,
    frame: (b, H, i, t) => { const s = H.S(2), p = H.at(s), d = s.vel.length() > 0.5 ? s.vel.clone().normalize() : s.fwd.clone(); H.ease(p.clone().addScaledVector(d, -5).add(H.v(0.8, 1.5, 0)), p.clone().addScaledVector(d, 2), 0.2); },
    tell: (b, H) => ({ ok: b.world.tick >= 186 && b.state.mode === 'play', text: `${b.world.time.toFixed(1)} seconds into the battle.` }) },
  { id: 'battle-blades', group: 'battles', rank: 3, advert: 'melee', title: 'Bots fighting with blades', watch: 'Forty-six seconds into the same battle: a close fight with blades between bots, circled by the camera. It takes a moment to open, because the battle is played out up to here first.',
    mode: 'tdm', tick: 2788, seconds: 4.4,
    frame: (b, H, i, t) => { const s = H.S(1), p = H.at(s), a = 2.3 + t * 0.35; H.ease(p.clone().add(H.v(Math.cos(a) * 4.2, 1.1, Math.sin(a) * 4.2)), p, 0.3); },
    tell: (b, H) => ({ ok: b.world.tick >= 2788 && b.state.mode === 'play', text: `${b.world.time.toFixed(1)} seconds into the battle. The followed soldier is ${H.ice(H.S(1))}.` }) },
  { id: 'battle-gun', group: 'battles', rank: 2, advert: 'gunfreeze', title: 'A bot is shot in a real battle', watch: 'Thirty-nine seconds into the same battle, following one soldier as shots come in. It takes a moment to open, because the battle is played out up to here first.',
    mode: 'tdm', tick: 2338, seconds: 2.9,
    frame: (b, H, i, t) => { const s = H.S(1), p = H.at(s), d = s.vel.length() > 0.5 ? s.vel.clone().normalize() : s.fwd.clone(); H.ease(p.clone().addScaledVector(d, -4.5).add(H.v(1.2, 1.3, 0)), p, 0.25); },
    tell: (b, H) => ({ ok: b.world.tick >= 2338 && b.state.mode === 'play', text: `${b.world.time.toFixed(1)} seconds into the battle. The followed soldier is ${H.ice(H.S(1))}.` }) },  // the Steel Cube with bots in it, for render-probe and for judging the cube's look
  { id: 'steel-watch', group: 'battles', rank: 4, play: true, fp: true, map: 'steel', watchOnly: true, title: 'The Steel Cube: watch four bots against four',
    watch: 'Four bots a side fight in the Steel Cube and you watch with the game\'s own camera (the arrow keys change whom).',
    mode: 'tdm', tick: 60, seconds: 3, init: (b, H) => { const w = b.world, keep = [0, 1].flatMap(side => w.soldiers.filter(m => m !== b.player && m.ai && m.army.side === side).slice(0, 4).map(m => m.id));
      w.def = { ...w.def, scoreTo: Infinity, timeLimit: Infinity }; w.timeLimit = Infinity; H.park(keep); },
    tell: b => ({ ok: b.state.watching && b.world.soldiers.filter(m => m.ai && !m.dormant).length === 8, text: 'Four bots a side, watched.' }) },
];
export const SITUATIONS = STAGED.map(s => ({ ...s, title: SCENE[s.id].title, group: SCENE[s.id].group, scene: SCENE[s.id] }));
export { SCENES, SCENE };

// Open decisions: a switch between the options inside the same situation. set(TUNE) changes the tuning of the game
// in the frame only (the shipped values are untouched); the first option is always what ships today. set also gets the
// whole constants module (C), for a value that is not in TUNE. `open` names the option a link with no variant opens
// (the first, when it is not given); `head` replaces the "Open decision (issue #n)" in front of the title.
export const VARIANTS = {
  // the sword lab: one sword or one in each hand (marked on the world before the lab's init reads it)
  labSwords: { head: 'Swords', title: 'one or two', open: 'two', options: [
    { id: 'one', label: 'One sword', note: 'One sword, in the right hand.', build: w => { w.labTwin = false; } },
    { id: 'two', label: 'Two swords', note: 'A sword in each hand, as the rooms with gravity issue them.', build: w => { w.labTwin = true; } },
  ] },
  swing: { head: 'Experiment', title: 'the real swing', open: 'swing', options: [
    { id: 'today', label: 'Today: the cut lands at once', note: 'What ships: a cut lands the instant you press, on whoever is in front of you and in reach.', set: T => { T.swing = 0; } },
    { id: 'swing', label: 'A real swing', note: 'The blade sweeps an arc and hits what it passes through, as hard as it is moving against it: too slow and it only glances off and shoves, fast enough and it cuts like a whip. Two blades that meet clash, and the faster one wins. How long the sweep takes, how far round it goes and how many can follow one another is the style, chosen below.', set: T => { T.swing = 1; } },
  ] },
  // the giants' fury, as the Giants screen offers it: not a table of the rules but a knob of the game's own tuning panel, so an option carries `knobs`
  // (written through the panel as the battle opens, so the panel shows it; a fury the link carries as fury= is the panel's, and wins)
  fury: { head: 'The giants', title: 'how mad they are', open: 'hungry', options: [
    { id: 'calm', label: 'Calm', note: 'Calm (fury 0): the giants wander, as they always were.', knobs: { fury: 0 } },
    { id: 'hungry', label: 'Hungry', note: 'Hungry (fury 1): the game’s own. They hunt you.', knobs: {} },
    { id: 'nightmare', label: 'Nightmare', note: 'Nightmare (fury 2): they hunt hard.', knobs: { fury: 2 } },
  ] },
  // giants in a duel's room or none. The page's game cannot be asked for createWorld's giants: false, so none is the tuning panel's count at 0 before the
  // world is built (the same world, tick for tick: test/bench-strike.test.mjs), and build() marks it as one made with none, before a recording takes its config
  giants: { head: 'The giants', title: 'in the room or not', open: 'with', options: [
    { id: 'with', label: 'Giants in the room', note: 'The room’s giants walk among the trees, as the game has them.', knobs: {} },
    { id: 'none', label: 'No giants', note: 'Nobody in the room but the two of you: a duel with no giants.', knobs: { count: 0 }, build: w => { w.cfgGiants = false; } },
  ] },
  clash: { issue: 108, title: 'When do two cuts clash?', options: [
    { id: 'today', label: 'Only at the same instant (today)', note: 'Two cuts clash only if both land on the same sixtieth of a second. Between two people that is a rare accident.', set: T => { T.clashWindow = 0; T.cutWindup = 0; } },
    { id: 'windup', label: 'Every cut takes a moment to land', note: 'A cut lands a fifth of a second after it is asked for, and two cuts on their way at each other clash. Every cut in the game would feel slower.', set: T => { T.clashWindow = 0; T.cutWindup = 12; } },
    { id: 'window', label: 'A cut just after the other’s cut', note: 'No delay on cuts. A cut that lands within a fifth of a second of the other’s cut becomes a clash; but the first cut has already landed, and when it freezes the suit, as it does here, there is no second cut to clash with.', set: T => { T.clashWindow = 12; T.cutWindup = 0; } },
  ] },
};

// The fighting styles of the real swing, for a situation with `styles: true`: yours and the bot's, each its own row of buttons, carried in the link
// as style= and bot=; and the bot's level, a third row, as level=0 or level=2 (nothing for 1). `open` is what a link that does not say gets. A bot that varies takes a new one after each swing. What each style is, is in the rules (STYLES)
export const STYLE_PICK = {
  you: { key: 'style', label: 'Your style', open: 'medium', options: ['fast', 'medium', 'strong'] },
  bot: { key: 'bot', label: 'The bot\u2019s style', open: 'varies', options: ['fast', 'medium', 'strong', 'varies'] },
  level: { key: 'level', label: 'The bot’s level', open: 1, options: [
    { id: 0, label: 'Easy', note: 'Easy: it misjudges its distance more, reacts later, and guards and cuts back less often.' },
    { id: 1, label: 'Even', note: 'Even: the bot you called an even fight. The other two are scaled around it.' },
    { id: 2, label: 'Hard', note: 'Hard: it judges its distance better, reacts sooner, and guards and cuts back more often.' }] },
  note: { fast: 'Fast: a short quick sweep, light, up to three in a row.', medium: 'Medium: the swing as it was, up to two in a row.', strong: 'Strong: a long slow sweep past the half turn, heavy, one at a time.', varies: 'Varies: another style after each swing.' },
};

// The drawer's groups of situations, in the order it shows them, under the section each belongs to. Each situation names its group (`group`)
// and its place in it (`rank`, simple to complex). The one with `home: true` is what a link that names nothing opens: the forest duel
export const SITUATION_GROUPS = [
  { id: 'lab', section: 'Sword lab', title: 'Swords and their reach, as the rules see them' },
  { id: 'forest', section: 'Gravity rooms', title: 'The forest' },
  { id: 'wilds', section: 'Gravity rooms', title: 'The wilds' },
  { id: 'deepwood', section: 'Gravity rooms', title: 'The deepwood' },
  { id: 'dojo', section: 'Weightless rooms', title: 'The duel with blades' },
  { id: 'guards', section: 'Weightless rooms', title: 'Guards' },
  { id: 'clashes', section: 'Weightless rooms', title: 'Clashes' },
  { id: 'ropes', section: 'Weightless rooms', title: 'Ropes and whips' },
  { id: 'freezes', section: 'Weightless rooms', title: 'Freezes' },
  { id: 'battles', section: 'Battles', title: 'A real battle between bots' },
];
export const HOME = SITUATIONS.find(s => s.home);

// A grip on a live enemy, filmed to judge how it looks (no sandbox scene: only tools/advert/film.cjs knows it). In the steel room, weightless,
// 12 m out from the middle star (7 m clear of every star), the holder drifts 3 m into the other suit with Grab held and takes hold, then its look sweeps a quarter turn over 2 s and the pair follows it; 0.7 s
// in, the one held twists against the sweep with all it has (A), until the hand slips; a quarter second after, it looks away from the holder and kicks off him, while the holder keeps Grab down and his look on it.
// view: 'side' (holder 1, held 6, a camera above and beside the pair), 'held' (you are held, by 6) or 'holder' (you hold 6). Bots are puppets: nothing but the scene moves them
const gripInit = (b, H) => { const o = H.o = H.v(0, 0, 12), s = b.player, V = H.view; H.slip = null;
  H.bId = V === 'holder' ? s.id : V === 'held' ? 6 : 1; H.aId = V === 'held' ? s.id : 6; H.park([H.bId, H.aId]); H.g = null; H.cut = null;
  const put = (id, pos, face) => { const d = H.v(...face).normalize(); if (id !== s.id) { const m = H.place(id, pos, face, 'blade'); m.puppet = true; m.ai.cmd.grab = false; return m; }
    s.pos.set(...pos); s.vel.set(0, 0, 0); s.spin.set(0, 0, 0); s.grab = false; s.contact = null; s.crawl = null; s.swing = null; s.shieldT = -99; s.dormant = false; s.blade = true; s.stowed = false; s.hand = 'blade';
    b.P.bodyQ.setFromUnitVectors(H.v(0, 0, -1), d); b.P.pitch = 0; b.freecam(null); return s; };
  put(H.bId, [o.x - 1.5, o.y, o.z], [1, 0, 0]).vel.set(1.2, 0, 0); put(H.aId, [o.x + 1.5, o.y, o.z], [-1, 0, 0]); };
const gripFrame = (b, H, i, t) => { const A = H.S(H.aId), B = H.S(H.bId), me = b.player, w = b.world, o = H.o, deg = v => Math.round(Math.atan2(v.z, v.x) * 180 / Math.PI);
  const look = (m, d) => { d.normalize(); if (m === me) b.P.bodyQ.setFromUnitVectors(H.v(0, 0, -1), d); else { m.ai.cmd.aim = d.toArray(); m.ai.cmd.q = new b.THREE.Quaternion().setFromUnitVectors(H.v(0, 0, -1), d).toArray(); } };
  // where the suit is drawn facing (its look turned by its tumble, as render.js draws it), and how far the tumble has turned it, in degrees
  const body = m => { const q = m.q.clone().multiply(m.tq), f = H.v(0, 0, 1).applyQuaternion(q); return `${deg(f)}/${Math.round(2 * Math.acos(Math.min(1, Math.abs(m.tq.w))) * 180 / Math.PI)}`; };
  const key = (code, on) => { if (on) b.keys.add(code); else b.keys.delete(code); };
  if (H.g == null && B.hold === A) { H.g = i; H.phi0 = Math.atan2(A.pos.z - B.pos.z, A.pos.x - B.pos.x); }
  const k = H.g == null ? -1 : i - H.g, sweep = k < 0 ? 0 : Math.min(1, k / 120), phi = H.phi0 + Math.PI / 2 * (sweep * sweep * (3 - 2 * sweep));
  if (k >= 0 && H.slip == null && B.hold !== A) H.slip = k; const j = H.slip == null ? -1 : k - H.slip; // ticks since the hand slipped
  // Grab held all along; the look on the other suit until the grip closes, then sweeping a quarter turn, and back on the other suit once the hand has slipped
  if (B === me) key('ShiftLeft', true); else B.ai.cmd.grab = true;
  if (k < 0 || j >= 0) look(B, A.pos.clone().sub(B.pos)); else look(B, H.v(Math.cos(phi), 0, Math.sin(phi)));
  // the one held: A (against the sweep) as hard as it goes until the hand slips, then a look away from the holder and a kick off him
  const twist = k >= 42 && j < 0; if (A === me) key('KeyA', twist); else A.ai.cmd.move = twist ? [-1, 0] : [0, 0];
  if (j >= 15 && j < 30) look(A, A.pos.clone().sub(B.pos));
  if (j === 20) { if (A === me) b.pushDown(); else A.ai.cmd.push = { dir: A.pos.clone().sub(B.pos).normalize().toArray(), power: 1, kick: true }; } else if (j === 24 && A === me) b.pushUp(); else if (A !== me) A.ai.cmd.push = null;
  if (H.view === 'side') { const mid = H.at(A).add(H.at(B)).multiplyScalar(0.5); H.ease(H.v(o.x - 1, o.y + 3, o.z + 4), mid, 0.3); }
  if (i === 0 || [0, 15, 30, 42, 50, 60, 80, 100, 120].includes(k) || [0, 10, 20, 25, 40, 60].includes(j)) {
    const d = A.pos.clone().sub(B.pos); return { i, k, j, ...(i === 0 ? { clear: +Math.min(...w.stars.map(st => st.c.distanceTo(o) - (st.h ? Math.max(st.h.x, st.h.y, st.h.z) : st.s || 0))).toFixed(1) } : {}), d: +d.length().toFixed(2), grip: B.hold === A ? `${B.id} holds ${A.id}` : B.hold ? `${B.id} holds ${B.hold.id}` : 'none',
      line: deg(d), Blook: deg(B.fwd), Alook: deg(A.fwd), Bbody: body(B), Abody: body(A), A: H.ice(A), B: H.ice(B), Astag: A.staggerT > w.time, Bstag: B.staggerT > w.time }; } };
const gripAs = view => new Function('b', 'H', `H.view = ${JSON.stringify(view)}; return (${gripInit})(b, H);`);
const grip = (advert, view, fp) => ({ id: 'grip-' + view, advert, title: 'A grip', mode: 'tdm', map: 'steel', tick: 60, seconds: 4.4, fp, init: gripAs(view), frame: gripFrame });
const FILM = [grip('grip', 'side', false), grip('gripheld', 'held', true), grip('gripholder', 'holder', true)];

// the advert's scenes, by the names tools/advert/film.cjs knows them by
export const ADVERT = Object.fromEntries([...SITUATIONS, ...FILM].filter(s => s.advert).map(s => [s.advert, s]));
