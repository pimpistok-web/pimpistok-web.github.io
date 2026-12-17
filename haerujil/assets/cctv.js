/* =========================================================
   해루질 올인원 — 인근 CCTV 바로보기
   ---------------------------------------------------------
   공공기관이 실제로 공개하고 있는 CCTV·라이브 페이지만 연결합니다.
   (2026-12-17 확인)
   · 해양수산부 연안포털 「연안침식모니터링 영상」 — 전국 37개 해변 실시간 카메라
     https://coast.mof.go.kr/coastScene/coastMediaService.do
   · 국토교통부 국가교통정보센터(ITS) 교통지도 — 전국 도로 CCTV 레이어
     https://www.its.go.kr/
   · YouTube 검색 — 해당 지명의 바다 라이브·영상 (검색어는 선택한 지점에서 만듭니다)
     https://www.youtube.com/results?search_query=...
   ========================================================= */
(function () {
  "use strict";

  /* 연안포털 연안침식모니터링 '해변목록' (2026-12-17 페이지 확인) */
  var BEACHES = [
    "고래불", "구조라", "남항진", "상주", "전촌·나정", "강문", "경포", "소돌",
    "염전", "영진", "공현진", "교암", "봉포", "초도", "선유도", "하맹방",
    "대천", "원평", "신양", "중문", "영랑", "대광", "방아머리", "장골",
    "정자", "진하", "월송정", "꽃지", "만리포", "송도", "해운대", "봉평",
    "금음리", "대반동", "온동", "장사", "문암·초곡"
  ];

  var URLS = {
    coast: "https://coast.mof.go.kr/coastScene/coastMediaService.do",
    its: "https://www.its.go.kr/",
    yt: "https://www.youtube.com/results?search_query="
  };
  /* YouTube '라이브' 필터 (검색 필터 코드) */
  var YT_LIVE = "&sp=EgJAAQ%3D%3D";

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return window.HJ && HJ.esc ? HJ.esc(s) : String(s == null ? "" : s); }
  function toast(msg) { if (window.HJ && HJ.toast) HJ.toast(msg); }

  function norm(s) {
    return String(s || "")
      .replace(/[\s·・,]/g, "")
      .replace(/해수욕장|해수욕|해변|해빈|바닷가|백사장/g, "");
  }

  /* 선택한 지점 → 연안포털 해변 이름 (없으면 null)
     - 이름이 같으면 확정(exact)
     - 이름 안에 해변 이름이 들어 있을 때(3자 이상)도 인정 (‘대천해수욕장’ → ‘대천’)
       두 글자 이름은 다른 해변 이름 안에 우연히 들어가기 쉬워(‘송정’ ⊂ ‘월송정’) 부분 일치를 쓰지 않습니다. */
  function hits(needle, hay) {
    if (!needle || !hay) return false;
    if (needle === hay) return true;
    return needle.length >= 3 && hay.indexOf(needle) !== -1;
  }

  function matchBeach(spot) {
    var name = norm(spot && spot.name);
    var i, b;
    if (name.length >= 2) {
      for (i = 0; i < BEACHES.length; i++) {
        b = norm(BEACHES[i]);
        if (hits(name, b) || hits(b, name)) return { name: BEACHES[i], exact: true };
      }
    }
    /* 지점 이름으로 못 찾으면 지역명(예: 부산 해운대)으로 한 번 더 */
    var areaParts = String((spot && spot.area) || "").split(/\s+/).filter(Boolean);
    for (var p = 0; p < areaParts.length; p++) {
      var a = norm(areaParts[p]);
      if (a.length < 2) continue;
      for (i = 0; i < BEACHES.length; i++) {
        b = norm(BEACHES[i]);
        if (hits(a, b) || hits(b, a)) return { name: BEACHES[i], exact: false };
      }
    }
    return null;
  }

  /* 지역명 한 조각 (부산 해운대 → 해운대, 충남 태안 → 태안) */
  function cityOf(spot) {
    var t = tokensOf(spot && spot.area);
    return t.length > 1 ? t[1] : (t[0] || "");
  }

  /* '내 위치', '지도에서 찍은 위치', 거리·좌표 같은 꾸밈말은 검색어에서 뺀다 */
  var NOISE = /^(내|위치|지도에서|찍은|공유|지점|부근|선택한|GPS|바다|해변|해수욕장|약|약간)$/;

  function tokensOf(s) {
    return String(s || "").split(/[\s·・,()]+/).filter(function (t) {
      if (!t) return false;
      if (NOISE.test(t)) return false;
      if (/^[\d.,±+\-]+$/.test(t)) return false;        /* 숫자·좌표 */
      if (/^[\d.]+(km|m)$/i.test(t)) return false;       /* 거리 */
      return true;
    });
  }

  function isGenericName(n) {
    return !n || /^[\d.,\s±]+$/.test(n) || /선택한 위치|공유 지점|내 위치|지도에서/.test(n);
  }

  /* YouTube 검색어: 지역 + 지점 + 바다 실시간 (앞 두 낱말만, 너무 길면 결과가 줄어듭니다) */
  function queryFor(spot) {
    var rawName = String((spot && spot.name) || "").trim();
    var nameToks = isGenericName(rawName) ? [] : tokensOf(rawName.replace(/[·・]/g, " "));
    var city = cityOf(spot);

    var toks = [];
    if (city) toks.push(city);
    nameToks.forEach(function (t) { if (toks.indexOf(t) === -1) toks.push(t); });
    toks = toks.slice(0, 2);
    if (!toks.length) toks.push("바다");

    var q = toks.join(" ");
    return /바다$/.test(q) ? q + " 실시간" : q + " 바다 실시간";
  }

  function links(spot) {
    spot = spot || {};
    var beach = matchBeach(spot);
    var q = queryFor(spot);
    var area = String(spot.area || "").replace(/\s+/g, " ").trim();
    var region = area ? area + " 부근" : "이 지점";

    return [
      {
        key: "beach",
        icon: "🏖",
        title: "해변·해수욕장 CCTV",
        src: "해양수산부 연안포털",
        url: URLS.coast,
        hint: beach
          ? "목록에서 ‘" + beach.name + "’ 고르기" + (beach.exact ? "" : " (같은 지역 해변)")
          : "전국 37개 해변 중 가까운 곳 고르기"
      },
      {
        key: "road",
        icon: "🛣",
        title: "도로 · 해안도로 CCTV",
        src: "국토교통부 국가교통정보센터",
        url: URLS.its,
        hint: region + " 지도 확대 → CCTV 표시"
      },
      {
        key: "yt",
        icon: "▶",
        title: "유튜브 라이브 · 영상",
        src: "YouTube",
        url: URLS.yt + encodeURIComponent(q),
        hint: "‘" + q + "’ 검색 결과",
        alt: {
          label: "지금 방송 중인 것만",
          url: URLS.yt + encodeURIComponent(q) + YT_LIVE
        }
      }
    ];
  }

  /* ---------------- sheet ---------------- */
  var current = null;

  function closeSheet() {
    var sheet = $("#cctvSheet");
    if (sheet) sheet.hidden = true;
    document.body.style.overflow = "";
    current = null;
  }

  function rowHtml(it) {
    return '<a class="cctv-item" href="' + esc(it.url) + '" target="_blank" rel="noopener noreferrer"' +
      ' data-cctv="' + esc(it.key) + '">' +
      '<span class="cctv-ico" aria-hidden="true">' + it.icon + "</span>" +
      '<span class="cctv-txt"><b>' + esc(it.title) + "</b><small>" + esc(it.hint) + "</small>" +
      '<em>' + esc(it.src) + "</em></span>" +
      '<span class="cctv-go" aria-hidden="true">열기 ›</span>' +
      "</a>" +
      (it.alt ? '<a class="cctv-alt" href="' + esc(it.alt.url) + '" target="_blank" rel="noopener noreferrer">' +
        esc(it.alt.label) + " ›</a>" : "");
  }

  function openSheet(spot) {
    var sheet = $("#cctvSheet");
    if (!sheet) return;
    current = spot || (window.HJ && HJ.state ? HJ.state.spot : {}) || {};

    var name = String(current.name || "").trim() || "선택한 지점";
    var sub = String(current.area || "").trim();
    var coords = (isFinite(current.lat) && isFinite(current.lon))
      ? Number(current.lat).toFixed(5) + ", " + Number(current.lon).toFixed(5)
      : "";

    $("#cctvSheetTitle").textContent = "📹 " + name + " 인근 CCTV";
    $("#cctvSheetSub").textContent = [sub, coords].filter(Boolean).join(" · ") || "지금 바다·도로 상황 보기";
    $("#cctvList").innerHTML = links(current).map(rowHtml).join("");

    var copy = $("#cctvCopy");
    if (copy) {
      copy.hidden = !coords;
      copy.onclick = function () {
        var done = function () { toast("좌표 " + coords + " 를 복사했습니다. CCTV 사이트 검색창에 붙여 넣으세요."); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(coords).then(done).catch(function () { toast(coords); });
        } else {
          toast(coords);
        }
      };
    }

    sheet.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function init() {
    $$("[data-close]").forEach(function (b) {
      if (b.dataset.close === "cctvSheet") b.onclick = closeSheet;
    });
    var sheet = $("#cctvSheet");
    if (sheet) sheet.addEventListener("click", function (e) { if (e.target === sheet) closeSheet(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && sheet && !sheet.hidden) closeSheet();
    });
  }

  window.HJ_CCTV = { openSheet: openSheet, close: closeSheet, links: links, queryFor: queryFor, matchBeach: matchBeach };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
