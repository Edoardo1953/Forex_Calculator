const CACHE_NAME = 'forex-calculator-v2';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './assets/favicon.svg',
  './css/styles.css',
  './js/historical_data.js',
  './js/i18n.js',
  './js/state.js',
  './js/api.js',
  './js/stats.js',
  './js/ui_calculator.js',
  './js/ui_rates.js',
  './js/ui_history.js',
  './js/ui_charts.js',
  './js/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  if (
    url.hostname.includes('open.er-api.com') ||
    url.hostname.includes('frankfurter.dev') ||
    url.hostname.includes('twelvedata.com')
  ) {
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((resp) => {
            if (resp && resp.status === 200) {
              const copy = resp.clone();
              caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
            }
            return resp;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});
