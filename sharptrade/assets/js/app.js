/* =========================================================
   SharpTrade All-in-One — UI logic
   Tabs: 대시보드 / 차트·AI시그널 / 조건검색기 / 매매일지 / 계산기
   Bilingual (KO/EN) · currency toggle · saved screener formulas
   ========================================================= */
(function () {
  "use strict";

  var S = window.Store;
  var C = window.Charts;
  var M = window.Market;
  var N = window.News;
  var D = window.Disclosures;
  S.load();

  var state = S.getState();

  var ui = {
    view: "dashboard",
    search: "",
    side: "all",
    result: "all",
    setup: "all",
    sort: "date-desc",
    editingId: null,
    formSide: "long",
    adMode: "budget",
    psSide: "long",
    prefill: null,
    chart: { code: "005930", market: "KR", bars: 63, liveCandles: null, liveCode: null, liveNews: null, liveDisc: null, liveQuote: null, liveAt: null, liveBusy: false },
    discExpanded: false,
    show: { ma5: true, ma20: true, ma60: true, ma120: false, bb: false, vol: true, rsi: true, macd: true, markers: true },
    scr: {
      market: "all",
      preset: "none",
      formula: null,
      custom: { minRsi: "", maxRsi: "", ma20: "any", ma60: "any", minVolRatio: "", minScore: "", minChange: "", golden: false, bbLower: false, signal: "any" }
    }
  };

  var chart = null;
  var SETUPS = ["breakout", "pullback", "trend", "reversal", "momentum", "earnings", "news", "scalp", "other"];
  var EMOTIONS = ["confident", "patient", "neutral", "fomo", "fear", "greed", "revenge"];
  var KR_POPULAR = ["005930", "000660", "035420", "035720", "005380", "086520", "034020", "012450"];
  var US_POPULAR = ["NVDA", "AAPL", "TSLA", "MSFT", "META", "AMZN", "AMD", "SPY"];

  /* ---------------- i18n ---------------- */
  var I18N = {
    ko: {
      "brand.tagline": "올인원 차트 · 시그널",
      "nav.dashboard": "대시보드", "nav.chart": "차트 · AI 시그널", "nav.chartShort": "차트",
      "nav.screener": "조건검색기", "nav.screenerShort": "조건검색", "nav.trades": "매매일지",
      "nav.calc": "계산기", "nav.settings": "설정 · 데이터",
      "dash.sub": "성과 요약 · 오늘의 시그널", "chart.sub": "차트 · 지표 · AI 시그널",
      "scr.sub": "다중 조건 종목 검색", "trades.sub": "모든 매매 기록", "calc.sub": "포지션 · 평균단가",
      "set.sub": "백업 · 환경 설정",
      "side.dataNote": "가격 데이터: 내장 시뮬레이션 180일",
      "side.dataLive": "가격 데이터: 실시간 (네이버 · 야후)",
      "kpi.net": "순손익", "kpi.winrate": "승률", "kpi.profitFactor": "손익비 (PF)", "kpi.avgR": "평균 R",
      "dash.monthly": "월별 손익", "dash.monthlySub": "최근 6개월 · 청산 기준",
      "dash.equity": "누적 자산 곡선", "dash.equitySub": "누적 순손익",
      "dash.recent": "최근 매매", "dash.viewAll": "전체 보기 →", "dash.stats": "성과 요약",
      "empty.title": "아직 기록이 없습니다",
      "empty.desc": "첫 매매를 기록하거나 데모 데이터로 화면을 미리 확인해 보세요.",
      "empty.demo": "데모 데이터 불러오기",
      "trade.add": "매매 추가",
      "strip.title": "오늘의 기술적 시그널 포착 Top 5",
      "strip.sub": "국내 + 미국 · 지표 계산 점수 상위 (클릭하면 차트로 이동)",
      "strip.all": "전체 보기 →",
      "sig.title": "AI 기술적 시그널 분석", "sig.sub": "지표 계산 결과 (투자 조언 아님)",
      "sig.score": "시그널 점수",
      "sig.trend": "추세", "sig.momentum": "모멘텀", "sig.volatility": "변동성", "sig.volume": "거래량",
      "sig.logTrade": "이 종목 매매일지에 기록", "sig.toCalc": "포지션 계산기로 보내기",
      "sig.disclaimer": "이 화면은 가격·거래량으로 지표를 계산해 보여주는 도구입니다. 매수·매도 추천이나 투자 조언이 아니며, 판단과 결과는 본인 책임입니다.",
      "sig.status.strong": "강한 매수 우위 시그널", "sig.status.turn": "상승 전환 주시",
      "sig.status.neutral": "중립 관망", "sig.status.hot": "과열·하락 주의",
      "sig.buy": "매수", "sig.sell": "매도", "sig.mixed": "혼재", "sig.none": "신호 없음",
      "sig.recentNone": "최근 3거래일 신호 없음",
      "sig.cfgBtn": "신호 기준", "sig.cfgTitle": "매수 / 매도 신호 기준",
      "sig.cfgDesc": "기준을 바꾸면 차트의 매수·매도 마커와 조건검색 신호가 즉시 다시 계산됩니다.",
      "sig.rsiBuy": "RSI 매수 (≤)", "sig.rsiSell": "RSI 매도 (≥)", "sig.volSpike": "거래량 급증 배율 (%)",
      "sig.maGolden": "MA 골든크로스 (5↑20) → 매수", "sig.maDead": "MA 데드크로스 (5↓20) → 매도",
      "sig.bbLower": "볼린저 하단 이탈 후 복귀 → 매수", "sig.bbUpper": "볼린저 상단 터치 → 매도",
      "sig.cfgReset": "기본값", "sig.cfgApply": "적용", "sig.cfgSaved": "신호 기준을 적용했습니다.",
      "sig.cfgChip": "RSI {a} / {b} · 거래량 {v}%",
      "sig.history": "최근 매수 · 매도 신호", "sig.historySub": "현재 설정한 신호 기준으로 계산된 최근 60봉 내 신호",
      "sig.historyCount": "{n}건", "sig.historyEmpty": "최근 60봉 내 신호가 없습니다. 기준을 완화해 보세요.",
      "mk.MA_G": "MA 골든크로스", "mk.MA_D": "MA 데드크로스", "mk.RSI_B": "RSI 과매도 반등",
      "mk.RSI_S": "RSI 과열", "mk.BB_B": "볼린저 하단 반등", "mk.BB_S": "볼린저 상단 이탈",
      "mk.VOL_B": "거래량 급증",
      "note.priceAboveMa20": "종가가 MA20보다 {v}% 위", "note.priceBelowMa20": "종가가 MA20보다 {v}% 아래",
      "note.ma5AboveMa20": "MA5 > MA20 (단기 우위)", "note.ma5BelowMa20": "MA5 < MA20 (단기 열위)",
      "note.ma20AboveMa60": "MA20 > MA60 (중기 추세 상승)", "note.ma20BelowMa60": "MA20 < MA60 (중기 추세 하락)",
      "note.ma20Rising": "MA20 5일 기울기 +{v}%", "note.ma20Falling": "MA20 5일 기울기 {v}%",
      "note.rsiOversold": "RSI {v} · 과매도권", "note.rsiWeak": "RSI {v} · 약세권",
      "note.rsiNeutral": "RSI {v} · 중립권", "note.rsiWarm": "RSI {v} · 과열 근접",
      "note.rsiOverbought": "RSI {v} · 과열권",
      "note.macdPositive": "MACD 히스토그램 +{v} (양전)", "note.macdNegative": "MACD 히스토그램 {v} (음전)",
      "note.macdRising": "MACD 히스토그램 증가", "note.macdFalling": "MACD 히스토그램 감소",
      "note.bbLowerTouch": "볼린저 %B {v} · 하단 근접", "note.bbLowerHalf": "볼린저 %B {v} · 하단 절반",
      "note.bbUpperTouch": "볼린저 %B {v} · 상단 근접", "note.bbUpperHalf": "볼린저 %B {v} · 상단 절반",
      "note.bbMid": "볼린저 %B {v} · 밴드 중앙", "note.bbWide": "밴드폭 {v}% · 변동성 확대",
      "note.bbSqueeze": "밴드폭 {v}% · 변동성 수축", "note.atrHigh": "ATR {v}% · 변동성 높음",
      "note.volSurgeUp": "거래량 20일 평균의 {v}배", "note.volRising": "거래량 평균 대비 {v}배",
      "note.volThin": "거래량 평균 대비 {v}배 (한산)", "note.volNormal": "거래량 평균 대비 {v}배",
      "news.title": "종목 관련 뉴스", "news.live": "실시간 시도",
      "news.note": "표시된 뉴스는 앱에 내장된 예시 데이터입니다. 실제 보도가 아니며, ‘실시간 시도’를 누르면 공개 RSS에서 가져옵니다.",
      "news.curated": "예시 뉴스 (오프라인 큐레이션)", "news.liveLabel": "실시간 RSS",
      "news.fail": "뉴스를 가져오지 못했습니다. 예시 뉴스를 유지합니다.",
      "news.empty": "표시할 뉴스가 없습니다.",
      "news.liveWorker": "실시간 뉴스 · 네이버 금융",
      "disc.title": "종목 공시 · 영향도 분석", "disc.refresh": "실시간 시도",
      "disc.note": "공시 제목을 규칙으로 분류한 참고 정보입니다. 실제 주가 영향은 계약 규모·조건에 따라 달라지며 투자 조언이 아닙니다.",
      "disc.curated": "예시 공시 — 실시간 서버 연결 전",
      "disc.liveLabel": "실시간 공시 · {time} 갱신",
      "disc.empty": "표시할 공시가 없습니다.",
      "disc.sumMeta": "최근 {n}건 · 호재 {pos} · 주의 {warn} · 중립 {neu}",
      "disc.verdict.pos": "호재 우위", "disc.verdict.warn": "주의 우위", "disc.verdict.neu": "중립",
      "disc.recentAvg": "최근 3건 평균 영향도",
      "disc.score": "영향도 점수",
      "disc.enReason": "Classified automatically from the filing title — open the original filing before acting.",
      "disc.alert": "거래소 경고: {v}",
      "disc.exampleBadge": "예시",
      "disc.more": "{n}건 더 보기", "disc.less": "접기",
      "disc.sourceNaver": "네이버 금융 공시 전체 보기", "disc.sourceSec": "SEC EDGAR 원문 보기",
      "worker.title": "실시간 서버 (Cloudflare Worker)",
      "worker.desc": "기본으로 실시간 서버가 연결되어 있습니다. 주소를 바꾸거나 '해제'를 누르면 내장 데이터로 동작합니다.",
      "worker.url": "Worker 주소",
      "worker.save": "저장 · 연결", "worker.test": "연결 테스트", "worker.clear": "해제",
      "worker.statusOff": "아직 연결되지 않았습니다 · 시세·캔들·뉴스·공시는 내장 데이터로 표시됩니다.",
      "worker.statusSet": "저장된 주소: {url}",
      "worker.statusLive": "실시간 연결됨 · {time} 기준 · 응답 {ms}ms",
      "worker.statusTesting": "연결 확인 중…",
      "worker.needUrl": "설정에서 Worker 주소를 먼저 넣어 주세요.",
      "worker.badUrl": "주소 형식이 올바르지 않습니다. 예: https://sharptrade-worker.계정.workers.dev",
      "worker.ok": "실시간 데이터로 전환했습니다 ({ms}ms)",
      "worker.fail": "실시간 서버 응답 실패: {msg}",
      "worker.healthOk": "서버 응답 정상 · {service} v{version}",
      "worker.healthFail": "연결 실패: {msg}",
      "worker.cleared": "실시간 연결을 해제했습니다. 내장 데이터로 표시합니다.",
      "chart.searchPh": "종목명 또는 종목코드 (예: 엑스게이트, 356680, NVDA)", "chart.load": "불러오기",
      "chart.suggestEmpty": "일치하는 종목이 없습니다. 종목명이나 6자리 종목코드를 확인해 주세요.",
      "chart.suggestCount": "{n}개 일치",
      "chart.live": "실시간 시도", "chart.badgeSim": "시뮬레이션", "chart.badgeLive": "실시간",
      "chart.liveFail": "실시간 시세를 가져오지 못했습니다. 내장 데이터로 표시합니다.",
      "chart.liveOk": "실시간 시세로 전환했습니다.",
      "chart.notFound": "종목을 찾지 못했습니다. 티커를 확인해 주세요.",
      "chart.ma": "MA{n}", "chart.bb": "볼린저(20,2)", "chart.vol": "거래량",
      "chart.signalCount": "신호 {n}개",
      "scr.title": "다중 조건 주식 검색기",
      "scr.sub": "6가지 전략 프리셋 또는 직접 만든 조건식으로 국내·미국 종목을 한 번에 검색합니다.",
      "scr.all": "전체", "scr.kr": "국내", "scr.us": "미국",
      "scr.presets": "전략 프리셋", "scr.saved": "내 조건식",
      "scr.custom": "나만의 조건검색식 만들기", "scr.reset": "조건 초기화",
      "scr.namePh": "조건식 이름 (예: 내 단타 눌림목식)",
      "scr.saveFormula": "조건식 저장",
      "scr.minRsi": "RSI 최소", "scr.maxRsi": "RSI 최대",
      "scr.ma20": "MA20 대비 위치", "scr.ma60": "MA60 대비 위치",
      "scr.any": "무관", "scr.above": "현재가 > MA20", "scr.below": "현재가 < MA20",
      "scr.above60": "현재가 > MA60", "scr.below60": "현재가 < MA60",
      "scr.minVol": "거래량 배율 최소 (20일 평균 대비)", "scr.minScore": "시그널 점수 최소",
      "scr.minChange": "당일 등락률 최소 (%)", "scr.signal": "현재 신호",
      "scr.anySignal": "무관", "scr.golden": "골든크로스 발생", "scr.bb": "볼린저 하단 터치",
      "scr.found": "{n}개 종목 · 검색 대상 {total}개", "scr.empty": "조건에 맞는 종목이 없습니다. 프리셋을 바꾸거나 조건을 완화해 보세요.",
      "scr.sigSummary": "매수 {b} · 매도 {s}",
      "scr.colTicker": "종목", "scr.colMarket": "시장", "scr.colPrice": "현재가", "scr.colChange": "등락",
      "scr.colScore": "시그널", "scr.colMatched": "충족 조건", "scr.colSignal": "신호",
      "scr.formulaSaved": "조건식 ‘{name}’을(를) 저장했습니다.",
      "scr.formulaNameRequired": "조건식 이름을 입력해 주세요.",
      "scr.formulaDeleted": "조건식을 삭제했습니다.",
      "scr.formulaApplied": "조건식 ‘{name}’을(를) 적용했습니다.",
      "scr.formulaNew": "새 조건식",
      "confirm.formula": "이 조건식을 삭제할까요?",
      "scr.buy": "매수 신호", "scr.sell": "매도 신호",
      "trades.searchPh": "종목, 세팅, 메모 검색",
      "trades.allSide": "전체 포지션", "trades.long": "롱", "trades.short": "숏",
      "trades.allResult": "전체 결과", "trades.win": "수익", "trades.loss": "손실", "trades.open": "진행 중",
      "trades.sortDateDesc": "최신순", "trades.sortDateAsc": "오래된순", "trades.sortPnlDesc": "수익 높은순",
      "trades.sortPnlAsc": "손실 큰순", "trades.sortRDesc": "R 높은순",
      "trades.colDate": "날짜", "trades.colTicker": "종목", "trades.colEntry": "진입 / 청산",
      "trades.colQty": "수량", "trades.colNet": "순손익", "trades.colR": "R",
      "trades.exportCsv": "CSV 내보내기", "trades.importCsv": "CSV 가져오기",
      "trades.empty": "조건에 맞는 매매가 없습니다.",
      "calc.posTitle": "포지션 사이즈 계산기", "calc.posSub": "손절가까지의 리스크로 매수 수량을 계산합니다.",
      "calc.posBadge": "리스크 기반",
      "calc.balance": "계좌 잔고", "calc.riskPct": "1회 리스크 (%)", "calc.entry": "진입가", "calc.stop": "손절가",
      "calc.long": "롱 (매수)", "calc.short": "숏 (공매도)",
      "calc.shares": "매수 수량", "calc.maxLoss": "최대 손실", "calc.positionValue": "투입 금액",
      "calc.riskPerShare": "주당 리스크", "calc.pctOfAccount": "계좌 대비", "calc.stopDist": "손절 거리",
      "calc.avgTitle": "물타기 · 평균단가 계산기", "calc.avgSub": "추가 매수 후 평균단가와 손익분기점을 계산합니다.",
      "calc.avgBadge": "평균단가",
      "calc.heldQty": "보유 수량", "calc.avgPrice": "평균 단가", "calc.marketPrice": "현재가",
      "calc.byBudget": "금액으로", "calc.byQty": "수량으로", "calc.byTarget": "목표 평균가로",
      "calc.newAvg": "새 평균단가", "calc.newQty": "총 보유 수량", "calc.invested": "총 투자금",
      "calc.breakeven": "본전까지", "calc.pnlNow": "현재 평가손익", "calc.extraNeeded": "추가 매수",
      "calc.avgWarn": "물타기는 손실을 키울 수 있습니다. 추가 매수 전에 원래 진입 근거가 아직 유효한지 확인하고, 1회 손실 한도(계좌의 1~2%)를 넘기지 마세요.",
      "calc.rulesTitle": "리스크 관리 3원칙",
      "calc.rule1": "1회 손실은 계좌의 1~2% 이내로 제한합니다.",
      "calc.rule2": "손절가는 진입 전에 정하고, 수량은 손절가에서 역산합니다.",
      "calc.rule3": "평균 R이 0.3R 이상 유지되는지 월말에 점검합니다.",
      "calc.fromChart": "차트에서 불러온 값입니다: {ticker} 진입가 {price}",
      "set.dataTitle": "데이터 백업 · 복원",
      "set.dataDesc": "모든 기록은 이 브라우저에만 저장됩니다. 기기를 바꾸기 전에 JSON으로 백업하세요.",
      "set.exportJson": "JSON 백업", "set.importJson": "JSON 복원", "set.exportCsv": "CSV 내보내기",
      "set.clear": "전체 삭제", "set.prefTitle": "환경 설정", "set.language": "언어", "set.currency": "통화 표시",
      "set.theme": "테마", "set.dark": "다크", "set.light": "라이트", "set.plan": "현재 플랜",
      "set.currencyNote": "통화는 표시 단위만 바꿉니다. 환율 변환은 하지 않으므로 한 가지 통화로 기록하는 것을 권장합니다.",
      "about.desc": "차트 · AI 시그널 · 조건검색 · 매매일지가 한 앱에 들어 있습니다. 서버 없이 동작하며 Cloudflare Pages, GitHub Pages, Vercel, Netlify 등 어떤 정적 호스팅에도 그대로 올릴 수 있습니다.",
      "about.data": "가격 데이터는 기본으로 실시간 서버(Cloudflare Worker)가 연결되어 시세 · 180일 캔들 · 뉴스 · 공시가 실시간으로 들어옵니다. 서버를 쓸 수 없으면 내장된 180일 OHLCV 시뮬레이션으로 자동 전환됩니다.",
      "about.disclaimer": "이 앱은 투자 조언을 제공하지 않습니다. 모든 매매 판단과 결과는 사용자 본인의 책임입니다.",
      "pro.title": "SharpTrade Pro", "pro.sidebarDesc": "무제한 매매 기록, 고급 통계, 자동 백업까지.",
      "pro.cta": "Pro 알아보기", "pro.limit": "Free 플랜은 매매 {n}건까지 기록할 수 있습니다. Pro로 업그레이드하면 무제한으로 기록할 수 있습니다.",
      "pro.f1": "무제한 매매 기록 (Free: 30건)", "pro.f2": "고급 통계 · 세팅별 성과 분석",
      "pro.f3": "CSV / JSON 자동 백업 안내", "pro.f4": "평생 업데이트",
      "pro.demo": "Pro 기능 미리 보기 (데모)",
      "form.date": "날짜", "form.ticker": "종목", "form.long": "롱", "form.short": "숏",
      "form.entry": "진입가", "form.exit": "청산가", "form.stop": "손절가", "form.shares": "수량",
      "form.fees": "수수료 · 세금", "form.setup": "세팅 태그", "form.emotion": "감정 태그",
      "form.notes": "메모", "form.notesPh": "진입 근거, 시장 상황, 다음에 개선할 점",
      "form.delete": "삭제", "form.cancel": "취소", "form.save": "저장", "form.titleNew": "매매 기록", "form.titleEdit": "매매 수정",
      "form.exitPh": "진행 중이면 비움",
      "setup.all": "전체 세팅", "setup.breakout": "돌파", "setup.pullback": "눌림", "setup.trend": "추세추종",
      "setup.reversal": "반전", "setup.momentum": "모멘텀", "setup.earnings": "실적", "setup.news": "뉴스",
      "setup.scalp": "스캘핑", "setup.other": "기타",
      "emo.confident": "확신", "emo.patient": "인내", "emo.neutral": "중립", "emo.fomo": "FOMO",
      "emo.fear": "공포", "emo.greed": "탐욕", "emo.revenge": "복수매매",
      "unit.closed": "청산 {n}건", "unit.open": "진행 {n}건", "unit.trades": "총 {n}건",
      "chart.noData": "아직 데이터가 없습니다",
      "toast.saved": "저장했습니다.", "toast.deleted": "삭제했습니다.", "toast.demo": "데모 데이터를 불러왔습니다.",
      "toast.exported": "파일을 내보냈습니다.", "toast.imported": "{n}건을 가져왔습니다.",
      "toast.importFail": "파일을 읽지 못했습니다.", "toast.cleared": "모든 기록을 삭제했습니다.",
      "toast.proOn": "Pro 기능을 켰습니다 (이 브라우저에서만).", "toast.noRows": "가져올 매매가 없습니다.",
      "toast.storageFail": "저장 공간이 부족합니다. 백업 후 오래된 기록을 정리해 주세요.",
      "toast.ccySwitched": "{c}(으)로 표시 통화를 바꿨습니다.",
      "confirm.delete": "이 매매를 삭제할까요?", "confirm.clear": "모든 매매 기록을 삭제할까요? 되돌릴 수 없습니다.",
      "label.best": "최고 매매", "label.worst": "최저 매매", "label.avgWin": "평균 수익",
      "label.avgLoss": "평균 손실", "label.expectancy": "기대값 (건당)", "label.fees": "수수료 합계",
      "label.closed": "청산 건수", "label.openPos": "진행 중", "label.rRecorded": "R 기록",
      "label.thisMonth": "이번 달", "label.total": "전체",
      "hint.ps0": "손절 폭이 리스크 금액보다 커서 1주도 매수할 수 없습니다. 손절가를 좁히거나 리스크 %를 조정하세요.",
      "hint.psBig": "투입 금액이 계좌 잔고를 넘습니다. 레버리지나 비중을 다시 확인하세요.",
      "hint.psWide": "손절 폭이 진입가의 {n}%입니다. 통상 2~8% 구간에서 계획합니다.",
      "hint.psOk": "손절 시 {loss} 손실, 계좌의 {pct}%입니다.",
      "hint.adNoAvg": "현재가가 평균단가보다 높아 평균을 낮출 수 없습니다.",
      "hint.adTargetBad": "목표 평균가는 현재가보다 높고 평균단가보다 낮아야 합니다.",
      "hint.adTargetDone": "목표 평균가가 이미 평균단가보다 높습니다. 추가 매수가 필요 없습니다.",
      "hint.adFrac": "소수점 수량 포함 {n}주",
      "mode.budgetLabel": "추가 매수 금액", "mode.qtyLabel": "추가 매수 수량", "mode.targetLabel": "목표 평균단가",
      "storage.used": "저장 용량 {kb}KB 사용 중 · 마지막 저장 {when}",
      "plan.free": "Free", "plan.pro": "Pro",
      "foot.local": "데이터는 이 브라우저에만 저장됩니다."
    },
    en: {
      "brand.tagline": "Chart · Signal · Journal",
      "nav.dashboard": "Dashboard", "nav.chart": "Chart · AI signal", "nav.chartShort": "Chart",
      "nav.screener": "Screener", "nav.screenerShort": "Screener", "nav.trades": "Trade log",
      "nav.calc": "Calculators", "nav.settings": "Settings · Data",
      "dash.sub": "Performance and today's signals", "chart.sub": "Chart · indicators · AI signal",
      "scr.sub": "Multi-condition stock search", "trades.sub": "Every trade you logged", "calc.sub": "Sizing & averaging",
      "set.sub": "Backup & preferences",
      "side.dataNote": "Price data: built-in 180-day simulation",
      "side.dataLive": "Price data: live (Naver · Yahoo)",
      "kpi.net": "Net P&L", "kpi.winrate": "Win rate", "kpi.profitFactor": "Profit factor", "kpi.avgR": "Avg R",
      "dash.monthly": "Monthly P&L", "dash.monthlySub": "Last 6 months, closed trades",
      "dash.equity": "Equity curve", "dash.equitySub": "Cumulative net P&L",
      "dash.recent": "Recent trades", "dash.viewAll": "View all →", "dash.stats": "Performance breakdown",
      "empty.title": "No trades yet",
      "empty.desc": "Log your first trade, or load demo data to see how everything looks.",
      "empty.demo": "Load demo data",
      "trade.add": "Add trade",
      "strip.title": "Today's top 5 technical signals",
      "strip.sub": "KR + US · highest indicator scores (click to open the chart)",
      "strip.all": "View all →",
      "sig.title": "AI technical signal", "sig.sub": "Indicator calculation, not investment advice",
      "sig.score": "Signal score",
      "sig.trend": "Trend", "sig.momentum": "Momentum", "sig.volatility": "Volatility", "sig.volume": "Volume",
      "sig.logTrade": "Log this stock in the journal", "sig.toCalc": "Send to position calculator",
      "sig.disclaimer": "This screen calculates indicators from price and volume. It is not a buy/sell recommendation or investment advice; decisions and outcomes are your own.",
      "sig.status.strong": "Strong buy-side signal", "sig.status.turn": "Watch for a turn up",
      "sig.status.neutral": "Neutral — watch", "sig.status.hot": "Overheated / downside risk",
      "sig.buy": "BUY", "sig.sell": "SELL", "sig.mixed": "Mixed", "sig.none": "No signal",
      "sig.recentNone": "No signal in the last 3 sessions",
      "sig.cfgBtn": "Signal rules", "sig.cfgTitle": "BUY / SELL signal rules",
      "sig.cfgDesc": "Change the thresholds and the chart markers and screener badges are recalculated immediately.",
      "sig.rsiBuy": "RSI buy (≤)", "sig.rsiSell": "RSI sell (≥)", "sig.volSpike": "Volume spike (%)",
      "sig.maGolden": "MA golden cross (5↑20) → buy", "sig.maDead": "MA dead cross (5↓20) → sell",
      "sig.bbLower": "Bollinger lower reclaim → buy", "sig.bbUpper": "Bollinger upper touch → sell",
      "sig.cfgReset": "Defaults", "sig.cfgApply": "Apply", "sig.cfgSaved": "Signal rules applied.",
      "sig.cfgChip": "RSI {a} / {b} · volume {v}%",
      "sig.history": "Recent BUY / SELL signals", "sig.historySub": "Signals within the last 60 bars under your current rules",
      "sig.historyCount": "{n}", "sig.historyEmpty": "No signals in the last 60 bars. Try loosening the rules.",
      "mk.MA_G": "MA golden cross", "mk.MA_D": "MA dead cross", "mk.RSI_B": "RSI oversold bounce",
      "mk.RSI_S": "RSI overbought", "mk.BB_B": "Bollinger lower bounce", "mk.BB_S": "Bollinger upper break",
      "mk.VOL_B": "Volume spike",
      "note.priceAboveMa20": "Close is {v}% above MA20", "note.priceBelowMa20": "Close is {v}% below MA20",
      "note.ma5AboveMa20": "MA5 > MA20 (short-term advantage)", "note.ma5BelowMa20": "MA5 < MA20 (short-term weakness)",
      "note.ma20AboveMa60": "MA20 > MA60 (medium trend up)", "note.ma20BelowMa60": "MA20 < MA60 (medium trend down)",
      "note.ma20Rising": "MA20 5-day slope +{v}%", "note.ma20Falling": "MA20 5-day slope {v}%",
      "note.rsiOversold": "RSI {v} · oversold", "note.rsiWeak": "RSI {v} · weak",
      "note.rsiNeutral": "RSI {v} · neutral", "note.rsiWarm": "RSI {v} · nearing overbought",
      "note.rsiOverbought": "RSI {v} · overbought",
      "note.macdPositive": "MACD histogram +{v}", "note.macdNegative": "MACD histogram {v}",
      "note.macdRising": "MACD histogram rising", "note.macdFalling": "MACD histogram falling",
      "note.bbLowerTouch": "Bollinger %B {v} · near lower band", "note.bbLowerHalf": "Bollinger %B {v} · lower half",
      "note.bbUpperTouch": "Bollinger %B {v} · near upper band", "note.bbUpperHalf": "Bollinger %B {v} · upper half",
      "note.bbMid": "Bollinger %B {v} · mid band", "note.bbWide": "Band width {v}% · volatility expanding",
      "note.bbSqueeze": "Band width {v}% · volatility squeeze", "note.atrHigh": "ATR {v}% · high volatility",
      "note.volSurgeUp": "Volume {v}x the 20-day average", "note.volRising": "Volume {v}x average",
      "note.volThin": "Volume {v}x average (thin)", "note.volNormal": "Volume {v}x average",
      "news.title": "Stock news", "news.live": "Try live",
      "news.note": "These items are built-in example data, not real reporting. Press ‘Try live’ to pull from public RSS.",
      "news.curated": "Example news (offline curated)", "news.liveLabel": "Live RSS",
      "news.fail": "Could not load news. Keeping the example items.",
      "news.empty": "No news to show.",
      "news.liveWorker": "Live news · Naver Finance",
      "disc.title": "Disclosures · impact analysis", "disc.refresh": "Try live",
      "disc.note": "Impact labels are rule-based readings of each filing title. Actual price impact depends on the size and terms of the filing — not investment advice.",
      "disc.curated": "Example disclosures — live server not connected",
      "disc.liveLabel": "Live disclosures · updated {time}",
      "disc.empty": "No disclosures to show.",
      "disc.sumMeta": "{n} recent · positive {pos} · caution {warn} · neutral {neu}",
      "disc.verdict.pos": "Net positive", "disc.verdict.warn": "Net caution", "disc.verdict.neu": "Neutral",
      "disc.recentAvg": "Avg impact of last 3",
      "disc.score": "impact score",
      "disc.enReason": "Classified automatically from the filing title — open the original filing before acting.",
      "disc.alert": "Exchange alert: {v}",
      "disc.exampleBadge": "Example",
      "disc.more": "Show {n} more", "disc.less": "Collapse",
      "disc.sourceNaver": "All disclosures on Naver Finance", "disc.sourceSec": "Open on SEC EDGAR",
      "worker.title": "Realtime server (Cloudflare Worker)",
      "worker.desc": "A realtime server is connected by default. Change the address or press Disconnect to use built-in data instead.",
      "worker.url": "Worker URL",
      "worker.save": "Save · connect", "worker.test": "Test connection", "worker.clear": "Disconnect",
      "worker.statusOff": "Not connected · quotes, candles, news and disclosures use built-in data.",
      "worker.statusSet": "Saved URL: {url}",
      "worker.statusLive": "Live · as of {time} · {ms}ms",
      "worker.statusTesting": "Checking connection…",
      "worker.needUrl": "Add the Worker URL in Settings first.",
      "worker.badUrl": "That does not look like a URL. Example: https://sharptrade-worker.account.workers.dev",
      "worker.ok": "Switched to live data ({ms}ms)",
      "worker.fail": "Realtime server error: {msg}",
      "worker.healthOk": "Server OK · {service} v{version}",
      "worker.healthFail": "Connection failed: {msg}",
      "worker.cleared": "Disconnected. Showing built-in data.",
      "chart.searchPh": "Name or code (e.g. 엑스게이트, 356680, NVDA)", "chart.load": "Load",
      "chart.suggestEmpty": "No matching stock. Check the name or the 6-digit code.",
      "chart.suggestCount": "{n} matches",
      "chart.live": "Try live", "chart.badgeSim": "Simulated", "chart.badgeLive": "Live",
      "chart.liveFail": "Live quotes unavailable. Showing built-in data.",
      "chart.liveOk": "Switched to live quotes.",
      "chart.notFound": "Ticker not found. Please check it.",
      "chart.ma": "MA{n}", "chart.bb": "Bollinger(20,2)", "chart.vol": "Volume",
      "chart.signalCount": "{n} signals",
      "scr.title": "Multi-condition stock screener",
      "scr.sub": "Six strategy presets or your own saved formula across Korean and US stocks.",
      "scr.all": "All", "scr.kr": "Korea", "scr.us": "US",
      "scr.presets": "Strategy presets", "scr.saved": "My formulas",
      "scr.custom": "Build your own screen", "scr.reset": "Reset",
      "scr.namePh": "Formula name (e.g. My dip-buy setup)",
      "scr.saveFormula": "Save formula",
      "scr.minRsi": "RSI min", "scr.maxRsi": "RSI max",
      "scr.ma20": "Price vs MA20", "scr.ma60": "Price vs MA60",
      "scr.any": "Any", "scr.above": "Price > MA20", "scr.below": "Price < MA20",
      "scr.above60": "Price > MA60", "scr.below60": "Price < MA60",
      "scr.minVol": "Min volume ratio (vs 20d avg)", "scr.minScore": "Min signal score",
      "scr.minChange": "Min daily change (%)", "scr.signal": "Current signal",
      "scr.anySignal": "Any", "scr.golden": "Golden cross occurred", "scr.bb": "Bollinger lower touch",
      "scr.found": "{n} matches · {total} screened", "scr.empty": "No stock matches. Try another preset or loosen the conditions.",
      "scr.sigSummary": "{b} buy · {s} sell",
      "scr.colTicker": "Stock", "scr.colMarket": "Mkt", "scr.colPrice": "Price", "scr.colChange": "Chg",
      "scr.colScore": "Score", "scr.colMatched": "Matched", "scr.colSignal": "Signal",
      "scr.formulaSaved": "Saved formula “{name}”.",
      "scr.formulaNameRequired": "Please name the formula.",
      "scr.formulaDeleted": "Formula deleted.",
      "scr.formulaApplied": "Applied formula “{name}”.",
      "scr.formulaNew": "New formula",
      "confirm.formula": "Delete this formula?",
      "scr.buy": "BUY", "scr.sell": "SELL",
      "trades.searchPh": "Search ticker, setup, notes",
      "trades.allSide": "All sides", "trades.long": "Long", "trades.short": "Short",
      "trades.allResult": "All results", "trades.win": "Winners", "trades.loss": "Losers", "trades.open": "Open",
      "trades.sortDateDesc": "Newest first", "trades.sortDateAsc": "Oldest first", "trades.sortPnlDesc": "Best P&L",
      "trades.sortPnlAsc": "Worst P&L", "trades.sortRDesc": "Highest R",
      "trades.colDate": "Date", "trades.colTicker": "Ticker", "trades.colEntry": "Entry / Exit",
      "trades.colQty": "Size", "trades.colNet": "Net P&L", "trades.colR": "R",
      "trades.exportCsv": "Export CSV", "trades.importCsv": "Import CSV",
      "trades.empty": "No trades match these filters.",
      "calc.posTitle": "Position size calculator", "calc.posSub": "Size the trade from the distance to your stop.",
      "calc.posBadge": "Risk based",
      "calc.balance": "Account balance", "calc.riskPct": "Risk per trade (%)", "calc.entry": "Entry", "calc.stop": "Stop loss",
      "calc.long": "Long", "calc.short": "Short",
      "calc.shares": "Shares to buy", "calc.maxLoss": "Max loss", "calc.positionValue": "Position value",
      "calc.riskPerShare": "Risk per share", "calc.pctOfAccount": "% of account", "calc.stopDist": "Stop distance",
      "calc.avgTitle": "Average down calculator", "calc.avgSub": "New average price and break-even after adding to a position.",
      "calc.avgBadge": "Avg price",
      "calc.heldQty": "Shares held", "calc.avgPrice": "Average price", "calc.marketPrice": "Current price",
      "calc.byBudget": "By budget", "calc.byQty": "By shares", "calc.byTarget": "By target avg",
      "calc.newAvg": "New average", "calc.newQty": "Total shares", "calc.invested": "Total invested",
      "calc.breakeven": "Break-even", "calc.pnlNow": "Unrealized P&L", "calc.extraNeeded": "Add",
      "calc.avgWarn": "Averaging down can turn a small loss into a large one. Re-check that your original thesis still holds, and never exceed your 1–2% risk budget.",
      "calc.rulesTitle": "Three risk rules",
      "calc.rule1": "Cap the loss on any single trade at 1–2% of the account.",
      "calc.rule2": "Decide the stop before entry, then size the position from it.",
      "calc.rule3": "Review at month end that your average R stays above 0.3R.",
      "calc.fromChart": "Loaded from the chart: {ticker} entry {price}",
      "set.dataTitle": "Backup & restore",
      "set.dataDesc": "Everything is stored in this browser only. Export a JSON backup before switching devices.",
      "set.exportJson": "Export JSON", "set.importJson": "Restore JSON", "set.exportCsv": "Export CSV",
      "set.clear": "Delete all", "set.prefTitle": "Preferences", "set.language": "Language", "set.currency": "Currency",
      "set.theme": "Theme", "set.dark": "Dark", "set.light": "Light", "set.plan": "Plan",
      "set.currencyNote": "Currency changes the display unit only — no conversion. Pick one and stay with it.",
      "about.desc": "Chart, AI-style signal, screener and journal in one app. It runs entirely in your browser and can be hosted as-is on Cloudflare Pages, GitHub Pages, Vercel or Netlify.",
      "about.data": "A realtime server (Cloudflare Worker) is connected by default, so quotes, 180-day candles, news and disclosures are live. If it cannot be reached the app falls back to its built-in 180-day OHLCV simulation.",
      "about.disclaimer": "This app is not investment advice. Every trading decision and its outcome is your own responsibility.",
      "pro.title": "SharpTrade Pro", "pro.sidebarDesc": "Unlimited trades, deeper stats, backup guidance.",
      "pro.cta": "See Pro", "pro.limit": "The Free plan stores up to {n} trades. Upgrade to Pro for unlimited logging.",
      "pro.f1": "Unlimited trades (Free: 30)", "pro.f2": "Advanced stats · per-setup performance",
      "pro.f3": "Guided CSV / JSON backup", "pro.f4": "Lifetime updates",
      "pro.demo": "Preview Pro features (demo)",
      "form.date": "Date", "form.ticker": "Ticker", "form.long": "Long", "form.short": "Short",
      "form.entry": "Entry", "form.exit": "Exit", "form.stop": "Stop", "form.shares": "Shares",
      "form.fees": "Fees & tax", "form.setup": "Setup tag", "form.emotion": "Emotion tag",
      "form.notes": "Notes", "form.notesPh": "Why you entered, market context, what to improve",
      "form.delete": "Delete", "form.cancel": "Cancel", "form.save": "Save", "form.titleNew": "New trade", "form.titleEdit": "Edit trade",
      "form.exitPh": "Leave empty while open",
      "setup.all": "All setups", "setup.breakout": "Breakout", "setup.pullback": "Pullback", "setup.trend": "Trend",
      "setup.reversal": "Reversal", "setup.momentum": "Momentum", "setup.earnings": "Earnings", "setup.news": "News",
      "setup.scalp": "Scalp", "setup.other": "Other",
      "emo.confident": "Confident", "emo.patient": "Patient", "emo.neutral": "Neutral", "emo.fomo": "FOMO",
      "emo.fear": "Fear", "emo.greed": "Greed", "emo.revenge": "Revenge",
      "unit.closed": "{n} closed", "unit.open": "{n} open", "unit.trades": "{n} total",
      "chart.noData": "No data yet",
      "toast.saved": "Saved.", "toast.deleted": "Deleted.", "toast.demo": "Demo data loaded.",
      "toast.exported": "File exported.", "toast.imported": "Imported {n} trades.",
      "toast.importFail": "Could not read that file.", "toast.cleared": "All trades deleted.",
      "toast.proOn": "Pro features enabled in this browser (demo).", "toast.noRows": "No trades found in that file.",
      "toast.storageFail": "Storage is full. Export a backup and clean up old entries.",
      "toast.ccySwitched": "Display currency switched to {c}.",
      "confirm.delete": "Delete this trade?", "confirm.clear": "Delete all trades? This cannot be undone.",
      "label.best": "Best trade", "label.worst": "Worst trade", "label.avgWin": "Avg win",
      "label.avgLoss": "Avg loss", "label.expectancy": "Expectancy / trade", "label.fees": "Total fees",
      "label.closed": "Closed", "label.openPos": "Open", "label.rRecorded": "R recorded",
      "label.thisMonth": "This month", "label.total": "Total",
      "hint.ps0": "The stop is wider than your risk budget — not even one share fits. Tighten the stop or raise the risk %.",
      "hint.psBig": "Position value exceeds the account balance. Re-check leverage or weight.",
      "hint.psWide": "The stop sits {n}% away from entry. Most plans keep this between 2–8%.",
      "hint.psOk": "A stop-out costs {loss} — {pct}% of the account.",
      "hint.adNoAvg": "Price is above your average, so averaging down is not possible.",
      "hint.adTargetBad": "The target average must sit below your average and above the current price.",
      "hint.adTargetDone": "Target average is above your current average — nothing to add.",
      "hint.adFrac": "{n} shares including fractions",
      "mode.budgetLabel": "Additional budget", "mode.qtyLabel": "Additional shares", "mode.targetLabel": "Target average",
      "storage.used": "Using {kb}KB of storage · last saved {when}",
      "plan.free": "Free", "plan.pro": "Pro",
      "foot.local": "Everything is stored on this device only."
    }
  };

  function t(key, vars) {
    var dict = I18N[state.settings.lang] || I18N.ko;
    var s = dict[key];
    if (s === undefined) s = I18N.ko[key];
    if (s === undefined) s = key;
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        s = s.replace(new RegExp("\\{" + k + "\\}", "g"), vars[k]);
      });
    }
    return s;
  }

  /* ---------------- formatting ---------------- */
  var lang = function () { return state.settings.lang === "en" ? "en-US" : "ko-KR"; };

  function fmtMoney(v, opts) {
    opts = opts || {};
    var n = Number(v) || 0;
    var sign = n < 0 ? "-" : (opts.plus && n > 0 ? "+" : "");
    var abs = Math.abs(n);
    if (state.settings.currency === "KRW") {
      return sign + "₩" + Math.round(abs).toLocaleString("ko-KR");
    }
    return sign + "$" + abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtCompact(v) {
    var n = Number(v) || 0;
    var abs = Math.abs(n);
    var sign = n < 0 ? "-" : "";
    if (state.settings.currency === "KRW") {
      if (abs >= 1e8) return sign + (abs / 1e8).toFixed(abs >= 1e9 ? 0 : 1).replace(/\.0$/, "") + "억";
      if (abs >= 1e4) return sign + Math.round(abs / 1e4).toLocaleString("ko-KR") + "만";
      return sign + Math.round(abs).toLocaleString("ko-KR");
    }
    if (abs >= 1e6) return sign + "$" + (abs / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
    if (abs >= 1e3) return sign + "$" + (abs / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
    return sign + "$" + abs.toFixed(0);
  }

  function fmtNum(v, digits) {
    var n = Number(v);
    if (!isFinite(n)) return "—";
    return n.toLocaleString(lang(), { minimumFractionDigits: digits || 0, maximumFractionDigits: digits || 0 });
  }

  function fmtPct(v, digits) {
    if (v === null || v === undefined || !isFinite(v)) return "—";
    return (v > 0 ? "+" : "") + v.toFixed(digits === undefined ? 1 : digits) + "%";
  }

  function fmtPrice(v, market) {
    if (v === null || v === undefined || !isFinite(v)) return "—";
    if (market === "KR") return "₩" + Math.round(v).toLocaleString("ko-KR");
    return "$" + Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtVol(v, market) {
    var n = Number(v) || 0;
    if (market === "KR") {
      if (n >= 1e8) return (n / 1e8).toFixed(1).replace(/\.0$/, "") + "억";
      if (n >= 1e4) return Math.round(n / 1e4).toLocaleString("ko-KR") + "만";
      return Math.round(n).toLocaleString("ko-KR");
    }
    if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, "") + "B";
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
    return String(Math.round(n));
  }

  function pnlClass(v) { return v > 0.0001 ? "up" : v < -0.0001 ? "down" : "muted"; }
  function pnlText(v, opts) { return fmtMoney(v, Object.assign({ plus: v > 0 }, opts || {})); }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (m) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m];
    });
  }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function toast(msg, isErr) {
    var el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle("is-err", !!isErr);
    el.classList.add("is-on");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove("is-on"); }, 2600);
  }

  function openModal(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeModal(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.hidden = true;
    document.body.style.overflow = "";
  }

  /* ---------------- views ---------------- */
  var VIEW_META = {
    dashboard: { title: "nav.dashboard", sub: "dash.sub" },
    chart: { title: "nav.chart", sub: "chart.sub" },
    screener: { title: "nav.screener", sub: "scr.sub" },
    trades: { title: "nav.trades", sub: "trades.sub" },
    calc: { title: "nav.calc", sub: "calc.sub" },
    settings: { title: "nav.settings", sub: "set.sub" }
  };

  function setView(view) {
    ui.view = view;
    $$(".view").forEach(function (v) { v.classList.toggle("is-active", v.id === "view-" + view); });
    $$("[data-view]").forEach(function (b) { b.classList.toggle("is-active", b.dataset.view === view); });
    var meta = VIEW_META[view] || VIEW_META.dashboard;
    $("#viewTitle").textContent = t(meta.title);
    $("#viewTitle").setAttribute("data-i18n", meta.title);
    $("#viewSub").textContent = t(meta.sub);
    $("#viewSub").setAttribute("data-i18n", meta.sub);
    closeSidebar();
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (view === "chart" && chart) setTimeout(function () { chart.render(); }, 40);
    if (view === "screener") renderScreener();
  }

  function openSidebar() {
    $("#sidebar").classList.add("is-open");
    if (!document.querySelector(".scrim")) {
      var scrim = document.createElement("div");
      scrim.className = "scrim";
      scrim.addEventListener("click", closeSidebar);
      document.body.appendChild(scrim);
    }
  }
  function closeSidebar() {
    var sb = $("#sidebar");
    if (sb) sb.classList.remove("is-open");
    var sc = document.querySelector(".scrim");
    if (sc) sc.remove();
  }

  /* ---------------- theme / language ---------------- */
  function applyLang() {
    var l = state.settings.lang;
    document.documentElement.lang = l;
    $$("[data-i18n]").forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      if (key) el.textContent = t(key);
    });
    $$("[data-i18n-ph]").forEach(function (el) {
      el.setAttribute("placeholder", t(el.getAttribute("data-i18n-ph")));
    });
    var meta = VIEW_META[ui.view] || VIEW_META.dashboard;
    $("#viewTitle").textContent = t(meta.title);
    $("#viewSub").textContent = t(meta.sub);
    document.title = l === "en"
      ? "SharpTrade All-in-One — Chart · AI Signal · Screener · Journal"
      : "SharpTrade All-in-One — 차트 · AI 시그널 · 조건검색 · 매매일지";
    syncToggles();
    renderAll();
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.settings.theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", state.settings.theme === "dark" ? "#0b0f17" : "#f4f6fb");
    if (chart) setTimeout(function () { chart.render(); }, 30);
  }

  function syncToggles() {
    $$("[data-lang]").forEach(function (b) { b.classList.toggle("is-active", b.dataset.lang === state.settings.lang); });
    $$("[data-ccy]").forEach(function (b) { b.classList.toggle("is-active", b.dataset.ccy === state.settings.currency); });
    $$("[data-theme-opt]").forEach(function (b) { b.classList.toggle("is-active", b.dataset.themeOpt === state.settings.theme); });
  }

  /* ---------------- signal config ---------------- */
  function signals() { return M.normalizeSignals(state.settings.signals); }

  function cfgChipText() {
    var c = signals();
    return t("sig.cfgChip", { a: c.rsiBuy, b: c.rsiSell, v: c.volSpike });
  }

  function renderCfgChips() {
    var txt = cfgChipText();
    var a = $("#cfgChip");
    if (a) a.textContent = txt;
    var b = $("#scrCfgChip");
    if (b) b.textContent = txt;
  }

  function openSigCfg() {
    var c = signals();
    $("#cfgRsiBuy").value = c.rsiBuy;
    $("#cfgRsiSell").value = c.rsiSell;
    $("#cfgVolSpike").value = c.volSpike;
    $("#cfgMaGolden").checked = c.maGolden;
    $("#cfgMaDead").checked = c.maDead;
    $("#cfgBbLower").checked = c.bbLower;
    $("#cfgBbUpper").checked = c.bbUpper;
    updateCfgPreview();
    openModal("sigCfgModal");
  }

  function readCfgInputs() {
    var buy = Number($("#cfgRsiBuy").value);
    var sell = Number($("#cfgRsiSell").value);
    if (!isFinite(buy)) buy = 30;
    if (!isFinite(sell)) sell = 70;
    buy = Math.max(1, Math.min(99, buy));
    sell = Math.max(buy + 1, Math.min(100, sell));
    return {
      rsiBuy: buy, rsiSell: sell,
      volSpike: Number($("#cfgVolSpike").value) || 200,
      maGolden: $("#cfgMaGolden").checked,
      maDead: $("#cfgMaDead").checked,
      bbLower: $("#cfgBbLower").checked,
      bbUpper: $("#cfgBbUpper").checked
    };
  }

  function updateCfgPreview() {
    var c = M.normalizeSignals(readCfgInputs());
    var parts = [];
    parts.push("RSI ≤ " + c.rsiBuy + " → " + t("sig.buy"));
    parts.push("RSI ≥ " + c.rsiSell + " → " + t("sig.sell"));
    if (c.maGolden) parts.push("MA↑ " + t("sig.buy"));
    if (c.maDead) parts.push("MA↓ " + t("sig.sell"));
    if (c.bbLower) parts.push("BB↓ " + t("sig.buy"));
    if (c.bbUpper) parts.push("BB↑ " + t("sig.sell"));
    parts.push("VOL " + c.volSpike + "% → " + t("sig.buy"));
    $("#cfgPreview").textContent = parts.join("  ·  ");
  }

  function applySigCfg() {
    var c = M.normalizeSignals(readCfgInputs());
    S.setSignals(c);
    state = S.getState();
    closeModal("sigCfgModal");
    renderCfgChips();
    refreshChart();
    renderScreener();
    renderSignalStrip();
    toast(t("sig.cfgSaved"));
  }

  /* ---------------- chart ---------------- */
  function currentAnalysis() {
    var code = ui.chart.code, market = ui.chart.market;
    if (ui.chart.liveCandles && ui.chart.liveCode === code) {
      var a = M.analyze(ui.chart.liveCandles, code, market, signals());
      a.stock = M.getStock(code, market);
      return a;
    }
    return M.analysis(code, market, signals());
  }

  function stockLabel(stock) {
    if (stock.market === "KR") return stock.name;
    return (stock.en || stock.name);
  }

  function markerLabel(m) { return t("mk." + m.kind); }

  function chartOpts() {
    return {
      ma5: ui.show.ma5, ma20: ui.show.ma20, ma60: ui.show.ma60, ma120: ui.show.ma120,
      bb: ui.show.bb, vol: ui.show.vol, rsi: ui.show.rsi, macd: ui.show.macd, markers: ui.show.markers
    };
  }

  function refreshChart() {
    var a = currentAnalysis();
    var market = a.market;
    var markers = a.markers.map(function (m) {
      return { i: m.i, kind: m.kind, side: m.side, text: m.side === "buy" ? t("sig.buy") : t("sig.sell") };
    });
    chart.setData({
      candles: a.candles,
      ind: a.ind,
      markers: markers,
      view: ui.chart.bars,
      opts: chartOpts(),
      fmt: {
        price: function (v) { return market === "KR" ? Math.round(v).toLocaleString("ko-KR") : Number(v).toFixed(2); },
        vol: function (v) { return fmtVol(v, market); },
        date: function (d) { return d; },
        marker: function (m) { return markerLabel(m); }
      }
    });
    renderChartHead(a);
    renderSignalPanel(a);
    renderChartLegend(a);
    renderSignalHistory(a);
  }

  function renderChartHead(a) {
    var st = a.stock || M.getStock(ui.chart.code, ui.chart.market);
    var board = st.board || (st.market === "KR" ? "KOSPI/KOSDAQ" : "US");
    var sector = st.sector && st.sector !== "국내" && st.sector !== "기타" ? st.sector : "";
    $("#chartName").textContent = stockLabel(st);
    $("#chartCode").textContent = st.code + " · " + board + (sector ? " · " + sector : "");
    $("#chartName").title = st.name + " (" + st.code + ")";
    $("#chartPrice").textContent = fmtPrice(a.snap.price, st.market);
    var chgEl = $("#chartChange");
    chgEl.textContent = (a.snap.change >= 0 ? "▲ " : "▼ ") + fmtPrice(Math.abs(a.snap.change), st.market) +
      " (" + fmtPct(a.snap.changePct) + ")";
    chgEl.className = pnlClass(a.snap.change);
    var badge = $("#dataBadge");
    var isLive = !!(ui.chart.liveCandles && ui.chart.liveCode === ui.chart.code);
    badge.textContent = isLive ? t("chart.badgeLive") : t("chart.badgeSim");
    badge.className = "data-badge" + (isLive ? " live" : "");
    $("#signalDate").textContent = a.snap.date;

    $$("#stockChips .stock-chip").forEach(function (b) {
      b.classList.toggle("is-active", b.dataset.code === st.code && b.dataset.market === st.market);
    });
    $$("#chartMarket button").forEach(function (b) {
      b.classList.toggle("is-active", b.dataset.market === st.market);
    });
  }

  function renderChartLegend(a) {
    var s = a.snap, market = a.market;
    var parts = [];
    function add(color, label, val) {
      if (val === null || val === undefined) return;
      parts.push('<span><i class="lg-dot" style="background:' + color + '"></i>' + label + " <b>" +
        (market === "KR" ? Math.round(val).toLocaleString("ko-KR") : Number(val).toFixed(2)) + "</b></span>");
    }
    if (ui.show.ma5) add("#f5b544", "MA5", s.ma5);
    if (ui.show.ma20) add("#6366f1", "MA20", s.ma20);
    if (ui.show.ma60) add("#22d3ee", "MA60", s.ma60);
    if (ui.show.ma120) add("#a78bfa", "MA120", s.ma120);
    if (ui.show.bb && s.bbUpper !== null) {
      parts.push('<span><i class="lg-dot" style="background:#8b9cff"></i>BB <b>' +
        (market === "KR" ? Math.round(s.bbLower).toLocaleString("ko-KR") : s.bbLower.toFixed(2)) + " ~ " +
        (market === "KR" ? Math.round(s.bbUpper).toLocaleString("ko-KR") : s.bbUpper.toFixed(2)) + "</b></span>");
    }
    parts.push('<span>RSI <b>' + (s.rsi === null ? "—" : s.rsi.toFixed(1)) + "</b></span>");
    parts.push('<span>' + t("chart.vol") + " <b>" + fmtVol(s.vol, market) + "</b></span>");
    parts.push('<span class="lg-sig"><b class="up">▲</b> ' + t("sig.buy") + ' <b class="down">▼</b> ' + t("sig.sell") + "</span>");
    parts.push('<span>' + t("chart.signalCount", { n: a.markers.length }) + "</span>");
    $("#chartLegend").innerHTML = parts.join("");
  }

  function renderSignalHistory(a) {
    var box = $("#signalHistory");
    if (!box) return;
    var n = a.candles.length;
    var recent = a.markers.filter(function (m) { return m.i >= n - 60; }).slice(-8).reverse();
    $("#historyPill").textContent = t("sig.historyCount", { n: recent.length });
    if (!recent.length) {
      box.innerHTML = '<div class="empty">' + t("sig.historyEmpty") + "</div>";
      return;
    }
    box.innerHTML = recent.map(function (m) {
      var c = a.candles[m.i];
      return '<div class="hist-row">' +
        '<span class="hist-date">' + esc(c.date.slice(5).replace("-", "/")) + "</span>" +
        '<span class="hist-badge ' + m.side + '">' + (m.side === "buy" ? "▲ " + t("sig.buy") : "▼ " + t("sig.sell")) + "</span>" +
        '<span class="hist-rule">' + esc(markerLabel(m)) + "</span>" +
        '<span class="hist-price">' + fmtPrice(c.close, a.market) + "</span>" +
        "</div>";
    }).join("");
  }

  function renderSignalPanel(a) {
    var tone = a.statusKey;
    var score = a.score;
    $("#signalScore").textContent = String(score);
    var status = $("#signalStatus");
    status.textContent = t("sig.status." + tone);
    status.className = "status-badge tone-" + tone;
    $("#signalSummary").textContent = t("sig.trend") + " " + a.parts.trend + " · " +
      t("sig.momentum") + " " + a.parts.momentum + " · " +
      t("sig.volatility") + " " + a.parts.volatility + " · " +
      t("sig.volume") + " " + a.parts.volume;

    var fill = $("#gaugeFill");
    var circ = 2 * Math.PI * 50;
    fill.style.strokeDasharray = String(circ);
    fill.style.strokeDashoffset = String(circ * (1 - score / 100));
    var color = tone === "strong" ? "var(--up)" : tone === "turn" ? "var(--accent-2)" : tone === "neutral" ? "var(--gold)" : "var(--down)";
    fill.style.stroke = color;

    var partMap = { trend: "Trend", momentum: "Momentum", volatility: "Volatility", volume: "Volume" };
    Object.keys(partMap).forEach(function (k) {
      var v = a.parts[k];
      var bar = $("#bar" + partMap[k]);
      var val = $("#val" + partMap[k]);
      if (bar) bar.style.width = Math.max(2, v) + "%";
      if (val) val.textContent = String(v);
    });

    /* recent signal tags (current rule state first, then recent events) */
    var tags = [];
    var nowKinds = (a.signals.now && a.signals.now.kinds) || [];
    nowKinds.slice(0, 3).forEach(function (k) {
      var side = (k === "MA_D" || k.slice(-2) === "_S") ? "sell" : "buy";
      tags.push('<span class="tag ' + side + '">' + (side === "buy" ? "▲" : "▼") + " " + markerLabel({ kind: k }) + "</span>");
    });
    (a.signals.recent || []).slice(-4).forEach(function (m) {
      tags.push('<span class="tag ' + m.side + '">' + (m.side === "buy" ? "▲" : "▼") + " " + markerLabel(m) + "</span>");
    });
    $("#markerTags").innerHTML = tags.length ? tags.join("") : '<span class="tag">' + t("sig.recentNone") + "</span>";

    /* snapshot */
    var s = a.snap, mk = a.market;
    function p(v) { return v === null || v === undefined ? "—" : (mk === "KR" ? Math.round(v).toLocaleString("ko-KR") : Number(v).toFixed(2)); }
    var rows = [
      ["RSI(14)", s.rsi === null ? "—" : s.rsi.toFixed(1)],
      ["MACD", s.hist === null ? "—" : (s.hist > 0 ? "+" : "") + s.hist.toFixed(2)],
      ["MA20", p(s.ma20)],
      ["MA60", p(s.ma60)],
      ["%B", s.pctB === null ? "—" : s.pctB.toFixed(2)],
      [t("sig.volume") + " ×", s.volRatio === null ? "—" : s.volRatio.toFixed(2) + "x"],
      ["ATR", s.atrPct.toFixed(1) + "%"],
      ["BB폭", s.bandWidth === null ? "—" : s.bandWidth.toFixed(1) + "%"]
    ];
    if (state.settings.lang === "en") rows[7][0] = "BB width";
    $("#snapGrid").innerHTML = rows.map(function (r) {
      return "<dt>" + esc(r[0]) + "</dt><dd>" + esc(r[1]) + "</dd>";
    }).join("");

    /* notes */
    var notes = [];
    a.notes.trend.slice(0, 3).forEach(function (n) { notes.push(noteText(n)); });
    a.notes.momentum.slice(0, 2).forEach(function (n) { notes.push(noteText(n)); });
    a.notes.volatility.slice(0, 1).forEach(function (n) { notes.push(noteText(n)); });
    a.notes.volume.slice(0, 1).forEach(function (n) { notes.push(noteText(n)); });
    $("#signalNotes").innerHTML = notes.slice(0, 7).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("");
  }

  function noteText(n) {
    var key = "note." + n[0];
    var txt = t(key);
    if (txt === key) return "";
    var v = n.length > 1 ? Number(n[1]) : null;
    var digits = Math.abs(v) >= 100 ? 0 : 1;
    return txt.replace("{v}", v === null ? "" : v.toFixed(digits));
  }

  /* ---------------- news ---------------- */
  function renderNews(stock, liveItems, liveLabel) {
    var box = $("#newsList");
    if (!box) return;
    var data = (liveItems && liveItems.length) ? { items: liveItems, live: true } : N.getNews(stock);
    $("#newsLabel").textContent = data.live ? (liveLabel || t("news.liveLabel")) : t("news.curated");
    if (!data.items.length) {
      box.innerHTML = '<li class="empty">' + t("news.empty") + "</li>";
      return;
    }
    box.innerHTML = data.items.map(function (it) {
      var cls = it.sentiment === "호재" ? "pos" : it.sentiment === "주의" ? "warn" : "neu";
      var sent = state.settings.lang === "en"
        ? (it.sentiment === "호재" ? "Positive" : it.sentiment === "주의" ? "Caution" : "Neutral")
        : it.sentiment;
      var titleHtml = (it.link && /^https?:\/\//i.test(it.link))
        ? '<a href="' + esc(it.link) + '" target="_blank" rel="noopener noreferrer">' + esc(it.title) + "</a>"
        : esc(it.title);
      var dateTxt = shortDate(it.date);
      return '<li class="news-item">' +
        '<div class="news-top">' +
          '<span class="sent ' + cls + '">' + esc(sent) + "</span>" +
          '<span class="news-src">' + esc(it.source) + "</span>" +
          '<span class="news-date">' + esc(dateTxt) + "</span>" +
        "</div>" +
        '<p class="news-title">' + titleHtml + "</p>" +
        (it.summary ? '<p class="news-sum">' + esc(it.summary) + "</p>" : "") +
        "</li>";
    }).join("");
  }

  /* ---------------- disclosures · impact analysis ---------------- */
  var KIND_LABEL = { ko: { 호재: "호재", 주의: "주의", 중립: "중립" }, en: { 호재: "Positive", 주의: "Caution", 중립: "Neutral" } };

  function kindLabel(kind) {
    return (KIND_LABEL[state.settings.lang] || KIND_LABEL.ko)[kind] || kind;
  }

  function scoreText(v) {
    if (!v) return "0.0";
    return (v > 0 ? "+" : "") + v.toFixed(1);
  }

  /* 올해 것이면 12/09, 예전 것이면 24/11/12 처럼 연도를 붙입니다. */
  function shortDate(iso) {
    if (!iso) return "";
    var y = String(new Date().getFullYear());
    if (iso.slice(0, 4) === y) return iso.slice(5, 7) + "/" + iso.slice(8, 10);
    return iso.slice(2, 4) + "/" + iso.slice(5, 7) + "/" + iso.slice(8, 10);
  }

  /* 같은 제목의 공시가 거래소 재공지로 여러 번 오는 경우가 있어 표시 전에 묶습니다. */
  function uniqueDisclosures(items) {
    var seen = {}, out = [];
    (items || []).forEach(function (it) {
      var key = String(it.title || "").replace(/\s+/g, "");
      if (!key || seen[key]) return;
      seen[key] = 1;
      out.push(it);
    });
    return out;
  }

  function renderDisclosures(stock, liveItems) {
    var box = $("#discList");
    if (!box || !D) return;
    var isLive = !!(liveItems && liveItems.length);
    var all = uniqueDisclosures(D.annotate(isLive ? liveItems : D.exampleDisclosures(stock)));
    var limit = 8;
    var items = ui.discExpanded ? all : all.slice(0, limit);
    var label = $("#discLabel");
    if (label) {
      if (isLive) {
        var when = "";
        try {
          when = new Date(ui.chart.liveAt || Date.now()).toLocaleTimeString(lang(), { hour: "2-digit", minute: "2-digit" });
        } catch (e) { when = ""; }
        label.textContent = t("disc.liveLabel", { time: when });
      } else {
        label.textContent = t("disc.curated");
      }
    }

    var sum = D.summarize(all);
    var alert = isLive && ui.chart.liveQuote && ui.chart.liveQuote.alert ? String(ui.chart.liveQuote.alert) : "";
    var head = '<div class="disc-sum-head">' +
      '<span class="disc-verdict ' + sum.tone + '">' + esc(t("disc.verdict." + sum.tone)) + "</span>" +
      '<span class="disc-sum-meta">' + esc(t("disc.sumMeta", { n: sum.count, pos: sum.pos, warn: sum.warn, neu: sum.neu })) + "</span>" +
      '<span class="disc-sum-score ' + sum.tone + '" title="' + esc(t("disc.recentAvg")) + '">' + scoreText(sum.recentAvg) + "</span>" +
      "</div>";
    if (alert) head += '<div class="disc-alert">⚠ ' + esc(t("disc.alert", { v: alert })) + "</div>";
    var total = sum.pos + sum.warn + sum.neu;
    if (total) {
      head += '<div class="disc-bar">' +
        '<i class="pos" style="width:' + (sum.pos / total * 100) + '%"></i>' +
        '<i class="warn" style="width:' + (sum.warn / total * 100) + '%"></i>' +
        '<i class="neu" style="width:' + (sum.neu / total * 100) + '%"></i>' +
        "</div>";
    }
    var sumBox = $("#discSummary");
    if (sumBox) sumBox.innerHTML = head;

    if (!items.length) {
      box.innerHTML = '<li class="empty">' + t("disc.empty") + "</li>";
      return;
    }

    var footerHtml = discFooter(all, items.length);

    box.innerHTML = items.map(function (it) {
      var im = it.impact;
      var cls = im.score > 0.2 ? "pos" : im.score < -0.2 ? "warn" : "neu";
      var dateTxt = shortDate(it.date);
      var titleHtml = (it.link && /^https?:\/\//i.test(it.link))
        ? '<a href="' + esc(it.link) + '" target="_blank" rel="noopener noreferrer">' + esc(it.title) + "</a>"
        : esc(it.title);

      var reason = state.settings.lang === "en" ? t("disc.enReason") : im.reason;
      var exampleTag = it.example ? '<span class="disc-example">' + esc(t("disc.exampleBadge")) + "</span>" : "";
      return '<li class="disc-item ' + cls + '">' +
        '<div class="disc-top">' +
          '<span class="sent ' + cls + '">' + esc(kindLabel(im.kind)) + "</span>" +
          '<span class="disc-tag">' + esc(im.tag) + "</span>" +
          exampleTag +
          '<span class="disc-date">' + esc(dateTxt) + "</span>" +
        "</div>" +
        '<p class="disc-title">' + titleHtml + "</p>" +
        '<p class="disc-reason">' + esc(reason) + "</p>" +
        "</li>";
    }).join("") + footerHtml;
  }

  function discFooter(all, shown) {
    var parts = "";
    if (all.length > shown) {
      parts += '<li class="disc-more-row"><button type="button" class="link-btn" data-disc-more="1">' +
        esc(t("disc.more", { n: all.length - shown })) + "</button></li>";
    } else if (ui.discExpanded && all.length > 8) {
      parts += '<li class="disc-more-row"><button type="button" class="link-btn" data-disc-more="0">' +
        esc(t("disc.less")) + "</button></li>";
    }
    var link = all.length && all[0].link && /^https?:\/\//i.test(all[0].link) ? all[0].link : "";
    if (link) {
      var label = (all[0].source || "").indexOf("SEC") >= 0 ? t("disc.sourceSec") : t("disc.sourceNaver");
      parts += '<li class="disc-more-row"><a class="link-btn" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + " ↗</a></li>";
    }
    return parts;
  }

  /* ---------------- realtime server (Cloudflare Worker) ---------------- */
  function workerBase() {
    var s = S.getSettings();
    if (!s || s.workerOff) return "";
    return s.workerUrl ? s.workerUrl : "";
  }

  function setWorkerStatus(msg, isErr) {
    var el = $("#workerStatus");
    if (!el) return;
    el.textContent = msg;
    el.className = "hint small" + (isErr ? " warn" : "");
  }

  function liveStatusText() {
    if (!ui.chart.liveAt) return "";
    var when = "";
    try {
      when = new Date(ui.chart.liveAt).toLocaleTimeString(lang(), { hour: "2-digit", minute: "2-digit" });
    } catch (e) { when = ""; }
    return t("worker.statusLive", { time: when, ms: ui.chart.liveMs || "—" });
  }

  function setLiveBusy(busy) {
    ui.chart.liveBusy = busy;
    if ($("#discLiveBtn")) $("#discLiveBtn").disabled = busy;
    if ($("#liveBtn")) $("#liveBtn").disabled = busy;
    if ($("#newsLiveBtn")) $("#newsLiveBtn").disabled = busy;
  }

  function fetchLiveAll(opts) {
    opts = opts || {};
    var base = workerBase();
    var a = currentAnalysis();
    var st = a.stock || M.getStock(ui.chart.code, ui.chart.market);
    if (!base) {
      if (!opts.silent) toast(t("worker.needUrl"), true);
      return;
    }
    if (ui.chart.liveBusy) return;
    var code = st.code, market = st.market;
    setLiveBusy(true);
    if (!opts.silent) setWorkerStatus(t("worker.statusTesting"));
    D.fetchLive(base, st, function (err, data) {
      setLiveBusy(false);
      if (ui.chart.code !== code || ui.chart.market !== market) return;
      if (err) {
        if (!opts.silent) toast(t("worker.fail", { msg: err.message || "error" }), true);
        setWorkerStatus(t("worker.fail", { msg: err.message || "error" }), true);
        return;
      }
      if (data.candles && data.candles.length >= 60) {
        ui.chart.liveCandles = data.candles;
        ui.chart.liveCode = code;
      }
      ui.chart.liveQuote = data.quote;
      ui.chart.liveNews = data.news && data.news.length ? data.news : null;
      ui.chart.liveDisc = data.disclosures && data.disclosures.length ? data.disclosures : null;
      ui.chart.liveAt = data.fetchedAt;
      ui.chart.liveMs = data.elapsedMs;
      refreshChart();
      renderNews(st, ui.chart.liveNews, t("news.liveWorker"));
      renderDisclosures(st, ui.chart.liveDisc);
      setSideDataNote(true);
      setWorkerStatus(liveStatusText());
      if (!opts.silent) toast(t("worker.ok", { ms: data.elapsedMs || "—" }));
    });
  }

  function setSideDataNote(isLive) {
    var el = $("#sideDataNote");
    if (!el) return;
    el.setAttribute("data-i18n", isLive ? "side.dataLive" : "side.dataNote");
    el.textContent = isLive ? t("side.dataLive") : t("side.dataNote");
  }

  function clearLiveData() {
    ui.chart.liveCandles = null;
    ui.chart.liveCode = null;
    ui.chart.liveNews = null;
    ui.chart.liveDisc = null;
    ui.chart.liveQuote = null;
    ui.chart.liveAt = null;
    ui.chart.liveMs = null;
    if ($("#workerStatus")) {
      var base = workerBase();
      setWorkerStatus(base ? t("worker.statusSet", { url: base }) : t("worker.statusOff"));
    }
    setSideDataNote(false);
  }

  /* ---------------- stock selection ---------------- */
  var MAX_SUGGEST = 12;
  var suggestCursor = -1;
  var stockIndexCache = null;

  function renderStockChips() {
    var list = ui.chart.market === "KR" ? KR_POPULAR : US_POPULAR;
    $("#stockChips").innerHTML = list.map(function (code) {
      var st = M.getStock(code, ui.chart.market);
      return '<button type="button" class="stock-chip" data-code="' + st.code + '" data-market="' + st.market + '">' +
        esc(st.market === "KR" ? st.name : st.code) +
        (st.market === "KR" ? '<small>' + st.code + "</small>" : '<small>' + esc(st.name) + "</small>") +
        "</button>";
    }).join("");
  }

  function selectStock(code, market, opts) {
    opts = opts || {};
    code = String(code || "").trim();
    if (!code) return;
    var st = M.getStock(code, market || ui.chart.market);
    ui.chart.code = st.code;
    ui.chart.market = st.market;
    clearLiveData();
    if (market && market !== st.market) {
      ui.chart.market = st.market;
    }
    renderStockChips();
    refreshChart();
    renderNews(st, null);
    renderDisclosures(st, null);
    hideSuggest();
    if (!opts.silent) {
      var inp = $("#stockSearch");
      if (inp) {
        inp.value = st.market === "KR" ? st.name + " (" + st.code + ")" : st.code;
        inp.blur();
      }
    }
    /* a live server is configured → pull live quote / candles / news / filings */
    if (!opts.noLive && workerBase()) fetchLiveAll({ silent: true });
  }

  /* ---- unified KOSPI/KOSDAQ + US search index ---- */
  function normQuery(s) { return String(s || "").toLowerCase().replace(/\s+/g, ""); }

  function stockIndex() {
    if (stockIndexCache) return stockIndexCache;
    var out = [];
    var seen = {};
    var krx = (typeof M.krxIndex === "function" ? M.krxIndex() : {}) || {};
    function push(code, name, market, board, en) {
      if (!code || seen[code]) return;
      seen[code] = 1;
      out.push({ code: code, name: name || code, en: en || "", market: market, board: board });
    }
    M.UNIVERSE.forEach(function (u) {
      push(u.code, u.name, u.market, u.market === "KR" ? ((krx[u.code] || {}).board || "KOSPI/KOSDAQ") : "US", u.en);
    });
    var list = (window.KRX_STOCKS || []);
    for (var i = 0; i < list.length; i++) {
      var row = list[i];
      push(row[0], row[1], "KR", (krx[row[0]] || {}).board || "KOSPI", "");
    }
    stockIndexCache = out;
    return out;
  }

  function matchScore(rawQuery, item) {
    var q = normQuery(rawQuery);
    if (!q) return 0;
    var name = normQuery(item.name);
    var en = normQuery(item.en);
    var code = String(item.code).toLowerCase();
    if (code === q) return 100;
    if (name === q) return 99;
    if (en && en === q) return 98;
    if (name.indexOf(q) === 0) return 94 - Math.min(6, name.length - q.length);
    if (en && en.indexOf(q) === 0) return 88;
    if (name.indexOf(q) > 0) return 76 - Math.min(8, name.indexOf(q));
    if (en && en.indexOf(q) > 0) return 64;
    if (code.indexOf(q) === 0) return q.length >= 2 ? 82 : 40;
    if (code.indexOf(q) > 0) return 30;
    return 0;
  }

  function findStocks(rawQuery) {
    var q = String(rawQuery || "").trim();
    if (!q) return [];
    var scored = [];
    stockIndex().forEach(function (it) {
      var s = matchScore(q, it);
      if (s > 0) scored.push({ it: it, s: s });
    });
    scored.sort(function (a, b) {
      return b.s - a.s || a.it.name.length - b.it.name.length || (a.it.code < b.it.code ? -1 : 1);
    });
    return scored.map(function (x) { return x.it; });
  }

  /* strip a trailing "(005930)" so a picked label can be searched again */
  function cleanQuery(raw) {
    var s = String(raw || "").trim();
    var m = s.match(/\(([0-9A-Za-z.\-]{1,10})\)\s*$/);
    if (m) return m[1];
    return s;
  }

  function hl(text, q) {
    var src = String(text == null ? "" : text);
    var needle = String(q || "").trim();
    if (!needle) return esc(src);
    var i = src.toLowerCase().indexOf(needle.toLowerCase());
    if (i < 0) return esc(src);
    return esc(src.slice(0, i)) + "<mark>" + esc(src.slice(i, i + needle.length)) + "</mark>" +
      esc(src.slice(i + needle.length));
  }

  function suggestItems() { return $$("#stockSuggest .ss-item"); }

  function hideSuggest() {
    var box = $("#stockSuggest");
    var inp = $("#stockSearch");
    suggestCursor = -1;
    if (box) { box.hidden = true; box.innerHTML = ""; }
    if (inp) inp.setAttribute("aria-expanded", "false");
  }

  function renderSuggest() {
    var box = $("#stockSuggest");
    var inp = $("#stockSearch");
    if (!box || !inp) return;
    var q = inp.value.trim();
    if (!q) { hideSuggest(); return; }
    var items = findStocks(cleanQuery(q)).slice(0, MAX_SUGGEST);
    suggestCursor = -1;
    if (!items.length) {
      box.innerHTML = '<li class="ss-empty">' + esc(t("chart.suggestEmpty")) + "</li>";
      box.hidden = false;
      inp.setAttribute("aria-expanded", "true");
      return;
    }
    box.innerHTML = items.map(function (it, i) {
      var main = it.market === "KR" ? it.name : it.code;
      var sub = it.market === "KR" ? it.code : (it.name || "");
      return '<li class="ss-item" role="option" id="ssOpt' + i + '" data-code="' + esc(it.code) +
        '" data-market="' + esc(it.market) + '" data-idx="' + i + '">' +
        '<span class="ss-name">' + hl(main, cleanQuery(q)) + "</span>" +
        '<span class="ss-code">' + esc(sub) + "</span>" +
        '<span class="ss-board">' + esc(it.board || (it.market === "KR" ? "KOSPI/KOSDAQ" : "US")) + "</span>" +
        "</li>";
    }).join("");
    box.hidden = false;
    inp.setAttribute("aria-expanded", "true");
  }

  function moveSuggestCursor(dir) {
    var items = suggestItems();
    if (!items.length) return;
    suggestCursor = (suggestCursor + dir + items.length) % items.length;
    items.forEach(function (el, i) { el.classList.toggle("is-cursor", i === suggestCursor); });
    var cur = items[suggestCursor];
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
    var inp = $("#stockSearch");
    if (inp) inp.setAttribute("aria-activedescendant", "ssOpt" + suggestCursor);
  }

  function pickSuggest(code, market) {
    if (!code) return;
    selectStock(code, market);
  }

  function searchStock() {
    var raw = String($("#stockSearch").value || "").trim();
    if (!raw) { hideSuggest(); return; }
    var q = cleanQuery(raw);
    var hits = findStocks(q);
    if (hits.length) {
      var exact = hits.filter(function (h) { return h.code.toLowerCase() === q.toLowerCase() || normQuery(h.name) === normQuery(q) || (h.en && normQuery(h.en) === normQuery(q)); })[0];
      var pick = exact || hits[0];
      selectStock(pick.code, pick.market);
      return;
    }
    /* not in the index: still open a 6-digit KR code or a US symbol series */
    if (/^[0-9]{6}$/.test(q)) { selectStock(q, "KR"); return; }
    if (/^[A-Za-z.\-]{1,6}$/.test(q)) { selectStock(q.toUpperCase(), "US"); return; }
    hideSuggest();
    toast(t("chart.notFound"), true);
  }

  /* ---------------- dashboard ---------------- */
  function filteredTrades() {
    var list = S.getTrades();
    var q = ui.search.trim().toLowerCase();
    if (q) {
      list = list.filter(function (tr) {
        return [tr.ticker, tr.setup, t("setup." + tr.setup), tr.notes, t("emo." + tr.emotion), tr.date]
          .join(" ").toLowerCase().indexOf(q) !== -1;
      });
    }
    if (ui.side !== "all") list = list.filter(function (tr) { return tr.side === ui.side; });
    if (ui.result === "open") list = list.filter(function (tr) { return !S.isClosed(tr); });
    if (ui.result === "win") list = list.filter(function (tr) { return S.isClosed(tr) && S.netPnl(tr) > 0; });
    if (ui.result === "loss") list = list.filter(function (tr) { return S.isClosed(tr) && S.netPnl(tr) < 0; });
    if (ui.setup !== "all") list = list.filter(function (tr) { return tr.setup === ui.setup; });

    var sorters = {
      "date-desc": function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; },
      "date-asc": function (a, b) { return a.date > b.date ? 1 : a.date < b.date ? -1 : 0; },
      "pnl-desc": function (a, b) { return S.netPnl(b) - S.netPnl(a); },
      "pnl-asc": function (a, b) { return S.netPnl(a) - S.netPnl(b); },
      "r-desc": function (a, b) { return (S.rMultiple(b) || -99) - (S.rMultiple(a) || -99); }
    };
    list.sort(sorters[ui.sort] || sorters["date-desc"]);
    return list;
  }

  function renderKpis() {
    var all = S.getTrades();
    var st = S.computeStats(all);

    $("#kpiNet").textContent = fmtMoney(st.net, { plus: st.net > 0 });
    $("#kpiNet").className = "kpi-value " + pnlClass(st.net);
    var thisMonthKey = S.todayISO().slice(0, 7);
    var monthNet = all.filter(S.isClosed).reduce(function (acc, tr) {
      return tr.date.slice(0, 7) === thisMonthKey ? acc + S.netPnl(tr) : acc;
    }, 0);
    $("#kpiNetSub").innerHTML = t("label.thisMonth") + ' <b class="' + pnlClass(monthNet) + '">' +
      fmtMoney(monthNet, { plus: monthNet > 0 }) + "</b>";

    $("#kpiWin").textContent = st.winRate === null ? "—" : st.winRate.toFixed(1) + "%";
    $("#kpiWin").className = "kpi-value";
    $("#kpiWinSub").textContent = st.closedCount
      ? st.wins + "W · " + st.losses + "L" + (st.breakEven ? " · " + st.breakEven + "BE" : "")
      : t("unit.trades", { n: st.total });

    $("#kpiPF").textContent = st.profitFactor === null ? "—" : (isFinite(st.profitFactor) ? st.profitFactor.toFixed(2) : "∞");
    $("#kpiPF").className = "kpi-value";
    $("#kpiPFSub").textContent = st.grossLoss > 0
      ? fmtCompact(st.grossProfit) + " / " + fmtCompact(st.grossLoss)
      : t("unit.closed", { n: st.closedCount });

    $("#kpiR").textContent = st.avgR === null ? "—" : st.avgR.toFixed(2) + "R";
    $("#kpiR").className = "kpi-value " + (st.avgR === null ? "" : pnlClass(st.avgR));
    $("#kpiRSub").textContent = t("label.rRecorded") + " · " + st.rCount;

    var nc = $("#navTradeCount");
    if (nc) nc.textContent = String(st.total);
  }

  function renderCharts() {
    var monthly = S.monthlySeries(null, 6, state.settings.lang);
    var monthSum = monthly.reduce(function (a, m) { return a + m.value; }, 0);
    C.bars($("#monthlyChart"), monthly, {
      fmt: function (v) { return fmtCompact(v); },
      emptyText: t("chart.noData"),
      ariaLabel: t("dash.monthly")
    });
    $("#monthlyPill").textContent = monthSum ? fmtCompact(monthSum) : "—";
    $("#monthlyPill").className = "pill " + (monthSum >= 0 ? "up" : "down");

    var eq = S.equitySeries();
    C.line($("#equityChart"), eq, {
      fmt: function (v) { return fmtCompact(v); },
      emptyText: t("chart.noData"),
      ariaLabel: t("dash.equity")
    });
    var last = eq[eq.length - 1];
    $("#equityPill").textContent = eq.length > 1 ? fmtCompact(last.value) : "—";
    $("#equityPill").className = "pill " + (last.value >= 0 ? "up" : "down");
  }

  function renderSignalStrip() {
    var box = $("#signalStrip");
    if (!box) return;
    var top = M.topSignals(5, "all", signals());
    box.innerHTML = top.map(function (a) {
      var st = a.stock;
      var sig = a.signals.latest;
      var sigTxt = sig === "buy" ? t("sig.buy") : sig === "sell" ? t("sig.sell") : "—";
      return '<button type="button" class="sig-card" data-code="' + st.code + '" data-market="' + st.market + '">' +
        '<div class="sig-card-top"><strong>' + esc(st.market === "KR" ? st.name : st.code) + "</strong>" +
          '<span class="mkt-tag ' + st.market.toLowerCase() + '">' + st.market + "</span></div>" +
        '<div class="sig-card-price"><b>' + fmtPrice(a.snap.price, st.market) + "</b>" +
          '<span class="' + pnlClass(a.snap.changePct) + '">' + fmtPct(a.snap.changePct) + "</span></div>" +
        '<div class="sig-card-foot">' +
          '<span class="score-bar"><i style="width:' + a.score + '%"></i></span>' +
          '<span class="score-num">' + a.score + "</span>" +
          '<span class="mini-sig ' + (sig || "none") + '">' + sigTxt + "</span>" +
        "</div>" +
        "</button>";
    }).join("");
  }

  function tradeRowHtml(tr, compact) {
    var closed = S.isClosed(tr);
    var pnl = S.netPnl(tr);
    var r = S.rMultiple(tr);
    var setupLabel = tr.setup ? t("setup." + tr.setup) : "";
    var sideTag = '<span class="tag side-' + tr.side + '">' + t(tr.side === "short" ? "trades.short" : "trades.long") + "</span>";
    var openTag = closed ? "" : '<span class="tag open">' + t("trades.open") + "</span>";
    var tags = sideTag + (setupLabel ? '<span class="tag">' + esc(setupLabel) + "</span>" : "") + openTag;

    if (compact) {
      return '<div class="recent-row" data-id="' + tr.id + '">' +
        '<span class="row-date">' + esc(S.shortDate(tr.date)) + "</span>" +
        '<span class="row-ticker"><strong>' + esc(tr.ticker) + '</strong><span class="tag-line">' + tags + "</span></span>" +
        '<span class="row-pnl ' + (closed ? pnlClass(pnl) : "muted") + '">' + (closed ? pnlText(pnl) : "—") + "</span>" +
        "</div>";
    }

    return '<div class="trade-row" data-id="' + tr.id + '">' +
      '<span class="row-date">' + esc(tr.date) + "</span>" +
      '<span class="row-ticker"><strong>' + esc(tr.ticker) + '</strong><span class="tag-line">' + tags + "</span></span>" +
      '<span class="row-prices"><span>' + fmtMoney(tr.entry) + "</span><span>" +
        (closed ? fmtMoney(tr.exit) : "—") + "</span></span>" +
      '<span class="row-qty">' + fmtNum(tr.shares, tr.shares % 1 ? 2 : 0) + "</span>" +
      '<span class="row-pnl ' + (closed ? pnlClass(pnl) : "muted") + '">' + (closed ? pnlText(pnl) : "—") + "</span>" +
      '<span class="row-r ' + (r === null ? "muted" : pnlClass(r)) + '">' + (r === null ? "—" : r.toFixed(2) + "R") + "</span>" +
      '<span class="row-actions">' +
        '<button type="button" data-edit="' + tr.id + '" title="Edit">✎</button>' +
        '<button type="button" class="del" data-del="' + tr.id + '" title="Delete">🗑</button>' +
      "</span>" +
      "</div>";
  }

  function renderRecent() {
    var list = S.getTrades().slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 5);
    var box = $("#recentList");
    box.innerHTML = list.length
      ? list.map(function (tr) { return tradeRowHtml(tr, true); }).join("")
      : '<div class="empty">' + t("trades.empty") + "</div>";
  }

  function renderTopStats() {
    var st = S.computeStats();
    var rows = [
      [t("label.closed"), String(st.closedCount)],
      [t("label.openPos"), String(st.openCount)],
      [t("label.avgWin"), st.avgWin === null ? "—" : fmtMoney(st.avgWin)],
      [t("label.avgLoss"), st.avgLoss === null ? "—" : fmtMoney(-st.avgLoss)],
      [t("label.expectancy"), st.expectancy === null ? "—" : fmtMoney(st.expectancy, { plus: st.expectancy > 0 })],
      [t("label.fees"), fmtMoney(st.totalFees)],
      [t("label.best"), st.best ? esc(st.best.ticker) + " " + fmtMoney(st.best.pnl, { plus: true }) : "—"],
      [t("label.worst"), st.worst ? esc(st.worst.ticker) + " " + fmtMoney(st.worst.pnl) : "—"]
    ];
    $("#statList").innerHTML = rows.map(function (r) {
      return "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>";
    }).join("");
  }

  /* ---------------- trade list ---------------- */
  function setupOptions(includeAll) {
    var opts = includeAll ? ['<option value="all">' + t("setup.all") + "</option>"] : [];
    SETUPS.forEach(function (k) {
      opts.push('<option value="' + k + '">' + t("setup." + k) + "</option>");
    });
    return opts.join("");
  }

  function fillSetupFilter() {
    var sel = $("#filterSetup");
    var prev = ui.setup;
    sel.innerHTML = setupOptions(true);
    sel.value = prev;
    if (!sel.value) { sel.value = "all"; ui.setup = "all"; }
  }

  function renderTradeList() {
    var list = filteredTrades();
    var st = S.computeStats(list);
    var box = $("#tradeList");
    box.innerHTML = list.length
      ? list.map(function (tr) { return tradeRowHtml(tr, false); }).join("")
      : '<div class="empty">' + t("trades.empty") + "</div>";
    $("#tradeCountLabel").textContent = t("unit.trades", { n: list.length }) +
      " · " + t("kpi.net") + " " + fmtMoney(st.net, { plus: st.net > 0 }) +
      (st.closedCount ? " · " + t("kpi.winrate") + " " + st.winRate.toFixed(0) + "%" : "");
  }

  /* ---------------- screener ---------------- */
  function customFilters() {
    var c = ui.scr.custom;
    return {
      minRsi: c.minRsi, maxRsi: c.maxRsi, ma20: c.ma20, ma60: c.ma60,
      minVolRatio: c.minVolRatio, minScore: c.minScore, minChange: c.minChange,
      golden: c.golden, bbLower: c.bbLower, signal: c.signal
    };
  }

  function presetCount(id, market) {
    return M.runScreener({ market: market, preset: id, custom: {}, cfg: signals() }).length;
  }

  function renderPresets() {
    var row = $("#presetRow");
    row.innerHTML = M.PRESETS.map(function (p) {
      var cnt = presetCount(p.id, ui.scr.market);
      return '<button type="button" class="preset' + (ui.scr.preset === p.id ? " is-active" : "") +
        '" data-preset="' + p.id + '">' + esc(p.label) + '<span class="cnt">' + cnt + "</span></button>";
    }).join("");
  }

  function renderFormulas() {
    var list = S.getFormulas();
    var block = $("#savedBlock");
    var box = $("#savedFormulas");
    if (!list.length) { block.hidden = true; box.innerHTML = ""; return; }
    block.hidden = false;
    box.innerHTML = list.map(function (f) {
      return '<span class="formula-chip' + (ui.scr.formula === f.id ? " is-active" : "") + '">' +
        '<button type="button" class="run" data-formula="' + f.id + '" title="' + esc(t("scr.formulaApplied", { name: f.name })) + '">' +
        "★ " + esc(f.name) + "</button>" +
        '<button type="button" class="del" data-del-formula="' + f.id + '" aria-label="Delete">✕</button>' +
        "</span>";
    }).join("");
  }

  function signalBadgeHtml(sig) {
    if (sig === "buy") return '<span class="signal-badge buy">▲ ' + t("scr.buy") + "</span>";
    if (sig === "sell") return '<span class="signal-badge sell">▼ ' + t("scr.sell") + "</span>";
    if (sig === "mixed") return '<span class="signal-badge">' + t("sig.mixed") + "</span>";
    return '<span class="signal-badge">—</span>';
  }

  function renderScreener() {
    renderPresets();
    renderFormulas();
    renderCfgChips();

    var market = ui.scr.market;
    var rows = M.runScreener({ market: market, preset: ui.scr.preset, custom: customFilters(), cfg: signals() });
    var total = M.UNIVERSE.filter(function (u) { return market === "all" || u.market === market; }).length;

    $("#scrSummary").textContent = t("scr.found", { n: rows.length, total: total });
    $("#scrCount").textContent = String(rows.length);

    var buys = rows.filter(function (a) { return a.signals.latest === "buy"; }).length;
    var sells = rows.filter(function (a) { return a.signals.latest === "sell"; }).length;
    $("#scrSignalSummary").textContent = t("scr.sigSummary", { b: buys, s: sells });

    var body = $("#scrBody");
    body.innerHTML = rows.map(function (a) {
      var st = a.stock;
      var matched = (a.matched || []).map(function (k) {
        var p = M.PRESETS.filter(function (x) { return x.id === k; })[0];
        var label = p ? p.label.split(" (")[0] : k;
        return '<span class="tag">' + esc(label) + "</span>";
      }).join("");
      return '<div class="scr-row" data-code="' + st.code + '" data-market="' + st.market + '">' +
        '<div class="scr-ticker"><strong>' + esc(st.market === "KR" ? st.name : (st.en || st.code)) + "</strong><small>" + esc(st.code) + "</small></div>" +
        '<span class="mkt-tag ' + st.market.toLowerCase() + '">' + st.market + "</span>" +
        '<span class="scr-price">' + fmtPrice(a.snap.price, st.market) + "</span>" +
        '<span class="scr-chg ' + pnlClass(a.snap.changePct) + '">' + fmtPct(a.snap.changePct) + "</span>" +
        '<span class="scr-rsi">' + (a.snap.rsi === null ? "—" : a.snap.rsi.toFixed(1)) + "</span>" +
        '<span class="scr-score"><b>' + a.score + "</b></span>" +
        '<span class="scr-signal">' + signalBadgeHtml(a.signals.latest) + "</span>" +
        '<span class="match-tags">' + (matched || '<span class="tag">—</span>') + "</span>" +
        "</div>";
    }).join("");

    $("#scrEmpty").hidden = rows.length > 0;
  }

  function readCustomInputs() {
    ui.scr.custom = {
      minRsi: $("#cfMinRsi").value,
      maxRsi: $("#cfMaxRsi").value,
      ma20: $("#cfMa20").value,
      ma60: $("#cfMa60").value,
      minVolRatio: $("#cfMinVol").value,
      minScore: $("#cfMinScore").value,
      minChange: $("#cfMinChange").value,
      golden: $("#cfGolden").checked,
      bbLower: $("#cfBB").checked,
      signal: $("#cfSignal").value
    };
  }

  function fillCustom(i) {
    i = i || ui.scr.custom;
    $("#cfMinRsi").value = i.minRsi || "";
    $("#cfMaxRsi").value = i.maxRsi || "";
    $("#cfMa20").value = i.ma20 || "any";
    $("#cfMa60").value = i.ma60 || "any";
    $("#cfMinVol").value = i.minVolRatio || "";
    $("#cfMinScore").value = i.minScore || "";
    $("#cfMinChange").value = i.minChange || "";
    $("#cfSignal").value = i.signal || "any";
    $("#cfGolden").checked = !!i.golden;
    $("#cfBB").checked = !!i.bbLower;
  }

  var EMPTY_CUSTOM = function () {
    return { minRsi: "", maxRsi: "", ma20: "any", ma60: "any", minVolRatio: "", minScore: "", minChange: "", golden: false, bbLower: false, signal: "any" };
  };

  /* reset only the condition fields (keeps the active preset) */
  function resetCustomFields() {
    ui.scr.custom = EMPTY_CUSTOM();
    fillCustom();
    renderScreener();
  }

  /* full reset: conditions + preset + formula name */
  function resetCustom(keepName) {
    ui.scr.custom = EMPTY_CUSTOM();
    ui.scr.preset = "none";
    ui.scr.formula = null;
    fillCustom();
    if (!keepName) $("#cfName").value = "";
    renderScreener();
  }

  function saveFormula() {
    var name = String($("#cfName").value || "").trim();
    if (!name) { toast(t("scr.formulaNameRequired"), true); $("#cfName").focus(); return; }
    readCustomInputs();
    var existing = S.getFormulas().filter(function (f) { return f.name === name; })[0];
    var f = S.saveFormula({
      id: existing ? existing.id : null,
      name: name,
      market: ui.scr.market,
      preset: ui.scr.preset,
      custom: ui.scr.custom
    });
    if (!f) return;
    ui.scr.formula = f.id;
    state = S.getState();
    renderFormulas();
    toast(t("scr.formulaSaved", { name: f.name }));
  }

  function applyFormula(id) {
    var f = S.getFormulas().filter(function (x) { return x.id === id; })[0];
    if (!f) return;
    ui.scr.formula = f.id;
    ui.scr.market = f.market || "all";
    ui.scr.preset = f.preset || "none";
    ui.scr.custom = Object.assign(EMPTY_CUSTOM(), f.custom || {});
    $$("#scrMarket button").forEach(function (b) { b.classList.toggle("is-active", b.dataset.market === ui.scr.market); });
    $("#cfName").value = f.name;
    fillCustom(ui.scr.custom);
    renderScreener();
    toast(t("scr.formulaApplied", { name: f.name }));
  }

  function deleteFormula(id) {
    if (!confirm(t("confirm.formula"))) return;
    S.deleteFormula(id);
    state = S.getState();
    if (ui.scr.formula === id) ui.scr.formula = null;
    renderFormulas();
    toast(t("scr.formulaDeleted"));
  }

  /* ---------------- settings ---------------- */
  function renderSettings() {
    $("#planPill").textContent = S.isPro() ? t("plan.pro") : t("plan.free");
    $("#versionLabel").textContent = "v" + S.VERSION;
    var bytes = 0;
    try { bytes = ((localStorage.getItem(S.KEY) || "") + "").length; } catch (e) { bytes = 0; }
    var when = state.updatedAt ? new Date(state.updatedAt) : null;
    var whenStr = when ? when.toLocaleString(lang(), { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
    $("#storageInfo").textContent = t("storage.used", { kb: (bytes / 1024).toFixed(1), when: whenStr });

    var wi = $("#workerUrlInput");
    if (wi && document.activeElement !== wi) wi.value = state.settings.workerUrl || "";
    if (ui.chart.liveAt) setWorkerStatus(liveStatusText());
    else if (state.settings.workerUrl) setWorkerStatus(t("worker.statusSet", { url: state.settings.workerUrl }));
    else setWorkerStatus(t("worker.statusOff"));
  }

  function renderAll() {
    renderKpis();
    renderCharts();
    renderRecent();
    renderTopStats();
    fillSetupFilter();
    renderTradeList();
    renderSettings();
    renderSignalStrip();
    renderCfgChips();
    renderScreener();
    if (chart) refreshChart();
    var curStock = M.getStock(ui.chart.code, ui.chart.market);
    renderNews(curStock, ui.chart.liveNews, t("news.liveWorker"));
    renderDisclosures(curStock, ui.chart.liveDisc);
    var hasTrades = S.getTrades().length > 0;
    $("#dashEmpty").hidden = hasTrades;
    var nc = $("#navTradeCount");
    if (nc) nc.textContent = String(S.getTrades().length);
  }

  /* ---------------- trade modal ---------------- */
  function fillFormSelects() {
    $("#fSetup").innerHTML = '<option value="">—</option>' + setupOptions(false);
    $("#fEmotion").innerHTML = '<option value="">—</option>' + EMOTIONS.map(function (k) {
      return '<option value="' + k + '">' + t("emo." + k) + "</option>";
    }).join("");
  }

  function openTradeModal(id, prefill) {
    ui.editingId = id || null;
    fillFormSelects();
    var tr = id ? S.getTrades().filter(function (x) { return x.id === id; })[0] : null;

    $("#modalTitle").textContent = tr ? t("form.titleEdit") : t("form.titleNew");
    $("#fId").value = tr ? tr.id : "";
    $("#fDate").value = tr ? tr.date : S.todayISO();
    $("#fTicker").value = tr ? tr.ticker : (prefill && prefill.ticker ? prefill.ticker : "");
    $("#fEntry").value = tr ? tr.entry : (prefill && prefill.entry ? prefill.entry : "");
    $("#fExit").value = tr && tr.exit !== null ? tr.exit : "";
    $("#fStop").value = tr && tr.stop !== null ? tr.stop : "";
    $("#fShares").value = tr ? tr.shares : "";
    $("#fFees").value = tr ? tr.fees : 0;
    $("#fSetup").value = tr ? tr.setup : "";
    $("#fEmotion").value = tr ? tr.emotion : "";
    $("#fNotes").value = tr ? tr.notes : (prefill && prefill.notes ? prefill.notes : "");
    $("#fExit").setAttribute("placeholder", t("form.exitPh"));
    ui.formSide = tr ? tr.side : "long";
    $$("#fSide button").forEach(function (b) { b.classList.toggle("is-active", b.dataset.side === ui.formSide); });
    $("#deleteTradeBtn").hidden = !tr;
    updateModalPreview();
    openModal("tradeModal");
    setTimeout(function () {
      var ae = document.activeElement;
      if (!ae || ae === document.body || ae === document.documentElement) {
        (prefill && prefill.entry ? $("#fShares") : $("#fTicker")).focus();
      }
    }, 60);
  }

  function readForm() {
    var exitRaw = $("#fExit").value.trim();
    var stopRaw = $("#fStop").value.trim();
    return {
      date: $("#fDate").value || S.todayISO(),
      ticker: $("#fTicker").value.trim(),
      side: ui.formSide,
      entry: Number($("#fEntry").value),
      exit: exitRaw === "" ? null : Number(exitRaw),
      stop: stopRaw === "" ? null : Number(stopRaw),
      shares: Number($("#fShares").value),
      fees: Number($("#fFees").value || 0),
      setup: $("#fSetup").value,
      emotion: $("#fEmotion").value,
      notes: $("#fNotes").value.trim()
    };
  }

  function updateModalPreview() {
    var d = readForm();
    var box = $("#modalPreview");
    if (!d.entry && !d.shares) { box.innerHTML = ""; return; }
    var closed = d.exit !== null && isFinite(d.exit);
    var dir = d.side === "short" ? -1 : 1;
    var gross = closed ? (d.exit - d.entry) * d.shares * dir : 0;
    var net = closed ? gross - (d.fees || 0) : 0;
    var risk = (d.stop !== null && isFinite(d.stop)) ? Math.abs(d.entry - d.stop) * d.shares : null;
    var r = closed && risk ? net / risk : null;

    box.innerHTML = closed
      ? "<span>" + t("kpi.net") + ' <b class="' + pnlClass(net) + '">' + pnlText(net) + "</b></span>" +
        (r !== null ? "<span>R <b class=\"" + pnlClass(r) + '">' + r.toFixed(2) + "R</b></span>" : "") +
        (risk ? "<span>" + t("calc.maxLoss") + " " + fmtMoney(risk) + "</span>" : "")
      : "<span>" + t("trades.open") + (risk ? " · " + t("calc.maxLoss") + " " + fmtMoney(risk) : "") + "</span>";
  }

  function submitTrade(e) {
    e.preventDefault();
    var d = readForm();
    if (!d.ticker) { toast(t("form.ticker"), true); $("#fTicker").focus(); return; }
    if (!isFinite(d.entry) || d.entry <= 0) { toast(t("form.entry"), true); $("#fEntry").focus(); return; }
    if (!isFinite(d.shares) || d.shares <= 0) { toast(t("form.shares"), true); $("#fShares").focus(); return; }

    if (ui.editingId) {
      S.updateTrade(ui.editingId, d);
    } else {
      if (!S.canAdd()) { closeModal("tradeModal"); showProModal(); return; }
      S.addTrade(d);
    }
    state = S.getState();
    closeModal("tradeModal");
    renderAll();
    toast(t("toast.saved"));
  }

  function showProModal() {
    $("#proLimitText").textContent = t("pro.limit", { n: S.FREE_LIMIT });
    openModal("proModal");
  }

  /* ---------------- calculators ---------------- */
  function calcPosition() {
    var B = Number($("#psBalance").value) || 0;
    var rp = Number($("#psRiskPct").value) || 0;
    var E = Number($("#psEntry").value) || 0;
    var stop = Number($("#psStop").value) || 0;
    var isShort = ui.psSide === "short";

    var riskAmount = B * (rp / 100);
    var rps = Math.abs(E - stop);
    var stopOnRightSide = isShort ? stop > E : stop < E;
    var sharesFrac = rps > 0 ? riskAmount / rps : 0;
    var shares = Math.floor(sharesFrac);
    var value = shares * E;
    var maxLoss = shares * rps;
    var pctAcct = B ? (value / B) * 100 : 0;
    var stopDist = E ? (rps / E) * 100 : 0;
    var unit = state.settings.lang === "ko" ? "주" : "";

    $("#psShares").textContent = shares > 0 ? fmtNum(shares) + unit : "—";
    $("#psSharesSub").textContent = shares > 0 && sharesFrac - shares > 0.01
      ? t("hint.adFrac", { n: sharesFrac.toFixed(2) }) : "";
    $("#psMaxLoss").textContent = fmtMoney(maxLoss);
    $("#psValue").textContent = fmtMoney(value);
    $("#psRiskShare").textContent = fmtMoney(rps);
    $("#psPct").textContent = pctAcct.toFixed(1) + "%";
    $("#psStopDist").textContent = stopDist.toFixed(2) + "%";

    var hint = $("#psHint");
    hint.className = "hint";
    if (!B || !E || !rps || !riskAmount) { hint.textContent = ""; return; }
    if (!stopOnRightSide) {
      hint.textContent = isShort
        ? (state.settings.lang === "en" ? "For a short, the stop must sit above the entry." : "숏 포지션은 손절가가 진입가보다 높아야 합니다.")
        : (state.settings.lang === "en" ? "For a long, the stop must sit below the entry." : "롱 포지션은 손절가가 진입가보다 낮아야 합니다.");
      hint.className = "hint warn";
      return;
    }
    if (shares <= 0) { hint.textContent = t("hint.ps0"); hint.className = "hint warn"; return; }
    if (value > B) { hint.textContent = t("hint.psBig"); hint.className = "hint warn"; return; }
    if (stopDist > 12) { hint.textContent = t("hint.psWide", { n: stopDist.toFixed(1) }); hint.className = "hint warn"; return; }
    hint.textContent = t("hint.psOk", { loss: fmtMoney(maxLoss), pct: rp.toFixed(1) });
  }

  function calcAverage() {
    var Q = Number($("#adQty").value) || 0;
    var A = Number($("#adAvg").value) || 0;
    var P = Number($("#adPrice").value) || 0;
    var X = Number($("#adExtra").value) || 0;
    var mode = ui.adMode;
    var hint = $("#adHint");
    var unit = state.settings.lang === "ko" ? "주" : "";

    function clearResults() {
      $("#adNewAvg").textContent = "—";
      $("#adNewAvgSub").textContent = "";
      $("#adNewQty").textContent = "—";
      $("#adInvested").textContent = "—";
      $("#adBreakeven").textContent = "—";
      $("#adPnlNow").textContent = "—";
      $("#adExtraNeeded").textContent = "—";
    }
    function warn(key) { hint.textContent = t(key); hint.className = "hint warn"; }

    var extraQty = 0, extraCost = 0;
    if (mode === "budget") {
      extraCost = X;
      extraQty = P > 0 ? X / P : 0;
    } else if (mode === "qty") {
      extraQty = X;
      extraCost = X * P;
    } else {
      var target = X;
      if (P >= A) { clearResults(); warn("hint.adNoAvg"); return; }
      if (target >= A) { clearResults(); warn("hint.adTargetDone"); return; }
      if (target <= P) { clearResults(); warn("hint.adTargetBad"); return; }
      extraQty = (Q * (A - target)) / (target - P);
      extraCost = extraQty * P;
    }

    var newQty = Q + extraQty;
    var invested = Q * A + extraCost;
    var newAvg = newQty > 0 ? invested / newQty : 0;
    var pnlNow = (P - A) * Q;
    var risePct = (newAvg > 0 && P > 0) ? (newAvg / P - 1) * 100 : 0;
    var lossPct = A > 0 ? (P / A - 1) * 100 : 0;

    $("#adNewAvg").textContent = newAvg ? fmtMoney(newAvg) : "—";
    $("#adNewAvgSub").textContent = newAvg ? t("calc.avgPrice") + " " + fmtMoney(A) + " · " + fmtPct(lossPct) : "";
    $("#adNewQty").textContent = newQty ? fmtNum(newQty, newQty % 1 ? 2 : 0) + unit : "—";
    $("#adInvested").textContent = invested ? fmtMoney(invested) : "—";
    $("#adBreakeven").textContent = newAvg ? fmtPct(risePct) : "—";
    $("#adPnlNow").textContent = fmtMoney(pnlNow, { plus: pnlNow > 0 });
    $("#adExtraNeeded").textContent = mode === "target"
      ? fmtNum(extraQty, extraQty % 1 ? 2 : 0) + unit + " · " + fmtMoney(extraCost)
      : (mode === "qty" ? fmtMoney(extraCost) : fmtNum(extraQty, extraQty % 1 ? 2 : 0) + unit);

    hint.className = "hint";
    hint.textContent = "";
    if (P >= A && mode !== "target") warn("hint.adNoAvg");
  }

  /* ---------------- import / export ---------------- */
  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  function stamp() { return S.todayISO().replace(/-/g, ""); }

  function exportJSON() {
    var payload = {
      app: "SharpTrade All-in-One",
      version: S.VERSION,
      exportedAt: new Date().toISOString(),
      settings: {
        lang: state.settings.lang,
        currency: state.settings.currency,
        signals: state.settings.signals,
        formulas: state.settings.formulas
      },
      trades: S.getTrades()
    };
    download("sharptrade-backup-" + stamp() + ".json", JSON.stringify(payload, null, 2), "application/json");
    toast(t("toast.exported"));
  }

  function exportCSV() {
    download("sharptrade-trades-" + stamp() + ".csv", S.toCSV(), "text/csv;charset=utf-8");
    toast(t("toast.exported"));
  }

  function handleFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result || "");
      try {
        if (/\.csv$/i.test(file.name) || (text.trim().indexOf("{") !== 0 && text.indexOf(",") !== -1)) {
          var rows = S.csvToTrades(text);
          if (!rows.length) { toast(t("toast.noRows"), true); return; }
          var existing = S.getTrades();
          if (!S.isPro() && existing.length + rows.length > S.FREE_LIMIT) {
            rows = rows.slice(0, Math.max(0, S.FREE_LIMIT - existing.length));
          }
          S.replaceAll(existing.concat(rows), state.settings);
          state = S.getState();
          renderAll();
          toast(t("toast.imported", { n: rows.length }));
        } else {
          var data = JSON.parse(text);
          var trades = Array.isArray(data) ? data : (data.trades || []);
          var settings = (!Array.isArray(data) && data.settings) ? Object.assign({}, state.settings, data.settings) : state.settings;
          S.replaceAll(trades, settings);
          state = S.getState();
          applyTheme();
          applyLang();
          toast(t("toast.imported", { n: S.getTrades().length }));
        }
      } catch (err) {
        toast(t("toast.importFail"), true);
      }
    };
    reader.onerror = function () { toast(t("toast.importFail"), true); };
    reader.readAsText(file, "utf-8");
  }

  function loadDemo() {
    var rows = S.demoData(state.settings.currency);
    S.replaceAll(rows, state.settings);
    state = S.getState();
    renderAll();
    toast(t("toast.demo"));
  }

  /* ---------------- chart actions ---------------- */
  function logTradeFromChart() {
    var a = currentAnalysis();
    var st = a.stock || M.getStock(ui.chart.code, ui.chart.market);
    var ticker = st.market === "KR" ? st.code + " " + st.name : st.code;
    openTradeModal(null, { ticker: ticker, entry: a.snap.price });
  }

  function sendToCalculator() {
    var a = currentAnalysis();
    var st = a.stock || M.getStock(ui.chart.code, ui.chart.market);
    var wantCcy = st.market === "KR" ? "KRW" : "USD";
    if (state.settings.currency !== wantCcy) {
      S.setSettings({ currency: wantCcy });
      state = S.getState();
      syncToggles();
      renderAll();
      toast(t("toast.ccySwitched", { c: wantCcy === "KRW" ? "₩ KRW" : "$ USD" }));
    }
    var price = a.snap.price;
    var stop = Math.round(price * 0.965 * 100) / 100;
    if (st.market === "KR") stop = Math.round(stop);
    $("#psEntry").value = price;
    $("#psStop").value = stop;
    ui.psSide = "long";
    $$("#psSide button").forEach(function (b) { b.classList.toggle("is-active", b.dataset.side === "long"); });
    var hint = $("#psSourceHint");
    hint.hidden = false;
    hint.textContent = t("calc.fromChart", { ticker: st.code, price: fmtPrice(price, st.market) });
    calcPosition();
    setView("calc");
  }

  function tryLiveQuote() {
    if (workerBase()) { fetchLiveAll(); return; }
    var code = ui.chart.code, market = ui.chart.market;
    var btn = $("#liveBtn");
    btn.disabled = true;
    M.fetchLive(code, market, function (err, candles) {
      btn.disabled = false;
      if (err || !candles) { toast(t("chart.liveFail"), true); return; }
      ui.chart.liveCandles = candles;
      ui.chart.liveCode = code;
      refreshChart();
      toast(t("chart.liveOk"));
    });
  }

  function tryLiveNews() {
    if (workerBase()) { fetchLiveAll(); return; }
    var a = currentAnalysis();
    var st = a.stock || M.getStock(ui.chart.code, ui.chart.market);
    var btn = $("#newsLiveBtn");
    btn.disabled = true;
    N.fetchLive(st, function (err, items) {
      btn.disabled = false;
      if (err || !items || !items.length) { toast(t("news.fail"), true); return; }
      renderNews(st, items);
    });
  }

  /* ---------------- worker settings actions ---------------- */
  function workerUrlFromInput() {
    var el = $("#workerUrlInput");
    return el ? el.value : "";
  }

  function saveWorkerUrl() {
    var raw = workerUrlFromInput();
    var base = D.normalizeBase(raw);
    if (String(raw || "").trim() && !base) { toast(t("worker.badUrl"), true); return; }
    S.setSettings({ workerUrl: base, workerOff: !base });
    state = S.getState();
    clearLiveData();
    if (!base) {
      setWorkerStatus(t("worker.statusOff"));
      toast(t("worker.cleared"));
      refreshChart();
      renderNews(M.getStock(ui.chart.code, ui.chart.market), null);
      renderDisclosures(M.getStock(ui.chart.code, ui.chart.market), null);
      return;
    }
    setWorkerStatus(t("worker.statusTesting"));
    D.checkHealth(base, function (err, info) {
      if (err) {
        var msg = err.message || "error";
        setWorkerStatus(t("worker.healthFail", { msg: msg }), true);
        toast(t("worker.healthFail", { msg: msg }), true);
        return;
      }
      setWorkerStatus(t("worker.healthOk", { service: info.service || "sharptrade-worker", version: info.version || "?" }));
      toast(t("worker.healthOk", { service: info.service || "sharptrade-worker", version: info.version || "?" }));
      fetchLiveAll({ silent: true });
    });
  }

  function testWorkerUrl() {
    var base = D.normalizeBase(workerUrlFromInput());
    if (!base) { toast(t("worker.badUrl"), true); return; }
    setWorkerStatus(t("worker.statusTesting"));
    D.checkHealth(base, function (err, info) {
      if (err) {
        setWorkerStatus(t("worker.healthFail", { msg: err.message || "error" }), true);
        return;
      }
      setWorkerStatus(t("worker.healthOk", { service: info.service || "sharptrade-worker", version: info.version || "?" }));
    });
  }

  /* ---------------- events ---------------- */
  function bind() {
    $$("[data-view]").forEach(function (btn) {
      btn.addEventListener("click", function () { setView(btn.dataset.view); });
    });
    $$("[data-goto]").forEach(function (btn) {
      btn.addEventListener("click", function () { setView(btn.dataset.goto); });
    });
    $("#menuBtn").addEventListener("click", openSidebar);
    $("#settingsBtn").addEventListener("click", function () { setView("settings"); });

    $$("[data-lang], [data-ccy], [data-theme-opt]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.dataset.lang) { S.setSettings({ lang: btn.dataset.lang }); state = S.getState(); applyLang(); }
        if (btn.dataset.ccy) { S.setSettings({ currency: btn.dataset.ccy }); state = S.getState(); syncToggles(); renderAll(); }
        if (btn.dataset.themeOpt) { S.setSettings({ theme: btn.dataset.themeOpt }); state = S.getState(); applyTheme(); syncToggles(); }
      });
    });
    $("#themeBtn").addEventListener("click", function () {
      S.setSettings({ theme: state.settings.theme === "dark" ? "light" : "dark" });
      state = S.getState();
      applyTheme();
      syncToggles();
    });

    $("#addTradeBtn").addEventListener("click", function () { openTradeModal(null); });

    $$("[data-close]").forEach(function (btn) {
      btn.addEventListener("click", function () { closeModal(btn.dataset.close); });
    });
    $$(".modal-backdrop").forEach(function (bd) {
      bd.addEventListener("click", function (e) { if (e.target === bd) closeModal(bd.id); });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        $$(".modal-backdrop").forEach(function (m) { if (!m.hidden) closeModal(m.id); });
        closeSidebar();
      }
    });

    $("#tradeForm").addEventListener("submit", submitTrade);
    $("#tradeForm").addEventListener("input", updateModalPreview);
    $$("#fSide button").forEach(function (b) {
      b.addEventListener("click", function () {
        ui.formSide = b.dataset.side;
        $$("#fSide button").forEach(function (x) { x.classList.toggle("is-active", x === b); });
        updateModalPreview();
      });
    });
    $("#deleteTradeBtn").addEventListener("click", function () {
      if (!ui.editingId) return;
      if (!confirm(t("confirm.delete"))) return;
      S.deleteTrade(ui.editingId);
      state = S.getState();
      closeModal("tradeModal");
      renderAll();
      toast(t("toast.deleted"));
    });

    document.addEventListener("click", function (e) {
      var target = e.target;
      if (!target || !target.closest) return;

      var editBtn = target.closest("[data-edit]");
      if (editBtn) { openTradeModal(editBtn.getAttribute("data-edit")); return; }
      var delBtn = target.closest("[data-del]");
      if (delBtn) {
        if (!confirm(t("confirm.delete"))) return;
        S.deleteTrade(delBtn.getAttribute("data-del"));
        state = S.getState();
        renderAll();
        toast(t("toast.deleted"));
        return;
      }
      var row = target.closest(".recent-row[data-id]");
      if (row) { setView("trades"); return; }

      /* chart stock chips */
      var chip = target.closest(".stock-chip");
      if (chip) { selectStock(chip.dataset.code, chip.dataset.market); return; }

      /* dashboard signal strip */
      var sigCard = target.closest(".sig-card");
      if (sigCard) {
        selectStock(sigCard.dataset.code, sigCard.dataset.market);
        setView("chart");
        return;
      }

      /* screener row */
      var scrRow = target.closest(".scr-row");
      if (scrRow) {
        selectStock(scrRow.dataset.code, scrRow.dataset.market);
        setView("chart");
        return;
      }

      /* saved formula */
      var delF = target.closest("[data-del-formula]");
      if (delF) { deleteFormula(delF.getAttribute("data-del-formula")); return; }
      var runF = target.closest("[data-formula]");
      if (runF) { applyFormula(runF.getAttribute("data-formula")); return; }
    });

    /* chart controls */
    $("#chartMarket").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-market]");
      if (!b) return;
      ui.chart.market = b.dataset.market;
      $$("#chartMarket button").forEach(function (x) { x.classList.toggle("is-active", x === b); });
      var list = ui.chart.market === "KR" ? KR_POPULAR : US_POPULAR;
      selectStock(list[0], ui.chart.market);
    });
    $("#stockGoBtn").addEventListener("click", searchStock);
    var sInput = $("#stockSearch");
    var sBox = $("#stockSuggest");
    if (sInput) {
      sInput.addEventListener("input", renderSuggest);
      sInput.addEventListener("focus", function () { if (sInput.value.trim()) renderSuggest(); });
      sInput.addEventListener("search", renderSuggest);
      sInput.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") { e.preventDefault(); if (sBox && sBox.hidden) renderSuggest(); moveSuggestCursor(1); return; }
        if (e.key === "ArrowUp") { e.preventDefault(); moveSuggestCursor(-1); return; }
        if (e.key === "Escape") { hideSuggest(); return; }
        if (e.key === "Enter") {
          e.preventDefault();
          var cur = suggestItems()[suggestCursor];
          if (cur) pickSuggest(cur.dataset.code, cur.dataset.market);
          else searchStock();
        }
      });
      sInput.addEventListener("blur", function () { setTimeout(hideSuggest, 160); });
    }
    if (sBox) {
      /* pointerdown fires before the input's blur, so a tap never loses the pick */
      sBox.addEventListener("pointerdown", function (e) {
        var li = e.target.closest(".ss-item");
        if (!li) return;
        e.preventDefault();
        pickSuggest(li.dataset.code, li.dataset.market);
      });
      sBox.addEventListener("click", function (e) {
        var li = e.target.closest(".ss-item");
        if (!li) return;
        e.preventDefault();
        pickSuggest(li.dataset.code, li.dataset.market);
      });
    }
    document.addEventListener("click", function (e) {
      if (!sBox || sBox.hidden) return;
      if (e.target.closest("#stockSuggest") || e.target.closest("#stockSearch")) return;
      hideSuggest();
    });
    $("#timeframe").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-bars]");
      if (!b) return;
      ui.chart.bars = Number(b.dataset.bars);
      $$("#timeframe button").forEach(function (x) { x.classList.toggle("is-active", x === b); });
      chart.setView(ui.chart.bars);
    });
    $("#indToggles").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-ind]");
      if (!b) return;
      var key = b.dataset.ind;
      ui.show[key] = !ui.show[key];
      b.classList.toggle("on", ui.show[key]);
      refreshChart();
    });
    $("#liveBtn").addEventListener("click", tryLiveQuote);
    $("#newsLiveBtn").addEventListener("click", tryLiveNews);
    if ($("#discLiveBtn")) $("#discLiveBtn").addEventListener("click", function () { fetchLiveAll(); });
    var discList = $("#discList");
    if (discList) discList.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-disc-more]");
      if (!btn) return;
      ui.discExpanded = btn.getAttribute("data-disc-more") === "1";
      renderDisclosures(M.getStock(ui.chart.code, ui.chart.market), ui.chart.liveDisc);
    });
    if ($("#workerSaveBtn")) $("#workerSaveBtn").addEventListener("click", saveWorkerUrl);
    if ($("#workerTestBtn")) $("#workerTestBtn").addEventListener("click", testWorkerUrl);
    if ($("#workerClearBtn")) $("#workerClearBtn").addEventListener("click", function () {
      var el = $("#workerUrlInput");
      if (el) el.value = "";
      saveWorkerUrl();
    });
    if ($("#workerUrlInput")) $("#workerUrlInput").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); saveWorkerUrl(); }
    });
    $("#sigCfgBtn").addEventListener("click", openSigCfg);
    $("#scrSigCfgBtn").addEventListener("click", openSigCfg);
    $("#btnLogTrade").addEventListener("click", logTradeFromChart);
    $("#btnSendCalc").addEventListener("click", sendToCalculator);

    /* signal cfg modal */
    ["cfgRsiBuy", "cfgRsiSell", "cfgVolSpike", "cfgMaGolden", "cfgMaDead", "cfgBbLower", "cfgBbUpper"].forEach(function (id) {
      var el = $("#" + id);
      if (el) el.addEventListener("input", updateCfgPreview);
      if (el) el.addEventListener("change", updateCfgPreview);
    });
    $("#cfgApply").addEventListener("click", applySigCfg);
    $("#cfgReset").addEventListener("click", function () {
      var d = M.DEFAULT_SIGNALS;
      $("#cfgRsiBuy").value = d.rsiBuy;
      $("#cfgRsiSell").value = d.rsiSell;
      $("#cfgVolSpike").value = d.volSpike;
      $("#cfgMaGolden").checked = d.maGolden;
      $("#cfgMaDead").checked = d.maDead;
      $("#cfgBbLower").checked = d.bbLower;
      $("#cfgBbUpper").checked = d.bbUpper;
      updateCfgPreview();
    });

    /* trades filters */
    $("#tradeSearch").addEventListener("input", function (e) { ui.search = e.target.value; renderTradeList(); });
    $("#filterSide").addEventListener("change", function (e) { ui.side = e.target.value; renderTradeList(); });
    $("#filterResult").addEventListener("change", function (e) { ui.result = e.target.value; renderTradeList(); });
    $("#filterSetup").addEventListener("change", function (e) { ui.setup = e.target.value; renderTradeList(); });
    $("#sortBy").addEventListener("change", function (e) { ui.sort = e.target.value; renderTradeList(); });

    /* data actions */
    $$("[data-action]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var a = btn.dataset.action;
        if (a === "add") openTradeModal(null);
        else if (a === "demo") loadDemo();
        else if (a === "export-json") exportJSON();
        else if (a === "export-csv") exportCSV();
        else if (a === "import-json" || a === "import-csv") {
          var input = $("#fileInput");
          input.accept = a === "import-csv" ? ".csv,text/csv" : ".json,application/json";
          input.value = "";
          input.click();
        } else if (a === "clear-all") {
          if (!confirm(t("confirm.clear"))) return;
          S.clearAll();
          state = S.getState();
          renderAll();
          toast(t("toast.cleared"));
        }
      });
    });
    $("#fileInput").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0];
      if (f) handleFile(f);
    });

    $("#proDemoBtn").addEventListener("click", function () {
      S.setSettings({ pro: true });
      state = S.getState();
      closeModal("proModal");
      renderSettings();
      toast(t("toast.proOn"));
    });

    /* screener controls */
    $("#scrMarket").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-market]");
      if (!b) return;
      ui.scr.market = b.dataset.market;
      $$("#scrMarket button").forEach(function (x) { x.classList.toggle("is-active", x === b); });
      renderScreener();
    });
    $("#presetRow").addEventListener("click", function (e) {
      var b = e.target.closest(".preset");
      if (!b) return;
      var id = b.dataset.preset;
      ui.scr.preset = ui.scr.preset === id ? "none" : id;
      ui.scr.formula = null;
      ui.scr.custom = EMPTY_CUSTOM();
      fillCustom();
      renderScreener();
    });
    $("#resetCustom").addEventListener("click", function () { resetCustom(false); });
    $("#saveFormulaBtn").addEventListener("click", saveFormula);
    ["cfMinRsi", "cfMaxRsi", "cfMinVol", "cfMinScore", "cfMinChange"].forEach(function (id) {
      $("#" + id).addEventListener("input", function () {
        readCustomInputs();
        ui.scr.formula = null;
        renderScreener();
      });
    });
    ["cfMa20", "cfMa60", "cfSignal"].forEach(function (id) {
      $("#" + id).addEventListener("change", function () {
        readCustomInputs();
        ui.scr.formula = null;
        renderScreener();
      });
    });
    ["cfGolden", "cfBB"].forEach(function (id) {
      $("#" + id).addEventListener("change", function () {
        readCustomInputs();
        ui.scr.formula = null;
        renderScreener();
      });
    });

    /* calculators */
    ["psBalance", "psRiskPct", "psEntry", "psStop"].forEach(function (id) {
      $("#" + id).addEventListener("input", calcPosition);
    });
    $$("#psSide button").forEach(function (b) {
      b.addEventListener("click", function () {
        ui.psSide = b.dataset.side;
        $$("#psSide button").forEach(function (x) { x.classList.toggle("is-active", x === b); });
        calcPosition();
      });
    });
    ["adQty", "adAvg", "adPrice", "adExtra"].forEach(function (id) {
      $("#" + id).addEventListener("input", calcAverage);
    });
    $$("#adMode button").forEach(function (b) {
      b.addEventListener("click", function () {
        ui.adMode = b.dataset.mode;
        $$("#adMode button").forEach(function (x) { x.classList.toggle("is-active", x === b); });
        var label = $("#adExtraLabel");
        label.textContent = t(ui.adMode === "budget" ? "mode.budgetLabel" : ui.adMode === "qty" ? "mode.qtyLabel" : "mode.targetLabel");
        var A = Number($("#adAvg").value) || 0;
        var P = Number($("#adPrice").value) || 0;
        var val = $("#adExtra");
        if (ui.adMode === "budget") val.value = state.settings.currency === "KRW" ? 2000000 : 2000;
        else if (ui.adMode === "qty") val.value = 10;
        else val.value = Math.round((A + P) / 2);
        calcAverage();
      });
    });

    window.addEventListener("storage", function (e) {
      if (e.key === S.KEY) {
        state = S.load();
        applyTheme();
        applyLang();
      }
    });
  }

  /* ---------------- init ---------------- */
  function init() {
    var stored = null;
    try { stored = localStorage.getItem(S.KEY); } catch (e) { stored = null; }
    if (!stored) {
      var nav = (navigator.language || "ko").toLowerCase();
      var isKo = nav.indexOf("ko") === 0;
      S.setSettings({ lang: isKo ? "ko" : "en", currency: isKo ? "KRW" : "USD", theme: "dark" });
      state = S.getState();
    }

    /* chart instance */
    chart = new window.STChart($("#chartCanvas"), $("#chartTip"));

    applyTheme();
    bind();
    applyLang();

    /* chart defaults */
    renderStockChips();
    var savedCode = ui.chart.code;
    selectStock(savedCode, "KR", { silent: true });
    $("#stockSearch").value = "";

    /* ticker suggestions live in the custom #stockSuggest dropdown (full KRX index) */

    calcPosition();
    calcAverage();
    var label = $("#adExtraLabel");
    if (label) label.textContent = t("mode.budgetLabel");

    if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
      /* 2026-12-16: sw.js is now network-first, so a returning phone gets the
         latest app.js / krx_index.js instead of a stale cache-first copy. */
      navigator.serviceWorker.register("sw.js").catch(function () { /* offline cache is optional */ });

      /* a new worker took control → reload once so the open tab shows the new build.
         Only when this page was already controlled (an update, not the first install). */
      var hadController = !!navigator.serviceWorker.controller;
      var lastReload = 0;
      try { lastReload = Number(sessionStorage.getItem("sharptrade.swReloadedAt") || 0); } catch (e) { lastReload = 0; }
      if (hadController) navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (window.__stControllerReloaded) return;
        if (Date.now() - lastReload < 15000) return;   /* loop guard */
        window.__stControllerReloaded = true;
        try { sessionStorage.setItem("sharptrade.swReloadedAt", String(Date.now())); } catch (e) { /* ignore */ }
        location.reload();
      });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
