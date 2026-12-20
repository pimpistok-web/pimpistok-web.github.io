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
    consGroup: 'all',
    checkSection: 'checklist',
    checkCat: 'all',
    repairSearch: '',
    repairCat: 'all',
    majorOpen: {},
    sheet: null,
    alertsShown: false
  };
  var lastUndo = null;
  var toastTimer = null;
  var toastFn = null;
  var confirmCb = null;
  var smsState = { items: [], raw: '', timer: null };
  var instCalc = { name: '', amount: '', months: 12, presetId: 'shinhan', rate: 13.9, cardId: 'credit' };
  var shopState = { part: '엔진오일', region: '', custom: '', gpsNote: '', lat: null, lng: null };
  var carProfileDraft = null;
  var carAlertOpen = false;
  var lastClosedModalKind = '';
  var tlState = { search: '', group: 'all' };
  var carQuick = { text: '', parsed: null };
  var carQuickTimer = null;
  var qpState = { showForm: false, editId: null, draft: null };
  var chkMemoTimer = null;
  var CHECK_CAT_IDS = ['engine', 'drivetrain', 'electrical', 'special', 'legal'];
  var CHECK_STATUS_IDS = ['good', 'caution', 'repair', 'unchecked'];

  /* ---------- 홈 빠른 입력 칩(quickPresets) 정규화 ---------- */
  function presetDefaultIcon(name, type, category) {
    var n = String(name || '');
    if (/주유|기름|주차/.test(n)) return '⛽';
    if (/커피|아메리카노|라테|카페/.test(n)) return '☕';
    if (/편의점/.test(n)) return '🏪';
    if (/점심|저녁|외식|밥/.test(n)) return '🍽️';
    if (/버스|지하철|교통/.test(n)) return '🚌';
    if (/월급|급여/.test(n)) return '💼';
    return D.catInfo(type, category).icon;
  }
  function normalizeQuickPresets(list, fallback) {
    if (!Array.isArray(list)) return fallback;
    var out = [];
    list.forEach(function (t) {
      if (!t || typeof t !== 'object') return;
      var name = String(t.name || t.memo || '').trim();
      if (!name) return;
      var type = t.type === 'income' ? 'income' : (t.type === 'transfer' ? 'transfer' : 'expense');
      var cats = D.CATEGORIES[type] || D.CATEGORIES.expense;
      var category = cats.some(function (c) { return c.name === t.category; }) ? t.category : cats[0].name;
      var pay = String(t.payment || (type === 'income' ? 'account' : 'credit'));
      if (!payListDefaultIds().some(function (p) { return p === pay; })) pay = type === 'income' ? 'account' : 'credit';
      out.push({
        id: String(t.id || ('qp-' + U.uid())), icon: String(t.icon || presetDefaultIcon(name, type, category)).slice(0, 4),
        name: name.slice(0, 20), type: type, category: category, payment: pay,
        amount: Math.max(0, Math.round(Number(t.amount) || 0)), memo: String(t.memo || '').slice(0, 60)
      });
    });
    return out;
  }
  function payListDefaultIds() {
    var ids = (state && Array.isArray(state.payments) && state.payments.length) ? state.payments.map(function (p) { return p.id; }) : D.PAYMENTS.map(function (p) { return p.id; });
    return ids;
  }

  /* ---------- 정기 지출 / 자동이체 (recurringItems: 고정 fixed · 변동 variable) ---------- */
  function normalizeRecurringItems(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    list.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var name = String(r.name || '').trim();
      if (!name) return;
      var kind = r.kind === 'variable' ? 'variable' : 'fixed';
      var cats = D.CATEGORIES.expense;
      var category = cats.some(function (c) { return c.name === r.category; }) ? r.category : (kind === 'variable' ? '주거/통신' : '기타');
      if (!cats.some(function (c) { return c.name === category; })) category = cats[cats.length - 1].name;
      var pays = payListDefaultIds();
      var pay = String(r.payment || 'account');
      if (pays.indexOf(pay) < 0) pay = pays.indexOf('account') >= 0 ? 'account' : pays[0];
      var rec = {};
      if (r.recorded && typeof r.recorded === 'object') {
        Object.keys(r.recorded).forEach(function (k) {
          var v = r.recorded[k];
          if (!v || typeof v !== 'object') return;
          rec[k] = { txId: v.txId || null, amount: Math.max(0, Math.round(Number(v.amount) || 0)), at: v.at || '' };
        });
      }
      var skipped = {};
      if (r.skipped && typeof r.skipped === 'object') {
        Object.keys(r.skipped).forEach(function (k) { if (r.skipped[k]) skipped[k] = true; });
      }
      out.push({
        id: String(r.id || ('ri-' + U.uid())), name: name.slice(0, 30), kind: kind,
        amount: Math.max(0, Math.round(Number(r.amount) || 0)), category: category, payment: pay,
        day: Math.max(1, Math.min(31, Math.round(Number(r.day) || 1))),
        autoRegister: r.autoRegister !== false, active: r.active !== false,
        memo: String(r.memo || '').slice(0, 40), recorded: rec, skipped: skipped
      });
    });
    return out;
  }

  /* ============================================================
     상태 저장 / 로드
     ============================================================ */
  function normalizeMerchantRules(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    list.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var raw = String(r.rawPattern || '').trim();
      var disp = String(r.displayName || '').trim();
      if (!raw || !disp) return;
      out.push({
        id: String(r.id || ('mr-' + U.uid())), rawPattern: raw.slice(0, 40), displayName: disp.slice(0, 60),
        category: String(r.category || '기타'), memo: String(r.memo || '').slice(0, 40),
        matchType: r.matchType === 'exact' ? 'exact' : 'contains',
        enabled: r.enabled !== false, updatedAt: r.updatedAt || ''
      });
    });
    return out;
  }
  function normalizeInstallmentSims(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (s) { return s && typeof s === 'object' && Number(s.amount) > 0; }).map(function (s) {
      return {
        id: String(s.id || ('ics-' + U.uid())), name: String(s.name || '').slice(0, 40),
        amount: Math.max(0, Math.round(Number(s.amount) || 0)), months: Math.max(1, Math.min(24, Math.round(Number(s.months) || 1))),
        rate: Math.max(0, Number(s.rate) || 0), presetId: String(s.presetId || 'custom'), cardId: String(s.cardId || 'all'),
        monthly: Math.max(0, Math.round(Number(s.monthly) || 0)), fee: Math.max(0, Math.round(Number(s.fee) || 0)),
        total: Math.max(0, Math.round(Number(s.total) || 0)), savedAt: s.savedAt || ''
      };
    });
  }
  var CONS_GROUP_IDS = ['regular', 'light', 'tire', 'custom'];
  function consGroupOf(c) {
    if (!c) return 'regular';
    if (CONS_GROUP_IDS.indexOf(c.group) >= 0) return c.group;
    if (c.custom) return 'custom';
    return D.groupForConsumableName ? D.groupForConsumableName(c.name) : 'regular';
  }
  function consGroupName(id) {
    var hit = D.CONS_GROUPS.filter(function (g) { return g.id === id; })[0];
    return hit ? hit.name : '직접 추가';
  }
  function normalizeConsumable(c) {
    if (!c || typeof c !== 'object' || !c.name) return null;
    var lk = (c.lastKm === null || c.lastKm === undefined || c.lastKm === '') ? null : Math.max(0, Math.round(Number(c.lastKm) || 0));
    var nm = String(c.name);
    var oldRot = (nm === '타이어 위치교환' || nm === '타이어 점검 · 위치교환');
    if (oldRot) nm = '타이어 위치교환 (앞↔뒤)';
    if (nm === '타이어 교체') nm = '타이어 교체 (4개/전·후)';
    var grp = CONS_GROUP_IDS.indexOf(c.group) >= 0 ? c.group : (c.custom ? 'custom' : D.groupForConsumableName(nm));
    var ikm = Math.max(0, Math.round(Number(c.intervalKm) || 0));
    if (oldRot && (ikm === 10000 || ikm === 20000)) ikm = 15000;
    var nk = (c.notifyKm === null || c.notifyKm === undefined || c.notifyKm === '') ? 1000 : Math.max(0, Math.round(Number(c.notifyKm) || 0));
    var nd = (c.notifyDays === null || c.notifyDays === undefined || c.notifyDays === '') ? 30 : Math.max(0, Math.round(Number(c.notifyDays) || 0));
    return {
      id: String(c.id || U.uid()), name: nm, icon: c.icon || '🔧',
      intervalKm: ikm, intervalMonths: Math.max(0, Math.round(Number(c.intervalMonths) || 0)),
      lastDate: c.lastDate || '', lastKm: lk, note: c.note || '', custom: !!c.custom, customInterval: !!c.customInterval, group: grp,
      notify: c.notify !== false, notifyKm: nk, notifyDays: nd,
      powertrain: c.powertrain || undefined
    };
  }
  /* ---------- v3.3.0 — 점검표·수리 일지·검사 D-Day 정규화 ---------- */
  function normalizeChecklist(obj) {
    var out = {};
    if (!obj || typeof obj !== 'object') return out;
    Object.keys(obj).forEach(function (k) {
      var v = obj[k];
      if (!v || typeof v !== 'object') return;
      if (!D.checkItemById(k)) return;
      var st = (v.status === 'good' || v.status === 'caution' || v.status === 'repair') ? v.status : 'unchecked';
      out[k] = { status: st, memo: String(v.memo || '').slice(0, 160), updatedAt: String(v.updatedAt || '') };
    });
    return out;
  }
  function normalizeInspection(obj) {
    var o = (obj && typeof obj === 'object') ? obj : {};
    function d(v) { var s = String(v || '').trim(); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''; }
    return { firstRegDate: d(o.firstRegDate), lastInspectDate: d(o.lastInspectDate), nextDueDate: d(o.nextDueDate) };
  }
  function normalizeRepairs(list) {
    if (!Array.isArray(list)) return [];
    var out = [];
    list.forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var item = String(r.item || '').trim();
      if (!item) return;
      var date = /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '')) ? String(r.date) : U.todayYmd();
      var cat = CHECK_CAT_IDS.indexOf(r.cat) >= 0 ? r.cat : 'engine';
      var pays = payListDefaultIds();
      var pay = String(r.payment || 'credit');
      if (pays.indexOf(pay) < 0) pay = pays.indexOf('credit') >= 0 ? 'credit' : pays[0];
      out.push({
        id: String(r.id || ('rep-' + U.uid())), date: date, odometer: Math.max(0, Math.round(Number(r.odometer) || 0)),
        cat: cat, item: item.slice(0, 80), symptom: String(r.symptom || '').slice(0, 300), shop: String(r.shop || '').slice(0, 60),
        partsCost: Math.max(0, Math.round(Number(r.partsCost) || 0)), laborCost: Math.max(0, Math.round(Number(r.laborCost) || 0)),
        cost: Math.max(0, Math.round(Number(r.cost) || 0)), warranty: String(r.warranty || '').slice(0, 160),
        ledger: r.ledger === true, payment: pay, txId: r.txId ? String(r.txId) : null,
        createdAt: String(r.createdAt || '')
      });
    });
    return out;
  }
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

  function normalizeGroupBudgets(g) {
    var out = {};
    if (!g || typeof g !== 'object') return out;
    Object.keys(g).forEach(function (k) {
      var v = Math.round(Number(g[k]) || 0);
      if (v > 0 && D.MAJOR_GROUPS.some(function (m) { return m.id === k; })) out[k] = v;
    });
    return out;
  }
  function normalizeState(obj) {
    var f = D.freshState();
    if (!obj || typeof obj !== 'object') return f;
    var s = f;
    s.schema = Number(obj.schema) || 0;
    s.demo = !!obj.demo;
    if (obj.settings && typeof obj.settings === 'object') {
      s.settings.theme = obj.settings.theme === 'dark' ? 'dark' : 'light';
      if (Array.isArray(obj.settings.alertDays)) {
        s.settings.alertDays = obj.settings.alertDays.map(Number).filter(function (n) { return n >= 0 && n <= 31; });
      }
      s.settings.payday = U.clampPayday(obj.settings.payday);
    }
    s.budgets = obj.budgets && typeof obj.budgets === 'object' ? obj.budgets : {};
    s.groupBudgets = normalizeGroupBudgets(obj.groupBudgets);
    s.payments = normalizePayments(obj.payments);
    s.goals = normalizeGoals(obj.goals);
    s.transactions = Array.isArray(obj.transactions) ? obj.transactions : [];
    s.quickPresets = normalizeQuickPresets(Array.isArray(obj.quickPresets) ? obj.quickPresets : (Array.isArray(obj.templates) ? obj.templates : null), f.quickPresets);
    s.templates = s.quickPresets;
    s.recurring = Array.isArray(obj.recurring) ? obj.recurring : [];
    s.recurringItems = normalizeRecurringItems(obj.recurringItems);
    s.monthlyBudget = Math.max(0, Math.round(Number(obj.monthlyBudget) || 0));
    s.dismissedInstallments = Array.isArray(obj.dismissedInstallments) ? obj.dismissedInstallments : [];
    s.merchantRules = normalizeMerchantRules(obj.merchantRules);
    s.installmentSims = normalizeInstallmentSims(obj.installmentSims);
    s.recurring.forEach(function (r) { if (!r.paid || typeof r.paid !== 'object') r.paid = {}; if (r.active == null) r.active = true; });
    if (obj.car && typeof obj.car === 'object') {
      s.car = Object.assign(s.car, obj.car);
      s.car.fuelLogs = Array.isArray(obj.car.fuelLogs) ? obj.car.fuelLogs : [];
      s.car.services = Array.isArray(obj.car.services) ? obj.car.services : [];
      s.car.consumables = (Array.isArray(obj.car.consumables) && obj.car.consumables.length ? obj.car.consumables : f.car.consumables)
        .map(normalizeConsumable).filter(Boolean);
      /* v3.0 이전 사용자: 모든 차종 공통 등화·와이퍼 항목을 자동 보충 */
      if (!s.car.consumables.some(function (c) { return c.group === 'light'; })) {
        D.LIGHT_DEFAULTS.forEach(function (ld) {
          if (!s.car.consumables.some(function (c) { return c.name === ld.name; })) {
            s.car.consumables.push({ id: U.uid(), name: ld.name, icon: ld.icon, intervalKm: ld.intervalKm, intervalMonths: ld.intervalMonths, note: ld.note, lastDate: '', lastKm: null, custom: false, customInterval: false, group: 'light', notify: true, notifyKm: 1000, notifyDays: 30 });
          }
        });
      }
      s.car.powertrain = D.POWERTRAINS[obj.car.powertrain] ? obj.car.powertrain : D.powertrainFromFuel(s.car.fuelType);
      if (!D.FUEL_TYPES[s.car.fuelType]) s.car.fuelType = D.powertrainInfo(s.car.powertrain).fuelType;
      /* v3.2 마이그레이션 — 엔진오일 기본 주기를 최소·보수적 값으로 변경.
         사용자가 직접 바꿨거나(customInterval) 예전 기본값과 다른 값이면 건드리지 않아요. */
      (function () {
        var pt = s.car.powertrain || 'gasoline';
        var oldDefaults = { gasoline: [15000, 12], hybrid: [15000, 12], diesel: [20000, 12] };
        var newDefaults = { gasoline: [7500, 6], hybrid: [7500, 6], diesel: [10000, 6] };
        if (!oldDefaults[pt]) return;
        var defs = D.powertrainDefaults(pt);
        s.car.consumables.forEach(function (c) {
          if (c.customInterval) return;
          if (!/엔진\s*오일/.test(c.name)) return;
          var d = defs.filter(function (x) { return x.name === c.name; })[0];
          var old = oldDefaults[pt], nw = newDefaults[pt];
          if (c.intervalKm === old[0] && c.intervalMonths === old[1]) {
            c.intervalKm = d ? d.intervalKm : nw[0]; c.intervalMonths = d ? d.intervalMonths : nw[1];
            if (d) c.note = d.note;
          } else if (!(c.intervalKm === nw[0] && c.intervalMonths === nw[1])) {
            /* v3.1 이하에서 직접 수정해 둔 주기로 추정 → 보존하고 수동 설정으로 표시 */
            c.customInterval = true;
          }
        });
      })();
      /* v3.2.1 마이그레이션(1회, schema 321) — 5차종 평균·보수적 기본 주기로 일괄 갱신 + 누락된 기본 항목(구동벨트·타이밍벨트 시스템 등) 보충.
         · customInterval === true 로 사용자가 직접 바꾼 항목은 절대 건드리지 않아요.
         · 이력(lastKm·lastDate)과 서비스 기록·알림 설정은 그대로 보존해요.
         · 새로 추가된 항목은 교체 이력이 없는 「미등록」 상태로 넣어요. */
      if (!(Number(s.schema) >= 321)) {
        var pt421 = s.car.powertrain || 'gasoline';
        var defs421 = D.powertrainDefaults(pt421);
        var legacyAll = D.INTERVAL_LEGACY || {};
        var legacyPt = legacyAll[pt421] || {};
        var legacyLight = legacyAll.light || {};
        var defByName = {};
        defs421.forEach(function (d) { defByName[d.name] = d; });
        s.car.consumables.forEach(function (c) {
          if (c.customInterval || c.custom) return;
          var d = defByName[c.name];
          if (!d) return;
          var newK = Number(d.intervalKm) || 0, newM = Number(d.intervalMonths) || 0;
          var curK = Number(c.intervalKm) || 0, curM = Number(c.intervalMonths) || 0;
          if (curK === newK && curM === newM) { c.note = d.note; return; }
          var old = legacyPt[c.name] || legacyLight[c.name] || null;
          if (old && curK === Number(old[0]) && curM === Number(old[1])) {
            c.intervalKm = newK; c.intervalMonths = newM; c.note = d.note;
          } else {
            /* v3.1 이하에서 직접 수정해 둔 주기로 추정 → 보존하고 수동 설정으로 표시 */
            c.customInterval = true;
          }
        });
        defs421.forEach(function (d) {
          if (s.car.consumables.some(function (c) { return c.name === d.name; })) return;
          s.car.consumables.push({
            id: U.uid(), name: d.name, icon: d.icon, intervalKm: d.intervalKm, intervalMonths: d.intervalMonths, note: d.note,
            lastDate: '', lastKm: null, custom: false, customInterval: false, group: d.group,
            notify: true, notifyKm: 1000, notifyDays: 30, powertrain: pt421
          });
        });
        s.schema = 321;
      }
      s.car.dismissed = Array.isArray(obj.car.dismissed) ? obj.car.dismissed : [];
      s.car.monthlyKm = Math.max(0, Math.round(Number(obj.car.monthlyKm) || 0));
      s.car.lastShopRegion = String(obj.car.lastShopRegion || '');
      s.car.notifSnoozeDate = String(obj.car.notifSnoozeDate || '');
      /* v3.3.0 — 점검표·수리 일지·검사 D-Day 필드 정규화 (기존 데이터는 빈 값으로 시작해 loss 없음) */
      s.car.checklist = normalizeChecklist(obj.car.checklist);
      s.car.inspection = normalizeInspection(obj.car.inspection);
      s.car.repairs = normalizeRepairs(obj.car.repairs);
    }
    /* v3.3.0 마이그레이션(1회, schema 330) — 기존 v3.2.1의 가계부·차계부·customInterval·교체 이력은 그대로 보존 */
    if (!(Number(s.schema) >= 330)) s.schema = 330;
    s.version = 3;
    return s;
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      var hadSchema = Number(obj && obj.schema) || 0;
      var s = normalizeState(obj);
      if (s && (Number(s.schema) || 0) > hadSchema) {
        /* 마이그레이션 결과(기본 주기 갱신·새 항목 보충)를 바로 저장해 두어 한 번만 실행되게 함 */
        try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch (e) {}
      }
      return s;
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
  /* ---------- 예산 소진 속도(페이스) 경고 — 모든 예산 카테고리 + 대분류 ---------- */
  function paceFrom(dim, elapsed, spent, budget) {
    dim = Math.max(1, Math.round(Number(dim) || 1));
    elapsed = Math.max(0, Math.min(dim, Number(elapsed) || 0));
    spent = Math.max(0, Number(spent) || 0);
    budget = Math.max(0, Number(budget) || 0);
    var elapsedRatio = elapsed / dim;
    var spentRatio = budget > 0 ? spent / budget : 0;
    var daysLeft = Math.max(0, dim - elapsed);
    var remaining = budget - spent;
    var projectedEnd;
    if (elapsed > 0 && elapsedRatio > 0) projectedEnd = spent / elapsedRatio;
    else projectedEnd = spent;
    if (budget > 0) projectedEnd = Math.min(projectedEnd, budget * 20);
    var dailySafe = daysLeft > 0 ? Math.max(0, remaining / daysLeft) : 0;
    var status = 'ok';
    if (budget > 0) {
      if (spent > budget) status = 'over';
      else if (elapsed > 0 && elapsed < dim && spentRatio >= 0.20 && (spentRatio >= elapsedRatio + 0.15 || projectedEnd > budget * 1.1)) status = 'fast';
    }
    return {
      dim: dim, elapsed: elapsed, daysLeft: daysLeft,
      elapsedRatio: elapsedRatio, spentRatio: spentRatio,
      spent: spent, budget: budget, remaining: remaining,
      projectedEnd: Math.round(projectedEnd),
      projectedOver: Math.max(0, Math.round(projectedEnd - budget)),
      dailySafeAllowance: Math.round(dailySafe),
      pct: Math.round(spentRatio * 100), status: status
    };
  }
  function budgetPace(key, spent, budget) {
    var range = periodRangeOf(key);
    var dim = U.diffDays(range.end, range.start) + 1;
    var today = todayStr();
    var elapsed;
    if (today < range.start) elapsed = 0;
    else if (today > range.end) elapsed = dim;
    else elapsed = Math.min(dim, U.diffDays(today, range.start) + 1);
    return paceFrom(dim, elapsed, spent, budget);
  }
  function paceAlertText(a) {
    if (a.status === 'over') return '예산 초과 +' + U.won(Math.abs(a.remaining)) + ' · 지출 ' + U.fmt(a.spent) + ' / 예산 ' + U.fmt(a.budget) + '원';
    return '월말 예상 ' + U.fmt(a.projectedEnd) + '원 (+' + U.fmt(a.projectedOver) + '원 초과 예상) · 남은 ' + a.daysLeft + '일 하루 권장 ' + U.fmt(a.dailySafeAllowance) + '원';
  }
  function getPaceAlerts() {
    var key = curMonthKey();
    var list = monthTx(key).filter(function (t) { return t.type === 'expense'; });
    var spentByCat = {};
    list.forEach(function (t) { spentByCat[t.category] = (spentByCat[t.category] || 0) + (Number(t.amount) || 0); });
    var out = [];
    Object.keys(state.budgets || {}).forEach(function (cat) {
      var b = Number(state.budgets[cat]) || 0;
      if (!(b > 0)) return;
      var sp = spentByCat[cat] || 0;
      var p = budgetPace(key, sp, b);
      if (p.status === 'over' || p.status === 'fast') {
        var ci = D.catInfo('expense', cat);
        out.push(Object.assign({ kind: 'pace', scope: 'category', id: 'cat:' + cat, name: cat, icon: ci.icon || '💸', category: cat }, p));
      }
    });
    Object.keys(state.groupBudgets || {}).forEach(function (gid) {
      var b = Number(state.groupBudgets[gid]) || 0;
      if (!(b > 0)) return;
      var g = D.majorGroupInfo(gid);
      if (!g || g.id !== gid) return;
      var sp = g.cats.reduce(function (acc, c) { return acc + (spentByCat[c] || 0); }, 0);
      var p = budgetPace(key, sp, b);
      if (p.status === 'over' || p.status === 'fast') {
        out.push(Object.assign({ kind: 'pace', scope: 'group', id: 'grp:' + gid, name: g.name + ' 대분류', icon: g.icon, groupId: gid }, p));
      }
    });
    out.sort(function (a, b) {
      if (a.status !== b.status) return a.status === 'over' ? -1 : 1;
      return (b.projectedOver - a.projectedOver) || (b.spentRatio - a.spentRatio);
    });
    return out;
  }
  function majorStats(key) {
    var list = monthTx(key).filter(function (t) { return t.type === 'expense'; });
    var totals = {};
    list.forEach(function (t) { totals[t.category] = (totals[t.category] || 0) + (Number(t.amount) || 0); });
    var grand = 0;
    Object.keys(totals).forEach(function (k) { grand += totals[k]; });
    var groups = D.MAJOR_GROUPS.map(function (g) {
      var items = g.cats.map(function (cat) {
        var ci = D.catInfo('expense', cat);
        return { cat: cat, name: ci.name || cat, icon: ci.icon || '💸', amount: totals[cat] || 0 };
      }).filter(function (x) { return x.amount > 0; });
      if (g.id === 'etc') {
        Object.keys(totals).forEach(function (cat) {
          var known = D.MAJOR_GROUPS.some(function (mg) { return mg.cats.indexOf(cat) >= 0; });
          if (!known && totals[cat] > 0) {
            var ci2 = D.catInfo('expense', cat);
            items.push({ cat: cat, name: ci2.name || cat, icon: ci2.icon || '💸', amount: totals[cat] });
          }
        });
      }
      items.sort(function (a, b) { return b.amount - a.amount; });
      var total = items.reduce(function (a, x) { return a + x.amount; }, 0);
      var budget = Number(state.groupBudgets && state.groupBudgets[g.id]) || 0;
      var sumCatBudget = g.cats.reduce(function (a, cat) { return a + (Number(state.budgets[cat]) || 0); }, 0);
      return { id: g.id, name: g.name, icon: g.icon, color: g.color, total: total, items: items, budget: budget, sumCatBudget: sumCatBudget, pace: budget > 0 ? budgetPace(key, total, budget) : null };
    }).filter(function (g) { return g.total > 0 || g.budget > 0; });
    groups.sort(function (a, b) { return b.total - a.total; });
    groups.forEach(function (g) { g.share = grand > 0 ? (g.total / grand) * 100 : 0; });
    return { groups: groups, grand: grand };
  }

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
        var pace = b > 0 ? budgetPace(key, s, b) : null;
        rows.push({ cat: c, budget: b, spent: s, pct: pct, state: st, remain: b - s, pace: pace, fast: !!(pace && pace.status === 'fast') });
      }
    });
    function rank(r) {
      if ((r.pace && r.pace.status === 'over') || r.state === 'over') return 0;
      if ((r.pace && r.pace.status === 'fast') || r.state === 'warn') return 1;
      if (r.state === 'none') return 2;
      return 3;
    }
    rows.sort(function (a, b) { return (rank(a) - rank(b)) || (b.pct - a.pct) || (b.spent - a.spent); });
    var totalPct = totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0;
    return { rows: rows, totalBudget: totalBudget, totalSpent: totalSpent, totalPct: totalPct, state: totalBudget > 0 ? pctClass(totalPct) : 'none', pace: totalBudget > 0 ? budgetPace(key, totalSpent, totalBudget) : null };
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

  /* ============================================================
     v3.2.0 — 월 총 생활비 예산 + 정기 지출/자동이체(고정·변동)
     ============================================================ */
  function riMonthKeyOf(key) {
    var range = periodRangeOf(key);
    return U.monthKeyOf(range.end);
  }
  function riDueDateIn(cm, day) {
    var y = Number(String(cm).slice(0, 4)), m = Number(String(cm).slice(5, 7)) - 1;
    return U.ymd(U.safeDate(y, m, Number(day) || 1));
  }
  /* 고정 금액(자동이체)은 결제일이 된 달에 한 번만 자동 기록 — 기록표(recorded)와 기존 거래를 모두 확인해서 멱등 */
  function autoRegisterFixedRecurringItems() {
    if (!state || !Array.isArray(state.recurringItems) || !state.recurringItems.length) return 0;
    var today = todayStr();
    var cm = U.monthKeyOf(today);
    var added = 0, changed = false;
    state.recurringItems.forEach(function (r) {
      if (!r || !r.active || r.kind !== 'fixed' || r.autoRegister === false) return;
      r.recorded = r.recorded || {};
      r.skipped = r.skipped || {};
      if (r.recorded[cm] || r.skipped[cm]) return;
      var due = riDueDateIn(cm, r.day);
      if (today < due) return; /* 아직 결제일 전 → 예정(미출금)으로만 예약 */
      /* 방어적 중복 확인: 이미 같은 항목·같은 달 자동이체 거래가 있으면 다시 만들지 않음 */
      var existing = state.transactions.filter(function (tx) {
        return tx.source === 'recurringItem' && tx.recurringItemId === r.id && tx.riPeriod === cm;
      })[0];
      if (existing) { r.recorded[cm] = { txId: existing.id, amount: Number(existing.amount) || 0, at: today }; changed = true; return; }
      var amount = Math.max(0, Math.round(Number(r.amount) || 0));
      var txId = U.uid();
      state.transactions.push({
        id: txId, type: 'expense', date: due, time: '09:00', amount: amount,
        category: r.category, payment: r.payment, memo: r.name + ' (자동이체)',
        source: 'recurringItem', recurringItemId: r.id, riPeriod: cm, riKind: 'fixed', autoDebit: true
      });
      r.recorded[cm] = { txId: txId, amount: amount, at: today };
      added++; changed = true;
    });
    if (changed) saveState();
    return added;
  }
  function recurringItemPending(cm) {
    cm = cm || U.monthKeyOf(todayStr());
    return (state.recurringItems || []).filter(function (r) {
      return r && r.active && r.kind === 'variable' && !(r.recorded && r.recorded[cm]);
    });
  }
  /* 월 총 생활비 예산 대비 실제 남은 자유 생활비 계산
     · 고정 자동이체 = 이번 달 고정 recurringItems(완료·예정) + 기존 고정지출 recurring(활성·이번 달)
     · 변동 정기 지출 = 입력 완료한 실제 금액 + 아직 미입력인 항목은 참고 예상액으로 예약
     · 일반 지출 = 그 밖의 이번 기간 지출 */
  function freeBudgetStats(key) {
    var range = periodRangeOf(key);
    var cm = riMonthKeyOf(key);
    var mm = Number(String(cm).slice(5, 7));
    var today = todayStr();
    var budget = Math.max(0, Number(state.monthlyBudget) || 0);
    var fixedAuto = 0, fixedPaid = 0, fixedScheduled = 0, legacyFixed = 0;
    var variableActual = 0, variableEstimate = 0, variableCount = 0, variablePendingCount = 0;
    var fixedRows = [], variableRows = [];
    (state.recurringItems || []).forEach(function (r) {
      if (!r || !r.active) return;
      var rec = r.recorded && r.recorded[cm];
      var due = riDueDateIn(cm, r.day);
      if (r.kind === 'fixed') {
        var amt = rec ? (Number(rec.amount) || 0) : Math.max(0, Math.round(Number(r.amount) || 0));
        fixedAuto += amt;
        if (rec) fixedPaid += amt; else fixedScheduled += amt;
        fixedRows.push({ item: r, due: due, paid: !!rec, amount: amt });
      } else {
        if (rec) {
          var actual = Number(rec.amount) || 0;
          variableActual += actual; variableCount++;
          variableRows.push({ item: r, due: due, paid: true, amount: actual });
        } else {
          var est = Math.max(0, Math.round(Number(r.amount) || 0));
          variableEstimate += est; variableCount++; variablePendingCount++;
          variableRows.push({ item: r, due: due, paid: false, amount: est });
        }
      }
    });
    (state.recurring || []).forEach(function (r) {
      if (!r || !r.active) return;
      var inMonth = r.cycle !== 'yearly' || Number(r.month) === mm;
      if (!inMonth) return;
      legacyFixed += Math.max(0, Number(r.amount) || 0);
    });
    /* 일반 지출: 정기 지출 자동/수동 기록으로 이미 위 줄에 반영된 거래는 제외해 이중 계산 방지 */
    var riById = {}, legacyActive = {}, legacyMonthSet = {};
    (state.recurringItems || []).forEach(function (r) { if (r && r.id) riById[r.id] = r; });
    (state.recurring || []).forEach(function (r) {
      if (r && r.active) {
        legacyActive[r.id] = r;
        if (r.cycle !== 'yearly' || Number(r.month) === mm) legacyMonthSet[r.id] = true;
      }
    });
    var generalSpend = 0;
    monthTx(key).forEach(function (t) {
      if (t.type !== 'expense') return;
      if (t.source === 'recurringItem' && riById[t.recurringItemId]) return;
      if (t.source === 'recurring' && legacyActive[t.recurringId]) {
        var lr = legacyActive[t.recurringId];
        if (lr.cycle !== 'yearly' || Number(lr.month) === Number(U.monthKeyOf(t.date).slice(5, 7))) return;
      }
      generalSpend += Number(t.amount) || 0;
    });
    var fixedTotal = fixedAuto + legacyFixed;
    var variableTotal = variableActual + variableEstimate;
    var committed = fixedTotal + variableTotal + generalSpend;
    var remaining = budget - committed;
    var dim = U.diffDays(range.end, range.start) + 1;
    var elapsed = today < range.start ? 0 : today > range.end ? dim : Math.min(dim, U.diffDays(today, range.start) + 1);
    var daysLeft = Math.max(0, dim - elapsed);
    var dailySafe = remaining > 0 ? Math.round(daysLeft > 0 ? remaining / daysLeft : remaining) : 0;
    var usedPct = budget > 0 ? Math.min(999, Math.max(0, (committed / budget) * 100)) : 0;
    var status = budget <= 0 ? 'none' : remaining < 0 ? 'over' : (remaining < budget * 0.15 ? 'tight' : 'ok');
    return {
      key: key, cm: cm, budget: budget, elapsed: elapsed, dim: dim, daysLeft: daysLeft,
      fixedAuto: fixedAuto, fixedPaid: fixedPaid, fixedScheduled: fixedScheduled, legacyFixed: legacyFixed, fixedTotal: fixedTotal,
      variableActual: variableActual, variableEstimate: variableEstimate, variableTotal: variableTotal,
      variableCount: variableCount, variablePendingCount: variablePendingCount,
      fixedRows: fixedRows, variableRows: variableRows,
      generalSpend: generalSpend, committed: committed, remaining: remaining,
      dailySafe: dailySafe, usedPct: usedPct, status: status, pendingItems: recurringItemPending(cm)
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
  /* 월 평균 주행거리(km) — 차량 정보에 직접 입력했으면 그 값, 아니면 주유 기록의 주행 추이로 자동 계산 */
  function monthlyDrivingKm() {
    if (state && state.car && Number(state.car.monthlyKm) > 0) return Math.round(Number(state.car.monthlyKm));
    var logs = (state && state.car && Array.isArray(state.car.fuelLogs)) ? state.car.fuelLogs.slice().sort(cmpFuel) : [];
    if (logs.length >= 2) {
      var first = logs[0], last = logs[logs.length - 1];
      var days = U.diffDays(last.date, first.date);
      var km = (Number(last.odometer) || 0) - (Number(first.odometer) || 0);
      if (days > 0 && km > 0) return Math.max(100, Math.round(km / days * 30));
    }
    return 1000;
  }

  /* 소모품 교체 통계 — 실제 교체 이력(lastKm·lastDate)이 있을 때만 다음 교체 km·날짜를 계산해요.
     교체 이력이 없으면 절대 현재 km 로 임의의 다음 주기를 만들지 않고 「미등록」 상태로 둡니다.
     · nextDueKm   = lastKm + intervalKm
     · dateByTime  = lastDate + intervalMonths
     · dateByKm    = 오늘 + 남은 km / (월 평균 주행거리 ÷ 30)
     · nextDueDate = dateByTime 과 dateByKm 중 먼저 오는 날 */
  function consumableStats(c) {
    var odo = Number(state.car.odometer) || 0;
    var today = todayStr();
    var hasLastKm = !(c.lastKm === null || c.lastKm === undefined || c.lastKm === '');
    var hasLastDate = !!c.lastDate;
    var hasHistory = hasLastKm || hasLastDate;
    var monthlyKm = monthlyDrivingKm();
    var notifyKm = (c.notifyKm === null || c.notifyKm === undefined || c.notifyKm === '') ? 1000 : Math.max(0, Number(c.notifyKm) || 0);
    var notifyDays = (c.notifyDays === null || c.notifyDays === undefined || c.notifyDays === '') ? 30 : Math.max(0, Number(c.notifyDays) || 0);
    if (!hasHistory) {
      return {
        kmLeft: null, kmPct: null, daysLeft: null, timePct: null, pct: null,
        status: 'unregistered', endDate: null, dateByTime: null, dateByKm: null,
        nextDueKm: null, nextDueDate: null, monthlyKm: monthlyKm,
        notifyKm: notifyKm, notifyDays: notifyDays,
        hasKm: false, hasTime: false, estimatedKm: false, hasHistory: false
      };
    }
    var baseKm = hasLastKm ? Math.round(Number(c.lastKm) || 0) : null;
    var hasKm = Number(c.intervalKm) > 0 && hasLastKm && odo > 0;
    var hasTime = Number(c.intervalMonths) > 0 && hasLastDate;
    var nextDueKm = (Number(c.intervalKm) > 0 && hasLastKm) ? (baseKm + Number(c.intervalKm)) : null;
    var kmLeft = (nextDueKm !== null && odo > 0) ? nextDueKm - odo : null;
    var kmPct = hasKm ? Math.max(0, Math.min(100, (kmLeft / Number(c.intervalKm)) * 100)) : null;
    var dateByTime = hasTime ? U.addMonths(c.lastDate, Number(c.intervalMonths)) : null;
    var dateByKm = null;
    if (nextDueKm !== null && odo > 0 && monthlyKm > 0) {
      if (kmLeft <= 0) dateByKm = today;
      else {
        var daysToKm = Math.round(kmLeft / monthlyKm * 30);
        dateByKm = U.addDays(today, Math.max(1, daysToKm));
      }
    }
    var nextDueDate = null;
    if (dateByTime && dateByKm) nextDueDate = dateByTime < dateByKm ? dateByTime : dateByKm;
    else nextDueDate = dateByTime || dateByKm || null;
    var daysLeft = nextDueDate ? U.diffDays(nextDueDate, today) : null;
    var baseStart = c.lastDate || today;
    var totalDays = nextDueDate ? Math.max(1, U.diffDays(nextDueDate, baseStart)) : null;
    var timePct = nextDueDate ? Math.max(0, Math.min(100, (daysLeft / totalDays) * 100)) : null;
    var vals = [];
    if (kmPct !== null) vals.push(kmPct);
    if (timePct !== null) vals.push(timePct);
    var pct = vals.length ? Math.min.apply(null, vals) : null;
    var status = 'none';
    if (kmLeft !== null || daysLeft !== null) {
      var over = (kmLeft !== null && kmLeft <= 0) || (daysLeft !== null && daysLeft <= 0);
      var soon = (kmLeft !== null && kmLeft <= notifyKm) || (daysLeft !== null && daysLeft <= notifyDays) || (pct !== null && pct <= 15);
      status = over ? 'over' : soon ? 'soon' : 'ok';
    }
    return {
      kmLeft: kmLeft, kmPct: kmPct, daysLeft: daysLeft, timePct: timePct, pct: pct,
      status: status, endDate: nextDueDate, dateByTime: dateByTime, dateByKm: dateByKm,
      nextDueKm: nextDueKm, nextDueDate: nextDueDate, monthlyKm: monthlyKm,
      notifyKm: notifyKm, notifyDays: notifyDays,
      hasKm: hasKm, hasTime: hasTime, estimatedKm: false, hasHistory: true
    };
  }
  function carDueItems() {
    return sortedConsumables().filter(function (x) { return x.c.notify !== false && (x.s.status === 'over' || x.s.status === 'soon'); });
  }
  function sortedConsumables() {
    var list = state.car.consumables.map(function (c) { return { c: c, s: consumableStats(c) }; });
    var order = { over: 0, soon: 1, ok: 2, none: 3, unregistered: 4 };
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
    if (tx.source === 'recurringItem') b += tx.riKind === 'variable' ? '<span class="badge warn">📝 변동 정기</span>' : '<span class="badge blue">🔒 자동이체</span>';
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
  function quickPresetsList() {
    if (!Array.isArray(state.quickPresets)) state.quickPresets = [];
    return state.quickPresets;
  }
  function quickPresetIcon(t) {
    return (t && t.icon) ? t.icon : D.catInfo(t ? t.type : 'expense', t ? t.category : '기타').icon;
  }
  function templateChipsHTML(opts) {
    opts = opts || {};
    var list = quickPresetsList();
    var html = list.map(function (t) {
      var amtTxt = Number(t.amount) > 0 ? ' <b>' + U.fmt(t.amount) + '</b>' : (t.type === 'income' ? ' <b class="tpl-inc">수입</b>' : '');
      return '<button type="button" class="tpl-chip" data-action="apply-template" data-id="' + esc(t.id) + '">' +
        quickPresetIcon(t) + ' ' + esc(t.name) + amtTxt + '</button>';
    }).join('');
    var manage = '';
    if (opts.manage) {
      manage = '<button type="button" class="tpl-chip tpl-manage" data-action="open-quick-presets" data-mode="add" aria-label="빠른 항목 추가">＋ 항목 추가</button>' +
        '<button type="button" class="tpl-chip tpl-manage tpl-edit" data-action="open-quick-presets" data-mode="list" aria-label="빠른 항목 편집">편집</button>';
    }
    if (opts.wrap) {
      return '<div class="tpl-scroll">' + (html || '<span class="month-sub" style="padding:8px 4px;white-space:nowrap">빠른 항목이 없어요</span>') + '</div>' +
        '<div class="tpl-manage-wrap">' + manage + '</div>';
    }
    return html + manage;
  }

  /* ---------- v3.2.0 — 홈 빠른 입력 칩(항목) 추가·수정·삭제·순서 변경 ---------- */
  function openQuickPresetsModal(mode) {
    qpState.showForm = mode === 'add';
    qpState.editId = null;
    renderQuickPresetsModal();
  }
  function renderQuickPresetsModal() {
    var list = quickPresetsList();
    var html = modalHead('⚡ 홈 빠른 입력 항목 관리', '홈 화면 빠른 입력 칩을 내 생활에 맞게 추가·수정·삭제·순서 변경해요 · ' + list.length + '개');
    html += '<div class="qp-list" id="qpList">';
    if (!list.length) {
      html += '<div class="empty" style="padding:14px 8px"><span class="em-ico">⚡</span>아직 빠른 항목이 없어요.<br>「＋ 항목 추가」로 자주 쓰는 지출·수입을 등록해 보세요.</div>';
    }
    list.forEach(function (t, i) {
      html += '<div class="qp-row" data-qp-id="' + esc(t.id) + '" data-qp-name="' + esc(t.name) + '">' +
        '<div class="qp-ico">' + quickPresetIcon(t) + '</div>' +
        '<div class="qp-main"><div class="qp-name">' + esc(t.name) + ' <span class="badge ' + (t.type === 'income' ? 'ok' : 'blue') + '">' + (D.TYPE_LABEL[t.type] || '지출') + '</span></div>' +
        '<div class="qp-sub">' + esc(t.category) + ' · ' + esc(payInfoOf(t.payment).name) + ' · ' + U.won(t.amount || 0) + (t.memo ? ' · ' + esc(t.memo) : '') + '</div></div>' +
        '<div class="qp-acts">' +
        '<button type="button" class="mini-btn" data-action="qp-move-up" data-id="' + esc(t.id) + '"' + (i === 0 ? ' disabled' : '') + ' aria-label="위로">▲</button>' +
        '<button type="button" class="mini-btn" data-action="qp-move-down" data-id="' + esc(t.id) + '"' + (i === list.length - 1 ? ' disabled' : '') + ' aria-label="아래로">▼</button>' +
        '<button type="button" class="mini-btn" data-action="qp-edit" data-id="' + esc(t.id) + '" aria-label="수정">✏️</button>' +
        '<button type="button" class="mini-btn" data-action="qp-delete" data-id="' + esc(t.id) + '" aria-label="삭제">🗑️</button>' +
        '</div></div>';
    });
    html += '</div>';
    if (qpState.showForm) {
      var editing = qpState.editId ? list.filter(function (x) { return x.id === qpState.editId; })[0] : null;
      var t = editing || { icon: '⚡', name: '', type: 'expense', category: D.CATEGORIES.expense[0].name, payment: 'credit', amount: '', memo: '' };
      var type = t.type === 'income' ? 'income' : 'expense';
      var cats = D.CATEGORIES[type].map(function (c) { return '<option value="' + esc(c.name) + '"' + (t.category === c.name ? ' selected' : '') + '>' + c.icon + ' ' + esc(c.name) + '</option>'; }).join('');
      var pays = payList().map(function (p) { return '<option value="' + esc(p.id) + '"' + (t.payment === p.id ? ' selected' : '') + '>' + esc(p.icon || '💳') + ' ' + esc(p.name) + '</option>'; }).join('');
      html += '<div class="qp-form" id="qpForm">' +
        '<div class="mini-label">' + (editing ? '✏️ 빠른 항목 수정' : '＋ 새 빠른 항목') + '</div>' +
        '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="qpIcon" style="margin-top:0">아이콘(이모지)</label><input class="input" id="qpIcon" type="text" maxlength="4" value="' + esc(t.icon || '⚡') + '"></div>' +
        '<div class="form-row"><label class="mini-label" for="qpName" style="margin-top:0">이름</label><input class="input" id="qpName" type="text" placeholder="예: 아메리카노" maxlength="20" value="' + esc(t.name || '') + '"></div></div>' +
        '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="qpType" style="margin-top:0">구분</label><select class="input" id="qpType"><option value="expense"' + (type === 'expense' ? ' selected' : '') + '>💸 지출</option><option value="income"' + (type === 'income' ? ' selected' : '') + '>💰 수입</option></select></div>' +
        '<div class="form-row"><label class="mini-label" for="qpAmount" style="margin-top:0">기본 금액(원)</label><input class="input" id="qpAmount" type="text" inputmode="numeric" placeholder="예: 4500" value="' + (t.amount ? U.fmt(t.amount) : '') + '"></div></div>' +
        '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="qpCat" style="margin-top:0">카테고리</label><select class="input" id="qpCat">' + cats + '</select></div>' +
        '<div class="form-row"><label class="mini-label" for="qpPay" style="margin-top:0">결제수단</label><select class="input" id="qpPay">' + pays + '</select></div></div>' +
        '<div class="form-row"><label class="mini-label" for="qpMemo" style="margin-top:0">메모 (선택)</label><input class="input" id="qpMemo" type="text" placeholder="예: 아메리카노" maxlength="60" value="' + esc(t.memo || '') + '"></div>' +
        '<div class="qp-form-foot"><button type="button" class="btn btn-ghost btn-sm" data-action="qp-form-cancel">취소</button>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="save-quick-preset">' + (editing ? '수정 저장' : '항목 추가') + '</button></div>' +
        '</div>';
    }
    html += '<div class="modal-foot">' + (qpState.showForm ? '' : '<button type="button" class="btn btn-primary" data-action="qp-form-add">＋ 항목 추가</button>') +
      '<button type="button" class="btn btn-soft" data-action="modal-close">완료</button></div>';
    openModal(html);
  }
  function saveQuickPresetForm() {
    var nameEl = document.getElementById('qpName');
    var name = nameEl ? nameEl.value.trim() : '';
    if (!name) { showToast('이름을 입력해 주세요'); return; }
    var icon = (document.getElementById('qpIcon').value || '').trim() || '⚡';
    var type = document.getElementById('qpType').value === 'income' ? 'income' : 'expense';
    var amount = Math.max(0, Math.round(U.num(document.getElementById('qpAmount').value)));
    var category = document.getElementById('qpCat').value;
    if (!D.CATEGORIES[type].some(function (c) { return c.name === category; })) category = D.CATEGORIES[type][0].name;
    var payment = document.getElementById('qpPay').value;
    if (!payList().some(function (p) { return p.id === payment; })) payment = type === 'income' ? 'account' : (payList()[0] ? payList()[0].id : 'credit');
    var memo = document.getElementById('qpMemo').value.trim();
    snapshot();
    var list = quickPresetsList();
    if (qpState.editId) {
      var t = list.filter(function (x) { return x.id === qpState.editId; })[0];
      if (t) Object.assign(t, { icon: icon.slice(0, 4), name: name.slice(0, 20), type: type, category: category, payment: payment, amount: amount, memo: memo.slice(0, 60) });
      showToast('빠른 항목을 수정했어요');
    } else {
      list.push({ id: 'qp-' + U.uid(), icon: icon.slice(0, 4), name: name.slice(0, 20), type: type, category: category, payment: payment, amount: amount, memo: memo.slice(0, 60) });
      showToast('빠른 항목을 추가했어요 · 홈 칩에 바로 표시돼요');
    }
    saveState(); qpState.showForm = false; qpState.editId = null;
    renderAll(); renderQuickPresetsModal();
  }
  function deleteQuickPreset(id) {
    var list = quickPresetsList();
    var i = list.findIndex(function (x) { return x.id === id; });
    if (i < 0) return;
    snapshot();
    var nm = list[i].name;
    list.splice(i, 1);
    saveState(); renderAll(); renderQuickPresetsModal();
    showToast('「' + nm + '」 빠른 항목을 삭제했어요', '되돌리기', undoLast);
  }
  function moveQuickPreset(id, dir) {
    var list = quickPresetsList();
    var i = list.findIndex(function (x) { return x.id === id; });
    var j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    snapshot();
    var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    saveState(); renderAll(); renderQuickPresetsModal();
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
    var fb = freeBudgetStats(key);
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
    var pillText, pillCls = '', barCls = '', subText, remain = 0, barW = 0;
    if (bud.totalBudget > 0) {
      var pct = bud.totalPct;
      pillText = '예산 ' + Math.round(pct) + '%';
      if (pct >= 100) { pillCls = 'over'; barCls = 'over'; }
      else if (pct >= 80) { pillCls = 'warn'; barCls = 'warn'; }
      remain = bud.totalBudget - bud.totalSpent;
      subText = '총 예산 ' + U.won(bud.totalBudget) + ' · ' + (remain >= 0 ? '남은 예산 ' + U.won(remain) : '예산 초과 ' + U.won(-remain));
      barW = Math.min(100, bud.totalPct);
    } else if (fb.budget > 0) {
      pillText = '생활비 예산 ' + Math.round(fb.usedPct) + '%';
      if (fb.status === 'over') { pillCls = 'over'; barCls = 'over'; }
      else if (fb.status === 'tight') { pillCls = 'warn'; barCls = 'warn'; }
      subText = '월 총 생활비 예산 ' + U.won(fb.budget) + ' · ' + (fb.remaining >= 0 ? '남은 자유 생활비 ' + U.won(fb.remaining) : '생활비 예산 초과 ' + U.won(-fb.remaining));
      barW = Math.min(100, fb.usedPct);
    } else {
      pillText = '예산 미설정';
      subText = '카테고리 예산을 설정하면 사용률과 경고를 보여드려요';
    }
    var heroLabel = U.monthLabel(key) + (paydayVal() > 1 ? ' 정산 (' + periodSub(key) + ')' : '') + ' · 총 지출';
    var heroBudget = bud.totalBudget > 0 || fb.budget > 0;
    document.getElementById('homeHero').innerHTML =
      '<div class="hero">' +
        '<div class="hero-label">' + heroLabel + '</div>' +
        '<div class="hero-amt-row"><div class="hero-amount">' + U.fmt(tot.expense) + '<span>원</span></div>' +
          '<div class="hero-pill ' + pillCls + '">' + pillText + '</div></div>' +
        (heroBudget ? '<div class="hero-bar ' + barCls + '"><i style="width:' + barW.toFixed(1) + '%"></i></div>' : '') +
        '<div class="hero-sub">' + esc(subText) + '</div>' +
        '<div class="hero-stats">' +
          '<div><span>수입</span><b class="in">+' + U.fmt(tot.income) + '원</b></div>' +
          '<div><span>' + (bud.totalBudget > 0 ? '예산 남은 금액' : (fb.budget > 0 ? '남은 자유 생활비' : '예산 남은 금액')) + '</span><b>' + (bud.totalBudget > 0 ? (remain >= 0 ? U.fmt(remain) + '원' : '−' + U.fmt(-remain) + '원') : (fb.budget > 0 ? (fb.remaining >= 0 ? U.fmt(fb.remaining) + '원' : '−' + U.fmt(-fb.remaining) + '원') : '미설정')) + '</b></div>' +
        '</div>' +
        '<div class="hero-mini">' +
          '<div><span>월말 예상 잔액</span><b>' + (fc.expectedBalance >= 0 ? '+' : '−') + U.fmt(Math.abs(fc.expectedBalance)) + '원</b></div>' +
          '<div><span>일평균 변동지출</span><b>' + U.fmt(Math.round(fc.dailyAvg)) + '원</b></div>' +
        '</div>' +
      '</div>';
    renderHomeBadges(key);
    renderHomePaceCard(key);
    renderHomeFreeBudget(key);

    /* --- 목표 저축 --- */
    renderGoals();

    /* --- 템플릿 (빠른 입력 칩 — 사용자 자유 편집) --- */
    var tplEl = document.getElementById('homeTemplates');
    tplEl.innerHTML = '<div class="tpl-row tpl-row-manage" id="quickPresetRow">' + templateChipsHTML({ manage: true, wrap: true }) + '</div>';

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
        var homePaceBadge = (r.pace && r.pace.status === 'over') ? ' <span class="badge over">예산 초과</span>' : (r.pace && r.pace.status === 'fast') ? ' <span class="badge warn">🟠 지출 빠름</span>' : (r.state !== 'ok' ? ' <span class="badge ' + (r.state === 'over' ? 'over' : r.state === 'warn' ? 'warn' : '') + '">' + stateTxt + '</span>' : '');
        budCard += '<div class="bud-row" data-cat="' + esc(r.cat.name) + '"><div class="bud-top"><div class="bud-name">' + r.cat.icon + ' ' + esc(r.cat.name) + homePaceBadge +
          '</div><div class="bud-amt"><b>' + U.fmt(r.spent) + '</b>' + (r.budget > 0 ? ' / ' + U.fmt(r.budget) : '원') + '</div></div>' +
          (r.budget > 0 ? '<div class="pbar ' + (stateCls || '') + '"><i style="width:' + Math.min(100, r.pct).toFixed(1) + '%"></i></div>' : '') +
          (r.pace && (r.pace.status === 'fast' || r.pace.status === 'over') ? paceLineHTML(r.pace) : '') +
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
      var ptwHome = D.powertrainInfo(state.car.powertrain);
      var urgent = carDueItems().slice(0, 2);
      carCard += '<div class="car-model" style="font-size:14px">' + esc(state.car.model || '내 차') +
        ' <span class="badge blue">' + ptwHome.icon + ' ' + esc(ptwHome.name) + '</span></div>' +
        '<div class="car-plate">' + esc(state.car.plate || '번호판 미등록') + ' · 누적 ' + U.fmt(state.car.odometer || 0) + 'km</div>' +
        '<div class="forecast-grid" style="margin-top:10px">' +
          '<div><div class="s-label">' + U.monthLabel(key).split(' ')[1] + ' 주유비</div><div class="fc-val">' + U.fmt(Math.round(cs.fuelCost)) + '원</div></div>' +
          '<div><div class="s-label">월 주행거리</div><div class="fc-val">' + U.fmt(cs.dist) + 'km</div></div>' +
          '<div><div class="s-label">평균 실연비</div><div class="fc-val">' + (cs.avgEff ? cs.avgEff.toFixed(1) + ' ' + effUnit() : (oEff ? oEff.toFixed(1) + ' ' + effUnit() : '—')) + '</div></div>' +
        '</div>';
      if (urgent.length) {
        carCard += '<div class="divider"></div>' + urgent.map(function (x) {
          var badge = x.s.status === 'over' ? '<span class="badge due">교체 필요</span>' : '<span class="badge warn">임박</span>';
          var txt = x.s.kmLeft !== null && x.s.kmLeft <= 0 ? Math.abs(x.s.kmLeft).toLocaleString('ko-KR') + 'km 초과'
            : x.s.kmLeft !== null && x.s.kmLeft <= 1000 ? '남은 ' + U.fmt(x.s.kmLeft) + 'km'
            : (x.s.daysLeft !== null && x.s.daysLeft <= 30 ? (x.s.daysLeft <= 0 ? Math.abs(x.s.daysLeft) + '일 초과' : '남은 ' + x.s.daysLeft + '일') : (x.s.kmLeft !== null ? '남은 ' + U.fmt(x.s.kmLeft) + 'km' : (x.s.daysLeft !== null ? '남은 ' + x.s.daysLeft + '일' : '')));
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

  /* --- 홈: 예산 페이스 알림 카드 (지출이 빠르거나 초과한 예산만 표시) --- */
  function renderHomePaceCard(key) {
    var el = document.getElementById('homePaceCard');
    if (!el) return;
    if (key !== curMonthKey()) { el.innerHTML = ''; return; }
    var alerts = getPaceAlerts();
    if (!alerts.length) { el.innerHTML = ''; return; }
    var html = '<div class="card pace-card"><div class="card-head"><div class="card-title">⏱ 예산 페이스 알림 <span class="badge warn">' + alerts.length + '건</span></div>' +
      '<button type="button" class="btn btn-soft btn-xs" data-action="edit-budgets">예산 설정</button></div>';
    alerts.slice(0, 4).forEach(function (a) {
      var pct = a.pct;
      var badge = a.status === 'over' ? '<span class="badge due">🔴 예산 초과</span>' : '<span class="badge warn">🟠 지출 빠름 · 초과 예상</span>';
      html += '<div class="pace-row" data-pace-id="' + esc(a.id) + '" data-pace-status="' + a.status + '">' +
        '<div class="pace-top"><div class="pace-name">' + a.icon + ' ' + esc(a.name) + ' ' + badge + '</div><div class="pace-pct">' + pct + '%</div></div>' +
        '<div class="pbar ' + (a.status === 'over' ? 'over' : 'warn') + '"><i style="width:' + Math.min(100, pct).toFixed(1) + '%"></i></div>' +
        '<div class="pace-meta"><span>지출 ' + U.fmt(a.spent) + ' / 예산 ' + U.fmt(a.budget) + '원</span><span>남은 ' + a.daysLeft + '일</span></div>' +
        '<div class="pace-line">' + (a.status === 'over'
          ? '예산 초과 <b>+' + U.won(Math.abs(a.remaining)) + '</b> · 월말 예상 <b>' + U.fmt(a.projectedEnd) + '원</b>'
          : '월말 예상 <b>' + U.fmt(a.projectedEnd) + '원</b> (+' + U.fmt(a.projectedOver) + '원 초과 예상) · ' +
            (a.remaining > 0 ? '하루 권장 <b>' + U.fmt(a.dailySafeAllowance) + '원</b>' : '예산 소진')) + '</div>' +
        '</div>';
    });
    if (alerts.length > 4) html += '<p class="hint">외 ' + (alerts.length - 4) + '건 더 있어요 · 알림 벨에서 모두 확인할 수 있어요</p>';
    html += '</div>';
    el.innerHTML = html;
  }

  /* --- 홈: 월 총 생활비 예산 · 실제 남은 자유 생활비 · 이번 달 입력 대기 (변동 정기 지출) --- */
  function renderHomeFreeBudget(key) {
    var box = document.getElementById('homeFreeBudget');
    var pendBox = document.getElementById('homeRiPending');
    if (!box) return;
    var fb = freeBudgetStats(key);
    var stBadge = fb.status === 'over' ? '<span class="badge due">예산 초과</span>' : fb.status === 'tight' ? '<span class="badge warn">빠듯해요</span>' : '<span class="badge ok">여유</span>';
    if (!(fb.budget > 0)) {
      box.innerHTML = '<div class="card free-budget-card unset" id="freeBudgetCard">' +
        '<div class="card-head"><div class="card-title">💰 월 총 생활비 예산</div>' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="edit-budgets">예산 설정</button></div>' +
        '<p class="hint" style="margin:0">월 총 생활비 예산을 정하면 고정 자동이체·변동 정기 지출·일반 지출을 빼고 <b>실제 남은 자유 생활비</b>와 <b>하루 권장 금액</b>을 보여드려요.</p>' +
        '<div class="set-actions" style="margin-top:10px"><button type="button" class="btn btn-primary btn-sm" data-action="edit-budgets">월 총 생활비 예산 설정</button>' +
        '<button type="button" class="btn btn-soft btn-sm" data-action="open-recurring-items">정기 지출 · 자동이체 관리</button></div>' +
        '</div>';
    } else {
      var fixedCnt = fb.fixedRows.length + (fb.legacyFixed > 0 ? 1 : 0);
      var varSub = '입력 ' + Math.max(0, fb.variableCount - fb.variablePendingCount) + '건' + (fb.variablePendingCount ? ' · 대기 ' + fb.variablePendingCount + '건(예상 ' + U.fmt(fb.variableEstimate) + '원)' : '');
      box.innerHTML = '<div class="card free-budget-card" id="freeBudgetCard" data-free-budget-status="' + fb.status + '" data-free-budget-remaining="' + fb.remaining + '">' +
        '<div class="card-head"><div class="card-title">💰 이번 달 자유 생활비 ' + stBadge + '</div>' +
          '<div class="set-actions"><button type="button" class="btn btn-soft btn-xs" data-action="open-recurring-items">정기 지출 관리</button>' +
          '<button type="button" class="btn btn-soft btn-xs" data-action="edit-budgets">예산 수정</button></div></div>' +
        '<div class="fb-rows">' +
          '<div class="fb-row total"><span>월 총 생활비 예산</span><b data-fb="budget">' + U.fmt(fb.budget) + '원</b></div>' +
          '<div class="fb-row minus"><span>− 고정 자동이체 <small>완료·예정 ' + fixedCnt + '건</small></span><b data-fb="fixed">' + U.fmt(fb.fixedTotal) + '원</b></div>' +
          (fb.fixedRows.length ? '<div class="fb-sub">' + fb.fixedRows.map(function (x) {
            return '<span class="fb-mini">' + esc(x.item.name) + ' ' + U.fmt(x.amount) + '원 ' + (x.paid ? '<i class="fb-paid">자동이체 완료</i>' : '<i class="fb-sched">' + x.due.slice(5) + ' 예정</i>') + '</span>';
          }).join('') + (fb.legacyFixed > 0 ? '<span class="fb-mini">기존 고정지출 ' + U.fmt(fb.legacyFixed) + '원</span>' : '') + '</div>' : '') +
          '<div class="fb-row minus"><span>− 변동 정기 지출 <small>' + varSub + '</small></span><b data-fb="variable">' + U.fmt(fb.variableTotal) + '원</b></div>' +
          (fb.variableRows.length ? '<div class="fb-sub">' + fb.variableRows.map(function (x) {
            return '<span class="fb-mini">' + esc(x.item.name) + ' ' + U.fmt(x.amount) + '원 ' + (x.paid ? '<i class="fb-paid">입력 완료</i>' : '<i class="fb-sched">예상 · 입력 대기</i>') + '</span>';
          }).join('') + '</div>' : '') +
          '<div class="fb-row minus"><span>− 일반 지출</span><b data-fb="general">' + U.fmt(fb.generalSpend) + '원</b></div>' +
          '<div class="fb-row result' + (fb.remaining < 0 ? ' over' : '') + '"><span>= 실제 남은 자유 생활비</span><b data-fb="remaining">' + (fb.remaining < 0 ? '−' : '') + U.fmt(Math.abs(fb.remaining)) + '원</b></div>' +
        '</div>' +
        '<div class="fb-foot"><span>남은 <b data-fb="daysLeft">' + fb.daysLeft + '</b>일 · 하루 권장 <b data-fb="daily">' + U.fmt(fb.dailySafe) + '원</b></span>' +
          '<span class="fb-used">' + Math.round(fb.usedPct) + '% 사용' + (fb.remaining < 0 ? ' · ' + U.won(-fb.remaining) + ' 초과' : '') + '</span></div>' +
        '</div>';
    }
    if (pendBox) {
      var pend = fb.pendingItems;
      if (!pend.length) { pendBox.innerHTML = ''; }
      else {
        var ph = '<div class="card pending-bills-card" id="riPendingCard">' +
          '<div class="card-head"><div class="card-title">📋 이번 달 입력 대기 (변동 정기 지출) <span class="badge warn">' + pend.length + '건</span></div>' +
          '<button type="button" class="btn btn-soft btn-xs" data-action="open-recurring-items">정기 지출 관리</button></div>' +
          '<p class="hint" style="margin-top:0">매달 금액이 달라지는 항목이에요. 실제 금액을 입력하고 <b>금액 입력 후 등록</b>을 누르면 가계부에 기록돼요. (미입력 항목은 참고 예상액으로 자유 생활비에서 미리 빼 두었어요.)</p>' +
          '<div class="alert-list">';
        pend.forEach(function (r) {
          ph += '<div class="alert-row ri-pending-row" data-ri-id="' + r.id + '">' +
            '<div class="alert-ico">📝</div><div class="alert-main">' +
            '<div class="alert-name">' + esc(r.name) + ' <span class="badge">매월 ' + r.day + '일' + (r.day >= U.parseYmd(todayStr()).getDate() ? ' · D-' + (r.day - U.parseYmd(todayStr()).getDate()) : '') + '</span></div>' +
            '<div class="alert-sub">참고 예상액 ' + U.won(r.amount) + ' · ' + esc(r.category) + ' · ' + esc(payInfoOf(r.payment).name) + (r.memo ? ' · ' + esc(r.memo) : '') + '</div>' +
            '<div class="alert-acts"><button type="button" class="btn btn-primary btn-xs" data-action="ri-enter-amount" data-id="' + r.id + '">금액 입력 후 등록</button>' +
            '<button type="button" class="btn btn-soft btn-xs" data-action="edit-recurring-item" data-id="' + r.id + '">수정</button></div>' +
            '</div></div>';
        });
        ph += '</div></div>';
        pendBox.innerHTML = ph;
      }
    }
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
      '<div class="set-actions"><button type="button" class="btn btn-soft btn-xs" data-action="open-inst-calc">🧮 할부 계산기</button>' +
      '<button type="button" class="btn btn-soft btn-xs" data-action="add-payment">＋ 결제수단</button>' +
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

  function paceLineHTML(p) {
    if (!p) return '';
    var cls = p.status === 'over' ? 'over' : p.status === 'fast' ? 'fast' : 'ok';
    var txt;
    if (p.status === 'over') {
      txt = '🔴 예산 초과 +' + U.won(Math.abs(p.remaining)) + ' · 월말 예상 ' + U.fmt(p.projectedEnd) + '원';
    } else if (p.status === 'fast') {
      txt = '🟠 지출 빠름 · 월말 예상 ' + U.fmt(p.projectedEnd) + '원 (+' + U.fmt(p.projectedOver) + '원 초과 예상) · 하루 권장 ' + U.fmt(p.dailySafeAllowance) + '원';
    } else {
      txt = '월말 예상 ' + U.fmt(p.projectedEnd) + '원' + (p.projectedOver > 0 ? ' (+' + U.fmt(p.projectedOver) + '원 초과 예상)' : '') + (p.daysLeft > 0 ? ' · 하루 권장 ' + U.fmt(p.dailySafeAllowance) + '원' : '');
    }
    return '<div class="bud-pace-line ' + cls + '" data-pace-status="' + p.status + '">' + txt + '</div>';
  }
  function budgetRowsHTML(rows, limit) {
    var out = '';
    var use = limit ? rows.slice(0, limit) : rows;
    use.forEach(function (r) {
      var badge = '';
      if (r.state === 'over' || (r.pace && r.pace.status === 'over')) badge = '<span class="badge due">예산 초과</span>';
      else if (r.pace && r.pace.status === 'fast') badge = '<span class="badge warn">🟠 지출 빠름</span>';
      else if (r.state === 'warn') badge = '<span class="badge warn">주의</span>';
      else if (r.state === 'none') badge = '<span class="badge">미설정</span>';
      var metaR = '';
      if (r.budget > 0) metaR = '<span class="bud-state ' + r.state + '">' + (r.remain >= 0 ? '남은 ' + U.won(r.remain) : '초과 ' + U.won(-r.remain)) + '</span>';
      out += '<div class="bud-row" data-cat="' + esc(r.cat.name) + '" data-pace-status="' + (r.pace ? r.pace.status : '') + '">' +
        '<div class="bud-top"><div class="bud-name">' + r.cat.icon + ' ' + esc(r.cat.name) + ' ' + badge + '</div>' +
        '<div class="bud-amt">' + (r.budget > 0 ? '<b>' + U.fmt(r.spent) + '</b> / ' + U.fmt(r.budget) + '원' : '<b>' + U.fmt(r.spent) + '</b>원') + '</div></div>' +
        (r.budget > 0 ? '<div class="pbar ' + r.state + '"><i style="width:' + Math.min(100, r.pct).toFixed(1) + '%"></i></div>' : '') +
        '<div class="bud-meta"><span>' + (r.budget > 0 ? Math.round(r.pct) + '% 사용' : '예산을 설정하면 경고를 보여드려요') + '</span>' + metaR + '</div>' +
        (r.budget > 0 ? paceLineHTML(r.pace) : '') +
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
        (bud.totalBudget - bud.totalSpent >= 0 ? '남은 ' + U.won(bud.totalBudget - bud.totalSpent) : '초과 ' + U.won(bud.totalSpent - bud.totalBudget)) + '</span></div>' +
        (bud.pace ? paceLineHTML(bud.pace) : '') + '</div>' +
        '<div class="divider"></div>';
    }
    if (!bud.rows.length) {
      html += emptyState('🎯', '아직 예산이 설정되지 않았어요.<br>80% 주의 · 100% 초과 경고를 받아보세요.',
        '<button type="button" class="btn btn-primary btn-sm" data-action="edit-budgets">예산 설정하기</button>');
    } else {
      html += budgetRowsHTML(bud.rows);
    }
    /* 대분류별 예산 (설정한 경우 합계 + 페이스) */
    var gKeys = Object.keys(state.groupBudgets || {});
    if (gKeys.length) {
      html += '<div class="divider"></div><div class="card-sub" style="margin-bottom:6px">대분류 예산</div>';
      var msG = majorStats(key);
      gKeys.forEach(function (gid) {
        var g = D.majorGroupInfo(gid); if (!g || g.id !== gid) return;
        var gb = Number(state.groupBudgets[gid]) || 0; if (!(gb > 0)) return;
        var gg = msG.groups.filter(function (x) { return x.id === gid; })[0];
        var gsp = gg ? gg.total : 0;
        var gp = budgetPace(key, gsp, gb);
        var gpct = Math.min(100, (gsp / gb) * 100);
        html += '<div class="bud-row group-bud-row" data-group-budget-row="' + gid + '"><div class="bud-top"><div class="bud-name">' + g.icon + ' ' + esc(g.name) + ' ' +
          (gp.status === 'over' ? '<span class="badge due">예산 초과</span>' : gp.status === 'fast' ? '<span class="badge warn">🟠 지출 빠름</span>' : '') + '</div>' +
          '<div class="bud-amt"><b>' + U.fmt(gsp) + '</b> / ' + U.fmt(gb) + '원</div></div>' +
          '<div class="pbar ' + (gp.status === 'over' ? 'over' : gp.status === 'fast' ? 'warn' : '') + '"><i style="width:' + gpct.toFixed(1) + '%"></i></div>' +
          paceLineHTML(gp) + '</div>';
      });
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
    var ptw = D.powertrainInfo(car.powertrain);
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
        '<div class="car-top"><div class="car-ico">' + ptw.icon + '</div>' +
        '<div class="car-id"><div class="car-model">' + esc(car.model || '내 차') + ' <span class="badge blue ptw-badge" data-powertrain="' + ptw.id + '">' + ptw.icon + ' ' + esc(ptw.name) + '</span></div>' +
        '<div class="car-plate">' + (car.plate ? esc(car.plate) + ' · ' : '') + '유종 ' + esc(ft.name) + ' · 타이어 ' + esc(car.tireSpec || '미등록') + '</div></div>' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="edit-car">수정</button></div>' +
        '<div class="car-odo-row"><div><div class="s-label">현재 누적 주행거리</div><div class="car-odo">' + U.fmt(car.odometer || 0) + '<span>km</span></div></div>' +
        '<div class="car-ins"><div class="s-label">자동차보험 만기' + (car.insuranceCompany ? ' · ' + esc(car.insuranceCompany) : '') + '</div><div class="car-ins-v">' + insHtml + '</div></div></div>' +
        (car.memo ? '<div class="car-note">📝 ' + esc(car.memo) + '</div>' : '');
      profileEl.className = 'card car-hero';
    }

    renderInspectionCard();
    renderCarRoadmap();
    renderCarQuickPreview();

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

    var shopEl = document.getElementById('carShopCard');
    if (shopEl) {
      var svcCount = (state.car.services || []).length;
      shopEl.innerHTML = '<div class="car-tools">' +
        '<button type="button" class="sms-entry-btn car-shop-entry" data-action="open-shop-finder">' +
        '<span class="sms-entry-ico shop">📍</span>' +
        '<span class="sms-entry-txt"><b>내 위치 정비소 · 최저가 찾기</b><small>엔진오일 · 타이어 · 배터리 공임·평점 비교</small></span>' +
        '<span class="sms-entry-chev"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></span></button>' +
        '<button type="button" class="sms-entry-btn car-timeline-entry" data-action="open-service-timeline">' +
        '<span class="sms-entry-ico tl">📜</span>' +
        '<span class="sms-entry-txt"><b>전체 정비 · 교체 타임라인</b><small>언제 뭘 교체했는지 검색 · ' + svcCount + '건 기록</small></span>' +
        '<span class="sms-entry-chev"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></span></button>' +
        '</div>';
    }

    var body = document.getElementById('carTabBody');
    if (ui.carTab === 'fuel') body.innerHTML = renderFuelTab();
    else if (ui.carTab === 'service') body.innerHTML = renderServiceTab();
    else if (ui.carTab === 'check') { body.innerHTML = renderCheckTab(); if (ui.checkSection === 'repairs') renderRepairsList(); }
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
      '<div class="set-actions"><button type="button" class="btn btn-soft btn-sm" data-action="open-service-timeline">📜 전체 타임라인</button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="add-service">＋ 기록 추가</button></div></div>';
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

  function partKeywordFor(name) {
    var n = String(name || '');
    if (D.SHOP_PARTS.indexOf(n) >= 0) return n;
    if (/엔진오일/.test(n)) return '엔진오일';
    if (/연료필터/.test(n)) return '연료필터';
    if (/배터리/.test(n)) return '배터리';
    if (/타이어/.test(n)) return '타이어';
    if (/브레이크/.test(n)) return '브레이크 패드';
    if (/에어컨/.test(n)) return '에어컨 필터';
    if (/미션오일|감속기/.test(n)) return '미션오일';
    if (/냉각수/.test(n)) return '냉각수';
    if (/와이퍼|워셔액/.test(n)) return '와이퍼';
    if (/에어클리너/.test(n)) return '에어컨 필터';
    return n;
  }

  function consHistoryFor(c) {
    var list = (state.car.services || []).filter(function (s) {
      if (s.consumableId && s.consumableId === c.id) return true;
      if (s.item && s.item.indexOf(c.name) >= 0) return true;
      return false;
    });
    list.sort(function (a, b) { return a.date === b.date ? 0 : (a.date < b.date ? 1 : -1); });
    return list;
  }

  function cycleTextForConsumable(c) {
    var parts = [];
    if (Number(c.intervalKm) > 0) parts.push(U.fmt(c.intervalKm) + 'km');
    if (Number(c.intervalMonths) > 0) parts.push(c.intervalMonths + '개월');
    return parts.length ? parts.join(' / ') : '';
  }
  function pendingConsumCardHTML(c) {
    var groupId = consGroupOf(c);
    var part = partKeywordFor(c.name);
    var histCnt = consHistoryFor(c).length;
    var hasCycle = Number(c.intervalKm) > 0 || Number(c.intervalMonths) > 0;
    var cyc = cycleTextForConsumable(c);
    return '<div class="cons-card pending" data-cons-id="' + c.id + '" data-status="unregistered" data-group="' + groupId + '">' +
      '<div class="cons-head cons-head-btn" data-action="open-cons-history" data-id="' + c.id + '" role="button" tabindex="0" title="교체 이력 보기">' +
        '<div class="cons-name">' + (c.icon || '🔧') + ' ' + esc(c.name) +
        ' <span class="cons-group-tag">' + esc(consGroupName(groupId)) + '</span>' + (c.notify === false ? ' <span class="badge">🔕 알림 꺼짐</span>' : '') + '</div>' +
        '<span class="badge">미등록</span></div>' +
      '<p class="cons-nohist">' + (hasCycle ? '교체 이력 없음 · 마지막 교체 km/날짜를 입력하면 다음 주기를 알려드려요' : '교체 이력 없음 · 수시 교체 항목이에요. 마지막 교체 km/날짜를 기록해 두면 이력이 쌓여요') + '</p>' +
      '<div class="gauge"><div class="gauge-top"><span>' + (hasCycle ? '주기 ' + cyc : '주기 미설정 · 수시 교체') + '</span><span>기준 미설정</span></div>' +
      '<div class="pbar ok"><i style="width:0%"></i></div></div>' +
      '<div class="cons-foot"><div class="cons-last">' + (c.note ? esc(c.note) : '') + '</div><div class="cons-acts">' +
        '<button type="button" class="btn btn-primary btn-xs" data-action="cons-register" data-id="' + c.id + '">교체 이력 등록</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="open-cons-history" data-id="' + c.id + '">📜 이력 ' + (histCnt || (c.lastDate ? 1 : 0)) + '</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="edit-consumable" data-id="' + c.id + '">주기 설정</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="repair-from-consumable" data-id="' + c.id + '">📝 수리 일지</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="open-shop-finder" data-part="' + esc(part) + '">정비소 찾기</button>' +
      '</div></div></div>';
  }
  function renderConsumTab() {
    var allList = sortedConsumables();
    var odo = Number(state.car.odometer) || 0;
    var ptw = D.powertrainInfo(state.car.powertrain);
    var mKm = monthlyDrivingKm();
    var due = allList.filter(function (x) { return x.s.status === 'over' || x.s.status === 'soon'; }).length;
    var activeGroup = ui.consGroup || 'all';
    var counts = { all: allList.length, regular: 0, light: 0, tire: 0, custom: 0 };
    allList.forEach(function (x) { var g = consGroupOf(x.c); counts[g] = (counts[g] || 0) + 1; });
    var list = allList.filter(function (x) {
      if (activeGroup === 'all') return true;
      var g = consGroupOf(x.c);
      if (activeGroup === 'custom') return g === 'custom' || !!x.c.custom;
      return g === activeGroup;
    });
    var main = list.filter(function (x) { return x.s.hasHistory; });
    var pending = list.filter(function (x) { return !x.s.hasHistory; });
    var html = '<div class="card-head" style="margin:2px 2px 10px"><div class="card-title">소모품 교체 체크리스트 <span class="badge blue">' + ptw.icon + ' ' + esc(ptw.name) + ' · 핵심 ' + ptw.defaults.length + '종 + 등화·와이퍼 ' + D.LIGHT_DEFAULTS.length + '종</span>' +
      (due ? ' <span class="badge due">' + due + '건 주의</span>' : '') + '</div>' +
      '<div class="set-actions">' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="open-interval-ref">차종별 교체주기 보기</button>' +
        '<button type="button" class="btn btn-primary btn-xs" data-action="add-consumable">＋ 내 항목 추가</button>' +
      '</div></div>' +
      '<div class="filter-row cons-groups" id="consGroups">' +
        '<button type="button" class="chip-toggle' + (activeGroup === 'all' ? ' on' : '') + '" data-action="cons-group-filter" data-group="all">전체 <small>' + counts.all + '</small></button>' +
        D.CONS_GROUPS.map(function (g) {
          return '<button type="button" class="chip-toggle' + (activeGroup === g.id ? ' on' : '') + '" data-action="cons-group-filter" data-group="' + g.id + '">' + esc(g.name) + ' <small>' + (counts[g.id] || 0) + '</small></button>';
        }).join('') +
      '</div>' +
      '<p class="hint" style="margin:0 2px 10px">현재 누적 <b>' + U.fmt(odo) + 'km</b> · 월 평균 주행 <b>' + U.fmt(mKm) + 'km</b> 기준 · ' +
      '<b>다음 교체 km = 마지막 교체 km + 주기</b>, 예상 교체일은 <b>주기 개월 또는 주행거리 도달일 중 먼저 오는 날</b>로 자동 계산해요. ' +
      '<b>교체 이력이 없는 항목은 다음 주기를 임의로 계산하지 않고</b> 아래 「기록이 필요한 부품」에 모아 두었어요. 항목 이름을 누르면 그동안의 교체 이력(날짜·km·비용·메모)을 볼 수 있어요.</p>';
    if (!list.length) {
      html += '<div class="card">' + emptyState('🧰', activeGroup === 'custom'
        ? '아직 직접 추가한 항목이 없어요.<br>트렁크 가스쇼바, 사이드미러, 블랙박스 SD카드처럼<br>세세한 것까지 내 항목으로 추가해 보세요.'
        : '이 분류에는 항목이 없어요.',
        '<button type="button" class="btn btn-primary btn-sm" data-action="add-consumable">＋ 내 항목 추가</button>') + '</div>';
      return html;
    }
    if (!main.length && pending.length) {
      html += '<div class="card" style="padding:13px 14px"><div class="empty" style="padding:4px 4px"><span class="em-ico">🧾</span>아직 교체 이력이 등록된 부품이 없어요.<br>아래 「기록이 필요한 부품」에서 마지막 교체 km·날짜를 등록하면<br>다음 교체 km와 예상 날짜를 계산해 드려요.</div></div>';
    }
    main.forEach(function (x) {
      var c = x.c, st = x.s;
      var badge = st.status === 'over' ? '<span class="badge due">교체 필요</span>'
        : st.status === 'soon' ? '<span class="badge warn">임박</span>'
        : st.status === 'ok' ? '<span class="badge ok">여유</span>'
        : '<span class="badge">수시 기록</span>';
      var cardCls = st.status === 'over' ? ' crit' : st.status === 'soon' ? ' warn' : '';
      var part = partKeywordFor(c.name);
      var groupId = consGroupOf(c);
      var histCnt = consHistoryFor(c).length;
      html += '<div class="cons-card' + cardCls + '" data-cons-id="' + c.id + '" data-status="' + st.status + '" data-group="' + groupId + '">';
      html += '<div class="cons-head cons-head-btn" data-action="open-cons-history" data-id="' + c.id + '" role="button" tabindex="0" title="교체 이력 보기">' +
        '<div class="cons-name">' + (c.icon || '🔧') + ' ' + esc(c.name) +
        ' <span class="cons-group-tag">' + esc(consGroupName(groupId)) + '</span>' + (c.notify === false ? ' <span class="badge">🔕 알림 꺼짐</span>' : '') + '</div>' + badge + '</div>';
      var lastTxt = (c.lastKm !== null && c.lastKm !== '' && c.lastKm !== undefined ? U.fmt(c.lastKm) + 'km' : 'km 미입력') + (c.lastDate ? ' · ' + esc(c.lastDate) : ' · 날짜 미입력');
      var noCycle = st.nextDueKm === null && st.nextDueDate === null;
      var dueKmTxt = noCycle ? '<span class="muted">수시 교체</span>' : (st.nextDueKm !== null ? '<b>' + U.fmt(st.nextDueKm) + 'km</b>' : '—');
      var leftTxt = noCycle ? '—' : '—', leftCls = '';
      if (st.kmLeft !== null) {
        if (st.kmLeft <= 0) { leftTxt = U.fmt(-st.kmLeft) + 'km 초과'; leftCls = 'urgent'; }
        else { leftTxt = '남은 ' + U.fmt(st.kmLeft) + 'km'; if (st.kmLeft <= 1000) leftCls = 'soon'; }
      }
      var dueDateTxt = '—', dueDateCls = '';
      if (st.nextDueDate) {
        var ddayTxt = st.daysLeft > 0 ? 'D-' + st.daysLeft : st.daysLeft === 0 ? '오늘' : (-st.daysLeft) + '일 지남';
        dueDateTxt = '<b>' + esc(st.nextDueDate) + '</b> <small>' + ddayTxt + '</small>';
        if (st.daysLeft <= 0) dueDateCls = 'urgent'; else if (st.daysLeft <= 30) dueDateCls = 'soon';
      }
      html += '<div class="cons-metrics">' +
        '<div class="cons-metric"><span>마지막 교체</span><div>' + lastTxt + '</div></div>' +
        '<div class="cons-metric"><span>다음 교체</span><div>' + dueKmTxt + '</div></div>' +
        '<div class="cons-metric"><span>남은 거리</span><div class="' + leftCls + '">' + leftTxt + '</div></div>' +
        '<div class="cons-metric"><span>예상 교체일</span><div class="' + dueDateCls + '">' + dueDateTxt + '</div></div>' +
        '</div>';
      html += '<div class="gauge"><div class="gauge-top"><span>' + (noCycle ? '주기 미설정 · 수시 교체' : '주기 ' + U.fmt(c.intervalKm) + 'km / ' + c.intervalMonths + '개월' + (st.nextDueKm !== null ? ' · 다음 ' + U.fmt(st.nextDueKm) + 'km' : '')) + '</span>' +
        '<span>' + (st.pct !== null ? Math.round(st.pct) + '% 남음' : '기준 미설정') + '</span></div>' +
        '<div class="pbar ' + (st.status === 'over' ? 'crit' : st.status === 'soon' ? 'warn' : 'ok') + '"><i style="width:' + (st.pct !== null ? Math.max(0, st.pct).toFixed(1) : 0) + '%"></i></div></div>';
      if (noCycle) {
        html += '<p class="hint" style="margin-top:6px">수시 교체 항목이에요. 교체할 때마다 「교체 완료 체크」로 기록하면 이력에 쌓이고, 「주기 설정」에서 알림 주기(km·개월)를 정할 수 있어요.</p>';
      }
      html += '<div class="cons-foot"><div class="cons-last">' + (c.note ? esc(c.note) : '') + '</div><div class="cons-acts">' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="cons-done" data-id="' + c.id + '">✅ 교체 완료 체크</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="open-cons-history" data-id="' + c.id + '">📜 이력 ' + (histCnt || (c.lastDate ? 1 : 0)) + '</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="edit-consumable" data-id="' + c.id + '">주기 설정</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="repair-from-consumable" data-id="' + c.id + '">📝 수리 일지</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="open-shop-finder" data-part="' + esc(part) + '">정비소 찾기</button>' +
        '</div></div></div>';
    });
    if (pending.length) {
      html += '<details class="cons-pending" id="consPending"' + (main.length === 0 ? ' open' : '') + '>' +
        '<summary><span class="badge">미등록</span> 기록이 필요한 부품 <small>' + pending.length + '개</small></summary>' +
        '<p class="hint" style="margin:8px 2px">아직 교체 이력이 없는 항목이에요. 다음 주기를 임의로 만들지 않고 여기에 모아 두었어요. 「교체 이력 등록」으로 마지막 교체 km·날짜를 입력하면 다음 교체 시점을 계산해 드려요.</p>' +
        pending.map(function (x) { return pendingConsumCardHTML(x.c); }).join('') +
        '</details>';
    }
    html += '<p class="ic-disclaimer">교체 필요·임박 항목은 앱을 열 때 「정비·교체 알림」 팝업으로 알려드려요. 교체 이력이 없는 「미등록」 항목은 다음 주기를 계산하지 않으며 알림 팝업에도 넣지 않아요. 앱이 꺼져 있을 때도 오는 OS 푸시 알림은 추후 Capacitor LocalNotifications 기능으로 추가할 수 있어요.</p>';
    return html;
  }

  /* ============================================================
     v3.3.0 — 정기·종합검사 D-Day · 5개 카테고리 점검표 · 수리 일지
     ============================================================ */
  function inspectionStatus() {
    var ins = (state.car && state.car.inspection) || {};
    var due = ins.nextDueDate || '';
    if (!due) {
      return { set: false, days: null, level: 'unset', badge: '미등록', message: '최초등록일·직전 검사일·다음 검사 만료일을 입력하면 D-Day를 계산해 드려요.', msgClass: 'unset' };
    }
    var days = U.diffDays(due, todayStr());
    var level, badge, message, msgClass;
    if (days < 0) {
      level = 'expired'; badge = '만료 ' + (-days) + '일'; msgClass = 'expired';
      message = '검사 기한이 ' + (-days) + '일 지났어요 · 과태료 주의, 지금 바로 검사하세요';
    } else if (days === 0) {
      level = 'today'; badge = 'D-DAY'; msgClass = 'today';
      message = '오늘 검사 만료일이에요 · 오늘 안에 검사를 받으세요';
    } else if (days <= 7) {
      level = 'd7'; badge = 'D-' + days; msgClass = 'd7';
      message = '7일 이내 임박 · 만료 전에 검사 예약하세요';
    } else if (days <= 30) {
      level = 'd30'; badge = 'D-' + days; msgClass = 'd30';
      message = '30일 이내 · 검사 가능 기간이에요';
    } else {
      level = 'ok'; badge = 'D-' + days; msgClass = 'ok';
      message = '여유 있어요 · 만료 전 90일부터 검사 예약이 가능해요';
    }
    return {
      set: true, days: days, level: level, badge: badge, message: message, msgClass: msgClass,
      due: due, rangeStart: U.addDays(due, -90), rangeEnd: U.addDays(due, 31)
    };
  }
  function renderInspectionCard() {
    var el = document.getElementById('carInspectionCard');
    if (!el) return;
    var ins = state.car.inspection || {};
    var stt = inspectionStatus();
    var lvBadge = stt.level === 'ok' ? '여유' : stt.level === 'd30' ? '주의' : stt.level === 'd7' ? '임박' : stt.level === 'today' ? '오늘 만료' : stt.level === 'expired' ? '만료' : '';
    var badgeCls = stt.level === 'ok' ? 'ok' : stt.level === 'd30' ? 'warn' : stt.level === 'unset' ? '' : 'due';
    var html = '<div class="card-head"><div class="card-title">📋 정기 · 종합검사 D-Day' +
      (stt.set ? ' <span class="badge ' + badgeCls + '">' + lvBadge + '</span>' : '') + '</div>' +
      '<button type="button" class="btn btn-soft btn-xs" data-action="edit-inspection">' + (stt.set ? '검사 정보 수정' : '검사 정보 입력') + '</button></div>' +
      '<div class="insp-main"><div class="insp-dday ' + stt.level + '" data-insp-level="' + stt.level + '"><b>' + (stt.set ? esc(stt.badge) : '—') + '</b><small>' + (stt.set ? esc(stt.due) + ' 만료' : '만료일 미등록') + '</small></div>' +
      '<div class="insp-info"><div class="insp-due">' + (stt.set ? '다음 검사 만료일 <b>' + esc(stt.due) + '</b>' : '<b>다음 검사 만료일</b>을 입력해 주세요') + '</div>' +
      '<div class="insp-msg ' + stt.msgClass + '" data-insp-msg="' + stt.level + '">' + esc(stt.message) + '</div>' +
      (stt.set ? '<div class="insp-range">검사 가능 기간 <b>' + esc(stt.rangeStart) + ' ~ ' + esc(stt.rangeEnd) + '</b> (만료 전 90일 ~ 후 31일)</div>' : '') +
      '</div></div>';
    var reg = ins.firstRegDate || '', last = ins.lastInspectDate || '';
    html += '<div class="insp-dates">' +
      '<div><span>최초등록일</span><b>' + (reg ? esc(reg) + ' · ' + U.fmt(Math.max(0, U.diffDays(todayStr(), reg))) + '일 경과' : '미입력') + '</b></div>' +
      '<div><span>직전 검사일</span><b>' + (last ? esc(last) + (U.diffDays(todayStr(), last) === 0 ? ' · 오늘' : ' · ' + U.fmt(Math.max(0, U.diffDays(todayStr(), last))) + '일 경과') : '미입력') + '</b></div>' +
      '</div>';
    html += '<div class="mini-label">공식 바로가기 <small>외부 브라우저로 열려요</small></div><div class="insp-links">' +
      D.OFFICIAL_LINKS.map(function (l) {
        return '<a class="shop-link insp-link" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer" data-official-link="' + l.id + '">' +
          '<span class="shop-ico">' + l.icon + '</span><span class="shop-txt"><b>' + esc(l.name) + '</b><small>' + esc(l.desc) + ' · ' + esc(l.host) + '</small></span><span class="shop-open">열기 ↗</span></a>';
      }).join('') + '</div>';
    html += '<p class="hint">' + esc(D.INSPECTION_NOTE) + '</p>';
    el.innerHTML = html;
    el.className = 'card insp-card';
  }
  function openInspectionModal() {
    var ins = state.car.inspection || {};
    openModal(
      modalHead('📋 정기 · 종합검사 정보', '만료일 전 90일 ~ 후 31일이면 검사를 받을 수 있어요 · 다음 검사 만료일로 D-Day를 계산해요') +
      '<div class="form-row"><label class="mini-label" for="insFirstReg" style="margin-top:0">최초등록일</label><input class="input" id="insFirstReg" type="date" value="' + esc(ins.firstRegDate || '') + '"></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="insLastDate" style="margin-top:0">직전 검사일</label><input class="input" id="insLastDate" type="date" value="' + esc(ins.lastInspectDate || '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="insNextDue" style="margin-top:0">다음 검사 만료일</label><input class="input" id="insNextDue" type="date" value="' + esc(ins.nextDueDate || '') + '"></div></div>' +
      '<p class="hint">정확한 검사 주기는 차종·차령·지역에 따라 달라요. 「다음 검사 만료일」은 자동차365·사이버검사소에서 확인한 날짜를 입력해 주세요.</p>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="modal-close">취소</button>' +
      '<button type="button" class="btn btn-primary" data-action="save-inspection">저장</button></div>'
    );
  }
  function saveInspection() {
    var first = (document.getElementById('insFirstReg') || {}).value || '';
    var last = (document.getElementById('insLastDate') || {}).value || '';
    var due = (document.getElementById('insNextDue') || {}).value || '';
    if (first && due && first > due) { showToast('최초등록일이 다음 검사 만료일보다 늦을 수 없어요'); return; }
    snapshot();
    state.car.inspection = normalizeInspection({ firstRegDate: first, lastInspectDate: last, nextDueDate: due });
    saveState(); closeModal(); renderAll();
    var stt = inspectionStatus();
    showToast(due ? '검사 D-Day를 저장했어요 · ' + stt.badge + ' (' + due + ' 만료)' : '검사 정보를 저장했어요', '되돌리기', undoLast);
  }

  /* ---------- 5개 카테고리 점검표 ---------- */
  function checkStatusOf(id) {
    var rec = (state.car.checklist || {})[id];
    var stt = rec && rec.status ? rec.status : 'unchecked';
    return { status: stt, memo: rec && rec.memo ? rec.memo : '', updatedAt: rec && rec.updatedAt ? rec.updatedAt : '' };
  }
  function setCheckStatus(id, status) {
    if (CHECK_STATUS_IDS.indexOf(status) < 0) return;
    var item = D.checkItemById(id);
    if (!item) return;
    snapshot();
    if (!state.car.checklist) state.car.checklist = {};
    var prev = state.car.checklist[id] || {};
    state.car.checklist[id] = { status: status, memo: prev.memo || '', updatedAt: new Date().toISOString() };
    saveState(); renderCar();
    var si = D.checkStatusInfo(status);
    showToast('「' + item.name + '」 점검 상태: ' + si.icon + ' ' + si.name, '되돌리기', undoLast);
  }
  function saveCheckMemo(id, memo) {
    var item = D.checkItemById(id);
    if (!item) return;
    if (!state.car.checklist) state.car.checklist = {};
    var prev = state.car.checklist[id] || {};
    state.car.checklist[id] = { status: prev.status || 'unchecked', memo: String(memo || '').slice(0, 160), updatedAt: new Date().toISOString() };
    clearTimeout(chkMemoTimer);
    chkMemoTimer = setTimeout(function () { saveState(); }, 250);
  }
  function linkedConsumableFor(item) {
    if (!item || !item.cons) return null;
    var re;
    try { re = new RegExp(item.cons); } catch (e) { return null; }
    var found = null;
    (state.car.consumables || []).forEach(function (c) { if (!found && re.test(c.name)) found = c; });
    return found;
  }
  function checkConsInfoHTML(item) {
    var c = linkedConsumableFor(item);
    if (!c) return '';
    var stt = consumableStats(c);
    var cyc = cycleTextForConsumable(c);
    var html = '<div class="chk-cons">🔗 소모품 연동: <b>' + (c.icon || '🔧') + ' ' + esc(c.name) + '</b> · ';
    if (!stt.hasHistory) {
      html += (cyc ? '주기 <b>' + cyc + '</b> · ' : '') + '<span class="muted">미등록 (교체 이력 없음 — 다음 주기를 계산하지 않아요)</span>';
    } else if (stt.nextDueKm === null && stt.nextDueDate === null) {
      html += '수시 교체 · 마지막 ' + (c.lastKm !== null && c.lastKm !== '' && c.lastKm !== undefined ? U.fmt(c.lastKm) + 'km' : '—') + (c.lastDate ? ' (' + esc(c.lastDate) + ')' : '');
    } else {
      var parts = [];
      if (stt.nextDueKm !== null) parts.push('다음 <b>' + U.fmt(stt.nextDueKm) + 'km</b>' + (stt.kmLeft !== null ? (stt.kmLeft <= 0 ? ' (' + U.fmt(-stt.kmLeft) + 'km 초과)' : ' · 남은 ' + U.fmt(stt.kmLeft) + 'km') : ''));
      if (stt.nextDueDate) parts.push('예상 <b>' + esc(stt.nextDueDate) + '</b>' + (stt.daysLeft !== null ? (stt.daysLeft <= 0 ? ' (' + (-stt.daysLeft) + '일 지남)' : ' · D-' + stt.daysLeft) : ''));
      html += (cyc ? '주기 <b>' + cyc + '</b> · ' : '') + parts.join(' · ');
    }
    html += '</div>';
    return html;
  }
  function renderCheckTab() {
    var sec = ui.checkSection === 'repairs' ? 'repairs' : 'checklist';
    var reps = (state.car.repairs || []).length;
    var html = '<div class="seg check-subseg" id="checkSubSeg" role="tablist" aria-label="점검표와 수리 일지">' +
      '<button class="seg-btn' + (sec === 'checklist' ? ' active' : '') + '" type="button" role="tab" data-action="check-section" data-section="checklist">📋 점검표</button>' +
      '<button class="seg-btn' + (sec === 'repairs' ? ' active' : '') + '" type="button" role="tab" data-action="check-section" data-section="repairs">📝 수리 일지' + (reps ? ' (' + reps + ')' : '') + '</button>' +
      '</div>';
    return html + (sec === 'repairs' ? renderRepairsSection() : renderChecklistSection());
  }
  function renderChecklistSection() {
    var pt = state.car.powertrain || 'gasoline';
    var ptw = D.powertrainInfo(pt);
    var allItems = D.checkItemsForPowertrain(pt);
    var activeCat = (ui.checkCat === 'all' || D.CHECK_CATEGORIES.some(function (c) { return c.id === ui.checkCat; })) ? ui.checkCat : 'all';
    var list = activeCat === 'all' ? allItems : allItems.filter(function (it) { return it.cat === activeCat; });
    var counts = { good: 0, caution: 0, repair: 0, unchecked: 0 };
    allItems.forEach(function (it) { counts[checkStatusOf(it.id).status] += 1; });
    var catCounts = {};
    D.CHECK_CATEGORIES.forEach(function (c) { catCounts[c.id] = allItems.filter(function (it) { return it.cat === c.id; }).length; });
    var html = '<div class="card-head" style="margin:2px 2px 10px"><div class="card-title">🛠️ 정비 · 점검표 <span class="badge blue">' + ptw.icon + ' ' + esc(ptw.name) + ' · ' + allItems.length + '항목</span></div>' +
      '<div class="set-actions"><button type="button" class="btn btn-soft btn-xs" data-action="check-reset">전체 미점검으로</button>' +
      '<button type="button" class="btn btn-primary btn-xs" data-action="repair-new">＋ 수리 일지 작성</button></div></div>' +
      '<p class="hint" style="margin:0 2px 8px">정비소에서 실제로 점검하는 항목을 5개 분야로 모았어요. 항목마다 <b>점검 상태 · 메모</b>를 남기고, 이상이 있으면 <b>수리 일지 작성</b>으로 바로 이어서 기록하세요. 「미등록」 소모품은 교체 이력이 생기기 전까지 다음 교체 시점을 임의로 계산하지 않아요.</p>' +
      '<div class="check-summary">' +
        '<div class="cs-good"><span>✅ 양호</span><b data-chk-count="good">' + counts.good + '</b></div>' +
        '<div class="cs-caution"><span>⚠️ 주의</span><b data-chk-count="caution">' + counts.caution + '</b></div>' +
        '<div class="cs-repair"><span>🔴 정비필요</span><b data-chk-count="repair">' + counts.repair + '</b></div>' +
        '<div class="cs-unchecked"><span>⚪ 미점검</span><b data-chk-count="unchecked">' + counts.unchecked + '</b></div>' +
      '</div>' +
      '<div class="filter-row chk-cats" id="chkCats" role="group" aria-label="점검표 카테고리">' +
        '<button type="button" class="chip-toggle' + (activeCat === 'all' ? ' on' : '') + '" data-action="check-cat" data-cat="all">전체 <small>' + allItems.length + '</small></button>' +
        D.CHECK_CATEGORIES.map(function (c) {
          return '<button type="button" class="chip-toggle' + (activeCat === c.id ? ' on' : '') + '" data-action="check-cat" data-cat="' + c.id + '">' + c.num + '. ' + esc(c.shortName) + ' <small>' + catCounts[c.id] + '</small></button>';
        }).join('') +
      '</div>';
    if (!list.length) { html += '<div class="card">' + emptyState('🧰', '이 카테고리에는 현재 차종에 해당하는 항목이 없어요.', '') + '</div>'; return html; }
    var cats = activeCat === 'all' ? D.CHECK_CATEGORIES : D.CHECK_CATEGORIES.filter(function (c) { return c.id === activeCat; });
    cats.forEach(function (c) {
      var items = list.filter(function (it) { return it.cat === c.id; });
      if (!items.length) return;
      html += '<div class="chk-cat-section" data-chk-cat="' + c.id + '">' +
        '<div class="chk-cat-head"><span class="chk-num">' + c.num + '</span><div><b>' + c.icon + ' ' + esc(c.name) + '</b><small>' + esc(c.desc) + ' · ' + items.length + '항목</small></div></div>';
      items.forEach(function (it) {
        var cs = checkStatusOf(it.id);
        var si = D.checkStatusInfo(cs.status);
        var badgeCls = cs.status === 'good' ? 'ok' : cs.status === 'caution' ? 'warn' : cs.status === 'repair' ? 'due' : '';
        html += '<div class="chk-card" data-chk-id="' + it.id + '" data-chk-cat="' + it.cat + '" data-chk-status="' + cs.status + '">' +
          '<div class="chk-head"><div class="chk-name">' + it.icon + ' ' + esc(it.name) + '</div><span class="badge ' + badgeCls + '">' + si.icon + ' ' + si.name + '</span></div>' +
          (it.note ? '<p class="chk-note">' + esc(it.note) + '</p>' : '') +
          checkConsInfoHTML(it) +
          '<div class="chk-status-row" role="group" aria-label="' + esc(it.name) + ' 점검 상태">' +
            D.CHECK_STATUSES.map(function (s) {
              return '<button type="button" class="chip-toggle' + (cs.status === s.id ? ' on' : '') + '" data-action="chk-status" data-id="' + it.id + '" data-status="' + s.id + '" aria-pressed="' + (cs.status === s.id ? 'true' : 'false') + '">' + s.icon + ' ' + s.name + '</button>';
            }).join('') +
          '</div>' +
          '<div class="chk-memo-row"><input class="input chk-memo" id="chkMemo-' + it.id + '" data-chk-memo="' + it.id + '" type="text" placeholder="메모 (예: 부품·정비소·다음에 볼 점)" maxlength="160" value="' + esc(cs.memo) + '"></div>' +
          '<div class="chk-acts">' +
            '<button type="button" class="btn btn-soft btn-xs" data-action="repair-from-check" data-id="' + it.id + '">📝 수리 일지 작성</button>' +
            (cs.updatedAt ? '<span class="chk-updated">최근 점검 ' + esc(String(cs.updatedAt).slice(0, 10)) + '</span>' : '') +
          '</div></div>';
      });
      html += '</div>';
    });
    html += '<p class="ic-disclaimer">점검표는 참고용 체크리스트예요. 실제 정비가 필요하면 정비소에서 정확한 진단을 받으세요. 법정 검사 주기·리콜 대상은 자동차365·사이버검사소·자동차리콜센터에서 확인하세요.</p>';
    return html;
  }

  /* ---------- 수리 일지 (작성 · 조회 · 수정 · 삭제 · 검색/필터 · 가계부 연동) ---------- */
  function repairLinkedTxs(repair) {
    return state.transactions.filter(function (t) {
      return (repair.txId && t.id === repair.txId) || (t.carKind === 'repair' && t.refId === repair.id) || t.repairId === repair.id;
    });
  }
  function syncRepairLedger(repair) {
    var linked = repairLinkedTxs(repair);
    var want = !!(repair.ledger && Number(repair.cost) > 0);
    if (!want) {
      if (linked.length) state.transactions = state.transactions.filter(function (t) { return linked.indexOf(t) < 0; });
      repair.txId = null;
      return;
    }
    var tx = linked[0] || null;
    if (linked.length > 1) state.transactions = state.transactions.filter(function (t) { return t === tx || linked.indexOf(t) < 0; });
    var memo = '수리일지 · ' + repair.item + (repair.shop ? ' · ' + repair.shop : '') + (repair.symptom ? ' · ' + String(repair.symptom).slice(0, 40) : '');
    if (tx) {
      tx.type = 'expense'; tx.date = repair.date; tx.time = tx.time || nowHM(); tx.amount = repair.cost; tx.category = '교통/차량'; tx.payment = repair.payment;
      tx.memo = memo; tx.source = 'car'; tx.carKind = 'repair'; tx.refId = repair.id; tx.repairId = repair.id;
      repair.txId = tx.id;
    } else {
      var txId = U.uid();
      state.transactions.push({
        id: txId, type: 'expense', date: repair.date, time: nowHM(), amount: repair.cost, category: '교통/차량', payment: repair.payment,
        memo: memo, source: 'car', carKind: 'repair', refId: repair.id, repairId: repair.id
      });
      repair.txId = txId;
    }
  }
  function filteredRepairs() {
    var q = String(ui.repairSearch || '').trim().toLowerCase();
    var cat = ui.repairCat || 'all';
    var list = (state.car.repairs || []).slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return String(b.createdAt || b.id).localeCompare(String(a.createdAt || a.id));
    });
    return list.filter(function (r) {
      if (cat !== 'all' && r.cat !== cat) return false;
      if (q) {
        var hay = [r.item, r.symptom, r.shop, r.warranty, D.checkCategoryInfo(r.cat).name].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }
  function repairRowHTML(r) {
    var c = D.checkCategoryInfo(r.cat);
    var linked = repairLinkedTxs(r).length > 0;
    var syncBadge = (r.ledger && Number(r.cost) > 0 && linked)
      ? '<span class="badge car">🚗 가계부 반영됨</span>'
      : (r.ledger && Number(r.cost) > 0 ? '<span class="badge warn">🚗 가계부 연동 대기</span>' : '<span class="badge">가계부 미연동</span>');
    var costTxt = Number(r.cost) > 0 ? U.won(r.cost) : '무료/비용 없음';
    var chips = '<span class="fuel-chip">' + c.num + '. ' + c.icon + ' ' + esc(c.shortName) + '</span>';
    if (r.odometer > 0) chips += '<span class="fuel-chip">주행 ' + U.fmt(r.odometer) + 'km</span>';
    if (r.shop) chips += '<span class="fuel-chip">🏪 ' + esc(r.shop) + '</span>';
    if (r.partsCost > 0) chips += '<span class="fuel-chip">부품 ' + U.won(r.partsCost) + '</span>';
    if (r.laborCost > 0) chips += '<span class="fuel-chip">공임 ' + U.won(r.laborCost) + '</span>';
    if (r.warranty) chips += '<span class="fuel-chip">🛡 ' + esc(r.warranty) + '</span>';
    return '<div class="repair-card" data-repair-id="' + r.id + '" data-repair-cat="' + r.cat + '">' +
      '<div class="repair-top"><div class="repair-date">📅 ' + esc(r.date) + ' <span class="badge blue">' + c.icon + ' ' + esc(c.shortName) + '</span></div><div class="repair-cost">' + costTxt + '</div></div>' +
      '<div class="repair-item">🔧 ' + esc(r.item) + '</div>' +
      (r.symptom ? '<div class="repair-line">🩺 <b>증상/원인</b> · ' + esc(r.symptom) + '</div>' : '') +
      '<div class="repair-chips">' + chips + '</div>' +
      '<div class="repair-foot"><span class="repair-sync">' + syncBadge + '</span><div class="repair-acts">' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="edit-repair" data-id="' + r.id + '">✏️ 수정</button>' +
        '<button type="button" class="btn btn-ghost btn-xs" data-action="delete-repair" data-id="' + r.id + '">🗑 삭제</button>' +
      '</div></div></div>';
  }
  function renderRepairsList() {
    var box = document.getElementById('repairList');
    if (!box) return;
    var recs = filteredRepairs();
    var cnt = document.getElementById('repairCount');
    if (cnt) cnt.textContent = recs.length + '건';
    if (!recs.length) {
      var q = String(ui.repairSearch || '').trim();
      var catF = ui.repairCat && ui.repairCat !== 'all';
      box.innerHTML = '<div class="card">' + emptyState('📝', q || catF ? '조건에 맞는 수리 일지가 없어요.' : '아직 수리 일지가 없어요.<br>점검표·소모품에서 「수리 일지 작성」을 누르거나<br>아래 버튼으로 첫 기록을 남겨 보세요.',
        '<button type="button" class="btn btn-primary btn-sm" data-action="repair-new">＋ 수리 일지 작성</button>') + '</div>';
      return;
    }
    box.innerHTML = recs.map(repairRowHTML).join('');
  }
  function renderRepairsSection() {
    var total = (state.car.repairs || []).length;
    var cat = ui.repairCat || 'all';
    var html = '<div class="card-head" style="margin:2px 2px 10px"><div class="card-title">📝 수리 일지 <span class="card-sub" id="repairCount">' + total + '건</span></div>' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="repair-new">＋ 수리 일지 작성</button></div>' +
      '<div class="search-wrap"><input id="repairSearch" class="input search-input" type="search" placeholder="🔍 항목·증상·정비소·보증 검색" aria-label="수리 일지 검색" autocomplete="off" value="' + esc(ui.repairSearch || '') + '"></div>' +
      '<div class="filter-row" id="repairCats" role="group" aria-label="수리 일지 카테고리">' +
        '<button type="button" class="chip-toggle' + (cat === 'all' ? ' on' : '') + '" data-action="repair-cat" data-cat="all">전체</button>' +
        D.CHECK_CATEGORIES.map(function (c) {
          return '<button type="button" class="chip-toggle' + (cat === c.id ? ' on' : '') + '" data-action="repair-cat" data-cat="' + c.id + '">' + c.num + '. ' + esc(c.shortName) + '</button>';
        }).join('') +
      '</div>' +
      '<p class="hint" style="margin:0 2px 10px">날짜 · 주행거리 · 카테고리 · 수리 항목 · 증상/원인 · 정비소 · 부품/공임 · 보증/비고를 기록해요. <b>가계부 지출 연동</b>을 켜면 같은 기록은 중복 없이 교통/차량 지출로 반영돼요.</p>' +
      '<div id="repairList"></div>';
    return html;
  }
  function updateRepairPreview() {
    var el = document.getElementById('rpPreview');
    if (!el) return;
    var cost = Math.round(U.num((document.getElementById('rpCost') || {}).value));
    var ledger = document.getElementById('rpLedger') && document.getElementById('rpLedger').checked;
    var cat = (document.getElementById('rpCat') || {}).value || 'engine';
    var item = ((document.getElementById('rpItem') || {}).value || '').trim();
    var parts = ['<b>' + esc(D.checkCategoryInfo(cat).name) + '</b>' + (item ? ' · ' + esc(item) : '')];
    if (cost > 0) parts.push(ledger ? '가계부 <b>교통/차량</b> 지출 <b>' + U.won(cost) + '</b>로 반영' : '가계부 연동 OFF');
    else parts.push(ledger ? '총비용이 0원이면 가계부에는 기록하지 않아요' : '가계부 미연동');
    el.innerHTML = parts.join(' · ');
  }
  function openRepairModal(repair, prefill) {
    var editing = !!repair;
    var pays0 = payList();
    var defPay = pays0.some(function (p) { return p.id === 'credit'; }) ? 'credit' : (pays0[0] ? pays0[0].id : 'credit');
    var r = editing ? Object.assign({}, repair) : Object.assign({
      date: todayStr(), odometer: Number(state.car.odometer) || 0, cat: 'engine', item: '', symptom: '', shop: '',
      partsCost: 0, laborCost: 0, cost: 0, warranty: '', ledger: true, payment: defPay
    }, prefill || {});
    var cats = D.CHECK_CATEGORIES.map(function (c) {
      return '<option value="' + c.id + '"' + (r.cat === c.id ? ' selected' : '') + '>' + c.num + '. ' + c.icon + ' ' + esc(c.name) + '</option>';
    }).join('');
    var pays = pays0.map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (r.payment === p.id ? ' selected' : '') + '>' + esc(p.icon || '💳') + ' ' + esc(p.name) + '</option>';
    }).join('');
    openModal(
      modalHead(editing ? '✏️ 수리 일지 수정' : '📝 수리 일지 작성', editing ? '수정하면 연결된 가계부 지출도 중복 없이 함께 갱신돼요' : '정비소에서 받은 점검·수리 내역을 기록해요') +
      '<input type="hidden" id="rpId" value="' + (editing ? esc(r.id) : '') + '">' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="rpDate" style="margin-top:0">날짜</label><input class="input" id="rpDate" type="date" value="' + esc(r.date || todayStr()) + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="rpOdo" style="margin-top:0">주행거리(km)</label><input class="input" id="rpOdo" type="text" inputmode="numeric" placeholder="예: 120500" value="' + (Number(r.odometer) > 0 ? String(r.odometer) : '') + '"></div></div>' +
      '<div class="form-row"><label class="mini-label" for="rpCat" style="margin-top:0">카테고리 (5종)</label><select class="input" id="rpCat">' + cats + '</select></div>' +
      '<div class="form-row"><label class="mini-label" for="rpItem" style="margin-top:0">수리 · 점검 항목</label><input class="input" id="rpItem" type="text" placeholder="예: 타이어 교체, 브레이크 패드 교환" maxlength="80" value="' + esc(r.item || '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="rpSymptom" style="margin-top:0">증상 · 원인</label><textarea class="input" id="rpSymptom" rows="2" placeholder="예: 주행 중 덜컹 소음 · 로워암 부싱 마모" maxlength="300" style="resize:vertical;line-height:1.5">' + esc(r.symptom || '') + '</textarea></div>' +
      '<div class="form-row"><label class="mini-label" for="rpShop" style="margin-top:0">정비소 · 업체</label><input class="input" id="rpShop" type="text" placeholder="예: 타이어프로 부산점" maxlength="60" value="' + esc(r.shop || '') + '"></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="rpParts" style="margin-top:0">부품비(원)</label><input class="input" id="rpParts" type="text" inputmode="numeric" placeholder="0" value="' + (Number(r.partsCost) > 0 ? String(r.partsCost) : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="rpLabor" style="margin-top:0">공임(원)</label><input class="input" id="rpLabor" type="text" inputmode="numeric" placeholder="0" value="' + (Number(r.laborCost) > 0 ? String(r.laborCost) : '') + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="rpCost" style="margin-top:0">총비용(원)</label><input class="input" id="rpCost" type="text" inputmode="numeric" placeholder="부품+공임 자동 합계" value="' + (Number(r.cost) > 0 ? String(r.cost) : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="rpPay" style="margin-top:0">결제수단</label><select class="input" id="rpPay">' + pays + '</select></div></div>' +
      '<div class="form-row"><label class="mini-label" for="rpWarranty" style="margin-top:0">보증 · 비고</label><input class="input" id="rpWarranty" type="text" placeholder="예: 부품 보증 1년 · 무상수리" maxlength="160" value="' + esc(r.warranty || '') + '"></div>' +
      '<label class="sms-check" style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px;line-height:1.5;background:var(--primary-soft);border-radius:12px;padding:9px 10px;margin-top:2px"><input type="checkbox" id="rpLedger"' + (r.ledger !== false ? ' checked' : '') + ' style="width:18px;height:18px;margin-top:1px;accent-color:var(--primary)"><span><b>가계부 지출 연동</b> — 총비용을 <b>교통/차량</b> 지출로 자동 반영해요.<br><small style="color:var(--muted)">같은 일지를 수정해도 지출이 중복으로 생기지 않아요 (ID 연동)</small></span></label>' +
      '<div class="sheet-preview" id="rpPreview"></div>' +
      '<div class="modal-foot">' + (editing ? '<button type="button" class="btn btn-ghost" data-action="delete-repair" data-id="' + esc(r.id) + '" style="margin-right:auto;color:var(--red)">삭제</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-action="modal-close">취소</button>' +
      '<button type="button" class="btn btn-primary" data-action="save-repair">' + (editing ? '수정 저장' : '수리 일지 저장') + '</button></div>'
    );
    updateRepairPreview();
  }
  function saveRepair() {
    var id = (document.getElementById('rpId') || {}).value || '';
    var date = (document.getElementById('rpDate') || {}).value || todayStr();
    var odo = Math.max(0, Math.round(U.num((document.getElementById('rpOdo') || {}).value)));
    var cat = (document.getElementById('rpCat') || {}).value || 'engine';
    if (!D.CHECK_CATEGORIES.some(function (c) { return c.id === cat; })) cat = 'engine';
    var item = ((document.getElementById('rpItem') || {}).value || '').trim();
    var symptom = ((document.getElementById('rpSymptom') || {}).value || '').trim();
    var shop = ((document.getElementById('rpShop') || {}).value || '').trim();
    var partsCost = Math.max(0, Math.round(U.num((document.getElementById('rpParts') || {}).value)));
    var laborCost = Math.max(0, Math.round(U.num((document.getElementById('rpLabor') || {}).value)));
    var cost = Math.max(0, Math.round(U.num((document.getElementById('rpCost') || {}).value)));
    if (cost <= 0 && (partsCost > 0 || laborCost > 0)) cost = partsCost + laborCost;
    var warranty = ((document.getElementById('rpWarranty') || {}).value || '').trim();
    var payment = (document.getElementById('rpPay') || {}).value || 'credit';
    var ledger = !!(document.getElementById('rpLedger') && document.getElementById('rpLedger').checked);
    if (!item) { showToast('수리 · 점검 항목을 입력해 주세요'); return; }
    if (!date) { showToast('날짜를 입력해 주세요'); return; }
    snapshot();
    var editing = !!id;
    var rep = editing ? (state.car.repairs || []).filter(function (x) { return x.id === id; })[0] : null;
    if (!rep) {
      rep = { id: 'rep-' + U.uid(), createdAt: new Date().toISOString(), txId: null };
      state.car.repairs = state.car.repairs || [];
      state.car.repairs.push(rep);
    }
    rep.date = date; rep.odometer = odo; rep.cat = cat; rep.item = item.slice(0, 80); rep.symptom = symptom.slice(0, 300);
    rep.shop = shop.slice(0, 60); rep.partsCost = partsCost; rep.laborCost = laborCost; rep.cost = cost; rep.warranty = warranty.slice(0, 160);
    rep.ledger = ledger; rep.payment = payment;
    syncRepairLedger(rep);
    if (odo > (Number(state.car.odometer) || 0)) state.car.odometer = odo;
    saveState(); closeModal();
    ui.selectedDate = date; ui.month = U.periodKeyOf(date, paydayVal());
    ui.carTab = 'check'; ui.checkSection = 'repairs';
    renderAll();
    var linkedOn = rep.ledger && rep.cost > 0;
    var msg = (editing ? '수리 일지 수정' : '수리 일지 저장') + (linkedOn ? ' · 가계부 교통/차량에 반영 (' + U.won(rep.cost) + ')' : ' · 가계부 미연동');
    showToast(msg, '되돌리기', undoLast, 4500);
  }
  function requestDeleteRepair(id) {
    var r = (state.car.repairs || []).filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    var linked = repairLinkedTxs(r).length > 0;
    openConfirm({
      title: '수리 일지 삭제',
      message: '<b>' + esc(r.item) + ' · ' + U.won(r.cost) + '</b> (' + esc(r.date) + ') 수리 일지를 삭제할까요?' + (linked ? '<br>연결된 <b>가계부 교통/차량 지출도 함께 삭제</b>돼요.' : ''),
      confirmLabel: '삭제', danger: true,
      onConfirm: function () {
        snapshot();
        var linkedTx = repairLinkedTxs(r);
        if (linkedTx.length) state.transactions = state.transactions.filter(function (t) { return linkedTx.indexOf(t) < 0; });
        state.car.repairs = (state.car.repairs || []).filter(function (x) { return x.id !== id; });
        saveState(); closeModal(); renderAll();
        showToast('수리 일지를 삭제했어요' + (linkedTx.length ? ' · 가계부 지출도 함께 삭제' : ''), '되돌리기', undoLast, 4500);
      }
    });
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

    /* --- 카드 할부 계산기 진입 카드 --- */
    renderReportCalcCard();
    /* --- 대분류별 지출 분석 (대분류 → 중분류 아코디언) --- */
    renderReportMajor(key);

    /* --- 고정비 vs 변동비 --- */
    renderReportFixed(key);
    /* --- 소비 만족도 · 충동소비 --- */
    renderReportMood(key);
    /* --- 연간 대시보드 --- */
    renderReportAnnual(key);
  }

  function renderReportMajor(key) {
    var el = document.getElementById('reportMajorCard');
    if (!el) return;
    var ms = majorStats(key);
    var html = '<div class="card-head"><div class="card-title">🗂 대분류별 지출 분석</div><span class="card-sub">대분류 → 중분류 · 많은 순</span></div>';
    if (!ms.grand) {
      html += emptyState('📊', '이번 기간 지출 기록이 없어요.<br>지출을 기록하면 대분류·중분류별로 어디에 많이 썼는지 보여드려요.', '');
      el.innerHTML = html; return;
    }
    var maxTotal = Math.max.apply(null, ms.groups.map(function (g) { return g.total; }).concat([1]));
    html += '<div class="major-list">';
    ms.groups.forEach(function (g, gi) {
      var open = ui.majorOpen[g.id] !== undefined ? !!ui.majorOpen[g.id] : gi === 0;
      var share = ms.grand > 0 ? (g.total / ms.grand) * 100 : 0;
      var barW = Math.max(2, (g.total / maxTotal) * 100);
      html += '<div class="major-item' + (open ? ' open' : '') + '" data-major="' + g.id + '">' +
        '<button type="button" class="major-row" data-action="toggle-major" data-major="' + g.id + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
          '<span class="major-ico">' + g.icon + '</span>' +
          '<span class="major-main"><span class="major-name">' + esc(g.name) + ' <small>' + g.items.length + '개 중분류</small></span>' +
            '<span class="major-bar"><i style="width:' + barW.toFixed(1) + '%;background:' + g.color + '"></i></span></span>' +
          '<span class="major-amt"><b>' + U.fmt(g.total) + '원</b><small>' + share.toFixed(1) + '%</small></span>' +
          '<span class="major-chev">▾</span>' +
        '</button>' +
        (g.budget > 0 && g.pace ? '<div class="major-pace ' + g.pace.status + '">' + (g.pace.status === 'over' ? '🔴 예산 초과 +' + U.won(Math.abs(g.pace.remaining)) : g.pace.status === 'fast' ? '🟠 지출 빠름 · ' : '') + '대분류 예산 ' + U.fmt(g.budget) + '원 · 월말 예상 ' + U.fmt(g.pace.projectedEnd) + '원' + (g.pace.status !== 'over' && g.pace.projectedOver > 0 ? ' (+' + U.fmt(g.pace.projectedOver) + '원 초과 예상)' : '') + ' · 하루 권장 ' + U.fmt(g.pace.dailySafeAllowance) + '원</div>' : '') +
        '<div class="major-sub' + (open ? '' : ' hidden') + '" data-major-body="' + g.id + '">' +
          g.items.map(function (it) {
            var sh = g.total > 0 ? (it.amount / g.total) * 100 : 0;
            return '<div class="major-subrow" data-subcat="' + esc(it.cat) + '">' +
              '<div class="sub-name">' + it.icon + ' ' + esc(it.name) + '</div>' +
              '<div class="sub-bar"><i style="width:' + sh.toFixed(1) + '%;background:' + g.color + '"></i></div>' +
              '<div class="sub-amt"><b>' + U.fmt(it.amount) + '원</b> <small>' + sh.toFixed(0) + '%</small></div></div>';
          }).join('') +
        '</div></div>';
    });
    html += '</div>';
    el.innerHTML = html;
  }

  function renderReportCalcCard() {
    var el = document.getElementById('reportCalcCard');
    if (!el) return;
    var sims = state.installmentSims || [];
    var last = sims.length ? sims[sims.length - 1] : null;
    el.innerHTML = '<div class="card-head"><div class="card-title">🧮 카드 할부 예상 계산기</div><span class="card-sub">수수료 · 월별 청구 합계</span></div>' +
      '<p class="hint" style="margin-top:0">사고 싶은 상품의 할부 월 납부액과 총 수수료, 기존 카드값에 더한 월별 예상 청구 합계를 미리 계산해 보세요.</p>' +
      (last ? '<div class="hint" style="color:var(--text-2)">최근 계산: ' + esc(last.name || '상품') + ' · ' + U.won(last.amount) + ' ' + last.months + '개월 → 월 ' + U.won(last.monthly) + '</div>' : '') +
      '<div class="set-actions" style="margin-top:10px"><button type="button" class="btn btn-primary btn-sm" data-action="open-inst-calc">🧮 할부 계산기 열기</button></div>';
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

    // 템플릿 (빠른 입력 칩)
    var qpList = quickPresetsList();
    var tplHtml = '<div class="card-head"><div class="card-title">홈 빠른 입력 항목 (자주 쓰는 내역)</div><span class="card-sub">' + qpList.length + '개</span>' +
      '<button type="button" class="btn btn-primary btn-xs" data-action="open-quick-presets" data-mode="list">⚡ 항목 편집</button></div>';
    if (!qpList.length) {
      tplHtml += '<p class="set-desc">홈 빠른 입력 줄의 「＋ 항목 추가」를 누르면 여기에 추가돼요.</p>';
    } else {
      qpList.forEach(function (t) {
        tplHtml += '<div class="rec-item"><div class="rec-ico">' + quickPresetIcon(t) + '</div><div class="rec-main"><div class="rec-name">' + esc(t.name) + '</div>' +
          '<div class="rec-sub">' + (D.TYPE_LABEL[t.type] || '지출') + ' · ' + esc(t.category) + ' · ' + esc(payInfoOf(t.payment).name) + (t.memo ? ' · ' + esc(t.memo) : '') + '</div></div>' +
          '<div class="rec-right"><div class="rec-amt">' + U.won(t.amount) + '</div></div>' +
          '<button type="button" class="mini-btn" data-action="delete-template" data-id="' + t.id + '" aria-label="빠른 항목 삭제">🗑️</button></div>';
      });
    }
    document.getElementById('settingsTemplates').innerHTML = tplHtml;
    renderSettingsMerchantRules();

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
      '<b>스마트 가계부 · 차계부 올인원</b> v3.3.0<br>' +
      '🛠️ v3.3.0 — 5개 카테고리 정비·점검표(엔진·흡기·연료·배기 / 변속기·하체·조향·제동 / 전기·공조·외장·안전 / 차종별 특수 고장·정비 / 법정 검사·리콜·무상수리 · 차종별 필터링) · 항목별 양호/주의/정비필요/미점검·메모 · 📝 수리 일지(작성·수정·삭제·검색/필터·가계부 지출 ID 연동) · 📋 정기·종합검사 D-Day 카드(30일/7일/만료 경고) · 공식 바로가기(사이버검사소·자동차리콜센터·자동차365).<br>' +
      '💰 월급일 기준 정산 주기 · 💳 카드별 실적 게이지·계좌 잔액 · 🎯 목표 저축 트래커 · 📌 고정비/변동비 자동 분류 · 😊 소비 만족도·충동소비 분석 · 🔥 무지출 챌린지 · 📈 연간 대시보드.<br>' +
      '⚡ 홈 빠른 입력 칩 자유 편집(추가·수정·삭제·순서) · 💰 월 총 생활비 예산 + 고정 자동이체·변동 정기 지출·일반 지출을 빼는 「실제 남은 자유 생활비」 계산.<br>' +
      '🧮 카드 할부 계산기(수수료·월별 청구 합계) · 🔄 결제 문자 상호명 자동 치환 규칙 · 📝 수입·지출 메모 강화.<br>' +
      '🚗 차종 5종(가솔린·디젤·하이브리드·전기·수소) 평균·보수적 기본 교체주기(국산차 78차종 사용설명서 참고) — 미션오일 90,000km/60개월, 브레이크액 40,000km/24개월, 에어클리너 30,000km/24개월, 디젤 연료필터 45,000km/36개월, 구동벨트 80,000km/48개월, 감속기 오일 80,000km/60개월, 12V 배터리 50,000km/48개월, 와이퍼 10,000km/12개월 · 실제 교체 이력이 있을 때만 다음 교체 km·날짜 계산(이력 없으면 「미등록」) · 정비·교체 알림 팝업 · 📍 내 위치 정비소·최저가 찾기.<br>' +
      '💬 카드·은행 결제 문자를 붙여넣으면 금액·날짜·할부·카테고리를 자동으로 인식해요.<br>' +
      '모든 기록은 이 기기 브라우저의 <b>localStorage</b>에만 저장되고 외부 서버로 전송되지 않습니다. 오프라인(PWA)에서도 열려요.<br>' +
      '앱처럼 쓰려면: 안드로이드 크롬 <b>⋮ → 홈 화면에 추가</b> · 아이폰 사파리 <b>공유 → 홈 화면에 추가</b>';
  }

  /* ============================================================
     v3.1.0 — 결제 문자 상호명 규칙 관리 (설정)
     ============================================================ */
  function merchantRuleCategoryOptions(selected) {
    return D.CATEGORIES.expense.map(function (c) {
      return '<option value="' + esc(c.name) + '"' + (c.name === selected ? ' selected' : '') + '>' + c.icon + ' ' + esc(c.name) + '</option>';
    }).join('');
  }
  function renderSettingsMerchantRules() {
    var el = document.getElementById('settingsMerchantRules');
    if (!el) return;
    var rules = state.merchantRules || [];
    var html = '<div class="card-head"><div class="card-title">결제 문자 상호명 규칙 관리 <span class="card-sub">' + rules.length + '개</span></div>' +
      '<button type="button" class="btn btn-primary btn-xs" data-action="add-merchant-rule">＋ 규칙 추가</button></div>' +
      '<p class="set-desc" style="margin-bottom:6px">결제 문자에서 원본 상호명이 발견되면 지정한 <b>표시 상호명</b>과 <b>카테고리</b>로 자동 치환해요. 문자 붙여넣기에서 상호명을 고치면 바로 규칙으로 저장할 수 있어요.</p>';
    if (!rules.length) {
      html += emptyState('🔄', '아직 등록된 상호명 규칙이 없어요.<br>예: (주)OO벤딩_12 → 자판기 커피 · 카페', '');
    } else {
      rules.forEach(function (r) {
        var ci = D.catInfo('expense', r.category);
        html += '<div class="rec-item mr-row' + (r.enabled ? '' : ' paused') + '" data-rule-id="' + esc(r.id) + '">' +
          '<div class="rec-ico">' + (r.enabled ? '🔄' : '⏸') + '</div>' +
          '<div class="rec-main"><div class="rec-name">' + esc(r.rawPattern) + ' → ' + esc(r.displayName) + ' ' +
          (r.enabled ? '<span class="badge ok">사용 중</span>' : '<span class="badge">꺼짐</span>') + '</div>' +
          '<div class="rec-sub">' + ci.icon + ' ' + esc(r.category) + ' · ' + (r.matchType === 'exact' ? '정확히 일치' : '문자에 포함') + (r.memo ? ' · ' + esc(r.memo) : '') + (r.updatedAt ? ' · ' + esc(String(r.updatedAt).slice(0, 10)) : '') + '</div></div>' +
          '<div class="rec-right"><div class="rec-acts">' +
          '<button type="button" class="btn btn-soft btn-xs" data-action="toggle-merchant-rule" data-id="' + esc(r.id) + '">' + (r.enabled ? '⏸ 끄기' : '▶ 켜기') + '</button>' +
          '<button type="button" class="mini-btn" data-action="edit-merchant-rule" data-id="' + esc(r.id) + '" aria-label="규칙 수정">✏️</button>' +
          '<button type="button" class="mini-btn" data-action="delete-merchant-rule" data-id="' + esc(r.id) + '" aria-label="규칙 삭제">🗑️</button>' +
          '</div></div></div>';
      });
    }
    el.innerHTML = html;
  }
  function openMerchantRuleModal(rule) {
    var isEdit = !!rule;
    var r = rule || { rawPattern: '', displayName: '', category: '기타', memo: '', matchType: 'contains', enabled: true };
    openModal(
      modalHead(isEdit ? '✏️ 상호명 규칙 수정' : '🔄 상호명 규칙 추가', '결제 문자에 원본 상호명이 오면 표시 상호명·카테고리로 자동 치환해요') +
      '<input type="hidden" id="mrId" value="' + (isEdit ? esc(r.id) : '') + '">' +
      '<div class="form-row"><label class="mini-label" for="mrRaw" style="margin-top:0">원본 상호명 (문자에 나오는 이름/패턴)</label><input class="input" id="mrRaw" type="text" placeholder="예: (주)OO벤딩_12, 한국코카콜라자판기" maxlength="40" value="' + esc(r.rawPattern) + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="mrDisp" style="margin-top:0">표시 상호명 (가계부에 보여줄 이름)</label><input class="input" id="mrDisp" type="text" placeholder="예: 자판기 커피" maxlength="60" value="' + esc(r.displayName) + '"></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="mrCat" style="margin-top:0">카테고리</label><select class="input" id="mrCat">' + merchantRuleCategoryOptions(r.category) + '</select></div>' +
      '<div class="form-row"><label class="mini-label" for="mrMatch" style="margin-top:0">매칭 방식</label><select class="input" id="mrMatch"><option value="contains"' + (r.matchType !== 'exact' ? ' selected' : '') + '>문자에 포함되면 적용</option><option value="exact"' + (r.matchType === 'exact' ? ' selected' : '') + '>상호명과 정확히 일치</option></select></div></div>' +
      '<div class="form-row"><label class="mini-label" for="mrMemo" style="margin-top:0">메모 (선택)</label><input class="input" id="mrMemo" type="text" placeholder="예: 사내 자판기" maxlength="40" value="' + esc(r.memo || '') + '"></div>' +
      '<label class="sms-check" style="display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.5;margin-top:4px"><input type="checkbox" id="mrEnabled"' + (r.enabled !== false ? ' checked' : '') + ' style="width:18px;height:18px;margin-top:2px;accent-color:var(--primary)"><span>이 규칙 사용하기</span></label>' +
      '<div class="modal-foot">' + (isEdit ? '<button type="button" class="btn btn-ghost" data-action="delete-merchant-rule-from-modal" data-id="' + esc(r.id) + '" style="margin-right:auto;color:var(--red)">삭제</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-action="modal-close">취소</button><button type="button" class="btn btn-primary" data-action="save-merchant-rule">' + (isEdit ? '수정 저장' : '규칙 추가') + '</button></div>'
    );
  }
  function saveMerchantRuleForm() {
    var id = document.getElementById('mrId').value;
    var rawPattern = document.getElementById('mrRaw').value.trim();
    var displayName = document.getElementById('mrDisp').value.trim();
    var category = document.getElementById('mrCat').value;
    var matchType = document.getElementById('mrMatch').value === 'exact' ? 'exact' : 'contains';
    var memo = document.getElementById('mrMemo').value.trim();
    var enabled = document.getElementById('mrEnabled').checked;
    if (!rawPattern) { showToast('원본 상호명을 입력해 주세요'); return; }
    if (!displayName) { showToast('표시 상호명을 입력해 주세요'); return; }
    snapshot();
    var now = new Date().toISOString();
    if (id) {
      var r = state.merchantRules.filter(function (x) { return x.id === id; })[0];
      if (r) Object.assign(r, { rawPattern: rawPattern, displayName: displayName, category: category, memo: memo, matchType: matchType, enabled: enabled, updatedAt: now });
      showToast('상호명 규칙을 수정했어요');
    } else {
      var dup = state.merchantRules.filter(function (x) { return x.rawPattern.toLowerCase() === rawPattern.toLowerCase(); })[0];
      if (dup) {
        Object.assign(dup, { displayName: displayName, category: category, memo: memo, matchType: matchType, enabled: enabled, updatedAt: now });
        showToast('같은 원본 상호명 규칙을 업데이트했어요');
      } else {
        state.merchantRules.push({ id: 'mr-' + U.uid(), rawPattern: rawPattern, displayName: displayName, category: category, memo: memo, matchType: matchType, enabled: enabled, updatedAt: now });
        showToast('상호명 규칙을 추가했어요');
      }
    }
    saveState(); closeModal(); renderAll();
  }
  function upsertMerchantRule(data) {
    if (!state.merchantRules) state.merchantRules = [];
    var rawPattern = String(data.rawPattern || '').trim();
    var displayName = String(data.displayName || '').trim();
    if (!rawPattern || !displayName) return null;
    var now = new Date().toISOString();
    var matchType = data.matchType === 'exact' ? 'exact' : 'contains';
    var found = state.merchantRules.filter(function (x) {
      return (data.id && x.id === data.id) || x.rawPattern.toLowerCase() === rawPattern.toLowerCase();
    })[0];
    if (found) {
      Object.assign(found, { rawPattern: rawPattern, displayName: displayName, category: data.category || found.category, memo: data.memo || found.memo || '', matchType: matchType, enabled: true, updatedAt: now });
      return found;
    }
    var rule = { id: 'mr-' + U.uid(), rawPattern: rawPattern, displayName: displayName, category: data.category || '기타', memo: data.memo || '', matchType: matchType, enabled: true, updatedAt: now };
    state.merchantRules.push(rule);
    return rule;
  }
  function findMerchantRule(raw, memo) {
    var rules = (state.merchantRules || []).filter(function (r) { return r.enabled; });
    var rawL = String(raw || '').toLowerCase();
    var memoT = String(memo || '').trim().toLowerCase();
    var sorted = rules.slice().sort(function (a, b) {
      if ((a.matchType === 'exact') !== (b.matchType === 'exact')) return a.matchType === 'exact' ? -1 : 1;
      return b.rawPattern.length - a.rawPattern.length;
    });
    for (var i = 0; i < sorted.length; i++) {
      var r = sorted[i];
      var p = r.rawPattern.trim().toLowerCase();
      if (!p) continue;
      if (r.matchType === 'exact') {
        if (memoT === p || rawL === p) return r;
      } else {
        if (memoT.indexOf(p) >= 0 || rawL.indexOf(p) >= 0) return r;
      }
    }
    return null;
  }
  function deleteMerchantRule(id) {
    var r = state.merchantRules.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    openConfirm({
      title: '상호명 규칙 삭제',
      message: '<b>' + esc(r.rawPattern) + ' → ' + esc(r.displayName) + '</b> 규칙을 삭제할까요?',
      confirmLabel: '삭제', danger: true,
      onConfirm: function () {
        snapshot();
        state.merchantRules = state.merchantRules.filter(function (x) { return x.id !== id; });
        saveState(); closeModal(); renderAll(); showToast('상호명 규칙을 삭제했어요', '되돌리기', undoLast);
      }
    });
  }

  /* ============================================================
     v3.1.0 — 카드 할부 예상 계산기
     ============================================================ */
  function creditCardsList() {
    return payList().filter(function (p) { return p.kind === 'credit'; });
  }
  function instCalcParams() {
    var P = Math.max(0, Math.round(U.num(instCalc.amount)));
    var n = Math.max(1, Math.min(24, Math.round(Number(instCalc.months) || 1)));
    var rate = Math.max(0, Number(instCalc.rate) || 0);
    var monthlyExact, monthly, fee, total;
    if (n <= 1) { monthly = P; total = P; fee = 0; monthlyExact = P; }
    else if (rate <= 0) {
      monthlyExact = P / n; monthly = Math.round(monthlyExact); total = monthly * n; fee = total - P;
    } else {
      var r = rate / 100 / 12;
      var pow = Math.pow(1 + r, n);
      monthlyExact = P * r * pow / (pow - 1);
      monthly = Math.round(monthlyExact); total = monthly * n; fee = total - P;
    }
    return { P: P, n: n, rate: rate, monthlyExact: monthlyExact, monthly: monthly, fee: fee, total: total };
  }
  function cardMatches(tx, cardId) {
    if (tx.type !== 'expense') return false;
    if (cardId === 'all') {
      var p = payInfoOf(tx.payment);
      return p && p.kind === 'credit';
    }
    return tx.payment === cardId;
  }
  function existingCardForMonth(cardId, monthKey) {
    var sum = 0, instSum = 0;
    state.transactions.forEach(function (t) {
      if (!t.date || t.date.slice(0, 7) !== monthKey) return;
      if (!cardMatches(t, cardId)) return;
      var a = Number(t.amount) || 0;
      sum += a;
      if (t.installment) instSum += a;
    });
    return { total: sum, installment: instSum, lump: sum - instSum };
  }
  function instCalcBreakdown(params) {
    var curCal = U.monthKeyOf(todayStr());
    var lastInstMonth = curCal;
    state.transactions.forEach(function (t) {
      if (t.type === 'expense' && t.date && cardMatches(t, instCalc.cardId)) {
        var mk = t.date.slice(0, 7);
        if (mk > lastInstMonth) lastInstMonth = mk;
      }
    });
    var diffMonths = 0;
    if (lastInstMonth > curCal) {
      var tmp = curCal, guard = 0;
      while (tmp < lastInstMonth && guard < 60) { tmp = U.monthAdd(tmp, 1); guard++; }
      diffMonths = guard;
    }
    var N = Math.max(params.n, diffMonths + 1, 6);
    N = Math.min(N, 36);
    var rows = [];
    for (var k = 0; k < N; k++) {
      var mk2 = U.monthAdd(curCal, k);
      var ex = existingCardForMonth(instCalc.cardId, mk2);
      var newPart = k < params.n ? params.monthly : 0;
      rows.push({ k: k, key: mk2, label: U.monthLabel(mk2), month: Number(mk2.slice(5)), existing: ex.total, existingInst: ex.installment, existingLump: ex.lump, newPart: newPart, total: ex.total + newPart });
    }
    return rows;
  }
  function renderInstCalcResult() {
    var box = document.getElementById('icResult');
    if (!box) return;
    var p = instCalcParams();
    var rows = instCalcBreakdown(p);
    var cardLabel = instCalc.cardId === 'all' ? '전체 신용카드' : payInfoOf(instCalc.cardId).name;
    var m1 = rows[0] || { existing: 0, total: 0 };
    var formula = p.n <= 1
      ? '일시불은 수수료 없이 상품 금액 그대로 청구돼요.'
      : '월 수수료율(연 ' + p.rate + '% ÷ 12) × 원리금균등분할 공식으로 계산했어요. 월 납부액은 원 단위 반올림이라 실제 카드사 청구액과 몇 원 차이날 수 있어요.';
    var html = '';
    if (!(p.P > 0)) {
      html += '<div class="empty" style="padding:14px 8px"><span class="em-ico">🧮</span>상품 금액을 입력하면 월 납부액과 총 수수료를 바로 계산해드려요.</div>';
    } else {
      html += '<div class="ic-summary">' +
        '<div class="ic-box main"><div class="c-l">이번 상품 월 납부액</div><div class="c-v" id="icMonthly">' + U.won(p.monthly) + '</div><div class="c-s">' + p.n + '개월 · 연 ' + p.rate + '%</div></div>' +
        '<div class="ic-box"><div class="c-l">총 할부 수수료</div><div class="c-v" id="icFee">' + U.won(p.fee) + '</div><div class="c-s">전체 기간 합계</div></div>' +
        '<div class="ic-box"><div class="c-l">총 납부액</div><div class="c-v" id="icTotal">' + U.won(p.total) + '</div><div class="c-s">원금 ' + U.fmt(p.P) + '원</div></div>' +
        '</div>';
      if (p.n > 1) html += '<div class="ic-formula">' + U.won(p.P) + ' × 월 수수료율 ' + (p.rate / 12).toFixed(4) + '% 원리금균등분할 ' + p.n + '개월 → 월 약 <b>' + U.won(p.monthly) + '</b> (반올림)</div>';
      html += '<div class="ic-combine" id="icCombine"><div class="c-l">' + esc(cardLabel) + ' · 이번 달 기존 카드값 + 이번 상품</div>' +
        '<div class="c-v">' + U.won(m1.existing) + ' + ' + U.won(p.n <= 1 ? p.P : p.monthly) + ' = <b>' + U.won(m1.total) + '</b></div>' +
        '<div class="c-s">이번 달 기존 카드값(일시불 + 할부 회차)에 이번 상품 월 납부액을 더한 예상 청구 합계예요.</div></div>';
      html += '<div class="mini-label">월별 예상 청구 합계 (향후 ' + rows.length + '개월)</div>';
      html += '<div class="ic-table-wrap"><table class="ic-table" id="icTable"><thead><tr><th>월</th><th>기존 카드값</th><th>이번 상품</th><th>예상 합계</th></tr></thead><tbody>';
      rows.forEach(function (r) {
        html += '<tr class="' + (r.k === 0 ? 'now' : '') + '" data-month="' + r.key + '"><td>' + (r.k === 0 ? '<b>이번 달</b> ' : 'M' + (r.k + 1) + ' ') + r.month + '월</td>' +
          '<td>' + (r.existing ? U.fmt(r.existing) + '원' + (r.existingInst ? '<small> (할부 ' + U.fmt(r.existingInst) + ')</small>' : '') : '0원') + '</td>' +
          '<td>' + (r.newPart ? U.fmt(r.newPart) + '원' : '—') + '</td><td><b>' + U.fmt(r.total) + '원</b></td></tr>';
      });
      html += '</tbody></table></div>';
      html += '<p class="hint">기존 카드값은 이번 달은 기록된 일시불·할부 회차, 이후 달은 이미 등록된 할부 회차 기준이에요. 할부가 끝나는 달부터 자동으로 빠지는 모습을 표에서 확인할 수 있어요.</p>';
      html += '<div class="ic-note"><b>계산 기준</b> · ' + esc(formula) + '</div>';
    }
    html += '<div class="ic-disclaimer">※ 카드사별 기본 참고 수수료율이며, 개인 신용도·무이자 프로모션에 따라 다르므로 직접 수정할 수 있습니다.</div>';
    var sims = state.installmentSims || [];
    if (sims.length) {
      html += '<div class="mini-label">저장된 계산 (' + sims.length + ')</div><div class="ic-saved">';
      sims.slice().reverse().forEach(function (s) {
        html += '<div class="ic-saved-row" data-sim-id="' + esc(s.id) + '"><div class="ic-saved-main"><b>' + esc(s.name || '할부 계산') + '</b> <span>' + U.won(s.amount) + ' · ' + s.months + '개월 · 연 ' + s.rate + '% → 월 ' + U.won(s.monthly) + ' · 수수료 ' + U.won(s.fee) + '</span></div>' +
          '<div class="ic-saved-acts"><button type="button" class="btn btn-soft btn-xs" data-action="ic-load-sim" data-id="' + esc(s.id) + '">불러오기</button>' +
          '<button type="button" class="mini-btn" data-action="ic-del-sim" data-id="' + esc(s.id) + '" aria-label="삭제">🗑️</button></div></div>';
      });
      html += '</div>';
    }
    box.innerHTML = html;
  }
  function syncInstCalcInputs() {
    var nameEl = document.getElementById('icName');
    var amtEl = document.getElementById('icAmount');
    var monthsEl = document.getElementById('icMonths');
    var rateEl = document.getElementById('icRate');
    var cardEl = document.getElementById('icCard');
    if (nameEl) instCalc.name = nameEl.value;
    if (amtEl) instCalc.amount = amtEl.value;
    if (monthsEl) instCalc.months = Math.max(1, Math.min(24, Number(monthsEl.value) || 1));
    if (rateEl) instCalc.rate = Math.max(0, Number(rateEl.value) || 0);
    if (cardEl) instCalc.cardId = cardEl.value;
  }
  function renderInstCalcModal() {
    var cards = creditCardsList();
    if (instCalc.cardId !== 'all' && !cards.some(function (p) { return p.id === instCalc.cardId; })) {
      instCalc.cardId = cards.some(function (p) { return p.id === 'credit'; }) ? 'credit' : (cards.length ? cards[0].id : 'all');
    }
    var cardOpts = '<option value="all"' + (instCalc.cardId === 'all' ? ' selected' : '') + '>전체 신용카드 합산</option>' +
      cards.map(function (p) { return '<option value="' + esc(p.id) + '"' + (instCalc.cardId === p.id ? ' selected' : '') + '>' + esc(p.icon || '💳') + ' ' + esc(p.name) + '</option>'; }).join('');
    var monthsOpts = [1, 2, 3, 6, 10, 12, 18, 24].map(function (m) {
      return '<option value="' + m + '"' + (Number(instCalc.months) === m ? ' selected' : '') + '>' + (m === 1 ? '일시불' : m + '개월 할부') + '</option>';
    }).join('');
    var presets = D.CARD_INSTALLMENT_PRESETS.map(function (p) {
      return '<button type="button" class="chip-toggle' + (instCalc.presetId === p.id ? ' on' : '') + '" data-action="ic-preset" data-preset="' + p.id + '">' + esc(p.name) + (p.id === 'custom' ? '' : ' <small>' + p.rate + '%</small>') + '</button>';
    }).join('');
    openModal(
      modalHead('🧮 카드 할부 계산기', '카드 할부 월 납부액 · 총 수수료 · 기존 카드값을 더한 월별 예상 청구 합계') +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="icName" style="margin-top:0">사고 싶은 상품명 (선택)</label><input class="input" id="icName" type="text" placeholder="예: 무선청소기" maxlength="40" value="' + esc(instCalc.name) + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="icAmount" style="margin-top:0">상품 금액(원)</label><input class="input" id="icAmount" type="text" inputmode="numeric" placeholder="예: 1200000" value="' + (U.num(instCalc.amount) ? U.fmt(U.num(instCalc.amount)) : '') + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="icMonths" style="margin-top:0">할부 개월 수</label><select class="input" id="icMonths">' + monthsOpts + '</select></div>' +
      '<div class="form-row"><label class="mini-label" for="icCard" style="margin-top:0">합산 기준 카드</label><select class="input" id="icCard">' + cardOpts + '</select></div></div>' +
      '<div class="mini-label">카드사 선택 프리셋 <small>누르면 참고 연 수수료율이 바뀌어요</small></div>' +
      '<div class="chip-row ic-presets" id="icPresets">' + presets + '</div>' +
      '<div class="form-row" style="margin-top:8px"><label class="mini-label" for="icRate" style="margin-top:0">연 할부 수수료율 (%) <small>직접 수정 가능</small></label><input class="input" id="icRate" type="text" inputmode="decimal" placeholder="예: 13.9" value="' + instCalc.rate + '"></div>' +
      '<div id="icResult"></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="modal-close">닫기</button>' +
      '<button type="button" class="btn btn-soft" data-action="ic-save">💾 계산 저장</button>' +
      '<button type="button" class="btn btn-primary" data-action="ic-to-quick">＋ 할부 구매로 기록</button></div>'
    );
    renderInstCalcResult();
  }
  function openInstCalcModal(seed) {
    if (seed) Object.assign(instCalc, seed);
    var cards = creditCardsList();
    if (!cards.some(function (p) { return p.id === instCalc.cardId; }) && instCalc.cardId !== 'all') {
      instCalc.cardId = cards.some(function (p) { return p.id === 'credit'; }) ? 'credit' : (cards.length ? cards[0].id : 'all');
    }
    if (instCalc.cardId === 'all' && cards.some(function (p) { return p.id === 'credit'; }) && !seed) instCalc.cardId = 'credit';
    renderInstCalcModal();
  }

  function saveInstCalcResult() {
    syncInstCalcInputs();
    var p = instCalcParams();
    if (!(p.P > 0)) { showToast('상품 금액을 먼저 입력해 주세요'); return; }
    snapshot();
    state.installmentSims = state.installmentSims || [];
    state.installmentSims.push({
      id: 'ics-' + U.uid(), name: String(instCalc.name || '').trim() || '할부 계산',
      amount: p.P, months: p.n, rate: p.rate, presetId: instCalc.presetId, cardId: instCalc.cardId,
      monthly: p.monthly, fee: p.fee, total: p.total, savedAt: new Date().toISOString()
    });
    if (state.installmentSims.length > 20) state.installmentSims = state.installmentSims.slice(-20);
    saveState();
    renderInstCalcResult();
    showToast('할부 계산을 저장했어요 · 월 ' + U.won(p.monthly) + ' · 수수료 ' + U.won(p.fee));
  }
  function instCalcToQuick() {
    syncInstCalcInputs();
    var p = instCalcParams();
    if (!(p.P > 0)) { showToast('상품 금액을 먼저 입력해 주세요'); return; }
    var cards = creditCardsList();
    var payId = instCalc.cardId === 'all' ? (cards.some(function (c) { return c.id === 'credit'; }) ? 'credit' : (cards[0] ? cards[0].id : 'credit')) : instCalc.cardId;
    var name = String(instCalc.name || '').trim();
    var memo = name ? (name + (p.n > 1 ? ' (' + p.n + '개월 할부)' : '')) : (p.n > 1 ? '카드 할부 ' + p.n + '개월' : '카드 결제');
    closeModal();
    openQuick({ prefill: { type: 'expense', category: '쇼핑', payment: payId, amount: p.P, memo: memo, installment: p.n, date: todayStr() } });
    showToast(p.n > 1 ? p.n + '개월 할부로 내역을 준비했어요 · 저장을 눌러 기록하세요' : '일시불 내역을 준비했어요 · 저장을 눌러 기록하세요');
  }

  /* ============================================================
     v3.1.0 — 차 프로필(차종 5종) · 교체 완료 체크 · 정비 알림 · 교체주기 참고표
     ============================================================ */
  function readCarProfileForm() {
    return {
      model: (document.getElementById('cpfModel') || {}).value || '',
      plate: (document.getElementById('cpfPlate') || {}).value || '',
      fuelType: (document.getElementById('cpfFuel') || {}).value || 'gasoline',
      powertrain: carProfileDraft ? carProfileDraft.powertrain : (state.car.powertrain || 'gasoline'),
      odometer: (document.getElementById('cpfOdo') || {}).value || '',
      tireSpec: (document.getElementById('cpfTire') || {}).value || '',
      insuranceEnd: (document.getElementById('cpfInsEnd') || {}).value || '',
      insuranceCompany: (document.getElementById('cpfInsCompany') || {}).value || '',
      memo: (document.getElementById('cpfMemo') || {}).value || '',
      monthlyKm: (document.getElementById('cpfMonthlyKm') || {}).value || ''
    };
  }
  function openCarProfileModal(draft) {
    var c = state.car;
    carProfileDraft = draft ? Object.assign({}, draft) : {
      model: c.model || '', plate: c.plate || '', fuelType: c.fuelType || 'gasoline', powertrain: c.powertrain || 'gasoline',
      odometer: c.odometer ? U.fmt(c.odometer) : '', tireSpec: c.tireSpec || '', insuranceEnd: c.insuranceEnd || '',
      insuranceCompany: c.insuranceCompany || '', memo: c.memo || '', monthlyKm: c.monthlyKm ? U.fmt(c.monthlyKm) : ''
    };
    var d = carProfileDraft;
    var fuels = Object.keys(D.FUEL_TYPES).map(function (k) {
      var f = D.FUEL_TYPES[k];
      return '<option value="' + k + '"' + (d.fuelType === k ? ' selected' : '') + '>' + f.icon + ' ' + f.name + '</option>';
    }).join('');
    var ptwChips = D.POWERTRAIN_ORDER.map(function (id) {
      var pt = D.POWERTRAINS[id];
      return '<button type="button" class="ptw-chip' + (d.powertrain === id ? ' on' : '') + '" data-action="cpf-powertrain" data-pt="' + id + '"><b>' + pt.icon + ' ' + esc(pt.name) + '</b><small>' + esc(pt.desc) + ' · 핵심 ' + pt.defaults.length + '종 + 등화·와이퍼 ' + D.LIGHT_DEFAULTS.length + '종</small></button>';
    }).join('');
    var changed = d.powertrain !== (c.powertrain || 'gasoline');
    var ptw = D.powertrainInfo(d.powertrain);
    openModal(
      modalHead('🚗 내 차 프로필', '차종(파워트레인)에 맞는 소모품 교체주기와 실연비 계산에 사용돼요') +
      '<div class="form-row"><label class="mini-label" for="cpfModel" style="margin-top:0">차종</label><input class="input" id="cpfModel" type="text" placeholder="예: 현대 쏘나타 디 엣지" maxlength="40" value="' + esc(d.model) + '"></div>' +
      '<div class="mini-label">차종(연료 / 구동방식) <small>5종 중 선택</small></div>' +
      '<div class="ptw-grid" id="cpfPowertrain">' + ptwChips + '</div>' +
      '<div class="ptw-info' + (changed ? ' warn' : '') + '" id="cpfPowertrainInfo">' + (changed
        ? '저장하면 소모품 체크리스트가 <b>' + ptw.icon + ' ' + esc(ptw.name) + '</b> 기본 교체주기 <b>핵심 ' + ptw.defaults.length + '종 + 등화·와이퍼 ' + D.LIGHT_DEFAULTS.length + '종 (총 ' + D.powertrainDefaults(d.powertrain).length + '종)</b>으로 새로 설정돼요. (저장할 때 다시 확인해요)'
        : '현재 차종: <b>' + ptw.icon + ' ' + esc(ptw.name) + '</b> · 기본 교체주기 <b>핵심 ' + ptw.defaults.length + '종 + 등화·와이퍼 ' + D.LIGHT_DEFAULTS.length + '종 (총 ' + D.powertrainDefaults(d.powertrain).length + '종)</b>') + '</div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="cpfPlate" style="margin-top:0">번호판 메모</label><input class="input" id="cpfPlate" type="text" placeholder="예: 부산 12가 3456" maxlength="30" value="' + esc(d.plate) + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="cpfFuel" style="margin-top:0">유종 (주유·충전 단위)</label><select class="input" id="cpfFuel">' + fuels + '</select></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="cpfOdo" style="margin-top:0">현재 누적 주행거리(km)</label><input class="input" id="cpfOdo" type="text" inputmode="numeric" placeholder="0" value="' + esc(d.odometer) + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="cpfMonthlyKm" style="margin-top:0">월 평균 주행거리(km, 선택)</label><input class="input" id="cpfMonthlyKm" type="text" inputmode="numeric" placeholder="비우면 주유 기록으로 자동 계산" value="' + esc(d.monthlyKm) + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="cpfTire" style="margin-top:0">타이어 규격</label><input class="input" id="cpfTire" type="text" placeholder="예: 235/45R18 98V" maxlength="30" value="' + esc(d.tireSpec) + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="cpfInsEnd" style="margin-top:0">자동차보험 만기일</label><input class="input" id="cpfInsEnd" type="date" value="' + esc(d.insuranceEnd || '') + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="cpfInsCompany" style="margin-top:0">보험사 (선택)</label><input class="input" id="cpfInsCompany" type="text" placeholder="예: 삼성화재" maxlength="20" value="' + esc(d.insuranceCompany || '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="cpfMemo" style="margin-top:0">메모 (선택)</label><input class="input" id="cpfMemo" type="text" placeholder="예: 엔진오일은 합성유로 교체" maxlength="60" value="' + esc(d.memo || '') + '"></div></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="modal-close">취소</button>' +
      '<button type="button" class="btn btn-primary" data-action="save-car-profile">저장</button></div>'
    );
  }
  function saveCarProfile() {
    var d = readCarProfileForm();
    var prevPt = state.car.powertrain || 'gasoline';
    if (d.powertrain !== prevPt && state.car.consumables.length) {
      carProfileDraft = d;
      var ptw = D.powertrainInfo(d.powertrain);
      openModal(
        modalHead('차종(파워트레인) 변경 확인', '소모품 체크리스트를 ' + ptw.icon + ' ' + esc(ptw.name) + ' 기본 교체주기로 바꿀까요?') +
        '<p style="font-size:13.5px;line-height:1.65;color:var(--text)"><b>' + ptw.icon + ' ' + esc(ptw.name) + '</b> 기본 교체주기는 <b>핵심 ' + ptw.defaults.length + '종 + 등화·와이퍼 ' + D.LIGHT_DEFAULTS.length + '종 (총 ' + D.powertrainDefaults(d.powertrain).length + '종)</b>이에요.<br>기존 체크리스트의 마지막 교체 km·날짜 기록은 새 기본값으로 초기화돼요.</p>' +
        '<div class="modal-foot" style="flex-wrap:wrap"><button type="button" class="btn btn-ghost" data-action="cpf-apply-cancel">취소</button>' +
        '<button type="button" class="btn btn-soft" data-action="cpf-apply-keep">차종만 바꾸고 기존 항목 유지</button>' +
        '<button type="button" class="btn btn-primary" data-action="cpf-apply-replace">기본 주기로 변경</button></div>'
      );
      return;
    }
    applyCarProfileDraft(d, false);
  }
  function applyCarProfileDraft(d, replaceCons) {
    snapshot();
    var c = state.car;
    var prevPt = c.powertrain || 'gasoline';
    c.model = String(d.model || '').trim();
    c.plate = String(d.plate || '').trim();
    c.powertrain = D.POWERTRAINS[d.powertrain] ? d.powertrain : 'gasoline';
    if (d.powertrain !== prevPt) {
      c.fuelType = D.powertrainInfo(c.powertrain).fuelType;
    } else if (D.FUEL_TYPES[d.fuelType]) {
      c.fuelType = d.fuelType;
    }
    var odo = Math.round(U.num(d.odometer));
    var maxLogOdo = state.car.fuelLogs.reduce(function (a, l) { return Math.max(a, Number(l.odometer) || 0); }, 0);
    c.odometer = Math.max(odo, maxLogOdo);
    c.monthlyKm = Math.max(0, Math.round(U.num(d.monthlyKm)));
    c.tireSpec = String(d.tireSpec || '').trim();
    c.insuranceEnd = d.insuranceEnd || '';
    c.insuranceCompany = String(d.insuranceCompany || '').trim();
    c.memo = String(d.memo || '').trim();
    if (replaceCons) {
      c.consumables = D.powertrainConsumables(c.powertrain);
    }
    saveState(); closeModal(); carProfileDraft = null; renderAll();
    var ptw = D.powertrainInfo(c.powertrain);
    showToast('내 차 정보를 저장했어요' + (replaceCons ? ' · ' + ptw.name + ' 핵심 ' + ptw.defaults.length + '종 + 등화·와이퍼 ' + D.LIGHT_DEFAULTS.length + '종 적용' : ''));
  }

  function ensureConsumableByName(name) {
    var c = state.car.consumables.filter(function (x) { return x.name === name; })[0];
    if (c) return c;
    var defs = D.powertrainDefaults(state.car.powertrain || 'gasoline');
    var def = defs.filter(function (d) { return d.name === name; })[0];
    if (!def) return null;
    c = { id: U.uid(), name: def.name, icon: def.icon, intervalKm: def.intervalKm, intervalMonths: def.intervalMonths, note: def.note, lastDate: '', lastKm: null, custom: false, customInterval: false, group: def.group, notify: true, notifyKm: 1000, notifyDays: 30, powertrain: state.car.powertrain || 'gasoline' };
    state.car.consumables.push(c);
    saveState();
    return c;
  }
  function restoreConsumableDefault(id) {
    var c = state.car.consumables.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    var defs = D.powertrainDefaults(state.car.powertrain || 'gasoline');
    var def = defs.filter(function (d) { return d.name === c.name; })[0];
    if (!def) { showToast('직접 추가한 항목은 차종 기본값이 없어요'); return; }
    snapshot();
    c.intervalKm = def.intervalKm; c.intervalMonths = def.intervalMonths;
    c.notifyKm = 1000; c.notifyDays = 30; c.notify = true; c.customInterval = false;
    saveState(); closeModal(); renderAll();
    openConsumableModal(c);
    showToast('「' + c.name + '」 주기를 ' + D.powertrainInfo(state.car.powertrain).name + ' 차종 기본값으로 복원했어요', '되돌리기', undoLast);
  }
  function restoreAllConsumableDefaults() {
    snapshot();
    var pt = state.car.powertrain || 'gasoline';
    var defs = D.powertrainDefaults(pt);
    var existing = state.car.consumables || [];
    var list = defs.map(function (d) {
      var old = existing.filter(function (x) { return x.name === d.name; })[0];
      return { id: old ? old.id : U.uid(), name: d.name, icon: d.icon, intervalKm: d.intervalKm, intervalMonths: d.intervalMonths, note: d.note, lastDate: old ? (old.lastDate || '') : '', lastKm: old && old.lastKm != null ? old.lastKm : null, custom: false, customInterval: false, group: d.group, notify: true, notifyKm: 1000, notifyDays: 30, powertrain: pt };
    });
    existing.forEach(function (x) { if (x.custom && !list.some(function (n) { return n.name === x.name; })) list.push(x); });
    state.car.consumables = list;
    saveState(); closeModal(); renderAll();
    showToast('전체 교체주기를 ' + D.powertrainInfo(pt).name + ' 차종 기본값(핵심 ' + D.powertrainInfo(pt).defaults.length + '종 + 등화·와이퍼 ' + D.LIGHT_DEFAULTS.length + '종)으로 복원했어요', '되돌리기', undoLast);
  }
  function openIntervalRefModal() {
    var ptw = D.powertrainInfo(state.car.powertrain);
    var mergedRef = D.powertrainDefaults(ptw.id);
    var rows = mergedRef.map(function (c) {
      var mine = state.car.consumables.filter(function (x) { return x.name === c.name; })[0];
      var isCustom = mine && ((Number(mine.intervalKm) || 0) !== c.intervalKm || (Number(mine.intervalMonths) || 0) !== c.intervalMonths);
      return '<div class="ref-row" data-ref-name="' + esc(c.name) + '">' +
        '<div class="ref-name">' + c.icon + ' ' + esc(c.name) + '</div>' +
        '<div class="ref-val">' + (c.intervalKm ? U.fmt(c.intervalKm) + 'km' : '수시') + ' / ' + (c.intervalMonths ? c.intervalMonths + '개월' : '—') + '</div>' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="ref-edit-consumable" data-name="' + esc(c.name) + '">주기 설정</button>' +
        (isCustom ? '<div class="ref-custom">내 설정: ' + (mine.intervalKm ? U.fmt(mine.intervalKm) + 'km' : '수시') + ' / ' + (mine.intervalMonths ? mine.intervalMonths + '개월' : '—') + '</div>' : '') +
        (c.note ? '<div class="ref-note">' + esc(c.note) + '</div>' : '') +
        '</div>';
    }).join('');
    openModal(
      modalHead('📋 ' + ptw.icon + ' ' + esc(ptw.name) + ' 차종별 기본 교체주기표', D.INTERVAL_SOURCE + ' · 핵심 ' + ptw.defaults.length + '종 + 등화·와이퍼 ' + D.LIGHT_DEFAULTS.length + '종 (총 ' + mergedRef.length + '종)') +
      '<div class="ic-note" style="margin-top:0"><b>기준</b> · ' + esc(D.INTERVAL_SOURCE) + ' (주행거리·경과 시간 중 먼저 오는 시점)</div>' +
      '<div class="ref-list">' + rows + '</div>' +
      '<div class="ic-note"><b>가혹 조건</b> · ' + esc(D.INTERVAL_SEVERE) + '</div>' +
      '<div class="ic-disclaimer">' + esc(D.INTERVAL_DISCLAIMER) + '</div>' +
      '<div class="modal-foot" style="flex-wrap:wrap"><button type="button" class="btn btn-soft" data-action="restore-all-consumable-defaults">↺ 전체 기본값 복원</button>' +
      '<button type="button" class="btn btn-primary" data-action="modal-close">확인</button></div>'
    );
  }

  function isTireReplaceName(name) { return /타이어\s*교체/.test(String(name || '')); }
  function rotationIntervalKm() {
    var rot = state.car.consumables.filter(function (x) { return /타이어\s*위치교환/.test(x.name); })[0];
    var v = rot ? Number(rot.intervalKm) : 0;
    return v > 0 ? v : 15000;
  }
  function ensureRotationConsumable() {
    var c = state.car.consumables.filter(function (x) { return /타이어\s*위치교환/.test(x.name); })[0];
    if (!c) {
      c = { id: U.uid(), name: '타이어 위치교환 (앞↔뒤)', icon: '🛞', intervalKm: 15000, intervalMonths: 12, note: '타이어 4개 교체 후 15,000km마다 앞↔뒤 교환', lastDate: '', lastKm: null, custom: false, group: 'tire', notify: true, notifyKm: 1000, notifyDays: 30 };
      state.car.consumables.push(c);
    }
    if (!(Number(c.intervalKm) > 0)) c.intervalKm = 15000;
    return c;
  }
  function applyTireRotationFrom(km, date) {
    var rot = ensureRotationConsumable();
    rot.lastKm = km; rot.lastDate = date;
    return rot;
  }

  function openConsDoneModal(c, opts) {
    if (!c) return;
    var register = !!(opts && opts.register);
    var odo = Number(state.car.odometer) || 0;
    var isTireRep = isTireReplaceName(c.name) && !register;
    var rotInt = rotationIntervalKm();
    var pays = payList().map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === 'credit' ? ' selected' : '') + '>' + esc(p.icon || '💳') + ' ' + esc(p.name) + '</option>'; }).join('');
    openModal(
      modalHead((register ? '📝 ' : '✅ ') + (c.icon || '🔧') + ' ' + esc(c.name) + (register ? ' 교체 이력 등록' : ' 교체 완료 체크'),
        register ? '마지막으로 교체한 km·날짜를 입력하면 다음 교체 시점을 계산해요 (둘 중 하나만 넣어도 돼요)' : '실제 교체한 주행거리·날짜로 다음 교체 km와 예상 날짜를 자동 계산해요') +
      '<input type="hidden" id="cdConsId" value="' + c.id + '">' +
      '<input type="hidden" id="cdMode" value="' + (register ? 'register' : 'done') + '">' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="cdKm" style="margin-top:0">' + (register ? '마지막 교체 km (선택)' : '실제 교체 주행거리(km)') + '</label><input class="input" id="cdKm" type="text" inputmode="numeric" placeholder="' + (register ? '예: 150000 · 모르면 비워두세요' : '예: 350000') + '" value="' + (register ? '' : (odo || '')) + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="cdDate" style="margin-top:0">' + (register ? '마지막 교체 날짜 (선택)' : '교체 날짜') + '</label><input class="input" id="cdDate" type="date" value="' + (register ? '' : todayStr()) + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="cdCost" style="margin-top:0">비용(원, 선택)</label><input class="input" id="cdCost" type="text" inputmode="numeric" placeholder="예: 480000"></div>' +
      '<div class="form-row"><label class="mini-label" for="cdPay" style="margin-top:0">결제수단 (현금/카드/계좌)</label><select class="input" id="cdPay">' + pays + '</select></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="cdShop" style="margin-top:0">정비소명 (선택)</label><input class="input" id="cdShop" type="text" placeholder="예: 타이어프로" maxlength="40"></div>' +
      '<div class="form-row"><label class="mini-label" for="cdMemo" style="margin-top:0">포함 내역 · 메모 (선택)</label><input class="input" id="cdMemo" type="text" placeholder="예: 얼라인먼트·장착비 포함" maxlength="60"></div></div>' +
      (isTireRep ? '<label class="sms-check cd-rot" style="display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.5;background:var(--amber-bg);border-radius:12px;padding:9px 10px;margin-top:2px"><input type="checkbox" id="cdRotation" checked style="width:18px;height:18px;margin-top:2px;accent-color:var(--primary)"><span><b>' + U.fmt(rotInt) + 'km 후 타이어 위치교환 알림 함께 등록</b><br><small id="cdRotationNext" style="color:var(--amber)"></small></span></label>' : '') +
      '<label class="sms-check" style="display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.5;margin-top:4px"><input type="checkbox" id="cdTx" checked style="width:18px;height:18px;margin-top:2px;accent-color:var(--primary)"><span>비용을 입력하면 <b>가계부 교통/차량 지출</b>과 정비 기록에도 자동으로 남길게요</span></label>' +
      '<div class="sheet-preview" id="cdPreview"></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="modal-close">취소</button>' +
      '<button type="button" class="btn btn-primary" data-action="save-cons-done">' + (register ? '교체 이력 저장' : '교체 완료 저장') + '</button></div>'
    );
    updateConsDonePreview();
  }
  function updateConsDonePreview() {
    var el = document.getElementById('cdPreview');
    if (!el) return;
    var id = document.getElementById('cdConsId').value;
    var c = state.car.consumables.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    var modeEl = document.getElementById('cdMode');
    var register = modeEl && modeEl.value === 'register';
    var kmRaw = document.getElementById('cdKm').value.trim();
    var km = kmRaw === '' ? null : Math.round(U.num(kmRaw));
    var date = document.getElementById('cdDate').value || '';
    if (register) {
      if (km === null && !date) {
        el.innerHTML = '<span class="muted">마지막 교체 km 또는 날짜를 입력하면 다음 주기를 계산해 드려요. (교체한 적이 없다면 그대로 두셔도 돼요)</span>';
        return;
      }
      var tempR = { id: c.id, name: c.name, icon: c.icon, intervalKm: c.intervalKm, intervalMonths: c.intervalMonths, lastKm: km, lastDate: date, note: c.note };
      var stR = consumableStats(tempR);
      var partsR = [];
      if (km !== null && Number(c.intervalKm) > 0) partsR.push('주기 <b>' + U.fmt(c.intervalKm) + 'km / ' + c.intervalMonths + '개월</b> 기준 → 다음 교체 <b>' + U.fmt(km + Number(c.intervalKm)) + 'km</b>');
      else if (km !== null) partsR.push('수시 교체 항목 · 다음 교체 <b>수시</b>');
      if (stR.nextDueDate) partsR.push('예상 <b>' + esc(stR.nextDueDate) + '</b>' + (stR.dateByTime && stR.dateByKm ? (stR.nextDueDate === stR.dateByTime ? ' (기간 기준)' : ' (주행거리 기준)') : stR.dateByTime ? ' (기간 기준)' : ' (주행거리 기준)'));
      el.innerHTML = partsR.length ? partsR.join(' · ') : '교체 이력을 저장해요';
      return;
    }
    var kmD = km === null ? 0 : km;
    var dateD = date || todayStr();
    var nextKm = kmD + (Number(c.intervalKm) || 0);
    var temp = { id: c.id, name: c.name, icon: c.icon, intervalKm: c.intervalKm, intervalMonths: c.intervalMonths, lastKm: kmD, lastDate: dateD, note: c.note };
    var st = consumableStats(temp);
    var html = (Number(c.intervalKm) > 0
      ? '주기 <b>' + U.fmt(c.intervalKm) + 'km / ' + c.intervalMonths + '개월</b> 기준 → 다음 교체 <b>' + U.fmt(nextKm) + 'km</b>'
      : '수시 교체 항목 · 다음 교체 <b>수시</b>') +
      (st.nextDueDate ? ' · 예상 <b>' + esc(st.nextDueDate) + '</b>' + (st.dateByTime && st.dateByKm ? (st.nextDueDate === st.dateByTime ? ' (기간 기준)' : ' (주행거리 기준)') : '') : '');
    if (isTireReplaceName(c.name)) {
      var rotInt = rotationIntervalKm();
      var rotNext = kmD + rotInt;
      html += '<br>다음 교체 예정: <b>' + U.fmt(rotNext) + 'km</b> (+' + U.fmt(rotInt) + 'km · 타이어 위치교환)' +
        (Number(c.intervalKm) > 0 ? ' · 타이어 교체 다음 ' + U.fmt(nextKm) + 'km' : '');
      var rotNote = document.getElementById('cdRotationNext');
      if (rotNote) rotNote.textContent = '다음 위치교환: ' + U.fmt(rotNext) + 'km (' + U.fmt(kmD) + ' + ' + U.fmt(rotInt) + 'km)';
    }
    el.innerHTML = html;
  }
  function saveConsDone() {
    var id = document.getElementById('cdConsId').value;
    var c = state.car.consumables.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    var modeEl = document.getElementById('cdMode');
    var register = modeEl && modeEl.value === 'register';
    var kmRaw = document.getElementById('cdKm').value.trim();
    var km = kmRaw === '' ? null : Math.round(U.num(kmRaw));
    var dateRaw = document.getElementById('cdDate').value;
    var cost = Math.round(U.num(document.getElementById('cdCost').value));
    var shop = (document.getElementById('cdShop') || {}).value ? document.getElementById('cdShop').value.trim() : '';
    var memo = document.getElementById('cdMemo').value.trim();
    var payment = document.getElementById('cdPay').value;
    var alsoTx = document.getElementById('cdTx') && document.getElementById('cdTx').checked;
    var rotEl = document.getElementById('cdRotation');
    var alsoRot = rotEl && rotEl.checked;
    if (register) {
      if (km === null && !dateRaw) { showToast('마지막 교체 km 또는 날짜 중 하나는 입력해 주세요'); return; }
      if (km !== null && !(km > 0)) { showToast('마지막 교체 km를 확인해 주세요'); return; }
    } else if (!(km > 0)) {
      showToast('실제 교체 주행거리를 입력해 주세요'); return;
    }
    var date = dateRaw || (register ? '' : todayStr());
    snapshot();
    c.lastKm = km;
    c.lastDate = date;
    if (km !== null && km > (Number(state.car.odometer) || 0)) state.car.odometer = km;
    var addedTx = false;
    var svcId = 'svc-' + U.uid();
    var txId = null;
    var txDate = date || todayStr();
    if (cost > 0 && alsoTx) {
      txId = U.uid();
      state.transactions.push({
        id: txId, type: 'expense', date: txDate, time: nowHM(), amount: cost, category: '교통/차량', payment: payment,
        memo: c.name + ' 교체' + (shop ? ' · ' + shop : '') + (memo ? ' · ' + memo : ''), source: 'car', carKind: 'maintenance', refId: svcId
      });
      addedTx = true;
    }
    /* 비용 유무와 상관없이 교체 이력(타임라인)은 항상 저장 */
    state.car.services.push({ id: svcId, kind: 'maintenance', item: c.name + ' 교체', date: txDate, odometer: km || 0, amount: cost || 0, payment: payment, shop: shop, memo: memo, txId: txId, consumableId: c.id });
    var rotNext = null;
    if (!register && isTireReplaceName(c.name) && alsoRot && km !== null) {
      var rot = applyTireRotationFrom(km, date || todayStr());
      rotNext = km + (Number(rot.intervalKm) || 15000);
    }
    saveState(); closeModal();
    ui.selectedDate = txDate; ui.month = U.periodKeyOf(txDate, paydayVal());
    renderAll();
    var st = consumableStats(c);
    var msg = register
      ? c.name + ' 교체 이력 등록 · ' + (st.nextDueKm !== null ? '다음 ' + U.fmt(st.nextDueKm) + 'km' : (st.nextDueDate ? '다음 ' + st.nextDueDate : '이력 저장 완료')) + (addedTx ? ' · 가계부 지출 기록' : '')
      : c.name + ' 교체 완료 · 다음 ' + (st.nextDueKm !== null ? U.fmt(st.nextDueKm) + 'km' : '주기 없음') +
        (rotNext !== null ? ' · 위치교환 다음 ' + U.fmt(rotNext) + 'km' : '') + (addedTx ? ' · 가계부 지출 기록' : '');
    showToast(msg, '되돌리기', undoLast, 4500);
  }

  /* ---------- 정비·교체 알림 팝업 ---------- */
  function openCarAlertModal() {
    var due = carDueItems();
    var ptw = D.powertrainInfo(state.car.powertrain);
    var html = modalHead('🔧 정비 · 교체 알림', '오늘 ' + U.dateKo(todayStr()) + ' 기준 · ' + ptw.icon + ' ' + esc(ptw.name) + ' 차량 소모품');
    if (!due.length) {
      html += '<div class="empty"><span class="em-ico">✅</span>지금은 교체가 필요하거나 임박한 소모품이 없어요.</div>';
    } else {
      html += '<p class="hint" style="margin-top:0">교체가 필요하거나 임박한 소모품이 <b>' + due.length + '건</b> 있어요. 실제 교체한 km와 날짜를 넣으면 다음 교체 시점이 자동으로 다시 계산돼요.</p><div class="alert-list">';
      due.forEach(function (x) {
        var c = x.c, s = x.s;
        var badge = s.status === 'over' ? '<span class="badge due">교체 필요</span>' : '<span class="badge warn">임박</span>';
        var leftTxt = (s.kmLeft !== null ? (s.kmLeft <= 0 ? U.fmt(-s.kmLeft) + 'km 초과' : '남은 ' + U.fmt(s.kmLeft) + 'km') : '')
          + (s.daysLeft !== null ? (s.daysLeft <= 0 ? ' · ' + (-s.daysLeft) + '일 지남' : ' · D-' + s.daysLeft) : '');
        html += '<div class="alert-row car-due-row" data-alert-kind="car" data-alert-id="' + c.id + '">' +
          '<div class="alert-ico">' + (c.icon || '🔧') + '</div><div class="alert-main">' +
          '<div class="alert-name">' + esc(c.name) + ' ' + badge + '</div>' +
          '<div class="alert-sub">' + (s.nextDueKm !== null ? '다음 교체 ' + U.fmt(s.nextDueKm) + 'km · ' : '') + esc(leftTxt) + (s.nextDueDate ? ' · 예상 ' + esc(s.nextDueDate) : '') + '</div>' +
          '<div class="alert-acts"><button type="button" class="btn btn-primary btn-xs" data-action="car-alert-cons-done" data-id="' + c.id + '">✅ 교체 완료 체크</button>' +
          '<button type="button" class="btn btn-soft btn-xs" data-action="open-shop-finder" data-part="' + esc(partKeywordFor(c.name)) + '">정비소 찾기</button></div>' +
          '</div></div>';
      });
      html += '</div>';
    }
    html += '<div class="ic-disclaimer">앱을 열 때 교체 필요·임박 항목을 이 팝업으로 알려드려요. 앱이 꺼져 있을 때도 오는 OS 푸시 알림은 추후 Capacitor LocalNotifications 기능으로 추가할 수 있어요.</div>';
    html += '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="car-alert-snooze">오늘 하루 보지 않기</button>' +
      '<button type="button" class="btn btn-soft" data-action="modal-close">나중에</button></div>';
    carAlertOpen = true;
    openModal(html, { kind: 'car-alert' });
  }
  function maybeShowCarAlerts(source) {
    try {
      if (!state.car.model && !state.car.plate && !Number(state.car.odometer)) return false;
      var today = todayStr();
      if (state.car.notifSnoozeDate === today) return false;
      if (sessionStorage.getItem('moneyapp.carAlertShown') === today) return false;
      var due = carDueItems();
      if (!due.length) return false;
      openCarAlertModal();
      sessionStorage.setItem('moneyapp.carAlertShown', today);
      return true;
    } catch (e) { return false; }
  }

  /* ---------- 내 위치 정비소 · 최저가 찾기 ---------- */
  function shopRegionDefault() {
    return (state.car.lastShopRegion || '').trim() || '부산 금정구';
  }
  function shopEffectivePart() {
    if (shopState.part === '직접 검색') return (shopState.custom || '').trim() || '자동차 정비';
    var base = shopState.part;
    if ((shopState.part === '공임비 비교') && (shopState.custom || '').trim()) base = shopState.part + ' ' + shopState.custom.trim();
    return base;
  }
  function shopQuery() {
    var region = (shopState.region || '').trim() || shopRegionDefault();
    var part = shopEffectivePart();
    if (shopState.part === '공임비 비교' && !(shopState.custom || '').trim()) part = '정비';
    return (region + ' ' + part).trim();
  }
  function shopLinksHTML() {
    var q = shopQuery();
    var enc = encodeURIComponent(q);
    var part = shopEffectivePart();
    var region = (shopState.region || '').trim() || shopRegionDefault();
    var links = [
      { id: 'naver-map', icon: '🗺️', name: '네이버 지도', desc: '리뷰·평점순으로 정비소 확인', url: 'https://map.naver.com/p/search/' + enc },
      { id: 'kakao-map', icon: '📍', name: '카카오맵', desc: '가까운 순 · 후기 확인', url: 'https://map.kakao.com/?q=' + enc },
      { id: 'gongim', icon: '🔧', name: '공임나라', desc: '차종별 표준 공임표 확인', url: 'https://www.gongim.com/standard-domestic' },
      { id: 'tirepick', icon: '🛞', name: '타이어픽', desc: '타이어 최저가 · 장착점 비교', url: 'https://www.tire-pick.com/' },
      { id: 'carsuri', icon: '🧰', name: '카수리', desc: '출장 엔진오일 · 배터리 · 타이어 견적', url: 'https://www.carsuri.co.kr/' },
      { id: 'naver-search', icon: '🔎', name: '네이버 검색', desc: '「' + region + ' ' + part + ' 최저가」 검색', url: 'https://search.naver.com/search.naver?query=' + encodeURIComponent(region + ' ' + part + ' 최저가') }
    ];
    return links.map(function (l) {
      return '<a class="shop-link" id="shopLink-' + l.id + '" href="' + l.url + '" target="_blank" rel="noopener noreferrer" data-shop-link="' + l.id + '">' +
        '<span class="shop-ico">' + l.icon + '</span><span class="shop-txt"><b>' + l.name + '</b><small>' + esc(l.desc) + '</small></span><span class="shop-open">열기 ↗</span></a>';
    }).join('');
  }
  function renderShopFinderBody() {
    var wrap = document.getElementById('shopBody');
    if (!wrap) return;
    var parts = D.SHOP_PARTS.map(function (p) {
      return '<button type="button" class="chip-toggle' + (shopState.part === p ? ' on' : '') + '" data-action="shop-part" data-part="' + esc(p) + '">' + esc(p) + '</button>';
    }).join('');
    var region = shopState.region || shopRegionDefault();
    wrap.innerHTML =
      '<div class="mini-label" style="margin-top:0">부품 · 검색 항목</div>' +
      '<div class="chip-row" id="shopParts">' + parts + '</div>' +
      '<div class="form-row" style="margin-top:8px"><label class="mini-label" for="shopCustom" style="margin-top:0">직접 검색어 (선택)</label><input class="input" id="shopCustom" type="text" placeholder="예: 점화플러그, 배터리 60L, 판금도색" maxlength="40" value="' + esc(shopState.custom || '') + '"></div>' +
      '<div class="mini-label">내 위치 · 지역</div>' +
      '<div class="shop-loc-row"><input class="input" id="shopRegion" type="text" placeholder="예: 부산 금정구, 동래구, 서면" value="' + esc(region) + '" aria-label="지역 입력">' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="shop-gps">📍 내 위치</button></div>' +
      '<p class="hint" id="shopGpsNote">' + (shopState.gpsNote ? esc(shopState.gpsNote) : 'GPS 버튼을 누르면 현재 위치를 불러와 가장 가까운 정비소를 찾아요.') + '</p>' +
      '<div class="shop-gps-actions' + (shopState.gpsErr ? '' : ' hidden') + '" id="shopGpsActions">' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="shop-retry-gps">🔄 다시 시도</button>' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="shop-focus-region">✏️ 지역 직접 입력</button>' +
      '</div>' +
      '<div class="mini-label">바로 확인하기 <small>지역 · 항목이 바뀌면 링크도 자동으로 바뀌어요</small></div>' +
      '<div class="shop-links" id="shopLinks">' + shopLinksHTML() + '</div>' +
      '<div class="ic-disclaimer">실시간 최저가와 평점은 지도/비교 사이트에서 내 위치 기준으로 바로 확인하실 수 있어요.</div>';
  }
  function openShopFinder(part) {
    var preset = part || '엔진오일';
    var custom = '';
    if (D.SHOP_PARTS.indexOf(preset) < 0) { custom = preset; preset = '직접 검색'; }
    shopState = { part: preset, region: shopRegionDefault(), custom: custom, gpsNote: '', gpsErr: false, lat: null, lng: null };
    openModal(
      modalHead('📍 내 위치 정비소 · 최저가 찾기', '부품을 고르고 지역이나 GPS 위치를 기준으로 지도·공임·최저가를 바로 확인하세요') +
      '<div id="shopBody"></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-primary" data-action="modal-close">닫기</button></div>'
    );
    renderShopFinderBody();
  }
  function shopRefreshLinks() {
    var el = document.getElementById('shopLinks');
    if (el) el.innerHTML = shopLinksHTML();
  }
  function setShopGpsNote(msg, isError) {
    shopState.gpsNote = msg;
    shopState.gpsErr = !!isError;
    var n = document.getElementById('shopGpsNote');
    if (n) n.textContent = msg;
    var act = document.getElementById('shopGpsActions');
    if (act) act.classList.toggle('hidden', !isError);
  }
  function shopUseGps() {
    if (!navigator.geolocation) {
      setShopGpsNote('이 브라우저에서는 GPS 위치를 사용할 수 없어요. 아래 지역을 직접 입력해 주세요.', true);
      return;
    }
    setShopGpsNote('현재 위치를 불러오는 중… (위치 권한 허용 창이 뜨면 「허용」을 눌러 주세요)', false);
    navigator.geolocation.getCurrentPosition(function (pos) {
      var lat = pos.coords.latitude, lng = pos.coords.longitude;
      shopState.lat = lat; shopState.lng = lng;
      var coord = lat.toFixed(4) + ', ' + lng.toFixed(4);
      function applyRegion(r) {
        shopState.region = r;
        var inp = document.getElementById('shopRegion');
        if (inp) inp.value = r;
        setShopGpsNote('GPS 현재 위치: ' + r + ' (' + coord + ')', false);
        shopRefreshLinks();
      }
      var done = false;
      try {
        var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 4000);
        fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=ko&lat=' + lat + '&lon=' + lng, { signal: ctrl ? ctrl.signal : undefined, headers: { 'Accept': 'application/json' } })
          .then(function (res) { return res.ok ? res.json() : null; })
          .then(function (data) {
            clearTimeout(timer);
            if (done) return;
            done = true;
            var a = data && data.address ? data.address : null;
            if (a) {
              var city = a.city || a.province || a.state || a.region || '';
              if (city === 'Busan' || /Busan/i.test(city)) city = '부산광역시';
              var district = a.borough || a.city_district || a.county || a.district || a.suburb || a.village || '';
              var region = (city + ' ' + district).trim();
              if (region) { applyRegion(region); return; }
            }
            applyRegion(coord);
          })
          .catch(function () { clearTimeout(timer); if (!done) { done = true; applyRegion(coord); } });
      } catch (e) { applyRegion(coord); }
    }, function (err) {
      var code = err && err.code;
      var msg = code === 1
        ? '위치 권한이 거부됐어요. 앱 설정 → 권한 → 위치에서 허용해 주세요. 아래에 지역을 직접 입력해도 돼요.'
        : code === 3
          ? '위치 확인 시간이 초과됐어요. 「다시 시도」를 누르거나 아래 지역을 직접 입력해 주세요.'
          : code === 2
            ? '지금은 위치 정보를 가져올 수 없어요. 잠시 후 「다시 시도」를 누르거나 아래 지역을 직접 입력해 주세요.'
            : '위치를 불러오지 못했어요. 「다시 시도」를 누르거나 아래 지역을 직접 입력해 주세요.';
      setShopGpsNote(msg, true);
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  }

  /* ---------- 항목별 교체 이력 타임라인 ---------- */
  function histRowHTML(sv) {
    var kmTxt = Number(sv.odometer) > 0 ? U.fmt(sv.odometer) + 'km' : 'km 미입력';
    var amtTxt = Number(sv.amount) > 0 ? U.won(sv.amount) : '무료/비용 없음';
    return '<div class="hist-item">' +
      '<div class="hist-dot"></div><div class="hist-main">' +
      '<div class="hist-date">📅 ' + esc(sv.date || '날짜 미입력') + ' <b>' + esc(sv.item || '') + '</b></div>' +
      '<div class="hist-meta"><span>주행거리 <b>' + kmTxt + '</b></span><span>비용 <b>' + amtTxt + '</b></span></div>' +
      ((sv.shop || sv.memo) ? '<div class="hist-memo">' + (sv.shop ? '🏪 ' + esc(sv.shop) + ' ' : '') + (sv.memo ? '📝 ' + esc(sv.memo) : '') + '</div>' : '') +
      '</div></div>';
  }
  function openConsHistoryModal(c) {
    if (!c) return;
    var hist = consHistoryFor(c);
    var st = consumableStats(c);
    var ptw = D.powertrainInfo(state.car.powertrain);
    var sub = ptw.icon + ' ' + ptw.name + ' · ' + consGroupName(consGroupOf(c)) + ' · 이력 ' + hist.length + '건';
    var html = modalHead('📜 ' + (c.icon || '🔧') + ' ' + esc(c.name) + ' 교체 이력', sub);
    html += '<div class="hist-summary">' +
      '<div><span>마지막 교체</span><b>' + (c.lastKm !== null && c.lastKm !== '' && c.lastKm !== undefined ? U.fmt(c.lastKm) + 'km' : '—') + ' · ' + esc(c.lastDate || '날짜 미입력') + '</b></div>' +
      '<div><span>다음 교체</span><b>' + (st.nextDueKm !== null ? U.fmt(st.nextDueKm) + 'km' : (st.hasHistory ? '수시 교체' : '미등록 (교체 이력 없음)')) + (st.nextDueDate ? ' · ' + esc(st.nextDueDate) : '') + '</b></div>' +
      '<div><span>주기 · 알림</span><b>' + ((c.intervalKm ? U.fmt(c.intervalKm) + 'km' : '') + (c.intervalKm && c.intervalMonths ? ' / ' : '') + (c.intervalMonths ? c.intervalMonths + '개월' : '') || '주기 미설정') + ' · ' + (c.notify === false ? '🔕 알림 꺼짐' : '🔔 알림 켜짐') + '</b></div>' +
      '</div>';
    if (!hist.length) {
      if (c.lastDate || (c.lastKm !== null && c.lastKm !== undefined && c.lastKm !== '')) {
        html += '<div class="mini-label">기준 기록</div><div class="hist-list" id="consHistList">' + histRowHTML({ date: c.lastDate || '', odometer: c.lastKm || 0, amount: 0, memo: c.note || '체크리스트 기준 기록', item: c.name }) + '</div>';
        html += '<p class="hint">아직 「교체 완료 체크」로 저장된 상세 이력이 없어요. 지금부터 교체할 때마다 날짜 · km · 비용 · 정비소 메모가 여기에 차곡차곡 쌓여요.</p>';
      } else {
        html += emptyState('📜', '아직 교체 이력이 없어요.<br>「교체 완료 체크」로 실제 교체한 날짜·km·비용을 기록하면<br>몇 년 뒤에도 여기서 바로 확인할 수 있어요.', '');
      }
    } else {
      html += '<div class="mini-label">교체 이력 타임라인 <small>최신순</small></div><div class="hist-list" id="consHistList">' + hist.map(function (sv) { return histRowHTML(sv); }).join('') + '</div>';
    }
    html += '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="modal-close">닫기</button>' +
      '<button type="button" class="btn btn-soft" data-action="edit-consumable" data-id="' + c.id + '">주기 설정</button>' +
      '<button type="button" class="btn btn-primary" data-action="cons-done" data-id="' + c.id + '">✅ 교체 완료 체크</button></div>';
    openModal(html);
  }

  /* ---------- 전체 정비·교체 타임라인 (검색·분류 필터) ---------- */
  function timelineRecords() {
    var consById = {};
    state.car.consumables.forEach(function (c) { consById[c.id] = c; });
    var recs = (state.car.services || []).map(function (s) {
      var c = s.consumableId ? consById[s.consumableId] : null;
      var group = c ? consGroupOf(c) : 'etc';
      if (!c && s.kind === 'maintenance') {
        var match = state.car.consumables.filter(function (x) { return s.item && s.item.indexOf(x.name) >= 0; })[0];
        if (match) { c = match; group = consGroupOf(match); }
      }
      return { s: s, c: c, group: group, groupName: group === 'etc' ? '기타 정비' : consGroupName(group) };
    });
    recs.sort(function (a, b) { return a.s.date === b.s.date ? 0 : (a.s.date < b.s.date ? 1 : -1); });
    return recs;
  }
  function renderTimelineList() {
    var box = document.getElementById('tlList');
    if (!box) return;
    var q = String(tlState.search || '').trim().toLowerCase();
    var recs = timelineRecords().filter(function (r) {
      if (tlState.group !== 'all' && r.group !== tlState.group) return false;
      if (q) {
        var hay = [r.s.item || '', r.s.memo || '', r.s.shop || '', r.groupName, r.c ? r.c.name : ''].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var cnt = document.getElementById('tlCount');
    if (cnt) cnt.textContent = recs.length + '건';
    if (!recs.length) {
      box.innerHTML = emptyState('🔍', q ? '「' + esc(tlState.search) + '」에 맞는 정비·교체 기록이 없어요.' : '아직 저장된 정비·교체 기록이 없어요.', '');
      return;
    }
    box.innerHTML = recs.map(function (r) {
      var s = r.s;
      return '<div class="hist-item tl-item" data-tl-group="' + r.group + '">' +
        '<div class="hist-dot"></div><div class="hist-main">' +
        '<div class="hist-date">📅 ' + esc(s.date || '날짜 미입력') + ' <b>' + esc(s.item || r.groupName) + '</b> <span class="badge">' + esc(r.groupName) + '</span></div>' +
        '<div class="hist-meta"><span>주행거리 <b>' + (Number(s.odometer) > 0 ? U.fmt(s.odometer) + 'km' : 'km 미입력') + '</b></span><span>비용 <b>' + (Number(s.amount) > 0 ? U.won(s.amount) : '무료/비용 없음') + '</b></span></div>' +
        ((s.shop || s.memo) ? '<div class="hist-memo">' + (s.shop ? '🏪 ' + esc(s.shop) + ' ' : '') + (s.memo ? '📝 ' + esc(s.memo) : '') + '</div>' : '') +
        '</div></div>';
    }).join('');
  }
  function openServiceTimelineModal() {
    tlState = { search: '', group: 'all' };
    var groups = [{ id: 'all', name: '전체' }].concat(D.CONS_GROUPS, [{ id: 'etc', name: '기타 정비' }]);
    openModal(
      modalHead('📜 전체 정비 · 교체 타임라인', '내가 언제 엔진오일·연료필터·전조등을 교체했는지 한눈에 검색해요') +
      '<div class="search-wrap"><input id="tlSearch" class="input search-input" type="search" placeholder="🔍 항목·카테고리 검색 (예: 전조등, 연료필터)" aria-label="정비 이력 검색" autocomplete="off"></div>' +
      '<div class="filter-row" id="tlGroups">' + groups.map(function (g) {
        return '<button type="button" class="chip-toggle' + (g.id === 'all' ? ' on' : '') + '" data-action="tl-group" data-group="' + g.id + '">' + esc(g.name) + '</button>';
      }).join('') + '</div>' +
      '<div class="mini-label" style="margin-top:8px">기록 <span class="card-sub" id="tlCount"></span></div>' +
      '<div id="tlList"></div>' +
      '<p class="hint">교체 완료 체크 · 정비 기록에 저장된 모든 내역이 날짜순으로 모여요. 체크리스트 항목을 누르면 항목별 이력만 따로 볼 수도 있어요.</p>' +
      '<div class="modal-foot"><button type="button" class="btn btn-primary" data-action="modal-close">닫기</button></div>'
    );
    renderTimelineList();
  }

  /* ---------- 현재 주행거리 기준 「앞으로 교체해야 할 부품」 로드맵 ---------- */
  function renderCarRoadmap() {
    var el = document.getElementById('carRoadmap');
    if (!el) return;
    var odo = Number(state.car.odometer) || 0;
    var all = state.car.consumables.map(function (c) { return { c: c, s: consumableStats(c) }; });
    var items = all
      .filter(function (x) { return x.s.hasHistory && (x.s.nextDueKm !== null || x.s.nextDueDate !== null); })
      .sort(function (a, b) {
        var ka = a.s.kmLeft === null ? 1e12 : a.s.kmLeft, kb = b.s.kmLeft === null ? 1e12 : b.s.kmLeft;
        if (ka !== kb) return ka - kb;
        return String(a.s.nextDueDate || '').localeCompare(String(b.s.nextDueDate || ''));
      });
    /* 교체 이력이 없는(미등록) 항목 — 주기가 있는 부품만 「기록이 필요한 부품」에 모아 둠. 다음 주기를 임의로 계산하지 않음 */
    var pending = all
      .filter(function (x) { return !x.s.hasHistory && (Number(x.c.intervalKm) > 0 || Number(x.c.intervalMonths) > 0); })
      .sort(function (a, b) { return (Number(b.c.intervalKm) || 0) - (Number(a.c.intervalKm) || 0); });
    var html = '<div class="card roadmap-card"><div class="card-head"><div class="card-title">🧭 앞으로 교체해야 할 부품 <span class="badge blue">현재 ' + U.fmt(odo) + 'km</span></div>' +
      '<button type="button" class="btn btn-soft btn-xs" data-action="edit-car">현재 km 변경</button></div>';
    if (!(odo > 0)) {
      html += emptyState('🧭', '현재 주행거리를 입력하면 남은 km 순으로<br>앞으로 교체해야 할 부품 로드맵을 보여드려요.',
        '<button type="button" class="btn btn-primary btn-sm" data-action="edit-car">현재 주행거리 입력</button>');
      el.innerHTML = html + '</div>';
      return;
    }
    if (items.length) {
      html += '<p class="hint" style="margin-top:0">남은 km 순으로 정렬했어요 · <b>교체 필요(초과) → 임박 → 예정</b> 순서로 보여드려요. 「교체 이력 등록」으로 실제 마지막 교체 km·날짜를 넣으면 여기에 나타나요.</p>' +
        '<div class="roadmap-list">';
      items.forEach(function (x) {
        var c = x.c, s = x.s;
        var badge = s.status === 'over' ? '<span class="badge due">교체 필요</span>' : s.status === 'soon' ? '<span class="badge warn">임박</span>' : '<span class="badge">예정</span>';
        var leftTxt = s.kmLeft !== null ? (s.kmLeft <= 0 ? U.fmt(-s.kmLeft) + 'km 초과' : '남은 ' + U.fmt(s.kmLeft) + 'km') : (s.daysLeft !== null ? (s.daysLeft <= 0 ? (-s.daysLeft) + '일 지남' : '남은 ' + s.daysLeft + '일') : '');
        var leftCls = (s.kmLeft !== null && s.kmLeft <= 0) || (s.daysLeft !== null && s.daysLeft <= 0) ? 'urgent' : (s.kmLeft !== null && s.kmLeft <= (s.notifyKm != null ? s.notifyKm : 1000)) || (s.daysLeft !== null && s.daysLeft <= (s.notifyDays != null ? s.notifyDays : 30)) || (s.pct !== null && s.pct <= 15) ? 'soon' : '';
        html += '<div class="roadmap-row' + (s.status === 'over' ? ' crit' : s.status === 'soon' ? ' warn' : '') + '" data-cons-id="' + c.id + '" data-status="' + s.status + '" data-remaining-km="' + (s.kmLeft === null ? '' : s.kmLeft) + '">' +
          '<div class="rm-ico">' + (c.icon || '🔧') + '</div>' +
          '<div class="rm-main"><div class="rm-name">' + esc(c.name) + ' ' + badge + '</div>' +
          '<div class="rm-sub">' + (s.nextDueKm !== null ? '예상 교체 <b>' + U.fmt(s.nextDueKm) + 'km</b> · ' : '') + '<span class="' + leftCls + '">' + leftTxt + '</span>' + (s.nextDueDate ? ' · ' + esc(s.nextDueDate) : '') + '</div></div>' +
          '<button type="button" class="btn btn-soft btn-xs" data-action="cons-done" data-id="' + c.id + '">교체 완료 체크</button>' +
          '</div>';
      });
      html += '</div>';
    } else {
      html += '<div class="card" style="padding:12px 12px;background:var(--card2);box-shadow:none"><div class="empty" style="padding:4px"><span class="em-ico">🧾</span>아직 교체 이력이 등록된 부품이 없어요.<br>아래 「기록이 필요한 부품」에서 마지막 교체 km·날짜를 등록하면<br>남은 km 순으로 다음 교체 시점을 보여드려요.</div></div>';
    }
    if (pending.length) {
      html += '<details class="roadmap-pending" id="roadmapPending" open>' +
        '<summary>기록이 필요한 부품 <span class="badge">미등록 ' + pending.length + '개</span></summary>' +
        '<p class="hint" style="margin:6px 2px 8px">아직 교체 이력이 없어 다음 주기를 계산하지 않았어요. 실제 마지막 교체 km·날짜를 등록하면 다음 교체 km·예상일을 알려드려요.</p>' +
        '<div class="roadmap-list pending-list">';
      pending.forEach(function (x) {
        var c = x.c;
        var cyc = cycleTextForConsumable(c);
        html += '<div class="roadmap-row pending" data-cons-id="' + c.id + '" data-status="unregistered">' +
          '<div class="rm-ico">' + (c.icon || '🔧') + '</div>' +
          '<div class="rm-main"><div class="rm-name">' + esc(c.name) + ' <span class="badge">미등록</span></div>' +
          '<div class="rm-sub rm-nohist">교체 이력 없음 · 마지막 교체 km/날짜를 입력하면 다음 주기를 알려드려요' + (cyc ? ' <span class="rm-cycle">(주기 ' + cyc + ')</span>' : '') + '</div></div>' +
          '<button type="button" class="btn btn-soft btn-xs" data-action="cons-register" data-id="' + c.id + '">교체 이력 등록</button>' +
          '</div>';
      });
      html += '</div></details>';
    }
    html += '</div>';
    el.innerHTML = html;
  }

  /* ---------- 한 줄 간편 입력 (말로 쓰듯 한 줄로 기록) ---------- */
  function parseCarQuickInput(raw) {
    var text = String(raw || '').trim();
    var today = todayStr();
    var work = ' ' + text + ' ';
    var date = today;
    if (text.indexOf('그제') >= 0) { date = U.addDays(today, -2); work = work.replace(/그제/g, ' '); }
    else if (text.indexOf('어제') >= 0) { date = U.addDays(today, -1); work = work.replace(/어제/g, ' '); }
    else if (text.indexOf('오늘') >= 0) { work = work.replace(/오늘/g, ' '); }
    var dm = work.match(/(?:^|\s)(\d{1,2})\s*[\/.]\s*(\d{1,2})(?=\s|$)/) || work.match(/(?:^|\s)(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
    if (dm) {
      var mo = +dm[1], da = +dm[2];
      if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
        var y = Number(today.slice(0, 4));
        var cand = y + '-' + U.pad(mo) + '-' + U.pad(da);
        if (cand > today) cand = (y - 1) + '-' + U.pad(mo) + '-' + U.pad(da);
        date = cand;
        work = work.replace(dm[0], ' ');
      }
    }
    /* 주행거리 (예: 35만km, 350,000km, 17만) — 금액의 '만원'은 제외 */
    var km = null;
    var kmM = work.match(/(\d[\d,]*(?:\.\d+)?)\s*만\s*(?:km|키로|킬로)/i);
    if (!kmM) kmM = work.match(/(\d[\d,]*(?:\.\d+)?)\s*만(?!\s*원)/);
    if (kmM) { km = Math.round(Number(kmM[1].replace(/,/g, '')) * 10000); work = work.replace(kmM[0], ' '); }
    else {
      var kmM2 = work.match(/(\d[\d,]*(?:\.\d+)?)\s*(?:km|키로|킬로)/i);
      if (kmM2) { km = Math.round(Number(kmM2[1].replace(/,/g, ''))); work = work.replace(kmM2[0], ' '); }
    }
    /* 금액 (예: 48만원, 8만5천원, 480,000원, 5천원) */
    var amount = null;
    var amM = work.match(/(\d+)\s*만\s*(\d+)\s*천?\s*원?/);
    if (amM) { amount = (+amM[1]) * 10000 + (+amM[2]) * 1000; work = work.replace(amM[0], ' '); }
    if (amount === null) {
      var amM2 = work.match(/(\d+(?:\.\d+)?)\s*만\s*원?/);
      if (amM2) { amount = Math.round(Number(amM2[1]) * 10000); work = work.replace(amM2[0], ' '); }
    }
    if (amount === null) {
      var amM3 = work.match(/(\d+)\s*천\s*원?/);
      if (amM3) { amount = (+amM3[1]) * 1000; work = work.replace(amM3[0], ' '); }
    }
    if (amount === null) {
      var amM4 = work.match(/(\d[\d,]{2,})\s*원/);
      if (amM4) { amount = Math.round(Number(amM4[1].replace(/,/g, ''))); work = work.replace(amM4[0], ' '); }
    }
    if (amount === null) {
      var amM5 = work.match(/(?:^|\s)(\d[\d,]{3,})(?=\s|$)/);
      if (amM5 && Number(amM5[1].replace(/,/g, '')) >= 1000) { amount = Math.round(Number(amM5[1].replace(/,/g, ''))); work = work.replace(amM5[0], ' '); }
    }
    /* 결제수단 */
    var pays = payList();
    var defPay = pays.some(function (p) { return p.id === 'credit'; }) ? 'credit' : (pays[0] ? pays[0].id : 'credit');
    var payment = defPay, payKw = '';
    if (/현금/.test(work)) { payment = 'cash'; payKw = '현금'; }
    else if (/계좌|이체/.test(work)) { payment = 'account'; payKw = /이체/.test(work) ? '이체' : '계좌'; }
    else if (/체크\s*카드|체크/.test(work)) { payment = 'debit'; payKw = /체크\s*카드/.test(work) ? '체크카드' : '체크'; }
    else if (/신용\s*카드|카드/.test(work)) { payment = 'credit'; payKw = /신용\s*카드/.test(work) ? '신용카드' : '카드'; }
    if (!pays.some(function (p) { return p.id === payment; })) payment = defPay;
    if (payKw) work = work.replace(payKw, ' ');
    /* 항목 매칭 */
    var cons = state.car.consumables;
    function findCons(re) { return cons.filter(function (c) { return re.test(c.name); })[0] || null; }
    var matched = null;
    if (/타이어/.test(work) && /위치\s*교환|앞\s*뒤|앞뒤|로테이션/.test(work)) matched = findCons(/타이어\s*위치교환/);
    if (!matched && /타이어/.test(work)) matched = findCons(/타이어\s*교체/) || findCons(/타이어\s*위치교환/);
    if (!matched) {
      var rules = [
        [/엔진\s*오일/, /엔진오일/], [/연료\s*필터/, /연료필터/], [/요소수/, /요소수/], [/dpf/i, /DPF/],
        [/에어\s*컨\s*필터|실내\s*필터|공조\s*필터/, /에어컨 필터/], [/에어\s*클리너/, /에어클리너/],
        [/브레이크\s*액|브레이크\s*오일/, /브레이크액/], [/브레이크\s*패드|브레이크/, /브레이크 패드/],
        [/점화\s*플러그|플러그/, /점화플러그/], [/미션\s*오일/, /미션오일/], [/감속기/, /감속기/], [/냉각수|부동액/, /냉각수/],
        [/뒷\s*와이퍼|뒤\s*와이퍼/, /뒷 와이퍼/], [/와이퍼/, /와이퍼/], [/워셔액/, /워셔액/], [/배터리/, /배터리/],
        [/전조등|헤드라이트/, /전조등/], [/후미등|테일\s*램프/, /후미등/], [/브레이크등/, /브레이크등/],
        [/방향지시등|깜빡이/, /방향지시등/], [/실내등|번호판등/, /실내등/], [/냉각팬\s*필터/, /냉각팬 필터/],
        [/스택\s*공기/, /스택 공기/], [/이온\s*필터/, /이온 필터/], [/수소\s*센서/, /수소 센서/], [/수소\s*탱크|고압밸브/, /수소탱크/],
        [/하부|충전포트/, /하부/], [/구동벨트|HSG/, /구동벨트/]
      ];
      for (var ri = 0; ri < rules.length && !matched; ri++) {
        if (rules[ri][0].test(work)) matched = findCons(rules[ri][1]);
      }
    }
    /* 남은 글자 → 정비소명 + 메모 (토큰 단위로 부품·동작 키워드만 제거해 정비소명 '타이어프로' 같은 단어를 보존) */
    var tokenStop = /^(타이어|위치교환|위치|교환|교체|4개|4본|네짝|갈았|바꿈|바꿨|엔진오일|연료필터|요소수|dpf|에어컨필터|에어필터|에어클리너|브레이크패드|브레이크액|브레이크오일|점화플러그|미션오일|감속기오일|감속기|냉각수|부동액|배터리|와이퍼|앞와이퍼|뒷와이퍼|워셔액|전조등|헤드라이트|후미등|테일램프|브레이크등|방향지시등|깜빡이|실내등|번호판등|수소탱크|고압밸브|수소센서|이온필터|스택공기필터|하부|충전포트|냉각팬필터|구동벨트|hsg|내차|현재|지금|주행거리|장착|탈착)$/i;
    var cleanTokens = work.replace(/\s+/g, ' ').trim().split(' ').filter(function (tk) {
      if (!tk) return false;
      var norm = tk.replace(/(을|를|이|가|은|는|도|에|에서|으로|로)$/, '');
      return !tokenStop.test(norm) && !tokenStop.test(tk);
    });
    var shop = '', memo = '';
    if (cleanTokens.length === 1) {
      if (/포함|오일|정품|정비|합성유|공임/.test(cleanTokens[0])) memo = cleanTokens[0]; else shop = cleanTokens[0];
    } else if (cleanTokens.length > 1) {
      shop = cleanTokens[0];
      memo = cleanTokens.slice(1).join(' ');
    }
    var curOdo = Number(state.car.odometer) || 0;
    return {
      consId: matched ? matched.id : '', consName: matched ? matched.name : '',
      km: km || curOdo, amount: amount || 0, date: date, payment: payment, shop: shop, memo: memo,
      isTireReplace: !!(matched && isTireReplaceName(matched.name)),
      raw: text
    };
  }
  function renderCarQuickPreview() {
    var box = document.getElementById('carQuickPreview');
    if (!box) return;
    var p = carQuick.parsed;
    if (!p) { box.innerHTML = ''; return; }
    var cons = state.car.consumables;
    var consOpts = '<option value="">항목 선택</option>' + cons.map(function (c) {
      return '<option value="' + c.id + '"' + (p.consId === c.id ? ' selected' : '') + '>' + (c.icon || '🔧') + ' ' + esc(c.name) + '</option>';
    }).join('');
    var pays = payList().map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (p.payment === x.id ? ' selected' : '') + '>' + esc(x.icon || '💳') + ' ' + esc(x.name) + '</option>';
    }).join('');
    var isTireRep = p.consId && isTireReplaceName((cons.filter(function (x) { return x.id === p.consId; })[0] || {}).name);
    var rotInt = rotationIntervalKm();
    var rotNext = (Number(p.km) || 0) + rotInt;
    box.innerHTML = '<div class="cq-preview"><div class="mini-label" style="margin-top:8px">미리보기 <small>값을 고친 뒤 저장하세요</small></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="cqCons" style="margin-top:0">항목</label><select class="input" id="cqCons">' + consOpts + '</select></div>' +
      '<div class="form-row"><label class="mini-label" for="cqKm" style="margin-top:0">현재 주행거리(km)</label><input class="input" id="cqKm" type="text" inputmode="numeric" value="' + (p.km ? U.fmt(p.km) : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="cqAmount" style="margin-top:0">금액(원)</label><input class="input" id="cqAmount" type="text" inputmode="numeric" value="' + (p.amount ? U.fmt(p.amount) : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="cqDate" style="margin-top:0">날짜</label><input class="input" id="cqDate" type="date" value="' + esc(p.date) + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="cqPay" style="margin-top:0">결제수단</label><select class="input" id="cqPay">' + pays + '</select></div>' +
      '<div class="form-row"><label class="mini-label" for="cqShop" style="margin-top:0">정비소명</label><input class="input" id="cqShop" type="text" value="' + esc(p.shop || '') + '" maxlength="40" placeholder="예: 타이어프로"></div></div>' +
      '<div class="form-row"><label class="mini-label" for="cqMemo" style="margin-top:0">포함 내역 · 메모</label><input class="input" id="cqMemo" type="text" value="' + esc(p.memo || '') + '" maxlength="60" placeholder="예: 얼라인먼트·장착비 포함"></div>' +
      '<div class="cq-next" id="cqNext"></div>' +
      (isTireRep ? '<label class="sms-check cd-rot" style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px;line-height:1.5;background:var(--amber-bg);border-radius:12px;padding:8px 10px;margin-top:6px"><input type="checkbox" id="cqRotation" checked style="width:18px;height:18px;margin-top:1px;accent-color:var(--primary)"><span><b>' + U.fmt(rotInt) + 'km 후 타이어 위치교환 알림 함께 등록</b><br><small style="color:var(--amber)">다음 위치교환: ' + U.fmt(rotNext) + 'km (' + U.fmt(p.km || 0) + ' + ' + U.fmt(rotInt) + 'km)</small></span></label>' : '') +
      '<label class="sms-check" style="display:flex;gap:8px;align-items:flex-start;font-size:12.5px;line-height:1.5;margin-top:6px"><input type="checkbox" id="cqLedger" checked style="width:18px;height:18px;margin-top:1px;accent-color:var(--primary)"><span>금액을 <b>가계부 교통/차량 지출</b>에도 기록 (선택한 결제수단으로)</span></label>' +
      '<div class="set-actions" style="margin-top:10px"><button type="button" class="btn btn-primary btn-sm" data-action="car-quick-save">한 줄 입력 저장</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-action="car-quick-clear">지우기</button></div></div>';
    updateCarQuickNext();
  }
  function updateCarQuickNext() {
    var el = document.getElementById('cqNext');
    if (!el) return;
    var consId = (document.getElementById('cqCons') || {}).value;
    var km = Math.round(U.num((document.getElementById('cqKm') || {}).value));
    var c = state.car.consumables.filter(function (x) { return x.id === consId; })[0];
    if (!c) { el.innerHTML = '<span class="muted">항목을 선택하면 다음 교체 예정을 계산해요.</span>'; return; }
    var rotChk = document.getElementById('cqRotation');
    var parts = [];
    if (isTireReplaceName(c.name)) {
      var rotInt = rotationIntervalKm();
      var rotNext = km + rotInt;
      parts.push('다음 교체 예정: <b>' + U.fmt(rotNext) + 'km</b> (+' + U.fmt(rotInt) + 'km · 타이어 위치교환' + (rotChk && !rotChk.checked ? ' — 알림 등록 꺼짐' : '') + ')');
      if (Number(c.intervalKm) > 0) parts.push('타이어 교체 다음: ' + U.fmt(km + Number(c.intervalKm)) + 'km (+' + U.fmt(c.intervalKm) + 'km)');
    } else if (Number(c.intervalKm) > 0) {
      parts.push('다음 교체 예정: <b>' + U.fmt(km + Number(c.intervalKm)) + 'km</b> (+' + U.fmt(c.intervalKm) + 'km)');
    } else {
      parts.push('주기 미설정(수시 교체) · 교체 이력에 저장돼요');
    }
    el.innerHTML = parts.join('<br>');
  }
  function parseCarQuickAndPreview() {
    var ti = document.getElementById('carQuickText');
    carQuick.text = ti ? ti.value : '';
    if (!String(carQuick.text).trim()) { carQuick.parsed = null; renderCarQuickPreview(); return; }
    carQuick.parsed = parseCarQuickInput(carQuick.text);
    renderCarQuickPreview();
  }
  function scheduleCarQuickParse() {
    clearTimeout(carQuickTimer);
    carQuickTimer = setTimeout(parseCarQuickAndPreview, 260);
  }
  function clearCarQuick() {
    carQuick.text = ''; carQuick.parsed = null;
    var qi = document.getElementById('carQuickText'); if (qi) qi.value = '';
    var box = document.getElementById('carQuickPreview'); if (box) box.innerHTML = '';
  }
  function saveCarQuick() {
    var consId = (document.getElementById('cqCons') || {}).value;
    var c = state.car.consumables.filter(function (x) { return x.id === consId; })[0];
    if (!c) { showToast('항목을 선택해 주세요'); return; }
    var km = Math.round(U.num(document.getElementById('cqKm').value));
    if (!(km > 0)) { showToast('현재 주행거리(km)를 입력해 주세요'); return; }
    var amount = Math.round(U.num(document.getElementById('cqAmount').value));
    var date = document.getElementById('cqDate').value || todayStr();
    var payment = document.getElementById('cqPay').value || 'credit';
    var shop = document.getElementById('cqShop').value.trim();
    var memo = document.getElementById('cqMemo').value.trim();
    var rotEl = document.getElementById('cqRotation');
    var alsoRot = rotEl && rotEl.checked;
    var ledgerEl = document.getElementById('cqLedger');
    var alsoTx = ledgerEl ? ledgerEl.checked : true;
    snapshot();
    if (km > (Number(state.car.odometer) || 0)) state.car.odometer = km;
    c.lastKm = km; c.lastDate = date;
    var svcId = 'svc-' + U.uid();
    var txId = null;
    if (amount > 0 && alsoTx) {
      txId = U.uid();
      state.transactions.push({
        id: txId, type: 'expense', date: date, time: nowHM(), amount: amount, category: '교통/차량', payment: payment,
        memo: c.name + ' 교체' + (shop ? ' · ' + shop : '') + (memo ? ' · ' + memo : ''), source: 'car', carKind: 'maintenance', refId: svcId
      });
    }
    state.car.services.push({ id: svcId, kind: 'maintenance', item: c.name + ' 교체', date: date, odometer: km, amount: amount || 0, payment: payment, shop: shop, memo: memo, txId: txId, consumableId: c.id });
    var rotNext = null;
    if (isTireReplaceName(c.name) && alsoRot) {
      var rot = applyTireRotationFrom(km, date);
      rotNext = km + (Number(rot.intervalKm) || 15000);
    }
    saveState();
    clearCarQuick();
    ui.selectedDate = date; ui.month = U.periodKeyOf(date, paydayVal());
    renderAll();
    var msg = '한 줄 입력 저장 · ' + c.name + ' (' + U.fmt(km) + 'km)' + (rotNext !== null ? ' · 다음 위치교환 ' + U.fmt(rotNext) + 'km' : '') + (amount > 0 ? ' · ' + U.won(amount) : '');
    showToast(msg, '되돌리기', undoLast, 4500);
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
    var total = getAlerts().length + getPaceAlerts().length + carDueItems().length + recurringItemPending().length;
    var badge = document.getElementById('bellBadge');
    if (total) { badge.textContent = String(total); badge.classList.remove('hidden'); }
    else badge.classList.add('hidden');
  }
  function renderAll() {
    autoRegisterFixedRecurringItems();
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
    ov.dataset.modalKind = opts.kind || '';
    document.body.style.overflow = 'hidden';
    confirmCb = null;
  }
  function closeModal() {
    var ov = document.getElementById('modalOverlay');
    var kind = ov.dataset.modalKind || '';
    ov.classList.add('hidden');
    ov.dataset.modalKind = '';
    document.getElementById('modalCard').innerHTML = '';
    confirmCb = null;
    if (kind === 'car-alert') carAlertOpen = false;
    if (!ui.sheet) document.body.style.overflow = '';
    /* 결제 알림 팝업을 닫으면 이어서 정비·교체 알림 팝업을 확인 */
    if (kind === 'alerts') setTimeout(function () { maybeShowCarAlerts('boot'); }, 320);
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
    /* 예산 페이스 알림 */
    var pa = getPaceAlerts();
    if (pa.length) {
      html += '<div class="mini-label" style="margin-top:12px">⏱ 예산 페이스 알림 <span class="badge warn">' + pa.length + '건</span></div><div class="alert-list">';
      pa.forEach(function (a) {
        html += '<div class="alert-row pace-alert-row" data-alert-kind="pace" data-pace-id="' + esc(a.id) + '" data-pace-status="' + a.status + '">' +
          '<div class="alert-ico">' + a.icon + '</div><div class="alert-main">' +
          '<div class="alert-name">' + esc(a.name) + ' <span class="badge ' + (a.status === 'over' ? 'due' : 'warn') + '">' + (a.status === 'over' ? '예산 초과' : '지출 빠름 · 초과 예상') + '</span></div>' +
          '<div class="alert-sub">지출 ' + U.fmt(a.spent) + ' / 예산 ' + U.fmt(a.budget) + '원 (' + a.pct + '%) · ' + esc(paceAlertText(a)) + '</div>' +
          '<div class="alert-acts"><button type="button" class="btn btn-soft btn-xs" data-action="edit-budgets">예산 조정</button></div></div></div>';
      });
      html += '</div>';
    }
    /* 정비·교체 알림 (차계부) */
    var cd = carDueItems();
    if (cd.length) {
      html += '<div class="mini-label" style="margin-top:12px">🔧 정비 · 교체 알림 <span class="badge blue">' + cd.length + '건</span></div><div class="alert-list">';
      cd.forEach(function (x) {
        var badge2 = x.s.status === 'over' ? '<span class="badge due">교체 필요</span>' : '<span class="badge warn">임박</span>';
        var sub2 = (x.s.kmLeft !== null && x.s.kmLeft <= 0 ? U.fmt(-x.s.kmLeft) + 'km 초과' : (x.s.kmLeft !== null ? '남은 ' + U.fmt(x.s.kmLeft) + 'km' : '')) + (x.s.nextDueDate ? ' · ' + esc(x.s.nextDueDate) : '');
        html += '<div class="alert-row car-due-row" data-alert-kind="car" data-cons-id="' + x.c.id + '" data-status="' + x.s.status + '">' +
          '<div class="alert-ico">' + (x.c.icon || '🔧') + '</div><div class="alert-main">' +
          '<div class="alert-name">' + esc(x.c.name) + ' ' + badge2 + '</div><div class="alert-sub">' + sub2 + '</div>' +
          '<div class="alert-acts"><button type="button" class="btn btn-primary btn-xs" data-action="car-alert-cons-done" data-id="' + x.c.id + '">교체 완료 체크</button></div></div></div>';
      });
      html += '</div>';
    }
    /* 변동 정기 지출 — 이번 달 입력 대기 */
    var riPend = recurringItemPending();
    if (riPend.length) {
      html += '<div class="mini-label" style="margin-top:12px">📋 이번 달 입력 대기 (변동 정기 지출) <span class="badge warn">' + riPend.length + '건</span></div><div class="alert-list">';
      riPend.forEach(function (r) {
        html += '<div class="alert-row ri-pending-row" data-alert-kind="ri-pending" data-ri-id="' + r.id + '">' +
          '<div class="alert-ico">📝</div><div class="alert-main">' +
          '<div class="alert-name">' + esc(r.name) + ' <span class="badge">매월 ' + r.day + '일</span></div>' +
          '<div class="alert-sub">참고 예상액 ' + U.won(r.amount) + ' · ' + esc(r.category) + ' · ' + esc(payInfoOf(r.payment).name) + '</div>' +
          '<div class="alert-acts"><button type="button" class="btn btn-primary btn-xs" data-action="ri-enter-amount" data-id="' + r.id + '">금액 입력 후 등록</button></div></div></div>';
      });
      html += '</div>';
    }
    html += '<div class="modal-foot"><button type="button" class="btn btn-soft" data-action="modal-close">나중에 확인</button></div>';
    openModal(html, { kind: 'alerts' });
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
    var key = curMonthKey();
    var bud = budgetStats(key);
    var fb = freeBudgetStats(key);
    var byCat = {};
    bud.rows.forEach(function (r) { byCat[r.cat.name] = r; });
    var rows = D.CATEGORIES.expense.map(function (c, i) {
      var v = state.budgets[c.name] ? state.budgets[c.name] : '';
      var r = byCat[c.name];
      var hint = '';
      if (r && r.pace) {
        var pc = r.pace;
        var pcls = pc.status === 'over' ? 'over' : pc.status === 'fast' ? 'fast' : 'ok';
        var pbadge = pc.status === 'over' ? '🔴 예산 초과' : pc.status === 'fast' ? '🟠 지출 빠름' : '';
        hint = '<div class="bud-pace-line ' + pcls + '" data-bud-pace="' + esc(c.name) + '">' + (pbadge ? pbadge + ' · ' : '') + '지출 ' + U.fmt(pc.spent) + '원 (' + pc.pct + '%) · 월말 예상 ' + U.fmt(pc.projectedEnd) + '원' + (pc.projectedOver > 0 ? ' (+' + U.fmt(pc.projectedOver) + '원 초과 예상)' : '') + ' · 하루 권장 ' + U.fmt(pc.dailySafeAllowance) + '원' + (pc.daysLeft > 0 ? ' (남은 ' + pc.daysLeft + '일)' : '') + '</div>';
      }
      return '<div class="form-row"><label class="mini-label" for="bud-input-' + i + '" style="margin-top:0">' + c.icon + ' ' + esc(c.name) + '</label>' +
        '<input class="input" id="bud-input-' + i + '" data-cat="' + esc(c.name) + '" type="text" inputmode="numeric" placeholder="0" value="' + (v ? U.fmt(v) : '') + '" autocomplete="off">' + hint + '</div>';
    }).join('');
    var gRows = D.MAJOR_GROUPS.map(function (g) {
      var v = state.groupBudgets && state.groupBudgets[g.id] ? state.groupBudgets[g.id] : '';
      var sumCat = g.cats.reduce(function (a, c) { return a + (Number(state.budgets[c]) || 0); }, 0);
      return '<div class="form-row"><label class="mini-label" for="gbud-' + g.id + '" style="margin-top:0">' + g.icon + ' ' + esc(g.name) + ' <small>중분류 합계 ' + (sumCat ? U.fmt(sumCat) + '원' : '0원') + '</small></label>' +
        '<input class="input" id="gbud-' + g.id + '" data-group-budget="' + g.id + '" type="text" inputmode="numeric" placeholder="' + (sumCat ? U.fmt(sumCat) : '대분류 예산 (선택)') + '" value="' + (v ? U.fmt(v) : '') + '" autocomplete="off"></div>';
    }).join('');
    var fbHint = fb.budget > 0
      ? '고정 자동이체 ' + U.fmt(fb.fixedTotal) + '원 · 변동 정기 지출 ' + U.fmt(fb.variableTotal) + '원 · 일반 지출 ' + U.fmt(fb.generalSpend) + '원 → 실제 남은 자유 생활비 <b>' + U.fmt(fb.remaining) + '원</b>'
      : '월 총 생활비 예산을 정하면 고정 자동이체·변동 정기 지출·일반 지출을 빼고 실제 남은 자유 생활비와 하루 권장 금액을 계산해 드려요.';
    openModal(
      modalHead('🎯 카테고리별 월 예산', '예산 소진 속도(페이스)까지 알려드려요 · 남은 기간보다 지출이 빠르면 🟠 지출 빠름, 예산을 넘으면 🔴 예산 초과') +
      '<div class="form-row"><label class="mini-label" for="monthlyBudgetInput" style="margin-top:0">💰 월 총 생활비 예산 (선택)</label>' +
      '<input class="input" id="monthlyBudgetInput" data-monthly-budget type="text" inputmode="numeric" placeholder="예: 1500000" value="' + (state.monthlyBudget ? U.fmt(state.monthlyBudget) : '') + '" autocomplete="off">' +
      '<div class="hint" id="mbHint">' + fbHint + '</div></div>' +
      '<div class="set-actions" style="margin-bottom:8px"><button type="button" class="btn btn-soft btn-xs" data-action="open-recurring-items">📋 정기 지출 · 자동이체 관리</button></div>' +
      '<div class="divider"></div>' +
      '<div class="card-sub" style="margin:2px 0 6px">대분류별 예산 합계 (선택)</div>' +
      '<div class="form-grid-2">' + gRows + '</div>' +
      '<div class="divider"></div>' +
      '<div class="card-sub" style="margin:2px 0 6px">중분류 카테고리별 예산</div>' +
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
    var gInputs = document.querySelectorAll('#modalCard input[data-group-budget]');
    var ng = {};
    gInputs.forEach(function (inp) {
      var v = U.num(inp.value);
      if (v > 0) ng[inp.dataset.groupBudget] = Math.round(v);
    });
    snapshot();
    state.budgets = nb;
    state.groupBudgets = ng;
    var mbEl = document.getElementById('monthlyBudgetInput');
    state.monthlyBudget = mbEl ? Math.max(0, Math.round(U.num(mbEl.value))) : (Number(state.monthlyBudget) || 0);
    saveState(); closeModal(); renderAll();
    showToast(state.monthlyBudget > 0 ? '예산을 저장했어요 · 월 총 생활비 ' + U.won(state.monthlyBudget) : '예산을 저장했어요');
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

  /* ---------- v3.2.0 — 정기 지출 / 자동이체 관리 (고정 · 변동) ---------- */
  function riKindName(kind) { return kind === 'variable' ? '변동 금액' : '고정 금액(자동이체)'; }
  function recordFixedRecurringOnce(r, dateOverride) {
    var today = todayStr();
    var cm = U.monthKeyOf(today);
    r.recorded = r.recorded || {};
    if (r.recorded[cm]) return null;
    if (r.skipped && r.skipped[cm]) delete r.skipped[cm];
    var amount = Math.max(0, Math.round(Number(r.amount) || 0));
    var due = riDueDateIn(cm, r.day);
    var date = dateOverride || (today >= due ? due : today);
    var txId = U.uid();
    state.transactions.push({
      id: txId, type: 'expense', date: date, time: '09:00', amount: amount,
      category: r.category, payment: r.payment, memo: r.name + ' (자동이체)',
      source: 'recurringItem', recurringItemId: r.id, riPeriod: cm, riKind: 'fixed', autoDebit: true
    });
    r.recorded[cm] = { txId: txId, amount: amount, at: today };
    return txId;
  }
  function openRecurringItemsModal() {
    var today = todayStr();
    var cm = U.monthKeyOf(today);
    var list = (state.recurringItems || []).slice().sort(function (a, b) {
      if (a.kind !== b.kind) return a.kind === 'fixed' ? -1 : 1;
      return a.day - b.day;
    });
    var fb = freeBudgetStats(curMonthKey());
    var fixedSum = fb.fixedRows.reduce(function (a, x) { return a + x.amount; }, 0);
    var html = modalHead('📋 정기 지출 · 자동이체 관리', '고정 금액(자동이체)과 변동 금액(매달 입력)을 나눠 관리해요 · ' + U.monthLabel(cm));
    html += '<div class="ri-summary">' +
      '<div><span>이번 달 고정 자동이체</span><b data-ri-sum="fixed">' + U.fmt(fixedSum) + '원</b></div>' +
      '<div><span>변동 정기 지출 (입력·예상)</span><b data-ri-sum="variable">' + U.fmt(fb.variableTotal) + '원</b></div>' +
      '<div><span>이번 달 입력 대기</span><b data-ri-sum="pending">' + fb.pendingItems.length + '건</b></div>' +
      '</div>';
    html += '<div class="set-actions" style="margin-bottom:8px">' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="add-recurring-item" data-kind="fixed">🔒 고정 자동이체 추가</button>' +
      '<button type="button" class="btn btn-soft btn-sm" data-action="add-recurring-item" data-kind="variable">📝 변동 정기 지출 추가</button></div>';
    if (!list.length) {
      html += emptyState('📋', '아직 등록된 정기 지출이 없어요.<br>예: <b>보험료 50,000원 · 고정 · 매월 5일 자동이체</b><br>예: <b>관리비 · 변동 · 참고 예상 100,000원 · 매월 20일</b>', '');
    } else {
      html += '<div class="ri-list" id="riList">';
      list.forEach(function (r) {
        var rec = r.recorded && r.recorded[cm];
        var due = riDueDateIn(cm, r.day);
        var isFixed = r.kind === 'fixed';
        var badge = '';
        if (!r.active) badge = '<span class="badge">일시정지</span>';
        else if (isFixed) badge = rec ? '<span class="badge ok">✅ 자동이체 완료</span>' : (today >= due ? '<span class="badge warn">이번 달 예정</span>' : '<span class="badge">이번 달 예정 (미출금)</span>');
        else badge = rec ? '<span class="badge ok">✅ 입력 완료</span>' : '<span class="badge warn">금액 입력 대기</span>';
        html += '<div class="ri-row' + (r.active ? '' : ' paused') + ' ' + r.kind + '" data-ri-id="' + r.id + '" data-ri-kind="' + r.kind + '">' +
          '<div class="ri-ico">' + (isFixed ? '🔒' : '📝') + '</div>' +
          '<div class="ri-main"><div class="ri-name">' + esc(r.name) + ' ' + badge + '</div>' +
          '<div class="ri-sub">' + (isFixed ? '고정 금액' : '변동 금액 · 참고 예상') + ' ' + U.won(r.amount) + ' · 매월 ' + r.day + '일 · ' + esc(r.category) + ' · ' + esc(payInfoOf(r.payment).name) + (isFixed ? (r.autoRegister === false ? ' · 자동 등록 꺼짐' : ' · 자동 등록 ON') : '') + (r.memo ? ' · ' + esc(r.memo) : '') + '</div></div>' +
          '<div class="ri-acts-mini">' +
            '<button type="button" class="mini-btn" data-action="toggle-recurring-item" data-id="' + r.id + '" aria-label="' + (r.active ? '일시정지' : '다시 켜기') + '">' + (r.active ? '⏸' : '▶') + '</button>' +
            '<button type="button" class="mini-btn" data-action="edit-recurring-item" data-id="' + r.id + '" aria-label="수정">✏️</button>' +
            '<button type="button" class="mini-btn" data-action="delete-recurring-item" data-id="' + r.id + '" aria-label="삭제">🗑️</button>' +
          '</div>' +
          ((isFixed && !rec && r.active) || (!isFixed && !rec && r.active) ? '<div class="ri-acts-main">' +
            (isFixed && !rec && r.active ? '<button type="button" class="btn btn-soft btn-xs" data-action="ri-record-now" data-id="' + r.id + '">이번 달 등록</button>' : '') +
            (!isFixed && !rec && r.active ? '<button type="button" class="btn btn-primary btn-xs" data-action="ri-enter-amount" data-id="' + r.id + '">금액 입력 후 등록</button>' : '') +
          '</div>' : '') +
          '</div>';
      });
      html += '</div>';
    }
    html += '<div class="ic-note"><b>고정 금액</b>은 결제일이 되면 그 달에 <b>한 번만</b> 자동으로 가계부에 기록돼요 (여러 번 새로고침해도 중복 없음). 결제일 전에는 「이번 달 예정(미출금)」으로 남은 자유 생활비에서 미리 빼 두고, <b>변동 금액</b>은 가짜 금액을 자동 기록하지 않고 「이번 달 입력 대기」로 표시해요.</div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-primary" data-action="modal-close">닫기</button></div>';
    openModal(html);
  }
  function openRecurringItemModal(item, kindDefault) {
    var isEdit = !!item;
    var r = item || { name: '', kind: kindDefault === 'variable' ? 'variable' : 'fixed', amount: '', category: kindDefault === 'variable' ? '주거/통신' : '기타', payment: 'account', day: 1, autoRegister: true, memo: '' };
    var cats = D.CATEGORIES.expense.map(function (c) { return '<option value="' + esc(c.name) + '"' + (r.category === c.name ? ' selected' : '') + '>' + c.icon + ' ' + esc(c.name) + '</option>'; }).join('');
    var pays = payList().map(function (p) { return '<option value="' + esc(p.id) + '"' + (r.payment === p.id ? ' selected' : '') + '>' + esc(p.icon || '💳') + ' ' + esc(p.name) + '</option>'; }).join('');
    var isFixed = r.kind !== 'variable';
    openModal(
      modalHead((isEdit ? '✏️ 정기 지출 수정' : '📋 정기 지출 추가'), '고정 금액은 자동이체로 자동 기록 · 변동 금액은 매달 실제 금액을 입력해요') +
      '<input type="hidden" id="riId" value="' + (isEdit ? esc(r.id) : '') + '">' +
      '<div class="form-row"><label class="mini-label" for="riKind" style="margin-top:0">구분</label><select class="input" id="riKind">' +
        '<option value="fixed"' + (isFixed ? ' selected' : '') + '>🔒 고정 금액 (자동이체 — 보험료·구독료·월세)</option>' +
        '<option value="variable"' + (!isFixed ? ' selected' : '') + '>📝 변동 금액 (매달 입력 — 관리비·전기·가스·수도)</option>' +
      '</select></div>' +
      '<div class="form-row"><label class="mini-label" for="riName" style="margin-top:0">이름</label><input class="input" id="riName" type="text" placeholder="예: 보험료, 관리비" maxlength="30" value="' + esc(r.name || '') + '"></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="riAmountInput" id="riAmountLabel" style="margin-top:0">' + (isFixed ? '금액(원)' : '참고 예상액(원, 선택)') + '</label><input class="input" id="riAmountInput" type="text" inputmode="numeric" placeholder="' + (isFixed ? '예: 50000' : '예: 100000') + '" value="' + (r.amount ? U.fmt(r.amount) : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="riDay" style="margin-top:0">결제일 · 기준일 (1~31)</label><input class="input" id="riDay" type="number" min="1" max="31" value="' + (r.day || 1) + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="riCategory" style="margin-top:0">카테고리</label><select class="input" id="riCategory">' + cats + '</select></div>' +
      '<div class="form-row"><label class="mini-label" for="riPayment" style="margin-top:0">결제수단</label><select class="input" id="riPayment">' + pays + '</select></div></div>' +
      '<label class="sms-check ' + (isFixed ? '' : 'hidden') + '" id="riAutoWrap" style="display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.5;margin-top:4px"><input type="checkbox" id="riAuto"' + (r.autoRegister !== false ? ' checked' : '') + ' style="width:18px;height:18px;margin-top:2px;accent-color:var(--primary)"><span><b>자동 등록 ON</b> — 결제일이 되면 가계부에 자동이체 지출로 한 번만 기록해요</span></label>' +
      '<div class="form-row"><label class="mini-label" for="riMemo" style="margin-top:0">메모 (선택)</label><input class="input" id="riMemo" type="text" placeholder="예: 매월 5일 자동이체" maxlength="40" value="' + esc(r.memo || '') + '"></div>' +
      '<p class="hint" id="riKindHint">' + (isFixed ? '결제일이 지나면 그 달에 한 번 자동 기록되고, 결제일 전에는 예정 금액으로 남은 자유 생활비에서 미리 빼 둬요.' : '가짜 금액을 자동 기록하지 않아요. 이번 달 「입력 대기」에 뜨면 실제 금액을 입력해 등록하세요. 참고 예상액은 미입력 동안 자유 생활비 예상에만 쓰여요.') + '</p>' +
      '<div class="modal-foot">' + (isEdit ? '<button type="button" class="btn btn-ghost" data-action="delete-recurring-item" data-id="' + r.id + '" style="margin-right:auto;color:var(--red)">삭제</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-action="modal-close">취소</button><button type="button" class="btn btn-primary" data-action="save-recurring-item">' + (isEdit ? '수정 저장' : '등록하기') + '</button></div>'
    );
  }
  function saveRecurringItem() {
    var id = document.getElementById('riId').value;
    var kind = document.getElementById('riKind').value === 'variable' ? 'variable' : 'fixed';
    var name = document.getElementById('riName').value.trim();
    var amount = Math.round(U.num(document.getElementById('riAmountInput').value));
    var day = Math.max(1, Math.min(31, Math.round(U.num(document.getElementById('riDay').value)) || 1));
    var category = document.getElementById('riCategory').value;
    var payment = document.getElementById('riPayment').value;
    var autoEl = document.getElementById('riAuto');
    var autoRegister = autoEl ? !!autoEl.checked : true;
    var memo = document.getElementById('riMemo').value.trim();
    if (!name) { showToast('이름을 입력해 주세요'); return; }
    if (kind === 'fixed' && amount <= 0) { showToast('고정 금액을 입력해 주세요'); return; }
    snapshot();
    if (id) {
      var r = state.recurringItems.filter(function (x) { return x.id === id; })[0];
      if (r) Object.assign(r, { name: name, kind: kind, amount: Math.max(0, amount), day: day, category: category, payment: payment, autoRegister: autoRegister, memo: memo });
      showToast('정기 지출을 수정했어요');
    } else {
      state.recurringItems.push({ id: 'ri-' + U.uid(), name: name, kind: kind, amount: Math.max(0, amount), day: day, category: category, payment: payment, autoRegister: autoRegister, active: true, memo: memo, recorded: {}, skipped: {} });
      showToast(kind === 'fixed' ? '고정 자동이체를 등록했어요 · 결제일이 되면 자동 기록돼요' : '변동 정기 지출을 등록했어요 · 이번 달 입력 대기 카드에 표시돼요');
    }
    saveState(); closeModal(); renderAll();
    openRecurringItemsModal();
  }
  function deleteRecurringItem(id) {
    var r = (state.recurringItems || []).filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    openConfirm({
      title: '정기 지출 삭제',
      message: '<b>' + esc(r.name) + '</b> (' + (r.kind === 'variable' ? '변동 금액' : '고정 금액') + ' · 매월 ' + r.day + '일)을 삭제할까요?<br>이미 가계부에 기록된 지출은 남아 있어요.',
      confirmLabel: '삭제', danger: true,
      onConfirm: function () {
        snapshot();
        state.recurringItems = state.recurringItems.filter(function (x) { return x.id !== id; });
        saveState(); closeModal(); renderAll(); showToast('정기 지출을 삭제했어요', '되돌리기', undoLast);
      }
    });
  }
  function toggleRecurringItem(id) {
    var r = (state.recurringItems || []).filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    snapshot();
    r.active = !r.active;
    saveState(); renderAll();
    showToast(r.name + (r.active ? ' 다시 켰어요' : ' 일시정지했어요'), '되돌리기', undoLast);
    openRecurringItemsModal();
  }
  function recordRecurringItemNow(id) {
    var r = (state.recurringItems || []).filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    snapshot();
    var txId = recordFixedRecurringOnce(r);
    if (!txId) { showToast('이번 달은 이미 등록됐어요'); return; }
    saveState(); renderAll();
    showToast(r.name + ' ' + U.won(r.amount) + ' 이번 달 자동이체로 등록했어요', '되돌리기', undoLast);
    openRecurringItemsModal();
  }
  function openRiEnterModal(id) {
    var r = (state.recurringItems || []).filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    var today = todayStr();
    var cm = U.monthKeyOf(today);
    var rec = r.recorded && r.recorded[cm];
    var recTx = rec && rec.txId ? state.transactions.filter(function (t) { return t.id === rec.txId; })[0] : null;
    var pays = payList().map(function (p) { return '<option value="' + esc(p.id) + '"' + (r.payment === p.id ? ' selected' : '') + '>' + esc(p.icon || '💳') + ' ' + esc(p.name) + '</option>'; }).join('');
    openModal(
      modalHead('📝 ' + esc(r.name) + ' 이번 달 금액 입력', U.monthLabel(cm) + ' · 참고 예상액 ' + U.won(r.amount) + ' · 매월 ' + r.day + '일') +
      '<input type="hidden" id="riEnterId" value="' + r.id + '">' +
      (rec ? '<div class="ic-note">이번 달은 이미 <b>' + U.won(rec.amount) + '</b>(으)로 등록됐어요. 금액을 고치면 기존 기록을 새 금액으로 업데이트해요.</div>' : '') +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="riEnterAmount" style="margin-top:0">실제 금액(원)</label><input class="input" id="riEnterAmount" type="text" inputmode="numeric" placeholder="예: 95000" value="' + (rec ? U.fmt(rec.amount) : (r.amount ? U.fmt(r.amount) : '')) + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="riEnterDate" style="margin-top:0">날짜</label><input class="input" id="riEnterDate" type="date" value="' + ((recTx && recTx.date) || today) + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="riEnterPay" style="margin-top:0">결제수단</label><select class="input" id="riEnterPay">' + pays + '</select></div>' +
      '<div class="form-row"><label class="mini-label" for="riEnterMemo" style="margin-top:0">메모 (선택)</label><input class="input" id="riEnterMemo" type="text" placeholder="예: 12월 관리비" maxlength="40" value="' + esc(recTx ? String(recTx.memo || '').replace(r.name, '').replace(/^\s*·\s*/, '') : '') + '"></div></div>' +
      '<p class="hint">저장하면 가계부에 <b>지출</b>로 기록되고 「이번 달 입력 대기」에서 사라져요.</p>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-action="modal-close">취소</button>' +
      '<button type="button" class="btn btn-primary" data-action="save-ri-enter">금액 입력 후 등록</button></div>'
    );
  }
  function saveRiEnterAmount() {
    var id = document.getElementById('riEnterId').value;
    var r = (state.recurringItems || []).filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    var amount = Math.round(U.num(document.getElementById('riEnterAmount').value));
    var date = document.getElementById('riEnterDate').value || todayStr();
    var payment = document.getElementById('riEnterPay').value;
    var extraMemo = document.getElementById('riEnterMemo').value.trim();
    if (!(amount > 0)) { showToast('실제 금액을 입력해 주세요'); return; }
    snapshot();
    var today = todayStr();
    var cm = U.monthKeyOf(today);
    r.recorded = r.recorded || {};
    var prev = r.recorded[cm];
    var existing = prev && prev.txId ? state.transactions.filter(function (t) { return t.id === prev.txId; })[0] : null;
    var txId = existing ? existing.id : U.uid();
    var memo = r.name + (extraMemo ? ' · ' + extraMemo : '');
    if (existing) {
      Object.assign(existing, { date: date, amount: amount, payment: payment, category: r.category, memo: memo });
    } else {
      state.transactions.push({
        id: txId, type: 'expense', date: date, time: nowHM(), amount: amount, category: r.category, payment: payment,
        memo: memo, source: 'recurringItem', recurringItemId: r.id, riPeriod: cm, riKind: 'variable'
      });
    }
    r.recorded[cm] = { txId: txId, amount: amount, at: today };
    saveState(); closeModal(); renderAll();
    showToast(r.name + ' ' + U.won(amount) + ' 등록 완료 · 남은 자유 생활비에 반영했어요', '되돌리기', undoLast);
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

  /* ---------- 소모품 · 내 항목 추가/수정 모달 (주기·알림 기준·알림 ON/OFF·기본값 복원) ---------- */
  function consumableHasDefault(c) {
    if (!c) return false;
    return D.powertrainDefaults(state.car.powertrain || 'gasoline').some(function (d) { return d.name === c.name; });
  }
  function openConsumableModal(c) {
    var isEdit = !!c;
    var odo = Number(state.car.odometer) || 0;
    var group = isEdit ? consGroupOf(c) : 'custom';
    var groupOpts = D.CONS_GROUPS.map(function (g) {
      return '<option value="' + g.id + '"' + (group === g.id ? ' selected' : '') + '>' + g.name + '</option>';
    }).join('');
    var canRestore = isEdit && consumableHasDefault(c);
    openModal(
      modalHead(isEdit ? '🔩 소모품 주기 설정' : '🧰 내 항목 추가', isEdit ? '교체 주기(km·개월)와 알림 기준을 내 차에 맞게 바꿔요' : '트렁크 가스쇼바·사이드미러·블랙박스 SD카드처럼 세세한 것까지 내 항목으로 관리해요') +
      '<input type="hidden" id="kId" value="' + (isEdit ? c.id : '') + '">' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="kName" style="margin-top:0">항목 이름</label><input class="input" id="kName" type="text" placeholder="예: 트렁크 가스쇼바, 사이드미러" maxlength="30" value="' + (isEdit ? esc(c.name) : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="kIcon" style="margin-top:0">아이콘(이모지)</label><input class="input" id="kIcon" type="text" placeholder="🔧" maxlength="4" value="' + (isEdit ? esc(c.icon || '🔧') : '🔧') + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="kGroup" style="margin-top:0">분류</label><select class="input" id="kGroup">' + groupOpts + '</select></div>' +
      '<div class="form-row"><label class="mini-label" for="kNotify" style="margin-top:0">교체 알림</label><label class="sms-check" style="display:flex;gap:8px;align-items:center;font-size:13px;height:46px;padding:0 12px;background:var(--chip);border-radius:14px"><input type="checkbox" id="kNotify"' + (!isEdit || c.notify !== false ? ' checked' : '') + ' style="width:18px;height:18px;accent-color:var(--primary)"><span>알림 ON/OFF</span></label></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="kIntervalKm" style="margin-top:0">교체 주기(km)</label><input class="input" id="kIntervalKm" type="text" inputmode="numeric" placeholder="수시 교체면 비움" value="' + (isEdit ? (c.intervalKm || '') : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="kIntervalMonths" style="margin-top:0">교체 주기(개월)</label><input class="input" id="kIntervalMonths" type="text" inputmode="numeric" placeholder="수시 교체면 비움" value="' + (isEdit ? (c.intervalMonths || '') : '') + '"></div></div>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="kNotifyKm" style="margin-top:0">임박 알림 기준(km)</label><input class="input" id="kNotifyKm" type="text" inputmode="numeric" placeholder="1000" value="' + (isEdit ? (c.notifyKm != null ? c.notifyKm : 1000) : 1000) + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="kNotifyDays" style="margin-top:0">임박 알림 기준(일)</label><input class="input" id="kNotifyDays" type="text" inputmode="numeric" placeholder="30" value="' + (isEdit ? (c.notifyDays != null ? c.notifyDays : 30) : 30) + '"></div></div>' +
      '<p class="hint" style="margin-top:-2px">남은 km 또는 남은 일수가 알림 기준 이하(또는 남은 수명 15% 이하)면 <b>임박</b>, 0 이하이면 <b>교체 필요</b>로 표시하고 앱을 열 때 팝업으로 알려드려요. 주기를 비워두면 「수시 교체」 항목이에요.</p>' +
      '<div class="form-grid-2"><div class="form-row"><label class="mini-label" for="kLastDate" style="margin-top:0">마지막 교체일 (선택)</label><input class="input" id="kLastDate" type="date" value="' + (isEdit ? esc(c.lastDate || '') : '') + '"></div>' +
      '<div class="form-row"><label class="mini-label" for="kLastKm" style="margin-top:0">마지막 교체 시 km (선택)</label><input class="input" id="kLastKm" type="text" inputmode="numeric" placeholder="예: 120230" value="' + (isEdit ? (c.lastKm != null ? c.lastKm : '') : (odo || '')) + '"></div></div>' +
      '<div class="form-row"><label class="mini-label" for="kNote" style="margin-top:0">메모 (선택)</label><input class="input" id="kNote" type="text" placeholder="예: 합성유 기준 · 부품 번호" maxlength="40" value="' + (isEdit ? esc(c.note || '') : '') + '"></div>' +
      (canRestore ? '<button type="button" class="btn btn-soft btn-sm" data-action="restore-consumable-default" data-id="' + c.id + '" style="width:100%;margin-top:4px">↺ 차종 기본값으로 복원 (' + D.powertrainInfo(state.car.powertrain).name + ')</button>' : '') +
      '<div class="modal-foot">' + (isEdit ? '<button type="button" class="btn btn-ghost" data-action="delete-consumable" data-id="' + c.id + '" style="margin-right:auto;color:var(--red)">삭제</button>' : '') +
      '<button type="button" class="btn btn-ghost" data-action="modal-close">취소</button><button type="button" class="btn btn-primary" data-action="save-consumable">저장</button></div>'
    );
  }
  function saveConsumable() {
    var id = document.getElementById('kId').value;
    var name = document.getElementById('kName').value.trim();
    var icon = document.getElementById('kIcon').value.trim() || '🔧';
    var groupEl = document.getElementById('kGroup');
    var group = groupEl && CONS_GROUP_IDS.indexOf(groupEl.value) >= 0 ? groupEl.value : 'custom';
    var notifyEl = document.getElementById('kNotify');
    var notify = notifyEl ? !!notifyEl.checked : true;
    var intervalKm = Math.round(U.num(document.getElementById('kIntervalKm').value));
    var intervalMonths = Math.round(U.num(document.getElementById('kIntervalMonths').value));
    var notifyKmEl = document.getElementById('kNotifyKm');
    var notifyDaysEl = document.getElementById('kNotifyDays');
    var notifyKm = notifyKmEl && notifyKmEl.value.trim() !== '' ? Math.max(0, Math.round(U.num(notifyKmEl.value))) : 1000;
    var notifyDays = notifyDaysEl && notifyDaysEl.value.trim() !== '' ? Math.max(0, Math.round(U.num(notifyDaysEl.value))) : 30;
    var lastDate = document.getElementById('kLastDate').value;
    var lastKmRaw = document.getElementById('kLastKm').value.trim();
    var lastKm = lastKmRaw === '' ? null : Math.round(U.num(lastKmRaw));
    var note = document.getElementById('kNote').value.trim();
    if (!name) { showToast('항목 이름을 입력해 주세요'); return; }
    snapshot();
    if (id) {
      var c = state.car.consumables.filter(function (x) { return x.id === id; })[0];
      if (c) {
        var intervalChanged = (Number(c.intervalKm) !== intervalKm || Number(c.intervalMonths) !== intervalMonths);
        Object.assign(c, { name: name, icon: icon, intervalKm: intervalKm, intervalMonths: intervalMonths, lastDate: lastDate, lastKm: lastKm, note: note, group: group, notify: notify, notifyKm: notifyKm, notifyDays: notifyDays });
        if (intervalChanged) c.customInterval = true;
      }
      showToast('주기·알림 설정을 저장했어요');
    } else {
      state.car.consumables.push({ id: U.uid(), name: name, icon: icon, intervalKm: intervalKm, intervalMonths: intervalMonths, lastDate: lastDate, lastKm: lastKm, note: note, custom: true, customInterval: true, group: group, notify: notify, notifyKm: notifyKm, notifyDays: notifyDays });
      showToast('내 항목을 추가했어요 · 「' + consGroupName(group) + '」 분류에 저장');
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
    var pf = opts.prefill;
    if (pf && !tx) {
      if (pf.type) ui.sheet.type = pf.type;
      if (pf.category && (D.CATEGORIES[ui.sheet.type] || []).some(function (c) { return c.name === pf.category; })) ui.sheet.category = pf.category;
      if (pf.payment && paysAll.some(function (p) { return p.id === pf.payment; })) ui.sheet.payment = pf.payment;
      if (pf.amount != null) ui.sheet.amountStr = String(pf.amount);
      if (pf.memo != null) ui.sheet.memo = pf.memo;
      if (pf.installment) ui.sheet.installment = Math.max(1, Math.min(24, Number(pf.installment) || 1));
      if (pf.date) ui.sheet.date = pf.date;
      ui.sheet.fixed = suggestFixed(ui.sheet.category);
    }

    document.getElementById('sheetTitle').textContent = tx ? '내역 수정' : '빠른 입력';
    document.getElementById('sheetTemplatesWrap').classList.toggle('hidden', !!tx);
    document.getElementById('sheetTemplates').innerHTML = templateChipsHTML({ manage: true });
    document.getElementById('sheetAmount').value = ui.sheet.amountStr ? U.fmt(U.num(ui.sheet.amountStr)) : '';
    document.getElementById('sheetDate').value = ui.sheet.date;
    document.getElementById('sheetTime').value = ui.sheet.time;
    document.getElementById('sheetMemo').value = ui.sheet.memo;
    document.getElementById('saveTemplateBtn').classList.toggle('hidden', !!tx);
    // 할부 옵션
    var sel = document.getElementById('sheetInstallment');
    var opt = '<option value="1">일시불</option>';
    for (var m = 2; m <= 24; m++) opt += '<option value="' + m + '">' + m + '개월 할부</option>';
    sel.innerHTML = opt;
    sel.value = String(ui.sheet.installment || 1);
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
    var tpl = quickPresetsList().filter(function (t) { return t.id === tplId; })[0];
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
    var tpl = { id: 'qp-' + U.uid(), icon: D.catInfo(s.type, s.category).icon, name: (s.memo || s.category).slice(0, 16), type: s.type, category: s.category, payment: s.payment, amount: Math.round(amt), memo: s.memo || s.category };
    quickPresetsList().push(tpl);
    saveState();
    document.getElementById('sheetTemplates').innerHTML = templateChipsHTML({ manage: true });
    renderHome();
    showToast('홈 빠른 입력 항목에 저장했어요 · 다음부터 원클릭 입력');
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
    var inst = (s.type === 'expense' && s.payment === 'credit') ? Math.max(1, Math.min(24, Number(s.installment) || 1)) : 1;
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
      if (tx.carKind === 'repair') {
        (state.car.repairs || []).forEach(function (rp) { if (rp.id === tx.refId || rp.id === tx.repairId || rp.txId === tx.id) rp.txId = null; });
      }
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
    if (tx.source === 'recurringItem') {
      var riDel = (state.recurringItems || []).filter(function (r) { return r.id === tx.recurringItemId; })[0];
      if (riDel && tx.riPeriod) {
        if (tx.riKind !== 'variable') { riDel.skipped = riDel.skipped || {}; riDel.skipped[tx.riPeriod] = true; }
        if (riDel.recorded && riDel.recorded[tx.riPeriod] && riDel.recorded[tx.riPeriod].txId === tx.id) delete riDel.recorded[tx.riPeriod];
      }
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
    if (v === 'car') setTimeout(function () { if (ui.view === 'car' && !isModalOpen()) maybeShowCarAlerts('tab'); }, 260);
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
      var baseCat = p.category;
      if (!list.some(function (c) { return c.name === baseCat; })) baseCat = list[0].name;
      var cat = baseCat;
      var origMemo = p.memo || '';
      var memo = origMemo;
      var rule = findMerchantRule(p.raw, origMemo);
      var autoMapped = false, ruleId = null;
      if (rule) {
        memo = rule.displayName;
        if (list.some(function (c) { return c.name === rule.category; })) cat = rule.category;
        autoMapped = true; ruleId = rule.id;
      }
      return {
        idx: i, raw: p.raw, cancelled: !!p.cancelled, type: p.type, amount: p.amount, date: p.date, time: p.time,
        category: cat, payment: (function () { var pl = payList(); return pl.some(function (x) { return x.id === p.payment; }) ? p.payment : (pl.some(function (x) { return x.id === 'credit'; }) ? 'credit' : pl[0].id); })(), payLabel: p.payLabel || '', installment: p.installment || 1,
        memo: memo, origMemo: origMemo, origCategory: baseCat, ruleId: ruleId, autoMapped: autoMapped, rulePrompt: false, saveRule: false,
        fuel: !!p.fuel, fuelReg: false, checked: !p.cancelled,
        origPayment: p.payment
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
    if (it.autoMapped) {
      tags += '<span class="badge blue sms-auto-badge">🔄 자동 치환됨</span>';
      tags += '<button type="button" class="mini-btn sms-rule-mini" data-action="sms-rule-edit" data-idx="' + i + '">✏️ 수정</button>';
      tags += '<button type="button" class="mini-btn sms-rule-mini" data-action="sms-rule-disable" data-idx="' + i + '">해제</button>';
      if (it.origMemo) tags += '<span class="badge">원본: ' + esc(it.origMemo) + '</span>';
    } else if (!it.cancelled) {
      tags += '<button type="button" class="mini-btn sms-rule-mini" data-action="sms-rule-toggle" data-idx="' + i + '">⚙ 규칙 저장</button>';
    }
    var rulePromptHtml = '';
    if (it.rulePrompt) {
      var origRaw = it.origMemo || '';
      rulePromptHtml = '<div class="sms-rule-prompt" data-rule-prompt="' + i + '">' +
        '<div class="sms-rule-q">앞으로도 \'<b>' + esc(origRaw) + '</b>\'가 오면 \'<b>' + esc(it.memo) + '</b>\'로 자동 적용할까요?</div>' +
        '<div class="sms-rule-actions">' +
        '<label class="sms-check sms-rule-save"><input type="checkbox" data-sms-idx="' + i + '" data-sms-field="saveRule"' + (it.saveRule ? ' checked' : '') + '><span>규칙 저장 · 카테고리 <b>' + esc(it.category) + '</b></span></label>' +
        '<button type="button" class="btn btn-soft btn-xs" data-action="sms-rule-apply-now" data-idx="' + i + '">지금 규칙 저장</button>' +
        '</div></div>';
    }
    return '<div class="sms-card' + (it.checked ? '' : ' off') + '" data-sms-idx="' + i + '">' +
      '<div class="sms-card-head">' +
        '<label class="sms-check"><input type="checkbox" data-sms-idx="' + i + '" data-sms-field="checked"' + (it.checked ? ' checked' : '') + ' aria-label="이 내역 선택"></label>' +
        '<span class="sms-cat-ico">' + ci.icon + '</span>' +
        '<input class="input sms-memo" type="text" data-sms-idx="' + i + '" data-sms-field="memo" value="' + esc(it.memo) + '" maxlength="60" placeholder="표시 상호명" aria-label="표시 상호명">' +
        '<button type="button" class="mini-btn" data-action="sms-remove" data-idx="' + i + '" aria-label="이 항목 빼기">✕</button>' +
      '</div>' +
      '<div class="sms-tags">' + tags + '</div>' +
      rulePromptHtml +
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
  function rerenderSmsKeepFocus(idx, field) {
    renderSmsResult();
    try {
      var sel = '.sms-card[data-sms-idx="' + idx + '"] [data-sms-field="' + field + '"]';
      var el = document.querySelector(sel);
      if (el) { el.focus(); if (el.setSelectionRange && el.type === 'text') el.setSelectionRange(el.value.length, el.value.length); }
    } catch (e) {}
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
    else if (f === 'memo') {
      it.memo = t.value;
      var orig = String(it.origMemo || '').trim();
      var cur = String(it.memo || '').trim();
      var need = cur !== '' && cur !== orig;
      if (need && !it.rulePrompt) {
        it.rulePrompt = true; it.saveRule = true;
        rerenderSmsKeepFocus(it.idx, 'memo');
        return;
      }
      if (!need && it.rulePrompt && !it.autoMapped) {
        it.rulePrompt = false;
        rerenderSmsKeepFocus(it.idx, 'memo');
        return;
      }
    }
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
    if (f === 'saveRule') { it.saveRule = !!t.checked; return; }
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
    var count = 0, fuelCount = 0, lastDate = '', ruleCount = 0;
    picked.forEach(function (it) {
      /* 수정된 표시 상호명을 규칙으로 저장 (체크된 경우) */
      if (it.rulePrompt && it.saveRule && String(it.memo || '').trim() && String(it.origMemo || '').trim() && String(it.memo).trim() !== String(it.origMemo).trim()) {
        var rr = upsertMerchantRule({ id: it.ruleId, rawPattern: it.origMemo, displayName: it.memo, category: it.category, matchType: 'contains' });
        if (rr) ruleCount++;
      }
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
    var msg = picked.length + '건 등록 완료' + (count > picked.length ? ' · 할부 포함 ' + count + '건 기록' : '') + (fuelCount ? ' · 주유 ' + fuelCount + '건 차계부 연동' : '') + (ruleCount ? ' · 상호명 규칙 ' + ruleCount + '개 저장' : '');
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
      case 'open-recurring-items': openRecurringItemsModal(); break;
      case 'add-recurring-item': openRecurringItemModal(null, el.dataset.kind || 'fixed'); break;
      case 'edit-recurring-item': {
        var riE = (state.recurringItems || []).filter(function (x) { return x.id === el.dataset.id; })[0];
        if (riE) openRecurringItemModal(riE);
        break;
      }
      case 'save-recurring-item': saveRecurringItem(); break;
      case 'delete-recurring-item': deleteRecurringItem(el.dataset.id); break;
      case 'toggle-recurring-item': toggleRecurringItem(el.dataset.id); break;
      case 'ri-record-now': recordRecurringItemNow(el.dataset.id); break;
      case 'ri-enter-amount': openRiEnterModal(el.dataset.id); break;
      case 'save-ri-enter': saveRiEnterAmount(); break;
      case 'open-quick-presets': openQuickPresetsModal(el.dataset.mode || 'list'); break;
      case 'qp-form-add': qpState.showForm = true; qpState.editId = null; renderQuickPresetsModal(); break;
      case 'qp-edit': qpState.showForm = true; qpState.editId = el.dataset.id; renderQuickPresetsModal(); break;
      case 'qp-form-cancel': qpState.showForm = false; qpState.editId = null; renderQuickPresetsModal(); break;
      case 'save-quick-preset': saveQuickPresetForm(); break;
      case 'qp-delete': deleteQuickPreset(el.dataset.id); break;
      case 'qp-move-up': moveQuickPreset(el.dataset.id, -1); break;
      case 'qp-move-down': moveQuickPreset(el.dataset.id, 1); break;
      case 'cons-register': {
        var crg = state.car.consumables.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (crg) openConsDoneModal(crg, { register: true });
        break;
      }
      case 'shop-retry-gps': shopUseGps(); break;
      case 'shop-focus-region': {
        var rg = document.getElementById('shopRegion');
        if (rg) { rg.focus(); try { rg.select(); } catch (e) {} }
        break;
      }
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
      case 'cons-done': {
        var cdone = state.car.consumables.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (cdone) openConsDoneModal(cdone);
        break;
      }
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
        var tplIdx = quickPresetsList().findIndex(function (t) { return t.id === tplId; });
        if (tplIdx >= 0) quickPresetsList().splice(tplIdx, 1);
        saveState(); renderAll(); showToast('빠른 항목을 삭제했어요', '되돌리기', undoLast);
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
      case 'open-inst-calc': openInstCalcModal(); break;
      case 'ic-preset': {
        syncInstCalcInputs();
        var pr = D.CARD_INSTALLMENT_PRESETS.filter(function (x) { return x.id === el.dataset.preset; })[0];
        if (pr) { instCalc.presetId = pr.id; instCalc.rate = pr.rate; }
        renderInstCalcModal();
        break;
      }
      case 'ic-save': saveInstCalcResult(); break;
      case 'ic-to-quick': instCalcToQuick(); break;
      case 'ic-load-sim': {
        var sim = (state.installmentSims || []).filter(function (x) { return x.id === el.dataset.id; })[0];
        if (sim) openInstCalcModal({ name: sim.name, amount: sim.amount, months: sim.months, presetId: sim.presetId, rate: sim.rate, cardId: sim.cardId });
        break;
      }
      case 'ic-del-sim': {
        snapshot();
        state.installmentSims = (state.installmentSims || []).filter(function (x) { return x.id !== el.dataset.id; });
        saveState(); renderInstCalcResult(); renderReportCalcCard();
        showToast('저장된 계산을 삭제했어요', '되돌리기', undoLast);
        break;
      }
      case 'add-merchant-rule': openMerchantRuleModal(null); break;
      case 'edit-merchant-rule': {
        var mrule = (state.merchantRules || []).filter(function (x) { return x.id === el.dataset.id; })[0];
        if (mrule) openMerchantRuleModal(mrule);
        break;
      }
      case 'save-merchant-rule': saveMerchantRuleForm(); break;
      case 'toggle-merchant-rule': {
        var tr = (state.merchantRules || []).filter(function (x) { return x.id === el.dataset.id; })[0];
        if (tr) { snapshot(); tr.enabled = !tr.enabled; tr.updatedAt = new Date().toISOString(); saveState(); renderAll(); showToast('상호명 규칙을 ' + (tr.enabled ? '켰어요' : '꺼요') + ' · ' + tr.rawPattern, '되돌리기', undoLast); }
        break;
      }
      case 'delete-merchant-rule': deleteMerchantRule(el.dataset.id); break;
      case 'delete-merchant-rule-from-modal': { var did = el.dataset.id; closeModal(); deleteMerchantRule(did); break; }
      case 'sms-rule-toggle': {
        var si1 = smsState.items[Number(el.dataset.idx)];
        if (si1) {
          var mi1 = document.querySelector('.sms-card[data-sms-idx="' + si1.idx + '"] [data-sms-field="memo"]');
          if (mi1) si1.memo = mi1.value;
          si1.rulePrompt = !si1.rulePrompt; if (si1.rulePrompt) si1.saveRule = true;
          renderSmsResult();
        }
        break;
      }
      case 'sms-rule-edit': {
        var si2 = smsState.items[Number(el.dataset.idx)];
        if (si2) { si2.rulePrompt = true; si2.saveRule = true; renderSmsResult(); var mi2 = document.querySelector('.sms-card[data-sms-idx="' + si2.idx + '"] [data-sms-field="memo"]'); if (mi2) mi2.focus(); }
        break;
      }
      case 'sms-rule-disable': {
        var si3 = smsState.items[Number(el.dataset.idx)];
        if (si3) {
          var dr = si3.ruleId ? state.merchantRules.filter(function (x) { return x.id === si3.ruleId; })[0] : findMerchantRule(si3.raw, si3.origMemo);
          if (dr) { snapshot(); dr.enabled = false; dr.updatedAt = new Date().toISOString(); saveState(); }
          si3.memo = si3.origMemo; si3.category = si3.origCategory || autoSmsCategory(si3.origMemo, si3.type);
          si3.autoMapped = false; si3.ruleId = null; si3.rulePrompt = false;
          renderSmsResult(); renderSettings();
          showToast('자동 치환을 해제했어요 · 설정에서 다시 켤 수 있어요');
        }
        break;
      }
      case 'sms-rule-apply-now': {
        var si4 = smsState.items[Number(el.dataset.idx)];
        if (si4) {
          var mi4 = document.querySelector('.sms-card[data-sms-idx="' + si4.idx + '"] [data-sms-field="memo"]');
          if (mi4) si4.memo = mi4.value;
          if (!String(si4.memo || '').trim() || !String(si4.origMemo || '').trim()) { showToast('원본 상호명과 표시 상호명을 확인해 주세요'); break; }
          snapshot();
          var nr = upsertMerchantRule({ id: si4.ruleId, rawPattern: si4.origMemo, displayName: si4.memo, category: si4.category, matchType: 'contains' });
          if (nr) { saveState(); si4.ruleId = nr.id; si4.autoMapped = true; si4.rulePrompt = false; renderSmsResult(); renderSettings(); showToast("앞으로 '" + si4.origMemo + "' → '" + si4.memo + "' 자동 적용 규칙을 저장했어요", '되돌리기', undoLast); }
        }
        break;
      }
      case 'open-cons-history': {
        var hc = state.car.consumables.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (hc) openConsHistoryModal(hc);
        break;
      }
      case 'open-service-timeline': openServiceTimelineModal(); break;
      case 'tl-group': {
        tlState.group = el.dataset.group || 'all';
        document.querySelectorAll('#tlGroups [data-action="tl-group"]').forEach(function (b) { b.classList.toggle('on', b.dataset.group === tlState.group); });
        renderTimelineList();
        break;
      }
      case 'cons-group-filter': {
        ui.consGroup = el.dataset.group || 'all';
        renderCar();
        break;
      }
      case 'open-interval-ref': openIntervalRefModal(); break;
      case 'car-alert-cons-done': {
        var ac = state.car.consumables.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (ac) openConsDoneModal(ac);
        break;
      }
      case 'car-alert-snooze': {
        state.car.notifSnoozeDate = todayStr();
        saveState(); closeModal();
        showToast('오늘 하루는 정비·교체 알림을 보여드리지 않을게요');
        break;
      }
      case 'cpf-powertrain': {
        var draft1 = readCarProfileForm();
        draft1.powertrain = el.dataset.pt;
        draft1.fuelType = D.powertrainInfo(draft1.powertrain).fuelType;
        openCarProfileModal(draft1);
        break;
      }
      case 'cpf-apply-replace': applyCarProfileDraft(carProfileDraft, true); break;
      case 'cpf-apply-keep': applyCarProfileDraft(carProfileDraft, false); break;
      case 'cpf-apply-cancel': openCarProfileModal(carProfileDraft); break;
      case 'shop-part': {
        var regEl0 = document.getElementById('shopRegion'); var cusEl0 = document.getElementById('shopCustom');
        if (regEl0) shopState.region = regEl0.value;
        if (cusEl0) shopState.custom = cusEl0.value;
        shopState.part = el.dataset.part || '엔진오일';
        renderShopFinderBody();
        break;
      }
      case 'shop-gps': {
        var regEl1 = document.getElementById('shopRegion'); var cusEl1 = document.getElementById('shopCustom');
        if (regEl1) shopState.region = regEl1.value;
        if (cusEl1) shopState.custom = cusEl1.value;
        shopUseGps();
        break;
      }
      case 'open-shop-finder': openShopFinder(el.dataset.part || null); break;
      case 'ref-edit-consumable': {
        var rn = el.dataset.name || '';
        var rc = ensureConsumableByName(rn);
        if (rc) openConsumableModal(rc);
        break;
      }
      case 'restore-consumable-default': restoreConsumableDefault(el.dataset.id); break;
      case 'restore-all-consumable-defaults': restoreAllConsumableDefaults(); break;
      case 'car-quick-parse': parseCarQuickAndPreview(); break;
      case 'car-quick-clear': clearCarQuick(); break;
      case 'car-quick-save': saveCarQuick(); break;
      case 'save-cons-done': saveConsDone(); break;
      case 'edit-inspection': openInspectionModal(); break;
      case 'save-inspection': saveInspection(); break;
      case 'check-section': ui.checkSection = el.dataset.section === 'repairs' ? 'repairs' : 'checklist'; renderCar(); break;
      case 'check-cat': ui.checkCat = el.dataset.cat || 'all'; renderCar(); break;
      case 'chk-status': setCheckStatus(el.dataset.id, el.dataset.status); break;
      case 'check-reset': {
        openConfirm({
          title: '점검표 초기화', message: '모든 항목의 점검 상태와 메모를 <b>미점검</b>으로 되돌릴까요?', confirmLabel: '초기화', danger: true,
          onConfirm: function () { snapshot(); state.car.checklist = {}; saveState(); closeModal(); renderCar(); showToast('점검표를 전체 미점검으로 초기화했어요', '되돌리기', undoLast); }
        });
        break;
      }
      case 'repair-new': openRepairModal(null, null); break;
      case 'repair-from-check': {
        var rchk = D.checkItemById(el.dataset.id);
        if (rchk) openRepairModal(null, { item: rchk.name, cat: rchk.cat, odometer: Number(state.car.odometer) || 0 });
        break;
      }
      case 'repair-from-consumable': {
        var rcons = state.car.consumables.filter(function (x) { return x.id === el.dataset.id; })[0];
        if (rcons) openRepairModal(null, { item: rcons.name, cat: D.checkCategoryForConsumable(rcons.name), odometer: Number(state.car.odometer) || 0 });
        break;
      }
      case 'edit-repair': {
        var erp = (state.car.repairs || []).filter(function (x) { return x.id === el.dataset.id; })[0];
        if (erp) openRepairModal(erp);
        break;
      }
      case 'save-repair': saveRepair(); break;
      case 'delete-repair': requestDeleteRepair(el.dataset.id); break;
      case 'repair-cat': {
        ui.repairCat = el.dataset.cat || 'all';
        document.querySelectorAll('#repairCats [data-action="repair-cat"]').forEach(function (b) { b.classList.toggle('on', b.dataset.cat === ui.repairCat); });
        renderRepairsList();
        break;
      }
      case 'toggle-major': {
        var mid = el.dataset.major;
        var mItem = el.closest('.major-item');
        var mOpen = mItem ? mItem.classList.contains('open') : false;
        ui.majorOpen[mid] = !mOpen;
        if (mItem) {
          mItem.classList.toggle('open', !mOpen);
          var mBody = mItem.querySelector('.major-sub');
          if (mBody) mBody.classList.toggle('hidden', mOpen);
          var mBtn = mItem.querySelector('.major-row');
          if (mBtn) mBtn.setAttribute('aria-expanded', String(!mOpen));
        }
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
      } else if (t.id === 'icName' || t.id === 'icAmount' || t.id === 'icRate') {
        syncInstCalcInputs();
        if (t.id === 'icRate') {
          instCalc.presetId = 'custom';
          document.querySelectorAll('#icPresets [data-preset]').forEach(function (b) { b.classList.toggle('on', b.dataset.preset === 'custom'); });
        }
        renderInstCalcResult();
      } else if (t.id === 'cdKm') {
        updateConsDonePreview();
      } else if (t.id === 'shopRegion') {
        shopState.region = t.value; shopRefreshLinks();
      } else if (t.id === 'shopCustom') {
        shopState.custom = t.value; shopRefreshLinks();
      } else if (t.id === 'tlSearch') {
        tlState.search = t.value; renderTimelineList();
      } else if (t.id === 'carQuickText') {
        carQuick.text = t.value; scheduleCarQuickParse();
      } else if (t.id === 'cqKm' || t.id === 'cqAmount') {
        updateCarQuickNext();
      } else if (t.dataset && t.dataset.chkMemo) {
        saveCheckMemo(t.dataset.chkMemo, t.value);
      } else if (t.id === 'repairSearch') {
        ui.repairSearch = t.value; renderRepairsList();
      } else if (t.id === 'rpParts' || t.id === 'rpLabor') {
        var rpc = Math.round(U.num((document.getElementById('rpParts') || {}).value));
        var rlc = Math.round(U.num((document.getElementById('rpLabor') || {}).value));
        var rcostEl = document.getElementById('rpCost');
        if (rcostEl) rcostEl.value = (rpc + rlc) > 0 ? String(rpc + rlc) : '';
        updateRepairPreview();
      } else if (t.id === 'rpCost' || t.id === 'rpItem') {
        updateRepairPreview();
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
      else if (t.id === 'qpType') {
        var qtype = t.value === 'income' ? 'income' : 'expense';
        var qcat = document.getElementById('qpCat');
        if (qcat) {
          var prevCat = qcat.value;
          qcat.innerHTML = D.CATEGORIES[qtype].map(function (c) { return '<option value="' + esc(c.name) + '">' + c.icon + ' ' + esc(c.name) + '</option>'; }).join('');
          if (D.CATEGORIES[qtype].some(function (c) { return c.name === prevCat; })) qcat.value = prevCat;
        }
        var qpay = document.getElementById('qpPay');
        if (qpay) qpay.value = qtype === 'income' ? 'account' : 'credit';
      }
      else if (t.id === 'riKind') {
        var isFixedK = t.value !== 'variable';
        var aw = document.getElementById('riAutoWrap'); if (aw) aw.classList.toggle('hidden', !isFixedK);
        var al = document.getElementById('riAmountLabel'); if (al) al.textContent = isFixedK ? '금액(원)' : '참고 예상액(원, 선택)';
        var kh = document.getElementById('riKindHint');
        if (kh) kh.textContent = isFixedK ? '결제일이 지나면 그 달에 한 번 자동 기록되고, 결제일 전에는 예정 금액으로 남은 자유 생활비에서 미리 빼 둬요.' : '가짜 금액을 자동 기록하지 않아요. 이번 달 「입력 대기」에 뜨면 실제 금액을 입력해 등록하세요. 참고 예상액은 미입력 동안 자유 생활비 예상에만 쓰여요.';
      }
      else if (t.id === 'monthlyBudgetInput') {
        var mbv = Math.round(U.num(t.value));
        var hint = document.getElementById('mbHint');
        if (hint) hint.innerHTML = '<b>' + U.fmt(Math.max(0, mbv)) + '원</b> 저장 후 고정 자동이체·변동 정기 지출·일반 지출을 빼고 실제 남은 자유 생활비를 계산해 드려요.';
      }
      else if (t.id === 'restoreFile') handleRestoreFile(t.files && t.files[0]);
      else if (t.id === 'icAmount') {
        var amt = Math.round(U.num(t.value));
        t.value = amt ? U.fmt(amt) : '';
        syncInstCalcInputs(); renderInstCalcResult();
      }
      else if (t.id === 'icMonths' || t.id === 'icCard') { syncInstCalcInputs(); renderInstCalcResult(); }
      else if (t.id === 'cdDate') updateConsDonePreview();
      else if (t.dataset && t.dataset.chkMemo) saveState();
      else if (t.id === 'rpCat' || t.id === 'rpLedger') updateRepairPreview();
      else if (t.id === 'shopRegion') { shopState.region = t.value; shopRefreshLinks(); }
      else if (t.id === 'cqCons' || t.id === 'cqRotation') { updateCarQuickNext(); }
      else if (t.id === 'cqAmount') { var cqa = Math.round(U.num(t.value)); t.value = cqa ? U.fmt(cqa) : ''; updateCarQuickNext(); }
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
      if (sessionStorage.getItem('moneyapp.alertsShown') !== today) {
        var alerts = getAlerts();
        if (alerts.length) {
          openAlertsModal();
          sessionStorage.setItem('moneyapp.alertsShown', today);
          return;
        }
        sessionStorage.setItem('moneyapp.alertsShown', today);
      }
    } catch (e) {}
    maybeShowCarAlerts('boot');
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
        isFixedTx: isFixedTx, paydayVal: paydayVal,
        monthlyDrivingKm: monthlyDrivingKm, instCalcParams: instCalcParams, instCalcBreakdown: instCalcBreakdown,
        paceFrom: paceFrom, budgetPace: budgetPace, getPaceAlerts: getPaceAlerts, majorStats: majorStats,
        freeBudgetStats: freeBudgetStats, recurringItemPending: recurringItemPending, autoRegisterFixedRecurringItems: autoRegisterFixedRecurringItems
      },
      quickPresets: { open: openQuickPresetsModal },
      instCalc: { open: openInstCalcModal, params: instCalcParams },
      car: {
        dueItems: carDueItems, showAlert: openCarAlertModal, maybeShowAlert: maybeShowCarAlerts,
        historyFor: consHistoryFor, openHistory: openConsHistoryModal, openTimeline: openServiceTimelineModal,
        monthlyDrivingKm: monthlyDrivingKm, timelineRecords: timelineRecords,
        inspectionStatus: inspectionStatus, openInspection: openInspectionModal,
        checkItemsFor: function (pt, cat) { return D.checkItemsForPowertrain(pt || state.car.powertrain, cat); },
        openRepair: openRepairModal, repairs: function () { return state.car.repairs; }, linkedTxs: repairLinkedTxs,
        checkStatusOf: checkStatusOf
      },
      shop: { open: openShopFinder, state: function () { return shopState; } },
      rules: { find: findMerchantRule },
      version: '3.3.0'
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
