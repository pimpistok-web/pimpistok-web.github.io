/* =========================================================
   해루질 올인원 — API · 계산 레이어
   Open-Meteo Forecast / Marine (CORS 지원, API 키 불필요)
   ========================================================= */
window.HJ_API = (function () {
  "use strict";

  var TZ = "Asia/Seoul";

  /* ---------------- 날짜 ---------------- */
  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  function isoOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

  function kstNow() {
    /* 브라우저 시간대와 무관하게 한국 시간 기준 '오늘' */
    var now = new Date();
    var utc = now.getTime() + now.getTimezoneOffset() * 60000;
    return new Date(utc + 9 * 3600000);
  }

  function todayISO() { return isoOf(kstNow()); }

  function addDays(iso, n) {
    var p = iso.split("-");
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    d.setDate(d.getDate() + n);
    return isoOf(d);
  }

  function weekdayKR(iso) {
    var p = iso.split("-");
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    return ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
  }

  function fmtDayLabel(iso) {
    var t = todayISO();
    if (iso === t) return "오늘";
    if (iso === addDays(t, 1)) return "내일";
    if (iso === addDays(t, 2)) return "모레";
    var p = iso.split("-");
    return Number(p[1]) + "/" + Number(p[2]);
  }

  /* ---------------- 코드 → 표시 ---------------- */
  function weatherInfo(code) {
    if (code === null || code === undefined) return { label: "정보 없음", emoji: "🌊", cls: "na" };
    if (code === 0) return { label: "맑음", emoji: "☀️", cls: "clear" };
    if (code === 1) return { label: "대체로 맑음", emoji: "🌤️", cls: "clear" };
    if (code === 2) return { label: "구름 조금", emoji: "⛅", cls: "cloud" };
    if (code === 3) return { label: "흐림", emoji: "☁️", cls: "cloud" };
    if (code === 45 || code === 48) return { label: "안개", emoji: "🌫️", cls: "fog" };
    if (code >= 51 && code <= 57) return { label: "이슬비", emoji: "🌦️", cls: "rain" };
    if (code >= 61 && code <= 67) return { label: "비", emoji: "🌧️", cls: "rain" };
    if (code >= 71 && code <= 77) return { label: "눈", emoji: "🌨️", cls: "snow" };
    if (code >= 80 && code <= 82) return { label: "소나기", emoji: "🌦️", cls: "rain" };
    if (code >= 85 && code <= 86) return { label: "눈 소나기", emoji: "🌨️", cls: "snow" };
    if (code >= 95) return { label: "천둥번개", emoji: "⛈️", cls: "storm" };
    return { label: "기타", emoji: "🌥️", cls: "cloud" };
  }

  var DIR16 = ["북", "북북동", "북동", "동북동", "동", "동남동", "남동", "남남동",
               "남", "남남서", "남서", "서남서", "서", "서북서", "북서", "북북서"];

  function windDirName(deg) {
    if (deg === null || deg === undefined || !isFinite(deg)) return "-";
    var i = Math.round(((deg % 360) + 360) % 360 / 22.5) % 16;
    return DIR16[i];
  }

  /* 바람이 '불어오는' 방향 화살표: 화살표는 진행 방향(불어가는 쪽)을 가리킴 */
  function windArrow(deg) {
    if (deg === null || deg === undefined) return 0;
    return (deg + 180) % 360;
  }

  /* ---------------- 조위 계산 ---------------- */
  function minutesOf(isoHour) {
    /* "2026-12-16T13:00" → 분 */
    var hm = isoHour.split("T")[1] || "00:00";
    var p = hm.split(":");
    return Number(p[0]) * 60 + Number(p[1] || 0);
  }

  function seriesFrom(marine, key) {
    var h = (marine && marine.hourly) || {};
    return h[key] || null;
  }

  /**
   * 하루치 조위와 고·저조를 계산.
   * hourly: { time: [...], sea_level_height_msl: [...] } (여러 날 포함)
   */
  function tideForDay(hourly, dateISO) {
    var times = (hourly && hourly.time) || [];
    var levels = (hourly && hourly.sea_level_height_msl) || [];
    if (!times.length || !levels.length) return null;

    var idx = [];
    for (var i = 0; i < times.length; i++) {
      if (times[i].indexOf(dateISO) === 0 && levels[i] !== null && levels[i] !== undefined) idx.push(i);
    }
    if (idx.length < 6) return null;

    var dayPoints = idx.map(function (i) {
      return { t: minutesOf(times[i]), level: levels[i], iso: times[i] };
    });

    /* 고·저조: 주변 값과 비교해 극값 찾고 포물선 보간 */
    var extremes = [];
    for (var k = 1; k < idx.length - 1; k++) {
      var i0 = idx[k - 1], i1 = idx[k], i2 = idx[k + 1];
      var a = levels[i0], b = levels[i1], c = levels[i2];
      if (b === null || a === null || c === null) continue;
      var isHigh = b > a && b >= c;
      var isLow = b < a && b <= c;
      if (!isHigh && !isLow) continue;
      var denom = (a - 2 * b + c);
      var off = denom !== 0 ? 0.5 * (a - c) / denom : 0; // -1..1 시간 단위
      if (Math.abs(off) > 1) off = 0;
      var tMin = minutesOf(times[i1]) + off * 60;
      /* 2차 보간으로 정점 높이 */
      var level = b - 0.25 * (a - 2 * b + c) * off * off;
      extremes.push({
        type: isHigh ? "high" : "low",
        t: tMin,
        hhmm: fmtHM(tMin),
        level: level,
        cm: Math.round(level * 100)
      });
    }

    /* 경계(00시 이전/24시 이후) 극값도 포함하면 좋지만 생략 */

    var mins = dayPoints.map(function (p) { return p.level; });
    var maxL = Math.max.apply(null, mins);
    var minL = Math.min.apply(null, mins);
    var rangeCm = Math.round((maxL - minL) * 100);

    return {
      points: dayPoints,
      extremes: extremes,
      maxCm: Math.round(maxL * 100),
      minCm: Math.round(minL * 100),
      rangeCm: rangeCm,
      highs: extremes.filter(function (e) { return e.type === "high"; }),
      lows: extremes.filter(function (e) { return e.type === "low"; })
    };
  }

  function fmtHM(minutes) {
    var m = Math.round(minutes);
    if (m < 0) m += 1440;
    m = m % 1440;
    return pad(Math.floor(m / 60)) + ":" + pad(m % 60);
  }

  /** 사리/조금 분류: 선택일 조차를 앞뒤 3일 조차와 비교 */
  function tideClass(hourly, dateISO) {
    var ranges = [];
    for (var d = -3; d <= 3; d++) {
      var t = tideForDay(hourly, addDays(dateISO, d));
      if (t) ranges.push(t.rangeCm);
    }
    if (!ranges.length) return { label: "정보 없음", cls: "na", rangeCm: null };
    var max = Math.max.apply(null, ranges);
    var min = Math.min.apply(null, ranges);
    var today = tideForDay(hourly, dateISO);
    var r = today ? today.rangeCm : null;
    if (r === null) return { label: "정보 없음", cls: "na", rangeCm: null };
    var span = max - min;
    var label, cls;
    if (span < 20 || r >= max - span * 0.25) { label = "사리물때"; cls = "spring"; }
    else if (r <= min + span * 0.25) { label = "조금물때"; cls = "neap"; }
    else { label = "중간물때"; cls = "mid"; }
    return { label: label, cls: cls, rangeCm: r, maxRange: max, minRange: min };
  }

  /** 간조 전후 90분 = 해루질 골든타임 */
  function windowsFor(tide, dateISO, sunrise, sunset) {
    if (!tide) return [];
    var sr = toMinutes(sunrise), ss = toMinutes(sunset);
    return tide.lows.map(function (low) {
      var start = low.t - 90;
      var end = low.t + 90;
      var isNight = !(low.t >= sr && low.t <= ss);
      return {
        start: fmtHM(start),
        end: fmtHM(end),
        lowTime: low.hhmm,
        lowCm: low.cm,
        isNight: isNight,
        t: low.t
      };
    });
  }

  function toMinutes(hhmm) {
    if (!hhmm || String(hhmm).indexOf(":") === -1) return null;
    var p = String(hhmm).split(":");
    return Number(p[0]) * 60 + Number(p[1]);
  }

  /* ---------------- 안전 점수 ---------------- */
  function safetyOf(ctx) {
    var score = 100;
    var reasons = [];
    var maxWave = ctx.maxWave, maxWind = ctx.maxWind, maxGust = ctx.maxGust;
    var pop = ctx.maxPop, temp = ctx.tempMin, sst = ctx.sst, vis = ctx.minVis;
    var onlyNight = ctx.onlyNight;

    if (maxWave !== null && maxWave !== undefined) {
      if (maxWave >= 2.0) { score -= 45; reasons.push("파고 " + maxWave.toFixed(1) + "m — 입수 위험"); }
      else if (maxWave >= 1.5) { score -= 34; reasons.push("파고 " + maxWave.toFixed(1) + "m — 높은 너울"); }
      else if (maxWave >= 1.0) { score -= 22; reasons.push("파고 " + maxWave.toFixed(1) + "m — 주의"); }
      else if (maxWave >= 0.7) { score -= 9; reasons.push("파고 " + maxWave.toFixed(1) + "m — 약한 너울"); }
    }
    if (maxWind !== null && maxWind !== undefined) {
      if (maxWind >= 14) { score -= 40; reasons.push("풍속 " + maxWind.toFixed(1) + "m/s — 강풍"); }
      else if (maxWind >= 10) { score -= 26; reasons.push("풍속 " + maxWind.toFixed(1) + "m/s — 바람 강함"); }
      else if (maxWind >= 7) { score -= 11; reasons.push("풍속 " + maxWind.toFixed(1) + "m/s — 바람 있음"); }
    }
    if (maxGust !== null && maxGust !== undefined && maxGust >= 18) {
      score -= 12; reasons.push("돌풍 " + maxGust.toFixed(1) + "m/s");
    }
    if (pop !== null && pop !== undefined) {
      if (pop >= 80) { score -= 12; reasons.push("강수확률 " + pop + "%"); }
      else if (pop >= 50) { score -= 6; reasons.push("강수확률 " + pop + "%"); }
    }
    if (temp !== null && temp !== undefined) {
      if (temp <= -5) { score -= 10; reasons.push("최저 " + Math.round(temp) + "°C — 한파"); }
      else if (temp <= 3) { score -= 5; reasons.push("최저 " + Math.round(temp) + "°C — 저온"); }
    }
    if (sst !== null && sst !== undefined && sst <= 8) {
      score -= 8; reasons.push("수온 " + sst.toFixed(1) + "°C — 저체온 주의");
    }
    if (vis !== null && vis !== undefined && vis < 1000) {
      score -= 10; reasons.push("시정 " + Math.round(vis) + "m — 안개");
    }
    if (onlyNight) { score -= 5; reasons.push("골든타임이 모두 야간"); }

    score = Math.max(0, Math.min(100, Math.round(score)));
    var grade, label, cls;
    if (score >= 80) { grade = "좋음"; label = "입수 좋음"; cls = "good"; }
    else if (score >= 65) { grade = "양호"; label = "무난"; cls = "fair"; }
    else if (score >= 45) { grade = "주의"; label = "주의"; cls = "caution"; }
    else { grade = "위험"; label = "위험"; cls = "danger"; }

    if (!reasons.length) reasons.push("파도·바람 모두 잔잔한 편입니다");

    return { score: score, grade: grade, label: label, cls: cls, reasons: reasons };
  }

  /* ---------------- 데이터 로딩 ---------------- */
  function url(base, params) {
    var qs = Object.keys(params).map(function (k) {
      return encodeURIComponent(k) + "=" + encodeURIComponent(params[k]);
    }).join("&");
    return base + "?" + qs;
  }

  function getJSON(u) {
    return fetch(u, { mode: "cors" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }

  /**
   * 선택 날짜 기준 -3일 ~ +6일 데이터를 한 번에 받아 모델을 만든다.
   */
  function load(lat, lon, dateISO) {
    var start = addDays(dateISO, -3);
    var end = addDays(dateISO, 6);

    var fUrl = url("https://api.open-meteo.com/v1/forecast", {
      latitude: lat, longitude: lon,
      hourly: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,precipitation_probability,weather_code,cloud_cover,visibility,wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure,uv_index",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,uv_index_max",
      wind_speed_unit: "ms",
      timezone: TZ,
      start_date: start, end_date: end
    });

    var mUrl = url("https://marine-api.open-meteo.com/v1/marine", {
      latitude: lat, longitude: lon,
      hourly: "wave_height,wave_period,wave_direction,swell_wave_height,sea_surface_temperature,sea_level_height_msl",
      timezone: TZ,
      start_date: start, end_date: end
    });

    return Promise.all([
      getJSON(fUrl).catch(function () { return null; }),
      getJSON(mUrl).catch(function () { return null; })
    ]).then(function (res) {
      return buildModel(res[0], res[1], lat, lon, dateISO);
    });
  }

  function idxOfTime(times, isoPrefix) {
    var out = [];
    for (var i = 0; i < times.length; i++) if (times[i].indexOf(isoPrefix) === 0) out.push(i);
    return out;
  }

  function buildModel(forecast, marine, lat, lon, dateISO) {
    if (!forecast && !marine) {
      throw new Error("예보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
    }

    var times = (forecast && forecast.hourly && forecast.hourly.time) ||
      (marine && marine.hourly && marine.hourly.time) || [];
    var dayIdx = idxOfTime(times, dateISO);

    function h(name) { return (forecast && forecast.hourly && forecast.hourly[name]) || []; }
    function m(name) { return (marine && marine.hourly && marine.hourly[name]) || []; }

    var hourly = dayIdx.map(function (i) {
      var iso = times[i];
      return {
        iso: iso,
        time: iso.slice(11, 16),
        temp: val(h("temperature_2m"), i),
        feels: val(h("apparent_temperature"), i),
        hum: val(h("relative_humidity_2m"), i),
        rain: val(h("precipitation"), i),
        pop: val(h("precipitation_probability"), i),
        code: val(h("weather_code"), i),
        cloud: val(h("cloud_cover"), i),
        vis: val(h("visibility"), i),
        wind: val(h("wind_speed_10m"), i),
        gust: val(h("wind_gusts_10m"), i),
        wdir: val(h("wind_direction_10m"), i),
        press: val(h("surface_pressure"), i),
        uv: val(h("uv_index"), i),
        wave: val(m("wave_height"), i),
        period: val(m("wave_period"), i),
        wavedir: val(m("wave_direction"), i),
        swell: val(m("swell_wave_height"), i),
        sst: val(m("sea_surface_temperature"), i)
      };
    });

    var daily = (forecast && forecast.daily) || {};
    var dTimes = daily.time || [];
    var dIdx = -1;
    for (var i = 0; i < dTimes.length; i++) if (dTimes[i] === dateISO) dIdx = i;
    if (dIdx < 0) dIdx = 0;

    var sunrise = daily.sunrise && daily.sunrise[dIdx] ? daily.sunrise[dIdx].slice(11, 16) : null;
    var sunset = daily.sunset && daily.sunset[dIdx] ? daily.sunset[dIdx].slice(11, 16) : null;

    /* 조위 */
    var tideHourly = { time: (marine && marine.hourly && marine.hourly.time) || [], sea_level_height_msl: m("sea_level_height_msl") };
    var tide = tideForDay(tideHourly, dateISO);
    var tclass = tideClass(tideHourly, dateISO);
    var windows = windowsFor(tide, dateISO, sunrise, sunset);

    function pick(arr) {
      return arr.filter(function (v) { return v !== null && v !== undefined && isFinite(v); });
    }

    var waves = pick(hourly.map(function (x) { return x.wave; }));
    var winds = pick(hourly.map(function (x) { return x.wind; }));
    var gusts = pick(hourly.map(function (x) { return x.gust; }));
    var pops = pick(hourly.map(function (x) { return x.pop; }));
    var temps = pick(hourly.map(function (x) { return x.temp; }));
    var ssts = pick(hourly.map(function (x) { return x.sst; }));
    var press = pick(hourly.map(function (x) { return x.press; }));
    var vis = pick(hourly.map(function (x) { return x.vis; }));
    var periods = pick(hourly.map(function (x) { return x.period; }));
    var clouds = pick(hourly.map(function (x) { return x.cloud; }));
    var uvs = pick(hourly.map(function (x) { return x.uv; }));

    var onlyNight = windows.length > 0 && windows.every(function (w) { return w.isNight; });

    var safety = safetyOf({
      maxWave: maxOrNull(waves),
      maxWind: maxOrNull(winds),
      maxGust: maxOrNull(gusts),
      maxPop: pops.length ? Math.max.apply(null, pops) : null,
      tempMin: temps.length ? Math.min.apply(null, temps) : null,
      sst: ssts.length ? ssts.reduce(function (a, b) { return a + b; }, 0) / ssts.length : null,
      minVis: vis.length ? Math.min.apply(null, vis) : null,
      onlyNight: onlyNight
    });

    /* 현재 시각 지표 (선택일이 오늘일 때) */
    var nowHour = kstNow().getHours();
    var nowItem = null;
    if (dateISO === todayISO()) {
      nowItem = hourly[Math.min(Math.max(nowHour, 0), Math.max(hourly.length - 1, 0))] || null;
    }

    /* 기압 추세 (3시간) */
    var pressTrend = null;
    if (hourly.length > 3) {
      var ref = nowItem || hourly[0];
      var refI = hourly.indexOf(ref);
      var prevI = Math.max(0, refI - 3);
      if (hourly[prevI] && hourly[refI] && hourly[prevI].press !== null && hourly[refI].press !== null) {
        pressTrend = hourly[refI].press - hourly[prevI].press;
      }
    }

    /* 7일 요약 */
    var days = [];
    for (var d = 0; d < 7; d++) {
      var ds = addDays(dateISO, d);
      var di = dTimes.indexOf(ds);
      if (di < 0) continue;
      var dIdxList = idxOfTime(times, ds);
      var dWave = [], dWind = [], dPop = [];
      dIdxList.forEach(function (ii) {
        var wv = m("wave_height")[ii], wd = h("wind_speed_10m")[ii], pp = h("precipitation_probability")[ii];
        if (isFinite(wv) && wv !== null) dWave.push(wv);
        if (isFinite(wd) && wd !== null) dWind.push(wd);
        if (isFinite(pp) && pp !== null) dPop.push(pp);
      });
      var dtide = tideForDay(tideHourly, ds);
      var dSafety = safetyOf({
        maxWave: maxOrNull(dWave), maxWind: maxOrNull(dWind), maxGust: null,
        maxPop: dPop.length ? Math.max.apply(null, dPop) : null,
        tempMin: daily.temperature_2m_min ? daily.temperature_2m_min[di] : null,
        sst: null, minVis: null, onlyNight: false
      });
      days.push({
        date: ds,
        weekday: weekdayKR(ds),
        code: daily.weather_code ? daily.weather_code[di] : null,
        tmax: daily.temperature_2m_max ? daily.temperature_2m_max[di] : null,
        tmin: daily.temperature_2m_min ? daily.temperature_2m_min[di] : null,
        pop: daily.precipitation_probability_max ? daily.precipitation_probability_max[di] : null,
        wave: maxOrNull(dWave),
        wind: maxOrNull(dWind),
        safety: dSafety.cls,
        tide: dtide ? { minCm: dtide.minCm, maxCm: dtide.maxCm, rangeCm: dtide.rangeCm } : null
      });
    }

    return {
      lat: lat,
      lon: lon,
      date: dateISO,
      timezone: forecast ? forecast.timezone : TZ,
      now: nowItem,
      hourly: hourly,
      days: days,
      tide: tide,
      tideClass: tclass,
      windows: windows,
      safety: safety,
      sun: { sunrise: sunrise, sunset: sunset },
      summary: {
        tmax: daily.temperature_2m_max ? daily.temperature_2m_max[dIdx] : null,
        tmin: daily.temperature_2m_min ? daily.temperature_2m_min[dIdx] : null,
        pop: daily.precipitation_probability_max ? daily.precipitation_probability_max[dIdx] : null,
        rainSum: daily.precipitation_sum ? daily.precipitation_sum[dIdx] : null,
        windMax: maxOrNull(winds),
        windAvg: avgOrNull(winds),
        gustMax: maxOrNull(gusts),
        waveMax: maxOrNull(waves),
        waveAvg: avgOrNull(waves),
        period: maxOrNull(periods),
        sst: avgOrNull(ssts),
        press: nowItem && nowItem.press !== null ? nowItem.press : (press.length ? press[0] : null),
        pressTrend: pressTrend,
        cloud: avgOrNull(clouds),
        uv: maxOrNull(uvs),
        vis: vis.length ? Math.min.apply(null, vis) : null,
        windDir: hourly.length ? hourly[Math.min(nowHour, hourly.length - 1)].wdir : (hourly.length ? hourly[0].wdir : null),
        waveDir: hourly.length ? hourly[Math.min(nowHour, hourly.length - 1)].wavedir : (hourly.length ? hourly[0].wavedir : null),
        code: daily.weather_code ? daily.weather_code[dIdx] : (hourly.length ? hourly[0].code : null)
      }
    };
  }

  function val(arr, i) {
    if (!arr || i >= arr.length) return null;
    var v = arr[i];
    return (v === undefined) ? null : v;
  }

  function maxOrNull(a) { return a.length ? Math.max.apply(null, a) : null; }
  function avgOrNull(a) {
    if (!a.length) return null;
    return a.reduce(function (x, y) { return x + y; }, 0) / a.length;
  }

  /* ---------------- 지오코딩 ---------------- */
  function geocode(query) {
    var u = url("https://geocoding-api.open-meteo.com/v1/search", {
      name: query, count: 8, language: "ko", format: "json", countryCode: "KR"
    });
    return getJSON(u).then(function (d) {
      if (!d.results || !d.results.length) return [];
      return d.results.map(function (r) {
        return {
          name: r.name,
          area: [r.admin1, r.admin2, r.admin3].filter(Boolean).join(" "),
          lat: r.latitude,
          lon: r.longitude,
          source: "geocode"
        };
      });
    }).catch(function () { return []; });
  }

  return {
    TZ: TZ,
    todayISO: todayISO,
    kstNow: kstNow,
    addDays: addDays,
    weekdayKR: weekdayKR,
    fmtDayLabel: fmtDayLabel,
    weatherInfo: weatherInfo,
    windDirName: windDirName,
    windArrow: windArrow,
    tideForDay: tideForDay,
    tideClass: tideClass,
    load: load,
    geocode: geocode,
    fmtHM: fmtHM,
    buildModel: buildModel
  };
})();
