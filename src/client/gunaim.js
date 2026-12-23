// Where another soldier's gun points, and the hand that holds it. The rules fire along his aim, from his eye; his body leans, tumbles, curls and lags behind that aim, so a gun turned
// with the body points where no shot goes. Here the gun has the aim's own turn, and the arm goes with it. No DOM and no renderer: node --test reads it (test/gunaim.test.mjs)
import * as THREE from 'three';

// life: seconds the gun stays on the line of the shot it has just fired (a page is told the line of every shot, and of nobody's look online). twist, bend: how far the chest turns after the aim, radians
export const GUN_AIM = { life: 0.45, ease: 18, twist: 0.6, bend: 0.45, front: 0.34, half: 0.3 };
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
// the turn a gun has when it points along `dir`: its Z on it exactly, its top as near the body's (qBody) as that leaves it
export function gunTurn(dir, qBody, out) {
  _z.copy(dir).normalize(); _y.set(0, 1, 0).applyQuaternion(qBody); _x.crossVectors(_y, _z);
  if (_x.lengthSq() < 0.01) { _y.set(0, 0, _y.dot(_z) > 0 ? -1 : 1).applyQuaternion(qBody); _x.crossVectors(_y, _z); } // (straight over his head, or down past his feet: the chest's side is its top)
  _x.normalize(); _y.crossVectors(_z, _x); return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}
// a hand's rest place on the gun, taken round the shoulder with the gun's turn in the body's frame (rel), and kept out of the chest
export function gunHand(rest, shoulder, rel, out) {
  out.copy(rest).sub(shoulder).applyQuaternion(rel).add(shoulder);
  if (Math.abs(out.x) < GUN_AIM.half && out.z < GUN_AIM.front && out.z > -GUN_AIM.front && out.y < 0.62) out.z = GUN_AIM.front;
  return out;
}
