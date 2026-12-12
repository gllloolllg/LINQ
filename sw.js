const cachePrefix = 'linq-shell-';
const cacheName = cachePrefix + '2';
const home = new URL('./', self.location.href).href;
const shell = [
  './', 'index.html', 'style.css', 'qrcode.js', 'topics.js', 'firebase-config.js',
  'room-store.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png',
  'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'
].map(path => new URL(path, home).href);
const shellUrls = new Set(shell);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell)));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !shellUrls.has(url.origin + url.pathname)) return;
  const fallback = request.mode === 'navigate' ? home : url.origin + url.pathname;
  event.respondWith((async () => {
    try {
      return await fetch(request);
    } catch (error) {
      const cached = await (await caches.open(cacheName)).match(fallback);
      if (cached) return cached;
      throw error;
    }
  })());
});
