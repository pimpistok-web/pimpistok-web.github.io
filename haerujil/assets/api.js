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

  /* Open-Meteo는 요청의 end_date를 UTC 오늘 +15일까지만 허용합니다(한국 시간으로는 +14~+15일).
     달력에서 +10~+13일을 고르면 date+6이 허용 범위를 넘어 HTTP 400이 났으므로,
     요청 범위의 끝을 이 상한에 맞춰 자릅니다. */
  var API_MAX_DAYS_AHEAD = 15;
  function utcDatePlus(n) {
    var d = new Date(Date.now() + n * 86400000);
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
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

  var DIR8 = ["북", "북동", "동", "남동", "남", "남서", "서", "북서"];

  /* 시간대별 바람 카드용 8방위 (풍향 = 바람이 불어오는 방향) */
  function windDir8(deg) {
    if (deg === null || deg === undefined || !isFinite(deg)) return "-";
    var i = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
    return DIR8[i];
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
    /* 7일 조차 중 상대 위치(백분위)로 판정 — 동해처럼 조차 자체가 작은(<20cm) 해역도
       '항상 사리물때'로 몰리지 않게 합니다. */
    var span = max - min;
    var label, cls;
    if (span <= 0) { label = "중간물때"; cls = "mid"; }
    else {
      var pos = (r - min) / span;       /* 0(가장 작음) ~ 1(가장 큼) */
      if (pos >= 0.75) { label = "사리물때"; cls = "spring"; }
      else if (pos <= 0.25) { label = "조금물때"; cls = "neap"; }
      else { label = "중간물때"; cls = "mid"; }
    }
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
      /* 안전 점수는 하루 중 가장 센 바람(시간별 최대)으로 계산하므로,
         '지금' 카드의 현재 풍속과 헷갈리지 않게 '최대 풍속'임을 밝힙니다. */
      if (maxWind >= 14) { score -= 40; reasons.push("최대 풍속 " + maxWind.toFixed(1) + "m/s — 강풍"); }
      else if (maxWind >= 10) { score -= 26; reasons.push("최대 풍속 " + maxWind.toFixed(1) + "m/s — 바람 강함"); }
      else if (maxWind >= 7) { score -= 11; reasons.push("최대 풍속 " + maxWind.toFixed(1) + "m/s — 바람 있음"); }
    }
    if (maxGust !== null && maxGust !== undefined && maxGust >= 18) {
      score -= 12; reasons.push("최대 돌풍 " + maxGust.toFixed(1) + "m/s");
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

  function getJSON(u, timeoutMs) {
    if (!timeoutMs) {
      return fetch(u, { mode: "cors" }).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      });
    }
    /* 오래 걸리는 검색 API·날씨 API는 정해진 시간 안에 끊고 다음 처리로 넘어갑니다.
       시간 초과로 끊은 경우에는 code="TIMEOUT"인 오류로 구분합니다. */
    var Ctlr = window.AbortController;
    var ctrl = Ctlr ? new Ctlr() : null;
    var timedOut = false;
    var timer = setTimeout(function () { timedOut = true; if (ctrl) ctrl.abort(); }, timeoutMs);
    return fetch(u, { mode: "cors", signal: ctrl ? ctrl.signal : undefined }).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).catch(function (e) {
      clearTimeout(timer);
      if (timedOut) { var te = new Error("TIMEOUT"); te.code = "TIMEOUT"; throw te; }
      throw e;
    });
  }

  function errText(e) {
    if (!e) return null;
    if (e.code === "TIMEOUT" || e.message === "TIMEOUT" || e.name === "AbortError") return "TIMEOUT";
    if (e.message && /^HTTP \d+/.test(e.message)) return e.message;
    return "NETWORK";
  }

  function hasValues(arr) {
    if (!arr || !arr.length) return false;
    for (var i = 0; i < arr.length; i++) {
      if (typeof arr[i] === "number" && isFinite(arr[i])) return true;
    }
    return false;
  }

  /* 파고(wave_height)가 전부 null인데 수온·조위만 있다고 '바다 자료 있음'으로 보면
     파고가 없는 채로 화면에 넘어가 오류가 납니다. 파고가 실제로 있을 때만 true. */
  function hasMarine(m) {
    if (!m || !m.hourly) return false;
    if (!hasValues(m.hourly.wave_height)) return false;
    return hasValues(m.hourly.sea_level_height_msl) || hasValues(m.hourly.sea_surface_temperature);
  }

  var LOAD_TIMEOUT_MS = 12000;   /* 날씨·해양 예보 요청 제한 시간 (무응답 시 무한 스피너 방지) */

  /**
   * 선택 날짜 기준 -3일 ~ +6일 데이터를 한 번에 받아 모델을 만든다.
   * 선택 날짜가 +10~+13일이면 끝 날짜를 Open-Meteo 허용 상한(UTC 오늘+15일)에 맞춰 자릅니다.
   * 내륙(동네) 좌표라 바다 수치가 없으면 가장 가까운 바다 포인트 기준으로 다시 받아
   * "인근 바다 기준"으로 보여 줍니다.
   */
  function load(lat, lon, dateISO) {
    var start = addDays(dateISO, -3);
    var end = addDays(dateISO, 6);
    var maxEnd = utcDatePlus(API_MAX_DAYS_AHEAD);
    if (end > maxEnd) end = maxEnd;
    if (start > end) start = end;

    var fUrl = url("https://api.open-meteo.com/v1/forecast", {
      latitude: lat, longitude: lon,
      hourly: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,precipitation_probability,weather_code,cloud_cover,visibility,wind_speed_10m,wind_gusts_10m,wind_direction_10m,surface_pressure,uv_index",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,uv_index_max",
      wind_speed_unit: "ms",
      timezone: TZ,
      start_date: start, end_date: end
    });

    function marineUrl(la, lo) {
      return url("https://marine-api.open-meteo.com/v1/marine", {
        latitude: la, longitude: lo,
        hourly: "wave_height,wave_period,wave_direction,swell_wave_height,sea_surface_temperature,sea_level_height_msl",
        timezone: TZ,
        start_date: start, end_date: end
      });
    }

    function wrap(p) {
      return p.then(function (data) { return { data: data, error: null }; },
        function (e) { return { data: null, error: errText(e) }; });
    }

    return Promise.all([
      wrap(getJSON(fUrl, LOAD_TIMEOUT_MS)),
      wrap(getJSON(marineUrl(lat, lon), LOAD_TIMEOUT_MS))
    ]).then(function (res) {
      var forecast = res[0].data, fErr = res[0].error;
      var marine = res[1].data, mErr = res[1].error;
      var status = { forecastError: fErr, marineError: mErr };

      if (hasMarine(marine)) {
        var m0 = buildModel(forecast, marine, lat, lon, dateISO, status);
        m0.marineRef = null;
        return m0;
      }

      /* 해양 요청 자체가 실패(네트워크·시간 초과)했으면 주변 바다를 더 조회해도 소용없으므로
         바로 모델을 만듭니다(부분 실패 안내·타임아웃 오류 카드로 이어짐). */
      if (mErr) {
        var mf = buildModel(forecast, marine, lat, lon, dateISO, status);
        mf.marineRef = null;
        return mf;
      }

      /* 이 좌표의 파고 자료가 비었으면 가까운 바다 포인트를 가까운 순으로 3곳까지
         차례로 시도해 파고가 실제로 있는 응답을 찾습니다. */
      var cands = [];
      var D = window.HJ_DATA;
      if (D && D.SPOTS && D.haversine) {
        cands = D.SPOTS.map(function (s) {
          return { spot: s, km: D.haversine(lat, lon, s.lat, s.lon) };
        }).filter(function (c) { return isFinite(c.km); })
          .sort(function (a, b) { return a.km - b.km; }).slice(0, 3);
      }
      if (!cands.length) {
        var near = D && D.nearestSpot ? D.nearestSpot(lat, lon) : null;
        if (near && near.spot && isFinite(near.km)) cands = [near];
      }
      if (!cands.length) {
        var m1 = buildModel(forecast, marine, lat, lon, dateISO, status);
        m1.marineRef = null;
        return m1;
      }

      function tryCandidate(i) {
        if (i >= cands.length) {
          var m2 = buildModel(forecast, marine, lat, lon, dateISO,
            { forecastError: fErr, marineError: mErr || "NO_DATA" });
          m2.marineRef = null;
          return m2;
        }
        var c = cands[i];
        return wrap(getJSON(marineUrl(c.spot.lat, c.spot.lon), LOAD_TIMEOUT_MS)).then(function (r) {
          if (hasMarine(r.data)) {
            var model = buildModel(forecast, r.data, lat, lon, dateISO,
              { forecastError: fErr, marineError: null });
            model.marineRef = { name: c.spot.name, area: c.spot.area, km: c.km };
            return model;
          }
          return tryCandidate(i + 1);
        });
      }
      return tryCandidate(0);
    });
  }

  function idxOfTime(times, isoPrefix) {
    var out = [];
    for (var i = 0; i < times.length; i++) if (times[i].indexOf(isoPrefix) === 0) out.push(i);
    return out;
  }

  function buildModel(forecast, marine, lat, lon, dateISO, status) {
    status = status || {};
    if (!forecast && !marine) {
      var cause = status.forecastError || status.marineError || "";
      var why = cause === "TIMEOUT"
        ? " 서버가 12초 안에 응답하지 않았어요."
        : (cause === "NETWORK" ? " 인터넷 연결을 확인해 주세요."
          : (/^HTTP/.test(cause) ? " 예보 서버가 일시적으로 응답하지 않아요(" + cause + ")." : ""));
      throw new Error("예보를 불러오지 못했습니다." + why + " 잠시 후 다시 시도해 주세요.");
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

    /* ---- 자료 상태 (v2.0.6): 한쪽 예보만 실패하거나 해양 예보 범위 밖인 날을 숨기지 않고
       경고 배너·판단 보류로 드러냅니다. ---- */
    var forecastHasBody = !!(forecast && forecast.hourly && forecast.hourly.time && forecast.hourly.time.length);
    var dayHasForecast = hourly.some(function (x) {
      return x.temp !== null || x.wind !== null || x.code !== null;
    });
    var forecastStatus = !forecastHasBody ? "fail" : (dayHasForecast ? "ok" : "range");
    var waveOk = waves.length > 0;
    var marineResponded = !!(marine && marine.hourly && marine.hourly.time && marine.hourly.time.length);
    var marineStatus;
    if (waveOk) marineStatus = "ok";
    else if (marineResponded) marineStatus = "range";   /* 응답은 왔지만 선택 날짜 파고·조위가 비어 있음(해양 예보 범위 밖 등) */
    else marineStatus = "fail";                           /* 요청 실패·시간 초과·응답 없음 */
    var dataStatus = {
      forecast: forecastStatus,
      marine: marineStatus,
      forecastError: status.forecastError || null,
      marineError: status.marineError || null,
      waveOk: waveOk,
      tideOk: !!tide,
      incomplete: (forecastStatus !== "ok" || marineStatus !== "ok")
    };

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

    /* 자료가 일부라도 빠지면 그럴듯한 점수(입수 좋음 86점 등)를 보여 주지 않고 '판단 보류'로 표시합니다. */
    if (dataStatus.incomplete) {
      var missing = [];
      if (forecastStatus !== "ok") missing.push("기상(기온·바람·강수)");
      if (marineStatus !== "ok") missing.push("해양(파고·수온)");
      safety.incomplete = true;
      safety.missing = missing;
      safety.partialScore = safety.score;
      safety.label = "판단 보류";
      safety.grade = "자료 부족";
      safety.cls = "caution";
    }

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
        /* 파고나 바람이 없는 날(해양·기상 범위 밖)은 좋음 색 대신 회색 "na" */
        safety: (dWave.length && dWind.length) ? dSafety.cls : "na",
        tide: dtide ? { minCm: dtide.minCm, maxCm: dtide.maxCm, rangeCm: dtide.rangeCm } : null
      });
    }

    /* 비오늘 날짜 지표 카드의 풍향·파향: 현재 시각과 같은 시(hour) 값이 아니라
       그 날 시간별 값의 우세 방향(벡터 평균)을 씁니다. */
    var isTodaySel = dateISO === todayISO();
    var domWindDeg = dominantDir(hourly, "wdir");
    var domWaveDeg = dominantDir(hourly, "wavedir");
    var curHourIdx = hourly.length ? Math.min(nowHour, hourly.length - 1) : -1;
    var windDirOut = isTodaySel
      ? (curHourIdx >= 0 ? hourly[curHourIdx].wdir : null)
      : domWindDeg;
    var waveDirOut = isTodaySel
      ? (curHourIdx >= 0 ? hourly[curHourIdx].wavedir : null)
      : domWaveDeg;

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
      dataStatus: dataStatus,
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
        windDir: windDirOut,
        windDirDominant: domWindDeg,
        waveDir: waveDirOut,
        waveDirDominant: domWaveDeg,
        code: daily.weather_code ? daily.weather_code[dIdx] : (hourly.length ? hourly[0].code : null)
      }
    };
  }

  /* 시간별 풍향(또는 파향)의 우세 방향: 바람·파도가 불어오는 쪽 벡터를 평균내 0~360도 */
  function dominantDir(list, key) {
    var sx = 0, sy = 0, c = 0;
    (list || []).forEach(function (x) {
      var v = x && x[key];
      if (v === null || v === undefined || !isFinite(v)) return;
      var r = v * Math.PI / 180;
      sx += Math.sin(r); sy += Math.cos(r); c++;
    });
    if (!c) return null;
    return (Math.atan2(sx, sy) * 180 / Math.PI + 360) % 360;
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
  var KIND_KR = {
    beach: "해변", harbour: "항구", marina: "항구", mooring: "항구", bay: "만",
    breakwater: "방파제", groyne: "방파제", pier: "선착장", jetty: "선착장", quay: "선착장",
    lighthouse: "항구",
    island: "섬", islet: "섬", archipelago: "섬",
    peninsula: "곶", cape: "곶", point: "곶", strait: "해협",
    rock: "바위", bare_rock: "바위", reef: "바위", shoal: "바위", stone: "바위",
    village: "마을", hamlet: "마을", town: "읍·면", city: "시", municipality: "시·군",
    county: "군", suburb: "동네", quarter: "동네", neighbourhood: "동네", locality: "동네",
    administrative: "행정구역", province: "도", residential: "동네"
  };
  /* 도로·버스정류장·역·식당처럼 지명이 아닌 결과는 뒤로 밀거나 버림 */
  var JUNK_TYPES = { bus_stop: 1, bus_station: 1, station: 1, halt: 1, restaurant: 1, cafe: 1,
    fast_food: 1, convenience: 1, school: 1, kindergarten: 1, hospital: 1, pharmacy: 1,
    bank: 1, fuel: 1, parking: 1, post_office: 1, company: 1, office: 1 };
  /* 이름이 '속초항'인 서울/구리의 식당처럼, 이름만 항구·해변 꼴이라고 받으면 안 되는 업종.
     버스정류장·도로 이름은 작은 포구 좌표 보완에 쓰이므로 여기 넣지 않습니다. */
  var HARD_JUNK_TYPES = { restaurant: 1, cafe: 1, fast_food: 1, food_court: 1, bar: 1, pub: 1,
    beer: 1, ice_cream: 1, bakery: 1, convenience: 1, supermarket: 1, school: 1, kindergarten: 1,
    hospital: 1, clinic: 1, pharmacy: 1, bank: 1, atm: 1, fuel: 1, parking: 1, post_office: 1,
    company: 1, office: 1, hotel: 1, motel: 1, guest_house: 1, apartments: 1, toilets: 1 };

  function normKo(s) {
    var t = String(s || "").toLowerCase().replace(/[\s\-·.,()]/g, "");
    t = t.replace(/(해수욕장|해수욕|해변|방파제|선착장|등대|갯바위|항구|항|포구)$/, "");
    t = t.replace(/(특별자치도|특별시|광역시|시|군|구|읍|면|동|리)$/, "");
    return t;
  }

  /* ---- 검색어 다듬기: '축산항' → '축산' 처럼 해안 접미사를 뗀 후보도 함께 시도 ---- */
  var COAST_SUFFIX = /(해수욕장|해수욕|해수장|해변|해빈|백사장|방파제|선착장|등대|갯바위|포구|항구|어항|항|포|리|동|읍|면)$/;

  function searchCandidates(q) {
    var s = String(q || "").replace(/\s+/g, " ").trim();
    var out = [];
    function push(x) { if (x && x.length >= 2 && out.indexOf(x) === -1) out.push(x); }
    push(s);
    var m = s.match(COAST_SUFFIX);
    var t = m ? s.slice(0, s.length - m[0].length).trim() : "";
    if (!t || t.length < 2 || t === s) return out.slice(0, 4);
    if (/^(항|항구|포구|포)$/.test(m[0])) {
      /* 성산포 → 성산항(제주) · 축산항 → 축산 */
      push(t + "항");
      push(t);
    } else if (/^(해수욕장|해수욕|해수장|해변|해빈|백사장)$/.test(m[0])) {
      push(t + "해수욕장");
      push(t + "해변");
      push(t);
    } else {
      push(t);
    }
    /* '축산항 방파제'처럼 접미사가 둘 붙은 검색어는 한 번 더 뗀다 (→ 축산) */
    var m2 = t.match(COAST_SUFFIX);
    if (m2) {
      var t2 = t.slice(0, t.length - m2[0].length).trim();
      if (t2 && t2 !== t && t2.length >= 2) push(t2);
    }
    return out.slice(0, 4);
  }

  /* 이름 끝을 보고 종류를 정한다 (버스정류장 이름이 '축산항'인 경우 등) */
  function kindFromName(name, fallback) {
    var n = String(name || "");
    if (/(해수욕장|해수욕|해변|해빈|백사장)$/.test(n)) return "해변";
    if (/방파제$/.test(n)) return "방파제";
    if (/선착장$/.test(n)) return "선착장";
    if (/(항구|어항|항|포구)$/.test(n)) return "항구";
    if (/(등대|갯바위)$/.test(n)) return "항구";
    if (/(읍|면)$/.test(n)) return "읍·면";
    if (/(동|리)$/.test(n)) return "동네";
    return fallback || "지명";
  }

  function nominatimSearch(query) {
    var qNorm = normKo(query);
    var u = url("https://nominatim.openstreetmap.org/search", {
      q: query, format: "jsonv2", countrycodes: "kr", "accept-language": "ko",
      limit: 12, addressdetails: 1, dedupe: 1
    });
    return getJSON(u).then(function (list) {
      if (!Array.isArray(list)) return [];
      var out = [];
      var PLACE_CLS = { place: 1, boundary: 1, natural: 1, water: 1 };
      var OK_EXTRA = { "amenity:ferry_terminal": 1, "amenity:marina": 1, "amenity:harbour": 1,
        "man_made:pier": 1, "man_made:lighthouse": 1, "leisure:marina": 1, "leisure:harbour": 1,
        "landuse:harbour": 1, "landuse:port": 1, "landuse:industrial": 1, "natural:beach": 1,
        "natural:bay": 1, "natural:cape": 1, "natural:peninsula": 1, "natural:island": 1,
        "natural:rock": 1, "natural:bare_rock": 1, "natural:reef": 1, "natural:shoal": 1,
        "place:island": 1, "place:islet": 1, "place:archipelago": 1 };
      list.forEach(function (r) {
        var type = r.type || "";
        var cls = r.class || r.category || "";
        var name = r.name || (r.display_name || "").split(",")[0];
        if (!name) return;
        var nameN = normKo(name);
        var exact = !!qNorm && nameN === qNorm;
        var near = !!qNorm && qNorm.length >= 2 && nameN.indexOf(qNorm) !== -1;
        var placeLike = !!PLACE_CLS[cls];
        var extraOk = !!OK_EXTRA[cls + ":" + type];
        /* 식당·카페·숙소 등은 이름이 똑같아도 지명이 아니므로 버림 (예: 서울·구리의 '속초항' 식당) */
        if (HARD_JUNK_TYPES[type]) return;
        /* 이름이 검색어와 맞지 않으면 쓰지 않음 (강 건너 엉뚱한 동음 지명 방지) */
        if (!exact && !near) return;
        /* 공항·역·식당 같은 결과는 이름이 정확히 같을 때만, 그것도 이름이 지명처럼 생겼을 때만 */
        if (!placeLike && !extraOk && !(exact && kindFromName(name, "") !== "지명")) return;
        if (JUNK_TYPES[type] && !(exact && kindFromName(name, "") !== "지명")) return;
        /* 주소에서 시·도 / 시·군·구 부분만 추림 */
        var parts = (r.display_name || "").split(",").map(function (s) { return s.trim(); });
        var area = [];
        for (var i = 1; i < parts.length && area.length < 3; i++) {
          if (/^\d{5}$/.test(parts[i])) continue;
          if (/대한민국|South Korea/.test(parts[i])) continue;
          area.push(parts[i]);
        }
        var kind = KIND_KR[type] || kindFromName(name, "지명");
        if (!placeLike && !extraOk) kind = kindFromName(name, kind);
        out.push({
          name: name,
          area: (area.length ? area.join(" ") + " · " : "") + kind,
          kind: kind,
          cls: cls,
          type: type,
          lat: Number(r.lat),
          lon: Number(r.lon),
          exact: exact,
          source: "osm"
        });
      });
      return out;
    }).catch(function () { return []; });
  }

  /* Photon (komoot) — 해수욕장·항구 이름을 잘 찾습니다. 실패하면 빈 배열 */
  function photonSearch(query) {
    var u = url("https://photon.komoot.io/api/", { q: query, limit: 12, lat: 36.0, lon: 128.0 });
    return getJSON(u, 7000).then(function (d) {
      var feats = (d && d.features) || [];
      var qNorm = normKo(query);
      var out = [];
      feats.forEach(function (f) {
        var p = f.properties || {};
        var name = p.name || "";
        if (!name || p.countrycode !== "KR") return;
        var nameN = normKo(name);
        if (!qNorm) return;
        var key = p.osm_key || "", val = p.osm_value || "";
        /* 음식점·숙소·상점 등 지명이 아닌 업종은 이름이 같아도 버림 */
        if (key === "amenity" && !/^(ferry_terminal|marina|harbour)$/.test(val)) return;
        if (key === "tourism" && !/^(information|attraction)$/.test(val)) return;
        if (key === "leisure" && !/^(marina|harbour)$/.test(val)) return;
        if (key === "shop" || key === "craft" || key === "office") return;
        var exact = nameN === qNorm;
        /* 지명다운 것: 행정구역·섬·해변·항구·등대만. 음식점·숙소·도로는 버림 */
        var placeLike = (key === "place" || key === "boundary" || key === "landuse" ||
          (key === "natural" && /^(beach|bay|cape|island|islet|peninsula|coastline|rock|bare_rock|reef|shoal)$/.test(val)) ||
          (key === "amenity" && /^(ferry_terminal|marina|harbour)$/.test(val)) ||
          (key === "man_made" && /^(pier|lighthouse|breakwater)$/.test(val)) ||
          (key === "leisure" && /^(marina|harbour)$/.test(val)));
        if (!exact && !(placeLike && nameN.indexOf(qNorm) === 0)) return;
        if (!placeLike && !exact) return;
        if (nameN.indexOf(qNorm) === -1) return;
        var c = f.geometry && f.geometry.coordinates;
        if (!c || c.length < 2) return;
        var kind = KIND_KR[val] || kindFromName(name, "지명");
        var parts = [p.city, p.county, p.district, p.state].filter(function (x) {
          return x && /[가-힣]/.test(x);
        });
        out.push({
          name: name,
          area: (parts.length ? parts[0] + " · " : "") + kind,
          kind: kind,
          cls: key,
          type: val,
          lat: c[1],
          lon: c[0],
          exact: exact,
          source: "photon"
        });
      });
      return out;
    }).catch(function () { return []; });
  }

  function openMeteoGeocode(query) {
    var u = url("https://geocoding-api.open-meteo.com/v1/search", {
      name: query, count: 8, language: "ko", format: "json", countryCode: "KR"
    });
    return getJSON(u).then(function (d) {
      if (!d.results || !d.results.length) return [];
      return d.results.map(function (r) {
        return {
          name: r.name,
          area: [r.admin1, r.admin2, r.admin3].filter(Boolean).join(" "),
          kind: "지명",
          lat: r.latitude,
          lon: r.longitude,
          source: "geocode"
        };
      });
    }).catch(function () { return []; });
  }

  /* ---- 일반 도로명·지번 주소·장소명 폴백 (2026-12-18) ---- */
  /* 번지·호수 같은 숫자가 들어 있으면 주소로 봅니다 (예: 부산 금정구 중앙대로 1500) */
  function looksLikeAddress(q) {
    var s = String(q || "").trim();
    if (!s) return false;
    if (/[0-9]/.test(s)) return true;
    return /(?:번지|호|층|블록|단지)$/.test(s);
  }

  /* 주소 끝의 번호를 떼어 도로·동네 이름으로 다시 찾기 위한 후보 */
  function stripTrailingNumber(q) {
    return String(q || "").replace(/\s*(?:지하\s*)?\d+(?:-\d+)?(?:\s*번지)?(?:\s*호)?$/, "").trim();
  }

  /* ---- 한국 임야(산)·지번 주소 폴백 (2026-12-23) ----
     해외 지오코더(Nominatim·Photon·Open-Meteo)가 ‘부산 기장군 일광읍 이천리 산 1-2’ 같은
     지번을 못 찾았을 때, 뒤의 ‘산 1-2’ / 번지를 떼어 낸 상위 지명(‘…일광읍 이천리’)으로
     내장 색인(HJ_PLACES)에서 찾아 줍니다. 동명의 리(예: 이천리 4곳)는
     시·도·시·군·읍·면 키워드가 일치하는 쪽을 1순위로 고릅니다. */
  var PROV_SHORT = {
    "부산": "부산광역시", "울산": "울산광역시", "대구": "대구광역시", "인천": "인천광역시",
    "광주": "광주광역시", "대전": "대전광역시", "세종": "세종특별자치시", "경기": "경기도",
    "강원": "강원특별자치도", "강원도": "강원특별자치도", "충북": "충청북도", "충남": "충청남도",
    "전북": "전북특별자치도", "전라북도": "전북특별자치도", "전남": "전라남도",
    "경북": "경상북도", "경남": "경상남도", "제주": "제주특별자치도", "제주도": "제주특별자치도"
  };
  var FALLBACK_KIND_RANK = { "마을": 0, "동네": 0, "읍·면": 1, "행정": 1,
    "항구": 2, "해변": 2, "방파제": 2, "선착장": 2, "섬": 3, "곶": 3 };

  function localAddressFallback(query) {
    if (!window.HJ_PLACES || !window.HJ_PLACES.length) return [];
    var raw = String(query || "").trim();
    if (!raw) return [];
    /* 끝의 ‘산 1-2’ 또는 ‘123-4번지’ 같은 상세 번지를 떼어 냅니다 */
    var m = raw.match(/^(.*?)\s*(?:산\s*)?\d+(?:\s*-\s*\d+)?\s*(?:번지|일원|호)?\s*$/);
    var base = (m ? m[1] : raw).trim();
    var detail = m ? raw.slice(m[1].length).trim().replace(/\s+/g, " ") : "";
    if (!base) return [];
    var toks = base.split(/\s+/).filter(Boolean);
    if (!toks.length) return [];
    toks = toks.map(function (t, i) {
      if (i === 0 && PROV_SHORT[t]) return PROV_SHORT[t];
      return t;
    });
    /* 뒤 토큰(리·동·읍·면 이름)부터 내장 색인에서 정확히 같은 이름을 찾습니다 */
    for (var ti = toks.length - 1; ti >= 0; ti--) {
      var q = toks[ti];
      if (q.length < 2) continue;
      var hits = [];
      for (var i = 0; i < window.HJ_PLACES.length; i++) {
        var p = window.HJ_PLACES[i];
        if (p.n !== q) continue;
        var aN = String(p.a || "").replace(/\s+/g, "");
        var sc = 0;
        for (var k = 0; k < toks.length; k++) {
          if (k === ti) continue;
          var tk = toks[k].replace(/\s+/g, "");
          if (tk.length < 2) continue;
          if (aN.indexOf(tk) !== -1) sc += 10;
          else {
            var stem = tk.replace(/(특별자치도|특별시|광역시|시|군|구|읍|면)$/, "");
            if (stem.length >= 2 && aN.indexOf(stem) !== -1) sc += 4;
          }
        }
        sc -= (FALLBACK_KIND_RANK[p.k] === undefined ? 5 : FALLBACK_KIND_RANK[p.k]);
        hits.push({ p: p, sc: sc });
      }
      if (!hits.length) continue;
      hits.sort(function (a, b) { return b.sc - a.sc || a.p.n.length - b.p.n.length; });
      var top = hits[0].sc;
      var out = [];
      for (var j = 0; j < hits.length && j < 6; j++) {
        if (j > 0 && top - hits[j].sc > 6) break;
        var hp = hits[j].p;
        var det = detail || "상세 번지";
        out.push({
          name: hp.n,
          area: (hp.a ? hp.a + " · " : "") + hp.k,
          kind: hp.k,
          region: hp.region,
          lat: hp.y,
          lon: hp.x,
          source: "index",
          approx: true,
          approxDetail: detail,
          approxNote: "정확한 번지(" + det + ") 대신 '" + hp.n + "' 인근으로 표시했어요 · 지도를 직접 눌러 미세 조정 가능"
        });
      }
      return out;
    }
    return [];
  }

  /* Nominatim display_name("도로, 동, 구, 시, 우편번호, 대한민국")에서 시·도 → 시·군·구 두 단계만 */
  function areaFromDisplay(displayName, exclude) {
    var parts = String(displayName || "").split(",").map(function (s) { return s.trim(); })
      .filter(function (p) { return p && !/^\d{4,6}$/.test(p) && !/대한민국|South Korea|Korea/.test(p); });
    parts.reverse();
    var out = [];
    for (var i = 0; i < parts.length && out.length < 2; i++) {
      var p = parts[i];
      if (p === exclude) continue;
      if (/(특별시|광역시|특별자치시|특별자치도|도|시|군|구|읍|면|동|리|가)$/.test(p)) out.push(p);
    }
    if (!out.length) return parts.slice(0, 2).join(" ");
    return out.join(" ");
  }

  /* 이름이 검색어와 꼭 같지 않아도 받아 주는 Nominatim (도로명·지번 주소·장소명) */
  function nominatimLooseSearch(query) {
    var u = url("https://nominatim.openstreetmap.org/search", {
      q: query, format: "jsonv2", countrycodes: "kr", "accept-language": "ko",
      limit: 8, addressdetails: 1, dedupe: 1
    });
    return getJSON(u, 9000).then(function (list) {
      if (!Array.isArray(list)) return [];
      var out = [];
      list.forEach(function (r) {
        var type = r.type || "";
        if (JUNK_TYPES[type] && type !== "station") return;   /* 버스정류장·식당 등은 건너뜀 */
        var a = r.address || {};
        var road = a.road || a.pedestrian || a.footway || "";
        var num = a.house_number || "";
        var name = r.name || road || "";
        if (!name) {
          var first = String(r.display_name || "").split(",")[0] || "";
          name = first.trim();
        }
        if (!name) return;
        if (!r.name && road && num) name = road + " " + num;
        var area = areaFromDisplay(r.display_name, r.name ? r.name : road);
        var kind = (/[0-9]/.test(name) || looksLikeAddress(query)) ? "주소"
          : (KIND_KR[type] || kindFromName(name, "장소"));
        out.push({
          name: name,
          area: (area ? area + " · " : "") + kind,
          kind: kind,
          cls: r.class || r.category || "",
          type: type,
          lat: Number(r.lat),
          lon: Number(r.lon),
          source: "address"
        });
      });
      return out;
    }).catch(function () { return []; });
  }

  /* Photon에서 이름만 맞으면 종류를 가리지 않고 받는 마지막 폴백 (예: 부산역, 부산시민공원) */
  function photonLoose(query) {
    var u = url("https://photon.komoot.io/api/", { q: query, limit: 8, lat: 35.8, lon: 128.0 });
    return getJSON(u, 7000).then(function (d) {
      var feats = (d && d.features) || [];
      var qNorm = normKo(query);
      if (!qNorm) return [];
      var out = [];
      feats.forEach(function (f) {
        var p = f.properties || {};
        if (p.countrycode !== "KR") return;
        var name = p.name || "";
        if (!name) return;
        var nameN = normKo(name);
        if (!nameN) return;
        if (nameN.indexOf(qNorm) === -1 && qNorm.indexOf(nameN) === -1) return;
        if (p.osm_key === "highway" && p.osm_value === "bus_stop") return;
        var c = f.geometry && f.geometry.coordinates;
        if (!c || c.length < 2) return;
        var kind = KIND_KR[p.osm_value] || kindFromName(name, "장소");
        var parts = [p.city, p.county, p.district, p.state].filter(function (x) {
          return x && /[가-힣]/.test(x);
        });
        var seen = [];
        parts.forEach(function (x) { if (seen.indexOf(x) === -1) seen.push(x); });
        out.push({
          name: name,
          area: (seen.length ? seen.slice(0, 2).join(" ") + " · " : "") + kind,
          kind: kind,
          cls: p.osm_key || "",
          type: p.osm_value || "",
          lat: c[1],
          lon: c[0],
          source: "photon"
        });
      });
      return out;
    }).catch(function () { return []; });
  }

  /*
    검색 순서
    1) 검색어 그대로 Nominatim (동네·해변·항구·섬)
    2) 결과가 없으면 접미사를 뗀 검색어로 Nominatim → Photon
    3) 그래도 없으면 Photon(원래 검색어) → Open-Meteo
    '축산항'처럼 작은 포구는 OSM에 항구 도형 없이 정류장·도로 이름만 있어도
    이름이 정확히 같으면 좌표를 씁니다.
    번지·도로명 주소(숫자 포함)는 처음부터 넓게 받는 Nominatim 주소 검색을 먼저 씁니다.
    일반 장소명도 이름 매칭 검색이 모두 빈손이면 넓게 받는 검색으로 한 번 더 찾습니다.
  */
  function geocodeName(query) {
    var cands = searchCandidates(query);
    var found = [];

    function step(i) {
      if (i >= cands.length || found.length) return Promise.resolve(found);
      var q = cands[i];
      return nominatimSearch(q).then(function (a) {
        if (a.length) { found = a; return found; }
        return photonSearch(q).then(function (b) {
          if (b.length) { found = b; return found; }
          return step(i + 1);
        });
      });
    }

    return step(0).then(function (a) {
      if (a.length) return a;
      return openMeteoGeocode(query).then(function (m) {
        if (m.length) return m;
        /* 마지막 시도: 접미사를 뗀 이름으로 Open-Meteo */
        var alt = cands[1];
        if (!alt) return [];
        return openMeteoGeocode(alt).then(function (m2) {
          return m2.map(function (r) { r.kind = kindFromName(r.name, r.kind); return r; });
        });
      });
    });
  }

  function geocode(query) {
    var q = String(query || "").trim();
    if (!q) return Promise.resolve([]);

    if (looksLikeAddress(q)) {
      var localHits = localAddressFallback(q);
      var mt = q.match(/([가-힣]{2,}(?:리|동|읍|면))\s*(?:산\s*)?\d/);
      var targetTok = mt ? mt[1] : "";
      var isSan = /(^|\s)산\s*\d/.test(q);
      var preferLocal = function (res) {
        res = res || [];
        /* 산 지번(‘… 이천리 산 1-2’)은 해외 지오코더가 번지를 거의 못 찾습니다.
           내장 색인이 시·군·읍·면까지 맞춘 근사 결과를 냈고, 원격 결과가 실제
           리·동 이름을 담지 못했으면 근사 결과를 1순위로 돌려줍니다. */
        if (!localHits.length) return res;
        var precise = targetTok && res.some(function (r) {
          return String((r.name || "") + " " + (r.area || "")).indexOf(targetTok) !== -1;
        });
        if (isSan || (targetTok && !precise)) {
          var seen = {}, out = [];
          localHits.concat(res).forEach(function (r) {
            var key = r.name + "@" + Number(r.lat).toFixed(3) + "," + Number(r.lon).toFixed(3);
            if (!seen[key]) { seen[key] = 1; out.push(r); }
          });
          return out;
        }
        return res;
      };

      if (isSan && localHits.length) {
        /* 산 지번은 Nominatim 원문만 확인해(운 좋게 정확히 찾으면 그것 사용) 못 찾으면
           내장 색인 근사 결과를 바로 사용합니다(Photon·Open-Meteo 왕복 생략). */
        return nominatimLooseSearch(q).then(preferLocal);
      }

      return nominatimLooseSearch(q).then(function (a) {
        if (a.length) return a;
        var stripped = stripTrailingNumber(q);
        return (stripped && stripped !== q ? nominatimLooseSearch(stripped) : Promise.resolve([])).then(function (b) {
          if (b.length) return b;
          return photonLoose(q).then(function (c) {
            if (c.length) return c;
            return geocodeName(q).then(function (n) {
              if (n.length) return n;
              return openMeteoGeocode(q).then(function (mm) {
                return mm.length ? mm : localHits;
              });
            });
          });
        });
      }).then(preferLocal);
    }

    return geocodeName(q).then(function (a) {
      if (a.length) return a;
      return nominatimLooseSearch(q).then(function (b) {
        if (b.length) return b;
        return photonLoose(q);
      });
    });
  }

  /* 좌표 → 한국어 지명 (Nominatim 역지오코딩) */
  function reverseGeocode(lat, lon) {
    var u = url("https://nominatim.openstreetmap.org/reverse", {
      lat: Number(lat).toFixed(6), lon: Number(lon).toFixed(6),
      format: "jsonv2", "accept-language": "ko", zoom: 18, addressdetails: 1
    });
    return getJSON(u).then(function (r) {
      if (!r || r.error) return null;
      var a = r.address || {};
      var name = a.village || a.hamlet || a.neighbourhood || a.quarter || a.suburb ||
        a.town || a.city_district || a.borough || r.name || "";

      /* 시·도 → 시·군·구 → 읍·면·동(·리) → 도로명(+건물번호) 순으로 자연스러운 한국어 주소 */
      var city = String(a.city || "").trim();
      var metro = /(특별시|광역시|특별자치시)$/.test(city);
      var sido = String(a.province || a.state || a.do || "").trim();
      if (!sido && (metro || !city)) sido = city;
      var borough = String(a.borough || a.municipality || a.county || "").trim();
      var cityDistrict = String(a.city_district || "").trim();
      if (!borough && /(구|군|시)$/.test(cityDistrict)) borough = cityDistrict;
      var sigungu = borough || (!metro && city && city !== sido ? city : "");
      var admin = [sido, sigungu].filter(function (p, i, arr) { return p && arr.indexOf(p) === i; }).join(" ");

      var addrParts = [];
      function add(p) {
        p = String(p || "").trim();
        if (p && addrParts.indexOf(p) === -1) addrParts.push(p);
      }
      add(sido); add(sigungu);
      add(a.town);
      add(a.suburb);
      add(a.neighbourhood);
      var dongLevel = 0;
      if (cityDistrict && cityDistrict !== borough && /(동|가|리)$/.test(cityDistrict)) { add(cityDistrict); dongLevel++; }
      if (a.suburb) dongLevel++;
      if (a.quarter) { add(a.quarter); dongLevel++; }
      if (a.hamlet) add(a.hamlet);
      if (a.village && !dongLevel) add(a.village);          /* 동·가가 있으면 법정리名 중복 방지 */
      var roadPart = [a.road || "", a.house_number || ""].filter(Boolean).join(" ").trim();
      if (roadPart) add(roadPart);
      var address = addrParts.join(" ");

      /* 주소 필드가 비어 있으면 display_name에서 "대한민국"·우편번호·지점名을 빼고 시·도 → 도로 순으로 */
      if (!sido && !sigungu) {
        var parts = String(r.display_name || "").split(",").map(function (s) { return s.trim(); })
          .filter(function (p) { return p && !/^\d{4,6}$/.test(p) && !/대한민국|South Korea|Korea/.test(p) && p !== (r.name || ""); });
        parts.reverse();
        if (parts.length) address = parts.join(" ");
      }

      return { name: name, area: admin, address: address, road: roadPart, place: r.name || "", full: r.display_name || "" };
    }).catch(function () { return null; });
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
    windDir8: windDir8,
    windArrow: windArrow,
    tideForDay: tideForDay,
    tideClass: tideClass,
    load: load,
    geocode: geocode,
    looksLikeAddress: looksLikeAddress,
    localAddressFallback: localAddressFallback,
    reverseGeocode: reverseGeocode,
    fmtHM: fmtHM,
    buildModel: buildModel
  };
})();
