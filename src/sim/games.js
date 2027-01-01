/* Games that begin where you are: a map has spots (rooftops.js ROOFS.spots), and in a world made with `games: true` men wait at each. Step into the ring there and there is a short count, then you fight, first to `to`; then you are free to go again, there or at another.
   A duel is one man against you, the other side's first soldier; for teams your own men wait there too. One game is on at a time and the score is the world's own. Nobody can be hurt but the men of the game that is on, and nobody by his own side. Leave the roof for a few seconds and it is over; a man off its edge is a point for the others. Capture the Flag has the whole city for its field: nobody is ever off it, and the flags are the rules' own (modes.js, W.flags), standing on their towers from the start. Only this file says where they come back (modes.respawn asks gameHome).
   With two players in the world a duel is for the one who walked in (G.who), and the other just stays in the city: he can hurt nobody in it and nobody hurts him. For teams and the flag whoever steps on the roof while it is on is in it too, on the same side. A game ends when nobody is left in it */
import { V3, R } from './constants.js';
import { W, emit } from './ctx.js';
import { ROOFS } from './rooftops.js';
import { OPEN } from './opencity.js';
import { thaw, newFlag, resetFlags, dropFlag } from './modes.js';
import { wayTo } from './ways.js';
import { getOut } from './car.js';
import { standUp } from './seat.js';
import { isActive } from './combat.js';
import { makeSoldier } from './world.js';
import { issueLoadout } from './weapons.js';

// count: seconds before the first blow. over: seconds the result stands before they wait again. off: seconds away from the roof that end it. back: seconds until one who is out is back. fall: metres under the roof at which he is off it. out: metres past its edge that are away from it, near: within which a fall is a fall from it
export const GAMES = { count: 2, over: 4, off: 5, back: 2, fall: 3, out: 6, near: 14 };
const SPOTS = { rooftops: ROOFS.spots, opencity: OPEN.spots }, _d = V3();
const FIELD = 128; // (squares: the flags are as far from each other as the Rooftops are wide)
export const gamesOn = map => Object.hasOwn(SPOTS, map);

// w.games: spots: every one of the map. spot: the one whose game is on, or was last. phase: 'wait', 'count', 'fight', 'over'. t: when it began. foe: the duel's man. ready: by spot, you have been out of its ring since the last one. offT: seconds you have been away. n: points so far
// who: the player whose game it is (the first there is, until one begins). each: with several players, a row a pilot: { in: he is in the game, ready, offT: his own }; null for one alone
// A soldier of a game has gamer: { spot (its row), k (his place in his side) }
export function startGames(w) {
  const spots = SPOTS[w.map], armies = [0, 1].map(side => w.armies.find(a => a.side === side)), one = armies[1].soldiers[0]; if (!one) return;
  w.games = { spots, spot: spots[0], phase: 'wait', t: 0, foe: one.id, ready: spots.map(() => true), offT: 0, n: 0, who: 0, each: null }; one.gamer = { spot: spots[0], k: 0 }; stand(one, spots[0].marks[1]);
  for (const S of spots) if (S.sides) for (const side of [0, 1]) for (let k = side ? 0 : 1; k < S.men; k++) { // (the first of yours is you)
    const a = armies[side], s = makeSoldier(w, a, 0, a.soldiers.length); issueLoadout(s, w); a.soldiers.push(s); a.toons[0].push(s); w.soldiers.push(s); s.gamer = { spot: S, k }; stand(s, S.sides[side][k], S);
  }
  const F = spots.find(S => S.kind === 'ctf'); if (F) w.flags = F.homes.map((H, side) => newFlag(side, V3(H.at[0], H.at[1] - R + 0.92, H.at[2])));
  w.enemyCache.clear();
}
function stand(s, [x, z], S = s.gamer.spot) { if (s.drives) getOut(W, s); if (s.sits != null) standUp(s); s.pos.set(S.at[0] + x, S.at[1] + 0.02, S.at[2] + z); s.vel.set(0, 0, 0); s.contact = null; s.grab = true; }
// the roof a man of a game waits on: the game's, or his side's own
export const homeOf = s => { const S = s.gamer.spot; return S.homes ? S.homes[s.army.side] : S; };
// is Capture the Flag being played? Its field is the city: nobody is off it. (In a floating room the flags are always in play)
export const flagsOn = w => !w.games || w.games.spot.kind === 'ctf' && w.games.phase === 'fight';
const wide = G => G.spot.kind === 'ctf';
const away = (s, S, more = 0) => Math.abs(s.pos.x - S.at[0]) > S.half[0] + more || Math.abs(s.pos.z - S.at[2]) > S.half[1] + more;
const fell = (s, S) => s.pos.y < S.at[1] - GAMES.fall;
export const onSpot = (s, S) => !away(s, S) && Math.abs(s.pos.y - S.at[1]) < 2.5;
const inRing = (s, S) => { if (s.drives) return false; _d.set(s.pos.x - S.at[0], 0, s.pos.z - S.at[2]); return _d.lengthSq() < S.ring * S.ring && Math.abs(s.pos.y - S.at[1]) < 1.5; };
// the player a game is about. With several: whose game it is, or for a man who only waits (s), the nearest to him
const there = p => p && p.soldier && !p.soldier.gone;
export function gamePlayer(w, s = null) {
  const G = w.games; if (G && G.each) { const p = w.pilots[G.who]; if (G.phase !== 'wait' && there(p) && (!s || inGame(s))) return p.soldier; if (s) { let best = null, bd = Infinity; for (const q of w.pilots) if (there(q)) { const d = q.soldier.pos.distanceToSquared(s.pos); if (d < bd) { bd = d; best = q.soldier; } } return best; } }
  const p = w.pilots.find(there); return p ? p.soldier : null;
}
// the mark a man of a game goes back to: a duel's man the far one, a team's his own
export const markOf = s => { const S = s.gamer.spot; return S.sides ? S.sides[s.army.side][s.gamer.k] : S.marks[1]; };
// a player's own among his team: the first, and for the second player one between the first two
const ownMark = (s, S) => { const M = S.sides[s.army.side]; return W.games.each && s.pilot ? [(M[0][0] + M[1][0]) / 2, (M[0][1] + M[1][1]) / 2] : M[0]; };
// is this one in the game that is on?
export const inGame = s => W.games.phase !== 'wait' && (s.pilot != null ? !W.games.each || W.games.each[s.pilot].in : !!s.gamer && s.gamer.spot === W.games.spot);
// nobody is hurt but in a fight, and not by his own side (combat.freezePart). A policeman is in no game: a player can hit him at any time, and nobody else does
export const spared = (s, by) => s.cop || s.inmate ? !!by && by.pilot == null : W.games.phase !== 'fight' || !inGame(s) || !!by && (by !== s && by.army.side === s.army.side || by.pilot != null && !inGame(by));
// where one of them comes back in a game: in a duel the mark farther from the other, in a team his own. False: not in a game
export function gameHome(s) {
  const G = W.games; if (!G || s.pilot == null && !s.gamer) return false; if (!s.gamer && (G.phase === 'wait' || !inGame(s))) return false; const S = s.gamer ? s.gamer.spot : G.spot;
  if (S.sides) { stand(s, s.gamer ? S.sides[s.army.side][s.gamer.k] : ownMark(s, S), S); return true; }
  const o = s.gamer ? gamePlayer(W) : W.soldiers[G.foe], far = k => { const [x, z] = S.marks[k], dx = o ? o.pos.x - S.at[0] - x : k, dz = o ? o.pos.z - S.at[2] - z : 0; return dx * dx + dz * dz; };
  stand(s, S.marks[far(0) > far(1) ? 0 : 1], S); return true;
}
function phase(G, name, what) { G.phase = name; G.t = W.time; G.offT = 0; if (G.each) for (const E of G.each) { E.offT = 0; if (name === 'wait') E.in = false; } if (wide(G)) resetFlags(); if (what) emit('game', { what, spot: G.spot.id, men: G.spot.men, score: [...W.score], to: G.spot.to }); }
const back = s => { thaw(s); s.vel.set(0, 0, 0); s.contact = null; gameHome(s); };

const backAt = (s, S) => { if (s.outT == null) return s.respawnAt; return s.outT + (S.back || GAMES.back); };

// the ways to the flags (ways.js), for the men who run for them (mind/runner.js): to each one's home, made once, and to one that is away, made again and again
export const wayHome = side => 'home' + side, wayFlag = side => 'flag' + side;
function flagWays(G) {
  if (!W.flags) return; const T = W.ways && W.ways.to;
  for (const f of W.flags) { const F = T && T[wayHome(f.side)]; if (!F || !F.ready) { wayTo(wayHome(f.side), f.home, FIELD); return; } }
  if (flagsOn(W)) for (const f of W.flags) if (f.state !== 'home') wayTo(wayFlag(f.side), f.pos, FIELD);
}

// the police have him, or are after him: no game begins, and one that is on ends with his arrest. (Of several in a city at peace each is wanted by himself: chase.js)
const wanted = s => { const C = W.chase; return !!C && C.phase !== 'free' && (!C.men || !C.calm || C.men[s.pilot].wanted); }, taken = s => wanted(s) && W.chase.phase !== 'run' && (!W.chase.men || !W.chase.calm || W.chase.who === s.pilot);

export function gamesStep(dt) {
  const G = W.games; if (!W.pilots.some(there)) return; if (W.pilots.length > 1 && !G.each) G.each = W.pilots.map((p, i) => ({ in: false, ready: i ? G.spots.map(() => true) : G.ready, offT: 0 })); flagWays(G);
  // (every player there, and his row; of one alone the row is the game itself)
  const all = W.pilots.filter(there).map(p => p.soldier), row = s => G.each ? G.each[s.pilot] : G;
  if (G.phase === 'wait') for (const me of all) { if (wanted(me)) continue; const E = row(me);
    G.spots.forEach((S, i) => { if (G.phase !== 'wait') return; if (!inRing(me, S)) E.ready[i] = true; else if (E.ready[i] && isActive(me)) { E.ready[i] = false; G.spot = S; G.n = 0; W.score[0] = W.score[1] = 0; G.who = W.pilots.findIndex(p => p.soldier === me); if (G.each) E.in = true; phase(G, 'count', 'begin'); } });
  }
  const S = G.spot;
  // whoever waits and is off his roof is put back on it
  for (const s of W.soldiers) { if (!s.gamer || s.gone) continue; if (s.respawnAt != null) s.respawnAt = backAt(s, s.gamer.spot); if (isActive(s) && !(wide(G) && inGame(s)) && (fell(s, homeOf(s)) || away(s, homeOf(s), 1) && !inGame(s))) {
    back(s); if (G.phase === 'fight' && inGame(s)) W.score[1 - s.army.side]++; } } // (in the fight it is the others' point)
  if (G.phase === 'wait') return;
  // among teams another player who steps on the roof is one of them
  if (G.each && S.sides && G.phase !== 'over') for (const me of all) { const E = row(me); if (!E.in && isActive(me) && !me.drives && !wanted(me) && onSpot(me, S)) { E.in = true; E.offT = 0; E.ready[G.spots.indexOf(S)] = false; } }
  let men = G.each ? all.filter(s => row(s).in) : all.slice(0, 1);
  // one of them is out of it: the game is over when he was the last
  const leave = me => { men = men.filter(s => s !== me); if (!men.length) { phase(G, 'over', 'left'); return; } row(me).in = false; if (me.carry) dropFlag(me); if (W.pilots[G.who].soldier === me) G.who = W.pilots.findIndex(p => p.soldier === men[0]); };
  if (G.phase !== 'over') { if (!men.length) { phase(G, 'over', 'left'); return; } for (const me of men) if (taken(me)) leave(me); if (G.phase === 'over') return; }
  for (const me of men) if (me.respawnAt != null) me.respawnAt = backAt(me, S);
  if (G.phase === 'over') { if (W.time - G.t >= GAMES.over) { W.score[0] = W.score[1] = 0; phase(G, 'wait'); } return; }
  for (const me of men) {
    // among teams you fall as the others do: their point, and you are back. (On a rope you may be leaving, or on your way back up: then it is only the seconds that count)
    if (S.sides && !wide(G) && G.phase === 'fight' && isActive(me) && fell(me, S) && !away(me, S, GAMES.near) && !me.line && !me.line2) { back(me); W.score[1 - me.army.side]++; }
    // you went away
    const E = row(me); E.offT = !wide(G) && isActive(me) && (away(me, S, GAMES.out) || fell(me, S)) ? E.offT + dt : 0; if (E.offT > GAMES.off) leave(me);
  }
  if (G.phase === 'over') return;
  if (G.phase === 'count') { if (W.time - G.t >= GAMES.count) phase(G, 'fight', 'go'); return; }
  const [a, b] = W.score; if (a + b === G.n) return; G.n = a + b;
  if (Math.max(a, b) >= S.to && a !== b) phase(G, 'over', a > b ? 'won' : 'lost'); else emit('game', { what: 'point', spot: S.id, men: S.men, score: [a, b], to: S.to });
}
export function gamesMix(w, mix) { const G = w.games; mix(-23); mix(G.spots.indexOf(G.spot)); mix(['wait', 'count', 'fight', 'over'].indexOf(G.phase)); mix(G.t); for (const r of G.ready) mix(r ? 1 : 0); mix(G.offT); mix(G.n); if (G.each) { mix(G.who); for (const E of G.each) { mix(E.in ? 1 : 0); for (const r of E.ready) mix(r ? 1 : 0); mix(E.offT); } } if (w.flags) for (const f of w.flags) { mix(['home', 'carried', 'loose'].indexOf(f.state)); mix(f.carrier ? f.carrier.id : -1); mix(f.pos.x); mix(f.pos.y); mix(f.pos.z); } }
