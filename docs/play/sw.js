'use strict';

const cacheName = 'kotato-quarry-app-v8';
const scope = new URL('./', self.location.href);
const appFiles = [
  './', 'style.css?v=11', 'rooms.js?v=11', 'accounts.js?v=11', 'content.js?v=11', 'gear-art.js?v=11', 'game.js?v=11', 'install.js?v=11',
  'manifest.webmanifest', 'quarry-floor.jpg', 'icons/icon-180.png',
  'icons/icon-192.png', 'icons/icon-512.png', 'music/battle.mp3', 'music/boss.mp3'
].map(path => new URL(path, scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(appFiles)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('kotato-quarry-app-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || request.headers.has('Range')) return;
  const entry = request.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === scope.pathname+'index.html');
  const asset = entry ? scope.href : url.href;
  if (!appFiles.includes(asset)) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok || response.status < 500) return response;
      return (await caches.match(asset, {cacheName})) ?? response;
    } catch {
      return (await caches.match(asset, {cacheName})) ?? Response.error();
    }
  })());
});
