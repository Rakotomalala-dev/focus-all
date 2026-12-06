/* global self, caches, fetch, URL, Response */
// Service worker de la PWA Focus : coquille hors ligne + notifications.
// Seules les navigations sont mises en cache : les réponses de l'API ne sont
// jamais servies périmées (l'application gère elle-même son miroir SQLite).

const SHELL_CACHE = "focus-shell-v1";
const SHELL_URL = "/";

self.addEventListener("install", () => {
  // Le nouveau worker prend la main sans attendre la fermeture des onglets.
  void self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((name) => name !== SHELL_CACHE).map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") {
    return;
  }

  const url = new URL(request.url);
  // L'API et les exports restent réseau uniquement : jamais de cache.
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) {
    return;
  }

  event.respondWith(
    (async () => {
      try {
        const response = await fetch(request);
        const cache = await caches.open(SHELL_CACHE);
        await cache.put(SHELL_URL, response.clone());
        return response;
      } catch {
        const cached = await caches.match(SHELL_URL);
        return cached ?? Response.error();
      }
    })(),
  );
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data === null ? {} : event.data.json();
  } catch {
    payload = {};
  }
  const title = typeof payload.title === "string" ? payload.title : "Focus";
  const body = typeof payload.body === "string" ? payload.body : "";
  event.waitUntil(self.registration.showNotification(title, { body, data: payload }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if ("focus" in client) {
          await client.focus();
          return;
        }
      }
      await self.clients.openWindow("/");
    })(),
  );
});
