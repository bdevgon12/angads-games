// Angad's Games service worker: precache everything, serve cache-first, fully offline.
// CACHE_VERSION is stamped with the commit SHA by .github/workflows/deploy.yml on every push to main.
// Locally it stays 'dev'. Changing it makes the new worker reinstall and drop the old cache.
const CACHE_VERSION = 'dev';
const CACHE = 'angads-games-' + CACHE_VERSION;

// Every file the app needs. All paths are relative to this file, so it works under any sub-path
// (e.g. https://<user>.github.io/angads-games/). Add new games here too.
const FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon-180.png',
  './icon-512.png',
  './fonts/fonts.css',
  './fonts/nunito-latin.woff2',
  './fonts/nunito-latin-ext.woff2',
  './fonts/baloo2-latin.woff2',
  './fonts/baloo2-latin-ext.woff2',
  './lib/voice.js',
  './lib/kit.js',
  './lib/scroll.js',
  './models/puppy.glb',
  './models/husky.glb',
  './models/fox.glb',
  './models/horse.glb',
  './models/pony.glb',
  './models/cow.glb',
  './models/donkey.glb',
  './models/alpaca.glb',
  './models/deer.glb',
  './games/friend.html',
  './games/jungle.html',
  './games/playground.html',
  './games/park.html',
  './games/scratch.html',
  './games/whereis.html',
  './games/nose.html',
  './games/light.html',
  './games/splash.html',
  './games/peek.html',
];

self.addEventListener('install', e => {
  // cache: 'reload' bypasses the HTTP cache so a new version never precaches stale files.
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('angad') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))
  );
});
