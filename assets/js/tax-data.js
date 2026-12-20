/**
 * IRACALCULATOR — 2026 IRS Tax Tables & Financial Simulation Engine
 * Pure ES module with zero DOM dependencies (directly unit-testable in Node).
 *
 * Sources:
 * - 2026 Federal Income Tax Brackets & Standard Deduction (IRS Rev. Proc. 2025-32 / 2026 tax year)
 * - 2026 IRA Contribution Limits: $7,500 base, $1,100 catch-up age 50+ ($8,600 total)
 * - IRS Publication 590-B Table I (Single Life Expectancy) — Inherited IRA RMDs
 * - IRS Publication 590-B Table III (Uniform Lifetime Table) — Owner RMDs age 73+
 */

export const TAX_BRACKETS_2026 = {
  single: [
    { max: 12400, rate: 0.10 },
    { max: 50400, rate: 0.12 },
    { max: 105700, rate: 0.22 },
    { max: 201775, rate: 0.24 },
    { max: 256225, rate: 0.32 },
    { max: 640600, rate: 0.35 },
    { max: Infinity, rate: 0.37 }
  ],
  married: [
    { max: 24800, rate: 0.10 },
    { max: 100800, rate: 0.12 },
    { max: 211400, rate: 0.22 },
    { max: 403550, rate: 0.24 },
    { max: 512450, rate: 0.32 },
    { max: 768700, rate: 0.35 },
    { max: Infinity, rate: 0.37 }
  ],
  hoh: [
    { max: 17700, rate: 0.10 },
    { max: 67450, rate: 0.12 },
    { max: 105700, rate: 0.22 },
    { max: 201750, rate: 0.24 },
    { max: 256200, rate: 0.32 },
    { max: 640600, rate: 0.35 },
    { max: Infinity, rate: 0.37 }
  ]
};

export const STANDARD_DEDUCTION_2026 = {
  single: 16100,
  married: 32200,
  hoh: 24150
};

export const IRA_LIMITS_2026 = {
  base: 7500,
  catchUp50: 1100,
  total50Plus: 8600
};

export const FILING_STATUS_LABELS = {
  single: 'Single',
  married: 'Married filing jointly',
  hoh: 'Head of household'
};

// IRS Publication 590-B Table I — Single Life Expectancy (effective 2022+)
export const SINGLE_LIFE_TABLE = {
  18: 67.0, 19: 66.0, 20: 65.0, 21: 64.1, 22: 63.1, 23: 62.1, 24: 61.1,
  25: 60.2, 26: 59.2, 27: 58.2, 28: 57.3, 29: 56.3, 30: 55.3, 31: 54.4,
  32: 53.4, 33: 52.5, 34: 51.5, 35: 50.5, 36: 49.6, 37: 48.6, 38: 47.7,
  39: 46.7, 40: 45.7, 41: 44.8, 42: 43.8, 43: 42.9, 44: 41.9, 45: 41.0,
  46: 40.0, 47: 39.0, 48: 38.1, 49: 37.1, 50: 36.2, 51: 35.3, 52: 34.3,
  53: 33.4, 54: 32.5, 55: 31.6, 56: 30.6, 57: 29.8, 58: 28.9, 59: 28.0,
  60: 27.1, 61: 26.2, 62: 25.4, 63: 24.5, 64: 23.7, 65: 22.9, 66: 22.0,
  67: 21.2, 68: 20.4, 69: 19.6, 70: 18.8, 71: 18.0, 72: 17.2, 73: 16.4,
  74: 15.6, 75: 14.8, 76: 14.1, 77: 13.3, 78: 12.6, 79: 11.9, 80: 11.2,
  81: 10.5, 82: 9.9,  83: 9.3,  84: 8.7,  85: 8.1,  86: 7.6,  87: 7.1,
  88: 6.6,  89: 6.1,  90: 5.7,  91: 5.3,  92: 4.9,  93: 4.6,  94: 4.3,
  95: 4.0,  96: 3.7,  97: 3.4,  98: 3.2,  99: 3.0,  100: 2.8
};

// IRS Publication 590-B Table III — Uniform Lifetime Table (effective 2022+)
export const UNIFORM_LIFETIME_TABLE = {
  72: 27.4, 73: 26.5, 74: 25.5, 75: 24.6, 76: 23.7, 77: 22.9, 78: 22.0,
  79: 21.1, 80: 20.2, 81: 19.4, 82: 18.5, 83: 17.7, 84: 16.8, 85: 16.0,
  86: 15.2, 87: 14.4, 88: 13.7, 89: 12.9, 90: 12.2, 91: 11.5, 92: 10.8,
  93: 10.1, 94: 9.5,  95: 8.9,  96: 8.4,  97: 7.8,  98: 7.3,  99: 6.8,
  100: 6.4, 101: 6.0, 102: 5.6, 103: 5.2, 104: 4.9, 105: 4.6
};

// All 50 US states + DC with representative ordinary-income tax rates for IRA withdrawals
// (plus backward-compatible tier keys NONE/LOW/MED/HIGH and CUSTOM).
export const STATE_TAX_LIST = [
  // No state income tax on ordinary IRA withdrawals (9 states)
  { code: 'AK', name: 'Alaska', rate: 0.0, group: 'no-tax' },
  { code: 'FL', name: 'Florida', rate: 0.0, group: 'no-tax' },
  { code: 'NH', name: 'New Hampshire', rate: 0.0, group: 'no-tax' },
  { code: 'NV', name: 'Nevada', rate: 0.0, group: 'no-tax' },
  { code: 'SD', name: 'South Dakota', rate: 0.0, group: 'no-tax' },
  { code: 'TN', name: 'Tennessee', rate: 0.0, group: 'no-tax' },
  { code: 'TX', name: 'Texas', rate: 0.0, group: 'no-tax' },
  { code: 'WA', name: 'Washington', rate: 0.0, group: 'no-tax' },
  { code: 'WY', name: 'Wyoming', rate: 0.0, group: 'no-tax' },

  // States with income tax (alphabetical)
  { code: 'AL', name: 'Alabama', rate: 0.05, group: 'state' },
  { code: 'AR', name: 'Arkansas', rate: 0.039, group: 'state' },
  { code: 'AZ', name: 'Arizona', rate: 0.025, group: 'state' },
  { code: 'CA', name: 'California', rate: 0.093, group: 'state' },
  { code: 'CO', name: 'Colorado', rate: 0.044, group: 'state' },
  { code: 'CT', name: 'Connecticut', rate: 0.055, group: 'state' },
  { code: 'DC', name: 'District of Columbia', rate: 0.085, group: 'state' },
  { code: 'DE', name: 'Delaware', rate: 0.066, group: 'state' },
  { code: 'GA', name: 'Georgia', rate: 0.0519, group: 'state' },
  { code: 'HI', name: 'Hawaii', rate: 0.0825, group: 'state' },
  { code: 'IA', name: 'Iowa', rate: 0.038, group: 'state' },
  { code: 'ID', name: 'Idaho', rate: 0.053, group: 'state' },
  { code: 'IL', name: 'Illinois', rate: 0.0495, group: 'state' },
  { code: 'IN', name: 'Indiana', rate: 0.0295, group: 'state' },
  { code: 'KS', name: 'Kansas', rate: 0.0558, group: 'state' },
  { code: 'KY', name: 'Kentucky', rate: 0.035, group: 'state' },
  { code: 'LA', name: 'Louisiana', rate: 0.03, group: 'state' },
  { code: 'MA', name: 'Massachusetts', rate: 0.05, group: 'state' },
  { code: 'MD', name: 'Maryland', rate: 0.0475, group: 'state' },
  { code: 'ME', name: 'Maine', rate: 0.0675, group: 'state' },
  { code: 'MI', name: 'Michigan', rate: 0.0425, group: 'state' },
  { code: 'MN', name: 'Minnesota', rate: 0.068, group: 'state' },
  { code: 'MO', name: 'Missouri', rate: 0.047, group: 'state' },
  { code: 'MS', name: 'Mississippi', rate: 0.04, group: 'state' },
  { code: 'MT', name: 'Montana', rate: 0.059, group: 'state' },
  { code: 'NC', name: 'North Carolina', rate: 0.0399, group: 'state' },
  { code: 'ND', name: 'North Dakota', rate: 0.0195, group: 'state' },
  { code: 'NE', name: 'Nebraska', rate: 0.0455, group: 'state' },
  { code: 'NJ', name: 'New Jersey', rate: 0.0637, group: 'state' },
  { code: 'NM', name: 'New Mexico', rate: 0.049, group: 'state' },
  { code: 'NY', name: 'New York', rate: 0.0685, group: 'state' },
  { code: 'OH', name: 'Ohio', rate: 0.0275, group: 'state' },
  { code: 'OK', name: 'Oklahoma', rate: 0.0475, group: 'state' },
  { code: 'OR', name: 'Oregon', rate: 0.0875, group: 'state' },
  { code: 'PA', name: 'Pennsylvania', rate: 0.0307, group: 'state' },
  { code: 'RI', name: 'Rhode Island', rate: 0.0475, group: 'state' },
  { code: 'SC', name: 'South Carolina', rate: 0.062, group: 'state' },
  { code: 'UT', name: 'Utah', rate: 0.045, group: 'state' },
  { code: 'VA', name: 'Virginia', rate: 0.0575, group: 'state' },
  { code: 'VT', name: 'Vermont', rate: 0.066, group: 'state' },
  { code: 'WI', name: 'Wisconsin', rate: 0.053, group: 'state' },
  { code: 'WV', name: 'West Virginia', rate: 0.0482, group: 'state' }
];

// Backward-compatible tier keys + full state lookup map
export const STATE_TAX_RATES = STATE_TAX_LIST.reduce(
  (map, s) => {
    map[s.code] = s.rate;
    return map;
  },
  {
    NONE: 0.0,
    LOW: 0.035,
    MED: 0.055,
    HIGH: 0.09
  }
);

export const STATE_TAX_LABELS = STATE_TAX_LIST.reduce(
  (map, s) => {
    map[s.code] = `${s.name} (${(s.rate * 100).toFixed(s.rate === 0 ? 0 : 2).replace(/\.?0+$/, '')}%)`;
    return map;
  },
  {
    NONE: 'No state tax (0%)',
    LOW: 'Low tier (3.5%)',
    MED: 'Average tier (5.5%)',
    HIGH: 'High tier (9.0%)',
    CUSTOM: 'Custom rate'
  }
);

/**
 * Safe finite number parser that NEVER treats 0 as falsy.
 */
export function parseFinite(raw, fallback) {
  if (raw === '' || raw === null || raw === undefined) return fallback;
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Resolve state tax rate as a decimal (e.g., 0.055 for 5.5%).
 * Uses nullish coalescing (`??`) so 0% states never fall back to a default.
 */
export function resolveStateRate(stateKey, customRatePct) {
  if (stateKey === 'CUSTOM') {
    const pct = parseFinite(customRatePct, 0);
    return Math.max(0, Math.min(20, pct)) / 100;
  }
  const rate = STATE_TAX_RATES[stateKey];
  return rate ?? 0.055;
}

/**
 * Convert gross or taxable income to federal taxable income base.
 */
export function toTaxableBase(income, filingStatus = 'married', incomeType = 'gross') {
  const cleanIncome = Math.max(0, parseFinite(income, 0));
  if (incomeType === 'taxable') return cleanIncome;
  const deduction = STANDARD_DEDUCTION_2026[filingStatus] ?? STANDARD_DEDUCTION_2026.married;
  return Math.max(0, cleanIncome - deduction);
}

/**
 * Exact IRS Pub 590-B Table I Single Life Expectancy divisor.
 */
export function getSingleLifeDivisor(age) {
  const rounded = Math.round(parseFinite(age, 45));
  if (rounded < 18) return 67.0 + (18 - rounded);
  if (rounded > 100) return Math.max(1.0, Number((2.8 - (rounded - 100) * 0.2).toFixed(1)));
  return SINGLE_LIFE_TABLE[rounded];
}

/**
 * Exact IRS Pub 590-B Table III Uniform Lifetime Table divisor.
 */
export function getUniformLifetimeDivisor(age) {
  const rounded = Math.round(parseFinite(age, 73));
  if (rounded < 72) return 27.4 + (72 - rounded);
  if (rounded > 105) return Math.max(2.0, Number((4.6 - (rounded - 105) * 0.25).toFixed(1)));
  return UNIFORM_LIFETIME_TABLE[rounded];
}

/**
 * Calculate 2026 federal ordinary income tax on taxable income.
 */
export function calculateFederalTax(taxableIncome, status = 'married') {
  const income = Math.max(0, taxableIncome);
  const brackets = TAX_BRACKETS_2026[status] ?? TAX_BRACKETS_2026.single;
  let tax = 0;
  let prevMax = 0;

  for (let i = 0; i < brackets.length; i++) {
    const b = brackets[i];
    if (income > prevMax) {
      const slice = Math.min(income - prevMax, b.max - prevMax);
      tax += slice * b.rate;
      prevMax = b.max;
    } else {
      break;
    }
  }
  return tax;
}

/**
 * Calculate incremental federal + state tax triggered by an IRA withdrawal.
 */
export function calculateIncrementalTax(taxableBase, withdrawal, status = 'married', stateRate = 0) {
  const w = Math.max(0, withdrawal);
  const base = Math.max(0, taxableBase);
  const fedWithout = calculateFederalTax(base, status);
  const fedWith = calculateFederalTax(base + w, status);
  const federal = Math.max(0, fedWith - fedWithout);
  const state = w * Math.max(0, stateRate);
  return {
    federal,
    state,
    total: federal + state
  };
}

/**
 * Return the top marginal federal bracket rate (integer percent, e.g. 22) for taxable income.
 */
export function getTopBracketRate(taxableIncome, status = 'married') {
  const income = Math.max(0, taxableIncome);
  const brackets = TAX_BRACKETS_2026[status] ?? TAX_BRACKETS_2026.single;
  for (let i = 0; i < brackets.length; i++) {
    if (income <= brackets[i].max) return Math.round(brackets[i].rate * 100);
  }
  return 37;
}

/**
 * Return official 2026 IRA annual contribution limit for a given age.
 */
export function getIraLimit2026(age) {
  return parseFinite(age, 35) >= 50 ? IRA_LIMITS_2026.total50Plus : IRA_LIMITS_2026.base;
}

// =========================================================================
// SIMULATION 1: INHERITED IRA 10-YEAR RULE OPTIMIZER
// =========================================================================

function buildScheduleFromPolicy(params, stateRate, policyFn) {
  const {
    balance,
    annualGrowthRate,
    baseIncome,
    incomeGrowthRate,
    filingStatus,
    incomeType,
    diedAfterRBD,
    beneficiaryAge
  } = params;

  const years = 10;
  const r = Math.max(0, annualGrowthRate) / 100;
  const gInc = Math.max(0, incomeGrowthRate) / 100;
  const initialDivisor = getSingleLifeDivisor(beneficiaryAge);

  const schedule = [];
  let priorEndBal = Math.max(0, balance);
  let totalTax = 0;
  let totalFederalTax = 0;
  let totalStateTax = 0;
  let totalWithdrawn = 0;
  let totalGrowth = 0;

  for (let y = 1; y <= years; y++) {
    const startingBalance = priorEndBal;
    const growth = startingBalance * r;
    const balanceBefore = startingBalance + growth;

    // Income grows annually; standard deduction applied in gross mode
    const curGrossOrTaxable = Math.max(0, baseIncome) * Math.pow(1 + gInc, y - 1);
    const curTaxableBase = toTaxableBase(curGrossOrTaxable, filingStatus, incomeType);

    // IRS Pub 590-B rule: RMD uses prior Dec 31 balance divided by Table I factor (minus y - 1)
    let minRMD = 0;
    if (diedAfterRBD && y < years && startingBalance > 0) {
      const divisor = Math.max(1, initialDivisor - (y - 1));
      minRMD = Math.min(balanceBefore, startingBalance / divisor);
    }

    let withdrawal;
    if (y === years) {
      withdrawal = balanceBefore; // Full liquidation required by Dec 31 of Year 10
    } else {
      const target = policyFn({
        y,
        years,
        startingBalance,
        balanceBefore,
        minRMD,
        curTaxableBase
      });
      withdrawal = Math.min(balanceBefore, Math.max(minRMD, target));
    }

    const taxes = calculateIncrementalTax(curTaxableBase, withdrawal, filingStatus, stateRate);
    const endingBalance = Math.max(0, balanceBefore - withdrawal);
    const taxableIncome = curTaxableBase + withdrawal;
    const effectiveRate = withdrawal > 0 ? (taxes.total / withdrawal) * 100 : 0;

    totalTax += taxes.total;
    totalFederalTax += taxes.federal;
    totalStateTax += taxes.state;
    totalWithdrawn += withdrawal;
    totalGrowth += growth;

    schedule.push({
      year: y,
      age: Math.round(beneficiaryAge) + y - 1,
      startingBalance,
      growth,
      balanceBefore,
      minRMD,
      withdrawal,
      federalTax: taxes.federal,
      stateTax: taxes.state,
      taxes: taxes.total,
      effectiveRate,
      taxableIncome,
      topBracket: getTopBracketRate(taxableIncome, filingStatus),
      endingBalance
    });

    priorEndBal = endingBalance;
  }

  return {
    schedule,
    totalTax,
    totalFederalTax,
    totalStateTax,
    totalWithdrawn,
    totalGrowth,
    netAfterTax: totalWithdrawn - totalTax,
    effectiveRate: totalWithdrawn > 0 ? (totalTax / totalWithdrawn) * 100 : 0,
    year10Tax: schedule[9].taxes,
    year10Withdrawal: schedule[9].withdrawal,
    year1Withdrawal: schedule[0].withdrawal,
    year1Tax: schedule[0].taxes,
    maxBracket: schedule.reduce((m, row) => Math.max(m, row.topBracket), 0)
  };
}

/**
 * Run all 3 inherited IRA 10-year distribution strategies.
 */
export function runInheritedSimulation(rawParams) {
  const params = {
    balance: Math.max(0, parseFinite(rawParams.balance, 250000)),
    annualGrowthRate: Math.max(0, parseFinite(rawParams.annualGrowthRate, 6.0)),
    baseIncome: Math.max(0, parseFinite(rawParams.baseIncome, 95000)),
    incomeGrowthRate: Math.max(0, parseFinite(rawParams.incomeGrowthRate, 2.5)),
    filingStatus: rawParams.filingStatus || 'married',
    incomeType: rawParams.incomeType === 'taxable' ? 'taxable' : 'gross',
    stateRateKey: rawParams.stateRateKey ?? 'MED',
    customStateRate: parseFinite(rawParams.customStateRate, 0),
    diedAfterRBD: Boolean(rawParams.diedAfterRBD),
    beneficiaryAge: Math.max(18, Math.min(100, Math.round(parseFinite(rawParams.beneficiaryAge, 45))))
  };

  const stateRate = resolveStateRate(params.stateRateKey, params.customStateRate);
  const stdDeduction = params.incomeType === 'gross'
    ? (STANDARD_DEDUCTION_2026[params.filingStatus] ?? STANDARD_DEDUCTION_2026.married)
    : 0;
  const year1TaxableBase = toTaxableBase(params.baseIncome, params.filingStatus, params.incomeType);

  // Scenario 1: Wait for Year 10 (minimum RMDs only in years 1–9)
  const scenario1 = buildScheduleFromPolicy(params, stateRate, ({ minRMD }) => minRMD);

  // Scenario 2: Equal Annual (pro-rata over remaining years)
  const scenario2 = buildScheduleFromPolicy(
    params,
    stateRate,
    ({ y, years, balanceBefore }) => balanceBefore / (years - y + 1)
  );

  // Scenario 3: Multi-Bracket Tax-Smoothing Optimizer
  // Binary-search for the target annual taxable-income cap where Year 10 taxable income
  // equalizes with years 1–9 (minimizing convex marginal bracket spikes across the full
  // 10-year window without prematurely dumping 100% in Year 1 just to stop compounding).
  const maxY10Taxable = scenario1.schedule[9].taxableIncome;
  const simulateCap = (cap) => buildScheduleFromPolicy(
    params,
    stateRate,
    ({ curTaxableBase }) => Math.max(0, cap - curTaxableBase)
  );

  let lo = 0;
  let hi = Math.max(maxY10Taxable, year1TaxableBase + params.balance);
  for (let i = 0; i < 45; i++) {
    const mid = (lo + hi) / 2;
    const trial = simulateCap(mid);
    if (trial.schedule[9].taxableIncome > mid) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  // Compare the equalized cap against Equal Annual by effective tax rate (apples-to-apples
  // rate efficiency, since Year-1 front-loading artificially lowers nominal tax by forfeiting growth).
  const candidates = [simulateCap(lo), simulateCap(hi), simulateCap((lo + hi) / 2), scenario2];
  let bestOpt = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    const c = candidates[i];
    if (
      c.effectiveRate < bestOpt.effectiveRate - 0.01 ||
      (Math.abs(c.effectiveRate - bestOpt.effectiveRate) <= 0.01 && c.totalTax < bestOpt.totalTax)
    ) {
      bestOpt = c;
    }
  }
  const scenario3 = bestOpt;

  // Determine actual overall winner among 1, 2, 3 (tie-break: 3 -> 2 -> 1)
  let bestKey = 3;
  let bestScenario = scenario3;
  if (scenario2.totalTax < bestScenario.totalTax - 0.5) {
    bestKey = 2;
    bestScenario = scenario2;
  }
  if (scenario1.totalTax < bestScenario.totalTax - 0.5) {
    bestKey = 1;
    bestScenario = scenario1;
  }

  const taxSavings = Math.max(0, scenario1.totalTax - bestScenario.totalTax);
  const netDiffVsWait = bestScenario.netAfterTax - scenario1.netAfterTax;
  const bestLabel = bestKey === 3
    ? 'Bracket smoothing'
    : bestKey === 2
      ? 'Equal annual plan'
      : 'Wait for Year 10';

  return {
    params: { ...params, stateRate, stdDeduction, year1TaxableBase },
    scenario1: { ...scenario1, key: 1, name: 'Wait for Year 10' },
    scenario2: { ...scenario2, key: 2, name: 'Equal annual plan' },
    scenario3: { ...scenario3, key: 3, name: 'Bracket smoothing' },
    bestKey,
    bestLabel,
    bestScenario,
    taxSavings,
    netDiffVsWait,
    stateRate,
    stdDeduction,
    year1TaxableBase,
    beneficiaryAge: params.beneficiaryAge
  };
}

// =========================================================================
// SIMULATION 2: ROTH VS. TRADITIONAL IRA GROWTH (2026 LIMITS)
// =========================================================================

export function runRothVsTradSimulation(rawParams) {
  const currentBalance = Math.max(0, parseFinite(rawParams.currentBalance, 25000));
  const currentAge = Math.max(18, Math.min(80, Math.round(parseFinite(rawParams.currentAge, 35))));
  const retirementAge = Math.max(currentAge + 1, Math.min(90, Math.round(parseFinite(rawParams.retirementAge, 65))));
  const limit2026 = getIraLimit2026(currentAge);
  const annualContribution = Math.max(0, parseFinite(rawParams.annualContribution, limit2026));
  const annualReturn = Math.max(0, parseFinite(rawParams.annualReturn, 7.0));
  const currentTaxRate = Math.max(0, Math.min(50, parseFinite(rawParams.currentTaxRate, 22)));
  const retirementTaxRate = Math.max(0, Math.min(50, parseFinite(rawParams.retirementTaxRate, 15)));
  const stateTaxRate = Math.max(0, Math.min(20, parseFinite(rawParams.stateTaxRate, 5)));

  const r = annualReturn / 100;
  const nowCombined = Math.min(0.65, (currentTaxRate + stateTaxRate) / 100);
  const retCombined = Math.min(0.65, (retirementTaxRate + stateTaxRate) / 100);
  const ltcgRate = 0.15;

  const years = retirementAge - currentAge;
  const schedule = [];
  let grossBal = currentBalance;
  let totalContributions = 0;
  let sideFundBasis = 0;
  let sideFundValue = 0;

  for (let y = 1; y <= years; y++) {
    const age = currentAge + y;
    const activeLimit = getIraLimit2026(currentAge + y - 1);
    const contrib = annualContribution;
    grossBal = (grossBal + contrib) * (1 + r);
    totalContributions += contrib;

    // Apples-to-apples side investment of the upfront Traditional IRA tax deduction
    const taxSavingsAdded = contrib * nowCombined;
    sideFundBasis += taxSavingsAdded;
    sideFundValue = (sideFundValue + taxSavingsAdded) * (1 + r);

    const sideGain = Math.max(0, sideFundValue - sideFundBasis);
    const sideAfterTax = sideFundValue - sideGain * ltcgRate;

    const rothAfterTax = grossBal; // 100% tax-free on qualified withdrawal
    const tradAfterTaxAccountOnly = grossBal * (1 - retCombined);
    const tradAfterTaxWithSideFund = tradAfterTaxAccountOnly + sideAfterTax;

    schedule.push({
      year: y,
      age,
      activeLimit,
      contribution: contrib,
      grossBalance: grossBal,
      rothAfterTax,
      tradAfterTaxAccountOnly,
      sideAfterTax,
      tradAfterTaxWithSideFund
    });
  }

  const final = schedule[schedule.length - 1];
  const advantage = final.rothAfterTax - final.tradAfterTaxWithSideFund;
  let winner = 'tie';
  if (advantage > 100) winner = 'roth';
  else if (advantage < -100) winner = 'traditional';

  return {
    params: {
      currentBalance,
      annualContribution,
      currentAge,
      retirementAge,
      annualReturn,
      currentTaxRate,
      retirementTaxRate,
      stateTaxRate,
      limit2026,
      exceedsLimit: annualContribution > limit2026
    },
    years,
    totalContributions,
    grossFinal: final.grossBalance,
    rothFinal: final.rothAfterTax,
    tradAccountOnlyFinal: final.tradAfterTaxAccountOnly,
    tradSideFundFinal: final.sideAfterTax,
    tradFinal: final.tradAfterTaxWithSideFund,
    nowCombinedPct: nowCombined * 100,
    retCombinedPct: retCombined * 100,
    winner,
    advantageAbs: Math.abs(advantage),
    schedule
  };
}

// =========================================================================
// SIMULATION 3: RMD CALCULATOR (AGE 73+, IRS PUB 590-B TABLE III)
// =========================================================================

export function runRmdSimulation(rawParams) {
  const priorBalance = Math.max(0, parseFinite(rawParams.priorBalance, 500000));
  const currentAge = Math.max(72, Math.min(105, Math.round(parseFinite(rawParams.currentAge, 73))));
  const annualReturn = Math.max(0, parseFinite(rawParams.annualReturn, 5.0));
  const taxRate = Math.max(0, Math.min(55, parseFinite(rawParams.taxRate, 22)));

  const r = annualReturn / 100;
  const t = taxRate / 100;
  const years = 10;

  const schedule = [];
  let prevEndBal = priorBalance;
  let totalRmd = 0;
  let totalTax = 0;

  for (let y = 1; y <= years; y++) {
    const age = currentAge + y - 1;
    const divisor = getUniformLifetimeDivisor(age);
    const startingBalance = prevEndBal;
    const rmd = startingBalance > 0 ? startingBalance / divisor : 0;
    const tax = rmd * t;
    const net = rmd - tax;
    const growth = startingBalance * r;
    const endingBalance = Math.max(0, startingBalance + growth - rmd);

    totalRmd += rmd;
    totalTax += tax;

    schedule.push({
      year: y,
      age,
      divisor,
      startingBalance,
      growth,
      rmd,
      pctOfBalance: startingBalance > 0 ? (rmd / startingBalance) * 100 : 0,
      tax,
      net,
      endingBalance
    });

    prevEndBal = endingBalance;
  }

  return {
    params: { priorBalance, currentAge, annualReturn, taxRate },
    year1: schedule[0],
    totalRmd,
    totalTax,
    totalNet: totalRmd - totalTax,
    schedule
  };
}
