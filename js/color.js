// SEE Color Studio · color science helpers
// sRGB (D65) <-> CIE Lab, CIEDE2000, white-balance gains, harmonies.
// Pure functions only: no DOM, so tests/run.html can exercise them directly.

const D65 = [0.95047, 1.0, 1.08883];

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]) {
  const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}

// 8-bit sRGB channel -> linear 0..1 (lookup table: called millions of times by the visualizer)
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
export const srgbToLinear8 = i => LIN[i];

export function linearToSrgb8(v) {
  const c = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(c * 255)));
}

const fLab = t => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
const fLabInv = t => (t * t * t > 216 / 24389 ? t * t * t : (116 * t - 16) / (24389 / 27));

export function linearRgbToLab(r, g, b) {
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / D65[0];
  const y = (0.2126729 * r + 0.7151522 * g + 0.0721750 * b) / D65[1];
  const z = (0.0193339 * r + 0.1191920 * g + 0.9503041 * b) / D65[2];
  const fx = fLab(x), fy = fLab(y), fz = fLab(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function rgbToLab([r, g, b]) {
  return linearRgbToLab(LIN[r | 0], LIN[g | 0], LIN[b | 0]);
}

export function labToLinearRgb([L, a, b]) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const x = fLabInv(fx) * D65[0], y = fLabInv(fy) * D65[1], z = fLabInv(fz) * D65[2];
  return [
    3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
    -0.9692660 * x + 1.8760108 * y + 0.0415560 * z,
    0.0556434 * x - 0.2040259 * y + 1.0572252 * z,
  ];
}

export function labToRgb(lab) {
  const [r, g, b] = labToLinearRgb(lab);
  return [linearToSrgb8(r), linearToSrgb8(g), linearToSrgb8(b)];
}

export const hexToLab = hex => rgbToLab(hexToRgb(hex));
export const labToHex = lab => rgbToHex(labToRgb(lab));

export function lch([L, a, b]) {
  const C = Math.hypot(a, b);
  let h = Math.atan2(b, a) * 180 / Math.PI;
  if (h < 0) h += 360;
  return [L, C, h];
}

export function fromLch(L, C, h) {
  const r = h * Math.PI / 180;
  return [L, C * Math.cos(r), C * Math.sin(r)];
}

export function deltaE76(p, q) {
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

// CIEDE2000 (Sharma, Wu & Dalal 2005). kL = kC = kH = 1.
export function deltaE2000(lab1, lab2) {
  const [L1, a1, b1] = lab1, [L2, a2, b2] = lab2;
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) / 2;
  const Cbar7 = Math.pow(Cbar, 7);
  const G = 0.5 * (1 - Math.sqrt(Cbar7 / (Cbar7 + Math.pow(25, 7))));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const hp = (b, ap) => {
    if (b === 0 && ap === 0) return 0;
    const h = Math.atan2(b, ap) / rad;
    return h < 0 ? h + 360 : h;
  };
  const h1p = hp(b1, a1p), h2p = hp(b2, a2p);
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    dhp = h2p - h1p;
    if (dhp > 180) dhp -= 360;
    else if (dhp < -180) dhp += 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * rad / 2);
  const Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2;
  let hbp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) > 180) hbp = h1p + h2p < 360 ? (h1p + h2p + 360) / 2 : (h1p + h2p - 360) / 2;
    else hbp = (h1p + h2p) / 2;
  }
  const T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad)
    + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.20 * Math.cos((4 * hbp - 63) * rad);
  const dTheta = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2));
  const Cbp7 = Math.pow(Cbp, 7);
  const RC = 2 * Math.sqrt(Cbp7 / (Cbp7 + Math.pow(25, 7)));
  const SL = 1 + (0.015 * Math.pow(Lbp - 50, 2)) / Math.sqrt(20 + Math.pow(Lbp - 50, 2));
  const SC = 1 + 0.045 * Cbp, SH = 1 + 0.015 * Cbp * T;
  const RT = -Math.sin(2 * dTheta * rad) * RC;
  return Math.sqrt(
    Math.pow(dLp / SL, 2) + Math.pow(dCp / SC, 2) + Math.pow(dHp / SH, 2) + RT * (dCp / SC) * (dHp / SH)
  );
}

// Plain-language match quality used in the UI (CIEDE2000 thresholds).
export function matchQuality(dE) {
  if (dE <= 1) return { level: 5, th: 'เหมือนมาก', en: 'Identical' };
  if (dE <= 2) return { level: 4, th: 'ใกล้มาก', en: 'Very close' };
  if (dE <= 3.5) return { level: 3, th: 'ใกล้เคียง', en: 'Close' };
  if (dE <= 5) return { level: 2, th: 'พอใช้', en: 'Fair' };
  return { level: 1, th: 'ต่างชัดเจน', en: 'Noticeable' };
}

// Gains that make a sampled white reference neutral at ~88% reflectance (typical office paper).
// Applied per channel in linear RGB (von Kries-style), so it fixes both cast and exposure.
export function whiteBalanceGains(whiteRgb, target = 0.88) {
  const lin = whiteRgb.map(v => Math.max(LIN[Math.round(v)], 1e-4));
  return lin.map(v => target / v);
}

// ev = extra exposure in stops (+ lighter / - darker), applied on top of the paper calibration
export function exposureGains(gains, ev = 0) {
  if (!gains && !ev) return null;
  const k = Math.pow(2, ev);
  return (gains || [1, 1, 1]).map(g => g * k);
}
export function applyGains(rgb, gains) {
  if (!gains) return rgb;
  return rgb.map((v, i) => linearToSrgb8(LIN[Math.round(v)] * gains[i]));
}

// Readable text colour on top of a swatch.
export const isLight = hex => rgbToLab(hexToRgb(hex))[0] > 62;

// Colour-harmony targets in LCh: rotate hue, keep lightness close, clamp chroma.
export function harmonyTargets(lab, scheme) {
  const [L, C, h] = lch(lab);
  const c = Math.max(C, 12);
  const rot = d => fromLch(L, c, (h + d + 360) % 360);
  switch (scheme) {
    case 'complementary': return [rot(180)];
    case 'analogous': return [rot(-30), rot(30)];
    case 'triadic': return [rot(120), rot(240)];
    case 'split': return [rot(150), rot(210)];
    case 'tonal': return [fromLch(Math.min(96, L + 14), C, h), fromLch(Math.max(20, L - 14), C, h), fromLch(Math.max(15, L - 28), C, h)];
    default: return [];
  }
}

// NCS notation like "2020-Y30R": blackness 20, chromaticness 20, hue Y30R.
export function parseNcs(code) {
  const m = /^(\d{2})(\d{2})-([A-Z]\d{0,2}[A-Z]?)$/.exec(code.trim());
  if (!m) return null;
  return { blackness: +m[1], chroma: +m[2], hue: m[3] };
}

// Simple device CMYK (no print profile): good as a rough guide, not for press proofs.
export function rgbToCmyk([r, g, b]) {
  const k = 1 - Math.max(r, g, b) / 255;
  if (k >= 1) return [0, 0, 0, 100];
  const f = v => Math.round(((1 - v / 255 - k) / (1 - k)) * 100);
  return [f(r), f(g), f(b), Math.round(k * 100)];
}
