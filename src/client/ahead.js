// Your own doings with no wait for the line. The battle is stepped by the other side's word (the server's, tick by tick), so what you do comes back to you as late as the line is. So the page keeps two worlds.
// The sure one is stepped only by that word and never written to: it is the one that is hashed. The shown one is ahead of it by the commands of yours that are on their way: it is stepped the moment you do something, with the others going on as they last were.
// When the word comes and is what was supposed, nothing happens: the shown world was right. When it is not (the others did something else, or a command of yours fell on another tick), the shown world is made from the sure one again (src/sim/copy.js) and your commands on their way are stepped once more, in one go. What that moves is not seen to jump: each is drawn where he was and glides to where he is (slip).
// What happened is heard once: what the shown world has told already is not told again when the sure one says it, or a second going over does; and what it had not supposed (the other's shot) is told as soon as it is known.
// No DOM in here: test/ahead.test.mjs runs it against a server of its own, late and uneven.
import { copyWorld, twins, lendWays, EDGES, step, setCommand, drainEvents, stateHash, emptyCommand } from '../sim/index.js';

export const AHEAD = { most: 30, same: 12, look: 30, far: 3, fade: 0.08, budget: 2 }; // most: ticks it goes ahead, then it stands. same: ticks apart at which a thing told twice is still the same thing. look: every so many ticks the two are compared. far: metres, beyond it he is simply there. fade: seconds. budget: ms a picture may take on average for what the others did
const TOLD = ['type', 'id', 'by', 'a', 'b', 'from', 'part', 'weapon', 'act', 'what', 'hit', 'kind', 'text', 'pilot', 'op', 'add'], sign = e => { let s = ''; for (const k of TOLD) { const v = e[k]; s += typeof v === 'object' ? '|' : '|' + v; } return s; };
const J = JSON.stringify, none = emptyCommand();
// what somebody is supposed to go on doing: what he holds, and nothing pressed
const on = c => { const o = { ...c }; for (const k of EDGES) o[k] = none[k]; return o; };
// what the shown world is given of it: a number of a rule's table is one for every world of this page, so it is changed by the sure one alone, when the word comes
const TABLE = o => !!o && o.op === 'rule' && !/^(bots|world)\./.test(o.key), mild = c => Array.isArray(c.sbx) && c.sbx.some(TABLE) ? { ...c, sbx: c.sbx.filter(o => !TABLE(o)) } : c;
// what you do while you are not at it (a menu is open)
export const idle = c => ({ ...on(c), move: [0, 0], grab: false, fire: false, tuck: false, sprint: false, guard: false, reload: false, line: 0, charge: 0 });

// sure, shown: the two worlds. seat: yours. go(commands): steps the shown one as the page steps its world, and calls told() before its events are played. play(events): these happened, now. mark(world): where everybody stands is kept, for the picture between two ticks. own: names of the page's on a soldier. n: the last number a command of yours was given before
export function makeAhead({ n = 0, sure, shown, seat, go, play = () => { }, mark = () => { }, own, now = () => performance.now() }) {
  const A = { sure, shown, way: [], n, mends: 0, own: 0, drift: 0, cost: 0, since: 0, wrong: false, others: false }, T = twins(sure, shown); let last = sure.pilots.map(p => emptyCommand()), heard = [], late = [], news = [], sums = new Map(); const was = new Map(), lent = { ways: null };
  const lend = () => lendWays(sure, shown, lent); lend();
  const all = c => last.map((l, i) => i === seat ? c : on(l)), key = cs => cs.map(c => J(c));
  // events of the shown world as it goes: kept, to know them again
  // (and what the sure one has said that it had not supposed is told at the next mending: if it comes upon the same by itself before that, it keeps it)
  A.told = () => { shown.events = shown.events.filter(e => !knew(e, shown.tick, late)); for (const e of shown.events) heard.push({ s: sign(e), t: shown.tick }); };
  const knew = (e, t, L) => { const s = sign(e); let best = -1; for (let i = 0; i < L.length; i++) if (L[i].s === s && Math.abs(L[i].t - t) <= AHEAD.same && (best < 0 || Math.abs(L[i].t - t) < Math.abs(L[best].t - t))) best = i; return best < 0 ? null : L.splice(best, 1)[0]; };
  const suppose = cs => { was.set(shown.tick, key(cs)); };
  Object.defineProperty(A, 'full', { get: () => A.way.length >= AHEAD.most });
  // you do this now. Returns its number, to be sent with it, or 0: too much is on its way already
  A.mine = c => { if (A.full) return 0; const cs = all(c), n = ++A.n; A.way.push({ n, c }); suppose(cs); go(cs.map(mild)); if (shown.tick % AHEAD.look === 0) sums.set(shown.tick, stateHash(shown)); return n; };
  // the word for one tick: everybody's commands, and the number of the last of yours that is in it
  A.word = (cs, n) => {
    const t = sure.tick, w = was.get(t), k = key(cs); was.delete(t); if (!w || w[seat] !== k[seat]) A.wrong = true; else if (k.some((c, i) => c !== w[i])) A.others = true;
    cs.forEach((c, i) => setCommand(sure, i, c)); last = cs; step(sure); while (A.way.length && A.way[0].n <= n) A.way.shift();
    for (const e of drainEvents(sure)) if (!knew(e, sure.tick, heard)) { news.push(e); late.push({ s: sign(e), t: sure.tick }); } if (news.length) A.others = true;
    const h = sums.get(sure.tick); if (h !== undefined) { sums.delete(sure.tick); if (!A.wrong && !A.others && h !== stateHash(sure)) { A.drift++; A.wrong = true; } }
    if (shown.tick !== sure.tick + A.way.length) A.wrong = true;
  };
  // once a picture, when all that has come is taken: the shown world put right, if it is wrong
  A.mend = () => {
    A.since++; if (!A.wrong && (!A.others || A.since < A.cost / AHEAD.budget)) return false; const t0 = now(), from = shown.soldiers.map(s => s.pos.clone()); A.since = 0; A.mends++; A.wrong ? A.own++ : 0; A.wrong = A.others = false;
    sums.clear(); was.clear(); copyWorld(sure, shown, T, own); lend(); if (!A.way.length) mark(shown); const L = heard.slice();
    A.way.forEach(({ c }, i) => { const cs = all(c); suppose(cs); cs.forEach((q, p) => setCommand(shown, p, mild(q))); if (i === A.way.length - 1) mark(shown); step(shown); for (const e of drainEvents(shown)) { const k = knew(e, shown.tick, L); if (k) k.t = shown.tick; /* (a press that waits is told of a tick later each time) */ else { news.push(e); heard.push({ s: sign(e), t: shown.tick }); } } });
    late = []; heard = heard.filter(e => e.t >= sure.tick - AHEAD.same);
    shown.soldiers.forEach((s, i) => { const f = from[i]; if (!f) return; if (s.slip) f.add(s.slip); f.sub(s.pos); const d = f.lengthSq(); if (d < 1e-8 || d > AHEAD.far * AHEAD.far) s.slip = null; else s.slip = f; });
    const said = news.filter(e => e.t > sure.time - 1); news = []; /* (of the minutes nobody looked, only the end) */ A.cost += (now() - t0 - A.cost) * 0.2; if (said.length) play(said); return true;
  };
  return A;
}
// the slip of everybody, a picture on
export function slipOn(world, dt) { const k = Math.exp(-dt / AHEAD.fade); for (const s of world.soldiers) if (s.slip) { s.slip.multiplyScalar(k); if (s.slip.lengthSq() < 1e-7) s.slip = null; } }
