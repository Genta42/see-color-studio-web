// SEE Color Studio · wall finder, the part that runs beside the page so the screen never freezes (ℂ 〶010).
// Reads a photo once, then answers "which surface is at this point" for every tap. Everything runs on the
// device: the photo is never sent anywhere. Model and runtime: see ai/README.md.
import { srgbToLinear8, linearRgbToLab } from './color.js';
import { edgeMask } from './edges.js';
import { enlarge, cutWall, sizesOf, firmness, cornerLines, cornerSide } from './wallcut.js';

const AI = new URL('../ai/', import.meta.url).href;
const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225], SIDE = 1024;
let ort, enc, dec, photo = null, last = null; // photo = the picture as the model and the edge step know it · last = answers to the last tap

async function start() {
  ort = await import(`${AI}ort/ort.webgpu.min.js`);
  ort.env.wasm.wasmPaths = { mjs: `${AI}ort/ort-wasm-simd-threaded.asyncify.js`, wasm: `${AI}ort/ort-wasm-simd-threaded.asyncify.wasm` }; ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
  const open = async name => {
    const res = await fetch(`${AI}slim/${name}`); if (!res.ok) throw new Error(`${name}: ${res.status}`);
    return ort.InferenceSession.create(new Uint8Array(await res.arrayBuffer()), { executionProviders: ['wasm'] });
  };
  enc = await open('vision_encoder_quantized.onnx'); dec = await open('prompt_encoder_mask_decoder_quantized.onnx');
}
let started;
// mean of the photo's pixels under each point of the model's grid
function shrink(v, w, h, W, gw, gh) {
  const out = new Float32Array(W * W), X = Math.floor(gw), Y = Math.floor(gh);
  for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
    let s = 0, n = 0; const x1 = Math.min(w, Math.ceil((x + 1) * w / gw)), y1 = Math.min(h, Math.ceil((y + 1) * h / gh));
    for (let yy = Math.floor(y * h / gh); yy < y1; yy++) for (let xx = Math.floor(x * w / gw); xx < x1; xx++) { s += v[yy * w + xx]; n++; }
    out[y * W + x] = n ? s / n : 0;
  }
  return out;
}

const jobs = {
  // small = the photo inside SIDE × SIDE, for the model · full = the photo as the painter holds it, for the edges
  async read({ small, full }) {
    photo = last = null;
    await (started ??= start());
    const n = SIDE * SIDE, f = new Float32Array(3 * n), { rgba, w, h } = small;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4, i = y * SIDE + x;
      for (let k = 0; k < 3; k++) f[k * n + i] = (rgba[p + k] / 255 - MEAN[k]) / STD[k];
    }
    const feeds = await enc.run({ pixel_values: new ort.Tensor('float32', f, [1, 3, SIDE, SIDE]) });
    const N = full.w * full.h, L = new Float32Array(N), A = new Float32Array(N), B = new Float32Array(N), d = full.rgba;
    for (let i = 0, p = 0; i < N; i++, p += 4) [L[i], A[i], B[i]] = linearRgbToLab(srgbToLinear8(d[p]), srgbToLinear8(d[p + 1]), srgbToLinear8(d[p + 2]));
    photo = { sw: w, sh: h, feeds, w: full.w, h: full.h, L, A, B, lab: null };
  },
  // x, y = 0..1 across the photo -> { sizes: how many different answers, small to large · best: the likely one }
  async ask({ x, y }) {
    const o = await dec.run({
      input_points: new ort.Tensor('float32', Float32Array.from([x * photo.sw, y * photo.sh]), [1, 1, 1, 2]),
      input_labels: new ort.Tensor('int64', BigInt64Array.from([1n]), [1, 1, 1]), ...photo.feeds,
    });
    const [H, W] = o.pred_masks.dims.slice(-2), grid = { W, w: photo.sw * W / SIDE, h: photo.sh * H / SIDE }, all = o.pred_masks.data;
    const answers = [...o.iou_scores.data].map((s, k) => {
      const mask = all.slice(k * W * H, (k + 1) * W * H);
      return { score: s + 0.6 * firmness(mask, grid) + (k ? 0.1 : 0), mask }; // measured on 112 rooms; the first answer is often only a part
    });
    // does the likely answer run across a corner? then the tapped side alone comes first, the whole stays as a larger choice
    const top = answers.reduce((a, b) => (b.score > a.score ? b : a));
    photo.lab ??= [photo.L, photo.A, photo.B].map(v => shrink(v, photo.w, photo.h, W, grid.w, grid.h));
    const seed = Math.min(photo.h - 1, Math.floor(y * photo.h)) * photo.w + Math.min(photo.w - 1, Math.floor(x * photo.w));
    const side = cornerSide(top.mask, grid, cornerLines(Uint8Array.from(top.mask, v => (v > 0 ? 1 : 0)), photo.lab, W, grid.w, grid.h), photo, seed);
    if (side) answers.push({ score: top.score + 1, mask: top.mask.map((v, i) => (side.mask[i] || v <= 0 ? v : -9)), whole: top.mask, cuts: side.cuts });
    const { list, best } = sizesOf(answers, grid);
    last = { grid, list, seed };
    return { sizes: list.length, best };
  },
  // one of the answers as paint, 0..255 for every pixel of the photo
  // thing: something in front of the wall, to take paint off it: its whole shape, whatever its colours
  async mask({ k, thing, use = thing ? { even: 3, snap: [10] } : undefined }) { // use = other settings, for tests/walls-score.html
    const { L, A, B, w, h } = photo;
    const a = last.list[k];
    return edgeMask(cutWall(enlarge(last.grid, a.whole || a.mask, w, h), L, A, B, w, h, last.seed, a.cuts, use), L, A, B, w, h);
  },
};
// one job at a time, in order
let line = Promise.resolve();
self.onmessage = ({ data: { no, job, args } }) => {
  line = line.then(async () => {
    try { const out = await jobs[job](args); self.postMessage({ no, out }, out?.buffer ? [out.buffer] : []); } catch (e) { self.postMessage({ no, err: String(e?.message || e) }); }
  });
};
