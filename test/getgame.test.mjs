// The download panel behind What's new: which files a version has, whose computer it is, and that what the panel says is true of what is built.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FILES, byVersion, fileOf, firstKind, kindsOf, linkOf, panelOf, rowOf, sizeOf, visitorSystem } from '../src/client/getgame.js';
import { INSTALLERS, NO_INSTALLER, SINCE } from '../src/client/installers.js';
import { NEWS } from '../src/client/news.js';
import { WORDS } from '../src/client/words.js';
import { listOf } from '../tools/installers-list.mjs';

const desktop = JSON.parse(readFileSync(new URL('../desktop/package.json', import.meta.url), 'utf8'));
const ROWS = [{ v: '0.9.0', p: 3, win: 170e6 }, { v: '0.8.0', p: 2, win: 160e6, appimage: 165e6, deb: 140e6, mac: 175e6 }];
const at = (o = {}) => panelOf({ v: '0.9.0', current: '0.9.0', protocol: 3, system: 'win', kind: null, ...o }, ROWS);

test('every version in What\'s new since the list began has its installer listed, or is said to have none', () => {
  for (const { v } of NEWS) if (byVersion(v, SINCE) >= 0) assert.ok(NO_INSTALLER.includes(v) !== INSTALLERS.some(r => r.v === v), `${v} is forgotten: run "node tools/installers-list.mjs ${v}", or with --none if it gets no installer`);
});
test('the list is newest first, names no version What\'s new does not, and only its newest may still wait for its file', () => {
  INSTALLERS.forEach((r, i) => { assert.ok(!i || byVersion(INSTALLERS[i - 1].v, r.v) > 0, r.v); assert.ok(NEWS.some(n => n.v === r.v), r.v); assert.ok(kindsOf(r).length, r.v);
    if (i) { assert.ok(r.p > 0, `${r.v} was released: run node tools/installers-list.mjs`); for (const k of kindsOf(r)) assert.ok(r[k] > 5e7, `${r.v} ${k}`); } });
});
test('a link is the address GitHub gives the file, named the way electron-builder names it', () => {
  assert.equal(linkOf('0.75.0', 'win'), 'https://github.com/omershachar/hold-that/releases/download/v0.75.0/HoldThat-0.75.0-win-x64.exe');
  assert.deepEqual(Object.keys(FILES).map(k => fileOf('0.68.0', k)), ['HoldThat-0.68.0-win-x64.exe', 'HoldThat-0.68.0-linux-x86_64.AppImage', 'HoldThat-0.68.0-linux-amd64.deb', 'HoldThat-0.68.0-mac-arm64.dmg']);
  assert.equal(desktop.build.artifactName, 'HoldThat-${version}-${os}-${arch}.${ext}');
});
test('a version with no installer, or newer than the page, has nothing to download', () => {
  assert.equal(rowOf('0.70.0', '0.75.0'), null); assert.equal(rowOf('0.9.0', '0.8.0', ROWS), null); assert.equal(rowOf('0.8.0', '0.9.0', ROWS), ROWS[1]);
});
test('the visitor\'s computer is read from what the browser says, and a phone or a tablet is never a computer', () => {
  const ua = s => ({ userAgent: `Mozilla/5.0 (${s})` });
  assert.equal(visitorSystem(ua('Windows NT 10.0; Win64; x64')), 'win'); assert.equal(visitorSystem(ua('Windows NT 10.0; Win64; x64'), true), 'win');
  assert.equal(visitorSystem(ua('X11; Linux x86_64')), 'linux'); assert.equal(visitorSystem(ua('X11; Linux x86_64'), true), 'phone');
  assert.equal(visitorSystem({ ...ua('Macintosh; Intel Mac OS X 10_15_7'), maxTouchPoints: 0 }), 'mac'); assert.equal(visitorSystem({ ...ua('Macintosh; Intel Mac OS X 10_15_7'), maxTouchPoints: 5 }), 'phone');
  assert.equal(visitorSystem(ua('iPhone; CPU iPhone OS 18_0 like Mac OS X')), 'phone'); assert.equal(visitorSystem(ua('Linux; Android 15; Pixel 9')), 'phone'); assert.equal(visitorSystem(ua('X11; CrOS x86_64 14541.0.0')), null); assert.equal(visitorSystem(), null);
});
test('the panel opens on the visitor\'s own system, and says so when a version has no file for it', () => {
  assert.equal(firstKind(ROWS[1], 'mac'), 'mac'); assert.equal(firstKind(ROWS[1], 'linux'), 'appimage'); assert.equal(firstKind(ROWS[1], 'linux', 'X11; Ubuntu; Linux x86_64'), 'deb'); assert.equal(firstKind(ROWS[0], 'linux'), 'win');
  assert.equal(at().missing, ''); assert.deepEqual(at().kinds, ['win']);
  const linux = at({ system: 'linux' }); assert.equal(linux.kind, 'win'); assert.match(linux.missing, /no Linux file.*0\.8\.0/);
  assert.equal(at({ v: '0.8.0', system: 'mac', kind: 'deb' }).kind, 'deb'); // his own choice stays
});
test('a phone is given no file and no steps', () => { assert.deepEqual(at({ system: 'phone' }), { v: '0.9.0', phone: true }); });
test('the size is what a browser shows, and a file not up yet has about the size of the last one', () => {
  assert.equal(sizeOf(ROWS[0], 'win', ROWS), '170 MB'); assert.equal(sizeOf({ v: '1.0.0', win: 0 }, 'win', ROWS), 'about 170 MB');
});
test('only an older version is said to change settings, and to be too old for online play when its protocol is not today\'s', () => {
  const W = WORDS.get; assert.deepEqual(at().know, [W.replaces, W.saves, W.noUpdate]);
  assert.deepEqual(at({ v: '0.8.0' }).know, [W.replaces, W.savesOlder, W.offline, W.noUpdate]);
  assert.deepEqual(at({ v: '0.8.0', kind: 'appimage', protocol: 2 }).know, [W.beside, W.savesOlder, W.noUpdate]);
});
test('what the panel says is true of the desktop build: no update feed, no signing, saves kept by an uninstall', () => {
  assert.equal(desktop.updates.url, '', 'a feed is set: "It does not update itself" in WORDS.get is no longer true');
  const b = desktop.build; for (const k of ['certificateFile', 'certificateSubjectName', 'signtoolOptions', 'azureSignOptions']) assert.ok(!(k in b.win), `${k}: the Windows file is signed now, change WORDS.get`);
  assert.ok(!b.mac.identity && !b.mac.notarize, 'the Mac app is signed now, change WORDS.get'); assert.ok(!b.nsis.deleteAppDataOnUninstall, 'saves no longer stay');
});
test('the help never asks for a protection to be turned off, and the commands name the very file', () => {
  for (const k in FILES) { const p = at({ v: '0.8.0', kind: k }), text = JSON.stringify(p.steps); assert.ok(p.steps.length >= 3); assert.doesNotMatch(text, /disable|turn off|no-sandbox|xattr|spctl|defender/i); for (const s of p.steps) if (s.code) assert.ok(s.code.includes(p.file)); }
});
test('the tool gives the coming release a row, fills it in once it is out, and marks one that never came', () => {
  const base = { rows: ROWS, none: [], news: ['0.9.0'], protocolOf: () => 3 }, out = v => ({ v, files: { [fileOf(v, 'win')]: 170e6 } });
  const soon = listOf({ ...base, released: [out('0.9.0')], next: '0.10.0' }); assert.deepEqual(soon.rows[0], { v: '0.10.0', win: 0 });
  assert.deepEqual(listOf({ ...base, rows: soon.rows, released: [out('0.9.0')] }).rows, soon.rows);
  const up = listOf({ ...base, rows: soon.rows, released: [out('0.9.0'), out('0.10.0')] }); assert.deepEqual(up.rows[0], { v: '0.10.0', p: 3, win: 170e6 });
  const past = listOf({ ...base, rows: soon.rows, news: ['0.99.1', '0.99.0'], released: [out('0.9.0'), out('0.99.1')] }); assert.deepEqual([past.rows.map(r => r.v), past.none], [['0.99.1', '0.9.0'], ['0.99.0']]);
  assert.deepEqual(listOf({ ...base, rows: soon.rows, released: [out('0.9.0')], not: '0.10.0' }), { rows: [{ v: '0.9.0', p: 3, win: 170e6 }], none: ['0.10.0'] });
});
