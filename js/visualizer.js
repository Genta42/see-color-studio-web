// SEE Color Studio · photo repaint engine
// Smart fill: region growing in Lab space that stops at edges, then recolouring that keeps
// the photo's own light and shadow (L channel offset) so painted walls look real.
import { srgbToLinear8, linearRgbToLab, labToLinearRgb, linearToSrgb8, hexToLab } from './color.js';
import { applyLight } from './light.js';
import { tile as finishTile, sample as finishSample, finishLab, wallMapping } from './textures.js';

const MAX_SIDE = 1400;
const MAX_UNDO = 25;

// Grey value in a library wall map -> area number. Area k is stored as k x 40; the 7th area
// (280) is stored clipped to 255, so anything from 250 up is area 7.
export const areaOfGrey = v => (v >= 250 ? 7 : Math.round(v / 40));

export class Painter {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { willReadFrequently: true });
    this.layers = [];      // { hex, lab, tex: finish id | null, mask: Uint8Array (0..255 alpha), map }
    this.undoStack = [];
    this.redoStack = [];
    this.compare = 1;      // 0..1 share of width shown as "after"
    this.wallCm = 260;     // real wall height, sets the size of finishes (สีสร้างลาย)
    this.texScale = 1;     // user fine-tune of finish size
    this.lightOp = null;   // light simulation (light.js), applied to the whole picture
    this.base = null;      // painted picture before light, so moving the light slider skips the repaint
  }

  get ready() { return !!this.orig; }

  load(source) {
    const sw = source.naturalWidth || source.videoWidth || source.width;
    const sh = source.naturalHeight || source.videoHeight || source.height;
    const k = Math.min(1, MAX_SIDE / Math.max(sw, sh));
    const w = Math.round(sw * k), h = Math.round(sh * k);
    this.canvas.width = w; this.canvas.height = h;
    this.ctx.drawImage(source, 0, 0, w, h);
    this.orig = this.ctx.getImageData(0, 0, w, h);
    this.w = w; this.h = h;
    const n = w * h, d = this.orig.data;
    this.L = new Float32Array(n); this.A = new Float32Array(n); this.B = new Float32Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const [L, a, b] = linearRgbToLab(srgbToLinear8(d[p]), srgbToLinear8(d[p + 1]), srgbToLinear8(d[p + 2]));
      this.L[i] = L; this.A[i] = a; this.B[i] = b;
    }
    this.layers = []; this.undoStack = []; this.redoStack = [];
    this.areaLabel = null; this.areaNames = []; this.areaMasks = []; this.wallMask = null;
    this.out = this.ctx.createImageData(w, h);
    this.render();
  }

  // Pre-drawn wall areas of a library photo: a label image where grey = area number × 40.
  // Tapping inside an area paints exactly that wall, so colour never bleeds past its edge.
  loadAreas(img, names) {
    const o = document.createElement('canvas'); o.width = this.w; o.height = this.h;
    const c = o.getContext('2d', { willReadFrequently: true });
    c.imageSmoothingEnabled = false;
    c.drawImage(img, 0, 0, this.w, this.h);
    const d = c.getImageData(0, 0, this.w, this.h).data, label = new Uint8Array(this.w * this.h);
    for (let i = 0; i < label.length; i++) { const k = areaOfGrey(d[i * 4]); label[i] = k <= names.length ? k : 0; }
    this.areaLabel = label; this.areaNames = names; this.areaMasks = [];
    this.anyWall = label.map(v => (v ? 1 : 0));
    this.wallMask = edgeMask(this.anyWall, this.L, this.A, this.B, this.w, this.h); // all walls together, for the light tool
  }

  areaAt(x, y) {
    x = Math.round(x); y = Math.round(y);
    if (!this.areaLabel || x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.areaLabel[y * this.w + x];
  }

  areaMask(k) {
    if (!this.areaMasks[k]) {
      const m = new Uint8Array(this.areaLabel.length);
      for (let i = 0; i < m.length; i++) m[i] = this.areaLabel[i] === k ? 1 : 0;
      const a = edgeMask(m, this.L, this.A, this.B, this.w, this.h, this.anyWall), s = seamShare(m, this.anyWall, this.w, this.h);
      for (let i = 0; i < a.length; i++) a[i] = Math.round(a[i] * s[i]);
      this.areaMasks[k] = a;
    }
    return this.areaMasks[k];
  }

  // paint a whole pre-drawn area (replaces whatever was in it)
  paintArea(k, hex, tex = null, key = null, undo = true) {
    if (!this.areaLabel || !k) return;
    const mask = this.areaMask(k);
    if (undo) this.pushUndo();
    this.layers = this.layers.filter(l => l.area !== k);
    // another pre-drawn area keeps its own share of the seam; fills and brush strokes give way completely
    for (const l of this.layers) for (let i = 0; i < mask.length; i++) if (mask[i]) l.mask[i] = l.area ? Math.min(l.mask[i], 255 - mask[i]) : Math.max(0, l.mask[i] - mask[i]);
    this.layers.push({ hex, lab: hexToLab(hex), tex: tex || null, mask: mask.slice(), map: null, area: k, key });
    this.layers = this.layers.filter(l => l.mask.some(v => v));
    this.render();
  }

  // what each pre-drawn area is painted with now (null = untouched)
  areaColors() {
    return this.areaNames.map((name, i) => {
      const l = this.layers.find(x => x.area === i + 1);
      return { k: i + 1, name, hex: l?.hex || null, tex: l?.tex || null, key: l?.key || null };
    });
  }

  snapshot() {
    return this.layers.map(l => ({ hex: l.hex, lab: l.lab, tex: l.tex, mask: l.mask.slice(), map: l.map, area: l.area, key: l.key }));
  }

  pushUndo() {
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
    this.redoStack = [];
  }

  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(this.snapshot());
    this.layers = this.undoStack.pop();
    this.render(); return true;
  }

  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(this.snapshot());
    this.layers = this.redoStack.pop();
    this.render(); return true;
  }

  clear() { if (this.layers.length) { this.pushUndo(); this.layers = []; this.render(); } }

  sampleLab(x, y, r = 3) {
    let L = 0, a = 0, b = 0, n = 0;
    for (let yy = Math.max(0, y - r); yy <= Math.min(this.h - 1, y + r); yy++)
      for (let xx = Math.max(0, x - r); xx <= Math.min(this.w - 1, x + r); xx++) {
        const i = yy * this.w + xx; L += this.L[i]; a += this.A[i]; b += this.B[i]; n++;
      }
    return [L / n, a / n, b / n];
  }

  // Region grow from (x,y). `tolerance` = how far (ΔE76) from the running region mean a pixel
  // may be; `edge` = max step between neighbouring pixels, which stops the fill at edges.
  smartMask(x, y, tolerance = 16, edge = 1.5 + tolerance * 0.15) {
    const { w, h, L, A, B } = this;
    const n = w * h, mask = new Uint8Array(n);
    const seed = y * w + x;
    let mL = L[seed], mA = A[seed], mB = B[seed], count = 1;
    const queue = new Int32Array(n); let head = 0, tail = 0;
    queue[tail++] = seed; mask[seed] = 1;
    const tol2 = tolerance * tolerance, edge2 = edge * edge;
    // Against the region mean, lightness counts less: shading on one wall stays one region.
    // The pixel-to-pixel edge test uses full lightness: lighting changes gradually, but a
    // room corner is a sudden step even when both walls are the same paint.
    const wL = 0.5;
    while (head < tail) {
      const i = queue[head++];
      const px = i % w, py = (i - px) / w;
      const nb = [px > 0 ? i - 1 : -1, px < w - 1 ? i + 1 : -1, py > 0 ? i - w : -1, py < h - 1 ? i + w : -1];
      for (const j of nb) {
        if (j < 0 || mask[j]) continue;
        const sL = L[j] - L[i], sA = A[j] - A[i], sB = B[j] - B[i];
        if (sL * sL + sA * sA + sB * sB > edge2) continue;
        const gL = (L[j] - mL) * wL, gA = A[j] - mA, gB = B[j] - mB;
        if (gL * gL + gA * gA + gB * gB > tol2) continue;
        mask[j] = 1; queue[tail++] = j; count++;
        // running mean lets the region follow gentle lighting gradients
        if (count < 50000) { mL += (L[j] - mL) / count; mA += (A[j] - mA) / count; mB += (B[j] - mB) / count; }
      }
    }
    // close pin-holes (texture, small specks) with one dilate + erode pass, then soften edge
    const closed = erode(dilate(mask, w, h), w, h);
    return feather(closed, w, h);
  }

  fill(x, y, hex, opts = {}) {
    if (!this.ready) return 0;
    x = Math.round(x); y = Math.round(y);
    const mask = this.smartMask(x, y, opts.tolerance, opts.edge);
    this.pushUndo();
    // a new fill takes the area away from older layers
    for (const l of this.layers) for (let i = 0; i < mask.length; i++) if (mask[i]) l.mask[i] = Math.max(0, l.mask[i] - mask[i]);
    this.layers.push({ hex, lab: hexToLab(hex), tex: opts.tex || null, mask, map: null });
    this.layers = this.layers.filter(l => l.mask.some(v => v));
    this.render();
    let area = 0; for (const v of mask) if (v > 127) area++;
    return area / mask.length;
  }

  beginStroke(hex, erase, tex = null) {
    this.pushUndo();
    if (erase) { this.strokeLayers = this.layers; return; }
    let layer = this.layers.find(l => l.hex === hex && (l.tex || null) === tex);
    if (!layer) { layer = { hex, lab: hexToLab(hex), tex, mask: new Uint8Array(this.w * this.h), map: null }; this.layers.push(layer); }
    this.strokeLayer = layer;
  }

  stroke(x, y, radius, erase) {
    const r2 = radius * radius, { w, h } = this;
    for (let yy = Math.max(0, Math.floor(y - radius)); yy <= Math.min(h - 1, Math.ceil(y + radius)); yy++)
      for (let xx = Math.max(0, Math.floor(x - radius)); xx <= Math.min(w - 1, Math.ceil(x + radius)); xx++) {
        const d2 = (xx - x) ** 2 + (yy - y) ** 2;
        if (d2 > r2) continue;
        const a = d2 > r2 * 0.6 ? Math.round(255 * (1 - (Math.sqrt(d2) - radius * 0.775) / (radius * 0.225))) : 255;
        const i = yy * w + xx;
        if (erase) for (const l of this.layers) l.mask[i] = Math.max(0, l.mask[i] - a);
        else {
          this.strokeLayer.mask[i] = Math.max(this.strokeLayer.mask[i], a);
          for (const l of this.layers) if (l !== this.strokeLayer) l.mask[i] = Math.max(0, l.mask[i] - a);
        }
      }
    this.render();
  }

  endStroke() {
    if (this.strokeLayer) this.strokeLayer.map = null; // painted area changed: measure the wall again
    this.layers = this.layers.filter(l => l.mask.some(v => v)); this.strokeLayer = null; this.render();
  }

  // change the finish of walls already painted in this colour (and that finish)
  setFinish(hex, fromTex, toTex) { return this.recolour(hex, fromTex, { hex, tex: toTex }); }
  // the same walls in another colour and finish; returns how many parts changed
  recolour(hex, fromTex, to) {
    const hit = this.layers.filter(l => l.hex === hex && (l.tex || null) === (fromTex || null));
    if (!hit.length) return 0;
    this.pushUndo();
    this.layers = this.layers.map(l => (hit.includes(l) ? { ...l, hex: to.hex, lab: hexToLab(to.hex), tex: to.tex || null, key: l.key && to.key ? to.key : l.key } : l));
    this.render(); return hit.length;
  }

  setWallHeight(cm) { this.wallCm = cm; for (const l of this.layers) l.map = null; this.render(); }
  setTexScale(k) { this.texScale = k; this.render(); }
  setLight(op) { this.lightOp = op; if (op && this.base) this.relight(); else this.render(); }
  // light changed only: start again from the painted picture kept by render()
  relight() {
    this.out.data.set(this.base); applyLight(this.out.data, this.lightOp, this.w); this.present();
  }
  present() {
    this.ctx.putImageData(this.out, 0, 0);
    if (this.compare < 1) {
      const x = Math.round(this.w * (1 - this.compare));
      this.ctx.fillStyle = '#fff'; this.ctx.fillRect(x - 1, 0, 2, this.h);
    }
  }
  usedFinishes() { return this.layers.map(l => ({ hex: l.hex, tex: l.tex || null })); }

  // Recolour: target L + (pixel L - region mean L) keeps shading; a/b mostly from the target.
  render() {
    if (!this.ready) return;
    const { w, h, L, A, B } = this;
    const src = this.orig.data, out = this.out.data;
    out.set(src);
    for (const layer of this.layers) {
      let sum = 0, wsum = 0;
      for (let i = 0; i < layer.mask.length; i++) if (layer.mask[i]) { sum += L[i] * layer.mask[i]; wsum += layer.mask[i]; }
      if (!wsum) continue;
      const meanL = sum / wsum;
      const [tL, tA, tB] = layer.lab;
      // very dark/light targets compress the shading range so they don't clip to flat black/white
      const k = 0.85 * Math.min(1, Math.min(tL, 100 - tL) / 30 + 0.35);
      const tex = layer.tex ? finishTile(layer.tex) : null;
      if (tex && !layer.map) layer.map = wallMapping(layer.mask, w, h, this.wallCm);
      const map = tex ? layer.map : null, ks = this.texScale, texPerCm = tex ? tex.res / tex.tileCm : 0;
      const mask = layer.mask;
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
        const m = mask[i];
        if (!m) continue;
        const shade = (L[i] - meanL) * k;
        // keep a trace (4%) of the original chroma so surface texture/tint variation survives
        let lab;
        if (map) {
          const pxPerCm = map.S[x] * ks; // wall centimetres under this pixel
          const [D, S] = finishSample(tex, map.U[x] / ks, (y - map.T[x]) / pxPerCm, texPerCm / pxPerCm);
          lab = finishLab(tL, tA + A[i] * 0.04, tB + B[i] * 0.04, shade, D, S, tex.metal);
        } else lab = [Math.max(0, Math.min(100, tL + shade)), tA + A[i] * 0.04, tB + B[i] * 0.04];
        const [r, g, b] = labToLinearRgb(lab);
        const p = i * 4, t = m / 255;
        // each layer replaces its own share of the photo (shares never add up to more than one),
        // so where two walls meet, half and half covers the old wall completely
        out[p] = out[p] + (linearToSrgb8(r) - src[p]) * t;
        out[p + 1] = out[p + 1] + (linearToSrgb8(g) - src[p + 1]) * t;
        out[p + 2] = out[p + 2] + (linearToSrgb8(b) - src[p + 2]) * t;
      }
    }
    if (this.compare < 1) {
      const split = Math.round(w * (1 - this.compare));
      for (let y = 0; y < h; y++) for (let x = 0; x < split; x++) {
        const p = (y * w + x) * 4; out[p] = src[p]; out[p + 1] = src[p + 1]; out[p + 2] = src[p + 2];
      }
    }
    if (this.lightOp) {
      if (this.base?.length === out.length) this.base.set(out); else this.base = out.slice();
      applyLight(out, this.lightOp, w);
    } else this.base = null;
    this.present();
  }

  usedColors() { return this.layers.map(l => l.hex); }

  // what was painted, small enough to keep: each layer's mask as a PNG (grey = how much paint)
  async exportLayers() {
    const { w, h } = this, out = [];
    for (const l of this.layers) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'), d = x.createImageData(w, h);
      for (let i = 0, p = 0; i < l.mask.length; i++, p += 4) { d.data[p] = d.data[p + 1] = d.data[p + 2] = l.mask[i]; d.data[p + 3] = 255; }
      x.putImageData(d, 0, 0);
      out.push({ hex: l.hex, tex: l.tex || null, area: l.area || null, key: l.key || null, mask: await new Promise(r => c.toBlob(r, 'image/png')) });
    }
    return out;
  }
  // the photo as it was before painting
  photoBlob() {
    const c = document.createElement('canvas'); c.width = this.w; c.height = this.h;
    c.getContext('2d').putImageData(this.orig, 0, 0);
    return new Promise(r => c.toBlob(r, 'image/jpeg', 0.95));
  }
  // put saved layers back on the same photo
  async importLayers(list) {
    const { w, h } = this, layers = [];
    for (const l of list) {
      const url = URL.createObjectURL(l.mask), img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      const d = x.getImageData(0, 0, w, h).data, mask = new Uint8Array(w * h);
      for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4];
      layers.push({ hex: l.hex, lab: hexToLab(l.hex), tex: l.tex || null, mask, map: null, area: l.area || undefined, key: l.key || undefined });
    }
    this.layers = layers; this.undoStack = []; this.redoStack = []; this.render();
  }

  toBlob(type = 'image/jpeg') {
    const prev = this.compare; this.compare = 1; this.render();
    return new Promise(res => this.canvas.toBlob(b => { this.compare = prev; this.render(); res(b); }, type, 0.92));
  }
}

function dilate(m, w, h) {
  const o = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    o[i] = m[i] || (x > 0 && m[i - 1]) || (x < w - 1 && m[i + 1]) || (y > 0 && m[i - w]) || (y < h - 1 && m[i + w]) ? 1 : 0;
  }
  return o;
}

function erode(m, w, h) {
  const o = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    o[i] = m[i] && (x === 0 || m[i - 1]) && (x === w - 1 || m[i + 1]) && (y === 0 || m[i - w]) && (y === h - 1 || m[i + w]) ? 1 : 0;
  }
  return o;
}

// 3x3 box blur of a 0/1 mask -> 0..255 alpha for anti-aliased edges
function feather(m, w, h) {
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
function boxMean(src, w, h, r) {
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
