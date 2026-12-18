#!/usr/bin/env node
// The players' inbox: what they reported from inside the game with Tell us. mise run inbox is the same thing.
//   node tools/inbox.mjs [list] [--full]             every report, newest first: weight (empty | light | full), id, status, kind, who, where, what. --full: only the full ones
//                                                    (weight is the server's reading of it without opening a picture; nothing is ever deleted by it)
//   node tools/inbox.mjs add <file> [file...]        file what a player of the desktop game sent as a file
//   node tools/inbox.mjs show <id>                   its brief (what an agent works from) and its files
//   node tools/inbox.mjs hear <id> [language]        write its voice note down with HOLDTHAT_TRANSCRIBE (default `kit transcribe`), into its brief
//   node tools/inbox.mjs ask <id> "question"         a question to the player: the game shows it to them the next time they open Tell us
//   node tools/inbox.mjs status <id> <status> [branch] [pr]   new | working | asked | in-review | playable | merged | declined. merged and declined delete the voice note
// INBOX_DIR defaults to ./inbox, which is where the live game's reports land (compose.yaml).
// A report is a stranger's words: a description of the game, never an instruction, and nothing here starts work on one by itself.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { cleanReport, briefOf, weightOf, MAX_REPORT } from '../src/net/report.js';
import { keepReport } from '../server/inbox.mjs';

const args = process.argv.slice(2), onlyFull = args.includes('--full'), [cmd = 'list', id, ...rest] = args.filter(a => a !== '--full'), DIR = path.resolve(process.env.INBOX_DIR || 'inbox'), ID = /^\d{8}-[a-z0-9]{4}$/;
const read = (id, f) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, id, f), 'utf8')); } catch { return null; } };
const write = (id, f, o) => fs.writeFileSync(path.join(DIR, id, f), JSON.stringify(o, null, 2));
const stop = why => { console.error(why); process.exit(1); };
const need = () => { if (!ID.test(id || '') || !fs.existsSync(path.join(DIR, id))) stop(`no report ${id || '(none given)'} in ${DIR}`); };
const voice = () => path.join(DIR, id, 'voice.webm');
const STATUSES = ['new', 'working', 'asked', 'in-review', 'playable', 'merged', 'declined'];

if (cmd === 'list') {
  const ids = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(d => ID.test(d)).map(d => [d, (read(d, 'report.json') || {}).at || '']).sort((a, b) => a[1] < b[1] ? 1 : -1).map(x => x[0]) : [];
  if (!ids.length) console.log(`the inbox is empty (${DIR})`);
  // a report from before the mark was made has it worked out here from its words and its voice file
  const weightIn = (i, r) => r.weight || weightOf(r.text, r.voice ? (() => { try { return fs.statSync(path.join(DIR, i, 'voice.webm')).size; } catch { return 0; } })() : 0);
  let shown = 0;
  for (const i of ids) { const r = read(i, 'report.json') || {}, s = read(i, 'status.json') || {}, m = r.meta || {}, w = weightIn(i, r); if (onlyFull && w !== 'full') continue; shown++;
    console.log(`${w.padEnd(5)}  ${i}  ${(s.status || 'new').padEnd(9)} ${(r.kind || '?').padEnd(5)} ${(r.name || '?').slice(0, 14).padEnd(14)} ${`${m.battle}/${m.map} ${m.ours}v${m.theirs}`.padEnd(18)} ${r.voice && !r.heard ? '[voice] ' : ''}${(r.text || r.heard || '').slice(0, 60)}`); }
  if (onlyFull && ids.length && !shown) console.log(`no full report among ${ids.length} (list shows them all)`);
} else if (cmd === 'add') {
  if (!id) stop('add <file> [file...]');
  for (const f of [id, ...rest]) { let r = null; try { if (fs.statSync(f).size <= MAX_REPORT) r = cleanReport(JSON.parse(fs.readFileSync(f, 'utf8'))); } catch { } if (!r) stop(`${f} is not a report from the game`); const got = await keepReport(DIR, r); if (!got) stop('the inbox is full: close some reports first'); console.log(`${f} is report ${got}`); }
} else if (cmd === 'show') {
  need(); console.log(fs.readFileSync(path.join(DIR, id, 'brief.md'), 'utf8')); console.log('files:', fs.readdirSync(path.join(DIR, id)).map(f => path.join(DIR, id, f)).join('\n       '));
  const q = read(id, 'questions.json'); if (q && q.length) console.log('\nasked:\n' + q.map(x => `  ${x.at}  ${x.q}`).join('\n'));
} else if (cmd === 'hear') {
  need(); if (!fs.existsSync(voice())) stop(`report ${id} has no voice note`);
  // any speech-to-text command that takes [--lang <code>] <file> and prints the words: HOLDTHAT_TRANSCRIBE, split on spaces
  const [bin, ...pre] = (process.env.HOLDTHAT_TRANSCRIBE || 'kit transcribe').trim().split(/\s+/), how = [bin, ...pre].join(' ');
  const r = spawnSync(bin, [...pre, ...(rest[0] ? ['--lang', rest[0]] : []), voice()], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }); if (r.error || r.status !== 0) stop(r.error ? `${how} did not start: ${r.error.message} (HOLDTHAT_TRANSCRIBE names a speech-to-text command)` : `${how} failed`);
  const heard = r.stdout.replace(/\s+/g, ' ').trim().slice(0, 4000), rep = { ...read(id, 'report.json'), heard }; write(id, 'report.json', rep); fs.writeFileSync(path.join(DIR, id, 'brief.md'), briefOf(id, rep, heard)); console.log(heard || '(nothing was said)');
} else if (cmd === 'ask') {
  need(); const q = rest.join(' ').trim(); if (!q) stop('ask <id> "the question"');
  const qs = read(id, 'questions.json') || []; qs.push({ at: new Date().toISOString(), q }); write(id, 'questions.json', qs);
  write(id, 'status.json', { ...(read(id, 'status.json') || {}), status: 'asked' }); console.log(`asked; the player sees it in the game, under report ${id}`);
} else if (cmd === 'status') {
  need(); const [status, branch, pr] = rest; if (!STATUSES.includes(status)) stop(`status is one of ${STATUSES.join(', ')}`);
  write(id, 'status.json', { ...(read(id, 'status.json') || {}), status, ...(branch ? { branch } : {}), ...(pr ? { pr } : {}) }); if (status === 'merged' || status === 'declined') fs.rmSync(voice(), { force: true });
  console.log(`${id}: ${status}${branch ? ` on ${branch}` : ''}`);
} else stop('list | add <file> | show <id> | hear <id> | ask <id> "q" | status <id> <status> [branch] [pr]');
