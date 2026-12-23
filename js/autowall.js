// SEE Color Studio · wall finder for the user's own photos (ℂ 〶010): the page's side of autowall-worker.js.
// Every call fails quietly to the old colour fill: an old phone, no network the first time, not enough memory.
import { prefs } from './store.js';
import { photoSize } from './visualizer.js';

const SIDE = 1024;
let worker = null, no = 0, now = null; // now = { key, ready: Promise<boolean> } for the photo being painted
const wait = new Map();

function call(job, args = {}, move = []) {
  if (!worker) {
    worker = new Worker(new URL('./autowall-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: d }) => { const w = wait.get(d.no); wait.delete(d.no); if (d.err) w?.[1](new Error(d.err)); else w?.[0](d.out); };
    worker.onerror = e => { e.preventDefault?.(); drop(new Error(e.message || 'worker')); };
  }
  return new Promise((ok, fail) => { wait.set(++no, [ok, fail]); worker.postMessage({ no, job, args }, move); });
}
function drop(err) { worker?.terminate(); worker = null; now = null; for (const w of wait.values()) w[1](err); wait.clear(); }

// A phone that runs out of memory closes the whole page. Two unfinished tries in a row: stop trying on this device.
const tries = n => prefs.set('wallTries', n);
window.addEventListener('pagehide', () => { if (now && !now.done) tries(0); });
export const canFind = () => typeof Worker === 'function' && typeof WebAssembly === 'object' && typeof BigInt64Array === 'function' && prefs.get('wallTries', 0) < 2;

// Read a photo (an image, or the painter's untouched picture) in the background. The same key again = nothing to do.
export function readPhoto(key, src) {
  if (now?.key === key) return now.ready;
  if (!canFind()) return Promise.resolve(false);
  const me = now = { key, done: false };
  tries(prefs.get('wallTries', 0) + 1);
  me.ready = (async () => {
    const a = document.createElement('canvas'), at = a.getContext('2d', { willReadFrequently: true });
    [a.width, a.height] = src.data ? [src.width, src.height] : photoSize(src.naturalWidth, src.naturalHeight);
    if (src.data) at.putImageData(src, 0, 0); else at.drawImage(src, 0, 0, a.width, a.height);
    const orig = src.data ? src : at.getImageData(0, 0, a.width, a.height);
    const k = SIDE / Math.max(orig.width, orig.height), w = Math.round(orig.width * k), h = Math.round(orig.height * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(a, 0, 0, w, h);
    const small = x.getImageData(0, 0, w, h).data, full = orig.data.slice();
    try { await call('read', { small: { rgba: small, w, h }, full: { rgba: full, w: orig.width, h: orig.height } }, [small.buffer, full.buffer]); return true; }
    catch (e) { console.warn('wall finder:', e.message); me.failed = true; return false; }
    finally { me.done = true; tries(0); }
  })();
  return me.ready;
}
// can walls be found in this photo? (true while it is still being read)
export const finds = key => canFind() && !(now?.key === key && now.failed);

// what is at this point (0..1)? -> { sizes, best } or null
export async function askWall(key, x, y) {
  if (now?.key !== key || !(await now.ready) || now?.key !== key) return null;
  try { return await call('ask', { x, y }); } catch { return null; }
}
export async function wallMaskOf(k, thing = false) { try { return await call('mask', { k, thing }); } catch { return null; } }
