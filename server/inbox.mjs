// The inbox: a folder a report (report.json, brief.md, shot.jpg, voice.webm, status.json). The server files what is sent to it, and
// tools/inbox.mjs what a player of the desktop game sent the owner as a file: both come through here, and both were checked by cleanReport first.
import fs from 'node:fs';
import path from 'node:path';
import { reportId, briefOf, weightOf, voiceBytes } from '../src/net/report.js';

export const INBOX_MB = 200; // what the whole inbox may hold: a full one refuses, it does not fill the host's disk
const bytes = d => Buffer.from(d.slice(d.indexOf(',') + 1), 'base64');
const fsp = fs.promises, exists = f => fsp.access(f).then(() => true, () => false);
// async: the room server steps every battle on this thread, and reading the whole inbox's folders synchronously stalled them all
async function sizeOf(dir) { let n = 0; for (const e of await fsp.readdir(dir, { withFileTypes: true, recursive: true })) if (e.isFile()) n += (await fsp.stat(path.join(e.parentPath, e.name))).size; return n; }

// the id it was filed under, or null when the inbox is full. Rejects when the folder cannot be written
export async function keepReport(inbox, r, { maxMb = INBOX_MB } = {}) {
  await fsp.mkdir(inbox, { recursive: true }); const { shot, voice, ...rest } = r, parts = { 'shot.jpg': shot && bytes(shot), 'voice.webm': voice && bytes(voice) };
  if (await sizeOf(inbox) + Object.values(parts).reduce((n, b) => n + (b ? b.length : 0), 0) > maxMb * 1024 * 1024) return null;
  let id = reportId(); while (await exists(path.join(inbox, id))) id = reportId();
  const dir = path.join(inbox, id), weight = weightOf(r.text, voiceBytes(voice)); await fsp.mkdir(dir);
  for (const [name, b] of Object.entries(parts)) if (b) await fsp.writeFile(path.join(dir, name), b);
  await fsp.writeFile(path.join(dir, 'report.json'), JSON.stringify({ id, at: new Date().toISOString(), weight, ...rest, shot: !!shot, voice: !!voice }, null, 2));
  await fsp.writeFile(path.join(dir, 'brief.md'), briefOf(id, { ...r, weight })); await fsp.writeFile(path.join(dir, 'status.json'), JSON.stringify({ status: 'new' }));
  return id;
}
