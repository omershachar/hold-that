// The Steel Cube's military look, in numbers: the colour grade drawn over the picture, where the warm work-light pools fall on the walls, and where the
// sector stencils are painted. No DOM and no WebGL here, so node --test can read it; steelpaint.js paints the textures and render.js builds the meshes

// the grade: sharpen, saturation, teal shadows and warm highlights, an S-curve of contrast, a vignette and a little grain. It runs after the output pass,
// on the picture already toned and in the screen's colours. `on` 0 passes the picture through untouched
export const GRADE_SHADER = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 px; uniform float t, on, sharpen, sat, con, teal, warm, vig, grain; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + t) * 43758.5453); }
  void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; if (on < .5) { gl_FragColor = vec4(c,1.); return; }
    vec3 n = texture2D(tDiffuse, vUv + vec2(px.x,0.)).rgb + texture2D(tDiffuse, vUv - vec2(px.x,0.)).rgb + texture2D(tDiffuse, vUv + vec2(0.,px.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.,px.y)).rgb;
    c = clamp(c + (c - n * .25) * sharpen, 0., 1.);
    float l = dot(c, vec3(.2126,.7152,.0722)); c = mix(vec3(l), c, sat);
    c += mix(vec3(-.012,.012,.022) * teal, vec3(.03,.012,-.02) * warm, smoothstep(.15,.75,l));
    c = mix(c, c*c*(3.-2.*c), con);
    vec2 d = vUv - .5; c *= 1. - dot(d,d) * vig; c += (h(vUv*1000.) - .5) * grain;
    gl_FragColor = vec4(c, 1.); }`,
};
export const GRADE_KEYS = ['sharpen', 'sat', 'con', 'teal', 'warm', 'vig', 'grain'];
// the uniform values a room's grade entry gives: a room with none is passed through (on 0), whatever the other numbers were
export function gradeValues(grade) {
  const v = { on: grade ? 1 : 0 }; for (const k of GRADE_KEYS) v[k] = grade && Number.isFinite(grade[k]) ? grade[k] : 0; return v;
}

// the sodium work lights: each pool is a soft ellipse on one wall, brightest near its lamp. `wall` is the axis and sign of the wall ('+x' is the x = +h wall),
// `at` the pool's centre in the wall's other two axes in the order x, y, z with the wall's own axis left out, `r` its two radii in metres, `k` its strength.
// Kept off the middle of the gate walls (the gates) and out of the corners, and never where a whole wall goes dark: a pool only adds light
export const POOLS = [
  { wall: '-x', at: [-22, -30], r: [16, 13], k: 1.1 }, { wall: '-x', at: [26, 28], r: [15, 12], k: 1.0 },
  { wall: '+x', at: [22, -26], r: [16, 13], k: 1.1 }, { wall: '+x', at: [-26, 32], r: [15, 12], k: 1.0 },
  { wall: '+y', at: [-30, -12], r: [15, 15], k: 0.9 }, { wall: '+y', at: [30, 22], r: [15, 15], k: 0.9 },
  { wall: '-y', at: [26, -22], r: [15, 15], k: 0.9 }, { wall: '-y', at: [-26, 24], r: [15, 15], k: 0.9 },
  { wall: '-z', at: [-36, 28], r: [13, 11], k: 0.8 }, { wall: '+z', at: [36, -28], r: [13, 11], k: 0.8 },
];
const AX = { x: 0, y: 1, z: 2 };
// the two in-wall axes of a wall, in order: x walls run (y, z), y walls (x, z), z walls (x, y)
export const wallAxes = wall => [0, 1, 2].filter(a => a !== AX[wall[1]]);
// how much pool light reaches the point p ([x, y, z]) on the cube's wall at half-size h: 0 away from every pool, up to about 1.3 in a hot spot.
// The lamp hangs above each pool (toward + on the wall's second axis), so the light is brightest at the top of the ellipse and fades down it
export function poolAt(p, h, pools = POOLS) {
  let sum = 0;
  for (const P of pools) {
    const a = AX[P.wall[1]], s = P.wall[0] === '+' ? 1 : -1; if (Math.abs(p[a] - s * h) > 0.5) continue;
    const [u, v] = wallAxes(P.wall), du = (p[u] - P.at[0]) / P.r[0], dv = (p[v] - P.at[1]) / P.r[1], d = Math.hypot(du, dv); if (d >= 1) continue;
    const f = 1 - d * d, hot = 1 + 0.35 * Math.max(0, dv); sum += P.k * f * f * hot;
  }
  return sum;
}
// where the lamp of each pool hangs: on the wall, above the ellipse's top edge, in world metres
export const lampOf = (P, h) => { const p = [0, 0, 0], [u, v] = wallAxes(P.wall); p[AX[P.wall[1]]] = (P.wall[0] === '+' ? 1 : -1) * h; p[u] = P.at[0]; p[v] = P.at[1] + P.r[1] * 0.95; return p; };

// sector stencils, worn paint on the side walls: text, wall, centre in the wall's two axes (as POOLS), size in metres. Read the right way round from inside
export const STENCILS = [
  { text: 'B2', wall: '-x', at: [8, -22], size: 20 }, { text: 'B3', wall: '+x', at: [-8, 20], size: 20 },
  { text: 'B1', wall: '+y', at: [18, -34], size: 18 }, { text: 'B4', wall: '-y', at: [-18, 34], size: 18 },
];
