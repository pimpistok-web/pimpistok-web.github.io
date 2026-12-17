# 해루질 올인원 — 물때 · 바다날씨 · 위성지도 · 조과기록 · 숨참기

> 바다타임 · 물때와씨 · 안전해 · 해로드 · 조과통 · 프리다이빙 타이머를 **한 화면**에 합친 무료 웹앱.
> 서버·API 키 없이 동작하며, 정적 호스팅에 올리면 바로 서비스됩니다.

---

## 1. 실행

```bash
python3 -m http.server 8000
# → http://localhost:8000
```
(파일 더블클릭으로도 대부분 동작하지만, 지도 타일·날씨 API·PWA는 로컬 서버/HTTPS에서 가장 안정적입니다.)

## 2. 폴더 구조

```
haerujil-web/
├─ index.html           # 앱 (바다 / 지도 / 조과 / 훈련 4탭)
├─ privacy.html         # 개인정보처리방침 (AdSense 심사용)
├─ manifest.json        # PWA 매니페스트
├─ sw.js                # 서비스 워커
├─ robots.txt · sitemap.xml
├─ assets/
│  ├─ style.css         # 디자인 시스템 (다크/라이트)
│  ├─ data.js           # 스팟 40곳 · 어종 · 장비 · 안전수칙
│  ├─ api.js            # Open-Meteo 연동 + 조위/안전점수 계산
│  ├─ map.js            # Leaflet 위성지도
│  ├─ cctv.js           # 인근 CCTV 바로보기(공공 CCTV·라이브 링크)
│  ├─ app.js            # 바다 대시보드 · 검색 · 즐겨찾기
│  ├─ catchlog.js       # 조과 기록장
│  ├─ timer.js          # 숨참기 타이머
│  └─ icons/
└─ README.md
```

## 3. 4개 탭

### 🌊 바다 (통합 대시보드)
- **검색**: 해변·항구·동네 이름 → 내장 **7,300곳 지명 색인**(항구 890 · 해변 600여 · 해안 마을 6,000여) + Nominatim · Photon · Open-Meteo. 검색어 끝의 항·포구·포·해수욕장·해변·리·동을 떼어 다시 찾는 2단계 검색으로 작은 포구(축산항 등)도 찾습니다.
- **인근 CCTV**: 고른 지점 바로 아래 **📹 인근 CCTV** 버튼 → 해양수산부 연안포털 해변 CCTV, 국가교통정보센터 도로 CCTV, 유튜브 라이브(지점 이름으로 자동 검색) + 좌표 복사
- **GPS**: `navigator.geolocation`으로 현재 위치 → 가장 가까운 스팟 자동 선택
- **날짜**: 오늘~+6일 칩 + 날짜 선택(최대 +13일)
- **요약**: 기온/체감/수온, 풍속·풍향(나침반 화살표), 돌풍, 파고·파주기·파향, 기압+추세, 강수확률, 습도·구름·UV, 일출·일몰
- **조위**: 24시간 조위 곡선 + 고조/저조 시각·조위(cm) + 조차, 사리/중간/조금 분류
- **골든타임**: 간조 전후 90분, 주간/야간 표시
- **안전 점수**: 파고·풍속·돌풍·강수·기온·수온·시정 종합 0~100점 (좋음/무난/주의/위험)
- **시간별 24시간**, **7일 전망**(파고·풍속·조차·강수·안전색)
- **준비물 체크리스트**(🥾 워킹 · 🤿 스킨 2모드 토글, 모드별 8종 · 모드·체크 상태 localStorage 저장) + **장비 최저가 카드**(선택한 날짜의 월에 따라 겨울 / 봄·가을 / 여름 추천 8종 자동 전환·계절 배지) + **장비 검색창**(쿠팡 검색 연결)
- **안전 수칙 8가지 · 물때 보는 법 · FAQ** (AdSense 콘텐츠용)

### 🛰 지도 (위성 · 일반)
- **Esri World Imagery** 위성 타일 / **OpenStreetMap** 일반 지도 토글
- 지도를 **탭한 지점의 좌표**로 날씨·파고·수온·기압·조위를 즉시 조회 (하단 패널)
- 현재 선택 지점 핀 · 내 위치 · 선택 지점으로 이동
- 찍은 지점을 **즐겨찾기 저장** → 바다 탭 칩으로 등장, **조과 기록**에 바로 연결

### 🐟 조과 기록장
- 날짜·포인트·어종·수량·크기·채비·물때·메모
- 저장 시 **그날의 바다 조건(파고·풍속·수온)을 자동 첨부**
- 어종 필터, 포인트별 성적(총 마리·출조 횟수·주력 어종), 통계 3종
- CSV 내보내기 · JSON 백업 (localStorage)

### 🤿 숨참기 타이머
- **CO2 테이블**(숨참기 고정·휴식 감소), **O2 테이블**(숨참기 증가·휴식 고정), **기본**
- 원형 진행 링, 라운드 계획표(누적 시간), 경과/완료 라운드/최장 기록
- 소리·진동 알림, 화면 꺼짐 방지(Wake Lock), 세션 기록 자동 저장
- **안전 경고**: 물에서 단독 훈련 금지, 과호흡 금지, 2인 1조

## 4. 데이터 출처

| 데이터 | 출처 | 비고 |
|---|---|---|
| 기온·바람·기압·강수·UV | Open-Meteo Forecast API | CORS 지원, 키 불필요 |
| 파고·파주기·파향·수온·해수면 | Open-Meteo Marine API (`sea_level_height_msl`) | 조위는 모델값(평균해면 기준) |
| 지명 검색 | Nominatim · Photon · Open-Meteo Geocoding API | 한국어 지원, 실패 시 접미사 제거 후 재검색 |
| 인근 CCTV | 해양수산부 연안포털 · 국가교통정보센터 · YouTube | 공개 페이지만 링크 |
| 위성 지도 | Esri World Imagery | © Esri, Maxar, Earthstar Geographics |
| 일반 지도 | OpenStreetMap | © OpenStreetMap contributors |

> ⚠️ 조위는 **전지구 해수면 모델** 값이라 국립해양조사원 물때표와 수십 cm 차이가 날 수 있습니다. 안전을 위해 간조 30분 전 철수를 원칙으로 안내하고 있습니다.

## 5. 배포 · 수익화

1. **Cloudflare Pages / GitHub Pages / Vercel / Netlify**에 폴더 업로드 (빌드 없음)
2. `robots.txt`·`sitemap.xml`의 `example.com`을 실제 도메인으로 교체
3. **AdSense**: `assets/data.js`의 `ADSENSE`에 게시자 ID(`client`)와 슬롯 ID(`topSlot`·`bottomSlot`)를 넣으면 광고 영역이 표시됩니다. 비어 있으면 빈 안내 박스를 그리지 않습니다.
   ```js
   var ADSENSE = { client: "ca-pub-XXXX", topSlot: "XXXX", bottomSlot: "XXXX" };
   ```
   (`assets/app.js`의 `adSlotHtml()` 위치에 광고 코드 훅이 있습니다.)
4. **제휴 링크**: `assets/data.js`의 `AFFILIATE`에 쿠팡 파트너스/네이버 ID를 넣으면 장비 카드가 제휴 링크로 바뀝니다.
   ```js
   var AFFILIATE = { coupangId: "AF1234567", naverId: "" };
   ```
5. **개인정보처리방침**: `privacy.html` — 광고·쿠키·외부 API 안내 포함 (심사 요건)

## 6. PWA 설치

- Android Chrome: 주소창 메뉴 → **홈 화면에 추가** (또는 앱 상단 ⤓ 버튼)
- iOS Safari: 공유 → **홈 화면에 추가**
- `sw.js`의 `CACHE` 이름을 올리면 새 버전으로 갱신됩니다.

## 7. 커스터마이즈

| 바꿀 것 | 위치 |
|---|---|
| 스팟 추가/좌표 수정 | `assets/data.js`의 `SPOTS` |
| 어종 목록 | `assets/data.js`의 `SPECIES` |
| 장비·제휴 문구 | `assets/data.js`의 `GEAR_MODES`, `GEAR_SEASONS`, `AFFILIATE` |
| 안전 점수 기준 | `assets/api.js`의 `safetyOf()` |
| 색상·폰트 | `assets/style.css` 상단 `:root` |
| 광고 영역 | `assets/data.js`의 `ADSENSE` (app.js의 `adSlotHtml()`) |

## 8. 알려진 한계

- 해양 예보는 약 7~10일 앞까지만 제공됩니다(그 이후는 조위·파고 공백).
- 위성 지도 타일은 Esri 서버 정책에 따릅니다(상업적 대량 사용 시 별도 확인 필요).
- 위치·날씨는 실시간 데이터라 오프라인에서는 마지막 화면만 유지됩니다.
- 이 앱은 참고 도구입니다. 출조 전 기상특보와 현장 상황을 반드시 확인하세요.
