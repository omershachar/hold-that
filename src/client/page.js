// The two things every part of the page asks before anything else: an element by its id, and whether the first pointer here is a finger.
export const $ = id => document.getElementById(id);
export const isTouch = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
