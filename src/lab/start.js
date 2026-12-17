import '@fontsource/big-shoulders-display/700';
import './lab.css';
import './whole.css';
import { mountLab } from './page.js';
// an address can name a battle, a second of it and a soldier: lab.html#battle=0&map=sphere&seed=514&t=16&pick=12
const q = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
window.__lab = mountLab(document.getElementById('lab'), { game: './#jump', home: './', ...(q.t != null && { moment: { ...q, t: +q.t || 0, pick: /^\d+$/.test(q.pick) ? +q.pick : -1 } }) });
