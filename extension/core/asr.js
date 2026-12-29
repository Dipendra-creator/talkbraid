// Speech to text with tinyasr (https://github.com/dkaraush/tinyasr, GPL-3.0-or-later), a WebAssembly library.
// One Engine holds one language model; every audio track gets its own Session on it.
export class Engine {
  // wasm, model and vad are ArrayBuffers: tinyasr*.wasm, an unpacked .tzf file and silero_vad.onnx.
  static async load({ wasm, model, vad, now = () => performance.now() / 1000 }) {
    const { instance } = await WebAssembly.instantiate(wasm, { env: { now } });
    const e = new Engine(); e.x = instance.exports;
    const a = e.put(new Uint8Array(model)), v = e.put(new Uint8Array(vad)), err = e.x.tinyasr_alloc(512); e.bytes[err] = 0;
    e.models = e.x.tinyasr_load(a[0], a[1], v[0], v[1], err, 512); const why = e.text(err);
    e.free(a); e.free(v); e.free([err, 512]);
    if (!e.models) throw new Error(why || 'This speech model could not be read.');
    return e;
  }
  get bytes() { return new Uint8Array(this.x.memory.buffer); }
  put(b) { const p = this.x.tinyasr_alloc(b.length); this.bytes.set(b, p); return [p, b.length]; }
  free([p, n]) { this.x.tinyasr_dealloc(p, n); }
  text(p) { if (!p) return ''; const m = this.bytes; let e = p; while (m[e]) e++; return new TextDecoder().decode(m.slice(p, e)); }
  open(lang, how) { return new Session(this, lang, how); }
}

export class Session {
  constructor(engine, lang, { light = false } = {}) {
    this.e = engine; const { x } = engine, l = engine.put(new TextEncoder().encode(lang + '\0')), err = x.tinyasr_alloc(512); engine.bytes[err] = 0;
    this.s = x.tinyasr_session_new(engine.models, l[0], x.tinyasr_clock(), 1, light ? 1 : 0, err, 512); const why = engine.text(err);
    engine.free(l); engine.free([err, 512]); if (!this.s) throw new Error(why || `The speech model has no "${lang}".`);
  }
  // Both return the library's events: commit (final words), partial (words that may still change), eou (end of a turn).
  push(pcm) {
    const { x } = this.e, n = pcm.length * 4, p = x.tinyasr_alloc(n); new Float32Array(x.memory.buffer, p, pcm.length).set(pcm);
    const out = this.e.text(x.tinyasr_session_push(this.s, p, pcm.length)); x.tinyasr_dealloc(p, n); return JSON.parse(out || '[]');
  }
  finish() { if (!this.s) return []; const out = this.e.text(this.e.x.tinyasr_session_finish(this.s)); this.e.x.tinyasr_session_free(this.s); this.s = 0; return JSON.parse(out || '[]'); }
}
