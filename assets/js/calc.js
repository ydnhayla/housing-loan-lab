/*!
 * 청약 가점 & 주담대 한도 계산소 — 계산 엔진
 * 기준: 2026년 12월. 순수 함수만 두고 화면과 분리했습니다.
 * 근거:
 *  - 「주택공급에 관한 규칙」 [별표 1] 가점제 적용기준(개정 2026.11.24.)
 *  - 금융위원회 스트레스 DSR 3단계 시행방안(2025.5.20.)·10.15 대책(2025.10.16. 시행)
 *  - 은행연합회 스트레스금리 공시(2026.6.30.)·금융위 2026.12.10. 가계부채 점검회의
 *  - 주택도시기금 내집마련 디딤돌대출, 한국주택금융공사 아낌e 보금자리론 안내(2026.12.)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.HousingLoan = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ASOF = '2026년 12월 기준';

  /* ============================================================
     숫자·날짜 도구
     ============================================================ */

  function num(v) {
    if (typeof v === 'number') { return isFinite(v) ? v : 0; }
    if (v === null || v === undefined) { return 0; }
    var s = String(v).replace(/[^0-9.\-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, num(v))); }
  function round(n) { return Math.round(num(n)); }
  function comma(n) {
    var v = round(n);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(n) { return comma(n) + '원'; }
  function manwon(n) {
    var v = round(num(n));
    if (Math.abs(v) >= 100000000) {
      var eok = Math.floor(Math.abs(v) / 100000000);
      var rest = Math.abs(v) % 100000000;
      var man = Math.floor(rest / 10000);
      return (v < 0 ? '-' : '') + eok + '억' + (man ? ' ' + comma(man) + '만' : '');
    }
    return comma(Math.floor(v / 10000)) + '만';
  }
  function pct(x, digits) {
    var d = (digits === undefined) ? 2 : digits;
    var r = Math.round(num(x) * Math.pow(10, d + 2)) / Math.pow(10, d);
    return String(r).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '%';
  }
  function ratePct(x, digits) {
    var d = (digits === undefined) ? 2 : digits;
    var r = Math.round(num(x) * Math.pow(10, d)) / Math.pow(10, d);
    return String(r) + '%';
  }

  function parseDate(s) {
    if (!s) { return null; }
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s).trim());
    if (!m) { return null; }
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) { return null; }
    return { y: y, m: mo, d: d, t: Date.UTC(y, mo - 1, d) };
  }
  function addYears(dt, n) {
    if (!dt) { return null; }
    return { y: dt.y + n, m: dt.m, d: dt.d, t: Date.UTC(dt.y + n, dt.m - 1, dt.d) };
  }
  function monthsBetween(a, b) {
    if (!a || !b) { return 0; }
    var mo = (b.y - a.y) * 12 + (b.m - a.m);
    if (b.d < a.d) { mo -= 1; }
    return mo > 0 ? mo : 0;
  }
  function isoToday() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /* ============================================================
     ① 청약 가점 — 「주택공급에 관한 규칙」 [별표 1] 2. 나. 가점 산정기준
     ============================================================ */

  var CHUNGAEK = {
    noHouseMax: 32,
    familyMax: 35,
    accountMax: 17,
    spouseMax: 3,
    totalMax: 84
  };

  /* 무주택기간: 1년 미만 2점, 1년 늘 때마다 2점, 15년 이상 32점 */
  function noHousePoints(months) {
    var m = num(months);
    if (m < 0) { return 0; }
    if (m < 12) { return 2; }
    return Math.min(CHUNGAEK.noHouseMax, 2 * (Math.floor(m / 12) + 1));
  }
  /* 부양가족수: 0명 5점, 1명마다 5점, 6명 이상 35점 */
  function familyPoints(count) {
    var n = Math.max(0, Math.min(6, Math.floor(num(count))));
    return Math.min(CHUNGAEK.familyMax, 5 + 5 * n);
  }
  /* 청약통장 가입기간: 6개월 미만 1점, 6개월~1년 2점, 1년 이상부터 1년마다 1점, 15년 이상 17점 */
  function accountPoints(months) {
    var m = Math.max(0, num(months));
    if (m < 6) { return 1; }
    if (m < 12) { return 2; }
    return Math.min(CHUNGAEK.accountMax, 2 + Math.floor(m / 12));
  }
  function spouseAccountPoints(spouseMonths) {
    var m = Math.max(0, num(spouseMonths));
    if (m <= 0) { return 0; }
    return Math.min(CHUNGAEK.spouseMax, accountPoints(Math.floor(m / 2)));
  }

  function noHouseLadder(months) {
    /* 다음 점수까지 남은 기간 안내용 */
    var pts = noHousePoints(months);
    if (pts >= CHUNGAEK.noHouseMax) { return null; }
    var targetMonths = pts < 2 ? 12 : (pts / 2) * 12;
    /* pts=2 -> 12개월(1년)에서 4점, pts=4 -> 24개월 */
    var need = Math.max(0, targetMonths - months);
    return { nextPoints: pts + 2, needMonths: need };
  }
  function accountLadder(months) {
    var pts = accountPoints(months);
    if (pts >= CHUNGAEK.accountMax) { return null; }
    var target;
    if (pts === 1) { target = 6; }
    else if (pts === 2) { target = 12; }
    else { target = (pts - 1) * 12; } /* pts=3 -> 24개월 */
    return { nextPoints: pts + 1, needMonths: Math.max(0, target - months) };
  }

  function gradeOf(total) {
    if (total >= 70) { return { id: 's', label: '상위권', desc: '수도권 인기 단지도 노려볼 수 있는 구간입니다.' }; }
    if (total >= 60) { return { id: 'a', label: '중상위권', desc: '지역·단지에 따라 당첨 가능성이 있는 구간입니다.' }; }
    if (total >= 50) { return { id: 'b', label: '중위권', desc: '청약 경쟁이 낮은 단지·특별공급을 함께 보세요.' }; }
    if (total >= 40) { return { id: 'c', label: '하위권', desc: '추첨제 물량과 특별공급이 더 현실적입니다.' }; }
    return { id: 'd', label: '초기 구간', desc: '가점보다 특별공급·추첨제 전략이 유리합니다.' };
  }

  function calcChungyak(o) {
    var input = o || {};
    var asOf = parseDate(input.asOf) || parseDate(isoToday());
    var birth = parseDate(input.birthDate);
    var married = !!input.married;
    var marriage = parseDate(input.marriageDate);
    var owned = !!input.ownedHouse;
    var dispose = parseDate(input.disposeDate);

    var notes = [];
    var warnings = [];
    var start = null, startReason = '';
    var excluded = false;

    if (!birth) {
      notes.push('생년월일을 넣으면 만 30세 기준으로 무주택기간을 계산합니다.');
    } else {
      var age30 = addYears(birth, 30);
      if (married && marriage) {
        start = marriage;
        startReason = '혼인신고일';
        if (age30 && marriage.t < age30.t) {
          notes.push('만 30세 전에 혼인해 혼인신고일(' + fmtDate(marriage) + ')부터 무주택기간을 셉니다.');
        } else {
          notes.push('혼인신고일이 만 30세 이후라 만 30세가 되는 날(' + fmtDate(age30) + ')부터 셉니다.');
          start = age30;
          startReason = '만 30세';
        }
      } else {
        start = age30;
        startReason = '만 30세';
      }
    }

    if (owned) {
      if (dispose) {
        if (!start || dispose.t > start.t) {
          start = dispose;
          startReason = '주택 처분일';
        }
        notes.push('주택을 보유한 적이 있어 처분일(' + fmtDate(dispose) + ')부터 다시 셉니다.');
      } else {
        excluded = true;
        start = null;
        warnings.push('입주자모집공고일 현재 세대에 주택(분양권 포함)이 있으면 1순위 가점제 대상이 아니고 추첨제로 갑니다.');
      }
    }

    if (start && asOf && start.t > asOf.t) {
      start = null;
      startReason = '기산일 이전';
      notes.push('아직 무주택기간 기산일(만 30세 또는 혼인신고일)에 이르지 않아 0점입니다.');
    }

    var months = start ? monthsBetween(start, asOf) : 0;
    var noHouse = start ? noHousePoints(months) : 0;
    var familyCount = Math.max(0, Math.floor(num(input.dependents)));
    var family = familyPoints(familyCount);

    var accMonths = 0;
    var hasAccount = false;
    var accStart = parseDate(input.accountStart);
    if (accStart && asOf && asOf.t >= accStart.t) {
      accMonths = monthsBetween(accStart, asOf);
      hasAccount = true;
    } else if (!accStart && num(input.accountMonths) > 0) {
      accMonths = Math.max(0, num(input.accountMonths));
      hasAccount = true;
    }
    var account = hasAccount ? accountPoints(accMonths) : 0;

    var spouseMonths = Math.max(0, num(input.spouseAccountMonths));
    if (!married) { spouseMonths = 0; }
    var spouseAdd = spouseAccountPoints(spouseMonths);
    var accountTotal = Math.min(CHUNGAEK.accountMax, account + spouseAdd);

    var total = noHouse + family + accountTotal;
    var grade = gradeOf(total);

    if (spouseAdd > 0) {
      notes.push('배우자 통장 가입기간 ' + comma(spouseMonths) + '개월의 50%를 환산해 ' + spouseAdd +
        '점을 더했습니다(최대 3점, 본인과 합산 17점 상한).');
    }
    if (account + spouseAdd > CHUNGAEK.accountMax) {
      notes.push('통장 점수는 본인·배우자 합산 17점을 넘을 수 없어 상한을 적용했습니다.');
    }
    if (!birth && !accStart) {
      notes.push('값을 넣을수록 정확해집니다. 모르는 항목은 비워 두어도 계산됩니다.');
    }
    if (familyCount > 6) {
      notes.push('부양가족은 6명 이상이면 모두 35점입니다.');
    }

    var nl = noHouseLadder(months);
    var al = hasAccount ? accountLadder(accMonths) : null;

    return {
      asOf: asOf ? fmtDate(asOf) : '',
      total: total,
      grade: grade,
      excluded: excluded,
      noHouse: { months: months, years: months / 12, points: noHouse, start: start ? fmtDate(start) : '', reason: startReason, max: 32, ladder: nl },
      family: { count: familyCount, points: family, max: 35, raw: familyCount },
      account: { months: accMonths, points: account, spouseMonths: spouseMonths, spousePoints: spouseAdd, pointsTotal: accountTotal, max: 17, ladder: al },
      notes: notes,
      warnings: warnings,
      hasData: !!birth || accMonths > 0 || familyCount > 0,
      bars: [
        { key: 'noHouse', label: '무주택기간', points: noHouse, max: 32, note: months ? Math.floor(months / 12) + '년 ' + (months % 12) + '개월' : '0점' },
        { key: 'family', label: '부양가족수', points: family, max: 35, note: familyCount + '명' },
        { key: 'account', label: '청약통장', points: accountTotal, max: 17, note: accMonths ? Math.floor(accMonths / 12) + '년 ' + (accMonths % 12) + '개월' : '0점' }
      ]
    };
  }

  function fmtDate(dt) {
    if (!dt) { return ''; }
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return dt.y + '-' + p(dt.m) + '-' + p(dt.d);
  }

  /* ============================================================
     ② 주담대 한도 — 스트레스 DSR
     ============================================================ */

  var RULES = {
    dsr: { bank: 0.40, nonbank: 0.50 },
    ltv: { regulated: 0.40, capital: 0.70, local: 0.70, first: 0.80 },
    dti: { regulated: 0.40, capital: 0.60, local: 0.60 },
    totalCap: { low: 600000000, mid: 400000000, high: 200000000 },
    totalCapBand: { low: 1500000000, mid: 2500000000 },
    maxYearsCapital: 30,
    /* 스트레스 금리 — 30년 만기 기준 적용비율 반영값(%p) */
    stress: {
      capital: { variable: 3.0, mixed5: 2.40, mixed9: 1.80, mixed15: 1.20, cycle5: 1.20, cycle9: 0.90, cycle15: 0.60, fixed70: 0 },
      local: { variable: 0.75, mixed5: 0.45, mixed9: 0.30, mixed15: 0.15, cycle5: 0.225, cycle9: 0.15, cycle15: 0.075, fixed70: 0 }
    }
  };

  var LOAN_TYPES = [
    { id: 'variable', name: '변동형', sub: '금리변동주기 5년 미만', apply: 1.0 },
    { id: 'mixed5', name: '혼합형 (고정 5~9년)', sub: '5년 고정 뒤 변동', apply: 0.8 },
    { id: 'mixed9', name: '혼합형 (고정 9~15년)', sub: '9년 고정 뒤 변동', apply: 0.6 },
    { id: 'mixed15', name: '혼합형 (고정 15~21년)', sub: '15년 고정 뒤 변동', apply: 0.4 },
    { id: 'cycle5', name: '주기형 (주기 5~9년)', sub: '5년마다 금리 변경', apply: 0.4 },
    { id: 'cycle9', name: '주기형 (주기 9~15년)', sub: '9년마다 금리 변경', apply: 0.3 },
    { id: 'cycle15', name: '주기형 (주기 15~21년)', sub: '15년마다 금리 변경', apply: 0.2 },
    { id: 'fixed70', name: '고정형 (만기의 70% 이상 고정)', sub: '사실상 고정금리', apply: 0 }
  ];

  var REGIONS = [
    { id: 'capitalReg', name: '수도권 · 규제지역', ltv: 0.40, dti: 0.40, stress: 'capital', cap: true, maxYears: 30 },
    { id: 'capital', name: '수도권 · 비규제지역', ltv: 0.70, dti: 0.60, stress: 'capital', cap: true, maxYears: 30 },
    { id: 'local', name: '지방 · 비규제지역', ltv: 0.70, dti: 0.60, stress: 'local', cap: false, maxYears: 40 }
  ];

  function regionOf(id) {
    for (var i = 0; i < REGIONS.length; i++) { if (REGIONS[i].id === id) { return REGIONS[i]; } }
    return REGIONS[0];
  }
  function loanTypeOf(id) {
    for (var i = 0; i < LOAN_TYPES.length; i++) { if (LOAN_TYPES[i].id === id) { return LOAN_TYPES[i]; } }
    return LOAN_TYPES[0];
  }
  function stressOf(regionId, typeId) {
    var reg = regionOf(regionId);
    var t = loanTypeOf(typeId);
    var table = RULES.stress[reg.stress];
    var v = table[t.id];
    return v === undefined ? 0 : v;
  }

  /* 연금현가: 월 상환액 -> 대출 원금 */
  function pv(monthly, ratePctAnnual, months) {
    var r = num(ratePctAnnual) / 100 / 12;
    var n = Math.floor(num(months));
    if (n <= 0) { return 0; }
    if (r === 0) { return monthly * n; }
    return monthly * (1 - Math.pow(1 + r, -n)) / r;
  }
  /* 대출 원금 -> 월 상환액(원리금균등) */
  function pmt(principal, ratePctAnnual, months) {
    var p = Math.max(0, num(principal));
    var r = num(ratePctAnnual) / 100 / 12;
    var n = Math.floor(num(months));
    if (n <= 0 || p === 0) { return 0; }
    if (r === 0) { return p / n; }
    return p * r / (1 - Math.pow(1 + r, -n));
  }

  function capOfPrice(regionId, price) {
    var reg = regionOf(regionId);
    if (!reg.cap) { return Infinity; }
    var p = Math.max(0, num(price));
    if (p <= RULES.totalCapBand.low) { return RULES.totalCap.low; }
    if (p <= RULES.totalCapBand.mid) { return RULES.totalCap.mid; }
    return RULES.totalCap.high;
  }

  function firstTimeLtv(regionId, first) {
    var reg = regionOf(regionId);
    if (!first) { return reg.ltv; }
    if (reg.id === 'local') { return RULES.ltv.first; }
    return RULES.ltv.capital; /* 수도권·규제지역 생애최초는 70% */
  }

  function calcLoan(o) {
    var input = o || {};
    var income = Math.max(0, num(input.income));
    var otherAnnual = Math.max(0, num(input.otherAnnual));
    var price = Math.max(0, num(input.price));
    var reg = regionOf(input.region);
    var type = loanTypeOf(input.type);
    var rate = clamp(input.rate, 0, 20);
    var wantYears = clamp(input.years, 5, 50);
    var years = Math.min(wantYears, reg.maxYears);
    var dsrRate = input.dsr === 'nonbank' ? RULES.dsr.nonbank : RULES.dsr.bank;
    var first = !!input.first;
    var ltv = firstTimeLtv(input.region, first);
    var stress = stressOf(input.region, input.type);
    var auditRate = rate + stress;
    var months = years * 12;

    var annualCap = income * dsrRate;
    var available = Math.max(0, annualCap - otherAnnual);
    var monthlyCap = available / 12;
    var dsrLimit = pv(monthlyCap, auditRate, months);
    var ltvLimit = price * ltv;
    var totalCap = capOfPrice(input.region, price);
    var limit = Math.min(dsrLimit, ltvLimit, totalCap, price);
    var limiting = 'DSR';
    if (limit === price) { limiting = '주택가격'; }
    else if (limit === totalCap) { limiting = '총액 상한'; }
    else if (limit === ltvLimit) { limiting = 'LTV'; }

    var monthly = pmt(limit, rate, months);
    var totalPay = monthly * months;
    var interest = Math.max(0, totalPay - limit);
    var dsrActual = income > 0 ? (monthly * 12 + otherAnnual) / income : null;
    var dsrStress = income > 0 ? (pmt(limit, auditRate, months) * 12 + otherAnnual) / income : null;

    /* 스트레스 금리가 없을 때와 비교 */
    var limitNoStress = Math.min(pv(monthlyCap, rate, months), ltvLimit, totalCap, price);
    var cut = Math.max(0, limitNoStress - limit);
    var cutPct = limitNoStress > 0 ? cut / limitNoStress : 0;

    var notes = [];
    if (years < wantYears) {
      notes.push('수도권·규제지역 주택구입 목적 주담대는 만기가 30년 이내로 제한되어 ' + years + '년으로 계산했습니다.');
    }
    if (reg.cap && price > 0) {
      notes.push('수도권·규제지역 구입목적 주담대는 주택가격(시가)에 따라 총액이 제한됩니다(15억 이하 6억 · 15억~25억 4억 · 25억 초과 2억).');
    }
    if (dsrLimit < ltvLimit && dsrLimit < totalCap && dsrLimit < price) {
      notes.push('이 조건에서는 소득이 한도를 정합니다. 만기를 늘리거나 금리 유형을 고정형으로 바꾸면 한도가 늘어납니다.');
    }
    if (stress > 0) {
      notes.push('스트레스 금리 ' + ratePct(stress) + 'p는 심사할 때만 더하는 가상 금리입니다. 실제로 내는 이자는 ' + ratePct(rate) + ' 기준입니다.');
    } else {
      notes.push('고정금리 기간이 만기의 70% 이상이면 스트레스 금리를 적용하지 않습니다.');
    }
    if (otherAnnual > 0) {
      notes.push('기존 대출의 연간 원리금 ' + won(otherAnnual) + '을 먼저 빼고 한도를 계산했습니다.');
    }
    if (first) {
      notes.push('생애최초는 LTV 80%까지 가능하지만 수도권·규제지역은 70%로 낮아집니다.');
    }

    return {
      hasData: income > 0,
      income: income,
      price: price,
      region: reg,
      type: type,
      rate: rate,
      stress: stress,
      auditRate: auditRate,
      years: years,
      months: months,
      dsrRate: dsrRate,
      ltv: ltv,
      dsrLimit: dsrLimit,
      ltvLimit: ltvLimit,
      totalCap: totalCap,
      limit: Math.max(0, limit),
      limiting: limiting,
      monthly: monthly,
      totalPay: totalPay,
      interest: interest,
      dsrActual: dsrActual,
      dsrStress: dsrStress,
      limitNoStress: limitNoStress,
      cut: cut,
      cutPct: cutPct,
      availableAnnual: available,
      needCash: Math.max(0, price - limit),
      notes: notes
    };
  }

  /* ============================================================
     ③ 정책자금 — 디딤돌 · 보금자리론
     ============================================================ */

  var DIDIMDOL = {
    incomeLimit: { general: 60000000, first: 70000000, newlywed: 85000000, twochild: 70000000, manychild: 70000000 },
    priceLimit: { general: 500000000, first: 500000000, newlywed: 600000000, twochild: 600000000, manychild: 600000000 },
    cap: { general: 200000000, first: 240000000, newlywed: 320000000, twochild: 320000000, manychild: 320000000 },
    rateTable: [
      { max: 20000000, rates: { 10: 2.85, 15: 2.95, 20: 3.05, 30: 3.10 } },
      { max: 40000000, rates: { 10: 3.20, 15: 3.30, 20: 3.40, 30: 3.45 } },
      { max: 70000000, rates: { 10: 3.55, 15: 3.65, 20: 3.75, 30: 3.80 } },
      { max: 85000000, rates: { 10: 3.90, 15: 4.00, 20: 4.10, 30: 4.15 } }
    ]
  };

  var BOGEUM = {
    incomeLimit: { base: 70000000, newlywed: 85000000, onechild: 90000000, manychild: 100000000 },
    priceLimit: 600000000,
    cap: { general: 360000000, first: 420000000, manychild: 400000000 },
    rateTable: { 10: 5.00, 15: 5.10, 20: 5.15, 30: 5.20, 40: 5.25, 50: 5.30 },
    premium: 0.10
  };

  var HOUSEHOLDS = [
    { id: 'general', name: '일반 (무주택 세대주)' },
    { id: 'first', name: '생애최초 주택구입자' },
    { id: 'newlywed', name: '신혼가구 (혼인 7년 이내)' },
    { id: 'twochild', name: '2자녀 가구' },
    { id: 'manychild', name: '다자녀 (3자녀 이상)' }
  ];

  function householdOf(id) {
    for (var i = 0; i < HOUSEHOLDS.length; i++) { if (HOUSEHOLDS[i].id === id) { return HOUSEHOLDS[i]; } }
    return HOUSEHOLDS[0];
  }

  function nearestTerm(table, years) {
    var keys = Object.keys(table).map(Number).sort(function (a, b) { return a - b; });
    var best = keys[0];
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] <= years) { best = keys[i]; }
    }
    return best;
  }

  function didimdolRate(income, years, local, household, children) {
    var band = DIDIMDOL.rateTable[DIDIMDOL.rateTable.length - 1];
    for (var i = 0; i < DIDIMDOL.rateTable.length; i++) {
      if (income <= DIDIMDOL.rateTable[i].max) { band = DIDIMDOL.rateTable[i]; break; }
    }
    var term = nearestTerm(band.rates, years);
    var base = band.rates[term];
    var pref = 0;
    if (household === 'newlywed' || household === 'first') { pref = 0.2; }
    var childPref = children >= 3 ? 0.7 : (children === 2 ? 0.5 : (children === 1 ? 0.3 : 0));
    pref = Math.max(pref, childPref);
    var rate = base - (local ? 0.2 : 0) - pref;
    if (rate < 1.5) { rate = 1.5; }
    return { base: base, pref: pref, localCut: local ? 0.2 : 0, rate: Math.round(rate * 100) / 100, term: term };
  }

  function bogeumRate(years, regulated, household, children) {
    var term = nearestTerm(BOGEUM.rateTable, years);
    var base = BOGEUM.rateTable[term];
    var add = regulated ? 0.2 : 0;
    var pref = 0;
    if (household === 'newlywed') { pref += 0.3; }
    if (children >= 3) { pref += 0.7; } else if (children === 2) { pref += 0.5; }
    if (pref > 1.0) { pref = 1.0; }
    return { base: base, pref: pref, regulatedAdd: add, rate: Math.round((base + add - pref) * 100) / 100, term: term };
  }

  function dtiLimitOf(income, dti, rate, months) {
    if (income <= 0) { return 0; }
    return pv(income * dti / 12, rate, months);
  }

  function calcPolicy(o) {
    var input = o || {};
    var income = Math.max(0, num(input.income));
    var price = Math.max(0, num(input.price));
    var area = num(input.area) || 85;
    var children = Math.max(0, Math.floor(num(input.children)));
    var household = input.household || (children >= 3 ? 'manychild' : (children === 2 ? 'twochild' : 'general'));
    var years = clamp(input.years || 30, 10, 50);
    if (years !== 10 && years !== 15 && years !== 20 && years !== 30 && years !== 40 && years !== 50) {
      years = nearestTerm({ 10: 1, 15: 1, 20: 1, 30: 1, 40: 1, 50: 1 }, years);
    }
    var local = input.region === 'local';
    var regulated = !!input.regulated;
    var inCapital = !local;

    /* --- 디딤돌 --- */
    var dIncome = DIDIMDOL.incomeLimit[household] || DIDIMDOL.incomeLimit.general;
    var dPrice = DIDIMDOL.priceLimit[household] || DIDIMDOL.priceLimit.general;
    var dCap = DIDIMDOL.cap[household] || DIDIMDOL.cap.general;
    var dRate = didimdolRate(income, years, local, household, children);
    var dLtv = household === 'first' && !inCapital && !regulated ? 0.80 : 0.70;
    var dMonths = Math.min(years, 30) * 12;
    var dDti = dtiLimitOf(income, 0.60, dRate.rate, dMonths);
    var dLtvLimit = price * dLtv;
    var dLimit = Math.min(dCap, dLtvLimit, dDti, price);
    var dChecks = [
      { label: '부부합산 연소득 ' + manwon(dIncome) + '원 이하', ok: income > 0 && income <= dIncome, detail: income > dIncome ? '초과' : '충족' },
      { label: '담보주택 평가액 ' + manwon(dPrice) + '원 이하', ok: price > 0 && price <= dPrice, detail: price > dPrice ? '초과' : '충족' },
      { label: '전용면적 85㎡ 이하', ok: area <= 85, detail: area > 85 ? area + '㎡' : '충족' },
      { label: '무주택 세대주', ok: true, detail: '직접 확인' }
    ];
    var dEligible = dChecks[0].ok && dChecks[1].ok && dChecks[2].ok;
    var dMonthly = pmt(dLimit, dRate.rate, dMonths);

    /* --- 보금자리론 --- */
    var bIncome = BOGEUM.incomeLimit.base;
    if (household === 'newlywed') { bIncome = Math.max(bIncome, BOGEUM.incomeLimit.newlywed); }
    if (children >= 2) { bIncome = Math.max(bIncome, BOGEUM.incomeLimit.manychild); }
    else if (children === 1) { bIncome = Math.max(bIncome, BOGEUM.incomeLimit.onechild); }
    var bRate = bogeumRate(years, regulated, household, children);
    var bCap = household === 'first' ? BOGEUM.cap.first : (children >= 2 ? BOGEUM.cap.manychild : BOGEUM.cap.general);
    var bLtv = 0.70; /* 아파트 기준 */
    var bDti = 0.60;
    var relax = household === 'first' || (!regulated && price <= BOGEUM.priceLimit && income <= 70000000 && children === 0);
    if (regulated && !relax) { bLtv = 0.60; bDti = 0.50; }
    var bMonths = years * 12;
    var bDtiLimit = dtiLimitOf(income, bDti, bRate.rate, bMonths);
    var bLtvLimit = price * bLtv;
    var bLimit = Math.min(bCap, bLtvLimit, bDtiLimit, price);
    var bChecks = [
      { label: '부부합산 연소득 ' + manwon(bIncome) + '원 이하', ok: income > 0 && income <= bIncome, detail: income > bIncome ? '초과' : '충족' },
      { label: '담보주택 6억원 이하', ok: price > 0 && price <= BOGEUM.priceLimit, detail: price > BOGEUM.priceLimit ? '초과' : '충족' },
      { label: '무주택 또는 1주택(처분 조건)', ok: true, detail: '직접 확인' }
    ];
    var bEligible = bChecks[0].ok && bChecks[1].ok;
    var bMonthly = pmt(bLimit, bRate.rate, bMonths);

    var notes = [
      '디딤돌·보금자리론은 정책자금이라 스트레스 DSR을 적용하지 않고 LTV·DTI로 심사합니다.',
      '디딤돌대출은 2025년 6월 27일 이후 매매계약분 기준 한도(일반 2억·생애최초 2.4억·신혼 3.2억)를 적용했습니다.',
      '보금자리론은 아낌e 기준 금리(2026년 12월)이며, 규제지역 담보는 0.2%p가 더해집니다.'
    ];
    if (dRate.pref > 0) { notes.push('디딤돌 우대금리 ' + ratePct(dRate.pref) + 'p(가구 유형·자녀 수 중 유리한 하나)를 반영했습니다.'); }
    if (bRate.pref > 0) { notes.push('보금자리론 우대금리 ' + ratePct(bRate.pref) + 'p를 반영했습니다(최대 1.0%p).'); }
    if (local) { notes.push('디딤돌은 지방 소재 주택이면 기본금리에서 0.2%p 더 낮아집니다.'); }

    var cheaper = null;
    if (dEligible && bEligible && dLimit > 0 && bLimit > 0) {
      cheaper = dRate.rate <= bRate.rate ? 'didimdol' : 'bogeum';
    } else if (dEligible) { cheaper = 'didimdol'; }
    else if (bEligible) { cheaper = 'bogeum'; }

    return {
      hasData: income > 0 && price > 0,
      income: income,
      price: price,
      area: area,
      children: children,
      household: householdOf(household),
      years: years,
      didimdol: {
        incomeLimit: dIncome, priceLimit: dPrice, cap: dCap, ltv: dLtv, rate: dRate.rate,
        baseRate: dRate.base, pref: dRate.pref, localCut: dRate.localCut,
        limit: Math.max(0, dLimit), monthly: dMonthly, months: dMonths,
        dtiLimit: dDti, ltvLimit: dLtvLimit, eligible: dEligible, checks: dChecks,
        interest: Math.max(0, dMonthly * dMonths - dLimit)
      },
      bogeum: {
        incomeLimit: bIncome, priceLimit: BOGEUM.priceLimit, cap: bCap, ltv: bLtv, dti: bDti, rate: bRate.rate,
        baseRate: bRate.base, pref: bRate.pref, regulatedAdd: bRate.regulatedAdd,
        limit: Math.max(0, bLimit), monthly: bMonthly, months: bMonths,
        dtiLimit: bDtiLimit, ltvLimit: bLtvLimit, eligible: bEligible, checks: bChecks,
        interest: Math.max(0, bMonthly * bMonths - bLimit)
      },
      cheaper: cheaper,
      notes: notes
    };
  }

  /* ============================================================
     복사용 텍스트
     ============================================================ */

  function reportChungyak(r) {
    if (!r) { return ''; }
    var lines = [];
    lines.push('[청약 가점] ' + r.total + '점 / 84점 (' + r.grade.label + ')');
    lines.push('· 무주택기간 ' + r.noHouse.months + '개월 → ' + r.noHouse.points + '/32점' + (r.noHouse.reason ? ' (' + r.noHouse.reason + ' 기산)' : ''));
    lines.push('· 부양가족 ' + r.family.count + '명 → ' + r.family.points + '/35점');
    lines.push('· 청약통장 ' + r.account.months + '개월 → ' + r.account.points + '/17점' +
      (r.account.spousePoints ? ' (배우자 +' + r.account.spousePoints + ')' : ''));
    lines.push('· 기준일: ' + r.asOf);
    if (r.noHouse.ladder) { lines.push('· 다음 2점까지 ' + r.noHouse.ladder.needMonths + '개월'); }
    if (r.account.ladder) { lines.push('· 통장 다음 1점까지 ' + r.account.ladder.needMonths + '개월'); }
    lines.push('— 청약 가점 & 주담대 한도 계산소 · ydnhayla.github.io/housing-loan-lab');
    return lines.join('\n');
  }

  function reportLoan(r) {
    if (!r || !r.hasData) { return ''; }
    var lines = [];
    lines.push('[주담대 한도] ' + manwon(r.limit) + '원 (DSR ' + pct(r.dsrRate, 0) + ' 기준, ' + r.region.name + ')');
    lines.push('· 연소득 ' + won(r.income) + ' · 주택가격 ' + manwon(r.price) + '원 · ' + r.years + '년 원리금균등');
    lines.push('· 스트레스 금리 ' + ratePct(r.stress) + 'p → 심사금리 ' + ratePct(r.auditRate) + ' (실제 금리 ' + ratePct(r.rate) + ')');
    lines.push('· DSR 한도 ' + manwon(r.dsrLimit) + '원 · LTV 한도 ' + manwon(r.ltvLimit) + '원' +
      (r.totalCap !== Infinity ? ' · 총액 상한 ' + manwon(r.totalCap) + '원' : ''));
    lines.push('· 최종 한도 ' + manwon(r.limit) + '원 (' + r.limiting + '이 결정)');
    lines.push('· 월 상환액 ' + won(r.monthly) + ' · 총 이자 ' + manwon(r.interest) + '원');
    lines.push('· 필요 자기자금 ' + manwon(r.needCash) + '원');
    lines.push(' — 청약 가점 & 주담대 한도 계산소 · ydnhayla.github.io/housing-loan-lab');
    return lines.join('\n');
  }

  function reportPolicy(r) {
    if (!r || !r.hasData) { return ''; }
    var lines = [];
    lines.push('[정책자금] ' + r.household.name + ' · 소득 ' + manwon(r.income) + '원 · 집값 ' + manwon(r.price) + '원');
    lines.push('· 디딤돌: ' + (r.didimdol.eligible ? manwon(r.didimdol.limit) + '원, 연 ' + ratePct(r.didimdol.rate) : '요건 미충족') +
      (r.didimdol.eligible ? ' · 월 ' + won(r.didimdol.monthly) : ''));
    lines.push('· 보금자리론: ' + (r.bogeum.eligible ? manwon(r.bogeum.limit) + '원, 연 ' + ratePct(r.bogeum.rate) : '요건 미충족') +
      (r.bogeum.eligible ? ' · 월 ' + won(r.bogeum.monthly) : ''));
    lines.push('· 유리한 상품: ' + (r.cheaper === 'didimdol' ? '디딤돌대출' : r.cheaper === 'bogeum' ? '보금자리론' : '해당 없음'));
    lines.push('— 청약 가점 & 주담대 한도 계산소 · ydnhayla.github.io/housing-loan-lab');
    return lines.join('\n');
  }

  return {
    ASOF: ASOF,
    CHUNGAEK: CHUNGAEK,
    RULES: RULES,
    LOAN_TYPES: LOAN_TYPES,
    REGIONS: REGIONS,
    HOUSEHOLDS: HOUSEHOLDS,
    num: num, clamp: clamp, round: round, comma: comma, won: won, manwon: manwon,
    pct: pct, ratePct: ratePct,
    parseDate: parseDate, monthsBetween: monthsBetween, isoToday: isoToday,
    noHousePoints: noHousePoints, familyPoints: familyPoints, accountPoints: accountPoints,
    spouseAccountPoints: spouseAccountPoints,
    calcChungyak: calcChungyak, calcLoan: calcLoan, calcPolicy: calcPolicy,
    pv: pv, pmt: pmt,
    regionOf: regionOf, loanTypeOf: loanTypeOf, stressOf: stressOf,
    reportChungyak: reportChungyak, reportLoan: reportLoan, reportPolicy: reportPolicy
  };
});
