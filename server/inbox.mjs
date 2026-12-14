// The inbox: a folder a report (report.json, brief.md, shot.jpg, voice.webm, status.json). The server files what is sent to it, and
// tools/inbox.mjs what a player of the desktop game sent the owner as a file: both come through here, and both were checked by cleanReport first.
import fs from 'node:fs';
import path from 'node:path';
import { reportId, briefOf } from '../src/net/report.js';

export const INBOX_MB = 200; // what the whole inbox may hold: a full one refuses, it does not fill the host's disk
const bytes = d => Buffer.from(d.slice(d.indexOf(',') + 1), 'base64');
function sizeOf(dir) { let n = 0; for (const e of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) if (e.isFile()) n += fs.statSync(path.join(e.parentPath, e.name)).size; return n; }

// the id it was filed under, or null when the inbox is full. Throws when the folder cannot be written
export function keepReport(inbox, r, { maxMb = INBOX_MB } = {}) {
  fs.mkdirSync(inbox, { recursive: true }); const { shot, voice, ...rest } = r, parts = { 'shot.jpg': shot && bytes(shot), 'voice.webm': voice && bytes(voice) };
  if (sizeOf(inbox) + Object.values(parts).reduce((n, b) => n + (b ? b.length : 0), 0) > maxMb * 1024 * 1024) return null;
  let id = reportId(); while (fs.existsSync(path.join(inbox, id))) id = reportId();
  const dir = path.join(inbox, id); fs.mkdirSync(dir);
  for (const [name, b] of Object.entries(parts)) if (b) fs.writeFileSync(path.join(dir, name), b);
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify({ id, at: new Date().toISOString(), ...rest, shot: !!shot, voice: !!voice }, null, 2));
  fs.writeFileSync(path.join(dir, 'brief.md'), briefOf(id, r)); fs.writeFileSync(path.join(dir, 'status.json'), JSON.stringify({ status: 'new' }));
  return id;
}
