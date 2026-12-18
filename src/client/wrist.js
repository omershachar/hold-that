// The watch on your left wrist, as a thing that is held and let go, with no renderer and no microphone in it: hold the wheel (or F5) and talk, let go, sent. The battle never stops for it.
// The picture of the battle is taken at the press. What was said goes out WRIST.undo after the let-go, so a press in that time takes it back. What did not arrive is kept: a short press while the watch says so sends it again, and so does the next note that gets through. A hold is always a new note.
// main.js gives it its hands: snap() the report as the battle stood, or null; mic() a promise of { stop(): promise of { voice } , drop() }, or of a word for why not ('none', 'ask');
// send(report) a promise of true; keep(notes) is told every time the notes that did not get through change, and kept is what it was last told, from an earlier visit; later(ms, fn) a timer, its cancel returned; now() ms.
import { usableVoice } from '../net/report.js';
export const WRIST = { tap: 350, undo: 2000, note: 1800, menu: 8000, max: 30000, said: 2600, twice: 400, retry: 15000, going: 8000, least: 1000 };
// the faces that hold the arm up. 'rest' is the arm down
export const raised = face => face !== 'rest';

/* A short press opens a menu on the watch instead: { title, items: [{ id, label, tone, mark }], sel, pick(id), ms }, one item chosen with the wheel and taken with a click. It is the four answers (quick(report), which are
   notes of one word), unless menu() gives another (the test room's). It is also what a hold with no microphone ends in. Left alone it puts itself away */
// A hold is one of two things. press(): a note to the developers. press(true): something said to the watch itself (talk.open() a promise of { stop(): a promise of what to do, or null, drop() }, or of a word for why it cannot hear;
// talk.why(word): the menu for that). What is heard is done at the let-go, with nothing to take back: what to do is a function that gives the lines to show, or null.
// note(): a note with both hands free: it runs until the next press
export function makeWrist({ snap, mic, talk = null, send, quick, menu = () => null, keep = () => { }, kept = [], later, now }) {
  const w = { face: 'rest', held: null, waiting: null, lost: [...kept], menu: null, word: null, get up() { return raised(w.face); }, get seconds() { return w.held && w.held.ear ? (now() - w.held.ear.at) / 1000 : 0; }, get free() { return !!(w.held && w.held.free); }, get talking() { return !!(w.held && w.held.talk) || w.hears; }, hears: false, get busy() { return !!(w.held || w.waiting); } }; // busy: something said that a reload would lose (the notes not sent are kept by keep)
  let off = null, next = null, again = null, wait = WRIST.retry; const flying = []; // next: a menu asked for while a note could still be taken back. It waits for the note to go
  const show = (face, ms = 0, then = null) => { if (off) off(); off = null; w.face = face; w.hears = false; if (face !== 'menu') w.menu = null; if (ms) off = later(ms, then || (() => { off = null; show('rest'); })); };
  const save = () => keep([...w.lost, ...flying, ...(w.waiting && w.waiting.whole ? [w.waiting.report] : [])]);
  const later_ = () => { if (again || !w.lost.length) return; again = later(wait, () => { again = null; wait = Math.min(wait * 2, 120000); if (w.lost.length) post(w.lost.shift(), true); }); };
  // quiet: one tried again by itself, whose failing is no news
  const post = (report, quiet = false) => { flying.push(report); return Promise.resolve().then(() => send(report)).catch(() => false).then(ok => { flying.splice(flying.indexOf(report), 1);
    if (!ok) { w.lost.push(report); save(); later_(); if (!quiet && !w.held && !w.waiting && !w.menu) show('failed', WRIST.note * 2); else if (w.face === 'going') show('rest'); }
    else { wait = WRIST.retry; if (w.face === 'going') show('done', WRIST.note); if (w.lost.length) post(w.lost.shift(), true); save(); } return ok; }); };
  // on its way, with the time to take it back
  const leave = mine => { mine.report.nid ||= Array.from({ length: 3 }, () => Math.random().toString(36).slice(2, 8)).join(''); mine.whole = true; save(); show('sent', WRIST.undo, () => { off = null; w.waiting = null; const m = next; next = null; if (m) show('rest'); else show('going', WRIST.going); post(mine.report); if (m) w.open(m); }); };
  const answers = report => ({ items: quick, sel: 0, pick: id => { const q = quick.find(x => x.id === id); Object.assign(report, { text: q.label, kind: q.kind }); w.waiting = { report }; leave(w.waiting); } });

  // the notes of an earlier visit that never got through, tried once more
  w.resend = () => { if (w.lost.length && !flying.length) post(w.lost.shift(), true); };
  // a note made somewhere else (something said to the watch that it did not understand)
  w.give = report => { if (w.held || w.waiting) return; w.waiting = { report }; leave(w.waiting); };
  w.open = m => { if (w.held || !m || !m.items.length) return; if (w.waiting) { next = m; return; } w.menu = { sel: 0, ...m }; show('menu', w.menu.ms || WRIST.menu); };
  w.close = () => { if (w.menu) show('rest'); };
  // (a menu with something in hand, a level or an app being carried, has the wheel for itself: menu.grab)
  w.turn = d => { if (!w.menu) return; if (w.menu.grab) { w.menu.grab(d); return; } const n = w.menu.items.length; w.menu.sel = (w.menu.sel + d + n) % n; show('menu', w.menu.ms || WRIST.menu); };
  w.at = i => { if (w.menu && !w.menu.grab && w.menu.items[i] && i !== w.menu.sel) { w.menu.sel = i; show('menu', w.menu.ms || WRIST.menu); return true; } return false; }; // the pointer is on that row
  w.pick = (i = w.menu ? w.menu.sel : -1) => { const m = w.menu; if (!m || !m.items[i]) return; show('rest'); m.pick(m.items[i].id); };
  // a word of somebody else's on the screen, one or two lines
  // one step back out of a ring, or away from the first one
  w.back = () => { if (!w.menu) return; const b = w.menu.back; if (b) b(); else show('rest'); };
  w.say = (lines, ms = WRIST.note) => { if (w.held || w.waiting) return; w.word = lines; show('word', ms); };

  // called by name with no button: it comes up and listens, and goes down when what was said is over
  w.hear = on => { if (on) { if (w.held || w.waiting || w.menu || w.hears) return; show('listen'); w.hears = true; } else if (w.hears) { w.hears = false; if (w.face === 'listen') show('rest'); } };
  w.note = () => { w.press(); if (w.held) w.held.free = true; };
  w.press = (say = false) => {
    // (a note with both hands free is not sent by a press in its first second, nor before the microphone is open: that is somebody who thinks nothing has happened yet, or is about to talk)
    if (w.held) { const h = w.held; if (h.free && (h.ear ? now() - h.ear.at >= WRIST.least : now() - h.at > 4000)) w.release(false, true); return; }
    if (w.waiting) { if (now() - (w.waiting.at ?? -1e9) < WRIST.twice) return; /* the second half of a double click takes nothing back */ w.waiting = next = null; save(); show('undone', WRIST.note); return; }
    const said = !!(say && talk), report = said ? null : snap(); if (!said && !report) return;
    const h = w.held = { report, talk: said, at: now(), ear: null, end: null, again: w.face === 'failed' && w.lost.length > 0, shut: !!w.menu }; show('open');
    (said ? talk.open() : mic()).catch(() => 'none').then(ear => {
      if (typeof ear === 'string' || !ear) { if (w.held === h) { h.deaf = ear || 'none'; show(said ? 'deaf' : ear === 'ask' ? 'ask' : 'none'); if (h.free) w.release(false, true); } return; }
      if (w.held !== h) { ear.drop(); return; } // let go while the microphone was opening
      ear.at = now(); h.ear = ear; show('listen'); h.end = later(WRIST.max, () => { if (w.held === h) w.release(); });
    });
  };
  // the let-go. sure: not a short press whatever the time (the window went away, the battle was paused)
  w.release = (sure = false, done = false) => {
    const h = w.held; if (!h || (h.free && !sure && !done)) return; w.held = null; if (h.end) h.end();
    if (h.talk && sure) { if (h.ear) h.ear.drop(); show('rest'); return; } // half a sentence is not done
    const short = !sure && !h.free && now() - h.at < WRIST.tap;
    if (short || !h.ear) {
      if (h.ear) h.ear.drop();
      if (sure || (short && h.shut)) show('rest');
      else if (short && h.again) { show('again', WRIST.note * 3); post(w.lost.shift()).then(ok => { if (ok && w.face === 'again') show('done', WRIST.note); }); }
      else if (short) w.open(menu() || answers(h.report));
      else if (h.deaf) w.open(h.talk ? talk.why(h.deaf) : answers(h.report));
      else show('hint', WRIST.note); // held, and let go before the microphone had opened
      return;
    }
    if (h.talk) { // what it does may put a menu up itself, or end the battle it was said in
      show('open'); h.ear.stop().then(act => { if (w.held || w.face !== 'open') return; show('rest'); const lines = act ? act() : null; if (lines && !w.menu && !w.held) w.say(lines, WRIST.said); }); return;
    }
    const mine = w.waiting = { report: h.report, at: now() }; show('sent');
    h.ear.stop().then((got = {}) => {
      if (w.waiting !== mine) return; // taken back already
      // a slip of a second, or nothing but silence, is not a note: it is told so, and nothing goes
      if (!usableVoice(got)) { w.waiting = null; show(got && got.voice ? 'quiet' : 'none', WRIST.note); return; }
      h.report.voice = got.voice; leave(mine);
    });
  };
  return w;
}
