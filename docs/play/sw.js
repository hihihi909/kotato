'use strict';

const cacheName = 'kotato-quarry-app-v10';
const scope = new URL('./', self.location.href);
const appFiles = [
  './', 'style.css?v=13', 'rooms.js?v=13', 'accounts.js?v=13', 'content.js?v=13', 'gear-art.js?v=13', 'game.js?v=13', 'install.js?v=13',
  'check.html', 'check.js?v=13',
  'manifest.webmanifest', 'quarry-floor.jpg', 'icons/icon-180.png',
  'icons/icon-192.png', 'icons/icon-512.png', 'music/battle.mp3', 'music/boss.mp3'
].map(path => new URL(path, scope).href);

self.addEventListener('install', event => {
  // Fetch the new home page instead of saving an old HTTP-cached copy
  // alongside fresh scripts. Only activate after the offline bundle is complete.
  const files = appFiles.map(url => new Request(url,{cache:'reload'}));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)).then(() => self.skipWaiting()));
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
      const response = entry ? await fetch(request,{cache:'no-store'}) : await fetch(request);
      if (response.ok || response.status < 500) return response;
      return (await caches.match(asset, {cacheName})) ?? response;
    } catch {
      return (await caches.match(asset, {cacheName})) ?? Response.error();
    }
  })());
});
