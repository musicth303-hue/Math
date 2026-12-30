/* MathReflex — Offline Service Worker v10.0.1 (GitHub Pages subpath + lazy chunks safe) */
const CACHE_VERSION = 'mathreflex-v10.0.1';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg?v=5',
];

function isCodeOrStyleUrl(url) {
  const pathname = url.pathname.toLowerCase();
  return pathname.endsWith('.js') || pathname.endsWith('.mjs') || pathname.endsWith('.css');
}

function isHtmlResponse(response) {
  const contentType = response && response.headers ? (response.headers.get('content-type') || '') : '';
  return contentType.toLowerCase().includes('text/html');
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      await cache.addAll(PRECACHE_URLS);
      // Warm hashed JS/CSS bundle URLs referenced by index.html so airplane mode works immediately
      try {
        const indexRes = await fetch('./index.html', { cache: 'no-store' });
        if (indexRes.ok) {
          const html = await indexRes.text();
          const assetMatches = html.match(/(?:\.\/)?assets\/[^"'\s>]+\.(?:js|css)/g) || [];
          const uniqueAssets = Array.from(
            new Set(assetMatches.map((p) => (p.startsWith('./') ? p : `./${p}`)))
          );
          if (uniqueAssets.length > 0) {
            await Promise.all(
              uniqueAssets.map((assetUrl) =>
                cache.add(assetUrl).catch(() => {
                  // Ignore individual optional asset failures
                })
              )
            );
          }
        }
      } catch {
        // Runtime fetch caching below still stores bundles on first load
      }
    })
  );
  // Intentionally DO NOT call self.skipWaiting() here so an active session is never interrupted.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((oldKey) => caches.delete(oldKey))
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
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation: network-first, fallback to cached app shell
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(async () => {
          const cached =
            (await caches.match(request)) ||
            (await caches.match('./index.html')) ||
            (await caches.match('./'));
          return cached || Response.error();
        })
    );
    return;
  }

  // Same-origin static assets & hashed JS/CSS bundles: cache-first with runtime caching
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        if (isCodeOrStyleUrl(url) && isHtmlResponse(cached)) {
          return Response.error();
        }
        return cached;
      }
      return fetch(request)
        .then((response) => {
          if (isCodeOrStyleUrl(url) && isHtmlResponse(response)) {
            return Response.error();
          }
          if (response && response.ok && (response.type === 'basic' || response.type === 'cors')) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => Response.error());
    })
  );
});
