// SEE Color Studio · wall finishes (สีสร้างลาย) — 〶008 · ℂ CODETIER
// Every finish is drawn by code (no copied photos). A finish makes one seamless tile that covers
// `tileCm` × `tileCm` of real wall: D = lightness offset in L* units, S = sheen 0..1.
// The painter maps each wall pixel to centimetres, so a 28 cm trowel mark stays 28 cm on any photo.
import { labToLinearRgb, linearToSrgb8, hexToLab } from './color.js';

const RES = 512;

// ---------- seamless noise ----------
function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed + 1, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const mod = (a, n) => ((a % n) + n) % n;
const smooth = t => t * t * (3 - 2 * t);
const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// value noise on a torus: u,v in tile units, px/py = lattice cells across the tile (integers)
function vnoise(u, v, px, py, seed) {
  const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y);
  const sx = smooth(x - xi), sy = smooth(y - yi);
  const x0 = mod(xi, px), y0 = mod(yi, py), x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
  const a = hash(x0, y0, seed), b = hash(x1, y0, seed), c = hash(x0, y1, seed), d = hash(x1, y1, seed);
  return (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * 2 - 1;
}
function fbm(u, v, p, oct, seed, gain = 0.5, py = p) {
  let s = 0, a = 1, n = 0;
  for (let o = 0; o < oct; o++) { s += a * vnoise(u, v, p, py, seed + o * 31); n += a; a *= gain; p *= 2; py *= 2; }
  return s / n;
}
// domain-warped fbm: organic, cloudy shapes (trowel clouds, marble)
function warped(u, v, p, oct, seed, amt = 0.25) {
  const wx = fbm(u, v, p, 3, seed + 101), wy = fbm(u, v, p, 3, seed + 202);
  return fbm(mod(u + amt * wx, 1), mod(v + amt * wy, 1), p, oct, seed);
}
// cellular noise on a torus: n×n cells, returns [F1, F2, cellId]
function worley(u, v, n, seed) {
  const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const cx = xi + dx, cy = yi + dy, wx = mod(cx, n), wy = mod(cy, n);
    const fx = cx + hash(wx, wy, seed), fy = cy + hash(wx, wy, seed + 7);
    const d = Math.hypot(fx - x, fy - y);
    if (d < f1) { f2 = f1; f1 = d; id = wy * n + wx; } else if (d < f2) f2 = d;
  }
  return [f1, f2, id];
}

// ---------- tile builder ----------
function makeTile(tileCm) {
  const n = RES * RES;
  return { tileCm, res: RES, D: new Float32Array(n), S: new Float32Array(n), H: new Float32Array(n) };
}
const texelCm = t => t.tileCm / t.res;

// per-texel field: fn(u, v) -> number, added into arr * amp
function field(t, arr, amp, fn) {
  const r = t.res;
  for (let y = 0; y < r; y++) for (let x = 0; x < r; x++) arr[y * r + x] += amp * fn(x / r, y / r);
}

// marks with wrap-around (trowel strokes, brush strokes, comb arcs)
// shape(lx, ly) works in cm around the mark centre after rotation; returns value or null when outside
function stamp(t, arr, cxCm, cyCm, radiusCm, angle, shape) {
  const r = t.res, k = texelCm(t), R = Math.ceil(radiusCm / k);
  const cx = cxCm / k, cy = cyCm / k, ca = Math.cos(angle), sa = Math.sin(angle);
  for (let yy = Math.floor(cy - R); yy <= Math.ceil(cy + R); yy++)
    for (let xx = Math.floor(cx - R); xx <= Math.ceil(cx + R); xx++) {
      const dx = (xx - cx) * k, dy = (yy - cy) * k;
      const lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca;
      const val = shape(lx, ly);
      if (val == null) continue;
      arr[mod(yy, r) * r + mod(xx, r)] += val;
    }
}
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 4294967296); }

// light from the top-left: relief (H, in mm) becomes light and shadow on the lightness
function relief(t, k) {
  const r = t.res, H = t.H, D = t.D, c = texelCm(t);
  for (let y = 0; y < r; y++) for (let x = 0; x < r; x++) {
    const a = H[mod(y - 1, r) * r + mod(x - 1, r)], b = H[mod(y + 1, r) * r + mod(x + 1, r)];
    D[y * r + x] += k * (a - b) / (2.83 * c); // mm per cm slope × strength
  }
}
// keep the average lightness of the wall equal to the chosen colour
function centre(t) {
  let s = 0; for (const v of t.D) s += v;
  const m = s / t.D.length; for (let i = 0; i < t.D.length; i++) t.D[i] -= m;
}

// trowel crescents: burnished arcs that a steel trowel leaves (≈ trowel length 24–30 cm)
function trowelMarks(t, count, amp, seed, sheen = 0) {
  const rand = rng(seed), T = t.tileCm;
  for (let i = 0; i < count; i++) {
    const len = 18 + rand() * 12, wid = 5 + rand() * 6, tone = (rand() * 2 - 1) * amp, bend = 0.012 + rand() * 0.02;
    stamp(t, t.D, rand() * T, rand() * T, len, rand() * Math.PI, (lx, ly) => {
      const yy = ly - bend * lx * lx; // arc
      if (Math.abs(lx) > len / 2 || Math.abs(yy) > wid / 2) return null;
      return tone * Math.cos(Math.PI * lx / len) * Math.cos(Math.PI * yy / wid);
    });
    if (sheen) stamp(t, t.S, rand() * T, rand() * T, len, rand() * Math.PI, (lx, ly) => {
      if (Math.abs(lx) > len / 2 || Math.abs(ly) > wid / 2) return null;
      return sheen * Math.cos(Math.PI * lx / len) * Math.cos(Math.PI * ly / wid);
    });
  }
}

// ---------- the finishes ----------
// Each recipe reflects how the finish is really applied (tool, stroke, size) — see `how`.
const R = {
  // Color Cement · 9 ลายตามแผ่นพับ SEE Jorakay
  'cc-smooth'(t) {
    field(t, t.D, 3.2, (u, v) => warped(u, v, 3, 5, 11));
    field(t, t.H, 0.06, (u, v) => fbm(u, v, 48, 3, 12));
    trowelMarks(t, 80, 2.2, 13, 0.12);
    relief(t, 2);
  },
  'cc-bamboo'(t) {
    const N = Math.round(t.tileCm / 2.4); // torn ridges ≈ 2–3 cm apart, dragged sideways
    field(t, t.H, 1, (u, v) => {
      const vv = mod(v + 0.02 * fbm(u, v, 3, 3, 21), 1);
      const ph = mod(vv * N + 0.45 * fbm(u, vv, 6, 3, 22, 0.5, N), 1);
      const ridge = Math.pow(1 - Math.abs(2 * ph - 1), 3);
      const broken = smoothstep(-0.2, 0.35, fbm(u, vv, 10, 2, 23, 0.5, N));
      const tear = 0.7 + 0.3 * vnoise(u, vv, 40, N * 2, 24); // torn in long pieces, not specks
      return 0.9 * ridge * broken * tear; // no fine grain: ∆ wants Color Cement free of small dots
    });
    for (let i = 0; i < t.D.length; i++) t.D[i] += 5 * t.H[i]; // ridge tops catch more light
    field(t, t.D, 1.5, (u, v) => fbm(u, v, 3, 4, 25));
    relief(t, 11);
  },
  'cc-silk'(t) {
    field(t, t.D, 6, (u, v) => Math.tanh(2.2 * warped(u, v, 4, 5, 31, 0.35)));
    field(t, t.H, 0.12, (u, v) => warped(u, v, 8, 4, 32));
    relief(t, 2.5);
  },
  'cc-rock'(t) {
    field(t, t.D, 4.6, (u, v) => warped(u, v, 3, 6, 41, 0.45));
    field(t, t.D, 1.0, (u, v) => fbm(u, v, 24, 3, 42));
    trowelMarks(t, 60, 2, 43, 0.1);
  },
  'cc-rain'(t) {
    // soft-edged drops (3 octaves, wider edges) so no pixel-thin rims or tiny islands read as dots
    field(t, t.H, 0.5, (u, v) => smoothstep(-0.1, 0.05, warped(u, v, 7, 3, 51, 0.18)));
    field(t, t.H, 0.25, (u, v) => smoothstep(0.06, 0.2, warped(u, v, 7, 3, 54, 0.18)));
    field(t, t.D, 1.5, (u, v) => fbm(u, v, 3, 4, 53));
    relief(t, 9);
  },
  'cc-cloud'(t) {
    field(t, t.D, 7, (u, v) => Math.tanh(1.6 * warped(u, v, 3, 6, 61, 0.5)));
    field(t, t.H, 0.08, (u, v) => fbm(u, v, 12, 3, 62));
    relief(t, 1.5);
  },
  'cc-brush'(t) {
    // brushed/rolled: soft brush streaks and gentle mottling, no sand specks (∆ 2026-12-20)
    field(t, t.H, 0.08, (u, v) => fbm(u, v, 12, 3, 72));
    field(t, t.D, 0.9, (u, v) => vnoise(u, v, 30, 3, 73)); // faint brush streaks
    field(t, t.D, 1.2, (u, v) => fbm(u, v, 3, 3, 74));
    relief(t, 4);
  },
  'cc-loft'(t) {
    field(t, t.D, 8, (u, v) => warped(u, v, 3, 6, 81, 0.5));
    field(t, t.D, 2.4, (u, v) => fbm(u, v, 20, 3, 82));
    trowelMarks(t, 90, 3, 83, 0.14);
    // no pin-holes: ∆ (2026-12-20) — SEE Color Cement boards show no small dots
  },
  'cc-fortress'(t) {
    const rand = rng(91), T = t.tileCm;
    for (let i = 0; i < 150; i++) { // overlapping trowel slabs ≈ 28 × 12 cm
      const len = 20 + rand() * 14, wid = 9 + rand() * 7, lift = 0.6 + rand() * 0.8, tone = (rand() * 2 - 1) * 2.2;
      const cx = rand() * T, cy = rand() * T, ang = (rand() - 0.5) * 1.4;
      const wob = i * 13.7;
      const edge = (lx, ly) => { // leaf-shaped plate with a wobbly rim, like a trowel pressed and pulled
        const th = Math.atan2(ly, lx), rim = 1 + 0.18 * Math.sin(3 * th + wob) + 0.1 * Math.sin(7 * th + wob * 2);
        return Math.sqrt((lx / (len / 2)) ** 2 + (ly / (wid / 2)) ** 2) / rim;
      };
      stamp(t, t.H, cx, cy, len, ang, (lx, ly) => {
        const e = edge(lx, ly); if (e > 1) return null;
        return lift * smoothstep(1, 0.8, e) + 0.3 * smoothstep(0.78, 0.94, e) * (1 - smoothstep(0.94, 1, e)) * (lx > 0 ? 1 : 0.4); // flat top + lifted rim
      });
      stamp(t, t.D, cx, cy, len, ang, (lx, ly) => (edge(lx, ly) < 1 ? tone : null));
    }
    field(t, t.H, 0.08, (u, v) => fbm(u, v, 40, 3, 92));
    relief(t, 6);
  },

  // Stuki Premium · หินอ่อนฉาบเกรียงสแตนเลสขัดมัน
  'stuki-carrara'(t) {
    field(t, t.D, 3, (u, v) => warped(u, v, 2, 5, 101, 0.4));
    // veins: only where a slow mask allows, so they run in a few long drifts instead of a net
    field(t, t.D, -14, (u, v) => Math.pow(1 - Math.abs(warped(u, v, 2, 6, 102, 0.6)), 28) * smoothstep(-0.05, 0.35, fbm(u, v, 2, 3, 106)));
    field(t, t.D, -6, (u, v) => Math.pow(1 - Math.abs(warped(u, v, 4, 5, 103, 0.6)), 45) * smoothstep(0.0, 0.4, fbm(u, v, 2, 3, 107)));
    field(t, t.S, 0.3, (u, v) => 0.5 + 0.5 * fbm(u, v, 2, 3, 104));
    trowelMarks(t, 40, 0, 105, 0.18);
  },
  'stuki-cloud'(t) {
    field(t, t.D, 6.5, (u, v) => Math.tanh(2 * warped(u, v, 2, 6, 111, 0.6)));
    field(t, t.D, -6, (u, v) => Math.pow(1 - Math.abs(warped(u, v, 3, 5, 112, 0.6)), 12));
    field(t, t.S, 0.32, (u, v) => 0.5 + 0.5 * fbm(u, v, 2, 3, 113));
    trowelMarks(t, 50, 1.5, 114, 0.2);
  },

  // Color Stucco · สีทับหน้าสร้างผิว
  'st-fine'(t) {
    const N = Math.round(t.tileCm / 0.12);
    field(t, t.H, 0.1, (u, v) => vnoise(u, v, N, N, 121));
    field(t, t.H, 0.05, (u, v) => fbm(u, v, 48, 2, 122));
    field(t, t.D, 1, (u, v) => fbm(u, v, 4, 3, 123));
    relief(t, 5);
  },
  'st-coarse'(t) {
    const N = Math.round(t.tileCm / 0.3); // pebbles ≈ 3 mm
    field(t, t.H, 0.35, (u, v) => { const [f1] = worley(u, v, N, 131); return 1 - Math.min(1, f1 * 1.6); });
    field(t, t.D, 2.4, (u, v) => { const [, , id] = worley(u, v, N, 131); return hash(id, 1, 132) * 2 - 1; });
    relief(t, 7);
  },
  'st-spanish'(t) {
    field(t, t.H, 0.6, (u, v) => smoothstep(0.0, 0.07, warped(u, v, 6, 4, 141, 0.2) - 0.04));
    field(t, t.H, 0.08, (u, v) => vnoise(u, v, Math.round(t.tileCm / 0.2), Math.round(t.tileCm / 0.2), 142));
    field(t, t.D, 1.6, (u, v) => smoothstep(0.0, 0.07, warped(u, v, 6, 4, 141, 0.2) - 0.04));
    relief(t, 7);
  },
  'st-woodgrain'(t) {
    const N = Math.round(t.tileCm / 0.9);
    field(t, t.H, 1, (u, v) => {
      const uu = mod(u + 0.02 * fbm(u, v, 3, 3, 151), 1);
      const ph = mod(uu * N + 0.4 * vnoise(uu, v, N, 6, 152), 1);
      const groove = Math.pow(Math.abs(2 * ph - 1), 0.6);
      return 0.5 * groove * (0.6 + 0.4 * vnoise(uu, v, N, 9, 153));
    });
    relief(t, 8);
    field(t, t.D, 2.5, (u, v) => vnoise(u, v, Math.round(t.tileCm / 0.9), 4, 154));
  },

  // Stone Decor · แปรงไขว้ แล้วปาดเกรียงพลาสติก มีเม็ดสีขาว/น้ำตาล
  'stone-decor'(t) {
    field(t, t.D, 6, (u, v) => Math.tanh(1.8 * warped(u, v, 3, 6, 161, 0.5)));
    field(t, t.D, 2.2, (u, v) => warped(u, v, 10, 4, 167, 0.3));
    const patch = (u, v) => 0.5 + 0.5 * fbm(u, v, 6, 3, 168);
    field(t, t.D, 1.4, (u, v) => patch(u, v) * vnoise(mod(u + v, 1), mod(u - v, 1), 36, 3, 162));       // brush, one way
    field(t, t.D, 1.4, (u, v) => (1 - patch(u, v)) * vnoise(mod(u - v, 1), mod(u + v, 1), 36, 3, 163)); // and crossed
    field(t, t.S, 0.14, (u, v) => smoothstep(0.1, 0.4, fbm(u, v, 5, 3, 164)));       // spatula-smoothed patches
    const N = Math.round(t.tileCm / 0.18);
    field(t, t.D, 1, (u, v) => { const [f1, , id] = worley(u, v, N, 165); if (f1 > 0.35) return 0; const k = hash(id, 2, 166); return k < 0.05 ? 13 : k < 0.09 ? -11 : 0; });
  },

  // Metallic Loft · หวีปาดเป็นวงโค้ง ประกายโลหะ ผิวกำมะหยี่
  'metallic-loft'(t) {
    const rand = rng(171), T = t.tileCm;
    field(t, t.D, 2, (u, v) => fbm(u, v, 4, 4, 172));
    for (let i = 0; i < 150; i++) { // fan strokes from the wrist ≈ 30–40 cm radius, overlapping like real combing
      const rad = 28 + rand() * 14, wid = 10 + rand() * 6, ph = rand() * 6.28, sweep = 0.9 + rand() * 0.6, amp = 1.6 + rand() * 1.8, wob = rand() * 6.28;
      const cx = rand() * T, cy = rand() * T, ang = rand() * 6.28;
      stamp(t, t.D, cx, cy, rad + wid, ang, (lx, ly) => {
        const rr = Math.hypot(lx, ly), th = Math.atan2(ly, lx);
        if (Math.abs(rr - rad) > wid / 2 || Math.abs(th) > sweep / 2) return null;
        const fade = Math.cos(Math.PI * (rr - rad) / wid) * Math.cos(Math.PI * th / sweep);
        return amp * fade * Math.sin(rr * 1.4 + ph + 0.9 * Math.sin(th * 4 + wob)); // soft combed sheen along the arc
      });
      stamp(t, t.S, cx, cy, rad + wid, ang, (lx, ly) => {
        const rr = Math.hypot(lx, ly), th = Math.atan2(ly, lx);
        if (Math.abs(rr - rad) > wid / 2 || Math.abs(th) > sweep / 2) return null;
        return 0.2 * Math.cos(Math.PI * (rr - rad) / wid) * Math.cos(Math.PI * th / sweep) * (0.5 + 0.5 * Math.sin(rr * 1.4 + ph + 0.9 * Math.sin(th * 4 + wob)));
      });
    }
    field(t, t.S, 1, (u, v) => (hash(Math.floor(u * 4096), Math.floor(v * 4096), 173) < 0.006 ? 0.9 : 0.12)); // sparkle
  },

  // Granito · จุดหินขาว/ดำ ปาดเกรียงพลาสติกไขว้
  'granito'(t) {
    field(t, t.D, 2.2, (u, v) => fbm(u, v, 4, 4, 181));
    const N = Math.round(t.tileCm / 0.16);
    field(t, t.D, 1, (u, v) => { const [f1, , id] = worley(u, v, N, 182); if (f1 > 0.42) return 0; const k = hash(id, 3, 183); return k < 0.1 ? 16 : k < 0.17 ? -16 : 0; });
    field(t, t.S, 1, (u, v) => { const [f1, , id] = worley(u, v, N, 182); return f1 < 0.42 && hash(id, 3, 183) < 0.1 ? 0.25 : 0.05; });
  },

  // Limora · สีหินปูน (limewash) ผิวด้าน · 3 เทคนิคที่ช่างทำจริง (∆ 2026-12-20):
  // 1) แปรงปัดหลายทิศ: ปัดเฉียง แล้วแนวนอน แนวตั้ง และวน สลับกัน → ฟุ้งนุ่มแบบเมฆ (แนะนำ)
  // 2) ฟองน้ำแตะเป็นหย่อม → หนักเบา ฟุ้งแบบเมฆ
  // 3) แปรงไขว้ (X) แบบนุ่ม ไม่ถี่ ไม่ให้ดูเป็นลายสาน
  'limora-cloud'(t) {
    const rand = rng(195), T = t.tileCm;
    field(t, t.D, 4.2, (u, v) => Math.tanh(1.5 * warped(u, v, 2, 5, 196, 0.55))); // soft clouds under the strokes
    for (let i = 0; i < 170; i++) { // brush ≈ 10–14 cm, each stroke a different way: diagonal, across, down, or a swirl
      const kind = i % 4, wid = 10 + rand() * 4, tone = (rand() * 2 - 1) * 2.4, cx = rand() * T, cy = rand() * T, ph = rand() * 50;
      const bristle = s => 0.82 + 0.18 * Math.sin(s * 2.3 + ph) * Math.sin(s * 0.9 + ph * 2); // faint lines along the stroke
      if (kind < 3) {
        const len = 26 + rand() * 26, ang = kind === 0 ? 0.78 + (rand() - 0.5) * 0.5 : kind === 1 ? (rand() - 0.5) * 0.35 : Math.PI / 2 + (rand() - 0.5) * 0.35;
        stamp(t, t.D, cx, cy, len, ang, (lx, ly) => {
          if (Math.abs(lx) > len / 2 || Math.abs(ly) > wid / 2) return null;
          const along = Math.pow(Math.cos(Math.PI * lx / len), 1.4), across = Math.pow(Math.cos(Math.PI * ly / wid), 2);
          return tone * along * across * bristle(ly);
        });
      } else { // swirl: a loose part-circle from the wrist
        const rad = 10 + rand() * 10, sweep = 2.2 + rand() * 2.4, ang = rand() * 6.28;
        stamp(t, t.D, cx, cy, rad + wid, ang, (lx, ly) => {
          const rr = Math.hypot(lx, ly), th = Math.atan2(ly, lx) + Math.PI;
          if (Math.abs(rr - rad) > wid / 2 || th > sweep) return null;
          return tone * Math.pow(Math.sin(Math.PI * th / sweep), 1.2) * Math.pow(Math.cos(Math.PI * (rr - rad) / wid), 2) * bristle(rr - rad);
        });
      }
    }
  },
  'limora-sponge'(t) {
    const rand = rng(197), T = t.tileCm;
    field(t, t.D, 4.4, (u, v) => Math.tanh(1.4 * warped(u, v, 2, 5, 198, 0.5)));
    const heavy = (u, v) => smoothstep(-0.25, 0.35, fbm(u, v, 3, 3, 199)); // where the dabs bunch up
    for (let i = 0; i < 520; i++) { // dabs ≈ 10–18 cm, pressed lightly or firmly
      const u = rand(), v = rand(), k = heavy(u, v);
      if (rand() > 0.25 + 0.75 * k) continue;
      const r = 5 + rand() * 4, tone = (rand() < 0.5 ? -1 : 1) * (0.8 + rand() * 1.6) * (0.5 + 0.5 * k), sd = i * 7;
      stamp(t, t.D, u * T, v * T, r * 1.4, rand() * 6.28, (lx, ly) => {
        const th = Math.atan2(ly, lx), edge = r * (1 + 0.22 * Math.sin(3 * th + sd) + 0.12 * Math.sin(5 * th + sd * 3));
        const d = Math.hypot(lx, ly) / edge; if (d > 1) return null;
        return tone * smoothstep(1, 0.35, d); // soft rim, no hard spots
      });
    }
    field(t, t.D, 0.4, (u, v) => fbm(u, v, 16, 2, 200)); // soft sponge mottling, too gentle to read as dots
  },
  'limora'(t) {
    const rand = rng(191), T = t.tileCm;
    field(t, t.D, 4.5, (u, v) => Math.tanh(1.4 * warped(u, v, 2, 5, 192, 0.5)));
    for (let i = 0; i < 110; i++) { // fewer, wider, softer X strokes so it reads as limewash, not woven bamboo
      const len = 30 + rand() * 20, wid = 12 + rand() * 5, tone = (rand() * 2 - 1) * 2.2, ang = (rand() < 0.5 ? 1 : -1) * (0.45 + rand() * 0.8);
      stamp(t, t.D, rand() * T, rand() * T, len, ang, (lx, ly) => {
        if (Math.abs(lx) > len / 2 || Math.abs(ly) > wid / 2) return null;
        return tone * Math.pow(Math.cos(Math.PI * lx / len), 1.3) * Math.pow(Math.cos(Math.PI * ly / wid), 2);
      });
    }
  },
};

// ---------- catalogue ----------
// product = SEE Jorakay model id in the colour data (null = finish without a SEE product yet)
export const FINISHES = [
  { id: 'cc-smooth', name: 'ฉาบเรียบ', en: 'Smooth Trowel', product: 8, tileCm: 150, how: 'ฉาบเกรียงสแตนเลสเรียบ ขัดมันเบา ๆ' },
  { id: 'cc-bamboo', name: 'ทิวไผ่', en: 'Bamboo Comb', product: 8, tileCm: 80, how: 'ลากหวี/แปรงแนวนอน เป็นริ้วถี่ราว 1 ซม.' },
  { id: 'cc-silk', name: 'แพรไหม', en: 'Silk', product: 8, tileCm: 100, how: 'ฉาบบาง ตบฟองน้ำ/เกรียงให้ลายพลิ้ว' },
  { id: 'cc-rock', name: 'หินผา', en: 'Rock', product: 8, tileCm: 150, how: 'ฉาบเกรียงหลายทิศ เกลี่ยเป็นเมฆหิน' },
  { id: 'cc-rain', name: 'หยาดฝน', en: 'Raindrop', product: 8, tileCm: 60, how: 'สลัดเป็นหยด แล้วกดเกรียงให้แบน' },
  { id: 'cc-cloud', name: 'ม่านเมฆ', en: 'Cloud', product: 8, tileCm: 160, how: 'เกลี่ยสองโทนนุ่ม ๆ เป็นม่านเมฆ' },
  { id: 'cc-brush', name: 'ทา', en: 'Brushed', product: 8, tileCm: 40, how: 'ทาด้วยแปรง/ลูกกลิ้ง ผิวทรายละเอียด' },
  { id: 'cc-loft', name: 'ฉาบลอฟท์', en: 'Loft', product: 8, tileCm: 160, how: 'ฉาบเกรียงสแตนเลส ลายปูนเปลือยแบบลอฟท์' },
  { id: 'cc-fortress', name: 'ปราการ', en: 'Fortress', product: 8, tileCm: 160, how: 'ปาดเกรียงหนาเป็นแผ่น ขอบนูน (เกรียงยาว ~28 ซม.)' },
  { id: 'stuki-carrara', name: 'หินอ่อนเส้น', en: 'Veined Marble', product: 9, tileCm: 200, how: 'ฉาบเกรียงสแตนเลสสปริงญี่ปุ่นหลายชั้น ขัดมันจนเงา' },
  { id: 'stuki-cloud', name: 'หินอ่อนเมฆ', en: 'Clouded Marble', product: 9, tileCm: 200, how: 'ฉาบสองโทนซ้อน ขัดมันเงาแบบหินอ่อน' },
  { id: 'st-fine', name: 'ทรายละเอียด', en: 'Fine Sand', product: 13, tileCm: 30, how: 'กลิ้ง/พ่น ผิวเม็ดทรายราว 1 มม.' },
  { id: 'st-coarse', name: 'กรวดหยาบ', en: 'Coarse Grain', product: 13, tileCm: 30, how: 'ฉาบ/พ่น เม็ดใหญ่ราว 3 มม.' },
  { id: 'st-spanish', name: 'สแปนิช', en: 'Spanish Skip-Trowel', product: 13, tileCm: 120, how: 'ปาดเกรียงข้ามเป็นแผ่น ๆ แบบผนังสเปน' },
  { id: 'st-woodgrain', name: 'ลายไม้', en: 'Wood Grain', product: 13, tileCm: 80, how: 'ลากหวีแนวตั้ง ร่องลึกเหมือนเสี้ยนไม้' },
  { id: 'stone-decor', name: 'หินธรรมชาติ', en: 'Natural Stone', product: 33, tileCm: 100, how: 'แปรงขนธรรมชาติไขว้ แล้วปาดเกรียงพลาสติก' },
  { id: 'metallic-loft', name: 'โลหะกำมะหยี่', en: 'Metallic Velvet', product: 32, tileCm: 140, how: 'ปาดเกรียงเป็นวงโค้ง ประกายโลหะ', sheen: 'metal' },
  { id: 'granito', name: 'แกรนิต', en: 'Granito', product: null, tileCm: 40, how: 'กลิ้งแล้วปาดเกรียงพลาสติกไขว้ ให้เห็นเม็ดหิน' },
  { id: 'limora-cloud', name: 'แปรงปัดหลายทิศ', en: 'Cloud Brush', product: 38, tileCm: 180, how: 'ปัดเฉียง แนวนอน แนวตั้ง และวน สลับกัน ให้ฟุ้งนุ่มแบบเมฆ' },
  { id: 'limora-sponge', name: 'ฟองน้ำแตะ', en: 'Sponge Dab', product: 38, tileCm: 160, how: 'ใช้ฟองน้ำแตะกดเป็นหย่อม หนักเบาไม่เท่ากัน ฟุ้งแบบเมฆ' },
  { id: 'limora', name: 'แปรงไขว้', en: 'Cross Brush', product: 38, tileCm: 160, how: 'ปัดแปรงไขว้รูปตัว X แบบนุ่ม ไม่ถี่ ผิวด้าน' },
];
export const FINISH_GROUPS = [
  { product: 8, name: 'Color Cement · คัลเลอร์ ซีเมนต์' },
  { product: 9, name: 'Stuki Premium · สตุคกี้ พรีเมี่ยม' },
  { product: 13, name: 'Color Stucco · คัลเลอร์ สตัคโค' },
  { product: 33, name: 'Stone Decor · สโตน เดคคอร์' },
  { product: 32, name: 'Metallic Loft · เมทัลลิค ลอฟท์' },
  { product: 38, name: 'Limora · ลิโมร่า' },
  { product: null, name: 'ลายเสริม' },
];

// user finishes made from a photo of a real sample (stored on this device only)
const custom = new Map();
const CUSTOM_KEY = 'scs.customFinishes';
function loadCustom() {
  try {
    for (const f of JSON.parse(localStorage.getItem(CUSTOM_KEY) || '[]')) custom.set(f.id, f);
  } catch { /* private mode */ }
}
loadCustom();
export function customFinishes() { return [...custom.values()].map(f => ({ id: f.id, name: f.name, en: 'Custom', product: 'custom', tileCm: f.tileCm, how: `จากรูปตัวอย่าง ${f.sampleCm} ซม.` })); }

export function finish(id) { return FINISHES.find(f => f.id === id) || customFinishes().find(f => f.id === id) || null; }

// ---------- tiles with mip levels (so fine grain does not shimmer when the wall is small) ----------
// at most 10 tiles stay in memory (each ~1.3–2.7 MB); older ones are rebuilt when needed again
const cache = new Map(), CACHE_MAX = 10;
export function tile(id) {
  if (cache.has(id)) { const t = cache.get(id); cache.delete(id); cache.set(id, t); return t; }
  const f = finish(id); if (!f) return null;
  let t;
  if (custom.has(id)) t = customTile(custom.get(id));
  else { t = makeTile(f.tileCm); R[id](t); centre(t); }
  if (!t.S.some(v => v)) t.S = null; // matt finishes: no sheen layer to store
  t.mips = buildMips(t);
  t.metal = f.sheen === 'metal';
  t.H = null;
  cache.set(id, t);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  return t;
}
function buildMips(t) {
  const levels = [{ res: t.res, D: t.D, S: t.S }];
  while (levels[levels.length - 1].res > 16) {
    const p = levels[levels.length - 1], r = p.res / 2, D = new Float32Array(r * r), S = p.S ? new Float32Array(r * r) : null;
    for (let y = 0; y < r; y++) for (let x = 0; x < r; x++) {
      const a = 2 * y * p.res + 2 * x, b = a + 1, c = a + p.res, d = c + 1;
      D[y * r + x] = (p.D[a] + p.D[b] + p.D[c] + p.D[d]) / 4;
      if (S) S[y * r + x] = (p.S[a] + p.S[b] + p.S[c] + p.S[d]) / 4;
    }
    levels.push({ res: r, D, S });
  }
  return levels;
}
// texelsPerPixel decides the mip level; ucm/vcm are wall centimetres
export function sample(t, ucm, vcm, texelsPerPixel) {
  const lvl = Math.max(0, Math.min(t.mips.length - 1, Math.round(Math.log2(Math.max(1, texelsPerPixel)))));
  const m = t.mips[lvl], r = m.res;
  const x = Math.floor(mod(ucm / t.tileCm, 1) * r), y = Math.floor(mod(vcm / t.tileCm, 1) * r);
  const i = (y % r) * r + (x % r);
  return [m.D[i], m.S ? m.S[i] : 0];
}

// how strongly finishes show (1 = as drawn). The app raises it so patterns read on a phone screen;
// the user can tune it ("ความชัดของลาย"). Applied here so the photo and every preview match.
let GAIN = 1;
export function setFinishGain(g) { GAIN = Math.max(0.3, Math.min(3, +g || 1)); }
export const finishGain = () => GAIN;

// bilinear sample of the full-resolution tile (for close-up previews)
export function sampleSmooth(t, ucm, vcm) {
  const m = t.mips[0], r = m.res;
  const fx = mod(ucm / t.tileCm, 1) * r - 0.5, fy = mod(vcm / t.tileCm, 1) * r - 0.5;
  const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
  const i = (x, y) => mod(y, r) * r + mod(x, r);
  const a = i(x0, y0), b = i(x0 + 1, y0), c = i(x0, y0 + 1), d = i(x0 + 1, y0 + 1);
  const lerp = A => (A[a] * (1 - ax) + A[b] * ax) * (1 - ay) + (A[c] * (1 - ax) + A[d] * ax) * ay;
  return [lerp(m.D), m.S ? lerp(m.S) : 0];
}

// final colour of one wall point: target Lab + photo shading + finish (D, S) -> linear RGB
export function finishLab(tL, tA, tB, shade, D, S, metal) {
  const ampK = 0.55 + 0.45 * Math.min(1, Math.min(tL, 100 - tL) / 25);
  let L = tL + shade + D * GAIN * ampK, a = tA, b = tB;
  if (S) S = Math.min(0.9, S * Math.min(1.5, GAIN));
  if (S) {
    if (metal) { L += S * (100 - L) * 0.45; a *= 1 + 0.1 * S; b *= 1 + 0.1 * S; }
    else { L += S * (100 - L) * 0.5; a *= 1 - 0.45 * S; b *= 1 - 0.45 * S; }
  }
  // soft knee near white/black so pale colours keep their pattern instead of clipping flat
  if (L > 96) L = 96 + 4 * Math.tanh((L - 96) / 4);
  else if (L < 4) L = 4 - 4 * Math.tanh((4 - L) / 4);
  return [Math.max(0, Math.min(100, L)), a, b];
}

// small preview (swatch) of a finish in a colour: windowCm of wall on a canvas
export function drawPreview(canvas, hex, id, windowCm = 60) {
  const ctx = canvas.getContext('2d'), w = canvas.width, hh = canvas.height;
  const img = ctx.createImageData(w, hh), d = img.data;
  const [tL, tA, tB] = hexToLab(hex);
  const t = id ? tile(id) : null;
  const cmPerPx = windowCm / w, tpp = t ? (t.res / t.tileCm) * cmPerPx : 1;
  const smooth = tpp < 0.9; // close-ups magnify the tile: blend texels instead of showing blocks
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    let lab = [tL, tA, tB];
    if (t) { const [D, S] = smooth ? sampleSmooth(t, x * cmPerPx, y * cmPerPx) : sample(t, x * cmPerPx, y * cmPerPx, tpp); lab = finishLab(tL, tA, tB, 0, D, S, t.metal); }
    const [r, g, b] = labToLinearRgb(lab), p = (y * w + x) * 4;
    d[p] = linearToSrgb8(r); d[p + 1] = linearToSrgb8(g); d[p + 2] = linearToSrgb8(b); d[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// ---------- add a finish from a photo of a real sample board ----------
// The photo's large light changes are removed (high-pass) so only the surface pattern stays;
// mirroring makes the tile seamless. sampleCm = real width of the photographed area.
export function addCustomFinish(image, name, sampleCm) {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const s = Math.min(image.naturalWidth || image.width, image.naturalHeight || image.height);
  const sx = ((image.naturalWidth || image.width) - s) / 2, sy = ((image.naturalHeight || image.height) - s) / 2;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, sx, sy, s, s, 0, 0, N, N);
  const px = ctx.getImageData(0, 0, N, N).data, L = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) { const y = (0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2]) / 255; L[i] = 116 * Math.cbrt(Math.max(y, 0.0089)) - 16; }
  const blur = boxBlur(L, N, 24); let sd = 0;
  for (let i = 0; i < L.length; i++) { L[i] -= blur[i]; sd += L[i] * L[i]; }
  sd = Math.sqrt(sd / L.length) || 1;
  const q = new Int8Array(N * N); for (let i = 0; i < q.length; i++) q[i] = Math.max(-127, Math.min(127, Math.round(L[i] / sd * 40)));
  const id = 'custom-' + Date.now().toString(36);
  const rec = { id, name: name || 'ลายของฉัน', sampleCm, tileCm: sampleCm * 2, data: toB64(new Uint8Array(q.buffer)) };
  custom.set(id, rec);
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify([...custom.values()])); } catch { /* full or private: lives for this visit */ }
  return id;
}
export function removeCustomFinish(id) {
  custom.delete(id); cache.delete(id);
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify([...custom.values()])); } catch { /* ignore */ }
}
function customTile(rec) {
  const N = 256, raw = atob(rec.data), q = new Int8Array(N * N);
  for (let i = 0; i < q.length; i++) q[i] = (raw.charCodeAt(i) << 24) >> 24;
  const t = { tileCm: rec.tileCm, res: RES, D: new Float32Array(RES * RES), S: new Float32Array(RES * RES) };
  for (let y = 0; y < RES; y++) for (let x = 0; x < RES; x++) {
    const sx = x < N ? x : 2 * N - 1 - x, sy = y < N ? y : 2 * N - 1 - y;
    t.D[y * RES + x] = q[sy * N + sx] / 40 * 5; // ±5 L* for 1 standard deviation
  }
  centre(t);
  return t;
}
// chunked: one huge String.fromCharCode(...) call overflows the argument limit on some phones
function toB64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192)); return btoa(s); }
function boxBlur(a, n, r) {
  const tmp = new Float32Array(a.length), out = new Float32Array(a.length);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let k = -r; k <= r; k++) s += a[y * n + mod(x + k, n)]; tmp[y * n + x] = s / (2 * r + 1); }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let k = -r; k <= r; k++) s += tmp[mod(y + k, n) * n + x]; out[y * n + x] = s / (2 * r + 1); }
  return out;
}

// ---------- wall scale: map photo pixels to wall centimetres ----------
// Uses the painted area's height in each column (a wall far away looks shorter), fitted as a
// straight line so furniture in front of the wall does not disturb it. wallCm = real wall height.
export function wallMapping(mask, w, h, wallCm) {
  const top = new Int32Array(w).fill(-1), bot = new Int32Array(w).fill(-1);
  for (let y = 0; y < h; y++) for (let x = 0, i = y * w; x < w; x++, i++) if (mask[i] > 127) { if (top[x] < 0) top[x] = y; bot[x] = y; }
  const BINS = 24, bw = Math.max(1, Math.ceil(w / BINS)), pts = [], tops = [];
  let maxExt = 0;
  for (let b = 0; b * bw < w; b++) {
    let ext = 0, tp = Infinity, cx = 0;
    for (let x = b * bw; x < Math.min(w, (b + 1) * bw); x++) if (top[x] >= 0) { const e = bot[x] - top[x] + 1; if (e > ext) { ext = e; cx = x; } tp = Math.min(tp, top[x]); }
    if (ext > 0) { pts.push([cx, ext]); tops.push([cx, tp]); maxExt = Math.max(maxExt, ext); }
  }
  if (!pts.length) return null;
  // a small brushed patch says nothing about the wall size: assume the wall fills ~3/4 of the photo
  if (maxExt < 0.25 * h) {
    const S0 = 0.75 * h / wallCm, U = new Float32Array(w), T = new Float32Array(w), S = new Float32Array(w).fill(S0);
    for (let x = 0; x < w; x++) U[x] = x / S0;
    return { U, T, S };
  }
  const fit = arr => {
    if (arr.length < 3) { const m = arr.reduce((s, p) => s + p[1], 0) / arr.length; return [m, 0]; }
    let sx = 0, sy = 0, sxx = 0, sxy = 0; for (const [x, y] of arr) { sx += x; sy += y; sxx += x * x; sxy += x * y; }
    const n = arr.length, den = n * sxx - sx * sx; if (!den) return [sy / n, 0];
    const b = (n * sxy - sx * sy) / den; return [(sy - b * sx) / n, b];
  };
  // keep bins that reach close to the tallest nearby bins (ignore columns hidden by furniture)
  const good = pts.filter(p => p[1] >= 0.6 * maxExt);
  const [ea, eb] = fit(good.length >= 2 ? good : pts), [ta, tb] = fit(tops);
  const U = new Float32Array(w), T = new Float32Array(w), S = new Float32Array(w);
  let u = 0;
  for (let x = 0; x < w; x++) {
    const ext = Math.max(0.3 * maxExt, Math.min(2 * maxExt, ea + eb * x));
    S[x] = ext / wallCm; // pixels per cm in this column
    T[x] = ta + tb * x;
    U[x] = u; u += 1 / S[x];
  }
  return { U, T, S };
}
