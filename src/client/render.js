// Everything that draws: renderer and post, the room, gates, stars, instanced soldiers with articulated arms,
// beams, particles, ice blades in hand and in flight, flags, vents, the first-person view model (gun, gloves,
// blade), ally markers and the push trajectory preview.
import { looksBegin, lookReady, placeLook } from './looks.js';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { carries, L, H, HX, HY, R, EYE, GATE_HALF, CORRIDOR, CORNERS, GATE_Z, MAX_SOLDIERS, V3, clamp, mulberry, setRoomSize, ARC, GRAV, isArenaRoom, ARENAS, nearestSurface, BRACE, BLADE, GUARD, mainHand, swordSide, twoHands, handsFree, ropeOn, bind, bound } from '../sim/index.js';
import { pilotParts, pilotMaterials, scarfWind, streakOf, gasLeft, rangeMark, PILOT, SUIT as PILOT_SUIT } from './pilot.js';
import { rayEnv, sweepEnv, guardLine, RECOIL, swingPose, swingAngle, arcAngle, LAB, GRENADE, HOLD, AMMO, MINE, changeAt, changePlan, magThrow, mineArmed } from '../sim/index.js';
import { loadGuns, loadGrenade, loadMine } from './gunmodel.js';
import { changePose, newPose, litRounds, magTone, seatMag as seatMagAt } from './magpose.js';
import { gripPoint, fpGrip } from './handgrip.js';
import { makeWatch, WATCH_AT } from './wristdraw.js'; import { makeHand, handGeometry, POSES as HAND_POSES, GRIP as HAND_GRIP, WRIST as HAND_WRIST } from './handmodel.js'; import HAND_FILE from './models/hand.json';
import { fuseBlink } from './scope.js';
import { SET } from './settings.js';
import { dlog } from './diag.js';
import { buildHullShip } from './hull.js';
import { buildCityRoom } from './cityroom.js';
import { cityRoom } from './citylook.js'; import { clearOfEye } from './ownbody.js';
import { buildSphereRoom, HULL_SUN, starGeometry, starMaterial, orbDarkMaps, orbLitMap, lightOf, tintAt, STAR_NEON } from './sphere.js';
import { onHilt, edgeArm, ownArm, swordArm, gunArm, handing, hipping, freeOf, ropeSeat, mirX, mirQ, newEase, startEase, stepEase, easeTo } from './gunside.js'; import { HANG as SWUNG, clearHead, hangLean, inFist, letGo, newRope, newTail, ropeArm, startRope, stepFree, stepRope, stepTail, handBends, ROPE } from './ropelook.js'; import { solveArm, poseLegs, HIP, LEG, swordHands, SHIELD, shielding, PRONE_LEGS } from './rig.js'; import { CLIMB, climbs, newClimb, stepClimb, climbEdge, climbLimb, climbToBody } from './climbpose.js'; import { ROLLPOSE, ROLLBODY, rollNow, rollLeft, rollTuck, rollLow, rollWay, rollQuat, rollBody, newRoll } from './rollpose.js';
import { LEDGE, onEdge, ledgeSword, ledgeArms, ledgeGun, ledgeHand, newReach, stepReach } from './ledgepose.js'; import { newFeet, stepFeet, leaps, ruled } from './limbcap.js'; import { flowEdge, fallsAnyway, FLOW, newFlow, flowMode, besideWall, slackOf, stepFlow, flowTrunk, flowLegs, flowTake, flowOver, flowHand, flowElbow } from './flowpose.js'; import { HELD, heldRole, newHeld, stepHeld, heldFace, heldBend, heldHand, heldPole, heldGrip, holderArm, holderHand } from './heldpose.js'; import { groundMode, atWall, groundBusy, newGround, stepGround, groundTrunk, groundLean, groundHand, groundElbow, groundBlade, groundLow } from './groundpose.js'; import { newWeight, stepWeight, weightCross, weightGun, CROSS_Q, GAIT_W } from './weightgait.js'; const crossOf = (A, s) => A && A.ground && A.ground.W && (s.hand === 'gun' || s.hand === 'm24') ? weightCross(A.ground.W) * groundLow(A.ground) : 0; const _wo = { pos: null, vel: null, q: null, mode: null, pace: 0, crouch: 0 }, _down = new THREE.Vector3(0, -1, 0), _gpQ = new THREE.Quaternion(), _gpU = new THREE.Quaternion(), _rbQ = new THREE.Quaternion(), _flQ = new THREE.Quaternion(), _flU = new THREE.Quaternion(), _flI = new THREE.Quaternion(), _fwas = [new THREE.Vector3(), new THREE.Vector3()], busyHands = groundBusy, ROLLGUN = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3().fromArray(ROLLBODY.gun.to).normalize());
import { haloFade } from './reel.js';
import { trunkRadius, canopyMasses, treeRand, SIDES, ROOTS, DENT } from './forest.js';
import { springTo, springVec, leanOf, LEAN, glideOf, GLIDE, stumble, collapse, COLLAPSE, swingTwist, kick, spring, cutLean, pushLean, LANDFOLD, GAIT, TURN, BALLED, turnLag, idleFloat, HANDLAG, handDrag, LOOK, lookAngles } from './motion.js';
import { GUN_AIM, gunTurn, gunHand } from './gunaim.js'; import { GUN, SLUNG as SLING, BELT, STANCE, swapStep, shouldered, toSling, liftFor, bodyInWay, smooth } from './gunhold.js'; import { kickPose, kickReach } from './kickpose.js';
import { makeFigures, dropFigures, poseFigures, figureEvent, mouthOf, setFigureGore, setFigureBleed, setFigureDetail } from './giantfig.js';
import { bladesToDraw } from './bladelist.js';
import { makePost } from './post.js'; import { makeMover } from './weaponmove.js';
import { poolAt, lampOf, POOLS, STENCILS, wallAxes } from './steellook.js';
import { steelMaps, hazardMap, crateMaps, stencilAtlas } from './steelpaint.js';
import { makeBlood, setCap, spray, stepBlood, stainScale } from './blood.js';
import { makeFx } from './fx.js';
import { SIGN_LOOK, signAlpha, signHand } from './signfx.js';
import { HIPJ, newJoints, shoulderAt, holdGrip, restHand, restFoot, gripAt, SHEATH } from './figure.js'; import { makeBodies } from './figuredraw.js'; import { nearFade } from './nearfade.js'; import FIGURE_FILE from './models/figure.json'; import BOSS_FILE from './models/boss.json';
import { SUITS, bodyParts, bodyMaterial, bodyFrame, ICE_MARK, kindBit } from './bodies.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { opRoom, soldierLook, CITY_BODY, camoOf, LIGHT, BALACLAVA, GLOVE as OP_GLOVE, PAD, GLASS, strobeAt, jointFrame, helmetShape, glassesShape, vestShape, padShape, bandShape, KIT_LIGHTS, KNEE, ELBOW, BAND, BACK_Z } from './kitlook.js';
import { camoMap, corduraMap, weaveNormal } from './kitpaint.js';
import { RING, ringScale } from './aimmark.js';

// fog is mixed in before tone mapping, in linear light, in every built-in material: three mixes it after, in the screen's colours, so a picture drawn straight to the
// canvas (Low, and every room with no bloom: render()) would be hazed less than the same picture through the composer, which tones only at its end
for (const s of Object.values(THREE.ShaderLib)) if (s.fragmentShader.includes('#include <fog_fragment>') && s.fragmentShader.includes('#include <tonemapping_fragment>'))
  s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', '#include <fog_fragment>\n\t#include <tonemapping_fragment>');
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

export const canvas = document.getElementById('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
// graphics quality: render scale, bloom, and multisampling. Auto starts high (a phone at Medium) and moves by the frame rate: autoquality.js
export const QUALITY = [
  { name: 'Low', scale: 0.75, bloom: false, msaa: 0 },
  { name: 'Medium', scale: 1.0, bloom: true, msaa: 0 },
  { name: 'High', scale: Math.min(window.devicePixelRatio || 1, 1.5), bloom: true, msaa: 4 },
];
export const GFX = { level: 2, auto: SET.quality < 0, lowStreak: 0, highStreak: 0, stepped: false, lastDraw: 0, res: 1 };
renderer.setPixelRatio(QUALITY[GFX.level].scale);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0b0d10);
export const camera = new THREE.PerspectiveCamera(SET.fov, 1, 0.08, 900);
scene.add(camera);
const ambient = new THREE.AmbientLight(0x8e9aa6, 1.0); scene.add(ambient);
const sun = new THREE.DirectionalLight(0xf4f8ff, 2.4); sun.position.set(30, 80, 20); scene.add(sun);
const sun2 = new THREE.DirectionalLight(0xdfe8f2, 1.3); sun2.position.set(-50, -30, 60); scene.add(sun2);
// the hemisphere runs gate to gate: whatever faces a gate is lit in that army's colour, so a body shows which way it is turned
const hemi = new THREE.HemisphereLight(0xb6c3cf, 0x2a3138, 0.6); hemi.position.set(0, 0, 1); scene.add(hemi);
// bloom, tone mapping and the room's grade (the Steel Cube has one): post.js. `composer` is its name in the debug hook
export const composer = makePost(renderer, scene, camera, QUALITY[GFX.level].msaa);
const bloom = composer.bloom; composer.setComic(!!SET.comic || new URLSearchParams(location.search).get('look') === 'comic'); // (Settings, Display, Comic; or ?look=comic for one visit)
// res: the share of the level's own scale it is drawn at: 1, but for what auto quality took off (autoquality.js stepDown)
export function applyQuality(level, why, res = 1) {
  level = clamp(level, 0, QUALITY.length - 1); const q = QUALITY[level], scale = q.scale * res; GFX.res = res; GFX.level = level; GFX.lastDraw = 0; // a new size clears the canvas: the calm title's next frame must draw
  renderer.setPixelRatio(scale);
  composer.setSamples(q.msaa);
  const w = window.innerWidth, h = window.innerHeight; renderer.setSize(w, h, false); composer.setPixelRatio(scale); composer.setSize(w, h);
  forestQuality(); setFigureDetail(giantFigs, level); dlog('quality', { level, name: q.name, why: why || 'set', scale });
  return q;
}
const useBloom = () => QUALITY[GFX.level].bloom;

function makeCanvas(size) { const c = document.createElement('canvas'); c.width = c.height = size; return [c, c.getContext('2d')]; }
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function starTextures() {
  const size = 512; const [c, g] = makeCanvas(size); const [ce, ge] = makeCanvas(size);
  g.fillStyle = '#5a636b'; g.fillRect(0, 0, size, size); ge.fillStyle = '#000'; ge.fillRect(0, 0, size, size);
  const cs = size / 4; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.fillStyle = `rgba(255,255,255,${((i * 3 + j * 5) % 7) / 7 * 0.05})`; g.fillRect(i * cs + 2, j * cs + 2, cs - 4, cs - 4); g.strokeStyle = '#242a2f'; g.lineWidth = 3; g.strokeRect(i * cs + 1, j * cs + 1, cs - 2, cs - 2); }
  g.fillStyle = '#9aa4ac'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const [rx, ry] of [[8, 8], [cs - 8, 8], [8, cs - 8], [cs - 8, cs - 8]]) { g.beginPath(); g.arc(i * cs + rx, j * cs + ry, 2.5, 0, 6.3); g.fill(); }
  // lit edge rail around the face
  g.strokeStyle = '#dfeaf2'; g.lineWidth = 6; g.strokeRect(14, 14, size - 28, size - 28); ge.strokeStyle = '#9fd4ee'; ge.lineWidth = 6; ge.strokeRect(14, 14, size - 28, size - 28);
  g.fillStyle = 'rgba(220,228,232,0.5)'; g.font = 'bold 90px Arial Narrow, Arial'; g.textAlign = 'center'; g.fillText('S', size / 2, size / 2 + 32);
  return [tex(c), tex(ce)];
}
const [starTex] = starTextures();
// the cube is a military facility: painted steel panels 3.75 m across (16 tiles of two across a 120 m wall: at 2.5 m a far wall read as brickwork). Its warm work lights are painted into the walls'
// vertex colours (POOLS in steellook.js), on a finer mesh, rather than lit by spotlights, which would cost every lit material in the room on every frame
const ROOM_SEG = 30, SODIUM = new THREE.Color(0xff9a48), POOL_GAIN = 3.2;
const roomMat = new THREE.MeshStandardMaterial({ ...steelMaps('#7f888a', 16), roughness: 0.6, metalness: 0.15, side: THREE.BackSide, vertexColors: true });
const steelRoom = new THREE.Group(); scene.add(steelRoom); // everything that belongs to the cube, shown or hidden with it
const room = new THREE.Mesh(new THREE.BoxGeometry(L, L, L, ROOM_SEG, ROOM_SEG, ROOM_SEG), roomMat); steelRoom.add(room);
const roomPool = (() => { const p = room.geometry.attributes.position, q = new Float32Array(p.count); for (let i = 0; i < p.count; i++) q[i] = poolAt([p.getX(i), p.getY(i), p.getZ(i)], L / 2); room.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3), 3)); return q; })();
// the room's fittings, merged by material so they cost three draw calls: cold strip lights in pairs of rows on the side walls, and a sodium lamp over each pool
{
  const gunMetal = new THREE.MeshStandardMaterial({ color: 0x24282b, roughness: 0.4, metalness: 0.7 }), stripLamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x93b5d7).multiplyScalar(3.2) }), sodiumLamp = new THREE.MeshBasicMaterial({ color: SODIUM.clone().multiplyScalar(5) });
  const housings = [], strips = [], lenses = [], o = new THREE.Object3D(), h = L / 2, put = (list, geo) => { o.updateMatrix(); list.push(geo.clone().applyMatrix4(o.matrix)); };
  const box = new THREE.BoxGeometry(0.8, 5.2, 0.35), tube = new THREE.BoxGeometry(0.36, 4.6, 0.1).translate(0, 0, 0.14);
  for (let z = -48; z <= 48; z += 16) for (const r of [-40, 40]) for (const s of [-1, 1]) {
    o.position.set(s * (h - 0.15), r, z); o.up.set(0, 1, 0); o.lookAt(0, r, z); put(housings, box); put(strips, tube); // a side wall, standing
    o.position.set(r, s * (h - 0.15), z); o.up.set(1, 0, 0); o.lookAt(r, 0, z); put(housings, box); put(strips, tube); // the floor and the ceiling, lying across
  }
  const lampBox = new THREE.BoxGeometry(1.4, 0.9, 0.6), lens = new THREE.PlaneGeometry(1.2, 0.7).translate(0, 0, 0.31), _n = new THREE.Vector3(), _t = new THREE.Vector3();
  for (const P of POOLS) {
    const p = lampOf(P, h - 0.5), a = 'xyz'.indexOf(P.wall[1]), [, v] = wallAxes(P.wall); _n.set(0, 0, 0).setComponent(a, P.wall[0] === '+' ? -1 : 1); _t.set(0, 0, 0).setComponent(v, -0.7).add(_n);
    o.position.fromArray(p); o.up.set(0, 0, 0).setComponent(v, 1); o.lookAt(_t.add(o.position)); put(housings, lampBox); put(lenses, lens);
  }
  for (const [list, mat] of [[housings, gunMetal], [strips, stripLamp], [lenses, sodiumLamp]]) steelRoom.add(new THREE.Mesh(mergeGeometries(list), mat));
  // the sector stencils: worn paint, one atlas, one mesh
  const atlas = stencilAtlas(STENCILS.map(s => s.text)), planes = [];
  STENCILS.forEach((S, i) => {
    const g = new THREE.PlaneGeometry(S.size, S.size), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / STENCILS.length);
    const a = 'xyz'.indexOf(S.wall[1]), [u, v] = wallAxes(S.wall), s = S.wall[0] === '+' ? 1 : -1; o.position.set(0, 0, 0).setComponent(a, s * (h - 0.04)).setComponent(u, S.at[0]).setComponent(v, S.at[1]);
    o.up.set(0, a === 1 ? 0 : 1, a === 1 ? -1 : 0); _t.copy(o.position).setComponent(a, 0); o.lookAt(_t); put(planes, g);
  });
  steelRoom.add(new THREE.Mesh(mergeGeometries(planes), new THREE.MeshStandardMaterial({ map: atlas, transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })));
}
// light strips along the twelve edges: harsh institutional lighting (HDR colour so they bloom)
{
  const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.4, 2.6) });
  const addStrip = (sx, sy, sz, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), stripMat); m.position.set(x, y, z); steelRoom.add(m); };
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    addStrip(L - 4, 0.5, 0.5, 0, a * (H - 0.4), b * (H - 0.4));
    addStrip(0.5, L - 4, 0.5, a * (H - 0.4), 0, b * (H - 0.4));
    addStrip(0.5, 0.5, L - 4, a * (H - 0.4), b * (H - 0.4), 0);
  }
}
const gateVisuals = {};
function makeGate(z, colorHex, key) {
  const g = new THREE.Group(); const dir = Math.sign(z);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x5c666f, roughness: 0.5, metalness: 0.6 });
  const glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex).multiplyScalar(2.2) });
  const outer = GATE_HALF + 1.2, inner = GATE_HALF, d = 1.2;
  for (const [sx, sy, px, py] of [[outer * 2, outer - inner, 0, (outer + inner) / 2], [outer * 2, outer - inner, 0, -(outer + inner) / 2], [outer - inner, inner * 2, (outer + inner) / 2, 0], [outer - inner, inner * 2, -(outer + inner) / 2, 0]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, d), frameMat); m.position.set(px, py, z - dir * d / 2 + dir * 0.6); g.add(m);
  }
  for (const [sx, sy, px, py] of [[inner * 2 + 0.3, 0.15, 0, inner + 0.08], [inner * 2 + 0.3, 0.15, 0, -inner - 0.08], [0.15, inner * 2, inner + 0.08, 0], [0.15, inner * 2, -inner - 0.08, 0]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.2), glowMat); m.position.set(px, py, z - dir * 0.2); g.add(m);
  }
  // chevrons on the wall around the gate so it reads from across the room
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(outer * 2 + 4 + i * 3, 0.25, 0.1), glowMat); m.position.set(0, (i % 2 ? -1 : 1) * (outer + 3 + Math.floor(i / 2) * 2), z - dir * 0.1); g.add(m); }
  const cor = new THREE.Mesh(new THREE.BoxGeometry(GATE_HALF * 2, GATE_HALF * 2, CORRIDOR), new THREE.MeshStandardMaterial({ color: 0x9aa4ac, map: starTex, roughness: 0.9, metalness: 0.2, side: THREE.BackSide }));
  cor.position.set(0, 0, z + dir * CORRIDOR / 2); g.add(cor);
  const endLight = new THREE.Mesh(new THREE.PlaneGeometry(GATE_HALF * 1.6, GATE_HALF * 1.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex).multiplyScalar(2.5), side: THREE.DoubleSide }));
  endLight.position.set(0, 0, z + dir * (CORRIDOR - 0.1)); g.add(endLight);
  const pl = new THREE.PointLight(colorHex, 60, 34, 1.6); pl.position.set(0, 0, z - dir * 2); g.add(pl);
  const corners = CORNERS.map(([cx, cy]) => { const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshBasicMaterial({ color: 0x9aa4ac })); m.position.set(cx, cy, z - dir * 0.5); g.add(m); return m; });
  steelRoom.add(g); gateVisuals[key] = { group: g, corners, color: colorHex, glowMat, endLight, pl };
  return g;
}
// gates are keyed by the side that enters through them: gate 0 is the +z wall, gate 1 the -z wall
makeGate(GATE_Z[0], 0x4f9fd8, 0); makeGate(GATE_Z[1], 0xc8431f, 1);
// hazard stripes painted on the wall round each gate's frame, laid by metres so they run on round the corners; both gates in one mesh
{
  const o = GATE_HALF + 1.2, w = 1.6, sh = new THREE.Shape([[-o - w, -o - w], [o + w, -o - w], [o + w, o + w], [-o - w, o + w]].map(([x, y]) => new THREE.Vector2(x, y)));
  sh.holes.push(new THREE.Path([[-o, -o], [-o, o], [o, o], [o, -o]].map(([x, y]) => new THREE.Vector2(x, y))));
  const band = z => { const g = new THREE.ShapeGeometry(sh), uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / 2, uv.getY(k) / 2); if (z > 0) g.rotateY(Math.PI); return g.translate(0, 0, z - Math.sign(z) * 0.04); };
  steelRoom.add(new THREE.Mesh(mergeGeometries([band(GATE_Z[0]), band(GATE_Z[1])]), new THREE.MeshStandardMaterial({ map: hazardMap('#e0a020'), roughness: 0.6, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 })));
}
// the round rooms are built the first time they are needed, each to its own size
const roundRooms = {}; let round = null;
const gatesOf = gate => [gateVisuals[gate], ...Object.values(roundRooms).map(r => r.gates[gate])];
export function setGateColor(gate, hex) { for (const gv of gatesOf(gate)) { gv.color = hex; gv.glowMat.color.setHex(hex).multiplyScalar(2.2); gv.endLight.material.color.setHex(hex).multiplyScalar(2.5); gv.pl.color.setHex(hex); } lightOf(hex, gateLight[gate]); tintRooms(); }
// everything that follows the gates' colours is baked here, only when they change
const gateLight = [lightOf(0x4f9fd8), lightOf(0xc8431f)], _tint = new THREE.Color();
function tintRooms() {
  const [c0, c1] = gateLight; hemi.color.setRGB(1, 1, 1).lerp(c0, 0.75); hemi.groundColor.setRGB(1, 1, 1).lerp(c1, 0.75);
  if (forestOn || wildsOn || cityOn) { hemi.color.copy(SKY_LIGHT); hemi.groundColor.copy(cityOn ? CITY_FLOOR : FLOOR_LIGHT); } else if (labOn) { hemi.color.copy(LAB_SKY); hemi.groundColor.copy(LAB_FLOOR); } // (a room with gravity takes no colour from the gates: its sky is above and its floor below)
  const p = room.geometry.attributes.position, col = room.geometry.attributes.color;
  for (let i = 0; i < p.count; i++) { tintAt(_tint, p.getZ(i), 60, c0, c1, 0.42); const q = roomPool[i] * POOL_GAIN; col.setXYZ(i, _tint.r * (1 + q * SODIUM.r), _tint.g * (1 + q * SODIUM.g), _tint.b * (1 + q * SODIUM.b)); } col.needsUpdate = true; // (the gate's tint, lit by the work lights' pools)
  for (const r of Object.values(roundRooms)) r.setTint(c0, c1);
  tintStars();
}
// corners light on the gate being attacked: side s attacks gate 1 - s
export function setCornerLit(gate, i, on) { for (const gv of gatesOf(gate)) gv.corners[i].material.color.set(on ? new THREE.Color(2.5, 3.2, 3.5) : new THREE.Color(0x9aa4ac)); }
// which room is standing, and how it is lit: the cube is harsh and institutional, the sphere dark with its light in the neon
const ROOM_LOOK = {
  // the cube's grade (the look the owner chose as "Match"): sharpened, a little less colour, teal in the shadows and warm in the lights, a soft vignette and fine grain.
  // Its bloom only catches what glows (strips, lamps, gates), not a lit wall
  steel: { bg: 0x0b0d10, ambient: [0x8e9aa6, 1.0], sun: [0xfff3e2, 2.4], sun2: [0xcfe0f5, 1.3], hemi: 0.5, exposure: 1.1, bloom: [0.4, 1.0], grade: { sharpen: 0.6, sat: 0.88, con: 0.45, teal: 1.5, warm: 1.5, vig: 0.6, grain: 0.025 } },
  sphere: { bg: 0x03040e, ambient: [0x71869f, 1.15], sun: [0xffeeda, 1.7], sun2: [0xbcd4f2, 1.0], hemi: 0.55, exposure: 1.08, bloom: [0.34, 0.86] },
  // the Hull: open space. A low amber sun rakes the ship from one side, a cold light comes back off the world under it, and the dark between them is deeper than the Sphere's
  hull: { bg: 0x05030a, ambient: [0x8a8396, 0.85], sun: [0xffc48a, 3.0], sun2: [0x7fd0d8, 1.0], hemi: 0.42, exposure: 1.1, bloom: [0.4, 0.86] },
  // the dojo (a room for development): white light from everywhere, no colour from the gates and nothing that glows
  // the forest: daylight. Its sky is a mesh of its own (buildForest), so the background is only what shows before it is built. A warm low sun and a cool shade: the
  // ambient is the sky's blue and weaker, the sky light (hemi, turned to point up in setRoom) is blue above and the floor's green below, so an underside reads as shade in the wood
  forest: { bg: 0xcad9e2, ambient: [0xd6e1ec, 1.15], sun: [0xffe1b4, 2.6], sun2: [0xa9c4de, 0.45], hemi: 0.7, exposure: 1.0, bloom: [0, 1] },
  // the lab: a white room lit from above, as the forest is: a white sky light and a grey one off the floor, so a body's underside reads as shade against the white
  lab: { bg: 0xe9e9e4, ambient: [0xffffff, 0.9], sun: [0xffffff, 2.0], sun2: [0xe6ecf2, 0.4], hemi: 0.9, exposure: 1.0, bloom: [0, 1] },
  dojo: { bg: 0xe4e3de, ambient: [0xffffff, 1.25], sun: [0xffffff, 1.5], sun2: [0xffffff, 0.9], hemi: 0, exposure: 1.0, bloom: [0, 1] },
};
/* the dojo: a bare white box for trying a fight in, with a grey line every two metres to read speed, distance and which way is up by
   (the floor is the darkest face and the ceiling the lightest). Unlit, so it is the same white in every corner. The z walls have
   their gates cut out, and the tunnel behind each is drawn, because a body can go in there */
const DOJO_GRID = 2, DOJO_WALL = new THREE.Color(0xf3f1ea);
let dojoRoom = null, dojoOn = false;
function buildDojo() {
  const [c, x] = makeCanvas(256); x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#7f858c'; x.fillRect(0, 0, 256, 3); x.fillRect(0, 253, 256, 3); x.fillRect(0, 0, 3, 256); x.fillRect(253, 0, 3, 256);
  const grid = tex(c); grid.wrapS = grid.wrapT = THREE.RepeatWrapping; grid.anisotropy = 8;
  const pos = [], uv = [], col = [], idx = [];
  // a flat rectangle on the plane where axis a is k; its other two axes run lo to hi, and the grid is laid by the room's own metres
  const rect = (a, k, u0, u1, v0, v1, shade) => { const b = (a + 1) % 3, d = (a + 2) % 3, n = pos.length / 3;
    for (const [u, v] of [[u0, v0], [u1, v0], [u0, v1], [u1, v1]]) { const p = [0, 0, 0]; p[a] = k; p[b] = u; p[d] = v; pos.push(...p); uv.push(u / DOJO_GRID, v / DOJO_GRID); col.push(shade, shade, shade); }
    idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3); };
  const G = GATE_HALF, E = H + CORRIDOR;
  for (const sg of [-1, 1]) {
    rect(0, sg * H, -H, H, -H, H, 0.95); rect(1, sg * H, -H, H, -H, H, sg < 0 ? 0.84 : 1); // the side walls; the floor and the ceiling
    rect(2, sg * H, -H, -G, -H, H, 0.91); rect(2, sg * H, G, H, -H, H, 0.91); rect(2, sg * H, -G, G, G, H, 0.91); rect(2, sg * H, -G, G, -H, -G, 0.91); // a gate wall, round its opening (the axes after z: x, y)
    const z0 = Math.min(sg * H, sg * E), z1 = Math.max(sg * H, sg * E);
    for (const t of [-1, 1]) { rect(0, t * G, -G, G, z0, z1, 0.8); rect(1, t * G, z0, z1, -G, G, t < 0 ? 0.72 : 0.86); } rect(2, sg * E, -G, G, -G, G, 0.76); // the tunnel and its end
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const g = new THREE.Group(); g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: grid, color: DOJO_WALL, vertexColors: true, side: THREE.DoubleSide })));
  // a gate is a dark outline round its opening, and nothing else
  const dark = new THREE.MeshBasicMaterial({ color: 0x23282d }), w = 0.22;
  for (const sg of [-1, 1]) for (const [sx, sy, px, py] of [[G * 2 + w * 2, w, 0, G + w / 2], [G * 2 + w * 2, w, 0, -G - w / 2], [w, G * 2, G + w / 2, 0], [w, G * 2, -G - w / 2, 0]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, 0.08), dark); m.position.set(px, py, sg * (H - 0.04)); g.add(m); }
  scene.add(g); return g;
}
/* the lab (a room for development, with gravity): a clean white box 60 x 30 x 60 m for trying swords. The floor has a grid in metres drawn in its shader
   (a faint line every metre, a firmer one every 5), one pixel wide at any range, to judge distance and speed by; the walls a faint line every 5 m, the
   ceiling nothing. Unlit, so it is the same white in every corner, the floor a shade darker than the walls and the two pairs of walls a shade apart, so
   the corners read. The bodies are lit from above as the forest's are, and a soft grey mark under each suit says how high it is. No sky, no fog.
   Dust is a grey haze (pMat's uSoft) */
const LAB_SKY = new THREE.Color(0xffffff), LAB_FLOOR = new THREE.Color(0x8d8f93);
let labRoom = null, labOn = false, labShade = null;
function buildLab() {
  const pos = [], gr = [], col = [], kind = [], idx = [];
  // a flat rectangle on the plane where axis a is k, its other two axes lo to hi; its grid is laid by the room's metres, from the floor up on a wall
  const rect = (a, k, b0, b1, d0, d1, shade, kd) => { const b = (a + 1) % 3, d = (a + 2) % 3, n = pos.length / 3;
    for (const [u, v] of [[b0, d0], [b1, d0], [b0, d1], [b1, d1]]) { const p = [0, 0, 0]; p[a] = k; p[b] = u; p[d] = v; pos.push(...p); gr.push(b === 1 ? u + HY : u, d === 1 ? v + HY : v); col.push(shade, shade, shade); kind.push(kd); }
    idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3); };
  rect(1, -HY, -H, H, -HX, HX, 0.7, 0); rect(1, HY, -H, H, -HX, HX, 1, 2); // the floor (its plane's axes: z, x) and the ceiling
  for (const sg of [-1, 1]) { rect(0, sg * HX, -HY, HY, -H, H, 0.97, 1); rect(2, sg * H, -HX, HX, -HY, HY, 0.93, 1); } // the walls (x: y, z; z: x, y)
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('grid', new THREE.Float32BufferAttribute(gr, 2)); geo.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ color: LAB.color, vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec2 grid;\nattribute float kind;\nvarying vec2 vGrid;\nvarying float vKind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGrid = grid; vKind = kind;');
    sh.fragmentShader = 'varying vec2 vGrid;\nvarying float vKind;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { vec2 w1 = max(fwidth(vGrid), vec2(1e-4)), g1 = abs(fract(vGrid - 0.5) - 0.5) / w1;
    vec2 c5 = vGrid / 5.0, w5 = max(fwidth(c5), vec2(1e-4)), g5 = abs(fract(c5 - 0.5) - 0.5) / w5;
    float l1 = (1.0 - min(min(g1.x, g1.y), 1.0)) * (1.0 - smoothstep(0.12, 0.4, max(w1.x, w1.y)));
    float l5 = 1.0 - min(min(g5.x, g5.y) / 1.5, 1.0);
    float d = vKind < 0.5 ? max(0.5 * l1, 0.8 * l5) : vKind < 1.5 ? 0.6 * l5 : 0.0; // (strong: the comic look takes anything fainter for white, and a floor with no marks tells nobody how fast he walks)
    diffuseColor.rgb *= 1.0 - d; }`); };
  const g = new THREE.Group(); g.add(new THREE.Mesh(geo, mat));
  labShade = shadeDiscs(); labShade.material.color.setHex(0x55585e); labShade.material.opacity = 0.3; g.add(labShade);
  scene.add(g); return g;
}
/* the forest (a room for development, with gravity): a box 160 x 90 x 160 m drawn as a place with a ground and a sky, all made here from code.
   The ground is a forest floor (moss, earth and litter in a canvas, a broader patchwork over the whole room, and the trees' shadows baked into it
   from the sun) with a thin grid in metres drawn in its shader (a faint line every 2 m, a firmer one every 10) that fades out with distance, and
   tufts of grass near the camera. A trunk is round to the eye but keeps to its square box (forest.js), with bark, roots at the corners, a pale
   band at every 10 m of height and a green top; a bough is a branch with a mossy back; over every trunk is a canopy of leaf masses that sways.
   The walls are a haze that thins to nothing toward the top, the ceiling is sky, and fog the colour of the horizon makes what is far paler.
   Low quality drops the canopy's smaller masses, the grass and the shadows */
const FOREST_HAZE = 0xcad9e2, FOREST_ZENITH = 0x5f93c9, SKY_LIGHT = new THREE.Color(0xc4daf0), FLOOR_LIGHT = new THREE.Color(0x56643a), FOREST_RING = 10, FOREST_SHADES = 64, FOREST_SUN = new THREE.Vector3(50, 110, -35).normalize(), SUN_STEEL = new THREE.Vector3(30, 80, 20);
const forestFog = new THREE.Fog(FOREST_HAZE, 22, 380); // a trunk 100 m off is a fifth haze, the far corner most of the way: depth, row after row
let forestRoom = null, forestOn = false, forestTrees = null, forestCanopy = null, forestShade = null, barkMat = null, leafMat = null, forestTufts = null, forestDetail = 2, canopyFull = 0, canopyLow = 0;
const forestU = { uShade: { value: null }, uTime: { value: 0 } }, shadeTex = [null, null]; // the ground's patchwork: [without shadows, with them]
const SHADE_PX = 256;
// the floor's patchwork over the whole room, lighter and darker, greener and browner: a multiplier the ground's shader reads by world position
function shadeCanvas() {
  const [c, x] = makeCanvas(SHADE_PX), r = mulberry(23); x.fillStyle = '#f0f0ea'; x.fillRect(0, 0, SHADE_PX, SHADE_PX);
  for (let i = 0; i < 70; i++) { const px = r() * SHADE_PX, py = r() * SHADE_PX, rad = 8 + r() * 28, g = x.createRadialGradient(px, py, 0, px, py, rad), v = r();
    g.addColorStop(0, v < 0.35 ? 'rgba(150,120,80,0.35)' : v < 0.7 ? 'rgba(90,120,60,0.3)' : 'rgba(255,255,220,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
  return [c, x];
}
const groundPx = (x, z) => [(x / (2 * H) + 0.5) * SHADE_PX, (0.5 - z / (2 * H)) * SHADE_PX], groundAt = (p, y) => { const t = (y + HY) / FOREST_SUN.y; return groundPx(p.x - FOREST_SUN.x * t, p.z - FOREST_SUN.z * t); };
// round a trunk's foot on the floor: a ring of deep moss, darker roots running out from it, and leaf litter in drifts beyond (all multipliers of the floor)
function trunkFloor(x, ax, ay, h, px, r) {
  const spot = (cx, cy, rad, rgb, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); };
  spot(ax, ay, (h + 3.2) * px, '70,112,46', 0.55); // moss
  x.lineCap = 'round'; for (let k = 0; k < 5; k++) { const a = r() * 6.283, l = (h + 2 + r() * 4) * px; x.strokeStyle = 'rgba(92,70,48,0.5)'; x.lineWidth = Math.max(1, 0.7 * px); x.beginPath(); x.moveTo(ax, ay); x.lineTo(ax + Math.cos(a) * l, ay + Math.sin(a) * l); x.stroke(); } // roots
  for (let k = 0; k < 4; k++) { const a = r() * 6.283, d = (h + 3 + r() * 6) * px; spot(ax + Math.cos(a) * d, ay + Math.sin(a) * d, (1.5 + r() * 2.5) * px, r() < 0.6 ? '176,128,72' : '140,104,64', 0.5); } // litter
}
function softSpot(x, px, py, rad, a) { const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(40,52,70,${a})`); g.addColorStop(0.6, `rgba(40,52,70,${a * 0.6})`); g.addColorStop(1, 'rgba(40,52,70,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
function buildForest() {
  const g = new THREE.Group(), T = 512, [c, x] = makeCanvas(T), r = mulberry(11), TILE = 16; // the floor: 16 m a tile
  x.fillStyle = '#7a9358'; x.fillRect(0, 0, T, T);
  const blob = (cx, cy, rad, col) => { for (const ox of [-T, 0, T]) for (const oy of [-T, 0, T]) { const gg = x.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, rad); gg.addColorStop(0, col); gg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gg; x.fillRect(cx + ox - rad, cy + oy - rad, rad * 2, rad * 2); } };
  for (let i = 0; i < 40; i++) { const v = r(); blob(r() * T, r() * T, 30 + r() * 70, v < 0.4 ? 'rgba(54,80,38,0.4)' : v < 0.7 ? 'rgba(128,104,70,0.4)' : 'rgba(170,190,110,0.35)'); }
  for (let i = 0; i < 4200; i++) { const v = r(), px = r() * T, py = r() * T; // blades of grass, bits of leaf and twig, a few pebbles
    if (v < 0.62) { x.strokeStyle = r() < 0.5 ? 'rgba(52,78,34,0.5)' : 'rgba(170,196,112,0.45)'; x.lineWidth = 1 + r(); x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 6, py - 4 - r() * 8); x.stroke(); }
    else if (v < 0.92) { x.fillStyle = r() < 0.5 ? 'rgba(150,112,60,0.55)' : 'rgba(110,84,52,0.5)'; x.fillRect(px, py, 2 + r() * 4, 1.5 + r() * 2.5); }
    else { x.fillStyle = 'rgba(170,166,150,0.6)'; x.beginPath(); x.arc(px, py, 1 + r() * 2.2, 0, 6.3); x.fill(); } }
  const floor = tex(c); floor.wrapS = floor.wrapT = THREE.RepeatWrapping; floor.anisotropy = 8; floor.repeat.set(H * 2 / TILE, H * 2 / TILE);
  shadeTex[0] = tex(shadeCanvas()[0]); forestU.uShade.value = shadeTex[0];
  const groundMat = new THREE.MeshBasicMaterial({ map: floor });
  // the grid is drawn by the ground's shader in world metres, one pixel wide at any range (fwidth), and gone by 70 m, where it would only shimmer
  groundMat.onBeforeCompile = sh => { sh.uniforms.uShade = forestU.uShade;
    sh.vertexShader = 'varying vec3 vGW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vGW;\nuniform sampler2D uShade;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  diffuseColor.rgb *= texture2D(uShade, vec2(vGW.x / ${(2 * H).toFixed(1)} + 0.5, 0.5 - vGW.z / ${(2 * H).toFixed(1)})).rgb;
  { float fade = 1.0 - smoothstep(16.0, 70.0, distance(vGW, cameraPosition));
    vec2 c2 = vGW.xz / 2.0, w2 = max(fwidth(c2), vec2(1e-4)), g2 = abs(fract(c2 - 0.5) - 0.5) / w2;
    vec2 c10 = vGW.xz / 10.0, w10 = max(fwidth(c10), vec2(1e-4)), g10 = abs(fract(c10 - 0.5) - 0.5) / w10;
    float l2 = (1.0 - min(min(g2.x, g2.y), 1.0)) * (1.0 - smoothstep(0.1, 0.35, max(w2.x, w2.y)));
    float l10 = 1.0 - min(min(g10.x, g10.y) / 1.4, 1.0);
    diffuseColor.rgb *= 1.0 - fade * max(0.1 * l2, 0.22 * l10); }`); };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(H * 2, H * 2), groundMat); ground.rotation.x = -Math.PI / 2; ground.position.y = -HY; g.add(ground);
  // the walls: the haze at the ground, nothing at the top, with the 10 m lines of the ground carried up them, faintly
  const [wc, wx] = makeCanvas(128); wx.fillStyle = '#fff'; wx.fillRect(0, 0, 128, 128); wx.fillStyle = '#b3c1c8'; wx.fillRect(0, 0, 128, 2); wx.fillRect(0, 0, 2, 128);
  const lines = tex(wc); lines.wrapS = lines.wrapT = THREE.RepeatWrapping; lines.anisotropy = 8;
  // (three rows: at the foot a band of far-off wood, the haze darkened toward blue-green, which gives the room a depth beyond its walls; the haze over it; nothing at the top)
  const pos = [], uv = [], col = [], idx = [], hz = new THREE.Color(FOREST_HAZE), wood = new THREE.Color(0x6f8c88), ROWS = [[-HY, wood, 0.95], [-HY + 34, hz, 0.7], [HY, hz, 0]];
  for (const a of [0, 2]) for (const sg of [-1, 1]) { const n = pos.length / 3;
    for (const [v, c, al] of ROWS) for (const u of [-H, H]) { const p = [0, v, 0]; p[a] = sg * H; p[2 - a] = u; pos.push(...p); uv.push(u / FOREST_RING, (v + HY) / FOREST_RING); col.push(c.r, c.g, c.b, al); }
    for (let j = 0; j < 2; j++) { const m = n + j * 2; if (a === 0 ? sg > 0 : sg < 0) idx.push(m, m + 1, m + 2, m + 2, m + 1, m + 3); else idx.push(m, m + 2, m + 1, m + 2, m + 3, m + 1); } } // seen from inside only: a camera outside the room looks straight in
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx);
  g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: lines, vertexColors: true, transparent: true, depthWrite: false })));
  // the sky: the haze at the horizon and below it, deeper blue overhead, and a warm glow round the sun. A mesh and not the scene's background, so it goes through the same tone mapping as the fog that fades into it
  const sky = new THREE.SphereGeometry(700, 24, 12), sp = sky.attributes.position, sc = [], lo = new THREE.Color(FOREST_HAZE), hi = new THREE.Color(FOREST_ZENITH), warm = new THREE.Color(0xfff3da), t = new THREE.Color(), d = V3();
  for (let i = 0; i < sp.count; i++) { d.fromBufferAttribute(sp, i).normalize(); const sd = Math.max(0, d.dot(FOREST_SUN)); t.copy(lo).lerp(hi, clamp(Math.pow(Math.max(0, d.y), 0.7) * 1.25, 0, 1)).lerp(warm, Math.min(1, Math.pow(sd, 6) * 0.6 + Math.pow(sd, 80) * 0.6)); sc.push(t.r, t.g, t.b); }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  g.add(new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
  treeMats();
  // grass: a tuft of five blades, dark at the root, drawn only near the camera (forestTick)
  const tp = [], tc = [], tr = mulberry(5);
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + tr(), lean = 0.12 + tr() * 0.15, hgt = 0.28 + tr() * 0.3, w = 0.035, cx = Math.cos(a), cz = Math.sin(a), px = -cz * w, pz = cx * w;
    tp.push(-px + cx * 0.04, 0, -pz + cz * 0.04, px + cx * 0.04, 0, pz + cz * 0.04, cx * lean, hgt, cz * lean); tc.push(0.2, 0.3, 0.13, 0.2, 0.3, 0.13, 0.42, 0.56, 0.25); }
  const tuft = new THREE.BufferGeometry(); tuft.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); tuft.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3));
  forestTufts = new THREE.InstancedMesh(tuft, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), TUFTS); forestTufts.count = 0; forestTufts.frustumCulled = false; g.add(forestTufts);
  forestShade = shadeDiscs(); g.add(forestShade);
  scene.add(g); return g;
}
// a round dark mark on the ground straight under every suit: how high you are, and where you would land
function shadeDiscs() { const disc = new THREE.CircleGeometry(1, 20); disc.rotateX(-Math.PI / 2); const m = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: 0x2c3524, transparent: true, opacity: 0.5, depthWrite: false }), FOREST_SHADES); m.count = 0; m.frustumCulled = false; return m; }
// bark and leaves, made once and shared by the forest and the wilds
function treeMats() {
  if (barkMat) return;
  // bark: 3 m round and 10 m up. Furrows that wander up it, lighter ridges, a few knots, and a pale band of lichen at the foot of every 10 m
  // the furrows are painted with depth (dark in the cut, a lit lip on one side, a soft shadow on the other), and drawn again into a height map (hc) that Medium and High light as bumps
  const BW = 256, BH = 512, bc = document.createElement('canvas'); bc.width = BW; bc.height = BH; const bx = bc.getContext('2d'), br = mulberry(31), [hc, hx] = (() => { const c = document.createElement('canvas'); c.width = BW; c.height = BH; return [c, c.getContext('2d')]; })();
  bx.fillStyle = '#7a5c42'; bx.fillRect(0, 0, BW, BH); hx.fillStyle = '#9a9a9a'; hx.fillRect(0, 0, BW, BH); hx.lineCap = bx.lineCap = 'round';
  for (let i = 0; i < 46; i++) { let px = br() * BW; const w = 2 + br() * 5, dark = br() < 0.6, pts = [[px, -10]];
    for (let y = 0; y <= BH + 10; y += 24) { px += (br() - 0.5) * 9; pts.push([px, y]); }
    const line = (x, dx, style, lw) => { x.strokeStyle = style; x.lineWidth = lw; x.beginPath(); pts.forEach(([a, b], k) => k ? x.lineTo(a + dx, b) : x.moveTo(a + dx, b)); x.stroke();
      const e = pts[pts.length - 1][0]; if (e < w * 3 || e > BW - w * 3 || pts[0][0] < w * 3 || pts[0][0] > BW - w * 3) for (const o of [-BW, BW]) { x.beginPath(); pts.forEach(([a, b], k) => k ? x.lineTo(a + dx + o, b) : x.moveTo(a + dx + o, b)); x.stroke(); } }; // (furrows that cross the seam carry on round it)
    if (dark) { line(bx, -w * 0.55, 'rgba(30,20,14,0.18)', w * 1.6); line(bx, 0, `rgba(36,24,16,${0.45 + br() * 0.3})`, w); line(bx, w * 0.6, 'rgba(196,164,122,0.32)', Math.max(1, w * 0.35)); line(hx, 0, 'rgba(20,20,20,0.85)', w * 1.2); line(hx, w * 0.7, 'rgba(230,230,230,0.5)', w * 0.5); }
    else { line(bx, 0, `rgba(176,146,110,${0.2 + br() * 0.2})`, w); line(hx, 0, 'rgba(210,210,210,0.6)', w); } }
  for (let i = 0; i < 900; i++) { bx.fillStyle = br() < 0.5 ? 'rgba(40,28,18,0.25)' : 'rgba(200,176,140,0.18)'; bx.fillRect(br() * BW, br() * BH, 1 + br() * 3, 2 + br() * 6); }
  for (let i = 0; i < 4; i++) { const px = 20 + br() * (BW - 40), py = 40 + br() * (BH - 100); bx.fillStyle = 'rgba(40,26,16,0.55)'; bx.beginPath(); bx.ellipse(px, py, 6 + br() * 5, 10 + br() * 8, 0, 0, 6.3); bx.fill(); bx.strokeStyle = 'rgba(170,140,104,0.4)'; bx.lineWidth = 2; bx.stroke(); }
  bx.fillStyle = 'rgba(196,204,170,0.75)'; bx.fillRect(0, BH - 9, BW, 9); bx.fillStyle = 'rgba(196,204,170,0.3)'; bx.fillRect(0, BH - 14, BW, 5);
  const bark = tex(bc); bark.wrapS = bark.wrapT = THREE.RepeatWrapping; bark.anisotropy = 8; barkMat = new THREE.MeshLambertMaterial({ map: bark, vertexColors: true });
  barkBump = new THREE.CanvasTexture(hc); barkBump.wrapS = barkBump.wrapT = THREE.RepeatWrapping; barkQuality();
  // leaves: faceted masses, darker underneath; they sway a little, as the whole mass and not leaf by leaf
  leafMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  leafMat.onBeforeCompile = sh => { sh.uniforms.uTime = forestU.uTime; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float sw = sin(uTime * 0.8 + position.x * 0.05 + position.z * 0.04) * 0.22; transformed.x += sw * (1.0 + 0.4 * sin(position.y)); transformed.z += sw * 0.6;'); };
}
// the trunks and boughs of this battle (they move with its seed) as one mesh, the canopy as another, and the shadows they cast baked into the ground
const _bn = V3();
function buildTrees(stars) {
  for (const m of [forestTrees, forestCanopy]) if (m) { forestRoom.remove(m); m.geometry.dispose(); }
  const r = mulberry(7 + stars.length), trunks = stars.filter(st => st.part === 'trunk');
  forestTrees = new THREE.Mesh(barkGeometry(trunks, stars.filter(st => st.part === 'bough' || st.part === 'log' || st.part === 'root'), r), barkMat); forestRoom.add(forestTrees);
  // the canopy's masses (forest.js): over the tops, clear of every face a rope can catch on (none over a felled trunk's stump)
  const { big, small } = canopyMasses(stars.filter(st => !st.felled).map(st => ({ x: st.c.x, y: st.c.y, z: st.c.z, hx: st.h.x, hy: st.h.y, hz: st.h.z, part: st.part, seed: st.i })), mulberry(8 + stars.length));
  const lg = canopyGeometry([...big, ...small], r);
  canopyFull = lg.attributes.position.count; canopyLow = big.length * ICO_N;
  forestCanopy = new THREE.Mesh(lg, leafMat); forestRoom.add(forestCanopy);
  // the shadows, baked: soft pools under the canopy and a long streak from every trunk, away from the sun, with a dark ring at every trunk's foot
  const [c, x] = shadeCanvas(), px = SHADE_PX / (2 * H);
  x.lineCap = 'round'; for (const st of trunks) { const [ax, ay] = groundPx(st.c.x, st.c.z), [bx, by] = groundAt(st.c, st.max.y);
    for (const [w, a] of [[9, 0.1], [5, 0.16]]) { x.strokeStyle = `rgba(40,52,70,${a})`; x.lineWidth = w * px; x.beginPath(); x.moveTo(ax, ay); x.lineTo(bx, by); x.stroke(); }
    softSpot(x, ax, ay, 4.5 * px, 0.35); trunkFloor(x, ax, ay, st.h.x, px, treeRand((st.i || 0) + 104729)); }
  for (const [cx, cy, cz, rx, , rz] of [...big, ...small]) { const [sx, sy] = groundAt(_bn.set(cx, cy, cz), cy); softSpot(x, sx, sy, Math.max(rx, rz) * 1.25 * px, 0.32); }
  if (shadeTex[1]) shadeTex[1].dispose(); shadeTex[1] = tex(c); forestQuality();
}
// the canopy: every mass a low-poly ball, dented, stretched, darker underneath, in the order given (the broad ones first, so Low can draw only them). r: the trees' random, carried on from barkGeometry
const ICO = new THREE.IcosahedronGeometry(1, 1), ICO_N = ICO.attributes.position.count, GREENS = [0x4d7a36, 0x5d8a3c, 0x3e6b32, 0x6a9443, 0x557f3a].map(h => new THREE.Color(h)), _lc = new THREE.Color();
function canopyGeometry(masses, r) {
  const ip = ICO.attributes.position, lp = [], lc = [];
  const dent = (x, y, z, s) => 1 + (DENT - 1) * Math.sin(x * 3.1 + s) * Math.sin(y * 2.7 + s * 1.3) * Math.sin(z * 2.3 + s * 0.7);
  for (const [cx, cy, cz, rx, ry, rz, , seed] of masses) { const rr = seed != null ? treeRand(seed) : r, s = rr() * 10; _lc.copy(GREENS[Math.floor(rr() * GREENS.length)]); // (a mass's own seed: felling one tree leaves the rest as they were)
    let f = 1, sun = 0, under = 0;
    for (let i = 0; i < ip.count; i++) { const x = ip.getX(i), y = ip.getY(i), z = ip.getZ(i), k = dent(x, y, z, s);
      if (i % 3 === 0) { const mx = (x + ip.getX(i + 1) + ip.getX(i + 2)) / 3, my = (y + ip.getY(i + 1) + ip.getY(i + 2)) / 3, mz = (z + ip.getZ(i + 1) + ip.getZ(i + 2)) / 3; // a facet at a time: its light and its own shade
        f = 0.86 + rr() * 0.26; sun = Math.max(0, mx * FOREST_SUN.x + my * FOREST_SUN.y + mz * FOREST_SUN.z); under = clamp(-my * 1.4, 0, 1); }
      const shade = (0.5 + 0.55 * clamp((y + 1) / 1.6, 0, 1)) * f; lp.push(cx + x * rx * k, cy + y * ry * k, cz + z * rz * k);
      lc.push(_lc.r * shade * (1 - 0.12 * under) + 0.1 * sun, _lc.g * shade + 0.07 * sun, _lc.b * shade * (1 + 0.25 * under)); } }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3)); lg.computeVertexNormals(); return lg;
}
// trunks, round to the eye on their square boxes, and boughs out of them, as one geometry. A bough runs along z (the forest's) or along x (the wilds' too); its trunk is looked for in `all`
function barkGeometry(trunks, boughs, r, all = trunks) {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  const vert = (x, y, z, nx, ny, nz, u, v, cr, cg, cb) => { pos.push(x, y, z); _bn.set(nx, ny, nz).normalize(); nor.push(_bn.x, _bn.y, _bn.z); uv.push(u, v); col.push(cr, cg, cb); return pos.length / 3 - 1; };
  const byS = new Map(); for (const t of all) for (const k of ['x', 'z']) { const key = k + Math.round(t.c[k]); if (!byS.has(key)) byS.set(key, []); byS.get(key).push(t); } // (a bough's trunk, found by the line it is on)
  const band = (base, rows, flip) => { for (let j = 0; j < rows - 1; j++) for (let k = 0; k < SIDES; k++) { const a = base + j * (SIDES + 1) + k, b = a + 1, c = a + SIDES + 1, d = c + 1; if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); } };
  for (const st of trunks) { const h = st.h.x, y0 = st.min.y, len = st.max.y - y0, tint = 0.86 + (st.i != null ? treeRand(st.i + 7919)() : r()) * 0.24, base = pos.length / 3, ups = [0, 0.35, 0.8, 1.4, 2.1, ROOTS, len]; // above the roots a trunk is straight: its taper is linear, so the top row is all it needs
    for (const up of ups) { const ao = up < 2.5 ? 0.62 + up * 0.15 : 1, tilt = up < ROOTS ? 0.5 * (1 - up / ROOTS) : 0;
      for (let k = 0; k <= SIDES; k++) { const a = k / SIDES * Math.PI * 2, rad = trunkRadius(a, h, up, up / len);
        vert(st.c.x + Math.cos(a) * rad, y0 + up, st.c.z + Math.sin(a) * rad, Math.cos(a), tilt, Math.sin(a), k / SIDES * 4, (y0 + up + HY) / FOREST_RING, tint * ao, tint * ao, tint * ao); } }
    band(base, ups.length);
    const top = st.max.y, mid = vert(st.c.x, top, st.c.z, 0, 1, 0, 0.5, 0.5, 0.62, 1.05, 0.5), ring = pos.length / 3; // the top: green, as every top you can stand on
    for (let k = 0; k <= SIDES; k++) { const a = k / SIDES * Math.PI * 2, rad = trunkRadius(a, h, len, 1); vert(st.c.x + Math.cos(a) * rad, top, st.c.z + Math.sin(a) * rad, 0, 1, 0, 0.5 + Math.cos(a) * 0.3, 0.5 + Math.sin(a) * 0.3, 0.62, 1.05, 0.5); }
    for (let k = 0; k < SIDES; k++) idx.push(mid, ring + k + 1, ring + k); }
  for (const st of boughs) { // a bough: a branch out of its trunk, a little thinner at its free end, mossy along its back. Built as if along z; one along x is the same turned a quarter round y
    const alongX = st.h.x > st.h.z, A = alongX ? 'x' : 'z', S = alongX ? 'z' : 'x';
    const near = [-1, 0, 1].flatMap(d => byS.get(S + (Math.round(st.c[S]) + d)) || []), tr = st.part !== 'bough' ? null : near.reduce((b, t) => Math.abs(t.c[S] - st.c[S]) < 0.5 && (!b || Math.abs(t.c[A] - st.c[A]) < Math.abs(b.c[A] - st.c[A])) ? t : b, null), out = tr ? Math.sign(st.c[A] - tr.c[A]) || 1 : 1;
    const z0 = out > 0 ? st.min[A] : st.max[A], z1 = out > 0 ? st.max[A] : st.min[A], h = st.h[S], base = pos.length / 3, rows = 2; // straight, with a linear taper: its two ends are all it needs
    // (lat, y, along) to the world, and a normal the same way: (x, y, z) -> (z, y, -x) is a turn, so the faces keep their winding
    const bv = alongX ? (lat, y, al, nl, ny, na, u, v, cr, cg, cb) => vert(al, y, st.c.z - lat, na, ny, -nl, u, v, cr, cg, cb) : (lat, y, al, nl, ny, na, u, v, cr, cg, cb) => vert(st.c.x + lat, y, al, nl, ny, na, u, v, cr, cg, cb);
    for (let j = 0; j < rows; j++) { const f = j / (rows - 1), z = z0 + (z1 - z0) * f;
      for (let k = 0; k <= SIDES; k++) { const a = k / SIDES * Math.PI * 2 * out, rad = trunkRadius(a, h, 10, f), ny = Math.sin(a), moss = ny > 0.55 ? (ny - 0.55) / 0.45 : 0;
        bv(Math.cos(a) * rad, st.c.y + Math.sin(a) * rad, z, Math.cos(a), Math.sin(a), 0, k / SIDES * 2.7, 0.15 + Math.abs(z - z0) / 12, 1.1 - moss * 0.45, 1.02 + moss * 0.03, 0.9 - moss * 0.35); } }
    band(base, rows, true);
    const mid = bv(0, st.c.y, z1, 0, 0, out, 0.5, 0.5, 1.1, 1.02, 0.9), ring = pos.length / 3;
    for (let k = 0; k <= SIDES; k++) { const a = k / SIDES * Math.PI * 2 * out, rad = trunkRadius(a, h, 10, 1); bv(Math.cos(a) * rad, st.c.y + Math.sin(a) * rad, z1, 0, 0, out, 0.5 + Math.cos(a) * 0.3, 0.5 + Math.sin(a) * 0.3, 1.1, 1.02, 0.9); }
    for (let k = 0; k < SIDES; k++) idx.push(mid, ring + k, ring + k + 1);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
  return geo;
}
// the bark's relief is lit at Medium and High; Low draws the painted bark alone (one texture read, as before)
let barkBump = null;
function barkQuality() { if (!barkMat) return; const want = GFX.level ? barkBump : null; if (barkMat.bumpMap !== want) { barkMat.bumpMap = want; barkMat.bumpScale = 2.5; barkMat.needsUpdate = true; } }
// what the quality level draws in the forest: Low has the broad leaf masses only, no grass and no shadows
function forestQuality() {
  barkQuality(); forestDetail = GFX.level; if (!forestRoom) return;
  if (forestCanopy) forestCanopy.geometry.setDrawRange(0, forestDetail ? canopyFull : canopyLow);
  forestU.uShade.value = forestDetail && shadeTex[1] ? shadeTex[1] : shadeTex[0]; tuftCell = null;
}
// every frame in the forest: the leaves' clock, and the grass round the camera, laid by a hash of the ground's cells so a tuft stays where it grew
const TUFTS = 900, TUFT_CELL = 1.4, TUFT_R = 22, _tm = new THREE.Matrix4(), _tuq = new THREE.Quaternion(), _tv = V3(), _ts = V3(), _ty = V3(0, 1, 0);
let tuftCell = null;
const cellHash = (i, j, k) => { const v = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
function forestTick() {
  forestU.uTime.value = performance.now() / 1000;
  const cx = camera.position.x, cz = camera.position.z, ci = Math.floor(cx / TUFT_CELL), cj = Math.floor(cz / TUFT_CELL), high = camera.position.y + HY > 30, key = forestDetail && !high ? ci * 100003 + cj : -1;
  if (key === tuftCell) return; tuftCell = key; let n = 0;
  if (key !== -1) { const R = Math.ceil(TUFT_R / TUFT_CELL);
    for (let i = ci - R; i <= ci + R && n < TUFTS; i++) for (let j = cj - R; j <= cj + R && n < TUFTS; j++) { if (cellHash(i, j, 0) > 0.42) continue;
      const x = (i + cellHash(i, j, 1)) * TUFT_CELL, z = (j + cellHash(i, j, 2)) * TUFT_CELL; if ((x - cx) ** 2 + (z - cz) ** 2 > TUFT_R * TUFT_R || Math.abs(x) > H - 0.5 || Math.abs(z) > H - 0.5) continue;
      if (starsNow.some(st => st.part === 'trunk' && Math.abs(x - st.c.x) < st.h.x + 0.3 && Math.abs(z - st.c.z) < st.h.z + 0.3)) continue;
      _tuq.setFromAxisAngle(_ty, cellHash(i, j, 3) * 6.283); const sc = 0.55 + cellHash(i, j, 4) * 0.6; _tm.compose(_tv.set(x, -HY, z), _tuq, _ts.set(sc, sc * (0.8 + cellHash(i, j, 5) * 0.6), sc)); forestTufts.setMatrixAt(n++, _tm); } }
  forestTufts.count = n; forestTufts.instanceMatrix.needsUpdate = true;
}
/* speed: thin lines streaming past you when you are fast (the forest only). Each is a point fixed in the world inside a box round the camera,
   wrapped as you move so there is always the same number, drawn as a short streak along your velocity and fading at its far end. None in
   the middle of the view, where you are looking, and none closer than 2 m */
const SPEED_N = 110, SPEED_B = 16, speedPos = new Float32Array(SPEED_N * 6), speedCol = new Float32Array(SPEED_N * 8), speedSeed = Float32Array.from({ length: SPEED_N * 3 }, () => Math.random() * SPEED_B * 2);
const speedGeo = new THREE.BufferGeometry(); speedGeo.setAttribute('position', new THREE.BufferAttribute(speedPos, 3).setUsage(THREE.DynamicDrawUsage)); speedGeo.setAttribute('color', new THREE.BufferAttribute(speedCol, 4).setUsage(THREE.DynamicDrawUsage));
const speedLines = new THREE.LineSegments(speedGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false })); speedLines.frustumCulled = false; speedLines.visible = false; scene.add(speedLines);
const _sp = V3(), _sf = V3(), _sd = V3(), _so = V3();
// vel: your velocity, or null for none; k: how strong, 0 to 1 (forest.js speedFeel)
export function speedFx(vel, k) {
  if (!vel || !(forestOn || wildsOn || cityOn) || k <= 0.01) { speedLines.visible = false; return; }
  camera.getWorldPosition(_sp); camera.getWorldDirection(_sf); const v = vel.length(), tail = Math.min(5, v * 0.11); _sd.copy(vel).multiplyScalar(1 / v);
  for (let i = 0; i < SPEED_N; i++) { const o = i * 6, q = i * 8;
    for (let a = 0; a < 3; a++) { const w = 2 * SPEED_B, c = _sp.getComponent(a), m = ((speedSeed[i * 3 + a] - c) % w + w) % w; _so.setComponent(a, m - SPEED_B); }
    const d = _so.length(), ahead = _so.dot(_sf) / Math.max(d, 1e-3), a = d < 2 || ahead > 0.93 || _sp.y + _so.y < -HY ? 0 : k * 0.7 * (1 - d / (SPEED_B * 1.4)) * Math.min(1, (0.93 - ahead) * 4);
    speedPos[o] = _sp.x + _so.x; speedPos[o + 1] = _sp.y + _so.y; speedPos[o + 2] = _sp.z + _so.z; speedPos[o + 3] = speedPos[o] + _sd.x * tail; speedPos[o + 4] = speedPos[o + 1] + _sd.y * tail; speedPos[o + 5] = speedPos[o + 2] + _sd.z * tail;
    speedCol[q] = speedCol[q + 1] = speedCol[q + 2] = 1; speedCol[q + 3] = Math.max(0, a); speedCol[q + 4] = speedCol[q + 5] = speedCol[q + 6] = 1; speedCol[q + 7] = 0; }
  speedGeo.attributes.position.needsUpdate = speedGeo.attributes.color.needsUpdate = true; speedLines.visible = true;
}
const _shadeM = new THREE.Matrix4(), _shadeQ = new THREE.Quaternion(), _shadeP = V3(), _shadeS = V3();
// the giants: figures built from code that walk, turn, reach and fall as the rules say (giantfig.js). Made when a battle's boxes are, posed every frame (renderGiants)
let giantFigs = null, giantRoom = null;
function buildGiants(giants, room = forestRoom) { dropFigures(giantFigs); giantFigs = null; giantRoom = room; if (giants && giants.length) { giantFigs = makeFigures(giants, room); setFigureDetail(giantFigs, GFX.level); } }
export const giantEvent = e => figureEvent(giantFigs, e); // a wind-up, a scream, a lunge, a leap: a moment the giant's figure plays
/* trees the giants fell (src/sim/giants.js fellTree, world.felled): the trees round the trunk built again (a stump, then the log it lands as, its boughs gone), and the trunk drawn
   falling, over its foot, slowly and then fast, until it lands */
let fellWorld = null, fellSeen = 0, landSeen = 0; const fallers = [], landDrawn = new WeakSet();
function rebuildTreesAt(world, x, z) {
  if (forestOn) { buildTrees(world.stars); return; }
  if (!wildsOn) return; const ch = wildsChunks.find(c => x >= c.x0 && x < c.x0 + WILDS_CHUNK && z >= c.z0 && z < c.z0 + WILDS_CHUNK); if (!ch) return;
  for (const m of [ch.bark, ch.leaf]) if (m) { wildsRoom.remove(m); m.geometry.dispose(); ch.meshes.splice(ch.meshes.indexOf(m), 1); } ch.bark = ch.leaf = null;
  const inC = s => s.c.x >= ch.x0 && s.c.x < ch.x0 + WILDS_CHUNK && s.c.z >= ch.z0 && s.c.z < ch.z0 + WILDS_CHUNK, all = world.stars.filter(s => s.part === 'trunk');
  const trunks = world.stars.filter(s => s.part === 'trunk' && inC(s)), boughs = world.stars.filter(s => (s.part === 'bough' || s.part === 'log' || s.part === 'root') && inC(s)), r = mulberry(7 + world.stars.length);
  if (trunks.length || boughs.length) { ch.bark = new THREE.Mesh(barkGeometry(trunks, boughs, r, all), barkMat); ch.meshes.push(ch.bark); wildsRoom.add(ch.bark); }
  const trees = world.stars.filter(s => (s.part === 'trunk' || s.part === 'bough') && !s.felled && Math.abs(s.c.x - x) < WILDS_CHUNK * 1.5 && Math.abs(s.c.z - z) < WILDS_CHUNK * 1.5);
  const { big, small } = canopyMasses(trees.map(st => ({ x: st.c.x, y: st.c.y, z: st.c.z, hx: st.h.x, hy: st.h.y, hz: st.h.z, part: st.part, seed: st.i })), mulberry(8 + world.stars.length)), inM = m => inC({ c: { x: m[0], z: m[2] } });
  const B = big.filter(inM), S = small.filter(inM); if (B.length || S.length) { const lg = canopyGeometry([...B, ...S], r); ch.leaf = new THREE.Mesh(lg, leafMat); ch.full = lg.attributes.position.count; ch.low = B.length * ICO_N; ch.meshes.push(ch.leaf); wildsRoom.add(ch.leaf); }
}
function fellTick(world) {
  const f = world.felled || [], room = forestOn ? forestRoom : wildsOn ? wildsRoom : null;
  if (fellWorld !== world || !room) { for (const F of fallers.splice(0)) { F.mesh.parent && F.mesh.parent.remove(F.mesh); F.mesh.geometry.dispose(); } fellWorld = world; fellSeen = 0; landSeen = 0; if (!room) return; }
  const landed = f.reduce((n, r) => n + (r.landed ? 1 : 0), 0);
  if (f.length !== fellSeen || landed !== landSeen) {
    for (let i = fellSeen; i < f.length; i++) { const rec = f[i], h = rec.th / 2, st = { c: V3(0, rec.h / 2, 0), h: V3(h, rec.h / 2, h), min: V3(-h, 0, -h), max: V3(h, rec.h, h) }; // (the trunk as it stood, round its own foot)
      const mesh = new THREE.Mesh(barkGeometry([st], [], mulberry(rec.star)), barkMat); mesh.position.set(rec.x, rec.y0, rec.z); room.add(mesh); fallers.push({ rec, mesh }); }
    // only the trees that changed: one that started to fall, or one that has just landed. The forest is one mesh, built once for all of them; the wilds a chunk each, once
    const changed = f.filter((rec, i) => i >= fellSeen || (rec.landed && !landDrawn.has(rec))); for (const rec of f) if (rec.landed) landDrawn.add(rec); // (kept here, not written on the rules' records)
    if (forestOn) { if (changed.length) rebuildTreesAt(world, changed[0].x, changed[0].z); } else { const seen = new Set(); for (const rec of changed) { const key = Math.floor(rec.x / WILDS_CHUNK) + ',' + Math.floor(rec.z / WILDS_CHUNK); if (!seen.has(key)) { seen.add(key); rebuildTreesAt(world, rec.x, rec.z); } } }
    fellSeen = f.length; landSeen = landed;
  }
  for (let i = fallers.length - 1; i >= 0; i--) { const { rec, mesh } = fallers[i];
    if (rec.landed) { room.remove(mesh); mesh.geometry.dispose(); fallers.splice(i, 1); continue; }
    const u = clamp((world.time - rec.t0) / rec.T, 0, 1), th = Math.PI / 2 * u * u; mesh.rotation.set(rec.dir[1] * th, 0, -rec.dir[0] * th); }
}
/* boxes a sandbox op changed (src/sim/sandbox.js: taken out, put in, the ground dug; world.edits): the wilds' chunks they touch built again, each with the chunks a column round it
   (a pit's walls are the sides of the ground beside it, drawn by the chunk they stand in); in every other room its trees (the forest), its stars, the Sphere's and the Deep's included, and the Hull's
   ship all again, a star taken out drawn as nothing, and a box the room's own drawing has no place for (the Lab, the forest's rocks) as a plain block. A world no op changed draws as it always did.
   The same for a room's world a server plug-in reshaped (net/protocol.js `ed`: a mirror's world.edits) */
let editWorld = null, editSeen = 0;
function rebuildChunks(world, keys) {
  const stars = world.stars, { chunks } = wildsParts(stars, keys), allTrunks = stars.filter(s => s.part === 'trunk'), r = mulberry(7 + stars.length);
  for (const k of [...keys].sort((a, b) => a - b)) { const C = chunks[k], old = wildsChunks[k]; if (!old) continue;
    for (const m of old.meshes) { wildsRoom.remove(m); m.geometry.dispose(); }
    const x0 = old.x0, z0 = old.z0, inC = m => m[0] >= x0 && m[0] < x0 + WILDS_CHUNK && m[2] >= z0 && m[2] < z0 + WILDS_CHUNK, mx = x0 + WILDS_CHUNK / 2, mz = z0 + WILDS_CHUNK / 2; // (the canopy over the trees round it, as rebuildTreesAt lays it)
    const trees = stars.filter(s => (s.part === 'trunk' || s.part === 'bough') && !s.felled && Math.abs(s.c.x - mx) < WILDS_CHUNK * 1.5 && Math.abs(s.c.z - mz) < WILDS_CHUNK * 1.5);
    const { big, small } = canopyMasses(trees.map(st => ({ x: st.c.x, y: st.c.y, z: st.c.z, hx: st.h.x, hy: st.h.y, hz: st.h.z, part: st.part, seed: st.i })), mulberry(8 + stars.length)); C.big = big.filter(inC); C.small = small.filter(inC);
    wildsChunks[k] = chunkMeshes(C, r, allTrunks); }
}
export function renderEdits(world) {
  const e = (world && world.edits) || [];
  if (editWorld !== world) { editWorld = world; editSeen = 0; editMesh.count = 0; editMesh.visible = false; } // (a new world: what it was given before its first frame, a room's newcomer's mirror, drawn now)
  if (e.length === editSeen) return; const fresh = e.slice(editSeen); editSeen = e.length;
  if (wildsOn) { const half = WILDS_N * WILDS_CHUNK / 2, ci = v => clamp(Math.floor((v + half) / WILDS_CHUNK), 0, WILDS_N - 1), keys = new Set(), m = 4;
    for (const r of fresh) for (let j = ci(r.z0 - m); j <= ci(r.z1 + m); j++) for (let i = ci(r.x0 - m); i <= ci(r.x1 + m); i++) keys.add(j * WILDS_N + i);
    rebuildChunks(world, keys); return; }
  if (forestOn) buildTrees(world.stars);
  if (!forestOn && !labOn) { // the room's own stars again, each one taken out drawn as nothing (the Hull's ship built again from the pieces still there)
    const all = world.stars; if (hullOn) setHull(all.filter(s => s.part !== 'gone'));
    const stars = octaOnly(all), { octa, parts, of } = starHalves(stars), n = [0, 0], mt = new THREE.Matrix4();
    for (const s of stars) { const k = of(s); if (n[k] >= MAX_STARS) continue; mt.compose(s.c, _eq, s.part === 'gone' ? _e0 : octa ? _es.set(s.s || 0, s.s || 0, s.s || 0) : _es.copy(s.h).multiplyScalar(2)); parts[k].setMatrixAt(n[k]++, mt); }
    parts.forEach((p, k) => { p.count = n[k]; p.instanceMatrix.needsUpdate = true; }); tintStars(); }
  // the boxes the room's own drawing leaves out (one put in: in the forest and the Lab a box that is not a tree, in a room of boxes one past what it holds, in a glass-ball room any box), drawn as plain blocks
  const left = forestOn ? s => !TREE_PARTS[s.part] : labOn ? () => true : hullOn || starHalves(world.stars).octa ? s => !s.s && s.part == null : (s, i) => i >= MAX_STARS;
  editMesh.material = forestOn || labOn ? editRock : starMesh.material; const mt = new THREE.Matrix4(); let k = 0;
  world.stars.forEach((s, i) => { if (k >= EDIT_MAX || s.part === 'gone' || s.part === 'giant' || !left(s, i)) return; mt.compose(s.c, _eq, _es.copy(s.h).multiplyScalar(2)); editMesh.setMatrixAt(k++, mt); });
  editMesh.count = k; editMesh.visible = k > 0; editMesh.instanceMatrix.needsUpdate = true;
}
const TREE_PARTS = { trunk: 1, bough: 1, log: 1, root: 1 }, EDIT_MAX = 1024, _eq = new THREE.Quaternion(), _e0 = new THREE.Vector3(0, 0, 0), _es = new THREE.Vector3();
const editRock = new THREE.MeshStandardMaterial({ color: 0x7d7468, roughness: 0.95, metalness: 0 }), editMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), editRock, EDIT_MAX);
editMesh.count = 0; editMesh.visible = false; editMesh.frustumCulled = false; scene.add(editMesh);
export function renderGiants(world, me, dt) { fellTick(world); if (giantFigs && giantFigs[0] && world.giants && giantFigs[0].g === world.giants[0]) poseFigures(giantFigs, world, camera, me, dt, wildsOn ? wildsFar || WILDS_FOG[GFX.level] : Infinity); }
function forestShades(list, mesh = forestShade) {
  let n = 0; for (const s of list) { if (s.dormant || n >= FOREST_SHADES) continue; const p = s.rpos || s.pos, k = 0.45 + clamp((p.y + HY) / 60, 0, 1) * 0.9; _shadeM.compose(_shadeP.set(p.x, -HY + 0.04, p.z), _shadeQ, _shadeS.set(k, 1, k)); mesh.setMatrixAt(n++, _shadeM); }
  mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
}
/* the wilds (a room for development, with gravity, src/sim/wilds.js): a kilometre of blocks, drawn blocky on purpose. Every box but the trees and the giants is
   faces cut from one small atlas of 16-pixel tiles, one tile to a 4 m block, sharp up close (nearest) and smooth far off (mipmaps, read with textureGrad so a
   tile that repeats has no seam), with each face's light baked into its colour: grass and dirt for the ground, gravel under clear water in the rivers, stone and a
   flagstone walk on the town wall, plaster or timber houses with windows and doors, tiled roofs in a few colours, plank bridges, stone towers. The trees are the
   forest's, round trunks and leaf masses. All of it is cut into chunks 125 m square (a mesh each for blocks, bark and leaves), and a chunk past the fog is not
   drawn; the fog is nearer at Low. The sky and the fog are the forest's, the sky following the camera */
let WILDS_CHUNK = 125; const WILDS_N = 8, WILDS_FOG = [340, 450, 450], ATLAS = [8, 2], CELL = 32, TPX = 16, WATER_Y = 5.5; // WATER_Y: the water's surface over a river's bed
const wildsFog = new THREE.Fog(FOREST_HAZE, 60, 450);
let wildsRoom = null, wildsOn = false, wildsSky = null, wildsChunks = [], wildsShade = null, wildsBlockMat = null, wildsWaterMat = null, wildsFar = 0;
const TILE = { grass: 0, grassSide: 1, dirt: 2, bed: 3, stone: 4, walk: 5, plasterWin: 6, plaster: 7, plasterDoor: 8, timberWin: 9, timber: 10, timberDoor: 11, roof: 12, plank: 13, tower: 14, towerSlit: 15 };
// the atlas: each 16-pixel tile in a 32-pixel cell, repeated round itself so the mipmaps of one tile never take colour from the next
function wildsAtlas() {
  const c = document.createElement('canvas'); c.width = ATLAS[0] * CELL; c.height = ATLAS[1] * CELL; const x = c.getContext('2d'), r = mulberry(41);
  const tc = document.createElement('canvas'); tc.width = tc.height = TPX; const t = tc.getContext('2d');
  const px = (i, j, [cr, cg, cb], k = 0) => { const v = 1 + (r() - 0.5) * k; t.fillStyle = `rgb(${Math.min(255, cr * v) | 0},${Math.min(255, cg * v) | 0},${Math.min(255, cb * v) | 0})`; t.fillRect(i, j, 1, 1); };
  const fill = (rgb, k) => { for (let j = 0; j < TPX; j++) for (let i = 0; i < TPX; i++) px(i, j, rgb, k); }, rect = (i0, j0, i1, j1, rgb, k = 0) => { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) px(i, j, rgb, k); };
  const GRASS = [104, 152, 62], DIRT = [134, 96, 62], PLASTER = [238, 232, 216], BEAM = [96, 64, 40], STONE = [156, 152, 142], MORTAR = [96, 94, 88];
  const dirt = () => { fill(DIRT, 0.2); for (let k = 0; k < 14; k++) px(r() * TPX | 0, r() * TPX | 0, r() < 0.5 ? [104, 72, 46] : [168, 130, 92]); };
  const bricks = (base, mortar, h = 4, w = 8) => { fill(mortar, 0.1); for (let j = 0; j < TPX; j += h) { const off = (j / h) % 2 ? w / 2 : 0; for (let i = -w; i < TPX; i += w) { const v = 0.85 + r() * 0.3; rect(Math.max(0, i + off), j, Math.min(TPX - 1, i + off + w - 2), j + h - 2, base.map(q => q * v), 0.08); } } };
  const windowAt = () => { rect(5, 3, 10, 11, [88, 60, 40]); rect(6, 4, 9, 10, [72, 104, 132], 0.12); rect(6, 7, 9, 7, [88, 60, 40]); rect(7, 4, 7, 10, [88, 60, 40]); px(7, 5, [150, 186, 210]); px(6, 4, [150, 186, 210]); rect(4, 12, 11, 12, [124, 92, 62]); };
  const doorAt = () => { rect(5, 5, 10, 15, [92, 60, 36]); rect(6, 6, 9, 15, [128, 86, 50], 0.1); rect(7, 6, 7, 15, [100, 66, 40]); px(9, 11, [210, 180, 90]); rect(5, 4, 10, 4, [76, 52, 34]); };
  const timber = () => { fill(PLASTER, 0.05); rect(0, 0, 15, 0, BEAM, 0.1); rect(0, 15, 15, 15, BEAM, 0.1); rect(0, 0, 0, 15, BEAM, 0.1); rect(15, 0, 15, 15, BEAM, 0.1); };
  const paint = [
    () => { fill(GRASS, 0.22); for (let k = 0; k < 22; k++) px(r() * TPX | 0, r() * TPX | 0, r() < 0.6 ? [78, 122, 46] : [150, 190, 86]); }, // grass
    () => { dirt(); for (let i = 0; i < TPX; i++) { const d = 2 + (r() < 0.5 ? 1 : 0) + (r() < 0.25 ? 1 : 0); for (let j = 0; j < d; j++) px(i, j, j === d - 1 ? [86, 128, 50] : GRASS, 0.2); } }, // grass over dirt
    dirt,
    () => { fill([126, 120, 104], 0.3); for (let k = 0; k < 24; k++) px(r() * TPX | 0, r() * TPX | 0, r() < 0.5 ? [92, 90, 80] : [176, 170, 150]); }, // a river's gravel
    () => bricks(STONE, MORTAR), // the wall's stone
    () => { fill([110, 106, 98], 0.05); for (const [i0, j0, i1, j1] of [[0, 0, 6, 6], [8, 0, 15, 4], [8, 6, 15, 15], [0, 8, 6, 15]]) rect(i0, j0, i1, j1, [176, 170, 156].map(q => q * (0.9 + r() * 0.15)), 0.1); }, // flagstones, the walk on top of the wall
    () => { fill(PLASTER, 0.05); windowAt(); }, () => { fill(PLASTER, 0.05); for (let k = 0; k < 6; k++) px(r() * TPX | 0, r() * TPX | 0, [214, 206, 188]); }, () => { fill(PLASTER, 0.05); doorAt(); },
    () => { timber(); windowAt(); }, () => { timber(); for (let k = 0; k < 15; k++) { px(k, k, BEAM); px(k + 1, k, BEAM); } }, () => { timber(); doorAt(); },
    () => { fill([204, 112, 76], 0.1); for (let j = 0; j < TPX; j += 4) { rect(0, j + 3, 15, j + 3, [146, 70, 48], 0.1); for (let i = (j / 4) % 2 ? 2 : 0; i < TPX; i += 4) rect(i, j, i, j + 2, [170, 88, 60]); } }, // roof tiles
    () => { for (let j = 0; j < TPX; j += 4) { const v = 0.85 + r() * 0.3; rect(0, j, 15, j + 2, [156, 116, 72].map(q => q * v), 0.12); rect(0, j + 3, 15, j + 3, [92, 64, 40]); px((j * 3) % 13 + 1, j + 1, [70, 60, 50]); } }, // planks
    () => bricks([132, 128, 120], [80, 78, 74]), () => { bricks([132, 128, 120], [80, 78, 74]); rect(7, 2, 8, 12, [30, 30, 34]); }, // a tower's stone, and with an arrow slit
  ];
  paint.forEach((p, k) => { t.clearRect(0, 0, TPX, TPX); p(); const cx = (k % ATLAS[0]) * CELL, cy = Math.floor(k / ATLAS[0]) * CELL; x.save(); x.beginPath(); x.rect(cx, cy, CELL, CELL); x.clip();
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) x.drawImage(tc, cx + 8 + dx * TPX, cy + 8 + dy * TPX); x.restore(); });
  const a = tex(c); a.flipY = false; a.magFilter = THREE.NearestFilter; a.minFilter = THREE.LinearMipmapLinearFilter; a.anisotropy = 4; return a;
}
// the room: the materials, the sky, the marks under the suits. The boxes come with each battle (buildWilds)
function buildWildsRoom() {
  const g = new THREE.Group(); treeMats();
  wildsBlockMat = new THREE.MeshBasicMaterial({ map: wildsAtlas(), vertexColors: true });
  const AW = (ATLAS[0] * CELL).toFixed(1), AH = (ATLAS[1] * CELL).toFixed(1);
  wildsBlockMat.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec2 cell;\nvarying vec2 vCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vCell = cell;');
    sh.fragmentShader = 'varying vec2 vCell;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
  { vec2 at = vec2(${AW}, ${AH}), sz = vec2(${TPX}.0) / at, auv = (vCell * ${CELL}.0 + 8.0) / at + fract(vMapUv) * sz;
    vec2 gx = dFdx(vMapUv) * sz, gy = dFdy(vMapUv) * sz; float L = max(length(gx * at), length(gy * at)); if (L > 8.0) { gx *= 8.0 / L; gy *= 8.0 / L; } // (past the eighth mip a tile's border is used up)
    diffuseColor *= textureGrad(map, auv, gx, gy); }`); };
  wildsWaterMat = new THREE.MeshBasicMaterial({ color: 0x5b97b8, transparent: true, opacity: 0.72, depthWrite: false });
  // the sky: as the forest's, round the camera wherever it is, behind everything
  const sky = new THREE.SphereGeometry(300, 24, 12), sp = sky.attributes.position, sc = [], lo = new THREE.Color(FOREST_HAZE), hi = new THREE.Color(FOREST_ZENITH), warm = new THREE.Color(0xfff3da), tc = new THREE.Color(), d = V3();
  for (let i = 0; i < sp.count; i++) { d.fromBufferAttribute(sp, i).normalize(); const sd = Math.max(0, d.dot(FOREST_SUN)); tc.copy(lo).lerp(hi, clamp(Math.pow(Math.max(0, d.y), 0.7) * 1.25, 0, 1)).lerp(warm, Math.min(1, Math.pow(sd, 6) * 0.6 + Math.pow(sd, 80) * 0.6)); sc.push(tc.r, tc.g, tc.b); }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
  wildsSky = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false, depthTest: false })); wildsSky.renderOrder = -10; wildsSky.frustumCulled = false; g.add(wildsSky);
  wildsShade = shadeDiscs(); g.add(wildsShade);
  scene.add(g); return g;
}
const hash3 = (x, z, k) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };
const PLASTERS = [[1, 0.97, 0.9], [1, 0.88, 0.68], [1, 0.86, 0.8], [0.88, 0.92, 0.96], [1, 1, 1]], ROOFS = [[1, 0.96, 0.95], [0.8, 0.66, 0.58], [0.56, 0.62, 0.72], [0.9, 0.72, 0.68]];
// the light on a face, by the way it faces (the sun is high, to +x and -z): baked into its colour
const FACE = { py: 1, px: 0.86, nx: 0.62, pz: 0.7, nz: 0.8, ny: 0.5 }, UT = [[0, 0.999], [0.999, 0.999], [0.999, 0], [0, 0]]; // UT: one whole tile on a quad (short of 1, where fract would wrap)
// this battle's boxes, cut into chunks: the faces of each chunk's blocks, and its trunks and boughs, from every box; only: the chunks (their numbers, j * WILDS_N + i) to fill, null for all.
// The water's sheets come with all of them
function wildsParts(stars, only = null) {
  const half = WILDS_N * WILDS_CHUNK / 2, ci = v => clamp(Math.floor((v + half) / WILDS_CHUNK), 0, WILDS_N - 1);
  const chunks = Array.from({ length: WILDS_N * WILDS_N }, (_, k) => ({ i: k % WILDS_N, j: Math.floor(k / WILDS_N), b: { pos: [], uv: [], cell: [], col: [], idx: [] }, trunks: [], boughs: [], big: [], small: [] }));
  const at = (x, z) => chunks[ci(z) * WILDS_N + ci(x)];
  const ground = (x, z) => Math.abs(x) > half || Math.abs(z) > half ? -HY : groundOf(x, z);
  let groundOf = () => -HY; { const gs = stars.filter(s => s.part === 'ground' || s.part === 'bed'), cells = new Map(); // the top of the ground at a point, from the boxes (a column per 4 m)
    for (const s of gs) for (let x = s.min.x + 2; x < s.max.x; x += 4) for (let z = s.min.z + 2; z < s.max.z; z += 4) cells.set(Math.floor(x / 4) * 4096 + Math.floor(z / 4), s.max.y);
    groundOf = (x, z) => cells.get(Math.floor(x / 4) * 4096 + Math.floor(z / 4)) ?? -HY; }
  // a quad: four corners counter-clockwise seen from outside, their uv (in tiles), the tile, the colour
  const quad = (B, ps, uvs, tile, cr, cg, cb) => { const n = B.pos.length / 3; for (let k = 0; k < 4; k++) { B.pos.push(...ps[k]); B.uv.push(...uvs[k]); B.cell.push(tile % ATLAS[0], Math.floor(tile / ATLAS[0])); B.col.push(cr, cg, cb); } B.idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  // one face of a box, world-anchored tiles (a block is 4 m): f is py, ny, px, nx, pz or nz; the rectangle is x0..x1, y0..y1, z0..z1; tile and tint
  const face = (B, f, x0, x1, y0, y1, z0, z1, tile, tint) => { const s = FACE[f], cr = tint[0] * s, cg = tint[1] * s, cb = tint[2] * s, q = v => v / 4;
    if (f === 'py') quad(B, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [[q(x0), q(z1)], [q(x1), q(z1)], [q(x1), q(z0)], [q(x0), q(z0)]], tile, cr, cg, cb);
    else if (f === 'ny') quad(B, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [[q(x0), q(z0)], [q(x1), q(z0)], [q(x1), q(z1)], [q(x0), q(z1)]], tile, cr, cg, cb);
    else if (f === 'px') quad(B, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [[q(-z1), q(-y0)], [q(-z0), q(-y0)], [q(-z0), q(-y1)], [q(-z1), q(-y1)]], tile, cr, cg, cb);
    else if (f === 'nx') quad(B, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [[q(z0), q(-y0)], [q(z1), q(-y0)], [q(z1), q(-y1)], [q(z0), q(-y1)]], tile, cr, cg, cb);
    else if (f === 'pz') quad(B, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[q(x0), q(-y0)], [q(x1), q(-y0)], [q(x1), q(-y1)], [q(x0), q(-y1)]], tile, cr, cg, cb);
    else quad(B, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [[q(-x1), q(-y0)], [q(-x0), q(-y0)], [q(-x0), q(-y1)], [q(-x1), q(-y1)]], tile, cr, cg, cb); };
  const sides = ['px', 'nx', 'pz', 'nz'], WHITE3 = [1, 1, 1];
  const box = (B, s, tile, tint, top = tile, bottom = true) => { const { x: x0, y: y0, z: z0 } = s.min, { x: x1, y: y1, z: z1 } = s.max; face(B, 'py', x0, x1, y0, y1, z0, z1, top, tint); if (bottom) face(B, 'ny', x0, x1, y0, y1, z0, z1, tile, tint); for (const f of sides) face(B, f, x0, x1, y0, y1, z0, z1, tile, tint); };
  const towerAt = new Set(stars.filter(s => s.part === 'tower').map(s => `${s.c.x},${s.c.z}`)), water = [];
  for (const s of stars) {
    const p = s.part, { x: x0, y: y0, z: z0 } = s.min, { x: x1, y: y1, z: z1 } = s.max;
    if (p === 'ground' || p === 'bed') { // cut at the chunks' edges; a side is drawn only where the ground beside it is lower, from there up: the top block's side grassed, the rest dirt
      for (let j = ci(z0); j <= ci(z1 - 1e-6); j++) for (let i = ci(x0); i <= ci(x1 - 1e-6); i++) { if (only && !only.has(j * WILDS_N + i)) continue; const B = chunks[j * WILDS_N + i].b, cx0 = Math.max(x0, -half + i * WILDS_CHUNK), cx1 = Math.min(x1, -half + (i + 1) * WILDS_CHUNK), cz0 = Math.max(z0, -half + j * WILDS_CHUNK), cz1 = Math.min(z1, -half + (j + 1) * WILDS_CHUNK);
        face(B, 'py', cx0, cx1, y0, y1, cz0, cz1, p === 'bed' ? TILE.bed : TILE.grass, WHITE3);
        if (p === 'bed') { if (i === ci(x0 + 1e-6) && j === ci(z0 + 1e-6)) water.push([x0, x1, z0, z1, y1 + WATER_Y]); continue; }
        for (const f of sides) { const onX = f === 'px' || f === 'nx', at0 = f === 'px' ? x1 : f === 'nx' ? x0 : f === 'pz' ? z1 : z0;
          if (onX ? ci(at0 - (f === 'px' ? 1e-6 : -1e-6)) !== i : ci(at0 - (f === 'pz' ? 1e-6 : -1e-6)) !== j) continue; // the side is drawn by the chunk it stands in
          const a0 = onX ? cz0 : cx0, a1 = onX ? cz1 : cx1, out = f[0] === 'p' ? 2 : -2; let low = y1;
          for (let a = a0 + 2; a < a1; a += 4) low = Math.min(low, onX ? ground(at0 + out, a) : ground(a, at0 + out));
          if (low >= y1 - 0.01) continue; const g0 = Math.max(low, y1 - 4);
          if (onX) { face(B, f, x0, x1, g0, y1, cz0, cz1, TILE.grassSide, WHITE3); if (low < g0) face(B, f, x0, x1, low, g0, cz0, cz1, TILE.dirt, WHITE3); }
          else { face(B, f, cx0, cx1, g0, y1, z0, z1, TILE.grassSide, WHITE3); if (low < g0) face(B, f, cx0, cx1, low, g0, z0, z1, TILE.dirt, WHITE3); } } }
      continue; }
    const C = at(s.c.x, s.c.z); if (only && !only.has(C.j * WILDS_N + C.i)) continue;
    if (p === 'trunk') { C.trunks.push(s); continue; } if (p === 'bough' || p === 'log' || p === 'root') { C.boughs.push(s); continue; } if (p === 'giant' || p === 'gone') continue;
    const B = C.b, hx = hash3(s.c.x, s.c.z, 1), tint = PLASTERS[Math.floor(hash3(s.c.x, s.c.z, 2) * PLASTERS.length)];
    if (p === 'wall') box(B, s, TILE.stone, WHITE3, TILE.walk);
    else if (p === 'tower') { box(B, s, TILE.tower, WHITE3, TILE.tower, false); const cx = s.c.x, cz = s.c.z, e = 0.04; // a slit near the top of each side, drawn just off the face
      for (const ya of [y1 - 8, y1 - 20]) { const yb = ya + 4, S = TILE.towerSlit;
        quad(B, [[x1 + e, ya, cz + 2], [x1 + e, ya, cz - 2], [x1 + e, yb, cz - 2], [x1 + e, yb, cz + 2]], UT, S, FACE.px, FACE.px, FACE.px); quad(B, [[x0 - e, ya, cz - 2], [x0 - e, ya, cz + 2], [x0 - e, yb, cz + 2], [x0 - e, yb, cz - 2]], UT, S, FACE.nx, FACE.nx, FACE.nx);
        quad(B, [[cx - 2, ya, z1 + e], [cx + 2, ya, z1 + e], [cx + 2, yb, z1 + e], [cx - 2, yb, z1 + e]], UT, S, FACE.pz, FACE.pz, FACE.pz); quad(B, [[cx + 2, ya, z0 - e], [cx - 2, ya, z0 - e], [cx - 2, yb, z0 - e], [cx + 2, yb, z0 - e]], UT, S, FACE.nz, FACE.nz, FACE.nz); } }
    else if (p === 'roof') box(B, s, TILE.roof, towerAt.has(`${s.c.x},${s.c.z}`) ? ROOFS[2] : ROOFS[Math.floor(hash3(s.c.x, s.c.z, 3) * ROOFS.length)]);
    else if (p === 'bridge') box(B, s, TILE.plank, WHITE3);
    else if (p === 'building') { // walls in whole tiles, a window or blank wall a tile and a door or two on the ground floor; the top under the roof
      const tim = hx < 0.45, T = tim ? [TILE.timberWin, TILE.timber, TILE.timberDoor] : [TILE.plasterWin, TILE.plaster, TILE.plasterDoor], col = tim ? [1, 1, 1] : tint, rows = Math.max(1, Math.round((y1 - y0) / 4)), rh = (y1 - y0) / rows;
      face(B, 'py', x0, x1, y0, y1, z0, z1, TILE.plaster, col);
      for (const f of sides) { const onX = f === 'px' || f === 'nx', a0 = onX ? z0 : x0, a1 = onX ? z1 : x1, n = Math.max(1, Math.round((a1 - a0) / 4)), w = (a1 - a0) / n;
        for (let rI = 0; rI < rows; rI++) for (let k = 0; k < n; k++) { const h = hash3(s.c.x + k * 3.1 + (onX ? 0.5 : 0), s.c.z + rI * 1.7, f.length + (f[0] === 'p' ? 5 : 9)), tile = rI === 0 ? (h < 0.22 ? T[2] : h < 0.8 ? T[0] : T[1]) : h < 0.75 ? T[0] : T[1];
          const ya = y0 + rI * rh, yb = ya + rh, b0 = a0 + k * w, b1 = b0 + w, sB = FACE[f], cr = col[0] * sB, cg = col[1] * sB, cb = col[2] * sB, U = UT;
          if (f === 'px') quad(B, [[x1, ya, b1], [x1, ya, b0], [x1, yb, b0], [x1, yb, b1]], U, tile, cr, cg, cb);
          else if (f === 'nx') quad(B, [[x0, ya, b0], [x0, ya, b1], [x0, yb, b1], [x0, yb, b0]], U, tile, cr, cg, cb);
          else if (f === 'pz') quad(B, [[b0, ya, z1], [b1, ya, z1], [b1, yb, z1], [b0, yb, z1]], U, tile, cr, cg, cb);
          else quad(B, [[b1, ya, z0], [b0, ya, z0], [b0, yb, z0], [b1, yb, z0]], U, tile, cr, cg, cb); } } }
    else box(B, s, TILE.stone, WHITE3);
  }
  return { chunks, water, at, half };
}
// a chunk's meshes from its parts: its blocks, its bark (r: the bark's random), its leaves, put in the room
function chunkMeshes(C, r, allTrunks) {
  const ch = { x0: -WILDS_N * WILDS_CHUNK / 2 + C.i * WILDS_CHUNK, z0: -WILDS_N * WILDS_CHUNK / 2 + C.j * WILDS_CHUNK, meshes: [], leaf: null, low: 0, full: 0 }, B = C.b;
  if (B.pos.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2)); geo.setAttribute('cell', new THREE.Float32BufferAttribute(B.cell, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3)); geo.setIndex(B.idx); ch.meshes.push(new THREE.Mesh(geo, wildsBlockMat)); }
  if (C.trunks.length || C.boughs.length) { ch.bark = new THREE.Mesh(barkGeometry(C.trunks, C.boughs, r, allTrunks), barkMat); ch.meshes.push(ch.bark); }
  if (C.big.length || C.small.length) { const lg = canopyGeometry([...C.big, ...C.small], r); ch.leaf = new THREE.Mesh(lg, leafMat); ch.full = lg.attributes.position.count; ch.low = C.big.length * ICO_N; ch.meshes.push(ch.leaf); }
  for (const m of ch.meshes) { m.matrixAutoUpdate = false; wildsRoom.add(m); } return ch; // (they never move: their matrices are made once)
}
// this battle's boxes, cut into chunks: blocks, bark and leaves a mesh each per chunk, the water one mesh, the giants
function buildWilds(stars, giants) {
  for (const ch of wildsChunks) for (const m of ch.meshes) { wildsRoom.remove(m); m.geometry.dispose(); } wildsChunks = [];
  for (const m of [...wildsRoom.children]) if (m.userData.water) { wildsRoom.remove(m); m.geometry.dispose(); }
  WILDS_CHUNK = 2 * HX / WILDS_N; // (an eighth of the room a side: 125 m in the wilds, 250 m in the deepwood)
  const { chunks, water, at } = wildsParts(stars);
  // the trees: the canopy is laid over all of them at once (forest.js), then each mass goes to the chunk its middle is in
  const trees = stars.filter(s => (s.part === 'trunk' || s.part === 'bough') && !s.felled), allTrunks = stars.filter(s => s.part === 'trunk');
  const { big, small } = canopyMasses(trees.map(st => ({ x: st.c.x, y: st.c.y, z: st.c.z, hx: st.h.x, hy: st.h.y, hz: st.h.z, part: st.part, seed: st.i })), mulberry(8 + stars.length));
  for (const m of big) at(m[0], m[2]).big.push(m); for (const m of small) at(m[0], m[2]).small.push(m);
  const r = mulberry(7 + stars.length);
  for (const C of chunks) wildsChunks.push(chunkMeshes(C, r, allTrunks));
  // the rivers' water: a flat sheet over each bed, under the banks
  if (water.length) { const wp = [], wi = []; for (const [x0, x1, z0, z1, y] of water) { const n = wp.length / 3; wp.push(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0); wi.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setIndex(wi); const wm = new THREE.Mesh(wg, wildsWaterMat); wm.userData.water = true; wm.renderOrder = 2; wildsRoom.add(wm); }
  buildGiants(giants, wildsRoom); wildsFar = 0;
}
// every frame in the wilds: the fog and the far plane for the quality, the chunks past the fog hidden, the sky round the camera, the leaves' clock
const _wc = V3();
function wildsTick() {
  const far = WILDS_FOG[GFX.level]; camera.getWorldPosition(_wc);
  if (far !== wildsFar) { wildsFar = far; wildsFog.far = far; wildsFog.near = far * 0.3; /* (the town from its wall, 150 to 250 m, stays clear) */ camera.far = far + 30; camera.updateProjectionMatrix(); }
  forestU.uTime.value = performance.now() / 1000; wildsSky.position.copy(_wc);
  for (const ch of wildsChunks) { const dx = Math.max(ch.x0 - _wc.x, 0, _wc.x - ch.x0 - WILDS_CHUNK), dz = Math.max(ch.z0 - _wc.z, 0, _wc.z - ch.z0 - WILDS_CHUNK), on = Math.hypot(dx, dz) < far;
    for (const m of ch.meshes) m.visible = on; if (ch.leaf) ch.leaf.geometry.setDrawRange(0, GFX.level ? ch.full : ch.low); }
}
function wildsShades(list, ground) {
  let n = 0; for (const s of list) { if (s.dormant || n >= FOREST_SHADES) continue; const p = s.rpos || s.pos, gy = ground ? ground(p.x, p.z) : -HY, k = 0.45 + clamp((p.y - gy) / 60, 0, 1) * 0.9; _shadeM.compose(_shadeP.set(p.x, gy + 0.04, p.z), _shadeQ, _shadeS.set(k, 1, k)); wildsShade.setMatrixAt(n++, _shadeM); }
  wildsShade.count = n; wildsShade.instanceMatrix.needsUpdate = true;
}
// the City (src/sim/city.js) and the Playground (playground.js), drawn by cityroom.js: built again when a battle brings other boxes
const CITY_FLOOR = new THREE.Color(0x8a8172), cityFog = new THREE.Fog(FOREST_HAZE, 130, 760); let cityOn = false, cityNow = null, cityKey = '', cityShade = null;
function setCity(stars) {
  const key = roomMap + stars.map(s => `${s.c.x},${s.c.y},${s.c.z},${s.h.x},${s.h.y}`).join('|'); if (key === cityKey) return; if (cityNow) { scene.remove(cityNow.group); cityNow.dispose(); }
  cityKey = key; cityNow = buildCityRoom(roomMap, stars, FOREST_SUN, FOREST_HAZE, FOREST_ZENITH); if (!cityShade) cityShade = shadeDiscs(); cityNow.group.add(cityShade); scene.add(cityNow.group);
}
let opMap = false, roomMap = ''; // a weightless room a player can pick: its soldiers wear the operator's kit (opLook)
export function setRoom(map, beads = null) {
  opMap = opRoom(map); roomMap = map;
  const rm = map === 'cube' || (isArenaRoom(map) && !ARENAS[map].round) ? 'steel' : cityRoom(map) ? 'city' : map; // (an arena is the Steel Cube's room drawn to its size: the same walls, gates and light, its own boxes)
  const blocky = rm === 'wilds' || rm === 'deepwood', on = rm !== 'steel' && rm !== 'dojo' && rm !== 'forest' && rm !== 'lab' && rm !== 'city' && !blocky, k = ROOM_LOOK[rm === 'hull' ? 'hull' : on ? 'sphere' : blocky || rm === 'city' ? 'forest' : rm]; setRoomSize(map); cityOn = rm === 'city'; if (cityNow) cityNow.group.visible = cityOn; hullOn = map === 'hull'; dojoOn = map === 'dojo'; forestOn = map === 'forest'; wildsOn = blocky; labOn = map === 'lab'; const grav = forestOn || wildsOn || labOn || cityOn; // (the deepwood is drawn as the wilds are)
  if (forestOn && !forestRoom) forestRoom = buildForest(); if (forestRoom) forestRoom.visible = forestOn; scene.fog = forestOn ? forestFog : wildsOn ? wildsFog : cityOn ? cityFog : null;
  if (wildsOn && !wildsRoom) wildsRoom = buildWildsRoom(); if (wildsRoom) wildsRoom.visible = wildsOn; if (labOn && !labRoom) labRoom = buildLab(); if (labRoom) labRoom.visible = labOn;
  if (!wildsOn && camera.far !== 900) { camera.far = 900; camera.updateProjectionMatrix(); } // (the wilds move it with their fog: wildsTick)
  for (const r of Object.values(roundRooms)) r.group.visible = false;
  round = null; if (on) { round = roundRooms[map] || (roundRooms[map] = buildSphereRoom(scene, hullOn)); round.group.visible = true; round.setBeads(beads); }
  steelRoom.visible = rm === 'steel'; steelRoom.scale.set(HX / 60, HY / 60, H / 60); if (dojoOn && !dojoRoom) dojoRoom = buildDojo(); if (dojoRoom) dojoRoom.visible = dojoOn;
  plainOn = isArenaRoom(map) && ARENAS[map].paint != null && !ARENAS[map].round; if (plainOn) arenaMat.color.setHex(ARENAS[map].paint); starMesh.material = plainOn ? arenaMat : dojoOn ? dojoStarMat : starMat; setInk(dojoOn || grav || plainOn); pMat.uniforms.uSoft.value = labOn ? 1 : 0; fx.ink.soft = labOn;
  scene.background.setHex(k.bg); ambient.color.setHex(k.ambient[0]); ambient.intensity = k.ambient[1]; sun.color.setHex(k.sun[0]); sun.intensity = k.sun[1]; sun2.color.setHex(k.sun2[0]); sun2.intensity = k.sun2[1]; hemi.intensity = k.hemi;
  hemi.position.set(0, grav ? 1 : 0, grav ? 0 : 1); tintRooms(); // (a room with gravity is lit from its sky; the others along their axis, gate to gate)
  renderer.toneMappingExposure = k.exposure; bloom.strength = k.bloom[0]; bloom.threshold = k.bloom[1]; composer.setGrade(k.grade);
  sun.position.copy(grav ? _sp.copy(FOREST_SUN).multiplyScalar(100) : hullOn ? _sp.copy(HULL_SUN).multiplyScalar(100) : SUN_STEEL); if (hullShip) hullShip.group.visible = hullOn; if (forestOn) forestQuality(); else if (!wildsOn) speedLines.visible = false;
  starMesh.visible = !on && !grav; for (const m of octaMesh) m.visible = on;
}

/* stars */
const MAX_STARS = 240;
const starMat = new THREE.MeshStandardMaterial({ ...crateMaps(), roughness: 0.6, metalness: 0.3 }), dojoStarMat = new THREE.MeshStandardMaterial({ color: 0x70767d, roughness: 0.95, metalness: 0 }); // the dojo's stars are plain grey blocks
let plainOn = false; const arenaMat = new THREE.MeshStandardMaterial({ color: 0x8a7a6a, roughness: 0.95, metalness: 0 }); // an arena that names a paint (arenas/<id>.js `paint`) is drawn in that one colour, like the dojo's grey blocks, with the ink round it
const starMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), starMat, MAX_STARS);
starMesh.count = 0; scene.add(starMesh);
// one mesh per half of the room: a star's neon is emissive, which instance colour does not reach, and this lets each half's neon carry its gate's colour with no shader change
const octaGeo = starGeometry(), octaMat = starMaterial();
const octaMesh = [octaMat, octaMat.clone()].map(mat => { const m = new THREE.InstancedMesh(octaGeo, mat, MAX_STARS); m.count = 0; m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
let starsNow = [], hullOn = false, hullShip = null, hullKey = '';
// the Hull's stars are of two kinds: the octahedra are drawn as the Sphere's, the ship's boxes by hull.js, built again only when the pieces differ
const octaOnly = stars => hullOn ? stars.filter(s => s.s) : stars;
function setHull(stars) {
  const pieces = stars.filter(s => !s.s), key = pieces.map(p => `${p.part}:${p.c.x},${p.c.y},${p.c.z},${p.h.x},${p.h.y},${p.h.z}`).join('|'); if (key === hullKey) return;
  if (hullShip) { scene.remove(hullShip.group); hullShip.dispose(); } hullKey = key; hullShip = buildHullShip(pieces); scene.add(hullShip.group); hullShip.tint(gateLight[0], gateLight[1]);
}
const starHalves = stars => { const octa = !!(stars[0] && stars[0].s), parts = octa ? octaMesh : [starMesh]; return { octa, parts, of: s => octa && (s.c.z === 0 ? s.i % 2 : s.c.z < 0) ? 1 : 0 }; };
// a star leans to the colour of the half it is in, and the big ones lean further
function tintStars() {
  if (wildsOn || cityOn) return; // (the wilds draw their boxes themselves)
  const { octa, parts, of } = starHalves(octaOnly(starsNow)), half = octa ? H : 60, n = [0, 0]; if (hullShip) hullShip.tint(gateLight[0], gateLight[1]);
  for (const s of octaOnly(starsNow)) { const k = of(s), size = octa ? s.s : s.h.x; if (dojoOn || plainOn) { parts[k].setColorAt(n[k]++, WHITE); continue; } parts[k].setColorAt(n[k]++, tintAt(_tint, s.c.z, half, gateLight[0], gateLight[1], Math.min(0.95, 0.5 + size * 0.07)).multiplyScalar(1 + Math.min(0.5, size * 0.05))); }
  for (const m of parts) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  octaMesh.forEach((m, i) => m.material.emissive.copy(STAR_NEON).lerp(_tint.copy(gateLight[i]).multiplyScalar(1.5), 0.45));
}
export function setStars(stars, giants = null) {
  const all = stars; if (hullOn) { setHull(all); stars = octaOnly(all); } const m = new THREE.Matrix4(), { octa, parts, of } = starHalves(stars), n = [0, 0]; starsNow = all; if (forestOn) { buildTrees(stars); buildGiants(giants); } else if (labOn) buildGiants(giants, labRoom);
  if (cityOn) { setCity(stars); cityNow.group.visible = true; starMesh.count = 0; return; }
  if (wildsOn) { buildWilds(stars, giants); starMesh.count = 0; return; } // a few thousand boxes, drawn as blocks, trees and a town (buildWilds), not as stars
  for (const s of stars) { const k = of(s); m.compose(s.c, new THREE.Quaternion(), octa ? V3(s.s, s.s, s.s) : s.h.clone().multiplyScalar(2)); parts[k].setMatrixAt(n[k]++, m); }
  parts.forEach((p, k) => { p.count = n[k]; p.instanceMatrix.needsUpdate = true; }); tintStars();
}
tintRooms();

/* soldiers: instanced body parts, a glowing visor and a frost shell over frozen parts. The arms are rigs (upper arm,
   forearm, glove), solved every frame by two-bone IK toward wherever the hands are needed: on the gun, on the
   surface being held or crawled along, swinging the blade, on a carried body or a flag, or clawing (the Drift).
   The legs are rigs too (thigh, shin, boot), posed in rig.js */
const PARTS = {
  head: { size: [0.3, 0.32, 0.32], pos: [0, 0.8, 0], zone: 'head' },
  visor: { size: [0.27, 0.15, 0.25], pos: [0, 0.82, 0.07], zone: 'head', basic: true },
  torso: { size: [0.54, 0.62, 0.3], pos: [0, 0.26, 0], zone: 'torso' },
};
// rounded bodies: every part is a unit shape, stretched to its size
const GEO = { ball: new THREE.SphereGeometry(0.5, 10, 8), limb: new THREE.CapsuleGeometry(0.38, 0.24, 2, 8), box: new RoundedBoxGeometry(1, 1, 1, 2, 0.2) };
const PART_GEO = { head: GEO.ball, visor: GEO.ball, torso: GEO.box };
const SUIT_SLATE = new THREE.Color(0x667a8e), SUIT_DARK = new THREE.Color(0x10151a);
const RIG = ['upperL', 'upperR', 'foreL', 'foreR', 'handL', 'handR', 'fingL', 'fingR', 'thighL', 'thighR', 'shinL', 'shinR', 'bootL', 'bootR'];
const ARM = { shoulder: 0.33, shoulderY: 0.47, upper: 0.31, fore: 0.3 };
const partMeshes = {};
const soldierMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.2 });
const gloveMat = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0.1 });
const visorMat = new THREE.MeshBasicMaterial();
const gunMat = new THREE.MeshStandardMaterial({ color: 0x14181b, roughness: 0.55, metalness: 0.5 });
const ICE_EDGE = new THREE.Color(1.1, 2.4, 3.0);
const edgeMat = new THREE.MeshBasicMaterial({ color: ICE_EDGE, transparent: true, opacity: 0.92 });
const hiltMat = new THREE.MeshStandardMaterial({ color: 0x2b3d48, roughness: 0.5, metalness: 0.55 });
const BOX_GEO = new THREE.BoxGeometry(1, 1, 1);
const instanced = (mat, n, geo = new THREE.BoxGeometry(1, 1, 1)) => { const im = new THREE.InstancedMesh(geo, nearFade(mat), n); im.count = 0; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; scene.add(im); return im; };
for (const k in PARTS) partMeshes[k] = instanced(PARTS[k].basic ? visorMat : soldierMat, MAX_SOLDIERS, PART_GEO[k]);
const GLOVE = k => k.startsWith('hand') || k.startsWith('fing');
for (const k of RIG) partMeshes[k] = instanced(GLOVE(k) ? gloveMat : soldierMat, MAX_SOLDIERS, GLOVE(k) || k.startsWith('boot') ? GEO.box : GEO.limb);
partMeshes.gun = instanced(gunMat, MAX_SOLDIERS);
/* the pilots of a room with gravity (pilot.js): the same meshes with their shapes and materials swapped, so a pilot costs the draw calls a suit does. The torso's and the helmet's
   shader read two numbers a soldier: iWind (where the scarf streams, how fast) and iFx (the gas left, hurt, the scarf's phase). Low draws coarser shapes */
const instAttr = n => new THREE.InstancedBufferAttribute(new Float32Array(MAX_SOLDIERS * n), n).setUsage(THREE.DynamicDrawUsage);
const PILOT_ACCENT = ['torso', 'head', 'upperL', 'upperR', 'foreL', 'foreR', 'thighL', 'thighR', 'shinL', 'shinR'], pilotInst = Object.fromEntries(PILOT_ACCENT.map(k => [k, { iWind: instAttr(4), iFx: instAttr(3) }]));
const PILOT_OF = k => k === 'torso' || k === 'head' || k === 'visor' ? k : k.replace(/[LR]$/, '');
// a mesh's own shape: the kind's, copied for a mesh with per-soldier attributes of its own (the two sides of a limb share a shape but not those)
const pilotShapes = lo => { const P = pilotParts(lo), out = {}; for (const k of [...Object.keys(PARTS), ...RIG]) { const I = pilotInst[k]; out[k] = I ? (k === 'torso' || k === 'head' ? P[k] : P[PILOT_OF(k)].clone()) : P[PILOT_OF(k)]; if (I) { out[k].setAttribute('iWind', I.iWind); out[k].setAttribute('iFx', I.iFx); } } return out; };
const PILOT_SHAPES = [pilotShapes(true), pilotShapes(false)], PM = pilotMaterials(), SUIT_LOOK = {}; for (const m of [PM.plain, PM.glass, PM.accent]) nearFade(m);
let pilotOn = false, pilotLo = null, opOn = false;
// the suits' look: the pilots' (on), the operators' (op: opLook) or the plain suit's
function pilotLook(on, lo, op = false) {
  if (on === pilotOn && op === opOn && (!on || lo === pilotLo)) return; pilotOn = on; pilotLo = lo; opOn = op && !on; const P = PILOT_SHAPES[lo ? 0 : 1];
  for (const k of [...Object.keys(PARTS), ...RIG]) { const m = partMeshes[k]; if (!SUIT_LOOK[k]) SUIT_LOOK[k] = { geo: m.geometry, mat: m.material };
    if (on && !m.instanceColor) m.setColorAt(0, WHITE); // (the pilots' shader reads it, and is built before the first of them is drawn)
    m.geometry = on ? P[k] : opOn ? OP_LOOK[k].geo : SUIT_LOOK[k].geo; m.material = on ? (k === 'visor' ? PM.glass : pilotInst[k] ? PM.accent : PM.plain) : opOn ? OP_LOOK[k].mat : SUIT_LOOK[k].mat; }
  for (const m of KIT_ALL) { m.visible = opOn; if (!opOn) m.count = 0; } vmPilot(on, opOn);
}
/* the operators (the weightless rooms; kitlook.js has the numbers and shapes, kitpaint.js the fabric): the same body parts in camo and plain fabric, and the kit over them as instanced
   meshes, each placed from the body part it rides on, so every pose, swing, tuck and carry keeps it on, and a part torn away or hidden takes its kit with it (kitDraw). A suit's cloth takes
   the side's camo (the instance colour is the side's, the map the pattern), so a frozen or hurt part still turns pale or dull as before; the lights (armbands, chest patch, strobe, nozzles)
   and a thin rim round every suit, strongest where the surface turns away from the eye, are the army's own colour: a dark suit still reads against a dark wall at 60 m */
const opRim = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SOLDIERS * 3), 3).setUsage(THREE.DynamicDrawUsage); // (one a soldier, shared by every shape that wears it: index i is soldier i in all of them)
function rimmed(m, key) {
  m.onBeforeCompile = sh => { sh.vertexShader = 'attribute vec3 iRim;\nvarying vec3 vRim;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvRim = iRim;');
    sh.fragmentShader = 'varying vec3 vRim;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\tfloat rimF = 1. - clamp(abs(dot(normal, normalize(vViewPosition))), 0., 1.);\n\ttotalEmissiveRadiance += vRim * rimF * rimF * rimF;'); };
  m.customProgramCacheKey = () => 'oprim-' + key; return m;
}
const withRim = g => { g.setAttribute('iRim', opRim); return g; };
const KP = { camo: camoMap(2), cord: corduraMap(), weave: weaveNormal(6) };
const opFabric = rimmed(new THREE.MeshStandardMaterial({ map: KP.camo, normalMap: KP.weave, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.92 }), 'fabric');
const opPlain = rimmed(new THREE.MeshStandardMaterial({ normalMap: KP.weave, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.9 }), 'plain');
const opGear = rimmed(new THREE.MeshStandardMaterial({ map: KP.cord, normalMap: KP.weave, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.85, vertexColors: true }), 'gear');
const opGlass = new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.6 }), opGlow = new THREE.MeshBasicMaterial();
for (const m of [opFabric, opPlain, opGlass]) nearFade(m);
const OP_GEO = { ball: withRim(GEO.ball.clone()), limb: withRim(GEO.limb.clone()), box: withRim(GEO.box.clone()) };
const OP_LOOK = Object.fromEntries([...Object.keys(PARTS), ...RIG].map(k => [k, k === 'visor' ? { geo: glassesShape(), mat: opGlass } : k === 'head' ? { geo: OP_GEO.ball, mat: opPlain } : k === 'torso' ? { geo: OP_GEO.box, mat: opFabric }
  : GLOVE(k) || k.startsWith('boot') ? { geo: OP_GEO.box, mat: opPlain } : { geo: OP_GEO.limb, mat: opFabric }]));
const kitMesh = (geo, mat, n = MAX_SOLDIERS) => { const m = instanced(mat, n, geo); m.visible = false; return m; };
const KNEE_GEO = withRim(padShape(KNEE.w, KNEE.h, KNEE.d)), ELBOW_GEO = withRim(padShape(ELBOW.w, ELBOW.h, ELBOW.d));
const KIT = { helmet: kitMesh(withRim(helmetShape()), opGear), vest: kitMesh(withRim(vestShape()), opGear), kneeL: kitMesh(KNEE_GEO, opGear), kneeR: kitMesh(KNEE_GEO, opGear),
  elbowL: kitMesh(ELBOW_GEO, opGear), elbowR: kitMesh(ELBOW_GEO, opGear), lights: kitMesh(BOX_GEO, opGlow, MAX_SOLDIERS * 4), band: kitMesh(bandShape(), opGlow, MAX_SOLDIERS * 2) };
// what each soldier-indexed piece rides on: hidden with it
const KIT_ALL = Object.values(KIT), KIT_ON = { helmet: 'head', vest: 'torso', kneeL: 'shinL', kneeR: 'shinR', elbowL: 'foreL', elbowR: 'foreR' };
const CAMO_C = [0, 1].map(k => ({ cloth: new THREE.Color(camoOf(k).camo[3]), gear: new THREE.Color(camoOf(k).gear) })), BALA_C = new THREE.Color(BALACLAVA), GLOVE_C = new THREE.Color(OP_GLOVE), PAD_C = new THREE.Color(PAD);
const BACK_OP = [V3(0.16, 0.72, BACK_Z), V3(0.1, 0.58, BACK_Z), V3(-0.14, -0.2, BACK_Z)]; // the sword on the back, behind the pack
// a soldier's joints this frame, in its own frame, kept by renderSoldiers for kitDraw: the knees and ankles (legs, in qL), the elbows and hands (arms, in qA), the head's and torso's middles in the room
const KJ = { kn: [V3(), V3()], an: [V3(), V3()], el: [V3(), V3()], hd: [V3(), V3()], qL: new THREE.Quaternion(), qA: new THREE.Quaternion(), qT: new THREE.Quaternion(), head: V3(), headQ: new THREE.Quaternion(), torso: V3() };
let kl = 0, kb = 0; const _ko = new THREE.Matrix4(), _kz = V3(), _km = new THREE.Matrix4(), _kl = new THREE.Matrix4(), _ks = V3(), _kq = new THREE.Quaternion(), _kv = V3(), _kd = V3(), _kc = new THREE.Color();
const shown = (k, i) => { const a = partMeshes[k].instanceMatrix.array, o = i * 16; return a[o] * a[o] + a[o + 1] * a[o + 1] + a[o + 2] * a[o + 2] > 1e-10; };
function kitHide(i) { for (const k in KIT_ON) KIT[k].setMatrixAt(i, HIDE); }
// a light box on a piece of kit placed at `base`: at `at` in its frame, `size` big, tilted `tilt` about X
function kitLight(base, L, x, col) { if (kl >= KIT.lights.instanceMatrix.count) return; _kl.makeRotationX(L.tilt || 0).setPosition(x ?? L.at[0], L.at[1], L.at[2]).scale(_kz.set(...L.size)); KIT.lights.setMatrixAt(kl, _ko.copy(base).multiply(_kl)); KIT.lights.setColorAt(kl++, col); }
// the kit on soldier i, after its body is drawn (and torn): each piece from its body part, hidden where the part is
function kitDraw(s, i, pos, sc, armyCol, fz, t) {
  const side = CAMO_C[((s.army.side | 0) % 2 + 2) % 2], fr = s.fr, lit = s.full ? 0.15 : 1; _ks.setScalar(sc);
  opRim.setXYZ(i, armyCol.r * LIGHT.rim, armyCol.g * LIGHT.rim, armyCol.b * LIGHT.rim);
  if (shown('torso', i)) { _km.compose(KJ.torso, KJ.qT, _ks); KIT.vest.setMatrixAt(i, _km); KIT.vest.setColorAt(i, fr.torso ? fz : side.gear);
    _kc.copy(armyCol).multiplyScalar(LIGHT.patch * lit); kitLight(_km, KIT_LIGHTS.patch, null, _kc); _kc.copy(armyCol).multiplyScalar(LIGHT.nozzle * lit * (s.pulling > 0 ? 1.8 : 1));
    for (const x of [-1, 1]) kitLight(_km, KIT_LIGHTS.nozzle, x * KIT_LIGHTS.nozzle.at[0], _kc); }
  else KIT.vest.setMatrixAt(i, HIDE);
  if (shown('head', i)) { _km.compose(KJ.head, KJ.headQ, _ks); KIT.helmet.setMatrixAt(i, _km); KIT.helmet.setColorAt(i, fr.head ? fz : side.gear);
    kitLight(_km, KIT_LIGHTS.strobe, null, _kc.copy(armyCol).multiplyScalar(LIGHT.glow * lit * strobeAt(t, s.id, SET.motion))); }
  else KIT.helmet.setMatrixAt(i, HIDE);
  for (let k = 0; k < 2; k++) { const L = k ? 'R' : 'L';
    if (shown('shin' + L, i)) { jointFrame(HIP[k], KJ.kn[k], KJ.an[k], _kd.subVectors(KJ.an[k], KJ.kn[k]), KNEE.out, _kl, Z_AXIS); _km.compose(pos, KJ.qL, _ks).multiply(_kl); KIT['knee' + L].setMatrixAt(i, _km); KIT['knee' + L].setColorAt(i, fr.legs ? fz : PAD_C); }
    else KIT['knee' + L].setMatrixAt(i, HIDE);
    if (shown('fore' + L, i)) { jointFrame(SHOULDER[k], KJ.el[k], KJ.hd[k], _kd.subVectors(KJ.hd[k], KJ.el[k]), ELBOW.out, _kl, _kv.set(0, -1, -1)); _km.compose(pos, KJ.qA, _ks).multiply(_kl); KIT['elbow' + L].setMatrixAt(i, _km); KIT['elbow' + L].setColorAt(i, fr.arms ? fz : PAD_C); }
    else KIT['elbow' + L].setMatrixAt(i, HIDE);
    if (shown('upper' + L, i) && kb < KIT.band.instanceMatrix.count) { _kv.copy(SHOULDER[k]).lerp(KJ.el[k], BAND.at).multiplyScalar(sc).applyQuaternion(KJ.qA).add(pos); _kd.subVectors(KJ.el[k], SHOULDER[k]).normalize().applyQuaternion(KJ.qA);
      _kq.setFromUnitVectors(Y_AXIS, _kd); KIT.band.setMatrixAt(kb, _km.compose(_kv, _kq, _ks)); KIT.band.setColorAt(kb++, _kc.copy(armyCol).multiplyScalar(LIGHT.glow * lit)); }
  }
}
/* the suits of the weightless rooms (bodies.js): pieces that go together, chosen a soldier at a time by three numbers-per-soldier buffers every mesh shares: iPick (head, torso, pack, limbs), iTwo and iThree
   (his second colour and his accent). Made the first time a room wants them. SET.suit 'kit' keeps the operators (kitlook.js) */
let bodyOn = false, BODY_LOOK = null; const bodyInst = { iPick: instAttr(4), iTwo: instAttr(3), iThree: instAttr(3), iBuild: instAttr(2) }, _sc2 = new THREE.Color();
function bodyLook(on) {
  if (on === bodyOn) return; bodyOn = on; for (const k of ['head', 'torso', ...RIG]) if (!SUIT_LOOK[k]) SUIT_LOOK[k] = { geo: partMeshes[k].geometry, mat: partMeshes[k].material };
  if (on && !BODY_LOOK) { const P = bodyParts(), pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.04).texture, mats = { head: bodyMaterial(0, env), torso: bodyMaterial(1, env), limb: bodyMaterial(3, env) }; pm.dispose(); Object.values(mats).forEach(nearFade);
    for (const k in P) for (const a in bodyInst) P[k].setAttribute(a, bodyInst[a]); BODY_LOOK = {}; for (const k of ['head', 'torso', ...RIG]) BODY_LOOK[k] = { geo: P[k.replace(/[LR]$/, '')], mat: mats[k] || mats.limb }; }
  for (const k of ['head', 'torso', ...RIG]) { const m = partMeshes[k]; if (on) { m.geometry = BODY_LOOK[k].geo; m.material = BODY_LOOK[k].mat; } else { m.geometry = SUIT_LOOK[k].geo; m.material = SUIT_LOOK[k].mat; } }
  partMeshes.visor.visible = !on; vmPilot(on, false, on);
}
// what a soldier wears: his own (s.suit, the dressing room's: main.js dressAll), else his army's ready suit
/* the bodies' shapes hold only the kinds worn in this battle (bodies.js bodyParts): a battle wears one or two suits, and every kind left out is vertices no soldier draws. BODY_USE.now: the kinds
   dressed this frame; at: the ones the shapes hold, which only grow within a world, so a suit that goes out of view and comes back swaps nothing. Each set of kinds is built once (geos) */
const BODY_USE = { now: 0, at: 0xffff, world: null, geos: new Map() };
function bodyKinds(w) {
  const now = BODY_USE.now; BODY_USE.now = 0; if (!now || !BODY_LOOK) return; const want = BODY_USE.world === w ? BODY_USE.at | now : now; BODY_USE.world = w; if (want === BODY_USE.at) return;
  let P = BODY_USE.geos.get(want); if (!P) { P = bodyParts(want); for (const k in P) for (const a in bodyInst) P[k].setAttribute(a, bodyInst[a]); BODY_USE.geos.set(want, P); }
  BODY_USE.at = want; for (const k of ['head', 'torso', ...RIG]) { BODY_LOOK[k].geo = P[k.replace(/[LR]$/, '')]; if (bodyOn) partMeshes[k].geometry = BODY_LOOK[k].geo; }
}
const suitOf = s => s.suit || SUITS[SET.suit] || (CITY_BODY(roomMap) ? SUITS.base : SUITS.cadet); // (the City wears the one body whatever the setting says: 'kit' is the weightless rooms' own)
/* the one body (figure.js): a soldier whose suit says `fig` is drawn by it and none of the pieces above. FJ: his joints this frame, filled as the loop of renderSoldiers works them out */
const ARM_JOINTS = ['sh', 'el', 'hd', 'ep', 'hy', 'ht', 'curl']; const FIGS = {}, FIG_FILES = { suit: FIGURE_FILE, boss: BOSS_FILE }; const FJ = newJoints(), FIG_HID = {}, _fg = V3(), _fd = V3(), _fw2 = V3(), _fig2 = new THREE.Color(), _fig3 = new THREE.Color(), FIG_POLE = V3(0, -1, 0.2), GUN_UP = V3(0, 0.96, -0.28), GUN_FWD = V3(0, 0, 1);
const figures = k => { if (!FIGS[k]) { bodyLook(true); FIGS[k] = makeBodies(FIG_FILES[k], BODY_LOOK.head.mat.envMap, MAX_SOLDIERS); nearFade(FIGS[k].mat); scene.add(FIGS[k].group); } return FIGS[k]; };
// his hand `k` on a grip that lies along g (his chest's frame): the hand's two lines, and the middle of the grip in _fg
function figHold(k, g) { _fd.subVectors(FJ.hd[k], FJ.el[k]).normalize(); holdGrip(g, _fd, FIG_POLE, FJ.hy[k], FJ.ht[k]); return gripAt(FJ, k, _fg); }
function dress(s, i) { const u = suitOf(s), p = u.pick; BODY_USE.now |= kindBit(0, p[0]) | kindBit(1, p[1]) | kindBit(2, p[2]) | kindBit(3, p[3]); bodyInst.iPick.setXYZW(i, p[0], p[1], p[2], p[3]); _sc2.setHex(u.second); bodyInst.iTwo.setXYZ(i, _sc2.r, _sc2.g, _sc2.b); _sc2.setHex(u.accent); bodyInst.iThree.setXYZ(i, _sc2.r, _sc2.g, _sc2.b); bodyInst.iBuild.setXY(i, u.bulk || 1, u.big || 1); }
const ICED = new THREE.Color(0.62, 0.86, 0.95).addScalar(ICE_MARK);
const frostMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.62, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.5, 1.8), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }), MAX_SOLDIERS * 14);
frostMesh.count = 0; frostMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); frostMesh.frustumCulled = false; scene.add(frostMesh);
export const FROZEN_COLOR = new THREE.Color(0xd2f3fb);

/* beams (bright core + coloured glow) and frost impacts */
const MAX_BEAMS = 96;
export const fx = makeFx(scene); // (fx.js: everything that flashes, flies or drifts, in one draw call)
const BEAM_CORE = new THREE.Color(2.6, 2.6, 2.6);
export const beams = [];
/* your own gun's flash hangs on the gun itself, so it is at the barrel however fast you turn: two crossed flames and a star, lit for a few frames (vmFlare from the shot, fadeFlare each frame) */
const flare = { t: 1, k: 1, g: new THREE.Group() }; { const plane = (f, w, h) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, (f % 4 + u.getX(i) * 0.97 + 0.015) / 4, (3 - Math.floor(f / 4) + u.getY(i) * 0.97 + 0.015) / 4); return g; };
  const mat = () => new THREE.MeshBasicMaterial({ map: fx.mesh.material.uniforms.map.value, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); flare.flame = mat(); flare.star = mat();
  for (const turn of [0, Math.PI / 2]) { const m = new THREE.Mesh(plane(2, 0.26, 0.42).rotateX(-Math.PI / 2).translate(0, 0, -0.17).rotateZ(turn), flare.flame); flare.g.add(m); } flare.starM = new THREE.Mesh(plane(4, 0.5, 0.5), flare.star); flare.g.add(flare.starM); flare.g.visible = false; }
export function vmFlare(color, k = 1) { flare.t = 0; flare.k = k; flare.g.visible = true; flare.flame.color.copy(color).lerp(WHITE_HOT_, 0.5).multiplyScalar(2.2); flare.star.color.copy(flare.flame.color); flare.base = flare.flame.color.clone(); flare.g.rotation.z = Math.random() * 6.28; if (flare.g.parent !== vmGun) vmGun.add(flare.g); flare.g.position.copy(vmLamp.position).setY(vmLamp.position.y * 0.6); }
const WHITE_HOT_ = new THREE.Color(1, 1, 1); function fadeFlare(dt) { if (!flare.g.visible) return; flare.t += dt; const u = flare.t / 0.06; if (u >= 1) { flare.g.visible = false; return; } flare.g.scale.setScalar(flare.k * (0.75 + 0.5 * u)); flare.flame.color.copy(flare.base).multiplyScalar(1 - u * u); flare.star.color.copy(flare.flame.color); }
// life: seconds it stays. w: how thick it is, against the flash gun's 1. The M24's (addRifleBeam) is thin, slow to go and its own colour, so a rifle shot reads from across the room
export function addBeam(a, b, color, life = 0.14, w = 1) { if (beams.length >= MAX_BEAMS) beams.shift(); beams.push({ a: a.clone(), b: b.clone(), t: 0, life, w, color: color.clone().multiplyScalar(1.6) }); }
export const RIFLE_BEAM = new THREE.Color(1.5, 1.05, 0.45), RIFLE_LIFE = 0.7;
export function addRifleBeam(a, b) { addBeam(a, b, RIFLE_BEAM, RIFLE_LIFE, 0.4); }
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = V3(), _v2 = V3(), _v3 = V3(), _s = V3(), _zf = V3(0, 0, 1);
const Z_AXIS = V3(0, 0, 1);

/* particles: frost shards, muzzle flashes, suit sparks */
const pMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uInk: { value: 0 }, uSoft: { value: 0 } }, // uInk: in a white room a spark is drawn dark, over the wall and not added to it. uSoft (the lab): its hue at one middle tone and half as solid, so dust is a grey haze on the white floor and not a black blot
  vertexShader: `attribute float aSize; attribute float aLife; attribute vec3 aColor; varying float vA; varying vec3 vC; void main(){ vC=aColor; vA=aLife; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*(420.0/max(1.0,-mv.z)); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `uniform float uInk, uSoft; varying float vA; varying vec3 vC; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5) discard; float a=(1.0-r*2.0)*vA; vec3 ink=mix(vC*0.22,vC/max(max(vC.r,max(vC.g,vC.b)),1e-3)*0.4,uSoft); gl_FragColor=vec4(mix(vC*a*1.8,ink,uInk),mix(a,min(1.0,a*mix(1.7,0.9,uSoft)),uInk)); }` });
export function emit(p, v, color, size, life, n = 1, spread = 1) { fx.spray(p, v, color, size, life, n, spread); }
export const ICE = new THREE.Color(0.75, 1.3, 1.5);
let hurt = false; // a room with gravity: no ice (setHurtLook)
export function frostBurst(p, n = 18) { if (!hurt) { fx.ice(p, ICE, clamp(n / 22, 0.5, 1.7)); return; } emit(p, V3(), ICE, 0.35, hurt ? 0.3 : 0.6, n, hurt ? 3 : 2.2); } // under gravity a short spray of dust, flung wider
export function addImpact(p) { frostBurst(p, 16); }

/* signs (sim/signs.js, signfx.js): the arm shows it (poseHands), and a light in the sign's colour says it literally: a line to the enemy pointed at, a ring closing round the star to hold,
   ribbons to the teammates an order marks, a pulse round a soldier who wants you to look. Drawn as lines of the one fx mesh, this frame only, like the beams */
const SIGNS = [], MAX_SIGNS = 14, _gA = V3(), _gB = V3(), _gP = V3(), _gR = V3(), _gU = V3(), _gF = V3(), _gW = V3(), SIGN_CORE = new THREE.Color(2.4, 2.4, 2.4);
// s: the soldier who signs; o: { to, at (soldiers), star, gate (a point), marks (soldiers), mine (it is for you), own (you sign it), tint (the side's colour) }
export function addSign(s, kind, o = {}) {
  const L = SIGN_LOOK[kind]; if (!L || !s) return; const now = performance.now();
  s.fxSign = { kind, t: now, aim: o.at || (kind === 'follow' || kind === 'lock' ? null : o.to) || o.star || (o.gate ? { pos: o.gate } : null) };
  const col = L.rgb ? new THREE.Color(...L.rgb) : (o.tint ? o.tint.clone().multiplyScalar(2.4) : new THREE.Color(1.2, 1.8, 2.6));
  if (SIGNS.length >= MAX_SIGNS) SIGNS.shift(); SIGNS.push({ s, kind, t: now, to: o.to, at: o.at, star: o.star, gate: o.gate ? o.gate.clone() : null, marks: o.marks || [], mine: !!o.mine, own: !!o.own, col });
}
// where the signing hand is in the room: the rig's hand as last drawn, or for your own body (not drawn) a little below and right of the eye
function signHandAt(g, out) { const s = g.s, pos = s.rpos || s.pos;
  if (g.own && vmSignHand(out)) return out;
  if (g.own) { camera.getWorldPosition(out); return out.addScaledVector(_gU, -0.25).addScaledVector(_gR, 0.25 * mainHand(s)).addScaledVector(_gF.set(0, 0, -1).transformDirection(camera.matrixWorld), 0.6); }
  if (s.rig && s.rig.init) return mirX(out.copy(s.rig.R), s.rig.gh === 0).applyQuaternion(s.rq || s.q).add(pos); return out.copy(pos).y += 0.4, out; }
// a ring facing the eye: n segments
function signRing(c, r, col, a, w = 0.07, n = 10) { r = Math.max(r, 0.12); for (let i = 0; i < n; i++) { const t0 = i / n * Math.PI * 2, t1 = (i + 1) / n * Math.PI * 2;
  _gA.copy(c).addScaledVector(_gR, Math.cos(t0) * r).addScaledVector(_gU, Math.sin(t0) * r); _gB.copy(c).addScaledVector(_gR, Math.cos(t1) * r).addScaledVector(_gU, Math.sin(t1) * r); fx.line(_gA, _gB, w, col, a); } }
// a beam of the sign's colour with a white core; dash: drawn in moving pieces (the gate's arrow, the block's links)
function signLine(a, b, col, k, w = 1, dash = 0, u = 0) {
  const n = dash || 1, f = w;
  for (let i = 0; i < n; i++) { if (dash && ((i + u * 6) % 2) >= 1) continue; _gA.lerpVectors(a, b, i / n); _gB.lerpVectors(a, b, (i + 1) / n);
    fx.line(_gA, _gB, (dash ? 0.11 : 0.1) * f * k + 0.02, col, (dash ? 0.85 : 0.8) * k); fx.line(_gA, _gB, (dash ? 0.03 : 0.025) * f, SIGN_CORE, k); } }
// Signs, in Settings, off (the default): no line, ribbon, pulse or ring at all; the arm still shows the sign (the owner, 2026-12-22: no beams unless the player turns them on)
function drawSigns(now) {
  if (!SET.signs) { SIGNS.length = 0; return; } if (!SIGNS.length) return; camera.updateMatrixWorld(); _gR.setFromMatrixColumn(camera.matrixWorld, 0).normalize(); _gU.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
  for (let i = SIGNS.length - 1; i >= 0; i--) { const g = SIGNS[i], u = (now - g.t) / 1000, k = signAlpha(g.kind, u); if (k <= 0 || g.s.full) { SIGNS.splice(i, 1); continue; }
    const hand = signHandAt(g, _gP), col = g.col, grow = Math.min(1, u / 0.45), big = g.mine ? 1.6 : 1;
    for (const m of g.marks) if (!m.full) { const mp = m.rpos || m.pos; signRing(mp, 0.75 + 0.25 * (1 - grow), col, 0.7 * k, 0.05, 8); if (g.kind === 'follow' || g.kind === 'lock') signLine(mp, hand, col, 0.45 * k, 0.5, g.kind === 'lock' ? 8 : 0, u); }
    switch (g.kind) {
      case 'that': case 'look': { const t = g.at; if (!t || t.full) break; const tp = t.rpos || t.pos; signLine(hand, tp, col, k, big); signRing(tp, 1.5 - 0.6 * grow, col, k, 0.08 * big);
        if (g.kind === 'look') signRing(g.s.rpos || g.s.pos, 1.0 + 0.3 * Math.abs(Math.sin(u * 10)), col, k, 0.07 * big); break; }
      case 'hold': { const st = g.star; if (!st) break; const r = (st.s || st.h && Math.max(st.h.x, st.h.y, st.h.z) || 2.5) * (2.4 - 0.9 * grow); if (u < 0.8) signLine(hand, st.c, col, k * (1 - u / 0.8)); signRing(st.c, r, col, k, 0.1); signRing(st.c, r * 0.72, col, 0.5 * k, 0.05); break; }
      case 'gate': if (g.gate) signLine(hand, g.gate, col, k, 1, 14, u); break;
      case 'spread': { _gF.set(0, 0, 1).applyQuaternion(g.s.rq || g.s.q); _gW.crossVectors(_gF, _gU); if (_gW.lengthSq() < 1e-4) _gW.copy(_gR); _gW.normalize(); const len = 6 * grow;
        for (let j = 0; j < 7; j++) { const a = (j / 6 - 0.5) * 2.2; _gB.copy(hand).addScaledVector(_gF, Math.cos(a) * len).addScaledVector(_gW, Math.sin(a) * len); signLine(hand, _gB, col, k * 0.8, 0.6); } break; }
      case 'lock': signRing(g.s.rpos || g.s.pos, 1.2, col, k, 0.07); break;
      case 'follow': signRing(g.s.rpos || g.s.pos, 1.1 + 0.2 * Math.sin(u * 8), col, k, 0.06); break;
      case 'help': { const sp = g.s.rpos || g.s.pos; signRing(sp, 0.9 + 0.45 * Math.abs(Math.sin(u * 7)), col, k, 0.09 * big); signRing(sp, 1.6, col, 0.4 * k, 0.04); if (g.to && !g.to.full && !g.mine) signLine(sp, g.to.rpos || g.to.pos, col, 0.35 * k, 0.5); break; }
    }
  }
}
export function updateFx(dt) {
  for (let i = beams.length - 1; i >= 0; i--) { const b = beams[i]; b.t += dt; if (b.t > b.life) beams.splice(i, 1); }
  // a beam: a white core in a coloured glow, quick to thin
  fx.begin(); for (const b of beams) { if (b.own && vmGun.visible && b.t < 0.09) { camera.updateMatrixWorld(); vmLamp.updateWorldMatrix(true, false); vmLamp.getWorldPosition(b.a); } const f = 1 - b.t / b.life, w = b.w; fx.line(b.a, b.b, (0.5 * f + 0.1) * w, b.color, 0.75 * f); fx.line(b.a, b.b, (0.13 * f + 0.03) * w, BEAM_CORE, f); }
  drawSigns(performance.now());
  fx.end(dt); fadeFlare(dt);
  // gate rims breathe
  const pulse = 1.9 + Math.sin(performance.now() / 600) * 0.4;
  for (const k in gateVisuals) { gateVisuals[k].glowMat.color.setHex(gateVisuals[k].color).multiplyScalar(pulse); if (round) round.gates[k].glowMat.color.setHex(round.gates[k].color).multiplyScalar(pulse); }
  if (round) round.update(performance.now() / 1000);
}

/* player view model: gun and knees */
export const viewModel = new THREE.Group(); camera.add(viewModel);
// the hands and what they hold, on a group of their own inside the view model: it lags a fast turn, bobs with the walk and kicks on a hit (swayViewModel), and a resize leaves it alone
// A left-hander (sim's s.lefty) is all of it in a mirror (vmMir): every pose under it is a right-hander's, in the rig's own frame, and what comes from the room is turned over on its way in by worldToLocal, or by mirX after a turn
const vmMir = new THREE.Group(), vmRig = new THREE.Group(), vmFaces = []; viewModel.add(vmMir); vmMir.add(vmRig);
let vmM = 1; // (1, or -1 in the mirror; what is read, the counters and the watch, is turned back)
function vmHanded(m) { if (m === vmM) return; vmM = m; vmMir.scale.x = wristWatch.group.scale.z = m; for (const f of vmFaces) f.scale.x = m; }
/* the view model's own depth range, as games give their first-person arms (glDepthRange, a weapon camera): its depth is squeezed into the nearest few hundredths of the buffer, so the arm and the blade
   are drawn over a wall or a trunk they reach into instead of vanishing in it, and still hide one another as they should. Each material in the view model gets a uniform (vmDepth) that is 1 only
   while one of the view model's own meshes is drawn (onBeforeRender, given back after), so a material the room shares with it (a hilt) draws the room's meshes as before */
const vmOn = (r, sc, cam, geo, mat) => { const u = mat && mat.userData.vmDepth; if (u) { u.value = 1; mat.uniformsNeedUpdate = true; } };
const vmOff = (r, sc, cam, geo, mat) => { const u = mat && mat.userData.vmDepth; if (u) { u.value = 0; mat.uniformsNeedUpdate = true; } };
const vmDepthMats = new WeakSet(), vmDepthMeshes = new WeakSet();
/* the view model's own lens, as games give their first-person arms a camera of their own with a narrower field of view: the arm is seen from further back (d metres behind the eye) through a
   narrower lens, so what sits at the hand's resting depth (at, metres) keeps its place and size on the screen while what comes close to the eye (a forearm raised over the head for a cut) is no longer
   blown up across the screen, and the whole view model is drawn k times its size. A point at the eye or behind it (the shoulder) would come into the middle of such a lens: it is pushed out
   as the original picture does (c: by 1 + c / (depth + 0.1)^2), so the upper arm still leaves the screen at its edge. Only the picture changes: the pose, and the world positions read from it (a sign's hand), are as before */
export const VM_LENS = { value: new THREE.Vector4(0, 1, 1, 0) }; // (the room's own: near things larger, so an arm is thick where it leaves the view and thin at the wrist, and it can start at your body's shoulder)
function vmDepthMat(m) {
  if (!m || vmDepthMats.has(m)) return; vmDepthMats.add(m); if (m.isShaderMaterial) return; const u = m.userData.vmDepth = { value: 0 }, was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) { if (was) was.call(this, sh, r); sh.uniforms.vmDepth = u; sh.uniforms.vmLens = VM_LENS; sh.vertexShader = 'uniform float vmDepth;\nuniform vec4 vmLens;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  if (vmDepth > 0.5) { float vmH = max(0.03, 0.1 - mvPosition.z); gl_Position = projectionMatrix * vec4(mvPosition.xy * vmLens.z * (vmLens.y + vmLens.x) / vmLens.y * (1.0 + vmLens.w / (vmH * vmH)), mvPosition.z - vmLens.x, 1.0); }\n  gl_Position.z = mix(gl_Position.z, gl_Position.z * 0.06 - 0.94 * gl_Position.w, vmDepth);'); };
  m.customProgramCacheKey = function () { return (key ? key.call(this) : '') + '|vmDepth'; }; m.needsUpdate = true;
}
// every mesh of the view model, the ones made later and the materials swapped in too (a WeakSet each: a frame's walk only looks)
function vmDepthAll() { viewModel.traverse(o => { if (!o.isMesh) return; if (Array.isArray(o.material)) o.material.forEach(vmDepthMat); else vmDepthMat(o.material); if (!vmDepthMeshes.has(o)) { vmDepthMeshes.add(o); o.onBeforeRender = vmOn; o.onAfterRender = vmOff; } }); }
export function swayViewModel(x, y, z, rx, ry, rz) { vmRig.position.set(x * vmM, y, z); vmRig.rotation.set(rx, ry * vmM, rz * vmM); }
export const vmGun = new THREE.Group(); vmGun.name = 'vmGun'; // (by name: the browser checks find it, wherever the rig puts it)
export const vmLamp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 1.4, 2.0) }));
// what the right glove holds, all on vmGun (main.js moves it): the flash gun (vmFlash), the M24 (vmRifle) or a grenade (vmNade). updateViewModel shows the one in hand
const vmCounter = []; // the rifle's counter, out of the sight's way while you aim
const vmFlash = new THREE.Group(), vmRifle = new THREE.Group(), vmNade = new THREE.Group(), vmBolt = new THREE.Group(), vmPistol = new THREE.Group(); // (vmPistol: the handgun: no counter, no magazine of its own)
let vmNadeOne = null; // (the one grenade in the fist, without the clip: what a loose grenade is drawn as)
/* magazines: a dark box with a lit window down each side that shows how many rounds are in it, as high as it is full; amber when few are left, a dull red edge when none are. MAG: for each firearm its width,
   length (down out of the weapon) and depth (m), where it goes in (the weapon's own frame) and how far it leans forward. One is in the weapon in your hands, one more (vmMagHand) is the one your hand carries
   through a change; a loose one in the room and the one in another suit's gun are the same shape */
const MAG_KINDS = ['gun', 'm24', 'pistol'], MAG = { gun: { w: 0.036, len: 0.2, d: 0.058, at: V3(0, -0.07, -0.137), lean: 0.1 }, m24: { w: 0.026, len: 0.155, d: 0.14, at: V3(0, -0.025, -0.1), lean: 0 },
  pistol: { w: 0.03, len: 0.17, d: 0.049, at: V3(0, -0.03, -0.1), lean: 0.12 } }; // (the handgun's is ahead of the trigger, as a machine pistol's is: tools/pistol-fit.mjs)
let GUNS = null; const magsMade = []; // the models (gunmodel.js) once they are here, and the magazines made of boxes before that
const MAG_LIT = { ok: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 1.5, 2.1) }), low: new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.15, 0.2) }), none: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.08, 0.04) }) };
const magShell = new THREE.MeshStandardMaterial({ color: 0x59646d, roughness: 0.5, metalness: 0.5, emissive: 0x0d1113 }), magLip = new THREE.MeshStandardMaterial({ color: 0xb59a5a, roughness: 0.4, metalness: 0.7, emissive: 0x2a2210 }), magWell = new THREE.MeshBasicMaterial({ color: 0x06090b }), vmMags = {};
function makeMag(kind) {
  const M = MAG[kind], g = new THREE.Group(), add = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); g.add(m); return m; };
  if (GUNS && GUNS[kind].mag) g.add(new THREE.Mesh(GUNS[kind].mag, GUNS[kind].mat)); else g.userData.boxes = [add(M.w, M.len, M.d, 0, -M.len / 2, 0, magShell), add(M.w * 1.16, 0.016, M.d * 1.1, 0, -M.len + 0.004, 0, magShell), add(M.w * 0.8, 0.012, M.d * 0.7, 0, 0.004, 0, magLip)];
  add(M.w * 1.04, M.len * 0.78, M.d * 0.42, 0, -M.len * 0.5, 0.004, magWell); const lit = add(M.w * 1.1, 1, M.d * 0.3, 0, 0, 0.004, MAG_LIT.ok);
  // (the window on the side that faces the one who holds it)
  add(M.w * 0.6, M.len * 0.78, 0.004, 0, -M.len * 0.5, M.d / 2 + 0.001, magWell); const back = add(M.w * 0.42, 1, 0.006, 0, 0, M.d / 2 + 0.003, MAG_LIT.ok);
  g.name = 'mag'; Object.assign(g.userData, { kind, lit: [lit, back], n: -1 }); if (!GUNS) magsMade.push(g); fillMag(g, kind, AMMO[kind].mag); return g;
}
// how many rounds it shows
function fillMag(g, kind, n) {
  const U = g.userData; if (U.n === n && U.kind === kind) return; U.n = n; const M = MAG[kind], H0 = M.len * 0.74, h = Math.max(0.006, H0 * clamp(n / AMMO[kind].mag, 0, 1)), mat = MAG_LIT[magTone(kind, n)];
  for (const m of U.lit) { m.scale.y = h; m.position.y = -M.len * 0.5 - H0 / 2 + h / 2; m.material = mat; }
}
const seatMag = (g, kind, slide = 0) => seatMagAt(g, MAG[kind], slide);
// the counter's picture, drawn again only when what it says changes
const vmCountC = document.createElement('canvas'); vmCountC.width = 148; vmCountC.height = 112;
const vmCountT = new THREE.CanvasTexture(vmCountC), vmCountMat = new THREE.MeshBasicMaterial({ map: vmCountT }); vmCountT.colorSpace = THREE.SRGBColorSpace; let vmCountWas = '';
function drawCount(kind, n, tone, spares) {
  const key = `${kind}${n}${tone}${spares}`; if (key === vmCountWas) return; vmCountWas = key; const g = vmCountC.getContext('2d'), W = 148, H = 112, col = tone === 'ok' ? '#bff0ff' : tone === 'low' ? '#ffb43a' : '#ff5a3c';
  g.fillStyle = '#05090c'; g.fillRect(0, 0, W, H); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 88px "Big Shoulders Display","Arial Narrow",sans-serif`; g.fillText(String(n), W / 2, 50);
  // a notch for every magazine on the belt
  for (let i = 0; i < spares; i++) g.fillRect(W / 2 - spares * 14 + i * 28 + 3, 96, 22, 7);
  vmCountT.needsUpdate = true;
}
const vmMove = new THREE.Group(); // how the weapon moves in the hand: drawn, put away, kicked (weaponmove.js), about the grip
export const mover = makeMover();
const vmTurn = new THREE.Group(); // the weapon's turn through a change, round its own middle (poseMag); main.js moves vmGun inside it
const NADE_LAMP = new THREE.Color(0.75, 1.9, 2.6), vmNadeLamp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshBasicMaterial({ color: NADE_LAMP }));
{
  const dark = new THREE.MeshStandardMaterial({ color: 0x262d34, roughness: 0.55, metalness: 0.45, emissive: 0x070a0d });
  const grey = new THREE.MeshStandardMaterial({ color: 0x4a545c, roughness: 0.6, metalness: 0.35 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.42), dark); vmFlash.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.3), grey); top.position.set(0, 0.09, -0.05); vmFlash.add(top);
  const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.4), dark); barrel.position.set(0, 0.05, -0.4); vmFlash.add(barrel);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.1), dark); grip.position.set(0, -0.14, 0.12); grip.rotation.x = 0.3; vmFlash.add(grip);
  vmLamp.position.set(0, 0.09, -0.58); vmFlash.add(vmLamp);
  // the M24: a pale stock, a long thin barrel and a scope on top, so its outline is nothing like the flash gun's block. The bolt's handle is on the right, and is worked after a shot
  const stockMat = new THREE.MeshStandardMaterial({ color: 0x8c7b5a, roughness: 0.7, metalness: 0.1, emissive: 0x1c1810 }), steel = new THREE.MeshStandardMaterial({ color: 0x6f7b84, roughness: 0.5, metalness: 0.6, emissive: 0x101416 });
  const box = (mat, w, h, d, x, y, z, rx = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.x = rx; vmRifle.add(m); return m; };
  const tube = (mat, r0, r1, len, x, y, z, parent = vmRifle) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 14).rotateX(Math.PI / 2), mat); m.position.set(x, y, z); parent.add(m); return m; };
  box(stockMat, 0.06, 0.09, 0.62, 0, -0.01, -0.12); box(stockMat, 0.055, 0.12, 0.3, 0, -0.04, 0.33, -0.12); box(stockMat, 0.06, 0.16, 0.08, 0, -0.14, 0.12, 0.3);
  box(steel, 0.05, 0.05, 0.4, 0, 0.045, 0.02); tube(steel, 0.016, 0.02, 0.95, 0, 0.045, -0.64); tube(dark, 0.026, 0.026, 0.07, 0, 0.045, -1.1);
  tube(dark, 0.034, 0.034, 0.3, 0, 0.125, 0); tube(dark, 0.046, 0.034, 0.08, 0, 0.125, -0.19); tube(dark, 0.034, 0.042, 0.06, 0, 0.125, 0.18);
  box(steel, 0.03, 0.04, 0.03, 0, 0.085, -0.09); box(steel, 0.03, 0.04, 0.03, 0, 0.085, 0.09); box(steel, 0.02, 0.03, 0.02, 0, 0.165, 0);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), new THREE.MeshBasicMaterial({ color: 0x12303c })); lens.position.set(0, 0.125, 0.211); vmRifle.add(lens);
  vmBolt.position.set(0.03, 0.05, 0.14); vmRifle.add(vmBolt);
  { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.014), steel); arm.position.set(0.03, 0, 0); vmBolt.add(arm); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), steel); knob.position.set(0.065, 0, 0); vmBolt.add(knob); }
  // a grenade: a pale steel ball in the fist with a band of ice light and the lamp that blinks once it is thrown.
  const shell = new THREE.MeshStandardMaterial({ color: 0x9aa7ae, roughness: 0.4, metalness: 0.6, emissive: 0x141a1d }), band = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 1.5, 2.1) });
  const ball = (r, x, y, z, parent) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), shell));
    const b = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.03, r * 1.03, r * 0.3, 16), band); g.add(b); return g; };
  const held = ball(0.085, 0, -0.02, 0.04, vmNade); vmNadeLamp.position.set(0, 0.092, 0); held.add(vmNadeLamp); const pin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.03), grey); pin.position.set(0, 0.08, 0); held.add(pin); vmNadeOne = held;
  vmMags.gun = makeMag('gun'); vmMags.m24 = makeMag('m24'); vmMags.gun.name = 'vmSeatGun'; vmMags.m24.name = 'vmSeatM24'; vmFlash.add(vmMags.gun); vmRifle.add(vmMags.m24); vmMags.pistol = makeMag('pistol'); vmMags.pistol.name = 'vmSeatPistol'; vmPistol.add(vmMags.pistol); for (const k of MAG_KINDS) seatMag(vmMags[k], k);
  // the counter: a small lit screen on the back of the receiver, facing your eye; on the M24 on a bracket beside the scope
  for (const [k, parent, w, h, x, y, z, rx] of [['gun', vmFlash, 0.066, 0.05, 0, 0.094, 0.03, -0.25], ['m24', vmRifle, 0.066, 0.05, -0.058, 0.045, 0.02, -0.15]]) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, h + 0.01, 0.012), dark); back.position.set(x, y, z - 0.0065); back.rotation.x = rx; back.name = 'count'; parent.add(back);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), vmCountMat); face.position.set(x, y, z + 0.001); face.rotation.x = rx; face.name = 'count'; parent.add(face); vmFaces.push(face); if (k === 'gun') vmCounter.push([back, back.position.clone()], [face, face.position.clone()]); }
  { const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.3), dark); b.position.set(0, -0.01, -0.06); vmPistol.add(b); const g = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.07), dark); g.position.set(0, -0.11, 0.09); g.rotation.x = 0.25; vmPistol.add(g); } // the handgun, of boxes until its model is here
  vmRifle.visible = vmNade.visible = vmPistol.visible = false; vmGun.add(vmFlash, vmRifle, vmNade, vmPistol);
  vmGun.position.set(0.3, -0.27, -0.55); vmGun.rotation.set(0.05, -0.08, 0); vmGun.scale.setScalar(0.75); vmTurn.add(vmGun); vmMove.add(vmTurn); vmRig.add(vmMove);
}
// gloves: the right one on the grip; the left arm carries the ice blade (or a flag, or holds on)
// pale, so a hand reads against a dark room: a black glove on a black wall was no hand at all
const GLOVE_VM = 0xa9a498, vmGloveMat = new THREE.MeshStandardMaterial({ color: GLOVE_VM, roughness: 0.8, metalness: 0.1, emissive: 0x2a2924 });
export const vmSleeveMat = new THREE.MeshStandardMaterial({ color: 0x4f9fd8, roughness: 0.6 });
/* a pilot's first-person arms (a room with gravity): the same gloves and sleeves rounded, the gloves in the pilot's leather, the sleeves in the suit's slate with a cuff of the
   army's colour at the wrist (vmSleeveMat, which main.js colours). vmPilot swaps them in and out with the bodies' look (pilotLook) */
const GLOVE_PILOT = 0x5c3f2b, vmSuitMat = new THREE.MeshStandardMaterial({ color: PILOT_SUIT, roughness: 0.75, emissive: 0x15181b }), VM_SWAP = [], VM_CUFFS = [], VM_BANDS = [];
/* an operator's first-person arms (the weightless rooms, opLook): the sleeves in the side's camo at a finer scale than on a body (it is a hand's width from the eye), black gloves and the
   armband, dimmed (LIGHT.fp): next to the eye a full-bright band would glare. renderSoldiers sets the camo's colour and the band's, updateViewModel the glove's */
const vmCamo = KP.camo.clone(); vmCamo.repeat.set(5, 5); vmCamo.needsUpdate = true;
const vmCamoMat = new THREE.MeshStandardMaterial({ map: vmCamo, normalMap: KP.weave, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.9 }), vmOpGloveMat = new THREE.MeshStandardMaterial({ color: OP_GLOVE, roughness: 0.7, metalness: 0.1 });
const OP_GLOVE_VM = 0x5b646b; vmOpGloveMat.emissive.setHex(0x1b2126); // (the operator's black glove a shade up in your own view: black on a dark room was no hand at all)
const vmBandMat = new THREE.MeshBasicMaterial(), vmSleeveC = new THREE.Color(CAMO_C[0].cloth);
const vmReg = (m, geo, mat = m.material) => { VM_SWAP.push({ m, box: m.geometry, boxMat: m.material, geo, mat, op: mat === vmSuitMat ? vmCamoMat : vmOpGloveMat }); return m; };
const vmSleeve = (parent, w, len, x, y, z) => { const sl = vmReg(new THREE.Mesh(new THREE.BoxGeometry(w, w, len), vmSleeveMat), new THREE.CylinderGeometry(w * 0.62, w * 0.5, len, 14).rotateX(Math.PI / 2), vmSuitMat); sl.position.set(x, y, z); parent.add(sl);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.6, w * 0.6, 0.05, 14).rotateX(Math.PI / 2), vmSleeveMat); cuff.position.z = -len / 2 + 0.03; cuff.visible = false; sl.add(cuff); VM_CUFFS.push(cuff);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.64, w * 0.64, 0.035, 14, 1, true).rotateX(Math.PI / 2), vmBandMat); band.position.z = len / 2 - 0.07; band.visible = false; sl.add(band); VM_BANDS.push(band); return sl; };
const vmGlove = (w, h, d) => vmReg(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), vmGloveMat), new RoundedBoxGeometry(w, h, d, 3, 0.042));
function vmPilot(on, op = false, body = false) { for (const v of VM_SWAP) { v.m.geometry = on || op ? v.geo : v.box; v.m.material = body && v.op === vmOpGloveMat ? v.op : on ? v.mat : op ? v.op : v.boxMat; } for (const c of VM_CUFFS) c.visible = on; for (const b of VM_BANDS) b.visible = op; }
/* the hands themselves (handmodel.js): a soldier's glove, every finger its own, in one material whose shades are in the mesh. In a glove's units (one is 0.75 m) and in the glove's frame: the palm at the
   middle, the fingers along -Z, the back of the hand up. vmHandOnGrip: a hand closed round a handle that runs along the frame's Z, the first finger toward -Z, the wrist down (-Y) */
const vmHandMat = new THREE.MeshStandardMaterial({ color: GLOVE_VM, vertexColors: true, roughness: 0.82, metalness: 0.04 }), HAND_GEO = handGeometry(HAND_FILE), HAND_U = 1 / 0.75;
export const vmHand = (parent, left = false, pose = null) => { const h = makeHand(HAND_GEO, vmHandMat, left); h.scale.multiplyScalar(HAND_U); if (pose) h.pose(pose); parent.add(h); return h; };
const HAND_ON_GRIP = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, 1), V3(-1, 0, 0), V3(0, -1, 0)));
const handHold = (h, q, at) => { h.quaternion.copy(q); h.position.copy(HAND_GRIP).multiplyScalar(-HAND_U).applyQuaternion(q).add(at); return V3(0, 0, HAND_WRIST * HAND_U).applyQuaternion(q).add(h.position); }; // (puts the handle's middle at `at`; returns where the wrist comes)
const VM_W_GUN = V3(); // the wrist of the hand on the weapon's grip, in the weapon's frame
{ const q = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -0.28).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, -1, 0), V3(1, 0, 0), V3(0, 0, 1))));
  VM_W_GUN.copy(handHold(vmHand(vmGun, false, HAND_POSES.trigger), q, V3(0, -0.125, 0.085))); }
// the right hand with no gun in it: only seen with the weapon on its clip
const vmRight = new THREE.Group(); vmRight.scale.setScalar(0.75); vmRight.position.set(0.3, -0.31, -0.62); vmRight.rotation.set(0.12, -0.15, -0.35); vmRight.visible = false; vmRig.add(vmRight);
const vmRightF = { hand: vmHand(vmRight), k: 0.1, pt: 0 }; // (k: how far shut, 0 to 1; pt: how far the first finger is out, pointing)
const vmSleeves = [null, null]; // each glove's sleeve, drawn longer while the hand is out on what it holds (vmGrip)
// a free glove's own sleeve is a short cuff (VM_SL long, about 9 cm): drawn longer only while the hand is out on a grip, or the forearm raised to the watch
const VM_SL = 0.12;
{ vmSleeves[1] = vmSleeve(vmRight, 0.11, VM_SL, 0, 0, 0.05 + VM_SL / 2); }
const vmRightHand = new THREE.Group(); vmRightHand.add(...vmRight.children); vmRight.add(vmRightHand);
const vmLeft = new THREE.Group(); vmLeft.name = 'vmLeft'; vmLeft.scale.setScalar(0.75); vmRig.add(vmLeft);
const vmLeftF = { hand: vmHand(vmLeft, true), k: 0.5, pt: 0 };
// a first-person sword, in the glove's units (the glove is scaled 0.75, so a unit is 0.75 m), its length along -Z from the glove: the ice blade, the dojo's, in every room. A sword's length
// only ever stretches its blade along -Z, never across, so a blade the rules' length is still a blade a few centimetres wide and not a cone out of the fist
const VM_GRIP = 0.17; // where the blade starts (the guard)
const knifeSteel = new THREE.MeshStandardMaterial({ color: 0xc3d0d8, roughness: 0.3, metalness: 0.45, emissive: 0x27323a }), knifeGrip = new THREE.MeshStandardMaterial({ color: 0x2a3136, roughness: 0.85, emissive: 0x0d1114 }), knifeGroove = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.75, 1.0) });
// a blade's cross-section is a flat diamond: x across its thickness, y across its width, its length along z. `to`: the width at the far end (0 a point)
const diamond = (t, w0, w1, z0, z1) => { const g = new THREE.BufferGeometry(), P = [], q = [[t, 0], [0, 1], [-t, 0], [0, -1]]; for (let i = 0; i < 4; i++) { const [ax, ay] = q[i], [bx, by] = q[(i + 1) % 4], k = w1 / w0; const A = [ax, ay * w0, z0], B = [bx, by * w0, z0], C = [bx * k, by * w1, z1], D = [ax * k, ay * w1, z1]; P.push(...A, ...C, ...B, ...A, ...D, ...C); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g; };
const bar = (x, y, z, at, rx = 0) => new THREE.BoxGeometry(x, y, z).rotateX(rx).translate(...at);
/* a long combat knife, not a sword: one edge (+y) and a thick spine (-y), a broad flat between them, ground to a clip point that rises toward the spine.
   prism: a cross-section (x, y pairs) at z0 drawn on to another at z1, its sides only (the ends are inside the guard or at the point) */
const prism = (a, b, z0, z1) => { const g = new THREE.BufferGeometry(), P = [], n = a.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = [...a[i], z0], B = [...a[j], z0], C = [...b[j], z1], D = [...b[i], z1]; P.push(...A, ...C, ...B, ...A, ...D, ...C); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g; };
const KW = 0.036, KT = 0.011, knifeSec = (w, t, y = 0) => [[t, -w + y], [t * 0.35, w * 0.55 + y], [0, w + y], [-t * 0.35, w * 0.55 + y], [-t, -w + y]];
const KNIFE_BODY = prism(knifeSec(KW, KT), knifeSec(KW * 0.97, KT), 0.36, -0.36), KNIFE_EDGE = bar(0.005, 0.008, 0.72, [0, KW + 0.002, 0]), KNIFE_FULLER = mergeGeometries([-1, 1].map(s => bar(0.003, 0.007, 0.46, [s * KT * 0.95, -KW * 0.45, 0.06])));
const KNIFE_TIP = prism(knifeSec(KW * 0.97, KT), knifeSec(0.001, 0.001, -KW * 0.55), 0.07, -0.11), KNIFE_TIP_EDGE = bar(0.005, 0.008, 0.188, [0, KW * 0.225, -0.02], -0.3);
// THE sword, the one model in every view: your own hand's, a soldier's seen from outside (yours in a replay too), one on a back, one thrown or floating loose. In the glove's units, the guard
// at VM_GRIP along -Z from the glove: [geometry, material, part] where part says how a length moves it: 'fixed' (the grip, rings, pommel, guard), 'body' (stretched along -Z), 'tip' (moved to the point)
const flatGeo = g => g.index ? g.toNonIndexed() : g, atZ = (g, z, x = 0, y = 0) => flatGeo(g).translate(x, y, z);
const KNIFE_PARTS = [
  [atZ(new THREE.CylinderGeometry(0.021, 0.024, 0.26, 10).rotateX(Math.PI / 2), -0.02), knifeGrip, 'fixed'], // (long enough for both hands: twohand.js)
  [mergeGeometries([0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => atZ(new THREE.TorusGeometry(0.0235, 0.004, 6, 12), 0.084 - i * 0.026))), hiltMat, 'fixed'],
  [mergeGeometries([atZ(new THREE.SphereGeometry(0.03, 10, 8), 0.122), atZ(new RoundedBoxGeometry(0.05, 0.12, 0.03, 2, 0.01), -0.163, 0, 0.008)]), knifeGrip, 'fixed'],
  [KNIFE_BODY, knifeSteel, 'body'], [KNIFE_EDGE, edgeMat, 'body'], [KNIFE_FULLER, knifeGroove, 'body'], [KNIFE_TIP, knifeSteel, 'tip'], [KNIFE_TIP_EDGE, edgeMat, 'tip']];
// how far the glove is from the point, in metres: the rules' blade (BLADE.len, hand to point), the one length every view draws; KNIFE_U is that in the glove's units past the guard (a glove unit is 0.75 m)
let KNIFE_REACH = BLADE.len, KNIFE_U = KNIFE_REACH / 0.75 - VM_GRIP;
// the body's stretch and the tip's place for a blade u glove units past the guard (the body is modelled 0.72 long round z 0, the tip round z 0)
const knifeBodyZ = u => -VM_GRIP - (u - 0.14) / 2, knifeBodyS = u => Math.max(0.01, u - 0.14) / 0.72, knifeTipZ = u => -VM_GRIP - u + 0.07;
// a sword as meshes, for a hand of the view model or a loose one
const vmSword = hand => { const g = new THREE.Group(); hand.add(g);
  const ice = new THREE.Group(), edge = new THREE.Group(), tip = new THREE.Group(); g.add(ice); ice.add(edge, tip);
  for (const [geo, mat, part] of KNIFE_PARTS) (part === 'body' ? edge : part === 'tip' ? tip : ice).add(new THREE.Mesh(geo, mat));
  g.userData = { edge, tip, ice, u: -1 }; return g; };
const knifeLength = (g, u) => { const d = g.userData; if (d.u === u) return; d.u = u; d.edge.scale.z = knifeBodyS(u); d.edge.position.z = knifeBodyZ(u); d.tip.position.z = knifeTipZ(u); };
// the same sword for many at once: one instanced mesh a part, every part of sword i placed by knifeAt
// (many at once are seen from metres away: their handle is a few flat sides, not the 1400 triangles the one in your own hand has)
const KNIFE_FAR = [atZ(new THREE.CylinderGeometry(0.021, 0.024, 0.26, 6, 1, true).rotateX(Math.PI / 2), -0.02), mergeGeometries([0, 4, 8].map(i => atZ(new THREE.CylinderGeometry(0.0275, 0.0275, 0.01, 6, 1, true).rotateX(Math.PI / 2), 0.084 - i * 0.026))), mergeGeometries([atZ(new THREE.SphereGeometry(0.03, 6, 4), 0.122), atZ(new THREE.BoxGeometry(0.05, 0.12, 0.03), -0.163, 0, 0.008)])];
const knifeSet = (n, add) => KNIFE_PARTS.map(([full, mat, part], j) => [KNIFE_FAR[j] || full, mat, part]).map(([geo, mat, part]) => { const m = add(mat, n, geo); m.userData.part = part; return m; });
const _kfD = V3(), _kfM = new THREE.Matrix4(), _kfL = new THREE.Matrix4(), _kfS = V3(), _kfQ = new THREE.Quaternion(), _kfR = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), Math.PI / 2), _kfZ = V3(0, 0, -1);
// sword i of set K: the glove at h (the room), turned by q (the model's -Z onto the way it points), its point `reach` metres from the glove, the glove's size sc
function knifeAtQ(K, i, h, q, reach, sc) {
  const g = 0.75 * sc, u = Math.max(0.03, reach / g - VM_GRIP); _kfM.compose(h, q, _kfS.setScalar(g));
  for (const m of K) { const p = m.userData.part; if (p === 'fixed') m.setMatrixAt(i, _kfM); else { if (p === 'body') _kfL.makeScale(1, 1, knifeBodyS(u)).setPosition(0, 0, knifeBodyZ(u)); else _kfL.makeTranslation(0, 0, knifeTipZ(u)); m.setMatrixAt(i, _kfL.premultiply(_kfM)); } }
}
const knifeAt = (K, i, h, d, reach, sc) => knifeAtQ(K, i, h, _kfQ.setFromUnitVectors(_kfZ, d), reach, sc);
// the soldiers' swords, one a soldier (partMeshes knife0, knife1, ...: counted, hidden and sent with the body's parts), and where each was last drawn (drawnBlade)
const KNIFE_KEYS = KNIFE_PARTS.map((_, j) => 'knife' + j), SK = knifeSet(MAX_SOLDIERS, instanced); SK.forEach((m, j) => { partMeshes[KNIFE_KEYS[j]] = m; });
const KNIFE_DRAWN = Array.from({ length: MAX_SOLDIERS }, () => ({ on: false, from: V3(), tip: V3() }));
// soldier i's sword in its glove at h (the room), pointing along d (unit, the room), its point `reach` from the glove
const _skT = V3(), _skD = V3();
// g: the middle of the glove as drawn. The grip goes through it, wherever the arm got to, and the point stays where the rules have it (h, d, reach)
function soldierKnifeIn(i, g, h, d, reach, sc) { _skT.copy(h).addScaledVector(d, reach); _skD.subVectors(_skT, g).normalize(); _skT.copy(g).addScaledVector(_skD, -0.062 * sc); soldierKnife(i, _skT, _skD, _skT.distanceTo(_kfE.copy(h).addScaledVector(d, reach)), sc); }
const _kfE = V3();
function soldierKnife(i, h, d, reach, sc) { knifeAt(SK, i, h, d, reach, sc); rodHide(i); const r = KNIFE_DRAWN[i]; r.on = true; r.from.copy(h).addScaledVector(d, VM_GRIP * 0.75 * sc); r.tip.copy(h).addScaledVector(d, reach); }
// the policemen's swords are not drawn: a rod is, where the sword would be (chaseplay.js reads knifeDrawn)
export const RODS = new Set(), FILMS = { id: -1, at: [0.13, 0.6, 0.4] }, knifeDrawn = i => KNIFE_DRAWN[i]; /* (FILMS: the one who films in the cell, chaseplay.js: his hand is held up before his face, at `at` in his body's frame, and the phone is put in it) */ const rodHide = i => { if (RODS.size && RODS.has(i)) for (const m of SK) m.setMatrixAt(i, HIDE); };
function soldierKnifeHide(i) { for (const m of SK) m.setMatrixAt(i, HIDE); KNIFE_DRAWN[i].on = false; }
// a view-model sword's blade, `u` of the glove's units long from the guard to the point: the ice blade's edge and cone, stretched along -Z only
// (vmLit: how much of that is lit yet, while the blade is drawn at the start of a battle; 1 at every other time)
let vmLit = 1;
const vmEdge = (g, u) => { g.userData.tip.visible = vmLit > 0.12; knifeLength(g, Math.max(0.03, u * vmLit)); };
{
  vmSleeves[0] = vmSleeve(vmLeft, 0.11, VM_SL, 0, 0, 0.05 + VM_SL / 2);
}
// the free-hand glove of vmLeft (its fingers, sleeve, cuff, band, glove) as one group: hidden while the fist holds the sword (vmFist), shown for every other thing the hand does
const vmLeftHand = new THREE.Group(); vmLeftHand.add(...vmLeft.children); vmLeft.add(vmLeftHand);
const _vAp = V3(), VM_Y = V3(0, 1, 0);
// one bone from a to b in the rig's frame (its geometry runs from 0 to 1 along +Y)
function vmBone(m, a, b) { _vAp.subVectors(b, a); const len = _vAp.length(); m.position.copy(a); m.quaternion.setFromUnitVectors(VM_Y, _vAp.divideScalar(Math.max(len, 1e-4))); m.scale.y = len; m.visible = true; }
/* the watch, on the left wrist. Raised (updateViewModel's o.watch) the forearm comes up and lies across the lower left of the view, the screen to your eye, and what the hand holds dips out of the way.
   vmWatchK: how far up it is, 0 to 1. A cut, a throw or a swing has the arm first: it goes at once (in about 50 ms, a fifth of the cut), and the watch comes back after it. The arm's own place is kept aside (vmWatchWas) and given back
   before the next frame's easing, so the raise is laid over every pose and changes none */
export const wristWatch = makeWatch(); vmLeftHand.add(wristWatch.group); // (on the glove's cuff: it goes with the hand)
// tall: how much of the view's height its dial takes, right and up: its middle from the middle of the view, in half heights, whatever the angle of view
const WATCH_UP = { tall: 0.42, right: -1.05, up: -0.55, near: 0.12, along: V3(0.955, 0.1, -0.24), out: V3(0.16, 0.16, 1), secs: 0.26, sleeve: 8, dip: -1.25 }, vmWatchQ = new THREE.Quaternion(), vmWatchP = V3(), vmWatchO = V3(), vmWatchWas = { on: false, p: V3(), q: new THREE.Quaternion(), s: 1, z: 0.2 }; let vmWatchK = 0;
{ const z = WATCH_UP.along.clone().normalize().negate(), y = WATCH_UP.out.clone(); y.addScaledVector(z, -y.dot(z)).normalize(); vmWatchQ.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3().crossVectors(y, z), y, z));
  vmWatchO.set(0, WATCH_AT.y, WATCH_AT.z).multiplyScalar(0.75).applyQuaternion(vmWatchQ).negate(); }
function watchPlace() { const t = Math.tan(camera.fov * Math.PI / 360), d = Math.max(WATCH_UP.near, wristWatch.radius * 0.75 / (WATCH_UP.tall * t)); vmWatchP.set(WATCH_UP.right * t * d * Math.min(1, camera.aspect / 1.6), WATCH_UP.up * t * d, -d).add(vmWatchO); }
/* the raised dial as the page's own canvas, laid exactly over the one on the arm: sharp at any size, and untouched by what is done to the picture (Comic's dots, the bloom). el: the box it is in, as large as the view.
   Only the raised one: the page's canvas is over the whole picture, so at rest, where the gun and the sleeve pass in front of the wrist, it showed through them. There the dial is the one on the arm, and what is nearer hides it */
export function dialOnGlass(el) {
  let on = vmLeftShown() && wristWatch.group.visible; const w = innerWidth, h = innerHeight, s = wristWatch.canvas.width, P = on ? wristWatch.corners(camera, vmLensed).map(([a, b, z]) => { if (z > 1) on = false; return [(a + 1) / 2 * w, (1 - b) / 2 * h]; }) : null;
  // turned away from the eye, or nearly edge on, there is no dial to read
  if (on) { const [p, q, r, t] = P, area = ((r[0] - p[0]) * (t[1] - q[1]) - (t[0] - q[0]) * (r[1] - p[1])) / 2; on = area > 900; }
  const glass = on && vmWatchK > 0.5; wristWatch.onGlass = glass; if (!on) wristWatch.flat = null; if (el.hidden === glass) el.hidden = !glass; if (!on) return; const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = P; wristWatch.flat = [(x1 - x0 + x2 - x3) / 2 / s, (y1 - y0 + y2 - y3) / 2 / s, (x3 - x0 + x2 - x1) / 2 / s, (y3 - y0 + y2 - y1) / 2 / s]; wristWatch.flatTall = Math.hypot(wristWatch.flat[1], wristWatch.flat[3]) * s; if (!glass) return;
  // a square onto four points
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3, q = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / q, k = (dx1 * dy3 - dx3 * dy1) / q;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, c = y1 - y0 + g * y1, d = y3 - y0 + k * y3; wristWatch.canvas.style.transform = `matrix3d(${[a / s, c / s, 0, g / s, b / s, d / s, 0, k / s, 0, 0, 1, 0, x0, y0, 0, 1].join()})`;
}
// a point of the room where the view model's shader draws it (vmDepthMat's lens, the same sums), in the camera's -1 to 1: the dial laid on the page goes where the arm is drawn
const _vl4 = new THREE.Vector4();
function vmLensed(p, cam) { p.applyMatrix4(cam.matrixWorldInverse); const L = VM_LENS.value, h = Math.max(0.03, 0.1 - p.z), s = L.z * (L.y + L.x) / L.y * (1 + L.w / (h * h)); _vl4.set(p.x * s, p.y * s, p.z - L.x, 1).applyMatrix4(cam.projectionMatrix); return p.set(_vl4.x / _vl4.w, _vl4.y / _vl4.w, _vl4.z / _vl4.w); }
export const watchUp = () => vmWatchK, vmLeftShown = () => vmLeft.visible && viewModel.visible;
const VM_BLADE = V3(0.75, -0.15, Math.PI / 2); // held point up and forward, its flat to the eye (the edges up and down, as Mordhau's and Chivalry 2's are held), so it reads as a blade and not a sliver
const VM_POINT = V3(0, 0, -1), _vmq = new THREE.Quaternion(), _vfx = V3(), _vfy = V3(), _vfz = V3(), _vfm = new THREE.Matrix4();
// the blade along d (the rig's frame) with its flat to the eye, the widest the blade can look, and its edge (+Y) on the side of `lead`: the way a cut goes, or away from you at rest
const vmFlatQ = (d, at, lead) => { _vfz.copy(d).negate(); _vfx.copy(at).negate().addScaledVector(_vfz, at.dot(_vfz)); if (_vfx.lengthSq() < 1e-8) _vfx.set(1, 0, 0).addScaledVector(_vfz, -_vfz.x); _vfx.normalize(); _vfy.crossVectors(_vfz, _vfx); if (_vfy.dot(lead) < 0) { _vfy.negate(); _vfx.negate(); } return _vmq.setFromRotationMatrix(_vfm.makeBasis(_vfx, _vfy, _vfz)); };
 const vmBlade = vmSword(vmLeft); vmBlade.rotation.set(VM_BLADE.x, VM_BLADE.y, VM_BLADE.z);
/* the hand on your own sword, first person: a right hand closed round the grip. A child of the sword, so it goes wherever the hilt goes. Its own frame (vmFist): -z along the blade to the point,
   -y the way to the wrist, and so, on a right hand, -x its back and +x the side the fingers and the thumb come round to. Each frame it turns about the grip until the wrist faces the elbow */
const vmFist = new THREE.Group(); vmFist.position.z = -0.082; vmBlade.add(vmFist);
// the other hand's, below it on the same grip, while both are on it (o.two); it is the other hand, so the mirror of this one
const vmFist2 = new THREE.Group(); vmFist2.position.z = 0.04; vmFist2.visible = false; vmBlade.add(vmFist2); const vmFists = new Set([vmFist, vmFist2]);
const vmFistWrist = handHold(vmHand(vmFist, false, HAND_POSES.grip), HAND_ON_GRIP, V3()); handHold(vmHand(vmFist2, false, HAND_POSES.grip), HAND_ON_GRIP, V3());
// turn the fist about the grip until its wrist faces `to` (the rig's frame)
const _vfF = V3();
function vmFistTurn(to, fist = vmFist) { vmBlade.updateWorldMatrix(true, false); vmRig.updateWorldMatrix(true, false); vmBlade.worldToLocal(vmRig.localToWorld(_vfF.copy(to))); if (Math.hypot(_vfF.x, _vfF.y) > 1e-4) fist.rotation.set(0, 0, Math.atan2(_vfF.x, -_vfF.y)); }
/* your own arms: upper arm, elbow, forearm, in the suit the others see you in (pilot.js's forearm: a hard guard with the army's stripe on it, a leather cuff at the wrist). With the knife out the arm
   starts at your own body's shoulder, where renderSoldiers draws it, so looking down you follow it from the hand to where it joins you; the hands with the gun keep a shoulder under the view's corner,
   as their lens is not the room's (VM_LENS). A lathe turned from a profile: radius at a share of the bone, joint to joint */
const vmLathe = P => new THREE.LatheGeometry(P.map(([t, r]) => new THREE.Vector2(r, t)), 18);
const vmGuardMat = new THREE.MeshStandardMaterial({ color: 0x4b525a, roughness: 0.55, metalness: 0.35 }), vmLeatherMat = new THREE.MeshStandardMaterial({ color: 0x2c3236, roughness: 0.85 });
const VM_FA = { upper: 0.36, fore: 0.34, wrist: vmFistWrist };
const vmArmBuild = () => { const part = (geo, mat = vmSleeveMat, reg = true) => { const m = reg ? vmReg(new THREE.Mesh(geo, mat), geo, mat === vmSleeveMat ? vmSuitMat : mat) : new THREE.Mesh(geo, mat); m.visible = false; vmRig.add(m); return m; };
  const fore = part(vmLathe([[-0.02, 0.03], [0, 0.05], [0.1, 0.06], [0.28, 0.063], [0.6, 0.052], [0.82, 0.042], [0.9, 0.04], [0.97, 0.036], [1, 0.028]]));
  const on = (P, mat) => { const m = new THREE.Mesh(vmLathe(P), mat); fore.add(m); return m; };
  on([[0.24, 0.06], [0.25, 0.071], [0.5, 0.066], [0.76, 0.055], [0.77, 0.046]], vmGuardMat); on([[0.43, 0.064], [0.435, 0.0705], [0.53, 0.0675], [0.535, 0.062]], vmSleeveMat); on([[0.86, 0.039], [0.865, 0.0445], [0.95, 0.042], [0.955, 0.036]], vmLeatherMat);
  const up = part(vmLathe([[-0.05, 0.02], [0, 0.062], [0.12, 0.074], [0.4, 0.071], [0.8, 0.06], [0.97, 0.056], [1, 0.03]])), el = part(new THREE.SphereGeometry(0.058, 16, 12)), pad = part(new RoundedBoxGeometry(0.086, 0.1, 0.05, 2, 0.02), vmGuardMat, false);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.1, 18, 1, true), vmBandMat); band.position.y = 0.4; band.visible = false; up.add(band); VM_BANDS.push(band); // (a child of the upper arm: shown with it, in the operator's look)
  return { fore, up, el, pad }; };
// [0] the view's left arm, [1] its right. gun: where the shoulder is while the hands are not in the room's own space
const vmArmSets = [vmArmBuild(), vmArmBuild()], VM_SIDE = [{ gun: V3(-0.5, -0.95, 0.02), pole: V3(-0.9, -0.5, 0.35) }, { gun: V3(0.62, -1.05, 0.02), pole: V3(0.9, -0.5, 0.35) }];
const _faS = V3(), _faP = V3(), _faW = V3(), _faE = V3(), _faH = V3(), _faD = V3(), VM_POLE = V3(0.8, -1, -0.25);
// your own shoulder in the rig's frame (side 0 the view's left): the drawn body's, wherever you look; and the way its elbow hangs, out, down and a little back, which is the body's too
function vmShoulder(me, side, out, pole) {
  const sx = side ? -vmM : vmM; vmRig.updateWorldMatrix(true, false); ownBodyAt(me, _vfF); out.copy(SHOULDER[sx < 0 ? 0 : 1]).applyQuaternion(me.rq || me.q).add(_vfF); vmRig.worldToLocal(out);
  vmRig.getWorldQuaternion(_vsQ).invert(); mirX(pole.set(VM_POLE.x * sx, VM_POLE.y, VM_POLE.z).normalize().applyQuaternion(me.rq || me.q).applyQuaternion(_vsQ), vmM < 0);
  // looking up, the body's shoulder is out of sight and an arm from it to a hand before your eye goes through the eye: it hangs from where the shoulder is when you look level, under the view
  const u = clamp(camera.getWorldDirection(_vsd).dot(me.up) / 0.4, 0, 1); if (u > 0) { const S = SHOULDER[side ? 0 : 1], x = side ? 1 : -1; out.lerp(_vsd.set(x * Math.abs(S.x), S.y - FP_BODY.down - EYE, FP_BODY.back - S.z), u); pole.lerp(_vsd.set(0.8 * x, -1, 0.25).normalize(), u).normalize(); } }
// the gun's arm with a rope made fast to its wrist: the elbow is out to the side, so the arm is in the view from the wrist out. vmHaul: how far, 0 to 1
const VM_HAUL = { at: V3(0.98, -0.62, -0.04), pole: V3(1, 0.12, 0), lift: 0.075, cord: 0.8 }; let vmHaul = 0;
// the arm of one side to the wrist at local point w of object src (null: no arm). me: the soldier whose own shoulder it hangs from, or null for the gun's. k: how thick
function vmArmTo(side, src, w, k = 1, me = null) {
  const A = vmArmSets[side]; if (!src) { A.fore.visible = A.up.visible = A.el.visible = A.pad.visible = false; return; }
  const V = VM_SIDE[side]; if (me) vmShoulder(me, side, _faS, _faP); else { _faS.copy(V.gun); _faP.copy(V.pole); if (vmCuffK > 0) { const C = VM_CUFFED, x = side ? 1 : -1; _faS.lerp(_faD.set(x * C.sh.x, C.sh.y, C.sh.z), vmCuffK); _faP.lerp(_faD.set(x * C.pole.x, C.pole.y, C.pole.z), vmCuffK); } } // (in handcuffs the elbows are in, at his sides, and the forearms come up the middle)
  if (me && (vmReach > 0.01 || Math.abs(vmLean) > 0.01)) { const own = (side === 1) === (vmArm > 0) ? 1 : -1; _faS.z -= (own > 0 ? 0.1 : -0.05) * vmReach; _faS.x += 0.07 * vmLean * vmWay * vmArm; } // the body is behind the blow: the sword's shoulder goes in with it, the other goes back, and both turn the way it went
  if (src === vmGun && vmHaul > 0) { _faS.lerp(VM_HAUL.at, vmHaul); _faP.lerp(VM_HAUL.pole, vmHaul); }
  const len = me ? 1 : 1.37;
  for (let n = vmFists.has(src) ? 2 : 1; n > 0; n--) { // (the fist turns to face the elbow, and the elbow follows the wrist: twice settles it)
    src.updateWorldMatrix(true, false); vmRig.updateWorldMatrix(true, false); vmRig.worldToLocal(src.localToWorld(_faW.copy(w)));
    if (src === vmFist2) _faS.y = Math.min(_faS.y, _faW.y - 0.3); /* (the second hand's arm comes up from under the view, never across it) */ const st = Math.max(len, _faW.distanceTo(_faS) / (VM_FA.upper + VM_FA.fore - 0.004)); solveArm(_faS, _faW, _faP, VM_FA.upper * st, VM_FA.fore * st, _faE, _faH); if (n > 1) vmFistTurn(_faE, src); }
  vmBone(A.up, _faS, _faE); vmBone(A.fore, _faE, _faW); A.up.scale.x = A.up.scale.z = A.fore.scale.x = A.fore.scale.z = k; A.el.position.copy(_faE); A.el.scale.setScalar(k); A.el.visible = true;
  // the pad on the point of the elbow, along the forearm
  _faD.subVectors(_faE, _faS).normalize().addScaledVector(_vAp.subVectors(_faE, _faW).normalize(), 1).normalize(); A.pad.position.copy(_faE).addScaledVector(_faD, 0.045 * k); A.pad.quaternion.setFromUnitVectors(VM_FWD, _faD); A.pad.scale.setScalar(k); A.pad.visible = true;
}
const VM_W_FREE = V3(0, 0, HAND_WRIST * HAND_U);
/* your own hand on a rope: a fist closed round it, up in the view on its own side, the rope going up out of the picture through it and a short tail under it (renderLines draws both from here). The hand is the free one: with a gun or a
   sword the other, whichever rope it is, as the others see you; with both hands free each has its own. Its frame is the sword fist's: -z along the rope, -y to the wrist. Nothing here touches the camera */
const vmRopeFists = [0, 1].map(i => { const g = new THREE.Group(); g.scale.set(i ? 0.75 : -0.75, 0.75, 0.75); g.visible = false; vmRig.add(g); handHold(vmHand(g, false, HAND_POSES.grip), HAND_ON_GRIP, V3()); return g; }), vmRopeOf = [null, null], vmRopeK = [0, 0], vmCuffOf = [null, null];
// a second rope, with a weapon in that hand: three turns of the cord round the wrist and a clip it runs from. +Y along the arm, +X to the clip
const VM_CORD = { r: 0.0475, at: 0.905, clip: 0.066 }, vmCordMat = new THREE.MeshStandardMaterial({ color: 0xcfcab8, roughness: 0.9 }), vmClipMat = new THREE.MeshStandardMaterial({ color: 0x39424a, roughness: 0.4, metalness: 0.5 });
const vmCuffs = [0, 1].map(() => { const g = new THREE.Group(); for (let k = -1; k < 2; k++) { const m = new THREE.Mesh(new THREE.TorusGeometry(VM_CORD.r, 0.0062, 8, 28), vmCordMat); m.rotation.x = Math.PI / 2 + 0.07; m.position.y = k * 0.0185; g.add(m); }
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(VM_CORD.r, VM_CORD.r, 0.064, 20, 1, true), vmLeatherMat)); // (on a dark cuff, so pale cord on a pale sleeve is seen)
  const c = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.0045, 6, 16), vmClipMat); c.scale.set(1.3, 1, 1); c.position.x = VM_CORD.clip - 0.013; g.add(c); g.visible = false; vmRig.add(g); return g; });
const _rfD = V3(), _rfE = V3(), _rfX = V3(), _rfP = V3(), _rfM = new THREE.Matrix4(), _rfQ = new THREE.Quaternion(), ROPE_FIST = { x: 0.23, y: -0.14, z: -0.56 };
function vmRopeHands(o, show, fist, fa, dt) {
  const s = o.me, ok = show && s && !pilotOn && !o.frozen && !o.zombie && !o.hold && !o.grab && !o.crawl && !o.carry && !o.mounted && !o.scoped && vmWatchK <= 0.02 && vmHandOn < 0.3 && !vmTaking() && vmSignW < 0.3, freeS = fist ? 1 - fa : 0;
  const L1 = s && s.line, L2 = s && s.line2, free = o.free ? 0 : freeS ? 1 : -1; vmCuffOf[0] = vmCuffOf[1] = null; let haul = false;
  for (let i = 0; i < 2; i++) { const side = i ? 1 : -1, F = vmRopeFists[i]; let l = null; if (ok && !(fist && vmTwo > 0.3)) { if (L1 && ropeArm(L1, L2, free * vmM) === side * vmM) l = L1; else if (L2 && ropeArm(L2, L1, free * vmM) === side * vmM) l = L2; if (l && !inFist(side, free)) { vmCuffOf[i] = l; if (!fist) haul = true; l = null; } }
    vmRopeOf[i] = l; if (!l) { F.visible = false; vmRopeK[i] = 0; continue; }
    const first = vmRopeK[i] === 0; vmRopeK[i] = Math.min(1, vmRopeK[i] + dt / 0.09); const k = 1 - Math.exp(-dt * 20);
    vmRig.updateWorldMatrix(true, false); vmRig.worldToLocal(_rfD.copy(l.body ? l.body.rpos || l.body.pos : l.wraps && l.wraps.length ? l.wraps[l.wraps.length - 1].at : l.at));
    _rfP.set(side * ROPE_FIST.x, ROPE_FIST.y, ROPE_FIST.z); _rfD.sub(_rfP).normalize(); { const b = clamp((_rfD.z + 0.25) / 0.7, 0, 1); _rfP.x += side * 0.2 * b; _rfP.y -= 0.2 * b; } /* (what it holds is behind him: the hand goes low and wide, and the rope passes beside the face, not through it) */ _rfP.x += 0.07 * _rfD.x; _rfP.y += 0.07 * _rfD.y - 0.3 * (1 - vmRopeK[i]) ** 2; _rfP.z += 0.05 * Math.min(0.4, _rfD.z); // (it gives a little the way the rope pulls, and comes up from under the view as it is thrown)
    if (first) F.position.copy(_rfP); else F.position.lerp(_rfP, k);
    _rfE.set(side * 0.42, -0.62, -0.18).sub(F.position); _rfE.addScaledVector(_rfD, -_rfE.dot(_rfD)); if (_rfE.lengthSq() < 1e-4) _rfE.set(side, 0, 0).addScaledVector(_rfD, -side * _rfD.x); _rfE.normalize().negate(); _rfD.negate(); _rfX.crossVectors(_rfE, _rfD); _rfQ.setFromRotationMatrix(_rfM.makeBasis(_rfX, _rfE, _rfD)); if (first) F.quaternion.copy(_rfQ); else F.quaternion.slerp(_rfQ, 1 - Math.exp(-dt * 30));
    F.visible = true; if (vmBlade.visible || fist) vmRight.visible = false; else if (!i || !vmGun.visible) (i ? vmRight : vmLeft).visible = false; /* (this fist is that hand: with the sword out the free hand is vmRight, whichever side it is on, and the sword is on vmLeft) */ vmArmTo(i, F, VM_FA.wrist, fist ? 1 : 0.8, null); }
  vmHaul = !show ? 0 : clamp(vmHaul + (haul ? dt : -dt) / 0.14, 0, 1); if (vmHaul < 1 && haul && vmHaul > 0 || vmHaul > 0 && vmGun.visible) vmArmTo(1, vmGun, VM_W_GUN, 0.8, null);
  for (let i = 0; i < 2; i++) { const g = vmCuffs[i], l = vmCuffOf[i], A = vmArmSets[i]; if (!l || !A.fore.visible) { g.visible = false; continue; } // (on the arm as it was just drawn)
    const k = A.fore.scale.x; _rfE.set(0, 1, 0).applyQuaternion(A.fore.quaternion); g.position.copy(A.fore.position).addScaledVector(_rfE, A.fore.scale.y * (fist ? VM_CORD.at : VM_HAUL.cord));
    vmRig.worldToLocal(_rfD.copy(ropeEnd(l))).sub(g.position).normalize(); _rfX.crossVectors(_rfE, vmRig.worldToLocal(camera.getWorldPosition(_rfP)).sub(g.position)).normalize(); const d = _rfD.dot(_rfX); if (!g.visible) g.userData.s = d < 0 ? -1 : 1; else if (d * g.userData.s < -0.15) g.userData.s = -g.userData.s; _rfD.copy(_rfX).multiplyScalar(g.userData.s); /* (the clip is on the edge of the arm as the eye sees it, the side the rope goes to: on the near or the far face the arm would hide the rope's end) */ _rfX.crossVectors(_rfD, _rfE); g.quaternion.setFromRotationMatrix(_rfM.makeBasis(_rfD, _rfE, _rfX)); g.scale.setScalar(fist ? k : k * 1.12); g.visible = true; } // (on the gun's arm it is higher up, clear of the stock, where the sleeve is wider)
}
// where the rope one of your own hands holds leaves it, in the room: the place in the world that is on the screen where the hand is drawn (the view model has a lens of its own, VM_LENS)
function vmRopeFrom(l, out) {
  let g = null, c = null; if (pilotOn && !viewModel.visible) return -1; const vm = viewModel.visible;
  for (let i = 0; i < 2; i++) { if (vmRopeOf[i] === l && vmRopeFists[i].visible) g = vmRopeFists[i]; if (vmCuffOf[i] === l && vmCuffs[i].visible) c = vmCuffs[i]; } const held = !!g && vm;
  if (!g && !c && !pilotOn) { const F = vmRopeFists, R = l.side * vmM > 0; g = F[0].visible ? F[0] : F[1].visible ? F[1] : vmFist2.visible ? vmFist2 : vmRight.visible && (vmFist.visible || R) ? vmRight : vmLeft.visible && !vmFist.visible ? vmLeft : null; } // (that hand is busy, on a wall or a body: the rope is in it all the same)
  if (!vm || !g && !c && !pilotOn) { out.set(l.side * 0.25, -0.6, -0.22).applyMatrix4(camera.matrixWorld); return 0; } // no hand in the picture (the eye at a scope, the watch up): it comes from under the view
  if (c) { c.updateWorldMatrix(true, false); c.localToWorld(out.set(VM_CORD.clip, 0, 0)); } else if (g) { g.updateWorldMatrix(true, false); g.getWorldPosition(out); } else return -1;
  out.applyMatrix4(camera.matrixWorldInverse); const L = VM_LENS.value, h = Math.max(0.03, 0.1 - out.z), k = L.z * (L.y + L.x) / L.y * (1 + L.w / (h * h)); out.x *= k; out.y *= k; out.z -= L.x; out.applyMatrix4(camera.matrixWorld); return held ? 1 : 0; }
// a free hand on its arm: the wrist bends as far as a wrist does (WRIST_MAX) and past that the glove turns to follow the forearm, about the wrist. g: the glove's own group, inside the hand the poses move
const WRIST_MAX = 0.45, _wrQ = new THREE.Quaternion();
function vmWristTo(g, side) {
  g.quaternion.identity(); g.position.set(0, 0, 0); if (!vmArmSets[side].fore.visible) return;
  g.parent.worldToLocal(vmRig.localToWorld(_vfF.copy(vmArmSets[side].el.position))).sub(VM_W_FREE).normalize(); const a = Math.acos(clamp(_vfF.z, -1, 1)); if (a <= WRIST_MAX) return;
  g.quaternion.slerp(_wrQ.setFromUnitVectors(Z_AX, _vfF), (a - WRIST_MAX) / a); g.position.copy(VM_W_FREE).sub(_vfF.copy(VM_W_FREE).applyQuaternion(g.quaternion)); }
// the carried flag in your own hand: the pole leans out to the left and the cloth flies on its far side, so the flag stays in the corner of the view and the middle is clear
const vmFlag = new THREE.Group(); vmLeft.add(vmFlag); vmFlag.rotation.z = 0.4;
{ const p = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), hiltMat); p.position.y = 0.35; vmFlag.add(p);
  const c = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.27), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); c.position.set(-0.21, 0.66, 0); vmFlag.add(c); vmFlag.userData.cloth = c; }
// first-person arms, driven from the pilot's state: o = { blade, carry, flagColor, zombie, frozen, grab, crawl, hold, guard, reach, slashT, throwT, out }
// reach: handcue.js's grab state. 'reach' or 'near': the free hand goes out open in front of you ('near' half shut). The guard comes before the grip: on a wall with the guard up the blade stands across the view and the other hand holds on
const VM_REST = { p: V3(-0.3, -0.31, -0.62), r: V3(0.12, 0.15, 0.35) };
/* the knife in your own view (notes/research-fp-melee.md: how shipped games frame it). It is drawn in the room's own perspective at its own size (VM_LENS), so the arm can start at your body's
   shoulder. At rest the fist is low on the right and the blade stands up from it, leaning in, clear of the crosshair.
   In a cut the POINT is where the rules' point is on the screen, so what you see is what cuts; but the rules' blade is a spoke straight out of the shoulder, which halfway through points away from
   the eye and is seen as a dot. So the hand is the view's own: it goes the way the point goes but less far, and the blade runs from it to the point, seen from the side all the way across.
   The cut over, the blade stays a moment where it ended and the hand goes home from there; it does not follow the rules' blade back through the view.
   Where it is, the way it points and the way its edge faces are eased here (vmK), in the rig's frame */
const VM_KNIFE = { h: V3(0.31, -0.33, -0.56), d: V3(-0.14, 0.86, -0.5).normalize(), e: V3(-0.6, 0, -0.8), guard: { h: V3(0.36, -0.2, -0.56), d: V3(-0.95, 0.24, -0.2).normalize(), e: V3(0, 1, -0.4) }, swing: { h: V3(0.19, -0.28, -0.42), wide: 0.42, tall: 0.22, least: -0.36, out: 0.22, lift: 0.26, arch: 0.24, turn: 0.75, right: 1.16, left: 1.32, low: 0.3, floor: 0.7, up: 0.13, across: 0.5, inward: 0.45 }, hold: 3, cut: 60, home: 14, soft: 0.1 };
// two: both hands on it, held before the right shoulder, up, ready to come down. pass: seconds the sword takes from one hand to the other, and where they meet, the blade up
const VM_TWO = { h: V3(0.17, -0.25, -0.5), d: V3(0.16, 0.95, -0.2).normalize(), e: V3(-0.2, 0, -1), near: 0.72 }, VM_PASS = { t: 0.3, h: V3(0, -0.24, -0.5), d: V3(0, 0.96, -0.28).normalize() };
/* the guard, by the side it faces (sim's guardG: right and up as you look): the blade square to that side, moved toward it, across the cut. Its middle is where the look is, a little to the side, so all of it is in the view.
   knock: thrown down and out by a blow it could not hold, for the second it is of no use */
const VM_KNOCK = { h: V3(0.44, -0.42, -0.4), d: V3(0.78, 0.1, -0.62).normalize(), e: V3(-0.4, 0.8, -0.4) };
function vmGuardPose(gx, gy, two) {
  let bx = -gy, by = gx; if (by < -0.01 || (Math.abs(by) <= 0.01 && bx > 0)) { bx = -bx; by = -by; } // (the hand at the low end, or at the sword's own side)
  vmSw.h.set(0.05 + gx * 0.13 - bx * 0.33, clamp(-0.07 + gy * 0.13 - by * 0.3, -0.36, 0.14), -0.56); if (two) vmSw.h.x *= 0.8; vmSw.d.set(bx, by, -0.2).normalize(); vmSw.e.set(gx, gy, -0.5);
}
let vmTwo = 0, vmArm = 1, vmPass = 1, vmDrawn2 = false, vmBack = 9, vmP = 0, vmWay = 0, vmLean = 0, vmReach = 0; // vmTwo: how far the second hand has come, 0 to 1. vmArm: the arm the sword is on, 1 the right, -1 the left. vmPass: how far through passing it over, 1 when it is not
const vmSw = { h: V3(), d: V3(), e: V3(), on: false, swing: false }, vmK = { h: V3(), d: V3(0, 1, 0), e: V3(-1, 0, 0), on: false }, _vsQ = new THREE.Quaternion(), _vsT = V3(), _vsD = V3();
// a level cut (d: 1 to the right, -1 to the left): the point seen along t, the hand carried round the shoulder. p: how far through its whole arc, -1 drawn back, 0 the middle, 1 followed through
function vmLevelPose(t, d, p) {
  // on the hand's own side the point runs a little over the rules' line, and a little over it through the middle: flat, the blade was seen end on there, a stub
  t.normalize(); const S = VM_KNIFE.swing, u = clamp((0.25 + t.x) / 0.5, 0, 1), arch = Math.cos(p * Math.PI / 2); t.y += Math.abs(d.x) * (S.lift * u * u * (3 - 2 * u) + S.arch * arch); t.normalize();
  // a cut going down would take the point, and the hand after it, under the edge of the view for the rest of the swing: low in the view the point slows and stops short of the edge
  if (t.y < 0) { const w = Math.min(1, -t.y / 0.4); t.z += (Math.min(t.z, -0.6) - t.z) * w; const s = t.y / t.z; if (t.z < 0 && s > S.low) t.y = t.z * (S.low + (S.floor - S.low) * (1 - Math.exp(-(s - S.low) / (S.floor - S.low)))); t.normalize(); }
  // and there the blade lies across the view, not away from you, where it was a stub: the point goes over to the left, or, where the low end of the cut is on the right, the hand comes in from there
  // the widest of it stays in the view, both ways: past `turn` radians to a side the point slows and stops by the edge
  { const az = Math.atan2(t.x, -t.z), w = Math.abs(az), T = az > 0 ? S.right : S.left; if (w > S.turn) { const n = (S.turn + (T - S.turn) * (1 - Math.exp(-(w - S.turn) / (T - S.turn)))) * Math.sign(az), f = Math.hypot(t.x, t.z); t.x = f * Math.sin(n); t.z = -f * Math.cos(n); } }
  t.x -= S.arch * arch * Math.abs(d.y);
  const dn = clamp(-t.y / 0.45, 0, 1) * Math.abs(d.y), side = Math.max(0, d.y < 0 ? d.x : -d.x), right = side > 0.45; t.x += right ? S.across * 0.5 * dn : -S.across * dn * clamp((t.x + 0.75) / 0.6, 0, 1); t.normalize(); // (one or the other, whole: half of each left the blade pointing straight away, behind the fist)
  // the arm swings it: the hand goes round the shoulder the way the blade goes, from one side of the view to the other, farthest from you in the middle. (It used to stay where it was and the blade turned about the wrist, like a wiper)
  const s = Math.sin(p * Math.PI / 2); vmSw.h.copy(S.h); vmSw.h.x += d.x * s * (d.x * s > 0 ? 0.8 : 1) * S.wide - (right ? S.inward * dn : 0); vmSw.h.y = Math.max(S.least, vmSw.h.y + d.y * s * S.tall) + S.up * dn; vmSw.h.z -= S.out * arch;
  // the point: on its line from the eye, a blade's length from the hand
  const b = t.dot(vmSw.h), q = b * b - vmSw.h.lengthSq() + KNIFE_REACH * KNIFE_REACH; vmSw.d.copy(t).multiplyScalar(b + Math.sqrt(Math.max(0, q))).sub(vmSw.h).normalize(); vmSw.e.copy(d);
}
/* the strikes that are not level, as poses a swordsman goes through and not a line the point is led along: [hand, blade] drawn back, at the blow, and followed through, in the rig's frame. down: up over the right
   shoulder, the arm out at the blow, across the body to the left hip. left: the same from wider, right to left. right: the backhand, from the left shoulder down to the right. A rising cut is the same one the other way */
const VM_STRIKE = Object.fromEntries(Object.entries({
  down: [[0.33, 0.09, -0.42], [0.2, 0.9, 0.2], [0.2, -0.1, -0.7], [-0.32, 0.52, -0.79], [-0.12, -0.35, -0.57], [-0.9, -0.24, -0.34]],
  left: [[0.46, 0.05, -0.42], [0.58, 0.8, 0.14], [0.19, -0.13, -0.69], [-0.44, 0.45, -0.78], [-0.21, -0.33, -0.54], [-0.95, -0.16, -0.28]],
  over: [[0.27, -0.03, -0.5], [0.12, 0.74, 0.66], [0.17, -0.02, -0.68], [-0.1, 0.8, -0.58], [-0.02, -0.36, -0.58], [-0.62, -0.5, -0.5]], // struck forward with both hands: from over the head, down through the middle
  stab: [[0.32, -0.2, -0.3], [-0.14, 0.16, -0.97], [0.22, -0.2, -0.54], [-0.16, 0.2, -0.96], [0.14, -0.2, -0.76], [-0.14, 0.24, -0.96]], // and with one: the point stays on the crosshair and the arm drives it out
  right: [[-0.2, -0.04, -0.43], [-0.82, 0.58, 0.16], [0.13, -0.15, -0.69], [0, 0.6, -0.8], [0.44, -0.33, -0.5], [0.9, 0.12, -0.38]],
}).map(([k, P]) => [k, P.map((v, i) => i % 2 ? V3(...v).normalize() : V3(...v))]));
const _s3 = V3(), _sh0 = V3(), _sd0 = V3();
// through three poses at q (-1, 0, 1), into out
const vmThrough = (P, i, q, out) => out.copy(P[i]).multiplyScalar(q * (q - 1) / 2).addScaledVector(P[i + 2], 1 - q * q).addScaledVector(P[i + 4], q * (q + 1) / 2);
function vmStrikePose(P, up, p) { // the hand goes first and the blade whips after it: the wrist turns over at the blow
  const lead = Math.cos(p * Math.PI / 2), a = clamp(p + 0.2 * lead, -1, 1), b = clamp(p - 0.18 * lead, -1, 1); vmThrough(P, 0, up ? -a : a, vmSw.h); vmThrough(P, 1, up ? -b : b, vmSw.d).normalize(); }
// the pose of a cut going the way d (unit, the rig's frame), p of the way through: the two of the eight ways it lies between, mixed
function vmCutPose(d, p) {
  vmP = p; vmWay = d.x;
  const at = Math.atan2(d.y, d.x) / (Math.PI / 4), i0 = Math.floor(at), w = at - i0;
  const one = i => { i = ((i % 8) + 8) % 8; // 0 right, 1 up right, 2 up, ... 7 down right
    if (i % 4 === 0) { const g = ARC.angle * Math.PI / 180, ph = p * (g / 2 + (ARC.back + ARC.follow) / 2 * Math.PI / 180) + (ARC.follow - ARC.back) / 2 * Math.PI / 180, sx = i ? -1 : 1; vmLevelPose(_s3.set(ARC.side + sx * Math.sin(ph) * bladeLen, -ARC.drop, -Math.cos(ph) * bladeLen), _sd1.set(sx, 0, 0), p); return; }
    vmStrikePose(i === 6 || i === 2 ? VM_STRIKE.down : i === 5 || i === 1 ? VM_STRIKE.left : VM_STRIKE.right, i < 4, p); };
  one(i0); if (w > 1e-3) { _sh0.copy(vmSw.h); _sd0.copy(vmSw.d); one(i0 + 1); vmSw.h.lerpVectors(_sh0, vmSw.h, w); vmSw.d.lerpVectors(_sd0, vmSw.d, w); if (vmSw.d.lengthSq() < 1e-4) vmSw.d.copy(_sd0); vmSw.d.normalize(); }
  vmSw.e.copy(d);
}
const _sd1 = V3();
// o: updateViewModel's. us, ut: how far a plain cut (a world without the swing) and a throw are. jolt: a blow taken on the guard. Leaves vmLeft and vmBlade posed
function vmKnifePose(o, us, ut, jolt, dt) {
  const me = o.me, a = me ? shownArc(me) : null, sd = o.side * vmM < 0 ? -1 : 1; let rate = VM_KNIFE.home, live = false; vmSw.swing = false;
  vmTwo += ((o.two ? 1 : 0) - vmTwo) * (1 - Math.exp(-dt * 16)); if (!o.two && vmTwo < 0.01) vmTwo = 0;
  if (vmPass >= 1 && sd !== vmArm) vmPass = 0; // (it has changed hands: they meet in the middle, and the other arm carries it on)
  if (a && arcPose(me, me.rpos || me.pos)) { const at = arcTick(a) - a.t0, end = a.back ? a.back.e + RECOIL.stop + RECOIL.out + RECOIL.home * 0.5 : (a.ticks ?? ARC.ticks) + ARC.followTicks; vmSw.swing = at < end + VM_KNIFE.hold; live = at < end;
    if (live) { camera.getWorldPosition(_vsT); vmRig.updateWorldMatrix(true, false); vmRig.getWorldQuaternion(_vsQ).invert(); mirX(_vsT.subVectors(_pose.tip, _vsT).applyQuaternion(_vsQ), vmM < 0); mirX(_vsD.fromArray(a.d).applyQuaternion(_vsQ), vmM < 0); _vsD.z = 0; if (_vsD.lengthSq() < 1e-6) _vsD.set(-1, 0, 0); { const g = a.ang ?? ARC.angle * Math.PI / 180, end = (ARC.back + ARC.follow) / 2 * Math.PI / 180, mid = g / 2 + (ARC.follow - ARC.back) / 2 * Math.PI / 180; _vsD.x *= sd; const p = at < 0 ? -1 : a.stab ? clamp(2 * swingAngle(a, at) / g - 1, -1, 1) : clamp((swingAngle(a, at) - mid) / (g / 2 + end), -1, 1); if (a.kind > 1) { vmP = p; vmWay = a.stab ? 0 : -0.4; vmStrikePose(a.stab ? VM_STRIKE.stab : VM_STRIKE.over, false, p); vmSw.e.copy(_vsD); if (a.stab) vmSw.e.set(-1, 0, 0); } else vmCutPose(_vsD.normalize(), p); if (a.back && a.stab) { const back = clamp(a.back.th - swingAngle(a, at), 0, 0.6); vmSw.h.z += 0.24 * back; vmSw.h.y += 0.04 * back; vmSw.d.y += 0.8 * back; vmSw.d.normalize(); } /* (a point thrown back: the hand comes home and the point jumps up) */ vmDrawn2 = at < 0 && a.heavy; if (a.heavy || a.two) { vmSw.h.x *= VM_TWO.near; vmSw.h.z += 0.04; vmSw.h.y = Math.min(vmSw.h.y, a.kind > 1 ? 0.12 : 0.03); } } } } // (all of it for a sword in the right hand, and mirrored below for one in the left. Both hands on it: nearer the middle, where the other arm reaches)
  else if (us < 1) { vmDrawn2 = false; const u = 1 - (1 - us) * (1 - us); vmSw.swing = live = true; vmCutPose(_vsD.set(-1, -0.12, 0).normalize(), 2 * u - 1); }
  vmBack = live ? 0 : vmBack + dt; { const go = live ? 1 : Math.max(0, 1 - vmBack / 0.2); vmLean += ((live ? vmP : 0) - vmLean) * (1 - Math.exp(-dt * (live ? 40 : 9))); vmReach += ((live ? Math.cos(vmP * Math.PI / 2) : 0) * go - vmReach) * (1 - Math.exp(-dt * 30)); }
  if (live) rate = vmDrawn2 ? 20 : VM_KNIFE.cut; // (drawn back straight from where it was held: the rules' curve starts the wind-up from the middle of the arc, which is the arm thrown out in front. With both hands it is slower back)
  else if (!vmSw.swing) { const P = o.guard ? VM_KNIFE.guard : VM_KNIFE; vmSw.h.copy(P.h); vmSw.d.copy(P.d); vmSw.e.copy(P.e); rate = 4 + (VM_KNIFE.home - 4) * clamp((vmBack - 0.05) / VM_KNIFE.soft, 0, 1); if (o.guard) rate = 24; // (a cut's weight runs out before the arm comes home: slow off the end, then quicker)
    // looking down the hand is carried out in front of the body, looking up it stays low: the arm is as long as it is
    if (me && !o.guard) { camera.getWorldDirection(_vsT); const y = _vsT.dot(me.up); vmSw.h.y += y < 0 ? -0.1 * y : -0.12 * y; vmSw.h.z += y > 0 ? 0.08 * y : 0; }
    if (o.guard) { const g = me && me.guardG; vmGuardPose(g ? g[0] * sd * vmM : 1, g ? g[1] : 0, vmTwo > 0.5); rate = 26; }
    else if (me && me.fxKnock && performance.now() - me.fxKnock < GUARD.knock * 1000) { const u = (performance.now() - me.fxKnock) / (GUARD.knock * 1000), w = u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45; vmSw.h.lerp(VM_KNOCK.h, w); vmSw.d.lerp(VM_KNOCK.d, w).normalize(); vmSw.e.lerp(VM_KNOCK.e, w); rate = u < 0.2 ? 34 : 9; jolt = 0; }
    if (vmTwo > 0 && !o.guard && !(me && me.fxKnock && performance.now() - me.fxKnock < GUARD.knock * 700)) { vmSw.h.lerp(VM_TWO.h, vmTwo); vmSw.d.lerp(VM_TWO.d, vmTwo).normalize(); vmSw.e.lerp(VM_TWO.e, vmTwo); if (o.two) rate *= 1.2; } }
  if (sd < 0) { vmSw.h.x *= -1; vmSw.d.x *= -1; vmSw.e.x *= -1; }
  if (vmPass < 1) { vmPass = live ? 1 : Math.min(1, vmPass + dt / VM_PASS.t); if (vmPass >= 0.5) vmArm = sd; if (vmPass < 0.5) { vmSw.h.copy(VM_PASS.h); vmSw.d.copy(VM_PASS.d); } if (vmPass < 1) rate = 20; }
  if (jolt > 0) { vmSw.h.z += 0.13 * jolt; vmSw.h.y += 0.04 * jolt; rate = VM_KNIFE.cut; }
  if (!vmK.on) { vmK.on = true; vmK.h.copy(vmSw.h); vmK.h.y -= 0.34; vmK.d.copy(vmSw.d); vmK.d.z -= 0.7; vmK.d.normalize(); vmK.e.copy(vmSw.e); } // drawn: up from below
  const k = 1 - Math.exp(-dt * rate); vmK.h.lerp(vmSw.h, k); vmK.d.lerp(vmSw.d, k); if (vmK.d.lengthSq() < 0.05) vmK.d.copy(vmSw.d); vmK.d.normalize(); vmK.e.lerp(vmSw.e, k);
  vmLeft.position.copy(vmK.h); vmLeft.quaternion.identity(); vmBlade.quaternion.copy(vmFlatQ(vmK.d, vmK.h, vmK.e));
}
// the brace draft (sim/brace.js), your own hands: the weapon's second hand. A rifle or gun: the left glove goes out under the fore end, closed on it. A blade: both gloves on the one hilt, drawn in to the middle of the view. Eased in over the brace's own settle (o.brace, 0 to 1)
const VM_BRACE = { gun: { p: V3(0.08, -0.3, -0.7), r: V3(-0.25, 0.25, 0.1) }, m24: { p: V3(0.02, -0.29, -0.86), r: V3(-0.2, 0.3, 0.1) }, pistol: { p: V3(0.1, -0.3, -0.6), r: V3(-0.15, 0.45, 0.25) }, blade: { p: V3(-0.17, -0.3, -0.64), r: V3(0.12, 0.1, 0.2), other: V3(0.14, 0.01, -0.02) } };
const _rp = V3();
// your free hand on its rope, with the sword in the other: the arm goes out along it as far as stays in the view. Into _vsp, _vsd (the rig's frame); false with no rope
function vmRopeTo(me) {
  const l = me && (ropeOn(me, -vmArm * vmM) || me.line); if (!l) return false; const to = l.body ? l.body.rpos || l.body.pos : l.wraps && l.wraps.length ? l.wraps[l.wraps.length - 1].at : l.at, sx = -vmArm;
  vmRig.updateWorldMatrix(true, false); vmRig.worldToLocal(_vsd.copy(to)); _vsd.sub(_vsp.set(sx * 0.26, -0.3, -0.1)).normalize(); _vsd.x = clamp(_vsd.x, -0.6, 0.6); _vsd.y = clamp(_vsd.y, -0.25, 0.6); _vsd.z = Math.min(_vsd.z, -0.6); _vsd.normalize();
  _vsp.addScaledVector(_vsd, 0.48); return true; }
// o.draw: the draw at the start of a battle (drawin.js), or null at every other time: the hands swing up from under the view about your eye, the gun canted, its sight dark and then flashing, a blade lighting along its length
let vmDrawn = false;
const VM_SIGHT_PISTOL = V3(0, -0.055 * 0.75, -0.36), VM_PISTOL_REST = [-0.22, 0.1]; // (the handgun's: the middle of its sight's frame; and how its muzzle is turned down and in at the hip, which the sights take out)
const VM_SIGHT = V3(0, -0.108 * 0.75, -0.4); // where the rifle's grip goes for its sight line (0.108 up, the middle of the sight's window, in its own units, at 0.75 of their size) to be the middle of the view
/* your own signs, in first person: the free hand does what your body does for the others (poseHands), so a sign is something you see your own arm do. The free hand is the left with a gun
   (the right holds it), the right with a blade in the left. It points out along the line to what is shown, pushes a palm at a star, beckons, sweeps, makes a fist; eased in fast, held, eased out
   before the light goes. vmSignW: how far it is in (0 to 1); vmSignG: the glove that signs, for the light to start from it */
let vmSignW = 0, vmSignG = null; const _vsp = V3(), _vsd = V3(), _vsq = new THREE.Quaternion(), _vsa = V3(), VM_SIGN = { in: 0.14, out: 0.25, reach: 0.5, near: -0.5 };
// where a pointing arm starts: higher than the glove's shoulder, so the hand that points is in the lower part of the view and not under it
const VM_SIGN_FROM = [V3(-0.26, -0.28, -0.1), V3(0.26, -0.28, -0.1)];
function vmSignStep(o, bladeL, us, ut, dt) {
  const s = o.me, g = s && s.fxSign, L = g && SIGN_LOOK[g.kind], u = g ? (performance.now() - g.t) / 1000 : 9, end = L ? L.life * 0.85 : 0;
  const on = !!L && u < end && !o.frozen && !o.zombie && !o.out && !o.hold && !o.arc && !o.carry && !o.mounted && us >= 1 && ut >= 1;
  const want = on ? Math.min(1, u / VM_SIGN.in) * Math.min(1, (end - u) / VM_SIGN.out) : 0; vmSignW += (want - vmSignW) * Math.min(1, dt * 30); if (vmSignW < 0.002) { vmSignW = 0; vmSignG = null; return; }
  const i = bladeL ? 1 : 0, hand = i ? vmRight : vmLeft, fing = i ? vmRightF : vmLeftF, sx = i ? 1 : -1, t = u, w = vmSignW; vmSignG = hand;
  // the way to what it shows, in the rig's frame (-Z is ahead); nothing to show (follow, spread, lock): straight ahead and a little up
  const aim = g && g.aim, at = aim ? (aim.c || aim.rpos || aim.pos) : null; vmRig.updateWorldMatrix(true, false);
  if (at) { vmRig.worldToLocal(_vsa.copy(at)); _vsd.subVectors(_vsa, VM_SHOULDER[i]).normalize(); } else _vsd.set(0, 0.25, -1).normalize();
  // behind you, under you, far to a side: the arm points as far round as it goes and stays in the view
  _vsd.x = Math.max(-0.7, Math.min(0.7, _vsd.x)); _vsd.y = Math.max(-0.3, Math.min(0.6, _vsd.y)); _vsd.z = Math.min(_vsd.z, -0.6); _vsd.normalize();
  let shut = 0.25; const arm = L ? L.arm : 'point';
  if (arm === 'palm') { _vsp.copy(VM_SIGN_FROM[i]).addScaledVector(_vsd, VM_SIGN.reach * (0.85 + 0.08 * Math.max(0, Math.sin(t * 9)))); shut = 0; }
  else if (arm === 'beckon') { const b = 0.5 + 0.5 * Math.sin(t * 11); _vsp.set(sx * 0.24, -0.24 + 0.04 * b, -0.66 + 0.12 * b); _vsd.set(0, 0.3 + 0.25 * b, -1).normalize(); shut = 0.35 + 0.3 * b; }
  else if (arm === 'sweep') { const a = Math.sin(t * 5); _vsp.set(sx * (0.12 + 0.32 * (0.5 + 0.5 * a)), -0.2, -0.72); _vsd.set(sx * (0.3 + 0.5 * (0.5 + 0.5 * a)), 0.1, -1).normalize(); shut = 0; }
  else if (arm === 'fist') { const p = Math.max(0, Math.sin(t * 7)); _vsp.set(sx * 0.12, -0.24 + 0.1 * p, -0.5); _vsd.set(0, 1, -0.4).normalize(); shut = 1; }
  else if (arm === 'wave') { _vsp.set(sx * (0.25 + 0.08 * Math.sin(t * 9)), 0.05, -0.7); _vsd.set(0, 1, -0.3).normalize(); shut = 0; }
  else _vsp.copy(VM_SIGN_FROM[i]).addScaledVector(_vsd, VM_SIGN.reach); // point: the arm straight along the line
  if (_vsp.z > VM_SIGN.near) _vsp.z = VM_SIGN.near;
  // and the glove itself inside the lower part of the view, whatever it shows: a star under you is palmed from the bottom edge, not from below it
  const zz = -_vsp.z; _vsp.y = Math.max(_vsp.y, -0.5 * zz); _vsp.x = Math.max(-0.75 * zz, Math.min(0.75 * zz, _vsp.x));
  hand.position.lerp(_vsp, w); _vsq.setFromUnitVectors(VM_FWD, _vsd); hand.quaternion.slerp(_vsq, w); hand.visible = true;
  fing.k += (shut - fing.k) * w; fing.pt = arm === 'point' ? w : 0;
}
// the glove that signs, in the room (signHandAt), or null when your hands are not signing
export function vmSignHand(out) { if (!vmSignG || vmSignW < 0.3 || !viewModel.visible) return null; vmSignG.updateWorldMatrix(true, false); return vmSignG.getWorldPosition(out); }
// the sleeves of the figures' suit: the pale cloth and guard the others see on you
const vmFigMat = new THREE.MeshStandardMaterial({ color: 0xc9ced3, roughness: 0.8, emissive: 0x1a1d20 }); let vmFigOn = null;
function vmFigure(u) { const on = u ? u.second : null; if (on === vmFigOn) return; vmFigOn = on; if (on != null) vmFigMat.color.setHex(on); vmGuardMat.color.setHex(on ?? 0x4b525a); vmGuardMat.metalness = on == null ? 0.35 : 0;
  for (const A of vmArmSets) for (const m of [A.fore, A.up, A.el]) { if (on != null) { if (m.material !== vmFigMat) m.userData.was = m.material; m.material = vmFigMat; } else if (m.userData.was) { m.material = m.userData.was; m.userData.was = null; } } }
/* your own hand on an edge you go up (ledgepose.js; a left-hander's rig is in a mirror, so the place and the turn, found as the camera sees them, are turned over on the way in): on the place in the picture where the edge is, flat on it, the fingers in over the top, and its arm comes up to it from your shoulder. It is laid over whatever that hand did, and given back.
   Both hands when both are empty; with the sword out the other one. The view model has a lens of its own (VM_LENS): the place is found on the screen, at an arm's length */
const vmEdgeWas = [0, 1].map(() => ({ on: false, k: 0, p: V3(), q: new THREE.Quaternion(), at: V3(), to: new THREE.Quaternion() })), _veP = V3(), _veX = V3(), _veY = V3(), _veQ = new THREE.Quaternion(), _veM = new THREE.Matrix4(), VM_EDGE = { near: 0.5, far: 0.74, in: 15, out: 11, tip: -0.25 };
const vmEdgeBack = () => { for (let i = 0; i < 2; i++) { const E = vmEdgeWas[i], m = i ? vmRight : vmLeft; if (E.on) { E.on = false; m.position.copy(E.p); m.quaternion.copy(E.q); } } };
function vmEdgeHands(o, bladeL, dt) {
  const s = o.me, F = s && s.anim && s.anim.flow, fine = !!F && !o.frozen && !o.out && !o.zombie && !o.scoped && !o.carry && !o.hold && !o.guard && vmWatchK <= 0.02 && vmHandOn < 0.3; for (let i = 0; i < 2; i++) { const E = vmEdgeWas[i], mine = i ? o.free || bladeL : !bladeL, m = i ? vmRight : vmLeft, arm = o.free ? i ? ownArm(s) : 1 - ownArm(s) : edgeArm(s, ownArm(s), o.side < 0 ? 1 : 0), P = s && s.anim && s.anim.reach;
    const up = !!F && F.mode === 'ledge' && !!s.ledge, to = !fine || !mine ? 0 : up ? F.E.off[arm] ? 0 : 1 : P ? P.k : 0, on = to > 0, S = up ? F.E : P; if (on) { ledgeHand(S, arm, _veP).applyMatrix4(camera.matrixWorldInverse); const L = VM_LENS.value, z = clamp(_veP.length(), VM_EDGE.near, VM_EDGE.far), h = Math.max(0.03, 0.1 + z), k = L.z * (L.y + L.x) / L.y * (1 + L.w / (h * h)), d = Math.max(0.15, -_veP.z);
      E.at.set(vmM * clamp(_veP.x / d, -1.2, 1.2) * (z + L.x) / k, clamp(_veP.y / d, -1.6, 1) * (z + L.x) / k, -z); vmRig.updateWorldMatrix(true, false); vmRig.getWorldQuaternion(_veQ).invert(); _veX.crossVectors(Y_AXIS, S.n).normalize(); E.to.setFromRotationMatrix(_veM.makeBasis(_veX, Y_AXIS, S.n)).premultiply(_veQ).multiply(_veQ.setFromAxisAngle(X_AXIS, VM_EDGE.tip)); mirQ(E.to, vmM < 0); }
    E.k += (to - E.k) * (1 - Math.exp(-dt * (on ? VM_EDGE.in : VM_EDGE.out))); if (E.k < 0.01) { E.k = 0; continue; } E.on = true; E.p.copy(m.position); E.q.copy(m.quaternion); m.visible = true; m.position.lerp(E.at, E.k); m.quaternion.slerp(E.to, E.k); const f = i ? vmRightF : vmLeftF; f.k += (0.25 - f.k) * E.k; } }
/* in handcuffs (o.cuffed: 0 free; 1 to 2 in them, the part over 1 how hard he pulls against them): both wrists together, low in front of him, a steel cuff on each and a short chain between. The arms are the game's own, drawn after
   (vmArmTo), so nothing floats. The hands go with his steps, and when he pulls they jerk up and apart as far as the chain lets them. vmCuffPose puts the gloves there, vmShackle the steel on the arms as they were just drawn */
const VM_CUFFED = { x: 0.06, y: -0.255, z: -0.54, rx: 0.1, ry: -0.22, rz: 1.0, at: 0.9, r: 0.039, sh: V3(0.34, -0.7, 0.3), pole: V3(0.5, -0.6, 0.6) }, vmShackleMat = new THREE.MeshStandardMaterial({ color: 0x3a444e, roughness: 0.32, metalness: 0.75, emissive: 0x0d1115 });
const vmShackles = [0, 1].map(() => { const g = new THREE.Group(), R = VM_CUFFED.r, add = (geo, x = 0, y = 0) => { const m = new THREE.Mesh(geo, vmShackleMat); m.position.set(x, y, 0); g.add(m); return m; };
  for (const y of [-0.009, 0.009]) add(new THREE.TorusGeometry(R, 0.0032, 8, 28).rotateX(Math.PI / 2), 0, y); add(new THREE.CylinderGeometry(R, R, 0.018, 28, 1, true)).material = vmShackleSide(); add(new RoundedBoxGeometry(0.016, 0.026, 0.024, 2, 0.004), R + 0.004);
  g.visible = false; vmRig.add(g); return g; });
function vmShackleSide() { const m = vmShackleMat.clone(); m.side = THREE.DoubleSide; return m; }
const vmChain = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.0105, 0.0034, 6, 14), vmShackleMat); m.userData.turn = i === 1 ? Math.PI / 2 : 0; m.visible = false; vmRig.add(m); return m; });
let vmCuffK = 0, vmCuffPh = 0, vmCuffW = 0, vmCuffJ = 0; const _cfP = V3(), _cfQ = new THREE.Quaternion(), _cfE = new THREE.Euler(), _cfA = [V3(), V3()], _cfX = V3(), _cfY = V3(), _cfZ = V3(), _cfM = new THREE.Matrix4(), vmCuffWas = V3();
function vmCuffPose(o, dt, t) {
  const on = o.cuffed >= 1 && !o.out, C = VM_CUFFED, me = o.me; vmCuffK += ((on ? 1 : 0) - vmCuffK) * (1 - Math.exp(-dt * 10)); if (vmCuffK < 0.01) { vmCuffK = 0; return; } if (vmCuffK > 0.99) vmCuffK = 1;
  // his steps: how far he was moved since the last frame says where in the stride he is (not in the car, which goes far faster than a man)
  let w = 0; if (me) { const at = me.rpos || me.pos, d = Math.min(0.4, vmCuffWas.distanceTo(at)), sp = dt > 0 ? d / dt : 0; vmCuffWas.copy(at); if (sp > 0.3 && sp < 6) { w = 1; vmCuffPh += d * 4.2; } } vmCuffW += (w - vmCuffW) * (1 - Math.exp(-dt * 5));
  vmCuffJ += (clamp(o.cuffed - 1, 0, 1) - vmCuffJ) * (1 - Math.exp(-dt * 22)); const J = vmCuffJ, K = vmCuffK, bx = Math.sin(vmCuffPh) * 0.012 * vmCuffW, by = Math.sin(vmCuffPh * 2) * 0.01 * vmCuffW + Math.sin(t * 1.7) * 0.003 + 0.05 * J + Math.sin(t * 47) * 0.005 * J;
  for (let i = 0; i < 2; i++) { const g = i ? vmRight : vmLeft, f = i ? vmRightF : vmLeftF, sx = i ? 1 : -1; _cfP.set(sx * (C.x + 0.028 * J) + bx, C.y + by, C.z - 0.04 * J); _cfQ.setFromEuler(_cfE.set(C.rx + 0.25 * J, sx * C.ry, -sx * (C.rz + 0.25 * J) + bx * 2));
    g.visible = true; g.position.lerp(_cfP, K); g.quaternion.slerp(_cfQ, K); f.k += (0.72 + 0.28 * J - f.k) * K; f.pt = 0; }
  if (on) vmGun.visible = vmBlade.visible = vmFlag.visible = false;
}
function vmShackle() {
  const F = [vmArmSets[0].fore, vmArmSets[1].fore], on = vmCuffK > 0.6 && F[0].visible && F[1].visible, C = VM_CUFFED; for (const g of vmShackles) g.visible = on; for (const m of vmChain) m.visible = on; if (!on) return;
  for (let i = 0; i < 2; i++) { _cfA[i].set(0, 1, 0).applyQuaternion(F[i].quaternion); vmShackles[i].position.copy(F[i].position).addScaledVector(_cfA[i], F[i].scale.y * C.at); }
  // each cuff's lock is on the side of the other cuff, and the chain runs from lock to lock
  for (let i = 0; i < 2; i++) { const g = vmShackles[i], s = F[i].scale.x / 0.8; _cfX.subVectors(vmShackles[1 - i].position, g.position); _cfX.addScaledVector(_cfA[i], -_cfX.dot(_cfA[i])); if (_cfX.lengthSq() < 1e-6) _cfX.set(i ? -1 : 1, 0, 0); _cfX.normalize(); _cfZ.crossVectors(_cfX, _cfA[i]);
    g.quaternion.setFromRotationMatrix(_cfM.makeBasis(_cfX, _cfA[i], _cfZ)); g.scale.setScalar(s); (i ? _cfP : _cfY).copy(g.position).addScaledVector(_cfX, (C.r + 0.011) * s); }
  _cfX.subVectors(_cfP, _cfY); const l = Math.max(0.004, _cfX.length()); _cfX.divideScalar(l); _cfQ.setFromUnitVectors(X_AX_CUFF, _cfX);
  vmChain.forEach((m, i) => { m.position.copy(_cfY).addScaledVector(_cfX, l * (0.18 + 0.32 * i)); m.quaternion.copy(_cfQ).multiply(_cfM2.setFromAxisAngle(X_AX_CUFF, m.userData.turn)); m.scale.set(Math.max(0.6, l * 0.46 / 0.0278), 1, 1); });
}
const X_AX_CUFF = V3(1, 0, 0), _cfM2 = new THREE.Quaternion();
export function updateViewModel(o, dt) {
  vmHanded(o.me ? mainHand(o.me) : 1); { const u = bodyOn && o.me ? suitOf(o.me) : null; vmFigure(u && u.fig ? u : null); }
  vmDepthAll();
  const now = performance.now(), t = now / 1000, k = 1 - Math.exp(-dt * 14), dr = o.draw || null;
  // the weapon you see is the one the hand still has while it is put away, then the next (o.move: the pushes you feel; none of it with the motion setting off, at a battle's own draw, or frozen). A cut, a throw or a guard ends the change at once
  if (vmDrop.on) { vmDrop.on = false; vmLeft.position.copy(vmDrop.p); vmLeft.quaternion.copy(vmDrop.q); }
  { const inHand = o.hand, busy = !!o.arc || o.guard || (o.slashT && now - o.slashT < 260) || (o.throwT && now - o.throwT < 340); if (!o.move || dr || o.frozen || o.zombie || o.out || (busy && mover.phase && mover.shown !== inHand)) mover.reset(inHand); else mover.step(dt, inHand, o.move); const was = mover.shown;
    if (mover.phase === 'away' && !o.free && !o.carry && was !== o.hand && (was !== 'blade' || o.blade)) o = { ...o, hand: was }; }
  if (vmWatchWas.on) { vmWatchWas.on = false; vmLeft.position.copy(vmWatchWas.p); vmLeft.quaternion.copy(vmWatchWas.q); vmSleeves[0].scale.z = vmWatchWas.s; vmSleeves[0].position.z = vmWatchWas.z; }
  vmEdgeBack(); // (each is taken off in the turn opposite to the one they were put on in: the sword's move, the watch, the edge, the magazine)
  if (vmMagWas.on) { vmMagWas.on = false; vmLeft.position.copy(vmMagWas.p); vmLeft.quaternion.copy(vmMagWas.q); vmSleeves[0].scale.z = vmMagWas.s; vmSleeves[0].position.z = vmMagWas.z; }
  vmLit = dr ? dr.ignite : 1; if (dr) { vmRig.rotation.x -= dr.rise * 1.15; vmRig.position.y -= dr.rise * 0.1; }
  if (dr || vmDrawn) { const l = dr ? dr.lamp : 1; vmGun.rotation.z = dr ? dr.roll : 0; vmLamp.material.color.setRGB(0.6 * l, 1.4 * l, 2.0 * l); vmDrawn = !!dr; }
  const p = _v.copy(VM_REST.p), r = _v2.copy(VM_REST.r); let snap = false;
  const us = o.slashT ? (now - o.slashT) / 260 : 9, ut = o.throwT ? (now - o.throwT) / 340 : 9;
  const bladeL = !!o.blade && o.hand === 'blade' && !o.zombie && !o.carry, held = o.hold || o.grab || o.crawl;
  const reaching = (o.reach === 'reach' || o.reach === 'near') && !held && !o.zombie && !o.carry && !(o.hand === 'pistol' && (o.brace || 0) > 0), // (a handgun braced: that hand is on its magazine, not out for something to close on)
    reachR = bladeL && reaching, reachL = !bladeL && reaching && !o.free;
  if (o.zombie) { p.set(-0.3 + Math.sin(t * 6) * 0.03, -0.24 + Math.sin(t * 7) * 0.04, -0.66); r.set(0.25, 0, 0.2); }
  else if (o.guard) { p.set(0.1, -0.36, -0.6); r.set(0.6, 0.3, 1.15); } // the blade laid across the view under the crosshair, wherever the other hand is
  else if (reachL) { p.set(-0.2, -0.2, -0.86); r.set(-0.05, 0.05, 0.15); }
  else if (o.hold && !bladeL) { p.set(-0.24, -0.32, -0.76); r.set(0.05, 0, 0); }
  else if (o.crawl && !bladeL) { p.set(-0.27, -0.4 + Math.max(0, Math.sin(t * 7)) * 0.06, -0.66 - Math.sin(t * 7) * 0.1); r.set(-0.3, 0, 0.3); }
  else if (o.grab && !bladeL) { p.set(-0.27, -0.4, -0.72); r.set(-0.35, 0.1, 0.3); }
  else if (o.carry) { p.set(-0.32, -0.28, -0.6); r.set(0.1, 0, 0.1); }
  if (!bladeL) { vmTwo = 0; vmArm = 1; vmPass = 1; }
  const bk = o.brace || 0, bg = bk > 0 && !o.zombie && !o.free && !o.carry, bgun = bg && !bladeL && (o.hand === 'gun' || o.hand === 'm24'), bblade = bg && bladeL;
  if (bgun) { const B = VM_BRACE[o.hand]; p.lerp(B.p, bk); r.lerp(B.r, bk); } else if (bblade) { const B = VM_BRACE.blade; p.lerp(B.p, bk); r.lerp(B.r, bk); }
  const gj = o.me && o.me.fxGuard ? kick((now - o.me.fxGuard) / 1000, 0.3) : 0; if (gj > 0) { p.add(_vj.set(0.03 * gj, 0.05 * gj, 0.16 * gj)); r.x += 0.55 * gj; snap = true; } // a blow stopped on the guard knocks the blade back at you
  if (!o.frozen) {
    if (us < 1) { const u = 1 - (1 - us) * (1 - us); p.set(-0.45 + u * 0.85, -0.06 - u * 0.36, -0.66 - Math.sin(u * Math.PI) * 0.15); r.set(0.15 - u * 0.4, 0.5 - u * 1.2, 1.1 - u * 2.2); snap = true; }
    else if (ut < 1) { if (ut < 0.4) { p.set(-0.36, -0.16, -0.42); r.set(0.6, 0.2, 0.4); } else { const u = (ut - 0.4) / 0.6; p.set(-0.32 + u * 0.12, -0.16 - u * 0.1, -0.42 - u * 0.45); r.set(0.6 - u * 0.9, 0.2, 0.4); } snap = true; }
    vmRig.updateWorldMatrix(true, false);
    const kk = snap ? Math.min(1, dt * 40) : k; vmSw.on = bladeL;
    // the knife hand has a pose of its own (vmKnifePose); every other thing the hand does is eased to p, r. Put away, the hand that comes next starts from under the view on its own side, not from across it
    if (bladeL) vmKnifePose(o, us, ut, gj, dt);
    else { if (vmK.on) { vmK.on = false; vmLeft.position.copy(VM_REST.p).y -= 0.3; vmLeft.quaternion.identity(); }
      vmLeft.position.lerp(p, kk); vmLeft.rotation.set(vmLeft.rotation.x + (r.x - vmLeft.rotation.x) * kk, vmLeft.rotation.y + (r.y - vmLeft.rotation.y) * kk, vmLeft.rotation.z + (r.z - vmLeft.rotation.z) * kk); }
  }
  // both hands free: the right one does what the left does, mirrored, so two hands go to the wall, the crawl and the body
  if (o.free && (o.grab || o.crawl || o.hold)) { p.set(-vmLeft.position.x, vmLeft.position.y, vmLeft.position.z + (o.crawl ? Math.sin(t * 7) * 0.2 : 0)); vmRight.position.lerp(p, k); vmRight.rotation.set(vmLeft.rotation.x, -vmLeft.rotation.y, -vmLeft.rotation.z); }
  else if (bblade && !o.hold && !o.grab) { vmRight.position.lerp(_rp.copy(vmLeft.position).add(VM_BRACE.blade.other), k); vmRight.rotation.set(0.1, -0.5, 0.2); } // the brace: the free hand on the same hilt
  else if (bladeL && (vmTwo > 0 || vmPass < 0.75)) { vmRig.updateWorldMatrix(true, false); vmBlade.updateWorldMatrix(true, false); vmRig.worldToLocal(vmFist2.localToWorld(_rp.set(0, -0.03, 0))); vmRight.position.lerp(_rp, vmTwo > 0.5 ? 1 : 1 - Math.exp(-dt * 24)); vmRight.rotation.set(0.3, 0.5 * vmArm, 0.4 * vmArm); } // the other hand coming to the grip, to close on it or to take it over
  else if (bladeL && held && !o.hold && !o.grab) { vmRight.position.lerp(p.set(-0.27, -0.4 + (o.crawl ? Math.max(0, Math.sin(t * 7)) * 0.06 : 0), -0.72), k); vmRight.rotation.set(-0.35, 0.1, 0.3); } // the knife in the right hand, the left one on the wall
  else if (reachR) { vmRight.position.lerp(p.set(-0.2, -0.24, -0.7), k); vmRight.rotation.set(-0.05, 0.05, 0.15); } // Grab held: out in front, open, for something to close on
  else if (bladeL && vmRopeTo(o.me)) { vmRight.position.lerp(_vsp, 1 - Math.exp(-dt * 20)); _vsq.setFromUnitVectors(VM_FWD, _vsd); vmRight.quaternion.slerp(_vsq, 1 - Math.exp(-dt * 20)); } // your free hand holds the rope, out along it
  else { const fx = bladeL ? -vmArm : 1; const lk = bladeL && o.me ? clamp(-camera.getWorldDirection(_vsa).dot(o.me.up), 0, 1) : 0; vmRight.position.lerp(p.set(0.3 * fx, bladeL ? -0.62 + 0.2 * lk : -0.31, bladeL ? -0.4 - 0.2 * lk : -0.62), k); // (looking down it lies along your body, in front of you)
    vmRight.rotation.set(0.12, -0.15 * fx, -0.35 * fx); }
  vmGrip(o, bladeL, dt);
  // the fingers close on a hilt, a flag, the steel or a body, and lie open when the hand has nothing in it
  const shutL = o.zombie ? 0.4 : (o.blade && o.hand === 'blade') || o.carry || o.grab || o.crawl || o.hold || vmTaking() || us < 1 || ut < 0.4 ? 1 : ut < 1 ? 0 : o.free ? 0.3 : reachL ? (o.reach === 'near' ? 0.4 : 0) : o.watch ? 0.8 : 0.5, shutR = o.grab || o.crawl || o.hold || vmTaking() || (bladeL && o.me && (o.me.line || o.me.line2)) ? 1 : reachR ? (o.reach === 'near' ? 0.4 : 0) : 0.4;
  vmLeftF.k += ((bgun || bblade ? 1 : shutL) - vmLeftF.k) * k; vmRightF.k += ((bblade ? 1 : shutR) - vmRightF.k) * k; vmLeftF.pt = vmRightF.pt = 0;
  vmLeft.visible = !o.out; vmRight.visible = (!!o.free || (bladeL && vmWatchK <= 0.02) || reachR || bblade || vmGripW[1] > 0.02) && !o.out; // (with the knife out the free arm is always yours, resting low: without it the body's own was drawn, as the others see it, and in flight that one reaches ahead, a huge white arm before your eye)
  vmSignStep(o, bladeL, us, ut, dt);
  vmBlade.visible = !!o.blade && o.hand === 'blade' && !o.zombie && !o.carry; vmFlag.visible = !!o.carry && !o.zombie; vmFlag.rotation.x = -(o.flagSwing || 0); vmFlag.position.y = o.flagSwing < 0 ? -o.flagSwing * 0.08 : 0; // (the strike: back over the shoulder, then down through the front. The view looks down -z, a body forward along +z: the sign turns)
  if (!vmSw.on) vmBlade.rotation.set(VM_BLADE.x, VM_BLADE.y, VM_BLADE.z); vmEdge(vmBlade, KNIFE_U * (1 + BRACE.reach / BLADE.knife * bk)); // one knife in every room
  if (o.carry && o.flagColor != null) vmFlag.userData.cloth.material.color.setHex(o.flagColor);
  vmHandMat.color.set(o.frozen ? FROZEN_COLOR_VM : o.zombie ? 0x6f9a3e : pilotOn ? GLOVE_PILOT : opOn || bodyOn ? OP_GLOVE_VM : GLOVE_VM); vmHandMat.emissive.setHex(pilotOn ? 0x000000 : 0x14181b);
  vmGloveMat.emissive.setHex(pilotOn && !o.frozen && !o.zombie ? 0x000000 : 0x2a2924); // (a pilot's glove is brown leather, as the others see it: lit from within it went to the suit's teal)
  vmGloveMat.color.set(o.frozen ? FROZEN_COLOR_VM : o.zombie ? 0x6f9a3e : pilotOn ? GLOVE_PILOT : GLOVE_VM);
  if (opOn || bodyOn) { vmOpGloveMat.color.set(o.frozen ? FROZEN_COLOR_VM : o.zombie ? 0x6f9a3e : OP_GLOVE_VM); vmCamoMat.color.copy(o.frozen ? FROZEN_COLOR_VM : vmSleeveC); }
  // the right glove's weapon: the flash gun, the M24 (its bolt lifted, drawn back and closed again while the rules make the shooter wait: o.bolt, 1 just fired to 0 ready) or a grenade with the spares beside it.
  // o.scoped: the eye is at the scope, and the hands are out of the picture
  const hand = mover.shown || o.hand, mv = mover.out; if (!o.move || dr || o.frozen || o.zombie || o.out) mv.fill(0);
  // the sights at your eye (o.aim): the weapon's own lean is taken out and its sight line put on the middle of the view
  const aim = (hand === 'gun' || hand === 'pistol') && !mover.phase ? (o.aim || 0) : 0, am = aim * aim * (3 - 2 * aim), SG = hand === 'pistol' ? VM_SIGHT_PISTOL : VM_SIGHT; vmPistol.rotation.set(VM_PISTOL_REST[0] * (1 - am), VM_PISTOL_REST[1] * (1 - am), 0);
  if (hand === 'pistol' && bk > 0) { mv[0] -= 0.1 * bk * (1 - am); mv[1] += 0.12 * bk * (1 - am); } // (a handgun braced comes up and in, so the hand on its magazine is in the picture)
  { const g = vmGun.position; _me.set(mv[3] * (1 - 0.5 * am), mv[4], mv[5]); vmMove.quaternion.setFromEuler(_me); if (am > 0) { vmMove.quaternion.multiply(_mq2.identity().slerp(_mgq.copy(vmGun.quaternion).invert(), am)); mv[0] += (SG.x - g.x) * am; mv[1] += (SG.y - g.y) * am; mv[2] += (SG.z - g.z) * am; }
    mv[1] += VM_HAUL.lift * vmHaul * (1 - am);
    vmMove.position.copy(g).applyQuaternion(vmMove.quaternion).negate().add(g); vmMove.position.x += mv[0]; vmMove.position.y += mv[1]; vmMove.position.z += mv[2]; }
  for (const [m, at] of vmCounter) m.position.set(at.x - 0.085 * am, at.y - 0.045 * am, at.z);
  vmGun.visible = !o.zombie && !o.out && !o.frozen && !o.scoped && o.hand !== 'blade' && (hand === 'gun' || hand === 'm24' || hand === 'grenade' || hand === 'pistol');
  vmFlash.visible = hand === 'gun'; vmRifle.visible = hand === 'm24'; vmPistol.visible = hand === 'pistol'; vmNade.visible = hand === 'grenade'; vmNadeOne.visible = !mover.let;
  if (vmRifle.visible) { const w = 1 - (o.bolt || 0), lift = w <= 0 || w >= 1 ? 0 : Math.min(1, w / 0.15, (1 - w) / 0.15), back = w < 0.2 || w > 0.8 ? 0 : Math.sin(Math.PI * (w - 0.2) / 0.6); vmBolt.rotation.z = lift * 1.1; vmBolt.position.z = vmBoltZ + back * 0.1; }
  if (vmNade.visible) { vmNadeLamp.material.color.copy(NADE_LAMP).multiplyScalar(0.75 + 0.25 * Math.sin(t * 3)); }
  // on the machine gun none of this is drawn but the arm with the watch, while it is up
  if (o.mounted) vmGun.visible = vmRight.visible = vmBlade.visible = vmFlag.visible = false;
  // your other hand is under the gun's fore end, and goes where the gun goes, unless something else asks for it
  { const on = !bladeL && !o.free && !held && !reachL && !o.carry && !o.zombie && !o.frozen && !o.mounted && !(o.me && (o.me.line || o.me.line2)) && (!mover.phase || mover.phase === 'draw') && vmGun.visible && (hand === 'gun' || hand === 'm24' || (hand === 'pistol' && (o.brace || 0) > 0)); vmForeK += ((on ? 1 : 0) - vmForeK) * (1 - Math.exp(-dt * 16)); if (vmForeK < 0.005) vmForeK = 0;
    if (vmForeK > 0) { const B = VM_BRACE[hand] || VM_BRACE.gun, w = vmForeK > 0.98 ? 1 : vmForeK; vmGun.updateWorldMatrix(true, false); vmRig.updateWorldMatrix(true, false); vmRig.worldToLocal(vmGun.localToWorld(_mp.copy(VM_FORE[hand] || VM_FORE.gun))); vmLeft.position.lerp(_mp, w); vmLeft.quaternion.slerp(_mgq.setFromEuler(_me.set(B.r.x, B.r.y, B.r.z)).premultiply(vmMove.quaternion), w); vmLeftF.k += (1 - vmLeftF.k) * w; } }
  poseMag(o, dt); if (vmEdgeWas[0].k > 0 || vmEdgeWas[1].k > 0 || o.me && (o.me.ledge || o.me.anim && o.me.anim.reach && o.me.anim.reach.k > 0)) vmEdgeHands(o, bladeL, dt);
  const watching = !!o.watch && !o.zombie; const cutting = us < 1 || ut < 1 || !!o.arc; vmWatchK = clamp(vmWatchK + (cutting ? -dt * 5 : watching ? dt : -dt) / WATCH_UP.secs, 0, 1); wristWatch.group.visible = !!o.worn && !o.zombie && !(bladeL && vmWatchK <= 0 && !watching); // the watch is the free wrist's: with the sword out that hand is out of view, and comes up only to read it
  if (vmWatchK > 0) { watchPlace();
    const e = vmWatchK * vmWatchK * (3 - 2 * vmWatchK), sl = vmSleeves[0]; Object.assign(vmWatchWas, { on: true, s: sl.scale.z, z: sl.position.z }); vmWatchWas.p.copy(vmLeft.position); vmWatchWas.q.copy(vmLeft.quaternion);
    vmLeft.visible = true; vmLeft.position.lerp(vmWatchP, e); vmLeft.quaternion.slerp(vmWatchQ, e); sl.scale.z += (WATCH_UP.sleeve - sl.scale.z) * e; sl.position.z = 0.05 + VM_SL / 2 * sl.scale.z;
    vmBlade.rotation.set(vmBlade.rotation.x * (1 - e), vmBlade.rotation.y * (1 - e) + WATCH_UP.dip * e, vmBlade.rotation.z * (1 - e)); if (e > 0.5) vmFlag.visible = false;
  } else if (o.mounted) vmLeft.visible = false;
  if (o.crawl || o.hold) vmGun.position.y += (-0.4 - vmGun.position.y) * k; else vmGun.position.y += (-0.27 + (SHIELD.fp.gun.y + 0.27) * (o.shield || 0) - vmGun.position.y) * k;
  if (vmBlade.visible && mover.phase && mover.shown === 'blade') { vmDrop.on = true; vmDrop.p.copy(vmLeft.position); vmDrop.q.copy(vmLeft.quaternion); vmLeft.position.x += mv[0]; vmLeft.position.y += mv[1]; vmLeft.position.z += mv[2]; vmLeft.quaternion.premultiply(_mgq.setFromEuler(_me.set(mv[3], mv[4], mv[5]))); } // the sword on its way from the back or to it
  vmCuffPose(o, dt, t);
  // the arms last, once every pose has put the gloves where they go. The knife is in the right hand (the body's own); while the watch is up it is out of the view, with its arm
  const show = viewModel.visible && !o.out, fist = vmBlade.visible && vmSw.on && vmWatchK <= 0.02; if (vmWatchK > 0.02) vmBlade.visible = false;
  // (an arm drawn is the sleeve: the glove's own long one beside it would be a second arm)
  vmSleeves[0].visible = !(show && !fist); vmSleeves[1].visible = !(show && (fist || !vmGun.visible));
  const both = fist && vmTwo > 0.6 && vmPass >= 1, fa = vmArm > 0 ? 1 : 0; vmFist.visible = fist; vmFist2.visible = both; vmFist.scale.x = vmArm; vmFist2.scale.x = -vmArm; if (both) vmRight.visible = false; vmLeftHand.visible = !fist;
  const freeL = show && vmLeft.visible && !fist && vmLeftHand.visible, gunR = show && vmGun.visible, freeR = show && vmRight.visible;
  vmArmTo(fist ? fa : 1, !show ? null : fist && vmLeft.visible ? vmFist : gunR ? vmGun : freeR ? vmRight : null, fist ? VM_FA.wrist : gunR ? VM_W_GUN : VM_W_FREE, fist ? 1 : 0.8, fist ? o.me : null);
  vmArmTo(fist ? 1 - fa : 0, freeL ? vmLeft : both && show ? vmFist2 : fist && freeR ? vmRight : null, both ? VM_FA.wrist : VM_W_FREE, fist ? 1 : 0.8, fist ? o.me : null);
  if (freeL && vmWatchK <= 0 && !vmTaking()) vmWristTo(vmLeftHand, 0); else { vmLeftHand.quaternion.identity(); vmLeftHand.position.set(0, 0, 0); }
  vmRopeHands(o, show, fist, fa, dt);
  vmWristTo(vmRightHand, fist ? 1 - fa : 1); for (const f of [vmLeftF, vmRightF]) f.hand.close(f.k, f.pt); vmShackle();
  if (freeL && vmWatchK <= 0) { const sl = vmSleeves[0]; sl.scale.z = 1; sl.position.z = 0.05 + VM_SL / 2; } // the arm is the sleeve now: the glove's own stays a cuff, never a long tube beside it
}
const FROZEN_COLOR_VM = new THREE.Color(0xd2f3fb);
/* your own change of magazine (magpose.js has when, the rules' stages): the weapon comes up and turns its underside to you, the left hand takes the old magazine to the belt or the wrist throws it out,
   the hand brings the next one up and pushes it home, and the weapon's lights run up to the new count. Laid over every other pose of the hand and given back (vmMagWas), as the watch is.
   A hand that holds a body or a flag stays there, and the new magazine comes up by itself */
const vmPose = newPose(), vmMagWas = { on: false, p: V3(), q: new THREE.Quaternion(), s: 1, z: 0.2 }, vmMagHand = { gun: makeMag('gun'), m24: makeMag('m24'), pistol: makeMag('pistol') }, VM_BELT = V3(-0.26, -0.36, -0.55), VM_MAG_SHOULDER = V3(-0.42, -0.62, -0.05);
const CANT = { gun: { p: V3(-0.13, 0.17, -0.1), r: V3(0.42, 0.3, -1.05) }, m24: { p: V3(-0.1, 0.15, -0.08), r: V3(0.36, 0.28, -0.95) }, pistol: { p: V3(-0.12, 0.15, -0.04), r: V3(0.5, 0.3, -0.85) } }, _mp = V3(), _mgq = new THREE.Quaternion(), _mq2 = new THREE.Quaternion(), _me = new THREE.Euler(), _mh = V3(), _md = V3(), vmWristQ = new THREE.Quaternion().setFromAxisAngle(V3(0, 0, -1), -2.2), vmBeltQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.7, 0.2, 0.5));
for (const k of MAG_KINDS) { vmMagHand[k].name = 'vmMagHand' + k; vmMagHand[k].scale.setScalar(0.75); vmMagHand[k].visible = false; vmRig.add(vmMagHand[k]); }
const VM_FORE = { gun: V3(-0.01, -0.1, -0.2), m24: V3(-0.01, -0.09, -0.17), pistol: V3(-0.012, -0.15, -0.11) }; // (the handgun's: round its magazine, and only while it is braced) // where the other glove sits, on the gun itself: under the fore end
const vmDrop = { on: false, p: V3(), q: new THREE.Quaternion() }; // the sword hand's own pose, while the draw is laid over it
let vmForeK = 0, vmGunUp = 0, vmHandOn = 0, vmFrom = 0, vmChanging = false, vmTopK = 0, vmOldN = 0;
function poseMag(o, dt) {
  const s = o.me, kind = o.hand === 'gun' || o.hand === 'm24' || o.hand === 'pistol' ? o.hand : null, A = kind && s && s.am ? s.am[kind] : null, at = A && s.rlK === kind ? changeAt(s) : null, P = vmPose;
  if (at != null && !vmChanging) { vmFrom = A.no ? at : 0; vmOldN = A.in; } vmChanging = at != null; if (at != null && !A.no && at < changePlan(kind, s.rlD).out) vmOldN = A.in;
  changePose(at, at != null ? changePlan(kind, s.rlD) : null, !!s && s.rlD, vmFrom, P); if (A && A.no && at == null) P.seated = false;
  // topping up: the weapon half up, the thumb at the magazine, once a round
  const top = !!A && !!s.topping; vmTopK += ((top ? 1 : 0) - vmTopK) * (1 - Math.exp(-dt * 10)); if (vmTopK > 0.01 && at == null) { P.gun = Math.max(P.gun, 0.55 * vmTopK); P.hand = Math.max(P.hand, vmTopK); P.belt = 0.1 + 0.14 * (0.5 + 0.5 * Math.cos(performance.now() / 1000 * Math.PI * 2 / AMMO[kind || 'gun'].top)); }
  const k = 1 - Math.exp(-dt * 22); vmGunUp += (P.gun - vmGunUp) * k; vmHandOn += (P.hand - vmHandOn) * k; if (vmGunUp < 1e-3) vmGunUp = 0; if (vmHandOn < 1e-3) vmHandOn = 0;
  for (const m of MAG_KINDS) vmMagHand[m].visible = false;
  // the weapon: up and turned, thrown over by the wrist as it lets one go, knocked as the new one goes home
  const C = CANT[kind || 'gun'], g = vmGunUp, J = P.jolt, F = P.flick; _me.set(C.r.x * g - 0.1 * J + 0.18 * F, C.r.y * g, C.r.z * g - 0.5 * F); vmTurn.quaternion.setFromEuler(_me);
  vmTurn.position.copy(vmGun.position).applyQuaternion(vmTurn.quaternion).negate().add(vmGun.position).addScaledVector(C.p, g); vmTurn.position.y += 0.035 * J - 0.03 * F;
  if (!kind) return; const n = A ? A.in : AMMO[kind].mag, next = A && A.sp.length ? Math.max(...A.sp) : 0, seat = vmMags[kind];
  seat.visible = P.seated; if (P.seated) { seatMag(seat, kind); fillMag(seat, kind, n); }
  { const lit = litRounds(n, P.light), none = A && (A.no || !P.seated); drawCount(kind, A ? (none ? '--' : lit) : '\u221e', A ? (none ? 'none' : magTone(kind, P.light < 1 ? Math.max(lit, 6) : n)) : 'ok', A ? Math.min(4, A.sp.length) : 0); }
  if (!vmGun.visible) return; const busy = !!o.hold || !!o.carry, w = busy ? 0 : vmHandOn; if (w <= 0 && !P.held) return;
  // the magazine in the hand, between the weapon's own well and the belt
  const M = MAG[kind], T = vmMagHand[kind]; seatMag(T, kind, P.slide); _mp.copy(T.position); _mgq.setFromEuler(T.rotation);
  _mp.multiplyScalar(0.75).applyQuaternion(vmGun.quaternion).add(vmGun.position).applyQuaternion(vmTurn.quaternion).add(vmTurn.position); _mgq.premultiply(vmGun.quaternion).premultiply(vmTurn.quaternion);
  const b = P.belt; _mp.lerp(VM_BELT, b); _mp.x -= 0.1 * Math.sin(Math.PI * b); _mgq.slerp(vmBeltQ, b); T.position.copy(_mp); T.quaternion.copy(_mgq); T.visible = !!P.held; if (P.held) fillMag(T, kind, P.held === 'old' ? vmOldN : next);
  if (w <= 0) return; const sl = vmSleeves[0]; Object.assign(vmMagWas, { on: true, s: sl.scale.z, z: sl.position.z }); vmMagWas.p.copy(vmLeft.position); vmMagWas.q.copy(vmLeft.quaternion);
  // the glove, round its lower half, the forearm back toward the shoulder
  _mh.set(-0.01, -M.len * 0.75 - 0.02, 0.01).applyQuaternion(_mgq).add(_mp); _md.subVectors(_mh, VM_MAG_SHOULDER); const len = _md.length(); _md.divideScalar(len); _mh.addScaledVector(_md, -0.05); _mq2.setFromUnitVectors(VM_FWD, _md).multiply(vmWristQ);
  vmLeft.position.lerp(_mh, w); vmLeft.quaternion.slerp(_mq2, w); const L = Math.min(1.1, Math.max(0.3, len / 0.75)); sl.scale.z += (L / VM_SL - sl.scale.z) * w; sl.position.z = 0.05 + VM_SL / 2 * sl.scale.z; vmLeft.visible = true; if (w > 0.4) { vmLeftF.k = P.held || b < 0.2 ? 0.8 : 0.35; vmBlade.visible = false; }
}
// where your own magazine is in the room now (world), for one let go to start from; false when your hands are not in the picture
function myMagAt(kind, p, q) { const g = vmMags[kind]; if (!g || !vmGun.visible) return false; g.updateWorldMatrix(true, false); g.getWorldPosition(p); g.getWorldQuaternion(q); return true; }
// your holding hand on what it holds (handgrip.js): the glove goes out to the point in the room the rules hold, on the suit or the steel, its sleeve drawn long back toward the
// shoulder, so a body held at arm's length is in the view with your hand closed on it. The hand that is free does it: the right one with the blade in the left, else the left.
// vmGripW: how far each glove has gone over to its grip (it eases in and out, and sits exactly on the point once there)
const vmGripW = [0, 0], _vj = V3(), _vgp = V3(), _vgd = V3(), _vgq = new THREE.Quaternion(), VM_FWD = V3(0, 0, -1), VM_PALM = 0.13, VM_SHOULDER = [V3(-0.3, -0.5, 0.05), V3(0.3, -0.5, 0.05)];
// vmTake: a weapon you took (addTake's, yours): for VM_TAKE seconds the free glove goes out to where it was and closes on it, as on a grip, then comes back
const VM_TAKE = 0.32, vmTakeP = V3(); let vmTakeT = -1e9;
export function vmTakeAt(at) { vmTakeP.fromArray(at); vmTakeT = performance.now(); }
const vmTaking = () => (performance.now() - vmTakeT) / 1000 < VM_TAKE;
function vmGrip(o, bladeL, dt) {
  const ok = !o.frozen && !o.zombie && !o.out && !o.scoped;
  const at = ok && (o.hold || o.grab) ? gripPoint(o.me, camera.getWorldDirection(_vgd), _vgp) : ok && vmTaking() ? _vgp.copy(vmTakeP) : null;
  const side = bladeL || o.carry ? 1 : 0, k = 1 - Math.exp(-dt * 12);
  for (let i = 0; i < 2; i++) {
    const on = !!at && i === side, g = i ? vmRight : vmLeft, sl = vmSleeves[i]; vmGripW[i] += ((on ? 1 : 0) - vmGripW[i]) * k; if (vmGripW[i] < 0.002) vmGripW[i] = 0;
    if (!on || vmGripW[i] === 0) { if (sl.scale.z !== 1) { sl.scale.z += (1 - sl.scale.z) * k; if (Math.abs(sl.scale.z - 1) < 0.01) sl.scale.z = 1; sl.position.z = 0.05 + VM_SL / 2 * sl.scale.z; } continue; }
    vmRig.updateWorldMatrix(true, false); const right = i && !bladeL; fpGrip(vmRig.worldToLocal(_vj.copy(at)), right ? 1 : -1);
    _vgd.subVectors(_vj, VM_SHOULDER[right ? 1 : 0]); const len = _vgd.length(); _vgd.divideScalar(Math.max(len, 1e-4)); _vj.addScaledVector(_vgd, -VM_PALM); // the glove's middle, a hand short of the point: the fingers close on it
    const w = vmGripW[i] > 0.97 ? 1 : vmGripW[i]; g.position.lerp(_vj, w); _vgq.setFromUnitVectors(VM_FWD, _vgd); g.quaternion.slerp(_vgq, w);
    const L = Math.min(1.3, Math.max(0.3, (len - VM_PALM) / 0.75)); sl.scale.z = 1 + (L / VM_SL - 1) * w; sl.position.z = 0.05 + VM_SL / 2 * sl.scale.z; // (its wrist end stays at the glove)
  }
}
export const kneeMat = new THREE.MeshStandardMaterial({ color: 0x4f9fd8, roughness: 0.6 });
export const knees = [new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 0.2), kneeMat), new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 0.2), kneeMat)];
knees[0].position.set(-0.17, -0.5, -0.72); knees[1].position.set(0.17, -0.5, -0.72); knees.forEach(k => { k.visible = false; viewModel.add(k); });
// the frozen-leg shield seen from your own eye: past each knee its shin runs on ahead and outward to a boot with the toes up, so the two legs stand as posts either side of the crosshair.
// Shown only while the shield is held (main.js): any other tuck is the two knees alone
export const kneeShins = knees.map((k, i) => { const g = new THREE.Group(), sx = i ? 1 : -1; g.visible = false; k.add(g);
  const shin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.42), kneeMat); shin.position.set(sx * 0.045, -0.01, -0.28); shin.rotation.y = -sx * 0.22; g.add(shin);
  const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.2, 0.1), kneeMat); boot.position.set(sx * 0.09, 0.03, -0.5); boot.rotation.y = -sx * 0.22; g.add(boot); return g; });

/* ally markers: a small lit diamond above every able soldier of your army, brighter for the selected toon */
const beaconMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }), MAX_SOLDIERS);
beaconMesh.count = 0; beaconMesh.frustumCulled = false; beaconMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(beaconMesh);
/* side marks (a room with gravity, pilot.js rangeMark): past 40 m a small downward triangle of the army's colour, edged dark so it reads on the pale sky as on the ground, drawn after the haze (transparent, last), over
   every able pilot of every side, facing the camera. Unlit and out of the fog, so its colour is the same at 120 m as at 40; trees still hide it */
const markShape = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.6, 0.35, 0, 0.6, 0.35, 0, 0, -0.55, 0], 3)); g.setIndex([0, 2, 1]); return g; })();
// a see-through surface with two sides is drawn twice by default, its back and then its front, and its material worked out again for each, every frame. Where light is only added, or the thing is flat, once is the same picture
const ONE_PASS = { forceSinglePass: true };
const markMesh = (color, order) => { const m = new THREE.InstancedMesh(markShape, new THREE.MeshBasicMaterial({ ...ONE_PASS, color, fog: false, toneMapped: false, transparent: true, depthWrite: false, side: THREE.DoubleSide }), MAX_SOLDIERS); m.count = 0; m.frustumCulled = false; m.renderOrder = order; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
const markEdge = markMesh(0x101418, 5), markFill = markMesh(0xffffff, 6), _mk = {}, _camW = V3(), _camQ = new THREE.Quaternion();

/* training targets: dark orbs with red seams, lit electric blue by a hit. In the sim they are soldiers (see s.orb) */
const MAX_ORBS = 8, orbGeo = new THREE.SphereGeometry(1, 28, 20), [orbMap, orbGlow] = orbDarkMaps();
const orbDark = instanced(new THREE.MeshStandardMaterial({ map: orbMap, emissiveMap: orbGlow, emissive: new THREE.Color(2.6, 2.6, 2.6), roughness: 0.3, metalness: 0.8 }), MAX_ORBS, orbGeo);
const orbLit = instanced(new THREE.MeshBasicMaterial({ map: orbLitMap(), color: new THREE.Color(1.15, 1.75, 3.2) }), MAX_ORBS, orbGeo);
const _ob = V3(0, 1, 0);

/* soldiers */
const _c = new THREE.Color(), _bq = new THREE.Quaternion(), _tilt = new THREE.Quaternion();
const armyColor = new Map();
const _suit = new THREE.Color();
const colorOf = a => { let c = armyColor.get(a.color); if (!c) { c = new THREE.Color(a.color); armyColor.set(a.color, c); } return c; };
const ZOMBIE_EYES = new THREE.Color(1.9, 2.4, 0.5), Y_AXIS = V3(0, 1, 0);

// a grip (poseHands): the glove's length past the wrist, and how far an arm may be drawn longer to put the hand on the point the rules hold the other suit by (it is HOLD.arm from
// the middle of the holder's shoulders, out of one shoulder a little further, where the arm drawn reaches 0.7)
const GLOVE_LEN = 0.1, GRIP_STRETCH = 1.6;
const SHOULDER = [V3(-ARM.shoulder, ARM.shoulderY, 0.02), V3(ARM.shoulder, ARM.shoulderY, 0.02)];
const NADE_HIGH = V3(0.27, 0.72, 0.42), NADE_HIGH2 = V3(0.02, 0.2, 0.56), NADE_LOW = V3(0.26, 0.1, 0.48), NADE_LOW2 = V3(0.2, 0.52, 0.52);
const POLE = [V3(-0.6, -0.55, -0.45), V3(0.6, -0.55, -0.45)];
const REST_OPEN = V3(-0.36, 0.2, 0.32), REST_GUN = V3(0.17, 0.36, 0.52), REST_SUPPORT = V3(0.04, 0.33, 0.56), REST_BLADE = V3(-0.27, 0.33, 0.6), REST_FLAG = V3(-0.36, 0.64, 0.2);
// the sword at rest, the one pose both views draw (first person: vmSwordPose): the hand low on the sword's side, the blade forward and a little up and in, so from the eye it lies in the lower right of the view, its point beside the crosshair
const REST_POINT = V3(0.1, 0.2, 1).normalize(), TWO_POINT = V3(-0.2, 0.92, 0.3).normalize(), HOLD_POINT = V3(-0.45, 0.88, 0.1).normalize(); // (HOLD_POINT: the other hand has hold of somebody, and the blade stands clear of him)
 // (TWO_POINT: held in both hands, up)
let swW = null; // the world being drawn (renderSoldiers): which hand a sword is in asks it
const bez = (out, a, b, c, t) => out.set(0, 0, 0).addScaledVector(a, (1 - t) * (1 - t)).addScaledVector(b, 2 * t * (1 - t)).addScaledVector(c, t * t);
// the guard: the hilt low on the left in front of the chest and the blade laid up across the body to the right shoulder, toward the look, so a guard is never read as a sword carried.
// GUARD_JOLT: the way a stopped blow knocks the blade and the hand behind it (back toward the chest, the point thrown back)
// The blade lies square to the side the guard faces (guardG), as in the view: guardLine is its way in the body's frame, whose right is -x, and guardHand where the hilt is
const GUARD_HAND = V3(), GUARD_UP = V3(), KNOCK_UP = V3(-0.75, -0.25, 0.6).normalize(), GUARD_JOLT = V3(0, 0.35, -0.8);
const guardFrame = (s, m) => { guardLine(s.guardG, GUARD_HAND, GUARD_UP, mainHand(s)); mirX(GUARD_HAND, m); mirX(GUARD_UP, m); }; // (m: into a pose in a mirror) // (the rules' own: what a blade meets is what is drawn)
const SL0 = V3(-0.5, 0.78, 0.18), SL1 = V3(-0.02, 0.62, 0.82), SL2 = V3(0.38, -0.02, 0.6);   // a cut: high left to low right
const TH0 = V3(-0.42, 0.66, -0.25), TH1 = V3(-0.12, 0.55, 0.85);                               // a throw: wind back, release
const _fo = V3(), _pq3 = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _ln = V3(), _t1 = V3(), _t2 = V3(), _p0 = V3(), _cd = V3(), _tl = V3(), _tr = V3();

/* the same change on another suit: the gun hand comes in and up, the other goes to the magazine, to the belt and back. r.mag: this frame's pose (magpose.js), for the magazines renderSoldiers draws */
const MAG_GUN = V3(0.1, 0.3, 0.4), MAG_BELT = V3(-0.22, -0.16, 0.17), MAG_WELL = { gun: V3(0, -0.1, 0.17), m24: V3(0, -0.07, 0.24), pistol: V3(0, -0.06, 0.18) };
function poseChange(s, r) {
  const at = s.rl > 0 && s.rlK === s.hand && s.am && s.am[s.hand] ? changeAt(s) : null; if (at == null) { r.mag = null; r.magOn = false; return; }
  if (!r.magOn) { r.magOn = true; r.magFrom = s.am[s.hand].no ? at : 0; r.magN = s.am[s.hand].in; } const P = r.mag = changePose(at, changePlan(s.hand, s.rlD), s.rlD, r.magFrom, r.magP || (r.magP = newPose()));
  _tr.lerp(MAG_GUN, P.gun); _tr.y += 0.05 * P.jolt - 0.08 * P.flick; if (s.hold || s.carry || s.contact && s.grab && P.hand <= 0) return;
  _v.copy(_tr).add(MAG_WELL[s.hand]); _v.y -= 0.12 * P.slide; _v.lerp(MAG_BELT, P.belt); _tl.lerp(_v, P.hand);
}
const PRONE_POLE = [V3(-0.9, 0, 0.35), V3(0.9, 0, 0.35)]; // the elbows out to the sides and on the floor, lying flat
const HANG = [V3(-0.3, -0.36, 0.14), V3(0.3, -0.36, 0.14)]; // a suit that is down, in a room with gravity: the hands hang at its sides
/* the gun in a soldier's hand points where his shots go (gunaim.js), whatever his body is doing: along the shot he has just fired, else along his look. A.gun is its turn in the world, eased from one aim
   to the next, but on the line of a shot at once. False: no gun in hand, or nobody aiming it (frozen, down), and it lies the way the body does */
const _gd3 = V3(), _gq = new THREE.Quaternion(), _grel = new THREE.Quaternion();
function gunDir(s, now, out) { const f = s.fxAim; return f && now - f.t < GUN_AIM.life * 1000 ? out.copy(f.d) : out.copy(s.aim); }
const gunUp = (s, limp) => (s.hand === 'gun' || s.hand === 'm24' || s.hand === 'pistol') && !s.zombie && !limp && !s.full && !s.fr.arms && !s.block;
function chestAim(s, A, q, now, dt, on) { // the chest turns part of the way after the gun
  let x = 0, y = 0; if (on) { gunDir(s, now, _gd3).applyQuaternion(_grel.copy(q).invert()); const h = Math.hypot(_gd3.x, _gd3.z); y = h > 0.05 ? clamp(Math.atan2(_gd3.x, _gd3.z), -GUN_AIM.twist, GUN_AIM.twist) : 0; x = clamp(-Math.atan2(_gd3.y, h), -GUN_AIM.bend, GUN_AIM.bend); }
  const k = 1 - Math.exp(-dt * GUN_AIM.ease); A.gunX += (x - A.gunX) * k; A.gunY += (y - A.gunY) * k;
}
function aimGun(s, A, qd, now, dt, on) {
  if (!on) { A.gunOn = false; return false; }
  gunTurn(gunDir(s, now, _gd3), qd, _gq); const fresh = !!s.fxAim && now - s.fxAim.t < 120, P = s.rig && s.rig.mag; if (P) _gq.slerp(qd, P.gun); // (a magazine being changed: the gun comes back to the chest)
  if (!A.gunOn || fresh || !(dt > 0)) A.gun.copy(_gq); else A.gun.slerp(_gq, 1 - Math.exp(-dt * GUN_AIM.ease)); A.gunOn = true; return true;
}
// where the hands want to be this frame, in the body's frame (X right, Y head, Z chest). Frozen arms stay put
// qd: the orientation the upper body is drawn at (every world point a hand goes to is taken into its frame)
const _seat = {};
/* the edge he is about to go up (the rules' ledge.js finds it at about an eighth of a second away; this looks a little farther): true with its place and its way out in P. A look ahead at the height of his shins, and one down on what stands there */
const _eo = V3(), _ed = V3(), _eN = V3();
function edgeAhead(s, w, P) {
  const L = w.mv.ledge, u = Math.hypot(s.vel.x, s.vel.z); if (!(u > 2) || s.ledge || s.kerb || s.line || s.line2 || s.run || s.roll || s.tucked || s.crouched || s.prone || s.full || s.fr.arms || s.zombie || s.hold || s.heldBy || s.block || s.carry) return false;
  const p = s.rpos || s.pos; _ed.set(s.vel.x / u, 0, s.vel.z / u); _eo.copy(p).y -= R - 0.35; const d = rayEnv(_eo, _ed); if (!(d - R < u * LEDGE.ahead)) return false;
  P.at.copy(_eo).addScaledVector(_ed, d); nearestSurface(_eo.copy(P.at).addScaledVector(_ed, -0.03), _eN, R); if (Math.abs(_eN.y) > 0.3 || _eN.dot(_ed) > -L.keys) return false;
  const high = p.y - R + L.high + 0.3; _eo.copy(P.at).addScaledVector(_ed, 0.1).y = high; const top = high - rayEnv(_eo, _ed.set(0, -1, 0)), over = top - (p.y - R); if (over < L.low || over > L.high) return false;
  P.at.y = top; P.n.copy(_eN).setY(0).normalize(); return true;
}
// which arm his gun is in this frame (gunside.js). When it changes, the pose is turned over and what was drawn is where the hands set out from. Your own body, under your own eyes, keeps the sword's pose (poseOwn)
let poseOwn = false;
function gunSide(s, r, now, limp) {
  if (r.gh === undefined) r.gh = 1; if (limp || s.fr.arms || s.full) return; const A = s.anim, S = r.G && r.G.S;
  if (S && (s.fxAim && s.fxAim.t > S.t || s.arc || s.guard && S.from === 'pistol')) S.t = -1e9; if (s.hand === 'pistol' && s.fxAim && s.fxAim.t > r.dwT) r.dwT = -1e9; // (a shot, a cut or a guard ends the change)
  r.leave = !poseOwn && !s.carry && !s.zombie && !s.arc && !s.guard && hipping(S, s.hand, now);
  const g = gunArm((!!s.hand && s.hand !== 'blade' || r.leave) && !poseOwn, !r.leave && !!(s.carry || s.zombie || handing(S, s.hand, now) || r.dwOn || r.dwOn === false && now - r.dwT < 380), s.lefty);
  if (g === r.gh) return; r.gh = g; if (A && A.ease) startEase(A.ease); _v.copy(r.L); mirX(r.L.copy(r.R), true); mirX(r.R.copy(_v), true); const c = r.gL; r.gL = r.gR; r.gR = c;
}
function poseHands(s, now, dt, legs, sw, limp = false, qd = s.q) {
  const r = s.rig || (s.rig = { L: REST_BLADE.clone(), R: REST_GUN.clone(), phase: 0, init: false, gL: 1, gR: 1, into: V3(), on: false, rope: [false, false] });
  gunSide(s, r, now, limp); const m = r.gh === 0, G0 = m ? 1 : 0, G1 = 1 - G0; // (m: posed in a mirror, gunside.js; G0, G1: the body's own arm that the pose's arm 0 and arm 1 are)
  r.flat = false; if (limp) { r.grip = -1; const k = r.init ? 1 - Math.exp(-dt * 6) : 1; r.L.lerp(HANG[0], k); r.R.lerp(HANG[1], k); r.gL = r.gR = 0.3; r.on = false; r.init = true; return r; } // down: the arms hang
  if (s.fr.arms || s.full) r.mag = null;
  if ((s.fr.arms || s.full) && r.init) return r;
  const t = now / 1000, k = r.init ? 1 - Math.exp(-dt * 16) : 1; r.init = true;
  _tr.copy(REST_GUN); _tl.copy(s.carry ? REST_FLAG : s.blade && s.hand === 'blade' ? REST_BLADE : REST_SUPPORT);
  if (s.anim && s.anim.gunOn) { mirQ(_grel.copy(qd).invert().multiply(s.anim.gun), m); gunHand(REST_GUN, SHOULDER[1], _grel, _tr); if (!s.carry) { gunHand(REST_SUPPORT, SHOULDER[1], _grel, _t1); if (_t1.distanceTo(SHOULDER[0]) < ARM.upper + ARM.fore) _tl.copy(_t1); } } // both hands go where the gun points; the second lets go of what it cannot reach
  _fo.copy(_tl); const free = handsFree(s); if (free) { _tl.copy(REST_OPEN); _tr.copy(REST_OPEN); _tr.x = -_tr.x; } // two open hands
  // the fingers: how far each hand is closed (0 open, 1 round something), and, when what it holds is the room, which way the room is
  let snap = false, snapR = false, gL = s.carry || (s.blade && s.hand === 'blade') ? 1 : 0.15, gR = s.hand === 'gun' || s.hand === 'm24' || s.hand === 'grenade' || s.hand === 'pistol' ? 1 : 0.15; r.on = false; r.grip = -1;
  const other = s.hand === 'blade' && !!s.blade && !s.carry && !s.zombie && !!swW && swordSide(swW, s) !== mainHand(s); if (other) { _tr.copy(REST_BLADE); _tr.x = -_tr.x; gR = 1; } r.sword = other ? 1 : 0; // the sword passed to his other hand, his own on a rope
  if (s.zombie) { // reaching, clawing at the air
    gL = gR = 0.45;
    _tl.set(-0.22, 0.52 + Math.sin(t * 7 + s.id) * 0.12, 0.6 + Math.cos(t * 5.3 + s.id) * 0.1);
    _tr.set(0.22, 0.52 + Math.sin(t * 7 + s.id + 2.1) * 0.12, 0.6 + Math.cos(t * 4.7 + s.id) * 0.1);
  } else if (legs.prone > 0.5 && !s.hold && !s.heldBy) { // lying flat: the forearms on the floor, the weapon across them; moving, the elbows take turns (the low crawl)
    const a = Math.sin(legs.phase) * 0.11 * legs.low; r.flat = true;
    if (s.hand === 'gun' || s.hand === 'm24' || s.hand === 'pistol') { _tr.set(0.15, 0.9 - a * 0.4, 0.2); _tl.set(-0.1, 1.04 + a * 0.4, 0.2); gL = gR = 1; } else if (s.noHands) { _tl.set(-0.15, 0.74, 0.02); _tr.set(0.15, 0.74, 0.02); gL = gR = 1; } /* (beaten in the cell, chase.js: his arms over his head) */ else { _tl.set(-0.26, 0.98 + a, 0.2); _tr.set(0.26, 0.98 - a, 0.2); gL = gR = 0.8; }
  }
  else if (s.hold) { // one hand closed on the point of the other suit the rules hold it by (holdS.p, or on a mirror HOLD.arm out toward it), the other keeps what it has
    const o = s.hold, at = s.rpos || s.pos, side = s.blade && s.hand === 'blade' ? 1 : 0, T = side ? _tr : _tl;
    if (s.holdS) T.copy(o.rpos || o.pos).add(s.holdS.p); else { _v.set(0, HOLD.shoulder, 0).applyQuaternion(qd).add(at); T.subVectors(o.rpos || o.pos, _v).setLength(HOLD.arm).add(_v); } // (a mirror: HOLD.arm from the shoulders' middle toward the other suit, as the rules reach)
    mirX(T.sub(at).applyQuaternion(_qi.copy(qd).invert()), m); _v.subVectors(T, SHOULDER[side]); const far = _v.length(); T.addScaledVector(_v, -GLOVE_LEN / Math.max(far, 1e-3)); // the wrist, a glove short of it
    r.grip = side; r.stretch = clamp((far - GLOVE_LEN) / (ARM.upper + ARM.fore - 0.01), 1, GRIP_STRETCH); if (side) gR = 1; else gL = 1;
  }
  else if (s.heldBy && !s.zombie) { // held: both hands shove at the holder's chest, working against the grip (what is in them stays in them)
    const h = s.heldBy; mirX(_ln.subVectors(h.rpos || h.pos, s.rpos || s.pos).applyQuaternion(_qi.copy(qd).invert()), m); _ln.y -= 0.25; if (_ln.lengthSq() < 1e-4) _ln.set(0, 0, 1); _ln.normalize(); const w = Math.sin(t * 9 + s.id) * 0.07;
    _tl.copy(SHOULDER[0]).addScaledVector(_ln, 0.58 + w); _tr.copy(SHOULDER[1]).addScaledVector(_ln, 0.58 - w); if (gL < 1) gL = 0.5; if (gR < 1) gR = 0.5;
  }
  else if (s.swing) { // the hand on the point you go round. A mirror is not told the point: the nearest surface is close enough to draw
    _qi.copy(qd).invert(); if (s.swing.at) _ln.copy(s.swing.at).sub(s.pos); else { nearestSurface(s.pos, _ln, R); _ln.negate(); } mirX(_ln.normalize().applyQuaternion(_qi), m); _tl.copy(SHOULDER[0]).addScaledVector(_ln, 0.6); gL = 1; r.on = true; r.into.copy(_ln);
  } else if (onHilt(s) && !s.zombie) { _tl.set(-0.16, 0.36, 0.46); _tr.set(-0.05, 0.27, 0.42); gL = gR = 1; // both hands on the sword, up before the right shoulder
  } else if (s.braceT >= 0 && !s.contact && !s.zombie) { // the brace draft (sim/brace.js): the second hand comes to the weapon and both close on it; a rifle held out in front, a blade's hilt held in both
    if (s.hand === 'blade') { _tl.set(-0.1, 0.3, 0.5); _tr.set(0.07, 0.31, 0.49); } else { /* a rifle or gun: both hands keep their rest places on it (REST_GUN, REST_SUPPORT), closed */ } // (the left hand's place is inside an arm's length of its shoulder: ARM.upper + ARM.fore, 0.61 m)
    gL = gR = 1;
  }
  else if (!s.contact && s.wantGrab && !(s.anim && s.anim.ground && s.anim.ground.W && s.anim.ground.mode === 'air')) { _tl.set(-0.62, 0.62, 0.12); if (!(s.anim && s.anim.gunOn)) _tr.set(0.62, 0.62, 0.12); gL = 0; if (s.hand !== 'gun' && s.hand !== 'm24' && s.hand !== 'grenade' && s.hand !== 'pistol') gR = 0; } // arms out, reaching, hands wide open (a hand that aims a gun stays on it)
  else if (legs.handTo) { _tl.copy(SHOULDER[0]).addScaledVector(mirX(_v.copy(legs.handTo), m), 0.6); if (s.hand !== 'gun' && s.hand !== 'm24' && s.hand !== 'grenade' && s.hand !== 'pistol') _tr.copy(SHOULDER[1]).addScaledVector(_v, 0.6); } // head first at a surface: a hand goes out ahead of it
  else if (s.contact && (s.grab || s.crawl || s.absorb) && (s.contact.n.dot(s.up) > 0.6 || s.anim && s.anim.atWall)) { // on its feet: no hand is on the room. The sword stays ready, the free arm swings against the leg on its side; a gun is held as it is
    const st = s.crawl ? legs.stride || 0 : 0, sw1 = (m ? -st : st) * GAIT.arm, armed = !!s.blade && s.hand === 'blade';
    if (armed || free) { if (!s.carry && (free || other)) _tl.set(-0.31, 0.02 + Math.max(0, -sw1) * 0.5, 0.2 - sw1); if (!other) _tr.set(0.31, 0.02 + Math.max(0, sw1) * 0.5, 0.2 + sw1); }
    if (armed) { const H = other ? _tr : _tl; H.z += (other ? 1 : -1) * sw1 * 0.2; H.y -= 0.02 * Math.abs(st); }
  }
  else if (s.contact && (s.grab || s.crawl || s.absorb || s.swing)) {
    // hands on the steel: the surface plane under the body, hand over hand along the crawl
    _ln.copy(legs.n); _qi.copy(qd).invert(); mirX(_ln.applyQuaternion(_qi), m);
    _p0.copy(_ln).multiplyScalar(legs.sink - R * 0.98); // (a crouch brings the torso nearer the steel the hand is on)
    r.on = true; r.into.copy(_ln).negate(); gL = 1; if (s.crawl || free) gR = 1;
    _t1.set(1, 0, 0).addScaledVector(_ln, -_ln.x); if (_t1.lengthSq() < 0.05) _t1.set(0, 1, 0).addScaledVector(_ln, -_ln.y); _t1.normalize(); _t2.crossVectors(_ln, _t1);
    if (s.crawl) {
      mirX(_cd.copy(s.vel).applyQuaternion(_qi), m); _cd.addScaledVector(_ln, -_cd.dot(_ln)); if (_cd.lengthSq() < 0.01) _cd.copy(_t2); _cd.normalize();
      r.phase += dt * 7; const a = Math.sin(r.phase) * 0.24, lift = Math.max(0, Math.cos(r.phase)) * 0.12;
      _tl.copy(_p0).addScaledVector(_t1, -0.27).addScaledVector(_cd, a).addScaledVector(_ln, lift);
      _tr.copy(_p0).addScaledVector(_t1, 0.27).addScaledVector(_cd, -a).addScaledVector(_ln, Math.max(0, -Math.cos(r.phase)) * 0.12);
    } else if (s.blade && s.hand === 'blade' && !s.carry) { _tr.copy(_p0).addScaledVector(_t1, 0.26).addScaledVector(_t2, 0.12); gL = 1; gR = 1; } // the blade's hand keeps the blade: the free one holds on
    else { _tl.copy(_p0).addScaledVector(_t1, -0.26).addScaledVector(_t2, 0.12); if (free) _tr.copy(_p0).addScaledVector(_t1, 0.26).addScaledVector(_t2, 0.12); } // one hand holds on, the other keeps the gun; with none to keep, both hold on
  }
  else if (s.tucked && !s.contact && !s.fr.legs && !s.zombie && !s.block) { // a ball: a free hand holds the shins in
    const armed = !!s.blade && s.hand === 'blade'; if (armed || free) { if (!s.carry && (free || other)) { _tl.set(-0.15, 0.22, 0.42); gL = 0.7; } if (!other) { _tr.set(0.15, 0.22, 0.42); gR = 0.7; } } }
  // the climb (climbpose.js): on a wall where there is gravity the hands go up it one after the other, each put down above the head and kept on its place while the body is pulled past it.
  // A hand with a weapon in it reaches too, held off the wall. The view through his own eyes stands back from the wall, so there the arms reach out toward their places
  { const CL = s.anim && s.anim.climb; if (CL && CL.k > 0.01 && legs.hasN && !s.hold && !s.heldBy && !s.zombie && !s.swing) { _qi.copy(qd).invert(); const G = legs.d - legs.sink, heldL = !!s.carry || (!!s.blade && s.hand === 'blade' && !other), heldR = other || s.hand === 'gun' || s.hand === 'm24' || s.hand === 'grenade' || s.hand === 'pistol';
    mirX(climbToBody(CL, climbLimb(CL, 'hand', G0, G, _v, heldL ? CLIMB.gunOff : 0), _qi), m); _tl.lerp(_v, CL.k); mirX(climbToBody(CL, climbLimb(CL, 'hand', G1, G, _v, heldR ? CLIMB.gunOff : 0), _qi), m); _tr.lerp(_v, CL.k);
    if (!heldL) gL = CL.pair[G0].on ? 0.85 : 0.2; if (!heldR) gR = CL.pair[G1].on ? 0.85 : 0.2; r.on = true; mirX(r.into.copy(CL.z).applyQuaternion(_qi), m); if (CL.k > 0.9) snap = snapR = true; } }
  // on his feet in the City (groundpose.js): the arms swing against the legs, the sword is carried low at his side until he uses it; a gun is carried the same way in one hand (figGun), and the other arm swings
  { const GP = s.anim && s.anim.ground; if (GP && !s.hold && !s.heldBy && !s.zombie && !(legs.prone > 0.5)) { const bl = !!s.blade && s.hand === 'blade', w = groundLow(GP); const gn = s.hand === 'gun' || s.hand === 'm24' || s.hand === 'pistol'; if (!s.carry && (free || bl || gn)) _tl.lerp(mirX(groundHand(GP, G0, bl && !other, _v), m), bl && !other || gn ? crossOf(s.anim, s) > 0.6 ? 0 : w : GP.k); if (free || bl) _tr.lerp(mirX(groundHand(GP, G1, other, _v), m), other ? w : GP.k); } }
  // running along a wall, kicking off it, hanging from a rope (flowpose.js): the near hand brushes the wall, an empty hand balances, a weapon is carried
  { const FL = s.anim && s.anim.flow; if (FL && FL.mode) { _qi.copy(qd).invert(); const bl = !!s.blade && s.hand === 'blade', gn = s.hand === 'gun' || s.hand === 'm24' || s.hand === 'pistol'; if (!s.carry && (free || bl || gn || s.hand === 'grenade' && FL.mode === 'ledge') && !busyHands(s, now)) { if (flowHand(FL, G0, _qi, FL.gap, bl && !other, _v)) { _tl.copy(mirX(_v, m)); if (!(bl && !other)) gL = 0.15; if (FL.mode === 'ledge') { snap = true; if (FL.E.hold[G0] > 0.3) { gL = 0.45; r.on = true; mirX(r.into.set(0, -1, 0).applyQuaternion(_qi), m); } } } if ((free || bl) && flowHand(FL, G1, _qi, FL.gap, other, _v)) { _tr.copy(mirX(_v, m)); if (!other) gR = 0.15; if (FL.mode === 'ledge') { snapR = true; if (FL.E.hold[G1] > 0.3) gR = 0.55; } } } } }
  if (s.anim && s.blade && s.hand === 'blade' && !s.carry && !s.zombie && !s.arc) { const w = ledgeArms(s.anim); if (w > 0) { ledgeSword(other ? 1 : -1, _v, null); (other ? _tr : _tl).lerp(_v, w); } } // (the sword up off the wall: ledgepose.js)
  // an edge just before him: the hand that goes on it sets out before the climb begins (edgeAhead)
  { const P = s.anim && s.anim.reach, FL = s.anim && s.anim.flow; if (P && P.k > 0 && !(FL && FL.mode === 'ledge') && !s.carry && !s.hold && !s.zombie && !busyHands(s, now)) { _qi.copy(qd).invert(); const one = free ? -1 : edgeArm(s, r.gh, swordArm(s, other)); for (let a = 0; a < 2; a++) { if (one >= 0 && a !== one) continue; const k = m ? 1 - a : a;
    mirX(ledgeHand(P, a, _v).sub(s.rpos || s.pos).applyQuaternion(_qi), m).sub(SHOULDER[k]); const l = _v.length(); if (l > LEDGE.arm) _v.multiplyScalar(LEDGE.arm / l); (k ? _tr : _tl).lerp(_v.add(SHOULDER[k]), P.k); if (k) gR *= 1 - P.k; else gL *= 1 - P.k; } } }
  // the frozen-leg shield: the gun goes out between the shins
  if (shielding(s) && s.hand === 'gun' && !s.zombie && !s.hold) _tr.copy(SHIELD.gun);
  // a rope in hand: that arm reaches along the rope's line, out hard as it fires and then holding it (the ribbon leaves from this hand). A hand on a swing keeps to its blade
  // with a weapon out it is the empty hand, whichever rope it is, and a second one is round the weapon's wrist, which stays as it was (ropeArm)
  r.rope[0] = r.rope[1] = false; r.free = r.leave ? freeOf(r.gh) : pilotOn || free ? 0 : s.carry ? m ? 1 : -1 : s.hand === 'blade' && s.blade ? other !== m ? 1 : -1 : s.hand ? freeOf(r.gh) : 0;
  for (let k = 0; k < 2; k++) { const l = k ? s.line2 : s.line; if (!l || s.zombie || s.hold) continue; const seat = ropeSeat(l, k ? s.line : s.line2, r.free, _seat), arm = m ? 1 - seat.arm : seat.arm; if (!seat.fist) continue; r.rope[arm] = true;
    const to = l.body ? l.body.rpos || l.body.pos : l.wraps && l.wraps.length ? l.wraps[l.wraps.length - 1].at : l.at; mirX(_ln.subVectors(to, s.pos).applyQuaternion(_qi.copy(qd).invert()), m); if (_ln.lengthSq() < 1e-4) continue; _ln.normalize();
    const fired = now - ((s.fxLine && s.fxLine[m ? l.side > 0 ? 0 : 1 : arm]) || -1e9), reach = fired < 160 || s.anim && s.anim.flow && !s.contact || s.run ? 0.6 : 0.5, T = arm ? _tr : _tl;
    if (pilotOn) { const out = fired < 250 ? 1 - fired / 500 : 0.5; _p0.copy(T); T.copy(SHOULDER[arm]).addScaledVector(_ln, 0.55 * out + 0.12).add(_v.set(0, -0.12, 0.12)); T.lerp(_p0, 0.5 * (1 - out)); } // a pilot's rope leaves from the hip: the arm points the shot out and then eases back to a held pose, bent, leaning the rope's way
    else { T.copy(SHOULDER[arm]).addScaledVector(_ln, reach + 0.04); T.x *= 0.6; T.z += 0.08; clearHead(T, arm ? 1 : -1, _ln.z < 0); (r.ropeT || (r.ropeT = [V3(), V3()]))[arm].copy(T); } (r.ropeD || (r.ropeD = [V3(), V3()]))[arm].copy(_ln); if (arm) gR = 1; else gL = 1; } // (up along the rope and in over the head's side, so he hangs under his hand; ropeD: the way the rope goes through the fist)
  if (s.guard && !s.zombie) { guardFrame(s, m); if (other) { _tr.copy(GUARD_HAND); gR = 1; } else { _tl.copy(GUARD_HAND); gL = 1; } if (onHilt(s)) { _tr.copy(GUARD_HAND); _tr.x += 0.04; _tr.y -= 0.1; gR = 1; } } r.gk = (r.gk || 0) + ((s.guard ? 1 : 0) - (r.gk || 0)) * k; // the hilt low in front of the chest, the blade standing up from it
  // a sign: the free arm (the one not on the blade) points, beckons, waves; nothing a swing, a grip or a hold needs is taken from them
  const sg = s.fxSign; if (sg && !s.zombie && !s.hold && !s.heldBy && !s.arc && !s.fr.arms) { const u = (now - sg.t) / 1000, L = SIGN_LOOK[sg.kind];
    if (!L || u > L.life * 0.85) s.fxSign = null; else { const P = sg.aim && (sg.aim.c || sg.aim.rpos || sg.aim.pos); if (P) mirX(_ln.subVectors(P, s.rpos || s.pos).applyQuaternion(_qi.copy(qd).invert()).normalize(), m); else _ln.set(0, 0.3, 1).normalize();
      gR = signHand(L.arm, SHOULDER[1], _ln, u, _tr); if (L.arm === 'sweep') { signHand('sweep', SHOULDER[0], _ln, u + 0.3, _tl); gL = 0; } } }
  // a back curled over the knees does not carry the sword down with it: at rest it stays where the look is
  if (r.level && s.hand === 'blade' && !s.guard && !s.arc && !s.carry && !s.hold) (other ? _tr : _tl).applyAxisAngle(X_AXIS, -r.level);
  r.fore = !s.carry && (s.hand === 'gun' || s.hand === 'm24' || (s.hand === 'pistol' && (s.pilot == null || s.braceT >= 0))) && _tl.distanceToSquared(_fo) < 1e-8 && !(now - (s.fxSlash || -1e9) < 260) && !(now - (s.fxThrow || -1e9) < 340); // nothing else asks for the second hand: it is under the gun
  poseChange(s, r); if (r.mag && r.mag.hand > 0.4 && !s.hold && !s.carry) { gL = 1; r.on = false; }
  // a cut and a throw run on the client's clock from the moment their event arrived
  const us = s.fxSlash ? (now - s.fxSlash) / 260 : 9, ut = s.fxThrow ? (now - s.fxThrow) / 340 : 9;
  if (us < 1) { const u = 1 - (1 - us) * (1 - us); if (s.zombie) { bez(_tr, _v.set(0.5, 0.78, 0.18), _v2.set(0.02, 0.62, 0.82), _v3.set(-0.38, -0.02, 0.6), u); snapR = true; snap = !!s.zombie; } else { bez(_tl, SL0, SL1, SL2, u); snap = true; } }
  else if (ut < 1) { if (ut < 0.4) _tl.lerpVectors(REST_BLADE, TH0, ut / 0.4); else _tl.lerpVectors(TH0, TH1, (ut - 0.4) / 0.6); snap = true; }
  const un = s.fxNade ? (now - s.fxNade) / 420 : 9; if (un < 1 && !s.zombie) { const A0 = s.fxNadeSoft ? NADE_LOW : NADE_HIGH, A1 = s.fxNadeSoft ? NADE_LOW2 : NADE_HIGH2; _v3.copy(_tr); if (un < 0.16) _tr.lerp(A0, un / 0.16); else if (un < 0.5) _tr.lerpVectors(A0, A1, smooth((un - 0.16) / 0.34)); else _tr.copy(A1).lerp(_v3, smooth((un - 0.5) / 0.5)); gR = un < 0.5 ? 0 : 1; snapR = true; } // a grenade on its way: the arm goes out after it, over the shoulder or, thrown short, from below, and comes back for the next
  if (arcPose(s, s.pos)) { const T = other ? _tr : _tl; mirX(T.copy(_ag).addScaledVector(_ad, ARC_HAND).sub(s.pos).applyQuaternion(_qi.copy(qd).invert()), m); if (other) { gR = 1; snapR = true; } else { gL = 1; snap = true; } } // the real swing: the hand is on the blade the rules sweep
  // the other hand counter-moves through a swing: drawn back toward the chest and away from the sweep, most in the middle of the arc
  // (through the follow-through and the recovery too, on the same curve)
  const sa = !s.zombie && shownArc(s); if (sa && (sa.heavy || sa.two) && onHilt(s)) { mirX(_tr.copy(_ag).addScaledVector(_ad, ARC_HAND - 0.12).sub(s.pos).applyQuaternion(_qi.copy(qd).invert()), m); gR = 1; snapR = true; } else if (sa && !other && !s.ledge) { const a = sa, u = clamp(swingAngle(a, arcTick(a) - a.t0) / (a.ang ?? ARC_MED), 0, 1), e = Math.sin(Math.PI * u); mirX(_cd.fromArray(a.d).applyQuaternion(_qi.copy(qd).invert()), m);
    _tr.add(_v.set(-_cd.x * 0.14 * e, -0.05 * e, -0.16 * e)); }
  if (us < 1 || ut < 0.4) gL = 1; else if (ut < 1) gL = 0; // closed on the hilt through a cut and a wind-up, open as it leaves
  if (!pilotOn) { if (r.rope[0]) { _tl.copy(r.ropeT[0]); gL = 1; snap = false; } if (r.rope[1]) { _tr.copy(r.ropeT[1]); gR = 1; snapR = false; } } // whatever the other hand does, the one on a rope stays on it
  r.gL += (gL - r.gL) * k; r.gR += (gR - r.gR) * k;
  if (snap) r.L.copy(_tl); else r.L.lerp(_tl, k);
  if (snapR) r.R.copy(_tr); else r.R.lerp(_tr, k);
  return r;
}

const _fa = V3(), _fb = V3(), _sh = V3(), _el = V3(), _hd = V3(), _wa = V3(), _wb = V3(), _dir = V3(), _ctr = V3();
// a box spanning local points A..B of a body (width w, depth dz), placed in the world
function boneMatrix(pos, q, A, B, w, dz, scale) {
  _wa.copy(A).multiplyScalar(scale).applyQuaternion(q).add(pos); _wb.copy(B).multiplyScalar(scale).applyQuaternion(q).add(pos);
  _dir.subVectors(_wb, _wa); const len = _dir.length() || 1e-3; _dir.divideScalar(len);
  _bq.setFromUnitVectors(Y_AXIS, _dir); _ctr.addVectors(_wa, _wb).multiplyScalar(0.5);
  _s.set(w * scale, len, dz * scale); return _m4.compose(_ctr, _bq, _s);
}
// the same for a suit of bodies.js (bodyFrame)
const _rootM = new THREE.Matrix4(), _limbM = new THREE.Matrix4();
const bodyBone = (pos, q, A, B, scale) => _m4.multiplyMatrices(_rootM.compose(pos, q, _s.setScalar(scale)), bodyFrame(A, B, _limbM));
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);
/* the real swing (TUNE.swing, an experiment): while a soldier has s.arc, its blade is drawn where the rules say it is (bladePoseAt), from the hand to the point.
   Every pose is asked of the rules at an angle of the arc (arc.th's own measure), never worked out here: the sweep is theirs, and so is whatever they add to the arc next */
const ARC_HAND = BLADE.knife - BLADE.len; // the hand, metres from the rules' grip (the shoulder) along the blade: the arm (0.75), so the hand to the point is the knife, BLADE.len
const ARC_MED = ARC.angle * Math.PI / 180;
// how long a swinging blade is, shoulder to point: the long knife (BLADE.knife), one length in every room, every view and every world, old recordings too
let bladeLen = BLADE.knife;
// a world's own blade (the test room's options): every view draws the length the rules cut with
export function setBlade(w) { const b = w && w.blade > 0 ? w.blade : BLADE.len; KNIFE_REACH = b; KNIFE_U = b / 0.75 - VM_GRIP; bladeLen = ARC_HAND + b; }
// a pilot's speed streaks (three a pilot going fast)
const arcTrail = instanced(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }), 224);
const _hm = V3(), _pose = { grip: V3(), tip: V3() }, _ag = V3(), _ad = V3(), ORIGIN = V3(), NO_TURN = new THREE.Quaternion();
let arcAlpha = 1, drawTick = 0; export const setArcAlpha = a => { arcAlpha = a; }; // how far the frame is past the last tick (toward the next), and that tick (renderSoldiers sets it)
// the blade this frame, `back` radians behind where it is, riding with the body as drawn at `pos`: _ag the grip, _ad the way it points, _pose.tip the point. false when `s` is not swinging.
// A frame after a tick is drawn at that fraction of a tick past it on the rules' curve (in the release: on the way to the next tick's angle, never back between the last two), so the blade on screen is where the rules have tested it or are about to
// The whole swing is drawn, not only the part that cuts: the rules' curve (swingPose) from the press through the wind-up, the release, the follow-through and the recovery.
// The rules end a swing (s.arc = null) when its release is over, so the page keeps that arc (keptArc, never on the soldier: the page does not write the world) until the recovery's
// last tick, and then the body's own rest pose takes over. One place for every blade and hand: first person, third person, the mirror online and the replay all ask here
const keptArc = new WeakMap();
// a blade that struck something hard (events: clang, glance, guard, clash): what is kept of its swing is thrown back from where it met it. k: how hard, 0.5 to 1
export function throwBack(s, tick, k = 1) { const a = s.arc || keptArc.get(s); if (!a || a.back) return; keptArc.set(s, { ...a, out: true, back: { e: Math.max(0, tick - a.t0), th: a.th, k } }); }
const swingEnd = a => a.back ? a.back.e + RECOIL.stop + RECOIL.out + RECOIL.home : (a.ticks ?? ARC.ticks) + ARC.followTicks + ARC.recover; // ticks from the blade leaving until it is back at rest
export function shownArc(s) {
  const a = s.arc; shownLive = a; if (a) { keptArc.set(s, a); return a; } const k = keptArc.get(s); if (!k) return null; const e = drawTick + arcAlpha - k.t0;
  // the blade out of the hand (frozen, thrown, stowed, dropped for the flag), the recovery over, or another battle (a replay rewound): nothing kept
  if (!s.blade || s.hand !== 'blade' || s.full || s.fr.arms || s.carry || s.zombie || e >= swingEnd(k) || drawTick < (k.w0 ?? k.t0 - ARC.wind)) { keptArc.delete(s); return null; } return k;
}
// the tick (with its fraction) the blade is drawn at: this frame's on the world's clock; but a world whose angle is not its own tick's (a mirror between snapshots, or the replay, which advanceMirror
// leads on to where the server will be) is drawn at the tick that angle belongs to, found on the rules' own curve (arcAngle rises through the release, so halving finds it)
function arcTick(a) { const t = drawTick + arcAlpha; if (!a.out || a !== shownLive || Math.abs(arcAngle(a, drawTick - a.t0) - a.th) < 1e-9) return t;
  let lo = 0, hi = a.ticks ?? ARC.ticks; if (a.th <= arcAngle(a, lo)) return a.t0; for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (arcAngle(a, m) < a.th) lo = m; else hi = m; } return a.t0 + (lo + hi) / 2; }
let shownLive = null; // the arc the rules hold this frame (not a kept one, whose angle no longer moves)
function arcPose(s, pos) {
  const a = shownArc(s); if (!a) return false;
  if (!swingPose(s, a, bladeLen, arcTick(a), _pose)) return false;
  _ad.subVectors(_pose.tip, _pose.grip).normalize(); _ag.copy(_pose.grip).sub(s.pos).add(pos); _pose.tip.sub(s.pos).add(pos);
  // a stab's elbow is drawn back from where the guard held the sword: the hand and the point go there over the wind-up, and the thrust leaves from there
  const h = a.stab && s.rig && s.rig.held, w0 = a.w0 ?? a.t0; if (h && a.t0 > w0 && a.t0 - h.t < 40) { const u = clamp((arcTick(a) - w0 + 1) / ((a.t0 - w0) * 0.7 + 1), 0, 1), e = u * u * (3 - 2 * u);
    if (e < 1) { _hm.copy(_ag).addScaledVector(_ad, ARC_HAND).sub(pos); _hm.lerpVectors(h.h, _hm, e); _ad.lerpVectors(h.d, _ad, e).normalize(); _ag.copy(pos).add(_hm).addScaledVector(_ad, -ARC_HAND); _pose.tip.copy(_ag).addScaledVector(_ad, bladeLen); } }
  return true;
}
// For the workbench's sword lab: the blade soldier i was last drawn with, read back from its edge's matrix: where the drawn edge starts and where
// its point is, in the world, or null when it was not drawn. It reads the picture, never the rules, so the lab can measure the gap between the two
export function drawnBlade(i, out = { from: V3(), tip: V3() }) {
  const r = KNIFE_DRAWN[i]; if (!r || !r.on || i >= SK[0].count) return null; out.from.copy(r.from); out.tip.copy(r.tip); return out;
}
export { scene };
const _gl = V3(), _bp = V3(), _kn = V3(), _an = V3(), _toe = V3();
const BACK_HILT = V3(0.16, 0.72, -0.2), BACK_GUARD = V3(0.1, 0.58, -0.2), BACK_TIP = V3(-0.14, -0.2, -0.2), BACK_SUIT = [BACK_HILT, BACK_GUARD, BACK_TIP];
const ALL = [...Object.keys(PARTS), ...RIG, 'gun', ...KNIFE_KEYS], FIG_OFF = ['head', 'torso', ...RIG];
let ai = 0;
const figSwordAt = V3(), figSwordD = V3(); let figSwordK = -1;
/* the draw: the hand goes up over the shoulder, takes the sword off the back and brings it round ahead; and the other way round. Only drawn: the rules have the weapon in the hand at once, and a cut or a guard ends it.
   DW.w: how near the hand is to the hilt (1 is on it), DW.held: the sword is in the hand */
let nadesHeld = 0; // how many grenades are in hands this frame
const DW = { w: 0, held: false, at: V3(), d: V3() }, SHEATH_Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3().crossVectors(SHEATH.w, V3().copy(SHEATH.d).negate()), SHEATH.w, V3().copy(SHEATH.d).negate())), _shq = new THREE.Quaternion(), smooth01 = u => u * u * (3 - 2 * u);
const DW_BY = V3(-0.46, 0.74, 0.12), DW_POLE = V3(-0.75, 0.5, 0.4), DW_SWING = V3(-0.95, 0.75, -0.1); // (between the back and the front the hand goes over and outside the shoulder, the elbow up, and the blade swings out past the arm, never through the head)
function figDraw(s, rig, now) {
  if (rig.leave) { rig.dwOn = false; rig.dwT = -1e9; DW.held = false; DW.w = 0; return; } // (the hand has the handgun still: the sword stays on the back until it is on the hip)
  const on = s.hand === 'blade'; if (rig.dwOn !== on) { rig.dwT = rig.dwOn == null ? -1e9 : now; rig.dwOn = on; } DW.held = on; DW.w = 0; if (!s.blade || s.zombie || s.carry || s.full || s.fr.arms || s.arc || s.guard || rig.rope[0]) return;
  const u = (now - rig.dwT) / (on ? 320 : 380); if (!(u >= 0 && u < 1)) return; const m = on ? 0.4 : 0.55; DW.w = u < m ? smooth01(u / m) : 1 - smooth01((u - m) / (1 - m)); DW.held = on ? u >= m : u < m;
  DW.at.copy(SHEATH.at); DW.d.copy(SHEATH.d);
}
function sheathed(i, pos, qh, sc, m) { mirX(_v3.copy(SHEATH.at).addScaledVector(SHEATH.d, -0.062), m).multiplyScalar(sc).applyQuaternion(qh).add(pos); mirX(_kfD.copy(SHEATH.d), m).applyQuaternion(qh); knifeAtQ(SK, i, _v3, _shq.multiplyQuaternions(qh, mirQ(_qi.copy(SHEATH_Q), m)), KNIFE_REACH * sc, sc); rodHide(i); const r = KNIFE_DRAWN[i]; r.on = true; r.from.copy(_v3).addScaledVector(_kfD, VM_GRIP * 0.75 * sc); r.tip.copy(_v3).addScaledVector(_kfD, KNIFE_REACH * sc); }
// a gun that is not in the hand hangs across the pack, muzzle down
const _gp = V3(), _gm = V3(), _gdir = V3(), _gbut = V3(), _grq = new THREE.Quaternion(), _gwq = new THREE.Quaternion(), GRIP_AXIS = V3(0, 0.98, -0.2), PORT_Q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), V3(-0.62, 0.72, 0.3).normalize()), PORT_P = V3(0.2, 0.2, 0.3), LOW_Q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), V3(0.05, -0.25, 0.97).normalize());
// a gun of kind k with its grip at p and turned q, both in the frame of a chest at (pos, qc)
function gunAtGrip(k, p, q, qc, pos, sc) { _gwq.multiplyQuaternions(qc, q); _v3.copy(GUN[k].at).applyQuaternion(q).add(p).multiplyScalar(sc).applyQuaternion(qc).add(pos); farGuns[k].setMatrixAt(farN[k]++, _m4.compose(_v3, _gwq, _s.setScalar(FAR_SIZE * sc))); }
/* the gun, or the grenade, of a figure this frame, worked out before his arms (gunhold.js): rig.G says which, where its grip is and how it is turned in the chest's frame, and how far each hand is on it. near: metres
   from the eye. A barrel comes up out of the way of a body or a wall in front of it; through a kick with both feet it is held in across the chest */
function figGun(s, A, rig, q, pos, sc, now, dt, aimed, list, near) {
  const G = rig.G || (rig.G = { kind: null, w: 0, on: 0, reach: 1, from: null, p: V3(), q: new THREE.Quaternion(), hp: V3(), fw: 0, up: 0, port: 0, set: false, S: { hand: undefined, from: null, t: -1e9 } }), still = s.fr.arms || s.full, ez = dt > 0 ? 1 - Math.exp(-dt * 15) : 1;
  if (still && G.set) { G.w = 0; G.on = G.kind ? 1 : 0; return G; }
  if (s.fxAim && s.fxAim.t > G.S.t || s.arc) G.S.t = -1e9; // (a shot or a cut ends the change: the rules have had the weapon in his hand since the press)
  swapStep(G.S, s.zombie || s.carry ? null : s.hand, now, G); const k = G.kind; G.set = true; G.fw += ((k && G.w < 0.02 && rig.fore && !rig.rope[0] && DW.w <= 0 && !(A.ground && groundLow(A.ground) > 0.5 && crossOf(A, s) < 0.6) ? 1 : 0) - G.fw) * ez; if (!k || k === 'grenade') return G;
  if (aimed) _grq.copy(A.gun); else gunTurn(gunDir(s, now, _gdir), q, _grq); if (s.block || !GUN[s.hand] && G.w > 0.5) _grq.copy(q);
  const m = rig.gh === 0; mirQ(_gwq.copy(q).invert().multiply(_grq), m); // the aim's turn in the chest's frame
  let up = 0; const P = rig.mag, len = GUN[k].muzzle.z - GUN[k].butt.z; if (near < 30) { shouldered(k, _gwq, 0, _gp, G.q); mirX(_gbut.copy(GUN[k].butt).applyQuaternion(G.q).add(_gp), m).multiplyScalar(sc).applyQuaternion(q).add(pos); _gdir.set(0, 0, 1).applyQuaternion(_grq); let free = sweepEnv(_gbut, _gdir, 0.04);
    for (const o of list) { if (o === s || o.dormant || o.orb) continue; const op = o.rpos || o.pos; if (op.distanceToSquared(pos) > 6) continue; free = Math.min(free, bodyInWay(_gbut, _gdir, len, op, o.up)); } up = liftFor(free, len); }
  G.up += (up - G.up) * ez; if (G.up < 1e-3) G.up = 0; shouldered(k, _gwq, G.up, G.p, G.q);
  if (s.eyeing > 0) { G.p.x -= 0.05 * s.eyeing; G.p.y += 0.075 * s.eyeing; } // his eye to the sights: the gun up to his cheek
  if (P && P.gun > 0) { G.q.multiply(_tq.setFromAxisAngle(Z_AX, 0.5 * P.gun)).multiply(_tq.setFromAxisAngle(X_AXIS, -0.35 * P.gun)); G.p.lerp(_gm.set(0.13, 0.3, 0.36), P.gun); G.p.y += 0.05 * P.jolt - 0.08 * P.flick; } // changing its magazine: in and up, the well turned to the other hand
  const K = s.kp, port = K ? K.k * (K.both ? 1 : 0.45) : 0; if (port > 0) { G.q.slerp(PORT_Q, port); G.p.lerp(PORT_P, port); }
  { const low = A.ground ? groundLow(A.ground) : 0; if (low > 0) { G.q.slerp(LOW_Q, low); G.p.lerp(mirX(groundHand(A.ground, m ? 0 : 1, true, _gm), m), low); const cr = crossOf(A, s); if (cr > 0) { G.q.slerp(CROSS_Q, cr); G.p.lerp(weightGun(A.ground.W, _gm), cr); } } } // on his feet in the City with nothing to shoot at: the gun low in one hand at his side, the muzzle down ahead (groundpose.js)
  { const on = !!A.flow && A.flow.mode === 'kick' && A.flow.heavy; if (on || G.kick > 0) { G.kick = (G.kick || 0) + ((on ? 1 : 0) - (G.kick || 0)) * (dt > 0 ? 1 - Math.exp(-dt * (on ? 11 : 5)) : 0); if (G.kick < 0.01) G.kick = 0; G.q.slerp(PORT_Q, G.kick * 0.5); G.p.lerp(PORT_P, G.kick); } } // off a wall with both legs: the gun in across him, not out at the end of a straight arm
  if (A.flow && A.flow.E.arms > 0) { const w = ledgeGun(A.flow.E, _gm); G.q.slerp(PORT_Q, w * 0.9); G.p.lerp(_gm, w); } // up an edge: off the wall, up across him
  { const sh = s.fxAim ? (now - s.fxAim.t) / 1000 : 9, r = sh < 0.2 ? Math.sin(Math.PI * Math.min(1, sh / 0.2) ** 0.5) * (k === 'm24' ? 1.8 : 1) : 0; if (r > 0) { G.p.addScaledVector(_gdir.set(0, 0, 1).applyQuaternion(G.q), -0.028 * r); G.q.multiply(_tq.setFromAxisAngle(X_AXIS, -0.05 * r)); } } // the shot, into the shoulder
  if (A.roll && A.roll.w > 0) { G.q.slerp(ROLLGUN, A.roll.w); G.p.lerp(_gm.fromArray(ROLLBODY.gun.at), A.roll.w); } // in a landing roll: held in across the chest, inside the ball (rollpose.js)
  toSling(k, G.w, G.p, G.q); G.hp.copy(G.p); if (G.reach < 1 && SLING[G.from]) G.hp.lerp(SLING[G.from].p, 1 - G.reach); return G;
}
// (on the pack a gun hangs behind the shoulder of his other hand, which brings it round to him; the handgun is on the hip of his own)
function slungGuns(s, world, rig, pos, q, sc, near) { for (const k in SLING) if (farGuns[k] && (rig.G ? rig.G.kind !== k : s.hand !== k) && carries(world, k, s)) { const m = (k === 'pistol') !== !!s.lefty; mirX(_gp.copy(SLING[k].p), m); _gp.z += near; gunAtGrip(k, _gp, mirQ(_qi.copy(SLING[k].q), m), q, pos, sc); } }
// the sword in a figure's fist, pointing along d (the room's frame): the fist turned to it, and _gl, where the hilt sits, put in the fist's middle
function figSword(k, d, q, sc, pos, m) { mirX(figSwordD.copy(d).applyQuaternion(_qi.copy(q).invert()), m); figHold(k, figSwordD); figSwordAt.copy(_fg); figSwordK = k; mirX(_gl.copy(_fg), m).multiplyScalar(sc).applyQuaternion(q).add(pos); }
// held in the chase (heldpose.js). The man's hand goes where a held arm's hangs; a holder's free hand on that side goes onto the man's upper arm, where he was drawn this frame (he is drawn first: the player is soldier 0).
// _hk is the hand in the pose's own frame (mr: a mirror); arm is the body's own. True when the arm is taken: nothing else moves it
const HELD_AT = { f: -9, grip: [V3(), V3()] }, _hpQ = new THREE.Quaternion(), _hpI = new THREE.Quaternion(), _hpP = V3(), _hpV = V3(), _hpW = V3(); let figHeld = null;
function heldArm(HP, arm, armed, mr, q, pos, sc) {
  if (HP.man > 1e-3) { _hk.lerp(mirX(heldHand(arm, _hpV), mr), HP.man); return HP.man > 0.5; }
  if (!(HP.cop > 1e-3) || armed || drawFrame - HELD_AT.f > 1) return false;
  const G = HELD_AT.grip, g = G[0].distanceToSquared(pos) < G[1].distanceToSquared(pos) ? G[0] : G[1]; _hpW.copy(g).sub(pos).divideScalar(sc).applyQuaternion(_hpI.copy(q).invert()); if (holderArm(_hpW) !== arm) return false;
  _hk.lerp(mirX(holderHand(_hpW, arm, _hpV), mr), HP.cop); HP.reach = arm; return true;
}
// a figure's arm: the shoulder goes with the hand, the elbow bends as ever, and the hand is turned to what it holds. The second hand on a sword closes on the hilt under the first
function figArm(s, rig, k, T, st) {
  const g = k ? rig.gR : rig.gL, gun = s.hand === 'gun' || s.hand === 'm24' || s.hand === 'pistol', two = figSwordK >= 0 && figSwordK !== k && onHilt(s) && !s.zombie; FJ.ep[k].copy(POLE[k]); FJ.curl[k] = Math.min(1, 0.22 + g * 0.8); _fw2.copy(T);
  { const GP = s.anim && s.anim.ground; if (GP && !gun) FJ.ep[k].lerp(mirX(groundElbow(GP, rig.gh ? k : 1 - k, _gm), !rig.gh), groundLow(GP)); } /* (on his feet in the City the elbows are in at the ribs: groundpose.js) */
  { const FL = s.anim && s.anim.flow; if (FL && FL.mode && (!gun || FL.mode === 'ledge' && !k) && !rig.rope[k]) FJ.ep[k].lerp(mirX(flowElbow(FL, rig.gh ? k : 1 - k, _gm), !rig.gh), FL.k); }
  { const RB = s.anim && s.anim.roll; if (RB && RB.w > 0) FJ.ep[k].lerp(_gm.set((k ? 1 : -1) * ROLLBODY.elbow[0], ROLLBODY.elbow[1], ROLLBODY.elbow[2]), RB.w); }
  if (figHeld && figHeld.man > 1e-3) FJ.ep[k].lerp(mirX(heldPole(rig.gh ? k : 1 - k, _gm), !rig.gh), figHeld.man); /* (held: the upper arms out to the two at his sides, heldpose.js) */
  const reach = () => { shoulderAt(k, _fw2, FJ.sh[k]); solveArm(FJ.sh[k], _fw2, FJ.ep[k], ARM.upper * st, ARM.fore * st, FJ.el[k], FJ.hd[k]); };
  const G = rig.G, P = rig.mag, held = G && G.kind && !(k === 1 && rig.rope[1]) ? k ? G.on : G.kind === 'grenade' ? 0 : Math.max(G.fw, P && P.hand > 0 && !s.hold && !s.carry && !rig.rope[0] ? P.hand : 0) : 0;
  if (held > 0.01 && !(k === 0 && DW.w > 0)) { // the hand goes to the weapon: the grip, the fore end, or the magazine on its way to the belt and back
    const w = smooth(held); _gdir.copy(k || G.kind === 'grenade' ? GRIP_AXIS : GUN_FWD); if (G.kind !== 'grenade') _gdir.applyQuaternion(G.q);
    if (k) { if (G.kind === 'grenade') _gm.copy(T).lerp(BELT, G.w); else _gm.copy(G.hp); } else { _gm.copy(GUN[G.kind].fore).applyQuaternion(G.q).add(G.p); if (P && P.hand > 0) { _gm.lerp(_gbut.copy(GUN[G.kind].well).applyQuaternion(G.q).add(G.p).lerp(MAG_BELT, P.belt), P.hand); if (P.hand > 0.4) _gdir.copy(GRIP_AXIS).applyQuaternion(G.q); } }
    if (G.kind === 'grenade') { _fw2.lerp(BELT, G.w); reach(); restHand(FJ, k, null); } else { for (let n = 0; n < 4; n++) { reach(); figHold(k, _gdir); _fw2.copy(_gm).sub(_fg).add(FJ.hd[k]).lerp(T, 1 - w); } reach(); if (w > 0.4) figHold(k, _gdir); else restHand(FJ, k, null); (k ? rig.R : rig.L).copy(FJ.hd[k]); }
    FJ.curl[k] = 0.3 + 0.65 * w; }
  else if (k === 0 && DW.w > 0) { const w = DW.w; FJ.ep[k].lerp(DW_POLE, w); for (let n = 0; n < 3; n++) { reach(); figHold(k, DW.d); _fw2.copy(DW.at).sub(_fg).add(FJ.hd[k]).multiplyScalar(w * w).addScaledVector(DW_BY, 2 * w * (1 - w)).addScaledVector(T, (1 - w) * (1 - w)); } reach(); if (w > 0.35) figHold(k, DW.d); else restHand(FJ, k, null); FJ.curl[k] = 0.35 + 0.65 * w; }
  else if (two) { _fw2.copy(figSwordAt).addScaledVector(figSwordD, -0.12); for (let n = 0; n < 3; n++) { reach(); figHold(k, figSwordD); _fw2.copy(figSwordAt).addScaledVector(figSwordD, -0.098).sub(_fg).add(FJ.hd[k]); } reach(); figHold(k, figSwordD); FJ.curl[k] = 1; }
  else if (rig.rope[k] && !pilotOn && !(k && gun) && rig.ropeD) { reach(); figHold(k, rig.ropeD[k]); FJ.curl[k] = 1; } // a fist closed round the rope, which goes through it
  else { reach(); if (gun && !rig.rope[k] && !(rig.on && k === 0) && (k || g < 0.5) && !(k === 0 && T.x < -0.2)) { figHold(k, k ? GUN_UP : GUN_FWD); FJ.curl[k] = k ? 0.95 : 0.7; if (k && rig.rope[1] && G && G.kind) G.p.copy(_fg); } else restHand(FJ, k, rig.on && (k === 0 || g > 0.5) ? rig.into : null); }
  if (k && s.hand === 'grenade') FJ.curl[k] = 0.78;
  if (figHeld && figHeld.reach === (rig.gh ? k : 1 - k)) FJ.curl[k] = 0.85; /* (a policeman's hand closed on the arm he holds) */
  _el.copy(FJ.el[k]); _hd.copy(FJ.hd[k]);
}
// a swinging sword: the glove where the first-person one rides (ARC_HAND along the rules' pose), the same sword at the same length
function arcDraw(i, s, pos, sc, glove, k = -1, q = null, m = false) {
  if (!arcPose(s, pos)) return false; if (k >= 0) figSword(k, _ad, q, sc, pos, m);
  _v2.copy(_ag).addScaledVector(_ad, ARC_HAND); soldierKnifeIn(i, glove, _v2, _ad, KNIFE_REACH * sc, sc); return true;
}
// a swing draws nothing but the sword and the arm: no path ahead of it and no trail behind (the owner, 2026-12-22)
/* where a swing lands: a small soft mark at the point a cut, a glance or a clash met, about the blade's width, hidden by what stands in front of it, gone in about five frames */
const FLASH_N = 16, FLASH_MS = 90, flashes = Array.from({ length: FLASH_N }, () => ({ t: -1e9, p: V3(), k: 0 })); let fHead = 0;
const flashTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 1], [0.25, 0.7], [0.6, 0.12], [1, 0]]) r.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
const flashMesh = instanced(new THREE.MeshBasicMaterial({ map: flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), FLASH_N, new THREE.PlaneGeometry(1, 1));
const FLASH_COL = [new THREE.Color(1.3, 2.1, 2.5), new THREE.Color(0.85, 0.85, 0.8), new THREE.Color(2.4, 2.1, 1.4)], FLASH_HURT = new THREE.Color(2.4, 1.7, 1.2), FLASH_SIZE = [0.28, 0.2, 0.32], _fq = new THREE.Quaternion();
// kind: 0 a cut, 1 a glance, 2 a clash
export function slashFlash(at, kind) { const F = flashes[fHead]; fHead = (fHead + 1) % FLASH_N; F.t = performance.now(); F.p.copy(at); F.k = kind; }
function renderFlashes(now) {
  let n = 0; camera.getWorldQuaternion(_fq);
  for (const F of flashes) { const u = (now - F.t) / FLASH_MS; if (u < 0 || u >= 1) continue;
    _s.setScalar(FLASH_SIZE[F.k] * (0.8 + 0.2 * u)); flashMesh.setMatrixAt(n, _m4.compose(F.p, _fq, _s));
    if (ink) flashMesh.setColorAt(n++, _c.copy(INK_TRAIL).lerp(DOJO_WALL, u)); else flashMesh.setColorAt(n++, _c.copy(F.k === 0 && hurt ? FLASH_HURT : FLASH_COL[F.k]).multiplyScalar((1 - u) ** 1.5)); }
  flashMesh.count = n; flashMesh.instanceMatrix.needsUpdate = true; if (flashMesh.instanceColor) flashMesh.instanceColor.needsUpdate = true;
}

// a sword in a hand on a rope points out ahead and away (ROPE_BLADE, lifted by TW_LIFT so it does not hang at the ground), never along the rope it would hide in
const TW_LIFT = V3(0, 0.55, 0.35), ROPE_BLADE = V3(-0.35, -0.55, 0.75);
// the swing's blade as last drawn (_ad, just set by arcDraw), in the frame of the body as drawn: where its follow-through starts from
/* weight: what a body's drawing keeps from frame to frame (s.anim, made once a soldier): the force it feels and the lean that follows it on a spring, the swing's twist of the
   shoulders, the blade's direction at a swing's end, when it went down, and where its hands are (a rope leaves from the hand). Events set s.fxStagger, s.fxClash, s.fxLine (main.js) */
const makeAnim = s => ({ pv: s.vel.clone(), felt: V3(), lean: V3(), leanV: V3(), tw: spring(), sweep: 1, hadArc: false, arcEnd: -1e9, downT: -1, gw: false, braceT: -1e9, hand: [V3(), V3()], handF: -1, hip: [V3(), V3()], hipF: -1,
  acc: V3(), fold: spring(), prone: spring(), hw: [V3(), V3()], hv: [V3(), V3()], hOn: [false, false], look: [spring(), spring()], lookT: 0, foe: null, pq: s.q.clone(), lag: { x: 0, v: 0, go: false }, curl: spring(), gun: s.q.clone(), gunOn: false, gunAt: V3(), gunF: -1, gunX: 0, gunY: 0, stance: 0, kp: null, grip: V3(), gripF: -1, gripQ: s.q.clone(), gap: { hand: 0, fore: 0, butt: V3(), muzzle: V3(), fw: 0, w: 0 } }); // gun: which way the gun in his hand is drawn; gunAt: the hand on it, on the frame gunF
// a pilot's flight (a room with gravity): the scarf's wind in the body's frame, a puff of gas, the streak behind one going fast
const limbFx = (pl, k, i, bad) => { if (pl) pilotInst[k].iFx.setXYZ(i, 0, bad ? 1 : 0, 0); };
const _wind = [0, 0, 0, 0], _wv = V3(), _wd = V3(), _pm4 = new THREE.Matrix4(), PUFF = new THREE.Color(0.95, 1.0, 1.05), STREAK = [V3(0, 0.45, -0.05), V3(-0.2, 0.05, 0), V3(0.2, 0.05, 0)];
const _hq = new THREE.Quaternion(), _hqw = new THREE.Quaternion(), _pushQ = new THREE.Quaternion(), _dqa = new THREE.Quaternion(), _lk = [0, 0], _fl = { pitch: 0, roll: 0 }, _hdg = V3(), NECK = V3(0, 0.62, 0);
const _lq = new THREE.Quaternion(), _lq2 = new THREE.Quaternion(), _lt = V3(), _la2 = V3(), _qUp = new THREE.Quaternion(), _qHip = new THREE.Quaternion(), _st = { pitch: 0, sway: 0, k: 0 }, _hk = V3(), X_AXIS = V3(1, 0, 0), Z_AX = V3(0, 0, 1);
let drawFrame = 0; const _kdir = V3(), _kickQ = new THREE.Quaternion(), _kickP = V3(), _clQ = new THREE.Quaternion(), _rollQ = new THREE.Quaternion(), _rollP = V3();
// what a gun's hold is off by this frame, for the film tool to measure (tools/moves-film.cjs): metres from each closed hand to the place it holds, and the two ends of the gun in the room
function gapsOf(A, G, k, q) { const g = A.gap; g.w = G.w; g.fw = G.fw; g.hand = gripAt(FJ, 1, _fg).distanceTo(G.p); g.fore = gripAt(FJ, 0, _fg).distanceTo(_gm.copy(GUN[k].fore).applyQuaternion(G.q).add(G.p)); g.butt.copy(GUN[k].butt).applyQuaternion(A.gripQ).add(A.grip); g.muzzle.copy(GUN[k].muzzle).applyQuaternion(A.gripQ).add(A.grip); }
// hide: the soldier the camera is inside. allySide: whose allies get markers. selected: toon index or 'all'
// s.rpos / s.rq are where the client draws a soldier this frame: the sim position interpolated between
// ticks, and the orientation eased toward the sim's (the AI turns in steps, a body should not)
// the suits well outside the picture, in a big battle of your own eyes: most of eighty, and posing one is most of what it costs. on: main.js says whose eyes these are. The cone is the
// picture's corner and 30 degrees more, from the last frame's camera, so a fast turn does not meet a suit that is not there. One that something in the picture hangs on (a rope, a grip, a flag, a swing) is always posed
export const UNSEEN = { on: false, n: 0, who: null, wait: 0 };
const _uf = V3();
function unseen(s, pos, cos) {
  if (s.pilot != null || s.line || s.line2 || s.hold || s.heldBy || s.carry || s.arc || s.whip || s.block || s.torn) return false;
  _v.subVectors(pos, camera.position); const d2 = _v.lengthSq(); return d2 > 64 && _v.dot(_uf) < cos * Math.sqrt(d2);
}
/* the magazines on the other suits: the one in the gun, the one in the hand through a change, and the spares on the belt, each a dark box with its lit window, so you see who is changing and who is nearly out.
   Two meshes for all of them. A world without magazines draws every gun with a full one and nothing on the belt */
const FAR_AT = V3(0, 0.1, 0.1), FAR_SIZE = 0.8, MAG_TP = MAX_SOLDIERS * 5, magBox = instanced(magShell, MAG_TP), magWin = instanced(new THREE.MeshBasicMaterial({ color: 0xffffff }), MAG_TP), MAG_OFF = { gun: V3(0, 0.04, 0.21), m24: V3(0, 0.08, 0.18) }, _mo = V3(), _mqy = new THREE.Quaternion(); let mg3 = 0;
function magAt(kind, n, pos, q, sc) {
  if (mg3 >= MAG_TP) return; const M = MAG[kind], len = M.len * 0.9, f = clamp(n / AMMO[kind].mag, 0, 1); _mo.set(0, -len / 2, 0).multiplyScalar(sc).applyQuaternion(q).add(pos); magBox.setMatrixAt(mg3, _m4.compose(_mo, q, _s.set(M.w * sc, len * sc, M.d * sc)));
  const h = Math.max(0.02, len * 0.8 * f); _mo.set(0, -len * 0.9 + h / 2, 0).multiplyScalar(sc).applyQuaternion(q).add(pos); magWin.setMatrixAt(mg3, _m4.compose(_mo, q, _s.set(M.w * 1.15 * sc, h * sc, M.d * 0.4 * sc))); magWin.setColorAt(mg3++, MAG_LIT[magTone(kind, n)].color);
}
function magsOf(s, rig, pos, q, sc, A, gq) {
  const k = rig.G ? MAG_OFF[rig.G.kind] ? rig.G.kind : null : s.hand === 'gun' || s.hand === 'm24' ? s.hand : null, am = s.am, P = rig.mag; // (the handgun's magazine is part of the shape the others see: none is drawn over it)
  if (k) { const a = am && am[k]; if (!(a && a.no) && (!P || P.seated)) magAt(k, a ? a.in : AMMO[k].mag, _mw.copy(MAG_OFF[k]).multiplyScalar(sc).applyQuaternion(gq).add(A.gripF === drawFrame ? A.grip : A.hand[rig.gh]), gq, sc);
    if (P && P.held && !s.hold && !s.carry) magAt(k, P.held === 'old' ? rig.magN : a && a.sp.length ? a.sp[0] : 0, _mw.set(0, 0.1, 0.03).multiplyScalar(sc).applyQuaternion(q).add(A.hand[1 - rig.gh]), q, sc); }
  else if (rig.G && rig.G.kind === 'pistol' && P && P.held && !s.hold && !s.carry) { const a = am && am.pistol; magAt('pistol', P.held === 'old' ? rig.magN : a && a.sp.length ? a.sp[0] : 0, _mw.set(0, 0.1, 0.03).multiplyScalar(sc).applyQuaternion(q).add(A.hand[1 - rig.gh]), q, sc); }
  // the spares on the belt: only near (BELT_NEAR m from the eye), shrinking away over its last BELT_FADE m so none pops out in plain sight; a magazine is a few pixels further off
  const fade = clamp((BELT_NEAR - Math.sqrt(_camB.distanceToSquared(pos))) / BELT_FADE, 0, 1); if (!am || s.full || fade <= 0) return;
  let i = 0; for (const kk of MAG_KINDS) if (am[kk]) for (const n of am[kk].sp) { if (i > 3) return; if (P && P.held === 'new' && kk === k && n === am[kk].sp[0] && i === 0) { i++; continue; }
    magAt(kk, n, _mw.set(-0.1 - 0.075 * (i % 2), 0.03, i < 2 ? 0.17 : -0.17).multiplyScalar(sc).applyQuaternion(q).add(pos), q, sc * 0.8 * fade); i++; }
}
const _mw = V3(), _camB = V3(), BELT_NEAR = 15, BELT_FADE = 3;
/* a suit not drawn (out of view, asleep, your own) has every part written hidden once, not every frame: HID[i] is the frame it was, for the world it was (another world, or a part
   count changed, writes them all again) */
const FP_BODY = { back: 0.24, down: 0.06 }, _ownP = V3(), _ownF = V3(), _ownQ = new THREE.Quaternion();
// where your own body is drawn while you look out of its eyes: set back under them, as first-person games draw one, so what is under the eye is the chest's front and the legs and not the inside of the shoulders
// FP_OFF: how far the view stands from your eye (main.js gripView: in a grip it steps back). Your body goes with it, or its shoulders stand in front of the view
export const FP_OFF = V3();
// FP_EYE: how far your eye has gone from its own place on you (main.js updateCamera: the dip of a landing, a crouch, a roll). Your trunk stays under it and behind it (ownbody.js)
export const FP_EYE = V3(), _ownO = V3(), _ownR = V3(), _ownFt = V3();
function ownBodyAt(s, out) { return out.copy(s.rpos || s.pos).add(FP_OFF).addScaledVector(_ownF.set(0, 0, 1).applyQuaternion(s.rq || s.q), -FP_BODY.back).addScaledVector(s.up, -FP_BODY.down); }
const FP_HIDE = ['head', 'visor', 'gun', ...KNIFE_KEYS], FP_ARM = [['upperR', 'foreR', 'handR', 'fingR'], ['upperL', 'foreL', 'handL', 'fingL']]; // FP_ARM: the body's arm on the view's left, and on its right (the body faces the way you look, so its +X arm, 'R' here, is your left)
const HID = []; let hidWorld = null, hidN = -1, hidLook = -1; const hidden = i => { if (HID[i] === drawFrame - 1) { HID[i] = drawFrame; return true; } HID[i] = drawFrame; return false; };
// what the page hangs on a suit, given to every one of them as a battle is first drawn, for the reason world.js makeSoldier gives: one kind of object is read fast, a dozen kinds slowly
const SUIT_KEYS = ['ppos', 'rpos', 'rq', 'anim', 'legs', 'rig', 'handL', 'kit', 'kitL', 'am', 'rl', 'rlK', 'rlD', 'topT', 'topping', 'relT', 'relS', 'wasReload', 'suit', 'look', 'fxFlag', 'fxAim', 'fxGuard', 'fxKnock', 'fxKick', 'fxKickO', 'fxK', 'kp', 'fxLine', 'fxPush', 'fxRoll', 'fxRolled', 'fxSign', 'fxSlash', 'fxStagger', 'fxThrow', 'fxNade', 'fxNadeSoft'], suited = new WeakSet();
// where a soldier's drawn gun is, for the flash of its shot: null when he was not drawn with one on the last frame
export const gunPlace = s => { const A = s && s.anim; return A && A.gunF === drawFrame && !A.unseen ? A.gunAt : null; };
export function renderSoldiers(world, hide, allySide, selected, dt = 0, me = null) { // (me: you, seen from behind: no ally's marker over your own head)
  if (!suited.has(world)) { suited.add(world); for (const s of world.soldiers) for (const k of SUIT_KEYS) if (s[k] === undefined) s[k] = undefined; }
  swW = world; mg3 = 0; camera.getWorldPosition(_camB); looksBegin(scene, dt, world);
  const list = world.soldiers, n = list.length, now = performance.now(), slate = world.round; let fi = 0, bi = 0, od = 0, ol = 0, mi = 0; ai = 0;
  drawTick = world.tick;
  const lookNow = soldierLook(roomMap, world.gravity, slate, SET.suit), city = CITY_BODY(roomMap), pl = lookNow === 'pilot', bd = lookNow === 'body', op = lookNow === 'kit'; /* (kitlook.js soldierLook: the City's soldiers are the regular soldier, the suit of the floating rooms, not the pilot) */ if (!bd) bodyLook(false); pilotLook(pl, GFX.level === 0, op); if (bd) bodyLook(true); const look = (pl ? 1 : 0) + (bd ? 2 : 0) + (op ? 4 : 0); if (hidWorld !== world || hidN !== n || hidLook !== look) { hidWorld = world; hidN = n; hidLook = look; HID.length = 0; } /* (another look, gravity or not, kit or the new bodies, writes other meshes: every hidden suit is written once more) */ kl = kb = 0; if (op) for (const k in KIT_ON) KIT[k].count = n; if (pl || city) { PM.uTime.value = now / 1000; camera.getWorldPosition(_camW); camera.getWorldQuaternion(_camQ); } // a room with gravity: the pilots (pilot.js)
  farN.gun = farN.m24 = farN.pistol = 0; nadesHeld = 0; for (const k in FIGS) FIGS[k].begin();
  for (const k of ALL) partMeshes[k].count = n;
  const spin = now / 700, ease = 1 - Math.exp(-dt * 14), g = world.gravity || 0; drawFrame++;
  const frost = (m) => { if (!bd && fi < frostMesh.instanceMatrix.count) { _m4.decompose(_v3, _bq, _s); _s.multiplyScalar(1.14); _m4.compose(_v3, _bq, _s); frostMesh.setMatrixAt(fi++, _m4); } };
  const cull = UNSEEN.on && !(world.gravity > 0) && n > 16; UNSEEN.n = 0; let cos = -1;
  if (cull) { camera.getWorldDirection(_uf); const t = Math.tan(camera.fov * Math.PI / 360); cos = Math.cos(Math.min(Math.PI, Math.atan(t * Math.hypot(1, camera.aspect)) + Math.PI / 6)); }
  for (let i = 0; i < n; i++) {
    const s = list[i]; let pos = s.rpos || s.pos;
    if (cull && s !== hide && !s.dormant && !s.orb && s.anim && unseen(s, pos, cos)) { UNSEEN.n++; s.anim.unseen = true; s.anim.hadArc = false; s.anim.arcEnd = -1e9; (s.rq || (s.rq = s.q.clone())).copy(s.q); s.anim.pv.copy(s.vel); s.anim.pq.copy(s.rq); s.anim.hOn[0] = s.anim.hOn[1] = false; if (!hidden(i)) { if (op) kitHide(i); for (const k of ALL) partMeshes[k].setMatrixAt(i, HIDE); } continue; }
    if (!s.rq) s.rq = s.q.clone(); else if (s.pilot != null || s.full || ease >= 1) s.rq.copy(s.q); else s.rq.slerp(s.q, ease);
    const limp = hurt && (s.full || (goreOn && !!s.inHand && !!s.torn)); // down, in a room with gravity: it falls forward onto its knees (and one being eaten hangs limp in the fist)
    const A = s.anim || (s.anim = makeAnim(s)); A.unseen = false;
    // a pilot held turns his own look with the pair (main.js heldView), so the tumble is already in where he faces: on top it would turn him twice. Left off until it has settled (s.ownTurn, physics.turnOwn)
    let q = s.tq && s.tq.w < 0.99999 && !s.ownTurn && !(s.heldBy && s.pilot != null) ? _tilt.copy(s.rq).multiply(s.tq) : s.rq; // on top of where it faces, a body tumbles
    if (limp) { if (A.downT < 0) A.downT = now; const c = collapse((now - A.downT) / 1000); q = _lean.copy(q).multiply(_lq.setFromAxisAngle(X_AXIS, 0.34 + c * (COLLAPSE.lean - 0.34))); if (g > 0) pos = _la2.copy(pos).addScaledVector(Y_AXIS, -c * COLLAPSE.drop); }
    else A.downT = -1;
    const off = s.dormant || s.aside; // (aside: in front of the replay's camera, lastkill.js)
    const wasHid = (s === hide || off) && hidden(i); // (written hidden the frame before: nothing to write again)
    if (op && (s === hide || off || s.orb)) { if (!wasHid && s !== hide) kitHide(i); if (s === hide && !viewModel.visible && !wasHid) kitHide(i); if (s === hide) { vmSleeveC.copy(CAMO_C[((s.army.side | 0) % 2 + 2) % 2].cloth); vmBandMat.color.copy(colorOf(s.army)).multiplyScalar(LIGHT.glow * LIGHT.fp); } } // your own: the first-person sleeves' camo and band
    const own = s === hide && !off && viewModel.visible && !s.orb && !(s.look && lookReady(s.look)); // your own body in first person: drawn, but for what the view model draws (FP_HIDE)
    if ((s === hide && !own) || off) { if (!wasHid) for (const k of ALL) partMeshes[k].setMatrixAt(i, HIDE); continue; }
    if (own) { pos = ownBodyAt(s, _ownP); _ownQ.copy(s.rq); }
    if (s.orb) { // a target: no body, one sphere that turns
      HID[i] = 0;
      for (const k of ALL) partMeshes[k].setMatrixAt(i, HIDE);
      _bq.setFromAxisAngle(_ob, now / 1400 + s.id); _s.setScalar(R); _m4.compose(pos, _bq, _s);
      if (s.full) orbLit.setMatrixAt(ol++, _m4); else orbDark.setMatrixAt(od++, _m4);
      continue;
    }
    if (s.look && lookReady(s.look)) { HID[i] = 0; for (const k of ALL) partMeshes[k].setMatrixAt(i, HIDE); if (placeLook(s, pos, s.rq)) continue; } /* (placeLook never throws: a model that fails is left out and the suit is drawn) */ // an extras look (looks.js): drawn from its own model
    HID[i] = 0; // drawn: its parts are written below
    const armyCol = colorOf(s.army), sc = s.brute ? 1.2 : 1;
    // the sphere's suits are the same slate on both sides, tinted with the army; the visor is what you read a soldier by
    const col = slate && !s.zombie ? _suit.copy(SUIT_SLATE).lerp(armyCol, 0.32) : armyCol;
    const camoC = op ? CAMO_C[((s.army.side | 0) % 2 + 2) % 2].cloth : null; // an operator's cloth: the side's camo
    const fz = bd ? ICED : hurt ? _bruise.copy(col).lerp(BRUISE, 0.68).multiplyScalar(0.8) : FROZEN_COLOR; // a hurt limb under gravity: the suit's own colour gone dull and dark, so the side still shows
    // caught in the chase (heldpose.js): seen from outside he is a man held, turned the way they take him and hanging a little from their hands, and each of the two at his sides has a hand on his arm
    let HP = null; { const C = world.chase, role = C && !own && !limp && !s.full ? heldRole(C, s, world.pilots[0] && world.pilots[0].soldier) : 0; if (role || A.held) { HP = stepHeld(A.held || (A.held = newHeld()), role, dt); if (!HP) A.held = null; else if (HP.man > 1e-3 && C && C.dir) { HP.strain = C.strain || 0; q = _hpQ.copy(q).slerp(heldFace(C.dir, _tq), HP.man); pos = _hpP.copy(pos).addScaledVector(Y_AXIS, -HELD.sag * HP.man); } } } figHeld = HP;
    // weight. In the air the body leans toward the force it feels (a rope's pull, the turn of a swing), on a spring, so it never snaps
    if (dt > 0) { _lt.subVectors(s.vel, A.pv).divideScalar(Math.max(dt, 1 / 240)); if (_lt.lengthSq() > 3600) _lt.setLength(60); A.acc.copy(_lt); A.felt.copy(_lt); A.felt.y += g; A.pv.copy(s.vel);
      const flying = !s.contact && !s.full && !s.block && !s.orb && !s.heldBy && (g > 0 || !!s.line || !!s.line2); const glide = !flying && !limp && !s.contact && !s.full && !s.block && !s.orb && !s.heldBy && !s.tucked && !(g > 0); const hangs = flying && !own && !pl && !s.zombie && (s.line || s.line2); if (hangs) { ropeWay(s, _hw); hangLean(_lt, _hw, s.up, g); } else if (flying) leanOf(_lt, A.felt, s.up); else if (glide) glideOf(_lt, A.acc, s.vel, s.up);
      else if (s.contact && !s.full && !limp && !s.heldBy && (s.crawl || s.grab) && s.contact.n.dot(s.up) > 0.6) { // on its feet: into the way it speeds up, back as it slows, a little into a steady run
        _lt.multiplyScalar(GAIT.acc).addScaledVector(s.vel, GAIT.vel); _lt.addScaledVector(s.up, -_lt.dot(s.up)); if (_lt.length() > GAIT.most) _lt.setLength(GAIT.most); }
      else _lt.set(0, 0, 0);
      springVec(A.lean, A.leanV, _lt, flying ? LEAN.omega : glide ? GLIDE.omega : GAIT.omega, dt); }
    { const a = A.lean.length(); if (a > 1e-3) { _la.crossVectors(s.up, A.lean); if (_la.lengthSq() > 1e-8) { _la.normalize(); q = _lq.setFromAxisAngle(_la, a).multiply(q); } } }
    // a push or a jump: the whole body leans into its new line, head first, the legs trailing, and comes back
    if (!limp && !s.full && !s.block && s.fxPush) { const pt = (now - s.fxPush) / 1000, pa = pushLean(pt); if (pa > 1e-3) { _wv.copy(s.vel).applyQuaternion(_qi.copy(q).invert()); _la.set(_wv.z, 0, -_wv.x); const h = _la.length();
      if (h > 0.3 && _wv.length() > 0.5) q = _pushQ.copy(q).multiply(_tq.setFromAxisAngle(_la.divideScalar(h), pa * Math.min(1, h / _wv.length() * 1.5))); } }
    // a kick: the whole body goes into it (kickpose.js). Who stands where the leg goes says how far the hips drive in, so the sole lands on him
    const KP = !limp && !s.full && !s.fr.legs && !s.orb ? kickPose(s, now, drawTick + arcAlpha, A.kp || (A.kp = { go: 0, leg: 0.84, side: 0, d: null, on: false, bothK: 0 })) : null; s.kp = KP;
    if (KP) { _kdir.fromArray(KP.dir); if (KP.live || !KP.on) { KP.d = null; for (const o of list) { if (o === s || o.dormant) continue; _la.subVectors(o.rpos || o.pos, s.rpos || s.pos); const l = _la.length(), c = _la.dot(_kdir); if (l < 2.3 && c > 0.6 * l && (KP.d == null || c < KP.d)) KP.d = c; } }
      _la.copy(_kdir).applyQuaternion(_qi.copy(q).invert()); if (!KP.on) { KP.side = _la.x > 0.5 ? 1 : 0; KP.bothK = KP.both; } KP.on = true; KP.bothK += (KP.both - KP.bothK) * (1 - Math.exp(-dt * 16)); kickReach(KP.d, KP.bothK > 0.5, KP);
      const h = Math.hypot(_la.x, _la.z), b = KP.bothK, a = (0.12 * KP.ch + 0.72 * KP.ex) * (1 - b) + (-0.25 * KP.ch + 1.2 * KP.ex) * b;
      if (own) { if (h > 0.05) { _la2.copy(_v.set(0, EYE, 0)).applyQuaternion(q); q = _kickQ.copy(q).multiply(_tq.setFromAxisAngle(_lt.set(-_la.z / h, 0, _la.x / h), 0.85 * (0.75 * KP.ch * b + KP.ex) * h)); pos = _kickP.copy(pos).add(_la2).sub(_la2.set(0, EYE, 0).applyQuaternion(q)); } } // your own eyes stay where they are and the hips swing up ahead of them, so you see your legs go out
      else { if (h > 0.05) q = _kickQ.copy(q).multiply(_tq.setFromAxisAngle(_lt.set(-_la.z / h, 0, _la.x / h), a * h)); pos = _kickP.copy(pos).addScaledVector(_kdir, KP.go * KP.ex - 0.14 * KP.ch); } } else if (A.kp) A.kp.on = false;
    // lying flat (the prone experiment): the whole body turns onto its chest and the head comes up to look ahead; it goes down and gets up in a quarter of a second
    springTo(A.prone, s.prone && !limp && !s.full ? 1 : 0, 26, dt, 0.9); const pk = Math.max(0, Math.min(1, A.prone.x)); if (pk > 1e-3) q = _pq3.copy(q).multiply(_tq.setFromAxisAngle(X_AXIS, pk * PRONE_LEGS.turn));
    // the upper body: a stagger's stumble, and the shoulders' twist through a swing (wound back, through, past, settled)
    stumble(s.fxStagger ? (now - s.fxStagger) / 1000 : -1, _st);
    if (s.arc && !s.zombie) { const a = s.arc; if (!A.hadArc) { _la.fromArray(a.d); _lt.set(1, 0, 0).applyQuaternion(q); A.sweep = a.stab || _la.dot(_lt) >= 0 ? 1 : -1; } A.hadArc = true; springTo(A.tw, A.sweep * swingTwist(a.th / (a.ang ?? ARC_MED)), 30, dt); }
    else { if (A.hadArc) { A.hadArc = false; A.arcEnd = now; } springTo(A.tw, A.sweep * swingTwist(1, (now - A.arcEnd) / 1000), 30, dt); }
    // the torso's weight: it draws back and crunches into a cut, folds over the knees as a landing is taken and comes up a little past upright, and in the air it breathes
    let cut = 0; if (!limp && !s.zombie && !s.full) { if (s.arc) cut = cutLean(s.arc.th / (s.arc.ang ?? ARC_MED)); else { const us = s.fxSlash ? (now - s.fxSlash) / 260 : 9; cut = us < 1 ? cutLean(us) : cutLean(1, (now - Math.max(A.arcEnd, s.fxSlash ? s.fxSlash + 260 : -1e9)) / 1000); } }
    springTo(A.fold, limp || s.full ? 0 : ((s.legs && s.legs.land) || 0) * LANDFOLD, 14, dt, 0.45);
    if (!limp && !s.full && !s.contact && !s.block) idleFloat(now / 1000, s.id, _fl); else _fl.pitch = _fl.roll = 0;
    // knees up: the back curls over them, all the way round in the air, a little in a crouch. (Legs of ice are a shield held out, and nothing curls)
    // the climb (climbpose.js): on a wall where there is gravity the drawn body turns to face the wall, comes in to it, and goes up hand over hand. Your own eyes keep their own frame
    let below = 0; A.atWall = atWall(s, world.gravity, () => below = rayEnv(s.pos, _down)); // (his feet are on the street and a wall stops him: he stands)
    let CL = null; { const on = !limp && !KP && pk < 0.01 && !A.atWall && climbs(s, world.gravity); if (on || A.climb) { const C = A.climb || (A.climb = newClimb()); C.own = own; CL = stepClimb(C, s.rpos || s.pos, on ? s.contact.n : null, dt, C.edge); if (on) C.edge = climbEdge(C, s.pos, (s.legs && s.legs.d) || R); else if (!CL) A.climb = null; } }
    if (CL && !own) q = _clQ.copy(q).slerp(CL.q, CL.k);
    // the landing roll (rollpose.js): tucked, once round over a shoulder the way he was going when it began, low on the ground, and up again. Your own eyes do not turn: main.js only dips them
    const RP = limp || s.full || s.fr.legs ? -1 : rollNow(world, s); s.fxRollK = 0; let RS = null, RL = 1; // (RS: the ball on the ground others see; on a wall there is no ground to roll on, and he only turns)
    if (RP >= 0) { if (!A.rollOn) { A.rollIn = 0; A.rollN = (A.rollN || V3()).copy(world.gravity ? Y_AXIS : s.contact ? s.contact.n : s.up); A.rollOn = rollWay(s.vel, s.fwd, A.rollN, A.rollWay || (A.rollWay = V3())); A.rollBall = A.rollOn && !(s.contact && s.contact.n.dot(A.rollN) < 0.6); A.rollD = R; }
      if (A.rollOn) { RL = rollLeft(world, s); s.fxRollK = rollTuck(RP) * RL; if (!own && A.rollBall) RS = A.roll || (A.roll = newRoll()); else if (!own) { q = _rollQ.copy(rollQuat(RP, A.rollN, A.rollWay, _tq)).multiply(q); pos = _rollP.copy(pos).addScaledVector(A.rollN, -rollLow(RP) * RL); } else pos = _rollP.copy(pos).addScaledVector(A.rollN, -ROLLPOSE.dip * s.fxRollK); } } else A.rollOn = false; // (your own body goes down with your eye, or the eye would be inside it)
    // on his feet in the City (groundpose.js): the regular soldier stands, runs, jumps and falls as a person does, upright, never the floating room's pose. Not through his own eyes
    let GP = null; { const runs = !!(world.gravity && world.mv && world.mv.run), md = (own && !runs) || limp || pk > 0.01 || !(city || runs) || !bd || !suitOf(s).fig || (CL && CL.on) ? null : RS && RL === 1 ? RP < 0.5 ? 'air' : 'ground' : (HP && HP.man > 0.5 ? 'ground' : groundMode(s, world.gravity, A.atWall, runs)) || (besideWall(s, world) || runs && fallsAnyway(s) ? 'air' : null); if (md || A.ground) { const G = A.ground || (A.ground = newGround()); GP = stepGround(G, s.rpos || s.pos, s.vel, q, s.up, md, groundBusy(s, now), s.legs ? s.legs.crouch : 0, dt, now); if (GP && runs) { const Wg = GP.W || (GP.W = newWeight()); _wo.pos = s.rpos || s.pos; _wo.vel = s.vel; _wo.q = q; _wo.mode = md; _wo.pace = s.pace; _wo.crouch = s.legs ? s.legs.crouch : 0; stepWeight(Wg, _wo, dt); GP.lean = Wg.lean; GP.phase = Wg.phase; const D = GP.downs || (GP.downs = [false, false]); for (let i = 0; i < 2; i++) D[i] = GP.k > 0.95 && Wg.on && !Wg.idle && Wg.feet[i].down; } else if (GP) GP.W = null; if (GP) q = groundTrunk(GP, q, s.up, _gpQ); else A.ground = null; } }
    // the run along a wall, the kick off it and the swing (flowpose.js): through his own eyes only his legs, for the body there is upright as his view is
    let FL = null; { const row = world.mv, on = row && row.wall && row.wall.run && !limp && !pl && !RS && pk < 0.01; if (on || A.flow) { const F = A.flow || (A.flow = newFlow()), P = s.rpos || s.pos, L1 = s.line, L2 = s.line2, md = (F.low = !!A.atWall, on) ? flowMode(s, row, F, now, L1 || L2 ? Math.min(L1 ? slackOf(L1, s.pos, ropeEnd(L1)) : 9, L2 ? slackOf(L2, s.pos, ropeEnd(L2)) : 9) : null) : null;
      if (md === 'ledge') { F.hands = A.handF === drawFrame - 1 ? A.hand : null; F.lead = 1 - edgeArm(s, own || !s.rig ? ownArm(s) : s.rig.gh, swordArm(s, s.rig && s.rig.sword)); F.reached = !!A.reach && A.reach.k > 0.2; } /* (the foot across from the hand that goes to the edge) */
      if (md || F.mode || F.k > 0 || F.left > 0 || F.E.arms > 0 || F.E.shift.lengthSq() > 0) { if (md === 'run') { const d = rayEnv(s.pos, _la.copy(F.wn).negate()); if (d < 2) F.d = P.dot(F.wn) - (s.pos.dot(F.wn) - d); } FL = stepFlow(F, md, P, s.vel, q, md === 'run' ? F.wn : null, md === 'swing' && (L1 || L2) ? ropeWay(s, _hw) : null, dt); if (FL && !own) q = flowTrunk(FL, q, _flQ); } } }
    if (RS) { if (GP && RL === 1 && RP < ROLLBODY.w[1]) GP.phase = ROLLBODY.step + (s.lefty ? 0.5 : 0); /* (the run waits with one foot under him, so he comes up pushing off it) */ q = _gpQ.copy(q); _la.set(0, 1, 0).applyQuaternion(q); rollBody(RP, _rbQ.setFromUnitVectors(_la, A.rollN).multiply(q), A.rollN, A.rollWay, RS, solveArm, bd && suitOf(s).fig ? HIPJ : HIP, LEG.thigh, mainHand(s)); if (world.mv && world.mv.run) RS.w = Math.min(RS.w, A.rollIn = Math.min(1, A.rollIn + dt * 9)); /* (he goes down into it, and is not a ball a frame after he stood) */ RS.w *= RL; q.slerp(RS.q, RS.w); } else if (A.roll) A.roll.w = 0; const rw = RS ? RS.w : 0; // (it is drawn over the run, which goes on under it: he comes up into his stride)
    const ball = (s.tucked || s.fxRollK > 0) && !RS && !limp && !s.full && !s.fr.legs && !s.block, onLegs = s.contact && s.contact.n.dot(s.up) > -0.3; springTo(A.curl, ball ? onLegs && !s.fxRollK ? BALLED.crouch : BALLED.ball * (s.fxRollK ? 0.5 + 0.5 * s.fxRollK : 1) : 0, BALLED.omega, dt, BALLED.zeta);
    // the legs come round after the chest does, and a stride turns the hips and the shoulders against each other
    if (dt > 0) { _dqa.copy(A.pq).invert().multiply(s.rq); const held = s.fr.legs || s.full || limp || s.block; turnLag(A.lag, held ? 0 : 2 * Math.atan(_dqa.y / (Math.abs(_dqa.w) < 1e-3 ? 1e-3 : _dqa.w)), !!onLegs, !!s.crawl, dt); }
    const stride = !limp && s.legs && s.crawl ? s.legs.stride * GAIT.twist : 0;
    const gunny = !own && !RS && gunUp(s, limp) && !(CL && CL.on); chestAim(s, A, q, now, dt, gunny);
    A.stance += ((gunny && bd && suitOf(s).fig && !(KP && KP.both) ? s.rig && s.rig.gh === 0 ? -STANCE : STANCE : 0) - A.stance) * (1 - Math.exp(-dt * 9)); const kSide = KP ? (KP.side ? -1 : 1) * (1 - KP.bothK) : 0; let bend = (CL && !own ? -CLIMB.lean * CL.k : 0) + cut + A.fold.x + _fl.pitch + A.curl.x + A.gunX + (KP ? KP.ch * (0.3 + 0.45 * KP.bothK) - 0.12 * KP.ex : 0);
    if (rw > 0) bend += (RS.bend - bend) * rw; if (HP && HP.man > 1e-3) bend += heldBend(HP.strain) * HP.man; let qUp = q; const tw = (A.tw.x - stride + A.gunY + A.stance + (KP ? -kSide * 0.3 * KP.ex : 0)) * (1 - rw); if (Math.abs(tw) > 1e-4 || _st.k > 1e-3 || Math.abs(bend) > 1e-4 || Math.abs(_fl.roll) > 1e-4) { qUp = _qUp.copy(q).multiply(_tq.setFromAxisAngle(Y_AXIS, tw)).multiply(_tq.setFromAxisAngle(X_AXIS, bend)).multiply(_tq.setFromAxisAngle(Z_AX, _fl.roll)); if (_st.k > 1e-3) qUp.multiply(_tq.setFromAxisAngle(X_AXIS, _st.pitch)).multiply(_tq.setFromAxisAngle(Z_AX, _st.sway)); }
    if (FL && !own && Math.abs(FL.bend) > 1e-4) qUp = _flU.copy(qUp).multiply(_tq.setFromAxisAngle(X_AXIS, FL.bend));
    if (GP && Math.abs(GP.lean) > 1e-4) qUp = _gpU.copy(qUp).multiply(_tq.setFromAxisAngle(X_AXIS, groundLean(GP) * (1 - rw))); /* (the trunk leans into the run from the hips) */
    // your own body under your own eyes: no lean, twist or fold, which would swing its shoulders up in front of them
    if (own) q = qUp = _ownQ;
    // a guard taken braces: a small dip, as both blades come across
    if (s.guard && !A.gw) A.braceT = now; A.gw = !!s.guard; const brace = kick((now - A.braceT) / 1000, 0.28);
    if (brace > 0 && g > 0) pos = _la2.copy(pos).addScaledVector(s.up, -0.05 * brace);
    // the legs first: a crouch sinks everything above them toward the surface they stand on
    const hipTurn = (A.lag.x + stride * 0.6 + A.stance * 0.4 + (KP && !own ? kSide * (0.5 * KP.ex - 0.2 * KP.ch) : 0)) * (1 - rw) * (FL ? 1 - FL.k : 1) + (GP && GP.W ? GP.W.hip * GP.k * (1 - rw) : 0), qHip = Math.abs(hipTurn) > 1e-4 ? _qHip.copy(q).multiply(_tq.setFromAxisAngle(Y_AXIS, hipTurn)) : q;
    if (A.legOn && s.legs) for (let k = 0; k < 2; k++) s.legs.feet[k].addScaledVector(A.legO, k ? -0.7 : -1); // (what the rope's swing put on the legs last frame is taken off before their own pose, and put on again after it)
    if (FL && s.legs) flowTake(FL, s.legs); const over = !FL && A.flow && A.flow.kicking && s.legs && !RS && !limp && now - (s.fxKick || -1e9) >= LEG.kick; if (over) { _fwas[0].copy(s.legs.feet[0]); _fwas[1].copy(s.legs.feet[1]); } if (A.flow) A.flow.kicking = !FL && now - (s.fxKick || -1e9) < LEG.kick;
    const legs = poseLegs(s, qHip, now, dt, limp, s.contact ? null : A.acc, A.lag.go ? TURN.lift * Math.min(1, Math.abs(A.lag.x) / 0.3) : 0, pk, CL, A.atWall ? below : 0); if (rw > 0) { if (legs.hasN) A.rollD = legs.d; pos = _bp.copy(pos).addScaledVector(A.rollN, -legs.sink - (A.rollD - RS.h - legs.sink) * rw); for (let k = 0; k < 2; k++) { legs.feet[k].lerp(RS.feet[k], rw); legs.poles[k].lerp(RS.poles[k], rw); legs.vel[k].multiplyScalar(1 - rw); } } else if (FL && FL.in > 0.001) { const own0 = own ? FL.d + _la.subVectors(pos, s.rpos || s.pos).dot(FL.n) : FL.d, want = own ? FLOW.run.own : FLOW.run.gap; FL.gap = own0 + (want - own0) * FL.in; pos = _bp.copy(pos).addScaledVector(FL.n, FL.gap - own0); if (own) pos.addScaledVector(FL.up, -FLOW.run.sink * FL.in); } else if (legs.sink > 1e-3) pos = _bp.copy(pos).addScaledVector(legs.n, -legs.sink);
    // where he has weight: what his legs took up against a wall is let out over a moment when it is the street that is under him now, and is not gone in a frame
    if (world.mv && world.mv.run && !own) { const O = A.sunk || (A.sunk = { n: V3(), k: 0, o: V3() }); if (O.k > 1e-3 && (!legs.hasN || O.n.dot(legs.n) < 0.7)) O.o.addScaledVector(O.n, -O.k); O.k = rw > 0 || FL && FL.in > 0.001 || !legs.hasN ? 0 : legs.sink; O.n.copy(legs.n); if (O.o.lengthSq() > 1e-6) { O.o.multiplyScalar(Math.exp(-dt * 12)); pos = _bp.copy(pos).add(O.o); } }
    if (over && !legs.hasN) FL = flowOver(A.flow, _fwas);
    if (FL && !own && FL.E.shift.lengthSq() > 0) pos = _bp.copy(pos).add(FL.E.shift); if (FL && FL.mode === 'ledge') FL.E.hips.copy(pos); // (up an edge he is drawn close to it: ledgepose.js)
    if (FL) flowLegs(FL, legs, _flI.copy(qHip).invert(), bd && suitOf(s).fig ? HIPJ : HIP, FL.gap, dt, own ? FLOW.run.sink * FL.in : 0);
    // on a rope the legs are a weight under him: they trail behind the way he flies and swing on through as he slows, late and a little too far
    { const on = !own && !pl && !limp && !s.contact && !s.full && !KP && !(FL && FL.mode) && (s.line || s.line2); if (on || A.legOn) { if (!A.legO) { A.legO = V3(); A.legV = V3(); } if (dt > 0 && !s.fr.legs) { if (on) { _hw.copy(s.vel).applyQuaternion(_qi.copy(qHip).invert()).multiplyScalar(-SWUNG.legs); _hw.y = 0; const l = _hw.length(); if (l > SWUNG.legsMost) _hw.multiplyScalar(SWUNG.legsMost / l); _hw.y = 0.35 * _hw.length(); } else _hw.set(0, 0, 0); springVec(A.legO, A.legV, _hw, SWUNG.omega, dt, on ? SWUNG.zeta : 1); }
      A.legOn = !!on || A.legO.lengthSq() > 1e-5; if (A.legOn) for (let k = 0; k < 2; k++) legs.feet[k].addScaledVector(A.legO, k ? 0.7 : 1); } }
    const feet = world.mv && world.mv.run ? stepFeet(A.ft || (A.ft = newFeet()), legs.feet, dt, !!(GP && GP.W && GP.W.on) && !(FL && FL.mode === 'ledge') || !!FL && FL.mode === 'run', s.vel.length()) : legs.feet; // (limbcap.js)
    // your own trunk never comes ahead of your eye or over it, as it did when the hips sank to a wall you met head on; the feet, and a hand on the room, stay where they were
    const ownO = own && !KP && pk < 0.01 && clearOfEye(_ownO, pos, ownBodyAt(s, _ownR), FP_EYE, _ownF, s.up) > 1e-3; if (ownO) { pos = _bp.copy(pos).add(_ownO); _ownO.applyQuaternion(_qi.copy(qHip).invert()); }
    // the head leads: it turns toward the nearest foe (or, with none near, along a fast flight) before the body does, and a turn of the body it is already looking into
    if (!limp && !s.full && !s.fr.head && !s.zombie) {
      if (!A.lookT) A.lookT = now + (s.id % 12) * 17; // (each suit's first look is on its own frame, and they keep their places: no frame looks for all of them at once)
      if (now >= A.lookT) { A.lookT = now + 200; A.foe = null; let best = LOOK.far * LOOK.far; for (const o of list) { if (o === s || o.army === s.army || o.dormant || o.orb || o.full) continue; const d = (o.rpos || o.pos).distanceToSquared(pos); if (d < best) { best = d; A.foe = o; } } }
      _qi.copy(qUp).invert(); if (A.foe) _hdg.subVectors(A.foe.rpos || A.foe.pos, pos).applyQuaternion(_qi).sub(NECK); else if (!s.contact && s.vel.lengthSq() > 9) _hdg.copy(s.vel).applyQuaternion(_qi); else _hdg.set(0, 0, 1);
      if (_hdg.z < 0 && !A.foe) _hdg.set(0, 0, 1); lookAngles(_hdg, _lk); if (CL && !own) { _lk[0] *= 1 - CL.k; _lk[1] += (-CLIMB.look * (CL.moving ? CL.dir[1] : 0.5) - _lk[1]) * CL.k; } // (climbing, the head is up toward where he goes)
      if (GP) _lk[1] -= groundLean(GP) + (GP.W ? GP.W.tilt.dot(_la.set(0, 0, 1).applyQuaternion(q)) * GP.k : 0); /* (leaning into a run, the head stays up: he looks where he goes) */
      if (dt > 0) { _dqa.copy(A.pq).invert().multiply(s.rq); const sg = _dqa.w < 0 ? -2 : 2; _lk[0] = clamp(_lk[0] + _dqa.y * sg / dt * LOOK.lead, -LOOK.yaw, LOOK.yaw); _lk[1] = clamp(_lk[1] + _dqa.x * sg / dt * LOOK.lead, -LOOK.pitch, LOOK.pitch); }
    } else _lk[0] = _lk[1] = 0;
    if (HP && HP.man > 1e-3) { _lk[0] *= 1 - HP.man; _lk[1] += (HELD.head - _lk[1]) * HP.man; } /* (held, his head is down) */
    if (!s.fr.head || limp) { springTo(A.look[0], _lk[0], LOOK.omega, dt, LOOK.zeta); springTo(A.look[1], _lk[1], LOOK.omega, dt, LOOK.zeta); } A.pq.copy(s.rq);
    _hq.setFromAxisAngle(Y_AXIS, A.look[0].x).multiply(_tq.setFromAxisAngle(X_AXIS, A.look[1].x - pk * 1.15)); if (rw > 0) _hq.slerp(RS.neck, rw); _hqw.copy(qUp).multiply(_hq); // (lying flat, the head comes up to look ahead)
    if (bd) dress(s, i); const fig = bd && suitOf(s).fig ? figures(suitOf(s).fig) : null; if (fig) { FJ.p.copy(pos); FJ.s = sc; FJ.qH.copy(qHip); FJ.qU.copy(qUp); FJ.qN.copy(_hqw); }
    for (const k in PARTS) {
      if (bd && k === 'visor') continue; const base = PARTS[k], hd = k !== 'torso';
      if (hd) _v.set(base.pos[0], base.pos[1], base.pos[2]).sub(NECK).applyQuaternion(_hq).add(NECK).multiplyScalar(sc).applyQuaternion(qUp).add(pos); else _v.set(base.pos[0], base.pos[1], base.pos[2]).multiplyScalar(sc).applyQuaternion(qUp).add(pos);
      if (bd) { partMeshes[k].setMatrixAt(i, _m4.compose(hd ? _v : pos, hd ? _hqw : qUp, _s.setScalar(sc))); partMeshes[k].setColorAt(i, s.fr[base.zone] ? fz : armyCol); continue; }
      _s.set(base.size[0] * sc, base.size[1] * sc, base.size[2] * sc);
      _m4.compose(_v, hd ? _hqw : qUp, _s);
      const frozen = s.fr[base.zone];
      if (pl && (k === 'torso' || k === 'head')) { // the pilot's torso is drawn in the body's own frame, at its own size; its colour and the helmet's are the army's, the accent
        const I = pilotInst[k], bad = frozen || s.zombie; if (k === 'torso') { _s.setScalar(sc); partMeshes[k].setMatrixAt(i, _pm4.compose(pos, qUp, _s)); } else partMeshes[k].setMatrixAt(i, _m4); // (_m4 stays the box, for a hurt torso's shell)
        partMeshes[k].setColorAt(i, frozen ? fz : s.zombie ? _c.copy(col).multiplyScalar(0.6) : armyCol);
        I.iFx.setXYZ(i, gasLeft(s.gas, GRAV.gas), bad ? 1 : 0, s.id * 1.7);
        if (k === 'torso') { _qi.copy(qUp).invert(); _wv.copy(s.vel).applyQuaternion(_qi); _wd.set(0, -1, 0).applyQuaternion(_qi); scarfWind(_wv, _wd, _wind); I.iWind.setXYZW(i, _wind[0], _wind[1], _wind[2], _wind[3]); }
        if (frozen) frost(); continue; }
      partMeshes[k].setMatrixAt(i, _m4);
      if (op) { if (k === 'head') { KJ.head.copy(_v); KJ.headQ.copy(_hqw); } else if (k === 'torso') { KJ.torso.copy(_v); KJ.qT.copy(qUp); } // (the torso's own turn: a swing's twist, a cut's lean, a landing's fold) // (where the kit rides: kitDraw)
        if (!s.zombie) { partMeshes[k].setColorAt(i, base.basic ? (frozen ? _c.set(1.2, 1.8, 2.0) : _c.copy(armyCol).multiplyScalar(GLASS)) : frozen ? fz : k === 'head' ? BALA_C : camoC); if (frozen && !base.basic) frost(); continue; } }
      if (base.basic && pl) partMeshes[k].setColorAt(i, frozen ? _c.setRGB(1, 0.45, 0.4) : s.zombie ? ZOMBIE_EYES : WHITE); // a pilot's visor is dark glass
      else if (base.basic) partMeshes[k].setColorAt(i, frozen ? (hurt ? HURT_VISOR : _c.set(1.2, 1.8, 2.0)) : s.zombie ? ZOMBIE_EYES : _c.copy(armyCol).multiplyScalar(slate ? 2.6 : 1.9));
      else partMeshes[k].setColorAt(i, frozen ? fz : (k === 'head' ? (slate ? SUIT_DARK : _c.copy(col).multiplyScalar(0.5)) : s.zombie && k === 'torso' ? _c.copy(col).multiplyScalar(s.armor ? 0.45 : 0.7) : col));
      if (frozen && !base.basic) frost();
    }
    if (pl) { for (let k = 0; k < 2; k++) A.hip[k].copy(PILOT.launch[k]).multiplyScalar(sc).applyQuaternion(qUp).add(pos); A.hipF = drawFrame; } // the launchers' muzzles: where its ropes leave from
    // the arms. A pilot's limbs are the suit's slate, and a hurt one the army's colour bruised, so the side still shows
    const cloth = bd ? armyCol : pl && !s.zombie ? armyCol : op && !s.zombie ? camoC : col, legsCol = s.fr.legs ? fz : cloth; // (a pilot's limb: its own colours, and the instance's, the army's, on its stripes; hurt, the bruise all over)
    for (let side = 0; side < 2; side++) {
      const L = side ? 'R' : 'L'; solveArm(fig ? HIPJ[side] : HIP[side], ownO ? _ownFt.subVectors(feet[side], _ownO) : feet[side], legs.poles[side], LEG.thigh, LEG.shin, _kn, _an);
      if (fig) { FJ.kn[side].copy(_kn); FJ.an[side].copy(_an); FJ.kp[side].copy(legs.poles[side]); if (legs.set > 0.3 && legs.hasN) restFoot(FJ, side, 0, _fw2.copy(legs.n).applyQuaternion(_qi.copy(qHip).invert())); else restFoot(FJ, side, KP && (KP.both || KP.side === side) ? 0.55 - 0.65 * KP.k : s.tucked ? 0.2 : 0.55); if (GP && GP.W && GP.k > 0.01) { const Wg = GP.W; FJ.toe[side].lerp(Wg.toe[side], GP.k).normalize(); FJ.up[side].lerp(Wg.sole[side], GP.k); FJ.up[side].addScaledVector(FJ.toe[side], -FJ.up[side].dot(FJ.toe[side])).normalize(); (A.foot || (A.foot = [V3(), V3()]))[side].copy(_an).addScaledVector(FJ.toe[side], GAIT_W.ball).multiplyScalar(sc).applyQuaternion(qHip).add(pos); } if (rw > 0) { FJ.toe[side].lerp(RS.toe[side], rw).normalize(); FJ.up[side].lerp(RS.up[side], rw); FJ.up[side].addScaledVector(FJ.toe[side], -FJ.up[side].dot(FJ.toe[side])).normalize(); } if (FL && FL.flat[side] > 0.01) { FJ.toe[side].lerp(FL.toe[side], FL.flat[side]).normalize(); FJ.up[side].lerp(FL.sole[side], FL.flat[side]); FJ.up[side].addScaledVector(FJ.toe[side], -FJ.up[side].dot(FJ.toe[side])).normalize(); } continue; }
      partMeshes['thigh' + L].setMatrixAt(i, bd ? bodyBone(pos, qHip, HIP[side], _kn, sc) : boneMatrix(pos, qHip, HIP[side], _kn, 0.21, 0.24, sc)); partMeshes['thigh' + L].setColorAt(i, legsCol); limbFx(pl, 'thigh' + L, i, s.fr.legs || s.zombie); if (s.fr.legs) frost();
      if (op) { KJ.kn[side].copy(_kn); KJ.an[side].copy(_an); KJ.qL.copy(qHip); }
      partMeshes['shin' + L].setMatrixAt(i, bd ? bodyBone(pos, qHip, _kn, _an, sc) : boneMatrix(pos, qHip, _kn, _an, 0.16, 0.2, sc)); partMeshes['shin' + L].setColorAt(i, legsCol); limbFx(pl, 'shin' + L, i, s.fr.legs || s.zombie); if (s.fr.legs) frost();
      // the boot: along the shin, the toes turned up toward the chest
      _toe.subVectors(_an, _kn).normalize(); _toe.z += 0.8; _toe.normalize(); _v2.copy(_an).addScaledVector(_toe, -0.06); _v3.copy(_an).addScaledVector(_toe, LEG.sole + 0.16);
      partMeshes['boot' + L].setMatrixAt(i, bd ? bodyBone(pos, qHip, _v2, _v3, sc) : boneMatrix(pos, qHip, _v2, _v3, 0.2, 0.18, sc)); partMeshes['boot' + L].setColorAt(i, s.fr.legs ? fz : bd ? armyCol : pl ? WHITE : SUIT_DARK); if (s.fr.legs) frost();
    }
    A.figOut = !!fig && !own; if (A.figOut) { stepEase(A.ease || (A.ease = newEase()), dt, A.handF === drawFrame - 1); if (!!RS !== !!A.rolling) { A.rolling = !!RS; if (RS) startEase(A.ease); } } // (into a roll the hands go over to it, they are not there at once)
    if (FL && FL.mode === 'ledge') flowEdge(FL, own ? _la.copy(pos).add(FL.E.shift) : pos, dt);
    if (world.mv && world.mv.ledge && (dt > 0 || A.reach)) { const P = A.reach || (A.reach = newReach()); stepReach(P, !limp && !RS && edgeAhead(s, world, P), dt); }
    const aimed = aimGun(s, A, qUp, now, dt, gunny), sw = swordHands(s), rig = (poseOwn = own, s.rig && (s.rig.level = A.curl.x), poseHands(s, now, dt, legs, sw, limp, qUp)), armsCol = s.fr.arms ? fz : cloth; if (rw > 0 && !s.fr.arms) { rig.L.lerp(RS.hands[0], rw); rig.R.lerp(RS.hands[1], rw); } const mr = rig.gh === 0; // (mr: the arms below are posed in a mirror, gunside.js, and arm `side` is the body's arm `arm`)
    const recoil = kick(s.fxClash ? (now - s.fxClash) / 1000 : -1, 0.24), gj = kick(s.fxGuard ? (now - s.fxGuard) / 1000 : -1, 0.3); q = qUp;
    for (let side = 0; side < 2; side++) { const arm = mr ? 1 - side : side;
      // a clash throws both blades back toward the chest; a guard taken pushes them out a little and settles; a stumble flings the arms out
      if (!side) { figSwordK = -1; DW.w = 0; if (fig) { figDraw(s, rig, now, qHip, q); if (!own) figGun(s, A, rig, q, pos, sc, now, dt, aimed, list, _camB.distanceTo(pos)); else rig.G = null; } } _hk.copy(side ? rig.R : rig.L); if (ownO && rig.on && !side) _hk.sub(mirX(_v.copy(_ownO), mr)); if (!limp && !(s.fr.arms || s.full)) { if (recoil > 0) _hk.add(_v.set(0, 0.07 * recoil, -0.17 * recoil)); if (brace > 0) _hk.add(_v.set(0, -0.03 * brace, 0.07 * brace)); if (gj > 0 && side === 0) _hk.add(_v.set(0, 0.06 * gj, -0.2 * gj)); if (_st.k > 1e-3) _hk.add(_v.set((side ? 0.22 : -0.22) * _st.k, 0.14 * _st.k, 0)); if (KP) { const e = KP.ex * (arm === KP.side || KP.both ? 1 : -0.5); _hk.add(_v.set((side ? 0.16 : -0.16) * KP.ex, 0.1 * KP.ex - 0.1 * KP.ch, -0.42 * e - 0.16 * KP.ch)); } }
      // the empty hand's weight: it trails a turn or a shove of the body and catches up a little past where it belongs. A hand with a weapon or a flag in it keeps its ready pose,
      // and so does one on the room, a rope or a body held (a sword trailing down by the hip reads as a suit that has given up)
      { const armed = side ? (rig.sword || onHilt(s) || s.hand === 'gun' || s.hand === 'm24' || s.hand === 'grenade' || s.hand === 'pistol') : (s.carry || sw.s0 || (s.blade && s.hand === 'blade'));
        const films = s.id === FILMS.id && side === 1 && !armed && !limp && !s.full; if (films) _hk.fromArray(FILMS.at);
        const hp = !!HP && heldArm(HP, arm, armed, mr, q, pos, sc); const pinned = films || hp || armed || onEdge(A) || rw > 0 || limp || s.fr.arms || s.full || s.hold || s.heldBy || rig.rope[side] || (rig.on && (side === 0 || (side ? rig.gR : rig.gL) > 0.5)) || (s.arc && sw.arc === side);
        mirX(_v.copy(_hk), mr).applyQuaternion(q);
        if (pinned || !A.hOn[arm] || !(dt > 0)) { A.hw[arm].copy(_v); A.hv[arm].set(0, 0, 0); A.hOn[arm] = !pinned; }
        else { _v.add(handDrag(_wd, A.acc)); springVec(A.hw[arm], A.hv[arm], _v, HANDLAG.omega, dt, HANDLAG.zeta); mirX(_hk.copy(A.hw[arm]).applyQuaternion(_qi.copy(q).invert()), mr); } }
      const held = side === (s.hand === 'blade' ? rig.sword || 0 : 1), exact = !!(world.mv && world.mv.run) && ruled(s, now, held, !!shownArc(s), !!KP); if (!side) A.exact = !!(world.mv && world.mv.run) && ruled(s, now, true, !!shownArc(s), !!KP); // (limbcap.js; A.exact: the same for the gun)
      { const st = rig.grip === side ? rig.stretch : 1; if (fig) figArm(s, rig, side, _hk, st); else solveArm(SHOULDER[side], _hk, rig.flat ? PRONE_POLE[side] : POLE[side], ARM.upper * st, ARM.fore * st, _el, _hd);
        if (A.figOut && world.mv && world.mv.run && !exact && !A.ease.on && A.ease.has && leaps(A.ease.at[arm], mirX(_hk.copy(_hd), mr), dt)) startEase(A.ease); /* (one rule for every cause: limbcap.js) */
        if (A.figOut && easeTo(A.ease, arm, mirX(_hk.copy(_hd), mr), exact)) { solveArm(FJ.sh[side], mirX(_hk, mr), FJ.ep[side], ARM.upper * st, ARM.fore * st, FJ.el[side], FJ.hd[side]); _el.copy(FJ.el[side]); _hd.copy(FJ.hd[side]); } } // a hand on a suit held at arm's length reaches it
      if (mr) { mirX(_hd, true); mirX(_el, true); } // (from here to the end of the arm they are the body's own)
      A.hand[arm].copy(_hd).multiplyScalar(sc).applyQuaternion(q).add(pos); A.handF = drawFrame; if (HP && HP.man > 0.5) { heldGrip(fig ? mirX(_hpV.copy(FJ.sh[side]), mr) : SHOULDER[arm], _el, HELD_AT.grip[arm]).multiplyScalar(sc).applyQuaternion(q).add(pos); HELD_AT.f = drawFrame; } /* (where a policeman's hand has him: heldArm) */ const roped = !!(s.line || s.line2); if (roped || A.roped) { (A.cuffAt || (A.cuffAt = [V3(), V3()]))[arm].copy(_hd).lerp(_el, 0.17).multiplyScalar(sc).applyQuaternion(q).add(pos); (A.cuffAx || (A.cuffAx = [V3(), V3()]))[arm].subVectors(_hd, _el).normalize().applyQuaternion(q); const P = (A.ropeAt || (A.ropeAt = [V3(), V3()]))[arm]; if (fig) P.copy(mirX(gripAt(FJ, side, _fg), mr)).multiplyScalar(sc).applyQuaternion(q).add(pos); else P.copy(_hd).addScaledVector(_sh.subVectors(_hd, _el).normalize(), 0.1).multiplyScalar(sc).applyQuaternion(q).add(pos); } if (side) A.roped = roped; if (op) { KJ.el[arm].copy(_el); KJ.hd[arm].copy(_hd); KJ.qA.copy(q); }
      const L = arm ? 'R' : 'L';
      partMeshes['upper' + L].setMatrixAt(i, bd ? bodyBone(pos, q, SHOULDER[arm], _el, sc) : boneMatrix(pos, q, SHOULDER[arm], _el, 0.15, 0.15, sc)); partMeshes['upper' + L].setColorAt(i, armsCol); limbFx(pl, 'upper' + L, i, s.fr.arms || s.zombie); if (s.fr.arms) frost();
      partMeshes['fore' + L].setMatrixAt(i, bd ? bodyBone(pos, q, _el, _hd, sc) : boneMatrix(pos, q, _el, _hd, 0.13, 0.13, sc)); partMeshes['fore' + L].setColorAt(i, armsCol); limbFx(pl, 'fore' + L, i, s.fr.arms || s.zombie); if (s.fr.arms) frost();
      // the glove: a short box past the wrist, along the forearm
      _sh.subVectors(_hd, _el).normalize(); _v2.copy(_hd).addScaledVector(_sh, 0.1);
      partMeshes['hand' + L].setMatrixAt(i, bd ? bodyBone(pos, q, _hd, _v2, sc) : boneMatrix(pos, q, _hd, _v2, s.zombie ? 0.15 : 0.12, 0.1, sc));
      partMeshes['hand' + L].setColorAt(i, s.fr.arms ? fz : bd ? armyCol : s.zombie ? _c.copy(col).multiplyScalar(1.3) : pl ? WHITE : op ? GLOVE_C : _c.setRGB(0.62, 0.6, 0.55));
      // the fingers, one slab past the glove: straight on when the hand is open, folded over what it holds when it is closed. On the room they fold into the steel; on a grip, a hilt or a body, across the palm
      { const g = side ? rig.gR : rig.gL; if (rig.on && (side === 0 || g > 0.5)) mirX(_fb.copy(rig.into), mr); else _fb.set(arm ? -1 : 1, -0.55, 0.25);
        _fb.addScaledVector(_sh, -_fb.dot(_sh)); if (_fb.lengthSq() < 1e-4) _fb.set(0, -1, 0); _fb.normalize().multiplyScalar(g).addScaledVector(_sh, 1 - g).normalize();
        _fa.copy(_v2).addScaledVector(_sh, -0.02); _fb.multiplyScalar(0.13).add(_fa);
        partMeshes['fing' + L].setMatrixAt(i, bd ? bodyBone(pos, q, _fa, _fb, sc) : boneMatrix(pos, q, _fa, _fb, s.zombie ? 0.15 : 0.12, 0.07, sc));
        partMeshes['fing' + L].setColorAt(i, s.fr.arms ? fz : bd ? armyCol : s.zombie ? _c.copy(col).multiplyScalar(1.3) : pl ? WHITE : op ? GLOVE_C : _c.setRGB(0.74, 0.72, 0.66)); }
      if (side === 0) (s.handL || (s.handL = V3())).copy(_v2).multiplyScalar(sc).applyQuaternion(q).add(pos); // where a carried flag goes
      if (side === (rig.sword || 0)) {
        // the ice blade, gripped in the left glove and pointing on along the forearm
        if (s.blade && !s.zombie && arcDraw(i, s, pos, sc, _gl.copy(_hd).lerp(_v2, 0.75).multiplyScalar(sc).applyQuaternion(q).add(pos), fig ? side : -1, q, mr)) { /* swinging: drawn along the rules' own pose, as in first person */ }
        else if (s.blade && !s.zombie && !s.carry && (fig ? DW.held : s.hand === 'blade')) { mirX(_sh, mr); // (the pose's own frame, until it is placed)
          if (!(now - (s.fxSlash || -1e9) < 260) && !(now - (s.fxThrow || -1e9) < 340)) { if (onHilt(s) && !s.arc) _sh.copy(TWO_POINT); else _sh.copy(s.hold && !s.arc ? HOLD_POINT : REST_POINT); if (side) _sh.x = -_sh.x; if (rig.level) _sh.applyAxisAngle(X_AXIS, -rig.level); } // at rest: the pose first person draws too
          if (A.ground && !s.hold && !s.arc && !(now - (s.fxSlash || -1e9) < 260) && !(now - (s.fxThrow || -1e9) < 340)) _sh.lerp(mirX(groundBlade(A.ground, arm, _v), mr), groundLow(A.ground)).normalize(); /* (carried in the City: back and down at his side, groundpose.js) */
          { const w = ledgeArms(A); if (w > 0) { ledgeSword(side ? 1 : -1, null, _v); _sh.lerp(_v, w).normalize(); } } // (up an edge: up and out, not into the wall)
          if (rw > 0) _sh.lerp(_v.fromArray(ROLLBODY.blade).setX(side ? -1 : 1), rw).normalize(); // (in a landing roll: across him)
          if (rig.rope[side]) _sh.copy(ROPE_BLADE).add(TW_LIFT).normalize(); // on a rope: out ahead, not along the rope
          if (rig.gk > 0.01) { guardFrame(s, mr); _sh.lerp(GUARD_UP, rig.gk).normalize(); } // in guard it lies across the cut
          if (s.fxKnock && !s.guard) { const u = (now - s.fxKnock) / (GUARD.knock * 1000); if (u < 1) _sh.lerp(KNOCK_UP, u < 0.55 ? 1 : (1 - u) / 0.45).normalize(); } // knocked aside: it hangs out and down until he has it back
          if (gj > 0) _sh.addScaledVector(GUARD_JOLT, gj).normalize(); // a blow stopped on it throws the point back
          if (fig && DW.w > 0) { _sh.multiplyScalar(1 - DW.w).addScaledVector(DW.d, DW.w).addScaledVector(DW_SWING, Math.sin(Math.PI * DW.w) * 1.3).normalize(); } // off the back, the point goes out past his arm and over, not through him
          _v3.copy(_v2).multiplyScalar(sc).applyQuaternion(q).add(pos); _kfD.copy(mirX(_sh, mr)).applyQuaternion(q); if (s.guard) { const h = rig.held || (rig.held = { h: V3(), d: V3(), t: 0 }); h.h.copy(_hd).multiplyScalar(sc).applyQuaternion(q); h.d.copy(_kfD); h.t = drawTick; } if (fig) figSword(side, _kfD, q, sc, pos, mr); soldierKnifeIn(i, _gl, _v3, _kfD, KNIFE_REACH * sc, sc);
        } else if (s.blade && !s.zombie && fig) sheathed(i, pos, q, sc, s.lefty);
        else if (s.blade && !s.zombie) { // on the back, hilt over the shoulder
          const B = op || bd ? BACK_OP : BACK_SUIT; mirX(_v3.copy(B[0]), s.lefty).multiplyScalar(sc).applyQuaternion(q).add(pos); mirX(_kfD.subVectors(B[2], B[0]), s.lefty); const L = _kfD.length() * sc; _kfD.normalize().applyQuaternion(q); soldierKnife(i, _v3, _kfD, Math.min(KNIFE_REACH * sc, L), sc);
        } else soldierKnifeHide(i);
      } else if (fig && !own && !s.zombie && rig.G && farGuns.gun) { // a figure's: the gun where figGun put it, the grenade in the closed hand
        const G = rig.G, k = G.kind; partMeshes.gun.setMatrixAt(i, HIDE);
        if (k === 'grenade') { if (G.w < 0.9 && !(now - (s.fxNade || -1e9) < 300)) { _v3.copy(mirX(gripAt(FJ, side, _fg), mr)).multiplyScalar(sc).applyQuaternion(q).add(pos); nadeHeld.setMatrixAt(nadesHeld++, _m4.compose(_v3, q, _s.setScalar(GRENADE.size * 0.62 * sc))); } }
        else if (k) { if (rig.rope[1]) G.p.copy(gripAt(FJ, 1, _fg)); if (mr) { mirX(G.p, true); mirQ(G.q, true); } easeTo(A.ease, 2, G.p, A.exact); gunAtGrip(k, G.p, G.q, q, pos, sc); (A.gunAt || (A.gunAt = V3())).copy(GUN[k].muzzle).multiplyScalar(0.55).applyQuaternion(G.q).add(G.p).multiplyScalar(sc).applyQuaternion(q).add(pos); A.gunF = drawFrame; A.grip.copy(G.p).multiplyScalar(sc).applyQuaternion(q).add(pos); A.gripF = drawFrame; A.gripQ.multiplyQuaternions(q, G.q); if (mr) { mirX(G.p, true); mirQ(G.q, true); } gapsOf(A, G, k, q); }
      } else if (!own && !s.zombie && farGuns[s.hand]) { // the model, its grip in the glove
        const gq = aimed ? A.gun : q; _v3.copy(FAR_AT).multiplyScalar(sc).applyQuaternion(gq).add(A.hand[arm]); A.gunAt.copy(_v3); A.gunF = drawFrame; farGuns[s.hand].setMatrixAt(farN[s.hand]++, _m4.compose(_v3, gq, _s.setScalar(FAR_SIZE * sc))); partMeshes.gun.setMatrixAt(i, HIDE);
      } else if (!s.zombie && s.hand === 'gun') { // the gun in the right glove
        const gq = aimed ? A.gun : q; _v3.set(0, 0.03, 0.2).multiplyScalar(sc).applyQuaternion(gq).add(A.hand[arm]); A.gunAt.copy(_v3); A.gunF = drawFrame; _s.set(0.08, 0.1, 0.5); _m4.compose(_v3, gq, _s); partMeshes.gun.setMatrixAt(i, _m4);
      } else if (!s.zombie && s.hand === 'pistol') { // the handgun, a short block in the right glove
        const gq = aimed ? A.gun : q; _v3.set(0, 0.03, 0.1).multiplyScalar(sc).applyQuaternion(gq).add(A.hand[arm]); A.gunAt.copy(_v3); A.gunF = drawFrame; _s.set(0.06, 0.09, 0.26); _m4.compose(_v3, gq, _s); partMeshes.gun.setMatrixAt(i, _m4);
      } else if (!s.zombie && s.hand === 'm24') { // the M24: twice the flash gun's length and half as thick, so a sniper is told from across the room
        const gq = aimed ? A.gun : q; _v3.set(0, 0.03, 0.42).multiplyScalar(sc).applyQuaternion(gq).add(A.hand[arm]); A.gunAt.copy(_v3); A.gunF = drawFrame; _s.set(0.05, 0.07, 1.15); _m4.compose(_v3, gq, _s); partMeshes.gun.setMatrixAt(i, _m4);
      } else if (!s.zombie && fig && s.hand === 'grenade') { // the grenade itself, in the closed hand
        _v3.copy(mirX(gripAt(FJ, side, _fg), mr)).multiplyScalar(sc).applyQuaternion(q).add(pos); if (!own) nadeHeld.setMatrixAt(nadesHeld++, _m4.compose(_v3, q, _s.setScalar(GRENADE.size * 0.62 * sc))); partMeshes.gun.setMatrixAt(i, HIDE);
      } else if (!s.zombie && s.hand === 'grenade') { // a grenade: a block in the fist
        _v3.set(0, 0.03, 0.08).add(_hd).multiplyScalar(sc).applyQuaternion(q).add(pos); _s.set(0.16, 0.16, 0.16); _m4.compose(_v3, q, _s); partMeshes.gun.setMatrixAt(i, _m4);
      } else partMeshes.gun.setMatrixAt(i, HIDE);
      if (side === 1 && !s.zombie && !own) magsOf(s, rig, pos, q, sc, A, A.gripF === drawFrame ? A.gripQ : aimed ? A.gun : q);
    }
    if (mr) for (const k of ARM_JOINTS) { const J = FJ[k], a = J[0]; if (k === 'curl') { J[0] = J[1]; J[1] = a; } else { _v.copy(a); mirX(a.copy(J[1]), true); mirX(J[1].copy(_v), true); } } // (the pose turned back over, on to the body)
    // looking down you see your chest, belt and legs; the head is the eye, and an arm the view model draws is not drawn twice: the other one hangs at your side as it does for the others
    if (fig) { if (!own && !s.zombie) slungGuns(s, world, rig, pos, q, sc, suitOf(s).fig === 'boss' ? 0.09 : 0); for (const k of FIG_OFF) partMeshes[k].setMatrixAt(i, HIDE); const u = suitOf(s), F = FIG_HID; F.head = own ? 2 : s.fr.head ? 1 : 0; F.torso = own && (KP || (CL && CL.k > 0.01)) ? 4 : s.fr.torso ? 1 : 0; F.legs = s.fr.legs ? 1 : 0; F.arms = own ? vmArmSets[0].fore.visible ? 2 : s.lefty ? 3.4 : 3 : s.fr.arms ? 1 : 0; if (s.cop) { (s.headAt || (s.headAt = V3())).set(0, 0.62, 0).multiplyScalar(FJ.s).applyQuaternion(FJ.qU).add(FJ.p); (s.headQ || (s.headQ = new THREE.Quaternion())).copy(FJ.qN); } /* (his lamps: chaseplay.js) */ fig.add(FJ, armyCol, _fig2.setHex(u.second), _fig3.setHex(u.accent), F, _camB.distanceTo(pos)); }
    if (own) { for (const k of FP_HIDE) partMeshes[k].setMatrixAt(i, HIDE); for (let a = 0; a < 2; a++) if (a || vmArmSets[a].fore.visible) for (const k of FP_ARM[s.lefty ? 1 - a : a]) partMeshes[k].setMatrixAt(i, HIDE); }
    if (pl && !s.full && dt > 0) { // flight: gas off the canister's nozzle while a rope pulls (a burst as one fires), and a streak behind a pilot going faster than 30 m/s
      const fired = s.fxLine ? Math.max(s.fxLine[0], s.fxLine[1]) : -1e9, burst = now - fired < 120 && A.puffT !== fired;
      if (burst || (s.pulling > 0 && Math.random() < dt * 22 * s.pulling)) { if (burst) A.puffT = fired; _v.copy(PILOT.nozzle).multiplyScalar(sc).applyQuaternion(q).add(pos); _v2.set(0, -2.2, -0.6).applyQuaternion(q).addScaledVector(s.vel, 0.35); emit(_v, _v2, PUFF, burst ? 0.3 : 0.22, burst ? 0.6 : 0.45, burst ? 7 : 1, burst ? 1.1 : 0.45); }
      const k = streakOf(s.vel.length()); if (k > 0 && ai + STREAK.length <= arcTrail.instanceMatrix.count) { _wd.copy(s.vel).normalize(); const len = 1.2 + 2.6 * k;
        for (const o of STREAK) { _v.copy(o).multiplyScalar(sc).applyQuaternion(q).add(pos); _v2.copy(_v).addScaledVector(_wd, -0.35); _v3.copy(_v).addScaledVector(_wd, -0.35 - len);
          arcTrail.setMatrixAt(ai, boneMatrix(ORIGIN, NO_TURN, _v2, _v3, 0.035, 0.035, 1)); arcTrail.setColorAt(ai++, _c.copy(armyCol).lerp(WHITE, 0.55).multiplyScalar(ink ? 0.5 : 0.75 * k)); } } }
    if (s.torn && goreOn) tearDraw(s, A, i, pos, q, sc, pl ? PILOT_SUIT : op ? camoC : col);
    if (op) { kitDraw(s, i, pos, sc, armyCol, fz, now / 1000); if (own) for (const k of ['helmet', 'elbowL', 'elbowR']) KIT[k].setMatrixAt(i, HIDE); }
    if ((pl || city) && !s.full && !s.disabled && !s.zombie && rangeMark(pos.distanceTo(_camW), _mk).k > 0) { // the side's mark over a pilot past 40 m
      _v.copy(pos).addScaledVector(s.up, _mk.lift); _s.setScalar(_mk.size); markFill.setMatrixAt(mi, _m4.compose(_v, _camQ, _s)); markFill.setColorAt(mi, _c.copy(armyCol).multiplyScalar(1.15));
      _s.multiplyScalar(1.5); markEdge.setMatrixAt(mi++, _m4.compose(_v, _camQ, _s)); }
    if (allySide != null && s.army.side === allySide && !s.full && !s.disabled && !own && s !== me) {
      const sel = selected === 'all' || selected === s.toon;
      _v.copy(pos).addScaledVector(s.up, 1.55); _bq.setFromAxisAngle(s.up, spin + s.idx); _s.setScalar(sel ? 1.25 : 0.8);
      _m4.compose(_v, _bq, _s); beaconMesh.setMatrixAt(bi, _m4);
      beaconMesh.setColorAt(bi, ink ? (s.pilot != null ? _c.setRGB(0.08, 0.09, 0.1) : _c.copy(col).multiplyScalar(sel ? 0.75 : 0.5)) : s.pilot != null ? _c.setRGB(2.4, 2.4, 2.4) : sel ? _c.copy(col).multiplyScalar(2.2) : _c.copy(col).multiplyScalar(0.9)); bi++;
    }
  }
  for (const k in FIGS) FIGS[k].end();
  for (const k in farGuns) if (farGuns[k]) { farGuns[k].count = farN[k]; farGuns[k].instanceMatrix.needsUpdate = true; }
  magBox.count = magWin.count = mg3; magBox.instanceMatrix.needsUpdate = magWin.instanceMatrix.needsUpdate = true; if (magWin.instanceColor) magWin.instanceColor.needsUpdate = true;
  // only the meshes in use (a count of 0 is not drawn, and the next frame that uses it uploads it whole) and only the first n instances of each: the buffers are sized for the most soldiers there can be
  for (const k of ALL) { const m = partMeshes[k]; if (!m.count) continue; m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; if (m.instanceColor) { m.instanceColor.addUpdateRange(0, m.count * 3); m.instanceColor.needsUpdate = true; } }
  if (pl) for (const k in pilotInst) { pilotInst[k].iWind.needsUpdate = pilotInst[k].iFx.needsUpdate = true; }
  frostMesh.count = fi; frostMesh.instanceMatrix.needsUpdate = true;
  if (bd) { for (const a in bodyInst) { const at = bodyInst[a]; at.addUpdateRange(0, n * at.itemSize); at.needsUpdate = true; } bodyKinds(world); }
  if (op) { KIT.lights.count = kl; KIT.band.count = kb; for (const m of KIT_ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } opRim.needsUpdate = true; }
  renderFlashes(now);
  arcTrail.count = ai; arcTrail.instanceMatrix.needsUpdate = true; if (arcTrail.instanceColor) arcTrail.instanceColor.needsUpdate = true;
  orbDark.count = od; orbLit.count = ol; orbDark.instanceMatrix.needsUpdate = orbLit.instanceMatrix.needsUpdate = true;
  markFill.count = markEdge.count = mi; markFill.instanceMatrix.needsUpdate = markEdge.instanceMatrix.needsUpdate = true; if (markFill.instanceColor) markFill.instanceColor.needsUpdate = true;
  beaconMesh.count = bi; beaconMesh.instanceMatrix.needsUpdate = true; if (beaconMesh.instanceColor) beaconMesh.instanceColor.needsUpdate = true;
  if (forestOn) forestShades(list); else if (labOn) forestShades(list, labShade); else if (wildsOn) wildsShades(list, world.groundAt); else if (cityOn) forestShades(list, cityShade);
}

/* thrown blades: tumbling end over end in flight, half buried in the steel where they stopped */
/* gore (the Gore setting, on unless turned off): blood out of two capped pools (blood.js) drawn as one cloud of drops and one set of stains, and torn limbs, pooled too.
   With it off the same sprays are dust, nothing stains and every body stays whole. Low uses a third of the pools */
let goreOn = SET.gore !== 0;
const blood = makeBlood();
let bloodIdle = false; // a pass that found no drop, no stain and no loose limb: nothing to do until bleed, throwLimb, setGore or clearFx
const bloodGeo = new THREE.BufferGeometry(); bloodGeo.setAttribute('position', new THREE.BufferAttribute(blood.pos, 3).setUsage(THREE.DynamicDrawUsage));
const bloodSize = new Float32Array(blood.nd); bloodGeo.setAttribute('aSize', new THREE.BufferAttribute(bloodSize, 1).setUsage(THREE.DynamicDrawUsage)); bloodGeo.setAttribute('aDark', new THREE.BufferAttribute(blood.dark, 1).setUsage(THREE.DynamicDrawUsage)); bloodGeo.setAttribute('aMist', new THREE.BufferAttribute(blood.mist, 1).setUsage(THREE.DynamicDrawUsage));
const bloodMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uRed: { value: new THREE.Color(0.3, 0.01, 0.015) }, uDark: { value: new THREE.Color(0.16, 0.02, 0.03) } },
  vertexShader: 'attribute float aSize; attribute float aDark; attribute float aMist; varying float vD; varying float vM; void main(){ vD=aDark; vM=aMist; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=aSize*(420.0/max(1.0,-mv.z)); gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'uniform vec3 uRed; uniform vec3 uDark; varying float vD; varying float vM; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5) discard; gl_FragColor=vec4(mix(uRed,uDark,vD),mix(0.97,0.32*(1.0-r*2.0),vM)); }' });
const bloodPts = new THREE.Points(bloodGeo, bloodMat); bloodPts.frustumCulled = false; scene.add(bloodPts);
const stainGeo = new THREE.CircleGeometry(1, 12); stainGeo.rotateX(-Math.PI / 2);
const stains = new THREE.InstancedMesh(stainGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), blood.ns);
stains.count = 0; stains.frustumCulled = false; stains.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(stains);
const STAIN_RED = new THREE.Color(0.11, 0.004, 0.008), STAIN_DARK = new THREE.Color(0.05, 0.006, 0.01), GORE_DUST = new THREE.Color(0.5, 0.45, 0.36);
// the Gore setting: off, a spray is dust and nothing stains or tears
export function setGore(on) { bloodIdle = false; goreOn = !!on; blood.stainsOn = goreOn; bloodMat.uniforms.uRed.value.copy(goreOn ? new THREE.Color(0.3, 0.01, 0.015) : GORE_DUST); bloodMat.uniforms.uDark.value.copy(goreOn ? STAIN_DARK : GORE_DUST); setFigureGore(goreOn); if (!goreOn) stains.count = 0; }
setFigureGore(goreOn);
const _bd = V3(), _bu = V3(0, 1, 0), X_AXIS3 = V3(1, 0, 0), WHITE_C = new THREE.Color(1, 1, 1), _eul = new THREE.Euler();
// a spray of blood (dust with gore off): n drops out of `at` along `dir`. dark: a giant's
export function bleed(at, dir, n, speed = 4, spread = 2, dark = 0, big = 1, mist = 0) { bloodIdle = false; spray(blood, at, dir || _bu, goreOn ? n : Math.ceil(n / 3), speed, spread, dark, Math.random, big, mist); }
// a bite or a wound at its worst: a burst of large fast drops, a thick stream pouring down, and a mist round it
export function gush(at, dir, k = 1, dark = 0) { bleed(at, dir, 36 * k, 9, 4, dark, 1.4); bleed(at, _gdn, 24 * k, 2.5, 0.5, dark, 1.6); if (goreOn) bleed(at, dir, 10 * k, 1.5, 1.5, dark, 1, 1); }
const _gdn = V3(0, -1, 0);
setFigureBleed(bleed);
// torn limbs, loose: the bit of s.torn each one is, the soldier's colour, held in a giant's mouth (chewed, then swallowed) or thrown and lying on the ground
const MAX_LOOSE = 10, loose = Array.from({ length: MAX_LOOSE }, () => ({ on: false, bit: 0, pos: V3(), vel: V3(), q: new THREE.Quaternion(), spin: V3(), giant: -1, until: 0, t: 0, col: new THREE.Color() }));
const looseMesh = new THREE.InstancedMesh(GEO.limb, soldierMat, MAX_LOOSE); looseMesh.count = MAX_LOOSE; looseMesh.frustumCulled = false; looseMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(looseMesh);
for (let k = 0; k < MAX_LOOSE; k++) { looseMesh.setMatrixAt(k, HIDE); looseMesh.setColorAt(k, WHITE_C); }
let looseHead = 0; const isOn = L => L.on, anyLoose = () => loose.some(isOn);
function throwLimb(bit, at, col, giant) { bloodIdle = false; const L = loose[looseHead]; looseHead = (looseHead + 1) % MAX_LOOSE; L.on = true; L.bit = bit; L.pos.copy(at); L.vel.set((Math.random() - 0.5) * 4, 3 + Math.random() * 3, (Math.random() - 0.5) * 4);
  L.spin.set(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4); L.giant = giant; L.until = performance.now() + 1400 + Math.random() * 800; L.t = 0; L.col.copy(col); }
// a giant lets go of what it held (giantDrop): whatever of it is in its mouth is flung out
export function flingFrom(giant) { for (const L of loose) if (L.on && L.giant === giant) { L.giant = -1; L.vel.set((Math.random() - 0.5) * 10, 4, (Math.random() - 0.5) * 10); } }
// what a torn soldier is drawn without, and the tear itself the frame it happens: bits are its left arm, right arm, left leg, right leg, head (s.torn from the rules)
const TORN_PARTS = [['upperR', 'foreR', 'handR', 'fingR'], ['upperL', 'foreL', 'handL', 'fingL'], ['thighR', 'shinR', 'bootR'], ['thighL', 'shinL', 'bootL'], ['head', 'visor', 'torso']]; // (the last: the head and the body)
const TORN_AT = [V3(0.33, 0.35, 0.05), V3(-0.33, 0.35, 0.05), V3(0.13, -0.5, 0), V3(-0.13, -0.5, 0), V3(0, 0.8, 0)];
function tearDraw(s, A, i, pos, q, sc, col) {
  const was = A.torn | 0; A.torn = s.torn;
  for (let b = 0; b < 5; b++) { if (!(s.torn & (1 << b))) continue; for (const k of TORN_PARTS[b]) partMeshes[k].setMatrixAt(i, HIDE);
    _bd.copy(TORN_AT[b]).multiplyScalar(sc).applyQuaternion(q).add(pos);
    if (!(was & (1 << b))) { gush(_bd, _bu, 1.2); throwLimb(b, _bd, col, s.inHand ? s.inHand.giant : -1); } // the tear: a burst, and the limb comes away
    else if (Math.random() < 0.3) bleed(_bd, _gdn, 3, 1.5, 0.4, 0, 1.3); } // a stump pours
}
const _lp = V3(), _lq3 = new THREE.Quaternion(), _ls3 = V3();
// every frame: the drops fall and stain, the stains are laid, the loose limbs ride a mouth or fall and lie
export function renderBlood(world, dt) {
  if (bloodIdle) return;
  setCap(blood, GFX.level); const floor = world.groundAt ? (x, z) => world.groundAt(x, z) : world.gravity > 0 ? () => -HY : () => -1e9;
  stepBlood(blood, dt, floor);
  let drops = 0; for (let k = 0; k < blood.nd; k++) { bloodSize[k] = blood.life[k] > 0 ? blood.size[k] * (1 - 0.5 * blood.age[k] / blood.life[k]) : 0; if (bloodSize[k] > 0) drops++; } bloodPts.visible = drops > 0; // none: no draw call
  bloodGeo.attributes.position.needsUpdate = bloodGeo.attributes.aSize.needsUpdate = bloodGeo.attributes.aDark.needsUpdate = bloodGeo.attributes.aMist.needsUpdate = true;
  let n = 0; if (goreOn) for (let k = 0; k < blood.ns; k++) { const r = stainScale(blood.sage[k], blood.ssize[k]); if (r <= 0) continue; _ls3.set(r, 1, r * (0.8 + (k % 5) * 0.08)); _lq3.setFromAxisAngle(Y_AXIS, k * 2.4);
    _m4.compose(_lp.set(blood.spos[k * 3], blood.spos[k * 3 + 1] + (k % 7) * 0.002, blood.spos[k * 3 + 2]), _lq3, _ls3); stains.setMatrixAt(n, _m4); stains.setColorAt(n++, blood.sdark[k] ? STAIN_DARK : STAIN_RED); }
  stains.count = n; stains.visible = n > 0; stains.instanceMatrix.needsUpdate = true; if (stains.instanceColor) stains.instanceColor.needsUpdate = true;
  const now = performance.now(); looseMesh.visible = goreOn && anyLoose();
  for (let k = 0; k < MAX_LOOSE; k++) { const L = loose[k]; if (!L.on || !goreOn) { looseMesh.setMatrixAt(k, HIDE); continue; } L.t += dt;
    if (L.giant >= 0 && mouthOf(giantFigs, L.giant, _lp)) { if (now > L.until) { L.on = false; looseMesh.setMatrixAt(k, HIDE); continue; } // swallowed
      L.pos.copy(_lp); L.q.setFromAxisAngle(X_AXIS3, Math.PI / 2 + Math.sin(now / 90) * 0.4); if (Math.random() < dt * 6) bleed(L.pos, _bu, 2, 1, 0.8); }
    else { L.giant = -1; const gy = floor(L.pos.x, L.pos.z) + 0.1; if (L.pos.y > gy) { L.vel.y -= 9.81 * dt; L.pos.addScaledVector(L.vel, dt); _lq3.setFromEuler(_eul.set(L.spin.x * dt, L.spin.y * dt, L.spin.z * dt)); L.q.multiply(_lq3); if (L.pos.y <= gy) { L.pos.y = gy; L.q.setFromAxisAngle(Z_AXIS, Math.PI / 2); bleed(L.pos, _bu, 6, 1.5, 1); } }
      if (L.t > 40) { L.on = false; looseMesh.setMatrixAt(k, HIDE); continue; } }
    const head = L.bit === 4; _ls3.set(head ? 0.3 : 0.16, head ? 0.32 : 0.62, head ? 0.32 : 0.18); _m4.compose(L.pos, L.q, _ls3); looseMesh.setMatrixAt(k, _m4); looseMesh.setColorAt(k, L.col); }
  looseMesh.instanceMatrix.needsUpdate = true; if (looseMesh.instanceColor) looseMesh.instanceColor.needsUpdate = true;
  bloodIdle = drops === 0 && n === 0 && !anyLoose();
}
const MAX_BLADES = 64;
const _drawList = [], flyKnife = knifeSet(MAX_BLADES, instanced), _flyQ = new THREE.Quaternion(), _flyH = V3();
const _ax = V3(), _tq = new THREE.Quaternion(), _gi = new THREE.Matrix4(), _gt = V3();
/* a thrown blade in a giant (b.giant: the rules seat it in the giant's boxes each tick) is drawn on the figure: where it went in, kept in the figure's body frame from the first frame it is seen there,
   so it rides the walk, the limp, the knees and the fall as the figure plays them (the rules lay a dead giant's boxes down at once; the figure topples over seconds). Into _v (where its tip is) and _dir.
   False: draw it where the rules have it (no figure, a figure not drawn, or a giant still toppling when the blade first went in) */
function inGiant(b) {
  const F = giantFigs && giantFigs[b.giant]; if (!F || !F.root.visible || F.g !== (b.gw || F.g)) return false;
  F.body.updateWorldMatrix(true, false);
  if (!b.gl) { if (F.g.down && F.fall < 0.97) return false; _gi.copy(F.body.matrixWorld).invert(); b.gw = F.g; b.gl = [b.pos.clone().applyMatrix4(_gi), b.pos.clone().add(b.dir).applyMatrix4(_gi)]; } // (once a blade: its tip and a point along it, in the body's frame)
  _v.copy(b.gl[0]).applyMatrix4(F.body.matrixWorld); _gt.copy(b.gl[1]).applyMatrix4(F.body.matrixWorld); _dir.subVectors(_gt, _v); if (_dir.lengthSq() < 1e-9) return false; _dir.normalize(); return true;
}
export function renderBlades(world, dt) {
  const now = performance.now(), el = 0.6; let n = 0; // a thrown knife: el, its length from the pommel to the point, which it tumbles round the middle of
  for (const b of bladesToDraw(world.blades, MAX_BLADES, _drawList)) { // (live ones first: a cap full of stuck blades never hides a thrown one, bladelist.js)
    const gb = b.giant != null && b.state === 'stuck' && inGiant(b); // (in a giant: _v and _dir from its figure)
    if (!gb) { _dir.copy(b.state === 'stuck' || b.state === 'in' ? b.dir : b.state === 'loose' || b.state === 'rope' ? _ax.set(0.3, 1, 0.2) : b.vel); /* on a rope it hangs, turning a little */ if (_dir.lengthSq() < 1e-6) _dir.set(0, 0, 1); _dir.normalize(); }
    _bq.setFromUnitVectors(Y_AXIS, _dir);
    if (gb) _v.addScaledVector(_dir, -0.3); // the tip a little deeper in its flesh
    else if (b.state !== 'stuck' && b.state !== 'in') { _ax.set(1, 0, 0); _tq.setFromAxisAngle(_ax, (now - (b.seen || (b.seen = now))) / 1000 * (b.state === 'fly' ? 26 : b.state === 'rope' ? 3.5 : 2)); _bq.multiply(_tq); _v.copy(b.pos); }
    else _v.copy(b.pos).addScaledVector(_dir, b.state === 'in' ? -0.2 : -el / 2); // the point is in the wall, or a little into the suit
    // the sword the hand holds, its point where a thrown one's always was
    _flyH.copy(_v).addScaledVector(_dir, el / 2 - KNIFE_REACH); knifeAtQ(flyKnife, n, _flyH, _flyQ.copy(_bq).multiply(_kfR), KNIFE_REACH, 1);
    if (b.state === 'fly' && Math.random() < dt * 40) emit(b.pos, V3(), ICE, 0.18, 0.35, 1, 0.3); // a frost trail
    else if ((b.state === 'stuck' || b.state === 'rope' || b.state === 'loose') && Math.random() < dt * 1.5) emit(_v, V3(), ICE, 0.12, 0.8, 1, 0.15);
    n++;
  }
  for (const m of flyKnife) { m.count = n; m.instanceMatrix.needsUpdate = true; }
}
/* Freeze grenades in the air (world.grenades, a real world's and a mirror's alike): a small pale body, and a lamp that blinks faster as the fuse runs down (scope.js fuseBlink, off the fuse the rules count).
   The burst: a shell of ice light that grows to the rules' reach and fades, drawn from both sides so a suit inside it sees it too */
const MAX_NADES = 24, MAX_BURSTS = 12, BURST_GROW = 0.16, BURST_LIFE = 0.75;
const nadeBody = instanced(new THREE.MeshStandardMaterial({ color: 0xb4c0c6, roughness: 0.4, metalness: 0.5, emissive: 0x2a343a }), MAX_NADES, new THREE.IcosahedronGeometry(1, 1));
const nadeLamp = instanced(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.8, 1.2), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), MAX_NADES, new THREE.IcosahedronGeometry(1, 1));
const burstShell = instanced(new THREE.MeshBasicMaterial({ ...ONE_PASS, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), MAX_BURSTS, new THREE.IcosahedronGeometry(1, 4));
const bursts = [], BURST_ICE = new THREE.Color(0.32, 0.75, 1.0), BURST_INK = new THREE.Color(0.3, 0.66, 0.9), BURST_INK_EDGE = new THREE.Color(0.04, 0.3, 0.5), NADE_LAMP_LIT = new THREE.Color(0.25, 0.8, 1.2), NADE_LAMP_INK = new THREE.Color(0, 0.42, 0.8), _bc = new THREE.Color(), _nq = new THREE.Quaternion();
export function addBurst(at, r) { if (bursts.length >= MAX_BURSTS) bursts.shift(); bursts.push({ at: at.clone(), r, t: 0 }); fx.blast(at, r, ICE); }
const WHITE_ICE = new THREE.Color(2.2, 2.6, 2.8);
const nadeHeld = instanced(nadeBody.material, MAX_SOLDIERS, nadeBody.geometry); let nadeReal = false; const _ntq = new THREE.Quaternion(), _nax = V3(0.6, 0.3, 0.74).normalize();
const MAX_MINES = 48, MINE_UP = new THREE.Vector3(0, 1, 0), _mineQ = new THREE.Quaternion(), _mineC = new THREE.Color();
let mineReal = false; // the kit's mine on its legs is here (startGuns); until then, a puck
const mineBody = instanced(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.6 }), MAX_MINES, new THREE.CylinderGeometry(1, 1, 1, 18));
const mineLamp = instanced(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }), MAX_MINES, new THREE.IcosahedronGeometry(1, 1));
const NADE_JOIN = 0.24, nadeFrom = new Map(), _nadeAt = V3();
export function renderGrenades(world, dt) {
  let n = 0;
  if (world.grenades) for (const g of world.grenades) { if (n >= MAX_NADES) break;
    // the rules start it at the eye; it is drawn out of the hand that threw it and joins its own way within NADE_JOIN s, small as in the hand at first
    const age = GRENADE.fuse - g.fuse, u = clamp(age / NADE_JOIN, 0, 1), at = _nadeAt.copy(g.pos), by = world.soldiers[g.owner];
    if (u < 1 && by) { let f = nadeFrom.get(g.id); if (!f) { if (nadeFrom.size > 40) nadeFrom.clear(); f = V3(); const A = by.anim, eye = camera.position.distanceToSquared(g.pos) < 1.2; if (eye) f.set(0.2 * mainHand(by), -0.17, -0.55).applyQuaternion(camera.quaternion).add(camera.position); else if (A && A.hand && A.hand[1]) f.copy(A.hand[by.rig ? by.rig.gh : 1]); else f.copy(g.pos); nadeFrom.set(g.id, f.sub(g.pos)); } at.addScaledVector(f, (1 - u) * (1 - u)); }
    const on = fuseBlink(g.fuse, GRENADE.fuse), near = 0.5 + 0.5 * u; _s.setScalar(GRENADE.size * near); _m4.compose(at, nadeReal && g.vel && g.vel.lengthSq() > 0.2 ? _ntq.setFromAxisAngle(_nax, performance.now() / 130 + n) : _nq, _s); nadeBody.setMatrixAt(n, _m4); // (it tumbles as it flies)
    _s.setScalar(GRENADE.size * u * (on ? Math.min(1.7, 0.75 + 0.09 * camera.position.distanceTo(g.pos)) : 0.5)); /* (its light: wide enough to be seen across the room, and beside you no wider than the thing itself) */ _m4.compose(at, _nq, _s); nadeLamp.setMatrixAt(n, _m4);
    if (dt > 0 && u >= 1 && Math.random() < dt * 30) emit(g.pos, V3(), ICE, 0.14, 0.3, 1, 0.2);
    n++; }
  nadeHeld.geometry = nadeBody.geometry; nadeHeld.material = nadeBody.material; nadeHeld.count = nadesHeld; nadeHeld.instanceMatrix.needsUpdate = true; // (the ones in hands: figNade)
  nadeBody.count = nadeLamp.count = n; nadeBody.instanceMatrix.needsUpdate = nadeLamp.instanceMatrix.needsUpdate = true;
  // the mines laid (world.mines, a mirror's too): a flat puck pressed onto its surface, its face along the normal, in its layer's army colour, and a lamp on top that blinks once a second when armed
  let k = 0;
  if (world.mines) for (const m of world.mines) { if (k >= MAX_MINES) break;
    const o = world.soldiers[m.owner], col = o ? colorOf(o.army) : _bc.setRGB(0.6, 0.6, 0.6); _mineQ.setFromUnitVectors(MINE_UP, m.n);
    if (mineReal) { _v.copy(m.pos); _s.setScalar(MINE.size); } else { _v.copy(m.pos).addScaledVector(m.n, -MINE.size * 0.8); _s.set(MINE.size, MINE.size * 0.4, MINE.size); }
    _m4.compose(_v, _mineQ, _s); mineBody.setMatrixAt(k, _m4); mineBody.setColorAt(k, mineReal ? _mineC.setRGB(1, 1, 1).lerp(col, 0.35) : _mineC.copy(col).multiplyScalar(0.55));
    const live = mineArmed(world, m), on = live && (world.time - m.t) % 1 < 0.16;
    _v.copy(m.pos).addScaledVector(m.n, MINE.size * (mineReal ? 1 : -0.6)); _s.setScalar(MINE.size * (on ? 0.4 : 0.18)); _m4.compose(_v, _mineQ, _s); mineLamp.setMatrixAt(k, _m4);
    mineLamp.setColorAt(k, ink ? _mineC.copy(col).multiplyScalar(on ? 0.9 : 0.5) : _mineC.copy(col).multiplyScalar(on ? 3 : live ? 0.35 : 0.8));
    k++; }
  mineBody.count = mineLamp.count = k; for (const m of [mineBody, mineLamp]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  for (let i = bursts.length - 1; i >= 0; i--) { bursts[i].t += dt; if (bursts[i].t > BURST_LIFE) bursts.splice(i, 1); }
  bursts.forEach((b, i) => { const grow = Math.min(1, b.t / BURST_GROW), fade = 1 - Math.max(0, (b.t - BURST_GROW) / (BURST_LIFE - BURST_GROW));
    _s.setScalar(Math.max(0.05, b.r * (1 - (1 - grow) * (1 - grow)))); _m4.compose(b.at, _nq, _s); burstShell.setMatrixAt(i, _m4);
    // in a dark room the light is added, and a burst fades by its colour; in a pale one (setInk) it is laid over the room in ink blue, and fades by the material, the newest burst's
    if (ink) { burstShell.setColorAt(i, BURST_INK); if (i === bursts.length - 1) { burstShell.material.opacity = 0.34 * fade; } }
    else { burstShell.setColorAt(i, _bc.copy(BURST_ICE).multiplyScalar(0.14 * fade)); } });
  burstShell.count = bursts.length;
  for (const m of [burstShell]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
/* Weapons loose in a weightless room (world.loose: the rules' loose.js in a real world, the snapshot's `loose` dead-reckoned by advanceMirror in a mirror): each drawn as the very model the
   hand holds in first person (the flash gun, the M24, the ice blade, a grenade), at the hand's size, turning slowly over on an axis of its own, with a faint gold glow round it and a glint
   now and then, no more than a blade stuck in a wall shows. Gold is the free hand's colour (the grab ring). Models come out of a pool per kind, made the first
   time that many are needed and reused after: nothing is allocated in a frame.
   A weapon taken (the events `pickup` with a weapon, and `loot`: addTake) flies from where it was to the taker's hand in TAKE.t seconds, turning fast, and is gone there */
export const TAKE = { t: 0.28, max: 8 };
const LOOSE_DRAW = 32, LOOSE_SCALE = 0.75, LOOSE_GLOW = new THREE.Color(0.17, 0.14, 0.07), LOOSE_GLOW_HOT = new THREE.Color(2.2, 1.8, 0.9), looseKinds = ['gun', 'blade', 'm24', 'grenade', 'pistol', 'gunmag', 'm24mag'];
const loosePool = { gun: [], blade: [], m24: [], grenade: [], pistol: [], gunmag: [], m24mag: [] }, looseUsed = { gun: 0, blade: 0, m24: 0, grenade: 0, pistol: 0, gunmag: 0, m24mag: 0 };
function looseModel(kind) {
  let g;
  if (kind === 'gun' || kind === 'm24') { g = (kind === 'gun' ? vmFlash : vmRifle).clone(); g.visible = true; for (const c of [...g.children]) if (c.name === 'count') g.remove(c); else if (c.name === 'mag') g.remove(c); const m = makeMag(kind); seatMag(m, kind); g.add(m); } // (a magazine of its own, full or not as yours is not its business; no counter, which is yours)
  else if (kind === 'pistol') { g = vmPistol.clone(); g.visible = true; }
  else if (kind === 'gunmag' || kind === 'm24mag') { const m = makeMag(kind.slice(0, 3)); g = new THREE.Group(); g.add(m); g.userData.mag = m; }
  else if (kind === 'grenade') { g = new THREE.Group(); const b = vmNadeOne.clone(); b.visible = true; b.position.set(0, 0, 0); g.add(b); }
  else { g = new THREE.Group(); knifeLength(vmSword(g), KNIFE_U); } // the sword the hand holds, its middle at the model's middle
  const box = new THREE.Box3().setFromObject(g), mid = box.getCenter(V3()); for (const c of g.children) c.position.sub(mid); // (turned about its own middle)
  g.scale.setScalar(LOOSE_SCALE); g.visible = false; scene.add(g); return g;
}
const looseTake = kind => { const P = loosePool[kind]; if (!P) return null; const i = looseUsed[kind]++; return P[i] || (P[i] = looseModel(kind)); };
// the glows: one point each, in the particles' own material (a soft disc added to the room; laid over a white room in ink)
const lgPos = new Float32Array(LOOSE_DRAW * 3), lgCol = new Float32Array(LOOSE_DRAW * 3), lgSize = new Float32Array(LOOSE_DRAW), lgLife = new Float32Array(LOOSE_DRAW), lgGeo = new THREE.BufferGeometry();
lgGeo.setAttribute('position', new THREE.BufferAttribute(lgPos, 3)); lgGeo.setAttribute('aColor', new THREE.BufferAttribute(lgCol, 3)); lgGeo.setAttribute('aSize', new THREE.BufferAttribute(lgSize, 1)); lgGeo.setAttribute('aLife', new THREE.BufferAttribute(lgLife, 1));
const LG_ATTRS = ['position', 'aColor', 'aSize', 'aLife'], looseGlow = new THREE.Points(lgGeo, pMat); looseGlow.frustumCulled = false; scene.add(looseGlow);
const takes = Array.from({ length: TAKE.max }, () => ({ on: false, kind: null, from: V3(), t: 0, who: null, mine: false })), _lwA = V3(), _lwT = V3(), _lwC = V3(), _lw0 = V3(), _lwQ = new THREE.Quaternion();
// a weapon taken: kind, where it was (the event's `at`, an array), who took it (a soldier), mine: yours, seen from your own eye (it flies to the gun hand under the view)
export function addTake(kind, at, who, mine, n = 0) {
  if (!loosePool[kind]) return; let k = takes.find(x => !x.on); if (!k) k = takes.reduce((a, b) => (a.t > b.t ? a : b));
  k.on = true; k.kind = kind; k.n = n; k.from.fromArray(at); k.t = 0; k.who = who; k.mine = !!mine;
  emit(k.from, _lw0, LOOSE_GLOW_HOT, mine ? 0.22 : 0.4, 0.25, mine ? 8 : 14, mine ? 1.2 : 2.2);
}
// its tumble: an axis and a rate from its id, the same on every client
function tumble(id, t, out) { const a = id * 2.399963; _lwA.set(Math.sin(a), Math.cos(a * 1.7) * 0.8, Math.sin(a * 0.61 + 1)).normalize(); return out.setFromAxisAngle(_lwA, t * (0.5 + (id % 5) * 0.12) + id); }
/* a magazine let go (the event magout with drop): from the weapon it left, where it is drawn, it goes over in MAGF.t seconds to where the rules have it (world.mags). An empty one the rules know nothing of:
   it is a husk, drawn here alone, that drifts off for MAGF.life seconds and is gone */
const MAGF = { t: 0.7, life: 9 }, magFly = new Map(), husks = Array.from({ length: 24 }, () => ({ on: false, kind: 'gun', p: V3(), v: V3(), q: new THREE.Quaternion(), t: 0, id: 0 })); let huskN = 0;
const _mfp = V3(), _mfq = new THREE.Quaternion(), _mfn = V3();
export function magLeft(s, kind, n, l, mine) {
  if (l < 0) return; if (!(mine && myMagAt(kind, _mfp, _mfq))) { _mfq.copy(s.rq || s.q); const A = s.anim; if (A && A.handF >= drawFrame - 2) _mfp.copy(A.hand[s.rig ? s.rig.gh : 1]).add(_mfn.set(0, -0.06, 0.2).applyQuaternion(_mfq)); else _mfp.copy(s.rpos || s.pos).add(_mfn.set(0, 0.2, 0.5).applyQuaternion(_mfq)); }
  if (l > 0) { magFly.set(l, { p: _mfp.clone(), q: _mfq.clone(), v: magThrow(s, V3()).add(s.vel), t: performance.now() }); return; }
  const h = husks[huskN % husks.length]; h.on = true; h.kind = kind; h.p.copy(_mfp); h.q.copy(_mfq); magThrow(s, h.v).add(s.vel); h.t = 0; h.id = ++huskN;
}
// the models are here: they take the boxes' place in your hands, on the other soldiers, loose in the room and as magazines. What was drawn of boxes stays if they cannot be had
let vmBoltZ = 0.14; // where the M24's bolt rests: on the model it is further forward
const farGuns = { gun: null, m24: null, pistol: null }, farN = { gun: 0, m24: 0, pistol: 0 };
/* Loaded once the title's battle is on the screen (startGuns, from main.js), or when play begins if it never is: building their reflections draws some thirty times into the renderer, and done as the page
   loads it came before the menu was painted (e2e-flow's showreel check) */
let gunsAsked = false; export function startGuns() { if (gunsAsked) return; gunsAsked = true; loadGrenade().then(g => { const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35, emissive: 0x10161a });
    { const m = vmNadeOne, r = 0.2; for (const c of m.children) c.visible = c === vmNadeLamp; m.add(new THREE.Mesh(g.clone().scale(r / 0.2 * 0.9, r / 0.2 * 0.9, r / 0.2 * 0.9), mat)); } vmNadeLamp.position.set(0, 0.075, 0.035); vmNadeLamp.scale.setScalar(0.5);
    nadeBody.geometry = g.clone().scale(9, 9, 9); nadeBody.material = mat; nadeReal = true; }, () => {});
  loadMine().then(g => { mineBody.geometry = g.clone().scale(2.45, 2.45, 2.45); mineBody.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3, emissive: 0x10161a }); mineReal = true; }, () => {}); // (2.45: as tall as the rules' mine is wide)
  loadGuns(renderer).then(G => {
  GUNS = G; for (const [kind, parent] of [['gun', vmFlash], ['m24', vmRifle], ['pistol', vmPistol]]) {
    for (const c of parent.children) if (c.name !== 'mag' && c.name !== 'count' && c !== vmLamp && c !== vmBolt) c.visible = false;
    const m = new THREE.Mesh(G[kind].gun, G[kind].mat); m.name = 'model'; parent.add(m);
    const far = G[kind].far.clone().rotateY(Math.PI); farGuns[kind] = instanced(G[kind].mat, MAX_SOLDIERS, far); }
  vmBoltZ = 0.0; vmBolt.position.set(0.004, 0.022, vmBoltZ); vmBolt.scale.setScalar(0.75); vmLamp.scale.setScalar(0.5); vmLamp.position.set(0, 0.049, -0.572);
  for (const g of magsMade) { if (!G[g.userData.kind].mag) continue; for (const b of g.userData.boxes) g.remove(b); g.add(new THREE.Mesh(G[g.userData.kind].mag, G[g.userData.kind].mat)); }
  for (const k of looseKinds) { for (const g of loosePool[k]) scene.remove(g); loosePool[k].length = 0; }
}).catch(e => dlog('guns', { error: String(e) })); }
const magShown = (kind, n) => { const g = looseTake(kind === 'm24' ? 'm24mag' : 'gunmag'); fillMag(g.userData.mag, kind === 'm24' ? 'm24' : 'gun', n); // (a handgun's magazine, loose: the flash gun's shape)
  g.visible = true; return g; };
// its turning over starts from the way it left the weapon
function magTurn(g, id, t, q) { tumble(id, t, _mfq); tumble(id, 0, g.quaternion).invert(); g.quaternion.premultiply(_mfq).multiply(q); }
export function renderLoose(world, dt) {
  for (const k of looseKinds) looseUsed[k] = 0;
  const t = performance.now() / 1000; camera.getWorldPosition(_lwC); let n = 0;
  if (world.loose) for (const l of world.loose) { if (n >= LOOSE_DRAW) break; const g = looseTake(l.kind); if (!g) continue;
    g.position.copy(l.pos); tumble(l.id, t, g.quaternion); g.scale.setScalar(LOOSE_SCALE); g.visible = true;
    const d = _lwC.distanceTo(l.pos), pulse = 0.85 + 0.15 * Math.sin(t * 3 + l.id); if (dt > 0 && Math.random() < dt * 1.5) emit(l.pos, _lw0, ICE, 0.12, 0.8, 1, 0.15); // (a glint now and then, as a blade stuck in a wall has)
    lgPos[n * 3] = l.pos.x; lgPos[n * 3 + 1] = l.pos.y; lgPos[n * 3 + 2] = l.pos.z; lgCol[n * 3] = LOOSE_GLOW.r * pulse; lgCol[n * 3 + 1] = LOOSE_GLOW.g * pulse; lgCol[n * 3 + 2] = LOOSE_GLOW.b * pulse;
    lgSize[n] = Math.min(Math.max(l.kind === 'm24' ? 0.8 : 0.5, d * 0.035), d * 0.2); lgLife[n] = 1; n++; } // (a faint glow, enough to find one by)
  const now = performance.now(); if (!world.mags || !world.mags.length) magFly.clear(); else for (const l of world.mags) { if (n >= LOOSE_DRAW) break; const g = magShown(l.kind, l.n), F = magFly.get(l.id), a = F ? (now - F.t) / 1000 : 1e9, u = F ? clamp(a / MAGF.t, 0, 1) : 1, e = u * u * (3 - 2 * u);
    if (e < 1) g.position.copy(F.p).addScaledVector(F.v, a).lerp(l.pos, e); else g.position.copy(l.pos); magTurn(g, l.id, F ? a : t, F ? F.q : tumble(l.id, 0, _lwQ)); g.scale.setScalar(0.75 + 0.35 * e);
    const d = _lwC.distanceTo(l.pos), pulse = (0.85 + 0.15 * Math.sin(t * 3 + l.id)) * e * clamp(d - 0.6, 0, 1);
    lgPos[n * 3] = g.position.x; lgPos[n * 3 + 1] = g.position.y; lgPos[n * 3 + 2] = g.position.z; lgCol[n * 3] = LOOSE_GLOW.r * pulse; lgCol[n * 3 + 1] = LOOSE_GLOW.g * pulse; lgCol[n * 3 + 2] = LOOSE_GLOW.b * pulse; lgSize[n] = Math.min(Math.max(0.35, d * 0.03), d * 0.2); lgLife[n] = 1; n++; }
  if (magFly.size > 64) for (const [id, F] of magFly) if (now - F.t > 6e4) magFly.delete(id);
  for (const h of husks) { if (!h.on) continue; h.t += dt; if (h.t > MAGF.life) { h.on = false; continue; } h.p.addScaledVector(h.v, dt);
    const near = nearestSurface(h.p, _mfn, 0); if (near.d < 0.08) { const vn = h.v.dot(_mfn); if (vn < 0) h.v.addScaledVector(_mfn, -1.5 * vn); h.p.addScaledVector(_mfn, 0.08 - near.d); }
    const g = magShown(h.kind, 0); g.position.copy(h.p); magTurn(g, h.id, h.t, h.q); g.scale.setScalar(0.75 * Math.min(1, (MAGF.life - h.t) * 2)); }
  for (const k of takes) { if (!k.on) continue; k.t += dt; const u = k.t / TAKE.t; if (u >= 1 || (!k.mine && !k.who)) { k.on = false; continue; }
    if (k.mine) camera.localToWorld(_lwT.set(0.24 * (k.who ? mainHand(k.who) : 1), -0.22, -0.5)); else _lwT.copy(k.who.rpos || k.who.pos).addScaledVector(k.who.up, 0.3);
    const e = u * u * (3 - 2 * u), g = looseTake(k.kind); if (g.userData.mag) fillMag(g.userData.mag, k.kind.slice(0, 3), k.n); g.position.copy(k.from).lerp(_lwT, e); tumble(7, t * 6, g.quaternion); g.scale.setScalar(LOOSE_SCALE * (1 - 0.45 * e)); g.visible = true;
    if (dt > 0 && u < 0.5 && Math.random() < dt * 60) emit(g.position, _lw0, LOOSE_GLOW_HOT, 0.1, 0.15, 1, 0.3); } // (a short trail, none by the eye)
  for (const k of looseKinds) for (let i = looseUsed[k]; i < loosePool[k].length; i++) loosePool[k][i].visible = false;
  lgGeo.setDrawRange(0, n); looseGlow.visible = n > 0 && !pMat.uniforms.uInk.value; // (in a white room a glow would be a dark smudge, and a weapon stands out there by itself)
  if (n) for (const a of LG_ATTRS) lgGeo.attributes[a].needsUpdate = true;
}
/* ropes (ropelook.js has how one moves): a twisted cord of real thickness (ROPE_LOOK.r, metres), pale with a strand of its side's colour and a dark rim, from the fist that holds it to what it holds, every bend of the rules between,
   a tail under the fist, and the ones just let go. All of them are one mesh and one draw: strips that turn to the eye in the shader, never thinner on the screen than px pixels, so one is read across a street.
   Points are simulated for the ropes within far metres of the eye; the others are straight. A body's side is its own: looking along +Z, the right hand is at -X */
const ROPE_LOOK = { r: 0.0115, px: 1.0, rim: 1.9, far: 60, tail: 26 }, ROPE_PTS = 6000, ropeA = {};
const ropeGeo = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['aDir', 3], ['aAt', 3], ['aCol', 3]]) ropeGeo.setAttribute(k, ropeA[k] = new THREE.BufferAttribute(new Float32Array(ROPE_PTS * 2 * n), n).setUsage(THREE.DynamicDrawUsage));
{ const idx = new Uint16Array((ROPE_PTS - 1) * 6); for (let i = 0; i < ROPE_PTS - 1; i++) { const k = i * 2; idx.set([k, k + 1, k + 2, k + 2, k + 1, k + 3], i * 6); } ropeGeo.setIndex(new THREE.BufferAttribute(idx, 1)); ropeGeo.setDrawRange(0, 0); }
const ropeMat = new THREE.ShaderMaterial({ ...ONE_PASS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uPx: { value: 0.002 }, uLook: { value: new THREE.Vector3(ROPE_LOOK.r, ROPE_LOOK.px, ROPE_LOOK.rim) } }]),
  vertexShader: `attribute vec3 aDir, aAt, aCol; uniform float uPx; uniform vec3 uLook; varying vec3 vCol, vSide, vEye; varying vec4 vAt;
    #include <fog_pars_vertex>
    void main(){
      vec3 c = position - cameraPosition, sd = cross(aDir, c); float l = length(sd); sd = l > 1e-6 ? sd / l : vec3(1., 0., 0.);
      float px = uPx * max(.05, -(viewMatrix * vec4(position, 1.)).z), th = aAt.z * smoothstep(.16, .42, length(c)), core = max(uLook.x, uLook.y * px) * th, half_ = core + max(uLook.x * .2, uLook.z * px) * th; // (right by the eye it is not drawn: a rope that passes the face would be a slab across the view)
      vCol = aCol; vSide = sd; vEye = normalize(cross(sd, aDir)); if (dot(vEye, c) > 0.) vEye = -vEye; vAt = vec4(aAt.x, aAt.y, core / max(half_, 1e-6), core / px);
      vec4 mvPosition = viewMatrix * vec4(position + sd * half_ * aAt.x, 1.); gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `varying vec3 vCol, vSide, vEye; varying vec4 vAt;
    #include <fog_pars_fragment>
    void main(){
      float a = abs(vAt.x), w = fwidth(vAt.x), x = clamp(vAt.x / vAt.z, -1., 1.), m = 1. - smoothstep(vAt.z - w * .3, vAt.z + w * .3, a);
      vec3 n = vSide * x + vEye * sqrt(max(0., 1. - x * x)); float lit = .58 + .42 * clamp(dot(n, vec3(.36, .87, .33)) * .75 + .35, 0., 1.);
      float s = vAt.y * 30. + asin(x) * .42, f = fract(s), near = smoothstep(2.2, 5., vAt.w), groove = mix(1., .45 + .55 * smoothstep(0., .24, min(f, 1. - f)), near);
      float strand = mix(.24, step(mod(floor(s), 3.), .5) * .62, near);
      vec3 col = mix(vCol * .2 + vec3(.004, .006, .008), mix(vec3(.76, .74, .69), vCol, strand) * lit * groove, m); // (the dark rim is its side's colour: at a glance, whose rope it is)
      gl_FragColor = vec4(col, 1. - smoothstep(1. - w * .7, 1., a));
      #include <fog_fragment>
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
const ropeMesh = new THREE.Mesh(ropeGeo, ropeMat); ropeMesh.frustumCulled = false; ropeMesh.visible = false; scene.add(ropeMesh);
const _la = V3(), _cw = V3(), _ha = [0, 0, 0], _en = [0, 0, 0], _td = [0, 0, 0], _rs = new THREE.Vector2(), _rc = [0, 0, 0], _tp = new Float64Array(18), _bend = [0, 0, 0], NO_WRAPS = [], ropeSlots = new Map(), ropeLoose = [], ropeSpare = []; let ropeN = 0, ropeWorld = null, ropeFrame = 0;
// the way from a body to where its rope goes (between the two of them, with two), unit, into out
const _hw = V3(), _hw2 = V3(), ropeEnd = l => l.body ? l.body.rpos || l.body.pos : l.wraps && l.wraps.length ? l.wraps[l.wraps.length - 1].at : l.at;
function ropeWay(s, out) { const p = s.rpos || s.pos; out.set(0, 0, 0); if (s.line) out.add(_hw2.subVectors(ropeEnd(s.line), p).normalize()); if (s.line2) out.add(_hw2.subVectors(ropeEnd(s.line2), p).normalize()); if (out.lengthSq() < 1e-4) out.copy(s.up); return out.normalize(); }
// one point of a strip: where, the way the rope runs there, metres along it, its thickness (0: the strip is not there, which is how one ends and the next begins)
function ropePoint(x, y, z, dx, dy, dz, v, thick) {
  if (ropeN >= ROPE_PTS) return; const P = ropeA.position.array, D = ropeA.aDir.array, A = ropeA.aAt.array, C = ropeA.aCol.array;
  for (let k = 0, o = ropeN * 6; k < 2; k++, o += 3) { P[o] = x; P[o + 1] = y; P[o + 2] = z; D[o] = dx; D[o + 1] = dy; D[o + 2] = dz; A[o] = k ? 1 : -1; A[o + 1] = v; A[o + 2] = thick; C[o] = _rc[0]; C[o + 1] = _rc[1]; C[o + 2] = _rc[2]; } ropeN++;
}
// a strip through n points of a flat array; sub: how many pieces each stretch is rounded into (1: straight). v0: metres along the rope at its start. more: points after them, straight from one to the next
function ropeStrip(p, n, sub, v0, thick, past = null) {
  let v = v0, lx = 0, ly = 0, lz = 0, dx = 0, dy = 1, dz = 0, first = true;
  const put = (x, y, z, last) => { if (first) { lx = x; ly = y; lz = z; first = false; return; } const ex = x - lx, ey = y - ly, ez = z - lz, m = Math.hypot(ex, ey, ez); if (m > 1e-5) { dx = ex / m; dy = ey / m; dz = ez / m; } if (v === v0) ropePoint(lx, ly, lz, dx, dy, dz, v, 0); ropePoint(lx, ly, lz, dx, dy, dz, v, thick); v += Math.max(m, 1e-6); lx = x; ly = y; lz = z; if (last) { ropePoint(x, y, z, dx, dy, dz, v, thick); ropePoint(x, y, z, dx, dy, dz, v, 0); } };
  const more = past ? past.length : 0;
  for (let i = 0; i < n; i++) { const o = i * 3; if (!i) { put(p[0], p[1], p[2], false); continue; } const a = i > 1 ? o - 6 : o - 3, b = o - 3, d = i < n - 1 ? o + 3 : o;
    for (let j = 1; j <= sub; j++) { const t = j / sub, t2 = t * t, t3 = t2 * t, w0 = -0.5 * t3 + t2 - 0.5 * t, w1 = 1.5 * t3 - 2.5 * t2 + 1, w2 = -1.5 * t3 + 2 * t2 + 0.5 * t, w3 = 0.5 * t3 - 0.5 * t2; put(w0 * p[a] + w1 * p[b] + w2 * p[o] + w3 * p[d], w0 * p[a + 1] + w1 * p[b + 1] + w2 * p[o + 1] + w3 * p[d + 1], w0 * p[a + 2] + w1 * p[b + 2] + w2 * p[o + 2] + w3 * p[d + 2], !more && i === n - 1 && j === sub); } }
  for (let i = 0; i < more; i++) { const q = past[i]; put(q[0], q[1], q[2], i === more - 1); } // (the straight runs past the nearest bend, to what it holds)
}
const ropeColour = s => { const c = colorOf(s.army); _rc[0] = c.r; _rc[1] = c.g; _rc[2] = c.b; };
// a rope made fast to a wrist: two and a half turns of it round the arm at c, along ax, the last of them on the side the rope goes to (to), where it leaves. Into _coil, and that place into out
const COIL = { n: 26, turns: 2.5, r: 0.056, wide: 0.06 }, _coil = new Float64Array(COIL.n * 3), _co = V3(), _cs = V3();
function ropeCoil(c, ax, to, out) {
  _co.subVectors(to, c).normalize(); _co.addScaledVector(ax, -_co.dot(ax)); if (_co.lengthSq() < 1e-3) _co.set(ax.y, ax.z, ax.x).addScaledVector(ax, -(ax.y * ax.x + ax.z * ax.y + ax.x * ax.z)); _co.normalize(); _cs.crossVectors(ax, _co);
  for (let i = 0; i < COIL.n; i++) { const u = i / (COIL.n - 1), a = Math.PI * 2 * COIL.turns * (1 - u); out.copy(c).addScaledVector(ax, (u - 0.5) * COIL.wide).addScaledVector(_co, Math.cos(a) * COIL.r).addScaledVector(_cs, Math.sin(a) * COIL.r).toArray(_coil, i * 3); } }
// where the hand is that holds rope l, this frame. 2: round a wrist (its coil is in _coil). 1: a fist drawn round it (it has a tail), 0: a hand or a launcher, no tail
function ropeHand(s, l, own, out) {
  const arm = l.side > 0 ? 0 : 1, A = s.anim; if (s === own) { const f = vmRopeFrom(l, out); if (f >= 0) return f; (pilotOn ? out.set(l.side * 0.24, -0.52, -0.38) : out.set(l.side * 0.3, -0.3, -0.5)).applyQuaternion(camera.quaternion).add(_cw); return 0; } // a pilot's own rope leaves from the hip, low in the view
  if (pilotOn && A && A.hipF === drawFrame) { out.copy(A.hip[arm]); return 0; } // from the launcher on that hip, as drawn this frame
  if (A && A.ropeAt && A.handF === drawFrame) { const { arm: k, fist } = ropeSeat(l, l === s.line ? s.line2 : s.line, s.rig && s.rig.free || 0, _seat); if (fist) { out.copy(A.ropeAt[k]); return 1; } // through the fist, as drawn this frame
    ropeCoil(A.cuffAt[k], A.cuffAx[k], ropeEnd(l), out); return 2; }
  out.set(-l.side * ARM.shoulder, ARM.shoulderY, 0.02).applyQuaternion(s.rq || s.q).add(s.rpos || s.pos); return 0;
}
function heldRope(s, l, own, dt, g) {
  const seat = ropeHand(s, l, own, _la), tail = seat === 1, end = ropeEnd(l), near = s === own || _la.distanceToSquared(_cw) < ROPE_LOOK.far * ROPE_LOOK.far; _la.toArray(_ha); _ha.length = 3; end.toArray(_en); ropeColour(s); if (seat === 2 && near) ropeStrip(_coil, COIL.n, 1, -3, 1);
  const key = s.id * 2 + (l.side > 0 ? 1 : 0); let S = ropeSlots.get(key); if (!S) ropeSlots.set(key, S = { r: ropeSpare.pop() || newRope(), tail: newTail(), on: false, near: false, seen: 0, at: V3(), body: null, vel: V3(), path: [], len: 0, s, eye: false });
  if (S.on && (S.body !== l.body || (!l.body && S.at.distanceToSquared(l.at) > 2.25))) dropRope(S, g); // (that hand has thrown another)
  const fresh = !S.on; S.on = true; S.seen = ropeFrame; S.body = l.body; S.at.copy(l.at); S.vel.copy(s.vel); S.s = s; S.arm = tail && s !== own && !pilotOn ? _seat.arm : -1; const d = _la.distanceTo(end);
  let spare = 0; if (!g || !l.body) { if (l.pred === undefined) spare = Math.max(0, l.r - (s.rpos || s.pos).distanceTo(end)); else if (!g) { S.len = fresh ? d : Math.max(d, S.len - 14 * dt); spare = S.len - d; } } // (a mirror is not told the rope's length: it is taken in as the reel would)
  // its way: the hand, its bends, what it holds. The bend nearest the hand is found again from the hand, for the rules find it from the middle of the body (ropelook.js handBends)
  const ws = !l.body && l.wraps || NO_WRAPS, past = []; let m = ws.length, bends = null; if (near && g && !l.body) { bends = handBends(_ha, m > 1 ? ws[m - 2].at.toArray(_bend) : l.at.toArray(_bend), ropeWorld.stars); if (bends) m = Math.max(0, m - 1); }
  if (bends) for (const p of bends) past.push(p); for (let i = m - 1; i >= 0; i--) past.push(ws[i].at.toArray()); past.push(l.body ? _en.slice(0, 3) : l.at.toArray()); const to = past.shift(); S.path.length = 0; if (near) S.path.push(_ha.slice(0, 3), to, ...past);
  if (!near) { S.near = false; _tp.set(_ha, 0); _tp.set(to, 3); ropeStrip(_tp, 2, 1, 0, 1, past); return; }
  if (S.eye !== (s === own)) { S.eye = s === own; S.tail.on = false; if (!fresh) startRope(S.r, _ha, to, false); }
  if (fresh || !S.near) startRope(S.r, _ha, to, fresh && !(l.t > 0.25)); else stepRope(S.r, dt, _ha, to, spare, g, past); S.near = true;
  ropeStrip(S.r.p, ROPE.n, S.eye ? 5 : S.r.mode === 'throw' || S.r.bowed ? 3 : 1, 0, 1, S.r.mode === 'throw' ? null : past);
  if (!tail || (s !== own && _la.distanceToSquared(_cw) > ROPE_LOOK.tail * ROPE_LOOK.tail)) { S.tail.on = false; return; } const tl = S.eye ? 0.55 : 1; // (your own is short: a longer one would hang before your eye)
  for (let k = 0; k < 3; k++) _td[k] = (to[k] - _ha[k]) / Math.max(S.r.len - S.r.over, 1e-6); const T = stepTail(S.tail, dt, _ha, _td, g); // the short end under the fist: on along the rope as it leaves the hand, then down
  for (let i = 0; i < 6; i++) { const u = i / 5, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; for (let k = 0; k < 3; k++) _tp[i * 3 + k] = _ha[k] + (-_td[k] * 0.17 * b + (T.p[k] - _ha[k]) * c + S.r.s[k] * 0.09 * Math.sin(u * 4.4) * u) * tl; /* (a cord keeps a little of its curl) */ } ropeStrip(_tp, 6, 1, -3, 1);
}
// let go, or cut: what is left of it falls by itself
// a rope let go leaves from the fist that held it, where that is in this frame: he has flown on since the last one
function fromHand(S) { const A = S.s.anim; if (!(S.arm >= 0) || S.eye || !A || !A.ropeAt || A.handF !== drawFrame) return; _la.copy(A.ropeAt[S.arm]); const h = S.path[0]; for (let k = 0; k < 3; k++) _td[k] = _la.getComponent(k) - h[k]; if (Math.hypot(..._td) > 3) return;
  const p = S.r.p, n = ROPE.n; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] += _td[k] * (1 - i / (n - 1)); for (let k = 0; k < 3; k++) h[k] += _td[k]; }
function dropRope(S, g) { S.on = false; S.tail.on = false; if (!S.near || !S.path.length || ropeLoose.length >= 24) { S.near = false; return; } S.near = false; ropeColour(S.s); fromHand(S); const c = ropeWorld && ropeWorld.mv && ropeWorld.mv.run ? 4 : 1; /* (where he has weight the end he had goes on with him as it leaves his hand, and does not drop behind his head at once) */ letGo(S.r, S.path, [S.vel.x * c, S.vel.y * c, S.vel.z * c], g); ropeLoose.push({ r: S.r, c: _rc.slice(), fresh: S.arm >= 0 && !S.eye }); S.r = ropeSpare.pop() || newRope(); }
// metres from a point to the nearest surface, less than nothing inside a block (the rules say 0 there), and the way out: what a falling rope lies down on
const _np = V3(), _nn = V3();
function ropeNear(x, y, z, n) { const h = nearestSurface(_np.set(x, y, z), _nn, 0), b = h.star; n[0] = _nn.x; n[1] = _nn.y; n[2] = _nn.z; return h.d > 0 || !b || !b.min ? h.d : _nn.x * x + _nn.y * y + _nn.z * z - (_nn.x > 0 ? b.max.x : _nn.x < 0 ? b.min.x : 0) * _nn.x - (_nn.y > 0 ? b.max.y : _nn.y < 0 ? b.min.y : 0) * _nn.y - (_nn.z > 0 ? b.max.z : _nn.z < 0 ? b.min.z : 0) * _nn.z; }
export function renderLines(world, own, dt = 0) {
  let n = 0; ropeN = 0; ropeFrame++; camera.updateMatrixWorld(); camera.getWorldPosition(_cw); const g = world.gravity || 0;
  if (world !== ropeWorld) { ropeWorld = world; for (const S of ropeSlots.values()) S.on = S.near = false; while (ropeLoose.length) ropeSpare.push(ropeLoose.pop().r); }
  for (const s of world.soldiers) { if (s.dormant) continue; if (s.line) { heldRope(s, s.line, own, dt, g); n++; } if (s.line2) { heldRope(s, s.line2, own, dt, g); n++; } }
  for (const S of ropeSlots.values()) if (S.on && S.seen !== ropeFrame) dropRope(S, S.s.dormant ? 0 : g);
  const was = bound; if (ropeLoose.length) bind(world); // (the surfaces asked for are this world's, and the one bound before is given back)
  for (let i = ropeLoose.length - 1; i >= 0; i--) { const L = ropeLoose[i]; const d = L.fresh ? 0 : dt; L.fresh = false; /* (the frame it is let go in it is still in the hand: it springs away from there) */ if (!stepFree(L.r, d, ropeNear)) { ropeSpare.push(L.r); ropeLoose.splice(i, 1); continue; } _rc[0] = L.c[0]; _rc[1] = L.c[1]; _rc[2] = L.c[2]; ropeStrip(L.r.p, ROPE.n, 3, 0, L.r.thick); }
  if (was) bind(was);
  ropeMesh.visible = ropeN > 0; ropeGeo.setDrawRange(0, Math.max(0, ropeN - 1) * 6);
  if (ropeN) { ropeMat.uniforms.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, renderer.getSize(_rs).y); for (const k in ropeA) { const a = ropeA[k]; a.clearUpdateRanges(); a.addUpdateRange(0, ropeN * 2 * a.itemSize); a.needsUpdate = true; } }
  return n;
}
const WHITE = new THREE.Color(1, 1, 1);

/* the rope's mark: where a rope fired now would catch, a pale ring and dot each laid on a darker, wider one, so it reads on dark bark and on a bright sky alike.
   Made once and moved; it faces the camera and keeps about its size on screen (aimmark.js). It is drawn on the line to the spot but MARK_NEAR from the eye, shrunk to look the same:
   nearer than any spot a rope catches (2 m at least, line.js), so nothing it marks hides half of it, and farther than your own hands and blade, which stay in front of it.
   The pale is kept under the bloom's threshold, so it does not glow in the rooms that have bloom */
const markMat = (c, o) => new THREE.MeshBasicMaterial({ ...ONE_PASS, color: c, transparent: true, opacity: o, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide });
const MARK_DARK = new THREE.Color(0x0a1016), MARK_PALE = new THREE.Color(0.78, 0.82, 0.84);
const aimMark1 = new THREE.Group(); aimMark1.visible = false; aimMark1.renderOrder = -1; scene.add(aimMark1); // (before the other see-through things: a glass blade in your hand is drawn over it)
for (const [geo, c, o, z] of [[new THREE.RingGeometry(0.62, 1.16, 40), MARK_DARK, 0.7, 0], [new THREE.CircleGeometry(0.26, 20), MARK_DARK, 0.7, 0], [new THREE.RingGeometry(0.74, 1.02, 40), MARK_PALE, 0.95, 1], [new THREE.CircleGeometry(0.14, 20), MARK_PALE, 0.95, 1]]) {
  const m = new THREE.Mesh(geo, markMat(c, o)); m.renderOrder = z; m.frustumCulled = false; aimMark1.add(m); }
const _mq = new THREE.Quaternion(), _mc = V3(), MARK_NEAR = 1.9;
// at: the point, or null to hide it. size: its radius in metres, at the point
const aimMark2 = aimMark1.clone(); scene.add(aimMark2); // (the other hand's, where the two go to different places)
export function renderAimMark(at, size, i = 0) {
  const aimMark = i ? aimMark2 : aimMark1; aimMark.visible = !!at; if (!at) return;
  camera.getWorldPosition(_mc); const d = _mc.distanceTo(at), k = Math.min(MARK_NEAR, d * 0.95) / d;
  aimMark.position.copy(_mc).lerp(at, k); aimMark.scale.setScalar(size * k); camera.getWorldQuaternion(_mq); aimMark.quaternion.copy(_mq);
}

/* ink: in a white room (the dojo) light that is added to the picture adds nothing, and a pale blade is white on white. So there the
   blade, shots, ropes, sparks, frost and the push preview are drawn in darker tones over the wall. Every other room is as it was */
let ink = false; const _inkC = new THREE.Color(), INK_EDGE = new THREE.Color(0x0e2f4c), INK_TRAIL = new THREE.Color(0x2a6f9e), INK_AIM = new THREE.Color(0.05, 0.3, 0.45), FROZEN_PALE = 0xd2f3fb, FROZEN_INK = 0x9fd3e6;
function setInk(on) {
  ink = on; const blend = on ? THREE.NormalBlending : THREE.AdditiveBlending;
  for (const m of [frostMesh, arcTrail, flashMesh]) m.material.blending = blend;
  for (const m of [nadeLamp, burstShell, mineLamp]) { m.material.blending = blend; m.material.opacity = 1; }
  nadeLamp.material.color.copy(on ? NADE_LAMP_INK : NADE_LAMP_LIT); nadeLamp.material.opacity = on ? 0.9 : 0.85; nadeBody.material.color.setHex(on ? 0x3d4a52 : 0xb4c0c6);
  pMat.uniforms.uInk.value = on ? 1 : 0; fx.ink.on = on;
  edgeMat.color.copy(on ? INK_EDGE : ICE_EDGE); arcTrail.material.opacity = on ? 0.85 : 0.8;
  if (on) { frostMesh.material.color.setRGB(0.2, 0.5, 0.66); frostMesh.material.opacity = 0.3; }
  else { frostMesh.material.color.setRGB(0.9, 1.5, 1.8); frostMesh.material.opacity = 0.35; }
  FROZEN_COLOR.setHex(on ? FROZEN_INK : FROZEN_PALE);
}
/* hurt: in a room with gravity (the forest) a hit is not ice. A hurt limb is its suit's colour gone dull and dark (a bruise) under a faint pale shell, the burst off a hit (and every spray
   the game draws in ice) is a short spray of warm dust, and a suit that is down slumps: knees bent, arms hanging, leaning forward (poseLegs in rig.js,
   poseHands, renderSoldiers). Called after setRoom, whose ink it overrides; with it off the room's ink stands as setRoom left it */
const ICE_PALE = ICE.clone(), DUST = new THREE.Color(3.6, 2.3, 1.1), HURT_RED = 0x57524f, BRUISE = new THREE.Color(0x4e4a4c), _bruise = new THREE.Color(), HURT_VISOR = new THREE.Color(2.2, 0.45, 0.3), HURT_LEAN = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), 0.34), _lean = new THREE.Quaternion();
export function setHurtLook(on) {
  hurt = on; ICE.copy(on ? DUST : ICE_PALE); FROZEN_COLOR_VM.setHex(on ? HURT_RED : FROZEN_PALE);
  if (on) { FROZEN_COLOR.setHex(HURT_RED); frostMesh.material.color.setRGB(0.97, 0.96, 0.92); frostMesh.material.opacity = 0.3; /* a faint pale shell: it reads on either army, on the ground and on a trunk */ }
}

/* The showreel's star: a hairline halo round its helmet, turned to the camera, and a thin light it trails, both in its army's colour. Only the title's reel marks a suit (main.js reelCamera):
   the hero is told from the rest at 40 px. The halo is for a small star (reel.js haloFade): whole under 50 px of suit on the screen, not drawn at all from 110 px up, where the suit reads
   by itself. s: the suit, or null to put the mark away. The heat shell of a whip is not drawn round the marked suit: from the reel's camera it was an orange bubble that hid the hero */
const STAR_TRAIL = 28, STAR_STEP = 0.04;
const starRing = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.011, 6, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
const starTrail = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
starTrail.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STAR_TRAIL * 3), 3)); starTrail.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(STAR_TRAIL * 3), 3));
for (const m of [starRing, starTrail]) { m.visible = false; m.frustumCulled = false; scene.add(m); }
const starMark = { id: -1, world: null, s: null, t: 0, c: new THREE.Color() };
export function setStarMark(s, color = null, cam = null, dt = 0, world = null) {
  const on = !!s && !!color && !!cam && !s.dormant; starRing.visible = starTrail.visible = on; starMark.s = on ? s : null; if (!on) { starMark.id = -1; starMark.world = null; return; }
  const p = s.rpos || s.pos, P = starTrail.geometry.attributes.position, C = starTrail.geometry.attributes.color, a = P.array, c = starMark.c.copy(color).lerp(WHITE, 0.25).multiplyScalar(1.5);
  starRing.position.copy(p).addScaledVector(s.up, 0.82); starRing.quaternion.copy(cam.quaternion); starRing.material.color.copy(c);
  // (how high the suit is on the real screen: by its depth in front of the camera and the camera's own lens, which is the whole screen's whether or not the picture is shifted in it)
  const depth = _v.copy(p).sub(cam.position).dot(_v2.set(0, 0, -1).applyQuaternion(cam.quaternion)), px = 1.8 / Math.max(0.5, depth) * renderer.domElement.clientHeight / 2 / Math.tan(cam.fov * Math.PI / 360), k = haloFade(px);
  starRing.material.opacity = 0.9 * k; starRing.visible = k > 0.01;
  // (another suit, another world, or a jump: the trail starts again where the suit is)
  const fresh = starMark.id !== s.id || starMark.world !== world || Math.abs(a[0] - p.x) + Math.abs(a[1] - p.y) + Math.abs(a[2] - p.z) > 8;
  if (fresh) { for (let i = 0; i < STAR_TRAIL; i++) { a[i * 3] = p.x; a[i * 3 + 1] = p.y; a[i * 3 + 2] = p.z; } starMark.id = s.id; starMark.world = world; starMark.t = 0; }
  starMark.t += dt; if (starMark.t >= STAR_STEP) { starMark.t = 0; a.copyWithin(3, 0, (STAR_TRAIL - 1) * 3); }
  a[0] = p.x; a[1] = p.y; a[2] = p.z; P.needsUpdate = true;
  for (let i = 0; i < STAR_TRAIL; i++) { const f = (1 - i / STAR_TRAIL) ** 2 * 0.8; C.array[i * 3] = c.r * f; C.array[i * 3 + 1] = c.g * f; C.array[i * 3 + 2] = c.b * f; } C.needsUpdate = true;
}

/* the flag strike, on the body: through the wind-up (s.windup, the rules') the pole goes back over the shoulder, and at the strike (s.fxFlag, the client's: the 'slash' event of act 'flag')
   it comes down through the front and settles. An angle about the carrier's right, back negative; 0 is the flag carried as ever */
export function flagSwing(s, tick, now) {
  const u = s.windup && s.windup.act === 'flag' ? Math.min(1, Math.max(0, (tick - s.windup.t0) / Math.max(1, s.windup.t - s.windup.t0))) : 0;
  if (u > 0) return -FLAG_BACK * (u * (2 - u));
  const k = s.fxFlag ? (now - s.fxFlag) / FLAG_SWING_MS : 1; if (k >= 1) return 0;
  return k < 0.35 ? -FLAG_BACK + (FLAG_BACK + FLAG_DOWN) * (k / 0.35) : FLAG_DOWN * (1 - (k - 0.35) / 0.65);
}
const FLAG_BACK = 1.3, FLAG_DOWN = 1.0, FLAG_SWING_MS = 450, _fs = new THREE.Quaternion();
/* capture-the-flag: a flag on a pole, a cloth that ripples, a ring where it lives */
const FLAG_GLOW = 18;
const flagVis = [0, 1].map(side => {
  const g = new THREE.Group(); g.visible = false; scene.add(g);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.8, 8), new THREE.MeshStandardMaterial({ color: 0xc9d2d8, metalness: 0.8, roughness: 0.3 })); g.add(pole);
  const geo = new THREE.PlaneGeometry(1.1, 0.7, 12, 6); geo.translate(0.55, 0.5, 0);
  const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, emissiveIntensity: 0.9, roughness: 0.8 })); g.add(cloth);
  const glow = new THREE.PointLight(0xffffff, FLAG_GLOW, 14, 1.6); glow.position.y = 0.4; g.add(glow);
  const home = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.06, 8, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7 })); home.visible = false; scene.add(home);
  return { g, pole, cloth, glow, home, base: geo.attributes.position.array.slice() };
});
export function setFlags(world, colors) {
  flagVis.forEach((v, i) => { const on = !!world.flags; v.g.visible = v.home.visible = on; if (!on) return;
    const c = new THREE.Color(colors[i]); v.cloth.material.color.copy(c); v.cloth.material.emissive.copy(c).multiplyScalar(0.6); v.glow.color.copy(c);
    v.home.material.color.copy(c).multiplyScalar(1.8); v.home.position.copy(world.flags[i].home); });
}
/* The scene's materials built ahead of the picture that needs them, in the background where the browser can (KHR_parallel_shader_compile): resolves when they are ready.
   flags: with the two flag lamps counted in or not (a flag room lights two lamps more, and the renderer builds every lit material again for a new number of lamps).
   They are built for the target the picture is really drawn into: with bloom on that is the composer's, whose colour space and tone mapping are part of a material's program, so
   materials built for the canvas (as warmFlags did) were built again at the cut all the same: 12 programs and 200 ms */
/* The wait is ours, not three's compileAsync: its poll reads every material's program on a timer, and a battle rebuilt under it (the title's battle follows Mode and Map, the reel
   cuts, Play) has disposed those materials, so the poll threw from inside a timer where nothing could catch it. Ours drops a material that was disposed or whose program was
   let go, and stops when the scene is warmed again, so a rebuild at any moment only ends the wait early. Without KHR_parallel_shader_compile isReady blocks until the build is done,
   so the first look waits a frame, as compileAsync did; it gives up after WARM_MAX all the same */
const WARM_MAX = 10000; let warmGen = 0;
export function warmScene(cam, flags = false) {
  vmDepthAll(); // (your own hands' materials take their depth now, before they are built: found at the first frame of play they were all built again there, a hitch each)
  const was = renderer.getRenderTarget(), vis = flagVis.map(v => [v.g.visible, v.home.visible]); let mats = null;
  for (const v of flagVis) v.g.visible = v.home.visible = !!flags;
  try { if (composer.comic || useBloom() && bloom.strength > 0) renderer.setRenderTarget(composer.target); mats = renderer.compile(scene, cam); } catch { mats = null; }
  renderer.setRenderTarget(was); flagVis.forEach((v, n) => { v.g.visible = vis[n][0]; v.home.visible = vis[n][1]; });
  if (!mats || !mats.forEach) return Promise.resolve(false);
  const gen = ++warmGen, t0 = performance.now(), parallel = renderer.extensions.has('KHR_parallel_shader_compile');
  return new Promise(resolve => {
    const look = () => {
      if (gen !== warmGen) { resolve(false); return; } // a newer warm of the scene owns the wait now
      try { mats.forEach(m => { const prog = renderer.properties.get(m).currentProgram; if (!prog || !prog.program || prog.isReady()) mats.delete(m); }); } catch { mats.clear(); }
      if (mats.size === 0) resolve(true); else if (performance.now() - t0 > WARM_MAX) resolve(false); else setTimeout(look, 10);
    };
    if (parallel) look(); else setTimeout(look, 10);
  });
}
// The same for a room that is only coming (the reel's next clip), while this one plays on: one new program at a time, with a rest between them. Asked for all at once they hold up the driver, and the picture with it, for more than half a second.
// Resolves when all are asked for, or when `on` says the room it was for has come or gone, or the scene is warmed whole
const WARM_REST = 60;
export function warmAhead(cam, flags, on) {
  const list = [], gen = warmGen; scene.traverse(o => { if (o.material && (o.isMesh || o.isPoints || o.isLine || o.isSprite)) list.push(o); });
  const count = () => renderer.info.programs ? renderer.info.programs.length : 0; let i = 0;
  return new Promise(resolve => {
    const some = () => {
      if (gen !== warmGen || !on()) { resolve(false); return; }
      const was = renderer.getRenderTarget(), vis = flagVis.map(v => [v.g.visible, v.home.visible]), n = count(), t0 = performance.now(); for (const v of flagVis) v.g.visible = v.home.visible = !!flags;
      try { if (composer.comic || useBloom() && bloom.strength > 0) renderer.setRenderTarget(composer.target); while (i < list.length && count() === n && performance.now() - t0 < 2) { const o = list[i++]; renderer.compile({ traverse: f => f(o), traverseVisible() { } }, cam, scene); } } catch { i = list.length; }
      renderer.setRenderTarget(was); flagVis.forEach((v, k) => { v.g.visible = vis[k][0]; v.home.visible = vis[k][1]; });
      if (i < list.length) setTimeout(some, WARM_REST); else resolve(true);
    };
    some();
  });
}
// own: the soldier whose eyes the camera is. The flag he carries is the one in his first-person hand; the one in the room, with its lamp, is not drawn for him: his own body is not
// posed in his eyes, so it would sit on his eye, its cloth through the camera and its lamp lighting his own gloves and gun. Every other camera sees it on him
export function renderFlags(world, own = null) {
  if (!world.flags) return;
  const t = performance.now() / 1000;
  world.flags.forEach((f, i) => {
    const v = flagVis[i], c = f.carrier;
    // (the lamp stays in the scene at no light at all: a lamp taken away changes the number of lamps, and every lit material would be built again at the pickup)
    const mine = f.state === 'carried' && !!c && c === own; v.pole.visible = v.cloth.visible = !mine; v.glow.intensity = mine ? 0 : FLAG_GLOW;
    if (f.state === 'carried' && c) { v.g.position.copy(c.handL || c.pos); v.g.quaternion.copy(c.rq || c.q); const a = flagSwing(c, world.tick, t * 1000); if (a) v.g.quaternion.multiply(_fs.setFromAxisAngle(X_AXIS, a)); }
    else { v.g.position.copy(f.pos); if (f.state === 'home') v.g.quaternion.setFromAxisAngle(Y_AXIS, t * 0.6); else v.g.quaternion.setFromAxisAngle(_ax.set(0.3, 1, 0.2).normalize(), t * 2.2); }
    // the cloth ripples, more the faster the flag moves
    const pos = v.cloth.geometry.attributes.position, a = pos.array, amp = 0.06 + Math.min(f.vel.length(), 12) * 0.01;
    for (let k = 0; k < a.length; k += 3) { const x = v.base[k]; a[k + 2] = Math.sin(x * 5 - t * 7 + i) * amp * x; }
    pos.needsUpdate = true;
    v.home.rotation.y = t * 0.8; v.home.material.opacity = f.state === 'home' ? 0.75 : 0.25 + 0.2 * Math.sin(t * 6);
  });
}

/* Comet (sim/comet.js): the rings each side guards, the comet with its tail, and the firefly. Unlit (basic) materials only, so a Comet battle lights no lamp more and builds no material
   again; all of it built from code. setComet once a battle (its rings are the world's, found from the room), renderComet every frame */
const cometGroup = new THREE.Group(); cometGroup.visible = false; scene.add(cometGroup);
const ringGroup = new THREE.Group(); cometGroup.add(ringGroup);
const ballMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.2, 0.55) }), ballCore = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 14), ballMat); cometGroup.add(ballCore);
const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.8, 0.35), transparent: true, opacity: 0.55, depthWrite: false }), tailGeo = new THREE.SphereGeometry(0.4, 10, 8);
const tail = Array.from({ length: 7 }, () => { const m = new THREE.Mesh(tailGeo, tailMat); cometGroup.add(m); return m; });
const flyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 1.9, 0.6) }), flyCore = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), flyMat); cometGroup.add(flyCore);
const flyHalo = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 1.3, 0.4), transparent: true, opacity: 0.22, depthWrite: false })); cometGroup.add(flyHalo);
const _cp = V3(), _cv = V3();
// one tick shape for every hoop; the rest of a hoop is made per battle and given back to the GPU when the next one is made
const ringTick = new THREE.BoxGeometry(0.12, 0.5, 0.12);
export function setComet(world, colors) {
  ringGroup.traverse(o => { if (!o.isMesh) return; if (o.geometry !== ringTick) o.geometry.dispose(); o.material.dispose(); });
  ringGroup.clear(); cometGroup.visible = !!world.ball; if (!world.ball) return;
  for (const r of world.rings) {
    const c = new THREE.Color(colors[r.side]), g = new THREE.Group(); g.position.copy(r.c); g.quaternion.setFromUnitVectors(_zf, r.n);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(2.8 + 0.2, 0.2, 10, 48), new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.4) })));
    // the face that scores, toward the middle: a faint skin across the hoop and a ring of ticks round it; from behind the skin is not drawn
    g.add(new THREE.Mesh(new THREE.CircleGeometry(2.8, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.12, depthWrite: false })));
    const tickMat = new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.8) });
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, t = new THREE.Mesh(ringTick, tickMat); t.position.set(Math.cos(a) * 3.35, Math.sin(a) * 3.35, 0.1); t.rotation.z = a - Math.PI / 2; g.add(t); }
    ringGroup.add(g);
  }
}
// own: the soldier whose eyes the camera is. The comet he carries is drawn low in front of his eyes; on anyone else, above his head as the sim holds it
export function renderComet(world, own = null) {
  if (!world.ball) { cometGroup.visible = false; return; } cometGroup.visible = true;
  const b = world.ball, c = b.carrier, t = performance.now() / 1000;
  if (b.state === 'carried' && c) { if (c === own) _cp.copy(c.pos).addScaledVector(c.aim, 1.3).addScaledVector(c.up, -0.5); else _cp.copy(c.pos).addScaledVector(c.up, 0.9); _cv.copy(c.vel); }
  else { _cp.copy(b.pos); _cv.copy(b.vel); }
  ballCore.position.copy(_cp); const k = b.state === 'wait' ? 0.75 + 0.25 * Math.sin(t * 8) : b.state === 'carried' && c && c === own ? 0.4 : 1; ballCore.scale.setScalar(k); // (in your own hands it is small, low in the view: it must not hide what is ahead)
  // the tail: behind it along its speed, longer the faster it goes, and none at rest
  const sp = Math.min(_cv.length(), 30); tail.forEach((m, i) => { m.visible = sp > 1.5 && !(c && c === own); if (!m.visible) return; m.position.copy(_cp).addScaledVector(_cv, -(i + 1) * 0.022); m.scale.setScalar((1 - i / tail.length) * 0.9 * k); });
  const f = world.fly, up = !!f && f.state === 'live'; flyCore.visible = flyHalo.visible = up;
  if (up) { flyCore.position.copy(f.pos); flyHalo.position.copy(f.pos); const p = 1 + 0.35 * Math.sin(t * 17); flyCore.scale.setScalar(p); flyHalo.scale.setScalar(0.8 + 0.4 * Math.sin(t * 9)); }
}

/* Dead Orbit: the hatches the Drift crawls out of */
const ventGroup = new THREE.Group(); scene.add(ventGroup);
const ventMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 2.0, 0.5) }), ventPlate = new THREE.MeshStandardMaterial({ color: 0x1d2420, roughness: 0.6, metalness: 0.6 });
const ventDisc = new THREE.CylinderGeometry(2.2, 2.2, 0.12, 24).rotateX(Math.PI / 2), ventRim = new THREE.TorusGeometry(2.25, 0.1, 6, 32), ventBar = new THREE.BoxGeometry(4.2, 0.18, 0.1);
export function setVents(vents) {
  ventGroup.clear(); if (!vents) return;
  for (const v of vents) {
    const g = new THREE.Group(); g.position.copy(v.pos).addScaledVector(v.n, 0.05); g.quaternion.setFromUnitVectors(_zf, v.n);
    g.add(new THREE.Mesh(ventDisc, ventPlate));
    g.add(new THREE.Mesh(ventRim, ventMat));
    for (let k = 0; k < 4; k++) { const bar = new THREE.Mesh(ventBar, ventPlate); bar.position.z = 0.08; bar.rotation.z = k * Math.PI / 4; g.add(bar); }
    ventGroup.add(g);
  }
}
export function pulseVents() { ventMat.color.setRGB(0.9, 2.0 + Math.sin(performance.now() / 300) * 0.8, 0.5); }

/* push trajectory preview: a line from you to where the push will carry you, and a ring on the landing surface.
   Straight lines, because nothing pulls in here: what you see is exactly where you go */
const previewGeo = new THREE.BufferGeometry(); previewGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
const previewMat = new THREE.LineDashedMaterial({ color: new THREE.Color(0.75, 1.3, 1.5), dashSize: 0.8, gapSize: 0.5, transparent: true, opacity: 0.8, depthWrite: false });
const previewLine = new THREE.Line(previewGeo, previewMat); previewLine.frustumCulled = false; previewLine.visible = false; scene.add(previewLine);
const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 1.3, 1.5), transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
const ring = new THREE.Mesh(new THREE.RingGeometry(RING.hole, RING.r, 40), ringMat); ring.visible = false; scene.add(ring);
const ringIn = new THREE.Mesh(new THREE.CircleGeometry(RING.dot, 16), ringMat); ring.add(ringIn);
// from, to: world points; normal: landing surface normal; strength 0..1 dims it (drifting) or brightens it (charging)
export function showPreview(from, to, normal, strength, warn) {
  if (!from) { previewLine.visible = ring.visible = false; return; }
  const a = previewGeo.attributes.position.array; a[0] = from.x; a[1] = from.y; a[2] = from.z; a[3] = to.x; a[4] = to.y; a[5] = to.z;
  previewGeo.attributes.position.needsUpdate = true; previewLine.computeLineDistances();
  const col = warn ? (ink ? _c.setRGB(0.75, 0.35, 0) : _c.setRGB(1.6, 1.0, 0.25)) : ink ? _c.copy(INK_AIM) : _c.setRGB(0.75, 1.3, 1.5);
  previewMat.color.copy(col); ringMat.color.copy(col);
  previewMat.opacity = 0.25 + 0.6 * strength; ringMat.opacity = 0.35 + 0.6 * strength;
  previewLine.visible = strength > 0.6; ring.visible = true;
  ring.position.copy(to).addScaledVector(normal, 0.06); ring.quaternion.setFromUnitVectors(_zf, normal);
  ring.scale.setScalar(ringScale(camera.position.distanceTo(ring.position)) * (1 + RING.pulse * Math.sin(performance.now() / 120) * strength)); // (small on a wall at arm's length: aimmark.js)
}

// a window with no width or height (minimised, a collapsed frame) keeps the last size: its aspect would be Infinity or NaN
export function resize() { GFX.lastDraw = 0; const w = window.innerWidth, h = window.innerHeight; if (!w || !h) return; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  // a tall screen sees a narrow slice of the room: pull the gun and the blade arm in from the edges, and down out of the middle
  const narrow = clamp(camera.aspect / 1.3, 0.5, 1); viewModel.scale.set(narrow, 1, 1); viewModel.position.set(0, narrow < 1 ? -0.04 : 0, 0); }
// a room with no bloom (the forest, the wilds, the deepwood, the dojo) draws straight to the canvas: the composer would only copy the picture through a half-float
// target and a dozen blur passes that add nothing at strength 0. The canvas has its own multisampling, and the renderer tones and encodes it as the output pass would
export function render() { if (forestOn) forestTick(); else if (wildsOn) wildsTick(); else if (cityOn && cityNow) cityNow.tick(camera); if (composer.comic || useBloom() && bloom.strength > 0) composer.render(); else renderer.render(scene, camera); }

// wipe transient effects between battles
export function clearFx() { SIGNS.length = 0; for (let k = 0; k < blood.nd; k++) blood.life[k] = 0; for (let k = 0; k < blood.ns; k++) blood.sage[k] = 1e9; for (const L of loose) L.on = false; beams.length = 0; bursts.length = 0; nadeBody.count = nadeLamp.count = burstShell.count = 0; for (const m of flyKnife) m.count = 0; fx.clear(); bloodIdle = false; for (let g = 0; g < 2; g++) for (let i = 0; i < 4; i++) setCornerLit(g, i, false); showPreview(null); ropeWorld = null; ropeGeo.setDrawRange(0, 0); }
