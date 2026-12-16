// Every flash, spark, beam, puff, shock ring and mark in the battle, as one instanced mesh of quads: one draw call whatever happens. The pictures are sixteen of Kenney's Particle Pack
// (CC0: public/licenses/particles.txt) on one sheet. A particle lives here in plain arrays and is moved on the CPU; the shader only turns the quad: to the eye (FACE), along a line (LINE: sparks, beams,
// muzzle flames) or flat on a surface (FLAT: rings and marks). Colours are laid on premultiplied, so light that adds and smoke that covers share the draw: `solid` says how much one covers
import * as THREE from 'three';
import sheetUrl from './models/fx.webp?url';

export const F = { glow: 0, streak: 1, flame: 2, flame2: 3, flash: 4, star: 5, burst: 6, ring: 7, smoke: 8, smoke2: 9, arc: 10, debris: 11, mark: 12, slash: 13, twirl: 14, beam: 15 };
const FACE = 0, LINE = 1, FLAT = 2, MAX = 1400, rnd = (a, b) => a + Math.random() * (b - a);
export function makeFx(scene) {
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const at = n => new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage), iPos = at(3), iBox = at(4), iAxis = at(4), iCol = at(4);
  geo.setAttribute('iPos', iPos); geo.setAttribute('iBox', iBox); geo.setAttribute('iAxis', iAxis); geo.setAttribute('iCol', iCol); geo.instanceCount = 0;
  const tex = new THREE.TextureLoader().load(sheetUrl); tex.anisotropy = 2;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { map: { value: tex } },
    vertexShader: `attribute vec3 iPos; attribute vec4 iBox, iAxis, iCol; varying vec2 vUv; varying vec4 vC; varying float vSolid;
      // iBox: width, height, turn, frame. iAxis: a direction, and the kind (0, 1, 2) with how solid it is (0 to 0.99) after the point
      void main(){ float kind = floor(iAxis.w), c = cos(iBox.z), s = sin(iBox.z); vSolid = fract(iAxis.w) * 1.02; vec2 q = position.xy; vec3 p;
        if (kind < .5) { q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * iBox.xy; vec4 v = viewMatrix * vec4(iPos, 1.); v.xy += q; gl_Position = projectionMatrix * v; }
        else { vec3 a = iAxis.xyz, u; if (kind < 1.5) { u = cross(a, cameraPosition - iPos); u /= max(length(u), 1e-5); p = iPos + u * q.x * iBox.x + a * q.y * iBox.y; }
          else { u = normalize(abs(a.y) < .9 ? cross(a, vec3(0., 1., 0.)) : cross(a, vec3(1., 0., 0.))); vec3 w = cross(a, u); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * iBox.xy; p = iPos + u * q.x + w * q.y; }
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }
        float f = iBox.w; vec2 uv = position.xy * .97 + .5; vUv = (vec2(mod(f, 4.), 3. - floor(f / 4.)) + uv) / 4.; vC = iCol; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec4 vC; varying float vSolid; void main(){ float a = texture2D(map, vUv).r * vC.a; if (a < .004) discard; gl_FragColor = vec4(vC.rgb * a, min(1., a) * vSolid); }` });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh);
  // what is alive, packed to the front: a dead one's place is taken by the last
  const K = 22, P = new Float32Array(MAX * K); let n = 0, m = 0; // x y z, vx vy vz, ax ay az, w0 w1, h0 h1, turn, spin, frame, kind.solid, r g b, age, life; its alpha and drag in their own
  const al = new Float32Array(MAX), dr = new Float32Array(MAX), ink = { on: false, soft: false };
  function add(o) { let i = n; if (n >= MAX) i = Math.floor(Math.random() * MAX); else n++; const k = i * K, p = o.p, v = o.v, a = o.axis, c = o.c, kind = o.kind || 0; let solid = o.solid || 0, r = c.r, g = c.g, b = c.b, alpha = o.a ?? 1;
    // in a white room light adds nothing: it is laid over the wall, dark
    if (ink.on && !o.keep) { if (ink.soft) { const t = 0.4 / Math.max(r, g, b, 1e-3); r *= t; g *= t; b *= t; alpha *= 0.8; } else { r *= 0.2; g *= 0.2; b *= 0.2; } solid = 0.97; }
    P.set([p.x, p.y, p.z, v ? v.x : 0, v ? v.y : 0, v ? v.z : 0, a ? a.x : 0, a ? a.y : 0, a ? a.z : 0, o.w, o.w1 ?? o.w, o.h ?? o.w, o.h1 ?? o.w1 ?? o.h ?? o.w, o.turn ?? Math.random() * 6.283, o.spin || 0, o.f, kind + Math.min(0.97, solid), r, g, b, 0, o.life], k); al[i] = alpha; dr[i] = o.drag || 0; }
  function write(j, x, y, z, w, h, turn, f, ax, ay, az, kind, r, g, b, a) { iPos.array.set([x, y, z], j * 3); iBox.array.set([w, h, turn, f], j * 4); iAxis.array.set([ax, ay, az, kind], j * 4); iCol.array.set([r, g, b, a], j * 4); }
  const _d = new THREE.Vector3(), _m = new THREE.Vector3(), _v = new THREE.Vector3(), _p = new THREE.Vector3(), WHITE = new THREE.Color(1, 1, 1), _c = new THREE.Color();
  const api = { mesh, ink, get alive() { return n; },
    clear() { n = 0; geo.instanceCount = 0; },
    begin() { m = 0; },
    // a line drawn this frame only (a beam that lives in somebody's list)
    line(a, b, w, c, alpha, frame = F.beam) { if (m >= 200) return; _d.subVectors(b, a); const len = _d.length(); if (len < 1e-4) return; _d.divideScalar(len); _m.addVectors(a, b).multiplyScalar(0.5); const i = ink.on; write(m++, _m.x, _m.y, _m.z, w, len, 0, frame, _d.x, _d.y, _d.z, LINE + (i ? 0.97 : 0), i ? c.r * 0.25 : c.r, i ? c.g * 0.25 : c.g, i ? c.b * 0.25 : c.b, alpha); },
    end(dt) {
      for (let i = 0; i < n; i++) { const k = i * K; P[k + 20] += dt; const life = P[k + 21]; if (P[k + 20] >= life) { n--; if (i < n) { P.copyWithin(k, n * K, n * K + K); al[i] = al[n]; dr[i] = dr[n]; i--; } continue; }
        const u = P[k + 20] / life, e = 1 - (1 - u) * (1 - u), d = dr[i] ? Math.exp(-dr[i] * dt) : 1; let vx = P[k + 3] *= d, vy = P[k + 4] *= d, vz = P[k + 5] *= d; P[k] += vx * dt; P[k + 1] += vy * dt; P[k + 2] += vz * dt;
        if (m >= MAX) continue; const kind = P[k + 16]; let ax = P[k + 6], ay = P[k + 7], az = P[k + 8], w = P[k + 9] + (P[k + 10] - P[k + 9]) * e, h = P[k + 11] + (P[k + 12] - P[k + 11]) * e;
        if (kind >= 1 && kind < 2 && !ax && !ay && !az) { const s = Math.hypot(vx, vy, vz) || 1e-4; ax = vx / s; ay = vy / s; az = vz / s; h += s * 0.035; } // a spark: as long as it is fast
        write(m++, P[k], P[k + 1], P[k + 2], w, h, P[k + 13] + P[k + 14] * P[k + 20], P[k + 15], ax, ay, az, kind, P[k + 17], P[k + 18], P[k + 19], al[i] * (u < 0.6 ? 1 : (1 - u) / 0.4)); }
      geo.instanceCount = m; mesh.visible = m > 0; if (!m) return; for (const [a, s] of [[iPos, 3], [iBox, 4], [iAxis, 4], [iCol, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, m * s); a.needsUpdate = true; }
    },
    // the game's old spray, as sparks where it is quick and as glows where it is slow; big and slow is dust
    spray(p, v, c, size, life, count, spread) {
      for (let i = 0; i < count; i++) { _v.set(v.x + rnd(-1, 1) * spread * 1.4, v.y + rnd(-1, 1) * spread * 1.4, v.z + rnd(-1, 1) * spread * 1.4); const s = size * rnd(0.6, 1.4), l = life * rnd(0.6, 1.4);
        if (size > 0.6 && life > 0.8) add({ p, v: _v, c, f: Math.random() < 0.5 ? F.smoke : F.smoke2, w: s, w1: s * 2.2, life: l, a: 0.22, spin: rnd(-0.6, 0.6), drag: 1.2, solid: 0.3 });
        else if (spread > 1.1) add({ p, v: _v, c, f: F.streak, kind: LINE, w: s * 0.3, w1: s * 0.08, h: s * 0.5, h1: s * 0.2, life: l, drag: 1.5 }); else add({ p, v: _v, c, f: F.glow, w: s, w1: s * 0.4, life: l }); } },
    // a shot leaving a barrel at p along d. k: how big a gun
    muzzle(p, d, c, k = 1, own = false) { _c.copy(c).lerp(WHITE, 0.45).multiplyScalar(2.2); const s = own ? 0.34 * k : 0.9 * k;
      add({ p: _p.copy(p).addScaledVector(d, s * 0.42), axis: d, c: _c, kind: LINE, f: Math.random() < 0.5 ? F.flame : F.flame2, w: s * 0.62, w1: s * 0.4, h: s, h1: s * 1.25, life: 0.055 }); add({ p, c: _c, f: Math.random() < 0.5 ? F.flash : F.star, w: s * 0.85, w1: s * 1.15, life: 0.045 });
      for (let i = 0; i < 5 * k; i++) { _v.copy(d).multiplyScalar(rnd(6, 14)).add(_m.set(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2))); add({ p, v: _v, c: _c, f: F.streak, kind: LINE, w: 0.022, w1: 0.006, h: 0.05, h1: 0.02, life: rnd(0.07, 0.16), drag: 4 }); }
      add({ p, v: _v.copy(d).multiplyScalar(0.8), c: _c.copy(c).lerp(WHITE, 0.6).multiplyScalar(0.5), f: F.smoke2, w: s * 0.3, w1: s * 1.1, life: own ? 0.3 : 0.5, a: 0.13, spin: rnd(-1, 1), solid: 0.4 }); },
    // a shot landing on the room at p, n its face: a flash, sparks off the face, a puff, and a mark that glows and cools
    wall(p, n, c, k = 1) { _p.copy(p).addScaledVector(n, 0.04); _c.copy(c).lerp(WHITE, 0.5).multiplyScalar(2.4); add({ p: _p, c: _c, f: F.star, w: 0.75 * k, w1: 1.1 * k, life: 0.08 }); add({ p: _p, axis: n, c: _c.copy(c).multiplyScalar(1.6), kind: FLAT, f: F.ring, w: 0.15 * k, w1: 1.15 * k, life: 0.24, a: 0.7 });
      _c.copy(c).lerp(WHITE, 0.35).multiplyScalar(2.6); for (let i = 0; i < 11 * k; i++) { _v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).addScaledVector(n, 1.1).normalize().multiplyScalar(rnd(3, 9)); add({ p: _p, v: _v, c: _c, f: F.streak, kind: LINE, w: 0.05, w1: 0.012, h: 0.08, h1: 0.03, life: rnd(0.16, 0.42), drag: 2.5 }); }
      add({ p: _p, v: _v.copy(n).multiplyScalar(0.7), c: _c.setRGB(0.5, 0.56, 0.62), f: F.smoke, w: 0.25 * k, w1: 1 * k, life: 0.7, a: 0.26, spin: rnd(-0.8, 0.8), solid: 0.75 });
      add({ p: _p.copy(p).addScaledVector(n, 0.015), axis: n, c: _c.copy(c).multiplyScalar(1.1), kind: FLAT, f: F.mark, w: 0.42 * k, w1: 0.5 * k, life: 3.2, a: 0.75 }); },
    // ice breaking over a suit
    ice(p, c, k = 1) { _c.copy(c).multiplyScalar(1.5); add({ p, c: _c, f: F.burst, w: 0.5 * k, w1: 1.7 * k, life: 0.14 }); add({ p, c, f: F.debris, w: 0.4 * k, w1: 1.5 * k, life: 0.42, a: 0.8, spin: rnd(-1.5, 1.5) });
      for (let i = 0; i < 14 * k; i++) { _v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(1.5, 6.5)); add({ p, v: _v, c: _c, f: F.streak, kind: LINE, w: 0.07, w1: 0.02, h: 0.1, h1: 0.04, life: rnd(0.25, 0.6), drag: 2.2 }); }
      add({ p, c, f: F.smoke, w: 0.5 * k, w1: 1.7 * k, life: 0.8, a: 0.16, spin: rnd(-0.5, 0.5), solid: 0.4 }); },
    // a blade landing: kind 0 a cut, 1 a glance, 2 a clash
    cut(p, c, k = 1, kind = 0) { add({ p, c, f: kind === 2 ? F.flash : F.slash, w: 0.5 * k, w1: 1.6 * k, life: 0.13 }); add({ p, c, f: F.star, w: 0.7 * k, w1: 0.2 * k, life: 0.12 }); if (kind === 2) add({ p, c, f: F.arc, w: 0.6 * k, w1: 1.3 * k, life: 0.12, spin: 6 }); },
    // a freeze grenade: a flash, lightning, a shock ring out to its reach, shards, and a cold cloud that stays a moment
    blast(p, r, c) { _c.copy(c).lerp(WHITE, 0.3).multiplyScalar(1.1); add({ p, c: _c, f: F.glow, w: r * 0.4, w1: r * 1.3, life: 0.11, a: 0.8 }); add({ p, c: _c, f: F.flash, w: r * 0.8, w1: r * 1.9, life: 0.12 }); for (let i = 0; i < 3; i++) add({ p, c: _c, f: F.arc, w: r * 0.7, w1: r * rnd(1.2, 1.8), life: rnd(0.12, 0.28), a: 0.8, spin: rnd(-5, 5) });
      add({ p, c, f: F.ring, w: r * 0.2, w1: r * 2.05, life: 0.4, a: 0.85 }); add({ p, c, f: F.burst, w: r * 0.5, w1: r * 1.7, life: 0.24, a: 0.7 }); _c.multiplyScalar(1.8);
      for (let i = 0; i < 46; i++) { _v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(0.6, 1.5) * r * 3.4); add({ p, v: _v, c: _c, f: F.streak, kind: LINE, w: 0.1, w1: 0.02, h: 0.2, h1: 0.05, life: rnd(0.3, 0.75), drag: 3 }); }
      for (let i = 0; i < 11; i++) { _v.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(r * 1.1); add({ p, v: _v, c: _c.copy(c).lerp(WHITE, 0.3).multiplyScalar(0.55), f: i % 2 ? F.smoke : F.smoke2, w: r * 0.35, w1: r * rnd(0.9, 1.4), life: rnd(0.7, 1.5), a: 0.2, spin: rnd(-0.5, 0.5), drag: 2.4, solid: 0.5 }); } } };
  return api;
}
