/**
 * Static Default Pre-Renderer for IRA Calculator Pages
 * Powered directly by ../assets/js/tax-data.js — zero duplicated math.
 *
 * Ensures non-JS AI search crawlers (OAI-SearchBot, PerplexityBot, Claude-SearchBot)
 * and initial Googlebot/Bingbot HTML fetches see the complete default outputs,
 * 50-state dropdown options, IRS citations, and projection tables (matching
 * assets/js/calculator.js verbatim so client hydration causes zero layout shift).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STATE_TAX_LIST,
  FILING_STATUS_LABELS,
  DEFAULT_INHERITED_PARAMS,
  getTaxYearConfig,
  evaluateInheritedScenarioContract,
  runRothVsTradSimulation,
  runRmdSimulation
} from '../assets/js/tax-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function fmt(num) {
  const val = Math.round(Number(num) || 0);
  return (val < 0 ? '-$' : '$') + Math.abs(val).toLocaleString('en-US');
}

function fmtSigned(num) {
  const val = Math.round(Number(num) || 0);
  if (val === 0) return '$0';
  return (val > 0 ? '+$' : '-$') + Math.abs(val).toLocaleString('en-US');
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

/**
 * Replace the inner HTML of the element matching id="<id>" using balanced tag depth tracking.
 * Safe for nested tags (e.g. <div> containing nested <div>s) and 100% idempotent.
 */
function replaceInnerById(html, id, newInner) {
  const openRe = new RegExp(`<([a-z0-9]+)\\b[^>]*\\bid="${id}"[^>]*>`, 'i');
  const openMatch = openRe.exec(html);
  if (!openMatch) {
    throw new Error(`Element #${id} not found during pre-render`);
  }

  const tag = openMatch[1].toLowerCase();
  const contentStart = openMatch.index + openMatch[0].length;
  const tagTokenRe = new RegExp(`<(\\/)?${tag}\\b[^>]*>`, 'gi');
  tagTokenRe.lastIndex = contentStart;

  let depth = 1;
  let token;
  while ((token = tagTokenRe.exec(html)) !== null) {
    const isClosing = token[1] === '/';
    const isSelfClosing = /\/\s*>$/.test(token[0]);
    if (isClosing) depth -= 1;
    else if (!isSelfClosing) depth += 1;

    if (depth === 0) {
      return html.slice(0, contentStart) + newInner + html.slice(token.index);
    }
  }

  throw new Error(`Unclosed <${tag} id="${id}"> tag during pre-render`);
}

function buildStateSelectHtml() {
  const noTax = STATE_TAX_LIST.filter(s => s.group === 'no-tax' || s.group === 'ira-exempt');
  const taxed = STATE_TAX_LIST.filter(s => s.group === 'state');
  const opt = (val, label, selected = false) =>
    `<option value="${val}"${selected ? ' selected' : ''}>${escapeHtml(label)}</option>`;

  return [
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

function buildInheritedDefaults() {
  const contract = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, taxYear: 2026 });
  const res = contract.primaryResult;
  const comp = contract.primaryComparison;
  const a = comp.sharedAssumptions;
  const t = comp.totals;
  const cfg = comp.taxYearConfig;
  const altMeta = comp.alternativeMeta;
  const rc = contract.assumptionsSummary.ruleClassification;
  const tx = contract.assumptionsSummary.taxAssumptions;
  const gr = contract.assumptionsSummary.growthAssumptions;
  const statePct = fmtPct(res.stateRate * 100, res.stateRate === 0 ? 0 : 1);

  const assumptionsGridHtml = `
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

  const traceBodyHtml = contract.calculationTrace.map(row => `
      <tr>
        <th scope="row"><strong>Yr ${row.year} (${row.calendarYear})</strong><span class="trace-sub">Age ${row.age}${row.penaltyReliefYear ? ' · IRS 2021–24 relief' : ''}</span></th>
        <td class="tabular-nums" data-label="Start bal. + growth">${fmt(row.startingBalance)} + ${fmt(row.growth)}<span class="trace-sub">= ${fmt(row.balanceBefore)} pre-w/d (${fmtPct(row.growthRatePct)})</span></td>
        <td class="tabular-nums" data-label="RMD floor &amp; IRS rule">${escapeHtml(row.rmdFormula)}<span class="trace-sub"><a href="${row.rmdUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(row.rmdCitation)}</a>${row.penaltyReliefYear ? ' · <a href="https://www.irs.gov/forms-pubs/about-form-5329" target="_blank" rel="noopener noreferrer">Notices 2022-53/2023-54/2024-35</a>' : ''}</span></td>
        <td class="tabular-nums" data-label="Taxable base">${fmt(row.taxableBase)}<span class="trace-sub"><a href="${row.bracketsUrl}" target="_blank" rel="noopener noreferrer">${escapeHtml(row.stdDedCitation)}</a></span></td>
        <td class="tabular-nums" data-label="Smoothed w/d → tax">${fmt(row.optWithdrawal)} &rarr; <strong>${fmt(row.optTotalTax)}</strong><span class="trace-sub">Fed ${fmt(row.optFederalTax)} + State ${fmt(row.optStateTax)} · ${row.optTopBracket}% top</span></td>
        <td class="tabular-nums" data-label="Net payout &amp; end bal.">${fmt(row.optNetDistribution)} net<span class="trace-sub">End bal.: ${fmt(row.optEndingBalance)}</span></td>
      </tr>
  `).join('');

  const reviewChecklistHtml = `
      <li class="setup-review-item status-ok"><div><strong>1. Account &amp; tax year</strong><span>${escapeHtml(rc.accountLabel)} · ${rc.taxYear} IRS rules</span></div></li>
      <li class="setup-review-item status-ok"><div><strong>2. Beneficiary category</strong><span>${escapeHtml(rc.beneficiaryLabel)}</span></div></li>
      <li class="setup-review-item status-ok"><div><strong>3. Dates &amp; owner RBD</strong><span>Owner died in ${rc.ownerDeathYear} (deadline Dec 31, ${rc.finalDeadlineDate.slice(0, 4)}) · On or after RBD (annual Table I RMDs)</span></div></li>
      <li class="setup-review-item status-ok"><div><strong>4. User assumptions</strong><span>${fmt(a.balance)} balance · ${fmt(a.baseIncome)} ${escapeHtml(a.incomeType)} · ${fmtPct(a.annualGrowthRate)} return · ${statePct} state</span></div></li>
  `;

  const taxClause = Math.abs(t.taxDiff) < 1
    ? `virtually identical cumulative tax (${fmt(t.optTotalTax)})`
    : `${fmt(Math.abs(t.taxDiff))} ${t.taxDiff < 0 ? 'lower' : 'higher'} cumulative estimated tax (${fmt(t.optTotalTax)} vs. ${fmt(t.altTotalTax)})`;
  const netClause = Math.abs(t.netAfterTaxDiff) < 1
    ? `equal nominal net payouts (${fmt(t.optNetAfterTax)})`
    : `${fmt(Math.abs(t.netAfterTaxDiff))} ${t.netAfterTaxDiff > 0 ? 'higher' : 'lower'} nominal uninvested net payouts (${fmt(t.optNetAfterTax)} vs. ${fmt(t.altNetAfterTax)})`;

  const tbody = comp.rows.map(r => `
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

  const tfoot = `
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

  const provenance = `
      <div class="provenance-grid">
        <div class="provenance-block" id="modified-inputs-box">
          <h4>Active &amp; modified inputs (Tax Year ${comp.taxYear})</h4>
          <p class="modified-none">Using calculator default example assumptions. Adjust any field to compare your own figures locally.</p>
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

  return {
    'input-state': buildStateSelectHtml(),
    'assumptions-summary-grid': assumptionsGridHtml,
    'calc-trace-tbody': traceBodyHtml,
    'setup-review-checklist': reviewChecklistHtml,
    'hero-plan-badge': `Tax Year ${comp.taxYear} · Frozen-Bracket Illustration · Not Advice`,
    'comparison-shared-hint': `Identical balance, growth, Tax Year ${comp.taxYear}, income & state assumptions`,
    'hero-total-tax': `${fmt(t.optTotalTax)} (${fmtPct(t.optEffectiveRate)})`,
    'hero-total-tax-sub': `Alt: ${fmt(t.altTotalTax)} (${fmtPct(t.altEffectiveRate)}) · Diff: ${fmtSigned(t.taxDiff)}`,
    'hero-net-total': fmt(t.optNetAfterTax),
    'hero-net-sub': `Alt: ${fmt(t.altNetAfterTax)} · Diff: ${fmtSigned(t.netAfterTaxDiff)} (uninvested)`,
    'hero-total-growth': fmt(t.optTotalGrowth),
    'hero-growth-sub': `Alt: ${fmt(t.altTotalGrowth)} at ${fmtPct(a.annualGrowthRate)}/yr (assumption)`,
    'hero-y1-withdrawal': fmt(comp.rows[0].optWithdrawal),
    'hero-y1-tax': `Alt: ${fmt(comp.rows[0].altWithdrawal)} · Est. tax: ${fmt(comp.rows[0].optTax)} vs. ${fmt(comp.rows[0].altTax)}`,
    'hero-y10-withdrawal': fmt(comp.rows[9].optWithdrawal),
    'hero-y10-tax': `Alt: ${fmt(comp.rows[9].altWithdrawal)} · Est. tax: ${fmt(t.optYear10Tax)} vs. ${fmt(t.altYear10Tax)}`,
    'mobile-summary-text': `Tax: ${fmt(t.optTotalTax)} vs ${fmt(t.altTotalTax)} · Net: ${fmt(t.optNetAfterTax)} vs ${fmt(t.altNetAfterTax)}`,
    'savings-basis': `<strong>Tradeoff summary (${comp.taxYear} rules, unindexed):</strong> Compared to <strong>${escapeHtml(altMeta.shortName)}</strong>, Tax-bracket smoothing models ${taxClause}, ${netClause}, and ${fmt(t.optTotalGrowth)} vs. ${fmt(t.altTotalGrowth)} in assumed compounding growth at ${fmtPct(a.annualGrowthRate)}/yr. Lower total tax does not automatically mean higher nominal wealth when positive growth compounds longer inside the deferred account.`,
    'opt-total-withdrawn': fmt(t.optTotalWithdrawn),
    'opt-total-tax': `${fmt(t.optTotalTax)} (${fmtPct(t.optEffectiveRate)})`,
    'opt-year10-tax': fmt(t.optYear10Tax),
    'opt-net': fmt(t.optNetAfterTax),
    'alt-total-withdrawn': fmt(t.altTotalWithdrawn),
    'alt-total-tax': `${fmt(t.altTotalTax)} (${fmtPct(t.altEffectiveRate)})`,
    'alt-year10-tax': fmt(t.altYear10Tax),
    'alt-net': fmt(t.altNetAfterTax),
    'comparison-note': `Both strategies share identical ${fmt(a.balance)} starting balance, ${fmtPct(a.annualGrowthRate)} return, ${comp.taxYear} brackets, income, and state rate. Timing shifts tax-deferred compounding, so gross payouts differ (${fmt(t.optTotalWithdrawn)} vs. ${fmt(t.altTotalWithdrawn)}).`,
    'schedule-tbody': tbody,
    'schedule-tfoot': tfoot,
    'decade-takeaway': provenance
  };
}

function buildRvtDefaults() {
  const cfg = getTaxYearConfig(2026);
  const res = runRothVsTradSimulation({
    taxYear: 2026,
    currentBalance: 25000,
    annualContribution: 7500,
    currentAge: 35,
    retirementAge: 65,
    annualReturn: 7.0,
    currentTaxRate: 22,
    retirementTaxRate: 15,
    stateTaxRate: 5.0
  });

  const badgeText = res.winner === 'roth'
    ? `Higher projected balance: Roth IRA (${res.taxYear} rules)`
    : res.winner === 'traditional'
      ? `Higher projected balance: Traditional + side fund (${res.taxYear} rules)`
      : `Essentially tied (${res.taxYear} rules)`;

  const winnerDesc = res.winner === 'roth'
    ? (res.retCombinedPct > res.nowCombinedPct
      ? `Modeled retirement rate (${fmtPct(res.retCombinedPct)}) exceeds current rate (${fmtPct(res.nowCombinedPct)}).`
      : `Even with a lower retirement rate (${fmtPct(res.retCombinedPct)} vs. ${fmtPct(res.nowCombinedPct)}), taxable capital-gains drag on the side fund narrows Traditional's edge.`)
    : res.winner === 'traditional'
      ? `Current combined rate (${fmtPct(res.nowCombinedPct)}) exceeds modeled retirement rate (${fmtPct(res.retCombinedPct)}), so upfront tax savings + side fund project higher after-tax wealth.`
      : 'With identical modeled rates, both accounts produce nearly equal after-tax proceeds.';

  const rows = res.schedule.length > 15
    ? res.schedule.filter((r, i) => i === 0 || i === res.schedule.length - 1 || r.age % 5 === 0)
    : res.schedule;

  const tbody = rows.map(r => `
        <tr>
          <th scope="row"><strong>Age ${r.age}</strong> <span class="sub-age">(Yr ${r.year})</span></th>
          <td class="tabular-nums" data-label="Contribution">${fmt(r.contribution)}</td>
          <td class="tabular-nums" data-label="Gross IRA">${fmt(r.grossBalance)}</td>
          <td class="col-optimized tabular-nums" data-label="Roth after-tax">${fmt(r.rothAfterTax)}</td>
          <td class="tabular-nums" data-label="Trad. + side fund">${fmt(r.tradAfterTaxWithSideFund)}</td>
        </tr>
      `).join('');

  return {
    'rvt-winner-badge': badgeText,
    'rvt-years-label': `At age ${res.params.retirementAge} (${res.years} yrs)`,
    'rvt-advantage': res.winner === 'tie' ? '$0' : fmt(res.advantageAbs),
    'rvt-roth-final': fmt(res.rothFinal),
    'rvt-trad-final': fmt(res.tradFinal),
    'rvt-trad-account-only': fmt(res.tradAccountOnlyFinal),
    'rvt-trad-side-fund': fmt(res.tradSideFundFinal),
    'rvt-cashflow-note': `Equal out-of-pocket cash flow: ${fmt(res.equalOutOfPocketAnnualCost)}/yr after-tax into Roth vs. ${fmt(res.equalOutOfPocketAnnualCost)}/yr pre-tax into Traditional + ${fmt(res.annualTaxSavingsReinvested)}/yr upfront tax savings invested in a taxable side fund (15% LTCG drag).`,
    'rvt-winner-desc': `${winnerDesc} Source: ${cfg.limitsSource}. Illustrative — not guaranteed.`,
    'rvt-schedule-tbody': tbody
  };
}

function buildRmdDefaults() {
  const res = runRmdSimulation({
    taxYear: 2026,
    priorBalance: 500000,
    currentAge: 73,
    ownerBirthYear: 1953,
    annualReturn: 5.0,
    taxRate: 22
  });

  const tbody = res.schedule.map(row => `
        <tr>
          <th scope="row"><strong>Age ${row.age}</strong> <span class="sub-age">(${row.calendarYear})</span></th>
          <td class="tabular-nums" data-label="Start balance">${fmt(row.startingBalance)}</td>
          <td class="tabular-nums" data-label="IRS factor">${row.divisor.toFixed(1)}</td>
          <td class="col-optimized tabular-nums" data-label="Required RMD">${fmt(row.rmd)}</td>
          <td class="tabular-nums" data-label="Est. tax">${fmt(row.tax)}</td>
          <td class="tabular-nums" data-label="End balance">${fmt(row.endingBalance)}</td>
        </tr>
      `).join('');

  return {
    'rmd-total-10yr': fmt(res.totalRmd),
    'rmd-year1-amount': fmt(res.year1.rmd),
    'rmd-deadline-sub': res.isFirstRmdYear ? `First RMD RBD: ${res.firstDistributionDeadline}` : `Annual deadline: ${res.firstDistributionDeadline}`,
    'rmd-year1-divisor': `${res.year1.divisor.toFixed(1)} (${fmtPct(res.year1.pctOfBalance, 2)})`,
    'rmd-year1-tax': fmt(res.year1.tax),
    'rmd-year1-net': fmt(res.year1.net),
    'rmd-year1-sub': `Prior Dec 31 balance ${fmt(res.params.priorBalance)} ÷ IRS Table III factor ${res.year1.divisor.toFixed(1)} (age ${res.year1.age}, birth year ${res.ownerBirthYear}). ${res.deadlineNote}`,
    'rmd-schedule-tbody': tbody
  };
}

function applyMap(filePath, map) {
  let html = fs.readFileSync(filePath, 'utf8');
  for (const [id, inner] of Object.entries(map)) {
    html = replaceInnerById(html, id, inner);
  }
  fs.writeFileSync(filePath, html, 'utf8');
}

const inhMap = buildInheritedDefaults();
const rvtMap = buildRvtDefaults();
const rmdMap = buildRmdDefaults();

applyMap(path.join(rootDir, 'index.html'), { ...inhMap, ...rvtMap, ...rmdMap });
applyMap(path.join(rootDir, 'roth-vs-traditional-ira-calculator.html'), rvtMap);
applyMap(path.join(rootDir, 'rmd-calculator.html'), rmdMap);

console.log('Pre-rendered default 2026 snapshots & 50-state selector into index.html, roth-vs-traditional-ira-calculator.html, and rmd-calculator.html.');
