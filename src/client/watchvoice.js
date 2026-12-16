// What can be said to the watch, made from what is on it: every app and every row is a phrase, so a row added to an app can be said the same day. Orders have words of their own (voicewords.js).
// A row: { id, label, run, and one of: turn(v) with on, how it stands (a switch: "music off", "turn on music"), nudge(d) (a step up or down: "effects up") }. No DOM and no sound here.
import { plain } from './voicewords.js';

// apps: [{ id, label, items, open }], words: { id: [other ways to say it] }. Gives [{ app, id, phrases, run }], the first to claim a phrase keeps it
export function commands(apps, ways = {}) {
  const taken = new Set(), out = [], names = (id, label) => [...new Set([label, ...(ways[id] || [])].map(plain).filter(Boolean))];
  const add = (app, id, phrases, run, v) => { const mine = phrases.map(plain).filter(p => p && !taken.has(p)); for (const p of mine) taken.add(p); if (mine.length) out.push({ app, id, v, phrases: [...new Set(mine)], run }); };
  for (const a of apps) add(a.id, null, names('app-' + a.id, a.label).flatMap(n => [n, `open ${n}`]), () => a.open());
  for (const a of apps) for (const it of a.items) {
    const N = names(it.id, it.label), each = f => N.flatMap(f);
    if (it.turn) { add(a.id, it.id, each(n => [`${n} on`, `turn on ${n}`, `show ${n}`]), () => it.turn(true), true);
      // "turn the map off" over noise is heard as "on" (the f is lost), and nobody asks for what already is: said of a thing that is on, it means off
      add(a.id, it.id, each(n => [`turn ${n} on`]), () => it.turn(!it.on), true); add(a.id, it.id, each(n => [`${n} off`, `turn off ${n}`, `turn ${n} off`, `hide ${n}`, `no ${n}`]), () => it.turn(false), false); }
    else if (it.nudge) { add(a.id, it.id, each(n => [`${n} up`, `more ${n}`]), () => it.nudge(1), 1); add(a.id, it.id, each(n => [`${n} down`, `less ${n}`]), () => it.nudge(-1), -1); }
    else add(a.id, it.id, each(n => a.id === 'play' ? [n, `play ${n}`] : a.id === 'go' ? [n, `open ${n}`, `go to ${n}`] : [n]), it.run);
  }
  // the name of a switch or a step and nothing more: the watch opens on that row
  for (const a of apps) a.items.forEach((it, i) => { if (it.turn || it.nudge) add(a.id, null, names(it.id, it.label), () => a.open(i)); });
  return out;
}
export const phrasesOf = list => list.flatMap(c => c.phrases);
// what was heard, as one of them, or null. An unknown word in it makes it none
export function findCommand(heard, list) { const raw = String(heard ?? ''), t = plain(raw); return !t || raw.includes('[unk]') ? null : list.find(c => c.phrases.includes(t)) || null; }
