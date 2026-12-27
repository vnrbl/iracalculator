/**
 * IRACALCULATOR — 2026 IRS Tax Tables & Financial Simulation Engine
 * Pure ES module with zero DOM dependencies (directly unit-testable in Node).
 *
 * Primary Authoritative Sources (verified December 2026):
 * - 2026 Federal Income Tax Brackets & Standard Deduction: IRS Rev. Proc. 2025-32
 * - 2026 IRA Contribution Limits (secondary Roth vs. Trad tab only): IRS Notice / IRC § 219
 *   ($7,500 base; $1,100 indexed catch-up age 50+; $8,600 total)
 * - Inherited IRA 10-Year Rule & Annual RMDs: IRC § 401(a)(9)(H), SECURE Act (2019),
 *   SECURE 2.0 Act (2022), 26 CFR §§ 1.401(a)(9)-4 & -5 (IRS Final Regs T.D. 10001, July 2024)
 * - Transitional Excise Penalty Relief (2021–2024): IRS Notices 2022-53, 2023-54, 2024-35
 * - Life Expectancy Tables: IRS Publication 590-B, Appendix B, Table I (ages 0–120)
 *   and Table III (ages 72–120), effective for distribution calendar years 2022+
 * - State Exemptions: IL (35 ILCS 5/203(a)(2)(F), IDOR Pub 120), PA (61 Pa. Code § 101.6,
 *   PA-40 1099-R Code 4 death payouts), MS (Miss. Code Ann. § 27-7-15(4)(i))
 */

export const TAX_YEAR = 2026;
export const RULE_MATRIX_AS_OF = '2026-12-27';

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

// Complete verbatim IRS Publication 590-B, Appendix B, Table I — Single Life Expectancy (Ages 0–120, effective 2022+)
export const SINGLE_LIFE_TABLE = {
  0: 84.6,  1: 83.7,  2: 82.8,  3: 81.8,  4: 80.8,  5: 79.8,  6: 78.8,  7: 77.9,  8: 76.9,  9: 75.9,
  10: 74.9, 11: 73.9, 12: 72.9, 13: 71.9, 14: 70.9, 15: 69.9, 16: 69.0, 17: 68.0, 18: 67.0, 19: 66.0,
  20: 65.0, 21: 64.1, 22: 63.1, 23: 62.1, 24: 61.1, 25: 60.2, 26: 59.2, 27: 58.2, 28: 57.3, 29: 56.3,
  30: 55.3, 31: 54.4, 32: 53.4, 33: 52.5, 34: 51.5, 35: 50.5, 36: 49.6, 37: 48.6, 38: 47.7, 39: 46.7,
  40: 45.7, 41: 44.8, 42: 43.8, 43: 42.9, 44: 41.9, 45: 41.0, 46: 40.0, 47: 39.0, 48: 38.1, 49: 37.1,
  50: 36.2, 51: 35.3, 52: 34.3, 53: 33.4, 54: 32.5, 55: 31.6, 56: 30.6, 57: 29.8, 58: 28.9, 59: 28.0,
  60: 27.1, 61: 26.2, 62: 25.4, 63: 24.5, 64: 23.7, 65: 22.9, 66: 22.0, 67: 21.2, 68: 20.4, 69: 19.6,
  70: 18.8, 71: 18.0, 72: 17.2, 73: 16.4, 74: 15.6, 75: 14.8, 76: 14.1, 77: 13.3, 78: 12.6, 79: 11.9,
  80: 11.2, 81: 10.5, 82: 9.9,  83: 9.3,  84: 8.7,  85: 8.1,  86: 7.6,  87: 7.1,  88: 6.6,  89: 6.1,
  90: 5.7,  91: 5.3,  92: 4.9,  93: 4.6,  94: 4.3,  95: 4.0,  96: 3.7,  97: 3.4,  98: 3.2,  99: 3.0,
  100: 2.8, 101: 2.6, 102: 2.5, 103: 2.3, 104: 2.2, 105: 2.1, 106: 2.1, 107: 2.1, 108: 2.0, 109: 2.0,
  110: 2.0, 111: 2.0, 112: 2.0, 113: 1.9, 114: 1.9, 115: 1.8, 116: 1.8, 117: 1.6, 118: 1.4, 119: 1.1,
  120: 1.0
};

// Complete verbatim IRS Publication 590-B, Appendix B, Table III — Uniform Lifetime Table (Ages 72–120, effective 2022+)
export const UNIFORM_LIFETIME_TABLE = {
  72: 27.4, 73: 26.5, 74: 25.5, 75: 24.6, 76: 23.7, 77: 22.9, 78: 22.0, 79: 21.1, 80: 20.2, 81: 19.4,
  82: 18.5, 83: 17.7, 84: 16.8, 85: 16.0, 86: 15.2, 87: 14.4, 88: 13.7, 89: 12.9, 90: 12.2, 91: 11.5,
  92: 10.8, 93: 10.1, 94: 9.5,  95: 8.9,  96: 8.4,  97: 7.8,  98: 7.3,  99: 6.8,  100: 6.4, 101: 6.0,
  102: 5.6, 103: 5.2, 104: 4.9, 105: 4.6, 106: 4.3, 107: 4.1, 108: 3.9, 109: 3.7, 110: 3.5, 111: 3.4,
  112: 3.3, 113: 3.1, 114: 3.0, 115: 2.9, 116: 2.8, 117: 2.7, 118: 2.5, 119: 2.3, 120: 2.0
};

// Dated Statutory Rule Matrix — distinguishes supported vs. unsupported inherited IRA scenarios
export const INHERITED_IRA_RULE_MATRIX = [
  {
    id: 'nedb-trad-pre-rbd',
    accountType: 'traditional_inherited',
    ownerDeathWindow: '2020-01-01 to 2026-12-31',
    rbdStatus: 'before',
    beneficiaryClass: 'non_eligible_designated_beneficiary',
    annualRmdsRequired: false,
    depletionDeadlineRule: 'December 31 of the 10th calendar year following year of owner death',
    divisorMethod: 'None in years 1–9; 100% balance in Year 10',
    supported: true,
    authority: 'IRC § 401(a)(9)(H); 26 CFR § 1.401(a)(9)-5 (T.D. 10001)'
  },
  {
    id: 'nedb-trad-post-rbd',
    accountType: 'traditional_inherited',
    ownerDeathWindow: '2020-01-01 to 2026-12-31',
    rbdStatus: 'after',
    beneficiaryClass: 'non_eligible_designated_beneficiary',
    annualRmdsRequired: true,
    depletionDeadlineRule: 'December 31 of the 10th calendar year following year of owner death',
    divisorMethod: 'IRS Pub 590-B Table I (beneficiary age in year after death, minus 1 each subsequent year; excludes decedent ghost-life comparison)',
    supported: true,
    authority: 'IRC § 401(a)(9)(H); T.D. 10001 (July 2024); IRS Notices 2022-53, 2023-54, 2024-35 (2021–2024 relief)'
  },
  {
    id: 'nedb-roth-inherited',
    accountType: 'roth_inherited',
    ownerDeathWindow: '2020-01-01 to 2026-12-31',
    rbdStatus: 'any',
    beneficiaryClass: 'non_eligible_designated_beneficiary',
    annualRmdsRequired: false,
    depletionDeadlineRule: 'December 31 of the 10th calendar year following year of owner death',
    divisorMethod: 'Tax-free qualified distributions; no annual RMDs (owner deemed died before RBD)',
    supported: false,
    authority: 'IRC § 408A(c)(4); T.D. 10001 — not modeled by ordinary-income tax optimizer'
  },
  {
    id: 'pre-secure-act',
    accountType: 'traditional_inherited',
    ownerDeathWindow: '2019-12-31 or earlier',
    rbdStatus: 'any',
    beneficiaryClass: 'designated_beneficiary',
    annualRmdsRequired: true,
    depletionDeadlineRule: 'Lifetime stretch (no 10-year rule)',
    divisorMethod: 'Single Life Expectancy Table I lifetime stretch',
    supported: false,
    authority: 'Pre-SECURE Act IRC § 401(a)(9)(B)(iii) — unsupported'
  },
  {
    id: 'surviving-spouse',
    accountType: 'traditional_inherited',
    ownerDeathWindow: 'Any',
    rbdStatus: 'any',
    beneficiaryClass: 'surviving_spouse',
    annualRmdsRequired: false,
    depletionDeadlineRule: 'Spousal rollover, delay until owner RBD, or Table I/III recalculation',
    divisorMethod: 'Spousal election rules (outside 10-year NEDB model)',
    supported: false,
    authority: 'IRC § 401(a)(9)(B)(iv); SECURE 2.0 § 327 — unsupported'
  },
  {
    id: 'eligible-designated-beneficiary',
    accountType: 'traditional_inherited',
    ownerDeathWindow: '2020-01-01 to 2026-12-31',
    rbdStatus: 'any',
    beneficiaryClass: 'eligible_designated_beneficiary',
    annualRmdsRequired: true,
    depletionDeadlineRule: 'Lifetime stretch (minor children enter 10-year clock at age 21)',
    divisorMethod: 'EDB Table I stretch (disabled, chronically ill, <=10 yrs younger/older, minor child)',
    supported: false,
    authority: 'IRC § 401(a)(9)(E)(ii); T.D. 10001 — unsupported'
  },
  {
    id: 'non-designated-beneficiary',
    accountType: 'traditional_inherited',
    ownerDeathWindow: '2020-01-01 to 2026-12-31',
    rbdStatus: 'any',
    beneficiaryClass: 'non_designated_beneficiary',
    annualRmdsRequired: false,
    depletionDeadlineRule: '5-year rule (pre-RBD) or decedent ghost-life expectancy (post-RBD)',
    divisorMethod: 'Estate, charity, or non-qualifying trust rules',
    supported: false,
    authority: '26 CFR § 1.401(a)(9)-3 & -5 — unsupported'
  }
];

// All 50 US states + DC with representative ordinary-income tax rates for inherited IRA distributions.
// `no-tax`: 9 states with no individual income tax on ordinary IRA withdrawals.
// `ira-exempt`: states with income tax whose statutes exempt qualifying inherited/death IRA distributions
//               (IL: 35 ILCS 5/203(a)(2)(F), PA: 61 Pa. Code § 101.6, MS: Miss. Code Ann. § 27-7-15(4)(i)).
// `state`: states taxing inherited Traditional IRA withdrawals as ordinary income (representative flat rate).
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

  // States with general income tax that exempt qualifying IRA / death-benefit distributions (3 states)
  { code: 'IL', name: 'Illinois', rate: 0.0, group: 'ira-exempt', note: 'IRA distributions exempt (Pub 120)' },
  { code: 'MS', name: 'Mississippi', rate: 0.0, group: 'ira-exempt', note: 'Qualified IRA payouts exempt' },
  { code: 'PA', name: 'Pennsylvania', rate: 0.0, group: 'ira-exempt', note: 'Death payouts exempt* (PIT)' },

  // States taxing inherited Traditional IRA distributions as ordinary income (alphabetical)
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
    const pct = s.rate === 0 ? '0' : (s.rate * 100).toFixed(2).replace(/\.?0+$/, '');
    map[s.code] = s.note ? `${s.name} (${pct}% — ${s.note})` : `${s.name} (${pct}%)`;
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
 * Round to nearest cent using epsilon protection for binary floating-point edge values.
 */
export function roundCents(val) {
  const r = Math.round((Number(val) + Number.EPSILON) * 100) / 100;
  return r === 0 ? 0 : r;
}

/**
 * Safe finite number parser that NEVER treats 0 as falsy.
 */
export function parseFinite(raw, fallback) {
  if (raw === '' || raw === null || raw === undefined) return fallback;
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Validate owner death year (integer 2020–2026) or ISO calendar date (YYYY-MM-DD).
 * Rejects impossible calendar dates (e.g., 2025-02-30), pre-SECURE Act deaths (<=2019),
 * and future death dates (>2026).
 */
export function validateOwnerDeathYear(input) {
  if (input === null || input === undefined || input === '') {
    return { valid: false, supported: false, code: 'invalid_date', year: null, message: 'Enter an owner death year between 2020 and 2026.' };
  }

  let year;
  if (typeof input === 'number') {
    if (!Number.isInteger(input)) {
      return { valid: false, supported: false, code: 'invalid_date', year: null, message: 'Enter a valid whole year (e.g., 2025).' };
    }
    year = input;
  } else {
    const str = String(input).trim();
    if (/^\d{4}$/.test(str)) {
      year = Number(str);
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      const [y, m, d] = str.split('-').map(Number);
      const dt = new Date(Date.UTC(y, m - 1, d));
      if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
        return { valid: false, supported: false, code: 'invalid_date', year: null, message: `"${str}" is not a real calendar date.` };
      }
      year = y;
    } else {
      return { valid: false, supported: false, code: 'invalid_date', year: null, message: 'Enter a valid 4-digit death year (2020–2026) or YYYY-MM-DD date.' };
    }
  }

  if (year < 2020) {
    return {
      valid: false,
      supported: false,
      code: 'unsupported_pre_secure_act',
      year,
      message: `Deaths in ${year} fall under pre-SECURE Act lifetime-stretch rules (not the 10-year rule).`
    };
  }
  if (year > TAX_YEAR) {
    return {
      valid: false,
      supported: false,
      code: 'future_death_date',
      year,
      message: `Death year ${year} is after tax year ${TAX_YEAR}. Enter a year from 2020 to ${TAX_YEAR}.`
    };
  }
  return {
    valid: true,
    supported: true,
    code: 'ok',
    year,
    firstDistributionYear: year + 1,
    finalDeadlineYear: year + 10,
    finalDeadlineDate: `${year + 10}-12-31`,
    message: ''
  };
}

/**
 * Explicitly classify whether an inherited IRA scenario is supported by the 10-year engine.
 */
export function classifyInheritedScenario({
  accountType = 'traditional_inherited',
  beneficiaryClass = 'non_eligible_designated_beneficiary',
  ownerDeathYear = 2025,
  diedAfterRBD = true
} = {}) {
  const dateCheck = validateOwnerDeathYear(ownerDeathYear);
  if (!dateCheck.valid) {
    return {
      supported: false,
      ruleId: dateCheck.code === 'unsupported_pre_secure_act' ? 'pre-secure-act' : null,
      code: dateCheck.code,
      reason: dateCheck.message,
      deadline: null
    };
  }
  if (accountType === 'roth_inherited') {
    return {
      supported: false,
      ruleId: 'nedb-roth-inherited',
      code: 'unsupported_account_type',
      reason: 'Inherited Roth IRAs have no annual RMDs and qualified withdrawals are tax-free; this ordinary-income optimizer models Traditional inherited IRAs only.',
      deadline: dateCheck.finalDeadlineDate
    };
  }
  if (accountType !== 'traditional_inherited') {
    return {
      supported: false,
      ruleId: null,
      code: 'unsupported_account_type',
      reason: `Unsupported account type "${accountType}".`,
      deadline: null
    };
  }
  if (beneficiaryClass !== 'non_eligible_designated_beneficiary') {
    const map = {
      surviving_spouse: 'surviving-spouse',
      eligible_designated_beneficiary: 'eligible-designated-beneficiary',
      non_designated_beneficiary: 'non-designated-beneficiary'
    };
    return {
      supported: false,
      ruleId: map[beneficiaryClass] || null,
      code: 'unsupported_beneficiary_class',
      reason: `Beneficiary class "${beneficiaryClass}" is outside the SECURE Act 10-year NEDB model.`,
      deadline: null
    };
  }
  return {
    supported: true,
    ruleId: diedAfterRBD ? 'nedb-trad-post-rbd' : 'nedb-trad-pre-rbd',
    code: 'ok',
    reason: '',
    annualRmdsRequired: Boolean(diedAfterRBD),
    firstDistributionYear: dateCheck.firstDistributionYear,
    deadline: dateCheck.finalDeadlineDate
  };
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
 * Exact IRS Pub 590-B Table I Single Life Expectancy divisor (verbatim ages 0–120).
 */
export function getSingleLifeDivisor(age) {
  const rounded = Math.round(parseFinite(age, 45));
  if (rounded <= 0) return SINGLE_LIFE_TABLE[0];
  if (rounded >= 120) return SINGLE_LIFE_TABLE[120];
  return SINGLE_LIFE_TABLE[rounded];
}

/**
 * Exact IRS Pub 590-B Table III Uniform Lifetime Table divisor (verbatim ages 72–120).
 */
export function getUniformLifetimeDivisor(age) {
  const rounded = Math.round(parseFinite(age, 73));
  if (rounded < 72) return 27.4 + (72 - rounded);
  if (rounded >= 120) return UNIFORM_LIFETIME_TABLE[120];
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
    beneficiaryAge,
    ownerDeathYear
  } = params;

  const years = 10;
  const r = Math.max(-0.30, Math.min(0.30, annualGrowthRate / 100));
  const gInc = Math.max(0, incomeGrowthRate) / 100;
  const initialDivisor = getSingleLifeDivisor(beneficiaryAge);
  const firstDistributionYear = ownerDeathYear + 1;

  const schedule = [];
  let priorEndBal = Math.max(0, balance);
  let totalTax = 0;
  let totalFederalTax = 0;
  let totalStateTax = 0;
  let totalWithdrawn = 0;
  let totalGrowth = 0;

  for (let y = 1; y <= years; y++) {
    const calendarYear = firstDistributionYear + y - 1;
    const penaltyReliefYear = Boolean(diedAfterRBD && y < years && calendarYear >= 2021 && calendarYear <= 2024);
    const startingBalance = priorEndBal;
    const growth = startingBalance * r;
    const balanceBefore = Math.max(0, startingBalance + growth);

    // Income grows annually; standard deduction applied in gross mode
    const curGrossOrTaxable = Math.max(0, baseIncome) * Math.pow(1 + gInc, y - 1);
    const curTaxableBase = toTaxableBase(curGrossOrTaxable, filingStatus, incomeType);

    // IRS Pub 590-B rule: RMD uses prior Dec 31 balance divided by Table I factor (minus y - 1)
    let minRMD = 0;
    let rmdDivisor = null;
    if (diedAfterRBD && y < years && startingBalance > 0) {
      rmdDivisor = Math.max(1.0, roundCents(initialDivisor - (y - 1)));
      minRMD = Math.min(balanceBefore, startingBalance / rmdDivisor);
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
    const endingBalance = y === years ? 0 : Math.max(0, balanceBefore - withdrawal);
    const taxableIncome = curTaxableBase + withdrawal;
    const effectiveRate = withdrawal > 0 ? (taxes.total / withdrawal) * 100 : 0;

    totalTax += taxes.total;
    totalFederalTax += taxes.federal;
    totalStateTax += taxes.state;
    totalWithdrawn += withdrawal;
    totalGrowth += growth;

    schedule.push({
      year: y,
      calendarYear,
      age: Math.round(beneficiaryAge) + y - 1,
      rmdDivisor,
      penaltyReliefYear,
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
export function runInheritedSimulation(rawParams = {}) {
  const deathCheck = validateOwnerDeathYear(rawParams.ownerDeathYear ?? 2025);
  const effectiveDeathYear = deathCheck.valid
    ? deathCheck.year
    : (Number.isInteger(deathCheck.year) ? deathCheck.year : 2025);

  const params = {
    balance: Math.max(0, parseFinite(rawParams.balance, 250000)),
    annualGrowthRate: Math.max(-30, Math.min(30, parseFinite(rawParams.annualGrowthRate, 6.0))),
    baseIncome: Math.max(0, parseFinite(rawParams.baseIncome, 95000)),
    incomeGrowthRate: Math.max(0, parseFinite(rawParams.incomeGrowthRate, 2.5)),
    filingStatus: rawParams.filingStatus || 'married',
    incomeType: rawParams.incomeType === 'taxable' ? 'taxable' : 'gross',
    stateRateKey: rawParams.stateRateKey ?? 'MED',
    customStateRate: parseFinite(rawParams.customStateRate, 0),
    diedAfterRBD: rawParams.diedAfterRBD === undefined ? true : Boolean(rawParams.diedAfterRBD),
    beneficiaryAge: Math.max(0, Math.min(120, Math.round(parseFinite(rawParams.beneficiaryAge, 45)))),
    ownerDeathYear: effectiveDeathYear
  };

  const stateRate = resolveStateRate(params.stateRateKey, params.customStateRate);
  const stdDeduction = params.incomeType === 'gross'
    ? (STANDARD_DEDUCTION_2026[params.filingStatus] ?? STANDARD_DEDUCTION_2026.married)
    : 0;
  const year1TaxableBase = toTaxableBase(params.baseIncome, params.filingStatus, params.incomeType);
  const firstDistributionYear = params.ownerDeathYear + 1;
  const finalDeadlineYear = params.ownerDeathYear + 10;
  const finalDeadlineDate = `${finalDeadlineYear}-12-31`;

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
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    const trial = simulateCap(mid);
    if (trial.schedule[9].taxableIncome > mid) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  // Evaluate equalized cap candidates + Equal Annual using effective tax rate
  // (rate efficiency avoids artificially favoring Year-1 front-loading).
  const candidates = [simulateCap(lo), simulateCap(hi), simulateCap((lo + hi) / 2), scenario2];
  let bestOpt = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    const c = candidates[i];
    const betterRate = c.effectiveRate < bestOpt.effectiveRate - 0.01;
    const tieRate = Math.abs(c.effectiveRate - bestOpt.effectiveRate) <= 0.01;
    const betterTie = params.annualGrowthRate < 0
      ? c.netAfterTax > bestOpt.netAfterTax + 0.5
      : c.totalTax < bestOpt.totalTax - 0.5;
    if (betterRate || (tieRate && betterTie)) {
      bestOpt = c;
    }
  }
  const scenario3 = bestOpt;

  // Determine overall best scenario using the SAME effective-rate criterion
  // (tie-break: 3 -> 2 -> 1 so Wait-for-Year-10 is never falsely crowned on negative returns).
  const pickBetter = (current, candidate) => {
    const betterRate = candidate.effectiveRate < current.effectiveRate - 0.01;
    const tieRate = Math.abs(candidate.effectiveRate - current.effectiveRate) <= 0.01;
    const betterTie = params.annualGrowthRate < 0
      ? candidate.netAfterTax > current.netAfterTax + 0.5
      : candidate.totalTax < current.totalTax - 0.5;
    return betterRate || (tieRate && betterTie);
  };

  let bestKey = 3;
  let bestScenario = scenario3;
  if (pickBetter(bestScenario, scenario2)) {
    bestKey = 2;
    bestScenario = scenario2;
  }
  if (pickBetter(bestScenario, scenario1)) {
    bestKey = 1;
    bestScenario = scenario1;
  }

  // Positive = lower nominal tax than waiting; negative = higher nominal tax (e.g., negative return preserved more principal)
  const rawTaxDiff = scenario1.totalTax - bestScenario.totalTax;
  const taxSavings = Math.max(0, rawTaxDiff);
  const netDiffVsWait = bestScenario.netAfterTax - scenario1.netAfterTax;
  const bestLabel = bestKey === 3
    ? 'Bracket smoothing'
    : bestKey === 2
      ? 'Equal annual plan'
      : 'Wait for Year 10';

  return {
    params: { ...params, stateRate, stdDeduction, year1TaxableBase },
    deathDateValidation: deathCheck,
    firstDistributionYear,
    finalDeadlineYear,
    finalDeadlineDate,
    scenario1: { ...scenario1, key: 1, name: 'Wait for Year 10' },
    scenario2: { ...scenario2, key: 2, name: 'Equal annual plan' },
    scenario3: { ...scenario3, key: 3, name: 'Bracket smoothing' },
    bestKey,
    bestLabel,
    bestScenario,
    rawTaxDiff,
    taxSavings,
    netDiffVsWait,
    stateRate,
    stdDeduction,
    year1TaxableBase,
    beneficiaryAge: params.beneficiaryAge
  };
}

// =========================================================================
// SIMULATION 2: ROTH VS. TRADITIONAL IRA GROWTH (SECONDARY TAB, 2026 LIMITS)
// =========================================================================

export function runRothVsTradSimulation(rawParams = {}) {
  const currentBalance = Math.max(0, parseFinite(rawParams.currentBalance, 25000));
  const currentAge = Math.max(18, Math.min(80, Math.round(parseFinite(rawParams.currentAge, 35))));
  const retirementAge = Math.max(currentAge + 1, Math.min(90, Math.round(parseFinite(rawParams.retirementAge, 65))));
  const limit2026 = getIraLimit2026(currentAge);
  const annualContribution = Math.max(0, parseFinite(rawParams.annualContribution, limit2026));
  const annualReturn = Math.max(-30, Math.min(30, parseFinite(rawParams.annualReturn, 7.0)));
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
    grossBal = Math.max(0, (grossBal + contrib) * (1 + r));
    totalContributions += contrib;

    const taxSavingsAdded = contrib * nowCombined;
    sideFundBasis += taxSavingsAdded;
    sideFundValue = Math.max(0, (sideFundValue + taxSavingsAdded) * (1 + r));

    const sideGain = Math.max(0, sideFundValue - sideFundBasis);
    const sideAfterTax = sideFundValue - sideGain * ltcgRate;

    const rothAfterTax = grossBal;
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

export function runRmdSimulation(rawParams = {}) {
  const priorBalance = Math.max(0, parseFinite(rawParams.priorBalance, 500000));
  const currentAge = Math.max(72, Math.min(120, Math.round(parseFinite(rawParams.currentAge, 73))));
  const annualReturn = Math.max(-30, Math.min(30, parseFinite(rawParams.annualReturn, 5.0)));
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
    const growth = startingBalance * r;
    const balanceBefore = Math.max(0, startingBalance + growth);
    const rmd = startingBalance > 0 ? Math.min(balanceBefore, startingBalance / divisor) : 0;
    const tax = rmd * t;
    const net = rmd - tax;
    const endingBalance = Math.max(0, balanceBefore - rmd);

    totalRmd += rmd;
    totalTax += tax;

    schedule.push({
      year: y,
      age,
      divisor,
      startingBalance,
      growth,
      balanceBefore,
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

// =========================================================================
// COMPARISON, VALIDATION, PROVENANCE & LOCAL CSV EXPORT HELPERS
// =========================================================================

export const DEFAULT_INHERITED_PARAMS = {
  accountType: 'traditional_inherited',
  beneficiaryClass: 'non_eligible_designated_beneficiary',
  balance: 250000,
  baseIncome: 95000,
  incomeType: 'gross',
  filingStatus: 'married',
  diedAfterRBD: true,
  ownerDeathYear: 2025,
  annualGrowthRate: 6.0,
  stateRateKey: 'MED',
  customStateRate: 5.0,
  beneficiaryAge: 45,
  incomeGrowthRate: 2.5
};

export const ALTERNATIVE_DEFINITIONS = {
  1: {
    key: 1,
    id: 'wait-year-10',
    name: 'Defer to Year 10 (annual minimums only)',
    shortName: 'Defer to Year 10',
    ruleSummary: 'Withdraws only the mandatory IRS Pub 590-B Table I annual RMD in Years 1–9 ($0 if owner died before RBD), then liquidates 100% of the remaining balance by December 31 of Year 10.'
  },
  2: {
    key: 2,
    id: 'equal-annual',
    name: 'Equal annual installments (1/N)',
    shortName: 'Equal annual (1/N)',
    ruleSummary: 'Withdraws 1/(11 − y) of the pre-withdrawal balance each year (floored at any mandatory Table I RMD), depleting the account to $0 by December 31 of Year 10.'
  }
};

const OPTIMIZED_META = {
  key: 3,
  id: 'bracket-smoothing',
  name: 'Bracket smoothing',
  shortName: 'Bracket smoothing',
  ruleSummary: 'Solves for a level annual federal taxable-income ceiling across Years 1–10 while meeting every mandatory Table I RMD floor and depleting the account to $0 by December 31 of Year 10.'
};

/**
 * Strictly validate inherited-IRA assumptions and supported beneficiary scope
 * without silently coercing invalid values into defaults.
 */
export function validateInheritedAssumptions(rawParams = {}) {
  const scope = classifyInheritedScenario({
    accountType: rawParams.accountType ?? DEFAULT_INHERITED_PARAMS.accountType,
    beneficiaryClass: rawParams.beneficiaryClass ?? DEFAULT_INHERITED_PARAMS.beneficiaryClass,
    ownerDeathYear: rawParams.ownerDeathYear ?? DEFAULT_INHERITED_PARAMS.ownerDeathYear,
    diedAfterRBD: rawParams.diedAfterRBD ?? DEFAULT_INHERITED_PARAMS.diedAfterRBD
  });

  const errors = [];
  const parseStrict = (v) => {
    if (v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) return NaN;
    return typeof v === 'number' ? v : Number(String(v).trim());
  };

  if (rawParams.balance !== undefined) {
    const bal = parseStrict(rawParams.balance);
    if (!Number.isFinite(bal) || bal < 0 || bal > 50000000) {
      errors.push({ field: 'balance', code: 'invalid_balance', message: 'Starting balance must be between $0 and $50,000,000.' });
    }
  }
  if (rawParams.baseIncome !== undefined) {
    const inc = parseStrict(rawParams.baseIncome);
    if (!Number.isFinite(inc) || inc < 0 || inc > 10000000) {
      errors.push({ field: 'baseIncome', code: 'invalid_income', message: 'Annual non-IRA income must be between $0 and $10,000,000.' });
    }
  }
  if (rawParams.annualGrowthRate !== undefined) {
    const g = parseStrict(rawParams.annualGrowthRate);
    if (!Number.isFinite(g) || g < -30 || g > 20) {
      errors.push({ field: 'annualGrowthRate', code: 'invalid_growth', message: 'Expected annual return must be between -30% and 20%.' });
    }
  }
  if (rawParams.incomeGrowthRate !== undefined) {
    const ig = parseStrict(rawParams.incomeGrowthRate);
    if (!Number.isFinite(ig) || ig < 0 || ig > 15) {
      errors.push({ field: 'incomeGrowthRate', code: 'invalid_income_growth', message: 'Annual income growth must be between 0% and 15%.' });
    }
  }
  if (rawParams.beneficiaryAge !== undefined) {
    const age = parseStrict(rawParams.beneficiaryAge);
    if (!Number.isFinite(age) || !Number.isInteger(age) || age < 0 || age > 120) {
      errors.push({ field: 'beneficiaryAge', code: 'invalid_age', message: 'Beneficiary age in Year 1 must be a whole number between 0 and 120.' });
    }
  }
  if (rawParams.filingStatus !== undefined && !['single', 'married', 'hoh'].includes(rawParams.filingStatus)) {
    errors.push({ field: 'filingStatus', code: 'invalid_filing_status', message: 'Filing status must be Single, Married filing jointly, or Head of household.' });
  }
  if (rawParams.incomeType !== undefined && !['gross', 'taxable'].includes(rawParams.incomeType)) {
    errors.push({ field: 'incomeType', code: 'invalid_income_type', message: 'Income basis must be gross or taxable.' });
  }
  if (rawParams.stateRateKey !== undefined) {
    const key = rawParams.stateRateKey;
    const validKey = key === 'CUSTOM' || Object.prototype.hasOwnProperty.call(STATE_TAX_RATES, key);
    if (!validKey) {
      errors.push({ field: 'stateRateKey', code: 'invalid_state', message: `Unsupported state selection "${key}".` });
    } else if (key === 'CUSTOM') {
      const cs = parseStrict(rawParams.customStateRate);
      if (!Number.isFinite(cs) || cs < 0 || cs > 20) {
        errors.push({ field: 'customStateRate', code: 'invalid_custom_state', message: 'Custom state tax rate must be between 0% and 20%.' });
      }
    }
  }
  if (rawParams.ownerDeathYear !== undefined) {
    const dy = validateOwnerDeathYear(rawParams.ownerDeathYear);
    if (!dy.valid) {
      errors.push({ field: 'ownerDeathYear', code: dy.code, message: dy.message });
    }
  }

  return {
    valid: scope.supported && errors.length === 0,
    supported: scope.supported,
    scope,
    errors
  };
}

function fmtUsdPlain(val) {
  const n = Math.round(Number(val));
  return `${n < 0 ? '-$' : '$'}${Math.abs(n).toLocaleString('en-US')}`;
}

function fmtPctPlain(val, digits = 1) {
  return `${Number(val).toFixed(digits)}%`;
}

/**
 * Describe which inherited-IRA assumptions differ from calculator defaults.
 */
export function describeModifiedInputs(rawParams = {}, defaults = DEFAULT_INHERITED_PARAMS) {
  const changes = [];
  const p = { ...defaults, ...rawParams };

  const numChanged = (a, b) => Math.abs(parseFinite(a, b) - b) > 1e-9;

  if (numChanged(p.balance, defaults.balance)) {
    changes.push({
      field: 'balance',
      label: 'Starting balance',
      currentDisplay: fmtUsdPlain(parseFinite(p.balance, defaults.balance)),
      defaultDisplay: fmtUsdPlain(defaults.balance)
    });
  }
  if (numChanged(p.baseIncome, defaults.baseIncome)) {
    changes.push({
      field: 'baseIncome',
      label: 'Annual non-IRA income',
      currentDisplay: fmtUsdPlain(parseFinite(p.baseIncome, defaults.baseIncome)),
      defaultDisplay: fmtUsdPlain(defaults.baseIncome)
    });
  }
  if (p.incomeType !== defaults.incomeType) {
    changes.push({
      field: 'incomeType',
      label: 'Income basis',
      currentDisplay: p.incomeType === 'taxable' ? 'Taxable income' : 'Gross income',
      defaultDisplay: defaults.incomeType === 'taxable' ? 'Taxable income' : 'Gross income'
    });
  }
  if (p.filingStatus !== defaults.filingStatus) {
    changes.push({
      field: 'filingStatus',
      label: 'Filing status',
      currentDisplay: FILING_STATUS_LABELS[p.filingStatus] || p.filingStatus,
      defaultDisplay: FILING_STATUS_LABELS[defaults.filingStatus] || defaults.filingStatus
    });
  }
  if (Boolean(p.diedAfterRBD) !== Boolean(defaults.diedAfterRBD)) {
    changes.push({
      field: 'diedAfterRBD',
      label: 'Owner RBD status',
      currentDisplay: p.diedAfterRBD ? 'On/after RBD (annual RMDs)' : 'Before RBD (no Years 1–9 RMDs)',
      defaultDisplay: defaults.diedAfterRBD ? 'On/after RBD (annual RMDs)' : 'Before RBD (no Years 1–9 RMDs)'
    });
  }
  const dyVal = String(p.ownerDeathYear).trim();
  if (dyVal !== String(defaults.ownerDeathYear)) {
    changes.push({
      field: 'ownerDeathYear',
      label: 'Owner year of death',
      currentDisplay: dyVal,
      defaultDisplay: String(defaults.ownerDeathYear)
    });
  }
  if (numChanged(p.annualGrowthRate, defaults.annualGrowthRate)) {
    changes.push({
      field: 'annualGrowthRate',
      label: 'Expected annual return',
      currentDisplay: fmtPctPlain(parseFinite(p.annualGrowthRate, defaults.annualGrowthRate), 1),
      defaultDisplay: fmtPctPlain(defaults.annualGrowthRate, 1)
    });
  }
  if (p.stateRateKey !== defaults.stateRateKey || (p.stateRateKey === 'CUSTOM' && numChanged(p.customStateRate, defaults.customStateRate))) {
    const curLabel = p.stateRateKey === 'CUSTOM'
      ? `Custom (${fmtPctPlain(parseFinite(p.customStateRate, 0), 1)})`
      : (STATE_TAX_LABELS[p.stateRateKey] || p.stateRateKey);
    const defLabel = STATE_TAX_LABELS[defaults.stateRateKey] || defaults.stateRateKey;
    changes.push({
      field: 'stateRateKey',
      label: 'State income tax',
      currentDisplay: curLabel,
      defaultDisplay: defLabel
    });
  }
  if (Math.round(parseFinite(p.beneficiaryAge, defaults.beneficiaryAge)) !== defaults.beneficiaryAge) {
    changes.push({
      field: 'beneficiaryAge',
      label: 'Beneficiary age (Yr 1)',
      currentDisplay: `Age ${Math.round(parseFinite(p.beneficiaryAge, defaults.beneficiaryAge))}`,
      defaultDisplay: `Age ${defaults.beneficiaryAge}`
    });
  }
  if (numChanged(p.incomeGrowthRate, defaults.incomeGrowthRate)) {
    changes.push({
      field: 'incomeGrowthRate',
      label: 'Annual income growth',
      currentDisplay: fmtPctPlain(parseFinite(p.incomeGrowthRate, defaults.incomeGrowthRate), 1),
      defaultDisplay: fmtPctPlain(defaults.incomeGrowthRate, 1)
    });
  }

  return changes;
}

/**
 * Build an aligned side-by-side comparison between the optimized schedule
 * (Bracket smoothing, scenario3) and one clearly defined compliant alternative
 * (1 = Defer to Year 10, 2 = Equal annual 1/N) under identical assumptions.
 */
export function buildScenarioComparison(simResult, alternativeKey = 1) {
  const altKey = alternativeKey === 2 ? 2 : 1;
  const opt = simResult.scenario3;
  const alt = altKey === 2 ? simResult.scenario2 : simResult.scenario1;
  const altMeta = ALTERNATIVE_DEFINITIONS[altKey];

  const rows = opt.schedule.map((o, idx) => {
    const a = alt.schedule[idx];
    return {
      year: o.year,
      calendarYear: o.calendarYear,
      age: o.age,
      minRMD: o.minRMD,
      rmdDivisor: o.rmdDivisor,
      penaltyReliefYear: o.penaltyReliefYear,
      optStartBalance: o.startingBalance,
      altStartBalance: a.startingBalance,
      optGrowth: o.growth,
      altGrowth: a.growth,
      optWithdrawal: o.withdrawal,
      altWithdrawal: a.withdrawal,
      withdrawalDiff: o.withdrawal - a.withdrawal,
      optEndBalance: o.endingBalance,
      altEndBalance: a.endingBalance,
      balanceDiff: o.endingBalance - a.endingBalance,
      optFederalTax: o.federalTax,
      optStateTax: o.stateTax,
      optTax: o.taxes,
      optEffectiveRate: o.effectiveRate,
      optTopBracket: o.topBracket,
      altFederalTax: a.federalTax,
      altStateTax: a.stateTax,
      altTax: a.taxes,
      altEffectiveRate: a.effectiveRate,
      altTopBracket: a.topBracket,
      taxDiff: o.taxes - a.taxes
    };
  });

  const totals = {
    optTotalWithdrawn: opt.totalWithdrawn,
    altTotalWithdrawn: alt.totalWithdrawn,
    withdrawnDiff: opt.totalWithdrawn - alt.totalWithdrawn,
    optTotalGrowth: opt.totalGrowth,
    altTotalGrowth: alt.totalGrowth,
    growthDiff: opt.totalGrowth - alt.totalGrowth,
    optTotalTax: opt.totalTax,
    altTotalTax: alt.totalTax,
    taxDiff: opt.totalTax - alt.totalTax,
    estimatedTaxReduction: alt.totalTax - opt.totalTax,
    optNetAfterTax: opt.netAfterTax,
    altNetAfterTax: alt.netAfterTax,
    netAfterTaxDiff: opt.netAfterTax - alt.netAfterTax,
    optEffectiveRate: opt.effectiveRate,
    altEffectiveRate: alt.effectiveRate,
    effectiveRateDiff: opt.effectiveRate - alt.effectiveRate,
    optYear10Tax: opt.year10Tax,
    altYear10Tax: alt.year10Tax,
    year10TaxDiff: opt.year10Tax - alt.year10Tax,
    finalYearOptBalance: rows[rows.length - 1].optEndBalance,
    finalYearAltBalance: rows[rows.length - 1].altEndBalance
  };

  return {
    taxYear: TAX_YEAR,
    sharedAssumptions: {
      ...simResult.params,
      stateRate: simResult.stateRate,
      stdDeduction: simResult.stdDeduction,
      year1TaxableBase: simResult.year1TaxableBase,
      firstDistributionYear: simResult.firstDistributionYear,
      finalDeadlineYear: simResult.finalDeadlineYear,
      finalDeadlineDate: simResult.finalDeadlineDate
    },
    optimizedMeta: OPTIMIZED_META,
    alternativeMeta: altMeta,
    alternativeKey: altKey,
    rows,
    totals
  };
}

function csvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvMoney(value) {
  return roundCents(value).toFixed(2);
}

/**
 * Pure RFC-4180 CSV export of the 2-scenario inherited-IRA comparison.
 * Generated strictly in browser memory — zero network calls.
 */
export function buildComparisonCsv(simResult, alternativeKey = 1) {
  const comp = buildScenarioComparison(simResult, alternativeKey);
  const a = comp.sharedAssumptions;
  const modified = describeModifiedInputs(simResult.params, DEFAULT_INHERITED_PARAMS);
  const modifiedSummary = modified.length > 0
    ? modified.map(m => `${m.label}: ${m.defaultDisplay} -> ${m.currentDisplay}`).join('; ')
    : 'None (using default example assumptions)';

  const stateLabel = a.stateRateKey === 'CUSTOM'
    ? `Custom (${roundCents(a.stateRate * 100).toFixed(2)}%)`
    : (STATE_TAX_LABELS[a.stateRateKey] || a.stateRateKey);

  const lines = [
    ['Report', 'Inherited IRA 10-Year Withdrawal Comparison'],
    ['Disclaimer', 'Mathematical Tax Illustration — Not Financial, Tax, or Legal Advice (Projections Not Guaranteed)'],
    ['Tax Year', String(comp.taxYear)],
    ['Official Sources', 'IRS Rev. Proc. 2025-32; IRC Sec. 401(a)(9)(H); 26 CFR 1.401(a)(9)-4 & -5 (T.D. 10001); IRS Pub 590-B Table I; IRS Notices 2022-53, 2023-54, 2024-35'],
    ['Supported Scope', 'Inherited Traditional IRA, Non-Eligible Designated Beneficiary (NEDB), Owner Death 2020-2026'],
    ['Starting Balance ($)', csvMoney(a.balance)],
    ['Owner Year of Death', String(a.ownerDeathYear)],
    ['Final Depletion Deadline', a.finalDeadlineDate],
    ['Owner RBD Status', a.diedAfterRBD ? 'On or after RBD (age 73; annual Table I RMDs required)' : 'Before RBD (no Years 1-9 RMDs required)'],
    ['Beneficiary Age (Year 1)', String(a.beneficiaryAge)],
    ['Filing Status', FILING_STATUS_LABELS[a.filingStatus] || a.filingStatus],
    ['Annual Non-IRA Income ($)', csvMoney(a.baseIncome)],
    ['Income Basis', a.incomeType === 'gross' ? 'Gross income (2026 standard deduction applied)' : 'Taxable income (no additional standard deduction)'],
    ['2026 Standard Deduction Applied ($)', csvMoney(a.stdDeduction)],
    ['Annual Income Growth (%)', roundCents(a.incomeGrowthRate).toFixed(2)],
    ['Expected Annual Return (%)', roundCents(a.annualGrowthRate).toFixed(2)],
    ['State Tax Selection', stateLabel],
    ['Modeled State Tax Rate (%)', roundCents(a.stateRate * 100).toFixed(2)],
    ['Modified Inputs vs Defaults', modifiedSummary],
    ['Optimized Strategy', `${comp.optimizedMeta.name} — ${comp.optimizedMeta.ruleSummary}`],
    ['Compared Alternative Strategy', `${comp.alternativeMeta.name} — ${comp.alternativeMeta.ruleSummary}`],
    [],
    [
      'Year',
      'Calendar Year',
      'Beneficiary Age',
      'IRS Table I Divisor',
      'Mandatory Min RMD ($)',
      'Smoothed Start Balance ($)',
      'Smoothed Growth ($)',
      'Smoothed Withdrawal ($)',
      'Smoothed Federal Tax ($)',
      'Smoothed State Tax ($)',
      'Smoothed Total Tax ($)',
      'Smoothed Eff. Rate (%)',
      'Smoothed End Balance ($)',
      `${comp.alternativeMeta.shortName} Start Balance ($)`,
      `${comp.alternativeMeta.shortName} Growth ($)`,
      `${comp.alternativeMeta.shortName} Withdrawal ($)`,
      `${comp.alternativeMeta.shortName} Federal Tax ($)`,
      `${comp.alternativeMeta.shortName} State Tax ($)`,
      `${comp.alternativeMeta.shortName} Total Tax ($)`,
      `${comp.alternativeMeta.shortName} Eff. Rate (%)`,
      `${comp.alternativeMeta.shortName} End Balance ($)`,
      'Withdrawal Diff (Smoothed - Alt) ($)',
      'End Balance Diff (Smoothed - Alt) ($)',
      'Tax Diff (Smoothed - Alt) ($)'
    ]
  ];

  for (const r of comp.rows) {
    lines.push([
      String(r.year),
      String(r.calendarYear),
      String(r.age),
      r.rmdDivisor === null ? '' : r.rmdDivisor.toFixed(1),
      csvMoney(r.minRMD),
      csvMoney(r.optStartBalance),
      csvMoney(r.optGrowth),
      csvMoney(r.optWithdrawal),
      csvMoney(r.optFederalTax),
      csvMoney(r.optStateTax),
      csvMoney(r.optTax),
      roundCents(r.optEffectiveRate).toFixed(2),
      csvMoney(r.optEndBalance),
      csvMoney(r.altStartBalance),
      csvMoney(r.altGrowth),
      csvMoney(r.altWithdrawal),
      csvMoney(r.altFederalTax),
      csvMoney(r.altStateTax),
      csvMoney(r.altTax),
      roundCents(r.altEffectiveRate).toFixed(2),
      csvMoney(r.altEndBalance),
      csvMoney(r.withdrawalDiff),
      csvMoney(r.balanceDiff),
      csvMoney(r.taxDiff)
    ]);
  }

  const t = comp.totals;
  const optFedTotal = simResult.scenario3.totalFederalTax;
  const optStateTotal = simResult.scenario3.totalStateTax;
  const altSc = comp.alternativeKey === 2 ? simResult.scenario2 : simResult.scenario1;
  lines.push([
    '10-Year Totals',
    `${a.firstDistributionYear}-${a.finalDeadlineYear}`,
    '',
    '',
    '',
    csvMoney(a.balance),
    csvMoney(t.optTotalGrowth),
    csvMoney(t.optTotalWithdrawn),
    csvMoney(optFedTotal),
    csvMoney(optStateTotal),
    csvMoney(t.optTotalTax),
    roundCents(t.optEffectiveRate).toFixed(2),
    csvMoney(t.finalYearOptBalance),
    csvMoney(a.balance),
    csvMoney(t.altTotalGrowth),
    csvMoney(t.altTotalWithdrawn),
    csvMoney(altSc.totalFederalTax),
    csvMoney(altSc.totalStateTax),
    csvMoney(t.altTotalTax),
    roundCents(t.altEffectiveRate).toFixed(2),
    csvMoney(t.finalYearAltBalance),
    csvMoney(t.withdrawnDiff),
    csvMoney(t.finalYearOptBalance - t.finalYearAltBalance),
    csvMoney(t.taxDiff)
  ]);

  lines.push([
    'Net After-Tax Proceeds',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    csvMoney(t.optNetAfterTax),
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    csvMoney(t.altNetAfterTax),
    '',
    '',
    '',
    '',
    csvMoney(t.netAfterTaxDiff)
  ]);

  return lines.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
