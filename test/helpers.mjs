// What the tests share. Not a test file itself: `npm test` only runs *.test.mjs.
import fs from 'node:fs';
import { step, STEP } from '../src/sim/index.js';

export const sleep = ms => new Promise(r => setTimeout(r, ms));

// step a world through that many seconds of battle; each(w, i) runs before every step
// a world whose bots stand still: a rule's test that needs no opponent keeps the forest's bot from flying at the pilot (soldierThink skips an inert army)
export const stillBots = w => { for (const a of w.armies) a.inert = true; stillGiants(w); return w; };
// the giants of a room with gravity stand where they are and do nothing (giants.js): for a test of something else
export const stillGiants = w => { for (const g of w.giants || []) g.still = true; return w; };
export const run = (w, seconds, each) => { const n = Math.round(seconds / STEP); for (let i = 0; i < n; i++) { if (each) each(w, i); step(w); } return w; };

// A player's socket to a room server on this machine. next(pred) is the next message that matches, whether it
// has come already or not, and each message is handed out once. closed is the close code, when it comes.
export function wsClient(port, token) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws${token ? '?token=' + token : ''}`), inbox = [], waiters = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); const w = waiters.find(x => x.pred(m)); if (w) { waiters.splice(waiters.indexOf(w), 1); w.res(m); } else inbox.push(m); };
  const next = (pred, ms = 15000) => /* (reached only by a test that fails: a busy machine gets the time it needs) */ { const i = inbox.findIndex(pred); if (i >= 0) return Promise.resolve(inbox.splice(i, 1)[0]);
    // (a wait that ran out is taken off the list: left there it swallowed the next message that matched, and a test missed the one it was about)
    return new Promise((res, rej) => { const w = { pred, res }; waiters.push(w); setTimeout(() => { const k = waiters.indexOf(w); if (k >= 0) waiters.splice(k, 1); rej(new Error('timeout waiting')); }, ms); }); };
  const closed = new Promise(r => ws.addEventListener('close', e => r(e.code)));
  return { ws, inbox, next, closed, open: new Promise(r => { ws.onopen = r; }), send: m => ws.send(JSON.stringify(m)), close: () => ws.close() };
}
// the whole of a soldier's mind as text, ai.js and its parts in mind/: for a test about what it may and may not do
export const mindSource = () => [new URL('../src/sim/ai.js', import.meta.url), ...fs.readdirSync(new URL('../src/sim/mind/', import.meta.url)).sort().map(f => new URL(`../src/sim/mind/${f}`, import.meta.url))].map(f => fs.readFileSync(f, 'utf8')).join('\n');

// a step that, when a swing is winding up (ARC.wind), steps on until its blade leaves, its events kept, and puts every body back where it was and as fast at the press, a raised guard as long up as it was then:
// the tests of the sweep were staged for the moment the blade leaves, and the wind-up is its own rule (test/swingbots, test/giants)
export const pastWindup = step => w => { step(w); if (!w.soldiers.some(s => s.arc && !s.arc.out)) return; const at = w.soldiers.map(s => [s.pos.clone(), s.vel.clone()]), t = w.time;
  while (w.soldiers.some(s => s.arc && !s.arc.out)) step(w); w.soldiers.forEach((s, i) => { s.pos.copy(at[i][0]); s.vel.copy(at[i][1]); if (s.guard) s.guardT += w.time - t; }); };
