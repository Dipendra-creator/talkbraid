// Log-mel features for the voice model: 80 bands, 25 ms frames every 10 ms, 16 kHz mono in [-1, 1].
// Follows the usual Kaldi recipe (DC removed, pre-emphasis 0.97, Povey window), then takes off the mean of each band.
const N = 512, LEN = 400, HOP = 160, BANDS = 80, RATE = 16000;
const mel = f => 1127 * Math.log(1 + f / 700);

const win = Float64Array.from({ length: LEN }, (_, i) => Math.pow(0.5 - 0.5 * Math.cos(2 * Math.PI * i / (LEN - 1)), 0.85));
const rev = Uint16Array.from({ length: N }, (_, i) => { let r = 0; for (let b = 0; b < 9; b++) r |= ((i >> b) & 1) << (8 - b); return r; });
const cos = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N));
const sin = Float64Array.from({ length: N / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / N));
const bank = (() => {
  const lo = mel(20), step = (mel(RATE / 2) - lo) / (BANDS + 1), out = [];
  for (let b = 0; b < BANDS; b++) {
    const l = lo + b * step, c = l + step, r = c + step; let first = -1; const w = [];
    for (let k = 0; k < N / 2; k++) {
      const m = mel(k * RATE / N); if (m <= l || m >= r) { if (first >= 0) break; continue; }
      if (first < 0) first = k; w.push(m <= c ? (m - l) / step : (r - m) / step);
    }
    out.push({ first: Math.max(first, 0), w });
  }
  return out;
})();

function fft(re, im) {
  for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { const a = re[i], b = im[i]; re[i] = re[j]; im[i] = im[j]; re[j] = a; im[j] = b; } }
  for (let size = 2; size <= N; size *= 2) {
    const half = size / 2, step = N / size;
    for (let s = 0; s < N; s += size) for (let k = 0; k < half; k++) {
      const i = s + k, j = i + half, c = cos[k * step], d = sin[k * step], x = re[j] * c - im[j] * d, y = re[j] * d + im[j] * c;
      re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y;
    }
  }
}

export function fbank(pcm) {
  const frames = pcm.length < LEN ? 0 : 1 + Math.floor((pcm.length - LEN) / HOP), out = new Float32Array(frames * BANDS);
  const re = new Float64Array(N), im = new Float64Array(N), mean = new Float64Array(BANDS);
  for (let f = 0; f < frames; f++) {
    const o = f * HOP; let dc = 0; for (let i = 0; i < LEN; i++) dc += pcm[o + i]; dc /= LEN;
    re.fill(0); im.fill(0);
    for (let i = 0; i < LEN; i++) { const x = pcm[o + i] - dc, p = (i ? pcm[o + i - 1] : pcm[o]) - dc; re[i] = (x - 0.97 * p) * win[i]; }
    fft(re, im);
    for (let b = 0; b < BANDS; b++) {
      const { first, w } = bank[b]; let e = 0;
      for (let k = 0; k < w.length; k++) { const q = first + k; e += w[k] * (re[q] * re[q] + im[q] * im[q]); }
      mean[b] += out[f * BANDS + b] = Math.log(Math.max(e, 1.1920929e-7));
    }
  }
  for (let b = 0; b < BANDS; b++) { const m = mean[b] / (frames || 1); for (let f = 0; f < frames; f++) out[f * BANDS + b] -= m; }
  return { data: out, frames, bands: BANDS };
}
