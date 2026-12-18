// The board: one whiteboard for everybody who opens the game from the same server. A note is { id, text, area, x, y, by, at, r, says }: x and y are 0 to 1 across its area, r goes up with every change to the note itself;
// from, when whoever wrote it down is not who asked for it, is who asked; pic, when it has one, is the name of a picture or a short film of the thing itself, a file the host put in the board's pics folder (server/board.mjs);
// says, when anybody has answered, are the answers under it, oldest first: { text, by, at }. voice and secs, when a note or an answer was said aloud (0.51.0), are the name of a recording the server kept (server/board.mjs, voice/) and its length in seconds; its text may then be empty.
// lanes: the columns anybody added after Done, in order, { id, name, by, at }; a note in one has its id as its area. They came in 0.48.0: a page from before them is never sent a note in one (server/app.mjs)
// What may be written on it, and what each change does. No DOM and no files here: the server (server/board.mjs) keeps it, the page (src/client/board.js) draws it, node --test runs it.
// draft: a suggestion, work not yet agreed on. It came in 0.47.0: a page from before it does not know the area, so the server shows it drafts only when it asks for them (server/app.mjs)
export const AREAS = ['draft', 'todo', 'doing', 'done'], BOARD = { text: 160, name: 20, notes: 150, away: 150, says: 40, lanes: 8, lane: 20, voiceBytes: 1000 * 1024, voiceSecs: 60, voiceFiles: 2000 };
// the cloth the board is drawn on, in its own pixels: a column is inner wide, a note w by h (one with a picture or a film, bigW by bigH: a display, not a slip), y 1 is yh down and goes on to ymax, so a column grows downward as far as it needs
export const CLOTH = { w: 200, h: 120, bigW: 412, bigH: 260, gap: 12, inner: 412, yh: 660, ymax: 100 };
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
  if (o.op === 'add') { const text = line(o.text, BOARD.text), v = voiceOf(o); return (text || v) && area ? { op: 'add', text, area, by, ...(v || {}), ...(line(o.from, BOARD.name) ? { from: line(o.from, BOARD.name) } : {}), ...(o.x != null && o.y != null ? { x: at01(o.x), y: atY(o.y) } : {}) } : null; }
  if (!isId(o.id)) return null;
  if (o.op === 'unlane') return isLane(o.id) ? { op: 'unlane', id: o.id, by } : null;
  if (o.op === 'from') return { op: 'from', id: o.id, from: line(o.from, BOARD.name), by };
  if (o.op === 'pic') return o.pic === '' || isPic(o.pic) ? { op: 'pic', id: o.id, pic: o.pic, by } : null;
  if (o.op === 'say') { const text = line(o.text, BOARD.text), v = voiceOf(o); return text || v ? { op: 'say', id: o.id, text, by, ...(v || {}) } : null; }
  if (o.op === 'move') return area ? { op: 'move', id: o.id, area, by, ...(o.x != null && o.y != null ? { x: at01(o.x), y: atY(o.y) } : {}) } : null;
  if (o.op === 'edit') { const text = line(o.text, BOARD.text); return text && Number.isInteger(o.r) ? { op: 'edit', id: o.id, text, r: o.r, by } : null; }
  return o.op === 'away' || o.op === 'back' ? { op: o.op, id: o.id, by } : null;
}
// where each note of one area is drawn, in the cloth's pixels from the area's corner: { x, y, w, h } by id. Each lies at its own x and y, but one that would lie on a note above it goes down below that one:
// nothing ever covers anything. Top first, then left, then the order of the list
const sizeOf = n => n.pic ? [CLOTH.bigW, CLOTH.bigH] : [CLOTH.w, CLOTH.h], over = (a, b) => a.x < b.x + b.w + CLOTH.gap && b.x < a.x + a.w + CLOTH.gap && a.y < b.y + b.h + CLOTH.gap && b.y < a.y + a.h + CLOTH.gap;
export function layOut(notes) {
  const out = new Map(), laid = [];
  for (const n of [...notes].sort((a, b) => a.y - b.y || a.x - b.x)) { const [w, h] = sizeOf(n), r = { x: Math.round(n.x * (CLOTH.inner - w)), y: Math.round(n.y * CLOTH.yh), w, h }; for (let hit; (hit = laid.find(o => over(o, r)));) r.y = hit.y + hit.h + CLOTH.gap; laid.push(r); out.set(n.id, r); }
  return out;
}
// an open place in an area, read as a page is: left to right, then down, as far down as it takes (big: for a note with a picture, which takes the whole width)
export function openPlace(notes, area, big = false) {
  const laid = [...layOut(notes.filter(n => n.area === area)).values()], [w, h] = sizeOf({ pic: big });
  for (let j = 0; j <= CLOTH.ymax * 5; j++) for (const x of big ? [0] : [0, 1]) if (!laid.some(o => over(o, { x: Math.round(x * (CLOTH.inner - w)), y: Math.round(j / 5 * CLOTH.yh), w, h }))) return [x, j / 5];
  return [0, CLOTH.ymax];
}
// one change done to the board (changed in place). Gives { ok, id } or { ok: false, why: 'full' | 'gone' | 'changed' }. Nothing is ever deleted at once: a note put away can be brought back until 150 others have been
// A column: at most eight beside the four, no two with one name; taken away only when no note is in it. A note put away from a column that has gone comes back in Drafts
export function applyChange(b, c, { id, at }) {
  const lanes = b.lanes ||= [], known = a => AREAS.includes(a) || lanes.some(l => l.id === a);
  if (c.op === 'lane') { if (lanes.length >= BOARD.lanes) return { ok: false, why: 'lanes' }; if (lanes.some(l => l.name.toLowerCase() === c.name.toLowerCase())) return { ok: false, why: 'same' }; lanes.push({ id: 'l' + id, name: c.name, by: c.by, at }); b.v++; return { ok: true, id: 'l' + id }; }
  if (c.op === 'unlane') { const i = lanes.findIndex(l => l.id === c.id); if (i < 0) return { ok: false, why: 'gone' }; if (b.notes.some(n => n.area === c.id)) return { ok: false, why: 'busy' }; lanes.splice(i, 1); b.v++; return { ok: true, id: c.id }; }
  if ((c.op === 'add' || c.op === 'move') && !known(c.area)) return { ok: false, why: 'lane' };
  if (c.op === 'add') { if (b.notes.length >= BOARD.notes) return { ok: false, why: 'full' }; const [x, y] = c.x != null ? [c.x, c.y] : openPlace(b.notes, c.area); b.notes.push({ id, text: c.text, area: c.area, x, y, by: c.by, at, r: 1, ...(c.from ? { from: c.from } : {}), ...(c.voice ? { voice: c.voice, secs: c.secs } : {}) }); b.v++; return { ok: true, id }; }
  const from = c.op === 'back' ? b.away : b.notes, i = from.findIndex(n => n.id === c.id); if (i < 0) return { ok: false, why: 'gone' }; const n = from[i];
  // an answer under a note: the note itself is as it was (its r too, so whoever is writing on it is not told it changed). Past 40 the oldest goes
  if (c.op === 'say') { (n.says ||= []).push({ text: c.text, by: c.by, at, ...(c.voice ? { voice: c.voice, secs: c.secs } : {}) }); if (n.says.length > BOARD.says) n.says.shift(); b.v++; return { ok: true, id: n.id }; }
  // who asked for it, and its picture: neither changes what the note says (an empty one takes it off)
  if (c.op === 'from' || c.op === 'pic') { const k = c.op; if (c[k]) n[k] = c[k]; else delete n[k]; b.v++; return { ok: true, id: n.id }; }
  if (c.op === 'edit') { if (n.r !== c.r) return { ok: false, why: 'changed' }; n.text = c.text; }
  else if (c.op === 'move') { const [x, y] = c.x != null ? [c.x, c.y] : openPlace(b.notes.filter(m => m !== n), c.area, !!n.pic); n.area = c.area; n.x = x; n.y = y; b.notes.push(b.notes.splice(i, 1)[0]); } // (the one moved last lies on top)
  else if (c.op === 'away') { b.notes.splice(i, 1); b.away.push(n); if (b.away.length > BOARD.away) b.away.shift(); }
  else { if (b.notes.length >= BOARD.notes) return { ok: false, why: 'full' }; b.away.splice(i, 1); if (!known(n.area)) { [n.x, n.y] = openPlace(b.notes, 'draft', !!n.pic); n.area = 'draft'; } b.notes.push(n); }
  n.r++; b.v++; return { ok: true, id: n.id };
}
