// The drafts the sandbox lets you try, as one table: a row is one switch on the strip, drawn as its picture. Adding a draft is adding a row here, a word for it in WORDS.sbx.drafts[id], and a picture in sbxicons.js (PIC):
//   { id: 'brace',                            what the page and the tests call it; the key of its word
//     icon: 'brace',                          its picture in PIC
//     get: S => !!S.brace,                    is it on? S is the page's settings
//     set: (S, v) => { S.brace = v ? 1 : 0 }, turn it on or off (the sandbox puts the setting back on leaving, so nothing is saved)
//     binds: { mouse: 'middle' } }            optional: the input it takes over, shown with its picture and pulsed for three seconds when it is turned on ({ mouse: 'left'|'middle'|'right'|'wheel' } or { key: 'KeyX' })
export const DRAFTS = [
  { id: 'holo', icon: 'holo', get: S => !!S.holo, set: (S, v) => { S.holo = v ? 1 : 0; }, binds: { mouse: 'middle' } },
];
export const draftById = id => DRAFTS.find(d => d.id === id) || null;
