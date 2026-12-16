# 2027 계절 달력 — Seasonal & Country-Holiday Calendar (Web App / PWA)

12개월 **실제 계절 사진**(Wikimedia Commons, CC0 · Public Domain · CC BY)과 6개국 2027 공휴일, D-Day, 월별 메모를 한 화면에 담은 무의존성 정적 웹앱입니다.

- 배포 주소: https://pimpistok-web.github.io/calendar/
- 소스: `apps/season-calendar-web/` (GitHub Pages에는 `deploy-gh-pages/calendar/`로 복사)

## 주요 기능

| 기능 | 설명 |
| --- | --- |
| 12개월 계절 사진 배경 | 1월 설원 소나무 · 2월 매화 · 3월 벚꽃(메구로강) · 4월 튤립 · 5월 초록 숲 · 6월 수국 · 7월 여름 해변 · 8월 해안 노을 · 9월 코스모스 · 10월 단풍 · 11월 늦가을 안개 · 12월 오로라와 오두막 |
| 6개국 2027 공휴일 | 🇰🇷 한국 · 🇺🇸 미국 · 🇯🇵 일본 · 🇬🇧 영국 · 🇨🇦 캐나다 · 🇦🇺 호주 — 클릭 한 번으로 전환, 국가 선택 시 기본 언어 자동 매칭 |
| 언어 | 한국어 / English / 日本語 (수동 전환 가능) |
| 달력 | 2027년 12개월, 월 이동(‹ ›, 방향키), 공휴일·대체공휴일·기념일 표시, 오늘 강조 |
| 월별 메모 | 달력 하단 메모 상자 + PC 모드 하단 메모 스트립. 월별(`2027-01` …)로 `localStorage`에 자동 저장 |
| D-Day 관리 | 제목·날짜·매년 반복·알림 여부를 등록하면 달력 셀과 PC 모드·월페이퍼에 `D-10` / `D-DAY` 배지 표시 |
| 브라우저 알림 | `Notification.requestPermission()` 지원, D-7 · D-1 · D-DAY에 알림, 테스트 알림 버튼, 앱 내 D-Day 배너 |
| PC 월페이퍼 모드 | 16:9 몰입형 화면: 계절 사진 + 디지털 시계 + 월간 달력 + 다가오는 D-Day + 하단 메모 입력 |
| PC 미니 위젯 · 작은 창 | 상단 바에서 **작게 보기 (위젯)** ↔ **전체 화면 보기** 전환. 작게 보기에서는 최대 412px 플로팅 카드에 디지털 시계·월간 달력·D-Day·메모를 압축 표시. **작은 창으로 띄우기** 버튼으로 420×620 미니 창(`?view=pc&compact=1`)을 띄워 다른 작업 중에도 화면 모서리에 달력 위젯을 띄워 둘 수 있음 |
| PC 배경화면 PNG | 1920×1080 `<canvas>`로 현재 달의 사진·공휴일·D-Day·메모를 그려 PNG로 저장 |
| A4 인쇄 / PDF | `@media print` A4 가로 레이아웃 (계절 사진, 달력, 공휴일, D-Day, 메모 포함) |
| PWA | `manifest.webmanifest`, 아이콘, 네트워크 우선 `sw.js` (`season-calendar-v2`) — 오프라인에서도 열림 |

> ℹ️ **웹 알림의 한계**: 브라우저 알림은 이 브라우저(또는 설치한 PWA·고정해 둔 탭)가 **열려 있을 때만** 표시됩니다. PC를 켤 때 자동으로 열리게 하려면 README 아래 "PC 앱처럼 쓰기" 안내나 앱 안의 설치 안내를 참고하세요.

## URL 옵션

`index.html?country=KR&lang=ko&month=5&view=pc`

- `country`: `KR` | `US` | `JP` | `UK` | `CA` | `AU`
- `lang`: `ko` | `en` | `ja`
- `month`: `1`–`12`
- `view=pc`: PC 월페이퍼 모드로 시작
- `compact=1`: PC 미니 위젯(작게 보기) 모드로 시작 (`view=pc` 자동 적용)
- `product=1`: 판매용 PDF 제작용 인쇄 템플릿 (D-Day 상자 숨김 + 빈 줄노트 메모)

## 2027 공휴일 데이터 (2026-12-16 검증)

- **KR** — 우주항공청 「2027년 월력요항」 + 2026-04-30 개정된 「관공서의 공휴일에 관한 규정」 반영
  - 1/1 신정, 2/6~2/8 설날 연휴, 2/9 설날 대체, 3/1 삼일절, 5/1 노동절, 5/3 노동절 대체, 5/5 어린이날, 5/13 부처님오신날, 6/6 현충일, 7/17 제헌절, 7/19 제헌절 대체, 8/15 광복절, 8/16 광복절 대체, 9/14~9/16 추석 연휴, 10/3 개천절, 10/4 개천절 대체, 10/9 한글날, 10/11 한글날 대체, 12/25 성탄절, 12/27 성탄절 대체
  - 기념일: 2/14 밸런타인데이, 3/14 화이트데이, 4/5 식목일, 5/8 어버이날, 5/15 스승의날, 6/25 한국전쟁일, 11/11 농업인의 날·빼빼로데이, 12/22 동지
  - 음력 날짜는 `korean_lunar_calendar`로 교차 확인 (설날 음력 1/1 → 2/7, 부처님오신날 음력 4/8 → 5/13, 추석 음력 8/15 → 9/15)
  - ⚠️ 임시공휴일·선거일은 정부가 추후 지정하므로 포함하지 않았습니다.
- **US** — OPM 2027 Federal Holiday Schedule (주말 공휴일은 observed 날짜로 표기): 1/1, 1/18, 2/15, 5/31, 6/18(준틴스 대체), 7/5(독립기념일 대체), 9/6, 10/11, 11/11, 11/25, 12/24(크리스마스 대체)
- **JP** — 내각부·국립천문대 2027(令和9年) 국민의 축일: 元日 1/1 … 春分の日 3/21 + 振替休日 3/22, 秋分の日 9/23 등 17일
- **UK** — GOV.UK 2027 bank holidays (England & Wales): 1/1, 3/26, 3/29, 5/3, 5/31, 8/30, 12/27, 12/28
- **CA** — Canada Labour Code 2027 general holidays (연방): 1/1, 3/26, 5/24, 7/1, 9/6, 9/30, 10/11, 11/11, 12/25–28
- **AU** — Fair Work Ombudsman 2027 national holidays: 1/1, 1/26, 3/26–29, 4/25(+4/26 대부분 주), 6/14, 12/25–28

## 사진 출처

12장 모두 Wikimedia Commons에서 내려받아 16:9(1920×1080)로 크롭·최적화했습니다. 전체 출처·저작자·라이선스는 `assets/photos/credits.json`과 `products/05_season_calendar/PHOTO_CREDITS.md`에 있습니다.

## 폴더 구조

```
apps/season-calendar-web/
├── index.html
├── manifest.webmanifest
├── sw.js                       # network-first, season-calendar-v2
├── assets/
│   ├── app.css
│   ├── js/data.js              # 6개국 공휴일·12개월 테마·i18n(ko/en/ja)
│   ├── js/wallpaper.js         # 1920×1080 캔버스 렌더러 (앱 내보내기·판매용 배경 공용)
│   ├── js/app.js               # 상태·렌더링·메모·D-Day·알림·인쇄
│   ├── icons/                  # favicon.svg, icon-192, icon-512, apple-touch-icon
│   └── photos/                 # month_01.jpg … month_12.jpg, credits.json
└── README.md
```

## 개인정보

모든 메모·D-Day 데이터는 무성님 브라우저의 `localStorage`에만 저장됩니다. 서버로 전송되는 데이터는 없습니다.
