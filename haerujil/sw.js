/* 해루질 올인원 — 오프라인 앱 셸 캐시
   ------------------------------------------------------------------
   2026-12-16 (v1.1.0)
   • 네트워크 우선으로 변경: HTML · JS · CSS · JSON은 네트워크를 먼저 확인하고
     성공하면 캐시를 갱신합니다(이전에는 캐시 우선이라 배포 후에도 폰에서 예전
     파일이 열렸습니다). 오프라인일 때만 캐시를 사용합니다.
   • 이미 열려 있는 예전 페이지는, 새 버전이 활성화될 때 한 번 새로 열어 줍니다.
   • 새 버전을 배포하면 CACHE 이름을 올려 주세요.
   ------------------------------------------------------------------
   2026-12-17 (v1.2.0)
   • 지도 수정: Leaflet을 CDN에서 받아오지 않고 앱에 포함된 사본
     (assets/vendor/leaflet)으로 불러옵니다. CDN이 막힌 통신망이나 오프라인에서도
     지도가 열립니다. 지도 탭을 처음 열 때 지도를 만들고 크기를 다시 계산하며,
     터치 탭도 확실히 잡습니다.
   • 새 버전을 배포하면 CACHE 이름을 올려 주세요.
   ------------------------------------------------------------------
   2026-12-17 (v1.3.0)
   • 장비 최저가 카드: 선택한 날짜의 월에 따라 겨울(11~3월)·봄·가을(4~5월,
     9~10월)·여름(6~8월) 추천 장비 8종으로 자동 전환 + 계절 배지 표시.
   • 해루질 가슴장화 검색어 수정(일반 장화 → 해루질 가슴장화).
   • 장비 검색창 추가: 검색어를 입력하면 쿠팡(제휴 ID 설정 시 제휴 검색)으로 연결.
   • AdSense 게시자·슬롯 ID가 비어 있을 때 빈 광고 안내 박스를 화면에 그리지 않음.
   • 새 버전을 배포하면 CACHE 이름을 올려 주세요.
   ------------------------------------------------------------------
   2026-12-17 (v1.4.0)
   • 인근 CCTV 바로보기 추가: 바다 탭 지점 버튼과 지도 상세 카드에서
     📹 인근 CCTV 시트를 열어, 확인한 공공 페이지만 연결합니다.
     - 해양수산부 연안포털 「연안침식모니터링 영상」(전국 37개 해변 CCTV)
     - 국가교통정보센터(ITS) 교통지도 CCTV 레이어
     - YouTube 검색(선택한 지점의 지명으로 검색어를 만들 · 라이브만 보기 필터)
     지점 이름이 연안포털 해변 목록과 맞으면 해당 해변 이름을 함께 안내합니다.
   • 좌표 복사 버튼 추가(CCTV 사이트 검색창에 붙여넣기용).
   ------------------------------------------------------------------
   2026-12-17 (v1.5.0)
   • 검색 전면 보강: 내장 지명 색인을 7,300곳으로 늘렸습니다.
     항구 890(국가·지방·어촌정주어항: 축산항·강구항·미조항·녹동항 등),
     해변 600여 곳, 해안 마을·읍면 6,000여 곳. (위키백과·OpenStreetMap 자료)
   • 검색어 끝의 항·포구·포·해수욕장·해변·리·동을 떼어 다시 찾는 2단계 검색
     (Nominatim · Photon) 추가: ‘축산항’, ‘성산포’처럼 작은 포구도 결과가 나옵니다.
   • 이름이 정확히 맞으면 버스정류장·도로 이름 좌표도 사용(작은 항구 보완).
   • 검색어 종류(항/해수욕장/동)에 맞는 결과를 앞에 보여 주도록 정렬 개선.
   • 새 버전을 배포하면 CACHE 이름을 올려 주세요.
   ------------------------------------------------------------------
   2026-12-17 (v1.6.0)
   • 준비물 체크리스트를 해루질 방식 2모드로 분리: 카드 상단 토글로
     🥾 워킹(8종) · 🤿 스킨(8종)을 골라 볼 수 있고, 고른 모드와 체크 상태는
     모드별로 따로 저장됩니다(같은 폰에서 다시 열어도 유지).
   • 조과기록 어종과 지점의 주요 채집 대상에서 전복·해삼을 뺐습니다.
     (낙지·주꾸미·게·고둥·소라·바지락 등 일반 해루질 대상은 그대로)
   • 새 버전을 배포하면 CACHE 이름을 올려 주세요.
   ------------------------------------------------------------------
   2026-12-17 (v1.7.0)
   • 지명 색인에 방파제·선착장 29곳 추가(OpenStreetMap). ‘방파제’·‘선착장’만
     적어도 가까운 순으로 목록이 나오고, ‘축산항 방파제’·‘연화리 방파제’처럼
     뒤에 붙은 말(방파제·선착장·등대·갯바위)은 떼고 항구·해변·마을로 찾아 줍니다.
   • 인근 CCTV 시트 개편
     - 해변·해수욕장 CCTV: 연안포털 해변 37곳을 권역(전체·동해·남해·서해·제주)과
       시·군별로 묶어 칩으로 보여 줌. 지금 지점의 권역을 자동으로 골라 둠.
     - 네이버 지도·카카오맵 좌표 링크, 국립해양조사원 바다누리(해무 CCTV·관측 지도) 추가.
   • 새 버전을 배포하면 CACHE 이름을 올려 주세요.
   ------------------------------------------------------------------
   2026-12-17 (v1.8.0)
   • 인근 실시간 CCTV 중계 준비: assets/cctv-live.js 추가.
     data.js의 CCTV_WORKER에 중계 서버 주소를 넣으면, 「인근 CCTV」 시트 맨 위에
     선택한 지점 주변 도로 CCTV 목록이 뜨고 누르면 앱 안에서 바로 재생됩니다.
     비어 있으면 아무 것도 하지 않아 지금 화면 그대로 동작합니다.
   • 새 버전을 배포하면 CACHE 이름을 올려 주세요.
   ------------------------------------------------------------------
   2026-12-17 (v1.9.0)
   • 🤿 스킨 준비물을 수산자원관리법 비어업인 포획·채취 기준에 맞게 정리
     - 스킨 모드 4번째 항목을 ‘조과망 · 고무벨트(조과망 걸이)’로 교체했습니다.
     - 스킨 모드 안내문을 ‘맨몸 스노클링·프리다이빙’으로 바로잡았습니다.
     - 장호항 소개에서 수중 호흡 장비 관련 표현을 뺐습니다.
   • 새 버전을 배포하면 CACHE 이름을 올려 주세요.
   ------------------------------------------------------------------
   2026-12-17 (v1.9.1)
   • 조위 곡선의 골든타임(간조 전후 90분) 표시 색을 청록에서 금색으로 바꿨습니다.
     - 그래프의 골든타임 띠: 금색 반투명 채움(#fbbf24) + 양끝 금색 경계선
     - 범례 「▮ 골든타임」 스와치와 골든타임 카드의 시간도 같은 금색
     - 라이트 테마에서는 흰 배경에서도 읽히도록 진한 앰버를 씁니다.
   • 새 버전을 배포하면 CACHE 이름을 올려 주세요.
   ------------------------------------------------------------------
   2026-12-17 (v1.9.2)
   • 스킨 준비물 1·2·5번 항목을 보강했습니다.
     - 1번: 수중랜턴 · 예비랜턴 · 인식등 (야간 위치 식별)
     - 2번: 웻슈트 · 후드 · 다이빙 장갑 · 삭스 또는 부츠
     - 5번: 수중부표(SMB · 선택) · 망사백 (필요 시 지참)
   • 새 버전을 배포하면 CACHE 이름을 올려 주세요.
   ------------------------------------------------------------------
   2026-12-17 (v1.9.3)
   • 조위 곡선의 골든타임 띠를 더 선명하게 바꿨습니다(모바일 다크 테마에서
     회색빛으로 흐릿하게 보이던 문제).
     - 금색 세로 그라데이션 채움(위 .34 → 아래 .12)을 따뜻한 앰버 바탕 위에 그려
       구간 전체가 금색으로 보입니다.
     - 위쪽에 2.5px 금색 막대, 좌우 경계선 1.5px(불투명도 .85)로 구간이 한눈에 들어옵니다.
     - 라이트 테마는 진한 앰버(오렌지골드)로 흰 배경에서도 또렷합니다.
   • 새 버전을 배포하면 CACHE 이름을 올려 주세요.
   ------------------------------------------------------------------
   2026-12-17 (v1.9.4)
   • 스킨 준비물의 ‘뜰채 · 집게’ 항목을 ‘뜰채 · 집게 · 외갈고리’로 바꿨습니다.
     (저장 키 skin-tool은 그대로여서 기존 체크 상태가 유지됩니다)
   • 지명 색인에 ‘벽련항’(경남 남해군 상주면 양아리)을 넣었습니다. 검색어
     ‘벽련항’·‘벽련’·‘벽련마을’·‘백련항’으로 바로 찾힙니다(별칭 포함).
   • 새 버전을 배포하면 CACHE 이름을 올려 주세요.
   ------------------------------------------------------------------ */
const CACHE = "haerujil-v1.9.4";
const CORE = [
  "./",
  "./index.html",
  "./privacy.html",
  "./manifest.json",
  "./assets/style.css",
  "./assets/vendor/leaflet/leaflet.css",
  "./assets/vendor/leaflet/leaflet.js",
  "./assets/data.js",
  "./assets/places.js",
  "./assets/api.js",
  "./assets/map.js",
  "./assets/cctv.js",
  "./assets/cctv-live.js",
  "./assets/app.js",
  "./assets/catchlog.js",
  "./assets/timer.js",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/favicon.svg"
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(CORE.map((url) =>
        c.add(new Request(url, { cache: "reload" })).catch(() => null)
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    const wasUpdate = keys.some((k) => k !== CACHE);
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
    if (wasUpdate) {
      const clients = await self.clients.matchAll({ type: "window" });
      for (const c of clients) {
        try { c.navigate(c.url); } catch (err) { /* ignore */ }
      }
    }
  })());
});

self.addEventListener("message", (e) => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});

function isCode(req, url) {
  const dest = req.destination;
  if (dest === "script" || dest === "style" || dest === "worker" || dest === "manifest") return true;
  return /\.(?:js|css|json|html?)$/i.test(url.pathname);
}

function networkFirst(req, isDoc) {
  return fetch(req, { cache: "no-cache" })
    .then((res) => {
      if (res && res.ok && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    })
    .catch(() => caches.match(req).then((hit) => hit || (isDoc ? caches.match("./index.html") : Response.error())));
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  /* 외부 API·지도 타일은 서비스 워커가 가로채지 않습니다. */
  if (url.origin !== location.origin) return;

  const isDoc = req.mode === "navigate" || req.destination === "document";
  if (isDoc || isCode(req, url)) {
    e.respondWith(networkFirst(req, isDoc));
    return;
  }

  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
