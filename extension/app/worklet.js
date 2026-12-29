// Two inputs (0: microphone, 1: meeting) to 16 kHz mono, 40 ms at a time. An input that is silent or gone still counts
// as silence, so both keep one clock. The resampling follows the tinyasr web demo (GPL-3.0-or-later).
class Down {
  constructor() { this.r = sampleRate / 16000; this.t = 0; this.p = 0; this.q = 0; this.o = []; }
  add(chs, n) {
    const c = new Float32Array(n), x = new Float32Array(n); for (const ch of chs) for (let j = 0; j < n; j++) c[j] += ch[j] / chs.length;
    for (let j = 0; j < n; j++) { const a = j > 0 ? c[j - 1] : this.p, b = c[j], d = j + 1 < n ? c[j + 1] : c[j]; x[j] = this.r >= 2 ? (a + b + d) / 3 : b; }
    let t = this.t; while (t < n - 1) { const k = Math.floor(t), f = t - k, a = k < 0 ? this.q : x[k]; this.o.push(a + (x[k + 1] - a) * f); t += this.r; }
    this.t = t - n; this.p = c[n - 1]; this.q = x[n - 1];
  }
}
class Two extends AudioWorkletProcessor {
  constructor() { super(); this.d = [new Down(), new Down()]; }
  process(inputs, outputs) {
    const n = outputs[0][0].length; this.d.forEach((d, i) => d.add(inputs[i] || [], n));
    if (this.d[0].o.length >= 640) { const [a, b] = this.d.map(d => { const o = Float32Array.from(d.o); d.o = []; return o; }); this.port.postMessage([a, b], [a.buffer, b.buffer]); }
    return true;
  }
}
registerProcessor('two', Two);
