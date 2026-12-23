// SEE Color Studio · offline support. Bump VERSION whenever app files change.
const VERSION = 'scs-v1.18';
// the wall finder's big files (ai/): kept across versions, downloaded only when first used. New files there = new name here.
const AI = 'scs-ai-1';
const CORE = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest',
  'js/app.js', 'js/i18n.js', 'js/i18n-more.js', 'js/paint.js', 'js/flow.js', 'js/native.js', 'js/shoot.js', 'js/outside.js', 'js/autowall.js', 'js/autowall-worker.js', 'js/wallcut.js', 'js/edges.js', 'js/light.js', 'js/guide.js', 'js/color.js', 'js/db.js', 'js/visualizer.js', 'js/store.js', 'js/calc.js', 'js/textures.js', 'js/contact.js', 'js/rooms.js',
  'data/colors-raw.json', 'data/decks-ref.json', 'img/room-living.svg', 'img/room-exterior.svg',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'img/brand/see-jorakay-logo.png',
];

self.addEventListener('install', e => {
  // cache: 'reload' = take the new files from the server, never an older copy the browser kept
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== AI).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// App files: cache first, refresh in background. Fonts and other GETs: network, fall back to cache.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin && url.pathname.includes('/ai/')) {
    e.respondWith(caches.open(AI).then(async c => {
      const hit = await c.match(req, { ignoreSearch: true }); if (hit) return hit;
      const res = await fetch(req); if (res.ok) await c.put(req, res.clone()).catch(() => {}); // no room to keep it: still works online
      return res;
    }));
  } else if (url.origin === location.origin) {
    e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
      const net = fetch(req).then(res => {
        if (res.ok) caches.open(VERSION).then(c => c.put(req, res.clone()));
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open(VERSION).then(async c => {
      try { const res = await fetch(req); c.put(req, res.clone()); return res; } catch { return c.match(req); }
    }));
  }
});
