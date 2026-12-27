// Everyone's default settings (src/net/share.js), one file the host sets from the game: everyone.json in the Board's folder. Who may set it is server/app.mjs's to say.
import fs from 'node:fs';
import path from 'node:path';
import { cleanShare } from '../src/net/share.js';

export function createSetup(dir) {
  const file = path.join(dir, 'everyone.json'); let setup = null;
  try { if (fs.existsSync(file)) setup = cleanShare(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch (e) { console.error(`everyone.json could not be read, so the game's own defaults stand: ${e.message}`); }
  return { get: () => setup, set(v) { fs.mkdirSync(dir, { recursive: true }); if (v) { fs.writeFileSync(file + '.new', JSON.stringify(v, null, 1)); fs.renameSync(file + '.new', file); } else fs.rmSync(file, { force: true }); setup = v; } };
}
