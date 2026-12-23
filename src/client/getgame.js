// The download panel behind What's new (getpanel.js draws it): which files a version has, what the visitor's computer is, the steps
// that install it, and what to know about an older one. The list itself is installers.js. No DOM here: node --test loads it (test/getgame.test.mjs).
import { INSTALLERS } from './installers.js';
import { WORDS } from './words.js';

const RELEASES = 'https://github.com/omershachar/hold-that/releases/download';
// each file an installer comes as: the end of its name (artifactName in desktop/package.json) and whose computer it is for
export const FILES = { win: { end: 'win-x64.exe', system: 'win' }, appimage: { end: 'linux-x86_64.AppImage', system: 'linux' }, deb: { end: 'linux-amd64.deb', system: 'linux' }, mac: { end: 'mac-arm64.dmg', system: 'mac' } };
export const fileOf = (v, kind) => `HoldThat-${v}-${FILES[kind].end}`;
export const linkOf = (v, kind) => `${RELEASES}/v${v}/${fileOf(v, kind)}`;
export const kindsOf = row => Object.keys(FILES).filter(k => k in row);
// below 0, 0 or above 0, as sort wants it
export const byVersion = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
// a version's row, or null: it has no installer, or it is newer than this page (listed before its release, so its file may not be there yet)
export const rowOf = (v, current, rows = INSTALLERS) => byVersion(v, current) > 0 ? null : rows.find(r => r.v === v) || null;

// whose computer this is: 'win', 'linux', 'mac', 'phone' (a tablet too), or null when it does not say. An iPad says it is a Mac, with fingers; a phone asked for the desktop page says it is Linux, with no mouse (coarse)
export function visitorSystem({ userAgent: ua = '', maxTouchPoints: fingers = 0 } = {}, coarse = false) {
  if (/Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua) && !/Windows NT/.test(ua)) return 'phone';
  if (/Windows/.test(ua)) return 'win';
  if (/CrOS/.test(ua)) return null;
  if (/Mac/.test(ua)) return fingers > 1 ? 'phone' : 'mac';
  if (/Linux|X11/.test(ua)) return coarse ? 'phone' : 'linux';
  return null;
}
// the file lit when the panel opens: the visitor's own, the .deb where the browser names a system that takes it, else the first there is
export function firstKind(row, system, ua = '') { const kinds = kindsOf(row), own = kinds.filter(k => FILES[k].system === system); return own.includes('deb') && /Ubuntu|Debian/i.test(ua) ? 'deb' : own[0] || kinds[0]; }
// a file's size as a browser counts it. The newest release's is not known until it is up (tools/installers-list.mjs): then the last known one, said as "about"
export function sizeOf(row, kind, rows = INSTALLERS) { const known = row[kind] || (rows.find(r => r[kind]) || {})[kind]; return known ? (row[kind] ? WORDS.get.size : WORDS.get.about)(Math.round(known / 1e6)) : ''; }

// everything the panel says, as plain data. at: { v, current (this page's version), protocol (what today's servers speak), system, kind }
export function panelOf({ v, current, protocol, system, kind }, rows = INSTALLERS) {
  const W = WORDS.get, row = rowOf(v, current, rows); if (!row) return null;
  if (system === 'phone') return { v, phone: true };
  const kinds = kindsOf(row), at = kinds.includes(kind) ? kind : firstKind(row, system), out = rows.filter(r => byVersion(r.v, current) <= 0), older = out.some(r => byVersion(r.v, v) > 0);
  const own = r => kindsOf(r).some(k => FILES[k].system === system), last = system && !own(row) ? out.filter(own).sort((a, b) => byVersion(b.v, a.v))[0] : null;
  return { v, phone: false, kinds, kind: at, href: linkOf(v, at), file: fileOf(v, at), size: sizeOf(row, at, rows),
    missing: system && !own(row) ? W.missing({ system: W.systems[system], last: last ? last.v : null }) : '',
    steps: W.steps[at](fileOf(v, at)),
    // (the AppImage is one file that installs nothing: it stands beside the others and shares their saves)
    know: [at === 'appimage' ? W.beside : W.replaces, older ? W.savesOlder : W.saves, ...(older && row.p && row.p !== protocol ? [W.offline] : []), W.noUpdate] };
}
