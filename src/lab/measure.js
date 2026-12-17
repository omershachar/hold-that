// What a recording says about how the bots think: the same numbers for the Bot Lab's page and for tools/bot-report.mjs. Each side on its own. No DOM
import { F, I, OUT, AWAY, BLOCK } from './record.js';

const mid = a => (a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : NaN), avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
export const CROWD = 3; // this many on one enemy is enough: anyone more is wasted aim
export const OPENING = 2; // a squad's opening is its first stars, this many

// one side of one recording, from second `from` to second `to`
export function measureSide(rec, side, from = 0, to = Infinity) {
  const ids = rec.who.map((x, i) => (x.side === side ? i : -1)).filter(i => i >= 0), step = Math.round(1 / rec.every);
  const onOne = [], near = [], foe = [], why = new Map(), stars = new Map(), width = []; let aim = 0, wasted = 0, idle = 0, alive = 0, starN = 0, hidden = 0;
  for (let k = step; k < rec.frames; k += step) { const t = k * rec.every; if (t < from || t > to) continue;
    const f = rec.f[k], it = rec.i[k], p = rec.f[k - step], on = ids.filter(s => !(it[s * I] & (OUT | AWAY))); if (!on.length) continue;
    const foes = []; for (let s = 0; s < rec.n; s++) if (rec.who[s].side !== side && !(it[s * I] & (OUT | AWAY))) foes.push(s);
    const c = new Map(); let n = 0, mx = 0, my = 0;
    for (const s of on) { const x = f[s * F], y = f[s * F + 1], z = f[s * F + 2], tg = it[s * I + 1]; alive++; mx += x; my += y;
      if (tg >= 0) { c.set(tg, (c.get(tg) || 0) + 1); n++; }
      const v = Math.hypot(x - p[s * F], y - p[s * F + 1], z - p[s * F + 2]); if (tg < 0 && v < 1 && !(it[s * I] & BLOCK)) idle++;
      const wy = it[s * I + 2]; why.set(wy, (why.get(wy) || 0) + 1);
      const st = it[s * I + 4]; if (st >= 0) { stars.set(st, (stars.get(st) || 0) + 1); starN++; }
      let d = Infinity; for (const o of on) if (o !== s) d = Math.min(d, Math.hypot(x - f[o * F], y - f[o * F + 1], z - f[o * F + 2])); if (d < Infinity) near.push(d);
      let e = Infinity; for (const o of foes) e = Math.min(e, Math.hypot(x - f[o * F], y - f[o * F + 1], z - f[o * F + 2])); if (e < Infinity) foe.push(e); }
    mx /= on.length; my /= on.length; if (on.length >= 3) width.push(Math.sqrt(avg(on.map(s => (f[s * F] - mx) ** 2 + (f[s * F + 1] - my) ** 2))));
    if (n >= 3 && foes.length >= 3) onOne.push(Math.max(...c.values()) / n); // (with one or two enemies left there is nobody else to aim at)
    if (foes.length >= 3) { aim += n; for (const x of c.values()) wasted += Math.max(0, x - CROWD); } }
  let h = 0; for (const x of stars.values()) h -= (x / starN) * Math.log(x / starN);
  const shots = rec.shots.filter(s => s.t >= from && s.t <= to && rec.who[s.by]?.side === side), hits = shots.filter(s => s.hit >= 0 && rec.who[s.hit]?.side !== side).length;
  const last = rec.i[rec.frames - 1]; let odd = 0, pushes = 0, looks = 0, noWay = 0; for (const s of ids) { const a = rec.w.soldiers[s].ai; odd += last[s * I + 5]; pushes += rec.w.soldiers[s].pushes; looks += a.looks || 0; noWay += a.noWay || 0; }
  return { onOne: avg(onOne), wasted: aim ? wasted / aim : NaN, idle: alive ? idle / alive : NaN, near: mid(near), foe: mid(foe), width: avg(width), stars: starN ? Math.exp(h) : 0, chance: pushes ? odd / pushes : 0, noWay: looks ? noWay / looks : 0, pushes,
    shots: shots.length, hits, outs: rec.outs.filter(o => rec.who[o.id].side !== side && o.t >= from && o.t <= to).length, why: [...why].sort((a, b) => b[1] - a[1]).map(([c, n]) => [c, n / alive]) };
}
// the first stars each squad of an army was sent to: [squad] -> '12>7'
export function openings(rec, army) {
  const out = {}; const A = rec.armies[army]; if (!A || A.arena) return out;
  for (const o of rec.orders) o[army].toons.forEach(([st], t) => { if (!A.toons[t].length) return; const l = out[t] || (out[t] = []); if (st >= 0 && l.length < OPENING && l.at(-1) !== st) l.push(st); });
  for (const t in out) out[t] = out[t].join('>'); return out;
}
// many battles of one setup. Openings: of all the battles, how many different ones each squad had, the average squad (1 = always the same)
export function measureMany(recs) {
  const sides = [0, 1].map(side => { const m = recs.map(r => measureSide(r, side)), o = { }; for (const k of ['onOne', 'wasted', 'idle', 'near', 'foe', 'width', 'stars', 'chance', 'noWay', 'shots', 'hits', 'outs']) o[k] = avg(m.map(x => x[k]).filter(Number.isFinite));
    const why = new Map(); for (const x of m) for (const [c, n] of x.why) why.set(c, (why.get(c) || 0) + n / m.length); o.why = [...why].sort((a, b) => b[1] - a[1]);
    const ai = recs[0].armies.map((a, i) => (a.side === side ? i : -1)).filter(i => i >= 0), per = []; for (const i of ai) { const all = recs.map(r => openings(r, i)); for (const t of Object.keys(all[0])) per.push(new Set(all.map(x => x[t])).size); }
    o.openings = per.length ? avg(per) : NaN; return o; });
  const win = [0, 0, 0]; const lead = []; for (const r of recs) { const s = r.score.at(-1) || lastStanding(r); win[s[0] === s[1] ? 2 : s[0] > s[1] ? 0 : 1]++; lead.push(Math.abs(s[0] - s[1]) / Math.max(1, s[0] + s[1])); }
  return { battles: recs.length, secs: avg(recs.map(r => r.time)), win, lopsided: avg(lead), sides };
}
const lastStanding = r => { const it = r.i[r.frames - 1], c = [0, 0]; for (let s = 0; s < r.n; s++) if (!(it[s * I] & (OUT | AWAY))) c[r.who[s].side]++; return c; };

// the rows of every report: key, name, how to write it, and what it means
export const ROWS = [
  ['onOne', 'Aim on one enemy', 'pc', 'Of everyone aiming, the share on the most aimed at enemy'],
  ['wasted', 'Wasted aim', 'pc', `The share aiming at an enemy that ${CROWD} teammates already aim at`],
  ['idle', 'Idle', 'pc', 'Time standing still with nothing to shoot at'],
  ['stars', 'Stars in use', 'n1', 'How many stars the side really uses, evened out'],
  ['near', 'Nearest teammate', 'm', 'Metres, the middle value'],
  ['width', 'Width of the side', 'm', 'How far they spread across the room, in metres'],
  ['foe', 'Nearest enemy', 'm', 'Metres, the middle value'],
  ['chance', 'Jumps by chance', 'pc1', 'Pushes in a random direction, of all pushes'],
  ['noWay', 'Found no way', 'pc1', 'Of all looks for a way round a star, those that found none and steered at random'],
  ['openings', 'Different openings', 'n1', 'Over all battles, the average squad. 1 means always the same'],
  ['shots', 'Shots', 'n0', 'A battle'],
  ['hits', 'Hits', 'n0', 'A battle'],
];
export const show = (v, kind) => (!Number.isFinite(v) ? '-' : kind === 'pc' ? Math.round(100 * v) + ' %' : kind === 'pc1' ? (100 * v).toFixed(1) + ' %' : kind === 'm' ? v.toFixed(0) + ' m' : kind === 'n1' ? v.toFixed(1) : v.toFixed(0));
