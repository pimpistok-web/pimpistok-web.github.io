/* =========================================================
   해루질 올인원 — 메인 (바다 대시보드 · 검색 · 지도)
   ========================================================= */
(function () {
  "use strict";

  var D = window.HJ_DATA;
  var A = window.HJ_API;

  var LS = {
    theme: "hj.theme",
    last: "hj.lastSpot",
    favs: "hj.favs",
    gear: "hj.gear",
    base: "hj.mapBase",
    mode: "hj.mode"
  };

  var state = {
    spot: { name: "송정", area: "부산 해운대", region: "남해", lat: 35.1786, lon: 129.1997, id: "songjeong" },
    date: A.todayISO(),
    model: null,
    loading: false,
    error: "",
    region: "전체",
    base: "sat",
    theme: "dark",
    mode: "haerujil",
    banQuery: "",
    banCls: "all",
    fromGeocode: false,
    initialView: ""
  };

  /* ---------------- storage helpers ---------------- */
  function getJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }
  function setJSON(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* ignore */ }
  }
  function getFavs() {
    var f = getJSON(LS.favs, []);
    return Array.isArray(f) ? f : [];
  }
  function isFav(lat, lon) {
    return getFavs().some(function (f) {
      return Math.abs(f.lat - lat) < 0.0008 && Math.abs(f.lon - lon) < 0.0008;
    });
  }
  function addFav(item) {
    var favs = getFavs().filter(function (f) {
      return !(Math.abs(f.lat - item.lat) < 0.0008 && Math.abs(f.lon - item.lon) < 0.0008);
    });
    favs.unshift(item);
    setJSON(LS.favs, favs.slice(0, 24));
    renderSpotChips();
    renderSavedPoints();
    if (window.HJ_MAP && window.HJ_MAP.syncFavs) window.HJ_MAP.syncFavs();
  }
  function removeFav(lat, lon) {
    var favs = getFavs().filter(function (f) {
      return !(Math.abs(f.lat - lat) < 0.0008 && Math.abs(f.lon - lon) < 0.0008);
    });
    setJSON(LS.favs, favs);
    renderSpotChips();
    renderSavedPoints();
    if (window.HJ_MAP && window.HJ_MAP.syncFavs) window.HJ_MAP.syncFavs();
  }

  /* ---------------- utils ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (m) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });
  }
  function num(v, d) {
    if (v === null || v === undefined || !isFinite(v)) return "-";
    return Number(v).toFixed(d === undefined ? 0 : d);
  }
  function toast(msg, isErr) {
    var el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle("err", !!isErr);
    el.classList.add("is-on");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove("is-on"); }, 2400);
  }

  function beep(times) {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = beep._ctx || (beep._ctx = new Ctx());
      var t0 = ctx.currentTime;
      for (var i = 0; i < (times || 1); i++) {
        var o = ctx.createOscillator();
        var g = ctx.createGain();
        o.type = "sine";
        o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, t0 + i * 0.22);
        g.gain.exponentialRampToValueAtTime(0.25, t0 + i * 0.22 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.22 + 0.16);
        o.connect(g); g.connect(ctx.destination);
        o.start(t0 + i * 0.22);
        o.stop(t0 + i * 0.22 + 0.18);
      }
    } catch (e) { /* audio is optional */ }
  }

  /* ---------------- theme ---------------- */
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", state.theme === "dark" ? "#05121e" : "#eef6fb");
    $("#themeBtn").textContent = state.theme === "dark" ? "🌙" : "☀️";
  }

  /* ---------------- mode: 🌊 해루질 ↔ 🎣 바다낚시 ---------------- */
  function getMode() { return state.mode === "fishing" ? "fishing" : "haerujil"; }
  function applyMode() {
    var mode = getMode();
    document.documentElement.setAttribute("data-mode", mode);
    $$("#modeToggle [data-mode]").forEach(function (b) {
      var on = b.dataset.mode === mode;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    var sub = $("#brandSub");
    if (sub) sub.textContent = mode === "fishing" ? "물때 · 입질타임 · 금어기 · 조과" : "물때 · 바다날씨 · 지도 · 조과";
    var mark = $(".brand-mark");
    if (mark) mark.textContent = mode === "fishing" ? "🎣" : "🌊";
  }
  function setMode(m) {
    var next = m === "fishing" ? "fishing" : "haerujil";
    if (getMode() === next) return;
    state.mode = next;
    setJSON(LS.mode, next);
    applyMode();
    if (state.model) renderSea();
    if (window.HJ_CATCH) window.HJ_CATCH.render();
    toast(next === "fishing" ? "🎣 바다낚시 모드로 바꿨습니다." : "🌊 해루질 모드로 바꿨습니다.");
  }

  /* ---------------- tabs ---------------- */
  function setView(v, opts) {
    $$(".view").forEach(function (el) { el.classList.toggle("is-active", el.id === "view-" + v); });
    $$(".tabbar .tab").forEach(function (b) { b.classList.toggle("is-active", b.dataset.view === v); });
    if (v !== "map") {
      if (window.HJ_MAP && window.HJ_MAP.closePanel) window.HJ_MAP.closePanel();
      else {
        var mp = document.getElementById("mapPanel");
        if (mp) mp.hidden = true;
      }
    }
    if (!opts || !opts.noScroll) window.scrollTo({ top: 0, behavior: "smooth" });
    if (v === "map") {
      setTimeout(function () {
        if (window.HJ_MAP) window.HJ_MAP.refresh(true);
      }, 60);
    }
    if (v === "catch" && window.HJ_CATCH) window.HJ_CATCH.render();
  }

  /* ---------------- chips ---------------- */
  function renderRegionChips() {
    var box = $("#regionChips");
    box.innerHTML = D.REGIONS.map(function (r) {
      return '<button type="button" class="chip' + (state.region === r ? " is-active" : "") +
        '" data-region="' + esc(r) + '">' + esc(r) + "</button>";
    }).join("");
    $$("#regionChips .chip").forEach(function (b) {
      b.onclick = function () {
        state.region = b.dataset.region;
        renderRegionChips();
        renderSpotChips();
      };
    });
  }

  function renderSpotChips() {
    var box = $("#spotChips");
    var favs = getFavs();
    var list = [];

    favs.forEach(function (f) {
      list.push({ name: f.name, area: f.area || "", lat: f.lat, lon: f.lon, id: f.id || "", fav: true });
    });

    D.SPOTS.forEach(function (s) {
      if (state.region !== "전체" && s.region !== state.region) return;
      if (favs.some(function (f) { return Math.abs(f.lat - s.lat) < 0.0008 && Math.abs(f.lon - s.lon) < 0.0008; })) return;
      list.push({ name: s.name, area: s.area, lat: s.lat, lon: s.lon, id: s.id, fav: false });
    });

    if (!list.length) {
      box.innerHTML = '<span class="muted small" style="padding:6px 4px">저장된 포인트가 없습니다. 지도에서 찍어 보세요.</span>';
      return;
    }

    box.innerHTML = list.map(function (s, i) {
      var active = Math.abs(state.spot.lat - s.lat) < 0.0008 && Math.abs(state.spot.lon - s.lon) < 0.0008;
      return '<button type="button" class="chip' + (active ? " is-active" : "") + '" data-i="' + i + '">' +
        (s.fav ? '<span class="star">★</span>' : "") + esc(s.name) + "</button>";
    }).join("");

    $$("#spotChips .chip").forEach(function (b) {
      b.onclick = function () {
        var s = list[Number(b.dataset.i)];
        selectSpot({ name: s.name, area: s.area, lat: s.lat, lon: s.lon, id: s.id }, true);
      };
    });
  }

  function renderDateChips() {
    var box = $("#dateChips");
    var today = A.todayISO();
    var items = [];
    for (var i = 0; i < 7; i++) {
      var d = A.addDays(today, i);
      items.push('<button type="button" class="chip' + (state.date === d ? " is-active" : "") +
        '" data-date="' + d + '">' + esc(A.fmtDayLabel(d)) + "</button>");
    }
    items.push('<label class="chip" style="gap:6px">📅 <input type="date" id="datePick" value="' + state.date +
      '" min="' + today + '" max="' + A.addDays(today, 13) + '" style="border:0;background:transparent;color:inherit;font-size:12px;width:112px" /></label>');
    box.innerHTML = items.join("");

    $$("#dateChips .chip[data-date]").forEach(function (b) {
      b.onclick = function () { setDate(b.dataset.date); };
    });
    var pick = $("#datePick");
    if (pick) {
      pick.onchange = function () { if (pick.value) setDate(pick.value); };
    }
  }

  function setDate(d) {
    state.date = d;
    renderDateChips();
    load(true);
  }

  /* ---------------- selection ---------------- */
  function selectSpot(spot, moveMap) {
    state.spot = spot;
    state.fromGeocode = !!spot.fromGeocode;
    setJSON(LS.last, spot);
    /* 검색창에 예전 검색어가 남아 지도 탭을 누를 때 그 위치로 다시 튀지 않게 */
    var qEl = $("#q");
    if (qEl && qEl.value.trim() !== String(spot.name || "")) qEl.value = spot.name || "";
    renderSpotChips();
    load(true);
    if (moveMap && window.HJ_MAP) {
      if (window.HJ_MAP.focus) window.HJ_MAP.focus(spot.lat, spot.lon, spot.name || "", { zoom: 14, sub: spot.area || "" });
      else window.HJ_MAP.flyTo(spot.lat, spot.lon);
    }
  }

  function setSpotFromPoint(lat, lon, name, area) {
    var near = D.nearestSpot(lat, lon);
    var coords = lat.toFixed(4) + ", " + lon.toFixed(4);
    selectSpot({
      name: name || coords,
      area: area || ("지도에서 찍은 위치 · " + near.spot.name + " " +
        (near.km < 1 ? near.km.toFixed(2) : near.km.toFixed(1)) + "km"),
      lat: lat, lon: lon, id: ""
    }, false);
  }

  /* 장소 미정 — 옆의 핀 버튼은 GPS를 강제하지 않고 지도에서 고르는 화면을 엶니다 */
  function openMapPicker() {
    setView("map");
    if (window.HJ_MAP) {
      window.HJ_MAP.setBase("sat");
      setTimeout(function () { window.HJ_MAP.refresh(); }, 60);
    }
  }

  /* ---------------- loading ---------------- */
  var loadSeq = 0;
  function load(showSpinner) {
    /* 로딩 중에 다른 지점·날짜를 눌러도 요청을 버리지 않고 새로 보냅니다.
       먼저 보낸 요청의 응답은 loadSeq가 달라 무시되므로, 새 지점 이름 아래에
       이전 지점 수치가 섞이는 일이 없습니다. */
    var seq = ++loadSeq;
    var spot = state.spot;
    var date = state.date;
    state.loading = true;
    state.error = "";
    if (showSpinner) {
      $("#seaContent").innerHTML = '<div class="status"><span class="spinner"></span> ' +
        esc(spot.name) + " 바다 정보를 불러오는 중…</div>";
    }

    A.load(spot.lat, spot.lon, date).then(function (model) {
      if (seq !== loadSeq) return;
      state.model = model;
      state.loading = false;
      renderSea();
      if (window.HJ_MAP) window.HJ_MAP.highlight(state.spot.lat, state.spot.lon);
    }).catch(function (err) {
      if (seq !== loadSeq) return;
      state.loading = false;
      state.error = err && err.message ? err.message : "정보를 불러오지 못했습니다.";
      $("#seaContent").innerHTML =
        '<div class="card"><div class="error-box">' + esc(state.error) +
        '</div><div style="margin-top:10px"><button class="btn btn-ghost btn-sm" id="retryBtn" type="button">다시 시도</button></div></div>';
      var r = $("#retryBtn");
      if (r) r.onclick = function () { load(true); };
    });
  }

  /* ---------------- render: gauge ---------------- */
  function gaugeSvg(safety) {
    var r = 50, len = Math.PI * r;
    var incomplete = !!safety.incomplete;
    var frac = Math.max(0.02, Math.min(1, safety.score / 100));
    var color = { good: "var(--good)", fair: "var(--fair)", caution: "var(--caution)", danger: "var(--danger)" }[safety.cls] || "var(--muted)";
    return '<svg viewBox="0 0 120 70" aria-hidden="true">' +
      '<path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="var(--surface-3)" stroke-width="11" stroke-linecap="round"/>' +
      (incomplete ? "" :
        '<path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="' + color + '" stroke-width="11" stroke-linecap="round" ' +
        'stroke-dasharray="' + len.toFixed(1) + '" stroke-dashoffset="' + (len * (1 - frac)).toFixed(1) + '"/>') +
      "</svg>";
  }

  /* ---------------- render: tide chart ---------------- */
  function tideSvg(model) {
    var tide = model.tide;
    if (!tide || tide.points.length < 4) {
      var td = model.dataStatus || {};
      var tmsg = td.marine === "range"
        ? "📅 이 날짜는 해양 예보(조위) 제공 범위 밖이에요. Open-Meteo 해양 예보는 오늘부터 약 9일 앞까지만 제공돼 조위 곡선을 그릴 수 없어요."
        : td.marine === "fail"
          ? "해양 예보를 불러오지 못해 조위 곡선을 표시할 수 없어요. 잠시 후 다시 시도해 주세요."
          : "이 날짜의 조위(물때) 자료가 없어요.";
      return '<div class="status tide-missing" id="tideMissing">' + tmsg + "</div>";
    }
    var host = $("#seaContent");
    var W = Math.max(300, Math.min(960, Math.round((host ? host.clientWidth : 360) - 36)));
    var H = Math.max(138, Math.min(200, Math.round(W * 0.34)));
    var padL = 10, padR = 10, padT = 22, padB = 22;

    var levels = tide.points.map(function (p) { return p.level; });
    var min = Math.min.apply(null, levels), max = Math.max.apply(null, levels);
    var span = (max - min) || 0.2;
    var lo = min - span * 0.2, hi = max + span * 0.2, rng = hi - lo;

    function x(t) { return padL + (t / 1440) * (W - padL - padR); }
    function y(v) { return padT + (1 - (v - lo) / rng) * (H - padT - padB); }

    var d = "";
    tide.points.forEach(function (p, i) {
      d += (i ? " L " : "M ") + x(p.t).toFixed(1) + " " + y(p.level).toFixed(1);
    });
    var area = d + " L " + x(1440).toFixed(1) + " " + (H - padB) + " L " + x(0).toFixed(1) + " " + (H - padB) + " Z";

    /* 골든타임 밴드 — 금색 세로 그라데이션 + 상단 바 + 좌우 경계선
       바다낚시 모드에서는 만조·간조 전후 120분(입질 피크)을 같은 금색으로 표시합니다. */
    var fishing = getMode() === "fishing";
    var shadeBands = fishing
      ? ((tide.extremes || []).map(function (e) { return { t: e.t }; }))
      : (model.windows || []);
    var shadeHalf = fishing ? 120 : 90;
    var shade = shadeBands.map(function (w) {
      var st = Math.max(0, w.t - shadeHalf), en = Math.min(1440, w.t + shadeHalf);
      var w0 = x(st), w1 = Math.max(x(st) + 0.5, x(en));
      var x0 = w0.toFixed(1), x1 = w1.toFixed(1);
      var bw = (w1 - w0).toFixed(1), bh = (H - padT - padB).toFixed(1);
      return '<rect x="' + x0 + '" y="' + padT + '" width="' + bw + '" height="' + bh +
        '" fill="var(--gt-base)" class="gt-base"/>' +
        '<rect x="' + x0 + '" y="' + padT + '" width="' + bw + '" height="' + bh +
        '" fill="url(#gtFill)" class="gt-band"/>' +
        '<rect x="' + x0 + '" y="' + padT + '" width="' + bw + '" height="2.5" rx="1.2" ' +
        'fill="var(--gt-bar)" class="gt-top"/>' +
        '<line x1="' + x0 + '" y1="' + padT + '" x2="' + x0 + '" y2="' + (H - padB) +
        '" stroke="var(--gt-edge)" stroke-width="1.5" stroke-linecap="round" class="gt-edge"/>' +
        '<line x1="' + x1 + '" y1="' + padT + '" x2="' + x1 + '" y2="' + (H - padB) +
        '" stroke="var(--gt-edge)" stroke-width="1.5" stroke-linecap="round" class="gt-edge"/>';
    }).join("");

    var ticks = [0, 6, 12, 18, 24].map(function (hh) {
      var t = hh * 60;
      return '<line x1="' + x(t).toFixed(1) + '" y1="' + padT + '" x2="' + x(t).toFixed(1) + '" y2="' + (H - padB) +
        '" stroke="var(--border-soft)" stroke-width="1"/>' +
        '<text x="' + Math.min(W - 12, Math.max(12, x(t))).toFixed(1) + '" y="' + (H - 7) +
        '" text-anchor="middle" font-size="9.5" fill="var(--muted)">' + A.fmtHM(t) + "</text>";
    }).join("");

    var marks = tide.extremes.map(function (e) {
      var isHigh = e.type === "high";
      var col = isHigh ? "var(--danger)" : "var(--blue)";
      var ty = isHigh ? y(e.level) - 8 : y(e.level) + 14;
      return '<circle cx="' + x(e.t).toFixed(1) + '" cy="' + y(e.level).toFixed(1) + '" r="3.6" fill="' + col + '"/>' +
        '<text x="' + Math.min(W - 22, Math.max(22, x(e.t))).toFixed(1) + '" y="' + ty.toFixed(1) +
        '" text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--text-2)">' + e.hhmm + "</text>";
    }).join("");

    var nowMark = "";
    if (model.date === A.todayISO()) {
      var k = A.kstNow();
      var nowM = k.getHours() * 60 + k.getMinutes();
      nowMark = '<line x1="' + x(nowM).toFixed(1) + '" y1="' + (padT - 7) + '" x2="' + x(nowM).toFixed(1) + '" y2="' + (H - padB) +
        '" stroke="var(--cyan)" stroke-width="1.3" stroke-dasharray="3 3"/>' +
        '<circle cx="' + x(nowM).toFixed(1) + '" cy="' + (padT - 7) + '" r="2.6" fill="var(--cyan)"/>';
    }

    return '<svg class="tide-svg" viewBox="0 0 ' + W + " " + H + '" width="100%" height="' + H +
      '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="조위 곡선">' +
      '<defs><linearGradient id="tideFill" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="var(--cyan)" stop-opacity="0.34"/>' +
      '<stop offset="100%" stop-color="var(--cyan)" stop-opacity="0.02"/></linearGradient>' +
      '<linearGradient id="gtFill" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" style="stop-color:var(--gt-grad-top)"/>' +
      '<stop offset="55%" style="stop-color:var(--gt-grad-mid)"/>' +
      '<stop offset="100%" style="stop-color:var(--gt-grad-bot)"/></linearGradient></defs>' +
      ticks +
      '<path d="' + area + '" fill="url(#tideFill)"/>' +
      shade +
      '<path d="' + d + '" fill="none" stroke="var(--cyan)" stroke-width="2.1" stroke-linejoin="round"/>' +
      marks + nowMark + "</svg>";
  }

  /* ---------------- render: tide phase ---------------- */
  function tidePhaseText(model) {
    if (!model.tide || !model.tide.extremes.length) return "";
    if (model.date !== A.todayISO()) return "";
    var nowM = A.kstNow().getHours() * 60 + A.kstNow().getMinutes();
    var next = null;
    for (var i = 0; i < model.tide.extremes.length; i++) {
      if (model.tide.extremes[i].t > nowM) { next = model.tide.extremes[i]; break; }
    }
    if (!next) return "오늘 남은 조위 이벤트가 없습니다";
    var gap = Math.round(next.t - nowM);
    var h = Math.floor(gap / 60), m = gap % 60;
    var label = next.type === "high" ? "만조" : "간조";
    return "지금은 " + (next.type === "high" ? "물이 차오르는 중" : "물이 빠지는 중") +
      " · " + label + " " + next.hhmm + " (약 " + (h ? h + "시간 " : "") + m + "분 후)";
  }

  /* ---------------- 바다낚시 모드: 입질 타임 · 금어기 신호등 ---------------- */
  function toMinOfDay(hhmm) {
    if (!hhmm || String(hhmm).indexOf(":") < 0) return null;
    var p = String(hhmm).split(":");
    return Number(p[0]) * 60 + Number(p[1]);
  }

  /* 만조·간조 전후 120분 = 입질 피크 */
  function biteWindows(model) {
    if (!model.tide || !model.tide.extremes) return [];
    var sr = toMinOfDay(model.sun && model.sun.sunrise);
    var ss = toMinOfDay(model.sun && model.sun.sunset);
    return model.tide.extremes.slice().sort(function (a, b) { return a.t - b.t; }).map(function (e) {
      var isNight = (sr !== null && ss !== null) ? !(e.t >= sr && e.t <= ss) : false;
      return {
        t: e.t, type: e.type, hhmm: e.hhmm, cm: e.cm,
        start: A.fmtHM(Math.max(0, e.t - 120)), end: A.fmtHM(Math.min(1439, e.t + 120)),
        isNight: isNight
      };
    });
  }

  /* 하루 물 흐름을 초·중·끝 들물/날물 3등분 구간으로 나눔 */
  function phaseSegments(model) {
    var ex = (model.tide && model.tide.extremes) ? model.tide.extremes.slice().sort(function (a, b) { return a.t - b.t; }) : [];
    if (ex.length < 2) return [];
    var anchors = [];
    if (ex[0].t > 1) anchors.push({ t: 0, type: ex[0].type === "high" ? "low" : "high", virtual: true });
    anchors = anchors.concat(ex);
    var segs = [];
    for (var i = 0; i < anchors.length - 1; i++) {
      var a = anchors[i], b = anchors[i + 1];
      var rising = b.type === "high";
      var names = rising ? ["초들물", "중들물", "끝들물"] : ["초날물", "중날물", "끝날물"];
      var dur = b.t - a.t;
      for (var k = 0; k < 3; k++) {
        var ss = a.t + dur * k / 3, ee = a.t + dur * (k + 1) / 3;
        segs.push({ name: names[k], rising: rising, s: ss, e: ee, from: A.fmtHM(ss), to: A.fmtHM(ee) });
      }
    }
    return segs;
  }

  function fishingPhaseNow(model) {
    if (!model.tide || !model.tide.extremes || model.tide.extremes.length < 2) return null;
    if (model.date !== A.todayISO()) return null;
    var k = A.kstNow();
    var nowM = k.getHours() * 60 + k.getMinutes();
    var segs = phaseSegments(model);
    for (var i = 0; i < segs.length; i++) {
      if (nowM >= segs[i].s && nowM < segs[i].e) {
        var next = null;
        for (var j = 0; j < model.tide.extremes.length; j++) {
          if (model.tide.extremes[j].t > nowM) { next = model.tide.extremes[j]; break; }
        }
        return { name: segs[i].name, rising: segs[i].rising, seg: segs[i], next: next, nowM: nowM };
      }
    }
    return null;
  }

  function heroPhaseLine(m) {
    if (getMode() === "fishing") {
      var ph = fishingPhaseNow(m);
      if (!ph) return "";
      var gap = ph.next ? Math.round(ph.next.t - ph.nowM) : 0;
      var gh = Math.floor(gap / 60), gm = gap % 60;
      var nt = ph.next ? " · " + (ph.next.type === "high" ? "만조 " : "간조 ") + ph.next.hhmm +
        " (약 " + (gh ? gh + "시간 " : "") + gm + "분 후)" : "";
      return '<div class="hint-row" style="font-size:12.5px;color:var(--cyan);font-weight:700">🎣 지금은 ' +
        esc(ph.name) + esc(nt) + "</div>";
    }
    var t = tidePhaseText(m);
    return t ? '<div class="hint-row" style="font-size:12.5px;color:var(--cyan);font-weight:700">🌊 ' + esc(t) + "</div>" : "";
  }

  function metricLine(label, value) {
    return '<span class="bm"><em>' + esc(label) + "</em> " + esc(value) + "</span>";
  }

  /* 풍향 표시: 오늘은 현재 시각 풍향(16방위), 다른 날은 시간별 카드와 같은 우세 풍향(8방위) */
  function windDirLabel(m, deg) {
    if (deg === null || deg === undefined || !isFinite(deg)) return "-";
    return (m && m.now ? A.windDirName(deg) : A.windDir8(deg)) + "풍";
  }

  function biteTimeHtml(m) {
    var wins = biteWindows(m);
    if (!wins.length) {
      var bd = m.dataStatus || {};
      var bmsg = bd.marine === "range"
        ? "📅 " + esc(A.fmtDayLabel(m.date)) + " 날짜는 해양 예보(조위) 제공 범위 밖이에요. 해양 예보는 오늘부터 약 9일 앞까지만 제공돼 입질 타임을 계산할 수 없어요."
        : bd.marine === "fail"
          ? "해양 예보를 불러오지 못해 입질 타임을 계산할 수 없어요. 잠시 후 다시 시도해 주세요."
          : "이 날짜의 조위 정보를 계산할 수 없어 입질 타임을 표시할 수 없습니다.";
      return '<article class="card" id="biteCard"><div class="status">' + bmsg + "</div></article>";
    }
    var now = fishingPhaseNow(m);
    var nowM = now ? now.nowM : null;
    var segs = phaseSegments(m);
    var isToday = m.date === A.todayISO();

    var nowLine = "";
    if (now) {
      var gap = now.next ? Math.round(now.next.t - nowM) : 0;
      var gh = Math.floor(gap / 60), gm = gap % 60;
      var nextTxt = now.next ? ((now.next.type === "high" ? "만조 " : "간조 ") + now.next.hhmm +
        " (약 " + (gh ? gh + "시간 " : "") + gm + "분 후)") : "";
      nowLine = '<div class="bite-now">🎣 지금은 <b>' + esc(now.name) + "</b>" + (nextTxt ? " · 다음 " + esc(nextTxt) : "") + "</div>";
    } else if (!isToday) {
      nowLine = '<div class="bite-now" style="background:var(--surface-2);border-color:var(--border)">📅 ' +
        esc(A.fmtDayLabel(m.date)) + " (" + esc(A.weekdayKR(m.date)) + ") 물 흐름 — 아래 시간표 참고</div>";
    }

    var winHtml = wins.map(function (w) {
      var inNow = nowM !== null && nowM >= w.t - 120 && nowM <= w.t + 120;
      var high = w.type === "high";
      return '<div class="bite-win' + (inNow ? " is-now" : "") + '">' +
        '<div><div class="bw-time">' + (high ? "▲ " : "▼ ") + w.start + " ~ " + w.end + "</div>" +
        '<div class="bw-sub">' + (high ? "만조" : "간조") + " " + w.hhmm + " (" + w.cm + "cm) 전후 2시간" +
          (w.isNight ? " · 🌙 야간" : " · ☀️ 주간") + "</div></div>" +
        '<span class="bw-ico">' + (inNow ? "🔥" : (high ? "⬆️" : "⬇️")) + "</span></div>";
    }).join("");

    var phaseChips = segs.map(function (sg) {
      var on = !!(now && Math.abs(now.seg.s - sg.s) < 0.001);
      return '<span class="chip phase-chip' + (sg.rising ? " rising" : " falling") + (on ? " is-now" : "") + '">' +
        esc(sg.name) + ' <span class="mono small">' + sg.from + "~" + sg.to + "</span>" + (on ? " <b>지금</b>" : "") + "</span>";
    }).join("");

    var s = m.summary || {};
    var wind = (m.now && m.now.wind !== null && m.now.wind !== undefined) ? m.now.wind : s.windAvg;
    var wave = (m.now && m.now.wave !== null && m.now.wave !== undefined) ? m.now.wave : s.waveMax;
    var pT = s.pressTrend;
    var baro = (pT === null || pT === undefined) ? "추세 없음"
      : pT > 1 ? "↗ 상승 (+" + pT.toFixed(1) + "hPa)"
      : pT < -1 ? "↘ 하강 (" + pT.toFixed(1) + "hPa)"
      : "→ 유지";
    var tip = "만조·간조 전후 2시간에 입질이 집중되는 경향이 있어요. 물 흐름이 멈추는 만조·간조 정각보다 흐름이 살아나는 초들물·초날물을 노려 보세요.";
    if (wave !== null && wave !== undefined && wave >= 1.5) tip = "파고가 " + Number(wave).toFixed(1) + "m로 높아요. 갯바위·방파제 출조는 미루고 안전한 자리만 고르세요.";
    else if (wind !== null && wind !== undefined && wind >= 10) tip = "바람이 " + Number(wind).toFixed(1) + "m/s로 강해 캐스팅과 채비 투척이 어려워요. 방파제 안쪽이나 다른 날을 권해요.";
    else if (pT !== null && pT !== undefined && pT < -1) tip = "기압이 내려가는 중이에요. 저기압이 다가올 때 입질이 좋아지는 경향이 있지만, 바람·파고가 함께 나빠지지 않는지 꼭 확인하세요.";

    return '<article class="card" id="biteCard">' +
      '<div class="sec-title"><span>🎣 입질 타임 (만조·간조 전후 2시간)</span><span class="mono small">' +
        (m.tide ? "조차 " + m.tide.rangeCm + "cm" : "") + "</span></div>" +
      nowLine +
      '<div class="bite-list">' + winHtml + "</div>" +
      '<div class="sec-title" style="margin-top:12px"><span>🌊 들물 · 날물 흐름</span><span class="mono small">초 · 중 · 끝</span></div>' +
      '<div class="chips phase-chips" id="phaseChips">' + phaseChips + "</div>" +
      '<div class="bite-meta">' +
        metricLine("💨 바람", num(wind, 1) + "m/s" + (s.windDir !== null && s.windDir !== undefined ? " " + windDirLabel(m, s.windDir) : "") +
          " · 최대 " + num(s.windMax, 1) + "m/s") +
        metricLine("〰 파고", num(wave, 1) + "m") +
        metricLine("⏱ 기압", baro) +
      "</div>" +
      '<p class="bite-tip">' + esc(tip) + "</p>" +
      '<p class="muted small" style="margin-top:8px">입질 시간대는 조위(물때)를 바탕으로 계산한 참고값이에요. 어종·계절·수온에 따라 달라요.</p>' +
    "</article>";
  }

  function mdShort(md) {
    var a = String(md).split("-");
    return Number(a[0]) + "." + Number(a[1]);
  }

  function banItemsHtml() {
    var iso = state.date;
    var q = String(state.banQuery || "").trim().toLowerCase();
    var cls = state.banCls || "all";
    var rules = D.SPECIES_RULES || [];
    var rows = [];
    rules.forEach(function (r) {
      var st = D.fishStatusForDate(r, iso);
      if (cls !== "all" && st.cls !== cls) return;
      if (q && (r.name || "").toLowerCase().indexOf(q) < 0) return;
      rows.push({ r: r, st: st });
    });
    if (!rows.length) {
      return '<div class="status">‘' + esc(state.banQuery || "") + "’에 맞는 어종이 없습니다.<br>감성돔 · 참돔 · 돌돔 · 농어 · 우럭 · 광어 · 볼락 · 고등어 · 삼치 · 갈치 · 주꾸미 · 갑오징어 · 문어 · 대문어</div>";
    }
    return rows.map(function (x) {
      var st = x.st, r = x.r;
      var shortSize = st.sizeTxt ? st.sizeTxt.replace(/\s*\([^)]*\)\s*$/, "") : "";
      var badge = st.badge + (st.cls === "size" && shortSize ? " (" + shortSize + ")" : "");
      var notes = [];
      if (r.note) notes.push(r.note);
      if (st.cls === "size" && r.ban && r.ban.length && !st.banUnknown) {
        notes.unshift("금어기 " + r.ban.map(function (b) { return mdShort(b.from) + "~" + mdShort(b.to); }).join(" / "));
      }
      return '<div class="ban-item ban-' + st.cls + '" data-key="' + esc(r.key) + '" data-cls="' + st.cls + '">' +
        '<div class="ban-top"><b class="ban-name">' + esc(r.name) + '</b><span class="ban-badge ban-' + st.cls + '">' + esc(badge) + "</span></div>" +
        '<div class="ban-detail">' + esc(st.detail) + "</div>" +
        (notes.length ? '<div class="ban-note muted small">' + esc(notes.join(" · ")) + "</div>" : "") +
      "</div>";
    }).join("");
  }

  function banCardHtml() {
    var iso = state.date;
    var rules = D.SPECIES_RULES || [];
    var counts = { ok: 0, size: 0, ban: 0 };
    rules.forEach(function (r) {
      var st = D.fishStatusForDate(r, iso);
      counts[st.cls] = (counts[st.cls] || 0) + 1;
    });
    var isoLabel = iso + (iso === A.todayISO() ? " 오늘" : " (" + A.weekdayKR(iso) + ")");
    var chips = [
      { k: "all", t: "전체 " + rules.length },
      { k: "ok", t: "🟢 포획 가능 " + counts.ok },
      { k: "size", t: "🟡 체장 주의 " + counts.size },
      { k: "ban", t: "🔴 금어기 " + counts.ban }
    ].map(function (c) {
      return '<button type="button" class="chip' + (state.banCls === c.k ? " is-active" : "") + '" data-bancls="' + c.k + '">' + c.t + "</button>";
    }).join("");
    return '<article class="card" id="banCard">' +
      '<div class="sec-title"><span>🚦 어종별 금어기 · 금지체장</span><span class="mono small">' + esc(isoLabel) + " 기준</span></div>" +
      '<p class="muted small" style="margin:-2px 0 9px">수산자원관리법 시행령 별표 1(금어기)·별표 2(금지체장) 및 해양수산부 고시(고등어) 기준 · 기준 확인 2026-12-19 · <b>지자체별 고시가 다를 수 있으니 출조 전 재확인하세요.</b></p>' +
      '<div class="chips" id="banClsChips" style="margin-bottom:7px">' + chips + "</div>" +
      '<form class="gear-search" id="banSearchForm" role="search" autocomplete="off">' +
        '<input id="banSearchInput" type="search" value="' + esc(state.banQuery) + '" placeholder="어종 검색 (예: 감성돔, 우럭, 광어, 문어)" aria-label="어종 검색" />' +
        '<button class="btn btn-ghost btn-sm" type="submit">검색</button>' +
      "</form>" +
      '<div class="ban-list" id="banList">' + banItemsHtml() + "</div>" +
      '<p class="muted small" style="margin-top:9px">‘이하’는 그 길이와 같은 경우도 금지입니다. 어류는 전장(주둥이~꼬리지느러미 끝) 기준, 갈치는 항문장, 대문어는 체중(600g) 기준입니다. 금지 크기 이하는 즉시 방생하세요.</p>' +
    "</article>";
  }

  /* ---------------- 시간대별 바람 카드 (v2.0.5) ---------------- */
  /* 풍속 세기: 잔잔(<3.4) · 보통(<7) · 강함(<10) · 주의(>=10) — 안전 점수 감점 기준(7·10·14)과 같은 결 */
  function windLevelOf(v) {
    if (v === null || v === undefined || !isFinite(v)) return { cls: "na", label: "-" };
    if (v >= 10) return { cls: "alert", label: "주의" };
    if (v >= 7) return { cls: "strong", label: "강함" };
    if (v >= 3.4) return { cls: "mod", label: "보통" };
    return { cls: "calm", label: "잔잔" };
  }

  /* 골든타임(해루질: 간조 전후 90분) · 입질 타임(바다낚시: 만조·간조 전후 120분)의 분 단위 구간 */
  function windSpotRanges(m, fishing) {
    var half = fishing ? 120 : 90;
    var bands = fishing
      ? ((m.tide && m.tide.extremes) || [])
      : (m.windows || []);
    return bands.map(function (b) {
      return { s: Math.max(0, b.t - half), e: Math.min(1440, b.t + half) };
    });
  }

  function windCardHtml(m) {
    var fishing = getMode() === "fishing";
    var hourly = (m.hourly || []).filter(function (h) {
      return h.wind !== null && h.wind !== undefined && isFinite(h.wind);
    });
    var head = '<div class="sec-title"><span>🌬️ 시간대별 바람</span><span class="mono small">' +
      esc(A.fmtDayLabel(m.date)) + " · 00~23시 · m/s</span></div>";
    if (!hourly.length) {
      var wds = m.dataStatus || {};
      var wmsg = wds.forecast === "fail"
        ? "기상 예보를 불러오지 못해 시간대별 바람을 표시할 수 없어요. 잠시 후 다시 시도해 주세요."
        : wds.forecast === "range"
          ? "이 날짜는 기상 예보 제공 범위 밖이라 시간대별 바람 자료가 없어요."
          : "이 날짜의 시간대별 바람 자료가 없습니다.";
      return '<article class="card" id="windCard">' + head +
        '<div class="status">' + wmsg + "</div></article>";
    }

    var winds = hourly.map(function (h) { return h.wind; });
    var avg = winds.reduce(function (a, b) { return a + b; }, 0) / winds.length;
    var max = Math.max.apply(null, winds);
    var gusts = hourly.map(function (h) { return h.gust; })
      .filter(function (v) { return v !== null && v !== undefined && isFinite(v); });
    var maxGust = gusts.length ? Math.max.apply(null, gusts) : null;
    /* 우세 풍향: 시간별 풍향을 벡터 평균 (바람이 불어오는 방향) — api.js의 summary.windDirDominant와 같은 값 */
    var domDeg = (m.summary && m.summary.windDirDominant !== undefined) ? m.summary.windDirDominant : null;
    if (domDeg === null || domDeg === undefined) {
      var sx = 0, sy = 0, cnt = 0;
      hourly.forEach(function (h) {
        if (h.wdir === null || h.wdir === undefined || !isFinite(h.wdir)) return;
        var r = h.wdir * Math.PI / 180;
        sx += Math.sin(r); sy += Math.cos(r); cnt++;
      });
      domDeg = cnt ? (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360 : null;
    }
    var domName = domDeg === null ? "-" : A.windDir8(domDeg) + "풍";

    var scaleMax = Math.max(8, Math.ceil(max));
    var golds = windSpotRanges(m, fishing);
    var nowHour = A.kstNow().getHours();
    var isToday = m.date === A.todayISO();

    var sum = '<div class="wind-sum">' +
      '<div class="ws"><span>평균 풍속</span><b>' + num(avg, 1) + "<small>m/s</small></b></div>" +
      '<div class="ws"><span>최대 풍속</span><b>' + num(max, 1) + "<small>m/s</small></b></div>" +
      '<div class="ws"><span>최대 돌풍</span><b>' + num(maxGust, 1) + "<small>m/s</small></b></div>" +
      '<div class="ws"><span>우세 풍향</span><b class="ws-dir">' + esc(domName) + "</b></div>" +
      "</div>";

    var legend = '<div class="wind-legend">' +
      '<span><i class="wl calm"></i>잔잔</span>' +
      '<span><i class="wl mod"></i>보통</span>' +
      '<span><i class="wl strong"></i>강함</span>' +
      '<span><i class="wl alert"></i>주의</span>' +
      '<span class="wl-gold"><i></i>' + (fishing ? "입질 타임" : "골든타임") + "</span>" +
      "</div>" +
      '<p class="wind-how muted small">막대 높이·굵은 숫자 = 풍속(눈금 최대 ' + scaleMax + "m/s) · 맨 아래 = 돌풍 · 화살표는 바람이 가는 쪽, 방향 이름은 바람이 불어오는 쪽</p>";

    var cells = "";
    for (var hh = 0; hh < 24; hh++) {
      var item = null;
      for (var i = 0; i < hourly.length; i++) {
        if (Number(String(hourly[i].time).slice(0, 2)) === hh) { item = hourly[i]; break; }
      }
      var hhTxt = (hh < 10 ? "0" : "") + hh + "시";
      if (!item) {
        cells += '<div class="w-hour wind-na"><div class="w-time">' + hhTxt + "</div>" +
          '<div class="w-bar-wrap"></div><div class="w-speed">-</div><div class="w-dir">-</div>' +
          '<div class="w-gust">-</div></div>';
        continue;
      }
      var lv = windLevelOf(item.wind);
      var hStart = hh * 60, hEnd = hStart + 60;
      var gold = golds.some(function (r) { return r.s < hEnd && r.e > hStart; });
      var isNow = isToday && hh === nowHour;
      var pct = Math.max(5, Math.min(100, item.wind / scaleMax * 100));
      var deg = (item.wdir === null || item.wdir === undefined || !isFinite(item.wdir)) ? null : item.wdir;
      var arrow = deg === null ? "" :
        '<span class="w-arrow"><svg viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(' + A.windArrow(deg) + 'deg)">' +
        '<path d="M12 3 L16 18 L12 15 L8 18 Z"/></svg></span>';
      var dirName = deg === null ? "-" : A.windDir8(deg);
      var gv = (item.gust === null || item.gust === undefined || !isFinite(item.gust)) ? null : item.gust;
      var gCls = gv === null ? "" : (gv >= 18 ? " is-alert" : (gv >= 14 ? " is-strong" : ""));
      var cls = "w-hour wind-" + lv.cls + (gold ? " is-gold" : "") + (isNow ? " is-now" : "");
      var aria = hhTxt + " 풍속 " + num(item.wind, 1) + "m/s " + dirName + "풍" +
        (gv !== null ? " 돌풍 " + num(gv, 1) + "m/s" : "") +
        (gold ? (fishing ? " 입질 타임" : " 골든타임") : "");
      cells += '<div class="' + cls + '" data-h="' + hh + '" aria-label="' + esc(aria) + '">' +
        '<div class="w-time">' + hhTxt + "</div>" +
        '<div class="w-bar-wrap"><div class="w-bar" style="height:' + pct.toFixed(1) + '%"></div></div>' +
        '<div class="w-speed">' + num(item.wind, 1) + "</div>" +
        '<div class="w-dir">' + arrow + "<span>" + esc(dirName) + "</span></div>" +
        '<div class="w-gust' + gCls + '">돌풍 ' + num(gv, 1) + "</div>" +
      "</div>";
    }

    return '<article class="card" id="windCard">' + head + sum + legend +
      '<div class="wind-scroll" id="windScroll">' + cells + "</div>" +
      '<p class="muted small wind-note">Open-Meteo 모델 기준 · 실제 해안 돌풍은 더 강할 수 있음</p>' +
      "</article>";
  }

  /* ---------------- 자료 부족 경고 문구 (v2.0.6) ---------------- */
  /* 기상·해양 중 한쪽이라도 빠졌거나 해양 예보 범위 밖 날짜면 숨기지 않고 경고를 보여 줍니다. */
  function dataWarnings(m) {
    var ds = m.dataStatus || {};
    var out = [];
    var dateLabel = A.fmtDayLabel(m.date);
    if (ds.forecast === "fail") {
      out.push({ icon: "⛅", text: "기상 예보를 불러오지 못했어요" +
        (ds.forecastError === "TIMEOUT" ? " (12초 응답 시간 초과)" : "") +
        ". 기온·바람·강수·일출 정보가 빠져 안전 점수를 판단할 수 없어 '판단 보류'로 표시했어요." });
    } else if (ds.forecast === "range") {
      out.push({ icon: "📅", text: dateLabel + " 날짜는 기상 예보 제공 범위 밖이에요. 오늘부터 최대 13일 앞까지 볼 수 있어요." });
    }
    if (ds.marine === "fail") {
      out.push({ icon: "🌊", text: "해양 예보를 불러오지 못했어요" +
        (ds.marineError === "TIMEOUT" ? " (12초 응답 시간 초과)" : "") +
        ". 파고·수온·조위 정보가 빠져 안전 점수를 판단할 수 없어 '판단 보류'로 표시했어요." });
    } else if (ds.marine === "range") {
      out.push({ icon: "🌊", text: dateLabel + " 날짜는 해양 예보(파고·수온·조위) 제공 범위 밖이에요. Open-Meteo 해양 예보는 오늘부터 약 9일 앞까지만 제공돼요. 기상(기온·바람) 정보만 참고로 보여 드려요." });
    } else if (ds.marine === "ok" && !m.tide) {
      out.push({ icon: "🌊", text: "이 날짜의 조위(물때) 자료가 없어 간조·골든타임을 계산할 수 없어요." });
    }
    return out;
  }

  /* ---------------- render: sea ---------------- */
  function renderSea() {
    var m = state.model;
    if (!m) return;
    var fishing = getMode() === "fishing";
    var s = m.summary || {};
    var info = A.weatherInfo(s.code);
    var fav = isFav(state.spot.lat, state.spot.lon);
    var tc = m.tideClass || {};
    var windows = m.windows || [];
    var near = D.nearestSpot(state.spot.lat, state.spot.lon);
    var regionLabel = near.km < 3 ? near.spot.region : "";
    var dateLabel = state.date === A.todayISO() ? "오늘" : A.fmtDayLabel(state.date) + " (" + A.weekdayKR(state.date) + ")";
    var ds = m.dataStatus || {};
    var incomplete = !!m.safety.incomplete;
    var warns = dataWarnings(m);
    var warnHtml = warns.length
      ? '<div class="data-warn" id="dataWarn" role="alert">' +
          warns.map(function (w) {
            return '<div class="dw-row"><span class="dw-ico" aria-hidden="true">' + w.icon + "</span><span>" + esc(w.text) + "</span></div>";
          }).join("") +
          ((ds.forecast === "fail" || ds.marine === "fail")
            ? '<button class="btn btn-ghost btn-sm" type="button" id="partialRetryBtn">🔄 다시 시도</button>' : "") +
        "</div>"
      : "";
    var tideHasData = tc.label && tc.rangeCm !== null && tc.rangeCm !== undefined;

    var heroHtml =
      '<article class="card hero">' +
        '<div class="hero-top">' +
          '<div style="min-width:0">' +
            '<h1 class="hero-name">' + esc(state.spot.name) + "</h1>" +
            '<div class="hero-sub">' + esc(state.spot.area || "") + (regionLabel ? " · " + regionLabel + "권" : "") +
              " · " + esc(dateLabel) + "</div>" +
            (state.spot.approxNote ? '<div class="approx-note">📍 <b>근사 위치 안내</b> · ' + esc(state.spot.approxNote) + "</div>" : "") +
            (m.marineRef ? '<div class="hero-sub" style="color:var(--cyan)">🌊 수온·파고·조위는 가장 가까운 바다 포인트 <b>' +
              esc(m.marineRef.name) + "</b> 기준 (" + m.marineRef.km.toFixed(1) + "km)</div>" : "") +
          "</div>" +
          '<div class="hero-badges">' +
            (incomplete
              ? '<span class="badge caution" id="safetyBadge">⚠ 판단 보류 · 자료 부족</span>'
              : '<span class="badge ' + m.safety.cls + '" id="safetyBadge">' + esc(m.safety.label) + " " + m.safety.score + "점</span>") +
            (tideHasData ? '<span class="badge tide">🌊 ' + esc(tc.label) + (tc.rangeCm ? " · 조차 " + tc.rangeCm + "cm" : "") + "</span>" : "") +
          "</div>" +
        "</div>" +

        warnHtml +

        '<div class="gauge-row">' +
          '<div class="gauge">' + gaugeSvg(m.safety) +
            '<div class="gauge-val">' + (incomplete ? "—<small>자료 부족</small>" : m.safety.score + "<small>/100</small>") + "</div></div>" +
          '<div class="gauge-info">' +
            '<div class="gauge-title">' + info.emoji + " " + esc(info.label) + " · " +
              (s.tmin !== null && s.tmin !== undefined ? Math.round(s.tmin) + "°" : "-") + " / " +
              (s.tmax !== null && s.tmax !== undefined ? Math.round(s.tmax) + "°" : "-") + "</div>" +
            '<div class="gauge-reasons">' + esc(incomplete
              ? "일부 자료가 없어 안전 점수를 계산하지 않았어요 (판단 보류)"
              : m.safety.reasons.slice(0, 3).join(" · ")) + "</div>" +
          "</div>" +
        "</div>" +

        heroPhaseLine(m) +

        '<div class="hero-actions">' +
          '<button class="btn btn-ghost btn-sm" id="favBtn" type="button">' + (fav ? "★ 저장됨" : "☆ 즐겨찾기") + "</button>" +
          '<button class="btn btn-ghost btn-sm btn-cctv" id="cctvFromSpot" type="button">📹 인근 CCTV</button>' +
          '<button class="btn btn-ghost btn-sm" id="catchFromSpot" type="button">🐟 조과 기록</button>' +
          '<button class="btn btn-ghost btn-sm" id="mapFromSpot" type="button">🛰 지도에서 보기</button>' +
          '<button class="btn btn-ghost btn-sm" id="shareBtn" type="button">↗ 공유</button>' +
        "</div>" +
      "</article>";

    /* 골든타임 (해루질) / 입질 타임 (바다낚시) */
    var noTideMsg = ds.marine === "range"
      ? "📅 " + esc(dateLabel) + " 날짜는 해양 예보(조위) 제공 범위 밖이에요. Open-Meteo 해양 예보는 오늘부터 약 9일 앞까지만 제공돼 간조·골든타임을 계산할 수 없어요."
      : ds.marine === "fail"
        ? "해양 예보를 불러오지 못해 간조·골든타임을 계산할 수 없어요. 잠시 후 다시 시도해 주세요."
        : "이 날짜의 간조 정보를 계산할 수 없습니다.";
    var goldenHtml = windows.length
      ? '<article class="card">' +
          '<div class="sec-title"><span>⏰ 해루질 골든타임 (간조 전후 90분)</span><span class="mono">' +
            (m.tide ? "조차 " + m.tide.rangeCm + "cm" : "") + "</span></div>" +
          '<div class="win-grid">' + windows.map(function (w) {
            return '<div class="win-card">' +
              '<div><div class="win-time">' + w.start + " ~ " + w.end + "</div>" +
              '<div class="win-sub">' + (w.isNight ? "🌙 야간 간조" : "☀️ 주간 간조") +
              " · 간조 " + w.lowTime + " (" + w.lowCm + "cm)</div></div>" +
              '<span class="win-ico">' + (w.isNight ? "🔦" : "🪣") + "</span></div>";
          }).join("") + "</div>" +
        "</article>"
      : '<article class="card" id="goldenCard"><div class="status">' + noTideMsg + "</div></article>";
    var winHtml = fishing ? biteTimeHtml(m) : goldenHtml;

    /* 조위 */
    var tideHtml = '<article class="card">' +
      '<div class="sec-title"><span>' + (fishing ? "🌓 조위 곡선 · 입질 피크" : "🌓 조위 곡선 · 고·저조") + '</span><span class="mono">' + (m.tide ? esc(tc.label || "") : "") + "</span></div>" +
      tideSvg(m) +
      '<div class="tide-legend"><span><i class="dot high"></i>만조</span><span><i class="dot low"></i>간조</span>' +
      '<span class="lg-gold">' + (fishing ? "▮ 입질 피크(±2시간)" : "▮ 골든타임") + "</span>" +
      '<span>기준: 평균해면(MSL)</span></div>' +
      '<div class="tide-cols">' +
        '<div class="tide-col low"><h4>▼ 간조</h4>' +
          (m.tide && m.tide.lows.length ? m.tide.lows.map(function (e) {
            return '<div class="tide-item"><b>' + e.hhmm + "</b><span><b>" + e.cm + "</b>cm</span></div>";
          }).join("") : '<div class="tide-item">자료 없음</div>') + "</div>" +
        '<div class="tide-col high"><h4>▲ 만조</h4>' +
          (m.tide && m.tide.highs.length ? m.tide.highs.map(function (e) {
            return '<div class="tide-item"><b>' + e.hhmm + "</b><span><b>" + e.cm + "</b>cm</span></div>";
          }).join("") : '<div class="tide-item">자료 없음</div>') + "</div>" +
      "</div>" +
      '<p class="muted small" style="margin-top:9px">조위는 Open-Meteo 해수면 모델 값입니다. 국립해양조사원 물때표와 수십 cm 차이가 날 수 있으니, 간조 30분 전에는 반드시 철수하세요.</p>' +
    "</article>";

    /* 핵심 지표 */
    var windDeg = s.windDir;
    var waveDirDeg = s.waveDir;
    var waveDirTxt = (waveDirDeg === null || waveDirDeg === undefined) ? "-" : A.windDirName(waveDirDeg);
    var metrics = '<article class="card">' +
      '<div class="sec-title"><span>🧭 바다 · 기상 지표</span><span class="mono">' + (m.now ? "지금" : esc(dateLabel)) + "</span></div>" +
      '<div class="metric-grid">' +
        metric("기온", num(m.now && m.now.temp !== null ? m.now.temp : s.tmax, 0) + "<small>°C</small>",
          "최저 " + num(s.tmin, 0) + "° / 최고 " + num(s.tmax, 0) + "°", "🌡") +
        metric("체감", num(m.now && m.now.feels, 0) + "<small>°C</small>",
          m.now ? "습도 " + num(m.now.hum, 0) + "%" : "일 평균 기준", "🥶") +
        metric("수온", num(s.sst, 1) + "<small>°C</small>", s.sst !== null && s.sst <= 10 ? "저체온 주의" : "표층 수온", "🌊") +
        metric(m.now ? "바람 (현재)" : "바람 (일 평균)", num(m.now && m.now.wind !== null ? m.now.wind : s.windAvg, 1) + "<small>m/s</small>",
          compassMini(windDeg) + " " + esc(windDirLabel(m, windDeg)) + " · 최대 " + num(s.windMax, 1) + "m/s", "💨") +
        metric("돌풍", num(m.now && m.now.gust !== null ? m.now.gust : s.gustMax, 1) + "<small>m/s</small>",
          "최대 " + num(s.gustMax, 1) + "m/s" + ((s.gustMax || 0) >= 15 ? " · 주의" : " · 안정"), "🌪") +
        metric("파고", num(m.now && m.now.wave !== null ? m.now.wave : s.waveMax, 1) + "<small>m</small>",
          "파주기 " + num(s.period, 0) + "s · 파향 " + esc(waveDirTxt), "〰") +
        metric("기압", num(s.press, 0) + "<small>hPa</small>",
          s.pressTrend === null ? "추세 없음" : (s.pressTrend > 1 ? "↗ 상승 " + s.pressTrend.toFixed(1) :
            s.pressTrend < -1 ? "↘ 하강 " + s.pressTrend.toFixed(1) : "→ 유지"), "⏱") +
        metric("강수", num(s.pop, 0) + "<small>%</small>", "예상 " + num(s.rainSum, 1) + "mm", "☔") +
        metric("일출 · 일몰", (m.sun.sunrise || "-") + '<small class="sep">·</small>' + (m.sun.sunset || "-"), "구름 " + num(s.cloud, 0) + "% · UV " + num(s.uv, 1), "🌅") +
      "</div>" +
    "</article>";

    /* 시간별 */
    var hourlyHtml = '<article class="card">' +
      '<div class="sec-title"><span>🕒 시간대별</span><span class="mono">기온 · 바람 · 파고</span></div>' +
      '<div class="hourly">' +
      (m.hourly.length ? m.hourly.map(function (h, i) {
        var w = A.weatherInfo(h.code);
        var now = m.date === A.todayISO() && i === A.kstNow().getHours();
        return '<div class="hour' + (now ? " is-now" : "") + '">' +
          '<div class="h-time">' + h.time + "</div>" +
          '<div class="h-ico">' + w.emoji + "</div>" +
          '<div class="h-temp">' + num(h.temp, 0) + "°</div>" +
          '<div class="h-wind">' + num(h.wind, 1) + "m/s</div>" +
          '<div class="h-wave">' + num(h.wave, 1) + "m</div>" +
          "</div>";
      }).join("") : '<div class="status">시간별 자료가 없습니다.</div>') +
      "</div></article>";

    /* 7일 */
    var daysHtml = '<article class="card">' +
      '<div class="sec-title"><span>📅 7일 전망</span><span class="mono">안전 · 파고 · 물때</span></div>' +
      '<div class="days">' +
      m.days.map(function (d) {
        var w = A.weatherInfo(d.code);
        var sel = d.date === state.date;
        return '<button type="button" class="day' + (sel ? " is-active" : "") + '" data-day="' + d.date + '">' +
          '<div class="d-top"><span class="d-wd">' + A.weekdayKR(d.date) + '</span><span class="d-date">' +
            d.date.slice(5).replace("-", "/") + "</span></div>" +
          '<div style="display:flex;align-items:center;justify-content:space-between">' +
            '<span class="d-ico">' + w.emoji + '</span>' +
            '<span class="d-temp">' + num(d.tmin, 0) + '<span>/' + num(d.tmax, 0) + "</span></span>" +
          "</div>" +
          '<div class="d-meta"><span>🌊' + num(d.wave, 1) + "m</span><span>💨" + num(d.wind, 0) + "m/s</span></div>" +
          '<div class="d-meta"><span>' + (d.tide ? "조차 " + d.tide.rangeCm + "cm" : "-") + "</span><span>" + num(d.pop, 0) + "%</span></div>" +
          '<div class="d-safety ' + d.safety + '"></div>' +
        "</button>";
      }).join("") +
      "</div>" +
      (m.days.length ? "" : '<div class="status">7일 전망 자료가 없어요.</div>') +
      "</article>";

    /* 준비물 체크리스트(모드별 프리셋) + 알리익스프레스 장비 최저가 + 장비 검색 */
    var gearState = getGearState();
    var presetGroup = fishing ? "fishing" : "haerujil";
    var presetKeys = Object.keys(D.GEAR_MODES).filter(function (k) { return D.GEAR_MODES[k].mode === presetGroup; });
    var gearModeKey = presetKeys.indexOf(gearState.mode) >= 0 ? gearState.mode : presetKeys[0];
    var gearMode = D.GEAR_MODES[gearModeKey];
    var seasonKey = D.gearSeasonForDate(state.date);
    var season = D.GEAR_SEASONS[seasonKey] || D.GEAR_SEASONS.winter;
    var seasonMonth = Number(String(state.date).split("-")[1]) || (A.kstNow().getMonth() + 1);
    var gearItems = fishing ? D.FISHING_GEAR : season.items;
    var presetBtns = presetKeys.map(function (k) {
      var gm = D.GEAR_MODES[k];
      return '<button type="button" data-mode="' + esc(k) + '" role="tab" aria-selected="' + (gearModeKey === k) + '"' +
        (gearModeKey === k ? ' class="is-active"' : "") + ">" + gm.label + "</button>";
    }).join("");
    var gearBestHead = fishing
      ? '<div class="sec-title" style="margin-top:16px"><span>🎣 낚시 장비 최저가</span>' +
          '<span class="season-badge season-fishing" id="gearSeasonBadge" data-season="fishing">AliExpress</span></div>' +
        '<p class="gear-season-note muted small">바다낚시 추천 장비 ' + D.FISHING_GEAR.length + "종 · 알리익스프레스 제휴 최저가</p>"
      : '<div class="sec-title" style="margin-top:16px"><span>🌊 해루질 장비 최저가</span>' +
          '<span class="season-badge season-' + seasonKey + '" id="gearSeasonBadge" data-season="' + seasonKey + '">' + esc(season.label) + "</span></div>" +
        '<p class="gear-season-note muted small">' + seasonMonth + "월 선택 기준 · " + esc(season.monthsLabel) + " 추천 장비 " + season.items.length + "종 · 알리익스프레스 제휴 최저가</p>";
    var gearHtml = '<article class="card" id="gearCard">' +
      '<div class="sec-title"><span>🎒 ' + (fishing ? "낚시" : "해루질") + ' 준비물 체크리스트</span><span class="mono small" id="gearCount">' +
        gearCountTextFor(gearMode.items, gearState[gearModeKey]) + "</span></div>" +
      '<div class="gear-mode-bar">' +
        '<div class="seg' + (presetKeys.length > 2 ? " three" : "") + '" id="gearModeToggle" role="tablist" aria-label="' + (fishing ? "낚시 방식" : "해루질 방식") + ' 선택">' + presetBtns + "</div>" +
        '<p class="gear-mode-note muted small" id="gearModeNote">' + esc(gearMode.note) + "</p>" +
      "</div>" +
      '<div class="check-list" id="gearList">' + gearChecksHtml(gearMode.items, gearState[gearModeKey], gearModeKey) + "</div>" +
      '<div class="gear-best" id="gearBest">' +
        gearBestHead +
        '<p class="aff-note">ℹ️ ' + esc(D.AFFILIATE.disclosure) + " 가격·배송은 알리익스프레스에서 확인하세요.</p>" +
        '<form class="gear-search" id="gearSearchForm" role="search" autocomplete="off">' +
          '<input id="gearSearchInput" type="search" placeholder="' + (fishing ? "낚시 장비 검색 (예: 원투대, 스피닝릴, 에기)" : "해루질 장비 검색 (예: 가슴장화, 조과망, 수중랜턴)") + '" aria-label="장비 검색" />' +
          '<button class="btn btn-primary btn-sm" type="submit">검색</button>' +
        "</form>" +
        '<div class="gear-grid" id="gearGrid" data-season="' + (fishing ? "fishing" : seasonKey) + '">' + gearItems.map(function (g) {
          return '<div class="gear" data-key="' + esc(g.key) + '" data-q="' + esc(g.q) + '"><span class="g-ico">' + g.icon + "</span>" +
            '<span class="g-name">' + esc(g.name) + "</span>" +
            '<span class="g-why">' + esc(g.why) + "</span>" +
            '<a href="' + esc(D.gearLink(g)) + '" target="_blank" rel="noopener sponsored">최저가 보기 →</a></div>';
        }).join("") + "</div>" +
      "</div>" +
    "</article>";

    /* 안전 수칙 (모드별) */
    var safeRules = fishing ? D.FISHING_RULES : D.SAFETY_RULES;
    var rulesHtml = '<article class="card" id="rules">' +
      '<div class="sec-title"><span>' + (fishing ? "🛡 바다낚시 안전 수칙" : "🛡 해루질 안전 수칙") + '</span><span class="mono small">꼭 읽어 주세요</span></div>' +
      '<div class="rules">' + safeRules.map(function (r, i) {
        return '<div class="rule"><span class="r-num">' + (i + 1) + "</span><div><h4>" + esc(r.t) + "</h4>" +
          "<p>" + esc(r.d) + "</p></div></div>";
      }).join("") + "</div></article>";

    /* 물때 가이드 */
    var guideHtml = '<article class="card" id="guide">' +
      '<div class="sec-title"><span>📖 물때 보는 법</span></div>' +
      '<div class="prose">' +
        "<p><b>물때</b>는 음력과 조수 간만의 주기로 정해집니다. 보통 <b>사리(대조)</b>에는 만조와 간조의 차이가 가장 크고, <b>조금(소조)</b>에는 가장 작습니다. 갯벌 해루질은 조차가 큰 사리 물때가 유리합니다.</p>" +
        "<p>이 앱은 선택한 날짜의 <b>조차(만조 − 간조)</b>를 앞뒤 3일과 비교해 사리·중간·조금을 표시합니다. 절대적인 수치가 아니라 상대적인 분류이니, 옆 동네 물때표와 함께 보세요.</p>" +
        "<p><b>골든타임</b>은 간조 시각 전후 90분입니다. 물이 가장 낮을 때 갯벌이 넓게 드러나지만, 그때부터 다시 물이 차오르기 시작한다는 뜻이기도 합니다. 간조 30분 전 철수를 원칙으로 하세요.</p>" +
        "<p>안전 점수는 <b>파고 · 풍속 · 돌풍 · 강수확률 · 기온 · 수온 · 시정</b>을 종합해 0~100점으로 계산합니다. 80점 이상이면 좋음, 65점 이상 양호, 45점 이상 주의, 그 아래는 입수를 권하지 않습니다.</p>" +
        (fishing ? "<p><b>입질 타임</b>은 만조·간조 시각 전후 2시간을 금색으로 표시합니다. 물이 차오르는 <b>들물</b>과 빠지는 <b>날물</b>을 각각 초·중·끝 세 구간으로 나눠 흐름을 보여 주며, 물이 멈추는 만조·간조 정각보다 흐름이 살아나는 초들물·초날물에 입질이 집중되는 경향이 있습니다.</p>" +
          "<p><b>금어기·금지체장</b>은 수산자원관리법 시행령 별표와 해양수산부 고시를 바탕으로 오늘 날짜(또는 위에서 고른 날짜) 기준으로 표시합니다. 시·도지사 고시나 조례로 더 강화될 수 있으니 출조 전에 꼭 다시 확인하세요.</p>" : "") +
      "</div></article>";

    /* FAQ */
    var faqHtml = '<article class="card faq">' +
      '<div class="sec-title"><span>❓ 자주 묻는 질문</span></div>' +
      "<details><summary>물때표와 조위가 왜 조금 다른가요?</summary><p>국립해양조사원 물때표는 각 항의 관측값을 기반으로 하고, 이 앱은 Open-Meteo의 전지구 해수면 모델 값을 사용합니다. 수십 cm의 차이가 날 수 있어, 안전을 위해 여유 있게 판단하는 것이 좋습니다.</p></details>" +
      "<details><summary>예보가 없는 날짜는 어떻게 하나요?</summary><p>해양 예보는 약 7~10일 앞까지 제공됩니다. 그 이후 날짜는 조위·파고가 비어 있을 수 있습니다.</p></details>" +
      "<details><summary>인터넷 없이도 쓸 수 있나요?</summary><p>앱 화면은 오프라인에서도 열리지만, 날씨·조위는 실시간 데이터라 인터넷이 필요합니다. 한 번 조회한 값은 화면에 남아 있습니다.</p></details>" +
      "<details><summary>조과 기록은 어디에 저장되나요?</summary><p>사용 중인 브라우저(localStorage)에만 저장됩니다. 서버로 전송되지 않으며, CSV·JSON으로 백업할 수 있습니다.</p></details>" +
    "</article>";

    /* AdSense 광고 슬롯: assets/data.js의 ADSENSE에 실제 게시자·슬롯 ID가 있을 때만 표시.
       비어 있으면 화면에 아무것도 그리지 않습니다(나중에 ID만 넣으면 켜짐). */
    var adTop = adSlotHtml("sea-top", D.ADSENSE && D.ADSENSE.topSlot);
    var adBottom = adSlotHtml("sea-bottom", D.ADSENSE && D.ADSENSE.bottomSlot);

    var banHtml = fishing ? banCardHtml() : "";
    var windHtml = windCardHtml(m);
    $("#seaContent").innerHTML = heroHtml + winHtml + tideHtml + banHtml + metrics + windHtml + hourlyHtml + adTop +
      daysHtml + gearHtml + adBottom + rulesHtml + guideHtml + faqHtml;

    if (adTop || adBottom) {
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch (e) { /* AdSense 스크립트가 아직 없을 때 */ }
    }

    bindSeaActions();
  }

  /* AdSense 영역 HTML — 게시자 ID와 슬롯 ID가 모두 있을 때만 생성 */
  function adSlotHtml(side, slotId) {
    var cfg = D.ADSENSE || {};
    if (!cfg.client || !slotId) return "";
    return '<div class="ad-slot" data-ad="' + esc(side) + '">' +
      '<ins class="adsbygoogle" style="display:block" data-ad-client="' + esc(cfg.client) +
      '" data-ad-slot="' + esc(slotId) + '" data-ad-format="auto" data-full-width-responsive="true"></ins></div>';
  }
  function metric(label, value, sub, icon) {
    return '<div class="metric"><div class="metric-label">' + icon + " " + esc(label) + "</div>" +
      '<div class="metric-value">' + value + "</div>" +
      '<div class="metric-sub">' + sub + "</div></div>";
  }

  function compassMini(deg) {
    if (deg === null || deg === undefined) return "";
    return '<span class="compass"><svg viewBox="0 0 24 24" style="transform:rotate(' + A.windArrow(deg) + 'deg)">' +
      '<path d="M12 3 L16 18 L12 15 L8 18 Z" fill="var(--cyan)"/></svg></span>';
  }

  /* ---------------- 준비물 체크리스트 (모드별 프리셋) ----------------
     선택한 프리셋과 프리셋별 체크 상태를 localStorage(hj.gear)에 저장합니다.
     해루질: walking · skin / 바다낚시: casting · luring · float
     저장 형태: { mode: "walking"|"skin"|"casting"|"luring"|"float", walking: {키:true}, ... } */
  function getGearState() {
    var raw = getJSON(LS.gear, null);
    var st = { mode: "walking" };
    Object.keys(D.GEAR_MODES).forEach(function (k) { st[k] = {}; });
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      if (raw.mode && D.GEAR_MODES[raw.mode]) st.mode = raw.mode;
      Object.keys(D.GEAR_MODES).forEach(function (k) {
        if (raw[k] && typeof raw[k] === "object") st[k] = raw[k];
      });
    }
    return st;
  }

  function gearChecksHtml(items, checks, modeKey) {
    var done = checks || {};
    return items.map(function (g) {
      var on = !!done[g.key];
      return '<div class="check' + (on ? " done" : "") + '">' +
        '<input type="checkbox" id="gear-' + g.key + '" data-gear="' + g.key + '" data-preset="' + esc(modeKey || "") + '"' + (on ? " checked" : "") + " />" +
        '<label for="gear-' + g.key + '">' + g.icon + " " + esc(g.name) +
          '<div class="g-why muted">' + esc(g.why) + "</div></label></div>";
    }).join("");
  }

  function gearCountTextFor(items, checks) {
    var done = checks || {};
    var n = items.filter(function (g) { return !!done[g.key]; }).length;
    return n + "/" + items.length;
  }

  function bindGearChecks() {
    $$("#gearList [data-gear]").forEach(function (cb) {
      cb.onchange = function () {
        var st = getGearState();
        var key = cb.dataset.preset || st.mode;
        if (!D.GEAR_MODES[key]) return;
        if (!st[key] || typeof st[key] !== "object") st[key] = {};
        st[key][cb.dataset.gear] = cb.checked;
        setJSON(LS.gear, st);
        var row = cb.closest(".check");
        if (row) row.classList.toggle("done", cb.checked);
        var counter = $("#gearCount");
        if (counter) counter.textContent = gearCountTextFor(D.GEAR_MODES[key].items, st[key]);
      };
    });
  }

  function bindGearMode() {
    $$("#gearModeToggle [data-mode]").forEach(function (b) {
      b.onclick = function () {
        var st = getGearState();
        var next = b.dataset.mode;
        if (!D.GEAR_MODES[next] || st.mode === next) return;
        st.mode = next;
        setJSON(LS.gear, st);
        var mode = D.GEAR_MODES[next];
        $$("#gearModeToggle [data-mode]").forEach(function (x) {
          var on = x.dataset.mode === next;
          x.classList.toggle("is-active", on);
          x.setAttribute("aria-selected", on ? "true" : "false");
        });
        var note = $("#gearModeNote");
        if (note) note.textContent = mode.note;
        var list = $("#gearList");
        if (list) {
          list.innerHTML = gearChecksHtml(mode.items, st[next], next);
          bindGearChecks();
        }
        var counter = $("#gearCount");
        if (counter) counter.textContent = gearCountTextFor(mode.items, st[next]);
      };
    });
  }

  function bindSeaActions() {
    var favBtn = $("#favBtn");
    if (favBtn) {
      favBtn.onclick = function () {
        if (isFav(state.spot.lat, state.spot.lon)) {
          removeFav(state.spot.lat, state.spot.lon);
          toast("즐겨찾기에서 삭제했습니다.");
        } else {
          addFav({ name: state.spot.name, area: state.spot.area, lat: state.spot.lat, lon: state.spot.lon, id: state.spot.id || "" });
          toast("즐겨찾기에 저장했습니다.");
        }
        renderSea();
      };
    }

    bindGearChecks();
    bindGearMode();

    /* 부분 실패 경고 배너의 다시 시도 */
    var prb = $("#partialRetryBtn");
    if (prb) prb.onclick = function () { load(true); };

    /* 금어기·금지체장 카드: 어종 검색 + 상태 칩 */
    var banInput = $("#banSearchInput");
    if (banInput) {
      banInput.oninput = function () {
        state.banQuery = banInput.value.trim();
        var list = $("#banList");
        if (list) list.innerHTML = banItemsHtml();
      };
    }
    var banForm = $("#banSearchForm");
    if (banForm) {
      banForm.onsubmit = function (e) {
        e.preventDefault();
        if (banInput) state.banQuery = banInput.value.trim();
        var list = $("#banList");
        if (list) list.innerHTML = banItemsHtml();
      };
    }
    $$("#banClsChips [data-bancls]").forEach(function (b) {
      b.onclick = function () {
        state.banCls = b.dataset.bancls;
        $$("#banClsChips [data-bancls]").forEach(function (x) {
          x.classList.toggle("is-active", x.dataset.bancls === state.banCls);
        });
        var list = $("#banList");
        if (list) list.innerHTML = banItemsHtml();
      };
    });

    /* 시간대별 바람: 오늘이면 현재 시각이 가운데 근처에 보이도록 가로 스크롤을 맞춤 */
    var windScroll = $("#windScroll");
    if (windScroll) {
      var windNow = windScroll.querySelector(".w-hour.is-now");
      if (windNow) {
        var wr = windScroll.getBoundingClientRect(), cr = windNow.getBoundingClientRect();
        windScroll.scrollLeft += (cr.left - wr.left) - (windScroll.clientWidth - windNow.offsetWidth) / 2;
      }
    }

    /* 들물·날물 칩: 지금 구간이 보이도록 가로 스크롤을 맞춤 */
    var phaseBox = $("#phaseChips");
    var phaseNow = phaseBox ? phaseBox.querySelector(".phase-chip.is-now") : null;
    if (phaseBox && phaseNow) {
      var pr = phaseBox.getBoundingClientRect(), cr = phaseNow.getBoundingClientRect();
      if (cr.right > pr.right - 8 || cr.left < pr.left + 8) {
        phaseBox.scrollLeft += (cr.left - pr.left) - 12;
      }
    }

    var gearSearchForm = $("#gearSearchForm");
    if (gearSearchForm) {
      gearSearchForm.onsubmit = function (e) {
        e.preventDefault();
        var input = $("#gearSearchInput");
        var keyword = input ? input.value.trim() : "";
        if (!keyword) {
          toast("검색할 장비 이름을 적어 주세요. 예: 가슴장화");
          if (input) input.focus();
          return;
        }
        var url = D.gearSearchLink(keyword);
        var win = window.open(url, "_blank");
        if (win) {
          try { win.opener = null; } catch (err) { /* ignore */ }
        } else {
          location.href = url;
        }
        toast("‘" + keyword + "’ 알리익스프레스 검색을 새 창에서 엽니다.");
      };
    }

    $$("[data-day]", $("#seaContent")).forEach(function (b) {
      b.onclick = function () { setDate(b.dataset.day); };
    });

    var cfs = $("#catchFromSpot");
    if (cfs) cfs.onclick = function () {
      if (window.HJ_CATCH) window.HJ_CATCH.openSheet({
        spot: state.spot.name + (state.spot.area ? " · " + state.spot.area : ""),
        date: state.date,
        tide: (state.model && state.model.tideClass ? state.model.tideClass.label : "")
      });
    };

    var cctvBtn = $("#cctvFromSpot");
    if (cctvBtn) cctvBtn.onclick = function () {
      if (window.HJ_CCTV) window.HJ_CCTV.openSheet(state.spot);
    };

    var mfs = $("#mapFromSpot");
    if (mfs) mfs.onclick = function () {
      setView("map");
      if (window.HJ_MAP) {
        /* 중심만 옮기면 핀·패널이 안 뜨므로 focus로 핀과 상세 패널까지 표시 */
        if (window.HJ_MAP.focus) window.HJ_MAP.focus(state.spot.lat, state.spot.lon, state.spot.name, { zoom: 14, sub: state.spot.area || "" });
        else window.HJ_MAP.flyTo(state.spot.lat, state.spot.lon, 14);
      }
    };

    var sb = $("#shareBtn");
    if (sb) sb.onclick = function () { shareCurrent(); };
  }

  function shareCurrent() {
    var m = state.model;
    var parts = [state.spot.name, A.fmtDayLabel(state.date)];
    if (m) {
      if (m.tideClass && m.tideClass.rangeCm !== null && m.tideClass.rangeCm !== undefined) parts.push(m.tideClass.label);
      parts.push(m.safety.incomplete ? "판단 보류(자료 부족)" : m.safety.label + " " + m.safety.score + "점");
    }
    var text = parts.join(" · ");
    var url = location.href.split("#")[0] + "?lat=" + state.spot.lat.toFixed(4) + "&lon=" + state.spot.lon.toFixed(4) +
      "&name=" + encodeURIComponent(state.spot.name) + "&date=" + state.date;
    if (navigator.share) {
      navigator.share({ title: "해루질 올인원", text: text, url: url }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text + "\n" + url).then(function () {
        toast("링크를 복사했습니다.");
      }).catch(function () { toast(url); });
    } else {
      toast(url);
    }
  }

  /* ---------------- search ---------------- */
  var searchTimer = null;

  var SUGGEST_PREVIEW = 10;

  /* 검색 결과 목록(#suggest) 탭 처리
     - 목록은 원격 지오코딩 응답이 늦게 오면 innerHTML을 통째로 갈아 끼웁니다.
       손가락이 버튼을 누르고 있는 순간에 다시 그려지면 그 버튼이 DOM에서 사라져
       Android Chrome이 click을 보내지 않아 탭이 통째로 씹혔습니다(‘강구→강항’ 제보).
     - 그래서 ① 손가락/포인터가 목록 위에 있는 동안에는 다시 그리기를 미뤄 두고
       ② pointerdown에서 누른 항목을 기억했다가 pointerup에서 바로 선택하며
       ③ 뒤따라오는 click은 한 번만 처리합니다(두 번 선택 방지).
     - 항목을 고르면 검색창 입력 대기 타이머도 취소해, 곧바로 뜨는 옛 검색 결과가
       드롭다운을 다시 열지 않게 합니다. */
  var suggestView = { shown: [], items: null, opts: null };
  var suggestPress = null;      /* { id, x, y, t, kind, index, more } */
  var suggestPending = null;    /* { items, opts } — 누르는 동안 미뤄 둔 렌더 */
  var suggestLastCommit = 0;

  function renderSuggest(items, opts) {
    opts = opts || {};
    var box = $("#suggest");
    if (!box) return;
    /* 누르고 있는 동안 목록을 갈아 끼우지 않습니다 — 손을 뗀 뒤에 최신 결과로 다시 그립니다 */
    if (suggestPress) { suggestPending = { items: items, opts: opts }; return; }
    if (!items.length && !opts.searching) {
      box.innerHTML = '<div style="padding:12px;font-size:13px;color:var(--muted)">' +
        "‘" + esc(opts.query || "") + "’ 결과가 없습니다. 동네·항구·섬 이름이나 도로명·지번 주소를 적어 보세요." +
        '<br><span class="small">예: 구서동 · 송정 · 명선도 · 이동항 · 부산 금정구 중앙대로 1500 · 부산 기장군 일광읍 이천리 산 1-2</span></div>';
      box.hidden = false;
      return;
    }

    var ico = { "해변": "🏖", "항구": "⛵", "섬": "🏝", "곶": "🌅", "만": "🌊", "바위": "🪨",
      "마을": "🏘", "동네": "🏘", "행정": "🗺", "바다": "🌊",
      "방파제": "🌊", "선착장": "⛴", "주소": "📍", "장소": "📍" };
    var html = "";
    var shown = items;
    if (opts.searching && !items.length) {
      html = '<div style="padding:12px;font-size:13px;color:var(--muted)"><span class="spinner"></span> ‘' + esc(opts.query || "") + "’ " + (opts.address ? "주소로 위치를 찾는 중…" : "찾는 중…") + "</div>";
    } else {
      shown = opts.showAll ? items : items.slice(0, SUGGEST_PREVIEW);
      html = shown.map(function (s, i) {
        return '<button type="button" data-i="' + i + '">' +
          '<span class="s-ico">' + (ico[s.kind] || (s.id ? "슬" : "📍")) + "</span>" +
          '<span style="min-width:0"><span class="s-name">' + esc(s.name) + '</span>' +
          (s.kind ? ' <span class="s-kind">' + esc(s.kind) + "</span>" : "") +
          (s.approx ? ' <span class="s-approx">근사 위치</span>' : "") +
          '<br><span class="s-area">' + esc(s.area || "") +
          (s.dist !== undefined && s.dist !== null ? " · " + s.dist.toFixed(1) + "km" : "") + "</span>" +
          (s.approx ? '<br><span class="s-approx-line">📍 ' + esc(s.approxNote || "정확한 번지 대신 인근 지명으로 표시") + "</span>" : "") +
          "</span></button>";
      }).join("");
      if (items.length > SUGGEST_PREVIEW) {
        html += opts.showAll
          ? '<button type="button" class="s-more" data-more="less">접기</button>'
          : '<button type="button" class="s-more" data-more="all">결과 더 보기 (' + (items.length - SUGGEST_PREVIEW) + '개 더)</button>';
      }
      if (opts.pending) {
        html += '<div class="s-note"><span class="spinner"></span> 인터넷 지도에서 더 찾는 중…</div>';
      }
    }

    /* 검색 결과에서 가까운 바다 포인트 바로가기 */
    if (items.length && window.HJ_MAP_NOTE !== false && !(opts.searching && !items.length)) {
      var top = items[0];
      var near = nearbySpots(top.lat, top.lon, 3);
      if (near.length && near[0].km > 1.5) {
        html += '<div class="s-near"><span>‘' + esc(top.name) + "’ 근처 바다</span><div class='chips' style='padding:6px 0 2px'>" +
          near.map(function (n, i) {
            return '<button type="button" class="chip" data-near="' + i + '">🌊 ' + esc(n.spot.name) +
              ' <span class="small muted">' + n.km.toFixed(1) + "km</span></button>";
          }).join("") + "</div></div>";
      }
    }

    suggestView.shown = shown;
    suggestView.items = items;
    suggestView.opts = opts;
    box.innerHTML = html;
    box.hidden = false;
  }

  /* 누르는 동안 미뤄 둔 렌더를 손을 뗀 뒤 적용 */
  function applyDeferredSuggest() {
    var p = suggestPending;
    suggestPending = null;
    if (!p) return;
    var box = $("#suggest");
    if (box && box.hidden) return;   /* 그새 골라서 닫혔으면 다시 열지 않음 */
    renderSuggest(p.items, p.opts);
  }

  function suggestHit(target) {
    if (!target || !target.closest) return null;
    var b = target.closest("#suggest button");
    if (!b) return null;
    if (b.dataset.i !== undefined) return { kind: "i", index: Number(b.dataset.i) };
    if (b.dataset.more !== undefined) return { kind: "more", more: b.dataset.more };
    if (b.dataset.near !== undefined) return { kind: "near", index: Number(b.dataset.near) };
    return null;
  }

  function commitSuggestPick(p) {
    var view = suggestView;
    if (p.kind === "i") {
      var s = view.shown && view.shown[p.index];
      if (s) chooseSearchResult(s);
      return true;
    }
    if (p.kind === "near") {
      var top = view.items && view.items[0];
      if (top) {
        var n = nearbySpots(top.lat, top.lon, 3)[p.index];
        if (n) chooseSearchResult({ name: n.spot.name, area: n.spot.area + " · 바다", kind: "바다", lat: n.spot.lat, lon: n.spot.lon, id: n.spot.id });
        return true;
      }
      return false;
    }
    if (p.kind === "more") {
      if (!view.items || !view.opts) return false;
      var next = {};
      for (var k in view.opts) next[k] = view.opts[k];
      next.showAll = p.more === "all";
      suggestPending = null;
      renderSuggest(view.items, next);
      return true;
    }
    return false;
  }

  function bindSuggestPress() {
    var box = $("#suggest");
    if (!box || box.__hjPressBound) return;
    box.__hjPressBound = true;

    function down(target, x, y, id) {
      if (box.hidden || suggestPress) return;
      var hit = suggestHit(target);
      if (!hit) return;
      suggestPress = { id: id, x: x, y: y, t: Date.now(), kind: hit.kind, index: hit.index, more: hit.more };
    }
    function moved(x, y) {
      if (!suggestPress) return;
      /* 손가락을 끌어 목록을 스크롤한 것이면 선택하지 않습니다 */
      if (Math.abs(x - suggestPress.x) > 14 || Math.abs(y - suggestPress.y) > 14) {
        suggestPress = null;
        applyDeferredSuggest();
      }
    }
    function up() {
      var p = suggestPress;
      suggestPress = null;
      if (p && Date.now() - p.t <= 1500) {
        suggestLastCommit = Date.now();
        commitSuggestPick(p);
      }
      applyDeferredSuggest();
    }
    function cancel() {
      suggestPress = null;
      applyDeferredSuggest();
    }

    if (window.PointerEvent) {
      box.addEventListener("pointerdown", function (e) {
        if (e.button !== undefined && e.button > 0) return;
        down(e.target, e.clientX, e.clientY, e.pointerId);
      });
      window.addEventListener("pointermove", function (e) {
        if (suggestPress && e.pointerId === suggestPress.id) moved(e.clientX, e.clientY);
      }, true);
      window.addEventListener("pointerup", function (e) {
        if (!suggestPress || e.pointerId !== suggestPress.id) return;
        if (Math.abs(e.clientX - suggestPress.x) > 14 || Math.abs(e.clientY - suggestPress.y) > 14) { cancel(); return; }
        up();
      }, true);
      window.addEventListener("pointercancel", function (e) {
        if (suggestPress && e.pointerId === suggestPress.id) cancel();
      }, true);
    } else {
      box.addEventListener("touchstart", function (e) {
        var t = e.changedTouches && e.changedTouches[0];
        if (t) down(e.target, t.clientX, t.clientY, t.identifier);
      }, { passive: true });
      window.addEventListener("touchmove", function (e) {
        if (!suggestPress) return;
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          if (t.identifier === suggestPress.id) moved(t.clientX, t.clientY);
        }
      }, { passive: true });
      window.addEventListener("touchend", function (e) {
        if (!suggestPress) return;
        for (var i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === suggestPress.id) { up(); return; }
        }
      }, true);
      window.addEventListener("touchcancel", function () { if (suggestPress) cancel(); }, true);
      box.addEventListener("mousedown", function (e) {
        if (e.button === 0) down(e.target, e.clientX, e.clientY, "mouse");
      });
      window.addEventListener("mouseup", function () { if (suggestPress && suggestPress.id === "mouse") up(); }, true);
    }

    /* 데스크톱 클릭·키보드·보조기기용 (터치·포인터 선택은 위에서 이미 처리했으므로 한 번만) */
    box.addEventListener("click", function (e) {
      if (Date.now() - suggestLastCommit < 700) return;
      var hit = suggestHit(e.target);
      if (!hit) return;
      suggestLastCommit = Date.now();
      commitSuggestPick({ kind: hit.kind, index: hit.index, more: hit.more });
    });
  }

  function nearbySpots(lat, lon, n) {
    return D.SPOTS.map(function (s) {
      return { spot: s, km: D.haversine(lat, lon, s.lat, s.lon) };
    }).sort(function (a, b) { return a.km - b.km; }).slice(0, n || 3);
  }

  /* 검색 결과 선택: 바다 정보 갱신 + 지도에도 그 위치를 기억(핀·상세창까지) */
  function searchZoom(s) {
    if (s.source === "address") return 15;
    if (s.approx) return 14;
    if (s.kind === "바다" || s.kind === "항구" || s.kind === "해변" || s.kind === "방파제" || s.kind === "선착장") return 14;
    return 13;
  }

  function chooseSearchResult(s) {
    var box = $("#suggest");
    if (box) box.hidden = true;
    suggestPending = null;
    /* 선택한 뒤 늦게 도착한 원격 지오코딩 응답·입력 대기 타이머가 결과 목록을 다시 열지 않도록 */
    searchSeq++;
    clearTimeout(remoteTimer);
    clearTimeout(searchTimer);
    var q = $("#q");
    if (q) {
      q.value = s.name;
      /* 선택 직후 모바일 키보드를 내리고 검색창 포커스를 풀어 목록이 되살아나지 않게 */
      try { q.blur(); } catch (e) { /* ignore */ }
    }
    selectSpot({ name: s.name, area: s.area, lat: s.lat, lon: s.lon, id: s.id || "", fromGeocode: true,
      approx: !!s.approx, approxNote: s.approxNote || "", approxDetail: s.approxDetail || "" }, false);
    var z = searchZoom(s);
    if (window.HJ_MAP) {
      if (window.HJ_MAP.focus) window.HJ_MAP.focus(s.lat, s.lon, s.name, { zoom: z, sub: s.area || "" });
      else window.HJ_MAP.flyTo(s.lat, s.lon, z);
    }
    if (s.approx) toast("‘" + s.name + "’ 인근으로 표시합니다. " + (s.approxNote || "근사 위치입니다."));
  }

  /* 프리셋 스팟의 짧은 지역명을 정식 주소로 ("부산 기장" → "부산광역시 기장군") */
  var AREA_FULL = {
    "부산 기장": "부산광역시 기장군", "부산 수영": "부산광역시 수영구", "부산 해운대": "부산광역시 해운대구",
    "경남 거제": "경상남도 거제시", "경남 남해": "경상남도 남해군", "경남 통영": "경상남도 통영시",
    "경북 울진": "경상북도 울진군", "경북 포항": "경상북도 포항시",
    "강원 강릉": "강원특별자치도 강릉시", "강원 삼척": "강원특별자치도 삼척시",
    "강원 속초": "강원특별자치도 속초시", "강원 양양": "강원특별자치도 양양군",
    "경기 화성": "경기도 화성시", "인천 강화": "인천광역시 강화군", "인천 중구": "인천광역시 중구",
    "전남 신안": "전라남도 신안군", "전남 여수": "전라남도 여수시", "전남 완도": "전라남도 완도군",
    "전북 군산": "전북특별자치도 군산시", "전북 부안": "전북특별자치도 부안군",
    "제주 제주시": "제주특별자치도 제주시",
    "충남 보령": "충청남도 보령시", "충남 서천": "충청남도 서천군", "충남 태안": "충청남도 태안군"
  };
  function fullArea(a) { return AREA_FULL[a] || a; }

  /* 내장 색인 + 프리셋 스팟 */
  function localMatches(q) {
    var t = q.trim().replace(/\s+/g, "").toLowerCase();
    if (!t) return [];
    return D.SPOTS.filter(function (s) {
      var hay = (s.name + s.area + s.region + s.targets.join(" ")).replace(/\s+/g, "").toLowerCase();
      return hay.indexOf(t) !== -1;
    }).slice(0, 6).map(function (s) {
      return { name: s.name, area: fullArea(s.area) + " · 바다", kind: "바다", lat: s.lat, lon: s.lon, id: s.id, source: "spot" };
    });
  }

  function indexMatches(q) {
    if (!window.HJ_PLACES_SEARCH) return [];
    var t = String(q || "").replace(/[\s\-·.,()]/g, "");
    var kindOnly = /^(방파제|선착장|항구|어항|포구|해변|해수욕장|섬|마을|동네)$/.test(t);
    /* 예전에는 8개에서 잘려 대포항·외옹치 같은 항구·해변이 누락됐습니다. 넉넉히 받고
       화면에서 상위 8개 + ‘더 보기’로 나눠 보여 줍니다. */
    return window.HJ_PLACES_SEARCH.search(q, kindOnly ? 60 : 40);
  }

  function dedupeResults(list) {
    var out = [];
    list.forEach(function (r) {
      if (!r || !isFinite(r.lat) || !isFinite(r.lon)) return;
      var dup = out.some(function (o) {
        if (o.id && r.id && o.id === r.id) return true;
        return o.name === r.name && D.haversine(o.lat, o.lon, r.lat, r.lon) < 3;
      });
      if (!dup) out.push(r);
    });
    return out;
  }

  /* 종류 우선순위: 해변·항구·방파제·선착장 > 바다·섬·곶 > 동네·행정 > 마을·읍면 */
  var KIND_ORDER = { "해변": 0, "항구": 0, "방파제": 1, "선착장": 1, "바다": 2, "섬": 2, "곶": 2, "만": 2, "바위": 2,
    "동네": 3, "행정": 3, "마을": 4, "읍·면": 4 };
  function kindOrder(k) { var v = KIND_ORDER[k]; return v === undefined ? 2 : v; }
  var COASTAL_KINDS = { "해변": 1, "항구": 1, "방파제": 1, "선착장": 1 };

  function sortResults(list, q) {
    var t = q.trim().replace(/\s+/g, "").toLowerCase();
    var base = state.spot;
    /* 검색어 끝이 '항/포/해수욕장/동/리'면 그 종류를 먼저 보여 줍니다 */
    var wantKind = "";
    if (/(해수욕장|해수욕|해변)$/.test(t)) wantKind = "해변";
    else if (/방파제$/.test(t)) wantKind = "방파제";
    else if (/선착장$/.test(t)) wantKind = "선착장";
    else if (/(항구|어항|항|포구|포)$/.test(t)) wantKind = "항구";
    else if (/(읍|면)$/.test(t)) wantKind = "읍·면";
    else if (/(동|리)$/.test(t)) wantKind = "동네";
    function normName(x) {
      return String(x || "").toLowerCase().replace(/[\s\-·.,()]/g, "")
        .replace(/(해수욕장|해수욕|해수장|해변|해빈|백사장|방파제|선착장|등대|갯바위|포구|항구|어항|항|포)$/, "");
    }
    list.forEach(function (r, idx) {
      var nm = String(r.name).replace(/\s+/g, "").toLowerCase();
      var sc = 0;
      if (nm === t) sc += 60;
      else if (nm.indexOf(t) === 0) sc += 42;
      else if (nm.indexOf(t) !== -1) sc += 24;
      /* 접미사를 떼고 같은 이름(예: 축산항 ↔ 축산)이면 비슷하게 인정 */
      if (t.length >= 2 && normName(r.name) === normName(q)) sc += 26;
      if (wantKind && r.kind === wantKind) sc += 25;
      if (r.source === "spot") sc += 8;
      if (r.source === "index") sc += 6;
      var isCoast = !!COASTAL_KINDS[r.kind];
      if (r.kind === "바다") sc += 10;
      if (isCoast) sc += 12;
      else if (r.kind === "섬" || r.kind === "곶") sc += 4;
      /* 지역명이 결과의 소재지와 맞으면(예: ‘속초’ 검색 → 속초시 대포항) 종류를 우선해 올립니다 */
      var areaN = String(r.area || "").replace(/\s+/g, "").toLowerCase();
      if (t.length >= 2 && areaN.indexOf(t) !== -1) {
        if (isCoast) sc += 30;
        else if (r.kind === "바다") sc += 10;
        else if (r.kind === "마을" || r.kind === "읍·면") sc += 2;
        else sc += 6;
      }
      /* 가까운 곳을 훨씬 우선 — 서울/경북 동음 지명이 목포·부산 결과를 누르지 않도록 */
      var km = D.haversine(base.lat, base.lon, r.lat, r.lon);
      sc -= Math.min(40, km / 4);
      /* 주소 폴백(근사 위치) 결과는 맨 앞에 두고, api가 고른 순서(시·군·읍·면 일치)를 유지합니다 */
      if (r.approx) sc += 120 - Math.min(20, idx);
      r._sc = sc;
    });
    list.sort(function (a, b) {
      return b._sc - a._sc || kindOrder(a.kind) - kindOrder(b.kind) ||
        String(a.name).length - String(b.name).length ||
        (a.dist === undefined ? 0 : a.dist) - (b.dist === undefined ? 0 : b.dist);
    });
    return list;
  }

  var searchSeq = 0, remoteTimer = null;
  function isAddressQuery(q) {
    return A.looksLikeAddress ? A.looksLikeAddress(q) : /[0-9]/.test(String(q || ""));
  }

  function doSearch(q) {
    var query = q.trim();
    if (!query) return;
    var seq = ++searchSeq;

    /* 도로명·지번 주소(숫자 포함)는 내장 색인의 이름 맞추기보다 실제 주소 지오코딩을 먼저.
       다만 '신도1리항'·'청진2리항'처럼 번호가 든 항구·선착장 이름은 내장 색인에서 먼저 찾습니다(v2.0.3). */
    if (isAddressQuery(query)) {
      var prompt = dedupeResults(localMatches(query).concat(indexMatches(query))).filter(function (r) {
        return r.source === "index" && !r.approx;
      });
      prompt.forEach(function (r) {
        r.dist = D.haversine(state.spot.lat, state.spot.lon, r.lat, r.lon);
      });
      sortResults(prompt, query);
      if (prompt.length) renderSuggest(prompt, { query: query });
      else renderSuggest([], { query: query, searching: true, address: true });
      clearTimeout(remoteTimer);
      remoteTimer = setTimeout(function () {
        A.geocode(query).then(function (res) {
          if (seq !== searchSeq) return;
          var hits = dedupeResults(prompt.concat(res || []));
          if (!hits.length) hits = dedupeResults(localMatches(query).concat(indexMatches(query)));
          hits.forEach(function (r) {
            r.dist = D.haversine(state.spot.lat, state.spot.lon, r.lat, r.lon);
          });
          sortResults(hits, query);
          renderSuggest(hits, { query: query });
        });
      }, 0);
      return;
    }

    var instant = dedupeResults(localMatches(query).concat(indexMatches(query)));
    instant.forEach(function (r) { r.dist = D.haversine(state.spot.lat, state.spot.lon, r.lat, r.lon); });
    sortResults(instant, query);
    renderSuggest(instant, { query: query, pending: true, searching: !instant.length });

    clearTimeout(remoteTimer);
    remoteTimer = setTimeout(function () {
      A.geocode(query).then(function (res) {
        if (seq !== searchSeq) return;
        /* 내장 색인 결과를 먼저 두어 같은 이름·좌표의 원격 결과가 덮어쓰지 않게 */
        var merged = dedupeResults(instant.concat(res || []));
        merged.forEach(function (r) {
          if (r.dist === undefined) r.dist = D.haversine(state.spot.lat, state.spot.lon, r.lat, r.lon);
        });
        sortResults(merged, query);
        renderSuggest(merged, { query: query });
      });
    }, instant.length ? 450 : 0);
  }

  /* 「지도」 탭을 누른 순간, 검색창에 적어 둔 글자가 아직 선택되지 않았으면
     그 글자로 위치를 찾아 지도에 바로 잡아 줍니다. (입력만 하고 지도 탭을 누른 경우) */
  var mapSyncSeq = 0;
  function syncSearchBeforeMap() {
    var qEl = $("#q");
    if (!qEl) return;
    var q = qEl.value.trim();
    if (!q) return;
    if (q === state.spot.name) return;      /* 이미 선택한 검색 결과 */
    clearTimeout(searchTimer);
    clearTimeout(remoteTimer);
    var box = $("#suggest");
    if (box) box.hidden = true;
    searchSeq++;                             /* 늦게 도착한 검색 목록이 다시 뜨지 않게 */
    var mySeq = ++mapSyncSeq;

    var isAddr = isAddressQuery(q);
    if (!isAddr) {
      var instant = dedupeResults(localMatches(q).concat(indexMatches(q)));
      if (instant.length) {
        sortResults(instant, q);
        chooseSearchResult(instant[0]);
        return;
      }
    }
    toast("‘" + q + "’ 위치를 찾는 중…");
    A.geocode(q).then(function (res) {
      if (mySeq !== mapSyncSeq) return;
      var hits = dedupeResults(res || []);
      if (!hits.length) hits = dedupeResults(localMatches(q).concat(indexMatches(q)));
      if (!hits.length) {
        toast("‘" + q + "’ 위치를 찾지 못했습니다. 동네나 항구 이름으로 검색해 보세요.", true);
        return;
      }
      sortResults(hits, q);
      chooseSearchResult(hits[0]);
      if (!hits[0].approx) toast("‘" + hits[0].name + "’ 위치를 지도에 표시합니다.");
    });
  }

  function ui_isSeaVisible() {
    var v = document.getElementById("view-sea");
    return !!(v && v.classList.contains("is-active"));
  }

  function gps() {
    function fallback(msg) {
      toast(msg, true);
      setView("map");
      if (window.HJ_MAP) window.HJ_MAP.refresh();
    }

    if (!navigator.geolocation) {
      fallback("이 브라우저에서는 위치를 쓸 수 없습니다. 지도에서 원하는 위치를 눌러 주세요.");
      return;
    }

    toast("현재 위치를 확인하는 중…");
    var done = false;
    var timer = setTimeout(function () {
      if (done) return;
      done = true;
      fallback("위치를 확인하지 못했습니다. 지도에서 원하는 위치를 눌러 주세요.");
    }, 12000);

    navigator.geolocation.getCurrentPosition(function (pos) {
      if (done) return;
      done = true;
      clearTimeout(timer);

      var lat = pos.coords.latitude, lon = pos.coords.longitude;
      var coords = lat.toFixed(4) + ", " + lon.toFixed(4);
      var acc = pos.coords.accuracy ? Math.round(pos.coords.accuracy) + "m" : "";

      /* 1) 내 좌표 그대로 즉시 조회 — 가까운 프리셋 스팟으로 바꾸지 않습니다. */
      if (window.HJ_MAP && window.HJ_MAP.setMe) window.HJ_MAP.setMe(lat, lon, pos.coords.accuracy);
      selectSpot({
        name: "내 위치",
        area: "GPS " + coords + (acc ? " · ±" + acc : ""),
        lat: lat, lon: lon, id: ""
      }, false);
      if (window.HJ_MAP) {
        if (window.HJ_MAP.focus) window.HJ_MAP.focus(lat, lon, "내 위치", { zoom: 15, sub: "GPS " + coords + (acc ? " · ±" + acc : "") });
        else window.HJ_MAP.flyTo(lat, lon, 15);
      }

      /* 2) 역지오코딩으로 한국어 지명을 붙입니다(실패해도 좌표는 그대로 유지) */
      A.reverseGeocode(lat, lon).then(function (rev) {
        var sp = state.spot;
        if (!rev || !rev.name) return;
        if (Math.abs(sp.lat - lat) > 1e-6 || Math.abs(sp.lon - lon) > 1e-6) return;
        var area2 = (rev.area ? rev.area + " · " : "") + "내 위치 " + coords + (acc ? " ±" + acc : "");
        selectSpot({
          name: rev.name,
          area: area2,
          lat: lat, lon: lon, id: ""
        }, false);
        if (window.HJ_MAP && window.HJ_MAP.focus) window.HJ_MAP.focus(lat, lon, rev.name, { zoom: 15, sub: area2 });
        toast("현재 위치: " + rev.name);
      });
    }, function (err) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      var msg = err && err.code === 1
        ? "위치 권한이 꺼져 있습니다. 브라우저 설정에서 허용하거나, 지도에서 원하는 위치를 눌러 주세요."
        : "현재 위치를 가져오지 못했습니다. 지도에서 원하는 위치를 눌러 주세요.";
      fallback(msg);
    }, { enableHighAccuracy: true, timeout: 11000, maximumAge: 0 });
  }

  /* ---------------- saved points ---------------- */
  function renderSavedPoints() {
    var box = $("#mapSaved");
    if (!box) return;
    var favs = getFavs();
    if (!favs.length) {
      box.innerHTML = '<div class="muted small" style="padding:8px 2px">아직 저장한 지점이 없습니다. 지도에서 지점을 찍고 <b>즐겨찾기 저장</b>을 눌러 보세요.</div>';
      return;
    }
    box.innerHTML = favs.map(function (f, i) {
      return '<div class="saved-item">' +
        '<span>📌</span><span style="min-width:0"><span class="s-name">' + esc(f.name) + "</span><br>" +
        '<span class="s-coord">' + esc(f.area || "") + " · " + f.lat.toFixed(4) + ", " + f.lon.toFixed(4) + "</span></span>" +
        '<button class="btn btn-ghost btn-sm" data-goto="' + i + '">보기</button>' +
        '<button class="btn btn-ghost btn-sm" data-del="' + i + '">✕</button>' +
      "</div>";
    }).join("");

    $$("#mapSaved [data-goto]").forEach(function (b) {
      b.onclick = function () {
        var f = favs[Number(b.dataset.goto)];
        selectSpot({ name: f.name, area: f.area, lat: f.lat, lon: f.lon, id: f.id || "" }, true);
        setView("sea");
      };
    });
    $$("#mapSaved [data-del]").forEach(function (b) {
      b.onclick = function () {
        var f = favs[Number(b.dataset.del)];
        removeFav(f.lat, f.lon);
        toast("삭제했습니다.");
      };
    });
  }

  /* ---------------- URL params ---------------- */
  function readParams() {
    try {
      var p = new URLSearchParams(location.search);
      var lat = parseFloat(p.get("lat"));
      var lon = parseFloat(p.get("lon"));
      var name = p.get("name");
      var date = p.get("date");
      var md = p.get("mode");
      if (md === "fishing" || md === "haerujil") state.mode = md;
      if (isFinite(lat) && isFinite(lon)) {
        state.spot = { name: name || "공유 지점", area: "", lat: lat, lon: lon, id: "" };
      }
      if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) state.date = date;
      /* PWA 홈화면 바로가기: index.html#map · #catch */
      var hash = String(location.hash || "").replace(/^#/, "").toLowerCase();
      if (hash === "map" || hash === "catch" || hash === "train") state.initialView = hash;
      return !!state.spot;
    } catch (e) { return false; }
  }

  /* ---------------- modal history (안드로이드 뒤로가기 = 시트 닫기) ---------------- */
  var modals = {};
  function modalOpened(id, closeFn) {
    if (modals[id]) { modals[id].close = closeFn; return; }
    modals[id] = { close: closeFn, pushed: false };
    try {
      history.pushState({ hjModal: id }, "");
      modals[id].pushed = true;
    } catch (e) { /* ignore */ }
  }
  function modalClosed(id) {
    var m = modals[id];
    if (!m) return;
    delete modals[id];
    if (m.pushed) {
      try { history.back(); } catch (e) { /* ignore */ }
    }
  }
  window.addEventListener("popstate", function (e) {
    var st = e.state || {};
    Object.keys(modals).forEach(function (id) {
      if (st.hjModal === id) return;
      var m = modals[id];
      delete modals[id];
      try { m.close(true); } catch (err) { /* ignore */ }
    });
  });

  /* ---------------- init ---------------- */
  function init() {
    state.theme = getJSON(LS.theme, "dark") === "light" ? "light" : "dark";
    state.base = getJSON(LS.base, "sat") === "osm" ? "osm" : "sat";
    state.mode = getJSON(LS.mode, "haerujil") === "fishing" ? "fishing" : "haerujil";
    applyTheme();

    var last = getJSON(LS.last, null);
    if (last && isFinite(last.lat)) {
      state.spot = {
        name: last.name || "저장 지점", area: last.area || "",
        lat: last.lat, lon: last.lon, id: last.id || ""
      };
    }
    readParams();
    applyMode();
    $$("#modeToggle [data-mode]").forEach(function (b) {
      b.onclick = function () { setMode(b.dataset.mode); };
    });

    $("#themeBtn").onclick = function () {
      state.theme = state.theme === "dark" ? "light" : "dark";
      setJSON(LS.theme, state.theme);
      applyTheme();
    };

    $$(".tabbar .tab").forEach(function (b) {
      b.onclick = function () {
        if (b.dataset.view === "map") syncSearchBeforeMap();
        setView(b.dataset.view);
      };
    });

    renderRegionChips();
    renderSpotChips();
    renderDateChips();
    renderSavedPoints();

    $("#gpsBtn").onclick = openMapPicker;

    /* PWA 설치 버튼 */
    var deferredPrompt = null;
    var installBtn = $("#installBtn");
    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault();
      deferredPrompt = e;
      if (installBtn) installBtn.hidden = false;
    });
    if (installBtn) {
      installBtn.onclick = function () {
        if (!deferredPrompt) {
          toast("브라우저 메뉴에서 ‘홈 화면에 추가’를 선택하세요.");
          return;
        }
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function () {
          deferredPrompt = null;
          installBtn.hidden = true;
        }).catch(function () {});
      };
    }
    window.addEventListener("appinstalled", function () {
      if (installBtn) installBtn.hidden = true;
    });

    $("#searchForm").onsubmit = function (e) {
      e.preventDefault();
      var q = $("#q").value.trim();
      if (!q) return;
      if (isAddressQuery(q)) { doSearch(q); return; }
      var instant = dedupeResults(localMatches(q).concat(indexMatches(q)));
      if (instant.length === 1) {
        $("#suggest").hidden = true;
        chooseSearchResult(instant[0]);
      } else {
        doSearch(q);
      }
    };

    var qInput = $("#q");
    qInput.addEventListener("input", function () {
      clearTimeout(searchTimer);
      var v = qInput.value.trim();
      if (v.length < 1) { $("#suggest").hidden = true; suggestPending = null; return; }
      searchTimer = setTimeout(function () { doSearch(v); }, 260);
    });
    qInput.addEventListener("focus", function () {
      if (qInput.value.trim()) doSearch(qInput.value.trim());
    });
    bindSuggestPress();
    function closeSuggestOutside(e) {
      if (!e.target || !e.target.closest || !e.target.closest(".search-wrap")) {
        suggestPending = null;
        $("#suggest").hidden = true;
      }
    }
    document.addEventListener("click", closeSuggestOutside);
    /* 터치에서는 click보다 pointerdown이 먼저 오므로 목록 밖을 누르는 즉시 닫습니다 */
    document.addEventListener("pointerdown", function (e) {
      if (!suggestPress) closeSuggestOutside(e);
    }, true);

    $("#mapClearBtn").onclick = function () {
      if (!getFavs().length) return;
      if (!confirm("저장한 포인트를 모두 삭제할까요?")) return;
      setJSON(LS.favs, []);
      renderSavedPoints();
      renderSpotChips();
      toast("모두 삭제했습니다.");
    };

    /* 푸터 앵커(#guide · #rules): 다른 탭에 있어도 바다 탭으로 전환한 뒤 이동 */
    $$(".site-foot a[href^='#']").forEach(function (a) {
      a.addEventListener("click", function (e) {
        var id = String(a.getAttribute("href") || "").replace(/^#/, "");
        if (id !== "guide" && id !== "rules") return;
        e.preventDefault();
        var go = function () {
          var el = document.getElementById(id);
          if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
          try { history.replaceState(history.state, "", location.pathname + location.search); } catch (err) { /* ignore */ }
        };
        if (ui_isSeaVisible()) { go(); return; }
        setView("sea", { noScroll: true });
        setTimeout(go, 80);
      });
    });

    if (window.HJ_MAP) window.HJ_MAP.init({ state: state, onPick: setSpotFromPoint });

    var lastW = window.innerWidth;
    var rz;
    window.addEventListener("resize", function () {
      clearTimeout(rz);
      rz = setTimeout(function () {
        if (Math.abs(window.innerWidth - lastW) < 40) return;
        lastW = window.innerWidth;
        if (state.model && ui_isSeaVisible()) renderSea();
        if (window.HJ_MAP) window.HJ_MAP.refresh();
      }, 250);
    });

    load(true);
    if (state.initialView && state.initialView !== "sea") {
      setView(state.initialView);
      if (state.initialView === "map") {
        setTimeout(function () { if (window.HJ_MAP) window.HJ_MAP.refresh(true); }, 0);
      }
    }

    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      /* 2026-12-16: sw.js는 이제 네트워크 우선이라, 배포 후 폰에서도 최신 파일이 열립니다. */
      navigator.serviceWorker.register("sw.js").catch(function () {});

      /* 새 워커가 제어권을 가져가면 한 번만 새로고침 (이미 제어 중이던 페이지에서만) */
      var hadController = !!navigator.serviceWorker.controller;
      var lastReload = 0;
      try { lastReload = Number(sessionStorage.getItem("haerujil.swReloadedAt") || 0); } catch (e) { lastReload = 0; }
      if (hadController) navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (window.__hjControllerReloaded) return;
        if (Date.now() - lastReload < 15000) return;
        window.__hjControllerReloaded = true;
        try { sessionStorage.setItem("haerujil.swReloadedAt", String(Date.now())); } catch (e) {}
        location.reload();
      });
    }
  }

  /* ---------------- expose for other modules ---------------- */
  window.HJ = {
    $: $, $$: $$, esc: esc, toast: toast, beep: beep,
    state: state,
    getFavs: getFavs, addFav: addFav, isFav: isFav,
    setView: setView,
    modalOpened: modalOpened, modalClosed: modalClosed,
    setSpotFromPoint: setSpotFromPoint,
    selectSpot: selectSpot,
    gps: gps,
    fmtDayLabel: A.fmtDayLabel
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
