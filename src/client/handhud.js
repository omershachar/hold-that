// The hand and guard cue on the screen (handcue.js decides it): a ring round the crosshair with a hand beside it, a shield above it, and corner marks on the body a press of Grab would catch.
// Its own sound: a hand closing on a body or the steel, a slip. Everything is written only when it changes, and the one vector is reused: nothing is allocated in a frame with nothing new.
import * as THREE from 'three';
import { flashLeft, GUARD_FLASH } from './handcue.js';
import { Audio } from './audio.js';
import { R } from '../sim/index.js';

let el = null; const _p = new THREE.Vector3(), _c = new THREE.Vector3(), seen = { hs: '', gs: '', hf: '', gf: '', flashT: -1, f: '' };
const set = (e, k, v) => { if (v) { if (e.dataset[k] !== v) e.dataset[k] = v; } else if (k in e.dataset) delete e.dataset[k]; };
// cue: handcue.js's; on: you are playing and in the fight (the crosshair is up); camera: the view's; now: seconds, the clock the cue was fed
export function drawHandCue(cue, on, camera, now) {
  if (!el) el = { h: document.getElementById('handcue'), g: document.getElementById('guardcue'), m: document.getElementById('grabmark') };
  const fl = on ? flashLeft(cue, now) : 0, fk = fl > 0 ? cue.flash : null, gf = GUARD_FLASH.includes(fk) ? fk : null, hf = fk && !gf ? fk : null;
  // a new flash of the hand's sounds once (the guard's has its clink already, a weapon taken its own)
  if (hf && cue.flashT !== seen.flashT) { seen.flashT = cue.flashT; if (hf === 'catch' || hf === 'grip') Audio.handCatch(hf === 'catch' ? 0.9 : 0.45, 0); else if (hf === 'slip') Audio.bump(0.5, 0); else if (hf !== 'take') Audio.click(); } // (a weapon taken has its own sound, with its flight)
  const hs = on ? cue.grab : 'off', gs = on ? cue.guard : 'off';
  el.h.hidden = hs === 'off' && !hf; el.g.hidden = gs === 'off' && !gf;
  if (seen.hs !== hs) { seen.hs = hs; set(el.h, 's', hs === 'off' ? '' : hs); }
  if (seen.gs !== gs) { seen.gs = gs; set(el.g, 's', gs === 'off' ? '' : gs); }
  if (seen.hf !== (hf || '')) { seen.hf = hf || ''; set(el.h, 'f', hf); }
  if (seen.gf !== (gf || '')) { seen.gf = gf || ''; set(el.g, 'f', gf); }
  if (fk) { const f = fl.toFixed(2); if (seen.f !== f) { seen.f = f; (gf ? el.g : el.h).style.setProperty('--f', f); } }
  // the body a press would catch: corners round it, about its size on the screen
  const who = on && hs === 'near' ? cue.who : null; el.m.hidden = !who; if (!who) return;
  _p.copy(who.rpos || who.pos).project(camera); if (_p.z > 1) { el.m.hidden = true; return; }
  const W = innerWidth, H = innerHeight, d = camera.getWorldPosition(_c).distanceTo(who.rpos || who.pos), sz = Math.min(H * 0.45, Math.max(48, R * 1.6 / Math.max(0.3, d) / Math.tan(camera.fov * Math.PI / 360) * H / 2));
  el.m.style.transform = `translate(${((_p.x + 1) / 2 * W - sz / 2).toFixed(0)}px,${((1 - _p.y) / 2 * H - sz / 2).toFixed(0)}px)`; el.m.style.setProperty('--sz', `${sz.toFixed(0)}px`);
}
