/* 2027 Seasonal & Country-Holiday Calendar — data, themes, i18n
   Holiday sources (verified 2026-12-16):
   - KR: 우주항공청 2027년 월력요항 + 관공서의 공휴일에 관한 규정 (2026-04-30 개정, 노동절·제헌절 공휴일)
   - US: OPM 2027 Federal Holiday Schedule (observed dates)
   - JP: 内閣府・国立天文台 令和9年(2027) 国民の祝日
   - UK: GOV.UK Bank holidays 2027 (England & Wales)
   - CA: Canada Labour Code general holidays 2027 (federal)
   - AU: Fair Work Ombudsman / Tourism Australia 2027 national holidays
*/
(function (global) {
  "use strict";
  var YEAR = 2027;

  function H(date, ko, en, ja, type, note) {
    return { date: date, ko: ko, en: en, ja: ja, type: type || "public", note: note || "" };
  }

  var COUNTRIES = {
    KR: {
      code: "KR", flag: "🇰🇷", defaultLang: "ko",
      name: { ko: "대한민국", en: "South Korea", ja: "韓国" },
      source: {
        ko: "우주항공청 2027 월력요항 · 2026년 개정 공휴일 규정 반영 (임시공휴일 제외)",
        en: "2027 Korean government calendar (incl. 2026 holiday rule amendments; temporary holidays excluded)",
        ja: "韓国政府 2027年暦要項・2026年改正祝日法準拠（臨時休日を除く）"
      },
      holidays: [
        H("2027-01-01", "신정", "New Year's Day", "元日"),
        H("2027-02-06", "설날 연휴", "Seollal Holiday", "旧正月連休", "public", { ko: "음력 12/30", en: "Lunar 12/30", ja: "旧暦12/30" }),
        H("2027-02-07", "설날", "Seollal (Lunar New Year)", "旧正月", "public", { ko: "음력 1/1", en: "Lunar 1/1", ja: "旧暦1/1" }),
        H("2027-02-08", "설날 연휴", "Seollal Holiday", "旧正月連休", "public", { ko: "음력 1/2", en: "Lunar 1/2", ja: "旧暦1/2" }),
        H("2027-02-09", "설날 대체공휴일", "Seollal Substitute Holiday", "旧正月 振替休日", "sub", { ko: "설날(2/7) 대체", en: "Substitute for Feb 7", ja: "2/7の振替" }),
        H("2027-03-01", "삼일절", "Independence Movement Day", "三一節"),
        H("2027-05-01", "노동절", "Labor Day", "メーデー"),
        H("2027-05-03", "노동절 대체공휴일", "Labor Day Substitute Holiday", "メーデー 振替休日", "sub", { ko: "노동절(5/1) 대체", en: "Substitute for May 1", ja: "5/1の振替" }),
        H("2027-05-05", "어린이날", "Children's Day", "こどもの日"),
        H("2027-05-13", "부처님오신날", "Buddha's Birthday", "釈迦誕生日", "public", { ko: "음력 4/8", en: "Lunar 4/8", ja: "旧暦4/8" }),
        H("2027-06-06", "현충일", "Memorial Day", "顕忠日"),
        H("2027-07-17", "제헌절", "Constitution Day", "制憲節"),
        H("2027-07-19", "제헌절 대체공휴일", "Constitution Day Substitute Holiday", "制憲節 振替休日", "sub", { ko: "제헌절(7/17) 대체", en: "Substitute for Jul 17", ja: "7/17の振替" }),
        H("2027-08-15", "광복절", "Liberation Day", "光復節"),
        H("2027-08-16", "광복절 대체공휴일", "Liberation Day Substitute Holiday", "光復節 振替休日", "sub", { ko: "광복절(8/15) 대체", en: "Substitute for Aug 15", ja: "8/15の振替" }),
        H("2027-09-14", "추석 연휴", "Chuseok Holiday", "秋夕連休", "public", { ko: "음력 8/14", en: "Lunar 8/14", ja: "旧暦8/14" }),
        H("2027-09-15", "추석", "Chuseok (Korean Thanksgiving)", "秋夕", "public", { ko: "음력 8/15", en: "Lunar 8/15", ja: "旧暦8/15" }),
        H("2027-09-16", "추석 연휴", "Chuseok Holiday", "秋夕連休", "public", { ko: "음력 8/16", en: "Lunar 8/16", ja: "旧暦8/16" }),
        H("2027-10-03", "개천절", "National Foundation Day", "開天節"),
        H("2027-10-04", "개천절 대체공휴일", "National Foundation Day Substitute Holiday", "開天節 振替休日", "sub", { ko: "개천절(10/3) 대체", en: "Substitute for Oct 3", ja: "10/3の振替" }),
        H("2027-10-09", "한글날", "Hangul Day", "ハングルの日"),
        H("2027-10-11", "한글날 대체공휴일", "Hangul Day Substitute Holiday", "ハングルの日 振替休日", "sub", { ko: "한글날(10/9) 대체", en: "Substitute for Oct 9", ja: "10/9の振替" }),
        H("2027-12-25", "성탄절", "Christmas Day", "クリスマス"),
        H("2027-12-27", "성탄절 대체공휴일", "Christmas Substitute Holiday", "クリスマス 振替休日", "sub", { ko: "성탄절(12/25) 대체", en: "Substitute for Dec 25", ja: "12/25の振替" })
      ],
      notable: [
        H("2027-02-14", "밸런타인데이", "Valentine's Day", "バレンタインデー", "notable"),
        H("2027-03-14", "화이트데이", "White Day", "ホワイトデー", "notable"),
        H("2027-04-05", "식목일", "Arbor Day", "植木日", "notable"),
        H("2027-05-08", "어버이날", "Parents' Day", "父母の日", "notable"),
        H("2027-05-15", "스승의날", "Teachers' Day", "教師の日", "notable"),
        H("2027-06-25", "한국전쟁일", "Korean War Memorial Day", "朝鮮戦争記念日", "notable"),
        H("2027-11-11", "농업인의 날 · 빼빼로데이", "Farmers' Day · Pepero Day", "農業人の日・ペペロデー", "notable"),
        H("2027-12-22", "동지", "Winter Solstice", "冬至", "notable")
      ]
    },
    US: {
      code: "US", flag: "🇺🇸", defaultLang: "en",
      name: { ko: "미국", en: "United States", ja: "アメリカ" },
      source: {
        ko: "OPM 2027 연방 공휴일 일정 (주말 공휴일은 대체일 기준)",
        en: "OPM 2027 Federal Holiday Schedule (observed dates)",
        ja: "米国人事管理局(OPM) 2027年連邦祝日（振替日基準）"
      },
      holidays: [
        H("2027-01-01", "신정", "New Year's Day", "元日"),
        H("2027-01-18", "마틴 루터 킹 주니어의 날", "Birthday of Martin Luther King, Jr.", "キング牧師記念日"),
        H("2027-02-15", "워싱턴 탄생일 (대통령의 날)", "Washington's Birthday (Presidents' Day)", "大統領の日"),
        H("2027-05-31", "현충일 (메모리얼 데이)", "Memorial Day", "戦没者追悼の日"),
        H("2027-06-18", "준틴스 (대체일)", "Juneteenth National Independence Day (observed)", "ジューンティーンス（振替）", "sub", { ko: "실제 6/19(토)", en: "Actual date Jun 19", ja: "実際は6/19" }),
        H("2027-07-05", "독립기념일 (대체일)", "Independence Day (observed)", "独立記念日（振替）", "sub", { ko: "실제 7/4(일)", en: "Actual date Jul 4", ja: "実際は7/4" }),
        H("2027-09-06", "노동절 (레이버 데이)", "Labor Day", "レイバーデー"),
        H("2027-10-11", "콜럼버스 데이", "Columbus Day", "コロンブスデー"),
        H("2027-11-11", "재향군인의 날", "Veterans Day", "退役軍人の日"),
        H("2027-11-25", "추수감사절", "Thanksgiving Day", "感謝祭"),
        H("2027-12-24", "크리스마스 (대체일)", "Christmas Day (observed)", "クリスマス（振替）", "sub", { ko: "실제 12/25(토)", en: "Actual date Dec 25", ja: "実際は12/25" })
      ],
      notable: []
    },
    JP: {
      code: "JP", flag: "🇯🇵", defaultLang: "ja",
      name: { ko: "일본", en: "Japan", ja: "日本" },
      source: {
        ko: "내각부·국립천문대 2027년 국민의 공휴일 (振替休日 포함)",
        en: "Cabinet Office / NAOJ 2027 national holidays (incl. substitute holiday)",
        ja: "内閣府・国立天文台 令和9年(2027) 国民の祝日"
      },
      holidays: [
        H("2027-01-01", "원단", "New Year's Day", "元日"),
        H("2027-01-11", "성인의 날", "Coming of Age Day", "成人の日"),
        H("2027-02-11", "건국기념일", "National Foundation Day", "建国記念の日"),
        H("2027-02-23", "천황탄생일", "Emperor's Birthday", "天皇誕生日"),
        H("2027-03-21", "춘분의 날", "Vernal Equinox Day", "春分の日"),
        H("2027-03-22", "대체휴일 (춘분의 날)", "Substitute Holiday (Vernal Equinox)", "振替休日", "sub", { ko: "춘분의 날(3/21) 대체", en: "Substitute for Mar 21", ja: "3/21の振替" }),
        H("2027-04-29", "쇼와의 날", "Showa Day", "昭和の日"),
        H("2027-05-03", "헌법기념일", "Constitution Memorial Day", "憲法記念日"),
        H("2027-05-04", "녹색의 날", "Greenery Day", "みどりの日"),
        H("2027-05-05", "어린이날", "Children's Day", "こどもの日"),
        H("2027-07-19", "바다의 날", "Marine Day", "海の日"),
        H("2027-08-11", "산의 날", "Mountain Day", "山の日"),
        H("2027-09-20", "경로의 날", "Respect for the Aged Day", "敬老の日"),
        H("2027-09-23", "추분의 날", "Autumnal Equinox Day", "秋分の日"),
        H("2027-10-11", "스포츠의 날", "Sports Day", "スポーツの日"),
        H("2027-11-03", "문화의 날", "Culture Day", "文化の日"),
        H("2027-11-23", "근로감사의 날", "Labor Thanksgiving Day", "勤労感謝の日")
      ],
      notable: []
    },
    UK: {
      code: "UK", flag: "🇬🇧", defaultLang: "en",
      name: { ko: "영국", en: "United Kingdom", ja: "イギリス" },
      source: {
        ko: "GOV.UK 2027 은행 휴일 (잉글랜드·웨일스)",
        en: "GOV.UK bank holidays 2027 (England & Wales)",
        ja: "GOV.UK 2027年バンクホリデー（イングランド・ウェールズ）"
      },
      holidays: [
        H("2027-01-01", "신정", "New Year's Day", "元日"),
        H("2027-03-26", "성금요일", "Good Friday", "聖金曜日"),
        H("2027-03-29", "부활절 월요일", "Easter Monday", "イースター・マンデー"),
        H("2027-05-03", "5월 초 은행 휴일", "Early May bank holiday", "5月初旬バンクホリデー"),
        H("2027-05-31", "봄 은행 휴일", "Spring bank holiday", "春のバンクホリデー"),
        H("2027-08-30", "여름 은행 휴일", "Summer bank holiday", "夏のバンクホリデー"),
        H("2027-12-27", "크리스마스 (대체일)", "Christmas Day (substitute day)", "クリスマス（振替日）", "sub", { ko: "실제 12/25(토)", en: "Actual date Dec 25", ja: "実際は12/25" }),
        H("2027-12-28", "박싱 데이 (대체일)", "Boxing Day (substitute day)", "ボクシングデー（振替日）", "sub", { ko: "실제 12/26(일)", en: "Actual date Dec 26", ja: "実際は12/26" })
      ],
      notable: []
    },
    CA: {
      code: "CA", flag: "🇨🇦", defaultLang: "en",
      name: { ko: "캐나다", en: "Canada", ja: "カナダ" },
      source: {
        ko: "Canada Labour Code 2027 연방 일반 공휴일 (주별 공휴일은 제외)",
        en: "Canada Labour Code 2027 general holidays (federal; provincial holidays excluded)",
        ja: "カナダ労働法 2027年連邦祝日（州独自の祝日を除く）"
      },
      holidays: [
        H("2027-01-01", "신정", "New Year's Day", "元日"),
        H("2027-03-26", "성금요일", "Good Friday", "聖金曜日"),
        H("2027-05-24", "빅토리아 데이", "Victoria Day", "ビクトリアデー"),
        H("2027-07-01", "캐나다의 날", "Canada Day", "カナダデー"),
        H("2027-09-06", "노동절", "Labour Day", "レイバーデー"),
        H("2027-09-30", "진실과 화해의 날", "National Day for Truth and Reconciliation", "真実と和解の日"),
        H("2027-10-11", "추수감사절", "Thanksgiving", "感謝祭"),
        H("2027-11-11", "현충일 (레메브런스 데이)", "Remembrance Day", "戦没者追悼の日"),
        H("2027-12-25", "크리스마스", "Christmas Day", "クリスマス"),
        H("2027-12-26", "박싱 데이", "Boxing Day", "ボクシングデー"),
        H("2027-12-27", "크리스마스 (대체일)", "Christmas Day (observed)", "クリスマス（振替）", "sub", { ko: "12/25(토) 대체", en: "Substitute for Dec 25", ja: "12/25の振替" }),
        H("2027-12-28", "박싱 데이 (대체일)", "Boxing Day (observed)", "ボクシングデー（振替）", "sub", { ko: "12/26(일) 대체", en: "Substitute for Dec 26", ja: "12/26の振替" })
      ],
      notable: []
    },
    AU: {
      code: "AU", flag: "🇦🇺", defaultLang: "en",
      name: { ko: "호주", en: "Australia", ja: "オーストラリア" },
      source: {
        ko: "Fair Work Ombudsman 2027 전국 공휴일 (주별 공휴일은 제외)",
        en: "Fair Work Ombudsman 2027 national public holidays (state holidays excluded)",
        ja: "Fair Work Ombudsman 2027年全国祝日（州独自の祝日を除く）"
      },
      holidays: [
        H("2027-01-01", "신정", "New Year's Day", "元日"),
        H("2027-01-26", "호주의 날", "Australia Day", "オーストラリアデー"),
        H("2027-03-26", "성금요일", "Good Friday", "聖金曜日"),
        H("2027-03-27", "부활절 토요일", "Easter Saturday", "イースター・サタデー"),
        H("2027-03-28", "부활절 일요일", "Easter Sunday", "イースター・サンデー"),
        H("2027-03-29", "부활절 월요일", "Easter Monday", "イースター・マンデー"),
        H("2027-04-25", "안작 데이", "Anzac Day", "アンザックデー"),
        H("2027-04-26", "안작 데이 (대체일)", "Anzac Day (observed)", "アンザックデー（振替）", "sub", { ko: "대부분 주 · 빅토리아주 제외", en: "Most states; excluding Victoria", ja: "大部分の州（ビクトリア州を除く）" }),
        H("2027-06-14", "국왕 탄생일", "King's Birthday", "国王誕生日", "public", { ko: "대부분 주 (QLD·WA 별도)", en: "Most states (QLD & WA differ)", ja: "大部分の州（QLD・WAは別日）" }),
        H("2027-12-25", "크리스마스", "Christmas Day", "クリスマス"),
        H("2027-12-26", "박싱 데이", "Boxing Day", "ボクシングデー"),
        H("2027-12-27", "크리스마스 (대체일)", "Christmas Day (observed)", "クリスマス（振替）", "sub", { ko: "12/25(토) 대체", en: "Substitute for Dec 25", ja: "12/25の振替" }),
        H("2027-12-28", "박싱 데이 (대체일)", "Boxing Day (observed)", "ボクシングデー（振替）", "sub", { ko: "12/26(일) 대체", en: "Substitute for Dec 26", ja: "12/26の振替" })
      ],
      notable: []
    }
  };

  var MONTHS = [
    { m: 1, ko: "1월", en: "January", ja: "1月", theme: { ko: "겨울 설원과 소나무", en: "Winter Snow & Pines", ja: "冬の雪と松" }, accent: "#9cc4ee", photo: "assets/photos/month_01.jpg" },
    { m: 2, ko: "2월", en: "February", ja: "2月", theme: { ko: "매화와 늦서리", en: "Plum Blossom & Late Frost", ja: "梅と遅霜" }, accent: "#f2a7c3", photo: "assets/photos/month_02.jpg" },
    { m: 3, ko: "3월", en: "March", ja: "3月", theme: { ko: "봄 벚꽃", en: "Spring Cherry Blossoms", ja: "春の桜" }, accent: "#f7bfd3", photo: "assets/photos/month_03.jpg" },
    { m: 4, ko: "4월", en: "April", ja: "4月", theme: { ko: "봄 들판과 튤립", en: "Spring Tulips", ja: "春のチューリップ" }, accent: "#ff8fa3", photo: "assets/photos/month_04.jpg" },
    { m: 5, ko: "5월", en: "May", ja: "5月", theme: { ko: "초록 숲", en: "Fresh Green Forest", ja: "新緑の森" }, accent: "#8fd694", photo: "assets/photos/month_05.jpg" },
    { m: 6, ko: "6월", en: "June", ja: "6月", theme: { ko: "초여름 수국", en: "Early Summer Hydrangea", ja: "初夏の紫陽花" }, accent: "#a5b8f5", photo: "assets/photos/month_06.jpg" },
    { m: 7, ko: "7월", en: "July", ja: "7月", theme: { ko: "여름 바다와 햇살", en: "Summer Ocean & Sunlight", ja: "夏の海と陽光" }, accent: "#5fd8e6", photo: "assets/photos/month_07.jpg" },
    { m: 8, ko: "8월", en: "August", ja: "8月", theme: { ko: "해안 노을", en: "Coastal Sunset", ja: "海辺の夕焼け" }, accent: "#ffb36b", photo: "assets/photos/month_08.jpg" },
    { m: 9, ko: "9월", en: "September", ja: "9月", theme: { ko: "가을 코스모스", en: "Autumn Cosmos", ja: "秋のコスモス" }, accent: "#f59ac8", photo: "assets/photos/month_09.jpg" },
    { m: 10, ko: "10월", en: "October", ja: "10月", theme: { ko: "가을 단풍", en: "Autumn Maple Foliage", ja: "秋の紅葉" }, accent: "#ff9c5b", photo: "assets/photos/month_10.jpg" },
    { m: 11, ko: "11월", en: "November", ja: "11月", theme: { ko: "늦가을 안개", en: "Late Autumn Mist", ja: "晩秋の霧" }, accent: "#e9c98a", photo: "assets/photos/month_11.jpg" },
    { m: 12, ko: "12월", en: "December", ja: "12月", theme: { ko: "겨울 오로라와 오두막 불빛", en: "Winter Aurora & Cabin Lights", ja: "冬のオーロラと小屋の灯り" }, accent: "#8fe3c8", photo: "assets/photos/month_12.jpg" }
  ];

  var WEEKDAYS = {
    ko: ["일", "월", "화", "수", "목", "금", "토"],
    en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    ja: ["日", "月", "火", "水", "木", "金", "土"]
  };

  var LANGUAGES = [
    { code: "ko", label: "한국어" },
    { code: "en", label: "English" },
    { code: "ja", label: "日本語" }
  ];

  var I18N = {
    ko: {
      appTitle: "2027 계절 달력",
      appTagline: "계절 사진과 세계 공휴일, D-Day를 한눈에",
      ctrlCountry: "국가별 공휴일",
      ctrlLanguage: "언어",
      today: "오늘",
      prevMonth: "이전 달",
      nextMonth: "다음 달",
      viewCalendar: "달력 보기",
      viewPc: "PC 월페이퍼 모드",
      pcExit: "일반 보기로",
      pcFullscreen: "브라우저 전체 화면",
      pcFullscreenExit: "전체 화면 종료",
      pcCompactOn: "작게 보기 (위젯)",
      pcCompactOff: "전체 화면 보기",
      pcPopout: "작은 창으로 띄우기",
      pcSizeLabel: "PC 화면 크기",
      pcPopoutOpened: "작은 달력 창을 열었습니다.",
      pcPopoutBlocked: "팝업이 차단되어 작은 창을 열지 못했습니다. 주소창의 팝업 허용을 확인해 주세요.",
      pcHint: "PC 모드 — ESC로 돌아가기",
      weekdays: ["일", "월", "화", "수", "목", "금", "토"],
      holidaysTitle: "이 달의 공휴일",
      holidaysNone: "이 달에는 공휴일이 없습니다.",
      notableTitle: "기념일 · 절기",
      memoTitle: "이번 달 메모",
      memoPlaceholder: "이번 달 메모, 목표, 일정을 적어 두세요...",
      memoSaved: "저장됨",
      memoClear: "지우기",
      memoEmptyNote: "메모를 쓰면 PC 배경화면 PNG와 인쇄물에도 함께 담깁니다.",
      ddayTitle: "다가오는 D-Day",
      ddayEmpty: "등록된 D-Day가 없습니다. 아래에서 추가해 보세요.",
      ddayAdd: "D-Day 추가",
      ddayNamePlaceholder: "제목 (예: 생일, 여행, 시험)",
      ddayDateLabel: "날짜",
      ddayRepeat: "매년 반복",
      ddayNotify: "알림 받기",
      ddaySave: "추가",
      ddayDelete: "삭제",
      ddayToday: "오늘",
      ddayLeft: "일 남음",
      ddayPassed: "일 지남",
      ddayAnniversary: "기념일",
      ddayBadgeToday: "D-DAY",
      notifyTitle: "브라우저 알림",
      notifyOn: "허용됨",
      notifyOff: "꺼짐",
      notifyDenied: "차단됨",
      notifyEnable: "알림 허용",
      notifyTest: "테스트 알림",
      notifyNote: "웹 알림은 이 브라우저(또는 설치한 PWA·고정해 둔 탭)가 열려 있을 때만 표시됩니다. D-7·D-1·D-DAY에 알려 드립니다.",
      notifyEnabledMsg: "알림이 허용되었습니다.",
      notifyDeniedMsg: "알림이 차단되어 있습니다. 브라우저 주소창의 사이트 설정에서 알림을 '허용'으로 바꿔 주세요.",
      notifyUnsupported: "이 브라우저는 알림을 지원하지 않습니다.",
      notifyTestTitle: "테스트 알림 — 2027 계절 달력",
      notifyTestBody: "D-Day 알림이 정상적으로 동작합니다.",
      notifyAlertTitle: "다가오는 일정",
      exportTitle: "내보내기 · 저장",
      exportPng: "PC 배경화면 PNG (1920×1080)",
      exportPrint: "A4 인쇄 / PDF로 저장",
      exportNote: "PNG에는 지금 보는 달의 계절 사진·선택한 국가의 공휴일·내 D-Day·메모가 담깁니다.",
      exportDone: "PNG 파일을 저장했습니다.",
      installTitle: "PC 앱처럼 쓰기 (Windows / Chrome)",
      installSteps: [
        "Chrome에서 이 페이지를 연 뒤 주소창 오른쪽의 설치 아이콘(또는 ⋮ → '앱 저장')을 눌러 앱으로 설치합니다.",
        "Chrome 설정 → 시스템 → 'Google Chrome을 컴퓨터 시작 시 실행'을 켜면 PC를 켤 때마다 달력이 자동으로 열립니다. (직접 등록: Win+R → shell:startup → Chrome 바로가기 넣기)",
        "알림을 허용하면 D-Day·D-1·D-7에 브라우저 알림이 옵니다. 알림은 브라우저나 설치한 앱이 열려 있을 때만 동작합니다."
      ],
      photoCredit: "사진 출처: Wikimedia Commons (CC0 · Public Domain · CC BY) — 자세한 크레딧은 README 참고",
      printTitle: "A4 인쇄 미리보기",
      printHint: "인쇄 대화상자에서 용지 방향을 '가로', 여백을 '없음'으로 고르면 가장 깔끔합니다.",
      bannerPrefix: "D-Day 알림:",
      holidayLabel: "공휴일",
      substituteLabel: "대체공휴일",
      personalLabel: "내 일정",
      memoLabelPc: "이번 달 메모",
      credits: "공휴일 데이터 출처"
    },
    en: {
      appTitle: "2027 Seasonal Calendar",
      appTagline: "Seasonal photography, world holidays & D-Days at a glance",
      ctrlCountry: "Country holidays",
      ctrlLanguage: "Language",
      today: "Today",
      prevMonth: "Previous month",
      nextMonth: "Next month",
      viewCalendar: "Calendar",
      viewPc: "PC Wallpaper Mode",
      pcExit: "Exit PC mode",
      pcFullscreen: "Browser fullscreen",
      pcFullscreenExit: "Exit fullscreen",
      pcCompactOn: "Compact (Widget)",
      pcCompactOff: "Full Screen View",
      pcPopout: "Pop out mini window",
      pcSizeLabel: "PC display size",
      pcPopoutOpened: "Mini calendar window opened.",
      pcPopoutBlocked: "The pop-up was blocked. Please allow pop-ups for this site.",
      pcHint: "PC mode — press ESC to exit",
      weekdays: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
      holidaysTitle: "Holidays this month",
      holidaysNone: "No public holidays this month.",
      notableTitle: "Notable days",
      memoTitle: "Monthly Memo",
      memoPlaceholder: "Notes, goals and plans for this month...",
      memoSaved: "Saved",
      memoClear: "Clear",
      memoEmptyNote: "Your memo is also included in the PC wallpaper PNG and printout.",
      ddayTitle: "Upcoming D-Days",
      ddayEmpty: "No D-Days yet. Add one below.",
      ddayAdd: "Add D-Day",
      ddayNamePlaceholder: "Title (e.g. Birthday, Trip, Exam)",
      ddayDateLabel: "Date",
      ddayRepeat: "Repeat yearly",
      ddayNotify: "Notify me",
      ddaySave: "Add",
      ddayDelete: "Delete",
      ddayToday: "Today",
      ddayLeft: "days left",
      ddayPassed: "days ago",
      ddayAnniversary: "Anniversary",
      ddayBadgeToday: "D-DAY",
      notifyTitle: "Browser notifications",
      notifyOn: "Allowed",
      notifyOff: "Off",
      notifyDenied: "Blocked",
      notifyEnable: "Enable notifications",
      notifyTest: "Test notification",
      notifyNote: "Web notifications only appear while this browser (or installed PWA / pinned tab) stays open. Alerts fire on D-7, D-1 and D-DAY.",
      notifyEnabledMsg: "Notifications enabled.",
      notifyDeniedMsg: "Notifications are blocked. Change notifications to 'Allow' in your browser's site settings.",
      notifyUnsupported: "This browser does not support notifications.",
      notifyTestTitle: "Test notification — 2027 Seasonal Calendar",
      notifyTestBody: "D-Day notifications are working.",
      notifyAlertTitle: "Upcoming events",
      exportTitle: "Export & save",
      exportPng: "Download PC Wallpaper PNG (1920×1080)",
      exportPrint: "Print / Save as A4 PDF",
      exportNote: "The PNG includes this month's photo, the selected country's holidays, your D-Days and your memo.",
      exportDone: "PNG file saved.",
      installTitle: "Use it like a PC app (Windows / Chrome)",
      installSteps: [
        "Open this page in Chrome, then click the install icon at the right of the address bar (or ⋮ → 'Save and share' → 'Install page as app').",
        "Turn on Chrome Settings → System → 'Continue running background apps when Google Chrome is closed' / 'Open Google Chrome on startup', or put a Chrome shortcut in your Startup folder (Win+R → shell:startup).",
        "Allow notifications to get D-Day, D-1 and D-7 alerts. Web notifications arrive only while the browser or installed app is open."
      ],
      photoCredit: "Photos: Wikimedia Commons (CC0 · Public Domain · CC BY) — full credits in README",
      printTitle: "A4 print preview",
      printHint: "In the print dialog choose 'Landscape' orientation and 'None' margins for the cleanest page.",
      bannerPrefix: "D-Day alert:",
      holidayLabel: "Public holiday",
      substituteLabel: "Substitute / observed",
      personalLabel: "My event",
      memoLabelPc: "Monthly Memo",
      credits: "Holiday data sources"
    },
    ja: {
      appTitle: "2027 季節カレンダー",
      appTagline: "季節の写真と世界の祝日・Dデーをひと目で",
      ctrlCountry: "国の祝日",
      ctrlLanguage: "言語",
      today: "今日",
      prevMonth: "前の月",
      nextMonth: "次の月",
      viewCalendar: "カレンダー",
      viewPc: "PC壁紙モード",
      pcExit: "通常表示へ",
      pcFullscreen: "ブラウザ全画面",
      pcFullscreenExit: "全画面を終了",
      pcCompactOn: "小さく表示 (ウィジェット)",
      pcCompactOff: "全画面表示",
      pcPopout: "小窓で開く",
      pcSizeLabel: "PC表示サイズ",
      pcPopoutOpened: "小さなカレンダーウィンドウを開きました。",
      pcPopoutBlocked: "ポップアップがブロックされました。ブラウザの設定で許可してください。",
      pcHint: "PCモード — ESCで戻る",
      weekdays: ["日", "月", "火", "水", "木", "金", "土"],
      holidaysTitle: "今月の祝日",
      holidaysNone: "今月の祝日はありません。",
      notableTitle: "記念日・暦日",
      memoTitle: "今月のメモ",
      memoPlaceholder: "今月のメモ・目標・予定を…",
      memoSaved: "保存済み",
      memoClear: "クリア",
      memoEmptyNote: "メモはPC壁紙PNGと印刷にも表示されます。",
      ddayTitle: "近日のDデー",
      ddayEmpty: "Dデーがありません。下から追加してください。",
      ddayAdd: "Dデーを追加",
      ddayNamePlaceholder: "タイトル（例：誕生日、旅行、試験）",
      ddayDateLabel: "日付",
      ddayRepeat: "毎年繰り返す",
      ddayNotify: "通知する",
      ddaySave: "追加",
      ddayDelete: "削除",
      ddayToday: "今日",
      ddayLeft: "日後",
      ddayPassed: "日前",
      ddayAnniversary: "記念日",
      ddayBadgeToday: "D-DAY",
      notifyTitle: "ブラウザ通知",
      notifyOn: "許可済み",
      notifyOff: "オフ",
      notifyDenied: "ブロック",
      notifyEnable: "通知を許可",
      notifyTest: "テスト通知",
      notifyNote: "Web通知はこのブラウザ（インストールしたPWA・固定タブ）が開いている間だけ届きます。D-7・D-1・当日にお知らせします。",
      notifyEnabledMsg: "通知が許可されました。",
      notifyDeniedMsg: "通知がブロックされています。ブラウザのサイト設定で通知を「許可」に変更してください。",
      notifyUnsupported: "このブラウザは通知に対応していません。",
      notifyTestTitle: "テスト通知 — 2027 季節カレンダー",
      notifyTestBody: "Dデー通知は正常に動作しています。",
      notifyAlertTitle: "近日の予定",
      exportTitle: "エクスポート・保存",
      exportPng: "PC壁紙PNGを保存 (1920×1080)",
      exportPrint: "A4印刷 / PDF保存",
      exportNote: "PNGには表示中の月の写真・選択した国の祝日・自分のDデー・メモが含まれます。",
      exportDone: "PNGファイルを保存しました。",
      installTitle: "PCアプリとして使う (Windows / Chrome)",
      installSteps: [
        "Chromeでこのページを開き、アドレスバー右のインストールアイコン（または ⋮ → 「アプリとして保存」）からアプリとしてインストールします。",
        "Chrome設定 → システム → 「Google Chrome の起動時」を有効にすると、PC起動時に毎回カレンダーが開きます。（手動：Win+R → shell:startup → Chromeのショートカットを置く）",
        "通知を許可すると、Dデー・D-1・D-7にブラウザ通知が届きます。通知はブラウザまたはインストールしたアプリが開いている間のみ動作します。"
      ],
      photoCredit: "写真：Wikimedia Commons (CC0 · Public Domain · CC BY) — 詳細クレジットはREADME参照",
      printTitle: "A4印刷プレビュー",
      printHint: "印刷ダイアログで用紙の向きを「横向き」、余白を「なし」にすると最もきれいに仕上がります。",
      bannerPrefix: "Dデー通知:",
      holidayLabel: "祝日",
      substituteLabel: "振替休日・代替日",
      personalLabel: "自分の予定",
      memoLabelPc: "今月のメモ",
      credits: "祝日データ出典"
    }
  };

  global.CALENDAR_DATA = {
    YEAR: YEAR,
    COUNTRIES: COUNTRIES,
    COUNTRY_ORDER: ["KR", "US", "JP", "UK", "CA", "AU"],
    MONTHS: MONTHS,
    WEEKDAYS: WEEKDAYS,
    LANGUAGES: LANGUAGES,
    I18N: I18N
  };
})(typeof window !== "undefined" ? window : this);
