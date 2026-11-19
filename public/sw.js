const VERSION = '2.1.1';
const BUILD = 'sha256:00cd8614c510a1642770e2410fa510fc879b5798f3d10097d0c5e3181ec968b9';
const CACHE = `amon-static-v${VERSION}`;
const INDEX = new URL('./index.html', self.location).href;

const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './css/products.css',
  './css/dashboard.css',
  './css/screens.css',
  './css/guides.css',
  './css/live.css',
  './js/app.js',
  './js/analytics.js',
  './js/bulk-import.js',
  './js/bulk.js',
  './js/calculators.js',
  './js/calculators-ui.js',
  './js/chart-utils.js',
  './js/charts.js',
  './js/daily-chart.js',
  './js/config.js',
  './js/csv.js',
  './js/demo.js',
  './js/dom.js',
  './js/eye.js',
  './js/format.js',
  './js/help.js',
  './js/i18n.js',
  './js/icons.js',
  './js/live/actions.js',
  './js/live/api.js',
  './js/live/controller.js',
  './js/live/dialogs.js',
  './js/live/format.js',
  './js/live/store.js',
  './js/live/ui.js',
  './js/live/views/connect.js',
  './js/live/views/login.js',
  './js/live/views/loss.js',
  './js/live/views/orders.js',
  './js/live/views/overview.js',
  './js/live/views/privacy.js',
  './js/live/views/products.js',
  './js/live/views/settings.js',
  './js/live/views/stock.js',
  './js/locales/en.js',
  './js/locales/glossary.en.js',
  './js/locales/glossary.tr.js',
  './js/locales/help.en.js',
  './js/locales/help.tr.js',
  './js/locales/tr.js',
  './js/numbers.js',
  './js/onboarding.js',
  './js/product-actions.js',
  './js/product-form.js',
  './js/product-insights.js',
  './js/profit.js',
  './js/sales.js',
  './js/shell.js',
  './js/sparkline.js',
  './js/storage.js',
  './js/ui.js',
  './js/views/dashboard.js',
  './js/views/glossary.js',
  './js/views/products.js',
  './js/views/report.js',
  './js/views/settings.js',
  './icons/apple-touch-icon.png',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith('amon-static-') && key !== CACHE)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(event.request);
        if (response.ok) {
          const cache = await caches.open(CACHE);
          await cache.put(INDEX, response.clone());
        }
        return response;
      } catch {
        const cached = await caches.match(INDEX, { ignoreSearch: true });
        return cached || new Response('Offline', { status: 503, statusText: 'Offline' });
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(event.request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const response = await fetch(event.request);
      if (response.ok) {
        const cache = await caches.open(CACHE);
        await cache.put(event.request, response.clone());
      }
      return response;
    } catch {
      return new Response('Offline', { status: 503, statusText: 'Offline' });
    }
  })());
});
