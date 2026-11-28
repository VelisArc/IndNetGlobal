/**
 * IndNetGlobal Service Worker - Enterprise Grade PWA
 * Provides offline support, background sync, push notifications, and intelligent caching
 */

const STATIC_CACHE = 'indnetglobal-static-v3';

const STATIC_ASSETS = [
  '/',
  '/login',
  '/register',
  '/manifest.json',
  '/offline.html',
];

const MAX_CACHE_SIZE = 100;
const MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days

// Install event - cache static assets
self.addEventListener('install', (event) => {
  console.log('[SW] Installing service worker...');
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => {
        console.log('[SW] Caching static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => self.skipWaiting())
      .catch((err) => console.error('[SW] Install failed:', err))
  );
});

// Activate event - clean old caches
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating service worker...');
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name.startsWith('indnetglobal-') && name !== STATIC_CACHE)
            .map((name) => {
              console.log('[SW] Deleting old cache:', name);
              return caches.delete(name);
            })
        );
      })
      .then(() => self.clients.claim())
  );
});

// Fetch event - implement caching strategies
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Let writes reach the API directly. Retrying mutations later can duplicate
  // payments, orders, or other non-idempotent business actions.
  if (request.method !== 'GET') return;

  // Skip chrome-extension, blob, data URLs
  if (!url.protocol.startsWith('http')) return;

  // Never persist API responses: they may contain tenant-private data and
  // Cache Storage does not partition entries by the Authorization header.
  if (isApiRequest(url)) {
    event.respondWith(fetch(request).catch(() => getOfflineFallback(request)));
    return;
  }

  // Cache only the public shell and static assets, never workspace pages.
  if (STATIC_ASSETS.includes(url.pathname) || isStaticAsset(url.pathname)) {
    event.respondWith(cacheFirstStrategy(request, STATIC_CACHE));
    return;
  }

  event.respondWith(fetch(request).catch(() => getOfflineFallback(request)));
});

// Background Sync only runs the safe, local cache maintenance task.
self.addEventListener('sync', (event) => {
  if (event.tag === 'background-sync-cache-cleanup') event.waitUntil(cleanupAllCaches());
});

// Push notifications
self.addEventListener('push', (event) => {
  if (!event.data) return;

  const data = event.data.json();
  const options = {
    body: data.body || 'New notification from IndNetGlobal',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/badge-72x72.png',
    vibrate: [200, 100, 200],
    data: data.data || {},
    actions: data.actions || [
      { action: 'view', title: 'View' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
    requireInteraction: data.priority === 'high',
    tag: data.tag || 'indnetglobal-notification',
    renotify: true,
  };

  event.waitUntil(
    self.registration.showNotification(data.title || 'IndNetGlobal', options)
  );
});

// Notification click handling
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'view' || !event.action) {
    const url = event.notification.data?.url || '/workspace';
    event.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true })
        .then((clientList) => {
          for (const client of clientList) {
            if (client.url === url && 'focus' in client) {
              return client.focus();
            }
          }
          return clients.openWindow(url);
        })
    );
  }
});

// Message handling from main thread
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data?.type === 'CLEAR_CACHE') {
    clearAllCaches().then(() => event.ports[0]?.postMessage({ success: true }));
  }
  if (event.data?.type === 'CACHE_URLS') {
    cacheUrls(event.data.urls).then(() => event.ports[0]?.postMessage({ success: true }));
  }
  if (event.data?.type === 'GET_CACHE_STATUS') {
    getCacheStatus().then((status) => event.ports[0]?.postMessage(status));
  }
});

// ===== STRATEGY IMPLEMENTATIONS =====

async function cacheFirstStrategy(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  if (cached) {
    return cached;
  }

  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    return getOfflineFallback(request);
  }
}

// ===== CACHE MANAGEMENT =====

async function cleanupCache(cache, maxSize) {
  const keys = await cache.keys();
  if (keys.length > maxSize) {
    // Delete oldest entries
    const toDelete = keys.slice(0, keys.length - maxSize);
    await Promise.all(toDelete.map((key) => cache.delete(key)));
  }
}

async function clearAllCaches() {
  const cacheNames = await caches.keys();
  await Promise.all(cacheNames.filter((name) => name.startsWith('indnetglobal-')).map((name) => caches.delete(name)));
}

async function cacheUrls(urls) {
  if (!Array.isArray(urls)) throw new TypeError('Cache URLs must be an array');
  const allowedUrls = urls
    .map((value) => new URL(value, self.location.origin))
    .filter((url) => url.origin === self.location.origin && (STATIC_ASSETS.includes(url.pathname) || isStaticAsset(url.pathname)))
    .map((url) => url.href);
  const cache = await caches.open(STATIC_CACHE);
  await cache.addAll(allowedUrls);
}

async function getCacheStatus() {
  const cacheNames = await caches.keys();
  const status = {};

  for (const name of cacheNames.filter((cacheName) => cacheName.startsWith('indnetglobal-'))) {
    const cache = await caches.open(name);
    const keys = await cache.keys();
    status[name] = { count: keys.length, urls: keys.map((k) => k.url) };
  }

  return status;
}

function isStaticAsset(pathname) {
  return (
    pathname.startsWith('/_next/static/') ||
    pathname.startsWith('/static/') ||
    pathname.startsWith('/icons/')
  );
}

function isApiRequest(url) {
  return url.pathname.startsWith('/api/') || /(^|\.)api\./i.test(url.hostname);
}

function getOfflineFallback(request) {
  const url = new URL(request.url);

  // For navigation requests, return offline page
  if (request.mode === 'navigate') {
    return caches.match('/offline.html');
  }

  // For API requests, return cached data or error
  if (isApiRequest(url)) {
    return new Response(JSON.stringify({
      error: 'Offline',
      message: 'No cached data available',
      offline: true
    }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response('Offline', { status: 503 });
}

// Periodic background sync (if supported)
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'periodic-cache-cleanup') {
    event.waitUntil(cleanupAllCaches());
  }
});

async function cleanupAllCaches() {
  const cacheNames = await caches.keys();
  for (const name of cacheNames.filter((cacheName) => cacheName.startsWith('indnetglobal-'))) {
    const cache = await caches.open(name);
    await cleanupCache(cache, MAX_CACHE_SIZE);
  }
}

console.log('[SW] Service worker loaded successfully');
