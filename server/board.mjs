// The board's keeper: board.json in its folder, written whole and swapped in, and history.jsonl, a line a change, so what somebody spoiled can be put right by hand.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { applyChange, emptyBoard } from '../src/net/board.js';

const HISTORY_MB = 10; // past this the old history is kept once (history.old.jsonl) and a new one begun
const isBoard = b => b && Number.isInteger(b.v) && Array.isArray(b.notes) && Array.isArray(b.away) && (b.lanes == null || Array.isArray(b.lanes));
export function createBoard(dir) {
  fs.mkdirSync(dir, { recursive: true }); const file = path.join(dir, 'board.json'), log = path.join(dir, 'history.jsonl'), fsp = fs.promises;
  // a file that cannot be read is never written over: the server says there is no board, and whoever hosts it looks
  let board = emptyBoard(); if (fs.existsSync(file)) { board = JSON.parse(fs.readFileSync(file, 'utf8')); if (!isBoard(board)) throw new Error('board.json is not a board'); board.lanes ||= []; } // (a board from before 0.48.0 has no lanes)
  let queue = Promise.resolve();
  async function write(next, entry) {
    await fsp.writeFile(file + '.new', JSON.stringify(next)); await fsp.rename(file + '.new', file);
    const st = await fsp.stat(log).catch(() => null); if (st && st.size > HISTORY_MB * 1048576) await fsp.rename(log, path.join(dir, 'history.old.jsonl')); await fsp.appendFile(log, JSON.stringify(entry) + '\n');
  }
  const shown = () => ({ v: board.v, notes: board.notes, lanes: board.lanes });
  // a note's picture or film: a file the host put in pics/ by hand. Nothing is uploaded through the game
  const pics = path.join(dir, 'pics'), picFile = name => { const f = path.join(pics, name); return fs.existsSync(f) ? f : null; };
  return { shown, picFile,
    // one change at a time, and nobody is told it is there before it is on the disk
    change(c) { const run = queue.then(async () => { const next = structuredClone(board), at = new Date().toISOString(), was = [...board.notes, ...board.away].find(n => n.id === c.id), r = applyChange(next, c, { id: randomBytes(4).toString('hex'), at }); if (!r.ok) return { ...r, ...shown() };
      await write(next, { at, ...c, id: r.id, ...(was ? { was } : {}) }); board = next; return { ...r, ...shown() }; }); queue = run.catch(() => { }); return run; } };
}
