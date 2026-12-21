// The Downloads screen: the desktop app for the visitor's own system as one big button, a picture guide for getting it open, and every past version.
// The list is built here from What's new (news.js), which gets an entry with every release, plus the file-name pattern of the release workflow: no network, no dead link.
// Only the versions in NO_RELEASE never had a GitHub release (a fixed list of the past); a new release needs nothing here. The first version that carried each file is in FIRST.
// The guide is data (STEPS: a target on the screen, the sentence, the picture) so a guide can walk it later. The pictures are drawn here, not screenshots.
// No DOM at import: node --test loads this (test/downloads.test.mjs).
import { WORDS } from './words.js';

export const REPO = 'https://github.com/omershachar/hold-that';
export const SYSTEMS = ['win', 'mac', 'linux'];
// what every release carries: file, first version with it, size in MB (about)
export const FILES = {
  win: { name: v => `HoldThat-${v}-win-x64.exe`, first: '0.30.0', mb: 164 },
  mac: { name: v => `HoldThat-${v}-mac-arm64.dmg`, first: '0.37.0', mb: 175 },
  appimage: { name: v => `HoldThat-${v}-linux-x86_64.AppImage`, first: '0.30.0', mb: 170 },
  deb: { name: v => `HoldThat-${v}-linux-amd64.deb`, first: '0.30.0', mb: 143 },
};
// versions of What's new that never had a release on GitHub (checked with `gh release list`, 2026-12-19)
export const NO_RELEASE = ['0.61.3', '0.61.2', '0.61.1', '0.61.0', '0.60.1', '0.60.0', '0.59.1', '0.59.0', '0.58.2', '0.58.1', '0.56.0', '0.48.0', '0.39.0', '0.32.0'];
const num = v => v.split('.').map(Number), cmp = (a, b) => { const x = num(a), y = num(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };
export const released = news => news.filter(n => cmp(n.v, FILES.win.first) >= 0 && !NO_RELEASE.includes(n.v));
export const has = (kind, v) => cmp(v, FILES[kind].first) >= 0 && !NO_RELEASE.includes(v);
export const fileUrl = (kind, v) => `${REPO}/releases/download/v${v}/${FILES[kind].name(v)}`;
export const pageUrl = v => `${REPO}/releases/tag/v${v}`;
// the visitor's system from the browser's own words. A phone or a tablet is none of the three: the app is for computers
export function detect(ua = '', touchPoints = 0) {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return { sys: 'win', phone: true };
  if (/Macintosh|Mac OS X/i.test(ua)) return touchPoints > 1 ? { sys: 'win', phone: true } : { sys: 'mac', phone: false }; // an iPad says Mac with a touch screen
  if (/Windows/i.test(ua)) return { sys: 'win', phone: false };
  if (/Linux|X11|CrOS/i.test(ua)) return { sys: 'linux', phone: false };
  return { sys: 'win', phone: false };
}

// the pictures of the guide, 160 x 100 each. .hl is the thing to press: it pulses
const hl = (x, y, w, h) => `<rect class="hl" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/>`;
const win = (x, y, w, h, bar = '#38424c') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#1b2128" stroke="#4b5864"/><rect x="${x}" y="${y}" width="${w}" height="9" rx="4" fill="${bar}"/>`;
const lines = (x, y, n, w = 50) => Array.from({ length: n }, (_, i) => `<rect x="${x}" y="${y + i * 7}" width="${i % 2 ? w - 14 : w}" height="3" rx="1.5" fill="#6a7885"/>`).join('');
const file = (x, y, label, c = '#9fd0f0') => `<path d="M${x} ${y}h22l10 10v32h-32z" fill="#232b33" stroke="${c}" stroke-width="2"/><path d="M${x + 22} ${y}v10h10" fill="none" stroke="${c}" stroke-width="2"/><text x="${x + 16}" y="${y + 33}" font-size="9" font-weight="700" fill="${c}" text-anchor="middle">${label}</text>`;
const btn = (x, y, w, t, fill = '#3a444e', ink = '#e8eef3') => `<rect x="${x}" y="${y}" width="${w}" height="15" rx="3" fill="${fill}"/><text x="${x + w / 2}" y="${y + 10.5}" font-size="8" font-weight="700" fill="${ink}" text-anchor="middle">${t}</text>`;
const arrow = (x, y) => `<path d="M${x} ${y}v14m-6-6l6 6 6-6" fill="none" stroke="#7fc2ee" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
const blue = '#1f5fae';
const PICS = {
  dlFile: () => `${win(20, 8, 120, 84)}${lines(30, 24, 3, 60)}${arrow(122, 28)}${file(54, 46, 'file')}`,
  dlWin: () => `${win(12, 8, 136, 84)}${arrow(46, 22)}${file(30, 44, '.exe')}<path d="M92 66l8 18 3-7 7-3z" fill="#fff" stroke="#111"/>${file(84, 44, '.exe', '#6a7885')}`,
  winBlue1: () => `<rect x="14" y="6" width="132" height="88" fill="${blue}"/><text x="26" y="30" font-size="11" font-weight="700" fill="#fff">!</text>${lines(40, 22, 2, 70).replace(/#6a7885/g, '#bcd5f2')}<text x="26" y="62" font-size="8" fill="#fff" text-decoration="underline">More info</text>${hl(20, 52, 44, 14)}${btn(86, 76, 52, 'Don\u2019t run', '#fff', '#1f5fae').replace('#fff', '#2c6dbd')}`,
  winBlue2: () => `<rect x="14" y="6" width="132" height="88" fill="${blue}"/><text x="26" y="30" font-size="11" font-weight="700" fill="#fff">!</text>${lines(40, 22, 2, 70).replace(/#6a7885/g, '#bcd5f2')}${btn(36, 76, 60, 'Run anyway', '#fff', '#1f5fae')}${hl(33, 73, 66, 21)}${btn(104, 76, 36, 'Don\u2019t', '#2c6dbd', '#fff')}`,
  winDone: () => `${win(20, 8, 120, 84)}<rect x="40" y="28" width="80" height="14" rx="3" fill="#2a343d"/>${btn(40, 60, 46, 'Install', '#4aa8e8', '#0d141a')}${hl(37, 57, 52, 21)}<path d="M108 64l5 6 11-13" fill="none" stroke="#6fd08c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  macDmg: () => `<circle cx="50" cy="48" r="22" fill="#2a343d" stroke="#9fd0f0" stroke-width="2"/><circle cx="50" cy="48" r="5" fill="#9fd0f0"/>${arrow(50, 8)}<text x="50" y="86" font-size="8" fill="#9fd0f0" text-anchor="middle">.dmg</text>${win(86, 22, 62, 56)}<rect x="96" y="38" width="16" height="16" rx="4" fill="#4aa8e8"/><path d="M122 58l8 14 3-6 6-2z" fill="#fff" stroke="#111"/>`,
  macDrag: () => `<rect x="14" y="28" width="30" height="30" rx="7" fill="#4aa8e8"/><path d="M50 43h42" stroke="#7fc2ee" stroke-width="3" stroke-dasharray="5 4"/><path d="M92 36l10 7-10 7z" fill="#7fc2ee"/><path d="M110 34h14l4 5h18v32h-36z" fill="#2a343d" stroke="#9fd0f0" stroke-width="2"/><path d="M30 78l6 12 2-5 5-2z" fill="#fff" stroke="#111"/>`,
  macBlock: () => `<rect x="30" y="8" width="100" height="84" rx="9" fill="#2b2f34" stroke="#555d66"/><rect x="62" y="16" width="36" height="20" rx="5" fill="#4aa8e8"/>${lines(44, 44, 2, 72)}${btn(42, 70, 34, 'Done', '#4a525b')}${hl(39, 67, 40, 21)}${btn(82, 70, 40, 'Trash', '#3a3f45', '#9aa4ad')}`,
  macSettings: () => `${win(10, 8, 140, 84)}<rect x="14" y="20" width="38" height="70" fill="#23292f"/>${lines(18, 26, 2, 28)}<rect x="16" y="46" width="34" height="11" rx="3" fill="#2e6fb5"/><text x="20" y="54" font-size="5" fill="#fff">Privacy</text>${lines(18, 64, 3, 28)}<rect x="60" y="30" width="84" height="46" rx="4" fill="#262c33"/>${lines(66, 36, 2, 60)}${btn(78, 58, 62, 'Open Anyway', '#4aa8e8', '#0d141a')}${hl(75, 55, 68, 21)}`,
  macPass: () => `<rect x="34" y="10" width="92" height="80" rx="9" fill="#2b2f34" stroke="#555d66"/><circle cx="80" cy="28" r="9" fill="#4a525b"/><rect x="48" y="46" width="64" height="12" rx="3" fill="#1b2025" stroke="#6a7885"/><text x="54" y="55" font-size="9" fill="#e8eef3" letter-spacing="2">\u25CF\u25CF\u25CF\u25CF\u25CF\u25CF</text>${btn(80, 70, 38, 'Open', '#4aa8e8', '#0d141a')}${hl(77, 67, 44, 21)}`,
  linuxPerm: () => `${win(14, 8, 132, 84)}${file(24, 28, 'AppI.', '#9fd0f0')}<rect x="76" y="30" width="12" height="12" rx="2" fill="none" stroke="#e8eef3" stroke-width="2"/><path d="M79 36l3 3 5-7" fill="none" stroke="#6fd08c" stroke-width="2.5" stroke-linecap="round"/>${lines(94, 33, 1, 44)}${hl(72, 26, 76, 20)}`,
  linuxRun: () => `${file(24, 26, 'AppI.', '#6fd08c')}<path d="M70 48h28" stroke="#7fc2ee" stroke-width="3"/><path d="M96 41l9 7-9 7z" fill="#7fc2ee"/><rect x="108" y="30" width="38" height="36" rx="6" fill="#4aa8e8"/><path d="M120 40l16 8-16 8z" fill="#0d141a"/>`,
  debOpen: () => `${file(24, 26, '.deb')}<path d="M70 48h28" stroke="#7fc2ee" stroke-width="3"/><path d="M96 41l9 7-9 7z" fill="#7fc2ee"/>${win(104, 24, 46, 48)}${btn(110, 52, 34, 'Install', '#4aa8e8', '#0d141a')}${hl(107, 49, 40, 21)}`,
};
// each step: the part of the screen it is about (a target a guide can point at), the sentence (words.js), the picture
export const STEPS = {
  win: [['file', 0, 'dlWin'], ['dialog', 1, 'winBlue1'], ['dialog', 2, 'winBlue2'], ['installer', 3, 'winDone']],
  mac: [['file', 0, 'macDmg'], ['dmg', 1, 'macDrag'], ['dialog', 2, 'macBlock'], ['settings', 3, 'macSettings'], ['password', 4, 'macPass']],
  appimage: [['file', 0, 'dlFile'], ['properties', 1, 'linuxPerm'], ['file', 2, 'linuxRun']],
  deb: [['file', 0, 'dlFile'], ['file', 1, 'debOpen'], ['installer', 2, 'debOpen']],
};
export const picture = name => `<svg class="dl-pic" viewBox="0 0 160 100" role="img" aria-hidden="true" font-family="system-ui,sans-serif">${PICS[name]()}</svg>`;

// the three system marks, 24 x 24
const ICON = {
  win: '<path d="M2 4.5l8.5-1.2v8.2H2zM11.5 3.1L22 1.6v9.9H11.5zM2 12.5h8.5v8.2L2 19.5zM11.5 12.5H22v9.9l-10.5-1.5z"/>',
  mac: '<path d="M16.4 12.6c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.1-2.8.9-3.5.9s-1.8-.8-3-.8c-1.5 0-3 .9-3.800 2.300-1.600 2.800-.4 7 1.200 9.300.8 1.100 1.700 2.400 2.900 2.300 1.200 0 1.600-.7 3-.7s1.800.7 3 .7c1.200 0 2-1.100 2.800-2.200.9-1.300 1.200-2.500 1.300-2.600-.1 0-2.500-1-2.500-3.900zM14.200 5.900c.6-.8 1.100-1.800.9-2.900-.9 0-2 .6-2.700 1.400-.6.700-1.100 1.800-1 2.800 1 .1 2-.5 2.800-1.300z"/>',
  linux: '<path d="M12 2c-2.500 0-3.800 2.200-3.800 5 0 1.500-.5 2.400-1.300 3.700C5.800 12.400 5 14 5 16.200c0 1.200.6 2 1.600 2.500-.4.800-.9 1.700-2.100 2 .8.800 2.600 1 4 .4.800-.4 1.400-.9 3.500-.9s2.700.5 3.500.9c1.400.6 3.200.4 4-.4-1.200-.3-1.700-1.200-2.100-2 1-.5 1.600-1.300 1.600-2.500 0-2.200-.8-3.800-1.900-5.500-.8-1.300-1.300-2.200-1.300-3.700 0-2.800-1.300-5-3.800-5zm-1.700 4.200a.9 1.300 0 110 2.600.9 1.300 0 010-2.600zm3.400 0a.9 1.300 0 110 2.600.9 1.300 0 010-2.600zM12 9c1.200 0 2 .5 2 1s-.8 1.300-2 1.300-2-.8-2-1.300.8-1 2-1z" fill-rule="evenodd"/>',
  dl: '<path d="M12 3v12m-5-5l5 5 5-5M4 20h16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
  gh: '<path d="M9 5H5v14h14v-4M14 4h6v6M20 4l-9 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  chev: '<path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
};
export const icon = k => `<svg class="dl-icon" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${ICON[k]}</svg>`;

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const dateOf = d => new Date(d + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const link = (href, cls, label, inner) => { const a = el('a', cls, inner); a.href = href; a.rel = 'noopener'; a.target = '_blank'; a.setAttribute('aria-label', label); a.title = label; return a; };

// builds the screen's body into root. env: { news, ua, touchPoints }. Returns { select(sys) } for the tools that drive it
export function buildDownloads(root, env) {
  const D = WORDS.downloads, list = released(env.news), now = list[0], me = detect(env.ua, env.touchPoints);
  let sys = me.sys, pkg = 'appimage'; root.textContent = '';
  const top = el('div', 'dl-top'), tabs = el('div', 'dl-tabs'), big = el('div', 'dl-big'), steps = el('ol', 'dl-steps'), calm = el('p', 'dl-calm');
  tabs.setAttribute('role', 'tablist');
  const tabBtn = {};
  for (const s of SYSTEMS) { const b = el('button', 'dl-tab', icon(s) + `<span>${D.sys[s]}</span>`); b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.sys = s; b.addEventListener('click', () => select(s)); tabs.append(b); tabBtn[s] = b; }
  const phone = me.phone ? el('p', 'dl-phone', `${icon('win')}${icon('mac')}${icon('linux')}<span>${D.phone}</span>`) : null;
  const kind = () => sys === 'linux' ? pkg : sys;
  function select(s) {
    sys = s; for (const k of SYSTEMS) tabBtn[k].setAttribute('aria-selected', String(k === s)); big.textContent = '';
    const k = kind(), a = link(fileUrl(k, now.v), 'dl-get', `${D.heading} ${D.sys[s]}`, `${icon(s)}<span class="dl-get-name">${D.sys[s]}</span><span class="dl-get-v">v${now.v} · ${WORDS.downloads.mb({ n: FILES[k].mb })}</span>${icon('dl')}`); a.dataset.target = 'download'; big.append(a);
    if (s === 'mac') big.append(el('p', 'dl-chip', `${D.chip}. ${D.intel}`));
    if (s === 'linux') { const sw = el('div', 'dl-pkgs'); for (const p of ['appimage', 'deb']) { const b = el('button', 'dl-pkg', D.pkg[p]); b.type = 'button'; b.setAttribute('aria-pressed', String(p === pkg)); b.addEventListener('click', () => { pkg = p; select('linux'); }); sw.append(b); } big.append(sw); }
    steps.textContent = '';
    for (const [target, i, pic] of STEPS[k]) { const li = el('li', 'dl-step', picture(pic) + `<span>${D.steps[k][i]}</span>`); li.dataset.target = target; steps.append(li); }
    calm.textContent = D.calm[s] || ''; calm.hidden = !D.calm[s];
  }
  top.append(tabs, big); if (phone) root.append(phone);
  root.append(top, steps, calm);
  select(sys);

  // the versions: the newest open, the rest closed, each a short row
  const all = el('section', 'dl-all'); all.append(el('h3', '', D.all));
  list.forEach((n, i) => {
    const row = el('div', 'dl-row'), head = el('div', 'dl-head'), body = el('div', 'dl-body'), toggle = el('button', 'dl-open', `<b>v${n.v}</b><span class="dl-date">${dateOf(n.date)}</span>${icon('chev')}`);
    toggle.type = 'button'; toggle.setAttribute('aria-expanded', String(i === 0)); toggle.setAttribute('aria-label', `v${n.v}: ${D.more}`);
    body.hidden = i !== 0; row.classList.toggle('open', i === 0);
    toggle.addEventListener('click', () => { const o = body.hidden; body.hidden = !o; row.classList.toggle('open', o); toggle.setAttribute('aria-expanded', String(o)); });
    const ics = el('span', 'dl-ics');
    for (const [k, s] of [['win', 'win'], ['mac', 'mac'], ['appimage', 'linux'], ['deb', '']]) { if (!has(k, n.v)) continue; ics.append(k === 'deb' ? link(fileUrl(k, n.v), 'dl-ic deb', `${D.sys.linux} ${D.pkg.deb}`, '<span>.deb</span>') : link(fileUrl(k, n.v), 'dl-ic', `${D.sys[s]} v${n.v}`, icon(s))); }
    ics.append(link(pageUrl(n.v), 'dl-ic gh', `${D.github} v${n.v}`, icon('gh')));
    head.append(toggle, ics);
    const ul = el('ul', 'flow'); for (const t of n.items) { const li = el('li'); li.textContent = t; ul.append(li); } body.append(ul);
    row.append(head, body); all.append(row);
  });
  root.append(all);
  return { select, get sys() { return sys; }, me };
}
