// Looks: a soldier that carries a look id (sim/extras.js, in a snapshot's `xs`) is drawn from a model a server operator's extras gave, in place of the suit. A builder is registered by id
// (extras.js hands it to the module), or loaded from the server when first seen: GET /x/look/<id>.mjs, whose `build(THREE)` makes the model. Not loaded (yet, or ever): the normal suit is drawn.
// The model is in the soldier's frame, +z forward, y up, its origin the body's centre; `scale` is the soldier's own. No renderer in the logic: render.js passes the scene.
import * as THREE from 'three';

const reg = new Map(), pool = new Map(); // id -> { build, state }, soldier id -> { id, obj, seen }
let frame = 0, scene = null, lastDt = 0, env = null;
export const registerLook = (id, build) => { reg.set(id, { build, state: 'ready' }); };
export function lookReady(id) {
  let r = reg.get(id);
  if (!r) { r = { build: null, state: 'loading' }; reg.set(id, r); if (/^[a-z0-9]{1,24}$/.test(id)) import(/* @vite-ignore */ `/x/look/${id}.mjs`).then(m => { r.build = m.build; r.mod = m; r.state = 'ready'; }).catch(() => { r.state = 'failed'; }); else r.state = 'failed'; }
  return r.state === 'ready';
}
// called first in a frame: what was not placed in the last one is put away
export function looksBegin(sc, dt = 0, world = null) {
  scene = sc; frame++; lastDt = dt; env = { THREE, scene: sc, dt, world, now: performance.now() / 1000 }; for (const r of reg.values()) if (r.mod && r.mod.frame) try { r.mod.frame(env); } catch { }
  for (const [k, p] of pool) if (p.seen !== frame - 1) { p.obj.visible = false; if (frame - p.seen > 600) { scene.remove(p.obj); pool.delete(k); } }
}
// false when it could not be drawn: a model that fails to build, or whose update throws, is marked failed and that look is never tried again (the soldier is drawn in his suit)
export function placeLook(s, pos, q) {
  const r = reg.get(s.look); if (!r || r.state !== 'ready') return false; let p = pool.get(s.id);
  try {
    if (!p || p.id !== s.look) { if (p) scene.remove(p.obj); pool.delete(s.id); const obj = r.build(THREE); if (!obj || !obj.isObject3D) throw new Error('no model'); scene.add(obj); p = { id: s.look, obj, seen: 0 }; pool.set(s.id, p); }
    p.seen = frame; p.obj.visible = true; p.obj.position.copy(pos); p.obj.quaternion.copy(q); p.obj.scale.setScalar(s.scale || 1); if (p.obj.userData.update) p.obj.userData.update(p.obj, { s, dt: lastDt, env }); return true;
  } catch { r.state = 'failed'; for (const [k, v] of pool) if (v.id === s.look) { scene.remove(v.obj); pool.delete(k); } return false; }
}
export const looksIn = () => pool.size;
// a message from the server (a room's `x`) to the loaded looks that listen: what everybody in the room sees
export function looksMessage(m) { for (const r of reg.values()) if (r.mod && r.mod.message) try { r.mod.message(m, env || { THREE, scene, dt: 0, world: null, now: 0 }); } catch { } }
