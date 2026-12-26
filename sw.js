/* ==========================================================================
   UNO PWA SERVICE WORKER — Cache Version v4
   Synchronized with ?v=4 in index.html & manifest.webmanifest
   ========================================================================== */

const CACHE_NAME = 'uno-pwa-v4';

const APP_SHELL = [
  './',
  './index.html',
  './uno-cards.css?v=4',
  './uno-vfx.css?v=4',
  './uno-avatars.js?v=4',
  './uno-cards.js?v=4',
  './uno-vfx.js?v=4',
  './uno-voice.js?v=4',
  './uno-storage.js?v=4',
  './uno-engine.js?v=4',
  './app-qr.js?v=4',
  './app-ui.js?v=4',
  './app-cloud.js?v=4',
  './manifest.webmanifest?v=4',
  './icon-192.svg?v=4',
  './icon-512.svg?v=4',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
