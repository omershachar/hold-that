// The drafts the sandbox lets you try, as one table: a row is one switch on the strip, drawn as its picture. Adding a draft is adding a row here, a word for it in WORDS.sbx.drafts[id], and a picture in sbxicons.js (PIC):
//   { id: 'brace',                            what the page and the tests call it; the key of its word
//     icon: 'brace',                          its picture in PIC
//     get: S => !!S.brace,                    is it on? S is the page's settings
//     set: (S, v) => { S.brace = v ? 1 : 0 }, turn it on or off (the sandbox puts the setting back on leaving, so nothing is saved)
//     binds: { mouse: 'middle' } }            optional: the input it takes over, shown with its picture and pulsed for three seconds when it is turned on ({ mouse: 'left'|'middle'|'right'|'wheel' }, { key: 'KeyX' } or { action: 'grab' }, the key that action has in the setup in force)
//     own: true                               optional: a behaviour of the sandbox alone, and an experiment: its switch is the experiment of the same id (experiments.js, the watch's Experiments app), the one place it is kept. Its rule is in sbxbehave.js and is only asked in the sandbox
//     marks: map => [[code, icon], ...]       optional: pictures it adds to keys, as small badges beside the key's own (the keys of the setup in force are the argument)
//     keys: map => map                        optional: the keys it changes, as a function of the setup's map (the one it returns is the one in force while it is on)
// a behaviour draft: an experiment (experiments.js), off until switched on; S is the page's settings, where the experiments are kept
import { bindIn } from './keysetups.js';
import { expOn, expSet } from './experiments.js';
const own = (id, rest) => ({ id, own: true, get: S => expOn(S, id), set: (S, v) => { expSet(S, id, !!v); }, ...rest });
export const DRAFTS = [
  own('grabuse', { icon: 'grabuse', binds: { action: 'grab' }, marks: m => [[m.grab, 'use']] }),
  own('hands', { icon: 'hands', binds: { key: 'Digit0' }, marks: m => [['Digit0', 'hands', true], [m.stow, 'hands', true]] }),
  own('ropes', { icon: 'ropes', binds: { mouse: 'left' } }),
  own('wheel', { icon: 'wheelrope', binds: { mouse: 'middle' } }),
  own('mines', { icon: 'minekey', binds: { action: 'lay' }, marks: m => [[m.lay, 'detonate']] }),
  own('brace', { icon: 'brace', binds: { action: 'grab' }, marks: m => [[m.grab, 'brace']] }),
  own('crouch', { icon: 'crouch', binds: { action: 'tuck' }, marks: m => [[m.tuck, 'crouch']] }),
  // keys only: Use turns you upright when there is nothing to use (the page asks, sbxbehave.js); Caps speaks (the key of Talk is moved to it while it is on, sbxstate.js)
  own('uprightuse', { icon: 'uprightuse', binds: { action: 'use' }, marks: m => [[m.use, 'setdown']] }),
  own('capstalk', { icon: 'capstalk', binds: { key: 'CapsLock' }, keys: m => bindIn(m, 'talk', 'CapsLock') }),
  { id: 'holo', icon: 'holo', get: S => !!S.holo, set: (S, v) => { S.holo = v ? 1 : 0; }, binds: { mouse: 'middle' } },
];
export const draftById = id => DRAFTS.find(d => d.id === id) || null;
