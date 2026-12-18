/* =========================================================
   해루질 올인원 — 인근 CCTV 바로보기
   ---------------------------------------------------------
   공공기관이 실제로 공개하고 있는 CCTV·지도 페이지만 연결합니다.
   (2026-12-17 확인)
   · 해양수산부 연안포털 「연안침식모니터링 영상」 — 전국 37개 해변 실시간 카메라
     해변마다 code가 있고, 화면의 해변목록 버튼이 showCamera(code)를 부릅니다.
     목록·code는 https://coast.mof.go.kr/coastScene/coastMediaService.do 에서 확인.
     ※ 주소의 ?code= 값은 서버가 읽지 않습니다(같은 화면이 열림). 그래서 해변 칩을
       누르면 연안포털을 열고, 그 화면 해변목록에서 같은 이름을 한 번 더 누르도록
       안내합니다. code는 사이트가 나중에 지원할 때를 위해 함께 넘깁니다.
   · 네이버 지도 — https://m.map.naver.com/map?lng=<경도>&lat=<위도>&zoom=15
     (map.naver.com/p?c=... 형식은 지금 위경도를 무시하고 기본 위치로 열려서 쓰지 않음)
   · 카카오맵 — https://map.kakao.com/link/map/<이름>,<위도>,<경도>
   · 국립해양조사원 바다누리 — https://www.khoa.go.kr/oceandata/oceaninfo/map.do
     (해무종합정보 CCTV·실시간 해양관측 지도)
   · 국토교통부 국가교통정보센터(ITS) 교통지도 — 전국 도로 CCTV 레이어
     https://www.its.go.kr/
   · YouTube 검색 — 해당 지명의 바다 라이브·영상 (검색어는 선택한 지점에서 만듭니다)
     https://www.youtube.com/results?search_query=...
   ========================================================= */
(function () {
  "use strict";

  /* 연안포털 연안침식모니터링 '해변목록' 37곳 (code = 사이트 해변 코드, 2026-12-17 확인) */
  var BEACHES = [
    { code: 57, name: "공현진", city: "강원 고성", region: "동해" },
    { code: 58, name: "교암", city: "강원 고성", region: "동해" },
    { code: 59, name: "봉포", city: "강원 고성", region: "동해" },
    { code: 60, name: "초도", city: "강원 고성", region: "동해" },
    { code: 69, name: "영랑", city: "강원 속초", region: "동해" },
    { code: 87, name: "장사", city: "강원 속초", region: "동해" },
    { code: 4, name: "남항진", city: "강원 강릉", region: "동해" },
    { code: 51, name: "강문", city: "강원 강릉", region: "동해" },
    { code: 52, name: "경포", city: "강원 강릉", region: "동해" },
    { code: 53, name: "소돌", city: "강원 강릉", region: "동해" },
    { code: 54, name: "염전", city: "강원 강릉", region: "동해" },
    { code: 55, name: "영진", city: "강원 강릉", region: "동해" },
    { code: 62, name: "하맹방", city: "강원 삼척", region: "동해" },
    { code: 65, name: "원평", city: "강원 삼척", region: "동해" },
    { code: 88, name: "문암·초곡", city: "강원 삼척", region: "동해" },
    { code: 76, name: "월송정", city: "경북 울진", region: "동해" },
    { code: 82, name: "봉평", city: "경북 울진", region: "동해" },
    { code: 84, name: "금음리", city: "경북 울진", region: "동해" },
    { code: 0, name: "고래불", city: "경북 영덕", region: "동해" },
    { code: 17, name: "전촌·나정", city: "경북 경주", region: "동해" },
    { code: 74, name: "정자", city: "울산", region: "동해" },
    { code: 75, name: "진하", city: "울산", region: "동해" },
    { code: 80, name: "송도", city: "부산", region: "남해" },
    { code: 81, name: "해운대", city: "부산", region: "남해" },
    { code: 2, name: "구조라", city: "경남 거제", region: "남해" },
    { code: 9, name: "상주", city: "경남 남해", region: "남해" },
    { code: 86, name: "온동", city: "전남 광양", region: "남해" },
    { code: 73, name: "장골", city: "인천 옹진", region: "서해" },
    { code: 72, name: "방아머리", city: "경기 안산", region: "서해" },
    { code: 78, name: "꽃지", city: "충남 태안", region: "서해" },
    { code: 79, name: "만리포", city: "충남 태안", region: "서해" },
    { code: 63, name: "대천", city: "충남 보령", region: "서해" },
    { code: 61, name: "선유도", city: "전북 군산", region: "서해" },
    { code: 71, name: "대광", city: "전남 신안", region: "서해" },
    { code: 85, name: "대반동", city: "전남 목포", region: "서해" },
    { code: 66, name: "신양", city: "제주 서귀포", region: "제주" },
    { code: 67, name: "중문", city: "제주 서귀포", region: "제주" }
  ];

  var REGIONS = ["전체", "동해", "남해", "서해", "제주"];
  /* 해변목록을 지역 순서대로 묶어 보여 줄 때 쓰는 시·군 순서 (북 → 남) */
  var CITY_ORDER = [
    "강원 고성", "강원 속초", "강원 강릉", "강원 삼척", "경북 울진", "경북 영덕", "경북 경주", "울산",
    "부산", "경남 거제", "경남 남해", "전남 광양",
    "인천 옹진", "경기 안산", "충남 태안", "충남 보령", "전북 군산", "전남 신안", "전남 목포",
    "제주 서귀포"
  ];

  var URLS = {
    coast: "https://coast.mof.go.kr/coastScene/coastMediaService.do",
    naver: "https://m.map.naver.com/map",
    kakao: "https://map.kakao.com/link/map/",
    khoa: "https://www.khoa.go.kr/oceandata/oceaninfo/map.do",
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
      .replace(/해수욕장|해수욕|해변|해빈|바닷가|백사장|방파제|선착장/g, "");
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
        b = norm(BEACHES[i].name);
        if (hits(name, b) || hits(b, name)) return { name: BEACHES[i].name, city: BEACHES[i].city, code: BEACHES[i].code, exact: true };
      }
    }
    /* 지점 이름으로 못 찾으면 지역명(예: 부산 해운대)으로 한 번 더 */
    var areaParts = String((spot && spot.area) || "").split(/\s+/).filter(Boolean);
    for (var p = 0; p < areaParts.length; p++) {
      var a = norm(areaParts[p]);
      if (a.length < 2) continue;
      for (i = 0; i < BEACHES.length; i++) {
        b = norm(BEACHES[i].name);
        if (hits(a, b) || hits(b, a)) return { name: BEACHES[i].name, city: BEACHES[i].city, code: BEACHES[i].code, exact: false };
      }
    }
    return null;
  }

  /* 권역: 지점에 적힌 권역(서해·남해·동해·제주)을 먼저 쓰고, 없으면 좌표로 판단 */
  function regionOf(spot) {
    var r = String((spot && spot.region) || "");
    if (REGIONS.indexOf(r) > 0) return r;
    var lat = Number(spot && spot.lat), lon = Number(spot && spot.lon);
    if (!isFinite(lat) || !isFinite(lon)) return "전체";
    if (lat < 33.8 && lon < 127.1) return "제주";
    if (lon >= 129.28) return "동해";
    if (lon <= 126.55) return "서해";
    if (lat >= 35.4) return "서해";
    return "남해";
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

  /* ---------------- 좌표 링크 ---------------- */
  function coordsOf(spot) {
    spot = spot || {};
    var lat = Number(spot.lat), lon = Number(spot.lon);
    if (!isFinite(lat) || !isFinite(lon)) return null;
    return { lat: lat, lon: lon };
  }

  function mapName(spot) {
    var n = String((spot && spot.name) || "").replace(/[,]/g, " ").trim();
    return n || "선택한 지점";
  }

  function beachUrl(code) {
    return URLS.coast + "?code=" + encodeURIComponent(code);
  }

  function coordsLinks(spot) {
    var c = coordsOf(spot);
    if (!c) return [];
    var lat = c.lat.toFixed(6), lon = c.lon.toFixed(6);
    return [
      {
        key: "naver",
        icon: "🟢",
        title: "네이버 지도로 보기",
        src: "NAVER Map",
        url: URLS.naver + "?lng=" + lon + "&lat=" + lat + "&zoom=15",
        hint: "이 지점 좌표로 지도 열기"
      },
      {
        key: "kakao",
        icon: "🟡",
        title: "카카오맵으로 보기",
        src: "Kakao Map",
        url: URLS.kakao + encodeURIComponent(mapName(spot)) + "," + lat + "," + lon,
        hint: "이 지점 좌표로 지도 열기"
      }
    ];
  }

  function links(spot) {
    spot = spot || {};
    var q = queryFor(spot);
    var area = String(spot.area || "").replace(/\s+/g, " ").trim();
    var region = area ? area + " 부근" : "이 지점";

    return coordsLinks(spot).concat([
      {
        key: "khoa",
        icon: "🌊",
        title: "바다누리 해양CCTV · 관측 지도",
        src: "국립해양조사원",
        url: URLS.khoa,
        hint: "지도에서 항만·관측소를 눌러 실시간 영상 보기"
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
    ]);
  }

  /* ---------------- 해변 CCTV (권역·지역별 칩) ---------------- */
  var ui = { region: "" };

  function countOf(region) {
    if (region === "전체") return BEACHES.length;
    return BEACHES.filter(function (b) { return b.region === region; }).length;
  }

  function beachBlockHtml(spot) {
    var match = matchBeach(spot);
    var region = ui.region || regionOf(spot);
    if (REGIONS.indexOf(region) === -1) region = "전체";

    var regionChips = REGIONS.map(function (r) {
      return '<button type="button" class="chip' + (r === region ? " is-active" : "") + '" data-region="' + r + '"' +
        (r === region ? ' aria-pressed="true"' : ' aria-pressed="false"') + ">" + r + " " + countOf(r) + "</button>";
    }).join("");

    var groups = {}, order = [];
    BEACHES.forEach(function (b) {
      if (region !== "전체" && b.region !== region) return;
      if (!groups[b.city]) { groups[b.city] = []; order.push(b.city); }
      groups[b.city].push(b);
    });
    order.sort(function (a, b) {
      var ia = CITY_ORDER.indexOf(a), ib = CITY_ORDER.indexOf(b);
      if (ia < 0) ia = 999;
      if (ib < 0) ib = 999;
      return ia - ib || (a < b ? -1 : 1);
    });

    var groupHtml = order.map(function (city) {
      var chips = groups[city].map(function (b) {
        var isMatch = match && match.name === b.name;
        return '<a class="chip cctv-beach-chip' + (isMatch ? " is-match" : "") + '" href="' + esc(beachUrl(b.code)) +
          '" target="_blank" rel="noopener noreferrer" data-beach="' + esc(b.name) + '">' +
          (isMatch ? "📍 " : "") + esc(b.name) + "</a>";
      }).join("");
      return '<div class="cctv-group"><span class="cctv-group-name">' + esc(city) + "</span>" +
        '<div class="cctv-group-chips">' + chips + "</div></div>";
    }).join("");

    var matchInView = match && (region === "전체" || (BEACHES.filter(function (b) { return b.name === match.name; })[0] || {}).region === region);
    var note = matchInView
      ? "이 지점과 가까운 해변은 <b>" + esc(match.name) + "</b>입니다. 해변을 누르면 연안포털이 열리고, 그 화면 해변목록에서 같은 이름을 한 번 더 누르면 실시간 영상이 나옵니다."
      : "해변을 누르면 연안포털이 열립니다. 그 화면의 해변목록에서 고른 해변 이름을 한 번 더 누르면 실시간 영상이 나옵니다.";

    return '<section class="cctv-beach" id="cctvBeach">' +
      '<header class="cctv-beach-head">' +
        '<span class="cctv-ico" aria-hidden="true">🏖</span>' +
        '<span class="cctv-txt"><b>해변·해수욕장 CCTV</b>' +
          '<small>권역을 고르고 해변을 누르면 연안포털 영상 페이지가 열립니다</small>' +
          "<em>해양수산부 연안포털 · 전국 " + BEACHES.length + "개 해변 (연안침식모니터링)</em></span>" +
      "</header>" +
      '<div class="chips cctv-regions" id="cctvRegions" role="group" aria-label="권역 선택">' + regionChips + "</div>" +
      '<div class="cctv-groups" id="cctvGroups">' + groupHtml + "</div>" +
      '<p class="cctv-note muted small" id="cctvBeachNote">' + note + "</p>" +
    "</section>";
  }

  function bindBeachBlock(spot) {
    $$("#cctvRegions [data-region]").forEach(function (b) {
      b.onclick = function () {
        ui.region = b.dataset.region;
        var box = $("#cctvBeach");
        if (!box) return;
        var crop = document.createElement("div");
        crop.innerHTML = beachBlockHtml(spot);
        box.parentNode.replaceChild(crop.firstChild, box);
        bindBeachBlock(spot);
      };
    });
    $$("#cctvGroups .cctv-beach-chip").forEach(function (a) {
      a.onclick = function () {
        toast("연안포털이 열리면 해변목록에서 ‘" + a.dataset.beach + "’" + josa(a.dataset.beach, "을", "를") + " 눌러 주세요.");
      };
    });
  }

  /* ---------------- sheet ---------------- */
  var current = null;

  function closeSheet(fromPop) {
    var sheet = $("#cctvSheet");
    if (sheet) sheet.hidden = true;
    document.body.style.overflow = "";
    current = null;
    ui.region = "";
    if (fromPop !== true && window.HJ && HJ.modalClosed) HJ.modalClosed("cctvSheet");
  }

  /* 받침 유무에 따라 을/를을 고릅니다 (‘공현진’을 · ‘송정’을 · ‘해운대’를) */
  function josa(word, withBatchim, noBatchim) {
    var s = String(word || "").trim();
    if (!s) return noBatchim;
    var code = s.charCodeAt(s.length - 1) - 0xAC00;
    if (code < 0 || code > 11171) return noBatchim;
    return (code % 28) !== 0 ? withBatchim : noBatchim;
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
    ui.region = "";

    var name = String(current.name || "").trim() || "선택한 지점";
    var sub = String(current.area || "").trim();
    var coords = (isFinite(current.lat) && isFinite(current.lon))
      ? Number(current.lat).toFixed(5) + ", " + Number(current.lon).toFixed(5)
      : "";

    $("#cctvSheetTitle").textContent = "📹 " + name + " 인근 CCTV";
    $("#cctvSheetSub").textContent = [sub, coords].filter(Boolean).join(" · ") || "지금 바다·도로 상황 보기";
    $("#cctvList").innerHTML = beachBlockHtml(current) + links(current).map(rowHtml).join("");
    bindBeachBlock(current);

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
    /* 안드로이드 뒤로가기로 시트가 먼저 닫히도록 히스토리 기록 */
    if (window.HJ && HJ.modalOpened) HJ.modalOpened("cctvSheet", closeSheet);
  }

  function init() {
    $$("[data-close]").forEach(function (b) {
      if (b.dataset.close === "cctvSheet") b.onclick = function () { closeSheet(); };
    });
    var sheet = $("#cctvSheet");
    if (sheet) sheet.addEventListener("click", function (e) { if (e.target === sheet) closeSheet(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && sheet && !sheet.hidden) closeSheet();
    });
  }

  window.HJ_CCTV = {
    openSheet: openSheet, close: closeSheet, links: links, queryFor: queryFor,
    matchBeach: matchBeach, beaches: BEACHES, regionOf: regionOf
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
