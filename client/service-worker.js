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
