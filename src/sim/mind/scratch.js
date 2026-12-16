// Vectors every part of the mind reuses in the tick, so it allocates nothing. One set for all of them: some functions leave an answer in one for their caller
import * as THREE from 'three';
import { V3 } from '../constants.js';

export const _lineNear = [];
export const _v = V3(), _v2 = V3(), _wp = V3(), _wd = V3(), _k = V3(), _kd = V3(), _kn = V3();
/* ---- what a brain writes: one command per soldier, reused, so a tick allocates nothing for it ---- */
// (s.q is the command's q times a half turn about Y: this is that half turn, the other way)
export const FLIP_BACK = new THREE.Quaternion(0, -1, 0, 0), _cq = new THREE.Quaternion();
export const _cw = V3(), _cd = V3();
export const _sg = V3(), _sp = V3(), _sd = V3(), _su = V3(), _st = V3(), _sq = new THREE.Quaternion();
export const _fu = V3(), _fq = new THREE.Quaternion();
export const _wg = V3(), _wh = V3();
export const _e = V3(), _a = V3();
/* where the star goes (constants.STAR): from perch to perch, a shot or two from each, and now and then a launch straight past an enemy that carries the blade by it; shot at, it leaves at once */
export const _tg = V3(), _tn = V3(), _tv = V3();
/* a bot and the machine gun (constants.MG.bot), a think at a time. On it: a burst at the enemy the gun has (gunTarget: anywhere round it), from the muzzle and a little off, the same way off for the whole burst,
   which follows him (gunHands), and held while one of its own side is in the line; the gun is left to cool before it jams; and with nobody to shoot at for a while it gets off, and stays off for a while.
   Off it: the nearest free bot of its side within MG.bot.seek of a free gun's seat goes there and takes it with the action. True: the gun has this think, and nothing else moves the bot */
export const _g1 = V3();
/* a bot with nothing to fight with (frozen arms took it all: combat.freezePart) goes back to its own crate (crate.js) and takes what it was issued, then goes on with the fight.
   On its own gate wall it goes hand over hand to the crate, from anywhere else it flies there. True: the crate has this think. Its arms frozen, it is already on its way: its legs still push */
export const _cr = V3(), _cg = V3();
