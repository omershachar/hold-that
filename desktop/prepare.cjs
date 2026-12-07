#!/usr/bin/env node
// Copy the built web game (../dist, from `npm run build` at the repo root) into app/, which is what the
// desktop app loads and what electron-builder packages.
const fs = require('node:fs'), path = require('node:path');
const src = path.join(__dirname, '..', 'dist'), dst = path.join(__dirname, 'app');
if (!fs.existsSync(path.join(src, 'index.html'))) { console.error('No ../dist: run `npm run build` at the repository root first.'); process.exit(1); }
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
fs.rmSync(path.join(dst, 'sw.js'), { force: true }); // the app is already offline; no service worker
// Linux desktops pick an icon size from the hicolor theme: give them every standard size, named NxN.png
const icons = path.join(__dirname, 'build', 'icons'); fs.rmSync(icons, { recursive: true, force: true }); fs.mkdirSync(icons, { recursive: true });
for (const n of [16, 32, 48, 64, 128, 256, 512, 1024]) fs.copyFileSync(path.join(dst, 'icons', `icon-${n}.png`), path.join(icons, `${n}x${n}.png`));
// where this build looks for updates: BATTLEROOM_UPDATES_URL, else `updates.url` in package.json, else nowhere (main.cjs reads feed.json)
const url = process.env.BATTLEROOM_UPDATES_URL ?? require('./package.json').updates.url;
fs.writeFileSync(path.join(__dirname, 'feed.json'), JSON.stringify({ url }) + '\n');
console.log(`copied ${src} -> ${dst}; updates from ${url || 'nowhere'}`);
