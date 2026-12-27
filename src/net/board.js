// The board: one whiteboard for everybody who opens the game from the same server. A note is { id, text, area, x, y, by, at, r, says }: x and y say its place in the order of its column (inOrder) and nothing else, r goes up with every change to the note itself;
// from, when whoever wrote it down is not who asked for it, is who asked; pic, when it has one, is the name of a picture or a short film of the thing itself, a file the host put in the board's pics folder (server/board.mjs);
// says, when anybody has answered, are the answers under it, oldest first: { text, by, at }. voice and secs, when a note or an answer was said aloud (0.51.0), are the name of a recording the server kept (server/board.mjs, voice/) and its length in seconds; its text may then be empty.
// lanes: the columns anybody added after Done, in order, { id, name, by, at }; a note in one has its id as its area. They came in 0.48.0: a page from before them is never sent a note in one (server/app.mjs)
// What may be written on it, and what each change does. No DOM and no files here: the server (server/board.mjs) keeps it, the page (src/client/board.js) draws it, node --test runs it.
// draft: a suggestion, work not yet agreed on. It came in 0.47.0: a page from before it does not know the area, so the server shows it drafts only when it asks for them (server/app.mjs)
import { cleanShare } from './share.js';
// setup, when it has one, is somebody's settings (share.js), to be put on from the note
export const AREAS = ['draft', 'todo', 'doing', 'done'], BOARD = { text: 160, name: 20, notes: 150, away: 150, says: 40, lanes: 8, lane: 20, voiceBytes: 1000 * 1024, voiceSecs: 60, voiceFiles: 2000 };
// a note is one size, w by h, with gap under it, whatever is on it: a column is a list of equal slots. A place in it is still sent and kept as x (0 to 1) and y (0 to ymax), as when notes lay where they were let go, so an older page and an agent
// that knows nothing of slots go on working: only the order of the numbers counts. SLOT is the step between two notes written down tidily, FIRST the first one's y, NEAR the least that must lie between two for another to go in there
export const CLOTH = { w: 412, h: 112, gap: 12, ymax: 100 }, SLOT = 0.2, FIRST = 0.05, NEAR = 0.002;
const line = (s, n) => typeof s === 'string' ? s.replace(/[\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '', at01 = v => Math.round(Math.max(0, Math.min(1, +v || 0)) * 1000) / 1000;
const atY = v => Math.round(Math.max(0, Math.min(CLOTH.ymax, +v || 0)) * 1000) / 1000, isLane = s => typeof s === 'string' && /^l[a-z0-9]{4,12}$/.test(s);
const isId = s => typeof s === 'string' && /^[a-z0-9]{4,12}$/.test(s);
export const isPic = s => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,40}\.(jpg|png|webp|webm|mp4)$/.test(s);
export const isVoice = s => typeof s === 'string' && /^v[a-f0-9]{16}\.(webm|ogg|m4a)$/.test(s);
// what a recording is, from its first bytes and what the sender called it: the file's extension, or null. Only what a browser's recorder makes: webm (Chrome, Firefox), ogg (Firefox), mp4 (Safari, and Chrome lately)
export function voiceKind(buf, type) {
  const t = String(type || '').split(';')[0].trim().toLowerCase(), b = buf;
  if (!b || b.length < 12 || b.length > BOARD.voiceBytes) return null;
  if (t === 'audio/webm' && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'webm';
  if (t === 'audio/ogg' && b.toString('latin1', 0, 4) === 'OggS') return 'ogg';
  if ((t === 'audio/mp4' || t === 'audio/x-m4a') && b.toString('latin1', 4, 8) === 'ftyp') return 'm4a';
  return null;
}
export const voiceSecs = v => { const n = Math.round(+v); return Number.isFinite(n) && n >= 1 && n <= BOARD.voiceSecs ? n : 0; };
const voiceOf = o => isVoice(o.voice) ? { voice: o.voice, secs: voiceSecs(o.secs) || 1 } : null;
export const emptyBoard = () => ({ v: 0, notes: [], away: [], lanes: [] });

// what was sent, as one of the ten changes, or null. Only what a change needs is taken from it
export function cleanChange(o) {
  if (!o || typeof o !== 'object') return null; const by = line(o.by, BOARD.name), area = AREAS.includes(o.area) || isLane(o.area) ? o.area : null;
  if (o.op === 'lane') { const name = line(o.name, BOARD.lane); return name ? { op: 'lane', name, by } : null; }
  if (o.op === 'add') { const text = line(o.text, BOARD.text), v = voiceOf(o); return (text || v) && area ? { op: 'add', text, area, by, ...(v || {}), ...(o.setup && cleanShare(o.setup) ? { setup: cleanShare(o.setup) } : {}), ...(line(o.from, BOARD.name) ? { from: line(o.from, BOARD.name) } : {}), ...(o.x != null && o.y != null ? { x: at01(o.x), y: atY(o.y) } : {}) } : null; }
  if (!isId(o.id)) return null;
  if (o.op === 'unlane') return isLane(o.id) ? { op: 'unlane', id: o.id, by } : null;
  if (o.op === 'from') return { op: 'from', id: o.id, from: line(o.from, BOARD.name), by };
  if (o.op === 'pic') return o.pic === '' || isPic(o.pic) ? { op: 'pic', id: o.id, pic: o.pic, by } : null;
  if (o.op === 'say') { const text = line(o.text, BOARD.text), v = voiceOf(o); return text || v ? { op: 'say', id: o.id, text, by, ...(v || {}) } : null; }
  if (o.op === 'move') return area ? { op: 'move', id: o.id, area, by, ...(Number.isInteger(o.r) ? { r: o.r } : {}), ...(o.x != null && o.y != null ? { x: at01(o.x), y: atY(o.y) } : {}) } : null;
  if (o.op === 'edit') { const text = line(o.text, BOARD.text); return text && Number.isInteger(o.r) ? { op: 'edit', id: o.id, text, r: o.r, by } : null; }
  return o.op === 'away' || o.op === 'back' ? { op: o.op, id: o.id, by } : null;
}
// a column's notes in their order, the first slot first: by y, then x, then the order of the list. Done is read from its foot: what came last (it goes under the others, as it always did) is first there, so Done is newest first
const upward = (notes, area) => notes.filter(n => n.area === area).sort((a, b) => a.y - b.y || a.x - b.x);
export const inOrder = (notes, area) => area === 'done' ? upward(notes, area).reverse() : upward(notes, area);
// the y that puts a note in slot i of a column whose other notes are these (in their order): between its two neighbours, whose own places stay as they are
export function slotY(others, area, i) {
  const up = area === 'done' ? [...others].reverse() : others, k = area === 'done' ? up.length - i : i, a = up[k - 1], b = up[k];
  return atY(b ? ((a ? a.y : 0) + b.y) / 2 : a ? a.y + SLOT : FIRST);
}
// where a note goes when nobody says: the end of the column, and in Done the top. Both are the greatest y
const lastY = (notes, area) => { const up = upward(notes, area); return up.length ? atY(up[up.length - 1].y + SLOT) : FIRST; };
// the slot under a point, py pixels under the top of the first one, in a column of so many other notes
export const slotAt = (py, count) => Math.max(0, Math.min(count, Math.floor((py + CLOTH.gap / 2) / (CLOTH.h + CLOTH.gap))));
// a column with two notes too close for a third to go between is numbered again, in the order it has: only x and y change, and no note's r. Every column, when a board is opened (server/board.mjs)
export function settle(notes, area) { const up = upward(notes, area); let was = 0; if (up.some(n => { const near = n.y - was < NEAR; was = n.y; return near; })) up.forEach((n, i) => { n.x = 0; n.y = atY(FIRST + i * SLOT); }); }
export function settleAll(b) { for (const a of new Set(b.notes.map(n => n.area))) settle(b.notes, a); return b; }
// one change done to the board (changed in place). Gives { ok, id } or { ok: false, why: 'full' | 'gone' | 'changed' }. Nothing is ever deleted at once: a note put away can be brought back until 150 others have been
// A column: at most eight beside the four, no two with one name; taken away only when no note is in it. A note put away from a column that has gone comes back in Drafts
export function applyChange(b, c, { id, at }) {
  const lanes = b.lanes ||= [], known = a => AREAS.includes(a) || lanes.some(l => l.id === a);
  if (c.op === 'lane') { if (lanes.length >= BOARD.lanes) return { ok: false, why: 'lanes' }; if (lanes.some(l => l.name.toLowerCase() === c.name.toLowerCase())) return { ok: false, why: 'same' }; lanes.push({ id: 'l' + id, name: c.name, by: c.by, at }); b.v++; return { ok: true, id: 'l' + id }; }
  if (c.op === 'unlane') { const i = lanes.findIndex(l => l.id === c.id); if (i < 0) return { ok: false, why: 'gone' }; if (b.notes.some(n => n.area === c.id)) return { ok: false, why: 'busy' }; lanes.splice(i, 1); b.v++; return { ok: true, id: c.id }; }
  if ((c.op === 'add' || c.op === 'move') && !known(c.area)) return { ok: false, why: 'lane' };
  if (c.op === 'add') { if (b.notes.length >= BOARD.notes) return { ok: false, why: 'full' }; const [x, y] = c.x != null ? [c.x, c.y] : [0, lastY(b.notes, c.area)]; b.notes.push({ id, text: c.text, area: c.area, x, y, by: c.by, at, r: 1, ...(c.from ? { from: c.from } : {}), ...(c.voice ? { voice: c.voice, secs: c.secs } : {}), ...(c.setup ? { setup: c.setup } : {}) }); settle(b.notes, c.area); b.v++; return { ok: true, id }; }
  const from = c.op === 'back' ? b.away : b.notes, i = from.findIndex(n => n.id === c.id); if (i < 0) return { ok: false, why: 'gone' }; const n = from[i];
  // an answer under a note: the note itself is as it was (its r too, so whoever is writing on it is not told it changed). Past 40 the oldest goes
  if (c.op === 'say') { (n.says ||= []).push({ text: c.text, by: c.by, at, ...(c.voice ? { voice: c.voice, secs: c.secs } : {}) }); if (n.says.length > BOARD.says) n.says.shift(); b.v++; return { ok: true, id: n.id }; }
  // who asked for it, and its picture: neither changes what the note says (an empty one takes it off)
  if (c.op === 'from' || c.op === 'pic') { const k = c.op; if (c[k]) n[k] = c[k]; else delete n[k]; b.v++; return { ok: true, id: n.id }; }
  if (c.op === 'edit') { if (n.r !== c.r) return { ok: false, why: 'changed' }; n.text = c.text; }
  // (r, when it is sent, is the note as the sender last saw it: an Undo must not take back what somebody else did since)
  else if (c.op === 'move') { if (c.r != null && n.r !== c.r) return { ok: false, why: 'changed' }; const [x, y] = c.x != null ? [c.x, c.y] : [0, lastY(b.notes.filter(m => m !== n), c.area)]; n.area = c.area; n.x = x; n.y = y; b.notes.push(b.notes.splice(i, 1)[0]); settle(b.notes, c.area); }
  else if (c.op === 'away') { b.notes.splice(i, 1); b.away.push(n); if (b.away.length > BOARD.away) b.away.shift(); }
  else { if (b.notes.length >= BOARD.notes) return { ok: false, why: 'full' }; b.away.splice(i, 1); if (!known(n.area)) { n.x = 0; n.y = lastY(b.notes, 'draft'); n.area = 'draft'; } b.notes.push(n); settle(b.notes, n.area); }
  n.r++; b.v++; return { ok: true, id: n.id };
}
