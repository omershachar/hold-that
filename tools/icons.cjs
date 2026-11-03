#!/usr/bin/env node
// Rasterize public/icons/icon.svg into every PNG size the web app, the desktop app and installers use,
// with a real browser engine (gradients and glow need one). Needs Playwright and a Chromium:
//   npx playwright install chromium   (once), then: node tools/icons.cjs
// then: convert public/icons/icon-{16,32,48,64,128,256}.png public/icons/icon.ico   (ImageMagick)
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const DIR = path.join(__dirname, '..', 'public', 'icons');
const svg = fs.readFileSync(path.join(DIR, 'icon.svg'), 'utf8');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const shot = async (size, file, pad = 0, bg = 'transparent') => {
    await page.setViewportSize({ width: size, height: size });
    const inner = size - 2 * pad;
    await page.setContent(`<html><body style="margin:0;background:${bg}"><div style="width:${size}px;height:${size}px;display:grid;place-items:center"><div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></div></body></html>`);
    await page.screenshot({ path: path.join(DIR, file), omitBackground: bg === 'transparent' });
  };
  for (const s of [16, 32, 48, 64, 128, 180, 192, 256, 512, 1024]) await shot(s, `icon-${s}.png`);
  await shot(512, 'icon-maskable-512.png', 51, '#101316'); // maskable: the art inside the 80% safe zone
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
