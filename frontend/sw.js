const CACHE_NAME = 'sg-mobile-fix-V29';

// Hanya aset awam. Jangan cache shell login, respons API atau data pengguna.
const urlsToCache = [
  '/css/styles.css?v=5',
  '/css/auth.css',
  '/js/auth-client.js',
  '/js/hook/main.js?v=6',
  '/css/promotions.css?v=1',
  '/js/hook/esm/features/promotions.js?v=1',
  '/js/hook/esm/features/notifications.js?v=2',
  '/js/services-ui.js?v=6',
  '/js/hook/esm/features/filter.js?v=5',
  '/js/hook/esm/features/testimonials.js?v=3',
  '/js/hook/esm/i18n/translations.js',
  '/manifest.json'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(urlsToCache);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter(name => name.startsWith('sg-mobile-fix-') && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Sesi mesti datang daripada pelayan supaya cookie/logout/expiry sentiasa dipatuhi.
  // Navigasi juga tidak dibalas daripada HTML lama yang mungkin mengandungi auth lama.
  if (url.pathname.startsWith('/api/') || request.mode === 'navigate') return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      const cacheControl = response.headers.get('Cache-Control') || '';
      if (response.ok && response.type === 'basic' && !cacheControl.includes('no-store')) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch (_) {
      return (await caches.match(request)) || Response.error();
    }
  })());
});
