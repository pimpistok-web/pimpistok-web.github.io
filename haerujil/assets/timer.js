/* =========================================================
   해루질 올인원 — 숨참기 훈련 타이머 (CO2 / O2 / 기본)
   ========================================================= */
(function () {
  "use strict";

  var D = window.HJ_DATA;
  var HIST_KEY = "hj.timerSessions";
  var CIRC = 2 * Math.PI * 104;

  var mode = "co2";
  var plan = [];
  var cursor = 0;
  var phase = "idle";        // idle | prep | hold | rest | done
  var running = false;
  var endAt = 0;
  var remainMs = 0;
  var durMs = 0;
  var startAt = 0;
  var elapsedMs = 0;          // 지금까지 '실제로 달린' 시간 합(일시정지 제외)
  var activeSince = 0;        // 현재 달리기 구간이 시작된 시각
  var completed = 0;
  var bestHold = 0;
  var ticker = null;
  var wakeLock = null;

  function $(s, r) { return (r || document).querySelector(s); }

  function cfg() {
    return {
      hold: Math.max(5, Number($("#setHold").value) || 60),
      rest: Math.max(5, Number($("#setRest").value) || 120),
      rounds: Math.max(1, Math.min(20, Number($("#setRounds").value) || 8)),
      step: Math.max(0, Number($("#setStep").value) || 0),
      alert: $("#setAlert").value
    };
  }

  function buildPlan(c) {
    var ev = [];
    for (var i = 0; i < c.rounds; i++) {
      var hold = mode === "o2" ? c.hold + c.step * i : c.hold;
      var rest = mode === "co2" ? Math.max(5, c.rest - c.step * i) : c.rest;
      if (i === 0) ev.push({ phase: "prep", ms: 5000, round: 1 });
      ev.push({ phase: "hold", ms: hold * 1000, round: i + 1, hold: hold });
      if (i < c.rounds - 1) ev.push({ phase: "rest", ms: rest * 1000, round: i + 1, rest: rest });
    }
    return ev;
  }

  function fmt(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  }

  function fmtShort(sec) {
    var s = Math.round(sec);
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }

  /* ---------------- render ---------------- */
  function renderPlanTable() {
    var c = cfg();
    var body = $("#planBody");
    if (!body) return;
    var ev = buildPlan(c);
    var rows = [];
    var acc = 0;           /* 준비 구간(5초)을 포함한 경과 시간 — 타이머의 경과와 같은 기준 */
    var n = 0;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      acc += e.ms;
      if (e.phase !== "hold") continue;
      n++;
      var nextRest = ev[i + 1] && ev[i + 1].phase === "rest" ? fmtShort(ev[i + 1].ms / 1000) : "—";
      rows.push('<tr><td>' + n + "</td><td>" + fmtShort(e.ms / 1000) + "</td><td>" + nextRest +
        "</td><td>" + fmtShort(acc / 1000) + "</td></tr>");
    }
    body.innerHTML = rows.join("");
    /* 총합도 준비 구간을 포함해 마지막 ‘누적’ 값과 일치시킵니다 */
    $("#planTotal").textContent = "총 " + fmtShort(acc / 1000);
    $("#planHint").textContent = mode === "co2"
      ? "CO2 테이블 · 숨참기 고정, 휴식 감소"
      : mode === "o2"
        ? "O2 테이블 · 숨참기 증가, 휴식 고정"
        : "기본 · 한 번 길게 참기";
  }

  function setLabels() {
    var lh = $("#lblHold"), lr = $("#lblRest"), ls = $("#lblStep");
    if (!lh) return;
    if (mode === "co2") {
      lh.textContent = "숨참기 (초)";
      lr.textContent = "첫 휴식 (초)";
      ls.textContent = "라운드당 휴식 감소 (초)";
    } else if (mode === "o2") {
      lh.textContent = "첫 숨참기 (초)";
      lr.textContent = "휴식 (초)";
      ls.textContent = "라운드당 숨참기 증가 (초)";
    } else {
      lh.textContent = "숨참기 (초)";
      lr.textContent = "휴식 (초)";
      ls.textContent = "사용 안 함 (0)";
    }
  }

  function paint() {
    var ring = $("#ringProgress");
    var timeEl = $("#timerTime");
    var phaseEl = $("#timerPhase");
    var roundEl = $("#timerRound");

    var pct = phase === "idle" ? 1 : (durMs > 0 ? Math.max(0, Math.min(1, remainMs / durMs)) : 0);
    if (phase === "done") pct = 0;
    if (ring) ring.setAttribute("stroke-dashoffset", String(CIRC * (1 - pct)));

    var label = { idle: "준비", prep: "호흡 준비", hold: "숨참기", rest: "휴식", done: "완료" }[phase] || "준비";
    if (phaseEl) {
      phaseEl.textContent = label;
      phaseEl.className = "timer-phase " + (phase === "hold" ? "hold" : phase === "rest" ? "rest" : "prep");
    }

    if (timeEl) {
      if (phase === "idle") {
        var c0 = cfg();
        timeEl.textContent = fmt((mode === "o2" ? c0.hold : c0.hold) * 1000);
      } else if (phase === "done") {
        timeEl.textContent = "00:00";
      } else {
        timeEl.textContent = fmt(remainMs);
      }
    }

    var total = plan.filter(function (e) { return e.phase === "hold"; }).length || cfg().rounds;
    if (roundEl) {
      var rn = 1;
      if (plan[cursor]) rn = plan[cursor].round || 1;
      roundEl.textContent = phase === "idle" ? "1 / " + total + " 라운드"
        : phase === "done" ? total + " / " + total + " 라운드 완료"
        : rn + " / " + total + " 라운드";
    }

    $("#statElapsed").textContent = fmt(elapsedMs);
    $("#statRounds").textContent = String(completed);
    $("#statBest").textContent = bestHold ? bestHold + "초" : "-";

    var startBtn = $("#timerStart");
    if (startBtn) startBtn.textContent = running ? "일시정지" : (phase === "idle" ? "시작" : phase === "done" ? "다시" : "계속");
    var skipBtn = $("#timerSkip");
    if (skipBtn) skipBtn.disabled = !(running || phase === "prep" || phase === "hold" || phase === "rest");
  }

  /* ---------------- engine ---------------- */
  function alertFor(next, prev) {
    var c = cfg();
    if (c.alert === "none") return;
    if (next === "hold") { if (c.alert !== "vibe") HJ.beep(3); if (c.alert !== "sound" && navigator.vibrate) navigator.vibrate([120, 80, 120]); }
    else if (next === "rest") { if (c.alert !== "vibe") HJ.beep(1); if (c.alert !== "sound" && navigator.vibrate) navigator.vibrate(180); }
    else if (next === "done") { if (c.alert !== "vibe") HJ.beep(2); if (c.alert !== "sound" && navigator.vibrate) navigator.vibrate([200, 100, 200]); }
    void prev;
  }

  function beginEvent(i) {
    if (i >= plan.length) { finish(); return; }
    cursor = i;
    var e = plan[i];
    phase = e.phase;
    durMs = e.ms;
    remainMs = e.ms;
    endAt = Date.now() + e.ms;
    if (e.phase === "hold") alertFor("hold");
    if (e.phase === "rest") alertFor("rest");
    if (!startAt) startAt = Date.now();
    paint();
  }

  function tick() {
    if (!running) return;
    var now = Date.now();
    if (activeSince) { elapsedMs += now - activeSince; activeSince = now; }
    remainMs = Math.max(0, endAt - now);

    if (remainMs <= 0) {
      var cur = plan[cursor];
      if (cur && cur.phase === "hold") {
        completed++;
        bestHold = Math.max(bestHold, Math.round(cur.ms / 1000));
      }
      beginEvent(cursor + 1);
      if (phase === "done") return;
    }
    paint();
  }

  function start() {
    if (running) { pause(); return; }
    if (phase === "done" || phase === "idle" || !plan.length) {
      plan = buildPlan(cfg());
      cursor = 0;
      completed = 0;
      bestHold = 0;
      elapsedMs = 0;
      startAt = 0;
      activeSince = 0;
    }
    running = true;
    if (phase === "idle") beginEvent(0);
    else {
      /* 일시정지한 시간은 elapsedMs에 넣지 않고, 재개한 순간부터 다시 셉니다 */
      endAt = Date.now() + remainMs;
      if (!startAt) startAt = Date.now();
    }
    activeSince = Date.now();
    clearInterval(ticker);
    ticker = setInterval(tick, 120);
    requestWakeLock();
    paint();
  }

  function pause() {
    if (running && activeSince) {
      elapsedMs += Date.now() - activeSince;
      activeSince = 0;
    }
    running = false;
    clearInterval(ticker);
    remainMs = Math.max(0, endAt - Date.now());
    paint();
  }

  function reset() {
    running = false;
    clearInterval(ticker);
    phase = "idle";
    plan = [];
    cursor = 0;
    remainMs = 0;
    durMs = 0;
    elapsedMs = 0;
    startAt = 0;
    activeSince = 0;
    completed = 0;
    bestHold = 0;
    releaseWakeLock();
    plan = buildPlan(cfg());
    paint();
    renderPlanTable();
  }

  function skip() {
    if (!plan.length) return;
    if (plan[cursor] && plan[cursor].phase === "hold") { /* 건너뛴 라운드는 완료로 치지 않음 */ }
    beginEvent(cursor + 1);
    if (running) { clearInterval(ticker); ticker = setInterval(tick, 120); }
  }

  function finish() {
    phase = "done";
    running = false;
    clearInterval(ticker);
    remainMs = 0;
    durMs = 0;
    releaseWakeLock();
    alertFor("done");
    paint();
    saveSession();
  }

  function requestWakeLock() {
    try {
      if ("wakeLock" in navigator && !wakeLock) {
        navigator.wakeLock.request("screen").then(function (l) { wakeLock = l; }).catch(function () {});
      }
    } catch (e) { /* optional */ }
  }
  function releaseWakeLock() {
    try {
      if (wakeLock) { wakeLock.release(); wakeLock = null; }
    } catch (e) { /* optional */ }
  }

  /* ---------------- history ---------------- */
  function loadHistory() {
    try {
      var arr = JSON.parse(localStorage.getItem(HIST_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function saveSession() {
    if (!completed) return;
    var arr = loadHistory();
    var d = new Date();
    var utc = d.getTime() + d.getTimezoneOffset() * 60000;
    var k = new Date(utc + 9 * 3600000);
    arr.unshift({
      at: k.getFullYear() + "-" + String(k.getMonth() + 1).padStart(2, "0") + "-" + String(k.getDate()).padStart(2, "0") +
        " " + String(k.getHours()).padStart(2, "0") + ":" + String(k.getMinutes()).padStart(2, "0"),
      mode: mode,
      rounds: completed,
      best: bestHold,
      total: Math.round(elapsedMs / 1000)
    });
    try { localStorage.setItem(HIST_KEY, JSON.stringify(arr.slice(0, 40))); } catch (e) {}
    renderHistory();
    HJ.toast(completed + "라운드 완료 · 최장 " + bestHold + "초");
  }

  function renderHistory() {
    var box = $("#timerHistory");
    if (!box) return;
    var arr = loadHistory();
    if (!arr.length) {
      box.innerHTML = '<div class="status">아직 훈련 기록이 없습니다. 첫 세션을 시작해 보세요.</div>';
      return;
    }
    box.innerHTML = arr.slice(0, 8).map(function (s) {
      return '<div class="catch-item" style="grid-template-columns:1fr auto">' +
        '<div class="catch-main"><div class="catch-species" style="font-size:13.5px">' +
        (s.mode === "co2" ? "CO2" : s.mode === "o2" ? "O2" : "기본") + " · " + s.rounds + "라운드</div>" +
        '<div class="catch-meta"><span>' + HJ.esc(s.at) + "</span><span>총 " + fmtShort(s.total) + "</span></div></div>" +
        '<div class="catch-count">' + s.best + "초</div></div>";
    }).join("");
  }

  /* ---------------- init ---------------- */
  function setMode(m) {
    mode = m;
    Array.prototype.forEach.call(document.querySelectorAll("#timerMode button"), function (b) {
      b.classList.toggle("is-active", b.dataset.mode === m);
    });
    var presets = { co2: [60, 120, 8, 10], o2: [45, 90, 8, 5], free: [60, 60, 1, 0] };
    var p = presets[m];
    $("#setHold").value = p[0];
    $("#setRest").value = p[1];
    $("#setRounds").value = p[2];
    $("#setStep").value = p[3];
    $("#setRounds").disabled = m === "free";
    setLabels();
    reset();
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll("#timerMode button"), function (b) {
      b.onclick = function () { if (running) return; setMode(b.dataset.mode); };
    });

    ["setHold", "setRest", "setRounds", "setStep"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("change", function () { if (!running) { reset(); } });
    });

    $("#timerStart").onclick = start;
    $("#timerSkip").onclick = skip;
    $("#timerReset").onclick = function () { reset(); HJ.toast("초기화했습니다."); };

    $("#timerHistoryClear").onclick = function () {
      if (!confirm("훈련 기록을 모두 지울까요?")) return;
      try { localStorage.removeItem(HIST_KEY); } catch (e) {}
      renderHistory();
    };

    var safety = $("#timerSafety");
    if (safety) {
      safety.innerHTML = D.TIMER_SAFETY.map(function (t, i) {
        return '<div class="rule"><span class="r-num">' + (i + 1) + "</span><div><p style=\"font-size:12.5px\">" + HJ.esc(t) + "</p></div></div>";
      }).join("");
    }

    setLabels();
    plan = buildPlan(cfg());
    paint();
    renderPlanTable();
    renderHistory();
  }

  window.HJ_TIMER = { start: start, stop: reset };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
