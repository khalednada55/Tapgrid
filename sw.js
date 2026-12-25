// tapgrid service worker: network-first for the page, cache-first for assets.
const VERSION = 'v11';
const CACHE = 'tap-grid-' + VERSION;
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((clients) => {
        // A page opened with an older worker reloads itself once, so nobody stays on a stale build.
        clients.forEach((client) => {
          if (client.url.indexOf(self.registration.scope) !== 0) return;
          client.navigate(client.url).catch(() => {});
        });
      })
  );
});

function isDocument(request) {
  if (request.mode === 'navigate') return true;
  try {
    const url = new URL(request.url);
    return url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  } catch (error) {
    return false;
  }
}

function refresh(request, response) {
  const copy = response.clone();
  caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
  if (isDocument(request)) {
    const canonical = new URL('./index.html', self.registration.scope).href;
    const pageCopy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(canonical, pageCopy)).catch(() => {});
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  if (isDocument(request)) {
    // Network first so a returning visitor always gets the newest page.
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response && response.ok) refresh(request, response);
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((hit) => hit || fetch(request).then((response) => {
      if (response && response.ok) refresh(request, response);
      return response;
    }))
  );
});
