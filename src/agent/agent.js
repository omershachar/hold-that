// An agent plays the way a person does: it sees what a pilot's eye and HUD would show (not the whole
// world state), and it acts through the same per-tick command a keyboard and mouse produce. Nothing
// here is MCP-specific; mcp/server.mjs exposes it as tools. No DOM, no renderer.
//
//   const v = new AgentView(); v.look(30, -10);       // degrees, like moving the mouse
//   const c = v.command(world, pilotId);               // what to send this tick
//   observe(world, pilotId, v)                         // what the pilot can see right now
import * as THREE from 'three';
import {
  armsOf, hasCrates, crateAt, atCrate, handsFree,
  emptyCommand, bind, los, sweepEnv, pilotSpread, nearestSurface, pushExit, isKick, pushSource, pickAnchor, canLine, probe, zoneAlong, isActive, countActive, canTakeover, takeoverCandidates, outcome, enemyGateZ,
  ORDER_NAMES, MINE, GATE_Z, H, SPHERE_R, R, EYE, FLAG_STRIKE, PUSH_MIN, PUSH_MAX, KICK_POWER, TUNE, V3, battleDef, GUARD, swordOf,
} from '../sim/index.js';
import { wallKick } from '../client/aimmark.js'; // (a kick that has all of the legs: no renderer in that file)

const X = V3(1, 0, 0), Y = V3(0, 1, 0), Z = V3(0, 0, 1);
const D = Math.PI / 180;
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = V3(), _v2 = V3(), _n = V3();
const FOV = { yaw: 56, pitch: 40 }; // half-angles of a 16:9 view at the default 80 degree vertical field of view
const PITCH_MIN = -1.9, PITCH_MAX = 1.45;  // the same limits as the mouse
const round = (v, n = 1) => Math.round(v * 10 ** n) / 10 ** n;
export const label = s => s ? `${s.army.short} ${s.toon + 1}-${s.idx + 1}` : 'nobody';

/* ---------------- the pilot's head and hands ---------------- */
export class AgentView {
  constructor() { this.bodyQ = new THREE.Quaternion(); this.pitch = 0; this.reset(); }
  reset() {
    this.line = 0; this.move = [0, 0]; this.grab = false; this.tuck = false; this.guard = false; this.guardAt = null; this.both = false; this.autoCatch = true; this.fireHeld = false; this.reload = false;
    this.edges = { push: null, fire: false, takeover: false, order: null, slash: false, throw: false, swap: false, stow: false, slot: 0, last: false, use: false, arm: null, lay: false, detonate: false, stab: false };
  }
  // start a battle facing into the room from your own gate wall
  faceRoom(side) { this.bodyQ.identity(); if (side === 1) this.bodyQ.setFromAxisAngle(Y, Math.PI); this.pitch = 0; }
  look(yawDeg = 0, pitchDeg = 0, rollDeg = 0) {
    if (yawDeg) this.bodyQ.multiply(_q.setFromAxisAngle(Y, -yawDeg * D));
    if (rollDeg) this.bodyQ.multiply(_q.setFromAxisAngle(Z, -rollDeg * D));
    this.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, this.pitch + pitchDeg * D));
  }
  viewQ(out = new THREE.Quaternion()) { return out.copy(this.bodyQ).multiply(_q2.setFromAxisAngle(X, this.pitch)); }
  aim(out = V3()) { return out.set(0, 0, -1).applyQuaternion(this.viewQ(_q)); }
  // turn the view so a world point is dead centre, by the smallest turn of the whole body (the pitch is folded
  // into the body, so the neck limits never leave the target off-centre)
  lookAt(eye, point) {
    const want = _v.subVectors(point, eye).normalize(); if (want.lengthSq() < 0.5) return;
    const vq = this.viewQ(_q), cur = _v2.set(0, 0, -1).applyQuaternion(vq);
    this.bodyQ.copy(_q2.setFromUnitVectors(cur, want).multiply(vq)); this.pitch = 0;
  }
  // roll and turn so the enemy gate is under your feet, keeping the heading as far as possible
  setDown(side) {
    const up = V3(0, 0, -Math.sign(enemyGateZ(side))), fwd = this.aim(V3());
    _v.copy(fwd).addScaledVector(up, -fwd.dot(up)); if (_v.lengthSq() < 1e-6) _v.set(0, 1, 0); _v.normalize();
    _v2.crossVectors(_v, up).normalize();
    const m = new THREE.Matrix4().makeBasis(_v2, up, _n.copy(_v).negate()); this.bodyQ.setFromRotationMatrix(m); this.pitch = 0;
  }
  command() {
    const c = emptyCommand();
    c.q = this.bodyQ.toArray(); c.aim = this.aim(V3()).toArray();
    c.line = this.line; c.move = this.move.slice(); c.grab = this.grab; c.tuck = this.tuck; c.autoCatch = this.autoCatch;
    c.fire = this.fireHeld || this.edges.fire; c.reload = this.reload;
    c.push = this.edges.push; c.takeover = this.edges.takeover; c.order = this.edges.order; c.slash = this.edges.slash; c.throw = this.edges.throw; c.swap = this.edges.swap; c.stow = this.edges.stow; c.slot = this.edges.slot; c.last = this.edges.last; c.use = this.edges.use; c.lay = this.edges.lay; c.detonate = this.edges.detonate; if (this.edges.arm) c.arm = this.edges.arm;
    c.both = this.both; if (this.both) c.grab = true; // (both hands on the sword, as the page's Grab with the sword out)
    c.guard = this.guard && !c.fire && !c.slash && !c.throw && !c.swap; if (c.guard) c.guardAt = this.guardAt; // a cut, a shot, a throw or a swap lowers the guard for itself
    if (this.edges.stab) { c.guard = c.slash = c.thrust = true; this.guard = false; } // the stab: out of the guard, forward and the cut together
    this.edges = { push: null, fire: false, takeover: false, order: null, slash: false, throw: false, swap: false, stow: false, slot: 0, last: false, use: false, arm: null, lay: false, detonate: false, stab: false };
    return c;
  }
}

// where a world point sits in the view: degrees right (+) or left, up (+) or down of the crosshair
function bearing(view, eye, point) {
  _v.subVectors(point, eye).applyQuaternion(view.viewQ(_q).invert());
  return { yaw: round(Math.atan2(_v.x, -_v.z) / D), pitch: round(Math.atan2(_v.y, Math.hypot(_v.x, _v.z)) / D) };
}
const inView = b => Math.abs(b.yaw) <= FOV.yaw && Math.abs(b.pitch) <= FOV.pitch;
const eyeOf = (s, out) => out.copy(s.pos).addScaledVector(s.up, EYE);
// where to point at a soldier: the middle of the torso, not the body's centre (which is at the hips)
export const aimPoint = (s, out = V3()) => out.copy(s.pos).addScaledVector(s.up, 0.25);
const canFight = s => !s.full && !s.disabled;

/* ---------------- what a pilot sees ---------------- */
// in a weightless room frozen arms take the weapons and thaw on their own: the suit stays in the fight with both hands free (in_hand), until its crate arms it again (sim crate.js)
function stateOf(s) { return s.full ? 'frozen' : s.disabled ? 'disabled (arms frozen)' : s.fr.arms ? 'arms frozen' : s.fr.legs ? 'legs frozen' : 'active'; }
function partsOf(s) { return Object.entries(s.fr).filter(([, v]) => v).map(([k]) => k); }

// the straight line a push (or the current drift) takes, and where it ends. Nothing curves a flight in here
const anchorText = (s, view, eye) => { const a = pickAnchor(s); if (!a) return null; const b = bearing(view, eye, a.at); return { on: a.body ? label(a.body) : a.star ? `star ${a.star.i}` : 'wall', distance: round(a.dist), yaw: b.yaw, pitch: b.pitch }; };
export function trajectory(w, pilotId, view, power) {
  bind(w); const s = w.pilots[pilotId].soldier; const aim = view.aim(V3());
  let vel;
  if (power != null) {
    const src = pushSource(w, pilotId); if (!src || src.kick) return null; // (a kick at a body in front of you moves them, not you)
    // on the way through there is no time to coil: both are the kick, the same kick the push will be
    vel = pushExit(s, aim, !src.other && wallKick(w, s) ? PUSH_MAX : PUSH_MIN + (PUSH_MAX - PUSH_MIN) * (isKick(s) ? KICK_POWER : power), src.n, src.other || null, V3());
  } else { if (s.vel.length() < 0.3 || (!s.swing && s.contact && s.vel.dot(s.contact.n) < 0.3)) return null; vel = s.vel.clone(); } // drifting, just leaving a surface, or swinging: letting go flies off along this
  const speed = vel.length(), dir = vel.divideScalar(speed);
  const t = Math.max(0, sweepEnv(s.pos, dir, R)), at = s.pos.clone().addScaledVector(dir, t);
  const res = nearestSurface(at, _n, R);
  return { speed: round(speed), lands_on: res.kind === 'star' ? `star ${res.star.i}` : res.kind || 'wall', distance: round(t), seconds: round(t / speed), direction: bearing(view, eyeOf(s, V3()), s.pos.clone().addScaledVector(dir, 10)) };
}

export function observe(w, pilotId, view, { maxSoldiers = 24 } = {}) {
  bind(w); const p = w.pilots[pilotId], s = p.soldier, side = p.side, eye = eyeOf(s, V3()), aim = view.aim(V3());
  if (w.mirror) s.aim.copy(aim); // a mirror is told where bodies face, not where they look: where a line would go asks this
  const out = !isActive(s);
  const you = {
    body: label(s), side, toon: s.toon + 1, state: stateOf(s), frozen_parts: partsOf(s), tucked: s.tucked, speed: round(s.vel.length()),
    moving_toward: s.vel.length() > 0.3 ? bearing(view, eye, eye.clone().addScaledVector(s.vel, 10)) : null,
    surface: s.contact ? { kind: s.contact.kind === 'star' ? `star ${s.contact.star.i}` : s.contact.kind, holding: s.grab, crawling: !!s.crawl, surface_normal: bearing(view, eye, eye.clone().addScaledVector(s.contact.n, 10)) } : null,
    can_push: (() => { const src = pushSource(w, pilotId); return src ? (src.kick ? `kicks ${label(src.other)} away along your look, and you stay` : src.kind === 'body' ? `off ${label(src.other)} (half speed${src.share === 1 ? ', they are anchored: full speed' : ''})` : `off the ${src.kind}`) : false; })(),
    auto_catch: view.autoCatch,
    in_hand: handsFree(s) ? 'nothing: both hands free' : s.hand,
    // magazines, in a battle that has them: for each firearm, the rounds in it and in each spare, and a change under way
    ...(w.ammo != null && s.am && { magazines: Object.fromEntries(Object.entries(s.am).map(([k, A]) => [k, { in_weapon: A.in, spares: A.sp.slice() }])), ...(s.rl > 0 && { changing_magazine_s: +s.rl.toFixed(2) }) }),
    ...(s.arms && { arms: s.arms }), ...(s.mount != null && { at: 'the machine gun: fire fires it; use leaves it, and so does a push, or letting go of the hold that took it' }),
    blade: s.zombie ? 'claws (your trigger cuts)' : s.carry ? `the flag in both hands: slash swings it as a pole, landing ${FLAG_STRIKE.windup} s after the press${s.windup ? ' (raised now)' : ''}; it shoves and staggers, freezes only legs, puts nobody Out; a stagger, frozen arms or losing the flag on the way calls it off. throw_blade throws the flag` : s.blade ? `${s.hand === 'blade' ? 'in hand' : 'on your back'}: slash sweeps the sword through an arc (${round(swordOf(w), 2)} m from your shoulder to its point), throw_blade throws it (once)` : armsOf(w, s) === 'guns' ? 'none: your loadout carries no blade' : 'none: touch a loose blade or a frozen body that has one to take it',
    guard: s.guard ? 'up: stops shots, cuts and throws from where you look, nothing from behind' : view.guard ? `asked for, but down: no blade in a working hand, or it was just knocked down (${GUARD.knock} s)` : null,
    carrying_body: s.hold ? label(s.hold) : null,
    line: s.line ? { side: s.line.side < 0 ? 'left' : 'right', on: s.line.body ? label(s.line.body) : 'a surface', radius: round(s.pos.distanceTo(s.line.body ? s.line.body.pos : s.line.at)), reel: round(s.line.u) } : null,
    second_line: s.line2 ? { side: s.line2.side < 0 ? 'left' : 'right', on: s.line2.body ? label(s.line2.body) : 'a surface' } : null,
    line_on_you: s.hookedBy ? label(s.hookedBy) : null,
    lines_left: s.lines,
    line_would_catch: canLine(s) ? anchorText(s, view, eye) : null,
    // your side's weapons crate: where it is, and whether use would reach it from here
    crate: hasCrates(w) && crateAt(w, side) ? (() => { const c = crateAt(w, side), b = bearing(view, eye, c); return { yaw: b.yaw, pitch: b.pitch, distance: round(s.pos.distanceTo(c)), in_reach: atCrate(w, s) }; })() : null,
    // mines, in a battle with them: how many you carry, and the ones you laid, where and whether your signal would set them off
    ...(w.minesOn && { mines: { carried: s.mines, laid: (w.mines || []).filter(m => m.owner === s.id).map(m => { const b = bearing(view, eye, m.pos); return { yaw: b.yaw, pitch: b.pitch, distance: round(s.pos.distanceTo(m.pos)), armed: w.time - m.t >= MINE.arm - 1e-9 }; }) } }),
    whip: s.whip ? `${round(s.whip.until - w.time)} s: you fly at rope speed, and a cut lands as hard as you are moving. Fixed line, no jets` : null,
  };
  if (out && w.arena) you.respawn = s.respawnAt != null ? `thawing in ${round(s.respawnAt - w.time)} s` : w.sv ? 'a teammate can thaw you; everyone thaws at the end of the wave' : 'soon';
  else if (out) you.takeover = canTakeover(w, pilotId) ? `ready: Space jumps you into ${label(takeoverCandidates(w, pilotId)[0])}` : 'not yet';
  // crosshair: who is under it, how far, and which part the shot would hit
  let crosshair = null;
  if (!out) { const c = probe(w, eye, aim, pilotId), spread_deg = round(pilotSpread(s), 2);
    if (c.hit && c.t < 120) { const hp = eye.clone().addScaledVector(aim, c.t), part = zoneAlong(c.hit, hp, aim);
      crosshair = { target: label(c.hit), team: c.hit.army.side === side ? 'FRIEND (friendly fire is real)' : 'enemy', distance: round(c.t), part, part_already_frozen: !!c.hit.fr[part] || c.hit.full, state: stateOf(c.hit), spread_deg }; }
    else crosshair = { target: null, distance_to_surface: round(Math.min(c.t, 400)), spread_deg }; }
  // soldiers in view with a clear line of sight. Bodies do not block sight; stars do
  const seen = [];
  for (const m of w.soldiers) {
    if (m === s) continue; const ap = aimPoint(m), b = bearing(view, eye, ap); if (!inView(b)) continue;
    const d = eye.distanceTo(ap); if (d > 125 || !los(eye, m.pos)) continue;
    const sp = m.vel.length(), heading = sp > 0.5 ? bearing(view, eye, eye.clone().addScaledVector(m.vel, 10 / sp)) : null;
    seen.push({ who: label(m), team: m.army.side === side ? 'friend' : 'enemy', yaw: b.yaw, pitch: b.pitch, distance: round(d), state: stateOf(m), speed: round(sp), heading, fights: canFight(m), d });
  }
  seen.sort((a, b) => (a.state === 'frozen') - (b.state === 'frozen') || (a.team === 'enemy' ? 0 : 1) - (b.team === 'enemy' ? 0 : 1) || a.d - b.d);
  const visible = seen.slice(0, maxSoldiers).map(({ d, ...x }) => x);
  // "in view" counts soldiers who can still shoot: frozen and disabled ones are scenery
  const counts = { enemies_in_view: seen.filter(x => x.team === 'enemy' && x.fights).length, friends_in_view: seen.filter(x => x.team === 'friend' && x.fights).length };
  const stars = w.stars.map(st => { const b = bearing(view, eye, st.c); return { id: st.i, yaw: b.yaw, pitch: b.pitch, distance: round(Math.max(0, eye.distanceTo(st.c) - Math.max(st.h.x, st.h.y, st.h.z))), size: round(st.h.x * 2, 0), b }; })
    .filter(x => inView(x.b) && x.distance < 130).sort((a, b) => a.distance - b.distance).slice(0, 10).map(({ b, ...x }) => x);
  // the HUD's compass and markers: these a person always has, in view or not
  const egz = enemyGateZ(side), own = GATE_Z[side];
  const marker = pos => { const b = bearing(view, eye, pos); return { yaw: b.yaw, pitch: b.pitch, distance: round(eye.distanceTo(pos)), in_view: inView(b) }; };
  const army = p.army, markers = { enemy_gate: marker(V3(0, 0, egz)), own_gate: marker(V3(0, 0, own)) };
  for (let t = 0; t < 5; t++) { const alive = army.toons[t].filter(m => !m.full && m !== s); if (alive.length) { const c = V3(); alive.forEach(m => c.add(m.pos)); markers[`toon_${t + 1}`] = marker(c.divideScalar(alive.length)); } }
  if (army.mopUp && isActive(army.mopUp.enemy)) markers.last_drifter = marker(army.mopUp.enemy.pos);
  const g = w.gates[side];
  const down = V3(0, -1, 0).applyQuaternion(view.bodyQ), toGate = V3(0, 0, egz).sub(s.pos).normalize();
  const hud = {
    clock: Math.max(0, Math.round((w.arena && w.def && Number.isFinite(w.def.timeLimit) ? w.def.timeLimit + (w.stopT || 0) : w.timeLimit) - w.time)), /* an arena ends at its own mode's limit (modes.js), not the world's, as the page's clock reads it */ ours_active: countActive(w, side), enemies_active: countActive(w, 1 - side),
    gate_rule: { corners_lit: g.corners.filter(Boolean).length, armed: g.armed }, enemy_gate_is_down: down.dot(toGate) > 0.85,
    toons: army.toons.map((m, t) => ({ toon: t + 1, active: m.filter(isActive).length, order: army.orders ? ORDER_NAMES[army.orders[t].kind] : null })),
  };
  if (w.arena) {
    hud.mode = w.arena; hud.score = { ours: w.score[side], theirs: w.score[1 - side], to: w.def.scoreTo ?? null };
    if (w.flags) { const fl = f => ({ state: f.state, carrier: f.carrier ? label(f.carrier) : null, ...marker(f.pos) }); hud.flags = { theirs: fl(w.flags[1 - side]), ours: fl(w.flags[side]), our_flag_home: marker(w.flags[side].home) }; }
    if (w.ball) { const b = w.ball; hud.comet = { ball: { state: b.state, carrier: b.carrier ? label(b.carrier) : null, ...marker(b.carrier ? b.carrier.pos : b.pos) }, their_rings: w.rings.filter(r => r.side !== side).map(r => ({ ...marker(r.c), faces: r.n.toArray() })), our_rings: w.rings.filter(r => r.side === side).map(r => marker(r.c)), firefly: w.fly.state === 'live' ? marker(w.fly.pos) : null }; }
    if (w.sv) hud.survival = { wave: w.sv.wave, of: w.sv.waves, phase: w.sv.phase, drifters_left: w.sv.left ?? null, next_wave_in: w.sv.phase === 'break' ? round(w.sv.next - w.time) : null };
  }
  const res = w.result ? { outcome: outcome(w, side), how: w.result.how, time: round(w.result.time) } : null;
  return { angles: 'yaw/pitch are degrees from your crosshair: yaw + right, pitch + up. heading: where that soldier is moving', time: round(w.time), battle: battleDef(w.battle).name, you, crosshair, push_now: out || s.fr.legs ? null : { tap: trajectory(w, pilotId, view, 0), full_charge: trajectory(w, pilotId, view, 1) }, drift: trajectory(w, pilotId, view, null), visible, ...counts, stars_in_view: stars, markers, hud, result: res };
}

/* ---------------- what a pilot hears: sim events as the HUD's lines ---------------- */
export function narrate(w, pilotId, events) {
  const p = w.pilots[pilotId], me = p.soldier, side = p.side, lines = [];
  const who = id => { const s = w.soldiers[id]; return s === p.soldier ? 'you' : label(s); };
  for (const e of events) {
    switch (e.type) {
      case 'log': if ((e.side == null || e.side === side) && (e.pilot == null || e.pilot === pilotId)) lines.push(e.text); break;
      case 'out': lines.push(`${who(e.id)} ${e.full ? 'frozen' : 'disabled'} by ${e.by >= 0 ? who(e.by) : 'nobody'}`); break;
      case 'freeze': if (w.soldiers[e.id] === me && !e.full) lines.push(`You were hit: ${e.part} frozen${e.by >= 0 && w.soldiers[e.by] !== me ? ` (by ${who(e.by)})` : ''}`); break;
      case 'shot': if (w.soldiers[e.id] === me) lines.push(e.hit < 0 ? 'Your shot missed' : `Your shot hit ${who(e.hit)} in the ${e.part}${e.absorbed ? ': absorbed (already frozen)' : e.full ? ': suit frozen' : ''}`); break;
      case 'deny': if (e.pilot === pilotId) lines.push(e.why); break;
      case 'push': if (w.soldiers[e.id] === me) lines.push(`You pushed off${e.off != null ? ' ' + who(e.off) : ''} at ${round(e.speed)} m/s`); break;
      case 'line': if (w.soldiers[e.id] === me) lines.push(`Your rope caught ${e.body >= 0 ? who(e.body) : 'a surface'}`); else if (e.body >= 0 && w.soldiers[e.body] === me) lines.push(`${who(e.id)} has a rope on you`); break;
      case 'whip': lines.push(w.soldiers[e.id] === me ? `Whip! ${round(e.speed)} m/s: meet them this fast and your cut freezes the whole suit; a raised guard still stops it` : `${who(e.id)} comes off a rope at ${round(e.speed)} m/s, blade first`); break;
      case 'snag': if (w.soldiers[e.id] === me) lines.push('A blade caught on your rope: swing it into someone'); break;
      case 'ropecut': if (w.soldiers[e.by] === me) lines.push(w.soldiers[e.id] === me ? 'You cut your own rope' : `You cut ${who(e.id)}'s rope`); else if (w.soldiers[e.id] === me) lines.push(`${who(e.by)} cut your rope`); break;
      case 'slam': if (w.soldiers[e.id] === me) lines.push(`You held on too long and slammed into it at ${round(e.speed)} m/s`); break;
      case 'swing': if (w.soldiers[e.id] === me) lines.push(`Your hand caught at ${round(e.speed)} m/s: you are going round it, let go to fly off`); break;
      case 'bump': if (w.soldiers[e.id] === me) lines.push(e.caught ? `You caught the surface (arriving at ${round(e.speed)} m/s into it)` : `You hit a surface (${round(e.speed)} m/s into it) and bounced off`); break;
      case 'takeover': if (e.pilot === pilotId) lines.push(`You are now ${label(w.soldiers[e.to])}`); break;
      case 'cut': if (w.soldiers[e.by] === me) lines.push(`Your ${e.claw ? 'claws' : 'blade'} cut ${who(e.id)} in the ${e.part}${e.froze ? '' : ': absorbed'}`); else if (w.soldiers[e.id] === me) lines.push(`${who(e.by)} cut you: ${e.part}${e.froze ? ' frozen' : ' (absorbed)'}`); break;
      case 'slash': if (w.soldiers[e.id] === me && e.arc) { lines.push(`Your blade is sweeping: it lands, if it lands, within ${e.ticks} ticks`); break; } if (w.soldiers[e.id] === me && e.hit < 0 && !e.ropes) lines.push(`Your cut met nothing: nobody close enough in front of you`); break;
      case 'guard': { const what = e.kind === 'shot' ? 'shot' : e.kind === 'cut' ? 'cut' : 'thrown blade';
        if (w.soldiers[e.id] === me) lines.push(e.keen ? (e.kind === 'shot' ? `Your guard sent ${who(e.by)}'s shot back along your look` : e.kind === 'cut' ? `You parried ${who(e.by)}'s cut: they are staggered` : 'Your guard knocked a thrown blade aside') : `Your guard stopped ${who(e.by)}'s ${what}${e.held ? ' and holds: both hands, square across it' : `, and is knocked down for ${GUARD.knock} s`}`);
        else if (w.soldiers[e.by] === me) lines.push(e.keen && e.kind === 'cut' ? `${who(e.id)} parried your cut: you are staggered and cannot cut for 0.75 s` : `${who(e.id)}'s guard stopped your ${what}${e.keen && e.kind === 'shot' ? ' and sent it back' : ''}`); break; }
      case 'clash': if (w.soldiers[e.a] === me || w.soldiers[e.b] === me) lines.push(`Your cut met ${who(w.soldiers[e.a] === me ? e.b : e.a)}'s cut: nobody froze, you are both shoved apart`); break;
      case 'clang': if (w.soldiers[e.by] === me) lines.push(e.what === 'sword' ? `Your blade knocked ${who(e.id)}'s sword aside: they are staggered` : `Your blade rang off a ${e.what} and is thrown back: no cut for 0.5 s`); else if (w.soldiers[e.id] === me) lines.push(`${who(e.by)} knocked your sword aside: you are staggered`); break;
      case 'mineLaid': if (w.soldiers[e.id] === me) lines.push(`You laid a mine: detonate sets it off from anywhere in ${MINE.arm} s. A shot or a cut sets it off too, anyone's`); break;
      case 'mineGone': if (w.soldiers[e.owner] === me || w.soldiers[e.by] === me) lines.push(`${w.soldiers[e.owner] === me ? 'Your mine' : `${who(e.owner)}'s mine`} went off: ${e.how === 'signal' ? 'by its signal' : e.how === 'shot' ? `shot by ${w.soldiers[e.by] === me ? 'you' : who(e.by)}` : e.how === 'cut' ? `cut by ${w.soldiers[e.by] === me ? 'you' : who(e.by)}` : 'in another burst'}`); break;
      case 'throw': if (w.soldiers[e.id] === me) lines.push('You threw your blade. Anyone with no blade can pick it up by touching it, you included.'); break;
      case 'catch': if (w.soldiers[e.id] === me) lines.push(e.keep ? 'You caught a thrown blade with your free hands: it is yours' : 'You knocked a thrown blade aside with your free hands'); else if (w.soldiers[e.by] === me) lines.push(`${who(e.id)} caught your thrown blade`); break;
      case 'bladehit': if (w.soldiers[e.by] === me) lines.push(`Your thrown blade hit ${who(e.id)} in the ${e.part}${e.froze ? '' : ': absorbed'}`); else if (w.soldiers[e.id] === me) lines.push(`A thrown blade hit you: ${e.part}`); break;
      case 'respawn': if (w.soldiers[e.id] === me) lines.push('You thawed back in at your gate'); break;
      case 'revive': if (w.soldiers[e.id] === me) lines.push(`${who(e.by)} thawed you`); else if (w.soldiers[e.by] === me) lines.push(`You thawed ${who(e.id)}`); break;
      case 'wave': lines.push(e.phase === 'start' ? `WAVE ${e.n}: ${e.count} Drifters out of the vents` : `Wave ${e.n} cleared`); break;
      case 'flag': lines.push(`The ${e.side === side ? 'our' : 'enemy'} flag: ${e.what}${e.by >= 0 ? ` (${who(e.by)})` : ''}`); break;
      case 'hold': if (w.soldiers[e.id] === me) lines.push(`You are carrying ${who(e.body)}`); break;
      case 'end': { const o = outcome(w, side); lines.push(`BATTLE OVER: ${o.toUpperCase()} by ${e.how}`); break; }
    }
  }
  return lines;
}

/* ---------------- the Tab map, as text ---------------- */
// top-down, x across, z down the page with the enemy gate at the top. Like the HUD map, it shows every
// soldier that is not frozen: the tactical map is a sensor the suits have, not a guess
export function asciiMap(w, pilotId, size = 31) {
  bind(w); const p = w.pilots[pilotId], side = p.side, flip = side === 1 ? -1 : 1, grid = Array.from({ length: size }, () => Array(size).fill('·'));
  const half = w.round ? SPHERE_R : H; // the sphere bulges past its gates at the waist
  const cell = (x, z) => [Math.max(0, Math.min(size - 1, Math.floor((x * flip + half) / (half * 2) * size))), Math.max(0, Math.min(size - 1, Math.floor((z * flip + half) / (half * 2) * size)))];
  for (const st of w.stars) for (let x = st.min.x; x <= st.max.x; x += 2) for (let z = st.min.z; z <= st.max.z; z += 2) { const [i, j] = cell(x, z); grid[j][i] = '#'; }
  for (const m of w.soldiers) { if (m.full || m === p.soldier) continue; const [i, j] = cell(m.pos.x, m.pos.z); grid[j][i] = m.army.side === side ? 'o' : 'x'; }
  { const [i, j] = cell(p.soldier.pos.x, p.soldier.pos.z); grid[j][i] = '@'; } // you, on top of whatever shares your cell
  const top = grid[0], bottom = grid[size - 1], mid = Math.floor(size / 2);
  top[mid] = 'E'; bottom[mid] = 'G';
  return [`enemy gate (E) at the top, your gate (G) at the bottom. @ you, o yours, x enemy, # star. ${half * 2} m across`, ...grid.map(r => r.join(''))].join('\n');
}
