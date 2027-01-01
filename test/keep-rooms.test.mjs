// A battle in any room, written down, read back in another process, goes on there as it does here (src/sim/keep.js).
// The first, one a room, take seconds each: twenty seconds of every battle a room holds, up to 120 soldiers, in two processes. A battle has to be that far on for its bots, its flags, its waves and its wrecks to be in what is written.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { MAPS, DEV_MAPS, MODES, BATTLES, DIFF, MOVES, createWorld, stateHash, writeWorld, readWorld, copyWorld, twins, isArenaRoom, rootWorld, freezePart, grabBody, setCommand, emptyCommand, step, applyOps } from '../src/sim/index.js';
import { tableName } from '../src/sim/tables.js';
import { make, play, seconds } from './keep-play.mjs';

// sent: once it has them all, so that it plays while this process does
const elsewhere = (jobs, sent) => new Promise((res, rej) => { const p = spawn(process.execPath, [path.join(import.meta.dirname, 'keep-play.mjs')], { stdio: ['pipe', 'pipe', 'inherit'] }); let out = ''; p.stdout.on('data', d => { out += d; }); p.on('error', rej); p.on('close', c => (c ? rej(new Error(`the other process ended with ${c}`)) : res(JSON.parse(out)))); p.stdin.end(JSON.stringify(jobs), sent); });
// each written down as it is, played on here and there
async function goOn(rows) {
  const jobs = rows.map(({ cfg, w, from = 600, n = 10, hold }) => ({ cfg, from, n, hold, text: writeWorld(w) })); let there; await new Promise((sent, no) => { there = elsewhere(jobs, sent); there.catch(no); }); const here = rows.map(({ w }, i) => ({ at: stateHash(w), hashes: seconds(w, jobs[i].from, jobs[i].n, jobs[i].hold), end: writeWorld(w) })); there = await there;
  rows.forEach(({ name }, i) => { assert.ok(there[i].same, `${name}: what was read is not what was written`); assert.equal(there[i].at, here[i].at, name); assert.deepEqual(there[i].hashes, here[i].hashes, `${name}: they part`); assert.ok(there[i].end === here[i].end, `${name}: the worlds differ at the end, where no hash looks`); });
}

const ALL = [...Object.keys(MODES), ...BATTLES.keys(), 'versus', 'command', 'train'];
for (const map of [...Object.keys(MAPS), ...Object.keys(DEV_MAPS)]) test(`${map}: every battle it holds, read in another process ten seconds in, is the same battle ten seconds later`, async () => {
  const held = isArenaRoom(map) ? Object.keys(MODES).filter(m => m !== 'survival') : ALL; /* (a room made from data has no rules of its own: its armies, a minute and a half more, were all the same once, on 2027-01-01) */
  const rows = held.map(battle => ({ name: `${map}, ${battle}`, cfg: { map, battle } })).map(r => ({ ...r, w: make(r.cfg) })).filter(r => r.w.map === map); assert.ok(rows.length >= (Object.hasOwn(MAPS, map) ? held.length : 1));
  for (const r of rows) play(r.w, 0, 600); await goOn(rows);
});

test('what a player has in his hands goes on in the other process: two ropes, a body, a flag, a sword in the middle of its cut, a sword thrown', async () => {
  const at = (cfg, hold, stage) => { const w = make(cfg), s = w.pilots[0].soldier, foe = w.soldiers.find(o => o.army !== s.army); play(w, 0, 30); return { name: '', cfg, w, s, foe, hold, from: 0, ...stage(w, s, foe) }; };
  const until = (w, c, ok) => { for (let i = 0; i < 120 && !ok(); i++) { setCommand(w, 0, { ...emptyCommand(), ...(i ? c.on : { ...c.on, ...c.once }) }); step(w); } assert.ok(ok(), 'it never came to that'); };
  const duel = { map: 'steel', battle: 'duel', arms: 'blades' }, rows = [
    at({ map: 'steel', battle: 'duel' }, { line: 2 }, (w, s) => { s.hand = 'gun'; until(w, { on: { line: 2, aim: [0, 0, -1] } }, () => s.line && s.line2); return { name: 'ropes' }; }),
    at(duel, { grab: true }, (w, s, foe) => { foe.pos.copy(s.pos); foe.pos.z -= 1.2; freezePart(foe, 'torso', null); assert.ok(grabBody(s, foe)); return { name: 'a body' }; }),
    at({ map: 'sphere', battle: 'ctf' }, {}, (w, s) => { s.pos.copy(w.flags[1 - s.army.side].pos); s.vel.set(0, 0, 0); until(w, { on: {} }, () => s.carry); return { name: 'a flag' }; }),
    at(duel, { slash: false }, (w, s) => { s.pos.set(0, 0, 20); s.hand = 'blade'; until(w, { on: { aim: [0, 0, -1] }, once: { slash: true } }, () => s.arc && w.tick - s.arc.t0 >= 3); return { name: 'a cut' }; }),
    at(duel, {}, (w, s) => { s.pos.set(0, 0, 20); s.hand = 'blade'; until(w, { on: { aim: [0, 0, -1] }, once: { throw: true } }, () => w.blades.length); return { name: 'a thrown sword' }; }),
  ]; assert.ok(rows[1].s.hold === rows[1].foe); await goOn(rows);
});

test('a battle whose gravity and limits were changed by hand is read back with the code\'s own tables, and no table is written to', async () => {
  const cfg = { map: 'hull', battle: 'tdm', own: true, sandbox: true, arms: 'blades' }, w = make(cfg), tables = JSON.stringify([MODES, DIFF, MOVES]); play(w, 0, 60); applyOps(w, [{ op: 'gravity', g: 12 }, { op: 'endless' }]); play(w, 60, 60); assert.ok(w.gravity === 12 && w.def.scoreTo === Infinity);
  const b = readWorld(make(cfg), writeWorld(w)); assert.equal(b.mv, w.mv); assert.equal(b.def.scoreTo, Infinity); assert.equal(b.def.enemies, w.def.enemies); assert.equal(JSON.stringify([MODES, DIFF, MOVES]), tables, 'a table of the code was written to'); await goOn([{ name: 'by hand', cfg, w, from: 120, n: 3 }]);
});

test('a copy of a world shares the tables it came to after the two were made', () => {
  const cfg = { map: 'steel', battle: 'duel', own: true, sandbox: true, arms: 'blades' }, a = make(cfg), b = make(cfg), T = twins(a, b); for (const g of [12, 0]) { applyOps(a, [{ op: 'gravity', g }]); assert.equal(a.gravity, g); play(a, 0, 20); copyWorld(a, b, T); assert.equal(b.mv, a.mv); assert.equal(stateHash(play(b, 20, 60)), stateHash(play(a, 20, 60))); copyWorld(a, b, T); }
});

test('a battle in a hall of the city is read back inside it, with its way out', async () => {
  const cfg = { scene: 'open-sphere' }, w = make(cfg), c = { aim: [0, 0, 1], q: [0, 1, 0, 0], move: [0, 1] }; for (let i = 0; i < 1200 && !w.inner; i++) { setCommand(w, 0, { ...emptyCommand(), ...c }); step(w); } assert.ok(w.inner); play(w, 0, 60);
  const b = readWorld(make(cfg), writeWorld(w)); assert.ok(rootWorld(b.inner) === b, 'the way out is lost'); /* (not assert.equal: it would print two cities) */ await goOn([{ name: 'the hall', cfg, w, from: 60, n: 5 }]);
});

// (two worlds of their own hold the same object only where it belongs to the code)
test('everything of the code that a world points at has a name to be written by', () => {
  const held = w => { const was = new Map([[w, 'w']]); for (const [o, at] of was) for (const [k, v] of o instanceof Map ? o : ArrayBuffer.isView(o) ? [] : Object.entries(o)) if (v && typeof v === 'object' && !was.has(v)) was.set(v, `${at}.${k}`); return was; };
  for (const cfg of [{ map: 'steel', battle: 'duel' }, { map: 'sphere', battle: 'ctf' }, { map: 'hull', battle: 'survival' }, { map: 'deep', battle: 0 }, { map: 'dojo', battle: 'tdm' }, { map: 'playground', battle: 'duel', moves: 'weight' }, { map: 'city', battle: 'duel', reelRope: true, wallMoves: true }, { map: 'steel', battle: 'train' }]) {
    const a = held(play(make(cfg), 0, 200)), b = held(play(make(cfg), 0, 200)); assert.ok(a.size > 100); for (const [o, at] of a) if (b.has(o)) assert.ok(tableName(o), `${cfg.map}, ${cfg.battle}: ${at} has no name (src/sim/tables.js)`); }
});

test('a text that names a table the code does not have is refused', () => { const w = createWorld({ map: 'steel', battle: 'duel' }); for (const t of ['MODES.nothing', '__proto__', 7]) assert.throws(() => readWorld(w, JSON.stringify([['o', [['def', ['t', t]]]]])), /no world has that/); });
