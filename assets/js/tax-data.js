/**
 * IRACALCULATOR — Versioned 2026 & 2027 IRS Tax Tables & Financial Simulation Engine
 * Pure ES module with zero DOM dependencies (directly unit-testable in Node).
 *
 * Primary Authoritative Sources (verified December 2026):
 * - Tax Year 2026 Federal Brackets & Standard Deduction: IRS Rev. Proc. 2025-32 (released Oct 9, 2025)
 * - Tax Year 2026 IRA Contribution Limits & Phase-Outs: IRS Notice 2025-67 / IR-2025-111 (released Nov 13, 2025)
 * - Tax Year 2027 Federal Brackets & Standard Deduction: IRS Rev. Proc. 2026-35 / IR-2026-133 (released Nov 5, 2026)
 * - Tax Year 2027 IRA Contribution Limits & Phase-Outs: IRS Notice 2026-66 / IR-2026-136 (released Nov 12, 2026)
 * - Inherited IRA 10-Year Rule & Annual RMDs: IRC § 401(a)(9)(C) & (H), SECURE Act (2019),
 *   SECURE 2.0 Act (2022), 26 CFR §§ 1.401(a)(9)-1 to -9 (IRS Final Regs T.D. 10001, July 19, 2024)
 * - Transitional Excise Penalty Relief (2021–2024): IRS Notices 2022-53, 2023-54, 2024-35
 * - Life Expectancy Tables: IRS Publication 590-B, Appendix B, Table I (ages 0–120)
 *   and Table III (ages 72–120), effective for distribution calendar years 2022+
 * - State Exemptions: IL (35 ILCS 5/203(a)(2)(F), IDOR Pub 120), PA (61 Pa. Code § 101.6,
 *   PA-40 1099-R Code 4 death payouts), MS (Miss. Code Ann. § 27-7-15(4)(i))
 */

export const TAX_YEAR = 2026;
export const SUPPORTED_TAX_YEARS = Object.freeze([2026, 2027]);
export const RULE_MATRIX_AS_OF = '2026-12-27';

/**
 * Recursively freeze an object or array so UI/table/chart/export consumers
 * always render from a single immutable calculation snapshot.
 */
export function deepFreeze(obj) {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Object.isFrozen(obj)) return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val !== null && typeof val === 'object') deepFreeze(val);
  }
  return obj;
}

export const TAX_BRACKETS_2026 = deepFreeze({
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
});

export const STANDARD_DEDUCTION_2026 = deepFreeze({
  single: 16100,
  married: 32200,
  hoh: 24150
});

export const IRA_LIMITS_2026 = deepFreeze({
  base: 7500,
  catchUp50: 1100,
  total50Plus: 8600
});

export const TAX_BRACKETS_2027 = deepFreeze({
  single: [
    { max: 12800, rate: 0.10 },
    { max: 52025, rate: 0.12 },
    { max: 109125, rate: 0.22 },
    { max: 208325, rate: 0.24 },
    { max: 264550, rate: 0.32 },
    { max: 661375, rate: 0.35 },
    { max: Infinity, rate: 0.37 }
  ],
  married: [
    { max: 25600, rate: 0.10 },
    { max: 104050, rate: 0.12 },
    { max: 218250, rate: 0.22 },
    { max: 416650, rate: 0.24 },
    { max: 529100, rate: 0.32 },
    { max: 793650, rate: 0.35 },
    { max: Infinity, rate: 0.37 }
  ],
  hoh: [
    { max: 18250, rate: 0.10 },
    { max: 69650, rate: 0.12 },
    { max: 109100, rate: 0.22 },
    { max: 208300, rate: 0.24 },
    { max: 264550, rate: 0.32 },
    { max: 661350, rate: 0.35 },
    { max: Infinity, rate: 0.37 }
  ]
});

export const STANDARD_DEDUCTION_2027 = deepFreeze({
  single: 16600,
  married: 33200,
  hoh: 24925
});

export const IRA_LIMITS_2027 = deepFreeze({
  base: 7500,
  catchUp50: 1100,
  total50Plus: 8600
});

export const TAX_YEAR_CONFIGS = deepFreeze({
  2026: {
    taxYear: 2026,
    brackets: TAX_BRACKETS_2026,
    standardDeduction: STANDARD_DEDUCTION_2026,
    iraLimits: IRA_LIMITS_2026,
    rothPhaseOut: {
      single: [153000, 168000],
      hoh: [153000, 168000],
      married: [242000, 252000],
      mfs: [0, 10000]
    },
    tradPhaseOutCovered: {
      single: [81000, 91000],
      hoh: [81000, 91000],
      married_self: [129000, 149000],
      married_spouse_only: [242000, 252000],
      mfs: [0, 10000]
    },
    bracketsSource: 'IRS Rev. Proc. 2025-32',
    bracketsReleaseDate: 'October 9, 2025',
    limitsSource: 'IRS Notice 2025-67 (IR-2025-111)',
    limitsReleaseDate: 'November 13, 2025',
    maxSupportedDeathYear: 2026
  },
  2027: {
    taxYear: 2027,
    brackets: TAX_BRACKETS_2027,
    standardDeduction: STANDARD_DEDUCTION_2027,
    iraLimits: IRA_LIMITS_2027,
    rothPhaseOut: {
      single: [158000, 173000],
      hoh: [158000, 173000],
      married: [250000, 260000],
      mfs: [0, 10000]
    },
    tradPhaseOutCovered: {
      single: [83000, 93000],
      hoh: [83000, 93000],
      married_self: [133000, 153000],
      married_spouse_only: [250000, 260000],
      mfs: [0, 10000]
    },
    bracketsSource: 'IRS Rev. Proc. 2026-35 (IR-2026-133)',
    bracketsReleaseDate: 'November 5, 2026',
    limitsSource: 'IRS Notice 2026-66 (IR-2026-136)',
    limitsReleaseDate: 'November 12, 2026',
    maxSupportedDeathYear: 2027
  }
});

export function validateTaxYear(taxYear) {
  const num = Number(taxYear);
  return Number.isInteger(num) && Object.prototype.hasOwnProperty.call(TAX_YEAR_CONFIGS, num);
}

export function getTaxYearConfig(taxYear = TAX_YEAR) {
  const num = Number(taxYear);
  return Object.prototype.hasOwnProperty.call(TAX_YEAR_CONFIGS, num)
    ? TAX_YEAR_CONFIGS[num]
    : TAX_YEAR_CONFIGS[TAX_YEAR];
}

export const FILING_STATUS_LABELS = deepFreeze({
  single: 'Single',
  married: 'Married filing jointly',
  hoh: 'Head of household'
});

// Complete verbatim IRS Publication 590-B, Appendix B, Table I — Single Life Expectancy (Ages 0–120, effective 2022+)
export const SINGLE_LIFE_TABLE = deepFreeze({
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
});

// Complete verbatim IRS Publication 590-B, Appendix B, Table III — Uniform Lifetime Table (Ages 72–120, effective 2022+)
export const UNIFORM_LIFETIME_TABLE = deepFreeze({
  72: 27.4, 73: 26.5, 74: 25.5, 75: 24.6, 76: 23.7, 77: 22.9, 78: 22.0, 79: 21.1, 80: 20.2, 81: 19.4,
  82: 18.5, 83: 17.7, 84: 16.8, 85: 16.0, 86: 15.2, 87: 14.4, 88: 13.7, 89: 12.9, 90: 12.2, 91: 11.5,
  92: 10.8, 93: 10.1, 94: 9.5,  95: 8.9,  96: 8.4,  97: 7.8,  98: 7.3,  99: 6.8,  100: 6.4, 101: 6.0,
  102: 5.6, 103: 5.2, 104: 4.9, 105: 4.6, 106: 4.3, 107: 4.1, 108: 3.9, 109: 3.7, 110: 3.5, 111: 3.4,
  112: 3.3, 113: 3.1, 114: 3.0, 115: 2.9, 116: 2.8, 117: 2.7, 118: 2.5, 119: 2.3, 120: 2.0
});

// Dated Statutory Rule Matrix — distinguishes supported vs. unsupported inherited IRA scenarios
export const INHERITED_IRA_RULE_MATRIX = deepFreeze([
  {
    id: 'nedb-trad-pre-rbd',
    accountType: 'traditional_inherited',
    ownerDeathWindow: '2020-01-01 to 2027-12-31 (versioned by selected tax year)',
    rbdStatus: 'before',
    beneficiaryClass: 'non_eligible_designated_beneficiary',
    annualRmdsRequired: false,
    depletionDeadlineRule: 'December 31 of the 10th calendar year following year of owner death',
    divisorMethod: 'None in Years 1–9; 100% balance in Year 10',
    supported: true,
    authority: 'IRC § 401(a)(9)(C) & (H); 26 CFR § 1.401(a)(9)-5 (T.D. 10001)'
  },
  {
    id: 'nedb-trad-post-rbd',
    accountType: 'traditional_inherited',
    ownerDeathWindow: '2020-01-01 to 2027-12-31 (versioned by selected tax year)',
    rbdStatus: 'after',
    beneficiaryClass: 'non_eligible_designated_beneficiary',
    annualRmdsRequired: true,
    depletionDeadlineRule: 'December 31 of the 10th calendar year following year of owner death',
    divisorMethod: 'IRS Pub 590-B Table I (beneficiary age in year after death, minus 1 each subsequent year; excludes decedent ghost-life comparison & separate year-of-death RMD)',
    supported: true,
    authority: 'IRC § 401(a)(9)(C) & (H); T.D. 10001 (July 19, 2024); IRS Notices 2022-53, 2023-54, 2024-35'
  },
  {
    id: 'nedb-roth-inherited',
    accountType: 'roth_inherited',
    ownerDeathWindow: '2020-01-01 to 2027-12-31',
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
    ownerDeathWindow: '2020-01-01 to 2027-12-31',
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
    ownerDeathWindow: '2020-01-01 to 2027-12-31',
    rbdStatus: 'any',
    beneficiaryClass: 'non_designated_beneficiary',
    annualRmdsRequired: false,
    depletionDeadlineRule: '5-year rule (pre-RBD) or decedent ghost-life expectancy (post-RBD)',
    divisorMethod: 'Estate, charity, or non-qualifying trust rules',
    supported: false,
    authority: '26 CFR § 1.401(a)(9)-3 & -5 — unsupported'
  }
]);

// All 50 US states + DC with representative ordinary-income tax rates for inherited IRA distributions.
export const STATE_TAX_LIST = deepFreeze([
  { code: 'AK', name: 'Alaska', rate: 0.0, group: 'no-tax' },
  { code: 'FL', name: 'Florida', rate: 0.0, group: 'no-tax' },
  { code: 'NH', name: 'New Hampshire', rate: 0.0, group: 'no-tax' },
  { code: 'NV', name: 'Nevada', rate: 0.0, group: 'no-tax' },
  { code: 'SD', name: 'South Dakota', rate: 0.0, group: 'no-tax' },
  { code: 'TN', name: 'Tennessee', rate: 0.0, group: 'no-tax' },
  { code: 'TX', name: 'Texas', rate: 0.0, group: 'no-tax' },
  { code: 'WA', name: 'Washington', rate: 0.0, group: 'no-tax' },
  { code: 'WY', name: 'Wyoming', rate: 0.0, group: 'no-tax' },

  { code: 'IL', name: 'Illinois', rate: 0.0, group: 'ira-exempt', note: 'IRA distributions exempt (Pub 120)' },
  { code: 'MS', name: 'Mississippi', rate: 0.0, group: 'ira-exempt', note: 'Qualified IRA payouts exempt' },
  { code: 'PA', name: 'Pennsylvania', rate: 0.0, group: 'ira-exempt', note: 'Death payouts exempt* (PIT)' },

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
]);

export const STATE_TAX_RATES = deepFreeze(STATE_TAX_LIST.reduce(
  (map, s) => {
    map[s.code] = s.rate;
    return map;
  },
  { NONE: 0.0, LOW: 0.035, MED: 0.055, HIGH: 0.09 }
));

export const STATE_TAX_LABELS = deepFreeze(STATE_TAX_LIST.reduce(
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
));

/**
 * Round to nearest cent using epsilon protection and normalize -0 to +0.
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
 * Parse a real ISO calendar date string (YYYY-MM-DD). Rejects impossible dates like 2025-02-30.
 */
function parseIsoDate(str) {
  if (typeof str !== 'string') return null;
  const trimmed = str.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return { y, m, d, iso: trimmed };
}

/**
 * Return applicable statutory RMD age by birth year or ISO birth date (IRC § 401(a)(9)(C)).
 */
export function getApplicableRmdAge(birthInput) {
  let y, m, d;
  if (typeof birthInput === 'number' && Number.isInteger(birthInput)) {
    y = birthInput; m = 1; d = 1;
  } else {
    const str = String(birthInput ?? '').trim();
    if (/^\d{4}$/.test(str)) {
      y = Number(str); m = 1; d = 1;
    } else {
      const parsed = parseIsoDate(str);
      if (!parsed) return null;
      y = parsed.y; m = parsed.m; d = parsed.d;
    }
  }

  if (y < 1949 || (y === 1949 && m <= 6)) {
    return {
      rmdAge: 70.5,
      rmdAgeLabel: '70½',
      cohortLabel: 'Born before July 1, 1949',
      ruleCitation: 'IRC § 401(a)(9)(C) (pre-SECURE Act)'
    };
  }
  if ((y === 1949 && m >= 7) || y === 1950) {
    return {
      rmdAge: 72,
      rmdAgeLabel: '72',
      cohortLabel: 'Born July 1, 1949 – Dec 31, 1950',
      ruleCitation: 'IRC § 401(a)(9)(C) (SECURE Act 2019)'
    };
  }
  if (y >= 1951 && y <= 1959) {
    return {
      rmdAge: 73,
      rmdAgeLabel: '73',
      cohortLabel: 'Born 1951 – 1959',
      ruleCitation: 'IRC § 401(a)(9)(C) (SECURE 2.0 Act)'
    };
  }
  return {
    rmdAge: 75,
    rmdAgeLabel: '75',
    cohortLabel: 'Born 1960 or later',
    ruleCitation: 'IRC § 401(a)(9)(C) (SECURE 2.0 Act, effective 2033)'
  };
}

/**
 * Determine exact statutory Required Beginning Date (April 1 following the year the owner
 * reaches their cohort's applicable RMD age) and whether death occurred before or on/after RBD.
 */
export function determineOwnerRbdStatus({ ownerBirthDate, ownerDeathDate } = {}) {
  const birth = parseIsoDate(ownerBirthDate);
  const death = parseIsoDate(ownerDeathDate);
  if (!birth) {
    return { valid: false, code: 'invalid_birth_date', message: 'Enter a valid owner birth date (YYYY-MM-DD).' };
  }
  if (!death) {
    return { valid: false, code: 'invalid_death_date', message: 'Enter a valid owner death date (YYYY-MM-DD).' };
  }
  if (death.iso < birth.iso) {
    return { valid: false, code: 'death_before_birth', message: 'Owner death date cannot be earlier than birth date.' };
  }
  if (birth.y < 1900 || birth.y > 2027) {
    return { valid: false, code: 'invalid_birth_date', message: 'Owner birth year must be between 1900 and 2027.' };
  }

  const cohort = getApplicableRmdAge(birth.iso);
  let rmdCalendarYear;
  if (cohort.rmdAge === 70.5) {
    // Reaches 70½ in the year turning 70 if born Jan–Jun, else year turning 71
    rmdCalendarYear = birth.m <= 6 ? birth.y + 70 : birth.y + 71;
  } else {
    rmdCalendarYear = birth.y + cohort.rmdAge;
  }

  const rbdYear = rmdCalendarYear + 1;
  const rbdDate = `${rbdYear}-04-01`;
  const diedAfterRBD = death.iso >= rbdDate;

  const explanation = diedAfterRBD
    ? `Owner reached RMD age ${cohort.rmdAgeLabel} in ${rmdCalendarYear}; statutory RBD was April 1, ${rbdYear}. Death on ${death.iso} is ON OR AFTER RBD (annual Table I RMDs apply in Years 1–9, plus any unpaid year-of-death RMD separately).`
    : `Owner's statutory RBD (${cohort.cohortLabel}, RMD age ${cohort.rmdAgeLabel}) would be April 1, ${rbdYear}. Death on ${death.iso} is BEFORE RBD (no annual RMDs required in Years 1–9; full depletion by Dec 31, ${death.y + 10}).`;

  return {
    valid: true,
    rbdDate,
    rmdAge: cohort.rmdAge,
    rmdAgeLabel: cohort.rmdAgeLabel,
    cohortLabel: cohort.cohortLabel,
    ownerDeathYear: death.y,
    diedAfterRBD,
    explanation,
    ruleCitation: cohort.ruleCitation
  };
}

/**
 * Validate owner death year (integer 2020–maxYear) or ISO calendar date (YYYY-MM-DD).
 */
export function validateOwnerDeathYear(input, maxYear = TAX_YEAR) {
  if (input === null || input === undefined || input === '') {
    return { valid: false, supported: false, code: 'invalid_date', year: null, message: `Enter an owner death year between 2020 and ${maxYear}.` };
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
    } else {
      const parsed = parseIsoDate(str);
      if (!parsed) {
        return { valid: false, supported: false, code: 'invalid_date', year: null, message: `Enter a valid 4-digit death year (2020–${maxYear}) or YYYY-MM-DD date.` };
      }
      year = parsed.y;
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
  if (year > maxYear) {
    return {
      valid: false,
      supported: false,
      code: 'future_death_date',
      year,
      message: `Death year ${year} is after selected tax year ${maxYear}. Enter a year from 2020 to ${maxYear}.`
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
  diedAfterRBD = true,
  taxYear = TAX_YEAR
} = {}) {
  const cfg = getTaxYearConfig(taxYear);
  const dateCheck = validateOwnerDeathYear(ownerDeathYear, cfg.maxSupportedDeathYear);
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
 * Convert gross or taxable income to federal taxable income base for selected tax year.
 */
export function toTaxableBase(income, filingStatus = 'married', incomeType = 'gross', taxYear = TAX_YEAR) {
  const cleanIncome = Math.max(0, parseFinite(income, 0));
  if (incomeType === 'taxable') return cleanIncome;
  const cfg = getTaxYearConfig(taxYear);
  const deduction = cfg.standardDeduction[filingStatus] ?? cfg.standardDeduction.married;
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
 * Calculate federal ordinary income tax on taxable income for selected tax year (2026 or 2027).
 */
export function calculateFederalTax(taxableIncome, status = 'married', taxYear = TAX_YEAR) {
  const income = Math.max(0, taxableIncome);
  const cfg = getTaxYearConfig(taxYear);
  const brackets = cfg.brackets[status] ?? cfg.brackets.single;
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
export function calculateIncrementalTax(taxableBase, withdrawal, status = 'married', stateRate = 0, taxYear = TAX_YEAR) {
  const w = Math.max(0, withdrawal);
  const base = Math.max(0, taxableBase);
  const fedWithout = calculateFederalTax(base, status, taxYear);
  const fedWith = calculateFederalTax(base + w, status, taxYear);
  const federal = Math.max(0, fedWith - fedWithout);
  const state = w * Math.max(0, stateRate);
  return { federal, state, total: federal + state };
}

/**
 * Return the top marginal federal bracket rate (integer percent, e.g. 22) for taxable income.
 */
export function getTopBracketRate(taxableIncome, status = 'married', taxYear = TAX_YEAR) {
  const income = Math.max(0, taxableIncome);
  const cfg = getTaxYearConfig(taxYear);
  const brackets = cfg.brackets[status] ?? cfg.brackets.single;
  for (let i = 0; i < brackets.length; i++) {
    if (income <= brackets[i].max) return Math.round(brackets[i].rate * 100);
  }
  return 37;
}

/**
 * Return official IRA annual contribution limit for a given age and tax year (2026 or 2027).
 */
export function getIraLimit(age, taxYear = TAX_YEAR) {
  const cfg = getTaxYearConfig(taxYear);
  return parseFinite(age, 35) >= 50 ? cfg.iraLimits.total50Plus : cfg.iraLimits.base;
}

export function getIraLimit2026(age) {
  return getIraLimit(age, 2026);
}

/**
 * Compute statutory IRA contribution & deductibility eligibility given MAGI and workplace plan status.
 */
export function computeIraEligibility({
  taxYear = TAX_YEAR,
  age = 35,
  filingStatus = 'single',
  magi = null,
  coveredByWorkplacePlan = 'none'
} = {}) {
  const cfg = getTaxYearConfig(taxYear);
  const maxLimit = getIraLimit(age, cfg.taxYear);
  const hasMagi = magi !== null && magi !== undefined && String(magi).trim() !== '' && Number.isFinite(Number(magi));
  const magiNum = hasMagi ? Math.max(0, Number(magi)) : null;

  const phaseRange = (range, limit) => {
    if (magiNum === null) return { status: 'not_checked', allowed: limit, range };
    const [low, high] = range;
    if (magiNum <= low) return { status: 'full', allowed: limit, range };
    if (magiNum >= high) return { status: 'none', allowed: 0, range };
    const raw = limit * ((high - magiNum) / (high - low));
    const rounded = Math.max(200, Math.ceil(raw / 10) * 10);
    return { status: 'partial', allowed: Math.min(limit, rounded), range };
  };

  const rothKey = filingStatus === 'married' ? 'married' : (filingStatus === 'mfs' ? 'mfs' : 'single');
  const roth = phaseRange(cfg.rothPhaseOut[rothKey] || cfg.rothPhaseOut.single, maxLimit);

  let trad;
  if (coveredByWorkplacePlan === 'none') {
    trad = { status: magiNum === null ? 'not_checked' : 'full', allowed: maxLimit, range: null };
  } else if (filingStatus === 'married') {
    const tk = coveredByWorkplacePlan === 'spouse_only' ? 'married_spouse_only' : 'married_self';
    trad = phaseRange(cfg.tradPhaseOutCovered[tk], maxLimit);
  } else if (filingStatus === 'mfs') {
    trad = phaseRange(cfg.tradPhaseOutCovered.mfs, maxLimit);
  } else {
    trad = phaseRange(cfg.tradPhaseOutCovered.single, maxLimit);
  }

  return deepFreeze({
    taxYear: cfg.taxYear,
    maxLimit,
    magi: magiNum,
    roth,
    traditionalDeductible: trad,
    limitsSource: cfg.limitsSource,
    limitsReleaseDate: cfg.limitsReleaseDate
  });
}

// =========================================================================
// SIMULATION 1: INHERITED IRA 10-YEAR RULE OPTIMIZER
// =========================================================================

function buildScheduleFromPolicy(params, stateRate, policyFn) {
  const {
    taxYear,
    balance,
    annualGrowthRate,
    baseIncome,
    incomeGrowthRate,
    filingStatus,
    incomeType,
    diedAfterRBD,
    beneficiaryAge,
    ownerDeathYear,
    discountRate,
    reinvestTaxDragRate
  } = params;

  const years = 10;
  const r = Math.max(-0.30, Math.min(0.30, annualGrowthRate / 100));
  const d = Math.max(0, Math.min(0.20, discountRate / 100));
  const drag = Math.max(0, Math.min(0.37, reinvestTaxDragRate / 100));
  const afterTaxReinvestRate = r >= 0 ? r * (1 - drag) : r;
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
  let presentValueNet = 0;
  let reinvestedTerminalNet = 0;

  for (let y = 1; y <= years; y++) {
    const calendarYear = firstDistributionYear + y - 1;
    const penaltyReliefYear = Boolean(diedAfterRBD && y < years && calendarYear >= 2021 && calendarYear <= 2024);
    const startingBalance = priorEndBal;
    const growth = startingBalance * r;
    const balanceBefore = Math.max(0, startingBalance + growth);

    const curGrossOrTaxable = Math.max(0, baseIncome) * Math.pow(1 + gInc, y - 1);
    const curTaxableBase = toTaxableBase(curGrossOrTaxable, filingStatus, incomeType, taxYear);

    let minRMD = 0;
    let rmdDivisor = null;
    if (diedAfterRBD && y < years && startingBalance > 0) {
      rmdDivisor = Math.max(1.0, roundCents(initialDivisor - (y - 1)));
      minRMD = Math.min(balanceBefore, startingBalance / rmdDivisor);
    }

    let withdrawal;
    if (y === years) {
      withdrawal = balanceBefore;
    } else {
      const target = policyFn({ y, years, startingBalance, balanceBefore, minRMD, curTaxableBase });
      withdrawal = Math.min(balanceBefore, Math.max(minRMD, target));
    }

    const taxes = calculateIncrementalTax(curTaxableBase, withdrawal, filingStatus, stateRate, taxYear);
    const netDistribution = withdrawal - taxes.total;
    const pvNet = netDistribution / Math.pow(1 + d, y);
    const reinvestedYr10 = netDistribution * Math.pow(1 + afterTaxReinvestRate, years - y);

    const endingBalance = y === years ? 0 : Math.max(0, balanceBefore - withdrawal);
    const taxableIncome = curTaxableBase + withdrawal;
    const effectiveRate = withdrawal > 0 ? (taxes.total / withdrawal) * 100 : 0;

    totalTax += taxes.total;
    totalFederalTax += taxes.federal;
    totalStateTax += taxes.state;
    totalWithdrawn += withdrawal;
    totalGrowth += growth;
    presentValueNet += pvNet;
    reinvestedTerminalNet += reinvestedYr10;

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
      netDistribution,
      presentValueNet: pvNet,
      reinvestedYr10,
      effectiveRate,
      taxableIncome,
      topBracket: getTopBracketRate(taxableIncome, filingStatus, taxYear),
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
    presentValueNet,
    reinvestedTerminalNet,
    afterTaxReinvestRatePct: afterTaxReinvestRate * 100,
    effectiveRate: totalWithdrawn > 0 ? (totalTax / totalWithdrawn) * 100 : 0,
    year10Tax: schedule[9].taxes,
    year10Withdrawal: schedule[9].withdrawal,
    year1Withdrawal: schedule[0].withdrawal,
    year1Tax: schedule[0].taxes,
    maxBracket: schedule.reduce((m, row) => Math.max(m, row.topBracket), 0)
  };
}

/**
 * Run all 3 inherited IRA 10-year distribution strategies using a versioned tax year (2026 or 2027).
 * Returns a deeply frozen immutable result object.
 */
export function runInheritedSimulation(rawParams = {}) {
  const taxYear = validateTaxYear(rawParams.taxYear) ? Number(rawParams.taxYear) : TAX_YEAR;
  const cfg = getTaxYearConfig(taxYear);
  const deathCheck = validateOwnerDeathYear(rawParams.ownerDeathYear ?? 2025, cfg.maxSupportedDeathYear);
  const effectiveDeathYear = deathCheck.valid
    ? deathCheck.year
    : (Number.isInteger(deathCheck.year) ? deathCheck.year : 2025);

  const params = {
    taxYear,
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
    ownerDeathYear: effectiveDeathYear,
    discountRate: Math.max(0, Math.min(20, parseFinite(rawParams.discountRate, 3.0))),
    reinvestTaxDragRate: Math.max(0, Math.min(37, parseFinite(rawParams.reinvestTaxDragRate, 15.0)))
  };

  const stateRate = resolveStateRate(params.stateRateKey, params.customStateRate);
  const stdDeduction = params.incomeType === 'gross'
    ? (cfg.standardDeduction[params.filingStatus] ?? cfg.standardDeduction.married)
    : 0;
  const year1TaxableBase = toTaxableBase(params.baseIncome, params.filingStatus, params.incomeType, taxYear);
  const firstDistributionYear = params.ownerDeathYear + 1;
  const finalDeadlineYear = params.ownerDeathYear + 10;
  const finalDeadlineDate = `${finalDeadlineYear}-12-31`;

  const scenario1 = buildScheduleFromPolicy(params, stateRate, ({ minRMD }) => minRMD);
  const scenario2 = buildScheduleFromPolicy(params, stateRate, ({ y, years, balanceBefore }) => balanceBefore / (years - y + 1));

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
    if (trial.schedule[9].taxableIncome > mid) lo = mid;
    else hi = mid;
  }

  const candidates = [simulateCap(lo), simulateCap(hi), simulateCap((lo + hi) / 2), scenario2];
  let bestOpt = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    const c = candidates[i];
    const betterRate = c.effectiveRate < bestOpt.effectiveRate - 0.01;
    const tieRate = Math.abs(c.effectiveRate - bestOpt.effectiveRate) <= 0.01;
    const betterTie = params.annualGrowthRate < 0
      ? c.netAfterTax > bestOpt.netAfterTax + 0.5
      : c.totalTax < bestOpt.totalTax - 0.5;
    if (betterRate || (tieRate && betterTie)) bestOpt = c;
  }
  const scenario3 = bestOpt;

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
  if (pickBetter(bestScenario, scenario2)) { bestKey = 2; bestScenario = scenario2; }
  if (pickBetter(bestScenario, scenario1)) { bestKey = 1; bestScenario = scenario1; }

  const rawTaxDiff = scenario1.totalTax - bestScenario.totalTax;
  const taxSavings = Math.max(0, rawTaxDiff);
  const netDiffVsWait = bestScenario.netAfterTax - scenario1.netAfterTax;
  const bestLabel = bestKey === 3 ? 'Bracket smoothing' : (bestKey === 2 ? 'Equal annual plan' : 'Wait for Year 10');

  return deepFreeze({
    taxYear,
    taxYearConfig: cfg,
    projectionMode: 'frozen_brackets',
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
  });
}

// =========================================================================
// SIMULATION 2: ROTH VS. TRADITIONAL IRA GROWTH (2026 & 2027 IRS RULES)
// =========================================================================

export function validateRothVsTradAssumptions(rawParams = {}) {
  const taxYear = validateTaxYear(rawParams.taxYear) ? Number(rawParams.taxYear) : TAX_YEAR;
  const cfg = getTaxYearConfig(taxYear);
  const errors = [];
  const warnings = [];
  const parseStrict = (v) => parseLocaleNumber(v);

  const filingStatus = rawParams.filingStatus || 'single';
  const coveredByWorkplacePlan = rawParams.coveredByWorkplacePlan || 'none';
  if (coveredByWorkplacePlan === 'spouse_only' && filingStatus !== 'married') {
    errors.push({
      field: 'coveredByWorkplacePlan',
      code: 'invalid_workplace_plan_combo',
      message: '"Only spouse is covered" applies only to Married filing jointly returns. Change filing status or workplace plan coverage.'
    });
  }

  const rawMagi = rawParams.magi;
  const hasMagiInput = rawMagi !== null && rawMagi !== undefined && String(rawMagi).trim() !== '';
  let validatedMagi = null;
  if (hasMagiInput) {
    const parsedMagi = parseStrict(rawMagi);
    if (!Number.isFinite(parsedMagi) || parsedMagi < 0 || parsedMagi > 10000000) {
      errors.push({ field: 'magi', code: 'invalid_magi', message: 'Modified AGI must be between $0 and $10,000,000 (or leave blank to skip phase-out check).' });
    } else {
      validatedMagi = parsedMagi;
    }
  }

  const bal = parseStrict(rawParams.currentBalance ?? 25000);
  const age = parseStrict(rawParams.currentAge ?? 35);
  const retAge = parseStrict(rawParams.retirementAge ?? 65);
  const contrib = parseStrict(rawParams.annualContribution ?? cfg.iraLimits.base);
  const annualReturn = parseStrict(rawParams.annualReturn ?? 7.0);
  const curRate = parseStrict(rawParams.currentTaxRate ?? 22);
  const retRate = parseStrict(rawParams.retirementTaxRate ?? 15);
  const stateRate = parseStrict(rawParams.stateTaxRate ?? 5.0);

  if (!Number.isFinite(bal) || bal < 0 || bal > 50000000) {
    errors.push({ field: 'currentBalance', code: 'invalid_balance', message: 'Current balance must be between $0 and $50,000,000.' });
  }
  if (!Number.isFinite(age) || !Number.isInteger(age) || age < 18 || age > 85) {
    errors.push({ field: 'currentAge', code: 'invalid_age', message: 'Current age must be a whole number between 18 and 85.' });
  }
  if (!Number.isFinite(retAge) || !Number.isInteger(retAge) || retAge < 19 || retAge > 95) {
    errors.push({ field: 'retirementAge', code: 'invalid_ret_age', message: 'Planned distribution age must be a whole number between 19 and 95.' });
  }
  if (Number.isFinite(age) && Number.isFinite(retAge) && retAge <= age) {
    errors.push({ field: 'retirementAge', code: 'invalid_age_horizon', message: 'Planned distribution age must be greater than current age.' });
  }
  if (!Number.isFinite(annualReturn) || annualReturn < -30 || annualReturn > 20) {
    errors.push({ field: 'annualReturn', code: 'invalid_return', message: 'Expected annual return must be between -30% and 20%.' });
  }
  if (!Number.isFinite(curRate) || curRate < 0 || curRate > 50) {
    errors.push({ field: 'currentTaxRate', code: 'invalid_tax_rate', message: 'Current federal rate must be between 0% and 50%.' });
  }
  if (!Number.isFinite(retRate) || retRate < 0 || retRate > 50) {
    errors.push({ field: 'retirementTaxRate', code: 'invalid_tax_rate', message: 'Retirement federal rate must be between 0% and 50%.' });
  }
  if (!Number.isFinite(stateRate) || stateRate < 0 || stateRate > 20) {
    errors.push({ field: 'stateTaxRate', code: 'invalid_state_rate', message: 'State tax rate must be between 0% and 20%.' });
  }

  const statutoryLimit = Number.isFinite(age) ? getIraLimit(age, taxYear) : cfg.iraLimits.base;
  if (!Number.isFinite(contrib) || contrib < 0) {
    errors.push({ field: 'annualContribution', code: 'invalid_contribution', message: 'Annual contribution cannot be negative.' });
  } else if (contrib > statutoryLimit) {
    errors.push({
      field: 'annualContribution',
      code: 'excess_contribution',
      message: `Annual contribution ($${Math.round(contrib).toLocaleString('en-US')}) exceeds the ${taxYear} IRS IRA limit ($${statutoryLimit.toLocaleString('en-US')}: $${cfg.iraLimits.base.toLocaleString('en-US')} base${age >= 50 ? ` + $${cfg.iraLimits.catchUp50.toLocaleString('en-US')} age 50+ catch-up` : ''}). Excess contributions incur a 6% annual excise tax (IRC § 4973).`
    });
  }

  if (Number.isFinite(age) && Number.isFinite(retAge) && retAge > age) {
    if (retAge < 60 || (retAge - age) < 5) {
      warnings.push({
        field: 'retirementAge',
        code: 'non_qualified_withdrawal',
        message: 'Tax-free qualified Roth IRA earnings withdrawals generally require age 59½+ and a 5-tax-year holding period (IRC § 408A(d)(2)). Earlier withdrawals may face ordinary tax and 10% early-distribution penalties (IRC § 72(t)).'
      });
    }
  }

  const eligibility = computeIraEligibility({
    taxYear,
    age: Number.isFinite(age) ? age : 35,
    filingStatus,
    magi: validatedMagi,
    coveredByWorkplacePlan
  });

  if (eligibility.magi !== null) {
    if (eligibility.roth.status === 'none' || eligibility.roth.status === 'partial') {
      warnings.push({
        field: 'magi',
        code: 'magi_phaseout_restriction',
        message: `At MAGI $${Math.round(eligibility.magi).toLocaleString('en-US')} (${taxYear}, ${cfg.limitsSource}), direct Roth IRA contribution limit is ${eligibility.roth.status === 'none' ? '$0 (phased out)' : `$${eligibility.roth.allowed.toLocaleString('en-US')} (partial phase-out)`}.`
      });
    }
    if (eligibility.traditionalDeductible.status === 'none' || eligibility.traditionalDeductible.status === 'partial') {
      warnings.push({
        field: 'magi',
        code: 'magi_phaseout_restriction',
        message: `With workplace retirement plan coverage (${taxYear}), deductible Traditional IRA limit is ${eligibility.traditionalDeductible.status === 'none' ? '$0 (nondeductible only — track basis on Form 8606)' : `$${eligibility.traditionalDeductible.allowed.toLocaleString('en-US')} (partial deduction)`}.`
      });
    }
  }

  return deepFreeze({
    valid: errors.length === 0,
    taxYear,
    statutoryLimit,
    eligibility,
    errors,
    warnings
  });
}

export function runRothVsTradSimulation(rawParams = {}) {
  const taxYear = validateTaxYear(rawParams.taxYear) ? Number(rawParams.taxYear) : TAX_YEAR;
  const cfg = getTaxYearConfig(taxYear);
  const currentBalance = Math.max(0, parseFinite(rawParams.currentBalance, 25000));
  const currentAge = Math.max(18, Math.min(85, Math.round(parseFinite(rawParams.currentAge, 35))));
  const retirementAge = Math.max(currentAge + 1, Math.min(95, Math.round(parseFinite(rawParams.retirementAge, 65))));
  const limitForYear = getIraLimit(currentAge, taxYear);
  const annualContribution = Math.max(0, parseFinite(rawParams.annualContribution, limitForYear));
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
    const activeLimit = getIraLimit(currentAge + y - 1, taxYear);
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

  return deepFreeze({
    taxYear,
    taxYearConfig: cfg,
    params: {
      taxYear,
      currentBalance,
      annualContribution,
      currentAge,
      retirementAge,
      annualReturn,
      currentTaxRate,
      retirementTaxRate,
      stateTaxRate,
      limit2026: getIraLimit(currentAge, 2026),
      limitForYear,
      exceedsLimit: annualContribution > limitForYear
    },
    equalOutOfPocketAnnualCost: annualContribution,
    annualTaxSavingsReinvested: annualContribution * nowCombined,
    existingBalanceTaxNote: currentBalance > 0
      ? `Note: Existing balance ($${Math.round(currentBalance).toLocaleString('en-US')}) is modeled as post-tax inside Roth and pre-tax inside Traditional; it is not adjusted for prior tax deductions.`
      : '',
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
  });
}

// =========================================================================
// SIMULATION 3: RMD CALCULATOR (IRS PUB 590-B TABLE III & COHORT DEADLINES)
// =========================================================================

export function validateRmdAssumptions(rawParams = {}) {
  const taxYear = validateTaxYear(rawParams.taxYear) ? Number(rawParams.taxYear) : TAX_YEAR;
  const errors = [];
  const parseStrict = (v) => parseLocaleNumber(v);

  const bal = parseStrict(rawParams.priorBalance ?? 500000);
  const age = parseStrict(rawParams.currentAge ?? 73);
  const hasBirthYear = rawParams.ownerBirthYear !== undefined && rawParams.ownerBirthYear !== null && String(rawParams.ownerBirthYear).trim() !== '';
  const birthYear = hasBirthYear
    ? parseStrict(rawParams.ownerBirthYear)
    : (Number.isInteger(age) ? taxYear - age : NaN);
  const annualReturn = parseStrict(rawParams.annualReturn ?? 5.0);
  const taxRate = parseStrict(rawParams.taxRate ?? 22);
  const beneficiaryRule = rawParams.beneficiaryRule || 'table_iii';

  if (beneficiaryRule === 'spouse_over_10_younger') {
    return deepFreeze({
      valid: false,
      supported: false,
      code: 'unsupported_table_ii_spouse',
      taxYear,
      errors: [{
        field: 'beneficiaryRule',
        code: 'unsupported_table_ii_spouse',
        message: 'When your sole primary beneficiary for the entire year is a spouse more than 10 years younger, RMDs use IRS Pub 590-B Table II (Joint Life and Last Survivor Expectancy), producing a smaller required withdrawal than Table III.'
      }]
    });
  }
  if (beneficiaryRule === 'inherited_ira') {
    return deepFreeze({
      valid: false,
      supported: false,
      code: 'unsupported_inherited_rmd',
      taxYear,
      errors: [{
        field: 'beneficiaryRule',
        code: 'unsupported_inherited_rmd',
        message: 'Inherited IRAs follow IRS Pub 590-B Table I and SECURE Act 10-year/EDB rules — switch to the Inherited IRA tab.'
      }]
    });
  }

  if (!Number.isFinite(bal) || bal < 0 || bal > 50000000) {
    errors.push({ field: 'priorBalance', code: 'invalid_balance', message: 'Prior Dec 31 balance must be between $0 and $50,000,000.' });
  }
  if (!Number.isFinite(age) || !Number.isInteger(age) || age < 50 || age > 120) {
    errors.push({ field: 'currentAge', code: 'invalid_age', message: 'Current age must be a whole number between 50 and 120.' });
  }
  if (!Number.isFinite(annualReturn) || annualReturn < -30 || annualReturn > 20) {
    errors.push({ field: 'annualReturn', code: 'invalid_return', message: 'Expected annual return must be between -30% and 20%.' });
  }
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 55) {
    errors.push({ field: 'taxRate', code: 'invalid_tax_rate', message: 'Estimated combined tax rate must be between 0% and 55%.' });
  }
  if (hasBirthYear && (!Number.isFinite(birthYear) || !Number.isInteger(birthYear) || birthYear < 1900 || birthYear > 2027)) {
    errors.push({ field: 'ownerBirthYear', code: 'invalid_birth_year', message: 'Birth year must be a whole number between 1900 and 2027.' });
  } else if (hasBirthYear && Number.isInteger(birthYear) && Number.isInteger(age) && Math.abs((taxYear - birthYear) - age) > 1) {
    errors.push({
      field: 'ownerBirthYear',
      code: 'age_birth_year_mismatch',
      message: `Birth year ${birthYear} implies age ${taxYear - birthYear - 1}–${taxYear - birthYear} in ${taxYear}, which does not match entered age ${age}.`
    });
  }

  if (errors.length === 0 && Number.isInteger(birthYear) && Number.isInteger(age)) {
    const cohort = getApplicableRmdAge(birthYear);
    if (cohort && age < Math.ceil(cohort.rmdAge)) {
      return deepFreeze({
        valid: false,
        supported: false,
        code: 'rmd_not_yet_required',
        taxYear,
        applicableRmdAge: cohort.rmdAge,
        birthYear,
        errors: [{
          field: 'currentAge',
          code: 'rmd_not_yet_required',
          message: `For birth year ${birthYear} (${cohort.cohortLabel}), mandatory owner RMDs do not begin until age ${cohort.rmdAgeLabel} (${cohort.ruleCitation}). No RMD is required at age ${age}.`
        }]
      });
    }
  }

  return deepFreeze({
    valid: errors.length === 0,
    supported: true,
    code: errors.length === 0 ? 'ok' : 'invalid_input',
    taxYear,
    errors
  });
}

export function runRmdSimulation(rawParams = {}) {
  const taxYear = validateTaxYear(rawParams.taxYear) ? Number(rawParams.taxYear) : TAX_YEAR;
  const priorBalance = Math.max(0, parseFinite(rawParams.priorBalance, 500000));
  const currentAge = Math.max(72, Math.min(120, Math.round(parseFinite(rawParams.currentAge, 73))));
  const ownerBirthYear = Number.isInteger(parseFinite(rawParams.ownerBirthYear, NaN))
    ? Math.round(parseFinite(rawParams.ownerBirthYear, taxYear - currentAge))
    : taxYear - currentAge;
  const annualReturn = Math.max(-30, Math.min(30, parseFinite(rawParams.annualReturn, 5.0)));
  const taxRate = Math.max(0, Math.min(55, parseFinite(rawParams.taxRate, 22)));

  const cohort = getApplicableRmdAge(ownerBirthYear) || { rmdAge: 73, rmdAgeLabel: '73' };
  const isFirstRmdYear = currentAge === Math.ceil(cohort.rmdAge);
  const firstDistributionDeadline = isFirstRmdYear
    ? `April 1, ${taxYear + 1}`
    : `December 31, ${taxYear}`;
  const deadlineNote = isFirstRmdYear
    ? `First RMD may be delayed until April 1, ${taxYear + 1} (your RBD), though deferring past Dec 31, ${taxYear} requires taking two taxable RMDs in ${taxYear + 1}.`
    : `Annual deadline is December 31, ${taxYear}.`;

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
      calendarYear: taxYear + y - 1,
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

  return deepFreeze({
    taxYear,
    ownerBirthYear,
    applicableRmdAge: cohort.rmdAge,
    isFirstRmdYear,
    firstDistributionDeadline,
    deadlineNote,
    params: { taxYear, priorBalance, currentAge, ownerBirthYear, annualReturn, taxRate },
    year1: schedule[0],
    totalRmd,
    totalTax,
    totalNet: totalRmd - totalTax,
    schedule
  });
}

// =========================================================================
// COMPARISON, VALIDATION, PROVENANCE & SANITIZED CSV EXPORT HELPERS
// =========================================================================

export const DEFAULT_INHERITED_PARAMS = deepFreeze({
  taxYear: TAX_YEAR,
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
  incomeGrowthRate: 2.5,
  discountRate: 3.0,
  reinvestTaxDragRate: 15.0
});

export const ALTERNATIVE_DEFINITIONS = deepFreeze({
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
});

const OPTIMIZED_META = deepFreeze({
  key: 3,
  id: 'bracket-smoothing',
  name: 'Tax-bracket smoothing',
  shortName: 'Bracket smoothing',
  ruleSummary: 'Solves for a level annual federal taxable-income ceiling across Years 1–10 while meeting every mandatory Table I RMD floor and depleting the account to $0 by December 31 of Year 10.'
});

export function validateInheritedAssumptions(rawParams = {}) {
  const taxYear = rawParams.taxYear === undefined ? TAX_YEAR : Number(rawParams.taxYear);
  const yearValid = validateTaxYear(taxYear);
  const cfg = getTaxYearConfig(yearValid ? taxYear : TAX_YEAR);

  const scope = classifyInheritedScenario({
    accountType: rawParams.accountType ?? DEFAULT_INHERITED_PARAMS.accountType,
    beneficiaryClass: rawParams.beneficiaryClass ?? DEFAULT_INHERITED_PARAMS.beneficiaryClass,
    ownerDeathYear: rawParams.ownerDeathYear ?? DEFAULT_INHERITED_PARAMS.ownerDeathYear,
    diedAfterRBD: rawParams.diedAfterRBD ?? DEFAULT_INHERITED_PARAMS.diedAfterRBD,
    taxYear: yearValid ? taxYear : TAX_YEAR
  });

  const errors = [];
  if (!yearValid) {
    errors.push({ field: 'taxYear', code: 'invalid_tax_year', message: 'Select a supported tax year (2026 or 2027).' });
  }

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
  if (rawParams.discountRate !== undefined) {
    const dr = parseStrict(rawParams.discountRate);
    if (!Number.isFinite(dr) || dr < 0 || dr > 20) {
      errors.push({ field: 'discountRate', code: 'invalid_discount_rate', message: 'Present-value discount rate must be between 0% and 20%.' });
    }
  }
  if (rawParams.reinvestTaxDragRate !== undefined) {
    const rd = parseStrict(rawParams.reinvestTaxDragRate);
    if (!Number.isFinite(rd) || rd < 0 || rd > 37) {
      errors.push({ field: 'reinvestTaxDragRate', code: 'invalid_reinvest_drag', message: 'Reinvestment tax drag rate must be between 0% and 37%.' });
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
    const dy = validateOwnerDeathYear(rawParams.ownerDeathYear, cfg.maxSupportedDeathYear);
    if (!dy.valid) {
      errors.push({ field: 'ownerDeathYear', code: dy.code, message: dy.message });
    }
  }

  return deepFreeze({
    valid: scope.supported && errors.length === 0,
    supported: scope.supported,
    scope,
    errors
  });
}

function fmtUsdPlain(val) {
  const n = Math.round(Number(val));
  return `${n < 0 ? '-$' : '$'}${Math.abs(n).toLocaleString('en-US')}`;
}

function fmtPctPlain(val, digits = 1) {
  return `${Number(val).toFixed(digits)}%`;
}

export function describeModifiedInputs(rawParams = {}, defaults = DEFAULT_INHERITED_PARAMS) {
  const changes = [];
  const p = { ...defaults, ...rawParams };
  const numChanged = (a, b) => Math.abs(parseFinite(a, b) - b) > 1e-9;

  if (Number(p.taxYear) !== Number(defaults.taxYear)) {
    changes.push({ field: 'taxYear', label: 'Tax year rules', currentDisplay: String(p.taxYear), defaultDisplay: String(defaults.taxYear) });
  }
  if (numChanged(p.balance, defaults.balance)) {
    changes.push({ field: 'balance', label: 'Starting balance', currentDisplay: fmtUsdPlain(parseFinite(p.balance, defaults.balance)), defaultDisplay: fmtUsdPlain(defaults.balance) });
  }
  if (numChanged(p.baseIncome, defaults.baseIncome)) {
    changes.push({ field: 'baseIncome', label: 'Annual non-IRA income', currentDisplay: fmtUsdPlain(parseFinite(p.baseIncome, defaults.baseIncome)), defaultDisplay: fmtUsdPlain(defaults.baseIncome) });
  }
  if (p.incomeType !== defaults.incomeType) {
    changes.push({ field: 'incomeType', label: 'Income basis', currentDisplay: p.incomeType === 'taxable' ? 'Taxable income' : 'Gross income', defaultDisplay: defaults.incomeType === 'taxable' ? 'Taxable income' : 'Gross income' });
  }
  if (p.filingStatus !== defaults.filingStatus) {
    changes.push({ field: 'filingStatus', label: 'Filing status', currentDisplay: FILING_STATUS_LABELS[p.filingStatus] || p.filingStatus, defaultDisplay: FILING_STATUS_LABELS[defaults.filingStatus] || defaults.filingStatus });
  }
  if (Boolean(p.diedAfterRBD) !== Boolean(defaults.diedAfterRBD)) {
    changes.push({ field: 'diedAfterRBD', label: 'Owner RBD status', currentDisplay: p.diedAfterRBD ? 'On/after RBD (annual RMDs)' : 'Before RBD (no Years 1–9 RMDs)', defaultDisplay: defaults.diedAfterRBD ? 'On/after RBD (annual RMDs)' : 'Before RBD (no Years 1–9 RMDs)' });
  }
  const dyVal = String(p.ownerDeathYear).trim();
  if (dyVal !== String(defaults.ownerDeathYear)) {
    changes.push({ field: 'ownerDeathYear', label: 'Owner year of death', currentDisplay: dyVal, defaultDisplay: String(defaults.ownerDeathYear) });
  }
  if (numChanged(p.annualGrowthRate, defaults.annualGrowthRate)) {
    changes.push({ field: 'annualGrowthRate', label: 'Expected annual return', currentDisplay: fmtPctPlain(parseFinite(p.annualGrowthRate, defaults.annualGrowthRate), 1), defaultDisplay: fmtPctPlain(defaults.annualGrowthRate, 1) });
  }
  if (p.stateRateKey !== defaults.stateRateKey || (p.stateRateKey === 'CUSTOM' && numChanged(p.customStateRate, defaults.customStateRate))) {
    const curLabel = p.stateRateKey === 'CUSTOM'
      ? `Custom (${fmtPctPlain(parseFinite(p.customStateRate, 0), 1)})`
      : (STATE_TAX_LABELS[p.stateRateKey] || p.stateRateKey);
    changes.push({ field: 'stateRateKey', label: 'State income tax', currentDisplay: curLabel, defaultDisplay: STATE_TAX_LABELS[defaults.stateRateKey] || defaults.stateRateKey });
  }
  if (Math.round(parseFinite(p.beneficiaryAge, defaults.beneficiaryAge)) !== defaults.beneficiaryAge) {
    changes.push({ field: 'beneficiaryAge', label: 'Beneficiary age (Yr 1)', currentDisplay: `Age ${Math.round(parseFinite(p.beneficiaryAge, defaults.beneficiaryAge))}`, defaultDisplay: `Age ${defaults.beneficiaryAge}` });
  }
  if (numChanged(p.incomeGrowthRate, defaults.incomeGrowthRate)) {
    changes.push({ field: 'incomeGrowthRate', label: 'Annual income growth', currentDisplay: fmtPctPlain(parseFinite(p.incomeGrowthRate, defaults.incomeGrowthRate), 1), defaultDisplay: fmtPctPlain(defaults.incomeGrowthRate, 1) });
  }
  if (numChanged(p.discountRate, defaults.discountRate)) {
    changes.push({ field: 'discountRate', label: 'PV discount rate', currentDisplay: fmtPctPlain(parseFinite(p.discountRate, defaults.discountRate), 1), defaultDisplay: fmtPctPlain(defaults.discountRate, 1) });
  }
  if (numChanged(p.reinvestTaxDragRate, defaults.reinvestTaxDragRate)) {
    changes.push({ field: 'reinvestTaxDragRate', label: 'Reinvestment tax drag', currentDisplay: fmtPctPlain(parseFinite(p.reinvestTaxDragRate, defaults.reinvestTaxDragRate), 1), defaultDisplay: fmtPctPlain(defaults.reinvestTaxDragRate, 1) });
  }
  return deepFreeze(changes);
}

/**
 * Build an immutable aligned side-by-side comparison from a frozen simulation result.
 */
export function buildScenarioComparison(simResult, alternativeKey = 1) {
  const altKey = alternativeKey === 2 ? 2 : 1;
  const opt = simResult.scenario3;
  const alt = altKey === 2 ? simResult.scenario2 : simResult.scenario1;
  const altMeta = ALTERNATIVE_DEFINITIONS[altKey];
  const cfg = simResult.taxYearConfig || getTaxYearConfig(simResult.taxYear || TAX_YEAR);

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
      optNetDistribution: o.netDistribution,
      optEffectiveRate: o.effectiveRate,
      optTopBracket: o.topBracket,
      altFederalTax: a.federalTax,
      altStateTax: a.stateTax,
      altTax: a.taxes,
      altNetDistribution: a.netDistribution,
      altEffectiveRate: a.effectiveRate,
      altTopBracket: a.topBracket,
      taxDiff: o.taxes - a.taxes,
      netDiff: o.netDistribution - a.netDistribution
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
    optPresentValueNet: opt.presentValueNet,
    altPresentValueNet: alt.presentValueNet,
    presentValueDiff: opt.presentValueNet - alt.presentValueNet,
    optReinvestedTerminal: opt.reinvestedTerminalNet,
    altReinvestedTerminal: alt.reinvestedTerminalNet,
    reinvestedTerminalDiff: opt.reinvestedTerminalNet - alt.reinvestedTerminalNet,
    afterTaxReinvestRatePct: opt.afterTaxReinvestRatePct,
    optEffectiveRate: opt.effectiveRate,
    altEffectiveRate: alt.effectiveRate,
    effectiveRateDiff: opt.effectiveRate - alt.effectiveRate,
    optYear10Tax: opt.year10Tax,
    altYear10Tax: alt.year10Tax,
    year10TaxDiff: opt.year10Tax - alt.year10Tax,
    finalYearOptBalance: rows[rows.length - 1].optEndBalance,
    finalYearAltBalance: rows[rows.length - 1].altEndBalance
  };

  return deepFreeze({
    taxYear: cfg.taxYear,
    taxYearConfig: cfg,
    projectionMode: 'frozen_brackets',
    sharedAssumptions: {
      ...simResult.params,
      stateRate: simResult.stateRate,
      stdDeduction: simResult.stdDeduction,
      year1TaxableBase: simResult.year1TaxableBase,
      firstDistributionYear: simResult.firstDistributionYear,
      finalDeadlineYear: simResult.finalDeadlineYear,
      finalDeadlineDate: simResult.finalDeadlineDate,
      discountRate: simResult.params.discountRate,
      reinvestTaxDragRate: simResult.params.reinvestTaxDragRate
    },
    optimizedMeta: OPTIMIZED_META,
    alternativeMeta: altMeta,
    alternativeKey: altKey,
    rows,
    totals
  });
}

/**
 * RFC-4180 CSV cell sanitizer with spreadsheet formula-injection neutralization.
 * Valid signed numeric strings (e.g. "-52555.00") remain numeric; non-numeric strings
 * beginning with =, +, -, @, tab, or CR are prefixed with a single quote.
 */
export function sanitizeCsvCell(value) {
  let str = String(value ?? '');
  if (!/^[-+]?\d+(\.\d+)?$/.test(str) && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvMoney(value) {
  return roundCents(value).toFixed(2);
}

/**
 * Pure sanitized RFC-4180 CSV export of the 2-scenario inherited-IRA comparison.
 */
export function buildComparisonCsv(simResult, alternativeKey = 1, options = {}) {
  const comp = buildScenarioComparison(simResult, alternativeKey);
  const a = comp.sharedAssumptions;
  const cfg = comp.taxYearConfig;
  const includeTimeAdjusted = Boolean(options.includeTimeAdjusted);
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
    ['Tax Brackets Authority', `${cfg.bracketsSource} (released ${cfg.bracketsReleaseDate})`],
    ['Projection Method', `Frozen Tax Year ${comp.taxYear} statutory brackets (no future inflation indexing)`],
    ['Official Sources', `${cfg.bracketsSource}; ${cfg.limitsSource}; IRC Sec. 401(a)(9)(C) & (H); 26 CFR 1.401(a)(9)-1 to -9 (T.D. 10001, July 19, 2024); IRS Pub 590-B Table I; IRS Notices 2022-53, 2023-54, 2024-35`],
    ['Supported Scope', `Inherited Traditional IRA, Non-Eligible Designated Beneficiary (NEDB), Owner Death 2020-${cfg.maxSupportedDeathYear}`],
    ['Starting Balance ($)', csvMoney(a.balance)],
    ['Owner Year of Death', String(a.ownerDeathYear)],
    ['Final Depletion Deadline', a.finalDeadlineDate],
    ['Owner RBD Status', a.diedAfterRBD ? 'On or after RBD (April 1 following cohort RMD age 70.5/72/73/75; annual Table I RMDs required)' : 'Before RBD (no Years 1-9 RMDs required)'],
    ['Beneficiary Age (Year 1)', String(a.beneficiaryAge)],
    ['Filing Status', FILING_STATUS_LABELS[a.filingStatus] || a.filingStatus],
    ['Annual Non-IRA Income ($)', csvMoney(a.baseIncome)],
    ['Income Basis', a.incomeType === 'gross' ? `Gross income (${comp.taxYear} standard deduction applied)` : 'Taxable income (no additional standard deduction)'],
    [`${comp.taxYear} Standard Deduction Applied ($)`, csvMoney(a.stdDeduction)],
    ['Annual Income Growth (%)', roundCents(a.incomeGrowthRate).toFixed(2)],
    ['Expected Annual Return (%)', roundCents(a.annualGrowthRate).toFixed(2)],
    ['State Tax Selection', stateLabel],
    ['Modeled State Tax Rate (%)', roundCents(a.stateRate * 100).toFixed(2)],
    ['Modified Inputs vs Defaults', modifiedSummary],
    ['Optimized Strategy', `${comp.optimizedMeta.name} — ${comp.optimizedMeta.ruleSummary}`],
    ['Compared Alternative Strategy', `${comp.alternativeMeta.name} — ${comp.alternativeMeta.ruleSummary}`]
  ];

  if (includeTimeAdjusted) {
    lines.push(['PV Discount Rate (%)', roundCents(a.discountRate).toFixed(2)]);
    lines.push(['Reinvestment Tax Drag (%)', roundCents(a.reinvestTaxDragRate).toFixed(2)]);
    lines.push(['After-Tax Reinvestment Return (%)', roundCents(comp.totals.afterTaxReinvestRatePct).toFixed(2)]);
  }

  lines.push([]);
  lines.push([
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
  ]);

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
  const altSc = comp.alternativeKey === 2 ? simResult.scenario2 : simResult.scenario1;
  lines.push([
    '10-Year Totals',
    `${a.firstDistributionYear}-${a.finalDeadlineYear}`,
    '', '', '',
    csvMoney(a.balance),
    csvMoney(t.optTotalGrowth),
    csvMoney(t.optTotalWithdrawn),
    csvMoney(simResult.scenario3.totalFederalTax),
    csvMoney(simResult.scenario3.totalStateTax),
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
    '', '', '', '', '', '', '', '', '',
    csvMoney(t.optNetAfterTax),
    '', '', '', '', '', '', '',
    csvMoney(t.altNetAfterTax),
    '', '', '', '',
    csvMoney(t.netAfterTaxDiff)
  ]);

  if (includeTimeAdjusted) {
    lines.push([
      `Present Value of Net Proceeds (${roundCents(a.discountRate).toFixed(1)}% discount)`,
      '', '', '', '', '', '', '', '', '',
      csvMoney(t.optPresentValueNet),
      '', '', '', '', '', '', '',
      csvMoney(t.altPresentValueNet),
      '', '', '', '',
      csvMoney(t.presentValueDiff)
    ]);
    lines.push([
      `Reinvested Year-10 Net Wealth (${roundCents(t.afterTaxReinvestRatePct).toFixed(2)}% after-tax)`,
      '', '', '', '', '', '', '', '', '',
      csvMoney(t.optReinvestedTerminal),
      '', '', '', '', '', '', '',
      csvMoney(t.altReinvestedTerminal),
      '', '', '', '',
      csvMoney(t.reinvestedTerminalDiff)
    ]);
  }

  return lines.map(row => row.map(sanitizeCsvCell).join(',')).join('\r\n') + '\r\n';
}

// =========================================================================
// GUIDED SETUP, LOCALE FORMATTERS, EXACT 10-YEAR AGE GAP & IMMUTABLE CONTRACT
// =========================================================================

export const CONTRACT_VERSION = '2.0.0';

/**
 * Shared typed scenario schema — single source of truth for validation bounds,
 * integer enforcement, units, and UI input constraints across all 3 calculators.
 */
export const SCENARIO_SCHEMAS = deepFreeze({
  inherited: {
    balance: { type: 'number', unit: 'USD', min: 0, max: 50000000, integer: false },
    baseIncome: { type: 'number', unit: 'USD', min: 0, max: 10000000, integer: false },
    annualGrowthRate: { type: 'number', unit: '%', min: -30, max: 20, integer: false },
    incomeGrowthRate: { type: 'number', unit: '%', min: 0, max: 15, integer: false },
    discountRate: { type: 'number', unit: '%', min: 0, max: 20, integer: false },
    reinvestTaxDragRate: { type: 'number', unit: '%', min: 0, max: 37, integer: false },
    customStateRate: { type: 'number', unit: '%', min: 0, max: 20, integer: false },
    beneficiaryAge: { type: 'integer', unit: 'years', min: 0, max: 120, integer: true },
    ownerDeathYear: { type: 'integer', unit: 'calendar year', min: 2020, maxByTaxYear: true, integer: true }
  },
  rothVsTrad: {
    currentBalance: { type: 'number', unit: 'USD', min: 0, max: 50000000, integer: false },
    annualContribution: { type: 'number', unit: 'USD', min: 0, maxByAgeAndYear: true, integer: false },
    currentAge: { type: 'integer', unit: 'years', min: 18, max: 85, integer: true },
    retirementAge: { type: 'integer', unit: 'years', min: 19, max: 95, integer: true },
    annualReturn: { type: 'number', unit: '%', min: -30, max: 20, integer: false },
    currentTaxRate: { type: 'number', unit: '%', min: 0, max: 50, integer: false },
    retirementTaxRate: { type: 'number', unit: '%', min: 0, max: 50, integer: false },
    stateTaxRate: { type: 'number', unit: '%', min: 0, max: 20, integer: false },
    magi: { type: 'number', unit: 'USD', min: 0, max: 10000000, integer: false, optional: true }
  },
  rmd: {
    priorBalance: { type: 'number', unit: 'USD', min: 0, max: 50000000, integer: false },
    currentAge: { type: 'integer', unit: 'years', min: 50, max: 120, integer: true },
    ownerBirthYear: { type: 'integer', unit: 'calendar year', min: 1900, max: 2027, integer: true },
    annualReturn: { type: 'number', unit: '%', min: -30, max: 20, integer: false },
    taxRate: { type: 'number', unit: '%', min: 0, max: 55, integer: false }
  }
});

/**
 * Explicit rounding & precision disclosure rendered directly from every immutable contract.
 */
export const ROUNDING_DISCLOSURE = deepFreeze({
  internalPrecision: 'IEEE-754 floating-point; cent-normalized via roundCents() (epsilon-protected, -0 normalized to $0)',
  displayRounding: 'Whole dollars on screen (displayed row sums may differ by ±$1–$3 from unrounded totals)',
  exportRounding: 'Rounded to nearest cent ($0.01) in CSV exports',
  summaryText: 'Rounding: Internal math retains unrounded precision; on-screen tables and KPIs round to whole dollars (summed columns may differ by ±$1–$3). CSV exports retain $0.01 precision.'
});

/**
 * Verified authoritative IRS sources with effective years and canonical URLs.
 */
export const VERIFIED_IRS_SOURCES = deepFreeze([
  {
    id: 'pub-590b',
    title: 'IRS Publication 590-B — Distributions from Individual Retirement Arrangements (Tables I–III)',
    effectiveYear: '2022+ (life expectancy tables); ongoing',
    url: 'https://www.irs.gov/publications/p590b'
  },
  {
    id: 'td-10001',
    title: 'Treasury Decision T.D. 10001 — Final RMD Regulations (26 CFR §§ 1.401(a)(9)-1 to -9; July 19, 2024)',
    effectiveYear: 'Distribution calendar years 2025+',
    url: 'https://www.irs.gov/publications/p590b'
  },
  {
    id: 'prop-reg-1959',
    title: 'IRS Proposed Regs REG-103529-23 / § 1.401(a)(9)-2(b)(2)(v) (birth year 1959 RMD age 73; 1960+ age 75)',
    effectiveYear: '2024 proposed / 2033 (age 75 cohort)',
    url: 'https://www.irs.gov/retirement-plans/retirement-plan-and-ira-required-minimum-distributions-faqs'
  },
  {
    id: 'notices-2022-2024',
    title: 'IRS Notices 2022-53, 2023-54 & 2024-35 (transitional post-RBD inherited IRA RMD penalty relief)',
    effectiveYear: 'Distribution calendar years 2021–2024',
    url: 'https://www.irs.gov/forms-pubs/about-form-5329'
  },
  {
    id: 'rev-proc-2025-32',
    title: 'IRS Rev. Proc. 2025-32 — Tax Year 2026 Federal Income Tax Brackets & Standard Deductions (Oct 9, 2025)',
    effectiveYear: 'Tax Year 2026',
    url: 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf'
  },
  {
    id: 'notice-2025-67',
    title: 'IRS Notice 2025-67 (IR-2025-111) — 2026 IRA Contribution Limits & MAGI Phase-Outs (Nov 13, 2025)',
    effectiveYear: 'Tax Year 2026',
    url: 'https://www.irs.gov/pub/irs-drop/n-25-67.pdf'
  },
  {
    id: 'rev-proc-2026-35',
    title: 'IRS Rev. Proc. 2026-35 (IR-2026-133) — Tax Year 2027 Federal Income Tax Brackets & Standard Deductions (Nov 5, 2026)',
    effectiveYear: 'Tax Year 2027',
    url: 'https://www.irs.gov/pub/irs-drop/rp-26-35.pdf'
  },
  {
    id: 'notice-2026-66',
    title: 'IRS Notice 2026-66 (IR-2026-136) — 2027 IRA Contribution Limits & MAGI Phase-Outs (Nov 12, 2026)',
    effectiveYear: 'Tax Year 2027',
    url: 'https://www.irs.gov/pub/irs-drop/n-26-66.pdf'
  }
]);

export const ACCOUNT_TYPES = deepFreeze({
  traditional_inherited: {
    id: 'traditional_inherited',
    label: 'Inherited Traditional IRA (pre-tax)',
    supported: true,
    uncertain: false,
    description: 'Traditional, SEP, or SIMPLE IRA inherited from a deceased owner (ordinary income tax on distributions).',
    authority: 'IRC § 408; IRC § 401(a)(9)(H); IRS Pub 590-B.'
  },
  roth_inherited: {
    id: 'roth_inherited',
    label: 'Inherited Roth IRA (after-tax / tax-free)',
    supported: false,
    uncertain: false,
    description: 'Qualified withdrawals are generally federal income tax-free with no annual RMDs in Years 1–9 (owner deemed died before RBD).',
    authority: 'IRC § 408A(c)(4); 26 CFR § 1.401(a)(9)-5 (T.D. 10001).'
  },
  unknown: {
    id: 'unknown',
    label: 'Not sure (Traditional vs. Roth)',
    supported: false,
    uncertain: true,
    description: 'Account tax type must be confirmed on the custodian title or Form 5498 (Box 1 vs. Box 10) before tax projections are reliable.',
    authority: 'IRS Form 5498 & Publication 590-B.'
  }
});

export const BENEFICIARY_CATEGORIES = deepFreeze({
  non_eligible_designated_beneficiary: {
    id: 'non_eligible_designated_beneficiary',
    label: 'Non-spouse adult child / other individual (Non-Eligible Designated Beneficiary)',
    shortLabel: 'Non-eligible designated beneficiary (NEDB)',
    supported: true,
    uncertain: false,
    title: 'Supported SECURE Act 10-year rule',
    reason: 'Individual beneficiary who is not a surviving spouse, minor child of the owner, disabled/chronically ill, or within 10 years of the owner’s exact birth date.',
    authority: 'IRC § 401(a)(9)(H); 26 CFR §§ 1.401(a)(9)-4 & -5 (T.D. 10001, effective 2025+).'
  },
  surviving_spouse: {
    id: 'surviving_spouse',
    label: 'Surviving spouse',
    shortLabel: 'Surviving spouse',
    supported: false,
    uncertain: false,
    title: 'Surviving spouse rules are outside this 10-year optimizer',
    reason: 'Surviving spouses may roll over the IRA into their own IRA, delay distributions until the deceased spouse would have reached RBD, or elect SECURE 2.0 § 327 Table III treatment.',
    authority: 'IRC § 401(a)(9)(B)(iv); SECURE 2.0 Act § 327; IRS Pub 590-B.'
  },
  minor_child_of_owner: {
    id: 'minor_child_of_owner',
    label: 'Minor child of the original owner (under age 21)',
    shortLabel: 'Minor child of owner (EDB)',
    supported: false,
    uncertain: false,
    title: 'Minor child EDB stretch rules are not modeled',
    reason: 'Only the original owner’s minor child (not a grandchild) qualifies for EDB stretch RMDs until age 21, after which the 10-year full-depletion clock begins (final depletion at age 31).',
    authority: 'IRC § 401(a)(9)(E)(ii)(II); 26 CFR § 1.401(a)(9)-4(e)(3) (T.D. 10001).'
  },
  disabled_or_chronically_ill: {
    id: 'disabled_or_chronically_ill',
    label: 'Disabled or chronically ill individual (EDB)',
    shortLabel: 'Disabled / chronically ill (EDB)',
    supported: false,
    uncertain: false,
    title: 'Disabled / chronically ill EDB stretch rules are not modeled',
    reason: 'Individuals meeting strict IRS disability (§ 72(m)(7)) or chronic illness (§ 7702B(c)(2)) definitions as of the owner’s death generally qualify for lifetime stretch RMDs (with custodian documentation requirements).',
    authority: 'IRC § 401(a)(9)(E)(ii)(III)–(IV); 26 CFR § 1.401(a)(9)-4(e)(4)–(6).'
  },
  not_more_than_10_years_younger: {
    id: 'not_more_than_10_years_younger',
    label: 'Older, same age, or not more than 10 years younger than owner (EDB)',
    shortLabel: '≤ 10 years younger (EDB)',
    supported: false,
    uncertain: false,
    title: '≤ 10-years-younger EDB stretch rules are not modeled',
    reason: 'Under T.D. 10001, an individual born on or before the exact 10-year anniversary of the owner’s birth date qualifies for lifetime stretch RMDs rather than the mandatory 10-year clock.',
    authority: 'IRC § 401(a)(9)(E)(ii)(V); 26 CFR § 1.401(a)(9)-4(e)(7) (T.D. 10001).'
  },
  eligible_designated_beneficiary: {
    id: 'eligible_designated_beneficiary',
    label: 'Eligible Designated Beneficiary (other / legacy EDB)',
    shortLabel: 'Eligible designated beneficiary (EDB)',
    supported: false,
    uncertain: false,
    title: 'Eligible Designated Beneficiary (EDB) stretch rules are not modeled',
    reason: 'EDBs (surviving spouse, minor child of owner, disabled/chronically ill, or ≤ 10 years younger by exact DOB) generally qualify for lifetime stretch RMDs outside the NEDB 10-year optimizer.',
    authority: 'IRC § 401(a)(9)(E)(ii); 26 CFR § 1.401(a)(9)-4 (T.D. 10001).'
  },
  non_designated_beneficiary: {
    id: 'non_designated_beneficiary',
    label: 'Estate, charity, or non-qualifying trust (Non-Designated Beneficiary)',
    shortLabel: 'Estate / charity / non-qualifying trust',
    supported: false,
    uncertain: false,
    title: 'Non-designated beneficiary rules are outside this optimizer',
    reason: 'Estates, charities, and non-see-through trusts follow the 5-year rule (pre-RBD death) or the decedent’s remaining ghost-life expectancy (post-RBD death), not the individual 10-year NEDB schedule.',
    authority: '26 CFR §§ 1.401(a)(9)-3 & -5 (T.D. 10001).'
  },
  unknown: {
    id: 'unknown',
    label: 'Not sure / need to verify beneficiary status',
    shortLabel: 'Unknown beneficiary category',
    supported: false,
    uncertain: true,
    title: 'Beneficiary category is uncertain',
    reason: 'Distribution rules differ drastically between surviving spouses, EDB lifetime stretch, 10-year NEDB, and 5-year/ghost-life entity rules. Confirm beneficiary designation and exact birth dates before relying on any projection.',
    authority: 'IRC § 401(a)(9)(E); 26 CFR § 1.401(a)(9)-4 (T.D. 10001).'
  }
});

export const DEATH_TIMING_OPTIONS = deepFreeze({
  known_2020_plus: { id: 'known_2020_plus', label: '2020 or later (known year)' },
  before_2020: { id: 'before_2020', label: '2019 or earlier (pre-SECURE Act)' },
  unknown: { id: 'unknown', label: 'Not sure of owner death year' }
});

/**
 * Parse a locale-formatted numeric string (allows "$", spaces, thousands commas).
 * Rejects malformed strings such as "250abc", "12.3.4", or empty strings -> NaN.
 */
export function parseLocaleNumber(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (raw === null || raw === undefined) return NaN;
  let str = String(raw).trim();
  if (str === '') return NaN;
  // Strip currency symbol, NBSP / thin spaces, regular spaces, and US thousands separators
  str = str.replace(/[$\u00A0\u202F\s]/g, '');
  if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(str)) {
    str = str.replace(/,/g, '');
  } else if (str.includes(',')) {
    return NaN;
  }
  if (!/^[-+]?(\d+(\.\d+)?|\.\d+)$/.test(str)) return NaN;
  const num = Number(str);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Locale-aware USD formatter with -0 normalized to $0.
 */
export function formatUsd(value, locale = 'en-US') {
  const rounded = Math.round(Number(value) || 0);
  const normalized = rounded === 0 ? 0 : rounded;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(normalized);
}

/**
 * Locale-aware signed USD formatter (+$1,234 / -$1,234 / $0).
 */
export function formatSignedUsd(value, locale = 'en-US') {
  const rounded = Math.round(Number(value) || 0);
  if (rounded === 0) return formatUsd(0, locale);
  const absFormatted = formatUsd(Math.abs(rounded), locale);
  return rounded > 0 ? `+${absFormatted}` : `-${absFormatted}`;
}

/**
 * Locale-aware percentage formatter (input is percentage points, e.g. 6.0 -> "6.0%").
 */
export function formatPercent(value, digits = 1, locale = 'en-US') {
  const n = Number(value);
  const safe = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format((safe === 0 ? 0 : safe) / 100);
}

/**
 * Check exact date-of-birth 10-year age-gap EDB rule (26 CFR § 1.401(a)(9)-4(e)(7), T.D. 10001).
 * Never infers eligibility from beneficiary age alone.
 * Regulatory example: owner DOB 1953-10-01 -> beneficiary DOB <= 1963-10-01 is within 10 years (EDB);
 * beneficiary DOB 1963-10-02 is > 10 years younger (NEDB).
 */
export function checkTenYearAgeGapEligibility({ ownerBirthDate, beneficiaryBirthDate } = {}) {
  const owner = parseIsoDate(ownerBirthDate);
  const ben = parseIsoDate(beneficiaryBirthDate);
  if (!owner) {
    return deepFreeze({
      valid: false,
      code: 'invalid_owner_birth_date',
      isWithinTenYears: null,
      cutoffDate: null,
      explanation: 'Enter a valid original owner birth date (YYYY-MM-DD).',
      citation: '26 CFR § 1.401(a)(9)-4(e)(7) (T.D. 10001)'
    });
  }
  if (!ben) {
    return deepFreeze({
      valid: false,
      code: 'invalid_beneficiary_birth_date',
      isWithinTenYears: null,
      cutoffDate: null,
      explanation: 'Enter a valid beneficiary birth date (YYYY-MM-DD).',
      citation: '26 CFR § 1.401(a)(9)-4(e)(7) (T.D. 10001)'
    });
  }

  const cutoffYear = owner.y + 10;
  const isLeapDay = owner.m === 2 && owner.d === 29;
  const targetIsLeapYear = (cutoffYear % 4 === 0 && cutoffYear % 100 !== 0) || (cutoffYear % 400 === 0);
  const cutoffDay = isLeapDay && !targetIsLeapYear ? 28 : owner.d;
  const pad2 = (n) => String(n).padStart(2, '0');
  const cutoffDate = `${cutoffYear}-${pad2(owner.m)}-${pad2(cutoffDay)}`;
  const isWithinTenYears = ben.iso <= cutoffDate;
  const leapNote = isLeapDay && !targetIsLeapYear
    ? ' (Owner was born on Feb 29; non-leap anniversary maps to Feb 28 — confirm edge cases with a CPA.)'
    : '';

  const explanation = isWithinTenYears
    ? `Beneficiary DOB (${ben.iso}) is on or before ${cutoffDate} (exact 10-year anniversary of owner DOB ${owner.iso}). Under 26 CFR § 1.401(a)(9)-4(e)(7), this beneficiary is NOT more than 10 years younger and may qualify as an Eligible Designated Beneficiary (lifetime stretch).${leapNote}`
    : `Beneficiary DOB (${ben.iso}) is after ${cutoffDate} (exact 10-year anniversary of owner DOB ${owner.iso}). Under 26 CFR § 1.401(a)(9)-4(e)(7), this beneficiary is more than 10 years younger (not an EDB by age gap alone; confirm other EDB categories such as spouse, minor child, disabled, or chronically ill).${leapNote}`;

  return deepFreeze({
    valid: true,
    code: isWithinTenYears ? 'edb_within_10_years' : 'nedb_over_10_years_younger',
    isWithinTenYears,
    cutoffDate,
    explanation,
    citation: '26 CFR § 1.401(a)(9)-4(e)(7) (T.D. 10001, effective 2025+)'
  });
}

function buildCalculationTrace(simResult, comp) {
  const cfg = comp.taxYearConfig;
  const a = comp.sharedAssumptions;
  const bracketsUrl = comp.taxYear === 2027
    ? 'https://www.irs.gov/pub/irs-drop/rp-26-35.pdf'
    : 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf';
  const rmdUrl = 'https://www.irs.gov/publications/p590b';
  const stdDedCitation = a.incomeType === 'gross'
    ? `${cfg.bracketsSource}: -${formatUsd(a.stdDeduction)} std. ded.`
    : 'User supplied taxable income base (no extra deduction)';
  const gInc = Math.max(0, a.incomeGrowthRate) / 100;

  return comp.rows.map((row, idx) => {
    const optSch = simResult.scenario3.schedule[idx];
    const altSc = comp.alternativeKey === 2 ? simResult.scenario2 : simResult.scenario1;
    const altSch = altSc.schedule[idx];
    const grossOrTaxableBase = Math.max(0, a.baseIncome) * Math.pow(1 + gInc, row.year - 1);
    const taxableBase = toTaxableBase(grossOrTaxableBase, a.filingStatus, a.incomeType, comp.taxYear);
    const rmdApplies = Boolean(a.diedAfterRBD && row.year < 10 && row.optStartBalance > 0);
    const rmdFormula = rmdApplies
      ? `${formatUsd(row.optStartBalance)} ÷ ${row.rmdDivisor.toFixed(1)} = ${formatUsd(row.minRMD)}`
      : (row.year === 10 ? 'Full depletion required by Dec 31' : '$0 (before RBD — no Y1–9 RMD)');

    return {
      year: row.year,
      calendarYear: row.calendarYear,
      age: row.age,
      startingBalance: row.optStartBalance,
      altStartingBalance: row.altStartBalance,
      growthRatePct: a.annualGrowthRate,
      growth: row.optGrowth,
      altGrowth: row.altGrowth,
      balanceBefore: optSch.balanceBefore,
      altBalanceBefore: altSch.balanceBefore,
      rmdApplies,
      rmdDivisor: row.rmdDivisor,
      minRMD: row.minRMD,
      rmdFormula,
      rmdCitation: rmdApplies
        ? `IRS Pub 590-B Table I (divisor ${row.rmdDivisor.toFixed(1)})`
        : (row.year === 10 ? 'IRC § 401(a)(9)(H) 10-yr deadline' : 'IRC § 401(a)(9)(H) pre-RBD'),
      rmdUrl,
      grossOrTaxableBase,
      stdDeduction: a.stdDeduction,
      taxableBase,
      stdDedCitation,
      bracketsSource: cfg.bracketsSource,
      bracketsUrl,
      optWithdrawal: row.optWithdrawal,
      optFederalTax: row.optFederalTax,
      optStateTax: row.optStateTax,
      optTotalTax: row.optTax,
      optTopBracket: row.optTopBracket,
      optNetDistribution: row.optNetDistribution,
      optEndingBalance: row.optEndBalance,
      altWithdrawal: row.altWithdrawal,
      altFederalTax: row.altFederalTax,
      altStateTax: row.altStateTax,
      altTotalTax: row.altTax,
      altTopBracket: row.altTopBracket,
      altNetDistribution: row.altNetDistribution,
      altEndingBalance: row.altEndBalance,
      taxDiff: row.taxDiff,
      netDiff: row.netDiff,
      penaltyReliefYear: row.penaltyReliefYear
    };
  });
}

/**
 * Single typed, immutable scenario & result contract shared across every UI surface,
 * table, chart, calculation trace, explanation, printable report, and CSV export.
 *
 * @typedef {Object} InheritedScenarioContract
 * @property {string} contractVersion
 * @property {'supported'|'unsupported'|'invalid'|'uncertain_blocked'|'uncertain_conditional'|'uncertain_dual_branch'} status
 * @property {boolean} hasProjections
 * @property {number} taxYear
 * @property {Object} uncertainty
 * @property {Object|null} branches
 * @property {'beforeRbd'|'afterRbd'|null} activeBranchKey
 * @property {Object|null} primaryResult
 * @property {Object|null} primaryComparison
 * @property {Array<Object>} calculationTrace
 * @property {Object} assumptionsSummary
 * @property {Array<Object>} sources
 * @property {Array<string>} limitations
 */
export function evaluateInheritedScenarioContract(rawInput = {}) {
  const taxYear = validateTaxYear(rawInput.taxYear) ? Number(rawInput.taxYear) : TAX_YEAR;
  const cfg = getTaxYearConfig(taxYear);
  const altKey = Number(rawInput.alternativeKey) === 2 ? 2 : 1;
  const includeTimeAdjusted = Boolean(rawInput.includeTimeAdjusted);
  const allowConditionalPreview = Boolean(rawInput.allowConditionalPreview);

  const accountType = rawInput.accountType ?? DEFAULT_INHERITED_PARAMS.accountType;
  const beneficiaryClass = rawInput.beneficiaryClass ?? DEFAULT_INHERITED_PARAMS.beneficiaryClass;
  const deathTiming = rawInput.deathTiming ?? (
    rawInput.ownerDeathYear !== undefined && parseLocaleNumber(rawInput.ownerDeathYear) < 2020
      ? 'before_2020'
      : 'known_2020_plus'
  );
  const rbdStatus = rawInput.rbdStatus ?? (
    rawInput.diedAfterRBD === undefined ? 'after' : (rawInput.diedAfterRBD ? 'after' : 'before')
  );
  const activeBranchChoice = rawInput.activeBranchKey === 'beforeRbd' ? 'beforeRbd' : 'afterRbd';

  const accountMeta = ACCOUNT_TYPES[accountType] || ACCOUNT_TYPES.unknown;
  const benMeta = BENEFICIARY_CATEGORIES[beneficiaryClass] || BENEFICIARY_CATEGORIES.unknown;

  const sources = [
    ...VERIFIED_IRS_SOURCES.filter(s => ['pub-590b', 'td-10001', 'prop-reg-1959', 'notices-2022-2024'].includes(s.id)),
    ...VERIFIED_IRS_SOURCES.filter(s => taxYear === 2027
      ? ['rev-proc-2026-35', 'notice-2026-66'].includes(s.id)
      : ['rev-proc-2025-32', 'notice-2025-67'].includes(s.id))
  ];

  const limitations = [
    'Educational mathematical illustration only — not personalized tax, legal, or investment advice.',
    'Projected taxes, estimated net proceeds, and assumed investment growth are not guaranteed.',
    `Uses frozen Tax Year ${taxYear} statutory brackets (${cfg.bracketsSource}) with no future inflation indexing.`,
    'Excludes itemized deductions, tax credits, AMT, Social Security provisional-income tax, Medicare IRMAA, 3.8% NIIT, Form 8606 basis, decedent ghost-life divisor overrides, unpaid year-of-death RMD sizing, local city taxes, and separate state estate/inheritance taxes.'
  ];

  const emptyBase = (status, reasonTitle, reasonMessage, authority, errors = [], uncertainty = null) => deepFreeze({
    contractVersion: CONTRACT_VERSION,
    status,
    hasProjections: false,
    taxYear,
    taxYearConfig: cfg,
    reasonTitle,
    reasonMessage,
    authority,
    errors,
    uncertainty: uncertainty || {
      hasUncertainty: false,
      blockingReasons: [],
      verificationSteps: [],
      dualRbdBranches: false
    },
    branches: null,
    activeBranchKey: null,
    alternativeKey: altKey,
    includeTimeAdjusted,
    primaryResult: null,
    primaryComparison: null,
    calculationTrace: [],
    assumptionsSummary: {
      ruleClassification: {
        accountType,
        accountLabel: accountMeta.label,
        beneficiaryClass,
        beneficiaryLabel: benMeta.shortLabel || benMeta.label,
        deathTiming,
        rbdStatus,
        taxYear,
        bracketsSource: cfg.bracketsSource,
        bracketsReleaseDate: cfg.bracketsReleaseDate
      },
      taxAssumptions: null,
      growthAssumptions: null,
      modifiedVsDefaults: []
    },
    roundingDisclosure: ROUNDING_DISCLOSURE,
    sources,
    limitations
  });

  // 1. Check explicit unsupported account / beneficiary / pre-2020 death
  if (accountType === 'roth_inherited') {
    return emptyBase(
      'unsupported',
      'Inherited Roth IRAs follow tax-free 10-year rules',
      accountMeta.description,
      `Authority: ${accountMeta.authority}`
    );
  }
  if (!benMeta.supported && !benMeta.uncertain) {
    return emptyBase(
      'unsupported',
      benMeta.title,
      benMeta.reason,
      `Authority: ${benMeta.authority}`
    );
  }
  if (deathTiming === 'before_2020') {
    return emptyBase(
      'unsupported',
      'Pre-SECURE Act death (2019 or earlier)',
      'Deaths on or before December 31, 2019 fall under pre-SECURE Act lifetime-stretch rules rather than the mandatory 10-year rule.',
      'Authority: Pre-SECURE Act IRC § 401(a)(9)(B)(iii).'
    );
  }

  // 2. Check optional exact DOB 10-year age-gap conflict & cross-field impossible dates
  const ownerDob = (rawInput.ownerBirthDate || '').trim();
  const benDob = (rawInput.beneficiaryBirthDate || '').trim();
  const ownerDeathDate = (rawInput.ownerDeathDate || '').trim();
  const parsedDeathYearNum = deathTiming === 'known_2020_plus' ? parseLocaleNumber(rawInput.ownerDeathYear) : NaN;
  const parsedBenAgeNum = rawInput.beneficiaryAge !== undefined ? parseLocaleNumber(rawInput.beneficiaryAge) : NaN;

  if (ownerDob && ownerDeathDate) {
    const rbdDateCheck = determineOwnerRbdStatus({ ownerBirthDate: ownerDob, ownerDeathDate });
    if (!rbdDateCheck.valid) {
      return emptyBase(
        'invalid',
        'Check owner birth & death dates',
        rbdDateCheck.message,
        '',
        [{ field: rbdDateCheck.code === 'death_before_birth' ? 'ownerDeathDate' : rbdDateCheck.code, code: rbdDateCheck.code, message: rbdDateCheck.message }]
      );
    }
    if (Number.isInteger(parsedDeathYearNum) && rbdDateCheck.ownerDeathYear !== parsedDeathYearNum) {
      const msg = `Owner death date (${ownerDeathDate}) does not match entered owner death year (${parsedDeathYearNum}).`;
      return emptyBase('invalid', 'Owner death date and year do not match', msg, '', [{ field: 'ownerDeathYear', code: 'death_year_date_mismatch', message: msg }]);
    }
  } else if (ownerDob && Number.isInteger(parsedDeathYearNum)) {
    const ownerDobParsed = parseIsoDate(ownerDob);
    if (ownerDobParsed && ownerDobParsed.y > parsedDeathYearNum) {
      const msg = `Owner birth date (${ownerDob}) cannot be after owner death year (${parsedDeathYearNum}).`;
      return emptyBase('invalid', 'Owner birth date is after death year', msg, '', [{ field: 'ownerDeathYear', code: 'owner_birth_after_death', message: msg }]);
    }
  }

  if (benDob && Number.isInteger(parsedDeathYearNum)) {
    const benDobParsed = parseIsoDate(benDob);
    if (benDobParsed) {
      if (benDobParsed.y > parsedDeathYearNum + 1) {
        const msg = `Beneficiary birth date (${benDob}) is after the first distribution year (${parsedDeathYearNum + 1}).`;
        return emptyBase('invalid', 'Check beneficiary birth date', msg, '', [{ field: 'beneficiaryBirthDate', code: 'beneficiary_born_after_distribution_year', message: msg }]);
      }
      if (Number.isInteger(parsedBenAgeNum)) {
        const expectedAge = (parsedDeathYearNum + 1) - benDobParsed.y;
        if (Math.abs(parsedBenAgeNum - expectedAge) > 1) {
          const msg = `Beneficiary birth date (${benDob}) implies age ${expectedAge - 1}–${expectedAge} in Year 1 (${parsedDeathYearNum + 1}), which conflicts with entered age ${parsedBenAgeNum}.`;
          return emptyBase('invalid', 'Beneficiary age conflicts with birth date', msg, '', [{ field: 'beneficiaryAge', code: 'beneficiary_age_dob_mismatch', message: msg }]);
        }
      }
    }
  }

  let ageGapCheck = null;
  if (ownerDob && benDob) {
    ageGapCheck = checkTenYearAgeGapEligibility({ ownerBirthDate: ownerDob, beneficiaryBirthDate: benDob });
    if (ageGapCheck.valid && ageGapCheck.isWithinTenYears && beneficiaryClass === 'non_eligible_designated_beneficiary') {
      return emptyBase(
        'unsupported',
        'Potential Eligible Designated Beneficiary (≤ 10 years younger)',
        `${ageGapCheck.explanation} Update Step 2 to "Older, same age, or not more than 10 years younger (EDB)" if you want to confirm stretch eligibility with a CPA or custodian.`,
        `Authority: ${ageGapCheck.citation}`
      );
    }
  }

  // 3. Check blocking uncertainty (account, beneficiary, or death timing unknown)
  const blockingReasons = [];
  const verificationSteps = [];
  if (accountType === 'unknown') {
    blockingReasons.push('Inherited account type (Traditional vs. Roth IRA) is unknown.');
    verificationSteps.push('Check the account title or prior-year Form 5498 (Box 1 = Traditional IRA; Box 10 = Roth IRA).');
  }
  if (beneficiaryClass === 'unknown') {
    blockingReasons.push('Beneficiary relationship/category (EDB vs. NEDB vs. spouse vs. entity) is unknown.');
    verificationSteps.push('Review the owner’s beneficiary designation form, exact dates of birth (owner & beneficiary), and any disability/chronic-illness certification.');
  }
  if (deathTiming === 'unknown') {
    blockingReasons.push('Original owner’s year of death (2019 or earlier vs. 2020 or later) is unknown.');
    verificationSteps.push('Confirm the exact date of death on the death certificate or Form 1099-R / custodian inheritance paperwork.');
  }

  if (blockingReasons.length > 0 && !allowConditionalPreview) {
    return emptyBase(
      'uncertain_blocked',
      'Additional information needed before projecting taxes',
      'Required rule inputs are marked "Not sure." Rather than silently guessing a tax rule, confirm the items below with your custodian or explicitly opt into a conditional Traditional-NEDB 10-year illustration.',
      'Authority: IRC § 401(a)(9); 26 CFR §§ 1.401(a)(9)-3 to -5 (T.D. 10001).',
      [],
      {
        hasUncertainty: true,
        blockingReasons,
        verificationSteps,
        dualRbdBranches: false,
        conditionalPreview: false
      }
    );
  }

  // 4. Parse & strictly validate numeric assumptions (locale-aware)
  const cleanedDeathYear = deathTiming === 'unknown' ? cfg.maxSupportedDeathYear - 1 : rawInput.ownerDeathYear;
  const numericChecks = {
    taxYear,
    accountType: 'traditional_inherited',
    beneficiaryClass: 'non_eligible_designated_beneficiary',
    balance: rawInput.balance !== undefined ? parseLocaleNumber(rawInput.balance) : DEFAULT_INHERITED_PARAMS.balance,
    baseIncome: rawInput.baseIncome !== undefined ? parseLocaleNumber(rawInput.baseIncome) : DEFAULT_INHERITED_PARAMS.baseIncome,
    annualGrowthRate: rawInput.annualGrowthRate !== undefined ? parseLocaleNumber(rawInput.annualGrowthRate) : DEFAULT_INHERITED_PARAMS.annualGrowthRate,
    incomeGrowthRate: rawInput.incomeGrowthRate !== undefined ? parseLocaleNumber(rawInput.incomeGrowthRate) : DEFAULT_INHERITED_PARAMS.incomeGrowthRate,
    discountRate: rawInput.discountRate !== undefined ? parseLocaleNumber(rawInput.discountRate) : DEFAULT_INHERITED_PARAMS.discountRate,
    reinvestTaxDragRate: rawInput.reinvestTaxDragRate !== undefined ? parseLocaleNumber(rawInput.reinvestTaxDragRate) : DEFAULT_INHERITED_PARAMS.reinvestTaxDragRate,
    beneficiaryAge: rawInput.beneficiaryAge !== undefined ? parseLocaleNumber(rawInput.beneficiaryAge) : DEFAULT_INHERITED_PARAMS.beneficiaryAge,
    filingStatus: rawInput.filingStatus ?? DEFAULT_INHERITED_PARAMS.filingStatus,
    incomeType: rawInput.incomeType ?? DEFAULT_INHERITED_PARAMS.incomeType,
    stateRateKey: rawInput.stateRateKey ?? DEFAULT_INHERITED_PARAMS.stateRateKey,
    customStateRate: rawInput.customStateRate !== undefined ? parseLocaleNumber(rawInput.customStateRate) : DEFAULT_INHERITED_PARAMS.customStateRate,
    ownerDeathYear: cleanedDeathYear
  };

  const validation = validateInheritedAssumptions(numericChecks);
  if (!validation.valid) {
    const scopeCode = validation.scope?.code;
    const isPreSecure = scopeCode === 'unsupported_pre_secure_act';
    const isFutureDeath = scopeCode === 'future_death_date';
    const isInvalidDate = scopeCode === 'invalid_date';
    if (isPreSecure) {
      return emptyBase(
        'unsupported',
        'Pre-SECURE Act death (2019 or earlier)',
        validation.scope.reason,
        'Authority: Pre-SECURE Act IRC § 401(a)(9)(B)(iii).',
        validation.errors
      );
    }
    if (isFutureDeath) {
      return emptyBase(
        'unsupported',
        `Death year exceeds selected Tax Year ${taxYear} rules`,
        `${validation.scope.reason} Switch to 2027 IRS rules (Rev. Proc. 2026-35) if death occurred in 2027, or enter a year from 2020 to ${cfg.maxSupportedDeathYear}.`,
        'Authority: IRS Rev. Proc. 2025-32 (2026) & Rev. Proc. 2026-35 (2027).',
        validation.errors
      );
    }
    const status = (!isInvalidDate && !validation.supported) ? 'unsupported' : 'invalid';
    return emptyBase(
      status,
      status === 'unsupported'
        ? `Owner death year is outside the SECURE Act 10-year window (2020–${cfg.maxSupportedDeathYear})`
        : 'Check highlighted input assumptions',
      status === 'unsupported'
        ? validation.scope.reason
        : validation.errors.map(e => e.message).join(' '),
      status === 'unsupported'
        ? 'Authority: IRS Rev. Proc. 2025-32 (2026) & Rev. Proc. 2026-35 (2027).'
        : '',
      validation.errors
    );
  }

  // 5. Run simulations — dual branches when RBD is unknown
  const isDualRbd = rbdStatus === 'unknown';
  const baseSimParams = {
    taxYear,
    balance: numericChecks.balance,
    annualGrowthRate: numericChecks.annualGrowthRate,
    baseIncome: numericChecks.baseIncome,
    incomeGrowthRate: numericChecks.incomeGrowthRate,
    filingStatus: numericChecks.filingStatus,
    incomeType: numericChecks.incomeType,
    stateRateKey: numericChecks.stateRateKey,
    customStateRate: numericChecks.stateRateKey === 'CUSTOM' ? numericChecks.customStateRate : 0,
    beneficiaryAge: numericChecks.beneficiaryAge,
    ownerDeathYear: cleanedDeathYear,
    discountRate: numericChecks.discountRate,
    reinvestTaxDragRate: numericChecks.reinvestTaxDragRate
  };

  let branches = null;
  let activeBranchKey = null;
  let primaryResult;

  if (isDualRbd) {
    const beforeSim = runInheritedSimulation({ ...baseSimParams, diedAfterRBD: false });
    const afterSim = runInheritedSimulation({ ...baseSimParams, diedAfterRBD: true });
    const beforeComp = buildScenarioComparison(beforeSim, altKey);
    const afterComp = buildScenarioComparison(afterSim, altKey);
    branches = {
      beforeRbd: { key: 'beforeRbd', label: 'If owner died BEFORE RBD', result: beforeSim, comparison: beforeComp },
      afterRbd: { key: 'afterRbd', label: 'If owner died ON/AFTER RBD', result: afterSim, comparison: afterComp }
    };
    activeBranchKey = activeBranchChoice;
    primaryResult = branches[activeBranchKey].result;
  } else {
    primaryResult = runInheritedSimulation({ ...baseSimParams, diedAfterRBD: rbdStatus === 'after' });
  }

  const primaryComparison = isDualRbd
    ? branches[activeBranchKey].comparison
    : buildScenarioComparison(primaryResult, altKey);

  const calculationTrace = buildCalculationTrace(primaryResult, primaryComparison);
  const modifiedVsDefaults = describeModifiedInputs(primaryResult.params, DEFAULT_INHERITED_PARAMS);

  const finalStatus = blockingReasons.length > 0
    ? 'uncertain_conditional'
    : (isDualRbd ? 'uncertain_dual_branch' : 'supported');

  const uncertaintyNotes = [];
  if (blockingReasons.length > 0) {
    uncertaintyNotes.push('Conditional preview only: assumes an Inherited Traditional IRA, Non-Eligible Designated Beneficiary, and post-2019 owner death until verified.');
  }
  if (isDualRbd) {
    uncertaintyNotes.push('Owner RBD status is unknown: both valid IRS branches (before RBD vs. on/after RBD) are computed side by side below under identical assumptions.');
  }

  return deepFreeze({
    contractVersion: CONTRACT_VERSION,
    status: finalStatus,
    hasProjections: true,
    taxYear,
    taxYearConfig: cfg,
    reasonTitle: '',
    reasonMessage: uncertaintyNotes.join(' '),
    authority: '',
    errors: [],
    ageGapCheck,
    uncertainty: {
      hasUncertainty: blockingReasons.length > 0 || isDualRbd,
      blockingReasons,
      verificationSteps: isDualRbd
        ? [...verificationSteps, 'Check the owner’s date of birth and death date against their cohort RBD (April 1 following age 70½, 72, 73, or 75), or ask the custodian whether lifetime RMDs had started.']
        : verificationSteps,
      dualRbdBranches: isDualRbd,
      conditionalPreview: blockingReasons.length > 0
    },
    branches,
    activeBranchKey,
    alternativeKey: altKey,
    includeTimeAdjusted,
    primaryResult,
    primaryComparison,
    calculationTrace,
    assumptionsSummary: {
      ruleClassification: {
        accountType,
        accountLabel: accountMeta.label,
        beneficiaryClass,
        beneficiaryLabel: benMeta.shortLabel || benMeta.label,
        deathTiming,
        ownerDeathYear: primaryResult.params.ownerDeathYear,
        finalDeadlineDate: primaryResult.finalDeadlineDate,
        rbdStatus,
        effectiveDiedAfterRBD: primaryResult.params.diedAfterRBD,
        taxYear,
        bracketsSource: cfg.bracketsSource,
        bracketsReleaseDate: cfg.bracketsReleaseDate
      },
      taxAssumptions: {
        filingStatus: primaryResult.params.filingStatus,
        filingStatusLabel: FILING_STATUS_LABELS[primaryResult.params.filingStatus],
        baseIncome: primaryResult.params.baseIncome,
        incomeType: primaryResult.params.incomeType,
        stdDeduction: primaryResult.stdDeduction,
        year1TaxableBase: primaryResult.year1TaxableBase,
        incomeGrowthRate: primaryResult.params.incomeGrowthRate,
        stateRateKey: primaryResult.params.stateRateKey,
        stateRatePct: roundCents(primaryResult.stateRate * 100),
        frozenBrackets: true
      },
      growthAssumptions: {
        startingBalance: primaryResult.params.balance,
        annualGrowthRate: primaryResult.params.annualGrowthRate,
        optTotalGrowth: primaryComparison.totals.optTotalGrowth,
        altTotalGrowth: primaryComparison.totals.altTotalGrowth,
        discountRate: primaryResult.params.discountRate,
        reinvestTaxDragRate: primaryResult.params.reinvestTaxDragRate,
        afterTaxReinvestRatePct: primaryComparison.totals.afterTaxReinvestRatePct
      },
      modifiedVsDefaults
    },
    roundingDisclosure: ROUNDING_DISCLOSURE,
    sources,
    limitations
  });
}

/**
 * Single immutable contract for Roth vs. Traditional IRA equal cash-flow comparison.
 */
export function evaluateRothVsTradContract(rawInput = {}) {
  const taxYear = validateTaxYear(rawInput.taxYear) ? Number(rawInput.taxYear) : TAX_YEAR;
  const cfg = getTaxYearConfig(taxYear);
  const parsed = {
    taxYear,
    currentBalance: parseLocaleNumber(rawInput.currentBalance ?? 25000),
    annualContribution: parseLocaleNumber(rawInput.annualContribution ?? cfg.iraLimits.base),
    currentAge: parseLocaleNumber(rawInput.currentAge ?? 35),
    retirementAge: parseLocaleNumber(rawInput.retirementAge ?? 65),
    annualReturn: parseLocaleNumber(rawInput.annualReturn ?? 7.0),
    currentTaxRate: parseLocaleNumber(rawInput.currentTaxRate ?? 22),
    retirementTaxRate: parseLocaleNumber(rawInput.retirementTaxRate ?? 15),
    stateTaxRate: parseLocaleNumber(rawInput.stateTaxRate ?? 5.0),
    filingStatus: rawInput.filingStatus || 'single',
    coveredByWorkplacePlan: rawInput.coveredByWorkplacePlan || 'none',
    magi: rawInput.magi ?? ''
  };
  const validation = validateRothVsTradAssumptions(parsed);
  const sources = VERIFIED_IRS_SOURCES.filter(s => taxYear === 2027
    ? ['rev-proc-2026-35', 'notice-2026-66'].includes(s.id)
    : ['rev-proc-2025-32', 'notice-2025-67'].includes(s.id));
  const limitations = [
    'Educational comparison only — not personalized tax, legal, or investment advice.',
    'Assumes equal out-of-pocket cash flow with Traditional tax savings invested in a taxable side fund at 15% LTCG drag; excludes annual dividend drag, NIIT, and future statutory rate changes.',
    'Projected balances are illustrative and not guaranteed.'
  ];

  if (!validation.valid) {
    return deepFreeze({
      contractVersion: CONTRACT_VERSION,
      status: 'invalid',
      hasProjections: false,
      taxYear,
      taxYearConfig: cfg,
      errors: validation.errors,
      warnings: validation.warnings,
      eligibility: validation.eligibility,
      result: null,
      roundingDisclosure: ROUNDING_DISCLOSURE,
      sources,
      limitations
    });
  }

  const result = runRothVsTradSimulation({
    taxYear,
    currentBalance: parsed.currentBalance,
    annualContribution: parsed.annualContribution,
    currentAge: parsed.currentAge,
    retirementAge: parsed.retirementAge,
    annualReturn: parsed.annualReturn,
    currentTaxRate: parsed.currentTaxRate,
    retirementTaxRate: parsed.retirementTaxRate,
    stateTaxRate: parsed.stateTaxRate
  });

  return deepFreeze({
    contractVersion: CONTRACT_VERSION,
    status: 'supported',
    hasProjections: true,
    taxYear,
    taxYearConfig: cfg,
    errors: [],
    warnings: validation.warnings,
    eligibility: validation.eligibility,
    result,
    roundingDisclosure: ROUNDING_DISCLOSURE,
    sources,
    limitations
  });
}

/**
 * Single immutable contract for Owner RMD Calculator (IRS Pub 590-B Table III).
 */
export function evaluateRmdContract(rawInput = {}) {
  const taxYear = validateTaxYear(rawInput.taxYear) ? Number(rawInput.taxYear) : TAX_YEAR;
  const cfg = getTaxYearConfig(taxYear);
  const parsed = {
    taxYear,
    beneficiaryRule: rawInput.beneficiaryRule || 'table_iii',
    priorBalance: parseLocaleNumber(rawInput.priorBalance ?? 500000),
    currentAge: parseLocaleNumber(rawInput.currentAge ?? 73),
    ownerBirthYear: rawInput.ownerBirthYear,
    annualReturn: parseLocaleNumber(rawInput.annualReturn ?? 5.0),
    taxRate: parseLocaleNumber(rawInput.taxRate ?? 22)
  };
  const validation = validateRmdAssumptions(parsed);
  const sources = VERIFIED_IRS_SOURCES.filter(s => ['pub-590b', 'td-10001', 'prop-reg-1959'].includes(s.id));
  const limitations = [
    'Educational estimate only — not personalized tax, legal, or investment advice.',
    'Models Uniform Lifetime Table III only; excludes Table II (sole spouse >10 yrs younger), inherited IRA Table I, QCDs, and multiple-IRA aggregation nuances.'
  ];

  if (!validation.valid) {
    const status = validation.supported === false ? 'unsupported' : 'invalid';
    return deepFreeze({
      contractVersion: CONTRACT_VERSION,
      status,
      hasProjections: false,
      taxYear,
      taxYearConfig: cfg,
      code: validation.code,
      errors: validation.errors,
      result: null,
      roundingDisclosure: ROUNDING_DISCLOSURE,
      sources,
      limitations
    });
  }

  const hasBirthYear = rawInput.ownerBirthYear !== undefined && rawInput.ownerBirthYear !== null && String(rawInput.ownerBirthYear).trim() !== '';
  const result = runRmdSimulation({
    taxYear,
    priorBalance: parsed.priorBalance,
    currentAge: parsed.currentAge,
    ownerBirthYear: hasBirthYear ? parseLocaleNumber(rawInput.ownerBirthYear) : taxYear - parsed.currentAge,
    annualReturn: parsed.annualReturn,
    taxRate: parsed.taxRate
  });

  return deepFreeze({
    contractVersion: CONTRACT_VERSION,
    status: 'supported',
    hasProjections: true,
    taxYear,
    taxYearConfig: cfg,
    code: 'ok',
    errors: [],
    result,
    roundingDisclosure: ROUNDING_DISCLOSURE,
    sources,
    limitations
  });
}

/**
 * Contract-driven RFC-4180 CSV export — renders strictly from one frozen contract
 * (never recomputes numbers). Returns '' if contract has no valid projections.
 */
export function buildContractCsv(contract, options = {}) {
  if (!contract || !contract.hasProjections || !contract.primaryResult || !contract.primaryComparison) {
    return '';
  }
  const baseCsv = buildComparisonCsv(contract.primaryResult, contract.alternativeKey, {
    includeTimeAdjusted: Boolean(options.includeTimeAdjusted ?? contract.includeTimeAdjusted)
  });

  const t = contract.primaryComparison.totals;
  const rc = contract.assumptionsSummary.ruleClassification;
  const activeBranchLabel = contract.activeBranchKey === 'beforeRbd'
    ? 'Before RBD (no Years 1-9 RMDs)'
    : (contract.activeBranchKey === 'afterRbd' ? 'On/after RBD (annual Table I RMDs)' : (rc.effectiveDiedAfterRBD ? 'On/after RBD (annual Table I RMDs)' : 'Before RBD (no Years 1-9 RMDs)'));

  const headerMeta = [
    ['Contract Version', contract.contractVersion],
    ['Scenario Status', contract.status],
    ['Active RBD Branch', activeBranchLabel],
    ['Uncertainty Disclosure', contract.uncertainty.hasUncertainty ? contract.reasonMessage : 'None — all required rule inputs supplied'],
    ['Projected 10-Yr Tax (Smoothed / Alt)', `${csvMoney(t.optTotalTax)} / ${csvMoney(t.altTotalTax)}`],
    ['Estimated Net Proceeds (Smoothed / Alt)', `${csvMoney(t.optNetAfterTax)} / ${csvMoney(t.altNetAfterTax)}`],
    ['Assumed Investment Growth (Smoothed / Alt)', `${csvMoney(t.optTotalGrowth)} / ${csvMoney(t.altTotalGrowth)}`]
  ].map(row => row.map(sanitizeCsvCell).join(',')).join('\r\n');

  return `${headerMeta}\r\n${baseCsv}`;
}
