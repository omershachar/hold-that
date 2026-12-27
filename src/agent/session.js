// A seat for an agent: either a battle of its own run in-process (time only moves when the agent acts,
// so a slow thinker is not punished, but every action costs a human reaction time), or a seat in a
// room on a multiplayer server, in real time, next to people.
import { createWorld, setCommand, step, drainEvents, finishTraining, isArena, bind, overGate, GAME_MIND, STEP, GATE_Z } from '../sim/index.js';
import { PROTOCOL, createMirror, applySnapshot, advanceMirror } from '../net/protocol.js';
import { worldOptions } from '../net/config.js';
import { AgentView, narrate } from './agent.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

export class LocalSession {
  constructor({ battle = 0, diff = 1, seed, reaction = 0.25, side = 0, map, arms, lines, team, mines } = {}) {
    const arena = isArena(battle); this.side = arena ? side : 0;
    this.world = createWorld({ ...worldOptions({ battle, diff, seed, map, arms, lines, team, mines }), mind: GAME_MIND, crouch: true, freeHands: true, handgun: true, roll: true, ...(arena ? { seats: [this.side] } : { pilots: 1 }) }); this.pilotId = 0; this.remote = false;
    this.view = new AgentView(); this.view.faceRoom(this.side); this.reaction = reaction; this.heard = [];
    drainEvents(this.world);
  }
  // step the world for `seconds`, sending the agent's command every tick; stop early when `until` says so
  async advance(seconds, until) {
    const w = this.world, n = Math.max(1, Math.round(seconds / STEP)); let i = 0, stopped = null;
    for (; i < n && !w.result; i++) {
      const c = this.view.command(); this.last = c; setCommand(w, this.pilotId, c); step(w); this.hear1();
      if (until) { stopped = until(w); if (stopped) { i++; break; } }
    }
    if (!stopped && w.result) stopped = 'the battle is over';
    return { elapsed: Math.round(i * STEP * 100) / 100, stopped };
  }
  // training has no enemy to beat: the course ends when you go through the far gate
  pastFarGate() { bind(this.world); const s = this.world.pilots[0].soldier; return s.pos.z < GATE_Z[1] - 0.5 && overGate(s.pos.x, s.pos.y); }
  // A decision takes effect a reaction time after the moment it was made, as it does for a person at the
  // controls: until then the body keeps doing what it was doing (the previous held input, no new actions)
  async act() {
    const w = this.world, next = this.view.command(), held = { ...(this.last || next), push: null, fire: false, takeover: false, order: null, slash: false, throw: false, swap: false, stow: false, slot: 0, last: false, use: false, lay: false, detonate: false };
    const n = Math.round(this.reaction / STEP);
    for (let i = 0; i < n && !w.result; i++) { setCommand(w, this.pilotId, held); step(w); this.hear1(); }
    if (!w.result) { setCommand(w, this.pilotId, next); step(w); this.hear1(); }
    this.last = next; return { elapsed: (n + 1) * STEP };
  }
  hear1() { const w = this.world; this.heard.push(...narrate(w, this.pilotId, drainEvents(w))); if (w.training && !w.result && this.pastFarGate()) finishTraining(w); }
  hear() { const h = this.heard; this.heard = []; return h; }
  close() { }
}

export class RemoteSession {
  static async connect({ url, name = 'Agent', room, create, side } = {}) {
    // a join that fails (no such room, room full, server full, wrong protocol) closes its socket, or it holds one of the server's client slots until the agent leaves
    const s = new RemoteSession(); try { await s.open(url, name); await s.enter({ room, create, side }); } catch (e) { s.close(); throw e; } return s;
  }
  // the open rooms of a server, asked without taking a seat
  static async rooms(url) { const s = new RemoteSession(); try { await s.open(url, 'Agent'); s.send({ t: 'list' }); return (await s.next(m => m.t === 'rooms', 5000)).list; } finally { s.close(); } }
  constructor() { this.remote = true; this.view = new AgentView(); this.heard = []; this.inbox = []; this.waiters = []; this.world = null; this.reaction = 0; }
  open(url, name) {
    const u = new URL(url); u.protocol = u.protocol === 'https:' || u.protocol === 'wss:' ? 'wss:' : 'ws:'; if (!u.pathname.endsWith('/ws')) u.pathname = u.pathname.replace(/\/?$/, '/ws');
    this.ws = new WebSocket(u.toString());
    this.ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } try { this.onMessage(m); } catch { this.heard.push('Server: a message could not be read.'); } }; // a broken or hostile server may not take the agent's process down
    this.ws.onclose = () => { this.closed = true; this.heard.push('Server: the connection closed.'); for (const w of this.waiters.splice(0)) w.rej(new Error('the connection to the server closed')); };
    return new Promise((res, rej) => {
      this.ws.onerror = () => rej(new Error(`could not connect to ${u}`));
      this.next(m => m.t === 'welcome', 5000).then(m => { if (m.v !== PROTOCOL) { this.close(); rej(new Error(`server speaks protocol ${m.v}, this agent ${PROTOCOL}`)); } else { this.id = m.id; this.send({ t: 'hello', name }); res(); } }, rej);
    });
  }
  send(m) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  onMessage(m) {
    if (m.t === 'start') { this.world = createMirror(m.config); if (m.snap) applySnapshot(this.world, { ...m.snap, ev: [] }, performance.now() / 1000); this.pilotId = m.pilot; this.side = m.side; this.view.faceRoom(m.side); }
    else if (m.t === 'snap' && this.world) { applySnapshot(this.world, m, performance.now() / 1000); this.heard.push(...narrate(this.world, this.pilotId, this.world.events)); this.world.events = []; }
    else if (m.t === 'room') this.room = m;
    else if (m.t === 'error') this.heard.push(`Server: ${m.msg}`);
    for (const w of this.waiters.slice()) if (w.pred(m)) { this.waiters.splice(this.waiters.indexOf(w), 1); w.res(m); return; }
    this.inbox.push(m); if (this.inbox.length > 50) this.inbox.shift();
  }
  next(pred, ms = 10000) {
    const i = this.inbox.findIndex(pred); if (i >= 0) return Promise.resolve(this.inbox.splice(i, 1)[0]);
    return new Promise((res, rej) => { const w = { pred, res, rej }; this.waiters.push(w); setTimeout(() => { const k = this.waiters.indexOf(w); if (k >= 0) { this.waiters.splice(k, 1); rej(new Error('timed out waiting for the server')); } }, ms); });
  }
  async enter({ room, create, side }) {
    if (room) this.send({ t: 'join', code: room }); else this.send({ t: 'create', ...create, battle: create?.battle ?? 'versus', diff: create?.diff ?? 1, public: true });
    const r = await Promise.race([this.next(m => m.t === 'room'), this.next(m => m.t === 'error').then(e => { throw new Error(e.msg); })]);
    if (side != null) this.send({ t: 'side', side });
    return r;
  }
  // who starts the battle: the name of the host, or null when it is this agent
  get host() { const me = this.room && this.room.players.find(p => p.id === this.id), h = this.room && this.room.players.find(p => p.id === this.room.host); return me && h === me ? null : h ? h.name : 'the host'; }
  // in the lobby: until the host starts it, or the time is up
  async lobby(seconds) { const t0 = performance.now(); while (!this.world && !this.closed && (performance.now() - t0) / 1000 < seconds) await sleep(50); return !!this.world; }
  start() { this.send({ t: 'start' }); return this.next(m => m.t === 'start', 5000); }
  // real time: the battle does not wait. Commands go out at 30 Hz while the agent "holds" its input
  async advance(seconds, until) {
    if (!this.world) { await sleep(seconds * 1000); return { elapsed: seconds, stopped: 'not started' }; }
    const t0 = performance.now(); let stopped = null;
    while ((performance.now() - t0) / 1000 < seconds && !this.world.result && !this.closed) {
      this.send({ t: 'cmd', c: this.view.command() });
      advanceMirror(this.world, performance.now() / 1000);
      await sleep(33);
      if (until) { stopped = until(this.world, []); if (stopped) break; }
    }
    return { elapsed: Math.round((performance.now() - t0) / 10) / 100, stopped };
  }
  async act() { this.send({ t: 'cmd', c: this.view.command() }); await sleep(50); return { elapsed: 0.05 }; }
  hear() { const h = this.heard; this.heard = []; return h; }
  close() { try { this.send({ t: 'leave' }); this.ws.close(); } catch { } }
}
