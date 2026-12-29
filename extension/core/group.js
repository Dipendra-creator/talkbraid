// Puts vectors that sound alike into groups: average linkage, weighted by how much speech each vector stands for.
// near: how alike (cosine) two groups must be on average to become one. apart(i, j): pairs that must not be joined.
export function group(vs, weight, { near, apart = () => false }) {
  const n = vs.length, dim = vs[0]?.length || 0, id = Int32Array.from({ length: n }, (_, i) => i);
  if (n < 2) return id;
  // The average similarity of two groups is the dot product of their weighted mean vectors, so means are all we need.
  const mean = vs.map(v => Float32Array.from(v)), w = Float64Array.from(weight), alive = new Uint8Array(n).fill(1), foe = Array.from({ length: n }, () => new Set());
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (apart(i, j)) { foe[i].add(j); foe[j].add(i); }
  const best = new Int32Array(n).fill(-1), sim = new Float64Array(n).fill(-2);
  const like = (a, b) => { const x = mean[a], y = mean[b]; let s = 0; for (let k = 0; k < dim; k++) s += x[k] * y[k]; return s; };
  const seek = i => { best[i] = -1; sim[i] = -2; for (let j = 0; j < n; j++) if (j !== i && alive[j] && !foe[i].has(j)) { const s = like(i, j); if (s > sim[i]) { sim[i] = s; best[i] = j; } } };
  for (let i = 0; i < n; i++) seek(i);
  for (;;) {
    let a = -1; for (let i = 0; i < n; i++) if (alive[i] && best[i] >= 0 && (a < 0 || sim[i] > sim[a])) a = i;
    if (a < 0 || sim[a] < near) break;
    const b = best[a], t = w[a] + w[b]; for (let k = 0; k < dim; k++) mean[a][k] = (mean[a][k] * w[a] + mean[b][k] * w[b]) / t;
    w[a] = t; alive[b] = 0; for (const f of foe[b]) { foe[a].add(f); foe[f].add(a); }
    for (let i = 0; i < n; i++) if (id[i] === b) id[i] = a;
    seek(a); for (let i = 0; i < n; i++) if (alive[i] && i !== a) { if (best[i] === a || best[i] === b) seek(i); else if (!foe[i].has(a)) { const s = like(i, a); if (s > sim[i]) { sim[i] = s; best[i] = a; } } }
  }
  return id;
}
