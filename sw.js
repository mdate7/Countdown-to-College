// Keeps the app working offline. Bump VERSION whenever any file changes.
const VERSION = 'columbia-v10';
const FILES = [
  './', 'index.html', 'styles.css', 'app.js', 'atlantic.js', 'quiz.js', 'images/nyc-dusk.svg', 'lib/leaflet/leaflet.js', 'lib/leaflet/leaflet.css', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'icons/icon-maskable-192.png', 'icons/icon-maskable-512.png',
  'fonts/dm-serif-display.woff2', 'fonts/inter-var.woff2',
  'photos/nyc1a.jpg', 'photos/nyc1b.jpg', 'photos/nyc2a.jpg', 'photos/nyc2b.jpg', 'photos/nyc3a.jpg',
  'photos/nyc3b.jpg', 'photos/nyc4a.jpg', 'photos/nyc4b.jpg', 'photos/row1.jpg', 'photos/row2.jpg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Network first, so updates show up straight away; fall back to the saved copy when offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
