// The microphone's samples, a tenth of a second at a time, handed to the page from the sound's own thread: a slow frame delays them and loses none.
class Ears extends AudioWorkletProcessor {
  constructor() { super(); this.n = 0; this.b = new Float32Array(Math.round(sampleRate / 10)); }
  process([input]) { const d = input && input[0]; if (d) for (let i = 0; i < d.length; i++) { this.b[this.n++] = d[i]; if (this.n === this.b.length) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(Math.round(sampleRate / 10)); this.n = 0; } } return true; }
}
registerProcessor('ears', Ears);
