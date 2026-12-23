const CACHE_NAME = 'isomo-prep-center-shell-v7';
const APP_SHELL = ['/', '/icon.svg', '/manifest.webmanifest'];
const PUBLIC_MEDIA_CACHE = 'isomo-public-media-v1';
const MAX_PUBLIC_MEDIA_ITEMS = 40;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith('isomo-prep-center-shell-') && key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;


  // Public DET practice audio only. Never cache authenticated API or student data.
  if (/^\/(?:listen-type-audio|interactive-listening-audio)\//i.test(url.pathname) && /\.wav$/i.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(PUBLIC_MEDIA_CACHE);
      try {
        const response = await fetch(request);
        if (response.ok && response.type === 'basic') {
          await cache.put(request, response.clone());
          const keys = await cache.keys();
          if (keys.length > MAX_PUBLIC_MEDIA_ITEMS) {
            await cache.delete(keys[0]);
          }
        }
        return response;
      } catch (error) {
        const cached = await cache.match(request);
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  if (/\.(?:js|css|svg|woff2?)$/i.test(url.pathname) || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const response = await fetch(request);
          if (response.ok) await cache.put(request, response.clone());
          return response;
        } catch (error) {
          const cached = await cache.match(request);
          if (cached) return cached;
          throw error;
        }
      })
    );
  }
});
