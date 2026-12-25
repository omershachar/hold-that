// One process keeps a Board folder: a second one refuses it, and a lock left by a dead process does not block a restart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createBoard } from '../server/board.mjs';

const BOARD = new URL('../server/board.mjs', import.meta.url).href; // (a file: address, not a path: on Windows a bare C:\\ path is no import)
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'holdthat-lock-'));
const rm = d => fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
// a process of its own that opens the folder, says so, and stays until its stdin closes
const HOLD = `import { createBoard } from ${JSON.stringify(BOARD)}; createBoard(process.argv[1]); console.log('held'); process.stdin.resume();`;

test('a second process pointed at the same folder is refused with a clear error, and gets it once the first is gone', async () => {
  const dir = tmp();
  const holder = spawn(process.execPath, ['--input-type=module', '-e', HOLD, dir], { stdio: ['pipe', 'pipe', 'inherit'] });
  try {
    await new Promise((res, rej) => { holder.stdout.once('data', res); holder.once('exit', () => rej(new Error('the holder died'))); });
    assert.equal(fs.readFileSync(path.join(dir, 'board.lock'), 'utf8'), String(holder.pid));
    const second = spawnSync(process.execPath, ['--input-type=module', '-e', HOLD.replace("console.log('held'); process.stdin.resume();", ''), dir], { encoding: 'utf8' });
    assert.notEqual(second.status, 0); assert.match(second.stderr, new RegExp(`another server \\(process ${holder.pid}\\) already keeps the board`));
    assert.equal(fs.readFileSync(path.join(dir, 'board.lock'), 'utf8'), String(holder.pid), 'the refused one left the first one\'s lock alone');
  } finally { holder.stdin.end(); await new Promise(r => holder.once('exit', r)); }
  assert.ok(!fs.existsSync(path.join(dir, 'board.lock')), 'a process that ends cleanly gives the folder back');
  const b = createBoard(dir); b.release(); rm(dir);
});

test('a lock left by a process that is gone does not block a restart', () => {
  const dir = tmp(); const dead = spawnSync(process.execPath, ['-e', '']); // (its pid is free now)
  fs.writeFileSync(path.join(dir, 'board.lock'), String(dead.pid));
  const b = createBoard(dir); assert.equal(fs.readFileSync(path.join(dir, 'board.lock'), 'utf8'), String(process.pid)); b.release();
  assert.ok(!fs.existsSync(path.join(dir, 'board.lock')), 'released');
  fs.writeFileSync(path.join(dir, 'board.lock'), 'junk'); createBoard(dir).release(); // (a lock that names nobody is not a reason either)
  rm(dir);
});
