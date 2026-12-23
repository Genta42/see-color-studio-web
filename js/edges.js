// SEE Color Studio · clean edges for painted walls: used by the painter and by the wall finder's worker.

// 3x3 box blur of a 0/1 mask -> 0..255 alpha for anti-aliased edges
export function feather(m, w, h) {
  const o = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      s += m[yy * w + xx]; n++;
    }
    o[y * w + x] = Math.round(255 * s / n);
  }
  return o;
}

// mean over a (2r+1)² window, clipped at the picture's edges (separable running sums)
export function boxMean(src, w, h, r) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let x = 0; x <= Math.min(r, w - 1); x++) s += src[o + x];
    for (let x = 0; x < w; x++) {
      tmp[o + x] = s / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1);
      if (x + r + 1 < w) s += src[o + x + r + 1];
      if (x - r >= 0) s -= src[o + x - r];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = 0; y <= Math.min(r, h - 1); y++) s += tmp[y * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = s / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1);
      if (y + r + 1 < h) s += tmp[(y + r + 1) * w + x];
      if (y - r >= 0) s -= tmp[(y - r) * w + x];
    }
  }
  return out;
}

// Edge-true alpha for a pre-drawn wall. The drawn map can be a few pixels off at a lamp, plant or sofa,
// which smears paint onto the object or leaves a pale rim of old wall (ℂ 2026-12-21, ∆: "หยอดสีไม่เนียน
// ไม่ครบ หรือดูเปรอะเลอะ"). Within B px of the map's edge each pixel is placed by its own colour, on the
// line from the nearby object's colour (0) to the nearby wall's colour (1), both averaged from the photo
// just beyond that band. Where the two look alike, or one side has no samples, the drawn edge stays.
// `any` = every pre-drawn wall together: a neighbouring wall is not an object, so the edge towards it stays
// full here and seamShare() splits it.
export function edgeMask(m, L, A, Bc, w, h, any = m, B = 3, R = 7, minDE = 8) {
  const n = m.length, soft = feather(any, w, h), p = Float32Array.from(m), q = any === m ? p : Float32Array.from(any);
  const near = boxMean(p, w, h, B), nearAny = any === m ? near : boxMean(q, w, h, B);
  const cw = new Float32Array(n), co = new Float32Array(n);
  for (let i = 0; i < n; i++) { cw[i] = near[i] >= 0.999 ? 1 : 0; co[i] = nearAny[i] <= 0.001 ? 1 : 0; }
  const prod = (c, v) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = c[i] * v[i]; return boxMean(o, w, h, R); };
  const nw = boxMean(cw, w, h, R), no = boxMean(co, w, h, R);
  const wl = prod(cw, L), wa = prod(cw, A), wb = prod(cw, Bc), ol = prod(co, L), oa = prod(co, A), ob = prod(co, Bc);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = soft[i];
    if (nearAny[i] >= 0.999 || co[i] || nw[i] < 0.02 || no[i] < 0.02) continue;
    const Wl = wl[i] / nw[i], Wa = wa[i] / nw[i], Wb = wb[i] / nw[i], Ol = ol[i] / no[i], Oa = oa[i] / no[i], Ob = ob[i] / no[i];
    const dl = Wl - Ol, da = Wa - Oa, db = Wb - Ob, dd = dl * dl + da * da + db * db;
    if (dd < minDE * minDE) continue;
    const xl = L[i] - Ol, xa = A[i] - Oa, xb = Bc[i] - Ob, dE = Math.sqrt(dd);
    const t = (xl * dl + xa * da + xb * db) / dd, c = Math.max(0, Math.min(1, t));
    // how far the colour can be trusted: less when wall and object look alike, less when the pixel is neither
    // (a highlight on a rail, a shadow on the floor). The rest follows the drawn edge, so it stays straight.
    const off = Math.hypot(xl - c * dl, xa - c * da, xb - c * db) / dE;
    const trust = Math.max(0, Math.min(1, (dE - minDE) / 20)) * Math.max(0, Math.min(1, (0.6 - off) / 0.35));
    const own = t <= 0.1 ? 0 : t >= 0.9 ? 255 : 255 * (t - 0.1) / 0.8;
    out[i] = Math.round(soft[i] + (own - soft[i]) * trust);
  }
  return out;
}

// How much of each pixel's paint belongs to this area: 1 inside it, shared where two walls meet, 0 elsewhere.
// All areas' shares add up to 1, so no strip of the old wall shows along a seam.
export function seamShare(m, any, w, h) {
  const p = Float32Array.from(m), q = Float32Array.from(any), n = m.length, out = new Float32Array(n);
  const p1 = boxMean(p, w, h, 1), q1 = boxMean(q, w, h, 1), p3 = boxMean(p, w, h, 3), q3 = boxMean(q, w, h, 3);
  for (let i = 0; i < n; i++) out[i] = q1[i] > 0.01 ? p1[i] / q1[i] : q3[i] > 0.001 ? p3[i] / q3[i] : 0;
  for (let i = 0; i < n; i++) out[i] = Math.max(0, Math.min(1, out[i]));
  return out;
}
