/* Offline-Modus: zuerst Netz (damit Updates sofort ankommen),
   ohne oder bei langsamem Netz die gespeicherte Fassung. */
const CACHE = 'balkenstatik-v2';
const FILES = ['./', 'index.html', 'solver.js', 'section.js', 'eurocode.js', 'app.js', 'report.js', 'vendor/jspdf.umd.min.js', 'vendor/fonts.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('balkenstatik-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const font = /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !font) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), hit = await cache.match(e.request, { ignoreSearch: !font });
    if (font && hit) return hit;
    const net = fetch(e.request, font ? {} : { cache: 'no-cache' }).then(r => {
      if (r.ok || r.type === 'opaque') e.waitUntil(cache.put(e.request, r.clone()));
      return r;
    });
    if (!hit) return net;
    const slow = new Promise(r => setTimeout(r, 2500, hit));
    return Promise.race([net.catch(() => hit), slow]);
  })());
});
