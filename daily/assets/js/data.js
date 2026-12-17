/* 하루온 (HaruOn) — 정적 데이터 · 문구 사전 · 예시 데이터
   이 파일은 UI 문구(한/영), 지출 카테고리, 건강 팁, 예시 데이터를 담습니다. */
window.HARUON = (function () {
  "use strict";

  var I18N = {
    ko: {
      "app.title": "하루온 HaruOn — 올인원 데일리 매니저",
      "app.name": "하루온",
      "app.tagline": "올인원 데일리",

      "nav.today": "오늘",
      "nav.money": "가계·구독",
      "nav.health": "건강·식단",
      "nav.settings": "설정·백업",

      "top.theme": "테마 바꾸기",
      "top.lang": "언어 바꾸기",

      "greet.late": "늦은 밤이에요",
      "greet.morning": "좋은 아침이에요",
      "greet.afternoon": "활기찬 오후예요",
      "greet.evening": "수고한 하루예요",
      "hero.score": "오늘 달성률",
      "hero.todo": "할 일",
      "hero.habit": "습관",
      "hero.water": "물",
      "hero.budget": "남은 예산",
      "hero.savings": "저축률",

      "todos.title": "할 일",
      "todos.ph": "할 일을 입력하세요",
      "todos.add": "추가",
      "todos.empty": "오늘 할 일을 적어 보세요",
      "todos.clear": "완료 삭제",
      "filter.all": "전체",
      "filter.active": "진행",
      "filter.done": "완료",
      "memo.title": "빠른 메모",
      "memo.ph": "생각나는 걸 바로 적어 두세요 (자동 저장)",
      "memo.saved": "자동 저장됨",

      "habits.title": "습관",
      "habits.ph": "새 습관 (예: 팔굽혀펴기 20개)",
      "habits.streak": "{n}일 연속",
      "habits.streakNone": "시작해 보세요",
      "habits.empty": "습관을 추가하고 매일 체크해 보세요",

      "dday.title": "D-Day",
      "dday.ph": "기념일 이름",
      "dday.add": "추가",
      "dday.today": "D-DAY",
      "dday.empty": "중요한 날짜를 넣으면 D-N이 자동 계산돼요",

      "money.title": "이번 달 살림",
      "money.income": "세후 월 수입",
      "money.spent": "변동 지출",
      "money.fixed": "고정 구독",
      "money.left": "남는 돈",
      "money.rate": "저축률",
      "money.ofIncome": "수입 대비",
      "money.over": "예산 초과",
      "money.expenses": "변동 지출",
      "money.expensePh": "지출 내용",
      "money.amountPh": "금액",
      "money.expensesEmpty": "이번 달 지출을 기록해 보세요",
      "money.subs": "고정 구독",
      "money.subPh": "구독 이름",
      "money.subMonthly": "월",
      "money.subYearly": "년",
      "money.cand": "해지 후보",
      "money.candTag": "해지 후보",
      "money.subMonthlyTotal": "월 구독 합계",
      "money.subAnnualTotal": "연 구독 합계",
      "money.subSave": "해지 후보 모두 해지 시",
      "money.perYear": "연 절약",

      "health.water": "물 마시기",
      "health.waterHint": "잔을 탭해 한 잔씩 기록",
      "health.waterReset": "초기화",
      "health.supps": "영양제·약",
      "health.suppsPh": "영양제 이름",
      "health.meals": "식단·영양",
      "health.mealPh": "음식 이름",
      "health.kcal": "kcal",
      "health.protein": "단백질",
      "health.target": "목표",
      "health.mealEmpty": "오늘 먹은 것을 기록해 보세요",
      "health.exercise": "운동",
      "health.exPh": "운동 종류 (예: 산책)",
      "health.min": "분",
      "health.sleep": "수면",
      "health.sleepPh": "시간",
      "health.quality": "컨디션",
      "health.sleepLast": "지난밤",
      "health.sleepNone": "기록 없음",
      "health.tips": "오늘의 건강 팁",
      "health.tipNext": "다른 팁",
      "health.today": "오늘",

      "slot.breakfast": "아침",
      "slot.lunch": "점심",
      "slot.dinner": "저녁",
      "slot.snack": "간식",
      "q.good": "좋음",
      "q.ok": "보통",
      "q.bad": "나쁨",

      "settings.theme": "테마",
      "theme.light": "라이트",
      "theme.dark": "다크",
      "settings.lang": "언어",
      "settings.backup": "백업 · 복원",
      "settings.export": "JSON 내보내기",
      "settings.import": "JSON 가져오기",
      "settings.backupHint": "모든 기록을 파일 하나로 저장하거나 되살립니다",
      "settings.notify": "알림 테스트",
      "settings.notifyHint": "브라우저 알림 권한을 확인하고 테스트 알림을 보냅니다",
      "settings.reset": "초기화",
      "settings.resetSample": "예시 데이터로 되돌리기",
      "settings.resetEmpty": "빈 상태로 시작",
      "settings.about": "하루온 · 모든 기록은 이 기기 브라우저 안에만 저장되고 바깥으로 나가지 않습니다.",
      "settings.confirm": "한 번 더 누르면 실행됩니다",

      "msg.added": "추가했어요",
      "msg.deleted": "삭제했어요",
      "msg.exported": "백업 파일을 내려받았어요",
      "msg.imported": "백업을 불러왔어요",
      "msg.importFail": "백업 파일을 읽지 못했어요",
      "msg.resetSample": "예시 데이터로 되돌렸어요",
      "msg.resetEmpty": "빈 상태로 시작해요",
      "msg.notifyOn": "테스트 알림을 보냈어요",
      "msg.notifyNo": "이 브라우저는 알림을 지원하지 않아요",
      "msg.notifyDenied": "알림이 허용되지 않았어요 (브라우저 설정에서 허용)",
      "msg.notifyAsking": "브라우저에 알림 권한을 묻는 중이에요",
      "notify.granted": "알림 허용됨",
      "notify.denied": "알림 차단됨",
      "notify.default": "아직 권한을 묻지 않았어요",
      "notify.asking": "권한을 묻는 중…",
      "notify.unsupported": "이 브라우저는 알림 미지원",
      "msg.needName": "이름을 먼저 입력해 주세요",
      "msg.needAmount": "금액을 입력해 주세요",
      "msg.needDate": "날짜를 골라 주세요",
      "msg.memoSaved": "메모를 저장했어요",
      "msg.waterFull": "오늘 물 8잔 완료!",

      "seed.hydrate": "물 마시기",
      "seed.stretch": "스트레칭",
      "seed.read": "독서 20분",
      "seed.walk": "산책 30분",
      "seed.gut": "유산균",
      "seed.omega": "오메가3",
      "seed.vitd": "비타민D",
      "seed.mag": "마그네슘",
      "seed.netflix": "넷플릭스",
      "seed.youtube": "유튜브 프리미엄",
      "seed.coupang": "쿠팡와우",
      "seed.chatgpt": "ChatGPT Plus",
      "seed.xmas": "크리스마스",
      "seed.tax": "연말정산 서류 준비",
      "seed.trip": "제주 가족여행",
      "seed.todo1": "해루질 장비 점검하기",
      "seed.todo2": "장보기 목록 정리",
      "seed.todo3": "은행 앱 자동이체 확인",
      "seed.exp1": "장보기",
      "seed.exp2": "점심 김밥",
      "seed.exp3": "택시",
      "seed.exp4": "월세",
      "seed.exp5": "관리비",
      "seed.exp6": "통신비",
      "seed.exp7": "주유",
      "seed.exp8": "외식",
      "seed.exp9": "신용카드 결제",
      "seed.exp10": "보험료",
      "seed.exp11": "생활비 현금",
      "seed.exp12": "병원",
      "seed.ex1": "산책",

      "cat.food": "식비",
      "cat.cafe": "카페",
      "cat.transport": "교통",
      "cat.shopping": "쇼핑",
      "cat.living": "생활",
      "cat.health": "건강",
      "cat.fun": "문화",
      "cat.etc": "기타"
    },

    en: {
      "app.title": "HaruOn — All-in-One Daily Manager",
      "app.name": "HaruOn",
      "app.tagline": "All-in-one daily",

      "nav.today": "Today",
      "nav.money": "Money",
      "nav.health": "Health",
      "nav.settings": "Tools",

      "top.theme": "Toggle theme",
      "top.lang": "Switch language",

      "greet.late": "Late night",
      "greet.morning": "Good morning",
      "greet.afternoon": "Good afternoon",
      "greet.evening": "Good evening",
      "hero.score": "Today",
      "hero.todo": "To-dos",
      "hero.habit": "Habits",
      "hero.water": "Water",
      "hero.budget": "Budget left",
      "hero.savings": "Savings rate",

      "todos.title": "To-dos",
      "todos.ph": "Add a to-do",
      "todos.add": "Add",
      "todos.empty": "Nothing yet — write your first to-do",
      "todos.clear": "Clear done",
      "filter.all": "All",
      "filter.active": "Active",
      "filter.done": "Done",
      "memo.title": "Quick memo",
      "memo.ph": "Jot anything down (saved automatically)",
      "memo.saved": "Saved",

      "habits.title": "Habits",
      "habits.ph": "New habit (e.g. 20 push-ups)",
      "habits.streak": "{n}-day streak",
      "habits.streakNone": "Start today",
      "habits.empty": "Add a habit and check it every day",

      "dday.title": "D-Day",
      "dday.ph": "Event name",
      "dday.add": "Add",
      "dday.today": "D-DAY",
      "dday.empty": "Add a date — the countdown is automatic",

      "money.title": "This month",
      "money.income": "Monthly income (after tax)",
      "money.spent": "Variable spend",
      "money.fixed": "Subscriptions",
      "money.left": "Left over",
      "money.rate": "Savings rate",
      "money.ofIncome": "of income",
      "money.over": "Over budget",
      "money.expenses": "Variable expenses",
      "money.expensePh": "What did you spend on?",
      "money.amountPh": "Amount",
      "money.expensesEmpty": "No expenses logged this month",
      "money.subs": "Fixed subscriptions",
      "money.subPh": "Subscription",
      "money.subMonthly": "mo",
      "money.subYearly": "yr",
      "money.cand": "Cancel candidate",
      "money.candTag": "Candidate",
      "money.subMonthlyTotal": "Monthly total",
      "money.subAnnualTotal": "Yearly total",
      "money.subSave": "If you cancel candidates",
      "money.perYear": "a year",

      "health.water": "Water",
      "health.waterHint": "Tap a cup for each glass",
      "health.waterReset": "Reset",
      "health.supps": "Supplements",
      "health.suppsPh": "Supplement name",
      "health.meals": "Meals & macros",
      "health.mealPh": "Food",
      "health.kcal": "kcal",
      "health.protein": "Protein",
      "health.target": "Target",
      "health.mealEmpty": "Log what you ate today",
      "health.exercise": "Exercise",
      "health.exPh": "Exercise (e.g. walk)",
      "health.min": "min",
      "health.sleep": "Sleep",
      "health.sleepPh": "Hours",
      "health.quality": "Quality",
      "health.sleepLast": "Last night",
      "health.sleepNone": "No record",
      "health.tips": "Health tip of the day",
      "health.tipNext": "Another tip",
      "health.today": "Today",

      "slot.breakfast": "Breakfast",
      "slot.lunch": "Lunch",
      "slot.dinner": "Dinner",
      "slot.snack": "Snack",
      "q.good": "Good",
      "q.ok": "OK",
      "q.bad": "Poor",

      "settings.theme": "Theme",
      "theme.light": "Light",
      "theme.dark": "Dark",
      "settings.lang": "Language",
      "settings.backup": "Backup & restore",
      "settings.export": "Export JSON",
      "settings.import": "Import JSON",
      "settings.backupHint": "Save every record as one file, or bring it back",
      "settings.notify": "Test notification",
      "settings.notifyHint": "Checks browser permission and sends a test alert",
      "settings.reset": "Reset",
      "settings.resetSample": "Restore sample data",
      "settings.resetEmpty": "Start empty",
      "settings.about": "HaruOn · Everything stays in this browser on this device — nothing is sent out.",
      "settings.confirm": "Press again to confirm",

      "msg.added": "Added",
      "msg.deleted": "Deleted",
      "msg.exported": "Backup file downloaded",
      "msg.imported": "Backup restored",
      "msg.importFail": "Could not read that backup file",
      "msg.resetSample": "Sample data restored",
      "msg.resetEmpty": "Starting empty",
      "msg.notifyOn": "Test notification sent",
      "msg.notifyNo": "This browser does not support notifications",
      "msg.notifyDenied": "Notifications are blocked (allow them in browser settings)",
      "msg.notifyAsking": "Asking the browser for notification permission",
      "notify.granted": "Notifications allowed",
      "notify.denied": "Notifications blocked",
      "notify.default": "Permission not asked yet",
      "notify.asking": "Asking…",
      "notify.unsupported": "This browser has no notifications",
      "msg.needName": "Please enter a name first",
      "msg.needAmount": "Please enter an amount",
      "msg.needDate": "Please pick a date",
      "msg.memoSaved": "Memo saved",
      "msg.waterFull": "8 glasses done today!",

      "seed.hydrate": "Drink water",
      "seed.stretch": "Stretch",
      "seed.read": "Read 20 min",
      "seed.walk": "Walk 30 min",
      "seed.gut": "Probiotics",
      "seed.omega": "Omega-3",
      "seed.vitd": "Vitamin D",
      "seed.mag": "Magnesium",
      "seed.netflix": "Netflix",
      "seed.youtube": "YouTube Premium",
      "seed.coupang": "Coupang Wow",
      "seed.chatgpt": "ChatGPT Plus",
      "seed.xmas": "Christmas",
      "seed.tax": "Tax paperwork",
      "seed.trip": "Jeju family trip",
      "seed.todo1": "Check diving gear",
      "seed.todo2": "Write the grocery list",
      "seed.todo3": "Confirm bank auto-pay",
      "seed.exp1": "Groceries",
      "seed.exp2": "Lunch kimbap",
      "seed.exp3": "Taxi",
      "seed.exp4": "Rent",
      "seed.exp5": "Utilities",
      "seed.exp6": "Mobile plan",
      "seed.exp7": "Fuel",
      "seed.exp8": "Dining out",
      "seed.exp9": "Card payment",
      "seed.exp10": "Insurance",
      "seed.exp11": "Cash spending",
      "seed.exp12": "Clinic",
      "seed.ex1": "Walk",

      "cat.food": "Food",
      "cat.cafe": "Coffee",
      "cat.transport": "Transport",
      "cat.shopping": "Shopping",
      "cat.living": "Home",
      "cat.health": "Health",
      "cat.fun": "Leisure",
      "cat.etc": "Other"
    }
  };

  var CATS = [
    { id: "food", emoji: "🍚" },
    { id: "cafe", emoji: "☕" },
    { id: "transport", emoji: "🚌" },
    { id: "shopping", emoji: "🛍️" },
    { id: "living", emoji: "🧺" },
    { id: "health", emoji: "💊" },
    { id: "fun", emoji: "🎬" },
    { id: "etc", emoji: "📦" }
  ];

  var SLOTS = [
    { id: "breakfast", emoji: "🌅" },
    { id: "lunch", emoji: "☀️" },
    { id: "dinner", emoji: "🌙" },
    { id: "snack", emoji: "🍪" }
  ];

  var TIPS = [
    { em: "🚶", ko: "식후 10분 걷기만으로도 혈당 스파이크가 완화됩니다. 저녁 식사 뒤 10분 산책을 붙여 보세요.", en: "A 10-minute walk after meals blunts the blood-sugar spike — attach it to dinner." },
    { em: "💧", ko: "목이 마르기 전에 한 잔. 기상 직후 물 한 잔이 하루 수분 섭취의 절반을 만들어 줍니다.", en: "Drink before you feel thirsty: one glass on waking sets up the whole day's hydration." },
    { em: "🥚", ko: "한 끼에 손바닥 크기 단백질(약 25~30g)을 챙기면 포만감이 오래갑니다. 계란 2개면 12g이에요.", en: "A palm-sized portion of protein (25–30g) per meal keeps you full longer." },
    { em: "🛏️", ko: "잠들기 1시간 전엔 화면을 끄세요. 블루라이트보다 '자극'이 문제라, 뇌를 식히는 시간이 필요합니다.", en: "Screens off an hour before bed — it's the stimulation, not just blue light." },
    { em: "🧘", ko: "1분 호흡: 4초 들이쉬고 6초 내쉬기를 6번. 스트레스 호르몬이 눈에 띄게 내려갑니다.", en: "One-minute breathing: inhale 4s, exhale 6s, six rounds." },
    { em: "🥗", ko: "채소 먼저, 단백질 다음, 탄수화물은 마지막. 같은 밥도 혈당이 덜 튑니다.", en: "Veg first, protein next, carbs last — same meal, gentler curve." },
    { em: "🏋️", ko: "주 2회 근력 운동. 30대 이후 근육은 매년 줄어서, 지키는 것만으로 대사가 달라집니다.", en: "Strength twice a week — muscle declines after 30, and keeping it changes metabolism." },
    { em: "☀️", ko: "아침 햇빛 10분이 밤 수면 호르몬을 만듭니다. 일어나서 커튼부터 열어 보세요.", en: "10 minutes of morning sun builds tonight's sleep hormone — open the curtains." }
  ];

  /* 예시 데이터 — 날짜는 오늘 기준 상대값 (d(offset) = YYYY-MM-DD) */
  function sample(d) {
    var t = d(0);
    var parts = t.split("-");
    var Y = parts[0], M = parts[1], D = parseInt(parts[2], 10);
    /* 이번 달 n일 — 오늘보다 뒤면 오늘로 당깁니다(월을 넘기지 않게) */
    function mday(n) {
      var day = Math.min(n, D);
      return Y + "-" + M + "-" + (day < 10 ? "0" + day : "" + day);
    }
    return {
      version: 1,
      settings: { theme: "light", lang: "ko" },
      todos: [
        { id: "s-t1", text: "", nameKey: "seed.todo1", done: false, created: t },
        { id: "s-t2", text: "", nameKey: "seed.todo2", done: true, created: t },
        { id: "s-t3", text: "", nameKey: "seed.todo3", done: false, created: t }
      ],
      memo: "",
      habits: [
        { id: "s-h1", text: "", nameKey: "seed.hydrate", emoji: "💧", log: mkLog(d, [0, -1, -3]) },
        { id: "s-h2", text: "", nameKey: "seed.stretch", emoji: "🤸", log: mkLog(d, [0, -1, -2, -3, -4]) },
        { id: "s-h3", text: "", nameKey: "seed.read", emoji: "📖", log: mkLog(d, [-1, -4]) },
        { id: "s-h4", text: "", nameKey: "seed.walk", emoji: "🚶", log: mkLog(d, [0, -2]) }
      ],
      ddays: [
        { id: "s-d1", text: "", nameKey: "seed.xmas", date: "2026-12-25", emoji: "🎄" },
        { id: "s-d2", text: "", nameKey: "seed.tax", date: "2027-01-15", emoji: "🧾" },
        { id: "s-d3", text: "", nameKey: "seed.trip", date: "2027-03-20", emoji: "🏝️" }
      ],
      money: {
        income: 3200000,
        expenses: [
          { id: "s-e4", text: "", nameKey: "seed.exp4", amount: 450000, cat: "living", date: mday(1) },
          { id: "s-e10", text: "", nameKey: "seed.exp10", amount: 180000, cat: "etc", date: mday(2) },
          { id: "s-e5", text: "", nameKey: "seed.exp5", amount: 96000, cat: "living", date: mday(3) },
          { id: "s-e6", text: "", nameKey: "seed.exp6", amount: 66000, cat: "living", date: mday(5) },
          { id: "s-e1", text: "", nameKey: "seed.exp1", amount: 187400, cat: "living", date: mday(7) },
          { id: "s-e7", text: "", nameKey: "seed.exp7", amount: 60000, cat: "transport", date: mday(9) },
          { id: "s-e8", text: "", nameKey: "seed.exp8", amount: 84000, cat: "food", date: mday(11) },
          { id: "s-e9", text: "", nameKey: "seed.exp9", amount: 520000, cat: "etc", date: mday(13) },
          { id: "s-e11", text: "", nameKey: "seed.exp11", amount: 300000, cat: "living", date: mday(14) },
          { id: "s-e12", text: "", nameKey: "seed.exp12", amount: 32000, cat: "health", date: t },
          { id: "s-e2", text: "", nameKey: "seed.exp2", amount: 9000, cat: "food", date: t },
          { id: "s-e3", text: "", nameKey: "seed.exp3", amount: 12800, cat: "transport", date: t }
        ],
        subs: [
          { id: "s-s1", text: "", nameKey: "seed.netflix", amount: 17000, cycle: "monthly", cand: false },
          { id: "s-s2", text: "", nameKey: "seed.youtube", amount: 14900, cycle: "monthly", cand: true },
          { id: "s-s3", text: "", nameKey: "seed.coupang", amount: 7890, cycle: "monthly", cand: true },
          { id: "s-s4", text: "", nameKey: "seed.chatgpt", amount: 29000, cycle: "monthly", cand: false }
        ]
      },
      health: {
        water: (function () { var o = {}; o[t] = 3; return o; })(),
        targets: { kcal: 2000, protein: 90 },
        supps: [
          { id: "s-p1", text: "", nameKey: "seed.gut", emoji: "💊", log: (function () { var o = {}; o[t] = 1; return o; })() },
          { id: "s-p2", text: "", nameKey: "seed.omega", emoji: "🐟", log: (function () { var o = {}; o[t] = 1; return o; })() },
          { id: "s-p3", text: "", nameKey: "seed.vitd", emoji: "☀️", log: {} },
          { id: "s-p4", text: "", nameKey: "seed.mag", emoji: "🌙", log: {} }
        ],
        meals: [
          { id: "s-m1", date: t, slot: "breakfast", name: "그릭요거트 · 바나나 · 아몬드", kcal: 330, protein: 22 },
          { id: "s-m2", date: t, slot: "lunch", name: "김치볶음밥 + 계란", kcal: 610, protein: 24 }
        ],
        exercise: [{ id: "s-x1", date: t, text: "", nameKey: "seed.ex1", minutes: 30 }],
        sleep: [{ id: "s-z1", date: t, hours: 6.5, quality: "ok" }]
      }
    };
  }

  function mkLog(d, offsets) {
    var o = {};
    offsets.forEach(function (n) { o[d(n)] = 1; });
    return o;
  }

  function empty() {
    return {
      version: 1,
      settings: { theme: "light", lang: "ko" },
      todos: [],
      memo: "",
      habits: [],
      ddays: [],
      money: { income: 0, expenses: [], subs: [] },
      health: { water: {}, targets: { kcal: 2000, protein: 90 }, supps: [], meals: [], exercise: [], sleep: [] }
    };
  }

  return { I18N: I18N, CATS: CATS, SLOTS: SLOTS, TIPS: TIPS, sample: sample, empty: empty };
})();
