// What stands past the Open City's edge (roomedge.js says when): the sunset, the mist over the sea, and behind it the rock the city stands on, among the stars, with the river falling off it.
// One group, not drawn at all until one is near the edge, so the city pays nothing for it. Sky, mist and rock all take their colour from one function of where one looks (SKY below): a whole mist is the sky itself,
// so what is behind it can be changed with nothing to see. Built from code. Only the rock is there for the rules too, for whoever goes over the edge (sim/brink.js).
import * as THREE from 'three';
import { mulberry, riverMouths, rockRows, ROCK } from '../sim/index.js';
import { rimAt, rimFollow, sideGap, rimWay } from './roomedge.js'; import { bulge, BULGE } from './greatlook.js';

const SKY = `uniform float uDusk, uMist, uOpen; uniform vec3 uSunAt;
  float hash(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y), mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
  // evening: gold low down where the sun is, rose round the rest, violet overhead; under the horizon the mist
  vec3 evening(vec3 d){ float s = max(dot(d, uSunAt), 0.), side = .5 + .5 * dot(normalize(d.xz + 1e-5), normalize(uSunAt.xz)), up = max(d.y, 0.);
    vec3 low = mix(vec3(.62, .36, .40), vec3(1.15, .50, .17), side * side), mid = mix(vec3(.34, .26, .42), vec3(.80, .36, .30), side), top = vec3(.10, .12, .30);
    vec3 c = mix(low, mid, smoothstep(0., .28, up)); c = mix(c, top, smoothstep(.12, .85, up)); c = mix(c, low * .82, smoothstep(0., -.5, d.y));
    float cloud = noise(vec3(d.xz / (up + .16) * 1.3, 3.)) * .6 + noise(vec3(d.xz / (up + .16) * vec2(3.1, 2.6), 7.)) * .4; c += vec3(.55, .20, .10) * smoothstep(.52, .86, cloud) * smoothstep(.02, .16, up) * (1. - smoothstep(.35, .8, up)) * (.35 + side);
    return c + vec3(1.2, .62, .22) * pow(s, 10.) * .5 + vec3(2.2, 1.5, .8) * pow(s, 420.) * 1.4; }
  // space: all but black, a faint band across it, and the same sun with nothing before it
  vec3 space(vec3 d){ float s = max(dot(d, uSunAt), 0.), b = dot(d, normalize(vec3(.42, .60, -.68))), n = noise(d * 5.) * .6 + noise(d * 13.) * .4;
    vec3 c = vec3(.006, .008, .018) + mix(vec3(.05, .035, .085), vec3(.10, .06, .05), n) * exp(-b * b * 16.) * (.25 + n * n * 1.5);
    return c + vec3(.9, .42, .16) * pow(s, 40.) * .16 + vec3(1.6, .95, .5) * pow(s, 420.) * .7 + vec3(6., 5., 3.8) * smoothstep(.99925, .9995, s); }
  // it clears from overhead and from under him first; the band at the horizon goes last
  float clear(vec3 d){ return smoothstep(0., 1., uOpen * 1.7 - .7 * (1. - smoothstep(0., .45, abs(d.y)))); }
  vec3 sky(vec3 d){ float k = clear(d); return k <= 0. ? evening(d) : k >= 1. ? space(d) : mix(evening(d), space(d), k); }`;
const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n', SEEN = 'varying vec3 vAt; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';

// the rock under the land of the Great Tree, of the same kind: [metres out past its side, how much the dice may add, metres down, how much that may move]. It hangs from the city's and is less deep
const UNDER = [[0.4, 0, 1.4, 0], [1.6, 2, 3, 1], [3, 5, 9, 4], [5, 12, 22, 9], [5, 22, 44, 14], [-2, 30, 74, 20], [-20, 34, 112, 24], [-50, 34, 156, 26], [-92, 24, 204, 22], [-142, 0, 236, 0]];
function underLand(great, y0, rd, pos, idx) {
  const cx = (great.x[0] + great.x[1]) / 2, cz = (great.z[0] + great.z[1]) / 2, half = (great.x[1] - great.x[0]) / 2, N = 168, from = pos.length / 3, waves = Array.from({ length: 16 }, () => [1 + Math.floor(rd() * 34), rd() * 7, 0.4 + rd() * 0.6, rd() * 3]);
  UNDER.forEach(([out, more, down, dy], j) => { const first = pos.length; for (let i = 0; i <= N; i++) { if (i === N) { pos.push(pos[first], pos[first + 1], pos[first + 2]); continue; }
    const t = i / N, s = t * 4, e = Math.floor(s), u = (s - e) * 2 - 1, [x, z] = [[1, u], [-u, 1], [-1, -u], [u, -1]][e]; let v = 0; for (const [n, a, k, lean] of waves) v += Math.sin(t * Math.PI * 2 * n + a + j * lean * 0.3) * k / Math.sqrt(n); const w = Math.max(0, Math.min(1, 0.5 + v * 0.3)), jag = j ? rd() : 0.5;
    let o = out + more * w; if (z < 0 && -z >= Math.abs(x) && x < -0.3) o = Math.min(o, 4); /* (the river falls close by on that side) */ const round = Math.min(1, down / 190), q = half + o, c = q * (1 - round + round * 1.08 / Math.hypot(x, z)); pos.push(cx + x * c, y0 - down - dy * (jag * 0.7 + (1 - w) * 0.6 - 0.6), cz + z * c); } });
  for (let j = 0; j < UNDER.length - 1; j++) for (let i = 0; i < N; i++) { const a = from + j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; if ((i + j) % 2) idx.push(a, b, c, b, d, c); else idx.push(a, b, d, a, d, c); }
}
function rockGeometry(half, y0, rd, great) {
  const pos = rockRows(rd), idx = [], SIDES = ROCK.sides;
  const row = SIDES + 1; for (let j = 0; j < ROCK.rows - 1; j++) for (let i = 0; i < SIDES; i++) { const a = j * row + i, b = a + 1, c = a + row, d = c + 1; if ((i + j) % 2) idx.push(a, b, c, b, d, c); else idx.push(a, b, d, a, d, c); }
  // others like it, small and far off
  const ball = new THREE.IcosahedronGeometry(1, 2).attributes.position, v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (let r = 0; r < 34; r++) { const a = r / 34 * Math.PI * 2 + rd() * 0.2, far = half + 190 + rd() * 230 + (great ? BULGE * bulge(a) : 0), y = y0 - 210 + rd() * 400, big = 3 + Math.pow(rd(), 3) * 34, base = pos.length / 3, f = [rd() * 9, rd() * 9, rd() * 9]; q.setFromEuler(new THREE.Euler(rd() * 6, rd() * 6, rd() * 6)); s.set(big * (0.7 + rd() * 0.7), big * (0.5 + rd() * 0.5), big);
    for (let i = 0; i < ball.count; i++) { v.fromBufferAttribute(ball, i); const lump = 1 + 0.22 * Math.sin(v.x * 3.1 + f[0]) * Math.cos(v.y * 2.7 + f[1]) + 0.12 * Math.sin(v.z * 6.3 + f[2] + v.x * 4); v.multiplyScalar(lump).multiply(s).applyQuaternion(q); pos.push(Math.cos(a) * far + v.x, y + v.y, Math.sin(a) * far + v.z); idx.push(base + i); } }
  if (great) underLand(great, y0, rd, pos, idx);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

// the river where it leaves the rock: it goes over in a bow, comes apart as it falls, and is gone
function fallGeometry(mouths, y) { const pos = [], uv = [], idx = [], N = 28; for (const m of mouths) for (const layer of [0, 1]) { const base = pos.length / 3; for (let j = 0; j <= N; j++) { const t = j / N * 7.2, out = 0.3 + t * (3.4 + layer * 1.1), down = 4.6 * t * t, wide = m.wide / 2 * (1 - 0.18 * Math.min(1, t / 3)); for (const e of [-1, 1]) { pos.push(m.x + m.out[0] * out + m.out[1] * e * wide, y - down - layer * 0.12, m.z + m.out[1] * out + m.out[0] * e * wide); uv.push(e * m.wide / 2 + layer * 31, t); } } for (let j = 0; j < N; j++) { const a = base + j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g; }

// { group, now: { dusk, mist, rock, open, sun }, tick(eye, off) }. seaY: the sea's height. great: with the land of the Great Tree on its east side. off: there is none of it, for an eye over the clouds or in them (greatroom.js)
export function buildCityRim(land, y0, seaY, great = null) {
  const half = land.size / 2, rd = mulberry(90210), group = new THREE.Group(), mouths = riverMouths(land), u = { uDusk: { value: 0 }, uMist: { value: 0 }, uOpen: { value: 0 }, uTime: { value: 0 }, uSunAt: { value: new THREE.Vector3(0, 0.1, 1).normalize() } }; group.visible = false;
  const add = (geo, order, opt, Kind = THREE.Mesh) => { const m = new Kind(geo, new THREE.ShaderMaterial({ uniforms: u, ...opt })); m.renderOrder = order; m.frustumCulled = false; group.add(m); return m; };
  // the sky, at the far end of the depth; over the day's while the light turns. (Before everything else that can be seen through: a rope or a spark stands before it)
  const dome = add(new THREE.SphereGeometry(300, 24, 16), -5, { side: THREE.BackSide, transparent: true, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }', fragmentShader: `${SKY} varying vec3 vD; void main(){ gl_FragColor = vec4(sky(normalize(vD)), uDusk); ${END} }` });
  // the mist: a bowl between the city and what is far, over the sea and before the skyline
  const wide = 690, bowlG = new THREE.LatheGeometry([[0, seaY + 0.15], [half, seaY + 0.15], [wide, seaY + 0.15], [wide, y0 + 260]].map(p => new THREE.Vector2(...p)), 48); if (great) { const P = bowlG.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), r = Math.hypot(x, z); if (r > half + 1) { const k = 1 + BULGE * bulge(Math.atan2(z, x)) / r; P.setX(i, x * k); P.setZ(i, z * k); } } }
  const bowl = add(bowlG, -4, { side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: SEEN, fragmentShader: `${SKY} varying vec3 vAt; void main(){ gl_FragColor = vec4(evening(normalize(vAt - cameraPosition)), uMist); ${END} }` });
  // (in the mist its depth is that of the sky, so the comic look inks its edges only as it comes out)
  const rock = add(rockGeometry(half, y0, rd, great), 0, { side: THREE.DoubleSide, vertexShader: SEEN.replace('void main', 'uniform float uOpen; void main').replace(/ }$/, ' gl_Position.z = mix(gl_Position.w, gl_Position.z, .002 + .998 * uOpen * uOpen); }'), fragmentShader: `${SKY} varying vec3 vAt;
      float rough(vec3 p, float far){ return noise(p * .11) * 1.6 + noise(p * .37) * .7 + (far < 160. ? noise(p * 1.3) * .28 : .14) + (far < 45. ? noise(p * 4.7) * .09 : .045); }
      void main(){ vec3 to = vAt - cameraPosition, d = normalize(to), px = dFdx(vAt), py = dFdy(vAt), n = normalize(cross(px, py)); float far = length(to); if (dot(n, d) > 0.) n = -n;
        float h = rough(vAt, far), e = max(.12, far * .004); vec3 g = vec3(rough(vAt + vec3(e, 0, 0), far), rough(vAt + vec3(0, e, 0), far), rough(vAt + vec3(0, 0, e), far)) - h; n = normalize(n - (g - n * dot(g, n)) / e * .85);
        float lit = max(dot(n, uSunAt), 0.), seam = smoothstep(.35, .6, noise(vec3(vAt.x * .02, vAt.y * .16, vAt.z * .02))); vec3 stone = mix(vec3(.085, .07, .072), vec3(.20, .15, .125), seam) * (.6 + h * .3);
        vec3 c = stone * (vec3(3.4, 1.85, .95) * lit + vec3(.10, .11, .20) + vec3(.16, .10, .09) * max(n.y, 0.)); gl_FragColor = vec4(mix(evening(d), c, clear(d)), 1.); ${END} }` });
  const falls = add(fallGeometry(mouths, y0 - land.water), -2, { side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: 'varying vec3 vAt; varying vec2 vUv; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `${SKY} uniform float uTime; varying vec3 vAt; varying vec2 vUv;
      void main(){ float t = vUv.y, run = t - uTime, a = noise(vec3(vUv.x * .9, run * 2.4, 1.)) * .6 + noise(vec3(vUv.x * 3.1, run * 5., 4.)) * .4, thin = smoothstep(.12 + t * .10, .5 + t * .10, a + .32 * (1. - smoothstep(0., 1.6, t))); vec3 d = normalize(vAt - cameraPosition);
        vec3 c = mix(vec3(.16, .34, .42), vec3(1.15, .86, .68), smoothstep(.35, .8, a + t * .07)); gl_FragColor = vec4(c, thin * (1. - smoothstep(3.6, 7.1, t)) * .9 * clear(d)); ${END} }` });
  const at = [], size = [], v = new THREE.Vector3(); for (let i = 0; i < 2600; i++) { const y = rd() * 2 - 1, a = rd() * Math.PI * 2, l = Math.sqrt(1 - y * y); v.set(Math.cos(a) * l, y, Math.sin(a) * l).multiplyScalar(300); at.push(v.x, v.y, v.z); size.push(0.25 + Math.pow(rd(), 7) * 2.2, rd()); }
  const starG = new THREE.BufferGeometry(); starG.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); starG.setAttribute('aStar', new THREE.Float32BufferAttribute(size, 2));
  const stars = add(starG, -4.5, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `${SKY} attribute vec2 aStar; varying vec3 vC; void main(){ vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; gl_PointSize = 1.8 + aStar.x * 2.; vC = mix(vec3(1., .82, .66), vec3(.72, .84, 1.), aStar.y) * min(1.6, aStar.x + .15) * clear(normalize(position)); }`, fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord - .5); gl_FragColor = vec4(vC * (1. - smoothstep(.2, .5, r)), 1.); ${END} }` }, THREE.Points);
  const now = { ...rimAt(100), sun: u.uSunAt.value }, last = new THREE.Vector3(1e9, 0, 0); let gap = 100, was = 0;
  // (twelve metres in one picture is no flight: he was put there, or it is another's eyes)
  return { group, now, tick(eye, off = false) { const t = performance.now(), to = off ? 100 : sideGap(eye, land.size, great), dt = Math.min(0.1, (t - was) / 1000); was = t; gap = off || last.distanceToSquared(eye) > 144 ? Math.min(100, Math.max(0, to)) : rimFollow(gap, to, dt); last.copy(eye); Object.assign(now, rimAt(gap)); group.visible = now.dusk > 0; if (!group.visible) return;
    // the sun is low, out past the wall he is nearest to; round a corner it goes from one side to the other
    const [px, pz] = rimWay(eye, land.size, great); now.sun.set(px, 0, pz).normalize(); now.sun.y = 0.13; now.sun.normalize();
    u.uDusk.value = now.dusk; u.uMist.value = now.mist; u.uOpen.value = now.open; u.uTime.value = t / 1000 % 1000; dome.position.copy(eye); stars.position.copy(eye); bowl.visible = !now.rock; rock.visible = falls.visible = stars.visible = now.rock; } };
}
