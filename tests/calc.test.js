/* 청약 가점 & 주담대 한도 계산소 — 계산 엔진 테스트 (quickjs 러너용) */
var assert = require('assert');
var C = require('../assets/js/calc.js');

var fail = 0, count = 0;
function t(name, fn) {
  count++;
  try { fn(); } catch (e) { fail++; throw new Error(name + ' :: ' + e.message); }
}
function near(actual, expected, tol, label) {
  if (Math.abs(actual - expected) > (tol || 1)) {
    throw new Error((label || '') + ' expected ' + expected + ' got ' + actual);
  }
}

/* ---------------- 숫자 도구 ---------------- */
t('comma', function () { assert.strictEqual(C.comma(1234567), '1,234,567'); });
t('won', function () { assert.strictEqual(C.won(0), '0원'); });
t('manwon 억', function () { assert.strictEqual(C.manwon(2751700000), '27억 5,170만'); });
t('manwon 만', function () { assert.strictEqual(C.manwon(275170000), '2억 7,517만'); });
t('pct', function () { assert.strictEqual(C.pct(0.4, 0), '40%'); });
t('ratePct', function () { assert.strictEqual(C.ratePct(0.75, 2), '0.75%'); });
t('monthsBetween 기본', function () {
  assert.strictEqual(C.monthsBetween(C.parseDate('2020-01-15'), C.parseDate('2021-01-15')), 12);
});
t('monthsBetween 생일 전', function () {
  assert.strictEqual(C.monthsBetween(C.parseDate('2020-05-10'), C.parseDate('2021-05-09')), 11);
});

/* ---------------- ① 가점표 ---------------- */
t('무주택 0개월 2점', function () { assert.strictEqual(C.noHousePoints(0), 2); });
t('무주택 11개월 2점', function () { assert.strictEqual(C.noHousePoints(11), 2); });
t('무주택 12개월 4점', function () { assert.strictEqual(C.noHousePoints(12), 4); });
t('무주택 179개월 30점', function () { assert.strictEqual(C.noHousePoints(179), 30); });
t('무주택 180개월 32점', function () { assert.strictEqual(C.noHousePoints(180), 32); });
t('무주택 240개월 상한 32점', function () { assert.strictEqual(C.noHousePoints(240), 32); });
t('부양 0명 5점', function () { assert.strictEqual(C.familyPoints(0), 5); });
t('부양 1명 10점', function () { assert.strictEqual(C.familyPoints(1), 10); });
t('부양 3명 20점', function () { assert.strictEqual(C.familyPoints(3), 20); });
t('부양 6명 35점', function () { assert.strictEqual(C.familyPoints(6), 35); });
t('부양 9명 상한 35점', function () { assert.strictEqual(C.familyPoints(9), 35); });
t('통장 0개월 1점', function () { assert.strictEqual(C.accountPoints(0), 1); });
t('통장 5개월 1점', function () { assert.strictEqual(C.accountPoints(5), 1); });
t('통장 6개월 2점', function () { assert.strictEqual(C.accountPoints(6), 2); });
t('통장 12개월 3점', function () { assert.strictEqual(C.accountPoints(12), 3); });
t('통장 179개월 16점', function () { assert.strictEqual(C.accountPoints(179), 16); });
t('통장 180개월 17점', function () { assert.strictEqual(C.accountPoints(180), 17); });
t('배우자 48개월 → 3점 상한', function () { assert.strictEqual(C.spouseAccountPoints(48), 3); });
t('배우자 12개월 → 2점', function () { assert.strictEqual(C.spouseAccountPoints(12), 2); });
t('배우자 8개월 → 1점', function () { assert.strictEqual(C.spouseAccountPoints(8), 1); });

/* ---------------- ① 가점 계산 ---------------- */
var base = {
  asOf: '2026-12-12', birthDate: '1988-04-17', married: true, marriageDate: '2017-10-21',
  dependents: 3, accountStart: '2012-06-14', spouseAccountMonths: 48
};
t('예시 총점', function () {
  var r = C.calcChungyak(base);
  /* 무주택 20(9년) + 부양 20(3명) + 통장 16 + 배우자 3 → 17점 상한 */
  assert.strictEqual(r.noHouse.points, 20);
  assert.strictEqual(r.family.points, 20);
  assert.strictEqual(r.account.points, 16);
  assert.strictEqual(r.account.spousePoints, 3);
  assert.strictEqual(r.account.pointsTotal, 17);
  assert.strictEqual(r.total, 57);
});
t('기산일 혼인신고일', function () {
  var r = C.calcChungyak(base);
  assert.strictEqual(r.noHouse.start, '2017-10-21');
  assert.strictEqual(r.noHouse.reason, '혼인신고일');
});
t('만 30세 이후 혼인은 30세 기산', function () {
  var r = C.calcChungyak({ asOf: '2026-12-12', birthDate: '1985-03-01', married: true, marriageDate: '2020-05-01', dependents: 0, accountStart: '2010-01-01' });
  assert.strictEqual(r.noHouse.start, '2015-03-01');
  assert.strictEqual(r.noHouse.reason, '만 30세');
});
t('만 30세 미만 미혼 0점', function () {
  var r = C.calcChungyak({ asOf: '2026-12-12', birthDate: '2002-01-05', married: false, dependents: 1, accountStart: '2021-01-01' });
  assert.strictEqual(r.noHouse.points, 0);
  assert.strictEqual(r.family.points, 10);
});
t('주택 처분일부터 재기산', function () {
  var r = C.calcChungyak({ asOf: '2026-12-12', birthDate: '1980-01-01', ownedHouse: true, disposeDate: '2020-06-30', dependents: 0, accountStart: '2005-01-01' });
  assert.strictEqual(r.noHouse.start, '2020-06-30');
  assert.strictEqual(r.noHouse.points, 14); /* 6년 5개월 */
});
t('현재 유주택은 가점제 제외', function () {
  var r = C.calcChungyak({ asOf: '2026-12-12', birthDate: '1980-01-01', ownedHouse: true, dependents: 2, accountStart: '2005-01-01' });
  assert.strictEqual(r.excluded, true);
  assert.strictEqual(r.noHouse.points, 0);
  assert.ok(r.warnings.length > 0);
});
t('미혼이면 배우자 점수 무시', function () {
  var r = C.calcChungyak({ asOf: '2026-12-12', birthDate: '1990-01-01', married: false, dependents: 0, accountStart: '2015-01-01', spouseAccountMonths: 120 });
  assert.strictEqual(r.account.spousePoints, 0);
});
t('통장 합산 17점 상한', function () {
  var r = C.calcChungyak({ asOf: '2026-12-12', birthDate: '1980-01-01', married: true, marriageDate: '2005-01-01', dependents: 0, accountStart: '2006-01-01', spouseAccountMonths: 240 });
  assert.strictEqual(r.account.points, 17);
  assert.strictEqual(r.account.pointsTotal, 17);
});
t('만점 84점', function () {
  var r = C.calcChungyak({ asOf: '2026-12-12', birthDate: '1970-01-01', married: true, marriageDate: '1995-01-01', dependents: 6, accountStart: '2000-01-01' });
  assert.strictEqual(r.total, 84);
});
t('다음 점수 안내', function () {
  var r = C.calcChungyak(base);
  assert.ok(r.noHouse.ladder.needMonths > 0 && r.noHouse.ladder.needMonths <= 12);
  assert.strictEqual(r.account.ladder.nextPoints, 17);
});

/* ---------------- ② 대출 ---------------- */
t('스트레스 수도권 변동 3.0', function () { assert.strictEqual(C.stressOf('capitalReg', 'variable'), 3.0); });
t('스트레스 수도권 비규제도 3.0', function () { assert.strictEqual(C.stressOf('capital', 'variable'), 3.0); });
t('스트레스 지방 변동 0.75', function () { assert.strictEqual(C.stressOf('local', 'variable'), 0.75); });
t('스트레스 수도권 혼합5 2.4', function () { assert.strictEqual(C.stressOf('capitalReg', 'mixed5'), 2.4); });
t('스트레스 지방 주기5 0.225', function () { near(C.stressOf('local', 'cycle5'), 0.225, 1e-9); });
t('스트레스 고정형 0', function () { assert.strictEqual(C.stressOf('capitalReg', 'fixed70'), 0); });
t('연금현가·월상환액 역함수', function () {
  var monthly = C.pmt(300000000, 4.9, 360);
  near(C.pv(monthly, 4.9, 360), 300000000, 5);
});
t('수도권 변동 예시 2억 7,517만', function () {
  var r = C.calcLoan({ income: 60000000, rate: 4.9, years: 30, region: 'capitalReg', type: 'variable', price: 1000000000 });
  near(r.dsrLimit, 275176819, 10000);
  assert.strictEqual(r.limiting, 'DSR');
  near(r.monthly, 1460437, 100);
});
t('지방 변동 예시 3억 4,647만', function () {
  var r = C.calcLoan({ income: 60000000, rate: 4.9, years: 30, region: 'local', type: 'variable', price: 1000000000 });
  near(r.dsrLimit, 346473000, 200000);
});
t('스트레스 없을 때 3억 7,684만', function () {
  var r = C.calcLoan({ income: 60000000, rate: 4.9, years: 30, region: 'capitalReg', type: 'fixed70', price: 1000000000 });
  near(r.dsrLimit, 376842000, 200000);
});
t('LTV가 한도를 정함', function () {
  var r = C.calcLoan({ income: 200000000, rate: 4.0, years: 30, region: 'capitalReg', type: 'variable', price: 300000000 });
  assert.strictEqual(r.limiting, 'LTV');
  assert.strictEqual(r.limit, 120000000);
});
t('총액 상한 6억', function () {
  var r = C.calcLoan({ income: 500000000, rate: 4.0, years: 30, region: 'capitalReg', type: 'variable', price: 1200000000 });
  assert.strictEqual(r.totalCap, 600000000);
});
t('총액 상한 4억', function () {
  var r = C.calcLoan({ income: 500000000, rate: 4.0, years: 30, region: 'capitalReg', type: 'variable', price: 2000000000 });
  assert.strictEqual(r.totalCap, 400000000);
});
t('총액 상한 2억', function () {
  var r = C.calcLoan({ income: 500000000, rate: 4.0, years: 30, region: 'capitalReg', type: 'variable', price: 3000000000 });
  assert.strictEqual(r.totalCap, 200000000);
});
t('지방은 총액 상한 없음', function () {
  var r = C.calcLoan({ income: 100000000, rate: 4.0, years: 30, region: 'local', type: 'variable', price: 800000000 });
  assert.strictEqual(r.totalCap, Infinity);
});
t('수도권 만기 30년 제한', function () {
  var r = C.calcLoan({ income: 60000000, rate: 4.0, years: 40, region: 'capital', type: 'variable', price: 500000000 });
  assert.strictEqual(r.years, 30);
  var l = C.calcLoan({ income: 60000000, rate: 4.0, years: 40, region: 'local', type: 'variable', price: 500000000 });
  assert.strictEqual(l.years, 40);
});
t('생애최초 LTV 80 지방', function () {
  var r = C.calcLoan({ income: 60000000, rate: 4.0, years: 30, region: 'local', type: 'variable', price: 500000000, first: true });
  assert.strictEqual(r.ltv, 0.8);
});
t('생애최초 수도권은 70', function () {
  var r = C.calcLoan({ income: 60000000, rate: 4.0, years: 30, region: 'capital', type: 'variable', price: 500000000, first: true });
  assert.strictEqual(r.ltv, 0.7);
});
t('2금융 DSR 50%가 한도 확대', function () {
  var a = C.calcLoan({ income: 60000000, rate: 4.9, years: 30, region: 'local', type: 'variable', price: 1000000000 });
  var b = C.calcLoan({ income: 60000000, rate: 4.9, years: 30, region: 'local', type: 'variable', price: 1000000000, dsr: 'nonbank' });
  assert.ok(b.dsrLimit > a.dsrLimit);
});
t('기존 대출이 한도를 줄임', function () {
  var a = C.calcLoan({ income: 60000000, rate: 4.9, years: 30, region: 'local', type: 'variable', price: 1000000000 });
  var b = C.calcLoan({ income: 60000000, otherAnnual: 6000000, rate: 4.9, years: 30, region: 'local', type: 'variable', price: 1000000000 });
  assert.ok(b.limit < a.limit);
  near(b.limit, a.limit * 0.75, 3000000);
});
t('스트레스 감소액 계산', function () {
  var r = C.calcLoan({ income: 60000000, rate: 4.9, years: 30, region: 'capitalReg', type: 'variable', price: 1000000000 });
  near(r.cut, 101665000, 300000);
  near(r.cutPct, 0.27, 0.02);
  assert.ok(r.needCash > 0);
});
t('고정형은 감소 없음', function () {
  var r = C.calcLoan({ income: 60000000, rate: 4.9, years: 30, region: 'capitalReg', type: 'fixed70', price: 1000000000 });
  assert.strictEqual(r.cut, 0);
});
t('소득 없으면 hasData false', function () {
  assert.strictEqual(C.calcLoan({ income: 0, price: 500000000 }).hasData, false);
});
t('DSR 스트레스 반영은 40% 근처', function () {
  var r = C.calcLoan({ income: 60000000, rate: 4.9, years: 30, region: 'capitalReg', type: 'variable', price: 1000000000 });
  near(r.dsrStress, 0.4, 0.001);
  assert.ok(r.dsrActual < 0.4);
});

/* ---------------- ③ 정책자금 ---------------- */
t('디딤돌 일반 상한 2억', function () {
  var r = C.calcPolicy({ household: 'general', income: 50000000, price: 500000000, children: 0, years: 30, region: 'local' });
  assert.strictEqual(r.didimdol.cap, 200000000);
  assert.strictEqual(r.didimdol.limit, 200000000);
});
t('디딤돌 생애최초 2.4억·LTV 80', function () {
  var r = C.calcPolicy({ household: 'first', income: 60000000, price: 400000000, children: 0, years: 30, region: 'local' });
  assert.strictEqual(r.didimdol.cap, 240000000);
  assert.strictEqual(r.didimdol.ltv, 0.8);
});
t('디딤돌 신혼 3.2억', function () {
  var r = C.calcPolicy({ household: 'newlywed', income: 60000000, price: 600000000, children: 0, years: 30, region: 'capital' });
  assert.strictEqual(r.didimdol.cap, 320000000);
  assert.strictEqual(r.didimdol.eligible, true);
});
t('디딤돌 소득 초과 미충족', function () {
  var r = C.calcPolicy({ household: 'general', income: 70000000, price: 400000000, children: 0, years: 30, region: 'local' });
  assert.strictEqual(r.didimdol.eligible, false);
});
t('디딤돌 주택가격 초과 미충족', function () {
  var r = C.calcPolicy({ household: 'general', income: 50000000, price: 600000000, children: 0, years: 30, region: 'local' });
  assert.strictEqual(r.didimdol.eligible, false);
});
t('디딤돌 면적 초과 미충족', function () {
  var r = C.calcPolicy({ household: 'general', income: 50000000, price: 400000000, area: 100, children: 0, years: 30, region: 'local' });
  assert.strictEqual(r.didimdol.eligible, false);
});
t('디딤돌 지방 0.2%p 인하', function () {
  var a = C.calcPolicy({ household: 'general', income: 50000000, price: 400000000, children: 0, years: 30, region: 'capital' });
  var b = C.calcPolicy({ household: 'general', income: 50000000, price: 400000000, children: 0, years: 30, region: 'local' });
  near(a.didimdol.rate - b.didimdol.rate, 0.2, 0.001);
});
t('디딤돌 금리 하한 1.5%', function () {
  var r = C.calcPolicy({ household: 'manychild', income: 20000000, price: 300000000, children: 3, years: 30, region: 'local' });
  assert.ok(r.didimdol.rate >= 1.5);
});
t('보금자리 생애최초 4.2억', function () {
  var r = C.calcPolicy({ household: 'first', income: 65000000, price: 600000000, children: 0, years: 40, region: 'capital' });
  assert.strictEqual(r.bogeum.cap, 420000000);
  assert.strictEqual(r.bogeum.eligible, true);
});
t('보금자리 소득 상한 신혼 8,500', function () {
  var r = C.calcPolicy({ household: 'newlywed', income: 80000000, price: 500000000, children: 0, years: 30, region: 'capital' });
  assert.strictEqual(r.bogeum.incomeLimit, 85000000);
  assert.strictEqual(r.bogeum.eligible, true);
});
t('보금자리 2자녀 소득 1억·한도 4억', function () {
  var r = C.calcPolicy({ household: 'twochild', income: 95000000, price: 600000000, children: 2, years: 30, region: 'capital' });
  assert.strictEqual(r.bogeum.incomeLimit, 100000000);
  assert.strictEqual(r.bogeum.cap, 400000000);
  assert.strictEqual(r.bogeum.eligible, true);
});
t('보금자리 주택가격 6억 초과 미충족', function () {
  var r = C.calcPolicy({ household: 'general', income: 50000000, price: 700000000, children: 0, years: 30, region: 'capital' });
  assert.strictEqual(r.bogeum.eligible, false);
});
t('보금자리 규제지역 LTV 60·금리 가산', function () {
  var a = C.calcPolicy({ household: 'general', income: 70000000, price: 600000000, children: 0, years: 30, region: 'capital', regulated: false });
  var b = C.calcPolicy({ household: 'general', income: 70000000, price: 600000000, children: 0, years: 30, region: 'capital', regulated: true });
  assert.strictEqual(a.bogeum.ltv, 0.7);
  assert.strictEqual(b.bogeum.ltv, 0.6);
  near(b.bogeum.rate - a.bogeum.rate, 0.2, 0.001);
});
t('보금자리 금리 30년 5.20', function () {
  var r = C.calcPolicy({ household: 'general', income: 50000000, price: 400000000, children: 0, years: 30, region: 'capital' });
  near(r.bogeum.baseRate, 5.2, 0.001);
});
t('디딤돌이 유리 상품', function () {
  var r = C.calcPolicy({ household: 'newlywed', income: 60000000, price: 500000000, children: 1, years: 30, region: 'capital' });
  assert.strictEqual(r.cheaper, 'didimdol');
});
t('소득 없으면 hasData false', function () {
  assert.strictEqual(C.calcPolicy({ income: 0, price: 0 }).hasData, false);
});

/* ---------------- 보고서 ---------------- */
t('가점 보고서', function () {
  var r = C.calcChungyak(base);
  var s = C.reportChungyak(r);
  assert.ok(s.indexOf('84점') > -1 && s.indexOf('청약 가점') > -1);
});
t('대출 보고서', function () {
  var r = C.calcLoan({ income: 60000000, rate: 4.9, years: 30, region: 'capitalReg', type: 'variable', price: 1000000000 });
  var s = C.reportLoan(r);
  assert.ok(s.indexOf('주담대 한도') > -1 && s.indexOf('2억 7,517만') > -1);
});
t('정책자금 보고서', function () {
  var r = C.calcPolicy({ household: 'newlywed', income: 60000000, price: 500000000, children: 1, years: 30, region: 'capital' });
  var s = C.reportPolicy(r);
  assert.ok(s.indexOf('디딤돌') > -1 && s.indexOf('보금자리') > -1);
});

/* ---------------- 무작위 대조 (1,000건) ---------------- */
t('무작위 1,000건: 한도는 DSR·LTV·상한·집값 이하', function () {
  for (var i = 0; i < 1000; i++) {
    var income = Math.round(Math.random() * 150000000);
    var price = Math.round(Math.random() * 2000000000);
    var region = ['capitalReg', 'capital', 'local'][i % 3];
    var type = ['variable', 'mixed5', 'cycle9', 'fixed70'][i % 4];
    var r = C.calcLoan({ income: income, rate: 3 + Math.random() * 4, years: 30, region: region, type: type, price: price });
    assert.ok(r.limit <= r.dsrLimit + 1);
    assert.ok(r.limit <= r.ltvLimit + 1);
    assert.ok(r.limit <= r.totalCap + 1);
    assert.ok(r.limit <= r.price + 1);
    assert.ok(r.limit >= 0);
    assert.ok(r.dsrStress <= r.dsrRate + 1e-6 || r.limit === 0);
  }
});
t('무작위 1,000건: 가점 0~84', function () {
  for (var j = 0; j < 1000; j++) {
    var r = C.calcChungyak({
      asOf: '2026-12-12',
      birthDate: '19' + (60 + (j % 40)) + '-0' + (1 + j % 9) + '-1' + (j % 9),
      married: j % 2 === 0,
      marriageDate: '20' + (10 + j % 15) + '-0' + (1 + j % 9) + '-1' + (j % 9),
      dependents: j % 8,
      accountStart: '20' + (5 + j % 20) + '-0' + (1 + j % 9) + '-1' + (j % 9),
      spouseAccountMonths: j % 120
    });
    assert.ok(r.total >= 0 && r.total <= 84);
    assert.ok(r.noHouse.points <= 32 && r.family.points <= 35 && r.account.pointsTotal <= 17);
  }
});

if (fail > 0) { throw new Error('failures: ' + fail); }
console.log('  ' + count + ' tests passed');
console.log('ALL PASS');
