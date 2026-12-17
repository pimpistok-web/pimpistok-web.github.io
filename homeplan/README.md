# HomePlan 10cm — 내 집 꾸미기 10cm 실측 평면도 & 가구 배치 (Web App / PWA)

**1칸 = 10cm × 10cm** 격자 위에 방을 직접 그리고, 실제 크기(cm)로 가구·액자·소품을 배치해 보는 무의존성 정적 웹앱입니다.
도면(대지) 크기는 **4m ~ 200m**까지 사용자가 자유롭게 정하므로 작은 원룸부터 50m 이상 대형 주택·마당까지 **평수 제한 없이** 설계할 수 있습니다.

- 배포 주소: https://pimpistok-web.github.io/homeplan/
- 소스: `apps/homeplan-web/` (GitHub Pages에는 `deploy-gh-pages/homeplan/`으로 복사)
- 실행: 정적 파일만 있으면 됩니다 (`index.html`을 열면 끝). 외부 API·유료 AI·서버 없음 — 모든 데이터는 브라우저 안에만 저장됩니다.

## 주요 기능

| 기능 | 설명 |
| --- | --- |
| 10cm 격자 평면도 캔버스 | Canvas 2D. 1칸 = 10cm, 눈금자(cm/m) 상·좌측 표시, 격자(10/50/100cm 강조) 토글, **스냅 10cm / 50cm / 끔**, 휠·핀치 확대/축소, ✋ 이동 도구·Space+드래그 팬, ⤢ 전체 보기 |
| **도면(대지) 크기 자유 설정** | 가로·세로를 **m 단위로 직접 입력 (4m ~ 200m, 50m+ 지원)**. 퀵 프리셋 `6×5m 원룸 · 12×10m · 20×15m · 30×20m · 50×30m`, 「방에 맞게 자동」으로 그린 방에 맞춰 종이 크기 자동 조정. 대지 면적(㎡·평) 및 방 면적 합계가 즉시 갱신 |
| 방 그리기 | 방 종류 7가지 — 거실 · 침실 · 주방 · 화장실 · 현관/복도 · 드레스룸/서재 · 발코니/테라스 (종류별 색). 캔버스를 드래그해 그리면 10cm 격자에 스냅, 그리는 동안 **실시간 치수·면적(㎡·평)** 미리보기, 완성 후 이름·종류·가로·세로 편집 |
| 문 · 창문 | 벽을 클릭해 배치(문 여닫이 90cm / 미닫이, 창문 180cm). 문 종류(여닫이·미닫이), 폭 조절, 벽을 따라 드래그 이동. 여닫이 문은 힌지+90° 호, 창문은 유리 표시 |
| 실측 가구 21종 | 침실(싱글 100×200 · 퀸 150×200 · 킹 180×200 · 옷장 120×60 · 화장대 100×45 · 협탁 45×45), 거실(3인 소파 220×95 · L자 소파 280×160 · TV장 180×45 · 거실 테이블 120×60 · 1인체어 85×85), 주방/식당(4인 식탁 140×80 · 6인 식탁 180×90 · 냉장고 90×75 · 아일랜드 150×70 · 세탁기/건조기 70×70), 벽걸이/소품(액자 80×5 · 120×5 · 스탠드 조명 40×40 · 대형 화분 50×50 · 러그 200×150) |
| 배치 조작 | 팔레트 클릭 → 도면 클릭 배치(고스트 미리보기, R로 미리 회전), 드래그 이동(10cm 스냅), **90° 회전**(버튼·R키·회전 핸들), 속성 패널에서 가로/세로 cm 직접 수정, 모서리 핸들 크기 조절, Delete 삭제, Ctrl+Z/Ctrl+Shift+Z undo/redo |
| 배치 점검(겹침·통로) | 가구끼리 겹침(빨간 점선), 같은 방 안 통로 20~59cm(주황 점선), 벽과 20~59cm, 방 밖 배치, 방 겹침을 자동 경고. 60cm 이상은 정상 통로, 20cm 미만은 붙여 놓은 것으로 간주. 툴바에서 켜고 끄기 |
| **📷 위치별 사진 핀** | 툴바 「📷 사진 핀」→ 도면의 원하는 자리를 클릭하면 그 자리에 핀을 놓고 사진을 찍거나 첨부 (`<input type="file" accept="image/*" capture="environment">` — 폰에서는 후면 카메라, PC에서는 파일 선택). 사진은 브라우저에서 최대 1024px JPEG(품질 0.72)로 압축해 **IndexedDB(`homeplan10cm-photos`)** 에 저장하고, 핀 메타데이터(위치·이름·메모·photoId)만 localStorage에 넣습니다. 핀 선택 시 썸네일·이름·메모·크게 보기 모달, 핀 드래그 이동, 핀에 「그 공간에 어울리는 가구·소품」 추천(정확한 cm 크기 + 배치 버튼)이 함께 표시됩니다 |
| 🛋️ 공간별 맞춤 가구·소품 제안 | 방 종류·남은 바닥 면적·이미 배치한 가구를 보고 어울리는 가구·소품을 실제 cm 크기와 이유와 함께 추천(방별 최대 16개). 「이 크기로 배치해보기」로 바로 배치, 사진 핀에서는 해당 방으로 필터링 |
| 상품 링크(제휴 슬롯) | 추천 카드마다 `상품 보기` 버튼. `assets/js/data.js`의 `window.HOMEPLAN_CONFIG.affiliateLinks`에 카탈로그 id / 검색어 키로 쿠팡 파트너스 · IKEA · 오늘의집 URL을 넣으면 연결됩니다. 비어 있으면 `#` 안내 토스트만 표시하며 **가짜 가격·재고는 표시하지 않습니다** |
| 면적 계산 | 방별 면적과 합계를 **㎡ + 평(1평 = 3.305785㎡)** 으로 실시간 표시. 방 크기·가구 배치·도면 크기 변경·undo/redo마다 즉시 갱신 |
| 저장 · 내보내기 | 자동 저장(localStorage `homeplan10cm.v1`) + 💾 저장(수동 슬롯 `homeplan10cm.saved.v1`, 📂 불러오기로 되돌림) + JSON 내보내기/가져오기(핀 사진 dataURL 포함) + **고해상도 도면 PNG(2000px 폭)** — 방 치수·면적, 총 ㎡/평, 방별 면적표, 가구 목록, 사진 핀 목록, 도면(1칸=10cm) 포함 |
| 시작 프리셋 | ① 전원주택 단층 (32평 · 105.6㎡) ② 국민평형 아파트 (84㎡ / 25평형 · 83.6㎡) ③ 원룸/오피스텔 (10평 · 33.0㎡) + 빈 도면. 프리셋은 시작점일 뿐 도면 크기·방·가구를 얼마든지 바꿀 수 있음 |
| PWA · 모바일 | `manifest.webmanifest`, 아이콘, 네트워크 우선 `sw.js` (`homeplan-10cm-v1`). 390×844 폰 화면: 상단 툴바(가로 스크롤) + 캔버스(47dvh) + 아래 패널(탭: 방·가구 / 맞춤 제안 / 도면 요약). 터치 가로 드래그, 핀치 줌 지원 |

## 단축키

| 키 | 동작 |
| --- | --- |
| `V` / `B` / `D` / `W` / `P` / `H` | 선택 / 방 그리기 / 문 / 창문 / 사진 핀 / 화면 이동 |
| `R` | 선택한 가구·문(회전 가능 항목) 90° 회전 · 배치 중이면 고스트 회전 |
| `Delete` / `Backspace` | 선택 항목 삭제 |
| `Esc` | 배치 취소 · 선택 해제 · 도구 해제 · 모달 닫기 |
| `Ctrl+Z` / `Ctrl+Shift+Z` (또는 `Ctrl+Y`) | 실행 취소 / 다시 실행 |
| `+` / `-` / `0` | 확대 / 축소 / 전체 보기 |
| `Space` + 드래그 | 화면 이동 (선택 도구에서도) |
| `Ctrl+S` | 저장 |

## 데이터 구조 (JSON)

```json
{
  "version": 1, "app": "homeplan-10cm",
  "bounds": { "w": 1200, "h": 1000 },
  "rooms":    [{ "id": "living", "type": "living", "name": "거실", "x": 60, "y": 60, "w": 440, "h": 400 }],
  "openings": [{ "id": "o_...", "roomId": "living", "kind": "door", "wall": "bottom", "pos": 150, "width": 140, "subtype": "sliding" }],
  "items":    [{ "id": "i_...", "catId": "sofa-3", "name": "3인 소파", "x": 395, "y": 120, "w": 220, "h": 95, "rot": 90 }],
  "pins":     [{ "id": "p_...", "x": 250, "y": 250, "name": "거실 창가", "note": "오후 햇빛", "photoId": "ph_...", "createdAt": "..." }],
  "photos":   { "ph_...": "data:image/jpeg;base64,... (JSON 내보내기 파일에만 포함) " }
}
```

- 단위는 모두 **cm**. `items[].x/y`는 현재 회전 기준 풋프린트의 좌상단, `w/h`는 회전 전 기본 치수.
- `pins`의 사진 본체는 localStorage에 넣지 않고 **IndexedDB** `homeplan10cm-photos` (object store `photos`, key `id`)에 `{ id, dataUrl, w, h, name, size, createdAt }`로 저장합니다 (IndexedDB를 쓸 수 없으면 `localStorage["homeplan10cm.photos"]`로 폴백). JSON 내보내기에는 `photos` 맵으로 함께 담겨 다른 브라우저에서도 그대로 복원됩니다.
- 핀을 삭제해도 사진 레코드는 남겨 두어 **실행 취소(undo)** 로 핀을 되살리면 사진도 그대로 돌아옵니다.

## 제휴(어필리에이트) 링크 슬롯 설정

`assets/js/data.js`:

```js
window.HOMEPLAN_CONFIG = {
  affiliateLinks: {
    // 'sofa-3': 'https://link.coupang.com/a/...',
    // 'bed-queen': 'https://www.ikea.com/kr/ko/...',
    // '러그 200x150': 'https://ohou.se/...'
  },
  affiliateStores: ["쿠팡 파트너스", "IKEA", "오늘의집"],
  defaultAffiliateUrl: "#"
};
```

키는 카탈로그 id(`sofa-3`, `bed-queen`, `rug` …), 검색어 `kw`(예: `러그 200x150`), 그룹(`sofa`, `art` …) 순으로 찾습니다. 비어 있으면 `상품 보기` 버튼은 `#` 링크 + 안내 토스트만 띄우고, 가격·재고 같은 꾸며낸 정보는 넣지 않습니다.

## 파일 구성

```
apps/homeplan-web/
  index.html
  manifest.webmanifest
  sw.js                 # network-first, cache homeplan-10cm-v1
  README.md
  assets/css/style.css
  assets/js/data.js     # 방 종류 · 가구 카탈로그(21종) · 시작 프리셋 3종+빈 도면 · 제휴 링크 설정
  assets/js/app.js      # 상태 · 히스토리 · 캔버스 렌더러 · 상호작용 · 사진 핀/IndexedDB · PNG/JSON 내보내기
  assets/icons/         # favicon.svg, favicon-64.png, icon-192.png, icon-512.png, apple-touch-icon.png
```

## 검증

`.verify/verify_homeplan.py` — Playwright(headless Chromium)로 데스크톱 1280×800과 모바일 390×844를 모두 검사합니다.

- 10cm 격자 방 그리기(스냅 10/50/끔), 프리셋 3종 + 빈 도면, 가구 배치·회전·크기 변경·드래그, 문/창문 배치·이동·편집
- 면적 계산(㎡·평) 실시간 갱신, undo/redo
- 겹침·통로(<60cm)·방 밖 경고, 배치 점검 토글
- 공간별 맞춤 제안 + `상품 보기` 제휴 슬롯(가격 없음)
- 도면(대지) 크기 4m~200m 자유 설정, 퀵 프리셋(12×10 / 20×15 / 30×20 / 50×30m), 60×40m(2,400㎡) 입력, 30×20m 대지에 200㎡(60.5평) 방 그리기, 「방에 맞게 자동」, 줌·팬·전체 보기
- localStorage 저장/불러오기, JSON 내보내기/가져오기, 고해상도 PNG(2000px 폭) 다운로드
- 📷 위치별 사진 핀: 도면 클릭 → `<input accept="image/*" capture="environment">` 파일 선택(모바일은 카메라) → 1024px JPEG 압축 → IndexedDB 저장 → 캔버스 썸네일 렌더(픽셀 변화 확인) → 패널 썸네일·메모·크게 보기 모달·핀 드래그·공간 맞춤 추천(필터) → 사진 빼기/undo → 새로고침 후 복원 → PNG 내보내기 포함
- 0 console errors · 0 page errors · 0 HTTP 404+ (데스크톱 + 모바일)

```bash
LD_LIBRARY_PATH=/workspace/.libs/usr/lib/x86_64-linux-gnu:/workspace/.libs/lib/x86_64-linux-gnu:/workspace/.libs/lib:/workspace/.libs/lib64 \
  python3 .verify/verify_homeplan.py
```
