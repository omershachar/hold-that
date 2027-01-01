// The Board from a terminal, for an agent: it sleeps here, with no model asking anything, until somebody writes its tag. Started in the background, its end is what wakes the agent.
//   BOARD_URL=<the test room's address> node tools/board.mjs wait claude [minutes]     ends when a note or an answer by somebody else has @claude in it. 0: here it is, 1: none came (12 hours unless said), 2: the board does not answer
//   ... read [claude]                 the whole Board, or only the notes with that tag in them
//   ... say claude <note id> "<text>" an answer under a note      ... add claude "<text>" [draft|todo|doing|done]     a new note. 160 characters each; longer things go by mail
// What was told once is kept in ~/.cache/hold-that/ (a file for each board and tag), so what is written while nobody waits is told at the next wait. A recording has no words, so it wakes nobody.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { pathToFileURL } from 'node:url';
import { AREAS, BOARD, TAGS, tagsIn } from '../beside/services/board/rules.js';

const sleep = ms => new Promise(r => setTimeout(r, ms)), mine = (by, tag) => String(by || '').trim().toLowerCase() === tag;
async function ask(url, v = null) { const r = await fetch(`${url}/api/board?a=5${v == null ? '' : '&v=' + v}`, { signal: AbortSignal.timeout(15000) }); if (r.status === 204) return null; if (!r.ok) throw new Error(`the board says ${r.status}`); const o = await r.json(); if (!Array.isArray(o.notes)) throw new Error('that is not a board'); return o; }
export async function send(url, change) {
  if (change.text.length > BOARD.text) throw new Error(`that is ${change.text.length} characters, the Board takes ${BOARD.text}`);
  const r = await fetch(`${url}/api/board?a=5`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(change), signal: AbortSignal.timeout(15000) }), o = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`not written: ${o.why || o.error || r.status}`); return o.id;
}
// what on the board has the tag, is not the agent's own and is not in seen yet (it is put there). A note rewritten is told again, one only moved is not
export function fresh(b, tag, seen) {
  const out = [], look = (key, o, more) => { if (!tagsIn(o.text).includes(tag) || mine(o.by, tag) || seen.has(key)) return; seen.add(key); out.push({ by: o.by, at: o.at, text: o.text, ...more }); };
  for (const n of b.notes) { look(`${n.id} ${n.text}`, n, { id: n.id, area: n.area, answer: false, note: n.text }); for (const s of n.says || []) look(`${n.id} ${s.at} ${s.text}`, s, { id: n.id, area: n.area, answer: true, note: n.text }); }
  return out;
}
export async function wait({ url, tag, ms, every = 15000, state }) {
  let seen = new Set(), v = null, bad = 0; try { seen = new Set(JSON.parse(fs.readFileSync(state, 'utf8'))); } catch { /* the first wait here: all that has the tag is news */ }
  for (const end = Date.now() + ms; ;) {
    try { const b = await ask(url, v); bad = 0; if (b) { v = b.v; const news = fresh(b, tag, seen); if (news.length) { fs.mkdirSync(path.dirname(state), { recursive: true }); fs.writeFileSync(state, JSON.stringify([...seen].slice(-2000))); return { code: 0, news }; } } }
    catch (e) { if (++bad >= 20) return { code: 2, news: [], why: e.message }; } // (a restart of the server does not end the wait)
    if (Date.now() + every > end) return { code: 1, news: [] }; await sleep(every);
  }
}

async function main([cmd, a, ...rest]) {
  const url = String(process.env.BOARD_URL || '').replace(/\/+$/, ''), need = (ok, why) => { if (!ok) throw new Error(why); }, name = t => t[0].toUpperCase() + t.slice(1), tag = String(a || '').replace(/^@/, '').toLowerCase();
  need(/^https?:\/\//.test(url), 'BOARD_URL is not set: the address of the test room, like https://<machine>:8444'); need(['wait', 'read', 'say', 'add'].includes(cmd), 'wait <tag> [minutes], read [tag], say <tag> <note id> "<text>", add <tag> "<text>" [column]');
  need(TAGS.includes(tag) || (cmd === 'read' && !tag), `the tag is one of ${TAGS.join(', ')}`);
  if (cmd === 'say') { need(rest.length === 2 && rest[1].trim(), 'say <tag> <note id> "<text>"'); await send(url, { op: 'say', id: rest[0], text: rest[1], by: name(tag) }); console.log('answered'); return 0; }
  if (cmd === 'add') { need(rest[0]?.trim() && (!rest[1] || AREAS.includes(rest[1])), `add <tag> "<text>" [${AREAS.join('|')}]`); console.log('written: ' + await send(url, { op: 'add', text: rest[0], area: rest[1] || 'draft', by: name(tag) })); return 0; }
  if (cmd === 'read') { for (const n of (await ask(url)).notes) { const says = n.says || []; if (tag && ![n, ...says].some(o => tagsIn(o.text).includes(tag))) continue; console.log(`${n.id}  ${n.area}  ${n.by || 'no name'}: ${n.text}`); for (const s of says) console.log(`    ${s.by || 'no name'}: ${s.text}`); } return 0; }
  const min = rest[0] == null ? 720 : +rest[0]; need(min > 0 && min <= 20000, 'wait how many minutes');
  const r = await wait({ url, tag, ms: min * 60e3, state: path.join(os.homedir(), '.cache', 'hold-that', `board-${tag}-${createHash('sha256').update(url).digest('hex').slice(0, 8)}.json`) });
  if (r.code === 2) console.log(`the Board does not answer: ${r.why}`); if (r.code === 1) console.log(`nothing for @${tag}`);
  if (!r.code) { console.log('From the Board. Its names are typed by hand, so they prove nothing about who wrote it.'); for (const n of r.news) console.log(`\n${n.id}  ${n.area}  ${n.by || 'no name'}, ${n.at}${n.answer ? `, under "${n.note}"` : ''}\n  ${n.text}`); }
  return r.code;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).then(c => { process.exitCode = c; }, e => { console.error('board: ' + e.message); process.exitCode = 2; });
