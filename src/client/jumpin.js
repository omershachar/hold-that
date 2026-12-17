// Jump in: the game opened by the Bot Lab (src/lab/page.js), in a frame over it, at one second of a battle of bots and in one soldier's body. The lab leaves what it wants in its own window (`__labJump`: line, name,
// clock, view: where a ghost starts and how he looks, cover(): there is something to see, ready(), keep(line), done(line)); this builds the battle up to there, hands it to the game, keeps every command (src/lab/timeline.js) and gives the timeline back. With no lab round it, there is none of this
import { createWorld, step, drainEvents, emptyCommand, jumpIn, jumpOut, applyOps, setCommand, stateHash } from '../sim/index.js';
import { playLine, keepLine, shorten, branch } from '../lab/timeline.js';
import { makeTale, tell } from './timeback.js';
const sim = { jumpIn, jumpOut, applyOps, setCommand, emptyCommand, stateHash };

export function labAsks() { try { return (location.hash === '#jump' && window.parent !== window && window.parent.__labJump) || null; } catch { return null; } }

// host: enter(world) puts the game into it, words (WORDS.jump)
export function makeJump(ask, host) {
  const cover = document.createElement('div'), bar = document.createElement('div'), W = host.words; cover.id = 'jumpcover'; bar.id = 'jumpbar'; bar.hidden = true; bar.setAttribute('role', 'status'); document.body.append(cover, bar); document.body.classList.add('jumped');
  const [tick, id] = ask.line.acts.at(-1), J = { wait: false, tale: null, busy: false, n: 0 };
  const put = (text, share) => { cover.innerHTML = '<b></b><i><u></u></i>'; cover.firstChild.textContent = text; cover.querySelector('u').style.width = share * 100 + '%'; };
  put(W.build(ask), 0); ask.cover();
  // the battle up to the second, in slices, so the page can draw how far it is
  J.build = () => {
    const line = J.n++ ? branch(ask.line, tick, id) : ask.line, past = { ...ask.line, acts: ask.line.acts.slice(0, -1) }, w = createWorld({ pilots: 0, ...line.cfg, own: true }), feed = playLine(sim, past); J.busy = true; J.wait = true; cover.hidden = false; bar.hidden = true; put(W.build(ask), 0);
    const go = () => { const t0 = performance.now(); while (w.tick < tick && performance.now() - t0 < 60) { feed(w); step(w); if (w.events.length > 500) drainEvents(w); } cover.querySelector('u').style.width = (w.tick / Math.max(1, tick) * 100).toFixed(1) + '%'; if (w.tick < tick) { setTimeout(go); return; }
      feed.hands(w); // (done by hand on the very tick he comes in)
      drainEvents(w); if (!jumpIn(w, id)) { ask.done(null); return; } J.tale = makeTale(line.cfg, line, keepLine(sim, line), tick + 1); J.start = w.tick; J.busy = false; host.enter(w); cover.hidden = true; J.say(); ask.ready(); };
    setTimeout(go);
  };
  J.say = () => { bar.hidden = false; bar.classList.toggle('wait', J.wait); bar.innerHTML = J.wait ? `<b></b><span></span>` : '<span></span>'; if (J.wait) bar.firstChild.textContent = W.you(ask); bar.lastChild.textContent = J.wait ? W.wait(host.device()) : W.back(host.device()); };
  J.go = () => { if (!J.wait || J.busy) return; J.wait = false; J.say(); };
  J.ask = c => shorten(c); J.keep = w => { if (J.tale) tell(J.tale, w); };
  // what was played until now, or null when nothing was
  J.end = w => { const T = J.tale; J.tale = null; return T && w.tick > J.start ? T.K.leave(w) : null; };
  J.still = () => { J.wait = true; J.say(); };
  // the battle is over: the timeline ends with it, not with the slow turn after it
  J.over = w => { J.ended = J.end(w); }; const all = w => { const l = J.ended || J.end(w); J.ended = null; return l; };
  J.leave = w => ask.done(all(w)); J.again = w => { const l = all(w); if (l) ask.keep(l); J.build(); };
  // time stands still until the first key, click, touch or stick, so there is a moment to look round
  const free = e => { if (!J.wait || J.busy || !host.playing()) return; if (e.type === 'keydown' && (e.repeat || /^(Escape|Tab|F\d+|Alt|Control|Meta|OS)/.test(e.code) || e.ctrlKey || e.metaKey)) return; if (e.type === 'mousedown' && !host.looking()) return; J.go(); };
  for (const t of ['keydown', 'mousedown', 'touchend']) window.addEventListener(t, free, true);
  return J;
}
