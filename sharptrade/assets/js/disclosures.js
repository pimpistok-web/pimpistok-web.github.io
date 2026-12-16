/* =========================================================
   SharpTrade All-in-One — 📋 종목 공시 · 영향도 분석
   - Disclosure Impact Classifier (호재 / 주의 / 중립 + 점수 + 한 줄 해설)
   - Curated example disclosures (deterministic, clearly labelled)
   - Live disclosures / quote / candles / news from the
     SharpTrade Cloudflare Worker (worker/worker.js)
   Exposed as window.Disclosures
   ========================================================= */
(function (global) {
  "use strict";

  var POS = "호재";
  var WARN = "주의";
  var NEU = "중립";

  /* =========================================================
     1. Impact rules
     ---------------------------------------------------------
     score > 0  → 호재 (주가에 우호적일 수 있는 재료)
     score < 0  → 주의 (희석·실적 악화·규제 등 부담 요인)
     score = 0  → 중립 (내용 확인이 필요한 형식적 공시)
     The first matching rule with the largest |score| wins.
     ========================================================= */
  var RULES = [
    /* ---------- 🟢 호재 ---------- */
    { id: "buyback", kind: POS, score: 4, tag: "자기주식 취득·소각",
      re: /(자기주식|자사주)\s*(취득|매입|소각)|자기주식취득|자사주\s*소각|share\s*buyback|repurchase/i,
      reason: "자사주 매입·소각은 유통 주식 수를 줄여 주당 가치를 높이는 대표적인 주주환원책입니다." },
    { id: "contract", kind: POS, score: 3.5, tag: "단일판매·공급계약",
      re: /단일판매|공급계약|수주|납품\s*계약|공급\s*계약\s*체결|판매\s*계약|신규\s*수주|large\s*(order|contract)|wins?\s+(a\s+)?(contract|order)/i,
      reason: "매출을 뒷받침하는 공급·수주 계약은 실적 가시성을 높여 주는 재료입니다. 계약 금액이 최근 매출 대비 얼마인지가 핵심입니다." },
    { id: "turnaround", kind: POS, score: 3.5, tag: "흑자전환",
      re: /흑자전환|흑자\s*전환|turn(ed)?\s+to\s+profit|swing\s+to\s+profit/i,
      reason: "적자에서 흑자로 돌아섰다는 뜻으로, 실적 개선 추세의 출발점이 될 수 있습니다." },
    { id: "profit-up", kind: POS, score: 2.5, tag: "실적 개선",
      re: /영업이익\s*(증가|상승|확대)|매출\s*(증가|성장)|실적\s*(개선|호조)|어닝\s*서프라이즈|beats?\s+estimates|record\s+(revenue|profit)/i,
      reason: "이익·매출이 늘었다는 공시로, 시장 예상치와 비교해 얼마나 웃도는지가 주가에 영향을 줍니다." },
    { id: "dividend", kind: POS, score: 2, tag: "배당 확대",
      re: /배당\s*(확대|증액|증가|성향)|결산\s*배당|중간\s*배당|분기\s*배당|dividend\s+(increase|raise|hike)/i,
      reason: "배당을 늘리면 배당수익률이 올라가고 현금흐름이 안정적이라는 신호로 읽힙니다." },
    { id: "patent", kind: POS, score: 2, tag: "특허 취득",
      re: /특허(권)?\s*(취득|등록|출원)|patent\s+(grant|award)/i,
      reason: "기술력의 근거가 되는 특허 확보 소식입니다. 실제 매출로 이어지는 시점이 관건입니다." },
    { id: "bonus-issue", kind: POS, score: 2.5, tag: "무상증자",
      re: /무상\s*증자|무상증자|stock\s*dividend|bonus\s*issue/i,
      reason: "무상증자는 주식 수를 늘려 주가를 낮추는 방식이라 거래 유동성이 좋아지는 효과가 있습니다(기업 가치 자체가 변하는 것은 아닙니다)." },
    { id: "clinical", kind: POS, score: 3, tag: "임상·품목 허가",
      re: /임상\s*(승인|성공|완료)|품목\s*허가|식약처\s*허가|FDA\s*(승인|허가)|IND\s*승인|approval|cleared\s+by/i,
      reason: "임상·허가 단계 통과는 신약·제품의 사업화 가능성을 높이는 재료입니다." },
    { id: "capex", kind: POS, score: 1.5, tag: "설비·공장 증설",
      re: /(설비|공장|생산능력)\s*(투자|증설|확대)|신규\s*시설\s*투자|capacity\s+expansion/i,
      reason: "증설 투자는 수요가 있다는 판단의 결과입니다. 다만 감가상각비 부담도 함께 늘어납니다." },
    { id: "stake-buy", kind: POS, score: 2, tag: "대량보유·경영권",
      re: /SC\s*13D|최대주주\s*변경|경영권\s*(인수|이전)|지분\s*인수|activist/i, unless: /13G/i,
      reason: "외부에서 지분을 사들이거나 경영권이 바뀌는 건 기업가치 재평가의 계기가 될 수 있습니다(인수 주체·조건 확인 필요)." },
    { id: "ir", kind: POS, score: 1, tag: "기업설명회(IR)",
      re: /기업설명회|IR\s*개최|컨퍼런스\s*콜|investor\s+(day|presentation)/i,
      reason: "IR은 회사가 직접 실적·계획을 설명하는 자리입니다. 가이던스가 나오면 주가 변동 요인이 됩니다." },

    /* ---------- 🔴 주의 (악재) ---------- */
    { id: "embezzle", kind: WARN, score: -5, tag: "횡령·배임",
      re: /횡령|배임|embezzlement|misappropriation/i,
      reason: "횡령·배임은 신뢰와 재무에 직접 타격을 주는 사안으로, 규모와 환수 가능성이 핵심 변수입니다." },
    { id: "going-concern", kind: WARN, score: -5, tag: "계속기업 불확실",
      re: /의견\s*거절|의견\s*한정|계속기업\s*(불확실|의문)|상장폐지|정리매매|파산|going\s*concern/i,
      reason: "감사의견 거절·계속기업 불확실성은 상장 유지와 자금 조달에 직접 영향을 주는 최상위 위험 신호입니다." },
    { id: "default", kind: WARN, score: -5, tag: "채무불이행",
      re: /채무\s*불이행|어음\s*(부도|불이행)|지급\s*불능|default|bankruptcy/i,
      reason: "채무불이행은 유동성 위기의 신호로, 회사 존속 자체가 문제가 될 수 있습니다." },
    { id: "rights-issue", kind: WARN, score: -4, tag: "유상증자",
      re: /유상\s*증자|제3자\s*배정|주주배정|제3자배정|rights\s+offering|equity\s+offering|dilut/i,
      reason: "유상증자는 새 주식을 찍어 자금을 받는 방식이라 기존 주주의 지분과 주당 가치가 희석될 수 있습니다." },
    { id: "cb-bw", kind: WARN, score: -3.5, tag: "CB·BW 발행",
      re: /전환사채|신주인수권부사채|교환사채|사모\s*사채|CB\s*발행|BW\s*발행|convertible\s+(bond|note)/i,
      reason: "전환사채·BW는 나중에 주식으로 바뀌며 물량 부담(오버행)이 생길 수 있는 조달 방식입니다." },
    { id: "capital-cut", kind: WARN, score: -3, tag: "감자",
      re: /(^|\s)감자|감자\s*결정|capital\s+reduction/i, unless: /무상\s*감자|감자\s*소각/,
      reason: "감자는 자본금을 줄여 손실을 정리하는 절차로, 재무구조에 문제가 있었다는 뜻으로 읽힙니다." },
    { id: "bonus-cut", kind: NEU, score: -1, tag: "무상감자",
      re: /무상\s*감자|감자\s*소각/i,
      reason: "무상감자는 결손을 보전하기 위해 자본금을 줄이는 절차입니다. 재무구조 정리 성격이라 주가 영향은 제한적입니다." },
    { id: "loss", kind: WARN, score: -3, tag: "영업손실·적자전환",
      re: /영업\s*손실|적자\s*전환|순\s*손실|손실\s*발생|operating\s+loss|net\s+loss/i,
      reason: "영업이익이 마이너스라는 뜻으로, 비용 구조와 회복 시점이 주가의 핵심 변수가 됩니다." },
    { id: "unfaithful", kind: WARN, score: -4, tag: "불성실공시",
      re: /불성실\s*공시|공시\s*위반|지연\s*공시|벌점/i,
      reason: "불성실공시 지정은 공시 신뢰도가 떨어졌다는 평가로, 반복되면 관리종목 지정 사유가 됩니다." },
    { id: "market-alert", kind: WARN, score: -3.5, tag: "투자주의·경고 종목",
      re: /관리\s*종목|투자\s*주의|투자\s*경고|단기\s*과열|공매도\s*과열|매매\s*정지|거래\s*정지/i,
      reason: "거래소가 투자 주의를 요구한 상태로, 변동성과 수급이 극단적으로 커진 국면입니다. 추격 매수는 특히 위험합니다." },
    { id: "litigation", kind: WARN, score: -2, tag: "소송·분쟁",
      re: /소송|분쟁|가압류|가처분|특허\s*침해|lawsuit|litigation|dispute/i,
      reason: "소송은 배상금·비용과 영업 차질로 이어질 수 있습니다. 청구 금액과 진행 단계를 확인해야 합니다." },
    { id: "recall", kind: WARN, score: -2.5, tag: "리콜·안전성",
      re: /리콜|안전성\s*(이슈|문제)|부작용|결함|recall|safety\s+issue/i,
      reason: "리콜·안전성 문제는 비용과 브랜드 신뢰에 직접 영향을 줍니다." },
    { id: "insider-sell", kind: WARN, score: -1, tag: "지분 매도·처분",
      re: /자기주식\s*처분|최대주주\s*(지분\s*)?매도|주식\s*처분|Form\s*144|^144\b|insider\s+selling/i,
      reason: "지분 처분은 시장에 물량이 풀린다는 뜻이라 단기 수급에 부담이 됩니다." },
    { id: "securities-offer", kind: WARN, score: -3, tag: "증권 발행(희석)",
      re: /424B|^S-1\b|^S-3\b|^F-1\b|신주\s*발행|증권\s*신고서|securities\s+offering/i,
      reason: "신주 발행을 동반하는 증권 등록은 기존 주주 지분 희석으로 이어질 수 있습니다." },

    /* ---------- ⚪ 중립 ---------- */
    { id: "8k", kind: NEU, score: 0.5, tag: "수시공시(8-K)",
      re: /^8-K\b/i,
      reason: "8-K는 중요 사건이 있었다는 사실만 알리는 수시공시입니다. 계약·인수·경영진 변동 등 내용에 따라 방향이 갈립니다." },
    { id: "periodic", kind: NEU, score: 0, tag: "정기보고서",
      re: /^(10-Q|10-K|20-F|40-F)\b/i,
      reason: "분기·연간 보고서는 실적과 재무 상태를 담은 정기 공시입니다. 직전 분기와 비교해 추세를 보세요." },
    { id: "6k", kind: NEU, score: 0, tag: "해외발행사 공시(6-K)",
      re: /^6-K\b/i,
      reason: "6-K는 해외 기업이 본국에서 공시한 주요 내용을 미국에 알리는 문서입니다." },
    { id: "form4", kind: NEU, score: -0.5, tag: "임원 지분 변동",
      re: /^4\s*·|^4$|Form\s*4|임원.*지분\s*변동/i,
      reason: "임원·주요주주의 지분 변동 신고입니다. 매수인지 매도인지, 규모가 얼마인지에 따라 의미가 달라집니다." },
    { id: "agm", kind: NEU, score: 0, tag: "주주총회",
      re: /주주\s*총회|소집\s*(결의|공고)|의결권|DEF\s*14A|proxy\s+statement/i,
      reason: "주주총회 관련 공시는 안건(배당·이사 선임·정관 변경)이 실제로 통과되는지가 중요합니다." },
    { id: "sc13g", kind: NEU, score: 0, tag: "대량보유 보고(수동)",
      re: /SC\s*13G/i,
      reason: "수동적 5% 이상 보유 보고입니다. 운용사·연기금의 단순 투자 목적인 경우가 많아 방향성은 중립입니다." },
    { id: "officer", kind: NEU, score: 0, tag: "임원 변경",
      re: /임원\s*(변경|선임|해임)|대표이사\s*(변경|선임|사임)|사내이사|사외이사|CEO\s+(change|transition)/i,
      reason: "인사 공시는 그 자체로 방향성이 없습니다. 교체 이유와 후임의 전략이 주가를 가릅니다." },
    { id: "correction", kind: NEU, score: 0, tag: "정정신고",
      re: /정정\s*(신고|공시)|기재\s*정정|correction|amend/i,
      reason: "앞서 낸 공시의 숫자·표현을 바로잡는 공시입니다. 무엇이 얼마나 바뀌었는지 확인해야 합니다." },
    { id: "inquiry", kind: NEU, score: 0, tag: "조회공시",
      re: /조회\s*공시|풍문|보도에\s*대한|미확정|부인/i,
      reason: "거래소가 풍문·보도의 사실 여부를 물은 공시입니다. 답변이 '미확정'이면 재료가 확정되지 않았다는 뜻입니다." },
    { id: "record-date", kind: NEU, score: 0, tag: "기준일·명부폐쇄",
      re: /주주\s*명부|기준일\s*설정|배당\s*기준일|권리\s*주주/i,
      reason: "배당·의결권을 받을 주주를 확정하는 일정 공시입니다. 주가 방향과는 직접 관계가 없습니다." },
    { id: "stake-invest", kind: NEU, score: 0.5, tag: "타법인 지분 취득",
      re: /타법인\s*주식|출자증권\s*취득|지분\s*취득|종속회사|관계사|subsidiary/i,
      reason: "다른 회사 지분을 사는 결정입니다. 사업 시너지가 있으면 긍정적이지만, 종속회사 사안이면 모회사 영향은 제한적입니다." },
    { id: "split", kind: NEU, score: 0, tag: "주식분할·병합",
      re: /액면\s*(분할|병합)|주식\s*분할|주식\s*병합|stock\s+split/i,
      reason: "액면분할·병합은 주식 수만 바꾸는 절차로 기업가치는 변하지 않습니다." },
    { id: "other", kind: NEU, score: 0, tag: "일반 공시",
      re: /.*/,
      reason: "제목만으로는 방향을 판단하기 어려운 공시입니다. 원문의 계약 규모·일정·조건을 확인하세요." }
  ];

  var MAX_SCORE = 5;

  function clean(text) {
    var t = String(text || "").trim();
    t = t.replace(/^\(주\)\s*\S+\s+/, "").replace(/^\S+\(주\)\s+/, "").replace(/^주식회사\s*\S+\s+/, "");
    return t.replace(/\s+/g, " ").trim();
  }

  /* Classify a disclosure title → { kind, score, tag, reason, ruleId } */
  function classify(title) {
    var t = clean(title);
    var best = null;
    for (var i = 0; i < RULES.length; i++) {
      var r = RULES[i];
      if (r.unless && r.unless.test(t)) continue;
      if (!r.re.test(t)) continue;
      if (!best || Math.abs(r.score) > Math.abs(best.score) + 1e-9) best = r;
    }
    if (!best) best = RULES[RULES.length - 1];
    return {
      kind: best.kind,
      score: best.score,
      tag: best.tag,
      reason: best.reason,
      ruleId: best.id
    };
  }

  function toneOfScore(score) {
    if (score >= 1.2) return "pos";
    if (score <= -1.2) return "warn";
    return "neu";
  }

  /* Attach classification to a list of disclosures */
  function annotate(items) {
    return (items || []).map(function (it) {
      var c = classify(it.title);
      return Object.assign({}, it, { impact: c });
    });
  }

  /* Overall read of a disclosure list */
  function summarize(items) {
    var list = items || [];
    var pos = 0, warn = 0, neu = 0, sum = 0;
    list.forEach(function (it) {
      var c = it.impact || classify(it.title);
      if (c.score > 0.2) pos++;
      else if (c.score < -0.2) warn++;
      else neu++;
      sum += c.score;
    });
    var n = list.length;
    var avg = n ? sum / n : 0;
    var recent = list.slice(0, 3);
    var recentAvg = recent.length ? recent.reduce(function (a, it) {
      return a + (it.impact || classify(it.title)).score;
    }, 0) / recent.length : 0;
    var tone = toneOfScore(recentAvg);
    var verdict = tone === "pos" ? "호재 우위" : tone === "warn" ? "주의 우위" : "중립";
    return {
      count: n, pos: pos, warn: warn, neu: neu,
      sum: Number(sum.toFixed(1)),
      avg: Number(avg.toFixed(1)),
      recentAvg: Number(recentAvg.toFixed(1)),
      tone: tone,
      verdict: verdict
    };
  }

  /* =========================================================
     2. Curated example disclosures (offline / before the Worker)
     ========================================================= */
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

  function fill(str, name) { return String(str).replace(/%s/g, name); }

  /* %s = 회사명 */
  var EXAMPLES_KR = [
    { t: "%s, 단일판매·공급계약 체결 (계약금액 128억원 · 최근 매출액 대비 18.4%)", src: "KOSCOM", h: 20 },
    { t: "자기주식 취득 결정 (보통주 15만주 · 약 32억원)", src: "KOSCOM", h: 17 },
    { t: "영업(잠정)실적 공정공시 — 영업이익 24억원 (전년 동기 대비 흑자전환)", src: "KOSCOM", h: 19 },
    { t: "%s, 특허권 취득 (양자내성암호 가속 처리 장치)", src: "KOSCOM", h: 16 },
    { t: "유상증자 결정 (제3자배정 180억원 · 신주 240만주)", src: "KOSCOM", h: 18 },
    { t: "전환사채(CB) 발행 결정 (80억원 · 표면이자 2.0%, 만기 5년)", src: "KOSCOM", h: 15 },
    { t: "조회공시 요구(풍문 또는 보도)에 대한 답변(미확정)", src: "KOSCOM", h: 14 },
    { t: "정기주주총회 소집 결의 (제28기)", src: "KOSCOM", h: 13 },
    { t: "임원(사내이사) 선임", src: "KOSCOM", h: 12 },
    { t: "주주명부 폐쇄기간 또는 기준일 설정", src: "KOSCOM", h: 11 },
    { t: "기업설명회(IR) 개최 안내 (국내 기관투자자 대상)", src: "KOSCOM", h: 10 },
    { t: "타법인 주식 및 출자증권 취득결정 (종속회사의 주요경영사항)", src: "KOSCOM", h: 9 },
    { t: "[투자주의] 단기과열종목 지정예고", src: "KOSCOM", h: 8 },
    { t: "불성실공시법인 지정 예고 (공시 지연)", src: "KOSCOM", h: 7 },
    { t: "배당 정책 변경 — 결산배당 주당 120원 (전년 80원)", src: "KOSCOM", h: 6 }
  ];

  var EXAMPLES_US = [
    { t: "8-K · 수시공시 — 주요 경영사항(대형 공급 계약 체결)", src: "SEC EDGAR", h: 21 },
    { t: "10-Q · 분기보고서 — 매출 컨센서스 상회", src: "SEC EDGAR", h: 20 },
    { t: "4 · 임원·주요주주 지분 변동 (CEO 12,000주 매도)", src: "SEC EDGAR", h: 18 },
    { t: "8-K · 수시공시 — 30억 달러 규모 자사주 매입 승인", src: "SEC EDGAR", h: 17 },
    { t: "424B5 · 증권 발행(희석 가능) — 전환사채 20억 달러", src: "SEC EDGAR", h: 15 },
    { t: "SC 13G · 5% 이상 대량보유 보고(수동적)", src: "SEC EDGAR", h: 13 },
    { t: "DEF 14A · 주주총회 위임장 — 이사 3인 선임 안건", src: "SEC EDGAR", h: 12 },
    { t: "8-K · 수시공시 — 최고재무책임자(CFO) 사임", src: "SEC EDGAR", h: 10 },
    { t: "144 · 기존주주 매도 예고", src: "SEC EDGAR", h: 8 },
    { t: "10-K · 연간보고서 — 영업이익 전년 대비 개선", src: "SEC EDGAR", h: 6 }
  ];

  function exampleDisclosures(stock) {
    var market = stock && stock.market === "US" ? "US" : "KR";
    var pool = (market === "KR" ? EXAMPLES_KR : EXAMPLES_US).slice();
    var rand = rng(hashStr((stock && stock.code ? stock.code : "x") + "|disc"));
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
    }
    var name = market === "KR" ? (stock.name || stock.code) : (stock.en || stock.name || stock.code);
    var picked = pool.slice(0, 6);
    var out = picked.map(function (row, idx) {
      return {
        id: "example-" + idx,
        title: fill(row.t, name),
        date: weekdayISO(row.h),
        time: "",
        source: row.src,
        link: "",
        example: true
      };
    });
    out.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    return out;
  }

  /* =========================================================
     3. Live data from the SharpTrade Worker
     ========================================================= */
  function normalizeBase(raw) {
    var s = String(raw || "").trim();
    if (!s) return "";
    if (!/^https?:\/\//i.test(s)) s = "https://" + s;
    s = s.replace(/\/+$/, "");
    if (!/^https?:\/\/[^\s/]+/i.test(s)) return "";
    return s;
  }

  function requestJson(url, timeoutMs, cb) {
    var done = false;
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (done) return;
      done = true;
      if (ctrl) { try { ctrl.abort(); } catch (e) { /* ignore */ } }
      cb(new Error("timeout"));
    }, timeoutMs || 12000);

    function finish(err, data) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      cb(err, data);
    }

    if (typeof fetch !== "function") { finish(new Error("unsupported")); return; }
    fetch(url, { headers: { Accept: "application/json" }, signal: ctrl ? ctrl.signal : undefined })
      .then(function (res) {
        return res.text().then(function (txt) {
          var data = null;
          try { data = JSON.parse(txt); } catch (e) { data = null; }
          if (!res.ok) {
            var msg = (data && (data.error || (data.errors && JSON.stringify(data.errors)))) || ("HTTP " + res.status);
            throw new Error(msg);
          }
          if (!data) throw new Error("bad-json");
          return data;
        });
      })
      .then(function (data) { finish(null, data); })
      .catch(function (e) { finish(e); });
  }

  /* GET /health — used by the settings "연결 테스트" button */
  function checkHealth(base, cb) {
    var b = normalizeBase(base);
    if (!b) { cb(new Error("worker-url")); return; }
    requestJson(b + "/health", 8000, function (err, data) {
      if (err) { cb(err); return; }
      if (!data || data.ok !== true) { cb(new Error("not-sharptrade-worker")); return; }
      cb(null, data);
    });
  }

  /* GET /api/stock — quote + candles + news + disclosures in one round trip */
  function fetchLive(base, stock, cb) {
    var b = normalizeBase(base);
    if (!b) { cb(new Error("worker-url")); return; }
    var url = b + "/api/stock?code=" + encodeURIComponent(stock.code) +
      "&market=" + encodeURIComponent(stock.market || "KR") +
      "&days=180" +
      (stock.name ? "&name=" + encodeURIComponent(stock.name) : "");
    requestJson(url, 15000, function (err, data) {
      if (err) { cb(err); return; }
      if (!data || data.ok !== true) { cb(new Error((data && data.error) || "worker-error")); return; }
      cb(null, {
        quote: data.quote || null,
        candles: Array.isArray(data.candles) ? data.candles : [],
        news: Array.isArray(data.news) ? data.news : [],
        disclosures: annotate(data.disclosures || []),
        sources: data.sources || [],
        elapsedMs: data.elapsedMs || null,
        errors: data.errors || null,
        fetchedAt: data.fetchedAt || new Date().toISOString()
      });
    });
  }

  var api = {
    POS: POS, WARN: WARN, NEU: NEU,
    RULES: RULES,
    classify: classify,
    annotate: annotate,
    summarize: summarize,
    toneOfScore: toneOfScore,
    exampleDisclosures: exampleDisclosures,
    normalizeBase: normalizeBase,
    checkHealth: checkHealth,
    fetchLive: fetchLive
  };

  global.Disclosures = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
