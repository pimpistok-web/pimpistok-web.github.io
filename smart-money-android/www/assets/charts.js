/* ============================================================
   스마트 가계부 · 차계부 올인원 — 차트 모듈 (외부 CDN 없이 SVG 자체 렌더링)
   - 도넛 차트, 일별 막대 차트, 월별 유류비·연비 추이 차트
   ============================================================ */
(function () {
  'use strict';
  var fmt = function (n) { return Math.round(Number(n) || 0).toLocaleString('ko-KR'); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  function empty(msg) {
    return '<div class="chart-empty"><span>📊</span><p>' + esc(msg || '아직 보여줄 데이터가 없어요') + '</p></div>';
  }

  /* ---------- 도넛 차트 ---------- */
  function donut(items, centerTop, centerValue) {
    var list = (items || []).filter(function (x) { return x.value > 0; });
    var total = list.reduce(function (a, b) { return a + b.value; }, 0);
    if (!total) return empty('이번 달 지출이 아직 없어요');
    var R = 66, C = 2 * Math.PI * R, cx = 92, cy = 92;
    var acc = 0;
    var segs = list.map(function (it) {
      var frac = it.value / total;
      var len = frac * C;
      var gap = list.length > 1 ? Math.min(3, len * 0.15) : 0;
      var seg = Math.max(0.5, len - gap);
      var s = '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="none" stroke="' + it.color + '" stroke-width="24" ' +
        'stroke-dasharray="' + seg.toFixed(2) + ' ' + (C - seg).toFixed(2) + '" stroke-dashoffset="' + (-acc + gap / 2).toFixed(2) + '" ' +
        'transform="rotate(-90 ' + cx + ' ' + cy + ')" stroke-linecap="butt"><title>' + esc(it.label) + ' ' + fmt(it.value) + '원 (' + (frac * 100).toFixed(1) + '%)</title></circle>';
      acc += len;
      return s;
    }).join('');
    return '<svg class="donut-svg" viewBox="0 0 184 184" role="img" aria-label="카테고리별 지출 도넛 차트">' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="none" stroke="var(--chart-track)" stroke-width="24"></circle>' +
      segs +
      '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" class="donut-top">' + esc(centerTop || '총 지출') + '</text>' +
      '<text x="' + cx + '" y="' + (cy + 14) + '" text-anchor="middle" class="donut-val">' + esc(centerValue || fmt(total) + '원') + '</text>' +
      '</svg>';
  }

  /* ---------- 일별 지출 막대 차트 ---------- */
  function dailyBars(days, opts) {
    opts = opts || {};
    var list = days || [];
    var max = Math.max.apply(null, list.map(function (d) { return d.value || 0; }).concat([1]));
    var W = 360, H = 132, top = 22, bottom = 114;
    var n = list.length || 1;
    var slot = W / n;
    var bw = Math.max(3, Math.min(14, slot * 0.58));
    var bars = '';
    var maxIdx = -1;
    list.forEach(function (d, i) { if ((d.value || 0) > 0 && (maxIdx < 0 || d.value > list[maxIdx].value)) maxIdx = i; });
    list.forEach(function (d, i) {
      var v = d.value || 0;
      var h = v > 0 ? Math.max(2, (v / max) * (bottom - top)) : 0;
      var x = i * slot + (slot - bw) / 2;
      var y = bottom - h;
      var isToday = !!d.isToday;
      var isPeak = i === maxIdx;
      var color = isToday ? 'var(--primary)' : isPeak ? 'var(--primary-soft)' : 'var(--bar-soft)';
      bars += '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="' + Math.min(3, bw / 2).toFixed(1) + '" fill="' + color + '">' +
        '<title>' + (d.label || (d.day + '일')) + ' · ' + fmt(v) + '원</title></rect>';
      if ((i + 1) % 5 === 0 || i === 0) {
        bars += '<text x="' + (i * slot + slot / 2).toFixed(1) + '" y="' + (bottom + 13) + '" text-anchor="middle" class="axis-txt">' + (d.axis != null ? d.axis : (d.day || (i + 1))) + '</text>';
      }
    });
    var peak = maxIdx >= 0 ? list[maxIdx] : null;
    var peakLabel = peak ? '<text x="' + W + '" y="12" text-anchor="end" class="peak-txt">최고 ' + esc((peak.label || peak.day + '일')) + ' · ' + fmt(peak.value) + '원</text>' : '';
    return '<svg class="bar-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="일별 지출 막대 차트">' +
      '<line x1="0" y1="' + bottom + '" x2="' + W + '" y2="' + bottom + '" stroke="var(--chart-track)" stroke-width="1"/>' +
      '<line x1="0" y1="' + top + '" x2="' + W + '" y2="' + top + '" stroke="var(--chart-track)" stroke-width="1" stroke-dasharray="3 4" opacity=".6"/>' +
      peakLabel + bars + '</svg>';
  }

  /* ---------- 월별 유류비 · 연비 추이 ---------- */
  function fuelTrend(months) {
    var list = months || [];
    var hasData = list.some(function (m) { return (m.cost || 0) > 0 || (m.kmPerL || 0) > 0; });
    if (!hasData) return empty('주유 기록을 넣으면 월별 유류비·연비 추이가 그려져요');
    var W = 360, H = 196, top = 34, bottom = 142, left = 6, right = 6;
    var n = list.length || 1;
    var slot = (W - left - right) / n;
    var bw = Math.min(30, slot * 0.44);
    var maxCost = Math.max.apply(null, list.map(function (m) { return m.cost || 0; }).concat([1]));
    var maxEff = Math.max.apply(null, list.map(function (m) { return m.kmPerL || 0; }).concat([5]));
    maxEff = Math.ceil(maxEff * 1.25);
    var bars = '', linePts = [], dots = '', labels = '';
    list.forEach(function (m, i) {
      var cx = left + i * slot + slot / 2;
      var cost = m.cost || 0;
      var h = cost > 0 ? Math.max(3, (cost / maxCost) * (bottom - top)) : 0;
      var y = bottom - h;
      bars += '<rect x="' + (cx - bw / 2).toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="5" fill="var(--fuel-bar)">' +
        '<title>' + esc(m.label) + ' · 유류비 ' + fmt(cost) + '원' + (m.kmPerL ? ' · 연비 ' + m.kmPerL.toFixed(1) + ' km/L' : '') + '</title></rect>';
      labels += '<text x="' + cx.toFixed(1) + '" y="' + (bottom + 16) + '" text-anchor="middle" class="axis-txt">' + esc(m.label) + '</text>';
      if (m.kmPerL && m.kmPerL > 0) {
        var ey = bottom - (m.kmPerL / maxEff) * (bottom - top);
        linePts.push([cx, ey]);
        dots += '<circle cx="' + cx.toFixed(1) + '" cy="' + ey.toFixed(1) + '" r="4" fill="var(--card)" stroke="var(--eff-line)" stroke-width="2.5"/>' +
          '<text x="' + cx.toFixed(1) + '" y="' + (ey - 8).toFixed(1) + '" text-anchor="middle" class="eff-txt">' + m.kmPerL.toFixed(1) + '</text>';
      }
      if (cost > 0 && h >= 18) {
        labels += '<text x="' + cx.toFixed(1) + '" y="' + (bottom - 5).toFixed(1) + '" text-anchor="middle" class="cost-txt inside">' + (cost >= 10000 ? Math.round(cost / 1000) + '천' : fmt(cost)) + '</text>';
      }
    });
    var poly = linePts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
    var legend = '<g class="legend-g">' +
      '<rect x="' + left + '" y="8" width="10" height="10" rx="2" fill="var(--fuel-bar)"></rect>' +
      '<text x="' + (left + 14) + '" y="17" class="legend-txt">월 유류비(원)</text>' +
      '<line x1="' + (left + 96) + '" y1="13" x2="' + (left + 112) + '" y2="13" stroke="var(--eff-line)" stroke-width="2.5"></line>' +
      '<circle cx="' + (left + 104) + '" cy="13" r="3.5" fill="var(--card)" stroke="var(--eff-line)" stroke-width="2"></circle>' +
      '<text x="' + (left + 116) + '" y="17" class="legend-txt">평균 연비(km/L)</text>' +
      '</g>';
    return '<svg class="fuel-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="월별 유류비와 연비 추이 차트">' +
      legend +
      '<line x1="' + left + '" y1="' + bottom + '" x2="' + (W - right) + '" y2="' + bottom + '" stroke="var(--chart-track)" stroke-width="1"/>' +
      '<line x1="' + left + '" y1="' + top + '" x2="' + (W - right) + '" y2="' + top + '" stroke="var(--chart-track)" stroke-width="1" stroke-dasharray="3 4" opacity=".55"/>' +
      bars +
      (poly ? '<polyline points="' + poly + '" fill="none" stroke="var(--eff-line)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' : '') +
      dots + labels + '</svg>';
  }

  /* ---------- 연간 대시보드: 12개월 수입·지출 막대 + 순저축 선 ---------- */
  function annualBars(months, activeKey) {
    var list = months || [];
    var maxV = 0, minV = 0;
    list.forEach(function (m) {
      maxV = Math.max(maxV, m.income || 0, m.expense || 0);
      minV = Math.min(minV, m.balance || 0);
    });
    if (maxV <= 0 && minV >= 0) return empty('올해 기록이 아직 없어요');
    var W = 360, H = 206, top = 32, bottom = 172, left = 6, right = 6;
    var span = (maxV - minV) || 1;
    function yv(v) { return bottom - ((v - minV) / span) * (bottom - top); }
    var y0 = yv(0);
    var slot = (W - left - right) / (list.length || 12);
    var bw = Math.max(4, Math.min(9, slot * 0.34));
    var bars = '', labels = '', dots = '', netPts = [];
    list.forEach(function (m, i) {
      var cx = left + i * slot + slot / 2;
      var inc = m.income || 0, exp = m.expense || 0, bal = m.balance || 0;
      var isActive = activeKey && m.key === activeKey;
      if (isActive) {
        bars += '<rect x="' + (left + i * slot + 0.5).toFixed(1) + '" y="' + (top - 4) + '" width="' + (slot - 1).toFixed(1) + '" height="' + (bottom - top + 4) + '" rx="4" fill="var(--sel)"></rect>';
      }
      if (inc > 0) {
        var yI = yv(inc);
        bars += '<rect x="' + (cx - bw - 0.8).toFixed(1) + '" y="' + yI.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1.5, y0 - yI).toFixed(1) + '" rx="2" fill="var(--green)" opacity=".82"><title>' + esc(m.label) + ' 수입 ' + fmt(inc) + '원</title></rect>';
      }
      if (exp > 0) {
        var yE = yv(exp);
        bars += '<rect x="' + (cx + 0.8).toFixed(1) + '" y="' + yE.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1.5, y0 - yE).toFixed(1) + '" rx="2" fill="var(--red)" opacity=".78"><title>' + esc(m.label) + ' 지출 ' + fmt(exp) + '원</title></rect>';
      }
      labels += '<text x="' + cx.toFixed(1) + '" y="' + (bottom + 15) + '" text-anchor="middle" class="axis-txt' + (isActive ? ' active-month' : '') + '">' + esc(m.label.replace('월', '')) + '</text>';
      if (inc > 0 || exp > 0) {
        var by = yv(bal);
        netPts.push([cx, by]);
        dots += '<circle cx="' + cx.toFixed(1) + '" cy="' + by.toFixed(1) + '" r="3.2" fill="var(--card)" stroke="var(--violet)" stroke-width="2"><title>' + esc(m.label) + ' 순저축 ' + fmt(bal) + '원</title></circle>';
      }
    });
    var poly = netPts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
    var legend = '<g class="legend-g">' +
      '<rect x="' + left + '" y="8" width="10" height="10" rx="2" fill="var(--green)" opacity=".82"></rect>' +
      '<text x="' + (left + 14) + '" y="17" class="legend-txt">수입</text>' +
      '<rect x="' + (left + 46) + '" y="8" width="10" height="10" rx="2" fill="var(--red)" opacity=".78"></rect>' +
      '<text x="' + (left + 60) + '" y="17" class="legend-txt">지출</text>' +
      '<line x1="' + (left + 92) + '" y1="13" x2="' + (left + 108) + '" y2="13" stroke="var(--violet)" stroke-width="2.5"></line>' +
      '<circle cx="' + (left + 100) + '" cy="13" r="3.2" fill="var(--card)" stroke="var(--violet)" stroke-width="2"></circle>' +
      '<text x="' + (left + 112) + '" y="17" class="legend-txt">순저축</text></g>';
    return '<svg class="fuel-svg annual-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="연간 월별 수입·지출·순저축 추이 차트">' +
      legend +
      '<line x1="' + left + '" y1="' + y0.toFixed(1) + '" x2="' + (W - right) + '" y2="' + y0.toFixed(1) + '" stroke="var(--chart-track)" stroke-width="1.2"/>' +
      '<line x1="' + left + '" y1="' + top + '" x2="' + (W - right) + '" y2="' + top + '" stroke="var(--chart-track)" stroke-width="1" stroke-dasharray="3 4" opacity=".55"/>' +
      bars +
      (poly ? '<polyline points="' + poly + '" fill="none" stroke="var(--violet)" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round"/>' : '') +
      dots + labels + '</svg>';
  }

  window.MoneyCharts = { donut: donut, dailyBars: dailyBars, fuelTrend: fuelTrend, annualBars: annualBars, empty: empty };
})();
