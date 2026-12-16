# SharpTrade Worker — 실시간 시세 · 뉴스 · 공시 API

`worker.js` 하나로 동작하는 **의존성 없는 Cloudflare Worker**(ES Module)입니다.
앱(`../index.html`)의 설정 · 데이터 → **실시간 서버 (Cloudflare Worker)** 에 배포 주소를 넣으면
차트 탭의 시세 · 180일 캔들 · 뉴스 · 📋 공시가 실시간으로 바뀝니다.

> **운영 중 (2026-12-16 배포)**: `https://sharptrade-worker.pimpistok.workers.dev`
> Cloudflare 계정 pimpistok@gmail.com · Worker 이름 `sharptrade-worker` · 서브도메인 `pimpistok.workers.dev`.
> 앱은 이 주소를 `assets/js/store.js`의 `DEFAULT_WORKER_URL`에 기본값으로 갖고 있어 따로 넣지 않아도 실시간으로 뜽니다.

## 배포 방법

1. 대시보드에서 Worker를 하나 만들고(Workers & Pages → Create → Start with Hello World), 이름을 `sharptrade-worker`로 지정
2. API 토큰(`Workers Scripts:Edit`)으로 `worker.js`를 업로드:
   ```bash
   export CLOUDFLARE_API_TOKEN=...   # Workers Scripts Write 토큰
   python3 deploy_api.py <account_id> sharptrade-worker worker.js
   ```
   (`deploy_api.py`는 `PUT /accounts/{id}/workers/scripts/{name}`에 `main_module=worker.js`로 multipart 업로드합니다.)
3. `curl https://sharptrade-worker.<subdomain>.workers.dev/health` 로 확인

대시보드 **Edit code**에서 코드를 직접 붙여넣어도 됩니다(이때는 `compatibility_date`를 대시보드 기본값으로 둔다는 점만 다릅니다).

## 엔드포인트

| 메서드 · 경로 | 설명 |
| --- | --- |
| `GET /health` | `{ ok: true, service: "sharptrade-worker", version: "1.0.0", time }` |
| `GET /api/stock?code=005930&market=KR&name=삼성전자&days=180` | **시세 + 캔들 + 뉴스 + 공시**를 한 번에 (권장) |
| `GET /api/quote?code=NVDA&market=US` | 현재가 · 등락률 · 거래소 · 경고 |
| `GET /api/candles?code=005930&market=KR&days=180` | 일봉 OHLCV |
| `GET /api/news?code=005930&market=KR` | 종목 뉴스(최대 10건) |
| `GET /api/disclosures?code=005930&market=KR` | 공시/제출서류(국내 12건 · 미국 10건) |

`market`을 생략하면 코드가 6자리 숫자면 `KR`, 아니면 `US`로 판단합니다.
CORS는 `https://pimpistok-web.github.io`, `http://localhost:*`, `http://127.0.0.1:*`만 허용합니다.

## 상류 데이터 소스

| 구분 | 소스 |
| --- | --- |
| 국내 시세 | `https://m.stock.naver.com/api/stock/{code}/basic` |
| 국내 캔들 | `https://api.stock.naver.com/chart/domestic/item/{code}/day` → 실패 시 `siseJson.naver` → `fchart.stock.naver.com` |
| 국내 뉴스 | `https://m.stock.naver.com/api/news/stock/{code}?pageSize=10` |
| 국내 공시 | `https://m.stock.naver.com/api/stock/{code}/disclosure` |
| 미국 시세·캔들 | `https://query1.finance.yahoo.com/v8/finance/chart/{ticker}?range=1y&interval=1d` |
| 미국 뉴스 | `https://feeds.finance.yahoo.com/rss/2.0/headline?s={ticker}` → 실패 시 Google News RSS |
| 미국 공시 | `https://data.sec.gov/submissions/CIK##########.json` (+ `company_tickers.json`으로 티커→CIK) |

## 배포

```bash
cd apps/sharptrade-allinone/worker
npx wrangler login          # 최초 1회 (브라우저 로그인)
npx wrangler deploy
```

배포가 끝나면 `https://sharptrade-worker.<계정>.workers.dev` 주소가 출력됩니다.
그 주소를 앱 → 설정 · 데이터 → **실시간 서버 (Cloudflare Worker)** 에 붙여넣고 **저장 · 연결**을 누르세요.
`wrangler.toml`의 `name`을 바꾸면 주소의 서브도메인도 함께 바뀝니다.

> 커스텀 도메인을 쓰려면 `wrangler.toml`의 `routes` 주석을 풀고 패턴/존을 채운 뒤 다시 배포합니다.

## 로컬에서 검증하기

브라우저는 네이버·야후·SEC를 직접 부를 수 없습니다(CORS). 그래서 `test/serve.py`가
정적 파일 서버 + `/proxy?url=` 프록시를 띄우고, Chromium 안에서 **실제 worker.js**를 실행해
프록시를 통해 실데이터를 받아 옵니다. (워커의 라우팅·파서·에러 처리는 그대로 검증됩니다.)

```bash
python3 worker/test/test_worker.py        # 워커 단독 테스트 (실데이터)
```

마지막 실행 결과(2026-12-16 13:10 KST):

- `/health` → 200, `service: sharptrade-worker`
- `/api/stock?code=356680` → 200 · 시세 ₩28,950 ▼2.85% · 캔들 180 · 뉴스 10 · 공시 12 (응답 736ms)
- `/api/stock?code=005930` → 200 · 시세 ₩173,700 ▲1.16% · 캔들 180 · 뉴스 10 · 공시 12
- `/api/stock?code=NVDA` → 200 · $119.22 · 캔들 180 · 뉴스 10 · SEC 서류 10
- `/api/stock?code=` → 400 `code_required`, `/nope` → 404, `OPTIONS` → 204 + CORS 헤더

## 캐시 · 제한

- Cloudflare Cache API(`caches.default`)에 상류 응답을 60~300초 캐시합니다(무료 플랜 보호).
- 응답 헤더는 `Cache-Control: public, max-age=15~20`이라 브라우저도 짧게 캐시합니다.
- 상류 요청 타임아웃은 9초, 앱 쪽 타임아웃은 15초입니다.
- 한 요청에서 4개 섹션을 병렬로 부르므로 보통 0.7~1.2초에 응답합니다.
