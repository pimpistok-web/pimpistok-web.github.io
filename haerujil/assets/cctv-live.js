/* =========================================================
   해루질 올인원 — 인근 실시간 CCTV (중계 Worker 연동)
   ---------------------------------------------------------
   cctv.js의 '인근 CCTV' 시트 안에, 선택한 지점 좌표 주변의
   국토교통부 국가교통정보센터(ITS) 도로 CCTV를 실제 목록으로 띄웁니다.

   · 인증키는 여기(공개 JS)에 두지 않습니다. 중계 서버(Worker)가
     비밀값으로 들고 있고, 앱은 중계 서버만 호출합니다.
   · 중계 주소가 설정되지 않았으면 이 모듈은 아무 것도 하지 않고
     cctv.js의 공식 페이지 링크만 그대로 동작합니다.

   중계 주소 설정 (셋 중 아무 곳):
     assets/data.js 의  var CCTV_WORKER = "https://...";
     window.CCTV_WORKER = "https://...";
     localStorage.setItem("hj.cctvWorker", "https://...")

   중계 서버 응답 규격
     GET {CCTV_WORKER}/cctv?lat=..&lng=..&radiusKm=..&limit=..
     → { ok:true, count, cameras:[{ name, lat, lng, distanceKm,
           format:"HLS"|"MP4"|"JPG", url, urlHttps, resolution }] }
   ========================================================= */
(function () {
  "use strict";

  var RADIUS_KM = 10;
  var LIMIT = 24;
  var HLS_CDN = "https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js";

  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }

  function workerBase() {
    var v = (window.CCTV_WORKER || (window.HJ_CONFIG && HJ_CONFIG.cctvWorker) || "");
    try {
      if (!v) v = localStorage.getItem("hj.cctvWorker") || "";
    } catch (e) { /* 사생활 보호 모드 */ }
    return String(v).trim().replace(/\/+$/, "");
  }

  /* ---------------- style (style.css를 건드리지 않도록 여기서 주입) -------- */
  var CSS = [
    ".cctv-live{margin:0 0 12px;}",
    ".cctv-live h3{margin:0 0 8px;font-size:12.5px;font-weight:800;letter-spacing:.01em;color:var(--text-2);display:flex;align-items:center;gap:6px;}",
    ".cctv-live h3 .live-dot{width:6px;height:6px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.18);}",
    ".cctv-live .cctv-live-list{display:flex;flex-direction:column;gap:6px;}",
    ".cctv-cam{display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:9px 11px;border-radius:12px;border:1px solid color-mix(in srgb,var(--line) 80%,transparent);background:var(--surface-2, rgba(255,255,255,.04));color:inherit;font:inherit;cursor:pointer;}",
    ".cctv-cam:hover,.cctv-cam:focus-visible{border-color:color-mix(in srgb,var(--cyan) 60%,transparent);}",
    ".cctv-cam b{display:block;font-size:13px;font-weight:730;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".cctv-cam small{display:block;font-size:11px;color:var(--text-2);margin-top:2px;}",
    ".cctv-cam .cam-dist{margin-left:auto;flex:0 0 auto;font-size:11px;font-weight:750;color:var(--cyan);}",
    ".cctv-cam .cam-fmt{flex:0 0 auto;font-size:10px;font-weight:800;letter-spacing:.03em;padding:2px 6px;border-radius:6px;background:rgba(0,0,0,.28);color:var(--text-2);}",
    ".cctv-player{border:1px solid color-mix(in srgb,var(--cyan) 45%,transparent);border-radius:14px;overflow:hidden;background:#000;}",
    ".cctv-player video{display:block;width:100%;max-height:52vh;background:#000;}",
    ".cctv-player .cam-bar{display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--surface-2, rgba(255,255,255,.05));}",
    ".cctv-player .cam-bar b{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
    ".cctv-player .cam-bar button{margin-left:auto;flex:0 0 auto;background:none;border:0;color:var(--cyan);font:inherit;font-size:11.5px;font-weight:750;cursor:pointer;}",
    ".cctv-live .cctv-live-note{margin:0;font-size:11px;line-height:1.5;color:var(--muted);}",
    ".cctv-live .cctv-live-more{margin-top:6px;background:none;border:0;color:var(--cyan);font:inherit;font-size:11.5px;font-weight:750;cursor:pointer;padding:0;}"
  ].join("");

  function injectStyle() {
    if ($("#cctvLiveStyle")) return;
    var st = document.createElement("style");
    st.id = "cctvLiveStyle";
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  function container() {
    var sheet = $("#cctvSheet .sheet");
    if (!sheet) return null;
    var box = $("#cctvLive");
    if (box) return box;
    box = document.createElement("div");
    box.className = "cctv-live";
    box.id = "cctvLive";
    box.hidden = true;
    var list = $("#cctvList", sheet);
    if (list && list.parentNode === sheet) sheet.insertBefore(box, list);
    else sheet.appendChild(box);
    return box;
  }

  /* ---------------- data ---------------- */
  var state = { key: "", ctrl: null, hls: null };

  function spotKey(spot) {
    return [spot && spot.name, spot && spot.lat, spot && spot.lon].join("|");
  }

  function coordsOf(spot) {
    var lat = Number(spot && spot.lat), lon = Number(spot && spot.lon);
    if (!isFinite(lat) || !isFinite(lon)) return null;
    return { lat: lat, lon: lon };
  }

  function videoUrl(cam) {
    var https = location.protocol === "https:";
    if (https && cam.urlHttps) return cam.urlHttps;
    return cam.url || cam.urlHttps || "";
  }

  function fmtLabel(cam) {
    var f = String(cam.format || "").toUpperCase();
    if (f === "HLS") return "HLS";
    if (f === "MP4") return "MP4";
    if (f === "JPG") return "사진";
    return "영상";
  }

  function cardHtml(cam, i) {
    var dist = cam.distanceKm == null ? "" : (cam.distanceKm < 1
      ? Math.round(cam.distanceKm * 1000) + "m"
      : cam.distanceKm.toFixed(1) + "km");
    return '<button class="cctv-cam" type="button" data-cam="' + i + '">' +
      '<span class="cam-fmt">' + esc(fmtLabel(cam)) + "</span>" +
      "<span><b>" + esc(cam.name || "CCTV") + "</b>" +
      "<small>" + esc(cam.resolution || "도로 CCTV") + "</small></span>" +
      '<span class="cam-dist">' + esc(dist) + "</span>" +
      "</button>";
  }

  function render(box, data, spot) {
    var cams = (data && data.cameras) || [];
    if (!data || !data.ok || !cams.length) {
      /* 서버가 '이 반경에 카메라 없음'이라고 답한 경우만 안내하고,
         그 밖의 오류(중계 서버 미응답·점검)에서는 조용히 숨깁니다. */
      if (data && data.code === "no_cameras" && data.message) {
        box.innerHTML = '<h3><span class="live-dot"></span>실시간 CCTV</h3>' +
          '<p class="cctv-live-note">' + esc(data.message) + "</p>";
        box.hidden = false;
      } else {
        box.hidden = true;
        box.innerHTML = "";
      }
      return;
    }
    var list = cams.slice(0, LIMIT);
    box.innerHTML = '<h3><span class="live-dot"></span>실시간 CCTV ' + esc(String(list.length)) +
      "대 · 반경 " + esc(String(data.radiusKm || RADIUS_KM)) + "km</h3>" +
      '<div class="cctv-live-list">' + list.map(cardHtml).join("") + "</div>" +
      '<p class="cctv-live-note" style="margin-top:8px">국토교통부 국가교통정보센터(ITS) 제공. CCTV는 참고용이며, 영상이 잠시 끊길 수 있어요.</p>';
    box.hidden = false;

    Array.prototype.forEach.call(box.querySelectorAll("[data-cam]"), function (btn) {
      btn.onclick = function () {
        play(box, list[Number(btn.getAttribute("data-cam"))], spot);
      };
    });
  }

  function play(box, cam, spot) {
    var url = videoUrl(cam);
    var wrap = document.createElement("div");
    wrap.className = "cctv-player";
    wrap.innerHTML = '<div class="cam-bar"><b>' + esc(cam.name || "CCTV") + "</b>" +
      '<button type="button" data-stop>닫기</button></div>' +
      '<video playsinline muted autoplay controls></video>';
    box.innerHTML = "";
    box.appendChild(wrap);
    box.hidden = false;

    var video = wrap.querySelector("video");
    wrap.querySelector("[data-stop]").onclick = function () {
      destroyHls();
      if (state.last) render(box, state.last, spot);
    };

    if (String(cam.format || "").toUpperCase() === "JPG") {
      var img = document.createElement("img");
      img.src = url;
      img.alt = cam.name || "CCTV";
      img.style.cssText = "display:block;width:100%;max-height:52vh;object-fit:contain;background:#000";
      video.replaceWith(img);
      return;
    }

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = url;                     /* iOS Safari: HLS 기본 재생 */
      video.play().catch(function () {});
      return;
    }

    loadHls().then(function (Hls) {
      if (Hls && Hls.isSupported()) {
        destroyHls();
        state.hls = new Hls({ maxBufferLength: 8 });
        state.hls.loadSource(url);
        state.hls.attachMedia(video);
        state.hls.on(Hls.Events.ERROR, function (evt, data) {
          if (data && data.fatal) {
            wrap.insertAdjacentHTML("beforeend",
              '<p class="cctv-live-note" style="padding:8px 10px">영상을 재생하지 못했어요. 잠시 뒤 다시 열어 보세요.</p>');
            destroyHls();
          }
        });
      } else {
        video.src = url;
        video.play().catch(function () {});
      }
    });
  }

  function destroyHls() {
    if (state.hls) {
      try { state.hls.destroy(); } catch (e) { /* noop */ }
      state.hls = null;
    }
  }

  var hlsLoading = null;
  function loadHls() {
    if (window.Hls) return Promise.resolve(window.Hls);
    if (hlsLoading) return hlsLoading;
    hlsLoading = new Promise(function (resolve) {
      var s = document.createElement("script");
      s.src = HLS_CDN;
      s.onload = function () { resolve(window.Hls || null); };
      s.onerror = function () { hlsLoading = null; resolve(null); };
      document.head.appendChild(s);
    });
    return hlsLoading;
  }

  /* ---------------- load ---------------- */
  function load(spot) {
    var box = container();
    if (!box) return;
    var base = workerBase();
    var pt = coordsOf(spot);
    if (!base || !pt) { box.hidden = true; box.innerHTML = ""; return; }

    var key = spotKey(spot) + "@" + base;
    if (state.key === key && state.last) { render(box, state.last, spot); return; }
    state.key = key;
    state.last = null;
    destroyHls();

    box.innerHTML = '<h3><span class="live-dot"></span>실시간 CCTV</h3>' +
      '<p class="cctv-live-note">주변 도로 CCTV를 찾는 중…</p>';
    box.hidden = false;

    if (state.ctrl) { try { state.ctrl.abort(); } catch (e) { /* noop */ } }
    var ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    state.ctrl = ctrl;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000);

    var url = base + "/cctv?lat=" + encodeURIComponent(pt.lat) +
      "&lng=" + encodeURIComponent(pt.lon) +
      "&radiusKm=" + RADIUS_KM + "&limit=" + LIMIT;

    fetch(url, ctrl ? { signal: ctrl.signal } : undefined)
      .then(function (r) { return r.json(); })
      .then(function (data) {
        clearTimeout(timer);
        state.last = data;
        render(box, data, spot);
      })
      .catch(function () {
        clearTimeout(timer);
        box.hidden = true;
        box.innerHTML = "";
      });
  }

  /* 시트가 열릴 때마다 현재 지점 기준으로 새로 불러옵니다. */
  function attach() {
    injectStyle();
    var sheet = $("#cctvSheet");
    if (!sheet) return;
    var lastHidden = sheet.hidden;
    var run = function () {
      if (!sheet.hidden && lastHidden !== sheet.hidden) {
        var spot = (window.HJ && HJ.state && HJ.state.spot) || {};
        load(spot);
      }
      lastHidden = sheet.hidden;
    };
    new MutationObserver(run).observe(sheet, { attributes: true, attributeFilter: ["hidden"] });
  }

  window.HJ_CCTV_LIVE = { load: load, base: workerBase };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", attach);
  else attach();
})();
