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
  var picked = null;      // 마지막으로 찍은 지점 marker
  var selected = null;    // 현재 선택 스팟 marker
  var hover = null;
  var opts = null;
  var ready = false;
  var inited = false;     // init()이 불렸는지 (지도 객체 생성과 별개)
  var booted = false;     // 탭 버튼·위치 버튼 등 1회성 바인딩 완료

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

    map.on("click", function (e) {
      pickPoint(e.latlng.lat, e.latlng.lng);
    });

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
      applyPendingView(false);
      applyPendingFocus();
      /* 숨겨진 탭에서 만들어졌을 때 타일 격자가 어긋나 빈 화면이 남는 경우가 있어
         현재 중심을 한 번 다시 잡아 타일을 확실히 다시 그립니다. */
      map.setView(map.getCenter(), map.getZoom(), { animate: false });
    }, 320);
  }

  /* 탭 클릭·터치가 Leaflet 기본 처리에서 빠져도 한 번 더 잡아 줍니다. */
  function bindTapFallback() {
    if (!map) return;
    var el = map.getContainer();
    var lastLeafletClick = 0;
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
      if (ev.target && ev.target.closest && ev.target.closest(".leaflet-control, .leaflet-marker-icon, .leaflet-tooltip")) return;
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
        flyTo(pos.coords.latitude, pos.coords.longitude, 15);
        pickPoint(pos.coords.latitude, pos.coords.longitude);
      }, function () {
        HJ.toast("위치 권한이 거부되었습니다. 지도에서 원하는 위치를 눌러 주세요.", true);
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
    };

    var centerBtn = $("#mapCenterBtn");
    if (centerBtn) centerBtn.onclick = function () {
      if (!ensure()) { HJ.toast("지도를 여는 중입니다. 잠시 후 다시 눌러 주세요.", true); return; }
      var sp = opts.state.spot;
      flyTo(sp.lat, sp.lon, 13);
      pickPoint(sp.lat, sp.lon);
    };
  }

  /* ---------------- markers ---------------- */
  function buildSpotLayer() {
    if (!map) return;
    if (spotLayer) map.removeLayer(spotLayer);
    spotLayer = L.layerGroup();

    D.SPOTS.forEach(function (s) {
      var c = L.circleMarker([s.lat, s.lon], {
        radius: 4.5,
        color: "#22d3ee",
        weight: 1.4,
        fillColor: "#22d3ee",
        fillOpacity: 0.55
      });
      c.bindTooltip(s.name + " · " + s.area, { direction: "top", opacity: 0.9 });
      c.on("click", function (ev) {
        L.DomEvent.stopPropagation(ev);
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

  function pickedIcon() {
    return L.divIcon({
      className: "pin-pick",
      html: '<div style="position:relative;width:26px;height:34px">' +
        '<div style="position:absolute;left:3px;top:0;width:20px;height:20px;border-radius:50% 50% 50% 0;' +
        'transform:rotate(-45deg);background:#22d3ee;border:3px solid #04222f;box-shadow:0 3px 10px rgba(0,0,0,.5)"></div>' +
        "</div>",
      iconSize: [26, 34],
      iconAnchor: [13, 32]
    });
  }

  function placeSelected(lat, lon, animate) {
    if (!map) return;
    if (selected) map.removeLayer(selected);
    selected = L.marker([lat, lon], { icon: favIcon(), zIndexOffset: 500 }).addTo(map);
    selected.bindTooltip("현재 지점", { direction: "top" });
    if (animate) flyTo(lat, lon, Math.max(map.getZoom(), 12));
  }

  var pickedAt = null;   /* 마지막으로 찍은 지점 좌표 — 같은 곳을 highlight()가 또 그리지 않도록 */

  function pickPoint(lat, lon, title, distKm, sub) {
    if (!ensure() || !map) return;
    if (picked) map.removeLayer(picked);
    pickedAt = { lat: lat, lon: lon };
    var coordTxt = lat.toFixed(5) + ", " + lon.toFixed(5);
    picked = L.marker([lat, lon], { icon: pickedIcon(), zIndexOffset: 600 }).addTo(map);
    picked.bindTooltip((title || "선택한 위치") + " · " + coordTxt, { direction: "top", offset: [0, -28] });

    var near = D.nearestSpot(lat, lon);
    var nearTxt = (near && isFinite(near.km))
      ? "가까운 지점 " + near.spot.name + " " + (near.km < 1 ? near.km.toFixed(2) : near.km.toFixed(1)) + "km"
      : "";

    var ctx = {
      lat: lat, lon: lon, coords: coordTxt, title: title || "",
      name: title || "선택한 위치", coordsLine: coordTxt, sub: sub || "",
      nearTxt: nearTxt, loading: true, model: null, error: ""
    };

    showPanel(ctx);
    setTimeout(function () { revealPoint(lat, lon); }, 30);
    setTimeout(function () { revealPoint(lat, lon); }, 600);   /* 지도가 열리며 크기를 잡은 뒤 한 번 더 */

    /* 역지오코딩으로 "부산광역시 기장군" 같은 한국어 지명을 붙입니다 */
    A.reverseGeocode(lat, lon).then(function (r) {
      if (!r) return;
      if (!ctx.title) {
        if (r.area) ctx.name = r.area;
        else if (r.name) ctx.name = r.name;
        var extra = r.name && r.name !== ctx.name ? r.name : "";
        ctx.coordsLine = (extra ? extra + " · " : "") + coordTxt;
      }
      showPanel(ctx);
    });

    A.load(lat, lon, opts.state.date).then(function (m) {
      ctx.model = m;
      ctx.loading = false;
      showPanel(ctx);
      setTimeout(function () { revealPoint(lat, lon); }, 30);
      setTimeout(function () { revealPoint(lat, lon); }, 600);
    }).catch(function () {
      ctx.loading = false;
      ctx.error = "이 위치의 예보를 불러오지 못했습니다.";
      showPanel(ctx);
    });
  }

  /* 모바일 하단 패널에 가려지지 않도록 찍은 지점을 보이는 영역 가운데로 이동 */
  function revealPoint(lat, lon) {
    if (!map) return;
    var panel = $("#mapPanel");
    var size = map.getSize();
    var pt = map.latLngToContainerPoint([lat, lon]);
    var topPad = 56;                                   // 상단 안내·줌 버튼 높이
    var visibleBottom = size.y - 24;
    if (panel && !panel.hidden && window.innerWidth < 700) {
      /* 패널은 화면(뷰포트) 아래에 붙으므로 지도 컨테이너 기준으로 가려지지 않는 높이를 계산 */
      var contTop = map.getContainer().getBoundingClientRect().top;
      var strip = panel.getBoundingClientRect().top - contTop;
      visibleBottom = strip > 80 ? Math.min(visibleBottom, strip - 14) : Math.max(80, Math.round(size.y * 0.22));
    }
    var target = Math.max(topPad + 14, Math.min(visibleBottom - 46, visibleBottom * 0.55));
    if (pt.y > visibleBottom - 16 || pt.y < topPad) {
      map.panBy([0, Math.round(pt.y - target)], { animate: true });
    }
  }

  /* ---------------- panel ---------------- */
  function showPanel(ctx, keepScroll) {
    var panel = $("#mapPanel");
    if (!panel) return;
    var wasHidden = panel.hidden;
    panel.hidden = false;

    var head = '<div class="mp-grab" aria-hidden="true"></div>' +
      '<div class="map-panel-head"><div style="min-width:0">' +
      '<h3>📍 ' + HJ.esc(ctx.name) + "</h3>" +
      (ctx.sub ? '<div class="mp-sub" style="color:var(--cyan)">' + HJ.esc(ctx.sub) + "</div>" : "") +
      '<div class="mp-coord">' + HJ.esc(ctx.coordsLine || ctx.coords) + "</div>" +
      (ctx.nearTxt ? '<div class="mp-sub">' + HJ.esc(ctx.nearTxt) + "</div>" : "") +
      '</div><button class="icon-btn" type="button" id="mpClose" aria-label="닫기">✕</button></div>';

    if (ctx.loading) {
      panel.innerHTML = head + '<div class="status"><span class="spinner"></span> 이 위치의 수온·파고·바람·물때를 조회하는 중…</div>';
    } else if (ctx.error) {
      panel.innerHTML = head + '<div class="error-box">' + HJ.esc(ctx.error) + "</div>" +
        '<div class="mp-actions">' +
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

      /* 골든타임: 간조 전후 90분 — 가장 가까운 구간을 크게, 나머지는 작게 */
      var goldHtml = "";
      if (windows.length) {
        goldHtml = '<div class="mp-gold">' +
          '<span class="mp-gold-ico">' + (windows[0].isNight ? "🔦" : "🪣") + "</span>" +
          '<span class="mp-gold-txt"><b>골든타임 ' + windows[0].start + " ~ " + windows[0].end + "</b>" +
          '<i>간조 ' + windows[0].lowTime + " (" + windows[0].lowCm + "cm)" +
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
        '<div class="mp-metrics">' +
          mpMetric("기온", (s.tmax !== null ? Math.round(s.tmax) : "-") + "°") +
          mpMetric("수온", (s.sst !== null ? s.sst.toFixed(1) : "-") + "°") +
          mpMetric("파고", (s.waveMax !== null ? s.waveMax.toFixed(1) : "-") + "m") +
          mpMetric("풍속", (s.windAvg !== null ? s.windAvg.toFixed(1) : "-") + "m/s") +
          mpMetric("파주기", (s.period !== null ? s.period.toFixed(0) : "-") + "s") +
          mpMetric("기압", (s.press !== null ? Math.round(s.press) : "-")) +
        "</div>" +
        '<div class="mp-tide">' + lowHtml + highHtml +
          '<div class="mp-tide-row"><span class="t-wind">💨 바람</span><span>' +
            HJ.esc(A.windDirName(s.windDir)) + "풍 · 최대 " + (s.windMax !== null ? s.windMax.toFixed(1) : "-") + "m/s" +
          "</span></div>" +
        "</div>" +
        '<div class="mp-actions">' +
          '<button class="btn btn-primary btn-sm mp-wide" id="mpOpenSea" type="button">🧭 이 위치의 해루질 정보 보기</button>' +
          '<button class="btn btn-ghost btn-sm btn-cctv" id="mpCctv" type="button">📹 인근 CCTV</button>' +
          '<button class="btn btn-ghost btn-sm" id="mpFav" type="button">' + (fav ? "★ 저장됨" : "☆ 즐겨찾기 저장") + "</button>" +
          '<button class="btn btn-ghost btn-sm" id="mpCatch" type="button">🐟 조과 기록</button>' +
        "</div>";
    }

    if (wasHidden) panel.scrollTop = 0;
    else if (!keepScroll) panel.scrollTop = 0;

    var close = $("#mpClose");
    if (close) close.onclick = function () { panel.hidden = true; };

    var openSea = $("#mpOpenSea");
    if (openSea) openSea.onclick = function () {
      HJ.setSpotFromPoint(ctx.lat, ctx.lon, ctx.title || (ctx.name !== "선택한 위치" ? ctx.name : undefined),
        ctx.sub ? ctx.sub + " · " + ctx.coords : ctx.coordsLine);
      panel.hidden = true;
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
    if (!ensure() || !map) return;      /* 숨겨져 있어도 위치는 기억해 두었다가 refresh()에서 적용 */
    applyPendingView();
  }

  /* 검색 결과(항구·해변·주소 등)로 지도 이동 + 핀 표시 + 하단 상세창까지 한 번에 */
  function focus(lat, lon, title, o) {
    o = o || {};
    var zoom = o.zoom || 14;
    pendingView = { lat: lat, lon: lon, zoom: zoom };
    pendingFocus = { lat: lat, lon: lon, title: title || "", sub: o.sub || "", zoom: zoom };
    if (!ensure() || !map) return;      /* 숨겨져 있어도 열릴 때 refresh()가 적용 */
    applyPendingView();
    applyPendingFocus();
  }

  function applyPendingView(animate) {
    if (!map || !pendingView) return;
    var p = pendingView;
    pendingView = null;
    map.setView([p.lat, p.lon], p.zoom, { animate: animate !== false });
  }

  function applyPendingFocus() {
    if (!map || !pendingFocus) return;
    var f = pendingFocus;
    pendingFocus = null;
    pickPoint(f.lat, f.lon, f.title || undefined, undefined, f.sub);
  }

  function highlight(lat, lon) {
    if (!ensure() || !map) return;
    /* 검색 지점 핀이 이미 같은 자리에 있으면 노란 원을 겹쳐 그리지 않음 */
    if (pickedAt && Math.abs(pickedAt.lat - lat) < 0.0004 && Math.abs(pickedAt.lon - lon) < 0.0004) return;
    placeSelected(lat, lon, false);
  }

  /* 탭이 보이게 된 뒤 크기를 다시 계산합니다(숨김 상태에서 만들면 타일이 비어 보임). */
  function refresh() {
    var tries = 0;
    function tick() {
      tries++;
      if (ensure() && map) {
        map.invalidateSize({ animate: false });
        applyPendingView(false);
        applyPendingFocus();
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
    return { lat: c.lat, lng: c.lng, zoom: map.getZoom(), pinned: !!picked, panelOpen: !$("#mapPanel").hidden };
  }

  function syncFavs() { /* 저장 지점은 패널/리스트에서 관리 — 지도 마커는 선택 지점만 표시 */ }

  window.HJ_MAP = {
    init: init,
    ensure: ensure,
    setBase: setBase,
    flyTo: flyTo,
    focus: focus,
    highlight: highlight,
    refresh: refresh,
    syncFavs: syncFavs,
    pick: pickPoint,
    view: view
  };
})();
