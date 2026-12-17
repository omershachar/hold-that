// The board: one whiteboard for everybody who opens the game from the same server. A note is { id, text, area, x, y, by, at, r, says }: x and y are 0 to 1 across its area, r goes up with every change to the note itself;
// from, when whoever wrote it down is not who asked for it, is who asked; pic, when it has one, is the name of a picture or a short film of the thing itself, a file the host put in the board's pics folder (server/board.mjs);
// says, when anybody has answered, are the answers under it, oldest first: { text, by, at }.
// What may be written on it, and what each change does. No DOM and no files here: the server (server/board.mjs) keeps it, the page (src/client/board.js) draws it, node --test runs it.
// draft: a suggestion, work not yet agreed on. It came in 0.47.0: a page from before it does not know the area, so the server shows it drafts only when it asks for them (server/app.mjs)
export const AREAS = ['draft', 'todo', 'doing', 'done'], BOARD = { text: 160, name: 20, notes: 150, away: 150, says: 40 };
const line = (s, n) => typeof s === 'string' ? s.replace(/[\p{Cc}\p{Cf}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '', at01 = v => Math.round(Math.max(0, Math.min(1, +v || 0)) * 1000) / 1000;
const isId = s => typeof s === 'string' && /^[a-z0-9]{4,12}$/.test(s);
export const isPic = s => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,40}\.(jpg|png|webp|webm|mp4)$/.test(s);
export const emptyBoard = () => ({ v: 0, notes: [], away: [] });

// what was sent, as one of the eight changes, or null. Only what a change needs is taken from it
export function cleanChange(o) {
  if (!o || typeof o !== 'object') return null; const by = line(o.by, BOARD.name), area = AREAS.includes(o.area) ? o.area : null;
  if (o.op === 'add') { const text = line(o.text, BOARD.text); return text && area ? { op: 'add', text, area, by, ...(line(o.from, BOARD.name) ? { from: line(o.from, BOARD.name) } : {}), ...(o.x != null && o.y != null ? { x: at01(o.x), y: at01(o.y) } : {}) } : null; }
  if (!isId(o.id)) return null;
  if (o.op === 'from') return { op: 'from', id: o.id, from: line(o.from, BOARD.name), by };
  if (o.op === 'pic') return o.pic === '' || isPic(o.pic) ? { op: 'pic', id: o.id, pic: o.pic, by } : null;
  if (o.op === 'say') { const text = line(o.text, BOARD.text); return text ? { op: 'say', id: o.id, text, by } : null; }
  if (o.op === 'move') return area ? { op: 'move', id: o.id, area, by, ...(o.x != null && o.y != null ? { x: at01(o.x), y: at01(o.y) } : {}) } : null;
  if (o.op === 'edit') { const text = line(o.text, BOARD.text); return text && Number.isInteger(o.r) ? { op: 'edit', id: o.id, text, r: o.r, by } : null; }
  return o.op === 'away' || o.op === 'back' ? { op: o.op, id: o.id, by } : null;
}
// an open place in an area, read as a page is: left to right, then down. A full one gives the place with the most room round it
export function openPlace(notes, area) {
  const here = notes.filter(n => n.area === area); let best = [0, 0], room = -1;
  for (let j = 0; j < 6; j++) for (const x of [0, 1]) { const y = j / 5, near = here.reduce((d, n) => Math.min(d, Math.max(Math.abs(n.x - x) / 0.7, Math.abs(n.y - y) / 0.17)), 9); if (near >= 1) return [x, y]; if (near > room) { room = near; best = [x, y]; } }
  return best;
}
// one change done to the board (changed in place). Gives { ok, id } or { ok: false, why: 'full' | 'gone' | 'changed' }. Nothing is ever deleted at once: a note put away can be brought back until 150 others have been
export function applyChange(b, c, { id, at }) {
  if (c.op === 'add') { if (b.notes.length >= BOARD.notes) return { ok: false, why: 'full' }; const [x, y] = c.x != null ? [c.x, c.y] : openPlace(b.notes, c.area); b.notes.push({ id, text: c.text, area: c.area, x, y, by: c.by, at, r: 1, ...(c.from ? { from: c.from } : {}) }); b.v++; return { ok: true, id }; }
  const from = c.op === 'back' ? b.away : b.notes, i = from.findIndex(n => n.id === c.id); if (i < 0) return { ok: false, why: 'gone' }; const n = from[i];
  // an answer under a note: the note itself is as it was (its r too, so whoever is writing on it is not told it changed). Past 40 the oldest goes
  if (c.op === 'say') { (n.says ||= []).push({ text: c.text, by: c.by, at }); if (n.says.length > BOARD.says) n.says.shift(); b.v++; return { ok: true, id: n.id }; }
  // who asked for it, and its picture: neither changes what the note says (an empty one takes it off)
  if (c.op === 'from' || c.op === 'pic') { const k = c.op; if (c[k]) n[k] = c[k]; else delete n[k]; b.v++; return { ok: true, id: n.id }; }
  if (c.op === 'edit') { if (n.r !== c.r) return { ok: false, why: 'changed' }; n.text = c.text; }
  else if (c.op === 'move') { const [x, y] = c.x != null ? [c.x, c.y] : openPlace(b.notes.filter(m => m !== n), c.area); n.area = c.area; n.x = x; n.y = y; b.notes.push(b.notes.splice(i, 1)[0]); } // (the one moved last lies on top)
  else if (c.op === 'away') { b.notes.splice(i, 1); b.away.push(n); if (b.away.length > BOARD.away) b.away.shift(); }
  else { if (b.notes.length >= BOARD.notes) return { ok: false, why: 'full' }; b.away.splice(i, 1); b.notes.push(n); }
  n.r++; b.v++; return { ok: true, id: n.id };
}
