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
import {
  TAX_BRACKETS_2026,
  STANDARD_DEDUCTION_2026,
  IRA_LIMITS_2026,
  SINGLE_LIFE_TABLE,
  UNIFORM_LIFETIME_TABLE,
  INHERITED_IRA_RULE_MATRIX,
  roundCents,
  parseFinite,
  resolveStateRate,
  toTaxableBase,
  validateOwnerDeathYear,
  classifyInheritedScenario,
  getSingleLifeDivisor,
  getUniformLifetimeDivisor,
  calculateFederalTax,
  calculateIncrementalTax,
  getTopBracketRate,
  getIraLimit2026,
  runInheritedSimulation,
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
