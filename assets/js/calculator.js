/**
 * IRACALCULATOR — 3-in-1 Interactive Suite Controller
 * 1. Inherited IRA (10-Year Rule Side-by-Side Comparison & Local CSV/Print Export)
 * 2. Roth vs. Traditional IRA Growth (2026 IRS Limits: $7,500 / $8,600)
 * 3. RMD Calculator (Age 73+, IRS Pub 590-B Table III)
 *
 * Privacy guarantee:
 * - Zero network requests for financial inputs or results.
 * - Zero balance-containing share URLs (any incoming URL parameters are scrubbed).
 * - Print summary and CSV export run 100% locally in browser memory.
 *
 * Pure tax math & IRS tables live in ./tax-data.js (unit-tested in Node).
 */

import {
  TAX_YEAR,
  STATE_TAX_LIST,
  STATE_TAX_LABELS,
  FILING_STATUS_LABELS,
  STANDARD_DEDUCTION_2026,
  IRA_LIMITS_2026,
  DEFAULT_INHERITED_PARAMS,
  ALTERNATIVE_DEFINITIONS,
  parseFinite,
  validateInheritedAssumptions,
  describeModifiedInputs,
  getIraLimit2026,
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

  // Default UI state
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
    incomeGrowth: DEFAULT_INHERITED_PARAMS.incomeGrowthRate
  };

  let activeSuite = 'inherited'; // 'inherited' | 'roth-vs-trad' | 'rmd'
  let selectedAlternativeKey = 1; // 1 = Defer to Year 10 (default), 2 = Equal annual (1/N)
  let activeMobileTab = 'inputs';
  let lastEditedLabel = null;
  let lastInheritedResult = null;
  let lastComparison = null;
  let printReportHost = null;
  let lastAnimatedDiff = 0;
  let savingsAnimFrame = null;
  let pendingUpdate = false;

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

  function prefersReducedMotion() {
    return !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function animateSignedValue(elId, targetValue) {
    const el = document.getElementById(elId);
    if (!el) return;

    if (savingsAnimFrame) {
      cancelAnimationFrame(savingsAnimFrame);
      savingsAnimFrame = null;
    }

    const startValue = lastAnimatedDiff;
    const diff = targetValue - startValue;
    lastAnimatedDiff = targetValue;

    if (prefersReducedMotion() || diff === 0 || typeof requestAnimationFrame !== 'function') {
      el.textContent = fmt(targetValue);
      return;
    }

    const duration = 260;
    const startTime = performance.now();

    function step(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const ease = 1 - Math.pow(1 - progress, 3);
      el.textContent = fmt(Math.round(startValue + diff * ease));
      if (progress < 1) {
        savingsAnimFrame = requestAnimationFrame(step);
      } else {
        el.textContent = fmt(targetValue);
        savingsAnimFrame = null;
      }
    }
    savingsAnimFrame = requestAnimationFrame(step);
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
      incomeGrowthRate: getElValue('input-income-growth', INH_DEFAULTS.incomeGrowth)
    };
  }

  function readRvtParams() {
    return {
      currentBalance: Math.max(0, parseFinite(getElValue('rvt-balance'), 25000)),
      annualContribution: Math.max(0, parseFinite(getElValue('rvt-contribution'), 7500)),
      currentAge: Math.max(18, Math.min(80, Math.round(parseFinite(getElValue('rvt-age'), 35)))),
      retirementAge: Math.max(20, Math.min(90, Math.round(parseFinite(getElValue('rvt-ret-age'), 65)))),
      annualReturn: Math.max(-30, Math.min(30, parseFinite(getElValue('rvt-return'), 7.0))),
      currentTaxRate: Math.max(0, Math.min(50, parseFinite(getElValue('rvt-cur-rate'), 22))),
      retirementTaxRate: Math.max(0, Math.min(50, parseFinite(getElValue('rvt-ret-rate'), 15))),
      stateTaxRate: Math.max(0, Math.min(20, parseFinite(getElValue('rvt-state-rate'), 5.0)))
    };
  }

  function readRmdParams() {
    return {
      priorBalance: Math.max(0, parseFinite(getElValue('rmd-balance'), 500000)),
      currentAge: Math.max(72, Math.min(120, Math.round(parseFinite(getElValue('rmd-age'), 73)))),
      annualReturn: Math.max(-30, Math.min(30, parseFinite(getElValue('rmd-return'), 5.0))),
      taxRate: Math.max(0, Math.min(55, parseFinite(getElValue('rmd-tax-rate'), 22)))
    };
  }

  // -----------------------------------------------------------------
  // PRIVACY-SAFE NAVIGATION HYDRATION (NEVER READS BALANCE/INCOME FROM URL)
  // Scrubs any query or key=value hash parameters from the address bar.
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

    // Non-financial navigation hints only (intentionally ignores bal/inc/contrib/tax params)
    if (params.size > 0) {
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
          if (Number.isFinite(age) && age >= 72 && age <= 105) setVal('rmd-age', String(age));
        }
      }

      // Always scrub ?query or #key=value parameters out of window.location immediately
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
  // SUITE TAB SWITCHING (Inherited | Roth vs. Traditional | RMD)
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

    const mobileTabsWrap = document.getElementById('calc-tabs-bar');
    if (mobileTabsWrap) {
      mobileTabsWrap.classList.toggle('suite-hidden', suiteKey !== 'inherited');
    }

    if (suiteKey === 'inherited') {
      applyMobileTab(activeMobileTab, false);
      renderInherited();
    } else if (suiteKey === 'roth-vs-trad') {
      renderRothVsTrad();
    } else if (suiteKey === 'rmd') {
      renderRmd();
    }
  }

  // -----------------------------------------------------------------
  // RESTRAINED SVG COMPARISON CHART (Smoothed vs. Selected Alternative)
  // -----------------------------------------------------------------
  function renderComparisonChartSvg(comp, idSuffix = '') {
    const rows = comp.rows;
    const altShort = comp.alternativeMeta.shortName;
    const maxVal = Math.max(
      ...rows.map(r => Math.max(r.optWithdrawal, r.altWithdrawal)),
      0
    );

    const gradOptId = `barGradOpt${idSuffix}`;
    const gradAltId = `barGradAlt${idSuffix}`;

    const width = 660;
    const height = 246;
    const padLeft = 52;
    const padRight = 18;
    const padTop = 28;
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
          <rect x="${xGroup}" y="${yOpt}" width="${barWidth}" height="${hOpt}" rx="2.5" fill="url(#${gradOptId})" class="chart-bar"></rect>
          <rect x="${xGroup + barWidth + 3}" y="${yAlt}" width="${barWidth}" height="${hAlt}" rx="2.5" fill="url(#${gradAltId})" class="chart-bar"></rect>
          <text x="${xGroup + barWidth + 1.5}" y="${baselineY + 18}" font-size="11" font-weight="600" text-anchor="middle" class="chart-axis-label">Y${r.year}</text>
        </g>
      `;
    }

    const emptyNotice = maxVal === 0
      ? `<text x="${padLeft + chartW / 2}" y="${baselineY - chartH * 0.45}" font-size="12" text-anchor="middle" class="chart-axis-label">$0 balance — no withdrawals projected across Years 1–10</text>`
      : '';

    return `
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" width="100%" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="10-Year Withdrawal Comparison: Bracket smoothing vs. ${escapeHtml(altShort)}">
        <defs>
          <linearGradient id="${gradOptId}" class="grad-opt" x1="0" y1="0" x2="0" y2="1">
            <stop class="stop-a" offset="0%" stop-color="#1B7A5C"/>
            <stop class="stop-b" offset="100%" stop-color="#0C5B45"/>
          </linearGradient>
          <linearGradient id="${gradAltId}" class="grad-alt" x1="0" y1="0" x2="0" y2="1">
            <stop class="stop-a" offset="0%" stop-color="#878176"/>
            <stop class="stop-b" offset="100%" stop-color="#6B655B"/>
          </linearGradient>
        </defs>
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
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          showDetails(g);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          groups[(idx + 1) % groups.length].focus();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          groups[(idx - 1 + groups.length) % groups.length].focus();
        } else if (e.key === 'Home') {
          e.preventDefault();
          groups[0].focus();
        } else if (e.key === 'End') {
          e.preventDefault();
          groups[groups.length - 1].focus();
        }
      });
    });
  }

  function updateAssumptionsSummaryChips(params, stateRate) {
    const chipsEl = document.getElementById('advanced-summary-chips');
    if (chipsEl) {
      const stateLabel = params.stateRateKey === 'CUSTOM'
        ? `Custom ${fmtPct(stateRate * 100, 1)}`
        : (stateRate === 0 ? `${params.stateRateKey === 'NONE' ? '0% state' : params.stateRateKey + ' 0%'}` : `${fmtPct(stateRate * 100, 1)} state`);
      chipsEl.textContent = `Death ${params.ownerDeathYear} · ${fmtPct(params.annualGrowthRate)} return · ${stateLabel} · Age ${params.beneficiaryAge}`;
    }

    const stdDed = STANDARD_DEDUCTION_2026[params.filingStatus] ?? STANDARD_DEDUCTION_2026.married;
    const helpEl = document.getElementById('help-income');
    if (helpEl) {
      helpEl.textContent = params.incomeType === 'gross'
        ? `We subtract the 2026 ${FILING_STATUS_LABELS[params.filingStatus]} standard deduction (${fmt(stdDed)}) automatically.`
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
  // RENDER 1: INHERITED IRA SIDE-BY-SIDE COMPARISON
  // -----------------------------------------------------------------
  function renderInherited() {
    if (!document.getElementById('input-balance')) return;
    const raw = readRawInheritedParams();
    syncCustomStateVisibility();

    const validation = validateInheritedAssumptions(raw);
    const scopeInfo = SCOPE_MAP[raw.scopeKey] || SCOPE_MAP.nedb_traditional;

    // Death year inline warning inside Customize assumptions
    const dyError = validation.errors.find(e => e.field === 'ownerDeathYear');
    const dyWarn = document.getElementById('death-year-warning');
    if (dyWarn) {
      dyWarn.hidden = !dyError;
      if (dyError) dyWarn.textContent = dyError.message;
    }

    const unsupportedCard = document.getElementById('inherited-unsupported-card');
    const supportedWrap = document.getElementById('inherited-supported-results');

    // Guard unsupported beneficiary/account/death-year cases
    if (!validation.supported) {
      if (unsupportedCard) {
        unsupportedCard.hidden = false;
        const isDateScope = validation.scope.code === 'unsupported_pre_secure_act' || validation.scope.code === 'future_death_date';
        setText(
          'unsupported-scope-title',
          isDateScope
            ? 'Owner death year is outside the SECURE Act 10-year window'
            : (scopeInfo.title || 'Scenario not supported by this 10-year optimizer')
        );
        setText('unsupported-scope-reason', validation.scope.reason || scopeInfo.reason || 'This scenario follows different IRS distribution rules.');
        setText(
          'unsupported-scope-authority',
          isDateScope
            ? 'Authority: Pre-SECURE Act IRC § 401(a)(9)(B)(iii) (2019 & earlier deaths) or post-2026 tax years not yet enacted.'
            : (scopeInfo.authority || 'See our dated rule matrix in Methodology.')
        );
      }
      if (supportedWrap) supportedWrap.hidden = true;
      setExportsDisabled(true);
      setText('tab-savings-badge', 'Out of scope');
      lastInheritedResult = null;
      lastComparison = null;
      return;
    }

    if (unsupportedCard) unsupportedCard.hidden = true;
    if (supportedWrap) supportedWrap.hidden = false;

    // Display inline validation banner when numeric assumptions are invalid/out-of-range
    const valBanner = document.getElementById('inherited-validation-banner');
    if (valBanner) {
      if (validation.errors.length > 0) {
        valBanner.hidden = false;
        valBanner.innerHTML = `<strong>Check assumptions:</strong> ${validation.errors.map(e => escapeHtml(e.message)).join(' ')}`;
        setExportsDisabled(true);
      } else {
        valBanner.hidden = true;
        valBanner.innerHTML = '';
        setExportsDisabled(false);
      }
    }

    // Build simulation with validated values (or stop recalculation on invalid entries)
    if (validation.errors.length > 0) {
      return;
    }

    const res = runInheritedSimulation({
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
      incomeGrowthRate: Number(raw.incomeGrowthRate)
    });

    const comp = buildScenarioComparison(res, selectedAlternativeKey);
    lastInheritedResult = res;
    lastComparison = comp;

    const a = comp.sharedAssumptions;
    const t = comp.totals;
    const altMeta = comp.alternativeMeta;

    updateAssumptionsSummaryChips(a, res.stateRate);

    // Sync quick-scenario pills
    document.querySelectorAll('.btn-preset[data-balance]').forEach(btn => {
      const b = parseFloat(btn.dataset.balance);
      const inc = btn.dataset.income ? parseFloat(btn.dataset.income) : null;
      btn.classList.toggle('active', b === a.balance && (inc === null || inc === a.baseIncome));
    });

    // Alternative picker state
    document.querySelectorAll('.btn-alt-choice').forEach(btn => {
      const isActive = Number(btn.dataset.alt) === selectedAlternativeKey;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });

    // Hero Comparison Card
    setText('hero-plan-badge', `Tax Year ${TAX_YEAR} Illustration · Not Financial Advice`);
    setText('hero-y1-withdrawal', fmt(comp.rows[0].optWithdrawal));
    setText('hero-y1-tax', `Alt: ${fmt(comp.rows[0].altWithdrawal)} · Est. ${comp.rows[0].calendarYear} tax: ${fmt(comp.rows[0].optTax)}`);
    animateSignedValue('display-savings', t.estimatedTaxReduction);
    setText('hero-net-total', fmt(t.optNetAfterTax));
    setText('hero-net-sub', `Alt: ${fmt(t.altNetAfterTax)} · Net diff: ${fmtSigned(t.netAfterTaxDiff)}`);

    // Mobile tab badge
    setText('tab-savings-badge', Math.abs(t.estimatedTaxReduction) < 1 ? '$0 diff' : `${fmtCompact(t.taxDiff)} tax`);

    // Clear, non-guaranteed hero explanation
    if (a.balance === 0) {
      setText(
        'savings-basis',
        `With a $0 starting balance, both Bracket smoothing and ${altMeta.shortName} project $0 withdrawals, $0 taxes, and $0 ending balances through December 31, ${a.finalDeadlineYear}.`
      );
    } else if (t.estimatedTaxReduction > 0.5) {
      setHTML(
        'savings-basis',
        `Under identical ${TAX_YEAR} assumptions, <strong>Bracket smoothing</strong> projects <strong>${fmt(t.estimatedTaxReduction)}</strong> lower total estimated tax than <strong>${escapeHtml(altMeta.shortName)}</strong> (${fmt(t.optTotalTax)} vs. ${fmt(t.altTotalTax)}; effective rate ${fmtPct(t.optEffectiveRate)} vs. ${fmtPct(t.altEffectiveRate)}). Net after-tax difference: <strong>${fmtSigned(t.netAfterTaxDiff)}</strong>. Illustrative estimate — <strong>not guaranteed</strong>.`
      );
    } else if (t.estimatedTaxReduction < -0.5) {
      setHTML(
        'savings-basis',
        `Under identical ${TAX_YEAR} assumptions, <strong>Bracket smoothing</strong> projects <strong>${fmt(Math.abs(t.estimatedTaxReduction))}</strong> higher nominal tax than <strong>${escapeHtml(altMeta.shortName)}</strong> (effective rate ${fmtPct(t.optEffectiveRate)} vs. ${fmtPct(t.altEffectiveRate)}), with net after-tax proceeds of <strong>${fmt(t.optNetAfterTax)}</strong> vs. <strong>${fmt(t.altNetAfterTax)}</strong> (${fmtSigned(t.netAfterTaxDiff)}). Higher nominal tax can occur under negative returns or compounding differences — illustrative estimate, <strong>not guaranteed</strong>.`
      );
    } else {
      setHTML(
        'savings-basis',
        `Under identical ${TAX_YEAR} assumptions, <strong>Bracket smoothing</strong> and <strong>${escapeHtml(altMeta.shortName)}</strong> produce virtually identical withdrawals and estimated taxes through December 31, ${a.finalDeadlineYear}. Illustrative estimate — <strong>not guaranteed</strong>.`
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

    const compareNote = document.getElementById('comparison-note');
    if (compareNote) {
      compareNote.textContent = a.annualGrowthRate === 0
        ? `At 0% expected return, both strategies distribute the exact same ${fmt(a.balance)} gross dollars and differ only in tax timing.`
        : `Both strategies use the exact same starting balance, ${fmtPct(a.annualGrowthRate)} annual return, ${TAX_YEAR} tax brackets, income, and state rate. Because withdrawal timing alters compounding inside the tax-deferred account, total gross payouts differ (${fmt(t.optTotalWithdrawn)} vs. ${fmt(t.altTotalWithdrawn)}).`;
    }

    // Restrained Chart
    setText('chart-comparison-title', `Annual withdrawals: Bracket smoothing vs. ${altMeta.shortName}`);
    setText('chart-legend-alt', altMeta.shortName);
    const chartContainer = document.getElementById('chart-container');
    if (chartContainer) {
      chartContainer.innerHTML = renderComparisonChartSvg(comp);
      attachInheritedChartEvents();
    }

    // Accessible 8-Column Side-by-Side Table
    setText('schedule-active-label', `Annual comparison — Bracket smoothing vs. ${altMeta.shortName}`);
    setText(
      'schedule-table-caption',
      `Tax Year ${TAX_YEAR} side-by-side schedule comparing Bracket smoothing with ${altMeta.name} for a ${fmt(a.balance)} inherited Traditional IRA at ${fmtPct(a.annualGrowthRate)} annual return (${a.firstDistributionYear}–${a.finalDeadlineYear}). Both deplete to $0 in Year 10.`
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
          <th scope="row">Net after-tax proceeds</th>
          <td colspan="2" class="tabular-nums">Diff: ${fmtSigned(t.netAfterTaxDiff)}</td>
          <td colspan="2" class="tabular-nums">Year 10 tax: ${fmt(t.optYear10Tax)} vs. ${fmt(t.altYear10Tax)}</td>
          <td class="tabular-nums">${fmt(t.optNetAfterTax)}</td>
          <td class="tabular-nums">${fmt(t.altNetAfterTax)}</td>
          <td class="tabular-nums">${fmtSigned(t.netAfterTaxDiff)}</td>
        </tr>
      `;
    }

    // Responsive Side-by-Side Cards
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
            <div class="myc-stat">
              <span class="myc-stat-label">Smoothed withdrawal</span>
              <span class="myc-stat-value text-emerald tabular-nums">${fmt(r.optWithdrawal)}</span>
            </div>
            <div class="myc-stat">
              <span class="myc-stat-label">${escapeHtml(altMeta.shortName)} withdrawal</span>
              <span class="myc-stat-value tabular-nums">${fmt(r.altWithdrawal)}</span>
            </div>
            <div class="myc-stat">
              <span class="myc-stat-label">Smoothed end bal.</span>
              <span class="myc-stat-value tabular-nums">${fmt(r.optEndBalance)}</span>
            </div>
            <div class="myc-stat">
              <span class="myc-stat-label">Alt. end bal.</span>
              <span class="myc-stat-value tabular-nums">${fmt(r.altEndBalance)}</span>
            </div>
            <div class="myc-stat">
              <span class="myc-stat-label">Tax (Smoothed / Alt.)</span>
              <span class="myc-stat-value tabular-nums">${fmt(r.optTax)} / ${fmt(r.altTax)}</span>
            </div>
            <div class="myc-stat">
              <span class="myc-stat-label">Tax diff (Smoothed − Alt.)</span>
              <span class="myc-stat-value tabular-nums">${fmtSigned(r.taxDiff)}</span>
            </div>
          </div>
        </div>
      `).join('');
    }

    // Provenance, Modified Inputs, Official Sources & Unsupported Scope Panel
    renderProvenancePanel(res, comp);
  }

  function renderProvenancePanel(res, comp) {
    const el = document.getElementById('decade-takeaway');
    if (!el) return;
    const a = comp.sharedAssumptions;
    const modified = describeModifiedInputs(res.params, DEFAULT_INHERITED_PARAMS);
    const statePct = fmtPct(res.stateRate * 100, res.stateRate === 0 ? 0 : 1);

    const modifiedHtml = modified.length > 0
      ? `<ul class="modified-list">${modified.map(m => `<li><strong>${escapeHtml(m.label)}:</strong> ${escapeHtml(m.currentDisplay)} <span class="mod-default">(default ${escapeHtml(m.defaultDisplay)})</span></li>`).join('')}</ul>`
      : '<p class="modified-none">Using calculator default example assumptions. Adjust any field to compare your own figures locally.</p>';

    el.innerHTML = `
      <div class="provenance-grid">
        <div class="provenance-block" id="modified-inputs-box">
          <h4>Active &amp; modified inputs (Tax Year ${TAX_YEAR})</h4>
          ${lastEditedLabel ? `<p class="last-edited-note">Most recently updated: <strong>${escapeHtml(lastEditedLabel)}</strong></p>` : ''}
          ${modifiedHtml}
          <p class="provenance-shared">Both strategies share identical starting balance (${fmt(a.balance)}), ${fmtPct(a.annualGrowthRate)} annual return, ${escapeHtml(FILING_STATUS_LABELS[a.filingStatus])} filing status, ${a.incomeType === 'gross' ? `${fmt(a.stdDeduction)} standard deduction applied` : 'taxable income base'}, and flat ${statePct} state tax.</p>
        </div>

        <div class="provenance-block">
          <h4>Where these estimates come from</h4>
          <ul class="provenance-list">
            <li><strong>Balance &amp; RMD floor:</strong> Applies annual growth to the prior Dec 31 balance. When the owner died on/after RBD, Years 1–9 enforce IRS Pub 590-B Table I minimums (beneficiary age minus 1 each year). Both schedules deplete to <strong>$0</strong> by <strong>December 31, ${a.finalDeadlineYear}</strong>.</li>
            <li><strong>Incremental tax math:</strong> Computes <code>Tax(base + withdrawal) − Tax(base)</code> using ${TAX_YEAR} progressive federal brackets (held unindexed) plus flat ${statePct} state tax.</li>
            <li><strong>Comparison baseline:</strong> <em>Bracket smoothing</em> finds a level annual taxable-income cap and is compared directly against <em>${escapeHtml(comp.alternativeMeta.name)}</em>.</li>
          </ul>
        </div>

        <div class="provenance-block">
          <h4>Official tax-rule sources &amp; disclaimer</h4>
          <ul class="provenance-list">
            <li><a href="https://www.irs.gov/filing/federal-income-tax-rates-and-brackets" target="_blank" rel="noopener noreferrer">IRS Rev. Proc. 2025-32</a> — 2026 federal brackets &amp; standard deductions</li>
            <li><a href="https://www.irs.gov/publications/p590b" target="_blank" rel="noopener noreferrer">IRS Publication 590-B, Table I</a> &amp; <a href="https://www.irs.gov/retirement-plans/retirement-plan-and-ira-required-minimum-distributions-faqs" target="_blank" rel="noopener noreferrer">T.D. 10001 / IRC § 401(a)(9)(H)</a> — 10-year rule &amp; annual RMDs</li>
            <li>IRS Notices 2022-53, 2023-54 &amp; 2024-35 — 2021–2024 transitional RMD penalty relief</li>
            <li>State IRA exemptions modeled at 0%: IL (35 ILCS 5/203(a)(2)(F), IDOR Pub 120), PA (61 Pa. Code § 101.6, PIT only), MS (Miss. Code Ann. § 27-7-15(4)(i))</li>
          </ul>
          <p class="advice-boundary"><strong>Calculation, not financial advice:</strong> These figures are illustrative mathematical projections for Tax Year ${TAX_YEAR} — not personalized tax, legal, or financial advice, and future results are not guaranteed. Confirm decisions with a licensed CPA or CFP.</p>
        </div>

        <div class="provenance-block">
          <h4>Situations not supported &amp; limitations</h4>
          <ul class="provenance-list">
            <li>Surviving spouses, minor children / disabled / chronically ill / ≤10-year-younger EDBs, inherited Roth IRAs, estates, charities, non-qualifying trusts, and pre-2020 deaths.</li>
            <li>Unmodeled rules: decedent remaining ghost-life Table I override, post-2026 inflation indexing of tax brackets, progressive state brackets, 3.8% NIIT, Medicare IRMAA surcharges, AMT, Form 8606 basis, and state inheritance/estate taxes.</li>
          </ul>
          <p class="provenance-links"><a href="/methodology.html">Full methodology &amp; dated rule matrix &rarr;</a> · <a href="/privacy.html">Local-only privacy guarantee &rarr;</a></p>
        </div>
      </div>
    `;
  }

  // -----------------------------------------------------------------
  // LOCAL CSV EXPORT (100% in browser memory via Blob download)
  // -----------------------------------------------------------------
  function downloadComparisonCsv() {
    if (!lastInheritedResult) return;
    const csv = buildComparisonCsv(lastInheritedResult, selectedAlternativeKey);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `inherited-ira-comparison-${TAX_YEAR}.csv`;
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
  // RENDER 2: ROTH VS. TRADITIONAL IRA GROWTH (SECONDARY TAB, 2026 LIMITS)
  // -----------------------------------------------------------------
  function renderRvtChartSvg(schedule) {
    const width = 640;
    const height = 240;
    const padLeft = 52;
    const padRight = 18;
    const padTop = 24;
    const padBottom = 32;
    const chartW = width - padLeft - padRight;
    const chartH = height - padTop - padBottom;

    const maxVal = Math.max(
      ...schedule.map(d => Math.max(d.rothAfterTax, d.tradAfterTaxWithSideFund)),
      10000
    );

    const xOf = (i) => padLeft + (schedule.length === 1 ? chartW / 2 : (i / (schedule.length - 1)) * chartW);
    const yOf = (val) => height - padBottom - (val / maxVal) * chartH;

    const rothPts = schedule.map((d, i) => `${xOf(i).toFixed(1)},${yOf(d.rothAfterTax).toFixed(1)}`).join(' ');
    const tradPts = schedule.map((d, i) => `${xOf(i).toFixed(1)},${yOf(d.tradAfterTaxWithSideFund).toFixed(1)}`).join(' ');

    const step = Math.max(1, Math.ceil(schedule.length / 6));
    const xLabels = schedule
      .filter((_, i) => i === 0 || i === schedule.length - 1 || i % step === 0)
      .map(d => {
        const i = d.year - 1;
        return `<text x="${xOf(i).toFixed(1)}" y="${height - padBottom + 18}" font-size="11" font-weight="600" text-anchor="middle" class="chart-axis-label">Age ${d.age}</text>`;
      }).join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Roth vs Traditional IRA After-Tax Growth Chart">
        <line class="chart-gridline" x1="${padLeft}" y1="${yOf(maxVal)}" x2="${width - padRight}" y2="${yOf(maxVal)}" stroke-dasharray="3 3" stroke-width="1"/>
        <text class="chart-value-label" x="${padLeft - 6}" y="${yOf(maxVal) + 4}" font-size="11" text-anchor="end">${fmtCompact(maxVal)}</text>
        <line class="chart-gridline" x1="${padLeft}" y1="${yOf(maxVal * 0.5)}" x2="${width - padRight}" y2="${yOf(maxVal * 0.5)}" stroke-dasharray="3 3" stroke-width="1"/>
        <text class="chart-value-label" x="${padLeft - 6}" y="${yOf(maxVal * 0.5) + 4}" font-size="11" text-anchor="end">${fmtCompact(maxVal * 0.5)}</text>
        <line class="chart-axis-line" x1="${padLeft}" y1="${height - padBottom}" x2="${width - padRight}" y2="${height - padBottom}" stroke-width="1.5"/>
        <polyline fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" points="${rothPts}"/>
        <polyline fill="none" stroke="var(--warning)" stroke-width="2.5" stroke-dasharray="6 4" stroke-linejoin="round" stroke-linecap="round" points="${tradPts}"/>
        ${xLabels}
      </svg>
    `;
  }

  function renderRothVsTrad() {
    if (!document.getElementById('rvt-balance')) return;
    const p = readRvtParams();
    const limit = getIraLimit2026(p.currentAge);
    const maxBtn = document.getElementById('btn-rvt-use-max');
    if (maxBtn) {
      maxBtn.textContent = `Use 2026 max (${fmt(limit)}${p.currentAge >= 50 ? ' w/ catch-up' : ''})`;
      maxBtn.dataset.maxLimit = String(limit);
    }

    const res = runRothVsTradSimulation(p);

    const limitWarn = document.getElementById('rvt-limit-warning');
    if (limitWarn) {
      limitWarn.hidden = !res.params.exceedsLimit;
      if (res.params.exceedsLimit) {
        limitWarn.textContent = `Note: For 2026, the IRS IRA contribution limit at age ${res.params.currentAge} is ${fmt(res.params.limit2026)} (${fmt(IRA_LIMITS_2026.base)} base${res.params.currentAge >= 50 ? ` + ${fmt(IRA_LIMITS_2026.catchUp50)} age 50+ catch-up` : ''}).`;
      }
    }

    const badgeText = res.winner === 'roth'
      ? 'Roth IRA wins'
      : res.winner === 'traditional'
        ? 'Traditional IRA wins'
        : 'Essentially a tie';
    setText('rvt-winner-badge', badgeText);
    setText('rvt-advantage', res.winner === 'tie' ? '$0' : fmt(res.advantageAbs));
    let winnerDesc = 'With identical tax rates now and in retirement, both accounts produce nearly the same after-tax spending power.';
    if (res.winner === 'roth') {
      winnerDesc = res.retCombinedPct > res.nowCombinedPct
        ? `Because your expected retirement rate (${fmtPct(res.retCombinedPct)}) exceeds your current rate (${fmtPct(res.nowCombinedPct)}), tax-free Roth withdrawals leave you ahead after tax.`
        : `Even with a lower retirement rate (${fmtPct(res.retCombinedPct)} vs. ${fmtPct(res.nowCombinedPct)} today), tax-free Roth compounding outpaces the Traditional IRA + taxable side fund (which faces 15% capital gains tax on earnings).`;
    } else if (res.winner === 'traditional') {
      winnerDesc = res.nowCombinedPct > res.retCombinedPct
        ? `Because your current combined rate (${fmtPct(res.nowCombinedPct)}) is higher than in retirement (${fmtPct(res.retCombinedPct)}), the upfront Traditional deduction + reinvested tax savings comes out ahead.`
        : `Your upfront Traditional IRA tax savings and reinvested side fund come out ahead after tax in this projection.`;
    }
    setText('rvt-winner-desc', winnerDesc);

    setText('rvt-roth-final', fmt(res.rothFinal));
    setText('rvt-trad-final', fmt(res.tradFinal));
    setText('rvt-trad-account-only', fmt(res.tradAccountOnlyFinal));
    setText('rvt-trad-side-fund', fmt(res.tradSideFundFinal));
    setText('rvt-years-label', `At age ${res.params.retirementAge} (${res.years} yrs)`);

    const chartEl = document.getElementById('rvt-chart-container');
    if (chartEl) chartEl.innerHTML = renderRvtChartSvg(res.schedule);

    const tbody = document.getElementById('rvt-schedule-tbody');
    if (tbody) {
      const rows = res.schedule.length > 15
        ? res.schedule.filter((r, i) => i === 0 || i === res.schedule.length - 1 || r.age % 5 === 0)
        : res.schedule;
      tbody.innerHTML = rows.map(r => `
        <tr>
          <th scope="row"><strong>Age ${r.age}</strong> <span class="sub-age">(Yr ${r.year})</span></th>
          <td>${fmt(r.contribution)}</td>
          <td>${fmt(r.grossBalance)}</td>
          <td class="col-optimized">${fmt(r.rothAfterTax)}</td>
          <td>${fmt(r.tradAfterTaxWithSideFund)}</td>
        </tr>
      `).join('');
    }
  }

  // -----------------------------------------------------------------
  // RENDER 3: RMD CALCULATOR (SECONDARY TAB, AGE 73+, IRS TABLE III)
  // -----------------------------------------------------------------
  function renderRmdChartSvg(schedule) {
    const width = 640;
    const height = 230;
    const padLeft = 52;
    const padRight = 18;
    const padTop = 26;
    const padBottom = 32;
    const chartW = width - padLeft - padRight;
    const chartH = height - padTop - padBottom;
    const groupW = chartW / schedule.length;
    const barW = groupW * 0.62;
    const maxVal = Math.max(...schedule.map(d => d.rmd), 1000);

    const bars = schedule.map((d, i) => {
      const x = padLeft + i * groupW + (groupW - barW) / 2;
      const h = d.rmd > 0 ? Math.max(3, (d.rmd / maxVal) * chartH) : 0;
      const y = height - padBottom - h;
      return `
        <g>
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="var(--accent)">
            <title>Age ${d.age}: RMD ${fmt(d.rmd)} (divisor ${d.divisor}, tax ${fmt(d.tax)})</title>
          </rect>
          <text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(13, y - 5).toFixed(1)}" font-size="9.5" text-anchor="middle" class="chart-axis-label">${fmtCompact(d.rmd)}</text>
          <text x="${(x + barW / 2).toFixed(1)}" y="${height - padBottom + 18}" font-size="11" font-weight="600" text-anchor="middle" class="chart-axis-label">${d.age}</text>
        </g>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="10-Year Required Minimum Distribution Chart">
        <line class="chart-gridline" x1="${padLeft}" y1="${padTop}" x2="${width - padRight}" y2="${padTop}" stroke-dasharray="3 3" stroke-width="1"/>
        <text class="chart-value-label" x="${padLeft - 6}" y="${padTop + 4}" font-size="11" text-anchor="end">${fmtCompact(maxVal)}</text>
        <line class="chart-axis-line" x1="${padLeft}" y1="${height - padBottom}" x2="${width - padRight}" y2="${height - padBottom}" stroke-width="1.5"/>
        ${bars}
      </svg>
    `;
  }

  function renderRmd() {
    if (!document.getElementById('rmd-balance')) return;
    const p = readRmdParams();
    const res = runRmdSimulation(p);

    setText('rmd-year1-amount', fmt(res.year1.rmd));
    setText('rmd-year1-divisor', `${res.year1.divisor.toFixed(1)} (${fmtPct(res.year1.pctOfBalance, 2)})`);
    setText('rmd-year1-tax', fmt(res.year1.tax));
    setText('rmd-year1-net', fmt(res.year1.net));
    setText('rmd-total-10yr', fmt(res.totalRmd));
    setText('rmd-year1-sub', `Prior Dec 31 balance ${fmt(res.params.priorBalance)} ÷ IRS Table III factor ${res.year1.divisor.toFixed(1)} for age ${res.year1.age}`);

    const chartEl = document.getElementById('rmd-chart-container');
    if (chartEl) chartEl.innerHTML = renderRmdChartSvg(res.schedule);

    const tbody = document.getElementById('rmd-schedule-tbody');
    if (tbody) {
      tbody.innerHTML = res.schedule.map(row => `
        <tr>
          <th scope="row"><strong>Age ${row.age}</strong> <span class="sub-age">(Yr ${row.year})</span></th>
          <td>${fmt(row.startingBalance)}</td>
          <td>${row.divisor.toFixed(1)}</td>
          <td class="col-optimized">${fmt(row.rmd)}</td>
          <td>${fmt(row.tax)}</td>
          <td>${fmt(row.endingBalance)}</td>
        </tr>
      `).join('');
    }
  }

  // -----------------------------------------------------------------
  // LOCAL PRINTABLE SUMMARY (built lazily on print — zero network calls)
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
    if (!lastInheritedResult || !lastComparison) renderInherited();
    const res = lastInheritedResult;
    const comp = lastComparison;
    if (!res || !comp) return;

    const a = comp.sharedAssumptions;
    const t = comp.totals;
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

    host.innerHTML = `
      <header class="pr-header">
        <div>
          <h1 class="pr-title">Inherited IRA 10-Year Withdrawal Comparison</h1>
          <p class="pr-meta">IRACALCULATOR (iracalculator.online) · Tax Year ${TAX_YEAR} · Generated locally ${generated} · Mathematical Tax Illustration — Not Financial, Tax, or Legal Advice</p>
        </div>
      </header>

      <section class="pr-callout">
        <div class="pr-callout-main">
          <div class="pr-label">Estimated 10-year tax difference (Bracket smoothing vs. ${escapeHtml(altMeta.shortName)})</div>
          <div class="pr-savings">${fmt(t.estimatedTaxReduction)}</div>
          <p class="pr-sub">Projected tax reduction (negative = higher nominal tax). Illustrative ${TAX_YEAR} estimate — <strong>not guaranteed</strong>.</p>
        </div>
        <div class="pr-kpi-row">
          <div class="pr-kpi">
            <span class="pr-label">Effective tax rate</span>
            <strong>${fmtPct(t.optEffectiveRate)} vs ${fmtPct(t.altEffectiveRate)}</strong>
            Smoothed vs. ${escapeHtml(altMeta.shortName)}
          </div>
          <div class="pr-kpi">
            <span class="pr-label">Net after-tax proceeds</span>
            <strong>${fmt(t.optNetAfterTax)} vs ${fmt(t.altNetAfterTax)}</strong>
            Net difference: ${fmtSigned(t.netAfterTaxDiff)}
          </div>
        </div>
      </section>

      <h2 class="pr-section-title">Shared assumptions (Tax Year ${TAX_YEAR})</h2>
      <div class="pr-assumptions">
        <div class="pr-cell"><span class="pr-label">Starting balance</span><strong>${fmt(a.balance)}</strong></div>
        <div class="pr-cell"><span class="pr-label">Annual income (${escapeHtml(a.incomeType)})</span><strong>${fmt(a.baseIncome)}</strong></div>
        <div class="pr-cell"><span class="pr-label">Filing status</span><strong>${escapeHtml(statusLabel)}</strong></div>
        <div class="pr-cell"><span class="pr-label">${TAX_YEAR} Std. deduction</span><strong>${fmt(res.stdDeduction)}</strong></div>
        <div class="pr-cell"><span class="pr-label">State tax modeled</span><strong>${escapeHtml(stateLabel)}</strong></div>
        <div class="pr-cell"><span class="pr-label">Expected annual return</span><strong>${fmtPct(a.annualGrowthRate)}</strong></div>
        <div class="pr-cell"><span class="pr-label">Owner death year / deadline</span><strong>${a.ownerDeathYear} / Dec 31, ${a.finalDeadlineYear}</strong></div>
        <div class="pr-cell"><span class="pr-label">Owner RBD status</span><strong>${a.diedAfterRBD ? 'On/after RBD (Table I RMDs)' : 'Before RBD (no Y1–9 RMDs)'}</strong></div>
        <div class="pr-cell"><span class="pr-label">Beneficiary age / inc. growth</span><strong>Age ${a.beneficiaryAge} · ${fmtPct(a.incomeGrowthRate)}/yr</strong></div>
      </div>
      <p class="pr-caption"><strong>Modified vs. defaults:</strong> ${escapeHtml(modifiedText)}</p>

      <h2 class="pr-section-title">Side-by-side 10-year comparison</h2>
      <table class="pr-table">
        <thead>
          <tr>
            <th>Period</th>
            <th>Smoothed w/d</th>
            <th>Alt. w/d</th>
            <th>Smoothed end</th>
            <th>Alt. end</th>
            <th>Smoothed tax</th>
            <th>Alt. tax</th>
            <th>Tax diff.</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot>
          <tr>
            <td>10-year totals</td>
            <td>${fmt(t.optTotalWithdrawn)}</td>
            <td>${fmt(t.altTotalWithdrawn)}</td>
            <td>$0</td>
            <td>$0</td>
            <td>${fmt(t.optTotalTax)}</td>
            <td>${fmt(t.altTotalTax)}</td>
            <td>${fmtSigned(t.taxDiff)}</td>
          </tr>
        </tfoot>
      </table>

      <h2 class="pr-section-title">Annual withdrawals — visual comparison</h2>
      <div class="pr-chart">${renderComparisonChartSvg(comp, 'Print')}</div>
      <p class="pr-caption">Emerald bars: Bracket smoothing. Warm slate bars: ${escapeHtml(altMeta.name)}. Both schedules satisfy applicable SECURE Act 10-year rules under identical assumptions.</p>

      <footer class="pr-footer">
        <p><strong>Official Sources:</strong> IRS Rev. Proc. 2025-32 (${TAX_YEAR} brackets &amp; standard deductions); IRC § 401(a)(9)(H); 26 CFR §§ 1.401(a)(9)-4 &amp; -5 (T.D. 10001); IRS Pub 590-B Table I; IRS Notices 2022-53, 2023-54, 2024-35; IL (35 ILCS 5/203(a)(2)(F)), PA (61 Pa. Code § 101.6 PIT), MS (Miss. Code Ann. § 27-7-15(4)(i)).</p>
        <p><strong>Unsupported &amp; Limitations:</strong> Excludes surviving spouses, EDBs, inherited Roth IRAs, estates/trusts/charities, pre-2020 deaths, decedent ghost-life override, bracket inflation indexing, progressive state brackets, NIIT, IRMAA, AMT, Form 8606 basis, and state inheritance taxes. Review with a licensed CPA or CFP before executing distributions.</p>
      </footer>
    `;
  }

  // -----------------------------------------------------------------
  // SCHEDULED SINGLE-FRAME UPDATE
  // -----------------------------------------------------------------
  function scheduleRender(fn) {
    if (pendingUpdate) return;
    pendingUpdate = true;
    requestAnimationFrame(() => {
      pendingUpdate = false;
      fn();
    });
  }

  function syncSlider(inputId, sliderId, label, onChange) {
    const input = document.getElementById(inputId);
    const slider = document.getElementById(sliderId);
    if (!input || !slider) return;

    slider.addEventListener('input', () => {
      input.value = slider.value;
      lastEditedLabel = label;
      scheduleRender(onChange);
    });

    input.addEventListener('input', () => {
      const n = parseFinite(input.value, NaN);
      if (Number.isFinite(n)) {
        slider.value = Math.min(parseFloat(slider.max), Math.max(parseFloat(slider.min), n));
      }
      lastEditedLabel = label;
      scheduleRender(onChange);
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
    lastEditedLabel = label;
    syncCustomStateVisibility();
    renderInherited();
  }

  function applyMobileTab(tabKey, shouldScroll) {
    activeMobileTab = tabKey;
    const isNarrow = window.innerWidth <= 1024;
    const inputCard = document.getElementById('inh-input-card');
    const resultsCard = document.getElementById('results-panel');
    const scheduleWrap = document.getElementById('inh-schedule-wrap');

    document.querySelectorAll('.calc-tab-btn').forEach(btn => {
      const isMatch = btn.getAttribute('data-tab') === tabKey;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    });

    if (isNarrow && inputCard && resultsCard) {
      if (tabKey === 'inputs') {
        inputCard.style.display = 'block';
        resultsCard.style.display = 'none';
      } else {
        inputCard.style.display = 'none';
        resultsCard.style.display = 'block';
        if (tabKey === 'schedule' && scheduleWrap) {
          setTimeout(() => scheduleWrap.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
        }
      }
    } else {
      if (inputCard) inputCard.style.display = '';
      if (resultsCard) resultsCard.style.display = '';
    }

    if (shouldScroll) {
      const calcSection = document.getElementById('calculator');
      if (calcSection) {
        const y = calcSection.getBoundingClientRect().top + window.pageYOffset - 68;
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
    }
  }

  // -----------------------------------------------------------------
  // INIT
  // -----------------------------------------------------------------
  function init() {
    populateStateSelect();
    hydrateNavigationContext();

    // 1. Suite tab switcher with ArrowLeft/ArrowRight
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

    // 2. Inherited IRA slider sync
    syncSlider('input-balance', 'slider-balance', 'Inherited IRA balance', renderInherited);
    syncSlider('input-income', 'slider-income', 'Annual non-IRA income', renderInherited);
    syncSlider('input-growth', 'slider-growth', 'Expected annual return', renderInherited);

    const fieldLabels = {
      'input-beneficiary-scope': 'Account & beneficiary scenario',
      'input-state': 'State income tax',
      'input-custom-state': 'Custom state tax rate',
      'input-death-year': 'Owner year of death',
      'input-age': 'Beneficiary age (Yr 1)',
      'input-income-growth': 'Annual income growth'
    };
    Object.entries(fieldLabels).forEach(([id, label]) => {
      const el = document.getElementById(id);
      if (!el) return;
      const evt = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => {
        lastEditedLabel = label;
        scheduleRender(renderInherited);
      });
    });

    // Radio groups
    document.querySelectorAll('#calc-form input[type="radio"]').forEach(radio => {
      radio.addEventListener('change', () => {
        document.querySelectorAll(`input[name="${radio.name}"]`).forEach(r => {
          const tile = r.closest('.radio-tile, .seg-pill');
          if (tile) tile.classList.toggle('active', r.checked);
        });
        lastEditedLabel = radio.name === 'filing_status'
          ? 'Filing status'
          : (radio.name === 'income_type' ? 'Income basis' : 'Owner RBD status');
        scheduleRender(renderInherited);
      });
    });

    // Quick preset pills
    document.querySelectorAll('.btn-preset[data-balance]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.btn-preset[data-balance]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        applyInheritedPreset({
          balance: parseFloat(btn.dataset.balance),
          income: btn.dataset.income ? parseFloat(btn.dataset.income) : undefined
        }, `Quick scenario (${btn.textContent.trim()})`);
      });
    });

    // Reset button
    const resetBtn = document.getElementById('btn-reset-defaults');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        document.querySelectorAll('.btn-preset[data-balance]').forEach(b => {
          b.classList.toggle('active', b.dataset.balance === '250000');
        });
        selectedAlternativeKey = 1;
        applyInheritedPreset(INH_DEFAULTS, null);
        document.querySelectorAll('#calc-form input.invalid').forEach(el => {
          el.dispatchEvent(new Event('input', { bubbles: true }));
        });
      });
    }

    // Restore supported scope button inside Unsupported Scenario card
    const resetScopeBtn = document.getElementById('btn-reset-supported-scope');
    if (resetScopeBtn) {
      resetScopeBtn.addEventListener('click', () => {
        setVal('input-beneficiary-scope', 'nedb_traditional');
        const dy = document.getElementById('input-death-year');
        if (dy) {
          const num = parseFinite(dy.value, 2025);
          if (!Number.isInteger(num) || num < 2020 || num > TAX_YEAR) {
            dy.value = String(INH_DEFAULTS.deathYear);
            dy.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }
        lastEditedLabel = 'Account & beneficiary scenario';
        renderInherited();
      });
    }

    // Compliant alternative baseline picker
    document.querySelectorAll('.btn-alt-choice[data-alt]').forEach(btn => {
      btn.addEventListener('click', () => {
        selectedAlternativeKey = Number(btn.dataset.alt) === 2 ? 2 : 1;
        lastEditedLabel = `Compared alternative (${ALTERNATIVE_DEFINITIONS[selectedAlternativeKey].shortName})`;
        renderInherited();
      });
    });

    // Table / Cards view toggle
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

    // Local Print Summary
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

    // Local CSV Export
    const csvBtn = document.getElementById('btn-export-csv');
    if (csvBtn) {
      csvBtn.addEventListener('click', downloadComparisonCsv);
    }

    // Mobile tabs & jump buttons
    document.querySelectorAll('.calc-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => applyMobileTab(btn.getAttribute('data-tab'), true));
    });
    const jumpResults = document.getElementById('btn-jump-results');
    const jumpInputs = document.getElementById('btn-jump-inputs');
    if (jumpResults) jumpResults.addEventListener('click', () => applyMobileTab('results', true));
    if (jumpInputs) jumpInputs.addEventListener('click', () => applyMobileTab('inputs', true));

    window.addEventListener('resize', () => applyMobileTab(activeMobileTab, false));

    // 3. Roth vs. Traditional IRA listeners
    ['rvt-balance', 'rvt-contribution', 'rvt-age', 'rvt-ret-age', 'rvt-return', 'rvt-cur-rate', 'rvt-ret-rate', 'rvt-state-rate'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', () => scheduleRender(renderRothVsTrad));
    });
    const rvtMaxBtn = document.getElementById('btn-rvt-use-max');
    if (rvtMaxBtn) {
      rvtMaxBtn.addEventListener('click', () => {
        const contrib = document.getElementById('rvt-contribution');
        const age = parseFinite(getElValue('rvt-age'), 35);
        if (contrib) {
          contrib.value = String(getIraLimit2026(age));
          renderRothVsTrad();
        }
      });
    }

    // 4. RMD Calculator listeners
    ['rmd-balance', 'rmd-age', 'rmd-return', 'rmd-tax-rate'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', () => scheduleRender(renderRmd));
    });

    // Cleanly handle in-page navigation hashes without keeping financial parameters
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
