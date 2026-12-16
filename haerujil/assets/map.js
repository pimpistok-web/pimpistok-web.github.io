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

  function $(s, r) { return (r || document).querySelector(s); }

  function init(options) {
    opts = options;
    var host = $("#map");
    if (!host) return;

    if (!window.L) {
      host.innerHTML = '<div class="status" style="padding:40px 16px">🗺 지도 라이브러리를 불러오지 못했습니다.<br>' +
        '인터넷 연결을 확인하거나 잠시 후 다시 시도해 주세요.<br><span class="small">Leaflet CDN (unpkg / jsDelivr)</span></div>';
      return;
    }

    var st = options.state;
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
    placeSelected(st.spot.lat, st.spot.lon, false);

    map.on("click", function (e) {
      pickPoint(e.latlng.lat, e.latlng.lng);
    });

    $("#baseToggle") && Array.prototype.forEach.call($("#baseToggle").querySelectorAll("button"), function (b) {
      b.classList.toggle("is-active", b.dataset.base === st.base);
      b.onclick = function () {
        st.base = b.dataset.base;
        try { localStorage.setItem("hj.mapBase", JSON.stringify(st.base)); } catch (err) {}
        Array.prototype.forEach.call($("#baseToggle").querySelectorAll("button"), function (x) {
          x.classList.toggle("is-active", x === b);
        });
        if (st.base === "osm") {
          if (map.hasLayer(layers.sat)) map.removeLayer(layers.sat);
          layers.osm.addTo(map);
        } else {
          if (map.hasLayer(layers.osm)) map.removeLayer(layers.osm);
          layers.sat.addTo(map);
        }
      };
    });

    var locBtn = $("#mapLocBtn");
    if (locBtn) locBtn.onclick = function () {
      if (!navigator.geolocation) { HJ.toast("위치를 쓸 수 없습니다.", true); return; }
      HJ.toast("현재 위치 확인 중…");
      navigator.geolocation.getCurrentPosition(function (pos) {
        flyTo(pos.coords.latitude, pos.coords.longitude, 13);
        pickPoint(pos.coords.latitude, pos.coords.longitude);
      }, function () {
        HJ.toast("위치 권한이 거부되었습니다.", true);
      }, { enableHighAccuracy: false, timeout: 8000 });
    };

    var centerBtn = $("#mapCenterBtn");
    if (centerBtn) centerBtn.onclick = function () {
      flyTo(st.spot.lat, st.spot.lon, 13);
      pickPoint(st.spot.lat, st.spot.lon);
    };

    ready = true;
    setTimeout(function () { map.invalidateSize(); }, 80);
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

  function pickPoint(lat, lon, title, distKm) {
    if (!map) return;
    if (picked) map.removeLayer(picked);
    picked = L.marker([lat, lon], { icon: pickedIcon(), zIndexOffset: 600 }).addTo(map);
    placeSelected(lat, lon, false);

    var near = D.nearestSpot(lat, lon);
    var name = title || (near.km < 3 ? near.spot.name : "지도 지점");
    var sub = (near.km < 3 ? near.spot.area : near.spot.name + " " + near.km.toFixed(1) + "km") +
      " · " + lat.toFixed(4) + ", " + lon.toFixed(4);

    showPanel({ loading: true, lat: lat, lon: lon, name: name, sub: sub });

    A.load(lat, lon, opts.state.date).then(function (m) {
      showPanel({ model: m, lat: lat, lon: lon, name: name, sub: sub });
    }).catch(function () {
      showPanel({ error: "이 지점의 예보를 불러오지 못했습니다.", lat: lat, lon: lon, name: name, sub: sub });
    });
  }

  /* ---------------- panel ---------------- */
  function showPanel(ctx) {
    var panel = $("#mapPanel");
    if (!panel) return;
    panel.hidden = false;

    var head = '<div class="map-panel-head"><div style="min-width:0">' +
      '<h3>📍 ' + HJ.esc(ctx.name) + "</h3>" +
      '<div class="mp-sub">' + HJ.esc(ctx.sub) + "</div></div>" +
      '<button class="icon-btn" type="button" id="mpClose" aria-label="닫기">✕</button></div>';

    if (ctx.loading) {
      panel.innerHTML = head + '<div class="status"><span class="spinner"></span> 이 지점의 바다 날씨를 조회하는 중…</div>';
    } else if (ctx.error) {
      panel.innerHTML = head + '<div class="error-box">' + HJ.esc(ctx.error) + "</div>";
    } else {
      var m = ctx.model;
      var s = m.summary;
      var fav = HJ.isFav(ctx.lat, ctx.lon);
      var nextLow = m.tide && m.tide.lows.length ? m.tide.lows[0] : null;
      var nextHigh = m.tide && m.tide.highs.length ? m.tide.highs[0] : null;

      panel.innerHTML = head +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">' +
          '<span class="badge ' + m.safety.cls + '">' + HJ.esc(m.safety.label) + " " + m.safety.score + "점</span>" +
          (m.tideClass.label ? '<span class="badge tide">' + HJ.esc(m.tideClass.label) +
            (m.tideClass.rangeCm ? " · " + m.tideClass.rangeCm + "cm" : "") + "</span>" : "") +
          '<span class="badge tide">' + HJ.esc(A.fmtDayLabel(m.date)) + "</span>" +
        "</div>" +
        '<div class="mp-metrics">' +
          mpMetric("기온", (s.tmax !== null ? Math.round(s.tmax) : "-") + "°") +
          mpMetric("수온", (s.sst !== null ? s.sst.toFixed(1) : "-") + "°") +
          mpMetric("파고", (s.waveMax !== null ? s.waveMax.toFixed(1) : "-") + "m") +
          mpMetric("풍속", (s.windAvg !== null ? s.windAvg.toFixed(1) : "-") + "m/s") +
          mpMetric("파주기", (s.period !== null ? s.period.toFixed(0) : "-") + "s") +
          mpMetric("기압", (s.press !== null ? Math.round(s.press) : "-")) +
        "</div>" +
        '<div class="mp-sub" style="margin-bottom:10px">' +
          "바람 " + HJ.esc(A.windDirName(s.windDir)) + "풍 · 최대 " + (s.windMax !== null ? s.windMax.toFixed(1) : "-") + "m/s · " +
          "간조 " + (nextLow ? nextLow.hhmm + " (" + nextLow.cm + "cm)" : "-") + " · " +
          "만조 " + (nextHigh ? nextHigh.hhmm : "-") +
        "</div>" +
        '<div class="hero-actions">' +
          '<button class="btn btn-primary btn-sm" id="mpOpenSea" type="button">🌊 이 지점 조회</button>' +
          '<button class="btn btn-ghost btn-sm" id="mpFav" type="button">' + (fav ? "★ 저장됨" : "☆ 즐겨찾기 저장") + "</button>" +
          '<button class="btn btn-ghost btn-sm" id="mpCatch" type="button">🐟 조과 기록</button>' +
        "</div>";
    }

    var close = $("#mpClose");
    if (close) close.onclick = function () { panel.hidden = true; };

    var openSea = $("#mpOpenSea");
    if (openSea) openSea.onclick = function () {
      HJ.setSpotFromPoint(ctx.lat, ctx.lon, ctx.name, ctx.sub.split(" · ")[0]);
      panel.hidden = true;
      HJ.setView("sea");
    };

    var favBtn = $("#mpFav");
    if (favBtn) favBtn.onclick = function () {
      if (HJ.isFav(ctx.lat, ctx.lon)) {
        HJ.toast("이미 저장된 지점입니다.");
        return;
      }
      HJ.addFav({ name: ctx.name, area: ctx.sub.split(" · ")[0], lat: ctx.lat, lon: ctx.lon, id: "" });
      HJ.toast("즐겨찾기에 저장했습니다.");
      pickPoint(ctx.lat, ctx.lon, ctx.name, 0);
    };

    var catchBtn = $("#mpCatch");
    if (catchBtn) catchBtn.onclick = function () {
      if (window.HJ_CATCH) {
        window.HJ_CATCH.openSheet({
          spot: ctx.name + " · " + ctx.sub.split(" · ")[0],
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
  function flyTo(lat, lon, zoom) {
    if (!map) return;
    map.setView([lat, lon], zoom || Math.max(map.getZoom(), 12), { animate: true });
  }

  function highlight(lat, lon) {
    if (!map) return;
    placeSelected(lat, lon, false);
  }

  function refresh() {
    if (map) setTimeout(function () { map.invalidateSize(); }, 40);
  }

  function syncFavs() { /* 저장 지점은 패널/리스트에서 관리 — 지도 마커는 선택 지점만 표시 */ }

  window.HJ_MAP = {
    init: init,
    flyTo: flyTo,
    highlight: highlight,
    refresh: refresh,
    syncFavs: syncFavs,
    pick: pickPoint
  };
})();
