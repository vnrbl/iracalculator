/**
 * IRACALCULATOR — Precision Finance 3-in-1 Interactive Suite Controller
 * 1. Inherited IRA (10-Year Rule Side-by-Side Comparison & Local CSV/Print Export)
 * 2. Roth vs. Traditional IRA Growth (2026 & 2027 IRS Limits & Eligibility Checks)
 * 3. Owner RMD Calculator (IRS Pub 590-B Table III, Birth-Cohort Deadlines & Spouse Guard)
 *
 * Integrity & privacy guarantees:
 * - Zero numeric animations or intermediate financial figures.
 * - One deeply frozen snapshot drives KPIs, cards, charts, tables, narrative, print & CSV.
 * - Recalculates synchronously only when valid inputs or settings actually change.
 * - Zero network requests for financial data; zero balance-containing share URLs.
 * - Pure math, tax tables, and CSV sanitization live in ./tax-data.js.
 */

import {
  TAX_YEAR,
  STATE_TAX_LIST,
  STATE_TAX_LABELS,
  FILING_STATUS_LABELS,
  DEFAULT_INHERITED_PARAMS,
  ALTERNATIVE_DEFINITIONS,
  getTaxYearConfig,
  parseFinite,
  determineOwnerRbdStatus,
  validateInheritedAssumptions,
  validateRothVsTradAssumptions,
  validateRmdAssumptions,
  describeModifiedInputs,
  getIraLimit,
  runInheritedSimulation,
  buildScenarioComparison,
  buildComparisonCsv,
  runRothVsTradSimulation,
  runRmdSimulation
} from './tax-data.js';

(function () {
  'use strict';

  const SCOPE_MAP = {
    nedb_traditional: {
      accountType: 'traditional_inherited',
      beneficiaryClass: 'non_eligible_designated_beneficiary'
    },
    surviving_spouse: {
      accountType: 'traditional_inherited',
      beneficiaryClass: 'surviving_spouse',
      title: 'Surviving spouse rules are outside this 10-year optimizer',
      reason: 'Surviving spouses may treat an inherited Traditional IRA as their own, roll it over, delay distributions until the deceased spouse would have reached RBD, or recalculate RMDs using Table III/Table I.',
      authority: 'Authority: IRC § 401(a)(9)(B)(iv); SECURE 2.0 Act § 327; IRS Publication 590-B.'
    },
    edb_stretch: {
      accountType: 'traditional_inherited',
      beneficiaryClass: 'eligible_designated_beneficiary',
      title: 'Eligible Designated Beneficiary (EDB) stretch rules are not modeled',
      reason: 'Minor children of the decedent, disabled or chronically ill individuals, and beneficiaries not more than 10 years younger than the owner generally qualify for lifetime stretch RMDs (minor children switch to the 10-year clock at age 21).',
      authority: 'Authority: IRC § 401(a)(9)(E)(ii); 26 CFR § 1.401(a)(9)-4 (T.D. 10001).'
    },
    roth_inherited: {
      accountType: 'roth_inherited',
      beneficiaryClass: 'non_eligible_designated_beneficiary',
      title: 'Inherited Roth IRAs follow tax-free 10-year rules',
      reason: 'Qualified distributions from an inherited Roth IRA are generally federal income tax-free with no annual Years 1–9 RMDs (the owner is treated as having died before RBD). Because there is no ordinary-income tax bracket spike to smooth, this tax optimizer does not apply.',
      authority: 'Authority: IRC § 408A(c)(4); 26 CFR § 1.401(a)(9)-5 (T.D. 10001).'
    },
    estate_trust_charity: {
      accountType: 'traditional_inherited',
      beneficiaryClass: 'non_designated_beneficiary',
      title: 'Non-designated beneficiary rules are outside this optimizer',
      reason: 'Estates, charities, and non-see-through trusts follow either the 5-year rule (pre-RBD death) or the decedent\'s remaining ghost-life expectancy (post-RBD death), not the individual 10-year NEDB schedule.',
      authority: 'Authority: 26 CFR §§ 1.401(a)(9)-3 & -5 (T.D. 10001).'
    }
  };

  const INH_DEFAULTS = {
    scope: 'nedb_traditional',
    balance: DEFAULT_INHERITED_PARAMS.balance,
    income: DEFAULT_INHERITED_PARAMS.baseIncome,
    incomeType: DEFAULT_INHERITED_PARAMS.incomeType,
    status: DEFAULT_INHERITED_PARAMS.filingStatus,
    rbdStatus: DEFAULT_INHERITED_PARAMS.diedAfterRBD ? 'after' : 'before',
    deathYear: DEFAULT_INHERITED_PARAMS.ownerDeathYear,
    growth: DEFAULT_INHERITED_PARAMS.annualGrowthRate,
    state: DEFAULT_INHERITED_PARAMS.stateRateKey,
    customState: DEFAULT_INHERITED_PARAMS.customStateRate,
    age: DEFAULT_INHERITED_PARAMS.beneficiaryAge,
    incomeGrowth: DEFAULT_INHERITED_PARAMS.incomeGrowthRate,
    discountRate: DEFAULT_INHERITED_PARAMS.discountRate,
    reinvestDrag: DEFAULT_INHERITED_PARAMS.reinvestTaxDragRate
  };

  let activeSuite = 'inherited';
  let activeTaxYear = TAX_YEAR;
  let selectedAlternativeKey = 1;
  let showTimeAdjusted = false;
  let lastEditedLabel = null;

  // Immutable state snapshots & memoization keys (prevents stale/redundant renders)
  let lastInheritedKey = null;
  let lastInheritedResult = null;
  let lastComparison = null;
  let lastRvtKey = null;
  let lastRmdKey = null;
  let printReportHost = null;

  // Formatters
  function fmt(num) {
    const val = Math.round(Number(num) || 0);
    return (val < 0 ? '-$' : '$') + Math.abs(val).toLocaleString('en-US');
  }

  function fmtSigned(num) {
    const val = Math.round(Number(num) || 0);
    if (val === 0) return '$0';
    return (val > 0 ? '+$' : '-$') + Math.abs(val).toLocaleString('en-US');
  }

  function fmtCompact(num) {
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (abs >= 1000000) return `${sign}$${(abs / 1000000).toFixed(1)}M`;
    if (abs >= 1000) return `${sign}$${Math.round(abs / 1000)}k`;
    return `${sign}$${Math.round(abs)}`;
  }

  function fmtPct(num, digits = 1) {
    return `${Number(num).toFixed(digits)}%`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function setHTML(id, html) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  function getElValue(id, fallback) {
    const el = document.getElementById(id);
    return el ? el.value : fallback;
  }

  // -----------------------------------------------------------------
  // TAX RULE VERSION BAR (2026 / 2027)
  // -----------------------------------------------------------------
  function syncTaxYearUi() {
    const cfg = getTaxYearConfig(activeTaxYear);
    const sel = document.getElementById('select-tax-year');
    if (sel && String(sel.value) !== String(cfg.taxYear)) sel.value = String(cfg.taxYear);
    setText('tax-year-citation', `${cfg.bracketsSource.split(' (')[0]} · ${cfg.limitsSource.split(' (')[0]}`);

    const dy = document.getElementById('input-death-year');
    if (dy) dy.setAttribute('max', String(cfg.maxSupportedDeathYear));
  }

  // -----------------------------------------------------------------
  // POPULATE 50-STATE + DC SELECTOR
  // -----------------------------------------------------------------
  function populateStateSelect() {
    const select = document.getElementById('input-state');
    if (!select) return;

    const noTax = STATE_TAX_LIST.filter(s => s.group === 'no-tax' || s.group === 'ira-exempt');
    const taxed = STATE_TAX_LIST.filter(s => s.group === 'state');

    const opt = (val, label, selected = false) =>
      `<option value="${val}"${selected ? ' selected' : ''}>${escapeHtml(label)}</option>`;

    select.innerHTML = [
      `<optgroup label="Quick tiers">`,
      opt('NONE', 'No state tax — 0% (TX, FL, WA, NV…)'),
      opt('LOW', 'Low average — 3.5%'),
      opt('MED', 'U.S. average — 5.5%', true),
      opt('HIGH', 'High average — 9.0%'),
      opt('CUSTOM', 'Custom rate (%)…'),
      `</optgroup>`,
      `<optgroup label="0% or IRA-exempt states (0%)">`,
      ...noTax.map(s => opt(s.code, s.note ? `${s.name} — 0% (${s.note})` : `${s.name} — 0%`)),
      `</optgroup>`,
      `<optgroup label="States taxing IRA distributions">`,
      ...taxed.map(s => opt(s.code, `${s.name} — ${(s.rate * 100).toFixed(2).replace(/\.?0+$/, '')}%`)),
      `</optgroup>`
    ].join('');
  }

  function syncCustomStateVisibility() {
    const select = document.getElementById('input-state');
    const wrap = document.getElementById('custom-state-wrap');
    if (!select || !wrap) return;
    wrap.hidden = select.value !== 'CUSTOM';
  }

  function syncYearOfDeathNote() {
    const rbdAfter = document.getElementById('rbd-after');
    const note = document.getElementById('yod-rmd-note');
    if (note && rbdAfter) note.hidden = !rbdAfter.checked;
  }

  // -----------------------------------------------------------------
  // READ RAW INPUTS (preserves raw strings for strict validation)
  // -----------------------------------------------------------------
  function readRawInheritedParams() {
    const scopeKey = getElValue('input-beneficiary-scope', INH_DEFAULTS.scope);
    const scopeInfo = SCOPE_MAP[scopeKey] || SCOPE_MAP.nedb_traditional;
    const statusRadio = document.querySelector('input[name="filing_status"]:checked');
    const incomeTypeRadio = document.querySelector('input[name="income_type"]:checked');
    const rbdAfter = document.getElementById('rbd-after');

    return {
      taxYear: activeTaxYear,
      scopeKey,
      accountType: scopeInfo.accountType,
      beneficiaryClass: scopeInfo.beneficiaryClass,
      balance: getElValue('input-balance', INH_DEFAULTS.balance),
      baseIncome: getElValue('input-income', INH_DEFAULTS.income),
      incomeType: incomeTypeRadio ? incomeTypeRadio.value : INH_DEFAULTS.incomeType,
      filingStatus: statusRadio ? statusRadio.value : INH_DEFAULTS.status,
      diedAfterRBD: rbdAfter ? rbdAfter.checked : true,
      ownerDeathYear: getElValue('input-death-year', INH_DEFAULTS.deathYear),
      annualGrowthRate: getElValue('input-growth', INH_DEFAULTS.growth),
      stateRateKey: getElValue('input-state', INH_DEFAULTS.state),
      customStateRate: getElValue('input-custom-state', INH_DEFAULTS.customState),
      beneficiaryAge: getElValue('input-age', INH_DEFAULTS.age),
      incomeGrowthRate: getElValue('input-income-growth', INH_DEFAULTS.incomeGrowth),
      discountRate: getElValue('input-discount-rate', INH_DEFAULTS.discountRate),
      reinvestTaxDragRate: getElValue('input-reinvest-drag', INH_DEFAULTS.reinvestDrag)
    };
  }

  function readRawRvtParams() {
    return {
      taxYear: activeTaxYear,
      currentBalance: getElValue('rvt-balance', 25000),
      annualContribution: getElValue('rvt-contribution', 7500),
      currentAge: getElValue('rvt-age', 35),
      retirementAge: getElValue('rvt-ret-age', 65),
      annualReturn: getElValue('rvt-return', 7.0),
      currentTaxRate: getElValue('rvt-cur-rate', 22),
      retirementTaxRate: getElValue('rvt-ret-rate', 15),
      stateTaxRate: getElValue('rvt-state-rate', 5.0),
      filingStatus: getElValue('rvt-filing-status', 'single'),
      coveredByWorkplacePlan: getElValue('rvt-workplace-plan', 'none'),
      magi: getElValue('rvt-magi', '')
    };
  }

  function readRawRmdParams() {
    return {
      taxYear: activeTaxYear,
      beneficiaryRule: getElValue('rmd-beneficiary-rule', 'table_iii'),
      priorBalance: getElValue('rmd-balance', 500000),
      currentAge: getElValue('rmd-age', 73),
      ownerBirthYear: getElValue('rmd-birth-year', String(activeTaxYear - 73)),
      annualReturn: getElValue('rmd-return', 5.0),
      taxRate: getElValue('rmd-tax-rate', 22)
    };
  }

  // -----------------------------------------------------------------
  // PRIVACY-SAFE NAVIGATION HYDRATION (ZERO BALANCE/INCOME URL PARAMS)
  // -----------------------------------------------------------------
  function hydrateNavigationContext() {
    const rawHash = window.location.hash.replace(/^#/, '');
    const searchParams = new URLSearchParams(window.location.search);
    const hasSearchParams = searchParams.size > 0;
    const hashHasPairs = rawHash.includes('=');
    const hashParams = hashHasPairs ? new URLSearchParams(rawHash) : new URLSearchParams();
    const params = hashParams.size > 0 ? hashParams : searchParams;
    const simpleHash = !hashHasPairs ? rawHash.toLowerCase() : '';
    const calcRoot = document.getElementById('calculator');
    const defaultSuite = (calcRoot && calcRoot.dataset.defaultSuite) || 'inherited';

    let tab = params.get('tab');
    if (!tab) {
      if (simpleHash === 'roth-vs-traditional' || simpleHash === 'roth-vs-trad') tab = 'roth-vs-trad';
      else if (simpleHash === 'rmd' || simpleHash === 'rmd-calculator') tab = 'rmd';
      else tab = defaultSuite;
    }
    if (!['inherited', 'roth-vs-trad', 'rmd'].includes(tab)) tab = defaultSuite;

    if (!document.querySelector(`.suite-panel[data-suite-panel="${tab}"]`) &&
        document.querySelector(`.suite-panel[data-suite-panel="${defaultSuite}"]`)) {
      tab = defaultSuite;
    }

    activeSuite = tab;

    if (params.size > 0) {
      if (params.has('year')) {
        const y = Number(params.get('year'));
        if (y === 2027 || y === 2026) {
          activeTaxYear = y;
          syncTaxYearUi();
        }
      }

      if (tab === 'inherited') {
        if (params.has('state')) {
          const st = params.get('state').toUpperCase();
          const select = document.getElementById('input-state');
          if (select && [...select.options].some(o => o.value === st)) {
            select.value = st;
            syncCustomStateVisibility();
          }
        }
        if (params.has('rbd')) {
          setRadioGroup('rbd_status', params.get('rbd') === 'before' ? 'before' : 'after');
        }
        if (params.has('age')) {
          const age = Math.round(parseFinite(params.get('age'), NaN));
          if (Number.isFinite(age) && age >= 0 && age <= 120) setVal('input-age', String(age));
        }
      } else if (tab === 'rmd') {
        if (params.has('age')) {
          const age = Math.round(parseFinite(params.get('age'), NaN));
          if (Number.isFinite(age) && age >= 50 && age <= 120) {
            setVal('rmd-age', String(age));
            setVal('rmd-birth-year', String(activeTaxYear - age));
          }
        }
      }

      if ((hasSearchParams || hashHasPairs) && window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(null, '', window.location.pathname);
      }
    }
  }

  function setVal(id, raw) {
    if (raw === null || raw === undefined || raw === '') return;
    const el = document.getElementById(id);
    if (el) el.value = raw;
  }

  function setInputAndSlider(inputId, sliderId, raw) {
    if (raw === null || raw === undefined || raw === '') return;
    const input = document.getElementById(inputId);
    const slider = document.getElementById(sliderId);
    if (input) input.value = raw;
    const num = parseFinite(raw, NaN);
    if (slider && Number.isFinite(num)) {
      slider.value = Math.min(parseFloat(slider.max), Math.max(parseFloat(slider.min), num));
    }
  }

  function setRadioGroup(name, value) {
    if (!value) return;
    const radios = document.querySelectorAll(`input[name="${name}"]`);
    radios.forEach(r => {
      const checked = r.value === value;
      r.checked = checked;
      const tile = r.closest('.radio-tile, .seg-pill');
      if (tile) tile.classList.toggle('active', checked);
    });
  }

  // -----------------------------------------------------------------
  // DATE-BASED RBD HELPER
  // -----------------------------------------------------------------
  function updateRbdDateHelper() {
    const birthVal = getElValue('input-owner-birth-date', '');
    const deathVal = getElValue('input-owner-death-date', '');
    const noteEl = document.getElementById('rbd-date-classification-note');
    if (!noteEl) return;

    if (!birthVal || !deathVal) {
      noteEl.hidden = true;
      noteEl.textContent = '';
      return;
    }

    const rbd = determineOwnerRbdStatus({ ownerBirthDate: birthVal, ownerDeathDate: deathVal });
    noteEl.hidden = false;
    if (!rbd.valid) {
      noteEl.textContent = rbd.message;
      return;
    }

    noteEl.textContent = rbd.explanation;
    setRadioGroup('rbd_status', rbd.diedAfterRBD ? 'after' : 'before');
    syncYearOfDeathNote();
    setVal('input-death-year', String(rbd.ownerDeathYear));
    const dy = document.getElementById('input-death-year');
    if (dy) dy.dispatchEvent(new Event('input', { bubbles: true }));
    lastEditedLabel = 'Owner birth & death dates (RBD classifier)';
    renderInherited(true);
  }

  // -----------------------------------------------------------------
  // SUITE TAB SWITCHING
  // -----------------------------------------------------------------
  function switchSuite(suiteKey) {
    if (!['inherited', 'roth-vs-trad', 'rmd'].includes(suiteKey)) return;
    activeSuite = suiteKey;

    document.querySelectorAll('.suite-tab-btn').forEach(btn => {
      const isMatch = btn.dataset.suite === suiteKey;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
      btn.setAttribute('tabindex', isMatch ? '0' : '-1');
    });

    document.querySelectorAll('.suite-panel').forEach(panel => {
      const isMatch = panel.dataset.suitePanel === suiteKey;
      panel.hidden = !isMatch;
      panel.classList.toggle('active', isMatch);
    });

    if (suiteKey === 'inherited') renderInherited();
    else if (suiteKey === 'roth-vs-trad') renderRothVsTrad();
    else if (suiteKey === 'rmd') renderRmd();
  }

  // -----------------------------------------------------------------
  // CHART 1: INHERITED IRA (DUAL SERIES A/B, DIRECT LABELS, KEYBOARD)
  // -----------------------------------------------------------------
  function renderComparisonChartSvg(comp) {
    const rows = comp.rows;
    const altShort = comp.alternativeMeta.shortName;
    const maxVal = Math.max(...rows.map(r => Math.max(r.optWithdrawal, r.altWithdrawal)), 0);

    const width = 660;
    const height = 250;
    const padLeft = 56;
    const padRight = 18;
    const padTop = 30;
    const padBottom = 34;
    const chartW = width - padLeft - padRight;
    const chartH = height - padTop - padBottom;
    const groupW = chartW / 10;
    const barWidth = groupW * 0.34;
    const baselineY = height - padBottom;
    const y50 = baselineY - chartH * 0.5;
    const y100 = baselineY - chartH;

    let bars = '';
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const xGroup = padLeft + i * groupW + groupW * 0.14;
      const hOpt = maxVal > 0 ? Math.max(r.optWithdrawal > 0 ? 2 : 0, (r.optWithdrawal / maxVal) * chartH) : 0;
      const hAlt = maxVal > 0 ? Math.max(r.altWithdrawal > 0 ? 2 : 0, (r.altWithdrawal / maxVal) * chartH) : 0;
      const yOpt = baselineY - hOpt;
      const yAlt = baselineY - hAlt;

      const isPeakOpt = r.year === 1 || (maxVal > 0 && r.optWithdrawal === maxVal);
      const isPeakAlt = r.year === 10 || (maxVal > 0 && r.altWithdrawal === maxVal);

      const ariaText = `Year ${r.year} (${r.calendarYear}): Bracket smoothing withdrawal ${fmt(r.optWithdrawal)}, ending balance ${fmt(r.optEndBalance)}, tax ${fmt(r.optTax)}; ${altShort} withdrawal ${fmt(r.altWithdrawal)}, ending balance ${fmt(r.altEndBalance)}, tax ${fmt(r.altTax)}; tax difference ${fmtSigned(r.taxDiff)}`;

      bars += `
        <g class="chart-year-group" tabindex="0" role="button" aria-label="${escapeHtml(ariaText)}"
           data-year="${r.year}"
           data-cal-year="${r.calendarYear}"
           data-opt-w="${r.optWithdrawal}"
           data-alt-w="${r.altWithdrawal}"
           data-opt-end="${r.optEndBalance}"
           data-alt-end="${r.altEndBalance}"
           data-opt-tax="${r.optTax}"
           data-alt-tax="${r.altTax}"
           data-tax-diff="${r.taxDiff}"
           data-alt-label="${escapeHtml(altShort)}">
          <rect x="${xGroup}" y="${yOpt}" width="${barWidth}" height="${hOpt}" rx="2" fill="var(--series-a)" class="chart-bar"></rect>
          <rect x="${xGroup + barWidth + 3}" y="${yAlt}" width="${barWidth}" height="${hAlt}" rx="2" fill="var(--series-b)" class="chart-bar"></rect>
          ${maxVal > 0 && isPeakOpt ? `<text x="${xGroup + barWidth / 2}" y="${Math.max(12, yOpt - 5)}" font-size="9.5" font-weight="700" text-anchor="middle" class="chart-bar-label" fill="var(--series-a)">${fmtCompact(r.optWithdrawal)}</text>` : ''}
          ${maxVal > 0 && isPeakAlt ? `<text x="${xGroup + barWidth + 3 + barWidth / 2}" y="${Math.max(12, yAlt - 5)}" font-size="9.5" font-weight="700" text-anchor="middle" class="chart-bar-label" fill="var(--series-b)">${fmtCompact(r.altWithdrawal)}</text>` : ''}
          <text x="${xGroup + barWidth + 1.5}" y="${baselineY + 18}" font-size="11" font-weight="600" text-anchor="middle" class="chart-axis-label">Y${r.year}</text>
        </g>
      `;
    }

    const emptyNotice = maxVal === 0
      ? `<text x="${padLeft + chartW / 2}" y="${baselineY - chartH * 0.45}" font-size="12" text-anchor="middle" class="chart-axis-label">$0 balance — no withdrawals projected across Years 1–10</text>`
      : '';

    return `
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" width="100%" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="10-Year Withdrawal Comparison: Bracket smoothing vs. ${escapeHtml(altShort)}">
        <line class="chart-gridline" x1="${padLeft}" y1="${y100}" x2="${width - padRight}" y2="${y100}" stroke-dasharray="3 3" stroke-width="1"/>
        <text class="chart-value-label" x="${padLeft - 6}" y="${y100 + 4}" font-size="11" text-anchor="end">${maxVal > 0 ? fmtCompact(maxVal) : '$0'}</text>
        <line class="chart-gridline" x1="${padLeft}" y1="${y50}" x2="${width - padRight}" y2="${y50}" stroke-dasharray="3 3" stroke-width="1"/>
        <text class="chart-value-label" x="${padLeft - 6}" y="${y50 + 4}" font-size="11" text-anchor="end">${maxVal > 0 ? fmtCompact(maxVal * 0.5) : '$0'}</text>
        <line class="chart-axis-line" x1="${padLeft}" y1="${baselineY}" x2="${width - padRight}" y2="${baselineY}" stroke-width="1.5"/>
        ${emptyNotice}
        ${bars}
      </svg>
    `;
  }

  function attachInheritedChartEvents() {
    const groups = Array.from(document.querySelectorAll('#chart-container .chart-year-group'));
    const tooltipBox = document.getElementById('chart-interactive-tooltip');
    if (!groups.length || !tooltipBox) return;

    function showDetails(g) {
      const yr = g.getAttribute('data-year');
      const calYr = g.getAttribute('data-cal-year');
      const optW = parseFloat(g.getAttribute('data-opt-w'));
      const altW = parseFloat(g.getAttribute('data-alt-w'));
      const optEnd = parseFloat(g.getAttribute('data-opt-end'));
      const altEnd = parseFloat(g.getAttribute('data-alt-end'));
      const optTax = parseFloat(g.getAttribute('data-opt-tax'));
      const altTax = parseFloat(g.getAttribute('data-alt-tax'));
      const taxDiff = parseFloat(g.getAttribute('data-tax-diff'));
      const altLabel = g.getAttribute('data-alt-label') || 'Alternative';

      const badgeText = Math.abs(taxDiff) < 0.5
        ? 'Equal est. tax'
        : `Tax diff: ${fmtSigned(taxDiff)} (Smoothed − Alt.)`;

      tooltipBox.innerHTML = `
        <div class="cit-content">
          <div class="cit-header">
            <strong>Year ${escapeHtml(yr)} (${escapeHtml(calYr)})</strong>
            <span class="cit-badge">${escapeHtml(badgeText)}</span>
          </div>
          <div class="cit-metrics">
            <div class="cit-row">
              <span class="cit-dot green"></span>
              <span>Smoothed:</span>
              <strong class="tabular-nums">${fmt(optW)}</strong>
              <span class="cit-tax">(end ${fmt(optEnd)} · tax ${fmt(optTax)})</span>
            </div>
            <div class="cit-row">
              <span class="cit-dot slate"></span>
              <span>${escapeHtml(altLabel)}:</span>
              <strong class="tabular-nums">${fmt(altW)}</strong>
              <span class="cit-tax">(end ${fmt(altEnd)} · tax ${fmt(altTax)})</span>
            </div>
          </div>
        </div>
      `;

      document.querySelectorAll('#schedule-tbody tr').forEach(r => {
        r.classList.toggle('row-active', r.getAttribute('data-year') === yr);
      });
    }

    groups.forEach((g, idx) => {
      g.addEventListener('mouseenter', () => showDetails(g));
      g.addEventListener('click', () => showDetails(g));
      g.addEventListener('focus', () => showDetails(g));
      g.addEventListener('mouseleave', () => {
        document.querySelectorAll('#schedule-tbody tr').forEach(r => r.classList.remove('row-active'));
      });
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showDetails(g); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); groups[(idx + 1) % groups.length].focus(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); groups[(idx - 1 + groups.length) % groups.length].focus(); }
        else if (e.key === 'Home') { e.preventDefault(); groups[0].focus(); }
        else if (e.key === 'End') { e.preventDefault(); groups[groups.length - 1].focus(); }
      });
    });
  }

  function updateAssumptionsSummaryChips(params, stateRate, cfg) {
    const chipsEl = document.getElementById('advanced-summary-chips');
    if (chipsEl) {
      const stateLabel = params.stateRateKey === 'CUSTOM'
        ? `Custom ${fmtPct(stateRate * 100, 1)}`
        : (stateRate === 0 ? `${params.stateRateKey === 'NONE' ? '0% state' : params.stateRateKey + ' 0%'}` : `${fmtPct(stateRate * 100, 1)} state`);
      chipsEl.textContent = `${fmtPct(params.annualGrowthRate)} return · ${stateLabel} · ${fmtPct(params.incomeGrowthRate)} inc. growth`;
    }

    const stdDed = cfg.standardDeduction[params.filingStatus] ?? cfg.standardDeduction.married;
    const helpEl = document.getElementById('help-income');
    if (helpEl) {
      helpEl.textContent = params.incomeType === 'gross'
        ? `Subtracts the ${cfg.taxYear} ${FILING_STATUS_LABELS[params.filingStatus]} standard deduction (${fmt(stdDed)}) automatically.`
        : 'Using this figure directly as federal taxable income (standard deduction already subtracted).';
    }
  }

  function setExportsDisabled(disabled) {
    ['btn-print-report', 'btn-export-csv'].forEach(id => {
      const btn = document.getElementById(id);
      if (btn) btn.disabled = Boolean(disabled);
    });
  }

  // -----------------------------------------------------------------
  // RENDER 1: INHERITED IRA (SYNCHRONOUS FROM SINGLE FROZEN SNAPSHOT)
  // -----------------------------------------------------------------
  function renderInherited(force = false) {
    if (!document.getElementById('input-balance')) return;
    syncYearOfDeathNote();
    syncCustomStateVisibility();

    const raw = readRawInheritedParams();
    const validation = validateInheritedAssumptions(raw);
    const scopeInfo = SCOPE_MAP[raw.scopeKey] || SCOPE_MAP.nedb_traditional;
    const cfg = getTaxYearConfig(activeTaxYear);

    const dyError = validation.errors.find(e => e.field === 'ownerDeathYear');
    const dyWarn = document.getElementById('death-year-warning');
    if (dyWarn) {
      dyWarn.hidden = !dyError;
      if (dyError) dyWarn.textContent = dyError.message;
    }

    const unsupportedCard = document.getElementById('inherited-unsupported-card');
    const supportedWrap = document.getElementById('inherited-supported-results');

    if (!validation.supported) {
      if (unsupportedCard) {
        unsupportedCard.hidden = false;
        const isDateScope = validation.scope.code === 'unsupported_pre_secure_act' || validation.scope.code === 'future_death_date';
        setText(
          'unsupported-scope-title',
          isDateScope
            ? `Owner death year is outside the SECURE Act 10-year window (2020–${cfg.maxSupportedDeathYear})`
            : (scopeInfo.title || 'Scenario not supported by this 10-year optimizer')
        );
        setText('unsupported-scope-reason', validation.scope.reason || scopeInfo.reason || 'This scenario follows different IRS distribution rules.');
        setText(
          'unsupported-scope-authority',
          isDateScope
            ? 'Authority: Pre-SECURE Act IRC § 401(a)(9)(B)(iii) (2019 & earlier deaths) or tax years beyond selected IRS rule set.'
            : (scopeInfo.authority || 'See our dated rule matrix in Methodology.')
        );
      }
      if (supportedWrap) supportedWrap.hidden = true;
      setExportsDisabled(true);
      setText('mobile-summary-text', 'Outside supported scope — see notice below');
      lastInheritedKey = null;
      lastInheritedResult = null;
      lastComparison = null;
      return;
    }

    if (unsupportedCard) unsupportedCard.hidden = true;
    if (supportedWrap) supportedWrap.hidden = false;

    const valBanner = document.getElementById('inherited-validation-banner');
    if (validation.errors.length > 0) {
      if (valBanner) {
        valBanner.hidden = false;
        valBanner.textContent = `Check assumptions: ${validation.errors.map(e => e.message).join(' ')}`;
      }
      setExportsDisabled(true);
      setText('mobile-summary-text', 'Fix highlighted input error to update figures');
      lastInheritedKey = null;
      lastInheritedResult = null;
      lastComparison = null;
      return;
    }

    if (valBanner) { valBanner.hidden = true; valBanner.textContent = ''; }
    setExportsDisabled(false);

    const memoKey = JSON.stringify([
      raw.taxYear, raw.balance, raw.baseIncome, raw.incomeType, raw.filingStatus,
      raw.diedAfterRBD, raw.ownerDeathYear, raw.annualGrowthRate, raw.stateRateKey,
      raw.customStateRate, raw.beneficiaryAge, raw.incomeGrowthRate,
      raw.discountRate, raw.reinvestTaxDragRate, selectedAlternativeKey, showTimeAdjusted
    ]);
    if (!force && memoKey === lastInheritedKey) return;
    lastInheritedKey = memoKey;

    const res = runInheritedSimulation({
      taxYear: activeTaxYear,
      balance: Number(raw.balance),
      baseIncome: Number(raw.baseIncome),
      incomeType: raw.incomeType,
      filingStatus: raw.filingStatus,
      diedAfterRBD: raw.diedAfterRBD,
      ownerDeathYear: raw.ownerDeathYear,
      annualGrowthRate: Number(raw.annualGrowthRate),
      stateRateKey: raw.stateRateKey,
      customStateRate: raw.stateRateKey === 'CUSTOM' ? Number(raw.customStateRate) : 0,
      beneficiaryAge: Number(raw.beneficiaryAge),
      incomeGrowthRate: Number(raw.incomeGrowthRate),
      discountRate: Number(raw.discountRate),
      reinvestTaxDragRate: Number(raw.reinvestTaxDragRate)
    });

    const comp = buildScenarioComparison(res, selectedAlternativeKey);
    lastInheritedResult = res;
    lastComparison = comp;

    const a = comp.sharedAssumptions;
    const t = comp.totals;
    const altMeta = comp.alternativeMeta;

    updateAssumptionsSummaryChips(a, res.stateRate, cfg);

    document.querySelectorAll('.btn-preset[data-balance]').forEach(btn => {
      const b = parseFloat(btn.dataset.balance);
      const inc = btn.dataset.income ? parseFloat(btn.dataset.income) : null;
      btn.classList.toggle('active', b === a.balance && (inc === null || inc === a.baseIncome));
    });

    document.querySelectorAll('.btn-alt-choice').forEach(btn => {
      const isActive = Number(btn.dataset.alt) === selectedAlternativeKey;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });

    // Balanced 2×2 Tradeoff Scorecard (ALL written synchronously from frozen `comp`)
    setText('hero-plan-badge', `Tax Year ${comp.taxYear} · Frozen-Bracket Illustration · Not Advice`);
    setText('hero-total-tax', `${fmt(t.optTotalTax)} (${fmtPct(t.optEffectiveRate)})`);
    setText('hero-total-tax-sub', `Alt: ${fmt(t.altTotalTax)} (${fmtPct(t.altEffectiveRate)}) · Diff: ${fmtSigned(t.taxDiff)}`);
    setText('hero-net-total', fmt(t.optNetAfterTax));
    setText('hero-net-sub', `Alt: ${fmt(t.altNetAfterTax)} · Diff: ${fmtSigned(t.netAfterTaxDiff)} (uninvested)`);
    setText('hero-y1-withdrawal', fmt(comp.rows[0].optWithdrawal));
    setText('hero-y1-tax', `Alt: ${fmt(comp.rows[0].altWithdrawal)} · Est. tax: ${fmt(comp.rows[0].optTax)} vs. ${fmt(comp.rows[0].altTax)}`);
    setText('hero-y10-withdrawal', fmt(comp.rows[9].optWithdrawal));
    setText('hero-y10-tax', `Alt: ${fmt(comp.rows[9].altWithdrawal)} · Est. tax: ${fmt(t.optYear10Tax)} vs. ${fmt(t.altYear10Tax)}`);

    setText('mobile-summary-text', `Tax: ${fmt(t.optTotalTax)} vs ${fmt(t.altTotalTax)} · Net: ${fmt(t.optNetAfterTax)} vs ${fmt(t.altNetAfterTax)}`);

    // Optional Time-Adjusted & Reinvestment Comparison Strip
    const taStrip = document.getElementById('time-adjusted-strip');
    if (taStrip) {
      taStrip.hidden = !showTimeAdjusted;
      if (showTimeAdjusted) {
        setText('ta-pv-net', `${fmt(t.optPresentValueNet)} vs. ${fmt(t.altPresentValueNet)} (${fmtSigned(t.presentValueDiff)})`);
        setText('ta-reinvest-net', `${fmt(t.optReinvestedTerminal)} vs. ${fmt(t.altReinvestedTerminal)} (${fmtSigned(t.reinvestedTerminalDiff)})`);
        setText(
          'ta-assumptions-note',
          `Optional assumption: PV discounts annual net payouts at ${fmtPct(a.discountRate)}; reinvestment compounds early net payouts to Year 10 at ${fmtPct(t.afterTaxReinvestRatePct, 2)} after-tax (${fmtPct(a.annualGrowthRate)} return with ${fmtPct(a.reinvestTaxDragRate, 0)} tax drag). Illustrative only — not guaranteed.`
        );
      }
    }

    // Neutral Tradeoff Narrative (never equates lower tax with automatically higher wealth)
    if (a.balance === 0) {
      setText(
        'savings-basis',
        `With a $0 starting balance, both Tax-bracket smoothing and ${altMeta.shortName} project $0 withdrawals, $0 estimated taxes, and $0 ending balances through December 31, ${a.finalDeadlineYear}.`
      );
    } else {
      const taxClause = Math.abs(t.taxDiff) < 1
        ? `virtually identical cumulative tax (${fmt(t.optTotalTax)})`
        : `${fmt(Math.abs(t.taxDiff))} ${t.taxDiff < 0 ? 'lower' : 'higher'} cumulative estimated tax (${fmt(t.optTotalTax)} vs. ${fmt(t.altTotalTax)})`;
      const netClause = Math.abs(t.netAfterTaxDiff) < 1
        ? `equal nominal net payouts (${fmt(t.optNetAfterTax)})`
        : `${fmt(Math.abs(t.netAfterTaxDiff))} ${t.netAfterTaxDiff > 0 ? 'higher' : 'lower'} nominal uninvested net payouts (${fmt(t.optNetAfterTax)} vs. ${fmt(t.altNetAfterTax)})`;
      setHTML(
        'savings-basis',
        `<strong>Tradeoff summary (${comp.taxYear} rules, unindexed):</strong> Compared to <strong>${escapeHtml(altMeta.shortName)}</strong>, Tax-bracket smoothing models ${taxClause} and ${netClause}. Lower total tax does not automatically mean higher nominal wealth when positive growth compounds longer inside the deferred account — enable the optional reinvestment view above to compare time-adjusted outcomes.`
      );
    }

    // Side-by-Side 2-Strategy Summary Cards
    setText('opt-total-withdrawn', fmt(t.optTotalWithdrawn));
    setText('opt-total-tax', `${fmt(t.optTotalTax)} (${fmtPct(t.optEffectiveRate)})`);
    setText('opt-year10-tax', fmt(t.optYear10Tax));
    setText('opt-net', fmt(t.optNetAfterTax));

    setText('alt-card-title', altMeta.name);
    setText('alt-card-desc', altMeta.ruleSummary);
    setText('alt-total-withdrawn', fmt(t.altTotalWithdrawn));
    setText('alt-total-tax', `${fmt(t.altTotalTax)} (${fmtPct(t.altEffectiveRate)})`);
    setText('alt-year10-tax', fmt(t.altYear10Tax));
    setText('alt-net', fmt(t.altNetAfterTax));

    setText(
      'comparison-note',
      a.annualGrowthRate === 0
        ? `At 0% expected return, both strategies distribute the exact same ${fmt(a.balance)} gross dollars and differ only in tax timing.`
        : `Both strategies share identical ${fmt(a.balance)} starting balance, ${fmtPct(a.annualGrowthRate)} return, ${comp.taxYear} brackets, income, and state rate. Timing shifts tax-deferred compounding, so gross payouts differ (${fmt(t.optTotalWithdrawn)} vs. ${fmt(t.altTotalWithdrawn)}).`
    );

    // Chart
    setText('chart-comparison-title', `Annual withdrawals: Bracket smoothing vs. ${altMeta.shortName}`);
    setText('chart-legend-alt', altMeta.shortName);
    const chartContainer = document.getElementById('chart-container');
    if (chartContainer) {
      chartContainer.innerHTML = renderComparisonChartSvg(comp);
      attachInheritedChartEvents();
    }

    // Accessible 8-column Table
    setText('schedule-active-label', `Annual comparison — Bracket smoothing vs. ${altMeta.shortName}`);
    setText(
      'schedule-table-caption',
      `Tax Year ${comp.taxYear} (${cfg.bracketsSource}, frozen) comparison of Tax-bracket smoothing vs. ${altMeta.name} for a ${fmt(a.balance)} inherited Traditional IRA at ${fmtPct(a.annualGrowthRate)} return (${a.firstDistributionYear}–${a.finalDeadlineYear}). Both deplete to $0 in Year 10.`
    );

    const tbody = document.getElementById('schedule-tbody');
    if (tbody) {
      tbody.innerHTML = comp.rows.map(r => `
        <tr data-year="${r.year}">
          <th scope="row"><strong>Yr ${r.year} (${r.calendarYear})</strong> <span class="sub-age">Age ${r.age}</span>${r.minRMD > 0 && r.year < 10 ? `<span class="rmd-tag" title="Mandatory IRS Table I minimum: ${fmt(r.minRMD)} (divisor ${r.rmdDivisor})">RMD</span>` : ''}</th>
          <td class="col-optimized tabular-nums">${fmt(r.optWithdrawal)}</td>
          <td class="tabular-nums">${fmt(r.altWithdrawal)}</td>
          <td class="tabular-nums">${fmt(r.optEndBalance)}</td>
          <td class="tabular-nums">${fmt(r.altEndBalance)}</td>
          <td class="tabular-nums">${fmt(r.optTax)}</td>
          <td class="tabular-nums">${fmt(r.altTax)}</td>
          <td class="tabular-nums ${r.taxDiff < -0.5 ? 'diff-lower' : (r.taxDiff > 0.5 ? 'diff-higher' : '')}">${fmtSigned(r.taxDiff)}</td>
        </tr>
      `).join('');
    }

    const tfoot = document.getElementById('schedule-tfoot');
    if (tfoot) {
      tfoot.innerHTML = `
        <tr>
          <th scope="row">10-year totals</th>
          <td class="tabular-nums">${fmt(t.optTotalWithdrawn)}</td>
          <td class="tabular-nums">${fmt(t.altTotalWithdrawn)}</td>
          <td class="tabular-nums">${fmt(t.finalYearOptBalance)}</td>
          <td class="tabular-nums">${fmt(t.finalYearAltBalance)}</td>
          <td class="tabular-nums">${fmt(t.optTotalTax)}</td>
          <td class="tabular-nums">${fmt(t.altTotalTax)}</td>
          <td class="tabular-nums ${t.taxDiff < -0.5 ? 'diff-lower' : (t.taxDiff > 0.5 ? 'diff-higher' : '')}">${fmtSigned(t.taxDiff)}</td>
        </tr>
        <tr class="tfoot-net-row">
          <th scope="row">Net after-tax (nominal)</th>
          <td colspan="2" class="tabular-nums">Diff: ${fmtSigned(t.netAfterTaxDiff)}</td>
          <td colspan="2" class="tabular-nums">Year 10 tax: ${fmt(t.optYear10Tax)} vs. ${fmt(t.altYear10Tax)}</td>
          <td class="tabular-nums">${fmt(t.optNetAfterTax)}</td>
          <td class="tabular-nums">${fmt(t.altNetAfterTax)}</td>
          <td class="tabular-nums">${fmtSigned(t.netAfterTaxDiff)}</td>
        </tr>
      `;
    }

    const cardsContainer = document.getElementById('schedule-cards-container');
    if (cardsContainer) {
      cardsContainer.innerHTML = comp.rows.map(r => `
        <div class="mobile-year-card${r.year === 10 ? ' year-10-card' : ''}" data-year="${r.year}">
          <div class="myc-header">
            <div class="myc-title">
              <span class="myc-badge">Yr ${r.year} (${r.calendarYear})</span>
              <span class="myc-age">Age ${r.age}</span>
            </div>
            ${r.year === 10 ? '<span class="myc-tag-bomb">Final year</span>' : (r.minRMD > 0 ? `<span class="myc-tag-rmd">Min RMD ${fmt(r.minRMD)}</span>` : '')}
          </div>
          <div class="myc-grid">
            <div class="myc-stat"><span class="myc-stat-label">Smoothed w/d</span><span class="myc-stat-value text-emerald tabular-nums">${fmt(r.optWithdrawal)}</span></div>
            <div class="myc-stat"><span class="myc-stat-label">${escapeHtml(altMeta.shortName)} w/d</span><span class="myc-stat-value tabular-nums">${fmt(r.altWithdrawal)}</span></div>
            <div class="myc-stat"><span class="myc-stat-label">Smoothed end bal.</span><span class="myc-stat-value tabular-nums">${fmt(r.optEndBalance)}</span></div>
            <div class="myc-stat"><span class="myc-stat-label">Alt. end bal.</span><span class="myc-stat-value tabular-nums">${fmt(r.altEndBalance)}</span></div>
            <div class="myc-stat"><span class="myc-stat-label">Tax (Smoothed / Alt.)</span><span class="myc-stat-value tabular-nums">${fmt(r.optTax)} / ${fmt(r.altTax)}</span></div>
            <div class="myc-stat"><span class="myc-stat-label">Tax diff (Smoothed − Alt.)</span><span class="myc-stat-value tabular-nums">${fmtSigned(r.taxDiff)}</span></div>
          </div>
        </div>
      `).join('');
    }

    renderProvenancePanel(res, comp);
  }

  function renderProvenancePanel(res, comp) {
    const el = document.getElementById('decade-takeaway');
    if (!el) return;
    const a = comp.sharedAssumptions;
    const cfg = comp.taxYearConfig;
    const modified = describeModifiedInputs(res.params, DEFAULT_INHERITED_PARAMS);
    const statePct = fmtPct(res.stateRate * 100, res.stateRate === 0 ? 0 : 1);

    const modifiedHtml = modified.length > 0
      ? `<ul class="modified-list">${modified.map(m => `<li><strong>${escapeHtml(m.label)}:</strong> ${escapeHtml(m.currentDisplay)} <span class="mod-default">(default ${escapeHtml(m.defaultDisplay)})</span></li>`).join('')}</ul>`
      : '<p class="modified-none">Using calculator default example assumptions. Adjust any field to compare your own figures locally.</p>';

    el.innerHTML = `
      <div class="provenance-grid">
        <div class="provenance-block" id="modified-inputs-box">
          <h4>Active &amp; modified inputs (Tax Year ${comp.taxYear})</h4>
          ${lastEditedLabel ? `<p class="last-edited-note">Most recently updated: <strong>${escapeHtml(lastEditedLabel)}</strong></p>` : ''}
          ${modifiedHtml}
          <p class="provenance-shared">Projection uses <strong>frozen ${comp.taxYear} federal brackets</strong> (${escapeHtml(cfg.bracketsSource)}, released ${escapeHtml(cfg.bracketsReleaseDate)}) — no future inflation indexing. Shared assumptions: ${fmt(a.balance)} balance, ${fmtPct(a.annualGrowthRate)} return, ${escapeHtml(FILING_STATUS_LABELS[a.filingStatus])}, ${a.incomeType === 'gross' ? `${fmt(a.stdDeduction)} std. deduction` : 'taxable base'}, flat ${statePct} state tax.</p>
        </div>

        <div class="provenance-block">
          <h4>Where these estimates come from</h4>
          <ul class="provenance-list">
            <li><strong>Balance &amp; RMD floor:</strong> Applies annual return to prior Dec 31 balance. If death occurred on/after RBD (April 1 following cohort RMD age 70½/72/73/75), Years 1–9 enforce IRS Pub 590-B Table I minimums (excluding any unpaid year-of-death RMD due separately). Both schedules reach <strong>$0</strong> by <strong>Dec 31, ${a.finalDeadlineYear}</strong>.</li>
            <li><strong>Incremental tax math:</strong> Computes <code>Tax(base + withdrawal) − Tax(base)</code> using ${comp.taxYear} federal brackets plus flat ${statePct} state tax.</li>
            <li><strong>Nominal vs. time-adjusted:</strong> Primary cards show nominal uninvested payouts; optional PV and after-tax reinvestment comparisons live under Investment &amp; time-value assumptions.</li>
          </ul>
        </div>

        <div class="provenance-block">
          <h4>Official tax-rule sources &amp; disclaimer</h4>
          <ul class="provenance-list">
            <li><a href="https://www.irs.gov/filing/federal-income-tax-rates-and-brackets" target="_blank" rel="noopener noreferrer">${escapeHtml(cfg.bracketsSource)}</a> (released ${escapeHtml(cfg.bracketsReleaseDate)})</li>
            <li><a href="https://www.irs.gov/retirement-plans/plan-participant-employee/retirement-topics-ira-contribution-limits" target="_blank" rel="noopener noreferrer">${escapeHtml(cfg.limitsSource)}</a> (released ${escapeHtml(cfg.limitsReleaseDate)})</li>
            <li><a href="https://www.irs.gov/publications/p590b" target="_blank" rel="noopener noreferrer">IRS Publication 590-B, Tables I–III</a> &amp; T.D. 10001 (July 19, 2024; IRC § 401(a)(9)(C) &amp; (H))</li>
            <li>IRS Notices 2022-53, 2023-54 &amp; 2024-35 (2021–2024 RMD relief) · State exemptions: IL (35 ILCS 5/203(a)(2)(F)), PA (61 Pa. Code § 101.6 PIT), MS (Miss. Code Ann. § 27-7-15(4)(i))</li>
          </ul>
          <p class="advice-boundary"><strong>Calculation, not financial advice:</strong> Illustrative mathematical projection — not tax, legal, or investment advice, and future results are not guaranteed. Have complex cases reviewed by a licensed CPA or CFP.</p>
        </div>

        <div class="provenance-block">
          <h4>Situations not supported &amp; limitations</h4>
          <ul class="provenance-list">
            <li>Surviving spouses, EDBs (minor children, disabled, chronically ill, ≤10 yrs younger), inherited Roth IRAs, estates, charities, non-qualifying trusts, pre-2020 deaths, and unpaid year-of-death RMD sizing.</li>
            <li>Unmodeled factors: decedent ghost-life Table I override, post-${comp.taxYear} bracket indexing, progressive state brackets, 3.8% NIIT, Medicare IRMAA, AMT, Form 8606 basis, and state inheritance/estate taxes.</li>
          </ul>
          <p class="provenance-links"><a href="/methodology.html">Full methodology &amp; dated rule matrix &rarr;</a> · <a href="/privacy.html">Local-only privacy guarantee &rarr;</a></p>
        </div>
      </div>
    `;
  }

  function downloadComparisonCsv() {
    if (!lastInheritedResult) return;
    const csv = buildComparisonCsv(lastInheritedResult, selectedAlternativeKey, { includeTimeAdjusted: showTimeAdjusted });
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `inherited-ira-comparison-${lastInheritedResult.taxYear}.csv`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    const btn = document.getElementById('btn-export-csv');
    if (btn) {
      const originalHTML = btn.innerHTML;
      btn.textContent = 'CSV downloaded';
      btn.classList.add('btn-success');
      setTimeout(() => {
        btn.innerHTML = originalHTML;
        btn.classList.remove('btn-success');
      }, 2200);
    }
  }

  // -----------------------------------------------------------------
  // RENDER 2: ROTH VS. TRADITIONAL (GUARDRAILS, ELIGIBILITY & TOOLTIP)
  // -----------------------------------------------------------------
  function renderRvtChartSvg(schedule) {
    const width = 660;
    const height = 240;
    const padLeft = 56;
    const padRight = 22;
    const padTop = 26;
    const padBottom = 34;
    const chartW = width - padLeft - padRight;
    const chartH = height - padTop - padBottom;

    const maxVal = Math.max(...schedule.map(d => Math.max(d.rothAfterTax, d.tradAfterTaxWithSideFund)), 1000);
    const xOf = (i) => padLeft + (schedule.length === 1 ? chartW / 2 : (i / (schedule.length - 1)) * chartW);
    const yOf = (val) => height - padBottom - (val / maxVal) * chartH;

    const rothPts = schedule.map((d, i) => `${xOf(i).toFixed(1)},${yOf(d.rothAfterTax).toFixed(1)}`).join(' ');
    const tradPts = schedule.map((d, i) => `${xOf(i).toFixed(1)},${yOf(d.tradAfterTaxWithSideFund).toFixed(1)}`).join(' ');

    const step = Math.max(1, Math.ceil(schedule.length / 6));
    const milestoneIdx = schedule.map((_, i) => i).filter(i => i === 0 || i === schedule.length - 1 || (schedule[i].age % 5 === 0 && i % step === 0) || i % step === 0);
    const uniqueIdx = [...new Set(milestoneIdx)];

    const markers = uniqueIdx.map(i => {
      const d = schedule[i];
      const cx = xOf(i).toFixed(1);
      const yr = yOf(d.rothAfterTax).toFixed(1);
      const yt = yOf(d.tradAfterTaxWithSideFund).toFixed(1);
      const aria = `Age ${d.age} (Year ${d.year}): Roth ${fmt(d.rothAfterTax)}, Traditional + side fund ${fmt(d.tradAfterTaxWithSideFund)}`;
      return `
        <g class="rvt-point-group" tabindex="0" role="button" aria-label="${escapeHtml(aria)}"
           data-age="${d.age}" data-yr="${d.year}" data-roth="${d.rothAfterTax}" data-trad="${d.tradAfterTaxWithSideFund}">
          <circle cx="${cx}" cy="${yr}" r="4.5" fill="var(--series-a)" stroke="var(--surface)" stroke-width="1.5"/>
          <circle cx="${cx}" cy="${yt}" r="4.5" fill="var(--series-b)" stroke="var(--surface)" stroke-width="1.5"/>
          <text x="${cx}" y="${height - padBottom + 18}" font-size="11" font-weight="600" text-anchor="middle" class="chart-axis-label">Age ${d.age}</text>
        </g>
      `;
    }).join('');

    const last = schedule[schedule.length - 1];
    const endLabel = `
      <text x="${Math.min(width - 4, xOf(schedule.length - 1))}" y="${Math.max(12, yOf(last.rothAfterTax) - 8)}" font-size="9.5" font-weight="700" text-anchor="end" fill="var(--series-a)">${fmtCompact(last.rothAfterTax)}</text>
    `;

    return `
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" width="100%" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Roth vs Traditional IRA After-Tax Growth Chart">
        <line class="chart-gridline" x1="${padLeft}" y1="${yOf(maxVal)}" x2="${width - padRight}" y2="${yOf(maxVal)}" stroke-dasharray="3 3" stroke-width="1"/>
        <text class="chart-value-label" x="${padLeft - 6}" y="${yOf(maxVal) + 4}" font-size="11" text-anchor="end">${fmtCompact(maxVal)}</text>
        <line class="chart-gridline" x1="${padLeft}" y1="${yOf(maxVal * 0.5)}" x2="${width - padRight}" y2="${yOf(maxVal * 0.5)}" stroke-dasharray="3 3" stroke-width="1"/>
        <text class="chart-value-label" x="${padLeft - 6}" y="${yOf(maxVal * 0.5) + 4}" font-size="11" text-anchor="end">${fmtCompact(maxVal * 0.5)}</text>
        <line class="chart-axis-line" x1="${padLeft}" y1="${height - padBottom}" x2="${width - padRight}" y2="${height - padBottom}" stroke-width="1.5"/>
        <polyline fill="none" stroke="var(--series-a)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${rothPts}"/>
        <polyline fill="none" stroke="var(--series-b)" stroke-width="2.5" stroke-dasharray="6 4" stroke-linejoin="round" stroke-linecap="round" points="${tradPts}"/>
        ${endLabel}
        ${markers}
      </svg>
    `;
  }

  function attachRvtChartEvents() {
    const groups = Array.from(document.querySelectorAll('#rvt-chart-container .rvt-point-group'));
    const tip = document.getElementById('rvt-chart-tooltip');
    if (!groups.length || !tip) return;
    const show = (g) => {
      const age = g.getAttribute('data-age');
      const yr = g.getAttribute('data-yr');
      const roth = parseFloat(g.getAttribute('data-roth'));
      const trad = parseFloat(g.getAttribute('data-trad'));
      tip.textContent = `Age ${age} (Yr ${yr}): Roth ${fmt(roth)} · Traditional + side fund ${fmt(trad)} · Diff (Roth − Trad.): ${fmtSigned(roth - trad)}`;
    };
    groups.forEach((g, idx) => {
      g.addEventListener('mouseenter', () => show(g));
      g.addEventListener('click', () => show(g));
      g.addEventListener('focus', () => show(g));
      g.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); groups[(idx + 1) % groups.length].focus(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); groups[(idx - 1 + groups.length) % groups.length].focus(); }
      });
    });
  }

  function renderRothVsTrad(force = false) {
    if (!document.getElementById('rvt-balance')) return;
    const raw = readRawRvtParams();
    const validation = validateRothVsTradAssumptions(raw);
    const cfg = getTaxYearConfig(activeTaxYear);

    const maxBtn = document.getElementById('btn-rvt-use-max');
    if (maxBtn) {
      const ageNum = parseFinite(raw.currentAge, 35);
      const limit = getIraLimit(ageNum, activeTaxYear);
      maxBtn.textContent = `Use ${activeTaxYear} max (${fmt(limit)}${ageNum >= 50 ? ' w/ catch-up' : ''})`;
      maxBtn.dataset.maxLimit = String(limit);
    }

    const unsupported = document.getElementById('rvt-unsupported-card');
    const supported = document.getElementById('rvt-supported-results');

    if (!validation.valid) {
      if (unsupported) {
        unsupported.hidden = false;
        setText('rvt-unsupported-title', 'Comparison paused — check contribution or horizon');
        setText('rvt-unsupported-reason', validation.errors.map(e => e.message).join(' '));
      }
      if (supported) supported.hidden = true;
      lastRvtKey = null;
      return;
    }

    if (unsupported) unsupported.hidden = true;
    if (supported) supported.hidden = false;

    const warnBanner = document.getElementById('rvt-warning-banner');
    if (warnBanner) {
      if (validation.warnings.length > 0) {
        warnBanner.hidden = false;
        warnBanner.textContent = validation.warnings.map(w => w.message).join(' ');
      } else {
        warnBanner.hidden = true;
        warnBanner.textContent = '';
      }
    }

    const memoKey = JSON.stringify(raw);
    if (!force && memoKey === lastRvtKey) return;
    lastRvtKey = memoKey;

    const res = runRothVsTradSimulation({
      taxYear: activeTaxYear,
      currentBalance: Number(raw.currentBalance),
      annualContribution: Number(raw.annualContribution),
      currentAge: Number(raw.currentAge),
      retirementAge: Number(raw.retirementAge),
      annualReturn: Number(raw.annualReturn),
      currentTaxRate: Number(raw.currentTaxRate),
      retirementTaxRate: Number(raw.retirementTaxRate),
      stateTaxRate: Number(raw.stateTaxRate)
    });

    const badgeText = res.winner === 'roth'
      ? `Higher projected balance: Roth IRA (${res.taxYear} rules)`
      : res.winner === 'traditional'
        ? `Higher projected balance: Traditional + side fund (${res.taxYear} rules)`
        : `Essentially tied (${res.taxYear} rules)`;
    setText('rvt-winner-badge', badgeText);
    setText('rvt-advantage', res.winner === 'tie' ? '$0' : fmt(res.advantageAbs));
    setText('rvt-roth-final', fmt(res.rothFinal));
    setText('rvt-trad-final', fmt(res.tradFinal));
    setText('rvt-trad-account-only', fmt(res.tradAccountOnlyFinal));
    setText('rvt-trad-side-fund', fmt(res.tradSideFundFinal));
    setText('rvt-years-label', `At age ${res.params.retirementAge} (${res.years} yrs)`);
    setText(
      'rvt-cashflow-note',
      `Equal out-of-pocket cash flow: ${fmt(res.equalOutOfPocketAnnualCost)}/yr after-tax into Roth vs. ${fmt(res.equalOutOfPocketAnnualCost)}/yr pre-tax into Traditional + ${fmt(res.annualTaxSavingsReinvested)}/yr upfront tax savings invested in a taxable side fund (15% LTCG drag).`
    );

    const exNote = document.getElementById('rvt-existing-balance-note');
    if (exNote) {
      exNote.hidden = !res.existingBalanceTaxNote;
      exNote.textContent = res.existingBalanceTaxNote;
    }

    const winnerDesc = res.winner === 'roth'
      ? (res.retCombinedPct > res.nowCombinedPct
        ? `Modeled retirement rate (${fmtPct(res.retCombinedPct)}) exceeds current rate (${fmtPct(res.nowCombinedPct)}).`
        : `Even with a lower retirement rate (${fmtPct(res.retCombinedPct)} vs. ${fmtPct(res.nowCombinedPct)}), taxable capital-gains drag on the side fund narrows Traditional's edge.`)
      : res.winner === 'traditional'
        ? `Current combined rate (${fmtPct(res.nowCombinedPct)}) exceeds modeled retirement rate (${fmtPct(res.retCombinedPct)}), so upfront tax savings + side fund project higher after-tax wealth.`
        : 'With identical modeled rates, both accounts produce nearly equal after-tax proceeds.';
    setText('rvt-winner-desc', `${winnerDesc} Source: ${cfg.limitsSource}. Illustrative — not guaranteed.`);

    const chartEl = document.getElementById('rvt-chart-container');
    if (chartEl) {
      chartEl.innerHTML = renderRvtChartSvg(res.schedule);
      attachRvtChartEvents();
    }

    const tbody = document.getElementById('rvt-schedule-tbody');
    if (tbody) {
      const rows = res.schedule.length > 15
        ? res.schedule.filter((r, i) => i === 0 || i === res.schedule.length - 1 || r.age % 5 === 0)
        : res.schedule;
      tbody.innerHTML = rows.map(r => `
        <tr>
          <th scope="row"><strong>Age ${r.age}</strong> <span class="sub-age">(Yr ${r.year})</span></th>
          <td class="tabular-nums">${fmt(r.contribution)}</td>
          <td class="tabular-nums">${fmt(r.grossBalance)}</td>
          <td class="col-optimized tabular-nums">${fmt(r.rothAfterTax)}</td>
          <td class="tabular-nums">${fmt(r.tradAfterTaxWithSideFund)}</td>
        </tr>
      `).join('');
    }
  }

  // -----------------------------------------------------------------
  // RENDER 3: OWNER RMD CALCULATOR (COHORT DEADLINES, GUARDRAILS & TOOLTIP)
  // -----------------------------------------------------------------
  function renderRmdChartSvg(schedule) {
    const width = 660;
    const height = 236;
    const padLeft = 56;
    const padRight = 18;
    const padTop = 28;
    const padBottom = 34;
    const chartW = width - padLeft - padRight;
    const chartH = height - padTop - padBottom;
    const groupW = chartW / schedule.length;
    const barW = groupW * 0.58;
    const maxVal = Math.max(...schedule.map(d => d.rmd), 0);

    const bars = schedule.map((d, i) => {
      const x = padLeft + i * groupW + (groupW - barW) / 2;
      const h = maxVal > 0 ? Math.max(d.rmd > 0 ? 2 : 0, (d.rmd / maxVal) * chartH) : 0;
      const y = height - padBottom - h;
      const aria = `Age ${d.age} (${d.calendarYear}): RMD ${fmt(d.rmd)}, divisor ${d.divisor.toFixed(1)}, est. tax ${fmt(d.tax)}`;
      return `
        <g class="rmd-bar-group" tabindex="0" role="button" aria-label="${escapeHtml(aria)}"
           data-age="${d.age}" data-cal="${d.calendarYear}" data-rmd="${d.rmd}" data-div="${d.divisor}" data-tax="${d.tax}" data-net="${d.net}">
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="var(--series-b)"/>
          ${maxVal > 0 ? `<text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(12, y - 5).toFixed(1)}" font-size="9.5" text-anchor="middle" class="chart-bar-label">${fmtCompact(d.rmd)}</text>` : ''}
          <text x="${(x + barW / 2).toFixed(1)}" y="${height - padBottom + 18}" font-size="11" font-weight="600" text-anchor="middle" class="chart-axis-label">${d.age}</text>
        </g>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" width="100%" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="10-Year Required Minimum Distribution Chart">
        <line class="chart-gridline" x1="${padLeft}" y1="${padTop}" x2="${width - padRight}" y2="${padTop}" stroke-dasharray="3 3" stroke-width="1"/>
        <text class="chart-value-label" x="${padLeft - 6}" y="${padTop + 4}" font-size="11" text-anchor="end">${maxVal > 0 ? fmtCompact(maxVal) : '$0'}</text>
        <line class="chart-axis-line" x1="${padLeft}" y1="${height - padBottom}" x2="${width - padRight}" y2="${height - padBottom}" stroke-width="1.5"/>
        ${bars}
      </svg>
    `;
  }

  function attachRmdChartEvents() {
    const groups = Array.from(document.querySelectorAll('#rmd-chart-container .rmd-bar-group'));
    const tip = document.getElementById('rmd-chart-tooltip');
    if (!groups.length || !tip) return;
    const show = (g) => {
      const age = g.getAttribute('data-age');
      const cal = g.getAttribute('data-cal');
      const rmd = parseFloat(g.getAttribute('data-rmd'));
      const div = parseFloat(g.getAttribute('data-div'));
      const tax = parseFloat(g.getAttribute('data-tax'));
      const net = parseFloat(g.getAttribute('data-net'));
      tip.textContent = `Age ${age} (${cal}): Required RMD ${fmt(rmd)} (divisor ${div.toFixed(1)}) · Est. tax ${fmt(tax)} · Net ${fmt(net)}`;
    };
    groups.forEach((g, idx) => {
      g.addEventListener('mouseenter', () => show(g));
      g.addEventListener('click', () => show(g));
      g.addEventListener('focus', () => show(g));
      g.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') { e.preventDefault(); groups[(idx + 1) % groups.length].focus(); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); groups[(idx - 1 + groups.length) % groups.length].focus(); }
      });
    });
  }

  function renderRmd(force = false) {
    if (!document.getElementById('rmd-balance')) return;
    const raw = readRawRmdParams();
    const validation = validateRmdAssumptions(raw);

    const unsupported = document.getElementById('rmd-unsupported-card');
    const supported = document.getElementById('rmd-supported-results');

    if (!validation.valid) {
      if (unsupported) {
        unsupported.hidden = false;
        const title = validation.code === 'rmd_not_yet_required'
          ? 'Mandatory RMD has not started yet'
          : validation.code === 'unsupported_table_ii_spouse'
            ? 'Joint Life Table II (younger spouse) not modeled here'
            : validation.code === 'unsupported_inherited_rmd'
              ? 'Use the Inherited IRA calculator for beneficiary RMDs'
              : 'Check RMD input values';
        setText('rmd-unsupported-title', title);
        setText('rmd-unsupported-reason', validation.errors.map(e => e.message).join(' '));
      }
      if (supported) supported.hidden = true;
      lastRmdKey = null;
      return;
    }

    if (unsupported) unsupported.hidden = true;
    if (supported) supported.hidden = false;

    const memoKey = JSON.stringify(raw);
    if (!force && memoKey === lastRmdKey) return;
    lastRmdKey = memoKey;

    const res = runRmdSimulation({
      taxYear: activeTaxYear,
      priorBalance: Number(raw.priorBalance),
      currentAge: Number(raw.currentAge),
      ownerBirthYear: Number(raw.ownerBirthYear),
      annualReturn: Number(raw.annualReturn),
      taxRate: Number(raw.taxRate)
    });

    setText('rmd-year1-amount', fmt(res.year1.rmd));
    setText('rmd-deadline-sub', res.isFirstRmdYear ? `First RMD RBD: ${res.firstDistributionDeadline}` : `Annual deadline: ${res.firstDistributionDeadline}`);
    setText('rmd-year1-divisor', `${res.year1.divisor.toFixed(1)} (${fmtPct(res.year1.pctOfBalance, 2)})`);
    setText('rmd-year1-tax', fmt(res.year1.tax));
    setText('rmd-year1-net', fmt(res.year1.net));
    setText('rmd-total-10yr', fmt(res.totalRmd));
    setText(
      'rmd-year1-sub',
      `Prior Dec 31 balance ${fmt(res.params.priorBalance)} ÷ IRS Table III factor ${res.year1.divisor.toFixed(1)} (age ${res.year1.age}, birth year ${res.ownerBirthYear}). ${res.deadlineNote}`
    );

    const chartEl = document.getElementById('rmd-chart-container');
    if (chartEl) {
      chartEl.innerHTML = renderRmdChartSvg(res.schedule);
      attachRmdChartEvents();
    }

    const tbody = document.getElementById('rmd-schedule-tbody');
    if (tbody) {
      tbody.innerHTML = res.schedule.map(row => `
        <tr>
          <th scope="row"><strong>Age ${row.age}</strong> <span class="sub-age">(${row.calendarYear})</span></th>
          <td class="tabular-nums">${fmt(row.startingBalance)}</td>
          <td class="tabular-nums">${row.divisor.toFixed(1)}</td>
          <td class="col-optimized tabular-nums">${fmt(row.rmd)}</td>
          <td class="tabular-nums">${fmt(row.tax)}</td>
          <td class="tabular-nums">${fmt(row.endingBalance)}</td>
        </tr>
      `).join('');
    }
  }

  // -----------------------------------------------------------------
  // LOCAL PRINTABLE SUMMARY (from single frozen `lastComparison`)
  // -----------------------------------------------------------------
  function ensurePrintHost() {
    if (printReportHost && document.body.contains(printReportHost)) return printReportHost;
    printReportHost = document.createElement('section');
    printReportHost.id = 'print-report';
    printReportHost.className = 'print-report';
    printReportHost.setAttribute('aria-hidden', 'true');
    document.body.appendChild(printReportHost);
    return printReportHost;
  }

  function buildPrintReport() {
    const res = lastInheritedResult;
    const comp = lastComparison;
    if (!res || !comp) return;

    const a = comp.sharedAssumptions;
    const t = comp.totals;
    const cfg = comp.taxYearConfig;
    const altMeta = comp.alternativeMeta;
    const host = ensurePrintHost();
    const generated = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const stateLabel = a.stateRateKey === 'CUSTOM'
      ? `Custom (${fmtPct(res.stateRate * 100, 1)})`
      : (STATE_TAX_LABELS[a.stateRateKey] || `${fmtPct(res.stateRate * 100, 1)}`);
    const statusLabel = FILING_STATUS_LABELS[a.filingStatus] || 'Married filing jointly';
    const modified = describeModifiedInputs(res.params, DEFAULT_INHERITED_PARAMS);
    const modifiedText = modified.length > 0
      ? modified.map(m => `${m.label}: ${m.currentDisplay} (default ${m.defaultDisplay})`).join(' · ')
      : 'Default example assumptions (no fields modified)';

    const rowsHtml = comp.rows.map(r => `
      <tr>
        <th scope="row">Yr ${r.year} (${r.calendarYear}, age ${r.age})</th>
        <td class="col-good">${fmt(r.optWithdrawal)}</td>
        <td>${fmt(r.altWithdrawal)}</td>
        <td>${fmt(r.optEndBalance)}</td>
        <td>${fmt(r.altEndBalance)}</td>
        <td>${fmt(r.optTax)}</td>
        <td>${fmt(r.altTax)}</td>
        <td>${fmtSigned(r.taxDiff)}</td>
      </tr>
    `).join('');

    const timeAdjHtml = showTimeAdjusted
      ? `<p class="pr-caption"><strong>Optional time-adjusted comparison:</strong> Present value (${fmtPct(a.discountRate)} discount): ${fmt(t.optPresentValueNet)} vs. ${fmt(t.altPresentValueNet)} (${fmtSigned(t.presentValueDiff)}). Reinvested Year-10 net wealth (${fmtPct(t.afterTaxReinvestRatePct, 2)} after-tax): ${fmt(t.optReinvestedTerminal)} vs. ${fmt(t.altReinvestedTerminal)} (${fmtSigned(t.reinvestedTerminalDiff)}).</p>`
      : '';

    host.innerHTML = `
      <header class="pr-header">
        <div>
          <h1 class="pr-title">Inherited IRA 10-Year Withdrawal Comparison</h1>
          <p class="pr-meta">IRACALCULATOR (iracalculator.online) · Tax Year ${comp.taxYear} (${escapeHtml(cfg.bracketsSource)}, frozen) · Generated locally ${generated} · Not Financial, Tax, or Legal Advice</p>
        </div>
      </header>

      <section class="pr-callout">
        <div class="pr-callout-main">
          <div class="pr-label">Cumulative 10-yr est. tax (Smoothed vs. ${escapeHtml(altMeta.shortName)})</div>
          <div class="pr-savings">${fmt(t.optTotalTax)} vs. ${fmt(t.altTotalTax)}</div>
          <p class="pr-sub">Tax diff: <strong>${fmtSigned(t.taxDiff)}</strong> · Nominal net diff: <strong>${fmtSigned(t.netAfterTaxDiff)}</strong> (illustrative, not guaranteed).</p>
        </div>
        <div class="pr-kpi-row">
          <div class="pr-kpi">
            <span class="pr-label">Effective tax rate</span>
            <strong>${fmtPct(t.optEffectiveRate)} vs ${fmtPct(t.altEffectiveRate)}</strong>
            Smoothed vs. ${escapeHtml(altMeta.shortName)}
          </div>
          <div class="pr-kpi">
            <span class="pr-label">Nominal net payouts</span>
            <strong>${fmt(t.optNetAfterTax)} vs ${fmt(t.altNetAfterTax)}</strong>
            Uninvested IRA distributions
          </div>
        </div>
      </section>

      <h2 class="pr-section-title">Shared assumptions (Tax Year ${comp.taxYear})</h2>
      <div class="pr-assumptions">
        <div class="pr-cell"><span class="pr-label">Starting balance</span><strong>${fmt(a.balance)}</strong></div>
        <div class="pr-cell"><span class="pr-label">Annual income (${escapeHtml(a.incomeType)})</span><strong>${fmt(a.baseIncome)}</strong></div>
        <div class="pr-cell"><span class="pr-label">Filing status</span><strong>${escapeHtml(statusLabel)}</strong></div>
        <div class="pr-cell"><span class="pr-label">${comp.taxYear} Std. deduction</span><strong>${fmt(res.stdDeduction)}</strong></div>
        <div class="pr-cell"><span class="pr-label">State tax modeled</span><strong>${escapeHtml(stateLabel)}</strong></div>
        <div class="pr-cell"><span class="pr-label">Expected annual return</span><strong>${fmtPct(a.annualGrowthRate)}</strong></div>
        <div class="pr-cell"><span class="pr-label">Owner death year / deadline</span><strong>${a.ownerDeathYear} / Dec 31, ${a.finalDeadlineYear}</strong></div>
        <div class="pr-cell"><span class="pr-label">Owner RBD status</span><strong>${a.diedAfterRBD ? 'On/after RBD (Table I RMDs)' : 'Before RBD (no Y1–9 RMDs)'}</strong></div>
        <div class="pr-cell"><span class="pr-label">Beneficiary age / inc. growth</span><strong>Age ${a.beneficiaryAge} · ${fmtPct(a.incomeGrowthRate)}/yr</strong></div>
      </div>
      <p class="pr-caption"><strong>Modified vs. defaults:</strong> ${escapeHtml(modifiedText)}</p>
      ${timeAdjHtml}

      <h2 class="pr-section-title">Side-by-side 10-year comparison</h2>
      <table class="pr-table">
        <thead>
          <tr>
            <th>Period</th><th>Smoothed w/d</th><th>Alt. w/d</th><th>Smoothed end</th><th>Alt. end</th><th>Smoothed tax</th><th>Alt. tax</th><th>Tax diff.</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot>
          <tr>
            <td>10-year totals</td><td>${fmt(t.optTotalWithdrawn)}</td><td>${fmt(t.altTotalWithdrawn)}</td><td>$0</td><td>$0</td><td>${fmt(t.optTotalTax)}</td><td>${fmt(t.altTotalTax)}</td><td>${fmtSigned(t.taxDiff)}</td>
          </tr>
        </tfoot>
      </table>

      <h2 class="pr-section-title">Annual withdrawals — visual comparison</h2>
      <div class="pr-chart">${renderComparisonChartSvg(comp)}</div>

      <footer class="pr-footer">
        <p><strong>Official Sources:</strong> ${escapeHtml(cfg.bracketsSource)} (released ${escapeHtml(cfg.bracketsReleaseDate)}); ${escapeHtml(cfg.limitsSource)} (released ${escapeHtml(cfg.limitsReleaseDate)}); IRC § 401(a)(9)(C) &amp; (H); 26 CFR §§ 1.401(a)(9)-1 to -9 (T.D. 10001, July 19, 2024); IRS Pub 590-B Table I; IRS Notices 2022-53, 2023-54, 2024-35.</p>
        <p><strong>Unsupported &amp; Limitations:</strong> Excludes surviving spouses, EDBs, inherited Roth IRAs, estates/trusts/charities, pre-2020 deaths, unpaid year-of-death RMD sizing, decedent ghost-life override, bracket inflation indexing, progressive state brackets, NIIT, IRMAA, AMT, Form 8606 basis, and state inheritance taxes.</p>
      </footer>
    `;
  }

  // -----------------------------------------------------------------
  // HELPERS & PRESETS
  // -----------------------------------------------------------------
  function syncSlider(inputId, sliderId, label, onChange) {
    const input = document.getElementById(inputId);
    const slider = document.getElementById(sliderId);
    if (!input || !slider) return;
    slider.addEventListener('input', () => {
      input.value = slider.value;
      lastEditedLabel = label;
      onChange();
    });
    input.addEventListener('input', () => {
      const n = parseFinite(input.value, NaN);
      if (Number.isFinite(n)) slider.value = Math.min(parseFloat(slider.max), Math.max(parseFloat(slider.min), n));
      lastEditedLabel = label;
      onChange();
    });
  }

  function applyInheritedPreset(data, label = null) {
    if (data.scope !== undefined) setVal('input-beneficiary-scope', data.scope);
    if (data.balance !== undefined) setInputAndSlider('input-balance', 'slider-balance', data.balance);
    if (data.income !== undefined) setInputAndSlider('input-income', 'slider-income', data.income);
    if (data.growth !== undefined) setInputAndSlider('input-growth', 'slider-growth', data.growth);
    if (data.status !== undefined) setRadioGroup('filing_status', data.status);
    if (data.incomeType !== undefined) setRadioGroup('income_type', data.incomeType);
    if (data.rbdStatus !== undefined) setRadioGroup('rbd_status', data.rbdStatus);
    if (data.state !== undefined) setVal('input-state', data.state);
    if (data.customState !== undefined) setVal('input-custom-state', data.customState);
    if (data.deathYear !== undefined) setVal('input-death-year', data.deathYear);
    if (data.age !== undefined) setVal('input-age', data.age);
    if (data.incomeGrowth !== undefined) setVal('input-income-growth', data.incomeGrowth);
    if (data.discountRate !== undefined) setVal('input-discount-rate', data.discountRate);
    if (data.reinvestDrag !== undefined) setVal('input-reinvest-drag', data.reinvestDrag);
    lastEditedLabel = label;
    renderInherited(true);
  }

  // -----------------------------------------------------------------
  // INIT
  // -----------------------------------------------------------------
  function init() {
    // Prevent native form submission across all calculators (replaces inline onsubmit=)
    document.querySelectorAll('.calc-card form').forEach(form => {
      form.addEventListener('submit', (e) => e.preventDefault());
    });

    populateStateSelect();
    syncTaxYearUi();
    hydrateNavigationContext();

    // Global Versioned Tax Year Selector (2026 / 2027)
    const tySelect = document.getElementById('select-tax-year');
    if (tySelect) {
      tySelect.addEventListener('change', () => {
        activeTaxYear = Number(tySelect.value) === 2027 ? 2027 : 2026;
        lastEditedLabel = `Tax rule year (${activeTaxYear} IRS rules)`;
        syncTaxYearUi();
        if (activeSuite === 'inherited') renderInherited(true);
        else if (activeSuite === 'roth-vs-trad') renderRothVsTrad(true);
        else if (activeSuite === 'rmd') renderRmd(true);
      });
    }

    // Suite tabs with keyboard ArrowLeft/ArrowRight
    const suiteBtns = Array.from(document.querySelectorAll('.suite-tab-btn'));
    suiteBtns.forEach((btn, idx) => {
      btn.addEventListener('click', () => switchSuite(btn.dataset.suite));
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const next = e.key === 'ArrowRight'
            ? suiteBtns[(idx + 1) % suiteBtns.length]
            : suiteBtns[(idx - 1 + suiteBtns.length) % suiteBtns.length];
          next.focus();
          switchSuite(next.dataset.suite);
        }
      });
    });

    // Inherited IRA listeners (synchronous updates — zero intermediate animations)
    syncSlider('input-balance', 'slider-balance', 'Inherited IRA balance', renderInherited);
    syncSlider('input-income', 'slider-income', 'Annual non-IRA income', renderInherited);
    syncSlider('input-growth', 'slider-growth', 'Expected annual return', renderInherited);

    const fieldLabels = {
      'input-beneficiary-scope': 'Account & beneficiary scenario',
      'input-state': 'State income tax',
      'input-custom-state': 'Custom state tax rate',
      'input-death-year': 'Owner year of death',
      'input-age': 'Beneficiary age (Yr 1)',
      'input-income-growth': 'Annual income growth',
      'input-discount-rate': 'PV discount rate',
      'input-reinvest-drag': 'Reinvestment tax drag'
    };
    Object.entries(fieldLabels).forEach(([id, label]) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', () => {
        lastEditedLabel = label;
        renderInherited();
      });
    });

    // Optional time-adjusted checkbox
    const taToggle = document.getElementById('input-show-time-adjusted');
    const taInputs = document.getElementById('time-adjusted-inputs');
    if (taToggle) {
      taToggle.addEventListener('change', () => {
        showTimeAdjusted = Boolean(taToggle.checked);
        if (taInputs) taInputs.hidden = !showTimeAdjusted;
        lastEditedLabel = 'Optional time-adjusted comparison';
        renderInherited(true);
      });
    }

    // Date-based RBD helper inputs
    ['input-owner-birth-date', 'input-owner-death-date'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', updateRbdDateHelper);
    });

    document.querySelectorAll('#calc-form input[type="radio"]').forEach(radio => {
      radio.addEventListener('change', () => {
        document.querySelectorAll(`input[name="${radio.name}"]`).forEach(r => {
          const tile = r.closest('.radio-tile, .seg-pill');
          if (tile) tile.classList.toggle('active', r.checked);
        });
        lastEditedLabel = radio.name === 'filing_status'
          ? 'Filing status'
          : (radio.name === 'income_type' ? 'Income basis' : 'Owner RBD status');
        renderInherited();
      });
    });

    document.querySelectorAll('.btn-preset[data-balance]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.btn-preset[data-balance]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        applyInheritedPreset({
          balance: parseFloat(btn.dataset.balance),
          income: btn.dataset.income ? parseFloat(btn.dataset.income) : undefined
        }, `Example scenario (${btn.textContent.trim()})`);
      });
    });

    const resetBtn = document.getElementById('btn-reset-defaults');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        activeTaxYear = TAX_YEAR;
        syncTaxYearUi();
        selectedAlternativeKey = 1;
        showTimeAdjusted = false;
        if (taToggle) taToggle.checked = false;
        if (taInputs) taInputs.hidden = true;
        setVal('input-owner-birth-date', '');
        setVal('input-owner-death-date', '');
        const rbdNote = document.getElementById('rbd-date-classification-note');
        if (rbdNote) { rbdNote.hidden = true; rbdNote.textContent = ''; }
        document.querySelectorAll('.btn-preset[data-balance]').forEach(b => {
          b.classList.toggle('active', b.dataset.balance === '250000');
        });
        applyInheritedPreset(INH_DEFAULTS, null);
        document.querySelectorAll('#calc-form input.invalid').forEach(el => {
          el.dispatchEvent(new Event('input', { bubbles: true }));
        });
      });
    }

    const resetScopeBtn = document.getElementById('btn-reset-supported-scope');
    if (resetScopeBtn) {
      resetScopeBtn.addEventListener('click', () => {
        setVal('input-beneficiary-scope', 'nedb_traditional');
        const cfg = getTaxYearConfig(activeTaxYear);
        const dy = document.getElementById('input-death-year');
        if (dy) {
          const num = parseFinite(dy.value, 2025);
          if (!Number.isInteger(num) || num < 2020 || num > cfg.maxSupportedDeathYear) {
            dy.value = String(INH_DEFAULTS.deathYear);
            dy.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }
        lastEditedLabel = 'Account & beneficiary scenario';
        renderInherited(true);
      });
    }

    document.querySelectorAll('.btn-alt-choice[data-alt]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedAlternativeKey = Number(btn.dataset.alt) === 2 ? 2 : 1;
        lastEditedLabel = `Compared alternative (${ALTERNATIVE_DEFINITIONS[selectedAlternativeKey].shortName})`;
        renderInherited();
      });
    });

    // Table / Cards view toggle (1-year-per-card default on narrow screens)
    const btnTable = document.getElementById('btn-view-table');
    const btnCards = document.getElementById('btn-view-cards');
    const tableContainer = document.getElementById('schedule-table-container');
    const cardsContainer = document.getElementById('schedule-cards-container');
    if (btnTable && btnCards && tableContainer && cardsContainer) {
      const setViewMode = (mode) => {
        const isCards = mode === 'cards';
        btnTable.classList.toggle('active', !isCards);
        btnCards.classList.toggle('active', isCards);
        btnTable.setAttribute('aria-pressed', isCards ? 'false' : 'true');
        btnCards.setAttribute('aria-pressed', isCards ? 'true' : 'false');
        tableContainer.style.display = isCards ? 'none' : 'block';
        cardsContainer.style.display = isCards ? 'grid' : 'none';
      };
      btnTable.addEventListener('click', () => setViewMode('table'));
      btnCards.addEventListener('click', () => setViewMode('cards'));
      setViewMode(window.innerWidth <= 640 ? 'cards' : 'table');
    }

    // Print & Local CSV exports
    const printBtn = document.getElementById('btn-print-report');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        if (!lastInheritedResult) return;
        buildPrintReport();
        window.print();
      });
    }
    window.addEventListener('beforeprint', () => {
      if (lastInheritedResult) buildPrintReport();
    });

    const csvBtn = document.getElementById('btn-export-csv');
    if (csvBtn) csvBtn.addEventListener('click', downloadComparisonCsv);

    // Roth vs. Traditional listeners
    ['rvt-balance', 'rvt-contribution', 'rvt-age', 'rvt-ret-age', 'rvt-return', 'rvt-cur-rate', 'rvt-ret-rate', 'rvt-state-rate', 'rvt-magi'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', () => renderRothVsTrad());
    });
    ['rvt-filing-status', 'rvt-workplace-plan'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => renderRothVsTrad());
    });
    const rvtMaxBtn = document.getElementById('btn-rvt-use-max');
    if (rvtMaxBtn) {
      rvtMaxBtn.addEventListener('click', () => {
        const contrib = document.getElementById('rvt-contribution');
        const age = parseFinite(getElValue('rvt-age'), 35);
        if (contrib) {
          contrib.value = String(getIraLimit(age, activeTaxYear));
          renderRothVsTrad(true);
        }
      });
    }

    // RMD listeners (keep birth year synced when user updates age)
    const rmdAge = document.getElementById('rmd-age');
    const rmdBirth = document.getElementById('rmd-birth-year');
    if (rmdAge && rmdBirth) {
      rmdAge.addEventListener('input', () => {
        const n = parseFinite(rmdAge.value, NaN);
        if (Number.isInteger(n) && n >= 50 && n <= 120) rmdBirth.value = String(activeTaxYear - n);
        renderRmd();
      });
      rmdBirth.addEventListener('input', () => renderRmd());
    }
    ['rmd-balance', 'rmd-return', 'rmd-tax-rate'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', () => renderRmd());
    });
    const rmdRule = document.getElementById('rmd-beneficiary-rule');
    if (rmdRule) rmdRule.addEventListener('change', () => renderRmd());

    window.addEventListener('hashchange', () => {
      if (window.location.hash.includes('=')) {
        hydrateNavigationContext();
        switchSuite(activeSuite);
      }
    });

    switchSuite(activeSuite);
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
