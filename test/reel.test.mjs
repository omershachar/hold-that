// The title's showreel (src/client/reel.js): the clips it plays, the shots the director cuts each into, and where the rig puts the camera, measured on the recorded battle with no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { SHOWREEL as RECORDED, createWorld, step, drainEvents, stateHash } from '../src/sim/index.js';
import { planReel, shotAt, makeDirector, strikes, reelClips, reelPicked, reelProgramme, clipWorld, catchUp, menuRect, reelSafe, reelFov, reelProject, reelSize, reelLens, makeRig, rigStep, reelClearance, reelIntoLight, reelSees, reelBlocked, reelFirst, reelFlights, reelWalled, haloFade, clipKey, CUT, PICK, PLAY, RIG, REEL_PLAY as LISTED, REEL_SHOTS, REEL_SECONDS } from '../src/client/reel.js';

// REEL_TRY: a JSON file { reel, play, alone } judged in place of the recording and REEL_PLAY (tools/reel-rescout.mjs tries clips with it). alone: one clip, of which what is asked of the whole reel
// (two clips or more, REEL_SECONDS of film, every weapon, a cut every CUT.pace s and both suits at four strikes in five on average over it) is not; every other rule of the picture still is.
// The whole reel is then run without REEL_TRY
const TRY = process.env.REEL_TRY ? JSON.parse(readFileSync(process.env.REEL_TRY, 'utf8')) : null, SHOWREEL = TRY ? TRY.reel : RECORDED, REEL_PLAY = TRY ? TRY.play : LISTED, ALONE = !!(TRY && TRY.alone);

// CLIPS: the clips the title plays, each from a battle of its own, each with a director of its own. C0, D: the first of them
const sec = x => Math.round(x * CUT.hz);
const CLIPS = reelClips(SHOWREEL), DIRS = CLIPS.map(c => makeDirector(c)), C0 = CLIPS[0], D = DIRS[0];
const VIEWS = [{ name: 'desktop 1280x720', w: 1280, h: 720, touch: false }, { name: 'phone upright 390x844', w: 390, h: 844, touch: true }, { name: 'phone on its side 844x390', w: 844, h: 390, touch: true }];

/* ---------- the clips ---------- */
test('The title plays the recording\'s clips, each 8 to 25 seconds with its own battle and star and a strike by that star, and each ends within 1.5 seconds of its last one', t => {
  assert.equal(CLIPS.length, SHOWREEL.clips.length); assert.ok(CLIPS.length >= (ALONE ? 1 : 2), `${CLIPS.length} clips`);
  CLIPS.forEach((c, i) => {
    const len = (c.to - c.from) / CUT.hz, s = strikes(c), raw = SHOWREEL.clips[i]; assert.ok(len >= 8 && len <= 25.01, `clip ${i} lasts ${len} s`); assert.ok(s.length >= 1, `clip ${i} has no strike`);
    assert.ok(c.to - s[s.length - 1].t <= sec(PICK.post) || len <= PICK.least + 0.01, `clip ${i} runs ${(c.to - s[s.length - 1].t) / CUT.hz} s after its last strike`);
    assert.deepEqual(c.config, raw.config); assert.equal(c.seed, raw.seed); assert.equal(c.star, raw.star); assert.equal(c.from, raw.from); assert.ok(c.to <= raw.to); assert.equal(DIRS[i].star, raw.star);
  });
  const P = reelProgramme(CLIPS), total = CLIPS.reduce((n, c) => n + (c.to - c.from) / CUT.hz, 0);
  t.diagnostic(`${CLIPS.length} clips, ${total.toFixed(1)} s once through, ${(P.length / CLIPS.length).toFixed(2)} times through in ${REEL_SECONDS} s (${P.length} plays)`);
  assert.deepEqual(reelClips(SHOWREEL), CLIPS); assert.deepEqual(reelClips({ config: {}, seed: 1, star: 1, moments: [] }), [], 'a recording with no clips plays nothing');
});

test('A recording that names its own clips plays those, in its order, each from its own battle, with what it leaves out taken from the recording and a quiet tail cut off', () => {
  const m = [{ t: 700, kind: 'kill', by: 4, on: 9, weapon: 'blade' }, { t: 900, kind: 'launch', by: 4 }];
  const own = reelClips({ config: { battle: 0 }, seed: 5, star: 1, clips: [{ config: { battle: 'ctf' }, seed: 9, star: 4, from: 600, to: 1500, moments: m, hash: 'x' }, { from: 0, to: 600, moments: [] }] });
  assert.equal(own.length, 2); assert.deepEqual(own[0].config, { battle: 'ctf' }); assert.equal(own[0].seed, 9); assert.equal(own[0].star, 4); assert.equal(own[0].from, 600);
  assert.equal(own[0].to, 600 + sec(PICK.least), 'it ends 1.5 s after the strike, but not under 8 s'); assert.deepEqual(own[1].config, { battle: 0 }); assert.equal(own[1].seed, 5); assert.equal(own[1].star, 1); assert.equal(own[1].to, 600);
});

test('The clips played in turn cover 180 seconds with no clip shorter than 8, and the one that is on at 180 plays to its end', () => {
  const P = reelProgramme(CLIPS), last = P[P.length - 1];
  assert.equal(P[0].at, 0); P.forEach((p, i) => { assert.ok(p.len >= 8, `play ${i} lasts ${p.len} s`); assert.equal(p.clip, i % CLIPS.length); if (i) assert.ok(Math.abs(p.at - (P[i - 1].at + P[i - 1].len)) < 1e-9); });
  assert.ok(last.at < REEL_SECONDS && last.at + last.len >= REEL_SECONDS); assert.deepEqual(reelProgramme([{ from: 0, to: 10800 }]), [{ clip: 0, at: 0, len: 180 }]);
});

test('Catching up in slices reaches exactly the clip\'s first tick, on the same hash as a world stepped straight there, and leaves no event behind to be heard', () => {
  const c = CLIPS.find(x => x.from > 1200 && x.from < 4000) || CLIPS[CLIPS.length - 1], w = clipWorld(c); let calls = 0; assert.equal(w.tick, 0);
  while (!catchUp(w, c.from, { ticks: 600 })) { calls++; assert.ok(w.tick === calls * 600 && w.tick < c.from, `a slice went to ${w.tick}`); assert.equal(drainEvents(w).length, 0); }
  assert.equal(w.tick, c.from); assert.equal(calls, Math.max(0, Math.ceil(c.from / 600) - 1)); assert.equal(drainEvents(w).length, 0);
  const straight = createWorld({ ...c.config, seed: c.seed }); for (let i = 0; i < c.from; i++) step(straight);
  assert.equal(stateHash(w), stateHash(straight));
  assert.equal(catchUp(w, c.from, { ticks: 600 }), true); assert.equal(w.tick, c.from); // (there already: not a tick more)
  // a clock stops a slice early, and is looked at every tick: a phone's 3 ms is not 16 ticks long
  const slow = clipWorld(c); let t = 0; assert.equal(catchUp(slow, 600, { ticks: 600, ms: 4, now: () => (t += 5) }), false); assert.equal(slow.tick, 1);
  // a run of kills 0.9 s apart for 20 s leaves no room for a cut: the shoulder shot is still cut, at CUT.run seconds at most
  const run = makeDirector({ star: 1, from: 0, to: 1500, moments: Array.from({ length: 24 }, (x, i) => ({ t: 150 + i * 54, kind: 'kill', by: 1, on: 6 + i % 4, weapon: 'gun' })) }); for (const x of run.shots) assert.ok((x.t1 - x.t0) / CUT.hz <= CUT.run, `a shot of ${(x.t1 - x.t0) / CUT.hz} s`); assert.ok(run.shots.length >= 3);
});

/* ---------- the director ---------- */
// PLAYS: the places in the recording of the clips the title plays, in the order it plays them (REEL_PLAY names them by seed and battle)
const PICKED = reelPicked(CLIPS, REEL_PLAY), PLAYS = PICKED.map(c => CLIPS.indexOf(c)), lenOf = s => (s.t1 - s.t0) / CUT.hz;

test('A film runs from its clip\'s first tick to its last with no gap and knows four shots: shoulder, impact, leap, close. Every shot but an impact lasts 3 s or more (a leap 6.5 at most, a close 9; a shoulder shot is cut at 7 where no kill is in the way and holds a run of kills for up to 12); an impact lasts 1.25 s, starts 3 ticks before its kill and has a shoulder shot on the star either side; a clip has one leap at most, never as its first shot and never over 1.5 s before its launch, a close shot only for a blade, and a cut every 4 s or fewer', t => {
  const by = {}, holds = [];
  CLIPS.forEach((c, i) => {
    const d = DIRS[i]; assert.equal(d.shots[0].t0, c.from); assert.equal(d.shots[d.shots.length - 1].t1, c.to); assert.equal(d.from, c.from); assert.equal(d.to, c.to);
    d.shots.forEach((s, n) => {
      const len = lenOf(s), p = d.shots[n - 1], q = d.shots[n + 1]; if (n) assert.equal(s.t0, p.t1, `clip ${i}: a gap at ${s.t0}`); assert.ok(REEL_SHOTS.includes(s.kind), s.kind); by[s.kind] = (by[s.kind] || 0) + 1; holds.push(len);
      if (s.kind === 'impact') { assert.equal(s.kills.length, 1); assert.equal(s.t0, s.kills[0].t - CUT.ahead); assert.ok(len >= 1 && len <= 1.5, `an impact of ${len} s`); assert.equal(s.on, s.kills[0].on); assert.equal(s.look, c.star); assert.equal(p.kind, 'shoulder'); assert.equal(q.kind, 'shoulder'); assert.ok(s.kills[0].range >= CUT.long); return; }
      assert.equal(s.on, c.star); assert.ok(len >= CUT.min && len <= (s.kind === 'leap' ? CUT.leap : s.kind === 'shoulder' ? CUT.run : CUT.most), `clip ${i}: ${s.kind} at ${s.t0} lasts ${len} s`);
      if (s.kind === 'close') assert.ok(s.kills.some(k => k.weapon === 'blade'), `clip ${i}: a close shot at ${s.t0} with no blade in it`); if (s.kind === 'leap') { assert.ok(s.path && s.path.t >= s.t0 && s.path.t < s.t1); assert.ok(s.t0 >= c.from + sec(CUT.min), `clip ${i} opens on a leap`); assert.ok(s.path.t - s.t0 <= sec(1.5), `clip ${i}: the leap starts ${(s.path.t - s.t0) / CUT.hz} s before its launch`); }
    });
    assert.ok(d.shots.filter(s => s.kind === 'leap').length <= 1, `clip ${i}: two leaps`);
  });
  assert.deepEqual(REEL_SHOTS, ['shoulder', 'impact', 'leap', 'close']); const all = CLIPS.reduce((n, c) => n + (c.to - c.from) / CUT.hz, 0); assert.ok(all / holds.length >= CUT.pace, `a cut every ${all / holds.length} s`);
  t.diagnostic(`all ${CLIPS.length} clips: ${holds.length} shots (${Object.entries(by).map(([k, n]) => `${k} ${n}`).join(', ')}), the mean ${(holds.reduce((a, b) => a + b, 0) / holds.length).toFixed(1)} s`);
});

test('Every strike is inside a shot that is with the star or with its victim and looks at the other; a blade\'s kill is in a close shot that started a second or more before it; no shot but an impact is cut to in the half second before a strike or left in the half second after; a film opens on the star', t => {
  let blades = 0;
  CLIPS.forEach((c, i) => {
    const d = DIRS[i]; assert.equal(d.at(c.from).on, c.star); assert.equal(d.at(c.from + sec(2)).on, c.star);
    for (const k of strikes(c)) {
      const s = d.at(k.t), plan = d.shots.find(x => x.t0 === s.t0); assert.ok(s.on === c.star || s.on === k.on, `clip ${i}: the strike at ${k.t} is in a ${s.kind} shot on ${s.on}`); assert.ok(plan.kills.some(x => x.t === k.t));
      if (k.on != null) assert.ok([s.on, s.look].includes(k.on) && [s.on, s.look].includes(c.star), `clip ${i}: the strike at ${k.t}: the shot is on ${s.on} and looks at ${s.look}`);
      if (s.kind !== 'impact') assert.ok(s.t0 <= Math.max(c.from, k.t - sec(0.5)) && s.t1 >= Math.min(c.to, k.t + sec(0.5)), `clip ${i}: the strike at ${k.t} in ${s.t0}-${s.t1}`);
      if (k.weapon === 'blade' && k.on != null) { blades++; assert.equal(s.kind, 'close', `clip ${i}: a blade's kill at ${k.t} in a ${s.kind} shot`); assert.ok(s.t0 <= Math.max(c.from, k.t - sec(1)), `clip ${i}: the close shot starts ${(k.t - s.t0) / CUT.hz} s before the blade at ${k.t}`); }
    }
  });
  t.diagnostic(`${blades} blade strikes, each in a close shot`);
});

test('In a shot of several kills the view turns to the next enemy after the last has frozen, sooner when the next kill is near, and a grenade that hit nobody looks at the enemy of the kill beside it', () => {
  const kills = [{ t: 600, on: 7, weapon: 'gun' }, { t: 700, on: 8, weapon: 'gun' }, { t: 720, on: null, weapon: 'grenade' }, { t: 830, on: 9, weapon: 'gun' }, { t: 838, on: 6, weapon: 'gun' }], plan = [{ t0: 0, t1: 1500, kind: 'shoulder', on: 2, look: 7, kills }], at = t => shotAt(plan, t, 2);
  // 100 ticks to the next kill: 1.5 s are left for the turn, so the view leaves 10 ticks after the kill; 114 and more: the whole 0.4 s; 8 ticks: at the kill itself
  assert.equal(at(600).look, 7); assert.equal(at(609).look, 7); assert.equal(at(610).look, 8); assert.equal(at(610).then, 9); assert.equal(at(700).look, 8); assert.equal(at(700 + sec(CUT.least)).look, 9, 'the grenade thrown at nobody looks at the next enemy');
  assert.equal(at(830).look, 9); assert.equal(at(837).look, 9); assert.equal(at(838).look, 6); assert.equal(at(838).then, null); assert.equal(at(600).n, 5); assert.equal(at(600).on, 2);
  // kills two seconds apart, on and on: the shoulder holds them, several a shot, and is never cut in the 1.2 s before one or the 0.6 s after
  const long = makeDirector({ star: 1, from: 0, to: 1500, moments: [300, 420, 540, 660, 780, 900, 1020, 1140, 1260].map((t, i) => ({ t, kind: 'kill', by: 1, on: 6 + i % 4, weapon: 'gun' })) });
  assert.ok(long.shots.length >= 3 && long.shots.length <= 6, `${long.shots.length} shots`);
  for (const x of long.shots) { assert.equal(x.kind, 'shoulder'); assert.ok(x.kills.length >= 1 && lenOf(x) >= CUT.min && lenOf(x) <= CUT.run, `${x.kills.length} kills in ${lenOf(x)} s`); if (x.t0) for (const k of [300, 420, 540, 660, 780, 900, 1020, 1140, 1260]) assert.ok(!(x.t0 > k - sec(CUT.lead) && x.t0 <= k + sec(CUT.after)), `a cut at ${x.t0} beside the kill at ${k}`); }
});

test('The same tick gives the same shot every time, from a director made again', () => {
  const again = makeDirector(C0); assert.deepEqual(again.shots, D.shots);
  for (let t = C0.from; t <= C0.to; t += 7) assert.deepEqual(again.at(t), D.at(t));
  const k = strikes(C0)[0], one = shotAt(planReel(C0), k.t, C0.star), two = D.at(k.t); for (const key of ['kind', 'on', 'look', 't0', 't1', 'n', 'then']) assert.equal(one[key], two[key]);
});

test('A blade\'s cut is filmed close, a rifle\'s kill and a grenade from the shoulder, a flight with a kill in it as a leap, and a cut that is also the kill is one strike', () => {
  const c = { star: 2, from: 0, to: 2700, moments: [
    { t: 300, kind: 'launch', by: 2 }, { t: 400, kind: 'cut', by: 2, on: 7 }, { t: 400, kind: 'kill', by: 2, on: 7, weapon: 'blade' },
    { t: 900, kind: 'grenade', by: 2 }, { t: 960, kind: 'kill', by: 2, on: 8, weapon: 'grenade' }, { t: 1500, kind: 'kill', by: 2, on: 9, weapon: 'm24', range: 40 },
    { t: 1900, kind: 'launch', by: 2, at: [0, 0, 0] }, { t: 2000, kind: 'kill', by: 2, on: 6, weapon: 'm24', range: 12 }, { t: 2080, kind: 'perch', perch: true, by: 2, at: [20, 0, 0] }, { t: 2500, kind: 'throw', by: 2 }, { t: 2600, kind: 'kill', by: 5, on: 2 }] };
  const s = strikes(c); assert.deepEqual(s.map(k => [k.t, k.on, k.weapon]), [[400, 7, 'blade'], [960, 8, 'grenade'], [1500, 9, 'm24'], [2000, 6, 'm24'], [2500, null, 'throw']]);
  assert.deepEqual(reelFlights(c).map(x => [x.t, x.t1]), [[1900, 2080]], 'a launch with no perch after it is no flight');
  const d = makeDirector(c), at = t => d.at(t);
  assert.equal(at(400).kind, 'close'); assert.equal(at(400).look, 7); assert.equal(at(960).kind, 'shoulder'); assert.equal(at(960).look, 8); assert.ok(['shoulder', 'impact'].includes(at(1500).kind));
  assert.equal(at(2000).kind, 'leap'); assert.deepEqual(at(2000).path.b, [20, 0, 0]); assert.equal(at(2000).look, 6); assert.equal(at(2500).on, 2);
  for (const x of d.shots) if (x.kind !== 'impact') assert.ok(lenOf(x) >= CUT.min && lenOf(x) <= CUT.most, `${x.kind} at ${x.t0} lasts ${lenOf(x)} s`);
});

/* ---------- the screen ---------- */
test('The menu\'s rectangle is the built page\'s at each size, and the action\'s part of the screen never overlaps it', () => {
  assert.deepEqual(menuRect(390, 844, true), { x: 20, y: 219, w: 354, h: 543 }); // (as tools/advert/reel.cjs measured `#title .title-col` on the built page)
  const desk = menuRect(1280, 720), side = menuRect(844, 390, true); assert.deepEqual([desk.x, desk.y, desk.w], [64, 36, 460]); assert.deepEqual([Math.round(side.x), side.y, side.w], [42, 10, 540]);
  for (const v of VIEWS) {
    const m = menuRect(v.w, v.h, v.touch), s = reelSafe(v.w, v.h, v.touch); assert.ok(s.w >= 160 && s.h >= 120, `${v.name}: ${JSON.stringify(s)}`); assert.ok(s.x >= 0 && s.y >= 0 && s.x + s.w <= v.w && s.y + s.h <= v.h);
    assert.ok(s.x >= m.x + m.w || s.x + s.w <= m.x || s.y >= m.y + m.h || s.y + s.h <= m.y, `${v.name}: the action's part ${JSON.stringify(s)} is under the menu ${JSON.stringify(m)}`);
  }
  assert.equal(reelSafe(390, 844, true).h, 207); assert.deepEqual(reelSafe(0, 0), { x: 0, y: 0, w: 1, h: 1 }); assert.equal(reelFov(40, 16 / 9), 40); assert.ok(reelFov(40, 0.46) > 70 && reelFov(40, 0.46) <= 100); assert.equal(reelFov(90, 0.3), 100);
});

/* ---------- the rig: every clip played tick by tick, at three screens ---------- */
// One pass over each clip's world, a rig a screen. Counted over the clips the title plays: where the star lands each tick and how high, how fast the view turns inside a shot, every cut the
// camera really makes and how long it then holds, how near the camera is to a wall, a star or the hero, whether it looks into a gate's light, at a wall or past something onto its subject,
// and at each strike where its subject is and how high. Counted for every clip of the recording: the share of frames with the star PLAY.px high, which is what picks the clips
function playAll() {
  const T = VIEWS.map(v => ({ v, n: 0, on: 0, clear: 0, turn: 0, near: Infinity, hero: Infinity, light: 0, hidden: 0, strikes: [], cuts: [], holds: [], rolls: [], opens: [], domes: [], heights: [], share: [], blocked: 0, edge: 0, edgeMost: 0, walled: 0, walls: 0, leaps: [], kinds: {}, hid: {}, edgeAt: '', per: CLIPS.map(() => ({ n: 0, big: 0, hero: Infinity })) }));
  const fw = new THREE.Vector3(), rt = new THREE.Vector3(), up = new THREE.Vector3(), bp = new THREE.Vector3();
  CLIPS.forEach((c, ci) => {
    const d = DIRS[ci], w = clipWorld(c), rigs = VIEWS.map(() => makeRig()), was = VIEWS.map(() => null), ks = strikes(c), played = PLAYS.includes(ci); catchUp(w, c.from); for (const S of T) { S.last = null; S.edge = 0; }
    while (w.tick < c.to) {
      step(w); drainEvents(w); const sh = d.at(w.tick), star = w.soldiers[c.star];
      VIEWS.forEach((v, i) => {
        const g = rigStep(rigs[i], w, sh, c.star, 1 / CUT.hz, v), S = T[i], m = menuRect(v.w, v.h, v.touch), p = reelProject(star.pos, g), seen = p.front && p.x >= 0 && p.x <= v.w && p.y >= 0 && p.y <= v.h, px = p.front ? reelSize(RIG.suit, p.depth, g) : 0, P = S.per[ci], far = g.eye.distanceTo(star.pos);
        P.n++; if (seen && px >= PLAY.px) P.big++; P.hero = Math.min(P.hero, far); if (!played) { was[i] = (was[i] || g.quat.clone()).copy(g.quat); return; }
        S.n++; if (seen) S.on++; if (seen && !(p.x >= m.x && p.x <= m.x + m.w && p.y >= m.y && p.y <= m.y + m.h)) S.clear++; S.hero = Math.min(S.hero, far); S.kinds[g.kind] = (S.kinds[g.kind] || 0) + 1;
        // the roll: how far the picture's right is from level, where the view is not straight up or down; the opening frame's line to the star; a burst's distance; the star's height
        fw.set(0, 0, -1).applyQuaternion(g.quat); if (Math.abs(fw.y) < 0.9) { rt.set(1, 0, 0).applyQuaternion(g.quat); up.set(0, 1, 0).applyQuaternion(g.quat); S.rolls.push(Math.abs(Math.atan2(rt.y, up.y)) * 180 / Math.PI); }
        if (w.tick === c.from + 1) S.opens.push({ clip: ci, blocked: reelBlocked(g, w), sees: reelSees(g), on: g.on.id }); if (reelBlocked(g, w)) S.blocked++;
        if (sh.burst && w.tick >= sh.burst.t && w.tick <= sh.burst.t + 20) S.domes.push(g.eye.distanceTo(bp.fromArray(sh.burst.at)));
        if (seen) S.heights.push(px); if (seen && g.kind === 'shoulder') S.share.push(px / g.safe.h);
        // the star cut by the screen's edge: in front, and its body (its height, 0.4 of that wide) partly on the screen and partly off it. Not in a leap, where it flies past the camera
        { const h = px / 2, bw = px * 0.2, some = p.front && p.x + bw > 0 && p.x - bw < v.w && p.y + h > 0 && p.y - h < v.h, all = p.front && p.x - bw >= 0 && p.x + bw <= v.w && p.y - h >= 0 && p.y + h <= v.h; S.edge = some && !all && g.kind !== 'leap' ? S.edge + 1 : 0; if (S.edge > S.edgeMost) { S.edgeMost = S.edge; S.edgeAt = `${g.kind}, clip ${ci} at ${((w.tick - c.from) / CUT.hz).toFixed(1)} s`; } if (!reelSees(g)) S.hid[g.kind] = (S.hid[g.kind] || 0) + 1; }
        if (w.tick % 6 === 0) { S.walls++; if (reelWalled(g)) S.walled++; }
        S.near = Math.min(S.near, reelClearance(w, g.eye)); if (reelIntoLight(g)) S.light++; if (!reelSees(g)) S.hidden++;
        // every cut the camera makes, the director's or its own, and how long the shot before it was held
        if (g.cut) { if (S.last) S.holds.push({ clip: ci, kind: S.last.kind, len: (w.tick - S.last.tick) / CUT.hz }); S.last = { tick: w.tick, kind: g.kind }; S.cuts.push({ clip: ci, tick: w.tick, kind: g.kind, own: sh.t0 !== w.tick && w.tick !== c.from + 1 }); if (g.kind === 'leap') S.leaps.push({ clip: ci, eye: g.eye.clone(), moved: 0, first: px, most: px, n: 0, seen: 0 }); }
        else S.turn = Math.max(S.turn, was[i].angleTo(g.quat) * 180 / Math.PI * CUT.hz);
        if (g.kind === 'leap') { const L = S.leaps[S.leaps.length - 1]; L.moved = Math.max(L.moved, L.eye.distanceTo(g.eye)); L.n++; if (seen) { L.seen++; L.most = Math.max(L.most, px); } }
        if (w.tick === c.to) S.holds.push({ clip: ci, kind: S.last.kind, len: (w.tick - S.last.tick) / CUT.hz });
        was[i] = (was[i] || g.quat.clone()).copy(g.quat);
        for (const k of ks) if (k.t === w.tick) {
          const sp = reelProject(g.on.pos, g), f = g.safe, o = g.look ? reelProject(g.look.pos, g) : null, h = reelSize(RIG.suit, sp.depth, g);
          S.strikes.push({ clip: ci, t: k.t, kind: g.kind, asked: sh.kind, subject: g.on.id, seen: sp.front && sp.x >= 0 && sp.x <= v.w && sp.y >= 0 && sp.y <= v.h && !(sp.x >= m.x && sp.x <= m.x + m.w && sp.y >= m.y && sp.y <= m.y + m.h), inside: sp.front && sp.x >= f.x && sp.x <= f.x + f.w && sp.y >= f.y && sp.y <= f.y + f.h, whole: sp.front && sp.x - h * 0.2 >= f.x && sp.x + h * 0.2 <= f.x + f.w && sp.y - h / 2 >= f.y && sp.y + h / 2 <= f.y + f.h, px: h, both: !!o && o.front && o.x >= 0 && o.x <= v.w && o.y >= 0 && o.y <= v.h, opx: o && o.front ? reelSize(RIG.suit, o.depth, g) : 0, weapon: k.weapon, range: k.range ?? 0, star: c.star, victim: k.on, lens: reelLens(g, v.h) });
        }
      });
    }
  });
  return T;
}
const PLAYED = playAll(), pct = x => (x * 100).toFixed(1) + '%', LEN = PLAYS.reduce((n, i) => n + (CLIPS[i].to - CLIPS[i].from) / CUT.hz, 0);

test('The title plays the clips its list names by seed and battle, each of them in the recording, in the list\'s order: together they show every weapon (rifle, gun, blade, grenade) and run the title\'s 180 seconds or more, and in each, filmed at 1280x720, the star is 100 px high or more in four frames of five and the camera is never within 1.6 m of it', t => {
  const S = PLAYED[0], score = S.per.map(p => p.big / p.n), seen = {}; for (const i of PLAYS) for (const k of strikes(CLIPS[i])) seen[k.weapon] = (seen[k.weapon] || 0) + 1;
  const all = {}; CLIPS.forEach((c, n) => { for (const k of strikes(c)) (all[k.weapon] = all[k.weapon] || new Set()).add(n); });
  t.diagnostic(`played: ${PLAYS.join(', ')} of ${CLIPS.length}, ${LEN.toFixed(1)} s once through; strikes by weapon in them: ${JSON.stringify(seen)}; the clips each weapon is in: ${Object.entries(all).map(([w, c]) => `${w} ${[...c].join(' ')}`).join(', ')}; the star ${PLAY.px} px or more: ${score.map((x, n) => `clip ${n} ${pct(x)}`).join(', ')}`);
  // every clip the list names is in the recording, once; a list that names none of a recording's clips plays them all, and never nothing
  for (const k of REEL_PLAY) assert.equal(CLIPS.filter(c => clipKey(c) === k).length, 1, `the recording has no clip ${k}, or two`); assert.equal(new Set(REEL_PLAY).size, REEL_PLAY.length); assert.equal(PICKED.length, REEL_PLAY.length); assert.deepEqual(PICKED, PLAYS.map(n => CLIPS[n]));
  assert.deepEqual(reelPicked(CLIPS, ['1:none']), CLIPS); assert.deepEqual(reelPicked([]), []); if (!ALONE) { assert.ok(LEN >= REEL_SECONDS, `${LEN} s of reel`); assert.ok(PLAYS.length >= 2);
    for (const w of ['m24', 'gun', 'blade']) assert.ok(seen[w] >= 1, `no ${w} in the clips played`); assert.ok((seen.grenade || 0) + (seen.throw || 0) >= 1, 'no grenade in the clips played'); }
  for (const n of PLAYS) { assert.ok(score[n] >= PLAY.share, `clip ${n}: the star ${PLAY.px} px or more in ${pct(score[n])} of frames`); assert.ok(S.per[n].hero >= RIG.near - 0.01, `clip ${n}: the camera ${S.per[n].hero} m from the star`); }
});

test('At each screen size the star is on the screen and clear of the menu in at least 95% of the reel\'s frames', t => {
  for (const S of PLAYED) { t.diagnostic(`${S.v.name}: the star on screen ${pct(S.on / S.n)}, clear of the menu ${pct(S.clear / S.n)} of ${S.n} frames`); assert.ok(S.clear / S.n >= 0.95, `${S.v.name}: clear of the menu in ${pct(S.clear / S.n)}`); }
});

test('The pace: the camera cuts, its own cuts counted too, once in 4 s or less often over the reel; no shot is held under 3 s but an impact, which is held 1 to 1.5 s; and inside a shot the view never turns faster than 90 degrees a second', t => {
  for (const S of PLAYED) {
    const own = S.cuts.filter(x => x.own).length, hs = S.holds.filter(h => h.kind !== 'impact'), least = hs.reduce((a, b) => (b.len < a.len ? b : a)), mean = S.holds.reduce((n, h) => n + h.len, 0) / S.holds.length, imp = S.holds.filter(h => h.kind === 'impact'), by = {}; for (const x of S.cuts) by[x.kind] = (by[x.kind] || 0) + 1;
    t.diagnostic(`${S.v.name}: ${S.cuts.length} cuts in ${LEN.toFixed(0)} s (one in ${(LEN / S.cuts.length).toFixed(1)} s), ${own} of them the camera's own; shots ${Object.entries(by).map(([k, n]) => `${k} ${n}`).join(', ')}; held ${mean.toFixed(1)} s on average, ${least.len.toFixed(1)} s the shortest (${least.kind}, clip ${least.clip}); the fastest turn ${S.turn.toFixed(1)} deg/s`);
    assert.ok(S.turn <= 90, `${S.v.name}: the view turns ${S.turn.toFixed(0)} degrees a second`); if (!ALONE) assert.ok(LEN / S.cuts.length >= CUT.pace, `${S.v.name}: a cut every ${(LEN / S.cuts.length).toFixed(1)} s`);
    assert.ok(least.len >= CUT.min - 0.02, `${S.v.name}: a ${least.kind} held ${least.len.toFixed(2)} s in clip ${least.clip}`); for (const h of imp) assert.ok(h.len >= 1 && h.len <= 1.5, `${S.v.name}: an impact held ${h.len} s`);
    for (const k of Object.keys(S.kinds)) assert.ok(REEL_SHOTS.includes(k), `the camera is on a ${k}`);
  }
});

test('At every strike, on every screen, the shot\'s subject is on the screen, clear of the menu, inside the action\'s part of it and 60 px high or more; four strikes in five at 720p show both suits, outside a leap, which holds the flight; an impact shows its victim whole inside the action\'s part, 150 px high or more (or 0.3 of that part\'s height)', t => {
  for (const S of PLAYED) {
    const least = Math.min(...S.strikes.map(k => k.px)), pairs = S.strikes.filter(k => k.victim != null && k.kind !== 'leap'), both = pairs.filter(k => k.both).length, inside = S.strikes.filter(k => k.inside).length, seen = S.strikes.filter(k => k.seen).length, imp = S.strikes.filter(k => k.kind === 'impact'), asked = S.strikes.filter(k => k.asked === 'impact').length;
    t.diagnostic(`${S.v.name}: ${seen} of ${S.strikes.length} strikes with the subject on screen clear of the menu, ${inside} in its part of the screen, the smallest subject ${least.toFixed(0)} px, both suits on screen at ${both} of ${pairs.length} (${pct(both / Math.max(1, pairs.length))}); off the screen: ${S.strikes.filter(k => !k.seen || !k.inside).map(k => `${k.kind} clip ${k.clip} at ${((k.t - CLIPS[k.clip].from) / CUT.hz).toFixed(1)} s`).join(', ') || 'none'}; ${imp.length} of ${asked} impacts taken, their victims ${imp.map(k => k.px.toFixed(0)).join(', ') || '-'} px`);
    for (const k of S.strikes) { assert.ok(k.kind === 'impact' ? k.subject === k.victim : k.subject === k.star, `clip ${k.clip} at ${k.t}: a ${k.kind} on ${k.subject}`); assert.ok(k.lens >= RIG[k.kind].fov[0] - 0.1 && k.lens <= RIG.lens + 0.5, `a ${k.kind} with a lens of ${k.lens} degrees`); }
    assert.equal(seen, S.strikes.length, `${S.v.name}: the subject on screen at ${seen} of ${S.strikes.length} strikes`); assert.equal(inside, S.strikes.length, `${S.v.name}: the subject in its part of the screen at ${inside} of ${S.strikes.length} strikes`);
    assert.ok(least >= 60 - 0.5, `${S.v.name}: a subject ${least.toFixed(0)} px high at a strike`); if (S.v.h === 720 && !ALONE) assert.ok(both >= pairs.length * 0.8, `both suits on screen at ${both} of ${pairs.length} strikes`);
    for (const k of imp) { assert.ok(k.whole, `${S.v.name}: clip ${k.clip} at ${k.t}: the impact's victim is cut by the edge of its part of the screen`); assert.ok(k.px >= Math.min(RIG.impact.px[0], RIG.impact.px[1] * reelSafe(S.v.w, S.v.h, S.v.touch).h) - 1, `${S.v.name}: an impact's victim ${k.px.toFixed(0)} px high`); }
  }
});

test('The camera is never within 2 m of a wall or a star nor within 1.5 m of the hero, seldom has something between it and its subject, seldom looks into a gate\'s light or at a wall over half the action\'s part of the screen, and outside a leap the hero is never cut by the screen\'s edge for over 0.3 s (0.7 on an upright phone, where a star in a corner fills the band)', t => {
  for (const S of PLAYED) {
    t.diagnostic(`${S.v.name}: nearest to a surface ${S.near.toFixed(2)} m, to the hero ${S.hero.toFixed(2)} m; into a gate's light ${pct(S.light / S.n)}, subject hidden ${pct(S.hidden / S.n)}, a wall over the picture ${pct(S.walled / S.walls)}; the hero cut by the edge for ${(S.edgeMost / CUT.hz).toFixed(2)} s at most (${S.edgeAt}); hidden frames by shot: ${JSON.stringify(S.hid)}`);
    assert.ok(S.near >= RIG.clear - 0.01, `${S.v.name}: ${S.near.toFixed(2)} m from a surface`); assert.ok(S.hero >= 1.5, `${S.v.name}: ${S.hero.toFixed(2)} m from the hero`); assert.ok(S.light / S.n <= 0.05, `${S.v.name}: into the light ${pct(S.light / S.n)}`); assert.ok(S.hidden / S.n <= 0.02, `${S.v.name}: hidden ${pct(S.hidden / S.n)}`);
    assert.ok(S.walled / S.walls <= 0.05, `${S.v.name}: a wall over the picture ${pct(S.walled / S.walls)}`); assert.ok(S.edgeMost <= sec(S.v.h > S.v.w ? 0.7 : 0.3), `${S.v.name}: the hero cut by the edge for ${(S.edgeMost / CUT.hz).toFixed(2)} s`);
  }
});

test('From the shoulder the hero is a fifth to a half of the action\'s height in the middle frame; a leap\'s camera does not move, has the hero in the picture in 85 frames of a hundred, 100 px or more at 720p when it starts and 200 before it ends (a leap that cannot is filmed from the shoulder), and half as big again before it ends (a fifth again on a phone, whose band is too low for more)', t => {
  for (const S of PLAYED) {
    const sh = S.share.slice().sort((a, b) => a - b), mid = sh[sh.length >> 1], h = S.heights.slice().sort((a, b) => a - b);
    t.diagnostic(`${S.v.name}: from the shoulder the hero is ${pct(mid)} of the action's height in the middle frame (${pct(sh[Math.floor(sh.length * 0.1)])} to ${pct(sh[Math.floor(sh.length * 0.9)])} in eight of ten), ${h[h.length >> 1].toFixed(0)} px over all shots; ${S.leaps.length} leaps: ${S.leaps.map(L => `clip ${L.clip} ${L.first.toFixed(0)} to ${L.most.toFixed(0)} px, in the picture ${pct(L.seen / L.n)}`).join('; ')}`);
    assert.ok(mid >= 0.2 && mid <= 0.5, `${S.v.name}: the hero is ${pct(mid)} of the height from the shoulder`);
    for (const L of S.leaps) { assert.ok(L.moved < 1e-6, `a leap's camera moved ${L.moved} m`); assert.ok(L.seen / L.n >= 0.85, `${S.v.name}: clip ${L.clip}: the hero in ${pct(L.seen / L.n)} of the leap`); assert.ok(L.most >= L.first * (S.v.h === 720 ? 1.5 : 1.2), `${S.v.name}: clip ${L.clip}: the hero goes from ${L.first.toFixed(0)} to ${L.most.toFixed(0)} px`); if (S.v.h === 720) { assert.ok(L.first >= 100, `clip ${L.clip}: the leap starts with the hero ${L.first.toFixed(0)} px high`); assert.ok(L.most >= 195, `clip ${L.clip}: the hero is ${L.most.toFixed(0)} px at the most in its leap`); } }
    for (const i of PLAYS) assert.ok(S.leaps.filter(L => L.clip === i).length <= 1, `${S.v.name}: clip ${i} has two leaps`);
  }
});

test('The picture stays level (within 12 degrees of the room\'s up in 95% of frames), a clip opens with a clear line to its subject, and a grenade\'s burst is never under 6 m from the camera in most of its frames', t => {
  for (const S of PLAYED) {
    const r = S.rolls.slice().sort((a, b) => a - b), p95 = r[Math.floor(r.length * 0.95)], worst = r[r.length - 1], shut = S.opens.filter(o => o.blocked || !o.sees), far = S.domes.filter(d => d >= RIG.dome[0]).length;
    t.diagnostic(`${S.v.name}: roll p95 ${p95.toFixed(1)}, worst ${worst.toFixed(1)} degrees; ${S.opens.length - shut.length} of ${S.opens.length} clips open with a clear line to the subject; a suit in the line ${pct(S.blocked / S.n)} of frames; ${far} of ${S.domes.length} burst frames 6 m or more from the camera`);
    assert.ok(p95 <= 12, `${S.v.name}: the picture rolls ${p95.toFixed(1)} degrees at p95`); assert.equal(S.opens.length, PLAYS.length); assert.deepEqual(shut.map(o => o.clip), [], `${S.v.name}: clips that open with the subject behind something`);
    if (S.domes.length) assert.ok(far >= S.domes.length * 0.8, `${S.v.name}: ${far} of ${S.domes.length} burst frames clear of the dome`);
  }
});

test('The star\'s halo is whole on a suit 50 px high, fades as the suit grows and is gone from 110 px up', () => {
  assert.equal(haloFade(20), 1); assert.equal(haloFade(50), 1); assert.ok(Math.abs(haloFade(80) - 0.5) < 1e-9); assert.equal(haloFade(110), 0); assert.equal(haloFade(480), 0);
});

test('The title opens on the first clip when its start is near, else on the clip that starts soonest in its battle', () => {
  assert.equal(reelFirst([{ from: 300 }, { from: 100 }]), 0); assert.equal(reelFirst([{ from: 2700 }, { from: 900 }, { from: 340 }, { from: 2000 }]), 2); assert.equal(reelFirst([]), 0);
  const P = reelPicked(CLIPS, REEL_PLAY), n = reelFirst(P); assert.ok(P[n].from <= 600 || P.every(c => c.from >= P[n].from));
});

test('The rig plays the same twice: the same camera at the same tick', () => {
  const c = CLIPS[PLAYS[0]], d = DIRS[PLAYS[0]], run = () => { const w = clipWorld(c), g = makeRig(), out = []; catchUp(w, c.from); for (let i = 0; i < 400; i++) { step(w); rigStep(g, w, d.at(w.tick), c.star, 1 / CUT.hz, VIEWS[0]); if (i % 50 === 49) out.push([...g.eye.toArray(), ...g.quat.toArray(), g.tan, g.kind]); } return out; };
  assert.deepEqual(run(), run());
});
