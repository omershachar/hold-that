// The debrief: what a battle was, for the one who fought it, set against the battles before it. It counts from the events the rules emit (the same for a person, a bot or an agent), so
// anything that steps a world can debrief any soldier in it: the end screen does it for the player, a tool can do it for a bot. History is kept by the caller (main.js: localStorage).
// No DOM and no renderer in this file: node --test runs it (test/debrief.test.mjs).
import { weaponOf } from './lastkill.js';
import { clock } from './util.js';
import { stillTrue, BACK } from './timeback.js';
import { STEP } from '../sim/index.js';

// keep: battles of one kind remembered. least: battles before this one under which there is no "usual" to compare with. early: the share of a battle that counts as its opening
export const DEBRIEF = { keep: 30, least: 2, early: 0.2 };
const ME = () => ({ shots: 0, hits: 0, parts: { head: 0, torso: 0, arms: 0, legs: 0 }, absorbed: 0, cuts: 0, cutParts: { head: 0, torso: 0, arms: 0, legs: 0 }, throws: 0, thrown: 0, kills: [], outs: [], hurt: 0 });

// the tally of one battle: a row of counts for every soldier who did or met anything, by soldier id. side(id): a soldier's side, so a hit on your own side counts for nothing
export function makeTally() { return { by: new Map(), mine: new Set(), time: 0, log: [] }; }
const row = (T, id) => { let r = T.by.get(id); if (!r) T.by.set(id, r = ME()); return r; };
// a list entry put back: the last one that is the same as `want` in every field it names
const unpush = (list, want) => { for (let i = list.length - 1; i >= 0; i--) if (Object.keys(want).every(k => list[i][k] === want[k])) { list.splice(i, 1); return; } };
// one batch of events as the page drains them, at battle time t and tick `tick`. me: the soldier the player is in now (a pilot can take over another suit: every one of them is his)
// What is done while he is in a suit is his, in row 'me' as well: not what the same suit did as a bot before he took it over.
// The batches of the last seconds are kept (the seconds a ghost may run back through), so forget() can take one back. k: +1 counts a batch, -1 takes it away
export function tally(T, events, t, side, me = -1, tick = null, k = 1) {
  if (k > 0) { if (me >= 0) T.mine.add(me); T.time = t; if (tick != null) { T.log.push({ tick, events, t, me }); const old = tick - Math.round((BACK.keep + 8) / STEP); let n = 0; while (n < T.log.length && T.log[n].tick < old) n++; if (n) T.log.splice(0, n); } }
  const foe = (a, b) => a >= 0 && b >= 0 && a !== b && side(a) !== side(b), to = (id, f) => { f(row(T, id)); if (id === me && me >= 0) f(row(T, 'me')); };
  for (const e of events) {
    if (e.type === 'shot') { const on = foe(e.id, e.hit); to(e.id, r => { r.shots += k; if (on) { if (e.absorbed) r.absorbed += k; else { r.hits += k; if (r.parts[e.part] != null) r.parts[e.part] += k; } } }); if (on && !e.absorbed) to(e.hit, r => { r.hurt += k; }); }
    else if (e.type === 'cut' && !e.claw) { if (foe(e.by, e.id)) { to(e.by, r => { r.cuts += k; if (r.cutParts[e.part] != null) r.cutParts[e.part] += k; }); to(e.id, r => { r.hurt += k; }); } }
    else if (e.type === 'throw') to(e.id, r => { r.throws += k; });
    else if (e.type === 'bladehit') { if (foe(e.by, e.id)) { to(e.by, r => { r.thrown += k; }); to(e.id, r => { r.hurt += k; }); } }
    else if (e.type === 'out') {
      const w = weaponOf(events, e.id), by = e.by >= 0 && e.by !== e.id ? e.by : -1;
      to(e.id, r => { if (k > 0) r.outs.push({ t, by, weapon: w }); else unpush(r.outs, { t, by, weapon: w }); });
      if (by >= 0 && foe(by, e.id)) to(by, r => { if (k > 0) r.kills.push({ t, on: e.id, weapon: w }); else unpush(r.kills, { t, on: e.id, weapon: w }); });
    }
  }
}
// time ran back and he stops at `tick`: what was counted after it is taken away, by the rule the feed keeps its lines by (timeback.js's stillTrue: a line written after the tick is gone). Newest batch first
export function forget(T, tick, side) {
  const keep = stillTrue(T.log, tick); if (keep.length === T.log.length) return;
  for (let i = T.log.length - 1; i >= 0; i--) { const b = T.log[i]; if (!keep.includes(b)) tally(T, b.events, b.t, side, b.me, null, -1); }
  T.log = keep; T.time = keep.length ? keep[keep.length - 1].t : 0;
}

// one soldier's battle (or the player's, all his suits together) in a few numbers. ids: the soldiers; time: the battle's length in seconds; result: 'win', 'draw', 'loss'
export function summarize(T, ids, time, result = null) {
  const s = ME(); for (const id of ids) { const r = T.by.get(id); if (!r) continue; for (const k of ['shots', 'hits', 'absorbed', 'cuts', 'throws', 'thrown', 'hurt']) s[k] += r[k]; for (const p in s.parts) { s.parts[p] += r.parts[p]; s.cutParts[p] += r.cutParts[p]; } s.kills.push(...r.kills); s.outs.push(...r.outs); }
  s.kills.sort((a, b) => a.t - b.t); s.outs.sort((a, b) => a.t - b.t);
  // the longest run of freezes with no out of your own between them
  let run = 0, best = 0; for (const m of [...s.kills.map(k => ({ t: k.t, k: 1 })), ...s.outs.map(o => ({ t: o.t, k: 0 }))].sort((a, b) => a.t - b.t || a.k - b.k)) { run = m.k ? run + 1 : 0; best = Math.max(best, run); }
  const weapons = {}; for (const k of s.kills) if (k.weapon) weapons[k.weapon] = (weapons[k.weapon] || 0) + 1;
  // (acc: a shot a shield stopped still hit him, as the game's own count has it)
  return { time: Math.round(time), result, shots: s.shots, hits: s.hits, acc: s.shots ? (s.hits + s.absorbed) / s.shots : null, head: s.parts.head + s.cutParts.head, headRate: s.hits + s.cuts ? (s.parts.head + s.cutParts.head) / (s.hits + s.cuts) : null,
    limbs: s.parts.arms + s.parts.legs + s.cutParts.arms + s.cutParts.legs, absorbed: s.absorbed, knife: s.cuts, throws: s.throws, thrown: s.thrown, kills: s.kills.length, outs: s.outs.length,
    killAt: s.kills.map(k => Math.round(k.t * 10) / 10), outAt: s.outs.map(o => Math.round(o.t * 10) / 10), outBy: s.outs.map(o => o.weapon), killBy: s.kills.map(k => k.weapon), streak: best, weapons, perMin: time > 0 ? s.kills.length / (time / 60) : 0 };
}

// the battles before this one, of the same kind: the usual (the mean of each number that was there to count) and the best
export function standing(past) {
  const avg = k => { const v = past.map(p => p[k]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }, max = k => past.reduce((m, p) => p[k] != null && (m == null || p[k] > m) ? p[k] : m, null);
  const keys = ['acc', 'headRate', 'kills', 'outs', 'knife', 'perMin', 'streak', 'head'];
  return { n: past.length, avg: Object.fromEntries(keys.map(k => [k, avg(k)])), best: Object.fromEntries(keys.map(k => [k, max(k)])), wins: past.filter(p => p.result === 'win').length };
}
// what is remembered of one battle (summarize's, as it is: small numbers and short lists), newest last, the oldest let go past DEBRIEF.keep
export const remember = (past, now) => [...past, { ...now, at: Date.now() }].slice(-DEBRIEF.keep);

const times = n => n === 0 ? 'not once' : n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`, pct = x => `${Math.round(x * 100)}%`;
/* The read of it: a few lines, the strongest first, each { tone: 'good' | 'bad' | 'note', text }. It says what went well and what to work on, against the player's own usual where
   there is one, and against the rules where there is not (a head or a body freezes, an arm or a leg only slows). ctx: { blade (the blade was carried), gun, grav (a room with gravity) } */
export function insights(now, st, ctx = {}, most = 3) {
  const out = [], add = (tone, weight, text) => out.push({ tone, weight, text }), has = st && st.n >= DEBRIEF.least, A = has ? st.avg : {}, B = st ? st.best : {}, word = ctx.grav ? 'down' : 'frozen';
  const first = has ? null : st && st.n ? 'One more battle of this kind and there is a usual to compare with.' : 'The first battle of this kind on record. The next one gets compared to it.';
  // personal bests, where there is a past to beat
  if (st && st.n) {
    if (now.kills > 0 && B.kills != null && now.kills > B.kills) add('good', 5, `${now.kills} ${ctx.grav ? 'put down' : 'frozen'}: your most in this kind of battle.`);
    if (now.acc != null && now.shots >= 10 && B.acc != null && now.acc > B.acc) add('good', 4.5, `${pct(now.acc)} of shots hit: your best yet.`);
    if (now.streak >= 3 && B.streak != null && now.streak > B.streak) add('good', 4, `${now.streak} in a row without going ${word} yourself: your longest run.`);
  }
  if (has) {
    if (now.acc != null && now.shots >= 8 && A.acc != null) { const d = now.acc - A.acc; if (Math.abs(d) >= 0.06) add(d > 0 ? 'good' : 'bad', 2 + Math.abs(d) * 20, d > 0 ? `Accuracy ${pct(now.acc)}, up from your usual ${pct(A.acc)}.` : `Accuracy ${pct(now.acc)}, under your usual ${pct(A.acc)}. Fewer shots from far, more from close.`); }
    if (A.outs != null && Math.abs(now.outs - A.outs) >= 1) add(now.outs < A.outs ? 'good' : 'bad', 2 + Math.abs(now.outs - A.outs), now.outs < A.outs ? `${ctx.grav ? 'Down' : 'Out'} ${times(now.outs)}, fewer than your usual ${A.outs.toFixed(1)}.` : `${ctx.grav ? 'Down' : 'Out'} ${times(now.outs)}, against a usual ${A.outs.toFixed(1)}. Stay in cover longer.`);
    if (A.kills != null && Math.abs(now.kills - A.kills) >= 1.5 && !(B.kills != null && now.kills > B.kills)) add(now.kills > A.kills ? 'good' : 'bad', 1.5 + Math.abs(now.kills - A.kills) / 2, now.kills > A.kills ? `${now.kills} ${word}, above your usual ${A.kills.toFixed(1)}.` : `${now.kills} ${word}, below your usual ${A.kills.toFixed(1)}.`);
  }
  // against the rules, whatever the past
  const landed = now.hits + now.knife;
  if (!ctx.grav && landed >= 5 && now.limbs / landed >= 0.5) add('bad', 3.2, `${pct(now.limbs / landed)} of your hits were arms and legs. Those only slow a man: the head and the body freeze him.`);
  if (now.head >= 3) add('good', 2.6 + now.head / 4, `${now.head} hits to the head.`);
  if (ctx.blade && now.knife >= 3) add('good', 2.4 + now.knife / 4, `${now.knife} blade hits. The close work is yours.`);
  else if (ctx.blade && ctx.gun !== false && now.knife === 0 && now.time >= 60 && now.kills < 3) add('note', 1.4, 'The blade never came out. Close in and it ends things faster than the gun.');
  if (now.outAt.length && now.time >= 60 && now.outAt[0] < now.time * DEBRIEF.early) add('bad', 2.2, `${ctx.grav ? 'Down' : 'Out'} at ${clock(now.outAt[0])}, early. The opening seconds cost you.`);
  if (now.killAt.length >= 3 && now.time >= 90) { const late = now.killAt.filter(t => t > now.time / 2).length / now.killAt.length; const yours = ctx.grav ? 'Most of your takedowns' : 'Most of your freezes'; if (late >= 0.75) add('note', 1.6, `${yours} came late. You warm up slowly.`); else if (late <= 0.25) add('note', 1.6, `${yours} came early, then it dried up.`); }
  if (now.shots >= 15 && now.acc != null && now.acc < 0.15 && !has) add('bad', 2.4, `${pct(now.acc)} of ${now.shots} shots hit. Get closer before you fire.`);
  if (now.absorbed >= 4) add('note', 1.2, `${now.absorbed} shots stopped by shields. Go round them.`);
  out.sort((a, b) => b.weight - a.weight);
  // the strongest few, with at least one good line and one to work on when there are both
  const pick = out.slice(0, most), g = out.find(x => x.tone === 'good'), b = out.find(x => x.tone === 'bad');
  if (g && !pick.includes(g)) pick[pick.length - 1] = g; if (b && !pick.includes(b) && pick.length >= 2) pick[pick.length - (pick[pick.length - 1] === g ? 2 : 1)] = b;
  const lines = pick.map(({ tone, text }) => ({ tone, text })); if (first && lines.length < most) lines.push({ tone: 'note', text: first });
  return lines.length ? lines : [{ tone: 'note', text: now.shots ? 'A quiet battle. Nothing to say about it either way.' : 'A quiet battle. Not a shot fired.' }];
}

// the numbers the end screen shows, each against the usual: [{ id, value (shown), now (number), usual (number or null), better ('up' | 'down': which way is good) }]
export function tiles(now, st, ctx = {}) {
  const A = st && st.n >= DEBRIEF.least ? st.avg : {}, t = (id, value, n, usual, better = 'up') => ({ id, value, now: n, usual: usual ?? null, better });
  return [t('kills', String(now.kills), now.kills, A.kills), t('outs', String(now.outs), now.outs, A.outs, 'down'), t('acc', now.acc == null ? '–' : pct(now.acc), now.acc, A.acc),
    t('head', String(now.head), now.head, A.head), ...(ctx.blade ? [t('knife', String(now.knife), now.knife, A.knife)] : [])];
}
