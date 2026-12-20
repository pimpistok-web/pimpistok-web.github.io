# DeskPlan 2027 KR v2.1 — 모바일 PWA (GitHub Pages)

- 주소: https://pimpistok-web.github.io/deskplan/
- 본체: `downloads/deskplan-2027-v2.1-kr-bundle.zip` 안의 `DeskPlan-2027-KR-v2.1.html` (PC·모바일 통합 한국어판, 단일 HTML 오프라인 앱)
- 이 폴더의 `index.html`은 위 원본 HTML에 **PWA 헤드 메타**(viewport-fit, theme-color, manifest, 아이콘, mobile-web-app-capable, apple-touch-icon)와 **서비스 워커 등록 스크립트**만 추가한 배포용 사본입니다. 원본 ZIP은 수정하지 않았습니다.
  - 모바일(≤768px): 하단 4탭 내비게이션(오늘·주간·연간·D-Day), 단일 컬럼, 시트형 모달.
  - 데스크톱(≥769px): 3단 대시보드.
  - v2.1 기능: 상단 파일 저장 상태 배지(파일 열기/저장), 비밀번호 잠금·암호화(.deskplan), 클라우드 동기화 설정.
- PWA: `manifest.json`, 아이콘(`assets/icons/`), 서비스 워커 `sw.js`(network-first, 캐시 `deskplan-2027-kr-v2.1`).
- 데이터는 각 기기 브라우저의 `localStorage`(`deskplan2027.kr.v2`)에만 저장됩니다.
