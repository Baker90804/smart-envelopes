
const CACHE = 'azrofi-' + self.registration.scope + '-329827439';
const URLS = ["./","./index.html","./manifest.webmanifest","./icon.svg","./icon-192.png","./icon-512.png","./assets/cairo-latin-wght-normal-PfPtmrPZ.woff2","./assets/cairo-arabic-wght-normal-CJWMIGCx.woff2","./assets/cairo-latin-ext-wght-normal-at8nfxId.woff2","./assets/index-CEJV4Ukc.css","./assets/index-BI2Bz4it.js"];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(URLS))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('azrofi-' + self.registration.scope + '-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    if (request.mode === 'navigate') return (await cache.match('./index.html')) || fetch(request);
    return (await cache.match(request)) || fetch(request);
  }));
});