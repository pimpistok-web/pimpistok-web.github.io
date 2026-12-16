/* =========================================================
   SharpTrade All-in-One — market data & technical engine
   - Curated KR/US universe with deterministic 180-day OHLCV
   - Optional live Yahoo chart fetch (explicitly requested only)
   - Real indicator math: MA, Bollinger, RSI(14), MACD(12,26,9), ATR
   - AI-style technical signal score with 4 sub-scores
   - User-configurable BUY / SELL signal rules + chart markers
   - Multi-condition screener helpers
   No dependencies. Exposed as window.Market (+ module.exports in Node).
   ========================================================= */
(function (global) {
  "use strict";

  /* =========================================================
     1. Deterministic PRNG (same series on every device/load)
     ========================================================= */
  function hashStr(s) {
    var h = 2166136261;
    s = String(s);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function rng(seed) {
    var t = seed >>> 0;
    return function () {
      t += 0x6d2b79f5;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gauss(rand) {
    var s = 0;
    for (var i = 0; i < 6; i++) s += rand();
    return (s - 3) / 0.7071;
  }

  /* =========================================================
     2. Universe
     ========================================================= */
  var UNIVERSE = [
    /* ---- KOSPI / KOSDAQ ---- */
    { code: "005930", name: "삼성전자", en: "Samsung Electronics", market: "KR", sector: "반도체", news: "semiconductor", price: 71500, vol: 0.016, drift: 0.0004, avgVol: 12000000 },
    { code: "000660", name: "SK하이닉스", en: "SK hynix", market: "KR", sector: "반도체", news: "semiconductor", price: 192000, vol: 0.026, drift: 0.0009, avgVol: 3500000 },
    { code: "035420", name: "NAVER", en: "NAVER", market: "KR", sector: "인터넷", news: "internet", price: 205000, vol: 0.020, drift: -0.0003, avgVol: 700000 },
    { code: "035720", name: "카카오", en: "Kakao", market: "KR", sector: "인터넷", news: "internet", price: 41200, vol: 0.028, drift: -0.0007, avgVol: 2000000 },
    { code: "005380", name: "현대차", en: "Hyundai Motor", market: "KR", sector: "자동차", news: "auto", price: 241000, vol: 0.017, drift: 0.0002, avgVol: 800000 },
    { code: "086520", name: "에코프로", en: "EcoPro", market: "KR", sector: "2차전지", news: "battery", price: 88000, vol: 0.040, drift: -0.0010, avgVol: 2600000 },
    { code: "034020", name: "두산에너빌리티", en: "Doosan Enerbility", market: "KR", sector: "기계", news: "machinery", price: 21450, vol: 0.030, drift: 0.0011, avgVol: 5000000 },
    { code: "012450", name: "한화에어로스페이스", en: "Hanwha Aerospace", market: "KR", sector: "방산", news: "defense", price: 342000, vol: 0.028, drift: 0.0012, avgVol: 400000 },
    { code: "051910", name: "LG화학", en: "LG Chem", market: "KR", sector: "화학", news: "battery", price: 320000, vol: 0.023, drift: -0.0008, avgVol: 500000 },
    { code: "006400", name: "삼성SDI", en: "Samsung SDI", market: "KR", sector: "2차전지", news: "battery", price: 248500, vol: 0.025, drift: -0.0009, avgVol: 700000 },
    { code: "068270", name: "셀트리온", en: "Celltrion", market: "KR", sector: "바이오", news: "bio", price: 186500, vol: 0.022, drift: 0.0003, avgVol: 900000 },
    { code: "373220", name: "LG에너지솔루션", en: "LG Energy Solution", market: "KR", sector: "2차전지", news: "battery", price: 401000, vol: 0.024, drift: -0.0006, avgVol: 300000 },
    { code: "005490", name: "POSCO홀딩스", en: "POSCO Holdings", market: "KR", sector: "철강", news: "steel", price: 372000, vol: 0.020, drift: -0.0002, avgVol: 350000 },
    { code: "000270", name: "기아", en: "Kia", market: "KR", sector: "자동차", news: "auto", price: 108500, vol: 0.018, drift: 0.0003, avgVol: 1200000 },
    { code: "196170", name: "알테오젠", en: "Alteogen", market: "KR", sector: "바이오", news: "bio", price: 315000, vol: 0.036, drift: 0.0013, avgVol: 600000 },
    { code: "042700", name: "한미반도체", en: "Hanmi Semiconductor", market: "KR", sector: "반도체", news: "semiconductor", price: 78000, vol: 0.034, drift: 0.0008, avgVol: 1500000 },

    /* ---- US ---- */
    { code: "NVDA", name: "엔비디아", en: "NVIDIA", market: "US", sector: "Semiconductors", news: "semiconductor", price: 132.6, vol: 0.030, drift: 0.0010, avgVol: 210000000 },
    { code: "AAPL", name: "애플", en: "Apple", market: "US", sector: "Consumer Tech", news: "consumer", price: 226.3, vol: 0.016, drift: 0.0003, avgVol: 52000000 },
    { code: "TSLA", name: "테슬라", en: "Tesla", market: "US", sector: "Automotive", news: "auto", price: 251.5, vol: 0.036, drift: -0.0004, avgVol: 95000000 },
    { code: "MSFT", name: "마이크로소프트", en: "Microsoft", market: "US", sector: "Software", news: "software", price: 418.0, vol: 0.014, drift: 0.0004, avgVol: 22000000 },
    { code: "META", name: "메타", en: "Meta Platforms", market: "US", sector: "Internet", news: "internet", price: 585.0, vol: 0.022, drift: 0.0007, avgVol: 14000000 },
    { code: "AMZN", name: "아마존", en: "Amazon", market: "US", sector: "E-commerce", news: "ecommerce", price: 201.5, vol: 0.020, drift: 0.0005, avgVol: 38000000 },
    { code: "AMD", name: "AMD", en: "Advanced Micro Devices", market: "US", sector: "Semiconductors", news: "semiconductor", price: 158.2, vol: 0.030, drift: -0.0003, avgVol: 45000000 },
    { code: "SPY", name: "S&P500 ETF", en: "SPDR S&P 500 ETF", market: "US", sector: "Index ETF", news: "etf", price: 561.0, vol: 0.009, drift: 0.0003, avgVol: 70000000 },
    { code: "GOOGL", name: "알파벳", en: "Alphabet", market: "US", sector: "Internet", news: "internet", price: 176.2, vol: 0.018, drift: 0.0002, avgVol: 25000000 },
    { code: "NFLX", name: "넷플릭스", en: "Netflix", market: "US", sector: "Media", news: "media", price: 612.4, vol: 0.024, drift: 0.0008, avgVol: 3000000 },
    { code: "AVGO", name: "브로드컴", en: "Broadcom", market: "US", sector: "Semiconductors", news: "semiconductor", price: 172.4, vol: 0.026, drift: 0.0009, avgVol: 28000000 },
    { code: "PLTR", name: "팔란티어", en: "Palantir", market: "US", sector: "Software", news: "software", price: 68.4, vol: 0.034, drift: 0.0014, avgVol: 55000000 },
    { code: "COIN", name: "코인베이스", en: "Coinbase", market: "US", sector: "Fintech", news: "fintech", price: 302.0, vol: 0.040, drift: -0.0006, avgVol: 9000000 },
    { code: "UBER", name: "우버", en: "Uber", market: "US", sector: "Mobility", news: "mobility", price: 72.8, vol: 0.023, drift: 0.0004, avgVol: 18000000 },
    { code: "JPM", name: "JP모건", en: "JPMorgan Chase", market: "US", sector: "Financials", news: "finance", price: 218.5, vol: 0.015, drift: 0.0004, avgVol: 9000000 },
    { code: "QQQ", name: "나스닥100 ETF", en: "Invesco QQQ", market: "US", sector: "Index ETF", news: "etf", price: 487.0, vol: 0.011, drift: 0.0004, avgVol: 32000000 }
  ];

  var BY_CODE = {};
  UNIVERSE.forEach(function (u) { BY_CODE[u.code] = u; });

  /* =========================================================
     3. Trading calendar + OHLCV generation
     ========================================================= */
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function iso(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

  function tradingDays(count, endDate) {
    var end = endDate ? new Date(endDate) : new Date();
    var out = [];
    var d = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    while (out.length < count) {
      var dow = d.getDay();
      if (dow !== 0 && dow !== 6) out.unshift(iso(d));
      d.setDate(d.getDate() - 1);
    }
    return out;
  }

  function decimalsFor(market) { return market === "KR" ? 0 : 2; }
  function roundTo(v, digits) {
    var m = Math.pow(10, digits);
    return Math.round(v * m) / m;
  }

  function buildSeries(profile, bars, endDate) {
    bars = bars || 180;
    var seed = hashStr(profile.code + "|st3");
    var rand = rng(seed);
    var vol = profile.vol;
    var phase = (hashStr(profile.code) % 628) / 100;
    var digits = decimalsFor(profile.market);

    var raw = [];
    var p = 1;
    for (var i = 0; i < bars; i++) {
      var cyc = Math.sin(i / 23 + phase) * 0.32 + Math.sin(i / 8 + phase * 1.7) * 0.16;
      var step = profile.drift + cyc * vol * 1.5 + gauss(rand) * vol;
      p *= 1 + step;
      raw.push(p);
    }
    var scale = profile.price / raw[raw.length - 1];
    var closes = raw.map(function (v) { return v * scale; });

    var dates = tradingDays(bars, endDate);
    var candles = [];
    for (var j = 0; j < bars; j++) {
      var close = closes[j];
      var prevClose = j === 0 ? close / (1 + profile.drift) : closes[j - 1];
      var open = prevClose * (1 + gauss(rand) * vol * 0.38);
      var hi = Math.max(open, close) * (1 + Math.abs(gauss(rand)) * vol * 0.55);
      var lo = Math.min(open, close) * (1 - Math.abs(gauss(rand)) * vol * 0.55);
      var chg = (close - prevClose) / prevClose;
      var volMul = 1 + gauss(rand) * 0.22 + Math.min(4, Math.abs(chg) * 62);
      if (rand() < 0.16) volMul *= 2.0 + rand() * 1.8;   /* occasional 2~3.5x volume spike */
      var volume = Math.max(1000, Math.round(profile.avgVol * Math.max(0.25, volMul)));
      candles.push({
        date: dates[j],
        open: roundTo(open, digits),
        high: roundTo(Math.max(hi, open, close), digits),
        low: roundTo(Math.min(lo, open, close), digits),
        close: roundTo(close, digits),
        volume: volume
      });
    }
    return candles;
  }

  function syntheticProfile(code, market) {
    var h = hashStr(code + "|custom");
    var isKr = market ? market === "KR" : /^\d{6}$/.test(code);
    var base = isKr ? 15000 + (h % 380000) : 25 + (h % 480);
    return {
      code: code.toUpperCase(),
      name: code.toUpperCase(),
      en: code.toUpperCase(),
      market: isKr ? "KR" : "US",
      sector: isKr ? "국내" : "Custom",
      news: "general",
      price: isKr ? Math.round(base / 10) * 10 : roundTo(base, 2),
      vol: 0.016 + ((h >> 8) % 26) / 1000,
      drift: (((h >> 3) % 21) - 10) / 12000,
      avgVol: isKr ? 200000 + (h % 3000000) : 1000000 + (h % 60000000),
      custom: true
    };
  }

  /* =========================================================
     4. Indicator math
     ========================================================= */
  function sma(values, n) {
    var out = new Array(values.length).fill(null);
    var sum = 0;
    for (var i = 0; i < values.length; i++) {
      sum += values[i];
      if (i >= n) sum -= values[i - n];
      if (i >= n - 1) out[i] = sum / n;
    }
    return out;
  }

  function ema(values, n) {
    var out = new Array(values.length).fill(null);
    var k = 2 / (n + 1);
    var prev = null;
    var sum = 0;
    for (var i = 0; i < values.length; i++) {
      var v = values[i];
      if (v === null || v === undefined) continue;
      if (prev === null) {
        sum += v;
        if (i >= n - 1) { prev = sum / n; out[i] = prev; }
      } else {
        prev = v * k + prev * (1 - k);
        out[i] = prev;
      }
    }
    return out;
  }

  function stdevAt(values, i, n) {
    var mean = 0;
    for (var j = i - n + 1; j <= i; j++) mean += values[j];
    mean /= n;
    var s = 0;
    for (var k = i - n + 1; k <= i; k++) { var d = values[k] - mean; s += d * d; }
    return Math.sqrt(s / n);
  }

  function bollinger(closes, n, mult) {
    n = n || 20; mult = mult || 2;
    var mid = sma(closes, n);
    var upper = new Array(closes.length).fill(null);
    var lower = new Array(closes.length).fill(null);
    var width = new Array(closes.length).fill(null);
    for (var i = n - 1; i < closes.length; i++) {
      var sd = stdevAt(closes, i, n);
      upper[i] = mid[i] + mult * sd;
      lower[i] = mid[i] - mult * sd;
      width[i] = mid[i] ? ((upper[i] - lower[i]) / mid[i]) * 100 : null;
    }
    return { mid: mid, upper: upper, lower: lower, width: width };
  }

  function rsiSeries(closes, n) {
    n = n || 14;
    var out = new Array(closes.length).fill(null);
    var gain = 0, loss = 0;
    for (var i = 1; i < closes.length; i++) {
      var d = closes[i] - closes[i - 1];
      var g = d > 0 ? d : 0;
      var l = d < 0 ? -d : 0;
      if (i <= n) {
        gain += g; loss += l;
        if (i === n) {
          gain /= n; loss /= n;
          out[i] = rsiFrom(gain, loss);
        }
      } else {
        gain = (gain * (n - 1) + g) / n;
        loss = (loss * (n - 1) + l) / n;
        out[i] = rsiFrom(gain, loss);
      }
    }
    return out;
  }

  function rsiFrom(gain, loss) {
    if (loss === 0) return gain === 0 ? 50 : 100;
    var rs = gain / loss;
    return 100 - 100 / (1 + rs);
  }

  function macdSeries(closes, fast, slow, signalLen) {
    fast = fast || 12; slow = slow || 26; signalLen = signalLen || 9;
    var eFast = ema(closes, fast);
    var eSlow = ema(closes, slow);
    var macd = new Array(closes.length).fill(null);
    for (var i = 0; i < closes.length; i++) {
      if (eFast[i] !== null && eSlow[i] !== null) macd[i] = eFast[i] - eSlow[i];
    }
    var firstIdx = -1;
    for (var f = 0; f < macd.length; f++) { if (macd[f] !== null) { firstIdx = f; break; } }
    var signal = new Array(closes.length).fill(null);
    var hist = new Array(closes.length).fill(null);
    if (firstIdx >= 0) {
      var sub = macd.slice(firstIdx);
      var s = ema(sub, signalLen);
      for (var j = 0; j < s.length; j++) {
        if (s[j] !== null) {
          signal[firstIdx + j] = s[j];
          hist[firstIdx + j] = macd[firstIdx + j] - s[j];
        }
      }
    }
    return { macd: macd, signal: signal, hist: hist };
  }

  function atrSeries(candles, n) {
    n = n || 14;
    var out = new Array(candles.length).fill(null);
    var trs = [];
    for (var i = 0; i < candles.length; i++) {
      var c = candles[i];
      var prev = i > 0 ? candles[i - 1].close : c.close;
      var tr = Math.max(c.high - c.low, Math.abs(c.high - prev), Math.abs(c.low - prev));
      trs.push(tr);
      if (i === n - 1) {
        var s = 0;
        for (var j = 0; j < n; j++) s += trs[j];
        out[i] = s / n;
      } else if (i >= n) {
        out[i] = (out[i - 1] * (n - 1) + tr) / n;
      }
    }
    return out;
  }

  /* =========================================================
     5. Indicator bundle
     ========================================================= */
  function indicators(candles) {
    var closes = candles.map(function (c) { return c.close; });
    var vols = candles.map(function (c) { return c.volume; });
    var ma5 = sma(closes, 5);
    var ma20 = sma(closes, 20);
    var ma60 = sma(closes, 60);
    var ma120 = sma(closes, 120);
    var bb = bollinger(closes, 20, 2);
    var rsi = rsiSeries(closes, 14);
    var macd = macdSeries(closes, 12, 26, 9);
    var atr = atrSeries(candles, 14);
    var volMa20 = sma(vols, 20);
    var volRatio = new Array(candles.length).fill(null);
    for (var i = 0; i < candles.length; i++) {
      if (volMa20[i]) volRatio[i] = vols[i] / volMa20[i];
    }
    return {
      closes: closes, vols: vols,
      ma5: ma5, ma20: ma20, ma60: ma60, ma120: ma120,
      bb: bb, rsi: rsi, macd: macd, atr: atr,
      volMa20: volMa20, volRatio: volRatio
    };
  }

  /* =========================================================
     6. User-configurable BUY / SELL signal rules
     ========================================================= */
  var DEFAULT_SIGNALS = {
    rsiBuy: 30,      /* RSI <= N  → 매수 신호 */
    rsiSell: 70,     /* RSI >= M  → 매도 신호 */
    volSpike: 200,   /* 거래량 >= 20일 평균의 N% → 매수 신호 */
    maGolden: true,  /* MA5 골든크로스 → 매수 */
    maDead: true,    /* MA5 데드크로스 → 매도 */
    bbLower: true,   /* 볼린저 하단 이탈 후 복귀 → 매수 */
    bbUpper: true    /* 볼린저 상단 터치 → 매도 */
  };

  function normalizeSignals(cfg) {
    var out = {};
    Object.keys(DEFAULT_SIGNALS).forEach(function (k) { out[k] = DEFAULT_SIGNALS[k]; });
    if (cfg && typeof cfg === "object") {
      ["rsiBuy", "rsiSell", "volSpike"].forEach(function (k) {
        var v = Number(cfg[k]);
        if (isFinite(v) && v > 0) out[k] = v;
      });
      ["maGolden", "maDead", "bbLower", "bbUpper"].forEach(function (k) {
        if (typeof cfg[k] === "boolean") out[k] = cfg[k];
      });
    }
    out.rsiBuy = Math.max(1, Math.min(99, out.rsiBuy));
    out.rsiSell = Math.max(out.rsiBuy + 1, Math.min(100, out.rsiSell));
    out.volSpike = Math.max(50, Math.min(1000, out.volSpike));
    return out;
  }

  function detectMarkers(candles, ind, cfg) {
    cfg = normalizeSignals(cfg);
    var out = [];

    function add(i, kind, side) {
      if (i < 0 || i >= candles.length) return;
      out.push({ i: i, kind: kind, side: side });
    }

    for (var i = Math.max(1, 15); i < candles.length; i++) {
      var a5 = ind.ma5[i], a5p = ind.ma5[i - 1];
      var a20 = ind.ma20[i], a20p = ind.ma20[i - 1];
      if (cfg.maGolden && a5 !== null && a20 !== null && a5p !== null && a20p !== null && a5p <= a20p && a5 > a20) add(i, "MA_G", "buy");
      if (cfg.maDead && a5 !== null && a20 !== null && a5p !== null && a20p !== null && a5p >= a20p && a5 < a20) add(i, "MA_D", "sell");

      var r0 = ind.rsi[i - 1], r1 = ind.rsi[i];
      if (r0 !== null && r1 !== null) {
        if (r0 > cfg.rsiBuy && r1 <= cfg.rsiBuy) add(i, "RSI_B", "buy");
        else if (r1 <= cfg.rsiBuy && r1 > r0 && (ind.rsi[i - 2] === null || r0 <= ind.rsi[i - 2])) add(i, "RSI_B", "buy");
        if (r0 < cfg.rsiSell && r1 >= cfg.rsiSell) add(i, "RSI_S", "sell");
      }

      var c = candles[i];
      if (cfg.bbLower && ind.bb.lower[i] !== null) {
        if (c.low <= ind.bb.lower[i] * 1.002 && c.close > ind.bb.lower[i]) add(i, "BB_B", "buy");
      }
      if (cfg.bbUpper && ind.bb.upper[i] !== null) {
        if (c.high >= ind.bb.upper[i] * 0.998 && c.close < ind.bb.upper[i]) add(i, "BB_S", "sell");
      }

      var vr = ind.volRatio[i];
      if (vr !== null && vr * 100 >= cfg.volSpike && c.close > c.open) add(i, "VOL_B", "buy");
    }
    return out;
  }

  /* =========================================================
     7. Technical signal score (0~100) + breakdown
     ========================================================= */
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function analyze(candles, code, market, cfg) {
    cfg = normalizeSignals(cfg);
    var ind = indicators(candles);
    var n = candles.length - 1;
    var last = candles[n];
    var prev = candles[n - 1] || last;

    var price = last.close;
    var change = price - prev.close;
    var changePct = prev.close ? (change / prev.close) * 100 : 0;
    var ma5 = ind.ma5[n], ma20 = ind.ma20[n], ma60 = ind.ma60[n], ma120 = ind.ma120[n];
    var rsi = ind.rsi[n];
    var hist = ind.macd.hist[n];
    var histPrev = ind.macd.hist[n - 1];
    var macdLine = ind.macd.macd[n];
    var signalLine = ind.macd.signal[n];
    var upper = ind.bb.upper[n], lower = ind.bb.lower[n], mid = ind.bb.mid[n];
    var bandWidth = ind.bb.width[n];
    var volRatio = ind.volRatio[n];
    var atr = ind.atr[n];
    var atrPct = price ? (atr / price) * 100 : 0;
    var pctB = (upper !== null && lower !== null && upper > lower) ? (price - lower) / (upper - lower) : null;

    var markers = detectMarkers(candles, ind, cfg);

    function slope(arr, back) {
      var a = arr[n], b = arr[n - back];
      if (a === null || b === null || !b) return null;
      return ((a - b) / b) * 100;
    }
    var ma20Slope = slope(ind.ma20, 5);

    /* ---------- trend ---------- */
    var trend = 50, trendNotes = [];
    if (ma20 !== null) {
      if (price > ma20) { trend += 9; trendNotes.push(["priceAboveMa20", (price / ma20 - 1) * 100]); }
      else { trend -= 9; trendNotes.push(["priceBelowMa20", (price / ma20 - 1) * 100]); }
    }
    if (ma5 !== null && ma20 !== null) {
      if (ma5 > ma20) { trend += 8; trendNotes.push(["ma5AboveMa20"]); }
      else { trend -= 8; trendNotes.push(["ma5BelowMa20"]); }
    }
    if (ma20 !== null && ma60 !== null) {
      if (ma20 > ma60) { trend += 8; trendNotes.push(["ma20AboveMa60"]); }
      else { trend -= 8; trendNotes.push(["ma20BelowMa60"]); }
    }
    if (ma60 !== null) { if (price > ma60) trend += 6; else trend -= 6; }
    if (ma120 !== null) { if (price > ma120) trend += 5; else trend -= 5; }
    if (ma20Slope !== null) {
      if (ma20Slope > 0.5) { trend += 7; trendNotes.push(["ma20Rising", ma20Slope]); }
      else if (ma20Slope < -0.5) { trend -= 7; trendNotes.push(["ma20Falling", ma20Slope]); }
    }
    var aligned = (ma5 !== null && ma20 !== null && ma60 !== null && ma5 > ma20 && ma20 > ma60);
    var inverse = (ma5 !== null && ma20 !== null && ma60 !== null && ma5 < ma20 && ma20 < ma60);
    trend = clamp(trend, 0, 100);

    /* ---------- momentum ---------- */
    var momentum = 50, momNotes = [];
    if (rsi !== null) {
      if (rsi < 30) { momentum += 10; momNotes.push(["rsiOversold", rsi]); }
      else if (rsi < 45) { momentum += 4; momNotes.push(["rsiWeak", rsi]); }
      else if (rsi <= 65) { momentum += 9; momNotes.push(["rsiNeutral", rsi]); }
      else if (rsi <= 72) { momentum += 2; momNotes.push(["rsiWarm", rsi]); }
      else { momentum -= 14; momNotes.push(["rsiOverbought", rsi]); }
    }
    if (hist !== null) {
      if (hist > 0) { momentum += 10; momNotes.push(["macdPositive", hist]); }
      else { momentum -= 10; momNotes.push(["macdNegative", hist]); }
      if (histPrev !== null && hist > histPrev) { momentum += 5; momNotes.push(["macdRising"]); }
      else if (histPrev !== null) { momentum -= 4; momNotes.push(["macdFalling"]); }
    }
    if (changePct > 0) momentum += 3; else if (changePct < 0) momentum -= 3;
    momentum = clamp(momentum, 0, 100);

    /* ---------- volatility ---------- */
    var volatility = 50, volaNotes = [];
    if (pctB !== null) {
      if (pctB < 0.08) { volatility += 14; volaNotes.push(["bbLowerTouch", pctB]); }
      else if (pctB < 0.3) { volatility += 7; volaNotes.push(["bbLowerHalf", pctB]); }
      else if (pctB > 0.95) { volatility -= 12; volaNotes.push(["bbUpperTouch", pctB]); }
      else if (pctB > 0.8) { volatility -= 5; volaNotes.push(["bbUpperHalf", pctB]); }
      else { volaNotes.push(["bbMid", pctB]); }
    }
    if (bandWidth !== null && bandWidth > 12) { volatility -= 8; volaNotes.push(["bbWide", bandWidth]); }
    else if (bandWidth !== null && bandWidth < 4) { volatility += 5; volaNotes.push(["bbSqueeze", bandWidth]); }
    if (atrPct > 6) { volatility -= 6; volaNotes.push(["atrHigh", atrPct]); }
    volatility = clamp(volatility, 0, 100);

    /* ---------- volume ---------- */
    var volume = 50, volNotes = [];
    if (volRatio !== null) {
      if (volRatio >= 2.2 && changePct > 0) { volume += 22; volNotes.push(["volSurgeUp", volRatio]); }
      else if (volRatio >= 1.5) { volume += 12; volNotes.push(["volRising", volRatio]); }
      else if (volRatio < 0.7) { volume -= 8; volNotes.push(["volThin", volRatio]); }
      else { volNotes.push(["volNormal", volRatio]); }
    }
    volume = clamp(volume, 0, 100);

    var score = Math.round(trend * 0.35 + momentum * 0.30 + volatility * 0.15 + volume * 0.20);
    score = clamp(score, 0, 100);

    var statusKey;
    if (score >= 70) statusKey = "strong";
    else if (score >= 58) statusKey = "turn";
    else if (score >= 44) statusKey = "neutral";
    else statusKey = "hot";

    /* ---------- condition flags (fixed screening presets) ---------- */
    function crossedUp(fast, slow, back) {
      back = back || 3;
      for (var i = Math.max(1, n - back + 1); i <= n; i++) {
        if (fast[i] !== null && slow[i] !== null && fast[i - 1] !== null && slow[i - 1] !== null &&
            fast[i - 1] <= slow[i - 1] && fast[i] > slow[i]) return true;
      }
      return false;
    }
    function crossedDown(fast, slow, back) {
      back = back || 3;
      for (var i = Math.max(1, n - back + 1); i <= n; i++) {
        if (fast[i] !== null && slow[i] !== null && fast[i - 1] !== null && slow[i - 1] !== null &&
            fast[i - 1] >= slow[i - 1] && fast[i] < slow[i]) return true;
      }
      return false;
    }
    var high20 = null;
    for (var k = Math.max(0, n - 20); k < n; k++) high20 = high20 === null ? candles[k].high : Math.max(high20, candles[k].high);
    var higherHigh = high20 !== null && last.close >= high20 * 0.99;

    var conds = {
      golden: crossedUp(ind.ma5, ind.ma20, 3),
      rsiOversold: rsi !== null && rsi <= 35,
      bbLower: lower !== null && last.low <= lower * 1.005,
      volumeSurge: volRatio !== null && volRatio >= 2,
      aligned: aligned,
      momentumBreak: higherHigh && changePct > 0.15,
      aboveMa20: ma20 !== null && price > ma20,
      inverse: inverse
    };

    /* ---------- user rule signals ---------- */
    var recent = markers.filter(function (m) { return m.i >= n - 2; });
    var buys = recent.filter(function (m) { return m.side === "buy"; });
    var sells = recent.filter(function (m) { return m.side === "sell"; });

    /* state-based "now" signals (also used for screener badges) */
    var nowBuy = false, nowSell = false, nowKinds = [];
    if (rsi !== null && rsi <= cfg.rsiBuy) { nowBuy = true; nowKinds.push("RSI_B"); }
    if (cfg.bbLower && lower !== null && last.low <= lower * 1.005 && last.close >= last.open) { nowBuy = true; nowKinds.push("BB_B"); }
    if (volRatio !== null && volRatio * 100 >= cfg.volSpike && changePct > 0) { nowBuy = true; nowKinds.push("VOL_B"); }
    if (cfg.maGolden && crossedUp(ind.ma5, ind.ma20, 2)) { nowBuy = true; nowKinds.push("MA_G"); }
    if (rsi !== null && rsi >= cfg.rsiSell) { nowSell = true; nowKinds.push("RSI_S"); }
    if (cfg.bbUpper && upper !== null && last.high >= upper * 0.998) { nowSell = true; nowKinds.push("BB_S"); }
    if (cfg.maDead && crossedDown(ind.ma5, ind.ma20, 2)) { nowSell = true; nowKinds.push("MA_D"); }

    var latest = null;
    if (nowBuy && nowSell) latest = "mixed";
    else if (nowBuy) latest = "buy";
    else if (nowSell) latest = "sell";
    else if (buys.length && sells.length) latest = "mixed";
    else if (buys.length) latest = "buy";
    else if (sells.length) latest = "sell";

    var lastBuy = null, lastSell = null;
    for (var b = markers.length - 1; b >= 0; b--) {
      if (!lastBuy && markers[b].side === "buy") lastBuy = markers[b];
      if (!lastSell && markers[b].side === "sell") lastSell = markers[b];
      if (lastBuy && lastSell) break;
    }

    return {
      code: code,
      market: market,
      candles: candles,
      ind: ind,
      markers: markers,
      recentMarkers: recent,
      score: score,
      statusKey: statusKey,
      parts: { trend: Math.round(trend), momentum: Math.round(momentum), volatility: Math.round(volatility), volume: Math.round(volume) },
      notes: { trend: trendNotes, momentum: momNotes, volatility: volaNotes, volume: volNotes },
      signals: {
        latest: latest,
        now: { buy: nowBuy, sell: nowSell, kinds: nowKinds },
        buys: buys.length, sells: sells.length,
        recent: recent, lastBuy: lastBuy, lastSell: lastSell
      },
      cfg: cfg,
      snap: {
        price: price, change: change, changePct: changePct,
        ma5: ma5, ma20: ma20, ma60: ma60, ma120: ma120,
        rsi: rsi, macd: macdLine, signal: signalLine, hist: hist, histPrev: histPrev,
        bbUpper: upper, bbLower: lower, bbMid: mid, bandWidth: bandWidth, pctB: pctB,
        volRatio: volRatio, atr: atr, atrPct: atrPct,
        vol: last.volume, date: last.date,
        high20: high20, ma20Slope: ma20Slope
      },
      conds: conds
    };
  }

  /* =========================================================
     8. Public API — series cache & optional live fetch
     ========================================================= */
  var cache = {};
  var analysisCache = {};

  /* ---- full KOSPI/KOSDAQ index (assets/js/krx_index.js, optional) ---- */
  var krxMap = null;
  function krxIndex() {
    if (krxMap) return krxMap;
    var map = {};
    var idx = global.KRX_INDEX;
    if (idx && idx.byCode) {
      map = idx.byCode;
    } else if (global.KRX_STOCKS && global.KRX_STOCKS.length) {
      var q = {};
      (global.KRX_KOSDAQ || []).forEach(function (c) { q[c] = 1; });
      global.KRX_STOCKS.forEach(function (row) {
        map[row[0]] = { code: row[0], name: row[1], board: q[row[0]] ? "KOSDAQ" : "KOSPI" };
      });
    }
    krxMap = map;
    return map;
  }

  function krxEntry(code) {
    var map = krxIndex();
    return map[code] || null;
  }

  function krxListing(code) {
    var hit = krxEntry(code);
    if (!hit) return null;
    var p = syntheticProfile(code, "KR");
    p.name = hit.name;
    p.en = hit.name;
    p.board = hit.board || "KOSPI";
    p.listed = true;
    return p;
  }

  function profileFor(code, market) {
    var raw = String(code || "").trim();
    var upper = raw.toUpperCase();
    if (BY_CODE[raw]) return BY_CODE[raw];
    if (BY_CODE[upper]) return BY_CODE[upper];
    var listed = /^[0-9]{6}$/.test(raw) ? krxListing(raw) : null;
    if (listed) return listed;
    return syntheticProfile(upper, market);
  }

  function getSeries(code, market, bars) {
    var prof = profileFor(code, market);
    var key = prof.code + "|" + (bars || 180);
    if (!cache[key]) cache[key] = buildSeries(prof, bars || 180);
    return cache[key];
  }

  function getStock(code, market) {
    var prof = profileFor(code, market);
    return {
      code: prof.code, name: prof.name, en: prof.en, market: prof.market,
      sector: prof.sector, news: prof.news, custom: !!prof.custom,
      board: prof.board || (prof.market === "KR"
        ? ((krxEntry(prof.code) || {}).board || "KOSPI/KOSDAQ")
        : "US"),
      listed: !!prof.listed
    };
  }

  function cfgKey(cfg) {
    cfg = normalizeSignals(cfg);
    return [cfg.rsiBuy, cfg.rsiSell, cfg.volSpike, cfg.maGolden ? 1 : 0, cfg.maDead ? 1 : 0, cfg.bbLower ? 1 : 0, cfg.bbUpper ? 1 : 0].join("|");
  }

  function analysis(code, market, cfg) {
    var prof = profileFor(code, market);
    var key = prof.code + "#" + cfgKey(cfg);
    if (analysisCache[key]) return analysisCache[key];
    var candles = getSeries(prof.code, prof.market);
    var a = analyze(candles, prof.code, prof.market, cfg);
    a.stock = getStock(prof.code, prof.market);
    analysisCache[key] = a;
    return a;
  }

  function universeAnalyses(filter, cfg) {
    return UNIVERSE.filter(function (u) { return !filter || filter === "all" || u.market === filter; })
      .map(function (u) { return analysis(u.code, u.market, cfg); });
  }

  /* Optional live daily candles via the public Yahoo chart endpoint.
     Only called after an explicit user action, so an environment without
     CORS/network never logs errors on page load. */
  function fetchLive(code, market, cb) {
    var sym = market === "KR" ? code + ".KS" : code;
    var url = "https://query1.finance.yahoo.com/v8/finance/chart/" +
      encodeURIComponent(sym) + "?range=1y&interval=1d";
    var finished = false;
    var timer = setTimeout(function () {
      if (!finished) { finished = true; cb(null, "timeout"); }
    }, 6000);

    function done(err, data) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      cb(err, data);
    }

    if (typeof fetch !== "function") { done(new Error("no-fetch")); return; }
    fetch(url, { headers: { Accept: "application/json" } })
      .then(function (r) { if (!r.ok) throw new Error("http-" + r.status); return r.json(); })
      .then(function (j) {
        var res = j && j.chart && j.chart.result && j.chart.result[0];
        if (!res || !res.timestamp || !res.indicators) throw new Error("bad-payload");
        var q = res.indicators.quote[0];
        var candles = [];
        for (var i = 0; i < res.timestamp.length; i++) {
          if (q.close[i] === null || q.open[i] === null) continue;
          var d = new Date(res.timestamp[i] * 1000);
          candles.push({
            date: iso(d),
            open: q.open[i], high: q.high[i], low: q.low[i], close: q.close[i],
            volume: q.volume[i] || 0
          });
        }
        if (candles.length < 60) throw new Error("too-short");
        done(null, candles.slice(-180));
      })
      .catch(function (e) { done(e); });
  }

  /* =========================================================
     9. Screener presets & custom filter
     ========================================================= */
  var PRESETS = [
    { id: "golden", label: "골든크로스 (5>20)" },
    { id: "rsi", label: "RSI 과매도 반등 (≤35)" },
    { id: "bb", label: "볼린저 하단 터치" },
    { id: "volume", label: "거래량 급증 (200%+)" },
    { id: "aligned", label: "정배열 추세 (5>20>60)" },
    { id: "momentum", label: "단기 모멘텀 돌파" }
  ];

  function matchPreset(a, id) {
    switch (id) {
      case "golden": return a.conds.golden;
      case "rsi": return a.conds.rsiOversold;
      case "bb": return a.conds.bbLower;
      case "volume": return a.conds.volumeSurge;
      case "aligned": return a.conds.aligned;
      case "momentum": return a.conds.momentumBreak;
      default: return true;
    }
  }

  function runScreener(opts) {
    opts = opts || {};
    var market = opts.market || "all";
    var preset = opts.preset || "none";
    var c = opts.custom || {};
    var cfg = normalizeSignals(opts.cfg);
    var list = universeAnalyses(market, cfg);

    var rows = list.filter(function (a) {
      if (preset !== "none" && !matchPreset(a, preset)) return false;
      var s = a.snap;
      if (c.minRsi !== "" && c.minRsi !== null && c.minRsi !== undefined && (s.rsi === null || s.rsi < Number(c.minRsi))) return false;
      if (c.maxRsi !== "" && c.maxRsi !== null && c.maxRsi !== undefined && (s.rsi === null || s.rsi > Number(c.maxRsi))) return false;
      if (c.ma20 === "above" && !(s.ma20 !== null && s.price > s.ma20)) return false;
      if (c.ma20 === "below" && !(s.ma20 !== null && s.price < s.ma20)) return false;
      if (c.ma60 === "above" && !(s.ma60 !== null && s.price > s.ma60)) return false;
      if (c.ma60 === "below" && !(s.ma60 !== null && s.price < s.ma60)) return false;
      if (c.golden && !a.conds.golden) return false;
      if (c.bbLower && !a.conds.bbLower) return false;
      if (c.minVolRatio && (s.volRatio === null || s.volRatio < Number(c.minVolRatio))) return false;
      if (c.minScore && a.score < Number(c.minScore)) return false;
      if (c.minChange && s.changePct < Number(c.minChange)) return false;
      if (c.signal && c.signal !== "any" && a.signals.latest !== c.signal) return false;
      return true;
    });

    rows.sort(function (x, y) { return y.score - x.score; });
    rows.forEach(function (a) {
      var matched = [];
      if (a.conds.golden) matched.push("golden");
      if (a.conds.rsiOversold) matched.push("rsi");
      if (a.conds.bbLower) matched.push("bb");
      if (a.conds.volumeSurge) matched.push("volume");
      if (a.conds.aligned) matched.push("aligned");
      if (a.conds.momentumBreak) matched.push("momentum");
      a.matched = matched;
    });
    return rows;
  }

  function topSignals(count, market, cfg) {
    var list = universeAnalyses(market || "all", cfg);
    list.sort(function (a, b) { return b.score - a.score; });
    return list.slice(0, count || 5);
  }

  /* =========================================================
     10. Export
     ========================================================= */
  var api = {
    UNIVERSE: UNIVERSE,
    KRX_STOCKS: function () { return global.KRX_STOCKS || []; },
    krxEntry: krxEntry,
    krxIndex: krxIndex,
    PRESETS: PRESETS,
    DEFAULT_SIGNALS: DEFAULT_SIGNALS,
    normalizeSignals: normalizeSignals,
    getStock: getStock,
    getSeries: getSeries,
    analysis: analysis,
    analyze: analyze,
    indicators: indicators,
    detectMarkers: detectMarkers,
    universeAnalyses: universeAnalyses,
    runScreener: runScreener,
    matchPreset: matchPreset,
    topSignals: topSignals,
    fetchLive: fetchLive,
    sma: sma, ema: ema, bollinger: bollinger, rsiSeries: rsiSeries, macdSeries: macdSeries, atrSeries: atrSeries,
    tradingDays: tradingDays,
    buildSeries: buildSeries,
    syntheticProfile: syntheticProfile
  };

  global.Market = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
