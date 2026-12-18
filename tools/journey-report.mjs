#!/usr/bin/env node
// The first minute, read from the folder of play moments (server/journey.mjs): for each day and in all, how many visits, and how many got as far as a first input,
// a first move, a first freeze (within 90 s of the first match beginning), a second match; how many installs came on 2+ and 3+ different days; desk against phone.
//   node tools/journey-report.mjs <folder> [--days N] [--json]
// A visit counts on the day its first moment was written. "Of all visits" is the denominator everywhere, so a visit that never began a match counts against the freeze.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const FILE = /^journey-(\d{4}-\d{2}-\d{2})\.jsonl$/, FREEZE_SECS = 90;
const pct = (n, d) => d ? Math.round(n / d * 1000) / 10 : 0;

export function readMoments(dir, days = 0) {
  let names = fs.readdirSync(dir).filter(f => FILE.test(f)).sort(); if (days > 0) names = names.slice(-days);
  const out = []; for (const f of names) for (const line of fs.readFileSync(path.join(dir, f), 'utf8').split('\n')) { if (!line) continue; try { out.push(JSON.parse(line)); } catch { } }
  return out;
}

export function report(dir, { days = 0 } = {}) {
  const visits = new Map(); // sid -> what that visit did
  for (const m of readMoments(dir, days)) {
    let v = visits.get(m.sid); if (!v) visits.set(m.sid, v = { sid: m.sid, inst: m.inst, day: m.day, layout: null, input: false, move: false, matches: 0, firstMatch: null, freezeAt: null });
    if (m.n === 'start') v.layout = m.layout; else if (m.n === 'input') v.input = true; else if (m.n === 'move') v.move = true;
    else if (m.n === 'match') { v.matches++; if (v.firstMatch === null) v.firstMatch = m.t; } else if (m.n === 'freeze') v.freezeAt = m.t;
  }
  const row = list => {
    const n = list.length, count = f => list.filter(f).length, fz = v => v.freezeAt !== null && v.firstMatch !== null && v.freezeAt - v.firstMatch <= FREEZE_SECS && v.freezeAt >= v.firstMatch;
    return { sessions: n, input: pct(count(v => v.input), n), move: pct(count(v => v.move), n), freeze90: pct(count(fz), n), second: pct(count(v => v.matches >= 2), n), desk: count(v => v.layout === 'desk'), phone: count(v => v.layout === 'phone') };
  };
  const all = [...visits.values()], byDay = new Map(); for (const v of all) (byDay.get(v.day) || byDay.set(v.day, []).get(v.day)).push(v);
  const daysOf = new Map(); for (const v of all) (daysOf.get(v.inst) || daysOf.set(v.inst, new Set()).get(v.inst)).add(v.day);
  const seen = [...daysOf.values()].map(s => s.size);
  return { days: [...byDay.keys()].sort().map(day => ({ day, ...row(byDay.get(day)) })),
    total: { ...row(all), installs: seen.length, installs2: seen.filter(n => n >= 2).length, installs3: seen.filter(n => n >= 3).length } };
}

export function format(r) {
  const line = (a, w) => a.map((x, i) => String(x).padStart(w[i])).join('  ');
  const w = [10, 8, 7, 7, 9, 8, 5, 6], out = [line(['day', 'visits', 'input%', 'move%', 'freeze90%', 'second%', 'desk', 'phone'], w), ''];
  for (const d of [...r.days, { day: 'all', ...r.total }]) out.push(line([d.day, d.sessions, d.input, d.move, d.freeze90, d.second, d.desk, d.phone], w));
  out.push('', `installs: ${r.total.installs}, seen on 2+ days: ${r.total.installs2}, on 3+ days: ${r.total.installs3}`,
    `% of all visits. freeze90: a first freeze within ${FREEZE_SECS} s of the first match beginning. second: a second match begun.`);
  return out.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), dir = a.find(x => !x.startsWith('--') && a[a.indexOf(x) - 1] !== '--days'), di = a.indexOf('--days'), days = di >= 0 ? +a[di + 1] || 0 : 0;
  if (!dir || !fs.existsSync(dir)) { console.error('usage: node tools/journey-report.mjs <folder> [--days N] [--json]'); process.exit(2); }
  const r = report(dir, { days }); console.log(a.includes('--json') ? JSON.stringify(r, null, 2) : format(r));
}
