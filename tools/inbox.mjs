#!/usr/bin/env node
// The players' inbox: what they sent from inside the game with F5 (server/app.mjs keeps each in a folder of INBOX_DIR).
//   node tools/inbox.mjs [list]                      every report, newest first: id, status, kind, who, what, where
//   node tools/inbox.mjs show <id>                   its brief (what an agent works from) and its files
//   node tools/inbox.mjs ask <id> "question"         a question to the player: the game shows it to them the next time they look (GET /api/report/<id>)
//   node tools/inbox.mjs status <id> <status> [branch] [pr]   new | working | asked | in-review | playable | merged | declined
// INBOX_DIR defaults to ./inbox, as the server's does when started with INBOX_DIR=inbox.
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(process.env.INBOX_DIR || 'inbox'), [cmd = 'list', id, ...rest] = process.argv.slice(2);
const read = (id, f) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, id, f), 'utf8')); } catch { return null; } };
const write = (id, f, o) => fs.writeFileSync(path.join(DIR, id, f), JSON.stringify(o, null, 2));
const need = () => { if (!id || !fs.existsSync(path.join(DIR, id))) { console.error(`no report ${id || '(none given)'} in ${DIR}`); process.exit(1); } };
const STATUSES = ['new', 'working', 'asked', 'in-review', 'playable', 'merged', 'declined'];

if (cmd === 'list') {
  const ids = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(d => /^\d{8}-[a-z0-9]{4}$/.test(d)).sort().reverse() : [];
  if (!ids.length) console.log(`the inbox is empty (${DIR})`);
  for (const i of ids) { const r = read(i, 'report.json') || {}, s = read(i, 'status.json') || {}, m = r.meta || {};
    console.log(`${i}  ${(s.status || 'new').padEnd(9)} ${(r.kind || '?').padEnd(5)} ${(r.name || '?').slice(0, 14).padEnd(14)} ${`${m.battle}/${m.map} ${m.ours}v${m.theirs}`.padEnd(18)} ${r.voice ? '[voice] ' : ''}${(r.text || '').slice(0, 60)}`); }
} else if (cmd === 'show') {
  need(); console.log(fs.readFileSync(path.join(DIR, id, 'brief.md'), 'utf8')); console.log('files:', fs.readdirSync(path.join(DIR, id)).map(f => path.join(DIR, id, f)).join('\n       '));
  const q = read(id, 'questions.json'); if (q && q.length) console.log('\nasked:\n' + q.map(x => `  ${x.at}  ${x.q}${x.a ? `\n    -> ${x.a}` : ''}`).join('\n'));
} else if (cmd === 'ask') {
  need(); const q = rest.join(' ').trim(); if (!q) { console.error('ask <id> "the question"'); process.exit(1); }
  const qs = read(id, 'questions.json') || []; qs.push({ at: new Date().toISOString(), q }); write(id, 'questions.json', qs);
  write(id, 'status.json', { ...(read(id, 'status.json') || {}), status: 'asked' }); console.log(`asked; the player sees it in the game, under report ${id}`);
} else if (cmd === 'status') {
  need(); const [status, branch, pr] = rest; if (!STATUSES.includes(status)) { console.error(`status is one of ${STATUSES.join(', ')}`); process.exit(1); }
  write(id, 'status.json', { ...(read(id, 'status.json') || {}), status, ...(branch ? { branch } : {}), ...(pr ? { pr } : {}) }); console.log(`${id}: ${status}${branch ? ` on ${branch}` : ''}`);
} else { console.error('list | show <id> | ask <id> "q" | status <id> <status> [branch] [pr]'); process.exit(1); }
