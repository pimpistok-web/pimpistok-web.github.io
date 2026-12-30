/* =========================================================
   해루질 올인원 — 위성 지도 (Leaflet · Esri World Imagery / OSM)
   ========================================================= */
(function () {
  "use strict";

  var D = window.HJ_DATA;
  var A = window.HJ_API;

  var ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
  var OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

  var map = null;
  var layers = { sat: null, osm: null };
  var spotLayer = null;
  var pickMarker = null;  // 마지막으로 찍은 '조회 지점' 핀 marker (하늘색)
  var meLayer = null;     // '내 위치' GPS 레이어 (빨간 펄스 마커 + 은은한 반경 링)
  var meAt = null;        // 마지막 GPS 좌표
  var pendingMe = null;   // 지도가 아직 없을 때 받아 둔 내 위치
  var selected = null;    // 현재 선택 스팟 marker
  var hover = null;
  var opts = null;
  var ready = false;
  var inited = false;     // init()이 불렸는지 (지도 객체 생성과 별개)
  var booted = false;     // 탭 버튼·위치 버튼 등 1회성 바인딩 완료
  var panelExpanded = false;   // false = peek(접힘) · true = 펼침
  var lastLeafletClick = 0;    // Leaflet이 직접 처리한 마지막 클릭 시각
  var focusTarget = null;      // 지도 탭에 열리면 확실히 보여 줄 '조회 지점' {lat, lon, zoom, title, sub}
  var revealTimers = [];       // 이전 지점의 늦은 reveal가 새 지점을 다시 옮기지 않게 모아 두고 취소
  var userDragged = false;     // 사용자가 지도를 직접 끌어 놓으면 탭을 다시 열기 전까지 중심을 되돌리지 않음

  function $(s, r) { return (r || document).querySelector(s); }
  function libReady() { return !!(window.L && window.L.map); }

  function libError(host) {
    if (!host || map) return;
    host.innerHTML = '<div class="status" style="padding:40px 16px">🗺 지도 라이브러리를 불러오지 못했습니다.<br>' +
      '인터넷 연결을 확인하거나 잠시 후 다시 시도해 주세요.</div>';
  }

  function init(options) {
    opts = options;
    inited = true;
    var host = $("#map");
    if (!host) return;
    bindPanelGestures();
    bindScrollAutoPeek();

    /* Leaflet이 아직 없으면(CDN 지연·오프라인) 로드되면 다시 시도합니다. */
    if (!libReady()) {
      document.addEventListener("hj:leaflet-ready", function () { ensure(); refresh(); });
      var tries = 0;
      var wait = setInterval(function () {
        tries++;
        if (libReady()) { clearInterval(wait); ensure(); refresh(); }
        else if (tries > 100) { clearInterval(wait); libError($("#map")); }
      }, 100);
      return;
    }

    ensure();
  }

  /* 지도 객체를 필요한 시점(탭이 보이는 순간)에 만듭니다. */
  function ensure() {
    if (!opts) return false;
    if (map) return true;
    var host = $("#map");
    if (!host) return false;
    if (!libReady()) return false;

    var r = host.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) return false;   // 숨겨진 탭 — refresh()가 다시 시도

    createMap(host, opts.state);
    return true;
  }

  function createMap(host, st) {
    host.innerHTML = "";
    map = L.map(host, {
      center: [st.spot.lat, st.spot.lon],
      zoom: 11,
      zoomControl: true,
      attributionControl: false,
      worldCopyJump: false,
      preferCanvas: true
    });

    layers.sat = L.tileLayer(ESRI, {
      maxZoom: 19,
      attribution: "Imagery © Esri, Maxar, Earthstar Geographics"
    });
    layers.osm = L.tileLayer(OSM, {
      maxZoom: 19,
      attribution: "© OpenStreetMap contributors"
    });
    (st.base === "osm" ? layers.osm : layers.sat).addTo(map);

    buildSpotLayer();
    applyMe();

    map.on("click", function (e) {
      pickPoint(e.latlng.lat, e.latlng.lng);
    });
    /* 지도를 드래그·확대하면 펼쳐 둔 패널을 자동으로 접어 지도를 가리지 않게 */
    map.on("dragstart zoomstart", function () {
      if (panelExpanded) setPanelExpanded(false);
    });
    map.on("dragstart", function () { userDragged = true; });

    $("#baseToggle") && Array.prototype.forEach.call($("#baseToggle").querySelectorAll("button"), function (b) {
      b.classList.toggle("is-active", b.dataset.base === st.base);
      b.onclick = function () {
        try { localStorage.setItem("hj.mapBase", JSON.stringify(b.dataset.base)); } catch (err) {}
        applyBase(b.dataset.base);
      };
    });

    ready = true;
    booted = true;
    bindTapFallback();
    bindControls();
    applyBase(pendingBase || st.base);
    setTimeout(function () { if (map) map.invalidateSize({ animate: false }); }, 60);
    setTimeout(function () {
      if (!map) return;
      map.invalidateSize({ animate: false });
      applyPendingView();
      applyPendingFocus();
      /* 지도가 열리며 크기를 잡은 뒤, 조회 지점 중심·핀·패널을 한 번 더 확인합니다.
         (예전에는 map.getCenter()를 그대로 다시 setView 해서, 어긋난 중심을 그대로 굳히는 일이 있었습니다) */
      ensureFocusShown();
      revealFocus(focusTarget && focusTarget.lat, focusTarget && focusTarget.lon);
    }, 320);
    setTimeout(function () {
      if (!map) return;
      map.invalidateSize({ animate: false });
      ensureFocusShown();
      revealFocus(focusTarget && focusTarget.lat, focusTarget && focusTarget.lon);
    }, 800);
  }

  /* 탭 클릭·터치가 Leaflet 기본 처리에서 빠져도 한 번 더 잡아 줍니다. */
  function bindTapFallback() {
    if (!map) return;
    var el = map.getContainer();
    map.on("click", function () { lastLeafletClick = Date.now(); });

    var down = null;
    el.addEventListener("pointerdown", function (ev) {
      down = { x: ev.clientX, y: ev.clientY, t: Date.now(), type: ev.pointerType };
    }, { passive: true });

    el.addEventListener("pointerup", function (ev) {
      var d = down; down = null;
      if (!d || d.type === "mouse") return;
      if (Date.now() - d.t > 900) return;                       // 길게 누르기 제외
      if (Math.abs(ev.clientX - d.x) > 12 || Math.abs(ev.clientY - d.y) > 12) return; // 드래그 제외
      /* 추천 포인트 원형 마커(SVG .leaflet-interactive)도 제외 — 안 하면 마커 클릭 직후
         탭 좌표로 pickPoint가 한 번 더 실행되어 이름·좌표가 어긋납니다. */
      if (ev.target && ev.target.closest && ev.target.closest(".leaflet-control, .leaflet-marker-icon, .leaflet-interactive, .leaflet-tooltip")) return;
      setTimeout(function () {
        if (!map) return;
        if (Date.now() - lastLeafletClick < 600) return;          // Leaflet이 이미 처리함
        var rect = el.getBoundingClientRect();
        var ll = map.containerPointToLatLng(L.point(ev.clientX - rect.left, ev.clientY - rect.top));
        pickPoint(ll.lat, ll.lng);
      }, 320);
    }, { passive: true });
  }

  /* 위성지도 ↔ 일반지도 */
  var pendingBase = null;
  function applyBase(base) {
    if (opts && opts.state) opts.state.base = base;
    if (!map) { pendingBase = base; return; }
    pendingBase = null;
    if (base === "osm") {
      if (map.hasLayer(layers.sat)) map.removeLayer(layers.sat);
      layers.osm.addTo(map);
    } else {
      if (map.hasLayer(layers.osm)) map.removeLayer(layers.osm);
      layers.sat.addTo(map);
    }
    var box = $("#baseToggle");
    if (box) Array.prototype.forEach.call(box.querySelectorAll("button"), function (x) {
      x.classList.toggle("is-active", x.dataset.base === base);
    });
  }

  function setBase(base) {
    if (base !== "osm") base = "sat";
    if (!ensure() || !map) { applyBase(base); return; }
    applyBase(base);
  }

  function bindControls() {
    var locBtn = $("#mapLocBtn");
    if (locBtn) locBtn.onclick = function () {
      /* 같은 흐름(내 위치 → 역지오코딩 → 해·지도 동기화)을 앱 쪽과 공유 */
      if (window.HJ && window.HJ.gps) { window.HJ.gps(); return; }
      if (!ensure()) { HJ.toast("지도를 여는 중입니다. 잠시 후 다시 눌러 주세요.", true); return; }
      if (!navigator.geolocation) { HJ.toast("위치를 쓸 수 없습니다.", true); return; }
      HJ.toast("현재 위치 확인 중…");
      navigator.geolocation.getCurrentPosition(function (pos) {
        setMe(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
        focus(pos.coords.latitude, pos.coords.longitude, "내 위치", { zoom: 15 });
      }, function () {
        HJ.toast("위치 권한이 거부되었습니다. 지도에서 원하는 위치를 눌러 주세요.", true);
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
    };

    var centerBtn = $("#mapCenterBtn");
    if (centerBtn) centerBtn.onclick = function () {
      if (!ensure()) { HJ.toast("지도를 여는 중입니다. 잠시 후 다시 눌러 주세요.", true); return; }
      var sp = opts.state.spot;
      if (!sp || !isFinite(sp.lat) || !isFinite(sp.lon)) return;
      /* 중심만 옮기면 핀·패널 이름이 사라지므로, 조회 지점 핀+하단 패널+주소까지 focus로 다시 표시 */
      focus(sp.lat, sp.lon, sp.name || "", { zoom: 14, sub: sp.area || "" });
    };
  }

  /* ---------------- markers ---------------- */
  function buildSpotLayer() {
    if (!map) return;
    if (spotLayer) map.removeLayer(spotLayer);
    spotLayer = L.layerGroup();

    /* 추천 포인트: 내 위치(빨강)·조회 지점(하늘 핀)과 겹치지 않는 차분한 연파랑/화이트 점 */
    D.SPOTS.forEach(function (s) {
      var c = L.circleMarker([s.lat, s.lon], {
        radius: 4.2,
        color: "#e2e8f0",
        weight: 1.3,
        opacity: 0.9,
        fillColor: "#93c5fd",
        fillOpacity: 0.55
      });
      c.bindTooltip(s.name + " · " + s.area, { direction: "top", opacity: 0.9 });
      c.on("click", function (ev) {
        L.DomEvent.stopPropagation(ev);
        lastLeafletClick = Date.now();
        var nearest = D.nearestSpot(s.lat, s.lon);
        flyTo(s.lat, s.lon, 14);
        pickPoint(s.lat, s.lon, s.name + " · " + s.area, nearest.km);
      });
      spotLayer.addLayer(c);
    });

    spotLayer.addTo(map);
  }

  function favIcon() {
    return L.divIcon({
      className: "pin-fav",
      html: '<div style="width:22px;height:22px;border-radius:50%;background:#f7c948;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.5)"></div>',
      iconSize: [22, 22],
      iconAnchor: [11, 11]
    });
  }

  /* 조회 지점 핀: 선명한 하늘색 물방울 핀(흰 테두리) — 내 위치(빨강 펄스)와 확실히 대비 */
  function pickedIcon() {
    return L.divIcon({
      className: "pin-pick",
      html: '<div class="pick-pin"><span class="pick-core"></span></div>',
      iconSize: [28, 32],
      iconAnchor: [14, 27]
    });
  }

  /* 내 위치 마커: 선명한 코랄 레드 원형 펄스(흰 테두리) + 은은한 반경 링 */
  function meIcon() {
    return L.divIcon({
      className: "pin-me",
      html: '<span class="me-pulse"></span><span class="me-dot"></span>',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    });
  }

  function applyMe() {
    if (!map || !pendingMe) return;
    var p = pendingMe;
    pendingMe = null;
    if (meLayer) map.removeLayer(meLayer);
    meLayer = L.layerGroup();
    /* GPS 정확도 반경 — 너무 작거나 크지 않게 보정해 은은한 반경 링으로 표시 */
    var acc = Number(p.accuracy) || 0;
    var ringMeters = Math.max(35, Math.min(acc || 50, 400));
    var ring = L.circle([p.lat, p.lon], {
      radius: ringMeters,
      color: "#ff4d4f",
      weight: 1.2,
      opacity: 0.6,
      fillColor: "#ef4444",
      fillOpacity: 0.12,
      interactive: false
    });
    var marker = L.marker([p.lat, p.lon], { icon: meIcon(), zIndexOffset: 550 });
    marker.bindTooltip("내 위치", { direction: "top", offset: [0, -14] });
    meLayer.addLayer(ring);
    meLayer.addLayer(marker);
    meLayer.addTo(map);
  }

  /* GPS로 확인한 내 위치를 지도에 표시(빨간 펄스 마커 + 반경 링) */
  function setMe(lat, lon, accuracy) {
    if (!isFinite(lat) || !isFinite(lon)) return;
    pendingMe = { lat: lat, lon: lon, accuracy: accuracy || 0 };
    meAt = { lat: lat, lon: lon };
    if (!ensure() || !map) return;
    applyMe();
  }

  function placeSelected(lat, lon, animate) {
    if (!map) return;
    if (selected) map.removeLayer(selected);
    selected = L.marker([lat, lon], { icon: favIcon(), zIndexOffset: 500 }).addTo(map);
    selected.bindTooltip("현재 지점", { direction: "top" });
    if (animate) flyTo(lat, lon, Math.max(map.getZoom(), 12));
  }

  var pickedAt = null;   /* 마지막으로 찍은 지점 좌표 — 같은 곳을 highlight()가 또 그리지 않도록 */
  var pickedSeq = 0;     /* 빠르게 여러 지점을 찍어도 늦게 온 주소·예보가 덮어쓰지 않게 */

  function clearRevealTimers() {
    for (var i = 0; i < revealTimers.length; i++) clearTimeout(revealTimers[i]);
    revealTimers = [];
  }

  function laterReveal(lat, lon, ms) {
    var id = setTimeout(function () {
      revealTimers = revealTimers.filter(function (x) { return x !== id; });
      revealFocus(lat, lon);
    }, ms);
    revealTimers.push(id);
  }

  function isMapVisible() {
    if (!map) return false;
    var host = map.getContainer();
    if (!host || !host.offsetParent) return false;   /* display:none 탭 */
    var size = map.getSize();
    return !!(size && size.x >= 40 && size.y >= 40);
  }

  /* 조회 지점을 보이는 지도 영역 한가운데에 놓고, 중심이 어긋났으면 제자리로 되돌립니다. */
  function revealFocus(lat, lon) {
    if (!map || !isMapVisible()) return;
    if (focusTarget && lat !== undefined && lat !== null &&
        Math.abs(focusTarget.lat - lat) < 1e-6 && Math.abs(focusTarget.lon - lon) < 1e-6) {
      ensureFocusShown();
    }
    revealPoint(lat, lon);
  }

  /* 지도 중심·확대가 마지막 조회 지점에서 벗어났으면(숨김 탭 리사이즈·애니메이션 경합 등) 제자리로 되돌립니다 */
  function ensureFocusShown() {
    if (!map || !focusTarget || userDragged) return;
    if (!isMapVisible()) return;
    var z = focusTarget.zoom || 14;
    var size = map.getSize();
    var pt = map.latLngToContainerPoint([focusTarget.lat, focusTarget.lon]);
    /* 조회 지점이 화면 밖으로 크게 밀렸거나(중심이 어긋남) 확대가 다르면 정확한 위치로 다시 맞춥니다 */
    if (map.getZoom() !== z || pt.x < 0 || pt.x > size.x || pt.y < 0 || pt.y > size.y) {
      map.setView([focusTarget.lat, focusTarget.lon], z, { animate: false });
    }
    /* 핀이 없거나 다른 지점을 가리키고 있으면 조회 지점 자리에 다시 그립니다 */
    if (!pickMarker || !pickedAt ||
        Math.abs(pickedAt.lat - focusTarget.lat) > 1e-6 || Math.abs(pickedAt.lon - focusTarget.lon) > 1e-6) {
      pickPoint(focusTarget.lat, focusTarget.lon, focusTarget.title || undefined, undefined, focusTarget.sub);
    }
  }

  function pickPoint(lat, lon, title, distKm, sub) {
    if (!ensure() || !map) return;
    var seq = ++pickedSeq;
    clearRevealTimers();
    if (pickMarker) map.removeLayer(pickMarker);
    pickedAt = { lat: lat, lon: lon };
    var coordTxt = lat.toFixed(5) + ", " + lon.toFixed(5);
    pickMarker = L.marker([lat, lon], { icon: pickedIcon(), zIndexOffset: 600 }).addTo(map);
    pickMarker.bindTooltip((title || "선택한 위치") + " · " + coordTxt, { direction: "top", offset: [0, -28] });

    var near = D.nearestSpot(lat, lon);
    var nearTxt = (near && isFinite(near.km))
      ? "가까운 지점 " + near.spot.name + " " + (near.km < 1 ? near.km.toFixed(2) : near.km.toFixed(1)) + "km"
      : "";

    /* 지점이 선택되면 안내문이 파란 핀을 가리지 않게 숨김 */
    var hint = $(".map-hint");
    if (hint) hint.hidden = true;

    /* 새 지점은 기본 접힘(peek) — 위성지도와 핀이 시원하게 보임 (넓은 화면은 펼침) */
    panelExpanded = window.innerWidth >= 700;

    /* 이 지점을 지도의 ‘조회 지점’으로 기억 — 탭을 다시 열거나 크기가 바뀌어도 같은 곳을 중심에 보여 줍니다 */
    var sameTarget = (focusTarget && Math.abs(focusTarget.lat - lat) < 1e-6 && Math.abs(focusTarget.lon - lon) < 1e-6);
    var keepZoom = sameTarget ? focusTarget.zoom : (map ? map.getZoom() : 14);
    focusTarget = { lat: lat, lon: lon, zoom: keepZoom || 14, title: title || "", sub: sub || "" };
    userDragged = false;

    var ctx = {
      lat: lat, lon: lon, coords: coordTxt, title: title || "",
      name: title || "선택한 위치", coordsLine: coordTxt, sub: sub || "",
      addr: "", addrPending: true,
      nearTxt: nearTxt, loading: true, model: null, error: ""
    };

    /* 응답 전에는 좌표부터 먼저 보여 주고, 역지오코딩이 오면 주소를 채웁니다 */
    showPanel(ctx);
    laterReveal(lat, lon, 30);
    laterReveal(lat, lon, 220);
    laterReveal(lat, lon, 600);   /* 지도가 열리며 크기를 잡은 뒤 한 번 더 */

    /* 역지오코딩: "부산광역시 해운대구 우1동 해운대해변로" 같은 실제 주소를 붙입니다 */
    A.reverseGeocode(lat, lon).then(function (r) {
      if (seq !== pickedSeq) return;
      ctx.addrPending = false;
      if (r && r.address) {
        ctx.addr = r.address;
        if (!ctx.title) {
          var nm = (r.name && r.area && r.name !== r.area) ? (r.area + " " + r.name) : (r.area || r.name || "");
          if (nm) ctx.name = nm;
        }
      } else if (!ctx.title) {
        /* 바다 한가운데 등 주소가 없는 해상 좌표 — "근처 해역 / 좌표" 유지 */
        ctx.name = "근처 해역";
        ctx.addr = "";
      }
      if (seq !== pickedSeq) return;
      showPanel(ctx, true);
      laterReveal(lat, lon, 30);
      laterReveal(lat, lon, 220);
    });

    A.load(lat, lon, opts.state.date).then(function (m) {
      if (seq !== pickedSeq) return;
      ctx.model = m;
      ctx.loading = false;
      showPanel(ctx, true);
      laterReveal(lat, lon, 30);
      laterReveal(lat, lon, 220);
      laterReveal(lat, lon, 600);
    }).catch(function () {
      if (seq !== pickedSeq) return;
      ctx.loading = false;
      ctx.error = "이 위치의 예보를 불러오지 못했습니다.";
      showPanel(ctx, true);
    });
  }

  /* 모바일 하단 패널에 가려지지 않도록 찍은 지점을 보이는 영역 한가운데로 이동 */
  function revealPoint(lat, lon) {
    if (!map || lat === undefined || lat === null || !isFinite(lat) || !isFinite(lon)) return;
    if (!isMapVisible()) return;                       /* 숨겨진 탭·크기 0인 동안에는 계산하지 않음 */
    if (userDragged) return;                           /* 사용자가 직접 끌어 본 경우에는 방해하지 않음 */
    var panel = $("#mapPanel");
    if (panel && (panel.hidden || panel.classList.contains("mp-scrolled"))) return;
    var size = map.getSize();
    var pt = map.latLngToContainerPoint([lat, lon]);
    var topPad = 58;                                   // 상단 안내·줌 버튼 높이
    var visibleBottom = size.y - 16;
    if (panel && window.innerWidth < 700) {
      /* 패널은 화면(뷰포트) 아래에 붙으므로 지도 컨테이너 기준으로 가려지지 않는 높이를 계산 */
      var contTop = map.getContainer().getBoundingClientRect().top;
      var strip = panel.getBoundingClientRect().top - contTop;
      if (strip > 120 && strip < size.y) visibleBottom = Math.min(visibleBottom, strip - 14);
      else if (strip <= 120) visibleBottom = Math.max(80, Math.round(size.y * 0.25));
    }
    var usable = Math.max(60, visibleBottom - topPad);
    var targetY = Math.round(topPad + usable * 0.5);   // 가려지지 않은 보이는 지도 한가운데
    var targetX = Math.round(size.x / 2);
    if (panel && window.innerWidth >= 700) {
      /* 넓은 화면: 패널이 오른쪽 아래(약 430px)를 덮으므로 그 왼쪽 보이는 영역의 가운데로 */
      targetX = Math.max(110, Math.round((size.x - 430) / 2));
    }
    var dx = Math.round(pt.x - targetX);
    var dy = Math.round(pt.y - targetY);
    /* 핀을 보이는 지도 영역의 한가운데(가로 중앙 · 패널 위 세로 중앙)로 옮깁니다.
       애니메이션 없이 즉시 이동해, 탭 전환·리사이즈·늦게 온 응답과 겹쳐 중심이 어긋나지 않게 합니다. */
    if (Math.abs(dx) >= 3 || Math.abs(dy) >= 3) {
      map.panBy([dx, dy], { animate: false });
    }
  }

  /* ---------------- panel (접기 peek ↔ 펼치기) ---------------- */
  function applyPanelMode() {
    var panel = $("#mapPanel");
    if (!panel) return;
    panel.classList.toggle("is-peek", !panelExpanded);
    panel.classList.toggle("is-open", panelExpanded);
    var tg = $("#mpToggle");
    if (tg) {
      tg.textContent = panelExpanded ? "▼" : "▲";
      tg.setAttribute("aria-label", panelExpanded ? "접기" : "펼치기");
      tg.setAttribute("title", panelExpanded ? "접기" : "펼치기");
      tg.setAttribute("aria-expanded", panelExpanded ? "true" : "false");
    }
  }

  function setPanelExpanded(v) {
    panelExpanded = !!v;
    applyPanelMode();
    var panel = $("#mapPanel");
    if (panel && !panel.hidden) {
      if (panelExpanded) panel.scrollTop = 0;
      else if (pickedAt && !panel.classList.contains("mp-scrolled")) {
        var p = pickedAt;
        laterReveal(p.lat, p.lon, 30);
      }
    }
  }

  function closePanel(fromPop) {
    var panel = $("#mapPanel");
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    panel.classList.remove("mp-scrolled");
    var hint = $(".map-hint");
    if (hint) hint.hidden = false;
    if (fromPop !== true && window.HJ && HJ.modalClosed) HJ.modalClosed("mapPanel");
  }

  /* .mp-grab 핸들 탭·드래그로 접기/펼치기 (한 번만 바인딩) */
  function bindPanelGestures() {
    var panel = $("#mapPanel");
    if (!panel || panel.__hjGestures) return;
    panel.__hjGestures = true;
    var drag = null;
    var lastPointerUp = 0;
    panel.addEventListener("pointerdown", function (e) {
      if (!e.target || !e.target.closest || !e.target.closest(".mp-grab")) return;
      drag = { y: e.clientY, x: e.clientX, moved: false };
      try { e.target.closest(".mp-grab").setPointerCapture(e.pointerId); } catch (err) { /* optional */ }
    });
    panel.addEventListener("pointermove", function (e) {
      if (!drag) return;
      if (Math.abs(e.clientY - drag.y) > 6) drag.moved = true;
    });
    panel.addEventListener("pointerup", function (e) {
      if (!drag) return;
      var dy = e.clientY - drag.y;
      var moved = drag.moved;
      drag = null;
      lastPointerUp = Date.now();
      if (moved) {
        if (dy < -18) setPanelExpanded(true);
        else if (dy > 18) setPanelExpanded(false);
      } else {
        setPanelExpanded(!panelExpanded);
      }
    });
    panel.addEventListener("pointercancel", function () { drag = null; });
    /* 포인터 이벤트가 없는 환경을 위한 클릭 폴백 */
    panel.addEventListener("click", function (e) {
      if (Date.now() - lastPointerUp < 500) return;
      if (e.target && e.target.closest && e.target.closest(".mp-grab")) {
        setPanelExpanded(!panelExpanded);
      }
    });
    panel.addEventListener("keydown", function (e) {
      if ((e.key === "Enter" || e.key === " ") && e.target && e.target.id === "mpGrab") {
        e.preventDefault();
        setPanelExpanded(!panelExpanded);
      }
    });
  }

  /* 지도 탭 아래 저장한 포인트로 스크롤해 지도가 거의 안 보이면 패널을 접어 치운다 */
  function bindScrollAutoPeek() {
    if (window.__hjMapScrollBound) return;
    window.__hjMapScrollBound = true;
    window.addEventListener("scroll", function () {
      if (!opts || !opts.state) return;
      var view = document.getElementById("view-map");
      if (!view || !view.classList.contains("is-active")) return;
      var panel = $("#mapPanel");
      if (!panel || panel.hidden) return;
      var host = (map && map.getContainer) ? map.getContainer() : document.getElementById("map");
      if (!host) return;
      var r = host.getBoundingClientRect();
      var vh = window.innerHeight || document.documentElement.clientHeight || 0;
      var visible = Math.min(r.bottom, vh) - Math.max(r.top, 0);
      var hidden = visible < r.height * 0.55;
      if (hidden) {
        if (panelExpanded) setPanelExpanded(false);
        panel.classList.add("mp-scrolled");
      } else if (panel.classList.contains("mp-scrolled")) {
        panel.classList.remove("mp-scrolled");
      }
    }, { passive: true });
  }

  function panelHeadHtml(ctx) {
    return '<div class="mp-grab" id="mpGrab" role="button" tabindex="0" aria-label="상세 패널 접기·펼치기"></div>' +
      '<div class="map-panel-head"><div class="mp-head-main">' +
      '<h3>📍 ' + HJ.esc(ctx.name) + "</h3>" +
      (ctx.addr ? '<div class="mp-addr">📮 ' + HJ.esc(ctx.addr) + "</div>" : "") +
      (ctx.sub ? '<div class="mp-sub" style="color:var(--cyan)">' + HJ.esc(ctx.sub) + "</div>" : "") +
      '<div class="mp-coord">' + HJ.esc(ctx.coordsLine || ctx.coords) + "</div>" +
      (ctx.nearTxt ? '<div class="mp-sub">' + HJ.esc(ctx.nearTxt) + "</div>" : "") +
      '</div><div class="mp-head-act">' +
      '<button class="icon-btn mp-toggle" type="button" id="mpToggle" aria-label="펼치기" title="펼치기">▲</button>' +
      '<button class="icon-btn" type="button" id="mpClose" aria-label="닫기">✕</button>' +
      "</div></div>";
  }

  function showPanel(ctx, keepScroll) {
    var panel = $("#mapPanel");
    if (!panel) return;
    var wasHidden = panel.hidden;
    panel.hidden = false;
    if (wasHidden) panel.classList.remove("mp-scrolled");

    var head = panelHeadHtml(ctx);

    if (ctx.loading) {
      panel.innerHTML = head +
        '<div class="mp-status status"><span class="spinner"></span> 이 위치의 수온·파고·바람·물때를 조회하는 중…</div>';
    } else if (ctx.error) {
      panel.innerHTML = head + '<div class="error-box">' + HJ.esc(ctx.error) + "</div>" +
        '<div class="mp-actions" style="margin-top:8px">' +
          '<button class="btn btn-primary btn-sm" id="mpOpenSea" type="button">🧭 이 위치의 해루질 정보 보기</button>' +
          '<button class="btn btn-ghost btn-sm" id="mpRetry" type="button">↻ 다시 조회</button>' +
        "</div>";
      var retry = $("#mpRetry");
      if (retry) retry.onclick = function () { pickPoint(ctx.lat, ctx.lon, ctx.title || undefined); };
    } else {
      var m = ctx.model;
      var s = m.summary;
      var fav = HJ.isFav(ctx.lat, ctx.lon);
      var windows = m.windows || [];
      var lows = (m.tide && m.tide.lows) || [];
      var highs = (m.tide && m.tide.highs) || [];

      function fnum(v, d) {
        return (v === null || v === undefined || !isFinite(v)) ? "-" : Number(v).toFixed(d);
      }

      /* 골든타임: 간조 전후 90분 — 가장 가까운 구간을 크게, 나머지는 작게 */
      var goldHtml = "";
      if (windows.length) {
        goldHtml = '<div class="mp-gold">' +
          '<span class="mp-gold-ico">' + (windows[0].isNight ? "🔦" : "🪣") + "</span>" +
          '<span class="mp-gold-txt"><b>골든타임 ' + windows[0].start + " ~ " + windows[0].end + "</b>" +
          "<i>간조 " + windows[0].lowTime + " (" + windows[0].lowCm + "cm)" +
          (windows.length > 1 ? " · 다음 " + windows[1].start + "~" + windows[1].end : "") + "</i></span>" +
          "</div>";
      }

      var lowHtml = '<div class="mp-tide-row"><span class="t-low">▼ 간조</span><span>' +
        (lows.length ? lows.slice(0, 3).map(function (e) { return e.hhmm + " <b>" + e.cm + "</b>cm"; }).join(" · ") : "정보 없음") +
        "</span></div>";
      var highHtml = '<div class="mp-tide-row"><span class="t-high">▲ 만조</span><span>' +
        (highs.length ? highs.slice(0, 3).map(function (e) { return e.hhmm + " <b>" + e.cm + "</b>cm"; }).join(" · ") : "정보 없음") +
        "</span></div>";

      panel.innerHTML = head +
        '<div class="mp-badges">' +
          '<span class="badge ' + m.safety.cls + '">' + HJ.esc(m.safety.label) + " " + m.safety.score + "점</span>" +
          (m.tideClass.label ? '<span class="badge tide">🌊 ' + HJ.esc(m.tideClass.label) +
            (m.tideClass.rangeCm ? " · " + m.tideClass.rangeCm + "cm" : "") + "</span>" : "") +
          '<span class="badge tide">' + HJ.esc(A.fmtDayLabel(m.date)) + "</span>" +
        "</div>" +
        goldHtml +
        '<div class="mp-body">' +
          '<div class="mp-metrics">' +
            mpMetric("기온", fnum(s.tmax, 0) + "°") +
            mpMetric("수온", fnum(s.sst, 1) + "°") +
            mpMetric("파고", fnum(s.waveMax, 1) + "m") +
            mpMetric("평균 풍속", fnum(s.windAvg, 1) + "m/s") +
            mpMetric("파주기", fnum(s.period, 0) + "s") +
            mpMetric("기압", fnum(s.press, 0)) +
          "</div>" +
          '<div class="mp-tide">' + lowHtml + highHtml +
            '<div class="mp-tide-row"><span class="t-wind">💨 바람</span><span>' +
              HJ.esc(A.windDirName(s.windDir)) + "풍 · 최대 " + fnum(s.windMax, 1) + "m/s" +
            "</span></div>" +
          "</div>" +
          '<div class="mp-actions">' +
            '<button class="btn btn-primary btn-sm mp-wide" id="mpOpenSea" type="button">🧭 이 위치의 해루질 정보 보기</button>' +
            '<button class="btn btn-ghost btn-sm btn-cctv" id="mpCctv" type="button">📹 인근 CCTV</button>' +
            '<button class="btn btn-ghost btn-sm" id="mpFav" type="button">' + (fav ? "★ 저장됨" : "☆ 즐겨찾기 저장") + "</button>" +
            '<button class="btn btn-ghost btn-sm" id="mpCatch" type="button">🐟 조과 기록</button>' +
          "</div>" +
        "</div>";
    }

    applyPanelMode();

    if (wasHidden) {
      panel.scrollTop = 0;
      if (window.HJ && HJ.modalOpened) HJ.modalOpened("mapPanel", closePanel);
    } else if (!keepScroll) panel.scrollTop = 0;

    var close = $("#mpClose");
    if (close) close.onclick = function () { closePanel(); };
    var tg = $("#mpToggle");
    if (tg) tg.onclick = function () { setPanelExpanded(!panelExpanded); };

    var openSea = $("#mpOpenSea");
    if (openSea) openSea.onclick = function () {
      HJ.setSpotFromPoint(ctx.lat, ctx.lon, ctx.title || (ctx.name !== "선택한 위치" ? ctx.name : undefined),
        ctx.sub ? ctx.sub + " · " + ctx.coords : ctx.coordsLine);
      HJ.setView("sea");
      HJ.toast("이 위치의 해루질 정보를 불러옵니다.");
    };

    var favBtn = $("#mpFav");
    if (favBtn) favBtn.onclick = function () {
      if (HJ.isFav(ctx.lat, ctx.lon)) {
        HJ.toast("이미 저장된 지점입니다.");
        return;
      }
      HJ.addFav({ name: ctx.name, area: ctx.nearTxt || ctx.coords, lat: ctx.lat, lon: ctx.lon, id: "" });
      HJ.toast("즐겨찾기에 저장했습니다.");
      pickPoint(ctx.lat, ctx.lon, ctx.title || undefined, 0);
    };

    var cctvBtn = $("#mpCctv");
    if (cctvBtn) cctvBtn.onclick = function () {
      if (window.HJ_CCTV) window.HJ_CCTV.openSheet({
        name: ctx.title || (ctx.name !== "선택한 위치" ? ctx.name : (opts.state.spot && opts.state.spot.name) || "선택한 위치"),
        area: ctx.title ? ctx.name : (opts.state.spot && opts.state.spot.area) || "",
        lat: ctx.lat,
        lon: ctx.lon
      });
    };

    var catchBtn = $("#mpCatch");
    if (catchBtn) catchBtn.onclick = function () {
      if (window.HJ_CATCH) {
        window.HJ_CATCH.openSheet({
          spot: ctx.name + " (" + ctx.coords + ")",
          date: opts.state.date,
          tide: ctx.model && ctx.model.tideClass ? ctx.model.tideClass.label : ""
        });
      }
    };
  }

  function mpMetric(label, value) {
    return '<div class="mp-metric"><span>' + label + "</span><b>" + value + "</b></div>";
  }

  /* ---------------- api ---------------- */
  var pendingView = null;   /* 지도가 아직 안 보일 때 받아 둔 위치 — 열리면 바로 이동 */
  var pendingFocus = null;  /* 지도가 아직 안 보일 때 받아 둔 검색 지점 — 열리면 핀과 하단 상세창까지 표시 */

  function flyTo(lat, lon, zoom) {
    pendingView = { lat: lat, lon: lon, zoom: zoom || 12 };
    pendingFocus = null;      /* 예전 검색에서 남은 핀·패널 예약은 지우고 중심만 옮김 */
    focusTarget = null;
    if (!ensure() || !map) return;      /* 숨겨져 있어도 위치는 기억해 두었다가 refresh()에서 적용 */
    applyPendingView();
  }

  /* 검색 결과(항구·해변·주소 등)로 지도 이동 + 핀 표시 + 하단 상세창까지 한 번에 */
  function focus(lat, lon, title, o) {
    o = o || {};
    var zoom = o.zoom || 14;
    focusTarget = { lat: lat, lon: lon, zoom: zoom, title: title || "", sub: o.sub || "" };
    userDragged = false;
    pendingView = { lat: lat, lon: lon, zoom: zoom };
    pendingFocus = { lat: lat, lon: lon, title: title || "", sub: o.sub || "", zoom: zoom };
    if (!ensure() || !map) return;      /* 숨겨져 있어도 열릴 때 refresh()가 적용 */
    applyPendingView();
    applyPendingFocus();
  }

  function applyPendingView() {
    if (!map || !pendingView) return;
    var p = pendingView;
    pendingView = null;
    /* 애니메이션 없이 즉시 이동 — 숨김 탭 리사이즈·연속 호출과 겹쳐 중심이 어긋나는 일을 막습니다 */
    map.setView([p.lat, p.lon], p.zoom, { animate: false });
  }

  function applyPendingFocus() {
    if (!map || !pendingFocus) return;
    var f = pendingFocus;
    pendingFocus = null;
    pickPoint(f.lat, f.lon, f.title || undefined, undefined, f.sub);
  }

  function highlight(lat, lon) {
    if (!ensure() || !map) return;
    /* 내 위치(GPS)와 같은 자리면 노란 '현재 지점' 원을 겹쳐 그리지 않음 — 빨간 펄스 마커만 보이게 */
    if (meAt && Math.abs(meAt.lat - lat) < 0.0006 && Math.abs(meAt.lon - lon) < 0.0006) {
      if (selected) { map.removeLayer(selected); selected = null; }
      return;
    }
    /* 검색 지점 핀이 이미 같은 자리에 있으면 노란 원을 겹쳐 그리지 않음 */
    if (pickedAt && Math.abs(pickedAt.lat - lat) < 0.0004 && Math.abs(pickedAt.lon - lon) < 0.0004) return;
    placeSelected(lat, lon, false);
  }

  /* 탭이 보이게 된 뒤 크기를 다시 계산합니다(숨김 상태에서 만들면 타일이 비어 보임).
     reassert=true(지도 탭을 막 열었을 때): 마지막 조회 지점의 핀·하단 패널(주소 포함)까지 확실히 다시 보여 줍니다. */
  function refresh(reassert) {
    var tries = 0;
    function tick() {
      tries++;
      if (ensure() && map) {
        map.invalidateSize({ animate: false });
        if (reassert === true && tries === 1 && !pendingFocus && opts && opts.state && opts.state.spot && isFinite(opts.state.spot.lat) && isFinite(opts.state.spot.lon)) {
          var sp = opts.state.spot;
          var z = (focusTarget && Math.abs(focusTarget.lat - sp.lat) < 1e-6 && Math.abs(focusTarget.lon - sp.lon) < 1e-6) ? (focusTarget.zoom || 14) : 14;
          focus(sp.lat, sp.lon, sp.name || "", { zoom: z, sub: sp.area || "" });
        }
        applyPendingView();
        applyPendingFocus();
        applyMe();
        if (tries >= 2) {
          ensureFocusShown();
          revealFocus(focusTarget && focusTarget.lat, focusTarget && focusTarget.lon);
        }
        if (tries < 3) setTimeout(tick, 160);
      } else if (tries < 20) {
        setTimeout(tick, 120);
      }
    }
    if (window.requestAnimationFrame) requestAnimationFrame(tick); else setTimeout(tick, 0);
  }

  /* 검증·디버깅용 현재 지도 중심 */
  function view() {
    if (!map) return null;
    var c = map.getCenter();
    var p = $("#mapPanel");
    return { lat: c.lat, lng: c.lng, zoom: map.getZoom(), pinned: !!pickMarker, me: !!meLayer,
      panelOpen: !p.hidden, panelMode: panelExpanded ? "open" : "peek",
      panelScrolled: p.classList.contains("mp-scrolled") };
  }

  function syncFavs() { /* 저장 지점은 패널/리스트에서 관리 — 지도 마커는 선택 지점만 표시 */ }

  /* 좌표 → 화면(뷰포트) 픽셀 위치 (검증·디버깅용) */
  function screenPoint(lat, lon) {
    if (!map) return null;
    var p = map.latLngToContainerPoint([lat, lon]);
    var r = map.getContainer().getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  }

  window.HJ_MAP = {
    init: init,
    ensure: ensure,
    setBase: setBase,
    flyTo: flyTo,
    focus: focus,
    setMe: setMe,
    meAt: function () { return meAt ? { lat: meAt.lat, lon: meAt.lon } : null; },
    highlight: highlight,
    refresh: refresh,
    syncFavs: syncFavs,
    pick: pickPoint,
    view: view,
    closePanel: closePanel,
    setPanelExpanded: setPanelExpanded,
    screenPoint: screenPoint
  };
})();
