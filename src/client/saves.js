// Where the game's saves are kept in a browser's storage: every key under one prefix. No DOM here: the storage is handed in.
export const PREFIX = 'hold-that.';
// The game kept its saves under its first name until v0.21.0. That prefix is named here, and only here, to carry a
// player's settings and progress across the rename: it must stay for as long as a browser may still hold such keys.
export const OLD_PREFIX = 'battleroom.';
const DONE = PREFIX + 'carried';

// Once for a browser: every key under the old prefix is copied to the new one, unless the new one is already there.
// The old keys are left alone. Gives how many were copied; a storage that refuses (private mode, full) carries nothing
// and is tried again on the next visit.
export function carrySaves(storage) {
  let n = 0;
  try {
    if (storage.getItem(DONE) !== null) return 0;
    const keys = []; for (let i = 0; i < storage.length; i++) keys.push(storage.key(i));
    for (const k of keys) {
      if (typeof k !== 'string' || !k.startsWith(OLD_PREFIX)) continue;
      const to = PREFIX + k.slice(OLD_PREFIX.length);
      if (storage.getItem(to) === null) { storage.setItem(to, storage.getItem(k)); n++; }
    }
    storage.setItem(DONE, JSON.stringify(n));
  } catch (e) { }
  return n;
}
