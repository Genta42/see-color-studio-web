// SEE Color Studio · paint quantity helpers (pure, tested in tests/run.html)

// Which can sizes to buy: least paint left over, then fewest cans.
// Exact change-making DP on 0.05-unit steps: O(total × sizes), fine for any house-sized job.
export function bestCans(need, sizes) {
  const U = 20;
  const s = [...new Set(sizes)].filter(x => x > 0).sort((a, b) => b - a);
  if (!(need > 0) || !s.length) return [];
  const u = s.map(x => Math.round(x * U));
  const target = Math.ceil(need * U - 1e-6), limit = target + Math.max(...u);
  const cans = new Int32Array(limit + 1).fill(-1), from = new Int32Array(limit + 1).fill(-1);
  cans[0] = 0;
  for (let t = 1; t <= limit; t++)
    for (let k = 0; k < u.length; k++) {
      const prev = t - u[k];
      if (prev >= 0 && cans[prev] >= 0 && (cans[t] < 0 || cans[prev] + 1 < cans[t])) { cans[t] = cans[prev] + 1; from[t] = k; }
    }
  let t = target; while (t <= limit && cans[t] < 0) t++;
  if (t > limit) return [];
  const count = new Array(s.length).fill(0);
  for (let x = t; x > 0; x -= u[from[x]]) count[from[x]]++;
  return count.map((n, k) => ({ size: s[k], n })).filter(x => x.n);
}

// Net paintable area: walls minus standard door (0.9×2.1 m) and window (1.2×1.2 m) openings.
export function netArea(width, height, doors = 0, windows = 0) {
  return Math.max(0, width * height - doors * 1.89 - windows * 1.44);
}

export function litresNeeded(area, coats, coverage) {
  return (area * Math.max(1, coats)) / Math.max(0.5, coverage);
}
