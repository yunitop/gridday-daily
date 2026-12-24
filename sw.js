/* GridDay service worker — offline-first PWA shell.
 * Navigations: network-first (fresh daily puzzles), falling back to cache offline.
 * Static assets: cache-first, refreshed in the background.
 * Bump CACHE_VERSION when shipping breaking asset changes.
 */
const CACHE_VERSION = 'gridday-v3';
const ASSETS = [
  '/',
  '/index.html',
  '/sumlock',
  '/swapword',
  '/huestep',
  '/archive',
  '/privacy',
  '/styles.css',
  '/config.js',
  '/manifest.json',
  '/favicon.svg',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/og-image.png',
  '/js/core.js',
  '/js/i18n.js',
  '/js/home.js',
  '/js/archive.js',
  '/js/modals.js',
  '/js/sharecard.js',
  '/js/puzzle-page.js',
  '/js/games/sumlock.js',
  '/js/games/swapword.js',
  '/js/games/huestep.js',
  '/js/logic/rng.js',
  '/js/logic/sumlock.js',
  '/js/logic/swapword.js',
  '/js/logic/words.js',
  '/js/logic/huestep.js',
  '/js/logic/progress.js',
  '/js/logic/share.js',
  '/js/logic/archive.js',
  '/js/logic/license.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => Promise.allSettled(ASSETS.map((url) => cache.add(new Request(url, { cache: 'reload' })))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // App navigations: network-first so a new day's puzzle always loads when online.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          return (await cache.match(req)) || (await cache.match('/')) || Response.error();
        }),
    );
    return;
  }

  // Static assets: cache-first, then network (and remember it).
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached || Response.error());
      return cached || network;
    }),
  );
});
