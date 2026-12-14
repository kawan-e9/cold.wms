const CACHE_NAME = 'cold-wms-v21-0';
const ASSETS = ['./','./index.html','./style.css','./app.js','./scanner.js','./sky.js','./manifest.json','./sw.js','./icon-192.png','./icon-512.png','./favicon.ico','./tailwind-helpers.css'];
self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(CACHE_NAME).then(function (cache) {
    return Promise.all(ASSETS.map(function (a) { return cache.add(a).catch(function () {}); }))
      .then(function () { return cache.add('https://cdn.tailwindcss.com').catch(function () {}); });
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  var url = new URL(event.request.url);
  var cacheable = (url.origin === self.location.origin || url.hostname === 'cdn.tailwindcss.com');
  event.respondWith(fetch(event.request).then(function (response) {
    if (cacheable && response.ok) {
      var copy = response.clone();
      caches.open(CACHE_NAME).then(function (cache) { cache.put(event.request, copy).catch(function () {}); });
    }
    return response;
  }).catch(function () { return caches.match(event.request); }));
});
