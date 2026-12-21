// The back of the menu: a battle flown into from the title (O) keeps the menu where it was, as a pane in the room. Seen from the battle it is its back;
// fly through it from that side and you are on the title again, the camera easing from where you crossed to where the menu was and on into the title's own camera.
// "Where it was" is the title camera at the moment O was pressed (or, after a fly-out through the wall, the next title camera at that moment): the title camera goes on moving, the pane stays.
// The page's own, never the world's: no command, no event, and only for a ghost in a battle of your own come into from the title (main.js). The maths takes plain arrays, so node --test runs it
import * as THREE from 'three';

export const MENU_BACK = { d: 3, margin: 0.6, armAfter: 1.2, toPane: 0.4, toTitle: 1.6 };

const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion(), _c = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3();
// the pane in front of a camera at p turned by q (a camera looks down its -z), as big as the view at that distance: centre, forward (from the camera, through the pane), right, up, half width and height
export function paneOf(p, q, fov, aspect, d = MENU_BACK.d) {
  _q.fromArray(q); const f = _f.set(0, 0, -1).applyQuaternion(_q).toArray(), r = _r.set(1, 0, 0).applyQuaternion(_q).toArray(), u = _u.set(0, 1, 0).applyQuaternion(_q).toArray();
  const hh = d * Math.tan(fov * Math.PI / 360); return { c: p.map((v, i) => v + f[i] * d), f, r, u, hw: hh * aspect, hh };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// a ghost that went from a to b went through the pane from the battle's side (beyond it, along f) to the menu's: the crossing point inside the pane, with a margin
export function through(pane, a, b, m = MENU_BACK.margin) {
  const sa = dot(a.map((v, i) => v - pane.c[i]), pane.f), sb = dot(b.map((v, i) => v - pane.c[i]), pane.f); if (!(sa > 0 && sb <= 0)) return false;
  const k = sa / (sa - sb), x = a.map((v, i) => v + (b[i] - v) * k - pane.c[i]); return Math.abs(dot(x, pane.r)) <= pane.hw + m && Math.abs(dot(x, pane.u)) <= pane.hh + m;
}
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

// what the pane shows: the menu itself, as it stood on the screen when O was pressed. menuShot reads the title's words where they are drawn (their places, fonts and colours),
// its bars and its pictures; paint draws that into a canvas, a front and a back (the same picture dimmed, as glass seen from behind, with one word that reads the right way from there)
export function menuShot(root, back) {
  const S = { W: innerWidth, H: innerHeight, texts: [], bars: [], pics: [], back }; if (!root) return S;
  const seen = el => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return null; const c = getComputedStyle(el); return c.visibility === 'hidden' || +c.opacity === 0 ? null : r; };
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = n.textContent.replace(/\s+/g, ' ').trim(), el = n.parentElement; if (!t || !el || el.closest('.vh,[hidden],template,svg') || !seen(el)) continue;
    range.selectNodeContents(n); const r = range.getBoundingClientRect(); if (r.width < 1) continue; const c = getComputedStyle(el);
    S.texts.push({ t: c.textTransform === 'uppercase' ? t.toUpperCase() : t, x: r.left, y: r.top, h: r.height, font: `${c.fontStyle} ${c.fontWeight} ${c.fontSize} ${c.fontFamily}`, ls: c.letterSpacing, color: c.color });
  }
  for (const el of root.querySelectorAll('*')) { if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue; const c = getComputedStyle(el), bw = parseFloat(c.borderLeftWidth); if (bw >= 2 && c.borderLeftStyle !== 'none' && !/rgba\(.*,\s*0\)/.test(c.borderLeftColor)) { const r = seen(el); if (r) S.bars.push({ x: r.left, y: r.top, w: bw, h: r.height, color: c.borderLeftColor }); } }
  // the pictures (the logo, the icons): each drawn with the colours the page gives it, since a picture taken out of the page keeps no style sheet
  for (const svg of root.querySelectorAll('svg')) { const r = seen(svg); if (!r) continue; const k = svg.cloneNode(true), src = [svg, ...svg.querySelectorAll('*')], dst = [k, ...k.querySelectorAll('*')];
    src.forEach((e, i) => { const c = getComputedStyle(e); dst[i].setAttribute('style', `color:${c.color};fill:${c.fill};stroke:${c.stroke};stroke-width:${c.strokeWidth};opacity:${c.opacity};stroke-linecap:${c.strokeLinecap};stroke-linejoin:${c.strokeLinejoin}`); });
    k.setAttribute('width', r.width); k.setAttribute('height', r.height); if (!k.getAttribute('xmlns')) k.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    S.pics.push({ x: r.left, y: r.top, w: r.width, h: r.height, src: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(k)) }); }
  return S;
}
function css(n, d) { try { return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d; } catch (e) { return d; } }
function paint(S, back, W = 1600) {
  const H = Math.round(W * S.H / S.W), k = W / S.W, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), text = css('--text', '#dde4e8');
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const glass = () => { g.clearRect(0, 0, W, H); g.fillStyle = css('--hull', '#101316'); g.globalAlpha = back ? 0.62 : 0.28; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    // a thin edge and a bracket at each corner: a screen, found from across the room
    g.strokeStyle = text; g.globalAlpha = 0.3; g.lineWidth = 3; g.strokeRect(4, 4, W - 8, H - 8); g.globalAlpha = 0.9; g.lineWidth = 8; const c = H * 0.08;
    for (const [x, y, sx, sy] of [[6, 6, 1, 1], [W - 6, 6, -1, 1], [6, H - 6, 1, -1], [W - 6, H - 6, -1, -1]]) { g.beginPath(); g.moveTo(x, y + sy * c); g.lineTo(x, y); g.lineTo(x + sx * c, y); g.stroke(); } g.globalAlpha = 1; };
  const words = () => { g.globalAlpha = back ? 0.55 : 1; for (const b of S.bars) { g.fillStyle = b.color; g.fillRect(b.x * k, b.y * k, Math.max(2, b.w * k), b.h * k); }
    g.textBaseline = 'middle'; for (const s of S.texts) { g.font = s.font.replace(/([\d.]+)px/, (_, n) => `${(+n * k).toFixed(1)}px`); try { g.letterSpacing = s.ls === 'normal' ? '0px' : `${(parseFloat(s.ls) * k).toFixed(2)}px`; } catch (e) { } g.fillStyle = s.color; g.fillText(s.t, s.x * k, (s.y + s.h / 2) * k); } g.globalAlpha = 1; };
  const label = () => { if (!back) return; g.save(); g.translate(W, 0); g.scale(-1, 1); g.font = `900 ${Math.round(H * 0.12)}px ${css('--display', 'Impact, sans-serif')}`; g.fillStyle = text; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = 0.92; g.fillText(S.back.toUpperCase(), W / 2, H / 2); g.restore(); };
  const imgs = []; const draw = () => { glass(); words(); g.globalAlpha = back ? 0.55 : 1; for (const [p, im] of imgs) if (im.complete && im.naturalWidth) g.drawImage(im, p.x * k, p.y * k, p.w * k, p.h * k); g.globalAlpha = 1; label(); t.needsUpdate = true; };
  for (const p of S.pics) { const im = new Image(); im.onload = draw; im.src = p.src; imgs.push([p, im]); }
  draw(); return t;
}

export function makeMenuBack(scene) {
  const M = { pane: null, at: null, t: 0, armed: false, group: null, hand: null };
  function drop() { if (!M.group) return; scene.remove(M.group); for (const m of M.group.children) { m.material.map && m.material.map.dispose(); m.material.dispose(); m.geometry.dispose(); } M.group = null; }
  return {
    // O pressed: the menu stays where the camera was (p, q, its fov and the screen's shape); shot: what it showed (menuShot)
    place(p, q, fov, aspect, shot) {
      drop(); M.pane = paneOf(p, q, fov, aspect); M.at = { p: [...p], q: [...q], fov }; M.t = 0; M.armed = false; M.hand = null;
      const geo = new THREE.PlaneGeometry(M.pane.hw * 2, M.pane.hh * 2), mat = (back) => new THREE.MeshBasicMaterial({ map: paint(shot, back), transparent: true, depthWrite: false, toneMapped: false, side: back ? THREE.BackSide : THREE.FrontSide });
      M.group = new THREE.Group(); M.group.add(new THREE.Mesh(geo, mat(false)), new THREE.Mesh(geo.clone(), mat(true))); M.group.position.fromArray(M.pane.c); M.group.quaternion.fromArray(q); M.group.renderOrder = 5; scene.add(M.group);
    },
    hide() { drop(); M.pane = null; },
    // shown only while it counts (main.js: a ghost in a battle come into from the title)
    show(on) { if (M.group) M.group.visible = !!on; },
    // each frame the ghost flies: true when it went through from the battle's side. Not in its first moment, so turning round where the menu was is not a way straight back
    crossed(a, b, dt) { if (!M.pane) return false; M.t += dt; if (M.t < MENU_BACK.armAfter) return false; return through(M.pane, a, b); },
    // through it: the title's camera is taken from here, from where he crossed to where the menu was, and from there into the title's own
    handOff(p, q, fov) { if (!M.at) return; M.hand = { p: [...p], q: [...q], fov, at: M.at, t: 0 }; drop(); M.pane = null; },
    // after the title's camera has been set this frame: the hand-off over it, while it lasts
    titleCam(cam, dt) {
      const h = M.hand; if (!h) return; h.t += dt; const A = MENU_BACK.toPane, B = MENU_BACK.toTitle;
      if (h.t < A) { const e = ease(h.t / A); cam.position.fromArray(h.p).lerp(_c.fromArray(h.at.p), e); cam.quaternion.fromArray(h.q).slerp(_q.fromArray(h.at.q), e); cam.fov = h.fov + (h.at.fov - h.fov) * e; }
      else { const e = ease((h.t - A) / B); _x.copy(cam.position); _q.copy(cam.quaternion); const fv = cam.fov; cam.position.fromArray(h.at.p).lerp(_x, e); cam.quaternion.fromArray(h.at.q).slerp(_q, e); cam.fov = h.at.fov + (fv - h.at.fov) * e; if (h.t >= A + B) M.hand = null; }
      cam.updateProjectionMatrix();
    },
    get on() { return !!M.pane; }, get handing() { return !!M.hand; }, get pane() { return M.pane; },
  };
}
