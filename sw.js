// Offline-Cache für FeClix. Bei Änderungen die Versionsnummer erhöhen.
const CACHE = 'feclix-v6';
const FILES = ['./', './index.html', './style.css?v=6', './app.js?v=6', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png', './fonts/russo-one.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('feclix-') && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Immer beim Server nachfragen (statt 10 Minuten alte Dateien aus dem Browser-Zwischenspeicher zu nehmen),
  // damit nie alte und neue Dateien gemischt werden.
  e.respondWith(fetch(e.request.url, {cache: 'no-cache'}).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('./index.html'))));
});
