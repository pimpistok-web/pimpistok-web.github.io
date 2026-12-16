/* =========================================================
   SharpTrade — data layer
   localStorage persistence, statistics, CSV import/export.
   No dependencies. Exposed as window.Store.
   ========================================================= */
(function () {
  "use strict";

  var KEY = "sharptrade.allinone.v1";
  var VERSION = "2.3.0";
  var FREE_LIMIT = 30;

  /* Deployed SharpTrade realtime server (Cloudflare Worker).
     Pre-filled so the app shows live quotes, candles, news and disclosures
     out of the box. The user can change it or switch it off in Settings. */
  var DEFAULT_WORKER_URL = "https://sharptrade-worker.pimpistok.workers.dev";

  var DEFAULT_SETTINGS = {
    lang: "ko",
    currency: "KRW",
    theme: "dark",
    pro: false,
    /* user BUY / SELL signal thresholds (chart + screener) */
    signals: {
      rsiBuy: 30,
      rsiSell: 70,
      volSpike: 200,
      maGolden: true,
      maDead: true,
      bbLower: true,
      bbUpper: true
    },
    /* SharpTrade realtime server (Cloudflare Worker). Empty = built-in data. */
    workerUrl: DEFAULT_WORKER_URL,
    /* true = the user switched the realtime server off (keep it off despite the default) */
    workerOff: false,
    /* saved custom screener formulas */
    formulas: []
  };

  /* ---------- date helpers ---------- */
  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  function isoDate(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function todayISO() {
    return isoDate(new Date());
  }

  function parseDate(iso) {
    if (!iso) return null;
    var p = String(iso).split("-");
    if (p.length !== 3) return null;
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function addDaysISO(iso, days) {
    var d = parseDate(iso) || new Date();
    d.setDate(d.getDate() + days);
    return isoDate(d);
  }

  /* ---------- state ---------- */
  var state = null;

  function defaults() {
    return {
      version: VERSION,
      trades: [],
      settings: Object.assign({}, DEFAULT_SETTINGS),
      updatedAt: new Date().toISOString()
    };
  }

  function normalizeSettings(s) {
    var out = Object.assign({}, DEFAULT_SETTINGS);
    if (s && typeof s === "object") {
      if (s.lang === "ko" || s.lang === "en") out.lang = s.lang;
      if (s.currency === "KRW" || s.currency === "USD") out.currency = s.currency;
      if (s.theme === "dark" || s.theme === "light") out.theme = s.theme;
      out.pro = !!s.pro;
      if (typeof s.workerUrl === "string") out.workerUrl = s.workerUrl.trim().slice(0, 200);
      out.workerOff = !!s.workerOff;
      /* nobody has switched it off and no address is saved → use the shipped realtime server */
      if (!out.workerOff && !out.workerUrl) out.workerUrl = DEFAULT_WORKER_URL;
      if (s.signals && typeof s.signals === "object") {
        Object.keys(out.signals).forEach(function (k) {
          if (s.signals[k] !== undefined) out.signals[k] = s.signals[k];
        });
      }
      if (Array.isArray(s.formulas)) {
        out.formulas = s.formulas.filter(function (f) { return f && typeof f === "object" && f.name; }).map(function (f) {
          return {
            id: f.id || "f" + Math.random().toString(36).slice(2, 9),
            name: String(f.name).slice(0, 40),
            market: f.market === "KR" || f.market === "US" ? f.market : "all",
            preset: f.preset || "none",
            custom: f.custom && typeof f.custom === "object" ? f.custom : {},
            createdAt: f.createdAt || new Date().toISOString()
          };
        });
      }
    }
    return out;
  }

  function normalizeTrade(t) {
    return {
      id: t.id || "t" + Math.random().toString(36).slice(2, 10),
      date: t.date || todayISO(),
      ticker: String(t.ticker || "").trim(),
      side: t.side === "short" ? "short" : "long",
      entry: num(t.entry),
      exit: t.exit === null || t.exit === undefined || t.exit === "" ? null : num(t.exit),
      stop: t.stop === null || t.stop === undefined || t.stop === "" ? null : num(t.stop),
      shares: num(t.shares),
      fees: num(t.fees),
      setup: t.setup || "",
      emotion: t.emotion || "",
      notes: t.notes || ""
    };
  }

  function num(v) {
    var n = typeof v === "number" ? v : parseFloat(String(v == null ? "" : v).replace(/[,\s₩$]/g, ""));
    return isFinite(n) ? n : 0;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) { state = defaults(); return state; }
      var parsed = JSON.parse(raw);
      state = {
        version: VERSION,
        trades: Array.isArray(parsed.trades) ? parsed.trades.map(normalizeTrade) : [],
        settings: normalizeSettings(parsed.settings),
        updatedAt: parsed.updatedAt || new Date().toISOString()
      };
    } catch (e) {
      state = defaults();
    }
    return state;
  }

  function save() {
    state.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  function getState() {
    if (!state) load();
    return state;
  }

  function getSettings() { return getState().settings; }

  function setSettings(patch) {
    var s = getState().settings;
    Object.keys(patch).forEach(function (k) { s[k] = patch[k]; });
    save();
    return s;
  }

  function getTrades() { return getState().trades.slice(); }

  function addTrade(t) {
    var trade = normalizeTrade(t);
    getState().trades.push(trade);
    save();
    return trade;
  }

  function updateTrade(id, patch) {
    var list = getState().trades;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) {
        list[i] = normalizeTrade(Object.assign({}, list[i], patch, { id: id }));
        save();
        return list[i];
      }
    }
    return null;
  }

  function deleteTrade(id) {
    var list = getState().trades;
    var next = list.filter(function (t) { return t.id !== id; });
    if (next.length === list.length) return false;
    getState().trades = next;
    save();
    return true;
  }

  function clearAll() {
    state = defaults();
    save();
  }

  function replaceAll(trades, settings) {
    state = defaults();
    state.trades = (trades || []).map(normalizeTrade);
    state.settings = normalizeSettings(settings || {});
    save();
  }

  /* ---------- signal settings & saved screener formulas ---------- */
  function getSignals() { return Object.assign({}, getState().settings.signals); }

  function setSignals(patch) {
    var s = getState().settings;
    s.signals = Object.assign({}, s.signals, patch || {});
    save();
    return s.signals;
  }

  function getFormulas() { return (getState().settings.formulas || []).slice(); }

  function saveFormula(formula) {
    var s = getState().settings;
    var list = s.formulas || [];
    var f = {
      id: formula.id || "f" + Math.random().toString(36).slice(2, 9),
      name: String(formula.name || "").trim().slice(0, 40),
      market: formula.market || "all",
      preset: formula.preset || "none",
      custom: formula.custom || {},
      createdAt: formula.createdAt || new Date().toISOString()
    };
    if (!f.name) return null;
    var replaced = false;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === f.id) { list[i] = f; replaced = true; break; }
    }
    if (!replaced) list.push(f);
    s.formulas = list;
    save();
    return f;
  }

  function deleteFormula(id) {
    var s = getState().settings;
    var before = (s.formulas || []).length;
    s.formulas = (s.formulas || []).filter(function (f) { return f.id !== id; });
    save();
    return s.formulas.length !== before;
  }

  function tradeCount() { return getState().trades.length; }
  function isPro() { return !!getState().settings.pro; }
  function canAdd() { return isPro() || tradeCount() < FREE_LIMIT; }

  /* ---------- trade math ---------- */
  function isClosed(t) { return t.exit !== null && t.exit !== undefined; }

  function grossPnl(t) {
    if (!isClosed(t)) return 0;
    var dir = t.side === "short" ? -1 : 1;
    return (t.exit - t.entry) * t.shares * dir;
  }

  function netPnl(t) { return isClosed(t) ? grossPnl(t) - t.fees : 0; }

  function riskPerShare(t) {
    if (t.stop === null || t.stop === undefined) return null;
    var r = Math.abs(t.entry - t.stop);
    return r > 0 ? r : null;
  }

  function rMultiple(t) {
    if (!isClosed(t)) return null;
    var rps = riskPerShare(t);
    if (!rps) return null;
    var risk = rps * t.shares;
    if (!risk) return null;
    return netPnl(t) / risk;
  }

  function pnlPct(t) {
    if (!isClosed(t)) return null;
    var cost = t.entry * t.shares;
    if (!cost) return null;
    return (netPnl(t) / cost) * 100;
  }

  function openPnl(t, lastPrice) {
    if (!lastPrice) return null;
    var dir = t.side === "short" ? -1 : 1;
    return (lastPrice - t.entry) * t.shares * dir;
  }

  /* ---------- statistics ---------- */
  function computeStats(trades) {
    trades = trades || getTrades();
    var closed = trades.filter(isClosed);
    var wins = 0, losses = 0, be = 0, net = 0, gp = 0, gl = 0, rSum = 0, rCount = 0;
    var best = null, worst = null, totalFees = 0;

    closed.forEach(function (t) {
      var p = netPnl(t);
      net += p;
      totalFees += t.fees;
      if (p > 0.0000001) { wins++; gp += p; }
      else if (p < -0.0000001) { losses++; gl += Math.abs(p); }
      else be++;
      var r = rMultiple(t);
      if (r !== null) { rSum += r; rCount++; }
      if (!best || p > best.pnl) best = { pnl: p, ticker: t.ticker };
      if (!worst || p < worst.pnl) worst = { pnl: p, ticker: t.ticker };
    });

    var open = trades.filter(function (t) { return !isClosed(t); });
    var decided = wins + losses;

    return {
      total: trades.length,
      closedCount: closed.length,
      openCount: open.length,
      net: net,
      wins: wins,
      losses: losses,
      breakEven: be,
      winRate: decided ? (wins / decided) * 100 : null,
      profitFactor: gl > 0 ? gp / gl : (gp > 0 ? Infinity : null),
      avgR: rCount ? rSum / rCount : null,
      expectancy: closed.length ? net / closed.length : null,
      avgWin: wins ? gp / wins : null,
      avgLoss: losses ? gl / losses : null,
      grossProfit: gp,
      grossLoss: gl,
      totalFees: totalFees,
      best: best,
      worst: worst,
      rCount: rCount
    };
  }

  /* ---------- series ---------- */
  function monthKey(iso) { return String(iso).slice(0, 7); }

  function monthLabel(key, lang) {
    var p = key.split("-");
    var y = Number(p[0]), m = Number(p[1]);
    if (lang === "en") {
      return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1] +
        (y % 100 !== new Date().getFullYear() % 100 ? " '" + String(y).slice(2) : "");
    }
    return m + "월";
  }

  function monthlySeries(trades, months, lang) {
    trades = trades || getTrades();
    months = months || 6;
    var now = new Date();
    var keys = [];
    for (var i = months - 1; i >= 0; i--) {
      var d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      keys.push(d.getFullYear() + "-" + pad(d.getMonth() + 1));
    }
    var map = {};
    keys.forEach(function (k) { map[k] = 0; });
    trades.filter(isClosed).forEach(function (t) {
      var k = monthKey(t.date);
      if (map[k] === undefined) return;
      map[k] += netPnl(t);
    });
    return keys.map(function (k) {
      return { key: k, label: monthLabel(k, lang), value: map[k] };
    });
  }

  function equitySeries(trades) {
    trades = trades || getTrades();
    var closed = trades.filter(isClosed).slice().sort(function (a, b) {
      if (a.date === b.date) return 0;
      return a.date < b.date ? -1 : 1;
    });
    var pts = [{ date: "", label: "Start", value: 0 }];
    var run = 0;
    closed.forEach(function (t) {
      run += netPnl(t);
      pts.push({ date: t.date, label: shortDate(t.date), value: run });
    });
    return pts;
  }

  function shortDate(iso) {
    if (!iso) return "";
    var p = String(iso).split("-");
    return p.length === 3 ? p[1].replace(/^0/, "") + "/" + p[2] : iso;
  }

  /* ---------- CSV ---------- */
  var CSV_COLS = ["date", "ticker", "side", "entry", "exit", "stop", "shares", "fees", "setup", "emotion", "notes"];

  function csvCell(v) {
    var s = v === null || v === undefined ? "" : String(v);
    if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function toCSV(trades) {
    trades = trades || getTrades();
    var rows = [CSV_COLS.join(",")];
    trades.forEach(function (t) {
      rows.push(CSV_COLS.map(function (c) { return csvCell(t[c]); }).join(","));
    });
    return "\uFEFF" + rows.join("\r\n");
  }

  function parseCSV(text) {
    var clean = String(text || "").replace(/^\uFEFF/, "");
    var rows = [];
    var row = [];
    var cell = "";
    var inQ = false;

    for (var i = 0; i < clean.length; i++) {
      var ch = clean[i];
      if (inQ) {
        if (ch === '"') {
          if (clean[i + 1] === '"') { cell += '"'; i++; }
          else inQ = false;
        } else cell += ch;
      } else if (ch === '"') {
        inQ = true;
      } else if (ch === ",") {
        row.push(cell); cell = "";
      } else if (ch === "\n") {
        row.push(cell); cell = "";
        rows.push(row); row = [];
      } else if (ch === "\r") {
        /* skip */
      } else {
        cell += ch;
      }
    }
    if (cell.length || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ""; }); });
  }

  function csvToTrades(text) {
    var rows = parseCSV(text);
    if (!rows.length) return [];
    var header = rows[0].map(function (h) { return String(h).trim().toLowerCase(); });
    var idx = {};
    header.forEach(function (h, i) { idx[h] = i; });

    var hasHeader = idx.ticker !== undefined || idx.entry !== undefined;
    var start = hasHeader ? 1 : 0;
    if (!hasHeader) {
      /* assume default column order */
      CSV_COLS.forEach(function (c, i) { idx[c] = i; });
    }

    var pick = function (r, key) {
      var i = idx[key];
      return i === undefined ? "" : (r[i] === undefined ? "" : r[i]);
    };

    var out = [];
    for (var r = start; r < rows.length; r++) {
      var row = rows[r];
      var ticker = String(pick(row, "ticker")).trim();
      if (!ticker) continue;
      var sideRaw = String(pick(row, "side")).trim().toLowerCase();
      out.push(normalizeTrade({
        date: normDate(pick(row, "date")),
        ticker: ticker,
        side: (sideRaw === "short" || sideRaw === "숏" || sideRaw === "sell") ? "short" : "long",
        entry: num(pick(row, "entry")),
        exit: String(pick(row, "exit")).trim() === "" ? null : num(pick(row, "exit")),
        stop: String(pick(row, "stop")).trim() === "" ? null : num(pick(row, "stop")),
        shares: num(pick(row, "shares")),
        fees: num(pick(row, "fees")),
        setup: String(pick(row, "setup")).trim(),
        emotion: String(pick(row, "emotion")).trim(),
        notes: String(pick(row, "notes")).trim()
      }));
    }
    return out;
  }

  function normDate(v) {
    var s = String(v || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    var m = s.match(/^(\d{4})[./](\d{1,2})[./](\d{1,2})$/);
    if (m) return m[1] + "-" + pad(Number(m[2])) + "-" + pad(Number(m[3]));
    var d = new Date(s);
    if (!isNaN(d.getTime())) return isoDate(d);
    return todayISO();
  }

  /* ---------- demo data ---------- */
  function demoData(currency) {
    var base = new Date();
    var rows = currency === "USD"
      ? [
        { d: 148, ticker: "NVDA", side: "long", entry: 118.4, exit: 126.8, stop: 115.2, shares: 60, fees: 1.4, setup: "breakout", emotion: "confident" },
        { d: 141, ticker: "AAPL", side: "long", entry: 226.3, exit: 221.9, stop: 222.0, shares: 40, fees: 1.2, setup: "pullback", emotion: "patient" },
        { d: 134, ticker: "TSLA", side: "short", entry: 251.5, exit: 238.2, stop: 258.0, shares: 25, fees: 1.1, setup: "reversal", emotion: "confident" },
        { d: 126, ticker: "MSFT", side: "long", entry: 418.0, exit: 429.6, stop: 412.0, shares: 18, fees: 0.9, setup: "trend", emotion: "patient" },
        { d: 118, ticker: "AMD", side: "long", entry: 158.2, exit: 152.4, stop: 153.0, shares: 45, fees: 1.3, setup: "breakout", emotion: "fomo" },
        { d: 111, ticker: "META", side: "long", entry: 585.0, exit: 604.5, stop: 574.0, shares: 12, fees: 1.0, setup: "earnings", emotion: "confident" },
        { d: 104, ticker: "PLTR", side: "long", entry: 68.4, exit: 72.1, stop: 66.2, shares: 90, fees: 1.6, setup: "momentum", emotion: "neutral" },
        { d: 96, ticker: "COIN", side: "short", entry: 302.0, exit: 312.5, stop: 309.0, shares: 15, fees: 1.2, setup: "reversal", emotion: "fear" },
        { d: 88, ticker: "AMZN", side: "long", entry: 201.5, exit: 209.8, stop: 197.5, shares: 30, fees: 1.1, setup: "pullback", emotion: "patient" },
        { d: 79, ticker: "SOFI", side: "long", entry: 14.2, exit: 13.6, stop: 13.7, shares: 600, fees: 1.8, setup: "breakout", emotion: "fomo" },
        { d: 70, ticker: "NVDA", side: "long", entry: 132.6, exit: 141.2, stop: 129.0, shares: 50, fees: 1.3, setup: "trend", emotion: "confident" },
        { d: 58, ticker: "GOOGL", side: "long", entry: 176.2, exit: 173.9, stop: 172.0, shares: 40, fees: 1.0, setup: "news", emotion: "neutral" },
        { d: 44, ticker: "UBER", side: "long", entry: 72.8, exit: 78.4, stop: 70.8, shares: 70, fees: 1.4, setup: "breakout", emotion: "confident" },
        { d: 30, ticker: "SMCI", side: "short", entry: 44.6, exit: 41.2, stop: 46.3, shares: 120, fees: 1.5, setup: "reversal", emotion: "confident" },
        { d: 18, ticker: "AVGO", side: "long", entry: 172.4, exit: 181.0, stop: 169.0, shares: 35, fees: 1.2, setup: "trend", emotion: "patient" },
        { d: 12, ticker: "NFLX", side: "long", entry: 612.4, exit: 631.8, stop: 604.0, shares: 14, fees: 1.0, setup: "trend", emotion: "patient" },
        { d: 9, ticker: "TSLA", side: "long", entry: 242.0, exit: null, stop: 234.0, shares: 20, fees: 0.8, setup: "pullback", emotion: "neutral" }
      ]
      : [
        { d: 148, ticker: "삼성전자", side: "long", entry: 71500, exit: 74800, stop: 70000, shares: 120, fees: 1300, setup: "breakout", emotion: "confident" },
        { d: 141, ticker: "SK하이닉스", side: "long", entry: 192000, exit: 187500, stop: 189000, shares: 30, fees: 900, setup: "pullback", emotion: "patient" },
        { d: 134, ticker: "에코프로", side: "short", entry: 88000, exit: 82400, stop: 90500, shares: 25, fees: 700, setup: "reversal", emotion: "confident" },
        { d: 126, ticker: "NAVER", side: "long", entry: 198500, exit: 204000, stop: 195000, shares: 20, fees: 800, setup: "trend", emotion: "patient" },
        { d: 118, ticker: "카카오", side: "long", entry: 41200, exit: 39400, stop: 40100, shares: 150, fees: 600, setup: "breakout", emotion: "fomo" },
        { d: 111, ticker: "현대차", side: "long", entry: 241000, exit: 248500, stop: 236000, shares: 15, fees: 700, setup: "earnings", emotion: "confident" },
        { d: 104, ticker: "두산에너빌리티", side: "long", entry: 21450, exit: 22800, stop: 20700, shares: 220, fees: 500, setup: "momentum", emotion: "neutral" },
        { d: 96, ticker: "LG에너지솔루션", side: "short", entry: 401000, exit: 412000, stop: 409000, shares: 5, fees: 900, setup: "reversal", emotion: "fear" },
        { d: 88, ticker: "기아", side: "long", entry: 108500, exit: 112300, stop: 106000, shares: 40, fees: 600, setup: "pullback", emotion: "patient" },
        { d: 79, ticker: "HLB", side: "long", entry: 68200, exit: 65100, stop: 66000, shares: 60, fees: 500, setup: "breakout", emotion: "fomo" },
        { d: 70, ticker: "삼성전자", side: "long", entry: 76800, exit: 80300, stop: 75200, shares: 100, fees: 1300, setup: "trend", emotion: "confident" },
        { d: 58, ticker: "POSCO홀딩스", side: "long", entry: 372000, exit: 366500, stop: 362000, shares: 8, fees: 800, setup: "news", emotion: "neutral" },
        { d: 44, ticker: "알테오젠", side: "long", entry: 315000, exit: 337000, stop: 305000, shares: 12, fees: 900, setup: "breakout", emotion: "confident" },
        { d: 30, ticker: "셀트리온", side: "short", entry: 186500, exit: 178900, stop: 191000, shares: 20, fees: 600, setup: "reversal", emotion: "confident" },
        { d: 18, ticker: "한화에어로스페이스", side: "long", entry: 342000, exit: 361500, stop: 333000, shares: 6, fees: 700, setup: "trend", emotion: "patient" },
        { d: 12, ticker: "삼성물산", side: "long", entry: 148500, exit: 154200, stop: 145500, shares: 40, fees: 600, setup: "trend", emotion: "patient" },
        { d: 9, ticker: "삼성SDI", side: "long", entry: 248500, exit: null, stop: 240000, shares: 10, fees: 500, setup: "pullback", emotion: "neutral" }
      ];

    return rows.map(function (r) {
      return {
        date: addDaysISO(todayISO(), -r.d),
        ticker: r.ticker,
        side: r.side,
        entry: r.entry,
        exit: r.exit,
        stop: r.stop,
        shares: r.shares,
        fees: r.fees,
        setup: r.setup,
        emotion: r.emotion,
        notes: ""
      };
    });
  }

  window.Store = {
    VERSION: VERSION,
    FREE_LIMIT: FREE_LIMIT,
    load: load,
    save: save,
    getState: getState,
    getSettings: getSettings,
    setSettings: setSettings,
    getTrades: getTrades,
    addTrade: addTrade,
    updateTrade: updateTrade,
    deleteTrade: deleteTrade,
    clearAll: clearAll,
    replaceAll: replaceAll,
    tradeCount: tradeCount,
    KEY: KEY,
    getSignals: getSignals,
    setSignals: setSignals,
    getFormulas: getFormulas,
    saveFormula: saveFormula,
    deleteFormula: deleteFormula,
    isPro: isPro,
    canAdd: canAdd,
    isClosed: isClosed,
    grossPnl: grossPnl,
    netPnl: netPnl,
    riskPerShare: riskPerShare,
    rMultiple: rMultiple,
    pnlPct: pnlPct,
    openPnl: openPnl,
    computeStats: computeStats,
    monthlySeries: monthlySeries,
    equitySeries: equitySeries,
    toCSV: toCSV,
    csvToTrades: csvToTrades,
    parseCSV: parseCSV,
    demoData: demoData,
    todayISO: todayISO,
    addDaysISO: addDaysISO,
    shortDate: shortDate,
    monthLabel: monthLabel,
    normDate: normDate,
    num: num
  };
})();
