/*!
 * 청약 가점 & 주담대 한도 계산소 — 화면 조작
 * 입력 → 계산 → 결과·표·요약 카드. 모든 값은 브라우저 안에서만 다룹니다.
 */
(function () {
  'use strict';

  var L = window.HousingLoan;
  var $ = function (id) { return document.getElementById(id); };
  var STORE_KEY = 'housingLoanLab.v1';
  var DECIMAL = { 'f2-rate': 1, 'f3-area': 1 };
  var current = { 1: null, 2: null, 3: null };
  var TAB = '1';

  /* ------------------------------------------------------------
     작은 도구
     ------------------------------------------------------------ */
  function toast(msg) {
    var t = $('toast');
    if (!t) { return; }
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('is-on'); }, 2200);
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function digitsBefore(el) {
    var raw = el.value.slice(0, el.selectionStart || 0);
    return (raw.match(/\d/g) || []).length;
  }

  function placeCaret(el, count) {
    if (document.activeElement !== el) { return; }
    var seen = 0;
    var pos = el.value.length;
    for (var i = 0; i < el.value.length; i++) {
      if (/\d/.test(el.value[i])) {
        seen++;
        if (seen === count) { pos = i + 1; break; }
      }
    }
    try { el.setSelectionRange(pos, pos); } catch (e) { /* noop */ }
  }

  function bindMoneyInputs(root) {
    Array.prototype.forEach.call(root.querySelectorAll('input.money'), function (el) {
      el.addEventListener('input', function () {
        if (DECIMAL[el.id]) {
          var cleaned = el.value.replace(/[^0-9.]/g, '');
          var parts = cleaned.split('.');
          el.value = parts[0] + (parts.length > 1 ? '.' + parts.slice(1).join('').slice(0, 2) : '');
          return;
        }
        var caret = digitsBefore(el);
        var digits = el.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '').slice(0, 12);
        el.value = digits ? L.comma(digits) : '';
        placeCaret(el, caret);
      });
      el.addEventListener('blur', function () {
        if (DECIMAL[el.id]) {
          var v = parseFloat(el.value);
          if (isFinite(v)) { el.value = String(Math.round(v * 100) / 100); }
        }
      });
    });
  }

  function readNum(id) {
    var el = $(id);
    return el ? L.num(el.value) : 0;
  }
  function readRaw(id) {
    var el = $(id);
    return el ? el.value.trim() : '';
  }
  function setVal(id, value) {
    var el = $(id);
    if (!el) { return; }
    if (DECIMAL[id]) { el.value = value === undefined || value === null ? '' : String(value); return; }
    el.value = value === '' || value === undefined || value === null ? '' : L.comma(value);
  }

  /* ------------------------------------------------------------
     탭
     ------------------------------------------------------------ */
  function showTab(id, focus) {
    TAB = String(id);
    ['1', '2', '3'].forEach(function (n) {
      var tab = $('tab-' + n), panel = $('panel-' + n);
      var on = n === TAB;
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.setAttribute('tabindex', on ? '0' : '-1');
      tab.classList.toggle('is-on', on);
      panel.hidden = !on;
    });
    if (focus) { $('tab-' + TAB).focus(); }
    save();
    render(TAB);
  }

  function bindTabs() {
    Array.prototype.forEach.call(document.querySelectorAll('[role=tab]'), function (tab) {
      tab.addEventListener('click', function () { showTab(tab.getAttribute('data-tab')); });
      tab.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') { return; }
        e.preventDefault();
        var n = Number(TAB);
        if (e.key === 'ArrowRight') { n = n % 3 + 1; }
        else if (e.key === 'ArrowLeft') { n = (n + 1) % 3 + 1; }
        else if (e.key === 'Home') { n = 1; }
        else { n = 3; }
        showTab(n, true);
      });
    });
  }

  /* ------------------------------------------------------------
     저장·복원
     ------------------------------------------------------------ */
  var FIELDS = {
    1: ['f1-asof', 'f1-birth', 'f1-married', 'f1-marriage', 'f1-owned', 'f1-dispose',
        'f1-dependents', 'f1-account', 'f1-accmon', 'f1-spouse'],
    2: ['f2-income', 'f2-other', 'f2-price', 'f2-region', 'f2-dsr', 'f2-first',
        'f2-type', 'f2-rate', 'f2-years'],
    3: ['f3-household', 'f3-children', 'f3-income', 'f3-price', 'f3-area', 'f3-region',
        'f3-years', 'f3-regulated']
  };

  function save() {
    try {
      var data = { tab: TAB };
      Object.keys(FIELDS).forEach(function (t) {
        data[t] = FIELDS[t].map(function (id) {
          var el = $(id);
          if (!el) { return ''; }
          return el.type === 'checkbox' ? (el.checked ? '1' : '') : el.value;
        });
      });
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch (e) { /* 저장이 막혀도 계산은 계속 */ }
  }

  function restore() {
    var raw;
    try { raw = localStorage.getItem(STORE_KEY); } catch (e) { raw = null; }
    if (!raw) { return false; }
    try {
      var data = JSON.parse(raw);
      Object.keys(FIELDS).forEach(function (t) {
        (data[t] || []).forEach(function (v, i) {
          var el = $(FIELDS[t][i]);
          if (!el) { return; }
          if (el.type === 'checkbox') { el.checked = v === '1'; }
          else if (typeof v === 'string') { el.value = v; }
        });
      });
      if (data.tab) { showTab(data.tab); }
      return true;
    } catch (e) { return false; }
  }

  /* ------------------------------------------------------------
     선택지·표시 동기화
     ------------------------------------------------------------ */
  function buildSelects() {
    var typeSel = $('f2-type');
    if (typeSel) {
      typeSel.innerHTML = L.LOAN_TYPES.map(function (t) {
        return '<option value="' + t.id + '">' + esc(t.name) + '</option>';
      }).join('');
      typeSel.value = 'variable';
    }
    var hSel = $('f3-household');
    if (hSel) {
      hSel.innerHTML = L.HOUSEHOLDS.map(function (h) {
        return '<option value="' + h.id + '">' + esc(h.name) + '</option>';
      }).join('');
      hSel.value = 'general';
    }
  }

  function syncFields1() {
    $('wrap-marriage').hidden = $('f1-married').value !== 'yes';
    $('wrap-dispose').hidden = !$('f1-owned').checked;
    var accDate = readRaw('f1-account');
    var accMon = readRaw('f1-accmon');
    if (accDate) { $('f1-accmon').disabled = false; }
    if (accMon && !accDate) { /* 직접 입력 유지 */ }
  }

  function syncFields2() {
    var first = $('f2-first').checked;
    var region = L.regionOf($('f2-region').value);
    var ltv = first ? (region.id === 'local' ? 80 : 70) : Math.round(region.ltv * 100);
    $('f2-ltv').value = String(ltv);
    var stress = L.stressOf($('f2-region').value, $('f2-type').value);
    $('f2-stress-note').textContent = '스트레스 금리 +' + L.ratePct(stress) + 'p (심사에만 적용)';
    $('f2-years-note').textContent = region.maxYears <= 30
      ? '수도권은 만기 30년 이내' : '지방은 40년 만기까지 가능';
  }

  /* ------------------------------------------------------------
     결과 렌더링 공통
     ------------------------------------------------------------ */
  function kvRows(rows) {
    return rows.map(function (r) {
      var cls = 'kv-row' + (r[2] ? ' ' + r[2] : '');
      return '<div class="' + cls + '"><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>';
    }).join('');
  }

  function barChart(el, rows) {
    var max = 1;
    rows.forEach(function (r) { max = Math.max(max, r.value); });
    el.innerHTML = rows.map(function (r) {
      var w = Math.max(2, Math.min(100, r.value / max * 100));
      return '<div class="bc-row"><span class="bc-label">' + esc(r.label) + '</span>' +
        '<span class="bc-track" style="width:' + w.toFixed(1) + '%">' +
        '<i class="bc-seg ' + (r.cls || 's1') + '" style="width:100%"></i></span></div>' +
        '<p class="bc-total"><b>' + esc(r.text) + '</b></p>';
    }).join('');
    el.hidden = false;
  }

  function detailTable(tbody, rows) {
    tbody.innerHTML = rows.map(function (r) {
      var cls = r[2] ? ' class="' + r[2] + '"' : '';
      return '<tr' + cls + '><th scope="row">' + esc(r[0]) + '</th><td class="num">' + esc(r[1]) + '</td></tr>';
    }).join('');
  }

  function emptyState(ids, title) {
    var tag = $(ids.tag), big = $(ids.big), sub = $(ids.sub);
    tag.textContent = '대기 중';
    tag.className = 'res-tag';
    big.className = 'res-big';
    big.style.cssText = 'font-size:26px;color:var(--ink-2)';
    big.textContent = title;
    sub.textContent = '';
    $(ids.kv).innerHTML = '';
    $(ids.notes).innerHTML = '';
    $(ids.actions).hidden = true;
    if (ids.chart) { $(ids.chart).hidden = true; }
    if (ids.detail) { $(ids.detail).hidden = true; }
    if (ids.table) { $(ids.table).hidden = true; }
    if (ids.bars) { $(ids.bars).innerHTML = ''; }
  }

  /* ------------------------------------------------------------
     ① 청약 가점
     ------------------------------------------------------------ */
  function inputs1() {
    return {
      asOf: readRaw('f1-asof') || L.isoToday(),
      birthDate: readRaw('f1-birth'),
      married: $('f1-married').value === 'yes',
      marriageDate: readRaw('f1-marriage'),
      ownedHouse: $('f1-owned').checked,
      disposeDate: readRaw('f1-dispose'),
      dependents: readNum('f1-dependents'),
      accountStart: readRaw('f1-account'),
      accountMonths: readNum('f1-accmon'),
      spouseAccountMonths: readNum('f1-spouse')
    };
  }

  function render1() {
    var r = L.calcChungyak(inputs1());
    current[1] = r;
    var tag = $('r1-tag'), big = $('r1-big'), sub = $('r1-sub');
    var kv = $('r1-kv'), notes = $('r1-notes'), actions = $('r1-actions'), dw = $('r1-detail-wrap');
    var bars = $('r1-bars');

    if (!r.hasData) {
      emptyState({ tag: 'r1-tag', big: 'r1-big', sub: 'r1-sub', kv: 'r1-kv', notes: 'r1-notes',
        actions: 'r1-actions', detail: 'r1-detail-wrap', bars: 'r1-bars' },
        '생년월일이나 통장 가입일을 넣어 주세요');
      return;
    }

    big.style.cssText = '';
    tag.textContent = r.grade.label;
    tag.className = 'res-tag' + (r.total >= 60 ? ' green' : (r.total >= 45 ? '' : ' warn'));
    big.className = 'res-big';
    big.innerHTML = '총 <span class="won-unit" style="font-size:.62em">' + r.total + '점</span> / 84점';
    sub.textContent = (r.asOf ? '기준일 ' + r.asOf + ' · ' : '') + '무주택 ' + r.noHouse.points +
      ' + 부양가족 ' + r.family.points + ' + 통장 ' + r.account.pointsTotal + '점';

    bars.innerHTML = r.bars.map(function (b) {
      var w = Math.max(0, Math.min(100, b.points / b.max * 100));
      return '<div class="scorebar">' +
        '<div class="scorebar__top"><span class="scorebar__label">' + esc(b.label) + '</span>' +
        '<span class="scorebar__val"><b>' + b.points + '</b> / ' + b.max + '점 · ' + esc(b.note) + '</span></div>' +
        '<div class="scorebar__track"><i class="scorebar__fill" style="width:' + w.toFixed(1) + '%"></i></div>' +
        '</div>';
    }).join('');

    var kvList = [
      ['무주택기간 (' + (r.noHouse.start ? r.noHouse.start + ' 기산' : '기산 전') + ')',
        Math.floor(r.noHouse.months / 12) + '년 ' + (r.noHouse.months % 12) + '개월 → ' + r.noHouse.points + '점'],
      ['부양가족 수', r.family.count + '명 → ' + r.family.points + '점'],
      ['청약통장 가입기간', Math.floor(r.account.months / 12) + '년 ' + (r.account.months % 12) + '개월 → ' + r.account.points + '점']
    ];
    if (r.account.spousePoints > 0) {
      kvList.push(['배우자 통장(50% 환산)', '+' + r.account.spousePoints + '점']);
    }
    kvList.push(['총 가점', r.total + '점 / 84점', 'total']);
    if (r.noHouse.ladder) {
      kvList.push(['다음 2점까지', r.noHouse.ladder.needMonths + '개월 후 (' + r.noHouse.ladder.nextPoints + '점)', 'minor']);
    }
    if (r.account.ladder) {
      kvList.push(['통장 다음 1점까지', r.account.ladder.needMonths + '개월 후 (' + r.account.ladder.nextPoints + '점)', 'minor']);
    }
    kv.innerHTML = kvRows(kvList);

    var adv = [];
    if (r.warnings.length) {
      r.warnings.forEach(function (w) { adv.push('<li class="adv risk">' + esc(w) + '</li>'); });
    }
    adv.push('<li class="adv ' + (r.total >= 60 ? 'good' : '') + '">' + esc(r.grade.desc) +
      ' 다만 당첨선은 단지·평형·공급 유형마다 달라 지원할 단지의 직전 커트라인을 함께 보세요.</li>');
    r.notes.forEach(function (n) { adv.push('<li class="adv">' + esc(n) + '</li>'); });
    if (r.noHouse.ladder && r.noHouse.months > 0) {
      adv.push('<li class="adv">무주택기간은 <b>' + r.noHouse.ladder.needMonths + '개월</b>만 더 지나면 ' +
        r.noHouse.ladder.nextPoints + '점이 됩니다. 공고일을 기준으로 계산되므로 청약 시점을 조절할 수 있습니다.</li>');
    }
    notes.innerHTML = adv.join('');

    detailTable($('r1-detail').querySelector('tbody'), [
      ['무주택기간 배점 (1년 미만 2점 ~ 15년 이상 32점)', r.noHouse.points + ' / 32'],
      ['부양가족 배점 (0명 5점 ~ 6명 이상 35점)', r.family.points + ' / 35'],
      ['청약통장 배점 (6개월 미만 1점 ~ 15년 이상 17점)', r.account.points + ' / 17'],
      ['배우자 통장 가산 (50%, 최대 3점)', '+' + r.account.spousePoints],
      ['통장 점수 합계 (17점 상한)', r.account.pointsTotal + ' / 17'],
      ['총 가점', r.total + ' / 84', 'sum-row']
    ]);
    dw.hidden = false;
    actions.hidden = false;

    drawCard1(r);
  }

  /* ------------------------------------------------------------
     ② 주담대 한도
     ------------------------------------------------------------ */
  function inputs2() {
    return {
      income: readNum('f2-income'),
      otherAnnual: readNum('f2-other'),
      price: readNum('f2-price'),
      region: $('f2-region').value,
      dsr: $('f2-dsr').value,
      first: $('f2-first').checked,
      type: $('f2-type').value,
      rate: readNum('f2-rate'),
      years: readNum('f2-years')
    };
  }

  function render2() {
    var i = inputs2();
    var r = L.calcLoan(i);
    current[2] = r;
    var tag = $('r2-tag'), big = $('r2-big'), sub = $('r2-sub');
    var kv = $('r2-kv'), chart = $('r2-chart'), notes = $('r2-notes');
    var actions = $('r2-actions'), dw = $('r2-detail-wrap');

    if (!r.hasData) {
      emptyState({ tag: 'r2-tag', big: 'r2-big', sub: 'r2-sub', kv: 'r2-kv', notes: 'r2-notes',
        actions: 'r2-actions', detail: 'r2-detail-wrap', chart: 'r2-chart' },
        '연소득과 집값을 넣으면 계산됩니다');
      return;
    }

    big.style.cssText = '';
    tag.textContent = r.limiting + ' 결정';
    tag.className = 'res-tag' + (r.limit > 0 ? ' green' : ' warn');
    big.className = 'res-big';
    big.innerHTML = L.manwon(r.limit) + '원';
    sub.textContent = r.region.name + ' · DSR ' + L.pct(r.dsrRate, 0) + ' · ' + r.years + '년 원리금균등 · ' +
      '심사금리 ' + L.pct(r.auditRate, 2) + ' (실제 ' + L.pct(r.rate, 2) + ')';

    barChart(chart, [
      { label: 'DSR', value: r.dsrLimit, cls: 's1', text: L.manwon(r.dsrLimit) + '원' },
      { label: 'LTV', value: r.ltvLimit, cls: 's3', text: L.manwon(r.ltvLimit) + '원' },
      { label: r.totalCap === Infinity ? '총액' : '총액상한', value: r.totalCap === Infinity ? r.limit : r.totalCap, cls: 's2', text: r.totalCap === Infinity ? '해당 없음' : L.manwon(r.totalCap) + '원' },
      { label: '최종', value: r.limit, cls: 's4', text: L.manwon(r.limit) + '원' }
    ]);

    kv.innerHTML = kvRows([
      ['연소득', L.won(r.income)],
      ['연간 상환 여력 (DSR ' + L.pct(r.dsrRate, 0) + ')', L.won(r.dsrRate * r.income)],
      ['기존 대출 연간 원리금', L.won(Math.max(0, r.income * r.dsrRate - r.availableAnnual)), 'minor'],
      ['스트레스 금리 (' + r.type.name + ')', '+' + L.ratePct(r.stress) + 'p'],
      ['심사금리', L.pct(r.auditRate, 2)],
      ['DSR 한도', L.manwon(r.dsrLimit) + '원'],
      ['LTV ' + L.pct(r.ltv, 0) + ' 한도', L.manwon(r.ltvLimit) + '원'],
      ['총액 상한', r.totalCap === Infinity ? '해당 없음(지방)' : L.manwon(r.totalCap) + '원'],
      ['최종 한도', L.manwon(r.limit) + '원', 'total'],
      ['월 상환액 (실제 금리)', L.won(r.monthly)],
      ['총 이자', L.manwon(r.interest) + '원', 'minor'],
      ['필요 자기자금', L.manwon(r.needCash) + '원', 'total'],
      ['DSR (실제 금리)', r.dsrActual === null ? '-' : L.pct(r.dsrActual, 1)],
      ['DSR (스트레스 반영)', r.dsrStress === null ? '-' : L.pct(r.dsrStress, 1), 'minor']
    ]);

    var adv = [];
    adv.push('<li class="adv good"><b>' + esc(r.limiting) + '</b>이 한도를 정했습니다. ' +
      '한도를 늘리려면 그 항목을 먼저 손봐야 합니다.</li>');
    if (r.cut > 0) {
      adv.push('<li class="adv risk">스트레스 금리 ' + L.ratePct(r.stress) + 'p 때문에 한도가 ' +
        L.manwon(r.limitNoStress) + '원에서 <b>' + L.manwon(r.limit) + '원</b>으로 줄었습니다(−' +
        L.manwon(r.cut) + '원, ' + L.pct(r.cutPct, 1) + ').</li>');
    }
    if (r.stress >= 2.4) {
      adv.push('<li class="adv">같은 조건에서 5년 고정 혼합형으로 바꾸면 스트레스 금리가 ' +
        L.ratePct(L.stressOf($('f2-region').value, 'mixed5')) + 'p로 낮아져 한도가 늘어납니다. 대신 실제 금리가 더 높을 수 있습니다.</li>');
    }
    if (r.dsrLimit < r.ltvLimit && r.dsrLimit < r.totalCap) {
      adv.push('<li class="adv">LTV 한도는 ' + L.manwon(r.ltvLimit) + '원으로 남아 있습니다. 소득·기존 대출을 줄이면 그만큼 더 빌릴 수 있습니다.</li>');
    }
    if (r.needCash > 0) {
      adv.push('<li class="adv">집값 ' + L.manwon(r.price) + '원에서 한도를 빼면 <b>자기자금 ' + L.manwon(r.needCash) +
        '원</b>이 필요합니다. 취득세·이사비·중도금은 별도입니다.</li>');
    }
    r.notes.forEach(function (n) { adv.push('<li class="adv">' + esc(n) + '</li>'); });
    notes.innerHTML = adv.join('');

    detailTable($('r2-detail').querySelector('tbody'), [
      ['연소득', L.won(r.income)],
      ['× DSR 상한 ' + L.pct(r.dsrRate, 0), L.won(r.income * r.dsrRate)],
      ['− 기존 대출 연간 원리금', L.won(r.income * r.dsrRate - r.availableAnnual)],
      ['= 연간 원리금 여력', L.won(r.availableAnnual), 'hl'],
      ['÷ 12 = 월 상환 여력', L.won(r.availableAnnual / 12)],
      ['실제 금리 ' + L.pct(r.rate, 2) + ' + 스트레스 ' + L.ratePct(r.stress) + 'p', L.pct(r.auditRate, 2)],
      ['심사금리로 역산한 원금 (DSR 한도)', L.manwon(r.dsrLimit) + '원'],
      ['LTV ' + L.pct(r.ltv, 0) + ' × 집값 ' + L.manwon(r.price) + '원', L.manwon(r.ltvLimit) + '원'],
      ['총액 상한', r.totalCap === Infinity ? '-' : L.manwon(r.totalCap) + '원'],
      ['최종 한도(가장 작은 값)', L.manwon(r.limit) + '원', 'sum-row'],
      ['월 상환액 (원리금균등, 실제 금리)', L.won(r.monthly)],
      ['총 상환액', L.manwon(r.totalPay) + '원'],
      ['총 이자', L.manwon(r.interest) + '원']
    ]);
    dw.hidden = false;
    actions.hidden = false;

    drawCard2(r);
  }

  /* ------------------------------------------------------------
     ③ 정책자금
     ------------------------------------------------------------ */
  function inputs3() {
    return {
      household: $('f3-household').value,
      children: readNum('f3-children'),
      income: readNum('f3-income'),
      price: readNum('f3-price'),
      area: readNum('f3-area') || 85,
      region: $('f3-region').value,
      regulated: $('f3-regulated').checked,
      years: readNum('f3-years')
    };
  }

  function render3() {
    var r = L.calcPolicy(inputs3());
    current[3] = r;
    var tag = $('r3-tag'), big = $('r3-big'), sub = $('r3-sub');
    var kv = $('r3-kv'), notes = $('r3-notes'), tw = $('r3-table-wrap'), actions = $('r3-actions');

    if (!r.hasData) {
      emptyState({ tag: 'r3-tag', big: 'r3-big', sub: 'r3-sub', kv: 'r3-kv', notes: 'r3-notes',
        actions: 'r3-actions', table: 'r3-table-wrap' },
        '소득과 집값을 넣으면 비교합니다');
      return;
    }

    big.style.cssText = '';
    var best = null, bestName = '';
    if (r.cheaper === 'didimdol') { best = r.didimdol; bestName = '디딤돌대출'; }
    else if (r.cheaper === 'bogeum') { best = r.bogeum; bestName = '보금자리론'; }

    var none = !r.didimdol.eligible && !r.bogeum.eligible;
    tag.textContent = none ? '요건 미충족' : (bestName + ' 유리');
    tag.className = 'res-tag' + (none ? ' warn' : ' green');
    big.className = 'res-big';
    big.innerHTML = none ? '두 상품 모두 요건을 넘습니다'
      : bestName + ' <span class="won-unit" style="font-size:.55em">' + L.manwon(best.limit) + '원</span>';
    sub.textContent = r.household.name + ' · 소득 ' + L.manwon(r.income) + '원 · 집값 ' + L.manwon(r.price) +
      '원 · ' + r.years + '년';

    kv.innerHTML = kvRows([
      ['디딤돌 한도', r.didimdol.eligible ? L.manwon(r.didimdol.limit) + '원' : '요건 미충족',
        r.didimdol.eligible ? '' : 'minor'],
      ['디딤돌 금리 / 월 상환액', r.didimdol.eligible
        ? '연 ' + L.ratePct(r.didimdol.rate) + ' · ' + L.won(r.didimdol.monthly) : '-', 'minor'],
      ['보금자리론 한도', r.bogeum.eligible ? L.manwon(r.bogeum.limit) + '원' : '요건 미충족',
        r.bogeum.eligible ? '' : 'minor'],
      ['보금자리론 금리 / 월 상환액', r.bogeum.eligible
        ? '연 ' + L.ratePct(r.bogeum.rate) + ' · ' + L.won(r.bogeum.monthly) : '-', 'minor'],
      ['집값 대비 자기자금', L.manwon(Math.max(0, r.price - (best ? best.limit : 0))) + '원', 'total']
    ]);

    var rows = [];
    rows.push(['디딤돌', '소득 요건', r.didimdol.checks[0].detail, r.didimdol.checks[0].ok]);
    rows.push(['디딤돌', '주택가격 요건', r.didimdol.checks[1].detail, r.didimdol.checks[1].ok]);
    rows.push(['디딤돌', '면적 요건', r.didimdol.checks[2].detail, r.didimdol.checks[2].ok]);
    rows.push(['보금자리론', '소득 요건', r.bogeum.checks[0].detail, r.bogeum.checks[0].ok]);
    rows.push(['보금자리론', '주택가격 요건', r.bogeum.checks[1].detail, r.bogeum.checks[1].ok]);
    $('r3-table').querySelector('thead').innerHTML =
      '<tr><th>상품</th><th>요건</th><th>결과</th><th class="num">판정</th></tr>';
    $('r3-table').querySelector('tbody').innerHTML = rows.map(function (row) {
      return '<tr><th scope="row">' + esc(row[0]) + '</th><td>' + esc(row[1]) + '</td><td>' + esc(row[2]) +
        '</td><td class="num">' + (row[3] ? '충족' : '미충족') + '</td></tr>';
    }).join('');
    tw.hidden = false;

    var adv = [];
    if (none) {
      adv.push('<li class="adv risk">소득이나 주택가격이 두 상품의 기준을 넘습니다. 은행 주담대(② 탭)로 한도를 확인하세요.</li>');
    } else if (best) {
      var other = r.cheaper === 'didimdol' ? r.bogeum : r.didimdol;
      if (other.eligible) {
        var save = other.monthly - best.monthly;
        adv.push('<li class="adv good">' + bestName + '이 금리 ' + L.ratePct(Math.abs((r.cheaper === 'didimdol' ? r.didimdol.rate - r.bogeum.rate : r.bogeum.rate - r.didimdol.rate))) +
          'p 낮아 월 <b>' + L.won(Math.abs(save)) + '</b> 차이가 납니다.</li>');
      }
    }
    if (r.didimdol.eligible && r.didimdol.limit < r.didimdol.cap) {
      adv.push('<li class="adv">디딤돌 한도가 상한(' + L.manwon(r.didimdol.cap) + '원)이 아니라 LTV·DTI에서 정해졌습니다.</li>');
    }
    if (r.bogeum.eligible && r.bogeum.limit < r.bogeum.cap) {
      adv.push('<li class="adv">보금자리론 한도가 상한(' + L.manwon(r.bogeum.cap) + '원)이 아니라 LTV·DTI에서 정해졌습니다.</li>');
    }
    r.notes.forEach(function (n) { adv.push('<li class="adv">' + esc(n) + '</li>'); });
    notes.innerHTML = adv.join('');

    actions.hidden = false;
    drawCard3(r);
  }

  /* ------------------------------------------------------------
     복사
     ------------------------------------------------------------ */
  function reportOf(tab) {
    var r = current[tab];
    if (!r) { return ''; }
    if (tab === '1') { return L.reportChungyak(r); }
    if (tab === '2') { return L.reportLoan(r); }
    return L.reportPolicy(r);
  }

  function copyText(tab) {
    var txt = reportOf(tab);
    if (!txt) { toast('먼저 값을 넣어 주세요'); return; }
    var done = function () { toast('결과를 복사했습니다'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt, done); });
    } else {
      fallbackCopy(txt, done);
    }
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('복사가 막혔습니다. 직접 선택해 주세요'); }
    document.body.removeChild(ta);
  }

  /* ------------------------------------------------------------
     요약 카드 (1080×1350)
     ------------------------------------------------------------ */
  function canvasBase(canvas) {
    var ctx = canvas.getContext('2d');
    if (!ctx) { return null; }
    var W = canvas.width, H = canvas.height;
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#fbf6ea');
    g.addColorStop(0.55, '#f7f1e3');
    g.addColorStop(1, '#f3ecdc');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    var band = ['#111a2b', '#2f5d62', '#c89b3c', '#b3452f'];
    band.forEach(function (c, i) {
      ctx.fillStyle = c;
      ctx.fillRect(i * W / 4, 0, W / 4, 14);
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8a6a2f';
    ctx.font = '700 24px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText('H O U S I N G   L O A N   L A B', 72, 84);
    return ctx;
  }

  function drawCardFooter(ctx, W, H) {
    ctx.fillStyle = '#4d566c';
    ctx.font = '500 24px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText('참고용 시뮬레이션 · 실제 심사 결과와 다를 수 있습니다', 72, H - 96);
    ctx.fillStyle = '#8a6a2f';
    ctx.font = '700 24px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText('ydnhayla.github.io/housing-loan-lab', 72, H - 52);
  }

  function cardHead(ctx, title, sub) {
    ctx.fillStyle = '#1e2434';
    ctx.font = '800 52px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(title, 72, 186);
    ctx.fillStyle = '#4d566c';
    ctx.font = '500 27px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(sub, 72, 236);
  }

  function cardBig(ctx, text, color) {
    ctx.fillStyle = color || '#8a3021';
    ctx.font = '800 74px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(text, 72, 350);
  }

  function cardRows(ctx, rows, startY) {
    var y = startY;
    rows.forEach(function (row) {
      ctx.fillStyle = '#6f7789';
      ctx.font = '500 26px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      ctx.fillText(row[0], 72, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = row[2] ? '#8a3021' : '#1e2434';
      ctx.font = '700 28px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
      ctx.fillText(row[1], 1008, y);
      ctx.textAlign = 'left';
      ctx.strokeStyle = 'rgba(30,36,52,.10)';
      ctx.beginPath();
      ctx.moveTo(72, y + 22);
      ctx.lineTo(1008, y + 22);
      ctx.stroke();
      y += 74;
    });
    return y;
  }

  function drawCard1(r) {
    var c = $('canvas-1');
    var ctx = canvasBase(c);
    if (!ctx) { return; }
    cardHead(ctx, '내 청약 가점', (r.asOf ? r.asOf + ' 기준 · ' : '') + r.grade.label);
    cardBig(ctx, r.total + '점 / 84점', r.total >= 60 ? '#2f6b4f' : '#8a3021');
    ctx.fillStyle = '#4d566c';
    ctx.font = '500 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText('무주택 ' + r.noHouse.points + ' + 부양가족 ' + r.family.points + ' + 통장 ' + r.account.pointsTotal, 72, 404);
    cardRows(ctx, [
      ['무주택기간', Math.floor(r.noHouse.months / 12) + '년 ' + (r.noHouse.months % 12) + '개월 (' + r.noHouse.points + '점)'],
      ['부양가족', r.family.count + '명 (' + r.family.points + '점)'],
      ['청약통장', Math.floor(r.account.months / 12) + '년 ' + (r.account.months % 12) + '개월 (' + r.account.points + '점)'],
      ['배우자 통장', '+' + r.account.spousePoints + '점'],
      ['무주택 다음 점수', r.noHouse.ladder ? r.noHouse.ladder.needMonths + '개월 후 ' + r.noHouse.ladder.nextPoints + '점' : '만점'],
      ['통장 다음 점수', r.account.ladder ? r.account.ladder.needMonths + '개월 후 ' + r.account.ladder.nextPoints + '점' : '만점']
    ], 470);
    drawCardFooter(ctx, c.width, c.height);
  }

  function drawCard2(r) {
    var c = $('canvas-2');
    var ctx = canvasBase(c);
    if (!ctx) { return; }
    cardHead(ctx, '주담대 한도', r.region.name + ' · ' + r.type.name + ' · ' + r.years + '년');
    cardBig(ctx, L.manwon(r.limit) + '원', '#8a3021');
    ctx.fillStyle = '#4d566c';
    ctx.font = '500 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(L.pct(r.dsrRate, 0) + ' DSR · 스트레스 +' + L.ratePct(r.stress) + 'p · ' + r.limiting + ' 결정', 72, 404);
    cardRows(ctx, [
      ['연소득', L.manwon(r.income) + '원'],
      ['주택가격', L.manwon(r.price) + '원'],
      ['DSR 한도', L.manwon(r.dsrLimit) + '원'],
      ['LTV ' + L.pct(r.ltv, 0) + ' 한도', L.manwon(r.ltvLimit) + '원'],
      ['총액 상한', r.totalCap === Infinity ? '해당 없음' : L.manwon(r.totalCap) + '원'],
      ['월 상환액', L.won(r.monthly)],
      ['필요 자기자금', L.manwon(r.needCash) + '원', 1]
    ], 470);
    drawCardFooter(ctx, c.width, c.height);
  }

  function drawCard3(r) {
    var c = $('canvas-3');
    var ctx = canvasBase(c);
    if (!ctx) { return; }
    var title = r.cheaper === 'didimdol' ? '디딤돌대출' : r.cheaper === 'bogeum' ? '보금자리론' : '정책자금';
    cardHead(ctx, '정책자금 비교', r.household.name + ' · ' + r.years + '년');
    var best = r.cheaper === 'didimdol' ? r.didimdol : (r.cheaper === 'bogeum' ? r.bogeum : null);
    cardBig(ctx, best ? L.manwon(best.limit) + '원' : '요건 미충족', best ? '#2f6b4f' : '#9a5b1e');
    ctx.fillStyle = '#4d566c';
    ctx.font = '500 30px "Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    ctx.fillText(best ? title + ' · 연 ' + L.ratePct(best.rate) + ' · 월 ' + L.won(best.monthly) : '소득·주택가격 요건을 확인하세요', 72, 404);
    cardRows(ctx, [
      ['디딤돌 한도', r.didimdol.eligible ? L.manwon(r.didimdol.limit) + '원' : '미충족'],
      ['디딤돌 금리', r.didimdol.eligible ? '연 ' + L.ratePct(r.didimdol.rate) : '-'],
      ['보금자리 한도', r.bogeum.eligible ? L.manwon(r.bogeum.limit) + '원' : '미충족'],
      ['보금자리 금리', r.bogeum.eligible ? '연 ' + L.ratePct(r.bogeum.rate) : '-'],
      ['소득', L.manwon(r.income) + '원'],
      ['주택가격', L.manwon(r.price) + '원']
    ], 470);
    drawCardFooter(ctx, c.width, c.height);
  }

  function downloadCard(tab) {
    var c = $('canvas-' + tab);
    if (!c) { return; }
    var name = tab === '1' ? 'chungyak-score.png'
      : tab === '2' ? 'mortgage-limit.png' : 'policy-loan.png';
    if (c.toBlob) {
      c.toBlob(function (blob) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = name;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); document.body.removeChild(a); }, 400);
        toast('요약 카드를 저장했습니다');
      }, 'image/png');
    } else {
      var a2 = document.createElement('a');
      a2.href = c.toDataURL('image/png');
      a2.download = name;
      a2.click();
    }
  }

  /* ------------------------------------------------------------
     예시·초기화
     ------------------------------------------------------------ */
  function setMany(pairs) {
    Object.keys(pairs).forEach(function (id) { setVal(id, pairs[id]); });
  }

  function fillDemo(tab) {
    if (tab === '1') {
      $('f1-asof').value = L.isoToday();
      $('f1-birth').value = '1988-04-17';
      $('f1-married').value = 'yes';
      $('f1-marriage').value = '2017-10-21';
      $('f1-owned').checked = false;
      $('f1-dispose').value = '';
      setMany({ 'f1-dependents': 3, 'f1-accmon': 0 });
      $('f1-account').value = '2012-06-14';
      setMany({ 'f1-spouse': 48 });
      syncFields1();
    } else if (tab === '2') {
      setMany({ 'f2-income': 60000000, 'f2-other': 0, 'f2-price': 600000000 });
      $('f2-region').value = 'capital';
      $('f2-dsr').value = 'bank';
      $('f2-first').checked = false;
      $('f2-type').value = 'variable';
      setVal('f2-rate', 4.9);
      $('f2-years').value = '30';
      syncFields2();
    } else {
      $('f3-household').value = 'newlywed';
      setMany({ 'f3-children': 1, 'f3-income': 60000000, 'f3-price': 500000000, 'f3-area': 84 });
      $('f3-region').value = 'capital';
      $('f3-years').value = '30';
      $('f3-regulated').checked = false;
    }
    save();
    render(tab);
    toast('예시 값을 넣었습니다');
  }

  function resetTab(tab) {
    FIELDS[tab].forEach(function (id) {
      var el = $(id);
      if (!el) { return; }
      if (el.type === 'checkbox') { el.checked = false; }
      else if (el.tagName === 'SELECT') { el.selectedIndex = 0; }
      else if (el.id === 'f2-ltv') { /* 자동 값 */ }
      else { el.value = ''; }
    });
    if (tab === '1') {
      $('f1-married').value = 'no';
      $('f1-asof').value = L.isoToday();
      syncFields1();
    }
    if (tab === '2') {
      $('f2-type').value = 'variable';
      $('f2-years').value = '30';
      syncFields2();
    }
    if (tab === '3') {
      $('f3-household').value = 'general';
      $('f3-years').value = '30';
    }
    save();
    render(tab);
    toast('입력값을 지웠습니다');
  }

  /* ------------------------------------------------------------
     바인딩
     ------------------------------------------------------------ */
  function render(tab) {
    if (tab === '1') { render1(); }
    else if (tab === '2') { render2(); }
    else { render3(); }
  }

  function bindAll() {
    bindTabs();
    buildSelects();
    ['form-1', 'form-2', 'form-3'].forEach(function (id) {
      var f = $(id);
      if (f) { bindMoneyInputs(f); }
    });

    ['f1-asof', 'f1-birth', 'f1-marriage', 'f1-dispose', 'f1-dependents', 'f1-account',
     'f1-accmon', 'f1-spouse'].forEach(function (id) {
      $(id).addEventListener('input', function () { syncFields1(); render1(); });
      $(id).addEventListener('change', function () { syncFields1(); render1(); });
    });
    $('f1-married').addEventListener('change', function () { syncFields1(); render1(); });
    $('f1-owned').addEventListener('change', function () { syncFields1(); render1(); });

    ['f2-income', 'f2-other', 'f2-price', 'f2-rate'].forEach(function (id) {
      $(id).addEventListener('input', function () { render2(); });
    });
    ['f2-region', 'f2-dsr', 'f2-first', 'f2-type', 'f2-years'].forEach(function (id) {
      $(id).addEventListener('change', function () { syncFields2(); render2(); });
    });

    ['f3-children', 'f3-income', 'f3-price', 'f3-area'].forEach(function (id) {
      $(id).addEventListener('input', function () { render3(); });
    });
    ['f3-household', 'f3-region', 'f3-years', 'f3-regulated'].forEach(function (id) {
      $(id).addEventListener('change', function () { render3(); });
    });

    ['1', '2', '3'].forEach(function (n) {
      $('demo-' + n).addEventListener('click', function () { fillDemo(n); });
      $('reset-' + n).addEventListener('click', function () { resetTab(n); });
      $('print-' + n).addEventListener('click', function () { window.print(); });
      $('copy-' + n).addEventListener('click', function () { copyText(n); });
      $('card-' + n).addEventListener('click', function () {
        if (!current[n] || !current[n].hasData) { toast('먼저 금액을 넣어 주세요'); return; }
        downloadCard(n);
      });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    bindAll();
    if (!$('f1-asof').value) { $('f1-asof').value = L.isoToday(); }
    syncFields1();
    syncFields2();
    var restored = restore();
    if (!restored) { showTab('1'); }
    render(TAB);
  });
})();
