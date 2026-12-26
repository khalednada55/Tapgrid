// tapgrid service worker.
// The page is network-first so a returning visitor always gets the newest build,
// the manifest is network-only so a renamed app never keeps its old name,
// and static assets are cache-first for offline use.
const VERSION = 'v16';
const CACHE = 'tap-grid-' + VERSION;
const ASSETS = ['./', './index.html', './icon-192.png', './icon-512.png'];
const MANIFEST = 'manifest.webmanifest';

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
        clients.forEach((client) => {
          if (client.url.indexOf(self.registration.scope) !== 0) return;
          client.navigate(client.url).catch(() => {});
        });
      })
  );
});

function pathOf(request) {
  try {
    return new URL(request.url).pathname;
  } catch (error) {
    return '';
  }
}

function isManifest(request) {
  return pathOf(request).endsWith('/' + MANIFEST);
}

function isDocument(request) {
  if (request.mode === 'navigate') return true;
  const path = pathOf(request);
  return path.endsWith('/') || path.endsWith('/index.html');
}

function remember(request, response) {
  if (!response || !response.ok) return;
  const copy = response.clone();
  caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  if (isManifest(request)) {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          remember(request, response);
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match('./' + MANIFEST)))
    );
    return;
  }

  if (isDocument(request)) {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          remember(request, response);
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((hit) => hit || fetch(request).then((response) => {
      remember(request, response);
      return response;
    }))
  );
});
