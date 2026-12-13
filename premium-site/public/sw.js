// Vazhiyidam offline cache. Pages and the menu are network-first (fresh prices), assets are cache-first with background refresh.
const VERSION = 'vzh-v2';
const SHELL = ['./', 'index.html', 'styles.css', 'modern.css', 'app.js', 'features.js', 'catalog.json', 'manifest.webmanifest', 'assets/logo.webp', 'assets/fonts/fonts.css'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key !== VERSION).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  const isPage = request.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/') || url.pathname.endsWith('catalog.json');
  if (isPage) {
    event.respondWith(fetch(request)
      .then(response => { const copy = response.clone(); caches.open(VERSION).then(cache => cache.put(request, copy)); return response; })
      .catch(() => caches.match(request).then(cached => cached || caches.match('index.html'))));
    return;
  }

  event.respondWith(caches.match(request).then(cached => {
    const network = fetch(request).then(response => {
      if (response.ok) { const copy = response.clone(); caches.open(VERSION).then(cache => cache.put(request, copy)); }
      return response;
    }).catch(() => cached);
    return cached || network;
  }));
});
