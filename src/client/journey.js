// Play moments, the page's side (rules shared with the server: src/net/journey.js). It notes each moment of a visit once or as often as it happens, gathers them,
// and hands a small batch to `post` every few seconds and when the page is hidden. The only names are a random number kept in this browser (to count a player
// who comes back another day) and another for this visit. Off means nothing is noted, nothing is sent, and no number is made.
// No DOM, no timers of its own, no storage of its own: main wiring (journeywire.js) gives it all three, so node --test can run it.
import { JOURNEY, makeBatch } from '../net/journey.js';

const hex = rand => { let s = ''; while (s.length < 16) s += Math.floor(rand() * 36).toString(36); return s; };

// env: { on() whether it may send, post(body, final) sends (final: the page is going, use a beacon), kv: { get(k), set(k, v) }, day() 'YYYY-MM-DD' of this machine,
//        now() ms, rand() 0..1, later(fn, ms) one timer, layout 'desk'|'phone', version }
export function createJourney(env) {
  const { on, post, kv, now, rand, later } = env;
  const t0 = now(), once = new Set(), queue = [];
  let hidden = false, inst = null, sid = null, sent = 0, timer = false, match = null, origin = null;
  const secs = () => Math.max(0, Math.round((now() - t0) / 1000));
  const ids = () => { if (inst) return true; if (!on()) return false; const k = kv.get('journey'); inst = k && typeof k.inst === 'string' && /^[a-z0-9]{12,32}$/.test(k.inst) ? k.inst : hex(rand); sid = hex(rand); return true; };

  function send(final = false) {
    timer = false; if (!queue.length) return;
    while (queue.length) { const ev = queue.splice(0, JOURNEY.maxBatch); if (on()) post(makeBatch(inst, sid, ev), final); }
  }
  function note(n, fields = {}, onceKey = null) {
    if (n !== 'hide') hidden = false; if (onceKey && once.has(onceKey)) return; if (!on() || !ids() || sent >= JOURNEY.maxSession) return;
    if (onceKey) once.add(onceKey); sent++; queue.push({ n, t: secs(), ...fields });
    if (!timer) { timer = true; later(() => send(), JOURNEY.flushMs); }
  }
  const J = {
    // the page opened. back: this install came on an earlier day (kept as the day it was last here; today's is written now)
    start() {
      if (!on() || !ids()) return; const k = kv.get('journey') || {}, today = env.day();
      note('start', { layout: env.layout, ver: String(env.version), back: !!k.last && k.last !== today }, 'start');
      kv.set('journey', { inst, last: today });
    },
    input() { note('input', {}, 'input'); },
    // the player's body, every frame of a match (null: not in a match): the first time it is more than half a metre from where it began, he moved
    body(p) {
      if (!p || !match || once.has('move')) return; if (!origin) { origin = { x: p.x, y: p.y, z: p.z }; return; }
      if (Math.hypot(p.x - origin.x, p.y - origin.y, p.z - origin.z) > 0.5) note('move', {}, 'move');
    },
    freeze() { note('freeze', {}, 'freeze'); },
    frozen() { note('frozen', {}, 'frozen'); },
    // a match begun (the one before it, if it never ended, was left)
    begin({ kind, room = false, humans = 1 }) {
      J.left(); match = { kind: String(kind).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'x', t: now() }; origin = null;
      note('match', { kind: match.kind, room: !!room, humans: Math.max(1, Math.min(80, humans | 0 || 1)) });
      if (match.kind === 'train') note('tutstart', {}, 'tutstart');
    },
    finish(res) { // 'won' | 'lost' | 'draw'
      if (!match) return; const m = match; match = null;
      note('end', { kind: m.kind, res, secs: Math.min(86400, Math.round((now() - m.t) / 1000)) });
      if (m.kind === 'train') note('tutend', {}, 'tutend');
    },
    // the first minute's prompts are over: finished or skipped (the match they were in ends as left, so no `tutend` comes from it)
    tutorial(how) { note(how === 'skip' ? 'tutskip' : 'tutend', {}, how === 'skip' ? 'tutskip' : 'tutend'); },
    left() { if (!match) return; const m = match; match = null; note('end', { kind: m.kind, res: 'left', secs: Math.min(86400, Math.round((now() - m.t) / 1000)) }); },
    room(humans) { note('room', { humans: Math.max(1, Math.min(80, humans | 0 || 1)) }); },
    // the page was hidden or is closing: everything goes now by beacon (a match left open stays open: a hidden page pauses it and may come back)
    hide() { if (!hidden) note('hide'); hidden = true; send(true); }, // (the browser says it twice, the tab hidden and then the page gone)
    flush() { send(false); },
  };
  return J;
}
