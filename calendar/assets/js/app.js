/* Seasonal Calendar — main app logic (multi-year · worldwide · 5 languages) */
(function () {
  "use strict";
  var D = window.CALENDAR_DATA;
  var W = window.SeasonWallpaper;
  var H = window.SeasonHolidays;
  var DAY = 86400000;

  var LS = {
    ddays: "seasonCalendar.v1.ddays",
    memos: "seasonCalendar.v1.memos",
    notified: "seasonCalendar.v1.notified",
    prefs: "seasonCalendar.v4.prefs",
    alarmPrefs: "seasonCalendar.v4.alarmPrefs"
  };

  function $(sel) { return document.querySelector(sel); }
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
  function clampYear(y) { return Math.min(D.YEAR_MAX, Math.max(D.YEAR_MIN, y)); }

  var state = {
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
    country: "KR",
    lang: "ko",
    weekStart: 0,
    view: "calendar",
    compact: false,
    detected: false,
    ddays: [],
    memos: {}
  };

  var memoIndicatorTimer = null;
  var clockTimer = null;
  var PRODUCT = false; // ?product=1 → print template for the sellable PDF pack
  var editingDdayId = null;
  var alarmPrefs = { sysNotify: true };
  var alarmOpenIds = [];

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
  function tf(key, vars) {
    var s = t(key);
    if (vars) Object.keys(vars).forEach(function (k) { s = s.replace("{" + k + "}", vars[k]); });
    return s;
  }
  function langMeta(code) {
    for (var i = 0; i < D.LANGUAGES.length; i++) if (D.LANGUAGES[i].code === code) return D.LANGUAGES[i];
    return D.LANGUAGES[0];
  }
  function locale() { return langMeta(state.lang).locale; }
  function monthInfo(m) { return D.MONTHS[(m || state.month) - 1]; }
  function monthName(m, lang) {
    var mi = D.MONTHS[(m || state.month) - 1];
    return mi[lang || state.lang] || mi.en;
  }
  function yearLabel(y) { return String(y == null ? state.year : y) + (t("yearSuffix") || ""); }
  function cName(code) { return D.countryName(code || state.country, state.lang); }

  /* ---------------- holiday access (SeasonHolidays) ---------------- */
  function countryData(code) { return D.COUNTRIES[code || state.country] || D.COUNTRIES.KR; }
  function hName(entry) { return H ? H.nameOf(entry, state.lang, state.country) : (entry.en || ""); }
  function hNote(entry) { return H ? H.noteOf(entry, state.lang) : ""; }
  function monthHolidays(month) {
    if (!H) return [];
    return H.monthHolidays(state.year, state.country, month).map(function (h) {
      return { date: h.d, entry: h, type: h.t };
    });
  }
  function monthNotable(month) {
    if (!H) return [];
    return H.monthNotable(state.year, state.country, month).map(function (h) {
      return { date: h.d, entry: h, type: "notable" };
    });
  }
  function holidayState() {
    if (!H) return { source: "none", loading: false };
    return H.get(state.year, state.country);
  }

  /* ---------------- custom photo (IndexedDB) ---------------- */
  var P = window.SeasonPhotos || null;
  function photoKey(m, year) { return (year == null ? state.year : year) + "-" + pad2(m || state.month); }
  function anyYearKey(m) { return "any-" + pad2(m || state.month); }
  function photoRecord(m) {
    if (!P) return null;
    return P.get(photoKey(m)) || P.get(anyYearKey(m)) || null;
  }
  function customPhotoUrl(m) {
    var rec = photoRecord(m);
    return rec && rec.url ? rec.url : null;
  }
  function currentPhotoUrl() { return customPhotoUrl(state.month); }
  function themeText(mi) {
    if (currentPhotoUrl()) return t("photoTheme");
    return mi.theme[state.lang] || mi.theme.en || mi.theme.ko;
  }

  function formatFullDate(y, m, d, withYear) {
    try {
      var opts = { month: "long", day: "numeric", weekday: "short" };
      if (withYear !== false) opts.year = "numeric";
      return new Intl.DateTimeFormat(locale(), opts).format(new Date(y, m - 1, d));
    } catch (e) { return y + "-" + pad2(m) + "-" + pad2(d); }
  }

  /* ---------------- D-Day handling ---------------- */
  function normalizeDdays(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (d) { return d && typeof d.title === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.date || ""); })
      .map(function (d) {
        if (!d.id) d.id = "dd_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
        /* pre-alarm fields — safe defaults for legacy D-Day records */
        d.alarmDays = (typeof d.alarmDays === "number" && isFinite(d.alarmDays) && d.alarmDays >= 0) ? Math.min(3650, Math.floor(d.alarmDays)) : 0;
        if (!/^\d{2}:\d{2}$/.test(d.alarmTime || "")) d.alarmTime = "09:00";
        if (typeof d.notify !== "boolean") d.notify = true;
        if (typeof d.completed !== "boolean") d.completed = false;
        if (typeof d.alarmDismissed !== "boolean") d.alarmDismissed = false;
        if (typeof d.snoozedOn !== "string") d.snoozedOn = null;
        if (typeof d.notifiedFor !== "string") d.notifiedFor = null;
        return d;
      });
  }
  function loadDdays() {
    state.ddays = normalizeDdays(lsGet(LS.ddays, []));
    state.memos = lsGet(LS.memos, {}) || {};
    var ap = lsGet(LS.alarmPrefs, null);
    alarmPrefs = { sysNotify: !(ap && ap.sysNotify === false) };
  }
  function saveDdays() { lsSet(LS.ddays, state.ddays); }
  function saveMemos() { lsSet(LS.memos, state.memos); }
  function saveAlarmPrefs() { lsSet(LS.alarmPrefs, alarmPrefs); }

  function occurrenceInYear(dd, year) {
    var p = parseKey(dd.date);
    if (!dd.repeatYearly) {
      if (p.y !== year) return null;
      return { y: p.y, m: p.m, d: p.d, key: dd.date };
    }
    var dt = new Date(year, p.m - 1, p.d); // Feb 29 → Mar 1 in common years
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
  function wallpaperDdays() {
    var mm = monthEventMap(state.month);
    var out = [];
    Object.keys(mm).sort().forEach(function (k) { mm[k].forEach(function (i) { out.push(i); }); });
    return out;
  }
  function addDday(title, date, repeatYearly, notify, alarmDays, alarmTime) {
    state.ddays.push({
      id: "dd_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
      title: title, date: date, repeatYearly: !!repeatYearly, notify: notify !== false,
      alarmDays: Math.max(0, Math.floor(alarmDays || 0)), alarmTime: alarmTime || "09:00",
      completed: false, alarmDismissed: false, snoozedOn: null, notifiedFor: null,
      createdAt: new Date().toISOString()
    });
    saveDdays();
  }
  function updateDday(id, fields) {
    var d = findDday(id);
    if (!d) return null;
    var changedAlarm = d.date !== fields.date || !!d.repeatYearly !== !!fields.repeatYearly ||
      d.alarmDays !== fields.alarmDays || d.alarmTime !== fields.alarmTime;
    d.title = fields.title;
    d.date = fields.date;
    d.repeatYearly = !!fields.repeatYearly;
    d.notify = !!fields.notify;
    d.alarmDays = fields.alarmDays;
    d.alarmTime = fields.alarmTime;
    if (changedAlarm) { d.alarmDismissed = false; d.snoozedOn = null; d.notifiedFor = null; }
    saveDdays();
    return d;
  }
  function findDday(id) {
    return state.ddays.filter(function (d) { return d.id === id; })[0] || null;
  }
  function removeDday(id) {
    state.ddays = state.ddays.filter(function (d) { return d.id !== id; });
    saveDdays();
  }

  /* ---------------- D-Day pre-alarm · popup · .ics ---------------- */
  function pad3(n) { return (n < 10 ? "0" : "") + n; }
  function todayKeyStr() { var n = new Date(); return n.getFullYear() + "-" + pad2(n.getMonth() + 1) + "-" + pad2(n.getDate()); }
  function alarmWhen(days) {
    var n = Math.max(0, Math.floor(days || 0));
    return n === 0 ? t("ddayDay0") : tf("ddayDayN", { n: n });
  }
  function ddayAlarmText(dd) {
    if (dd.notify === false) return t("ddayAlarmOff");
    return tf("ddayAlarmOn", { when: alarmWhen(dd.alarmDays), time: dd.alarmTime || "09:00" });
  }
  /* Next occurrence of a D-Day + its alarm date-time (target date - N days at alarmTime) */
  function alarmDueFor(dd) {
    var info = nextInfo(dd);
    var p = parseKey(info.key);
    var n = Math.max(0, Math.floor(dd.alarmDays || 0));
    var tp = String(dd.alarmTime || "09:00").split(":").map(Number);
    var due = new Date(p.y, p.m - 1, p.d - n, tp[0] || 0, tp[1] || 0, 0, 0);
    return { info: info, due: due, dueKey: dateKey(due.getFullYear(), due.getMonth() + 1, due.getDate()) };
  }
  /* 알람 조건: 지금 >= (목표일 - N일) 알람 시각, 아직 완료/영구 끄기 안 됨, 오늘만 닫기 안 됨 */
  function dueAlarms() {
    var now = new Date(), tk = todayKeyStr();
    var out = [];
    state.ddays.forEach(function (dd) {
      if (dd.notify === false) return;
      if (dd.completed || dd.alarmDismissed) return;
      if (dd.snoozedOn === tk) return;
      var a = alarmDueFor(dd);
      if (now.getTime() >= a.due.getTime()) out.push({ dd: dd, info: a.info, due: a.due, dueKey: a.dueKey });
    });
    out.sort(function (a, b) { return a.due - b.due; });
    return out;
  }

  function syncAlarmSysUI() {
    var on = alarmPrefs.sysNotify !== false;
    ["#alarmSysToggle", "#notifySysToggle"].forEach(function (sel) {
      var cb = $(sel); if (cb) cb.checked = on;
    });
    var btn = $("#alarmPermBtn");
    if (!btn) return;
    var perm = ("Notification" in window) ? Notification.permission : "unsupported";
    btn.textContent = perm === "granted" ? t("alarmPermGranted") : (perm === "denied" ? t("notifyDenied") : t("alarmPermBtn"));
    btn.disabled = (perm !== "default");
  }

  function renderAlarmModal(items) {
    var modal = $("#alarmModal");
    if (!modal) return;
    alarmOpenIds = items.map(function (it) { return it.dd.id; });
    $("#alarmModalList").innerHTML = items.map(function (it) {
      var dd = it.dd, info = it.info;
      var daysLeft = info.daysLeft;
      var badge = daysLeft === 0 ? t("ddayBadgeToday") : daysLeft > 0 ? "D-" + daysLeft : "D+" + (-daysLeft);
      return '<li class="alarm-item" data-id="' + esc(dd.id) + '">' +
        '<div class="alarm-item-top">' +
        '<div class="dday-count">' + esc(badge) + "<small>" + (info.isToday ? t("ddayToday") : info.passed ? t("ddayPassed") : t("ddayLeft")) + "</small></div>" +
        '<div class="alarm-item-main"><b>' + esc(dd.title) + "</b>" +
        '<span class="alarm-item-sub">' + esc(info.dateLabel) + " · " + esc(ddayAlarmText(dd)) + "</span></div>" +
        "</div>" +
        '<div class="alarm-item-actions">' +
        '<button type="button" class="btn alarm-done-btn" data-act="alarmDone" data-id="' + esc(dd.id) + '">' + esc(t("alarmDone")) + "</button>" +
        '<button type="button" class="btn" data-act="alarmIcs" data-id="' + esc(dd.id) + '">' + esc(t("alarmIcs")) + "</button>" +
        "</div></li>";
    }).join("");
    modal.hidden = false;
    document.body.classList.add("modal-open");
    syncAlarmSysUI();
  }

  function hideAlarmModal() {
    var modal = $("#alarmModal");
    if (!modal) return;
    modal.hidden = true;
    alarmOpenIds = [];
    var c = $("#countryModal");
    if (!c || c.hidden) document.body.classList.remove("modal-open");
  }

  function fireSystemNotifications(items) {
    if (alarmPrefs.sysNotify === false) return;
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    var dirty = false;
    items.forEach(function (it) {
      if (it.dd.notifiedFor === it.dueKey) return;
      it.dd.notifiedFor = it.dueKey;
      dirty = true;
      showNotification(t("alarmTitle") + " · " + alarmWhen(it.dd.alarmDays),
        tf("alarmSysBody", { name: it.info.title, when: alarmWhen(it.dd.alarmDays), time: it.dd.alarmTime || "09:00" }),
        "calendar-dday-" + it.dd.id + "-" + it.dueKey);
    });
    if (dirty) saveDdays();
  }

  function checkAlarms() {
    var items = dueAlarms();
    if (!items.length) { hideAlarmModal(); return; }
    renderAlarmModal(items);
    fireSystemNotifications(items);
  }

  function setDdayCompleted(id, on) {
    var dd = findDday(id);
    if (!dd) return;
    dd.completed = !!on;
    dd.alarmDismissed = !!on;
    dd.snoozedOn = null;
    if (!on) dd.notifiedFor = null;
    saveDdays();
    renderAll();
    checkAlarms();
  }
  function completeDday(id) {
    var dd = findDday(id);
    if (!dd) return;
    dd.completed = true;
    dd.alarmDismissed = true;
    dd.snoozedOn = null;
    saveDdays();
    renderAll();
    checkAlarms();
    toast(t("alarmDoneMsg"));
  }
  function snoozeAlarms() {
    var tk = todayKeyStr();
    alarmOpenIds.forEach(function (id) {
      var dd = findDday(id);
      if (dd) dd.snoozedOn = tk;
    });
    saveDdays();
    hideAlarmModal();
    renderAll();
    toast(t("alarmSnoozeMsg"));
  }

  function icsEsc(s) {
    return String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/[\r\n]/g, " ");
  }
  function icsStamp(dateKeyStr, time, addMin) {
    var p = String(dateKeyStr).split("-").map(Number);
    var tp = String(time || "09:00").split(":").map(Number);
    var dt = new Date(p[0], p[1] - 1, p[2], tp[0] || 0, tp[1] || 0, 0, 0);
    if (addMin) dt.setMinutes(dt.getMinutes() + addMin);
    return dt.getFullYear() + pad2(dt.getMonth() + 1) + pad2(dt.getDate()) + "T" + pad2(dt.getHours()) + pad2(dt.getMinutes()) + "00";
  }
  function buildIcs(dd) {
    var n = Math.max(0, Math.floor(dd.alarmDays || 0));
    var time = dd.alarmTime || "09:00";
    var name = dd.title || t("ddayTitle");
    var when = n === 0 ? "D-DAY" : "D-" + n;
    var stampNow = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    var summary = "🎯 " + name + " (" + when + ")";
    var desc = t("appTitle") + " D-Day · " + dd.date + " · " + t("ddayAlarmLabel") + " " + alarmWhen(n) + " " + time;
    var lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Seasonal Calendar//D-Day Alarm//" + String(state.lang || "ko").toUpperCase(),
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      "UID:" + icsEsc(dd.id) + "-dday@season-calendar",
      "DTSTAMP:" + stampNow,
      "DTSTART:" + icsStamp(dd.date, time, 0),
      "DTEND:" + icsStamp(dd.date, time, 60)
    ];
    if (dd.repeatYearly) lines.push("RRULE:FREQ=YEARLY");
    lines = lines.concat([
      "SUMMARY:" + icsEsc(summary),
      "DESCRIPTION:" + icsEsc(desc),
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:" + icsEsc("🔔 " + name + " · " + when),
      "TRIGGER:-P" + n + "D",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
      ""
    ]);
    return lines.join("\r\n");
  }
  function downloadIcs(dd) {
    if (!dd) return;
    try {
      var blob = new Blob([buildIcs(dd)], { type: "text/calendar;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "calendar-dday-" + dd.date + "-D" + (dd.alarmDays || 0) + ".ics";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast(t("alarmIcsMsg"));
    } catch (e) { toast(t("alarmIcsMsg")); }
  }

  function syncAlarmCustomField() {
    var sel = $("#ddayAlarmDays"), wrap = $("#ddayCustomWrap");
    if (!sel || !wrap) return;
    wrap.hidden = sel.value !== "custom";
  }
  function readDdayAlarmFields() {
    var sel = $("#ddayAlarmDays"), custom = $("#ddayAlarmCustom"), timeEl = $("#ddayAlarmTime");
    var n = 0;
    if (sel && sel.value === "custom") {
      n = parseInt(custom && custom.value, 10);
      if (!(n >= 1)) return null;
      n = Math.min(3650, n);
    } else if (sel) {
      n = parseInt(sel.value, 10) || 0;
    }
    var time = (timeEl && /^\d{2}:\d{2}$/.test(timeEl.value)) ? timeEl.value : "09:00";
    return { alarmDays: n, alarmTime: time };
  }
  function fillDdayAlarmFields(dd) {
    var sel = $("#ddayAlarmDays"), custom = $("#ddayAlarmCustom"), timeEl = $("#ddayAlarmTime");
    if (!sel) return;
    var n = Math.max(0, Math.floor(dd.alarmDays || 0));
    if ([0, 1, 3, 7].indexOf(n) >= 0) sel.value = String(n);
    else { sel.value = "custom"; if (custom) custom.value = String(n); }
    if (timeEl) timeEl.value = dd.alarmTime || "09:00";
    syncAlarmCustomField();
  }
  function resetDdayForm() {
    editingDdayId = null;
    var name = $("#ddayName"); if (name) name.value = "";
    var sel = $("#ddayAlarmDays"); if (sel) sel.value = "0";
    var custom = $("#ddayAlarmCustom"); if (custom) custom.value = "2";
    var timeEl = $("#ddayAlarmTime"); if (timeEl) timeEl.value = "09:00";
    var rep = $("#ddayRepeat"); if (rep) rep.checked = true;
    var ntf = $("#ddayNotify"); if (ntf) ntf.checked = true;
    syncAlarmCustomField();
    var hint = $("#ddayEditHint"); if (hint) hint.hidden = true;
    var btn = $("#ddaySaveBtn"); if (btn) btn.textContent = t("ddaySave");
  }
  function startEditDday(id) {
    var dd = findDday(id);
    if (!dd) return;
    editingDdayId = id;
    $("#ddayName").value = dd.title;
    $("#ddayDate").value = dd.date;
    $("#ddayRepeat").checked = !!dd.repeatYearly;
    $("#ddayNotify").checked = dd.notify !== false;
    fillDdayAlarmFields(dd);
    var hint = $("#ddayEditHint");
    if (hint) { hint.hidden = false; $("#ddayEditText").textContent = tf("ddayEditMode", { name: dd.title }); }
    var btn = $("#ddaySaveBtn"); if (btn) btn.textContent = t("ddayEditSave");
    try { $("#ddayPanel").scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) { /* ignore */ }
    $("#ddayName").focus();
  }

  /* ---------------- Memo ---------------- */
  function memoKey(y, m) { return y + "-" + pad2(m); }
  function getMemo() { return state.memos[memoKey(state.year, state.month)] || ""; }
  function setMemo(text) {
    var k = memoKey(state.year, state.month);
    if (text && text.length) state.memos[k] = text; else delete state.memos[k];
    saveMemos();
  }
  function showMemoSaved() {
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
  function onMemoInput(value, source) {
    setMemo(value);
    if (source === "normal") { var b = $("#pcMemoInput"); if (b && b.value !== value) b.value = value; }
    else { var a = $("#memoInput"); if (a && a.value !== value) a.value = value; }
    showMemoSaved();
    buildPrintSheet();
  }

  /* ---------------- rendering: background ---------------- */
  function renderBackground() {
    var mi = monthInfo();
    var url = currentPhotoUrl() || mi.photo;
    var css = 'url("' + url + '")';
    var bg = $("#bgLayer"); if (bg) bg.style.backgroundImage = css;
    var pbg = $("#pcBg"); if (pbg) pbg.style.backgroundImage = css;
    document.documentElement.style.setProperty("--accent", mi.accent || "#9cc4ee");
  }

  function renderPhotoUI() {
    var has = !!currentPhotoUrl();
    var any = !!(P && P.count && P.count() > 0);
    var rec = photoRecord(state.month);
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
    var applyYearsLbl = $("#photoApplyYearsLbl");
    if (applyYearsLbl) applyYearsLbl.textContent = t("photoApplyAllYears");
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
    var yearsBox = $("#photoApplyYears");
    var applyAll = !!(applyBox && applyBox.checked);
    var allYears = !!(yearsBox && yearsBox.checked);
    var keys = [];
    if (applyAll) {
      for (var m = 1; m <= 12; m++) keys.push(allYears ? anyYearKey(m) : photoKey(m));
    } else {
      keys.push(allYears ? anyYearKey() : photoKey());
    }
    toast(t("photoLoading"));
    P.putMany(keys, file).then(function () {
      if (applyBox) applyBox.checked = false;
      if (yearsBox) yearsBox.checked = false;
      renderAll();
      if (P && !P.lastPersisted()) toast(t("photoSessionOnly"));
      else if (allYears) toast(applyAll ? t("photoSavedAllYears") : t("photoSavedAllYears"));
      else toast(t(applyAll ? "photoSavedAll" : "photoSaved"));
    }).catch(function (err) {
      try { console.warn("custom photo failed", err); } catch (e) { /* ignore */ }
      toast(t("photoFailed"));
    });
  }

  function resetPhoto() {
    if (!P || !currentPhotoUrl()) return;
    var keys = [photoKey(), anyYearKey()];
    Promise.all(keys.map(function (k) { return P.remove(k); })).then(function () {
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

  /* ---------------- rendering: header & controls ---------------- */
  function renderStaticLabels() {
    document.documentElement.lang = state.lang;
    document.title = t("appTitle") + " · " + yearLabel() + " " + monthName();
    $("#brandTitle").textContent = t("appTitle");
    $("#brandTagline").textContent = t("appSubtitle");
    $("#viewCalendarBtn").textContent = t("viewCalendar");
    $("#viewPcBtn").textContent = t("viewPc");
    $("#todayBtn").textContent = t("today");
    $("#prevMonthBtn").setAttribute("aria-label", t("prevMonth"));
    $("#nextMonthBtn").setAttribute("aria-label", t("nextMonth"));
    $("#prevYearBtn").setAttribute("aria-label", t("prevYear"));
    $("#nextYearBtn").setAttribute("aria-label", t("nextYear"));
    $("#yearSelect").setAttribute("aria-label", t("yearPicker"));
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
    $("#ddayAlarmLabel").textContent = t("ddayAlarmLabel");
    $("#ddayAlarmTimeLabel").textContent = t("ddayAlarmTime");
    $("#ddayCustomUnit").textContent = t("ddayCustomUnit");
    $("#ddayEditCancel").textContent = t("ddayCancel");
    (function () {
      var aopts = { "0": "ddayDay0", "1": "ddayDay1", "3": "ddayDay3", "7": "ddayDay7", "custom": "ddayDayCustom" };
      Object.keys(aopts).forEach(function (v) {
        var o = $('#ddayAlarmDays option[value="' + v + '"]');
        if (o) o.textContent = t(aopts[v]);
      });
    })();
    $("#alarmModalTitle").textContent = t("alarmTitle");
    $("#alarmModalSub").textContent = t("alarmSub");
    $("#alarmSysLbl").textContent = t("alarmSys");
    $("#alarmSnoozeBtn").textContent = t("alarmSnooze");
    $("#notifySysLbl").textContent = t("alarmSys");
    if (editingDdayId) {
      var edd = findDday(editingDdayId);
      if (edd) {
        $("#ddayEditText").textContent = tf("ddayEditMode", { name: edd.title });
        $("#ddaySaveBtn").textContent = t("ddayEditSave");
      }
    }
    $("#notifyTitle").textContent = t("notifyTitle");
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
    $("#weekStartLbl").textContent = t("weekStart");
    $("#weekStartLbl").title = t("weekStartHint");
    $("#countryPickBtn").textContent = "🌍 " + t("countryPick");
    $("#countryModalTitle").textContent = t("countryPickTitle");
    $("#countrySearch").placeholder = t("countrySearchPlaceholder");
    $("#countryCloseBtn").setAttribute("aria-label", t("countryClose"));
    $("#countryModalHint").textContent = t("countryHint");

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

    // language switch
    var ls = $("#langSwitch");
    ls.innerHTML = D.LANGUAGES.map(function (l) {
      return '<button type="button" data-lang="' + l.code + '" class="' + (l.code === state.lang ? "is-active" : "") + '" aria-pressed="' + (l.code === state.lang) + '">' + esc(l.label) + "</button>";
    }).join("");
    Array.prototype.forEach.call(ls.querySelectorAll("button"), function (btn) {
      btn.addEventListener("click", function () { setLang(btn.getAttribute("data-lang")); });
    });

    // week-start switch
    var ws = $("#wsSwitch");
    var opts = [[0, "wsSun"], [1, "wsMon"], [6, "wsSat"], [5, "wsFri"]];
    ws.innerHTML = opts.map(function (o) {
      return '<button type="button" data-ws="' + o[0] + '" class="' + (state.weekStart === o[0] ? "is-active" : "") + '" aria-pressed="' + (state.weekStart === o[0]) + '">' + esc(t(o[1])) + "</button>";
    }).join("");
    Array.prototype.forEach.call(ws.querySelectorAll("button"), function (btn) {
      btn.addEventListener("click", function () { setWeekStart(parseInt(btn.getAttribute("data-ws"), 10)); });
    });

    // view switch active states
    $("#viewCalendarBtn").classList.toggle("is-active", state.view === "calendar");
    $("#viewPcBtn").classList.toggle("is-active", state.view === "pc");
  }

  function renderYearSelect() {
    var sel = $("#yearSelect");
    var base = new Date().getFullYear();
    var from = Math.min(state.year, base - 8), to = Math.max(state.year, base + 12);
    var suffix = t("yearSuffix") || "";
    var html = "";
    for (var y = from; y <= to; y++) {
      html += '<option value="' + y + '"' + (y === state.year ? " selected" : "") + ">" + y + suffix + "</option>";
    }
    sel.innerHTML = html;
    sel.value = String(state.year);
  }

  function renderCountries() {
    var row = $("#countryRow");
    row.innerHTML = D.POPULAR.map(function (code) {
      var c = D.COUNTRIES[code];
      if (!c) return "";
      return '<button type="button" class="country-btn' + (code === state.country ? " is-active" : "") + '" data-country="' + code + '" aria-pressed="' + (code === state.country) + '">' +
        '<span class="flag" aria-hidden="true">' + c.flag + "</span>" + esc(cName(code)) + "</button>";
    }).join("");
    Array.prototype.forEach.call(row.querySelectorAll("[data-country]"), function (btn) {
      btn.addEventListener("click", function () { setCountry(btn.getAttribute("data-country")); });
    });
  }

  /* ---------------- country modal ---------------- */
  var countryListCache = null;
  var searchIndex = null;
  /* every country name in every UI language, so search works whichever language is on */
  function buildSearchIndex() {
    if (searchIndex) return searchIndex;
    searchIndex = {};
    D.COUNTRY_ORDER.forEach(function (code) {
      var names = [D.COUNTRIES[code].name.en];
      D.LANGUAGES.forEach(function (l) {
        var n = D.countryName(code, l.code);
        if (n) names.push(n);
      });
      searchIndex[code] = names.join(" ").toLowerCase();
    });
    return searchIndex;
  }
  function buildCountryList() {
    if (countryListCache && countryListCache.lang === state.lang) return countryListCache.list;
    var list = D.COUNTRY_ORDER.map(function (code) {
      var c = D.COUNTRIES[code];
      return { code: code, en: c.name.en, local: D.countryName(code, state.lang), flag: c.flag, ws: c.weekStart };
    });
    countryListCache = { lang: state.lang, list: list };
    return list;
  }
  function renderCountryList(filter) {
    var q = String(filter || "").trim().toLowerCase();
    var idx = buildSearchIndex();
    var list = buildCountryList().filter(function (c) {
      if (!q) return true;
      return idx[c.code].indexOf(q) !== -1 || c.code.toLowerCase() === q;
    });
    var box = $("#countryList");
    if (!list.length) { box.innerHTML = '<p class="country-empty">' + esc(t("countryNoResult")) + "</p>"; return; }
    box.innerHTML = list.map(function (c) {
      var sub = c.local !== c.en ? '<span class="country-en">' + esc(c.en) + "</span>" : "";
      return '<button type="button" class="country-item' + (c.code === state.country ? " is-active" : "") + '" data-code="' + c.code + '">' +
        '<span class="flag" aria-hidden="true">' + c.flag + '</span><span class="country-nm">' + esc(c.local) + sub + "</span>" +
        (c.code === state.country ? '<span class="country-check" aria-hidden="true">✓</span>' : "") + "</button>";
    }).join("");
    Array.prototype.forEach.call(box.querySelectorAll("[data-code]"), function (btn) {
      btn.addEventListener("click", function () {
        setCountry(btn.getAttribute("data-code"));
        closeCountryModal();
      });
    });
  }
  function openCountryModal() {
    countryListCache = null;
    var modal = $("#countryModal");
    modal.hidden = false;
    document.body.classList.add("modal-open");
    renderCountryList("");
    var s = $("#countrySearch");
    s.value = "";
    setTimeout(function () { try { s.focus(); } catch (e) { /* ignore */ } }, 30);
  }
  function closeCountryModal() {
    $("#countryModal").hidden = true;
    document.body.classList.remove("modal-open");
  }

  /* ---------------- rendering: calendar ---------------- */
  function weekdayOrder() {
    var base = D.WEEKDAYS[state.lang] || D.WEEKDAYS.ko;
    var out = [];
    for (var i = 0; i < 7; i++) out.push({ name: base[(state.weekStart + i) % 7], dow: (state.weekStart + i) % 7 });
    return out;
  }
  function cellClasses(cell, hols) {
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
    $("#heroMonth").textContent = monthName();
    $("#heroTheme").textContent = themeText(mi);
    renderYearSelect();

    $("#calHead").innerHTML = weekdayOrder().map(function (w) {
      return '<span class="' + (w.dow === 0 ? "is-sun" : w.dow === 6 ? "is-sat" : "") + '">' + esc(w.name) + "</span>";
    }).join("");

    var cells = W.buildCells(state.year, state.month, state.weekStart);
    var holByDate = {}, notByDate = {};
    monthHolidays(state.month).forEach(function (h) { (holByDate[h.date] = holByDate[h.date] || []).push(h); });
    monthNotable(state.month).forEach(function (h) { (notByDate[h.date] = notByDate[h.date] || []).push(h); });
    var evMap = monthEventMap(state.month);
    var td = todayObj();

    $("#calGrid").innerHTML = cells.map(function (cell) {
      var hols = cell.inMonth ? (holByDate[cell.key] || []) : [];
      var nots = cell.inMonth ? (notByDate[cell.key] || []) : [];
      var evs = cell.inMonth ? (evMap[cell.key] || []) : [];
      var cls = cellClasses(cell, hols);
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
  }

  function renderHolidayPanel() {
    var hs = holidayState();
    var hol = monthHolidays(state.month);
    var not = monthNotable(state.month);
    var list = $("#holidayList");
    if (hs.loading && !hol.length) {
      list.innerHTML = '<li class="holiday-none">' + esc(t("holidaysLoading")) + "</li>";
    } else if (!hol.length) {
      var msg = hs.source === "none" ? t("holidaysNoData") : t("holidaysNone");
      list.innerHTML = '<li class="holiday-none">' + esc(msg) + "</li>";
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
    var srcLabel = hs.source === "builtin" ? t("holidaySourceBuiltin")
      : hs.source === "online" ? t("holidaySourceOnline")
      : hs.source === "pending" ? t("holidaysLoading")
      : t("holidaySourceOffline");
    $("#countrySource").textContent = cName() + " · " + t("holidaySource") + ": " + srcLabel;
  }

  /* ---------------- rendering: D-Days ---------------- */
  function ddayCardHtml(info, deletable) {
    var dd = findDday(info.id) || {};
    var cls = "dday-card" + (info.isToday ? " is-today" : info.daysLeft >= 0 && info.daysLeft <= 7 ? " is-soon" : "") +
      (dd.completed ? " is-completed" : "");
    var subBits = [info.dateLabel];
    if (info.repeatYearly) subBits.push(t("ddayAnniversary"));
    subBits.push(ddayAlarmText(dd));
    return '<div class="' + cls + '" data-id="' + esc(info.id) + '">' +
      '<div class="dday-row-main">' +
      '<div class="dday-count">' + esc(info.badge) + "<small>" + (info.isToday ? t("ddayToday") : info.passed ? t("ddayPassed") : t("ddayLeft")) + "</small></div>" +
      '<div class="dday-meta"><div class="dday-name">' + esc(info.title) +
      (dd.completed ? '<em class="dday-done-tag">' + esc(t("ddayDoneTag")) + "</em>" : "") +
      '</div><div class="dday-sub">' + esc(subBits.join(" · ")) + "</div></div>" +
      "</div>" +
      '<div class="dday-tools">' +
      '<label class="dday-done-chk"><input type="checkbox" data-act="done" data-id="' + esc(info.id) + '"' + (dd.completed ? " checked" : "") + " /> <span>" + esc(t("ddayDone")) + "</span></label>" +
      '<button type="button" class="dday-tool" data-edit="' + esc(info.id) + '">✎ ' + esc(t("ddayEdit")) + "</button>" +
      '<button type="button" class="dday-tool dday-ics" data-ics="' + esc(info.id) + '">' + esc(t("ddayIcs")) + "</button>" +
      (deletable ? '<button type="button" class="dday-del" data-del="' + esc(info.id) + '" aria-label="' + esc(t("ddayDelete")) + '">' + esc(t("ddayDelete")) + "</button>" : "") +
      "</div>" +
      "</div>";
  }

  function renderDdayList() {
    var infos = allUpcomingInfos();
    var list = $("#ddayList");
    if (!infos.length) {
      list.innerHTML = '<p class="dday-empty">' + esc(t("ddayEmpty")) + "</p>";
    } else {
      list.innerHTML = infos.slice(0, 8).map(function (i) { return ddayCardHtml(i, true); }).join("");
    }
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
    $("#pcYear").textContent = yearLabel();
    $("#pcMonth").textContent = monthName();
    $("#pcTheme").textContent = themeText(mi);
    $("#pcCountry").textContent = countryData().flag + " " + cName() + " · " + state.year;

    $("#pcCalHead").innerHTML = weekdayOrder().map(function (w) {
      return '<span class="' + (w.dow === 0 ? "is-sun" : w.dow === 6 ? "is-sat" : "") + '">' + esc(w.name) + "</span>";
    }).join("");

    var cells = W.buildCells(state.year, state.month, state.weekStart);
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
    statusEl.textContent = !supported ? t("notifyUnsupported")
      : perm === "granted" ? t("notifyOn")
      : perm === "denied" ? t("notifyDenied")
      : t("notifyOff");
    btn.disabled = !supported;
    syncAlarmSysUI();
  }

  /* ---------------- print sheet ---------------- */
  function buildPrintSheet() {
    var sheet = $("#printSheet");
    if (!sheet) return;
    var mi = monthInfo();
    var order = weekdayOrder();
    var cells = W.buildCells(state.year, state.month, state.weekStart);
    var hol = monthHolidays(state.month);
    var not = monthNotable(state.month);
    var holByDate = {};
    hol.forEach(function (h) { (holByDate[h.date] = holByDate[h.date] || []).push(h); });
    var evMap = monthEventMap(state.month);
    var td = todayObj();
    var memo = getMemo();
    var printPhoto = currentPhotoUrl() || mi.photo;

    var head = '<div class="print-head"><div><div class="p-year">' + state.year + '</div><h1>' + esc(monthName()) + '</h1><p class="p-theme">' + esc(themeText(mi)) + "</p></div>" +
      '<div class="p-country">' + esc(cName()) + " · " + state.year + "</div></div>";

    var cal = '<div class="print-cal"><div class="print-cal-head">' + order.map(function (w) {
      return '<span class="' + (w.dow === 0 ? "is-sun" : w.dow === 6 ? "is-sat" : "") + '">' + esc(w.name) + "</span>";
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
        return navigator.serviceWorker.ready.then(function (reg) {
          if (reg && reg.showNotification) return reg.showNotification(title, { body: body, tag: tag, icon: "assets/icons/icon-192.png", badge: "assets/icons/icon-192.png" });
          throw new Error("no sw reg");
        }).catch(function () { return new Notification(title, { body: body, tag: tag, icon: "assets/icons/icon-192.png" }); });
      }
      return Promise.resolve(new Notification(title, { body: body, tag: tag, icon: "assets/icons/icon-192.png" }));
    } catch (e) {
      try { return navigator.serviceWorker.ready.then(function (reg) { return reg.showNotification(title, { body: body, tag: tag }); }); }
      catch (e2) { return Promise.resolve(); }
    }
  }

  /* 1분 타이머 · 앱 진입 · 탭 복귀 시 호출: 화면 팝업 + (허용 시) 시스템 알림 */
  function checkNotifications() {
    checkAlarms();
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
    var time = pad2(n.getHours()) + ":" + pad2(n.getMinutes()) + ":" + pad2(n.getSeconds());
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
    var opts = {
      year: state.year,
      month: state.month,
      country: state.country,
      lang: state.lang,
      weekStart: state.weekStart,
      ddays: wallpaperDdays(),
      memo: getMemo(),
      today: { y: td.y, m: td.m, d: td.d },
      clock: clock,
      dateLabel: formatFullDate(td.y, td.m, td.d, true),
      photo: currentPhotoUrl() || null
    };
    var status = $("#exportStatus");
    status.textContent = "";
    W.toBlob(opts).then(function (blob) {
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
    } catch (e) { /* ignore */ }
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
      p.set("year", String(state.year));
      p.set("month", String(state.month));
      p.set("start", String(state.weekStart));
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

  /* ---------------- view, year & navigation ---------------- */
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
    savePrefs();
  }
  function setMonth(m) {
    var y = state.year, mm = m;
    while (mm < 1) { mm += 12; y--; }
    while (mm > 12) { mm -= 12; y++; }
    state.year = clampYear(y);
    state.month = ((mm - 1 + 12) % 12) + 1;
    syncUrl();
    savePrefs();
    renderAll();
  }
  function setYear(y) {
    state.year = clampYear(parseInt(y, 10) || state.year);
    syncUrl();
    savePrefs();
    renderAll();
    if (H) H.prefetch(state.year, state.country);
  }
  function setMonthYear(month, year) {
    state.month = Math.min(12, Math.max(1, parseInt(month, 10) || 1));
    state.year = clampYear(parseInt(year, 10) || state.year);
    syncUrl();
    savePrefs();
    renderAll();
  }
  function setLang(code) {
    if (!D.I18N[code]) return;
    state.lang = code;
    countryListCache = null;
    syncUrl();
    savePrefs();
    renderAll();
  }
  function setCountry(code) {
    if (!D.COUNTRIES[code]) return;
    state.country = code;
    var c = D.COUNTRIES[code];
    state.weekStart = typeof c.weekStart === "number" ? c.weekStart : 1;
    countryListCache = null;
    if (H) H.prefetch(state.year, code);
    syncUrl();
    savePrefs();
    renderAll();
  }
  function setWeekStart(n) {
    state.weekStart = (n === 0 || n === 1 || n === 5 || n === 6) ? n : 0;
    syncUrl();
    savePrefs();
    renderAll();
  }

  function syncUrl() {
    try {
      var p = new URLSearchParams(location.search);
      p.set("country", state.country);
      p.set("lang", state.lang);
      p.set("year", String(state.year));
      p.set("month", String(state.month));
      p.set("start", String(state.weekStart));
      if (state.view === "pc") p.set("view", "pc"); else p.delete("view");
      if (state.view === "pc" && state.compact) p.set("compact", "1"); else p.delete("compact");
      history.replaceState(null, "", location.pathname + "?" + p.toString() + location.hash);
    } catch (e) { /* ignore */ }
  }

  function savePrefs() {
    lsSet(LS.prefs, {
      year: state.year, month: state.month, country: state.country, lang: state.lang,
      weekStart: state.weekStart, seen: true
    });
  }

  function readUrl() {
    var p = null;
    try { p = new URLSearchParams(location.search); } catch (e) { p = null; }
    var prefs = lsGet(LS.prefs, null);
    var td = todayObj();

    if (prefs && prefs.seen) {
      state.year = clampYear(prefs.year || td.y);
      state.month = Math.min(12, Math.max(1, prefs.month || td.m));
      state.country = D.COUNTRIES[prefs.country] ? prefs.country : "KR";
      state.lang = D.I18N[prefs.lang] ? prefs.lang : D.I18N[state.country] ? D.COUNTRIES[state.country].defaultLang : "ko";
      state.weekStart = [0, 1, 5, 6].indexOf(prefs.weekStart) !== -1 ? prefs.weekStart : D.COUNTRIES[state.country].weekStart;
    } else {
      /* first visit: detect country + language from the browser */
      var code = D.detectCountry();
      state.country = D.COUNTRIES[code] ? code : "KR";
      state.lang = D.detectLang();
      state.weekStart = D.COUNTRIES[state.country].weekStart;
      state.year = td.y;
      state.month = td.m;
      state.detected = true;
    }

    if (!p) return;
    var c = p.get("country");
    if (c) {
      var up = c.toUpperCase();
      if (up === "UK") up = "GB";
      if (D.COUNTRIES[up]) {
        state.country = up;
        if (!p.get("lang") && !(prefs && prefs.seen)) state.lang = D.COUNTRIES[up].defaultLang;
        if (!p.get("start")) state.weekStart = D.COUNTRIES[up].weekStart;
      }
    }
    var l = p.get("lang");
    if (l && D.I18N[l]) state.lang = l;
    var y = parseInt(p.get("year"), 10);
    if (y >= D.YEAR_MIN && y <= D.YEAR_MAX) state.year = y;
    var m = parseInt(p.get("month"), 10);
    if (m >= 1 && m <= 12) state.month = m;
    var st = parseInt(p.get("start"), 10);
    if ([0, 1, 5, 6].indexOf(st) !== -1) state.weekStart = st;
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
    var am = $("#alarmModal");
    if (am && !am.hidden) {
      var openItems = dueAlarms();
      if (openItems.length) renderAlarmModal(openItems); else hideAlarmModal();
    }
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
    $("#prevYearBtn").addEventListener("click", function () { setYear(state.year - 1); });
    $("#nextYearBtn").addEventListener("click", function () { setYear(state.year + 1); });
    $("#yearSelect").addEventListener("change", function (e) { setYear(e.target.value); });
    $("#pcPrevBtn").addEventListener("click", function () { setMonth(state.month - 1); });
    $("#pcNextBtn").addEventListener("click", function () { setMonth(state.month + 1); });
    $("#todayBtn").addEventListener("click", function () {
      var td = todayObj();
      setMonthYear(td.m, td.y);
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

    // country modal
    $("#countryPickBtn").addEventListener("click", openCountryModal);
    $("#countryCloseBtn").addEventListener("click", closeCountryModal);
    $("#countryModalBackdrop").addEventListener("click", closeCountryModal);
    $("#countrySearch").addEventListener("input", function (e) { renderCountryList(e.target.value); });

    // memo
    $("#memoInput").addEventListener("input", function (e) { onMemoInput(e.target.value, "normal"); });
    $("#memoClear").addEventListener("click", function () {
      $("#memoInput").value = ""; $("#pcMemoInput").value = "";
      setMemo(""); showMemoSaved(); buildPrintSheet(); toast(t("memoSaved"));
    });
    $("#pcMemoInput").addEventListener("input", function (e) { onMemoInput(e.target.value, "pc"); });

    // D-Day form (add + edit)
    $("#ddayAlarmDays").addEventListener("change", syncAlarmCustomField);
    $("#ddayEditCancel").addEventListener("click", function () { resetDdayForm(); });
    $("#ddayForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var name = $("#ddayName").value.trim();
      var date = $("#ddayDate").value;
      if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        if (!name) $("#ddayName").focus();
        return;
      }
      var alarm = readDdayAlarmFields();
      if (!alarm) { toast(t("ddayNeedCustom")); $("#ddayAlarmCustom").focus(); return; }
      var repeatYearly = $("#ddayRepeat").checked, notify = $("#ddayNotify").checked;
      if (editingDdayId) {
        var updated = updateDday(editingDdayId, {
          title: name, date: date, repeatYearly: repeatYearly, notify: notify,
          alarmDays: alarm.alarmDays, alarmTime: alarm.alarmTime
        });
        void updated;
        resetDdayForm();
        renderAll();
        checkAlarms();
        toast(t("memoSaved"));
      } else {
        addDday(name, date, repeatYearly, notify, alarm.alarmDays, alarm.alarmTime);
        resetDdayForm();
        renderAll();
        checkAlarms();
      }
    });

    // D-Day list: done checkbox, edit, .ics, delete
    $("#ddayList").addEventListener("click", function (e) {
      var del = e.target.closest("[data-del]");
      if (del) {
        var did = del.getAttribute("data-del");
        if (editingDdayId === did) resetDdayForm();
        removeDday(did);
        renderAll();
        checkAlarms();
        return;
      }
      var ed = e.target.closest("[data-edit]");
      if (ed) { startEditDday(ed.getAttribute("data-edit")); return; }
      var ics = e.target.closest("[data-ics]");
      if (ics) { downloadIcs(findDday(ics.getAttribute("data-ics"))); return; }
    });
    $("#ddayList").addEventListener("change", function (e) {
      var cb = e.target.closest('input[data-act="done"]');
      if (!cb) return;
      setDdayCompleted(cb.getAttribute("data-id"), cb.checked);
    });

    // D-Day alarm popup
    $("#alarmModalList").addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-act]");
      if (!btn) return;
      var id = btn.getAttribute("data-id");
      if (btn.getAttribute("data-act") === "alarmDone") completeDday(id);
      else if (btn.getAttribute("data-act") === "alarmIcs") downloadIcs(findDday(id));
    });
    $("#alarmSnoozeBtn").addEventListener("click", snoozeAlarms);
    function onAlarmSysToggle() {
      alarmPrefs.sysNotify = !!this.checked;
      saveAlarmPrefs();
      syncAlarmSysUI();
      if (alarmPrefs.sysNotify) checkAlarms();
    }
    $("#alarmSysToggle").addEventListener("change", onAlarmSysToggle);
    $("#notifySysToggle").addEventListener("change", onAlarmSysToggle);
    $("#alarmPermBtn").addEventListener("click", requestNotifyPermission);

    // notifications
    $("#notifyBtn").addEventListener("click", requestNotifyPermission);
    $("#notifyTestBtn").addEventListener("click", sendTestNotification);

    // photos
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
      if (e.key === "Escape") {
        if (!$("#countryModal").hidden) { closeCountryModal(); return; }
        if (state.view === "pc") { setView("calendar"); return; }
      }
      var tag = (e.target && e.target.tagName) || "";
      var typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable);
      if (typing) return;
      if (e.key === "ArrowLeft") setMonth(state.month - 1);
      else if (e.key === "ArrowRight") setMonth(state.month + 1);
      else if (e.key === "PageUp") setYear(state.year - 1);
      else if (e.key === "PageDown") setYear(state.year + 1);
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
    if (H) {
      H.subscribe(function () {
        /* holiday data arrived from the network → repaint the lists */
        renderCalendar();
        renderHolidayPanel();
        renderPcView();
        buildPrintSheet();
      });
      H.prefetch(state.year, state.country);
    }
    renderAll();
    resetDdayForm();
    checkAlarms();
    tickClock();
    clockTimer = setInterval(tickClock, 1000);
    if (state.view === "pc") document.body.classList.add("pc-mode");
    if (window.opener) document.body.classList.add("pc-popout");
    checkNotifications();
    setInterval(function () { checkNotifications(); }, 60000);
    if ("serviceWorker" in navigator && /^https?:/.test(location.protocol)) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("sw.js").catch(function () {});
      });
    }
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
      setYear: setYear,
      setMonthYear: setMonthYear,
      setLang: setLang,
      setView: setView,
      setCompact: setCompact,
      expandPcView: expandPcView,
      setCountry: setCountry,
      setWeekStart: setWeekStart,
      getMemo: getMemo,
      buildPrintSheet: buildPrintSheet,
      monthHolidays: monthHolidays,
      monthNotable: monthNotable,
      photoKey: photoKey,
      currentPhotoUrl: currentPhotoUrl,
      holidayState: holidayState,
      photosReady: photosReady,
      photos: P,
      holidays: H,
      checkAlarms: checkAlarms,
      dueAlarms: function () { return dueAlarms().map(function (it) { return it.dd.id; }); },
      buildIcs: buildIcs,
      syncAlarmSysUI: syncAlarmSysUI
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
