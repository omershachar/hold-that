/* The giants as figures (src/sim/giants.js has what they do). Our own design, built from code: a pale, smooth, heavy body a little wrong in every proportion. A barrel of a ribcage whose ribs
   show faintly through the skin, a narrow waist, the head too small on a neck too long and set too far forward, the shoulders too high, arms long enough to hang past the knees ending in long fingers.
   No nose, no ears: a wide lipless mouth whose jaw drops further than a jaw should, a row of small even teeth, and two eyes set unevenly whose pupils come round slowly to whoever is looking.
   At the back of the neck a raw, flushed patch, the one place a blade counts: plain to see from behind, invisible from in front.
   It moves heavily: its weight rolls over the foot it stands on, its chest heaves, its head turns ahead of its body and snaps in small twitches, it winds up before it swipes or reaches
   (the shoulders drawn back and the jaw opening), its fingers close on what it grabs, and it falls like a tree, lands, gives and lies still.
   Each figure is drawn the size of the 15 m giant and scaled. Everything here only reads the giant (where it stands and faces, its look, walk, act, hands, mode) and the events it is told
   (figureEvent); it never writes to it. The hands are always drawn where the rules have them, so a hand that hurts is where it is seen */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GIANT, V3, clamp } from '../sim/index.js';
import { poseOdd } from './giantpose.js';
import { springTo, spring, giantFall, twitchAt, kick, GFALL } from './motion.js';
import { eyeGlow } from './juice.js';

const SKIN = new THREE.MeshLambertMaterial({ color: 0xd8d1c3 }), SHADE = new THREE.MeshLambertMaterial({ color: 0xb3a998 }), DARK = new THREE.MeshLambertMaterial({ color: 0x1b1214 });
const RIBS = new THREE.MeshLambertMaterial({ vertexColors: true }), TEETH = new THREE.MeshLambertMaterial({ color: 0xece6d2 });
const WOUND = new THREE.MeshLambertMaterial({ color: 0x3d0508 }); // a wound: a knee cut through, an eye put out
const PUPIL = new THREE.MeshBasicMaterial({ color: 0xe9e4d4 }), EMBER = new THREE.Color(2.4, 0.2, 0.025), RAW = new THREE.Color(0xc4826e); // the nape's skin: the figure's own tone, a little raw
// a limb is a capsule one unit long (caps included), so limb() lays it from point to point as it laid a box
const LIMB = new THREE.CapsuleGeometry(0.5, 0.7, 4, 10); LIMB.scale(1, 1 / 1.7, 1); const LIMB_LO = new THREE.CapsuleGeometry(0.5, 0.7, 1, 6); LIMB_LO.scale(1, 1 / 1.7, 1);
const BALL = new THREE.SphereGeometry(1, 14, 10), BALL_LO = new THREE.SphereGeometry(1, 8, 6), PIT = new THREE.SphereGeometry(1, 8, 6);
// the ribcage: a lathe from the waist up to the shoulders, rib after rib standing a little out of the skin, the furrows between them darker; flattened front to back and hunched
const torsoGeo = (rows, sides) => {
  const pts = [], prof = [[-2.1, 1.15], [-1.5, 1.25], [-1.0, 1.55], [-0.5, 1.95], [0.1, 2.3], [0.7, 2.5], [1.3, 2.55], [1.8, 2.25], [2.05, 1.5], [2.15, 0.7]];
  const radius = y => { for (let i = 1; i < prof.length; i++) if (y <= prof[i][0]) { const [y0, r0] = prof[i - 1], [y1, r1] = prof[i], u = (y - y0) / (y1 - y0); return r0 + (r1 - r0) * u * u * (3 - 2 * u); } return prof[prof.length - 1][1]; };
  const rib = y => y > -1.3 && y < 1.2 ? Math.max(0, Math.sin((y + 1.3) / 2.5 * Math.PI * 7)) ** 3 : 0;
  for (let k = 0; k <= rows; k++) { const y = -2.1 + 4.25 * k / rows; pts.push(new THREE.Vector2(radius(y) + 0.04 * rib(y), y)); }
  const g = new THREE.LatheGeometry(pts, sides), p = g.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), r = rib(y), front = Math.max(0, p.getZ(i) / Math.max(0.01, Math.hypot(p.getX(i), p.getZ(i)))), v = 0.9 + 0.08 * r - 0.05 * (y > -1.3 && y < 1.2 ? 1 - r : 0) * (0.4 + 0.6 * front);
    col.push(0.85 * v, 0.82 * v, 0.765 * v); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.scale(1, 1, 0.62); return g;
};
const TORSO = torsoGeo(44, 18), TORSO_LO = torsoGeo(16, 10);
/* the blood down its chest after it eats: a shell over the ribcage's front, lifted a few centimetres off it along its normals, so it is a part of the torso (posed, leaned and breathing with it)
   and never meets it. Its colour is the skin's where there is no blood and dark red where there is, blended per vertex, so the edge is soft: from the collarbones down to an edge
   that runs further down in streaks, darker where it has run */
const BLOOD_K = [0.14, 0.009, 0.01]; // (blood, as a multiplier of the skin's colour)
const goreGeo = T => { const g = T.clone(), p = g.attributes.position, nm = g.attributes.normal, col = [], keep = [];
  const edge = x => 0.45 - 1.6 * Math.max(0, Math.sin(x * 2.3 + 0.6)) ** 3 - 1.0 * Math.max(0, Math.sin(x * 4.1 - 1.2)) ** 6; // (how far down the blood has run at x: two long streaks and a few short ones)
  const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), front = z / Math.max(0.01, Math.hypot(x, z)), e = edge(x);
    keep.push(front > -0.05 && y > -1.9 && y < 2.0); p.setXYZ(i, x + nm.getX(i) * 0.06, y + nm.getY(i) * 0.06, z + nm.getZ(i) * 0.06);
    const b = sm(e - 0.3, e + 0.05, y) * sm(0.05, 0.4, front) * (1 - sm(1.85, 2.0, y)), dk = 0.8 + 0.35 * sm(e, e + 1.2, y);
    col.push(1 + (BLOOD_K[0] * dk - 1) * b, 1 + (BLOOD_K[1] * dk - 1) * b, 1 + (BLOOD_K[2] * dk - 1) * b); }
  const ix = g.index.array, idx = []; for (let k = 0; k < ix.length; k += 3) if (keep[ix[k]] && keep[ix[k + 1]] && keep[ix[k + 2]]) idx.push(ix[k], ix[k + 1], ix[k + 2]);
  g.setIndex(idx); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; };
const GORE_CHEST = goreGeo(torsoGeo(22, 18)), GORE_CHEST_LO = new THREE.BufferGeometry(); // (Low draws no blood on the chest: no triangles at all, so it costs Low nothing, hidden or shown)
GORE_CHEST_LO.setAttribute('position', new THREE.Float32BufferAttribute([], 3)); GORE_CHEST_LO.setAttribute('normal', new THREE.Float32BufferAttribute([], 3)); GORE_CHEST_LO.setIndex([]); // (half the ribcage's rows: the shell stands clear of its ribs, so it needs no more)
// Low draws the same figures with fewer triangles: every smooth part swapped for a coarser one
const LO = new Map([[BALL, BALL_LO], [LIMB, LIMB_LO], [TORSO, TORSO_LO], [GORE_CHEST, GORE_CHEST_LO]]);
export function setFigureDetail(figs, level) { for (const F of figs || []) for (const K of F.skins) { const lo = level === 0; if (lo === K.isLo) continue; K.isLo = lo; K.mesh.geometry = lo ? K.geoLo : K.geoHi; paint(K, true); } } // (only the level drawn is kept painted: the other is painted when it is switched to)
// teeth: a row of small even ones along the upper lip, one mesh
const TEETH_GEO = mergeGeometries(Array.from({ length: 11 }, (_, i) => { const b = new THREE.BoxGeometry(0.085, 0.13, 0.06), a = (i - 5) / 5; b.translate(a * 0.55, 0, 0.1 - a * a * 0.22); return b; }));
const _a = V3(), _b = V3(), _m = V3(), _d = V3(), _up = V3(0, 1, 0), _q = new THREE.Quaternion(), _cam = V3();
/* A figure is drawn in three calls, not thirty-odd (its body, its pupils, its nape): each of its parts is only a place (an Object3D holding the shape and colour it stands for), posed as a mesh would be, and the parts
   are drawn together as one skinned mesh whose every part is a bone of its own (skinFigure). A hidden part's bone is all zeros, so it draws nothing. The colours are per vertex,
   written again when a part's colour changes (a bloody hand, a lamed forearm) */
const mesh = (geo, mat, parent, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Object3D(); m.geometry = geo; m.material = mat; m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m; };
// a limb from local point a to b, `w` thick (deep: d), in the parent's frame
function limb(m, a, b, w, d = w) { _d.subVectors(b, a); const len = _d.length() || 1e-3; m.position.addVectors(a, b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(_up, _d.divideScalar(len)); m.scale.set(w, len, d); }
// two bones of lengths l1, l2 from a to c, the joint pushed toward `bend` (a direction): the joint, into out
function joint(a, c, l1, l2, bend, out) { _d.subVectors(c, a); const d = Math.min(_d.length(), l1 + l2 - 1e-3), u = (d * d + l1 * l1 - l2 * l2) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - u * u)); _d.normalize();
  _m.copy(bend).addScaledVector(_d, -bend.dot(_d)); if (_m.lengthSq() < 1e-6) _m.set(0, 0, 1); _m.normalize(); return out.copy(a).addScaledVector(_d, u).addScaledVector(_m, h); }

// what makes one giant unlike another, 0 to 1 each: build (thin to heavy), tone (pale to sallow), head (small to large), eyes (how wrong they sit), hair, and limbs (long and spidery to short and thick).
// Read from the rules when they give it (g.kind, or g.look when it is an object), else picked by the giant's number; never written back
const frac = v => v - Math.floor(v), pick = (seed, k) => frac(Math.sin(seed * 91.17 + k * 37.3) * 43758.5453);
export function giantLook(g) { const L = g && typeof g.kind === 'object' && g.kind ? g.kind : g && typeof g.look === 'object' && g.look ? g.look : null, seed = L && typeof L.face === 'number' && L.face ? (L.face % 100003) * 0.0137 : (g ? g.i : 0) * 7.31 + 1.7;
  const n = (k, i) => k === 'build' && L && typeof L.build === 'number' ? clamp((L.build - 0.8) / 0.45, 0, 1) : pick(seed, i); // (the rules' build is 0.8 to 1.25; the rest come from its face seed)
  return { build: n('build', 1), tone: n('tone', 2), head: n('head', 3), eyes: n('eyes', 4), hair: n('hair', 5), limbs: n('limbs', 6), seed }; }
const TONES = [new THREE.Color(0xe2dccf), new THREE.Color(0xd8c9a8), new THREE.Color(0xc9b998), new THREE.Color(0xdcc7b6)];
function figure(g) {
  const V = giantLook(g), root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const tone = new THREE.Color().copy(TONES[Math.floor(V.tone * 3.999)]).lerp(TONES[(Math.floor(V.tone * 3.999) + 1) % 4], frac(V.tone * 4) * 0.5);
  const SKIN = new THREE.MeshLambertMaterial({ color: tone }), SHADE = new THREE.MeshLambertMaterial({ color: tone.clone().multiplyScalar(0.84) }), RIBS = new THREE.MeshLambertMaterial({ vertexColors: true, color: tone.clone().multiplyScalar(1.13) });
  const bw = 1, lw = 0.85 + 0.3 * V.limbs, hs = 0.85 + 0.35 * V.head; // (its width is the rules' own: the figure is drawn as wide as its build, kw)
  const F = { root, body, legs: [], arms: [], V, SKIN, SHADE, bw, lw, eatT: -1e9, bloodT: -1e9, fall: 0, downT: -1, upT: -1, head: null, curl: [spring(0.45), spring(0.45)], yaw: spring(), pitch: spring(), jaw: spring(), lean: spring(), twist: spring(),
    windT: -1e9, screamT: -1e9, lungeT: -1e9, leapT: -1e9, twitchT: 0, tw: [0, 0], seed: Math.random() * 100, rage: 0, rageT: -1e9, snapT: -1e9, glow: 0 };
  F.EYE = PUPIL.clone(); F.EYE.userData.eye = true; // its own pupils' colour: they burn when it is enraged (eyeGlow)
  F.HAND = SKIN.clone();
  F.pelvis = mesh(BALL, SHADE, body, 0, 8.5, 0, 1.65 * bw, 0.95, 1.1 * bw);
  F.torso = mesh(TORSO, RIBS, body, 0, 10.55, 0.15, bw, 1, bw); F.torso.rotation.x = 0.28; F.tsx = bw; // hunched forward
  F.chest = mesh(GORE_CHEST, new THREE.MeshLambertMaterial({ color: tone.clone().multiplyScalar(1.13 * 0.85 * 0.93), vertexColors: true }), F.torso); F.chest.visible = false; // blood down its chest after it eats
  F.neck = mesh(LIMB, SHADE, body, 0, 12.75, 0.35, 0.75, 1.6, 0.75); F.neck.rotation.x = 0.4;
  // the head: its own pivot at the top of the neck, turned by the look
  const head = new THREE.Group(); head.position.set(0, 13.25, 0.5); head.rotation.order = 'YXZ'; body.add(head); F.head = head; const face = new THREE.Group(); face.scale.setScalar(hs); face.position.y = 0.5 * (1 - hs); head.add(face);
  mesh(BALL, SKIN, face, 0, 0.98, 0.05, 0.68 * (0.9 + 0.2 * V.build), 1.06, 0.8); // smooth, too long from crown to chin
  mesh(BALL, HAIR, face, 0, 1.2, -0.32, 0.72, 0.55 + 0.25 * V.hair, 0.62).visible = V.hair > 0.55; // some have hair: thin and lank, off the back of the skull (every figure has the part, so all share one shape)
  // the mouth: a wide dark slot whose jaw drops on its hinge, much further than it should
  F.mouth = mesh(BALL, DARK, face, 0, 0.42, 0.62, 0.62, 0.06, 0.22); F.teeth = mesh(TEETH_GEO, TEETH, face, 0, 0.47, 0.62); // behind the lips until the mouth opens
  const jaw = new THREE.Group(); jaw.position.set(0, 0.5, 0.05); face.add(jaw); F.jaw = jaw; mesh(BALL, SKIN, jaw, 0, -0.22, 0.38, 0.6, 0.26, 0.5);
  // blood round the mouth and down the chin after it has eaten (gore on), and where its mouth is, for what it holds in it
  F.smear = mesh(BALL, GORE_MAT, face, 0, 0.22, 0.52, 0.74, 0.62, 0.4); F.smear.visible = false; F.mouthAt = new THREE.Object3D(); F.mouthAt.position.set(0, 0.35, 0.85); face.add(F.mouthAt);
  // the eyes: set unevenly, dark pits with pale pupils that turn
  const ew = 0.2 + 0.12 * V.eyes, ed = 0.04 + 0.16 * V.eyes; // the eyes: set unevenly, some much more than others
  F.fine = [F.mouth, F.teeth]; F.eyes = [[-ew, 1.17 + ed / 2], [ew + 0.06, 1.17 - ed / 2]].map(([x, y]) => { F.fine.push(mesh(PIT, DARK, face, x, y, 0.72, 0.13, 0.065, 0.1)); const p = mesh(PIT, F.EYE, face, x, y, 0.79, 0.026, 0.026, 0.03); F.fine.push(p); /* narrow slits with pinpoint pupils, set too close under a flat brow */ p.userData.at = [x, y]; return p; });
  // the nape: at the back of the neck, under the head, where the rules put the weak spot (GIANT.weakUp, behind the look), on the hump of the back of the neck
  mesh(BALL, SKIN, head, 0, -0.5, -1.1, 0.66, 0.62, 0.7);
  // no glow and no marker: a patch of skin a shade rawer than the rest, and a dark seam across it, that a player who knows looks for and finds close up. Sized and placed from the rules' box each frame (napeFit)
  F.nape = new THREE.Mesh(BALL, new THREE.MeshLambertMaterial({ color: tone.clone().lerp(RAW, 0.3), emissive: 0x080201 })); head.add(F.nape);
  F.seam = mesh(BALL, new THREE.MeshLambertMaterial({ color: tone.clone().lerp(RAW, 0.5).multiplyScalar(0.5) }), head); napeFit(F, null); // (the seam is a part of the skin, no draw of its own)
  // the wounds, hidden until the rules give them (g.knees, g.eyes): a dark gash at each knee, and a put-out eye's socket full of blood (F.eyes[i] is the rules' eye 1 - i: the figure's +x is its left)
  F.eyeW = F.eyes.map(p => { const [x, y] = p.userData.at, m = mesh(PIT, WOUND, face, x, y - 0.01, 0.76, 0.17, 0.1, 0.1); m.visible = false; return m; });
  for (let j = 0; j < 2; j++) { F.legs.push({ thigh: mesh(LIMB, SHADE, body), shin: mesh(LIMB, SHADE, body), foot: mesh(BALL, SHADE, body), cut: mesh(BALL, WOUND, body) }); F.legs[j].cut.visible = false;
    F.arms.push({ up: mesh(LIMB, SKIN, body), fore: mesh(LIMB, SKIN, body), hand: mesh(BALL, F.HAND, body), fingers: [0, 1, 2, 3].map(() => mesh(LIMB, F.HAND, body)), lag: V3(), lagV: V3(), init: false }); F.fine.push(...F.arms[j].fingers); }
  skinFigure(F); return F;
}
// the shapes of a figure's parts merged into one, a bone per part: the same for every figure, so made once (per level of detail) and shared; only the colours are a figure's own
const SHARED = new Map(), SPHERE = new THREE.Sphere(V3(0, 8, 4), 24); // (every pose a figure takes, a fall and a long reach included, in its own frame)
function sharedGeo(parts, lo) {
  const key = (lo ? 'lo:' : 'hi:') + parts.map(p => p.geometry.uuid).join(); let S = SHARED.get(key); if (S) return S;
  const src = parts.map(p => lo && LO.get(p.geometry) || p.geometry), start = [];
  let n = 0; const gs = src.map((g, i) => { const b = new THREE.BufferGeometry(), c = g.attributes.position.count; start.push(n); n += c; b.setIndex(g.index); b.setAttribute('position', g.attributes.position); b.setAttribute('normal', g.attributes.normal);
    b.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(c * 4).map((_, k) => k % 4 ? 0 : i), 4)); b.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(c * 4).map((_, k) => k % 4 ? 0 : 1), 4)); return b; });
  S = { geo: mergeGeometries(gs), src, start, n }; SHARED.set(key, S); return S;
}
// a skinned part's normal turned by the inverse transpose of its bone, as a mesh's is by its normal matrix: the parts are squashed spheres, and the bone alone would tip their normals.
// A hidden part's bone is all zeros (its corner too, where a real bone has 1): it collapses to a point, so its normals are left alone and the inverse is not worked out
const SKIN_NORMAL = THREE.ShaderChunk.skinnormal_vertex.replace('objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;', 'if ( boneMatX[ 3 ][ 3 ] != 0.0 ) objectNormal = transpose( inverse( mat3( skinMatrix ) ) ) * objectNormal;');
// (tidy: keep SKIN_NORMAL_PATCHED: the test that a newer three still takes the patch)
export const SKIN_NORMAL_PATCHED = SKIN_NORMAL !== THREE.ShaderChunk.skinnormal_vertex; // (a test checks the line was found: a newer three may word it differently)
const skinNormals = sh => { sh.vertexShader = sh.vertexShader.replace('#include <skinnormal_vertex>', SKIN_NORMAL); };
const BODY = new THREE.MeshLambertMaterial({ vertexColors: true }), EYES = new THREE.MeshBasicMaterial({ vertexColors: true }); BODY.onBeforeCompile = skinNormals;
const _id = new THREE.Matrix4(), _c = new THREE.Color();
function skinFigure(F) {
  const parts = []; F.root.traverse(o => { if (o.geometry && !o.isMesh) parts.push(o); });
  F.skins = [];
  for (const [mat, list] of [[BODY, parts.filter(p => !p.material.userData.eye)], [EYES, parts.filter(p => p.material.userData.eye)]]) {
    const hi = sharedGeo(list, false), lo = sharedGeo(list, true), geo = S => { const g = new THREE.BufferGeometry(); g.setIndex(S.geo.index); for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(k, S.geo.attributes[k]); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(S.n * 3), 3)); return g; };
    const K = { parts: list, root: F.root, hi, lo, isLo: false, geoHi: geo(hi), geoLo: geo(lo), seen: new Float64Array(list.length * 4).fill(-1), mesh: null, sk: null };
    const m = K.mesh = new THREE.SkinnedMesh(K.geoHi, mat), sk = new THREE.Skeleton(list, list.map(() => _id)); m.boundingSphere = SPHERE; m.bind(sk, _id); K.sk = sk; F.root.add(m);
    sk.update = function () { const bm = this.boneMatrices; for (let i = 0; i < list.length; i++) if (shown(list[i], F.root)) list[i].matrixWorld.toArray(bm, i * 16); else bm.fill(0, i * 16, i * 16 + 16); if (this.boneTexture) this.boneTexture.needsUpdate = true; };
    F.skins.push(K); paint(K, true);
  }
}
const shown = (p, root) => { for (; p && p !== root; p = p.parent) if (!p.visible) return false; return true; };
// write a part's colour into the level of detail drawn when it has changed (the ribcage's own furrows times its colour); and draw a skin only while a part of it shows.
// all: every part (a new figure, or the other level switched to), as one range
function paint(K, all) {
  let any = false; const S = K.isLo ? K.lo : K.hi, col = (K.isLo ? K.geoLo : K.geoHi).attributes.color, a = col.array, e = K.seen;
  for (let i = 0; i < K.parts.length; i++) { const p = K.parts[i], c = p.material.color, j = i * 4; if (!any && shown(p, K.root)) any = true;
    if (!all && e[j] === c.r && e[j + 1] === c.g && e[j + 2] === c.b && e[j + 3] === p.material.id) continue; e[j] = c.r; e[j + 1] = c.g; e[j + 2] = c.b; e[j + 3] = p.material.id;
    const own = p.material.vertexColors && S.src[i].attributes.color, s = S.start[i], n = S.src[i].attributes.position.count;
    for (let v = 0; v < n; v++) { _c.copy(c); if (own) _c.r *= own.getX(v), _c.g *= own.getY(v), _c.b *= own.getZ(v); a[(s + v) * 3] = _c.r; a[(s + v) * 3 + 1] = _c.g; a[(s + v) * 3 + 2] = _c.b; }
    if (!all) col.addUpdateRange(s * 3, n * 3); col.needsUpdate = true; }
  if (all) { col.clearUpdateRanges(); col.addUpdateRange(0, a.length); }
  K.mesh.visible = any;
}
const BLOODY = new THREE.Color(0x5e0a0c), BOX1 = new THREE.BoxGeometry(1, 1, 1), HAIR = new THREE.MeshLambertMaterial({ color: 0x3b3431 }), GORE_MAT = new THREE.MeshLambertMaterial({ color: 0x5a0a0c });
// gore (the setting): blood on its face, drips from its mouth and hands, a pool from a dead giant's nape. bleed(at, dir, n, speed, spread, dark) is render.js's spray
let gore = true, bleedFn = null, landFn = null; const _down = V3(0, -1, 0);
// landFn(g): called once when a falling giant hits the ground (the end of giantFall's drop), for the page's thud and dust
export const setFigureGore = on => { gore = !!on; }, setFigureBleed = f => { bleedFn = f; }, setFigureLand = f => { landFn = f; };
// the nape on the back of the neck, in the head's frame: as wide and as tall as the rules' weak spot (GIANT.weak, at the giant's size) and at its height (g.weak, read each frame),
// on the hump of the neck where the skin is. g null: the box as GIANT has it, before the first frame
export const NAPE_W = 0.6, NAPE_H = 0.56; const NAPE_Z = -1.16, _nw = V3(); // NAPE_W, NAPE_H: the most the patch's half-width and half-height may be, inside the hump's 0.66 and 0.62 // (two flat balls sunk in the hump of the neck, which is one at z -1.1 and 0.7 deep: only their backs show, as skin of another shade and a line across it)
// whether a figure's fall hits the ground at `now` (F.downT: when the page saw it go down): true once a fall, and only for a fall the page saw begin. One already down when it was first drawn (a late joiner, a staged scene) lands silently
export function landing(F, down, now) {
  if (!down) { F.seenUp = true; F.landed = false; return false; }
  if (F.landed || !F.seenUp || !(F.downT >= 0) || now - F.downT < GFALL.T * 1000) return false;
  return (F.landed = true);
}
export function napeFit(F, g) {
  const [a, t] = GIANT.weak; let y = GIANT.weakUp - 13.25;
  if (g && g.weak && g.weak.c.y > -100) { F.head.updateMatrixWorld(true); y = clamp(F.head.worldToLocal(_nw.copy(g.weak.c)).y, -2, 0.5); } // (clamped: a pose the head is drawn in that the box does not follow never carries the patch off the neck)
  const w = Math.min(a * 0.5, NAPE_W), h = Math.min(t * 0.6, NAPE_H); // never wider or taller than the hump it is set in, whatever size the rules give the weak spot
  F.nape.position.set(0, y, NAPE_Z); F.nape.scale.set(w, h, 0.7); F.seam.position.set(0, y - h * 0.08, NAPE_Z - 0.03); F.seam.scale.set(w * 0.75, Math.min(0.05, h * 0.12), 0.7);
}
// where giant i's mouth is in the world, into out; false when it has no figure
export function mouthOf(figs, i, out) { const F = figs && figs[i]; if (!F) return false; F.mouthAt.updateWorldMatrix(true, false); out.setFromMatrixPosition(F.mouthAt.matrixWorld); return true; }

// the figures of a world's giants, in `room`
// a figure that is not drawn (past the fog) is not posed, so the renderer need not walk its thirty-odd parts every frame either: poseFigures brings it up to date when it is drawn again
const hiddenSkips = function (force) { if (this.visible) THREE.Object3D.prototype.updateMatrixWorld.call(this, force); };
export function makeFigures(giants, room) { return giants.map(g => { const F = figure(g); F.g = g; F.root.updateMatrixWorld = hiddenSkips; room.add(F.root); return F; }); }
export function dropFigures(figs) { for (const F of figs || []) { F.root.parent && F.root.parent.remove(F.root); for (const m of [F.SKIN, F.SHADE, F.HAND, F.EYE, F.torso.material, F.chest.material, F.nape.material, F.seam.material]) m.dispose(); for (const K of F.skins) { K.geoHi.dispose(); K.geoLo.dispose(); K.sk.dispose(); } } } // (each figure's own materials; the shapes are shared)
// an event about a giant, for its figure: a wind-up, a scream, a lunge, a leap (the rules may send these or not: each is only a moment the figure plays)
export function figureEvent(figs, e) {
  const F = figs && figs[e.giant]; if (!F) return; const now = performance.now();
  switch (e.type) { case 'giantEat': F.eatT = now; F.bloodT = now; break; case 'giantWindup': F.windT = now; F.windDur = (e.T || 0.4) + 0.2; break; case 'giantReach': case 'giantSwipe': F.windT = now; break; case 'giantScream': F.screamT = now; break; case 'giantLunge': F.lungeT = now; break; case 'giantLeap': F.leapT = now; break;
    case 'giantRage': F.rage = e.rage || 0; F.rageT = now; F.snapT = now; F.screamT = now; break;
    case 'giantKnee': case 'giantBlind': F.hurtT = now; F.screamT = now; break; } // a wound: it rears back with its jaw wide // enraged by a kill: its head snaps round to the cutter, its jaw drops in a roar, and its eyes burn as long as its fury lasts
}

const S = j => j ? -1 : 1; // a side's x in the figure: the rules' right hand (1) is the figure's -x
const _sh = V3(), _el = V3(), _hd = V3(), _hip = V3(), _knee = V3(), _foot = V3(), _bend = V3(), _f1 = V3(), _f2 = V3(), _inv = new THREE.Matrix4();
// every frame: place and pose each figure. cam: the camera; me: the soldier it is ours to be looked at as (or null); far: no figure drawn further than this
// past FINE metres a figure leaves out what is too small to see there (its fingers, eyes, mouth, teeth and the blood on it): half its draw calls, and nothing that shows within it
export const FINE = 160;
export function poseFigures(figs, world, cam, me, dt, far = Infinity) {
  cam.getWorldPosition(_cam); const now = performance.now(), t = now / 1000;
  for (const F of figs || []) { const g = F.g, k = g.sc, mode = typeof g.mode === 'string' ? g.mode : '';
    const dist = Math.hypot(g.pos.x - _cam.x, g.pos.z - _cam.z), vis = !g.gone && dist < far + g.h, fine = dist < FINE + g.h; F.root.visible = vis; if (!vis) continue;
    if (fine !== F.near) { F.near = fine; for (const m of F.fine) m.visible = fine; }
    F.root.position.copy(g.pos); F.root.rotation.y = Math.PI / 2 - g.yaw; const kw = g.kw || k, low = typeof g.low === 'number' ? clamp(g.low, 0.3, 1) : 1;
    // on its knees (both lamed: g.kneel, and g.knelt while it rises again): not squashed but sunk, the legs folded under it, its head as low as the rules have it (kn: 0 standing, 1 down on them)
    const kn = g.knelt || g.kneel || mode === 'kneel' ? clamp((1 - low) / (1 - GIANT.knee.low), 0, 1) : 0, ys = kn > 0 ? Math.min(1, low / GIANT.knee.low) : low, drop = GIANT.height * (ys - low);
    F.root.scale.set(kw, k * ys, kw); F.head.scale.set(k / kw, 1 / ys, k / kw); // as wide and as low as the rules have it, so the nape is where the weak spot is
    // falling: like a tree, slow and then fast over its feet, landing with a jolt and a give; up again slowly when it stands
    if (g.down) { if (F.downT < 0) F.downT = now; F.fall = giantFall((now - F.downT) / 1000); } else { F.downT = -1; F.fall = Math.max(0, F.fall - dt / 2.5); }
    const u = g.phase % 2, sw = Math.sin(Math.PI * u), a = g.act, stride = GIANT.stride * GIANT.height * 0.5, at = a ? (world.time - a.t0) / a.T : 0;
    // what it is doing, as the figure plays it: the wind-up (an event, or the first part of a swipe or a reach), a lunge, a leap, a scream
    const wind = Math.max(kick((now - F.windT) / 1000, F.windDur || 0.55), a && (a.kind === 'swipe' || a.kind === 'grab') ? at < 0 ? 1 : (at < GIANT.windup ? Math.sin(Math.PI / 2 * at / GIANT.windup) : Math.max(0, 1 - (at - GIANT.windup) * 4)) : 0);
    const lunge = kick((now - F.lungeT) / 1000, 0.6), leap = mode === 'leap' ? 1 : kick((now - F.leapT) / 1000, 0.9), scream = kick((now - F.screamT) / 1000, 1.4) || (mode === 'scream' ? 1 : 0);
    const run = mode === 'run' ? 1 : 0, crawl = mode === 'crawl' ? 1 : 0, climb = g.climb || mode === 'climb' ? 1 : 0, et = (now - F.eatT) / 1000, eat = et >= 0 && et < 2.4 ? 1 : 0;
    // the body: pitched over when it falls, runs, crawls or lunges; its weight rolling over the foot it stands on and sinking at every step
    springTo(F.lean, 0.38 * run + 1.15 * crawl + 0.4 * lunge - 0.25 * leap, 6, dt);
    F.body.rotation.x = F.fall * Math.PI / 2 * 0.98; // (only a fall tips the whole body: anything else would carry the nape off the rules' weak spot)
    // a lamed knee: the body lurches down and over onto it each time it bears the weight (leg 0 bears it while leg 1 is lifted, sw > 0)
    const lame0 = !!(g.knees && g.knees[0]), lame1 = !!(g.knees && g.knees[1]), on0 = lame0 ? Math.max(0, sw) : 0, on1 = lame1 ? Math.max(0, -sw) : 0, hurt = kick((now - (F.hurtT || -1e9)) / 1000, 0.9);
    F.body.position.y = (-0.45 * Math.abs(sw) * (1 + run) - 0.9 * (on0 + on1)) * (1 - kn) - drop; F.body.position.x = 0.2 * Math.cos(Math.PI * u); F.body.rotation.z = 0.07 * sw + 0.1 * (on1 - on0) * (1 - kn);
    // the shoulders: wound back for a blow, then through it; the chest heaving slowly
    springTo(F.twist, a && a.kind === 'swipe' ? S(a.arm) * (at < GIANT.windup ? -0.45 * wind : 0.35 * Math.sin(Math.PI * clamp((at - GIANT.windup) / (1 - GIANT.windup), 0, 1))) : a && a.kind === 'grab' ? -S(a.arm) * 0.25 * wind : 0, 9, dt);
    F.torso.rotation.set(0.28 + 0.6 * F.lean.x + 0.3 * climb + (a && a.kind === 'swipe' ? 0.25 * Math.sin(Math.PI * clamp(at, 0, 1)) : 0) + (a && a.kind === 'hold' ? -0.15 : 0) - 0.12 * wind + 0.08 * kn - 0.3 * hurt, F.twist.x, 0);
    F.torso.scale.set(F.tsx * (1 + 0.015 * Math.sin(t * 1.3 + F.seed)), 1, F.tsx * (1 + 0.025 * Math.sin(t * 1.3 + F.seed)));
    for (let j = 0; j < 2; j++) { const L = F.legs[j], s = S(j), ph = Math.cos(Math.PI * u) * (j ? -1 : 1), lift = Math.max(0, Math.sin(Math.PI * u) * (j ? 1 : -1));
      _hip.set(s * 0.95, 8.1, 0); let fy = lift * (1.1 + 0.8 * run), fz = ph * stride * (1 + 0.3 * run);
      if (a && a.kind === 'stomp' && a.arm === j) { const up = Math.sin(Math.PI / 2 * clamp(at, 0, 1)) * (at < 1 ? 1 : 0); fy = up * 3.2; fz = 1.6 * up; }
      if (crawl) { fy = 0.4 + lift * 0.8; fz = -1.5 + ph * stride * 0.5; } // on all fours: the knees under the body
      if (leap > 0) { fy += 3.2 * leap; fz += (j ? 1.5 : -1) * leap; } // in a leap the legs are flung, one forward, one back
      if (climb) { fy = 3.4 + lift * 1.2; fz = 1.6; } // clinging: knees splayed out like an insect's, the feet against the trunk
      const lame = !!(g.knees && g.knees[j]); if (lame) { fy *= 0.3; fz *= 0.6; } // a lamed leg is dragged: barely lifted, a short stiff step
      _foot.set(s * (1.15 + 0.6 * leap + 1.9 * climb + (lame ? 0.3 : 0)), 0.45 + fy, fz); joint(_hip, _foot, 4.1, 4.1, _bend.set(0, 0, 1), _knee);
      if (kn > 0) { const dy = Math.max(0, _hip.y - drop - 0.75), kz = Math.sqrt(Math.max(0, 16.81 - dy * dy)); // on its knees: each knee on the ground in front of the hip, the shin laid back flat behind it (the ground is at drop in the body's frame)
        _knee.lerp(_f1.set(s * 1.3, drop + 0.75, kz), kn); _foot.lerp(_f2.set(s * 1.25, drop + 0.45, kz - 3.9), kn); }
      L.cut.visible = lame; if (lame) { L.cut.position.set(_knee.x, _knee.y, _knee.z + 0.62 * F.lw); L.cut.scale.set(0.6 * F.lw, 0.42, 0.3); // the gash across the front of the knee, and it bleeds
        if (gore && bleedFn && fine && Math.random() < dt * 1.5) { L.cut.updateWorldMatrix(true, false); _b.setFromMatrixPosition(L.cut.matrixWorld); bleedFn(_b, _down, 1, 0.5, 0.2, 1, 1.3); } }
      limb(L.thigh, _hip, _knee, 1.35 * F.lw, 1.45 * F.lw); limb(L.shin, _knee, _foot, 1.05 * F.lw, 1.1 * F.lw); L.foot.position.set(_foot.x, _foot.y - 0.15, _foot.z + 0.55); L.foot.scale.set(0.6, 0.32, 1.15); L.foot.quaternion.identity(); }
    // the arms: from the shoulder to where the rules have the hand, the elbow out and back; the fingers spread in a swipe and close round what it holds. A lamed arm hangs and swings loose
    F.root.updateMatrixWorld(true); _inv.copy(F.body.matrixWorld).invert();
    for (let j = 0; j < 2; j++) { const A = F.arms[j], s = S(j), hand = g.arms[j].hand, lame = g.arms[j].off > world.time;
      _sh.set(s * 2.35, 12.05 + 0.5 * wind * (a && a.arm === j ? 1 : 0), 0.35 - 0.2 * F.twist.x * s); _hd.copy(hand).applyMatrix4(_inv); if (F.fall > 0.01 || g.down) _hd.set(s * 2.9, 12.05 - 0.93 * GIANT.reach * GIANT.height, 1.2);
      if (!A.init) { A.lag.copy(_hd); A.init = true; }
      if (lame) { A.lagV.y -= 30 * dt; A.lag.addScaledVector(A.lagV, dt); _b.subVectors(A.lag, _sh); const L0 = GIANT.reach * GIANT.height * 0.95; if (_b.length() > L0) { _b.setLength(L0); A.lag.copy(_sh).add(_b); A.lagV.multiplyScalar(0.9); } _hd.copy(A.lag); }
      else { A.lag.copy(_hd); A.lagV.set(0, 0, 0); }
      const half = (g.L && g.sc ? g.L / g.sc : GIANT.reach * GIANT.height) * 0.51; joint(_sh, _hd, half, half, _bend.set(s * 0.8, -0.2, -0.6), _el); // its own arms, as long as the rules make them
      limb(A.up, _sh, _el, 0.72 * F.lw); limb(A.fore, _el, _hd, 0.56 * F.lw);
      if (gore && bleedFn && a && a.kind === 'hold' && a.arm === j && now - F.bloodT < 20000 && Math.random() < dt * 10) { A.hand.updateWorldMatrix(true, false); _b.setFromMatrixPosition(A.hand.matrixWorld); bleedFn(_b, _down, 2, 0.5, 0.4, 0, 1.3); } /* its fist drips */ A.hand.position.copy(_hd); A.hand.quaternion.copy(A.fore.quaternion); A.hand.scale.set(0.5, 0.7, 0.24);
      const mine = a && a.arm === j, want = mine && (a.kind === 'grab' && at > 0.6 || a.kind === 'hold') ? 1.35 : mine && (a.kind === 'swipe' || a.kind === 'grab') ? -0.3 : lame ? 0.1 : 0.45, curl = springTo(F.curl[j], want, 14, dt);
      _f1.set(0, 1, 0).applyQuaternion(A.fore.quaternion); _f2.set(1, 0, 0).applyQuaternion(A.fore.quaternion);
      if (fine) A.fingers.forEach((f, n) => { const off = (n - 1.5) * 0.24; _a.copy(_hd).addScaledVector(_f1, 0.5).addScaledVector(_f2, off); _q.setFromAxisAngle(_f2, curl * (1 + n * 0.08)); _b.copy(_f1).applyQuaternion(_q);
        _m.copy(_a).addScaledVector(_b, 1.35); limb(f, _a, _m, 0.19); });
      A.fore.material = lame ? F.SHADE : F.SKIN; }
    // the head turns ahead of the body to what it hunts and tips toward it, snapping in small twitches (more when the rules say it twitches); the jaw drops for a blow, a reach or a scream
    const tg = g.target >= 0 ? world.soldiers[g.target] : null, rel = Math.atan2(Math.sin(g.look - g.yaw), Math.cos(g.look - g.yaw));
    const yaw = -rel; let pitch = 0; if (tg && !g.down) { const hy = g.pos.y + 14 * k, dh = Math.hypot(tg.pos.x - g.pos.x, tg.pos.z - g.pos.z); pitch = clamp(-Math.atan2(tg.pos.y - hy, Math.max(1, dh)), -0.6, 0.8);
    } // (the head turns as the rules' look does, ahead of the body: the nape is behind that look, so the head never turns anywhere else)
    if (crawl) pitch -= 1.0; // on all fours it still looks up at you
    const tw = (typeof g.twitch === 'number' ? Math.min(1, Math.abs(g.twitch)) : 0) + (tg ? 0.35 : 0.12) + scream * 0.6;
    if (now > F.twitchT) { twitchAt(F.seed + now, tw, F.tw); F.twitchT = now + (1600 - 1300 * Math.min(1, tw)) * (0.5 + ((F.seed * 7 + now) % 1)); }
    springTo(F.yaw, yaw + F.tw[0] * 0.15, now - F.snapT < 700 ? 38 : 10, dt); springTo(F.pitch, pitch + F.tw[1], 6, dt); // (enraged, the head comes round to the cutter at once, as the rules' look does: never anywhere else, or the nape would leave its weak spot)
    // eating: the jaw drops wide, snaps shut on the bite, then chews with the head jerking; its eyes stay on you all the while
    const chew = eat ? (et < 0.3 ? 1.45 * et / 0.3 : et < 0.42 ? 1.45 * (1 - (et - 0.3) / 0.12) : 0.12 + 0.32 * Math.abs(Math.sin(et * 11))) : 0, jerk = eat && et > 0.3 ? 0.16 * Math.sin(et * 23) * (1 - et / 2.4) : 0;
    F.head.rotation.set(F.pitch.x + jerk + (climb ? -0.3 : 0) - 0.45 * hurt, F.yaw.x, F.tw[0] * 0.9 + scream * 0.12 * Math.sin(t * 40) + jerk * 0.5);
    // blind: the head jerks this way and that, listening, never still (round its look: the nape stays where the rules have it)
    const blind = !!g.blind && !g.down; if (blind) { F.head.rotation.x += 0.22 * Math.sin(t * 8.3 + F.seed) * Math.sin(t * 2.9); F.head.rotation.z += 0.26 * Math.sin(t * 6.1 + 2 * F.seed) * Math.sin(t * 1.7 + F.seed); F.head.rotation.y += 0.12 * Math.sin(t * 11.3 + F.seed) * Math.max(0, Math.sin(t * 1.3)); }
    springTo(F.jaw, g.down ? 0.25 : Math.max(0.18 * wind + (a && a.kind === 'hold' ? 0.3 : 0), 1.2 * scream, chew, blind ? 0.3 + 0.2 * Math.sin(t * 3.1 + F.seed) : 0), eat ? 40 : 18, dt);
    const bloody = gore && now - F.bloodT < 90000; F.smear.visible = F.chest.visible = bloody && fine; F.HAND.color.copy(F.SKIN.color); if (bloody) F.HAND.color.lerp(BLOODY, 0.85 * Math.ceil(8 * (1 - (now - F.bloodT) / 90000)) / 8); /* (the fade in eight steps, so the hands are painted again eight times, not every frame) */ // its mouth, chin, chest and hands red with it
    if (gore && bleedFn && now - F.bloodT < 20000 && Math.random() < dt * (eat ? 45 : 4)) { mouthOf(figs, figs.indexOf(F), _b); if (eat) { bleedFn(_b, _d.set(Math.random() - 0.5, 0.3, 1), 3, 3, 1.5, 0, 1.3); bleedFn(_b, _down, 3, 1, 0.25, 0, 1.6); } else bleedFn(_b, _down, 1, 0.5, 0.2, 0, 1.2); } // it eats messily, a stream pouring off its chin to pool under it, and drips after
    if (gore && bleedFn && g.down && F.fall > 0.95 && now - F.downT < 40000 && Math.random() < dt * 4) { F.nape.updateWorldMatrix(true, false); _b.setFromMatrixPosition(F.nape.matrixWorld); bleedFn(_b, _down, 2, 0.6, 0.6, 1); } // a dead giant's nape bleeds into a pool
    F.jaw.rotation.x = F.jaw.x; F.mouth.scale.y = 0.06 + F.jaw.x * 0.5; F.teeth.position.z = F.jaw.x > 0.12 ? 0.68 : 0.6;
    if (fine) { F.head.updateMatrixWorld(true); _inv.copy(F.head.matrixWorld).invert(); _a.copy(_cam).applyMatrix4(_inv); }
    // the eyes burning: the pupils fill the slits and glow red-orange while its rage lasts, fading with it, in sixteen steps (so they are painted again sixteen times, not every frame)
    const glow = g.down ? 0 : Math.ceil(16 * eyeGlow(F.rage, (now - F.rageT) / 1000)) / 16; if (glow !== F.glow) { F.glow = glow; F.EYE.color.copy(PUPIL.color).lerp(EMBER, Math.min(1, glow * 1.5)); const sx = 0.026 + 0.11 * glow, sy = 0.026 + 0.045 * glow; for (const p of F.eyes) { p.scale.set(sx, sy, 0.03); p.position.z = 0.79 + 0.035 * glow; } } // (in front of the pit as it grows, or the pit's dark tip shows through it)
    // an eye put out: no pupil, a socket of blood that runs down the face; the rage burns only in an eye it still has
    for (let i = 0; i < 2; i++) { const out = !!(g.eyes && g.eyes[1 - i]); F.eyes[i].visible = fine && !out; F.eyeW[i].visible = fine && out;
      if (out && fine && gore && bleedFn && !g.down && Math.random() < dt * 2) { F.eyeW[i].updateWorldMatrix(true, false); _b.setFromMatrixPosition(F.eyeW[i].matrixWorld); bleedFn(_b, _down, 1, 0.4, 0.15, 1, 1.1); } }
    if (fine) for (const p of F.eyes) { const [x, y] = p.userData.at; _b.set(_a.x - x, _a.y - y, _a.z - 0.8); const n = _b.length() || 1, tx = x + clamp(_b.x / n, -0.6, 0.6) * 0.1, ty = y + clamp(_b.y / n, -0.6, 0.6) * 0.08;
      p.position.x += (tx - p.position.x) * Math.min(1, dt * 0.8); p.position.y += (ty - p.position.y) * Math.min(1, dt * 0.8); }
    F.nape.visible = F.seam.visible = !g.down; if (!g.down && fine) napeFit(F, g);
    if (landing(F, g.down, now) && landFn) landFn(g); // the moment it hits the ground
    poseOdd(F, g); // (the odd things it does when it hunts nobody: giantpose.js)
    for (const K of F.skins) paint(K, false); // (colours that changed, and the eyes not drawn at all past FINE)
  }
}
// how near the nearest standing giant is to p, 0 (far) to 1 (on you), and that giant
export function nearestGiant(world, p) { let best = null, bd = Infinity; for (const g of world.giants || []) { if (g.down) continue; const d = Math.hypot(g.pos.x - p.x, g.pos.z - p.z) - g.h * 0.3; if (d < bd) { bd = d; best = g; } }
  return { g: best, near: best ? clamp(1 - (bd - 6) / 55, 0, 1) : 0 }; }
