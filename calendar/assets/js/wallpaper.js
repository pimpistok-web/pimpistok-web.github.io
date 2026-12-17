/* Seasonal Calendar — 1920×1080 PC wallpaper renderer (Canvas 2D, any year)
   Shared by the in-app "PC 배경화면 PNG" export and the sellable wallpaper pack builder. */
(function (global) {
  "use strict";
  var W = 1920, H = 1080;
  var FONT = "'Noto Sans KR', 'Noto Sans CJK KR', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Yu Gothic', 'Segoe UI', sans-serif";
  var imgCache = {};

  function loadImage(src) {
    if (imgCache[src]) return imgCache[src];
    imgCache[src] = new Promise(function (resolve, reject) {
      var im = new Image();
      im.onload = function () { resolve(im); };
      im.onerror = function () { reject(new Error("image load failed: " + src)); };
      im.src = src;
    });
    return imgCache[src];
  }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function keyOf(y, m, d) { return y + "-" + pad2(m) + "-" + pad2(d); }

  function buildCells(year, month, weekStart) {
    var ws = (typeof weekStart === "number" && weekStart >= 0 && weekStart <= 6) ? weekStart : 0;
    var first = new Date(year, month - 1, 1);
    var startDow = (first.getDay() - ws + 7) % 7; // leading blanks before day 1
    var daysInMonth = new Date(year, month, 0).getDate();
    var prevMonth = month === 1 ? 12 : month - 1;
    var prevYear = month === 1 ? year - 1 : year;
    var prevDays = new Date(prevYear, prevMonth, 0).getDate();
    var nextMonth = month === 12 ? 1 : month + 1;
    var nextYear = month === 12 ? year + 1 : year;
    var cells = [];
    for (var i = 0; i < 42; i++) {
      var y, m, d, inMonth = true;
      if (i < startDow) { y = prevYear; m = prevMonth; d = prevDays - startDow + 1 + i; inMonth = false; }
      else if (i >= startDow + daysInMonth) { y = nextYear; m = nextMonth; d = i - (startDow + daysInMonth) + 1; inMonth = false; }
      else { y = year; m = month; d = i - startDow + 1; }
      cells.push({ y: y, m: m, d: d, dow: (ws + i) % 7, inMonth: inMonth, key: keyOf(y, m, d) });
    }
    // trim a fully empty 6th row for display purposes when month fits in 5 rows
    if (cells[35].m !== month && cells[35].inMonth === false && cells[35].d > 7 && cells[35].m === nextMonth && !cells[35].inMonth) {
      // keep 6 rows for consistent grid layout
    }
    return cells;
  }

  function getLangText(obj, lang) {
    if (!obj) return "";
    return obj[lang] || obj.en || obj.ko || obj.ja || "";
  }

  function monthInfo(year, month) {
    var D = global.CALENDAR_DATA;
    var base = D.MONTHS[month - 1];
    return base;
  }

  function monthHolidays(countryCode, month, year) {
    var H = global.SeasonHolidays;
    var out = [];
    if (H) {
      H.monthHolidays(year, countryCode, month).forEach(function (h) { out.push({ date: h.d, entry: h, type: h.t }); });
      H.monthNotable(year, countryCode, month).forEach(function (h) { out.push({ date: h.d, entry: h, type: "notable" }); });
    }
    out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return out;
  }

  /* holiday entry → display name in the requested language */
  function hname(entry, lang, countryCode) {
    var H = global.SeasonHolidays;
    if (H && entry) return H.nameOf(entry, lang, countryCode);
    return getLangText(entry, lang);
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function glass(ctx, x, y, w, h, r, alpha) {
    ctx.save();
    ctx.fillStyle = "rgba(10,18,30," + (alpha == null ? 0.58 : alpha) + ")";
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    roundRect(ctx, x, y, w, h, r);
    ctx.stroke();
    ctx.restore();
  }

  function clipText(ctx, text, maxW) {
    if (ctx.measureText(text).width <= maxW) return text;
    var t = text;
    while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
    return t + "…";
  }

  function wrapLines(ctx, text, maxW, maxLines) {
    var lines = [];
    var paragraphs = String(text).split(/\n/);
    for (var p = 0; p < paragraphs.length; p++) {
      var words = paragraphs[p].split(/(\s+)/);
      var cur = "";
      for (var i = 0; i < words.length; i++) {
        var w = words[i];
        if (ctx.measureText(cur + w).width > maxW && cur) {
          lines.push(cur.trim());
          cur = w.trim() === "" ? "" : w;
          if (lines.length >= maxLines) break;
        } else {
          cur += w;
        }
      }
      if (lines.length >= maxLines) break;
      if (cur) lines.push(cur);
    }
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = clipText(ctx, lines[maxLines - 1] + "…", maxW);
    } else if (lines.length === maxLines) {
      // ensure the last line is clipped visually
      lines[maxLines - 1] = clipText(ctx, lines[maxLines - 1], maxW);
    }
    return lines;
  }

  function drawCover(ctx, img, w, h) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var scale = Math.max(w / iw, h / ih);
    var dw = iw * scale, dh = ih * scale;
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }

  /**
   * Render the 1920×1080 wallpaper.
   * opts: { year, month, country, lang, ddays:[{title,date,key,daysLeft,...}], memo, today:{y,m,d}, clock, product,
   *         photo }  // photo: optional custom background URL (blob:/data:) — falls back to the seasonal photo
   * Returns a Promise<HTMLCanvasElement>.
   */
  function render(canvas, opts) {
    opts = opts || {};
    var D = global.CALENDAR_DATA;
    var year = opts.year || D.DEFAULT_YEAR;
    var month = opts.month || 1;
    var country = opts.country || "KR";
    var weekStart = (typeof opts.weekStart === "number") ? opts.weekStart : 0;
    var lang = opts.lang || D.COUNTRIES[country].defaultLang || "ko";
    var I = D.I18N[lang] || D.I18N.ko;
    var mi = monthInfo(year, month);
    var cdata = D.COUNTRIES[country] || D.COUNTRIES.KR;
    var isProduct = !!opts.product;
    var ddays = opts.ddays || [];
    var memo = (opts.memo || "").trim();
    var today = opts.today || null;
    var customPhoto = opts.photo || "";
    var photoSrc = customPhoto || mi.photo;
    var themeText = customPhoto ? (I.photoTheme || getLangText(mi.theme, lang)) : getLangText(mi.theme, lang);

    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext("2d");

    return loadImage(photoSrc).then(function (img) {
      // ---------- background photo ----------
      drawCover(ctx, img, W, H);
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "rgba(5,10,18,0.50)");
      g.addColorStop(0.35, "rgba(5,10,18,0.30)");
      g.addColorStop(1, "rgba(5,10,18,0.78)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // ---------- header ----------
      var mx = 64, topY = 46;
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "rgba(235,243,252,0.86)";
      ctx.font = "700 24px " + FONT;
      if ("letterSpacing" in ctx) ctx.letterSpacing = "10px";
      ctx.fillText(String(year), mx + 4, topY + 22);
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";

      var monthName = I18N_month(lang, month);
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 104px " + FONT;
      ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 26; ctx.shadowOffsetY = 4;
      ctx.fillText(monthName, mx - 4, topY + 124);
      ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;

      ctx.font = "500 30px " + FONT;
      ctx.fillStyle = "rgba(238,245,253,0.94)";
      ctx.fillText(themeText, mx + 6, topY + 168);

      // right header: clock / product label + country pill
      ctx.textAlign = "right";
      if (opts.clock) {
        ctx.font = "800 74px " + FONT;
        ctx.fillStyle = "#ffffff";
        ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 22;
        ctx.fillText(opts.clock, W - mx, topY + 82);
        ctx.shadowColor = "transparent"; ctx.shadowBlur = 0;
        ctx.font = "500 24px " + FONT;
        ctx.fillStyle = "rgba(235,243,252,0.86)";
        if (opts.dateLabel) ctx.fillText(opts.dateLabel, W - mx, topY + 118);
        // country pill
        drawPill(ctx, W - mx, topY + 140, countryLabel(cdata, lang, year), lang, true);
      } else {
        ctx.font = "700 26px " + FONT;
        ctx.fillStyle = "rgba(235,243,252,0.9)";
        if ("letterSpacing" in ctx) ctx.letterSpacing = "6px";
        ctx.fillText(isProduct ? String(year) : String(year), W - mx, topY + 30);
        if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
        drawPill(ctx, W - mx, topY + 56, countryLabel(cdata, lang, year), lang, true);
      }
      ctx.textAlign = "left";

      // ---------- geometry ----------
      var hasMemo = memo.length > 0;
      var calX = 64, calW = 1136;
      var areaTop = 268;
      var areaBottom = hasMemo ? 916 : 1022;
      var calH = areaBottom - areaTop;
      var sideX = calX + calW + 24, sideW = W - sideX - 64;

      // ---------- calendar panel ----------
      glass(ctx, calX, areaTop, calW, calH, 26, 0.58);
      var padX = 18, headH = 44;
      var colW = (calW - padX * 2) / 7;
      var wk = I.weekdays || D.WEEKDAYS[lang] || D.WEEKDAYS.ko;
      ctx.font = "700 19px " + FONT;
      ctx.textAlign = "center";
      for (var c = 0; c < 7; c++) {
        var hdow = (weekStart + c) % 7;
        ctx.fillStyle = hdow === 0 ? "#ffb1b1" : hdow === 6 ? "#a9d2ff" : "rgba(235,243,252,0.88)";
        ctx.fillText(wk[hdow], calX + padX + colW * c + colW / 2, areaTop + 32);
      }
      ctx.strokeStyle = "rgba(255,255,255,0.20)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(calX + padX, areaTop + headH); ctx.lineTo(calX + calW - padX, areaTop + headH); ctx.stroke();
      ctx.textAlign = "left";

      var cells = buildCells(year, month, weekStart);
      var rows = 6;
      var rowH = (calH - headH - 16) / rows;
      var gridTop = areaTop + headH + 2;

      // holiday lookup for month
      var holMap = {};
      monthHolidays(country, month, year).forEach(function (h) {
        if (isProduct && h.type === "notable") return;
        (holMap[h.date] = holMap[h.date] || []).push({ e: h.entry, type: h.type });
      });
      // D-day lookup
      var evMap = {};
      ddays.forEach(function (dd) {
        if (dd.key) (evMap[dd.key] = evMap[dd.key] || []).push(dd);
      });

      for (var r = 0; r < rows; r++) {
        for (var cc = 0; cc < 7; cc++) {
          var idx = r * 7 + cc;
          var cell = cells[idx];
          var x = calX + padX + cc * colW;
          var y = gridTop + r * rowH;
          var cw = colW, ch = rowH;
          var hols = cell.inMonth ? (holMap[cell.key] || []) : [];
          var hasPub = hols.some(function (h) { return h.type === "public"; });
          var hasSub = hols.some(function (h) { return h.type === "sub"; });

          // cell background
          if (hasPub) {
            ctx.fillStyle = "rgba(255,110,110,0.16)";
            ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2);
          } else if (hasSub) {
            ctx.fillStyle = "rgba(255,190,90,0.14)";
            ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2);
          } else if (!cell.inMonth) {
            ctx.fillStyle = "rgba(6,12,22,0.26)";
            ctx.fillRect(x + 1, y + 1, cw - 2, ch - 2);
          }
          // grid lines
          ctx.strokeStyle = "rgba(255,255,255,0.09)"; ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);

          var isToday = today && cell.y === today.y && cell.m === today.m && cell.d === today.d;
          // day number
          var numColor = !cell.inMonth ? "rgba(230,240,250,0.32)"
            : cell.dow === 0 ? "#ffb1b1" : cell.dow === 6 ? "#a9d2ff" : "#ffffff";
          ctx.fillStyle = numColor;
          ctx.font = "800 23px " + FONT;
          ctx.fillText(String(cell.d), x + 10, y + 30);
          if (isToday) {
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5;
            roundRect(ctx, x + 4, y + 4, cw - 8, ch - 8, 10);
            ctx.stroke();
          }

          // holiday names
          var ty = y + 52;
          var lineH = 16;
          var shown = 0;
          for (var hi = 0; hi < hols.length && shown < 2; hi++) {
            var hh = hols[hi];
            var nm = hname(hh.e, lang, country);
            ctx.font = (hh.type === "notable" ? "600 14px " : "700 14.5px ") + FONT;
            ctx.fillStyle = hh.type === "public" ? "#ffd7d7" : hh.type === "sub" ? "#ffe3b8" : "#bfe0ff";
            var lines = wrapLines(ctx, nm, cw - 16, hh.type === "notable" ? 1 : 2);
            for (var li = 0; li < lines.length && ty < y + ch - 28; li++) {
              ctx.fillText(lines[li], x + 9, ty);
              ty += lineH; shown++;
            }
          }

          // D-day badge
          if (cell.inMonth && evMap[cell.key] && evMap[cell.key].length) {
            var dd = evMap[cell.key][0];
            var label = dd.badge || "D-DAY";
            ctx.font = "800 14px " + FONT;
            var bw = ctx.measureText(label).width + 16;
            var bh = 24;
            var bx = x + 9, by = y + ch - bh - 8;
            ctx.fillStyle = dd.badge === "D-DAY" || dd.isToday ? "#ffcf6b" : (mi.accent || "#9cc4ee");
            roundRect(ctx, bx, by, bw, bh, 12);
            ctx.fill();
            ctx.fillStyle = "#0b1422";
            ctx.fillText(label, bx + 8, by + 17);
            if (dd.title) {
              ctx.font = "700 12.5px " + FONT;
              ctx.fillStyle = "#d9ecff";
              var avail = cw - (bw + 22);
              if (avail > 30) ctx.fillText(clipText(ctx, dd.title, avail), bx + bw + 6, by + 17);
            }
          }
        }
      }

      // ---------- right side panel ----------
      // holidays list
      var sideTop = areaTop;
      var holList = monthHolidays(country, month, year);
      var pubList = holList.filter(function (h) { return h.type !== "notable"; });
      var noteList = holList.filter(function (h) { return h.type === "notable"; });

      // measure holiday list height first
      var nameMaxW = sideW - 24 - 74 - 24;
      var measureH = 0;
      var offsets = [];
      ctx.font = "600 19px " + FONT;
      pubList.forEach(function (item) {
        var nm = hname(item.entry, lang, country);
        var note = noteOf(item.entry, lang);
        var nLines = wrapLines(ctx, nm, nameMaxW, 2).length;
        offsets.push({ nLines: nLines, note: note });
        measureH += (nLines - 1) * 22 + (note ? 24 : 0) + 22 + 14;
      });
      var listHeight = pubList.length ? measureH - 14 + 16 : 40;
      var box1H = Math.min(calH, Math.max(130, 92 + listHeight));
      glass(ctx, sideX, sideTop, sideW, box1H, 26, 0.58);
      ctx.fillStyle = "rgba(235,243,252,0.82)";
      ctx.font = "700 20px " + FONT;
      ctx.fillText(I.holidaysTitle, sideX + 24, sideTop + 40);
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.beginPath(); ctx.moveTo(sideX + 24, sideTop + 54); ctx.lineTo(sideX + sideW - 24, sideTop + 54); ctx.stroke();

      var ly = sideTop + 92;
      if (!pubList.length) {
        ctx.font = "500 19px " + FONT;
        ctx.fillStyle = "rgba(220,232,246,0.72)";
        ctx.fillText(I.holidaysNone, sideX + 24, ly);
      } else {
        var shownCount = 0;
        for (var k = 0; k < pubList.length; k++) {
          var item = pubList[k];
          var off = offsets[k];
          var blockBottom = ly + (off.nLines - 1) * 22 + (off.note ? 24 : 0);
          if (blockBottom > sideTop + box1H - 16) break;
          var dt = new Date(item.date + "T00:00:00");
          var ddTxt = (dt.getMonth() + 1) + "/" + dt.getDate();
          ctx.font = "800 19px " + FONT;
          ctx.fillStyle = item.type === "sub" ? "#ffe0b0" : "#ffc5c5";
          ctx.fillText(ddTxt, sideX + 24, ly);
          ctx.font = "600 19px " + FONT;
          ctx.fillStyle = "#ffffff";
          var nlines = wrapLines(ctx, hname(item.entry, lang, country), nameMaxW, 2);
          for (var nl = 0; nl < nlines.length; nl++) {
            ctx.fillText(nlines[nl], sideX + 84, ly + nl * 22);
          }
          if (off.note) {
            ctx.font = "500 15px " + FONT;
            ctx.fillStyle = "rgba(225,235,248,0.70)";
            ctx.fillText(clipText(ctx, off.note, sideW - 108), sideX + 84, ly + (nlines.length - 1) * 22 + 24);
          }
          ly += (nlines.length - 1) * 22 + (off.note ? 24 : 0) + 22 + 14;
          shownCount++;
        }
        if (shownCount < pubList.length) {
          ctx.font = "600 16px " + FONT;
          ctx.fillStyle = "rgba(220,232,246,0.75)";
          ctx.fillText("+" + (pubList.length - shownCount), sideX + sideW - 46, sideTop + box1H - 16);
        }
      }

      // second box: D-Days (app export) or Notable days (product / no dd)
      var box2Y = sideTop + box1H + 18;
      var box2H = areaBottom - box2Y;
      if (box2H > 80) {
        glass(ctx, sideX, box2Y, sideW, box2H, 26, 0.58);
        if (!isProduct && ddays.length) {
          ctx.fillStyle = "rgba(235,243,252,0.82)";
          ctx.font = "700 20px " + FONT;
          ctx.fillText(I.ddayTitle, sideX + 24, box2Y + 40);
          ctx.strokeStyle = "rgba(255,255,255,0.16)";
          ctx.beginPath(); ctx.moveTo(sideX + 24, box2Y + 54); ctx.lineTo(sideX + sideW - 24, box2Y + 54); ctx.stroke();
          var dy = box2Y + 90;
          var maxD = Math.min(ddays.length, Math.floor((box2H - 70) / 58));
          for (var di = 0; di < maxD; di++) {
            var d2 = ddays[di];
            ctx.font = "800 24px " + FONT;
            ctx.fillStyle = d2.badge === "D-DAY" ? "#ffcf6b" : (mi.accent || "#9cc4ee");
            ctx.fillText(d2.badge || ("D-" + d2.daysLeft), sideX + 24, dy);
            ctx.font = "700 19px " + FONT;
            ctx.fillStyle = "#ffffff";
            ctx.fillText(clipText(ctx, d2.title, sideW - 130), sideX + 108, dy);
            ctx.font = "500 15px " + FONT;
            ctx.fillStyle = "rgba(225,235,248,0.66)";
            ctx.fillText(d2.dateLabel || d2.date || "", sideX + 108, dy + 20);
            dy += 58;
          }
        } else if (noteList.length) {
          ctx.fillStyle = "rgba(235,243,252,0.82)";
          ctx.font = "700 20px " + FONT;
          ctx.fillText(I.notableTitle, sideX + 24, box2Y + 40);
          ctx.strokeStyle = "rgba(255,255,255,0.16)";
          ctx.beginPath(); ctx.moveTo(sideX + 24, box2Y + 54); ctx.lineTo(sideX + sideW - 24, box2Y + 54); ctx.stroke();
          var ny = box2Y + 88;
          var maxN = Math.floor((box2H - 66) / 34);
          for (var ni = 0; ni < noteList.length && ni < maxN; ni++) {
            var it = noteList[ni];
            var nd = new Date(it.date + "T00:00:00");
            ctx.font = "800 17px " + FONT;
            ctx.fillStyle = "#bfe0ff";
            ctx.fillText((nd.getMonth() + 1) + "/" + nd.getDate(), sideX + 24, ny);
            ctx.font = "600 17px " + FONT;
            ctx.fillStyle = "#ffffff";
            ctx.fillText(clipText(ctx, hname(it.entry, lang, country), sideW - 112), sideX + 88, ny);
            ny += 34;
          }
        } else if (isProduct) {
          // branding block
          ctx.fillStyle = "rgba(235,243,252,0.82)";
          ctx.font = "700 20px " + FONT;
          ctx.fillText(String(year) + " " + (I.appTitle || "Seasonal Calendar"), sideX + 24, box2Y + 44);
          ctx.font = "500 17px " + FONT;
          ctx.fillStyle = "rgba(225,235,248,0.74)";
          var bl = wrapLines(ctx, I.appTagline, sideW - 48, 3);
          for (var bi = 0; bi < bl.length; bi++) ctx.fillText(bl[bi], sideX + 24, box2Y + 80 + bi * 26);
          ctx.font = "600 15px " + FONT;
          ctx.fillStyle = "rgba(225,235,248,0.55)";
          ctx.fillText(cdata.name ? clipText(ctx, getLangText(cdata.name, lang), sideW - 48) : "", sideX + 24, box2Y + box2H - 24);
        }
      }

      // ---------- memo strip (bottom) ----------
      if (hasMemo) {
        var my = 934, mh = 100;
        glass(ctx, 64, my, W - 128, mh, 22, 0.60);
        ctx.fillStyle = mi.accent || "#9cc4ee";
        ctx.font = "800 18px " + FONT;
        ctx.fillText(I.memoLabelPc || I.memoTitle, 90, my + 30);
        ctx.fillStyle = "#ffffff";
        ctx.font = "500 22px " + FONT;
        var ml = wrapLines(ctx, memo.replace(/\r/g, ""), W - 128 - 60, 2);
        for (var mli = 0; mli < ml.length; mli++) {
          ctx.fillText(ml[mli], 90, my + 62 + mli * 28);
        }
      } else if (isProduct) {
        // subtle footer line on sellable wallpapers
        ctx.textAlign = "right";
        ctx.font = "500 17px " + FONT;
        ctx.fillStyle = "rgba(235,243,252,0.62)";
        ctx.fillText(year + " " + themeText + "  ·  1920×1080", W - 68, H - 26);
        ctx.textAlign = "left";
      }

      return canvas;
    });
  }

  function I18N_month(lang, month) {
    var D = global.CALENDAR_DATA;
    var mi = D.MONTHS[month - 1];
    return mi[lang] || mi.en || mi.ko;
  }

  function countryLabel(cdata, lang, year) {
    var n = (global.CALENDAR_DATA.countryName && cdata && cdata.code) ? global.CALENDAR_DATA.countryName(cdata.code, lang) : getLangText(cdata && cdata.name, lang);
    return n + " · " + (year == null ? "" : year);
  }

  function noteOf(entry, lang) {
    var H = global.SeasonHolidays;
    if (H && entry) return H.noteOf(entry, lang);
    return "";
  }

  function drawPill(ctx, rightX, y, text, lang, alignRight) {
    ctx.save();
    ctx.font = "700 24px " + FONT;
    var tw = ctx.measureText(text).width;
    var pw = tw + 38, ph = 46;
    var px = alignRight ? rightX - pw : rightX;
    ctx.fillStyle = "rgba(10,18,30,0.55)";
    roundRect(ctx, px, y, pw, ph, 23);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.28)"; ctx.lineWidth = 1.5;
    roundRect(ctx, px, y, pw, ph, 23);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, px + pw / 2, y + ph / 2 + 1);
    ctx.restore();
  }

  function toBlob(opts) {
    var canvas = document.createElement("canvas");
    return render(canvas, opts).then(function (cv) {
      return new Promise(function (resolve, reject) {
        cv.toBlob(function (b) { b ? resolve(b) : reject(new Error("toBlob failed")); }, "image/png");
      });
    });
  }

  function toDataURL(opts) {
    var canvas = document.createElement("canvas");
    return render(canvas, opts).then(function (cv) { return cv.toDataURL("image/png"); });
  }

  global.SeasonWallpaper = {
    W: W, H: H, FONT: FONT,
    render: render,
    toBlob: toBlob,
    toDataURL: toDataURL,
    buildCells: buildCells,
    monthHolidays: monthHolidays,
    loadImage: loadImage,
    wrapLines: wrapLines
  };
})(typeof window !== "undefined" ? window : this);
