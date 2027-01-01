// Two copies of one board, kept on two machines and changed apart, become one again (mergeBoards in rules.js)
import test from 'node:test'; import assert from 'node:assert/strict';
import { emptyBoard, applyChange, cleanChange, mergeBoards, BOARD } from './rules.js';

let k = 0; const put = (b, o) => { const at = new Date(1.8e12 + ++k * 1000).toISOString(), r = applyChange(b, cleanChange({ by: 'Omer', ...o }), { id: 'aaaa' + k.toString(36).padStart(3, '0'), at }); assert.ok(r.ok, JSON.stringify([o, r])); return r.id; };
const flat = o => o && typeof o === 'object' ? Array.isArray(o) ? o.map(flat) : Object.fromEntries(Object.keys(o).sort().map(k => [k, flat(o[k])])) : o;
const copy = b => structuredClone(b), look = b => JSON.stringify(flat([[...b.notes].sort((x, y) => x.id < y.id ? -1 : 1), [...b.away].sort((x, y) => x.id < y.id ? -1 : 1), [...b.lanes].sort((x, y) => x.id < y.id ? -1 : 1), [...(b.unlaned || [])].sort()]));
// each takes the other in, in either order, and both hold the same and stay there
function meet(a, b) { const a2 = mergeBoards(a, b) || a, b2 = mergeBoards(b, a) || b; assert.equal(look(a2), look(b2), 'both sides hold the same'); assert.equal(mergeBoards(a2, b2), null, 'and nothing is left to take'); assert.equal(mergeBoards(b2, a2), null); return a2; }

test('notes and answers written on both sides are all there, and an empty board takes everything', () => {
  const a = emptyBoard(), id = put(a, { op: 'add', text: 'one', area: 'todo' }); assert.equal(look(meet(emptyBoard(), a)), look(a)); const b = copy(a);
  put(a, { op: 'say', id, text: 'here' }); put(b, { op: 'say', id, text: 'there', by: 'Hillel' }); put(a, { op: 'add', text: 'two', area: 'todo' }); put(b, { op: 'add', text: 'three', area: 'todo' });
  const m = meet(a, b); assert.deepEqual(m.notes.map(n => n.text).sort(), ['one', 'three', 'two']); assert.deepEqual(m.notes.find(n => n.id === id).says.map(s => s.text), ['here', 'there'], 'oldest first'); assert.ok(m.v > a.v, 'an open page sees it is new');
});

test('the side that changed a note since has it: moved, rewritten, put away, brought back', () => {
  const a = emptyBoard(), ids = [1, 2, 3].map(i => put(a, { op: 'add', text: 'n' + i, area: 'todo' })), b = copy(a);
  put(a, { op: 'move', id: ids[0], area: 'done' }); put(b, { op: 'edit', id: ids[1], text: 'new words', r: 1 }); put(b, { op: 'away', id: ids[2] });
  const m = meet(a, b); assert.equal(m.notes.find(n => n.id === ids[0]).area, 'done'); assert.equal(m.notes.find(n => n.id === ids[1]).text, 'new words'); assert.ok(!m.notes.some(n => n.id === ids[2])); assert.equal(m.away[0].id, ids[2]);
  const c = copy(m); put(c, { op: 'back', id: ids[2] }); assert.ok(meet(m, c).notes.some(n => n.id === ids[2]));
});

test('one note rewritten on both sides ends the same on both, whoever asks first', () => {
  const a = emptyBoard(), id = put(a, { op: 'add', text: 'x', area: 'todo' }), b = copy(a); put(a, { op: 'edit', id, text: 'from here', r: 1 }); put(b, { op: 'edit', id, text: 'from there', r: 1 }); put(b, { op: 'from', id, from: 'Hillel' });
  const m = meet(a, b); assert.match(m.notes[0].text, /^from (here|there)$/); assert.equal(m.notes[0].from, 'Hillel');
});

test('a column taken away stays away; a note the other side put in it is kept, in Drafts', () => {
  const a = emptyBoard(), lane = put(a, { op: 'lane', name: 'Later' }), b = copy(a); put(a, { op: 'unlane', id: lane }); assert.equal(meet(a, b).lanes.length, 0);
  put(b, { op: 'add', text: 'late', area: lane }); const m = meet(a, b); assert.equal(m.lanes.length, 0); assert.equal(m.notes[0].area, 'draft');
});

test('what the other side sends is cleaned: nothing that is no note comes in, and no more answers than a note holds', () => {
  const a = emptyBoard(), id = put(a, { op: 'add', text: 'x', area: 'todo' }), b = copy(a); for (let i = 0; i < BOARD.says; i++) { put(a, { op: 'say', id, text: 'a' + i }); put(b, { op: 'say', id, text: 'b' + i }); } assert.equal(meet(a, b).notes[0].says.length, BOARD.says);
  for (const bad of [null, {}, { notes: 'x' }, { notes: [null, { id: '../x', text: 'a' }, { id: 'abcd1', text: '', area: 'todo' }, { id: 'abcd2', text: 'ok', area: 'nowhere', at: 'now' }] }]) { const m = mergeBoards(emptyBoard(), bad); assert.ok(!m || m.notes.length === 0, JSON.stringify(bad)); }
});
