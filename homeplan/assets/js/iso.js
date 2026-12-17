/* HomePlan — 2.5D 아이소메트릭(쿼터뷰) 렌더 엔진
   방을 입체 벽 + 바닥 + 입체 가구로 그립니다. (단위 cm) */
(function () {
  "use strict";
  var COS = Math.sqrt(3) / 2;   // 30° 아이소메트릭
  var SIN = 0.5;

  /* ───────── 색 유틸 ───────── */
  function hexRgb(h) {
    h = String(h || "#888").replace("#", "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function c255(v) { return Math.max(0, Math.min(255, Math.round(v))); }
  function shade(hex, f) {
    var c = hexRgb(hex);
    return "rgb(" + c255(c.r * f) + "," + c255(c.g * f) + "," + c255(c.b * f) + ")";
  }
  function rgba(hex, a) {
    var c = hexRgb(hex);
    return "rgba(" + c.r + "," + c.g + "," + c.b + "," + a + ")";
  }
  function mix(a, b, t) {
    var A = hexRgb(a), B = hexRgb(b);
    return "rgb(" + c255(A.r + (B.r - A.r) * t) + "," + c255(A.g + (B.g - A.g) * t) + "," + c255(A.b + (B.b - A.b) * t) + ")";
  }

  /* ───────── 카메라 ───────── */
  function makeCam(scale, ox, oy) {
    return {
      s: scale, ox: ox, oy: oy,
      p: function (x, y, z) {
        return { x: ox + (x - y) * COS * scale, y: oy + ((x + y) * SIN - (z || 0)) * scale };
      }
    };
  }

  /* 방 전체(벽 포함)가 화면에 들어오도록 카메라를 맞춥니다 */
  function fitCam(W, D, H, vw, vh, pad, zoom, shiftY) {
    pad = pad == null ? 30 : pad;
    var isoW = (W + D) * COS;
    var isoH = (W + D) * SIN + H;
    var s = Math.min((vw - pad * 2) / isoW, (vh - pad * 2) / isoH) * (zoom || 1);
    var cxProj = (W - D) * COS / 2;
    var cyProj = ((W + D) * SIN - H) / 2;
    var ox = vw / 2 - cxProj * s;
    var oy = vh / 2 + (shiftY || 0) - cyProj * s;
    return makeCam(s, ox, oy);
  }

  /* ───────── 가구 로컬 좌표 → 화면 ───────── */
  function itemCtx(cam, ix, iy, W, D, r, colors, ctx, cfg) {
    var cx = ix + W / 2, cy = iy + D / 2;
    var a = ((r % 4) + 4) % 4 * Math.PI / 2;
    var ca = Math.cos(Math.round(a * 1e6) / 1e6), sa = Math.sin(Math.round(a * 1e6) / 1e6);
    var b = {
      cam: cam, ctx: ctx, cfg: cfg || {}, W: W, D: D, r: (r % 4 + 4) % 4, c: colors || {}, ca: ca, sa: sa,
      /* 로컬 (u,v,z) → 화면 */
      p: function (u, v, z) {
        var dx = u - W / 2, dy = v - D / 2;
        return cam.p(cx + dx * ca - dy * sa, cy + dx * sa + dy * ca, z || 0);
      },
      poly: function (pts, fill, stroke, lw) {
        var ctx = b.ctx;
        ctx.beginPath();
        for (var i = 0; i < pts.length; i++) {
          var q = b.p(pts[i][0], pts[i][1], pts[i][2]);
          if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
        }
        ctx.closePath();
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
      },
      line: function (p1, p2, color, lw, dash) {
        var ctx = b.ctx;
        var A = b.p(p1[0], p1[1], p1[2]), B = b.p(p2[0], p2[1], p2[2]);
        ctx.save();
        ctx.beginPath(); ctx.setLineDash(dash || []);
        ctx.strokeStyle = color; ctx.lineWidth = lw || 1;
        ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
        ctx.restore();
      },
      /* 벽면(로컬) 4면 중 카메라를 향하는 면의 법선 판정 */
      faceU: (ca + sa) > 0 ? "max" : "min",
      faceV: (ca - sa) > 0 ? "max" : "min",
      disc: function (u, v, z, rx, ry, fill, seg) {
        seg = seg || 22;
        var pts = [];
        for (var i = 0; i < seg; i++) {
          var t = i / seg * Math.PI * 2;
          pts.push([u + Math.cos(t) * rx, v + Math.sin(t) * ry, z]);
        }
        b.poly(pts, fill);
      },
      /* 세로 원(벽면에 붙은 동그라미) — 면 v=const */
      faceCircleV: function (u0, vFixed, z0, r, fill, stroke) {
        var pts = [], seg = 20;
        for (var i = 0; i < seg; i++) {
          var t = i / seg * Math.PI * 2;
          pts.push([u0 + Math.cos(t) * r, vFixed, z0 + Math.sin(t) * r]);
        }
        b.poly(pts, fill, stroke, 1);
      }
    };
    return b;
  }

  /* 입체 박스: 보이는 면만 그립니다 */
  function box(b, u, v, z, w, d, h, col, opt) {
    opt = opt || {};
    var top = opt.top || shade(col, 1.1);
    var su = opt.u || shade(col, 0.94);
    var sv = opt.v || shade(col, 0.78);
    var st = opt.line;
    // 위
    b.poly([[u, v, z + h], [u + w, v, z + h], [u + w, v + d, z + h], [u, v + d, z + h]], top, st, 1);
    // ±u 면
    if (b.faceU === "max") b.poly([[u + w, v, z], [u + w, v + d, z], [u + w, v + d, z + h], [u + w, v, z + h]], su, st, 1);
    else b.poly([[u, v, z], [u, v + d, z], [u, v + d, z + h], [u, v, z + h]], su, st, 1);
    // ±v 면
    if (b.faceV === "max") b.poly([[u, v + d, z], [u + w, v + d, z], [u + w, v + d, z + h], [u, v + d, z + h]], sv, st, 1);
    else b.poly([[u, v, z], [u + w, v, z], [u + w, v, z + h], [u, v, z + h]], sv, st, 1);
  }

  /* 윗면만 사선으로 보이는 얇은 판 */
  function slab(b, u, v, z, w, d, h, col, opt) { box(b, u, v, z, w, d, h, col, opt); }

  /* 위가 좁아지거나 넓어지는 통 (화분 · 스탠드 갓) */
  function taper(b, u, v, z, w, d, h, topScale, col, opt) {
    opt = opt || {};
    var tw = w * topScale, td = d * topScale;
    var du = (w - tw) / 2, dv = (d - td) / 2;
    var bot = [[u, v], [u + w, v], [u + w, v + d], [u, v + d]];
    var topq = [[u + du, v + dv], [u + du + tw, v + dv], [u + du + tw, v + dv + td], [u + du, v + dv + td]];
    // 실루엣(모든 점의 볼록 껍질) → 부드러운 그라데이션
    var pts = [];
    bot.forEach(function (q) { pts.push([q[0], q[1], z]); });
    topq.forEach(function (q) { pts.push([q[0], q[1], z + h]); });
    var hull = convexHull(pts.map(function (q) { var s = b.p(q[0], q[1], q[2]); return { x: s.x, y: s.y }; }));
    var ctx = b.ctx;
    var minY = Math.min.apply(null, hull.map(function (q) { return q.y; }));
    var maxY = Math.max.apply(null, hull.map(function (q) { return q.y; }));
    var g = ctx.createLinearGradient(0, minY, 0, maxY);
    g.addColorStop(0, opt.top || shade(col, 1.12));
    g.addColorStop(0.55, shade(col, 0.95));
    g.addColorStop(1, shade(col, 0.72));
    ctx.beginPath();
    hull.forEach(function (q, i) { i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); });
    ctx.closePath(); ctx.fillStyle = g; ctx.fill();
    if (opt.line) { ctx.strokeStyle = opt.line; ctx.lineWidth = 1; ctx.stroke(); }
    // 윗면
    b.poly(topq.map(function (q) { return [q[0], q[1], z + h]; }), opt.top || shade(col, 1.16));
    if (opt.inner) b.poly(topq.map(function (q) { return [q[0], q[1], z + h]; }), null, opt.inner, 1);
  }

  function convexHull(pts) {
    pts = pts.slice().sort(function (a, b) { return a.x - b.x || a.y - b.y; });
    if (pts.length < 3) return pts;
    var cross = function (o, a, b) { return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x); };
    var lo = [], up = [], i;
    for (i = 0; i < pts.length; i++) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], pts[i]) <= 0) lo.pop(); lo.push(pts[i]); }
    for (i = pts.length - 1; i >= 0; i--) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], pts[i]) <= 0) up.pop(); up.push(pts[i]); }
    up.pop(); lo.pop();
    return lo.concat(up);
  }

  /* 바닥 그림자 */
  function shadow(b, u, v, w, d, a) {
    var ctx = b.ctx, pad = 6;
    var pts = [];
    var corners = [[u - pad, v - pad], [u + w + pad, v - pad], [u + w + pad, v + d + pad], [u - pad, v + d + pad]];
    corners.forEach(function (q) { pts.push(b.p(q[0], q[1], 0)); });
    ctx.save();
    ctx.beginPath();
    pts.forEach(function (q, i) { i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); });
    ctx.closePath();
    ctx.fillStyle = "rgba(60,45,30," + (a || 0.13) + ")";
    ctx.fill();
    ctx.restore();
  }

  function roundRectOn(b, u, v, z, w, d, r, fill, stroke) {
    // 바닥에 놓인 둥근 사각 (러그 등)
    var pts = [], i, t, seg = 6;
    var cs = [[u + r, v + r, Math.PI, Math.PI * 1.5], [u + w - r, v + r, Math.PI * 1.5, Math.PI * 2],
              [u + w - r, v + d - r, 0, Math.PI * 0.5], [u + r, v + d - r, Math.PI * 0.5, Math.PI]];
    cs.forEach(function (c) {
      for (i = 0; i <= seg; i++) { t = c[2] + (c[3] - c[2]) * i / seg; pts.push([c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r, z]); }
    });
    b.poly(pts, fill, stroke, 1);
  }

  /* ───────────────────────── 가구 그리기 ───────────────────────── */
  var PAINT = {};

  PAINT.sofa = function (b) {
    var c = b.c, W = b.W, D = b.D, seats = b.cfg ? b.cfg.seats : 3;
    shadow(b, 0, 0, W, D, 0.14);
    // 다리
    box(b, 6, D - 12, 0, 7, 7, 9, c.leg);
    box(b, W - 13, D - 12, 0, 7, 7, 9, c.leg);
    // 좌판
    box(b, 0, 0, 9, W, D, 24, c.fabric2, { top: shade(c.seat, 1.02) });
    // 등받이
    box(b, 0, 0, 30, W, D * 0.30, 48, c.fabric, { top: shade(c.fabric, 1.16) });
    // 팔걸이
    box(b, 0, 0, 30, 12, D, 34, c.fabric, { top: shade(c.fabric, 1.18) });
    box(b, W - 12, 0, 30, 12, D, 34, c.fabric, { top: shade(c.fabric, 1.12) });
    // 좌석 쿠션
    var n = seats, gap = 4, innerW = W - 24 - gap * (n + 1);
    var cw = innerW / n, v0 = D * 0.32, vd = D - v0 - 6;
    for (var i = 0; i < n; i++) {
      var u = 12 + gap + i * (cw + gap);
      box(b, u, v0, 33, cw, vd, 15, c.seat, { top: shade(c.seat, 1.12), line: rgba("#000", 0.05) });
    }
    // 등 쿠션
    for (var j = 0; j < n; j++) {
      var u2 = 12 + gap + j * (cw + gap);
      box(b, u2 + 2, 6, 52, cw - 4, D * 0.2, 26, c.cushion, { top: shade(c.cushion, 1.1), line: rgba("#000", 0.04) });
    }
  };

  PAINT.lsofa = function (b) {
    var c = b.c, W = b.W, D = b.D;
    var mainD = 95;
    shadow(b, 0, 0, W, D, 0.13);
    // 긴 쪽(등받이 v=0)
    box(b, 0, 0, 9, W, mainD, 26, c.fabric2, { top: shade(c.seat, 1.0) });
    box(b, 0, 0, 32, W, 30, 46, c.fabric, { top: shade(c.fabric, 1.16) });
    box(b, 0, 0, 32, 12, mainD, 32, c.fabric, { top: shade(c.fabric, 1.2) });
    // 카오스(오른쪽 확장)
    box(b, W - 92, mainD, 9, 92, D - mainD, 26, c.fabric2, { top: shade(c.seat, 0.98) });
    var cw = (W - 24) / 3;
    for (var i = 0; i < 3; i++) box(b, 12 + i * cw + 2, 34, 35, cw - 6, mainD - 44, 14, c.seat, { top: shade(c.seat, 1.1) });
    box(b, W - 86, mainD + 4, 35, 78, D - mainD - 10, 14, c.seat, { top: shade(c.seat, 1.06) });
    for (var j = 0; j < 3; j++) box(b, 14 + j * cw, 8, 54, cw - 8, 22, 24, c.cushion, { top: shade(c.cushion, 1.08) });
  };

  PAINT.bed = function (b) {
    var c = b.c, W = b.W, D = b.D, pillows = W > 120 ? 2 : 1;
    shadow(b, 0, 0, W, D, 0.14);
    // 프레임
    box(b, 0, 0, 6, W, D, 22, c.frame, { top: shade(c.frame, 1.12) });
    box(b, 0, D - 6, 6, W, 6, 18, c.frame2);
    // 헤드보드
    box(b, 0, 0, 0, W, 10, 62, c.frame, { top: shade(c.frame, 1.16) });
    box(b, 3, 1, 58, W - 6, 8, 6, c.frame2, { top: shade(c.frame, 1.2) });
    // 매트리스
    box(b, 5, 10, 26, W - 10, D - 16, 18, c.sheet, { top: shade(c.sheet, 1.02) });
    // 이불
    box(b, 5, 10 + (D - 16) * 0.42, 44, W - 10, (D - 16) * 0.58, 14, c.duvet, { top: shade(c.duvet, 1.14) });
    box(b, 5, 10 + (D - 16) * 0.42, 44, W - 10, 12, 18, c.duvet2, { top: shade(c.duvet2, 1.1) });
    // 베개
    var pw = (W - 24) / pillows;
    for (var i = 0; i < pillows; i++) {
      box(b, 12 + i * pw, 14, 46, pw - 8, 34, 14, c.pillow, { top: "#ffffff", line: rgba("#000", 0.05) });
      b.line([12 + i * pw + 4, 30, 60], [12 + i * pw + pw - 12, 30, 60], rgba("#c9c2b8", 0.6), 1);
    }
  };

  PAINT.cabinet = function (b) {
    var c = b.c, W = b.W, D = b.D, H = b.cfg ? b.cfg.ht : 80;
    shadow(b, 0, 0, W, D, 0.12);
    box(b, 0, 0, 0, W, D, H - 5, c.face || c.wood, { top: shade(c.top || c.face, 1.02) });
    box(b, -1.5, -1.5, H - 5, W + 3, D + 3, 5, c.top || c.face, { top: shade(c.top || c.face, 1.08) });
    // 서랍 / 문 선
    var fv = b.faceV === "max" ? D : 0;
    if (H > 90) {
      b.line([W / 2, fv, 4], [W / 2, fv, H - 8], rgba("#000", 0.12), 1.2);
      b.disc(b.faceV === "max" ? W / 2 - 7 : W / 2 + 7, fv, H * 0.55, 2.2, 0.6, c.knob);
    } else {
      for (var k = 1; k < 3; k++) b.line([0, fv, H * k / 3], [W, fv, H * k / 3], rgba("#000", 0.1), 1.2);
      b.disc(W * 0.5 - 8, fv, H * 0.5, 2.4, 0.6, c.knob);
      b.disc(W * 0.5 + 8, fv, H * 0.5, 2.4, 0.6, c.knob);
    }
    if (c.mirror) {
      // 화장대 거울
      b.poly([[W * 0.2, 2, H], [W * 0.8, 2, H], [W * 0.8, 2, H + 75], [W * 0.2, 2, H + 75]], mix(c.mirror, "#ffffff", 0.35), rgba("#000", 0.15), 1.5);
      b.line([W * 0.26, 2.2, H + 60], [W * 0.44, 2.2, H + 8], "rgba(255,255,255,.55)", 3);
    }
  };

  PAINT.wardrobe = function (b) {
    var c = b.c, W = b.W, D = b.D, H = b.cfg ? b.cfg.ht : 210;
    shadow(b, 0, 0, W, D, 0.15);
    box(b, 0, 6, 0, W, D - 6, H - 6, c.face, { top: shade(c.top, 1.02), u: shade(c.wood2, 0.9) });
    box(b, -2, 4, H - 6, W + 4, D, 6, c.top, { top: shade(c.top, 1.05) });
    var fv = b.faceV === "max" ? D : 6;
    b.line([W / 2, fv, 6], [W / 2, fv, H - 8], rgba("#000", 0.16), 1.4);
    b.line([W * 0.5 - 6, fv, H * 0.52], [W * 0.5 - 6, fv, H * 0.66], c.knob, 2.4);
    b.line([W * 0.5 + 6, fv, H * 0.52], [W * 0.5 + 6, fv, H * 0.66], c.knob, 2.4);
    if (H > 190) {
      b.line([0, fv, H * 0.98], [W, fv, H * 0.98], rgba("#000", 0.06), 1);
    }
  };

  PAINT.table = function (b) {
    var c = b.c, W = b.W, D = b.D, H = b.cfg ? b.cfg.ht : 42;
    shadow(b, 0, 0, W, D, 0.12);
    var lw = 7;
    box(b, 4, 4, 0, lw, lw, H - 5, c.leg);
    box(b, W - 4 - lw, 4, 0, lw, lw, H - 5, c.leg);
    box(b, 4, D - 4 - lw, 0, lw, lw, H - 5, c.leg);
    box(b, W - 4 - lw, D - 4 - lw, 0, lw, lw, H - 5, c.leg);
    box(b, 0, 0, H - 5, W, D, 5, c.top, { top: shade(c.top, 1.06) });
  };

  PAINT.dining = function (b) {
    var c = b.c, W = b.W, D = b.D, seats = b.cfg ? b.cfg.seats : 4;
    shadow(b, 0, 0, W, D, 0.12);
    var chD = 30, chW = 44, tableV = chD, tableD = D - chD * 2;
    // 의자 (뒤 · 앞)
    function chair(u, v, backAtV) {
      box(b, u, v, 0, chW, chD - 6, 44, c.chair, { top: shade(c.chair, 1.06) });
      if (backAtV === "min") box(b, u, v, 44, chW, 6, 40, c.chair2, { top: shade(c.chair2, 1.1) });
      else box(b, u, v + chD - 12, 44, chW, 6, 40, c.chair2, { top: shade(c.chair2, 1.1) });
    }
    var cols = seats >= 6 ? 3 : 2;
    for (var i = 0; i < cols; i++) {
      var u = 6 + i * (W - 12) / cols + (W - 12) / cols / 2 - chW / 2;
      chair(u, 0, "min");
      chair(u, D - chD, "max");
    }
    // 상판
    box(b, 0, tableV, 68, W, tableD, 7, c.top, { top: shade(c.top, 1.08) });
    box(b, 10, tableV + 8, 60, W - 20, tableD - 16, 8, c.wood, { top: shade(c.wood, 1.0) });
    box(b, 8, tableV + 8, 0, 8, 8, 60, c.leg);
    box(b, W - 16, tableV + 8, 0, 8, 8, 60, c.leg);
    box(b, 8, tableV + tableD - 16, 0, 8, 8, 60, c.leg);
    box(b, W - 16, tableV + tableD - 16, 0, 8, 8, 60, c.leg);
  };

  PAINT.tvconsole = function (b) {
    var c = b.c, W = b.W, D = b.D, H = b.cfg ? b.cfg.ht : 55;
    shadow(b, 0, 0, W, D, 0.12);
    box(b, 0, 0, 0, W, D, H - 4, c.face, { top: shade(c.top, 1.02) });
    box(b, -2, -2, H - 4, W + 4, D + 4, 5, c.top, { top: shade(c.top, 1.06) });
    var fv = b.faceV === "max" ? D : 0;
    b.line([W / 2, fv, 3], [W / 2, fv, H - 6], rgba("#000", 0.12), 1.2);
    b.disc(W / 2 - 12, fv, H / 2, 2.4, 0.6, c.wood2);
    b.disc(W / 2 + 12, fv, H / 2, 2.4, 0.6, c.wood2);
    // TV
    var tvW = W * 0.62, tvH = tvW * 0.56;
    box(b, W / 2 - 22, D * 0.35, H + 1, 44, 14, 6, c.wood2, { top: shade(c.wood2, 1.1) });
    box(b, W / 2 - tvW / 2, 4, H + 6, tvW, 7, tvH, c.screen, { top: shade(c.screen, 1.3) });
    // 화면 그라데이션 (화면 좌표 기준)
    var A = b.p(W / 2 - tvW / 2, 3, H + 70), B = b.p(W / 2 + tvW / 2, 3, H + 10);
    var gg = b.ctx.createLinearGradient(A.x, A.y, B.x, B.y);
    gg.addColorStop(0, c.screen2); gg.addColorStop(0.45, c.screen); gg.addColorStop(1, mix(c.screen2, "#ffffff", 0.15));
    b.poly([[W / 2 - tvW / 2 + 4, 3.5, H + 10], [W / 2 + tvW / 2 - 4, 3.5, H + 10],
      [W / 2 + tvW / 2 - 4, 3.5, H + 6 + tvH - 4], [W / 2 - tvW / 2 + 4, 3.5, H + 6 + tvH - 4]], gg);
    b.line([W / 2 - tvW / 2 + 8, 3, H + 6 + tvH - 10], [W / 2 - tvW / 6, 3, H + 14], "rgba(255,255,255,.22)", 4);
  };

  PAINT.bookshelf = function (b) {
    var c = b.c, W = b.W, D = b.D, H = b.cfg ? b.cfg.ht : 180;
    shadow(b, 0, 0, W, D, 0.12);
    box(b, 0, 6, 0, W, D - 6, H, c.wood, { top: shade(c.top, 1.02) });
    var fv = b.faceV === "max" ? D : 6;
    var shelves = 4, sh = H / shelves;
    for (var i = 1; i < shelves; i++) b.line([2, fv, sh * i], [W - 2, fv, sh * i], shade(c.wood2, 0.9), 2);
    // 책
    for (var s = 0; s < shelves; s++) {
      var n = 5 + (s % 3), x = 4;
      for (var k = 0; k < n; k++) {
        var bw = 6 + (k * 3 % 7);
        if (x + bw > W - 6) break;
        var bh = sh * (0.55 + ((k * 7 + s * 5) % 5) / 12);
        b.poly([[x, fv, sh * s + 3], [x + bw - 1, fv, sh * s + 3], [x + bw - 1, fv, sh * s + 3 + bh], [x, fv, sh * s + 3 + bh]],
          c.book[(k + s) % c.book.length], rgba("#000", 0.06), 1);
        x += bw + 1.5;
      }
    }
  };

  PAINT.fridge = function (b) {
    var c = b.c, W = b.W, D = b.D, H = b.cfg ? b.cfg.ht : 180;
    shadow(b, 0, 0, W, D, 0.15);
    box(b, 0, 0, 0, W, D, H, c.body, { top: shade(c.face, 1.04), u: shade(c.body2, 0.96), v: shade(c.face, 0.9) });
    var fv = b.faceV === "max" ? D : 0;
    b.line([3, fv, H * 0.62], [W - 3, fv, H * 0.62], c.line, 2);
    b.line([3, fv, H * 0.62 - 2], [W - 3, fv, H * 0.62 - 2], "rgba(255,255,255,.5)", 1);
    b.line([W * 0.16, fv, H * 0.66], [W * 0.16, fv, H * 0.9], c.handle, 3);
    b.line([W * 0.16, fv, H * 0.3], [W * 0.16, fv, H * 0.56], c.handle, 3);
  };

  PAINT.island = function (b) {
    var c = b.c, W = b.W, D = b.D, H = b.cfg ? b.cfg.ht : 90;
    shadow(b, 0, 0, W, D, 0.12);
    box(b, 2, 4, 0, W - 4, D - 8, H - 6, c.body, { top: shade(c.top, 1.0) });
    box(b, 0, 0, H - 6, W, D, 6, c.top, { top: shade(c.top, 1.05) });
    var fv = b.faceV === "max" ? D : 0;
    for (var i = 1; i < 3; i++) b.line([W * i / 3, fv, 6], [W * i / 3, fv, H - 8], rgba("#000", 0.07), 1.4);
    // 우드 상판 라인
    b.line([6, 8, H - 6], [W - 6, 8, H - 6], shade(c.wood, 0.9), 1);
  };

  PAINT.washer = function (b) {
    var c = b.c, W = b.W, D = b.D, H = b.cfg ? b.cfg.ht : 85;
    shadow(b, 0, 0, W, D, 0.12);
    box(b, 0, 0, 0, W, D, H, c.body, { top: shade(c.face, 1.03), v: shade(c.face, 0.92) });
    var fv = b.faceV === "max" ? D : 0;
    var uc = W / 2, zc = H * 0.42, r = Math.min(W, H) * 0.32;
    b.faceCircleV(uc, fv, zc, r + 5, c.ring);
    b.faceCircleV(uc, fv, zc, r, c.glass);
    b.poly([[uc - r * 0.6, fv - 0.2, zc + r * 0.5], [uc + r * 0.1, fv - 0.2, zc + r * 0.75], [uc + r * 0.4, fv - 0.2, zc - r * 0.2], [uc - r * 0.4, fv - 0.2, zc - r * 0.1]], "rgba(255,255,255,.22)");
    b.line([8, fv, H - 8], [W - 8, fv, H - 8], rgba("#000", 0.08), 2);
  };

  PAINT.desk = function (b) {
    var c = b.c, W = b.W, D = b.D;
    shadow(b, 0, 0, W, D, 0.11);
    var tableD = D * 0.55, H = 74;
    box(b, 4, 4, 0, 7, 7, H - 5, c.leg);
    box(b, W - 11, 4, 0, 7, 7, H - 5, c.leg);
    box(b, 4, tableD - 11, 0, 7, 7, H - 5, c.leg);
    box(b, W - 11, tableD - 11, 0, 7, 7, H - 5, c.leg);
    box(b, 0, 0, H - 5, W, tableD, 5, c.top, { top: shade(c.top, 1.06) });
    // 모니터
    box(b, W * 0.34, 14, H, 20, 10, 4, c.leg);
    box(b, W * 0.22, 10, H + 4, W * 0.5, 5, 34, c.screen, { top: shade(c.screen, 1.3) });
    var A = b.p(W * 0.24, 9, H + 34), B = b.p(W * 0.72, 9, H + 6);
    var gg = b.ctx.createLinearGradient(A.x, A.y, B.x, B.y);
    gg.addColorStop(0, c.screen2); gg.addColorStop(1, mix(c.screen, "#ffffff", 0.1));
    b.poly([[W * 0.235, 9, H + 8], [W * 0.715, 9, H + 8], [W * 0.715, 9, H + 33], [W * 0.235, 9, H + 33]], gg);
    // 키보드 · 서류
    box(b, W * 0.2, tableD * 0.55, H, W * 0.36, 12, 2, "#E7E9EC", { top: "#F4F5F7" });
    box(b, W * 0.66, tableD * 0.5, H, 16, 22, 3, "#F2EFE7", { top: "#FBF8F0" });
    // 의자
    var cv = tableD + 10, cw = 46;
    box(b, W / 2 - cw / 2, cv, 0, cw, 40, 42, c.fabric || "#8FA6BE", { top: shade(c.fabric || "#8FA6BE", 1.08) });
    box(b, W / 2 - cw / 2, cv + 34, 42, cw, 7, 44, c.fabric2 || "#748CA6", { top: shade(c.fabric2 || "#748CA6", 1.1) });
  };

  PAINT.chair = function (b) {
    var c = b.c, W = b.W, D = b.D;
    shadow(b, 0, 0, W, D, 0.1);
    box(b, 6, 8, 0, 5, 5, 42, c.leg);
    box(b, W - 11, 8, 0, 5, 5, 42, c.leg);
    box(b, 6, D - 13, 0, 5, 5, 42, c.leg);
    box(b, W - 11, D - 13, 0, 5, 5, 42, c.leg);
    box(b, 0, 0, 42, W, D - 6, 10, c.fabric, { top: shade(c.fabric, 1.12) });
    box(b, 0, 0, 52, W, 8, 36, c.fabric2, { top: shade(c.fabric2, 1.15) });
  };

  PAINT.plant = function (b) {
    var c = b.c, W = b.W, D = b.D, H = b.cfg ? b.cfg.ht : 120;
    shadow(b, 0, 0, W, D, 0.12);
    var potH = Math.min(38, H * 0.34);
    taper(b, 2, 2, 0, W - 4, D - 4, potH, 1.12, c.pot, { top: shade(c.pot, 0.9), line: rgba("#000", 0.08) });
    b.disc(W / 2, D / 2, potH - 0.5, (W - 6) / 2, (D - 6) / 2, c.soil);

    var cx = W / 2, cy = D / 2, ctx = b.ctx;
    var top = H - potH;
    var R = Math.min(W, D) * 0.6 + 8;
    var leaves = [
      [0.0, 0.35, 1.0, 0], [0.95, 0.15, 0.86, 1], [-0.9, 0.2, 0.9, 1],
      [0.5, -0.78, 0.8, 2], [-0.55, -0.75, 0.82, 2], [0.25, 0.9, 0.72, 0],
      [-0.4, 0.82, 0.78, 1], [0.7, 0.62, 0.66, 2], [-0.75, -0.35, 0.7, 0],
      [0.1, -0.35, 0.95, 2]
    ];
    leaves.sort(function (a, bb) { return (a[0] * a[0] + a[1] * a[1]) - (bb[0] * bb[0] + bb[1] * bb[1]); });
    leaves.forEach(function (L, i) {
      var len = R * L[2];
      var tipU = cx + L[0] * len, tipV = cy + L[1] * len;
      var tipZ = potH + top * (0.42 + 0.58 * L[2]);
      var midZ = potH + top * (0.25 + 0.2 * L[2]);
      var wdx = Math.cos(Math.atan2(L[1], L[0]) + Math.PI / 2);
      var wdy = Math.sin(Math.atan2(L[1], L[0]) + Math.PI / 2);
      var ww = (6 + L[2] * 7);
      var col = [c.leaf3, c.leaf, c.leaf2][L[3] % 3];
      var base = b.p(cx, cy, potH + 2);
      var midL = b.p(cx + (tipU - cx) * 0.45 + wdx * ww, cy + (tipV - cy) * 0.45 + wdy * ww, midZ);
      var midR = b.p(cx + (tipU - cx) * 0.45 - wdx * ww * 0.8, cy + (tipV - cy) * 0.45 - wdy * ww * 0.8, midZ);
      var tip = b.p(tipU, tipV, tipZ);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.quadraticCurveTo(midL.x, midL.y, tip.x, tip.y);
      ctx.quadraticCurveTo(midR.x, midR.y, base.x, base.y);
      ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
      ctx.strokeStyle = rgba("#000", 0.05); ctx.lineWidth = 1; ctx.stroke();
      // 잎맥
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.quadraticCurveTo((midL.x + midR.x) / 2, (midL.y + midR.y) / 2, tip.x, tip.y);
      ctx.strokeStyle = rgba("#ffffff", 0.18); ctx.lineWidth = 1; ctx.stroke();
    });
  };

  PAINT.lamp = function (b) {
    var c = b.c, W = b.W, D = b.D, H = b.cfg ? b.cfg.ht : 160;
    shadow(b, 0, 0, W, D, 0.1);
    var cx = W / 2, cy = D / 2;
    b.disc(cx, cy, 3, W * 0.36, D * 0.36, c.base);
    b.disc(cx, cy, 5, W * 0.36, D * 0.36, shade(c.base, 1.2));
    // 기둥
    box(b, cx - 2, cy - 2, 4, 4, 4, H - 40, c.pole, { top: shade(c.pole, 1.2) });
    // 갓
    taper(b, cx - W * 0.42, cy - D * 0.42, H - 38, W * 0.84, D * 0.84, 36, 0.62, c.shade, { top: shade(c.shade2, 1.02), line: rgba("#000", 0.07) });
    // 따뜻한 불빛
    if (window.HOMEPLAN_GLOW === false) return;
    var P = b.p(cx, cy, H - 20);
    var ctx = b.ctx;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    var rr = 62 * (b.cam.s / 0.6);
    var g = ctx.createRadialGradient(P.x, P.y, 0, P.x, P.y, Math.max(24, rr));
    g.addColorStop(0, rgba(c.glow, 0.55));
    g.addColorStop(0.45, rgba(c.glow, 0.18));
    g.addColorStop(1, rgba(c.glow, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(P.x, P.y, Math.max(24, rr), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };

  PAINT.rug = function (b) {
    var c = b.c, W = b.W, D = b.D;
    roundRectOn(b, 0, 0, 0.5, W, D, 14, c.base, rgba("#000", 0.05));
    roundRectOn(b, 8, 8, 0.8, W - 16, D - 16, 10, null, c.border);
    roundRectOn(b, 20, 20, 1, W - 40, D - 40, 8, null, rgba(c.pattern, 0.9));
    // 패턴 점
    for (var i = 1; i < 4; i++) b.line([20, 20 + (D - 40) * i / 4, 1], [W - 20, 20 + (D - 40) * i / 4, 1], rgba(c.pattern, 0.8), 1.5);
  };

  PAINT.mat = function (b) {
    var c = b.c, W = b.W, D = b.D;
    roundRectOn(b, 0, 0, 0.4, W, D, 4, c.base, rgba("#000", 0.06));
    for (var i = 1; i < 7; i++) b.line([2, D * i / 7, 0.6], [W - 2, D * i / 7, 0.6], rgba(c.border, 0.5), 1);
  };

  /* ───────────────────────── 벽걸이 ───────────────────────── */
  /* 벽면 좌표(벽을 따라 s, 높이 z) → 화면 */
  function wallFace(cam, wall, off) {
    off = off == null ? 3 : off;
    return {
      p: wall === "n"
        ? function (s, z) { return cam.p(s, off, z); }
        : function (s, z) { return cam.p(off, s, z); }
    };
  }

  function paintWallItem(ctx2, cam, cat, opts) {
    // opts: { wall:'n'|'w', pos, w, ht, zBottom, depth }
    cam.ctx = ctx2;
    var f = wallFace(cam, opts.wall, 3);
    var w = opts.w, ht = opts.ht, z0 = opts.zBottom || 0;
    var c = cat.colors || {};
    var P = f.p;
    function quad(p1, p2, p3, p4, fill, stroke, lw) {
      var A = P(p1[0], p1[1]), B = P(p2[0], p2[1]), C = P(p3[0], p3[1]), Dd = P(p4[0], p4[1]);
      ctx2.beginPath(); ctx2.moveTo(A.x, A.y); ctx2.lineTo(B.x, B.y); ctx2.lineTo(C.x, C.y); ctx2.lineTo(Dd.x, Dd.y); ctx2.closePath();
      if (fill) { ctx2.fillStyle = fill; ctx2.fill(); }
      if (stroke) { ctx2.strokeStyle = stroke; ctx2.lineWidth = lw || 1; ctx2.stroke(); }
    }
    if (cat.kind === "art") {
      quad([0, z0], [w, z0], [w, z0 + ht], [0, z0 + ht], c.frame, rgba("#000", 0.18), 1);
      quad([4, z0 + 4], [w - 4, z0 + 4], [w - 4, z0 + ht - 4], [4, z0 + ht - 4], c.canvas);
      // 그림
      quad([8, z0 + 8], [w - 8, z0 + 8], [w - 8, z0 + ht * 0.62], [8, z0 + ht * 0.62], mix(c.art, "#ffffff", 0.45));
      quad([8, z0 + ht * 0.62], [w - 8, z0 + ht * 0.62], [w - 8, z0 + ht - 8], [8, z0 + ht - 8], c.art);
      quad([w * 0.30, z0 + ht * 0.62], [w * 0.62, z0 + ht * 0.62], [w * 0.8, z0 + 8], [w * 0.48, z0 + 8], mix(c.art, "#000000", 0.12));
    } else if (cat.kind === "tvwall") {
      quad([0, z0], [w, z0], [w, z0 + ht], [0, z0 + ht], c.frame, rgba("#000", 0.2), 1);
      var A = P(0, z0 + ht), B = P(w, z0);
      var g = ctx2.createLinearGradient(A.x, A.y, B.x, B.y);
      g.addColorStop(0, c.screen2); g.addColorStop(0.5, c.screen); g.addColorStop(1, mix(c.screen2, "#ffffff", 0.18));
      quad([4, z0 + 4], [w - 4, z0 + 4], [w - 4, z0 + ht - 4], [4, z0 + ht - 4], g);
      quad([10, z0 + ht - 18], [w * 0.5, z0 + ht - 24], [w * 0.42, z0 + ht - 8], [8, z0 + ht - 10], "rgba(255,255,255,.10)");
    } else if (cat.kind === "clock") {
      var cxp = w / 2, czp = z0 + ht / 2, r = Math.min(w, ht) / 2;
      var pts = [], seg = 24;
      for (var i = 0; i < seg; i++) { var t = i / seg * Math.PI * 2; pts.push([cxp + Math.cos(t) * r, czp + Math.sin(t) * r]); }
      ctx2.beginPath();
      pts.forEach(function (q, k) { var S = P(q[0], q[1]); k ? ctx2.lineTo(S.x, S.y) : ctx2.moveTo(S.x, S.y); });
      ctx2.closePath(); ctx2.fillStyle = c.frame; ctx2.fill();
      ctx2.beginPath();
      pts.forEach(function (q, k) { var S = P(cxp + (q[0] - cxp) * 0.84, czp + (q[1] - czp) * 0.84); k ? ctx2.lineTo(S.x, S.y) : ctx2.moveTo(S.x, S.y); });
      ctx2.closePath(); ctx2.fillStyle = c.face; ctx2.fill();
      var H1 = P(cxp, czp), H2 = P(cxp + r * 0.34, czp + r * 0.42);
      ctx2.beginPath(); ctx2.strokeStyle = c.hand; ctx2.lineWidth = 2; ctx2.moveTo(H1.x, H1.y); ctx2.lineTo(H2.x, H2.y); ctx2.stroke();
      var M2 = P(cxp - r * 0.1, czp + r * 0.62);
      ctx2.beginPath(); ctx2.lineWidth = 1.6; ctx2.moveTo(H1.x, H1.y); ctx2.lineTo(M2.x, M2.y); ctx2.stroke();
    } else if (cat.kind === "shelf") {
      // 벽선반: 얇은 판 + 위의 화분
      var d = opts.depth || 25;
      var b2 = itemCtx(cam, 0, 0, w, d, 0, c);
      // 벽에 붙은 선반 (벽에서 앞으로 튀어나온 입체 선반 + 화분)
      var shelf3 = wallShelf3(cam, opts, c);
      shelf3.draw();
    }
  }

  /* 벽선반은 입체로 그립니다 */
  function wallShelf3(cam, opts, c) {
    var w = opts.w, d = opts.depth || 20, z0 = opts.zBottom || 0;
    var isN = opts.wall === "n";
    // 로컬 u = 벽 방향, v = 벽에서 방 안쪽
    function pt(u, v, z) { return isN ? cam.p(opts.pos + u, v, z) : cam.p(v, opts.pos + u, z); }
    function poly(pts, fill, stroke) {
      var ctx = cam.ctx;
      ctx.beginPath();
      pts.forEach(function (q, i) { var S = pt(q[0], q[1], q[2]); i ? ctx.lineTo(S.x, S.y) : ctx.moveTo(S.x, S.y); });
      ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
    }
    return {
      draw: function () {
        poly([[0, 0, z0], [w, 0, z0], [w, d, z0], [0, d, z0]], c.top);
        poly([[0, d, z0], [w, d, z0], [w, d, z0 - 4], [0, d, z0 - 4]], shade(c.wood, 0.82));
        poly([[-2, 0, z0 - 3], [w + 2, 0, z0 - 3], [w + 2, 0, z0 + 3], [-2, 0, z0 + 3]], shade(c.wood, 0.95));
        // 화분 + 잎
        poly([[8, 4, z0 + 4], [26, 4, z0 + 4], [25, 4, z0 + 15], [9, 4, z0 + 15]], c.pot);
        poly([[10, 3, z0 + 15], [24, 3, z0 + 15], [22, 6, z0 + 26], [12, 6, z0 + 26]], "#6FA84F");
      }
    };
  }

  /* 방 바닥 아래 두꺼운 단면 — 다이오라마 느낌 */
  function drawPlatform(ctx, cam, W, D, pal) {
    var z = -16;
    var right = [cam.p(W, 0, 0), cam.p(W, D, 0), cam.p(W, D, z), cam.p(W, 0, z)];
    var leftPath = [cam.p(0, D, 0), cam.p(W, D, 0), cam.p(W, D, z), cam.p(0, D, z)];
    ctx.beginPath();
    leftPath.forEach(function (p, i) { i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
    ctx.closePath();
    ctx.fillStyle = shade(pal.floorLine, 0.72); ctx.fill();
    ctx.beginPath();
    right.forEach(function (p, i) { i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
    ctx.closePath();
    ctx.fillStyle = shade(pal.floorLine, 0.95); ctx.fill();
    ctx.strokeStyle = rgba("#000", 0.06); ctx.lineWidth = 1;
    ctx.beginPath();
    var e0 = cam.p(W, D, 0), e1 = cam.p(W, D, z);
    ctx.moveTo(e0.x, e0.y); ctx.lineTo(e1.x, e1.y); ctx.stroke();
  }

  /* ───────── 방 전체 그리기 ───────── */
  function drawFloor(ctx, cam, W, D, pal, floorKind) {
    var p00 = cam.p(0, 0, 0), p10 = cam.p(W, 0, 0), p11 = cam.p(W, D, 0), p01 = cam.p(0, D, 0);
    ctx.beginPath();
    ctx.moveTo(p00.x, p00.y); ctx.lineTo(p10.x, p10.y); ctx.lineTo(p11.x, p11.y); ctx.lineTo(p01.x, p01.y); ctx.closePath();
    ctx.fillStyle = pal.floorA; ctx.fill();
    ctx.save();
    ctx.clip();

    var i, k;
    if (floorKind === "wood") {
      var pw = 17;
      for (i = 0; i * pw < D; i++) {
        var v0 = i * pw, v1 = Math.min(D, v0 + pw);
        if (i % 2) {
          var q = [cam.p(0, v0, 0), cam.p(W, v0, 0), cam.p(W, v1, 0), cam.p(0, v1, 0)];
          ctx.beginPath(); ctx.moveTo(q[0].x, q[0].y); for (k = 1; k < 4; k++) ctx.lineTo(q[k].x, q[k].y);
          ctx.closePath(); ctx.fillStyle = pal.floorB; ctx.fill();
        }
        var A = cam.p(0, v0, 0), B = cam.p(W, v0, 0);
        ctx.beginPath(); ctx.strokeStyle = rgba(pal.floorLine, 0.55); ctx.lineWidth = 1;
        ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
      }
      // 이음새
      for (i = 0; i * 120 < W; i++) {
        for (k = 0; k * pw < D; k++) {
          if ((k + i) % 3) continue;
          var s0 = cam.p(i * 120 + (k * pw) % 60, k * pw, 0), s1 = cam.p(i * 120 + (k * pw) % 60, Math.min(D, (k + 1) * pw), 0);
          ctx.beginPath(); ctx.strokeStyle = rgba(pal.floorLine, 0.45); ctx.lineWidth = 1;
          ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y); ctx.stroke();
        }
      }
    } else if (floorKind === "tile") {
      var ts = 40;
      for (i = 0; i * ts < W; i++) {
        for (k = 0; k * ts < D; k++) {
          if ((i + k) % 2) continue;
          var q2 = [cam.p(i * ts, k * ts, 0), cam.p(Math.min(W, i * ts + ts), k * ts, 0), cam.p(Math.min(W, i * ts + ts), Math.min(D, k * ts + ts), 0), cam.p(i * ts, Math.min(D, k * ts + ts), 0)];
          ctx.beginPath(); ctx.moveTo(q2[0].x, q2[0].y); for (var m = 1; m < 4; m++) ctx.lineTo(q2[m].x, q2[m].y);
          ctx.closePath(); ctx.fillStyle = pal.floorB; ctx.fill();
        }
      }
      ctx.strokeStyle = rgba(pal.floorLine, 0.5); ctx.lineWidth = 1;
      for (i = 0; i * ts <= W; i++) { var a1 = cam.p(i * ts, 0, 0), a2 = cam.p(i * ts, D, 0); ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(a2.x, a2.y); ctx.stroke(); }
      for (i = 0; i * ts <= D; i++) { var b1 = cam.p(0, i * ts, 0), b2 = cam.p(W, i * ts, 0); ctx.beginPath(); ctx.moveTo(b1.x, b1.y); ctx.lineTo(b2.x, b2.y); ctx.stroke(); }
    } else if (floorKind === "deck") {
      for (i = 0; i * 14 < D; i++) {
        var dA = cam.p(0, i * 14, 0), dB = cam.p(W, i * 14, 0);
        ctx.beginPath(); ctx.strokeStyle = rgba(pal.floorLine, 0.6); ctx.lineWidth = 1.2;
        ctx.moveTo(dA.x, dA.y); ctx.lineTo(dB.x, dB.y); ctx.stroke();
      }
    } else { // carpet
      for (i = 0; i < 90; i++) {
        var u = (i * 137.5) % W, v = (i * 71.3) % D;
        var sp = cam.p(u, v, 0);
        ctx.fillStyle = rgba(pal.floorLine, 0.18);
        ctx.beginPath(); ctx.arc(sp.x, sp.y, 1.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    // 벽 쪽 그늘
    var g = ctx.createLinearGradient(p00.x, p00.y, p11.x, p11.y);
    g.addColorStop(0, "rgba(70,50,30,.16)");
    g.addColorStop(0.35, "rgba(70,50,30,.02)");
    g.addColorStop(1, "rgba(70,50,30,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
  }

  function drawGrid(ctx, cam, W, D, step) {
    var i;
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1;
    for (i = 0; i <= W; i += step) {
      var a = cam.p(i, 0, 0), b = cam.p(i, D, 0);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (i = 0; i <= D; i += step) {
      var c = cam.p(0, i, 0), d = cam.p(W, i, 0);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
    }
    ctx.restore();
  }

  function drawWalls(ctx, cam, W, D, H, pal, openings, opts) {
    opts = opts || {};
    var path = function (p) { pathTo(ctx, p); };
    var T = 10;
    // 좌벽 (x=0)
    var lw = [cam.p(0, 0, 0), cam.p(0, D, 0), cam.p(0, D, H), cam.p(0, 0, H)];
    var ln = [cam.p(0, 0, H), cam.p(-T, 0, H), cam.p(-T, D, H), cam.p(0, D, H)];
    // 뒷벽 (y=0)
    var bw = [cam.p(0, 0, 0), cam.p(W, 0, 0), cam.p(W, 0, H), cam.p(0, 0, H)];
    // 좌벽
    var g1 = ctx.createLinearGradient(lw[0].x, lw[0].y, lw[3].x, lw[3].y);
    g1.addColorStop(0, pal.wallB); g1.addColorStop(0.55, pal.wallA); g1.addColorStop(1, mix(pal.wallA, "#ffffff", 0.35));
    path(lw); ctx.fillStyle = g1; ctx.fill();
    path(ln); ctx.fillStyle = shade(pal.wallB, 1.02); ctx.fill();
    // 뒷벽
    var g2 = ctx.createLinearGradient(bw[0].x, bw[0].y, bw[2].x, bw[2].y);
    g2.addColorStop(0, pal.wallB); g2.addColorStop(0.6, mix(pal.wallA, pal.wallB, 0.35)); g2.addColorStop(1, mix(pal.wallA, "#ffffff", 0.2));
    path(bw); ctx.fillStyle = g2; ctx.fill();
    var bn = [cam.p(0, 0, H), cam.p(W, 0, H), cam.p(W, -T, H), cam.p(0, -T, H)];
    path(bn); ctx.fillStyle = shade(pal.wallA, 1.03); ctx.fill();

    // 걸레받이 + 문/창문
    ["w", "n"].forEach(function (wall) {
      var len = wall === "w" ? D : W;
      function WPT(s, z) { return wall === "w" ? cam.p(0.4, s, z) : cam.p(s, 0.4, z); }
      var baseH = 9;
      var segs = [[0, len]];
      (openings || []).forEach(function (op) {
        if (op.wall !== wall) return;
        var a = Math.max(0, op.pos - op.width / 2), bnd = Math.min(len, op.pos + op.width / 2);
        var next = [];
        segs.forEach(function (sg) {
          if (bnd <= sg[0] || a >= sg[1]) { next.push(sg); return; }
          if (a > sg[0]) next.push([sg[0], a]);
          if (bnd < sg[1]) next.push([bnd, sg[1]]);
        });
        segs = next;
      });
      // 벽 하단 그림자
      ctx.save();
      segs.forEach(function (sg) {
        var A = WPT(sg[0], 0), B = WPT(sg[1], 0), C = WPT(sg[1], baseH), Dd = WPT(sg[0], baseH);
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(C.x, C.y); ctx.lineTo(Dd.x, Dd.y); ctx.closePath();
        ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.fill();
        ctx.strokeStyle = rgba(pal.base, 0.85); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(C.x, C.y); ctx.lineTo(Dd.x, Dd.y); ctx.stroke();
      });
      ctx.restore();
      // 개구부
      (openings || []).forEach(function (op) {
        if (op.wall !== wall) return;
        var a = op.pos - op.width / 2, bnd = op.pos + op.width / 2;
        if (op.kind === "window") drawWindow(ctx, WPT, a, bnd, 96, 205, pal);
        else drawDoor(ctx, WPT, a, bnd, op.kind === "main", pal);
      });
    });
  }

  function path(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  }

  function drawWindow(ctx, WPT, a, b, z0, z1, pal) {
    var A = WPT(a, z0), B = WPT(b, z0), C = WPT(b, z1), D = WPT(a, z1);
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(C.x, C.y); ctx.lineTo(D.x, D.y); ctx.closePath();
    var g = ctx.createLinearGradient(A.x, A.y, C.x, C.y);
    g.addColorStop(0, "#cfe6f4"); g.addColorStop(0.5, "#eaf6fd"); g.addColorStop(1, "#dceffa");
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 5; ctx.stroke();
    // 창틀
    ctx.strokeStyle = "rgba(255,255,255,.95)"; ctx.lineWidth = 3;
    var M1 = WPT((a + b) / 2, z0), M2 = WPT((a + b) / 2, z1);
    ctx.beginPath(); ctx.moveTo(M1.x, M1.y); ctx.lineTo(M2.x, M2.y); ctx.stroke();
    // 창턱
    ctx.beginPath();
    var S1 = WPT(a - 4, z0), S2 = WPT(b + 4, z0), S3 = WPT(b + 4, z0 - 6), S4 = WPT(a - 4, z0 - 6);
    ctx.moveTo(S1.x, S1.y); ctx.lineTo(S2.x, S2.y); ctx.lineTo(S3.x, S3.y); ctx.lineTo(S4.x, S4.y); ctx.closePath();
    ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.strokeStyle = rgba(pal.base, 0.4); ctx.lineWidth = 1; ctx.stroke();
  }

  function drawDoor(ctx, WPT, a, b, isMain, pal) {
    var z1 = 208;
    var A = WPT(a, 0), B = WPT(b, 0), C = WPT(b, z1), D = WPT(a, z1);
    // 문틀
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(C.x, C.y); ctx.lineTo(D.x, D.y); ctx.closePath();
    ctx.fillStyle = "#ffffff"; ctx.fill();
    // 문짝
    var pad = 4;
    var a2 = WPT(a + pad, 0.6), b2 = WPT(b - pad, 0.6), c2 = WPT(b - pad, z1 - pad), d2 = WPT(a + pad, z1 - pad);
    ctx.beginPath(); ctx.moveTo(a2.x, a2.y); ctx.lineTo(b2.x, b2.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(d2.x, d2.y); ctx.closePath();
    var g = ctx.createLinearGradient(d2.x, d2.y, b2.x, b2.y);
    if (isMain) { g.addColorStop(0, "#6E7E8C"); g.addColorStop(1, "#4E5C69"); }
    else { g.addColorStop(0, "#F3E6D2"); g.addColorStop(1, "#E0CDB2"); }
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = rgba("#000", 0.12); ctx.lineWidth = 1; ctx.stroke();
    // 패널 선
    ctx.strokeStyle = isMain ? "rgba(255,255,255,.20)" : "rgba(150,120,80,.28)"; ctx.lineWidth = 1.4;
    [0.28, 0.62].forEach(function (t) {
      var p1 = WPT(a + pad + 8, z1 * t), p2 = WPT(b - pad - 8, z1 * t);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    });
    // 손잡이
    var h = WPT(b - pad - 10, z1 * 0.46);
    ctx.beginPath(); ctx.fillStyle = isMain ? "#E8D9A8" : "#B08A58";
    ctx.arc(h.x, h.y, 3.2, 0, Math.PI * 2); ctx.fill();
    if (isMain) {
      // 현관 표시
      var t = WPT((a + b) / 2, z1 - 16);
      ctx.fillStyle = "rgba(255,255,255,.9)";
      ctx.font = "700 10px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("현관", t.x, t.y);
    }
  }

  function pathTo(ctx, pts) { path(ctx, pts); }

  window.HOMEPLAN_ISO = {
    COS: COS, SIN: SIN,
    makeCam: makeCam, fitCam: fitCam, itemCtx: itemCtx,
    shade: shade, mix: mix, rgba: rgba,
    PAINT: PAINT, paintWallItem: paintWallItem,
    drawFloor: drawFloor, drawGrid: drawGrid, drawWalls: drawWalls, drawPlatform: drawPlatform,
    box: box, taper: taper, roundRectOn: roundRectOn,
    setCtx: function (c) { currentCtx = c; }
  };
})();
