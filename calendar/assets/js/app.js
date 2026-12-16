/* 2027 Seasonal & Country-Holiday Calendar — main app logic */
(function () {
  "use strict";
  var D = window.CALENDAR_DATA;
  var W = window.SeasonWallpaper;
  var DAY = 86400000;

  var LS = {
    ddays: "seasonCalendar.v1.ddays",
    memos: "seasonCalendar.v1.memos",
    notified: "seasonCalendar.v1.notified"
  };

  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function lsGet(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function lsSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  }
  function todayObj() {
    var n = new Date();
    return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() };
  }
  function todayMid() {
    var t = todayObj();
    return new Date(t.y, t.m - 1, t.d).getTime();
  }
  function dateKey(y, m, d) { return y + "-" + pad2(m) + "-" + pad2(d); }
  function parseKey(key) {
    var p = String(key).split("-");
    return { y: +p[0], m: +p[1], d: +p[2] };
  }
  function dowOf(y, m, d) { return new Date(y, m - 1, d).getDay(); }

  var state = {
    year: D.YEAR,
    month: 1,
    country: "KR",
    lang: "ko",
    view: "calendar",
    compact: false,
    ddays: [],
    memos: {}
  };

  var memoSaveTimer = null;
  var memoIndicatorTimer = null;
  var clockTimer = null;
  var PRODUCT = false; // ?product=1 → print template for the sellable PDF pack (blank memo lines, no D-Day box)

  /* ---------------- i18n ---------------- */
  function t(key) {
    var I = D.I18N[state.lang] || D.I18N.ko;
    if (I[key] != null) return I[key];
    if (D.I18N.ko[key] != null) return D.I18N.ko[key];
    return key;
  }
  function tObj(key) {
    var I = D.I18N[state.lang] || D.I18N.ko;
    return I[key] || D.I18N.ko[key];
  }
  function locale() {
    return state.lang === "ko" ? "ko-KR" : state.lang === "ja" ? "ja-JP" : "en-US";
  }
  function monthInfo(m) { return D.MONTHS[(m || state.month) - 1]; }
  function monthName(m, lang) {
    var mi = D.MONTHS[(m || state.month) - 1];
    return mi[lang || state.lang] || mi.en;
  }

  /* ---------------- custom photo (IndexedDB) ---------------- */
  var P = window.SeasonPhotos || null;
  function photoKey(m) { return state.year + "-" + pad2(m || state.month); }
  function customPhotoUrl(m) {
    if (!P) return null;
    var rec = P.get(photoKey(m));
    return rec && rec.url ? rec.url : null;
  }
  function currentPhotoUrl() { return customPhotoUrl(state.month); }
  function themeText(mi) {
    if (currentPhotoUrl()) return t("photoTheme");
    return mi.theme[state.lang] || mi.theme.en || mi.theme.ko;
  }
  function countryData(code) { return D.COUNTRIES[code || state.country] || D.COUNTRIES.KR; }
  function hName(h, lang) { return h[lang || state.lang] || h.en || h.ko || h.ja || ""; }
  function hNote(h, lang) {
    if (!h.note) return "";
    if (typeof h.note === "string") return h.note;
    return h.note[lang || state.lang] || h.note.en || h.note.ko || "";
  }

  function formatFullDate(y, m, d, withYear) {
    try {
      var opts = { month: "long", day: "numeric", weekday: "short" };
      if (withYear !== false) opts.year = "numeric";
      return new Intl.DateTimeFormat(locale(), opts).format(new Date(y, m - 1, d));
    } catch (e) { return y + "-" + pad2(m) + "-" + pad2(d); }
  }
  function formatShortDate(key) {
    var p = parseKey(key);
    try {
      return new Intl.DateTimeFormat(locale(), { month: "short", day: "numeric", weekday: "short" }).format(new Date(p.y, p.m - 1, p.d));
    } catch (e) { return key; }
  }

  /* ---------------- data lookups ---------------- */
  function monthHolidays(month) {
    var c = countryData();
    var prefix = state.year + "-" + pad2(month) + "-";
    var out = [];
    (c.holidays || []).forEach(function (h) {
      if (h.date.indexOf(prefix) === 0) out.push({ date: h.date, entry: h, type: h.type });
    });
    out.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return out;
  }
  function monthNotable(month) {
    var c = countryData();
    var prefix = state.year + "-" + pad2(month) + "-";
    var out = [];
    (c.notable || []).forEach(function (h) {
      if (h.date.indexOf(prefix) === 0) out.push({ date: h.date, entry: h, type: "notable" });
    });
    out.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    return out;
  }

  /* ---------------- D-Day handling ---------------- */
  function normalizeDdays(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (d) { return d && typeof d.title === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.date || ""); });
  }
  function loadDdays() {
    state.ddays = normalizeDdays(lsGet(LS.ddays, []));
    state.memos = lsGet(LS.memos, {}) || {};
  }
  function saveDdays() { lsSet(LS.ddays, state.ddays); }
  function saveMemos() { lsSet(LS.memos, state.memos); }

  // Occurrence of a D-Day in a given calendar year (for showing on the 2027 grid)
  function occurrenceInYear(dd, year) {
    var p = parseKey(dd.date);
    if (!dd.repeatYearly) {
      if (p.y !== year) return null;
      return { y: p.y, m: p.m, d: p.d, key: dd.date };
    }
    var dt = new Date(year, p.m - 1, p.d); // handles Feb 29 → Mar 1
    return { y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate(), key: dateKey(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()) };
  }
  function ddayInfoForOccurrence(dd, occ) {
    var diff = Math.round((new Date(occ.y, occ.m - 1, occ.d).getTime() - todayMid()) / DAY);
    return {
      id: dd.id,
      title: dd.title,
      date: dd.date,
      key: occ.key,
      y: occ.y, m: occ.m, d: occ.d,
      repeatYearly: !!dd.repeatYearly,
      notify: !!dd.notify,
      daysLeft: diff,
      badge: diff === 0 ? t("ddayBadgeToday") : diff > 0 ? "D-" + diff : "D+" + (-diff),
      isToday: diff === 0,
      passed: diff < 0,
      dateLabel: formatFullDate(occ.y, occ.m, occ.d, true)
    };
  }
  // Next occurrence relative to today (for the Upcoming list)
  function nextInfo(dd) {
    var p = parseKey(dd.date);
    if (!dd.repeatYearly) {
      return ddayInfoForOccurrence(dd, { y: p.y, m: p.m, d: p.d, key: dd.date });
    }
    var ty = todayObj();
    var occ = occurrenceInYear(dd, ty.y);
    var tMid = todayMid();
    var occMid = new Date(occ.y, occ.m - 1, occ.d).getTime();
    if (occMid < tMid) occ = occurrenceInYear(dd, ty.y + 1);
    return ddayInfoForOccurrence(dd, occ);
  }
  function allUpcomingInfos() {
    return state.ddays.map(nextInfo).sort(function (a, b) {
      if (a.passed !== b.passed) return a.passed ? 1 : -1;
      if (a.passed) return b.daysLeft - a.daysLeft;
      return a.daysLeft - b.daysLeft || (a.title < b.title ? -1 : 1);
    });
  }
  // Events that fall in the displayed month (for the calendar grid)
  function monthEventMap(month) {
    var map = {};
    state.ddays.forEach(function (dd) {
      var occ = occurrenceInYear(dd, state.year);
      if (!occ || occ.m !== month || occ.y !== state.year) return;
      var info = ddayInfoForOccurrence(dd, occ);
      (map[occ.key] = map[occ.key] || []).push(info);
    });
    return map;
  }
  // D-Days for the wallpaper: occurrences in the displayed month, plus upcoming (sorted)
  function wallpaperDdays() {
    var mm = monthEventMap(state.month);
    var out = [];
    Object.keys(mm).sort().forEach(function (k) { mm[k].forEach(function (i) { out.push(i); }); });
    return out;
  }
  function addDday(title, date, repeatYearly, notify) {
    state.ddays.push({
      id: "dd_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      title: title, date: date, repeatYearly: !!repeatYearly, notify: !!notify,
      createdAt: new Date().toISOString()
    });
    saveDdays();
  }
  function removeDday(id) {
    state.ddays = state.ddays.filter(function (d) { return d.id !== id; });
    saveDdays();
  }

  /* ---------------- Memo ---------------- */
  function memoKey(y, m) { return y + "-" + pad2(m); }
  function getMemo() { return state.memos[memoKey(state.year, state.month)] || ""; }
  function setMemo(text) {
    var k = memoKey(state.year, state.month);
    if (text && text.length) state.memos[k] = text; else delete state.memos[k];
    saveMemos();
  }
  function showMemoSaved(which) {
    ["#memoSaved", "#pcMemoSaved"].forEach(function (sel) {
      var el = $(sel); if (!el) return;
      el.textContent = t("memoSaved");
      el.style.opacity = "1";
    });
    clearTimeout(memoIndicatorTimer);
    memoIndicatorTimer = setTimeout(function () {
      ["#memoSaved", "#pcMemoSaved"].forEach(function (sel) { var el = $(sel); if (el) el.style.opacity = "0.55"; });
    }, 1600);
  }
  function syncMemoInputs(source) {
    var val = getMemo();
    var a = $("#memoInput"), b = $("#pcMemoInput");
    if (a && source !== "normal" && a.value !== val) a.value = val;
    if (b && source !== "pc" && b.value !== val) b.value = val;
    buildPrintSheet();
  }
  function onMemoInput(value, source) {
    setMemo(value);
    if (source === "normal") { var b = $("#pcMemoInput"); if (b && b.value !== value) b.value = value; }
    else { var a = $("#memoInput"); if (a && a.value !== value) a.value = value; }
    showMemoSaved();
    buildPrintSheet();
  }

  /* ---------------- rendering: background & static labels ---------------- */
  function renderBackground() {
    var mi = monthInfo();
    var custom = currentPhotoUrl();
    var url = custom || mi.photo;
    var css = 'url("' + url + '")';
    var bg = $("#bgLayer"); if (bg) bg.style.backgroundImage = css;
    var pbg = $("#pcBg"); if (pbg) pbg.style.backgroundImage = css;
    document.documentElement.style.setProperty("--accent", mi.accent || "#9cc4ee");
  }

  function renderPhotoUI() {
    var has = !!currentPhotoUrl();
    var any = !!(P && P.count && P.count() > 0);
    var rec = P ? P.get(photoKey()) : null;
    var pick = $("#pickPhotoBtn");
    if (pick) pick.textContent = t(has ? "photoChange" : "photoAdd");
    var pcPick = $("#pcPickPhotoBtn");
    if (pcPick) pcPick.textContent = t(has ? "photoChange" : "photoAdd");
    var reset = $("#resetPhotoBtn");
    if (reset) { reset.hidden = !has; reset.textContent = t("photoReset"); }
    var pcReset = $("#pcResetPhotoBtn");
    if (pcReset) { pcReset.hidden = !has; pcReset.textContent = t("photoReset"); }
    var resetAll = $("#resetAllPhotosBtn");
    if (resetAll) { resetAll.hidden = !any; resetAll.textContent = t("photoResetAll"); }
    var badge = $("#photoBadge");
    if (badge) { badge.hidden = !has; badge.textContent = t("photoBadge"); }
    var pcBadge = $("#pcPhotoBadge");
    if (pcBadge) { pcBadge.hidden = !has; pcBadge.textContent = t("photoBadge"); }
    var nameEl = $("#photoName");
    if (nameEl) nameEl.textContent = has && rec && rec.name ? rec.name : "";
    var applyLbl = $("#photoApplyAllLbl");
    if (applyLbl) applyLbl.textContent = t("photoApplyAll");
    var applyBox = $("#photoApplyAll");
    if (applyBox) applyBox.title = t("photoApplyAllHint");
    var hint = $("#photoHint");
    if (hint) hint.textContent = t("photoNote");
  }

  function pickPhoto() {
    var input = $("#photoInput");
    if (!input) return;
    if (!P || !P.supported()) { toast(t("photoUnsupported")); return; }
    try { input.value = ""; } catch (e) { /* ignore */ }
    input.click();
  }

  function onPhotoFile(file) {
    if (!file) return;
    if (!P || !P.supported()) { toast(t("photoUnsupported")); return; }
    var applyBox = $("#photoApplyAll");
    var applyAll = !!(applyBox && applyBox.checked);
    var keys = [];
    if (applyAll) { for (var m = 1; m <= 12; m++) keys.push(photoKey(m)); }
    else keys.push(photoKey());
    toast(t("photoLoading"));
    var job = applyAll ? P.putMany(keys, file) : P.put(photoKey(), file).then(function (r) { return [r]; });
    job.then(function () {
      if (applyBox) applyBox.checked = false;
      renderAll();
      if (P && !P.lastPersisted()) toast(t("photoSessionOnly"));
      else toast(t(applyAll ? "photoSavedAll" : "photoSaved"));
    }).catch(function (err) {
      try { console.warn("custom photo failed", err); } catch (e) { /* ignore */ }
      toast(t("photoFailed"));
    });
  }

  function resetPhoto() {
    if (!P || !currentPhotoUrl()) return;
    P.remove(photoKey()).then(function () {
      renderAll();
      toast(t("photoRestored"));
    });
  }

  function resetAllPhotos() {
    if (!P || P.count() === 0) return;
    var ok = true;
    try { ok = window.confirm(t("photoResetAllConfirm")); } catch (e) { ok = true; }
    if (!ok) return;
    P.clear().then(function () {
      renderAll();
      toast(t("photoRestoredAll"));
    });
  }

  function renderStaticLabels() {
    document.documentElement.lang = state.lang;
    document.title = t("appTitle") + " — 2027";
    $("#brandTitle").textContent = t("appTitle");
    $("#brandTagline").textContent = t("appTagline");
    $("#viewCalendarBtn").textContent = t("viewCalendar");
    $("#viewPcBtn").textContent = t("viewPc");
    $("#todayBtn").textContent = t("today");
    $("#prevMonthBtn").setAttribute("aria-label", t("prevMonth"));
    $("#nextMonthBtn").setAttribute("aria-label", t("nextMonth"));
    $("#memoTitle").textContent = t("memoTitle");
    $("#memoClear").textContent = t("memoClear");
    $("#memoInput").placeholder = t("memoPlaceholder");
    $("#memoEmptyNote").textContent = t("memoEmptyNote");
    $("#ddayTitle").textContent = t("ddayTitle");
    $("#ddayName").placeholder = t("ddayNamePlaceholder");
    $("#ddayDateLabel").textContent = t("ddayDateLabel");
    $("#ddayRepeatLbl").textContent = t("ddayRepeat");
    $("#ddayNotifyLbl").textContent = t("ddayNotify");
    $("#ddaySaveBtn").textContent = t("ddaySave");
    $("#notifyTitle").textContent = t("notifyTitle");
    $("#notifyEnable") && 0;
    $("#notifyBtn").textContent = t("notifyEnable");
    $("#notifyTestBtn").textContent = t("notifyTest");
    $("#notifyNote").textContent = t("notifyNote");
    $("#exportTitle").textContent = t("exportTitle");
    $("#exportPngBtn").textContent = t("exportPng");
    $("#exportPrintBtn").textContent = t("exportPrint");
    $("#exportNote").textContent = t("exportNote");
    $("#holidaysTitle").textContent = t("holidaysTitle");
    $("#notableTitle").textContent = t("notableTitle");
    $("#installTitle").textContent = t("installTitle");
    $("#installSteps").innerHTML = tObj("installSteps").map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("");
    $("#photoCredit").textContent = t("photoCredit");
    // PC view
    $("#pcExitBtn").textContent = "← " + t("pcExit");
    $("#pcFullscreenBtn").textContent = document.fullscreenElement ? t("pcFullscreenExit") : t("pcFullscreen");
    $("#pcCompactBtn").textContent = t("pcCompactOn");
    $("#pcExpandBtn").textContent = t("pcCompactOff");
    $("#pcPopoutBtn").textContent = t("pcPopout");
    $("#pcSizeSwitch").setAttribute("aria-label", t("pcSizeLabel"));
    $("#pcWidgetExpandBtn").setAttribute("aria-label", t("pcCompactOff"));
    $("#pcWidgetExpandBtn").title = t("pcCompactOff");
    $("#pcPrevBtn").setAttribute("aria-label", t("prevMonth"));
    $("#pcNextBtn").setAttribute("aria-label", t("nextMonth"));
    $("#pcHint").textContent = t("pcHint");
    $("#pcDdayTitle").textContent = t("ddayTitle");
    $("#pcHolTitle").textContent = t("holidaysTitle");
    $("#pcMemoLabel").textContent = t("memoLabelPc");
    $("#pcMemoInput").placeholder = t("memoPlaceholder");
    $("#pcMemoSaved").textContent = "";

    // language switch buttons
    var ls = $("#langSwitch");
    ls.innerHTML = D.LANGUAGES.map(function (l) {
      return '<button type="button" data-lang="' + l.code + '" class="' + (l.code === state.lang ? "is-active" : "") + '">' + esc(l.label) + "</button>";
    }).join("");
    Array.prototype.forEach.call(ls.querySelectorAll("button"), function (btn) {
      btn.addEventListener("click", function () {
        state.lang = btn.getAttribute("data-lang");
        syncUrl(); renderAll();
      });
    });

    // view switch active states
    $("#viewCalendarBtn").classList.toggle("is-active", state.view === "calendar");
    $("#viewPcBtn").classList.toggle("is-active", state.view === "pc");
  }

  function renderCountries() {
    var row = $("#countryRow");
    row.innerHTML = D.COUNTRY_ORDER.map(function (code) {
      var c = D.COUNTRIES[code];
      return '<button type="button" class="country-btn' + (code === state.country ? " is-active" : "") + '" data-country="' + code + '" aria-pressed="' + (code === state.country) + '">' +
        '<span class="flag" aria-hidden="true">' + c.flag + "</span>" + esc(hName(c.name)) + "</button>";
    }).join("");
    Array.prototype.forEach.call(row.querySelectorAll(".country-btn"), function (btn) {
      btn.addEventListener("click", function () {
        state.country = btn.getAttribute("data-country");
        var c = countryData();
        state.lang = c.defaultLang || "ko";
        syncUrl(); renderAll();
      });
    });
  }

  /* ---------------- rendering: calendar ---------------- */
  function cellClassList(cell, hols, notable, events) {
    var cls = ["cal-cell"];
    if (!cell.inMonth) cls.push("is-other");
    if (cell.dow === 0) cls.push("is-sun");
    if (cell.dow === 6) cls.push("is-sat");
    if (hols.some(function (h) { return h.type === "public"; })) cls.push("is-public");
    else if (hols.some(function (h) { return h.type === "sub"; })) cls.push("is-sub");
    var td = todayObj();
    if (cell.inMonth && cell.y === td.y && cell.m === td.m && cell.d === td.d) cls.push("is-today");
    return cls.join(" ");
  }

  function renderCalendar() {
    var mi = monthInfo();
    $("#heroYear").textContent = String(state.year);
    $("#heroMonth").textContent = monthName();
    $("#heroTheme").textContent = themeText(mi);
    $("#heroYear").textContent = state.year + (state.lang === "ko" ? "년" : state.lang === "ja" ? "年" : "");

    var wk = D.WEEKDAYS[state.lang] || D.WEEKDAYS.ko;
    $("#calHead").innerHTML = wk.map(function (w, i) {
      return '<span class="' + (i === 0 ? "is-sun" : i === 6 ? "is-sat" : "") + '">' + esc(w) + "</span>";
    }).join("");

    var cells = W.buildCells(state.year, state.month);
    var holList = monthHolidays(state.month);
    var notList = monthNotable(state.month);
    var evMap = monthEventMap(state.month);
    var holByDate = {}, notByDate = {};
    holList.forEach(function (h) { (holByDate[h.date] = holByDate[h.date] || []).push(h); });
    notList.forEach(function (h) { (notByDate[h.date] = notByDate[h.date] || []).push(h); });

    var td = todayObj();
    var html = cells.map(function (cell) {
      var isToday = cell.inMonth && cell.y === td.y && cell.m === td.m && cell.d === td.d;
      var hols = cell.inMonth ? (holByDate[cell.key] || []) : [];
      var nots = cell.inMonth ? (notByDate[cell.key] || []) : [];
      var evs = cell.inMonth ? (evMap[cell.key] || []) : [];
      var cls = cellClassList(cell, hols, nots, evs);
      cls = cls.replace("is-other", "is-other");
      var dots = "";
      if (hols.some(function (h) { return h.type === "public"; })) dots += '<span class="dot-pub" title="' + esc(t("holidayLabel")) + '"></span>';
      if (hols.some(function (h) { return h.type === "sub"; })) dots += '<span class="dot-sub" title="' + esc(t("substituteLabel")) + '"></span>';
      if (nots.length) dots += '<span class="dot-notable" title="' + esc(t("notableTitle")) + '"></span>';

      var inner = '<div class="day-top"><span class="day-num">' + cell.d + '</span><span class="day-dots">' + dots + "</span></div>";
      var titleParts = [formatFullDate(cell.y, cell.m, cell.d, true)];
      for (var i = 0; i < hols.length; i++) {
        var h = hols[i].entry;
        inner += '<div class="cell-holiday' + (hols[i].type === "sub" ? " is-sub" : "") + '">' + esc(hName(h)) + "</div>";
        titleParts.push(hName(h) + (hNote(h) ? " (" + hNote(h) + ")" : ""));
      }
      for (var n = 0; n < nots.length && n < 1; n++) {
        inner += '<div class="cell-notable">' + esc(hName(nots[n].entry)) + "</div>";
        titleParts.push(hName(nots[n].entry));
      }
      for (var e = 0; e < evs.length; e++) {
        var ev = evs[e];
        if (e === 0) {
          inner += '<span class="dday-badge' + (ev.isToday ? " is-today" : ev.passed ? " is-done" : "") + '" title="' + esc(ev.title) + '">' + esc(ev.badge) + "</span>";
          titleParts.push(ev.title + " " + ev.badge);
        }
      }
      if (evs.length > 1) inner += '<div class="cell-event">+' + (evs.length - 1) + "</div>";
      return '<div class="' + cls + '" data-date="' + cell.key + '" title="' + esc(titleParts.join(" · ")) + '">' + inner + "</div>";
    }).join("");
    $("#calGrid").innerHTML = html;
  }

  function renderHolidayPanel() {
    var hol = monthHolidays(state.month);
    var not = monthNotable(state.month);
    var list = $("#holidayList");
    if (!hol.length) {
      list.innerHTML = '<li class="holiday-none">' + esc(t("holidaysNone")) + "</li>";
    } else {
      list.innerHTML = hol.map(function (h) {
        var p = parseKey(h.date);
        var dw = D.WEEKDAYS[state.lang][dowOf(p.y, p.m, p.d)];
        var tag = h.type === "sub" ? t("substituteLabel") : t("holidayLabel");
        var note = hNote(h.entry);
        return '<li class="holiday-item' + (h.type === "sub" ? " is-sub" : "") + '">' +
          '<div class="h-date' + (dowOf(p.y, p.m, p.d) === 0 ? " is-sun" : dowOf(p.y, p.m, p.d) === 6 ? " is-sat" : "") + '"><b>' + p.d + "</b>" + esc(dw) + "</div>" +
          '<div class="h-body"><div class="h-name">' + esc(hName(h.entry)) + '<span class="h-tag">' + esc(tag) + "</span></div>" +
          (note ? '<div class="h-note">' + esc(note) + "</div>" : "") + "</div></li>";
      }).join("");
    }
    var nw = $("#notableWrap");
    if (not.length) {
      nw.hidden = false;
      $("#notableList").innerHTML = not.map(function (h) {
        var p = parseKey(h.date);
        return "<li><b>" + p.m + "/" + p.d + "</b><span>" + esc(hName(h.entry)) + "</span></li>";
      }).join("");
    } else {
      nw.hidden = true;
    }
    var c = countryData();
    $("#countrySource").textContent = t("credits") + ": " + (c.source[state.lang] || c.source.en || c.source.ko);
  }

  /* ---------------- rendering: D-Days ---------------- */
  function ddayCardHtml(info, deletable) {
    var cls = "dday-card" + (info.isToday ? " is-today" : info.daysLeft >= 0 && info.daysLeft <= 7 ? " is-soon" : "");
    var subBits = [info.dateLabel];
    if (info.repeatYearly) subBits.push(t("ddayAnniversary"));
    return '<div class="' + cls + '" data-id="' + esc(info.id) + '">' +
      '<div class="dday-count">' + esc(info.badge) + "<small>" + (info.isToday ? t("ddayToday") : info.passed ? t("ddayPassed") : t("ddayLeft")) + "</small></div>" +
      '<div class="dday-meta"><div class="dday-name">' + esc(info.title) + '</div><div class="dday-sub">' + esc(subBits.join(" · ")) + "</div></div>" +
      (deletable ? '<button type="button" class="dday-del" data-del="' + esc(info.id) + '" aria-label="' + esc(t("ddayDelete")) + '">' + esc(t("ddayDelete")) + "</button>" : "") +
      "</div>";
  }

  function renderDdayList() {
    var infos = allUpcomingInfos();
    var list = $("#ddayList");
    if (!infos.length) {
      list.innerHTML = '<p class="dday-empty">' + esc(t("ddayEmpty")) + "</p>";
    } else {
      list.innerHTML = infos.slice(0, 8).map(function (i) { return ddayCardHtml(i, true); }).join("");
      Array.prototype.forEach.call(list.querySelectorAll("[data-del]"), function (btn) {
        btn.addEventListener("click", function () {
          removeDday(btn.getAttribute("data-del"));
          renderAll();
        });
      });
    }
    // PC list
    var pcl = $("#pcDdayList");
    if (!infos.length) {
      pcl.innerHTML = '<p class="pc-empty">' + esc(t("ddayEmpty")) + "</p>";
    } else {
      pcl.innerHTML = infos.filter(function (i) { return !i.passed; }).slice(0, 4).map(function (i) {
        return '<div class="pc-dday' + (i.isToday ? " is-today" : "") + '">' +
          '<div class="dday-count">' + esc(i.badge) + "</div>" +
          '<div class="dday-meta"><div class="dday-name">' + esc(i.title) + '</div><div class="dday-sub">' + esc(i.dateLabel) + "</div></div></div>";
      }).join("") || '<p class="pc-empty">' + esc(t("ddayEmpty")) + "</p>";
    }
    renderDdayBanner(infos);
  }

  function renderDdayBanner(infos) {
    var banner = $("#ddayBanner");
    var soon = infos.filter(function (i) { return !i.passed && i.daysLeft <= 7; });
    if (!soon.length) { banner.hidden = true; banner.innerHTML = ""; return; }
    banner.hidden = false;
    banner.innerHTML = "<strong>" + esc(t("notifyAlertTitle")) + ":</strong> " + soon.slice(0, 4).map(function (i) {
      return '<span class="banner-item">' + esc(i.badge) + " · " + esc(i.title) + "</span>";
    }).join("");
  }

  function renderFormDefaults() {
    var dateEl = $("#ddayDate");
    if (!dateEl.value) {
      var td = todayObj();
      dateEl.value = dateKey(td.y, td.m, td.d);
    }
  }

  /* ---------------- rendering: PC view ---------------- */
  function renderPcView() {
    var mi = monthInfo();
    $("#pcYear").textContent = state.year + (state.lang === "ko" ? "년" : state.lang === "ja" ? "年" : "");
    $("#pcMonth").textContent = monthName();
    $("#pcTheme").textContent = themeText(mi);
    var c = countryData();
    $("#pcCountry").textContent = c.flag + " " + hName(c.name) + " · " + state.year;

    var wk = D.WEEKDAYS[state.lang] || D.WEEKDAYS.ko;
    $("#pcCalHead").innerHTML = wk.map(function (w, i) {
      return '<span class="' + (i === 0 ? "is-sun" : i === 6 ? "is-sat" : "") + '">' + esc(w) + "</span>";
    }).join("");

    var cells = W.buildCells(state.year, state.month);
    var holByDate = {};
    monthHolidays(state.month).forEach(function (h) { (holByDate[h.date] = holByDate[h.date] || []).push(h); });
    var evMap = monthEventMap(state.month);
    var td = todayObj();
    $("#pcCalGrid").innerHTML = cells.map(function (cell) {
      var hols = cell.inMonth ? (holByDate[cell.key] || []) : [];
      var evs = cell.inMonth ? (evMap[cell.key] || []) : [];
      var cls = ["pc-cell"];
      if (!cell.inMonth) cls.push("is-other");
      if (cell.dow === 0) cls.push("is-sun");
      if (cell.dow === 6) cls.push("is-sat");
      if (hols.some(function (h) { return h.type === "public"; })) cls.push("is-public");
      else if (hols.some(function (h) { return h.type === "sub"; })) cls.push("is-sub");
      if (cell.inMonth && cell.y === td.y && cell.m === td.m && cell.d === td.d) cls.push("is-today");
      var dots = "";
      if (hols.some(function (h) { return h.type === "public"; })) dots += '<span class="pc-dot is-pub"></span>';
      if (hols.some(function (h) { return h.type === "sub"; })) dots += '<span class="pc-dot is-sub"></span>';
      var inner = '<span class="pc-daynum">' + cell.d + "</span>" + (dots ? '<span class="pc-dots">' + dots + "</span>" : "");
      for (var i = 0; i < hols.length && i < 2; i++) {
        inner += '<span class="pc-hol' + (hols[i].type === "sub" ? " is-sub" : "") + '">' + esc(hName(hols[i].entry)) + "</span>";
      }
      if (evs.length) {
        var ev = evs[0];
        inner += '<span class="pc-badge' + (ev.isToday ? " is-today" : "") + '">' + esc(ev.badge) + " " + esc(ev.title.length > 10 ? ev.title.slice(0, 9) + "…" : ev.title) + "</span>";
      }
      var tip = formatFullDate(cell.y, cell.m, cell.d, true);
      hols.forEach(function (h) { tip += " · " + hName(h.entry); });
      evs.forEach(function (e) { tip += " · " + e.title + " " + e.badge; });
      return '<div class="' + cls.join(" ") + '" data-date="' + cell.key + '" title="' + esc(tip) + '">' + inner + "</div>";
    }).join("");

    var hol = monthHolidays(state.month);
    $("#pcHolidayList").innerHTML = hol.length
      ? hol.map(function (h) {
          var p = parseKey(h.date);
          return '<li class="' + (h.type === "sub" ? "is-sub" : "") + '"><b>' + p.m + "/" + p.d + "</b><span>" + esc(hName(h.entry)) + "</span></li>";
        }).join("")
      : '<li class="pc-hol-none">' + esc(t("holidaysNone")) + "</li>";

    var memo = getMemo();
    var ta = $("#pcMemoInput");
    if (ta.value !== memo) ta.value = memo;
  }

  function renderNotifyUI() {
    var supported = "Notification" in window;
    var perm = supported ? Notification.permission : "unsupported";
    var statusEl = $("#notifyStatus"), dot = $("#notifyDot"), btn = $("#notifyBtn");
    dot.className = "dot" + (perm === "granted" ? " on" : perm === "denied" ? " denied" : "");
    statusEl.textContent = !supported ? t("notifyUnsupported").replace("이 브라우저는 알림을 지원하지 않습니다.", "N/A")
      : perm === "granted" ? t("notifyOn")
      : perm === "denied" ? t("notifyDenied")
      : t("notifyOff");
    btn.disabled = !supported;
  }

  /* ---------------- print sheet ---------------- */
  function buildPrintSheet() {
    var sheet = $("#printSheet");
    if (!sheet) return;
    var mi = monthInfo();
    var wk = D.WEEKDAYS[state.lang] || D.WEEKDAYS.ko;
    var cells = W.buildCells(state.year, state.month);
    var hol = monthHolidays(state.month);
    var not = monthNotable(state.month);
    var holByDate = {};
    hol.forEach(function (h) { (holByDate[h.date] = holByDate[h.date] || []).push(h); });
    var evMap = monthEventMap(state.month);
    var td = todayObj();
    var memo = getMemo();
    var c = countryData();
    var printPhoto = currentPhotoUrl() || mi.photo;

    var head = '<div class="print-head"><div><div class="p-year">' + state.year + '</div><h1>' + esc(monthName()) + "</h1><p class=\"p-theme\">" + esc(themeText(mi)) + "</p></div>" +
      '<div class="p-country">' + esc(hName(c.name)) + " · " + state.year + "</div></div>";

    var cal = '<div class="print-cal"><div class="print-cal-head">' + wk.map(function (w, i) {
      return '<span class="' + (i === 0 ? "is-sun" : i === 6 ? "is-sat" : "") + '">' + esc(w) + "</span>";
    }).join("") + '</div><div class="print-cal-grid">' + cells.map(function (cell) {
      var hols = cell.inMonth ? (holByDate[cell.key] || []) : [];
      var evs = cell.inMonth ? (evMap[cell.key] || []) : [];
      var cls = ["print-cell"];
      if (!cell.inMonth) cls.push("is-other");
      if (cell.dow === 0) cls.push("is-sun");
      if (cell.dow === 6) cls.push("is-sat");
      if (hols.some(function (h) { return h.type === "public"; })) cls.push("is-public");
      else if (hols.some(function (h) { return h.type === "sub"; })) cls.push("is-sub");
      if (cell.inMonth && cell.y === td.y && cell.m === td.m && cell.d === td.d) cls.push("is-today");
      var inner = '<span class="print-num">' + cell.d + "</span>";
      hols.slice(0, 2).forEach(function (h) {
        inner += '<span class="print-hol' + (h.type === "sub" ? " is-sub" : "") + '">' + esc(hName(h.entry)) + "</span>";
      });
      if (evs.length) inner += '<span class="print-ev">' + esc(evs[0].badge) + " " + esc(evs[0].title) + "</span>";
      return '<div class="' + cls.join(" ") + '">' + inner + "</div>";
    }).join("") + "</div></div>";

    var holBox = '<div class="print-box"><h2>' + esc(t("holidaysTitle")) + "</h2>" + (hol.length
      ? "<ul>" + hol.map(function (h) {
          var p = parseKey(h.date);
          return '<li class="' + (h.type === "sub" ? "is-sub" : "") + '"><b>' + p.m + "/" + p.d + "</b><span>" + esc(hName(h.entry)) + (hNote(h.entry) ? " · " + esc(hNote(h.entry)) : "") + "</span></li>";
        }).join("") + "</ul>"
      : '<p class="print-none">' + esc(t("holidaysNone")) + "</p>") + "</div>";

    var infos = allUpcomingInfos().filter(function (i) { return !i.passed; }).slice(0, 4);
    var ddayBox = PRODUCT ? "" : '<div class="print-box"><h2>' + esc(t("ddayTitle")) + "</h2>" + (infos.length
      ? "<ul>" + infos.map(function (i) { return "<li><b>" + esc(i.badge) + "</b><span>" + esc(i.title) + " · " + esc(i.dateLabel) + "</span></li>"; }).join("") + "</ul>"
      : '<p class="print-none">' + esc(t("ddayEmpty")) + "</p>") + "</div>";

    var notBox = not.length ? '<div class="print-box"><h2>' + esc(t("notableTitle")) + "</h2><ul>" + not.map(function (h) {
      var p = parseKey(h.date);
      return "<li><b>" + p.m + "/" + p.d + "</b><span>" + esc(hName(h.entry)) + "</span></li>";
    }).join("") + "</ul></div>" : "";

    var memoBox = PRODUCT
      ? '<div class="print-box print-memo"><h2>' + esc(t("memoTitle")) + '</h2><div class="print-memo-lines"></div></div>'
      : '<div class="print-box print-memo"><h2>' + esc(t("memoTitle")) + '</h2><div class="print-memo-text">' + (memo ? esc(memo) : '<span style="opacity:.55">—</span>') + "</div></div>";

    var side = '<div class="print-side">' + holBox + ddayBox + notBox + memoBox + "</div>";

    sheet.innerHTML = '<section class="print-page" data-month="' + state.month + '">' +
      '<div class="print-photo" style="background-image:url(\'' + printPhoto + "')\"></div><div class=\"print-veil\"></div>" +
      '<div class="print-inner">' + head + '<div class="print-main">' + cal + side + "</div>" +
      '<div class="print-foot">' + esc(t("appTitle")) + " · " + esc(t("photoCredit")) + "</div></div></section>";
  }

  /* ---------------- notifications ---------------- */
  function showNotification(title, body, tag) {
    try {
      if ("serviceWorker" in navigator && navigator.serviceWorker && navigator.serviceWorker.ready) {
        var p = navigator.serviceWorker.ready.then(function (reg) {
          if (reg && reg.showNotification) return reg.showNotification(title, { body: body, tag: tag, icon: "assets/icons/icon-192.png", badge: "assets/icons/icon-192.png" });
          throw new Error("no sw reg");
        }).catch(function () { return new Notification(title, { body: body, tag: tag, icon: "assets/icons/icon-192.png" }); });
        return p;
      }
      return Promise.resolve(new Notification(title, { body: body, tag: tag, icon: "assets/icons/icon-192.png" }));
    } catch (e) {
      // Some platforms disallow the constructor; fall back to SW registration.
      try { return navigator.serviceWorker.ready.then(function (reg) { return reg.showNotification(title, { body: body, tag: tag }); }); }
      catch (e2) { return Promise.resolve(); }
    }
  }

  function checkNotifications() {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    var notified = lsGet(LS.notified, {}) || {};
    var infos = allUpcomingInfos();
    infos.forEach(function (info) {
      if (!info.notify || info.passed) return;
      if ([0, 1, 7].indexOf(info.daysLeft) === -1) return;
      var k = info.id + ":" + info.key + ":" + info.daysLeft;
      if (notified[k]) return;
      notified[k] = Date.now();
      showNotification(t("notifyAlertTitle") + " — " + info.badge, info.title + " · " + info.dateLabel, "dday-" + info.id + "-" + info.daysLeft);
    });
    lsSet(LS.notified, notified);
  }

  function requestNotifyPermission() {
    if (!("Notification" in window)) { toast(t("notifyUnsupported")); return; }
    if (Notification.permission === "granted") { renderNotifyUI(); showNotification(t("notifyTestTitle"), t("notifyTestBody"), "test"); return; }
    if (Notification.permission === "denied") { toast(t("notifyDeniedMsg")); renderNotifyUI(); return; }
    Notification.requestPermission().then(function (perm) {
      renderNotifyUI();
      if (perm === "granted") { toast(t("notifyEnabledMsg")); checkNotifications(); }
      else if (perm === "denied") toast(t("notifyDeniedMsg"));
    }).catch(function () { renderNotifyUI(); });
  }
  function sendTestNotification() {
    if (!("Notification" in window)) { toast(t("notifyUnsupported")); return; }
    if (Notification.permission !== "granted") { requestNotifyPermission(); return; }
    showNotification(t("notifyTestTitle"), t("notifyTestBody"), "test");
    toast(t("notifyTestTitle"));
  }

  /* ---------------- clock ---------------- */
  function tickClock() {
    var n = new Date();
    var hh = pad2(n.getHours()), mm = pad2(n.getMinutes()), ss = pad2(n.getSeconds());
    var time = hh + ":" + mm + ":" + ss;
    var ct = $("#clockTime"); if (ct) ct.textContent = time;
    var pct = $("#pcClock"); if (pct) pct.textContent = time;
    var dateStr;
    try {
      dateStr = new Intl.DateTimeFormat(locale(), { year: "numeric", month: "long", day: "numeric", weekday: "long" }).format(n);
    } catch (e) { dateStr = n.toDateString(); }
    var cd = $("#clockDate"); if (cd) cd.textContent = dateStr;
    var pcd = $("#pcDate"); if (pcd) pcd.textContent = dateStr;
  }

  /* ---------------- toast ---------------- */
  var toastTimer = null;
  function toast(msg) {
    var el = $("#toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  /* ---------------- export ---------------- */
  function exportPng() {
    var td = todayObj();
    var now = new Date();
    var clock = pad2(now.getHours()) + ":" + pad2(now.getMinutes());
    var dateLabel = formatFullDate(td.y, td.m, td.d, true);
    var opts = {
      year: state.year,
      month: state.month,
      country: state.country,
      lang: state.lang,
      ddays: wallpaperDdays(),
      memo: getMemo(),
      today: { y: td.y, m: td.m, d: td.d },
      clock: clock,
      dateLabel: dateLabel,
      photo: currentPhotoUrl() || null
    };
    var status = $("#exportStatus");
    status.textContent = "";
    window.SeasonWallpaper.toBlob(opts).then(function (blob) {
      var fname = state.year + "-" + pad2(state.month) + "_season-calendar_" + state.country + "_" + state.lang + "_1920x1080.png";
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      status.textContent = t("exportDone") + " " + fname;
      window.__lastExport = { filename: fname, size: blob.size, at: Date.now() };
      toast(t("exportDone"));
    }).catch(function (err) {
      status.textContent = "export failed: " + err.message;
      toast("PNG export failed: " + err.message);
    });
  }

  /* ---------------- PC compact / mini widget ---------------- */
  function updatePcModeUI() {
    var isPc = state.view === "pc";
    var isCompact = isPc && !!state.compact;
    var pv = $("#pcView");
    if (pv) pv.classList.toggle("is-compact", isCompact);
    document.body.classList.toggle("pc-compact", isCompact);
    var cb = $("#pcCompactBtn"), eb = $("#pcExpandBtn");
    if (cb) { cb.classList.toggle("is-active", isCompact); cb.setAttribute("aria-pressed", isCompact ? "true" : "false"); }
    if (eb) { eb.classList.toggle("is-active", isPc && !isCompact); eb.setAttribute("aria-pressed", isPc && !isCompact ? "true" : "false"); }
  }
  function setCompact(on) {
    state.compact = !!on;
    if (state.view !== "pc") {
      state.view = "pc";
      document.body.classList.add("pc-mode");
      $("#app").hidden = true;
      $("#pcView").hidden = false;
      renderPcView();
    }
    updatePcModeUI();
    syncUrl();
  }
  function requestBrowserFullscreen() {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        var r = document.documentElement.requestFullscreen();
        if (r && r.catch) r.catch(function () {});
      }
    } catch (e) { /* ignore — layout still expands without browser fullscreen */ }
  }
  function expandPcView() {
    setCompact(false);
    requestBrowserFullscreen();
  }
  function openPopoutWidget() {
    try {
      var p = new URLSearchParams();
      p.set("country", state.country);
      p.set("lang", state.lang);
      p.set("month", String(state.month));
      p.set("view", "pc");
      p.set("compact", "1");
      var url = location.pathname + "?" + p.toString();
      var sw = (window.screen && window.screen.availWidth) || 1280;
      var sh = (window.screen && window.screen.availHeight) || 800;
      var w = Math.min(420, Math.max(320, sw - 24));
      var h = Math.min(620, Math.max(460, sh - 80));
      var left = Math.max(0, sw - w - 24);
      var top = Math.max(0, Math.min(80, sh - h - 40));
      var win = window.open(url, "seasonCalendarMiniWidget",
        "popup=yes,width=" + w + ",height=" + h + ",left=" + left + ",top=" + top + ",resizable=yes,scrollbars=no");
      if (!win) { toast(t("pcPopoutBlocked")); return; }
      try { win.focus(); } catch (e) { /* ignore */ }
      toast(t("pcPopoutOpened"));
    } catch (e) { toast(t("pcPopoutBlocked")); }
  }

  /* ---------------- view & navigation ---------------- */
  function setView(view) {
    state.view = view === "pc" ? "pc" : "calendar";
    if (state.view !== "pc") state.compact = false;
    var isPc = state.view === "pc";
    document.body.classList.toggle("pc-mode", isPc);
    $("#app").hidden = isPc;
    $("#pcView").hidden = !isPc;
    if (isPc) {
      renderPcView();
      var btn = $("#pcExitBtn"); if (btn) btn.focus();
    } else {
      renderCalendar();
    }
    $("#viewCalendarBtn").classList.toggle("is-active", !isPc);
    $("#viewPcBtn").classList.toggle("is-active", isPc);
    updatePcModeUI();
    syncUrl();
  }
  function setMonth(m) {
    state.month = ((m - 1 + 12) % 12) + 1;
    syncUrl();
    renderAll();
  }
  function setCountryCountry(code) { state.country = code; }

  function syncUrl() {
    try {
      var p = new URLSearchParams(location.search);
      p.set("country", state.country);
      p.set("lang", state.lang);
      p.set("month", String(state.month));
      if (state.view === "pc") p.set("view", "pc"); else p.delete("view");
      if (state.view === "pc" && state.compact) p.set("compact", "1"); else p.delete("compact");
      history.replaceState(null, "", location.pathname + "?" + p.toString() + location.hash);
    } catch (e) { /* ignore */ }
  }

  function readUrl() {
    var p;
    try { p = new URLSearchParams(location.search); } catch (e) { p = null; }
    if (!p) return;
    var c = p.get("country");
    if (c && D.COUNTRIES[c.toUpperCase()]) state.country = c.toUpperCase();
    var l = p.get("lang");
    if (l && D.I18N[l]) state.lang = l; else state.lang = countryData().defaultLang || "ko";
    var m = parseInt(p.get("month"), 10);
    if (m >= 1 && m <= 12) state.month = m;
    if (p.get("view") === "pc") state.view = "pc";
    if (p.get("compact") === "1") { state.compact = true; state.view = "pc"; }
    if (p.get("product") === "1") PRODUCT = true;
  }

  function renderAll() {
    renderBackground();
    renderStaticLabels();
    renderPhotoUI();
    renderCountries();
    renderCalendar();
    renderHolidayPanel();
    renderDdayList();
    renderFormDefaults();
    renderNotifyUI();
    renderPcView();
    renderMemoSync();
    buildPrintSheet();
    $("#app").hidden = state.view === "pc";
    $("#pcView").hidden = state.view !== "pc";
    document.body.classList.toggle("pc-mode", state.view === "pc");
    $("#viewCalendarBtn").classList.toggle("is-active", state.view !== "pc");
    $("#viewPcBtn").classList.toggle("is-active", state.view === "pc");
    updatePcModeUI();
  }
  function renderMemoSync() {
    var v = getMemo();
    var a = $("#memoInput"), b = $("#pcMemoInput");
    if (a && a.value !== v) a.value = v;
    if (b && b.value !== v) b.value = v;
  }

  /* ---------------- events ---------------- */
  function bindEvents() {
    $("#prevMonthBtn").addEventListener("click", function () { setMonth(state.month - 1); });
    $("#nextMonthBtn").addEventListener("click", function () { setMonth(state.month + 1); });
    $("#pcPrevBtn").addEventListener("click", function () { setMonth(state.month - 1); });
    $("#pcNextBtn").addEventListener("click", function () { setMonth(state.month + 1); });
    $("#todayBtn").addEventListener("click", function () {
      var td = todayObj();
      var m;
      if (td.y === state.year) m = td.m;
      else m = td.y < state.year ? 1 : 12;
      state.month = m; syncUrl(); renderAll();
    });
    $("#viewCalendarBtn").addEventListener("click", function () { setView("calendar"); });
    $("#viewPcBtn").addEventListener("click", function () { setView("pc"); });
    $("#pcExitBtn").addEventListener("click", function () { setView("calendar"); });
    $("#pcFullscreenBtn").addEventListener("click", function () {
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
        else if (document.exitFullscreen) document.exitFullscreen().catch(function () {});
      } catch (e) { /* ignore */ }
    });
    document.addEventListener("fullscreenchange", function () {
      var fb = $("#pcFullscreenBtn");
      if (fb) fb.textContent = document.fullscreenElement ? t("pcFullscreenExit") : t("pcFullscreen");
    });
    $("#pcCompactBtn").addEventListener("click", function () { setCompact(true); });
    $("#pcExpandBtn").addEventListener("click", expandPcView);
    $("#pcWidgetExpandBtn").addEventListener("click", expandPcView);
    $("#pcPopoutBtn").addEventListener("click", openPopoutWidget);

    // memo (normal view)
    $("#memoInput").addEventListener("input", function (e) { onMemoInput(e.target.value, "normal"); });
    $("#memoClear").addEventListener("click", function () {
      $("#memoInput").value = ""; $("#pcMemoInput").value = "";
      setMemo(""); showMemoSaved(); buildPrintSheet(); toast(t("memoSaved"));
    });
    // memo (PC view)
    $("#pcMemoInput").addEventListener("input", function (e) { onMemoInput(e.target.value, "pc"); });

    // D-Day form
    $("#ddayForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("#ddayName").value.trim();
      var date = $("#ddayDate").value;
      if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        if (!name) $("#ddayName").focus();
        return;
      }
      addDday(name, date, $("#ddayRepeat").checked, $("#ddayNotify").checked);
      $("#ddayName").value = "";
      renderAll();
      checkNotifications();
    });

    // notifications
    $("#notifyBtn").addEventListener("click", requestNotifyPermission);
    $("#notifyTestBtn").addEventListener("click", sendTestNotification);

    // custom photos (IndexedDB)
    $("#pickPhotoBtn").addEventListener("click", pickPhoto);
    $("#pcPickPhotoBtn").addEventListener("click", pickPhoto);
    $("#resetPhotoBtn").addEventListener("click", resetPhoto);
    $("#pcResetPhotoBtn").addEventListener("click", resetPhoto);
    $("#resetAllPhotosBtn").addEventListener("click", resetAllPhotos);
    $("#photoInput").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) onPhotoFile(f);
    });

    // export
    $("#exportPngBtn").addEventListener("click", exportPng);
    $("#exportPrintBtn").addEventListener("click", function () { buildPrintSheet(); window.print(); });

    // keyboard
    document.addEventListener("keydown", function (e) {
      var tag = (e.target && e.target.tagName) || "";
      var typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable);
      if (e.key === "Escape" && state.view === "pc") { setView("calendar"); return; }
      if (typing) return;
      if (e.key === "ArrowLeft") setMonth(state.month - 1);
      else if (e.key === "ArrowRight") setMonth(state.month + 1);
    });

    window.addEventListener("beforeprint", buildPrintSheet);
    window.addEventListener("afterprint", buildPrintSheet);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) checkNotifications(); });
  }

  /* ---------------- boot ---------------- */
  function boot() {
    loadDdays();
    readUrl();
    bindEvents();
    renderAll();
    tickClock();
    clockTimer = setInterval(tickClock, 1000);
    // PC mode view flag
    if (state.view === "pc") document.body.classList.add("pc-mode");
    if (window.opener) document.body.classList.add("pc-popout");
    // notifications check at open + every 60s
    checkNotifications();
    setInterval(function () { checkNotifications(); }, 60000);
    // PWA service worker
    if ("serviceWorker" in navigator && /^https?:/.test(location.protocol)) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("sw.js").catch(function () {});
      });
    }
    // Expose for tests / product builder
    var photosReady = Promise.resolve([]);
    if (P) {
      photosReady = P.init().then(function (keys) {
        renderAll();
        return keys;
      }).catch(function () { return []; });
    }
    window.__seasonCalendar = {
      state: state,
      setMonth: setMonth,
      setView: setView,
      setCompact: setCompact,
      expandPcView: expandPcView,
      setCountry: function (code) {
        if (D.COUNTRIES[code]) { state.country = code; state.lang = D.COUNTRIES[code].defaultLang; renderAll(); }
      },
      getMemo: getMemo,
      buildPrintSheet: buildPrintSheet,
      monthHolidays: monthHolidays,
      photoKey: photoKey,
      currentPhotoUrl: currentPhotoUrl,
      photosReady: photosReady,
      photos: P
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
