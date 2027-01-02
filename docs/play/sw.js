// Settings connectivity refresh 2027-01-02
'use strict';

const version = 32;
const cacheName = 'kotato-quarry-app-v' + version;
const scope = new URL('./', self.location.href);
const absolute = path => new URL(path, scope).href;
const core = [
  './', 'style.css?v=32', 'rooms.js?v=32', 'accounts.js?v=32', 'content.js?v=32',
  'gear-art.js?v=32', 'game.js?v=32', 'install.js?v=32', 'check.html', 'check.js?v=32',
  'journey.css?v=32','shop15.css?v=32','friends15.css?v=32','journey.js?v=32','friends15.js?v=32','device.js?v=32',
  'world16.js?v=32','world16.css?v=32','combat16.js?v=32','combat16.css?v=32','online16.js?v=32','online16.css?v=32','prefs16.js?v=32','prefs16.css?v=32',
  'private17.js?v=32','private17.css?v=32',
  'bosspractice31.js?v=32','bosspractice31.css?v=32',
  'targets30.js?v=32','practice17.js?v=32','practice17.css?v=32',
  'visual17.js?v=32','visual17.css?v=32',
  'weekly17.js?v=32','weekly17.css?v=32',
  'access17.js?v=32','access17.css?v=32',
  'charts18.js?v=32','charts18.css?v=32',
  'replay18.js?v=32','replay18.css?v=32','transfer21.js?v=32',
  'forge25.css?v=32','forge25.js?v=32','chat25.css?v=32','chat25.js?v=32',
  'google24.css?v=32','google24.js?v=32','moderation24.css?v=32','moderation24.js?v=32',
  'manifest.webmanifest', 'quarry-floor.jpg', 'icons/icon-180.png',
  'icons/icon-192.png', 'icons/icon-512.png'
].map(absolute);
const music = ['music/battle.mp3','music/boss.mp3'].map(absolute);

// Cache.addAll commits the entire shell together. A failed upgrade leaves the
// existing worker and offline copy intact. Audio downloads separately.
async function cacheCore() {
  const cache = await caches.open(cacheName);
  await cache.addAll(core.map(url => new Request(url,{cache:'reload'})));
  // A captive portal or a CDN still serving the previous index can return a
  // successful HTTP status with HTML that doesn't use this version's scripts.
  if (!await currentShell()) throw new Error('Kotato update is not fully available yet.');
}

async function currentShell() {
  const entry = await caches.match(scope.href,{cacheName});
  return Boolean(entry && (await entry.text()).includes('game.js?v='+version+'"'));
}

self.addEventListener('install', event => {
  event.waitUntil(cacheCore().then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    for (const key of keys) {
      const previous = /^kotato-quarry-app-v(\d+)$/.exec(key);
      if (previous && Number(previous[1]) < version) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

async function inventory() {
  const cache = await caches.open(cacheName);
  const files = new Set((await cache.keys()).map(request => request.url));
  return {ready:core.every(url => files.has(url)) && await currentShell(), missing:music.filter(url => !files.has(url))};
}

let downloading;
async function repair(state) {
  if (!state.ready) await cacheCore();
  const cache = await caches.open(cacheName);
  await Promise.allSettled(state.missing.map(url => cache.add(new Request(url,{cache:'reload'}))));
}

self.addEventListener('message', event => {
  if (event.data?.type !== 'kotato-offline' || !event.source) return;
  const notify = (state,working) => event.source.postMessage({
    type:'kotato-offline',version,ready:state.ready,music:!state.missing.length,working
  });
  event.waitUntil((async () => {
    const state = await inventory();
    if (event.data.download && (!state.ready || state.missing.length)) {
      notify(state,true);
      if (!downloading) downloading = repair(state).finally(() => { downloading = null; });
      await downloading;
      notify(await inventory(),false);
    } else notify(state,false);
  })().catch(() => notify({ready:false,missing:music},false)));
});

// Safari asks for part of a track even on first playback. Serve that precise
// range out of the full cached track, never store a partial response.
async function audioRange(response,header) {
  const bytes = await response.arrayBuffer();
  const size = bytes.byteLength;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim());
  if (match && (match[1] || match[2])) {
    const first = match[1] ? Number(match[1]) : Math.max(0,size-Number(match[2]));
    const last = match[1] && match[2] ? Math.min(size-1,Number(match[2])) : size-1;
    if (first <= last) return new Response(bytes.slice(first,last+1),{status:206,headers:{
      'Content-Type':'audio/mpeg','Accept-Ranges':'bytes',
      'Content-Length':String(last-first+1),'Content-Range':`bytes ${first}-${last}/${size}`
    }});
  }
  return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
}

async function serve(request,asset,navigation) {
  const cached = await caches.match(asset,{cacheName}).catch(() => null);
  if (!cached) return fetch(request);
  if (music.includes(asset) && request.headers.has('range')) {
    return audioRange(cached,request.headers.get('range'));
  }
  if (!navigation || self.navigator?.onLine === false) return cached;
  // Check for fresh HTML while online. A dead or captive network must not
  // stall Home Screen startup indefinitely.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(),2500);
  try {
    const response = await fetch(request,{cache:'no-store',signal:controller.signal});
    return response.ok && !response.redirected ? response : cached;
  } catch { return cached; }
  finally { clearTimeout(timeout); }
}

self.addEventListener('fetch', event => {
  const {request} = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin) return;
  // Only public game assets belong in the offline cache. Account and room
  // traffic and the connection check's uncached manifest probe pass through.
  const navigation = request.mode === 'navigate';
  const path = url.pathname;
  let asset = url.href;
  if (navigation && (path === scope.pathname || path === scope.pathname+'index.html')) asset = scope.href;
  if (navigation && path === scope.pathname+'check.html') asset = absolute('check.html');
  if (!core.includes(asset) && !music.includes(asset)) return;
  event.respondWith(serve(request,asset,navigation));
});
