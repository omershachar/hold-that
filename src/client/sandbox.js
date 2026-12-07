// The Sandbox panel's logic, with no page in it, so node --test runs it: the range scene the title starts, the op a tile sends, where a spawn lands,
// what is under the crosshair, the line a hit makes on the hit board, and the log of your changes that restart, undo and a saved scene replay.
// The page (sbxpanel.js) draws the panel; main.js puts what `take` gives into your command. Nothing here writes the world: every change is a command field.
import { SCENES, SBX, GIANT, RANGE, TARGETS_ARMY, GRAV, emptyCommand, sanitizeCommand, undoScene } from '../sim/index.js';
import { WORDS } from './words.js';

// the white weapons range: the scene Title > Sandbox starts. A battle of the range's own, made a sandbox; nothing staged in it
export const RANGE_SCENE = { id: 'range', title: 'The range', group: 'range', world: { battle: 'range', seats: [0], sandbox: true }, tick: 0, ops: {}, log: [], setup: null };
// every scene the Scenes tab offers: the range first, then the rules' own (src/sim/scenes.js), by group
export const SCENE_LIST = [RANGE_SCENE, ...SCENES];
export const sceneById = id => SCENE_LIST.find(s => s.id === id) || null;

/* ---- the log: your changes, kept as the commands that carried them ---- */
// S.queue: what the panel asked for and the next command has not carried yet. S.log: [{ t, p, c }] every command your seat was given, by its tick (logCommand)
// S.own: the log holds your own commands too (so undo leaves you where you are); false once the scene has run past LOG.ticks, when it holds the panel's fields alone
export const makeLog = scene => ({ scene, log: [], queue: [], edges: null, own: true });
// ticks: how long a scene may run with your own commands kept. Undo plays the scene again from its first tick, about 85 millionths of a second a tick in the range and 270 in
// the deepwood's battle (Node, 2026-12-07), so two minutes is 0.6 s to 1.9 s of waiting and 1.2 MB saved at the most (twenty minutes would be 6 to 14 s and 12 MB); past it undo is as it was, back at the scene's start.
// panel: the fields the panel puts in a command
export const LOG = { ticks: 7200, panel: ['sbx', 'arm', 'sword'] };
// an sbx op for the next command (at most SBX.most go in one; the rest wait for the next tick)
export function queue(S, op) { if (op) S.queue.push(op); return S; }
// an edge field (the range's `arm` or `sword`) for the next command
export function queueEdge(S, k, v) { (S.edges || (S.edges = {}))[k] = v; return S; }
// the fields the command of tick t carries, logged as given; null when there is nothing (no allocation on a tick with nothing)
export function take(S, t) {
  if (!S.queue.length && !S.edges) return null;
  const c = { ...(S.edges || {}) }; if (S.queue.length) c.sbx = S.queue.splice(0, SBX.most);
  S.edges = null; S.log.push({ t, p: 0, c }); return c;
}
// two commands alike to the last bit (0 and -0 are not): every field, every number in a list, every op
const same = (a, b) => Object.is(a, b) || (!!a && !!b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => same(a[k], b[k])));
// the command your seat was given for tick t, whole (your own keys and the panel's fields): what undo and a saved scene replay, so you are where your moves put you.
// It takes the place of what `take` logged for that tick, which is in it. held: the command the seat held as the last tick left it (its edges spent), when that tick applied it:
// a command no different from it is not kept, because a replay holds a command until the next one as the rules do, so the log grows with what you do, not with the clock
// Past LOG.ticks nothing of your own is kept, and what was kept is dropped: the log is the panel's changes alone, as `take` logs them
export function logCommand(S, t, p, cmd, held = null) {
  if (S.own === false) return false; if (t >= LOG.ticks) { S.own = false; S.log = panelOnly(S.log); return false; }
  const l = S.log[S.log.length - 1], at = !!l && l.t === t; if (!at && held && same(held, cmd)) return false;
  const c = lean(cmd); if (at) { l.p = p; l.c = c; } else S.log.push({ t, p, c }); return true;
}
// a command without the fields that are an empty command's own, when the rules' sanitizer makes the same command of it again (else whole): a third of the size in a file
const BLANK = emptyCommand();
function lean(cmd) { const c = {}; for (const k of Object.keys(cmd)) if (!same(cmd[k], BLANK[k])) c[k] = cmd[k]; return same(sanitizeCommand(c), cmd) ? c : { ...cmd }; }
const panelOnly = log => log.map(e => { const c = {}; for (const k of LOG.panel) if (e.c && e.c[k]) c[k] = e.c[k]; return { t: e.t, p: e.p, c }; }).filter(e => Object.keys(e.c).length);
// Undo: the world w without your last change from the panel. { w, own }: own, it is the world as it is now and you are where your moves put you; not own (the scene
// has run past LOG.ticks), it is the scene from its start with the panel's other changes, and your own commands are kept again from there
export function undoLog(S, w) {
  const own = S.own !== false, r = undoScene(S.scene, S.log, { tick: own ? w.tick : undefined, old: w });
  S.log = r.log; S.queue.length = 0; S.edges = null; S.own = r.w.tick < LOG.ticks; return { w: r.w, own };
}
// how many of your changes the log holds that undo can take back (an sbx command each)
export const undoable = S => S.log.reduce((n, e) => n + (e.c && e.c.sbx ? 1 : 0), 0);

/* ---- what a tile sends ---- */
export const SIZES = [0, 1, 2]; // a giant's: 8, 15 or 25 m (GIANT.sizes)
export const FURIES = [0, 1, 2]; // calm, hungry, mad
export const LEVELS = [0, 1, 2]; // easy, even, hard
// how far ahead of you a thing is put: a giant far enough not to stand on you
export const AHEAD = { giant: [14, 20, 30], bot: 8, target: 8, mover: 10, weapon: 3 };
const r2 = v => Math.round(v * 100) / 100;
// a point d metres ahead along the look, level with your feet (y): where a thing is put "where you look"
export function placeAt(eye, dir, d, y) {
  const fl = Math.hypot(dir[0], dir[2]), fx = fl > 1e-6 ? dir[0] / fl : 0, fz = fl > 1e-6 ? dir[2] / fl : -1;
  return [r2(eye[0] + fx * d), r2(y), r2(eye[2] + fz * d)];
}
// the way a giant faces (quarter turns from +x) to look back at you from where it stands
export function faceBack(dir) { const a = Math.atan2(-dir[2], -dir[0]); return ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4; }
export const spawnOp = {
  giant: (at, size, fury, dir) => ({ op: 'giant', at, size, fury, face: faceBack(dir) }),
  bot: (at, side, level) => ({ op: 'bot', at, side, level }),
  target: (at, mover) => ({ op: 'target', at, ...(mover ? { mover: { half: 8, speed: 3 } } : {}) }),
  weapon: at => ({ op: 'weapon', at: [at[0], at[1] + 0.6, at[2]], kind: 'blade' }),
};
// the look-at card's verbs, on a suit (id) or a giant
export const lookOp = {
  remove: p => p.kind === 'giant' ? { op: 'remove', giant: p.id } : { op: 'remove', id: p.id },
  freeze: (p, on) => p.kind === 'giant' ? { op: 'set', giant: p.id, frozen: on } : { op: 'set', id: p.id, frozen: on },
  fury: (p, f) => f === 0 ? { op: 'set', giant: p.id, calm: true } : { op: 'set', giant: p.id, fury: f },
  level: (p, lv) => ({ op: 'set', id: p.id, level: lv }),
  arm: (p, weapon) => ({ op: 'set', id: p.id, weapon }),
};

/* ---- the weapon rack: what you carry, and how long every sword is ---- */
// arms: a loadout id (LOADOUTS, DEV_LOADOUTS) and its drawing; in the range they go by the command's `arm`, elsewhere by an sbx `set` on your own suit
export const RACK_ARMS = [{ id: 'twin', icon: 'twin' }, { id: 'blades', icon: 'sword' }, { id: 'guns', icon: 'gun' }, { id: 'standard', icon: 'both' }, { id: 'sniper', icon: 'rifle' }, { id: 'grenadier', icon: 'grenade' }];
// sword lengths, metres (inside RANGE.sword): in the range by the command's `sword`, elsewhere by a rule op on GRAV.sword
export const RACK_SWORDS = [2.5, 4, 5.5, 7.5, 10, 15].filter(v => v >= RANGE.sword[0] && v <= RANGE.sword[1]);
export const swordNow = w => w && w.sword > 0 ? w.sword : GRAV.sword;
// the fields a rack tile sends: { edge: [k, v] } in the range, { op } anywhere else
export function rackSend(w, meId, kind, v) {
  if (w && w.arena === 'range') return { edge: [kind === 'arms' ? 'arm' : 'sword', v] };
  return { op: kind === 'arms' ? { op: 'set', id: meId, weapon: v } : { op: 'rule', key: 'GRAV.sword', value: v } };
}

/* ---- what is under the crosshair ---- */
// the nearest suit (not yours, not gone) or standing giant whose body the ray from eye along dir (a unit) passes within reach of, up to far metres.
// A suit is a ball of 1.2 m round its middle; a giant an upright line from its feet to its head, as thick as a fifth of its height. Returns out, filled, or null
const SUIT_R = 1.2;
export function pickLook(w, eye, dir, far = 120, meId = -1, out = { kind: null, id: -1, d: 0 }) {
  let best = far, kind = null, id = -1;
  for (const s of w.soldiers) {
    if (s.gone || s.id === meId) continue; const ox = s.pos.x - eye[0], oy = s.pos.y - eye[1], oz = s.pos.z - eye[2], t = ox * dir[0] + oy * dir[1] + oz * dir[2];
    if (t <= 0 || t >= best) continue; const m2 = ox * ox + oy * oy + oz * oz - t * t; if (m2 < SUIT_R * SUIT_R) { best = t; kind = 'suit'; id = s.id; }
  }
  for (const g of w.giants || []) {
    if (g.gone || g.dead) continue; const rad = Math.max(1.5, g.h * 0.2), ox = g.pos.x - eye[0], oz = g.pos.z - eye[2], hl = Math.hypot(dir[0], dir[2]);
    if (hl < 1e-6) continue; const t = (ox * dir[0] + oz * dir[2]) / (hl * hl); if (t <= 0 || t >= best) continue; // the ray's nearest pass to the upright line, on the ground plan
    const px = eye[0] + dir[0] * t - g.pos.x, pz = eye[2] + dir[2] * t - g.pos.z, py = eye[1] + dir[1] * t;
    if (px * px + pz * pz < rad * rad && py > g.pos.y - 1 && py < g.pos.y + g.h + 1) { best = t; kind = 'giant'; id = g.i; }
  }
  if (!kind) return null; out.kind = kind; out.id = id; out.d = best; return out;
}
// what the look-at card says about the thing picked: its name, its state, and which verbs it has
export function lookCard(w, p) {
  const L = WORDS.sbx.look;
  if (p.kind === 'giant') { const g = w.giants[p.id]; if (!g) return null; const f = GIANT.fury * (g.kind ? g.kind.temper : 1);
    return { kind: 'giant', id: p.id, name: L.giant({ size: GIANT.sizes[g.size] ?? Math.round(g.h) }), frozen: !!g.still, fury: f < 0.5 ? 0 : f < 1.5 ? 1 : 2, verbs: ['freeze', 'fury', 'remove'] }; }
  const s = w.soldiers[p.id]; if (!s) return null; const target = s.army && s.army.name === TARGETS_ARMY.name;
  return { kind: target ? 'target' : 'bot', id: p.id, name: target ? L.target : L.bot({ side: s.army ? s.army.short : '' }), frozen: !!s.pin, level: s.ai ? s.ai.level ?? null : null,
    pilot: s.pilot != null, verbs: target ? ['freeze', 'arm', 'remove'] : ['freeze', 'level', 'arm', 'remove'] };
}

/* ---- the hit board: your last hits, from the events ---- */
// one line for an event that is your hit, or null: what was hit, where, how fast the blade was, whether it bit, and what it came to
export function hitRow(e, w, meId) {
  const H = WORDS.sbx.hit, who = id => { const s = w.soldiers[id]; return !s ? '?' : s.army && s.army.name === TARGETS_ARMY.name ? H.target : H.bot; }, sp = v => v == null ? '' : `${Math.round(v)}`;
  if (e.type === 'cut' && e.by === meId) return { what: who(e.id), where: H.part[e.part] || e.part || '', speed: sp(e.speed), bite: H.cut, result: e.froze ? H.froze : H.held };
  if (e.type === 'glance' && e.by === meId) return { what: e.giant != null ? H.giant : who(e.id), where: e.giant != null ? (e.arm != null ? H.part.arm : H.part.nape) : '', speed: sp(e.speed), bite: H.glance, result: H.none };
  if (e.type === 'freeze' && e.by === meId) return { what: who(e.id), where: H.part[e.part] || e.part || '', speed: '', bite: H.shot, result: e.full ? H.out : H.froze };
  if (e.type === 'clash' && (e.a === meId || e.b === meId)) return { what: who(e.a === meId ? e.b : e.a), where: H.part.blade, speed: '', bite: H.clash, result: e.won === meId ? H.won : e.won >= 0 ? H.lost : H.none };
  if (e.type === 'giantDown' && e.by === meId) return { what: H.giant, where: H.part.nape, speed: sp(e.speed), bite: H.cut, result: H.down };
  if (e.type === 'giantArm' && e.by === meId) return { what: H.giant, where: H.part.arm, speed: sp(e.speed), bite: H.cut, result: H.hangs };
  if (e.type === 'giantKnee' && e.by === meId) return { what: H.giant, where: H.part.knee, speed: sp(e.speed), bite: H.cut, result: H.lame };
  return null;
}
// the board keeps this many, newest first
export const BOARD = 6;
export function board(list, row) { if (!row) return false; list.unshift(row); if (list.length > BOARD) list.length = BOARD; return true; }

/* ---- a saved scene: a recording file, read back ---- */
export const fileName = (scene, tick) => `battleroom-${scene}-${tick}.json`;
