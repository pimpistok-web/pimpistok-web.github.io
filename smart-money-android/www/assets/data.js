/* ============================================================
   스마트 가계부 · 차계부 올인원 — 데이터 모듈
   상수(카테고리·결제수단·유종·소모품), 날짜 유틸, 기본 상태, 예시 데이터
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 날짜 유틸 (로컬 시간 기준) ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseYmd(s) {
    var p = String(s || '').split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2] || 1));
  }
  function todayYmd() { return ymd(new Date()); }
  function daysInMonth(y, m) { return new Date(y, m + 1, 0).getDate(); } // m: 0-based
  function safeDate(y, m, d) { return new Date(y, m, Math.min(Math.max(1, d), daysInMonth(y, m))); }
  function addDays(s, n) { var d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }
  function addMonths(s, n) {
    var d = parseYmd(s);
    var day = d.getDate();
    var first = new Date(d.getFullYear(), d.getMonth() + n, 1);
    return ymd(new Date(first.getFullYear(), first.getMonth(), Math.min(day, daysInMonth(first.getFullYear(), first.getMonth()))));
  }
  function diffDays(a, b) { // a - b (일)
    var da = parseYmd(a), db = parseYmd(b);
    return Math.round((da - db) / 86400000);
  }
  function monthKeyOf(s) { return String(s).slice(0, 7); }
  function ym(y, m) { return y + '-' + pad(m + 1); }
  function monthAdd(key, n) {
    var p = key.split('-'); var d = new Date(Number(p[0]), Number(p[1]) - 1 + n, 1);
    return ym(d.getFullYear(), d.getMonth());
  }
  function monthLabel(key) { var p = key.split('-'); return Number(p[0]) + '년 ' + Number(p[1]) + '월'; }
  function dateKo(s) {
    var d = parseYmd(s); var wd = ['일', '월', '화', '수', '목', '금', '토'][d.getDay()];
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + wd + ')';
  }
  function dateShort(s) {
    var d = parseYmd(s); return (d.getMonth() + 1) + '/' + d.getDate();
  }
  function weekdayShort(s) { return ['일', '월', '화', '수', '목', '금', '토'][parseYmd(s).getDay()]; }
  function uid() { return Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^0-9.-]/g, '')); return isFinite(n) ? n : 0; }
  function won(n) { return Math.round(num(n)).toLocaleString('ko-KR') + '원'; }
  function fmt(n) { return Math.round(num(n)).toLocaleString('ko-KR'); }
  function compactWon(n) {
    n = Math.abs(Math.round(num(n)));
    if (n >= 100000000) return (n / 100000000).toFixed(n % 100000000 === 0 ? 0 : 1).replace(/\.0$/, '') + '억';
    if (n >= 10000) return (n / 10000).toFixed(n % 10000 === 0 ? 0 : 1).replace(/\.0$/, '') + '만';
    return fmt(n);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- 정산 주기(월급일) 유틸 ----------
     payday = 1 이면 달력 월(1일~말일).
     payday = 25 이면 key 'YYYY-MM' 기간 = 전월 25일 ~ 당월 24일 (그 달에 끝나는 정산월). */
  function clampPayday(p) {
    p = Math.round(Number(p) || 1);
    return Math.max(1, Math.min(28, p));
  }
  function periodKeyOf(dateStr, payday) {
    payday = clampPayday(payday);
    var mk = monthKeyOf(dateStr);
    if (payday <= 1) return mk;
    var day = Number(String(dateStr).slice(8, 10)) || 1;
    return day < payday ? mk : monthAdd(mk, 1);
  }
  function periodRange(key, payday) {
    payday = clampPayday(payday);
    var p = String(key).split('-'); var y = Number(p[0]), m = Number(p[1]) - 1;
    if (payday <= 1) {
      return { start: ymd(new Date(y, m, 1)), end: ymd(new Date(y, m, daysInMonth(y, m))) };
    }
    return {
      start: ymd(safeDate(y, m - 1, payday)),
      end: ymd(safeDate(y, m, payday - 1))
    };
  }

  var U = {
    pad: pad, ymd: ymd, parseYmd: parseYmd, todayYmd: todayYmd, daysInMonth: daysInMonth,
    safeDate: safeDate, addDays: addDays, addMonths: addMonths, diffDays: diffDays,
    monthKeyOf: monthKeyOf, ym: ym, monthAdd: monthAdd, monthLabel: monthLabel,
    dateKo: dateKo, dateShort: dateShort, weekdayShort: weekdayShort, uid: uid,
    num: num, won: won, fmt: fmt, compactWon: compactWon, esc: esc,
    clampPayday: clampPayday, periodKeyOf: periodKeyOf, periodRange: periodRange
  };

  /* ---------- 카테고리 ---------- */
  var CATEGORIES = {
    expense: [
      { name: '식비', icon: '🍚', color: '#f97316' },
      { name: '외식', icon: '🍽️', color: '#ef4444' },
      { name: '카페', icon: '☕', color: '#a855f7' },
      { name: '마트', icon: '🛒', color: '#22c55e' },
      { name: '교통/차량', icon: '🚗', color: '#3b82f6' },
      { name: '주거/통신', icon: '🏠', color: '#0ea5e9' },
      { name: '쇼핑', icon: '🛍️', color: '#ec4899' },
      { name: '건강', icon: '💊', color: '#14b8a6' },
      { name: '문화', icon: '🎬', color: '#f59e0b' },
      { name: '교육', icon: '📚', color: '#6366f1' },
      { name: '경조사', icon: '🎁', color: '#e11d48' },
      { name: '기타', icon: '📦', color: '#64748b' }
    ],
    income: [
      { name: '급여', icon: '💼', color: '#16a34a' },
      { name: '부수입', icon: '💰', color: '#0d9488' },
      { name: '금융수입', icon: '📈', color: '#2563eb' },
      { name: '중고판매', icon: '🏷️', color: '#7c3aed' },
      { name: '기타수입', icon: '✨', color: '#65a30d' }
    ],
    transfer: [
      { name: '저축/투자', icon: '🏦', color: '#4f46e5' },
      { name: '카드대금', icon: '💳', color: '#0891b2' },
      { name: '계좌이체', icon: '🔁', color: '#64748b' }
    ]
  };

  var PAYMENTS = [
    { id: 'credit', name: '신용카드', short: '신용', kind: 'credit', icon: '💳' },
    { id: 'debit', name: '체크카드', short: '체크', kind: 'debit', icon: '💳' },
    { id: 'cash', name: '현금', short: '현금', kind: 'cash', icon: '💵' },
    { id: 'account', name: '계좌', short: '계좌', kind: 'account', icon: '🏦' }
  ];

  var PAYMENT_KINDS = [
    { id: 'credit', name: '신용카드', icon: '💳' },
    { id: 'debit', name: '체크카드', icon: '💳' },
    { id: 'account', name: '은행 계좌', icon: '🏦' },
    { id: 'cash', name: '현금', icon: '💵' },
    { id: 'prepaid', name: '선불·간편결제', icon: '📱' }
  ];

  /* 자동으로 고정비로 분류하는 카테고리 (반복 고정지출·할부는 별도로 자동 고정 처리) */
  var FIXED_CATS = ['주거/통신', '교육'];

  /* 소비 만족도(충동소비 체크) 태그 */
  var MOODS = [
    { id: 'good', name: '만족', icon: '😊' },
    { id: 'neutral', name: '보통', icon: '😐' },
    { id: 'regret', name: '후회', icon: '😣' }
  ];

  var FUEL_TYPES = {
    gasoline: { id: 'gasoline', name: '휘발유', icon: '⛽', unit: 'L', priceUnit: '원/L', fillLabel: '주유' },
    diesel: { id: 'diesel', name: '경유', icon: '⛽', unit: 'L', priceUnit: '원/L', fillLabel: '주유' },
    lpg: { id: 'lpg', name: 'LPG', icon: '⛽', unit: 'L', priceUnit: '원/L', fillLabel: '충전' },
    hybrid: { id: 'hybrid', name: '하이브리드', icon: '⛽', unit: 'L', priceUnit: '원/L', fillLabel: '주유' },
    electric: { id: 'electric', name: '전기', icon: '⚡', unit: 'kWh', priceUnit: '원/kWh', fillLabel: '충전' },
    hydrogen: { id: 'hydrogen', name: '수소', icon: '💠', unit: 'kg', priceUnit: '원/kg', fillLabel: '수소 충전' }
  };

  var SERVICE_KINDS = [
    { id: 'maintenance', name: '정비', icon: '🔧' },
    { id: 'wash', name: '세차', icon: '🧽' },
    { id: 'toll', name: '통행료', icon: '🛣️' },
    { id: 'parking', name: '주차비', icon: '🅿️' },
    { id: 'tax', name: '자동차세', icon: '🧾' },
    { id: 'insurance', name: '보험', icon: '🛡️' },
    { id: 'other', name: '기타', icon: '📌' }
  ];

  var RECURRING_TYPES = [
    { id: 'fixed', name: '고정지출', icon: '🏠' },
    { id: 'subscription', name: '구독', icon: '📺' },
    { id: 'tax', name: '세금', icon: '🧾' },
    { id: 'insurance', name: '보험', icon: '🛡️' },
    { id: 'other', name: '기타', icon: '📌' }
  ];

  /* ---------- 차종(파워트레인) 5종 & 차종별 맞춤 교체주기 ---------- */
  var POWERTRAINS = {
    gasoline: {
      id: 'gasoline', name: '가솔린', icon: '⛽', fuelType: 'gasoline', desc: '휘발유 내연기관',
      defaults: [
        { name: '엔진오일 · 오일필터', icon: '🛢️', intervalKm: 7500, intervalMonths: 6, note: '최소·보수적 기준 · 가혹 조건 7,500km / 통상 10,000~15,000km 참고' },
        { name: '에어클리너', icon: '🌬️', intervalKm: 30000, intervalMonths: 24, note: '매 10,000km 점검 · 40,000km 교체 → 평균 30,000km·24개월' },
        { name: '에어컨 필터', icon: '🍃', intervalKm: 15000, intervalMonths: 12, note: '공조 필터 · 15,000km 또는 12개월' },
        { name: '브레이크액', icon: '🧪', intervalKm: 40000, intervalMonths: 24, note: '현대·기아 50,000km · 타사 40,000~45,000km / 2년 참고 → 평균 40,000km·24개월' },
        { name: '점화플러그', icon: '⚡', intervalKm: 70000, intervalMonths: 0, note: '터보 70,000km · 2.0 자연흡기 165,000km' },
        { name: '미션오일', icon: '⚙️', intervalKm: 90000, intervalMonths: 60, note: '설명서: 통상 무점검·무교체 · 가혹 조건 100,000km(DCT 120,000km) 참고 → 평균 90,000km' },
        { name: '냉각수', icon: '🧊', intervalKm: 40000, intervalMonths: 24, note: '최초 200,000km·10년, 교체 후 매 40,000km·2년' },
        { name: '구동벨트 (알터네이터·에어컨)', icon: '🔗', intervalKm: 80000, intervalMonths: 48, note: '디젤 80,000km · 가솔린 90,000km 점검 기준 · 마모/균열 시 교체' },
        { name: '타이어 위치교환 (앞↔뒤)', icon: '🛞', intervalKm: 15000, intervalMonths: 12, note: '설명서 10,000km·12개월 / 타이어 매장 권장 4개 교체 후 15,000km' },
        { name: '타이어 교체 (4개/전·후)', icon: '🛞', intervalKm: 50000, intervalMonths: 60, note: '마모 한계 1.6mm · 통상 40,000~60,000km / 5~6년' },
        { name: '브레이크 패드', icon: '🛑', intervalKm: 40000, intervalMonths: 36, note: '설명서: 매 10,000km 점검 · 상태 따라 교체 (통상 30,000~50,000km)' },
        { name: '12V 배터리', icon: '🔋', intervalKm: 50000, intervalMonths: 48, note: '통상 3~5년 교체 · 12개월마다 상태 점검' }
      ]
    },
    diesel: {
      id: 'diesel', name: '디젤', icon: '🛢️', fuelType: 'diesel', desc: '경유 내연기관',
      defaults: [
        { name: '엔진오일 · 오일필터', icon: '🛢️', intervalKm: 10000, intervalMonths: 6, note: '최소·보수적 기준 · 가혹 조건 10,000km / 통상 15,000~20,000km 참고' },
        { name: '연료필터', icon: '⛽', intervalKm: 45000, intervalMonths: 36, note: '30,000km 점검 · 60,000km 교체 → 평균 45,000km·36개월' },
        { name: '요소수(SCR)', icon: '💧', intervalKm: 0, intervalMonths: 0, note: '부족 경고 시 즉시 보충 · 통상 10,000km당 8~10L' },
        { name: 'DPF 점검', icon: '🌫️', intervalKm: 0, intervalMonths: 0, note: '정기 교체 없음 · 경고등 점등·출력 저하 시 점검/클리닝' },
        { name: '에어클리너', icon: '🌬️', intervalKm: 30000, intervalMonths: 24, note: '매 10,000km 점검 · 40,000km 교체 → 평균 30,000km·24개월' },
        { name: '에어컨 필터', icon: '🍃', intervalKm: 15000, intervalMonths: 12, note: '공조 필터 · 15,000km 또는 12개월' },
        { name: '브레이크액', icon: '🧪', intervalKm: 40000, intervalMonths: 24, note: '현대·기아 50,000km · 타사 40,000~45,000km / 2년 참고 → 평균 40,000km·24개월' },
        { name: '미션오일', icon: '⚙️', intervalKm: 90000, intervalMonths: 60, note: '설명서: 통상 무점검·무교체 · 가혹 조건 100,000km(DCT 120,000km) 참고 → 평균 90,000km' },
        { name: '냉각수', icon: '🧊', intervalKm: 40000, intervalMonths: 24, note: '최초 200,000km·10년, 교체 후 매 40,000km·2년' },
        { name: '구동벨트 (알터네이터·에어컨)', icon: '🔗', intervalKm: 80000, intervalMonths: 48, note: '디젤 80,000km · 가솔린 90,000km 점검 기준 · 마모/균열 시 교체' },
        { name: '타이밍벨트 시스템 (워터펌프 포함)', icon: '⛓️', intervalKm: 120000, intervalMonths: 0, note: '벨트 방식 120,000km 점검 · 240,000km 교체 (체인 방식은 점검 위주)' },
        { name: '타이어 위치교환 (앞↔뒤)', icon: '🛞', intervalKm: 15000, intervalMonths: 12, note: '설명서 10,000km·12개월 / 타이어 매장 권장 4개 교체 후 15,000km' },
        { name: '타이어 교체 (4개/전·후)', icon: '🛞', intervalKm: 50000, intervalMonths: 60, note: '마모 한계 1.6mm · 통상 40,000~60,000km / 5~6년' },
        { name: '브레이크 패드', icon: '🛑', intervalKm: 40000, intervalMonths: 36, note: '설명서: 매 10,000km 점검 · 상태 따라 교체' },
        { name: '12V 배터리', icon: '🔋', intervalKm: 50000, intervalMonths: 48, note: '통상 3~5년 교체 · 12개월마다 상태 점검' }
      ]
    },
    hybrid: {
      id: 'hybrid', name: '하이브리드', icon: '🔋', fuelType: 'hybrid', desc: '엔진 + 전동 모터',
      defaults: [
        { name: '엔진오일 · 오일필터', icon: '🛢️', intervalKm: 7500, intervalMonths: 6, note: '최소·보수적 기준 · 가혹 조건 7,500km / 통상 10,000~15,000km 참고 (하이브리드)' },
        { name: 'HSG 구동벨트', icon: '🔗', intervalKm: 80000, intervalMonths: 48, note: '통상 105,000km·48개월 · 가혹 조건 50,000km 참고 → 보수적 평균 80,000km·48개월' },
        { name: '점화플러그', icon: '⚡', intervalKm: 100000, intervalMonths: 0, note: '터보 70,000km · 자연흡기/2.0 HEV 165,000km → 보수적 평균 100,000km' },
        { name: '하이브리드 배터리 냉각팬 필터', icon: '❄️', intervalKm: 30000, intervalMonths: 24, note: '고전압 배터리 냉각 덕트 · 설명서 수시 청소, 정비소 권장 30,000km' },
        { name: '엔진 냉각수', icon: '🧊', intervalKm: 40000, intervalMonths: 24, note: '최초 200,000km·10년, 교체 후 40,000km·2년' },
        { name: '인버터 냉각수', icon: '⚡', intervalKm: 40000, intervalMonths: 24, note: '설명서 냉각수 주기 적용 (최초 200,000km·10년, 이후 40,000km·2년)' },
        { name: '에어클리너', icon: '🌬️', intervalKm: 30000, intervalMonths: 24, note: '매 10,000km 점검 · 40,000km 교체 → 평균 30,000km·24개월' },
        { name: '에어컨 필터', icon: '🍃', intervalKm: 15000, intervalMonths: 12, note: '공조 필터 · 15,000km 또는 12개월' },
        { name: '브레이크액', icon: '🧪', intervalKm: 40000, intervalMonths: 24, note: '현대·기아 50,000km · 타사 40,000~45,000km / 2년 참고 → 평균 40,000km·24개월' },
        { name: '미션오일', icon: '⚙️', intervalKm: 90000, intervalMonths: 60, note: '설명서: 통상 무점검·무교체 · 가혹 조건 100,000km(DCT 120,000km) 참고 → 평균 90,000km' },
        { name: '타이어 위치교환 (앞↔뒤)', icon: '🛞', intervalKm: 15000, intervalMonths: 12, note: '설명서 10,000km·12개월 / 타이어 매장 권장 4개 교체 후 15,000km' },
        { name: '타이어 교체 (4개/전·후)', icon: '🛞', intervalKm: 50000, intervalMonths: 60, note: '마모 한계 1.6mm · 통상 40,000~60,000km / 5~6년' },
        { name: '브레이크 패드', icon: '🛑', intervalKm: 40000, intervalMonths: 36, note: '설명서: 매 10,000km 점검 · 회생제동으로 긴 주기' },
        { name: '12V 보조배터리', icon: '🔋', intervalKm: 50000, intervalMonths: 48, note: '통상 3~5년 교체 · 12개월마다 상태 점검' }
      ]
    },
    electric: {
      id: 'electric', name: '전기', icon: '⚡', fuelType: 'electric', desc: '순수 전기 (EV)',
      defaults: [
        { name: '감속기 오일', icon: '⚙️', intervalKm: 80000, intervalMonths: 60, note: '현대·기아 60,000/120,000km 점검·가혹 120,000km 교체 · 타사 EV 40,000km → 평균 80,000km' },
        { name: '에어컨 필터', icon: '🍃', intervalKm: 15000, intervalMonths: 12, note: '공조 필터 · 15,000km 또는 12개월' },
        { name: '브레이크액', icon: '🧪', intervalKm: 40000, intervalMonths: 24, note: '현대·기아 50,000km · 타사 40,000~45,000km / 2년 참고 → 평균 40,000km·24개월' },
        { name: '타이어 위치교환 (앞↔뒤)', icon: '🛞', intervalKm: 15000, intervalMonths: 12, note: '설명서 10,000km·12개월 / 타이어 매장 권장 4개 교체 후 15,000km' },
        { name: '타이어 교체 (4개/전·후)', icon: '🛞', intervalKm: 40000, intervalMonths: 48, note: '마모 한계 1.6mm · 전기차 중량으로 통상 30,000~40,000km' },
        { name: '브레이크 패드', icon: '🛑', intervalKm: 80000, intervalMonths: 60, note: '설명서: 매 10,000km 점검 · 회생제동으로 교체 주기 김' },
        { name: '12V 보조배터리', icon: '🔋', intervalKm: 50000, intervalMonths: 48, note: '통상 3~5년 교체 · 12개월마다 상태 점검' },
        { name: '냉각수(저전도성)', icon: '🧊', intervalKm: 40000, intervalMonths: 24, note: '최초 200,000km·10년, 교체 후 40,000km·2년 · 전용 냉각수(서비스센터)' },
        { name: '하부 · 충전포트 점검', icon: '🔌', intervalKm: 20000, intervalMonths: 12, note: 'EV 안심 점검 12개월 · 하체·충전구 상태' }
      ]
    },
    hydrogen: {
      id: 'hydrogen', name: '수소', icon: '💠', fuelType: 'hydrogen', desc: '수소연료전지 (FCEV)',
      defaults: [
        { name: '스택 공기 필터', icon: '🌬️', intervalKm: 20000, intervalMonths: 0, note: '연료전지 스택 공기 필터 · 매 10,000km 점검 · 20,000km 교체' },
        { name: '이온 필터', icon: '💧', intervalKm: 60000, intervalMonths: 36, note: '연료전지 냉각수 이온 필터 · 60,000km 또는 36개월' },
        { name: '저전도성 냉각수', icon: '🧊', intervalKm: 60000, intervalMonths: 36, note: '연료전지 스택 냉각수 · 60,000km 또는 36개월' },
        { name: '구동모터 냉각수', icon: '🧊', intervalKm: 40000, intervalMonths: 24, note: '최초 200,000km·10년, 이후 40,000km·2년' },
        { name: '수소 센서 점검', icon: '📡', intervalKm: 20000, intervalMonths: 0, note: '수소 센서 · 매 20,000km 점검' },
        { name: '에어컨 필터', icon: '🍃', intervalKm: 15000, intervalMonths: 12, note: '공조 필터 · 15,000km 또는 12개월' },
        { name: '브레이크액', icon: '🧪', intervalKm: 40000, intervalMonths: 24, note: '현대·기아 50,000km · 타사 40,000~45,000km / 2년 참고 → 평균 40,000km·24개월' },
        { name: '감속기 오일', icon: '⚙️', intervalKm: 80000, intervalMonths: 60, note: '현대·기아 60,000/120,000km 점검·가혹 120,000km 교체 · 타사 EV 40,000km → 평균 80,000km' },
        { name: '타이어 위치교환 (앞↔뒤)', icon: '🛞', intervalKm: 15000, intervalMonths: 12, note: '설명서 10,000km·12개월 / 타이어 매장 권장 4개 교체 후 15,000km' },
        { name: '타이어 교체 (4개/전·후)', icon: '🛞', intervalKm: 40000, intervalMonths: 48, note: '마모 한계 1.6mm · 통상 30,000~40,000km' },
        { name: '브레이크 패드', icon: '🛑', intervalKm: 80000, intervalMonths: 60, note: '설명서: 매 10,000km 점검 · 회생제동으로 교체 주기 김' },
        { name: '12V 보조배터리', icon: '🔋', intervalKm: 50000, intervalMonths: 48, note: '통상 3~5년 교체 · 12개월마다 상태 점검' },
        { name: '수소탱크 · 고압밸브 정기점검', icon: '🔐', intervalKm: 10000, intervalMonths: 24, note: '수소 시스템 누출 점검 매 10,000km · 수소용기 법정 정기검사 주기 확인' }
      ]
    }
  };
  var POWERTRAIN_ORDER = ['gasoline', 'diesel', 'hybrid', 'electric', 'hydrogen'];

  /* 모든 차종 공통 — 등화 · 와이퍼 · 외장 (상태 점검 / 수시 교체, 주기 0 = 수시 기록) */
  var LIGHT_DEFAULTS = [
    { name: '전조등 (좌)', icon: '💡', intervalKm: 0, intervalMonths: 0, note: '상태 점검 · 수시 교체 (나가면 교체 기록)', group: 'light' },
    { name: '전조등 (우)', icon: '💡', intervalKm: 0, intervalMonths: 0, note: '상태 점검 · 수시 교체 (나가면 교체 기록)', group: 'light' },
    { name: '후미등 (좌)', icon: '🔴', intervalKm: 0, intervalMonths: 0, note: '상태 점검 · 수시 교체 (깨지면 교체 기록)', group: 'light' },
    { name: '후미등 (우)', icon: '🔴', intervalKm: 0, intervalMonths: 0, note: '상태 점검 · 수시 교체 (깨지면 교체 기록)', group: 'light' },
    { name: '브레이크등', icon: '🛑', intervalKm: 0, intervalMonths: 0, note: '상태 점검 · 수시 교체', group: 'light' },
    { name: '방향지시등 (깜빡이)', icon: '🟠', intervalKm: 0, intervalMonths: 0, note: '상태 점검 · 수시 교체', group: 'light' },
    { name: '실내등 · 번호판등', icon: '🔆', intervalKm: 0, intervalMonths: 0, note: '상태 점검 · 수시 교체', group: 'light' },
    { name: '앞 와이퍼', icon: '🌧️', intervalKm: 10000, intervalMonths: 12, note: '통상 6~12개월 / 10,000km 주기 권장 · 닦임 불량 시 즉시 교체', group: 'light' },
    { name: '뒷 와이퍼', icon: '🌧️', intervalKm: 10000, intervalMonths: 12, note: '통상 6~12개월 / 10,000km 주기 권장 · 닦임 불량 시 즉시 교체', group: 'light' }, 
    { name: '워셔액', icon: '💧', intervalKm: 0, intervalMonths: 0, note: '부족 시 보충 · 수시 기록', group: 'light' }
  ];

  var CONS_GROUPS = [
    { id: 'regular', name: '정기 소모품' },
    { id: 'light', name: '등화·와이퍼' },
    { id: 'tire', name: '타이어·하부' },
    { id: 'custom', name: '직접 추가' }
  ];
  function groupForConsumableName(name) {
    var n = String(name || '');
    if (/전조등|후미등|브레이크등|방향지시등|실내등|번호판등|와이퍼|워셔액/.test(n)) return 'light';
    if (/타이어|브레이크 패드|배터리|하부|충전포트/.test(n)) return 'tire';
    return 'regular';
  }
  function powertrainInfo(id) { return POWERTRAINS[id] || POWERTRAINS.gasoline; }
  function powertrainDefaults(id) {
    var pt = powertrainInfo(id);
    return pt.defaults.map(function (c) {
      return { name: c.name, icon: c.icon, intervalKm: c.intervalKm, intervalMonths: c.intervalMonths, note: c.note, group: groupForConsumableName(c.name), light: false };
    }).concat(LIGHT_DEFAULTS.map(function (c) {
      return { name: c.name, icon: c.icon, intervalKm: c.intervalKm, intervalMonths: c.intervalMonths, note: c.note, group: 'light', light: true };
    }));
  }
  function powertrainConsumables(id) {
    var pt = powertrainInfo(id);
    return powertrainDefaults(id).map(function (c) {
      return { id: uid(), name: c.name, icon: c.icon, intervalKm: c.intervalKm, intervalMonths: c.intervalMonths, note: c.note, lastDate: '', lastKm: null, custom: false, customInterval: false, group: c.group, notify: true, notifyKm: 1000, notifyDays: 30, powertrain: pt.id };
    });
  }
  var INTERVAL_SOURCE = '국산차 78차종 사용설명서 참고 기준 (차톡24 2026-11 조사) · 평균/보수적 기본값';
  var INTERVAL_SEVERE = '국산차 78차종 사용설명서 기준을 평균·보수적으로 정리했어요 — 엔진오일은 가혹 조건 기준(가솔린·하이브리드 7,500km·6개월, 디젤 10,000km·6개월), 미션오일 90,000km·60개월, 브레이크액 40,000km·24개월, 에어클리너 30,000km·24개월, 디젤 연료필터 45,000km·36개월, 구동벨트 80,000km·48개월, 타이밍벨트 120,000km 점검, 감속기 오일 80,000km·60개월, 12V 배터리 50,000km·48개월, 와이퍼 10,000km·12개월. 가혹 조건(짧은 거리 반복·정체·혹한/혹서·비포장·급가감속·견인 등)이면 「주기 설정」에서 더 짧게 바꿀 수 있어요.';
  var INTERVAL_DISCLAIMER = '차종·연식·엔진·트림·주행 환경에 따라 다를 수 있으니 내 차 취급설명서를 우선 확인하세요. 타이밍벨트는 차종에 따라 체인 방식(점검 위주)일 수 있고, 타이어 위치교환은 설명서 10,000km 기준이지만 이 앱은 타이어 매장 권장(4개 교체 후 15,000km)을 기본값으로 하며 항목별로 직접 수정할 수 있어요.';

  /* v3.2.1 이전(v3.1·v3.2.0) 기본값 참고표 — 마이그레이션에서 "예전 기본값 그대로"와 "사용자가 직접 바꾼 값"을 구분하는 데 써요. [intervalKm, intervalMonths] */
  var INTERVAL_LEGACY = {
    gasoline: {
      '엔진오일 · 오일필터': [7500, 6], '에어클리너': [40000, 0], '에어컨 필터': [15000, 12], '브레이크액': [50000, 0],
      '점화플러그': [70000, 0], '미션오일': [0, 0], '냉각수': [40000, 24], '타이어 위치교환 (앞↔뒤)': [15000, 12],
      '타이어 교체 (4개/전·후)': [50000, 60], '브레이크 패드': [40000, 36], '12V 배터리': [60000, 48]
    },
    diesel: {
      '엔진오일 · 오일필터': [10000, 6], '연료필터': [60000, 0], '요소수(SCR)': [0, 0], 'DPF 점검': [0, 0],
      '에어클리너': [40000, 0], '에어컨 필터': [15000, 12], '브레이크액': [50000, 0], '미션오일': [0, 0], '냉각수': [40000, 24],
      '타이어 위치교환 (앞↔뒤)': [15000, 12], '타이어 교체 (4개/전·후)': [50000, 60], '브레이크 패드': [40000, 36], '12V 배터리': [60000, 48]
    },
    hybrid: {
      '엔진오일 · 오일필터': [7500, 6], 'HSG 구동벨트': [105000, 48], '점화플러그': [165000, 0], '하이브리드 배터리 냉각팬 필터': [30000, 24],
      '엔진 냉각수': [40000, 24], '인버터 냉각수': [40000, 24], '에어클리너': [40000, 0], '에어컨 필터': [15000, 12], '브레이크액': [50000, 0],
      '미션오일': [0, 0], '타이어 위치교환 (앞↔뒤)': [15000, 12], '타이어 교체 (4개/전·후)': [50000, 60], '브레이크 패드': [40000, 36], '12V 보조배터리': [60000, 48]
    },
    electric: {
      '감속기 오일': [60000, 0], '에어컨 필터': [15000, 12], '브레이크액': [50000, 0], '타이어 위치교환 (앞↔뒤)': [15000, 12],
      '타이어 교체 (4개/전·후)': [40000, 48], '브레이크 패드': [80000, 60], '12V 보조배터리': [60000, 48],
      '냉각수(저전도성)': [40000, 24], '하부 · 충전포트 점검': [20000, 12]
    },
    hydrogen: {
      '스택 공기 필터': [20000, 0], '이온 필터': [60000, 36], '저전도성 냉각수': [60000, 36], '구동모터 냉각수': [40000, 24],
      '수소 센서 점검': [20000, 0], '에어컨 필터': [15000, 12], '브레이크액': [50000, 0], '감속기 오일': [60000, 0],
      '타이어 위치교환 (앞↔뒤)': [15000, 12], '타이어 교체 (4개/전·후)': [40000, 48], '브레이크 패드': [80000, 60],
      '12V 보조배터리': [60000, 48], '수소탱크 · 고압밸브 정기점검': [10000, 24]
    },
    light: {
      '전조등 (좌)': [0, 0], '전조등 (우)': [0, 0], '후미등 (좌)': [0, 0], '후미등 (우)': [0, 0], '브레이크등': [0, 0],
      '방향지시등 (깜빡이)': [0, 0], '실내등 · 번호판등': [0, 0], '앞 와이퍼': [0, 0], '뒷 와이퍼': [0, 0], '워셔액': [0, 0]
    }
  };
  function powertrainFromFuel(fuelType) {
    if (fuelType === 'diesel') return 'diesel';
    if (fuelType === 'hybrid') return 'hybrid';
    if (fuelType === 'electric') return 'electric';
    if (fuelType === 'hydrogen') return 'hydrogen';
    return 'gasoline';
  }

  /* 기본(가솔린) 소모품 정의 — 하위 호환용 */
  var DEFAULT_CONSUMABLES = POWERTRAINS.gasoline.defaults;

  /* ---------- 대분류(Major) → 중분류 카테고리 계층 ---------- */
  var MAJOR_GROUPS = [
    { id: 'living', name: '식생활', icon: '🍚', color: '#22c55e', cats: ['식비', '외식', '카페', '마트'] },
    { id: 'home', name: '주거·생활', icon: '🏠', color: '#0ea5e9', cats: ['주거/통신'] },
    { id: 'mobility', name: '차량·이동', icon: '🚗', color: '#3b82f6', cats: ['교통/차량'] },
    { id: 'leisure', name: '쇼핑·건강·여가', icon: '🛍️', color: '#ec4899', cats: ['쇼핑', '건강', '문화', '교육'] },
    { id: 'etc', name: '관계·기타', icon: '🎁', color: '#64748b', cats: ['경조사', '기타'] }
  ];
  function majorGroupInfo(id) {
    for (var i = 0; i < MAJOR_GROUPS.length; i++) if (MAJOR_GROUPS[i].id === id) return MAJOR_GROUPS[i];
    return MAJOR_GROUPS[MAJOR_GROUPS.length - 1];
  }
  function majorGroupOf(cat) {
    for (var i = 0; i < MAJOR_GROUPS.length; i++) {
      if (MAJOR_GROUPS[i].cats.indexOf(cat) >= 0) return MAJOR_GROUPS[i];
    }
    return MAJOR_GROUPS[MAJOR_GROUPS.length - 1];
  }

  /* ---------- 카드 할부 계산기 프리셋 (참고용 연 수수료율) ---------- */
  var CARD_INSTALLMENT_PRESETS = [
    { id: 'shinhan', name: '신한', rate: 13.9 },
    { id: 'samsung', name: '삼성', rate: 14.9 },
    { id: 'hyundai', name: '현대', rate: 14.5 },
    { id: 'kb', name: '국민', rate: 13.5 },
    { id: 'lotte', name: '롯데', rate: 15.5 },
    { id: 'hana', name: '하나', rate: 14.2 },
    { id: 'woori', name: '우리', rate: 15.0 },
    { id: 'nh', name: '농협', rate: 13.8 },
    { id: 'zero', name: '무이자 0%', rate: 0 },
    { id: 'custom', name: '직접 입력', rate: 12.0 }
  ];

  /* ---------- 정비소·최저가 찾기 부품 목록 ---------- */
  var SHOP_PARTS = ['엔진오일', '연료필터', '배터리', '타이어', '브레이크 패드', '에어컨 필터', '미션오일', '냉각수', '와이퍼', '공임비 비교', '직접 검색'];

  /* ---------- v3.3.0 — 5개 카테고리 정비·점검표 (법령 별표10 · 자동차365 · 보쉬 · 현대·기아 고장 사례 정리) ---------- */
  var CHECK_CATEGORIES = [
    { id: 'engine', num: 1, name: '엔진 · 흡기 · 연료 · 배기', shortName: '엔진·흡기', icon: '🛢️', desc: '오일 · 필터 · 벨트 · 플러그 · 후처리장치' },
    { id: 'drivetrain', num: 2, name: '변속기 · 하체 · 조향 · 제동', shortName: '하체·제동', icon: '⚙️', desc: '소음 · 떨림 · 쏠림 · 수리비 큰 곳' },
    { id: 'electrical', num: 3, name: '전기 · 공조 · 외장 · 안전', shortName: '전기·공조', icon: '💡', desc: '검사 부적합 1순위 구역' },
    { id: 'special', num: 4, name: '차종별 특수 고장 · 정비', shortName: '차종별 특수', icon: '⚡', desc: '가솔린 · 디젤 · 하이브리드 · 전기 · 수소' },
    { id: 'legal', num: 5, name: '법정 검사 · 리콜 · 무상수리', shortName: '법정·리콜', icon: '📋', desc: '놓치면 과태료 · 꼭 챙길 행정' }
  ];

  var CHECK_STATUSES = [
    { id: 'good', name: '양호', icon: '✅' },
    { id: 'caution', name: '주의', icon: '⚠️' },
    { id: 'repair', name: '정비필요', icon: '🔴' },
    { id: 'unchecked', name: '미점검', icon: '⚪' }
  ];

  /* 항목 정의: cat = 카테고리 id · pts = 해당 차종(없으면 전 차종) · cons = 연결 소모품 이름 정규식(선택) */
  var CHECK_ITEMS = [
    /* ① 엔진 · 흡기 · 연료 · 배기 */
    { id: 'eng-oil', cat: 'engine', name: '엔진오일 · 오일필터', icon: '🛢️', pts: ['gasoline', 'diesel', 'hybrid'], cons: '^엔진오일', note: '오일 양·점도·누유 확인 · 평균/보수적 주기는 소모품 탭 참고' },
    { id: 'eng-coolant', cat: 'engine', name: '냉각수 · 워터펌프 · 호스', icon: '🧊', cons: '^(엔진 )?냉각수', note: '냉각수 양·변색·누수, 워터펌프 소음·호스 균열 확인' },
    { id: 'eng-leak', cat: 'engine', name: '누유 · 누수 점검', icon: '💧', note: '엔진룸·하부 오일·냉각수 누유 흔적 확인' },
    { id: 'eng-thermal', cat: 'engine', name: '열관리 냉각수 · 라디에이터', icon: '❄️', pts: ['electric', 'hydrogen'], note: '배터리·구동모터·연료전지 스택 냉각 루프 누수·냉각수 상태' },
    { id: 'eng-air', cat: 'engine', name: '에어클리너', icon: '🌬️', pts: ['gasoline', 'diesel', 'hybrid'], cons: '에어클리너', note: '오염·막힘 확인 · 오염 심하면 교체' },
    { id: 'eng-fuel', cat: 'engine', name: '연료필터', icon: '⛽', pts: ['gasoline', 'diesel', 'hybrid'], cons: '연료필터', note: '물·이물질 분리, 막힘 증상(출력 저하) 확인' },
    { id: 'eng-injector', cat: 'engine', name: '인젝터 클리닝 · 분사량', icon: '💉', pts: ['gasoline', 'diesel', 'hybrid'], note: '공회전 떨림·출력 저하·연비 악화 시 분사량 점검' },
    { id: 'eng-throttle', cat: 'engine', name: '스로틀바디 · 흡기 카본 클리닝', icon: '🌀', pts: ['gasoline', 'diesel', 'hybrid'], note: '공회전 불안정·가속 지연 시 카본 확인' },
    { id: 'eng-fuelpump', cat: 'engine', name: '연료펌프', icon: '🔄', pts: ['gasoline', 'diesel', 'hybrid'], note: '시동 지연·가속 시 힘 빠짐 확인' },
    { id: 'eng-plug', cat: 'engine', name: '점화플러그', icon: '⚡', pts: ['gasoline', 'hybrid'], cons: '점화플러그', note: '전극 마모·간극 확인' },
    { id: 'eng-belt', cat: 'engine', name: '구동벨트 (알터네이터·에어컨)', icon: '🔗', pts: ['gasoline', 'diesel', 'hybrid'], cons: '^구동벨트', note: '마모·균열·장력, 베어링 소음 확인' },
    { id: 'eng-timing', cat: 'engine', name: '타이밍벨트 · 체인 · 텐셔너', icon: '⛓️', pts: ['gasoline', 'diesel', 'hybrid'], cons: '타이밍벨트', note: '벨트 방식은 교체 주기, 체인 방식은 소음·오일 상태 점검' },
    { id: 'eng-cat', cat: 'engine', name: '촉매 변환기', icon: '🧯', pts: ['gasoline', 'diesel', 'hybrid'], note: '배기가스·촉매 효율 경고등 확인' },
    { id: 'eng-o2', cat: 'engine', name: '산소센서', icon: '📡', pts: ['gasoline', 'diesel', 'hybrid'], note: '연비 저하·경고등·배기가스 수치 확인' },
    { id: 'eng-muffler', cat: 'engine', name: '머플러 · 배기 누설', icon: '🌫️', pts: ['gasoline', 'diesel', 'hybrid'], note: '배기음·진동·머플러 부식·누설 확인' },
    { id: 'eng-stack', cat: 'engine', name: '스택 공기 필터', icon: '🌬️', pts: ['hydrogen'], cons: '스택 공기', note: '연료전지 스택 공기 필터 오염 확인' },

    /* ② 변속기 · 하체 · 조향 · 제동 */
    { id: 'dt-mission', cat: 'drivetrain', name: '미션오일 (AT·IVT·DCT)', icon: '⚙️', pts: ['gasoline', 'diesel', 'hybrid'], cons: '미션오일', note: '변속 충격·소음·오일 누유·색상 확인' },
    { id: 'dt-clutch', cat: 'drivetrain', name: '클러치 · 작동유', icon: '🔘', pts: ['gasoline', 'diesel', 'hybrid'], note: '반클러치 떨림·슬립·작동유 누유 확인' },
    { id: 'dt-reducer', cat: 'drivetrain', name: '감속기 오일 (EV·수소)', icon: '⚙️', pts: ['electric', 'hydrogen'], cons: '^감속기', note: '구동모터 감속기 오일 누유·소음 확인' },
    { id: 'dt-diff', cat: 'drivetrain', name: '디퍼런셜 · 트랜스퍼케이스 (4WD)', icon: '🧲', note: '4WD·후륜 차량 오일 누유·소음 확인' },
    { id: 'dt-cv', cat: 'drivetrain', name: '등속조인트 · 고무부츠', icon: '🔗', note: '부츠 찢김·그리스 누유·회전 시 딸깍 소음 확인' },
    { id: 'dt-bearing', cat: 'drivetrain', name: '휠베어링', icon: '🛞', note: '속도에 따라 커지는 웅웅 소리·유격 확인' },
    { id: 'dt-shock', cat: 'drivetrain', name: '쇼크업소버(쇼바) · 스프링', icon: '🔩', note: '오일 누유·코너링 흔들림·과속방지턱 소음 확인' },
    { id: 'dt-arm', cat: 'drivetrain', name: '로워암 · 어퍼암', icon: '🔧', note: '부싱 갈라짐·유격·주행 중 덜컹 소음 확인' },
    { id: 'dt-stab', cat: 'drivetrain', name: '스태빌라이저 링크 · 부싱', icon: '🧷', note: '방지턱 넘을 때 끼리끼리 소음 확인' },
    { id: 'dt-mount', cat: 'drivetrain', name: '엔진 · 모터 마운트', icon: '🧱', note: '공회전 떨림·급가속 시 충격 소음 확인' },
    { id: 'dt-steer', cat: 'drivetrain', name: '스티어링 기어박스 · 타이로드엔드 · 볼조인트', icon: '🎯', note: '핸들 유격·쏠림·저속 핸들 소음 확인' },
    { id: 'dt-pas', cat: 'drivetrain', name: '파워스티어링 오일 (구형)', icon: '🛢️', pts: ['gasoline', 'diesel', 'hybrid'], note: '전동식(EPS)은 해당 없음 · 오일 누유·소음 확인' },
    { id: 'dt-tire', cat: 'drivetrain', name: '타이어 (트레드 1.6mm · 공기압 · 편마모)', icon: '🛞', cons: '타이어 교체', note: '마모 한계 1.6mm · 공기압·편마모·손상 확인' },
    { id: 'dt-rot', cat: 'drivetrain', name: '타이어 위치교환 (앞↔뒤)', icon: '🔄', cons: '타이어 위치교환', note: '마모 균등화를 위해 앞↔뒤 교환' },
    { id: 'dt-align', cat: 'drivetrain', name: '휠 얼라인먼트', icon: '📐', note: '쏠림·핸들 틀어짐·편마모 시 점검' },
    { id: 'dt-pad', cat: 'drivetrain', name: '브레이크 패드 (3mm 이하)', icon: '🛑', cons: '브레이크 패드', note: '패드 두께 3mm 이하·제동 소음 확인' },
    { id: 'dt-disc', cat: 'drivetrain', name: '브레이크 디스크(로터)', icon: '💿', note: '로터 마모 단차·떨림·녹 확인' },
    { id: 'dt-caliper', cat: 'drivetrain', name: '캘리퍼 · 호스', icon: '🔴', note: '캘리퍼 고착·오일 누유·호스 균열 확인' },
    { id: 'dt-fluid', cat: 'drivetrain', name: '브레이크액', icon: '🧪', cons: '브레이크액', note: '수분 함량·변색·오일량 확인' },
    { id: 'dt-epb', cat: 'drivetrain', name: '주차브레이크(EPB)', icon: '🅿️', note: '작동 소음·고착·경고등 확인' },

    /* ③ 전기 · 공조 · 외장 · 안전 */
    { id: 'el-batt', cat: 'electrical', name: '12V(보조)배터리', icon: '🔋', cons: '12V', note: '시동 지연·단자 산화·전압 확인' },
    { id: 'el-alt', cat: 'electrical', name: '알터네이터(발전기)', icon: '⚡', pts: ['gasoline', 'diesel', 'hybrid'], note: '충전 전압·베어링 소음·발전량 확인' },
    { id: 'el-starter', cat: 'electrical', name: '스타트모터', icon: '🔑', pts: ['gasoline', 'diesel', 'hybrid'], note: '시동 지연·크랭킹 소리 확인' },
    { id: 'el-fuse', cat: 'electrical', name: '휴즈 · 릴레이 · 배선', icon: '🔌', note: '합선 흔적·배선 피복 손상 확인' },
    { id: 'el-obd', cat: 'electrical', name: '계기판 경고등 (OBD 진단)', icon: '🚨', note: '엔진·ABS·TPMS 등 경고등 점등 여부' },
    { id: 'el-acfilter', cat: 'electrical', name: '에어컨 필터', icon: '🍃', cons: '에어컨 필터', note: '냄새·바람 세기·필터 오염 확인' },
    { id: 'el-refrig', cat: 'electrical', name: '에어컨 냉매 가스', icon: '❄️', note: '냉방 성능·냉매 누설 확인' },
    { id: 'el-comp', cat: 'electrical', name: '컴프레서 · 콘덴서', icon: '🧊', note: '냉방 불량·이상 소음·콘덴서 오염 확인' },
    { id: 'el-eva', cat: 'electrical', name: '에바포레이터 클리닝', icon: '💨', note: '곰팡이 냄새·물 떨어짐·청소 상태 확인' },
    { id: 'el-heatpump', cat: 'electrical', name: '히트펌프', icon: '♨️', pts: ['electric', 'hydrogen'], note: '겨울 난방 효율·냉매·압축기 상태 확인' },
    { id: 'el-head', cat: 'electrical', name: '전조등 (밝기 · 광축)', icon: '💡', cons: '전조등', note: '밝기·광축·눈부심 방지 확인' },
    { id: 'el-tail', cat: 'electrical', name: '미등 · 후미등', icon: '🔴', cons: '후미등', note: '점등 불량·깨짐·습기 유입 확인' },
    { id: 'el-brake', cat: 'electrical', name: '브레이크등 (보조등 포함)', icon: '🛑', cons: '브레이크등', note: '좌우·보조 브레이크등 점등 확인' },
    { id: 'el-turn', cat: 'electrical', name: '방향지시등', icon: '🟠', cons: '방향지시등', note: '깜빡임 속도·전구 단선 확인' },
    { id: 'el-fog', cat: 'electrical', name: '후진등 · 안개등', icon: '🔦', note: '점등 불량·습기 확인' },
    { id: 'el-plate', cat: 'electrical', name: '번호판등', icon: '🔆', cons: '번호판등', note: '밝기·점등 확인' },
    { id: 'el-wiper', cat: 'electrical', name: '앞 · 뒤 와이퍼', icon: '🌧️', cons: '와이퍼', note: '닦임 불량·고무 경화·소음 확인' },
    { id: 'el-washer', cat: 'electrical', name: '워셔액', icon: '💧', cons: '워셔액', note: '부족 시 보충 · 분사 노즐 막힘 확인' },
    { id: 'el-glass', cat: 'electrical', name: '앞유리 균열 · 사이드미러', icon: '🪞', note: '돌빵 균열·미러 파손·접이 작동 확인' },
    { id: 'el-horn', cat: 'electrical', name: '경음기(경적)', icon: '📯', note: '작동 불량 확인' },
    { id: 'el-belt', cat: 'electrical', name: '안전벨트 감김 · 잠금', icon: '🎗️', note: '잠금 불량·웨빙 손상 확인' },
    { id: 'el-airbag', cat: 'electrical', name: '에어백 경고등', icon: '🎈', note: '경고등 점등·리콜 여부 확인' },
    { id: 'el-plate2', cat: 'electrical', name: '번호판 훼손 · 가림', icon: '🔢', note: '번호판 가림·훼손·볼트 풀림 확인' },
    { id: 'el-tuning', cat: 'electrical', name: '불법 튜닝 · 구조변경', icon: '🚫', note: '승인 없는 튜닝·구조변경 확인' },

    /* ④ 차종별 특수 고장 · 정비 */
    { id: 'sp-gdi', cat: 'special', name: 'GDI 흡기 카본 퇴적', icon: '🌀', pts: ['gasoline'], note: 'GDI 엔진 흡기 밸브 카본 · 부조·출력 저하 시 점검' },
    { id: 'sp-coil', cat: 'special', name: '점화코일 실화', icon: '⚡', pts: ['gasoline', 'hybrid'], note: '실화 코드·떨림·가속 불량 확인' },
    { id: 'sp-pcv', cat: 'special', name: 'PCV 밸브', icon: '🫧', pts: ['gasoline', 'hybrid'], note: '오일 증기 재순환 · 막힘 시 누유·부조' },
    { id: 'sp-gdi-pump', cat: 'special', name: '고압연료펌프 (GDI)', icon: '⛽', pts: ['gasoline'], note: 'GDI 고압펌프 압력 저하·시동 지연 확인' },
    { id: 'sp-turbo-g', cat: 'special', name: '터보차저 · 웨이스트게이트', icon: '🌀', pts: ['gasoline'], note: '가속 부스팅·오일 누유·웨이스트게이트 소음 확인' },
    { id: 'sp-hsg', cat: 'special', name: 'HSG 구동벨트', icon: '🔗', pts: ['hybrid'], cons: 'HSG 구동벨트', note: '하이브리드 스타터·제너레이터 벨트 마모·장력 확인' },
    { id: 'sp-hvfan', cat: 'special', name: '하이브리드 배터리 냉각팬 필터', icon: '❄️', pts: ['hybrid'], cons: '냉각팬 필터', note: '고전압 배터리 냉각 덕트 청소·필터 교체' },
    { id: 'sp-hvcool', cat: 'special', name: '엔진 · 인버터 냉각수', icon: '🧊', pts: ['hybrid'], cons: '인버터 냉각수', note: '엔진·인버터 냉각수 양·누수·변색 확인' },
    { id: 'sp-hvclutch', cat: 'special', name: '엔진 클러치 작동유', icon: '🔘', pts: ['hybrid'], note: '작동유 누유·접속 충격 확인' },
    { id: 'sp-regen', cat: 'special', name: '회생제동 점검', icon: '🔋', pts: ['hybrid'], note: '회생제동 작동·브레이크 전환 부드러움 확인' },
    { id: 'sp-48v', cat: 'special', name: '48V 시스템 (해당 차종)', icon: '⚡', pts: ['hybrid'], note: '48V 배터리·컨버터 경고등 확인' },
    { id: 'sp-dpf', cat: 'special', name: 'DPF 막힘 · 재생', icon: '🌫️', pts: ['diesel'], cons: 'DPF', note: '경고등·출력 저하·재생 상태 확인' },
    { id: 'sp-egr', cat: 'special', name: 'EGR 밸브 · 쿨러 누수', icon: '🔁', pts: ['diesel'], note: '냉각수 누수·체크엔진등·공회전 부조 확인' },
    { id: 'sp-injreturn', cat: 'special', name: '인젝터 리턴량', icon: '💉', pts: ['diesel'], note: '리턴량 과다 시 시동 지연·연비 악화' },
    { id: 'sp-hpp', cat: 'special', name: '고압펌프', icon: '🔧', pts: ['diesel'], note: '금속 칩·시동 불량·압력 저하 확인' },
    { id: 'sp-glow', cat: 'special', name: '예열플러그', icon: '🔥', pts: ['diesel'], note: '겨울철 시동 지연·경고등 확인' },
    { id: 'sp-turbo', cat: 'special', name: '터보차저', icon: '🌀', pts: ['diesel'], note: '가속 시 휘파람 소리·오일 누유·출력 저하 확인' },
    { id: 'sp-scr', cat: 'special', name: '요소수 SCR · NOx 센서', icon: '💧', pts: ['diesel'], cons: '요소수', note: '요소수 부족·품질 경고·NOx 센서 고장 확인' },
    { id: 'sp-hvbatt', cat: 'special', name: '고전압 배터리 · BMS', icon: '🔋', pts: ['electric'], note: 'SoH·셀 편차·BMS 경고등 확인' },
    { id: 'sp-iccu', cat: 'special', name: 'ICCU (통합충전제어)', icon: '⚡', pts: ['electric'], note: '충전 중단·12V 방전·리콜 여부 확인' },
    { id: 'sp-obc', cat: 'special', name: 'OBC (완속 충전)', icon: '🔌', pts: ['electric'], note: '완속 충전 불량·충전 중단 확인' },
    { id: 'sp-dcdc', cat: 'special', name: 'DC-DC 컨버터', icon: '🔄', pts: ['electric'], note: '12V 방전·전압 경고 확인' },
    { id: 'sp-motor', cat: 'special', name: '인버터 · 구동모터 · 감속기', icon: '⚙️', pts: ['electric'], note: '고속 주행 소음·진동·냉각 상태 확인' },
    { id: 'sp-port', cat: 'special', name: '충전포트', icon: '🔌', pts: ['electric'], cons: '충전포트', note: '충전구 걸림·핀 손상·발열 확인' },
    { id: 'sp-under', cat: 'special', name: '하부 충격 점검', icon: '🛡️', pts: ['electric', 'hydrogen'], cons: '하부', note: '배터리 팩·고전압 배선 하부 접촉·스크래치 확인' },
    { id: 'sp-ion', cat: 'special', name: '이온 필터', icon: '💧', pts: ['hydrogen'], cons: '이온 필터', note: '연료전지 냉각수 이온 필터 교체 주기 확인' },
    { id: 'sp-h2sensor', cat: 'special', name: '수소 센서 · 고압밸브', icon: '📡', pts: ['hydrogen'], cons: '수소 센서', note: '수소 누출 센서·고압밸브 점검' },
    { id: 'sp-h2tank', cat: 'special', name: '수소탱크 법정검사', icon: '🔐', pts: ['hydrogen'], cons: '수소탱크', note: '수소 용기 정기검사 주기·누출 점검' },
    { id: 'sp-h2comp', cat: 'special', name: '공기 압축기 · 블로어', icon: '🌬️', pts: ['hydrogen'], note: '공기 공급 소음·필터 막힘 확인' },
    { id: 'sp-h2cool', cat: 'special', name: '구동모터 냉각수', icon: '🧊', pts: ['hydrogen'], cons: '구동모터 냉각수', note: '구동모터 냉각수 양·누수 확인' },
    { id: 'sp-h2leak', cat: 'special', name: '수소 누출 점검', icon: '🫧', pts: ['hydrogen'], note: '충전구·배관 이음부 누출 확인' },

    /* ⑤ 법정 검사 · 리콜 · 무상수리 (전 차종 공통) */
    { id: 'lg-inspect', cat: 'legal', name: '정기 · 종합검사 예약 · 이행', icon: '📋', note: '만료일 전 90일 ~ 후 31일 이내 검사 · 아래 D-Day 카드에서 만료일을 관리해요' },
    { id: 'lg-ins', cat: 'legal', name: '자동차 의무보험 가입 · 만기 확인', icon: '🛡️', note: '의무보험 만료 시 과태료·사고 보상 불가 · 내 차 프로필의 보험 만기일 확인' },
    { id: 'lg-recall', cat: 'legal', name: '제작결함 리콜 대상 조회', icon: '📢', note: '자동차리콜센터에서 내 차 등록번호·차대번호로 조회 (080-357-2500)' },
    { id: 'lg-warranty', cat: 'legal', name: '무상수리(품질보증) 확인', icon: '🧾', note: '보증기간·주행거리 내 무상수리 가능 여부 · 정비 내역 보증 메모에 기록' },
    { id: 'lg-tax', cat: 'legal', name: '자동차세 · 환경개선부담금 납부', icon: '💳', note: '연납·분납 일정 확인' },
    { id: 'lg-fail5', cat: 'legal', name: '검사 부적합 5대 항목 사전 점검', icon: '✅', note: '① 전구·등화 광축 ② 타이어 마모(1.6mm) ③ 배출가스·경고등 ④ 승인 없는 튜닝 ⑤ 리콜 미조치' }
  ];

  /* 공식 바로가기 (실제 접속 확인 완료: 2026-12-21) — 외부 브라우저로 열기 */
  var OFFICIAL_LINKS = [
    { id: 'cyberts', icon: '🔎', name: 'TS 한국교통안전공단 사이버검사소', short: '사이버검사소', host: 'cyberts.kr', desc: '정기·종합검사 예약 · 검사 정보', url: 'https://www.cyberts.kr/portal/main.do' },
    { id: 'recall', icon: '📢', name: '자동차리콜센터', short: '리콜센터', host: 'car.go.kr', desc: '제작결함 리콜 대상 · 조치 확인', url: 'https://www.car.go.kr/' },
    { id: 'car365', icon: '🚗', name: '자동차365', short: '자동차365', host: 'car365.go.kr', desc: '자동차 이력 · 검사 · 정비 통합 조회', url: 'https://www.car365.go.kr/' }
  ];
  var INSPECTION_NOTE = '자동차 검사 유효기간은 만료일 전 90일 ~ 후 31일이에요. 정확한 검사 종류·주기는 자동차365·사이버검사소에서 내 차 기준으로 확인하세요.';

  function checkCategoryInfo(id) {
    for (var i = 0; i < CHECK_CATEGORIES.length; i++) if (CHECK_CATEGORIES[i].id === id) return CHECK_CATEGORIES[i];
    return CHECK_CATEGORIES[0];
  }
  function checkStatusInfo(id) {
    for (var i = 0; i < CHECK_STATUSES.length; i++) if (CHECK_STATUSES[i].id === id) return CHECK_STATUSES[i];
    return CHECK_STATUSES[CHECK_STATUSES.length - 1];
  }
  function checkItemById(id) {
    for (var i = 0; i < CHECK_ITEMS.length; i++) if (CHECK_ITEMS[i].id === id) return CHECK_ITEMS[i];
    return null;
  }
  function checkItemsForPowertrain(pt, catId) {
    pt = POWERTRAINS[pt] ? pt : 'gasoline';
    return CHECK_ITEMS.filter(function (it) {
      if (catId && catId !== 'all' && it.cat !== catId) return false;
      if (it.pts && it.pts.indexOf(pt) < 0) return false;
      return true;
    });
  }
  function checkItemForConsumable(name) {
    var n = String(name || '');
    if (!n) return null;
    for (var i = 0; i < CHECK_ITEMS.length; i++) {
      var pat = CHECK_ITEMS[i].cons;
      if (!pat) continue;
      try { if (new RegExp(pat).test(n)) return CHECK_ITEMS[i]; } catch (e) {}
    }
    return null;
  }
  function checkCategoryForConsumable(name) {
    var hit = checkItemForConsumable(name);
    if (hit) return hit.cat;
    var n = String(name || '');
    if (/DPF|요소수|HSG|냉각팬|인버터|스택|이온\s*필터|수소/.test(n)) return 'special';
    if (/미션오일|감속기|타이어|브레이크|쇼바|하부|충전포트|클러치|마운트|얼라인|등속|베어링|디스크/.test(n)) return 'drivetrain';
    if (/12V|배터리|에어컨|전조등|후미등|브레이크등|방향지시등|번호판등|와이퍼|워셔액|실내등/.test(n)) return 'electrical';
    if (/검사|보험|리콜|무상수리|자동차세/.test(n)) return 'legal';
    return 'engine';
  }

  /* ---------- 홈 빠른 입력 칩 (사용자 자유 편집 quickPresets) ---------- */
  var DEFAULT_QUICK_PRESETS = [
    { id: 'qp-coffee', icon: '☕', name: '아메리카노', type: 'expense', category: '카페', payment: 'credit', amount: 4500, memo: '아메리카노' },
    { id: 'qp-cvs', icon: '🏪', name: '편의점', type: 'expense', category: '식비', payment: 'debit', amount: 5000, memo: '편의점' },
    { id: 'qp-lunch', icon: '🍽️', name: '점심 외식', type: 'expense', category: '외식', payment: 'credit', amount: 10000, memo: '점심' },
    { id: 'qp-fuel', icon: '⛽', name: '주유', type: 'expense', category: '교통/차량', payment: 'credit', amount: 60000, memo: '주유' }
  ];
  /* 하위 호환 별칭 (v3.1 이하 templates) */
  var DEFAULT_TEMPLATES = DEFAULT_QUICK_PRESETS;

  function catInfo(type, name) {
    var list = CATEGORIES[type] || CATEGORIES.expense;
    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return { name: name || '기타', icon: type === 'income' ? '💰' : type === 'transfer' ? '🔁' : '📦', color: '#64748b' };
  }
  function payInfo(id) {
    for (var i = 0; i < PAYMENTS.length; i++) if (PAYMENTS[i].id === id) return PAYMENTS[i];
    return { id: id, name: id || '기타', short: id || '기타', icon: '💳' };
  }
  function fuelInfo(id) { return FUEL_TYPES[id] || FUEL_TYPES.gasoline; }
  function serviceKindInfo(id) {
    for (var i = 0; i < SERVICE_KINDS.length; i++) if (SERVICE_KINDS[i].id === id) return SERVICE_KINDS[i];
    return SERVICE_KINDS[SERVICE_KINDS.length - 1];
  }
  function recurringTypeInfo(id) {
    for (var i = 0; i < RECURRING_TYPES.length; i++) if (RECURRING_TYPES[i].id === id) return RECURRING_TYPES[i];
    return RECURRING_TYPES[RECURRING_TYPES.length - 1];
  }

  var TYPE_LABEL = { income: '수입', expense: '지출', transfer: '이체' };

  function paymentKindInfo(id) {
    for (var i = 0; i < PAYMENT_KINDS.length; i++) if (PAYMENT_KINDS[i].id === id) return PAYMENT_KINDS[i];
    return PAYMENT_KINDS[0];
  }
  function moodInfo(id) {
    for (var i = 0; i < MOODS.length; i++) if (MOODS[i].id === id) return MOODS[i];
    return null;
  }
  function defaultPayments() {
    return PAYMENTS.map(function (p) {
      return { id: p.id, name: p.name, short: p.short, kind: p.kind, icon: p.icon, target: 0, startBalance: null };
    });
  }

  /* ---------- 기본(빈) 상태 ---------- */
  function freshState() {
    var qp = DEFAULT_QUICK_PRESETS.map(function (t) { return Object.assign({}, t); });
    return {
      version: 3,
      schema: 330,
      demo: false,
      settings: { theme: 'light', alertDays: [0, 1, 3, 7], payday: 1 },
      budgets: {},
      groupBudgets: {},
      monthlyBudget: 0,
      payments: defaultPayments(),
      goals: [],
      transactions: [],
      quickPresets: qp,
      templates: qp,
      recurring: [],
      recurringItems: [],
      dismissedInstallments: [],
      merchantRules: [],
      installmentSims: [],
      car: {
        model: '', plate: '', fuelType: 'gasoline', powertrain: 'gasoline', odometer: 0, monthlyKm: 0, tireSpec: '',
        insuranceEnd: '', insuranceCompany: '', memo: '', lastShopRegion: '', notifSnoozeDate: '',
        fuelLogs: [], services: [],
        consumables: powertrainConsumables('gasoline'),
        dismissed: [],
        inspection: { firstRegDate: '', lastInspectDate: '', nextDueDate: '' },
        checklist: {},
        repairs: []
      }
    };
  }

  /* ---------- 예시 데이터 (오늘 날짜 기준으로 동적 생성) ---------- */
  function buildDemoData() {
    var s = freshState();
    s.demo = true;
    s.settings.payday = 25; // 데모: 월급일 25일 정산 주기 체험
    var today = todayYmd();
    var t = parseYmd(today);
    var y = t.getFullYear(), m = t.getMonth();
    var curKey = ym(y, m), prevKey = monthAdd(curKey, -1);
    var prevDate = parseYmd(prevKey + '-01');
    var py = prevDate.getFullYear(), pm = prevDate.getMonth();
    var todayDay = t.getDate();
    var txSeq = [];
    var pd = s.settings.payday;
    var curPeriodKey = periodKeyOf(today, pd);
    var prevPeriodKey = monthAdd(curPeriodKey, -1);
    var curRange = periodRange(curPeriodKey, pd);
    var prevRange = periodRange(prevPeriodKey, pd);
    function dateIn(yy, mm, d) { return ymd(safeDate(yy, mm, d)); }
    function cur(d) { return dateIn(y, m, d); }
    function prev(d) { return dateIn(py, pm, d); }

    function addTx(o) {
      var id = o.id || uid();
      var tx = {
        id: id, type: o.type || 'expense', date: o.date, time: o.time || '12:00',
        amount: o.amount, category: o.category, payment: o.payment || 'credit',
        memo: o.memo || '', source: o.source || 'manual'
      };
      if (o.installment) tx.installment = o.installment;
      if (o.source === 'car') { tx.carKind = o.carKind; tx.refId = o.refId; }
      if (o.source === 'recurring') tx.recurringId = o.recurringId;
      if (o.mood) tx.mood = o.mood;
      if (o.fixed != null) tx.fixed = o.fixed;
      s.transactions.push(tx);
      txSeq.push(tx);
      return tx;
    }

    /* --- 이번 정산기간 수입 (급여는 월급일 = 정산 시작일) --- */
    addTx({ type: 'income', date: curRange.start, time: '09:00', amount: 3200000, category: '급여', payment: 'account', memo: '급여' });
    addTx({ type: 'income', date: cur(Math.min(5, todayDay)), time: '14:20', amount: 180000, category: '중고판매', payment: 'account', memo: '안 쓰는 골프채 판매' });

    /* --- 고정지출 정의 --- */
    var rec = [];
    function addRec(o) { o.id = uid(); o.paid = o.paid || {}; rec.push(o); return o; }
    var rent = addRec({ name: '월세', amount: 650000, category: '주거/통신', payment: 'account', type: 'fixed', cycle: 'monthly', day: 1, active: true, memo: '매월 1일 자동이체' });
    var gym = addRec({ name: '헬스장', amount: 39000, category: '건강', payment: 'credit', type: 'subscription', cycle: 'monthly', day: 5, active: true, memo: '' });
    var phone = addRec({ name: '통신비', amount: 55000, category: '주거/통신', payment: 'credit', type: 'fixed', cycle: 'monthly', day: 25, active: true, memo: '휴대폰 요금' });
    var netflix = addRec({ name: '넷플릭스', amount: 13500, category: '문화', payment: 'credit', type: 'subscription', cycle: 'monthly', day: 20, active: true, memo: '스탠다드' });
    var youtube = addRec({ name: '유튜브 프리미엄', amount: 14900, category: '문화', payment: 'credit', type: 'subscription', cycle: 'monthly', day: 22, active: true, memo: '' });
    var insurance = addRec({ name: '실손보험', amount: 42000, category: '건강', payment: 'credit', type: 'insurance', cycle: 'monthly', day: 28, active: true, memo: '' });
    var carTax = addRec({ name: '자동차세', amount: 130000, category: '교통/차량', payment: 'account', type: 'tax', cycle: 'yearly', month: 12, day: 20, active: true, memo: '12월 자동차세' });
    var insEnd = addDays(today, 18);
    var insD = parseYmd(insEnd);
    var carIns = addRec({ name: '자동차보험', amount: 812000, category: '교통/차량', payment: 'credit', type: 'insurance', cycle: 'yearly', month: insD.getMonth() + 1, day: insD.getDate(), active: true, memo: '만기 갱신' });

    /* 이번 달 이미 낸 고정지출 */
    var rentTx = addTx({ date: cur(1), time: '09:00', amount: 650000, category: '주거/통신', payment: 'account', memo: '월세', source: 'recurring', recurringId: rent.id });
    rent.paid[curKey] = { txId: rentTx.id, at: cur(1) };
    if (todayDay >= 5) {
      var gymTx = addTx({ date: cur(5), time: '08:30', amount: 39000, category: '건강', payment: 'credit', memo: '헬스장 이용료', source: 'recurring', recurringId: gym.id });
      gym.paid[curKey] = { txId: gymTx.id, at: cur(5) };
    }
    var rentPrev = addTx({ date: prev(1), time: '09:00', amount: 650000, category: '주거/통신', payment: 'account', memo: '월세', source: 'recurring', recurringId: rent.id });
    rent.paid[prevKey] = { txId: rentPrev.id, at: prev(1) };
    var gymPrev = addTx({ date: prev(5), time: '08:30', amount: 39000, category: '건강', payment: 'credit', memo: '헬스장 이용료', source: 'recurring', recurringId: gym.id });
    gym.paid[prevKey] = { txId: gymPrev.id, at: prev(5) };
    [phone, netflix, youtube, insurance].forEach(function (r, i) {
      var tx = addTx({ date: prev(r.day), time: '10:0' + i, amount: r.amount, category: r.category, payment: r.payment, memo: r.name, source: 'recurring', recurringId: r.id });
      r.paid[prevKey] = { txId: tx.id, at: prev(r.day) };
    });

    /* --- 이번 달 주거/공과금 --- */
    addTx({ date: cur(1), time: '09:05', amount: 120000, category: '주거/통신', payment: 'account', memo: '11월 관리비' });
    if (todayDay >= 8) addTx({ date: cur(8), time: '10:00', amount: 25000, category: '주거/통신', payment: 'account', memo: '전기요금' });
    if (todayDay >= 12) addTx({ date: cur(12), time: '10:00', amount: 15000, category: '주거/통신', payment: 'account', memo: '도시가스요금' });

    /* --- 3개월 할부: 겨울 패딩 240,000원 (12/5 시작) --- */
    var instGroup = 'inst-' + uid();
    var startDay = Math.min(5, todayDay);
    var instStart = cur(startDay);
    var instMonths = 3, per = 80000;
    for (var k = 0; k < instMonths; k++) {
      addTx({
        date: addMonths(instStart, k), time: '15:30', amount: per, category: '쇼핑', payment: 'credit',
        memo: '겨울 패딩 (무신사)', installment: { groupId: instGroup, months: instMonths, index: k + 1, total: per * instMonths }
      });
    }

    /* --- 이번 달 변동 지출 (무지출 챌린지용으로 7일·15일은 비워 둠) --- */
    function D(day) { return cur(Math.min(day, todayDay)); }
    // 식비 (예산 300,000)
    addTx({ date: D(1), time: '08:10', amount: 4200, category: '식비', payment: 'debit', memo: '편의점 삼각김밥·우유' });
    addTx({ date: D(3), time: '12:40', amount: 5800, category: '식비', payment: 'debit', memo: '편의점 점심 도시락' });
    addTx({ date: D(4), time: '19:00', amount: 34000, category: '식비', payment: 'credit', memo: '쿠팡프레시 식자재' });
    addTx({ date: D(6), time: '07:50', amount: 3200, category: '식비', payment: 'debit', memo: '편의점 아침' });
    addTx({ date: D(8), time: '18:20', amount: 6500, category: '식비', payment: 'debit', memo: '편의점 간식' });
    addTx({ date: D(9), time: '17:30', amount: 27500, category: '식비', payment: 'debit', memo: '식자재 장보기' });
    addTx({ date: D(10), time: '08:00', amount: 4800, category: '식비', payment: 'debit', memo: '편의점' });
    addTx({ date: D(12), time: '19:00', amount: 5200, category: '식비', payment: 'debit', memo: '편의점' });
    addTx({ date: D(13), time: '20:30', amount: 18000, category: '식비', payment: 'credit', memo: '배달 음식', mood: 'regret' });
    addTx({ date: D(14), time: '08:15', amount: 3800, category: '식비', payment: 'debit', memo: '편의점' });
    addTx({ date: D(16), time: '12:30', amount: 6900, category: '식비', payment: 'debit', memo: '편의점' });
    addTx({ date: D(17), time: '20:10', amount: 4100, category: '식비', payment: 'debit', memo: '편의점' });
    // 외식 (예산 200,000)
    addTx({ date: D(2), time: '12:10', amount: 9000, category: '외식', payment: 'credit', memo: '돼지국밥' });
    addTx({ date: D(4), time: '12:20', amount: 15000, category: '외식', payment: 'credit', memo: '회사 근처 백반' });
    addTx({ date: D(6), time: '19:30', amount: 42000, category: '외식', payment: 'credit', memo: '가족 저녁 외식', mood: 'good' });
    addTx({ date: D(8), time: '20:00', amount: 23000, category: '외식', payment: 'cash', memo: '치킨 배달', mood: 'regret' });
    addTx({ date: D(11), time: '12:15', amount: 11000, category: '외식', payment: 'credit', memo: '물냉면', mood: 'neutral' });
    addTx({ date: D(12), time: '19:10', amount: 28000, category: '외식', payment: 'credit', memo: '우동·돈가스', mood: 'good' });
    addTx({ date: D(13), time: '19:00', amount: 35000, category: '외식', payment: 'credit', memo: '삼겹살', mood: 'good' });
    addTx({ date: D(14), time: '12:30', amount: 16000, category: '외식', payment: 'credit', memo: '국수집', mood: 'neutral' });
    addTx({ date: D(16), time: '19:20', amount: 12000, category: '외식', payment: 'cash', memo: '김밥·라면', mood: 'neutral' });
    addTx({ date: D(17), time: '12:00', amount: 13000, category: '외식', payment: 'credit', memo: '덮밥', mood: 'neutral' });
    addTx({ date: D(18), time: '12:05', amount: 9500, category: '외식', payment: 'cash', memo: '점심 국수', mood: 'good' });
    addTx({ date: D(18), time: '18:00', amount: 18000, category: '외식', payment: 'credit', memo: '저녁 찌개', mood: 'good' });
    // 카페 (예산 80,000 → 초과) — 7일·15일 커피는 6일·14일로 옮겨 무지출일 확보
    [ [1, 4800, 'debit'], [2, 5000, 'credit'], [3, 4900, 'credit'], [4, 4800, 'debit'], [5, 5500, 'debit'],
      [6, 4300, 'debit'], [6, 4500, 'credit'], [8, 4700, 'debit'], [9, 5000, 'credit'], [10, 4500, 'debit'],
      [11, 4800, 'credit'], [12, 5300, 'credit'], [13, 4600, 'debit'], [14, 5000, 'credit'], [14, 4900, 'debit'],
      [16, 4500, 'debit'], [17, 5200, 'credit'], [18, 5100, 'credit'] ].forEach(function (c, ci) {
        addTx({ date: D(c[0]), time: '10:30', amount: c[1], category: '카페', payment: c[2], memo: '커피 한 잔', mood: ci % 6 === 0 ? 'regret' : ci % 4 === 0 ? 'neutral' : 'good' });
    });
    // 마트 (예산 200,000)
    addTx({ date: D(2), time: '18:40', amount: 86400, category: '마트', payment: 'credit', memo: '주간 장보기' });
    addTx({ date: D(10), time: '16:10', amount: 52300, category: '마트', payment: 'debit', memo: '주말 장보기' });
    addTx({ date: D(16), time: '19:50', amount: 43200, category: '마트', payment: 'credit', memo: '생필품·휴지' });
    // 쇼핑 (예산 150,000 → 할부 회차 포함 초과)
    addTx({ date: D(9), time: '21:00', amount: 39000, category: '쇼핑', payment: 'credit', memo: '겨울 양말·내복', mood: 'regret' });
    addTx({ date: D(14), time: '13:15', amount: 48000, category: '쇼핑', payment: 'credit', memo: '주방용품', mood: 'neutral' });
    // 건강 (예산 60,000 → 초과)
    addTx({ date: D(3), time: '11:20', amount: 12000, category: '건강', payment: 'cash', memo: '약국 감기약', mood: 'neutral' });
    addTx({ date: D(16), time: '15:00', amount: 18000, category: '건강', payment: 'credit', memo: '치과 정기검진', mood: 'good' });
    // 문화 (예산 100,000)
    addTx({ date: D(6), time: '19:40', amount: 28000, category: '문화', payment: 'credit', memo: '영화 2인', mood: 'good' });
    addTx({ date: D(13), time: '14:30', amount: 12000, category: '문화', payment: 'debit', memo: '전시회 입장권', mood: 'good' });
    // 교통 (교통카드 충전)
    addTx({ date: D(2), time: '08:20', amount: 30000, category: '교통/차량', payment: 'debit', memo: '교통카드 충전' });

    /* --- 차계부 프로필 & 주유 로그 (최근 6개월, 12일 간격) --- */
    var fuelLogs = [];
    var services = [];
    // 가장 최근 주유: today-4, 누적 120,230km
    var odo = 120230;
    var fillDates = [];
    var back = 4;
    for (var i = 0; i < 16; i++) {
      fillDates.push(addDays(today, -back));
      back += 12;
    }
    // 과거 → 최신 순으로 정렬
    fillDates.reverse();
    var stations = ['GS칼텍스 셀프', 'S-OIL 셀프', 'SK엔크린', '현대오일뱅크'];
    var stepBack = [225, 230, 220, 235, 228, 222, 232, 226, 221, 234, 229, 223, 231, 227, 224];
    var effFactors = [12.3, 12.6, 13.0, 12.7, 12.2, 11.9, 12.1, 12.4, 12.8, 13.1, 12.9, 12.5, 12.3, 12.1, 12.2, 12.5];
    // 누적 거리 역산
    var odos = [odo];
    for (var j = 0; j < fillDates.length - 1; j++) odos.unshift(odos[0] - stepBack[j % stepBack.length]);
    for (var f = 0; f < fillDates.length; f++) {
      var delta = f === 0 ? 0 : odos[f] - odos[f - 1];
      var liters = f === 0 ? 40.0 : Math.round((delta / effFactors[f % effFactors.length]) * 10) / 10;
      var unitPrice = [1655, 1690, 1720, 1675, 1645, 1698, 1710, 1660][f % 8];
      if (f === 0) liters = 38.0;
      var amount = Math.round(unitPrice * liters);
      var logId = 'fuel-' + uid();
      var fl = {
        id: logId, date: fillDates[f], odometer: odos[f], amount: amount, unitPrice: unitPrice, liters: liters,
        fullTank: true, memo: stations[f % stations.length], txId: null
      };
      fuelLogs.push(fl);
      if (monthKeyOf(fillDates[f]) === prevKey || monthKeyOf(fillDates[f]) === curKey) {
        var ftx = addTx({ date: fillDates[f], time: '07:40', amount: amount, category: '교통/차량', payment: 'credit', memo: '주유 · ' + fl.memo, source: 'car', carKind: 'fuel', refId: logId });
        fl.txId = ftx.id;
      } else {
        // 과거 달 주유도 가계부에 기록 (월별 추이 일관성)
        var ftx2 = addTx({ date: fillDates[f], time: '07:40', amount: amount, category: '교통/차량', payment: 'credit', memo: '주유 · ' + fl.memo, source: 'car', carKind: 'fuel', refId: logId });
        fl.txId = ftx2.id;
      }
    }

    /* --- 정비·세차·통행료 등 --- */
    function addService(o) {
      var sv = {
        id: 'svc-' + uid(), kind: o.kind, item: o.item, date: o.date, odometer: o.odometer || 0,
        amount: o.amount, payment: o.payment || 'credit', memo: o.memo || '', txId: null, consumableId: o.consumableId || null
      };
      var tx = addTx({
        date: sv.date, time: o.time || '11:00', amount: sv.amount, category: '교통/차량', payment: sv.payment,
        memo: sv.item + (sv.memo ? ' · ' + sv.memo : ''), source: 'car', carKind: sv.kind, refId: sv.id
      });
      sv.txId = tx.id;
      services.push(sv);
      return sv;
    }
    addService({ kind: 'maintenance', item: '엔진오일 교환', date: prev(20), odometer: 119860, amount: 78000, payment: 'credit', memo: '합성유 교체', time: '11:00' });
    addService({ kind: 'wash', item: '셀프 세차', date: D(8), odometer: 120050, amount: 15000, payment: 'debit', memo: '광복동 셀프세차장', time: '10:20' });
    addService({ kind: 'toll', item: '하이패스 충전', date: D(11), odometer: 0, amount: 8200, payment: 'credit', memo: '하이패스', time: '08:10' });
    addService({ kind: 'parking', item: '광복점 주차', date: D(16), odometer: 0, amount: 3000, payment: 'cash', memo: '근무지 주차', time: '20:10' });

    /* 소모품 (오늘 기준 상대 날짜) — 가솔린 차종 기본 체크리스트 */
    function cons(name, lastKm, agoDays) {
      var c = s.car.consumables.filter(function (x) { return x.name === name; })[0];
      if (c) { c.lastKm = lastKm; c.lastDate = addDays(today, -agoDays); }
      return c;
    }
    cons('엔진오일 · 오일필터', 119860, 28);
    cons('에어클리너', 112000, 300);
    cons('에어컨 필터', 118000, 190);
    cons('브레이크액', 90000, 500);
    cons('점화플러그', 50000, 900); // 다음 120,000km → 교체 필요(초과)
    cons('타이어 위치교환 (앞↔뒤)', 110730, 69);
    cons('타이어 교체 (4개/전·후)', 75000, 1300); // 다음 125,000km → 남은 4,770km(9.5%) → 임박
    cons('브레이크 패드', 80000, 700); // 다음 교체 120,000km → 현재 120,230km → 교체 필요(초과)
    cons('12V 배터리', 98000, 1008);
    var wfC0 = cons('앞 와이퍼', 114000, 340); // 수시 교체 항목에 주기(20,000km / 12개월)를 설정한 예시 → 임박
    if (wfC0) { wfC0.intervalKm = 20000; wfC0.intervalMonths = 12; }
    cons('전조등 (좌)', 112000, 400);
    cons('워셔액', 119000, 40);

    /* 과거 교체 이력(차계부 타임라인) — 엔진오일 서비스는 체크리스트 항목과 연결 */
    (function () {
      function byName(n) { return s.car.consumables.filter(function (x) { return x.name === n; })[0]; }
      var oilC = byName('엔진오일 · 오일필터');
      var oilSvc = services.filter(function (x) { return x.item.indexOf('엔진오일') >= 0; })[0];
      if (oilC && oilSvc) oilSvc.consumableId = oilC.id;
      var padC = byName('브레이크 패드');
      if (padC) addService({ kind: 'maintenance', item: '브레이크 패드 교체', date: addDays(today, -700), odometer: 80000, amount: 180000, payment: 'credit', memo: '앞 패드 교체 · 금정 정비소', time: '14:10', consumableId: padC.id });
      var lampC = byName('전조등 (좌)');
      if (lampC) addService({ kind: 'maintenance', item: '전조등 (좌) 교체', date: addDays(today, -400), odometer: 112000, amount: 35000, payment: 'credit', memo: '오일뱅크 광복점', time: '10:40', consumableId: lampC.id });
      var wfC = byName('앞 와이퍼');
      if (wfC) addService({ kind: 'maintenance', item: '앞 와이퍼 교체', date: addDays(today, -340), odometer: 114000, amount: 22000, payment: 'credit', memo: '블레이드 2개 교체', time: '11:20', consumableId: wfC.id });
    })();

    /* 차종(파워트레인) · 월평균 주행거리는 기본 자동 계산 */
    s.car.powertrain = 'gasoline';
    s.car.monthlyKm = 0;

    /* --- 지난 정산기간 급여 --- */
    addTx({ type: 'income', date: prevRange.start, time: '09:00', amount: 3200000, category: '급여', payment: 'account', memo: '급여' });
    addTx({ type: 'income', date: prev(15), time: '13:00', amount: 60000, category: '중고판매', payment: 'account', memo: '중고 책 판매' });
    /* --- 지난달 내역 --- */
    addTx({ date: prev(1), time: '09:05', amount: 128000, category: '주거/통신', payment: 'account', memo: '10월 관리비' });
    addTx({ date: prev(3), time: '18:00', amount: 82000, category: '마트', payment: 'credit', memo: '주간 장보기' });
    addTx({ date: prev(4), time: '08:00', amount: 8000, category: '식비', payment: 'debit', memo: '편의점' });
    addTx({ date: prev(6), time: '10:30', amount: 4800, category: '카페', payment: 'credit', memo: '커피' });
    addTx({ date: prev(7), time: '19:30', amount: 32000, category: '외식', payment: 'credit', memo: '외식' });
    addTx({ date: prev(8), time: '20:00', amount: 55000, category: '쇼핑', payment: 'credit', memo: '겨울 니트' });
    addTx({ date: prev(9), time: '14:00', amount: 22000, category: '문화', payment: 'debit', memo: '영화·팝콘' });
    addTx({ date: prev(11), time: '12:00', amount: 25000, category: '식비', payment: 'debit', memo: '식자재' });
    addTx({ date: prev(12), time: '10:40', amount: 9500, category: '카페', payment: 'credit', memo: '커피·스콘' });
    addTx({ date: prev(13), time: '19:00', amount: 45000, category: '외식', payment: 'credit', memo: '가족 외식' });
    addTx({ date: prev(14), time: '17:00', amount: 96000, category: '마트', payment: 'credit', memo: '월간 장보기' });
    addTx({ date: prev(15), time: '08:30', amount: 30000, category: '교통/차량', payment: 'debit', memo: '교통카드 충전' });
    addTx({ date: prev(16), time: '11:00', amount: 15000, category: '건강', payment: 'cash', memo: '약국' });
    addTx({ date: prev(17), time: '21:00', amount: 62000, category: '쇼핑', payment: 'credit', memo: '생활용품' });
    addTx({ date: prev(18), time: '12:30', amount: 28000, category: '외식', payment: 'credit', memo: '점심 모임' });
    addTx({ date: prev(19), time: '10:30', amount: 9000, category: '카페', payment: 'credit', memo: '커피' });
    addTx({ date: prev(21), time: '19:00', amount: 12000, category: '식비', payment: 'debit', memo: '편의점' });
    addTx({ date: prev(22), time: '19:30', amount: 25000, category: '외식', payment: 'credit', memo: '치킨' });
    addTx({ date: prev(23), time: '16:00', amount: 68000, category: '마트', payment: 'credit', memo: '주말 장보기' });
    addTx({ date: prev(24), time: '10:30', amount: 5000, category: '카페', payment: 'credit', memo: '커피' });
    addTx({ date: prev(26), time: '10:00', amount: 22000, category: '주거/통신', payment: 'account', memo: '전기요금' });
    addTx({ date: prev(27), time: '12:00', amount: 18000, category: '식비', payment: 'debit', memo: '식자재' });
    addTx({ date: prev(29), time: '15:00', amount: 30000, category: '문화', payment: 'credit', memo: '공연 관람' });
    addTx({ date: prev(30), time: '10:30', amount: 10000, category: '카페', payment: 'credit', memo: '커피' });

    /* --- 과거 5개월 요약 데이터 (연간 대시보드용) --- */
    for (var mb = 2; mb <= 6; mb++) {
      var mk = monthAdd(curPeriodKey, -mb);
      var rng = periodRange(mk, pd);
      var bump = (mb * 41) % 100;
      addTx({ type: 'income', date: rng.start, time: '09:00', amount: 3200000, category: '급여', payment: 'account', memo: '급여' });
      addTx({ date: rng.start, time: '09:05', amount: 650000, category: '주거/통신', payment: 'account', memo: '월세', source: 'manual' });
      addTx({ date: addDays(rng.start, 3), time: '18:40', amount: 280000 + bump * 900, category: '마트', payment: 'credit', memo: '주간 장보기', mood: 'neutral' });
      addTx({ date: addDays(rng.start, 6), time: '19:30', amount: 210000 + bump * 700, category: '외식', payment: 'credit', memo: '외식', mood: 'good' });
      addTx({ date: addDays(rng.start, 9), time: '10:30', amount: 62000 + bump * 300, category: '카페', payment: 'debit', memo: '커피', mood: 'neutral' });
      addTx({ date: addDays(rng.start, 12), time: '16:10', amount: 145000 + bump * 600, category: '식비', payment: 'debit', memo: '식자재 장보기', mood: 'good' });
      addTx({ date: addDays(rng.start, 15), time: '20:00', amount: 96000 + bump * 500, category: '쇼핑', payment: 'credit', memo: '생활용품', mood: mb % 2 ? 'regret' : 'good' });
      addTx({ date: addDays(rng.start, 18), time: '11:00', amount: 45000, category: '주거/통신', payment: 'account', memo: '관리비', source: 'manual' });
      if (mb <= 4) addTx({ date: addDays(rng.start, 21), time: '12:10', amount: 60000 + bump * 400, category: '문화', payment: 'credit', memo: '여가', mood: 'good' });
      if (mb >= 3) addTx({ type: 'income', date: addDays(rng.start, 5), time: '14:20', amount: 80000 + bump * 1000, category: '부수입', payment: 'account', memo: '부수입' });
    }
    /* --- 이번 정산기간 목표 저축 이체 --- */
    /* (목표 저축 카드의 「＋ 적립」으로 이체 기록을 만들 수 있어요. 데모에는 이체 내역을 섞지 않습니다.) */

    /* --- 목표 저축 --- */
    s.goals = [
      { id: 'goal-' + uid(), name: '비상금', icon: '🛟', target: 3000000, saved: 1850000, deadline: addDays(today, 180), memo: '월 30만원씩 6개월 더' },
      { id: 'goal-' + uid(), name: '여행 자금', icon: '✈️', target: 1500000, saved: 620000, deadline: addDays(today, 90), memo: '봄 여행' },
      { id: 'goal-' + uid(), name: '차량유지비', icon: '🚗', target: 600000, saved: 480000, deadline: addDays(today, 365), memo: '보험·정비 대비' }
    ];

    /* --- 결제수단 실적 목표 · 기준 잔액 (현재 잔액이 그럴듯해 보이도록 역산) --- */
    s.payments = s.payments.map(function (p) {
      if (p.id === 'credit') return Object.assign(p, { target: 1000000 });
      if (p.id === 'debit') return Object.assign(p, { target: 200000 });
      return p;
    });
    var wantBal = { debit: 640000, cash: 180000 };
    s.payments.forEach(function (p) {
      if (p.id === 'account') { p.startBalance = 500000; return; }
      if (wantBal[p.id] == null) return;
      var net = 0;
      s.transactions.forEach(function (tx) {
        if (tx.payment !== p.id) return;
        if (tx.type === 'income') net += Number(tx.amount) || 0;
        else if (tx.type === 'expense') net -= Number(tx.amount) || 0;
      });
      p.startBalance = wantBal[p.id] - net;
    });

    /* --- 예산 --- */
    s.budgets = {
      '식비': 300000, '외식': 200000, '카페': 80000, '마트': 200000, '교통/차량': 350000,
      '주거/통신': 900000, '쇼핑': 150000, '건강': 60000, '문화': 100000
    };

    /* --- 차 프로필 --- */
    s.car.model = '현대 쏘나타 디 엣지';
    s.car.plate = '부산 12가 3456';
    s.car.fuelType = 'gasoline';
    s.car.odometer = odo;
    s.car.tireSpec = '235/45R18 98V';
    s.car.insuranceEnd = insEnd;
    s.car.insuranceCompany = '삼성화재';
    s.car.memo = '엔진오일은 합성유로 교체';
    s.car.fuelLogs = fuelLogs;
    s.car.services = services;

    s.recurring = rec;
    s.transactions = s.transactions;
    return s;
  }

  window.MoneyData = {
    U: U, CATEGORIES: CATEGORIES, PAYMENTS: PAYMENTS, PAYMENT_KINDS: PAYMENT_KINDS,
    FIXED_CATS: FIXED_CATS, MOODS: MOODS, FUEL_TYPES: FUEL_TYPES,
    MAJOR_GROUPS: MAJOR_GROUPS,
    SERVICE_KINDS: SERVICE_KINDS, RECURRING_TYPES: RECURRING_TYPES,
    DEFAULT_CONSUMABLES: DEFAULT_CONSUMABLES, DEFAULT_TEMPLATES: DEFAULT_TEMPLATES, DEFAULT_QUICK_PRESETS: DEFAULT_QUICK_PRESETS,
    POWERTRAINS: POWERTRAINS, POWERTRAIN_ORDER: POWERTRAIN_ORDER, LIGHT_DEFAULTS: LIGHT_DEFAULTS,
    CONS_GROUPS: CONS_GROUPS, INTERVAL_SOURCE: INTERVAL_SOURCE, INTERVAL_SEVERE: INTERVAL_SEVERE, INTERVAL_DISCLAIMER: INTERVAL_DISCLAIMER, INTERVAL_LEGACY: INTERVAL_LEGACY,
    CHECK_CATEGORIES: CHECK_CATEGORIES, CHECK_STATUSES: CHECK_STATUSES, CHECK_ITEMS: CHECK_ITEMS, OFFICIAL_LINKS: OFFICIAL_LINKS, INSPECTION_NOTE: INSPECTION_NOTE,
    checkCategoryInfo: checkCategoryInfo, checkStatusInfo: checkStatusInfo, checkItemById: checkItemById,
    checkItemsForPowertrain: checkItemsForPowertrain, checkItemForConsumable: checkItemForConsumable, checkCategoryForConsumable: checkCategoryForConsumable,
    CARD_INSTALLMENT_PRESETS: CARD_INSTALLMENT_PRESETS, SHOP_PARTS: SHOP_PARTS,
    TYPE_LABEL: TYPE_LABEL,
    catInfo: catInfo, payInfo: payInfo, fuelInfo: fuelInfo,
    paymentKindInfo: paymentKindInfo, moodInfo: moodInfo, defaultPayments: defaultPayments,
    serviceKindInfo: serviceKindInfo, recurringTypeInfo: recurringTypeInfo,
    majorGroupOf: majorGroupOf, majorGroupInfo: majorGroupInfo,
    powertrainInfo: powertrainInfo, powertrainDefaults: powertrainDefaults, powertrainConsumables: powertrainConsumables,
    powertrainFromFuel: powertrainFromFuel, groupForConsumableName: groupForConsumableName,
    freshState: freshState, buildDemoData: buildDemoData
  };
})();
