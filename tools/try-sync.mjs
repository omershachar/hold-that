// The same test room on two machines. Each asks the other every few seconds what it holds and takes in what it lacks: the Board, its pictures and recordings, and the verdicts. Nobody is in charge: what is written on either side reaches the other,
// and one that was off has all of it a few seconds after it is back. The code is not brought over: that is git's (both serve `main`).
//   GET /try/sync            what this one holds: { board, verdicts: [{ k, w }] }, 204 to ?h=<the hash of what was last read>. Only for somebody Tailscale knows
//   GET /try/sync/v?k=<k>    one verdict whole, with its picture
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';
import { isPic, isVoice, BOARD } from '../beside/services/board/rules.js';

const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 20), json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
// a verdict is known by when it was given, by whom and on what: its number is each machine's own. w: how much was said about it, which may grow after (/try/why)
const keyOf = r => hash(JSON.stringify([r.at, r.by || '', r.case, r.verdict])), saidOf = r => (r.wrong || []).join().length + String(r.words || '').length;
// a verdict from the other side, as this one would have kept it, or null
function cleanVerdict(r) { return r && typeof r === 'object' && !Array.isArray(r) && ['good', 'bad', 'note'].includes(r.verdict) && typeof r.case === 'string' && /^[\w-]{1,40}$/.test(r.case) && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(r.at) ? { ...r, by: typeof r.by === 'string' ? r.by.replace(/[^\w.-]/g, '').slice(0, 40) || null : null, build: String(r.build || '').slice(0, 40), wrong: (Array.isArray(r.wrong) ? r.wrong : []).slice(0, 8).map(w => String(w).slice(0, 40)), words: String(r.words || '').slice(0, 600) } : null; }
async function read(r, most) { const parts = []; let n = 0; for await (const c of r.body) { n += c.length; if (n > most) throw new Error('too big'); parts.push(c); } return Buffer.concat(parts); }

export function makeSync({ dir, peer = '', every = 4000 }) {
  peer = peer ? new URL(peer).origin : ''; const known = new Map(); let timer = 0, off = false, was = '', shown = { key: '', text: '', h: '' };
  const S = { board: null, onVerdict: null, last: 0, why: '', took: 0 };
  // the verdicts here, each read once and again when its file has changed: { k, w, n }
  function verdicts() {
    const out = []; for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) { const m = /^(\d+)\.json$/.exec(f); if (!m) continue; const st = fs.statSync(path.join(dir, f)), t = `${st.mtimeMs} ${st.size}`; let v = known.get(f); if (!v || v.t !== t) { const r = json(path.join(dir, f)); if (!r) continue; v = { t, n: +m[1], k: keyOf(r), w: saidOf(r) }; known.set(f, v); } out.push(v); }
    return out;
  }
  function holds() { const b = S.board && S.board.whole(), v = verdicts().map(({ k, w }) => ({ k, w })).sort((a, b) => a.k < b.k ? -1 : 1), key = `${b ? b.v : ''} ${hash(JSON.stringify(v))}`; if (shown.key !== key) { const text = JSON.stringify({ board: b, verdicts: v }); shown = { key, text, h: hash(text) }; } return shown; }
  // the same on both machines when both hold the same, unlike h: a board's own count of changes, and the order of its notes in the file, are each machine's
  const flat = o => o && typeof o === 'object' ? Array.isArray(o) ? o.map(flat) : Object.fromEntries(Object.keys(o).sort().map(k => [k, flat(o[k])])) : o, sum = o => { const b = o.board || {}, l = x => (x || []).map(e => JSON.stringify(flat(e))).sort(); return hash(JSON.stringify([l(b.notes), l(b.away), l(b.lanes), l(b.unlaned), l(o.verdicts)])); };
  S.answer = (req, res, url, who) => {
    const say = (code, body, type = 'application/json') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(body); return true; };
    if (url.pathname === '/try/sync/peer') return say(200, JSON.stringify({ peer, last: S.last, why: S.why, sum: sum(JSON.parse(holds().text)), notes: S.board ? S.board.shown().notes.length : 0, verdicts: verdicts().length }));
    if (!who) return say(403, '{"error":"only on the tailnet"}');
    if (url.pathname === '/try/sync') { const o = holds(); return url.searchParams.get('h') === o.h ? say(204) : say(200, o.text); }
    const v = url.pathname === '/try/sync/v' && verdicts().find(v => v.k === url.searchParams.get('k')); if (!v) return say(404, '{"error":"nothing here"}');
    const f = path.join(dir, v.n + '.jpg'); return say(200, JSON.stringify({ ...json(path.join(dir, v.n + '.json')), picture: fs.existsSync(f) ? fs.readFileSync(f).toString('base64') : '' }));
  };
  const get = (p, ms = 60000) => fetch(peer + p, { signal: AbortSignal.timeout(ms) }), must = r => { if (!r.ok) throw new Error(`it says ${r.status}`); return r; };
  // one asking. A step that fails leaves was as it is, so the next one asks for all of it again
  async function once() {
    const r = await get('/try/sync?h=' + was, 8000); if (r.status === 204) return; const text = (await read(must(r), 32e6)).toString('utf8'), o = JSON.parse(text); let all = true;
    if (S.board && o.board) { if (await S.board.takeIn(o.board, peer)) S.took++; for (const name of S.board.whole().files) { if (S.board.picFile(name) || S.board.voiceFile(name)) continue; const at = isPic(name) ? `/api/board/pic/${name}` : isVoice(name) ? `/api/board/voice/${name}` : ''; if (!at) continue; const q = await get(at); if (q.status === 404) continue; await S.board.keepFile(name, await read(must(q), isPic(name) ? 64e6 : BOARD.voiceBytes)); } }
    const here = new Map(verdicts().map(v => [v.k, v]));
    for (const v of Array.isArray(o.verdicts) ? o.verdicts : []) {
      const mine = here.get(v.k); if (!/^[a-f0-9]{20}$/.test(v.k) || (mine && mine.w >= v.w)) continue; const { picture, ...raw } = JSON.parse((await read(must(await get('/try/sync/v?k=' + v.k)), 96e6)).toString('utf8')), c = cleanVerdict(raw); if (!c || keyOf(c) !== v.k) { all = false; continue; }
      fs.mkdirSync(dir, { recursive: true }); if (mine) { const f = path.join(dir, mine.n + '.json'); fs.writeFileSync(f, JSON.stringify({ ...json(f), wrong: c.wrong, words: c.words })); continue; }
      // (its number and its file are taken in one breath, so a verdict given here meanwhile never gets the same one)
      const n = Math.max(0, ...fs.readdirSync(dir).map(f => +(/^(\d+)\.json$/.exec(f) || [])[1] || 0)) + 1; if (picture) fs.writeFileSync(path.join(dir, n + '.jpg'), Buffer.from(String(picture), 'base64')); fs.writeFileSync(path.join(dir, n + '.json'), JSON.stringify({ ...c, n })); S.took++; if (S.onVerdict) S.onVerdict(c);
    }
    if (all) was = hash(text);
  }
  async function round() { try { await once(); if (S.why) console.log(`${new Date().toISOString().slice(0, 19)} the other test room is back`); S.last = Date.now(); S.why = ''; } catch (e) { const why = String(e.cause && e.cause.code || e.message); if (!S.why) console.log(`${new Date().toISOString().slice(0, 19)} the other test room does not answer: ${why}`); S.why = why; } if (!off) timer = setTimeout(round, every); }
  S.start = () => { if (peer) round(); }; S.stop = () => { off = true; clearTimeout(timer); };
  return S;
}
// is the other one there, and do both hold the same: from the machine of one of them
export async function peerSays(own) {
  const ask = async u => { const r = await fetch(u + '/try/sync/peer', { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error('it says ' + r.status); return r.json(); }, a = await ask(own); if (!a.peer) return { ok: false, text: 'This test room has no other: start it with --peer <address>' };
  let b; try { b = await ask(a.peer); } catch (e) { return { ok: false, text: `${a.peer} does not answer: ${e.cause && e.cause.code || e.message}` }; }
  const same = a.sum === b.sum, back = b.peer ? (b.last && Date.now() - b.last < 60000 ? 'and it hears this one' : `but it does not hear this one: ${b.why || 'not yet'}`) : 'but it was started without --peer';
  return { ok: same && back.startsWith('and'), text: `${a.peer} answers, ${back}. ${same ? 'Both hold the same' : 'They do NOT hold the same'}: here ${a.notes} notes and ${a.verdicts} verdicts, there ${b.notes} and ${b.verdicts}.` };
}
