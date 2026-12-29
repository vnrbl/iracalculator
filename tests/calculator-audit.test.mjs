/**
 * Independent Calculation Audit — Unit & Property-Based Test Suite
 * Runs via `node --test tests/calculator-audit.test.mjs`
 *
 * CRITICAL QA RULE: Every expected value in reference-fixture tests is derived
 * independently from IRS Rev. Proc. 2025-32, IRS Pub 590-B, T.D. 10001, or
 * closed-form algebra — NEVER computed by calling the production function.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../worker.js';
import {
  DEVELOPER_CREDIT_CONFIG,
  renderDeveloperCreditHtml,
  injectDeveloperCreditIntoHtml
} from '../assets/js/components/developer-credit.js';
import {
  TAX_BRACKETS_2026,
  TAX_BRACKETS_2027,
  STANDARD_DEDUCTION_2026,
  STANDARD_DEDUCTION_2027,
  STATE_TAX_LABELS,
  IRA_LIMITS_2026,
  IRA_LIMITS_2027,
  SINGLE_LIFE_TABLE,
  UNIFORM_LIFETIME_TABLE,
  INHERITED_IRA_RULE_MATRIX,
  DEFAULT_INHERITED_PARAMS,
  ALTERNATIVE_DEFINITIONS,
  roundCents,
  parseFinite,
  resolveStateRate,
  toTaxableBase,
  getApplicableRmdAge,
  determineOwnerRbdStatus,
  validateOwnerDeathYear,
  validateInheritedAssumptions,
  validateRothVsTradAssumptions,
  validateRmdAssumptions,
  computeIraEligibility,
  classifyInheritedScenario,
  describeModifiedInputs,
  getSingleLifeDivisor,
  getUniformLifetimeDivisor,
  calculateFederalTax,
  calculateIncrementalTax,
  getTopBracketRate,
  getIraLimit,
  getIraLimit2026,
  runInheritedSimulation,
  buildScenarioComparison,
  buildComparisonCsv,
  buildContractCsv,
  evaluateInheritedScenarioContract,
  checkTenYearAgeGapEligibility,
  parseLocaleNumber,
  formatUsd,
  formatSignedUsd,
  formatPercent,
  sanitizeCsvCell,
  runRothVsTradSimulation,
  runRmdSimulation
} from '../assets/js/tax-data.js';

const EPS = 1e-6;
const approxEq = (actual, expected, tol = 1e-4, msg = '') => {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg ? msg + ' — ' : ''}expected ${expected}, got ${actual} (diff ${Math.abs(actual - expected)})`
  );
};

// Deterministic seeded PRNG (Mulberry32) for reproducible property-based tests
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// =========================================================================
// 1. 2026 FEDERAL TAX BRACKET BOUNDARIES (IRS Rev. Proc. 2025-32 — Hand-Computed)
// =========================================================================
test('2026 Federal tax brackets: exact hand-computed kink points for Single, MFJ, and HOH', () => {
  // Single: 10% to 12,400 | 12% to 50,400 | 22% to 105,700 | 24% to 201,775 | 32% to 256,225 | 35% to 640,600
  const singleKinks = [
    [0, 0.00, 10],
    [12400, 1240.00, 10],
    [12401, 1240.12, 12],
    [50400, 5800.00, 12],      // 1240 + 38000*0.12 = 5800
    [50401, 5800.22, 22],
    [105700, 17966.00, 22],    // 5800 + 55300*0.22 = 17966
    [105701, 17966.24, 24],
    [201775, 41024.00, 24],    // 17966 + 96075*0.24 = 41024
    [201776, 41024.32, 32],
    [256225, 58448.00, 32],    // 41024 + 54450*0.32 = 58448
    [256226, 58448.35, 35],
    [640600, 192979.25, 35],   // 58448 + 384375*0.35 = 192979.25
    [640601, 192979.62, 37]
  ];
  for (const [inc, expectedTax, expectedTop] of singleKinks) {
    approxEq(calculateFederalTax(inc, 'single'), expectedTax, 1e-6, `single $${inc}`);
    assert.equal(getTopBracketRate(inc, 'single'), expectedTop, `single top bracket $${inc}`);
  }

  // Married Filing Jointly: 10% to 24,800 | 12% to 100,800 | 22% to 211,400 | 24% to 403,550 | 32% to 512,450 | 35% to 768,700
  const mfjKinks = [
    [24800, 2480.00, 10],
    [100800, 11600.00, 12],    // 2480 + 76000*0.12 = 11600
    [211400, 35932.00, 22],    // 11600 + 110600*0.22 = 35932
    [403550, 82048.00, 24],    // 35932 + 192150*0.24 = 82048
    [512450, 116896.00, 32],   // 82048 + 108900*0.32 = 116896
    [768700, 206583.50, 35],   // 116896 + 256250*0.35 = 206583.50
    [768701, 206583.87, 37]
  ];
  for (const [inc, expectedTax, expectedTop] of mfjKinks) {
    approxEq(calculateFederalTax(inc, 'married'), expectedTax, 1e-6, `mfj $${inc}`);
    assert.equal(getTopBracketRate(inc, 'married'), expectedTop, `mfj top bracket $${inc}`);
  }

  // Head of Household: 10% to 17,700 | 12% to 67,450 | 22% to 105,700 | 24% to 201,750 | 32% to 256,200 | 35% to 640,600
  const hohKinks = [
    [17700, 1770.00, 10],
    [67450, 7740.00, 12],      // 1770 + 49750*0.12 = 7740
    [105700, 16155.00, 22],    // 7740 + 38250*0.22 = 16155
    [201750, 39207.00, 24],    // 16155 + 96050*0.24 = 39207
    [256200, 56631.00, 32],    // 39207 + 54450*0.32 = 56631
    [640600, 191171.00, 35],   // 56631 + 384400*0.35 = 191171
    [640601, 191171.37, 37]
  ];
  for (const [inc, expectedTax, expectedTop] of hohKinks) {
    approxEq(calculateFederalTax(inc, 'hoh'), expectedTax, 1e-6, `hoh $${inc}`);
    assert.equal(getTopBracketRate(inc, 'hoh'), expectedTop, `hoh top bracket $${inc}`);
  }
});

test('2026 Standard Deduction conversion (Gross vs. Taxable)', () => {
  assert.equal(STANDARD_DEDUCTION_2026.single, 16100);
  assert.equal(STANDARD_DEDUCTION_2026.married, 32200);
  assert.equal(STANDARD_DEDUCTION_2026.hoh, 24150);

  assert.equal(toTaxableBase(100000, 'single', 'gross'), 83900);
  assert.equal(toTaxableBase(100000, 'married', 'gross'), 67800);
  assert.equal(toTaxableBase(100000, 'hoh', 'gross'), 75850);
  assert.equal(toTaxableBase(10000, 'single', 'gross'), 0); // clamped at 0
  assert.equal(toTaxableBase(100000, 'single', 'taxable'), 100000);
});

// =========================================================================
// 2. VERBATIM IRS PUB 590-B TABLES I & III BOUNDARIES
// =========================================================================
test('IRS Pub 590-B Table I (ages 0–120) and Table III (ages 72–120) exact boundary values', () => {
  assert.equal(Object.keys(SINGLE_LIFE_TABLE).length, 121);
  assert.equal(getSingleLifeDivisor(0), 84.6);
  assert.equal(getSingleLifeDivisor(10), 74.9);
  assert.equal(getSingleLifeDivisor(18), 67.0);
  assert.equal(getSingleLifeDivisor(45), 41.0);
  assert.equal(getSingleLifeDivisor(50), 36.2);
  assert.equal(getSingleLifeDivisor(73), 16.4);
  assert.equal(getSingleLifeDivisor(99), 3.0);
  assert.equal(getSingleLifeDivisor(100), 2.8);
  assert.equal(getSingleLifeDivisor(101), 2.6);
  assert.equal(getSingleLifeDivisor(102), 2.5);
  assert.equal(getSingleLifeDivisor(106), 2.1);
  assert.equal(getSingleLifeDivisor(110), 2.0);
  assert.equal(getSingleLifeDivisor(118), 1.4);
  assert.equal(getSingleLifeDivisor(119), 1.1);
  assert.equal(getSingleLifeDivisor(120), 1.0);
  assert.equal(getSingleLifeDivisor(125), 1.0);

  assert.equal(Object.keys(UNIFORM_LIFETIME_TABLE).length, 49);
  assert.equal(getUniformLifetimeDivisor(72), 27.4);
  assert.equal(getUniformLifetimeDivisor(73), 26.5);
  assert.equal(getUniformLifetimeDivisor(85), 16.0);
  assert.equal(getUniformLifetimeDivisor(105), 4.6);
  assert.equal(getUniformLifetimeDivisor(106), 4.3);
  assert.equal(getUniformLifetimeDivisor(110), 3.5);
  assert.equal(getUniformLifetimeDivisor(115), 2.9);
  assert.equal(getUniformLifetimeDivisor(120), 2.0);
  assert.equal(getUniformLifetimeDivisor(125), 2.0);
});

// =========================================================================
// 3. DATED RULE MATRIX, DEADLINES, INVALID DATES & UNSUPPORTED SCOPE
// =========================================================================
test('Dated rule matrix & deadline validation (2020–2026 supported; pre-2020/invalid rejected)', () => {
  assert.equal(INHERITED_IRA_RULE_MATRIX.filter(r => r.supported).length, 2);
  assert.ok(INHERITED_IRA_RULE_MATRIX.filter(r => !r.supported).length >= 5);

  // 2020 death -> first year 2021, deadline 2030-12-31, relief flags 2021–2024
  const d2020 = validateOwnerDeathYear(2020);
  assert.equal(d2020.valid, true);
  assert.equal(d2020.firstDistributionYear, 2021);
  assert.equal(d2020.finalDeadlineDate, '2030-12-31');

  const sim2020 = runInheritedSimulation({ ownerDeathYear: 2020, diedAfterRBD: true, balance: 200000 });
  assert.equal(sim2020.finalDeadlineDate, '2030-12-31');
  assert.equal(sim2020.scenario1.schedule[0].calendarYear, 2021);
  assert.equal(sim2020.scenario1.schedule[0].penaltyReliefYear, true);  // 2021
  assert.equal(sim2020.scenario1.schedule[3].calendarYear, 2024);
  assert.equal(sim2020.scenario1.schedule[3].penaltyReliefYear, true);  // 2024
  assert.equal(sim2020.scenario1.schedule[4].calendarYear, 2025);
  assert.equal(sim2020.scenario1.schedule[4].penaltyReliefYear, false); // 2025 enforced

  // Valid ISO leap-day date
  assert.equal(validateOwnerDeathYear('2024-02-29').valid, true);

  // Invalid / unsupported dates
  assert.equal(validateOwnerDeathYear('2025-02-30').code, 'invalid_date');
  assert.equal(validateOwnerDeathYear('2023-02-29').code, 'invalid_date');
  assert.equal(validateOwnerDeathYear('not-a-date').code, 'invalid_date');
  assert.equal(validateOwnerDeathYear(NaN).code, 'invalid_date');
  assert.equal(validateOwnerDeathYear('').code, 'invalid_date');
  assert.equal(validateOwnerDeathYear(2019).code, 'unsupported_pre_secure_act');
  assert.equal(validateOwnerDeathYear('2019-12-31').code, 'unsupported_pre_secure_act');
  assert.equal(validateOwnerDeathYear(2027).code, 'future_death_date');

  // Supported vs. unsupported beneficiary/account classifications
  assert.equal(classifyInheritedScenario({ accountType: 'traditional_inherited', beneficiaryClass: 'non_eligible_designated_beneficiary', ownerDeathYear: 2025, diedAfterRBD: true }).supported, true);
  assert.equal(classifyInheritedScenario({ accountType: 'traditional_inherited', beneficiaryClass: 'non_eligible_designated_beneficiary', ownerDeathYear: 2025, diedAfterRBD: false }).supported, true);
  assert.equal(classifyInheritedScenario({ accountType: 'roth_inherited', ownerDeathYear: 2025 }).supported, false);
  assert.equal(classifyInheritedScenario({ beneficiaryClass: 'surviving_spouse', ownerDeathYear: 2025 }).supported, false);
  assert.equal(classifyInheritedScenario({ beneficiaryClass: 'eligible_designated_beneficiary', ownerDeathYear: 2025 }).supported, false);
  assert.equal(classifyInheritedScenario({ beneficiaryClass: 'non_designated_beneficiary', ownerDeathYear: 2025 }).supported, false);
  assert.equal(classifyInheritedScenario({ ownerDeathYear: 2019 }).supported, false);
});

// =========================================================================
// 4. INDEPENDENT CLOSED-FORM REFERENCE FIXTURES
// =========================================================================
test('Reference Fixture A: Pre-RBD zero-growth exact federal bracket arbitrage', () => {
  // Hand calculation:
  // Balance = $200,000, growth = 0%, Single taxable income = $50,400 (exact top of 12% bracket),
  // incomeGrowth = 0%, state = TX (0%), Pre-RBD (no annual RMDs).
  //
  // Baseline (Wait for Year 10): $200,000 withdrawn in Year 10 on top of $50,400:
  //   $50,400 -> $105,700 = $55,300 @ 22% = $12,166.00
  //   $105,700 -> $201,775 = $96,075 @ 24% = $23,058.00
  //   $201,775 -> $250,400 = $48,625 @ 32% = $15,560.00
  //   Total Baseline Tax = 12,166 + 23,058 + 15,560 = $50,784.00
  //
  // Smoothed ($20,000/yr x 10): every dollar sits inside 22% bracket ($50,400 -> $70,400):
  //   Total Smoothed Tax = 10 * ($20,000 * 0.22) = $44,000.00
  //
  // Tax Reduction = $50,784.00 - $44,000.00 = $6,784.00
  const r = runInheritedSimulation({
    balance: 200000,
    annualGrowthRate: 0,
    baseIncome: 50400,
    incomeGrowthRate: 0,
    filingStatus: 'single',
    incomeType: 'taxable',
    stateRateKey: 'TX',
    diedAfterRBD: false,
    beneficiaryAge: 45,
    ownerDeathYear: 2025
  });

  approxEq(r.scenario1.totalTax, 50784.00, 1e-4, 'Baseline Year-10 tax');
  approxEq(r.scenario3.totalTax, 44000.00, 1e-4, 'Smoothed 22%-bracket tax');
  approxEq(r.taxSavings, 6784.00, 1e-4, 'Projected tax difference');
  approxEq(r.scenario3.effectiveRate, 22.0, 1e-4, 'Smoothed effective rate');
  assert.equal(r.scenario1.schedule[9].endingBalance, 0);
  assert.equal(r.scenario3.schedule[9].endingBalance, 0);
});

test('Reference Fixture B: Post-RBD subtract-1 telescoping RMDs (0% growth exact closed form)', () => {
  // Hand derivation for 0% growth, starting balance B0 = $100,000, Age 50 (Table I divisor D = 36.2):
  //   Yr 1: RMD = 100000 / 36.2 = 2762.430939...; end = 100000 * (35.2 / 36.2)
  //   Yr 2: RMD = [100000 * (35.2 / 36.2)] / 35.2 = 100000 / 36.2  (telescopes identically!)
  //   ...
  //   Yrs 1..9: EVERY annual minimum equals EXACTLY B0 / D = $2,762.4309392265...
  //   Yr 10: remaining balance = 100000 * (27.2 / 36.2) = $75,138.1215469613...
  const B0 = 100000;
  const D = 36.2;
  const r = runInheritedSimulation({
    balance: B0,
    annualGrowthRate: 0,
    baseIncome: 0,
    incomeGrowthRate: 0,
    filingStatus: 'single',
    incomeType: 'taxable',
    stateRateKey: 'NONE',
    diedAfterRBD: true,
    beneficiaryAge: 50,
    ownerDeathYear: 2025
  });

  const expectedAnnual = B0 / D;
  const expectedY10 = B0 * ((D - 9) / D);
  for (let y = 0; y < 9; y++) {
    approxEq(r.scenario1.schedule[y].minRMD, expectedAnnual, 1e-6, `Year ${y + 1} telescoping RMD`);
    approxEq(r.scenario1.schedule[y].withdrawal, expectedAnnual, 1e-6, `Year ${y + 1} baseline withdrawal`);
  }
  approxEq(r.scenario1.schedule[9].withdrawal, expectedY10, 1e-6, 'Year 10 remainder');
  approxEq(r.scenario1.totalWithdrawn, B0, 1e-6, 'Sum of payouts equals initial balance');
});

test('Reference Fixture C: Post-RBD with +5% and -8% growth matches independent recurrence', () => {
  for (const ratePct of [5, -8]) {
    const r = runInheritedSimulation({
      balance: 300000,
      annualGrowthRate: ratePct,
      baseIncome: 80000,
      incomeGrowthRate: 0,
      filingStatus: 'married',
      incomeType: 'gross',
      stateRateKey: 'FL',
      diedAfterRBD: true,
      beneficiaryAge: 60, // Table I divisor = 27.1
      ownerDeathYear: 2025
    });

    // Independent manual recurrence
    let bal = 300000;
    const g = ratePct / 100;
    const D0 = 27.1;
    for (let y = 1; y <= 10; y++) {
      const start = bal;
      const growth = start * g;
      const before = Math.max(0, start + growth);
      const w = y === 10 ? before : Math.min(before, start / (D0 - (y - 1)));
      const row = r.scenario1.schedule[y - 1];
      approxEq(row.startingBalance, start, 1e-6, `${ratePct}% yr${y} start`);
      approxEq(row.withdrawal, w, 1e-6, `${ratePct}% yr${y} withdrawal`);
      bal = y === 10 ? 0 : before - w;
      approxEq(row.endingBalance, bal, 1e-6, `${ratePct}% yr${y} end`);
    }
  }
});

// =========================================================================
// 5. STATE EXEMPTIONS & EDGE CASES ($0, negative growth, early depletion)
// =========================================================================
test('State exemptions: IL, PA, MS, TX, FL, WA, NV charge exactly 0% state tax', () => {
  for (const code of ['NONE', 'TX', 'FL', 'WA', 'NV', 'AK', 'SD', 'TN', 'NH', 'WY', 'IL', 'PA', 'MS']) {
    assert.equal(resolveStateRate(code), 0, `${code} rate must be 0`);
    const res = runInheritedSimulation({
      balance: 250000, annualGrowthRate: 6, baseIncome: 120000,
      filingStatus: 'married', incomeType: 'gross', stateRateKey: code, diedAfterRBD: true, beneficiaryAge: 45
    });
    assert.equal(res.stateRate, 0);
    assert.equal(res.scenario1.totalStateTax, 0);
    assert.equal(res.scenario3.totalStateTax, 0);
  }
});

test('Edge cases: $0 balance, high growth (+18%), negative growth (-12%), and Age 99 early depletion', () => {
  // $0 balance
  const zero = runInheritedSimulation({ balance: 0, annualGrowthRate: 6, baseIncome: 0, stateRateKey: 'NONE' });
  assert.equal(zero.scenario1.totalWithdrawn, 0);
  assert.equal(zero.scenario3.totalTax, 0);
  assert.equal(zero.scenario3.effectiveRate, 0);
  assert.equal(zero.bestKey, 3);

  // High growth (+18%)
  const high = runInheritedSimulation({ balance: 500000, annualGrowthRate: 18, baseIncome: 100000, stateRateKey: 'CA' });
  assert.ok(Number.isFinite(high.scenario3.totalTax) && high.scenario3.schedule[9].endingBalance === 0);

  // Negative growth (-12%): must NOT falsely pick Wait for Year 10 when smoothing lowers effective rate!
  const neg = runInheritedSimulation({
    balance: 400000, annualGrowthRate: -12, baseIncome: 80000, incomeGrowthRate: 0,
    filingStatus: 'single', incomeType: 'taxable', stateRateKey: 'TX', diedAfterRBD: false, beneficiaryAge: 45
  });
  assert.equal(neg.params.annualGrowthRate, -12);
  assert.ok(neg.scenario3.totalGrowth < 0, 'Negative return must produce negative cumulative growth');
  assert.ok(neg.scenario3.effectiveRate <= neg.scenario1.effectiveRate + 0.01, 'Smoothed effective rate must not exceed Wait');
  assert.notEqual(neg.bestKey, 1, 'Wait for Year 10 must not be falsely crowned on negative returns when smoothing lowers rate');
  assert.ok(neg.bestScenario.netAfterTax > neg.scenario1.netAfterTax, 'Smoothing preserves more after-tax wealth under losses');

  // Age 99 Post-RBD: divisor 3.0 -> 2.0 -> 1.0 causes full natural depletion by Year 3!
  const age99 = runInheritedSimulation({
    balance: 100000, annualGrowthRate: 0, baseIncome: 50000, incomeGrowthRate: 0,
    filingStatus: 'single', stateRateKey: 'TX', diedAfterRBD: true, beneficiaryAge: 99
  });
  assert.equal(age99.scenario1.schedule[0].rmdDivisor, 3.0);
  assert.equal(age99.scenario1.schedule[1].rmdDivisor, 2.0);
  assert.equal(age99.scenario1.schedule[2].rmdDivisor, 1.0);
  approxEq(age99.scenario1.schedule[2].endingBalance, 0, 1e-6, 'Depleted by Year 3');
  approxEq(age99.scenario1.schedule[9].withdrawal, 0, 1e-6, 'Year 10 payout is $0 after early depletion');
});

test('Secondary tabs: Roth vs. Traditional limits & RMD Table III exactness', () => {
  assert.equal(IRA_LIMITS_2026.base, 7500);
  assert.equal(IRA_LIMITS_2026.total50Plus, 8600);
  assert.equal(getIraLimit2026(49), 7500);
  assert.equal(getIraLimit2026(50), 8600);

  const rvtNeg = runRothVsTradSimulation({
    currentBalance: 50000, annualContribution: 7500, currentAge: 40, retirementAge: 50,
    annualReturn: -5, currentTaxRate: 22, retirementTaxRate: 12, stateTaxRate: 0
  });
  assert.ok(Number.isFinite(rvtNeg.rothFinal) && rvtNeg.rothFinal >= 0);

  const rmd73 = runRmdSimulation({ priorBalance: 500000, currentAge: 73, annualReturn: -4, taxRate: 22 });
  assert.equal(rmd73.year1.divisor, 26.5);
  approxEq(rmd73.year1.rmd, 500000 / 26.5, 1e-6);
  assert.ok(rmd73.year1.growth < 0);
});

// =========================================================================
// 6. PROPERTY-BASED INVARIANT SUITE (500 deterministic seeded trials)
// =========================================================================
test('Property-based invariants hold across 500 deterministic randomized scenarios', () => {
  const rand = mulberry32(20261227);
  const statuses = ['single', 'married', 'hoh'];
  const stateKeys = ['TX', 'IL', 'PA', 'CA', 'NY', 'MED', 'CUSTOM'];

  for (let i = 0; i < 500; i++) {
    const params = {
      balance: Math.round(rand() * 2500000),
      annualGrowthRate: -20 + rand() * 38,           // [-20%, +18%]
      baseIncome: Math.round(rand() * 450000),
      incomeGrowthRate: rand() * 8,
      filingStatus: statuses[Math.floor(rand() * statuses.length)],
      incomeType: rand() < 0.7 ? 'gross' : 'taxable',
      stateRateKey: stateKeys[Math.floor(rand() * stateKeys.length)],
      customStateRate: rand() * 14,
      diedAfterRBD: rand() < 0.5,
      beneficiaryAge: Math.floor(rand() * 115),      // ages 0..114
      ownerDeathYear: 2020 + Math.floor(rand() * 7)  // 2020..2026
    };

    const res = runInheritedSimulation(params);

    // 1. Finite outputs, row conservation, depletion, RMD compliance
    for (const sc of [res.scenario1, res.scenario2, res.scenario3]) {
      assert.ok(Number.isFinite(sc.totalTax) && sc.totalTax >= 0);
      assert.ok(Number.isFinite(sc.netAfterTax));
      assert.equal(sc.schedule[9].endingBalance, 0, `Trial ${i}: Year 10 must fully deplete`);

      let prevEnd = params.balance;
      for (const row of sc.schedule) {
        approxEq(row.startingBalance, prevEnd, 1e-6, `Trial ${i} yr${row.year} continuity`);
        approxEq(row.growth, row.startingBalance * (Math.max(-0.3, Math.min(0.3, params.annualGrowthRate / 100))), 1e-5, `Trial ${i} yr${row.year} growth`);
        approxEq(row.balanceBefore, Math.max(0, row.startingBalance + row.growth), 1e-5, `Trial ${i} yr${row.year} balanceBefore`);
        approxEq(row.endingBalance, Math.max(0, row.balanceBefore - row.withdrawal), 1e-5, `Trial ${i} yr${row.year} endingBalance`);
        if (params.diedAfterRBD && row.year < 10) {
          assert.ok(row.withdrawal + 1e-6 >= row.minRMD, `Trial ${i} yr${row.year}: withdrawal below mandatory RMD`);
        }
        assert.ok(row.taxes >= -EPS && row.taxes <= row.withdrawal + 1e-5, `Trial ${i} yr${row.year}: tax bounds`);
        assert.ok(Number.isFinite(roundCents(row.endingBalance)));
        prevEnd = row.endingBalance;
      }

      // 10-year cumulative reconciliation: start + totalGrowth = totalWithdrawn
      approxEq(params.balance + sc.totalGrowth, sc.totalWithdrawn, 1e-4, `Trial ${i}: 10-yr conservation`);
      approxEq(sc.totalWithdrawn - sc.totalTax, sc.netAfterTax, 1e-5, `Trial ${i}: net = gross - tax`);
    }

    // 2. Optimizer effective-rate dominance (with tiny floating-point tolerance)
    // Note: under steep negative returns + high mandatory RMDs (e.g., Trial 79), S1 loses
    // principal so rapidly that its marginal bracket in later years can dip slightly below
    // S3 — so globally bestScenario must ALWAYS achieve the lowest effective rate, and S3
    // must always match/beat S2; when growth >= 0, S3 must also match/beat S1.
    const minEff = Math.min(res.scenario1.effectiveRate, res.scenario2.effectiveRate, res.scenario3.effectiveRate);
    assert.ok(
      res.bestScenario.effectiveRate <= minEff + 0.02,
      `Trial ${i}: best eff ${res.bestScenario.effectiveRate.toFixed(3)} > min ${minEff.toFixed(3)}`
    );
    if (params.annualGrowthRate >= 0) {
      assert.ok(
        res.scenario3.effectiveRate <= res.scenario1.effectiveRate + 0.05,
        `Trial ${i}: S3 eff ${res.scenario3.effectiveRate.toFixed(3)} > S1 eff ${res.scenario1.effectiveRate.toFixed(3)}`
      );
    }
    assert.ok(
      res.scenario3.effectiveRate <= res.scenario2.effectiveRate + 0.05,
      `Trial ${i}: S3 eff ${res.scenario3.effectiveRate.toFixed(3)} > S2 eff ${res.scenario2.effectiveRate.toFixed(3)}`
    );

    // 3. Monotonicity in state tax rate & base income (for positive balance, fixed withdrawal)
    const incA = calculateIncrementalTax(50000, 30000, params.filingStatus, 0.0);
    const incB = calculateIncrementalTax(50000, 30000, params.filingStatus, 0.08);
    assert.ok(incB.total >= incA.total, `Trial ${i}: higher state rate cannot lower tax`);
    const incLow = calculateIncrementalTax(20000, 30000, params.filingStatus, 0.05);
    const incHigh = calculateIncrementalTax(200000, 30000, params.filingStatus, 0.05);
    assert.ok(incHigh.total >= incLow.total, `Trial ${i}: higher base income cannot lower marginal tax`);
  }
});

test('Zero-growth convex dominance: S3 total tax <= S2 total tax <= S1 total tax', () => {
  const rand = mulberry32(42);
  for (let i = 0; i < 100; i++) {
    const res = runInheritedSimulation({
      balance: 50000 + Math.round(rand() * 1500000),
      annualGrowthRate: 0,
      baseIncome: Math.round(rand() * 300000),
      incomeGrowthRate: rand() * 5,
      filingStatus: ['single', 'married', 'hoh'][Math.floor(rand() * 3)],
      incomeType: 'gross',
      stateRateKey: 'CA',
      diedAfterRBD: rand() < 0.5,
      beneficiaryAge: 35 + Math.floor(rand() * 40),
      ownerDeathYear: 2025
    });
    assert.ok(res.scenario3.totalTax <= res.scenario2.totalTax + 1.0, `Trial ${i}: S3 must beat or tie S2 at 0% growth`);
    assert.ok(res.scenario2.totalTax <= res.scenario1.totalTax + 1.0, `Trial ${i}: S2 must beat or tie S1 at 0% growth`);
  }
});

// =========================================================================
// 7. SIDE-BY-SIDE COMPARISON, ROUNDING, VALIDATION, CSV & PRIVACY GUARDRAILS
// =========================================================================
test('Comparison Reference Fixture 1: Pre-RBD 0% growth vs Defer-to-Year-10 and Equal-Annual', () => {
  const sim = runInheritedSimulation({
    balance: 200000,
    annualGrowthRate: 0,
    baseIncome: 50400,
    incomeGrowthRate: 0,
    filingStatus: 'single',
    incomeType: 'taxable',
    stateRateKey: 'TX',
    diedAfterRBD: false,
    beneficiaryAge: 45,
    ownerDeathYear: 2025
  });

  // Alternative 1: Defer to Year 10
  const vsWait = buildScenarioComparison(sim, 1);
  assert.equal(vsWait.taxYear, 2026);
  assert.equal(vsWait.alternativeMeta.name, ALTERNATIVE_DEFINITIONS[1].name);
  assert.equal(vsWait.rows.length, 10);

  for (let i = 0; i < 9; i++) {
    const r = vsWait.rows[i];
    approxEq(r.optWithdrawal, 20000, 1e-4, `Yr ${i + 1} opt w/d`);
    approxEq(r.altWithdrawal, 0, 1e-6, `Yr ${i + 1} alt w/d`);
    approxEq(r.withdrawalDiff, 20000, 1e-4, `Yr ${i + 1} w/d diff`);
    approxEq(r.optEndBalance, 200000 - 20000 * (i + 1), 1e-4, `Yr ${i + 1} opt end`);
    approxEq(r.altEndBalance, 200000, 1e-6, `Yr ${i + 1} alt end`);
    approxEq(r.optTax, 4400, 1e-4, `Yr ${i + 1} opt tax`);
    approxEq(r.altTax, 0, 1e-6, `Yr ${i + 1} alt tax`);
    approxEq(r.taxDiff, 4400, 1e-4, `Yr ${i + 1} tax diff`);
  }

  const y10 = vsWait.rows[9];
  approxEq(y10.optWithdrawal, 20000, 1e-4);
  approxEq(y10.altWithdrawal, 200000, 1e-6);
  assert.equal(y10.optEndBalance, 0);
  assert.equal(y10.altEndBalance, 0);
  approxEq(y10.optTax, 4400, 1e-4);
  approxEq(y10.altTax, 50784, 1e-4);
  approxEq(y10.taxDiff, -46384, 1e-4);

  approxEq(vsWait.totals.taxDiff, -6784, 1e-4);
  approxEq(vsWait.totals.estimatedTaxReduction, 6784, 1e-4);
  approxEq(vsWait.totals.netAfterTaxDiff, 6784, 1e-4);
  assert.equal(vsWait.totals.finalYearOptBalance, 0);
  assert.equal(vsWait.totals.finalYearAltBalance, 0);

  // Alternative 2: Equal annual installments (1/N) -> identical $20k/yr, zero differences
  const vsEqual = buildScenarioComparison(sim, 2);
  assert.equal(vsEqual.alternativeMeta.name, ALTERNATIVE_DEFINITIONS[2].name);
  for (const r of vsEqual.rows) {
    approxEq(r.withdrawalDiff, 0, 1e-4, `Yr ${r.year} equal w/d diff`);
    approxEq(r.balanceDiff, 0, 1e-4, `Yr ${r.year} equal bal diff`);
    approxEq(r.taxDiff, 0, 1e-4, `Yr ${r.year} equal tax diff`);
  }
  assert.equal(vsEqual.totals.finalYearOptBalance, 0);
  assert.equal(vsEqual.totals.finalYearAltBalance, 0);
  approxEq(vsEqual.totals.taxDiff, 0, 1e-4);
});

test('Comparison Reference Fixture 2: Post-RBD +5% growth IL 0% state independent conservation', () => {
  // Married $120,000 gross - $32,200 std ded = $87,800 taxable base; Age 55 Table I divisor = 31.6
  const sim = runInheritedSimulation({
    balance: 300000,
    annualGrowthRate: 5,
    baseIncome: 120000,
    incomeGrowthRate: 0,
    filingStatus: 'married',
    incomeType: 'gross',
    stateRateKey: 'IL',
    diedAfterRBD: true,
    beneficiaryAge: 55,
    ownerDeathYear: 2025
  });
  const comp = buildScenarioComparison(sim, 1);
  assert.equal(comp.sharedAssumptions.year1TaxableBase, 87800);
  assert.equal(comp.sharedAssumptions.stateRate, 0);
  assert.equal(comp.rows[0].rmdDivisor, 31.6);
  approxEq(comp.rows[0].minRMD, 300000 / 31.6, 1e-6, 'Year 1 RMD');
  approxEq(comp.rows[0].altWithdrawal, 300000 / 31.6, 1e-6, 'Alt Year 1 withdrawal equals RMD');

  for (const r of comp.rows) {
    approxEq(r.optStartBalance + r.optGrowth - r.optWithdrawal, r.optEndBalance, 1e-5, `Yr ${r.year} opt conservation`);
    approxEq(r.altStartBalance + r.altGrowth - r.altWithdrawal, r.altEndBalance, 1e-5, `Yr ${r.year} alt conservation`);
    approxEq(r.taxDiff, r.optTax - r.altTax, 1e-5, `Yr ${r.year} tax diff`);
    assert.equal(r.optStateTax, 0);
    assert.equal(r.altStateTax, 0);
  }
  assert.equal(comp.totals.finalYearOptBalance, 0);
  assert.equal(comp.totals.finalYearAltBalance, 0);
});

test('Zero balance, -0 rounding normalization, and fractional-cent final-year depletion', () => {
  assert.equal(Object.is(roundCents(-1e-9), 0), true, 'roundCents must normalize -0 to +0');
  assert.equal(Object.is(roundCents(0), 0), true);

  const zeroSim = runInheritedSimulation({ balance: 0, annualGrowthRate: 6, baseIncome: 95000, stateRateKey: 'MED' });
  const zeroComp = buildScenarioComparison(zeroSim, 1);
  for (const r of zeroComp.rows) {
    assert.equal(r.optWithdrawal, 0);
    assert.equal(r.altWithdrawal, 0);
    assert.equal(r.optEndBalance, 0);
    assert.equal(r.altEndBalance, 0);
    assert.equal(r.optTax, 0);
    assert.equal(r.altTax, 0);
    assert.equal(r.taxDiff, 0);
  }
  assert.equal(zeroComp.totals.optEffectiveRate, 0);
  assert.equal(zeroComp.totals.altEffectiveRate, 0);
  const zeroCsv = buildComparisonCsv(zeroSim, 1);
  assert.ok(zeroCsv.includes('10-Year Totals,2026-2035,,,,0.00,0.00,0.00,0.00,0.00,0.00,0.00,0.00'));

  const fracSim = runInheritedSimulation({
    balance: 123456.78,
    annualGrowthRate: 3.33,
    baseIncome: 77777.77,
    incomeGrowthRate: 1.75,
    filingStatus: 'single',
    incomeType: 'gross',
    stateRateKey: 'CA',
    diedAfterRBD: true,
    beneficiaryAge: 61,
    ownerDeathYear: 2025
  });
  for (const altKey of [1, 2]) {
    const fc = buildScenarioComparison(fracSim, altKey);
    assert.equal(fc.totals.finalYearOptBalance, 0);
    assert.equal(fc.totals.finalYearAltBalance, 0);
    approxEq(123456.78 + fc.totals.optTotalGrowth, fc.totals.optTotalWithdrawn, 1e-4);
    approxEq(123456.78 + fc.totals.altTotalGrowth, fc.totals.altTotalWithdrawn, 1e-4);
  }
});

test('validateInheritedAssumptions rejects invalid assumptions & unsupported beneficiary scenarios', () => {
  assert.equal(validateInheritedAssumptions(DEFAULT_INHERITED_PARAMS).valid, true);

  const invalidCases = [
    ['negative balance', { ...DEFAULT_INHERITED_PARAMS, balance: -1 }],
    ['excessive balance', { ...DEFAULT_INHERITED_PARAMS, balance: 60000000 }],
    ['return too low', { ...DEFAULT_INHERITED_PARAMS, annualGrowthRate: -35 }],
    ['return too high', { ...DEFAULT_INHERITED_PARAMS, annualGrowthRate: 25 }],
    ['negative income', { ...DEFAULT_INHERITED_PARAMS, baseIncome: -500 }],
    ['custom state negative', { ...DEFAULT_INHERITED_PARAMS, stateRateKey: 'CUSTOM', customStateRate: -1 }],
    ['custom state too high', { ...DEFAULT_INHERITED_PARAMS, stateRateKey: 'CUSTOM', customStateRate: 25 }],
    ['age negative', { ...DEFAULT_INHERITED_PARAMS, beneficiaryAge: -1 }],
    ['age too high', { ...DEFAULT_INHERITED_PARAMS, beneficiaryAge: 121 }],
    ['fractional age', { ...DEFAULT_INHERITED_PARAMS, beneficiaryAge: 45.5 }],
    ['pre-2020 death year', { ...DEFAULT_INHERITED_PARAMS, ownerDeathYear: 2019 }],
    ['future death year', { ...DEFAULT_INHERITED_PARAMS, ownerDeathYear: 2027 }],
    ['impossible calendar date', { ...DEFAULT_INHERITED_PARAMS, ownerDeathYear: '2025-02-30' }],
    ['blank death year', { ...DEFAULT_INHERITED_PARAMS, ownerDeathYear: '' }]
  ];
  for (const [label, params] of invalidCases) {
    const check = validateInheritedAssumptions(params);
    assert.equal(check.valid, false, `${label} must be invalid`);
    assert.ok(check.errors.length >= 1, `${label} must report error details`);
  }

  const unsupportedCases = [
    { beneficiaryClass: 'surviving_spouse' },
    { beneficiaryClass: 'eligible_designated_beneficiary' },
    { beneficiaryClass: 'non_designated_beneficiary' },
    { accountType: 'roth_inherited' }
  ];
  for (const override of unsupportedCases) {
    const check = validateInheritedAssumptions({ ...DEFAULT_INHERITED_PARAMS, ...override });
    assert.equal(check.valid, false);
    assert.equal(check.supported, false);
  }
});

test('describeModifiedInputs and buildComparisonCsv report provenance, citations, and exact totals', () => {
  assert.deepEqual(describeModifiedInputs(DEFAULT_INHERITED_PARAMS), []);

  const custom = { ...DEFAULT_INHERITED_PARAMS, balance: 400000, stateRateKey: 'IL', diedAfterRBD: false };
  const mods = describeModifiedInputs(custom);
  assert.equal(mods.length, 3);
  assert.deepEqual(mods.map(m => m.field), ['balance', 'diedAfterRBD', 'stateRateKey']);
  assert.ok(STATE_TAX_LABELS.IL.includes('(0%'), `Expected Illinois label to show (0%, got: ${STATE_TAX_LABELS.IL}`);
  assert.ok(mods.find(m => m.field === 'stateRateKey').currentDisplay.includes('(0%'));

  const sim = runInheritedSimulation(custom);
  const comp = buildScenarioComparison(sim, 1);
  const csv = buildComparisonCsv(sim, 1);

  assert.ok(csv.includes('Tax Year,2026'));
  assert.ok(csv.includes('Not Financial, Tax, or Legal Advice'));
  assert.ok(csv.includes('IRS Rev. Proc. 2025-32'));
  assert.ok(csv.includes('Starting balance: $250,000 -> $400,000'));
  for (let yr = 2026; yr <= 2035; yr++) {
    assert.ok(csv.includes(`,${yr},`), `CSV missing calendar year ${yr}`);
  }
  const totalsLine = csv.split(/\r?\n/).find(l => l.startsWith('10-Year Totals,'));
  assert.ok(totalsLine, 'CSV must contain 10-Year Totals row');
  const expectedTaxDiff = roundCents(comp.totals.taxDiff).toFixed(2);
  assert.ok(totalsLine.endsWith(`,${expectedTaxDiff}`), `Totals taxDiff ${expectedTaxDiff} mismatch in: ${totalsLine}`);
  assert.ok(csv.includes(',0.00,'), 'Final-year ending balances must format as 0.00');
});

test('Static privacy guardrail: zero share-link buttons, balance URLs, network calls, or analytics', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(__dirname, '..');
  const readDirHtml = (sub) => {
    const dir = path.join(rootDir, sub);
    return fs.readdirSync(dir).filter(f => f.endsWith('.html')).map(f => path.join(sub, f));
  };

  const files = [
    'index.html',
    'roth-vs-traditional-ira-calculator.html',
    'rmd-calculator.html',
    'assets/js/calculator.js',
    'assets/js/main.js',
    ...readDirHtml('guides'),
    ...readDirHtml('states')
  ];

  const forbidden = [
    'btn-share-link',
    'iraBuildShareUrl',
    'bal=',
    'fetch(',
    'XMLHttpRequest',
    'sendBeacon',
    'gtag(',
    'analytics'
  ];

  for (const rel of files) {
    const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    for (const token of forbidden) {
      assert.equal(
        content.includes(token),
        false,
        `Forbidden privacy/analytics token "${token}" found in ${rel}`
      );
    }
  }
});

// =========================================================================
// 8. 2027 IRS RULES, DATE-BASED RBD, IMMUTABILITY, GUARDRAILS & CSV SAFETY
// =========================================================================
test('2027 Federal tax brackets & standard deductions (IRS Rev. Proc. 2026-35, Nov 5, 2026)', () => {
  assert.equal(STANDARD_DEDUCTION_2027.single, 16600);
  assert.equal(STANDARD_DEDUCTION_2027.married, 33200);
  assert.equal(STANDARD_DEDUCTION_2027.hoh, 24925);

  // Single 2027 kinks: 12,800 | 52,025 | 109,125 | 208,325 | 264,550 | 661,375
  approxEq(calculateFederalTax(12800, 'single', 2027), 1280.00, 1e-6);
  approxEq(calculateFederalTax(52025, 'single', 2027), 1280 + 39225 * 0.12, 1e-6);
  approxEq(calculateFederalTax(109125, 'single', 2027), 1280 + 39225 * 0.12 + 57100 * 0.22, 1e-6);
  approxEq(calculateFederalTax(208325, 'single', 2027), 1280 + 39225 * 0.12 + 57100 * 0.22 + 99200 * 0.24, 1e-6);
  assert.equal(getTopBracketRate(661375, 'single', 2027), 35);
  assert.equal(getTopBracketRate(661376, 'single', 2027), 37);

  // Married Filing Jointly 2027 kinks: 25,600 | 104,050 | 218,250 | 416,650 | 529,100 | 793,650
  approxEq(calculateFederalTax(25600, 'married', 2027), 2560.00, 1e-6);
  approxEq(calculateFederalTax(104050, 'married', 2027), 2560 + 78450 * 0.12, 1e-6);
  assert.equal(getTopBracketRate(793650, 'married', 2027), 35);
  assert.equal(getTopBracketRate(793651, 'married', 2027), 37);

  // Head of Household 2027 kinks: 18,250 | 69,650 | 109,100 | 208,300 | 264,550 | 661,350
  approxEq(calculateFederalTax(18250, 'hoh', 2027), 1825.00, 1e-6);
  approxEq(calculateFederalTax(69650, 'hoh', 2027), 1825 + 51400 * 0.12, 1e-6);
  assert.equal(getTopBracketRate(661350, 'hoh', 2027), 35);
  assert.equal(getTopBracketRate(661351, 'hoh', 2027), 37);

  // Verify default taxYear=2026 is NOT silently overwritten
  assert.equal(toTaxableBase(100000, 'married', 'gross'), 67800);
  assert.equal(toTaxableBase(100000, 'married', 'gross', 2027), 66800);
});

test('Date-based RBD cohort classifier & April 1 boundary (IRC § 401(a)(9)(C))', () => {
  // Born 1949-06-30 -> RMD age 70.5 reached Dec 30, 2019 -> RBD 2020-04-01
  const c1 = determineOwnerRbdStatus({ ownerBirthDate: '1949-06-30', ownerDeathDate: '2025-05-01' });
  assert.equal(c1.valid, true);
  assert.equal(c1.rmdAgeLabel, '70½');
  assert.equal(c1.rbdDate, '2020-04-01');
  assert.equal(c1.diedAfterRBD, true);

  // Born 1949-07-01 -> RMD age 72 reached 2021 -> RBD 2022-04-01
  const c2 = determineOwnerRbdStatus({ ownerBirthDate: '1949-07-01', ownerDeathDate: '2022-03-31' });
  assert.equal(c2.rmdAgeLabel, '72');
  assert.equal(c2.rbdDate, '2022-04-01');
  assert.equal(c2.diedAfterRBD, false);

  // Born 1952-05-10 -> RMD age 73 in 2025 -> RBD 2026-04-01 boundary!
  const before = determineOwnerRbdStatus({ ownerBirthDate: '1952-05-10', ownerDeathDate: '2026-03-31' });
  assert.equal(before.rbdDate, '2026-04-01');
  assert.equal(before.diedAfterRBD, false);

  const onRbd = determineOwnerRbdStatus({ ownerBirthDate: '1952-05-10', ownerDeathDate: '2026-04-01' });
  assert.equal(onRbd.rbdDate, '2026-04-01');
  assert.equal(onRbd.diedAfterRBD, true);

  // Born 1961-08-20 -> RMD age 75 in 2036 -> RBD 2037-04-01
  const c4 = determineOwnerRbdStatus({ ownerBirthDate: '1961-08-20', ownerDeathDate: '2026-10-01' });
  assert.equal(c4.rmdAgeLabel, '75');
  assert.equal(c4.rbdDate, '2037-04-01');
  assert.equal(c4.diedAfterRBD, false);
});

test('Deep immutability, default $250k exact tradeoff integrity & time-adjusted metrics', () => {
  const sim = runInheritedSimulation(DEFAULT_INHERITED_PARAMS);
  const comp = buildScenarioComparison(sim, 1);

  assert.equal(Object.isFrozen(sim), true);
  assert.equal(Object.isFrozen(sim.scenario3.schedule), true);
  assert.equal(Object.isFrozen(sim.scenario3.schedule[0]), true);
  assert.equal(Object.isFrozen(comp), true);
  assert.equal(Object.isFrozen(comp.totals), true);
  assert.equal(Object.isFrozen(comp.rows[0]), true);

  // Default $250k case exact tradeoff figures (both tax AND nominal net!)
  assert.equal(Math.round(comp.totals.optTotalTax), 63398);
  assert.equal(Math.round(comp.totals.altTotalTax), 115953);
  assert.equal(Math.round(comp.totals.optNetAfterTax), 263751);
  assert.equal(Math.round(comp.totals.altNetAfterTax), 309018);

  // Time-adjusted PV and reinvested Year-10 metrics must be finite and positive
  assert.ok(comp.totals.optPresentValueNet > 0 && comp.totals.altPresentValueNet > 0);
  assert.ok(comp.totals.optReinvestedTerminal > comp.totals.optNetAfterTax);
});

test('Roth vs. Traditional eligibility, phase-outs (2026 vs 2027) & RMD cohort/spouse guardrails', () => {
  // Roth/Trad equal out-of-pocket & limit checks
  assert.equal(getIraLimit(49, 2027), 7500);
  assert.equal(getIraLimit(50, 2027), 8600);

  const badHorizon = validateRothVsTradAssumptions({ currentAge: 65, retirementAge: 60 });
  assert.equal(badHorizon.valid, false);

  const excess = validateRothVsTradAssumptions({ currentAge: 35, retirementAge: 65, annualContribution: 12000, taxYear: 2026 });
  assert.equal(excess.valid, false);
  assert.ok(excess.errors.some(e => e.code === 'excess_contribution'));

  const earlyQual = validateRothVsTradAssumptions({ currentAge: 50, retirementAge: 54, annualContribution: 7500 });
  assert.equal(earlyQual.valid, true);
  assert.ok(earlyQual.warnings.some(w => w.code === 'non_qualified_withdrawal'));

  // 2026 vs 2027 Single Roth MAGI phase-out: $155,000 is partial in 2026 ($153k-$168k), FULL in 2027 ($158k-$173k)!
  const e2026 = computeIraEligibility({ taxYear: 2026, age: 35, filingStatus: 'single', magi: 155000 });
  const e2027 = computeIraEligibility({ taxYear: 2027, age: 35, filingStatus: 'single', magi: 155000 });
  assert.equal(e2026.roth.status, 'partial');
  assert.equal(e2027.roth.status, 'full');
  assert.equal(e2027.roth.allowed, 7500);

  const rvtRun = runRothVsTradSimulation({ taxYear: 2026, currentBalance: 25000, annualContribution: 7500, currentAge: 35, retirementAge: 65 });
  assert.equal(rvtRun.equalOutOfPocketAnnualCost, 7500);
  assert.equal(Object.isFrozen(rvtRun), true);

  // RMD guardrails
  const underAge = validateRmdAssumptions({ taxYear: 2026, currentAge: 72, ownerBirthYear: 1954 });
  assert.equal(underAge.valid, false);
  assert.equal(underAge.code, 'rmd_not_yet_required');

  const spouse = validateRmdAssumptions({ taxYear: 2026, currentAge: 75, beneficiaryRule: 'spouse_over_10_younger' });
  assert.equal(spouse.valid, false);
  assert.equal(spouse.code, 'unsupported_table_ii_spouse');

  const firstRmd = runRmdSimulation({ taxYear: 2026, currentAge: 73, ownerBirthYear: 1953, priorBalance: 500000 });
  assert.equal(firstRmd.isFirstRmdYear, true);
  assert.equal(firstRmd.firstDistributionDeadline, 'April 1, 2027');
  assert.equal(Object.isFrozen(firstRmd), true);

  const laterRmd = runRmdSimulation({ taxYear: 2026, currentAge: 75, ownerBirthYear: 1951, priorBalance: 500000 });
  assert.equal(laterRmd.isFirstRmdYear, false);
  assert.equal(laterRmd.firstDistributionDeadline, 'December 31, 2026');
});

test('CSV formula-injection sanitization & 1,000-run simulation performance', () => {
  assert.equal(sanitizeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
  assert.equal(sanitizeCsvCell('+SUM(1,1)'), '"\'+SUM(1,1)"');
  assert.equal(sanitizeCsvCell('@IMPORTXML'), "'@IMPORTXML");
  assert.equal(sanitizeCsvCell('\t=1+1'), "'\t=1+1");
  assert.equal(sanitizeCsvCell('-52555.00'), '-52555.00');
  assert.equal(sanitizeCsvCell('12345.67'), '12345.67');

  const csv2027 = buildComparisonCsv(runInheritedSimulation({ ...DEFAULT_INHERITED_PARAMS, taxYear: 2027 }), 1, { includeTimeAdjusted: true });
  assert.ok(csv2027.includes('Tax Year,2027'));
  assert.ok(csv2027.includes('IRS Rev. Proc. 2026-35'));
  assert.ok(csv2027.includes('Present Value of Net Proceeds'));

  const t0 = performance.now();
  for (let i = 0; i < 1000; i++) {
    runInheritedSimulation({ ...DEFAULT_INHERITED_PARAMS, balance: 200000 + i * 100 });
  }
  const elapsedMs = performance.now() - t0;
  console.log(`PERF: 1,000 full Inherited IRA simulations completed in ${elapsedMs.toFixed(1)}ms (${(elapsedMs / 1000).toFixed(3)}ms/run)`);
  assert.ok(elapsedMs < 5000, `Expected 1,000 simulations under 5s, got ${elapsedMs.toFixed(1)}ms`);
});

test('Worker enforces single-hop 301 HTTP-to-HTTPS and www-to-apex redirects with HSTS & CSP', async () => {
  const mockEnv = {
    ASSETS: {
      async fetch() {
        return new Response('<html>ok</html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
      }
    }
  };

  // 1. http apex root -> 301 https apex root
  const r1 = await worker.fetch(new Request('http://iracalculator.online/'), mockEnv);
  assert.equal(r1.status, 301);
  assert.equal(r1.headers.get('Location'), 'https://iracalculator.online/');
  assert.equal(r1.headers.get('Strict-Transport-Security'), 'max-age=31536000; includeSubDomains');

  // 2. http deep URL with query string preserved -> 301 https
  const r2 = await worker.fetch(new Request('http://iracalculator.online/rmd-calculator.html?age=75'), mockEnv);
  assert.equal(r2.status, 301);
  assert.equal(r2.headers.get('Location'), 'https://iracalculator.online/rmd-calculator.html?age=75');

  // 3. http www -> single-hop 301 https apex
  const r3 = await worker.fetch(new Request('http://www.iracalculator.online/states/texas-inherited-ira-tax.html'), mockEnv);
  assert.equal(r3.status, 301);
  assert.equal(r3.headers.get('Location'), 'https://iracalculator.online/states/texas-inherited-ira-tax.html');

  // 4. https www -> 301 https apex
  const r4 = await worker.fetch(new Request('https://www.iracalculator.online/methodology.html'), mockEnv);
  assert.equal(r4.status, 301);
  assert.equal(r4.headers.get('Location'), 'https://iracalculator.online/methodology.html');

  // 5. Canonical https apex -> 200 with HSTS & strict CSP
  const r5 = await worker.fetch(new Request('https://iracalculator.online/'), mockEnv);
  assert.equal(r5.status, 200);
  assert.equal(r5.headers.get('Strict-Transport-Security'), 'max-age=31536000; includeSubDomains');
  assert.ok(r5.headers.get('Content-Security-Policy')?.includes("script-src 'self'"));

  // 6. Local dev http://localhost -> 200 (no redirect loop)
  const r6 = await worker.fetch(new Request('http://localhost:8787/'), mockEnv);
  assert.equal(r6.status, 200);
  assert.equal(r6.headers.get('Strict-Transport-Security'), null);
});

test('robots.txt and Worker allow GPTBot, ClaudeBot, CCBot, and major search/AI crawlers', async () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const robotsPath = path.resolve(__dirname, '..', 'public', 'robots.txt');
  const robotsText = fs.readFileSync(robotsPath, 'utf8');
  const blocks = robotsText.split(/\r?\n\s*\r?\n/);

  const allowedBots = [
    'Googlebot',
    'Bingbot',
    'GPTBot',
    'OAI-SearchBot',
    'ChatGPT-User',
    'ClaudeBot',
    'Claude-SearchBot',
    'Claude-User',
    'PerplexityBot',
    'CCBot'
  ];

  for (const bot of allowedBots) {
    const botRe = new RegExp(`^User-agent:\\s*${bot.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\s*$`, 'im');
    const matches = blocks.filter(b => botRe.test(b));
    assert.ok(matches.length > 0, `robots.txt missing User-agent: ${bot}`);
    for (const block of matches) {
      assert.equal(/^Disallow:\s*\/\s*$/im.test(block), false, `robots.txt must not Disallow / for ${bot}`);
      assert.equal(/^Allow:\s*\/\s*$/im.test(block), true, `robots.txt must Allow / for ${bot}`);
    }
  }

  const mockEnv = {
    ASSETS: {
      async fetch(req) {
        const p = new URL(req.url).pathname;
        return new Response(p === '/robots.txt' ? robotsText : '<html>ok</html>', {
          status: 200,
          headers: { 'Content-Type': p === '/robots.txt' ? 'text/plain' : 'text/html' }
        });
      }
    }
  };

  const botUserAgents = [
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.4; +https://openai.com/gptbot',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
    'CCBot/2.0 (https://commoncrawl.org/faq/)'
  ];

  for (const ua of botUserAgents) {
    for (const targetUrl of ['https://iracalculator.online/', 'https://iracalculator.online/robots.txt']) {
      const res = await worker.fetch(new Request(targetUrl, { headers: { 'User-Agent': ua } }), mockEnv);
      assert.equal(res.status, 200, `Expected 200 for ${ua} on ${targetUrl}`);
      assert.equal(res.headers.get('Strict-Transport-Security'), 'max-age=31536000; includeSubDomains');
      assert.ok(res.headers.get('Content-Security-Policy')?.includes("script-src 'self'"));
    }
  }
});

test('Worker html_handling none serves canonical URLs as 200 and 301-redirects aliases in one hop', async () => {
  const exactAssets = new Set([
    '/index.html',
    '/about.html',
    '/contact.html',
    '/methodology.html',
    '/rmd-calculator.html',
    '/states/index.html'
  ]);
  const strictEnv = {
    ASSETS: {
      async fetch(req) {
        const p = new URL(req.url).pathname;
        if (exactAssets.has(p)) {
          return new Response(`<html>${p}</html>`, { status: 200, headers: { 'Content-Type': 'text/html' } });
        }
        return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
      }
    }
  };

  // Direct 200 OK canonical URLs + Cache-Control must-revalidate for HTML
  for (const directUrl of [
    'https://iracalculator.online/',
    'https://iracalculator.online/about.html',
    'https://iracalculator.online/contact.html',
    'https://iracalculator.online/methodology.html',
    'https://iracalculator.online/rmd-calculator.html',
    'https://iracalculator.online/states/index.html'
  ]) {
    const res = await worker.fetch(new Request(directUrl), strictEnv);
    assert.equal(res.status, 200, `Expected direct 200 for ${directUrl}`);
    assert.equal(res.headers.get('Strict-Transport-Security'), 'max-age=31536000; includeSubDomains');
    assert.equal(res.headers.get('Cache-Control'), 'public, max-age=0, must-revalidate', `Expected HTML revalidate header on ${directUrl}`);
  }

  // Hashed static assets retain 1-year immutable caching
  const assetEnv = {
    ASSETS: {
      async fetch() {
        return new Response('/*css*/', { status: 200, headers: { 'Content-Type': 'text/css' } });
      }
    }
  };
  const assetRes = await worker.fetch(new Request('https://iracalculator.online/assets/main-abc123.css'), assetEnv);
  assert.equal(assetRes.status, 200);
  assert.equal(assetRes.headers.get('Cache-Control'), 'public, max-age=31536000, immutable');

  // Single-hop 301 canonical redirects
  const redirects = [
    ['https://iracalculator.online/index.html', 'https://iracalculator.online/'],
    ['https://iracalculator.online/about', 'https://iracalculator.online/about.html'],
    ['https://iracalculator.online/about/', 'https://iracalculator.online/about.html'],
    ['https://iracalculator.online/states', 'https://iracalculator.online/states/index.html'],
    ['https://iracalculator.online/states/', 'https://iracalculator.online/states/index.html'],
    ['http://www.iracalculator.online/methodology?year=2027', 'https://iracalculator.online/methodology.html?year=2027']
  ];
  for (const [fromUrl, expectedLoc] of redirects) {
    const res = await worker.fetch(new Request(fromUrl), strictEnv);
    assert.equal(res.status, 301, `Expected 301 for ${fromUrl}`);
    assert.equal(res.headers.get('Location'), expectedLoc, `Wrong Location for ${fromUrl}`);
    assert.equal(res.headers.get('Strict-Transport-Security'), 'max-age=31536000; includeSubDomains');
  }

  // True 404 responses preserve security headers
  for (const missingUrl of ['https://iracalculator.online/missing', 'https://iracalculator.online/missing.html']) {
    const res = await worker.fetch(new Request(missingUrl), strictEnv);
    assert.equal(res.status, 404, `Expected 404 for ${missingUrl}`);
    assert.ok(res.headers.get('Content-Security-Policy')?.includes("script-src 'self'"));
  }
});

test('Quoted percentages on methodology.html and states/index.html link inline to primary https:// sources', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(__dirname, '..');
  const checks = [
    { rel: 'methodology.html', requiredTokens: ['n = 500', 'n = 100'] },
    { rel: 'states/index.html', requiredTokens: ['n = 30', 'n = 500'] }
  ];

  for (const { rel, requiredTokens } of checks) {
    const html = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
    assert.ok(mainMatch, `${rel} must contain <main>`);
    const mainHtml = mainMatch[1];

    for (const token of requiredTokens) {
      assert.ok(mainHtml.includes(token), `${rel} must disclose measurement sample size "${token}"`);
    }

    const blockRegex = /<(p|li|th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
    let bm;
    let pctBlocks = 0;
    while ((bm = blockRegex.exec(mainHtml)) !== null) {
      const inner = bm[2];
      const visibleText = inner.replace(/<[^>]+>/g, ' ');
      if (/\d+(?:\.\d+)?%/.test(visibleText)) {
        pctBlocks++;
        assert.ok(
          /href="https:\/\//i.test(inner),
          `${rel} <${bm[1]}> quotes percentage without inline https:// source link: ${visibleText.trim().slice(0, 80)}`
        );
      }
    }
    assert.ok(pctBlocks > 0, `${rel} expected percentage-bearing elements to be audited`);
  }
});

// =========================================================================
// 9. GUIDED SETUP, INDEPENDENT BOUNDARY FIXTURES, UNCERTAINTY & CONTRACT
// =========================================================================
test('Independent RBD cohort boundaries: 1949-06-30/07-01, 1950/1951, 1959/1960 & April 1', () => {
  // 1949-06-30 -> age 70½ in 2019 -> RBD 2020-04-01
  const b1 = determineOwnerRbdStatus({ ownerBirthDate: '1949-06-30', ownerDeathDate: '2020-03-31' });
  assert.equal(b1.rmdAgeLabel, '70½');
  assert.equal(b1.rbdDate, '2020-04-01');
  assert.equal(b1.diedAfterRBD, false);

  // 1949-07-01 -> age 72 in 2021 -> RBD 2022-04-01
  const b2 = determineOwnerRbdStatus({ ownerBirthDate: '1949-07-01', ownerDeathDate: '2022-04-01' });
  assert.equal(b2.rmdAgeLabel, '72');
  assert.equal(b2.rbdDate, '2022-04-01');
  assert.equal(b2.diedAfterRBD, true);

  // 1950-12-31 -> age 72 in 2022 -> RBD 2023-04-01
  const b3 = determineOwnerRbdStatus({ ownerBirthDate: '1950-12-31', ownerDeathDate: '2023-03-31' });
  assert.equal(b3.rmdAgeLabel, '72');
  assert.equal(b3.rbdDate, '2023-04-01');
  assert.equal(b3.diedAfterRBD, false);

  // 1951-01-01 -> age 73 in 2024 -> RBD 2025-04-01
  const b4 = determineOwnerRbdStatus({ ownerBirthDate: '1951-01-01', ownerDeathDate: '2025-04-01' });
  assert.equal(b4.rmdAgeLabel, '73');
  assert.equal(b4.rbdDate, '2025-04-01');
  assert.equal(b4.diedAfterRBD, true);

  // 1951-05-15 -> age 73 in 2024 -> RBD 2025-04-01 exact April 1 boundary
  assert.equal(determineOwnerRbdStatus({ ownerBirthDate: '1951-05-15', ownerDeathDate: '2025-03-31' }).diedAfterRBD, false);
  assert.equal(determineOwnerRbdStatus({ ownerBirthDate: '1951-05-15', ownerDeathDate: '2025-04-01' }).diedAfterRBD, true);

  // 1959-12-31 -> age 73 per Prop. Reg. § 1.401(a)(9)-2(b)(2)(v) -> RBD 2033-04-01
  const b5 = determineOwnerRbdStatus({ ownerBirthDate: '1959-12-31', ownerDeathDate: '2026-10-01' });
  assert.equal(b5.rmdAgeLabel, '73');
  assert.equal(b5.rbdDate, '2033-04-01');
  assert.equal(b5.diedAfterRBD, false);

  // 1960-01-01 -> age 75 in 2035 -> RBD 2036-04-01
  const b6 = determineOwnerRbdStatus({ ownerBirthDate: '1960-01-01', ownerDeathDate: '2026-10-01' });
  assert.equal(b6.rmdAgeLabel, '75');
  assert.equal(b6.rbdDate, '2036-04-01');
  assert.equal(b6.diedAfterRBD, false);
});

test('Exact DOB 10-year age-gap rule (26 CFR § 1.401(a)(9)-4(e)(7)) & conflict guard', () => {
  // Verbatim T.D. 10001 regulatory example: owner 1953-10-01 -> cutoff 1963-10-01
  const edbExact = checkTenYearAgeGapEligibility({ ownerBirthDate: '1953-10-01', beneficiaryBirthDate: '1963-10-01' });
  assert.equal(edbExact.valid, true);
  assert.equal(edbExact.cutoffDate, '1963-10-01');
  assert.equal(edbExact.isWithinTenYears, true);

  const nedbNextDay = checkTenYearAgeGapEligibility({ ownerBirthDate: '1953-10-01', beneficiaryBirthDate: '1963-10-02' });
  assert.equal(nedbNextDay.valid, true);
  assert.equal(nedbNextDay.isWithinTenYears, false);

  // Leap-day owner 1960-02-29 -> non-leap year 1970 maps cutoff to 1970-02-28
  const leapIn = checkTenYearAgeGapEligibility({ ownerBirthDate: '1960-02-29', beneficiaryBirthDate: '1970-02-28' });
  assert.equal(leapIn.cutoffDate, '1970-02-28');
  assert.equal(leapIn.isWithinTenYears, true);

  const leapOut = checkTenYearAgeGapEligibility({ ownerBirthDate: '1960-02-29', beneficiaryBirthDate: '1970-03-01' });
  assert.equal(leapOut.isWithinTenYears, false);

  // Impossible date rejected cleanly
  assert.equal(checkTenYearAgeGapEligibility({ ownerBirthDate: '1953-02-30', beneficiaryBirthDate: '1965-01-01' }).valid, false);

  // Selecting NEDB while supplying exact DOBs proving <= 10 years younger MUST flag unsupported conflict
  const conflict = evaluateInheritedScenarioContract({
    ...DEFAULT_INHERITED_PARAMS,
    ownerBirthDate: '1953-10-01',
    beneficiaryBirthDate: '1963-10-01',
    beneficiaryAge: 62
  });
  assert.equal(conflict.status, 'unsupported');
  assert.equal(conflict.hasProjections, false);
  assert.equal(conflict.primaryResult, null);
  assert.equal(conflict.primaryComparison, null);
  assert.deepEqual(conflict.calculationTrace, []);
  assert.equal(buildContractCsv(conflict), '');
});

test('Unsupported beneficiary/account/date scenarios return null projections & empty CSV', () => {
  const unsupportedInputs = [
    { beneficiaryClass: 'surviving_spouse' },
    { beneficiaryClass: 'minor_child_of_owner' },
    { beneficiaryClass: 'disabled_or_chronically_ill' },
    { beneficiaryClass: 'not_more_than_10_years_younger' },
    { beneficiaryClass: 'eligible_designated_beneficiary' },
    { beneficiaryClass: 'non_designated_beneficiary' },
    { accountType: 'roth_inherited' },
    { deathTiming: 'before_2020' },
    { ownerDeathYear: 2019 }
  ];

  for (const override of unsupportedInputs) {
    const c = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, ...override });
    assert.equal(Object.isFrozen(c), true);
    assert.equal(c.status, 'unsupported', `Expected unsupported for ${JSON.stringify(override)}`);
    assert.equal(c.hasProjections, false);
    assert.equal(c.primaryResult, null);
    assert.equal(c.primaryComparison, null);
    assert.deepEqual(c.calculationTrace, []);
    assert.equal(buildContractCsv(c), '');
  }
});

test('Uncertainty handling: blocked by default, conditional opt-in, and dual RBD branches', () => {
  // Blocking uncertainty when account, beneficiary, or death timing is unknown
  for (const override of [
    { accountType: 'unknown' },
    { beneficiaryClass: 'unknown' },
    { deathTiming: 'unknown' }
  ]) {
    const blocked = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, ...override });
    assert.equal(blocked.status, 'uncertain_blocked');
    assert.equal(blocked.hasProjections, false);
    assert.equal(blocked.primaryResult, null);
    assert.equal(blocked.uncertainty.hasUncertainty, true);
    assert.ok(blocked.uncertainty.blockingReasons.length >= 1);
    assert.ok(blocked.uncertainty.verificationSteps.length >= 1);
    assert.equal(buildContractCsv(blocked), '');

    // Explicit opt-in conditional preview labels uncertainty in both contract & CSV
    const cond = evaluateInheritedScenarioContract({
      ...DEFAULT_INHERITED_PARAMS,
      ...override,
      allowConditionalPreview: true
    });
    assert.equal(cond.status, 'uncertain_conditional');
    assert.equal(cond.hasProjections, true);
    assert.equal(cond.uncertainty.conditionalPreview, true);
    const condCsv = buildContractCsv(cond);
    assert.ok(condCsv.includes('uncertain_conditional'));
    assert.ok(condCsv.includes('Conditional preview only'));
  }

  // Dual RBD branches when rbdStatus is unknown
  const dualAfter = evaluateInheritedScenarioContract({
    ...DEFAULT_INHERITED_PARAMS,
    rbdStatus: 'unknown',
    activeBranchKey: 'afterRbd'
  });
  assert.equal(dualAfter.status, 'uncertain_dual_branch');
  assert.equal(dualAfter.activeBranchKey, 'afterRbd');
  assert.equal(dualAfter.uncertainty.dualRbdBranches, true);
  assert.ok(dualAfter.branches.beforeRbd.result.scenario1.schedule[0].minRMD === 0);
  approxEq(dualAfter.branches.afterRbd.result.scenario1.schedule[0].minRMD, 250000 / 41.0, 1e-4);

  const dualBefore = evaluateInheritedScenarioContract({
    ...DEFAULT_INHERITED_PARAMS,
    rbdStatus: 'unknown',
    activeBranchKey: 'beforeRbd'
  });
  assert.equal(dualBefore.activeBranchKey, 'beforeRbd');
  assert.equal(dualBefore.primaryComparison.rows[0].minRMD, 0);
  assert.equal(buildContractCsv(dualBefore).includes('Before RBD (no Years 1-9 RMDs)'), true);
  assert.equal(buildContractCsv(dualAfter).includes('On/after RBD (annual Table I RMDs)'), true);
});

test('Exact numerical agreement across contract, year-by-year trace, and CSV export', () => {
  const cases = [
    { ...DEFAULT_INHERITED_PARAMS, taxYear: 2026, rbdStatus: 'after' },
    { ...DEFAULT_INHERITED_PARAMS, taxYear: 2027, rbdStatus: 'before' },
    { ...DEFAULT_INHERITED_PARAMS, taxYear: 2026, balance: 0 },
    { ...DEFAULT_INHERITED_PARAMS, taxYear: 2027, balance: 500000, stateRateKey: 'TX', rbdStatus: 'after' }
  ];

  for (const input of cases) {
    const c = evaluateInheritedScenarioContract(input);
    assert.equal(c.hasProjections, true);
    assert.equal(Object.isFrozen(c), true);
    assert.equal(Object.isFrozen(c.calculationTrace), true);
    assert.equal(c.calculationTrace.length, 10);

    const comp = c.primaryComparison;
    for (let i = 0; i < 10; i++) {
      const row = comp.rows[i];
      const tr = c.calculationTrace[i];
      assert.equal(tr.year, row.year);
      assert.equal(tr.calendarYear, row.calendarYear);
      approxEq(tr.startingBalance, row.optStartBalance, 1e-6);
      approxEq(tr.growth, row.optGrowth, 1e-6);
      approxEq(tr.optWithdrawal, row.optWithdrawal, 1e-6);
      approxEq(tr.optTotalTax, row.optTax, 1e-6);
      approxEq(tr.optNetDistribution, row.optNetDistribution, 1e-6);
      approxEq(tr.optEndingBalance, row.optEndBalance, 1e-6);
      assert.ok(tr.rmdUrl.startsWith('https://www.irs.gov/'));
      assert.ok(tr.bracketsUrl.startsWith('https://www.irs.gov/'));
    }

    const csv = buildContractCsv(c);
    assert.ok(csv.includes(`Tax Year,${input.taxYear}`));
    assert.ok(csv.includes('Projected 10-Yr Tax (Smoothed / Alt)'));
    assert.ok(csv.includes('Estimated Net Proceeds (Smoothed / Alt)'));
    assert.ok(csv.includes('Assumed Investment Growth (Smoothed / Alt)'));
    const expTax = roundCents(comp.totals.optTotalTax).toFixed(2);
    const expAltTax = roundCents(comp.totals.altTotalTax).toFixed(2);
    assert.ok(csv.includes(`${expTax} / ${expAltTax}`), `CSV missing exact tax pair ${expTax} / ${expAltTax}`);
    const expGrowth = roundCents(comp.totals.optTotalGrowth).toFixed(2);
    assert.ok(csv.includes(expGrowth), `CSV missing exact growth ${expGrowth}`);
  }
});

test('Locale-aware number parsing and USD/percentage formatting', () => {
  assert.equal(parseLocaleNumber('$250,000'), 250000);
  assert.equal(parseLocaleNumber(' 1,234.50 '), 1234.5);
  assert.equal(parseLocaleNumber('-5.5'), -5.5);
  assert.equal(parseLocaleNumber('0'), 0);
  assert.equal(Number.isNaN(parseLocaleNumber('250abc')), true);
  assert.equal(Number.isNaN(parseLocaleNumber('12.3.4')), true);
  assert.equal(Number.isNaN(parseLocaleNumber('')), true);
  assert.equal(Number.isNaN(parseLocaleNumber('12,34')), true);

  assert.equal(formatUsd(250000, 'en-US'), '$250,000');
  assert.equal(formatUsd(-0, 'en-US'), '$0');
  assert.equal(formatSignedUsd(52555, 'en-US'), '+$52,555');
  assert.equal(formatSignedUsd(-52555, 'en-US'), '-$52,555');
  assert.equal(formatSignedUsd(0, 'en-US'), '$0');
  assert.equal(formatPercent(6.0, 1, 'en-US'), '6.0%');
  assert.ok(formatUsd(250000, 'en-GB').includes('250,000'));
  assert.ok(formatUsd(250000, 'de-DE').includes('250.000'));
});

// =========================================================================
// 10. DEVELOPER CREDIT COMPONENT & SHARED FOOTER INTEGRATION
// =========================================================================
test('DeveloperCredit component renders exact accessible semantic markup without tracking or inline scripts', () => {
  assert.equal(DEVELOPER_CREDIT_CONFIG.prefix, 'Built by');
  assert.equal(DEVELOPER_CREDIT_CONFIG.name, 'Vnrbl0');
  assert.equal(DEVELOPER_CREDIT_CONFIG.href, 'https://vnrblzero.monster/');

  const html = renderDeveloperCreditHtml();
  assert.ok(html.includes('data-component="developer-credit"'));
  assert.ok(html.includes('href="https://vnrblzero.monster/"'));
  assert.ok(html.includes('target="_blank"'));
  assert.ok(html.includes('rel="noopener noreferrer"'));
  assert.ok(html.includes('aria-label="Vnrbl0 (opens in a new tab)"'));
  assert.ok(html.includes('aria-hidden="true"'));
  assert.equal(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), 'Built by Vnrbl0');
  assert.equal(/<script\b|\bon[a-z]+=/i.test(html), false);

  const sameTabHtml = renderDeveloperCreditHtml({ newTab: false });
  assert.equal(sameTabHtml.includes('target="_blank"'), false);
  assert.equal(sameTabHtml.includes('rel="noopener noreferrer"'), false);
  assert.equal(sameTabHtml.includes('<svg'), false);
});

test('injectDeveloperCreditIntoHtml preserves copyright/legal copy, is idempotent, skips non-footer views, and matches all 71 HTML routes', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(__dirname, '..');

  // Immersive / non-footer markup stays untouched
  const noFooter = '<html><body><main>Immersive view</main></body></html>';
  assert.equal(injectDeveloperCreditIntoHtml(noFooter), noFooter);

  // Every single HTML route transforms cleanly, preserves legal links & disclaimers, and is idempotent
  const dirs = ['', 'guides', 'states', 'rmd-table'];
  let totalRoutes = 0;
  for (const relDir of dirs) {
    const absDir = relDir ? path.join(rootDir, relDir) : rootDir;
    for (const file of fs.readdirSync(absDir)) {
      if (!file.endsWith('.html')) continue;
      totalRoutes++;
      const src = fs.readFileSync(path.join(absDir, file), 'utf8');
      const once = injectDeveloperCreditIntoHtml(src);
      const twice = injectDeveloperCreditIntoHtml(once);
      assert.equal(twice, once, `${relDir}/${file} transform must be idempotent`);
      assert.equal((once.match(/data-component="developer-credit"/g) || []).length, 1, `${relDir}/${file} must contain exactly 1 credit`);
      assert.ok(once.includes('class="footer-bottom-meta"'), `${relDir}/${file} missing .footer-bottom-meta wrapper`);
      if (src.includes('class="footer-disclaimer"')) {
        assert.ok(once.includes('class="footer-disclaimer"'), `${relDir}/${file} lost .footer-disclaimer`);
      }
      assert.ok(once.includes('All rights reserved.') || once.includes('Educational'), `${relDir}/${file} lost copyright text`);
    }
  }
  assert.equal(totalRoutes, 71, `Expected 71 public HTML routes, found ${totalRoutes}`);
});
