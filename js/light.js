// SEE Color Studio · light simulation (จำลองแสง) — 〶008 · ∆ asked 2026-12-20
// Re-lights the whole picture as if the light changed: sun at different times of day, or a type of bulb.
// The photo already carries its own light, so this is an estimate: a white balance shift toward the
// light's colour temperature (K), an exposure change and, for poor colour rendering lamps, less colour.
import { srgbToLinear8 } from './color.js';

// k = how much of the colour shift shows (eyes and cameras adapt part of it away)
// sat = colour rendering (1 = full; sodium street lamps flatten colours) · tint = green shift of tubes
export const LIGHTS = [
  { id: 'photo', group: 'sun', th: 'ตามภาพจริง', en: 'As photographed', K: null },
  { id: 'morning', group: 'sun', th: 'เช้า · แดดอ่อน', en: 'Morning sun', K: 4300, exp: 0.95, k: 0.55, con: 0.95 },
  { id: 'noon', group: 'sun', th: 'กลางวัน · แดดจัด', en: 'Midday sun', K: 5600, exp: 1.12, k: 0.5, con: 1.08 },
  { id: 'overcast', group: 'sun', th: 'ฟ้าครึ้ม · แสงนวล', en: 'Overcast', K: 7000, exp: 0.9, k: 0.5, con: 0.9, sat: 0.92 },
  { id: 'evening', group: 'sun', th: 'เย็น · แดดสีทอง', en: 'Evening golden light', K: 3000, exp: 0.82, k: 0.65 },
  { id: 'night', group: 'sun', th: 'กลางคืน · เปิดไฟวอร์ม', en: 'Night, warm lamps on', K: 2700, exp: 0.5, k: 0.6, con: 1.05 },
  { id: 'candle', group: 'bulb', th: 'แสงเทียน', en: 'Candlelight', K: 1900, exp: 0.55, k: 0.7 },
  { id: 'sodium', group: 'bulb', th: 'ไฟถนน (โซเดียม)', en: 'Sodium street lamp', K: 2100, exp: 0.6, k: 0.8, sat: 0.55 },
  { id: 'incandescent', group: 'bulb', th: 'หลอดไส้ (Incandescent)', en: 'Incandescent', K: 2700, exp: 0.85, k: 0.65 },
  { id: 'halogen', group: 'bulb', th: 'ฮาโลเจน (Halogen)', en: 'Halogen', K: 3000, exp: 0.92, k: 0.6 },
  { id: 'warmwhite', group: 'bulb', th: 'วอร์มไวท์ (Warm White)', en: 'Warm White', K: 3000, exp: 0.92, k: 0.6, sat: 0.97 },
  { id: 'coolwhite', group: 'bulb', th: 'คูลไวท์ (Cool White)', en: 'Cool White', K: 4000, exp: 0.97, k: 0.6, sat: 0.97 },
  { id: 'fluorescent', group: 'bulb', th: 'ฟลูออเรสเซนต์ (หลอดยาว)', en: 'Fluorescent tube', K: 4100, exp: 0.97, k: 0.6, sat: 0.88, tint: 0.035 },
  { id: 'daylight', group: 'bulb', th: 'เดย์ไลท์ (Daylight)', en: 'Daylight', K: 6500, exp: 1, k: 0.6, sat: 0.97 },
  { id: 'led', group: 'bulb', th: 'LED ปรับอุณหภูมิสี', en: 'Tunable LED', K: 4000, exp: 0.95, k: 0.6, sat: 0.97, tunable: true },
];
export const lightById = id => LIGHTS.find(l => l.id === id) || LIGHTS[0];
const REF_K = 5000; // photos are assumed white-balanced to this (between warm room light and daylight)

// colour temperature → linear sRGB of that light, luminance 1 (Planckian locus, Kim et al. 2002)
export function kelvinRgb(T) {
  T = Math.max(1667, Math.min(25000, T));
  const t = 1e3 / T, t2 = t * t, t3 = t2 * t;
  const x = T <= 4000 ? -0.2661239 * t3 - 0.2343589 * t2 + 0.8776956 * t + 0.179910
    : -3.0258469 * t3 + 2.1070379 * t2 + 0.2226347 * t + 0.240390;
  const y = T <= 2222 ? -1.1063814 * x ** 3 - 1.34811020 * x * x + 2.18555832 * x - 0.20219683
    : T <= 4000 ? -0.9549476 * x ** 3 - 1.37418593 * x * x + 2.09137015 * x - 0.16748867
      : 3.0817580 * x ** 3 - 5.87338670 * x * x + 3.75112997 * x - 0.37001483;
  const X = x / y, Z = (1 - x - y) / y;
  const r = 3.2404542 * X - 1.5371385 - 0.4985314 * Z;
  const g = -0.9692660 * X + 1.8760108 + 0.0415560 * Z;
  const b = 0.0556434 * X - 0.2040259 + 1.0572252 * Z;
  return [Math.max(r, 0.01), Math.max(g, 0.01), Math.max(b, 0.01)];
}
// a swatch of the light's colour as seen on screen (for the picker)
export function kelvinHex(T) {
  const g = gains(T, 1), m = Math.max(...g);
  return '#' + g.map(v => Math.round(255 * Math.pow(v / m, 1 / 2.2)).toString(16).padStart(2, '0')).join('');
}
function gains(T, k) {
  const a = kelvinRgb(T), r = kelvinRgb(REF_K);
  let g = a.map((v, i) => 1 + (v / r[i] - 1) * k);
  const Y = 0.2126 * g[0] + 0.7152 * g[1] + 0.0722 * g[2];
  return g.map(v => v / Y);
}

// prepared once per change, applied to every pixel in Painter.render
export function lightOp(id, kelvin) {
  const L = lightById(id);
  if (!L.K) return null;
  const T = L.tunable && kelvin ? kelvin : L.K;
  const g = gains(T, L.k ?? 0.6).map(v => v * (L.exp ?? 1));
  if (L.tint) { g[1] *= 1 + L.tint; g[0] *= 1 - L.tint / 2; g[2] *= 1 - L.tint / 2; }
  return { ...tables(L.con ?? 1), g, sat: L.sat ?? 1, T };
}
// sRGB decode table + encode table with headroom (bright light can push past white, then rolls off softly)
function tables(con) {
  const dec = new Float32Array(256);
  for (let i = 0; i < 256; i++) dec[i] = srgbToLinear8(i);
  const enc = new Uint8ClampedArray(4096);
  for (let i = 0; i < 4096; i++) {
    let v = i / 4095 * 1.6;
    if (con !== 1) v = 0.18 * Math.pow(v / 0.18, con);
    if (v > 0.8) v = 0.8 + 0.2 * Math.tanh((v - 0.8) / 0.2);
    enc[i] = Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
  }
  return { dec, enc };
}

// ---------- the light tool on the photo (∆ 2026-12-20 · flow ᦔ 〶009 ขั้น ③) ----------
// One slider for the time of day, one row of bulb types, and lights placed on the photo (tapped by the
// user, or lamps the app finds in the picture). Still an estimate: the photo keeps its own light.
export const DAY = [
  { th: 'เช้า', en: 'Morning', K: 4300, exp: 0.95, k: 0.55, con: 0.95, sat: 1 },
  { th: 'กลางวัน', en: 'Midday', K: 5600, exp: 1.12, k: 0.5, con: 1.08, sat: 1 },
  { th: 'เย็น', en: 'Evening', K: 3000, exp: 0.8, k: 0.65, con: 1, sat: 1 },
  { th: 'กลางคืน', en: 'Night', K: 8000, exp: 0.3, k: 0.35, con: 1.05, sat: 0.75 },
];
// how much the room's own lamps tint the whole picture at each time of day (little at noon, most at night)
const BULB_SHARE = [0.15, 0.05, 0.45, 0.9];
// how strongly a switched-on lamp shows: by day the sun drowns it, at night it is the main light (∆ 2026-12-20)
const LAMP_SHOW = [0.45, 0.25, 0.85, 1];
export const NIGHT_FROM = 1.75; // from late evening on, the room's lights come on by themselves
const lerp = (a, b, t) => a + (b - a) * t;
function interp(arr, t) { const i = Math.max(0, Math.min(arr.length - 2, Math.floor(t))), f = Math.max(0, Math.min(1, t - i)); return [i, f]; }
// time of day 0 (morning) … 3 (night) → light settings; colour temperature blends in mired, as the eye sees it
export function dayAt(t) {
  const [i, f] = interp(DAY, t), A = DAY[i], B = DAY[i + 1];
  return { K: 1e6 / lerp(1e6 / A.K, 1e6 / B.K, f), exp: lerp(A.exp, B.exp, f), k: lerp(A.k, B.k, f), con: lerp(A.con, B.con, f), sat: lerp(A.sat, B.sat, f) };
}
export const dayName = t => DAY[Math.max(0, Math.min(3, Math.round(t)))];

// Placed lights are real fixtures, never floating bulbs (∆ 2026-12-20). kind of each point:
// down = downlight recessed in the ceiling or eaves · up = uplight at the foot of the wall · sconce = wall lamp
// throwing light up and down · lamp (or no kind) = a lamp already in the photo
export const FIXTURES = [
  { id: 'down', th: 'ดาวน์ไลท์', en: 'Downlight' },
  { id: 'up', th: 'ไฟส่องขึ้นผนัง', en: 'Uplight' },
  { id: 'sconce', th: 'โคมกิ่งผนัง', en: 'Wall sconce' },
];
// scene = { day: null | 0..3, bulb: null | LIGHTS id (group bulb), kelvin, points: [{ x, y, kind }] (0..1 of the photo), power: 0..1,
//   metre: one metre on the wall as a share of the picture height, wall: 0..255 per pixel, how much of it is wall (optional), outside: photo of a building from outside }
export function sceneOp({ day = null, bulb = null, kelvin = 4000, points = [], power = 0.6, metre = 0, wall = null, outside = false } = {}) {
  const B = bulb ? lightById(bulb) : null;
  if (day == null && !B && !points.length) return null;
  const bK = B && B.K ? (B.tunable ? kelvin : B.K) : 3000;
  let g = [1, 1, 1], sat = 1, con = 1;
  if (day == null) {
    if (B && B.K) { g = gains(bK, B.k ?? 0.6).map(v => v * (B.exp ?? 1)); sat = B.sat ?? 1; con = B.con ?? 1; }
  } else {
    const D = dayAt(day);
    g = gains(D.K, D.k).map(v => v * D.exp); sat = D.sat; con = D.con;
    if (B && B.K) {
      const [i, f] = interp(BULB_SHARE, day), s = lerp(BULB_SHARE[i], BULB_SHARE[i + 1], f);
      const gb = gains(bK, B.k ?? 0.6).map(v => v * D.exp);
      g = g.map((v, k) => lerp(v, gb[k], s)); sat = lerp(sat, B.sat ?? 1, s);
    }
  }
  if (B?.tint) { g[1] *= 1 + B.tint; g[0] *= 1 - B.tint / 2; g[2] *= 1 - B.tint / 2; }
  const pc = gains(bK, 0.9); // colour of the placed lights
  const bc = gains(bK, 0.55); // beams on the wall: less cast, so the paint colour stays readable in the light
  let lit = 1;
  if (day != null) { const [i, f] = interp(LAMP_SHOW, day); lit = lerp(LAMP_SHOW[i], LAMP_SHOW[i + 1], f); }
  return { ...tables(con), g, sat, T: bK, points: points.map(p => ({ x: p.x, y: p.y, kind: p.kind || 'lamp', mount: p.mount })), pc, bc, power, lit, metre, wall, outside };
}

// w = picture width; needed only when the op carries placed lights
export function applyLight(data, op, w = 0) {
  const { g, sat, dec, enc } = op, s = 4095 / 1.6;
  const all = w && op.points?.length ? op.points : [], lampPts = all.filter(q => !q.kind || q.kind === 'lamp'), pts = lampPts.length ? lampPts : null;
  const fixtures = all.filter(q => q.kind && q.kind !== 'lamp'), beam = fixtures.length ? beams(fixtures, op, w, data.length / 4 / w) : null;
  let h = 0, R2 = 0, P = 0, G2 = 0, Gk = 0, px = null, py = null; const pc = op.pc || [0, 0, 0], bc = op.bc || pc;
  if (pts) {
    h = data.length / 4 / w; const diag = Math.hypot(w, h), pw = op.power ?? 0.6;
    const lit = op.lit ?? 1;
    // a camera sets its exposure for the whole room: five globes light it more evenly, not five times brighter
    const share = Math.pow(pts.length, -0.7);
    R2 = ((0.07 + 0.16 * pw) * diag) ** 2; P = (0.22 + 1.15 * pw) * lit * share; G2 = (0.016 * diag) ** 2; Gk = (0.25 + 0.35 * pw) * lit;
    px = pts.map(q => q.x * w); py = pts.map(q => q.y * h);
  }
  for (let p = 0, i = 0; p < data.length; p += 4, i++) {
    let gr = g[0], gg0 = g[1], gb = g[2], glow = 0;
    if (beam) { const add = beam[i]; gr += bc[0] * add; gg0 += bc[1] * add; gb += bc[2] * add; }
    if (pts) {
      const x = i % w, y = (i / w) | 0; let add = 0;
      for (let k = 0; k < px.length; k++) {
        const dx = x - px[k], dy = y - py[k], d2 = dx * dx + dy * dy, f = 1 / (1 + d2 / R2);
        add += P * f * Math.sqrt(f); // pool of light, falls off with distance
        if (d2 < 9 * G2) glow += Gk * Math.exp(-d2 / G2); // the bulb itself shines
      }
      gr += bc[0] * add; gg0 += bc[1] * add; gb += bc[2] * add;
    }
    let r = dec[data[p]] * gr + pc[0] * glow, gg = dec[data[p + 1]] * gg0 + pc[1] * glow, b = dec[data[p + 2]] * gb + pc[2] * glow;
    if (sat !== 1) { const Y = 0.2126 * r + 0.7152 * gg + 0.0722 * b; r = Y + (r - Y) * sat; gg = Y + (gg - Y) * sat; b = Y + (b - Y) * sat; }
    data[p] = enc[Math.min(4095, Math.max(0, r * s | 0))];
    data[p + 1] = enc[Math.min(4095, Math.max(0, gg * s | 0))];
    data[p + 2] = enc[Math.min(4095, Math.max(0, b * s | 0))];
  }
  if (beam) for (const f of fixtures) drawFixture(data, f, op, w, data.length / 4 / w);
}

// one metre on the wall in pixels, kept within what makes sense in a photo
const metrePx = (op, h) => h * Math.max(0.08, Math.min(0.5, op.metre || 1 / 3));
const smooth = t => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
// How light really falls on a wall: a fixture `set` metres off the wall shines along it. At each point the light is
// I(angle) x set / distance^3, where I fades softly from the middle of the beam (no hard cone edge) and a wide faint
// spill surrounds it. half = angle where the beam is down to half (degrees), from = offset from the fixture (m).
const BEAMS = {
  down: [{ dir: 1, from: 0, set: 0.42, half: 25, share: 1 }],
  up: [{ dir: -1, from: 0, set: 0.36, half: 21, share: 1 }],
  sconce: [{ dir: 1, from: 0.12, set: 0.17, half: 30, share: 0.8 }, { dir: -1, from: 0.12, set: 0.17, half: 30, share: 0.8 }],
};
const OFF_WALL = 0.3; // furniture, glass and plants in front of the wall catch only part of the beam
const SPILL = 0.07;
// brightness along and across the wall (metres), before scaling: smooth everywhere
function wallLight(b, dx, dy) {
  if (dy <= 0) return 0;
  const side2 = b.set * b.set + dx * dx, r2 = side2 + dy * dy, tan2 = side2 / (dy * dy), t = Math.tan(b.half * Math.PI / 180);
  const I = Math.exp(-0.693 * tan2 / (t * t)) + SPILL / (1 + tan2);
  return I * b.set / (r2 * Math.sqrt(r2));
}
const PEAK = new Map(); // brightest point under each kind of beam, so strength means the same for all
function peakOf(b) {
  if (!PEAK.has(b)) { let m = 0; for (let y = 0.02; y < 3; y += 0.02) m = Math.max(m, wallLight(b, 0, y)); PEAK.set(b, m); }
  return PEAK.get(b);
}
// three passes of a running average = a smooth blur; used for light bounced around the room
function blur(a, gw, gh, r) {
  const line = (n, at, step, buf) => {
    let sum = 0; for (let k = -r; k <= r; k++) sum += a[at + step * Math.max(0, Math.min(n - 1, k))];
    for (let k = 0; k < n; k++) { buf[k] = sum / (2 * r + 1); sum += a[at + step * Math.min(n - 1, k + r + 1)] - a[at + step * Math.max(0, k - r)]; }
    for (let k = 0; k < n; k++) a[at + step * k] = buf[k];
  };
  const buf = new Float32Array(Math.max(gw, gh));
  for (let pass = 0; pass < 3; pass++) { for (let y = 0; y < gh; y++) line(gw, y * gw, 1, buf); for (let x = 0; x < gw; x++) line(gh, x, gw, buf); }
}
let beamBuf = null;
// light added by every fixture, per pixel. Light changes slowly, so it is worked out on a coarse grid and
// blended in between; the edges of walls and furniture stay sharp because they come from the photo's own mask.
function beams(list, op, w, h) {
  const out = beamBuf?.length === w * h ? beamBuf : (beamBuf = new Float32Array(w * h));
  const M = metrePx(op, h), pw = op.power ?? 0.6, P = (0.3 + 1.5 * pw) * (op.lit ?? 1), wall = op.wall?.length === out.length ? op.wall : null;
  const st = Math.max(2, Math.min(6, Math.round(M / 24))), gw = Math.ceil(w / st) + 1, gh = Math.ceil(h / st) + 1;
  const direct = new Float32Array(gw * gh);
  for (const f of list) {
    // no two lamps are exactly alike: a touch of difference in strength and aim, always the same for one spot
    const seed = Math.sin(f.x * 127.1 + 3.7) * 43758.5453, v = seed - Math.floor(seed), gain = 0.93 + 0.14 * v, aim = (v - 0.5) * 0.06;
    for (const b of BEAMS[f.kind] || BEAMS.down) {
      const fx = f.x * w, fy = f.y * h + b.dir * b.from * M, k = b.share * gain / peakOf(b);
      for (let y = 0; y < gh; y++) {
        const dy = (y * st - fy) * b.dir / M; if (dy <= 0) continue;
        for (let x = 0; x < gw; x++) direct[y * gw + x] += k * wallLight(b, (x * st - fx) / M - aim * dy, dy);
      }
    }
  }
  // a camera (and the eye) squeezes the huge range of real light: the far end of the beam stays visible
  for (let i = 0; i < direct.length; i++) direct[i] = Math.pow(direct[i], 0.52);
  const bounce = Float32Array.from(direct); blur(bounce, gw, gh, Math.max(1, Math.round(0.55 * M / st)));
  // where the wall starts and ends in each column: outside, nothing above the roof line or beside the house is lit
  let top = null, foot = null;
  if (wall) {
    top = new Float32Array(w).fill(h); foot = new Float32Array(w).fill(-1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (wall[y * w + x] > 127) { if (top[x] === h) top[x] = y; foot[x] = y; }
    for (let x = 0; x < w; x++) if (foot[x] < 0) foot[x] = h; // no wall here: no fade
    const buf = Float32Array.from(foot), r = Math.round(0.4 * M); let sum = 0;
    for (let k = -r; k <= r; k++) sum += buf[Math.max(0, Math.min(w - 1, k))];
    for (let x = 0; x < w; x++) { foot[x] = sum / (2 * r + 1); sum += buf[Math.min(w - 1, x + r + 1)] - buf[Math.max(0, x - r)]; }
  }
  const soffit = list.some(f => f.kind === 'down' && !f.mount) ? 0.35 * M : 0; // eaves pick up a little glow
  for (let y = 0, i = 0; y < h; y++) {
    const gy = y / st, y0 = gy | 0, fy = gy - y0, a = y0 * gw, b = Math.min(gh - 1, y0 + 1) * gw;
    for (let x = 0; x < w; x++, i++) {
      const gx = x / st, x0 = gx | 0, fx = gx - x0, x1 = x0 + 1;
      const mix = g => (g[a + x0] * (1 - fx) + g[a + x1] * fx) * (1 - fy) + (g[b + x0] * (1 - fx) + g[b + x1] * fx) * fy;
      let d = mix(direct), q = mix(bounce) * 0.3;
      if (wall) {
        const m = wall[i] / 255;
        if (m < 1) {
          let off = OFF_WALL, near = 0.7;
          if (y > foot[x]) off *= 1 - smooth((y - foot[x]) / (0.9 * M)); // fades out over the floor or the garden
          if (op.outside && y < top[x]) { off = 0; near = soffit ? 0.6 * (1 - smooth((top[x] - y) / soffit)) : 0; }
          d *= off + (1 - off) * m; q *= near + (1 - near) * m;
        }
      }
      out[i] = P * (d + q);
    }
  }
  return out;
}
// the fixture itself, at its real size on the wall: a recessed round lens, or a slim dark sconce
function drawFixture(data, f, op, w, h) {
  const M = metrePx(op, h), lit = op.lit ?? 1, cx = f.x * w, m = Math.max(...op.pc), lens = op.pc.map(v => 255 * Math.pow(0.3 + 0.7 * v / m, 0.45));
  const glass = lens.map(v => 150 + (v - 150) * Math.min(1, 0.35 + lit)), metal = [46, 43, 40];
  const put = (x0, x1, y0, y1, cover, col) => {
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(h - 1, Math.ceil(y1)); y++) for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(w - 1, Math.ceil(x1)); x++) {
      const a = Math.max(0, Math.min(1, cover(x + 0.5, y + 0.5))); if (!a) continue;
      const p = (y * w + x) * 4; for (let k = 0; k < 3; k++) data[p + k] += (col[k] - data[p + k]) * a;
    }
  };
  const oval = (cy, rx, ry, col) => put(cx - rx - 1, cx + rx + 1, cy - ry - 1, cy + ry + 1, (x, y) => (1 - Math.hypot((x - cx) / rx, (y - cy) / ry)) * ry + 0.5, col);
  const box = (cy, hw, hh, col) => put(cx - hw - 1, cx + hw + 1, cy - hh - 1, cy + hh + 1, (x, y) => Math.min(hw - Math.abs(x - cx), hh - Math.abs(y - cy)) + 0.5, col);
  if (f.kind === 'sconce') {
    const hw = Math.max(2, 0.05 * M), hh = Math.max(5, 0.14 * M), cap = Math.max(0.8, 0.012 * M), cy = f.y * h;
    box(cy, hw, hh, metal); box(cy - hh + cap, hw * 0.8, cap, glass); box(cy + hh - cap, hw * 0.8, cap, glass);
    return;
  }
  if (f.mount === 'wall') { // no ceiling or eaves above: a small spot fixed to the top of the wall
    const hw = Math.max(2, 0.06 * M), hh = Math.max(3, 0.08 * M), cy = f.y * h + hh, cap = Math.max(0.8, 0.012 * M);
    box(cy, hw, hh, metal); box(cy + hh - cap, hw * 0.8, cap, glass);
    return;
  }
  // seen from the side, the round opening in the ceiling or ground is a flat oval just off the wall's edge
  const rx = Math.max(3, 0.075 * M), ry = Math.max(1.2, 0.02 * M), cy = f.y * h + (f.kind === 'up' ? ry : -ry);
  oval(cy, rx * 1.25, ry * 1.45, metal); oval(cy, rx, ry, glass);
}

// Where a fixture sits at column x: a downlight at the top edge of the wall, an uplight at its foot, a sconce on it.
// label = wall-area number per pixel (0 = not a wall). y = where the user tapped, null = the app decides.
export function seatFixture(kind, x, y, label, w, h) {
  if (!label || kind === 'lamp') return y;
  const cx = Math.max(0, Math.min(w - 1, Math.round(x * w))), at = yy => label[yy * w + cx];
  let s = y == null ? Math.round(h * 0.4) : Math.max(0, Math.min(h - 1, Math.round(y * h)));
  if (!at(s)) { // not on the wall: the nearest wall above or below
    let d = 1; while (d < h && !(s - d >= 0 && at(s - d)) && !(s + d < h && at(s + d))) d++;
    if (d >= h) return y;
    s = s - d >= 0 && at(s - d) ? s - d : s + d;
  }
  const k = at(s), gap = Math.max(2, Math.round(h * 0.015)); // step over thin lines such as a cornice or a cable
  const end = dir => { let e = s; for (let yy = s + dir, miss = 0; yy >= 0 && yy < h && miss <= gap; yy += dir) { if (at(yy) === k) { e = yy; miss = 0; } else miss++; } return e; };
  if (kind === 'down') return +(end(-1) / h).toFixed(4);
  if (kind === 'up') return +((end(1) + 1) / h).toFixed(4);
  if (y != null) return +(s / h).toFixed(4);
  const a = end(-1), b = end(1); return +((a + (b - a) * 0.4) / h).toFixed(4); // about eye level or a little above
}

// the biggest wall: its area number and box in pixels
function mainWall(label, w, h) {
  if (!label || !w || !h) return null;
  const box = new Map();
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const k = label[y * w + x]; if (!k) continue;
    let b = box.get(k); if (!b) box.set(k, b = { k, n: 0, x0: x, x1: x, y0: y, y1: y });
    b.n++; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
  }
  return [...box.values()].sort((a, b) => b.n - a.n)[0] || null;
}
// one metre on the wall as a share of the picture height, so fixtures are in proportion with the room or building
export function metreOf(label, w, h, wallCm) {
  if (!label || !wallCm) return 0;
  let y0 = -1, y1 = 0; // from the top of the highest wall to the foot of the lowest: the whole building outside
  for (let i = 0; i < label.length; i += 3) if (label[i]) { const y = (i / w) | 0; if (y0 < 0) y0 = y; y1 = y; }
  return y0 < 0 ? 0 : (y1 - y0 + 1) / h / (wallCm / 100);
}
// Is there something above the wall to recess a downlight in? Eaves are in shade, so darker than the wall under
// them; sky is brighter, or blue. data = the photo, points = downlights at the top edge of the wall.
export function hasEaves(data, w, h, points) {
  const look = (x, y) => { // mean brightness and blueness of a short strip
    let s = 0, c = 0, n = 0;
    for (let xx = Math.max(0, x - 3); xx <= Math.min(w - 1, x + 3); xx++) { if (y < 0 || y >= h) break; const p = (y * w + xx) * 4; s += 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2]; c += data[p + 2] - data[p]; n++; }
    return n ? { lum: s / n, blue: c / n } : null;
  };
  let yes = 0, all = 0;
  for (const q of points) {
    const x = Math.round(q.x * w), y = Math.round(q.y * h), up = look(x, y - Math.round(0.022 * h)), down = look(x, y + Math.round(0.03 * h));
    if (!up || !down) continue; all++; if (up.lum < down.lum * 0.8 && up.blue < 12) yes++;
  }
  return all > 0 && yes >= all / 2;
}

// lamps in a photo: small very bright spots sitting in a warm glow on a darker surround.
// Window gaps and sky are bright too, but their surround is neutral or cool, or the spot is too big.
export function findLamps(data, w, h, max = 4) {
  const st = Math.max(1, Math.round(Math.max(w, h) / 220)), gw = Math.floor(w / st), gh = Math.floor(h / st), n = gw * gh;
  const Y = new Float32Array(n), W = new Float32Array(n), RG = new Float32Array(n);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const p = (gy * st * w + gx * st) * 4, j = gy * gw + gx;
    Y[j] = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2]; W[j] = data[p] - data[p + 2]; RG[j] = data[p] - data[p + 1];
  }
  const sorted = Float32Array.from(Y).sort(), thr = Math.max(225, sorted[Math.floor(n * 0.993)]);
  const seen = new Uint8Array(n), found = [], stack = [];
  for (let i = 0; i < n; i++) {
    if (seen[i] || Y[i] < thr) continue;
    let cnt = 0, sx = 0, sy = 0, x0 = gw, x1 = 0, y0 = gh, y1 = 0; stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(), x = j % gw, y = (j / gw) | 0; cnt++; sx += x; sy += y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const k of [j - 1, j + 1, j - gw, j + gw]) {
        if (k < 0 || k >= n || seen[k] || Y[k] < thr) continue;
        if ((k === j - 1 && x === 0) || (k === j + 1 && x === gw - 1)) continue;
        seen[k] = 1; stack.push(k);
      }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    if (cnt < 2 || cnt > 0.008 * n || bw > 0.1 * gw || bh > 0.16 * gh) continue;
    // lamps hang or stand above the floor: skip spots low in the picture (white bedding, stones on a lawn)
    // and spots cut by the picture's edge (sunlight on a wall corner)
    if ((sy / cnt + 0.5) / gh > 0.68 || x0 === 0 || y0 === 0 || x1 === gw - 1 || y1 === gh - 1) continue;
    const m = Math.max(2, Math.round(Math.max(bw, bh) * 0.8)); let ry = 0, rw = 0, rg = 0, rc = 0;
    for (let y = Math.max(0, y0 - m); y <= Math.min(gh - 1, y1 + m); y++) for (let x = Math.max(0, x0 - m); x <= Math.min(gw - 1, x1 + m); x++) {
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) continue;
      const j = y * gw + x; ry += Y[j]; rw += W[j]; rg += RG[j]; rc++;
    }
    // glow must be warm (orange-yellow: red ≥ green > blue), surround darker than the bulb;
    // a white stone on green grass is bright with a 'warm' red-minus-blue too, but its surround is greener than red
    if (!rc || rw / rc < 25 || rg / rc < 0 || ry / rc > Math.min(225, thr - 15)) continue;
    found.push({ x: (sx / cnt + 0.5) / gw, y: (sy / cnt + 0.5) / gh, n: cnt });
  }
  found.sort((a, b) => b.n - a.n);
  const out = [];
  // one lamp often shows as two bright spots (light thrown up and down the wall): count it once
  for (const f of found) if (!out.some(o => Math.hypot(o.x - f.x, (o.y - f.y) * h / w) < 0.1)) out.push(f);
  return out.slice(0, max).map(({ x, y }) => ({ x: +x.toFixed(4), y: +y.toFixed(4) }));
}

// No lamp in the picture: at night light the biggest wall with a row of fixtures, evenly spaced:
// downlights under the eaves outside or in the ceiling inside. label = wall-area number per pixel (0 = not a wall).
export function wallWash(label, w, h, kind = 'down') {
  const b = mainWall(label, w, h); if (!b) return [];
  const only = label.map(v => (v === b.k ? v : 0)), edge = new Float32Array(w).fill(-1), up = kind === 'up';
  for (let x = b.x0; x <= b.x1; x++) for (let i = 0; i < h; i++) { const y = up ? h - 1 - i : i; if (only[y * w + x]) { edge[x] = y; break; } }
  // split the edge into unbroken stretches, take the longest, and add others on the same line (a wall with a lamp
  // or a beam in front). Short bits seen between leaves are left out, so no fixture lands in a tree or on a ledge.
  const runs = [];
  for (let x = b.x0, from = -1; x <= b.x1 + 1; x++) {
    const ok = x <= b.x1 && edge[x] >= 0;
    if (from >= 0 && (!ok || Math.abs(edge[x] - edge[x - 1]) > Math.max(1.5, 0.006 * h))) { runs.push([from, x - 1]); from = -1; }
    if (from < 0 && ok) from = x;
  }
  const [s0, s1] = runs.reduce((a, r) => (r[1] - r[0] > a[1] - a[0] ? r : a)), slope = s1 > s0 ? (edge[s1] - edge[s0]) / (s1 - s0) : 0;
  const onLine = x => Math.abs(edge[x] - edge[s0] - slope * (x - s0)) < 0.03 * h;
  const keep = runs.filter(([a, z]) => (a === s0) || (z - a >= 0.06 * w && onLine(a) && onLine(z)));
  const good = x => keep.some(([a, z]) => x >= a && x <= z), x0 = keep[0][0], x1 = keep[keep.length - 1][1];
  const bw = x1 - x0, n = Math.max(1, Math.min(kind === 'sconce' ? 3 : 5, Math.round(bw / ((kind === 'sconce' ? 0.28 : 0.17) * w)))), step = bw / n, out = [];
  for (let i = 0; i < n; i++) {
    const want = Math.round(x0 + step * (i + 0.5)); let at = -1;
    for (let d = 0; d <= step * 0.25 && at < 0; d++) at = good(want - d) ? want - d : good(want + d) ? want + d : -1;
    if (at < 0) continue;
    const x = +(at / w).toFixed(4); out.push({ x, y: kind === 'sconce' ? seatFixture(kind, x, null, only, w, h) : +((edge[at] + (up ? 1 : 0)) / h).toFixed(4), kind });
  }
  return out;
}
