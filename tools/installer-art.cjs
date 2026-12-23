#!/usr/bin/env node
// The Windows installer's pictures, drawn from desktop/art/kick.png (a picture taken in the game) into desktop/art/*.bmp: `node tools/installer-art.cjs`, then commit what changed.
//   welcome.bmp   the first page, edge to edge, with the game's name in it (desktop/installer.nsh lays it there)
//   side.bmp      the strip beside the last page, and beside the uninstaller's
//   header.bmp    the corner of the pages between
// The sizes are the installer window's own at 96 dots an inch: it is not a DPI-aware program, so Windows does any scaling after it. NSIS reads plain 24-bit bitmaps and nothing newer.
// DARK is MUI_BGCOLOR in desktop/installer.nsh: the pictures fade into it, so the two stay the same.
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const ART = path.join(__dirname, '..', 'desktop', 'art'), FONT = path.join(__dirname, '..', 'node_modules', '@fontsource', 'big-shoulders-display', 'files', 'big-shoulders-display-latin-900-normal.woff2');
const DARK = '#080a12';
const data = (f, type) => `data:${type};base64,${fs.readFileSync(f).toString('base64')}`;
// scale: the picture's height over the box's; x, y: the picture's point (in its own 1920 by 940) that sits at the box's top left
const PICTURES = [
  { file: 'welcome.bmp', w: 497, h: 314, scale: 314 / 940, x: 395, y: 0, over: '<b style="right:26px;top:22px;font-size:66px">HOLD<br>THAT</b>' },
  { file: 'side.bmp', w: 164, h: 314, scale: 0.45, x: 655, y: 215, over: `<i style="background:linear-gradient(90deg,transparent 70%,${DARK})"></i>` },
  { file: 'header.bmp', w: 150, h: 57, scale: 0.2, x: 560, y: 235, over: `<i style="background:linear-gradient(90deg,${DARK},transparent 35%)"></i>` },
];
// 24-bit, bottom row first, each row padded to four bytes
function bmp(w, h, rgba) {
  const row = Math.ceil(w * 3 / 4) * 4, out = Buffer.alloc(54 + row * h);
  out.write('BM'); out.writeUInt32LE(out.length, 2); out.writeUInt32LE(54, 10); out.writeUInt32LE(40, 14); out.writeInt32LE(w, 18); out.writeInt32LE(h, 22); out.writeUInt16LE(1, 26); out.writeUInt16LE(24, 28); out.writeUInt32LE(row * h, 34); out.writeInt32LE(3780, 38); out.writeInt32LE(3780, 42);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = (y * w + x) * 4, d = 54 + (h - 1 - y) * row + x * 3; out[d] = rgba[s + 2]; out[d + 1] = rgba[s + 1]; out[d + 2] = rgba[s]; }
  return out;
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] }), page = await browser.newPage({ deviceScaleFactor: 1 });
  const kick = data(path.join(ART, 'kick.png'), 'image/png'), font = data(FONT, 'font/woff2');
  for (const p of PICTURES) {
    await page.setViewportSize({ width: p.w, height: p.h });
    await page.setContent(`<style>@font-face{font-family:D;src:url(${font})}body{margin:0;background:${DARK};overflow:hidden}img{position:absolute;left:${-p.x * p.scale}px;top:${-p.y * p.scale}px;width:${1920 * p.scale}px}i{position:absolute;inset:0}b{position:absolute;font:900 60px/.86 D;color:#fff;text-align:right;letter-spacing:.01em}</style><img src="${kick}">${p.over}`);
    await page.evaluate(() => Promise.all([document.fonts.load('900 60px D'), document.images[0].decode()]));
    const png = (await page.screenshot()).toString('base64');
    const px = await page.evaluate(async b => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return Array.from(g.getImageData(0, 0, c.width, c.height).data); }, png);
    fs.writeFileSync(path.join(ART, p.file), bmp(p.w, p.h, px)); console.log(`desktop/art/${p.file} ${p.w}x${p.h}`);
  }
  await browser.close();
})();
