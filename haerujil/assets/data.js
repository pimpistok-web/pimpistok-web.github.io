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

  var SPECIES = ["낙지", "주꾸미", "꽃게", "백합", "동죽", "바지락", "키조개", "소라", "고둥", "문어", "굴", "홍합", "멍게", "광어", "우럭", "농어", "망둥어",
    "감성돔", "참돔", "돌돔", "볼락", "고등어", "삼치", "갈치", "갑오징어", "대문어", "쥐노래미", "방어", "전갱이", "도다리", "기타"];

  /* 바다낚시 모드에서 기본으로 골라 두는 어종 */
  var FISHING_SPECIES = ["감성돔", "참돔", "돌돔", "농어", "우럭", "광어", "볼락", "고등어", "삼치", "갈치", "주꾸미", "갑오징어", "문어", "대문어"];

  /* ---------------------------------------------------------
     어종별 금어기 · 금지체장 (v2.0)
     근거: 수산자원관리법 시행령 별표 1(금어기, 개정 2026. 6. 23. · 2026. 7. 1. 시행),
           별표 2(금지체장, 개정 2024. 6. 4.), 해양수산부 고시 제2024-40호(고등어 기간).
     기준 확인일 2026-12-19. 시·도지사 고시·조례로 더 강화될 수 있어 출조 전 재확인이 필요합니다.
     · sizeCm: 금지체장(이하 방생, 어류는 전장 / 갈치는 항문장)
     · weightG: 금지체중(대문어)
     · ban: [{ from:"MM-DD", to:"MM-DD" }] · banYears: 이 해에만 고시된 기간(고등어)
     --------------------------------------------------------- */
  var SPECIES_RULES = [
    { key: "gamsungdom", name: "감성돔", sizeCm: 25, basis: "전장", ban: [{ from: "05-01", to: "05-31" }],
      note: "" },
    { key: "chamdom", name: "참돔", sizeCm: 24, basis: "전장", ban: null, note: "" },
    { key: "dol-dom", name: "돌돔", sizeCm: 24, basis: "전장", ban: null, note: "" },
    { key: "neongeo", name: "농어", sizeCm: 30, basis: "전장", ban: null, note: "" },
    { key: "uruk", name: "우럭(조피볼락)", sizeCm: 23, basis: "전장", ban: null, note: "법령상 이름은 조피볼락" },
    { key: "gwangeo", name: "광어(넙치)", sizeCm: 35, basis: "전장", ban: null, note: "법령상 이름은 넙치" },
    { key: "bolrak", name: "볼락", sizeCm: 15, basis: "전장", ban: null, note: "" },
    { key: "godeungeo", name: "고등어", sizeCm: 21, basis: "전장", ban: [{ from: "05-01", to: "05-31" }], banYears: [2026],
      note: "2026년 고시(5.1~5.31) · 2027년 이후 기간은 매년 고시로 정함" },
    { key: "samchi", name: "삼치", ban: [{ from: "05-01", to: "05-31" }], note: "별도 금지체장 없음" },
    { key: "galchi", name: "갈치", sizeCm: 18, basis: "항문장", ban: [{ from: "07-01", to: "07-31" }],
      note: "금어기 7.1~7.31은 북위 33도 이북 해역 한정" },
    { key: "jukkumi", name: "주꾸미", ban: [{ from: "05-11", to: "08-31" }], note: "별도 금지체장 없음" },
    { key: "gapo", name: "갑오징어", ban: null, note: "부산광역시 등 지역 조례·고시에서 추가로 제한할 수 있음" },
    { key: "muneo", name: "문어(참문어)", ban: [{ from: "05-16", to: "06-30" }],
      note: "시·도지사가 5.1~9.15 중 46일 이상 지역별 고시 가능 · 별도 금지체장 없음" },
    { key: "daemuneo", name: "대문어", weightG: 600, ban: null, note: "속초시 조례 등 지역 제한 확인" }
  ];

  function parseISO(iso) {
    var p = String(iso || "").split("-");
    var y = Number(p[0]), m = Number(p[1]), d = Number(p[2]);
    if (!y || !m || !d) return null;
    return { y: y, m: m, md: (m < 10 ? "0" : "") + m + "-" + (d < 10 ? "0" : "") + d };
  }
  function banSpanText(span) {
    function t(x) { var a = String(x).split("-"); return Number(a[0]) + "." + Number(a[1]); }
    return t(span.from) + "~" + t(span.to);
  }
  /* 날짜(YYYY-MM-DD) 기준 상태: ban(금어기) / size(체장 주의) / ok(포획 가능) */
  function fishStatusForDate(rule, iso) {
    var p = parseISO(iso);
    if (!p) {
      var n = new Date();
      p = { y: n.getFullYear(), m: n.getMonth() + 1, md: (n.getMonth() + 1 < 10 ? "0" : "") + (n.getMonth() + 1) + "-" + (n.getDate() < 10 ? "0" : "") + n.getDate() };
    }
    var banHit = null, banUnknown = false;
    if (rule.ban && rule.ban.length) {
      if (rule.banYears && rule.banYears.indexOf(p.y) < 0) banUnknown = true;
      else {
        for (var i = 0; i < rule.ban.length; i++) {
          if (p.md >= rule.ban[i].from && p.md <= rule.ban[i].to) { banHit = rule.ban[i]; break; }
        }
      }
    }
    var sizeTxt = "";
    if (rule.sizeCm) sizeTxt = rule.sizeCm + "cm 이하 방생" + (rule.basis ? " (" + rule.basis + " 기준)" : "");
    else if (rule.weightG) sizeTxt = rule.weightG + "g 이하 방생";

    if (banHit) {
      return { cls: "ban", badge: "🔴 금어기", span: banSpanText(banHit), sizeTxt: sizeTxt,
        detail: "금어기 " + banSpanText(banHit) + (sizeTxt ? " · " + sizeTxt : "") };
    }
    if (banUnknown) {
      return { cls: "size", badge: "🟡 체장 주의", sizeTxt: sizeTxt, banUnknown: true,
        detail: (sizeTxt || "금지체장 없음") + " · 금어기는 해양수산부 고시 확인" };
    }
    if (sizeTxt) return { cls: "size", badge: "🟡 체장 주의", sizeTxt: sizeTxt, detail: sizeTxt };
    return { cls: "ok", badge: "🟢 포획 가능", sizeTxt: "", detail: "전국 금어기·금지체장 없음" };
  }

  /* 준비물 체크리스트 — 해루질 방식 2모드 (🥾 워킹 · 🤿 스킨)
     카드 상단 토글로 모드를 바꾸고, 체크 상태는 모드별로 따로 저장합니다. */
  var GEAR_MODES = {
    walking: {
      key: "walking", mode: "haerujil", label: "🥾 워킹",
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
      key: "skin", mode: "haerujil", label: "🤿 스킨",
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
    },

    /* ----- 바다낚시 준비물 프리셋 3종 (v2.0, 해루질 워킹·스킨과 저장 상태 분리) ----- */
    casting: {
      key: "casting", mode: "fishing", label: "🎯 원투낚시",
      note: "방파제·갯바위에서 멀리 던지는 원투(서프) 낚시 준비물",
      items: [
        { key: "cast-rod", name: "원투대 · 스피닝릴", why: "원거리 캐스팅용 장대와 릴", icon: "🎣" },
        { key: "cast-line", name: "합사 · 목줄 · 봉돌", why: "원투 채비 기본 소모품", icon: "🧵" },
        { key: "cast-bait", name: "미끼(갯지렁이·새우) · 바늘", why: "출조 전 미끼 확보", icon: "🪱" },
        { key: "cast-stand", name: "받침대 · 삼각대", why: "장대 거치, 챔질 준비", icon: "🦯" },
        { key: "cast-vest", name: "구명조끼", why: "방파제·갯바위 추락 대비", icon: "🦺" },
        { key: "cast-ruler", name: "줄자", why: "금지체장 확인 필수", icon: "📏" },
        { key: "cast-tool", name: "가위 · 플라이어", why: "목줄·바늘 정리", icon: "✂️" },
        { key: "cast-box", name: "수건 · 아이스박스", why: "손 건조 · 조과 보관", icon: "🧊" }
      ]
    },
    luring: {
      key: "luring", mode: "fishing", label: "🐟 루어·에깅",
      note: "가벼운 루어대와 에기로 공략하는 루어·에깅 준비물",
      items: [
        { key: "lure-rod", name: "루어대 · 스피닝릴", why: "가벼운 루어·에깅 전용", icon: "🎏" },
        { key: "lure-set", name: "에기 · 루어 세트", why: "오징어·삼치·농어 공략", icon: "🦑" },
        { key: "lure-line", name: "PE합사 · 쇼크리더", why: "바닥 걸림 대비", icon: "🧵" },
        { key: "lure-tool", name: "피시그립 · 랜딩툴", why: "어종 보호·안전한 릴리스", icon: "🗜️" },
        { key: "lure-vest", name: "구명조끼", why: "갯바위·방파제 추락 대비", icon: "🦺" },
        { key: "lure-ruler", name: "줄자", why: "금지체장 확인 필수", icon: "📏" },
        { key: "lure-plier", name: "가위 · 플라이어", why: "합사·바늘 정리", icon: "✂️" },
        { key: "lure-box", name: "수건 · 아이스박스", why: "손 건조 · 조과 보관", icon: "🧊" }
      ]
    },
    float: {
      key: "float", mode: "fishing", label: "🪶 찌낚시",
      note: "찌와 미끼로 입질을 보는 전통 찌낚시 준비물",
      items: [
        { key: "float-rig", name: "찌 · 찌받침대 · 수중찌", why: "수심에 맞춘 찌 채비", icon: "🎈" },
        { key: "float-rod", name: "낚싯대 · 릴", why: "상황에 맞는 대와 릴", icon: "🎣" },
        { key: "float-hook", name: "목줄 · 바늘 · 집어제", why: "입질 유도 기본 채비", icon: "🪝" },
        { key: "float-bait", name: "미끼(새우·갯지렁이)", why: "출조 전 미끼 확보", icon: "🪱" },
        { key: "float-vest", name: "구명조끼", why: "방파제·테트라포드 대비", icon: "🦺" },
        { key: "float-ruler", name: "줄자", why: "금지체장 확인 필수", icon: "📏" },
        { key: "float-tool", name: "가위 · 플라이어", why: "목줄·바늘 정리", icon: "✂️" },
        { key: "float-box", name: "수건 · 아이스박스", why: "손 건조 · 조과 보관", icon: "🧊" }
      ]
    }
  };

  /* 예전 코드와의 호환용: 기본(워킹) 모드 목록 */
  var GEAR = GEAR_MODES.walking.items;

  /* ---------------------------------------------------------
     알리익스프레스 어필리에이트 추적 링크 (v2.0 · 2026-12-19)
     AliExpress Affiliate Portals(portals.aliexpress.com) 링크 생성기에서
     Tracking ID "default" (Ship to: Korea)로 발급받은 실제 추적 링크입니다.
     키 = 장비 검색어(q). 여기에 없는 검색어는 일반 알리익스프레스 검색 URL로 엽니다.
     · 새 장비를 넣으면 포털에서 링크를 만든 뒤 여기 한 줄만 추가하면 됩니다.
     --------------------------------------------------------- */
  var ALI_LINKS = {
    "waterproof headlamp rechargeable": "https://s.click.aliexpress.com/e/_c2JoMqat",
    "diving flashlight underwater": "https://s.click.aliexpress.com/e/_c3nHtXhF",
    "fishing chest waders": "https://s.click.aliexpress.com/e/_c3021ZVx",
    "neoprene water shoes": "https://s.click.aliexpress.com/e/_c4tbjIM5",
    "fishing catch bag mesh": "https://s.click.aliexpress.com/e/_c4ndpqvP",
    "fishing wading belt": "https://s.click.aliexpress.com/e/_c3iRF4bF",
    "gaff hook stainless": "https://s.click.aliexpress.com/e/_c4WuabGt",
    "dive signal light": "https://s.click.aliexpress.com/e/_c42L89WH",
    "surface marker buoy diving": "https://s.click.aliexpress.com/e/_c37l2YK1",
    "life jacket fishing": "https://s.click.aliexpress.com/e/_c4tzqspf",
    "neoprene fishing gloves": "https://s.click.aliexpress.com/e/_c3zvw2Hf",
    "hand warmer hot pack": "https://s.click.aliexpress.com/e/_c4EG7p65",
    "3mm wetsuit": "https://s.click.aliexpress.com/e/_c4tQa5Ad",
    "waterproof phone pouch": "https://s.click.aliexpress.com/e/_c3KgEWVf",
    "rash guard": "https://s.click.aliexpress.com/e/_c3dCdfVb",
    "mosquito repellent spray": "https://s.click.aliexpress.com/e/_c4lfUvdT",
    "surf casting fishing rod": "https://s.click.aliexpress.com/e/_c3ICbXnB",
    "lure fishing rod": "https://s.click.aliexpress.com/e/_c3cFl4Gz",
    "spinning fishing reel": "https://s.click.aliexpress.com/e/_c4r0NHFJ",
    "squid jig lure set": "https://s.click.aliexpress.com/e/_c4lxTUIp",
    "braided fishing line": "https://s.click.aliexpress.com/e/_c3bHY8AZ",
    "tackle box fishing": "https://s.click.aliexpress.com/e/_c3ndy3ZT",
    "cooler box ice box": "https://s.click.aliexpress.com/e/_c3oaGAtX",
    "fish gripper pliers": "https://s.click.aliexpress.com/e/_c4Uuh4SZ"
  };

  /* 해루질 공통 장비 10종 — 두루 쓰는 해루질 장비 (계절 목록마다 맨 앞에 붙습니다) */
  var HAE_CORE_GEAR = [
    { key: "h-headlamp", name: "헤드랜턴", q: "waterproof headlamp rechargeable", why: "야간 필수, 예비 배터리까지", icon: "🔦" },
    { key: "h-uwlamp", name: "수중 랜턴", q: "diving flashlight underwater", why: "물속 시야 확보, 방수등급 확인", icon: "🔆" },
    { key: "h-waders", name: "해루질 가슴장화", q: "fishing chest waders", why: "수심 20cm 이상 진입 (일반 장화 아님)", icon: "🥾" },
    { key: "h-shoes", name: "워터슈즈 · 삭스", q: "neoprene water shoes", why: "암반 미끄럼·찰과상 방지", icon: "👟" },
    { key: "h-net", name: "조과망", q: "fishing catch bag mesh", why: "조과 보관, 물빠짐 중요", icon: "🧶" },
    { key: "h-belt", name: "고무벨트(조과망 걸이)", q: "fishing wading belt", why: "조과망 허리 고정용, 비어업인 기준 준수", icon: "➰" },
    { key: "h-gaff", name: "외갈고리", q: "gaff hook stainless", why: "문어·낙지·게 채집용", icon: "🪝" },
    { key: "h-signal", name: "인식등", q: "dive signal light", why: "야간 위치 식별, 예비 1개", icon: "🚨" },
    { key: "h-smb", name: "SMB(수중부표)", q: "surface marker buoy diving", why: "선박 왕래 시 위치 표시(선택)", icon: "🎈" },
    { key: "h-vest", name: "구명조끼", q: "life jacket fishing", why: "너울·수심 급변 대비", icon: "🦺" }
  ];

  /* 계절별 추천 장비 (해루질 모드 장비 최저가 카드 12종 = 공통 10종 + 계절 2종)
     선택한 날짜의 월에 따라 자동으로 바뀝니다.
     · 겨울(11~3월) / 봄·가을(4~5월, 9~10월) / 여름(6~8월) */
  var GEAR_SEASONS = {
    winter: {
      key: "winter", label: "❄️ 겨울 추천", monthsLabel: "11~3월",
      extra: [
        { key: "w-gloves", name: "해루질 방한장갑", q: "neoprene fishing gloves", why: "냉수에서 손 보호", icon: "🧤" },
        { key: "w-hotpack", name: "핫팩", q: "hand warmer hot pack", why: "겨울 갯벌 체온 유지", icon: "🔥" }
      ]
    },
    springfall: {
      key: "springfall", label: "🌸 봄·가을 추천", monthsLabel: "4~5월·9~10월",
      extra: [
        { key: "s-suit", name: "3mm 웻슈트", q: "3mm wetsuit", why: "수온 변화 대비", icon: "🧥" },
        { key: "s-drybag", name: "방수팩", q: "waterproof phone pouch", why: "폰·차키 보호", icon: "📱" }
      ]
    },
    summer: {
      key: "summer", label: "☀️ 여름 추천", monthsLabel: "6~8월",
      extra: [
        { key: "u-rash", name: "래쉬가드", q: "rash guard", why: "햇볕·해파리 대비", icon: "👕" },
        { key: "u-mosquito", name: "모기기피제", q: "mosquito repellent spray", why: "여름 야간 모기·벌레 대비", icon: "🧴" }
      ]
    }
  };
  /* 계절별 items를 코드에서 바로 쓰기 편하게 합쳐 둡니다 (공통 10 + 계절 2 = 12종) */
  Object.keys(GEAR_SEASONS).forEach(function (k) {
    GEAR_SEASONS[k].items = HAE_CORE_GEAR.concat(GEAR_SEASONS[k].extra);
  });

  /* 낚시 장비 최저가 카드 — 바다낚시 모드에서 보여 주는 9종 */
  var FISHING_GEAR = [
    { key: "f-surf", name: "원투대", q: "surf casting fishing rod", why: "방파제·갯바위 원거리 캐스팅", icon: "🎣" },
    { key: "f-lure", name: "루어대", q: "lure fishing rod", why: "루어·에깅 전용 경량대", icon: "🎏" },
    { key: "f-reel", name: "스피닝 릴", q: "spinning fishing reel", why: "원투·루어 공용, 드랙 확인", icon: "⚙️" },
    { key: "f-egi", name: "에기 · 루어 세트", q: "squid jig lure set", why: "오징어·삼치·농어 공략", icon: "🦑" },
    { key: "f-line", name: "합사 · 목줄", q: "braided fishing line", why: "PE합사·쇼크리더 소모품", icon: "🧵" },
    { key: "f-tackle", name: "태클박스", q: "tackle box fishing", why: "바늘·봉돌·에기 정리", icon: "🧰" },
    { key: "f-vest", name: "구명조끼", q: "life jacket fishing", why: "갯바위·방파제 추락 대비", icon: "🦺" },
    { key: "f-ice", name: "아이스박스", q: "cooler box ice box", why: "조과 신선 보관", icon: "🧊" },
    { key: "f-grip", name: "피시그립 · 플라이어", q: "fish gripper pliers", why: "안전한 릴리스·바늘 정리", icon: "🗜️" }
  ];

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

  /* 바다낚시 모드 안전 수칙 (v2.0) */
  var FISHING_RULES = [
    { t: "구명조끼는 항상 착용하세요", d: "방파제·갯바위·테트라포드에서의 추락이 가장 흔한 사고입니다. 자동팽창식이나 부력조끼를 입습니다." },
    { t: "테트라포드 위에 오르지 마세요", d: "미끄러운 콘크리트 블록 사이로 빠지면 혼자 빠져나오기 어렵습니다. 발 디딜 곳이 분명한 자리에서만 낚시합니다." },
    { t: "출조 전 기상특보·너울 확인", d: "풍랑주의보나 너울성 파도 예보가 있으면 갯바위 출조는 미룹니다. 이 앱의 입질 타임보다 기상특보가 우선입니다." },
    { t: "금어기·금지체장을 지키세요", d: "어종별 금어기와 금지체장은 낚시인에게도 적용됩니다. '🚦 어종별 금어기·금지체장' 카드로 출조 전에 확인하세요." },
    { t: "혼자 갈 때는 위치를 알리세요", d: "출조 전 지인에게 포인트와 귀가 시각을 알리고, 휴대폰을 방수팩에 넣어 배터리를 아낍니다." },
    { t: "바늘과 낚싯줄은 가져오세요", d: "플라이어·가위로 안전하게 정리하고, 해안에 바늘·낚싯줄을 버리지 않습니다." },
    { t: "파고 1m·풍속 10m/s면 취소", d: "안전 점수가 '주의' 이하이거나 바람이 강하면 캐스팅 자체가 위험합니다." },
    { t: "조과는 아이스박스에 바로", d: "여름철 어패류는 2시간 안에 상합니다. 손을 씻고 조과를 신선하게 보관합니다." }
  ];

  var TIMER_SAFETY = [
    "모든 훈련은 물 밖(육상·수영장)에서, 감독자와 함께 진행합니다.",
    "숨참기 전 과호흡(hyperventilation)은 절대 금지입니다. 의식 소실의 가장 큰 원인입니다.",
    "휴식 시간은 정해진 시간을 지킵니다. 몸이 힘들면 라운드를 중단합니다.",
    "단독 수중 훈련, 수영장에서의 무감독 훈련은 사고로 이어집니다.",
    "어지럼·시야 흐림·손끝 저림이 오면 즉시 중단하고 호흡을 회복합니다."
  ];

  var REGIONS = ["전체", "서해", "남해", "동해", "제주"];

  /* 제휴(어필리에이트) 설정 — 알리익스프레스 어필리에이트 (2026-12-17 승인)
     · trackingId: AliExpress Affiliate Portals의 Tracking ID ("default")
     · 장비 카드의 링크는 ALI_LINKS의 실제 추적 링크를 쓰고, 없는 검색어는 알리익스프레스 검색 URL로 연결합니다. */
  var AFFILIATE = {
    aliexpressTrackingId: "default",
    disclosure: "이 링크를 통해 구매하시면 소정의 제휴 수수료를 받을 수 있습니다."
  };

  function gearLink(item) {
    if (!item) return gearSearchLink("");
    if (item.aff) return item.aff;
    var q = String(item.q == null ? "" : item.q).trim();
    if (ALI_LINKS[q]) return ALI_LINKS[q];
    return gearSearchLink(q);
  }

  /* 장비 검색창용 링크: 알리익스프레스 검색 결과로 연결 */
  function gearSearchLink(keyword) {
    var kw = String(keyword == null ? "" : keyword).trim();
    if (!kw) return "https://www.aliexpress.com/";
    return "https://www.aliexpress.com/w/wholesale-" + encodeURIComponent(kw.replace(/\s+/g, "-")) + ".html";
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
    FISHING_SPECIES: FISHING_SPECIES,
    SPECIES_RULES: SPECIES_RULES,
    fishStatusForDate: fishStatusForDate,
    GEAR: GEAR,
    GEAR_MODES: GEAR_MODES,
    GEAR_SEASONS: GEAR_SEASONS,
    FISHING_GEAR: FISHING_GEAR,
    gearSeasonForMonth: gearSeasonForMonth,
    gearSeasonForDate: gearSeasonForDate,
    SAFETY_RULES: SAFETY_RULES,
    FISHING_RULES: FISHING_RULES,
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
