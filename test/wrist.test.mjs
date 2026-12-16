// The watch on the wrist (src/client/wrist.js): hold, talk, let go, sent, with the clock, the microphone and the sending made by hand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeWrist, WRIST } from '../src/client/wrist.js';

const settle = () => new Promise(r => setImmediate(r));
const QUICK = [{ id: 'broken', label: 'Broken', kind: 'bug' }, { id: 'idea', label: 'Idea', kind: 'idea' }];
function rig({ mic, ok = () => true, menu, kept, keep } = {}) {
  let t = 0, timers = []; const sent = [], ears = [];
  const ear = () => { const e = { dropped: false, stopped: false, stop: async () => { e.stopped = true; return { voice: 'data:audio/webm;base64,AAAA' }; }, drop() { e.dropped = true; } }; ears.push(e); return e; };
  const w = makeWrist({ snap: () => ({ text: '', voice: null, at: t }), mic: mic || (async () => ear()), send: async r => { const good = ok(sent.length); sent.push({ ...r, good, t }); return good; },
    quick: QUICK, kept, keep, menu: () => menu || null, now: () => t, later: (ms, fn) => { const x = { at: t + ms, fn }; timers.push(x); return () => { timers = timers.filter(y => y !== x); }; } });
  const go = async ms => { await settle(); const end = t + ms; for (;;) { const n = timers.filter(x => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!n) break; t = n.at; timers = timers.filter(x => x !== n); n.fn(); await settle(); } t = end; await settle(); };
  return { w, sent, ears, ear, go };
}

test('hold, talk, let go: the voice goes out with the battle as it stood at the press, and the arm comes down', async () => {
  const { w, sent, go } = rig(); await go(500); w.press(); assert.ok(w.up, 'the arm is on its way before the microphone answers'); await go(1); assert.equal(w.face, 'listen');
  await go(3000); assert.ok(Math.abs(w.seconds - 3) < 0.01); w.release(); await go(1); assert.equal(w.face, 'sent'); assert.equal(sent.length, 0, 'not before it can be taken back');
  await go(WRIST.undo); assert.equal(sent.length, 1); assert.equal(sent[0].at, 500); assert.ok(sent[0].voice); assert.equal(w.face, 'done'); await go(WRIST.note); assert.equal(w.face, 'rest');
});
test('a press while it says Sent takes it back, and that press opens no microphone', async () => {
  const { w, sent, ears, go } = rig(); w.press(); await go(1000); w.release(); await go(500); w.press(); w.release(); assert.equal(w.face, 'undone'); await go(9000); assert.equal(sent.length, 0); assert.equal(ears.length, 1); assert.equal(w.face, 'rest');
});
test('a short press opens the four answers: the wheel goes round them, a click sends the one chosen as a note of one word, with the same time to take it back', async () => {
  const { w, sent, ears, go } = rig(); w.press(); await go(100); w.release(); assert.equal(w.face, 'menu'); assert.ok(w.up && ears[0].dropped, 'the arm is up and the microphone shut'); w.turn(1); assert.equal(w.menu.sel, 1); w.turn(1); assert.equal(w.menu.sel, 0); w.turn(-1); w.pick(); assert.equal(w.face, 'sent'); assert.equal(w.menu, null); assert.equal(sent.length, 0);
  await go(WRIST.undo); assert.deepEqual([sent.length, sent[0].text, sent[0].kind, sent[0].voice, sent[0].at], [1, 'Idea', 'idea', null, 0]);
  w.press(); await go(50); w.release(); w.pick(0); w.press(); w.release(); assert.equal(w.face, 'undone'); await go(9000); assert.equal(sent.length, 1);
});
test('the menu is put away by another short press, by itself after a while, and a hold over it talks', async () => {
  const { w, sent, go } = rig(), open = async () => { w.press(); await go(50); w.release(); assert.equal(w.face, 'menu'); }; await open(); w.press(); await go(50); w.release(); assert.equal(w.face, 'rest'); await open(); await go(WRIST.menu); assert.equal(w.face, 'rest'); w.pick(); await go(5000); assert.equal(sent.length, 0, 'a click with no menu is not the watch\'s');
  await open(); w.press(); await go(1000); assert.equal(w.face, 'listen'); w.release(); await go(5000); assert.equal(sent.length, 1);
});
test('somebody else\'s menu takes the place of the four answers, and one asked for while a note can be taken back waits until it is gone', async () => {
  const got = [], menu = { title: 'Machine gun', items: [{ id: 'good', label: 'Good' }, { id: 'bad', label: 'Bad' }], sel: 1, pick: id => got.push(id) }, { w, sent, go } = rig({ menu }); w.press(); await go(50); w.release(); assert.equal(w.menu.title, 'Machine gun'); w.pick(); assert.deepEqual(got, ['bad']); assert.equal(w.face, 'rest');
  w.press(); await go(1000); w.release(); await go(10); w.open(menu); assert.equal(w.face, 'sent'); await go(WRIST.undo); assert.equal(sent.length, 1, 'the note went'); assert.equal(w.face, 'menu');
});
test('let go before the microphone has opened: it is shut the moment it opens, and nothing is kept', async () => {
  let open; const { w, sent, ear, ears, go } = rig({ mic: () => new Promise(r => { open = r; }) }); w.press(); await go(600); assert.equal(w.face, 'open'); w.release(); open(ear()); await go(9000); assert.ok(ears[0].dropped); assert.equal(sent.length, 0); assert.equal(w.face, 'rest');
});
test('no microphone, or one not allowed yet: the watch says so while it is held, and the four answers come up as it is let go', async () => {
  for (const why of ['none', 'ask']) { const { w, sent, go } = rig({ mic: async () => why }); w.press(); await go(2500); assert.equal(w.face, why); w.release(); assert.equal(w.face, 'menu'); w.pick(0); await go(WRIST.undo); assert.equal(sent[0].text, 'Broken'); }
});
test('what did not arrive is kept: the watch says so, a press sends it again, and so does the next note that gets through', async () => {
  const a = rig({ ok: n => n > 0 }); a.w.press(); await a.go(1000); a.w.release(); await a.go(WRIST.undo + 1); assert.equal(a.w.face, 'failed'); a.w.press(); a.w.release(); await a.go(1); assert.equal(a.w.face, 'done'); assert.deepEqual(a.sent.map(s => s.good), [false, true]); assert.equal(a.w.lost.length, 0);
  const b = rig({ ok: n => n > 0 }); b.w.press(); await b.go(1000); b.w.release(); await b.go(9000); assert.equal(b.w.face, 'rest'); b.w.press(); await b.go(1000); b.w.release(); await b.go(9000); assert.equal(b.sent.length, 3); assert.equal(b.w.lost.length, 0);
});
test('a hold while it says Not sent is a new note, and the old one goes out behind it', async () => {
  const { w, sent, go } = rig({ ok: n => n > 0 }); w.press(); await go(1000); w.release(); await go(WRIST.undo + 1); assert.equal(w.face, 'failed'); const at = 1000 + WRIST.undo + 1; w.press(); await go(1000); assert.equal(w.face, 'listen'); w.release(); await go(WRIST.undo + 1); assert.deepEqual(sent.map(s => s.at), [0, at, 0]); assert.equal(w.lost.length, 0);
});
test('thirty seconds is the end of a note by itself, and it is sent', async () => {
  const { w, sent, go } = rig(); w.press(); await go(WRIST.max + 10); assert.equal(w.face, 'sent'); w.release(); await go(WRIST.undo); assert.equal(sent.length, 1);
});
test('the window going away in the middle of a note sends what was said so far, and never counts as a short press', async () => {
  const { w, sent, go } = rig(); w.press(); await go(200); w.release(true); assert.equal(w.face, 'sent'); await go(9000); assert.equal(sent.length, 1);
});
test('a note that did not get through is handed over to be kept, and the next visit sends it and lets go of it', async () => {
  let held = []; const keep = l => { held = l.map(r => ({ ...r })); }, a = rig({ ok: () => false, keep }); a.w.press(); await a.go(1000); a.w.release(); await a.go(WRIST.undo + 10); assert.equal(a.w.face, 'failed'); assert.equal(held.length, 1);
  const b = rig({ kept: held, keep }); assert.equal(b.w.lost.length, 1); assert.equal(b.w.busy, false, 'a kept note is no reason to hold back a reload'); b.w.resend(); await b.go(10); assert.equal(b.sent.length, 1); assert.equal(held.length, 0); assert.equal(b.w.lost.length, 0); b.w.resend(); await b.go(10); assert.equal(b.sent.length, 1);
});
test('a note is in the browser\'s keeping from the let-go until the server has it, and one taken back is not', async () => {
  let held = []; const keep = l => { held = l.map(r => ({ ...r })); }, { w, sent, go } = rig({ keep });
  w.press(); await go(1000); w.release(); await go(10); assert.equal(held.length, 1, 'kept before it is sent'); assert.ok(held[0].voice && held[0].nid); await go(WRIST.undo); assert.equal(sent.length, 1); assert.deepEqual(held, []);
  w.press(); await go(1000); w.release(); await go(1000); w.press(); w.release(); assert.equal(w.face, 'undone'); assert.deepEqual(held, []); await go(9000); assert.equal(sent.length, 1);
  const b = rig({ kept: [{ voice: 'data:audio/webm;base64,AAAA', nid: 'abcdefgh1' }], keep }); b.w.resend(); b.w.resend(); await b.go(10); assert.equal(b.sent.length, 1); assert.deepEqual(held, []);
});
test('what did not arrive is tried again by itself, with no more said about it', async () => {
  const { w, sent, go } = rig({ ok: n => n > 1 }); w.press(); await go(1000); w.release(); await go(WRIST.undo + 10); assert.equal(w.face, 'failed'); await go(WRIST.note * 2); assert.equal(w.face, 'rest');
  await go(WRIST.retry); assert.equal(sent.length, 2); assert.equal(w.face, 'rest'); await go(WRIST.retry * 2 + 10); assert.equal(sent.length, 3); assert.equal(w.lost.length, 0); assert.equal(new Set(sent.map(s => s.nid)).size, 1); await go(600000); assert.equal(sent.length, 3);
});
test('the second half of a double click does not take the note back', async () => {
  const { w, sent, go } = rig(); w.note(); await go(1000); w.press(); await go(150); w.press(); await go(WRIST.undo + 10); assert.equal(sent.length, 1); assert.equal(w.face, 'done');
});
test('a note made elsewhere goes the same way, and can be taken back', async () => {
  const { w, sent, go } = rig(); w.give({ text: 'x', voice: 'v' }); assert.equal(w.face, 'sent'); await go(WRIST.undo + 1); assert.equal(sent.length, 1); await go(5000); w.give({ text: 'y' }); await go(500); w.press(); w.release(); await go(9000); assert.equal(sent.length, 1);
});
test('a note with both hands free is not sent by a press in its first second', async () => {
  const { w, sent, go } = rig(); w.note(); await go(600); w.press(); assert.equal(w.face, 'listen'); await go(1000); w.press(); await go(WRIST.undo + 10); assert.equal(sent.length, 1);
});
