/* HomePlan — 2.5D 아이소메트릭 방 꾸미기 앱 */
(function () {
  "use strict";

  var D = window.HOMEPLAN_DATA, ISO = window.HOMEPLAN_ISO;
  var CAT = D.CATALOG, LIST = D.CATALOG_LIST, roomType = D.roomType, PYEONG = D.PYEONG_M2;
  var CONFIG = window.HOMEPLAN_CONFIG || { shop: { stores: [], affiliateIds: {} } };
  var WALL_H = D.WALL_H || 240;
  var STORE_KEY = "homeplan.v3";
  var SAVED_KEY = "homeplan.saved.v3";

  /* ───────── 유틸 ───────── */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function snap(v) { return Math.round(v / 10) * 10; }
  function won(n) { return "₩" + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function wonK(n) { return n >= 10000 ? Math.round(n / 10000) + "만" : n.toLocaleString(); }
  function m2(cm2) { return cm2 / 10000; }
  var _id = 0;
  function uid(p) { _id++; return p + Date.now().toString(36).slice(-4) + _id.toString(36); }

  /* ───────── 상태 ───────── */
  var S = { bounds: { w: 1200, h: 900 }, rooms: [], items: [], level: 1, roomId: null };
  var ui = { zoom: 1, panX: 0, panY: 0, grid: false, glow: true, cat: "all", sel: null, placing: null, hover: null };
  var cam1 = null, cam2 = null, lastRoom = null;
  var undoStack = [], redoStack = [];
  var cv, ctx, VW = 0, VH = 0, DPR = 1;
  var pointers = new Map(), panState = null, dragState = null, pinchState = null;
  var lastTap = { t: 0, id: null };

  /* ───────── 저장 / 실행취소 ───────── */
  function serialize() { return JSON.stringify({ bounds: S.bounds, rooms: S.rooms, items: S.items, level: S.level, roomId: S.roomId }); }
  function persist() { try { localStorage.setItem(STORE_KEY, serialize()); } catch (e) {} }
  function snapshot() { return JSON.stringify({ bounds: S.bounds, rooms: S.rooms, items: S.items }); }
  function pushUndo() {
    undoStack.push(snapshot());
    if (undoStack.length > 60) undoStack.shift();
    redoStack.length = 0;
    syncUndoBtns();
  }
  function applySnapshot(json) {
    var d = JSON.parse(json);
    S.bounds = d.bounds; S.rooms = d.rooms; S.items = d.items;
    if (S.level === 2 && !roomById(S.roomId)) { S.level = 1; S.roomId = null; }
    ui.sel = null; ui.placing = null;
    render(); persist(); layoutDock();
  }
  function undo() { if (!undoStack.length) return; redoStack.push(snapshot()); applySnapshot(undoStack.pop()); syncUndoBtns(); toast("실행취소"); }
  function redo() { if (!redoStack.length) return; undoStack.push(snapshot()); applySnapshot(redoStack.pop()); syncUndoBtns(); }
  function syncUndoBtns() {
    $("#undoBtn").disabled = !undoStack.length;
    $("#redoBtn").disabled = !redoStack.length;
  }

  /* ───────── 방 · 아이템 헬퍼 ───────── */
  function roomById(id) { for (var i = 0; i < S.rooms.length; i++) if (S.rooms[i].id === id) return S.rooms[i]; return null; }
  function catOf(it) { return CAT[it.cat] || { id: it.cat, name: "가구", w: 100, d: 100, ht: 100, kind: "cabinet", colors: {} }; }
  function placingCat() { return ui.placing ? (CAT[ui.placing.id] || null) : null; }
  function footprint(cat, rot) { return (rot % 2) ? { w: cat.d, d: cat.w } : { w: cat.w, d: cat.d }; }
  function sz(it) { var c = catOf(it); return footprint(c, (it.rot || 0)); }
  function itemsIn(roomId) { return S.items.filter(function (it) { return it.room === roomId; }); }
  function allItemsIn(roomId) { return itemsIn(roomId); }
  function roomArea(r) { return r.w * r.h; }
  function roomTypeOf(r) { return roomType(r.type); }
  function nextRoomName(typeId) {
    var t = roomType(typeId);
    var n = S.rooms.filter(function (r) { return r.type === typeId; }).length;
    return n === 0 ? t.name : t.name + " " + (n + 1);
  }
  function hOf(o) { return o.d != null ? o.d : o.h; }
  function overlap(a, b) {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + hOf(b) && b.y < a.y + hOf(a);
  }

  function canPlaceWall(room, wall, pos, w, ignoreId) {
    var len = wall === "n" ? room.w : room.h;
    if (pos - w / 2 < -1 || pos + w / 2 > len + 1) return false;
    var list = itemsIn(room.id);
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (o.id === ignoreId || o.wall !== wall) continue;
      var oc = catOf(o);
      if (Math.abs(o.pos - pos) < (w + oc.w) / 2) return false;
    }
    return true;
  }
  function freeWallPos(room, wall, pos, w) {
    if (canPlaceWall(room, wall, pos, w, null)) return pos;
    var step = 20;
    for (var k = 1; k <= 40; k++) {
      var a = pos + k * step, b = pos - k * step;
      if (canPlaceWall(room, wall, a, w, null)) return a;
      if (canPlaceWall(room, wall, b, w, null)) return b;
    }
    return null;
  }

  function canPlace(room, item, ignoreId) {
    var f = item.rug ? { w: item.w, d: item.d } : { w: item.w, d: item.d };
    if (item.x < -2 || item.y < -2 || item.x + f.w > room.w + 2 || item.y + f.d > room.h + 2) return false;
    if (item.rug) return true;
    var box = { x: item.x, y: item.y, w: f.w, d: f.d };
    var others = itemsIn(room.id);
    for (var i = 0; i < others.length; i++) {
      var o = others[i];
      if (o.id === ignoreId) continue;
      if (o.wall) continue;
      var oc = catOf(o);
      if (oc.rug) continue;
      if (overlap(box, { x: o.x, y: o.y, w: o.w, d: o.d })) return false;
    }
    return true;
  }

  /* ───────── 프리셋 → 상태 ───────── */
  function fromPreset(p) {
    var st = { bounds: { w: p.bounds.w, h: p.bounds.h }, rooms: [], items: [] };
    var map = {};
    p.rooms.forEach(function (r, i) {
      var rm = { id: r.id || ("r" + i), type: r.type, name: r.name, x: r.x, y: r.y, w: r.w, h: r.h, openings: [] };
      st.rooms.push(rm); map[rm.id] = rm;
    });
    (p.openings || []).forEach(function (o) {
      var rm = map[o.room]; if (!rm) return;
      var wall = ({ top: "n", left: "w", right: "e", bottom: "s" })[o.wall] || "n";
      rm.openings.push({ kind: o.kind, wall: wall, pos: o.pos, width: o.width });
    });
    (p.items || []).forEach(function (it) {
      var cat = CAT[it.cat]; if (!cat) return;
      if (cat.wall) {
        var room = roomNear(it.x, it.y, st.rooms);
        if (!room) return;
        var wall = it.wall === "n" || it.wall === "w" ? it.wall : nearestWall(room, it.x, it.y);
        var pos = clamp((wall === "n" || wall === "s") ? it.x - room.x : it.y - room.y, cat.w / 2, (wall === "n" || wall === "s" ? room.w : room.h) - cat.w / 2);
        st.items.push({ id: uid("i"), cat: it.cat, room: room.id, wall: wall, pos: pos, x: 0, y: 0, rot: 0 });
        return;
      }
      var f = footprint(cat, it.rot || 0);
      var rm2 = roomNear(it.x + f.w / 2, it.y + f.d / 2, st.rooms);
      if (!rm2) return;
      var x = clamp(snap(it.x - rm2.x), 0, Math.max(0, rm2.w - f.w));
      var y = clamp(snap(it.y - rm2.y), 0, Math.max(0, rm2.h - f.d));
      st.items.push({ id: uid("i"), cat: it.cat, room: rm2.id, x: x, y: y, w: f.w, d: f.d, rot: it.rot || 0, wall: null, pos: 0 });
    });
    return st;
  }
  function roomNear(x, y, rooms) {
    for (var i = 0; i < rooms.length; i++) {
      var r = rooms[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    var best = null, bd = 1e9;
    rooms.forEach(function (r) {
      var dx = Math.max(r.x - x, 0, x - (r.x + r.w)), dy = Math.max(r.y - y, 0, y - (r.y + r.h));
      var d = Math.hypot(dx, dy);
      if (d < bd) { bd = d; best = r; }
    });
    return bd < 120 ? best : null;
  }
  function nearestWall(room, px, py) {
    var lx = px - room.x, ly = py - room.y;
    var d = { n: ly, s: room.h - ly, w: lx, e: room.w - lx };
    var best = "n";
    Object.keys(d).forEach(function (k) { if (d[k] < d[best]) best = k; });
    return best;
  }

  function loadPreset(id) {
    var p = D.STARTER_PRESETS[id] || D.STARTER_PRESETS.apt84;
    var st = fromPreset(p);
    pushUndo();
    S.bounds = st.bounds; S.rooms = st.rooms; S.items = st.items;
    S.level = 1; S.roomId = null; ui.sel = null; ui.zoom = 1; ui.panX = 0; ui.panY = 0;
    render(); persist(); layoutDock();
  }

  /* ───────── 캔버스 ───────── */
  function resize() {
    var st = $("#stage").getBoundingClientRect();
    DPR = Math.min(2.5, window.devicePixelRatio || 1);
    VW = Math.max(320, st.width); VH = Math.max(240, st.height);
    cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
    cv.style.width = VW + "px"; cv.style.height = VH + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    render();
  }

  function render() {
    if (!ctx) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, VW, VH);
    if (S.level === 2) {
      var r = roomById(S.roomId);
      if (r) { drawRoom2D(r); return; }
      S.level = 1; S.roomId = null;
    }
    drawLevel1();
  }

  /* ───────── Level 1: 전체 도면 ───────── */
  function drawLevel1() {
    var g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, "#f7f3ec"); g.addColorStop(1, "#efe8dc");
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);

    var padX = 42, padY = 46;
    var s = Math.min((VW - padX * 2) / S.bounds.w, (VH - padY * 2) / S.bounds.h) * ui.zoom;
    var ox = VW / 2 - S.bounds.w * s / 2 + ui.panX;
    var oy = VH / 2 - S.bounds.h * s / 2 + ui.panY;
    cam1 = { s: s, ox: ox, oy: oy };
    function P(x, y) { return { x: ox + x * s, y: oy + y * s }; }

    // 종이(대지)
    var p0 = P(0, 0);
    ctx.save();
    ctx.shadowColor = "rgba(90,70,45,.18)"; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10;
    roundRect(ctx, p0.x, p0.y, S.bounds.w * s, S.bounds.h * s, 10);
    ctx.fillStyle = "#fffdf8"; ctx.fill();
    ctx.restore();
    roundRect(ctx, p0.x, p0.y, S.bounds.w * s, S.bounds.h * s, 10);
    ctx.strokeStyle = "rgba(160,140,110,.45)"; ctx.lineWidth = 1.5; ctx.stroke();

    // 방
    S.rooms.forEach(function (r) {
      drawRoomPlan(r, P, s);
    });

    // 현관 화살표
    S.rooms.forEach(function (r) { if (r.type === "entry") drawEntrance(r, P, s); });

    // 도면 치수
    ctx.fillStyle = "rgba(120,100,70,.85)";
    ctx.font = "600 12px " + FONT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    var bp = P(S.bounds.w / 2, 0);
    ctx.fillText(Math.round(S.bounds.w) + "cm", bp.x, Math.max(14, bp.y - 18));
    ctx.save(); ctx.translate(Math.max(14, p0.x - 18), P(0, S.bounds.h / 2).y); ctx.rotate(-Math.PI / 2);
    ctx.fillText(Math.round(S.bounds.h) + "cm", 0, 0); ctx.restore();

    // 방이 없을 때 안내
    if (!S.rooms.length) {
      var c0 = P(S.bounds.w / 2, S.bounds.h / 2);
      ctx.save();
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(150,120,80,.5)";
      ctx.font = "30px " + FONT;
      ctx.fillText("🏠", c0.x, c0.y - 34);
      ctx.fillStyle = "rgba(120,100,75,.92)";
      ctx.font = "700 15px " + FONT;
      ctx.fillText("아직 방이 없어요", c0.x, c0.y + 8);
      ctx.font = "600 12.5px " + FONT;
      ctx.fillStyle = "rgba(140,120,90,.95)";
      ctx.fillText("아래 ➕ 방 추가 로 첫 방을 놓아 보세요", c0.x, c0.y + 32);
      ctx.restore();
    }

    updateHud();
  }

  var FONT = '"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic","Segoe UI",sans-serif';
  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawRoomPlan(r, P, s) {
    var t = roomTypeOf(r);
    var a = P(r.x, r.y);
    var w = r.w * s, h = r.h * s;
    var sel = ui.sel && ui.sel.kind === "room" && ui.sel.id === r.id;

    ctx.save();
    if (sel) { ctx.shadowColor = "rgba(214,150,60,.55)"; ctx.shadowBlur = 18; }
    roundRect(ctx, a.x, a.y, w, h, Math.min(8, w / 6, h / 6));
    ctx.fillStyle = t.floorA;
    ctx.fill();
    ctx.restore();

    // 바닥 질감 (아주 옅게)
    ctx.save();
    roundRect(ctx, a.x, a.y, w, h, Math.min(8, w / 6, h / 6)); ctx.clip();
    ctx.strokeStyle = ISO.rgba(t.floorLine, 0.35); ctx.lineWidth = 1;
    for (var i = 1; i * 40 * s < w; i++) { ctx.beginPath(); ctx.moveTo(a.x + i * 40 * s, a.y); ctx.lineTo(a.x + i * 40 * s, a.y + h); ctx.stroke(); }
    for (var j = 1; j * 40 * s < h; j++) { ctx.beginPath(); ctx.moveTo(a.x, a.y + j * 40 * s); ctx.lineTo(a.x + w, a.y + j * 40 * s); ctx.stroke(); }
    ctx.restore();

    // 벽
    roundRect(ctx, a.x, a.y, w, h, Math.min(8, w / 6, h / 6));
    ctx.lineWidth = sel ? 3.2 : 2.4;
    ctx.strokeStyle = sel ? "#e09024" : ISO.rgba(t.ink, 0.55);
    ctx.stroke();

    // 문·창문
    (r.openings || []).forEach(function (op) { drawOpeningPlan(r, op, P, s, t); });

    // 라벨
    var cx = a.x + w / 2, cy = a.y + h / 2;
    var fs = clamp(Math.min(w, h) * 0.17, 10, 17);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (w > 44 && h > 30) {
      ctx.font = (fs + 4) + "px " + FONT;
      ctx.fillStyle = ISO.rgba(t.ink, 0.75);
      ctx.fillText(t.icon, cx, cy - fs * 1.5);
      ctx.font = "700 " + fs + "px " + FONT;
      ctx.fillStyle = "#2f2a24";
      ctx.fillText(clampText(r.name, w - 8, ctx), cx, cy + (w > 90 && h > 70 ? 2 : 6));
      if (w > 92 && h > 66) {
        ctx.font = "600 " + Math.max(9.5, fs * 0.78) + "px " + FONT;
        ctx.fillStyle = "rgba(90,75,55,.72)";
        ctx.fillText(Math.round(r.w) + " × " + Math.round(r.h) + "cm", cx, cy + fs * 1.25);
        ctx.fillStyle = "rgba(120,100,75,.6)";
        ctx.font = Math.max(9, fs * 0.7) + "px " + FONT;
        ctx.fillText(m2(roomArea(r)).toFixed(1) + "㎡ · " + (m2(roomArea(r)) / PYEONG).toFixed(1) + "평", cx, cy + fs * 2.1);
      }
    } else if (w > 26 && h > 16) {
      ctx.font = "700 10px " + FONT; ctx.fillStyle = "#3a332a";
      ctx.fillText(clampText(r.name, w - 4, ctx), cx, cy);
    }
  }

  function clampText(txt, maxW, c) {
    if (c.measureText(txt).width <= maxW) return txt;
    var t = txt;
    while (t.length > 1 && c.measureText(t + "…").width > maxW) t = t.slice(0, -1);
    return t + "…";
  }

  function openingGeomPlan(r, op) {
    var len = (op.wall === "n" || op.wall === "s") ? r.w : r.h;
    var pos = clamp(op.pos, op.width / 2, len - op.width / 2);
    if (op.wall === "n") return { x: r.x + pos - op.width / 2, y: r.y, w: op.width, h: 0, vert: false };
    if (op.wall === "s") return { x: r.x + pos - op.width / 2, y: r.y + r.h, w: op.width, h: 0, vert: false };
    if (op.wall === "w") return { x: r.x, y: r.y + pos - op.width / 2, w: 0, h: op.width, vert: true };
    return { x: r.x + r.w, y: r.y + pos - op.width / 2, w: 0, h: op.width, vert: true };
  }

  function drawOpeningPlan(r, op, P, s, t) {
    var g = openingGeomPlan(r, op);
    ctx.save();
    ctx.lineWidth = 5;
    ctx.strokeStyle = op.kind === "window" ? "#7ec3e8" : (op.kind === "main" ? "#c98b3a" : "#fffdf8");
    var A, B;
    if (!g.vert) { A = P(g.x, g.y); B = P(g.x + g.w, g.y); }
    else { A = P(g.x, g.y); B = P(g.x, g.y + g.h); }
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    ctx.restore();
  }

  function drawEntrance(r, P, s) {
    var ops = (r.openings || []).filter(function (o) { return o.kind === "main" || o.kind === "door"; });
    if (!ops.length) return;
    var op = ops.filter(function (o) { return o.kind === "main"; })[0] || ops[0];
    var g = openingGeomPlan(r, op);
    var mid;
    if (!g.vert) mid = P(g.x + g.w / 2, g.y); else mid = P(g.x, g.y + g.h / 2);
    var dir = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[op.wall];
    var L = 34;
    var from = { x: mid.x + dir[0] * L, y: mid.y + dir[1] * L };
    ctx.save();
    ctx.strokeStyle = "#c98b3a"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(mid.x + dir[0] * 6, mid.y + dir[1] * 6); ctx.stroke();
    // 화살촉
    var ang = Math.atan2(mid.y - from.y, mid.x - from.x);
    ctx.beginPath();
    ctx.moveTo(mid.x + dir[0] * 4, mid.y + dir[1] * 4);
    ctx.lineTo(mid.x + dir[0] * 4 - Math.cos(ang - 0.5) * 9, mid.y + dir[1] * 4 - Math.sin(ang - 0.5) * 9);
    ctx.lineTo(mid.x + dir[0] * 4 - Math.cos(ang + 0.5) * 9, mid.y + dir[1] * 4 - Math.sin(ang + 0.5) * 9);
    ctx.closePath(); ctx.fillStyle = "#c98b3a"; ctx.fill();
    // 라벨
    var lx = from.x + dir[0] * 14, ly = from.y + dir[1] * 12;
    ctx.font = "700 11px " + FONT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    var label = "🚪 현관";
    var tw = ctx.measureText(label).width + 14;
    roundRect(ctx, lx - tw / 2, ly - 10, tw, 20, 10);
    ctx.fillStyle = "#fff6e6"; ctx.fill();
    ctx.strokeStyle = "rgba(201,139,58,.55)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = "#a5702c"; ctx.fillText(label, lx, ly);
    ctx.restore();
  }

  /* ───────── Level 2: 2.5D 쿼터뷰 방 ───────── */
  function drawRoom2D(room) {
    var pal = roomTypeOf(room);
    var zoom = ui.zoom;
    var cam = ISO.fitCam(room.w, room.h, WALL_H, VW, VH, 26, zoom, 0);
    cam.ox += ui.panX; cam.oy += ui.panY;
    cam2 = cam;

    // 배경
    var g = ctx.createRadialGradient(VW * 0.5, VH * 0.42, 40, VW * 0.5, VH * 0.5, Math.max(VW, VH) * 0.75);
    g.addColorStop(0, "#fdfaf4"); g.addColorStop(1, "#e9e1d4");
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);

    // 바닥 아래 그림자
    window.HOMEPLAN_GLOW = ui.glow;
    if (ui.glow) {
      var c00 = cam.p(0, 0, 0), c11 = cam.p(room.w, room.h, 0);
      var cx = (c00.x + c11.x) / 2, cy = (c00.y + c11.y) / 2;
      var rx = (room.w + room.h) * ISO.COS * cam.s * 0.48;
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.beginPath(); ctx.ellipse(cx, cy + 20 * cam.s, rx, rx * 0.42, 0, 0, Math.PI * 2);
      ctx.filter = "blur(6px)";
      ctx.fillStyle = "#5a462e"; ctx.fill();
      ctx.restore();
    }

    // 바닥 (다이오라마 단면 + 바닥재)
    ISO.drawPlatform(ctx, cam, room.w, room.h, pal);
    ISO.drawFloor(ctx, cam, room.w, room.h, pal, pal.floor);
    if (ui.grid) ISO.drawGrid(ctx, cam, room.w, room.h, 50);

    // 벽
    ISO.drawWalls(ctx, cam, room.w, room.h, WALL_H, pal, room.openings || [], {});

    // 벽걸이 아이템
    itemsIn(room.id).forEach(function (it) {
      var cat = catOf(it);
      if (!cat.wall) return;
      var wallLen = it.wall === "n" ? room.w : room.h;
      var pos = clamp(it.pos, cat.w / 2, wallLen - cat.w / 2);
      ISO.paintWallItem(ctx, cam, cat, {
        wall: it.wall === "w" ? "w" : "n", pos: pos, w: cat.w, ht: cat.ht,
        zBottom: cat.kind === "art" ? 130 : (cat.kind === "tvwall" ? 90 : 140),
        depth: cat.d
      });
      if (ui.sel && ui.sel.kind === "item" && ui.sel.id === it.id) {
        var f = wallFaceScreen(cam, it.wall, pos, cat);
        ctx.save();
        ctx.strokeStyle = "#e09024"; ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]);
        ctx.strokeRect(f.x - 5, f.y - 5, f.w + 10, f.h + 10);
        ctx.restore();
      }
    });

    // 바닥 아이템 — 뒤(작은 x+y)부터
    var floorItems = itemsIn(room.id).filter(function (it) { return !catOf(it).wall; })
      .sort(function (a, b) { var A = catOf(a), B = catOf(b); return (a.x + a.y + (A.w + A.d) / 2) - (b.x + b.y + (B.w + B.d) / 2); });

    floorItems.forEach(function (it) {
      if (ui.sel && ui.sel.id === it.id && !it.rug) {
        // 선택 표시
        var sc0 = sz(it);
        ctx.save();
        ctx.globalAlpha = 0.9;
        var pts = [[it.x, it.y, 0], [it.x + sc0.w, it.y, 0], [it.x + sc0.w, it.y + sc0.d, 0], [it.x, it.y + sc0.d, 0]];
        ctx.beginPath();
        pts.forEach(function (p, i) { var q = cam.p(p[0], p[1], 0); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); });
        ctx.closePath();
        ctx.strokeStyle = "#e09024"; ctx.lineWidth = 3; ctx.setLineDash([7, 5]); ctx.stroke();
        ctx.restore();
      }
      paintItem(cam, it);
    });

    // 배치 고스트
    if (ui.placing && ui.hover) drawGhost(room, cam);
    if (dragState && dragState.moved) drawDragHint(room, cam);

    drawRoomDims(room, cam);
    drawEntranceMark(room, cam);
    updateHud();
  }

  /* 숨겨진 벽(아래·오른쪽)의 현관문을 바닥 마커로 표시 */
  function drawEntranceMark(room, cam) {
    var op = null;
    (room.openings || []).forEach(function (o) { if (o.kind === "main") op = o; });
    if (!op || (op.wall !== "s" && op.wall !== "e")) return;
    var a, b, mid;
    if (op.wall === "s") {
      a = { x: op.pos - op.width / 2, y: room.h - 16 };
      b = { x: op.pos + op.width / 2, y: room.h - 16 };
    } else {
      a = { x: room.w - 16, y: op.pos - op.width / 2 };
      b = { x: room.w - 16, y: op.pos + op.width / 2 };
    }
    var p1 = cam.p(a.x, a.y, 0), p2 = cam.p(b.x, b.y, 0);
    ctx.save();
    ctx.strokeStyle = "rgba(201,139,58,.9)"; ctx.lineWidth = 3.5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    var mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
    ctx.font = "700 11px " + FONT; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    var label = "🚪 현관";
    var tw = ctx.measureText(label).width + 14;
    roundRect(ctx, mx - tw / 2, my - 12, tw, 22, 11);
    ctx.fillStyle = "#fff6e6"; ctx.fill();
    ctx.strokeStyle = "rgba(201,139,58,.55)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = "#a5702c"; ctx.fillText(label, mx, my - 1);
    ctx.restore();
  }

  function paintItem(cam, it, alpha) {
    var cat = catOf(it);
    var fn = ISO.PAINT[cat.kind] || ISO.PAINT.cabinet;
    var s2 = sz(it);
    var b = ISO.itemCtx(cam, it.x, it.y, s2.w, s2.d, it.rot || 0, cat.colors, ctx, cat);
    if (alpha != null) ctx.save(), ctx.globalAlpha = alpha;
    try { fn(b); } catch (e) { /* 그리기 실패는 무시하고 다음 아이템 */ }
    if (alpha != null) ctx.restore();
  }

  function wallFaceScreen(cam, wall, pos, cat) {
    var z0 = cat.kind === "art" ? 130 : (cat.kind === "tvwall" ? 90 : 140);
    var pts = wall === "n"
      ? [cam.p(pos, 3, z0), cam.p(pos + cat.w, 3, z0), cam.p(pos + cat.w, 3, z0 + cat.ht), cam.p(pos, 3, z0 + cat.ht)]
      : [cam.p(3, pos, z0), cam.p(3, pos + cat.w, z0), cam.p(3, pos + cat.w, z0 + cat.ht), cam.p(3, pos, z0 + cat.ht)];
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
    return { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys), w: Math.max.apply(null, xs) - Math.min.apply(null, xs), h: Math.max.apply(null, ys) - Math.min.apply(null, ys) };
  }

  function drawRoomDims(room, cam) {
    var corners = [cam.p(0, 0, 0), cam.p(room.w, 0, 0), cam.p(room.w, room.h, 0), cam.p(0, room.h, 0)];
    var maxY = Math.max.apply(null, corners.map(function (p) { return p.y; }));
    var minX = Math.min.apply(null, corners.map(function (p) { return p.x; }));
    var maxX = Math.max.apply(null, corners.map(function (p) { return p.x; }));
    var y = Math.min(maxY + 22, VH - 26);
    var x = clamp((minX + maxX) / 2, 90, VW - 90);
    var text = Math.round(room.w) + " × " + Math.round(room.h) + "cm · " + m2(room.w * room.h).toFixed(1) + "㎡ · " + (m2(room.w * room.h) / PYEONG).toFixed(1) + "평";
    ctx.save();
    ctx.font = "700 12px " + FONT;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    var w = ctx.measureText(text).width + 20;
    roundRect(ctx, x - w / 2, y - 12, w, 24, 12);
    ctx.fillStyle = "rgba(255,255,255,.94)"; ctx.fill();
    ctx.strokeStyle = "rgba(150,125,90,.35)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = "#6b5942"; ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  /* 화면 → 방 좌표 (바닥 z=0) */
  function screenToRoom(cam, sx, sy) {
    var A = (sx - cam.ox) / (ISO.COS * cam.s);
    var B = (sy - cam.oy) / (ISO.SIN * cam.s);
    return { x: (A + B) / 2, y: (B - A) / 2 };
  }

  function itemScreenBox(cam, it) {
    var cat = catOf(it);
    if (cat.wall) {
      var wallLen = it.wall === "n" ? roomById(it.room).w : roomById(it.room).h;
      return wallFaceScreen(cam, it.wall, clamp(it.pos, cat.w / 2, wallLen - cat.w / 2), cat);
    }
    var s2 = sz(it);
    var pts = [];
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(function (k) {
      pts.push(cam.p(it.x + k[0] * s2.w, it.y + k[1] * s2.d, 0));
      pts.push(cam.p(it.x + k[0] * s2.w, it.y + k[1] * s2.d, cat.ht));
    });
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; });
    return { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys), w: Math.max.apply(null, xs) - Math.min.apply(null, xs), h: Math.max.apply(null, ys) - Math.min.apply(null, ys) };
  }

  function hitTest(cam, sx, sy) {
    var room = roomById(S.roomId);
    var best = null, bestD = -1e9;
    itemsIn(room.id).forEach(function (it) {
      var box = itemScreenBox(cam, it);
      var pad = 3;
      if (sx >= box.x - pad && sx <= box.x + box.w + pad && sy >= box.y - pad && sy <= box.y + box.h + pad) {
        var cat = catOf(it);
        var d = cat.wall ? 1e5 : (it.x + it.y + (it.w + it.d) / 2);
        if (d > bestD) { bestD = d; best = it; }
      }
    });
    return best;
  }

  function drawGhost(room, cam) {
    var cat = placingCat();
    if (!cat) return;
    var pt = ui.hover;
    if (cat.wall) {
      var wall = nearestWall(room, pt.x, pt.y);
      if (wall !== "n" && wall !== "w") wall = "w";
      var len = wall === "n" ? room.w : room.h;
      var pos = clamp(snap((wall === "n" ? pt.x : pt.y)), cat.w / 2, Math.max(cat.w / 2, len - cat.w / 2));
      var okW = canPlaceWall(room, wall, pos, cat.w, null);
      ISO.paintWallItem(ctx, cam, cat, { wall: wall, pos: pos, w: cat.w, ht: cat.ht, zBottom: cat.kind === "art" ? 130 : (cat.kind === "tvwall" ? 90 : 140), depth: cat.d });
      var bx = wallFaceScreen(cam, wall, pos, cat);
      ctx.save();
      ctx.strokeStyle = okW ? "#3aa76d" : "#d94848"; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.strokeRect(bx.x - 3, bx.y - 3, bx.w + 6, bx.h + 6);
      ctx.restore();
      return;
    }
    var f = footprint(cat, ui.placing.rot);
    var x = clamp(snap(pt.x - f.w / 2), 0, Math.max(0, room.w - f.w));
    var y = clamp(snap(pt.y - f.d / 2), 0, Math.max(0, room.h - f.d));
    var test = { x: x, y: y, w: f.w, d: f.d, rug: cat.rug, id: "__ghost" };
    var ok = canPlace(room, test, null);
    var it = { x: x, y: y, w: f.w, d: f.d, rot: ui.placing.rot, cat: cat.id };
    var b = ISO.itemCtx(cam, x, y, f.w, f.d, ui.placing.rot, cat.colors, ctx, cat);
    ctx.save();
    ctx.globalAlpha = 0.62;
    try { (ISO.PAINT[cat.kind] || ISO.PAINT.cabinet)(b); } catch (e) {}
    ctx.restore();
    var pts = [[x, y, 0], [x + f.w, y, 0], [x + f.w, y + f.d, 0], [x, y + f.d, 0]];
    ctx.beginPath();
    pts.forEach(function (p, i) { var q = cam.p(p[0], p[1], 0); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); });
    ctx.closePath();
    ctx.strokeStyle = ok ? "#3aa76d" : "#d94848"; ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]);
    if (!ok) { ctx.fillStyle = "rgba(217,72,72,.10)"; ctx.fill(); }
  }

  function drawDragHint(room, cam) {
    var it = S.items.filter(function (x) { return x.id === dragState.id; })[0];
    if (!it || catOf(it).wall) return;
    var s2 = sz(it);
    var ok = canPlace(room, { x: it.x, y: it.y, w: s2.w, d: s2.d, rug: catOf(it).rug, id: it.id }, it.id);
    var pts = [[it.x, it.y, 0], [it.x + s2.w, it.y, 0], [it.x + s2.w, it.y + s2.d, 0], [it.x, it.y + s2.d, 0]];
    ctx.beginPath();
    pts.forEach(function (p, i) { var q = cam.p(p[0], p[1], 0); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); });
    ctx.closePath();
    ctx.strokeStyle = ok ? "#3aa76d" : "#d94848"; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
  }

  /* ───────── HUD ───────── */
  function updateHud() {
    var chip = $("#hdrChip"), back = $("#backBtn"), card = $("#hudCard");
    if (S.level === 2) {
      var r = roomById(S.roomId), t = roomTypeOf(r);
      back.hidden = false;
      $("#hdrSub").textContent = "2.5D 쿼터뷰 · 방 꾸미기";
      chip.hidden = false;
      chip.innerHTML = "<b>" + esc(r.name) + "</b> · " + Math.round(r.w) + "×" + Math.round(r.h) + "cm";
      card.hidden = false;
      $("#hudIco").textContent = t.icon;
      $("#hudTitle").textContent = r.name;
      $("#hudSub").textContent = Math.round(r.w) + "×" + Math.round(r.h) + "cm · " + m2(roomArea(r)).toFixed(1) + "㎡ · " + (m2(roomArea(r)) / PYEONG).toFixed(1) + "평";
    } else {
      back.hidden = true;
      $("#hdrSub").textContent = "전체 도면 · 방 " + S.rooms.length + "개";
      chip.hidden = true;
      card.hidden = false;
      $("#hudIco").textContent = "🏠";
      $("#hudTitle").textContent = "우리 집 " + Math.round(S.bounds.w / 100) + " × " + Math.round(S.bounds.h / 100) + "m";
      var total = S.rooms.reduce(function (a, r) { return a + roomArea(r); }, 0);
      $("#hudSub").textContent = "방 " + S.rooms.length + "개 · " + m2(total).toFixed(1) + "㎡ · " + (m2(total) / PYEONG).toFixed(1) + "평 — 방을 눌러 들어가세요";
    }
    positionSelTools();
  }

  /* ───────── 선택 도구 위치 ───────── */
  function positionSelTools() {
    var el = $("#selTools");
    if (!(ui.sel && ui.sel.kind === "item") || !cam2) { el.hidden = true; return; }
    var it = S.items.filter(function (x) { return x.id === ui.sel.id; })[0];
    if (!it) { el.hidden = true; return; }
    var box = itemScreenBox(cam2, it);
    el.hidden = false;
    var st = $("#stage").getBoundingClientRect();
    var x = clamp(box.x + box.w / 2 - 63, 8, st.width - 130);
    var y = clamp(box.y - 46, 52, st.height - 60);
    el.style.left = x + "px"; el.style.top = y + "px";
  }

  /* ───────── 독(하단 패널) ───────── */
  function layoutDock() {
    var catBar = $("#catBar"), strip = $("#strip"), actions = $("#dockActions");
    if (S.level === 2) {
      var r = roomById(S.roomId);
      $("#dockTitle").textContent = "가구 · 소품";
      $("#dockSub").textContent = r.name + "에 놓을 가구를 고르세요";
      catBar.hidden = false;
      actions.innerHTML = '<button class="mini-btn" id="shopAllBtn">🛍️ 이 방 구매 목록</button>';
      $("#shopAllBtn").onclick = function () { openShop(S.roomId); };
      renderCatBar();
      renderItemStrip();
    } else {
      $("#dockTitle").textContent = "방 고르기";
      $("#dockSub").textContent = "방을 누르면 2.5D 쿼터뷰로 들어갑니다";
      catBar.hidden = true;
      var selRoom = (ui.sel && ui.sel.kind === "room") ? roomById(ui.sel.id) : null;
      actions.innerHTML =
        (selRoom ? '<button class="mini-btn primary" id="enterSelBtn">🔍 ' + esc(selRoom.name) + ' 들어가기</button>' : "") +
        '<button class="mini-btn" id="addRoomBtn">➕ 방 추가</button>' +
        '<button class="mini-btn" id="shopAllBtn">🛍️ 구매 목록</button>';
      if (selRoom) $("#enterSelBtn").onclick = function () { enterRoom(selRoom.id); };
      $("#addRoomBtn").onclick = addRoomMenu;
      $("#shopAllBtn").onclick = function () { openShop(null); };
      renderRoomStrip();
    }
    $("#cancelPlaceBtn").hidden = !ui.placing;
    $("#dockFoot").hidden = !ui.placing;
    if (ui.placing) $("#dockFootText").textContent = (placingCat() ? placingCat().name : "") + " — 방의 원하는 곳을 탭하세요";
  }

  function renderRoomStrip() {
    var strip = $("#strip");
    var html = "";
    S.rooms.forEach(function (r) {
      var t = roomTypeOf(r);
      var cnt = itemsIn(r.id).length;
      html += '<button class="room-card' + (ui.sel && ui.sel.id === r.id ? " on" : "") + '" data-room="' + r.id + '">' +
        '<span class="rc-ico" style="background:' + t.floorA + ';border-color:' + ISO.rgba(t.ink, .25) + '">' + t.icon + '</span>' +
        '<span class="rc-nm">' + esc(r.name) + '</span>' +
        '<span class="rc-dm">' + Math.round(r.w) + '×' + Math.round(r.h) + '</span>' +
        (cnt ? '<span class="rc-ct">가구 ' + cnt + '</span>' : '') +
        '</button>';
    });
    html += '<button class="room-card add" id="addRoomCard"><span class="rc-ico">➕</span><span class="rc-nm">방 추가</span></button>';
    strip.innerHTML = html;
    $$("[data-room]", strip).forEach(function (el) {
      el.onclick = function () {
        var id = el.getAttribute("data-room");
        if (ui.sel && ui.sel.id === id) { enterRoom(id); return; }
        ui.sel = { kind: "room", id: id };
        render(); layoutDock();
      };
    });
    $("#addRoomCard").onclick = addRoomMenu;
  }

  function renderCatBar() {
    $("#catBar").innerHTML = CAT_GROUPS.map(function (g) {
      return '<button class="cat-chip' + (ui.cat === g.id ? " on" : "") + '" data-cat="' + g.id + '">' + g.name + '</button>';
    }).join("");
    $$("[data-cat]", $("#catBar")).forEach(function (el) {
      el.onclick = function () { ui.cat = el.getAttribute("data-cat"); renderCatBar(); renderItemStrip(); };
    });
  }

  var CAT_GROUPS = [
    { id: "all", name: "전체" },
    { id: "sofa", name: "소파", groups: ["sofa"] },
    { id: "bed", name: "침대·수납", groups: ["bed", "nightstand", "wardrobe", "dresser"] },
    { id: "table", name: "테이블", groups: ["table", "dining", "desk", "chair"] },
    { id: "kitchen", name: "주방", groups: ["fridge", "island", "washer"] },
    { id: "decor", name: "조명·소품", groups: ["plant", "lamp", "rug"] },
    { id: "media", name: "TV·책장", groups: ["tv", "shelf"] },
    { id: "wall", name: "벽걸이", wall: true }
  ];
  function inCat(c, id) {
    if (id === "all") return true;
    var g = null;
    CAT_GROUPS.forEach(function (x) { if (x.id === id) g = x; });
    if (!g) return true;
    if (g.wall) return !!c.wall;
    if (c.wall) return false;
    return g.groups.indexOf(c.group) >= 0;
  }

  function renderItemStrip() {
    var list = LIST.filter(function (c) { return inCat(c, ui.cat); });
    var html = list.map(function (c) {
      return '<button class="item-card" data-cat="' + c.id + '">' +
        '<canvas class="mini" width="96" height="80"></canvas>' +
        '<span class="ic-nm">' + esc(c.name.replace(/\s*\d+$/, "")) + '</span>' +
        '<span class="ic-ht">' + c.w + '×' + c.d + '</span>' +
        '</button>';
    }).join("");
    $("#strip").innerHTML = html;
    $$(".item-card", $("#strip")).forEach(function (el) {
      var id = el.getAttribute("data-cat");
      var c = CAT[id];
      var mc = el.querySelector("canvas");
      drawMini(mc, c, 0);
      el.onclick = function () {
        startPlacing(id);
      };
    });
  }

  /* 미니 미리보기 */
  function drawMini(canvas, cat, rot) {
    var c2 = canvas.getContext("2d");
    var w = canvas.width, h = canvas.height;
    c2.setTransform(1, 0, 0, 1, 0, 0);
    c2.clearRect(0, 0, w, h);
    var fw = cat.w, fd = cat.d, ht = cat.ht;
    var cam;
    if (cat.wall) {
      // 벽면 위 입체 뷰
      var bw = (fw * ISO.COS) + 12, bh = ht + fw * ISO.SIN + 12;
      var s = Math.min((w - 10) / bw, (h - 10) / bh) * 0.92;
      cam = ISO.makeCam(s, w / 2 - (fw / 2 - 3) * ISO.COS * s, h - 8 - (fw * ISO.SIN) * s * 0.5);
      try { ISO.paintWallItem(c2, cam, cat, { wall: "n", pos: 0, w: fw, ht: ht, zBottom: 0, depth: cat.d }); } catch (e) {}
      return;
    }
    var bw2 = (fw + fd) * ISO.COS, bh2 = (fw + fd) * ISO.SIN + ht;
    var sc = Math.min((w - 12) / bw2, (h - 12) / bh2) * 0.94;
    var ox = w / 2 - (fw - fd) * ISO.COS * sc / 2;
    var oy = h / 2 + ((fw + fd) * ISO.SIN - ht) * sc / 2 - 2;
    cam = ISO.makeCam(sc, ox, oy);
    var b = ISO.itemCtx(cam, 0, 0, fw, fd, rot, cat.colors, c2, cat);
    try { (ISO.PAINT[cat.kind] || ISO.PAINT.cabinet)(b); } catch (e) {}
  }

  /* ───────── 방 추가 / 입장 ───────── */
  function addRoomMenu() {
    var types = D.ROOM_TYPES;
    var menu = document.createElement("div");
    menu.className = "pop";
    menu.innerHTML = types.map(function (t) { return '<button data-t="' + t.id + '"><span>' + t.icon + '</span>' + t.name + '</button>'; }).join("");
    document.body.appendChild(menu);
    var r = $("#addRoomBtn") ? $("#addRoomBtn").getBoundingClientRect() : { left: 20, top: 200, bottom: 240 };
    menu.style.left = Math.max(10, Math.min(window.innerWidth - 190, r.left - 20)) + "px";
    menu.style.top = Math.max(60, r.top - (menu.offsetHeight || 220) - 8) + "px";
    function close() { menu.remove(); document.removeEventListener("pointerdown", out, true); }
    function out(e) { if (!menu.contains(e.target)) close(); }
    setTimeout(function () { document.addEventListener("pointerdown", out, true); }, 0);
    $$("button", menu).forEach(function (el) {
      el.onclick = function () {
        var t = el.getAttribute("data-t");
        addRoom(t); close();
      };
    });
  }

  function freeSpot(w, h) {
    // 대지 안에서 겹치지 않는 자리를 찾습니다
    for (var y = 20; y + h <= S.bounds.h - 20; y += 20) {
      for (var x = 20; x + w <= S.bounds.w - 20; x += 20) {
        var box = { x: x, y: y, w: w, h: h };
        var hit = S.rooms.some(function (r) { return overlap(box, r); });
        if (!hit) return { x: x, y: y };
      }
    }
    // 자리가 없으면 도면을 늘려 아래에 붙입니다
    var maxY = 0, maxX = 0;
    S.rooms.forEach(function (r) { maxY = Math.max(maxY, r.y + r.h); maxX = Math.max(maxX, r.x + r.w); });
    var nx = 40, ny = maxY + 40;
    if (nx + w > S.bounds.w - 20) S.bounds.w = Math.ceil((nx + w + 40) / 100) * 100;
    if (ny + h > S.bounds.h - 20) S.bounds.h = Math.ceil((ny + h + 40) / 100) * 100;
    return { x: nx, y: ny };
  }

  function addRoom(typeId) {
    var t = roomType(typeId);
    var w = 340, h = 300;
    if (typeId === "bath") { w = 220; h = 200; }
    if (typeId === "entry") { w = 200; h = 140; }
    if (typeId === "balcony") { w = 260; h = 160; }
    if (typeId === "kitchen") { w = 320; h = 280; }
    var spot = freeSpot(w, h);
    pushUndo();
    var room = {
      id: uid("r"), type: typeId, name: nextRoomName(typeId), x: spot.x, y: spot.y, w: w, h: h,
      openings: typeId === "entry"
        ? [{ kind: "main", wall: "s", pos: w / 2, width: 100 }, { kind: "door", wall: "n", pos: w / 2, width: 90 }]
        : [{ kind: "door", wall: "s", pos: w / 2, width: 90 }]
    };
    S.rooms.push(room);
    ui.sel = { kind: "room", id: room.id };
    render(); persist(); layoutDock();
    toast(room.name + " 추가 — 크기는 방 설정에서 조절");
  }

  function enterRoom(id) {
    var r = roomById(id);
    if (!r) return;
    S.level = 2; S.roomId = id;
    ui.zoom = 1; ui.panX = 0; ui.panY = 0;
    ui.sel = null; ui.placing = null;
    render(); layoutDock(); persist();
  }
  function exitRoom() {
    if (S.level !== 2) return;
    S.level = 1; S.roomId = null;
    ui.zoom = 1; ui.panX = 0; ui.panY = 0; ui.sel = null; ui.placing = null;
    render(); layoutDock(); persist();
  }

  /* ───────── 배치 ───────── */
  function startPlacing(catId) {
    var cat = CAT[catId];
    if (!cat || S.level !== 2) return;
    ui.placing = { id: catId, rot: 0, cat: cat };
    ui.sel = null;
    ui.hover = { x: roomById(S.roomId).w / 2, y: roomById(S.roomId).h / 2 };
    layoutDock(); render();
    toast(cat.name + " — 방을 탭해서 놓으세요");
  }

  function placeCurrent(pt) {
    var room = roomById(S.roomId), cat = placingCat();
    if (!cat) { ui.placing = null; layoutDock(); return; }
    if (cat.wall) {
      var wall = nearestWall(room, pt.x, pt.y);
      if (wall !== "n" && wall !== "w") wall = (pt.y <= pt.x) ? "n" : "w";
      var len = wall === "n" ? room.w : room.h;
      var pos = clamp(snap(wall === "n" ? pt.x : pt.y), cat.w / 2, Math.max(cat.w / 2, len - cat.w / 2));
      var free = freeWallPos(room, wall, pos, cat.w);
      if (free == null) { toast("이 벽에는 자리가 없어요 — 다른 벽을 눌러 보세요"); return; }
      pos = free;
      pushUndo();
      var it = { id: uid("i"), cat: cat.id, room: room.id, wall: wall, pos: pos, x: 0, y: 0, rot: 0 };
      S.items.push(it);
      ui.placing = null; ui.sel = { kind: "item", id: it.id };
      render(); persist(); layoutDock();
      openItemSheet(it.id);
      return;
    }
    var f = footprint(cat, ui.placing.rot);
    var x = clamp(snap(pt.x - f.w / 2), 0, Math.max(0, room.w - f.w));
    var y = clamp(snap(pt.y - f.d / 2), 0, Math.max(0, room.h - f.d));
    if (!canPlace(room, { x: x, y: y, w: f.w, d: f.d, rug: cat.rug }, null)) {
      toast("여기엔 이미 가구가 있어요 — 다른 곳을 눌러 주세요");
      return;
    }
    pushUndo();
    var item = { id: uid("i"), cat: cat.id, room: room.id, x: x, y: y, w: f.w, d: f.d, rot: ui.placing.rot, wall: null, pos: 0 };
    S.items.push(item);
    ui.placing = null;
    ui.sel = { kind: "item", id: item.id };
    render(); persist(); layoutDock();
    openItemSheet(item.id);
  }

  function rotateItem(it) {
    var cat = catOf(it);
    if (cat.wall) { toast("벽걸이는 벽을 따라 옮겨 주세요"); return; }
    var nr = ((it.rot || 0) + 1) % 4;
    var f = footprint(cat, nr);
    var room = roomById(it.room);
    var cx = it.x + it.w / 2, cy = it.y + it.d / 2;
    var nx = clamp(snap(cx - f.w / 2), 0, Math.max(0, room.w - f.w));
    var ny = clamp(snap(cy - f.d / 2), 0, Math.max(0, room.h - f.d));
    if (!canPlace(room, { x: nx, y: ny, w: f.w, d: f.d, rug: cat.rug, id: it.id }, it.id)) {
      toast("돌릴 자리가 부족해요");
      return;
    }
    pushUndo();
    it.rot = nr; it.x = nx; it.y = ny; it.w = f.w; it.d = f.d;
    render(); persist();
  }

  function deleteItem(it) {
    pushUndo();
    S.items = S.items.filter(function (x) { return x.id !== it.id; });
    ui.sel = null;
    closeSheet("#itemSheet");
    render(); persist(); layoutDock();
    toast("삭제했어요 (실행취소 가능)");
  }

  /* ───────── 아이템 카드 ───────── */
  var sheetItemId = null;
  function openItemSheet(id) {
    var it = S.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    var cat = catOf(it);
    sheetItemId = id;
    $("#itemName").textContent = cat.name;
    $("#itemDims").textContent = cat.wall
      ? cat.w + " × " + cat.ht + "cm (벽걸이)"
      : (cat.w + " × " + cat.d + " × " + cat.ht + "cm");
    $("#itemPrice").textContent = won(cat.priceMin) + " ~ " + won(cat.priceMax);
    drawMini($("#itemMini"), cat, it.rot || 0);
    $("#itemStores").innerHTML = (CONFIG.shop.stores || []).map(function (st) {
      return '<a class="store" target="_blank" rel="noopener" style="--bc:' + st.color + '" href="' + shopUrl(st, cat) + '">' +
        esc(st.name) + '<span>상품 보기 →</span></a>';
    }).join("");
    openSheet("#itemSheet");
  }

  function shopUrl(store, cat) {
    var q = encodeURIComponent(cat.shopQuery || cat.name);
    var url = store.url.replace("{q}", q);
    var ids = (CONFIG.shop.affiliateIds || {})[store.id];
    if (ids) url += store.aff.replace("{id}", ids);
    return url;
  }

  function openSheet(sel) { $(sel).hidden = false; document.body.classList.add("sheet-open"); }
  function closeSheet(sel) {
    $(sel).hidden = true;
    if (!$$(".sheet:not([hidden])").length) document.body.classList.remove("sheet-open");
  }
  function closeAllSheets() { $$(".sheet, .modal").forEach(function (el) { el.hidden = true; }); document.body.classList.remove("sheet-open"); }

  /* ───────── 구매 목록 ───────── */
  function openShop(roomId) {
    var items = roomId ? itemsIn(roomId) : S.items;
    var title = roomId ? (roomById(roomId).name + " 가구 구매 목록") : "집 전체 가구 구매 목록";
    $("#shopTitle").textContent = "🛍️ " + title;
    var byCat = {};
    items.forEach(function (it) {
      var c = catOf(it);
      (byCat[c.id] = byCat[c.id] || { cat: c, n: 0 }).n++;
    });
    var rows = Object.keys(byCat).map(function (k) { return byCat[k]; });
    var lo = 0, hi = 0;
    rows.forEach(function (r) { lo += r.cat.priceMin * r.n; hi += r.cat.priceMax * r.n; });
    $("#shopTotal").innerHTML = rows.length
      ? '<div><b>총 ' + rows.length + '종 · ' + items.length + '개</b><span>예상 합계 ' + won(lo) + " ~ " + won(hi) + '</span></div>'
      : '<div><b>아직 배치한 가구가 없어요</b><span>방 안에서 가구를 놓아 보세요</span></div>';
    $("#shopList").innerHTML = rows.length ? rows.map(function (r) {
      var c = r.cat;
      return '<div class="shop-row">' +
        '<div class="sr-info"><b>' + esc(c.name) + (r.n > 1 ? ' <em>×' + r.n + '</em>' : '') + '</b>' +
        '<span>' + c.w + '×' + c.d + 'cm · ' + won(c.priceMin) + ' ~ ' + won(c.priceMax) + '</span></div>' +
        '<div class="sr-links">' + (CONFIG.shop.stores || []).map(function (st) {
          return '<a target="_blank" rel="noopener" style="--bc:' + st.color + '" href="' + shopUrl(st, c) + '">' + st.name + '</a>';
        }).join("") + '</div></div>';
    }).join("") : "";
    $("#shopModal").hidden = false;
  }

  /* ───────── 방 설정 ───────── */
  var sheetRoomId = null;
  function openRoomSheet(id) {
    var r = roomById(id);
    if (!r) return;
    sheetRoomId = id;
    $("#roomSheetName").textContent = r.name;
    $("#roomSheetDims").textContent = Math.round(r.w) + " × " + Math.round(r.h) + "cm · " + m2(roomArea(r)).toFixed(1) + "㎡";
    $("#roomW").textContent = Math.round(r.w);
    $("#roomH").textContent = Math.round(r.h);
    openSheet("#roomSheet");
  }

  function resizeRoom(axis, delta) {
    var r = roomById(sheetRoomId);
    if (!r) return;
    pushUndo();
    if (axis === "w") r.w = clamp(snap(r.w + delta), 120, S.bounds.w - r.x);
    else r.h = clamp(snap(r.h + delta), 120, S.bounds.h - r.y);
    // 방 안 가구가 밖으로 나가면 안쪽으로 밀기
    itemsIn(r.id).forEach(function (it) {
      if (catOf(it).wall) return;
      it.x = clamp(it.x, 0, Math.max(0, r.w - it.w));
      it.y = clamp(it.y, 0, Math.max(0, r.h - it.d));
    });
    openRoomSheet(r.id);
    render(); persist();
  }

  /* ───────── 포인터 ───────── */
  function canvasPt(e) {
    var b = cv.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  }

  function onPointerDown(e) {
    cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
    var p = canvasPt(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 2) {
      var arr = Array.from(pointers.values());
      pinchState = { d: Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y), zoom: ui.zoom };
      panState = null; dragState = null;
      return;
    }
    if (pointers.size > 2) return;

    if (S.level === 1) {
      panState = { x: p.x, y: p.y, px: ui.panX, py: ui.panY, moved: false };
      return;
    }

    // level 2
    if (ui.placing) {
      panState = { x: p.x, y: p.y, px: ui.panX, py: ui.panY, moved: false, placeTap: true };
      return;
    }
    var hit = hitTest(cam2, p.x, p.y);
    if (hit) {
      ui.sel = { kind: "item", id: hit.id };
      var cp = screenToRoom(cam2, p.x, p.y);
      dragState = { id: hit.id, dx: cp.x - hit.x, dy: cp.y - hit.y, x: p.x, y: p.y, moved: false };
      positionSelTools(); render();
      return;
    }
    panState = { x: p.x, y: p.y, px: ui.panX, py: ui.panY, moved: false, deselect: true };
  }

  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) {
      if (S.level === 2 && ui.placing) {
        var hp = canvasPt(e);
        var wp = screenToRoom(cam2, hp.x, hp.y);
        var room = roomById(S.roomId);
        if (wp.x > -60 && wp.y > -60 && wp.x < room.w + 60 && wp.y < room.h + 60) {
          ui.hover = wp; render();
        }
      }
      return;
    }
    var p = canvasPt(e);
    pointers.set(e.pointerId, p);

    if (pinchState && pointers.size === 2) {
      var arr = Array.from(pointers.values());
      var d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
      ui.zoom = clamp(pinchState.zoom * (d / pinchState.d), 0.4, 4);
      render();
      return;
    }

    if (dragState) {
      var cp = screenToRoom(cam2, p.x, p.y);
      var it = S.items.filter(function (x) { return x.id === dragState.id; })[0];
      if (it && !catOf(it).wall) {
        var room = roomById(it.room);
        var iw = sz(it);
        var nx = clamp(snap(cp.x - dragState.dx), 0, Math.max(0, room.w - iw.w));
        var ny = clamp(snap(cp.y - dragState.dy), 0, Math.max(0, room.h - iw.d));
        if (nx !== it.x || ny !== it.y) { it.x = nx; it.y = ny; dragState.moved = true; }
      } else if (it) {
        var room2 = roomById(it.room);
        var wall = nearestWall(room2, cp.x, cp.y);
        if (wall === "n" || wall === "w") {
          var cat = catOf(it);
          var len = wall === "n" ? room2.w : room2.h;
          it.wall = wall;
          it.pos = clamp(snap(wall === "n" ? cp.x : cp.y), cat.w / 2, Math.max(cat.w / 2, len - cat.w / 2));
          dragState.moved = true;
        }
      }
      render();
      return;
    }

    if (panState) {
      var dx = p.x - panState.x, dy = p.y - panState.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) panState.moved = true;
      if (panState.moved) { ui.panX = panState.px + dx; ui.panY = panState.py + dy; render(); }
    }
  }

  function onPointerUp(e) {
    var p = pointers.get(e.pointerId) || canvasPt(e);
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchState = null;

    if (S.level === 1) {
      if (panState && !panState.moved) handleLevel1Tap(p);
      panState = null;
      return;
    }

    if (dragState) {
      if (dragState.moved) { persist(); }
      dragState = null;
      return;
    }
    if (panState) {
      var wasPlace = panState.placeTap, wasDeselect = panState.deselect;
      var moved = panState.moved;
      panState = null;
      if (!moved) {
        if (wasPlace) {
          var wp = screenToRoom(cam2, p.x, p.y);
          placeCurrent(wp);
        } else if (wasDeselect) {
          ui.sel = null; render(); positionSelTools();
        }
      }
    }
  }

  function handleLevel1Tap(p) {
    var room = null;
    for (var i = S.rooms.length - 1; i >= 0; i--) {
      var r = S.rooms[i];
      var a = { x: cam1.ox + r.x * cam1.s, y: cam1.oy + r.y * cam1.s };
      if (p.x >= a.x && p.x <= a.x + r.w * cam1.s && p.y >= a.y && p.y <= a.y + r.h * cam1.s) { room = r; break; }
    }
    if (!room) { ui.sel = null; render(); layoutDock(); return; }
    var now = Date.now();
    if (lastTap.id === room.id && now - lastTap.t < 380) { enterRoom(room.id); lastTap = { t: 0, id: null }; return; }
    lastTap = { t: now, id: room.id };
    if (ui.sel && ui.sel.id === room.id) openRoomSheet(room.id);
    else { ui.sel = { kind: "room", id: room.id }; render(); layoutDock(); }
  }

  /* ───────── UI 연결 ───────── */
  function toast(msg) {
    var el = $("#toast");
    el.textContent = msg; el.classList.add("on");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove("on"); }, 2100);
  }

  function bind() {
    cv.addEventListener("pointerdown", onPointerDown);
    cv.addEventListener("pointermove", onPointerMove);
    cv.addEventListener("pointerup", onPointerUp);
    cv.addEventListener("pointercancel", function (e) { pointers.delete(e.pointerId); });
    cv.addEventListener("pointerleave", function (e) { if (!pointers.has(e.pointerId)) return; });
    cv.addEventListener("wheel", function (e) {
      e.preventDefault();
      ui.zoom = clamp(ui.zoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.4, 5);
      render();
    }, { passive: false });

    $("#backBtn").onclick = exitRoom;
    $("#undoBtn").onclick = undo;
    $("#redoBtn").onclick = redo;
    $("#zoomInBtn").onclick = function () { ui.zoom = clamp(ui.zoom * 1.18, 0.4, 5); render(); };
    $("#zoomOutBtn").onclick = function () { ui.zoom = clamp(ui.zoom / 1.18, 0.4, 5); render(); };
    $("#zoomFitBtn").onclick = function () { ui.zoom = 1; ui.panX = 0; ui.panY = 0; render(); };

    $("#moreBtn").onclick = function (e) {
      e.stopPropagation();
      var m = $("#moreMenu");
      m.hidden = !m.hidden;
    };
    document.addEventListener("pointerdown", function (e) {
      var m = $("#moreMenu");
      if (!m.hidden && !m.contains(e.target) && e.target !== $("#moreBtn")) m.hidden = true;
    });

    $("#resetBtn").onclick = function () { $("#resetModal").hidden = false; };
    $("#resetBlankBtn").onclick = function () {
      pushUndo();
      S.rooms = []; S.items = []; S.level = 1; S.roomId = null; ui.sel = null; ui.zoom = 1; ui.panX = 0; ui.panY = 0;
      $("#resetModal").hidden = true;
      render(); persist(); layoutDock();
      toast("빈 도면 — 방 추가로 시작하세요");
    };
    $("#resetSampleBtn").onclick = function () {
      $("#resetModal").hidden = true;
      loadPreset("apt84");
      toast("기본 샘플을 불러왔어요");
    };
    $("#presetBtn").onclick = function () {
      $("#moreMenu").hidden = true;
      var grid = $("#presetGrid");
      grid.innerHTML = D.PRESET_ORDER.map(function (k) {
        var p = D.STARTER_PRESETS[k];
        return '<button class="preset-card" data-p="' + k + '">' +
          '<span class="pc-emoji">' + p.emoji + '</span>' +
          '<span class="pc-nm">' + esc(p.name) + '</span>' +
          '<span class="pc-bd">' + esc(p.badge) + '</span>' +
          '<span class="pc-ds">' + esc(p.desc) + '</span></button>';
      }).join("");
      $$("[data-p]", grid).forEach(function (el) {
        el.onclick = function () {
          $("#presetModal").hidden = true;
          loadPreset(el.getAttribute("data-p"));
          toast("프리셋을 불러왔어요");
        };
      });
      $("#presetModal").hidden = false;
    };
    $("#helpBtn").onclick = function () { $("#moreMenu").hidden = true; $("#helpModal").hidden = false; };

    $("#saveBtn").onclick = function () {
      $("#moreMenu").hidden = true;
      try { localStorage.setItem(SAVED_KEY, serialize()); toast("저장했어요"); } catch (e) { toast("저장 실패"); }
    };
    $("#loadBtn").onclick = function () {
      $("#moreMenu").hidden = true;
      try {
        var raw = localStorage.getItem(SAVED_KEY);
        if (!raw) { toast("저장된 도면이 없어요"); return; }
        pushUndo();
        var d = JSON.parse(raw);
        S.bounds = d.bounds; S.rooms = d.rooms; S.items = d.items; S.level = 1; S.roomId = null;
        ui.sel = null; render(); persist(); layoutDock(); toast("불러왔어요");
      } catch (e) { toast("불러오기 실패"); }
    };
    $("#exportJsonBtn").onclick = function () {
      $("#moreMenu").hidden = true;
      var blob = new Blob([serialize()], { type: "application/json" });
      downloadURL(URL.createObjectURL(blob), "homeplan-" + ymd() + ".json");
    };
    $("#importJsonBtn").onclick = function () { $("#moreMenu").hidden = true; $("#importInput").click(); };
    $("#importInput").onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var d = JSON.parse(rd.result);
          if (!d.rooms || !d.items) throw 0;
          pushUndo();
          S.bounds = d.bounds || S.bounds; S.rooms = d.rooms; S.items = d.items; S.level = 1; S.roomId = null;
          ui.sel = null; render(); persist(); layoutDock(); toast("가져왔어요");
        } catch (err) { toast("도면 파일이 아니에요"); }
      };
      rd.readAsText(f);
      e.target.value = "";
    };
    $("#exportPngBtn").onclick = function () {
      $("#moreMenu").hidden = true;
      cv.toBlob(function (blob) {
        if (blob) downloadURL(URL.createObjectURL(blob), "homeplan-" + ymd() + ".png");
      }, "image/png");
    };
    $("#gridChk").onchange = function (e) { ui.grid = e.target.checked; render(); };
    $("#glowChk").onchange = function (e) { ui.glow = e.target.checked; render(); };

    // 선택 도구
    $$("#selTools button").forEach(function (btn) {
      btn.onclick = function (ev) {
        ev.stopPropagation();
        var it = S.items.filter(function (x) { return x.id === (ui.sel && ui.sel.id); })[0];
        if (!it) return;
        var act = btn.getAttribute("data-act");
        if (act === "rotate") rotateItem(it);
        if (act === "delete") deleteItem(it);
        if (act === "shop") openItemSheet(it.id);
      };
    });

    // 시트 버튼
    $("#itemRotate").onclick = function () { var it = S.items.filter(function (x) { return x.id === sheetItemId; })[0]; if (it) { rotateItem(it); openItemSheet(it.id); } };
    $("#itemDelete").onclick = function () { var it = S.items.filter(function (x) { return x.id === sheetItemId; })[0]; if (it) deleteItem(it); };
    $("#itemToList").onclick = function () { closeSheet("#itemSheet"); openShop(S.roomId); };

    // room sheet
    $$("[data-size]").forEach(function (btn) {
      btn.onclick = function () {
        var k = btn.getAttribute("data-size");
        var step = 20;
        if (k === "+w") resizeRoom("w", step);
        if (k === "-w") resizeRoom("w", -step);
        if (k === "+h") resizeRoom("h", step);
        if (k === "-h") resizeRoom("h", -step);
      };
    });
    $("#addDoorBtn").onclick = function () { addOpening("door"); };
    $("#addWinBtn").onclick = function () { addOpening("window"); };
    $("#enterRoomFromSheet").onclick = function () { var id = sheetRoomId; closeSheet("#roomSheet"); enterRoom(id); };
    $("#deleteRoomBtn").onclick = function () {
      var r = roomById(sheetRoomId);
      if (!r) return;
      pushUndo();
      S.rooms = S.rooms.filter(function (x) { return x.id !== r.id; });
      S.items = S.items.filter(function (x) { return x.room !== r.id; });
      ui.sel = null; closeSheet("#roomSheet");
      render(); persist(); layoutDock();
      toast("방을 삭제했어요");
    };

    $("#cancelPlaceBtn").onclick = function () { ui.placing = null; layoutDock(); render(); };
    $("#dockToggle").onclick = function () {
      var dk = $("#dock");
      dk.classList.toggle("mini");
      setTimeout(resize, 60);
    };

    // 닫기 (시트 · 모달)
    document.addEventListener("click", function (e) {
      var t = e.target.closest("[data-close]");
      if (!t) return;
      var parent = t.closest(".sheet, .modal");
      if (parent) parent.hidden = true;
      if (!$$(".sheet:not([hidden])").length) document.body.classList.remove("sheet-open");
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if ($$(".sheet:not([hidden]), .modal:not([hidden])").length) { closeAllSheets(); return; }
        if (ui.placing) { ui.placing = null; layoutDock(); render(); return; }
        if (S.level === 2) exitRoom();
        return;
      }
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      if (/INPUT|TEXTAREA/.test(tag)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); return; }
      if (e.key.toLowerCase() === "r") { var it = S.items.filter(function (x) { return x.id === (ui.sel && ui.sel.id); })[0]; if (it) rotateItem(it); }
      if (e.key === "Delete" || e.key === "Backspace") { var it2 = S.items.filter(function (x) { return x.id === (ui.sel && ui.sel.id); })[0]; if (it2) deleteItem(it2); }
    });

    window.addEventListener("resize", resize);
    window.addEventListener("orientationchange", function () { setTimeout(resize, 200); });
  }

  function addOpening(kind) {
    var r = roomById(sheetRoomId);
    if (!r) return;
    pushUndo();
    r.openings = r.openings || [];
    var wall = "n";
    var len = wall === "n" ? r.w : r.h;
    var width = kind === "door" ? 90 : 140;
    r.openings.push({ kind: kind, wall: wall, pos: len / 2, width: width });
    render(); persist();
    openRoomSheet(r.id);
    toast(kind === "door" ? "문을 추가했어요 (위쪽 벽)" : "창문을 추가했어요 (위쪽 벽)");
  }

  function ymd() {
    var d = new Date(), p = function (n) { return n < 10 ? "0" + n : n; };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  }
  function downloadURL(url, name) {
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
  }

  /* ───────── 시작 ───────── */
  function boot() {
    cv = $("#cv"); ctx = cv.getContext("2d");
    var loaded = false;
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var d = JSON.parse(raw);
        if (d && d.rooms && d.items && d.rooms.length) {
          S.bounds = d.bounds || S.bounds; S.rooms = d.rooms; S.items = d.items;
          S.level = 1; S.roomId = null;
          loaded = true;
        }
      }
    } catch (e) {}
    if (!loaded) {
      var p = D.STARTER_PRESETS.apt84;
      var st = fromPreset(p);
      S.bounds = st.bounds; S.rooms = st.rooms; S.items = st.items;
    }
    bind();
    resize();
    layoutDock();
    syncUndoBtns();
    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      window.addEventListener("load", function () { navigator.serviceWorker.register("./sw.js").catch(function () {}); });
    }
  }

  window.HOMEPLAN_DEBUG = function () { return { S: S, ui: ui, cam: S.level === 2 ? cam2 : cam1, VW: VW, VH: VH }; };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
