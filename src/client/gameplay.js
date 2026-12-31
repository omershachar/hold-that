// The games that wait on the roofs (src/sim/games.js) as they are seen and heard: the ring painted on the roof, the words when one begins, scores and ends, and the marker that says where it is. It reads the world and changes nothing in it.
import * as THREE from 'three';
import { R, GAMES } from '../sim/index.js';
import { scene } from './render.js';
import { Audio } from './audio.js';
import { WORDS } from './words.js';

let rings = null, el = null, since = 0, long = 0, beat = 0, last = 0;
function make(S) {
  const ring = new THREE.Group(); const flat = (geo, color, opacity) => { const m = new THREE.Mesh(geo.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); ring.add(m); return m; };
  flat(new THREE.CircleGeometry(S.ring, 64), 0xd8482a, 0.55); flat(new THREE.RingGeometry(S.ring - 0.35, S.ring, 64), 0xfff4dc, 0.95).position.y = 0.01; for (const [x, z] of S.marks || []) flat(new THREE.PlaneGeometry(1.8, 0.22), 0xfff4dc, 0.95).position.set(x * 0.4, 0.01, z * 0.4);
  ring.position.set(S.at[0], S.at[1] - R + 0.03, S.at[2]); scene.add(ring); return ring;
}
function say(big, small, secs) {
  if (!el) { el = document.createElement('div'); el.id = 'gameSay'; el.innerHTML = '<b></b><span></span>'; document.body.append(el); }
  el.firstChild.textContent = big; el.lastChild.textContent = small; el.hidden = false; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); since = 0; long = secs;
}
export function gameEvent(e, side = 0) {
  const T = WORDS.games, a = e.score[side], b = e.score[1 - side], score = `${a} – ${b}`;
  if (e.what === 'begin') { last = 0; beat = GAMES.count; Audio.tick(); say(T.name[e.spot], T.to(e.to), GAMES.count); }
  else if (e.what === 'go') { Audio.horn(); say(T.go, '', 0.7); } else if (e.what === 'point' && e.spot === 'flag') say(score, '', 1.6); else if (e.what === 'point') { if (e.men > 1) { if (a > last) Audio.tick(0.7); last = a; } else { Audio.chime(2); say(score, '', 1.3); } } // (among teams the board at the top says it)
  else if (e.what === 'won') { Audio.fanfare(true); say(T.won, score, 3); } else if (e.what === 'lost') { Audio.fanfare(false); say(T.lost, score, 3); } else say(T.left, '', 2);
}
// every frame: live is false in a menu or a watched battle's end
export function gameFrame(world, dt, live) {
  const G = world && world.games, on = !!G && G.phase !== 'wait'; document.body.classList.toggle('roofgame', on);
  if (G && !rings) rings = G.spots.map(make); if (rings) for (const r of rings) r.visible = !!G;
  if (beat > 0) { const was = Math.ceil(beat); beat -= dt; if (beat > 0 && Math.ceil(beat) !== was) Audio.tick(); }
  if (el && !el.hidden) { since += dt; if (!live || !G || since > long) el.hidden = true; }
}
// where the games are, for the markers, while none is on: [{ pos, name, id }], none for one he stands near and sees
export const gamesAt = (world, s) => { const G = world.games; if (!G || G.phase !== 'wait' || !s || world.chase && world.chase.phase !== 'free') return []; return [...G.spots].map(S => ({ pos: new THREE.Vector3(S.at[0], S.at[1] + 2, S.at[2]), name: WORDS.games.name[S.id], id: S.id })).filter(g => g.pos.distanceTo(s.pos) > 18); };
