// The star (createWorld's `star`, constants.STAR) and the showreel's clips made with it (src/sim/showreel.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, step, drainEvents, stateHash, armsOf, loadoutOf, SHOWREEL, REEL, reelRun, reelStars, reelClips, STAR } from '../src/sim/index.js';

const RERUN = 'the rules changed under the showreel: `mise run reel` keeps the clips that still hold and replaces the rest (tools/reel-rescout.mjs)';
const base = { battle: 'tdm', arms: 'mixed', seats: [], seed: 5 };
const run = (cfg, ticks) => { const w = createWorld(cfg), evs = []; for (let i = 0; i < ticks; i++) { step(w); evs.push(...drainEvents(w)); } return { w, evs }; };

test('A world asked for no star, or for one in words that mean nothing, plays as a world never asked', () => {
  const plain = stateHash(run(base, 300).w);
  for (const star of [false, null, 'yes', 3]) { const { w } = run({ ...base, star }, 300); assert.equal(w.star, null); assert.equal(stateHash(w), plain); }
});

test('The star is one suit of side 0 carrying the rifle, the gun, the blade and grenades, and nobody else can be issued its arms', () => {
  const w = createWorld({ ...base, star: true }), s = w.soldiers[w.star];
  assert.equal(s.army.side, STAR.side); assert.equal(s.idx, STAR.idx); assert.equal(armsOf(w, s), 'star'); assert.deepEqual(loadoutOf(w, s).carries, ['m24', 'gun', 'blade', 'grenade']);
  assert.equal(s.hand, 'm24'); assert.equal(s.grenades, 3); assert.equal(s.blade, true); assert.deepEqual(reelStars(w), [s.id]);
  assert.equal(w.soldiers.filter(x => armsOf(w, x) === 'star').length, 1);
  assert.equal(createWorld({ ...base, arms: 'star' }).arms, 'standard');
});

test('A star asked for on the other side with other arms is that, and a side or arms that do not exist are side 0 and the star\'s own', () => {
  const o = createWorld({ ...base, star: { side: 1, arms: 'grenadier' } }), t = o.soldiers[o.star];
  assert.equal(t.army.side, 1); assert.equal(armsOf(o, t), 'grenadier'); assert.equal(t.grenades, 2);
  const w = createWorld({ ...base, star: { side: 7, arms: 'cannon' } }), s = w.soldiers[w.star];
  assert.equal(s.army.side, 0); assert.equal(armsOf(w, s), 'star');
});

test('A world with a pilot in it, with gravity, or with the Drift has no star', () => {
  assert.equal(createWorld({ ...base, seats: [0], star: true }).star, null);
  assert.equal(createWorld({ battle: 'duel', map: 'forest', seats: [], seed: 5, star: true }).star, null);
  assert.equal(createWorld({ battle: 'survival', seats: [], seed: 5, star: true }).star, null);
});

test('In a world with a star the grenadier bots throw grenades, and in a world without one no bot does', () => {
  // (a minute: under the knife the first grenadier's throw on this seed comes at 51 s)
  assert.equal(run(base, 3600).evs.filter(e => e.type === 'grenade').length, 0);
  const { w, evs } = run({ ...base, star: true }, 3600); assert.ok(evs.some(e => e.type === 'grenade' && e.id !== w.star));
});

test('The star is a sniper: in a minute it fires the rifle far more than the gun, launches again and again, and each landing is a perch moment', () => {
  // (bodies stay out 20 s here, as they did before they stayed 60: at 60 a minute of this battle has too few live suits left to count the star's hits by; it fired the rifle 4 times of 4)
  const r = reelRun({ ...base, star: true, botRespawn: 20 }, 5, 3600), st = r.stars[0], shots = st.moments.filter(m => m.kind === 'hit'), rifle = shots.filter(m => m.weapon === 'm24').length;
  assert.ok(rifle >= 5 && rifle > 3 * (shots.length - rifle), `${rifle} rifle hits of ${shots.length}`); assert.ok(st.launches >= 6, `${st.launches} launches`);
  const perches = st.moments.filter(m => m.kind === 'perch'); assert.ok(perches.length >= 4 && perches.every(m => m.perch === true));
  const k = st.kills[0]; assert.equal(k.weapon, 'm24'); assert.ok(k.range > 0);
});

test('The star is the star in a drill as well, where nobody comes back', () => {
  const r = reelRun({ battle: 0, team: [8, 16], arms: 'mixed', seats: [], star: true }, 5, 2400), st = r.stars[0];
  assert.ok(st.kills.length > 0 && st.launches > 0, `${st.kills.length} kills, ${st.launches} launches`); assert.ok(!st.moments.some(m => m.kind === 'up'));
});

test('A clip is cut round the star\'s kills, with a lead and a tail, never shorter than the least; and there is none where the star has something frozen or two kills are at the enemy\'s door', () => {
  const hz = REEL.hz, kill = (t, weapon, more) => ({ t, kind: 'kill', by: 1, on: 7, weapon, range: 30, flying: false, at: [t, 0, 0], ...more }), launch = t => ({ t, kind: 'launch', by: 1, speed: 10 });
  const kills = [kill(1000, 'gun'), kill(1300, 'm24'), kill(4000, 'm24'), kill(5200, 'm24', { fresh: true }), kill(5300, 'm24', { home: true })];
  const st = { id: 1, fire: [1000, 1010], hurt: [[3900, 3950]], kills, moments: [launch(900), ...kills.slice(0, 2), launch(3950), kills[2], launch(5100), ...kills.slice(3)] };
  const clips = reelClips({ ticks: 6000, decided: null }, st), c = clips[0];
  assert.equal(c.from, 1000 - REEL.clip.lead * hz); assert.equal(c.to, c.from + REEL.clip.least * hz); assert.deepEqual(c.by, { gun: 1, m24: 1 }); assert.deepEqual(c.needs, ['m24', 'gun']); assert.equal(c.fire, 2); assert.equal(c.rifleRange, 30);
  assert.ok(!clips.some(x => x.from <= 4000 && x.to >= 4000), 'the kill made with something frozen is in no clip'); assert.ok(!clips.some(x => x.from <= 5200 && x.to >= 5200), 'nor the two at the door');
});

test('A clip with no rifle kill, with no launch, or with the rifle making under half its kills is no clip', () => {
  const kill = (t, weapon) => ({ t, kind: 'kill', by: 1, on: 7, weapon, range: 30, flying: false, at: [t, 0, 0] }), cut = (kills, launch) => reelClips({ ticks: 6000, decided: null }, { id: 1, fire: [], hurt: [], kills, moments: [...(launch ? [{ t: 900, kind: 'launch', by: 1 }] : []), ...kills] });
  assert.equal(cut([kill(1000, 'gun')], true).length, 0); assert.equal(cut([kill(1000, 'm24')], false).length, 0); assert.equal(cut([kill(1000, 'gun'), kill(1050, 'blade'), kill(1100, 'm24')], true).length, 0);
  assert.ok(cut([kill(1000, 'm24')], true).length > 0);
});

test('The showreel replays: in every clip the star puts out the same suits with the same weapons at the same ticks, and the world is at the recorded hash when the clip ends', () => {
  const groups = new Map(); for (const c of SHOWREEL.clips) { const k = JSON.stringify([c.config, c.seed]); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
  const kills = (ms, c) => ms.filter(x => x.kind === 'kill' && x.t >= c.from && x.t <= c.to).map(x => `${x.t}:${x.on}:${x.weapon}`);
  for (const list of groups.values()) {
    const r = reelRun(list[0].config, list[0].seed, Math.max(...list.map(c => c.to)), { hashAt: list.map(c => c.to) });
    for (const c of list) { const st = r.stars.find(s => s.id === c.star); assert.ok(st, RERUN); assert.deepEqual(kills(st.moments, c), kills(c.moments, c), RERUN); assert.equal(r.hashes[c.to], c.hash, RERUN); }
  }
});

test('The showreel is 6 to 12 clips of 8 to 20 s, each with a rifle kill and a launch, at most one kill at the enemy\'s door, the star never frozen, and no two telling the same weapon story', () => {
  const C = REEL.clip, hz = REEL.hz, clips = SHOWREEL.clips; assert.ok(clips.length >= 6 && clips.length <= 12, `${clips.length} clips`);
  for (const c of clips) { const secs = (c.to - c.from) / hz, kills = c.moments.filter(m => m.kind === 'kill'); assert.ok(secs >= C.least && secs <= C.most, `${secs} s`); assert.ok(c.from <= C.latest); assert.ok(c.config.star);
    assert.ok(kills.some(k => k.weapon === 'm24')); assert.ok(kills.every(k => k.weapon && k.range >= 0)); assert.ok(c.moments.some(m => m.kind === 'launch')); assert.ok(kills.filter(k => k.fresh || k.home).length <= C.door);
    assert.ok(!c.moments.some(m => m.kind === 'down' || (m.kind === 'struck' && m.part))); }
  for (let i = 2; i < clips.length; i++) assert.ok(clips[i - 1].score >= clips[i].score, 'best first, after the opener');
  const story = c => [...Object.keys(c.by).sort(), ...c.shows.filter(k => k === 'pass' || k === 'grenade' || k === 'swing' || k === 'air')].join('+'); assert.equal(new Set(clips.map(story)).size, clips.length);
  assert.equal(SHOWREEL.seed, clips[0].seed); assert.equal(SHOWREEL.star, clips[0].star); assert.equal(SHOWREEL.moments, clips[0].moments);
});

test('The reel opens on the star seen clear with a rifle kill in its first 4 s, at least half its kills are the rifle\'s from over 25 m on average, and it still shows a cut in flight, a gun kill and a grenade', () => {
  const C = REEL.clip, clips = SHOWREEL.clips, first = clips[0], kills = clips.flatMap(c => c.moments.filter(m => m.kind === 'kill')), rifle = kills.filter(k => k.weapon === 'm24');
  assert.equal(first.opens, true); assert.ok(first.moments.some(m => m.kind === 'kill' && m.weapon === 'm24' && m.t <= first.from + C.open * REEL.hz));
  assert.ok(rifle.length * 2 >= kills.length, `${rifle.length} of ${kills.length}`); assert.ok(rifle.reduce((n, k) => n + k.range, 0) / rifle.length > C.long);
  for (const k of ['pass', 'gun', 'grenade']) assert.ok(clips.some(c => c.shows.includes(k)), `${k}: ${RERUN}`);
  assert.ok(clips.some(c => c.moments.some(m => m.kind === 'perch' && m.perch)), 'a landing'); assert.ok(clips.some(c => c.moments.some(m => m.kind === 'near')), 'the enemy shoots at the star in a clip');
});

