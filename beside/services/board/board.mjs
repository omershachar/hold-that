// The board's keeper: board.json in its folder, written whole and swapped in, and history.jsonl, a line a change, so what somebody spoiled can be put right by hand.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { applyChange, emptyBoard, isPic, isVoice, mergeBoards, settleAll, BOARD } from './rules.js';

const VOICE_KEEP_MS = 3600e3, VOICE_SWEEP_MS = 3600e3; // a recording nobody has attached to a note or an answer is kept this long (a page records, then sends the note), then swept, at most this often
const HISTORY_MB = 10; // past this the old history is kept once (history.old.jsonl) and a new one begun
const isBoard = b => b && Number.isInteger(b.v) && Array.isArray(b.notes) && Array.isArray(b.away) && (b.lanes == null || Array.isArray(b.lanes));
// One process owns a folder: board.lock holds its pid. A second process refuses the folder at start, since two would each write board.json from its own copy in memory and spoil what the other kept.
// A lock whose process is gone (a crash, a kill) is taken over; one of this very process is its own.
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
function lockFolder(dir) {
  const lock = path.join(dir, 'board.lock');
  for (let tries = 0; tries < 3; tries++) {
    try { fs.writeFileSync(lock, String(process.pid), { flag: 'wx' }); break; } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      const pid = parseInt(fs.readFileSync(lock, 'utf8'), 10);
      if (pid === process.pid) break;
      if (Number.isInteger(pid) && pid > 0 && alive(pid)) throw new Error(`another server (process ${pid}) already keeps the board in ${dir}. Two would spoil each other's board. Stop it first, or give this one its own folder (if no such server runs, delete ${lock})`);
      try { fs.unlinkSync(lock); } catch { }
      if (tries === 2) throw new Error(`the board folder ${dir} is locked (${lock}) and the lock cannot be taken over`);
    }
  }
  let held = true;
  const release = () => { if (!held) return; held = false; try { if (parseInt(fs.readFileSync(lock, 'utf8'), 10) === process.pid) fs.unlinkSync(lock); } catch { } };
  process.once('exit', release);
  return release;
}
export function createBoard(dir) {
  fs.mkdirSync(dir, { recursive: true }); const release = lockFolder(dir); const file = path.join(dir, 'board.json'), log = path.join(dir, 'history.jsonl'), fsp = fs.promises;
  // a file that cannot be read is never written over: the server says there is no board, and whoever hosts it looks
  let board = emptyBoard(); try { if (fs.existsSync(file)) { board = JSON.parse(fs.readFileSync(file, 'utf8')); if (!isBoard(board)) throw new Error('board.json is not a board'); board.lanes ||= []; settleAll(board); } } catch (e) { release(); throw e; } // (a board from before 0.48.0 has no lanes; one from before the slots may have notes on one spot: they get numbers of their own, in the order they had)
  let queue = Promise.resolve();
  async function write(next, entry) {
    await fsp.writeFile(file + '.new', JSON.stringify(next)); await fsp.rename(file + '.new', file);
    const st = await fsp.stat(log).catch(() => null); if (st && st.size > HISTORY_MB * 1048576) await fsp.rename(log, path.join(dir, 'history.old.jsonl')); await fsp.appendFile(log, JSON.stringify(entry) + '\n');
  }
  const shown = () => ({ v: board.v, notes: board.notes, lanes: board.lanes });
  // a note's picture or film: a file the host put in pics/ by hand. Nothing is uploaded through the game
  const pics = path.join(dir, 'pics'), picFile = name => { const f = path.join(pics, name); return fs.existsSync(f) ? f : null; };
  // a recording sent from a page: kept under a name made here (never one the sender chose), its upload a line in the history like every change; null when the folder holds as many as it may
  const voices = path.join(dir, 'voice'), voiceFile = name => { const f = path.join(voices, name); return fs.existsSync(f) ? f : null; };
  async function keepVoice(buf, ext, secs, by) {
    await fsp.mkdir(voices, { recursive: true }); if ((await fsp.readdir(voices)).length >= BOARD.voiceFiles) return null;
    const name = 'v' + randomBytes(8).toString('hex') + '.' + ext; await fsp.writeFile(path.join(voices, name), buf, { flag: 'wx' }); sweepVoices().catch(() => { });
    queue = queue.then(() => fsp.appendFile(log, JSON.stringify({ at: new Date().toISOString(), op: 'voice-upload', voice: name, secs, bytes: buf.length, ...(by ? { by } : {}) }) + '\n')).catch(() => { }); return name;
  }
  // the recordings no note and no answer (a note put away still counts) names, and that are older than VOICE_KEEP_MS, are removed: a page may record and never send the note. Done in the queue, between changes, so a note being made is not
  // left naming a file that is going. Returns how many went
  const named = () => { const s = new Set(); for (const n of [...board.notes, ...board.away]) { if (n.voice) s.add(n.voice); for (const a of n.says || []) if (a.voice) s.add(a.voice); } return s; };
  function sweepVoices(now = Date.now()) {
    const run = queue.then(async () => { const names = await fsp.readdir(voices).catch(() => []), keep = named(); let gone = 0;
      for (const name of names) { if (!isVoice(name) || keep.has(name)) continue; const f = path.join(voices, name), st = await fsp.stat(f).catch(() => null); if (!st || !st.isFile() || now - st.mtimeMs < VOICE_KEEP_MS) continue; await fsp.unlink(f).then(() => gone++, () => { }); }
      if (gone) await fsp.appendFile(log, JSON.stringify({ at: new Date(now).toISOString(), op: 'voice-sweep', gone }) + '\n').catch(() => { }); return gone; });
    queue = run.catch(() => { }); return run;
  }
  setInterval(() => { sweepVoices().catch(() => { }); }, VOICE_SWEEP_MS).unref();
  // the same board on another machine (tools/try-sync.mjs): all of ours for it, theirs taken in, in the queue like a change, and a picture or a recording of theirs kept under its own name
  const whole = () => ({ ...board, files: [...new Set([...board.notes, ...board.away].flatMap(n => [n.pic, n.voice, ...(n.says || []).map(s => s.voice)]).filter(Boolean))] });
  function takeIn(theirs, from) { const run = queue.then(async () => { const next = mergeBoards(board, theirs); if (!next) return false; const kept = new Set([...next.notes, ...next.away].map(n => JSON.stringify(n))); await write(next, { at: new Date().toISOString(), op: 'merge', from, was: [...board.notes, ...board.away].filter(n => !kept.has(JSON.stringify(n))) }); board = next; return true; }); queue = run.catch(() => { }); return run; }
  async function keepFile(name, buf) { const d = isPic(name) ? pics : isVoice(name) ? voices : null; if (!d) return false; await fsp.mkdir(d, { recursive: true }); await fsp.writeFile(path.join(d, name + '.new'), buf); await fsp.rename(path.join(d, name + '.new'), path.join(d, name)); return true; }
  const close = async () => { for (let last; last !== queue;) { last = queue; await last; } release(); }; // (a line of the history may still be on its way to the disk after its page has been answered: the folder is given up only when nothing more is written in it)
  return { shown, whole, takeIn, keepFile, picFile, voiceFile, keepVoice, sweepVoices, release, close,
    // one change at a time, and nobody is told it is there before it is on the disk
    change(c) { const run = queue.then(async () => { if (c.voice && !voiceFile(c.voice)) return { ok: false, why: 'gone', ...shown() }; const next = structuredClone(board), at = new Date().toISOString(), was = [...board.notes, ...board.away].find(n => n.id === c.id), r = applyChange(next, c, { id: randomBytes(4).toString('hex'), at }); if (!r.ok) return { ...r, ...shown() };
      await write(next, { at, ...c, id: r.id, ...(was ? { was } : {}) }); board = next; return { ...r, ...shown() }; }); queue = run.catch(() => { }); return run; } };
}
