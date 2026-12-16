/* 해루질 올인원 — 오프라인 앱 셸 캐시
   새 버전을 배포하면 CACHE 이름을 올려 주세요. */
const CACHE = "haerujil-v1.0.0";
const CORE = [
  "./",
  "./index.html",
  "./privacy.html",
  "./manifest.json",
  "./assets/style.css",
  "./assets/data.js",
  "./assets/api.js",
  "./assets/map.js",
  "./assets/app.js",
  "./assets/catchlog.js",
  "./assets/timer.js",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/favicon.svg"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  /* 외부 API·타일은 네트워크 우선, 실패하면 캐시 */
  if (url.origin !== location.origin) return;

  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => hit || caches.match("./index.html"));
      return hit || net;
    })
  );
});
