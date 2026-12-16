/* =========================================================
   SharpTrade All-in-One — zero-dependency High-DPI candle chart
   Candles + volume + MA + Bollinger + RSI + MACD panes,
   crosshair OHLCV tooltip and AI signal markers.
   Exposed as window.STChart
   ========================================================= */
(function (global) {
  "use strict";

  function cssVar(name, fallback) {
    var v = "";
    try { v = getComputedStyle(document.documentElement).getPropertyValue(name); } catch (e) { v = ""; }
    v = (v || "").trim();
    return v || fallback;
  }

  function niceStep(range, target) {
    var raw = range / Math.max(1, target);
    var mag = Math.pow(10, Math.floor(Math.log10(raw || 1)));
    var norm = raw / mag;
    var step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
    return step * mag;
  }

  function STChart(canvas, tip) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d");
    this.tip = tip || null;
    this.wrap = canvas.parentElement;
    this.candles = [];
    this.ind = null;
    this.markers = [];
    this.view = 63;
    this.opts = { ma5: true, ma20: true, ma60: true, ma120: true, bb: false, vol: true, rsi: true, macd: true, markers: true };
    this.showLabels = true;
    this.fmt = {
      price: function (v) { return String(Math.round(v)); },
      vol: function (v) { return String(v); },
      date: function (d) { return d; },
      marker: function (m) { return m.kind; }
    };
    this.hover = -1;
    this.geo = null;
    this._raf = null;
    this._bind();
    var self = this;
    if (typeof ResizeObserver === "function") {
      this._ro = new ResizeObserver(function () { self.render(); });
      this._ro.observe(canvas);
    } else {
      window.addEventListener("resize", function () { self.render(); });
    }
  }

  STChart.prototype._bind = function () {
    var self = this;
    var cv = this.cv;

    function point(evt) {
      var r = cv.getBoundingClientRect();
      return { x: evt.clientX - r.left, y: evt.clientY - r.top };
    }

    cv.addEventListener("pointermove", function (e) {
      var p = point(e);
      self._setHover(p.x, p.y);
    });
    cv.addEventListener("pointerdown", function (e) {
      var p = point(e);
      self._setHover(p.x, p.y);
    });
    cv.addEventListener("pointerleave", function () {
      self.hover = -1;
      if (self.tip) self.tip.hidden = true;
      self.render();
    });
  };

  STChart.prototype._setHover = function (x, y) {
    var g = this.geo;
    if (!g || !this.candles.length) return;
    var rel = (x - g.padL) / g.step;
    var idx = Math.floor(rel);
    if (idx < 0 || idx >= g.count) {
      this.hover = -1;
      if (this.tip) this.tip.hidden = true;
      this.render();
      return;
    }
    var i = g.start + idx;
    if (i === this.hover) return;
    this.hover = i;
    this.render();
    this._showTip(i, x, y);
  };

  STChart.prototype._showTip = function (i, x, y) {
    if (!this.tip) return;
    var c = this.candles[i];
    var ind = this.ind;
    var prev = this.candles[i - 1];
    var chg = prev ? ((c.close - prev.close) / prev.close) * 100 : 0;
    var tone = chg >= 0 ? "up" : "down";
    var rows = [];
    rows.push('<div class="tip-head"><strong>' + this.fmt.date(c.date) + "</strong>" +
      '<span class="' + tone + '">' + (chg >= 0 ? "+" : "") + chg.toFixed(2) + "%</span></div>");
    rows.push('<div class="tip-grid">' +
      "<span>시가</span><b>" + this.fmt.price(c.open) + "</b>" +
      "<span>고가</span><b>" + this.fmt.price(c.high) + "</b>" +
      "<span>저가</span><b>" + this.fmt.price(c.low) + "</b>" +
      "<span>종가</span><b class=\"" + tone + "\">" + this.fmt.price(c.close) + "</b>" +
      "<span>거래량</span><b>" + this.fmt.vol(c.volume) + "</b>" +
      (ind && ind.rsi[i] !== null ? "<span>RSI</span><b>" + ind.rsi[i].toFixed(1) + "</b>" : "") +
      (ind && ind.macd.hist[i] !== null ? "<span>MACD</span><b class=\"" + (ind.macd.hist[i] >= 0 ? "up" : "down") + "\">" + ind.macd.hist[i].toFixed(2) + "</b>" : "") +
      "</div>");
    var ms = this.markers.filter(function (m) { return m.i === i; });
    if (ms.length) {
      rows.push('<div class="tip-markers">' + ms.map(function (m) {
        return '<span class="mk ' + m.side + '">' + (m.side === "buy" ? "▲" : "▼") + " " + this.fmt.marker(m) + "</span>";
      }, this).join("") + "</div>");
    }
    this.tip.innerHTML = rows.join("");
    this.tip.hidden = false;

    var tw = this.tip.offsetWidth || 180;
    var th = this.tip.offsetHeight || 120;
    var left = x + 18;
    if (left + tw > this.w - 8) left = Math.max(8, x - tw - 18);
    var top = Math.min(this.h - th - 8, Math.max(8, y - th / 2));
    this.tip.style.transform = "translate(" + Math.round(left) + "px," + Math.round(top) + "px)";
  };

  STChart.prototype.setData = function (data) {
    this.candles = data.candles || [];
    this.ind = data.ind || null;
    this.markers = data.markers || [];
    if (data.view) this.view = data.view;
    if (data.opts) this.opts = Object.assign(this.opts, data.opts);
    if (data.fmt) this.fmt = Object.assign(this.fmt, data.fmt);
    if (this.tip) this.tip.hidden = true;
    this.hover = -1;
    this.render();
  };

  STChart.prototype.setView = function (bars) {
    this.view = bars;
    this.hover = -1;
    if (this.tip) this.tip.hidden = true;
    this.render();
  };

  STChart.prototype.render = function () {
    var self = this;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = requestAnimationFrame(function () { self._draw(); });
  };

  STChart.prototype._draw = function () {
    var cv = this.cv, ctx = this.ctx;
    if (!cv || !ctx) return;
    var rect = cv.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    var dpr = Math.min(global.devicePixelRatio || 1, 2.5);
    var w = Math.floor(rect.width), h = Math.floor(rect.height);
    if (cv.width !== Math.floor(w * dpr) || cv.height !== Math.floor(h * dpr)) {
      cv.width = Math.floor(w * dpr);
      cv.height = Math.floor(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    this.w = w; this.h = h;

    var cText = cssVar("--muted", "#7d8ca6");
    var cText2 = cssVar("--text-2", "#aebbd0");
    var cGrid = cssVar("--border-soft", "#182234");
    var cUp = cssVar("--up", "#22c55e");
    var cDown = cssVar("--down", "#f43f5e");
    var cAccent = cssVar("--accent", "#6366f1");
    var cAccent2 = cssVar("--accent-2", "#22d3ee");
    var cGold = cssVar("--gold", "#f5b544");

    var candles = this.candles, ind = this.ind, opts = this.opts;
    if (!candles.length || !ind) {
      ctx.fillStyle = cText;
      ctx.font = "13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("데이터 없음", w / 2, h / 2);
      return;
    }

    var count = Math.min(this.view || candles.length, candles.length);
    var start = candles.length - count;
    var padL = 6, padR = 62, padT = 8, padB = 22;
    var plotW = w - padL - padR;
    var usableH = h - padT - padB;

    var showRsi = !!opts.rsi && ind.rsi;
    var showMacd = !!opts.macd && ind.macd;
    var volH = opts.vol ? Math.max(34, Math.round(usableH * 0.16)) : 0;
    var rsiH = showRsi ? Math.max(38, Math.round(usableH * 0.15)) : 0;
    var macdH = showMacd ? Math.max(38, Math.round(usableH * 0.15)) : 0;
    var gap = 12;
    var priceH = usableH - volH - rsiH - macdH - gap * ((volH ? 1 : 0) + (rsiH ? 1 : 0) + (macdH ? 1 : 0));

    var priceTop = padT;
    var priceBottom = priceTop + priceH;
    var y = priceBottom;
    var volTop = 0, rsiTop = 0, macdTop = 0;
    if (volH) { y += gap; volTop = y; y += volH; }
    if (rsiH) { y += gap; rsiTop = y; y += rsiH; }
    if (macdH) { y += gap; macdTop = y; y += macdH; }

    var step = plotW / count;
    var bodyW = Math.max(1.2, Math.min(16, step * 0.62));

    /* ---------- scales ---------- */
    var lo = Infinity, hi = -Infinity;
    for (var i = start; i < candles.length; i++) {
      lo = Math.min(lo, candles[i].low);
      hi = Math.max(hi, candles[i].high);
      var extra = [ind.ma5[i], ind.ma20[i], ind.ma60[i], ind.ma120[i]];
      if (opts.bb) extra.push(ind.bb.upper[i], ind.bb.lower[i]);
      for (var e = 0; e < extra.length; e++) {
        var v = extra[e];
        if (v !== null && v !== undefined) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
      }
    }
    var pad = (hi - lo) * 0.06 || hi * 0.02 || 1;
    var pMin = lo - pad, pMax = hi + pad;
    var pRange = pMax - pMin || 1;

    function xAt(i) { return padL + (i - start + 0.5) * step; }
    function yPrice(v) { return priceTop + priceH - ((v - pMin) / pRange) * priceH; }

    /* ---------- price grid + axis labels ---------- */
    ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    var pStep = niceStep(pRange, 5);
    var pStart = Math.ceil(pMin / pStep) * pStep;
    ctx.strokeStyle = cGrid;
    ctx.lineWidth = 1;
    for (var pv = pStart; pv <= pMax; pv += pStep) {
      var yy = Math.round(yPrice(pv)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(padL, yy);
      ctx.lineTo(padL + plotW, yy);
      ctx.stroke();
      ctx.fillStyle = cText;
      ctx.fillText(this.fmt.price(pv), padL + plotW + 6, yy);
    }

    /* ---------- time grid ---------- */
    var ticks = Math.max(3, Math.min(6, Math.floor(plotW / 90)));
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (var t = 0; t < ticks; t++) {
      var idx = start + Math.round((count - 1) * (t / (ticks - 1 || 1)));
      var xg = Math.round(xAt(idx)) + 0.5;
      ctx.strokeStyle = cGrid;
      ctx.beginPath();
      ctx.moveTo(xg, priceTop);
      ctx.lineTo(xg, h - padB);
      ctx.stroke();
      var ld = candles[idx].date.slice(5).replace("-", "/");
      ctx.fillStyle = cText;
      ctx.fillText(ld, Math.min(w - padR + 40, Math.max(padL + 16, xg)), h - padB + 6);
    }

    /* ---------- Bollinger band ---------- */
    if (opts.bb) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, priceTop, plotW, priceH);
      ctx.clip();
      ctx.beginPath();
      var first = true;
      for (var b1 = start; b1 < candles.length; b1++) {
        if (ind.bb.upper[b1] === null) continue;
        if (first) { ctx.moveTo(xAt(b1), yPrice(ind.bb.upper[b1])); first = false; }
        else ctx.lineTo(xAt(b1), yPrice(ind.bb.upper[b1]));
      }
      for (var b2 = candles.length - 1; b2 >= start; b2--) {
        if (ind.bb.lower[b2] === null) continue;
        ctx.lineTo(xAt(b2), yPrice(ind.bb.lower[b2]));
      }
      ctx.closePath();
      ctx.fillStyle = "rgba(99,102,241,.10)";
      ctx.fill();
      ctx.strokeStyle = "rgba(139,156,255,.55)";
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1;
      [ind.bb.upper, ind.bb.lower].forEach(function (arr) {
        var began = false;
        ctx.beginPath();
        for (var k = start; k < candles.length; k++) {
          if (arr[k] === null) continue;
          if (!began) { ctx.moveTo(xAt(k), yPrice(arr[k])); began = true; }
          else ctx.lineTo(xAt(k), yPrice(arr[k]));
        }
        ctx.stroke();
      });
      ctx.setLineDash([]);
      var midBegan = false;
      ctx.beginPath();
      for (var b3 = start; b3 < candles.length; b3++) {
        if (ind.bb.mid[b3] === null) continue;
        if (!midBegan) { ctx.moveTo(xAt(b3), yPrice(ind.bb.mid[b3])); midBegan = true; }
        else ctx.lineTo(xAt(b3), yPrice(ind.bb.mid[b3]));
      }
      ctx.strokeStyle = "rgba(139,156,255,.35)";
      ctx.stroke();
      ctx.restore();
    }

    /* ---------- candles ---------- */
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, priceTop - 2, plotW, priceH + 4);
    ctx.clip();
    for (var c1 = start; c1 < candles.length; c1++) {
      var c = candles[c1];
      var up = c.close >= c.open;
      var col = up ? cUp : cDown;
      var xc = xAt(c1);
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = Math.max(1, Math.min(2, bodyW * 0.18));
      ctx.beginPath();
      ctx.moveTo(Math.round(xc) + 0.5, yPrice(c.high));
      ctx.lineTo(Math.round(xc) + 0.5, yPrice(c.low));
      ctx.stroke();
      var yO = yPrice(c.open), yC = yPrice(c.close);
      var top = Math.min(yO, yC);
      var bh = Math.max(1, Math.abs(yC - yO));
      if (bodyW <= 2.4) {
        ctx.fillRect(xc - bodyW / 2, top, bodyW, bh);
      } else if (up) {
        ctx.fillRect(xc - bodyW / 2, top, bodyW, bh);
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = col;
        ctx.fillRect(xc - bodyW / 2, top, bodyW, bh);
        ctx.globalAlpha = 1;
      } else {
        ctx.fillRect(xc - bodyW / 2, top, bodyW, bh);
      }
    }
    ctx.restore();

    /* ---------- MA lines ---------- */
    var mas = [
      { on: opts.ma5, arr: ind.ma5, color: cGold, width: 1.4 },
      { on: opts.ma20, arr: ind.ma20, color: cAccent, width: 1.4 },
      { on: opts.ma60, arr: ind.ma60, color: cAccent2, width: 1.3 },
      { on: opts.ma120, arr: ind.ma120, color: "#a78bfa", width: 1.2 }
    ];
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, priceTop, plotW, priceH);
    ctx.clip();
    mas.forEach(function (m) {
      if (!m.on || !m.arr) return;
      ctx.beginPath();
      var began = false;
      for (var k = start; k < candles.length; k++) {
        var v = m.arr[k];
        if (v === null || v === undefined) { began = false; continue; }
        if (!began) { ctx.moveTo(xAt(k), yPrice(v)); began = true; }
        else ctx.lineTo(xAt(k), yPrice(v));
      }
      ctx.strokeStyle = m.color;
      ctx.lineWidth = m.width;
      ctx.lineJoin = "round";
      ctx.stroke();
    });
    ctx.restore();

    /* ---------- BUY / SELL signal markers ---------- */
    if (opts.markers) {
      var used = {};
      var lastLabelI = -99;
      var showLabels = this.showLabels !== false;
      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, priceTop - 26, plotW, priceH + 52);
      ctx.clip();
      this.markers.forEach(function (m) {
        if (m.i < start || m.i >= candles.length) return;
        var cm = candles[m.i];
        var xm = xAt(m.i);
        var size = Math.max(4, Math.min(6, step * 0.32));
        var labelY;
        ctx.beginPath();
        if (m.side === "buy") {
          var yLow = yPrice(cm.low) + 6;
          ctx.moveTo(xm, yLow);
          ctx.lineTo(xm - size, yLow + size * 1.7);
          ctx.lineTo(xm + size, yLow + size * 1.7);
          ctx.closePath();
          ctx.fillStyle = cUp;
          labelY = yLow + size * 1.7 + 2;
        } else {
          var yHigh = yPrice(cm.high) - 6;
          ctx.moveTo(xm, yHigh);
          ctx.lineTo(xm - size, yHigh - size * 1.7);
          ctx.lineTo(xm + size, yHigh - size * 1.7);
          ctx.closePath();
          ctx.fillStyle = cDown;
          labelY = yHigh - size * 1.7 - 2;
        }
        ctx.fill();
        /* BUY / SELL labels are only drawn when bars are wide enough and
           the label does not collide with a neighbouring one */
        if (!used[m.i] && step >= 8 && (m.i - lastLabelI) >= 3 && showLabels) {
          used[m.i] = true;
          lastLabelI = m.i;
          var txt = m.text || (m.side === "buy" ? "BUY" : "SELL");
          ctx.font = "600 9.5px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          var tw = ctx.measureText(txt).width;
          var bx = xm - tw / 2 - 3;
          var by = m.side === "buy" ? labelY + 1 : labelY - 14;
          ctx.fillStyle = m.side === "buy" ? "rgba(34,197,94,.18)" : "rgba(244,63,94,.18)";
          ctx.beginPath();
          ctx.rect(bx, by, tw + 6, 13);
          ctx.fill();
          ctx.fillStyle = m.side === "buy" ? cUp : cDown;
          ctx.fillText(txt, xm, by + 7);
        }
      });
      ctx.restore();
    }

    /* ---------- last price line ---------- */
    var lastC = candles[candles.length - 1];
    var lastY = Math.round(yPrice(lastC.close)) + 0.5;
    var lastUp = lastC.close >= lastC.open;
    ctx.save();
    ctx.strokeStyle = lastUp ? cUp : cDown;
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, lastY);
    ctx.lineTo(padL + plotW, lastY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = lastUp ? cUp : cDown;
    ctx.fillRect(padL + plotW + 2, lastY - 8, padR - 6, 16);
    ctx.fillStyle = "#fff";
    ctx.font = "10.5px ui-monospace, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(this.fmt.price(lastC.close), padL + plotW + 6, lastY);
    ctx.restore();

    /* ---------- volume pane ---------- */
    if (volH) {
      var vMax = 0;
      for (var v1 = start; v1 < candles.length; v1++) vMax = Math.max(vMax, candles[v1].volume);
      vMax = vMax || 1;
      ctx.strokeStyle = cGrid;
      ctx.beginPath();
      ctx.moveTo(padL, Math.round(volTop) + 0.5);
      ctx.lineTo(padL + plotW, Math.round(volTop) + 0.5);
      ctx.stroke();
      for (var v2 = start; v2 < candles.length; v2++) {
        var cvv = candles[v2];
        var vh = Math.max(1, (cvv.volume / vMax) * (volH - 4));
        ctx.fillStyle = cvv.close >= cvv.open ? cUp : cDown;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(xAt(v2) - bodyW / 2, volTop + volH - vh, Math.max(1, bodyW), vh);
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = cText;
      ctx.font = "10px ui-monospace, Menlo, monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("VOL", padL + 2, volTop + 1);
      ctx.textAlign = "right";
      ctx.fillText(this.fmt.vol(vMax), padL + plotW, volTop + 1);
    }

    /* ---------- RSI pane ---------- */
    if (rsiH) {
      var rTop = rsiTop, rH = rsiH;
      function yRsi(v) { return rTop + rH - (Math.max(0, Math.min(100, v)) / 100) * rH; }
      ctx.strokeStyle = cGrid;
      ctx.beginPath();
      ctx.moveTo(padL, Math.round(rTop) + 0.5);
      ctx.lineTo(padL + plotW, Math.round(rTop) + 0.5);
      ctx.stroke();
      /* 30 / 70 guides */
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = "rgba(245,181,68,.45)";
      ctx.beginPath();
      ctx.moveTo(padL, yRsi(70));
      ctx.lineTo(padL + plotW, yRsi(70));
      ctx.stroke();
      ctx.strokeStyle = "rgba(34,211,238,.4)";
      ctx.beginPath();
      ctx.moveTo(padL, yRsi(30));
      ctx.lineTo(padL + plotW, yRsi(30));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      var rBegan = false;
      for (var r1 = start; r1 < candles.length; r1++) {
        var rv = ind.rsi[r1];
        if (rv === null) { rBegan = false; continue; }
        if (!rBegan) { ctx.moveTo(xAt(r1), yRsi(rv)); rBegan = true; }
        else ctx.lineTo(xAt(r1), yRsi(rv));
      }
      ctx.strokeStyle = "#c084fc";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = cText;
      ctx.font = "10px ui-monospace, Menlo, monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("RSI 14", padL + 2, rTop + 1);
      var lastRsi = ind.rsi[candles.length - 1];
      if (lastRsi !== null) {
        ctx.textAlign = "right";
        ctx.fillText(lastRsi.toFixed(1), padL + plotW, rTop + 1);
      }
    }

    /* ---------- MACD pane ---------- */
    if (macdH) {
      var mTop = macdTop, mH = macdH;
      var mMax = 0;
      for (var m1 = start; m1 < candles.length; m1++) {
        mMax = Math.max(mMax, Math.abs(ind.macd.macd[m1] || 0), Math.abs(ind.macd.signal[m1] || 0), Math.abs(ind.macd.hist[m1] || 0));
      }
      mMax = mMax || 1;
      function yMacd(v) { return mTop + mH / 2 - (v / mMax) * (mH / 2 - 3); }
      ctx.strokeStyle = cGrid;
      ctx.beginPath();
      ctx.moveTo(padL, Math.round(mTop) + 0.5);
      ctx.lineTo(padL + plotW, Math.round(mTop) + 0.5);
      ctx.stroke();
      ctx.strokeStyle = "rgba(125,140,166,.35)";
      ctx.beginPath();
      ctx.moveTo(padL, Math.round(mTop + mH / 2) + 0.5);
      ctx.lineTo(padL + plotW, Math.round(mTop + mH / 2) + 0.5);
      ctx.stroke();
      for (var m2 = start; m2 < candles.length; m2++) {
        var hv = ind.macd.hist[m2];
        if (hv === null) continue;
        var y0 = yMacd(0), y1 = yMacd(hv);
        ctx.fillStyle = hv >= 0 ? cUp : cDown;
        ctx.globalAlpha = 0.6;
        ctx.fillRect(xAt(m2) - bodyW / 2, Math.min(y0, y1), Math.max(1, bodyW), Math.max(1, Math.abs(y1 - y0)));
        ctx.globalAlpha = 1;
      }
      [ind.macd.macd, ind.macd.signal].forEach(function (arr, ix) {
        ctx.beginPath();
        var began = false;
        for (var k = start; k < candles.length; k++) {
          if (arr[k] === null) { began = false; continue; }
          if (!began) { ctx.moveTo(xAt(k), yMacd(arr[k])); began = true; }
          else ctx.lineTo(xAt(k), yMacd(arr[k]));
        }
        ctx.strokeStyle = ix === 0 ? cAccent2 : cGold;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });
      ctx.fillStyle = cText;
      ctx.font = "10px ui-monospace, Menlo, monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("MACD 12,26,9", padL + 2, mTop + 1);
    }

    this.geo = { start: start, count: count, step: step, padL: padL };

    /* ---------- crosshair ---------- */
    if (this.hover >= start && this.hover < candles.length) {
      var hx = Math.round(xAt(this.hover)) + 0.5;
      var hc = candles[this.hover];
      var hy = Math.round(yPrice(hc.close)) + 0.5;
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = "rgba(174,187,208,.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, priceTop);
      ctx.lineTo(hx, h - padB);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(padL, hy);
      ctx.lineTo(padL + plotW, hy);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = cssVar("--surface-3", "#1b2436");
      ctx.strokeStyle = cssVar("--border", "#1f2a3d");
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(padL + plotW + 1, hy - 9, padR - 4, 18, 4) : ctx.rect(padL + plotW + 1, hy - 9, padR - 4, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = cText2;
      ctx.font = "10.5px ui-monospace, Menlo, monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(this.fmt.price(hc.close), padL + plotW + 5, hy);
    }
  };

  global.STChart = STChart;
})(typeof window !== "undefined" ? window : globalThis);
