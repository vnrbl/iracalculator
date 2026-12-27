/**
 * IRACALCULATOR — 3-in-1 Interactive Suite Controller
 * 1. Inherited IRA (10-Year Rule Bracket-Smoothing Optimizer)
 * 2. Roth vs. Traditional IRA Growth (2026 IRS Limits: $7,500 / $8,600)
 * 3. RMD Calculator (Age 73+, IRS Pub 590-B Table III)
 *
 * Pure tax math & IRS tables live in ./tax-data.js (unit-tested in Node).
 */

import {
  STATE_TAX_LIST,
  STATE_TAX_LABELS,
  FILING_STATUS_LABELS,
  STANDARD_DEDUCTION_2026,
  IRA_LIMITS_2026,
  parseFinite,
  resolveStateRate,
  validateOwnerDeathYear,
  getIraLimit2026,
  runInheritedSimulation,
  runRothVsTradSimulation,
  runRmdSimulation
} from './tax-data.js';

(function () {
  'use strict';

  // Default state for each calculator
  const INH_DEFAULTS = {
    balance: 250000,
    income: 95000,
    incomeType: 'gross',
    status: 'married',
    rbdStatus: 'after',
    deathYear: 2025,
    growth: 6.0,
    state: 'MED',
    customState: 5.0,
    age: 45,
    incomeGrowth: 2.5
  };

  const RVT_DEFAULTS = {
    balance: 25000,
    contribution: 7500,
    age: 35,
    retAge: 65,
    returnRate: 7.0,
    currentRate: 22,
    retRate: 15,
    stateRate: 5.0
  };

  const RMD_DEFAULTS = {
    balance: 500000,
    age: 73,
    returnRate: 5.0,
    taxRate: 22
  };

  let activeSuite = 'inherited'; // 'inherited' | 'roth-vs-trad' | 'rmd'
  let inspectedScenarioKey = null; // null => follow best scenario
  let activeMobileTab = 'inputs';
  let lastInheritedResult = null;
  let lastRvtResult = null;
  let lastRmdResult = null;
  let printReportHost = null;
  let lastAnimatedSavings = 0;
  let savingsAnimFrame = null;
  let pendingUpdate = false;

  // Helpers
  function fmt(num) {
    const val = Math.round(num);
    return (val < 0 ? '-$' : '$') + Math.abs(val).toLocaleString('en-US');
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

  function animateValue(elId, targetValue) {
    const el = document.getElementById(elId);
    if (!el) return;

    if (savingsAnimFrame) {
      cancelAnimationFrame(savingsAnimFrame);
      savingsAnimFrame = null;
    }

    const startValue = lastAnimatedSavings;
    const diff = targetValue - startValue;
    lastAnimatedSavings = targetValue;

    if (prefersReducedMotion() || diff === 0 || typeof requestAnimationFrame !== 'function') {
      el.textContent = fmt(targetValue);
      return;
    }

    const duration = 320;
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
      `<option value="${val}"${selected ? ' selected' : ''}>${label}</option>`;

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
  // READ CURRENT INPUTS (using safe parseFinite — never breaks on 0)
  // -----------------------------------------------------------------
  function readInheritedParams() {
    const statusRadio = document.querySelector('input[name="filing_status"]:checked');
    const incomeTypeRadio = document.querySelector('input[name="income_type"]:checked');
    const rbdAfter = document.getElementById('rbd-after');

    return {
      balance: Math.max(0, parseFinite(getElValue('input-balance'), INH_DEFAULTS.balance)),
      baseIncome: Math.max(0, parseFinite(getElValue('input-income'), INH_DEFAULTS.income)),
      incomeType: incomeTypeRadio ? incomeTypeRadio.value : INH_DEFAULTS.incomeType,
      filingStatus: statusRadio ? statusRadio.value : INH_DEFAULTS.status,
      diedAfterRBD: rbdAfter ? rbdAfter.checked : true,
      ownerDeathYear: getElValue('input-death-year', INH_DEFAULTS.deathYear),
      annualGrowthRate: Math.max(-30, Math.min(30, parseFinite(getElValue('input-growth'), INH_DEFAULTS.growth))),
      stateRateKey: getElValue('input-state', INH_DEFAULTS.state),
      customStateRate: Math.max(0, Math.min(20, parseFinite(getElValue('input-custom-state'), INH_DEFAULTS.customState))),
      beneficiaryAge: Math.max(0, Math.min(120, Math.round(parseFinite(getElValue('input-age'), INH_DEFAULTS.age)))),
      incomeGrowthRate: Math.max(0, Math.min(15, parseFinite(getElValue('input-income-growth'), INH_DEFAULTS.incomeGrowth)))
    };
  }

  function readRvtParams() {
    return {
      currentBalance: Math.max(0, parseFinite(getElValue('rvt-balance'), RVT_DEFAULTS.balance)),
      annualContribution: Math.max(0, parseFinite(getElValue('rvt-contribution'), RVT_DEFAULTS.contribution)),
      currentAge: Math.max(18, Math.min(80, Math.round(parseFinite(getElValue('rvt-age'), RVT_DEFAULTS.age)))),
      retirementAge: Math.max(20, Math.min(90, Math.round(parseFinite(getElValue('rvt-ret-age'), RVT_DEFAULTS.retAge)))),
      annualReturn: Math.max(-30, Math.min(30, parseFinite(getElValue('rvt-return'), RVT_DEFAULTS.returnRate))),
      currentTaxRate: Math.max(0, Math.min(50, parseFinite(getElValue('rvt-cur-rate'), RVT_DEFAULTS.currentRate))),
      retirementTaxRate: Math.max(0, Math.min(50, parseFinite(getElValue('rvt-ret-rate'), RVT_DEFAULTS.retRate))),
      stateTaxRate: Math.max(0, Math.min(20, parseFinite(getElValue('rvt-state-rate'), RVT_DEFAULTS.stateRate)))
    };
  }

  function readRmdParams() {
    return {
      priorBalance: Math.max(0, parseFinite(getElValue('rmd-balance'), RMD_DEFAULTS.balance)),
      currentAge: Math.max(72, Math.min(120, Math.round(parseFinite(getElValue('rmd-age'), RMD_DEFAULTS.age)))),
      annualReturn: Math.max(-30, Math.min(30, parseFinite(getElValue('rmd-return'), RMD_DEFAULTS.returnRate))),
      taxRate: Math.max(0, Math.min(55, parseFinite(getElValue('rmd-tax-rate'), RMD_DEFAULTS.taxRate)))
    };
  }

  // -----------------------------------------------------------------
  // PRIVACY-SAFE FRAGMENT-ONLY SHARE URL (#tab=...&bal=...)
  // RFC 3986 URL fragments are never sent over HTTP to servers or logs.
  // -----------------------------------------------------------------
  function buildShareUrl() {
    const url = new URL(window.location.href);
    const params = new URLSearchParams();
    params.set('tab', activeSuite);

    if (activeSuite === 'inherited') {
      const p = readInheritedParams();
      params.set('bal', String(p.balance));
      params.set('inc', String(p.baseIncome));
      params.set('inctype', p.incomeType);
      params.set('status', p.filingStatus);
      params.set('rbd', p.diedAfterRBD ? 'after' : 'before');
      params.set('dy', String(p.ownerDeathYear));
      params.set('growth', String(p.annualGrowthRate));
      params.set('state', p.stateRateKey);
      if (p.stateRateKey === 'CUSTOM') params.set('cstate', String(p.customStateRate));
      params.set('age', String(p.beneficiaryAge));
      params.set('incg', String(p.incomeGrowthRate));
    } else if (activeSuite === 'roth-vs-trad') {
      const p = readRvtParams();
      params.set('bal', String(p.currentBalance));
      params.set('contrib', String(p.annualContribution));
      params.set('age', String(p.currentAge));
      params.set('ret', String(p.retirementAge));
      params.set('growth', String(p.annualReturn));
      params.set('curtax', String(p.currentTaxRate));
      params.set('rettax', String(p.retirementTaxRate));
      params.set('stax', String(p.stateTaxRate));
    } else if (activeSuite === 'rmd') {
      const p = readRmdParams();
      params.set('bal', String(p.priorBalance));
      params.set('age', String(p.currentAge));
      params.set('growth', String(p.annualReturn));
      params.set('tax', String(p.taxRate));
    }

    url.search = '';
    url.hash = params.toString();
    return url.toString();
  }

  window.iraBuildShareUrl = buildShareUrl;

  function hydrateFromUrl() {
    const rawHash = window.location.hash.replace(/^#/, '');
    const searchParams = new URLSearchParams(window.location.search);
    const hasSearchParams = searchParams.size > 0;
    const hashParams = rawHash.includes('=') ? new URLSearchParams(rawHash) : new URLSearchParams();
    const params = hashParams.size > 0 ? hashParams : searchParams;
    const simpleHash = !rawHash.includes('=') ? rawHash.toLowerCase() : '';
    const calcRoot = document.getElementById('calculator');
    const defaultSuite = (calcRoot && calcRoot.dataset.defaultSuite) || 'inherited';

    // Immediately scrub legacy ?query financial parameters into the fragment (#...)
    // so they never linger in browser history or leak via Referer headers.
    if (hasSearchParams && window.history && typeof window.history.replaceState === 'function') {
      const merged = new URLSearchParams(searchParams);
      for (const [k, v] of hashParams.entries()) merged.set(k, v);
      window.history.replaceState(null, '', `${window.location.pathname}#${merged.toString()}`);
    }

    let tab = params.get('tab');
    if (!tab) {
      if (simpleHash === 'roth-vs-traditional' || simpleHash === 'roth-vs-trad') tab = 'roth-vs-trad';
      else if (simpleHash === 'rmd' || simpleHash === 'rmd-calculator') tab = 'rmd';
      else tab = defaultSuite;
    }
    if (!['inherited', 'roth-vs-trad', 'rmd'].includes(tab)) tab = defaultSuite;

    // On dedicated single-calculator pages without that tab's DOM panel, lock to defaultSuite
    if (!document.querySelector(`.suite-panel[data-suite-panel="${tab}"]`) &&
        document.querySelector(`.suite-panel[data-suite-panel="${defaultSuite}"]`)) {
      tab = defaultSuite;
    }

    activeSuite = tab;
    if (params.size === 0) return;

    if (tab === 'inherited') {
      setInputAndSlider('input-balance', 'slider-balance', params.get('bal'));
      setInputAndSlider('input-income', 'slider-income', params.get('inc'));
      setInputAndSlider('input-growth', 'slider-growth', params.get('growth'));
      if (params.has('dy')) setVal('input-death-year', params.get('dy'));
      if (params.has('age')) setVal('input-age', params.get('age'));
      if (params.has('incg')) setVal('input-income-growth', params.get('incg'));
      if (params.has('state')) {
        const st = params.get('state').toUpperCase();
        const select = document.getElementById('input-state');
        if (select && [...select.options].some(o => o.value === st)) select.value = st;
      }
      if (params.has('cstate')) setVal('input-custom-state', params.get('cstate'));
      if (params.has('status')) setRadioGroup('filing_status', params.get('status'));
      if (params.has('inctype')) setRadioGroup('income_type', params.get('inctype'));
      if (params.has('rbd')) setRadioGroup('rbd_status', params.get('rbd') === 'before' ? 'before' : 'after');
      syncCustomStateVisibility();
    } else if (tab === 'roth-vs-trad') {
      setVal('rvt-balance', params.get('bal'));
      setVal('rvt-contribution', params.get('contrib'));
      setVal('rvt-age', params.get('age'));
      setVal('rvt-ret-age', params.get('ret'));
      setVal('rvt-return', params.get('growth'));
      setVal('rvt-cur-rate', params.get('curtax'));
      setVal('rvt-ret-rate', params.get('rettax'));
      setVal('rvt-state-rate', params.get('stax'));
    } else if (tab === 'rmd') {
      setVal('rmd-balance', params.get('bal'));
      setVal('rmd-age', params.get('age'));
      setVal('rmd-return', params.get('growth'));
      setVal('rmd-tax-rate', params.get('tax'));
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

    // Mobile sub-tabs only apply to Inherited IRA (two-column dense view)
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
  // RENDER 1: INHERITED IRA 10-YEAR RULE
  // -----------------------------------------------------------------
  function getScenarioByKey(res, key) {
    if (key === 1) return res.scenario1;
    if (key === 2) return res.scenario2;
    return res.scenario3;
  }

  function renderInheritedChartSvg(waitSchedule, compareSchedule, compareLabel, idSuffix = '') {
    const maxVal = Math.max(
      ...waitSchedule.map(d => d.withdrawal),
      ...compareSchedule.map(d => d.withdrawal),
      10000
    );
    const gradBombId = `barGradRed${idSuffix}`;
    const gradOptId = `barGradGreen${idSuffix}`;

    const width = 640;
    const height = 240;
    const padLeft = 48;
    const padRight = 18;
    const padTop = 28;
    const padBottom = 32;
    const chartW = width - padLeft - padRight;
    const chartH = height - padTop - padBottom;
    const groupW = chartW / 10;
    const barWidth = groupW * 0.35;

    const y50 = height - padBottom - chartH * 0.5;
    const y100 = height - padBottom - chartH;

    let bars = '';
    for (let i = 0; i < 10; i++) {
      const w1 = waitSchedule[i].withdrawal;
      const t1 = waitSchedule[i].taxes;
      const w2 = compareSchedule[i].withdrawal;
      const t2 = compareSchedule[i].taxes;

      const xGroup = padLeft + i * groupW + groupW * 0.12;
      const h1 = Math.max(3, (w1 / maxVal) * chartH);
      const h2 = Math.max(3, (w2 / maxVal) * chartH);
      const y1 = height - padBottom - h1;
      const y2 = height - padBottom - h2;

      const labelText = `Year ${i + 1}: Wait for Year 10 withdrawal ${fmt(w1)} (tax ${fmt(t1)}); ${compareLabel} withdrawal ${fmt(w2)} (tax ${fmt(t2)})`;

      bars += `
        <g class="chart-year-group" tabindex="0" role="button" aria-label="${labelText}"
           data-year="${i + 1}" data-s1="${w1}" data-s3="${w2}" data-s1tax="${t1}" data-s3tax="${t2}" data-label="${compareLabel}">
          <rect x="${xGroup}" y="${y1}" width="${barWidth}" height="${h1}" rx="3" fill="url(#${gradBombId})" class="chart-bar"></rect>
          <rect x="${xGroup + barWidth + 3}" y="${y2}" width="${barWidth}" height="${h2}" rx="3" fill="url(#${gradOptId})" class="chart-bar"></rect>
          ${i === 9 ? `<text class="chart-bar-label" x="${xGroup + barWidth * 0.5}" y="${Math.max(14, y1 - 6)}" font-size="10" font-weight="700" text-anchor="middle">${fmtCompact(w1)}</text>` : ''}
          <text x="${xGroup + barWidth + 1.5}" y="${height - padBottom + 18}" font-size="11" font-weight="600" text-anchor="middle" class="chart-axis-label">Y${i + 1}</text>
        </g>
      `;
    }

    return `
      <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" width="100%" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="10-Year Withdrawal Comparison Chart">
        <defs>
          <linearGradient id="${gradBombId}" class="grad-bomb" x1="0" y1="0" x2="0" y2="1">
            <stop class="stop-a" offset="0%" stop-color="#C9564A"/>
            <stop class="stop-b" offset="100%" stop-color="#A83328"/>
          </linearGradient>
          <linearGradient id="${gradOptId}" class="grad-opt" x1="0" y1="0" x2="0" y2="1">
            <stop class="stop-a" offset="0%" stop-color="#1B7A5C"/>
            <stop class="stop-b" offset="100%" stop-color="#0A4A38"/>
          </linearGradient>
        </defs>
        <line class="chart-gridline" x1="${padLeft}" y1="${y100}" x2="${width - padRight}" y2="${y100}" stroke-dasharray="3 3" stroke-width="1"/>
        <text class="chart-value-label" x="${padLeft - 6}" y="${y100 + 4}" font-size="11" text-anchor="end">${fmtCompact(maxVal)}</text>
        <line class="chart-gridline" x1="${padLeft}" y1="${y50}" x2="${width - padRight}" y2="${y50}" stroke-dasharray="3 3" stroke-width="1"/>
        <text class="chart-value-label" x="${padLeft - 6}" y="${y50 + 4}" font-size="11" text-anchor="end">${fmtCompact(maxVal * 0.5)}</text>
        <line class="chart-axis-line" x1="${padLeft}" y1="${height - padBottom}" x2="${width - padRight}" y2="${height - padBottom}" stroke-width="1.5"/>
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
      const s1 = parseFloat(g.getAttribute('data-s1'));
      const s3 = parseFloat(g.getAttribute('data-s3'));
      const s1tax = parseFloat(g.getAttribute('data-s1tax'));
      const s3tax = parseFloat(g.getAttribute('data-s3tax'));
      const label = g.getAttribute('data-label') || 'Selected plan';
      const diff = s1tax - s3tax;

      tooltipBox.innerHTML = `
        <div class="cit-content">
          <div class="cit-header">
            <strong>Year ${yr}</strong>
            <span class="cit-badge">${diff > 50 ? 'Tax lower by ' + fmt(diff) : (diff < -50 ? 'Tax higher by ' + fmt(Math.abs(diff)) : 'Similar tax')}</span>
          </div>
          <div class="cit-metrics">
            <div class="cit-row">
              <span class="cit-dot red"></span>
              <span>Wait Y10:</span>
              <strong class="tabular-nums">${fmt(s1)}</strong>
              <span class="cit-tax">(tax ${fmt(s1tax)})</span>
            </div>
            <div class="cit-row">
              <span class="cit-dot green"></span>
              <span>${label}:</span>
              <strong class="tabular-nums">${fmt(s3)}</strong>
              <span class="cit-tax">(tax ${fmt(s3tax)})</span>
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
        }
      });
    });
  }

  function updateAssumptionsSummaryChips(params, stateRate) {
    const chipsEl = document.getElementById('advanced-summary-chips');
    if (!chipsEl) return;
    const stateLabel = params.stateRateKey === 'CUSTOM'
      ? `Custom ${fmtPct(stateRate * 100, 1)}`
      : (stateRate === 0 ? `${params.stateRateKey === 'NONE' ? '0% state' : params.stateRateKey + ' 0%'}` : `${fmtPct(stateRate * 100, 1)} state`);
    chipsEl.textContent = `Death ${params.ownerDeathYear} · ${fmtPct(params.annualGrowthRate)} return · ${stateLabel} · Age ${params.beneficiaryAge}`;

    // Live standard deduction hint under income input
    const stdDed = STANDARD_DEDUCTION_2026[params.filingStatus] ?? STANDARD_DEDUCTION_2026.married;
    const helpEl = document.getElementById('help-income');
    if (helpEl) {
      helpEl.textContent = params.incomeType === 'gross'
        ? `We subtract the 2026 ${FILING_STATUS_LABELS[params.filingStatus]} standard deduction (${fmt(stdDed)}) automatically.`
        : 'Using this figure directly as federal taxable income (standard deduction already subtracted).';
    }
  }

  function renderInherited() {
    if (!document.getElementById('input-balance')) return;
    const params = readInheritedParams();
    syncCustomStateVisibility();

    const res = runInheritedSimulation(params);
    lastInheritedResult = res;

    // Determine which strategy the user is inspecting (defaults to actual winner)
    const activeKey = inspectedScenarioKey || res.bestKey;
    const activePlan = getScenarioByKey(res, activeKey);
    const s1 = res.scenario1;
    const s2 = res.scenario2;
    const s3 = res.scenario3;

    updateAssumptionsSummaryChips(res.params, res.stateRate);

    // Sync quick-scenario pill active highlight with current balance/income
    document.querySelectorAll('.btn-preset[data-balance]').forEach(btn => {
      const b = parseFloat(btn.dataset.balance);
      const inc = btn.dataset.income ? parseFloat(btn.dataset.income) : null;
      const matches = b === params.balance && (inc === null || inc === params.baseIncome);
      btn.classList.toggle('active', matches);
    });

    // Death year scope/validation warning
    const dyWarn = document.getElementById('death-year-warning');
    if (dyWarn) {
      const check = res.deathDateValidation || validateOwnerDeathYear(params.ownerDeathYear);
      dyWarn.hidden = check.valid;
      if (!check.valid) dyWarn.textContent = check.message;
    }

    // Update Hero Result Card (single clear focal point, non-guaranteed framing)
    setText('hero-plan-badge', `Illustrative lowest rate: ${res.bestLabel}`);
    animateValue('display-savings', res.rawTaxDiff);
    setText('hero-y1-withdrawal', fmt(res.bestScenario.year1Withdrawal));
    setText('hero-y1-tax', `Est. ${res.firstDistributionYear} tax: ${fmt(res.bestScenario.year1Tax)} (${fmtPct(res.bestScenario.schedule[0].effectiveRate)} eff.)`);
    setText('hero-net-total', fmt(res.bestScenario.netAfterTax));
    setText('hero-net-sub', `Total payouts minus ${fmt(res.bestScenario.totalTax)} est. tax`);

    // Update mobile tab badge
    setText('tab-savings-badge', res.rawTaxDiff >= 0 ? `-${fmtCompact(res.rawTaxDiff)} tax` : `${fmtCompact(Math.abs(res.rawTaxDiff))} tax`);

    // Hero bottom-line note (honest for 0%, positive, and negative growth!)
    if (res.rawTaxDiff > 0.5) {
      setHTML(
        'savings-basis',
        `Est. <strong>${fmt(res.rawTaxDiff)}</strong> lower federal + state tax vs. waiting until Dec 31, ${res.finalDeadlineYear} (<strong>${fmt(s1.totalTax)}</strong> vs. <strong>${fmt(res.bestScenario.totalTax)}</strong>; eff. rate <strong>${fmtPct(res.bestScenario.effectiveRate)}</strong> vs. <strong>${fmtPct(s1.effectiveRate)}</strong>). Illustrative 2026 projection — not guaranteed.`
      );
    } else if (res.rawTaxDiff < -0.5) {
      setHTML(
        'savings-basis',
        `Because negative returns shrink the delayed balance faster, nominal tax is <strong>${fmt(Math.abs(res.rawTaxDiff))}</strong> higher here — but the effective tax rate is still lower (<strong>${fmtPct(res.bestScenario.effectiveRate)}</strong> vs. <strong>${fmtPct(s1.effectiveRate)}</strong>) and net after-tax payout is <strong>${fmt(res.bestScenario.netAfterTax)}</strong> (vs. <strong>${fmt(s1.netAfterTax)}</strong>).`
      );
    } else {
      setText(
        'savings-basis',
        `At these inputs, waiting and smoothing produce virtually the same tax through Dec 31, ${res.finalDeadlineYear}. Illustrative 2026 estimate — not guaranteed.`
      );
    }

    // Update 3-Strategy Interactive Comparison Cards
    [s1, s2, s3].forEach(sc => {
      const card = document.querySelector(`.scenario-card[data-scenario="${sc.key}"]`);
      if (!card) return;
      const isBest = sc.key === res.bestKey;
      const isSelected = sc.key === activeKey;
      card.classList.toggle('recommended', isBest);
      card.classList.toggle('selected', isSelected);
      card.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      const badge = card.querySelector('[data-rec-badge]');
      if (badge) badge.hidden = !isBest;

      setText(`s${sc.key}-total-tax`, fmt(sc.totalTax));
      setText(`s${sc.key}-net`, fmt(sc.netAfterTax));
      setText(`s${sc.key}-year10-tax`, fmt(sc.year10Tax));
    });

    const compareNote = document.getElementById('comparison-note');
    if (compareNote) {
      compareNote.textContent = `Showing ${activePlan.name} in the chart and schedule below. Click any card to inspect that path. Note: waiting leaves money tax-deferred longer so total gross payouts differ slightly when growth > 0%.`;
    }

    // Chart compares Wait for Year 10 vs. active selected plan (or Equal vs Bracket Smoothing if inspecting Wait)
    const chartComparePlan = activeKey === 1 ? res.bestScenario : activePlan;
    setText('chart-legend-active', chartComparePlan.name);
    const chartContainer = document.getElementById('chart-container');
    if (chartContainer) {
      chartContainer.innerHTML = renderInheritedChartSvg(s1.schedule, chartComparePlan.schedule, chartComparePlan.name);
      attachInheritedChartEvents();
    }

    // Streamlined 6-column Schedule Table (accessible row headers <th scope="row">)
    setText('schedule-active-label', `${activePlan.name} — ${res.firstDistributionYear}–${res.finalDeadlineYear} schedule`);
    const tbody = document.getElementById('schedule-tbody');
    if (tbody) {
      tbody.innerHTML = activePlan.schedule.map(row => `
        <tr data-year="${row.year}">
          <th scope="row"><strong>Yr ${row.year} (${row.calendarYear})</strong> <span class="sub-age">Age ${row.age}</span>${row.minRMD > 0 && row.year < 10 ? `<span class="rmd-tag" title="Mandatory IRS Table I minimum: ${fmt(row.minRMD)} (divisor ${row.rmdDivisor})">RMD</span>` : ''}</th>
          <td>${fmt(row.startingBalance)}</td>
          <td class="col-optimized">${fmt(row.withdrawal)}</td>
          <td>${fmt(row.taxes)}</td>
          <td>${row.withdrawal > 0 ? fmtPct(row.effectiveRate) : '—'}</td>
          <td>${fmt(row.endingBalance)}</td>
        </tr>
      `).join('');
    }

    // Responsive Cards View
    const cardsContainer = document.getElementById('schedule-cards-container');
    if (cardsContainer) {
      cardsContainer.innerHTML = activePlan.schedule.map(row => `
        <div class="mobile-year-card${row.year === 10 ? ' year-10-card' : ''}" data-year="${row.year}">
          <div class="myc-header">
            <div class="myc-title">
              <span class="myc-badge">Year ${row.year}</span>
              <span class="myc-age">Age ${row.age}</span>
            </div>
            ${row.year === 10 ? '<span class="myc-tag-bomb">Final year</span>' : (row.minRMD > 0 ? `<span class="myc-tag-rmd">Min RMD ${fmt(row.minRMD)}</span>` : '')}
          </div>
          <div class="myc-grid">
            <div class="myc-stat">
              <span class="myc-stat-label">Starting balance</span>
              <span class="myc-stat-value">${fmt(row.startingBalance)}</span>
            </div>
            <div class="myc-stat">
              <span class="myc-stat-label">Withdrawal</span>
              <span class="myc-stat-value text-emerald">${fmt(row.withdrawal)}</span>
            </div>
            <div class="myc-stat">
              <span class="myc-stat-label">Est. tax</span>
              <span class="myc-stat-value">${fmt(row.taxes)}</span>
            </div>
            <div class="myc-stat">
              <span class="myc-stat-label">Effective rate</span>
              <span class="myc-stat-value">${row.withdrawal > 0 ? fmtPct(row.effectiveRate) : '—'}</span>
            </div>
            <div class="myc-stat">
              <span class="myc-stat-label">Top bracket</span>
              <span class="myc-stat-value">${row.topBracket}% fed</span>
            </div>
            <div class="myc-stat">
              <span class="myc-stat-label">Ending balance</span>
              <span class="myc-stat-value">${fmt(row.endingBalance)}</span>
            </div>
          </div>
        </div>
      `).join('');
    }

    // Concise 3-bullet Decade Takeaway (replaces duplicate math panel & second verdict)
    renderInheritedTakeaway(res, activePlan);
  }

  function renderInheritedTakeaway(res, activePlan) {
    const el = document.getElementById('decade-takeaway');
    if (!el) return;
    const p = res.params;
    const first3 = activePlan.schedule.slice(0, 3);
    const earlyAvg = first3.reduce((s, r) => s + r.withdrawal, 0) / 3;
    const mid = activePlan.schedule.slice(3, 9);
    const midAvg = mid.reduce((s, r) => s + r.withdrawal, 0) / 6;
    const y10 = activePlan.schedule[9];
    const s1y10 = res.scenario1.schedule[9];
    const statePct = fmtPct(res.stateRate * 100, res.stateRate === 0 ? 0 : 1);

    el.innerHTML = `
      <ol class="cs-timeline">
        <li>
          <span class="cs-year-chip">Years 1–3</span>
          <p>Withdraw roughly <strong>${fmt(earlyAvg)}/yr</strong> on top of your <strong>${fmt(res.year1TaxableBase)}</strong> taxable income base${p.incomeType === 'gross' ? ` (after the ${fmt(res.stdDeduction)} standard deduction)` : ''}, keeping federal taxable income at or below the <strong>${Math.max(...first3.map(r => r.topBracket))}%</strong> bracket.</p>
        </li>
        <li>
          <span class="cs-year-chip">Years 4–9</span>
          <p>Average payout is about <strong>${fmt(midAvg)}/yr</strong>.${p.diedAfterRBD ? ' Each withdrawal meets or exceeds your annual IRS Pub 590-B Table I minimum RMD.' : ' No annual RMD is legally required before Year 10 because the original owner died before age 73.'}</p>
        </li>
        <li class="cs-final">
          <span class="cs-year-chip">Year 10 (${y10.calendarYear})</span>
          <p>Mandatory depletion deadline: <strong>December 31, ${res.finalDeadlineYear}</strong>. Final payout of <strong>${fmt(y10.withdrawal)}</strong> triggers <strong>${fmt(y10.taxes)}</strong> in est. tax (vs. <strong>${fmt(s1y10.taxes)}</strong> in the <strong>${s1y10.topBracket}%</strong> federal + ${statePct} state bracket if you waited). Net cumulative growth: <strong>${fmt(activePlan.totalGrowth)}</strong>; net after-tax payout: <strong>${fmt(activePlan.netAfterTax)}</strong>.</p>
        </li>
      </ol>
      <p class="cs-notes">
        <span><strong>2026 Assumptions &amp; Limitations:</strong> Uses Tax Year 2026 federal brackets (IRS Rev. Proc. 2025-32, held unindexed), flat ${statePct} state tax, and IRS Pub 590-B Table I single-life RMD divisors (beneficiary age minus 1 each year) where required. Projected outcomes are illustrative estimates and <strong>not guaranteed</strong>. Excludes surviving spouses, EDBs, estates/trusts, inherited Roth IRAs, pre-2020 deaths, decedent ghost-life divisor option, NIIT, IRMAA, AMT, and state inheritance taxes. Confirm with a licensed CPA or CFP.</span>
      </p>
    `;
  }

  // -----------------------------------------------------------------
  // RENDER 2: ROTH VS. TRADITIONAL IRA GROWTH (2026 LIMITS)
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
    lastRvtResult = res;

    // Limit warning
    const limitWarn = document.getElementById('rvt-limit-warning');
    if (limitWarn) {
      limitWarn.hidden = !res.params.exceedsLimit;
      if (res.params.exceedsLimit) {
        limitWarn.textContent = `Note: For 2026, the IRS IRA contribution limit at age ${res.params.currentAge} is ${fmt(res.params.limit2026)} (${fmt(IRA_LIMITS_2026.base)} base${res.params.currentAge >= 50 ? ` + ${fmt(IRA_LIMITS_2026.catchUp50)} age 50+ catch-up` : ''}).`;
      }
    }

    // Winner hero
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
      // Show milestones cleanly if > 15 years, else every year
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
  // RENDER 3: RMD CALCULATOR (AGE 73+, IRS PUB 590-B TABLE III)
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
      const h = Math.max(3, (d.rmd / maxVal) * chartH);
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
    lastRmdResult = res;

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
  // PRINT REPORT (Inherited IRA CPA Summary — built lazily on print)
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
    if (!lastInheritedResult) renderInherited();
    const res = lastInheritedResult;
    if (!res) return;

    const p = res.params;
    const s1 = res.scenario1;
    const s2 = res.scenario2;
    const s3 = res.scenario3;
    const best = res.bestScenario;
    const host = ensurePrintHost();
    const generated = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const stateLabel = STATE_TAX_LABELS[p.stateRateKey] || `${fmtPct(res.stateRate * 100, 1)}`;
    const statusLabel = FILING_STATUS_LABELS[p.filingStatus] || 'Married filing jointly';

    const rowsHtml = best.schedule.map(row => `
      <tr>
        <th scope="row">Year ${row.year} (${row.calendarYear}, age ${row.age})</th>
        <td>${fmt(row.startingBalance)}</td>
        <td class="col-good">${fmt(row.withdrawal)}</td>
        <td>${fmt(row.taxes)}</td>
        <td>${row.withdrawal > 0 ? fmtPct(row.effectiveRate) : '—'}</td>
        <td>${fmt(row.endingBalance)}</td>
      </tr>
    `).join('');

    host.innerHTML = `
      <header class="pr-header">
        <div>
          <h1 class="pr-title">Inherited IRA 10-Year Distribution Analysis</h1>
          <p class="pr-meta">Prepared with IRACALCULATOR (iracalculator.online) · Generated ${generated} · Educational estimate, not tax advice</p>
        </div>
      </header>

      <section class="pr-callout">
        <div class="pr-callout-main">
          <div class="pr-label">Estimated 10-year tax savings (${res.bestLabel} vs. waiting)</div>
          <div class="pr-savings">${fmt(res.taxSavings)}</div>
          <p class="pr-sub">Recommended Year 1 withdrawal: <strong>${fmt(best.year1Withdrawal)}</strong> (est. tax ${fmt(best.year1Tax)}). Net after-tax total: <strong>${fmt(best.netAfterTax)}</strong>.</p>
        </div>
        <div class="pr-kpi-row">
          <div class="pr-kpi">
            <span class="pr-label">Effective rate</span>
            <strong>${fmtPct(best.effectiveRate)} vs ${fmtPct(s1.effectiveRate)}</strong>
            ${res.bestLabel} vs. waiting
          </div>
          <div class="pr-kpi">
            <span class="pr-label">Year 10 tax</span>
            <strong>${fmt(best.year10Tax)} vs ${fmt(s1.year10Tax)}</strong>
            Avoids lump-sum spike
          </div>
        </div>
      </section>

      <h2 class="pr-section-title">Assumptions</h2>
      <div class="pr-assumptions">
        <div class="pr-cell"><span class="pr-label">Starting balance</span><strong>${fmt(p.balance)}</strong></div>
        <div class="pr-cell"><span class="pr-label">Annual income (${p.incomeType})</span><strong>${fmt(p.baseIncome)}</strong></div>
        <div class="pr-cell"><span class="pr-label">Filing status</span><strong>${statusLabel}</strong></div>
        <div class="pr-cell"><span class="pr-label">2026 Std. deduction applied</span><strong>${fmt(res.stdDeduction)}</strong></div>
        <div class="pr-cell"><span class="pr-label">State tax</span><strong>${stateLabel} (${fmtPct(res.stateRate * 100, 1)})</strong></div>
        <div class="pr-cell"><span class="pr-label">Expected annual return</span><strong>${fmtPct(p.annualGrowthRate)}</strong></div>
        <div class="pr-cell"><span class="pr-label">Owner died</span><strong>${p.diedAfterRBD ? 'Age 73 or older (RMDs req.)' : 'Before age 73'}</strong></div>
        <div class="pr-cell"><span class="pr-label">Beneficiary age (Yr 1)</span><strong>${p.beneficiaryAge}</strong></div>
        <div class="pr-cell"><span class="pr-label">Income growth</span><strong>${fmtPct(p.incomeGrowthRate)}/yr</strong></div>
      </div>

      <h2 class="pr-section-title">Strategy comparison — 10-year totals</h2>
      <table class="pr-table">
        <thead>
          <tr>
            <th>Strategy</th>
            <th>Total 10-yr tax</th>
            <th>Net after-tax payout</th>
            <th>Year 10 tax</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Wait for Year 10 (minimums only)</td>
            <td class="col-warn">${fmt(s1.totalTax)}</td>
            <td>${fmt(s1.netAfterTax)}</td>
            <td class="col-warn">${fmt(s1.year10Tax)}</td>
          </tr>
          <tr>
            <td>Equal annual plan${res.bestKey === 2 ? ' <span class="pr-badge">Lowest tax</span>' : ''}</td>
            <td>${fmt(s2.totalTax)}</td>
            <td>${fmt(s2.netAfterTax)}</td>
            <td>${fmt(s2.year10Tax)}</td>
          </tr>
          <tr>
            <td>Bracket smoothing${res.bestKey === 3 ? ' <span class="pr-badge">Lowest tax</span>' : ''}</td>
            <td>${fmt(s3.totalTax)}</td>
            <td>${fmt(s3.netAfterTax)}</td>
            <td>${fmt(s3.year10Tax)}</td>
          </tr>
        </tbody>
      </table>

      <h2 class="pr-section-title">${res.bestLabel} — year-by-year schedule</h2>
      <table class="pr-table">
        <thead>
          <tr>
            <th>Year</th>
            <th>Starting balance</th>
            <th>Withdrawal</th>
            <th>Estimated tax</th>
            <th>Effective rate</th>
            <th>Ending balance</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot>
          <tr>
            <td>Totals</td>
            <td></td>
            <td>${fmt(best.totalWithdrawn)}</td>
            <td>${fmt(best.totalTax)}</td>
            <td>${fmtPct(best.effectiveRate)}</td>
            <td>$0</td>
          </tr>
        </tfoot>
      </table>

      <h2 class="pr-section-title">Annual withdrawals — visual comparison</h2>
      <div class="pr-chart">${renderInheritedChartSvg(s1.schedule, best.schedule, res.bestLabel, 'Print')}</div>
      <p class="pr-caption">Red bars: waiting until Year 10. Green bars: ${res.bestLabel}. Note: waiting compounds longer inside the tax-deferred account, so gross payout totals differ when expected return is above 0%.</p>

      <footer class="pr-footer">
        <p><strong>Methodology:</strong> Official 2026 IRS ordinary-income brackets (${statusLabel}) and IRS Pub 590-B Table I Single Life Expectancy divisors applied to prior Dec 31 ending balances when RMDs are required. Educational estimate only — review with a licensed CPA or CFP before executing distributions.</p>
        <p>© ${new Date().getFullYear()} IRACALCULATOR (iracalculator.online)</p>
      </footer>
    `;
  }

  // -----------------------------------------------------------------
  // SCHEDULED SINGLE-FRAME UPDATE (deduplicates rapid slider/input events)
  // -----------------------------------------------------------------
  function scheduleRender(fn) {
    if (pendingUpdate) return;
    pendingUpdate = true;
    requestAnimationFrame(() => {
      pendingUpdate = false;
      fn();
    });
  }

  function syncSlider(inputId, sliderId, onChange) {
    const input = document.getElementById(inputId);
    const slider = document.getElementById(sliderId);
    if (!input || !slider) return;

    slider.addEventListener('input', () => {
      input.value = slider.value;
      scheduleRender(onChange);
    });

    input.addEventListener('input', () => {
      const n = parseFinite(input.value, NaN);
      if (Number.isFinite(n)) {
        slider.value = Math.min(parseFloat(slider.max), Math.max(parseFloat(slider.min), n));
      }
      scheduleRender(onChange);
    });
  }

  function applyInheritedPreset(data) {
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
    inspectedScenarioKey = null;
    syncCustomStateVisibility();
    renderInherited();
  }

  // Mobile/Tablet view switcher (Inherited IRA panel)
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
    hydrateFromUrl();

    // 1. Suite tab switcher with keyboard ArrowLeft/ArrowRight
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

    // 2. Inherited IRA slider sync (deduplicated)
    syncSlider('input-balance', 'slider-balance', renderInherited);
    syncSlider('input-income', 'slider-income', renderInherited);
    syncSlider('input-growth', 'slider-growth', renderInherited);

    // Non-slider inputs in Inherited form
    ['input-state', 'input-custom-state', 'input-death-year', 'input-age', 'input-income-growth'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      const evt = el.tagName === 'SELECT' ? 'change' : 'input';
      el.addEventListener(evt, () => scheduleRender(renderInherited));
    });

    // Radio groups (filing_status, income_type, rbd_status)
    document.querySelectorAll('#calc-form input[type="radio"]').forEach(radio => {
      radio.addEventListener('change', () => {
        document.querySelectorAll(`input[name="${radio.name}"]`).forEach(r => {
          const tile = r.closest('.radio-tile, .seg-pill');
          if (tile) tile.classList.toggle('active', r.checked);
        });
        inspectedScenarioKey = null;
        scheduleRender(renderInherited);
      });
    });

    // Preset pills (excluding Reset!)
    document.querySelectorAll('.btn-preset[data-balance]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.btn-preset[data-balance]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        applyInheritedPreset({
          balance: parseFloat(btn.dataset.balance),
          income: btn.dataset.income ? parseFloat(btn.dataset.income) : undefined,
          growth: btn.dataset.growth ? parseFloat(btn.dataset.growth) : undefined
        });
      });
    });

    // Reset button (independent handler — never triggers preset click)
    const resetBtn = document.getElementById('btn-reset-defaults');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        document.querySelectorAll('.btn-preset[data-balance]').forEach(b => {
          b.classList.toggle('active', b.dataset.balance === '250000');
        });
        applyInheritedPreset(INH_DEFAULTS);
      });
    }

    // Interactive strategy comparison cards
    document.querySelectorAll('.scenario-card[data-scenario]').forEach(card => {
      const activate = () => {
        inspectedScenarioKey = Number(card.dataset.scenario);
        renderInherited();
      };
      card.addEventListener('click', activate);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          activate();
        }
      });
    });

    // Schedule Table / Cards view toggle
    const btnTable = document.getElementById('btn-view-table');
    const btnCards = document.getElementById('btn-view-cards');
    const tableContainer = document.getElementById('schedule-table-container');
    const cardsContainer = document.getElementById('schedule-cards-container');
    if (btnTable && btnCards && tableContainer && cardsContainer) {
      btnTable.setAttribute('aria-pressed', 'true');
      btnCards.setAttribute('aria-pressed', 'false');
      btnTable.addEventListener('click', () => {
        btnTable.classList.add('active');
        btnCards.classList.remove('active');
        btnTable.setAttribute('aria-pressed', 'true');
        btnCards.setAttribute('aria-pressed', 'false');
        tableContainer.style.display = 'block';
        cardsContainer.style.display = 'none';
      });
      btnCards.addEventListener('click', () => {
        btnCards.classList.add('active');
        btnTable.classList.remove('active');
        btnCards.setAttribute('aria-pressed', 'true');
        btnTable.setAttribute('aria-pressed', 'false');
        tableContainer.style.display = 'none';
        cardsContainer.style.display = 'grid';
      });
      if (window.innerWidth <= 640) {
        btnCards.classList.add('active');
        btnTable.classList.remove('active');
        btnCards.setAttribute('aria-pressed', 'true');
        btnTable.setAttribute('aria-pressed', 'false');
        tableContainer.style.display = 'none';
        cardsContainer.style.display = 'grid';
      }
    }

    // Print Report (lazy build right before print!)
    const printBtn = document.getElementById('btn-print-report');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        buildPrintReport();
        window.print();
      });
    }
    window.addEventListener('beforeprint', buildPrintReport);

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

    // Support in-page fragment links (#tab=...) cleanly without full reload
    window.addEventListener('hashchange', () => {
      if (window.location.hash.includes('=')) {
        hydrateFromUrl();
        switchSuite(activeSuite);
      }
    });

    // Initial render for active suite
    switchSuite(activeSuite);
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
