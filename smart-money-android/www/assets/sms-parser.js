/* ============================================================
   스마트 가계부 · 차계부 올인원 — 결제 문자(SMS/알림) 파서
   한국 카드사·은행·간편결제 승인/입출금/취소 문자 여러 줄을
   {구분, 금액, 날짜·시각, 결제수단, 할부, 가맹점(메모), 카테고리} 로 변환
   ============================================================ */
(function () {
  'use strict';

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymdOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function escapeRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  /* ---------- 카드사 · 은행 · 간편결제 이름 ---------- */
  var CARD_COMPANIES = [
    'KB국민카드', '국민카드', '신한카드', '삼성카드', '현대카드', '롯데카드', '하나카드', '우리카드',
    'NH농협카드', '농협카드', 'BC카드', '비씨카드', 'IBK카드', '기업카드', '부산카드', '대구카드',
    '광주카드', '전북카드', '제주카드', '우체국카드', '씨티카드', 'Citi카드', '한미카드',
    '신한체크카드', '국민체크카드', 'KB국민체크카드', '삼성체크카드', '현대체크카드', '롯데체크카드',
    '하나체크카드', '우리체크카드', 'NH농협체크카드', '농협체크카드', 'BC체크카드', '비씨체크카드',
    '카카오뱅크체크카드', '카카오뱅크카드', '토스뱅크체크카드', '토스뱅크카드', '케이뱅크체크카드', '케이뱅크카드',
    'Samsung Card', 'Shinhan Card', 'Hyundai Card', 'KB Kookmin Card', 'Lotte Card', 'Hana Card', 'Woori Card', 'BC Card'
  ];
  var BANK_NAMES = [
    'KB국민은행', '국민은행', '신한은행', '우리은행', '하나은행', 'NH농협은행', '농협은행', 'NH농협', '농협',
    'IBK기업은행', '기업은행', 'IBK', 'BNK부산은행', '부산은행', '대구은행', 'iM뱅크', 'IM뱅크', '광주은행',
    '전북은행', '제주은행', '수협은행', '수협', '신협', '새마을금고', '우체국', '케이뱅크', '카카오뱅크', '토스뱅크',
    'SC제일은행', '제일은행', '한국씨티은행', '씨티은행'
  ];
  var PAY_NAMES = [
    '카카오페이', '네이버페이', '토스페이', '삼성페이', '애플페이', 'LG페이', '차이페이', '페이코',
    '휴대폰결제', '휴대폰 소액결제', '소액결제'
  ];
  function sortLongFirst(arr) {
    return arr.slice().sort(function (a, b) { return b.length - a.length; });
  }
  var ALL_NAMES = sortLongFirst(CARD_COMPANIES.concat(BANK_NAMES, PAY_NAMES));

  function findName(text, list) {
    var sorted = sortLongFirst(list);
    for (var i = 0; i < sorted.length; i++) {
      var n = sorted[i];
      if (!n) continue;
      if (/[A-Za-z]/.test(n)) {
        var re = new RegExp(escapeRe(n).replace(/\s+/g, '\\s*'), 'i');
        if (re.test(text)) return n;
      } else if (text.indexOf(n) >= 0) {
        return n;
      }
    }
    return '';
  }

  /* ---------- 가맹점 키워드 → 카테고리 추천 ---------- */
  var EXPENSE_RULES = [
    { cat: '카페', re: /스타벅스|이디야|투썸|메가커피|메가엠지씨|컴포즈|빽다방|커피|카페|폴바셋|할리스|커피빈|탐앤탐스|매머드|파스쿠찌|엔제리너스|공차|던킨|뚜레쥬르|파리바게뜨|베이커리|빵집|크리스피|샐리|탐앤/ },
    { cat: '교통/차량', re: /주유|SK에너지|에스케이에너지|GS칼텍스|지에스칼텍스|S-?\s?OIL|에쓰오일|오일뱅크|알뜰주유|엔크린|충전소|LPG|가스충전|하이패스|통행료|한국도로공사|주차|택시|카카오T|카카오택시|우버|타다|버스|지하철|교통카드|티머니|캐시비|KTX|SRT|코레일|기차|세차|정비|타이어|오일교환|쏘카|그린카|렌터카/ },
    { cat: '마트', re: /롯데마트|이마트|코스트코|홈플러스|하나로마트|농협하나로|메가마트|탑마트|GS더프레시|지에스더프레시|노브랜드|마켓컬리|컬리|쿠팡프레시|오아시스|트레이더스|위메프마트|정육|청과|수산|야채|과일가게/ },
    { cat: '식비', re: /편의점|GS25|지에스25|(?:^|[^A-Za-z])CU(?:[^A-Za-z]|$)|씨유|세븐일레븐|이마트24|미니스톱|식자재|반찬|도시락|삼각김밥|김밥천국|분식|정육점|식료품/ },
    { cat: '외식', re: /배달의민족|배민|요기요|쿠팡이츠|식당|국수|김밥|치킨|피자|족발|보쌈|삼겹살|고기|돈가스|돈까스|초밥|스시|라멘|우동|냉면|국밥|백반|뷔페|맥도날드|롯데리아|버거킹|KFC|맘스터치|서브웨이|도미노|교촌|BHC|파파존스|덮밥|죽집|포차|호프|이자카야|푸드코트|한식|중식|일식|양식|음식점|주점|술집|찌개|탕집|고깃집|횟집|샤브샤브/ },
    { cat: '주거/통신', re: /관리비|전기요금|한국전력|도시가스|가스요금|수도요금|상수도|상하수도|SKT|SK텔레콤|LGU\+|LG유플러스|유플러스|KT|통신비|통신요금|인터넷|휴대폰|핸드폰|월세|임대료|아파트|공과금|정수기|렌탈|난방비|주택/ },
    { cat: '건강', re: /약국|병원|의원|치과|한의원|내과|외과|정형외과|안과|이비인후과|피부과|산부인과|소아과|비뇨기과|건강검진|검진|헬스장|헬스|요가|필라테스|영양제|한약|감기약|클리닉|한의/ },
    { cat: '문화', re: /CGV|메가박스|롯데시네마|시네마|영화|교보문고|반디앤루니스|알라딘|예스24|공연|콘서트|전시|박물관|미술관|넷플릭스|유튜브|티빙|웨이브|왓챠|디즈니|쿠팡플레이|멜론|지니뮤직|벅스|플로|도서|서점|게임|스팀|넥슨|엔씨|노래방|코인노래방|영화관/ },
    { cat: '교육', re: /학원|인강|강의|교재|스터디|학습|어학|클래스101|유데미|udemy|과외|독서실|문제집/ },
    { cat: '쇼핑', re: /무신사|쿠팡|네이버쇼핑|11번가|G마켓|지마켓|옥션|SSG|위메프|티몬|알리|테무|올리브영|다이소|이케아|유니클로|자라|H&M|백화점|아울렛|잡화|의류|신발|패션|생활용품|화장품|향수/ },
    { cat: '경조사', re: /축의금|조의금|경조사|청첩장|부조|화환|결혼식|장례|돌잔치/ }
  ];

  function isFuelText(text) {
    return /주유|SK에너지|에스케이에너지|GS칼텍스|지에스칼텍스|S-?\s?OIL|에쓰오일|오일뱅크|알뜰주유|엔크린|주유소|충전소|LPG|가스충전|셀프주유/.test(text || '');
  }

  function suggestCategory(memo, type, raw) {
    var text = String(memo || '') + ' ' + String(raw || '');
    if (type === 'income') {
      if (/급여|월급|상여|성과급|보너스|임금/.test(text)) return '급여';
      if (/이자|배당|예금|적금|펀드|주식|수익|환급/.test(text)) return '금융수입';
      if (/중고|판매|당근|번개장터|플리마켓/.test(text)) return '중고판매';
      if (/부업|프리랜서|외주|용역|알바/.test(text)) return '부수입';
      return '기타수입';
    }
    for (var i = 0; i < EXPENSE_RULES.length; i++) {
      if (EXPENSE_RULES[i].re.test(text)) return EXPENSE_RULES[i].cat;
    }
    return '기타';
  }

  /* ---------- 금액 추출 ---------- */
  function extractAmount(text) {
    var w = String(text || '').replace(
      /(잔액|잔여|가용\s*한도|가용한도|사용\s*가능\s*금액|사용가능금액|사용\s*한도|한도|누적|포인트|적립|수수료|부가세|세금)\s*:?\s*[\d,]+\s*원?/g, ' ');
    var re = /(\d{1,3}(?:,\d{3})+|\d{3,})\s*원/g, m, best = 0;
    while ((m = re.exec(w))) {
      var v = parseInt(m[1].replace(/,/g, ''), 10);
      if (v >= 10) { best = v; break; }
    }
    if (!best) {
      var re2 = /(\d{1,3}(?:,\d{3})+)/g;
      while ((m = re2.exec(w))) {
        var v2 = parseInt(m[1].replace(/,/g, ''), 10);
        if (v2 >= 100) { best = v2; break; }
      }
    }
    if (!best) {
      var m3 = w.match(/(?:승인|출금|입금|결제)\s*:?\s*(\d{3,})/);
      if (m3) best = parseInt(m3[1], 10);
    }
    return best;
  }

  /* ---------- 날짜 · 시각 추출 ---------- */
  function validYmd(y, mo, d) {
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return '';
    return ymdOf(dt);
  }

  function extractDateTime(text, now) {
    var w = String(text || '');
    var date = '', time = '';
    var y = 0, mo = 0, d = 0;
    var m = w.match(/(20\d{2})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})/);
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    if (!y) {
      m = w.match(/(?:^|[^\d])(\d{1,2})\s*[\/.\-]\s*(\d{1,2})(?=[^\d]|$)/);
      if (m) { mo = +m[1]; d = +m[2]; }
      if (!mo) {
        m = w.match(/(?:^|[^\d])(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
        if (m) { mo = +m[1]; d = +m[2]; }
      }
    }
    if (mo && d) {
      if (!y) {
        var todayStr = ymdOf(now);
        var cy = now.getFullYear();
        var cand = validYmd(cy, mo, d);
        if (cand && cand > todayStr) cy -= 1;
        y = cy;
      }
      date = validYmd(y, mo, d);
    }
    if (!date) date = ymdOf(now);

    var tm = w.match(/(오전|오후|AM|PM)?\s*(\d{1,2}):(\d{2})(?::\d{2})?/i);
    if (tm) {
      var mer = (tm[1] || '').toUpperCase();
      var hh = parseInt(tm[2], 10), mm = parseInt(tm[3], 10);
      if (mer === '오후' || mer === 'PM') { if (hh < 12) hh += 12; }
      else if (mer === '오전' || mer === 'AM') { if (hh === 12) hh = 0; }
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) time = pad(hh) + ':' + pad(mm);
    }
    if (!time) time = pad(now.getHours()) + ':' + pad(now.getMinutes());
    return { date: date, time: time };
  }

  /* ---------- 할부 개월 ---------- */
  function extractInstallment(text) {
    var im = String(text || '').match(/할부\s*(\d{1,2})\s*개월|(\d{1,2})\s*개월/);
    if (!im) return 1;
    var mm = parseInt(im[1] || im[2], 10);
    if (mm >= 2 && mm <= 24) return mm;
    return 1;
  }

  /* ---------- 가맹점(메모) 추출 ---------- */
  var KEYWORDS = [
    '승인취소', '결제취소', '이체완료', '출금완료', '입금완료', '결제완료', '승인완료', '납부완료', '사용완료',
    '자동이체', '계좌이체', '무료수신거부', '수신거부', '입출금알림', '입출금', 'Web발신', '웹발신', '국제발신',
    '알림톡', 'MMS', 'SMS', '광고', '승인내역', '거래내역', '승인금액', '결제금액', '입금금액', '출금금액',
    '승인', '취소', '입금', '출금', '결제', '완료', '이체', '납부', '청구', '사용', '알림', '안내',
    '신용', '체크', '잔액', '가용한도', '한도', '포인트', '적립', '내역', '금액', '고객', '주식회사', '카드', '은행', '페이'
  ];
  var KEYWORDS_SORTED = sortLongFirst(KEYWORDS);

  function extractMemo(block) {
    var s = String(block || '');
    s = s.replace(/\[[^\]]*\]/g, ' ');                                   // [Web발신], [KB국민카드], [5개월 할부], [입출금]
    s = s.replace(/\((?:광고|안내|알림|주)\)/g, ' ');
    s = s.replace(/\(\s*\d{2,4}\s*\)/g, ' ');                            // 카드 끝 4자리 (1234)
    for (var i = 0; i < ALL_NAMES.length; i++) {
      var n = ALL_NAMES[i];
      if (!n) continue;
      if (/[A-Za-z]/.test(n)) {
        s = s.replace(new RegExp(escapeRe(n).replace(/\s+/g, '\\s*'), 'gi'), ' ');
      } else {
        s = s.replace(new RegExp(escapeRe(n), 'g'), ' ');
      }
    }
    s = s.replace(/\d{2,4}-\d{3,4}-\d{4}/g, ' ');                        // 휴대폰 번호
    s = s.replace(/\d{2,6}-\d{2,6}-\d{2,7}/g, ' ');                      // 계좌번호
    s = s.replace(/\d{2,4}-\d{2,4}-\d{4,7}/g, ' ');
    s = s.replace(/(^|\s)\d{8,16}(?=\s|$)/g, ' ');                       // 하이픈 없는 계좌번호
    s = s.replace(/(^|\s)\d{3,4}(?=\s|$)/g, ' ');                        // 카드 끝 4자리 단독
    s = s.replace(/[가-힣]{1,2}\*{1,3}[가-힣]?/g, ' ');                  // 김*성 마스킹 이름
    s = s.replace(/\*{2,}[가-힣]?/g, ' ');
    s = s.replace(/20\d{2}\s*[.\-\/]\s*\d{1,2}\s*[.\-\/]\s*\d{1,2}/g, ' ');
    s = s.replace(/\d{1,2}\s*[\/.\-]\s*\d{1,2}/g, ' ');
    s = s.replace(/\d{1,2}\s*월\s*\d{1,2}\s*일/g, ' ');
    s = s.replace(/(오전|오후|AM|PM)?\s*\d{1,2}:\d{2}(?::\d{2})?/gi, ' ');
    s = s.replace(/\d{1,3}(?:,\d{3})+\s*원?/g, ' ');                     // 18,500원 · 3,200,000원
    s = s.replace(/\d+\s*원/g, ' ');
    s = s.replace(/(?:부분\s*)?무이자|일시불|할부|\d{1,2}\s*개월/g, ' ');
    for (var k = 0; k < KEYWORDS_SORTED.length; k++) {
      s = s.replace(new RegExp(escapeRe(KEYWORDS_SORTED[k]), 'g'), ' ');
    }
    s = s.replace(/님(?=\s|$)/g, ' ');
    s = s.replace(/[()\[\]{}<>.,:;\/\\_·•|*~'"`]/g, ' ');
    s = s.replace(/(^|\s)-+|-+(\s|$)/g, ' ');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
  }

  /* ---------- 메시지 블록 분리 ---------- */
  function hasAmountSignal(text) {
    return /(\d{1,3}(?:,\d{3})+|\d{3,})\s*원/.test(text) || /\d{1,3}(?:,\d{3})+/.test(text);
  }
  function hasSignalWord(text) {
    return /승인|취소|입금|출금|결제|이체|납부|사용|완료/.test(text);
  }
  function splitBlocks(text) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    var blocks = [], cur = '';
    function flush() { if (cur.trim()) blocks.push(cur.trim()); cur = ''; }
    var hasAmt = function (t) { return hasAmountSignal(t); };
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) { flush(); continue; }
      var startsWeb = /^\[?\s*(Web발신|웹발신|국제발신|MMS|SMS|광고)/i.test(line);
      var startsMsg = hasAmt(line) && hasSignalWord(line);
      if (cur) {
        if (startsWeb) flush();
        else if (startsMsg && hasAmt(cur)) flush();
        else if (startsMsg && !hasAmt(cur) && hasSignalWord(cur) && /(승인|입금|출금|결제|취소)\s*$/.test(cur)) flush();
      }
      cur += (cur ? ' ' : '') + line;
    }
    flush();
    return blocks;
  }

  /* ---------- 단일 메시지 파싱 ---------- */
  function parseBlock(raw, now) {
    var orig = String(raw || '').replace(/\s+/g, ' ').trim();
    if (!orig) return null;
    var amount = extractAmount(orig);
    if (!(amount > 0)) return null;

    var cancelled = /승인\s*취소|결제\s*취소|취소\s*(승인|완료)?|환불/.test(orig);
    var dt = extractDateTime(orig, now);

    var noHeader = orig.replace(/\[?\s*(입출금\s*알림|입출금|계좌\s*입출금|뱅킹\s*알림|거래\s*알림|출금\s*알림|입금\s*알림|사용\s*가능\s*금액|사용가능금액)\s*\]?/g, ' ');
    var incHit = /(입금|받음|수취|송금\s*받)/.test(noHeader);
    var expHit = /(출금|승인|결제|납부|청구|자동이체)/.test(noHeader);
    var type;
    if (incHit && !/(출금|승인|결제|납부)/.test(noHeader)) type = 'income';
    else if (expHit) type = 'expense';
    else if (incHit) type = 'income';
    else type = 'expense';

    var cardMatch = findName(orig, CARD_COMPANIES);
    var bankMatch = findName(orig, BANK_NAMES);
    var payMatch = findName(orig, PAY_NAMES);
    var payLabel = cardMatch || payMatch || bankMatch || '';
    if (!payLabel) {
      var gm = orig.match(/([가-힣A-Za-z]{2,8}\s?체크\s?카드|[가-힣A-Za-z]{2,6}\s?카드)/);
      if (gm && gm[1].replace(/\s/g, '') !== '카드' && gm[1].replace(/\s/g, '') !== '신용카드') payLabel = gm[1].replace(/\s+/g, ' ');
    }
    var payment = 'credit';
    if (type === 'income') payment = 'account';
    else if (/체크\s*카드|체크카드|체크\s*승인|체크\s*결제|뱅크\s*카드|뱅크카드/.test(orig)) payment = 'debit';
    else if (cardMatch) payment = 'credit';
    else if (bankMatch) payment = 'account';
    else if (payMatch) payment = 'credit';
    else if (/계좌|출금|입출금/.test(orig)) payment = 'account';
    else if (/현금/.test(orig)) payment = 'cash';

    var installment = type === 'expense' ? extractInstallment(orig) : 1;

    var memo = extractMemo(orig);
    if (!memo) {
      if (type === 'income') memo = payLabel ? payLabel + ' 입금' : '계좌 입금';
      else if (/출금/.test(noHeader)) memo = payLabel ? payLabel + ' 출금' : '계좌 출금';
      else memo = payLabel ? payLabel + ' 결제' : '카드 결제';
    }
    var category = suggestCategory(memo, type, orig);
    var fuel = type === 'expense' && (isFuelText(memo) || isFuelText(orig));

    return {
      raw: orig, cancelled: cancelled, type: type, amount: amount,
      date: dt.date, time: dt.time, category: category, payment: payment, payLabel: payLabel,
      installment: installment, memo: memo, fuel: fuel
    };
  }

  /* ---------- 공개 API ---------- */
  function parse(text, opts) {
    opts = opts || {};
    var now = opts.now ? new Date(opts.now) : new Date();
    var blocks = splitBlocks(text);
    var out = [];
    for (var i = 0; i < blocks.length; i++) {
      var item = parseBlock(blocks[i], now);
      if (item) { item.idx = out.length; out.push(item); }
    }
    return out;
  }

  window.SmsParser = {
    parse: parse,
    parseOne: function (line, opts) { return parseBlock(line, opts && opts.now ? new Date(opts.now) : new Date()); },
    suggestCategory: suggestCategory,
    isFuelText: isFuelText,
    extractAmount: extractAmount,
    extractDateTime: extractDateTime,
    extractMemo: extractMemo
  };
})();
