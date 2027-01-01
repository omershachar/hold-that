// The two firearms' models: the rifle (the flash gun) and the sniper (the M24), from Quaternius's Sci-Fi Essentials Kit, which is in the public domain (CC0: public/licenses/guns.txt). They were cut and
// placed once, by tools/gun-fit.py: each file holds three shapes in the frame of the weapon in your hand (render.js vmFlash and vmRifle: the barrel along -Z, the grip in the glove), `gun`, `far` (the same
// in 900 triangles, for other soldiers) and `mag` (its magazine, the top at the middle, hanging down). Until they are here, and where they cannot be read, the guns built from boxes are drawn.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import rifleUrl from './models/rifle.glb?url'; import sniperUrl from './models/sniper.glb?url'; import pistolUrl from './models/pistol.glb?url';
import col1 from './models/guns1-basecolor.webp?url'; import nor1 from './models/guns1-normal.webp?url'; import orm1 from './models/guns1-orm.webp?url';
import col2 from './models/guns2-basecolor.webp?url'; import nor2 from './models/guns2-normal.webp?url'; import orm2 from './models/guns2-orm.webp?url';

// (the handgun, tools/pistol-fit.mjs: the same kit's, painted from the rifle's pictures; it has no `mag` of its own)
const FILES = { gun: [rifleUrl, col1, nor1, orm1], m24: [sniperUrl, col2, nor2, orm2], pistol: [pistolUrl, col1, nor1, orm1] };
// how bright the paint and the room's reflection on it are: a gun is read against a dark room
const LOOK = { paint: 0.7, reflect: 0.6 };
import nadeUrl from './models/grenade.glb?url'; import mineUrl from './models/mine.glb?url';
// the grenade, from the same kit: one shape with its colours in its points (tools/prop-bake.py)
export const loadGrenade = () => loadProp(nadeUrl), loadMine = () => loadProp(mineUrl); // the mine stands on three legs, its button up (+Y)
async function loadProp(url) { const f = await new GLTFLoader().loadAsync(url); let geo = null; f.scene.traverse(m => { if (m.isMesh) geo = m.geometry; }); return geo; }
export async function loadGuns(renderer, sharedEnv = null) {
  let env = sharedEnv; if (!env) { const pm = new THREE.PMREMGenerator(renderer); env = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); }
  const tl = new THREE.TextureLoader(), gl = new GLTFLoader();
  const got = new Map(), one = async (url, srgb) => { const t = await tl.loadAsync(url); t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }, out = {};
  const tex = (url, srgb) => got.get(url) || (got.set(url, one(url, srgb)), got.get(url)); // (a picture two guns share is read once)
  await Promise.all(Object.entries(FILES).map(async ([kind, [model, c, n, o]]) => {
    const [f, map, normalMap, orm] = await Promise.all([gl.loadAsync(model), tex(c, true), tex(n), tex(o)]), geo = {}; f.scene.traverse(m => { if (m.isMesh) geo[m.name] = m.geometry; });
    out[kind] = { ...geo, mat: new THREE.MeshStandardMaterial({ map, normalMap, aoMap: orm, roughnessMap: orm, metalnessMap: orm, metalness: 1, roughness: 1, envMap: env, envMapIntensity: LOOK.reflect, color: new THREE.Color().setScalar(LOOK.paint) }) };
  }));
  return out;
}
