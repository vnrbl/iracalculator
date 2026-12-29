/**
 * Independent Numerical Regression Suite — Hand-Calculated Fixtures (No Production Circularity)
 * Runs via `node --test tests/independent-regression.test.mjs`
 *
 * Every expected dollar figure below is computed by hand directly from:
 * - IRS Rev. Proc. 2025-32 (Tax Year 2026 brackets & standard deduction, released Oct 9, 2025)
 * - IRS Rev. Proc. 2026-35 (Tax Year 2027 brackets & standard deduction, released Nov 5, 2026)
 * - IRC § 401(a)(9)(C) & (H), T.D. 10001 (26 CFR §§ 1.401(a)(9)-1 to -9, July 19, 2024)
 * - IRS Pub 590-B Appendix B Table I (effective 2022+)
 * - IRS Notices 2022-53, 2023-54, and 2024-35 (2021–2024 penalty relief)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_INHERITED_PARAMS,
  SCENARIO_SCHEMAS,
  ROUNDING_DISCLOSURE,
  calculateFederalTax,
  determineOwnerRbdStatus,
  checkTenYearAgeGapEligibility,
  evaluateInheritedScenarioContract,
  evaluateRothVsTradContract,
  evaluateRmdContract,
  buildContractCsv,
  roundCents
} from '../assets/js/tax-data.js';

// =========================================================================
// FIXTURE 1: 2026 vs. 2027 Near-Bracket-Threshold Exact Arithmetic
// Basis: Pre-RBD, MFJ, $100,000 gross, 0% growth, 0% income growth, TX (0% state),
// $40,000 balance, owner death year 2025 (deadline 2035-12-31).
//
// Tax Year 2026 (Rev. Proc. 2025-32):
//   Std. ded = $32,200 -> taxable base = $100,000 - $32,200 = $67,800
//   MFJ 12% bracket top = $100,800 -> 12% headroom = $100,800 - $67,800 = $33,000
//   Wait-to-Yr-10 ($40,000 in Yr 10): $33,000 * 12% + $7,000 * 22% = $3,960 + $1,540 = $5,500.00
//   Smoothed (fills 12% across Yrs 1–10): $40,000 * 12% = $4,800.00
//
// Tax Year 2027 (Rev. Proc. 2026-35):
//   Std. ded = $33,200 -> taxable base = $100,000 - $33,200 = $66,800
//   MFJ 12% bracket top = $104,050 -> 12% headroom = $104,050 - $66,800 = $37,250
//   Wait-to-Yr-10 ($40,000 in Yr 10): $37,250 * 12% + $2,750 * 22% = $4,470 + $605 = $5,075.00
//   Smoothed: $40,000 * 12% = $4,800.00
//   Switching 2026 -> 2027 reduces Wait-to-Yr-10 tax by exactly $425.00.
// =========================================================================
test('Fixture 1: 2026 vs. 2027 near-bracket-threshold exact hand-computed arithmetic', () => {
  const base = {
    ...DEFAULT_INHERITED_PARAMS,
    taxYear: 2026,
    filingStatus: 'married',
    incomeType: 'gross',
    baseIncome: 100000,
    incomeGrowthRate: 0,
    annualGrowthRate: 0,
    stateRateKey: 'TX',
    balance: 40000,
    ownerDeathYear: 2025,
    diedAfterRBD: false,
    rbdStatus: 'before'
  };

  const c26 = evaluateInheritedScenarioContract(base);
  assert.equal(c26.status, 'supported');
  assert.equal(c26.taxYear, 2026);
  assert.equal(roundCents(c26.primaryComparison.totals.altTotalTax), 5500.00);
  assert.equal(roundCents(c26.primaryComparison.totals.altNetAfterTax), 34500.00);
  assert.equal(roundCents(c26.primaryComparison.totals.optTotalTax), 4800.00);
  assert.equal(roundCents(c26.primaryComparison.totals.optNetAfterTax), 35200.00);
  assert.equal(roundCents(c26.primaryComparison.totals.taxDiff), -700.00);
  assert.equal(roundCents(c26.primaryComparison.totals.netAfterTaxDiff), 700.00);

  const c27 = evaluateInheritedScenarioContract({ ...base, taxYear: 2027 });
  assert.equal(c27.status, 'supported');
  assert.equal(c27.taxYear, 2027);
  assert.equal(roundCents(c27.primaryComparison.totals.altTotalTax), 5075.00);
  assert.equal(roundCents(c27.primaryComparison.totals.altNetAfterTax), 34925.00);
  assert.equal(roundCents(c27.primaryComparison.totals.optTotalTax), 4800.00);
  assert.equal(roundCents(c27.primaryComparison.totals.optNetAfterTax), 35200.00);
  assert.equal(roundCents(c27.primaryComparison.totals.taxDiff), -275.00);
  assert.equal(roundCents(c27.primaryComparison.totals.netAfterTaxDiff), 275.00);

  // Switching only taxYear 2026 -> 2027 shifts Wait-to-Yr-10 tax by exactly -$425.00
  assert.equal(roundCents(c27.primaryComparison.totals.altTotalTax - c26.primaryComparison.totals.altTotalTax), -425.00);
});

// =========================================================================
// FIXTURE 2: Single & HOH Bracket Boundary Precision ($1 below / at / $1 above)
// Independently summed from Rev. Proc. 2025-32 (2026) and Rev. Proc. 2026-35 (2027).
// =========================================================================
test('Fixture 2: Single & HOH bracket kinks ($1 below, at, and $1 above) for 2026 and 2027', () => {
  const cases = [
    // 2026 Single
    { year: 2026, status: 'single', kinks: [
      [12400, 0.10, 0.12],
      [50400, 0.12, 0.22],
      [105700, 0.22, 0.24],
      [201775, 0.24, 0.32],
      [256225, 0.32, 0.35],
      [640600, 0.35, 0.37]
    ]},
    // 2026 HOH
    { year: 2026, status: 'hoh', kinks: [
      [17700, 0.10, 0.12],
      [67450, 0.12, 0.22],
      [105700, 0.22, 0.24],
      [201750, 0.24, 0.32],
      [256200, 0.32, 0.35],
      [640600, 0.35, 0.37]
    ]},
    // 2027 Single
    { year: 2027, status: 'single', kinks: [
      [12800, 0.10, 0.12],
      [52025, 0.12, 0.22],
      [109125, 0.22, 0.24],
      [208325, 0.24, 0.32],
      [264550, 0.32, 0.35],
      [661375, 0.35, 0.37]
    ]},
    // 2027 HOH
    { year: 2027, status: 'hoh', kinks: [
      [18250, 0.10, 0.12],
      [69650, 0.12, 0.22],
      [109100, 0.22, 0.24],
      [208300, 0.24, 0.32],
      [264550, 0.32, 0.35],
      [661350, 0.35, 0.37]
    ]}
  ];

  for (const tc of cases) {
    let cumTax = 0;
    let prev = 0;
    for (const [kink, rBelow, rAbove] of tc.kinks) {
      cumTax += (kink - prev) * rBelow;
      prev = kink;

      const at = calculateFederalTax(kink, tc.status, tc.year);
      const below = calculateFederalTax(kink - 1, tc.status, tc.year);
      const above = calculateFederalTax(kink + 1, tc.status, tc.year);

      assert.ok(Math.abs(at - cumTax) < 1e-6, `${tc.year} ${tc.status} at ${kink}: got ${at}, expected ${cumTax}`);
      assert.ok(Math.abs((at - below) - rBelow) < 1e-6, `${tc.year} ${tc.status} below ${kink}`);
      assert.ok(Math.abs((above - at) - rAbove) < 1e-6, `${tc.year} ${tc.status} above ${kink}`);
    }
  }
});

// =========================================================================
// FIXTURE 3: Zero Balance ($0) Across All Modes, Branches & Time-Adjusted Views
// =========================================================================
test('Fixture 3: Zero balance ($0) produces exact $0.00 across all modes, branches, years, and CSV', () => {
  for (const taxYear of [2026, 2027]) {
    for (const rbdStatus of ['before', 'after', 'unknown']) {
      for (const alternativeKey of [1, 2]) {
        for (const includeTimeAdjusted of [false, true]) {
          const c = evaluateInheritedScenarioContract({
            ...DEFAULT_INHERITED_PARAMS,
            taxYear,
            rbdStatus,
            alternativeKey,
            includeTimeAdjusted,
            balance: 0
          });
          assert.equal(c.hasProjections, true);
          const t = c.primaryComparison.totals;
          assert.equal(Object.is(t.optTotalTax, -0), false);
          assert.equal(t.optTotalTax, 0);
          assert.equal(t.altTotalTax, 0);
          assert.equal(t.optNetAfterTax, 0);
          assert.equal(t.altNetAfterTax, 0);
          assert.equal(t.optTotalGrowth, 0);
          assert.equal(t.altTotalGrowth, 0);
          assert.equal(t.optPresentValueNet, 0);
          assert.equal(t.optReinvestedTerminal, 0);
          assert.ok(Number.isFinite(t.optEffectiveRate) && t.optEffectiveRate === 0);
          const csv = buildContractCsv(c);
          assert.ok(csv.includes('0.00 / 0.00'));
          assert.equal(csv.includes('NaN'), false);
        }
      }
    }
  }
});

// =========================================================================
// FIXTURE 4: Date-Based RBD Cohort Boundaries, Edge Ages & Transitional Relief
// =========================================================================
test('Fixture 4: Exact March 31 / April 1 RBD cohort boundaries, edge ages, and 2021–2024 penalty relief', () => {
  const cohortChecks = [
    { birth: '1948-06-30', rmdAgeLabel: '70½', rbd: '2019-04-01', before: '2019-03-31', after: '2019-04-01' },
    { birth: '1948-07-01', rmdAgeLabel: '70½', rbd: '2020-04-01', before: '2020-03-31', after: '2020-04-01' },
    { birth: '1949-06-30', rmdAgeLabel: '70½', rbd: '2020-04-01', before: '2020-03-31', after: '2020-04-01' },
    { birth: '1949-07-01', rmdAgeLabel: '72',  rbd: '2022-04-01', before: '2022-03-31', after: '2022-04-01' },
    { birth: '1950-12-31', rmdAgeLabel: '72',  rbd: '2023-04-01', before: '2023-03-31', after: '2023-04-01' },
    { birth: '1951-01-01', rmdAgeLabel: '73',  rbd: '2025-04-01', before: '2025-03-31', after: '2025-04-01' },
    { birth: '1959-12-31', rmdAgeLabel: '73',  rbd: '2033-04-01', before: '2033-03-31', after: '2033-04-01' },
    { birth: '1960-01-01', rmdAgeLabel: '75',  rbd: '2036-04-01', before: '2036-03-31', after: '2036-04-01' }
  ];

  for (const row of cohortChecks) {
    const pre = determineOwnerRbdStatus({ ownerBirthDate: row.birth, ownerDeathDate: row.before });
    const post = determineOwnerRbdStatus({ ownerBirthDate: row.birth, ownerDeathDate: row.after });
    assert.equal(pre.valid, true);
    assert.equal(pre.rmdAgeLabel, row.rmdAgeLabel);
    assert.equal(pre.rbdDate, row.rbd);
    assert.equal(pre.diedAfterRBD, false, `${row.birth} death ${row.before} must be BEFORE RBD`);
    assert.equal(post.diedAfterRBD, true, `${row.birth} death ${row.after} must be ON/AFTER RBD`);
  }

  // Exact DOB 10-year age-gap boundary (26 CFR § 1.401(a)(9)-4(e)(7)) including leap day
  assert.equal(checkTenYearAgeGapEligibility({ ownerBirthDate: '1953-10-01', beneficiaryBirthDate: '1963-10-01' }).isWithinTenYears, true);
  assert.equal(checkTenYearAgeGapEligibility({ ownerBirthDate: '1953-10-01', beneficiaryBirthDate: '1963-10-02' }).isWithinTenYears, false);
  assert.equal(checkTenYearAgeGapEligibility({ ownerBirthDate: '1960-02-29', beneficiaryBirthDate: '1970-02-28' }).isWithinTenYears, true);
  assert.equal(checkTenYearAgeGapEligibility({ ownerBirthDate: '1960-02-29', beneficiaryBirthDate: '1970-03-01' }).isWithinTenYears, false);

  // Edge beneficiary ages (IRS Pub 590-B Table I verbatim)
  const age0 = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, beneficiaryAge: 0, annualGrowthRate: 0, balance: 84600 });
  assert.equal(age0.primaryResult.scenario1.schedule[0].rmdDivisor, 84.6);
  assert.equal(roundCents(age0.primaryResult.scenario1.schedule[0].minRMD), 1000.00);

  const age105 = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, beneficiaryAge: 105, annualGrowthRate: 0, balance: 100000 });
  assert.equal(age105.primaryResult.scenario1.schedule[0].rmdDivisor, 2.1);
  assert.equal(age105.primaryResult.scenario1.schedule[1].rmdDivisor, 1.1);
  assert.equal(age105.primaryResult.scenario1.schedule[2].rmdDivisor, 1.0); // floor at 1.0
  assert.equal(age105.primaryResult.scenario1.schedule[2].endingBalance, 0);

  const age120 = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, beneficiaryAge: 120, annualGrowthRate: 0, balance: 100000 });
  assert.equal(age120.primaryResult.scenario1.schedule[0].rmdDivisor, 1.0);
  assert.equal(age120.primaryResult.scenario1.schedule[0].minRMD, 100000);
  assert.equal(age120.primaryResult.scenario1.schedule[0].endingBalance, 0);

  // Transitional penalty relief flags (IRS Notices 2022-53, 2023-54, 2024-35) for 2021 death
  const d2021 = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, ownerDeathYear: 2021, rbdStatus: 'after' });
  const reliefYears = d2021.calculationTrace.filter(r => r.penaltyReliefYear).map(r => r.calendarYear);
  const nonReliefYears = d2021.calculationTrace.filter(r => !r.penaltyReliefYear).map(r => r.calendarYear);
  assert.deepEqual(reliefYears, [2022, 2023, 2024]);
  assert.deepEqual(nonReliefYears, [2025, 2026, 2027, 2028, 2029, 2030, 2031]);
});

// =========================================================================
// FIXTURE 5: Invalid Inputs vs. Unsupported Cases + Owner DOB/Death Conflict
// =========================================================================
test('Fixture 5: Invalid inputs return status "invalid" (never "unsupported"); 2027 death year is version-aware', () => {
  const invalidCases = [
    { ownerDeathYear: '' },
    { ownerDeathYear: '2025-02-30' },
    { ownerDeathYear: '2025.5' },
    { balance: -1 },
    { beneficiaryAge: 45.5 },
    { annualGrowthRate: -35 },
    { ownerBirthDate: '1965-05-01', ownerDeathDate: '1960-01-01' }
  ];

  for (const override of invalidCases) {
    const c = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, ...override });
    assert.equal(c.status, 'invalid', `Expected status="invalid" for ${JSON.stringify(override)}, got "${c.status}"`);
    assert.equal(c.hasProjections, false);
    assert.equal(c.primaryResult, null);
    assert.deepEqual(c.calculationTrace, []);
    assert.equal(buildContractCsv(c), '');
    assert.equal(/pre-SECURE/i.test(c.authority), false, `Invalid input must not cite pre-SECURE Act: ${JSON.stringify(override)}`);
  }

  // Death year 2027 under 2026 rules -> unsupported with version-aware guidance (not pre-SECURE Act)
  const d27In26 = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, taxYear: 2026, ownerDeathYear: 2027 });
  assert.equal(d27In26.status, 'unsupported');
  assert.equal(/pre-SECURE/i.test(d27In26.reasonTitle), false);
  assert.equal(/pre-SECURE/i.test(d27In26.authority), false);
  assert.match(d27In26.reasonTitle, /2026|selected tax year|exceeds/i);
  assert.match(d27In26.reasonMessage, /2027/);

  // Same input under 2027 rules -> supported, deadline Dec 31, 2037
  const d27In27 = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, taxYear: 2027, ownerDeathYear: 2027 });
  assert.equal(d27In27.status, 'supported');
  assert.equal(d27In27.primaryResult.finalDeadlineDate, '2037-12-31');

  // Statutory unsupported scenarios
  const unsupportedCases = [
    { accountType: 'roth_inherited' },
    { beneficiaryClass: 'surviving_spouse' },
    { beneficiaryClass: 'minor_child_of_owner' },
    { beneficiaryClass: 'disabled_or_chronically_ill' },
    { beneficiaryClass: 'not_more_than_10_years_younger' },
    { beneficiaryClass: 'non_designated_beneficiary' },
    { ownerDeathYear: 2019 },
    { deathTiming: 'before_2020' }
  ];
  for (const override of unsupportedCases) {
    const c = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, ...override });
    assert.equal(c.status, 'unsupported', `Expected unsupported for ${JSON.stringify(override)}`);
    assert.equal(c.hasProjections, false);
    assert.equal(c.primaryResult, null);
    assert.equal(buildContractCsv(c), '');
  }
});

// =========================================================================
// FIXTURE 6: Tradeoff Integrity, Rapid State Sequence & Contract Parity
// =========================================================================
test('Fixture 6: Positive-growth tradeoff integrity, rapid switching isolation & exact contract/CSV parity', () => {
  const def = evaluateInheritedScenarioContract(DEFAULT_INHERITED_PARAMS);
  assert.equal(def.status, 'supported');
  // At 6% growth on $250k, smoothing lowers tax AND lowers nominal uninvested net proceeds
  assert.ok(def.primaryComparison.totals.optTotalTax < def.primaryComparison.totals.altTotalTax);
  assert.ok(def.primaryComparison.totals.optNetAfterTax < def.primaryComparison.totals.altNetAfterTax);

  // Rapid sequence of heterogeneous calls — verify zero cross-contamination & full immutability
  const seq = [
    evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, balance: 250000, taxYear: 2026 }),
    evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, balance: 0, taxYear: 2026 }),
    evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, balance: -50, taxYear: 2026 }),
    evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, accountType: 'roth_inherited' }),
    evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, balance: 40000, taxYear: 2027, rbdStatus: 'unknown', activeBranchKey: 'beforeRbd' })
  ];

  assert.equal(Object.isFrozen(seq[0]), true);
  assert.equal(roundCents(seq[0].primaryComparison.totals.optTotalTax), roundCents(def.primaryComparison.totals.optTotalTax));
  assert.equal(seq[1].primaryComparison.totals.optTotalTax, 0);
  assert.equal(seq[2].status, 'invalid');
  assert.equal(seq[3].status, 'unsupported');
  assert.equal(seq[4].status, 'uncertain_dual_branch');
  assert.equal(seq[4].activeBranchKey, 'beforeRbd');

  const csv4 = buildContractCsv(seq[4]);
  const t4 = seq[4].primaryComparison.totals;
  assert.ok(csv4.includes(`${roundCents(t4.optTotalTax).toFixed(2)} / ${roundCents(t4.altTotalTax).toFixed(2)}`));
  assert.ok(csv4.includes(`${roundCents(t4.optNetAfterTax).toFixed(2)} / ${roundCents(t4.altNetAfterTax).toFixed(2)}`));
  assert.ok(csv4.includes(`${roundCents(t4.optTotalGrowth).toFixed(2)} / ${roundCents(t4.altTotalGrowth).toFixed(2)}`));

  // Exact trace-to-comparison parity on default case
  const traceTaxSum = def.calculationTrace.reduce((s, r) => s + r.optTotalTax, 0);
  const traceNetSum = def.calculationTrace.reduce((s, r) => s + r.optNetDistribution, 0);
  const traceGrowthSum = def.calculationTrace.reduce((s, r) => s + r.growth, 0);
  assert.ok(Math.abs(traceTaxSum - def.primaryComparison.totals.optTotalTax) < 1e-6);
  assert.ok(Math.abs(traceNetSum - def.primaryComparison.totals.optNetAfterTax) < 1e-6);
  assert.ok(Math.abs(traceGrowthSum - def.primaryComparison.totals.optTotalGrowth) < 1e-6);
});

// =========================================================================
// FIXTURE 7: Impossible Cross-Field Scenario Rejection & Shared Schema
// =========================================================================
test('Fixture 7: Impossible cross-field combinations rejected across all 3 calculators with shared schemas', () => {
  assert.equal(Object.isFrozen(SCENARIO_SCHEMAS), true);
  assert.equal(Object.isFrozen(ROUNDING_DISCLOSURE), true);
  assert.ok(ROUNDING_DISCLOSURE.summaryText.includes('$0.01'));

  // Inherited IRA impossible combinations
  const inhImpossible = [
    { ownerDeathYear: 2025, ownerDeathDate: '2024-06-15', ownerBirthDate: '1950-01-01', code: 'death_year_date_mismatch' },
    { ownerDeathYear: 2025, ownerBirthDate: '2026-01-01', code: 'owner_birth_after_death' },
    { ownerDeathYear: 2025, beneficiaryBirthDate: '2028-01-01', code: 'beneficiary_born_after_distribution_year' },
    { ownerDeathYear: 2025, beneficiaryBirthDate: '1980-05-01', beneficiaryAge: 25, code: 'beneficiary_age_dob_mismatch' }
  ];
  for (const tc of inhImpossible) {
    const c = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, ...tc });
    assert.equal(c.status, 'invalid', `Expected invalid for ${tc.code}`);
    assert.equal(c.hasProjections, false);
    assert.equal(c.primaryResult, null);
    assert.equal(c.errors[0]?.code, tc.code);
    assert.equal(buildContractCsv(c), '');
    assert.equal(c.roundingDisclosure.summaryText, ROUNDING_DISCLOSURE.summaryText);
  }

  // Roth vs. Traditional impossible combinations & immutable contract
  const rvtSingleSpouse = evaluateRothVsTradContract({
    taxYear: 2026,
    filingStatus: 'single',
    coveredByWorkplacePlan: 'spouse_only',
    currentBalance: 25000,
    annualContribution: 7500,
    currentAge: 35,
    retirementAge: 65
  });
  assert.equal(Object.isFrozen(rvtSingleSpouse), true);
  assert.equal(rvtSingleSpouse.status, 'invalid');
  assert.equal(rvtSingleSpouse.hasProjections, false);
  assert.equal(rvtSingleSpouse.result, null);
  assert.ok(rvtSingleSpouse.errors.some(e => e.code === 'invalid_workplace_plan_combo'));

  const rvtBadMagi = evaluateRothVsTradContract({
    taxYear: 2026,
    magi: -1000,
    currentBalance: 25000,
    annualContribution: 7500,
    currentAge: 35,
    retirementAge: 65
  });
  assert.equal(rvtBadMagi.status, 'invalid');
  assert.ok(rvtBadMagi.errors.some(e => e.code === 'invalid_magi'));

  const rvtTextMagi = evaluateRothVsTradContract({
    taxYear: 2026,
    magi: 'abc',
    currentBalance: 25000,
    annualContribution: 7500,
    currentAge: 35,
    retirementAge: 65
  });
  assert.equal(rvtTextMagi.status, 'invalid');
  assert.ok(rvtTextMagi.errors.some(e => e.code === 'invalid_magi'));

  // Owner RMD impossible birth-year vs age mismatch & malformed inputs
  const rmdMismatch = evaluateRmdContract({
    taxYear: 2026,
    priorBalance: 500000,
    currentAge: 90,
    ownerBirthYear: 1950
  });
  assert.equal(Object.isFrozen(rmdMismatch), true);
  assert.equal(rmdMismatch.status, 'invalid');
  assert.equal(rmdMismatch.hasProjections, false);
  assert.equal(rmdMismatch.result, null);
  assert.equal(rmdMismatch.errors[0]?.code, 'age_birth_year_mismatch');

  const rmdBadYear = evaluateRmdContract({
    taxYear: 2026,
    priorBalance: 500000,
    currentAge: 73,
    ownerBirthYear: 1953.5
  });
  assert.equal(rmdBadYear.status, 'invalid');
  assert.equal(rmdBadYear.errors[0]?.code, 'invalid_birth_year');
});

// =========================================================================
// FIXTURE 8: 2026 vs. 2027 Roth/Traditional MAGI Phase-Outs & RMD Cohorts
// Independently verified from IRS Notice 2025-67 (2026) & Notice 2026-66 (2027).
// =========================================================================
test('Fixture 8: 2026 vs. 2027 MAGI phase-outs (incl. $200 floor) and Owner RMD Table III cohort boundaries', () => {
  // 2026 Single Roth phase-out: $153,000 – $168,000
  const r26Full = evaluateRothVsTradContract({ taxYear: 2026, filingStatus: 'single', magi: 153000, annualContribution: 7500, currentAge: 35, retirementAge: 65 });
  assert.equal(r26Full.eligibility.roth.status, 'full');
  assert.equal(r26Full.eligibility.roth.allowed, 7500);

  const r26Floor = evaluateRothVsTradContract({ taxYear: 2026, filingStatus: 'single', magi: 167999, annualContribution: 7500, currentAge: 35, retirementAge: 65 });
  assert.equal(r26Floor.eligibility.roth.status, 'partial');
  assert.equal(r26Floor.eligibility.roth.allowed, 200); // statutory $200 minimum

  const r26Zero = evaluateRothVsTradContract({ taxYear: 2026, filingStatus: 'single', magi: 168000, annualContribution: 7500, currentAge: 35, retirementAge: 65 });
  assert.equal(r26Zero.eligibility.roth.status, 'none');
  assert.equal(r26Zero.eligibility.roth.allowed, 0);

  // 2027 Single Roth phase-out: $158,000 – $173,000 (so $155,000 is FULL in 2027, PARTIAL in 2026)
  const r26Mid = evaluateRothVsTradContract({ taxYear: 2026, filingStatus: 'single', magi: 155000, annualContribution: 7500, currentAge: 35, retirementAge: 65 });
  const r27Mid = evaluateRothVsTradContract({ taxYear: 2027, filingStatus: 'single', magi: 155000, annualContribution: 7500, currentAge: 35, retirementAge: 65 });
  assert.equal(r26Mid.eligibility.roth.status, 'partial');
  assert.equal(r27Mid.eligibility.roth.status, 'full');

  // 2027 MFJ spouse_only Trad phase-out: $250,000 – $260,000
  const r27Spouse = evaluateRothVsTradContract({
    taxYear: 2027,
    filingStatus: 'married',
    coveredByWorkplacePlan: 'spouse_only',
    magi: 255000,
    annualContribution: 7500,
    currentAge: 40,
    retirementAge: 65
  });
  assert.equal(r27Spouse.status, 'supported');
  assert.equal(r27Spouse.eligibility.traditionalDeductible.status, 'partial');
  assert.equal(r27Spouse.eligibility.traditionalDeductible.allowed, 3750);

  // Owner RMD cohort: birth year 1953 turning 73 in 2026 -> first RMD deadline April 1, 2027
  const rmd73 = evaluateRmdContract({ taxYear: 2026, priorBalance: 530000, currentAge: 73, ownerBirthYear: 1953, annualReturn: 0, taxRate: 22 });
  assert.equal(rmd73.status, 'supported');
  assert.equal(rmd73.result.isFirstRmdYear, true);
  assert.equal(rmd73.result.firstDistributionDeadline, 'April 1, 2027');
  assert.equal(rmd73.result.year1.divisor, 26.5);
  assert.equal(roundCents(rmd73.result.year1.rmd), 20000.00);
  assert.equal(roundCents(rmd73.result.year1.tax), 4400.00);
  assert.equal(roundCents(rmd73.result.year1.net), 15600.00);

  // Owner born 1960 (RMD age 75): at age 66 in 2026, RMD is NOT yet required
  const rmd1960 = evaluateRmdContract({ taxYear: 2026, priorBalance: 500000, currentAge: 66, ownerBirthYear: 1960 });
  assert.equal(rmd1960.status, 'unsupported');
  assert.equal(rmd1960.code, 'rmd_not_yet_required');
});

// =========================================================================
// FIXTURE 9: Appropriate Monotonicity, Rounding Tolerances & 1,000-Run Perf
// =========================================================================
test('Fixture 9: Monotonicity (where mathematically valid), rounding tolerances, and performance benchmarks', () => {
  // 1. Federal tax strictly non-decreasing with taxable income (2026 & 2027)
  for (const year of [2026, 2027]) {
    let prevTax = -1;
    for (let inc = 0; inc <= 800000; inc += 25000) {
      const t = calculateFederalTax(inc, 'married', year);
      assert.ok(t >= prevTax, `${year} federal tax decreased at ${inc}`);
      prevTax = t;
    }
  }

  // 2. Zero-growth dominance: Smoothed Tax <= Equal <= Defer, Smoothed Net >= Equal >= Defer
  const zWait = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, annualGrowthRate: 0, alternativeKey: 1 });
  const zEq = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, annualGrowthRate: 0, alternativeKey: 2 });
  assert.ok(zWait.primaryComparison.totals.optTotalTax <= zEq.primaryComparison.totals.altTotalTax + 0.01);
  assert.ok(zEq.primaryComparison.totals.altTotalTax <= zWait.primaryComparison.totals.altTotalTax + 0.01);
  assert.ok(zWait.primaryComparison.totals.optNetAfterTax >= zEq.primaryComparison.totals.altNetAfterTax - 0.01);

  // 3. State tax monotonicity (0% < 5% < 9.3%)
  const st0 = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, stateRateKey: 'TX' }).primaryComparison.totals.optTotalTax;
  const st5 = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, stateRateKey: 'MA' }).primaryComparison.totals.optTotalTax;
  const st93 = evaluateInheritedScenarioContract({ ...DEFAULT_INHERITED_PARAMS, stateRateKey: 'CA' }).primaryComparison.totals.optTotalTax;
  assert.ok(st0 < st5 && st5 < st93);

  // 4. RMD prior-balance monotonicity
  const rm1 = evaluateRmdContract({ taxYear: 2026, priorBalance: 100000, currentAge: 75, ownerBirthYear: 1951 }).result.year1.rmd;
  const rm2 = evaluateRmdContract({ taxYear: 2026, priorBalance: 250000, currentAge: 75, ownerBirthYear: 1951 }).result.year1.rmd;
  const rm3 = evaluateRmdContract({ taxYear: 2026, priorBalance: 500000, currentAge: 75, ownerBirthYear: 1951 }).result.year1.rmd;
  assert.ok(rm1 < rm2 && rm2 < rm3);

  // 5. Display rounding tolerance (|round(x) - x| <= 0.50) & CSV cent tolerance (<= 0.005)
  const def = evaluateInheritedScenarioContract(DEFAULT_INHERITED_PARAMS);
  for (const r of def.calculationTrace) {
    assert.ok(Math.abs(Math.round(r.optTotalTax) - r.optTotalTax) <= 0.5);
    assert.ok(Math.abs(roundCents(r.optTotalTax) - r.optTotalTax) <= 0.005);
  }

  // 6. Performance benchmarks (1,000 contract evaluations each)
  const t0 = performance.now();
  for (let i = 0; i < 1000; i++) evaluateInheritedScenarioContract(DEFAULT_INHERITED_PARAMS);
  const inhMs = performance.now() - t0;

  const t1 = performance.now();
  for (let i = 0; i < 1000; i++) evaluateRothVsTradContract({ taxYear: 2026, currentBalance: 25000, annualContribution: 7500, currentAge: 35, retirementAge: 65 });
  const rvtMs = performance.now() - t1;

  const t2 = performance.now();
  for (let i = 0; i < 1000; i++) evaluateRmdContract({ taxYear: 2026, priorBalance: 500000, currentAge: 73, ownerBirthYear: 1953 });
  const rmdMs = performance.now() - t2;

  console.log(`PERF CONTRACTS (1,000 runs each): Inherited=${inhMs.toFixed(1)}ms (${(inhMs / 1000).toFixed(3)}ms/run), RothVsTrad=${rvtMs.toFixed(1)}ms (${(rvtMs / 1000).toFixed(3)}ms/run), RMD=${rmdMs.toFixed(1)}ms (${(rmdMs / 1000).toFixed(3)}ms/run)`);
  assert.ok(inhMs < 5000 && rvtMs < 2000 && rmdMs < 2000);
});
