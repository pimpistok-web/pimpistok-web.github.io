/* ============================================================
   스마트 가계부 · 차계부 올인원 — 메인 로직
   localStorage 100% 로컬 저장 · 모바일 우선 · 오프라인 PWA
   ============================================================ */
(function () {
  'use strict';

  var D = window.MoneyData;
  var U = D.U;
  var C = window.MoneyCharts;
  var STORE_KEY = 'moneyapp.v1';

  var state = null;
  var ui = {
    view: 'home',
    month: null,
    selectedDate: null,
    ledgerFilter: 'all',
    moodFilter: 'all',
    search: '',
    carTab: 'fuel',
    sheet: null,
    alertsShown: false
  };
  var lastUndo = null;
  var toastTimer = null;
  var toastFn = null;
  var confirmCb = null;
  var smsState = { items: [], raw: '', timer: null };

  /* ============================================================
     상태 저장 / 로드
     ============================================================ */
  function normalizePayments(list) {
    var defs = D.defaultPayments();
    if (!Array.isArray(list) || !list.length) return defs;
    var out = [];
    var seen = {};
    list.forEach(function (p) {
      if (!p || typeof p !== 'object' || !p.id || seen[p.id]) return;
      seen[p.id] = true;
      var kind = (D.PAYMENT_KINDS.some(function (k) { return k.id === p.kind; })) ? p.kind : 'credit';
      var sb = (p.startBalance === null || p.startBalance === undefined || p.startBalance === '') ? null : (Number(p.startBalance) || 0);
      out.push({
        id: String(p.id), name: String(p.name || D.payInfo(p.id).name || '결제수단'), short: String(p.short || p.name || '결제').slice(0, 4),
        kind: kind, icon: p.icon || D.paymentKindInfo(kind).icon,
        target: Math.max(0, Math.round(Number(p.target) || 0)), startBalance: sb
      });
    });
    // 기본 4종이 빠져 있으면 오래된 백업 호환을 위해 없는 것만 앞에 보충하지 않고, 최소 1개는 보장
    if (!out.length) return defs;
    return out;
  }
  function normalizeGoals(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (g) { return g && typeof g === 'object' && g.name; }).map(function (g) {
      return {
        id: g.id || ('goal-' + U.uid()), name: String(g.name), icon: g.icon || '🎯',
        target: Math.max(0, Math.round(Number(g.target) || 0)), saved: Math.max(0, Math.round(Number(g.saved) || 0)),
        deadline: g.deadline || '', memo: g.memo || ''
      };
    });
  }

  function normalizeState(obj) {
    var f = D.freshState();
    if (!obj || typeof obj !== 'object') return f;
    var s = f;
    s.demo = !!obj.demo;
    if (obj.settings && typeof obj.settings === 'object') {
      s.settings.theme = obj.settings.theme === 'dark' ? 'dark' : 'light';
      if (Array.isArray(obj.settings.alertDays)) {
        s.settings.alertDays = obj.settings.alertDays.map(Number).filter(function (n) { return n >= 0 && n <= 31; });
      }
      s.settings.payday = U.clampPayday(obj.settings.payday);
    }
    s.budgets = obj.budgets && typeof obj.budgets === 'object' ? obj.budgets : {};
    s.payments = normalizePayments(obj.payments);
    s.goals = normalizeGoals(obj.goals);
    s.transactions = Array.isArray(obj.transactions) ? obj.transactions : [];
    s.templates = Array.isArray(obj.templates) ? obj.templates : f.templates;
    s.recurring = Array.isArray(obj.recurring) ? obj.recurring : [];
    s.dismissedInstallments = Array.isArray(obj.dismissedInstallments) ? obj.dismissedInstallments : [];
    s.recurring.forEach(function (r) { if (!r.paid || typeof r.paid !== 'object') r.paid = {}; if (r.active == null) r.active = true; });
    if (obj.car && typeof obj.car === 'object') {
      s.car = Object.assign(s.car, obj.car);
      s.car.fuelLogs = Array.isArray(obj.car.fuelLogs) ? obj.car.fuelLogs : [];
      s.car.services = Array.isArray(obj.car.services) ? obj.car.services : [];
      s.car.consumables = Array.isArray(obj.car.consumables) && obj.car.consumables.length ? obj.car.consumables : f.car.consumables;
      s.car.dismissed = Array.isArray(obj.car.dismissed) ? obj.car.dismissed : [];
    }
    s.version = 2;
    return s;
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      return normalizeState(JSON.parse(raw));
    } catch (e) { return null; }
  }

  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
    catch (e) { showToast('저장 공간이 부족해 저장하지 못했어요'); }
  }

  function snapshot() {
    try { lastUndo = JSON.stringify(state); } catch (e) { lastUndo = null; }
  }
  function undoLast() {
    if (!lastUndo) return;
    try {
      state = normalizeState(JSON.parse(lastUndo));
      lastUndo = null;
      saveState(); applyTheme(state.settings.theme); renderAll();
      showToast('되돌렸어요');
    } catch (e) { showToast('되돌리지 못했어요'); }
  }

  function applyTheme(theme) {
    theme = theme === 'dark' ? 'dark' : 'light';
    if (state && state.settings) state.settings.theme = theme;
    document.documentElement.dataset.theme = theme;
    var meta = document.getElementById('metaTheme');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#101418' : '#F2F4F6');
  }

  /* ============================================================
     날짜 · 포맷 헬퍼 (정산 주기 = 월급일 기준)
     ============================================================ */
  function todayStr() { return U.todayYmd(); }
  function paydayVal() { return U.clampPayday(state && state.settings ? state.settings.payday : 1); }
  function periodRangeOf(key) { return U.periodRange(key, paydayVal()); }
  function curMonthKey() { return U.periodKeyOf(todayStr(), paydayVal()); }
  function periodSub(key) { var r = periodRangeOf(key); return U.dateShort(r.start) + '~' + U.dateShort(r.end); }
  function periodTitle(key) { return U.monthLabel(key) + (paydayVal() > 1 ? ' 정산' : ''); }
  function nowHM() { var d = new Date(); return U.pad(d.getHours()) + ':' + U.pad(d.getMinutes()); }
  function monthTx(key) {
    var r = periodRangeOf(key);
    return state.transactions.filter(function (t) { return t.date >= r.start && t.date <= r.end; });
  }
  function sortTxDesc(a, b) { return a.date === b.date ? String(b.time || '').localeCompare(String(a.time || '')) : b.date.localeCompare(a.date); }
  function sortTxAsc(a, b) { return a.date === b.date ? String(a.time || '').localeCompare(String(b.time || '')) : a.date.localeCompare(b.date); }

  /* 결제수단 · 고정비 · 만족도 헬퍼 */
  function payList() { return (state && Array.isArray(state.payments) && state.payments.length) ? state.payments : D.defaultPayments(); }
  function payInfoOf(id) {
    var list = payList();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return D.payInfo(id);
  }
  function suggestFixed(cat) { return D.FIXED_CATS.indexOf(cat) >= 0; }
  function autoFixedTx(tx) { return tx.source === 'recurring' || !!tx.installment || suggestFixed(tx.category); }
  function isFixedTx(tx) { return tx.fixed === true || (tx.fixed !== false && autoFixedTx(tx)); }
  function moodInfo(id) { return D.moodInfo ? D.moodInfo(id) : null; }

  function monthTotals(key) {
    var list = monthTx(key);
    var income = 0, expense = 0, transfer = 0;
    list.forEach(function (t) {
      var amt = Number(t.amount) || 0;
      if (t.type === 'income') income += amt;
      else if (t.type === 'expense') expense += amt;
      else if (t.type === 'transfer') transfer += amt;
    });
    return { list: list, income: income, expense: expense, transfer: transfer, balance: income - expense };
  }

  function relMonthLabel(key) {
    var cur = curMonthKey();
    if (key === cur) return '이번 달';
    if (key === U.monthAdd(cur, -1)) return '지난 달';
    if (key === U.monthAdd(cur, 1)) return '다음 달';
    return '';
  }
  function pctClass(pct) { return pct >= 100 ? 'over' : pct >= 80 ? 'warn' : 'ok'; }

  /* ============================================================
     계산: 예산 · 예측 · 알림 · 차계부
     ============================================================ */
  function budgetStats(key) {
    var list = monthTx(key).filter(function (t) { return t.type === 'expense'; });
    var spentByCat = {};
    list.forEach(function (t) { spentByCat[t.category] = (spentByCat[t.category] || 0) + (Number(t.amount) || 0); });
    var rows = [];
    var totalBudget = 0, totalSpent = 0;
    D.CATEGORIES.expense.forEach(function (c) {
      var b = Number(state.budgets[c.name]) || 0;
      var s = spentByCat[c.name] || 0;
      totalBudget += b;
      totalSpent += s;
      if (b > 0 || s > 0) {
        var pct = b > 0 ? (s / b) * 100 : 0;
        var st = b > 0 ? pctClass(pct) : 'none';
        rows.push({ cat: c, budget: b, spent: s, pct: pct, state: st, remain: b - s });
      }
    });
    var order = { over: 0, warn: 1, none: 2, ok: 3 };
    rows.sort(function (a, b) { return (order[a.state] - order[b.state]) || (b.pct - a.pct) || (b.spent - a.spent); });
    var totalPct = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;
    return { rows: rows, totalBudget: totalBudget, totalSpent: totalSpent, totalPct: totalPct, state: totalBudget > 0 ? pctClass(totalPct) : 'none' };
  }

  function forecastStats(key) {
    var range = periodRangeOf(key);
    var dim = U.diffDays(range.end, range.start) + 1;
    var tot = monthTotals(key);
    var fixed = 0, variable = 0;
    tot.list.forEach(function (t) {
      if (t.type !== 'expense') return;
      var amt = Number(t.amount) || 0;
      if (isFixedTx(t)) fixed += amt; else variable += amt;
    });
    var today = todayStr();
    var curKey = curMonthKey();
    var isCurrent = key === curKey;
    var isFuture = today < range.start;
    var elapsed;
    if (isFuture) elapsed = 0;
    else if (today > range.end) elapsed = dim;
    else elapsed = Math.min(dim, U.diffDays(today, range.start) + 1);
    var dailyAvg = elapsed > 0 ? variable / elapsed : 0;
    var projected = isFuture ? 0 : Math.round(tot.expense + dailyAvg * (dim - elapsed));
    return {
      key: key, elapsed: elapsed, dim: dim, dailyAvg: dailyAvg, projected: projected,
      expectedBalance: tot.income - projected, isFuture: isFuture, isCurrent: isCurrent,
      fixed: fixed, variable: variable, remainingDays: Math.max(0, dim - elapsed),
      income: tot.income, expense: tot.expense, range: range
    };
  }

  /* ---------- 무지출 챌린지 (정산 기간의 지출 없는 날) ---------- */
  function noSpendStats(key) {
    var range = periodRangeOf(key);
    var today = todayStr();
    var spanEnd = range.end < today ? range.end : today;
    var res = { noSpendDays: 0, totalDays: 0, currentStreak: 0, bestStreak: 0, range: range, isCurrent: key === curMonthKey() };
    if (spanEnd < range.start) return res;
    var dim = U.diffDays(spanEnd, range.start) + 1;
    var spendSet = {};
    state.transactions.forEach(function (t) {
      if (t.type === 'expense' && t.date >= range.start && t.date <= range.end && (Number(t.amount) || 0) > 0) spendSet[t.date] = true;
    });
    var streak = 0;
    for (var i = 0; i < dim; i++) {
      var ds = U.addDays(range.start, i);
      res.totalDays++;
      if (!spendSet[ds]) { res.noSpendDays++; streak++; if (streak > res.bestStreak) res.bestStreak = streak; }
      else streak = 0;
    }
    for (var j = 0; j < dim; j++) {
      var d2 = U.addDays(spanEnd, -j);
      if (!spendSet[d2]) res.currentStreak++; else break;
    }
    return res;
  }

  /* ---------- 고정비 vs 변동비 ---------- */
  function fixedStats(key) {
    var tot = monthTotals(key);
    var prevTot = monthTotals(U.monthAdd(key, -1));
    var fixed = 0, variable = 0, byCat = {};
    tot.list.forEach(function (t) {
      if (t.type !== 'expense') return;
      var amt = Number(t.amount) || 0;
      if (isFixedTx(t)) { fixed += amt; byCat[t.category] = (byCat[t.category] || 0) + amt; }
      else variable += amt;
    });
    var prevFixed = 0, prevVariable = 0;
    prevTot.list.forEach(function (t) {
      if (t.type !== 'expense') return;
      var amt = Number(t.amount) || 0;
      if (isFixedTx(t)) prevFixed += amt; else prevVariable += amt;
    });
    var total = fixed + variable;
    var items = Object.keys(byCat).map(function (name) {
      var ci = D.catInfo('expense', name);
      return { name: name, amount: byCat[name], icon: ci.icon, color: ci.color };
    }).sort(function (a, b) { return b.amount - a.amount; });
    return {
      fixed: fixed, variable: variable, total: total, ratio: total > 0 ? (fixed / total) * 100 : 0,
      items: items, prevFixed: prevFixed, prevVariable: prevVariable,
      countFixed: tot.list.filter(function (t) { return t.type === 'expense' && isFixedTx(t); }).length,
      countVariable: tot.list.filter(function (t) { return t.type === 'expense' && !isFixedTx(t); }).length
    };
  }

  /* ---------- 소비 만족도(충동소비) 분석 ---------- */
  function moodStats(key) {
    var tot = monthTotals(key);
    var res = {
      good: { count: 0, amount: 0 }, neutral: { count: 0, amount: 0 }, regret: { count: 0, amount: 0 },
      untagged: { count: 0, amount: 0 }, taggedAmount: 0, totalExpense: 0, regretByCat: [], regretRatio: 0
    };
    var byCat = {};
    tot.list.forEach(function (t) {
      if (t.type !== 'expense') return;
      var amt = Number(t.amount) || 0;
      res.totalExpense += amt;
      var m = t.mood === 'good' || t.mood === 'neutral' || t.mood === 'regret' ? t.mood : null;
      if (!m) { res.untagged.count++; res.untagged.amount += amt; return; }
      res[m].count++; res[m].amount += amt; res.taggedAmount += amt;
      if (m === 'regret') byCat[t.category] = (byCat[t.category] || 0) + amt;
    });
    res.regretByCat = Object.keys(byCat).map(function (n) {
      var ci = D.catInfo('expense', n);
      return { name: n, amount: byCat[n], icon: ci.icon };
    }).sort(function (a, b) { return b.amount - a.amount; });
    res.regretRatio = res.totalExpense > 0 ? (res.regret.amount / res.totalExpense) * 100 : 0;
    return res;
  }

  /* ---------- 결제수단별 실적 · 잔액 ---------- */
  function balanceOf(p) {
    if (!p || p.startBalance === null || p.startBalance === undefined || p.startBalance === '') return null;
    var net = 0;
    state.transactions.forEach(function (t) {
      if (t.payment !== p.id) return;
      if (t.type === 'income') net += Number(t.amount) || 0;
      else if (t.type === 'expense') net -= Number(t.amount) || 0;
    });
    return (Number(p.startBalance) || 0) + net;
  }
  function paymentStats(key) {
    var tot = monthTotals(key);
    var prevTot = monthTotals(U.monthAdd(key, -1));
    var rows = payList().map(function (p) {
      var spent = 0, cnt = 0, prevSpent = 0;
      tot.list.forEach(function (t) { if (t.type === 'expense' && t.payment === p.id) { spent += Number(t.amount) || 0; cnt++; } });
      prevTot.list.forEach(function (t) { if (t.type === 'expense' && t.payment === p.id) prevSpent += Number(t.amount) || 0; });
      var target = Number(p.target) || 0;
      var pct = target > 0 ? (spent / target) * 100 : null;
      var st = pct === null ? 'none' : pct >= 100 ? 'done' : pct >= 80 ? 'close' : 'low';
      return {
        p: p, spent: spent, count: cnt, prevSpent: prevSpent, target: target, pct: pct, state: st,
        balance: balanceOf(p), share: tot.expense > 0 ? (spent / tot.expense) * 100 : 0
      };
    }).filter(function (r) { return r.spent > 0 || r.target > 0 || r.balance !== null; });
    rows.sort(function (a, b) { return b.spent - a.spent; });
    var totalSpent = rows.reduce(function (a, r) { return a + r.spent; }, 0);
    return { rows: rows, totalSpent: totalSpent, totalExpense: tot.expense };
  }

  /* ---------- 연간 대시보드 ---------- */
  function yearStats(year) {
    var months = [];
    for (var mm = 1; mm <= 12; mm++) {
      var key = year + '-' + U.pad(mm);
      var t = monthTotals(key);
      months.push({ key: key, month: mm, label: mm + '월', income: t.income, expense: t.expense, balance: t.balance });
    }
    var income = 0, expense = 0;
    months.forEach(function (x) { income += x.income; expense += x.expense; });
    var active = months.filter(function (x) { return x.income > 0 || x.expense > 0; });
    var sorted = active.slice().sort(function (a, b) { return b.expense - a.expense; });
    return {
      year: year, months: months, income: income, expense: expense, net: income - expense,
      monthsWithData: active.length, savingRate: income > 0 ? ((income - expense) / income) * 100 : null,
      avgExpense: active.length ? expense / active.length : 0,
      topMonth: sorted[0] || null, lowMonth: sorted[sorted.length - 1] || null
    };
  }

  function recurringDue(r, today) {
    var t = U.parseYmd(today); var y = t.getFullYear(), m = t.getMonth();
    var done = r.paid || {};
    if (r.cycle === 'yearly') {
      var mon = (Number(r.month) || 1) - 1, day = Number(r.day) || 1;
      for (var yy = y; yy <= y + 1; yy++) {
        var dd = U.ymd(U.safeDate(yy, mon, day)); var ky = String(yy);
        if (done[ky]) continue;
        var dl = U.diffDays(dd, today);
        if (dl >= -31) return { due: dd, period: ky, overdue: dl < 0 };
      }
      return null;
    }
    function dueIn(yy, mm) { return U.ymd(U.safeDate(yy, mm, Number(r.day) || 1)); }
    var thisKey = U.ym(y, m), dThis = dueIn(y, m);
    function nextMonth() {
      var nd = new Date(y, m + 1, 1);
      var ky2 = U.ym(nd.getFullYear(), nd.getMonth());
      if (done[ky2]) return null;
      return { due: dueIn(nd.getFullYear(), nd.getMonth()), period: ky2, overdue: false };
    }
    if (U.diffDays(dThis, today) >= 0) {
      if (!done[thisKey]) return { due: dThis, period: thisKey, overdue: false };
      return nextMonth();
    }
    if (!done[thisKey]) return { due: dThis, period: thisKey, overdue: true };
    return nextMonth();
  }

  function getAlerts() {
    var today = todayStr();
    var days = (state.settings.alertDays || []).slice();
    var maxD = days.length ? Math.max.apply(null, days.concat([0])) : 0;
    var alerts = [];
    state.recurring.forEach(function (r) {
      if (!r.active) return;
      var info = recurringDue(r, today);
      if (!info) return;
      var dl = U.diffDays(info.due, today);
      if (dl > maxD) return;
      if (dl < 0 && (!info.overdue || dl < -31)) return;
      alerts.push({
        kind: 'recurring', id: r.id, name: r.name, amount: Number(r.amount) || 0, icon: recIcon(r),
        due: info.due, period: info.period, dday: dl, overdue: dl < 0,
        cycle: r.cycle, memo: r.memo || '', category: r.category, payment: r.payment
      });
    });
    state.transactions.forEach(function (tx) {
      if (!tx.installment || tx.type !== 'expense') return;
      if (state.dismissedInstallments.indexOf(tx.id) >= 0) return;
      var dl = U.diffDays(tx.date, today);
      if (dl < 0 || dl > maxD) return;
      alerts.push({
        kind: 'installment', id: tx.id, name: (tx.memo || tx.category || '할부') + ' ' + tx.installment.index + '/' + tx.installment.months + '회차',
        amount: Number(tx.amount) || 0, icon: '💳', due: tx.date, dday: dl, overdue: false,
        memo: tx.installment.months + '개월 할부 · 자동 기록된 지출이에요'
      });
    });
    var ins = state.car.insuranceEnd;
    if (ins) {
      var key = 'insurance-' + ins;
      var dl2 = U.diffDays(ins, today);
      if (state.car.dismissed.indexOf(key) < 0 && dl2 >= -31 && dl2 <= maxD) {
        alerts.push({
          kind: 'insurance', id: key, name: '자동차보험 만기', amount: 0, icon: '🛡️', due: ins, dday: dl2, overdue: dl2 < 0,
          memo: (state.car.insuranceCompany ? state.car.insuranceCompany + ' · ' : '') + '보험 만기 갱신을 확인하세요'
        });
      }
    }
    alerts.sort(function (a, b) { return a.dday - b.dday; });
    return alerts;
  }

  /* ---------- 차계부 계산 ---------- */
  function cmpFuel(a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return (Number(a.odometer) || 0) - (Number(b.odometer) || 0);
  }
  function fuelStats() {
    var logs = state.car.fuelLogs.slice().sort(cmpFuel);
    return logs.map(function (l, i) {
      var prev = i > 0 ? logs[i - 1] : null;
      var deltaKm = prev && l.odometer > prev.odometer ? l.odometer - prev.odometer : 0;
      var kmPerL = (deltaKm > 0 && l.liters > 0) ? deltaKm / l.liters : null;
      var costPerKm = (deltaKm > 0 && l.amount > 0) ? l.amount / deltaKm : null;
      return Object.assign({}, l, { deltaKm: deltaKm, kmPerL: kmPerL, costPerKm: costPerKm, prevOdo: prev ? prev.odometer : null });
    });
  }
  function effUnit() { return state.car.fuelType === 'electric' ? 'km/kWh' : 'km/L'; }
  function carMonthStats(key) {
    var logs = fuelStats();
    var rng = periodRangeOf(key);
    var fuelCost = 0, dist = 0, num = 0, den = 0, count = 0;
    logs.forEach(function (l) {
      if (l.date < rng.start || l.date > rng.end) return;
      count++;
      fuelCost += l.amount;
      if (l.deltaKm > 0) {
        dist += l.deltaKm;
        if (l.liters > 0) { num += l.deltaKm; den += l.liters; }
      }
    });
    var avgEff = den > 0 ? num / den : null;
    var costPerKm = (dist > 0 && fuelCost > 0) ? fuelCost / dist : null;
    return { fuelCost: fuelCost, dist: dist, avgEff: avgEff, costPerKm: costPerKm, count: count };
  }
  function overallEff() {
    var logs = fuelStats(); var num = 0, den = 0;
    logs.forEach(function (l) { if (l.kmPerL && l.liters > 0) { num += l.deltaKm; den += l.liters; } });
    return den > 0 ? num / den : null;
  }
  function prevFuelBefore(date, odo) {
    var logs = state.car.fuelLogs.slice().sort(cmpFuel);
    var best = null;
    logs.forEach(function (l) {
      if (l.date < date || (l.date === date && odo > (Number(l.odometer) || 0))) {
        if (!best || l.date > best.date || (l.date === best.date && l.odometer > best.odometer)) best = l;
      }
    });
    if (!best && logs.length) {
      // 같은 날짜/주행거리면 가장 최근 기록을 직전 기록으로 간주
      var beforeOrSame = logs.filter(function (l) { return l.date < date; });
      best = beforeOrSame.length ? beforeOrSame[beforeOrSame.length - 1] : logs[logs.length - 1];
    }
    return best;
  }
  function consumableStats(c) {
    var odo = Number(state.car.odometer) || 0;
    var today = todayStr();
    var hasKm = Number(c.intervalKm) > 0 && c.lastKm !== null && c.lastKm !== '' && c.lastKm !== undefined && odo > 0;
    var hasTime = Number(c.intervalMonths) > 0 && !!c.lastDate;
    var kmLeft = hasKm ? (Number(c.lastKm) + Number(c.intervalKm)) - odo : null;
    var kmPct = hasKm ? Math.max(0, Math.min(100, (kmLeft / Number(c.intervalKm)) * 100)) : null;
    var endDate = hasTime ? U.addMonths(c.lastDate, Number(c.intervalMonths)) : null;
    var daysLeft = endDate ? U.diffDays(endDate, today) : null;
    var totalDays = hasTime ? Math.max(1, U.diffDays(endDate, c.lastDate)) : null;
    var timePct = hasTime ? Math.max(0, Math.min(100, (daysLeft / totalDays) * 100)) : null;
    var vals = [];
    if (kmPct !== null) vals.push(kmPct);
    if (timePct !== null) vals.push(timePct);
    var pct = vals.length ? Math.min.apply(null, vals) : null;
    var status = 'none';
    if (pct !== null) { status = pct <= 0 ? 'over' : pct <= 15 ? 'soon' : 'ok'; }
    return {
      kmLeft: kmLeft, kmPct: kmPct, daysLeft: daysLeft, timePct: timePct, pct: pct,
      status: status, endDate: endDate, hasKm: hasKm, hasTime: hasTime
    };
  }
  function sortedConsumables() {
    var list = state.car.consumables.map(function (c) { return { c: c, s: consumableStats(c) }; });
    var order = { over: 0, soon: 1, ok: 2, none: 3 };
    list.sort(function (a, b) { return (order[a.s.status] - order[b.s.status]) || ((a.s.pct == null ? 999 : a.s.pct) - (b.s.pct == null ? 999 : b.s.pct)); });
    return list;
  }

  /* ============================================================
     HTML 조각
     ============================================================ */
  function esc(s) { return U.esc(s); }
  function recIcon(r) {
    if (r.type === 'subscription') return '📺';
    if (r.type === 'tax') return '🧾';
    if (r.type === 'insurance') return '🛡️';
    return D.catInfo('expense', r.category).icon;
  }
  function cycleText(r) {
    if (r.cycle === 'yearly') return '매년 ' + (Number(r.month) || 1) + '월 ' + (Number(r.day) || 1) + '일';
    return '매월 ' + (Number(r.day) || 1) + '일';
  }
  function ddayBadge(dl) {
    var cls = dl <= 0 ? 'd0' : dl <= 3 ? 'd3' : 'd7';
    var txt = dl === 0 ? 'D-DAY' : dl > 0 ? 'D-' + dl : 'D+' + (-dl) + ' 지남';
    return '<span class="dday ' + cls + '">' + txt + '</span>';
  }
  function ddayBadgeClass(dday) { return dday === 0 ? 'd0' : dday <= 3 ? 'd3' : 'd7'; }

  function txIcon(tx) {
    if (tx.source === 'car') {
      var icons = { fuel: '⛽', maintenance: '🔧', wash: '🧽', toll: '🛣️', parking: '🅿️', tax: '🧾', insurance: '🛡️' };
      return icons[tx.carKind] || '🚗';
    }
    return D.catInfo(tx.type, tx.category).icon;
  }
  function txBadges(tx) {
    var b = '';
    if (tx.source === 'car') b += '<span class="badge car">🚗 연동</span>';
    if (tx.source === 'recurring') b += '<span class="badge rec">🔁 고정</span>';
    else if (tx.type === 'expense' && !tx.installment && isFixedTx(tx)) b += '<span class="badge fixed">📌 고정비</span>';
    if (tx.installment) b += '<span class="badge violet">💳 할부</span>';
    if (tx.mood === 'good') b += '<span class="badge mood-good">😊 만족</span>';
    else if (tx.mood === 'regret') b += '<span class="badge mood-regret">😣 후회</span>';
    else if (tx.mood === 'neutral') b += '<span class="badge mood-neutral">😐</span>';
    return b;
  }
  function txSub(tx, withDate) {
    var parts = [];
    if (withDate) parts.push(U.dateShort(tx.date));
    parts.push(tx.category);
    if (tx.type === 'expense' && tx.payment) parts.push(tx.payLabel || payInfoOf(tx.payment).name);
    if (tx.installment) parts.push(tx.installment.months + '개월 할부 ' + tx.installment.index + '/' + tx.installment.months);
    if (tx.time && !withDate) parts.push(tx.time);
    return parts.join(' · ');
  }
  function txRowHTML(tx, opts) {
    opts = opts || {};
    var cls = tx.type === 'income' ? 'inc' : tx.type === 'transfer' ? 'trf' : 'exp';
    var sign = tx.type === 'income' ? '+' : tx.type === 'expense' ? '−' : '';
    var acts = opts.actions
      ? '<div class="tx-acts"><button type="button" class="mini-btn" data-action="edit-tx" data-id="' + tx.id + '" aria-label="수정">✏️</button><button type="button" class="mini-btn" data-action="del-tx" data-id="' + tx.id + '" aria-label="삭제">🗑️</button></div>'
      : '';
    return '<div class="tx" data-tx-id="' + tx.id + '">' +
      '<div class="tx-ico">' + txIcon(tx) + '</div>' +
      '<div class="tx-main"><div class="tx-title"><span class="tx-text">' + esc(tx.memo || tx.category) + '</span>' + txBadges(tx) + '</div>' +
      '<div class="tx-sub">' + esc(txSub(tx, opts.withDate)) + '</div></div>' +
      '<div class="tx-amt ' + cls + '">' + sign + U.won(tx.amount) + '</div>' + acts + '</div>';
  }
  function emptyState(icon, text, btn) {
    return '<div class="empty"><span class="em-ico">' + icon + '</span>' + text + (btn ? '<br>' + btn : '') + '</div>';
  }
  function monthBarHTML(id, sub) {
    var el = document.getElementById(id);
    if (!el) return;
    el.innerHTML =
      '<div class="month-nav">' +
        '<button class="month-arrow" type="button" data-action="month-prev" aria-label="이전 달">‹</button>' +
        '<div class="month-core">' +
          '<div class="month-title">' + periodTitle(ui.month) + '</div>' +
          '<div class="month-sub">' + esc(sub || '') + '</div>' +
        '</div>' +
        '<button class="month-arrow" type="button" data-action="month-next" aria-label="다음 달">›</button>' +
        '<button class="month-today" type="button" data-action="month-today">오늘</button>' +
      '</div>';
  }
  function templateChipsHTML() {
    if (!state.templates.length) return '<span class="month-sub">자주 쓰는 내역을 빠른 입력에서 ⭐ 저장해 보세요</span>';
    return state.templates.map(function (t) {
      var ci = D.catInfo(t.type, t.category);
      return '<button type="button" class="tpl-chip" data-action="apply-template" data-id="' + t.id + '">' + ci.icon + ' ' + esc(t.name) + ' <b>' + U.fmt(t.amount) + '</b></button>';
    }).join('');
  }

  /* ============================================================
     렌더 — 상단바 / 홈
     ============================================================ */
  function renderToday() {
    var d = new Date();
    var wd = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    var el = document.getElementById('todayLabel');
    if (el) el.textContent = d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + wd + '요일';
  }

  function renderHome() {
    var key = ui.month;
    var tot = monthTotals(key);
    var bud = budgetStats(key);
    var fc = forecastStats(key);
    var banner = document.getElementById('demoBanner');
    if (state.demo) {
      banner.classList.remove('hidden');
      banner.innerHTML = '<span class="demo-dot"></span><span>예시 데이터 사용 중</span>' +
        '<button type="button" class="demo-reset" data-action="reset-blank">초기화</button>';
    } else {
      banner.classList.add('hidden');
      banner.innerHTML = '';
    }
    monthBarHTML('homeMonthBar', (paydayVal() > 1 ? periodSub(key) + ' · ' : '') + relMonthLabel(key));

    /* --- 히어로: Toss 스타일 잔액/지출 카드 --- */
    var pillText, pillCls = '', barCls = '', subText, remain = 0;
    if (bud.totalBudget > 0) {
      var pct = bud.totalPct;
      pillText = '예산 ' + Math.round(pct) + '%';
      if (pct >= 100) { pillCls = 'over'; barCls = 'over'; }
      else if (pct >= 80) { pillCls = 'warn'; barCls = 'warn'; }
      remain = bud.totalBudget - bud.totalSpent;
      subText = '총 예산 ' + U.won(bud.totalBudget) + ' · ' + (remain >= 0 ? '남은 예산 ' + U.won(remain) : '예산 초과 ' + U.won(-remain));
    } else {
      pillText = '예산 미설정';
      subText = '카테고리 예산을 설정하면 사용률과 경고를 보여드려요';
    }
    var barW = bud.totalBudget > 0 ? Math.min(100, bud.totalPct) : 0;
    var heroLabel = U.monthLabel(key) + (paydayVal() > 1 ? ' 정산 (' + periodSub(key) + ')' : '') + ' · 총 지출';
    document.getElementById('homeHero').innerHTML =
      '<div class="hero">' +
        '<div class="hero-label">' + heroLabel + '</div>' +
        '<div class="hero-amt-row"><div class="hero-amount">' + U.fmt(tot.expense) + '<span>원</span></div>' +
          '<div class="hero-pill ' + pillCls + '">' + pillText + '</div></div>' +
        (bud.totalBudget > 0 ? '<div class="hero-bar ' + barCls + '"><i style="width:' + barW.toFixed(1) + '%"></i></div>' : '') +
        '<div class="hero-sub">' + esc(subText) + '</div>' +
        '<div class="hero-stats">' +
          '<div><span>수입</span><b class="in">+' + U.fmt(tot.income) + '원</b></div>' +
          '<div><span>예산 남은 금액</span><b>' + (bud.totalBudget > 0 ? (remain >= 0 ? U.fmt(remain) + '원' : '−' + U.fmt(-remain) + '원') : '미설정') + '</b></div>' +
        '</div>' +
        '<div class="hero-mini">' +
          '<div><span>월말 예상 잔액</span><b>' + (fc.expectedBalance >= 0 ? '+' : '−') + U.fmt(Math.abs(fc.expectedBalance)) + '원</b></div>' +
          '<div><span>일평균 변동지출</span><b>' + U.fmt(Math.round(fc.dailyAvg)) + '원</b></div>' +
        '</div>' +
      '</div>';
    renderHomeBadges(key);

    /* --- 목표 저축 --- */
    renderGoals();

    /* --- 템플릿 --- */
    var tplEl = document.getElementById('homeTemplates');
    tplEl.innerHTML = state.templates.length ? '<div class="tpl-row">' + templateChipsHTML() + '</div>' : '';

    /* --- 곧 나가는 돈 --- */
    var alerts = getAlerts();
    var alertCard = '<div class="card"><div class="card-head"><div class="card-title">곧 나가는 돈' +
      (alerts.length ? ' <span class="badge due">' + alerts.length + '건</span>' : '') + '</div>' +
      (alerts.length ? '<button type="button" class="btn btn-soft btn-xs" data-action="open-alerts">모두 보기</button>' : '') + '</div>';
    if (alerts.length) {
      alertCard += alerts.slice(0, 3).map(function (a) {
        return '<div class="alert-item">' +
          '<div class="a-ico">' + a.icon + '</div>' +
          '<div class="a-main"><div class="a-name">' + esc(a.name) + '</div><div class="a-sub">' + esc(U.dateKo(a.due)) + (a.kind === 'recurring' ? ' · ' + cycleText({ cycle: a.cycle, month: U.parseYmd(a.due).getMonth() + 1, day: U.parseYmd(a.due).getDate() }) : '') + '</div></div>' +
          '<div class="a-amt">' + (a.amount > 0 ? U.won(a.amount) : '') + '</div>' + ddayBadge(a.dday) + '</div>';
      }).join('');
      if (alerts.length > 3) alertCard += '<p class="hint">외 ' + (alerts.length - 3) + '건 더 있어요</p>';
    } else {
      alertCard += '<div class="empty" style="padding:12px 8px"><span class="em-ico">✨</span>다가오는 결제·납부 일정이 없어요</div>';
    }
    alertCard += '</div>';
    document.getElementById('homeAlerts').innerHTML = alertCard;

    /* --- 예산 미리보기 --- */
    var budCard = '<div class="card"><div class="card-head"><div class="card-title">이번 달 예산</div>' +
      '<button type="button" class="btn btn-soft btn-xs" data-action="edit-budgets">예산 설정</button></div>';
    if (!bud.rows.length) {
      budCard += emptyState('🎯', '아직 예산이 없어요.<br>카테고리별 monthly 예산을 정해 보세요.', '<button type="button" class="btn btn-primary btn-sm" data-action="edit-budgets">예산 설정하기</button>');
    } else {
      bud.rows.slice(0, 4).forEach(function (r) {
        var stateTxt = r.state === 'over' ? '초과' : r.state === 'warn' ? '주의' : r.state === 'none' ? '미설정' : '여유';
        var stateCls = r.state === 'none' ? '' : r.state;
        budCard += '<div class="bud-row"><div class="bud-top"><div class="bud-name">' + r.cat.icon + ' ' + esc(r.cat.name) +
          (r.state !== 'ok' ? ' <span class="badge ' + (r.state === 'over' ? 'over' : r.state === 'warn' ? 'warn' : '') + '">' + stateTxt + '</span>' : '') +
          '</div><div class="bud-amt"><b>' + U.fmt(r.spent) + '</b>' + (r.budget > 0 ? ' / ' + U.fmt(r.budget) : '원') + '</div></div>' +
          (r.budget > 0 ? '<div class="pbar ' + (stateCls || '') + '"><i style="width:' + Math.min(100, r.pct).toFixed(1) + '%"></i></div>' : '') +
          '</div>';
      });
      if (bud.rows.length > 4) budCard += '<p class="hint"><button type="button" class="mini-btn" data-action="go-ledger" style="font-size:11.5px;color:var(--primary);padding:2px 0">전체 ' + bud.rows.length + '개 카테고리 보기 →</button></p>';
    }
    budCard += '</div>';
    document.getElementById('homeBudget').innerHTML = budCard;

    /* --- 차계부 미니 --- */
    var carCard = '<div class="card"><div class="card-head"><div class="card-title">내 차</div>' +
      '<button type="button" class="btn btn-soft btn-xs" data-action="go-car">차계부 →</button></div>';
    if (!state.car.model && !state.car.plate && !Number(state.car.odometer)) {
      carCard += emptyState('🚗', '내 차 정보를 등록하면<br>실연비·소모품 교체 시기를 챙겨드려요.',
        '<button type="button" class="btn btn-primary btn-sm" data-action="edit-car">차 정보 등록</button>');
    } else {
      var cs = carMonthStats(key);
      var oEff = overallEff();
      var urgent = sortedConsumables().filter(function (x) { return x.s.status === 'over' || x.s.status === 'soon'; }).slice(0, 2);
      carCard += '<div class="car-model" style="font-size:14px">' + esc(state.car.model || '내 차') +
        ' <span class="badge blue">' + D.fuelInfo(state.car.fuelType).icon + ' ' + esc(D.fuelInfo(state.car.fuelType).name) + '</span></div>' +
        '<div class="car-plate">' + esc(state.car.plate || '번호판 미등록') + ' · 누적 ' + U.fmt(state.car.odometer || 0) + 'km</div>' +
        '<div class="forecast-grid" style="margin-top:10px">' +
          '<div><div class="s-label">' + U.monthLabel(key).split(' ')[1] + ' 주유비</div><div class="fc-val">' + U.fmt(Math.round(cs.fuelCost)) + '원</div></div>' +
          '<div><div class="s-label">월 주행거리</div><div class="fc-val">' + U.fmt(cs.dist) + 'km</div></div>' +
          '<div><div class="s-label">평균 실연비</div><div class="fc-val">' + (cs.avgEff ? cs.avgEff.toFixed(1) + ' ' + effUnit() : (oEff ? oEff.toFixed(1) + ' ' + effUnit() : '—')) + '</div></div>' +
        '</div>';
      if (urgent.length) {
        carCard += '<div class="divider"></div>' + urgent.map(function (x) {
          var badge = x.s.status === 'over' ? '<span class="badge due">시기 초과</span>' : '<span class="badge warn">교체 임박</span>';
          var txt = x.s.kmLeft !== null && x.s.kmLeft <= 0 ? Math.abs(x.s.kmLeft).toLocaleString('ko-KR') + 'km 초과'
            : x.s.kmLeft !== null ? '남은 ' + U.fmt(x.s.kmLeft) + 'km'
            : (x.s.daysLeft !== null ? '남은 ' + x.s.daysLeft + '일' : '');
          carCard += '<div class="alert-item" style="padding:6px 0"><div class="a-ico">' + (x.c.icon || '🔧') + '</div>' +
            '<div class="a-main"><div class="a-name">' + esc(x.c.name) + '</div><div class="a-sub">' + esc(txt) + '</div></div>' + badge + '</div>';
        }).join('');
      }
    }
    carCard += '</div>';
    document.getElementById('homeCar').innerHTML = carCard;

    /* --- 최근 내역 --- */
    var todayNow = todayStr();
    var recent = state.transactions.filter(function (t) { return t.date <= todayNow; }).sort(sortTxDesc).slice(0, 6);
    var recCard = '<div class="card"><div class="card-head"><div class="card-title">최근 내역</div>' +
      '<button type="button" class="btn btn-soft btn-xs" data-action="go-ledger">전체 보기</button></div>';
    if (!recent.length) {
      recCard += emptyState('📝', '아직 기록이 없어요.<br>첫 지출을 3초 만에 기록해 보세요.',
        '<button type="button" class="btn btn-primary btn-sm" data-action="open-quick">＋ 첫 기록 추가</button>');
    } else {
      recCard += '<div class="tx-list">' + recent.map(function (t) { return txRowHTML(t, { withDate: true }); }).join('') + '</div>';
    }
    recCard += '</div>';
    document.getElementById('homeRecent').innerHTML = recCard;
  }

  /* --- 홈 배지 스트립: 무지출 챌린지 · 고정비 비중 · 만족도 --- */
  function renderHomeBadges(key) {
    var el = document.getElementById('homeBadges');
    if (!el) return;
    var tot = monthTotals(key);
    if (!tot.list.length) { el.innerHTML = ''; return; }
    var ns = noSpendStats(key);
    var fx = fixedStats(key);
    var ms = moodStats(key);
    var chips = [];
    if (ns.totalDays > 0) {
      chips.push('<span class="hbadge no-spend" data-badge="no-spend">🔥 무지출 ' + ns.noSpendDays + '일 <small>/ ' + ns.totalDays + '일 중</small>' +
        (ns.currentStreak > 0 ? ' <small>· ' + ns.currentStreak + '일 연속</small>' : (ns.bestStreak > 1 ? ' <small>· 최고 ' + ns.bestStreak + '일 연속</small>' : '')) + '</span>');
    }
    if (fx.total > 0) {
      chips.push('<span class="hbadge fixed" data-badge="fixed">📌 고정비 ' + Math.round(fx.ratio) + '% <small>' + U.compactWon(fx.fixed) + '원</small></span>');
    }
    if (ms.regret.count > 0) {
      chips.push('<span class="hbadge regret" data-badge="regret">😣 후회 소비 ' + ms.regret.count + '건 <small>' + U.compactWon(ms.regret.amount) + '원</small></span>');
    } else if (ms.good.count > 0) {
      chips.push('<span class="hbadge good" data-badge="good">😊 만족 소비 ' + ms.good.count + '건</span>');
    }
    el.innerHTML = '<div class="badge-strip">' + chips.join('') + '</div>';
  }

  /* --- 목표 저축 · 비상금 트래커 --- */
  function renderGoals() {
    var el = document.getElementById('homeGoals');
    if (!el) return;
    var today = todayStr();
    var html = '<div class="card"><div class="card-head"><div class="card-title">목표 저축 · 비상금</div>' +
      '<button type="button" class="btn btn-primary btn-xs" data-action="add-goal">＋ 목표 추가</button></div>';
    if (!state.goals.length) {
      html += emptyState('🎯', '비상금·여행·차량유지비처럼<br>모으고 싶은 목표를 정해 보세요.',
        '<button type="button" class="btn btn-soft btn-sm" data-action="add-goal">첫 목표 추가</button>');
    } else {
      var totTarget = 0, totSaved = 0;
      state.goals.forEach(function (g) { totTarget += g.target; totSaved += g.saved; });
      html += '<div class="goal-summary"><span>전체 목표 <b>' + U.fmt(totSaved) + '원</b> / ' + U.fmt(totTarget) + '원</span>' +
        '<span class="goal-sum-pct">' + (totTarget > 0 ? Math.min(100, Math.round(totSaved / totTarget * 100)) + '%' : '—') + '</span></div>' +
        '<div class="pbar blue"><i style="width:' + (totTarget > 0 ? Math.min(100, totSaved / totTarget * 100) : 0).toFixed(1) + '%"></i></div>';
      state.goals.forEach(function (g) {
        var pct = g.target > 0 ? Math.min(100, g.saved / g.target * 100) : 0;
        var done = g.target > 0 && g.saved >= g.target;
        var remain = Math.max(0, g.target - g.saved);
        var dday = g.deadline ? U.diffDays(g.deadline, today) : null;
        var ddayHtml = '';
        if (done) ddayHtml = '<span class="badge ok">🎉 달성</span>';
        else if (dday !== null) ddayHtml = '<span class="dday ' + (dday <= 7 ? 'd3' : 'd7') + '">' + (dday === 0 ? 'D-DAY' : dday > 0 ? 'D-' + dday : 'D+' + (-dday) + ' 지남') + '</span>';
        html += '<div class="goal-row" data-goal-id="' + g.id + '">' +
          '<div class="goal-top"><div class="goal-name">' + (g.icon || '🎯') + ' ' + esc(g.name) + ' ' + ddayHtml + '</div>' +
          '<div class="goal-amt"><b>' + U.fmt(g.saved) + '</b> / ' + U.fmt(g.target) + '원</div></div>' +
          '<div class="pbar ' + (done ? 'ok' : pct >= 80 ? 'blue' : '') + '"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
          '<div class="goal-meta"><span>' + Math.round(pct) + '% · ' + (done ? '목표 달성!' : '남은 ' + U.fmt(remain) + '원') + '</span>' +
          '<span>' + (g.deadline ? '목표일 ' + esc(g.deadline) : '기한 없음') + (g.memo ? ' · ' + esc(g.memo) : '') + '</span></div>' +
          '<div class="goal-acts">' +
            '<button type="button" class="btn btn-soft btn-xs" data-action="contribute-goal" data-id="' + g.id + '">＋ 적립</button>' +
            '<button type="button" class="mini-btn" data-action="edit-goal" data-id="' + g.id + '" aria-label="목표 수정">✏️</button>' +
            '<button type="button" class="mini-btn" data-action="delete-goal" data-id="' + g.id + '" aria-label="목표 삭제">🗑️</button>' +
          '</div></div>';
      });
    }
    html += '</div>';
    el.innerHTML = html;
  }

  /* ============================================================
     렌더 — 가계부 (달력 · 예산 · 고정지출)
     ============================================================ */
  function renderLedger() {
    var key = ui.month;
    var tot = monthTotals(key);
    monthBarHTML('ledgerMonthBar', (paydayVal() > 1 ? periodSub(key) + ' · ' : '') + '기록 ' + tot.list.length + '건');

    document.getElementById('ledgerSummary').innerHTML =
      '<div class="stat"><div class="s-label">수입</div><div class="s-val inc">+' + U.fmt(tot.income) + '원</div></div>' +
      '<div class="stat"><div class="s-label">지출</div><div class="s-val exp">−' + U.fmt(tot.expense) + '원</div></div>' +
      '<div class="stat"><div class="s-label">수입 − 지출</div><div class="s-val" style="color:' + (tot.balance >= 0 ? 'var(--green)' : 'var(--red)') + '">' + (tot.balance >= 0 ? '+' : '−') + U.fmt(Math.abs(tot.balance)) + '원</div></div>';

    renderCalendar();
    renderDayPanel();
    renderBudgetCard();
    renderForecastCard();
    renderPaymentsCard();
    renderRecurringCard();
    renderMonthList();
  }

  /* --- 결제수단별 실적 · 잔액 카드 --- */
  function renderPaymentsCard() {
    var el = document.getElementById('paymentsCard');
    if (!el) return;
    var key = ui.month;
    var ps = paymentStats(key);
    var html = '<div class="card-head"><div class="card-title">결제수단별 실적 · 잔액</div>' +
      '<div class="set-actions"><button type="button" class="btn btn-soft btn-xs" data-action="add-payment">＋ 결제수단</button>' +
      '<button type="button" class="btn btn-soft btn-xs" data-action="go-settings">관리</button></div></div>';
    if (!ps.rows.length) {
      html += emptyState('💳', '카드·계좌를 추가하고 월 실적 목표나 기준 잔액을 넣으면<br>달성 게이지와 현재 잔액을 보여드려요.',
        '<button type="button" class="btn btn-primary btn-sm" data-action="add-payment">첫 결제수단 추가</button>');
      el.innerHTML = html; return;
    }
    ps.rows.forEach(function (r) {
      var p = r.p;
      var kind = D.paymentKindInfo(p.kind);
      var badge = '';
      if (r.pct !== null) {
        if (r.state === 'done') badge = '<span class="badge ok">✅ 실적 달성</span>';
        else if (r.state === 'close') badge = '<span class="badge warn">거의 달성</span>';
        else badge = '<span class="badge blue">실적 진행</span>';
      }
      var barCls = r.state === 'done' ? 'ok' : r.state === 'close' ? 'warn' : 'blue';
      html += '<div class="pay-row" data-payment-id="' + esc(p.id) + '">' +
        '<div class="pay-top"><div class="pay-name">' + esc(p.icon || kind.icon) + ' ' + esc(p.name) + ' ' + badge + '</div>' +
        '<div class="pay-amt"><b>' + U.fmt(r.spent) + '원</b> <span class="pay-share">' + r.share.toFixed(0) + '%</span></div></div>' +
        (r.target > 0 ? '<div class="pbar ' + barCls + '"><i style="width:' + Math.min(100, r.pct).toFixed(1) + '%"></i></div>' +
          '<div class="pay-meta"><span>이번 기간 실적 ' + Math.round(r.pct) + '% · 목표 ' + U.fmt(r.target) + '원</span>' +
          '<span class="' + (r.state === 'done' ? 'good' : '') + '">' + (r.state === 'done' ? '달성!' : '남은 ' + U.fmt(Math.max(0, r.target - r.spent)) + '원') + '</span></div>' : '') +
        '<div class="pay-sub">' + (r.count ? r.count + '건' : '사용 없음') + ' · 지난 기간 ' + U.fmt(r.prevSpent) + '원' +
          (r.balance !== null ? ' · <b>현재 잔액 ' + U.fmt(r.balance) + '원</b>' : '') + '</div>' +
        '</div>';
    });
    html += '<p class="hint">실적 목표·기준 잔액은 「관리」 또는 설정에서 바꿀 수 있어요. 현재 잔액 = 기준 잔액 + 수입 − 지출로 자동 계산돼요.</p>';
    el.innerHTML = html;
  }

  function renderCalendar() {
    var key = ui.month;
    var p = key.split('-'); var y = Number(p[0]), m = Number(p[1]) - 1;
    var dim = U.daysInMonth(y, m);
    var firstDow = new Date(y, m, 1).getDay();
    var totalCells = Math.ceil((firstDow + dim) / 7) * 7;
    var today = todayStr();
    // 날짜별 합계
    var sums = {};
    state.transactions.forEach(function (t) {
      if (t.type === 'transfer') return;
      var s = sums[t.date] || (sums[t.date] = { inc: 0, exp: 0 });
      if (t.type === 'income') s.inc += Number(t.amount) || 0; else if (t.type === 'expense') s.exp += Number(t.amount) || 0;
    });
    var html = '';
    for (var i = 0; i < totalCells; i++) {
      var dnum = i - firstDow + 1;
      var dt = new Date(y, m, dnum);
      var ds = U.ymd(dt);
      var inMonth = dt.getMonth() === m;
      var dow = dt.getDay();
      var cls = ['cal-cell'];
      if (!inMonth) cls.push('dim');
      if (dow === 0) cls.push('sun');
      if (dow === 6) cls.push('sat');
      if (ds === today) cls.push('today');
      if (ds === ui.selectedDate) cls.push('selected');
      var s = sums[ds];
      var amtHtml = '';
      if (s) {
        if (s.inc > 0) amtHtml += '<span class="cal-amt inc">+' + U.compactWon(s.inc) + '</span>';
        if (s.exp > 0) amtHtml += '<span class="cal-amt exp">−' + U.compactWon(s.exp) + '</span>';
      }
      html += '<button type="button" class="' + cls.join(' ') + '" data-action="select-date" data-date="' + ds + '" aria-label="' + U.dateKo(ds) + '">' +
        '<span class="cal-day">' + dt.getDate() + '</span>' + amtHtml + '</button>';
    }
    document.getElementById('calendarGrid').innerHTML = html;
  }

  function renderDayPanel() {
    var date = ui.selectedDate;
    var el = document.getElementById('dayPanel');
    var list = state.transactions.filter(function (t) { return t.date === date; }).sort(function (a, b) { return String(a.time || '').localeCompare(String(b.time || '')); });
    var inc = 0, exp = 0;
    list.forEach(function (t) { if (t.type === 'income') inc += t.amount; else if (t.type === 'expense') exp += t.amount; });
    var html = '<div class="day-head"><div class="day-title">' + U.dateKo(date) + '</div>' +
      '<button type="button" class="btn btn-soft btn-xs" data-action="open-quick-date" data-date="' + date + '">＋ 이 날 추가</button></div>';
    html += '<div class="day-totals">' + (inc > 0 ? '<span>수입 <b class="inc">+' + U.won(inc) + '</b></span>' : '') +
      (exp > 0 ? '<span>지출 <b class="exp">−' + U.won(exp) + '</b></span>' : '') +
      (!list.length ? '<span>기록 없음</span>' : '') + '</div>';
    if (!list.length) {
      html += '<div class="empty" style="padding:14px 8px"><span class="em-ico">🗓️</span>이 날은 기록이 없어요</div>';
    } else {
      html += '<div class="tx-list">' + list.map(function (t) { return txRowHTML(t, { actions: true }); }).join('') + '</div>';
    }
    el.innerHTML = html;
  }

  function budgetRowsHTML(rows, limit) {
    var out = '';
    var use = limit ? rows.slice(0, limit) : rows;
    use.forEach(function (r) {
      var badge = '';
      if (r.state === 'over') badge = '<span class="badge due">초과</span>';
      else if (r.state === 'warn') badge = '<span class="badge warn">주의</span>';
      else if (r.state === 'none') badge = '<span class="badge">미설정</span>';
      var metaR = '';
      if (r.budget > 0) metaR = '<span class="bud-state ' + r.state + '">' + (r.remain >= 0 ? '남은 ' + U.won(r.remain) : '초과 ' + U.won(-r.remain)) + '</span>';
      out += '<div class="bud-row" data-cat="' + esc(r.cat.name) + '">' +
        '<div class="bud-top"><div class="bud-name">' + r.cat.icon + ' ' + esc(r.cat.name) + ' ' + badge + '</div>' +
        '<div class="bud-amt">' + (r.budget > 0 ? '<b>' + U.fmt(r.spent) + '</b> / ' + U.fmt(r.budget) + '원' : '<b>' + U.fmt(r.spent) + '</b>원') + '</div></div>' +
        (r.budget > 0 ? '<div class="pbar ' + r.state + '"><i style="width:' + Math.min(100, r.pct).toFixed(1) + '%"></i></div>' : '') +
        '<div class="bud-meta"><span>' + (r.budget > 0 ? Math.round(r.pct) + '% 사용' : '예산을 설정하면 경고를 보여드려요') + '</span>' + metaR + '</div>' +
        '</div>';
    });
    return out;
  }

  function renderBudgetCard() {
    var key = ui.month;
    var bud = budgetStats(key);
    var html = '<div class="card-head"><div class="card-title">카테고리별 월 예산</div>' +
      '<button type="button" class="btn btn-soft btn-xs" data-action="edit-budgets">예산 설정</button></div>';
    if (bud.totalBudget > 0) {
      var overallState = bud.state;
      var badge = overallState === 'over' ? '<span class="badge due">예산 초과</span>' : overallState === 'warn' ? '<span class="badge warn">80% 주의</span>' : '';
      html += '<div class="bud-row" style="padding-top:0"><div class="bud-top"><div class="bud-name">전체 예산 ' + badge + '</div>' +
        '<div class="bud-amt"><b>' + U.fmt(bud.totalSpent) + '</b> / ' + U.fmt(bud.totalBudget) + '원</div></div>' +
        '<div class="pbar ' + overallState + '"><i style="width:' + Math.min(100, bud.totalPct).toFixed(1) + '%"></i></div>' +
        '<div class="bud-meta"><span>' + Math.round(bud.totalPct) + '% 사용</span><span class="bud-state ' + overallState + '">' +
        (bud.totalBudget - bud.totalSpent >= 0 ? '남은 ' + U.won(bud.totalBudget - bud.totalSpent) : '초과 ' + U.won(bud.totalSpent - bud.totalBudget)) + '</span></div></div>' +
        '<div class="divider"></div>';
    }
    if (!bud.rows.length) {
      html += emptyState('🎯', '아직 예산이 설정되지 않았어요.<br>80% 주의 · 100% 초과 경고를 받아보세요.',
        '<button type="button" class="btn btn-primary btn-sm" data-action="edit-budgets">예산 설정하기</button>');
    } else {
      html += budgetRowsHTML(bud.rows);
    }
    document.getElementById('budgetCard').innerHTML = html;
  }

  function renderForecastCard() {
    var key = ui.month;
    var fc = forecastStats(key);
    var bud = budgetStats(key);
    var html = '<div class="card-head"><div class="card-title">일평균 &amp; 월말 예상</div><span class="card-sub">고정지출·할부 제외</span></div>';
    if (fc.isFuture) {
      html += '<div class="empty" style="padding:14px 8px"><span class="em-ico">🔮</span>아직 오지 않은 달이에요.<br>기록이 쌓이면 일평균과 월말 예상을 계산해 드려요.</div>';
    } else {
      html += '<div class="forecast-grid">' +
        '<div><div class="s-label">일평균 지출</div><div class="fc-val">' + U.fmt(Math.round(fc.dailyAvg)) + '원</div><div class="s-sub">' + fc.elapsed + '일 기준</div></div>' +
        '<div><div class="s-label">월말 예상 지출</div><div class="fc-val">' + U.fmt(fc.projected) + '원</div><div class="s-sub">' + U.monthLabel(key) + '</div></div>' +
        '<div><div class="s-label">월말 예상 잔액</div><div class="fc-val" style="color:' + (fc.expectedBalance >= 0 ? 'var(--green)' : 'var(--red)') + '">' + (fc.expectedBalance >= 0 ? '+' : '−') + U.fmt(Math.abs(fc.expectedBalance)) + '원</div><div class="s-sub">수입 − 예상지출</div></div>' +
        '</div>';
      var noteCls = '', noteTxt = '';
      if (fc.isCurrent) noteTxt = fc.elapsed + '일까지 변동지출 ' + U.won(Math.round(fc.variable)) + ' · 남은 ' + fc.remainingDays + '일은 일평균 ' + U.won(Math.round(fc.dailyAvg)) + '씩 쓴다고 보고 계산했어요. ';
      if (bud.totalBudget > 0) {
        var diff = fc.projected - bud.totalBudget;
        if (diff > 0) { noteCls = 'over'; noteTxt += '이 흐름이면 예산보다 ' + U.won(diff) + ' 더 쓸 것으로 보여요.'; }
        else { noteCls = 'ok'; noteTxt += '이 흐름이면 예산 안에 들어와요 (여유 ' + U.won(-diff) + ').'; }
      } else {
        noteCls = ''; noteTxt += '카테고리 예산을 설정하면 예산 대비 초과 여부도 알려드려요.';
      }
      html += '<div class="fc-note ' + noteCls + '">' + esc(noteTxt) + '</div>';
    }
    document.getElementById('forecastCard').innerHTML = html;
  }

  function renderRecurringCard() {
    var today = todayStr();
    var key = ui.month;
    var curKey = U.monthKeyOf(today); // 반복 결제 완료 표시는 달력 월 기준
    var list = state.recurring.slice().sort(function (a, b) {
      var da = recurringDue(a, today), db = recurringDue(b, today);
      var va = da ? U.diffDays(da.due, today) : 9999, vb = db ? U.diffDays(db.due, today) : 9999;
      return va - vb;
    });
    var html = '<div class="card-head"><div class="card-title">고정지출 · 구독 · 세금 · 할부</div>' +
      '<button type="button" class="btn btn-primary btn-xs" data-action="add-recurring">＋ 고정지출</button></div>';
    if (!list.length) {
      html += emptyState('🔔', '월세·통신비·구독·자동차세·보험 만기를 등록하면<br>며칠 전에 미리 알려드려요.',
        '<button type="button" class="btn btn-soft btn-sm" data-action="add-recurring">첫 고정지출 등록</button>');
    } else {
      list.forEach(function (r) {
        var curPeriod = r.cycle === 'yearly' ? String(U.parseYmd(today).getFullYear()) : curKey;
        var paidMap = r.paid || {};
        var donePeriod = paidMap[curPeriod] ? curPeriod : null;
        // 연간 항목은 올해 완료가 아니어도 다가오는 회차의 기간으로 완료 표시
        if (!donePeriod && r.cycle === 'yearly') {
          var infoY = recurringDue(r, today);
          if (infoY && paidMap[infoY.period]) donePeriod = infoY.period;
        }
        var due = recurringDue(r, today);
        var statusHtml = '';
        if (!r.active) statusHtml = '<span class="badge">일시정지</span>';
        else if (donePeriod && paidMap[donePeriod]) {
          var doneLabel = r.cycle === 'yearly' ? donePeriod + '년 완료' : '이번 달 완료';
          statusHtml = '<span class="badge ok">✅ ' + doneLabel + '</span>';
        } else if (due) {
          statusHtml = ddayBadge(U.diffDays(due.due, today));
        }
        html += '<div class="rec-item' + (r.active ? '' : ' paused') + '" data-rec-id="' + r.id + '">' +
          '<div class="rec-ico">' + recIcon(r) + '</div>' +
          '<div class="rec-main"><div class="rec-name">' + esc(r.name) + ' ' + statusHtml + '</div>' +
          '<div class="rec-sub">' + cycleText(r) + ' · ' + esc(r.category) + (r.memo ? ' · ' + esc(r.memo) : '') + '</div></div>' +
          '<div class="rec-right"><div class="rec-amt">' + U.won(r.amount) + '</div>' +
          '<div class="rec-acts">' +
            (r.active && !(donePeriod && paidMap[donePeriod]) ? '<button type="button" class="btn btn-soft btn-xs" data-action="rec-open-done" data-id="' + r.id + '">완료</button>' : '') +
            '<button type="button" class="mini-btn" data-action="toggle-recurring" data-id="' + r.id + '" aria-label="' + (r.active ? '일시정지' : '다시 켜기') + '">' + (r.active ? '⏸' : '▶') + '</button>' +
            '<button type="button" class="mini-btn" data-action="edit-recurring" data-id="' + r.id + '" aria-label="수정">✏️</button>' +
            '<button type="button" class="mini-btn" data-action="delete-recurring" data-id="' + r.id + '" aria-label="삭제">🗑️</button>' +
          '</div></div></div>';
      });
    }
    // 진행 중인 할부
    var groups = {};
    state.transactions.forEach(function (t) {
      if (!t.installment || !t.installment.groupId) return;
      var g = groups[t.installment.groupId] || (groups[t.installment.groupId] = { groupId: t.installment.groupId, items: [], months: t.installment.months, total: t.installment.total });
      g.items.push(t);
    });
    var gids = Object.keys(groups).filter(function (gid) {
      return groups[gid].items.some(function (t) { return t.date >= today; });
    });
    if (gids.length) {
      html += '<div class="divider"></div><div class="mini-label" style="margin-top:0">💳 진행 중인 할부</div>';
      gids.forEach(function (gid) {
        var g = groups[gid];
        g.items.sort(function (a, b) { return a.installment.index - b.installment.index; });
        var first = g.items[0];
        var next = g.items.filter(function (t) { return t.date >= today; })[0] || g.items[g.items.length - 1];
        var doneCnt = g.items.filter(function (t) { return t.date < today; }).length;
        var dl = U.diffDays(next.date, today);
        html += '<div class="install-chip">💳 ' + esc((first.memo || first.category).replace(/\s*\([^)]*\)\s*/, '')) + ' · ' + g.months + '개월 할부 · ' + Math.min(g.months, doneCnt + 1) + '/' + g.months + '회차 ' +
          (dl >= 0 ? '· 다음 ' + U.dateShort(next.date) + ' ' + U.won(next.amount) : '') + '</div>';
      });
    }
    document.getElementById('recurringCard').innerHTML = html;
  }

  function filteredMonthList(key) {
    var list = monthTx(key).slice().sort(sortTxDesc);
    var f = ui.ledgerFilter;
    var mf = ui.moodFilter || 'all';
    var q = String(ui.search || '').trim().toLowerCase();
    var shown = list.filter(function (t) {
      if (f !== 'all' && t.type !== f) return false;
      if (mf !== 'all') {
        if (mf === 'none') { if (t.mood) return false; }
        else if (t.mood !== mf) return false;
      }
      if (q) {
        var hay = [t.memo || '', t.category || '', payInfoOf(t.payment).name || '', String(t.amount || ''), U.fmt(t.amount || 0)].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    return { total: list.length, shown: shown };
  }
  function updateMonthListBody() {
    var key = ui.month;
    var body = document.getElementById('monthListBody');
    if (!body) return;
    var res = filteredMonthList(key);
    var cntEl = document.getElementById('monthListCount');
    if (cntEl) cntEl.textContent = res.shown.length + '건';
    if (!res.shown.length) {
      body.innerHTML = emptyState('🔍', res.total ? '조건에 맞는 내역이 없어요.' : '이 달에는 아직 기록이 없어요.',
        res.total ? '' : '<button type="button" class="btn btn-primary btn-sm" data-action="open-quick-date" data-date="' + (key === curMonthKey() ? todayStr() : periodRangeOf(key).start) + '">＋ 기록 추가</button>');
    } else {
      body.innerHTML = '<div class="tx-list">' + res.shown.map(function (t) { return txRowHTML(t, { actions: true }); }).join('') + '</div>';
    }
  }
  function renderMonthList() {
    var key = ui.month;
    var filters = [['all', '전체'], ['expense', '지출'], ['income', '수입'], ['transfer', '이체']];
    var moods = [['all', '전체'], ['good', '😊 만족'], ['neutral', '😐 보통'], ['regret', '😣 후회'], ['none', '태그 없음']];
    var f = ui.ledgerFilter, mf = ui.moodFilter || 'all';
    var html = '<div class="card-head"><div class="card-title">' + periodTitle(key) + ' 전체 내역 <span class="card-sub" id="monthListCount"></span></div>' +
      '<button type="button" class="btn btn-soft btn-xs" data-action="open-quick-date" data-date="' + (key === curMonthKey() ? todayStr() : periodRangeOf(key).start) + '">＋ 기록</button></div>' +
      '<div class="filter-row">' + filters.map(function (x) {
        return '<button type="button" class="chip-toggle' + (f === x[0] ? ' on' : '') + '" data-action="ledger-filter" data-filter="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="filter-row">' + moods.map(function (x) {
        return '<button type="button" class="chip-toggle mood-chip ' + x[0] + (mf === x[0] ? ' on' : '') + '" data-action="mood-filter" data-mood="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div>' +
      '<div class="search-wrap"><input id="ledgerSearch" class="input search-input" type="search" placeholder="🔍 메모·카테고리·결제수단·금액 검색" value="' + esc(ui.search || '') + '" aria-label="내역 검색" autocomplete="off"></div>' +
      '<div id="monthListBody"></div>';
    document.getElementById('monthListCard').innerHTML = html;
    updateMonthListBody();
  }

  /* ============================================================
     렌더 — 차계부
     ============================================================ */
  function renderCar() {
    var car = state.car;
    var ft = D.fuelInfo(car.fuelType);
    var today = todayStr();
    var profileEl = document.getElementById('carProfileCard');
    if (!car.model && !car.plate && !Number(car.odometer)) {
      profileEl.innerHTML = '<div class="card-head"><div class="card-title">내 차 프로필</div></div>' +
        emptyState('🚗', '차종·유종·누적 주행거리·타이어 규격을 등록하면<br>실연비와 소모품 교체 시기를 자동으로 계산해 드려요.',
          '<button type="button" class="btn btn-primary btn-sm" data-action="edit-car">내 차 정보 등록</button>');
      profileEl.className = 'card car-hero';
    } else {
      var insHtml = '<span class="badge">미등록</span>';
      if (car.insuranceEnd) {
        var dl = U.diffDays(car.insuranceEnd, today);
        insHtml = '<span>' + esc(car.insuranceEnd) + '</span>' + ddayBadge(dl);
      }
      profileEl.innerHTML =
        '<div class="car-top"><div class="car-ico">🚗</div>' +
        '<div class="car-id"><div class="car-model">' + esc(car.model || '내 차') + ' <span class="badge blue">' + ft.icon + ' ' + esc(ft.name) + '</span></div>' +
        '<div class="car-plate">' + (car.plate ? esc(car.plate) + ' · ' : '') + '타이어 ' + esc(car.tireSpec || '미등록') + '</div></div>' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="edit-car">수정</button></div>' +
        '<div class="car-odo-row"><div><div class="s-label">현재 누적 주행거리</div><div class="car-odo">' + U.fmt(car.odometer || 0) + '<span>km</span></div></div>' +
        '<div class="car-ins"><div class="s-label">자동차보험 만기' + (car.insuranceCompany ? ' · ' + esc(car.insuranceCompany) : '') + '</div><div class="car-ins-v">' + insHtml + '</div></div></div>' +
        (car.memo ? '<div class="car-note">📝 ' + esc(car.memo) + '</div>' : '');
      profileEl.className = 'card car-hero';
    }

    var cs = carMonthStats(ui.month);
    var oEff = overallEff();
    var statsEl = document.getElementById('carStats');
    statsEl.innerHTML =
      '<div class="stat"><div class="s-label">' + (ui.month === curMonthKey() ? '이번 달' : U.monthLabel(ui.month)) + ' 주유비</div><div class="s-val">' + U.won(Math.round(cs.fuelCost)) + '</div><div class="s-sub">' + cs.count + '회 기록</div></div>' +
      '<div class="stat"><div class="s-label">월간 주행거리</div><div class="s-val">' + U.fmt(cs.dist) + 'km</div><div class="s-sub">주유 간 이동거리 합</div></div>' +
      '<div class="stat"><div class="s-label">평균 실연비</div><div class="s-val" style="color:var(--green)">' + (cs.avgEff ? cs.avgEff.toFixed(1) + ' ' + effUnit() : (oEff ? oEff.toFixed(1) + ' ' + effUnit() : '—')) + '</div><div class="s-sub">' + (cs.avgEff ? '이번 달 기준' : oEff ? '전체 평균' : '기록 부족') + '</div></div>' +
      '<div class="stat"><div class="s-label">km당 유류비</div><div class="s-val">' + (cs.costPerKm ? Math.round(cs.costPerKm) + '원/km' : '—') + '</div><div class="s-sub">' + (cs.costPerKm ? '이번 달 주유 기준' : '기록 부족') + '</div></div>';

    // 세그먼트 활성
    document.querySelectorAll('#carSeg .seg-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.carTab === ui.carTab);
    });

    var body = document.getElementById('carTabBody');
    if (ui.carTab === 'fuel') body.innerHTML = renderFuelTab();
    else if (ui.carTab === 'service') body.innerHTML = renderServiceTab();
    else body.innerHTML = renderConsumTab();
  }

  function renderFuelTab() {
    var enriched = fuelStats().reverse(); // 최신순
    var ft = D.fuelInfo(state.car.fuelType);
    var html = '<div class="card-head" style="margin:2px 2px 10px"><div class="card-title">' + ft.icon + ' ' + ft.fillLabel + ' 기록 <span class="card-sub">' + enriched.length + '건</span></div>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="add-fuel">＋ ' + ft.fillLabel + ' 기록</button></div>';
    if (!enriched.length) {
      html += '<div class="card">' + emptyState(ft.icon, '아직 ' + ft.fillLabel + ' 기록이 없어요.<br>금액·리터·누적 km를 넣으면 <b>실연비</b>와 <b>km당 유류비</b>를 자동 계산해요.',
        '<button type="button" class="btn btn-primary btn-sm" data-action="add-fuel">＋ 첫 ' + ft.fillLabel + ' 기록</button>') + '</div>';
      return html;
    }
    html += enriched.map(function (l) {
      var hasVol = Number(l.liters || 0) > 0;
      var eff = l.kmPerL ? '<span class="fuel-chip eff">실연비 ' + l.kmPerL.toFixed(1) + ' ' + effUnit() + '</span>' : (hasVol ? '<span class="fuel-chip">첫 기록</span>' : '<span class="fuel-chip">주유량 미입력</span>');
      var cpk = l.costPerKm ? '<span class="fuel-chip cost">' + Math.round(l.costPerKm) + '원/km</span>' : '';
      var delta = l.deltaKm > 0 ? '<span class="fuel-chip">+' + U.fmt(l.deltaKm) + 'km</span>' : '';
      return '<div class="fuel-card" data-fuel-id="' + l.id + '">' +
        '<div class="fuel-top"><div class="fuel-date">' + U.dateKo(l.date) + (l.memo ? ' · ' + esc(l.memo) : '') + '</div><div class="fuel-amount">' + U.won(l.amount) + '</div></div>' +
        '<div class="fuel-chips"><span class="fuel-chip">누적 ' + U.fmt(l.odometer) + 'km</span>' + delta +
          (hasVol ? '<span class="fuel-chip">' + Number(l.liters || 0).toFixed(1) + ft.unit + '</span>' : '') +
          (Number(l.unitPrice || 0) > 0 ? '<span class="fuel-chip">' + U.fmt(l.unitPrice || 0) + ft.priceUnit + '</span>' : '') + eff + cpk + '</div>' +
        '<div class="fuel-foot"><span class="badge car">🚗 가계부 교통/차량에 자동 기록됨</span>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="del-fuel" data-id="' + l.id + '">🗑 삭제</button></div></div>';
    }).join('');
    return html;
  }

  function renderServiceTab() {
    var list = state.car.services.slice().sort(function (a, b) { return b.date === a.date ? 0 : (a.date < b.date ? 1 : -1); });
    var html = '<div class="card-head" style="margin:2px 2px 10px"><div class="card-title">정비 · 세차 · 통행료 기록 <span class="card-sub">' + list.length + '건</span></div>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="add-service">＋ 기록 추가</button></div>';
    if (!list.length) {
      html += '<div class="card">' + emptyState('🔧', '엔진오일 교환·타이어·세차·하이패스·자동차세를 기록해 보세요.<br>저장하면 가계부 교통/차량에 자동 반영돼요.',
        '<button type="button" class="btn btn-primary btn-sm" data-action="add-service">＋ 첫 기록 추가</button>') + '</div>';
      return html;
    }
    html += list.map(function (s) {
      var k = D.serviceKindInfo(s.kind);
      return '<div class="fuel-card" data-service-id="' + s.id + '">' +
        '<div class="fuel-top"><div class="fuel-date">' + k.icon + ' ' + U.dateKo(s.date) + '</div><div class="fuel-amount">' + U.won(s.amount) + '</div></div>' +
        '<div style="font-size:13.5px;font-weight:700">' + esc(s.item || k.name) + '</div>' +
        '<div class="fuel-chips"><span class="fuel-chip">' + k.name + '</span>' + (s.odometer > 0 ? '<span class="fuel-chip">' + U.fmt(s.odometer) + 'km</span>' : '') +
          (s.memo ? '<span class="fuel-chip">' + esc(s.memo) + '</span>' : '') + '</div>' +
        '<div class="fuel-foot"><span class="badge car">🚗 가계부 교통/차량에 자동 기록됨</span>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="del-service" data-id="' + s.id + '">🗑 삭제</button></div></div>';
    }).join('');
    return html;
  }

  function renderConsumTab() {
    var list = sortedConsumables();
    var odo = Number(state.car.odometer) || 0;
    var html = '<div class="card-head" style="margin:2px 2px 10px"><div class="card-title">소모품 교체 주기 게이지</div>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="add-consumable">＋ 항목 추가</button></div>' +
      '<p class="hint" style="margin:-4px 2px 10px">현재 누적 <b>' + U.fmt(odo) + 'km</b> 기준 · 남은 주행거리/기간이 <b>15% 이하</b>면 교체 임박 경고 배지가 붙어요.</p>';
    list.forEach(function (x) {
      var c = x.c, st = x.s;
      var badge = st.status === 'over' ? '<span class="badge due">교체 시기 초과</span>'
        : st.status === 'soon' ? '<span class="badge warn">교체 임박</span>'
        : st.status === 'ok' ? '<span class="badge ok">여유</span>'
        : '<span class="badge">기준 미설정</span>';
      var cardCls = st.status === 'over' ? ' crit' : st.status === 'soon' ? ' warn' : '';
      html += '<div class="cons-card' + cardCls + '" data-cons-id="' + c.id + '">';
      html += '<div class="cons-head"><div class="cons-name">' + (c.icon || '🔧') + ' ' + esc(c.name) + '</div>' + badge + '</div>';
      if (st.hasKm) {
        var kmTxt, kmCls = '';
        if (st.kmLeft <= 0) { kmTxt = U.fmt(-st.kmLeft) + 'km 초과'; kmCls = 'urgent'; }
        else if (st.kmPct <= 15) { kmTxt = '남은 ' + U.fmt(st.kmLeft) + 'km'; kmCls = 'soon'; }
        else kmTxt = '남은 ' + U.fmt(st.kmLeft) + 'km';
        var kmBar = st.kmPct <= 0 ? 'crit' : st.kmPct <= 15 ? 'warn' : 'ok';
        html += '<div class="gauge"><div class="gauge-top"><span>주행거리 기준 (' + U.fmt(c.intervalKm) + 'km 주기)</span><span class="' + kmCls + '">' + kmTxt + '</span></div>' +
          '<div class="pbar ' + kmBar + '"><i style="width:' + Math.max(0, st.kmPct).toFixed(1) + '%"></i></div></div>';
      }
      if (st.hasTime) {
        var dayTxt, dayCls = '';
        if (st.daysLeft <= 0) { dayTxt = (-st.daysLeft) + '일 초과'; dayCls = 'urgent'; }
        else if (st.timePct <= 15) { dayTxt = '남은 ' + st.daysLeft + '일'; dayCls = 'soon'; }
        else dayTxt = '남은 ' + st.daysLeft + '일';
        var timeBar = st.timePct <= 0 ? 'crit' : st.timePct <= 15 ? 'warn' : 'ok';
        html += '<div class="gauge"><div class="gauge-top"><span>기간 기준 (' + c.intervalMonths + '개월 주기 · ' + esc(st.endDate || '') + '까지)</span><span class="' + dayCls + '">' + dayTxt + '</span></div>' +
          '<div class="pbar ' + timeBar + '"><i style="width:' + Math.max(0, st.timePct).toFixed(1) + '%"></i></div></div>';
      }
      if (!st.hasKm && !st.hasTime) {
        html += '<p class="hint" style="margin-top:6px">마지막 교체일·주행거리를 기준으로 잡으면 남은 km/일수 게이지가 계산돼요.</p>';
      }
      html += '<div class="cons-foot"><div class="cons-last">' +
        (st.hasKm || st.hasTime ? '마지막 교체: ' + (c.lastKm !== null && c.lastKm !== '' && c.lastKm !== undefined ? U.fmt(c.lastKm) + 'km · ' : '') + (c.lastDate ? esc(c.lastDate) : '날짜 미입력') + (c.note ? '<br>' + esc(c.note) : '') : (c.note ? esc(c.note) : '')) +
        '</div><div class="cons-acts">' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="cons-done" data-id="' + c.id + '">✅ 교체 완료</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="edit-consumable" data-id="' + c.id + '">수정</button>' +
        '</div></div></div>';
    });
    return html;
  }

  /* ============================================================
     렌더 — 리포트
     ============================================================ */
  function renderReport() {
    var key = ui.month;
    var prevKey = U.monthAdd(key, -1);
    var tot = monthTotals(key);
    var prevTot = monthTotals(prevKey);
    monthBarHTML('reportMonthBar', prevKey ? U.monthLabel(prevKey) + '과 비교' : '');

    /* --- 증감 비교 --- */
    var delta = tot.expense - prevTot.expense;
    var pct = prevTot.expense > 0 ? (delta / prevTot.expense) * 100 : null;
    var dBadge, dCls;
    if (delta > 0) { dCls = 'up'; dBadge = '▲ ' + (pct !== null ? Math.abs(pct).toFixed(1) + '% ' : '') + '증가 · +' + U.won(delta); }
    else if (delta < 0) { dCls = 'down'; dBadge = '▼ ' + (pct !== null ? Math.abs(pct).toFixed(1) + '% ' : '') + '감소 · −' + U.won(-delta); }
    else { dCls = 'same'; dBadge = '변화 없음'; }
    // 같은 기간 대비 (정산 기간의 경과 일수 기준)
    var curRange = periodRangeOf(key), prevRange = periodRangeOf(prevKey);
    var curDim = U.diffDays(curRange.end, curRange.start) + 1;
    var todayNow0 = todayStr();
    var curElapsed = todayNow0 < curRange.start ? 0 : (todayNow0 > curRange.end ? curDim : Math.min(curDim, U.diffDays(todayNow0, curRange.start) + 1));
    var cmpDays = curElapsed > 0 ? curElapsed : curDim;
    var curSame = 0, prevSame = 0;
    tot.list.forEach(function (t) { if (t.type === 'expense' && U.diffDays(t.date, curRange.start) + 1 <= cmpDays) curSame += t.amount; });
    prevTot.list.forEach(function (t) { if (t.type === 'expense' && U.diffDays(t.date, prevRange.start) + 1 <= cmpDays) prevSame += t.amount; });
    var sameDelta = curSame - prevSame;
    var samePct = prevSame > 0 ? (sameDelta / prevSame) * 100 : null;
    var sameTxt = sameDelta > 0 ? '▲ ' + (samePct !== null ? samePct.toFixed(1) + '%' : '') + ' 증가' : sameDelta < 0 ? '▼ ' + (samePct !== null ? Math.abs(samePct).toFixed(1) + '%' : '') + ' 감소' : '변화 없음';
    var sameLabel = paydayVal() > 1 ? '지난 정산기간 같은 날짜(1~' + cmpDays + '일차) 대비' : '지난달 같은 기간(1~' + cmpDays + '일) 대비';

    var saveRate = tot.income > 0 ? ((tot.income - tot.expense) / tot.income) * 100 : null;
    document.getElementById('reportCompare').innerHTML =
      '<div class="card compare-card"><div class="card-head"><div class="card-title">' + U.monthLabel(key) + ' vs ' + U.monthLabel(prevKey) + '</div>' +
        '<span class="delta-badge ' + dCls + '">' + dBadge + '</span></div>' +
        '<div class="cmp-grid">' +
          '<div class="cmp-box main"><div class="c-l">' + U.monthLabel(key) + ' 지출</div><div class="c-v">' + U.won(tot.expense) + '</div><div class="c-s">수입 ' + U.won(tot.income) + '</div></div>' +
          '<div class="cmp-box"><div class="c-l">' + U.monthLabel(prevKey) + ' 지출</div><div class="c-v">' + U.won(prevTot.expense) + '</div><div class="c-s">수입 ' + U.won(prevTot.income) + '</div></div>' +
          '<div class="cmp-box"><div class="c-l">남은 돈(저축)</div><div class="c-v" style="color:' + (tot.balance >= 0 ? 'var(--green)' : 'var(--red)') + '">' + U.won(tot.balance) + '</div><div class="c-s">' + (saveRate !== null ? '저축률 ' + saveRate.toFixed(0) + '%' : '수입 없음') + '</div></div>' +
        '</div>' +
        '<div class="cmp-rows">' +
          '<div class="cmp-line"><span>' + sameLabel + '</span><b style="color:' + (sameDelta > 0 ? 'var(--red)' : sameDelta < 0 ? 'var(--green)' : 'var(--muted)') + '">' + sameTxt + '</b></div>' +
          '<div class="cmp-line"><span>이번 달 수입 − 지출</span><b>' + (tot.balance >= 0 ? '+' : '−') + U.won(Math.abs(tot.balance)) + '</b></div>' +
          '<div class="cmp-line"><span>지난달 수입 − 지출</span><b>' + (prevTot.balance >= 0 ? '+' : '−') + U.won(Math.abs(prevTot.balance)) + '</b></div>' +
        '</div></div>';

    /* --- 카테고리별 --- */
    var byCat = {};
    tot.list.forEach(function (t) {
      if (t.type !== 'expense') return;
      byCat[t.category] = (byCat[t.category] || 0) + (Number(t.amount) || 0);
    });
    var catItems = Object.keys(byCat).map(function (name) {
      var info = D.catInfo('expense', name);
      return { label: name, value: byCat[name], color: info.color, icon: info.icon };
    }).sort(function (a, b) { return b.value - a.value; });
    var catTotal = catItems.reduce(function (a, b) { return a + b.value; }, 0);

    var donutHtml = '<div class="card-head"><div class="card-title">카테고리별 지출</div><span class="card-sub">' + catItems.length + '개 카테고리</span></div>';
    if (!catItems.length) {
      donutHtml += C.empty('이번 달 지출이 아직 없어요');
    } else {
      donutHtml += '<div class="donut-wrap">' + C.donut(catItems, '총 지출', U.compactWon(catTotal) + '원') + '<div class="donut-legend">' +
        catItems.slice(0, 7).map(function (it) {
          return '<div class="leg-row"><span class="leg-dot" style="background:' + it.color + '"></span><span class="leg-name">' + it.icon + ' ' + esc(it.label) + '</span><span class="leg-val">' + U.fmt(it.value) + '원</span><span class="leg-pct">' + (it.value / catTotal * 100).toFixed(0) + '%</span></div>';
        }).join('') +
        (catItems.length > 7 ? '<div class="leg-row"><span class="leg-dot" style="background:var(--muted)"></span><span class="leg-name">기타 ' + (catItems.length - 7) + '개</span></div>' : '') +
        '</div></div>';
    }
    document.getElementById('reportDonutCard').innerHTML = donutHtml;

    var barsHtml = '<div class="card-head"><div class="card-title">카테고리별 막대</div><span class="card-sub">지출 순</span></div>';
    if (!catItems.length) {
      barsHtml += C.empty('지출을 기록하면 막대 차트가 그려져요');
    } else {
      catItems.forEach(function (it) {
        barsHtml += '<div class="bud-row"><div class="bud-top"><div class="bud-name">' + it.icon + ' ' + esc(it.label) + '</div>' +
          '<div class="bud-amt"><b>' + U.fmt(it.value) + '</b>원 · ' + (it.value / catTotal * 100).toFixed(1) + '%</div></div>' +
          '<div class="pbar"><i style="width:' + Math.max(1.5, it.value / catItems[0].value * 100).toFixed(1) + '%;background:' + it.color + '"></i></div></div>';
      });
    }
    document.getElementById('reportCatCard').innerHTML = barsHtml;

    /* --- 일별 지출 (정산 기간 기준) --- */
    var todayNow = todayStr();
    var dayMap = {};
    tot.list.forEach(function (t) { if (t.type === 'expense') dayMap[t.date] = (dayMap[t.date] || 0) + t.amount; });
    var days = [];
    for (var d = 0; d < curDim; d++) {
      var ds = U.addDays(curRange.start, d);
      days.push({ day: U.parseYmd(ds).getDate(), axis: paydayVal() > 1 ? U.dateShort(ds) : String(U.parseYmd(ds).getDate()), value: dayMap[ds] || 0, label: U.dateShort(ds), isToday: ds === todayNow });
    }
    var daySum = days.reduce(function (a, b) { return a + b.value; }, 0);
    document.getElementById('reportDailyCard').innerHTML =
      '<div class="card-head"><div class="card-title">일별 지출 흐름</div><span class="card-sub">' + periodTitle(key) + (paydayVal() > 1 ? ' · ' + periodSub(key) : '') + ' · ' + days.filter(function (x) { return x.value > 0; }).length + '일 지출</span></div>' +
      (daySum > 0 ? C.dailyBars(days) : C.empty('이 기간 지출이 아직 없어요'));

    /* --- 차계부 유류비 · 연비 추이 --- */
    var logs = fuelStats();
    var months = [];
    for (var i = -5; i <= 0; i++) {
      var mk = U.monthAdd(key, i);
      var rngF = periodRangeOf(mk);
      var cost = 0, num = 0, den = 0;
      logs.forEach(function (l) {
        if (l.date < rngF.start || l.date > rngF.end) return;
        cost += l.amount;
        if (l.kmPerL && l.liters > 0) { num += l.deltaKm; den += l.liters; }
      });
      months.push({ key: mk, label: Number(mk.slice(5)) + '월', cost: cost, kmPerL: den > 0 ? num / den : null });
    }
    var fuelCard = '<div class="card-head"><div class="card-title">월별 유류비 · 연비 추이</div><span class="card-sub">최근 6개월</span></div>' +
      (logs.length ? C.fuelTrend(months) : C.empty('주유 기록을 넣으면 월별 유류비·연비 추이가 그려져요')) +
      (logs.length ? '<p class="hint" style="text-align:center">막대 = 월 유류비 · 주황 선 = 그 달 평균 실연비(' + effUnit() + ')</p>' : '');
    document.getElementById('reportFuelCard').innerHTML = fuelCard;

    /* --- 고정비 vs 변동비 --- */
    renderReportFixed(key);
    /* --- 소비 만족도 · 충동소비 --- */
    renderReportMood(key);
    /* --- 연간 대시보드 --- */
    renderReportAnnual(key);
  }

  function renderReportFixed(key) {
    var el = document.getElementById('reportFixedCard');
    if (!el) return;
    var fx = fixedStats(key);
    var fixedPct = fx.total > 0 ? (fx.fixed / fx.total) * 100 : 0;
    var prevRatio = (fx.prevFixed + fx.prevVariable) > 0 ? (fx.prevFixed / (fx.prevFixed + fx.prevVariable)) * 100 : 0;
    var diffRatio = fx.total > 0 ? (fixedPct - prevRatio) : 0;
    var html = '<div class="card-head"><div class="card-title">고정비 vs 변동비</div><span class="card-sub">' + periodTitle(key) + '</span></div>';
    if (!fx.total) {
      html += C.empty('지출을 기록하면 고정비·변동비 비중을 보여드려요');
      el.innerHTML = html; return;
    }
    html += '<div class="fx-total"><div><span class="fx-dot fixed"></span>고정비 <b>' + U.won(fx.fixed) + '</b> <small>' + Math.round(fixedPct) + '%</small></div>' +
      '<div><span class="fx-dot variable"></span>변동비 <b>' + U.won(fx.variable) + '</b> <small>' + Math.round(100 - fixedPct) + '%</small></div></div>' +
      '<div class="split-bar"><i class="fixed" style="width:' + fixedPct.toFixed(1) + '%"></i><i class="variable" style="width:' + (100 - fixedPct).toFixed(1) + '%"></i></div>' +
      '<div class="bud-meta"><span>고정비 ' + fx.countFixed + '건 · 변동비 ' + fx.countVariable + '건</span>' +
      '<span class="' + (diffRatio > 0 ? 'bud-state warn' : 'bud-state ok') + '">지난 기간 대비 고정비 비중 ' + (diffRatio >= 0 ? '+' : '') + diffRatio.toFixed(1) + '%p</span></div>' +
      '<div class="divider"></div>';
    fx.items.slice(0, 4).forEach(function (it) {
      html += '<div class="bud-row"><div class="bud-top"><div class="bud-name">' + it.icon + ' ' + esc(it.name) + '</div>' +
        '<div class="bud-amt"><b>' + U.fmt(it.amount) + '</b>원 · ' + (it.amount / fx.total * 100).toFixed(1) + '%</div></div>' +
        '<div class="pbar blue"><i style="width:' + Math.max(1.5, it.amount / fx.items[0].amount * 100).toFixed(1) + '%;background:' + it.color + '"></i></div></div>';
    });
    html += '<p class="hint">반복 고정지출·할부·주거/통신·교육 카테고리는 자동으로 고정비로 분류돼요. 빠른 입력에서 직접 바꿀 수도 있어요.</p>';
    el.innerHTML = html;
  }

  function renderReportMood(key) {
    var el = document.getElementById('reportMoodCard');
    if (!el) return;
    var ms = moodStats(key);
    var html = '<div class="card-head"><div class="card-title">소비 만족도 · 충동소비 체크</div><span class="card-sub">' + periodTitle(key) + '</span></div>';
    if (!ms.totalExpense) {
      html += C.empty('지출을 기록하면 만족도 분석을 보여드려요');
      el.innerHTML = html; return;
    }
    var taggedCount = ms.good.count + ms.neutral.count + ms.regret.count;
    if (!taggedCount) {
      html += '<div class="empty" style="padding:14px 8px"><span class="em-ico">😊</span>아직 만족도 태그가 없어요.<br>빠른 입력에서 😊 만족 · 😣 후회를 남겨 보세요.</div>';
      el.innerHTML = html; return;
    }
    var tTotal = Math.max(1, ms.taggedAmount);
    html += '<div class="mood-summary"><div class="mood-big regret"><div class="c-l">😣 후회·충동 소비</div><div class="c-v">' + U.won(ms.regret.amount) + '</div><div class="c-s">' + ms.regret.count + '건 · 지출의 ' + ms.regretRatio.toFixed(1) + '%</div></div>' +
      '<div class="mood-big good"><div class="c-l">😊 만족 소비</div><div class="c-v">' + U.won(ms.good.amount) + '</div><div class="c-s">' + ms.good.count + '건</div></div></div>' +
      '<div class="split-bar mood"><i class="m-good" style="width:' + (ms.good.amount / tTotal * 100).toFixed(1) + '%"></i><i class="m-neutral" style="width:' + (ms.neutral.amount / tTotal * 100).toFixed(1) + '%"></i><i class="m-regret" style="width:' + (ms.regret.amount / tTotal * 100).toFixed(1) + '%"></i></div>' +
      '<div class="mood-legend"><span><i class="fx-dot m-good"></i>😊 만족 ' + ms.good.count + '건 ' + U.compactWon(ms.good.amount) + '원</span>' +
      '<span><i class="fx-dot m-neutral"></i>😐 보통 ' + ms.neutral.count + '건 ' + U.compactWon(ms.neutral.amount) + '원</span>' +
      '<span><i class="fx-dot m-regret"></i>😣 후회 ' + ms.regret.count + '건 ' + U.compactWon(ms.regret.amount) + '원</span></div>';
    if (ms.regretByCat.length) {
      html += '<div class="divider"></div><div class="mini-label" style="margin-top:0">후회 소비가 많은 카테고리</div>';
      ms.regretByCat.slice(0, 3).forEach(function (it) {
        html += '<div class="cmp-line"><span>' + it.icon + ' ' + esc(it.name) + '</span><b>' + U.won(it.amount) + '</b></div>';
      });
    }
    if (ms.untagged.count) html += '<p class="hint">태그 없음 ' + ms.untagged.count + '건 (' + U.won(ms.untagged.amount) + ') · 태그된 지출 ' + taggedCount + '건 기준 분석</p>';
    el.innerHTML = html;
  }

  function renderReportAnnual(key) {
    var el = document.getElementById('reportAnnualCard');
    if (!el) return;
    var year = Number(String(key).slice(0, 4));
    var ys = yearStats(year);
    var html = '<div class="card-head"><div class="card-title">' + year + '년 연간 대시보드</div><span class="card-sub">' + ys.monthsWithData + '개월 데이터</span></div>';
    if (!ys.monthsWithData) {
      html += C.empty(year + '년 기록이 아직 없어요');
      el.innerHTML = html; return;
    }
    html += '<div class="cmp-grid annual-summary">' +
      '<div class="cmp-box"><div class="c-l">연간 수입</div><div class="c-v" style="color:var(--green)">' + U.compactWon(ys.income) + '원</div><div class="c-s">' + U.fmt(ys.income) + '원</div></div>' +
      '<div class="cmp-box"><div class="c-l">연간 지출</div><div class="c-v" style="color:var(--red)">' + U.compactWon(ys.expense) + '원</div><div class="c-s">' + U.fmt(ys.expense) + '원</div></div>' +
      '<div class="cmp-box main"><div class="c-l">순저축</div><div class="c-v" style="color:' + (ys.net >= 0 ? 'var(--green)' : 'var(--red)') + '">' + (ys.net >= 0 ? '+' : '−') + U.compactWon(Math.abs(ys.net)) + '원</div><div class="c-s">' + (ys.savingRate !== null ? '저축률 ' + ys.savingRate.toFixed(0) + '%' : '수입 없음') + '</div></div>' +
      '</div>' +
      C.annualBars(ys.months, key) +
      '<div class="cmp-rows">' +
      (ys.topMonth ? '<div class="cmp-line"><span>지출이 가장 많았던 달</span><b>' + ys.topMonth.label + ' · ' + U.won(ys.topMonth.expense) + '</b></div>' : '') +
      (ys.lowMonth ? '<div class="cmp-line"><span>지출이 가장 적었던 달</span><b>' + ys.lowMonth.label + ' · ' + U.won(ys.lowMonth.expense) + '</b></div>' : '') +
      '<div class="cmp-line"><span>월평균 지출 (' + ys.monthsWithData + '개월)</span><b>' + U.won(Math.round(ys.avgExpense)) + '</b></div>' +
      '</div><p class="hint" style="text-align:center">막대 = 월별 수입(초록)·지출(빨강) · 선 = 월 순저축</p>';
    el.innerHTML = html;
  }

  /* ============================================================
     렌더 — 설정
     ============================================================ */
  function renderSettings() {
    var theme = state.settings.theme;
    document.getElementById('settingsTheme').innerHTML =
      '<div class="card-head"><div class="card-title">화면 모드</div></div>' +
      '<div class="set-row"><div class="set-info"><div class="set-title">기본은 밝은 라이트 모드</div><div class="set-desc">어두운 곳에서만 다크 모드로 바꿔 보세요. 선택은 이 기기에 저장돼요.</div></div>' +
      '<div class="theme-opt"><button type="button" class="' + (theme !== 'dark' ? 'on' : '') + '" data-action="set-theme" data-theme="light">라이트</button>' +
      '<button type="button" class="' + (theme === 'dark' ? 'on' : '') + '" data-action="set-theme" data-theme="dark">다크</button></div></div>';

    /* 정산 주기 (월급일) */
    var pd = paydayVal();
    var pOpts = '';
    for (var dd = 1; dd <= 28; dd++) pOpts += '<option value="' + dd + '"' + (pd === dd ? ' selected' : '') + '>' + (dd === 1 ? '매월 1일 · 달력 월 기준' : '매월 ' + dd + '일 (월급일)') + '</option>';
    var curKeyNow = curMonthKey();
    var curRng = periodRangeOf(curKeyNow);
    document.getElementById('settingsPeriod').innerHTML =
      '<div class="card-head"><div class="card-title">정산 주기 · 월급일 기준</div></div>' +
      '<p class="set-desc" style="margin-bottom:8px">월급날을 정하면 그날부터 다음 달 월급날 전날까지를 한 정산 기간으로 묶어 총지출·예산·리포트를 계산해요. (1일 선택 = 일반 달력 월)</p>' +
      '<div class="set-row" style="padding-top:0"><div class="set-info"><div class="set-title">월급일 (정산 시작일)</div>' +
      '<div class="set-desc">현재 정산 기간: <b>' + curRng.start + ' ~ ' + curRng.end + '</b> (' + U.monthLabel(curKeyNow) + ' 정산)</div></div>' +
      '<div class="set-actions"><select class="input" id="paydaySelect" aria-label="월급일 선택" style="min-width:190px">' + pOpts + '</select></div></div>';

    /* 결제수단 관리 */
    var pays = payList();
    var payHtml = '<div class="card-head"><div class="card-title">결제수단 · 카드 관리</div>' +
      '<button type="button" class="btn btn-primary btn-xs" data-action="add-payment">＋ 결제수단 추가</button></div>' +
      '<p class="set-desc" style="margin-bottom:6px">카드별 월 실적 목표와 계좌·현금 기준 잔액을 설정하면 가계부에 달성 게이지와 현재 잔액이 표시돼요.</p>';
    pays.forEach(function (p) {
      var kind = D.paymentKindInfo(p.kind);
      var info = [];
      if (p.target > 0) info.push('월 실적 목표 ' + U.won(p.target));
      if (p.startBalance !== null && p.startBalance !== undefined && p.startBalance !== '') info.push('기준 잔액 ' + U.won(p.startBalance));
      payHtml += '<div class="rec-item pay-manage" data-payment-id="' + esc(p.id) + '">' +
        '<div class="rec-ico">' + esc(p.icon || kind.icon) + '</div>' +
        '<div class="rec-main"><div class="rec-name">' + esc(p.name) + ' <span class="badge">' + esc(kind.name) + '</span></div>' +
        '<div class="rec-sub">' + esc(info.length ? info.join(' · ') : '목표·잔액 미설정') + '</div></div>' +
        '<div class="rec-acts"><button type="button" class="mini-btn" data-action="edit-payment" data-id="' + esc(p.id) + '" aria-label="수정">✏️</button>' +
        '<button type="button" class="mini-btn" data-action="delete-payment" data-id="' + esc(p.id) + '" aria-label="삭제">🗑️</button></div></div>';
    });
    document.getElementById('settingsPayments').innerHTML = payHtml;

    var days = [0, 1, 3, 7];
    var has = state.settings.alertDays || [];
    document.getElementById('settingsAlerts').innerHTML =
      '<div class="card-head"><div class="card-title">사전 알림 설정</div></div>' +
      '<p class="set-desc" style="margin-bottom:8px">고정지출·구독·세금·보험 만기가 아래 일수 전에 되면 앱을 열 때 팝업으로 알려드려요. (당일 D-Day 포함)</p>' +
      '<div class="set-actions" style="margin-bottom:6px">' + days.map(function (d) {
        return '<button type="button" class="chip-toggle' + (has.indexOf(d) >= 0 ? ' on' : '') + '" data-action="toggle-alert-day" data-day="' + d + '">' + (d === 0 ? '당일' : d + '일 전') + '</button>';
      }).join('') + '</div>' +
      '<div class="set-row" style="border-bottom:none;padding-bottom:0"><div class="set-info"><div class="set-title">지금 알림 확인</div><div class="set-desc">등록된 고정지출·할부·자동차보험 만기 중 다가오는 항목을 바로 확인해요.</div></div>' +
      '<button type="button" class="btn btn-soft btn-sm" data-action="open-alerts">🔔 알림 열기</button></div>';

    // 템플릿
    var tplHtml = '<div class="card-head"><div class="card-title">자주 쓰는 내역 (템플릿)</div><span class="card-sub">' + state.templates.length + '개</span></div>';
    if (!state.templates.length) {
      tplHtml += '<p class="set-desc">빠른 입력 화면에서 ⋆「⭐ 저장」을 누르면 여기에 추가돼요.</p>';
    } else {
      state.templates.forEach(function (t) {
        var ci = D.catInfo(t.type, t.category);
        tplHtml += '<div class="rec-item"><div class="rec-ico">' + ci.icon + '</div><div class="rec-main"><div class="rec-name">' + esc(t.name) + '</div>' +
          '<div class="rec-sub">' + (D.TYPE_LABEL[t.type] || '지출') + ' · ' + esc(t.category) + ' · ' + esc(payInfoOf(t.payment).name) + (t.memo ? ' · ' + esc(t.memo) : '') + '</div></div>' +
          '<div class="rec-right"><div class="rec-amt">' + U.won(t.amount) + '</div></div>' +
          '<button type="button" class="mini-btn" data-action="delete-template" data-id="' + t.id + '" aria-label="템플릿 삭제">🗑️</button></div>';
      });
    }
    document.getElementById('settingsTemplates').innerHTML = tplHtml;

    document.getElementById('settingsData').innerHTML =
      '<div class="card-head"><div class="card-title">데이터 백업 · 복원</div></div>' +
      '<div class="set-row"><div class="set-info"><div class="set-title">JSON 전체 백업</div><div class="set-desc">모든 기록·예산·고정지출·차계부·설정을 파일 하나로 저장합니다.</div></div>' +
      '<div class="set-actions"><button type="button" class="btn btn-primary btn-sm" data-action="export-json">⬇️ JSON 백업</button></div></div>' +
      '<div class="set-row"><div class="set-info"><div class="set-title">JSON 복원</div><div class="set-desc">백업 파일을 불러와 되돌립니다. 지금 데이터는 백업 내용으로 바뀌어요.</div></div>' +
      '<div class="set-actions"><button type="button" class="btn btn-soft btn-sm" data-action="import-json">⬆️ JSON 복원</button></div></div>' +
      '<div class="set-row"><div class="set-info"><div class="set-title">엑셀 호환 CSV 내보내기</div><div class="set-desc">UTF-8 BOM 포함이라 엑셀에서 열어도 한글이 깨지지 않아요. (전체 내역 ' + state.transactions.length + '건)</div></div>' +
      '<div class="set-actions"><button type="button" class="btn btn-soft btn-sm" data-action="export-csv">📄 CSV 내보내기</button></div></div>' +
      '<div class="set-row"><div class="set-info"><div class="set-title">예시 데이터 체험</div><div class="set-desc">샘플 가계부·차계부 데이터로 모든 기능을 둘러봅니다. (지금 데이터는 사라져요)</div></div>' +
      '<div class="set-actions"><button type="button" class="btn btn-soft btn-sm" data-action="load-demo">🧪 예시 데이터</button></div></div>' +
      '<div class="set-row"><div class="set-info"><div class="set-title">내 데이터로 깔끔히 초기화</div><div class="set-desc">모든 기록을 지우고 빈 가계부로 새로 시작합니다.</div></div>' +
      '<div class="set-actions"><button type="button" class="btn btn-danger btn-sm" data-action="reset-blank">🧹 초기화</button></div></div>';

    document.getElementById('settingsAbout').innerHTML =
      '<div class="card-head"><div class="card-title">정보</div></div>' +
      '<b>스마트 가계부 · 차계부 올인원</b> v3.0.0<br>' +
      '💰 월급일 기준 정산 주기 · 💳 카드별 실적 게이지·계좌 잔액 · 🎯 목표 저축 트래커 · 📌 고정비/변동비 자동 분류 · 😊 소비 만족도·충동소비 분석 · 🔥 무지출 챌린지 · 📈 연간 대시보드까지.<br>' +
      '💬 카드·은행 결제 문자를 붙여넣으면 금액·날짜·할부·카테고리를 자동으로 인식해요.<br>' +
      '모든 기록은 이 기기 브라우저의 <b>localStorage</b>에만 저장되고 외부 서버로 전송되지 않습니다. 오프라인(PWA)에서도 열려요.<br>' +
      '앱처럼 쓰려면: 안드로이드 크롬 <b>⋮ → 홈 화면에 추가</b> · 아이폰 사파리 <b>공유 → 홈 화면에 추가</b>';
  }

  /* ============================================================
     공통 렌더
     ============================================================ */
  var VIEW_TITLES = { home: '스마트 가계부', ledger: '내역', car: '차계부', report: '리포트', settings: '더보기' };
  function renderNav() {
    document.querySelectorAll('.view').forEach(function (v) {
      v.classList.toggle('active', v.id === 'view-' + ui.view);
    });
    document.querySelectorAll('.tab, .side-item').forEach(function (b) {
      b.classList.toggle('active', b.dataset.view === ui.view);
    });
    var titleEl = document.getElementById('topTitle');
    if (titleEl) titleEl.textContent = VIEW_TITLES[ui.view] || '스마트 가계부';
    var moreBtn = document.getElementById('topSettingsBtn');
    if (moreBtn) moreBtn.classList.toggle('active', ui.view === 'settings');
    document.title = ui.view === 'home' ? '스마트 가계부 · 차계부 올인원' : (VIEW_TITLES[ui.view] || '스마트 가계부') + ' · 스마트 가계부';
  }
  function renderBell() {
    var alerts = getAlerts();
    var badge = document.getElementById('bellBadge');
    if (alerts.length) { badge.textContent = String(alerts.length); badge.classList.remove('hidden'); }
    else badge.classList.add('hidden');
  }
  function renderAll() {
    renderNav();
    renderBell();
    renderHome();
    renderLedger();
    renderCar();
    renderReport();
    renderSettings();
  }

  /* ============================================================
     토스트
     ============================================================ */
  function showToast(msg, actionLabel, actionFn, ms) {
    var el = document.getElementById('toast');
    var msgEl = document.getElementById('toastMsg');
    var actEl = document.getElementById('toastAction');
    msgEl.textContent = msg;
    toastFn = actionFn || null;
    if (actionLabel && actionFn) {
      actEl.textContent = actionLabel;
      actEl.classList.remove('hidden');
    } else {
      actEl.classList.add('hidden');
    }
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); toastFn = null; }, ms || 3600);
  }

  /* ============================================================
     모달
     ============================================================ */
  function openModal(html, opts) {
    opts = opts || {};
    var card = document.getElementById('modalCard');
    card.innerHTML = html;
    var ov = document.getElementById('modalOverlay');
    ov.classList.remove('hidden');
    ov.dataset.dismissible = opts.dismissible === false ? '0' : '1';
    document.body.style.overflow = 'hidden';
    confirmCb = null;
  }
  function closeModal() {
    document.getElementById('modalOverlay').classList.add('hidden');
    document.getElementById('modalCard').innerHTML = '';
    confirmCb = null;
    if (!ui.sheet) document.body.style.overflow = '';
  }
  function isModalOpen() { return !document.getElementById('modalOverlay').classList.contains('hidden'); }
  function modalHead(title, sub) {
    return '<div class="modal-head"><div><h3>' + title + '</h3>' + (sub ? '<p class="modal-sub">' + sub + '</p>' : '') + '</div>' +
      '<button type="button" class="icon-btn sm" data-action="modal-close" aria-label="닫기">✕</button></div>';
  }
  function openConfirm(opts) {
    openModal(
      modalHead(opts.title || '확인') +
      '<p style="font-size:13.5px;line-height:1.65;color:var(--text)">' + (opts.message || '') + '</p>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="modal-close">' + (opts.cancelLabel || '취소') + '</button>' +
      '<button type="button" class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-action="confirm-ok">' + (opts.confirmLabel || '확인') + '</button></div>'
    );
    confirmCb = opts.onConfirm || null;
  }

  /* ---------- 알림 모달 ---------- */
  function openAlertsModal() {
    var alerts = getAlerts();
    var today = todayStr();
    var ad = (state.settings.alertDays || []).slice().sort(function (a, b) { return a - b; });
    var sub = '오늘 ' + U.dateKo(today) + ' 기준 · 미리 알림 ' + (ad.length ? ad.map(function (d) { return d === 0 ? '당일' : d + '일 전'; }).join(' / ') : '없음');
    var html = modalHead('🔔 다가오는 결제 · 납부 알림', sub);
    if (!alerts.length) {
      html += '<div class="empty"><span class="em-ico">✨</span>지금은 미리 알려드릴 결제·납부가 없어요.<br>고정지출·구독·세금·보험 만기를 등록해 두면 여기에 떠요.</div>';
    } else {
      html += '<div class="alert-list">';
      alerts.forEach(function (a) {
        var ddCls = a.dday <= 0 ? 'd0' : a.dday <= 3 ? 'd3' : 'd7';
        var ddTxt = a.dday === 0 ? 'D-DAY' : a.dday > 0 ? 'D-' + a.dday : 'D+' + (-a.dday) + ' 지남';
        var dueTxt = U.dateKo(a.due);
        var subTxt = '';
        if (a.kind === 'recurring') {
          var r = state.recurring.filter(function (x) { return x.id === a.id; })[0];
          subTxt = (r ? cycleText(r) + ' · ' : '') + esc(a.category) + (a.amount > 0 ? ' · ' + U.won(a.amount) : '') + (a.memo ? ' · ' + esc(a.memo) : '');
        } else if (a.kind === 'installment') {
          subTxt = U.won(a.amount) + ' · ' + esc(a.memo || '');
        } else {
          subTxt = esc(a.memo || '');
        }
        html += '<div class="alert-row" data-alert-kind="' + a.kind + '" data-alert-id="' + esc(a.id) + '">' +
          '<div class="alert-ico">' + a.icon + '</div><div class="alert-main">' +
          '<div class="alert-name">' + esc(a.name) + ' <span class="dday ' + ddCls + '">' + ddTxt + '</span></div>' +
          '<div class="alert-sub">' + dueTxt + ' · ' + subTxt + '</div><div class="alert-acts">';
        if (a.kind === 'recurring') {
          html += '<button type="button" class="btn btn-primary btn-xs" data-action="alert-pay" data-id="' + a.id + '">✅ 납부 완료 · 가계부 기록</button>' +
            '<button type="button" class="btn btn-soft btn-xs" data-action="alert-dismiss" data-id="' + a.id + '">' + (a.cycle === 'yearly' ? '이번 해 끄기' : '이번 달 끄기') + '</button>';
        } else if (a.kind === 'installment') {
          html += '<button type="button" class="btn btn-soft btn-xs" data-action="alert-inst-ok" data-id="' + a.id + '">확인</button>';
        } else if (a.kind === 'insurance') {
          html += '<button type="button" class="btn btn-soft btn-xs" data-action="alert-ins-ok" data-id="' + esc(a.id) + '">갱신 확인 · 이번 해 끄기</button>';
        }
        html += '</div></div></div>';
      });
      html += '</div>';
    }
    html += '<div class="modal-foot"><button type="button" class="btn btn-soft" data-action="modal-close">나중에 확인</button></div>';
    openModal(html);
  }

  function findAlert(kind, id) {
    return getAlerts().filter(function (a) { return a.kind === kind && a.id === id; })[0] || null;
  }
  function completeRecurringAlert(r, period, mode) {
    var today = todayStr();
    snapshot();
    if (mode === 'pay') {
      var tx = {
        id: U.uid(), type: 'expense', date: today, time: nowHM(), amount: Number(r.amount) || 0,
        category: r.category, payment: r.payment, memo: r.name, source: 'recurring', recurringId: r.id
      };
      state.transactions.push(tx);
      r.paid = r.paid || {};
      r.paid[period] = { txId: tx.id, at: today };
      saveState(); renderAll();
      showToast(r.name + ' ' + U.won(r.amount) + ' 납부 완료 · 가계부에 기록했어요', '되돌리기', undoLast);
    } else {
      r.paid = r.paid || {};
      r.paid[period] = { txId: null, at: today };
      saveState(); renderAll();
      showToast(r.name + (r.cycle === 'yearly' ? ' 이번 해' : ' 이번 달') + ' 완료로 표시했어요', '되돌리기', undoLast);
    }
  }

  /* ---------- 예산 설정 모달 ---------- */
  function openBudgetModal() {
    var rows = D.CATEGORIES.expense.map(function (c, i) {
      var v = state.budgets[c.name] ? state.budgets[c.name] : '';
      return '<div class="form-row"><label class="mini-label" for="bud-input-' + i + '" style="margin-top:0">' + c.icon + ' ' + esc(c.name) + '</label>' +
        '<input class="input" id="bud-input-' + i + '" data-cat="' + esc(c.name) + '" type="text" inputmode="numeric" placeholder="0" value="' + (v ? U.fmt(v) : '') + '" autocomplete="off"></div>';
    }).join('');
    openModal(
      modalHead('🎯 카테고리별 월 예산', '매달 반복 적용되는 예산이에요 · 80% 주의 / 100% 초과 경고') +
      '<div class="form-grid-2">' + rows + '</div>' +
      '<p class="hint">비워두면 그 카테고리는 예산 미설정이에요. 금액은 원 단위로 입력하세요.</p>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="modal-close">취소</button>' +
      '<button type="button" class="btn btn-primary" data-action="save-budgets">예산 저장</button></div>'
    );
  }
  function saveBudgets() {
    var inputs = document.querySelectorAll('#modalCard input[data-cat]');
    var nb = {};
    inputs.forEach(function (inp) {
      var v = U.num(inp.value);
      if (v > 0) nb[inp.dataset.cat] = Math.round(v);
    });
    snapshot();
    state.budgets = nb;
    saveState(); closeModal(); renderAll();
    showToast('예산을 저장했어요');
  }

  /* ---------- 정산 주기(월급일) 변경 ---------- */
  function changePayday(val) {
    var pd = U.clampPayday(val);
    if (pd === paydayVal()) return;
    snapshot();
    state.settings.payday = pd;
    ui.month = curMonthKey();
    ui.selectedDate = todayStr();
    saveState(); renderAll();
    var r = periodRangeOf(ui.month);
    showToast(pd > 1 ? '월급일 ' + pd + '일 기준으로 정산 기간을 바꿨어요 (' + U.dateShort(r.start) + '~' + U.dateShort(r.end) + ')' : '달력 월 기준으로 되돌렸어요', '되돌리기', undoLast);
  }

  /* ---------- 결제수단(카드·계좌) 추가/수정 모달 ---------- */
  function openPaymentModal(p) {
    var isEdit = !!p;
    var kinds = D.PAYMENT_KINDS.map(function (k) {
      return '<option value="' + k.id + '"' + (isEdit && p.kind === k.id ? ' selected' : '') + '>' + k.icon + ' ' + k.name + '</option>';
    }).join('');
    openModal(
      modalHead(isEdit ? '✏️ 결제수단 수정' : '💳 결제수단 추가', '카드 실적 목표·계좌 기준 잔액을 넣으면 가계부에서 게이지와 잔액을 자동 계산해요') +
      '<input type="hidden" id="pId" value="' + (isEdit ? esc(p.id) : '') + '">' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="pName" style="margin-top:0">이름</label><input class="input" id="pName" type="text" placeholder="예: 삼성카드, 카카오뱅크 통장" maxlength="24" value="' + (isEdit ? esc(p.name) : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="pKind" style="margin-top:0">종류</label><select class="input" id="pKind">' + kinds + '</select></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="pIcon" style="margin-top:0">아이콘(이모지)</label><input class="input" id="pIcon" type="text" maxlength="4" placeholder="💳" value="' + esc(isEdit ? (p.icon || '') : '💳') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="pTarget" style="margin-top:0">월 실적 목표(원, 선택)</label><input class="input" id="pTarget" type="text" inputmode="numeric" placeholder="예: 500000" value="' + (isEdit && p.target ? U.fmt(p.target) : '') + '"></div></div>' +
      '<div class="form-row"><label class="mini-label" for="pBalance" style="margin-top:0">기준 잔액(원, 선택 · 계좌·현금 등)</label><input class="input" id="pBalance" type="text" inputmode="numeric" placeholder="비워두면 잔액을 표시하지 않아요" value="' + (isEdit && p.startBalance !== null && p.startBalance !== undefined ? U.fmt(p.startBalance) : '') + '"></div>' +
      '<p class="hint">기준 잔액은 기록을 시작한 시점의 잔액이에요. 이후 그 수단의 수입·지출을 반영해 현재 잔액을 자동 계산합니다.</p>' +
      '<div class="modal-foot">' + (isEdit ? '<button type="button" class="btn btn-ghost" data-action="delete-payment-from-modal" data-id="' + esc(p.id) + '" style="margin-right:auto;color:var(--red)">삭제</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-action="modal-close">취소</button><button type="button" class="btn btn-primary" data-action="save-payment">' + (isEdit ? '수정 저장' : '추가하기') + '</button></div>'
    );
  }
  function savePayment() {
    var id = document.getElementById('pId').value;
    var name = document.getElementById('pName').value.trim();
    var kind = document.getElementById('pKind').value;
    var icon = document.getElementById('pIcon').value.trim() || D.paymentKindInfo(kind).icon;
    var target = Math.max(0, Math.round(U.num(document.getElementById('pTarget').value)));
    var balRaw = document.getElementById('pBalance').value.trim();
    var startBalance = balRaw === '' ? null : Math.round(U.num(balRaw));
    if (!name) { showToast('결제수단 이름을 입력해 주세요'); return; }
    snapshot();
    if (id) {
      var p = state.payments.filter(function (x) { return x.id === id; })[0];
      if (p) Object.assign(p, { name: name, short: name.slice(0, 4), kind: kind, icon: icon, target: target, startBalance: startBalance });
      showToast('결제수단을 수정했어요');
    } else {
      state.payments.push({ id: 'pay-' + U.uid(), name: name, short: name.slice(0, 4), kind: kind, icon: icon, target: target, startBalance: startBalance });
      showToast('결제수단을 추가했어요');
    }
    saveState(); closeModal(); renderAll();
  }
  function deletePayment(id) {
    var p = state.payments.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    var used = state.transactions.filter(function (t) { return t.payment === id; }).length;
    if (used > 0) { showToast('이 결제수단을 쓰는 내역이 ' + used + '건 있어 삭제할 수 없어요'); return; }
    if (state.payments.length <= 1) { showToast('결제수단은 최소 1개는 있어야 해요'); return; }
    openConfirm({
      title: '결제수단 삭제',
      message: '<b>' + esc(p.name) + '</b> 결제수단을 삭제할까요?',
      confirmLabel: '삭제', danger: true,
      onConfirm: function () {
        snapshot();
        state.payments = state.payments.filter(function (x) { return x.id !== id; });
        saveState(); closeModal(); renderAll(); showToast('결제수단을 삭제했어요', '되돌리기', undoLast);
      }
    });
  }

  /* ---------- 목표 저축 모달 ---------- */
  function openGoalModal(g) {
    var isEdit = !!g;
    openModal(
      modalHead(isEdit ? '✏️ 목표 저축 수정' : '🎯 목표 저축 추가', '비상금·여행·차량유지비처럼 모으고 싶은 돈을 정해 보세요') +
      '<input type="hidden" id="gId" value="' + (isEdit ? esc(g.id) : '') + '">' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="gName" style="margin-top:0">목표 이름</label><input class="input" id="gName" type="text" placeholder="예: 비상금" maxlength="24" value="' + (isEdit ? esc(g.name) : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="gIcon" style="margin-top:0">아이콘(이모지)</label><input class="input" id="gIcon" type="text" maxlength="4" placeholder="🎯" value="' + esc(isEdit ? (g.icon || '🎯') : '🎯') + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="gTarget" style="margin-top:0">목표 금액(원)</label><input class="input" id="gTarget" type="text" inputmode="numeric" placeholder="예: 3000000" value="' + (isEdit && g.target ? U.fmt(g.target) : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="gSaved" style="margin-top:0">지금까지 모은 금액(원)</label><input class="input" id="gSaved" type="text" inputmode="numeric" placeholder="0" value="' + (isEdit && g.saved ? U.fmt(g.saved) : '') + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="gDeadline" style="margin-top:0">목표일 (선택)</label><input class="input" id="gDeadline" type="date" value="' + (isEdit ? esc(g.deadline || '') : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="gMemo" style="margin-top:0">메모 (선택)</label><input class="input" id="gMemo" type="text" placeholder="예: 월 30만원씩 적립" maxlength="40" value="' + (isEdit ? esc(g.memo || '') : '') + '"></div></div>' +
      '<div class="modal-foot">' + (isEdit ? '<button type="button" class="btn btn-ghost" data-action="delete-goal-from-modal" data-id="' + g.id + '" style="margin-right:auto;color:var(--red)">삭제</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-action="modal-close">취소</button><button type="button" class="btn btn-primary" data-action="save-goal">' + (isEdit ? '수정 저장' : '목표 추가') + '</button></div>'
    );
  }
  function saveGoal() {
    var id = document.getElementById('gId').value;
    var name = document.getElementById('gName').value.trim();
    var icon = document.getElementById('gIcon').value.trim() || '🎯';
    var target = Math.round(U.num(document.getElementById('gTarget').value));
    var saved = Math.round(U.num(document.getElementById('gSaved').value));
    var deadline = document.getElementById('gDeadline').value;
    var memo = document.getElementById('gMemo').value.trim();
    if (!name) { showToast('목표 이름을 입력해 주세요'); return; }
    if (target <= 0) { showToast('목표 금액을 입력해 주세요'); return; }
    snapshot();
    if (id) {
      var g = state.goals.filter(function (x) { return x.id === id; })[0];
      if (g) Object.assign(g, { name: name, icon: icon, target: target, saved: Math.max(0, saved), deadline: deadline, memo: memo });
      showToast('목표를 수정했어요');
    } else {
      state.goals.push({ id: 'goal-' + U.uid(), name: name, icon: icon, target: target, saved: Math.max(0, saved), deadline: deadline, memo: memo });
      showToast('목표를 추가했어요 · 차곡차곡 모아 보세요');
    }
    saveState(); closeModal(); renderAll();
  }
  function deleteGoal(id) {
    var g = state.goals.filter(function (x) { return x.id === id; })[0];
    if (!g) return;
    openConfirm({
      title: '목표 삭제',
      message: '<b>' + esc(g.name) + '</b> 목표를 삭제할까요?<br>이미 가계부에 기록된 적립 내역은 남아 있어요.',
      confirmLabel: '삭제', danger: true,
      onConfirm: function () {
        snapshot();
        state.goals = state.goals.filter(function (x) { return x.id !== id; });
        saveState(); closeModal(); renderAll(); showToast('목표를 삭제했어요', '되돌리기', undoLast);
      }
    });
  }
  function openGoalContributeModal(g) {
    openModal(
      modalHead('＋ ' + (g.icon || '🎯') + ' ' + esc(g.name) + ' 적립', '지금 ' + U.won(g.saved) + ' / 목표 ' + U.won(g.target)) +
      '<input type="hidden" id="gcId" value="' + g.id + '">' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="gcAmount" style="margin-top:0">적립 금액(원)</label><input class="input" id="gcAmount" type="text" inputmode="numeric" placeholder="예: 300000"></div>' +
      '<div class="form-row"><label class="mini-label" for="gcDate" style="margin-top:0">날짜</label><input class="input" id="gcDate" type="date" value="' + todayStr() + '"></div></div>' +
      '<label class="sms-check" style="display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.5"><input type="checkbox" id="gcTx" checked style="width:18px;height:18px;margin-top:2px;accent-color:var(--primary)"><span>가계부에 <b>이체(저축/투자)</b>로도 기록할게요<br><small style="color:var(--muted)">수입·지출 합계에는 잡히지 않는 계좌 이동으로 남아요.</small></span></label>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="modal-close">취소</button>' +
      '<button type="button" class="btn btn-primary" data-action="save-goal-contrib">적립하기</button></div>'
    );
  }
  function saveGoalContrib() {
    var id = document.getElementById('gcId').value;
    var g = state.goals.filter(function (x) { return x.id === id; })[0];
    if (!g) return;
    var amount = Math.round(U.num(document.getElementById('gcAmount').value));
    var date = document.getElementById('gcDate').value || todayStr();
    var alsoTx = document.getElementById('gcTx') && document.getElementById('gcTx').checked;
    if (amount <= 0) { showToast('적립 금액을 입력해 주세요'); return; }
    snapshot();
    g.saved = (Number(g.saved) || 0) + amount;
    if (alsoTx) {
      state.transactions.push({
        id: U.uid(), type: 'transfer', date: date, time: nowHM(), amount: amount, category: '저축/투자', payment: 'account',
        memo: '목표 적립 · ' + g.name, source: 'manual', goalId: g.id
      });
    }
    saveState(); closeModal();
    ui.month = U.periodKeyOf(date, paydayVal()); ui.selectedDate = date;
    renderAll();
    showToast(U.won(amount) + ' 적립 완료 · ' + g.name + ' ' + Math.round(Math.min(100, g.saved / (g.target || 1) * 100)) + '% 달성', '되돌리기', undoLast);
  }

  /* ---------- 고정지출 추가/수정 모달 ---------- */
  function openRecurringModal(r) {
    r = r || null;
    var cats = D.CATEGORIES.expense.map(function (c) { return '<option value="' + esc(c.name) + '"' + (r && r.category === c.name ? ' selected' : '') + '>' + c.icon + ' ' + esc(c.name) + '</option>'; }).join('');
    var pays = payList().map(function (p) { return '<option value="' + esc(p.id) + '"' + (r && r.payment === p.id ? ' selected' : '') + '>' + esc(p.icon || '💳') + ' ' + esc(p.name) + '</option>'; }).join('');
    var types = D.RECURRING_TYPES.map(function (t) { return '<option value="' + t.id + '"' + (r && r.type === t.id ? ' selected' : '') + '>' + t.icon + ' ' + t.name + '</option>'; }).join('');
    var months = ''; for (var m = 1; m <= 12; m++) months += '<option value="' + m + '"' + (r && Number(r.month) === m ? ' selected' : '') + '>' + m + '월</option>';
    var isYearly = r && r.cycle === 'yearly';
    openModal(
      modalHead((r ? '✏️ 고정지출 수정' : '🔔 고정지출 · 구독 · 세금 등록'), '등록하면 다가오는 납부일을 D-Day로 미리 알려드려요') +
      '<input type="hidden" id="rId" value="' + (r ? r.id : '') + '">' +
      '<div class="form-row"><label class="mini-label" for="rName" style="margin-top:0">이름</label><input class="input" id="rName" type="text" placeholder="예: 통신비, 넷플릭스, 자동차세" maxlength="30" value="' + esc(r ? r.name : '') + '"></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="rType" style="margin-top:0">종류</label><select class="input" id="rType">' + types + '</select></div>' +
      '<div class="form-row"><label class="mini-label" for="rAmount" style="margin-top:0">금액(원)</label><input class="input" id="rAmount" type="text" inputmode="numeric" placeholder="0" value="' + (r ? U.fmt(r.amount) : '') + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="rCategory" style="margin-top:0">카테고리</label><select class="input" id="rCategory">' + cats + '</select></div>' +
      '<div class="form-row"><label class="mini-label" for="rPay" style="margin-top:0">결제수단</label><select class="input" id="rPay">' + pays + '</select></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="rCycle" style="margin-top:0">주기</label><select class="input" id="rCycle"><option value="monthly"' + (!isYearly ? ' selected' : '') + '>매월</option><option value="yearly"' + (isYearly ? ' selected' : '') + '>매년 (세금·보험)</option></select></div>' +
      '<div class="form-row"><label class="mini-label" for="rDay" style="margin-top:0">결제일 (1~31)</label><input class="input" id="rDay" type="number" min="1" max="31" value="' + (r ? r.day : 25) + '"></div></div>' +
      '<div class="form-row' + (isYearly ? '' : ' hidden') + '" id="rMonthWrap"><label class="mini-label" for="rMonth" style="margin-top:0">몇 월인가요?</label><select class="input" id="rMonth">' + months + '</select></div>' +
      '<div class="form-row"><label class="mini-label" for="rMemo" style="margin-top:0">메모 (선택)</label><input class="input" id="rMemo" type="text" placeholder="예: 매월 25일 자동이체" maxlength="40" value="' + esc(r ? (r.memo || '') : '') + '"></div>' +
      '<div class="modal-foot">' + (r ? '<button type="button" class="btn btn-ghost" data-action="delete-recurring-from-modal" data-id="' + r.id + '" style="margin-right:auto;color:var(--red)">삭제</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-action="modal-close">취소</button><button type="button" class="btn btn-primary" data-action="save-recurring">' + (r ? '수정 저장' : '등록하기') + '</button></div>'
    );
  }
  function saveRecurring() {
    var id = document.getElementById('rId').value;
    var name = document.getElementById('rName').value.trim();
    var amount = Math.round(U.num(document.getElementById('rAmount').value));
    var type = document.getElementById('rType').value;
    var category = document.getElementById('rCategory').value;
    var payment = document.getElementById('rPay').value;
    var cycle = document.getElementById('rCycle').value;
    var day = Math.max(1, Math.min(31, Math.round(U.num(document.getElementById('rDay').value)) || 1));
    var month = Number(document.getElementById('rMonth').value) || 1;
    var memo = document.getElementById('rMemo').value.trim();
    if (!name) { showToast('이름을 입력해 주세요'); return; }
    if (amount <= 0) { showToast('금액을 입력해 주세요'); return; }
    snapshot();
    if (id) {
      var r = state.recurring.filter(function (x) { return x.id === id; })[0];
      if (r) Object.assign(r, { name: name, amount: amount, type: type, category: category, payment: payment, cycle: cycle, day: day, month: month, memo: memo });
      showToast('고정지출을 수정했어요');
    } else {
      state.recurring.push({ id: U.uid(), name: name, amount: amount, type: type, category: category, payment: payment, cycle: cycle, day: day, month: month, memo: memo, active: true, paid: {} });
      showToast('고정지출을 등록했어요 · 미리 알림으로 챙겨드릴게요');
    }
    saveState(); closeModal(); renderAll();
  }

  function openRecurringDoneModal(r) {
    var today = todayStr();
    var info = recurringDue(r, today);
    var period = info ? info.period : (r.cycle === 'yearly' ? String(U.parseYmd(today).getFullYear()) : curMonthKey());
    var periodLabel = r.cycle === 'yearly' ? period + '년' : Number(period.slice(5)) + '월';
    openModal(
      modalHead('✅ ' + esc(r.name) + ' 완료 처리', periodLabel + ' 납부 ' + U.won(r.amount) + ' · ' + cycleText(r)) +
      '<p style="font-size:13px;color:var(--muted);line-height:1.65">가계부에 지출로 자동 기록하면서 완료 처리할까요?<br>이미 직접 가계부에 기록했다면 <b>완료로만 표시</b>를 눌러 주세요.</p>' +
      '<div class="modal-foot" style="flex-wrap:wrap">' +
      '<button type="button" class="btn btn-ghost" data-action="modal-close">취소</button>' +
      '<button type="button" class="btn btn-soft" data-action="rec-dismiss" data-id="' + r.id + '" data-period="' + period + '">완료로만 표시</button>' +
      '<button type="button" class="btn btn-primary" data-action="rec-pay" data-id="' + r.id + '" data-period="' + period + '">가계부에 기록하고 완료</button>' +
      '</div>'
    );
  }

  /* ---------- 차 프로필 모달 ---------- */
  function openCarProfileModal() {
    var c = state.car;
    var fuels = Object.keys(D.FUEL_TYPES).map(function (k) {
      var f = D.FUEL_TYPES[k];
      return '<option value="' + k + '"' + (c.fuelType === k ? ' selected' : '') + '>' + f.icon + ' ' + f.name + '</option>';
    }).join('');
    openModal(
      modalHead('🚗 내 차 프로필', '실연비·소모품 게이지 계산에 사용돼요') +
      '<div class="form-row"><label class="mini-label" for="cpfModel" style="margin-top:0">차종</label><input class="input" id="cpfModel" type="text" placeholder="예: 현대 쏘나타 디 엣지" maxlength="40" value="' + esc(c.model) + '"></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="cpfPlate" style="margin-top:0">번호판 메모</label><input class="input" id="cpfPlate" type="text" placeholder="예: 부산 12가 3456" maxlength="30" value="' + esc(c.plate) + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="cpfFuel" style="margin-top:0">유종</label><select class="input" id="cpfFuel">' + fuels + '</select></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="cpfOdo" style="margin-top:0">현재 누적 주행거리(km)</label><input class="input" id="cpfOdo" type="text" inputmode="numeric" placeholder="0" value="' + (c.odometer ? U.fmt(c.odometer) : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="cpfTire" style="margin-top:0">타이어 규격</label><input class="input" id="cpfTire" type="text" placeholder="예: 235/45R18 98V" maxlength="30" value="' + esc(c.tireSpec) + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="cpfInsEnd" style="margin-top:0">자동차보험 만기일</label><input class="input" id="cpfInsEnd" type="date" value="' + esc(c.insuranceEnd || '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="cpfInsCompany" style="margin-top:0">보험사 (선택)</label><input class="input" id="cpfInsCompany" type="text" placeholder="예: 삼성화재" maxlength="20" value="' + esc(c.insuranceCompany || '') + '"></div></div>' +
      '<div class="form-row"><label class="mini-label" for="cpfMemo" style="margin-top:0">메모 (선택)</label><input class="input" id="cpfMemo" type="text" placeholder="예: 엔진오일은 합성유로 교체" maxlength="60" value="' + esc(c.memo || '') + '"></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="modal-close">취소</button>' +
      '<button type="button" class="btn btn-primary" data-action="save-car-profile">저장</button></div>'
    );
  }
  function saveCarProfile() {
    snapshot();
    var c = state.car;
    c.model = document.getElementById('cpfModel').value.trim();
    c.plate = document.getElementById('cpfPlate').value.trim();
    c.fuelType = document.getElementById('cpfFuel').value;
    var odo = Math.round(U.num(document.getElementById('cpfOdo').value));
    var maxLogOdo = state.car.fuelLogs.reduce(function (a, l) { return Math.max(a, Number(l.odometer) || 0); }, 0);
    c.odometer = Math.max(odo, maxLogOdo);
    c.tireSpec = document.getElementById('cpfTire').value.trim();
    c.insuranceEnd = document.getElementById('cpfInsEnd').value;
    c.insuranceCompany = document.getElementById('cpfInsCompany').value.trim();
    c.memo = document.getElementById('cpfMemo').value.trim();
    saveState(); closeModal(); renderAll();
    showToast('내 차 정보를 저장했어요');
  }

  /* ---------- 주유 기록 모달 ---------- */
  function openFuelModal() {
    var ft = D.fuelInfo(state.car.fuelType);
    var pays0 = payList();
    var defaultPay = pays0.some(function (p) { return p.id === 'credit'; }) ? 'credit' : pays0[0].id;
    var pays = pays0.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === defaultPay ? ' selected' : '') + '>' + esc(p.icon || '💳') + ' ' + esc(p.name) + '</option>'; }).join('');
    var odoDefault = Number(state.car.odometer) || 0;
    openModal(
      modalHead(ft.icon + ' ' + ft.fillLabel + ' 기록 추가', '저장하면 가계부의 교통/차량 지출로 자동 기록돼요 (이중 입력 없음)') +
      '<div class="form-grid-2">' +
        '<div class="form-row"><label class="mini-label" for="fDate" style="margin-top:0">날짜</label><input class="input" id="fDate" type="date" value="' + todayStr() + '"></div>' +
        '<div class="form-row"><label class="mini-label" for="fOdo" style="margin-top:0">누적 주행거리(km)</label><input class="input" id="fOdo" type="text" inputmode="numeric" placeholder="예: 120650" value="' + (odoDefault ? String(odoDefault) : '') + '"></div>' +
      '</div>' +
      '<div class="form-grid-2">' +
        '<div class="form-row"><label class="mini-label" for="fAmount" style="margin-top:0">' + ft.fillLabel + ' 금액(원)</label><input class="input" id="fAmount" type="text" inputmode="numeric" placeholder="예: 60000"></div>' +
        '<div class="form-row"><label class="mini-label" for="fUnit" style="margin-top:0">단가(' + ft.priceUnit + ')</label><input class="input" id="fUnit" type="text" inputmode="decimal" placeholder="예: 1690"></div>' +
      '</div>' +
      '<div class="form-grid-2">' +
        '<div class="form-row"><label class="mini-label" for="fLiters" style="margin-top:0">' + (ft.unit === 'kWh' ? '충전량(kWh)' : '주유량(L)') + '</label><input class="input" id="fLiters" type="text" inputmode="decimal" placeholder="금액·단가 넣으면 자동 계산"></div>' +
        '<div class="form-row"><label class="mini-label" for="fPay" style="margin-top:0">결제수단</label><select class="input" id="fPay">' + pays + '</select></div>' +
      '</div>' +
      '<div class="form-row"><label class="mini-label" for="fStation" style="margin-top:0">주유소/충전소 메모 (선택)</label><input class="input" id="fStation" type="text" placeholder="예: GS칼텍스 셀프" maxlength="30"></div>' +
      '<div class="sheet-preview" id="fuelPreview"></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="modal-close">취소</button>' +
      '<button type="button" class="btn btn-primary" data-action="save-fuel">저장 · 가계부 연동</button></div>'
    );
    updateFuelPreview();
  }
  function round2(n) { return Math.round(n * 100) / 100; }
  function recalcFuel(src) {
    var aEl = document.getElementById('fAmount'), uEl = document.getElementById('fUnit'), lEl = document.getElementById('fLiters');
    if (!aEl || !uEl || !lEl) return;
    var a = U.num(aEl.value), u = U.num(uEl.value), l = U.num(lEl.value);
    if (src === 'fAmount') {
      if (a > 0 && u > 0) { lEl.value = String(round2(a / u)); }
      else if (a > 0 && l > 0 && u <= 0) { uEl.value = String(Math.round(a / l)); }
    } else if (src === 'fUnit') {
      if (a > 0 && u > 0) { lEl.value = String(round2(a / u)); }
      else if (u > 0 && l > 0 && a <= 0) { aEl.value = String(Math.round(u * l)); }
    } else if (src === 'fLiters') {
      if (a > 0 && l > 0) { uEl.value = String(Math.round(a / l)); }
      else if (u > 0 && l > 0 && a <= 0) { aEl.value = String(Math.round(u * l)); }
    }
    updateFuelPreview();
  }
  function updateFuelPreview() {
    var el = document.getElementById('fuelPreview');
    if (!el) return;
    var ft = D.fuelInfo(state.car.fuelType);
    var date = (document.getElementById('fDate') && document.getElementById('fDate').value) || todayStr();
    var odo = U.num(document.getElementById('fOdo').value);
    var amount = U.num(document.getElementById('fAmount').value);
    var unit = U.num(document.getElementById('fUnit').value);
    var liters = U.num(document.getElementById('fLiters').value);
    var prev = prevFuelBefore(date, odo);
    var html = '';
    if (prev && odo > prev.odometer) {
      var delta = odo - prev.odometer;
      var li = liters > 0 ? liters : (unit > 0 && amount > 0 ? amount / unit : 0);
      html += '직전 기록(' + U.dateShort(prev.date) + ' · ' + U.fmt(prev.odometer) + 'km) 대비 <b>+' + U.fmt(delta) + 'km</b>';
      if (li > 0) html += '<br>예상 실연비 <span class="good">' + (delta / li).toFixed(1) + ' ' + effUnit() + '</span>' + (amount > 0 ? ' · <b>' + Math.round(amount / delta) + '원/km</b>' : '') + ' · ' + round2(li) + ft.unit;
    } else if (prev) {
      html += '직전 기록은 <b>' + U.fmt(prev.odometer) + 'km (' + U.dateKo(prev.date) + ')</b>예요.<br>그보다 큰 누적 주행거리를 입력하면 실연비를 자동 계산해요.';
    } else {
      html += '첫 ' + ft.fillLabel + ' 기록이에요. 다음 기록부터 실연비·km당 유류비를 자동 계산해요.';
    }
    el.innerHTML = html;
  }
  function saveFuel() {
    var ft = D.fuelInfo(state.car.fuelType);
    var date = document.getElementById('fDate').value || todayStr();
    var odometer = Math.round(U.num(document.getElementById('fOdo').value));
    var amount = Math.round(U.num(document.getElementById('fAmount').value));
    var unitPrice = U.num(document.getElementById('fUnit').value);
    var liters = U.num(document.getElementById('fLiters').value);
    var station = document.getElementById('fStation').value.trim();
    var payment = document.getElementById('fPay').value;
    if (amount <= 0) { showToast('금액을 입력해 주세요'); return; }
    if (liters <= 0 && unitPrice > 0) liters = round2(amount / unitPrice);
    if (liters <= 0) { showToast('주유량(L) 또는 단가를 입력해 주세요'); return; }
    if (unitPrice <= 0) unitPrice = Math.round(amount / liters);
    if (odometer < 0) odometer = 0;
    snapshot();
    var logId = 'fuel-' + U.uid();
    var tx = {
      id: U.uid(), type: 'expense', date: date, time: nowHM(), amount: amount, category: '교통/차량', payment: payment,
      memo: (ft.unit === 'kWh' ? '충전' : '주유') + (station ? ' · ' + station : ''), source: 'car', carKind: 'fuel', refId: logId
    };
    state.transactions.push(tx);
    state.car.fuelLogs.push({ id: logId, date: date, odometer: odometer, amount: amount, unitPrice: unitPrice, liters: liters, fullTank: true, memo: station, txId: tx.id });
    if (odometer > (Number(state.car.odometer) || 0)) state.car.odometer = odometer;
    saveState(); closeModal(); ui.selectedDate = date; ui.month = U.periodKeyOf(date, paydayVal()); ui.carTab = 'fuel'; renderAll();
    showToast('주유 기록 저장 · 가계부 교통/차량에 자동 반영했어요');
  }

  /* ---------- 정비 등 기록 모달 ---------- */
  function openServiceModal() {
    var kinds = D.SERVICE_KINDS.map(function (k) { return '<option value="' + k.id + '">' + k.icon + ' ' + k.name + '</option>'; }).join('');
    var pays = payList().map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === 'credit' ? ' selected' : '') + '>' + esc(p.icon || '💳') + ' ' + esc(p.name) + '</option>'; }).join('');
    var cons = '<option value="">연동 안 함</option>' + state.car.consumables.map(function (c) { return '<option value="' + c.id + '">' + (c.icon || '🔧') + ' ' + esc(c.name) + '</option>'; }).join('');
    openModal(
      modalHead('🔧 정비 · 세차 · 통행료 기록', '저장하면 가계부의 교통/차량 지출로 자동 기록돼요') +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="sKind" style="margin-top:0">종류</label><select class="input" id="sKind">' + kinds + '</select></div>' +
      '<div class="form-row"><label class="mini-label" for="sDate" style="margin-top:0">날짜</label><input class="input" id="sDate" type="date" value="' + todayStr() + '"></div></div>' +
      '<div class="form-row"><label class="mini-label" for="sItem" style="margin-top:0">항목명</label><input class="input" id="sItem" type="text" placeholder="예: 엔진오일 교환, 셀프 세차, 하이패스 충전" maxlength="40"></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="sAmount" style="margin-top:0">금액(원)</label><input class="input" id="sAmount" type="text" inputmode="numeric" placeholder="0"></div>' +
      '<div class="form-row"><label class="mini-label" for="sOdo" style="margin-top:0">주행거리(km, 선택)</label><input class="input" id="sOdo" type="text" inputmode="numeric" placeholder="예: 120230"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="sPay" style="margin-top:0">결제수단</label><select class="input" id="sPay">' + pays + '</select></div>' +
      '<div class="form-row" id="sConsWrap"><label class="mini-label" for="sConsumable" style="margin-top:0">소모품 교체 반영</label><select class="input" id="sConsumable">' + cons + '</select></div></div>' +
      '<div class="form-row"><label class="mini-label" for="sMemo" style="margin-top:0">메모 (선택)</label><input class="input" id="sMemo" type="text" placeholder="예: 합성유 교체, 광복동 셀프세차장" maxlength="50"></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="modal-close">취소</button>' +
      '<button type="button" class="btn btn-primary" data-action="save-service">저장 · 가계부 연동</button></div>'
    );
    updateServiceConsWrap();
  }
  function updateServiceConsWrap() {
    var k = document.getElementById('sKind'); var w = document.getElementById('sConsWrap');
    if (k && w) w.classList.toggle('hidden', k.value !== 'maintenance');
  }
  function saveService() {
    var kind = document.getElementById('sKind').value;
    var item = document.getElementById('sItem').value.trim() || D.serviceKindInfo(kind).name;
    var date = document.getElementById('sDate').value || todayStr();
    var amount = Math.round(U.num(document.getElementById('sAmount').value));
    var odo = Math.round(U.num(document.getElementById('sOdo').value));
    var payment = document.getElementById('sPay').value;
    var memo = document.getElementById('sMemo').value.trim();
    var consId = (document.getElementById('sConsumable') && kind === 'maintenance') ? document.getElementById('sConsumable').value : '';
    if (amount <= 0) { showToast('금액을 입력해 주세요'); return; }
    snapshot();
    var svcId = 'svc-' + U.uid();
    var tx = {
      id: U.uid(), type: 'expense', date: date, time: nowHM(), amount: amount, category: '교통/차량', payment: payment,
      memo: item + (memo ? ' · ' + memo : ''), source: 'car', carKind: kind, refId: svcId
    };
    state.transactions.push(tx);
    state.car.services.push({ id: svcId, kind: kind, item: item, date: date, odometer: odo, amount: amount, payment: payment, memo: memo, txId: tx.id, consumableId: consId || null });
    if (odo > (Number(state.car.odometer) || 0)) state.car.odometer = odo;
    if (consId) {
      var c = state.car.consumables.filter(function (x) { return x.id === consId; })[0];
      if (c) { c.lastDate = date; c.lastKm = odo > 0 ? odo : (Number(state.car.odometer) || 0); }
    }
    saveState(); closeModal(); ui.selectedDate = date; ui.month = U.periodKeyOf(date, paydayVal()); ui.carTab = 'service'; renderAll();
    showToast('정비 기록 저장 · 가계부 교통/차량에 자동 반영했어요' + (consId ? ' · 소모품 교체일도 갱신' : ''));
  }

  /* ---------- 소모품 모달 ---------- */
  function openConsumableModal(c) {
    var isEdit = !!c;
    var odo = Number(state.car.odometer) || 0;
    openModal(
      modalHead(isEdit ? '🔩 소모품 항목 수정' : '🔩 소모품 항목 추가', '주기(km·개월)와 마지막 교체 시점을 기준으로 남은 수명을 계산해요') +
      '<input type="hidden" id="kId" value="' + (isEdit ? c.id : '') + '">' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="kName" style="margin-top:0">항목 이름</label><input class="input" id="kName" type="text" placeholder="예: 냉각수" maxlength="30" value="' + (isEdit ? esc(c.name) : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="kIcon" style="margin-top:0">아이콘(이모지)</label><input class="input" id="kIcon" type="text" placeholder="🔧" maxlength="4" value="' + (isEdit ? esc(c.icon || '🔧') : '🔧') + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="kIntervalKm" style="margin-top:0">교체 주기(km)</label><input class="input" id="kIntervalKm" type="text" inputmode="numeric" placeholder="예: 10000" value="' + (isEdit ? (c.intervalKm || '') : '10000') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="kIntervalMonths" style="margin-top:0">교체 주기(개월)</label><input class="input" id="kIntervalMonths" type="text" inputmode="numeric" placeholder="예: 12" value="' + (isEdit ? (c.intervalMonths || '') : '12') + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="kLastDate" style="margin-top:0">마지막 교체일</label><input class="input" id="kLastDate" type="date" value="' + (isEdit ? esc(c.lastDate || '') : todayStr()) + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="kLastKm" style="margin-top:0">마지막 교체 시 km</label><input class="input" id="kLastKm" type="text" inputmode="numeric" placeholder="예: 120230" value="' + (isEdit ? (c.lastKm != null ? c.lastKm : '') : (odo || '')) + '"></div></div>' +
      '<div class="form-row"><label class="mini-label" for="kNote" style="margin-top:0">메모 (선택)</label><input class="input" id="kNote" type="text" placeholder="예: 합성유 기준" maxlength="40" value="' + (isEdit ? esc(c.note || '') : '') + '"></div>' +
      '<div class="modal-foot">' + (isEdit ? '<button type="button" class="btn btn-ghost" data-action="delete-consumable" data-id="' + c.id + '" style="margin-right:auto;color:var(--red)">삭제</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-action="modal-close">취소</button><button type="button" class="btn btn-primary" data-action="save-consumable">저장</button></div>'
    );
  }
  function saveConsumable() {
    var id = document.getElementById('kId').value;
    var name = document.getElementById('kName').value.trim();
    var icon = document.getElementById('kIcon').value.trim() || '🔧';
    var intervalKm = Math.round(U.num(document.getElementById('kIntervalKm').value));
    var intervalMonths = Math.round(U.num(document.getElementById('kIntervalMonths').value));
    var lastDate = document.getElementById('kLastDate').value;
    var lastKmRaw = document.getElementById('kLastKm').value.trim();
    var lastKm = lastKmRaw === '' ? null : Math.round(U.num(lastKmRaw));
    var note = document.getElementById('kNote').value.trim();
    if (!name) { showToast('항목 이름을 입력해 주세요'); return; }
    if (intervalKm <= 0 && intervalMonths <= 0) { showToast('교체 주기(km 또는 개월)를 입력해 주세요'); return; }
    snapshot();
    if (id) {
      var c = state.car.consumables.filter(function (x) { return x.id === id; })[0];
      if (c) Object.assign(c, { name: name, icon: icon, intervalKm: intervalKm, intervalMonths: intervalMonths, lastDate: lastDate, lastKm: lastKm, note: note });
      showToast('소모품 항목을 수정했어요');
    } else {
      state.car.consumables.push({ id: U.uid(), name: name, icon: icon, intervalKm: intervalKm, intervalMonths: intervalMonths, lastDate: lastDate, lastKm: lastKm, note: note, custom: true });
      showToast('소모품 항목을 추가했어요');
    }
    saveState(); closeModal(); renderAll();
  }

  /* ============================================================
     빠른 입력 시트
     ============================================================ */
  function openQuick(opts) {
    opts = opts || {};
    var tx = opts.tx || null;
    var tpl = opts.template || null;
    var type = tx ? tx.type : (tpl ? tpl.type : (opts.type || 'expense'));
    var cats = D.CATEGORIES[type].map(function (c) { return c.name; });
    var cat = tx ? tx.category : (tpl && D.CATEGORIES[tpl.type].some(function (c) { return c.name === tpl.category; }) ? tpl.category : cats[0]);
    if (tx && !cats.length) cat = '';
    var paysAll = payList();
    var defPay = paysAll.some(function (p) { return p.id === 'credit'; }) ? 'credit' : paysAll[0].id;
    var pay = tx ? (tx.payment || defPay) : (tpl ? (tpl.payment || defPay) : defPay);
    if (!paysAll.some(function (p) { return p.id === pay; })) pay = defPay;
    ui.sheet = {
      mode: tx ? 'edit' : 'add',
      id: tx ? tx.id : null,
      type: type,
      category: cat,
      payment: pay,
      amountStr: tx ? String(tx.amount) : (tpl ? String(tpl.amount || '') : ''),
      date: tx ? tx.date : (opts.date || todayStr()),
      time: tx ? (tx.time || '') : nowHM(),
      installment: 1,
      fixed: tx ? isFixedTx(tx) : suggestFixed(cat),
      mood: tx ? (tx.mood || '') : '',
      memo: tx ? (tx.memo || '') : (tpl ? (tpl.memo || '') : ''),
      tx: tx || null
    };
    if (ui.sheet.payment !== 'credit' || ui.sheet.type !== 'expense') ui.sheet.installment = 1;

    document.getElementById('sheetTitle').textContent = tx ? '내역 수정' : '빠른 입력';
    document.getElementById('sheetTemplatesWrap').classList.toggle('hidden', !!tx);
    document.getElementById('sheetTemplates').innerHTML = templateChipsHTML();
    document.getElementById('sheetAmount').value = ui.sheet.amountStr ? U.fmt(U.num(ui.sheet.amountStr)) : '';
    document.getElementById('sheetDate').value = ui.sheet.date;
    document.getElementById('sheetTime').value = ui.sheet.time;
    document.getElementById('sheetMemo').value = ui.sheet.memo;
    document.getElementById('saveTemplateBtn').classList.toggle('hidden', !!tx);
    // 할부 옵션
    var sel = document.getElementById('sheetInstallment');
    var opt = '<option value="1">일시불</option>';
    for (var m = 2; m <= 12; m++) opt += '<option value="' + m + '">' + m + '개월 할부</option>';
    sel.innerHTML = opt;
    sel.value = '1';
    var note = document.getElementById('sheetEditNote');
    if (tx) {
      var n = '수정 중인 내역: ' + U.dateKo(tx.date) + ' · ' + U.won(tx.amount);
      if (tx.installment) n += ' · 💳 ' + tx.installment.months + '개월 할부 ' + tx.installment.index + '/' + tx.installment.months + '회차 (이 회차만 수정돼요. 전체 삭제는 🗑️에서)';
      if (tx.source === 'car') n += ' · 🚗 차계부 연동 내역이에요.';
      if (tx.source === 'recurring') n += ' · 🔁 고정지출 연동 내역이에요.';
      note.textContent = n;
      note.classList.remove('hidden');
    } else {
      note.classList.add('hidden');
    }
    document.getElementById('sheetKeypad').classList.add('hidden');
    document.getElementById('keypadToggle').classList.remove('on');
    updateSheetUI();
    document.getElementById('sheetOverlay').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeSheet() {
    document.getElementById('sheetOverlay').classList.add('hidden');
    ui.sheet = null;
    if (!isModalOpen()) document.body.style.overflow = '';
  }

  function renderSheetCats() {
    var s = ui.sheet; if (!s) return;
    var list = D.CATEGORIES[s.type];
    document.getElementById('sheetCats').innerHTML = list.map(function (c) {
      return '<button type="button" class="cat-btn' + (c.name === s.category ? ' active' : '') + '" data-cat="' + esc(c.name) + '" aria-pressed="' + (c.name === s.category) + '"><span class="ci">' + c.icon + '</span><span class="cl">' + esc(c.name) + '</span></button>';
    }).join('');
  }
  function renderSheetPays() {
    var s = ui.sheet; if (!s) return;
    document.getElementById('sheetPays').innerHTML = payList().map(function (p) {
      return '<button type="button" class="pay-btn' + (p.id === s.payment ? ' active' : '') + '" data-pay="' + esc(p.id) + '" aria-pressed="' + (p.id === s.payment) + '"><span class="pi">' + esc(p.icon || '💳') + '</span><span>' + esc(p.name) + '</span></button>';
    }).join('');
  }
  function updateSheetUI() {
    var s = ui.sheet; if (!s) return;
    document.querySelectorAll('#sheetTypeSeg .seg-btn').forEach(function (b) { b.classList.toggle('active', b.dataset.type === s.type); });
    renderSheetCats();
    renderSheetPays();
    var editing = s.mode === 'edit';
    var isExp = s.type === 'expense';
    // 이체는 결제수단 숨김 (수입은 계좌 등 결제수단 유지)
    var showPays = s.type !== 'transfer';
    document.getElementById('sheetPays').style.display = showPays ? '' : 'none';
    var payLabel = document.getElementById('sheetPays').previousElementSibling;
    if (payLabel && payLabel.classList.contains('mini-label')) payLabel.style.display = showPays ? '' : 'none';
    // 할부: 지출 + 신용카드 + 신규 입력일 때만
    var showInstall = isExp && s.payment === 'credit' && !editing;
    document.getElementById('sheetInstallRow').classList.toggle('hidden', !showInstall);
    // 고정비/변동비 · 소비 만족도 (지출일 때만)
    var fxRow = document.getElementById('sheetFixedRow');
    if (fxRow) {
      fxRow.classList.toggle('hidden', !isExp);
      document.querySelectorAll('#sheetFixedChips [data-fixed]').forEach(function (b) {
        b.classList.toggle('on', (b.dataset.fixed === 'fixed') === !!s.fixed);
      });
    }
    var moodRow = document.getElementById('sheetMoodRow');
    if (moodRow) {
      moodRow.classList.toggle('hidden', !isExp);
      document.querySelectorAll('#sheetMoodChips [data-mood]').forEach(function (b) {
        b.classList.toggle('on', b.dataset.mood === s.mood);
      });
    }
    var sel = document.getElementById('sheetInstallment');
    sel.value = String(s.installment || 1);
    var hint = document.getElementById('sheetInstallHint');
    var amt = U.num(s.amountStr);
    if (s.installment > 1 && amt > 0) {
      var base = Math.floor(amt / s.installment);
      var rem = amt - base * s.installment;
      hint.innerHTML = '매달 <b>' + U.won(base) + (rem ? ' (+ 마지막 달 ' + U.won(rem) + ')' : '') + '</b>씩 ' + s.installment + '개월 · 첫 회차 ' + s.date + ', 마지막 ' + U.addMonths(s.date, s.installment - 1) + '에 자동 기록돼요.';
    } else if (s.installment > 1) {
      hint.textContent = '금액을 입력하면 매달 나눠지는 금액을 보여드려요.';
    } else {
      hint.textContent = '';
    }
    // 저장 버튼 라벨
    var saveBtn = document.getElementById('sheetSaveBtn');
    if (editing) saveBtn.textContent = '수정 저장';
    else {
      var tl = D.TYPE_LABEL[s.type] || '내역';
      saveBtn.textContent = amt > 0 ? (s.installment > 1 ? s.installment + '개월 할부로 ' + tl + ' 저장' : tl + ' ' + U.won(amt) + ' 저장') : tl + ' 저장하기';
    }
  }

  function sheetSetAmountDigits(digits) {
    if (!ui.sheet) return;
    digits = String(digits).replace(/[^0-9]/g, '').slice(0, 10);
    ui.sheet.amountStr = digits;
    var inp = document.getElementById('sheetAmount');
    inp.value = digits ? U.fmt(U.num(digits)) : '';
    updateSheetUI();
  }

  function applyTemplateToSheet(tplId) {
    var tpl = state.templates.filter(function (t) { return t.id === tplId; })[0];
    if (!tpl) return;
    if (!ui.sheet) openQuick({ template: tpl });
    else {
      var s = ui.sheet;
      s.type = tpl.type; s.category = tpl.category; s.payment = tpl.payment || 'credit';
      s.amountStr = String(tpl.amount || ''); s.memo = tpl.memo || '';
      s.installment = 1;
      if (s.mode === 'add') { s.fixed = suggestFixed(s.category); s.mood = ''; }
      if (!payList().some(function (p) { return p.id === s.payment; })) s.payment = payList()[0].id;
      document.getElementById('sheetAmount').value = s.amountStr ? U.fmt(U.num(s.amountStr)) : '';
      document.getElementById('sheetMemo').value = s.memo;
      updateSheetUI();
    }
  }

  function saveTemplateFromSheet() {
    var s = ui.sheet; if (!s) return;
    var amt = U.num(s.amountStr);
    if (amt <= 0) { showToast('금액을 먼저 입력해 주세요'); return; }
    snapshot();
    var tpl = { id: U.uid(), name: (s.memo || s.category).slice(0, 16), type: s.type, category: s.category, payment: s.payment, amount: Math.round(amt), memo: s.memo || s.category };
    state.templates.push(tpl);
    saveState();
    document.getElementById('sheetTemplates').innerHTML = templateChipsHTML();
    renderHome();
    showToast('자주 쓰는 내역에 저장했어요 · 다음부터 원클릭 입력');
  }

  function saveSheet() {
    var s = ui.sheet; if (!s) return;
    var amt = Math.round(U.num(s.amountStr));
    if (amt <= 0) { showToast('금액을 입력해 주세요'); return; }
    if (!s.date) { showToast('날짜를 확인해 주세요'); return; }
    if (!s.category) { showToast('카테고리를 선택해 주세요'); return; }
    snapshot();
    if (s.mode === 'edit') {
      var tx = state.transactions.filter(function (t) { return t.id === s.id; })[0];
      if (tx) {
        tx.type = s.type; tx.category = s.category; tx.payment = s.payment; tx.amount = amt;
        tx.date = s.date; tx.time = s.time || tx.time; tx.memo = s.memo;
        if (s.type === 'expense') { tx.fixed = !!s.fixed; tx.mood = s.mood || ''; }
        else { delete tx.fixed; delete tx.mood; }
      }
      saveState(); closeSheet(); ui.month = U.periodKeyOf(s.date, paydayVal()); ui.selectedDate = s.date; renderAll();
      showToast('내역을 수정했어요', '되돌리기', undoLast);
      return;
    }
    var inst = (s.type === 'expense' && s.payment === 'credit') ? Math.max(1, Math.min(12, Number(s.installment) || 1)) : 1;
    var count = 0;
    if (inst > 1) {
      var groupId = 'inst-' + U.uid();
      var base = Math.floor(amt / inst);
      var rem = amt - base * inst;
      for (var i = 0; i < inst; i++) {
        var a = base + (i === inst - 1 ? rem : 0);
        state.transactions.push({
          id: U.uid(), type: 'expense', date: U.addMonths(s.date, i), time: s.time || nowHM(), amount: a,
          category: s.category, payment: s.payment, memo: s.memo, source: 'manual', fixed: !!s.fixed, mood: s.mood || '',
          installment: { groupId: groupId, months: inst, index: i + 1, total: amt }
        });
        count++;
      }
    } else {
      var newTx = {
        id: U.uid(), type: s.type, date: s.date, time: s.time || nowHM(), amount: amt,
        category: s.category, payment: s.type === 'transfer' ? 'account' : s.payment, memo: s.memo, source: 'manual'
      };
      if (s.type === 'expense') { newTx.fixed = !!s.fixed; newTx.mood = s.mood || ''; }
      state.transactions.push(newTx);
      count = 1;
    }
    saveState(); closeSheet();
    ui.month = U.periodKeyOf(s.date, paydayVal()); ui.selectedDate = s.date; renderAll();
    if (inst > 1) showToast(inst + '개월 할부로 ' + inst + '건을 자동 기록했어요 · 매달 ' + U.won(Math.floor(amt / inst)), '되돌리기', undoLast);
    else showToast(U.won(amt) + ' ' + (D.TYPE_LABEL[s.type] || '내역') + ' 저장 완료', '되돌리기', undoLast);
  }

  /* ============================================================
     삭제 · 수정 동작
     ============================================================ */
  function removeTxData(tx, wholeGroup) {
    snapshot();
    if (tx.installment && wholeGroup) {
      state.transactions = state.transactions.filter(function (t) { return !t.installment || t.installment.groupId !== tx.installment.groupId; });
      state.dismissedInstallments = state.dismissedInstallments.filter(function (id) { return id !== tx.id; });
    } else {
      state.transactions = state.transactions.filter(function (t) { return t.id !== tx.id; });
      state.dismissedInstallments = state.dismissedInstallments.filter(function (id) { return id !== tx.id; });
    }
    if (tx.source === 'car') {
      var beforeFuel = state.car.fuelLogs.length, beforeSvc = state.car.services.length;
      state.car.fuelLogs = state.car.fuelLogs.filter(function (l) { return l.txId !== tx.id && l.id !== tx.refId; });
      state.car.services = state.car.services.filter(function (sv) { return sv.txId !== tx.id && sv.id !== tx.refId; });
      if (beforeFuel !== state.car.fuelLogs.length || beforeSvc !== state.car.services.length) {
        var maxOdo = state.car.fuelLogs.reduce(function (a, l) { return Math.max(a, Number(l.odometer) || 0); }, 0);
        if (maxOdo > 0) state.car.odometer = maxOdo;
      }
    }
    if (tx.source === 'recurring') {
      state.recurring.forEach(function (r) {
        if (!r.paid) return;
        Object.keys(r.paid).forEach(function (k) { if (r.paid[k] && r.paid[k].txId === tx.id) delete r.paid[k]; });
      });
    }
    saveState(); renderAll();
    showToast('삭제했어요', '되돌리기', undoLast);
  }
  function requestDeleteTx(id) {
    var tx = state.transactions.filter(function (t) { return t.id === id; })[0];
    if (!tx) return;
    if (tx.installment) {
      openModal(
        modalHead('💳 할부 내역 삭제', U.won(tx.amount) + ' · ' + esc(tx.memo || tx.category)) +
        '<p style="font-size:13px;color:var(--muted);line-height:1.65">이 내역은 <b>' + tx.installment.months + '개월 할부 ' + tx.installment.index + '/' + tx.installment.months + '회차</b>예요.<br>이 회차만 삭제할지, 할부 전체를 삭제할지 골라주세요.</p>' +
        '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="modal-close">취소</button>' +
        '<button type="button" class="btn btn-soft" data-action="del-one" data-id="' + tx.id + '">이 회차만 삭제</button>' +
        '<button type="button" class="btn btn-danger" data-action="del-group" data-id="' + tx.id + '">할부 전체 삭제</button></div>'
      );
      return;
    }
    var extra = '';
    if (tx.source === 'car') extra = '<br><b>🚗 차계부 기록과 연결된 지출</b>이라 주유/정비 기록도 함께 삭제돼요.';
    if (tx.source === 'recurring') extra = '<br><b>🔁 고정지출</b> 완료 기록도 함께 해제돼요.';
    openConfirm({
      title: '내역 삭제',
      message: '<b>' + esc(tx.memo || tx.category) + '</b> · ' + U.won(tx.amount) + ' (' + U.dateKo(tx.date) + ') 내역을 삭제할까요?' + extra,
      confirmLabel: '삭제', danger: true,
      onConfirm: function () { removeTxData(tx, false); }
    });
  }

  function deleteFuelLog(id) {
    var log = state.car.fuelLogs.filter(function (l) { return l.id === id; })[0];
    if (!log) return;
    openConfirm({
      title: '주유 기록 삭제',
      message: '<b>' + U.dateKo(log.date) + ' · ' + U.won(log.amount) + '</b> 주유 기록을 삭제할까요?<br>가계부의 교통/차량 지출도 함께 삭제돼요.',
      confirmLabel: '삭제', danger: true,
      onConfirm: function () {
        snapshot();
        state.car.fuelLogs = state.car.fuelLogs.filter(function (l) { return l.id !== id; });
        if (log.txId) state.transactions = state.transactions.filter(function (t) { return t.id !== log.txId; });
        var maxOdo = state.car.fuelLogs.reduce(function (a, l) { return Math.max(a, Number(l.odometer) || 0); }, 0);
        if (maxOdo > 0) state.car.odometer = maxOdo;
        saveState(); renderAll(); showToast('주유 기록과 연결된 지출을 삭제했어요', '되돌리기', undoLast);
      }
    });
  }
  function deleteService(id) {
    var sv = state.car.services.filter(function (s) { return s.id === id; })[0];
    if (!sv) return;
    openConfirm({
      title: '정비 기록 삭제',
      message: '<b>' + esc(sv.item || D.serviceKindInfo(sv.kind).name) + ' · ' + U.won(sv.amount) + '</b> 기록을 삭제할까요?<br>가계부의 교통/차량 지출도 함께 삭제돼요.',
      confirmLabel: '삭제', danger: true,
      onConfirm: function () {
        snapshot();
        state.car.services = state.car.services.filter(function (s) { return s.id !== id; });
        if (sv.txId) state.transactions = state.transactions.filter(function (t) { return t.id !== sv.txId; });
        saveState(); renderAll(); showToast('정비 기록과 연결된 지출을 삭제했어요', '되돌리기', undoLast);
      }
    });
  }
  function deleteRecurring(id) {
    var r = state.recurring.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    openConfirm({
      title: '고정지출 삭제',
      message: '<b>' + esc(r.name) + ' (' + U.won(r.amount) + ' · ' + cycleText(r) + ')</b>을 삭제할까요?<br>이미 가계부에 기록된 지출은 남아 있어요.',
      confirmLabel: '삭제', danger: true,
      onConfirm: function () {
        snapshot();
        state.recurring = state.recurring.filter(function (x) { return x.id !== id; });
        saveState(); closeModal(); renderAll(); showToast('고정지출을 삭제했어요', '되돌리기', undoLast);
      }
    });
  }
  function deleteConsumable(id) {
    var c = state.car.consumables.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    openConfirm({
      title: '소모품 항목 삭제',
      message: '<b>' + esc(c.name) + '</b> 항목을 삭제할까요?',
      confirmLabel: '삭제', danger: true,
      onConfirm: function () {
        snapshot();
        state.car.consumables = state.car.consumables.filter(function (x) { return x.id !== id; });
        saveState(); closeModal(); renderAll(); showToast('소모품 항목을 삭제했어요', '되돌리기', undoLast);
      }
    });
  }
  function consDone(id) {
    var c = state.car.consumables.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    snapshot();
    c.lastDate = todayStr();
    c.lastKm = Number(state.car.odometer) || 0;
    saveState(); renderAll();
    showToast(c.name + ' 교체 완료 처리 · 오늘 · ' + U.fmt(c.lastKm) + 'km 기준으로 다시 계산했어요', '되돌리기', undoLast);
  }

  /* ============================================================
     파일 내보내기 / 복원
     ============================================================ */
  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 800);
  }
  function todayCompact() { return todayStr().replace(/-/g, ''); }
  function exportJSON() {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json;charset=utf-8' });
    downloadBlob(blob, 'money-backup-' + todayCompact() + '.json');
    showToast('JSON 백업 파일을 내려받았어요');
  }
  function csvCell(v) {
    v = String(v == null ? '' : v);
    if (/[",\r\n]/.test(v)) return '"' + v.replace(/"/g, '""') + '"';
    return v;
  }
  function exportCSV() {
    var rows = state.transactions.slice().sort(sortTxAsc);
    var header = ['날짜', '시간', '구분', '카테고리', '결제수단', '금액(원)', '할부', '메모', '출처', '차계부연동'];
    var lines = [header];
    rows.forEach(function (t) {
      var src = t.source === 'car' ? '차계부' : t.source === 'recurring' ? '고정지출' : '직접입력';
      var inst = t.installment ? t.installment.months + '개월 ' + t.installment.index + '/' + t.installment.months : '';
      lines.push([
        t.date, t.time || '', D.TYPE_LABEL[t.type] || t.type, t.category || '',
        t.type === 'expense' ? payInfoOf(t.payment).name : '', Number(t.amount) || 0, inst, t.memo || '',
        src, t.source === 'car' ? 'Y' : 'N'
      ]);
    });
    var csv = '\uFEFF' + lines.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'money-transactions-' + todayCompact() + '.csv');
    showToast('CSV 파일을 내려받았어요 · 엑셀에서 바로 열려요 (' + rows.length + '건)');
  }
  function handleRestoreFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var obj = JSON.parse(String(reader.result));
        if (!obj || typeof obj !== 'object' || !Array.isArray(obj.transactions)) throw new Error('bad format');
        snapshot();
        state = normalizeState(obj);
        saveState(); applyTheme(state.settings.theme);
        ui.month = curMonthKey(); ui.selectedDate = todayStr();
        renderAll();
        showToast('백업을 복원했어요 · 기록 ' + state.transactions.length + '건', '되돌리기', undoLast);
      } catch (e) {
        showToast('백업 파일을 읽지 못했어요. 이 앱에서 내려받은 JSON인지 확인해 주세요');
      }
      var inp = document.getElementById('restoreFile'); inp.value = '';
    };
    reader.readAsText(file, 'utf-8');
  }

  function resetToBlank() {
    var theme = state.settings.theme;
    snapshot();
    state = D.freshState();
    state.settings.theme = theme;
    state.demo = false;
    saveState(); closeModal(); closeSheet();
    ui.month = curMonthKey(); ui.selectedDate = todayStr(); ui.view = 'home'; ui.ledgerFilter = 'all'; ui.carTab = 'fuel';
    renderAll();
    showToast('깔끔하게 초기화했어요 · 첫 기록을 추가해 보세요', '되돌리기', undoLast);
  }
  function loadDemo() {
    snapshot();
    var theme = state.settings.theme;
    state = D.buildDemoData();
    state.settings.theme = theme;
    saveState(); closeModal(); closeSheet();
    ui.month = curMonthKey(); ui.selectedDate = todayStr(); ui.view = 'home'; ui.ledgerFilter = 'all'; ui.carTab = 'fuel';
    renderAll();
    showToast('예시 데이터를 불러왔어요 · 모든 기능을 둘러보세요', '되돌리기', undoLast);
  }

  /* ============================================================
     내비게이션
     ============================================================ */
  function switchView(v) {
    if (['home', 'ledger', 'car', 'report', 'settings'].indexOf(v) < 0) return;
    ui.view = v;
    renderAll();
    try { window.scrollTo({ top: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, 0); }
  }
  function changeMonth(delta) {
    ui.month = U.monthAdd(ui.month, delta);
    if (ui.month === curMonthKey()) ui.selectedDate = todayStr();
    else ui.selectedDate = ui.month + '-01';
    renderAll();
  }
  function goToday() {
    ui.month = curMonthKey();
    ui.selectedDate = todayStr();
    renderAll();
  }

  /* ============================================================
     💬 결제 문자 붙여넣기 자동 인식
     ============================================================ */
  var SMS_EXAMPLE = [
    '[Web발신] 신한카드(1234) 승인 김*성 18,500원 일시불 12/18 19:20 스타벅스 광복점',
    '삼성카드 승인 125,000원 3개월 12/18 14:10 SK에너지 주유소',
    '[KB국민카드] 12/18 12:30 32,000원 롯데마트 광복점 승인',
    '[입출금] 입금 3,200,000원 급여',
    '[입출금] 출금 55,000원 통신비',
    '[신한카드] 승인취소 18,500원 12/18 19:22 스타벅스 광복점'
  ].join('\n');

  function isSmsOpen() {
    var ov = document.getElementById('smsOverlay');
    return !!ov && !ov.classList.contains('hidden');
  }
  function openSmsModal() {
    closeSheet();
    clearTimeout(smsState.timer);
    smsState.items = [];
    smsState.raw = '';
    var ti = document.getElementById('smsInput');
    if (ti) ti.value = '';
    renderSmsResult();
    document.getElementById('smsOverlay').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }
  function closeSmsModal() {
    var ov = document.getElementById('smsOverlay');
    if (ov) ov.classList.add('hidden');
    clearTimeout(smsState.timer);
    if (!ui.sheet && !isModalOpen()) document.body.style.overflow = '';
  }
  function autoSmsCategory(memo, type) {
    var cat = (window.SmsParser && window.SmsParser.suggestCategory) ? window.SmsParser.suggestCategory(memo, type, '') : '';
    var list = D.CATEGORIES[type] || D.CATEGORIES.expense;
    for (var i = 0; i < list.length; i++) if (list[i].name === cat) return cat;
    return list[0].name;
  }
  function parseSmsInput() {
    clearTimeout(smsState.timer);
    var ti = document.getElementById('smsInput');
    var text = ti ? ti.value : '';
    smsState.raw = text;
    var parsed = (window.SmsParser && text.trim()) ? window.SmsParser.parse(text, { now: new Date() }) : [];
    smsState.items = parsed.map(function (p, i) {
      var list = D.CATEGORIES[p.type] || D.CATEGORIES.expense;
      var cat = p.category;
      if (!list.some(function (c) { return c.name === cat; })) cat = list[0].name;
      return {
        idx: i, raw: p.raw, cancelled: !!p.cancelled, type: p.type, amount: p.amount, date: p.date, time: p.time,
        category: cat, payment: (function () { var pl = payList(); return pl.some(function (x) { return x.id === p.payment; }) ? p.payment : (pl.some(function (x) { return x.id === 'credit'; }) ? 'credit' : pl[0].id); })(), payLabel: p.payLabel || '', installment: p.installment || 1,
        memo: p.memo || '', fuel: !!p.fuel, fuelReg: false, checked: !p.cancelled,
        origPayment: p.payment, origCategory: cat
      };
    });
    renderSmsResult();
  }
  function scheduleSmsParse() {
    clearTimeout(smsState.timer);
    smsState.timer = setTimeout(parseSmsInput, 320);
  }
  function smsCardHTML(it, i) {
    var ci = D.catInfo(it.type, it.category);
    var cats = (D.CATEGORIES[it.type] || []).map(function (c) {
      return '<option value="' + esc(c.name) + '"' + (c.name === it.category ? ' selected' : '') + '>' + c.icon + ' ' + esc(c.name) + '</option>';
    }).join('');
    var pays = payList().map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (p.id === it.payment ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    }).join('');
    var instOpts = '<option value="1"' + (Number(it.installment) <= 1 ? ' selected' : '') + '>일시불</option>';
    for (var m = 2; m <= 24; m++) {
      instOpts += '<option value="' + m + '"' + (Number(it.installment) === m ? ' selected' : '') + '>' + m + '개월 할부</option>';
    }
    var instOn = it.type === 'expense' && it.payment === 'credit';
    var tags = '';
    if (it.payLabel) tags += '<span class="badge blue">💳 ' + esc(it.payLabel) + '</span>';
    if (it.cancelled) tags += '<span class="badge due">취소 문자 · 자동 제외</span>';
    else tags += '<span class="badge ok">' + ci.icon + ' ' + esc(it.category) + ' 자동 추천</span>';
    if (it.installment > 1) tags += '<span class="badge violet">💳 ' + it.installment + '개월 할부</span>';
    if (it.fuel) tags += '<span class="badge warn">⛽ 주유</span>';
    return '<div class="sms-card' + (it.checked ? '' : ' off') + '" data-sms-idx="' + i + '">' +
      '<div class="sms-card-head">' +
        '<label class="sms-check"><input type="checkbox" data-sms-idx="' + i + '" data-sms-field="checked"' + (it.checked ? ' checked' : '') + ' aria-label="이 내역 선택"></label>' +
        '<span class="sms-cat-ico">' + ci.icon + '</span>' +
        '<input class="input sms-memo" type="text" data-sms-idx="' + i + '" data-sms-field="memo" value="' + esc(it.memo) + '" maxlength="60" aria-label="가맹점·메모">' +
        '<button type="button" class="mini-btn" data-action="sms-remove" data-idx="' + i + '" aria-label="이 항목 빼기">✕</button>' +
      '</div>' +
      '<div class="sms-tags">' + tags + '</div>' +
      '<div class="sms-grid">' +
        '<label class="sms-field"><span>구분</span><select class="input" data-sms-idx="' + i + '" data-sms-field="type">' +
          '<option value="expense"' + (it.type === 'expense' ? ' selected' : '') + '>💸 지출</option>' +
          '<option value="income"' + (it.type === 'income' ? ' selected' : '') + '>💰 수입</option></select></label>' +
        '<label class="sms-field"><span>금액(원)</span><input class="input" type="text" inputmode="numeric" data-sms-idx="' + i + '" data-sms-field="amount" value="' + U.fmt(it.amount) + '" aria-label="금액"></label>' +
        '<label class="sms-field"><span>카테고리</span><select class="input" data-sms-idx="' + i + '" data-sms-field="category">' + cats + '</select></label>' +
        '<label class="sms-field"><span>결제수단</span><select class="input" data-sms-idx="' + i + '" data-sms-field="payment"' + (it.type === 'income' ? ' disabled' : '') + '>' + pays + '</select></label>' +
        '<label class="sms-field"><span>날짜</span><input class="input" type="date" data-sms-idx="' + i + '" data-sms-field="date" value="' + esc(it.date) + '"></label>' +
        '<label class="sms-field"><span>시간</span><input class="input" type="time" data-sms-idx="' + i + '" data-sms-field="time" value="' + esc(it.time || '') + '"></label>' +
        '<label class="sms-field"><span>할부</span><select class="input" data-sms-idx="' + i + '" data-sms-field="installment"' + (instOn ? '' : ' disabled') + '>' + instOpts + '</select></label>' +
      '</div>' +
      (it.fuel && it.type === 'expense' ? '<label class="sms-fuel"><input type="checkbox" data-sms-idx="' + i + '" data-sms-field="fuelReg"' + (it.fuelReg ? ' checked' : '') + '><span>⛽ 차계부 주유로도 등록 <small>· ' + (Number(it.installment) > 1 ? '할부 대신 단일 주유 기록으로 등록' : '누적 km는 차계부 현재값') + '</small></span></label>' : '') +
      '<div class="sms-raw">원문: ' + esc(it.raw) + '</div>' +
    '</div>';
  }
  function renderSmsResult() {
    var box = document.getElementById('smsResult');
    if (!box) return;
    if (!smsState.raw || !String(smsState.raw).trim()) {
      box.innerHTML = '<div class="empty" style="padding:16px 8px"><span class="em-ico">💬</span>카드·은행 결제 문자를 여러 개 한 번에 붙여넣어 보세요.<br>금액·날짜·할부·카테고리를 자동으로 정리해 드려요.</div>';
      updateSmsSummary();
      return;
    }
    if (!smsState.items.length) {
      box.innerHTML = '<div class="empty" style="padding:16px 8px"><span class="em-ico">🔍</span>결제 문자를 찾지 못했어요.<br>금액(예: 18,500원)과 승인·출금·입금 같은 문구가 있는 문자를 붙여넣어 주세요.</div>';
      updateSmsSummary();
      return;
    }
    var html = '<div class="sms-summary" id="smsSummary"></div>';
    html += smsState.items.map(function (it, i) { return smsCardHTML(it, i); }).join('');
    box.innerHTML = html;
    updateSmsSummary();
  }
  function updateSmsSummary() {
    var sum = document.getElementById('smsSummary');
    var btn = document.getElementById('smsSaveBtn');
    var items = smsState.items;
    var picked = items.filter(function (x) { return x.checked; });
    var exp = 0, inc = 0, cancelled = 0;
    picked.forEach(function (x) {
      if (x.type === 'income') inc += U.num(x.amount); else exp += U.num(x.amount);
    });
    items.forEach(function (x) { if (x.cancelled) cancelled++; });
    if (sum) {
      var allOn = items.length > 0 && items.every(function (x) { return x.checked; });
      sum.innerHTML = '<span>인식 <b>' + items.length + '건</b> · 선택 <b>' + picked.length + '건</b>' +
        (exp ? ' · 지출 <b style="color:var(--red)">' + U.fmt(exp) + '원</b>' : '') +
        (inc ? ' · 수입 <b style="color:var(--green)">' + U.fmt(inc) + '원</b>' : '') +
        (cancelled ? ' · 취소 ' + cancelled + '건 자동 제외' : '') + '</span>' +
        (items.length ? '<button type="button" class="mini-btn" style="color:var(--primary);font-weight:700;font-size:11.5px" data-action="sms-toggle-all">' + (allOn ? '전체 해제' : '전체 선택') + '</button>' : '');
    }
    if (btn) {
      btn.disabled = picked.length === 0;
      btn.textContent = '선택한 ' + picked.length + '건 한 번에 등록';
    }
  }
  function onSmsFieldInput(t) {
    var it = smsState.items[Number(t.dataset.smsIdx)];
    if (!it) return;
    var f = t.dataset.smsField;
    if (f === 'amount') it.amount = U.num(t.value);
    else if (f === 'memo') it.memo = t.value;
    updateSmsSummary();
  }
  function onSmsFieldChange(t) {
    var it = smsState.items[Number(t.dataset.smsIdx)];
    if (!it) return;
    var f = t.dataset.smsField;
    if (f === 'checked') {
      it.checked = !!t.checked;
      var card = t.closest('.sms-card');
      if (card) card.classList.toggle('off', !it.checked);
      updateSmsSummary(); return;
    }
    if (f === 'amount') { it.amount = U.num(t.value); t.value = it.amount ? U.fmt(it.amount) : ''; updateSmsSummary(); return; }
    if (f === 'memo') { it.memo = t.value; return; }
    if (f === 'type') {
      it.type = t.value === 'income' ? 'income' : 'expense';
      if (it.type === 'income') { it.payment = 'account'; it.installment = 1; }
      else { it.payment = (it.origPayment && it.origPayment !== 'account') ? it.origPayment : 'credit'; }
      it.category = autoSmsCategory(it.memo, it.type);
      renderSmsResult(); return;
    }
    if (f === 'category') { it.category = t.value; renderSmsResult(); return; }
    if (f === 'payment') {
      it.payment = t.value;
      if (it.payment !== 'credit') it.installment = 1;
      renderSmsResult(); return;
    }
    if (f === 'installment') { it.installment = Math.max(1, Math.min(24, Number(t.value) || 1)); return; }
    if (f === 'date') { it.date = t.value; return; }
    if (f === 'time') { it.time = t.value; return; }
    if (f === 'fuelReg') { it.fuelReg = !!t.checked; return; }
  }
  function smsPasteClipboard() {
    var ti = document.getElementById('smsInput');
    function apply(t) {
      if (!t || !String(t).trim()) { showToast('클립보드에 문자가 없어요'); return; }
      if (ti) ti.value = String(t);
      parseSmsInput();
      showToast('클립보드의 문자를 붙여넣었어요');
    }
    function manual() {
      if (ti) ti.focus();
      showToast('클립보드 접근이 막혀 있어요 · 입력칸을 길게 눌러 붙여넣어 주세요');
    }
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        navigator.clipboard.readText().then(apply).catch(manual);
      } else manual();
    } catch (e) { manual(); }
  }
  function smsBuildTransactions(it) {
    var out = [];
    var amt = Math.round(U.num(it.amount));
    if (!(amt > 0) || !it.date || !it.category) return out;
    var time = it.time || nowHM();
    var payLabel = it.payLabel || '';
    if (it.type === 'expense' && it.fuel && it.fuelReg) {
      var logId = 'fuel-' + U.uid();
      var txId = U.uid();
      var station = it.memo || '주유';
      state.car.fuelLogs.push({
        id: logId, date: it.date, odometer: Number(state.car.odometer) || 0, amount: amt,
        unitPrice: 0, liters: 0, fullTank: true, memo: station, txId: txId
      });
      out.push({
        id: txId, type: 'expense', date: it.date, time: time, amount: amt, category: '교통/차량', payment: it.payment,
        memo: '주유 · ' + station, source: 'car', carKind: 'fuel', refId: logId, payLabel: payLabel
      });
      return out;
    }
    var isInst = it.type === 'expense' && it.payment === 'credit' && Number(it.installment) > 1;
    if (isInst) {
      var inst = Math.max(2, Math.min(24, Number(it.installment)));
      var groupId = 'inst-' + U.uid();
      var base = Math.floor(amt / inst);
      var rem = amt - base * inst;
      for (var i = 0; i < inst; i++) {
        out.push({
          id: U.uid(), type: 'expense', date: U.addMonths(it.date, i), time: time,
          amount: base + (i === inst - 1 ? rem : 0), category: it.category, payment: it.payment,
          memo: it.memo, source: 'manual', payLabel: payLabel,
          installment: { groupId: groupId, months: inst, index: i + 1, total: amt }
        });
      }
    } else {
      out.push({
        id: U.uid(), type: it.type, date: it.date, time: time, amount: amt, category: it.category,
        payment: it.type === 'transfer' ? 'account' : (it.payment || 'account'), memo: it.memo, source: 'manual', payLabel: payLabel
      });
    }
    return out;
  }
  function saveSmsItems() {
    if (!smsState.items.length) { showToast('먼저 문자를 붙여넣거나 예시 문자로 테스트해 주세요'); return; }
    var picked = smsState.items.filter(function (x) { return x.checked; });
    if (!picked.length) { showToast('등록할 내역을 선택해 주세요'); return; }
    var invalid = picked.filter(function (x) { return !(U.num(x.amount) > 0) || !x.date || !x.category; });
    if (invalid.length) { showToast('금액·날짜·카테고리를 확인해 주세요'); return; }
    snapshot();
    var count = 0, fuelCount = 0, lastDate = '';
    picked.forEach(function (it) {
      var txs = smsBuildTransactions(it);
      txs.forEach(function (tx) {
        state.transactions.push(tx);
        count++;
      });
      if (it.date && (!lastDate || it.date > lastDate)) lastDate = it.date;
      if (it.type === 'expense' && it.fuel && it.fuelReg) fuelCount++;
    });
    if (!count) { showToast('등록할 내역이 없어요'); return; }
    saveState();
    closeSmsModal();
    if (lastDate) { ui.month = U.periodKeyOf(lastDate, paydayVal()); ui.selectedDate = lastDate; }
    renderAll();
    var msg = picked.length + '건 등록 완료' + (count > picked.length ? ' · 할부 포함 ' + count + '건 기록' : '') + (fuelCount ? ' · 주유 ' + fuelCount + '건 차계부 연동' : '');
    showToast(msg, '되돌리기', undoLast, 4200);
  }

  /* ============================================================
     이벤트 처리
     ============================================================ */
  function handleAction(action, el, ev) {
    switch (action) {
      case 'month-prev': changeMonth(-1); break;
      case 'month-next': changeMonth(1); break;
      case 'month-today': goToday(); break;
      case 'open-quick': openQuick({}); break;
      case 'open-quick-date': openQuick({ date: el.dataset.date }); break;
      case 'apply-template': applyTemplateToSheet(el.dataset.id); break;
      case 'toggle-theme': {
        var nt = state.settings.theme === 'dark' ? 'light' : 'dark';
        applyTheme(nt); saveState(); renderSettings(); break;
      }
      case 'set-theme': {
        applyTheme(el.dataset.theme); saveState(); renderSettings(); break;
      }
      case 'toggle-alert-day': {
        var d = Number(el.dataset.day);
        var arr = state.settings.alertDays || [];
        var idx = arr.indexOf(d);
        snapshot();
        if (idx >= 0) arr.splice(idx, 1); else arr.push(d);
        arr.sort(function (a, b) { return a - b; });
        state.settings.alertDays = arr;
        saveState(); renderSettings(); renderBell();
        break;
      }
      case 'open-alerts': openAlertsModal(); break;
      case 'modal-close': closeModal(); break;
      case 'confirm-ok': {
        var cb = confirmCb;
        closeModal();
        if (cb) cb();
        break;
      }
      case 'alert-pay': {
        var a = findAlert('recurring', el.dataset.id);
        if (!a) break;
        var r = state.recurring.filter(function (x) { return x.id === a.id; })[0];
        if (r) completeRecurringAlert(r, a.period, 'pay');
        if (isModalOpen()) openAlertsModal();
        break;
      }
      case 'alert-dismiss': {
        var a2 = findAlert('recurring', el.dataset.id);
        if (!a2) break;
        var r2 = state.recurring.filter(function (x) { return x.id === a2.id; })[0];
        if (r2) completeRecurringAlert(r2, a2.period, 'dismiss');
        if (isModalOpen()) openAlertsModal();
        break;
      }
      case 'alert-inst-ok': {
        var a3 = findAlert('installment', el.dataset.id);
        if (!a3) break;
        snapshot();
        if (state.dismissedInstallments.indexOf(a3.id) < 0) state.dismissedInstallments.push(a3.id);
        saveState(); renderAll();
        openAlertsModal();
        showToast('할부 회차를 확인했어요');
        break;
      }
      case 'alert-ins-ok': {
        var id = el.dataset.id;
        snapshot();
        if (state.car.dismissed.indexOf(id) < 0) state.car.dismissed.push(id);
        saveState(); renderAll();
        openAlertsModal();
        showToast('자동차보험 만기 확인 완료로 표시했어요');
        break;
      }
      case 'select-date': {
        var ds = el.dataset.date;
        var dsk = U.periodKeyOf(ds, paydayVal());
        if (dsk !== ui.month) ui.month = dsk;
        ui.selectedDate = ds;
        renderAll();
        var dpanel = document.getElementById('dayPanel');
        // 데스크톱에서는 달력 옆 패널이 바로 보임; 모바일에서는 부드럽게 패널로
        try { if (window.innerWidth < 900 && dpanel) dpanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
        break;
      }
      case 'ledger-filter': ui.ledgerFilter = el.dataset.filter; renderMonthList(); break;
      case 'edit-tx': {
        var tx = state.transactions.filter(function (t) { return t.id === el.dataset.id; })[0];
        if (tx) openQuick({ tx: tx });
        break;
      }
      case 'del-tx': requestDeleteTx(el.dataset.id); break;
      case 'del-one': {
        var tx1 = state.transactions.filter(function (t) { return t.id === el.dataset.id; })[0];
        closeModal();
        if (tx1) removeTxData(tx1, false);
        break;
      }
      case 'del-group': {
        var tx2 = state.transactions.filter(function (t) { return t.id === el.dataset.id; })[0];
        closeModal();
        if (tx2) removeTxData(tx2, true);
        break;
      }
      case 'edit-budgets': openBudgetModal(); break;
      case 'save-budgets': saveBudgets(); break;
      case 'add-recurring': openRecurringModal(null); break;
      case 'edit-recurring': {
        var rr = state.recurring.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (rr) openRecurringModal(rr);
        break;
      }
      case 'delete-recurring': deleteRecurring(el.dataset.id); break;
      case 'delete-recurring-from-modal': deleteRecurring(el.dataset.id); break;
      case 'rec-open-done': {
        var rd = state.recurring.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (rd) openRecurringDoneModal(rd);
        break;
      }
      case 'rec-pay': {
        var rp = state.recurring.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (rp) { closeModal(); completeRecurringAlert(rp, el.dataset.period, 'pay'); }
        break;
      }
      case 'rec-dismiss': {
        var rs = state.recurring.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (rs) { closeModal(); completeRecurringAlert(rs, el.dataset.period, 'dismiss'); }
        break;
      }
      case 'toggle-recurring': {
        var rt = state.recurring.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (rt) { snapshot(); rt.active = !rt.active; saveState(); renderAll(); showToast(rt.name + (rt.active ? ' 다시 켰어요' : ' 일시정지했어요'), '되돌리기', undoLast); }
        break;
      }
      case 'save-recurring': saveRecurring(); break;
      case 'toggle-keypad': {
        var kp = document.getElementById('sheetKeypad');
        kp.classList.toggle('hidden');
        document.getElementById('keypadToggle').classList.toggle('on', !kp.classList.contains('hidden'));
        break;
      }
      case 'sheet-close': closeSheet(); break;
      case 'sheet-save': saveSheet(); break;
      case 'save-template': saveTemplateFromSheet(); break;
      case 'edit-car': openCarProfileModal(); break;
      case 'save-car-profile': saveCarProfile(); break;
      case 'add-fuel': openFuelModal(); break;
      case 'save-fuel': saveFuel(); break;
      case 'add-service': openServiceModal(); break;
      case 'save-service': saveService(); break;
      case 'del-fuel': deleteFuelLog(el.dataset.id); break;
      case 'del-service': deleteService(el.dataset.id); break;
      case 'add-consumable': openConsumableModal(null); break;
      case 'edit-consumable': {
        var cc = state.car.consumables.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (cc) openConsumableModal(cc);
        break;
      }
      case 'save-consumable': saveConsumable(); break;
      case 'delete-consumable': deleteConsumable(el.dataset.id); break;
      case 'cons-done': consDone(el.dataset.id); break;
      case 'export-json': exportJSON(); break;
      case 'export-csv': exportCSV(); break;
      case 'import-json': { var f = document.getElementById('restoreFile'); if (f) f.click(); break; }
      case 'load-demo': loadDemo(); break;
      case 'reset-blank': {
        if (state.demo) { resetToBlank(); break; }
        openConfirm({
          title: '🧹 내 데이터로 깔끔히 초기화',
          message: '모든 거래·예산·고정지출·차계부 기록을 지우고 <b>빈 가계부</b>로 새로 시작할까요?<br>이 작업은 되돌리기 버튼으로 잠시 되돌릴 수 있어요.',
          confirmLabel: '초기화', danger: true,
          onConfirm: resetToBlank
        });
        break;
      }
      case 'delete-template': {
        var tplId = el.dataset.id;
        snapshot();
        state.templates = state.templates.filter(function (t) { return t.id !== tplId; });
        saveState(); renderAll(); showToast('템플릿을 삭제했어요', '되돌리기', undoLast);
        break;
      }
      case 'go-car': switchView('car'); break;
      case 'go-ledger': switchView('ledger'); break;
      case 'open-sms': openSmsModal(); break;
      case 'sms-close': closeSmsModal(); break;
      case 'sms-parse': parseSmsInput(); break;
      case 'sms-example': {
        var smsTi = document.getElementById('smsInput');
        if (smsTi) smsTi.value = SMS_EXAMPLE;
        parseSmsInput();
        showToast('예시 문자로 분석했어요 · 항목을 고친 뒤 한 번에 등록해 보세요');
        break;
      }
      case 'sms-paste': smsPasteClipboard(); break;
      case 'sms-save': saveSmsItems(); break;
      case 'sms-toggle-all': {
        var smsAllOn = smsState.items.length > 0 && smsState.items.every(function (x) { return x.checked; });
        smsState.items.forEach(function (x) { x.checked = !smsAllOn; });
        renderSmsResult();
        break;
      }
      case 'sms-remove': {
        var smsIdx = Number(el.dataset.idx);
        if (!isNaN(smsIdx) && smsState.items[smsIdx]) {
          smsState.items.splice(smsIdx, 1);
          smsState.items.forEach(function (x, j) { x.idx = j; });
          renderSmsResult();
        }
        break;
      }
      case 'mood-filter': ui.moodFilter = el.dataset.mood || 'all'; renderMonthList(); break;
      case 'go-settings': switchView('settings'); break;
      case 'add-payment': openPaymentModal(null); break;
      case 'edit-payment': {
        var pp = state.payments.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (pp) openPaymentModal(pp);
        break;
      }
      case 'save-payment': savePayment(); break;
      case 'delete-payment': deletePayment(el.dataset.id); break;
      case 'delete-payment-from-modal': closeModal(); deletePayment(el.dataset.id); break;
      case 'add-goal': openGoalModal(null); break;
      case 'edit-goal': {
        var gg = state.goals.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (gg) openGoalModal(gg);
        break;
      }
      case 'save-goal': saveGoal(); break;
      case 'delete-goal': deleteGoal(el.dataset.id); break;
      case 'delete-goal-from-modal': closeModal(); deleteGoal(el.dataset.id); break;
      case 'contribute-goal': {
        var gc = state.goals.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (gc) openGoalContributeModal(gc);
        break;
      }
      case 'save-goal-contrib': saveGoalContrib(); break;
    }
  }

  function bindEvents() {
    document.addEventListener('click', function (e) {
      // 뷰 전환 버튼
      var vbtn = e.target.closest('[data-view]');
      if (vbtn) { switchView(vbtn.dataset.view); return; }
      // 차계부 세그먼트
      var ct = e.target.closest('[data-car-tab]');
      if (ct) { ui.carTab = ct.dataset.carTab; renderCar(); return; }
      // 시트 타입/카테고리/결제수단
      if (ui.sheet) {
        var tb = e.target.closest('#sheetTypeSeg [data-type]');
        if (tb) {
          var nt = tb.dataset.type;
          if (ui.sheet.type !== nt) {
            ui.sheet.type = nt;
            ui.sheet.category = D.CATEGORIES[nt][0].name;
            if (nt !== 'expense') { ui.sheet.payment = 'account'; ui.sheet.installment = 1; }
            else if (ui.sheet.payment === 'account') ui.sheet.payment = (payList().some(function (p) { return p.id === 'credit'; }) ? 'credit' : payList()[0].id);
            if (ui.sheet.mode === 'add') ui.sheet.fixed = suggestFixed(ui.sheet.category);
            updateSheetUI();
          }
          return;
        }
        var cb = e.target.closest('#sheetCats [data-cat]');
        if (cb) {
          ui.sheet.category = cb.dataset.cat;
          if (ui.sheet.mode === 'add') ui.sheet.fixed = suggestFixed(ui.sheet.category);
          updateSheetUI();
          return;
        }
        var pb = e.target.closest('#sheetPays [data-pay]');
        if (pb) { ui.sheet.payment = pb.dataset.pay; if (pb.dataset.pay !== 'credit') ui.sheet.installment = 1; updateSheetUI(); return; }
        var fb = e.target.closest('#sheetFixedChips [data-fixed]');
        if (fb) { ui.sheet.fixed = fb.dataset.fixed === 'fixed'; updateSheetUI(); return; }
        var mb = e.target.closest('#sheetMoodChips [data-mood]');
        if (mb) { ui.sheet.mood = ui.sheet.mood === mb.dataset.mood ? '' : mb.dataset.mood; updateSheetUI(); return; }
        var qa = e.target.closest('[data-add-amt]');
        if (qa) {
          var add = Number(qa.dataset.addAmt) || 0;
          var cur = U.num(ui.sheet.amountStr) + add;
          sheetSetAmountDigits(String(cur));
          return;
        }
        var kb = e.target.closest('#sheetKeypad [data-key]');
        if (kb) {
          var key = kb.dataset.key;
          if (key === 'back') sheetSetAmountDigits(String(ui.sheet.amountStr || '').slice(0, -1));
          else if (key === '00') sheetSetAmountDigits((ui.sheet.amountStr || '') + '00');
          else sheetSetAmountDigits((ui.sheet.amountStr || '') + key);
          return;
        }
      }
      // 시트/모달 바깥(배경) 클릭 닫기
      if (e.target && e.target.id === 'sheetOverlay') { closeSheet(); return; }
      if (e.target && e.target.id === 'smsOverlay') { closeSmsModal(); return; }
      if (e.target && e.target.id === 'modalOverlay') {
        if (e.target.dataset.dismissible !== '0') { closeModal(); return; }
      }
      var el = e.target.closest('[data-action]');
      if (el) handleAction(el.dataset.action, el, e);
    });

    document.addEventListener('input', function (e) {
      var t = e.target;
      if (!t) return;
      if (t.id === 'sheetAmount') {
        sheetSetAmountDigits(t.value);
      } else if (t.id === 'sheetMemo' && ui.sheet) {
        ui.sheet.memo = t.value;
      } else if (t.id === 'smsInput') {
        scheduleSmsParse();
      } else if (t.id === 'ledgerSearch') {
        ui.search = t.value;
        updateMonthListBody();
      } else if (t.dataset && t.dataset.smsField) {
        onSmsFieldInput(t);
      } else if (t.id === 'fAmount' || t.id === 'fUnit' || t.id === 'fLiters' || t.id === 'fOdo' || t.id === 'fDate') {
        if (t.id !== 'fOdo' && t.id !== 'fDate') recalcFuel(t.id); else updateFuelPreview();
      }
    });

    document.addEventListener('change', function (e) {
      var t = e.target;
      if (!t) return;
      if (t.id === 'sheetDate' && ui.sheet) { ui.sheet.date = t.value; updateSheetUI(); }
      else if (t.id === 'sheetTime' && ui.sheet) { ui.sheet.time = t.value; }
      else if (t.id === 'sheetInstallment' && ui.sheet) { ui.sheet.installment = Number(t.value) || 1; updateSheetUI(); }
      else if (t.id === 'rCycle') {
        var w = document.getElementById('rMonthWrap');
        if (w) w.classList.toggle('hidden', t.value !== 'yearly');
      }
      else if (t.id === 'sKind') updateServiceConsWrap();
      else if (t.id === 'paydaySelect') changePayday(t.value);
      else if (t.id === 'restoreFile') handleRestoreFile(t.files && t.files[0]);
      else if (t.dataset && t.dataset.smsField) onSmsFieldChange(t);
    });

    document.getElementById('toastAction').addEventListener('click', function () {
      var fn = toastFn;
      document.getElementById('toast').classList.add('hidden');
      clearTimeout(toastTimer);
      toastFn = null;
      if (fn) fn();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (isSmsOpen()) closeSmsModal();
        else if (isModalOpen()) closeModal();
        else if (ui.sheet) closeSheet();
      }
    });
  }

  /* ============================================================
     첫 로드 · 알림 팝업 · 서비스워커
     ============================================================ */
  function maybeShowAlertsOnBoot() {
    try {
      var today = todayStr();
      if (sessionStorage.getItem('moneyapp.alertsShown') === today) return;
      var alerts = getAlerts();
      if (alerts.length) {
        openAlertsModal();
        sessionStorage.setItem('moneyapp.alertsShown', today);
      }
    } catch (e) {}
  }

  function registerSW() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  }

  function init() {
    state = loadState();
    if (!state) {
      state = D.buildDemoData();
      state.demo = true;
      saveState();
    }
    applyTheme(state.settings.theme || 'light');
    ui.month = curMonthKey();
    ui.selectedDate = todayStr();
    renderToday();
    bindEvents();
    renderAll();
    registerSW();
    setTimeout(maybeShowAlertsOnBoot, 380);

    // 테스트 · 디버그용 핸들
    window.moneyApp = {
      getState: function () { return state; },
      getUI: function () { return ui; },
      getAlerts: getAlerts,
      setView: switchView,
      openQuick: openQuick,
      openSms: openSmsModal,
      renderAll: renderAll,
      sms: { getItems: function () { return smsState.items; }, parse: parseSmsInput },
      calc: {
        monthTotals: monthTotals, budgetStats: budgetStats, forecastStats: forecastStats,
        fuelStats: fuelStats, carMonthStats: carMonthStats, consumableStats: consumableStats, recurringDue: recurringDue,
        noSpendStats: noSpendStats, fixedStats: fixedStats, moodStats: moodStats, paymentStats: paymentStats,
        yearStats: yearStats, balanceOf: balanceOf, periodRange: periodRangeOf, periodKeyOf: function (d) { return U.periodKeyOf(d, paydayVal()); },
        isFixedTx: isFixedTx, paydayVal: paydayVal
      },
      version: '3.0.0'
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
