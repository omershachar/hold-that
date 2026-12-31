// What is said to the watch, understood by its meaning and not by an exact sentence: the thing named and what is wanted of it ("take the map away", "map off", "hide the map please" are one). The things are the
// watch's own lists, so a row added to an app is understood the same day. No DOM and no sound here. The wheel is held to talk, so what is heard is meant for the watch: a word or two lost still does what is left.
// A row: { id, label, run, mute (its name is somebody's, or a code: not a thing to say), and one of: turn(v) with on, how it stands (a switch), nudge(d) (a step up or down) }
import { ORDER_KINDS, SQUAD_WORDS, plain } from './voicewords.js';

const set = s => new Set(s.split(' '));
// words that carry nothing, and the ones that say what is wanted
const FILL = set("the a an my me i to it is of for this that these want wants would like lets let's can could you please now some just and be make set put get give us we with in at all's'");
const WANT = { off: set('off hide away remove stop no kill without disable close lose gone'), on: set('on show back enable bring display give'), up: set('up more louder higher bigger raise increase wider faster better'), down: set('down less lower quieter smaller reduce decrease softer slower narrower turn-down') };
const PLAY = set('play start begin try fight'), GO = set('open go enter visit'), ORDER_KEYS = { follow: ['follow'], hold: ['hold', 'star'], gate: ['gate', 'rush'], spread: ['spread'], lock: ['lock'] };
const SQUAD = { ...SQUAD_WORDS, everybody: 'all', everyone: 'all', team: 'all' };
const tokens = t => plainLong(t).split(' ').filter(Boolean), core = t => tokens(t).filter(w => !FILL.has(w));
const plainLong = t => String(t ?? '').toLowerCase().replace(/\[unk\]/g, ' ').replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim();

// apps: [{ id, label, items, open(at) }], ways: { id: [other names] }. Gives the things: [{ app, id, kind: 'app' | 'switch' | 'step' | 'mode' | 'go' | 'do', names: [[words]], it, at, open }]
export function things(apps, ways = {}) {
  const names = (id, label) => [label, ...(ways[id] || [])].map(core).filter(n => n.length);
  // (an app of one thing that is done at once, freezing everyone, is that thing)
  return [...apps.filter(a => !(a.items.length === 1 && !a.items[0].turn && !a.items[0].nudge)).map(a => ({ app: a.id, id: null, kind: 'app', names: names('app-' + a.id, a.label), open: () => a.open() })),
    ...apps.flatMap(a => a.items.map((it, at) => it.mute ? null : ({ app: a.id, id: it.id, kind: it.turn ? 'switch' : it.nudge ? 'step' : a.id === 'play' && it.id.startsWith('mode-') ? 'mode' : a.id === 'go' ? 'go' : 'do', names: names(it.id, it.label), it, at, open: () => a.open(at) })).filter(Boolean))];
}
// where a name stands in what was said: all its words in their order, next to each other
const within = (said, name) => { for (let i = 0; i + name.length <= said.length; i++) if (name.every((w, k) => said[i + k] === w)) return i; return -1; };

// what was heard -> { order: { which, kind } } or { app, id, v, thing, run } or null. words: the player's own words for the orders
export function understand(heard, list, words = {}) {
  const all = tokens(heard), said = core(heard); if (!all.length) return null; const text = all.join(' ');
  const which = () => { const w = all.find((x, i) => Object.hasOwn(SQUAD, x) && !(x === 'one' && all[i + 1] === 'two')); return w == null ? null : SQUAD[w]; };
  // an order in the player's own words comes before everything
  const whole = ORDER_KINDS.find(k => words[k] && ` ${text} `.includes(` ${words[k]} `)); if (whole) return { order: { which: which(), kind: whole } };
  const has = s => all.some(w => s.has(w)), want = /^(please )?(make|put) (it|this|that|the game|everything) /.test(text) && !has(WANT.off) ? 'on' : has(WANT.off) ? 'off' : has(WANT.down) ? 'down' : has(WANT.up) ? 'up' : has(WANT.on) ? 'on' : null, play = has(PLAY), go = has(GO);
  const fits = { switch: want === 'off' || want === 'on' ? 3 : 1, step: want === 'up' || want === 'down' ? 3 : 0, mode: play ? 3 : 1, go: go ? 3 : 1, app: go ? 2 : want ? 0 : 2, do: 1 };
  let best = null, top = 0;
  for (const t of list) for (const n of t.names) { if (within(said, n) < 0) continue;
    // the longer the name the surer; a name that is only one of the words of wanting ("stop") counts least
    const bare = n.length === 1 && (Object.values(WANT).some(s => s.has(n[0])) || PLAY.has(n[0])), score = (bare ? 0.5 : 1 + n.length) * 10 + n.join('').length / 10 + fits[t.kind] * 3; if (score > top) { top = score; best = t; } }
  const key = ORDER_KINDS.find(k => ORDER_KEYS[k].some(w => all.includes(w)));
  if (key && (!best || top < 12)) return { order: { which: which(), kind: key } }; if (!best) return null;
  const { app, id, kind, it, open } = best, as = (v, run) => ({ app, id, v, thing: best, run });
  if (kind === 'switch') { if (want === 'on' || want === 'off') { const meant = want === 'off' ? false : /\bturn\b/.test(text) && it.on ? false : true; return as(meant, () => it.turn(meant)); } return as(null, open); } // ("turn ... off" over noise is heard as "on": the f is lost, and nobody asks for what already is)
  if (kind === 'step') { const d = want === 'up' || want === 'on' ? 1 : want === 'down' || want === 'off' ? -1 : 0; return d ? as(d, () => it.nudge(d)) : as(null, open); }
  return as(null, kind === 'app' ? open : it.run);
}

// said with no button held, it is for the Slab only when it is called first (its old name, watch, still wakes it): what comes after its name ('' for the name alone), or null
export function woken(heard) { const m = /^(?:\[unk\] )*(?:(?:hey|okay|the|my) )?(?:slab|watch)\b(.*)$/.exec(String(heard ?? '').trim().toLowerCase()); return m ? m[1].trim() : null; }

// the sentences the recogniser is told to expect, and every word of them alone, so that others made of the same words are heard too
export function sentences(list) {
  const out = new Set(), say = s => out.add(plain(s)), the = n => `the ${n}`;
  for (const t of list) for (const n of t.names.map(x => x.join(' '))) {
    say(n);
    if (t.kind === 'switch') for (const s of [`${n} on`, `${n} off`, `turn on ${the(n)}`, `turn off ${the(n)}`, `turn ${the(n)} on`, `turn ${the(n)} off`, `show ${the(n)}`, `show me ${the(n)}`, `hide ${the(n)}`, `take ${the(n)} away`, `make it a ${n}`, `make it ${n}`, `stop ${the(n)}`]) say(s);
    else if (t.kind === 'step') for (const s of [`${n} up`, `${n} down`, `turn ${the(n)} up`, `turn ${the(n)} down`, `${n} louder`, `${n} quieter`, `more ${n}`, `less ${n}`, `raise ${the(n)}`, `lower ${the(n)}`]) say(s);
    else if (t.kind === 'mode') for (const s of [`play ${n}`, `let's play ${n}`, `i want to play ${n}`, `start ${n}`]) say(s);
    else if (t.kind === 'go' || t.kind === 'app') for (const s of [`open ${n}`, `open ${the(n)}`, `go to ${n}`, `go to ${the(n)}`, `show me ${the(n)}`]) say(s);
    else for (const s of [`${n} the game`, `${n} the battle`, `${n} please`]) say(s);
  }
  for (const w of new Set([...out].join(' ').split(' '))) out.add(w);
  for (const w of ['slab', 'hey slab', 'watch', 'hey watch', 'please', 'everybody', 'everyone', 'make it', 'remove', 'bring back', 'higher', 'lower']) out.add(w);
  return [...out];
}
