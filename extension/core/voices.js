// Tells voices apart in one audio track.
//
// Every STEP seconds the last WINDOW seconds go through two small models: `turns` marks who speaks when inside the
// window (up to three voices, without knowing who they are), `voice` turns each of those voices into a vector. The
// vectors of the whole meeting are then grouped, so a voice keeps its number from window to window.
//
// The models come from outside as two async functions, so this file runs anywhere:
//   turns(pcm: Float32Array of 160000) -> { data: Float32Array, frames, classes: 7 }   (log) scores per frame
//   voice(pcm) -> Float32Array                                                         one vector per stretch of speech
import { group } from './group.js';

export const RATE = 16000, WINDOW = 10, STEP = 5;
const SETS = [[], [0], [1], [2], [0, 1], [0, 2], [1, 2]]; // what each of the seven classes means
const ENOUGH = 0.6;  // seconds of speech alone that a voice needs in a window to be compared
const SURE = 1.5;    // seconds of speech that a new voice needs before it counts as a person

export class Voices {
  constructor({ turns, voice, near = 0.55 }) {
    this.turns = turns; this.voice = voice; this.near = near;
    this.buf = new Float32Array(WINDOW * RATE); this.end = 0; this.next = STEP * RATE;
    this.items = []; this.windows = []; this.count = 0; this.grouped = 0;
  }
  get time() { return this.end / RATE; }

  // Add audio. Resolves to true when the voices were looked at again.
  async push(pcm) {
    let looked = false;
    for (let o = 0; o < pcm.length;) {
      const n = Math.min(pcm.length - o, this.next - this.end);
      this.#keep(pcm.subarray(o, o + n)); o += n;
      if (this.end === this.next) { this.next += STEP * RATE; await this.#look(); looked = true; }
    }
    return looked;
  }
  async finish() { if (this.end > (this.windows.at(-1)?.end ?? 0) * RATE + RATE / 5) await this.#look(); this.#regroup(); }

  #keep(x) { if (!x.length) return; this.buf.copyWithin(0, x.length); this.buf.set(x, this.buf.length - x.length); this.end += x.length; }

  async #look() {
    const pcm = this.buf.slice(), end = this.end / RATE, start = end - WINDOW;
    let loud = 0; for (let i = 0; i < pcm.length; i += 7) if (Math.abs(pcm[i]) > loud) loud = Math.abs(pcm[i]);
    if (loud < 0.002) { this.windows.push({ start, end, frames: 0, act: null, ids: [] }); return; }
    const { data, frames, classes } = await this.turns(pcm), act = new Uint8Array(frames); // one bit per local voice
    for (let f = 0; f < frames; f++) { let best = 0; for (let c = 1; c < classes; c++) if (data[f * classes + c] > data[f * classes + best]) best = c; for (const s of SETS[best]) act[f] |= 1 << s; }
    const ids = [-1, -1, -1], w = this.windows.length, per = pcm.length / frames;
    for (let s = 0; s < 3; s++) {
      const take = only => { const parts = []; let n = 0; for (let f = 0, a = -1; f <= frames; f++) { const on = f < frames && (only ? act[f] === 1 << s : act[f] >> s & 1); if (on && a < 0) a = f; if (!on && a >= 0) { const p = pcm.subarray(Math.floor(a * per), Math.floor(f * per)); parts.push(p); n += p.length; a = -1; } } return { parts, n }; };
      const { parts, n } = take(true); if (n < ENOUGH * RATE) continue;
      const x = new Float32Array(n); let o = 0; for (const p of parts) { x.set(p, o); o += p.length; }
      const v = await this.voice(x); let l = 0; for (const q of v) l += q * q; l = Math.sqrt(l) || 1;
      ids[s] = this.items.length; this.items.push({ v: Float32Array.from(v, q => q / l), w, secs: n / RATE });
    }
    this.windows.push({ start, end, frames, act, ids });
    // Grouping everything again costs more as the meeting grows, so later it waits until there is a tenth more to group.
    const n = this.items.length; if (n < 300 || n >= this.grouped * 1.1) { this.#regroup(); this.grouped = n; } else for (const i of ids) if (i >= 0) this.#nearest(i);
  }

  #nearest(i) {
    const sum = new Map(); let best = -1, at = -1;
    for (let j = 0; j < i; j++) { const k = this.items[j].id; if (k == null || k < 0) continue; const e = sum.get(k) || [0, 0]; e[0] += dot(this.items[i].v, this.items[j].v); e[1]++; sum.set(k, e); }
    for (const [k, [s, n]] of sum) if (s / n > best) { best = s / n; at = k; }
    this.items[i].id = at;
  }

  // Group all vectors, then give each group the number that most of its members had before.
  #regroup() {
    const it = this.items; if (!it.length) return;
    const g = group(it.map(x => x.v), it.map(x => x.secs), { near: this.near, apart: (a, b) => it[a].w === it[b].w });
    const groups = new Map(); g.forEach((k, i) => { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    const list = [...groups.values()].map(m => ({ m, secs: m.reduce((s, i) => s + it[i].secs, 0) })).sort((a, b) => b.secs - a.secs), used = new Set();
    for (const { m, secs } of list) {
      const votes = new Map(); for (const i of m) if (it[i].id >= 0) votes.set(it[i].id, (votes.get(it[i].id) || 0) + it[i].secs);
      let id = -1; for (const [k] of [...votes].sort((a, b) => b[1] - a[1])) if (!used.has(k)) { id = k; break; }
      if (id < 0 && secs >= SURE) id = this.count++;
      if (id >= 0) used.add(id); for (const i of m) it[i].new = id;
    }
    for (const x of it) { x.id = x.new; delete x.new; }
  }

  // Who speaks between two times (seconds): the number of the voice heard most, or -1.
  who(from, to) {
    const score = new Map(), first = Math.min(this.windows.length - 1, Math.floor(from / STEP)); // window k ends at (k + 1) * STEP
    for (let k = Math.max(0, first); k < this.windows.length && this.windows[k].start < to; k++) {
      const w = this.windows[k]; if (!w.frames) continue; const per = WINDOW / w.frames;
      const a = Math.max(0, Math.floor((from - w.start) / per)), b = Math.min(w.frames - 1, Math.ceil((to - w.start) / per));
      for (let f = a; f <= b; f++) for (let s = 0; s < 3; s++) if (w.act[f] >> s & 1 && w.ids[s] >= 0) { const id = this.items[w.ids[s]].id; if (id >= 0) score.set(id, (score.get(id) || 0) + 1); }
    }
    let best = -1, top = 0; for (const [k, n] of score) if (n > top) { top = n; best = k; } return best;
  }
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
