// SEE Color Studio · on-device storage (IndexedDB). Nothing leaves the device.
const DB_NAME = 'see-color-studio';
const STORE = 'projects';

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const result = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(result?.result ?? result);
    t.onerror = () => reject(t.error);
  });
}

// item: { type: 'image'|'palette'|'match', title, colors: [colorKey], blob?, sample?, folder?: project id, recipe? }
// A project (folder) is a record of type 'folder' in the same store: no database upgrade, so nothing already saved
// is touched. Items with no project, or whose project is gone, show under "ไม่ระบุโปรเจกต์".
export async function saveProject(item) {
  const rec = { id: crypto.randomUUID?.() || String(Date.now() + Math.random()), created: Date.now(), ...item };
  await tx('readwrite', s => s.put(rec));
  return rec;
}

export async function listProjects() {
  const all = await tx('readonly', s => s.getAll());
  return (all || []).filter(p => p.type !== 'folder').sort((a, b) => b.created - a.created);
}

export async function updateProject(id, patch) {
  const rec = await tx('readonly', s => s.get(id));
  if (rec?.id !== id) return null; // not there any more
  const next = { ...rec, ...patch, id };
  await tx('readwrite', s => s.put(next));
  return next;
}

// last used first
export async function listFolders() {
  const all = await tx('readonly', s => s.getAll());
  return (all || []).filter(p => p.type === 'folder').sort((a, b) => b.used - a.used);
}
export const saveFolder = name => saveProject({ type: 'folder', name: name.trim(), used: Date.now() });

// withItems false = keep what is inside, under "ไม่ระบุโปรเจกต์"
export async function deleteFolder(id, withItems = false) {
  for (const p of (await listProjects()).filter(p => p.folder === id)) await (withItems ? deleteProject(p.id) : updateProject(p.id, { folder: null }));
  await deleteProject(id);
}

// [{ folder | null, items }], unfiled (folder null) last and only when it holds something
export function groupByFolder(items, folders) {
  const ids = new Set(folders.map(f => f.id)), loose = items.filter(p => !ids.has(p.folder));
  const out = folders.map(folder => ({ folder, items: items.filter(p => p.folder === folder.id) }));
  return loose.length ? [...out, { folder: null, items: loose }] : out;
}

export async function deleteProject(id) {
  await tx('readwrite', s => s.delete(id));
}

// Small preferences (favourites, last deck) — localStorage is fine, but it can throw in private mode.
export const prefs = {
  get(k, d) { try { const v = localStorage.getItem('scs.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('scs.' + k, JSON.stringify(v)); } catch { /* ignore */ } },
};
