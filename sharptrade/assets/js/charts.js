/* =========================================================
   SharpTrade — dependency-free SVG charts
   Charts.bars(el, data, opts) / Charts.line(el, points, opts)
   ========================================================= */
(function () {
  "use strict";

  var uid = 0;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function niceMax(v) {
    if (v <= 0) return 1;
    var mag = Math.pow(10, Math.floor(Math.log10(v)));
    var norm = v / mag;
    var step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
    return step * mag;
  }

  function emptyBox(text) {
    return '<div class="empty">' + esc(text) + "</div>";
  }

  /* ---------------- Bar chart ---------------- */
  function bars(el, data, opts) {
    if (!el) return;
    opts = opts || {};
    var fmt = opts.fmt || function (v) { return String(Math.round(v)); };
    var emptyText = opts.emptyText || "No data";
    if (!data || !data.length) { el.innerHTML = emptyBox(emptyText); return; }

    var W = 640, H = 224;
    var padL = 58, padR = 14, padT = 16, padB = 30;
    var iw = W - padL - padR;
    var ih = H - padT - padB;

    var values = data.map(function (d) { return d.value; });
    var maxV = Math.max.apply(null, values.concat([0]));
    var minV = Math.min.apply(null, values.concat([0]));
    var top = niceMax(Math.max(maxV, 0.0001));
    var bottom = minV < 0 ? -niceMax(Math.abs(minV)) : 0;
    var span = top - bottom || 1;

    function y(v) { return padT + ih - ((v - bottom) / span) * ih; }

    var n = data.length;
    var slot = iw / n;
    var barW = Math.min(46, slot * 0.56);
    var zeroY = y(0);
    var id = "st" + (++uid);

    /* grid lines */
    var grid = "";
    var ticks = 4;
    for (var i = 0; i <= ticks; i++) {
      var v = bottom + (span * i) / ticks;
      var yy = y(v);
      var isZero = Math.abs(v) < span * 0.001;
      grid += '<line x1="' + padL + '" y1="' + yy.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yy.toFixed(1) +
        '" stroke="' + (isZero ? "rgba(148,163,184,.45)" : "rgba(148,163,184,.14)") + '" stroke-width="1"' +
        (isZero ? ' stroke-dasharray="3 3"' : "") + "/>";
      grid += '<text x="' + (padL - 9) + '" y="' + (yy + 3.5).toFixed(1) +
        '" text-anchor="end" font-size="10.5" fill="rgba(148,163,184,.85)" font-family="ui-monospace, monospace">' +
        esc(fmt(v, true)) + "</text>";
    }

    /* bars */
    var body = "";
    data.forEach(function (d, idx) {
      var val = d.value || 0;
      var x = padL + slot * idx + (slot - barW) / 2;
      var yv = y(val);
      var h = Math.abs(yv - zeroY);
      if (h < 1.5) h = 1.5;
      var yTop = val >= 0 ? Math.min(yv, zeroY) : zeroY;
      var grad = val >= 0 ? "url(#barUp" + id + ")" : "url(#" + id + "Down)";
      body += '<g class="bar-g" style="cursor:default">' +
        '<title>' + esc(d.label) + " · " + esc(fmt(val)) + "</title>" +
        '<rect x="' + x.toFixed(1) + '" y="' + yTop.toFixed(1) + '" width="' + barW.toFixed(1) +
        '" height="' + h.toFixed(1) + '" rx="' + Math.min(7, barW / 2.6).toFixed(1) + '" fill="' + grad + '"/>' +
        "</g>";
      body += '<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (H - padB + 15) +
        '" text-anchor="middle" font-size="10.5" fill="rgba(148,163,184,.9)" font-family="Inter, sans-serif">' +
        esc(d.label) + "</text>";
    });

    el.innerHTML =
      '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' +
      esc(opts.ariaLabel || "bar chart") + '">' +
      "<defs>" +
      '<linearGradient id="barUp' + id + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#34d399"/><stop offset="100%" stop-color="#059669"/></linearGradient>' +
      '<linearGradient id="' + id + 'Down" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#fb7185"/><stop offset="100%" stop-color="#e11d48"/></linearGradient>' +
      "</defs>" + grid + body + "</svg>";
  }

  /* ---------------- Line / area chart ---------------- */
  function line(el, points, opts) {
    if (!el) return;
    opts = opts || {};
    var fmt = opts.fmt || function (v) { return String(Math.round(v)); };
    var emptyText = opts.emptyText || "No data";
    if (!points || points.length < 2) { el.innerHTML = emptyBox(emptyText); return; }

    var W = 640, H = 224;
    var padL = 58, padR = 16, padT = 16, padB = 30;
    var iw = W - padL - padR;
    var ih = H - padT - padB;

    var vals = points.map(function (p) { return p.value; });
    var maxV = Math.max.apply(null, vals);
    var minV = Math.min.apply(null, vals);
    if (maxV === minV) { maxV = minV + 1; }
    var padV = (maxV - minV) * 0.12;
    var top = maxV + padV;
    var bottom = minV - padV;
    if (minV >= 0 && bottom < 0) bottom = 0;
    var span = top - bottom || 1;

    function x(i) { return padL + (iw * i) / (points.length - 1); }
    function y(v) { return padT + ih - ((v - bottom) / span) * ih; }

    /* smooth-ish path (monotone-lite via midpoint beziers) */
    var d = "M " + x(0).toFixed(1) + " " + y(points[0].value).toFixed(1);
    for (var i = 0; i < points.length - 1; i++) {
      var x0 = x(i), y0 = y(points[i].value);
      var x1 = x(i + 1), y1 = y(points[i + 1].value);
      var cx = (x0 + x1) / 2;
      d += " C " + cx.toFixed(1) + " " + y0.toFixed(1) + ", " + cx.toFixed(1) + " " + y1.toFixed(1) +
        ", " + x1.toFixed(1) + " " + y1.toFixed(1);
    }
    var area = d + " L " + x(points.length - 1).toFixed(1) + " " + (H - padB) + " L " + x(0).toFixed(1) + " " + (H - padB) + " Z";

    var grid = "";
    for (var t = 0; t <= 4; t++) {
      var v = bottom + (span * t) / 4;
      var yy = y(v);
      grid += '<line x1="' + padL + '" y1="' + yy.toFixed(1) + '" x2="' + (W - padR) + '" y2="' + yy.toFixed(1) +
        '" stroke="rgba(148,163,184,.14)" stroke-width="1"/>';
      grid += '<text x="' + (padL - 9) + '" y="' + (yy + 3.5).toFixed(1) +
        '" text-anchor="end" font-size="10.5" fill="rgba(148,163,184,.85)" font-family="ui-monospace, monospace">' +
        esc(fmt(v, true)) + "</text>";
    }

    /* zero baseline if it falls inside range */
    var zeroLine = "";
    if (bottom < 0 && top > 0) {
      zeroLine = '<line x1="' + padL + '" y1="' + y(0).toFixed(1) + '" x2="' + (W - padR) + '" y2="' + y(0).toFixed(1) +
        '" stroke="rgba(148,163,184,.4)" stroke-width="1" stroke-dasharray="3 3"/>';
    }

    var dots = "";
    var step = Math.max(1, Math.ceil((points.length - 1) / 14));
    points.forEach(function (p, idx) {
      if (idx !== 0 && idx !== points.length - 1 && idx % step !== 0) return;
      var isLast = idx === points.length - 1;
      dots += '<g><title>' + esc((p.date || p.label || "") + " · " + fmt(p.value)) + "</title>" +
        '<circle cx="' + x(idx).toFixed(1) + '" cy="' + y(p.value).toFixed(1) + '" r="' + (isLast ? 4.5 : 2.8) +
        '" fill="' + (isLast ? "#22d3ee" : "#6366f1") + '" stroke="rgba(7,10,16,.7)" stroke-width="' + (isLast ? 2 : 1) + '"/>' +
        (isLast ? '<circle cx="' + x(idx).toFixed(1) + '" cy="' + y(p.value).toFixed(1) + '" r="9" fill="#22d3ee" opacity=".18"/>' : "") +
        "</g>";
    });

    var xLabels = "";
    var labelIdx = [0, Math.floor((points.length - 1) / 2), points.length - 1];
    labelIdx.forEach(function (idx) {
      var p = points[idx];
      var lbl = p.date ? p.date.slice(5).replace("-", "/") : p.label;
      xLabels += '<text x="' + x(idx).toFixed(1) + '" y="' + (H - padB + 15) +
        '" text-anchor="' + (idx === 0 ? "start" : idx === points.length - 1 ? "end" : "middle") +
        '" font-size="10.5" fill="rgba(148,163,184,.9)" font-family="Inter, sans-serif">' + esc(lbl) + "</text>";
    });

    var id = "ln" + (++uid);
    el.innerHTML =
      '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' +
      esc(opts.ariaLabel || "line chart") + '">' +
      "<defs>" +
      '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#6366f1" stop-opacity=".38"/>' +
      '<stop offset="100%" stop-color="#6366f1" stop-opacity="0"/></linearGradient>' +
      "</defs>" +
      grid + zeroLine +
      '<path d="' + area + '" fill="url(#' + id + ')"/>' +
      '<path d="' + d + '" fill="none" stroke="#818cf8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
      dots + xLabels + "</svg>";
  }

  window.Charts = { bars: bars, line: line };
})();
