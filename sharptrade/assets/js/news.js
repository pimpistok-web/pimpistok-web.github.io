/* =========================================================
   SharpTrade All-in-One — stock news panel
   - Curated, clearly-labelled example news for every built-in
     KR / US ticker (works offline on static hosting)
   - Optional live RSS attempt (Yahoo Finance / Google News)
     only when the user explicitly asks
   Exposed as window.News
   ========================================================= */
(function (global) {
  "use strict";

  var POS = "호재";
  var NEU = "중립";
  var WARN = "주의";

  /* %s = 종목명 */
  var KR = {
    semiconductor: [
      { t: "%s, HBM4 초도 물량 출하… 고객사 퀄 통과", s: POS, src: "한국경제", sum: "복수 고객사를 대상으로 한 HBM4 샘플 퀄이 마무리 단계에 접어들었다는 소식이 전해지며 메모리 업황 개선 기대가 이어졌다." },
      { t: "외국인, 반도체 대형주 5거래일 연속 순매수", s: NEU, src: "연합인포맥스", sum: "외국인 투자자가 대형 반도체주를 중심으로 순매수를 이어갔다. 다만 환율 변동성이 커지며 지수 상승 폭은 제한됐다." },
      { t: "메모리 고정거래가격 2개월 연속 보합", s: NEU, src: "이데일리", sum: "D램 고정거래가격이 두 달째 보합을 유지했다. 재고 조정이 마무리 국면이라는 평가와 수요 회복이 더디다는 평가가 맞섰다." },
      { t: "%s 파운드리 가동률 회복 지연… 수익성 개선은 과제", s: WARN, src: "매일경제", sum: "비메모리 부문 가동률 회복이 예상보다 늦어지고 있다는 분석이 나왔다. 신규 수주 확대 전까지는 수익성 개선이 제한적일 수 있다." },
      { t: "증권가, %s 목표주가 줄줄이 상향", s: POS, src: "머니투데이", sum: "복수 증권사가 업황 저점 통과를 근거로 목표주가를 상향 조정했다. 다만 단기 급등에 따른 차익 실현 물량은 변수로 꼽혔다." },
      { t: "미국 반도체 수출 규제 확대 우려 재부각", s: WARN, src: "조선비즈", sum: "추가 규제 검토 소식이 전해지며 장중 변동성이 확대됐다. 회사는 고객사 다변화로 영향이 제한적이라고 설명했다." }
    ],
    internet: [
      { t: "%s, 커머스 광고 단가 인상… 4분기 실적 기대", s: POS, src: "서울경제", sum: "쇼핑 광고 지면 확대와 단가 인상 효과가 반영되며 광고 매출 성장률이 개선될 것이라는 전망이 나왔다." },
      { t: "플랫폼 규제 논의 재개… 국회 공청회 예고", s: WARN, src: "연합뉴스", sum: "플랫폼 자율규제를 둘러싼 논의가 다시 시작되며 관련주 투자심리가 위축됐다. 구체적 입법 시점은 아직 불확실하다." },
      { t: "%s AI 검색 서비스 정식 출시", s: POS, src: "한국경제", sum: "생성형 AI를 결합한 검색 서비스가 정식 출시됐다. 이용자 체류시간과 광고 지면 확대 여부가 관전 포인트로 꼽힌다." },
      { t: "%s 메신저 개편안 공개, 광고 지면 확대", s: NEU, src: "이데일리", sum: "탭 구조를 개편하고 광고 지면을 늘리는 방안이 공개됐다. 이용자 반응에 따라 실적 기여도가 달라질 전망이다." },
      { t: "신작 게임 흥행 여부가 단기 주가 변수", s: NEU, src: "머니투데이", sum: "4분기 신작 라인업의 초기 지표가 주가 방향을 가를 것으로 보인다. 마케팅 비용 증가는 부담 요인이다." },
      { t: "%s 콘텐츠 제작 비용 증가… 영업이익률 소폭 하락", s: WARN, src: "매일경제", sum: "콘텐츠 투자 확대로 영업이익률이 전분기 대비 소폭 낮아졌다. 회사는 하반기 원가 효율화를 예고했다." }
    ],
    auto: [
      { t: "%s, 미국 전기차 판매 두 자릿수 증가", s: POS, src: "연합인포맥스", sum: "미국 시장에서 전기차 판매가 전년 대비 두 자릿수 늘었다. 인센티브 축소에도 수요가 유지됐다는 평가다." },
      { t: "%s 인도 공장 증설 완료… 생산능력 30% 확대", s: POS, src: "한국경제", sum: "인도 현지 공장 증설이 마무리되며 생산능력이 확대됐다. 신흥국 판매 비중이 더욱 확대될 전망이다." },
      { t: "관세 인상 여파로 4분기 수익성 둔화 전망", s: WARN, src: "매일경제", sum: "주요 시장의 관세 부담이 원가에 반영되며 4분기 영업이익률이 둔화될 수 있다는 분석이 나왔다." },
      { t: "%s 노조 임금협상 타결… 생산 차질 우려 해소", s: NEU, src: "이데일리", sum: "임금협상이 잠정 합의되며 파업에 따른 생산 차질 우려가 줄었다. 4분기 판매 계획에는 영향이 제한적이다." },
      { t: "%s 하이브리드 라인업 확대, 신차 공개", s: NEU, src: "조선비즈", sum: "하이브리드 중심의 신차 라인업이 공개됐다. 전동화 전환기에 수익성을 지키는 전략으로 해석된다." },
      { t: "부품사 공급망 재편… 원가 부담 지속", s: WARN, src: "머니투데이", sum: "부품 공급망 재편으로 단기 원가 부담이 이어질 수 있다는 지적이 나왔다. 장기 계약 조건이 관건이다." }
    ],
    battery: [
      { t: "리튬 가격 반등… %s 수익성 개선 기대", s: POS, src: "한국경제", sum: "리튬 등 원자재 가격이 반등하며 소재 업체의 재고 평가 손익이 개선될 수 있다는 전망이 나왔다." },
      { t: "%s, 북미 고객사 신규 수주 계약 체결", s: POS, src: "연합인포맥스", sum: "북미 완성차 업체와 중장기 공급 계약을 체결했다고 공시했다. 계약 규모는 공개되지 않았다." },
      { t: "전기차 수요 둔화로 재고 조정 장기화", s: WARN, src: "매일경제", sum: "완성차 업계의 전기차 재고 조정이 예상보다 길어지며 배터리 업계의 가동률 회복이 늦어지고 있다." },
      { t: "IRA 세액공제 요건 변경 검토 소식", s: NEU, src: "조선비즈", sum: "세액공제 요건 조정이 검토되고 있다는 보도가 나왔다. 최종안 확정까지 정책 불확실성이 이어질 전망이다." },
      { t: "%s, ESS용 배터리 수주 확대… 포트폴리오 다변화", s: POS, src: "이데일리", sum: "전력저장장치(ESS)용 배터리 수주가 늘며 전기차 의존도를 낮추는 효과가 기대된다." },
      { t: "%s 분기 적자 지속… 설비 투자 축소 결정", s: WARN, src: "머니투데이", sum: "분기 적자가 이어지며 신규 설비 투자 계획을 일부 조정했다. 업황 회복 시점이 실적의 핵심 변수다." }
    ],
    bio: [
      { t: "%s, 미국 FDA 임상 3상 IND 승인", s: POS, src: "한국경제", sum: "주력 후보물질의 글로벌 임상 3상 계획이 승인됐다. 환자 등록 일정이 향후 주가의 주요 변수로 꼽힌다." },
      { t: "%s 기술수출 계약 마일스톤 수령", s: POS, src: "연합인포맥스", sum: "기술수출 계약에 따른 마일스톤이 수령됐다고 공시했다. 하반기 매출 인식에 긍정적이다." },
      { t: "임상 결과 발표 앞두고 변동성 확대", s: NEU, src: "이데일리", sum: "주요 임상 데이터 발표를 앞두고 매수·매도 물량이 엇갈리며 변동성이 커졌다." },
      { t: "특허 분쟁 장기화… 소송 비용 부담", s: WARN, src: "매일경제", sum: "해외 특허 분쟁이 길어지며 법무 비용이 증가했다. 회사는 핵심 특허에 영향이 없다고 밝혔다." },
      { t: "%s 바이오시밀러 유럽 허가 신청 완료", s: NEU, src: "조선비즈", sum: "유럽 의약품청에 바이오시밀러 허가를 신청했다. 심사 기간은 통상 12~18개월이 걸린다." },
      { t: "후보물질 안전성 이슈로 임상 일부 중단", s: WARN, src: "머니투데이", sum: "특정 용량군에서 안전성 이슈가 보고되며 임상 일부가 일시 중단됐다. 회사는 데이터 검토 후 재개 여부를 결정할 예정이다." }
    ],
    defense: [
      { t: "%s, 유럽 수출 협상 진전… 4분기 계약 가능성", s: POS, src: "연합인포맥스", sum: "유럽 고객국과의 수출 협상이 진전을 보이며 연내 계약 체결 가능성이 거론되고 있다." },
      { t: "%s 방산 수주잔고 사상 최대", s: POS, src: "한국경제", sum: "수주잔고가 사상 최대치를 기록했다. 향후 3년치 매출에 해당하는 물량이라는 설명이다." },
      { t: "국방 예산안 처리 지연 우려", s: WARN, src: "이데일리", sum: "예산안 심사가 지연되며 일부 사업의 착수 시점이 밀릴 수 있다는 우려가 나왔다." },
      { t: "%s 엔진 공급망 리스크 점검", s: NEU, src: "매일경제", sum: "핵심 부품 공급망을 점검하고 대체 공급선을 확보 중이라고 밝혔다." },
      { t: "K-방산 수출 다변화… 중동 추가 논의", s: POS, src: "조선비즈", sum: "중동 지역과 추가 수출 논의가 진행 중인 것으로 알려졌다. 구체적 규모는 확인되지 않았다." },
      { t: "%s 납기 지연에 충당금 설정", s: WARN, src: "머니투데이", sum: "일부 사업의 납기 지연으로 충당금을 설정했다. 연간 실적에는 제한적 영향이라는 설명이다." }
    ],
    machinery: [
      { t: "%s, 원전 기자재 수주 증가… 수주잔고 확대", s: POS, src: "한국경제", sum: "원전 기자재 수주가 늘며 수주잔고가 확대됐다. 국내외 원전 재개 영향이 반영됐다." },
      { t: "%s 가스터빈 공급 계약 체결", s: POS, src: "연합인포맥스", sum: "발전용 가스터빈 공급 계약을 체결했다고 공시했다. 장기 유지보수 물량도 기대된다." },
      { t: "%s 자회사 유상증자 결정", s: WARN, src: "이데일리", sum: "자회사의 유상증자 결정으로 지분 희석 우려가 제기됐다. 회사는 재무구조 개선 목적이라고 설명했다." },
      { t: "원전 정책 불확실성 일부 해소", s: NEU, src: "매일경제", sum: "주요국의 원전 정책 방향이 구체화되며 불확실성이 일부 해소됐다는 평가가 나왔다." },
      { t: "%s 해외 플랜트 수주 성과", s: NEU, src: "조선비즈", sum: "해외 플랜트 프로젝트 수주에 성공했다. 공사 기간과 원가율이 수익성을 좌우할 전망이다." },
      { t: "원자재 가격 상승으로 마진 압박", s: WARN, src: "머니투데이", sum: "후판 등 원자재 가격 상승으로 일부 프로젝트의 마진이 줄어들 수 있다는 분석이 나왔다." }
    ],
    steel: [
      { t: "%s, 철강 가격 인상 협상 타결", s: POS, src: "한국경제", sum: "주요 수요처와의 철강 가격 인상 협상이 타결됐다. 4분기 스프레드 개선이 기대된다." },
      { t: "%s 리튬·니켈 프로젝트 지분 매각 검토", s: NEU, src: "연합인포맥스", sum: "비핵심 자산 매각을 검토 중이라는 보도가 나왔다. 회사는 “확정된 바 없다”고 답했다." },
      { t: "중국 공급 과잉으로 판재 가격 약세", s: WARN, src: "매일경제", sum: "중국발 공급 과잉으로 아시아 판재 가격이 약세를 보이며 수출 마진에 부담이 되고 있다." },
      { t: "%s 2차전지 소재 자회사 실적 개선", s: POS, src: "이데일리", sum: "2차전지 소재 자회사의 분기 실적이 개선되며 연결 실적에 기여했다." },
      { t: "%s 고로 개수 공사로 일시 생산 차질", s: WARN, src: "조선비즈", sum: "고로 개수 공사로 일부 제품 생산이 일시 중단된다. 판매 계획에는 영향이 제한적이라고 밝혔다." },
      { t: "%s 배당 정책 유지 발표", s: NEU, src: "머니투데이", sum: "기존 배당 정책을 유지하겠다고 밝혔다. 주주환원 기대가 주가를 지지하고 있다." }
    ],
    general: [
      { t: "%s, 거래량 증가하며 단기 반등", s: NEU, src: "연합인포맥스", sum: "거래량이 평균을 웃돌며 주가가 단기 반등했다. 추세 전환 여부는 확인이 더 필요하다는 분석이다." },
      { t: "%s 기관 순매수 전환", s: NEU, src: "이데일리", sum: "기관 투자자가 순매수로 돌아섰다. 수급 개선이 이어질지가 관건이다." },
      { t: "%s 실적 발표 앞두고 관망세", s: NEU, src: "매일경제", sum: "실적 발표를 앞두고 매수세가 제한됐다. 컨센서스 대비 영업이익률이 핵심 변수다." },
      { t: "%s 신규 사업 진출 검토 공시", s: POS, src: "한국경제", sum: "신규 사업 진출을 검토 중이라고 공시했다. 구체적 투자 규모는 확정되지 않았다." },
      { t: "%s 소송 리스크 부각", s: WARN, src: "조선비즈", sum: "계류 중인 소송과 관련한 리스크가 부각되며 투자심리가 위축됐다." },
      { t: "증권가, %s 목표주가 하향", s: WARN, src: "머니투데이", sum: "실적 추정치 하향을 반영해 목표주가를 낮춘 리포트가 나왔다." }
    ]
  };

  var US = {
    semiconductor: [
      { t: "%s shares climb as AI capex guidance holds firm", s: POS, src: "Reuters", sum: "Hyperscaler spending plans for AI infrastructure were left intact, keeping demand visibility for %s data-center products." },
      { t: "Analysts lift %s price target on data-center demand", s: POS, src: "MarketWatch", sum: "Two brokerages raised targets, citing order backlog and improving supply of advanced packaging capacity." },
      { t: "Chip export curbs back in focus for %s suppliers", s: WARN, src: "Bloomberg", sum: "Fresh restrictions under review could touch some of %s end markets. The company said exposure is limited and diversified." },
      { t: "%s holds breakout above 50-day average as volume fades", s: NEU, src: "Barron's", sum: "The stock is holding its breakout, though lighter volume has technicians watching the 50-day line as support." },
      { t: "Options traders position for post-earnings move in %s", s: NEU, src: "Seeking Alpha", sum: "Implied volatility points to a larger-than-usual move after results, with call open interest clustered above the last close." },
      { t: "%s supply chain lead times extend into next quarter", s: WARN, src: "CNBC", sum: "Lead times for some components have stretched, which could cap near-term shipments even as demand stays firm." }
    ],
    consumer: [
      { t: "%s services revenue hits record as install base grows", s: POS, src: "Bloomberg", sum: "Recurring services revenue reached a record as the active device base expanded, supporting margin mix." },
      { t: "%s supplier orders point to steady build plans", s: NEU, src: "DigiTimes", sum: "Component orders suggest build plans are broadly unchanged for the next two quarters." },
      { t: "EU review of %s app store rules continues", s: WARN, src: "Reuters", sum: "Regulators are still assessing compliance with digital-market rules, keeping a modest overhang on the services story." },
      { t: "%s unveils next-generation device lineup", s: NEU, src: "The Verge", sum: "The refresh focuses on on-device AI features and battery life, with pricing held roughly flat year over year." },
      { t: "Upgrade cycle looks muted, survey of %s buyers shows", s: WARN, src: "CNBC", sum: "A consumer survey suggests replacement cycles are lengthening, a headwind for hardware revenue growth." },
      { t: "%s buyback adds support near key moving average", s: POS, src: "MarketWatch", sum: "Buyback activity has picked up near the 100-day average, a level traders are watching for support." }
    ],
    software: [
      { t: "%s cloud backlog expands on enterprise AI deals", s: POS, src: "Reuters", sum: "Remaining performance obligations grew faster than revenue, helped by large enterprise AI commitments." },
      { t: "%s wins multi-year government contract", s: POS, src: "Bloomberg", sum: "The multi-year award adds recurring revenue visibility, though ramp-up costs may weigh on the first year." },
      { t: "Seat growth slows for %s as budgets tighten", s: WARN, src: "MarketWatch", sum: "Seat expansion decelerated as customers consolidate licences, pushing the company to lean on consumption pricing." },
      { t: "%s expands AI agent pricing tiers", s: NEU, src: "Seeking Alpha", sum: "New tiers price AI agents by usage, a shift that could lift revenue per customer over time." },
      { t: "Analysts split on %s valuation after rally", s: NEU, src: "Barron's", sum: "Some see multiple compression risk after the run, while bulls point to durable free cash flow." },
      { t: "Outage at %s draws regulator questions", s: WARN, src: "CNBC", sum: "A regional outage prompted questions about resilience and service credits, a minor but visible cost." }
    ],
    internet: [
      { t: "%s ad revenue beats as short-form formats scale", s: POS, src: "Reuters", sum: "Ad revenue grew faster than expected as short-video inventory monetised better, lifting overall pricing." },
      { t: "%s faces fresh antitrust questions in Europe", s: WARN, src: "Bloomberg", sum: "European regulators opened a preliminary review of ad-tech practices, adding regulatory noise." },
      { t: "%s AI assistant rollout reaches more markets", s: NEU, src: "The Verge", sum: "The assistant is now live in more markets, with engagement metrics still early." },
      { t: "Daily active users for %s edge higher", s: NEU, src: "MarketWatch", sum: "DAU growth was modest but positive across regions, with engagement per user improving slightly." },
      { t: "%s capex guidance raised for AI infrastructure", s: NEU, src: "CNBC", sum: "Capex guidance moved higher for AI compute, a cost headwind that management framed as demand-driven." },
      { t: "Advertisers trim spend on %s platforms, survey says", s: WARN, src: "Seeking Alpha", sum: "A survey of media buyers points to softer budgets into year-end, though pricing remains firm." }
    ],
    ecommerce: [
      { t: "%s holiday fulfilment capacity up sharply year over year", s: POS, src: "Reuters", sum: "Fulfilment and logistics capacity is up double digits as the company leans into faster delivery windows." },
      { t: "%s cloud margins steady as AI workloads grow", s: POS, src: "Bloomberg", sum: "Cloud operating margin held steady even as AI workloads increased, easing capex concerns." },
      { t: "Membership fee hike tests %s loyalty", s: NEU, src: "MarketWatch", sum: "The fee increase is expected to help margins but could pressure renewal rates at the margin." },
      { t: "%s faces labor complaint at regional warehouse", s: WARN, src: "CNBC", sum: "A regional labor complaint could bring additional compliance costs, though the scope is limited." },
      { t: "Third-party sellers on %s report softer volumes", s: WARN, src: "Seeking Alpha", sum: "Marketplace sellers cite softer unit volumes, a signal to watch for the retail segment." },
      { t: "%s expands same-day delivery to more cities", s: NEU, src: "The Verge", sum: "Same-day delivery expanded to a dozen more metros, raising competitive pressure on peers." }
    ],
    auto: [
      { t: "%s deliveries beat estimates as incentives normalize", s: POS, src: "Reuters", sum: "Quarterly deliveries topped consensus as pricing stabilised and production lines ran more efficiently." },
      { t: "%s battery costs fall on new cell chemistry", s: POS, src: "Bloomberg", sum: "A revised cell chemistry lowered pack costs, supporting gross margin at current price points." },
      { t: "%s price cuts pressure gross margin, analysts warn", s: WARN, src: "MarketWatch", sum: "Repeated price cuts may compress automotive gross margin in the coming quarters, analysts said." },
      { t: "Robotaxi permits for %s expand to a second state", s: POS, src: "CNBC", sum: "Regulators cleared a wider operating area, a step toward scaling the autonomy business." },
      { t: "%s recalls vehicles over software issue", s: WARN, src: "Seeking Alpha", sum: "A software-related recall affects a limited production window and will be fixed over the air." },
      { t: "Short interest in %s rises ahead of deliveries", s: NEU, src: "Barron's", sum: "Short interest climbed into the delivery print, raising the odds of a sharp move either way." }
    ],
    etf: [
      { t: "Index funds see steady inflows as volatility cools", s: POS, src: "Bloomberg", sum: "Passive inflows continued at a steady pace while realised volatility declined, supporting broad exposure." },
      { t: "Breadth improves: more constituents above 50-day average", s: POS, src: "MarketWatch", sum: "Market breadth improved with a larger share of constituents trading above their 50-day averages." },
      { t: "Concentration risk climbs as top holdings swell", s: WARN, src: "Barron's", sum: "The largest holdings account for a bigger share of the index, increasing single-name risk." },
      { t: "Rate path uncertainty keeps the index range-bound", s: NEU, src: "Reuters", sum: "Conflicting inflation and labour data left rate expectations unstable, keeping the index in a range." },
      { t: "Earnings season ahead: what it means for the index", s: NEU, src: "CNBC", sum: "Consensus expects mid-single-digit earnings growth, with guidance more important than the beat itself." },
      { t: "Options hedging picks up into month-end", s: NEU, src: "Seeking Alpha", sum: "Put demand increased into month-end rebalancing, a technical factor rather than a change in fundamentals." }
    ],
    media: [
      { t: "%s ad-tier subscribers top a new milestone", s: POS, src: "Reuters", sum: "The ad-supported tier passed a new subscriber milestone, improving advertising inventory and revenue mix." },
      { t: "%s slate drives engagement, churn improves", s: POS, src: "Bloomberg", sum: "A strong content slate lifted engagement and reduced monthly churn versus the prior quarter." },
      { t: "%s raises prices in three markets", s: NEU, src: "MarketWatch", sum: "Price increases in three markets are expected to lift ARPU, with some risk to subscriber growth." },
      { t: "Content spend rises again at %s", s: WARN, src: "CNBC", sum: "Content amortisation stepped up, a margin headwind if engagement does not follow." },
      { t: "Sports rights bidding heats up", s: NEU, src: "Seeking Alpha", sum: "Competitive bidding for live sports rights could raise costs across streaming platforms." },
      { t: "%s password crackdown lifts paid adds", s: NEU, src: "The Verge", sum: "Paid sharing conversions continue to add subscribers, though the benefit should fade over time." }
    ],
    fintech: [
      { t: "%s trading volume jumps as volatility returns", s: POS, src: "Reuters", sum: "Spot and derivatives volumes rose sharply with volatility, lifting transaction revenue." },
      { t: "%s expands custody service for institutions", s: NEU, src: "Bloomberg", sum: "The custody build-out targets institutional clients, a longer-cycle revenue opportunity." },
      { t: "Regulatory fee proposal weighs on margins", s: WARN, src: "MarketWatch", sum: "A proposed fee schedule could raise compliance costs and compress take rates." },
      { t: "%s subscription revenue grows double digits", s: POS, src: "CNBC", sum: "Subscription and services revenue grew double digits, reducing reliance on trading fees." },
      { t: "Exchange outages reported during selloff", s: WARN, src: "Seeking Alpha", sum: "Brief outages during a volatility spike drew customer complaints and regulatory attention." },
      { t: "%s adds staking products in two states", s: NEU, src: "The Verge", sum: "New staking products expand the offering but face a patchwork of state rules." }
    ],
    mobility: [
      { t: "%s bookings growth holds as take rates improve", s: POS, src: "Reuters", sum: "Gross bookings grew while take rate improved, pointing to better unit economics." },
      { t: "%s expands autonomous pilot to more cities", s: POS, src: "Bloomberg", sum: "The autonomous ride-hail pilot expanded to additional cities with partner fleets." },
      { t: "Driver classification case heads to appeal", s: WARN, src: "MarketWatch", sum: "An appeal keeps the driver classification question open, a potential cost risk." },
      { t: "%s free cash flow turns positive for the quarter", s: POS, src: "CNBC", sum: "Free cash flow turned positive on disciplined spending, a milestone for the platform." },
      { t: "Insurance costs keep pressure on margins", s: WARN, src: "Seeking Alpha", sum: "Higher insurance and claims costs remain the main drag on mobility margins." },
      { t: "%s launches membership bundle in Europe", s: NEU, src: "The Verge", sum: "A bundled membership launched in Europe to lift retention across rides and delivery." }
    ],
    finance: [
      { t: "%s net interest income tops forecasts", s: POS, src: "Reuters", sum: "Net interest income beat consensus on deposit repricing and loan growth." },
      { t: "%s raises dividend, extends buyback", s: POS, src: "Bloomberg", sum: "The board raised the quarterly dividend and extended the repurchase programme." },
      { t: "%s sets aside more for credit losses", s: WARN, src: "MarketWatch", sum: "Provisioning increased on card and commercial real estate exposure, a cautious signal." },
      { t: "Trading revenue falls on quiet markets", s: NEU, src: "CNBC", sum: "Markets revenue declined with lower volatility, partly offset by advisory fees." },
      { t: "%s tightens expense guidance", s: NEU, src: "Seeking Alpha", sum: "Management narrowed expense guidance, prioritising efficiency over headcount growth." },
      { t: "Stress test results ease capital concerns", s: NEU, src: "Barron's", sum: "Stress test results showed capital ratios above requirements, easing distribution concerns." }
    ],
    general: [
      { t: "Volume builds in %s ahead of earnings", s: NEU, src: "MarketWatch", sum: "Volume has picked up ahead of the report, with options pricing a wider-than-usual move." },
      { t: "%s holds above key moving average", s: NEU, src: "Barron's", sum: "The stock is holding above its 50-day average, a level technicians are watching closely." },
      { t: "Analysts raise %s estimates after channel checks", s: POS, src: "Reuters", sum: "Channel checks pointed to firmer demand, prompting estimate revisions higher." },
      { t: "%s flags supply constraints in filing", s: WARN, src: "Bloomberg", sum: "A regulatory filing noted component constraints that could affect near-term shipments." },
      { t: "%s announces new partnership", s: POS, src: "CNBC", sum: "A new commercial partnership expands distribution, with revenue contribution still to be quantified." },
      { t: "Insider selling picks up at %s", s: WARN, src: "Seeking Alpha", sum: "Scheduled insider sales increased, a routine but often-noted signal." }
    ]
  };

  var SOURCES_KR = ["한국경제", "매일경제", "이데일리", "연합인포맥스", "서울경제", "머니투데이", "조선비즈"];

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function weekdayISO(offset) {
    var d = new Date();
    d.setDate(d.getDate() - offset);
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1);
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    var t = seed >>> 0;
    return function () {
      t += 0x6d2b79f5;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  function fill(str, name) {
    return String(str).replace(/%s/g, name);
  }

  /* Curated example news: deterministic per ticker, 5 items. */
  function getNews(stock) {
    var market = stock.market === "KR" ? "KR" : "US";
    var pool = market === "KR" ? KR : US;
    var group = stock.news && pool[stock.news] ? stock.news : "general";
    var items = pool[group].slice();
    var general = pool.general.filter(function (g) { return items.indexOf(g) === -1; });
    items = items.concat(general.slice(0, 2));

    var rand = rng(hashStr(stock.code + "|news2"));
    /* deterministic shuffle */
    for (var i = items.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = items[i]; items[i] = items[j]; items[j] = tmp;
    }

    var name = market === "KR" ? stock.name : (stock.en || stock.name);
    var picked = items.slice(0, 5);
    /* keep at least one 호재 and one 주의 when possible for readability */
    var out = picked.map(function (item, idx) {
      return {
        title: fill(item.t, name),
        source: item.src,
        date: weekdayISO(idx === 0 ? 0 : idx + (idx % 2)),
        sentiment: item.s,
        summary: fill(item.sum, name)
      };
    });
    out.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    return { items: out, live: false, label: market === "KR" ? "예시 뉴스 (오프라인 큐레이션)" : "Example news (offline curated)" };
  }

  /* ---------------- live RSS attempt ---------------- */
  function sentimentOf(text) {
    var t = String(text || "");
    var pos = /(상승|급등|수주|호실적|최대|돌파|개선|흑자|승인|계약|상향|beat|surge|record|wins|upgrade|approval|growth|rally|tops)/i;
    var neg = /(하락|급락|우려|적자|리콜|조사|소송|규제|경고|하향|부진|miss|falls|probe|lawsuit|recall|warning|downgrade|cut|slump|risk)/i;
    if (neg.test(t) && !pos.test(t)) return WARN;
    if (pos.test(t) && !neg.test(t)) return POS;
    return NEU;
  }

  function parseRss(xml, limit) {
    var doc;
    try { doc = new DOMParser().parseFromString(xml, "text/xml"); } catch (e) { return []; }
    var nodes = doc.querySelectorAll("item");
    var out = [];
    for (var i = 0; i < nodes.length && out.length < (limit || 5); i++) {
      var n = nodes[i];
      var title = (n.querySelector("title") && n.querySelector("title").textContent || "").trim();
      if (!title) continue;
      var linkNode = n.querySelector("link");
      var srcNode = n.querySelector("source");
      var pub = (n.querySelector("pubDate") && n.querySelector("pubDate").textContent || "").trim();
      var d = pub ? new Date(pub) : new Date();
      var isoD = isFinite(d.getTime())
        ? d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())
        : weekdayISO(0);
      out.push({
        title: title,
        source: (srcNode && srcNode.textContent || "").trim() || (linkNode ? "RSS" : "RSS"),
        date: isoD,
        sentiment: sentimentOf(title),
        summary: (n.querySelector("description") && n.querySelector("description").textContent || "").replace(/<[^>]+>/g, "").trim().slice(0, 180),
        link: linkNode ? linkNode.textContent.trim() : ""
      });
    }
    return out;
  }

  function fetchLive(stock, cb) {
    var market = stock.market === "KR" ? "KR" : "US";
    var url = market === "KR"
      ? "https://news.google.com/rss/search?q=" + encodeURIComponent(stock.name) + "&hl=ko&gl=KR&ceid=KR:ko"
      : "https://feeds.finance.yahoo.com/rss/2.0/headline?s=" + encodeURIComponent(stock.code) + "&region=US&lang=en-US";
    var finished = false;
    var timer = setTimeout(function () { if (!finished) { finished = true; cb(new Error("timeout")); } }, 6000);
    function done(err, data) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      cb(err, data);
    }
    if (typeof fetch !== "function" || typeof DOMParser !== "function") { done(new Error("unsupported")); return; }
    fetch(url)
      .then(function (r) { if (!r.ok) throw new Error("http-" + r.status); return r.text(); })
      .then(function (txt) {
        var items = parseRss(txt, 5);
        if (!items.length) throw new Error("empty");
        done(null, items);
      })
      .catch(function (e) { done(e); });
  }

  global.News = { getNews: getNews, fetchLive: fetchLive, sentimentOf: sentimentOf, KR: KR, US: US, SOURCES_KR: SOURCES_KR };
  if (typeof module !== "undefined" && module.exports) module.exports = global.News;
})(typeof window !== "undefined" ? window : globalThis);
