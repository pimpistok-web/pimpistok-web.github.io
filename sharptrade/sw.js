/* SharpTrade All-in-One — app shell cache
   ------------------------------------------------------------------
   2026-12-16 (v5)
   • 실시간 서버(Cloudflare Worker) 주소를 기본값으로 내장했습니다.
     이제 맨 처음 연 사람도 바로 실시간 시세·캔들·뉴스·공시가 뜹니다.
   ------------------------------------------------------------------
   2026-12-16 (v4)
   • 네트워크 우선(Network-First)으로 바꿨습니다. 이전 버전은 캐시 우선이라
     GitHub Pages에 app.js · krx_index.js를 새로 올려도 폰에서는 예전 파일이
     계속 열렸습니다. 이제 HTML · JS · CSS · JSON은 항상 네트워크를 먼저
     확인하고, 성공하면 캐시를 갱신합니다. 오프라인일 때만 캐시를 씁니다.
   • 새 버전 파일을 추가하면 CACHE 이름을 올려 주세요.
   ------------------------------------------------------------------ */
var CACHE = "sharptrade-allinone-v5";
var ASSETS = [
  "./",
  "./index.html",
  "./assets/app.css",
  "./assets/js/store.js",
  "./assets/js/charts.js",
  "./assets/js/krx_index.js",
  "./assets/js/market.js",
  "./assets/js/news.js",
  "./assets/js/disclosures.js",
  "./assets/js/candles.js",
  "./assets/js/app.js",
  "./manifest.json",
  "./assets/icons/favicon.svg",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* 개별 파일 실패가 전체 설치를 막지 않도록 하나씩 넣습니다. */
      return Promise.all(ASSETS.map(function (url) {
        return c.add(new Request(url, { cache: "reload" })).catch(function () { return null; });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil((async function () {
    var keys = await caches.keys();
    /* 예전 버전 캐시가 남아 있었다면 = 처음 설치가 아니라 '업데이트'입니다.
       이 경우 열려 있는 예전 페이지를 한 번 새로 열어 최신 파일로 바꿉니다.
       (v3까지는 캐시 우선이라 업데이트 후에도 예전 app.js가 계속 열렸습니다.) */
    var wasUpdate = keys.some(function (k) { return k !== CACHE; });
    await Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
    if (wasUpdate) {
      var clients = await self.clients.matchAll({ type: "window" });
      for (var i = 0; i < clients.length; i++) {
        try { clients[i].navigate(clients[i].url); } catch (err) { /* ignore */ }
      }
    }
  })());
});

self.addEventListener("message", function (e) {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});

function isCodeRequest(req, url) {
  var dest = req.destination;
  if (dest === "script" || dest === "style" || dest === "worker" || dest === "manifest") return true;
  return /\.(?:js|css|json|html?)$/i.test(url.pathname);
}

function networkFirst(req, isDoc) {
  return fetch(req, { cache: "no-cache" }).then(function (res) {
    if (res && res.ok && res.status === 200) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); });
    }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (hit) {
      if (hit) return hit;
      if (isDoc) return caches.match("./index.html");
      return new Response("/* offline */", { status: 504, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    });
  });
}

function cacheFirst(req) {
  return caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    });
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  /* 실시간 서버(Worker)·외부 RSS는 서비스 워커가 가로채지 않습니다. */
  if (url.origin !== location.origin) return;

  var isDoc = req.mode === "navigate" || req.destination === "document";
  if (isDoc || isCodeRequest(req, url)) {
    e.respondWith(networkFirst(req, isDoc));
    return;
  }
  e.respondWith(cacheFirst(req));
});
