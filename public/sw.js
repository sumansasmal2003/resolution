self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: "Daymark Reminder", body: event.data.text() };
  }

  const title = data.title || "Daymark Reminder";
  const options = {
    body: data.body || "Time to check in on your resolution.",
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    tag: data.tag || "daymark-reminder",
    renotify: true,
    vibrate: [150, 75, 150],
    data: {
      url: data.url || "/",
      checkinUrl: data.checkinUrl || null,
      snoozeUrl: data.snoozeUrl || null,
    },
    actions: data.actions || [],
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const payload = event.notification.data || {};

  // Handle background action buttons ("checkin" or "snooze")
  if (event.action === "checkin" && payload.checkinUrl) {
    event.waitUntil(
      fetch(payload.checkinUrl)
        .then(() =>
          self.registration.showNotification("Day Marked Complete", {
            body: "Checked in! Reminders paused until tomorrow.",
            icon: "/icon-192.png",
            tag: "daymark-confirm",
          })
        )
        .catch(() => self.clients.openWindow(payload.url || "/"))
    );
    return;
  }

  if (event.action === "snooze" && payload.snoozeUrl) {
    event.waitUntil(
      fetch(payload.snoozeUrl)
        .then(() =>
          self.registration.showNotification("Reminders Snoozed", {
            body: "Paused for 2 hours so you can focus.",
            icon: "/icon-192.png",
            tag: "daymark-confirm",
          })
        )
        .catch(() => self.clients.openWindow(payload.url || "/"))
    );
    return;
  }

  // Default click: focus existing tab or open dashboard
  const targetUrl = payload.url || "/";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            return client.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});
