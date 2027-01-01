// The Board's routes (/api/board, its pictures and its recordings) over the folder board.mjs keeps.
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { createBoard } from './board.mjs';
import { slidingWindow, json as reply } from '../../../server/limits.mjs';
import { AREAS, BOARD, cleanChange, isPic, isVoice, voiceKind, voiceSecs } from './rules.js';

// null when no folder is named, or when it cannot be opened: that is said in the log and the game goes on without it
export function openBoard({ board = '', changesMax = 150, voicesMax = 30, boardReadsMax = 600, lendBoard = null }, { SECURITY, serverLog }) {
  let notes = null; if (board) try { notes = createBoard(path.resolve(board)); } catch (e) { console.error(`The board is OFF: ${e.message}`); } if (!notes) return null; if (lendBoard) lendBoard(notes); // (the test room keeps it the same on two machines)
  const voicesBy = slidingWindow(voicesMax, 600e3); // an address's recordings sent to the board: voicesMax a ten minutes
  const readsBy = slidingWindow(boardReadsMax, 60e3); // an address's reads of the board: boardReadsMax a minute (a page asks every 2.5 s, 24 a minute; 600 is 25 pages behind one address)
  const shownBody = new Map(); // what a read of the board is answered with, made once for each version of it and for each kind of page (?a=): the board changes far less often than it is read
  const changesBy = slidingWindow(changesMax, 600e3); // an address's changes to the board: changesMax a ten minutes

  // the board: GET gives all of it (nothing new: 204 to ?v=<the one you have>), POST makes one change (beside/services/board/rules.js) and gives it back. Only the game's own page may write from a browser: no other origin is allowed here,
  // and a change must say it is JSON, which another page cannot send without asking first
  function boardApi(req, res, url, ip) {
    // a page from before the Drafts column would break on a note there: it is shown them only when it says it knows four areas, ?a=4. One from before the added columns (?a=5) and the cloth is never sent
    // a column, nor a note in one, and a note further down than its column was then (y past 1) is shown at the foot of it
    const knows = +url.searchParams.get('a') || 0, see = o => { if (knows >= 5 || !Array.isArray(o.notes)) return o; const { lanes, ...rest } = o; return { ...rest, notes: o.notes.filter(n => AREAS.includes(n.area) && (knows >= 4 || n.area !== 'draft')).map(n => n.y > 1 ? { ...n, y: 1 } : n) }; };
    const json = (code, o) => reply(res, code, o, SECURITY);
    if (req.method === 'GET') {
      if (!readsBy.hit(ip)) return json(429, { error: 'too many reads, wait a moment' });
      const all = notes.shown(); if (url.searchParams.get('v') === String(all.v)) { res.writeHead(204, { 'cache-control': 'no-store' }); res.end(); return; }
      const kind = knows >= 5 ? 5 : knows >= 4 ? 4 : 0; let body = shownBody.get(kind); if (!body || body.v !== all.v) { body = { v: all.v, text: JSON.stringify(see(all)) }; shownBody.set(kind, body); }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', ...SECURITY }); res.end(body.text); return; }
    if (req.method !== 'POST') return json(405, { error: 'GET the board or POST a change' }); if (!/^application\/json\b/.test(req.headers['content-type'] || '')) return json(415, { error: 'send JSON' });
    if (!changesBy.hit(ip)) return json(429, { error: 'too many changes, wait a few minutes' });
    const parts = []; let size = 0; req.on('data', c => { size += c.length; if (size > 4096) { if (!res.writableEnded) json(413, { error: 'too big' }); req.destroy(); return; } parts.push(c); });
    req.on('end', async () => { if (res.writableEnded) return; let c = null; try { c = cleanChange(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { } if (!c) return json(400, { error: 'not a change' }); if (c.op === 'pic' && c.pic && !notes.picFile(c.pic)) return json(404, { error: 'no such picture' }); if (c.voice && !notes.voiceFile(c.voice)) return json(404, { error: 'no such recording' });
      try { const r = await notes.change(c); json(r.ok ? 200 : r.why === 'gone' ? 404 : 409, see(r)); } catch (e) { serverLog('board-failed', { why: e.code || e.message }); json(500, { error: 'it could not be kept' }); } });
  }

  // a kept file, whole or by Range (Safari will not play a recording that cannot be asked for in parts), the same for GET and HEAD
  function sendFile(req, res, f, type) {
    const size = fs.statSync(f).size, h = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=86400', ...SECURITY }, m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let a = 0, b = size - 1, code = 200;
    if (m && (m[1] || m[2])) { if (m[1]) { a = +m[1]; if (m[2]) b = Math.min(b, +m[2]); } else { a = Math.max(0, size - +m[2]); } if (a > b || a >= size) { res.writeHead(416, { 'content-range': `bytes */${size}`, ...SECURITY }); res.end(); return; } code = 206; h['content-range'] = `bytes ${a}-${b}/${size}`; }
    h['content-length'] = b - a + 1; res.writeHead(code, h); if (req.method === 'HEAD') { res.end(); return; } pipeline(fs.createReadStream(f, { start: a, end: b }), res, () => { }); // a seek or a closed page aborts the download: pipeline closes the file too, and a file gone since the stat is an error here, not a crash
  }
  // a recording for a note or an answer: the body is the audio itself, its length in seconds is ?s=. Cut to what the board holds before anything is written: size, seconds, type, the first bytes, and how many an address may send
  function voiceApi(req, res, url, ip) {
    const json = (code, o) => reply(res, code, o, SECURITY);
    if (req.method !== 'POST') return json(405, { error: 'POST a recording' }); const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    if (!/^audio\/(webm|ogg|mp4|x-m4a)$/.test(type)) return json(415, { error: 'send audio: webm, ogg or mp4' });
    const secs = voiceSecs(url.searchParams.get('s')); if (!secs) return json(400, { error: `a recording of 1 to ${BOARD.voiceSecs} seconds` });
    if (+req.headers['content-length'] > BOARD.voiceBytes) return json(413, { error: 'too big' });
    if (!voicesBy.hit(ip)) return json(429, { error: 'too many recordings, wait a few minutes' });
    const parts = []; let size = 0; req.on('data', c => { size += c.length; if (size > BOARD.voiceBytes) { if (!res.writableEnded) json(413, { error: 'too big' }); req.destroy(); return; } parts.push(c); });
    req.on('end', async () => { if (res.writableEnded) return; const buf = Buffer.concat(parts), ext = voiceKind(buf, type); if (!ext) return json(400, { error: 'not a recording' });
      try { const name = await notes.keepVoice(buf, ext, secs, String(url.searchParams.get('by') || '').slice(0, 20)); if (!name) return json(507, { error: 'the board holds as many recordings as it can' }); json(201, { ok: true, voice: name, secs }); } catch (e) { serverLog('board-failed', { why: e.code || e.message }); json(500, { error: 'it could not be kept' }); } });
  }

  return {
    release: () => notes.release(),
    handle(req, res, url, ip) {
      const at = url.pathname, reads = req.method === 'GET' || req.method === 'HEAD', none = () => { res.writeHead(404, SECURITY); res.end(); return true; };
      if (at.startsWith('/api/board/pic/')) { const name = at.slice(15), f = isPic(name) && notes.picFile(name); if (!f || !reads) return none();
        sendFile(req, res, f, { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', webm: 'video/webm', mp4: 'video/mp4' }[name.split('.').pop()]); return true; }
      if (at === '/api/board/voice' && !reads) { voiceApi(req, res, url, ip); return true; }
      if (at.startsWith('/api/board/voice/')) { const name = at.slice(17), f = isVoice(name) && notes.voiceFile(name); if (!f || !reads) return none();
        sendFile(req, res, f, { webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4' }[name.split('.').pop()]); return true; }
      if (at === '/api/board') { boardApi(req, res, url, ip); return true; }
      return false;
    },
  };
}
