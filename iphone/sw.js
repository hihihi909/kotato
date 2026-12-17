'use strict';

const cachePrefix = 'kotato-iphone-';
const cacheName = `${cachePrefix}__CACHE_VERSION__`;
const files = ['./', './index.html', './style.css', './mini-rules.js', './game.js',
  './install.css', './install.js', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  './LICENSE-BROTATO-MINI.txt'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName)
      .map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(cacheName).then(cache => {
    const asset = request.mode === 'navigate' ? './' : request;
    return cache.match(asset).then(cached => cached ?? fetch(request));
  }));
});
