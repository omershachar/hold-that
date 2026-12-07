// The score's notes and its timing: the sound itself only runs in a browser (see tools/e2e.cjs), the plan can be checked here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORM, SCALE, BAR, BEAT, XFADE, CHORD_BARS, STING_LEN, AHEAD, BED_AHEAD, DISTANT_SPAN, DISTANT_GAP, chordAt, planBar, stingPlan, dueBars, modeLevel, distantPlan, createScore } from '../src/client/score.js';

const pc = m => ((m % 12) + 12) % 12, tones = c => new Set(c.pad.map(pc));
const FULL = FORM.length * CHORD_BARS, plans = [{ motion: 0 }, { motion: .2 }, { motion: 1 }, { motion: 1, enter: true }];
const each = fn => { for (const o of plans) for (let bar = 0; bar < FULL * 2; bar++) for (const n of planBar(bar, o)) fn(n, bar, o); };

test('every chord is in the scale, and has no semitone or tritone inside it', () => {
  for (const c of FORM) { for (const p of tones(c)) assert.ok(SCALE.includes(p), `${c.name}: ${p}`); for (const a of tones(c)) for (const b of tones(c)) assert.ok(![1, 6, 11].includes(pc(a - b)), `${c.name}: ${a} and ${b}`); }
});

test('a cross-fade is consonant too: no neighbouring chords make a semitone or a tritone', () => {
  FORM.forEach((c, i) => { const next = FORM[(i + 1) % FORM.length]; for (const a of tones(c)) for (const b of tones(next)) assert.ok(![1, 6, 11].includes(pc(a - b)), `${c.name} into ${next.name}: ${a} and ${b}`); });
});

test('every planned note belongs to the chord under it', () => { each((n, bar) => { const c = chordAt(bar); assert.ok(tones(c).has(pc(n.m)) && SCALE.includes(pc(n.m)), `bar ${bar} ${n.kind} ${n.m} over ${c.name}`); }); });

test('nothing leaps: the bass and the bell move by a fourth at most, all the way round the form', () => {
  FORM.forEach((c, i) => { const next = FORM[(i + 1) % FORM.length]; assert.ok(Math.abs(c.bass - next.bass) <= 5, `${c.name} bass`); const line = [...c.bell, next.bell[0]]; for (let k = 1; k < line.length; k++) assert.ok(Math.abs(line[k] - line[k - 1]) <= 5, `${c.name} bell ${line[k - 1]} to ${line[k]}`); });
});

const perSecond = motion => { let notes = 0; for (let bar = 0; bar < FULL; bar++) notes += planBar(bar, { motion }).length; return notes / (FULL * BAR); };
test('it stays slow: little more than a note a second on the title, under six at the hottest', () => {
  assert.ok(perSecond(0) < 1.2, `title ${perSecond(0)}`); assert.ok(perSecond(1) < 6, `battle ${perSecond(1)}`); assert.ok(perSecond(1) > perSecond(0), 'tension adds motion');
});

test('a small fixed number of notes ever sound together', () => {
  let bar = 0; const on = []; let most = 0;
  for (; bar < FULL * 2; bar++) for (const n of planBar(bar, { motion: 1 })) on.push([bar * BAR + n.at, bar * BAR + n.at + n.len]);
  for (const [t] of on) most = Math.max(most, on.filter(([a, b]) => a <= t && b > t).length);
  assert.ok(most <= 13, `${most} at once`);
});

test('pads overlap by exactly the cross-fade and leave no gap', () => {
  for (let bar = 0; bar < FULL; bar += CHORD_BARS) { const pads = planBar(bar).filter(n => n.kind === 'pad'); assert.equal(pads.length, 4); for (const p of pads) assert.equal(p.len, CHORD_BARS * BAR + XFADE); }
  assert.equal(planBar(1).filter(n => n.kind === 'pad').length, 0, 'mid-chord nothing new enters');
  assert.equal(planBar(1, { enter: true }).filter(n => n.kind === 'pad')[0].len, BAR + XFADE, 'after a gap, only what is left of the chord');
});

test('the pulse is steady, on the beat, and only comes with motion', () => {
  assert.equal(planBar(0, { motion: 0 }).filter(n => n.kind === 'pulse').length, 0);
  const at = o => planBar(0, o).filter(n => n.kind === 'pulse').map(n => n.at / BEAT);
  assert.deepEqual(at({ motion: .3 }), [0, 1, 2, 3]); assert.deepEqual(at({ motion: 1 }), [0, .5, 1, 1.5, 2, 2.5, 3, 3.5]);
});

test('the stings are short, and inside the scale', () => {
  for (const win of [true, false]) { const s = stingPlan(win); assert.ok(s.length <= 5); for (const n of s) { assert.ok(n.at + n.len <= STING_LEN + 1e-9, `ends in time: ${n.m}`); assert.ok(SCALE.includes(pc(n.m)), `${n.m}`); } }
});

test('the scheduler looks ahead on the audio clock, and a 500 ms stall changes nothing', () => {
  const run = stallAt => { let next = .06, played = [], skipped = 0; for (let now = 0; now < 60; now += .25) { if (stallAt != null && now >= stallAt && now < stallAt + .5) continue; const d = dueBars(next, now); played.push(...d.play); skipped += d.skipped; next = d.nextAt; } return { played, skipped }; };
  const steady = run(null), stalled = run(10);
  assert.equal(stalled.skipped, 0); assert.deepEqual(stalled.played, steady.played);
  steady.played.forEach((t, i) => assert.ok(Math.abs(t - (.06 + i * BAR)) < 1e-9, 'bars land on the grid'));
});

test('a stall longer than the lookahead skips whole bars on the grid and never crams one in late', () => {
  for (const stall of [2.1, 2.5, 3.7, 5, 9, 30, 600]) {
    let next = .06, now = 0; while (now < 10) { next = dueBars(next, now).nextAt; now += .25; }
    now += stall; const d = dueBars(next, now);
    assert.ok(d.nextAt > now, 'the next bar is in the future'); for (const t of d.play) { assert.ok(t >= now + .02, `${t} after ${now}`); assert.ok(Math.abs(((t - .06) / BAR) - Math.round((t - .06) / BAR)) < 1e-6, 'still on the grid'); }
    assert.ok(d.play.length <= 1, `at most what fits ahead, got ${d.play.length}`);
  }
});

test('a stall of eight seconds loses no bar of the pads, the bass and the bell: they are laid much further ahead than the pulse', () => {
  const run = stall => { let next = .06, played = [], skipped = 0; for (let now = 0; now < 60; now += .25) { if (now >= 10 && now < 10 + stall) continue; const d = dueBars(next, now, BED_AHEAD); played.push(...d.play); skipped += d.skipped; next = d.nextAt; } return { played, skipped }; };
  assert.ok(BED_AHEAD >= 4 * BAR && BED_AHEAD > AHEAD); assert.equal(run(8).skipped, 0); assert.deepEqual(run(8).played, run(0).played);
});

test('after a skipped bar the bass comes back with the pads, for what is left of the chord', () => {
  const bass = planBar(1, { enter: true }).filter(n => n.kind === 'bass');
  assert.equal(bass.length, 1); assert.equal(bass[0].m, chordAt(1).bass); assert.equal(bass[0].len, BAR);
  assert.equal(planBar(1).filter(n => n.kind === 'bass').length, 0, 'mid-chord nothing new enters'); assert.equal(planBar(0, { enter: true }).filter(n => n.kind === 'bass').length, 1, 'never two');
});

test('a lost battle turns the music down by half and never off: only the mode off is silent', () => {
  assert.equal(modeLevel('off'), 0); assert.ok(modeLevel('low') > 0); assert.ok(Math.abs(modeLevel('low') / modeLevel('title') - .5) < .01);
  for (const m of ['title', 'battle', 'end']) assert.equal(modeLevel(m), modeLevel('title'));
});

test('the music is about a third quieter than the 0.62 it was', () => { assert.ok(Math.abs(modeLevel('title') / .62 - 2 / 3) < .03, `${modeLevel('title')}`); });

test('the far-away battle is the same for a seed, sparse, irregular, wide, and never two shots at once', () => {
  const all = seed => Array.from({ length: 200 }, (_, k) => distantPlan(seed, k)), a = all(7), flat = a.flatMap((s, k) => s.map(x => k * DISTANT_SPAN + x.at));
  assert.deepEqual(all(7), a); assert.notDeepEqual(all(8), a);
  for (const s of a) { assert.ok(s.length <= 4); for (const x of s) { assert.ok(x.at >= 0 && x.at < DISTANT_SPAN - .25, `inside its span: ${x.at}`); assert.ok(Math.abs(x.pan) >= .5 && Math.abs(x.pan) <= 1); assert.ok(x.level > 0 && x.level <= 1); } }
  for (let i = 1; i < flat.length; i++) assert.ok(flat[i] - flat[i - 1] >= DISTANT_GAP - 1e-9, 'apart');
  const rate = flat.length / (200 * DISTANT_SPAN), empty = a.filter(s => !s.length).length, gaps = new Set(flat.slice(1).map((t, i) => (t - flat[i]).toFixed(2)));
  assert.ok(rate > .15 && rate < .5, `a few every several seconds: ${rate} a second`); assert.ok(empty > 30 && empty < 100, `${empty} quiet spans`); assert.ok(gaps.size > 50, 'irregular');
  assert.ok(a.some(s => s[0] && s[0].pan < 0) && a.some(s => s[0] && s[0].pan > 0), 'both sides');
});

test('the score itself, its timer silent for eight seconds, keeps a pad sounding all the way through and skips no bar', () => {
  // a context that only records: every parameter takes any automation, every oscillator keeps when it starts and stops
  const param = () => new Proxy({ value: 0 }, { get: (o, k) => k in o ? o[k] : () => { } }), saws = [];
  const node = () => new Proxy({ connect() { }, start(t) { this.t0 = t; }, stop(t) { this.t1 = t; if (this.type === 'sawtooth') saws.push(this); } }, { get: (o, k) => k in o ? o[k] : (o[k] = param()) });
  const ctx = new Proxy({}, { get: (o, k) => String(k).startsWith('create') ? node : undefined }), score = createScore(ctx, node());
  score.setMode('battle'); for (let now = 0; now < 30; now += .25) if (now < 10 || now >= 18) score.update(now);
  assert.equal(score.skipped, 0); for (let t = 1; t < 28; t += .1) assert.ok(saws.some(o => o.t0 <= t && o.t1 > t), `a pad at ${t.toFixed(1)} s`);
});
