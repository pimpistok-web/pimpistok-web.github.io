# DeskPlan 2027 KR — 모바일 PWA (GitHub Pages)

- 주소: https://pimpistok-web.github.io/deskplan/
- 원본: `products/09_deskplan_2027_pc/DeskPlan-2027-KR.html` (PC 한글판, 단일 HTML 오프라인 앱)
- 이 폴더의 `index.html`은 원본 + **모바일 전용 레이어**를 얹은 복사본입니다.
  - 데스크톱(769px 이상)은 원본 3단 대시보드 그대로 동작합니다.
  - 모바일(≤768px)에서만 적용: 2줄 컴팩트 툴바, 하단 고정 4탭 내비게이션(오늘·주간·연간·D-Day),
    단일 컬럼 스택(달력 → 오늘 일정 → 할 일·습관 → 공휴일 → D-Day → 메모·뽀모도로·가계부),
    주간 보기 = 요일 카드 세로 스택, 연간 보기 = 2열 12개월, 모달 = 바텀시트.
  - PWA: `viewport-fit=cover`, `theme-color`(라이트/다크 연동), `manifest.json`,
    아이콘(`assets/icons/`), 서비스 워커 `sw.js`(network-first 오프라인 캐시).
- 데이터는 각 기기 브라우저의 `localStorage`(`deskplan2027.kr.v1`)에만 저장됩니다.
  기기 간 이동은 상단 저장 아이콘 → JSON 내보내기/가져오기.
