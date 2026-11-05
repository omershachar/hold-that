// Per-viewer settings and standings, kept in this browser only.
export const store = {
  get(k, d) { try { const v = localStorage.getItem('battleroom.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('battleroom.' + k, JSON.stringify(v)); } catch (e) { } },
};

// quality -1 = auto
export const SET = Object.assign({ sens: 1, padLook: 1, fov: 80, invert: 0, diff: 1, quality: -1, motion: 1, music: 70, musicOn: 1, sfx: 80, preview: 1, autoCatch: 1, trim: 1, hints: 1, arms: 'standard', teams: [null, null] }, store.get('settings', {}));
delete SET.bloom;
export function saveSettings() { store.set('settings', SET); }
