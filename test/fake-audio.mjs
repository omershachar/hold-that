// An AudioContext that makes no sound: it keeps every node it was asked for, what each is connected to, and what was written to its parameters
const param = value => ({ value, sets: [], curves: [], setValueAtTime(v, t) { this.sets.push([v, t]); }, linearRampToValueAtTime(v, t) { this.sets.push([v, t]); }, exponentialRampToValueAtTime(v, t) { this.sets.push([v, t]); }, setTargetAtTime(v, t) { this.sets.push([v, t]); }, setValueCurveAtTime(curve, at, len) { this.curves.push({ curve, at, len }); }, cancelScheduledValues() { } });
const PARAMS = { Gain: ['gain'], Oscillator: ['frequency', 'detune'], BiquadFilter: ['frequency', 'Q'], StereoPanner: ['pan'], Delay: ['delayTime'], DynamicsCompressor: ['threshold', 'knee', 'ratio', 'attack', 'release'], WaveShaper: [], Convolver: [], BufferSource: [], Analyser: [] };
export function fakeContext() {
  const made = [], ctx = { made, currentTime: 0, sampleRate: 8000, baseLatency: 0.01, state: 'running', destination: { kind: 'Destination', to: [] }, createBuffer: (ch, n) => ({ duration: n / 8000, data: Array.from({ length: ch }, () => new Float32Array(n)), getChannelData(c) { return this.data[c]; } }) };
  for (const kind in PARAMS) ctx['create' + kind] = () => { const n = { kind, to: [], cut: false, connect(d) { n.to.push(d); return d; }, disconnect() { n.cut = true; }, start(t = 0) { n.t0 = t; }, stop(t = 0) { n.t1 = t; } }; for (const k of PARAMS[kind]) n[k] = param(k === 'gain' ? 1 : 0); made.push(n); return n; };
  return ctx;
}
