/* =========================================================
   해루질 올인원 — 정적 데이터
   스팟 · 어종 · 장비 · 상수
   ========================================================= */
/* ---------------------------------------------------------
   인근 실시간 CCTV 중계 서버 주소
   채우면 「인근 CCTV」 시트에 주변 도로 CCTV 목록이 함께 뜽니다.
   예: window.CCTV_WORKER = "https://haerujil-cctv.example.com";
   비어 있으면 시트는 지금처럼 공식 페이지 링크만 보여 줍니다.
   (인증키는 이 파일이 아니라 중계 서버의 비밀값에 둡니다.)
   --------------------------------------------------------- */
window.CCTV_WORKER = "";

window.HJ_DATA = (function () {
  "use strict";

  /* 대표 좌표는 해수욕장·항구 기준의 근사값입니다.
     현장에서 지도 탭으로 정확한 지점을 찍어 저장할 수 있습니다. */
  var SPOTS = [
    /* ---------- 서해 ---------- */
    { id: "mongsanpo", name: "몽산포", area: "충남 태안", region: "서해", lat: 36.67072, lon: 126.28555, bed: "갯벌", targets: ["낙지", "백합", "동죽"], note: "넓은 갯벌, 초보자 무난", level: "쉬움" },
    { id: "manripo", name: "만리포", area: "충남 태안", region: "서해", lat: 36.78840, lon: 126.13957, bed: "모래", targets: ["백합", "동죽"], note: "모래사장 중심, 파도 주의", level: "보통" },
    { id: "kkotji", name: "꽃지", area: "충남 태안", region: "서해", lat: 36.49710, lon: 126.33600, bed: "갯벌", targets: ["낙지", "백합", "꽃게"], note: "할미·할아비바위 일대 암반", level: "보통" },
    { id: "bangpo", name: "방포항", area: "충남 태안", region: "서해", lat: 36.50400, lon: 126.33550, bed: "암반", targets: ["소라", "고둥", "문어"], note: "항 주변 암반, 물때 필수", level: "어려움" },
    { id: "daecheon", name: "대천해수욕장", area: "충남 보령", region: "서해", lat: 36.31120, lon: 126.51130, bed: "모래", targets: ["백합", "동죽", "키조개"], note: "조차가 큰 대표 갯벌", level: "쉬움" },
    { id: "muchangpo", name: "무창포", area: "충남 보령", region: "서해", lat: 36.24478, lon: 126.53606, bed: "갯벌", targets: ["백합", "동죽", "낙지"], note: "바닷길 열리는 포인트", level: "쉬움" },
    { id: "chunjangdae", name: "춘장대", area: "충남 서천", region: "서해", lat: 36.16270, lon: 126.52267, bed: "갯벌", targets: ["바지락", "동죽"], note: "한산한 갯벌, 조개 위주", level: "쉬움" },
    { id: "jebudo", name: "제부도", area: "경기 화성", region: "서해", lat: 37.16514, lon: 126.61744, bed: "갯벌", targets: ["바지락", "동죽", "낙지"], note: "수도권 접근성, 주차 혼잡", level: "쉬움" },
    { id: "jeongok", name: "전곡항", area: "경기 화성", region: "서해", lat: 37.18770, lon: 126.65076, bed: "갯벌", targets: ["바지락", "소라"], note: "항 방파제 암반 혼합", level: "보통" },
    { id: "dongmak", name: "동막해변", area: "인천 강화", region: "서해", lat: 37.59213, lon: 126.45900, bed: "갯벌", targets: ["바지락", "동죽"], note: "조수 간만 큼, 진입로 확인", level: "쉬움" },
    { id: "eulwangri", name: "을왕리", area: "인천 중구", region: "서해", lat: 37.44692, lon: 126.37236, bed: "갯벌", targets: ["바지락"], note: "서울 근교, 인파 많음", level: "쉬움" },
    { id: "gyeokpo", name: "격포 · 채석강", area: "전북 부안", region: "서해", lat: 35.62493, lon: 126.46588, bed: "암반", targets: ["소라", "고둥", "문어"], note: "암반 지형, 미끄럼 주의", level: "어려움" },
    { id: "seonyudo", name: "선유도", area: "전북 군산", region: "서해", lat: 35.81814, lon: 126.41205, bed: "모래", targets: ["백합", "바지락"], note: "섬 갯벌, 배 시간 확인", level: "보통" },
    { id: "jeungdo", name: "증도", area: "전남 신안", region: "서해", lat: 34.97957, lon: 126.13610, bed: "갯벌", targets: ["낙지", "바지락", "동죽"], note: "갯벌 생태계, 넓은 조간대", level: "보통" },

    /* ---------- 남해 ---------- */
    { id: "songjeong", name: "송정", area: "부산 해운대", region: "남해", lat: 35.18046, lon: 129.20335, bed: "암반·모래", targets: ["소라", "고둥", "문어"], note: "도심 근접, 야간 조명 좋음", level: "보통" },
    { id: "gwangalli", name: "광안리", area: "부산 수영", region: "남해", lat: 35.15300, lon: 129.11800, bed: "모래", targets: ["바지락"], note: "도심 해변, 조개 위주", level: "쉬움" },
    { id: "yeonhwari", name: "연화리", area: "부산 기장", region: "남해", lat: 35.22285, lon: 129.22740, bed: "암반", targets: ["소라", "고둥", "문어"], note: "해녀 조업 지역, 암반 풍부", level: "보통" },
    { id: "ilgwang", name: "일광", area: "부산 기장", region: "남해", lat: 35.26107, lon: 129.23498, bed: "암반", targets: ["소라", "고둥"], note: "방파제 좌우 암반", level: "보통" },
    { id: "gujora", name: "구조라", area: "경남 거제", region: "남해", lat: 34.80808, lon: 128.69169, bed: "갯벌", targets: ["바지락", "낙지"], note: "몽돌·갯벌 혼합", level: "쉬움" },
    { id: "hakdong", name: "학동", area: "경남 거제", region: "남해", lat: 34.77475, lon: 128.64150, bed: "몽돌", targets: ["소라", "고둥"], note: "몽돌밭, 발목 주의", level: "보통" },
    { id: "dadae", name: "다대", area: "경남 거제", region: "남해", lat: 34.73692, lon: 128.62800, bed: "갯벌", targets: ["바지락", "낙지"], note: "한적한 갯벌", level: "쉬움" },
    { id: "saryangdo", name: "사량도", area: "경남 통영", region: "남해", lat: 34.79952, lon: 128.24794, bed: "암반", targets: ["소라", "고둥", "문어"], note: "섬 포인트, 배편 필수", level: "어려움" },
    { id: "hansando", name: "한산도", area: "경남 통영", region: "남해", lat: 34.76043, lon: 128.47849, bed: "갯벌", targets: ["바지락", "낙지"], note: "갯벌과 암반 혼합", level: "보통" },
    { id: "bangjukpo", name: "방죽포", area: "전남 여수", region: "남해", lat: 34.63072, lon: 127.79324, bed: "몽돌", targets: ["소라", "문어"], note: "돌산도 몽돌 해변", level: "보통" },
    { id: "manseongri", name: "만성리", area: "전남 여수", region: "남해", lat: 34.77752, lon: 127.74511, bed: "모래", targets: ["바지락"], note: "검은 모래 해변", level: "쉬움" },
    { id: "sangju", name: "상주", area: "경남 남해", region: "남해", lat: 34.72021, lon: 127.98892, bed: "모래", targets: ["바지락"], note: "은모래 해변, 가족 적합", level: "쉬움" },
    { id: "sinjido", name: "신지도", area: "전남 완도", region: "남해", lat: 34.32752, lon: 126.81489, bed: "갯벌", targets: ["낙지", "바지락"], note: "연육교로 접근", level: "보통" },

    /* ---------- 동해 ---------- */
    { id: "anmok", name: "안목", area: "강원 강릉", region: "동해", lat: 37.77276, lon: 128.94758, bed: "모래", targets: ["소라", "문어"], note: "커피거리 앞 해변", level: "쉬움" },
    { id: "sageunjin", name: "사근진", area: "강원 강릉", region: "동해", lat: 37.81255, lon: 128.89932, bed: "암반", targets: ["소라", "고둥"], note: "암반 지대, 너울 주의", level: "어려움" },
    { id: "cheongho", name: "청호", area: "강원 속초", region: "동해", lat: 38.20411, lon: 128.59496, bed: "모래", targets: ["문어", "소라"], note: "영랑호 인근, 수심 완만", level: "쉬움" },
    { id: "naksan", name: "낙산", area: "강원 양양", region: "동해", lat: 38.11563, lon: 128.63601, bed: "모래", targets: ["소라", "문어"], note: "동해 대표 해변", level: "쉬움" },
    { id: "jangho", name: "장호항", area: "강원 삼척", region: "동해", lat: 37.28794, lon: 129.31716, bed: "암반", targets: ["소라", "고둥", "문어"], note: "암반 풍부, 수심 깊은 다이빙 포인트", level: "어려움" },
    { id: "guryongpo", name: "구룡포", area: "경북 포항", region: "동해", lat: 35.99721, lon: 129.56669, bed: "암반", targets: ["소라", "고둥"], note: "항 주변 암반, 조류 주의", level: "어려움" },
    { id: "wolpo", name: "월포", area: "경북 포항", region: "동해", lat: 36.19992, lon: 129.37325, bed: "모래", targets: ["문어", "소라"], note: "긴 백사장, 너울 주의", level: "보통" },
    { id: "hupo", name: "후포", area: "경북 울진", region: "동해", lat: 36.67580, lon: 129.44446, bed: "암반", targets: ["소라", "고둥"], note: "동해 암반, 수온 낮음", level: "어려움" },

    /* ---------- 제주 ---------- */
    { id: "hyeopjae", name: "협재", area: "제주 제주시", region: "제주", lat: 33.39511, lon: 126.24028, bed: "모래", targets: ["소라", "문어"], note: "에메랄드 해변, 조류 완만", level: "쉬움" },
    { id: "ihoteu", name: "이호테우", area: "제주 제주시", region: "제주", lat: 33.49767, lon: 126.45187, bed: "모래", targets: ["바지락"], note: "도심 근접, 말등대", level: "쉬움" },
    { id: "gimnyeong", name: "김녕", area: "제주 제주시", region: "제주", lat: 33.55763, lon: 126.75922, bed: "암반", targets: ["소라", "고둥", "문어"], note: "해녀 체험 지역, 암반", level: "보통" },
    { id: "sinchang", name: "신창", area: "제주 제주시", region: "제주", lat: 33.34577, lon: 126.17084, bed: "모래", targets: ["바지락"], note: "풍차 해안, 조개 위주", level: "쉬움" },
    { id: "sehwa", name: "세화", area: "제주 제주시", region: "제주", lat: 33.52503, lon: 126.86041, bed: "암반", targets: ["소라", "문어"], note: "동쪽 암반 포인트", level: "보통" }
  ];

  var SPECIES = ["낙지", "주꾸미", "꽃게", "백합", "동죽", "바지락", "키조개", "소라", "고둥", "문어", "굴", "홍합", "멍게", "광어", "우럭", "농어", "망둥어", "기타"];

  /* 준비물 체크리스트 — 해루질 방식 2모드 (🥾 워킹 · 🤿 스킨)
     카드 상단 토글로 모드를 바꾸고, 체크 상태는 모드별로 따로 저장합니다. */
  var GEAR_MODES = {
    walking: {
      key: "walking", label: "🥾 워킹",
      note: "갯벌·암반을 걸으며 채집하는 워킹 해루질 준비물",
      items: [
        { key: "walk-lantern", name: "헤드랜턴 · 보조 손랜턴", why: "야간 필수, 예비 배터리까지", icon: "🔦" },
        { key: "walk-gloves", name: "해루질 장갑", why: "조개·암반 부상 방지", icon: "🧤" },
        { key: "walk-waders", name: "가슴장화 · 갯벌 스패츠", why: "수심 20cm 이상 진입", icon: "🥾" },
        { key: "walk-bucket", name: "채집통 · 망사백", why: "조과 보관, 물빠짐 중요", icon: "🪣" },
        { key: "walk-tool", name: "집게 · 뜰채", why: "낙지·게·고둥 채집용", icon: "🥢" },
        { key: "walk-vest", name: "구명조끼 · 호루라기", why: "너울·수심 급변 대비", icon: "🦺" },
        { key: "walk-warm", name: "핫팩 · 방한용품", why: "겨울 갯벌 체온 유지", icon: "🔥" },
        { key: "walk-drybag", name: "방수팩 · 건식백", why: "폰·차키 보호", icon: "📱" }
      ]
    },
    skin: {
      key: "skin", label: "🤿 스킨",
      note: "맨몸 스노클링·프리다이빙으로 입수하는 스킨 해루질 준비물",
      items: [
        { key: "skin-lantern", name: "수중랜턴 · 예비랜턴 · 인식등", why: "방수 등급 확인, 2개 지참 · 야간 위치 식별", icon: "🔆" },
        { key: "skin-suit", name: "웻슈트 · 후드 · 다이빙 장갑 · 삭스 또는 부츠", why: "저체온증·암반 찰과상 방지", icon: "🧥" },
        { key: "skin-mask", name: "마스크 · 스노클 · 핀", why: "시야 확보·수중 이동 필수", icon: "🥽" },
        { key: "skin-net", name: "조과망 · 고무벨트(조과망 걸이)", why: "조과망 허리 고정용, 비어업인 기준 준수", icon: "🧶" },
        { key: "skin-smb", name: "수중부표(SMB · 선택) · 망사백", why: "필요 시 지참(선박 왕래 시 위치 표시) · 조과 보관", icon: "🎈" },
        { key: "skin-tool", name: "뜰채 · 집게 · 외갈고리", why: "문어·낙지·게 채집용", icon: "🥢" },
        { key: "skin-knife", name: "다이브 나이프 · 호루라기", why: "폐어망·줄 걸림 비상 대비", icon: "🔪" },
        { key: "skin-poncho", name: "보온판초 · 방수백", why: "입출수 전후 체온 유지", icon: "🧣" }
      ]
    }
  };

  /* 예전 코드와의 호환용: 기본(워킹) 모드 목록 */
  var GEAR = GEAR_MODES.walking.items;

  /* 계절별 추천 장비 (장비 최저가 카드 8종)
     선택한 날짜의 월에 따라 자동으로 바뀝니다.
     · 겨울(11~3월) / 봄·가을(4~5월, 9~10월) / 여름(6~8월) */
  var GEAR_SEASONS = {
    winter: {
      key: "winter", label: "❄️ 겨울 추천", monthsLabel: "11~3월",
      items: [
        { key: "w-lantern", name: "헤드랜턴", q: "해루질 헤드랜턴 방수", why: "야간 필수, 예비 배터리까지", icon: "🔦" },
        { key: "w-gloves", name: "해루질 방한장갑", q: "해루질 방한장갑", why: "냉수에서 손 보호", icon: "🧤" },
        { key: "w-waders", name: "해루질 가슴장화", q: "해루질 가슴장화", why: "겨울 갯벌·냉수 진입", icon: "🥾" },
        { key: "w-bucket", name: "채집통", q: "해루질 채집통 망사", why: "조과 보관, 물빠짐 중요", icon: "🪣" },
        { key: "w-tool", name: "뜰채·집게", q: "해루질 뜰채 집게", why: "낙지·문어·게 채집", icon: "🥢" },
        { key: "w-vest", name: "구명조끼", q: "구명조끼 자동팽창", why: "너울·수심 급변 대비", icon: "🦺" },
        { key: "w-hotpack", name: "핫팩·방한", q: "핫팩 대용량", why: "겨울 갯벌 체온 유지", icon: "🔥" },
        { key: "w-drybag", name: "방수팩", q: "스마트폰 방수팩", why: "폰·차키 보호", icon: "📱" }
      ]
    },
    springfall: {
      key: "springfall", label: "🌸 봄·가을 추천", monthsLabel: "4~5월·9~10월",
      items: [
        { key: "s-lantern", name: "헤드랜턴", q: "해루질 헤드랜턴 방수", why: "야간 필수, 예비 배터리까지", icon: "🔦" },
        { key: "s-gloves", name: "해루질 장갑", q: "해루질 장갑 5mm", why: "조개·암반 부상 방지", icon: "🧤" },
        { key: "s-waders", name: "해루질 가슴장화", q: "해루질 가슴장화", why: "아쿠아슈즈로 대체 가능", icon: "🥾" },
        { key: "s-suit", name: "3mm 웻슈트·방풍자켓", q: "3mm 웻슈트 방풍자켓", why: "수온 변화 대비", icon: "🧥" },
        { key: "s-bucket", name: "채집통", q: "해루질 채집통 망사", why: "조과 보관, 물빠짐 중요", icon: "🪣" },
        { key: "s-tool", name: "뜰채·집게", q: "해루질 뜰채 집게", why: "낙지·문어·게 채집", icon: "🥢" },
        { key: "s-vest", name: "구명조끼", q: "구명조끼 자동팽창", why: "너울·수심 급변 대비", icon: "🦺" },
        { key: "s-drybag", name: "방수팩", q: "스마트폰 방수팩", why: "폰·차키 보호", icon: "📱" }
      ]
    },
    summer: {
      key: "summer", label: "☀️ 여름 추천", monthsLabel: "6~8월",
      items: [
        { key: "u-lantern", name: "수중 헤드랜턴", q: "수중 헤드랜턴", why: "물속 시야 확보", icon: "🔦" },
        { key: "u-gloves", name: "해루질 장갑", q: "해루질 장갑 5mm", why: "조개·암반 부상 방지", icon: "🧤" },
        { key: "u-shoes", name: "아쿠아슈즈·아쿠아부츠", q: "아쿠아슈즈 아쿠아부츠", why: "암반 미끄럼 방지", icon: "🥾" },
        { key: "u-rash", name: "래쉬가드", q: "래쉬가드", why: "햇볕·해파리 대비", icon: "👕" },
        { key: "u-bucket", name: "채집통", q: "해루질 채집통 망사", why: "조과 보관, 물빠짐 중요", icon: "🪣" },
        { key: "u-tool", name: "뜰채·집게", q: "해루질 뜰채 집게", why: "낙지·문어·게 채집", icon: "🥢" },
        { key: "u-vest", name: "구명조끼", q: "구명조끼 자동팽창", why: "너울·수심 급변 대비", icon: "🦺" },
        { key: "u-mosquito", name: "모기기피제·방수팩", q: "모기기피제 방수팩", why: "여름 모기·폰 보호", icon: "🧴" }
      ]
    }
  };

  /* 월(1~12)에 맞는 계절 키: 11~3 겨울 / 4~5·9~10 봄·가을 / 6~8 여름 */
  function gearSeasonForMonth(month) {
    var m = Number(month);
    if (m === 11 || m === 12 || (m >= 1 && m <= 3)) return "winter";
    if (m >= 6 && m <= 8) return "summer";
    return "springfall";
  }

  /* 선택한 날짜(YYYY-MM-DD)에 맞는 계절 키. 날짜가 잘못되면 오늘 기준. */
  function gearSeasonForDate(iso) {
    var parts = String(iso || "").split("-");
    var month = Number(parts[1]);
    if (!month || month < 1 || month > 12) month = new Date().getMonth() + 1;
    return gearSeasonForMonth(month);
  }

  var SAFETY_RULES = [
    { t: "물때표를 두 번 확인하세요", d: "집을 나서기 전과 현장 도착 후, 간조 시각과 조위를 다시 확인합니다. 30분 차이로 물이 발목에서 무릎이 됩니다." },
    { t: "돌아올 시간을 먼저 정하세요", d: "간조 30분 전에는 무조건 육지로 나옵니다. 갯벌은 물이 차는 속도가 들어오는 속도보다 빠른 곳이 많습니다." },
    { t: "혼자 가지 마세요", d: "2인 1조가 기본입니다. 한 사람은 항상 육지 쪽에서 상황을 봅니다." },
    { t: "밤에는 불빛 두 개", d: "랜턴은 머리와 손에 하나씩. 예비 배터리는 방수팩에 넣어 둡니다." },
    { t: "파고 1m·풍속 10m/s면 취소", d: "이 앱의 안전 점수가 '주의' 이하이면 출조를 미루는 것이 맞습니다." },
    { t: "갯벌에서는 뛰지 마세요", d: "발이 빠지면 무릎 부상으로 이어집니다. 무릎까지 빠지면 몸을 낮춰 기어 나옵니다." },
    { t: "해산물은 바로 보관하세요", d: "여름철에는 아이스박스가 없으면 2시간 안에 상합니다." },
    { t: "출조 전 기상특보 확인", d: "풍랑주의보·태풍 정보는 이 앱의 예보보다 우선입니다." }
  ];

  var TIMER_SAFETY = [
    "모든 훈련은 물 밖(육상·수영장)에서, 감독자와 함께 진행합니다.",
    "숨참기 전 과호흡(hyperventilation)은 절대 금지입니다. 의식 소실의 가장 큰 원인입니다.",
    "휴식 시간은 정해진 시간을 지킵니다. 몸이 힘들면 라운드를 중단합니다.",
    "단독 수중 훈련, 수영장에서의 무감독 훈련은 사고로 이어집니다.",
    "어지럼·시야 흐림·손끝 저림이 오면 즉시 중단하고 호흡을 회복합니다."
  ];

  var REGIONS = ["전체", "서해", "남해", "동해", "제주"];

  /* 제휴 링크 설정: 발급받은 제휴 코드가 있으면 여기에 넣으세요.
     비어 있으면 일반 검색 링크로 연결됩니다. */
  var AFFILIATE = {
    coupangId: "",   // 예: "AF1234567"
    naverId: ""      // 예: "nexearch"
  };

  function gearLink(item) {
    if (AFFILIATE.coupangId) {
      return "https://link.coupang.com/a/" + encodeURIComponent(AFFILIATE.coupangId) + "?keyword=" + encodeURIComponent(item.q);
    }
    /* 제휴 코드가 없으면 쿠팡 검색으로 연결 (검색창과 같은 방식) */
    return "https://www.coupang.com/np/search?q=" + encodeURIComponent(item.q);
  }

  /* 장비 검색창용 링크: 제휴 코드가 있으면 제휴 검색 링크, 없으면 쿠팡 검색으로 연결 */
  function gearSearchLink(keyword) {
    var kw = String(keyword == null ? "" : keyword).trim();
    if (AFFILIATE.coupangId) {
      return "https://link.coupang.com/a/" + encodeURIComponent(AFFILIATE.coupangId) + "?keyword=" + encodeURIComponent(kw);
    }
    return "https://www.coupang.com/np/search?q=" + encodeURIComponent(kw);
  }

  /* AdSense 설정: 승인 후 실제 게시자 ID(ca-pub-...)와 광고 슬롯 ID를 넣으면
     앱이 광고 영역을 표시합니다. 비어 있는 동안에는 화면에 그리지 않습니다. */
  var ADSENSE = {
    client: "",       // 예: "ca-pub-1234567890123456"
    topSlot: "",      // 예: "1234567890"
    bottomSlot: ""    // 예: "0987654321"
  };

  function findSpot(id) {
    for (var i = 0; i < SPOTS.length; i++) if (SPOTS[i].id === id) return SPOTS[i];
    return null;
  }

  function nearestSpot(lat, lon) {
    var best = null, bestD = Infinity;
    SPOTS.forEach(function (s) {
      var d = haversine(lat, lon, s.lat, s.lon);
      if (d < bestD) { bestD = d; best = s; }
    });
    return { spot: best, km: bestD };
  }

  function haversine(lat1, lon1, lat2, lon2) {
    var R = 6371;
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLon = (lon2 - lon1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  return {
    SPOTS: SPOTS,
    SPECIES: SPECIES,
    GEAR: GEAR,
    GEAR_MODES: GEAR_MODES,
    GEAR_SEASONS: GEAR_SEASONS,
    gearSeasonForMonth: gearSeasonForMonth,
    gearSeasonForDate: gearSeasonForDate,
    SAFETY_RULES: SAFETY_RULES,
    TIMER_SAFETY: TIMER_SAFETY,
    REGIONS: REGIONS,
    AFFILIATE: AFFILIATE,
    ADSENSE: ADSENSE,
    gearLink: gearLink,
    gearSearchLink: gearSearchLink,
    findSpot: findSpot,
    nearestSpot: nearestSpot,
    haversine: haversine
  };
})();
