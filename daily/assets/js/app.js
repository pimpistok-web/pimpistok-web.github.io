/* ══════════════════════════════════════════════════════════════
   하루온 (HaruOn) — 올인원 데일리 매니저 · app.js
   모든 기록은 localStorage("haruon.v1") 에만 저장됩니다.
   ══════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  var H = window.HARUON;
  var KEY = "haruon.v1";
  var RING_C = 2 * Math.PI * 42;

  /* ───────────── 작은 도우미 ───────────── */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function uid() { return "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function dkey(d) { var x = d || new Date(); return x.getFullYear() + "-" + pad(x.getMonth() + 1) + "-" + pad(x.getDate()); }
  function todayKey() { return dkey(new Date()); }
  function addDays(key, n) {
    var p = key.split("-").map(Number);
    var dt = new Date(p[0], p[1] - 1, p[2]);
    dt.setDate(dt.getDate() + n);
    return dkey(dt);
  }
  function diffDays(from, to) {
    var a = from.split("-").map(Number), b = to.split("-").map(Number);
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }

  /* ───────────── 상태 ───────────── */
  var S;
  var UI = { tab: "today", filter: "all", slot: "breakfast", tip: 0, pendingReset: null, editingDday: null, alarmIds: [] };

  function lang() { return S && S.settings && S.settings.lang === "en" ? "en" : "ko"; }

  function t(key, vars) {
    var dict = H.I18N[lang()] || H.I18N.ko;
    var s = dict[key];
    if (s == null) s = (H.I18N.ko[key] != null ? H.I18N.ko[key] : key);
    if (vars) {
      Object.keys(vars).forEach(function (k) { s = s.replace("{" + k + "}", vars[k]); });
    }
    return s;
  }

  function fmtMoney(n) {
    var v = Math.round(num(n));
    return lang() === "en" ? "₩" + v.toLocaleString("en-US") : v.toLocaleString("ko-KR") + "원";
  }
  function fmtPct(v) { return (v > 0 ? "+" : "") + Math.round(v) + "%"; }
  function fmtNum(n) { return Math.round(num(n)).toLocaleString(lang() === "en" ? "en-US" : "ko-KR"); }
  function digits(v) { var d = String(v == null ? "" : v).replace(/[^0-9]/g, ""); return d ? parseInt(d, 10) : 0; }

  function label(o) {
    if (!o) return "";
    return o.nameKey ? t(o.nameKey) : (o.text || "");
  }

  function normalize(o) {
    var base = H.empty();
    o = (o && typeof o === "object") ? o : {};
    var money = o.money || {}, health = o.health || {};
    var out = {
      version: 1,
      settings: {
        theme: (o.settings && o.settings.theme === "dark") ? "dark" : "light",
        lang: (o.settings && o.settings.lang === "en") ? "en" : "ko",
        alarmSysNotify: !(o.settings && o.settings.alarmSysNotify === false)
      },
      todos: Array.isArray(o.todos) ? o.todos : [],
      memo: typeof o.memo === "string" ? o.memo : "",
      habits: Array.isArray(o.habits) ? o.habits : [],
      ddays: Array.isArray(o.ddays) ? o.ddays : [],
      money: {
        income: num(money.income),
        expenses: Array.isArray(money.expenses) ? money.expenses : [],
        subs: Array.isArray(money.subs) ? money.subs : []
      },
      health: {
        water: (health.water && typeof health.water === "object") ? health.water : {},
        targets: {
          kcal: num((health.targets || {}).kcal) || 2000,
          protein: num((health.targets || {}).protein) || 90
        },
        supps: Array.isArray(health.supps) ? health.supps : [],
        meals: Array.isArray(health.meals) ? health.meals : [],
        exercise: Array.isArray(health.exercise) ? health.exercise : [],
        sleep: Array.isArray(health.sleep) ? health.sleep : []
      }
    };
    out.todos.forEach(function (x) { if (!x.id) x.id = uid(); if (typeof x.done !== "boolean") x.done = !!x.done; });
    out.habits.forEach(function (x) { if (!x.id) x.id = uid(); if (!x.log || typeof x.log !== "object") x.log = {}; });
    out.ddays.forEach(function (x) {
      if (!x.id) x.id = uid();
      /* 사전 알람 필드 — 기존 D-Day 데이터에는 안전한 기본값을 채웁니다. */
      x.alarmDays = (typeof x.alarmDays === "number" && isFinite(x.alarmDays) && x.alarmDays >= 0) ? Math.min(3650, Math.floor(x.alarmDays)) : 0;
      if (!/^\d{2}:\d{2}$/.test(x.alarmTime || "")) x.alarmTime = "09:00";
      if (typeof x.alarmEnabled !== "boolean") x.alarmEnabled = true;
      if (typeof x.completed !== "boolean") x.completed = false;
      if (typeof x.alarmDismissed !== "boolean") x.alarmDismissed = false;
      if (typeof x.snoozedOn !== "string") x.snoozedOn = null;
      if (typeof x.notifiedFor !== "string") x.notifiedFor = null;
    });
    out.money.expenses.forEach(function (x) { if (!x.id) x.id = uid(); });
    out.money.subs.forEach(function (x) { if (!x.id) x.id = uid(); x.cycle = x.cycle === "yearly" ? "yearly" : "monthly"; x.cand = !!x.cand; });
    out.health.supps.forEach(function (x) { if (!x.id) x.id = uid(); if (!x.log || typeof x.log !== "object") x.log = {}; });
    out.health.meals.forEach(function (x) { if (!x.id) x.id = uid(); });
    out.health.exercise.forEach(function (x) { if (!x.id) x.id = uid(); });
    out.health.sleep.forEach(function (x) { if (!x.id) x.id = uid(); });
    void base;
    return out;
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(S));
      return true;
    } catch (e) {
      return false;
    }
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (!raw) {
      var seeded = H.sample(function (n) { return addDays(todayKey(), n); });
      S = normalize(seeded);
      save();
      return;
    }
    var parsed = null;
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    S = normalize(parsed || H.sample(function (n) { return addDays(todayKey(), n); }));
  }

  /* ───────────── 계산 ───────────── */
  function moneyStats() {
    var tk = todayKey(), mp = tk.slice(0, 7);
    var spent = S.money.expenses.filter(function (e) { return String(e.date || tk).slice(0, 7) === mp; })
      .reduce(function (a, e) { return a + num(e.amount); }, 0);
    var subM = 0, subY = 0, candY = 0;
    S.money.subs.forEach(function (s) {
      var amt = num(s.amount);
      var yearly = s.cycle === "yearly" ? amt : amt * 12;
      subY += yearly;
      subM += yearly / 12;
      if (s.cand) candY += yearly;
    });
    var income = num(S.money.income);
    var left = income - spent - subM;
    var rate = income > 0 ? (left / income) * 100 : 0;
    return { income: income, spent: spent, subM: subM, subY: subY, candY: candY, left: left, rate: rate };
  }

  function healthStats() {
    var tk = todayKey();
    var water = num(S.health.water[tk]);
    var suppsDone = S.health.supps.filter(function (p) { return p.log && p.log[tk]; }).length;
    var meals = S.health.meals.filter(function (m) { return m.date === tk; });
    var kcal = meals.reduce(function (a, m) { return a + num(m.kcal); }, 0);
    var protein = meals.reduce(function (a, m) { return a + num(m.protein); }, 0);
    var ex = S.health.exercise.filter(function (e) { return e.date === tk; });
    var exMin = ex.reduce(function (a, e) { return a + num(e.minutes); }, 0);
    return {
      water: water, suppsDone: suppsDone, meals: meals, kcal: kcal, protein: protein,
      exMin: exMin, exCount: ex.length
    };
  }

  function streak(h) {
    var k = todayKey(), n = 0;
    if (!(h.log && h.log[k])) k = addDays(k, -1);
    while (h.log && h.log[k]) { n++; k = addDays(k, -1); }
    return n;
  }

  /* ───────────── 포맷 ───────────── */
  function fmtDateLine() {
    var d = new Date();
    if (lang() === "en") {
      return d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
    }
    var w = ["일", "월", "화", "수", "목", "금", "토"][d.getDay()];
    return (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + w + "요일";
  }
  function fmtDay(key) {
    var p = key.split("-").map(Number);
    if (lang() === "en") {
      return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    }
    return p[1] + "." + p[2];
  }
  function greetKey() {
    var h = new Date().getHours();
    if (h < 5) return "greet.late";
    if (h < 12) return "greet.morning";
    if (h < 18) return "greet.afternoon";
    return "greet.evening";
  }

  /* ───────────── 토스트 ───────────── */
  var toastTimer = null;
  function toast(msg) {
    var el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 1900);
  }

  /* ═════════════ 렌더 ═════════════ */
  function renderHero() {
    var tk = todayKey();
    var todoAll = S.todos.length, todoDone = S.todos.filter(function (x) { return x.done; }).length;
    var habitAll = S.habits.length, habitOn = S.habits.filter(function (h) { return h.log[tk]; }).length;
    var water = num(S.health.water[tk]);
    var ms = moneyStats();

    var parts = [clamp(water / 8, 0, 1) * 100];
    if (todoAll) parts.push((todoDone / todoAll) * 100);
    if (habitAll) parts.push((habitOn / habitAll) * 100);
    var score = Math.round(parts.reduce(function (a, b) { return a + b; }, 0) / parts.length);

    $("#heroScore").textContent = score;
    var ring = $("#ringFg");
    ring.style.strokeDashoffset = String(RING_C * (1 - score / 100));
    ring.style.opacity = score > 0 ? "1" : "0";

    $("#heroGreet").textContent = t(greetKey());
    $("#todayLine").textContent = fmtDateLine();
    $("#heroTodo").textContent = todoDone + "/" + todoAll;
    $("#heroHabit").textContent = habitOn + "/" + habitAll;
    $("#heroWater").textContent = Math.round(water) + "/8";
    $("#heroSaving").textContent = Math.round(ms.rate) + "%";

    $("#heroBudgetB").textContent = fmtMoney(ms.left);
    var rb = $("#heroRateB");
    rb.textContent = fmtPct(ms.rate);
    rb.className = "hero-rate" + (ms.left < 0 ? " neg" : "");
  }

  function todoRow(x) {
    return '<li class="row-item' + (x.done ? " done" : "") + '" data-id="' + esc(x.id) + '">' +
      '<button class="todo-check" type="button" data-act="toggle" aria-label="' + esc(t("todos.title")) + '">✓</button>' +
      '<span class="ri-txt ellip grow">' + esc(label(x)) + "</span>" +
      '<button class="del-btn" type="button" data-act="del" aria-label="delete">×</button>' +
      "</li>";
  }

  function renderTodos() {
    var list = S.todos.filter(function (x) {
      if (UI.filter === "active") return !x.done;
      if (UI.filter === "done") return x.done;
      return true;
    });
    $("#todoList").innerHTML = list.map(todoRow).join("");
    var done = S.todos.filter(function (x) { return x.done; }).length;
    $("#todoCount").textContent = done + "/" + S.todos.length;
    $("#todoEmpty").classList.toggle("hidden", list.length > 0);
    $$("#todoFilter button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.filter === UI.filter);
    });
  }

  function habitRow(h) {
    var on = !!h.log[todayKey()];
    var st = streak(h);
    return '<li class="row-item habit-item' + (on ? " on" : "") + '" data-id="' + esc(h.id) + '">' +
      '<button class="habit-toggle" type="button" data-act="toggle">' +
      '<span class="hb-box">✓</span>' +
      '<span class="hb-name ellip">' + esc(h.emoji || "") + " " + esc(label(h)) + "</span>" +
      "</button>" +
      '<span class="streak' + (st ? "" : " none") + '">' +
      (st ? esc(t("habits.streak", { n: st })) : esc(t("habits.streakNone"))) + "</span>" +
      '<button class="del-btn" type="button" data-act="del" aria-label="delete">×</button>' +
      "</li>";
  }

  function renderHabits() {
    var tk = todayKey();
    var on = S.habits.filter(function (h) { return h.log[tk]; }).length;
    $("#habitList").innerHTML = S.habits.map(habitRow).join("");
    $("#habitCount").textContent = on + "/" + S.habits.length;
    $("#habitEmpty").classList.toggle("hidden", S.habits.length > 0);
  }

  function alarmWhen(n) {
    n = Math.max(0, Math.floor(num(n) || 0));
    return n === 0 ? t("dday.day0") : t("dday.dayN", { n: n });
  }
  function ddayAlarmText(d) {
    if (d.alarmEnabled === false) return t("dday.alarmOff");
    return t("dday.alarmOn", { when: alarmWhen(d.alarmDays), time: d.alarmTime || "09:00" });
  }

  function ddayRow(d) {
    var n = diffDays(todayKey(), d.date);
    var cls = n === 0 ? "today" : (n < 0 ? "past" : "");
    var text = n === 0 ? t("dday.today") : (n > 0 ? "D-" + n : "D+" + (-n));
    return '<li class="dday-item-wrap' + (d.completed ? " completed" : "") + '" data-id="' + esc(d.id) + '">' +
      '<div class="dday-row">' +
      '<span class="dday-emoji">' + esc(d.emoji || "🎯") + "</span>" +
      '<span class="dday-main grow"><span class="dday-title ellip">' + esc(label(d)) +
      (d.completed ? '<em class="done-tag">' + esc(t("dday.doneTag")) + "</em>" : "") + "</span>" +
      '<span class="dday-sub">' + esc(fmtDay(d.date)) + " · " + esc(ddayAlarmText(d)) + "</span></span>" +
      '<span class="dday-num ' + cls + '">' + esc(text) + "</span>" +
      "</div>" +
      '<div class="dday-tools">' +
      '<label class="done-chk"><input type="checkbox" data-act="done"' + (d.completed ? " checked" : "") + ' /> <span>' + esc(t("dday.done")) + "</span></label>" +
      '<button class="tool-btn" type="button" data-act="edit">✎ ' + esc(t("dday.edit")) + "</button>" +
      '<button class="tool-btn ics" type="button" data-act="ics">' + esc(t("dday.ics")) + "</button>" +
      '<button class="del-btn" type="button" data-act="del" aria-label="delete">×</button>' +
      "</div></li>";
  }

  function renderDdays() {
    var list = S.ddays.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    $("#ddayList").innerHTML = list.map(ddayRow).join("");
    $("#ddayCount").textContent = String(S.ddays.length);
    $("#ddayEmpty").classList.toggle("hidden", S.ddays.length > 0);
  }

  /* ───────────── D-Day 사전 알람 · 팝업 · .ics ───────────── */
  function sysNotifyOn() { return S.settings.alarmSysNotify !== false; }
  function alarmDueDate(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || "")) return null;
    var p = d.date.split("-").map(Number);
    var n = Math.max(0, Math.floor(num(d.alarmDays) || 0));
    var tp = String(d.alarmTime || "09:00").split(":").map(Number);
    return new Date(p[0], p[1] - 1, p[2] - n, tp[0] || 0, tp[1] || 0, 0, 0);
  }
  /* 알람 조건: 지금 >= (목표일 - N일) 알람 시각, 아직 완료/영구 끄기 안 됨, 오늘만 닫기 안 됨 */
  function dueAlarms() {
    var now = new Date(), tk = todayKey();
    return S.ddays.filter(function (d) {
      if (d.alarmEnabled === false) return false;
      if (d.completed || d.alarmDismissed) return false;
      if (d.snoozedOn === tk) return false;
      var due = alarmDueDate(d);
      return !!due && now.getTime() >= due.getTime();
    }).sort(function (a, b) { return alarmDueDate(a) - alarmDueDate(b); });
  }

  function syncAlarmSysUI() {
    var on = sysNotifyOn();
    ["#alarmSysToggle", "#setAlarmSys"].forEach(function (sel) {
      var cb = $(sel); if (cb) cb.checked = on;
    });
    var btn = $("#alarmPermBtn");
    if (!btn) return;
    var perm = ("Notification" in window) ? Notification.permission : "unsupported";
    btn.textContent = perm === "granted" ? t("alarm.permGranted") : (perm === "denied" ? t("notify.denied") : t("alarm.permBtn"));
    btn.disabled = (perm !== "default");
  }

  function renderAlarmModal(list) {
    var modal = $("#alarmModal");
    if (!modal) return;
    UI.alarmIds = list.map(function (d) { return d.id; });
    $("#alarmList").innerHTML = list.map(function (d) {
      var n = diffDays(todayKey(), d.date);
      var badge = n === 0 ? t("dday.today") : (n > 0 ? "D-" + n : "D+" + (-n));
      return '<li class="alarm-item" data-id="' + esc(d.id) + '">' +
        '<div class="alarm-item-top">' +
        '<span class="alarm-emoji">' + esc(d.emoji || "🎯") + "</span>" +
        '<div class="alarm-item-main"><b>' + esc(label(d)) + "</b>" +
        '<span class="alarm-item-sub">' + esc(fmtDay(d.date)) + " · " + esc(ddayAlarmText(d)) + "</span></div>" +
        '<span class="dday-num ' + (n === 0 ? "today" : (n < 0 ? "past" : "")) + '">' + esc(badge) + "</span>" +
        "</div>" +
        '<div class="alarm-item-actions">' +
        '<button type="button" class="btn alarm-done-btn" data-act="alarmDone" data-id="' + esc(d.id) + '">' + esc(t("alarm.done")) + "</button>" +
        '<button type="button" class="btn" data-act="alarmIcs" data-id="' + esc(d.id) + '">' + esc(t("alarm.ics")) + "</button>" +
        "</div></li>";
    }).join("");
    modal.hidden = false;
    document.body.classList.add("alarm-open");
    syncAlarmSysUI();
  }

  function hideAlarmModal() {
    var modal = $("#alarmModal");
    if (!modal) return;
    modal.hidden = true;
    document.body.classList.remove("alarm-open");
    UI.alarmIds = [];
  }

  function fireSystemNotifications(list) {
    if (!sysNotifyOn() || !("Notification" in window) || Notification.permission !== "granted") return;
    var dirty = false;
    list.forEach(function (d) {
      var dueKey = addDays(d.date, -(d.alarmDays || 0));
      if (d.notifiedFor === dueKey) return;
      d.notifiedFor = dueKey;
      dirty = true;
      try {
        new Notification(t("alarm.title") + " · " + alarmWhen(d.alarmDays), {
          body: t("alarm.sysBody", { name: label(d), when: alarmWhen(d.alarmDays), time: d.alarmTime || "09:00" }),
          tag: "haruon-dday-" + d.id + "-" + dueKey,
          icon: "assets/icons/icon-192.png"
        });
      } catch (e) { /* notification is optional */ }
    });
    if (dirty) save();
  }

  /* 앱을 열었을 때 · 1분 타이머 · 탭으로 돌아올 때 호출 */
  function checkAlarms() {
    var due = dueAlarms();
    if (!due.length) { hideAlarmModal(); return; }
    renderAlarmModal(due);
    fireSystemNotifications(due);
  }

  function completeDday(id) {
    var d = S.ddays.filter(function (x) { return x.id === id; })[0];
    if (!d) return false;
    d.completed = true;
    d.alarmDismissed = true;
    d.snoozedOn = null;
    save();
    renderDdays();
    checkAlarms();
    toast(t("msg.alarmDone"));
    return true;
  }

  function setDdayCompleted(id, on) {
    var d = S.ddays.filter(function (x) { return x.id === id; })[0];
    if (!d) return;
    d.completed = !!on;
    d.alarmDismissed = !!on;
    d.snoozedOn = null;
    if (!on) d.notifiedFor = null;
    save();
    renderDdays();
    if (!on) checkAlarms();
  }

  function snoozeAlarms() {
    var tk = todayKey();
    UI.alarmIds.forEach(function (id) {
      var d = S.ddays.filter(function (x) { return x.id === id; })[0];
      if (d) d.snoozedOn = tk;
    });
    save();
    hideAlarmModal();
    renderDdays();
    toast(t("msg.alarmSnooze"));
  }

  function icsEsc(s) {
    return String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/[\r\n]/g, " ");
  }
  function icsStamp(dateKey, time, addMin) {
    var p = String(dateKey).split("-").map(Number);
    var tp = String(time || "09:00").split(":").map(Number);
    var dt = new Date(p[0], p[1] - 1, p[2], tp[0] || 0, tp[1] || 0, 0, 0);
    if (addMin) dt.setMinutes(dt.getMinutes() + addMin);
    return dt.getFullYear() + pad(dt.getMonth() + 1) + pad(dt.getDate()) + "T" + pad(dt.getHours()) + pad(dt.getMinutes()) + "00";
  }
  function buildIcs(d) {
    var n = Math.max(0, Math.floor(num(d.alarmDays) || 0));
    var time = d.alarmTime || "09:00";
    var name = label(d) || t("dday.title");
    var when = n === 0 ? "D-DAY" : "D-" + n;
    var stampNow = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    var summary = "🎯 " + name + " (" + when + ")";
    var desc = t("app.name") + " D-Day · " + d.date + " · " + t("dday.alarmLabel") + " " + alarmWhen(n) + " " + time;
    return [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//HaruOn//D-Day Alarm//" + (lang() === "en" ? "EN" : "KO"),
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "BEGIN:VEVENT",
      "UID:" + icsEsc(d.id) + "-dday@haruon",
      "DTSTAMP:" + stampNow,
      "DTSTART:" + icsStamp(d.date, time, 0),
      "DTEND:" + icsStamp(d.date, time, 60),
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
    ].join("\r\n");
  }
  function downloadIcs(d) {
    if (!d) return;
    try {
      var blob = new Blob([buildIcs(d)], { type: "text/calendar;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "haruon-dday-" + d.date + "-D" + (d.alarmDays || 0) + ".ics";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast(t("msg.icsSaved"));
    } catch (e) {
      toast(t("msg.importFail"));
    }
  }

  function catEmoji(id) {
    var c = H.CATS.filter(function (x) { return x.id === id; })[0];
    return c ? c.emoji : "📦";
  }
  function catName(id) {
    var c = H.CATS.filter(function (x) { return x.id === id; })[0];
    return c ? t("cat." + c.id) : t("cat.etc");
  }

  function renderMoney() {
    var ms = moneyStats();
    $("#moneyLeft").textContent = fmtMoney(ms.left);
    var badge = $("#moneyRateBadge");
    badge.textContent = ms.left < 0 ? t("money.over") : Math.round(ms.rate) + "%";
    badge.className = "badge " + (ms.left < 0 ? "danger" : "ok");
    var bar = $("#savingsBar");
    bar.style.width = clamp(ms.rate, 0, 100) + "%";
    bar.className = ms.left < 0 ? "neg" : "";
    $("#moneyRateText").textContent = Math.round(ms.rate) + "%";
    $("#moneySpent").textContent = fmtMoney(ms.spent);
    $("#moneyFixed").textContent = fmtMoney(ms.subM);

    var inc = $("#incomeInput");
    if (document.activeElement !== inc) inc.value = S.money.income ? fmtNum(S.money.income) : "";

    var mp = todayKey().slice(0, 7);
    var exps = S.money.expenses.filter(function (e) { return String(e.date).slice(0, 7) === mp; })
      .slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    $("#expenseList").innerHTML = exps.map(function (e) {
      return '<li class="row-item" data-id="' + esc(e.id) + '">' +
        '<span class="exp-cat">' + catEmoji(e.cat) + "</span>" +
        '<span class="ri-txt ellip grow">' + esc(label(e)) + "</span>" +
        '<span class="exp-day">' + esc(fmtDay(e.date)) + "</span>" +
        '<span class="exp-amt">' + esc(fmtMoney(e.amount)) + "</span>" +
        '<button class="del-btn" type="button" data-act="del" aria-label="delete">×</button>' +
        "</li>";
    }).join("");
    $("#expCount").textContent = String(exps.length);
    $("#expenseEmpty").classList.toggle("hidden", exps.length > 0);

    $("#subList").innerHTML = S.money.subs.map(function (s) {
      var cyc = s.cycle === "yearly" ? t("money.subYearly") : t("money.subMonthly");
      return '<li class="row-item sub-item" data-id="' + esc(s.id) + '">' +
        '<span class="dday-main grow"><span class="dday-title ellip">' + esc(label(s)) + "</span>" +
        '<span class="sub-meta">' + esc(fmtMoney(s.amount)) + " / " + esc(cyc) + "</span></span>" +
        '<button class="cand-btn' + (s.cand ? " on" : "") + '" type="button" data-act="cand">' + esc(t("money.cand")) + "</button>" +
        '<button class="del-btn" type="button" data-act="del" aria-label="delete">×</button>' +
        "</li>";
    }).join("");
    $("#subCount").textContent = String(S.money.subs.length);
    $("#subMonthly").textContent = fmtMoney(ms.subM);
    $("#subAnnual").textContent = fmtMoney(ms.subY);
    $("#subSave").textContent = fmtMoney(ms.candY) + (ms.candY > 0 ? " / " + t("money.perYear") : "");
  }

  function renderHealth() {
    var tk = todayKey();
    var hs = healthStats();

    $("#waterCount").textContent = Math.round(hs.water) + " / 8";
    $$("#waterCups .cup").forEach(function (c, i) {
      c.classList.toggle("on", i < hs.water);
      c.setAttribute("aria-pressed", i < hs.water ? "true" : "false");
    });

    $("#suppList").innerHTML = S.health.supps.map(function (p) {
      var on = !!p.log[tk];
      return '<li data-id="' + esc(p.id) + '"><button type="button" class="supp-chip' + (on ? " on" : "") + '" data-act="toggle">' +
        '<span class="tick">' + (on ? "✓" : "○") + "</span>" +
        '<span class="nm">' + esc((p.emoji ? p.emoji + " " : "") + label(p)) + "</span></button></li>";
    }).join("");
    $("#suppCount").textContent = hs.suppsDone + "/" + S.health.supps.length;

    var targets = S.health.targets;
    if (document.activeElement !== $("#targetKcal")) $("#targetKcal").value = String(targets.kcal);
    if (document.activeElement !== $("#targetProtein")) $("#targetProtein").value = String(targets.protein);
    $("#mealKcalSum").textContent = String(Math.round(hs.kcal));
    $("#mealProteinSum").textContent = String(Math.round(hs.protein));
    $("#kcalBar").style.width = clamp(hs.kcal / (targets.kcal || 1) * 100, 0, 100) + "%";
    $("#proteinBar").style.width = clamp(hs.protein / (targets.protein || 1) * 100, 0, 100) + "%";

    var meals = hs.meals.slice();
    $("#mealList").innerHTML = meals.map(function (m) {
      return '<li class="row-item meal-item" data-id="' + esc(m.id) + '">' +
        '<span class="slot-tag">' + esc(t("slot." + m.slot)) + "</span>" +
        '<span class="ri-txt ellip grow">' + esc(m.name) + "</span>" +
        '<span class="mac">' + esc(Math.round(num(m.kcal))) + "kcal · " + esc(Math.round(num(m.protein))) + "g</span>" +
        '<button class="del-btn" type="button" data-act="del" aria-label="delete">×</button>' +
        "</li>";
    }).join("");
    $("#mealCount").textContent = String(meals.length);
    $("#mealEmpty").classList.toggle("hidden", meals.length > 0);
    $$("#mealSlots button").forEach(function (b) { b.classList.toggle("on", b.dataset.slot === UI.slot); });

    var ex = S.health.exercise.filter(function (e) { return e.date === tk; });
    $("#exList").innerHTML = ex.map(function (e) {
      return '<li class="row-item" data-id="' + esc(e.id) + '">' +
        '<span class="exp-cat">🏃</span>' +
        '<span class="ri-txt ellip grow">' + esc(label(e) || t("health.exercise")) + "</span>" +
        '<span class="exp-amt">' + esc(Math.round(num(e.minutes))) + esc(t("health.min")) + "</span>" +
        '<button class="del-btn" type="button" data-act="del" aria-label="delete">×</button>' +
        "</li>";
    }).join("");
    $("#exTotal").textContent = Math.round(hs.exMin) + t("health.min");

    var sleeps = S.health.sleep.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var last = sleeps[0];
    $("#sleepLast").textContent = last
      ? num(last.hours).toFixed(1) + (lang() === "en" ? "h" : "시간") + " · " + t("q." + (last.quality || "ok"))
      : t("health.sleepNone");
    $("#sleepList").innerHTML = sleeps.slice(0, 5).map(function (s) {
      return '<li class="row-item" data-id="' + esc(s.id) + '">' +
        '<span class="ri-txt grow">' + esc(num(s.hours).toFixed(1)) + (lang() === "en" ? " h" : "시간") + "</span>" +
        '<span class="badge' + (s.quality === "good" ? " ok" : (s.quality === "bad" ? " danger" : "")) + '">' +
        esc(t("q." + (s.quality || "ok"))) + "</span>" +
        '<span class="exp-day">' + esc(fmtDay(s.date)) + "</span>" +
        '<button class="del-btn" type="button" data-act="del" aria-label="delete">×</button>' +
        "</li>";
    }).join("");

    var tip = H.TIPS[UI.tip % H.TIPS.length];
    if (tip) {
      $("#tipEmoji").textContent = tip.em;
      $("#tipText").textContent = tip[lang()] || tip.ko;
    }
  }

  function renderSettings() {
    $$("#themeSeg button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.themeVal === S.settings.theme);
    });
    $$("#langSeg button").forEach(function (b) {
      b.classList.toggle("on", b.dataset.langVal === S.settings.lang);
    });
    var el = $("#storageState");
    if (el) el.textContent = save() ? "localStorage · " + t("memo.saved") : "localStorage";
    notifyState();
    syncAlarmSysUI();
  }

  function applyI18n() {
    document.documentElement.lang = lang();
    document.title = t("app.title");
    $$("[data-i18n]").forEach(function (el) { el.textContent = t(el.dataset.i18n); });
    $$("[data-i18n-ph]").forEach(function (el) { el.placeholder = t(el.dataset.i18nPh); });
    $$("[data-i18n-aria]").forEach(function (el) { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
    $("#langBtn").textContent = lang() === "ko" ? "EN" : "한";
  }

  function renderAll() {
    applyI18n();
    renderHero();
    renderTodos();
    renderHabits();
    renderDdays();
    renderMoney();
    renderHealth();
    renderSettings();
    var am = $("#alarmModal");
    if (am && !am.hidden) {
      var due = dueAlarms();
      if (due.length) renderAlarmModal(due); else hideAlarmModal();
    }
  }

  /* ═════════════ 탭 ═════════════ */
  function setTab(name) {
    if (["today", "money", "health", "settings"].indexOf(name) < 0) name = "today";
    UI.tab = name;
    $$(".panel").forEach(function (p) { p.classList.toggle("active", p.id === "panel-" + name); });
    $$("#tabbar .tb").forEach(function (b) {
      var on = b.dataset.tab === name;
      b.classList.toggle("on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  /* ═════════════ 동작 ═════════════ */
  function addTodo() {
    var input = $("#todoInput");
    var v = input.value.trim();
    if (!v) { input.focus(); return; }
    S.todos.unshift({ id: uid(), text: v, done: false, created: todayKey() });
    input.value = "";
    save(); renderHero(); renderTodos(); renderMoney();
    toast(t("msg.added"));
  }

  function addHabit() {
    var input = $("#habitInput");
    var v = input.value.trim();
    if (!v) { input.focus(); return; }
    var emo = ["🌱", "💪", "📚", "🧘", "🚶", "💧", "🦷", "🌙"];
    S.habits.push({ id: uid(), text: v, emoji: emo[S.habits.length % emo.length], log: {} });
    input.value = "";
    save(); renderHero(); renderHabits();
    toast(t("msg.added"));
  }

  function syncAlarmCustomField() {
    var sel = $("#ddayAlarmDays"), wrap = $("#ddayCustomWrap");
    if (!sel || !wrap) return;
    wrap.classList.toggle("hidden", sel.value !== "custom");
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

  function fillDdayAlarmFields(d) {
    var sel = $("#ddayAlarmDays"), custom = $("#ddayAlarmCustom"), timeEl = $("#ddayAlarmTime");
    if (!sel) return;
    var n = Math.max(0, Math.floor(num(d.alarmDays) || 0));
    if ([0, 1, 3, 7].indexOf(n) >= 0) { sel.value = String(n); }
    else { sel.value = "custom"; if (custom) custom.value = String(n); }
    if (timeEl) timeEl.value = d.alarmTime || "09:00";
    syncAlarmCustomField();
  }

  function resetDdayForm() {
    UI.editingDday = null;
    var input = $("#ddayInput"), dateEl = $("#ddayDate");
    if (input) input.value = "";
    if (dateEl) dateEl.value = addDays(todayKey(), 7);
    var sel = $("#ddayAlarmDays"); if (sel) sel.value = "0";
    var custom = $("#ddayAlarmCustom"); if (custom) custom.value = "2";
    var timeEl = $("#ddayAlarmTime"); if (timeEl) timeEl.value = "09:00";
    syncAlarmCustomField();
    var hint = $("#ddayEditHint"); if (hint) hint.classList.add("hidden");
    var btn = $("#ddayAddBtn"); if (btn) { btn.textContent = "+"; btn.setAttribute("aria-label", t("dday.add")); }
  }

  function startEditDday(d) {
    if (!d) return;
    UI.editingDday = d.id;
    $("#ddayInput").value = label(d);
    $("#ddayDate").value = d.date;
    fillDdayAlarmFields(d);
    var hint = $("#ddayEditHint");
    if (hint) { hint.classList.remove("hidden"); $("#ddayEditText").textContent = t("dday.editMode", { name: label(d) }); }
    var btn = $("#ddayAddBtn");
    if (btn) { btn.textContent = "✓"; btn.setAttribute("aria-label", t("dday.editSave")); }
    $("#ddayForm").scrollIntoView({ block: "center", behavior: "smooth" });
    $("#ddayInput").focus();
  }

  function addDday() {
    var input = $("#ddayInput"), dateEl = $("#ddayDate");
    var v = input.value.trim();
    if (!v) { toast(t("msg.needName")); input.focus(); return; }
    if (!dateEl.value) { toast(t("msg.needDate")); dateEl.focus(); return; }
    var alarm = readDdayAlarmFields();
    if (!alarm) { toast(t("dday.needCustom")); var cu = $("#ddayAlarmCustom"); if (cu) cu.focus(); return; }
    if (UI.editingDday) {
      var d = S.ddays.filter(function (x) { return x.id === UI.editingDday; })[0];
      if (d) {
        d.text = v;
        delete d.nameKey;
        var changedDate = d.date !== dateEl.value;
        var changedAlarm = d.alarmDays !== alarm.alarmDays || d.alarmTime !== alarm.alarmTime;
        d.date = dateEl.value;
        d.alarmDays = alarm.alarmDays;
        d.alarmTime = alarm.alarmTime;
        if (d.alarmEnabled === false) d.alarmEnabled = true;
        if (changedDate || changedAlarm) { d.alarmDismissed = false; d.snoozedOn = null; d.notifiedFor = null; }
      }
      resetDdayForm();
      save(); renderDdays(); toast(t("msg.added")); checkAlarms();
      return;
    }
    var emo = ["🎄", "🎂", "✈️", "🏝️", "💍", "🎓", "🧾", "🎯"];
    S.ddays.push({
      id: uid(), text: v, date: dateEl.value, emoji: emo[S.ddays.length % emo.length],
      alarmDays: alarm.alarmDays, alarmTime: alarm.alarmTime, alarmEnabled: true,
      completed: false, alarmDismissed: false, snoozedOn: null, notifiedFor: null
    });
    resetDdayForm();
    save(); renderDdays(); toast(t("msg.added")); checkAlarms();
  }

  function addExpense() {
    var n = $("#expenseInput"), a = $("#expenseAmount"), c = $("#expenseCat");
    var name = n.value.trim(), amt = num(a.value);
    if (!name) { toast(t("msg.needName")); n.focus(); return; }
    if (!(amt > 0)) { toast(t("msg.needAmount")); a.focus(); return; }
    S.money.expenses.push({ id: uid(), text: name, amount: amt, cat: c.value, date: todayKey() });
    n.value = ""; a.value = "";
    save(); renderMoney(); renderHero(); toast(t("msg.added"));
  }

  function addSub() {
    var n = $("#subName"), a = $("#subAmount"), c = $("#subCycle");
    var name = n.value.trim(), amt = num(a.value);
    if (!name) { toast(t("msg.needName")); n.focus(); return; }
    if (!(amt > 0)) { toast(t("msg.needAmount")); a.focus(); return; }
    S.money.subs.push({ id: uid(), text: name, amount: amt, cycle: c.value, cand: false });
    n.value = ""; a.value = "";
    save(); renderMoney(); renderHero(); toast(t("msg.added"));
  }

  function addSupp() {
    var input = $("#suppInput");
    var v = input.value.trim();
    if (!v) { input.focus(); return; }
    S.health.supps.push({ id: uid(), text: v, emoji: "💊", log: {} });
    input.value = "";
    save(); renderHealth(); toast(t("msg.added"));
  }

  function addMeal() {
    var n = $("#mealName"), k = $("#mealKcal"), p = $("#mealProtein");
    var name = n.value.trim();
    if (!name) { n.focus(); return; }
    S.health.meals.push({
      id: uid(), date: todayKey(), slot: UI.slot, name: name,
      kcal: num(k.value), protein: num(p.value)
    });
    n.value = ""; k.value = ""; p.value = "";
    save(); renderHealth(); toast(t("msg.added"));
  }

  function addEx() {
    var ty = $("#exType"), m = $("#exMin");
    var name = ty.value.trim();
    var mins = num(m.value);
    if (!name) { ty.focus(); return; }
    S.health.exercise.push({ id: uid(), date: todayKey(), text: name, minutes: mins || 30 });
    ty.value = ""; m.value = "";
    save(); renderHealth(); toast(t("msg.added"));
  }

  function addSleep() {
    var hEl = $("#sleepHours"), q = $("#sleepQuality");
    var hrs = num(hEl.value);
    if (!(hrs > 0)) { hEl.focus(); return; }
    var tk = todayKey();
    var existing = S.health.sleep.filter(function (s) { return s.date === tk; })[0];
    if (existing) { existing.hours = hrs; existing.quality = q.value; }
    else S.health.sleep.push({ id: uid(), date: tk, hours: hrs, quality: q.value });
    hEl.value = "";
    save(); renderHealth(); toast(t("msg.added"));
  }

  function deleteById(id) {
    var pools = [S.todos, S.habits, S.ddays, S.money.expenses, S.money.subs,
      S.health.supps, S.health.meals, S.health.exercise, S.health.sleep];
    for (var i = 0; i < pools.length; i++) {
      var idx = pools[i].findIndex(function (x) { return x.id === id; });
      if (idx >= 0) { pools[i].splice(idx, 1); return true; }
    }
    return false;
  }

  function setWater(n) {
    var tk = todayKey();
    S.health.water[tk] = clamp(n, 0, 8);
    save(); renderHero(); renderHealth();
    if (n >= 8) toast(t("msg.waterFull"));
  }

  /* ───────────── 테마 · 언어 ───────────── */
  function setTheme(v) {
    S.settings.theme = v === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = S.settings.theme;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", S.settings.theme === "dark" ? "#090c12" : "#eef2f9");
    save(); renderSettings();
  }
  function setLang(v) {
    S.settings.lang = v === "en" ? "en" : "ko";
    save();
    rebuildStaticTexts();
    renderAll();
  }

  /* ───────────── 백업 ───────────── */
  function exportJson() {
    var payload = JSON.stringify(S, null, 2);
    try {
      var blob = new Blob([payload], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "haruon-backup-" + todayKey() + ".json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast(t("msg.exported"));
    } catch (e) {
      toast(t("msg.importFail"));
    }
  }

  function importJson(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var obj = JSON.parse(String(reader.result));
        if (!obj || typeof obj !== "object") throw new Error("bad");
        S = normalize(obj);
        save();
        document.documentElement.dataset.theme = S.settings.theme;
        renderAll();
        toast(t("msg.imported"));
      } catch (e) {
        toast(t("msg.importFail"));
      }
    };
    reader.onerror = function () { toast(t("msg.importFail")); };
    reader.readAsText(file);
  }

  /* ───────────── 알림 ───────────── */
  function notifyState() {
    var el = $("#notifyStatus");
    if (!el) return;
    var p = ("Notification" in window) ? Notification.permission : "none";
    var key = p === "granted" ? "notify.granted" : (p === "denied" ? "notify.denied" : (p === "default" ? "notify.default" : "notify.unsupported"));
    el.textContent = t(key);
    el.dataset.perm = p;
  }

  function notifyTest() {
    if (!("Notification" in window)) { toast(t("msg.notifyNo")); notifyState(); return; }
    var show = function () {
      try {
        new Notification(t("app.name"), {
          body: t("health.tips") + " · " + (H.TIPS[0][lang()] || H.TIPS[0].ko),
          icon: "assets/icons/icon-192.png"
        });
        toast(t("msg.notifyOn"));
      } catch (e) {
        toast(t("msg.notifyNo"));
      }
    };
    try {
      if (Notification.permission === "granted") { show(); notifyState(); return; }
      if (Notification.permission === "denied") { toast(t("msg.notifyDenied")); notifyState(); return; }
      toast(t("msg.notifyAsking"));
      var st = $("#notifyStatus");
      if (st) st.textContent = t("notify.asking");
      var ret = Notification.requestPermission();
      if (ret && typeof ret.then === "function") {
        ret.then(function (res) { notifyState(); if (res === "granted") show(); else toast(t("msg.notifyDenied")); })
          .catch(function () { notifyState(); toast(t("msg.notifyDenied")); });
      }
    } catch (e) {
      toast(t("msg.notifyNo"));
      notifyState();
    }
  }

  /* ───────────── 초기화 (두 번 누르기) ───────────── */
  function armReset(kind, btn) {
    if (UI.pendingReset === kind) {
      UI.pendingReset = null;
      clearTimeout(armReset.timer);
      btn.textContent = btn.dataset.orig || btn.textContent;
      doReset(kind);
      return;
    }
    UI.pendingReset = kind;
    btn.dataset.orig = t(kind === "sample" ? "settings.resetSample" : "settings.resetEmpty");
    btn.textContent = t("settings.confirm");
    clearTimeout(armReset.timer);
    armReset.timer = setTimeout(function () {
      if (UI.pendingReset === kind) {
        UI.pendingReset = null;
        btn.textContent = btn.dataset.orig;
      }
    }, 3200);
  }

  function doReset(kind) {
    var keep = { theme: S.settings.theme, lang: S.settings.lang };
    if (kind === "sample") {
      S = normalize(H.sample(function (n) { return addDays(todayKey(), n); }));
    } else {
      S = normalize(H.empty());
    }
    S.settings.theme = keep.theme;
    S.settings.lang = keep.lang;
    save();
    $("#memoInput").value = S.memo || "";
    ["#todoInput", "#habitInput", "#ddayInput", "#expenseInput", "#expenseAmount",
      "#subName", "#subAmount", "#suppInput", "#mealName", "#mealKcal", "#mealProtein",
      "#exType", "#exMin", "#sleepHours"].forEach(function (sel) {
      var el = $(sel);
      if (el) el.value = "";
    });
    resetDdayForm();
    hideAlarmModal();
    renderAll();
    setTab("today");
    checkAlarms();
    toast(t(kind === "sample" ? "msg.resetSample" : "msg.resetEmpty"));
  }

  /* ═════════════ 이벤트 ═════════════ */
  function bind() {
    $("#tabbar").addEventListener("click", function (e) {
      var b = e.target.closest(".tb");
      if (b) setTab(b.dataset.tab);
    });

    $("#themeBtn").addEventListener("click", function () {
      setTheme(S.settings.theme === "dark" ? "light" : "dark");
    });
    $("#langBtn").addEventListener("click", function () {
      setLang(S.settings.lang === "ko" ? "en" : "ko");
    });

    /* 오늘 */
    $("#todoForm").addEventListener("submit", function (e) { e.preventDefault(); addTodo(); });
    $("#todoFilter").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      UI.filter = b.dataset.filter;
      renderTodos();
    });
    $("#todoList").addEventListener("click", function (e) {
      var btn = e.target.closest("button");
      if (!btn) return;
      var id = btn.closest("li").dataset.id;
      var item = S.todos.filter(function (x) { return x.id === id; })[0];
      if (!item) return;
      if (btn.dataset.act === "toggle") {
        item.done = !item.done;
        item.doneAt = item.done ? todayKey() : null;
        save(); renderHero(); renderTodos(); renderMoney();
      } else if (btn.dataset.act === "del") {
        deleteById(id); save(); renderHero(); renderTodos(); renderMoney(); toast(t("msg.deleted"));
      }
    });

    var memoTimer = null;
    $("#memoInput").addEventListener("input", function () {
      S.memo = this.value;
      var badge = $("#memoState");
      badge.textContent = "…";
      clearTimeout(memoTimer);
      memoTimer = setTimeout(function () {
        save();
        badge.textContent = t("memo.saved");
      }, 380);
    });

    $("#habitForm").addEventListener("submit", function (e) { e.preventDefault(); addHabit(); });
    $("#habitList").addEventListener("click", function (e) {
      var btn = e.target.closest("button");
      if (!btn) return;
      var id = btn.closest("li").dataset.id;
      if (btn.dataset.act === "toggle") {
        var h = S.habits.filter(function (x) { return x.id === id; })[0];
        if (!h) return;
        var tk = todayKey();
        if (h.log[tk]) delete h.log[tk]; else h.log[tk] = 1;
        save(); renderHero(); renderHabits();
      } else if (btn.dataset.act === "del") {
        deleteById(id); save(); renderHero(); renderHabits(); toast(t("msg.deleted"));
      }
    });

    $("#ddayForm").addEventListener("submit", function (e) { e.preventDefault(); addDday(); });
    $("#ddayAlarmDays").addEventListener("change", syncAlarmCustomField);
    $("#ddayEditCancel").addEventListener("click", function () { resetDdayForm(); });
    $("#ddayList").addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-act]");
      if (!btn) return;
      var li = btn.closest("li");
      var id = li ? li.dataset.id : null;
      var d = S.ddays.filter(function (x) { return x.id === id; })[0];
      if (!d) return;
      if (btn.dataset.act === "del") {
        deleteById(id);
        if (UI.editingDday === id) resetDdayForm();
        save(); renderDdays(); checkAlarms(); toast(t("msg.deleted"));
      } else if (btn.dataset.act === "edit") {
        startEditDday(d);
      } else if (btn.dataset.act === "ics") {
        downloadIcs(d);
      }
    });
    $("#ddayList").addEventListener("change", function (e) {
      var cb = e.target.closest('input[data-act="done"]');
      if (!cb) return;
      var li = cb.closest("li");
      if (li) setDdayCompleted(li.dataset.id, cb.checked);
    });

    /* D-Day 알람 팝업 */
    $("#alarmList").addEventListener("click", function (e) {
      var btn = e.target.closest("button[data-act]");
      if (!btn) return;
      var id = btn.dataset.id;
      if (btn.dataset.act === "alarmDone") {
        completeDday(id);
      } else if (btn.dataset.act === "alarmIcs") {
        var d = S.ddays.filter(function (x) { return x.id === id; })[0];
        downloadIcs(d);
      }
    });
    $("#alarmSnoozeBtn").addEventListener("click", snoozeAlarms);
    $("#alarmBackdrop").addEventListener("click", function () { /* 실수로 닫히지 않게: 아래 버튼으로만 닫기 */ });
    function onAlarmSysToggle() {
      S.settings.alarmSysNotify = !!this.checked;
      save();
      syncAlarmSysUI();
    }
    $("#alarmSysToggle").addEventListener("change", onAlarmSysToggle);
    $("#setAlarmSys").addEventListener("change", onAlarmSysToggle);
    $("#alarmPermBtn").addEventListener("click", function () {
      if (!("Notification" in window)) { toast(t("msg.notifyNo")); syncAlarmSysUI(); return; }
      if (Notification.permission === "denied") { toast(t("msg.notifyDenied")); syncAlarmSysUI(); return; }
      try {
        var ret = Notification.requestPermission();
        if (ret && ret.then) ret.then(function () { syncAlarmSysUI(); notifyState(); checkAlarms(); });
        else setTimeout(function () { syncAlarmSysUI(); notifyState(); checkAlarms(); }, 300);
      } catch (e) { toast(t("msg.notifyNo")); }
    });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) checkAlarms(); });

    /* 가계 */
    $("#incomeInput").addEventListener("input", function () {
      S.money.income = digits(this.value);
      save(); renderHero(); renderMoney();
      if (document.activeElement === this) this.value = this.value; /* 커서 유지 */
    });
    $("#incomeInput").addEventListener("blur", function () {
      this.value = S.money.income ? fmtNum(S.money.income) : "";
    });
    $("#expenseForm").addEventListener("submit", function (e) { e.preventDefault(); addExpense(); });
    $("#expenseList").addEventListener("click", function (e) {
      var btn = e.target.closest(".del-btn");
      if (!btn) return;
      deleteById(btn.closest("li").dataset.id);
      save(); renderHero(); renderMoney(); toast(t("msg.deleted"));
    });
    $("#subForm").addEventListener("submit", function (e) { e.preventDefault(); addSub(); });
    $("#subList").addEventListener("click", function (e) {
      var btn = e.target.closest("button");
      if (!btn) return;
      var id = btn.closest("li").dataset.id;
      if (btn.dataset.act === "cand") {
        var s = S.money.subs.filter(function (x) { return x.id === id; })[0];
        if (!s) return;
        s.cand = !s.cand;
        save(); renderMoney();
      } else if (btn.dataset.act === "del") {
        deleteById(id); save(); renderHero(); renderMoney(); toast(t("msg.deleted"));
      }
    });

    /* 건강 */
    $("#waterCups").addEventListener("click", function (e) {
      var cup = e.target.closest(".cup");
      if (!cup) return;
      var i = Number(cup.dataset.i) + 1;
      var cur = num(S.health.water[todayKey()]);
      setWater(cur === i ? i - 1 : i);
      cup.classList.add("pulse");
      setTimeout(function () { cup.classList.remove("pulse"); }, 320);
    });
    $("#waterReset").addEventListener("click", function () {
      S.health.water[todayKey()] = 0;
      save(); renderHero(); renderHealth();
    });
    $("#suppForm").addEventListener("submit", function (e) { e.preventDefault(); addSupp(); });
    $("#suppList").addEventListener("click", function (e) {
      var btn = e.target.closest(".supp-chip");
      if (!btn) return;
      var id = btn.closest("li").dataset.id;
      var p = S.health.supps.filter(function (x) { return x.id === id; })[0];
      if (!p) return;
      var tk = todayKey();
      if (p.log[tk]) delete p.log[tk]; else p.log[tk] = 1;
      save(); renderHealth();
    });
    $("#mealSlots").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      UI.slot = b.dataset.slot;
      $$("#mealSlots button").forEach(function (x) { x.classList.toggle("on", x === b); });
    });
    $("#mealForm").addEventListener("submit", function (e) { e.preventDefault(); addMeal(); });
    $("#mealList").addEventListener("click", function (e) {
      var btn = e.target.closest(".del-btn");
      if (!btn) return;
      deleteById(btn.closest("li").dataset.id);
      save(); renderHealth(); toast(t("msg.deleted"));
    });
    $("#targetKcal").addEventListener("input", function () {
      S.health.targets.kcal = num(this.value) || 2000;
      save(); renderHealth();
    });
    $("#targetProtein").addEventListener("input", function () {
      S.health.targets.protein = num(this.value) || 90;
      save(); renderHealth();
    });
    $("#exForm").addEventListener("submit", function (e) { e.preventDefault(); addEx(); });
    $("#exList").addEventListener("click", function (e) {
      var btn = e.target.closest(".del-btn");
      if (!btn) return;
      deleteById(btn.closest("li").dataset.id);
      save(); renderHealth(); toast(t("msg.deleted"));
    });
    $("#sleepForm").addEventListener("submit", function (e) { e.preventDefault(); addSleep(); });
    $("#sleepList").addEventListener("click", function (e) {
      var btn = e.target.closest(".del-btn");
      if (!btn) return;
      deleteById(btn.closest("li").dataset.id);
      save(); renderHealth(); toast(t("msg.deleted"));
    });
    $("#tipNext").addEventListener("click", function () {
      UI.tip = (UI.tip + 1) % H.TIPS.length;
      renderHealth();
    });

    /* 설정 */
    $("#themeSeg").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (b) setTheme(b.dataset.themeVal);
    });
    $("#langSeg").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (b) setLang(b.dataset.langVal);
    });
    $("#exportBtn").addEventListener("click", exportJson);
    $("#importBtn").addEventListener("click", function () { $("#importFile").click(); });
    $("#importFile").addEventListener("change", function () {
      importJson(this.files && this.files[0]);
      this.value = "";
    });
    $("#notifyBtn").addEventListener("click", notifyTest);
    $("#resetSampleBtn").addEventListener("click", function () { armReset("sample", this); });
    $("#resetEmptyBtn").addEventListener("click", function () { armReset("empty", this); });
  }

  /* ═════════════ 초기 구성 ═════════════ */
  function buildStatic() {
    /* 물 8잔 */
    var cups = "";
    for (var i = 0; i < 8; i++) {
      cups += '<button class="cup" type="button" data-i="' + i + '" aria-pressed="false" aria-label="' + (i + 1) + '">' +
        '<span class="fill"></span>' +
        '<svg class="drp" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9">' +
        '<path d="M12 3.4c3.1 3.7 5.2 6.5 5.2 9.2a5.2 5.2 0 0 1-10.4 0c0-2.7 2.1-5.5 5.2-9.2z"/></svg>' +
        "</button>";
    }
    $("#waterCups").innerHTML = cups;

    /* 식사 시간대 */
    $("#mealSlots").innerHTML = H.SLOTS.map(function (s) {
      return '<button type="button" data-slot="' + s.id + '">' + s.emoji + " " + esc(t("slot." + s.id)) + "</button>";
    }).join("");

    /* 지출 카테고리 */
    $("#expenseCat").innerHTML = H.CATS.map(function (c) {
      return '<option value="' + c.id + '">' + c.emoji + " " + esc(t("cat." + c.id)) + "</option>";
    }).join("");

    /* 구독 주기 */
    $("#subCycle").innerHTML =
      '<option value="monthly">' + esc(t("money.subMonthly")) + "</option>" +
      '<option value="yearly">' + esc(t("money.subYearly")) + "</option>";

    /* 수면 컨디션 */
    $("#sleepQuality").innerHTML = ["good", "ok", "bad"].map(function (q) {
      return '<option value="' + q + '">' + esc(t("q." + q)) + "</option>";
    }).join("");
    $("#sleepQuality").value = "ok";

    /* 빠른 메모 */
    $("#memoInput").value = S.memo || "";

    /* 오늘 날짜 기본값 (D-Day) */
    $("#ddayDate").value = addDays(todayKey(), 7);

    /* 시간대에 맞는 식사 탭 */
    var hr = new Date().getHours();
    UI.slot = hr < 10 ? "breakfast" : (hr < 15 ? "lunch" : (hr < 21 ? "dinner" : "snack"));
    $$("#mealSlots button").forEach(function (b) { b.classList.toggle("on", b.dataset.slot === UI.slot); });

    /* 오늘의 팁 (날짜 기준) */
    var start = new Date(new Date().getFullYear(), 0, 0);
    var doy = Math.floor((new Date() - start) / 86400000);
    UI.tip = doy % H.TIPS.length;
  }

  function rebuildStaticTexts() {
    /* 언어가 바뀌면 옵션·슬롯 라벨도 다시 만들어야 합니다. */
    var cat = $("#expenseCat").value, cyc = $("#subCycle").value, q = $("#sleepQuality").value;
    $("#mealSlots").innerHTML = H.SLOTS.map(function (s) {
      return '<button type="button" data-slot="' + s.id + '">' + s.emoji + " " + esc(t("slot." + s.id)) + "</button>";
    }).join("");
    $("#expenseCat").innerHTML = H.CATS.map(function (c) {
      return '<option value="' + c.id + '">' + c.emoji + " " + esc(t("cat." + c.id)) + "</option>";
    }).join("");
    $("#subCycle").innerHTML =
      '<option value="monthly">' + esc(t("money.subMonthly")) + "</option>" +
      '<option value="yearly">' + esc(t("money.subYearly")) + "</option>";
    $("#sleepQuality").innerHTML = ["good", "ok", "bad"].map(function (qq) {
      return '<option value="' + qq + '">' + esc(t("q." + qq)) + "</option>";
    }).join("");
    if (cat) $("#expenseCat").value = cat;
    if (cyc) $("#subCycle").value = cyc;
    $("#sleepQuality").value = q || "ok";
  }

  function init() {
    load();
    document.documentElement.dataset.theme = S.settings.theme;
    buildStatic();
    bind();
    renderAll();
    setTab("today");
    resetDdayForm();
    checkAlarms();
    setInterval(checkAlarms, 60000);

    /* 서비스 워커 (오프라인) */
    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("sw.js").catch(function () { /* 오프라인 캐시는 부가 기능 */ });
      });
    }
  }

  /* 디버그/검증용 API */
  window.haruon = {
    getState: function () { return JSON.parse(JSON.stringify(S)); },
    setTab: setTab,
    setTheme: setTheme,
    setLang: function (v) { setLang(v); },
    addTodo: addTodo,
    addHabit: addHabit,
    addDday: addDday,
    addExpense: addExpense,
    addSub: addSub,
    addMeal: addMeal,
    addEx: addEx,
    addSleep: addSleep,
    setWater: setWater,
    moneyStats: moneyStats,
    healthStats: healthStats,
    streak: streak,
    reset: doReset,
    exportJson: exportJson,
    todayKey: todayKey,
    checkAlarms: checkAlarms,
    dueAlarms: function () { return dueAlarms().map(function (d) { return d.id; }); },
    buildIcs: buildIcs,
    version: "1.1.0"
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
