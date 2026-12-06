// A dynamically generated imported script changes with each deployment.
importScripts("/sw-version.js");
const BUILD_VERSION = self.__SHAKH_BUILD_VERSION__ || "v10";
const CACHE_NAME = `shakh-pwa-${BUILD_VERSION}`;
const APP_ICON = "/icon-192";
const PRECACHE_URLS = [
  "/offline.html",
  "/manifest.webmanifest",
  "/icon-192",
  "/icon",
  "/apple-icon",
];

self.addEventListener("install", (event) => {
  // First install activates normally. Updates remain waiting until the user
  // accepts the in-app update prompt.
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SHAKH_SKIP_WAITING") {
    event.waitUntil(self.skipWaiting());
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith("shakh-") && key !== CACHE_NAME).map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for every navigation. Even private pages get the offline guide
  // when disconnected, but their HTML and session data are never cached.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch {
        return (await caches.match("/offline.html")) || Response.error();
      }
    })());
    return;
  }

  // Never intercept/cache API, authentication, private account, wallet, order or cart data.
  const privatePrefixes = [
    "/api/", "/auth/", "/rest/v1/", "/storage/v1/", "/functions/v1/",
    "/dashboard", "/cart", "/login", "/forgot-password", "/reset-password",
  ];
  if (privatePrefixes.some((prefix) => url.pathname === prefix.replace(/\/$/, "") || url.pathname.startsWith(prefix))) return;

  const isStaticAsset =
    url.pathname.startsWith("/_next/static/") ||
    /\.(?:avif|css|gif|ico|jpe?g|js|mjs|png|svg|webmanifest|webp|woff2?|ttf|otf)$/i.test(url.pathname);
  if (!isStaticAsset || url.pathname === "/sw.js") return;

  event.respondWith((async () => {
    const cached = await caches.match(request);
    try {
      const response = await fetch(request);
      const cacheControl = response.headers.get("Cache-Control") || "";
      if (response.ok && response.type === "basic" && !/\b(?:no-store|private)\b/i.test(cacheControl)) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      return cached || Response.error();
    }
  })());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; }
  catch { payload = { body: event.data ? event.data.text() : "" }; }
  const title = typeof payload.title === "string" && payload.title ? payload.title : "Shakh";
  const options = {
    body: typeof payload.body === "string" ? payload.body : "ئاگادارییەکی نوێت هەیە",
    icon: APP_ICON,
    badge: APP_ICON,
    tag: typeof payload.tag === "string" ? payload.tag :
      (typeof payload.notification_id === "string" ? "shakh-" + payload.notification_id : "shakh-notification"),
    renotify: true,
    data: {
      url: typeof payload.url === "string" ? payload.url : "/",
      notificationId: typeof payload.notification_id === "string" ? payload.notification_id : null,
    },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(typeof event.notification.data?.url === "string" ? event.notification.data.url : "/", self.location.origin);
  if (target.origin !== self.location.origin) target.href = self.location.origin + "/";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    for (const client of clients) {
      if (new URL(client.url).origin === self.location.origin && "focus" in client) {
        client.navigate(target.href);
        return client.focus();
      }
    }
    return self.clients.openWindow(target.href);
  }));
});
