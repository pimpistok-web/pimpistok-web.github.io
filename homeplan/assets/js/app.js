/* HomePlan 10cm — 내 집 꾸미기 10cm 실측 평면도 & 가구 배치 (app.js)
   무의존성 바닐라 JS + Canvas 2D. 1칸 = 10cm × 10cm, 모든 치수 단위 cm.
   도면(대지) 크기는 4m ~ 200m까지 자유롭게 (평수 제한 없음). */
(function () {
  "use strict";

  var D = window.HOMEPLAN_DATA;
  var PYEONG_M2 = D.PYEONG_M2;
  var ROOM_TYPES = D.ROOM_TYPES;
  var roomType = D.roomType;
  var CATALOG = D.CATALOG;
  var CATALOG_LIST = D.CATALOG_LIST;
  var CAT_LABELS = D.CAT_LABELS;
  var STARTER_PRESETS = D.STARTER_PRESETS;
  var PRESET_ORDER = D.PRESET_ORDER;
  var CONFIG = window.HOMEPLAN_CONFIG || { affiliateLinks: {}, defaultAffiliateUrl: "#" };

  var FONT = '"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic","Segoe UI",Roboto,"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  var WALL_T = 8;          // 벽 두께(시각용, cm)
  var WALL_INK = "#1e293b"; // 건축 도면처럼 진한 벽
  var PAPER = "#f8fafc";
  var PAGE = "#eef2f7";
  var ENTRY_INK = "#0f766e";
  var STORAGE_KEY = "homeplan10cm.v1";
  var MANUAL_KEY = "homeplan10cm.saved.v1"; // 💾 저장 버튼으로 찜해 둔 도면 (자동 저장과 따로 보관)
  var MIN_BOUND = 400;     // 4m
  var MAX_BOUND = 20000;   // 200m — 평수 제한 없이 50m+ 대지도 가능
  var ROOM_COLORS = { living: "#C28F4F", bedroom: "#6F90BE", kitchen: "#4E9573", bath: "#4C93A6", entry: "#7F7AA3", study: "#8B72BC", balcony: "#7E9F45" };

  /* ───────── DOM helpers ───────── */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function fmt1(n) { return (Math.round(n * 10) / 10).toFixed(1); }
  function fmt2(n) { return (Math.round(n * 100) / 100).toFixed(2); }
  function fmtM(cm) { var m = cm / 100; return Number.isInteger(m) ? String(m) : m.toFixed(1); }
  function pad2(n) { return n < 10 ? "0" + n : String(n); }
  function ymd() { var d = new Date(); return d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()); }
  function uid(prefix) { uid._n = (uid._n || 0) + 1; return prefix + "_" + Date.now().toString(36) + "_" + uid._n.toString(36); }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  /* ───────── 상태 ───────── */
  var state = {
    rooms: [], openings: [], items: [], pins: [],
    bounds: { w: 1200, h: 1000 },
    tool: "select", roomType: "living",
    snap: 10, showGrid: true, checkClearance: true,
    view: { scale: 0.5, ox: 40, oy: 40 },
    mode: "overview",       // "overview" (전체 도면) | "room" (방 안으로 들어가기)
    focusRoomId: null,      // room 모드에서 보고 있는 방
    overviewRoomId: null    // overview에서 고른 방 (진입 칩용)
  };
  var drawerMode = null;    // null | "selection" | "palette" | "suggest" | "summary"
  var pendingItem = null;   // { catId, rot }
  var selected = null;      // { kind: "room"|"item"|"opening"|"pin", id }
  var suggestRoomFilter = null; // 사진 핀 → "이 공간 맞춤 제안 전체 보기" 필터 (방 id)
  var lastAlerts = [];
  var undoStack = [], redoStack = [];
  var drag = null;
  var pointers = new Map();
  var pinch = null;
  var spaceDown = false;
  var hoverWorld = null;
  var hoverItemId = null;
  var viewInitialized = false;
  var canvasEl, ctx, cw = 0, ch = 0, dpr = 1;

  /* ───────── 스냅 · 지오메트리 ───────── */
  function snapVal(v) { return state.snap ? Math.round(v / state.snap) * state.snap : Math.round(v); }
  function snapWorld(p) { return { x: snapVal(p.x), y: snapVal(p.y) }; }
  function roomAreaM2(r) { return (r.w * r.h) / 10000; }
  function itemFootprint(it) {
    var swapped = ((it.rot || 0) % 180) !== 0;
    return { x: it.x, y: it.y, w: swapped ? it.h : it.w, h: swapped ? it.w : it.h };
  }
  function itemCatalog(it) { return CATALOG[it.catId] || { id: it.catId, group: "etc", name: it.name || "가구", short: it.name || "가구", icon: "📦", style: "", shape: "box", fill: "#eef1f5", stroke: "#8492a6", accent: "#d9e0ea", ink: "#475569", wall: false, rug: false }; }
  function makeItem(catId, x, y, rot) {
    var c = CATALOG[catId]; if (!c) return null;
    return { id: uid("i"), catId: catId, name: c.name, x: x, y: y, w: c.w, h: c.h, rot: rot || 0 };
  }
  function rotateItem(it) {
    var f = itemFootprint(it);
    var cx = f.x + f.w / 2, cy = f.y + f.h / 2;
    it.rot = ((it.rot || 0) + 90) % 360;
    var nf = itemFootprint(it);
    var nx = cx - nf.w / 2, ny = cy - nf.h / 2;
    it.x = Math.round(snapVal(nx)); it.y = Math.round(snapVal(ny));
  }
  function shortName(it) { var c = CATALOG[it.catId]; return c ? c.short : (it.name || "가구"); }
  function pointInRect(p, r, tol) {
    tol = tol || 0;
    return p.x >= r.x - tol && p.x <= r.x + r.w + tol && p.y >= r.y - tol && p.y <= r.y + r.h + tol;
  }
  function normRect(a, b) { return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }; }
  function roomById(id) { for (var i = 0; i < state.rooms.length; i++) if (state.rooms[i].id === id) return state.rooms[i]; return null; }

  function openingGeom(op) {
    var r = roomById(op.roomId); if (!r) return null;
    if (op.wall === "top") return { cx: r.x + op.pos, cy: r.y, horizontal: true, w: op.width, room: r, nx: 0, ny: 1 };
    if (op.wall === "bottom") return { cx: r.x + op.pos, cy: r.y + r.h, horizontal: true, w: op.width, room: r, nx: 0, ny: -1 };
    if (op.wall === "left") return { cx: r.x, cy: r.y + op.pos, horizontal: false, w: op.width, room: r, nx: 1, ny: 0 };
    return { cx: r.x + r.w, cy: r.y + op.pos, horizontal: false, w: op.width, room: r, nx: -1, ny: 0 };
  }
  function wallLen(room, wall) { return (wall === "top" || wall === "bottom") ? room.w : room.h; }
  function wallLabel(wall) { return ({ top: "위쪽 벽", right: "오른쪽 벽", bottom: "아래쪽 벽", left: "왼쪽 벽" })[wall] || wall; }

  function nextRoomName(t) {
    var base = t.name;
    var same = state.rooms.filter(function (r) { return r.type === t.id; }).length;
    if (same === 0 && !state.rooms.some(function (r) { return r.name === base; })) return base;
    if (t.id === "bedroom") return "침실 " + (same + 1);
    return base + " " + (state.rooms.filter(function (r) { return r.name === base || r.name.indexOf(base + " ") === 0; }).length + 1);
  }

  /* ───────── 요약 · 점검 ───────── */
  function getSummary() {
    var m2 = 0; var rooms = state.rooms.map(function (r) {
      var a = roomAreaM2(r); m2 += a;
      return { id: r.id, name: r.name, type: r.type, w: r.w, h: r.h, area: a, pyeong: a / PYEONG_M2 };
    });
    var bA = (state.bounds.w * state.bounds.h) / 10000;
    var doors = 0, wins = 0, mainDoors = 0;
    state.openings.forEach(function (o) {
      if (o.kind !== "door") { wins++; return; }
      if (o.subtype === "main") mainDoors++; else doors++;
    });
    return {
      totalM2: m2, totalPyeong: m2 / PYEONG_M2, rooms: rooms, itemCount: state.items.length, doors: doors, windows: wins, mainDoors: mainDoors,
      bounds: { w: state.bounds.w, h: state.bounds.h, m2: bA, pyeong: bA / PYEONG_M2 }
    };
  }

  function computeAlerts() {
    var alerts = [];
    if (!state.checkClearance) return alerts;
    var i, j;
    // 1) 방 겹침
    for (i = 0; i < state.rooms.length; i++) for (j = i + 1; j < state.rooms.length; j++) {
      var ra = state.rooms[i], rb = state.rooms[j];
      var rox = Math.min(ra.x + ra.w, rb.x + rb.w) - Math.max(ra.x, rb.x);
      var roy = Math.min(ra.y + ra.h, rb.y + rb.h) - Math.max(ra.y, rb.y);
      if (rox > 2 && roy > 2) alerts.push({ type: "roomOverlap", ids: [ra.id, rb.id], message: "방 겹침: " + ra.name + " ↔ " + rb.name + " (" + Math.round(rox) + "×" + Math.round(roy) + "cm)" });
    }
    // 아이템이 어느 방에 있는지 (중심점 기준) — 통로·겹침 점검은 같은 방 안에서만
    var roomOf = {};
    for (i = 0; i < state.items.length; i++) {
      var itc = state.items[i], fc = itemFootprint(itc), ccx = fc.x + fc.w / 2, ccy = fc.y + fc.h / 2, rc = null;
      for (j = 0; j < state.rooms.length; j++) { var rr0 = state.rooms[j]; if (ccx >= rr0.x && ccx <= rr0.x + rr0.w && ccy >= rr0.y && ccy <= rr0.y + rr0.h) { rc = rr0; break; } }
      roomOf[itc.id] = rc ? rc.id : null;
    }
    // 2) 가구끼리 겹침 · 통로 60cm 미만 (붙여 놓은 20cm 미만은 제외, 다른 방 가구끼리는 벽이 사이에 있어 제외)
    var solids = state.items.filter(function (it) { var c = itemCatalog(it); return !c.wall && !c.rug; });
    for (i = 0; i < solids.length; i++) for (j = i + 1; j < solids.length; j++) {
      var a = solids[i], b = solids[j];
      if (roomOf[a.id] !== roomOf[b.id] || roomOf[a.id] === null) continue;
      var fa = itemFootprint(a), fb = itemFootprint(b);
      var ox = Math.min(fa.x + fa.w, fb.x + fb.w) - Math.max(fa.x, fb.x);
      var oy = Math.min(fa.y + fa.h, fb.y + fb.h) - Math.max(fa.y, fb.y);
      if (ox > 1 && oy > 1) { alerts.push({ type: "overlap", ids: [a.id, b.id], message: "겹침: " + shortName(a) + " ↔ " + shortName(b) }); continue; }
      if (oy > 0 && ox <= 0) { var gx = -ox; if (gx >= 20 && gx < 60) alerts.push({ type: "walkway", ids: [a.id, b.id], message: "통로 " + Math.round(gx) + "cm (<60cm): " + shortName(a) + " ↔ " + shortName(b) }); }
      else if (ox > 0 && oy <= 0) { var gy = -oy; if (gy >= 20 && gy < 60) alerts.push({ type: "walkway", ids: [a.id, b.id], message: "통로 " + Math.round(gy) + "cm (<60cm): " + shortName(a) + " ↔ " + shortName(b) }); }
    }
    // 3) 방 밖 배치 · 벽과의 통로
    for (i = 0; i < state.items.length; i++) {
      var it = state.items[i], c = itemCatalog(it), f = itemFootprint(it);
      if (c.wall) continue;
      var cx = f.x + f.w / 2, cy = f.y + f.h / 2, room = null;
      for (j = 0; j < state.rooms.length; j++) { var rr = state.rooms[j]; if (cx >= rr.x && cx <= rr.x + rr.w && cy >= rr.y && cy <= rr.y + rr.h) { room = rr; break; } }
      if (!room) { if (state.rooms.length) alerts.push({ type: "outside", ids: [it.id], message: "방 밖: " + shortName(it) + " (" + f.w + "×" + f.h + "cm)" }); continue; }
      if (c.rug) continue;
      // 방 밖에 있는 가구는 벽과의 통로 점검 대상에서도 제외 (위에서 continue)
      var gaps = [
        { side: "왼쪽", g: f.x - room.x }, { side: "오른쪽", g: room.x + room.w - (f.x + f.w) },
        { side: "위", g: f.y - room.y }, { side: "아래", g: room.y + room.h - (f.y + f.h) }
      ];
      for (j = 0; j < gaps.length; j++) {
        var gp = gaps[j];
        if (gp.g >= 20 && gp.g < 60) alerts.push({ type: "walkway", ids: [it.id], roomId: room.id, message: "벽과 " + Math.round(gp.g) + "cm — 통로 60cm 미만 (" + shortName(it) + " · " + room.name + ")" });
      }
    }
    return alerts;
  }

  /* ───────── 맞춤 가구·소품 제안 ───────── */
  function itemsInRoom(room) {
    return state.items.filter(function (it) {
      var f = itemFootprint(it); var cx = f.x + f.w / 2, cy = f.y + f.h / 2;
      return cx >= room.x && cx <= room.x + room.w && cy >= room.y && cy <= room.y + room.h;
    });
  }

  function buildSuggestions() {
    var out = [];
    function addRoom(room, catId, style, reason) {
      var c = CATALOG[catId]; if (!c) return;
      out.push({ key: room.id + ":" + catId, catId: catId, name: c.name, icon: c.icon, w: c.w, h: c.h, style: style || c.style, roomId: room.id, roomName: room.name, reason: reason });
    }
    state.rooms.forEach(function (room) {
      var area = roomAreaM2(room);
      var its = itemsInRoom(room);
      var gs = {}; its.forEach(function (it) { var c = CATALOG[it.catId]; if (c) gs[c.group] = true; });
      var free = Math.max(0, area - its.reduce(function (s, it) { var c = CATALOG[it.catId]; if (!c || c.rug) return s; return s + (it.w * it.h) / 10000; }, 0));
      var has = function (g) { return !!gs[g]; };

      if (room.type === "living") {
        if (!has("sofa")) {
          if (free >= 14) addRoom(room, "sofa-l", "모던", "여유 바닥 " + fmt1(free) + "㎡ — 가족이 함께 앉기 좋은 280×160cm L자 소파");
          else if (free >= 4.5) addRoom(room, "sofa-3", "북유럽", "남은 바닥 " + fmt1(free) + "㎡ — 220×95cm 3인 소파가 무난해요");
          else if (free >= 0.8) addRoom(room, "armchair", "코지", "아늑한 공간(여유 " + fmt1(free) + "㎡) — 85×85cm 1인체어로 포인트");
        }
        if (has("sofa") && !has("rug") && free >= 2.8) addRoom(room, "rug", "북유럽", "소파 앞에 200×150cm 러그 — 남은 바닥 " + fmt1(free) + "㎡");
        if (!has("tv") && free >= 1.2) addRoom(room, "tv", "미니멀", "벽면 180cm 기준 — TV장 180×45cm");
        if (has("sofa") && !has("table") && free >= 0.8) addRoom(room, "table", "우드톤", "소파 앞 거실 테이블 120×60cm");
        if (!has("lamp") && free >= 0.2) addRoom(room, "lamp", "코지", "소파 옆 스탠드 조명 40×40cm");
        if (!has("art")) addRoom(room, "art120", "모던", "빈 벽면에 벽걸이 액자 120×5cm");
        if (free >= 2.5 && !has("plant")) addRoom(room, "plant", "북유럽", "창가 대형 화분 50×50cm");
      } else if (room.type === "bedroom") {
        if (!has("bed")) {
          if (free >= 13.5) addRoom(room, "bed-king", "모던", "침실 " + fmt1(area) + "㎡ — 180×200cm 킹침대");
          else if (free >= 7.0) addRoom(room, "bed-queen", "북유럽", "침실 " + fmt1(area) + "㎡ — 150×200cm 퀸침대");
          else addRoom(room, "bed-single", "미니멀", "아담한 침실 " + fmt1(area) + "㎡ — 100×200cm 싱글침대");
        }
        if (has("bed") && !has("nightstand") && free >= 0.2) addRoom(room, "nightstand", "우드톤", "침대 옆 협탁 45×45cm");
        if (!has("wardrobe") && free >= 0.8) addRoom(room, "wardrobe", "미니멀", "옷장 120×60cm — 벽면 120cm가 필요해요");
        if (!has("dresser") && free >= 0.45) addRoom(room, "dresser", "우드톤", "화장대 100×45cm");
        if (has("bed") && !has("rug") && free >= 3.0) addRoom(room, "rug", "코지", "침대 옆 러그 200×150cm — 남은 바닥 " + fmt1(free) + "㎡");
        if (!has("lamp") && free >= 0.16) addRoom(room, "lamp", "코지", "침실 스탠드 조명 40×40cm");
        if (has("bed") && !has("art")) addRoom(room, "art80", "우드톤", "침대 머리 위 벽걸이 액자 80×5cm");
      } else if (room.type === "kitchen") {
        if (!has("dining")) {
          if (area >= 11) addRoom(room, "dining6", "우드톤", "주방 " + fmt1(area) + "㎡ — 6인 식탁 180×90cm");
          else if (free >= 1.15) addRoom(room, "dining4", "우드톤", "4인 식탁 140×80cm");
        }
        if (!has("fridge") && free >= 0.7) addRoom(room, "fridge", "미니멀", "냉장고 90×75cm");
        if (area >= 10 && !has("island") && free >= 1.6) addRoom(room, "island", "모던", "여유 " + fmt1(free) + "㎡ — 아일랜드 식탁 150×70cm");
        if (!has("washer") && free >= 0.5) addRoom(room, "washer", "미니멀", "세탁기/건조기 70×70cm");
      } else if (room.type === "study") {
        if (!has("dresser") && free >= 0.45) addRoom(room, "dresser", "우드톤", "서재 책상으로 쓰기 좋은 화장대 100×45cm");
        if (!has("lamp") && free >= 0.16) addRoom(room, "lamp", "코지", "스탠드 조명 40×40cm");
        if (!has("art")) addRoom(room, "art80", "미니멀", "벽걸이 액자 80×5cm");
        if (free >= 2.2 && !has("plant")) addRoom(room, "plant", "북유럽", "대형 화분 50×50cm");
      } else if (room.type === "entry") {
        if (!has("art")) addRoom(room, "art80", "모던", "현관 벽면에 벽걸이 액자 80×5cm");
        if (free >= 0.6) addRoom(room, "plant", "북유럽", "현관 대형 화분 50×50cm");
      } else if (room.type === "balcony") {
        if (!has("plant")) addRoom(room, "plant", "북유럽", "테라스 대형 화분 50×50cm");
        if (!has("lamp") && free >= 0.16) addRoom(room, "lamp", "코지", "스탠드 조명 40×40cm");
        if (!has("table") && area >= 4 && free >= 0.75) addRoom(room, "table", "우드톤", "티테이블 120×60cm");
        if (free >= 1.5 && has("table") && !has("armchair")) addRoom(room, "armchair", "코지", "테라스 1인체어 85×85cm");
      }
    });
    return out.slice(0, 16);
  }

  function affiliateUrlFor(c) {
    var links = CONFIG.affiliateLinks || {};
    return links[c.id] || links[c.kw] || links[c.group] || CONFIG.defaultAffiliateUrl || "#";
  }

  /* ───────── 사진 저장소 (IndexedDB, 실패 시 localStorage 폴백) ─────────
     사진은 압축된 JPEG dataURL(기본 최대 1024px)로 이 브라우저 안에만 저장됩니다.
     핀의 위치·이름·메모(photoId)만 state(localStorage)에 들어가고, 사진 본체는 IndexedDB 「homeplan10cm-photos」에 넣습니다. */
  var photoStore = new Map();   // id -> { id, dataUrl, w, h, name, size, createdAt }
  var photoImages = new Map();  // id -> HTMLImageElement (캔버스 렌더용)
  var photoDBPromise = null;
  var LS_PHOTO_KEY = "homeplan10cm.photos";
  var PHOTO_MAX_SIDE = 1024;
  var PHOTO_QUALITY = 0.72;

  function openPhotoDB() {
    if (photoDBPromise) return photoDBPromise;
    photoDBPromise = new Promise(function (resolve) {
      if (!("indexedDB" in window)) { resolve(null); return; }
      try {
        var req = indexedDB.open("homeplan10cm-photos", 1);
        req.onupgradeneeded = function () { var db = req.result; if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos", { keyPath: "id" }); };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
        req.onblocked = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
    return photoDBPromise;
  }
  function lsPhotoMap() { try { return JSON.parse(localStorage.getItem(LS_PHOTO_KEY) || "{}") || {}; } catch (e) { return {}; } }
  function lsPhotoPut(rec) { try { var m = lsPhotoMap(); m[rec.id] = rec; localStorage.setItem(LS_PHOTO_KEY, JSON.stringify(m)); } catch (e) {} }

  function photoDBPut(rec) {
    return openPhotoDB().then(function (db) {
      if (!db) { lsPhotoPut(rec); return false; }
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction("photos", "readwrite"); tx.objectStore("photos").put(rec);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { lsPhotoPut(rec); resolve(false); };
        } catch (e) { lsPhotoPut(rec); resolve(false); }
      });
    });
  }
  function photoDBAll() {
    return openPhotoDB().then(function (db) {
      if (!db) { var m = lsPhotoMap(), arr = []; Object.keys(m).forEach(function (k) { arr.push(m[k]); }); return arr; }
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction("photos", "readonly"); var req = tx.objectStore("photos").getAll();
          req.onsuccess = function () { resolve(req.result || []); };
          req.onerror = function () { resolve([]); };
        } catch (e) { resolve([]); }
      });
    });
  }

  function rememberPhoto(rec) {
    if (!rec || !rec.id || !rec.dataUrl) return;
    photoStore.set(rec.id, rec);
    if (!photoImages.has(rec.id)) {
      var img = new Image();
      img.onload = function () {
        if (!rec.w) { rec.w = img.naturalWidth; rec.h = img.naturalHeight; }
        requestPaint(); refreshPhotoUI();
      };
      img.src = rec.dataUrl;
      photoImages.set(rec.id, img);
    }
  }
  function savePhoto(rec) {
    rememberPhoto(rec);
    return photoDBPut(rec);
  }
  function refreshPhotoUI() {
    // 사진이 비동기로 로드되면 핀 패널 썸네일·요약 목록을 갱신 (입력 중인 필드는 건드리지 않음)
    if (selected && selected.kind === "pin") { var t = $("#pinThumb"); if (t) { var pin = state.pins.find(function (p) { return p.id === selected.id; }); var rec = pin && pin.photoId ? photoStore.get(pin.photoId) : null; if (rec && !t.querySelector("img")) renderSelectionPanel(); } }
    renderPinList();
  }
  function loadAllPhotos() {
    photoDBAll().then(function (list) {
      if (!list || !list.length) return;
      list.forEach(rememberPhoto);
      requestPaint(); refreshPhotoUI();
    });
  }
  function compressImageFile(file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var sc = Math.min(1, maxSide / Math.max(img.width, img.height));
          var w = Math.max(1, Math.round(img.width * sc)), h = Math.max(1, Math.round(img.height * sc));
          var cv = document.createElement("canvas"); cv.width = w; cv.height = h;
          var cx = cv.getContext("2d"); cx.fillStyle = "#ffffff"; cx.fillRect(0, 0, w, h); cx.drawImage(img, 0, 0, w, h);
          var dataUrl = cv.toDataURL("image/jpeg", quality);
          URL.revokeObjectURL(url);
          resolve({ dataUrl: dataUrl, w: w, h: h, origW: img.width, origH: img.height });
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("image decode failed")); };
      img.src = url;
    });
  }

  /* ───────── 위치별 사진 핀 ───────── */
  function pinRoom(pin) {
    for (var i = 0; i < state.rooms.length; i++) { if (pointInRect(pin, state.rooms[i])) return state.rooms[i]; }
    return null;
  }
  function nextPinName(x, y) {
    var r = pinRoom({ x: x, y: y });
    var base = r ? r.name + " 사진" : "사진 핀";
    var n = state.pins.filter(function (p) { return p.name === base || p.name.indexOf(base + " ") === 0; }).length;
    return n === 0 ? base : base + " " + (n + 1);
  }
  function truncLabel(s, n) { s = String(s || ""); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  function suggestionsForPin(pin) {
    var room = pinRoom(pin); if (!room) return [];
    return buildSuggestions().filter(function (s) { return s.roomId === room.id; }).slice(0, 3);
  }

  function drawPin(c, pin, scale, k, opts) {
    opts = opts || {};
    var ex = !!opts.export;
    var r = (ex ? 24 : 15) * k;
    var rec = pin.photoId ? photoStore.get(pin.photoId) : null;
    var img = pin.photoId ? photoImages.get(pin.photoId) : null;
    c.save();
    // 그림자 + 흰 테두리 원
    c.shadowColor = "rgba(15,23,42,0.35)"; c.shadowBlur = (ex ? 8 : 6) * k; c.shadowOffsetY = 2 * k;
    c.beginPath(); c.arc(pin.x, pin.y, r, 0, Math.PI * 2); c.fillStyle = "#ffffff"; c.fill();
    c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0;
    if (img && img.complete && img.naturalWidth) {
      c.save(); c.beginPath(); c.arc(pin.x, pin.y, r - 2 * k, 0, Math.PI * 2); c.clip();
      var iw = img.naturalWidth, ih = img.naturalHeight, side = Math.min(iw, ih);
      c.drawImage(img, (iw - side) / 2, (ih - side) / 2, side, side, pin.x - r, pin.y - r, r * 2, r * 2);
      c.restore();
    } else {
      c.fillStyle = "#fef3c7"; c.beginPath(); c.arc(pin.x, pin.y, r - 2 * k, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#b45309"; c.font = (ex ? 22 : 14) * k + "px " + FONT; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("📷", pin.x, pin.y + 1 * k);
    }
    c.lineWidth = (ex ? 3.5 : 2.5) * k; c.strokeStyle = "#ffffff"; c.beginPath(); c.arc(pin.x, pin.y, r - 1.2 * k, 0, Math.PI * 2); c.stroke();
    c.lineWidth = (ex ? 2.4 : 1.6) * k; c.strokeStyle = opts.selected ? "#2563eb" : (ex ? "#64748b" : "#64748b"); c.beginPath(); c.arc(pin.x, pin.y, r + 0.6 * k, 0, Math.PI * 2); c.stroke();
    // 아래쪽 꼬리(핀 모양)
    c.fillStyle = opts.selected ? "#2563eb" : "#475569";
    c.beginPath(); c.moveTo(pin.x - 4.5 * k, pin.y + r - 1 * k); c.lineTo(pin.x + 4.5 * k, pin.y + r - 1 * k); c.lineTo(pin.x, pin.y + r + 6.5 * k); c.closePath(); c.fill();
    // 이름 라벨
    var label = truncLabel(pin.name || "사진 핀", ex ? 18 : 12);
    c.font = "700 " + (ex ? 16 : 10.5) * k + "px " + FONT;
    var ty = pin.y + r + (ex ? 16 : 11) * k;
    c.textAlign = "center"; c.textBaseline = "middle";
    c.lineWidth = 3 * k; c.strokeStyle = "rgba(255,255,255,0.86)"; c.strokeText(label, pin.x, ty);
    c.fillStyle = "#0f172a"; c.fillText(label, pin.x, ty);
    c.restore();
  }

  function openPhotoPicker(pinId) {
    var inp = $("#photoInput"); if (!inp) return;
    inp.dataset.pinId = pinId; inp.value = "";
    try { inp.click(); } catch (e) {}
  }

  function createPinAt(world) {
    var s = snapWorld(world);
    pushHistory();
    var pin = { id: uid("p"), x: s.x, y: s.y, name: nextPinName(s.x, s.y), note: "", photoId: null, createdAt: new Date().toISOString() };
    state.pins.push(pin);
    selected = { kind: "pin", id: pin.id };
    setTool("select", true);
    updateStageClass(); updateHint();
    afterMutation("📷 사진 핀을 놓았어요 — 사진을 찍거나 첨부해 주세요");
    openPhotoPicker(pin.id);
  }

  function handlePhotoFile(pinId, file) {
    var pin = state.pins.find(function (p) { return p.id === pinId; });
    if (!pin || !file) return;
    toast("📷 사진을 압축해서 저장하는 중...", 1200);
    compressImageFile(file, PHOTO_MAX_SIDE, PHOTO_QUALITY).then(function (out) {
      var id = uid("ph");
      var rec = { id: id, dataUrl: out.dataUrl, w: out.w, h: out.h, name: file.name || "photo.jpg", size: Math.round(out.dataUrl.length * 0.75), createdAt: new Date().toISOString() };
      return savePhoto(rec).then(function () {
        var cur = state.pins.find(function (p) { return p.id === pinId; });
        if (!cur) return; // 그 사이 핀이 삭제됨
        pushHistory();
        cur.photoId = id;
        afterMutation("📷 사진을 핀에 붙였어요 (" + out.w + "×" + out.h + "px · " + Math.max(1, Math.round(rec.size / 1024)) + "KB)");
      });
    })["catch"](function () {
      toast("사진을 읽을 수 없어요. JPG / PNG 사진을 선택해 주세요.", 3200);
    });
  }

  function openPhotoModal(pinId) {
    var pin = state.pins.find(function (p) { return p.id === pinId; }); if (!pin) return;
    var rec = pin.photoId ? photoStore.get(pin.photoId) : null; if (!rec) return;
    var room = pinRoom(pin);
    $("#photoViewImg").src = rec.dataUrl;
    $("#photoViewTitle").textContent = pin.name || "사진 핀";
    $("#photoViewMeta").textContent = (room ? "📍 " + room.name : "📍 방 밖") + " · (" + pin.x + ", " + pin.y + ")cm · " + rec.w + "×" + rec.h + "px" + (pin.note ? " · " + pin.note : "");
    $("#photoModal").hidden = false;
  }
  function closePhotoModal() { var m = $("#photoModal"); if (m) m.hidden = true; }

  /* ───────── 히스토리 ───────── */
  function snapshot() { return JSON.stringify({ rooms: state.rooms, openings: state.openings, items: state.items, pins: state.pins, bounds: state.bounds }); }
  function applySnapshot(str) {
    var d = JSON.parse(str);
    state.rooms = d.rooms || []; state.openings = d.openings || []; state.items = d.items || []; state.pins = d.pins || [];
    if (d.bounds && d.bounds.w && d.bounds.h) state.bounds = { w: d.bounds.w, h: d.bounds.h };
    if (selected) {
      var ok = (selected.kind === "room" && state.rooms.some(function (r) { return r.id === selected.id; })) ||
        (selected.kind === "item" && state.items.some(function (i) { return i.id === selected.id; })) ||
        (selected.kind === "opening" && state.openings.some(function (o) { return o.id === selected.id; })) ||
        (selected.kind === "pin" && state.pins.some(function (p) { return p.id === selected.id; }));
      if (!ok) selected = null;
    }
  }
  function pushSnapshot(s) {
    undoStack.push(s); if (undoStack.length > 80) undoStack.shift();
    redoStack.length = 0; updateUndoButtons();
  }
  function pushHistory() { pushSnapshot(snapshot()); }
  function updateUndoButtons() {
    var u = $("#undoBtn"), r = $("#redoBtn");
    if (u) u.disabled = undoStack.length === 0;
    if (r) r.disabled = redoStack.length === 0;
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(snapshot());
    applySnapshot(undoStack.pop());
    afterMutation("↶ 실행 취소했어요");
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(snapshot());
    applySnapshot(redoStack.pop());
    afterMutation("↷ 다시 실행했어요");
  }

  /* ───────── 저장 · 불러오기 ───────── */
  function serialize() {
    return { version: 1, app: "homeplan-10cm", savedAt: new Date().toISOString(), bounds: { w: state.bounds.w, h: state.bounds.h }, rooms: state.rooms, openings: state.openings, items: state.items, pins: state.pins };
  }
  function exportData() {
    var d = serialize();
    var photos = {};
    state.pins.forEach(function (pin) { var rec = pin.photoId && photoStore.get(pin.photoId); if (rec && rec.dataUrl) photos[pin.photoId] = rec.dataUrl; });
    d.photos = photos;
    return d;
  }
  function saveLocal() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(serialize())); } catch (e) { /* 저장 공간 부족 등은 조용히 무시 */ } }

  function normalizeData(d) {
    if (!d || typeof d !== "object") throw new Error("bad data");
    var rooms = [], openings = [], items = [], pins = [];
    var roomIds = {};
    (Array.isArray(d.rooms) ? d.rooms : []).forEach(function (r) {
      if (!r || typeof r !== "object") return;
      var x = Number(r.x), y = Number(r.y), w = Number(r.w), h = Number(r.h);
      if (!isFinite(x) || !isFinite(y) || !isFinite(w) || !isFinite(h) || w <= 0 || h <= 0) return;
      var t = roomType(r.type); if (!ROOM_TYPES.some(function (rt) { return rt.id === r.type; })) t = ROOM_TYPES[0];
      var id = String(r.id || uid("r")); if (roomIds[id]) id = uid("r"); roomIds[id] = true;
      rooms.push({ id: id, type: t.id, name: String(r.name || t.name), x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
    });
    (Array.isArray(d.openings) ? d.openings : []).forEach(function (o) {
      if (!o || !roomIds[o.roomId]) return;
      if (o.kind !== "door" && o.kind !== "window") return;
      if (["top", "right", "bottom", "left"].indexOf(o.wall) < 0) return;
      var room = null; for (var i = 0; i < rooms.length; i++) if (rooms[i].id === o.roomId) room = rooms[i];
      var len = wallLen(room, o.wall);
      var w = clamp(Math.round(Number(o.width) || 90), 30, Math.max(30, len - 10));
      var pos = clamp(Math.round(Number(o.pos) || 0), w / 2, Math.max(w / 2, len - w / 2));
      openings.push({ id: String(o.id || uid("o")), roomId: o.roomId, kind: o.kind, wall: o.wall, pos: Math.round(pos), width: w, subtype: o.kind === "door" ? (o.subtype === "sliding" ? "sliding" : o.subtype === "main" ? "main" : "swing") : undefined });
    });
    (Array.isArray(d.items) ? d.items : []).forEach(function (it) {
      if (!it || !CATALOG[it.catId]) return;
      var c = CATALOG[it.catId];
      var x = Number(it.x), y = Number(it.y);
      if (!isFinite(x) || !isFinite(y)) return;
      var w = Number(it.w), h = Number(it.h);
      if (!isFinite(w) || w < 5) w = c.w; if (!isFinite(h) || h < 5) h = c.h;
      var rot = Number(it.rot) || 0; rot = ((Math.round(rot / 90) * 90) % 360 + 360) % 360;
      items.push({ id: String(it.id || uid("i")), catId: c.id, name: c.name, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), rot: rot });
    });
    // 위치별 사진 핀 (사진 본체는 photoId로 IndexedDB/내보내기 photos 맵을 참조)
    (Array.isArray(d.pins) ? d.pins : []).forEach(function (p) {
      if (!p || typeof p !== "object") return;
      var px = Number(p.x), py = Number(p.y); if (!isFinite(px) || !isFinite(py)) return;
      pins.push({ id: String(p.id || uid("p")), x: Math.round(px), y: Math.round(py), name: String(p.name || "사진 핀").slice(0, 60), note: String(p.note || "").slice(0, 200), photoId: p.photoId ? String(p.photoId) : null, createdAt: p.createdAt || new Date().toISOString() });
    });
    var bounds = { w: 1200, h: 1000 };
    if (d.bounds && isFinite(Number(d.bounds.w)) && isFinite(Number(d.bounds.h))) {
      bounds = { w: clamp(Math.round(Number(d.bounds.w)), MIN_BOUND, MAX_BOUND), h: clamp(Math.round(Number(d.bounds.h)), MIN_BOUND, MAX_BOUND) };
    }
    if (!rooms.length && !items.length && !openings.length && !pins.length && !(d.bounds)) throw new Error("empty/invalid");
    return { rooms: rooms, openings: openings, items: items, pins: pins, bounds: bounds };
  }

  function applyImported(d, msg, opts) {
    opts = opts || {};
    var norm = normalizeData(d);
    if (!opts.noHistory) pushHistory();
    state.rooms = norm.rooms; state.openings = norm.openings; state.items = norm.items; state.pins = norm.pins; state.bounds = norm.bounds;
    // JSON에 포함된 사진(dataURL)을 저장소에 복원
    if (d.photos && typeof d.photos === "object") {
      norm.pins.forEach(function (pin) {
        var du = pin.photoId && d.photos[pin.photoId];
        if (typeof du === "string" && du.indexOf("data:image") === 0) {
          savePhoto({ id: pin.photoId, dataUrl: du, w: 0, h: 0, name: "photo.jpg", size: Math.round(du.length * 0.75), createdAt: new Date().toISOString() });
        }
      });
    }
    selected = null; pendingItem = null; suggestRoomFilter = null;
    state.mode = "overview"; state.focusRoomId = null; state.overviewRoomId = null;
    setTool("select", true);
    syncCanvasSizeInputs();
    afterMutation(msg || null);
    updateModeUI();
    fitView();
  }

  function saveToStorage(manual) {
    var raw = JSON.stringify(serialize());
    try { localStorage.setItem(STORAGE_KEY, raw); } catch (e) {}
    if (manual) {
      try { localStorage.setItem(MANUAL_KEY, raw); } catch (e) {}
      toast("💾 브라우저에 저장했어요 — " + new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }) + " (불러오기로 되돌릴 수 있어요)");
    }
  }
  function loadFromStorage(manual) {
    var raw = null, fromManual = false;
    try {
      if (manual) { raw = localStorage.getItem(MANUAL_KEY); fromManual = !!raw; }
      if (!raw) raw = localStorage.getItem(STORAGE_KEY);
    } catch (e) {}
    if (!raw) { if (manual) toast("저장된 도면이 없어요. 먼저 💾 저장을 눌러 주세요."); return false; }
    try {
      var d = JSON.parse(raw);
      applyImported(d, manual ? (fromManual ? "📂 저장해 둔 도면을 불러왔어요" : "📂 최근 작업 도면을 불러왔어요") : null, { noHistory: !manual });
      return true;
    } catch (e) { if (manual) toast("저장된 데이터를 읽을 수 없어요"); return false; }
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a"); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }
  function exportJSON() {
    var blob = new Blob([JSON.stringify(exportData(), null, 2)], { type: "application/json" });
    downloadBlob(blob, "homeplan-" + ymd() + ".json");
    toast("⬇ JSON 파일로 내보냈어요");
  }
  function importJSONFile(file) {
    if (!file) return;
    file.text().then(function (text) {
      var d = JSON.parse(text);
      applyImported(d, "⬆ JSON 도면을 불러왔어요");
    })["catch"](function () { toast("올바른 HomePlan JSON 파일이 아니에요"); });
  }

  /* ───────── 도면(대지) 크기 ───────── */
  function setBoundsCm(wCm, hCm, opts) {
    opts = opts || {};
    var w = clamp(Math.round(wCm / 10) * 10, MIN_BOUND, MAX_BOUND);
    var h = clamp(Math.round(hCm / 10) * 10, MIN_BOUND, MAX_BOUND);
    if (w === state.bounds.w && h === state.bounds.h) return false;
    if (!opts.noHistory) pushHistory();
    state.bounds = { w: w, h: h };
    syncCanvasSizeInputs();
    return true;
  }
  function syncCanvasSizeInputs() {
    var wi = $("#canvasWInput"), hi = $("#canvasHInput"), t = $("#canvasAreaText");
    if (wi) wi.value = state.bounds.w / 100;
    if (hi) hi.value = state.bounds.h / 100;
    if (t) t.textContent = fmt1((state.bounds.w * state.bounds.h) / 10000) + "㎡ · " + fmt1((state.bounds.w * state.bounds.h) / 10000 / PYEONG_M2) + "평";
  }
  function contentBounds() {
    var x0 = 0, y0 = 0, x1 = state.bounds.w, y1 = state.bounds.h;
    state.rooms.forEach(function (r) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); });
    state.items.forEach(function (it) { var f = itemFootprint(it); x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x + f.w); y1 = Math.max(y1, f.y + f.h); });
    return { x: x0, y: y0, w: Math.max(20, x1 - x0), h: Math.max(20, y1 - y0) };
  }

  /* ───────── 뷰 (줌 · 팬) ───────── */
  function worldToScreen(wx, wy) { var v = state.view; return { x: v.ox + wx * v.scale, y: v.oy + wy * v.scale }; }
  function screenToWorld(sx, sy) { var v = state.view; return { x: (sx - v.ox) / v.scale, y: (sy - v.oy) / v.scale }; }
  function fitRect(b, pads) {
    var availW = Math.max(60, cw - pads[0] - pads[2]), availH = Math.max(60, ch - pads[1] - pads[3]);
    var s = clamp(Math.min(availW / b.w, availH / b.h), 0.004, 15);
    state.view.scale = s;
    state.view.ox = pads[0] + (availW - b.w * s) / 2 - b.x * s;
    state.view.oy = pads[1] + (availH - b.h * s) / 2 - b.y * s;
    requestPaint();
  }
  function fitView() {
    if (!cw || !ch) return;
    var narrow = cw < 720;
    fitRect(contentBounds(), narrow ? [24, 22, 18, 18] : [42, 34, 26, 26]);
  }
  function fitRoom(r) {
    if (!cw || !ch || !r) return;
    // 벽 바깥으로 약간의 여유를 두어 문·창문까지 보이게 하되, 방이 화면을 채우도록
    var padW = 70, padH = 70;
    var availW = Math.max(120, cw - 44), availH = Math.max(120, ch - 54);
    var s = clamp(Math.min(availW / (r.w + padW), availH / (r.h + padH)), 0.02, 6);
    state.view.scale = s;
    state.view.ox = cw / 2 - (r.x + r.w / 2) * s;
    state.view.oy = ch / 2 - (r.y + r.h / 2) * s;
    requestPaint();
  }
  function zoomAt(sx, sy, factor) {
    var v = state.view;
    var ns = clamp(v.scale * factor, 0.004, 25);
    if (ns === v.scale) return;
    var wx = (sx - v.ox) / v.scale, wy = (sy - v.oy) / v.scale;
    v.scale = ns; v.ox = sx - wx * ns; v.oy = sy - wy * ns;
    requestPaint();
  }
  function zoomCenter(factor) { zoomAt(cw / 2, ch / 2, factor); }

  /* ───────── 캔버스 ───────── */
  var paintQueued = false;
  function requestPaint() {
    if (paintQueued) return; paintQueued = true;
    window.requestAnimationFrame(function () { paintQueued = false; paintMain(); });
  }
  function setupCanvas() {
    canvasEl = $("#planCanvas");
    ctx = canvasEl.getContext("2d");
    var ro = new ResizeObserver(function () {
      var rect = canvasEl.getBoundingClientRect();
      var prevW = cw, prevH = ch;
      dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      cw = Math.max(1, Math.round(rect.width)); ch = Math.max(1, Math.round(rect.height));
      canvasEl.width = Math.round(cw * dpr); canvasEl.height = Math.round(ch * dpr);
      if (!viewInitialized && cw > 10 && ch > 10) { viewInitialized = true; fitView(); }
      else if (viewInitialized && (cw !== prevW || ch !== prevH)) {
        // 패널이 열리거나 닫혀 캔버스가 줄어도 보던 중심을 유지
        state.view.ox += (cw - prevW) / 2;
        state.view.oy += (ch - prevH) / 2;
      }
      requestPaint();
    });
    ro.observe(canvasEl);
    canvasEl.addEventListener("pointerdown", onPointerDown);
    canvasEl.addEventListener("pointermove", onPointerMove);
    canvasEl.addEventListener("pointerup", onPointerUp);
    canvasEl.addEventListener("pointercancel", onPointerUp);
    canvasEl.addEventListener("pointerleave", function (e) { if (!drag) { hoverWorld = null; hoverItemId = null; if (pendingItem) requestPaint(); } });
    canvasEl.addEventListener("wheel", function (e) {
      e.preventDefault();
      var p = getPos(e);
      var f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
      zoomAt(p.x, p.y, clamp(f, 0.5, 2));
    }, { passive: false });
    canvasEl.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    canvasEl.addEventListener("dblclick", function (e) {
      if (state.mode !== "overview") { rotateSelected(); return; }
      var p = getPos(e);
      var w = screenToWorld(p.x, p.y);
      var rm = hitRoom(w);
      if (rm) enterRoom(rm.id);
    });
  }
  function getPos(e) {
    var rect = canvasEl.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  /* ───────── 그리기: 기본 도형 헬퍼 ───────── */
  function rr(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  function drawGrid(c, gx0, gy0, gx1, gy1, scale, k) {
    var step, v;
    if (10 * scale >= 7) {
      c.strokeStyle = "rgba(148,163,184,0.13)"; c.lineWidth = 1 * k; c.beginPath();
      step = 10;
      for (v = Math.ceil(gx0 / step) * step; v <= gx1; v += step) { c.moveTo(v, gy0); c.lineTo(v, gy1); }
      for (v = Math.ceil(gy0 / step) * step; v <= gy1; v += step) { c.moveTo(gx0, v); c.lineTo(gx1, v); }
      c.stroke();
    }
    if (50 * scale >= 7) {
      c.strokeStyle = "rgba(100,116,139,0.17)"; c.lineWidth = 1 * k; c.beginPath();
      step = 50;
      for (v = Math.ceil(gx0 / step) * step; v <= gx1; v += step) { c.moveTo(v, gy0); c.lineTo(v, gy1); }
      for (v = Math.ceil(gy0 / step) * step; v <= gy1; v += step) { c.moveTo(gx0, v); c.lineTo(gx1, v); }
      c.stroke();
    }
    if (100 * scale >= 6) {
      c.strokeStyle = "rgba(71,85,105,0.22)"; c.lineWidth = 1 * k; c.beginPath();
      step = 100;
      for (v = Math.ceil(gx0 / step) * step; v <= gx1; v += step) { c.moveTo(v, gy0); c.lineTo(v, gy1); }
      for (v = Math.ceil(gy0 / step) * step; v <= gy1; v += step) { c.moveTo(gx0, v); c.lineTo(gx1, v); }
      c.stroke();
    }
  }

  function drawLabelPill(c, cx, cy, text, k, bg, fg) {
    c.save();
    c.font = "700 " + (11.5 * k) + "px " + FONT;
    var tw = c.measureText(text).width, pw = tw + 14 * k, ph = 20 * k;
    c.fillStyle = bg || "#1e293b"; rr(c, cx - pw / 2, cy - ph / 2, pw, ph, 6 * k); c.fill();
    c.fillStyle = fg || "#ffffff"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, cx, cy + 0.5 * k);
    c.restore();
  }

  /* ───────── 그리기: 가구 형태 ───────── */
  /* ───────── 그리기: 가구 일러스트 (따뜻한 탑다운 아이콘) ───────── */
  function drawFurniture(c, cat, w, h, k, opts) {
    opts = opts || {};
    var x0 = -w / 2, y0 = -h / 2, x1 = w / 2, y1 = h / 2;
    var lw = 1.15 * k, edge = "rgba(15,23,42,0.40)";
    c.lineJoin = "round"; c.lineCap = "round";

    // 전체 도면용: 정돈된 실루엣
    if (opts.simple) {
      c.fillStyle = cat.fill; c.strokeStyle = cat.stroke; c.lineWidth = 1.25 * k;
      rr(c, x0 + 1 * k, y0 + 1 * k, w - 2 * k, h - 2 * k, Math.min(7 * k, Math.min(w, h) * 0.22));
      c.fill(); c.stroke();
      c.strokeStyle = "rgba(255,255,255,0.55)"; c.lineWidth = 1 * k;
      rr(c, x0 + 3.5 * k, y0 + 3.5 * k, w - 7 * k, h - 7 * k, Math.min(5 * k, Math.min(w, h) * 0.16));
      c.stroke();
      return;
    }

    switch (cat.shape) {
      case "bed": {
        c.fillStyle = cat.accent; rr(c, x0, y0, w, h, 6 * k); c.fill();
        c.fillStyle = "#ffffff"; c.strokeStyle = edge; c.lineWidth = lw;
        rr(c, x0 + 1.5 * k, y0 + 1.5 * k, w - 3 * k, h - 3 * k, 5 * k); c.fill(); c.stroke();
        c.fillStyle = cat.fill;
        rr(c, x0 + 3.5 * k, y0 + h * 0.30, w - 7 * k, h * 0.665, 4 * k); c.fill();
        c.strokeStyle = cat.stroke; c.lineWidth = lw; c.stroke();
        c.strokeStyle = "rgba(255,255,255,0.75)"; c.lineWidth = 2.2 * k;
        c.beginPath(); c.moveTo(x0 + 6 * k, y0 + h * 0.35); c.lineTo(x1 - 6 * k, y0 + h * 0.35); c.stroke();
        c.strokeStyle = "rgba(15,23,42,0.10)"; c.lineWidth = 1 * k;
        c.beginPath(); c.moveTo(x0 + 6 * k, y0 + h * 0.74); c.lineTo(x1 - 6 * k, y0 + h * 0.74); c.stroke();
        var np = cat.pillows || (w >= 120 ? 2 : 1), pw = Math.min(w * 0.36, 54), ph = Math.min(h * 0.15, 28);
        var pg = (w - np * pw) / (np + 1);
        for (var bi = 0; bi < np; bi++) {
          var bx = x0 + pg + bi * (pw + pg), by = y0 + h * 0.06;
          c.fillStyle = "#ffffff"; c.strokeStyle = "rgba(15,23,42,0.26)"; c.lineWidth = lw;
          rr(c, bx, by, pw, ph, Math.min(ph / 2, 9 * k)); c.fill(); c.stroke();
          c.strokeStyle = "rgba(15,23,42,0.12)"; c.lineWidth = 1 * k;
          c.beginPath(); c.moveTo(bx + 4 * k, by + ph * 0.62); c.lineTo(bx + pw - 4 * k, by + ph * 0.62); c.stroke();
        }
        c.fillStyle = cat.stroke; c.globalAlpha = 0.9;
        rr(c, x0 + 2 * k, y0 - 1.2 * k, w - 4 * k, 3 * k, 1.4 * k); c.fill(); c.globalAlpha = 1;
        break;
      }
      case "sofa": {
        var arm = Math.min(w * 0.085, 14);
        c.fillStyle = cat.fill; c.strokeStyle = edge; c.lineWidth = lw;
        rr(c, x0 + 1 * k, y0 + 1 * k, w - 2 * k, h - 2 * k, 8 * k); c.fill(); c.stroke();
        c.fillStyle = cat.accent; c.strokeStyle = "rgba(15,23,42,0.10)"; c.lineWidth = 1 * k;
        rr(c, x0 + 3 * k, y0 + 2.5 * k, w - 6 * k, h * 0.26, 5 * k); c.fill(); c.stroke();
        c.fillStyle = cat.accent;
        rr(c, x0 + 1.5 * k, y0 + 2 * k, arm, h - 4 * k, 5 * k); c.fill(); c.stroke();
        rr(c, x1 - arm - 1.5 * k, y0 + 2 * k, arm, h - 4 * k, 5 * k); c.fill(); c.stroke();
        var cn = Math.max(2, Math.round(w / 80)), sx = x0 + arm + 2.5 * k, ex = x1 - arm - 2.5 * k, cwd = (ex - sx) / cn;
        for (var ci = 0; ci < cn; ci++) {
          var cxp = sx + cwd * ci + cwd * 0.05, cwp = cwd * 0.9;
          c.fillStyle = "#ffffff"; c.globalAlpha = 0.55;
          rr(c, cxp, y0 + h * 0.33, cwp, h * 0.60, 4 * k); c.fill(); c.globalAlpha = 1;
          c.strokeStyle = "rgba(15,23,42,0.13)"; c.lineWidth = 1 * k;
          rr(c, cxp, y0 + h * 0.33, cwp, h * 0.60, 4 * k); c.stroke();
        }
        break;
      }
      case "lsofa": {
        var seatD = h * 0.52, chW = w * 0.34;
        c.fillStyle = cat.fill; c.strokeStyle = edge; c.lineWidth = lw;
        c.beginPath();
        c.moveTo(x0 + 3 * k, y0 + 3 * k); c.lineTo(x1 - 3 * k, y0 + 3 * k); c.lineTo(x1 - 3 * k, y1 - 3 * k);
        c.lineTo(x1 - chW, y1 - 3 * k); c.lineTo(x1 - chW, y0 + seatD); c.lineTo(x0 + 3 * k, y0 + seatD);
        c.closePath(); c.fill(); c.stroke();
        c.fillStyle = cat.accent;
        rr(c, x0 + 4 * k, y0 + 4 * k, w - 8 * k, h * 0.16, 4 * k); c.fill();
        rr(c, x1 - 16 * k, y0 + seatD - 4 * k, 12 * k, h - seatD - 2 * k, 4 * k); c.fill();
        c.strokeStyle = "rgba(15,23,42,0.14)"; c.lineWidth = 1 * k;
        c.beginPath(); c.moveTo(x0 + w * 0.34, y0 + h * 0.22); c.lineTo(x0 + w * 0.34, y0 + seatD - 3 * k); c.stroke();
        c.beginPath(); c.moveTo(x1 - chW + 3 * k, y0 + h * 0.56); c.lineTo(x1 - 4 * k, y0 + h * 0.56); c.stroke();
        break;
      }
      case "table": case "dining4": case "dining6": case "island": {
        c.fillStyle = cat.fill; c.strokeStyle = cat.stroke; c.lineWidth = lw + 0.2;
        rr(c, x0 + 2 * k, y0 + 2 * k, w - 4 * k, h - 4 * k, 5 * k); c.fill(); c.stroke();
        c.strokeStyle = "rgba(255,255,255,0.62)"; c.lineWidth = 1.6 * k;
        rr(c, x0 + 5 * k, y0 + 5 * k, w - 10 * k, h - 10 * k, 3 * k); c.stroke();
        if (cat.shape === "dining4" || cat.shape === "dining6") {
          var cnum = cat.shape === "dining6" ? 3 : 2, cd = Math.min(h * 0.24, 20);
          var usable = w * 0.84, slot = usable / cnum, chw = slot * 0.62;
          c.fillStyle = cat.accent; c.strokeStyle = "rgba(15,23,42,0.26)"; c.lineWidth = lw * 0.9;
          for (var q = 0; q < cnum; q++) {
            var qx = x0 + (w - usable) / 2 + slot * q + (slot - chw) / 2;
            rr(c, qx, y0 - cd * 0.5, chw, cd, 3 * k); c.fill(); c.stroke();
            rr(c, qx, y1 - cd * 0.5, chw, cd, 3 * k); c.fill(); c.stroke();
          }
        } else if (cat.shape === "island") {
          c.strokeStyle = "rgba(15,23,42,0.16)"; c.lineWidth = 1 * k;
          rr(c, x0 + w * 0.10, y0 + h * 0.22, w * 0.28, h * 0.56, 3 * k); c.stroke();
          rr(c, x0 + w * 0.46, y0 + h * 0.22, w * 0.18, h * 0.56, 3 * k); c.stroke();
        }
        break;
      }
      case "tv": {
        c.fillStyle = cat.fill; c.strokeStyle = cat.stroke; c.lineWidth = lw;
        rr(c, x0 + 1.5 * k, y0 + 1.5 * k, w - 3 * k, h - 3 * k, 3 * k); c.fill(); c.stroke();
        c.fillStyle = "#2f3b4c";
        rr(c, x0 + w * 0.16, y0 + 4 * k, w * 0.68, Math.min(9, h * 0.2), 1.5 * k); c.fill();
        c.fillStyle = "rgba(160,200,235,0.55)";
        rr(c, x0 + w * 0.19, y0 + 5.2 * k, w * 0.62, Math.min(6, h * 0.13), 1 * k); c.fill();
        c.strokeStyle = "rgba(15,23,42,0.16)"; c.lineWidth = 1 * k;
        c.beginPath(); c.moveTo(x0 + 6 * k, y0 + h - 6 * k); c.lineTo(x1 - 6 * k, y0 + h - 6 * k); c.stroke();
        break;
      }
      case "wardrobe": {
        c.fillStyle = cat.fill; c.strokeStyle = cat.stroke; c.lineWidth = lw;
        rr(c, x0 + 1.5 * k, y0 + 1.5 * k, w - 3 * k, h - 3 * k, 2.5 * k); c.fill(); c.stroke();
        var vert = w >= h;
        c.strokeStyle = "rgba(15,23,42,0.20)"; c.lineWidth = 1.1 * k;
        c.beginPath();
        if (vert) { c.moveTo(0, y0 + 4 * k); c.lineTo(0, y1 - 4 * k); } else { c.moveTo(x0 + 4 * k, 0); c.lineTo(x1 - 4 * k, 0); }
        c.stroke();
        c.fillStyle = "rgba(15,23,42,0.42)";
        if (vert) { rr(c, -5 * k, -8 * k, 2 * k, 16 * k, 1 * k); c.fill(); rr(c, 3 * k, -8 * k, 2 * k, 16 * k, 1 * k); c.fill(); }
        else { rr(c, -8 * k, -5 * k, 16 * k, 2 * k, 1 * k); c.fill(); rr(c, -8 * k, 3 * k, 16 * k, 2 * k, 1 * k); c.fill(); }
        c.strokeStyle = "rgba(255,255,255,0.55)"; c.lineWidth = 1.5 * k;
        if (vert) { c.beginPath(); c.moveTo(x0 + 6 * k, y0 + 5 * k); c.lineTo(x0 + 6 * k, y1 - 5 * k); c.stroke(); }
        break;
      }
      case "fridge": {
        c.fillStyle = "#f4f7fa"; c.strokeStyle = cat.stroke; c.lineWidth = lw;
        rr(c, x0 + 1.5 * k, y0 + 1.5 * k, w - 3 * k, h - 3 * k, 4 * k); c.fill(); c.stroke();
        c.strokeStyle = "rgba(15,23,42,0.18)"; c.lineWidth = 1 * k;
        c.beginPath(); c.moveTo(x0 + 4 * k, y0 + h * 0.33); c.lineTo(x1 - 4 * k, y0 + h * 0.33); c.stroke();
        c.fillStyle = "rgba(15,23,42,0.42)";
        rr(c, x0 + w * 0.18, y0 + h * 0.36, 2 * k, 10 * k, 1 * k); c.fill();
        rr(c, x0 + w * 0.18, y0 + h * 0.52, 2 * k, 10 * k, 1 * k); c.fill();
        c.fillStyle = "rgba(255,255,255,0.7)";
        rr(c, x0 + 5 * k, y0 + 5 * k, w * 0.5, 2.5 * k, 1 * k); c.fill();
        break;
      }
      case "washer": {
        c.fillStyle = cat.fill; c.strokeStyle = cat.stroke; c.lineWidth = lw;
        rr(c, x0 + 1.5 * k, y0 + 1.5 * k, w - 3 * k, h - 3 * k, 4 * k); c.fill(); c.stroke();
        var wr = Math.min(w, h) * 0.30;
        c.fillStyle = "#ffffff"; c.strokeStyle = cat.stroke; c.lineWidth = lw;
        c.beginPath(); c.arc(0, 2 * k, wr, 0, Math.PI * 2); c.fill(); c.stroke();
        c.fillStyle = "rgba(147,197,253,0.55)";
        c.beginPath(); c.arc(0, 2 * k, wr * 0.62, 0, Math.PI * 2); c.fill();
        c.strokeStyle = "rgba(15,23,42,0.16)"; c.lineWidth = 1 * k;
        c.beginPath(); c.arc(0, 2 * k, wr * 0.34, 0, Math.PI * 2); c.stroke();
        c.fillStyle = "rgba(15,23,42,0.30)";
        rr(c, x1 - 13 * k, y0 + 4 * k, 6 * k, 3 * k, 1 * k); c.fill();
        break;
      }
      case "dresser": {
        c.fillStyle = cat.fill; c.strokeStyle = cat.stroke; c.lineWidth = lw;
        rr(c, x0 + 1.5 * k, y0 + 1.5 * k, w - 3 * k, h - 3 * k, 3 * k); c.fill(); c.stroke();
        var mr = Math.min(h * 0.32, w * 0.14);
        c.fillStyle = "#eaf4fb"; c.strokeStyle = "rgba(15,23,42,0.22)"; c.lineWidth = lw;
        c.beginPath(); c.arc(x0 + w * 0.24, 0, mr, 0, Math.PI * 2); c.fill(); c.stroke();
        c.strokeStyle = "rgba(15,23,42,0.14)"; c.lineWidth = 1 * k;
        c.beginPath();
        c.moveTo(x0 + w * 0.46, y0 + 4 * k); c.lineTo(x1 - 5 * k, y0 + 4 * k);
        c.moveTo(x0 + w * 0.46, 0); c.lineTo(x1 - 5 * k, 0);
        c.moveTo(x0 + w * 0.46, y1 - 4 * k); c.lineTo(x1 - 5 * k, y1 - 4 * k);
        c.stroke();
        c.fillStyle = "rgba(15,23,42,0.38)";
        rr(c, x0 + w * 0.62, -1 * k, 7 * k, 2 * k, 1 * k); c.fill();
        break;
      }
      case "nightstand": {
        c.fillStyle = cat.fill; c.strokeStyle = cat.stroke; c.lineWidth = lw;
        rr(c, x0 + 1.5 * k, y0 + 1.5 * k, w - 3 * k, h - 3 * k, 3 * k); c.fill(); c.stroke();
        c.fillStyle = "#fff3c4"; c.strokeStyle = "rgba(15,23,42,0.18)"; c.lineWidth = 1 * k;
        c.beginPath(); c.arc(-w * 0.16, 0, Math.min(w, h) * 0.18, 0, Math.PI * 2); c.fill(); c.stroke();
        c.fillStyle = "rgba(15,23,42,0.32)";
        rr(c, w * 0.06, -1 * k, w * 0.22, 2 * k, 1 * k); c.fill();
        break;
      }
      case "armchair": {
        c.fillStyle = cat.fill; c.strokeStyle = edge; c.lineWidth = lw;
        rr(c, x0 + 1.5 * k, y0 + 1.5 * k, w - 3 * k, h - 3 * k, 12 * k); c.fill(); c.stroke();
        c.fillStyle = cat.accent;
        rr(c, x0 + 4 * k, y0 + 3 * k, w - 8 * k, h * 0.26, 8 * k); c.fill();
        c.fillStyle = "rgba(255,255,255,0.5)";
        rr(c, x0 + w * 0.18, y0 + h * 0.36, w * 0.64, h * 0.5, 8 * k); c.fill();
        c.strokeStyle = "rgba(15,23,42,0.12)"; c.lineWidth = 1 * k;
        rr(c, x0 + w * 0.18, y0 + h * 0.36, w * 0.64, h * 0.5, 8 * k); c.stroke();
        break;
      }
      case "lamp": {
        var lr = Math.min(w, h) * 0.46;
        var grd = c.createRadialGradient(0, 0, lr * 0.2, 0, 0, lr * 1.4);
        grd.addColorStop(0, "rgba(253,224,140,0.5)"); grd.addColorStop(1, "rgba(253,224,140,0)");
        c.fillStyle = grd; c.beginPath(); c.arc(0, 0, lr * 1.4, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#fff6d8"; c.strokeStyle = cat.stroke; c.lineWidth = lw;
        c.beginPath(); c.arc(0, 0, lr, 0, Math.PI * 2); c.fill(); c.stroke();
        c.fillStyle = "#ffe9a8"; c.beginPath(); c.arc(0, 0, lr * 0.58, 0, Math.PI * 2); c.fill();
        c.strokeStyle = "rgba(15,23,42,0.18)"; c.lineWidth = 1 * k;
        c.beginPath(); c.arc(0, 0, lr * 0.24, 0, Math.PI * 2); c.stroke();
        break;
      }
      case "plant": {
        var pr = Math.min(w, h) * 0.46;
        c.fillStyle = "#c98b5e"; c.strokeStyle = "#8a5c3a"; c.lineWidth = lw;
        c.beginPath(); c.arc(0, 0, pr, 0, Math.PI * 2); c.fill(); c.stroke();
        c.fillStyle = "#7fae52";
        for (var li = 0; li < 8; li++) {
          var ang = li * Math.PI / 4 + 0.2;
          c.save(); c.translate(Math.cos(ang) * pr * 0.5, Math.sin(ang) * pr * 0.5); c.rotate(ang);
          c.beginPath(); c.ellipse(0, 0, pr * 0.44, pr * 0.24, 0, 0, Math.PI * 2); c.fill();
          c.restore();
        }
        c.fillStyle = "#4e8a35"; c.beginPath(); c.arc(0, 0, pr * 0.30, 0, Math.PI * 2); c.fill();
        c.fillStyle = "rgba(255,255,255,0.35)"; c.beginPath(); c.arc(-pr * 0.12, -pr * 0.14, pr * 0.12, 0, Math.PI * 2); c.fill();
        break;
      }
      case "rug": {
        c.fillStyle = cat.fill; c.strokeStyle = cat.stroke; c.lineWidth = 1.2 * k;
        rr(c, x0 + 1 * k, y0 + 1 * k, w - 2 * k, h - 2 * k, 4 * k); c.fill(); c.stroke();
        c.strokeStyle = "rgba(255,255,255,0.6)"; c.lineWidth = 1.6 * k;
        rr(c, x0 + 7 * k, y0 + 7 * k, w - 14 * k, h - 14 * k, 3 * k); c.stroke();
        c.strokeStyle = "rgba(15,23,42,0.08)"; c.lineWidth = 1 * k;
        rr(c, x0 + 12 * k, y0 + 12 * k, w - 24 * k, h - 24 * k, 2 * k); c.stroke();
        c.strokeStyle = "rgba(15,23,42,0.16)"; c.lineWidth = 1 * k;
        if (w >= h) { for (var fi = 0; fi < 9; fi++) { var fy = y0 + (h * (fi + 0.5)) / 9; c.beginPath(); c.moveTo(x0 - 3 * k, fy); c.lineTo(x0, fy); c.moveTo(x1, fy); c.lineTo(x1 + 3 * k, fy); c.stroke(); } }
        else { for (var fj = 0; fj < 9; fj++) { var fx = x0 + (w * (fj + 0.5)) / 9; c.beginPath(); c.moveTo(fx, y0 - 3 * k); c.lineTo(fx, y0); c.moveTo(fx, y1); c.lineTo(fx, y1 + 3 * k); c.stroke(); } }
        break;
      }
      case "art": {
        c.fillStyle = "#ffffff"; c.strokeStyle = "#7a5a2c"; c.lineWidth = 1.4 * k;
        rr(c, x0 + 0.5 * k, y0 + 0.5 * k, w - 1 * k, h - 1 * k, 1.2 * k); c.fill(); c.stroke();
        c.fillStyle = cat.accent; c.globalAlpha = 0.85;
        rr(c, x0 + 3 * k, y0 + 1 * k, w - 6 * k, Math.max(1, h - 2 * k), 0.5 * k); c.fill();
        c.globalAlpha = 1;
        break;
      }
      case "shoe": {
        c.fillStyle = cat.fill; c.strokeStyle = cat.stroke; c.lineWidth = lw;
        rr(c, x0 + 1.5 * k, y0 + 1.5 * k, w - 3 * k, h - 3 * k, 3 * k); c.fill(); c.stroke();
        var doors = Math.max(2, Math.round(w / 45)), dw = (w - 6 * k) / doors;
        c.strokeStyle = "rgba(15,23,42,0.18)"; c.lineWidth = 1 * k;
        for (var di = 1; di < doors; di++) { c.beginPath(); c.moveTo(x0 + 3 * k + dw * di, y0 + 3 * k); c.lineTo(x0 + 3 * k + dw * di, y1 - 3 * k); c.stroke(); }
        c.fillStyle = "rgba(15,23,42,0.32)";
        for (var dj = 0; dj < doors; dj++) { rr(c, x0 + 3 * k + dw * dj + dw * 0.5 - 3 * k, 0, 6 * k, 2 * k, 1 * k); c.fill(); }
        break;
      }
      case "mat": {
        c.fillStyle = cat.fill; c.strokeStyle = cat.stroke; c.lineWidth = 1.1 * k;
        rr(c, x0 + 1 * k, y0 + 1 * k, w - 2 * k, h - 2 * k, 5 * k); c.fill(); c.stroke();
        c.strokeStyle = "rgba(255,255,255,0.7)"; c.lineWidth = 1.4 * k; c.setLineDash([5 * k, 4 * k]);
        rr(c, x0 + 5 * k, y0 + 5 * k, w - 10 * k, h - 10 * k, 3 * k); c.stroke(); c.setLineDash([]);
        break;
      }
      default: {
        c.fillStyle = cat.fill; c.strokeStyle = cat.stroke; c.lineWidth = lw;
        rr(c, x0 + 1 * k, y0 + 1 * k, w - 2 * k, h - 2 * k, 3 * k); c.fill(); c.stroke();
      }
    }
  }

  function drawItem(c, it, scale, k, opts) {
    opts = opts || {};
    var cat = itemCatalog(it);
    var f = itemFootprint(it);
    var cx = f.x + f.w / 2, cy = f.y + f.h / 2;
    c.save();
    if (opts.ghost) c.globalAlpha = 0.66;
    else if (opts.dim) c.globalAlpha = 0.26;
    c.translate(cx, cy);
    c.rotate(((it.rot || 0) * Math.PI) / 180);
    if (!opts.export && !opts.ghost && !opts.simple) {
      c.save(); c.shadowColor = "rgba(15,23,42,0.13)"; c.shadowBlur = 3.5 * k; c.shadowOffsetY = 1.2 * k;
      c.fillStyle = "rgba(0,0,0,0.001)"; rr(c, -it.w / 2 + 1, -it.h / 2 + 1, it.w - 2, it.h - 2, 4); c.fill(); c.restore();
    }
    drawFurniture(c, cat, it.w, it.h, k, opts);
    c.restore();

    // 라벨 — 필요한 때만(선택·호버·내보내기) 아이템 아래에 작게
    if (!opts.ghost && !opts.simple && !opts.dim && opts.label !== false) {
      var wpx = f.w * scale;
      if (wpx >= 74) {
        c.save();
        c.font = "700 " + (9.5 * k) + "px " + FONT;
        var label = cat.short || cat.name;
        c.textAlign = "center"; c.textBaseline = "middle";
        var ly = f.y + f.h + 7 * k;
        c.lineWidth = 2.4 * k; c.strokeStyle = "rgba(255,255,255,0.78)"; c.strokeText(label, cx, ly);
        c.fillStyle = cat.ink || "#334155"; c.fillText(label, cx, ly);
        c.restore();
      }
    }
  }

  /* ───────── 그리기: 문 · 창문 ───────── */
  /* 문 · 창문 · 현관문 */
  function drawOpening(c, op, k, opts) {
    opts = opts || {};
    var g = openingGeom(op); if (!g) return;
    var w2 = g.w / 2, cx = g.cx, cy = g.cy;
    var isMain = op.kind === "door" && op.subtype === "main";
    c.save();
    if (opts.dim) c.globalAlpha = 0.18;

    // 벽을 지우는 개구부
    c.strokeStyle = PAPER; c.lineWidth = WALL_T + 3; c.lineCap = "butt";
    c.beginPath();
    if (g.horizontal) { c.moveTo(cx - w2, cy); c.lineTo(cx + w2, cy); } else { c.moveTo(cx, cy - w2); c.lineTo(cx, cy + w2); }
    c.stroke();

    if (op.kind === "window") {
      c.fillStyle = "rgba(51,65,85,0.05)"; c.strokeStyle = "#5b6b80"; c.lineWidth = 1.2 * k;
      if (g.horizontal) {
        c.fillRect(cx - w2, cy - 3.5, g.w, 7); c.strokeRect(cx - w2, cy - 3.5, g.w, 7);
        c.beginPath(); c.moveTo(cx - w2, cy); c.lineTo(cx + w2, cy); c.lineWidth = 0.9 * k; c.stroke();
      } else {
        c.fillRect(cx - 3.5, cy - w2, 7, g.w); c.strokeRect(cx - 3.5, cy - w2, 7, g.w);
        c.beginPath(); c.moveTo(cx, cy - w2); c.lineTo(cx, cy + w2); c.lineWidth = 0.9 * k; c.stroke();
      }
      c.restore(); return;
    }

    var t = g.horizontal ? { x: 1, y: 0 } : { x: 0, y: 1 };
    var n = { x: g.nx, y: g.ny };
    var ink = isMain ? "#0f172a" : "#48566b";

    if (op.subtype === "sliding") {
      c.strokeStyle = ink; c.lineWidth = 1.1 * k; c.fillStyle = "#ffffff";
      if (g.horizontal) {
        rr(c, cx - w2, cy - 4.2, w2 + 3, 3.4, 1); c.fill(); c.stroke();
        rr(c, cx - 3, cy + 0.8, w2 + 3, 3.4, 1); c.fill(); c.stroke();
      } else {
        rr(c, cx - 4.2, cy - w2, 3.4, w2 + 3, 1); c.fill(); c.stroke();
        rr(c, cx + 0.8, cy - 3, 3.4, w2 + 3, 1); c.fill(); c.stroke();
      }
      c.restore(); return;
    }

    // 여닫이 / 현관문: 힌지 + 문짝 + 얇은 90° 호 (가구와 싸우지 않게)
    var hinge = { x: cx - t.x * w2, y: cy - t.y * w2 };
    var tip = { x: hinge.x + n.x * g.w, y: hinge.y + n.y * g.w };
    var a0 = Math.atan2(t.y, t.x), a1 = Math.atan2(n.y, n.x);
    var d = a1 - a0; while (d < 0) d += Math.PI * 2; while (d >= Math.PI * 2) d -= Math.PI * 2;
    c.strokeStyle = "rgba(30,41,59,0.22)"; c.lineWidth = 1 * k;
    c.setLineDash([3.5 * k, 3 * k]);
    c.beginPath();
    if (d <= Math.PI) c.arc(hinge.x, hinge.y, g.w, a0, a1, false); else c.arc(hinge.x, hinge.y, g.w, a1, a0, false);
    c.stroke();
    c.setLineDash([]);
    c.strokeStyle = ink; c.lineWidth = (isMain ? 3.4 : 2.1) * k; c.lineCap = "round";
    c.beginPath(); c.moveTo(hinge.x, hinge.y); c.lineTo(tip.x, tip.y); c.stroke();
    if (isMain) {
      // 문짝 두께선
      var px = -n.y, py = n.x;
      c.lineWidth = 1.2 * k;
      c.beginPath(); c.moveTo(hinge.x + n.x * 7 * k, hinge.y + n.y * 7 * k); c.lineTo(tip.x + n.x * 7 * k, tip.y + n.y * 7 * k); c.stroke();
      px = px; py = py;
    }
    c.fillStyle = ink; c.beginPath(); c.arc(hinge.x, hinge.y, 2.1 * k, 0, Math.PI * 2); c.fill();

    if (isMain) {
      // 문턱선 (바깥쪽)
      var off = WALL_T / 2 + 3;
      c.strokeStyle = ENTRY_INK; c.lineWidth = 2.6 * k; c.lineCap = "butt";
      c.beginPath();
      if (g.horizontal) { var ty = cy - n.y * off; c.moveTo(cx - w2, ty); c.lineTo(cx + w2, ty); }
      else { var tx = cx - n.x * off; c.moveTo(tx, cy - w2); c.lineTo(tx, cy + w2); }
      c.stroke();

      // 바깥 → 안쪽 화살표
      var p0 = { x: cx - n.x * 40, y: cy - n.y * 40 };
      var p1 = { x: cx + n.x * 36, y: cy + n.y * 36 };
      c.strokeStyle = ENTRY_INK; c.lineWidth = 3.2 * k; c.lineCap = "round";
      c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.stroke();
      var ang = Math.atan2(n.y, n.x), ah = 15;
      c.lineWidth = 2.8 * k;
      c.beginPath();
      c.moveTo(p1.x, p1.y); c.lineTo(p1.x - Math.cos(ang - 0.55) * ah, p1.y - Math.sin(ang - 0.55) * ah);
      c.moveTo(p1.x, p1.y); c.lineTo(p1.x - Math.cos(ang + 0.55) * ah, p1.y - Math.sin(ang + 0.55) * ah);
      c.stroke();

      // 🚪 현관 배지 (바깥쪽, 종이 밖으로 나가면 안쪽)
      var B = state.bounds, bx = cx - n.x * 44, by = cy - n.y * 44;
      if (bx < 14 || bx > B.w - 14 || by < 14 || by > B.h - 14) { bx = cx + n.x * 52; by = cy + n.y * 40; }
      drawLabelPill(c, bx, by, "🚪 현관", k, ENTRY_INK, "#ffffff");
    }
    c.restore();
  }

  /* ───────── 그리기: 방 · 전체 도면 ───────── */
  function rectOverlapArea(a, b) {
    var w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    var h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return (w > 0 && h > 0) ? w * h : 0;
  }
  function mixWhite(hex, amt) {
    var n = parseInt(String(hex).replace("#", ""), 16);
    if (isNaN(n)) return hex;
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    r = Math.round(r + (255 - r) * amt); g = Math.round(g + (255 - g) * amt); b = Math.round(b + (255 - b) * amt);
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  function drawRoomLabel(c, r, scale, k, opts) {
    opts = opts || {};
    var t = roomType(r.type);
    var wpx = r.w * scale, hpx = r.h * scale;
    if (wpx < 38 || hpx < 18) return;
    var dim = !!opts.dim;
    var showDims = !dim && wpx >= 92 && hpx >= 54;
    var showArea = !dim && wpx >= 104 && hpx >= 84;
    var area = roomAreaM2(r), py = area / PYEONG_M2;
    var dimsText = r.w + " × " + r.h + " cm";
    var areaText = fmt1(area) + "㎡ · " + fmt1(py) + "평";
    var nameSize = (dim ? 11.5 : 14) * k;
    var subSize = 10.5 * k;
    var lineGap = (dim ? 13 : 15) * k;

    c.save();
    c.textAlign = "center"; c.textBaseline = "middle";
    c.font = "800 " + nameSize + "px " + FONT;
    var nameW = c.measureText(r.name).width;
    var dimsW = 0, areaW = 0;
    c.font = "700 " + subSize + "px " + FONT;
    if (showDims) dimsW = c.measureText(dimsText).width;
    if (showArea) areaW = c.measureText(areaText).width;
    var lines = 1 + (showDims ? 1 : 0) + (showArea ? 1 : 0);
    var boxW = Math.max(nameW, dimsW, areaW) + 12 * k;
    var boxH = lines * lineGap + 3 * k;

    // 가구를 피해 라벨 자리를 고른다
    var solids = [];
    for (var si = 0; si < state.items.length; si++) {
      var sit = state.items[si];
      if (itemCatalog(sit).rug) continue;
      var sf = itemFootprint(sit);
      if (sf.x + sf.w / 2 < r.x || sf.x + sf.w / 2 > r.x + r.w || sf.y + sf.h / 2 < r.y || sf.y + sf.h / 2 > r.y + r.h) continue;
      solids.push({ x: sf.x - 3, y: sf.y - 3, w: sf.w + 6, h: sf.h + 6 });
    }
    var cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    var cands = [
      { x: cx, y: cy, w: 1.0 },
      { x: cx, y: r.y + boxH / 2 + 9 * k, w: 0.92 },
      { x: cx, y: r.y + r.h - boxH / 2 - 9 * k, w: 0.86 },
      { x: r.x + boxW / 2 + 9 * k, y: cy, w: 0.8 },
      { x: r.x + r.w - boxW / 2 - 9 * k, y: cy, w: 0.8 },
      { x: cx, y: r.y + r.h * 0.27, w: 0.55 },
      { x: cx, y: r.y + r.h * 0.73, w: 0.55 }
    ];
    var best = cands[0], bestScore = Infinity;
    for (var ci = 0; ci < cands.length; ci++) {
      var cd = cands[ci];
      var box = { x: cd.x - boxW / 2, y: cd.y - boxH / 2, w: boxW, h: boxH };
      var score = 0;
      for (var sj = 0; sj < solids.length; sj++) score += rectOverlapArea(box, solids[sj]);
      var outW = Math.max(0, r.x - box.x) + Math.max(0, box.x + box.w - (r.x + r.w));
      var outH = Math.max(0, r.y - box.y) + Math.max(0, box.y + box.h - (r.y + r.h));
      score += (outW * boxH + outH * boxW) * 2.5;
      score -= cd.w * 6;
      if (score < bestScore) { bestScore = score; best = cd; }
    }

    var top = best.y - boxH / 2 + lineGap / 2 + 1 * k;
    var halo = "rgba(255,255,255,0.86)";
    if (!dim) {
      // 가구 위에서도 읽히게 얕은 흰 칩
      c.fillStyle = "rgba(255,255,255,0.74)";
      rr(c, best.x - boxW / 2, best.y - boxH / 2, boxW, boxH, 6 * k); c.fill();
      c.strokeStyle = "rgba(148,163,184,0.26)"; c.lineWidth = 1 * k; c.stroke();
    }
    if (dim) c.globalAlpha = 0.55;
    c.font = "800 " + nameSize + "px " + FONT;
    c.lineWidth = 3 * k; c.strokeStyle = halo; c.strokeText(r.name, best.x, top);
    c.fillStyle = dim ? "#94a3b8" : t.ink; c.fillText(r.name, best.x, top);
    if (showDims) {
      c.font = "700 " + subSize + "px " + FONT;
      c.lineWidth = 2.8 * k; c.strokeStyle = halo; c.strokeText(dimsText, best.x, top + lineGap);
      c.fillStyle = "#475569"; c.fillText(dimsText, best.x, top + lineGap);
    }
    if (showArea) {
      c.font = "700 " + subSize + "px " + FONT;
      c.globalAlpha = dim ? 0.4 : 0.9;
      c.lineWidth = 2.6 * k; c.strokeStyle = halo; c.strokeText(areaText, best.x, top + lineGap * 2);
      c.fillStyle = t.ink; c.fillText(areaText, best.x, top + lineGap * 2);
    }
    c.restore();
  }

  function paintPlan(c, view, vw, vh, opts) {
    opts = opts || {};
    var isExport = opts.mode === "export";
    var scale = view.scale, k = 1 / scale;
    c.save();
    c.translate(view.ox, view.oy);
    c.scale(scale, scale);

    var wx0 = (0 - view.ox) / scale, wy0 = (0 - view.oy) / scale;
    var wx1 = (vw - view.ox) / scale, wy1 = (vh - view.oy) / scale;
    var B = state.bounds;

    // 도면 종이
    c.save();
    if (!isExport) { c.shadowColor = "rgba(15,23,42,0.10)"; c.shadowBlur = 18 * k; c.shadowOffsetY = 3 * k; }
    c.fillStyle = PAPER; c.fillRect(0, 0, B.w, B.h);
    c.restore();

    // 격자 (종이 안쪽만)
    if (state.showGrid || isExport) {
      c.save(); c.beginPath(); c.rect(0, 0, B.w, B.h); c.clip();
      var gx0 = Math.max(0, wx0), gy0 = Math.max(0, wy0), gx1 = Math.min(B.w, wx1), gy1 = Math.min(B.h, wy1);
      if (gx1 > gx0 && gy1 > gy0) drawGrid(c, gx0, gy0, gx1, gy1, scale, k);
      c.restore();
    }
    // 종이 테두리
    c.strokeStyle = "#cbd5e1"; c.lineWidth = 1.6 * k; c.strokeRect(0, 0, B.w, B.h);

    // 방 · 문 · 가구 · 라벨 · 핀
    var i;
    var focusId = (!isExport && opts.mode === "focus") ? state.focusRoomId : null;
    var focusRoom = focusId ? roomById(focusId) : null;
    var isOverview = !isExport && opts.mode === "overview";
    function dimRoom(rr) { return !!(focusRoom && rr.id !== focusRoom.id); }

    // 방 바닥 — 포커스 모드에서는 다른 방을 아주 옅게
    for (i = 0; i < state.rooms.length; i++) {
      var r = state.rooms[i], t = roomType(r.type);
      c.fillStyle = dimRoom(r) ? mixWhite(t.fill, 0.74) : t.fill;
      c.fillRect(r.x, r.y, r.w, r.h);
    }
    // 벽 — 진한 건축 도면 톤
    for (i = 0; i < state.rooms.length; i++) {
      var rw = state.rooms[i];
      if (dimRoom(rw)) continue;
      c.strokeStyle = WALL_INK; c.lineWidth = WALL_T; c.lineJoin = "miter";
      c.strokeRect(rw.x, rw.y, rw.w, rw.h);
    }
    for (i = 0; i < state.rooms.length; i++) {
      var rw2 = state.rooms[i];
      if (!dimRoom(rw2)) continue;
      c.strokeStyle = "rgba(148,163,184,0.7)"; c.lineWidth = WALL_T * 0.85; c.lineJoin = "miter";
      c.strokeRect(rw2.x, rw2.y, rw2.w, rw2.h);
    }
    // 포커스 방 강조 테두리
    if (focusRoom) {
      c.save();
      c.strokeStyle = "rgba(37,99,235,0.45)"; c.lineWidth = 2.4 * k; c.setLineDash([9 * k, 6 * k]);
      c.strokeRect(focusRoom.x - 6 * k, focusRoom.y - 6 * k, focusRoom.w + 12 * k, focusRoom.h + 12 * k);
      c.restore();
    }

    // 문 · 창문 · 현관문 (다른 방 것은 옅게, 현관문은 항상 진하게)
    for (i = 0; i < state.openings.length; i++) {
      var op = state.openings[i], orm = roomById(op.roomId);
      var isMain = op.kind === "door" && op.subtype === "main";
      var odim = !!(focusRoom && orm && orm.id !== focusRoom.id) && !isMain;
      drawOpening(c, op, k, { dim: odim });
    }

    // 가구 (러그 → 벽걸이 → 나머지 순)
    var order = state.items.slice().sort(function (a, b) {
      var ca = itemCatalog(a), cb = itemCatalog(b);
      return (ca.rug ? 0 : ca.wall ? 1 : 2) - (cb.rug ? 0 : cb.wall ? 1 : 2);
    });
    for (i = 0; i < order.length; i++) {
      var itm = order[i], ifc = itemFootprint(itm);
      var icx = ifc.x + ifc.w / 2, icy = ifc.y + ifc.h / 2, iroom = null;
      for (var ri = 0; ri < state.rooms.length; ri++) {
        var rmF = state.rooms[ri];
        if (icx >= rmF.x && icx <= rmF.x + rmF.w && icy >= rmF.y && icy <= rmF.y + rmF.h) { iroom = rmF; break; }
      }
      var idim = !!(focusRoom && (!iroom || iroom.id !== focusRoom.id));
      var isSelIt = !!(selected && selected.kind === "item" && selected.id === itm.id);
      var isHoverIt = !!(hoverItemId && hoverItemId === itm.id);
      drawItem(c, itm, scale, k, {
        export: isExport, simple: isOverview || idim, dim: idim, mode: opts.mode,
        label: isExport || isSelIt || isHoverIt
      });
    }

    // 방 이름 · 치수 · 평수 (가구 위에 또렷하게)
    for (i = 0; i < state.rooms.length; i++) {
      drawRoomLabel(c, state.rooms[i], scale, k, { dim: dimRoom(state.rooms[i]) });
    }

    // 위치별 사진 핀
    for (i = 0; i < state.pins.length; i++) {
      var pinI = state.pins[i];
      var pinRoomObj = pinRoom(pinI);
      if (focusRoom && (!pinRoomObj || pinRoomObj.id !== focusRoom.id)) continue;
      drawPin(c, pinI, scale, k, { export: isExport, selected: !isExport && !!(selected && selected.kind === "pin" && selected.id === pinI.id) });
    }

    // 배치 점검 하이라이트 (방 안 모드에서만, 아주 옅게)
    if (!isExport && opts.mode === "focus" && state.checkClearance) {
      var badItems = {}, warnItems = {}, badRooms = {};
      for (i = 0; i < lastAlerts.length; i++) {
        var al = lastAlerts[i];
        for (var q = 0; q < al.ids.length; q++) {
          var id = al.ids[q];
          if (al.type === "walkway") warnItems[id] = true;
          else if (al.type === "roomOverlap") badRooms[id] = true;
          else badItems[id] = true;
        }
      }
      state.items.forEach(function (it) {
        var col = badItems[it.id] ? "rgba(220,38,38,0.85)" : null;
        if (!col) return;
        var f = itemFootprint(it);
        c.save(); c.setLineDash([4 * k, 4 * k]); c.lineWidth = 1.3 * k; c.strokeStyle = col; c.globalAlpha = 0.55;
        rr(c, f.x - 3, f.y - 3, f.w + 6, f.h + 6, 4); c.stroke();
        c.restore();
      });
      state.rooms.forEach(function (rm) {
        if (!badRooms[rm.id]) return;
        c.save(); c.setLineDash([5 * k, 4 * k]); c.lineWidth = 1.4 * k; c.globalAlpha = 0.5; c.strokeStyle = "rgba(220,38,38,0.95)";
        c.strokeRect(rm.x - 4, rm.y - 4, rm.w + 8, rm.h + 8); c.restore();
      });
    }
    c.restore();
  }

  /* ───────── 그리기: 눈금자 · 선택 · 미리보기 ───────── */
  function formatRuler(v) { return (v % 100 === 0) ? (v / 100) + "m" : String(v); }

  function paintRulers(c) {
    var R = 22, L = 30, view = state.view, scale = view.scale;
    c.save();
    c.fillStyle = "rgba(250,249,246,0.96)"; c.fillRect(0, 0, cw, R); c.fillRect(0, 0, L, ch);
    c.strokeStyle = "#d9d6cd"; c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, R + 0.5); c.lineTo(cw, R + 0.5); c.moveTo(L + 0.5, 0); c.lineTo(L + 0.5, ch); c.stroke();
    c.fillStyle = "#efede6"; c.fillRect(0, 0, L, R);
    c.fillStyle = "#64748b"; c.font = "700 10px " + FONT; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("cm", L / 2, R / 2);

    var stepCandidates = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
    var labelStep = stepCandidates[stepCandidates.length - 1], si;
    for (si = 0; si < stepCandidates.length; si++) { if (stepCandidates[si] * scale >= 48) { labelStep = stepCandidates[si]; break; } }
    var minorStep = stepCandidates[stepCandidates.length - 1];
    for (si = 0; si < stepCandidates.length; si++) { if (stepCandidates[si] * scale >= 5) { minorStep = stepCandidates[si]; break; } }

    var v;
    // 위쪽 눈금
    var start = Math.floor((0 - view.ox) / scale / minorStep) * minorStep;
    var end = (cw - view.ox) / scale;
    for (v = start; v <= end; v += minorStep) {
      var x = Math.round(view.ox + v * scale) + 0.5;
      if (x < L || x > cw) continue;
      var isLab = Math.abs(v % labelStep) < 1e-6;
      var isMid = !isLab && Math.abs(v % (labelStep / 2)) < 1e-6;
      var h = isLab ? 11 : (isMid ? 7 : 4);
      c.strokeStyle = isLab ? "#64748b" : "#b3afa3"; c.lineWidth = 1;
      c.beginPath(); c.moveTo(x, R); c.lineTo(x, R - h); c.stroke();
      if (isLab) { c.fillStyle = "#475569"; c.font = "700 10px " + FONT; c.textAlign = "left"; c.textBaseline = "bottom"; c.fillText(formatRuler(v), x + 3, R - 11); }
    }
    // 왼쪽 눈금
    start = Math.floor((0 - view.oy) / scale / minorStep) * minorStep;
    end = (ch - view.oy) / scale;
    for (v = start; v <= end; v += minorStep) {
      var y = Math.round(view.oy + v * scale) + 0.5;
      if (y < R || y > ch) continue;
      var isLabL = Math.abs(v % labelStep) < 1e-6;
      var isMidL = !isLabL && Math.abs(v % (labelStep / 2)) < 1e-6;
      var hl = isLabL ? 11 : (isMidL ? 7 : 4);
      c.strokeStyle = isLabL ? "#64748b" : "#b3afa3"; c.lineWidth = 1;
      c.beginPath(); c.moveTo(L, y); c.lineTo(L - hl, y); c.stroke();
      if (isLabL) { c.fillStyle = "#475569"; c.font = "700 10px " + FONT; c.textAlign = "right"; c.textBaseline = "top"; c.fillText(formatRuler(v), L - 3, y + 2); }
    }
    c.restore();
  }

  function getHandles() {
    if (!selected || state.tool !== "select") return [];
    var k = 1 / state.view.scale;
    if (selected.kind === "item") {
      var it = state.items.find(function (x) { return x.id === selected.id; }); if (!it) return [];
      var f = itemFootprint(it);
      var br = worldToScreen(f.x + f.w, f.y + f.h), tc = worldToScreen(f.x + f.w / 2, f.y);
      return [{ type: "resize", x: br.x, y: br.y }, { type: "rotate", x: tc.x, y: tc.y - 26 }];
    }
    if (selected.kind === "room") {
      var r = roomById(selected.id); if (!r) return [];
      var p = worldToScreen(r.x + r.w, r.y + r.h);
      return [{ type: "resize", x: p.x, y: p.y }];
    }
    return [];
  }

  function paintSelection(c) {
    if (!selected) return;
    var k = 1 / state.view.scale, v = state.view;
    c.save();
    c.translate(v.ox, v.oy); c.scale(v.scale, v.scale);
    c.strokeStyle = "#2563eb"; c.lineWidth = 1.8 * k; c.setLineDash([5 * k, 4 * k]);
    if (selected.kind === "item") {
      var it = state.items.find(function (x) { return x.id === selected.id; });
      if (it) { var f = itemFootprint(it); rr(c, f.x - 3, f.y - 3, f.w + 6, f.h + 6, 4); c.stroke(); }
    } else if (selected.kind === "room") {
      var r = roomById(selected.id);
      if (r) c.strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    } else if (selected.kind === "opening") {
      var op = state.openings.find(function (x) { return x.id === selected.id; }); var g = op && openingGeom(op);
      if (g) {
        c.setLineDash([]);
        if (g.horizontal) c.strokeRect(g.cx - g.w / 2 - 4, g.cy - 9, g.w + 8, 18); else c.strokeRect(g.cx - 9, g.cy - g.w / 2 - 4, 18, g.w + 8);
        drawLabelPill(c, g.horizontal ? g.cx : g.cx + 26 * k, g.horizontal ? g.cy - 24 * k : g.cy, (op.kind === "door" ? (op.subtype === "sliding" ? "미닫이 문 " : "여닫이 문 ") : "창문 ") + op.width + "cm", k, "#2563eb");
      }
    } else if (selected.kind === "pin") {
      var pinSel = state.pins.find(function (x) { return x.id === selected.id; });
      if (pinSel) { c.setLineDash([]); c.beginPath(); c.arc(pinSel.x, pinSel.y, 22 * k, 0, Math.PI * 2); c.stroke(); }
    }
    c.restore();

    // 핸들 (화면 좌표)
    var hs = getHandles();
    hs.forEach(function (h) {
      c.save();
      c.beginPath(); c.arc(h.x, h.y, h.type === "rotate" ? 11 : 8, 0, Math.PI * 2);
      c.fillStyle = h.type === "rotate" ? "#2563eb" : "#ffffff"; c.fill();
      c.strokeStyle = "#2563eb"; c.lineWidth = 2; c.stroke();
      c.fillStyle = h.type === "rotate" ? "#ffffff" : "#2563eb"; c.font = "700 12px " + FONT; c.textAlign = "center"; c.textBaseline = "middle";
      c.fillText(h.type === "rotate" ? "↻" : "⤡", h.x, h.y + 0.5);
      c.restore();
    });
  }

  function paintPreview(c) {
    var k = 1 / state.view.scale, v = state.view;
    c.save();
    c.translate(v.ox, v.oy); c.scale(v.scale, v.scale);
    if (drag && drag.type === "draw-room") {
      var r = normRect(drag.start, drag.cur), t = roomType(state.roomType);
      c.globalAlpha = 0.72; c.fillStyle = t.fill; c.fillRect(r.x, r.y, r.w, r.h);
      c.globalAlpha = 1; c.strokeStyle = "#2563eb"; c.lineWidth = 2 * k; c.setLineDash([6 * k, 4 * k]);
      c.fillStyle = t.wall; c.lineWidth = WALL_T; c.globalAlpha = 0.85; c.strokeRect(r.x, r.y, r.w, r.h); c.globalAlpha = 1; c.strokeStyle = "#2563eb"; c.lineWidth = 2 * k; c.strokeRect(r.x, r.y, r.w, r.h);
      c.setLineDash([]);
      var area = (r.w * r.h) / 10000;
      drawLabelPill(c, r.x + r.w / 2, r.y - 16 * k, r.w + " × " + r.h + " cm · " + fmt1(area) + "㎡ (" + fmt1(area / PYEONG_M2) + "평)", k, "#2563eb");
    } else if (pendingItem && hoverWorld) {
      var cat = CATALOG[pendingItem.catId];
      if (cat) {
        var rot = (pendingItem.rot || 0) % 360, swapped = rot % 180 !== 0;
        var fw = swapped ? cat.h : cat.w, fh = swapped ? cat.w : cat.h;
        var gx = snapVal(hoverWorld.x - fw / 2), gy = snapVal(hoverWorld.y - fh / 2);
        var ghost = { catId: cat.id, x: gx, y: gy, w: cat.w, h: cat.h, rot: rot };
        drawItem(c, ghost, v.scale, k, { ghost: true });
        c.setLineDash([4 * k, 3 * k]); c.strokeStyle = "#2563eb"; c.lineWidth = 1.6 * k; rr(c, gx - 2, gy - 2, fw + 4, fh + 4, 4); c.stroke(); c.setLineDash([]);
        drawLabelPill(c, gx + fw / 2, gy - 14 * k, fw + " × " + fh + " cm", k, "#2563eb");
      }
    }
    c.restore();
  }

  function paintMain() {
    if (!ctx || !cw || !ch) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = PAGE; ctx.fillRect(0, 0, cw, ch);
    var mode = state.mode === "room" ? "focus" : "overview";
    paintPlan(ctx, state.view, cw, ch, { mode: mode });
    paintRulers(ctx);
    if (mode === "focus") {
      paintSelection(ctx);
      paintPreview(ctx);
    } else {
      paintOverviewPick(ctx);
    }
  }

  // Level 1 — 고른 방을 살짝 강조
  function paintOverviewPick(c) {
    var r = state.overviewRoomId ? roomById(state.overviewRoomId) : null;
    if (!r) return;
    var v = state.view, k = 1 / v.scale;
    c.save();
    c.translate(v.ox, v.oy); c.scale(v.scale, v.scale);
    c.fillStyle = "rgba(37,99,235,0.07)"; c.fillRect(r.x, r.y, r.w, r.h);
    c.strokeStyle = "#2563eb"; c.lineWidth = 3 * k; c.setLineDash([10 * k, 6 * k]);
    c.strokeRect(r.x - 4 * k, r.y - 4 * k, r.w + 8 * k, r.h + 8 * k);
    c.restore();
  }

  /* ───────── 히트 테스트 ───────── */
  function hitHandle(p) {
    var hs = getHandles();
    for (var i = hs.length - 1; i >= 0; i--) { if (dist(p, hs[i]) <= (hs[i].type === "rotate" ? 14 : 11)) return hs[i]; }
    return null;
  }
  function hitOpening(p) {
    var focus = state.mode === "room" ? roomById(state.focusRoomId) : null;
    for (var i = state.openings.length - 1; i >= 0; i--) {
      var op = state.openings[i];
      if (focus && op.roomId !== focus.id) continue;
      var g = openingGeom(op); if (!g) continue;
      var c = worldToScreen(g.cx, g.cy), half = (g.w * state.view.scale) / 2 + 5;
      if (g.horizontal) { if (Math.abs(p.x - c.x) <= half && Math.abs(p.y - c.y) <= 13) return op; }
      else { if (Math.abs(p.y - c.y) <= half && Math.abs(p.x - c.x) <= 13) return op; }
    }
    return null;
  }
  function hitItem(world) {
    var focus = state.mode === "room" ? roomById(state.focusRoomId) : null;
    var tol = 5 / state.view.scale, nonRug = [], rugs = [], i;
    for (i = state.items.length - 1; i >= 0; i--) {
      var it = state.items[i];
      if (focus) {
        var ff = itemFootprint(it);
        if (!pointInRect({ x: ff.x + ff.w / 2, y: ff.y + ff.h / 2 }, focus)) continue;
      }
      (itemCatalog(it).rug ? rugs : nonRug).push(it);
    }
    var list = nonRug.concat(rugs);
    for (i = 0; i < list.length; i++) { if (pointInRect(world, itemFootprint(list[i]), tol)) return list[i]; }
    return null;
  }
  function hitPin(p) {
    var v = state.view;
    var focus = state.mode === "room" ? roomById(state.focusRoomId) : null;
    for (var i = state.pins.length - 1; i >= 0; i--) {
      var pin = state.pins[i];
      if (focus) { var pr = pinRoom(pin); if (!pr || pr.id !== focus.id) continue; }
      var sx = v.ox + pin.x * v.scale, sy = v.oy + pin.y * v.scale;
      if (Math.hypot(p.x - sx, p.y - sy) <= 19) return pin;
    }
    return null;
  }
  function hitRoom(world) {
    var focus = state.mode === "room" ? roomById(state.focusRoomId) : null;
    if (focus) return pointInRect(world, focus) ? focus : null;
    for (var i = state.rooms.length - 1; i >= 0; i--) { if (pointInRect(world, state.rooms[i])) return state.rooms[i]; }
    return null;
  }
  function nearestWall(world, tol) {
    var best = null;
    var focus = state.mode === "room" ? roomById(state.focusRoomId) : null;
    var rooms = focus ? [focus] : state.rooms;
    for (var ri = 0; ri < rooms.length; ri++) {
      var r = rooms[ri];
      var walls = [
        { wall: "top", horiz: true, len: r.w }, { wall: "bottom", horiz: true, len: r.w },
        { wall: "left", horiz: false, len: r.h }, { wall: "right", horiz: false, len: r.h }
      ];
      for (var wi = 0; wi < walls.length; wi++) {
        var w = walls[wi], proj, d;
        if (w.horiz) { proj = clamp(world.x, r.x, r.x + r.w); d = Math.hypot(world.x - proj, world.y - (w.wall === "top" ? r.y : r.y + r.h)); }
        else { proj = clamp(world.y, r.y, r.y + r.h); d = Math.hypot(world.x - (w.wall === "left" ? r.x : r.x + r.w), world.y - proj); }
        if (d <= tol && (!best || d < best.d)) best = { room: r, wall: w.wall, len: w.len, horiz: w.horiz, d: d, pos: w.horiz ? proj - r.x : proj - r.y };
      }
    }
    return best;
  }

  /* ───────── 도구 · 선택 ───────── */
  function setTool(tool, silent) {
    state.tool = tool;
    if (tool !== "select" && pendingItem) pendingItem = null;
    $$(".toolbar .tool").forEach(function (b) { b.classList.toggle("active", b.dataset.tool === tool); });
    updateStageClass();
    updateHint();
    renderPaletteActive();
    if (!silent) requestPaint();
  }
  function updateStageClass() {
    var stage = $("#stage"); if (!stage) return;
    stage.className = "stage tool-" + (pendingItem ? "place" : state.tool);
  }
  function updateHint() {
    var el = $("#hintBar"); if (!el) return;
    var text = "";
    if (pendingItem) {
      var c = CATALOG[pendingItem.catId], rot = pendingItem.rot || 0, sw = rot % 180 !== 0;
      text = "🖱️ 도면을 눌러 " + (c ? c.name : "가구") + "(" + (sw ? c.h : c.w) + "×" + (sw ? c.w : c.h) + "cm) 배치 · R 회전 · Esc 취소";
    } else {
      switch (state.tool) {
        case "room": text = "⬛ 캔버스를 드래그해 " + roomType(state.roomType).name + " 방 그리기 (10cm 격자)"; break;
        case "door": text = "🚪 방의 벽을 눌러 방문 놓기 (90cm · 여닫이)"; break;
        case "window": text = "🪟 방의 벽을 눌러 창문 놓기 (180cm)"; break;
        case "entrance": text = "🚪 집 바깥 벽을 눌러 현관문 놓기 — 현관 배지와 들어오는 화살표가 함께 그려져요"; break;
        case "photo": text = "📷 사진을 남길 위치를 누르세요 — 그 자리에 사진 핀을 놓고 사진을 찍거나 첨부해요"; break;
        case "pan": text = "✋ 드래그해 화면 이동 · 휠/핀치로 확대·축소"; break;
        default: text = "";
      }
    }
    if (text) { el.textContent = text; el.hidden = false; }
    else { el.textContent = ""; el.hidden = true; }
  }
  function select(sel) { selected = sel; renderSelectionPanel(); requestPaint(); }
  function resolveSelected() {
    if (!selected) return null;
    if (selected.kind === "room") { var r = roomById(selected.id); return r ? { kind: "room", obj: r } : null; }
    if (selected.kind === "item") { var it = state.items.find(function (x) { return x.id === selected.id; }); return it ? { kind: "item", obj: it } : null; }
    if (selected.kind === "opening") { var op = state.openings.find(function (x) { return x.id === selected.id; }); return op ? { kind: "opening", obj: op } : null; }
    if (selected.kind === "pin") { var pin = state.pins.find(function (x) { return x.id === selected.id; }); return pin ? { kind: "pin", obj: pin } : null; }
    return null;
  }

  function armItem(catId) {
    var c = CATALOG[catId]; if (!c) return;
    state.tool = "select";
    $$(".toolbar .tool").forEach(function (b) { b.classList.toggle("active", b.dataset.tool === "select"); });
    pendingItem = { catId: catId, rot: 0 };
    // 작은 화면에서는 바텀시트가 캔버스를 가리므로 접어 준다
    if (window.innerWidth <= 900) closeDrawer();
    updateStageClass(); updateHint(); renderPaletteActive();
    requestPaint();
  }
  function cancelPending() { pendingItem = null; updateStageClass(); updateHint(); renderPaletteActive(); requestPaint(); }

  function placePending(world) {
    var c = CATALOG[pendingItem.catId]; if (!c) { cancelPending(); return; }
    var rot = pendingItem.rot || 0, swapped = rot % 180 !== 0;
    var fw = swapped ? c.h : c.w, fh = swapped ? c.w : c.h;
    var x = snapVal(world.x - fw / 2), y = snapVal(world.y - fh / 2);
    pushHistory();
    var it = { id: uid("i"), catId: c.id, name: c.name, x: x, y: y, w: c.w, h: c.h, rot: rot };
    state.items.push(it);
    pendingItem = null; state.tool = "select";
    selected = { kind: "item", id: it.id };
    $$(".toolbar .tool").forEach(function (b) { b.classList.toggle("active", b.dataset.tool === "select"); });
    updateStageClass(); updateHint(); renderPaletteActive();
    afterMutation(c.name + " 배치 완료 — " + fw + "×" + fh + "cm");
  }

  function tryPlaceOpening(world, kind, subtype) {
    var tol = 28 / state.view.scale;
    var hit = nearestWall(world, tol);
    if (!hit) { toast("방의 벽 근처를 눌러 주세요", 1600); return; }
    var len = hit.len;
    var defW = kind === "door" ? (subtype === "main" ? 100 : 90) : 180;
    var w = Math.min(defW, Math.floor((len - 10) / 10) * 10);
    if (w < 40) w = Math.max(30, len - 10);
    var half = w / 2;
    var pos = clamp(Math.round(hit.pos / 10) * 10, half, len - half);
    pos = clamp(pos, half, Math.max(half, len - half));
    pushHistory();
    var op = { id: uid("o"), roomId: hit.room.id, kind: kind, wall: hit.wall, pos: Math.round(pos), width: w };
    if (kind === "door") op.subtype = subtype || "swing";
    state.openings.push(op);
    selected = { kind: "opening", id: op.id };
    var label = kind === "window" ? "창문" : (op.subtype === "main" ? "🚪 현관문" : "문");
    afterMutation(label + "을 " + hit.room.name + " " + wallLabel(hit.wall) + "에 놓았어요 (" + w + "cm)");
  }

  function moveOpeningWithPointer(id, world) {
    var op = state.openings.find(function (x) { return x.id === id; }); if (!op) return;
    var hit = nearestWall(world, 1e9); if (!hit) return;
    var len = hit.len, half = Math.min(op.width / 2, len / 2);
    var pos = snapVal(hit.pos);
    pos = clamp(pos, half, Math.max(half, len - half));
    op.roomId = hit.room.id; op.wall = hit.wall; op.pos = Math.round(pos);
  }

  function deleteSelected() {
    var sel = resolveSelected(); if (!sel) return;
    pushHistory();
    if (sel.kind === "room") {
      var wasFocus = state.focusRoomId === sel.obj.id;
      state.rooms = state.rooms.filter(function (r) { return r.id !== sel.obj.id; });
      state.openings = state.openings.filter(function (o) { return o.roomId !== sel.obj.id; });
      if (wasFocus) { state.mode = "overview"; state.focusRoomId = null; closeDrawer(); updateModeUI(); fitView(); }
    } else if (sel.kind === "item") {
      state.items = state.items.filter(function (i) { return i.id !== sel.obj.id; });
    } else if (sel.kind === "pin") {
      // 사진 레코드는 지우지 않는다 (실행 취소로 핀을 되살리면 사진도 그대로 보이도록)
      state.pins = state.pins.filter(function (p) { return p.id !== sel.obj.id; });
    } else {
      state.openings = state.openings.filter(function (o) { return o.id !== sel.obj.id; });
    }
    selected = null;
    afterMutation("삭제했어요");
  }

  function rotateSelected() {
    if (pendingItem) { pendingItem.rot = ((pendingItem.rot || 0) + 90) % 360; updateHint(); requestPaint(); return; }
    var sel = resolveSelected(); if (!sel) return;
    if (sel.kind === "item") { pushHistory(); rotateItem(sel.obj); afterMutation(null); }
  }

  /* ───────── 포인터 이벤트 ───────── */
  function onPointerDown(e) {
    if (e.button === 2) return;
    var p = getPos(e);
    pointers.set(e.pointerId, p);
    try { canvasEl.setPointerCapture(e.pointerId); } catch (err) {}
    if (pointers.size === 2) {
      drag = null;
      var pts = Array.from(pointers.values());
      pinch = { dist: Math.max(1, dist(pts[0], pts[1])), scale: state.view.scale };
      return;
    }
    if (pointers.size > 2) return;
    var world = screenToWorld(p.x, p.y);
    hoverWorld = world;

    if (e.button === 1 || spaceDown || state.tool === "pan") {
      beginPan(p, e.pointerId); return;
    }

    // ── Level 1 : 전체 도면 — 방을 고르고 들어가기 ──
    if (state.mode === "overview") {
      if (state.tool === "room") {
        var s0 = snapWorld(world);
        drag = { type: "draw-room", start: s0, cur: s0, before: snapshot(), pointerId: e.pointerId };
        requestPaint(); return;
      }
      var rmO = hitRoom(world);
      if (rmO) {
        state.overviewRoomId = rmO.id;
        renderRoomBar(); requestPaint();
        if (pendingItem) { enterRoom(rmO.id, { keepPending: true, toast: false }); return; }
        if (state.tool !== "select") enterRoom(rmO.id, { tool: state.tool, toast: false });
        return;
      }
      if (state.overviewRoomId) { state.overviewRoomId = null; renderRoomBar(); requestPaint(); }
      beginPan(p, e.pointerId);
      return;
    }

    // ── Level 2 : 방 안 — 정밀 배치 ──
    if (state.tool === "room") {
      var s = snapWorld(world);
      drag = { type: "draw-room", start: s, cur: s, before: snapshot(), pointerId: e.pointerId };
      requestPaint(); return;
    }
    if (state.tool === "door" || state.tool === "window") {
      tryPlaceOpening(world, state.tool, state.tool === "door" ? "swing" : null); return;
    }
    if (state.tool === "entrance") { tryPlaceOpening(world, "door", "main"); return; }
    if (state.tool === "photo") { createPinAt(world); return; }
    if (pendingItem) { placePending(world); return; }

    // select tool
    var h = hitHandle(p);
    if (h) {
      var sel = resolveSelected(); if (!sel) return;
      if (h.type === "rotate") { rotateSelected(); return; }
      drag = { type: sel.kind === "item" ? "resize-item" : "resize-room", id: sel.obj.id, pointerId: e.pointerId, before: snapshot() };
      return;
    }
    var pinHit = hitPin(p);
    if (pinHit) {
      selected = { kind: "pin", id: pinHit.id }; renderSelectionPanel();
      drag = { type: "move-pin", id: pinHit.id, pointerId: e.pointerId, before: snapshot(), offX: world.x - pinHit.x, offY: world.y - pinHit.y };
      requestPaint(); return;
    }
    var op = hitOpening(p);
    if (op) {
      selected = { kind: "opening", id: op.id }; renderSelectionPanel();
      drag = { type: "move-opening", id: op.id, pointerId: e.pointerId, before: snapshot() };
      requestPaint(); return;
    }
    var it = hitItem(world);
    if (it) {
      selected = { kind: "item", id: it.id }; renderSelectionPanel();
      drag = { type: "move-item", id: it.id, pointerId: e.pointerId, before: snapshot(), offX: world.x - it.x, offY: world.y - it.y };
      requestPaint(); return;
    }
    // 방 벽을 잡으면 방 선택/이동 · 빈 바닥은 화면 이동
    var rm = hitRoom(world);
    if (rm && nearRoomWall(world, rm, 12 / state.view.scale)) {
      selected = { kind: "room", id: rm.id }; renderSelectionPanel();
      drag = { type: "move-room", id: rm.id, pointerId: e.pointerId, before: snapshot(), offX: world.x - rm.x, offY: world.y - rm.y };
      requestPaint(); return;
    }
    if (selected) { selected = null; renderSelectionPanel(); requestPaint(); }
    beginPan(p, e.pointerId);
  }

  function nearRoomWall(world, r, tol) {
    if (!pointInRect(world, r)) return false;
    return Math.min(world.x - r.x, r.x + r.w - world.x, world.y - r.y, r.y + r.h - world.y) <= tol;
  }

  function beginPan(p, pointerId) {
    drag = { type: "pan", pointerId: pointerId, startX: p.x, startY: p.y, ox: state.view.ox, oy: state.view.oy };
    $("#stage").classList.add("is-panning");
  }

  function onPointerMove(e) {
    var p = getPos(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);
    if (pointers.size === 2 && pinch) {
      var pts = Array.from(pointers.values());
      var d = Math.max(1, dist(pts[0], pts[1]));
      var mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      var target = clamp(pinch.scale * (d / pinch.dist), 0.004, 25);
      zoomAt(mid.x, mid.y, target / state.view.scale);
      return;
    }
    hoverWorld = screenToWorld(p.x, p.y);
    if (!drag) {
      var hitNow = state.mode === "room" ? hitItem(hoverWorld) : null;
      var nid = hitNow ? hitNow.id : null;
      if (nid !== hoverItemId) { hoverItemId = nid; requestPaint(); }
      if (pendingItem || state.tool === "room" || state.tool === "door" || state.tool === "window" || state.tool === "entrance") requestPaint();
      return;
    }
    if (drag.type === "pan") {
      state.view.ox = drag.ox + (p.x - drag.startX);
      state.view.oy = drag.oy + (p.y - drag.startY);
      requestPaint(); return;
    }
    if (drag.type === "draw-room") { drag.cur = snapWorld(hoverWorld); requestPaint(); return; }
    if (drag.type === "move-item") {
      var it = state.items.find(function (x) { return x.id === drag.id; }); if (!it) return;
      it.x = Math.round(snapVal(hoverWorld.x - drag.offX)); it.y = Math.round(snapVal(hoverWorld.y - drag.offY));
      liveUpdate(); requestPaint(); return;
    }
    if (drag.type === "move-room") {
      var rm = roomById(drag.id); if (!rm) return;
      rm.x = Math.round(snapVal(hoverWorld.x - drag.offX)); rm.y = Math.round(snapVal(hoverWorld.y - drag.offY));
      liveUpdate(); requestPaint(); return;
    }
    if (drag.type === "resize-item") {
      var it2 = state.items.find(function (x) { return x.id === drag.id; }); if (!it2) return;
      var fw = Math.max(20, snapVal(hoverWorld.x - it2.x)), fh = Math.max(20, snapVal(hoverWorld.y - it2.y));
      if (((it2.rot || 0) % 180) !== 0) { it2.w = fh; it2.h = fw; } else { it2.w = fw; it2.h = fh; }
      liveUpdate(); requestPaint(); return;
    }
    if (drag.type === "resize-room") {
      var rm2 = roomById(drag.id); if (!rm2) return;
      rm2.w = Math.max(50, snapVal(hoverWorld.x - rm2.x)); rm2.h = Math.max(50, snapVal(hoverWorld.y - rm2.y));
      liveUpdate(); requestPaint(); return;
    }
    if (drag.type === "move-opening") {
      moveOpeningWithPointer(drag.id, hoverWorld);
      liveUpdate(); requestPaint(); return;
    }
    if (drag.type === "move-pin") {
      var pinD = state.pins.find(function (x) { return x.id === drag.id; }); if (!pinD) return;
      pinD.x = Math.round(snapVal(hoverWorld.x - drag.offX)); pinD.y = Math.round(snapVal(hoverWorld.y - drag.offY));
      liveUpdate(); requestPaint(); return;
    }
  }

  function onPointerUp(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!drag || drag.pointerId !== e.pointerId) return;
    var d = drag; drag = null;
    $("#stage").classList.remove("is-panning");
    if (d.type === "pan") { updateHint(); return; }
    if (d.type === "draw-room") {
      var r = normRect(d.start, d.cur);
      if (r.w >= 30 && r.h >= 30) {
        pushSnapshot(d.before);
        var t = roomType(state.roomType), id = uid("r");
        state.rooms.push({ id: id, type: t.id, name: nextRoomName(t), x: r.x, y: r.y, w: Math.max(30, r.w), h: Math.max(30, r.h) });
        selected = { kind: "room", id: id };
        if (state.mode === "overview") { selected = null; state.overviewRoomId = id; renderRoomBar(); }
        state.tool = "select";
        $$(".toolbar .tool").forEach(function (b) { b.classList.toggle("active", b.dataset.tool === "select"); });
        updateStageClass(); updateHint();
        afterMutation(t.name + " 방을 그렸어요 — " + r.w + " × " + r.h + "cm · " + fmt1((r.w * r.h) / 10000) + "㎡ (" + fmt1((r.w * r.h) / 10000 / PYEONG_M2) + "평)");
      } else { updateHint(); requestPaint(); }
      return;
    }
    if (snapshot() !== d.before) {
      pushSnapshot(d.before);
      afterMutation(null);
    } else {
      updateHint();
    }
    requestPaint();
  }

  /* ───────── UI 렌더 ───────── */
  function afterMutation(msg) {
    saveLocal();
    refreshAll();
    if (msg) toast(msg);
  }
  function liveUpdate() {
    updateStageStats();
    syncSelectionInputs();
  }

  function refreshAll() {
    lastAlerts = computeAlerts();
    updateStageStats();
    renderAlertChip();
    renderSummary();
    renderSuggestions();
    renderSelectionPanel();
    renderQuickRoom();
    renderRoomBar();
    syncCanvasSizeInputs();
    updateUndoButtons();
    requestPaint();
  }

  function updateStageStats() {
    var s = getSummary();
    var sum = $("#hdrSummary");
    if (sum) {
      sum.textContent = fmtM(state.bounds.w) + "×" + fmtM(state.bounds.h) + "m · " + fmt1(s.totalM2) + "㎡ (" + fmt1(s.totalPyeong) + "평)";
      sum.title = "도면 " + fmtM(state.bounds.w) + " × " + fmtM(state.bounds.h) + " m (" + fmt1(s.bounds.m2) + "㎡ · " + fmt1(s.bounds.pyeong) + "평)" +
        " · 방 합계 " + fmt1(s.totalM2) + "㎡ (" + fmt1(s.totalPyeong) + "평) · 방 " + state.rooms.length + " · 가구 " + state.items.length;
    }
    var hr = $("#hdrRoom");
    if (hr && state.mode === "room") {
      var r = roomById(state.focusRoomId);
      if (r) hr.textContent = r.name + " · " + r.w + "×" + r.h + "cm (" + fmt1(roomAreaM2(r) / PYEONG_M2) + "평)";
    }
  }

  function renderAlertChip() {
    var chip = $("#alertChip"); if (!chip) return;
    chip.textContent = "⚠️ " + lastAlerts.length;
    var hasBad = lastAlerts.some(function (a) { return a.type !== "walkway"; });
    var hasWarn = lastAlerts.some(function (a) { return a.type === "walkway"; });
    chip.classList.toggle("has-bad", hasBad);
    chip.classList.toggle("has-warn", !hasBad && hasWarn);
  }

  function renderSummary() {
    var s = getSummary();
    $("#totalArea").textContent = fmt1(s.totalM2) + "㎡";
    $("#totalPyeong").textContent = fmt1(s.totalPyeong) + "평";
    $("#totalSub").textContent = "방 " + state.rooms.length + "개 · 가구·소품 " + state.items.length + "개 · 문 " + s.doors + (s.mainDoors ? " (현관 " + s.mainDoors + ")" : "") + " · 창문 " + s.windows + (state.pins.length ? " · 📷 " + state.pins.length : "");
    $("#boundsName").textContent = "도면 종이";
    $("#boundsDims").textContent = state.bounds.w + " × " + state.bounds.h + " cm (" + fmtM(state.bounds.w) + "×" + fmtM(state.bounds.h) + "m)";
    $("#boundsArea").textContent = fmt1(s.bounds.m2) + "㎡ · " + fmt1(s.bounds.pyeong) + "평";
    $("#roomCount").textContent = state.rooms.length ? "(" + state.rooms.length + "개)" : "";

    var rl = $("#roomList");
    if (!state.rooms.length) rl.innerHTML = '<div class="empty-box">아직 그린 방이 없어요.<br>툴바의 <strong>⬛ 방 그리기</strong>를 누르고 캔버스를 드래그해 보세요.<br>도면 크기는 4m부터 200m까지 자유롭게 바꿀 수 있어요.</div>';
    else rl.innerHTML = s.rooms.map(function (r) {
      var t = roomType(r.type);
      return '<div class="room-row" data-room="' + esc(r.id) + '" title="클릭하면 방을 선택합니다"><span class="sw" style="background:' + t.fill + ';border-color:' + t.wall + '"></span><span class="rn">' + esc(r.name) + '</span><span class="rd">' + r.w + '×' + r.h + 'cm</span><span class="ra">' + fmt1(r.area) + '㎡ · ' + fmt1(r.pyeong) + '평</span></div>';
    }).join("");

    $("#itemCount").textContent = state.items.length ? "(" + state.items.length + "개)" : "";
    var il = $("#itemList");
    if (!state.items.length) il.innerHTML = '<div class="empty-box">배치한 가구가 없어요.<br>가구 탭에서 가구를 골라 도면에 놓아 보세요.</div>';
    else il.innerHTML = state.items.map(function (it) {
      var f = itemFootprint(it), c = itemCatalog(it);
      return '<div class="item-row" data-item="' + esc(it.id) + '"><span>' + c.icon + '</span><span class="in">' + esc(c.name) + '</span><span class="is">' + f.w + '×' + f.h + 'cm</span><button class="ix" data-del-item="' + esc(it.id) + '" title="삭제" aria-label="삭제">✕</button></div>';
    }).join("");

    // 위치별 사진 핀 목록
    renderPinList();

    // 배치 점검
    var ab = $("#alertBox");
    if (!state.checkClearance) { ab.innerHTML = '<div class="alert-ok">배치 점검이 꺼져 있어요. 툴바의 「배치 점검」을 켜면 겹침·좁은 통로를 알려드려요.</div>'; return; }
    if (!lastAlerts.length) {
      ab.innerHTML = '<div class="alert-ok">✅ 겹침 없음 · 통로 60cm 기준 충족' + (state.rooms.length ? "" : " (방을 그리면 점검이 시작됩니다)") + '</div>';
      return;
    }
    ab.innerHTML = '<div class="alert-title">배치 점검 · ' + lastAlerts.length + '건</div>' + lastAlerts.map(function (a, i) {
      return '<div class="alert-item ' + a.type + '" data-alert="' + i + '"><span class="ai">' + (a.type === "walkway" ? "🚶" : "⚠️") + '</span><span>' + esc(a.message) + '</span></div>';
    }).join("") + '<div class="legend">겹침은 빨간 점선, 통로 20~59cm 구간은 주황 점선으로 표시됩니다. 20cm 미만은 붙여 놓은 것으로 보고 경고하지 않아요. 60cm 이상이면 넉넉한 통로예요.</div>';
  }

  function renderPinList() {
    var pl = $("#pinList"), pc = $("#pinCount"); if (!pl || !pc) return;
    pc.textContent = state.pins.length ? "(" + state.pins.length + "개)" : "";
    if (!state.pins.length) {
      pl.innerHTML = '<div class="empty-box">아직 사진 핀이 없어요.<br>툴바의 <strong>📷 사진 핀</strong>을 누르고 도면의 원하는 위치를 클릭하면 사진을 찍거나 첨부할 수 있어요.</div>';
      return;
    }
    pl.innerHTML = state.pins.map(function (pin) {
      var rec = pin.photoId ? photoStore.get(pin.photoId) : null, room = pinRoom(pin);
      return '<div class="pin-row" data-pin="' + esc(pin.id) + '" title="클릭하면 이 사진 핀을 선택합니다">' +
        (rec ? '<img class="pin-row-thumb" src="' + rec.dataUrl + '" alt="">' : '<span class="pin-row-thumb">📷</span>') +
        '<span class="in">' + esc(pin.name || "사진 핀") + (pin.note ? ' <small>· ' + esc(pin.note) + '</small>' : '') + '</span>' +
        '<span class="is">' + (room ? esc(room.name) : "방 밖") + '</span></div>';
    }).join("");
  }

  function renderPalette() {
    var el = $("#palette"); if (!el) return;
    var cats = ["bedroom", "living", "kitchen", "decor", "entry"];
    el.innerHTML = cats.map(function (cat) {
      var items = CATALOG_LIST.filter(function (c) { return c.cat === cat; });
      if (!items.length) return "";
      return '<div class="pal-group"><h4>' + esc(CAT_LABELS[cat]) + '</h4><div class="pal-grid">' + items.map(function (c) {
        return '<button class="pal-item" data-cat="' + c.id + '" title="' + esc(c.name + " " + c.w + "×" + c.h + "cm") + '" aria-label="' + esc(c.name + " " + c.w + "×" + c.h + "cm") + '"><span class="pal-ico">' + c.icon + '</span><span class="pal-txt"><strong>' + esc(c.short) + '</strong><span>' + c.w + '×' + c.h + ' cm</span></span></button>';
      }).join("") + '</div></div>';
    }).join("");
    renderPaletteActive();
  }
  function renderPaletteActive() {
    $$("#palette .pal-item").forEach(function (b) { b.classList.toggle("active", !!pendingItem && pendingItem.catId === b.dataset.cat); });
  }

  function renderRoomTypes() {
    var el = $("#roomTypes"); if (!el) return;
    el.innerHTML = ROOM_TYPES.map(function (t) {
      return '<button class="rt-chip' + (t.id === state.roomType ? " active" : "") + '" data-roomtype="' + t.id + '" title="' + esc(t.name + " — 고르고 캔버스를 드래그") + '"><span class="rt-swatch" style="background:' + t.fill + ';border-color:' + t.wall + '"></span><span class="rt-name">' + t.icon + " " + t.name + '</span></button>';
    }).join("");
  }

  function renderSuggestions() {
    var all = buildSuggestions();
    var list = all;
    var banner = "";
    if (state.mode === "room" && state.focusRoomId) {
      var focusRoom = roomById(state.focusRoomId);
      if (focusRoom) {
        list = all.filter(function (s) { return s.roomId === focusRoom.id; });
        banner = '<div class="filter-banner"><span>🔍 ' + esc(focusRoom.name) + ' 맞춤 제안</span><button id="clearSuggestFilter">전체 보기</button></div>';
      }
    }
    if (suggestRoomFilter) {
      var froom2 = roomById(suggestRoomFilter);
      var filtered = all.filter(function (s) { return s.roomId === suggestRoomFilter; });
      if (froom2 && filtered.length) {
        list = filtered;
        banner = '<div class="filter-banner"><span>📍 ' + esc(froom2.name) + ' 사진 핀 기준 맞춤 제안</span><button id="clearSuggestFilter">전체 보기</button></div>';
      } else { suggestRoomFilter = null; }
    }
    var cnt = $("#suggestCount"); if (cnt) cnt.textContent = list.length;
    var el = $("#suggestList"); if (!el) return;
    if (!state.rooms.length) {
      el.innerHTML = '<div class="empty-box">아직 방이 없어요.<br>방을 그리면 공간에 맞는 가구와 <strong>정확한 추천 크기(cm)</strong>를 알려드릴게요.</div>';
      return;
    }
    if (!list.length) {
      el.innerHTML = banner + '<div class="empty-box">지금 배치로도 충분해 보여요! 👏<br>방을 더 그리거나 가구를 옮기면 다시 추천해 드릴게요.</div>';
      return;
    }
    el.innerHTML = banner + list.map(function (s) {
      var c = CATALOG[s.catId];
      var links = storeLinks(c);
      var first = links[0] || { url: "#", name: "상품 보기" };
      return '<article class="suggest-card" data-cat="' + c.id + '" data-room="' + esc(s.roomId) + '">' +
        '<div class="sc-ico">' + c.icon + '</div>' +
        '<div class="sc-main">' +
          '<div class="sc-top"><strong>' + esc(c.name) + '</strong><span class="sc-style">' + esc(s.style) + '</span></div>' +
          '<div class="sc-meta">' + esc(s.roomName) + ' · 추천 ' + c.w + ' × ' + c.h + ' cm</div>' +
          '<div class="sc-price">🛒 예상 ' + priceRangeText(c) + '</div>' +
          '<p class="sc-reason">' + esc(s.reason) + '</p>' +
          '<div class="sc-actions">' +
            '<button class="btn sm primary sc-place" data-place="' + c.id + '">이 크기로 배치</button>' +
            '<a class="aff-btn sc-aff" href="' + esc(first.url) + '" data-cat="' + c.id + '" target="_blank" rel="noopener noreferrer sponsored">' + esc(first.name) + '</a>' +
          '</div>' +
        '</div></article>';
    }).join("");
  }

  /* ───────── 🛒 추천 상품 · 구매 링크 ───────── */
  function wonShort(n) {
    n = Number(n) || 0;
    if (n >= 10000) { var m = n / 10000; return (m >= 10 ? Math.round(m) : Math.round(m * 10) / 10) + "만"; }
    return String(n);
  }
  function priceRangeText(c) { return wonShort(c.priceMin) + " ~ " + wonShort(c.priceMax) + "원"; }
  function storeLinks(c) {
    var shop = (window.HOMEPLAN_CONFIG && window.HOMEPLAN_CONFIG.shop) || {};
    var stores = shop.stores || [];
    var ids = shop.affiliateIds || {};
    var q = encodeURIComponent(c.shopQuery || (c.name + " " + c.w + "x" + c.h));
    return stores.map(function (s) {
      var url = String(s.url || "").replace("{q}", q);
      var id = ids[s.id];
      if (id && s.aff) url += s.aff.replace("{id}", encodeURIComponent(id));
      return { id: s.id, name: s.name, url: url };
    });
  }
  function buyCardHtml(c) {
    var links = storeLinks(c).map(function (s) {
      return '<a class="buy-store ' + s.id + '" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer sponsored">' + esc(s.name) + '</a>';
    }).join("");
    return '<div class="buy-card">' +
      '<div class="buy-head"><span class="buy-title">🛒 추천 상품 &amp; 구매하기</span><span class="buy-price"><small>예상</small>' + priceRangeText(c) + '</span></div>' +
      '<div class="buy-stores">' + links + '</div>' +
      '<div class="buy-note">실제 cm 치수로 검색한 결과로 이동합니다 · 예상 가격대는 참고용</div>' +
      '</div>';
  }

  function openShopModal() {
    hideToast();
    var room = state.mode === "room" ? roomById(state.focusRoomId) : null;
    var items = room ? itemsInRoom(room) : state.items.slice();
    var list = $("#shopList"), sub = $("#shopSub");
    if (sub) sub.textContent = room
      ? (room.name + " · 배치한 가구 " + items.length + "개의 예상 가격대와 구매 링크")
      : ("전체 배치 가구 " + items.length + "개의 예상 가격대와 구매 링크");
    if (!list) return;
    if (!items.length) {
      list.innerHTML = '<div class="empty-box">' + (room ? "이 방에는 아직 가구가 없어요." : "아직 배치한 가구가 없어요.") + '<br>가구를 배치하면 구매 링크가 함께 정리됩니다.</div>';
    } else {
      var totalMin = 0, totalMax = 0;
      list.innerHTML = items.map(function (it) {
        var c = itemCatalog(it), f = itemFootprint(it);
        totalMin += c.priceMin; totalMax += c.priceMax;
        var links = storeLinks(c).map(function (s) {
          return '<a class="buy-store ' + s.id + '" href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer sponsored">' + esc(s.name) + '</a>';
        }).join("");
        return '<div class="shop-item"><span class="si-ico">' + c.icon + '</span>' +
          '<span class="si-t"><strong>' + esc(c.name) + '</strong><span>' + f.w + '×' + f.h + 'cm · ' + esc(c.style || "") + '</span></span>' +
          '<span class="si-p">' + priceRangeText(c) + '</span>' +
          '<span class="si-links">' + links + '</span></div>';
      }).join("") +
        '<div class="shop-total"><span>합계 예상 (최소~최대)</span><span>' + wonShort(totalMin) + ' ~ ' + wonShort(totalMax) + '원</span></div>';
    }
    $("#shopModal").hidden = false;
  }
  function closeShopModal() { var m = $("#shopModal"); if (m) m.hidden = true; }

  /* ───────── 드로어(컨텍스트 패널) ───────── */
  function setDrawerMode(mode) {
    drawerMode = mode;
    var tabs = $("#drawerTabs");
    if (tabs) tabs.hidden = (mode === "selection");
    $$(".tab").forEach(function (b) {
      var on = b.dataset.tab === mode;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    $$(".tab-body").forEach(function (b) { b.classList.toggle("active", b.dataset.tabbody === mode); });
    var sp = $("#selPanel"); if (sp) sp.hidden = (mode !== "selection");
    var t = $("#drawerTitle");
    if (t) t.textContent = mode === "selection" ? "선택한 항목" : mode === "palette" ? "가구 · 방" : mode === "suggest" ? "맞춤 제안" : "도면 요약";
  }
  function openDrawer(mode) {
    var p = $("#panel"); if (!p) return;
    setDrawerMode(mode || "palette");
    p.hidden = false; p.setAttribute("aria-hidden", "false");
    if ((mode || "palette") === "palette") renderQuickRoom();
  }
  function closeDrawer() {
    var p = $("#panel"); if (!p) return;
    p.hidden = true; p.setAttribute("aria-hidden", "true");
    drawerMode = null;
    var sp = $("#selPanel"); if (sp) sp.hidden = true;
    if (selected) { selected = null; requestPaint(); }
  }

  /* ───────── Level 1 ↔ Level 2 : 방 안으로 들어가기 ───────── */
  function renderRoomBar() {
    var bar = $("#roomBar"); if (!bar) return;
    var r = state.mode === "overview" && state.overviewRoomId ? roomById(state.overviewRoomId) : null;
    if (r) {
      var nm = $("#enterRoomName"); if (nm) nm.textContent = r.name;
      bar.hidden = false;
    } else { bar.hidden = true; }
    var fb = $("#focusBar"); if (fb) fb.hidden = !(state.mode === "room");
  }

  function updateModeUI() {
    var roomMode = state.mode === "room";
    var brand = $("#brand"), back = $("#backBtn"), sum = $("#hdrSummary"), roomEl = $("#hdrRoom"), stage = $("#stage");
    if (brand) brand.hidden = roomMode;
    if (back) back.hidden = !roomMode;
    if (sum) sum.hidden = roomMode;
    if (roomEl) roomEl.hidden = !roomMode;
    if (stage) stage.classList.toggle("is-overview", !roomMode);
    var sub = $("#hdrSub"); if (sub) sub.textContent = roomMode ? "방 안에서 가구 배치 · 문 · 사진 핀" : "10cm 실측 평면도 · 가구 배치";
    renderRoomBar();
    updateStageStats();
    requestPaint();
  }

  function enterRoom(id, opts) {
    var r = roomById(id); if (!r) return;
    state.mode = "room"; state.focusRoomId = id; state.overviewRoomId = null;
    selected = null;
    if (!(opts && opts.keepPending)) pendingItem = null;
    updateModeUI();
    fitRoom(r);
    if (opts && opts.tool) setTool(opts.tool);
    updateHint();
    if (!opts || opts.toast !== false) toast("🔍 " + r.name + " 안으로 들어왔어요 — 가구를 배치하고 벽에 문을 놓아 보세요", 2200);
  }
  function exitRoom() {
    state.mode = "overview"; state.focusRoomId = null;
    selected = null; pendingItem = null; suggestRoomFilter = null;
    setTool("select", true);
    closeDrawer();
    updateModeUI();
    fitView();
  }

  function renderQuickRoom() {
    var sec = $("#roomQuickSection"), list = $("#roomQuickList"), title = $("#roomQuickTitle");
    if (!sec || !list) return;
    var room = state.mode === "room" ? roomById(state.focusRoomId) : null;
    if (!room) { sec.hidden = true; list.innerHTML = ""; return; }
    var sugs = buildSuggestions().filter(function (s) { return s.roomId === room.id; }).slice(0, 6);
    if (title) title.textContent = "🛋️ " + room.name + "에 어울리는 가구";
    if (!sugs.length) { sec.hidden = true; list.innerHTML = ""; return; }
    sec.hidden = false;
    list.innerHTML = sugs.map(function (s) {
      return '<button class="quick-item" data-place="' + s.catId + '"><span class="qi-ico">' + s.icon + '</span><span class="qi-t"><strong>' + esc(s.name) + '</strong><span>' + s.w + '×' + s.h + ' cm</span></span></button>';
    }).join("");
  }

  function renderSelectionPanel() {
    var el = $("#selPanel"); if (!el) return;
    var sel = resolveSelected();
    if (!sel) {
      el.hidden = true; el.innerHTML = "";
      if (drawerMode === "selection") closeDrawer();
      return;
    }
    if (state.mode === "overview") { el.hidden = true; return; }
    el.hidden = false;
    if (drawerMode !== "selection") openDrawer("selection");
    if (sel.kind === "room") {
      var r = sel.obj, t = roomType(r.type);
      el.innerHTML = '<div class="sel-head"><span class="sel-kind">방</span><span class="sel-name">' + esc(r.name) + '</span><button class="btn sm danger" id="selDelete">🗑 삭제</button></div>' +
        '<div class="sel-fields">' +
          '<div class="field"><label for="selRoomType">방 종류</label><select id="selRoomType">' + ROOM_TYPES.map(function (rt) { return '<option value="' + rt.id + '"' + (rt.id === r.type ? " selected" : "") + '>' + rt.name + '</option>'; }).join("") + '</select></div>' +
          '<div class="field grow"><label for="selName">이름</label><input id="selName" type="text" value="' + esc(r.name) + '" maxlength="24"></div>' +
          '<div class="field"><label for="selW">가로 (cm)</label><input id="selW" type="number" step="10" min="30" value="' + r.w + '"></div>' +
          '<div class="field"><label for="selH">세로 (cm)</label><input id="selH" type="number" step="10" min="30" value="' + r.h + '"></div>' +
        '</div>' +
        '<div class="sel-area" id="selArea"></div>';
      updateSelArea();
    } else if (sel.kind === "item") {
      var it = sel.obj, f = itemFootprint(it), c = itemCatalog(it);
      el.innerHTML = '<div class="sel-head"><span class="sel-kind">가구</span><span class="sel-name">' + esc(c.name) + '</span><button class="btn sm danger" id="selDelete">🗑 삭제</button></div>' +
        '<div class="sel-fields">' +
          '<div class="field"><label for="selW">가로 (배치 cm)</label><input id="selW" type="number" step="5" min="10" value="' + f.w + '"></div>' +
          '<div class="field"><label for="selH">세로 (배치 cm)</label><input id="selH" type="number" step="5" min="10" value="' + f.h + '"></div>' +
          '<div class="field"><label>회전</label><div class="rot-wrap"><button class="btn sm" id="selRotate">↻ 90° 회전</button><span class="rot-deg" id="selRotText">' + (it.rot || 0) + '°</span></div></div>' +
        '</div>' +
        '<div class="sel-area" id="selArea"></div>' + buyCardHtml(c);
      updateSelArea();
    } else if (sel.kind === "pin") {
      var pin = sel.obj, proom = pinRoom(pin), prec = pin.photoId ? photoStore.get(pin.photoId) : null;
      var psugs = suggestionsForPin(pin);
      el.innerHTML = '<div class="sel-head"><span class="sel-kind">📷 사진 핀</span><span class="sel-name">' + esc(pin.name || "사진 핀") + '</span><button class="btn sm danger" id="selDelete">🗑 삭제</button></div>' +
        '<div class="pin-body">' +
          '<div class="pin-thumb" id="pinThumb">' + (prec ? '<img id="pinThumbImg" alt="핀 사진" src="' + prec.dataUrl + '">' : '<span class="pin-ph">📷</span>') + '</div>' +
          '<div class="pin-fields">' +
            '<div class="field"><label for="selPinName">핀 이름</label><input id="selPinName" type="text" maxlength="30" value="' + esc(pin.name || "") + '"></div>' +
            '<div class="field"><label for="selPinNote">메모 (선택)</label><input id="selPinNote" type="text" maxlength="80" value="' + esc(pin.note || "") + '" placeholder="예: 창가 햇빛 좋음 · 콘센트 위치"></div>' +
          '</div>' +
        '</div>' +
        '<div class="pin-btns"><button class="btn sm primary" id="selPinPhoto">📷 ' + (prec ? '사진 다시 찍기 / 바꾸기' : '사진 찍기 / 첨부') + '</button>' +
          (prec ? '<button class="btn sm" id="selPinView">🔍 크게 보기</button><button class="btn sm" id="selPinRemovePhoto">사진 빼기</button>' : '') + '</div>' +
        '<div class="pin-meta">' + (proom ? '📍 ' + esc(proom.name) + ' · ' : '📍 방 밖 · ') + '(' + pin.x + ', ' + pin.y + ') cm' +
          (prec ? ' · 사진 ' + (prec.w || "?") + '×' + (prec.h || "?") + 'px · ' + Math.max(1, Math.round((prec.size || 0) / 1024)) + 'KB' : ' · 아직 사진 없음') + '</div>' +
        '<div class="pin-sug" id="pinSug">' + (psugs.length
          ? '<div class="pin-sug-title">🛋️ 이 공간에 어울리는 가구·소품</div>' + psugs.map(function (s) {
              return '<div class="pin-sug-item"><span class="psi-n">' + s.icon + ' ' + esc(s.name) + '</span><span class="psi-s">' + s.w + '×' + s.h + ' cm</span><button class="btn sm pin-sug-place" data-place="' + s.catId + '">배치</button></div>';
            }).join('') + '<button class="btn sm wide" id="pinSeeAll">' + esc(proom ? proom.name : '') + ' 맞춤 제안 전체 보기 →</button>'
          : '<div class="pin-sug-empty">' + (proom ? '이 방에 필요한 가구·소품은 이미 다 있어요. 다른 방이나 새로 그린 방에 핀을 놓아 보세요.' : '방 안에 핀을 놓으면 그 공간에 어울리는 가구와 정확한 크기를 보여드려요.') + '</div>') + '</div>';
    } else {
      var op = sel.obj, g = openingGeom(op), room = roomById(op.roomId);
      el.innerHTML = '<div class="sel-head"><span class="sel-kind">' + (op.kind === "door" ? (op.subtype === "main" ? "현관문" : "문") : "창문") + '</span><span class="sel-name">' + (op.kind === "door" ? (op.subtype === "sliding" ? "미닫이 문" : op.subtype === "main" ? "🚪 현관문" : "여닫이 문") : "창문") + '</span><button class="btn sm danger" id="selDelete">🗑 삭제</button></div>' +
        '<div class="sel-fields">' +
          (op.kind === "door" ? '<div class="field"><label for="selSubtype">문 종류</label><select id="selSubtype"><option value="swing"' + (op.subtype !== "sliding" && op.subtype !== "main" ? " selected" : "") + '>여닫이</option><option value="sliding"' + (op.subtype === "sliding" ? " selected" : "") + '>미닫이</option><option value="main"' + (op.subtype === "main" ? " selected" : "") + '>🚪 현관문</option></select></div>' : "") +
          '<div class="field"><label for="selW">폭 (cm)</label><input id="selW" type="number" step="10" min="30" value="' + op.width + '"></div>' +
          '<div class="field grow"><label>위치</label><div class="plain-val">' + esc(room ? room.name : "") + ' · ' + wallLabel(op.wall) + '</div></div>' +
        '</div>' +
        '<div class="sel-area" id="selArea"></div>';
      updateSelArea();
    }
  }

  function updateSelArea() {
    var el = $("#selArea"); if (!el) return;
    var sel = resolveSelected(); if (!sel) return;
    if (sel.kind === "room") {
      var a = roomAreaM2(sel.obj);
      el.textContent = "면적 " + fmt1(a) + "㎡ · " + fmt1(a / PYEONG_M2) + "평 — 가로·세로를 바꾸면 면적이 바로 다시 계산돼요";
    } else if (sel.kind === "item") {
      var f = itemFootprint(sel.obj);
      el.textContent = "배치 크기 " + f.w + " × " + f.h + " cm · 바닥 면적 " + fmt2((f.w * f.h) / 10000) + "㎡ — 크기를 직접 바꿀 수 있어요";
    } else if (sel.kind === "pin") {
      var pin = sel.obj, proom = pinRoom(pin), prec = pin.photoId ? photoStore.get(pin.photoId) : null;
      el.textContent = (proom ? "📍 " + proom.name + " 안" : "📍 방 밖") + " · 위치 (" + pin.x + ", " + pin.y + ") cm" + (prec ? " · 사진 " + prec.w + "×" + prec.h + "px" : " · 사진 없음 (📷 사진 찍기 / 첨부 버튼으로 추가 · 드래그해서 위치 이동)");
    } else {
      var op = sel.obj, room = roomById(op.roomId), len = room ? wallLen(room, op.wall) : 0;
      el.textContent = "벽 길이 " + len + "cm 중 " + op.width + "cm · 벽을 따라 드래그해 위치를 옮길 수 있어요";
    }
  }
  function syncSelectionInputs() {
    var sel = resolveSelected(); if (!sel) return;
    var w = $("#selW"), h = $("#selH");
    if (sel.kind === "room") { if (w && document.activeElement !== w) w.value = sel.obj.w; if (h && document.activeElement !== h) h.value = sel.obj.h; }
    else if (sel.kind === "item") { var f = itemFootprint(sel.obj); if (w && document.activeElement !== w) w.value = f.w; if (h && document.activeElement !== h) h.value = f.h; }
    else if (sel.kind === "pin") { var pn = $("#selPinName"), pm = $("#selPinNote"); if (pn && document.activeElement !== pn) pn.value = sel.obj.name || ""; if (pm && document.activeElement !== pm) pm.value = sel.obj.note || ""; }
    else { if (w && document.activeElement !== w) w.value = sel.obj.width; }
    updateSelArea();
  }

  function buildPresetGrid() {
    var grid = $("#presetGrid"); if (!grid) return;
    var cards = PRESET_ORDER.map(function (k) {
      var p = STARTER_PRESETS[k];
      return '<button class="preset-card" data-preset="' + k + '"><span class="p-ico">' + p.emoji + '</span><span class="p-t"><strong>' + esc(p.name) + '</strong><span class="p-badge">' + esc(p.badge) + ' · ' + esc(p.summary) + '</span><p class="p-desc">' + esc(p.desc) + '</p></span></button>';
    }).join("");
    grid.innerHTML = cards + '<button class="preset-card blank wide" data-preset="blank"><span class="p-ico">✏️</span><span class="p-t"><strong>빈 도면 새로 그리기</strong><p class="p-desc">아무것도 없는 12×10m 도면에서 내 집을 직접 그려요. 도면 크기는 4m부터 200m까지, 평수 제한 없이 바꿀 수 있어요.</p></span></button>';
  }
  function openPresetModal() { hideToast(); buildPresetGrid(); $("#presetModal").hidden = false; }
  function closePresetModal() { $("#presetModal").hidden = true; }

  function loadPreset(key, opts) {
    opts = opts || {};
    var title = "빈 도면", p = null;
    if (!opts.noHistory) pushHistory();
    if (key === "blank" || !STARTER_PRESETS[key]) {
      state.rooms = []; state.openings = []; state.items = []; state.pins = []; state.bounds = { w: 1200, h: 1000 };
    } else {
      p = STARTER_PRESETS[key]; title = p.name;
      state.rooms = p.rooms.map(function (r) { return { id: r.id || uid("r"), type: r.type, name: r.name, x: r.x, y: r.y, w: r.w, h: r.h }; });
      state.openings = p.openings.map(function (o) { return { id: uid("o"), roomId: o.room, kind: o.kind, wall: o.wall, pos: o.pos, width: o.width, subtype: o.kind === "door" ? (o.subtype || "swing") : undefined }; });
      state.items = p.items.map(function (i) { return makeItem(i.cat, i.x, i.y, i.rot || 0); }).filter(Boolean);
      state.pins = [];
      state.bounds = { w: p.bounds.w, h: p.bounds.h };
    }
    selected = null; pendingItem = null; suggestRoomFilter = null;
    state.mode = "overview"; state.focusRoomId = null; state.overviewRoomId = null;
    setTool("select", true);
    syncCanvasSizeInputs();
    if (opts.initial) { saveLocal(); refreshAll(); fitView(); }
    else { afterMutation(title + " 프리셋을 불러왔어요"); updateModeUI(); fitView(); }
  }

  /* ───────── 고해상도 PNG 내보내기 ───────── */
  function wrapTokens(tokens, maxW, font, sep, ctxM) {
    ctxM.font = font;
    var lines = [], cur = "";
    tokens.forEach(function (t) {
      var cand = cur ? cur + sep + t : t;
      if (cur && ctxM.measureText(cand).width > maxW) { lines.push(cur); cur = t; }
      else cur = cand;
    });
    if (cur) lines.push(cur);
    return lines.length ? lines : ["(없음)"];
  }
  function fitText(text, maxW, ctxM, font) {
    ctxM.font = font;
    if (ctxM.measureText(text).width <= maxW) return text;
    var t = text;
    while (t.length > 2 && ctxM.measureText(t + "…").width > maxW) t = t.slice(0, -1);
    return t + "…";
  }

  function buildExportCanvas() {
    var W = 2000, M = 80, contentW = W - 2 * M;
    var b = contentBounds();
    var scale = Math.min(contentW / b.w, 1150 / b.h);
    var planW = Math.round(b.w * scale), planH = Math.round(b.h * scale);
    var cardY = 170, cardH = planH + 40;
    var s = getSummary();
    var ctxM = document.createElement("canvas").getContext("2d");
    var fTitle = "800 46px " + FONT, fSub = "600 21px " + FONT, fHead = "800 27px " + FONT, fRoom = "700 21px " + FONT, fItem = "600 20px " + FONT, fFoot = "600 17px " + FONT;
    var dateStr = new Date().toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });

    // 방별 면적 (2열)
    var roomTexts = s.rooms.map(function (r) { return r.name + "  " + r.w + "×" + r.h + "cm · " + fmt1(r.area) + "㎡ · " + fmt1(r.pyeong) + "평"; });
    if (!roomTexts.length) roomTexts = ["(그린 방 없음)"];
    var roomRows = Math.ceil(roomTexts.length / 2);
    var roomColW = contentW / 2 - 16;
    var roomsHeaderY = cardY + cardH + 64, roomsY0 = roomsHeaderY + 46, roomsH = roomRows * 38;

    // 가구 목록 (종류 + 배치 크기별 묶음)
    var groups = new Map();
    state.items.forEach(function (it) {
      var c = itemCatalog(it), f = itemFootprint(it);
      var key = it.catId + "|" + f.w + "x" + f.h;
      var prev = groups.get(key);
      if (prev) prev.count++; else groups.set(key, { label: (c.name.indexOf("×") >= 0 ? c.name + "cm" : c.name + " " + f.w + "×" + f.h + "cm"), count: 1 });
    });
    var itemTokens = [];
    groups.forEach(function (g) { itemTokens.push(g.label + (g.count > 1 ? " ×" + g.count : "")); });
    if (!itemTokens.length) itemTokens = ["(배치한 가구 없음)"];
    var itemLines = wrapTokens(itemTokens, contentW, fItem, "  ·  ", ctxM);
    var itemsHeaderY = roomsY0 + roomsH + 30, itemsY0 = itemsHeaderY + 46, itemsH = itemLines.length * 34;
    // 사진 핀 목록 (있을 때만)
    var pinTokens = state.pins.map(function (pin) {
      var pr = pinRoom(pin), pre = pin.photoId && photoStore.get(pin.photoId);
      return "📷 " + (pin.name || "사진 핀") + " (" + (pr ? pr.name : "방 밖") + (pre ? " · 사진" : " · 사진 없음") + ")";
    });
    var pinLines = pinTokens.length ? wrapTokens(pinTokens, contentW, fItem, "  ·  ", ctxM) : [];
    var pinsHeaderY = itemsY0 + itemsH + 30, pinsY0 = pinsHeaderY + 46, pinsH = pinLines.length * 34;
    var footY = itemsY0 + itemsH + (pinLines.length ? 30 + 46 + pinsH + 30 : 64);
    var H = Math.ceil(footY + 50);

    var e = document.createElement("canvas"); e.width = W; e.height = H;
    var c = e.getContext("2d");
    c.fillStyle = "#f1eee6"; c.fillRect(0, 0, W, H);

    // 헤더
    c.textAlign = "left"; c.textBaseline = "alphabetic";
    c.fillStyle = "#0f172a"; c.font = fTitle; c.fillText("HomePlan 10cm — 내 집 평면도", M, 82);
    c.fillStyle = "#64748b"; c.font = fSub;
    c.fillText("1칸 = 10cm 실측 도면 · " + dateStr + " · 도면 " + fmtM(state.bounds.w) + " × " + fmtM(state.bounds.h) + " m (" + fmt1(s.bounds.m2) + "㎡ · " + fmt1(s.bounds.pyeong) + "평)", M, 122);
    c.textAlign = "right";
    c.fillStyle = "#1d4ed8"; c.font = "800 48px " + FONT; c.fillText(fmt1(s.totalM2) + "㎡ · " + fmt1(s.totalPyeong) + "평", W - M, 90);
    c.fillStyle = "#64748b"; c.font = fSub; c.fillText("방 " + state.rooms.length + "개 · 가구·소품 " + state.items.length + "개 · 문 " + s.doors + " · 창문 " + s.windows + (state.pins.length ? " · 📷 사진 핀 " + state.pins.length + "개" : ""), W - M, 124);

    // 도면 카드
    c.save();
    rr(c, M, cardY, contentW, cardH, 26); c.fillStyle = "#ffffff"; c.fill(); c.strokeStyle = "#e2e0da"; c.lineWidth = 2; c.stroke();
    c.clip();
    var view = { scale: scale, ox: M + (contentW - planW) / 2 - b.x * scale, oy: cardY + (cardH - planH) / 2 - b.y * scale };
    paintPlan(c, view, W, H, { mode: "export" });
    c.restore();

    // 방별 면적
    c.textAlign = "left"; c.fillStyle = "#0f172a"; c.font = fHead; c.fillText("방별 면적", M, roomsHeaderY);
    c.textAlign = "right"; c.fillStyle = "#64748b"; c.font = "700 21px " + FONT; c.fillText("총 " + fmt1(s.totalM2) + "㎡ · " + fmt1(s.totalPyeong) + "평", W - M, roomsHeaderY);
    c.textAlign = "left";
    roomTexts.forEach(function (t, i) {
      var col = i % 2, row = Math.floor(i / 2);
      c.fillStyle = "#1e293b"; c.font = fRoom;
      c.fillText(fitText(t, roomColW, ctxM, fRoom), M + col * (contentW / 2), roomsY0 + row * 38);
    });

    // 가구 목록
    c.fillStyle = "#0f172a"; c.font = fHead; c.fillText("배치한 가구·소품", M, itemsHeaderY);
    c.fillStyle = "#334155"; c.font = fItem;
    itemLines.forEach(function (line, i) { c.fillText(line, M, itemsY0 + i * 34); });

    // 사진 핀 목록
    if (pinLines.length) {
      c.fillStyle = "#0f172a"; c.font = fHead; c.fillText("📷 위치별 사진 핀", M, pinsHeaderY);
      c.fillStyle = "#334155"; c.font = fItem;
      pinLines.forEach(function (line, i) { c.fillText(line, M, pinsY0 + i * 34); });
    }

    // 푸터
    c.textAlign = "center"; c.fillStyle = "#94a3b8"; c.font = fFoot;
    c.fillText("HomePlan 10cm · 내 집 꾸미기 10cm 실측 평면도 · 1칸 = 10cm · ㎡/평 자동 계산", W / 2, H - 34);
    return e;
  }

  function exportPNG() {
    if (!state.rooms.length && !state.items.length && !state.pins.length) { toast("먼저 방을 그리거나 가구를 배치해 주세요"); return; }
    var ec;
    try { ec = buildExportCanvas(); } catch (err) { toast("PNG 생성 중 문제가 생겼어요"); return; }
    ec.toBlob(function (blob) {
      if (!blob) { toast("PNG 생성에 실패했어요"); return; }
      downloadBlob(blob, "homeplan-" + ymd() + ".png");
      toast("🖼️ 고해상도 도면 PNG를 저장했어요 (" + ec.width + "×" + ec.height + "px)");
    }, "image/png");
  }

  /* ───────── 토스트 ───────── */
  var toastTimer = null;
  function toast(msg, ms) {
    var el = $("#toast"); if (!el) return;
    el.textContent = msg; el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, ms || 2600);
  }
  function hideToast() {
    var el = $("#toast"); if (!el) return;
    clearTimeout(toastTimer);
    el.classList.remove("show");
  }

  /* ───────── 이벤트 바인딩 ───────── */
  function switchTab(tab) {
    openDrawer(tab);
    if (tab === "summary") renderSummary();
    if (tab === "suggest") renderSuggestions();
    if (tab === "palette") renderQuickRoom();
  }

  function bindUI() {
    // 툴바
    $$(".toolbar .tool, .tab-body [data-tool]").forEach(function (b) {
      b.addEventListener("click", function () {
        var t = b.dataset.tool;
        if (!t) return;
        setTool(t);
        if (t === "room" && b.id === "drawRoomBtn") toast("⬛ 캔버스를 드래그해 " + roomType(state.roomType).name + " 방을 그려 보세요", 1800);
        if (t === "entrance") toast("🚪 집 바깥 벽을 눌러 현관문을 놓아 보세요", 1800);
      });
    });
    $("#snapSeg").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-snap]"); if (!b) return;
      state.snap = Number(b.dataset.snap);
      $$("#snapSeg button").forEach(function (x) { x.classList.toggle("active", x === b); });
      updateHint();
    });
    $("#gridChk").addEventListener("change", function (e) { state.showGrid = e.target.checked; requestPaint(); });
    $("#clearChk").addEventListener("change", function (e) { state.checkClearance = e.target.checked; lastAlerts = computeAlerts(); renderAlertChip(); renderSummary(); requestPaint(); });
    $("#alertChip").addEventListener("click", function () { switchTab("summary"); var box = $("#alertBox"); if (box && box.scrollIntoView) box.scrollIntoView({ block: "center", behavior: "smooth" }); });

    // 방 종류 칩
    $("#roomTypes").addEventListener("click", function (e) {
      var b = e.target.closest("[data-roomtype]"); if (!b) return;
      state.roomType = b.dataset.roomtype;
      renderRoomTypes();
      setTool("room");
    });

    // 가구 팔레트
    $("#palette").addEventListener("click", function (e) {
      var b = e.target.closest(".pal-item"); if (!b) return;
      if (pendingItem && pendingItem.catId === b.dataset.cat) { cancelPending(); return; }
      armItem(b.dataset.cat);
    });

    // 제안 탭
    $("#suggestList").addEventListener("click", function (e) {
      if (e.target.closest("#clearSuggestFilter")) { suggestRoomFilter = null; renderSuggestions(); return; }
      var aff = e.target.closest(".sc-aff");
      if (aff) {
        var href = aff.getAttribute("href");
        if (!href || href === "#") {
          e.preventDefault();
          toast("제휴 상품 링크 슬롯이 준비돼 있어요. HOMEPLAN_CONFIG.affiliateLinks에 쿠팡파트너스·IKEA·오늘의집 URL을 넣으면 바로 연결됩니다.", 4200);
        }
        return;
      }
      var place = e.target.closest(".sc-place");
      if (place) { armItem(place.dataset.place); toast("도면을 클릭하면 그 자리에 배치됩니다 · R 회전 · Esc 취소", 2400); }
    });

    // 탭
    $$(".tab").forEach(function (b) { b.addEventListener("click", function () { switchTab(b.dataset.tab); }); });

    // 도면 크기
    function applySizeInputs() {
      var wi = $("#canvasWInput"), hi = $("#canvasHInput");
      var wm = clamp(Number(wi.value) || state.bounds.w / 100, 4, 200), hm = clamp(Number(hi.value) || state.bounds.h / 100, 4, 200);
      var changed = setBoundsCm(wm * 100, hm * 100);
      if (changed) { afterMutation("도면 크기를 " + fmtM(state.bounds.w) + " × " + fmtM(state.bounds.h) + " m로 바꿨어요 — " + fmt1((state.bounds.w * state.bounds.h) / 10000) + "㎡ · " + fmt1((state.bounds.w * state.bounds.h) / 10000 / PYEONG_M2) + "평"); fitView(); }
      else syncCanvasSizeInputs();
    }
    $("#canvasWInput").addEventListener("change", applySizeInputs);
    $("#canvasHInput").addEventListener("change", applySizeInputs);
    ["input", "change"].forEach(function (ev) { ["#canvasWInput", "#canvasHInput"].forEach(function (id) { $(id).addEventListener(ev, function () { /* 미리보기 텍스트는 change에서 확정 */ }); }); });
    $("#canvasWInput").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
    $("#canvasHInput").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
    $("#quickSizes").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.id === "fitBoundsBtn") {
        if (!state.rooms.length && !state.items.length) { toast("먼저 방을 그려 주세요"); return; }
        var bd = contentBounds();
        var w = clamp(Math.ceil((bd.x + bd.w + 50) / 100) * 100, MIN_BOUND, MAX_BOUND);
        var h = clamp(Math.ceil((bd.y + bd.h + 50) / 100) * 100, MIN_BOUND, MAX_BOUND);
        if (setBoundsCm(w, h)) { afterMutation("방에 맞게 도면 크기를 " + fmtM(state.bounds.w) + " × " + fmtM(state.bounds.h) + " m로 맞췄어요"); }
        fitView(); return;
      }
      var parts = (b.dataset.size || "").split("x"); if (parts.length !== 2) return;
      if (setBoundsCm(Number(parts[0]) * 100, Number(parts[1]) * 100)) {
        afterMutation("도면 크기 " + fmtM(state.bounds.w) + " × " + fmtM(state.bounds.h) + " m — " + fmt1((state.bounds.w * state.bounds.h) / 10000) + "㎡ · " + fmt1((state.bounds.w * state.bounds.h) / 10000 / PYEONG_M2) + "평");
        fitView();
      }
    });

    // 선택 패널 (위임)
    var selEl = $("#selPanel");
    selEl.addEventListener("click", function (e) {
      if (e.target.closest("#selDelete")) { deleteSelected(); return; }
      if (e.target.closest("#selRotate")) { rotateSelected(); return; }
      var selA = resolveSelected();
      if (e.target.closest("#selPinPhoto")) { if (selA && selA.kind === "pin") openPhotoPicker(selA.obj.id); return; }
      if (e.target.closest("#selPinView")) { if (selA && selA.kind === "pin") openPhotoModal(selA.obj.id); return; }
      if (e.target.closest("#selPinRemovePhoto")) {
        if (selA && selA.kind === "pin") { pushHistory(); selA.obj.photoId = null; afterMutation("사진을 핀에서 뺐어요"); }
        return;
      }
      var pinPlace = e.target.closest(".pin-sug-place");
      if (pinPlace) { armItem(pinPlace.dataset.place); toast("도면을 클릭하면 그 자리에 배치됩니다 · R 회전 · Esc 취소", 2400); return; }
      if (e.target.closest("#pinSeeAll")) {
        if (selA && selA.kind === "pin") { var r3 = pinRoom(selA.obj); if (r3) { suggestRoomFilter = r3.id; switchTab("suggest"); renderSuggestions(); } }
        return;
      }
    });
    selEl.addEventListener("change", function (e) {
      var t = e.target, sel = resolveSelected(); if (!sel || !t.id) return;
      if (sel.kind === "pin") {
        var pin = sel.obj;
        if (t.id === "selPinName") { pushHistory(); pin.name = (t.value || "").trim() || "사진 핀"; afterMutation(null); }
        else if (t.id === "selPinNote") { pushHistory(); pin.note = (t.value || "").trim(); afterMutation(null); }
        return;
      }
      if (sel.kind === "room") {
        var r = sel.obj;
        if (t.id === "selName") { pushHistory(); r.name = (t.value || "").trim() || roomType(r.type).name; afterMutation(null); }
        else if (t.id === "selRoomType") { pushHistory(); r.type = t.value; if (t.id === "selRoomType") { /* 이름은 유지 */ } afterMutation(null); }
        else if (t.id === "selW") { var nw = clamp(Math.round((Number(t.value) || r.w) / 10) * 10, 30, 50000); pushHistory(); r.w = nw; afterMutation(null); }
        else if (t.id === "selH") { var nh = clamp(Math.round((Number(t.value) || r.h) / 10) * 10, 30, 50000); pushHistory(); r.h = nh; afterMutation(null); }
      } else if (sel.kind === "item") {
        var it = sel.obj, f = itemFootprint(it), swapped = ((it.rot || 0) % 180) !== 0;
        if (t.id === "selW") { var fw = clamp(Math.round(Number(t.value) || f.w), 10, 5000); pushHistory(); if (swapped) it.h = fw; else it.w = fw; afterMutation(null); }
        else if (t.id === "selH") { var fh = clamp(Math.round(Number(t.value) || f.h), 10, 5000); pushHistory(); if (swapped) it.w = fh; else it.h = fh; afterMutation(null); }
      } else {
        var op = sel.obj, room = roomById(op.roomId), len = room ? wallLen(room, op.wall) : op.width + 10;
        if (t.id === "selSubtype") { pushHistory(); op.subtype = t.value === "sliding" ? "sliding" : "swing"; afterMutation(null); }
        else if (t.id === "selW") {
          var w = clamp(Math.round((Number(t.value) || op.width) / 10) * 10, 30, Math.max(30, len - 10));
          pushHistory(); op.width = w; op.pos = clamp(op.pos, w / 2, Math.max(w / 2, len - w / 2)); afterMutation(null);
        }
      }
    });

    // 요약 탭 (방 클릭 → 선택, 가구 삭제)
    $("#roomList").addEventListener("click", function (e) {
      var row = e.target.closest(".room-row[data-room]"); if (!row) return;
      selected = { kind: "room", id: row.dataset.room };
      setTool("select"); renderSelectionPanel(); requestPaint();
      toast("방을 선택했어요 — 캔버스에서 이동·크기 조절이 가능해요", 1600);
    });
    $("#itemList").addEventListener("click", function (e) {
      var del = e.target.closest("[data-del-item]");
      if (del) { var id = del.dataset.delItem; pushHistory(); state.items = state.items.filter(function (i) { return i.id !== id; }); if (selected && selected.id === id) selected = null; afterMutation("가구를 삭제했어요"); return; }
      var row = e.target.closest(".item-row[data-item]"); if (!row) return;
      selected = { kind: "item", id: row.dataset.item }; setTool("select"); renderSelectionPanel(); requestPaint();
    });
    // 사진 핀 목록 (요약 탭)
    $("#pinList").addEventListener("click", function (e) {
      var row = e.target.closest(".pin-row[data-pin]"); if (!row) return;
      selected = { kind: "pin", id: row.dataset.pin }; setTool("select"); renderSelectionPanel(); requestPaint();
      toast("📷 사진 핀을 선택했어요 — 사진·이름·메모를 바꿀 수 있어요", 1600);
    });
    // 사진 파일 선택/촬영 → 압축 후 핀에 저장
    $("#photoInput").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0]; var pinId = e.target.dataset.pinId;
      e.target.value = "";
      if (f && pinId) handlePhotoFile(pinId, f);
    });
    // 사진 크게 보기 모달 닫기
    $("#photoModal").addEventListener("click", function (e) { if (e.target.dataset.photoClose || e.target.id === "photoViewClose") closePhotoModal(); });
    $("#alertBox").addEventListener("click", function (e) {
      var item = e.target.closest(".alert-item"); if (!item) return;
      var a = lastAlerts[Number(item.dataset.alert)]; if (!a) return;
      var id = a.ids[0];
      if (state.items.some(function (i) { return i.id === id; })) selected = { kind: "item", id: id };
      else if (state.rooms.some(function (r) { return r.id === id; })) selected = { kind: "room", id: id };
      renderSelectionPanel(); requestPaint();
    });

    // 상단 버튼
    $("#undoBtn").addEventListener("click", undo);
    $("#redoBtn").addEventListener("click", redo);
    $("#presetBtn").addEventListener("click", openPresetModal);
    $("#presetCloseBtn").addEventListener("click", closePresetModal);
    $("#presetModal").addEventListener("click", function (e) {
      if (e.target.dataset.close) { closePresetModal(); return; }
      var card = e.target.closest("[data-preset]"); if (!card) return;
      closePresetModal();
      loadPreset(card.dataset.preset);
    });
    $("#saveBtn").addEventListener("click", function () { saveToStorage(true); });
    $("#loadBtn").addEventListener("click", function () { loadFromStorage(true); });
    $("#exportJsonBtn").addEventListener("click", exportJSON);
    $("#importJsonBtn").addEventListener("click", function () { $("#importInput").click(); });
    $("#importInput").addEventListener("change", function (e) { var f = e.target.files && e.target.files[0]; importJSONFile(f); e.target.value = ""; });
    $("#exportPngBtn").addEventListener("click", exportPNG);

    // 줌 버튼
    $("#zoomInBtn").addEventListener("click", function () { zoomCenter(1.25); });
    $("#zoomOutBtn").addEventListener("click", function () { zoomCenter(0.8); });
    $("#zoomFitBtn").addEventListener("click", fitView);

    // 키보드
    window.addEventListener("keydown", function (e) {
      var tag = (e.target && e.target.tagName || "").toLowerCase();
      var typing = tag === "input" || tag === "select" || tag === "textarea";
      if (typing) { if (e.key === "Escape") e.target.blur(); return; }
      if (e.code === "Space") { spaceDown = true; e.preventDefault(); return; }
      if (e.ctrlKey || e.metaKey) {
        var key = (e.key || "").toLowerCase();
        if (key === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
        else if (key === "y") { e.preventDefault(); redo(); }
        else if (key === "s") { e.preventDefault(); saveToStorage(true); }
        return;
      }
      var k = (e.key || "").toLowerCase();
      if (k === "delete" || k === "backspace") { if (selected) { e.preventDefault(); deleteSelected(); } return; }
      if (k === "escape") {
        if (!$("#moreMenu").hidden) { closeMenu(); return; }
        if (!$("#resetModal").hidden) { closeResetModal(); return; }
        if (!$("#shopModal").hidden) { closeShopModal(); return; }
        if (!$("#presetModal").hidden) { closePresetModal(); return; }
        if (!$("#photoModal").hidden) { closePhotoModal(); return; }
        if (pendingItem) { cancelPending(); toast("배치를 취소했어요", 1200); return; }
        if (selected) { select(null); return; }
        if (state.tool !== "select") { setTool("select"); return; }
        if (drawerMode) { closeDrawer(); return; }
        if (state.mode === "room") { exitRoom(); return; }
        return;
      }
      if (k === "v") setTool("select");
      else if (k === "b") setTool("room");
      else if (k === "d") setTool("door");
      else if (k === "w") setTool("window");
      else if (k === "p") setTool("photo");
      else if (k === "h") setTool("pan");
      else if (k === "r") rotateSelected();
      else if (k === "0") fitView();
      else if (k === "+" || k === "=") zoomCenter(1.25);
      else if (k === "-") zoomCenter(0.8);
    });
    window.addEventListener("keyup", function (e) { if (e.code === "Space") spaceDown = false; });
    window.addEventListener("blur", function () { spaceDown = false; });

    // 탭 내부 기본: 키보드로 방향? 생략
  }

  /* ───────── ⋯ 메뉴 ───────── */
  function toggleMenu(show) {
    var m = $("#moreMenu"), b = $("#moreBtn");
    if (!m) return;
    var on = (show === undefined) ? m.hidden : show;
    m.hidden = !on;
    if (b) b.classList.toggle("on", on);
  }
  function closeMenu() { toggleMenu(false); }

  /* ───────── 초기화 (빈 도면 / 기본 샘플) ───────── */
  function openResetModal() {
    hideToast();
    var w = $("#resetW"), h = $("#resetH");
    if (w) w.value = fmtM(state.bounds.w);
    if (h) h.value = fmtM(state.bounds.h);
    updateResetArea();
    var m = $("#resetModal"); if (m) m.hidden = false;
  }
  function closeResetModal() { var m = $("#resetModal"); if (m) m.hidden = true; }
  function updateResetArea() {
    var t = $("#resetAreaText"); if (!t) return;
    var wi = $("#resetW"), hi = $("#resetH");
    var wm = clamp(Number(wi && wi.value) || state.bounds.w / 100, 4, 200);
    var hm = clamp(Number(hi && hi.value) || state.bounds.h / 100, 4, 200);
    t.textContent = fmt1(wm * hm) + "㎡ · " + fmt1((wm * hm) / PYEONG_M2) + "평";
  }
  function doResetBlank() {
    var wi = $("#resetW"), hi = $("#resetH");
    var wm = clamp(Number(wi && wi.value) || state.bounds.w / 100, 4, 200);
    var hm = clamp(Number(hi && hi.value) || state.bounds.h / 100, 4, 200);
    pushHistory();
    state.rooms = []; state.openings = []; state.items = []; state.pins = [];
    state.bounds = { w: clamp(Math.round(wm * 10) * 10, MIN_BOUND, MAX_BOUND), h: clamp(Math.round(hm * 10) * 10, MIN_BOUND, MAX_BOUND) };
    selected = null; pendingItem = null; suggestRoomFilter = null; state.overviewRoomId = null;
    if (state.mode === "room") { state.mode = "overview"; state.focusRoomId = null; }
    closeResetModal();
    closeDrawer();
    setTool("select", true);
    updateModeUI();
    syncCanvasSizeInputs();
    afterMutation("🧹 빈 도면으로 초기화했어요 — 실행취소(↶)로 되돌릴 수 있어요");
    fitView();
  }
  function doResetSample() {
    closeResetModal();
    if (state.mode === "room") { state.mode = "overview"; state.focusRoomId = null; }
    closeDrawer();
    updateModeUI();
    loadPreset("apt84");
    toast("🏠 기본 샘플(84㎡ 아파트)을 다시 불러왔어요 — 실행취소(↶)로 되돌릴 수 있어요");
  }

  /* ───────── 새 UI 바인딩 ───────── */
  function bindUI2() {
    var furn = $("#furnBtn");
    if (furn) furn.addEventListener("click", function () { openDrawer("palette"); });
    var sug = $("#suggestBtn");
    if (sug) sug.addEventListener("click", function () { openDrawer("suggest"); renderSuggestions(); });
    var pc = $("#panelClose");
    if (pc) pc.addEventListener("click", function () { closeDrawer(); });
    var back = $("#backBtn");
    if (back) back.addEventListener("click", exitRoom);
    var er = $("#enterRoomBtn");
    if (er) er.addEventListener("click", function () { if (state.overviewRoomId) enterRoom(state.overviewRoomId); });
    var sall = $("#shopAllBtn");
    if (sall) sall.addEventListener("click", openShopModal);
    var scl = $("#shopCloseBtn");
    if (scl) scl.addEventListener("click", closeShopModal);
    var sm = $("#shopModal");
    if (sm) sm.addEventListener("click", function (e) { if (e.target.dataset.shopClose) closeShopModal(); });

    var ql = $("#roomQuickList");
    if (ql) ql.addEventListener("click", function (e) {
      var b = e.target.closest(".quick-item"); if (!b) return;
      armItem(b.dataset.place);
      toast("도면을 누르면 그 자리에 배치됩니다 · R 회전 · Esc 취소", 2400);
    });

    var mb = $("#moreBtn");
    if (mb) mb.addEventListener("click", function (e) { e.stopPropagation(); toggleMenu(); });
    var menu = $("#moreMenu");
    if (menu) menu.addEventListener("click", function (e) {
      if (e.target.closest("input") || e.target.closest(".seg")) return;
      if (e.target.closest(".menu-item")) setTimeout(closeMenu, 0);
    });
    document.addEventListener("click", function (e) {
      var m = $("#moreMenu");
      if (!m || m.hidden) return;
      if (e.target.closest("#moreMenu") || e.target.closest("#moreBtn")) return;
      closeMenu();
    });

    var rb = $("#resetBtn"); if (rb) rb.addEventListener("click", function () { closeMenu(); openResetModal(); });
    var rc = $("#resetCloseBtn"); if (rc) rc.addEventListener("click", closeResetModal);
    var rm = $("#resetModal"); if (rm) rm.addEventListener("click", function (e) { if (e.target.dataset.close) closeResetModal(); });
    var rbl = $("#resetBlankBtn"); if (rbl) rbl.addEventListener("click", doResetBlank);
    var rsa = $("#resetSampleBtn"); if (rsa) rsa.addEventListener("click", doResetSample);
    var rkeep = $("#resetKeepSize");
    if (rkeep) rkeep.addEventListener("click", function () {
      var w = $("#resetW"), h = $("#resetH");
      if (w) w.value = fmtM(state.bounds.w);
      if (h) h.value = fmtM(state.bounds.h);
      updateResetArea();
    });
    ["#resetW", "#resetH"].forEach(function (id) {
      var el = $(id); if (el) el.addEventListener("input", updateResetArea);
    });
    var rq = $("#resetQuickSizes");
    if (rq) rq.addEventListener("click", function (e) {
      var b = e.target.closest("[data-size]"); if (!b) return;
      var parts = b.dataset.size.split("x");
      var w = $("#resetW"), h = $("#resetH");
      if (w) w.value = parts[0];
      if (h) h.value = parts[1];
      updateResetArea();
    });
  }

  /* ───────── 초기화 ───────── */
  function init() {
    renderRoomTypes();
    renderPalette();
    bindUI();
    bindUI2();
    setupCanvas();
    updateUndoButtons();
    loadAllPhotos(); // IndexedDB에 저장된 사진 핀 사진 불러오기

    var qs = new URLSearchParams(location.search);
    var presetParam = qs.get("preset");
    var fresh = qs.get("fresh") === "1";
    if (presetParam && (presetParam === "blank" || STARTER_PRESETS[presetParam])) {
      loadPreset(presetParam, { initial: true });
    } else {
      var restored = false;
      if (!fresh) restored = loadFromStorage(false);
      if (!restored) loadPreset("apt84", { initial: true });
    }
    if (qs.get("room")) {
      var rid = qs.get("room");
      if (roomById(rid)) enterRoom(rid, { toast: false });
    }
    updateModeUI();
    renderQuickRoom();

    // 이전 버전에서 저장해 둔 도면에는 현관문이 없음 — 조용히 한 번만 알려 준다
    var hasMain = state.openings.some(function (o) { return o.subtype === "main"; });
    if (!hasMain && state.rooms.length) {
      setTimeout(function () {
        toast("🚪 이제 바깥 벽에 '현관문'을 놓을 수 있어요 — 초기화 → 기본 샘플에서 현관문이 있는 새 84㎡ 평면도를 볼 수 있어요", 7000);
      }, 900);
    }

    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      window.addEventListener("load", function () { navigator.serviceWorker.register("./sw.js").catch(function () {}); });
    }

    // 테스트 · 외부 제어용 공개 API
    window.homeplan = {
      getState: function () { return state; },
      getSummary: getSummary,
      getAlerts: computeAlerts,
      getSuggestions: buildSuggestions,
      getSelected: function () { return selected; },
      select: select,
      setTool: setTool,
      setRoomType: function (id) { state.roomType = id; renderRoomTypes(); },
      armItem: armItem,
      loadPreset: function (k) { loadPreset(k); },
      setBoundsM: function (w, h) { var ch1 = setBoundsCm(w * 100, h * 100); if (ch1) { afterMutation(null); fitView(); } return state.bounds; },
      fitView: fitView,
      zoomCenter: zoomCenter,
      undo: undo, redo: redo,
      exportPNG: exportPNG,
      buildExportCanvas: buildExportCanvas,
      computeAlerts: computeAlerts,
      rotateSelected: rotateSelected,
      deleteSelected: deleteSelected,
      // 2단계 모드 · 초기화 · 구매 링크
      enterRoom: function (id) { enterRoom(id, { toast: false }); },
      exitRoom: exitRoom,
      getMode: function () { return state.mode; },
      getFocusRoom: function () { return state.focusRoomId; },
      selectRoomOverview: function (id) { state.overviewRoomId = id; renderRoomBar(); requestPaint(); },
      openDrawer: openDrawer,
      closeDrawer: closeDrawer,
      getDrawerMode: function () { return drawerMode; },
      openResetModal: openResetModal,
      resetBlank: function (wM, hM) {
        var w = $("#resetW"), h = $("#resetH");
        if (w && wM) w.value = wM;
        if (h && hM) h.value = hM;
        doResetBlank();
      },
      resetSample: doResetSample,
      openShopModal: openShopModal,
      shopLinks: function (catId) { var c = CATALOG[catId]; return c ? storeLinks(c) : []; },
      priceText: function (catId) { var c = CATALOG[catId]; return c ? priceRangeText(c) : ""; },
      worldToScreen: worldToScreen,
      screenToWorld: screenToWorld,
      itemFootprint: itemFootprint,
      snapshot: snapshot,
      // 사진 핀 API
      getPhoto: function (id) { var r = photoStore.get(id); return r ? { id: r.id, w: r.w, h: r.h, size: r.size, name: r.name, dataUrlLen: r.dataUrl.length } : null; },
      photoCount: function () { return photoStore.size; },
      openPhotoModal: openPhotoModal,
      closePhotoModal: closePhotoModal
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
