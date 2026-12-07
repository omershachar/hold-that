#!/usr/bin/env node
// Every icon file, drawn from the mark in src/client/logo.js: `mise run icons` (or `node tools/icons.cjs`), then commit what changed in public/icons/.
//   icon.svg                the mark on its dark rounded tile: the page's icon, and the picture the sizes below are taken from
//   icon-<n>.png            48 to 1024 from icon.svg; 32 and 16 from the simplified drawings (LOGO_SMALL, LOGO_TINY), which stay crisp where the full figure thins out
//   icon-maskable-512.png   the tile to every edge with the mark inside the safe zone, for a launcher that cuts its own shape
//   icon.ico                16, 32, 48, 64, 128 as bitmaps and 256 as a PNG, which is what Windows and the installer read
// The desktop app takes all of these from here (desktop/package.json, desktop/prepare.cjs). It needs Playwright's Chromium, as the browser checks do, and nothing else.
//   --out <dir>   write somewhere else, to look before replacing the real ones
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..');
const at = process.argv.indexOf('--out'), DIR = at > 0 ? path.resolve(process.argv[at + 1]) : path.join(ROOT, 'public', 'icons');
const SIZES = [16, 32, 48, 64, 128, 180, 192, 256, 512, 1024], TINY = 16, SMALL = 32, ICO = [16, 32, 48, 64, 128, 256];
const HULL = '<defs><linearGradient id="hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3138"/><stop offset="1" stop-color="#0d1013"/></linearGradient></defs>';
// the tile: `box` units a side, its corners rounded by 22% (none for the maskable one), and the 64-unit mark set in from each edge by `inset` of the side
const tile = (box, drawing, { inset = 0.14, round = 0.22, grid = 64, title = '' } = {}) => { const k = box * (1 - 2 * inset) / grid, o = box * inset;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}">${title}${HULL}<rect width="${box}" height="${box}" rx="${+(box * round).toFixed(2)}" fill="url(#hull)"/><g transform="translate(${+o.toFixed(3)} ${+o.toFixed(3)}) scale(${+k.toFixed(5)})">${drawing}</g></svg>`; };
// a bitmap entry of an .ico: the header, the pixels bottom row first as BGRA, and a transparency mask of zeros (the alpha channel says it all)
const dib = (n, rgba) => { const head = Buffer.alloc(40), px = Buffer.alloc(n * n * 4), mask = Buffer.alloc(Math.ceil(n / 32) * 4 * n);
  head.writeUInt32LE(40, 0); head.writeInt32LE(n, 4); head.writeInt32LE(n * 2, 8); head.writeUInt16LE(1, 12); head.writeUInt16LE(32, 14); head.writeUInt32LE(px.length + mask.length, 20);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const s = (y * n + x) * 4, d = ((n - 1 - y) * n + x) * 4; px[d] = rgba[s + 2]; px[d + 1] = rgba[s + 1]; px[d + 2] = rgba[s]; px[d + 3] = rgba[s + 3]; }
  return Buffer.concat([head, px, mask]); };
const ico = parts => { const head = Buffer.alloc(6 + 16 * parts.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(parts.length, 4); let off = head.length;
  parts.forEach(({ n, data }, i) => { const e = 6 + 16 * i; head[e] = n & 255; head[e + 1] = n & 255; head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(data.length, e + 8); head.writeUInt32LE(off, e + 12); off += data.length; });
  return Buffer.concat([head, ...parts.map(p => p.data)]); };
(async () => {
  const { LOGO_DRAWING, LOGO_SMALL, LOGO_TINY } = await import('../src/client/logo.js');
  // a file has no style sheet behind it: the tokens become the colours they name there
  const css = fs.readFileSync(path.join(ROOT, 'src', 'client', 'style.css'), 'utf8');
  const flat = s => s.replace(/var\(--([\w-]+)\)/g, (m, t) => { const v = css.match(new RegExp(`--${t}:\\s*(#[0-9a-fA-F]+)`)); if (!v) throw new Error(`icons: style.css has no colour for --${t}`); return v[1]; });
  const full = tile(512, flat(LOGO_DRAWING), { title: '<title>Hold That</title>' }), small = tile(16, flat(LOGO_SMALL), { inset: 0, grid: 16 }), tiny = tile(16, flat(LOGO_TINY), { inset: 0, grid: 16 }), mask = tile(512, flat(LOGO_DRAWING), { inset: 0.2, round: 0 });
  fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(path.join(DIR, 'icon.svg'), full + '\n');
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const shot = async (svg, size, file, clear = true) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<html><body style="margin:0;background:${clear ? 'transparent' : '#0d1013'}">${svg.replace('<svg ', `<svg style="display:block" width="${size}" height="${size}" `)}</body></html>`);
    await page.screenshot({ path: path.join(DIR, file), omitBackground: clear });
  };
  for (const s of SIZES) await shot(s <= TINY ? tiny : s <= SMALL ? small : full, s, `icon-${s}.png`);
  await shot(mask, 512, 'icon-maskable-512.png', false);
  // the .ico's bitmaps need the pixels themselves: the browser that drew a PNG reads it back
  const pixels = (n, b64) => page.evaluate(async ({ n, b64 }) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = new OffscreenCanvas(n, n).getContext('2d'); c.drawImage(im, 0, 0); return Array.from(c.getImageData(0, 0, n, n).data); }, { n, b64 });
  const parts = []; for (const n of ICO) { const png = fs.readFileSync(path.join(DIR, `icon-${n}.png`)); parts.push({ n, data: n >= 256 ? png : dib(n, await pixels(n, png.toString('base64'))) }); }
  fs.writeFileSync(path.join(DIR, 'icon.ico'), ico(parts));
  await browser.close();
  console.log(`icons: icon.svg, ${SIZES.length} sizes (${SIZES.filter(s => s <= SMALL).join(' and ')} from the simplified drawings), icon-maskable-512.png and icon.ico (${ICO.join(', ')}) in ${path.relative(process.cwd(), DIR) || '.'}`);
})().catch(e => { console.error(e); process.exit(1); });
