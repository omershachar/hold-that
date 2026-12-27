// The sandbox's scenes (src/sim/scenes.js): staged moments kept as data, and restart, undo and a recording as replays of (scene, log).
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SCENES, SCENE, playScene, recordScene, replayScene, sceneOpsFit, sanitizeSbx, sandboxReset, stateHash, drainEvents, emptyCommand, GIANT } from '../src/sim/index.js';
import { SITUATIONS } from '../src/sandbox/situations.js';
import { startReplay } from '../src/sandbox/replay.js';
import { CASES } from '../src/sandbox/cases.js';
import { createWorld, step, setCommand } from '../src/sim/index.js';

let last = null; const keep = w => (last = w);
afterEach(() => { if (last) sandboxReset(last); last = null; }); // a scene's rule ops write the rules' tables: put them back after each test
const events = (scene, ticks) => { const out = []; keep(playScene(scene, [], { tick: SCENE[scene].tick + ticks, each: w => out.push(...drainEvents(w)) })); return out; };
const sbx = (t, ops) => ({ t, p: 0, c: { ...emptyCommand(), sbx: ops } });

test('every situation of the sandbox page is a scene with the same id and title', () => {
  assert.deepEqual(SITUATIONS.map(s => s.id).sort(), SCENES.map(s => s.id).sort());
  for (const s of SITUATIONS) assert.equal(s.title, SCENE[s.id].title, s.id);
});

test('a street is one game: every one the menu opens, and every one the test room shows with gravity, is played in the body with weight', () => {
  const page = fs.readFileSync(new URL('../src/client/main.js', import.meta.url), 'utf8'), opened = [...page.matchAll(/loadScene\('([\w-]+)'\)/g)].map(m => SCENE[m[1]]), street = s => ['city', 'playground'].includes(s.world.map) && s.world.gravity !== 0;
  const menu = opened.filter(street), room = CASES.map(c => c.scene).filter(street); assert.ok(menu.length >= 3 && room.length >= 3);
  for (const s of [...menu, ...room]) assert.equal(s.world.moves, 'weight', s.id);
});

test('every op of every scene survives the sanitizer unchanged and fits in one command', () => {
  for (const s of SCENES) { assert.ok(sceneOpsFit(s), s.id); assert.equal(s.world.sandbox, true, s.id); for (const ops of Object.values(s.ops)) assert.deepEqual(sanitizeSbx(ops), ops, s.id); }
});

test('every scene loads, every op it sends is done, and its hash is the same twice', () => {
  for (const s of SCENES) {
    const refused = [], a = keep(playScene(s, [], { each: w => refused.push(...drainEvents(w).filter(e => e.type === 'sbx' && !e.ok)) })); const h = stateHash(a); sandboxReset(a);
    const b = keep(playScene(s)); assert.deepEqual(refused, [], s.id); assert.equal(b.tick, s.tick + 1, s.id); assert.equal(stateHash(b), h, s.id); sandboxReset(b);
  }
});

test('the staged scenes do what their titles say: a shot sent back, a parry and a throw, a clash, a rope, a whip, a suit frozen whole', () => {
  const has = (id, ticks, f) => assert.ok(events(id, ticks).some(f), id);
  has('guard-shot', 200, e => e.type === 'freeze' && e.id === 6); // the shooter, by its own shot sent back
  has('parry', 120, e => e.type === 'throw' && e.id === 1);
  has('clash', 120, e => e.type === 'clash');
  has('rope-swing', 120, e => e.type === 'line' && e.id === 1);
  has('whip-guard', 140, e => e.type === 'whip' && e.id === 6);
  has('frozen-suit', 300, e => e.type === 'freeze' && e.id === 1 && e.full);
});

test('the rules\' tables are the rules\' own again after another scene takes the place of one that changed them', () => {
  const sight = GIANT.sight, w = playScene('forest', [sbx(70, [{ op: 'rule', key: 'GIANT.sight', value: 0 }])], { tick: 80 }); assert.equal(GIANT.sight, 0); playScene('duel-swing', [], { old: w }); assert.equal(GIANT.sight, sight);
});

test('a restart on the spot is the same world as a fresh start of the scene, whatever was done before it', () => {
  const fresh = stateHash(playScene('clash')), played = playScene('clash', [sbx(70, [{ op: 'bot', at: [0, 0, 0], side: 1 }]), { t: 80, p: 0, c: { ...emptyCommand(), move: [0, 1] } }], { tick: 200 });
  assert.notEqual(stateHash(played), fresh); assert.equal(stateHash(playScene('clash', [], { old: played })), fresh);
});

test('a recording is the scene, the seed and the log, and it replays to the same hashes', () => {
  const log = [sbx(64, [{ op: 'set', id: 1, frozen: true }]), { t: 70, p: 0, c: { ...emptyCommand(), move: [0, 1] } }];
  const { rec, w } = recordScene('parry', log, { tick: 300 }); assert.deepEqual(Object.keys(rec).sort(), ['hashes', 'kind', 'log', 'scene', 'seed', 'ticks', 'v', 'world']);
  assert.equal(rec.scene, 'parry'); assert.equal(rec.seed, w.seed); assert.equal(rec.hashes.length, 5);
  const back = replayScene(JSON.parse(JSON.stringify(rec))); assert.equal(back.ok, true); assert.equal(back.lastGood, 300); assert.equal(stateHash(back.w), stateHash(w));
  const bent = JSON.parse(JSON.stringify(rec)); bent.log[0].c.sbx[0].id = 6; assert.equal(replayScene(bent).diverged, 120, 'a log that differs is caught at the next hash');
});

test('a puppet stays where it is put until its keys move it, and keys are refused for a suit that is not a puppet', () => {
  const ev = [], scene = { ...SCENE.parry, ops: { 60: [...SCENE.parry.ops[60], { op: 'set', id: 0, cmd: { slash: true } }] } };
  const w = keep(playScene(scene, [], { tick: 100, each: w => ev.push(...drainEvents(w).filter(e => e.type === 'sbx')) }));
  assert.equal(w.soldiers[1].puppet, true); assert.ok(w.soldiers[1].pos.distanceTo(w.soldiers[1].pos.clone().set(-1.1, 14, 0)) < 0.01, 'the puppet stayed where it was put');
  assert.deepEqual(ev.filter(e => !e.ok).map(e => e.why), ['Only a puppet takes keys']);
});

test('the workbench\'s replay feeds a scene recording tick by tick and finds every hash equal', () => {
  const { rec, w } = recordScene('guard-shot', [], { tick: 240 }); sandboxReset(w);
  const r = startReplay(rec, { createWorld, stateHash }); while (!r.ended) { r.feed(); step(r.w); r.check(); } r.done();
  assert.equal(r.diverged, null); assert.equal(r.lastGood, 240);
});

test('grip gloves: put down somewhere else while his hands hold a wall, he takes the wall that is there, or none, and nothing breaks', () => {
  const w = playScene('city3'), s = w.pilots[0].soldier, t = w.stars.find(x => x.part === 'tower' && x.h.y > 14 && x.h.x > 8 && x.min.y < -79), c = { ...emptyCommand(), aim: [0, 0, -1], grab: true };
  const go = n => { for (let i = 0; i < n; i++) { setCommand(w, 0, c); step(w); } }, put = () => { s.pos.set(t.c.x, t.min.y + 6, t.max.z + 1.2); s.vel.set(0, 0, -2); s.contact = null; };
  put(); go(60); assert.ok(s.glove && s.contact); put(); go(60); assert.ok(s.glove && s.contact, 'held again'); s.pos.set(t.c.x, t.min.y + 6, t.max.z + 9); s.contact = null; go(1); assert.ok(!s.glove);
});
