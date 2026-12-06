const CACHE_NAME = 'progressa-shell-v1';
const SHELL_ASSETS = [
  './',
  'index.html',
  'login.html',
  'tasks.html',
  'calendar.html',
  'journal.html',
  'pet.html',
  'ai.html',
  'stats.html',
  'settings.html',
  'manifest.webmanifest',
  'css/General.css',
  'js/theme-init.js',
  'js/fetch.js',
  'js/auth-guard.js',
  'assets/progressa-logo.png',
  'assets/icon-192.png',
  'assets/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        SHELL_ASSETS.map((asset) => cache.add(new URL(asset, self.registration.scope)))
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('progressa-shell-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const fallback = await caches.match(new URL('index.html', self.registration.scope));
          if (fallback) return fallback;
        }
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      })
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title || 'Progressa';
  const options = {
    body: payload.body || 'You have a task reminder.',
    icon: new URL('assets/progressa-logo.png', self.registration.scope).href,
    badge: new URL('assets/progressa-logo.png', self.registration.scope).href,
    silent: false,
    requireInteraction: Boolean(payload.requireInteraction),
    ...(payload.tag ? { tag: payload.tag, renotify: true } : {}),
    data: payload.data || { url: 'tasks.html' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const relativeUrl = event.notification.data?.url || 'tasks.html';
  const targetUrl = new URL(relativeUrl, self.registration.scope).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const existingWindow = windows.find((windowClient) =>
        new URL(windowClient.url).origin === self.location.origin
      );
      if (existingWindow) {
        return existingWindow.navigate(targetUrl).then((client) =>
          (client || existingWindow).focus()
        );
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
