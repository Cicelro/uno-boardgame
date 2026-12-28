/* ==========================================================================
   UNO PWA SERVICE WORKER — Cache Version v5
   Synchronized with ?v=5 in index.html & manifest.webmanifest
   ========================================================================== */

const CACHE_NAME = 'uno-pwa-v5';

const APP_SHELL = [
  './',
  './index.html',
  './cards.html',
  './vfx.html',
  './sky.css?v=5',
  './assets/sky/nunito.woff2',
  './assets/sky/night.webp',
  './assets/sky/glints.svg',
  './assets/sky/solo.webp',
  './assets/sky/pass.webp',
  './assets/sky/online.webp',
  './assets/avatars/av-01.webp',
  './assets/avatars/av-02.webp',
  './assets/avatars/av-03.webp',
  './assets/avatars/av-04.webp',
  './assets/avatars/av-05.webp',
  './assets/avatars/av-06.webp',
  './assets/avatars/av-07.webp',
  './assets/avatars/av-08.webp',
  './assets/dogs/dog-ngao-corgi-tennis.webp',
  './assets/dogs/dog-ngao-husky-bom.webp',
  './assets/dogs/dog-ngao-pug-no-nao.webp',
  './assets/mascots/bot-cao-tinh-ranh.webp',
  './assets/mascots/bot-cu-than-toc.webp',
  './assets/mascots/bot-meo-ngo.webp',
  './assets/mascots/referee-ai.webp',
  './assets/stickers/stk-bo-tay.webp',
  './assets/stickers/stk-cang-nha.webp',
  './assets/stickers/stk-combo-x5.webp',
  './assets/stickers/stk-dinh-noc.webp',
  './assets/stickers/stk-gai-bay-dinh-cao.webp',
  './assets/stickers/stk-gai-bay-ha.webp',
  './assets/stickers/stk-qua-de.webp',
  './assets/stickers/stk-trong-tai-duyet.webp',
  './assets/stickers/stk-tu-gi-kho-the.webp',
  './uno-cards.css?v=5',
  './uno-vfx.css?v=5',
  './uno-avatars.js?v=5',
  './uno-cards.js?v=5',
  './uno-vfx.js?v=5',
  './uno-voice.js?v=5',
  './uno-storage.js?v=5',
  './uno-engine.js?v=5',
  './app-qr.js?v=5',
  './app-ui.js?v=5',
  './app-cloud.js?v=5',
  './manifest.webmanifest?v=5',
  './icon-192.svg?v=5',
  './icon-512.svg?v=5',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith('uno-pwa-') && k !== CACHE_NAME).map((k) => caches.delete(k)))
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
    // Studio pages must never overwrite the offline game entry point.
    const page = url.pathname.endsWith('/') ? './index.html' : url.pathname;
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(page, copy));
          }
          return res;
        })
        .catch(() => caches.match(page))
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
