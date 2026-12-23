// SEE Color Studio · from the wall finder's rough answer to a clean wall (ℂ 〶010).
// The model answers on a 256-point grid, about 5 photo pixels a step. Here the photo's own colours settle the rest:
// gaps you can see the wall through (chair legs, plants, a lamp's stand) join the wall, things standing in front
// leave it, and the edge moves onto the real outline. edgeMask() in edges.js then makes the soft last pixel.
import { boxMean, edgeMask } from './edges.js';

// answer { mask: logits W×H, W, H, w, h = the part of the grid the photo covers } -> logits at the photo's size
export function enlarge({ W, w, h }, mask, pw, ph) {
  const out = new Float32Array(pw * ph), xs = new Int32Array(pw), fx = new Float32Array(pw);
  const lastX = Math.max(0, Math.ceil(w) - 1), lastY = Math.max(0, Math.ceil(h) - 1);
  for (let x = 0; x < pw; x++) { const g = Math.max(0, Math.min(lastX, (x + 0.5) * w / pw - 0.5)); xs[x] = Math.min(lastX - 1, Math.floor(g)); fx[x] = g - xs[x]; }
  for (let y = 0; y < ph; y++) {
    const g = Math.max(0, Math.min(lastY, (y + 0.5) * h / ph - 0.5)), y0 = Math.min(lastY - 1, Math.floor(g)), fy = g - y0, a = y0 * W, b = a + W;
    for (let x = 0; x < pw; x++) {
      const i = xs[x], f = fx[x], t = mask[a + i] * (1 - f) + mask[a + i + 1] * f, u = mask[b + i] * (1 - f) + mask[b + i + 1] * f;
      out[y * pw + x] = t * (1 - fy) + u * fy;
    }
  }
  return out;
}

// connected parts of a 0/1 map: { id: Int32Array (0 = none), size: [0, …] }
function parts(m, w, h) {
  const n = m.length, id = new Int32Array(n), size = [0], q = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (!m[s] || id[s]) continue;
    const k = size.length; let a = 0, b = 0; q[b++] = s; id[s] = k;
    while (a < b) {
      const i = q[a++], x = i % w;
      if (x > 0 && m[i - 1] && !id[i - 1]) { id[i - 1] = k; q[b++] = i - 1; }
      if (x < w - 1 && m[i + 1] && !id[i + 1]) { id[i + 1] = k; q[b++] = i + 1; }
      if (i >= w && m[i - w] && !id[i - w]) { id[i - w] = k; q[b++] = i - w; }
      if (i < n - w && m[i + w] && !id[i + w]) { id[i + w] = k; q[b++] = i + w; }
    }
    size.push(b);
  }
  return { id, size };
}

// colour of the wall around every pixel: the photo averaged over the wall only, wide enough to reach across objects
function wallColour(sure, L, A, B, w, h) {
  const n = sure.length, R = Math.round(Math.max(w, h) * 0.035), out = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], have = new Uint8Array(n);
  let c = Float32Array.from(sure);
  for (let step = 1; step <= 4; step *= 2) { // near wall first; pixels with none nearby look further
    const nn = boxMean(c, w, h, R * step), sums = [L, A, B].map(v => { const t = new Float32Array(n); for (let i = 0; i < n; i++) t[i] = c[i] * v[i]; return boxMean(t, w, h, R * step); });
    for (let i = 0; i < n; i++) if (!have[i] && nn[i] > 0.04) { have[i] = 1; for (let k = 0; k < 3; k++) out[k][i] = sums[k][i] / nn[i]; }
  }
  return { L: out[0], A: out[1], B: out[2], have };
}

// on how many of 8 sides (across, down, diagonals) the wall is within D pixels
function sides(m, w, h, D) {
  const n = m.length, hits = new Uint8Array(n), run = new Uint16Array(n);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
    const y0 = dy < 0 ? h - 1 : 0, y1 = dy < 0 ? -1 : h, ys = dy < 0 ? -1 : 1, x0 = dx < 0 ? w - 1 : 0, x1 = dx < 0 ? -1 : w, xs = dx < 0 ? -1 : 1;
    for (let y = y0; y !== y1; y += ys) for (let x = x0; x !== x1; x += xs) {
      const i = y * w + x, px = x - dx, py = y - dy;
      run[i] = m[i] ? 1 : px < 0 || py < 0 || px >= w || py >= h ? 0 : run[py * w + px] && run[py * w + px] < D ? run[py * w + px] + 1 : 0;
      if (run[i]) hits[i]++;
    }
  }
  return hits;
}

// logits at photo size -> 0/1 wall. seed = index of the tapped pixel, always kept.
// cuts = corners from cornerSide(), as lines on the photo.
export function cutWall(logits, L, A, B, w, h, seed = -1, cuts = [], use = { even: 3, snap: [10], calm: { r: 12, step: 6, few: 0.1 }, add: { sides: 6, close: 3 }, off: 1 }) {
  const n = w * h, S = Math.max(w, h) / 1400, least = 12 * S * S, sx = seed % w, sy = (seed - sx) / w;
  const oneSide = m => { // only the tapped side of each corner
    for (const c of cuts) { const side = Math.sign(c.ca * sx + c.sa * sy - c.r) || 1; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (m[i] && (c.ca * x + c.sa * y - c.r) * side < 0) m[i] = 0; }
  };
  const m = new Uint8Array(n);
  if (use.even) logits = boxMean(logits, w, h, Math.round(use.even * S)); // evens out the grid's steps
  for (let i = 0; i < n; i++) m[i] = logits[i] > 0 ? 1 : 0;
  oneSide(m);
  // the edge moves onto the outline: each pixel near it goes to the side whose colour it has
  const snap = (r, R) => { const a = edgeMask(m, L, A, B, w, h, m, Math.max(2, Math.round(r * S)), Math.max(4, Math.round(R * S))); for (let i = 0; i < n; i++) m[i] = a[i] > 127 ? 1 : 0; };
  for (const r of use.snap || []) snap(r, r + 8);
  const near = boxMean(Float32Array.from(m), w, h, Math.max(2, Math.round(4 * S))), sure = new Uint8Array(n);
  for (let i = 0; i < n; i++) sure[i] = near[i] > 0.98 ? 1 : 0;
  const W = wallColour(sure, L, A, B, w, h), far = new Float32Array(n);
  // how far a pixel's colour is from the wall around it. Shade keeps the hue and dims the rest, so on a coloured
  // wall lightness counts little; on a white or grey wall it is all there is to go by
  for (let i = 0; i < n; i++) {
    if (!W.have[i]) { far[i] = 99; continue; }
    const r = Math.min(1.2, L[i] / Math.max(5, W.L[i])), wl = 0.6 - 0.4 * Math.min(1, Math.hypot(W.A[i], W.B[i]) / 18);
    far[i] = Math.hypot((L[i] - W.L[i]) * wl, A[i] - W.A[i] * r, B[i] - W.B[i] * r);
  }
  // where wall and neighbour look alike there is no outline to follow: a calm line instead of a ragged one.
  // A real outline (a clear step in colour close by) stays as it is
  if (use.calm) {
    const R = Math.max(2, Math.round(use.calm.r * S)), l = boxMean(L, w, h, 1), a = boxMean(A, w, h, 1), b = boxMean(B, w, h, 1), step = new Float32Array(n), g = 2;
    for (let y = g; y < h - g; y++) for (let x = g; x < w - g; x++) { const i = y * w + x; step[i] = Math.hypot(l[i + g] - l[i - g], a[i + g] - a[i - g], b[i + g] - b[i - g], l[i + g * w] - l[i - g * w], a[i + g * w] - a[i - g * w], b[i + g * w] - b[i - g * w]) > use.calm.step ? 1 : 0; }
    const lines = boxMean(step, w, h, Math.max(1, R >> 1));
    for (let k = 0; k < 3; k++) { const c = boxMean(Float32Array.from(m), w, h, R); for (let i = 0; i < n; i++) if (lines[i] < use.calm.few) m[i] = c[i] > 0.5 ? 1 : 0; }
    oneSide(m);
  }
  const smooth = boxMean(far, w, h, 1), out = m.slice(), part = new Uint8Array(n);
  // gaps with wall on most sides: between chair legs, leaves, rails
  if (use.add) {
    const s = sides(m, w, h, Math.round(70 * S));
    for (let i = 0; i < n; i++) part[i] = !m[i] && s[i] >= use.add.sides && smooth[i] < use.add.close && far[i] < use.add.close * 1.5 ? 1 : 0;
    const P = parts(part, w, h);
    for (let i = 0; i < n; i++) if (part[i] && P.size[P.id[i]] > least) out[i] = 1;
  }
  // things in front that the rough answer painted over: clearly another colour
  if (use.off) {
    for (let i = 0; i < n; i++) part[i] = m[i] && smooth[i] > 16 ? 1 : 0;
    const P = parts(part, w, h);
    for (let i = 0; i < n; i++) if (part[i] && P.size[P.id[i]] > least) out[i] = 0;
  }
  oneSide(out);
  if (seed >= 0) out[seed] = 1;
  return out;
}

// Tapped a bare spot beside painted wall: only the gap there, not the next wall. paint = 0/1 what is painted already.
// Plain wall colour around the tap, with paint within reach on at least 3 of 8 sides. -> 0/1 map, or null: not a gap
export function gapAt(paint, L, A, B, w, h, seed, { reach = 100, step = 1.2, close = 7, most = 0.03, other = 9 } = {}) {
  const n = w * h, S = Math.max(w, h) / 1400; if (paint[seed]) return null;
  const near = sides(paint, w, h, Math.round(reach * S)); if (near[seed] < 3) return null;
  const l = boxMean(L, w, h, 1), a = boxMean(A, w, h, 1), b = boxMean(B, w, h, 1), m = new Uint8Array(n), q = [seed]; m[seed] = 1;
  // clearly lighter or darker than the painted wall next to it: that is the next wall, not a gap in this one
  const R = Math.round(reach * S), sx = seed % w, sy = (seed - sx) / w, c = [0, 0, 0]; let have = 0;
  for (let y = Math.max(0, sy - R); y < Math.min(h, sy + R); y += 2) for (let x = Math.max(0, sx - R); x < Math.min(w, sx + R); x += 2) { const i = y * w + x; if (paint[i]) { have++; c[0] += l[i]; c[1] += a[i]; c[2] += b[i]; } }
  if (!have || Math.hypot(l[seed] - c[0] / have, a[seed] - c[1] / have, b[seed] - c[2] / have) > other) return null;
  let meets = 0;
  for (let k = 0; k < q.length; k++) {
    const i = q[k], x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= n || m[j]) continue;
      if (paint[j]) { meets++; continue; }
      if (near[j] < 3 || Math.hypot(l[j] - l[i], a[j] - a[i], b[j] - b[i]) > step || Math.hypot((l[j] - l[seed]) * 0.6, a[j] - a[seed], b[j] - b[seed]) > close) continue;
      m[j] = 1; q.push(j);
    }
    if (q.length > most * n) return null;
  }
  if (meets <= 12 * S) return null;
  // a calm outline, no loose ends
  const r = Math.max(1, Math.round(5 * S)), sm = boxMean(Float32Array.from(m, (v, i) => v | paint[i]), w, h, r);
  for (let i = 0; i < n; i++) m[i] = m[i] && sm[i] > 0.5 ? 1 : 0;
  return m;
}

// a corner found on the grid -> the same line on the photo, shifted onto the exact step in brightness.
// near, wide = the difference between its sides close by and further off: alike at a corner, near much smaller in a soft shadow.
// beyond = further still: gone when the line is the edge of a pole or a cable with the same wall behind it
export function placeLine(c, grid, m, L, A, B, w, h) {
  const kx = w / grid.w, ky = h / grid.h, x0 = c.ca * c.r, y0 = c.sa * c.r;
  // two points of the grid line, on the photo (grid point g covers photo pixels around (g + 0.5) × k)
  const P = [-1, 1].map(t => [(x0 - c.sa * t * 100 + 0.5) * kx, (y0 + c.ca * t * 100 + 0.5) * ky]);
  const base = Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]) - Math.PI / 2, mid = [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2];
  // turn and shift around the middle of the part that lies on the wall, not around a point off the photo
  const cy = h / 2, cx = mid[0] - (cy - mid[1]) * Math.tan(base), span = Math.ceil(2.5 * kx);
  let best = null;
  // the line within `turn` degrees and `move` pixels of the last one with the clearest step, `gap` pixels to each side of it
  const search = (angle, x, turn, by, move, gap) => {
    best = null;
    for (let da = -turn; da <= turn; da += by) {
      const a = angle + da * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), r0 = ca * x + sa * cy;
      for (let dr = -move; dr <= move; dr++) {
        const r = r0 + dr, v = [0, 0, 0]; let n = 0;
        for (let t = -h; t < h; t += 3) {
          const px = ca * r - sa * t, py = sa * r + ca * t, xi = Math.round(px + ca * gap), yi = Math.round(py + sa * gap), xj = Math.round(px - ca * gap), yj = Math.round(py - sa * gap);
          if (Math.min(xi, yi, xj, yj) < 0 || Math.max(xi, xj) >= w || Math.max(yi, yj) >= h) continue;
          const i = yi * w + xi, j = yj * w + xj; if (!m[i] || !m[j]) continue;
          const d = [L[i] - L[j], A[i] - A[j], B[i] - B[j]], q = Math.min(1, 6 / Math.max(0.01, Math.hypot(...d))); // one strong edge of a thing in front must not steer the line
          v[0] += d[0] * q; v[1] += d[1] * q; v[2] += d[2] * q; n++;
        }
        if (n < 12) continue;
        const score = Math.hypot(...v) / Math.sqrt(n);
        if (!best || score > best.score) best = { ca, sa, r, score, a, x: (r - sa * cy) / ca };
      }
    }
    return best;
  };
  if (!search(base, cx, 2, 0.25, span, 3)) return null;
  const rough = best; search(rough.a, rough.x, 2, 0.2, 4, 1); best ||= rough; // then exactly onto the step
  const jump = (gap, none = 0) => { // evenly averaged difference between the two sides, this far from the line
    const { ca, sa, r } = best, v = [0, 0, 0]; let n = 0;
    for (let t = -h; t < h; t += 2) for (const e of [gap - 1, gap, gap + 1]) {
      const px = ca * r - sa * t, py = sa * r + ca * t, xi = Math.round(px + ca * e), yi = Math.round(py + sa * e), xj = Math.round(px - ca * e), yj = Math.round(py - sa * e);
      if (Math.min(xi, yi, xj, yj) < 0 || Math.max(xi, xj) >= w || Math.max(yi, yj) >= h) continue;
      const i = yi * w + xi, j = yj * w + xj; if (!m[i] || !m[j]) continue;
      v[0] += L[i] - L[j]; v[1] += A[i] - A[j]; v[2] += B[i] - B[j]; n++;
    }
    return n ? Math.hypot(...v) / n : none;
  };
  const S = w / 1400, near = jump(Math.max(2, Math.round(4 * S))), wide = jump(Math.round(18 * S)), beyond = jump(Math.round(60 * S), near);
  return { ca: best.ca, sa: best.sa, r: best.r, near, wide, beyond };
}

// how firm an answer's outline is: 1 = the same shape whether the model is asked to be strict or generous
export function firmness(mask, { W, w, h }) {
  let a = 0, b = 0;
  for (let y = 0; y < Math.floor(h); y++) for (let x = 0; x < Math.floor(w); x++) { const v = mask[y * W + x]; if (v > 1) a++; if (v > -1) b++; }
  return b ? a / b : 0;
}
// the model's answers, small to large, without near copies, three at most -> { list, best: index of the likeliest }
export function sizesOf(answers, { W, w, h }) {
  const X = Math.floor(w), Y = Math.floor(h);
  const list = answers.map(a => { let n = 0; for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) if (a.mask[y * W + x] > 0) n++; return { ...a, n }; }).sort((a, b) => a.n - b.n);
  const alike = (a, b) => { let both = 0; for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { const i = y * W + x; if (a.mask[i] > 0 && b.mask[i] > 0) both++; } return both / Math.max(1, a.n + b.n - both) > 0.92; };
  const top = Math.max(...answers.map(a => a.score)), keep = [];
  for (const a of list) {
    const twin = keep.findIndex(b => alike(a, b));
    if (twin < 0) { if (a.n) keep.push(a); } else if (a.score > keep[twin].score) keep[twin] = a;
  }
  while (keep.length > 3) { const b = keep.findIndex(a => a.score === top); keep.splice(b > 1 ? 0 : keep.length - 1, 1); }
  return { list: keep, best: Math.max(0, keep.findIndex(a => a.score === top)) };
}

// Two walls of the same paint meet at a corner the model often runs across. A corner shows as a long straight line
// with one side evenly a little lighter than the other. Looks for such lines inside the answer, best first.
// Works on the model's grid: m = 0/1 answer, lab = [L, A, B] arrays of the photo at grid size.
export function cornerLines(m, lab, W, w, h, o = { step: 1.2, even: 0.8, cover: 0.7, long: 0.15, sharp: 1.3, tilt: 8, most: 24 }) {
  const X = Math.floor(w), Y = Math.floor(h);
  const at = (x, y) => (x < 0 || y < 0 || x >= X || y >= Y ? -1 : y * W + x);
  // best line at this angle and offset: the run of points with wall on both sides
  const measure = (ca, sa, r, gap) => { // line: points p with p·(ca, sa) = r; (ca, sa) is the direction across it
    const ds = [], len = Math.hypot(X, Y);
    for (let t = -len; t < len; t++) {
      const px = ca * r - sa * t, py = sa * r + ca * t;
      if (px < 1 || py < 1 || px >= X - 1 || py >= Y - 1) continue;
      let ok = true; const d = [0, 0, 0];
      for (const k of [gap, gap + 1.5]) {
        const i = at(Math.round(px + ca * k), Math.round(py + sa * k)), j = at(Math.round(px - ca * k), Math.round(py - sa * k));
        if (i < 0 || j < 0 || !m[i] || !m[j]) { ok = false; break; }
        for (let c = 0; c < 3; c++) d[c] += (lab[c][i] - lab[c][j]) / 2;
      }
      if (ok) ds.push([d, px, py]);
    }
    return ds;
  };
  const mean = ds => { const v = [0, 0, 0]; for (const [d] of ds) for (let c = 0; c < 3; c++) v[c] += d[c] / ds.length; return v; };
  const found = [];
  for (let deg = -o.tilt; deg <= o.tilt; deg += 2) { // upright lines only: a corner between two walls
    const a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), R = Math.hypot(X, Y);
    for (let r = -R; r <= R; r += 1) {
      const ds = measure(ca, sa, r, 1.5); if (ds.length < o.long * Y) continue;
      const v = mean(ds), size = Math.hypot(...v); if (size < o.step) continue;
      const even = ds.filter(([d]) => (d[0] * v[0] + d[1] * v[1] + d[2] * v[2]) > 0.35 * size * size).length / ds.length; if (even < o.even) continue;
      // how much of the wall's length along this direction the line covers
      let on = 0; for (let t = -R; t < R; t++) { const i = at(Math.round(ca * r - sa * t), Math.round(sa * r + ca * t)); if (i >= 0 && m[i]) on++; }
      let lo = 1e9, hi = -1e9; for (const [, px, py] of ds) { const t = -sa * px + ca * py; lo = Math.min(lo, t); hi = Math.max(hi, t); }
      if (ds.length < 0.55 * (hi - lo) || ds.length < o.cover * on) continue;
      // a slow change of light is not a corner: the step has to be sharper than its surroundings
      const wide = Math.max(...[-7, 7].map(k => { const e = measure(ca, sa, r + k, 1.5); return e.length > 8 ? Math.hypot(...mean(e)) : 0; }));
      if (size < o.sharp * wide) continue;
      found.push({ ca, sa, r, size, n: ds.length, score: size * Math.sqrt(ds.length) * even });
    }
  }
  found.sort((p, q) => q.score - p.score);
  const lines = [];
  for (const f of found) if (lines.length < o.most && !lines.some(c => alike(c, f, X, Y, 4))) lines.push(f);
  return lines;
}
// two lines that run within `near` of each other across the picture
function alike(a, b, w, h, near) { const at = (c, y) => (c.r - c.sa * y) / c.ca; return Math.abs(at(a, 0) - at(b, 0)) < near && Math.abs(at(a, h) - at(b, h)) < near; }
export const isCorner = c => c.near >= 1.7 && c.wide > 0 && c.near >= 0.65 * c.wide && c.beyond >= 0.3 * c.near; // checked against the hand-marked corners
// keep the tapped side of the corners that hold up on the photo itself -> { mask on the grid, cuts on the photo } or null
export function cornerSide(logits, grid, lines, photo, seed, least = 0.05) {
  const { W } = grid, X = Math.floor(grid.w), Y = Math.floor(grid.h), { w, h, L, A, B } = photo;
  if (!lines.length) return null;
  const big = Uint8Array.from(enlarge(grid, logits, w, h), v => (v > 0 ? 1 : 0)), out = Uint8Array.from(logits, v => (v > 0 ? 1 : 0)), cuts = [];
  const sx = seed % w, sy = (seed - sx) / w, kx = w / grid.w, ky = h / grid.h;
  for (const l of lines) {
    const c = placeLine(l, grid, big, L, A, B, w, h);
    if (!c || !isCorner(c) || cuts.length === 3 || cuts.some(q => alike(q, c, w, h, 6 * kx))) continue;
    const side = Math.sign(c.ca * sx + c.sa * sy - c.r) || 1, far = (x, y) => (c.ca * (x + 0.5) * kx + c.sa * (y + 0.5) * ky - c.r) * side < 0;
    let off = 0, all = 0;
    for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) if (out[y * W + x]) { all++; if (far(x, y)) off++; }
    if (off < least * all) continue; // a thin strip along the edge is a frame or a shadow, not another wall
    cuts.push(c);
    for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) if (far(x, y)) out[y * W + x] = 0;
  }
  return cuts.length ? { mask: out, cuts } : null;
}
