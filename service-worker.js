/* ============================================================
   SASH AFRIQUE CRM — Service Worker
   Provides offline caching and background sync readiness
   ============================================================ */

const CACHE_NAME = 'sash-afrique-crm-v1.0.0';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/styles.css',
  '/app.js',
  '/manifest.json',
  '/assets/icons/icon-192.png',
  '/assets/icons/icon-512.png',
  'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700;900&family=Inter:wght@300;400;500;600;700&display=swap',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js'
];

/* ---------- INSTALL ---------- */
self.addEventListener('install', event => {
  console.log('[SA SW] Installing...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('[SA SW] Caching static assets');
        // Cache what we can; skip failures on external assets in dev
        return Promise.allSettled(
          STATIC_ASSETS.map(url => cache.add(url).catch(err => console.warn('[SA SW] Failed to cache:', url, err)))
        );
      })
      .then(() => self.skipWaiting())
  );
});

/* ---------- ACTIVATE ---------- */
self.addEventListener('activate', event => {
  console.log('[SA SW] Activating...');
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => { console.log('[SA SW] Deleting old cache:', key); return caches.delete(key); })
      )
    ).then(() => self.clients.claim())
  );
});

/* ---------- FETCH (Cache-first for static, network-first for API) ---------- */
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') return;

  // For Google Fonts and CDN resources — stale while revalidate
  if (url.hostname.includes('googleapis.com') || url.hostname.includes('jsdelivr.net') || url.hostname.includes('gstatic.com')) {
    event.respondWith(
      caches.open(CACHE_NAME).then(cache =>
        cache.match(request).then(cached => {
          const fetched = fetch(request).then(response => {
            if (response.ok) cache.put(request, response.clone());
            return response;
          }).catch(() => cached);
          return cached || fetched;
        })
      )
    );
    return;
  }

  // For our own app assets — cache-first
  if (url.hostname === self.location.hostname || url.protocol === 'chrome-extension:') {
    event.respondWith(
      caches.match(request).then(cached => {
        if (cached) return cached;
        return fetch(request).then(response => {
          if (!response || !response.ok) return response;
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
          return response;
        }).catch(() => {
          // Offline fallback for navigation
          if (request.mode === 'navigate') {
            return caches.match('/index.html');
          }
        });
      })
    );
  }
});

/* ---------- BACKGROUND SYNC (ready for future Google Sheets integration) ---------- */
self.addEventListener('sync', event => {
  if (event.tag === 'sync-to-sheets') {
    event.waitUntil(syncToGoogleSheets());
  }
});

async function syncToGoogleSheets() {
  // FUTURE: Implement Google Sheets API sync here
  // This will be triggered when the device comes back online
  console.log('[SA SW] Background sync triggered — Google Sheets integration pending');
}

/* ---------- PUSH NOTIFICATIONS (ready for follow-up reminders) ---------- */
self.addEventListener('push', event => {
  const data = event.data?.json() || { title: 'Sash Afrique CRM', body: 'You have pending follow-ups' };
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/assets/icons/icon-192.png',
      badge: '/assets/icons/icon-192.png',
      tag: 'sash-crm-notification',
      data: data.url || '/'
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    clients.openWindow(event.notification.data || '/')
  );
});
