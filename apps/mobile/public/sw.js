/* global self */
// Service worker minimal des notifications Focus (RF-50/RF-51).
// Il n'intercepte aucune requête : les données restent gérées par l'application.
// `push` est prêt pour un futur Web Push ; les rappels locaux passent par
// `registration.showNotification` côté page.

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
