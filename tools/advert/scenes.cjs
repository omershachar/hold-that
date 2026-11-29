// The advert's scenes. They are the sandbox's situations that carry an `advert` name (src/sandbox/situations.js holds the
// one definition of each, so the page and the film stage the same moment). init and frame run in the page (see
// film.cjs): they may only use b, H, i, t.
const { ADVERT, makeHelper } = require('../../src/sandbox/situations.js');
module.exports = { ...ADVERT };
Object.defineProperty(module.exports, 'makeHelper', { value: makeHelper }); // not a scene: film.cjs sends its text into the page
