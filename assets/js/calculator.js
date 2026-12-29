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
  ACCOUNT_TYPES,
  BENEFICIARY_CATEGORIES,
  getTaxYearConfig,
  parseFinite,
  formatUsd,
  formatSignedUsd,
  formatPercent,
  determineOwnerRbdStatus,
  checkTenYearAgeGapEligibility,
  evaluateInheritedScenarioContract,
  evaluateRothVsTradContract,
  evaluateRmdContract,
  buildContractCsv,
  describeModifiedInputs,
  getIraLimit
} from './tax-data.js';

(function () {
  'use strict';

  const INH_DEFAULTS = {
    accountType: DEFAULT_INHERITED_PARAMS.accountType,
    beneficiaryClass: DEFAULT_INHERITED_PARAMS.beneficiaryClass,
    deathTiming: 'known_2020_plus',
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
  let allowConditionalPreview = false;
  let activeBranchKey = 'afterRbd';
  let currentSetupStep = 1;
  let setupMode = 'guided'; // 'guided' | 'all'
  let lastEditedLabel = null;

  // Single immutable scenario/result contracts + memoization keys
  let activeContract = null;
  let activeRvtContract = null;
  let activeRmdContract = null;
  let lastInheritedKey = null;
  let lastInheritedResult = null;
  let lastComparison = null;
  let lastRvtKey = null;
  let lastRmdKey = null;
  let printReportHost = null;

  // Formatters delegating to locale-aware Intl helpers in tax-data.js
  const fmt = (num) => formatUsd(num, 'en-US');
  const fmtSigned = (num) => formatSignedUsd(num, 'en-US');
  const fmtPct = (num, digits = 1) => formatPercent(num, digits, 'en-US');

  function fmtCompact(num) {
    const abs = Math.abs(num);
    const sign = num < 0 ? '-' : '';
    if (abs >= 1000000) return `${sign}$${(abs / 1000000).toFixed(1)}M`;
    if (abs >= 1000) return `${sign}$${Math.round(abs / 1000)}k`;
    return `${sign}$${Math.round(abs)}`;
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
    setRadioGroup('setup_tax_year', String(cfg.taxYear));
    setText('tax-year-citation', `${cfg.bracketsSource.split(' (')[0]} · ${cfg.limitsSource.split(' (')[0]}`);

    const dy = document.getElementById('input-death-year');
    if (dy) {
      dy.setAttribute('max', String(cfg.maxSupportedDeathYear));
      if (dy.value.trim() !== '' || dy.classList.contains('invalid')) {
        dy.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    const rmdAgeEl = document.getElementById('rmd-age');
    const rmdBirthEl = document.getElementById('rmd-birth-year');
    if (rmdAgeEl && rmdBirthEl) {
      const ageNum = parseFinite(rmdAgeEl.value, NaN);
      const birthNum = parseFinite(rmdBirthEl.value, NaN);
      if (Number.isInteger(ageNum) && Number.isInteger(birthNum) && Math.abs((cfg.taxYear - birthNum) - ageNum) <= 1) {
        rmdBirthEl.value = String(cfg.taxYear - ageNum);
      }
    }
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
    const rbdBefore = document.getElementById('rbd-before');
    const note = document.getElementById('yod-rmd-note');
    if (note && rbdBefore) note.hidden = Boolean(rbdBefore.checked);
  }

  function syncDeathTimingUi() {
    const known = document.getElementById('death-timing-known');
    const row = document.getElementById('death-year-row');
    if (row && known) row.hidden = !known.checked;
  }

  // -----------------------------------------------------------------
  // READ RAW INPUTS (preserves raw strings for strict contract validation)
  // -----------------------------------------------------------------
  function readRawInheritedParams() {
    const accountRadio = document.querySelector('input[name="account_type"]:checked');
    const deathTimingRadio = document.querySelector('input[name="death_timing"]:checked');
    const statusRadio = document.querySelector('input[name="filing_status"]:checked');
    const incomeTypeRadio = document.querySelector('input[name="income_type"]:checked');
    const rbdRadio = document.querySelector('input[name="rbd_status"]:checked');

    return {
      taxYear: activeTaxYear,
      alternativeKey: selectedAlternativeKey,
      includeTimeAdjusted: showTimeAdjusted,
      allowConditionalPreview,
      activeBranchKey,
      accountType: accountRadio ? accountRadio.value : INH_DEFAULTS.accountType,
      beneficiaryClass: getElValue('input-beneficiary-category', INH_DEFAULTS.beneficiaryClass),
      deathTiming: deathTimingRadio ? deathTimingRadio.value : INH_DEFAULTS.deathTiming,
      ownerBirthDate: getElValue('input-gap-owner-dob', '') || getElValue('input-owner-birth-date', ''),
      ownerDeathDate: getElValue('input-owner-death-date', ''),
      beneficiaryBirthDate: getElValue('input-gap-ben-dob', ''),
      balance: getElValue('input-balance', INH_DEFAULTS.balance),
      baseIncome: getElValue('input-income', INH_DEFAULTS.income),
      incomeType: incomeTypeRadio ? incomeTypeRadio.value : INH_DEFAULTS.incomeType,
      filingStatus: statusRadio ? statusRadio.value : INH_DEFAULTS.status,
      rbdStatus: rbdRadio ? rbdRadio.value : INH_DEFAULTS.rbdStatus,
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

  function clearVal(id) {
    const el = document.getElementById(id);
    if (el) el.value = '';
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
    const gapOwnerEl = document.getElementById('input-gap-owner-dob');
    if (gapOwnerEl && birthVal && gapOwnerEl.value !== birthVal) {
      gapOwnerEl.value = birthVal;
    }
    const noteEl = document.getElementById('rbd-date-classification-note');
    if (!noteEl) return;

    if (!birthVal || !deathVal) {
      noteEl.hidden = true;
      noteEl.textContent = '';
      lastEditedLabel = 'Owner birth & death dates (RBD classifier)';
      renderInherited(true);
      return;
    }

    const rbd = determineOwnerRbdStatus({ ownerBirthDate: birthVal, ownerDeathDate: deathVal });
    noteEl.hidden = false;
    if (!rbd.valid) {
      noteEl.textContent = rbd.message;
      lastEditedLabel = 'Owner birth & death dates (RBD classifier)';
      renderInherited(true);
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
  // EXACT 10-YEAR AGE-GAP CHECKER (26 CFR § 1.401(a)(9)-4(e)(7))
  // -----------------------------------------------------------------
  function updateAgeGapHelper() {
    const ownerDob = getElValue('input-gap-owner-dob', '');
    const benDob = getElValue('input-gap-ben-dob', '');
    const rbdOwnerEl = document.getElementById('input-owner-birth-date');
    if (rbdOwnerEl && ownerDob && rbdOwnerEl.value !== ownerDob) {
      rbdOwnerEl.value = ownerDob;
    }
    const noteEl = document.getElementById('age-gap-classification-note');
    if (!noteEl) return;

    if (!ownerDob || !benDob) {
      noteEl.hidden = true;
      noteEl.textContent = '';
      lastEditedLabel = 'Exact birth-date 10-year age-gap check';
      renderInherited(true);
      return;
    }
    const res = checkTenYearAgeGapEligibility({ ownerBirthDate: ownerDob, beneficiaryBirthDate: benDob });
    noteEl.hidden = false;
    noteEl.textContent = res.explanation;
    lastEditedLabel = 'Exact birth-date 10-year age-gap check';
    renderInherited(true);
  }

  // -----------------------------------------------------------------
  // GUIDED 5-STEP SETUP NAVIGATION
  // -----------------------------------------------------------------
  function syncSetupSteps() {
    const form = document.getElementById('calc-form');
    if (!form) return;
    form.setAttribute('data-setup-mode', setupMode);

    const modeBtn = document.getElementById('btn-setup-mode-toggle');
    if (modeBtn) {
      const isAll = setupMode === 'all';
      modeBtn.textContent = isAll ? 'Step-by-step' : 'Show all steps';
      modeBtn.setAttribute('aria-pressed', isAll ? 'true' : 'false');
    }

    document.querySelectorAll('#calc-form .setup-step').forEach(fs => {
      const stepNum = Number(fs.dataset.step);
      const visible = setupMode === 'all' || stepNum === currentSetupStep;
      fs.hidden = !visible;
      fs.classList.toggle('active', stepNum === currentSetupStep);
    });

    document.querySelectorAll('#setup-stepper .setup-step-btn').forEach(btn => {
      const stepNum = Number(btn.dataset.gotoStep);
      const isCur = stepNum === currentSetupStep;
      btn.classList.toggle('active', isCur);
      if (isCur) btn.setAttribute('aria-current', 'step');
      else btn.removeAttribute('aria-current');
    });

    const prevBtn = document.getElementById('btn-step-prev');
    const nextBtn = document.getElementById('btn-step-next');
    if (prevBtn) prevBtn.disabled = currentSetupStep <= 1;
    if (nextBtn) {
      nextBtn.disabled = currentSetupStep >= 5;
      nextBtn.textContent = currentSetupStep === 4 ? 'Review →' : (currentSetupStep >= 5 ? 'Complete' : 'Next →');
    }
    setText('setup-nav-status', `Step ${currentSetupStep} of 5`);
  }

  function goToSetupStep(stepNum, focusLegend = false) {
    const clamped = Math.max(1, Math.min(5, Number(stepNum) || 1));
    currentSetupStep = clamped;
    syncSetupSteps();
    const live = document.getElementById('setup-step-live');
    if (live) live.textContent = `Showing setup step ${clamped} of 5.`;
    if (focusLegend) {
      const targetBtn = document.querySelector(`#setup-stepper .setup-step-btn[data-goto-step="${clamped}"]`);
      if (targetBtn) targetBtn.focus();
    }
  }

  function renderSetupReviewChecklist(raw, contract) {
    const list = document.getElementById('setup-review-checklist');
    if (!list) return;

    const ac = ACCOUNT_TYPES[raw.accountType] || ACCOUNT_TYPES.unknown;
    const bc = BENEFICIARY_CATEGORIES[raw.beneficiaryClass] || BENEFICIARY_CATEGORIES.unknown;
    const dtLabel = raw.deathTiming === 'before_2020'
      ? '2019 or earlier (pre-SECURE Act)'
      : (raw.deathTiming === 'unknown' ? 'Unknown death year' : `Owner died in ${raw.ownerDeathYear} (deadline Dec 31, ${Number(raw.ownerDeathYear) + 10})`);
    const rbdLabel = raw.rbdStatus === 'unknown'
      ? 'Unknown — comparing both before-RBD & on/after-RBD branches'
      : (raw.rbdStatus === 'after' ? 'On or after RBD (annual Table I RMDs)' : 'Before RBD (no Years 1–9 RMDs)');

    const items = [
      {
        step: 1,
        title: '1. Account & tax year',
        detail: `${ac.label} · ${raw.taxYear} IRS rules`,
        tone: ac.supported ? 'ok' : (ac.uncertain ? 'warn' : 'error')
      },
      {
        step: 2,
        title: '2. Beneficiary category',
        detail: bc.shortLabel || bc.label,
        tone: (bc.supported && !(contract.ageGapCheck?.valid && contract.ageGapCheck?.isWithinTenYears))
          ? 'ok'
          : (bc.uncertain ? 'warn' : 'error')
      },
      {
        step: 3,
        title: '3. Dates & owner RBD',
        detail: `${dtLabel} · ${rbdLabel}`,
        tone: raw.deathTiming === 'before_2020' ? 'error' : ((raw.deathTiming === 'unknown' || raw.rbdStatus === 'unknown') ? 'warn' : 'ok')
      },
      {
        step: 4,
        title: '4. User assumptions',
        detail: contract.hasProjections
          ? `${fmt(contract.primaryResult.params.balance)} balance · ${fmt(contract.primaryResult.params.baseIncome)} ${contract.primaryResult.params.incomeType} · ${fmtPct(contract.primaryResult.params.annualGrowthRate)} return · ${fmtPct(contract.primaryResult.stateRate * 100, 1)} state`
          : (contract.errors.length ? contract.errors.map(e => e.message).join(' ') : 'Paused until rule questions are resolved.'),
        tone: contract.errors.length > 0 ? 'error' : (contract.hasProjections ? 'ok' : 'warn')
      }
    ];

    list.innerHTML = items.map(it => `
      <li class="setup-review-item status-${it.tone}">
        <div>
          <strong>${escapeHtml(it.title)}</strong>
          <span>${escapeHtml(it.detail)}</span>
        </div>
        <button type="button" class="btn-mode-link" data-review-jump="${it.step}">Edit</button>
      </li>
    `).join('');

    list.querySelectorAll('[data-review-jump]').forEach(btn => {
      btn.addEventListener('click', () => goToSetupStep(Number(btn.dataset.reviewJump), true));
    });

    // Update stepper tone badges
    items.forEach(it => {
      const btn = document.querySelector(`#setup-stepper .setup-step-btn[data-goto-step="${it.step}"]`);
      if (!btn) return;
      btn.classList.toggle('is-complete', it.tone === 'ok');
      btn.classList.toggle('is-warn', it.tone === 'warn');
      btn.classList.toggle('is-error', it.tone === 'error');
    });
  }

  function renderCompactAssumptionsSummary(contract) {
    const grid = document.getElementById('assumptions-summary-grid');
    if (!grid || !contract.hasProjections) return;
    const rc = contract.assumptionsSummary.ruleClassification;
    const tx = contract.assumptionsSummary.taxAssumptions;
    const gr = contract.assumptionsSummary.growthAssumptions;

    grid.innerHTML = `
      <div class="assumption-col">
        <strong>Rule scope (${rc.taxYear})</strong>
        <span>${escapeHtml(rc.accountLabel)}</span>
        <span>${escapeHtml(rc.beneficiaryLabel)}</span>
        <span>Death ${rc.ownerDeathYear} &rarr; Dec 31, ${rc.finalDeadlineDate.slice(0, 4)}</span>
        <span>${rc.effectiveDiedAfterRBD ? 'On/after RBD (Table I RMDs)' : 'Before RBD (no Y1–9 RMDs)'}</span>
      </div>
      <div class="assumption-col">
        <strong>Tax assumptions</strong>
        <span>${escapeHtml(tx.filingStatusLabel)} · ${tx.incomeType === 'gross' ? `${fmt(tx.stdDeduction)} std. ded.` : 'Taxable base'}</span>
        <span>Base income: ${fmt(tx.baseIncome)} (${fmtPct(tx.incomeGrowthRate)}/yr)</span>
        <span>State rate: ${fmtPct(tx.stateRatePct, tx.stateRatePct === 0 ? 0 : 2)} flat</span>
        <span>Frozen ${escapeHtml(rc.bracketsSource)}</span>
      </div>
      <div class="assumption-col">
        <strong>Growth assumptions</strong>
        <span>Start balance: ${fmt(gr.startingBalance)}</span>
        <span>Assumed return: ${fmtPct(gr.annualGrowthRate)}/yr</span>
        <span>Smoothed growth: ${fmt(gr.optTotalGrowth)}</span>
        <span>Alt. growth: ${fmt(gr.altTotalGrowth)}</span>
      </div>
    `;
  }

  function renderCalculationTrace(contract) {
    const tbody = document.getElementById('calc-trace-tbody');
    if (!tbody || !contract.hasProjections) return;
    tbody.innerHTML = contract.calculationTrace.map(row => `
      <tr>
        <th scope="row"><strong>Yr ${row.year} (${row.calendarYear})</strong><span class="trace-sub">Age ${row.age}${row.penaltyReliefYear ? ' · IRS 2021–24 relief' : ''}</span></th>
        <td class="tabular-nums" data-label="Start bal. + growth">${fmt(row.startingBalance)} + ${fmt(row.growth)}<span class="trace-sub">= ${fmt(row.balanceBefore)} pre-w/d (${fmtPct(row.growthRatePct)})</span></td>
        <td class="tabular-nums" data-label="RMD floor &amp; IRS rule">${escapeHtml(row.rmdFormula)}<span class="trace-sub"><a href="${row.rmdUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(row.rmdCitation)}</a>${row.penaltyReliefYear ? ' · <a href="https://www.irs.gov/forms-pubs/about-form-5329" target="_blank" rel="noopener noreferrer">Notices 2022-53/2023-54/2024-35</a>' : ''}</span></td>
        <td class="tabular-nums" data-label="Taxable base">${fmt(row.taxableBase)}<span class="trace-sub"><a href="${row.bracketsUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(row.stdDedCitation)}</a></span></td>
        <td class="tabular-nums" data-label="Smoothed w/d → tax">${fmt(row.optWithdrawal)} &rarr; <strong>${fmt(row.optTotalTax)}</strong><span class="trace-sub">Fed ${fmt(row.optFederalTax)} + State ${fmt(row.optStateTax)} · ${row.optTopBracket}% top</span></td>
        <td class="tabular-nums" data-label="Net payout &amp; end bal.">${fmt(row.optNetDistribution)} net<span class="trace-sub">End bal.: ${fmt(row.optEndingBalance)}</span></td>
      </tr>
    `).join('');
  }

  function renderUncertaintyCard(contract) {
    const card = document.getElementById('inherited-uncertainty-card');
    if (!card) return;
    const u = contract.uncertainty;
    if (!u || !u.hasUncertainty) {
      card.hidden = true;
      return;
    }

    card.hidden = false;
    const badge = document.getElementById('uncertainty-badge');
    const title = document.getElementById('uncertainty-title');
    const msg = document.getElementById('uncertainty-message');
    const reasonsList = document.getElementById('uncertainty-reasons-list');
    const verifyBox = document.getElementById('uncertainty-verify-box');
    const stepsList = document.getElementById('uncertainty-steps-list');
    const branchGrid = document.getElementById('uncertainty-branches-grid');
    const btnPreview = document.getElementById('btn-preview-conditional');
    const btnExitPreview = document.getElementById('btn-exit-conditional');

    if (badge) {
      badge.textContent = contract.status === 'uncertain_dual_branch'
        ? 'Two Valid Scenarios'
        : (contract.status === 'uncertain_conditional' ? 'Conditional Preview' : 'Needs Verification');
    }
    if (title) {
      title.textContent = contract.status === 'uncertain_dual_branch'
        ? 'RBD status unknown — comparing both valid IRS branches'
        : (contract.status === 'uncertain_conditional'
          ? 'Conditional Traditional-NEDB preview (verify before acting)'
          : contract.reasonTitle || 'Required scenario details are unknown');
    }
    if (msg) msg.textContent = contract.reasonMessage;

    if (reasonsList) {
      reasonsList.hidden = !u.blockingReasons.length;
      reasonsList.innerHTML = u.blockingReasons.map(r => `<li>${escapeHtml(r)}</li>`).join('');
    }
    if (verifyBox && stepsList) {
      verifyBox.hidden = !u.verificationSteps.length;
      stepsList.innerHTML = u.verificationSteps.map(s => `<li>${escapeHtml(s)}</li>`).join('');
    }
    if (btnPreview) btnPreview.hidden = !(contract.status === 'uncertain_blocked');
    if (btnExitPreview) btnExitPreview.hidden = !(contract.status === 'uncertain_conditional');

    if (branchGrid) {
      if (u.dualRbdBranches && contract.branches) {
        branchGrid.hidden = false;
        const bBefore = contract.branches.beforeRbd;
        const bAfter = contract.branches.afterRbd;
        branchGrid.innerHTML = [bBefore, bAfter].map(br => {
          const isAct = contract.activeBranchKey === br.key;
          const t = br.comparison.totals;
          const yr1Rmd = br.result.scenario1.schedule[0].minRMD;
          return `
            <button type="button" class="branch-card${isAct ? ' active' : ''}" data-select-branch="${br.key}" aria-pressed="${isAct ? 'true' : 'false'}">
              <span class="branch-card-title">${escapeHtml(br.label)}${isAct ? ' · Active' : ''}</span>
              <span class="branch-card-meta">Yr 1 min RMD: ${fmt(yr1Rmd)}</span>
              <span class="branch-card-meta">Projected tax: ${fmt(t.optTotalTax)} (alt ${fmt(t.altTotalTax)})</span>
              <span class="branch-card-meta">Est. net proceeds: ${fmt(t.optNetAfterTax)} (alt ${fmt(t.altNetAfterTax)})</span>
            </button>
          `;
        }).join('');
        branchGrid.querySelectorAll('[data-select-branch]').forEach(btn => {
          btn.addEventListener('click', () => {
            activeBranchKey = btn.dataset.selectBranch === 'beforeRbd' ? 'beforeRbd' : 'afterRbd';
            lastEditedLabel = `Active RBD branch (${activeBranchKey === 'beforeRbd' ? 'Before RBD' : 'On/after RBD'})`;
            renderInherited(true);
          });
        });
      } else {
        branchGrid.hidden = true;
        branchGrid.innerHTML = '';
      }
    }
  }

  // -----------------------------------------------------------------
  // RENDER 1: INHERITED IRA (SINGLE IMMUTABLE `activeContract` SOURCE)
  // -----------------------------------------------------------------
  function renderInherited(force = false) {
    if (!document.getElementById('input-balance')) return;
    syncYearOfDeathNote();
    syncDeathTimingUi();
    syncCustomStateVisibility();

    const raw = readRawInheritedParams();
    const memoKey = JSON.stringify(raw);
    if (!force && memoKey === lastInheritedKey && activeContract) return;
    lastInheritedKey = memoKey;

    const contract = evaluateInheritedScenarioContract(raw);
    activeContract = contract;
    const cfg = contract.taxYearConfig;

    // Inline death-year warning
    const dyError = contract.errors.find(e => e.field === 'ownerDeathYear');
    const dyWarn = document.getElementById('death-year-warning');
    if (dyWarn) {
      dyWarn.hidden = !dyError;
      if (dyError) dyWarn.textContent = dyError.message;
    }

    renderSetupReviewChecklist(raw, contract);
    renderUncertaintyCard(contract);

    const unsupportedCard = document.getElementById('inherited-unsupported-card');
    const supportedWrap = document.getElementById('inherited-supported-results');
    const valBanner = document.getElementById('inherited-validation-banner');

    if (contract.status === 'unsupported') {
      if (unsupportedCard) {
        unsupportedCard.hidden = false;
        setText('unsupported-scope-title', contract.reasonTitle);
        setText('unsupported-scope-reason', contract.reasonMessage);
        setText('unsupported-scope-authority', contract.authority);
      }
      if (supportedWrap) supportedWrap.hidden = true;
      if (valBanner) valBanner.hidden = true;
      if (printReportHost) printReportHost.innerHTML = '';
      setExportsDisabled(true);
      setText('mobile-summary-text', 'Outside supported scope — see notice below');
      lastInheritedResult = null;
      lastComparison = null;
      return;
    }

    if (unsupportedCard) unsupportedCard.hidden = true;

    if (contract.status === 'uncertain_blocked') {
      if (supportedWrap) supportedWrap.hidden = true;
      if (valBanner) valBanner.hidden = true;
      if (printReportHost) printReportHost.innerHTML = '';
      setExportsDisabled(true);
      setText('mobile-summary-text', 'Additional facts needed — see verification card');
      lastInheritedResult = null;
      lastComparison = null;
      return;
    }

    if (contract.status === 'invalid') {
      if (supportedWrap) supportedWrap.hidden = true;
      if (valBanner) {
        valBanner.hidden = false;
        valBanner.textContent = `Check assumptions: ${contract.errors.map(e => e.message).join(' ')}`;
      }
      if (printReportHost) printReportHost.innerHTML = '';
      setExportsDisabled(true);
      setText('mobile-summary-text', 'Fix highlighted input error to update figures');
      lastInheritedResult = null;
      lastComparison = null;
      return;
    }

    if (supportedWrap) supportedWrap.hidden = false;
    if (valBanner) { valBanner.hidden = true; valBanner.textContent = ''; }
    setExportsDisabled(false);

    const res = contract.primaryResult;
    const comp = contract.primaryComparison;
    lastInheritedResult = res;
    lastComparison = comp;

    const a = comp.sharedAssumptions;
    const t = comp.totals;
    const altMeta = comp.alternativeMeta;

    updateAssumptionsSummaryChips(a, res.stateRate, cfg);
    renderCompactAssumptionsSummary(contract);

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

    const badgeSuffix = contract.status === 'uncertain_conditional'
      ? ' · Conditional Preview'
      : (contract.status === 'uncertain_dual_branch'
        ? (contract.activeBranchKey === 'beforeRbd' ? ' · Branch: Before RBD' : ' · Branch: On/After RBD')
        : '');

    // Clearly Separated Scorecard: Projected Tax | Estimated Net Proceeds | Assumed Investment Growth
    setText('hero-plan-badge', `Tax Year ${comp.taxYear}${badgeSuffix} · Frozen-Bracket Illustration · Not Advice`);
    setText('hero-total-tax', `${fmt(t.optTotalTax)} (${fmtPct(t.optEffectiveRate)})`);
    setText('hero-total-tax-sub', `Alt: ${fmt(t.altTotalTax)} (${fmtPct(t.altEffectiveRate)}) · Diff: ${fmtSigned(t.taxDiff)}`);
    setText('hero-net-total', fmt(t.optNetAfterTax));
    setText('hero-net-sub', `Alt: ${fmt(t.altNetAfterTax)} · Diff: ${fmtSigned(t.netAfterTaxDiff)} (uninvested)`);
    setText('hero-total-growth', fmt(t.optTotalGrowth));
    setText('hero-growth-sub', `Alt: ${fmt(t.altTotalGrowth)} at ${fmtPct(a.annualGrowthRate)}/yr (assumption)`);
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

    // Neutral Tradeoff Narrative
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
        `<strong>Tradeoff summary (${comp.taxYear} rules, unindexed):</strong> Compared to <strong>${escapeHtml(altMeta.shortName)}</strong>, Tax-bracket smoothing models ${taxClause}, ${netClause}, and ${fmt(t.optTotalGrowth)} vs. ${fmt(t.altTotalGrowth)} in assumed compounding growth at ${fmtPct(a.annualGrowthRate)}/yr. Lower total tax does not automatically mean higher nominal wealth when positive growth compounds longer inside the deferred account.`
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

    // Chart (always reset tooltip so rapid switches never leave stale figures)
    setText('chart-comparison-title', `Annual withdrawals: Bracket smoothing vs. ${altMeta.shortName}`);
    setText('chart-legend-alt', altMeta.shortName);
    setText('comparison-shared-hint', `Identical balance, growth, Tax Year ${comp.taxYear}, income & state assumptions`);
    const chartTooltip = document.getElementById('chart-interactive-tooltip');
    if (chartTooltip) {
      chartTooltip.innerHTML = '<span class="cit-prompt">Hover, tap, or use Tab / Arrow keys on a year bar to compare withdrawals, balances, and estimated taxes.</span>';
    }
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
          <th scope="row"><strong>Yr ${r.year} (${r.calendarYear})</strong> <span class="sub-age">Age ${r.age}</span>${r.minRMD > 0 && r.year < 10 ? `<span class="rmd-tag" title="Mandatory IRS Table I minimum: ${fmt(r.minRMD)} (divisor ${r.rmdDivisor})">RMD</span>` : ''}${r.penaltyReliefYear ? '<span class="rmd-tag" title="Transitional excise penalty relief (IRS Notices 2022-53, 2023-54, 2024-35)">2021–24 relief</span>' : ''}</th>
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
            ${r.year === 10 ? '<span class="myc-tag-bomb">Final year</span>' : (r.minRMD > 0 ? `<span class="myc-tag-rmd">Min RMD ${fmt(r.minRMD)}${r.penaltyReliefYear ? ' · IRS 2021–24 relief' : ''}</span>` : '')}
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

    renderCalculationTrace(contract);
    setText('inh-rounding-note', contract.roundingDisclosure.summaryText);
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
    if (!activeContract || !activeContract.hasProjections) return;
    const csv = buildContractCsv(activeContract, { includeTimeAdjusted: showTimeAdjusted });
    if (!csv) return;
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `inherited-ira-comparison-${activeContract.taxYear}.csv`;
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
    const memoKey = JSON.stringify(raw);
    if (!force && memoKey === lastRvtKey && activeRvtContract) return;
    lastRvtKey = memoKey;

    const contract = evaluateRothVsTradContract(raw);
    activeRvtContract = contract;
    const cfg = contract.taxYearConfig;

    const maxBtn = document.getElementById('btn-rvt-use-max');
    if (maxBtn) {
      const ageNum = parseFinite(raw.currentAge, 35);
      const limit = getIraLimit(ageNum, activeTaxYear);
      maxBtn.textContent = `Use ${activeTaxYear} max (${fmt(limit)}${ageNum >= 50 ? ' w/ catch-up' : ''})`;
      maxBtn.dataset.maxLimit = String(limit);
    }

    const unsupported = document.getElementById('rvt-unsupported-card');
    const supported = document.getElementById('rvt-supported-results');

    if (!contract.hasProjections) {
      if (unsupported) {
        unsupported.hidden = false;
        setText('rvt-unsupported-title', 'Comparison paused — check inputs or eligibility');
        setText('rvt-unsupported-reason', contract.errors.map(e => e.message).join(' '));
      }
      if (supported) supported.hidden = true;
      return;
    }

    if (unsupported) unsupported.hidden = true;
    if (supported) supported.hidden = false;

    const warnBanner = document.getElementById('rvt-warning-banner');
    if (warnBanner) {
      if (contract.warnings.length > 0) {
        warnBanner.hidden = false;
        warnBanner.textContent = contract.warnings.map(w => w.message).join(' ');
      } else {
        warnBanner.hidden = true;
        warnBanner.textContent = '';
      }
    }

    const res = contract.result;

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

    const rvtTooltip = document.getElementById('rvt-chart-tooltip');
    if (rvtTooltip) {
      rvtTooltip.innerHTML = '<span class="cit-prompt">Hover, tap, or tab to a milestone marker to inspect Roth vs. Traditional balances.</span>';
    }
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
          <td class="tabular-nums" data-label="Contribution">${fmt(r.contribution)}</td>
          <td class="tabular-nums" data-label="Gross IRA">${fmt(r.grossBalance)}</td>
          <td class="col-optimized tabular-nums" data-label="Roth after-tax">${fmt(r.rothAfterTax)}</td>
          <td class="tabular-nums" data-label="Trad. + side fund">${fmt(r.tradAfterTaxWithSideFund)}</td>
        </tr>
      `).join('');
    }
    setText('rvt-rounding-note', contract.roundingDisclosure.summaryText);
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
    const memoKey = JSON.stringify(raw);
    if (!force && memoKey === lastRmdKey && activeRmdContract) return;
    lastRmdKey = memoKey;

    const contract = evaluateRmdContract(raw);
    activeRmdContract = contract;

    const unsupported = document.getElementById('rmd-unsupported-card');
    const supported = document.getElementById('rmd-supported-results');

    if (!contract.hasProjections) {
      if (unsupported) {
        unsupported.hidden = false;
        const title = contract.code === 'rmd_not_yet_required'
          ? 'Mandatory RMD has not started yet'
          : contract.code === 'unsupported_table_ii_spouse'
            ? 'Joint Life Table II (younger spouse) not modeled here'
            : contract.code === 'unsupported_inherited_rmd'
              ? 'Use the Inherited IRA calculator for beneficiary RMDs'
              : 'Check RMD input values';
        setText('rmd-unsupported-title', title);
        setText('rmd-unsupported-reason', contract.errors.map(e => e.message).join(' '));
      }
      if (supported) supported.hidden = true;
      return;
    }

    if (unsupported) unsupported.hidden = true;
    if (supported) supported.hidden = false;

    const res = contract.result;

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

    const rmdTooltip = document.getElementById('rmd-chart-tooltip');
    if (rmdTooltip) {
      rmdTooltip.innerHTML = '<span class="cit-prompt">Hover, tap, or tab to a year bar to inspect the required distribution and tax estimate.</span>';
    }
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
          <td class="tabular-nums" data-label="Start balance">${fmt(row.startingBalance)}</td>
          <td class="tabular-nums" data-label="IRS factor">${row.divisor.toFixed(1)}</td>
          <td class="col-optimized tabular-nums" data-label="Required RMD">${fmt(row.rmd)}</td>
          <td class="tabular-nums" data-label="Est. tax">${fmt(row.tax)}</td>
          <td class="tabular-nums" data-label="End balance">${fmt(row.endingBalance)}</td>
        </tr>
      `).join('');
    }
    setText('rmd-rounding-note', contract.roundingDisclosure.summaryText);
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
    const contract = activeContract;
    const host = ensurePrintHost();
    if (!contract || !contract.hasProjections || !contract.primaryResult || !contract.primaryComparison) {
      host.innerHTML = '';
      return;
    }
    const res = contract.primaryResult;
    const comp = contract.primaryComparison;

    const a = comp.sharedAssumptions;
    const t = comp.totals;
    const cfg = comp.taxYearConfig;
    const altMeta = comp.alternativeMeta;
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
          <div class="pr-label">Projected 10-yr tax (Smoothed vs. ${escapeHtml(altMeta.shortName)})</div>
          <div class="pr-savings">${fmt(t.optTotalTax)} vs. ${fmt(t.altTotalTax)}</div>
          <p class="pr-sub">Tax diff: <strong>${fmtSigned(t.taxDiff)}</strong> · Estimated net diff: <strong>${fmtSigned(t.netAfterTaxDiff)}</strong> · Assumed growth: <strong>${fmt(t.optTotalGrowth)} vs. ${fmt(t.altTotalGrowth)}</strong> (illustrative, not guaranteed).</p>
          ${activeContract?.uncertainty?.hasUncertainty ? `<p class="pr-sub"><strong>Uncertainty disclosure:</strong> ${escapeHtml(activeContract.reasonMessage)}</p>` : ''}
        </div>
        <div class="pr-kpi-row">
          <div class="pr-kpi">
            <span class="pr-label">Effective tax rate</span>
            <strong>${fmtPct(t.optEffectiveRate)} vs ${fmtPct(t.altEffectiveRate)}</strong>
            Smoothed vs. ${escapeHtml(altMeta.shortName)}
          </div>
          <div class="pr-kpi">
            <span class="pr-label">Estimated net proceeds</span>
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
    if (data.accountType !== undefined) setRadioGroup('account_type', data.accountType);
    if (data.beneficiaryClass !== undefined) setVal('input-beneficiary-category', data.beneficiaryClass);
    if (data.deathTiming !== undefined) setRadioGroup('death_timing', data.deathTiming);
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
      'input-beneficiary-category': 'Beneficiary relationship / category',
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
        if (id === 'input-beneficiary-category') allowConditionalPreview = false;
        lastEditedLabel = label;
        renderInherited();
      });
    });

    // Guided 5-step stepper wiring
    syncSetupSteps();
    const stepBtns = Array.from(document.querySelectorAll('#setup-stepper .setup-step-btn'));
    stepBtns.forEach((btn, idx) => {
      btn.addEventListener('click', () => goToSetupStep(Number(btn.dataset.gotoStep), false));
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          const next = e.key === 'ArrowRight'
            ? stepBtns[(idx + 1) % stepBtns.length]
            : stepBtns[(idx - 1 + stepBtns.length) % stepBtns.length];
          next.focus();
          goToSetupStep(Number(next.dataset.gotoStep), false);
        }
      });
    });
    const modeToggle = document.getElementById('btn-setup-mode-toggle');
    if (modeToggle) {
      modeToggle.addEventListener('click', () => {
        setupMode = setupMode === 'guided' ? 'all' : 'guided';
        syncSetupSteps();
      });
    }
    const prevStepBtn = document.getElementById('btn-step-prev');
    const nextStepBtn = document.getElementById('btn-step-next');
    if (prevStepBtn) prevStepBtn.addEventListener('click', () => goToSetupStep(currentSetupStep - 1, true));
    if (nextStepBtn) nextStepBtn.addEventListener('click', () => goToSetupStep(currentSetupStep + 1, true));

    const editSummaryBtn = document.getElementById('btn-edit-setup-summary');
    if (editSummaryBtn) editSummaryBtn.addEventListener('click', () => {
      goToSetupStep(1, true);
      document.getElementById('inh-input-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    const jumpUncertainBtn = document.getElementById('btn-jump-uncertain-step');
    if (jumpUncertainBtn) jumpUncertainBtn.addEventListener('click', () => {
      const raw = readRawInheritedParams();
      const target = raw.accountType === 'unknown' ? 1 : (raw.beneficiaryClass === 'unknown' ? 2 : 3);
      goToSetupStep(target, true);
    });

    const previewCondBtn = document.getElementById('btn-preview-conditional');
    const exitCondBtn = document.getElementById('btn-exit-conditional');
    if (previewCondBtn) previewCondBtn.addEventListener('click', () => {
      allowConditionalPreview = true;
      lastEditedLabel = 'Conditional preview enabled (verify facts)';
      renderInherited(true);
    });
    if (exitCondBtn) exitCondBtn.addEventListener('click', () => {
      allowConditionalPreview = false;
      lastEditedLabel = 'Conditional preview hidden';
      renderInherited(true);
    });

    // Optional exact DOB 10-year age-gap checker
    ['input-gap-owner-dob', 'input-gap-ben-dob'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', updateAgeGapHelper);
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
        if (radio.name === 'setup_tax_year') {
          activeTaxYear = Number(radio.value) === 2027 ? 2027 : 2026;
          syncTaxYearUi();
          lastEditedLabel = `Tax rule year (${activeTaxYear} IRS rules)`;
        } else if (radio.name === 'account_type') {
          allowConditionalPreview = false;
          lastEditedLabel = 'Inherited account type';
        } else if (radio.name === 'death_timing') {
          allowConditionalPreview = false;
          lastEditedLabel = 'Owner death timing';
        } else {
          lastEditedLabel = radio.name === 'filing_status'
            ? 'Filing status'
            : (radio.name === 'income_type' ? 'Income basis' : 'Owner RBD status');
        }
        renderInherited(true);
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
        allowConditionalPreview = false;
        activeBranchKey = 'afterRbd';
        if (taToggle) taToggle.checked = false;
        if (taInputs) taInputs.hidden = true;
        ['input-owner-birth-date', 'input-owner-death-date', 'input-gap-owner-dob', 'input-gap-ben-dob'].forEach(clearVal);
        ['rbd-date-classification-note', 'age-gap-classification-note'].forEach(id => {
          const el = document.getElementById(id);
          if (el) { el.hidden = true; el.textContent = ''; }
        });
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
        allowConditionalPreview = false;
        setRadioGroup('account_type', 'traditional_inherited');
        setVal('input-beneficiary-category', 'non_eligible_designated_beneficiary');
        setRadioGroup('death_timing', 'known_2020_plus');
        clearVal('input-gap-owner-dob');
        clearVal('input-gap-ben-dob');
        clearVal('input-owner-birth-date');
        clearVal('input-owner-death-date');
        const agNote = document.getElementById('age-gap-classification-note');
        if (agNote) { agNote.hidden = true; agNote.textContent = ''; }
        const rbdNote = document.getElementById('rbd-date-classification-note');
        if (rbdNote) { rbdNote.hidden = true; rbdNote.textContent = ''; }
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
        goToSetupStep(1, false);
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
      if (window.matchMedia) {
        const mq = window.matchMedia('(max-width: 640px)');
        const onMq = (e) => setViewMode(e.matches ? 'cards' : 'table');
        if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onMq);
        else if (typeof mq.addListener === 'function') mq.addListener(onMq);
      }
    }

    // Print & Local CSV exports (strictly driven by immutable activeContract)
    const printBtn = document.getElementById('btn-print-report');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        if (!activeContract || !activeContract.hasProjections) return;
        buildPrintReport();
        window.print();
      });
    }
    window.addEventListener('beforeprint', () => {
      buildPrintReport();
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
