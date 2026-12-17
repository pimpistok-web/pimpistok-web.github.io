/* Seasonal Calendar — holiday engine (multi-year, worldwide)
   - Built-in verified data: KR 2026–2030 (KASA 月曆要項 / 관공서의 공휴일에 관한 규정)
     plus rule-computed US · JP · GB · CA · AU for any year (offline fallback).
   - Everything else: Nager.Date public holiday API (keyless, CORS) with
     in-memory + localStorage cache per (year, country).
   Public API (window.SeasonHolidays):
     get(year, code)   -> { list, notable, source, loading }
     ensure(year, code)-> Promise<{ list, notable, source }>
     nameOf(entry, lang, code) -> string
     typeLabel(entry, lang) -> i18n key
*/
(function (global) {
  "use strict";
  var D = global.CALENDAR_DATA;
  var API = "https://date.nager.at/api/v3/PublicHolidays/";
  var LS_PREFIX = "seasonCalendar.v4.holidays.";
  var LS_TTL = 30 * 86400000; /* 30 days */
  var MIN_YEAR = 1900, MAX_YEAR = 2100;

  var mem = {};        /* "2027-KR" -> { list, notable, source, at } */
  var inflight = {};   /* "2027-KR" -> Promise */
  var listeners = [];

  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function keyOf(y, m, d) { return y + "-" + pad2(m) + "-" + pad2(d); }
  function objKey(y, code) { return y + "-" + code; }

  /* ---------------- helpers ---------------- */
  function dowOf(y, m, d) { return new Date(y, m - 1, d).getDay(); }
  function addDays(dateStr, n) {
    var p = dateStr.split("-");
    var dt = new Date(+p[0], +p[1] - 1, +p[2]);
    dt.setDate(dt.getDate() + n);
    return keyOf(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }
  function parseDate(dateStr) {
    var p = String(dateStr).split("-");
    return { y: +p[0], m: +p[1], d: +p[2] };
  }
  function nthWeekday(y, m, weekday, n) {
    var first = new Date(y, m - 1, 1).getDay();
    var day = 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
    return keyOf(y, m, day);
  }
  function lastWeekday(y, m, weekday) {
    var last = new Date(y, m, 0).getDate();
    var dow = new Date(y, m - 1, last).getDay();
    var day = last - ((dow - weekday + 7) % 7);
    return keyOf(y, m, day);
  }
  function easter(y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4,
      f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
      i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7,
      m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31),
      da = ((h + l - 7 * m + 114) % 31) + 1;
    return keyOf(y, mo, da);
  }
  function isWeekend(dateStr) {
    var p = parseDate(dateStr);
    var dow = dowOf(p.y, p.m, p.d);
    return dow === 0 || dow === 6;
  }
  /* next date that is not already a holiday */
  function nextFree(dateStr, taken) {
    var cur = addDays(dateStr, 1);
    var guard = 0;
    while ((isWeekend(cur) || (taken && taken[cur])) && guard < 60) {
      cur = addDays(cur, 1);
      guard++;
    }
    return cur;
  }
  /* US federal: Sat -> previous Friday, Sun -> following Monday */
  function usObserved(dateStr) {
    var p = parseDate(dateStr);
    var dow = dowOf(p.y, p.m, p.d);
    if (dow === 6) return addDays(dateStr, -1);
    if (dow === 0) return addDays(dateStr, 1);
    return dateStr;
  }
  /* Commonwealth style: Sat/Sun -> following Monday */
  function nextWeekday(dateStr) {
    var cur = dateStr, guard = 0;
    while (isWeekend(cur) && guard < 7) { cur = addDays(cur, 1); guard++; }
    return cur;
  }

  function E(date, en, ko, type, note, loc) {
    return { d: date, en: en, ko: ko || "", t: type || "public", note: note || null, loc: loc || "" };
  }

  /* ---------------- KR 2026–2030 (verified) ----------------
     Source: 한국천문연구원 달력자료 / 우주항공청 월력요항, 관공서의 공휴일에 관한 규정(2026 개정: 노동절·제헌절).
     Types: public = 공휴일, sub = 대체공휴일. */
  var KR = {
    2026: [
      E("2026-01-01", "New Year's Day", "신정"),
      E("2026-02-16", "Seollal Holiday", "설날 연휴", "public", { ko: "음력 12/30", en: "Lunar 12/30" }),
      E("2026-02-17", "Seollal (Lunar New Year)", "설날", "public", { ko: "음력 1/1", en: "Lunar 1/1" }),
      E("2026-02-18", "Seollal Holiday", "설날 연휴", "public", { ko: "음력 1/2", en: "Lunar 1/2" }),
      E("2026-03-01", "Independence Movement Day", "삼일절"),
      E("2026-03-02", "Independence Movement Day (substitute)", "삼일절 대체공휴일", "sub", { ko: "삼일절(3/1) 대체", en: "Substitute for Mar 1" }),
      E("2026-05-01", "Labour Day", "노동절"),
      E("2026-05-05", "Children's Day", "어린이날"),
      E("2026-05-24", "Buddha's Birthday", "부처님오신날", "public", { ko: "음력 4/8", en: "Lunar 4/8" }),
      E("2026-05-25", "Buddha's Birthday (substitute)", "부처님오신날 대체공휴일", "sub", { ko: "부처님오신날(5/24) 대체", en: "Substitute for May 24" }),
      E("2026-06-03", "Local Election Day", "전국동시지방선거일"),
      E("2026-06-06", "Memorial Day", "현충일"),
      E("2026-07-17", "Constitution Day", "제헌절"),
      E("2026-08-15", "Liberation Day", "광복절"),
      E("2026-08-17", "Liberation Day (substitute)", "광복절 대체공휴일", "sub", { ko: "광복절(8/15) 대체", en: "Substitute for Aug 15" }),
      E("2026-09-24", "Chuseok Holiday", "추석 연휴", "public", { ko: "음력 8/14", en: "Lunar 8/14" }),
      E("2026-09-25", "Chuseok (Korean Thanksgiving)", "추석", "public", { ko: "음력 8/15", en: "Lunar 8/15" }),
      E("2026-09-26", "Chuseok Holiday", "추석 연휴", "public", { ko: "음력 8/16", en: "Lunar 8/16" }),
      E("2026-10-03", "National Foundation Day", "개천절"),
      E("2026-10-05", "National Foundation Day (substitute)", "개천절 대체공휴일", "sub", { ko: "개천절(10/3) 대체", en: "Substitute for Oct 3" }),
      E("2026-10-09", "Hangul Day", "한글날"),
      E("2026-12-25", "Christmas Day", "기독탄신일")
    ],
    2027: [
      E("2027-01-01", "New Year's Day", "신정"),
      E("2027-02-06", "Seollal Holiday", "설날 연휴", "public", { ko: "음력 12/30", en: "Lunar 12/30" }),
      E("2027-02-07", "Seollal (Lunar New Year)", "설날", "public", { ko: "음력 1/1", en: "Lunar 1/1" }),
      E("2027-02-08", "Seollal Holiday", "설날 연휴", "public", { ko: "음력 1/2", en: "Lunar 1/2" }),
      E("2027-02-09", "Seollal (substitute)", "설날 대체공휴일", "sub", { ko: "설날(2/7) 대체", en: "Substitute for Feb 7" }),
      E("2027-03-01", "Independence Movement Day", "삼일절"),
      E("2027-05-01", "Labour Day", "노동절"),
      E("2027-05-03", "Labour Day (substitute)", "노동절 대체공휴일", "sub", { ko: "노동절(5/1) 대체", en: "Substitute for May 1" }),
      E("2027-05-05", "Children's Day", "어린이날"),
      E("2027-05-13", "Buddha's Birthday", "부처님오신날", "public", { ko: "음력 4/8", en: "Lunar 4/8" }),
      E("2027-06-06", "Memorial Day", "현충일"),
      E("2027-07-17", "Constitution Day", "제헌절"),
      E("2027-07-19", "Constitution Day (substitute)", "제헌절 대체공휴일", "sub", { ko: "제헌절(7/17) 대체", en: "Substitute for Jul 17" }),
      E("2027-08-15", "Liberation Day", "광복절"),
      E("2027-08-16", "Liberation Day (substitute)", "광복절 대체공휴일", "sub", { ko: "광복절(8/15) 대체", en: "Substitute for Aug 15" }),
      E("2027-09-14", "Chuseok Holiday", "추석 연휴", "public", { ko: "음력 8/14", en: "Lunar 8/14" }),
      E("2027-09-15", "Chuseok (Korean Thanksgiving)", "추석", "public", { ko: "음력 8/15", en: "Lunar 8/15" }),
      E("2027-09-16", "Chuseok Holiday", "추석 연휴", "public", { ko: "음력 8/16", en: "Lunar 8/16" }),
      E("2027-10-03", "National Foundation Day", "개천절"),
      E("2027-10-04", "National Foundation Day (substitute)", "개천절 대체공휴일", "sub", { ko: "개천절(10/3) 대체", en: "Substitute for Oct 3" }),
      E("2027-10-09", "Hangul Day", "한글날"),
      E("2027-10-11", "Hangul Day (substitute)", "한글날 대체공휴일", "sub", { ko: "한글날(10/9) 대체", en: "Substitute for Oct 9" }),
      E("2027-12-25", "Christmas Day", "기독탄신일"),
      E("2027-12-27", "Christmas Day (substitute)", "기독탄신일 대체공휴일", "sub", { ko: "기독탄신일(12/25) 대체", en: "Substitute for Dec 25" })
    ],
    2028: [
      E("2028-01-01", "New Year's Day", "신정"),
      E("2028-01-26", "Seollal Holiday", "설날 연휴", "public", { ko: "음력 12/30", en: "Lunar 12/30" }),
      E("2028-01-27", "Seollal (Lunar New Year)", "설날", "public", { ko: "음력 1/1", en: "Lunar 1/1" }),
      E("2028-01-28", "Seollal Holiday", "설날 연휴", "public", { ko: "음력 1/2", en: "Lunar 1/2" }),
      E("2028-03-01", "Independence Movement Day", "삼일절"),
      E("2028-04-12", "National Assembly Election Day", "국회의원선거일"),
      E("2028-05-01", "Labour Day", "노동절"),
      E("2028-05-02", "Buddha's Birthday", "부처님오신날", "public", { ko: "음력 4/8", en: "Lunar 4/8" }),
      E("2028-05-05", "Children's Day", "어린이날"),
      E("2028-06-06", "Memorial Day", "현충일"),
      E("2028-07-17", "Constitution Day", "제헌절"),
      E("2028-08-15", "Liberation Day", "광복절"),
      E("2028-10-02", "Chuseok Holiday", "추석 연휴", "public", { ko: "음력 8/14", en: "Lunar 8/14" }),
      E("2028-10-03", "Chuseok · National Foundation Day", "추석 · 개천절", "public", { ko: "음력 8/15 · 개천절 겹침", en: "Lunar 8/15 · also National Foundation Day" }),
      E("2028-10-04", "Chuseok Holiday", "추석 연휴", "public", { ko: "음력 8/16", en: "Lunar 8/16" }),
      E("2028-10-05", "National Foundation Day (substitute)", "개천절 대체공휴일", "sub", { ko: "추석 연휴와 겹친 개천절(10/3) 대체", en: "Substitute for Oct 3 (overlapped Chuseok)" }),
      E("2028-10-09", "Hangul Day", "한글날"),
      E("2028-12-25", "Christmas Day", "기독탄신일")
    ],
    2029: [
      E("2029-01-01", "New Year's Day", "신정"),
      E("2029-02-12", "Seollal Holiday", "설날 연휴", "public", { ko: "음력 12/30", en: "Lunar 12/30" }),
      E("2029-02-13", "Seollal (Lunar New Year)", "설날", "public", { ko: "음력 1/1", en: "Lunar 1/1" }),
      E("2029-02-14", "Seollal Holiday", "설날 연휴", "public", { ko: "음력 1/2", en: "Lunar 1/2" }),
      E("2029-03-01", "Independence Movement Day", "삼일절"),
      E("2029-05-01", "Labour Day", "노동절"),
      E("2029-05-05", "Children's Day", "어린이날"),
      E("2029-05-07", "Children's Day (substitute)", "어린이날 대체공휴일", "sub", { ko: "어린이날(5/5) 대체", en: "Substitute for May 5" }),
      E("2029-05-20", "Buddha's Birthday", "부처님오신날", "public", { ko: "음력 4/8", en: "Lunar 4/8" }),
      E("2029-05-21", "Buddha's Birthday (substitute)", "부처님오신날 대체공휴일", "sub", { ko: "부처님오신날(5/20) 대체", en: "Substitute for May 20" }),
      E("2029-06-06", "Memorial Day", "현충일"),
      E("2029-07-17", "Constitution Day", "제헌절"),
      E("2029-08-15", "Liberation Day", "광복절"),
      E("2029-09-21", "Chuseok Holiday", "추석 연휴", "public", { ko: "음력 8/14", en: "Lunar 8/14" }),
      E("2029-09-22", "Chuseok (Korean Thanksgiving)", "추석", "public", { ko: "음력 8/15", en: "Lunar 8/15" }),
      E("2029-09-23", "Chuseok Holiday", "추석 연휴", "public", { ko: "음력 8/16", en: "Lunar 8/16" }),
      E("2029-09-24", "Chuseok (substitute)", "추석 대체공휴일", "sub", { ko: "추석 연휴(9/23) 대체", en: "Substitute for Sep 23 (Sunday)" }),
      E("2029-10-03", "National Foundation Day", "개천절"),
      E("2029-10-09", "Hangul Day", "한글날"),
      E("2029-12-25", "Christmas Day", "기독탄신일")
    ],
    2030: [
      E("2030-01-01", "New Year's Day", "신정"),
      E("2030-02-02", "Seollal Holiday", "설날 연휴", "public", { ko: "음력 12/30", en: "Lunar 12/30" }),
      E("2030-02-03", "Seollal (Lunar New Year)", "설날", "public", { ko: "음력 1/1", en: "Lunar 1/1" }),
      E("2030-02-04", "Seollal Holiday", "설날 연휴", "public", { ko: "음력 1/2", en: "Lunar 1/2" }),
      E("2030-02-05", "Seollal (substitute)", "설날 대체공휴일", "sub", { ko: "설날(2/3) 대체", en: "Substitute for Feb 3" }),
      E("2030-03-01", "Independence Movement Day", "삼일절"),
      E("2030-05-01", "Labour Day", "노동절"),
      E("2030-05-05", "Children's Day", "어린이날"),
      E("2030-05-06", "Children's Day (substitute)", "어린이날 대체공휴일", "sub", { ko: "어린이날(5/5) 대체", en: "Substitute for May 5" }),
      E("2030-05-09", "Buddha's Birthday", "부처님오신날", "public", { ko: "음력 4/8", en: "Lunar 4/8" }),
      E("2030-06-06", "Memorial Day", "현충일"),
      E("2030-07-17", "Constitution Day", "제헌절"),
      E("2030-08-15", "Liberation Day", "광복절"),
      E("2030-09-11", "Chuseok Holiday", "추석 연휴", "public", { ko: "음력 8/14", en: "Lunar 8/14" }),
      E("2030-09-12", "Chuseok (Korean Thanksgiving)", "추석", "public", { ko: "음력 8/15", en: "Lunar 8/15" }),
      E("2030-09-13", "Chuseok Holiday", "추석 연휴", "public", { ko: "음력 8/16", en: "Lunar 8/16" }),
      E("2030-10-03", "National Foundation Day", "개천절"),
      E("2030-10-09", "Hangul Day", "한글날"),
      E("2030-12-25", "Christmas Day", "기독탄신일")
    ]
  };

  /* Korean notable days (기념일·절기) */
  function krNotable(year) {
    return [
      E(keyOf(year, 2, 14), "Valentine's Day", "밸런타인데이", "notable"),
      E(keyOf(year, 3, 14), "White Day", "화이트데이", "notable"),
      E(keyOf(year, 4, 5), "Arbor Day", "식목일", "notable"),
      E(keyOf(year, 5, 8), "Parents' Day", "어버이날", "notable"),
      E(keyOf(year, 5, 15), "Teachers' Day", "스승의날", "notable"),
      E(keyOf(year, 6, 25), "Korean War Memorial Day", "한국전쟁일", "notable"),
      E(keyOf(year, 11, 11), "Farmers' Day · Pepero Day", "농업인의 날 · 빼빼로데이", "notable")
    ];
  }

  /* ---------------- rule-computed countries ---------------- */
  function usHolidays(y) {
    var out = [
      E(usObserved(keyOf(y, 1, 1)), "New Year's Day"),
      E(nthWeekday(y, 1, 1, 3), "Martin Luther King Jr. Day"),
      E(nthWeekday(y, 2, 1, 3), "Washington's Birthday"),
      E(lastWeekday(y, 5, 1), "Memorial Day"),
      E(usObserved(keyOf(y, 6, 19)), "Juneteenth National Independence Day"),
      E(usObserved(keyOf(y, 7, 4)), "Independence Day"),
      E(nthWeekday(y, 9, 1, 1), "Labor Day"),
      E(nthWeekday(y, 10, 1, 2), "Columbus Day"),
      E(usObserved(keyOf(y, 11, 11)), "Veterans Day"),
      E(nthWeekday(y, 11, 4, 4), "Thanksgiving Day"),
      E(usObserved(keyOf(y, 12, 25)), "Christmas Day")
    ];
    return sortDedup(out);
  }

  function jpHolidays(y) {
    var list = [
      E(keyOf(y, 1, 1), "New Year's Day", "元日"),
      E(nthWeekday(y, 1, 1, 2), "Coming of Age Day", "成人の日"),
      E(keyOf(y, 2, 11), "National Foundation Day", "建国記念の日"),
      E(keyOf(y, 2, 23), "Emperor's Birthday", "天皇誕生日"),
      E(vernalEquinox(y), "Vernal Equinox Day", "春分の日"),
      E(keyOf(y, 4, 29), "Showa Day", "昭和の日"),
      E(keyOf(y, 5, 3), "Constitution Memorial Day", "憲法記念日"),
      E(keyOf(y, 5, 4), "Greenery Day", "みどりの日"),
      E(keyOf(y, 5, 5), "Children's Day", "こどもの日"),
      E(nthWeekday(y, 7, 1, 3), "Marine Day", "海の日"),
      E(keyOf(y, 8, 11), "Mountain Day", "山の日"),
      E(nthWeekday(y, 9, 1, 3), "Respect for the Aged Day", "敬老の日"),
      E(autumnalEquinox(y), "Autumnal Equinox Day", "秋分の日"),
      E(nthWeekday(y, 10, 1, 2), "Sports Day", "スポーツの日"),
      E(keyOf(y, 11, 3), "Culture Day", "文化の日"),
      E(keyOf(y, 11, 23), "Labor Thanksgiving Day", "勤労感謝の日")
    ];
    var taken = {};
    list.forEach(function (h) { taken[h.d] = true; });
    /* 振替休日: a Sunday holiday moves to the next non-holiday day */
    list.slice().forEach(function (h) {
      var p = parseDate(h.d);
      if (dowOf(p.y, p.m, p.d) === 0) {
        var alt = nextFree(h.d, taken);
        taken[alt] = true;
        list.push(E(alt, h.en + " (substitute)", (h.ko || h.en) + " 振替休日", "sub", { ko: (h.ko || h.en) + " 대체", en: "Substitute for " + h.en }));
      }
    });
    /* 国民の休日: a single weekday squeezed between two holidays */
    var sorted = sortDedup(list);
    for (var i = 0; i < sorted.length - 1; i++) {
      var gap = addDays(sorted[i].d, 1);
      var dayAfter = addDays(sorted[i].d, 2);
      if (dayAfter !== sorted[i + 1].d) continue;
      if (taken[gap]) continue;
      var gp = parseDate(gap);
      var gdow = dowOf(gp.y, gp.m, gp.d);
      if (gdow === 0) continue; /* Sundays are already rest days */
      taken[gap] = true;
      list.push(E(gap, "Citizen's Holiday", "국민의 휴일", "public", { ko: "국민의 휴일", en: "Citizen's Holiday" }));
    }
    return sortDedup(list);
  }
  function vernalEquinox(y) {
    var day = Math.floor(20.8431 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
    return keyOf(y, 3, day);
  }
  function autumnalEquinox(y) {
    var day = Math.floor(23.2488 + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
    return keyOf(y, 9, day);
  }

  function gbHolidays(y) {
    var e = easter(y);
    var xmas = keyOf(y, 12, 25), box = keyOf(y, 12, 26);
    var out = [
      E(nextWeekday(keyOf(y, 1, 1)), "New Year's Day"),
      E(addDays(e, -2), "Good Friday"),
      E(addDays(e, 1), "Easter Monday"),
      E(nthWeekday(y, 5, 1, 1), "Early May Bank Holiday", "5월 초 은행 휴일"),
      E(lastWeekday(y, 5, 1), "Spring Bank Holiday", "봄 은행 휴일"),
      E(lastWeekday(y, 8, 1), "Summer Bank Holiday", "여름 은행 휴일")
    ];
    var taken = {};
    out.forEach(function (h) { taken[h.d] = true; });
    var x1 = nextWeekday(xmas);
    if (x1 !== xmas) {
      out.push(E(x1, "Christmas Day (substitute)", "크리스마스 대체휴일", "sub", { ko: "실제 12/25", en: "Actual date Dec 25" }));
      taken[x1] = true;
    } else {
      out.push(E(xmas, "Christmas Day"));
      taken[xmas] = true;
    }
    var b = box;
    while (isWeekend(b) || taken[b]) b = addDays(b, 1);
    if (b !== box) out.push(E(b, "Boxing Day (substitute)", "박싱 데이 대체휴일", "sub", { ko: "실제 12/26", en: "Actual date Dec 26" }));
    else out.push(E(box, "Boxing Day"));
    return sortDedup(out);
  }

  function caHolidays(y) {
    var e = easter(y);
    /* Victoria Day: the Monday preceding May 25 */
    var may25 = new Date(y, 4, 25).getDay();
    var victoriaDay = addDays(keyOf(y, 5, 25), -((may25 - 1 + 7) % 7 || 7));
    return sortDedup([
      E(nextWeekday(keyOf(y, 1, 1)), "New Year's Day"),
      E(addDays(e, -2), "Good Friday"),
      E(victoriaDay, "Victoria Day"),
      E(nextWeekday(keyOf(y, 7, 1)), "Canada Day"),
      E(nthWeekday(y, 9, 1, 1), "Labour Day"),
      E(keyOf(y, 9, 30), "National Day for Truth and Reconciliation", "진실과 화해의 날"),
      E(nthWeekday(y, 10, 1, 2), "Thanksgiving Day"),
      E(keyOf(y, 11, 11), "Remembrance Day"),
      E(nextWeekday(keyOf(y, 12, 25)), "Christmas Day"),
      E(nextWeekday(keyOf(y, 12, 26)), "Boxing Day")
    ]);
  }

  function auHolidays(y) {
    var e = easter(y);
    var out = [
      E(nextWeekday(keyOf(y, 1, 1)), "New Year's Day"),
      E(nextWeekday(keyOf(y, 1, 26)), "Australia Day"),
      E(addDays(e, -2), "Good Friday"),
      E(addDays(e, -1), "Easter Saturday"),
      E(e, "Easter Sunday"),
      E(addDays(e, 1), "Easter Monday"),
      E(keyOf(y, 4, 25), "Anzac Day"),
      E(nthWeekday(y, 6, 1, 2), "King's Birthday"),
      E(nextWeekday(keyOf(y, 12, 25)), "Christmas Day")
    ];
    var taken = {};
    out.forEach(function (h) { taken[h.d] = true; });
    var bx = keyOf(y, 12, 26);
    while (isWeekend(bx) || taken[bx]) bx = addDays(bx, 1);
    out.push(E(bx, "Boxing Day"));
    return sortDedup(out);
  }

  function sortDedup(list) {
    var seen = {};
    var out = [];
    list.forEach(function (h) {
      if (!h || !h.d) return;
      var k = h.d + "|" + h.en;
      if (seen[k]) return;
      seen[k] = true;
      out.push(h);
    });
    out.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
    return out;
  }

  var BUILTIN = {
    KR: function (y) { return KR[y] ? sortDedup(KR[y].slice()) : null; },
    US: usHolidays,
    JP: jpHolidays,
    GB: gbHolidays,
    CA: caHolidays,
    AU: auHolidays
  };

  /* ---------------- Nager.Date + cache ---------------- */
  function readCache(y, code) {
    try {
      var raw = localStorage.getItem(LS_PREFIX + code + "." + y);
      if (!raw) return null;
      var rec = JSON.parse(raw);
      if (!rec || !rec.at || Date.now() - rec.at > LS_TTL) return null;
      return rec;
    } catch (e) { return null; }
  }
  function writeCache(y, code, list) {
    try {
      var compact = list.map(function (h) { return [h.d, h.en, h.loc || "", h.t]; });
      localStorage.setItem(LS_PREFIX + code + "." + y, JSON.stringify({ at: Date.now(), list: compact }));
      pruneCache();
    } catch (e) { /* quota */ }
  }
  function pruneCache() {
    try {
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(LS_PREFIX) === 0) keys.push(k);
      }
      if (keys.length <= 60) return;
      keys.sort();
      keys.slice(0, keys.length - 60).forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) { /* ignore */ }
  }
  function fromCache(rec) {
    return (rec.list || []).map(function (r) {
      return { d: r[0], en: r[1], loc: r[2] || "", t: r[3] === "sub" ? "sub" : "public", note: null };
    });
  }

  function splitLists(list) {
    var pub = [], note = [];
    (list || []).forEach(function (h) {
      if (h.t === "notable") note.push(h);
      else pub.push(h);
    });
    return { list: pub, notable: note };
  }

  /* public API */
  function get(year, code) {
    var k = objKey(year, code);
    if (mem[k]) return mem[k];
    if (year < MIN_YEAR || year > MAX_YEAR) {
      return (mem[k] = { list: [], notable: [], source: "none", loading: false });
    }
    var builtin = BUILTIN[code] ? BUILTIN[code](year) : null;
    if (builtin && builtin.length) {
      var parts = splitLists(builtin);
      return (mem[k] = {
        list: parts.list,
        notable: code === "KR" ? krNotable(year) : [],
        source: "builtin",
        loading: false
      });
    }
    var cached = readCache(year, code);
    if (cached) {
      var cp = splitLists(fromCache(cached));
      return (mem[k] = { list: cp.list, notable: [], source: "online", loading: false });
    }
    var pendingRec = { list: [], notable: [], source: "pending", loading: true };
    mem[k] = pendingRec;
    ensure(year, code);
    return pendingRec;
  }

  function ensure(year, code) {
    var k = objKey(year, code);
    if (mem[k] && !mem[k].loading) return Promise.resolve(mem[k]);
    if (inflight[k]) return inflight[k];
    var builtin = BUILTIN[code] ? BUILTIN[code](year) : null;
    if (builtin && builtin.length) return Promise.resolve(get(year, code));
    var url = API + encodeURIComponent(year) + "/" + encodeURIComponent(code);
    inflight[k] = fetch(url, { mode: "cors", credentials: "omit" })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (rows) {
        var list = (Array.isArray(rows) ? rows : []).map(function (r) {
          var isPublic = !r.types || r.types.indexOf("Public") !== -1;
          return {
            d: r.date,
            en: r.name || r.localName || "",
            loc: r.localName || "",
            t: isPublic ? "public" : "notable",
            note: null
          };
        });
        var parts = splitLists(list);
        mem[k] = { list: parts.list, notable: parts.notable, source: "online", loading: false };
        if (parts.list.length) writeCache(year, code, parts.list);
        notify(k);
        return mem[k];
      })
      .catch(function () {
        mem[k] = { list: [], notable: [], source: "none", loading: false };
        notify(k);
        return mem[k];
      })
      .then(function (r) { delete inflight[k]; return r; });
    return inflight[k];
  }

  function prefetch(year, code) {
    if (!code) return;
    if (BUILTIN[code] && BUILTIN[code](year)) return;
    if (readCache(year, code)) return;
    ensure(year, code).catch(function () {});
  }

  function nameOf(entry, lang, code) {
    if (!entry) return "";
    var c = D.COUNTRIES[code || ""];
    var nativeLang = c ? c.defaultLang : "";
    if (entry.loc && (lang === nativeLang)) return entry.loc;
    if (entry[lang]) return entry[lang];
    var map = D.HOLIDAY_NAMES[entry.en];
    if (map && map[lang]) return map[lang];
    if (entry.en) return entry.en;
    return entry.loc || "";
  }
  function noteOf(entry, lang) {
    if (!entry || !entry.note) return "";
    if (typeof entry.note === "string") return entry.note;
    return entry.note[lang] || entry.note.en || "";
  }
  function typeLabel(t) {
    if (t === "sub") return "substituteLabel";
    if (t === "notable") return "notableTitle";
    return "holidayLabel";
  }

  /* month slice */
  function monthHolidays(year, code, month) {
    var got = get(year, code);
    var prefix = year + "-" + pad2(month) + "-";
    return (got.list || []).filter(function (h) { return h.d.indexOf(prefix) === 0; });
  }
  function monthNotable(year, code, month) {
    var got = get(year, code);
    var prefix = year + "-" + pad2(month) + "-";
    return (got.notable || []).filter(function (h) { return h.d.indexOf(prefix) === 0; });
  }

  var listeners2 = listeners;
  function subscribe(fn) { listeners2.push(fn); }
  function notify(k) { listeners2.forEach(function (fn) { try { fn(k); } catch (e) { /* ignore */ } }); }

  global.SeasonHolidays = {
    get: get,
    ensure: ensure,
    prefetch: prefetch,
    nameOf: nameOf,
    noteOf: noteOf,
    typeLabel: typeLabel,
    monthHolidays: monthHolidays,
    monthNotable: monthNotable,
    subscribe: subscribe,
    builtinCountries: ["KR", "US", "JP", "GB", "CA", "AU"],
    _internal: { easter: easter, nthWeekday: nthWeekday, KR: KR, BUILTIN: BUILTIN }
  };
})(typeof window !== "undefined" ? window : this);
