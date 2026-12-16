import '@fontsource/big-shoulders-display/700';
import './lab.css';
import './whole.css';
import { mountLab } from './page.js';
window.__lab = mountLab(document.getElementById('lab'));
