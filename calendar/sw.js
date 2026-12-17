/* Seasonal Calendar — Service Worker (v4, network-first)
   Always tries the network first so updates show up immediately; falls back to cache offline. */
var CACHE = "season-calendar-v4.0";
var ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/app.css",
  "./assets/js/data.js",
  "./assets/js/holidays.js",
  "./assets/js/photo-store.js",
  "./assets/js/wallpaper.js",
  "./assets/js/app.js",
  "./assets/icons/favicon.svg",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/photos/credits.json",
  "./assets/photos/month_01.jpg",
  "./assets/photos/month_02.jpg",
  "./assets/photos/month_03.jpg",
  "./assets/photos/month_04.jpg",
  "./assets/photos/month_05.jpg",
  "./assets/photos/month_06.jpg",
  "./assets/photos/month_07.jpg",
  "./assets/photos/month_08.jpg",
  "./assets/photos/month_09.jpg",
  "./assets/photos/month_10.jpg",
  "./assets/photos/month_11.jpg",
  "./assets/photos/month_12.jpg"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(ASSETS.map(function (url) {
        return c.add(new Request(url, { cache: "reload" })).catch(function () { return null; });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil((async function () {
    var keys = await caches.keys();
    await Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(function (resp) {
      if (resp && resp.ok) {
        var copy = resp.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy).catch(function () {}); });
      }
      return resp;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        if (req.mode === "navigate") return caches.match("./index.html");
        return new Response("offline", { status: 503, statusText: "offline" });
      });
    })
  );
});

self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  e.waitUntil((async function () {
    var all = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (var i = 0; i < all.length; i++) {
      if ("focus" in all[i]) return all[i].focus();
    }
    return clients.openWindow("./");
  })());
});
