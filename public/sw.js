/* Secret Agent – Find the Imposter Service Worker (v0.5.0)
 * - Safely caches static app shell for fast mobile launch & offline fallback.
 * - NEVER caches Netlify Functions (/.netlify/functions/*) or version.json.
 * - Supports controlled activation via SKIP_WAITING message so active matches
 *   are never interrupted unexpectedly.
 */

const CACHE_VERSION = 'secret-agent-v0.6.0';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './logo.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(SHELL_ASSETS).catch(() => undefined))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('secret-agent-') && key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Always bypass cache for multiplayer API & live version manifest & large video streaming
  if (
    url.pathname.includes('/.netlify/functions/') ||
    url.pathname.endsWith('/version.json') ||
    url.pathname.includes('/videos/')
  ) {
    return;
  }

  // SPA navigation: network-first with cached shell fallback for offline launches
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || Response.error()))
    );
    return;
  }

  // Static assets: stale-while-revalidate for snappy loads + seamless updates
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
