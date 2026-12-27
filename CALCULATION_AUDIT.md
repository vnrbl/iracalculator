# Calculation Audit & QA Report — `iracalculator.online`

**Audit date:** 2026-12-27  
**Tax year verified:** 2026 (IRS Rev. Proc. 2025-32)  
**Primary engine:** [`assets/js/tax-data.js`](assets/js/tax-data.js)  
**Independent test suite:** [`tests/calculator-audit.test.mjs`](tests/calculator-audit.test.mjs) (`npm test` — 12 test suites, 500 seeded property trials + 100 zero-growth convex trials)

---

## 1. Verified Scope & Boundaries

The flagship product is the **Inherited Traditional IRA 10-Year Withdrawal Optimizer**. Secondary tabs exist on the site (`Roth vs. Traditional` and `RMD Calculator`); **no new contribution-limit calculations were introduced** during this audit.

### Supported vs. Unsupported Dated Rule Matrix (`INHERITED_IRA_RULE_MATRIX`)

| Rule ID | Account Type | Owner Death Window | RBD Status | Beneficiary Class | Annual RMDs (Yrs 1–9) | Depletion Deadline | Status | Primary Authority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `nedb-trad-pre-rbd` | Traditional Inherited IRA | `2020-01-01` – `2026-12-31` | Before RBD | Non-Eligible Designated Beneficiary (NEDB) | No | Dec 31 of `deathYear + 10` | **Supported** | IRC § 401(a)(9)(H); 26 CFR § 1.401(a)(9)-5 (T.D. 10001) |
| `nedb-trad-post-rbd` | Traditional Inherited IRA | `2020-01-01` – `2026-12-31` | On/After RBD | Non-Eligible Designated Beneficiary (NEDB) | Yes (Table I, −1/yr) | Dec 31 of `deathYear + 10` | **Supported** | IRC § 401(a)(9)(H); T.D. 10001; IRS Notices 2022-53, 2023-54, 2024-35 |
| `nedb-roth-inherited` | Roth Inherited IRA | `2020-01-01` – `2026-12-31` | Any | NEDB | No | Dec 31 of `deathYear + 10` | **Unsupported** (tax-free) | IRC § 408A(c)(4); T.D. 10001 |
| `pre-secure-act` | Traditional Inherited IRA | `2019-12-31` or earlier | Any | Designated Beneficiary | Yes (stretch) | Lifetime stretch | **Unsupported** | Pre-SECURE Act IRC § 401(a)(9)(B)(iii) |
| `surviving-spouse` | Traditional Inherited IRA | Any | Any | Surviving Spouse | Varies | Rollover / RBD delay / stretch | **Unsupported** | IRC § 401(a)(9)(B)(iv); SECURE 2.0 § 327 |
| `eligible-designated-beneficiary` | Traditional Inherited IRA | `2020-01-01` – `2026-12-31` | Any | EDB (minor child, disabled, chronically ill, ≤10 yrs younger/older) | Yes | Lifetime stretch (minor enters 10-yr at 21) | **Unsupported** | IRC § 401(a)(9)(E)(ii); T.D. 10001 |
| `non-designated-beneficiary` | Traditional Inherited IRA | `2020-01-01` – `2026-12-31` | Any | Estate, charity, non-qualifying trust | Varies | 5-yr (pre-RBD) or ghost life (post-RBD) | **Unsupported** | 26 CFR §§ 1.401(a)(9)-3 & -5 |

**Jurisdictions modeled:** Federal ordinary-income tax (2026 Rev. Proc. 2025-32) + all 50 U.S. states & DC (flat representative rate, or `0%` for the 9 no-income-tax states and 3 statutory IRA/death-distribution exempt states: `IL`, `MS`, `PA`, or user-specified custom rate).

**Known model exclusions:** Decedent remaining "ghost-life" divisor option when beneficiary is older than decedent (26 CFR § 1.401(a)(9)-5(d)), inflation indexing of post-2026 brackets, itemized deductions, tax credits, AMT, NIIT (3.8%), Social Security provisional-income taxation, Medicare IRMAA surcharges, local city income taxes (e.g., NYC), and separate state estate/inheritance taxes (e.g., PA 4.5% lineal inheritance tax, NJ non-lineal inheritance tax, IL/WA estate taxes).

---

## 2. Discrepancies Found & Fixed

| # | Severity | Finding | Fix Applied |
| :--- | :--- | :--- | :--- |
| 1 | **High** | `IL` (4.95%), `PA` (3.07%), and `MS` (4.0%) charged state income tax in `tax-data.js`, contradicting primary state statutes and our own `/states/illinois-*` & `/states/pennsylvania-*` pages. | Updated `IL` (35 ILCS 5/203(a)(2)(F), IDOR Pub 120), `PA` (61 Pa. Code § 101.6, 1099-R Code 4 death payouts), and `MS` (Miss. Code Ann. § 27-7-15(4)(i)) to `rate: 0.0`, `group: 'ira-exempt'`, and pointed `generate-pseo.mjs` directly to `IL` and `PA`. |
| 2 | **High** | `SINGLE_LIFE_TABLE` (18–100) and `UNIFORM_LIFETIME_TABLE` (72–105) used linear approximations outside those ranges, introducing up to 1.0 divisor-unit error (e.g., age 106/110/120). | Replaced with complete verbatim IRS Pub 590-B **Table I (ages 0–120)** and **Table III (ages 72–120)**; expanded `beneficiaryAge` domain to `[0, 120]`. |
| 3 | **High** | Negative investment returns were silently clamped to `0%` (`Math.max(0, ...)`), and `#input-growth` had `inputmode="decimal"`, which hides the minus (`-`) key on iOS keyboards. | Enabled `[-30%, +30%]` growth modeling across all 3 engines with `balanceBefore = Math.max(0, startingBalance + growth)`, updated `#input-growth` (`min="-30"`, removed `inputmode="decimal"`), and widened slider to `-10%..12%`. |
| 4 | **High** | `bestKey` winner selection used raw `totalTax` while `scenario3` used `effectiveRate`, which could falsely crown `Wait for Year 10` under negative returns simply because market losses shrank the balance. | Unified `bestKey` selection to use the exact same `effectiveRate` efficiency metric (tie-breaking on highest `netAfterTax` when growth < 0, lowest `totalTax` when growth ≥ 0), and updated hero copy to explain negative-growth principal preservation honestly. |
| 5 | **High** | `Share link` placed financial inputs (`bal`, `inc`, `status`, etc.) in URL **query parameters** (`?bal=...`), which browsers transmit in HTTP `GET` requests and server logs. | Migrated `buildShareUrl()` and all internal pre-filled CTA links to **fragment-only URLs** (`#tab=...&bal=...`) never sent over HTTP (RFC 3986). Added automatic `history.replaceState` scrubbing of any legacy `?query` parameters into `#...` on page load. |
| 6 | **Medium** | No owner death-date input existed, so Year 10 depletion deadlines (`Dec 31, deathYear + 10`) and IRS Notice `2021–2024` penalty-relief years were invisible, and pre-2020 deaths weren't flagged as unsupported. | Added `ownerDeathYear` input (`2020–2026`), `validateOwnerDeathYear()` (including leap-day calendar verification), `classifyInheritedScenario()`, calendar years on every row, and clear warnings for pre-2020/future/invalid dates. |
| 7 | **Medium** | Hero wording `"10-year tax saved"` implied guaranteed savings. | Renamed to **`"Est. 10-yr tax difference"`** (`"Projected vs. Year-10 baseline (not guaranteed)"`) with explicit `"Illustrative lowest rate"` badge and always-visible **2026 Assumptions & Limitations** disclosure. |
| 8 | **Medium** | Accessibility gaps: calculator schedule tables lacked `<caption>`, row identifiers used `<td>` instead of `<th scope="row">`, scroll containers lacked keyboard focus (`tabindex="0"`), view toggles lacked `aria-pressed`, and radio-group headings used bare `<label>` without `for`. | Fixed all 5 accessibility semantics across `index.html`, `roth-vs-traditional-ira-calculator.html`, `rmd-calculator.html`, and `assets/js/calculator.js` (including print report table). |

---

## 3. Independently Calculated Reference Fixtures (Reproducible)

Run `npm test` to verify all 12 test suites in ~215 ms:

### Fixture A — Pre-RBD, 0% Growth, Exact Bracket Arbitrage
- **Inputs:** `$200,000` balance, `0%` growth, `$50,400` Single taxable income (exact 12% ceiling), `0%` income growth, `TX` (`0%`), Pre-RBD, death year `2025`.
- **Hand calculation:**
  - *Wait for Year 10:* `$55,300 × 22% ($12,166) + $96,075 × 24% ($23,058) + $48,625 × 32% ($15,560) = $50,784.00`.
  - *Smoothed ($20,000/yr × 10 inside 22% bracket):* `10 × $4,400 = $44,000.00`.
  - *Difference:* **`$6,784.00`**. Exact match (`tol < 1e-4`).

### Fixture B — Post-RBD Subtract-1 Telescoping RMD (0% Growth)
- **Inputs:** `$100,000` balance, `0%` growth, Age `50` (Pub 590-B Table I divisor `D = 36.2`), Post-RBD.
- **Closed form:** Years 1–9 RMD telescopes identically to `B₀ / D = $100,000 / 36.2 = $2,762.430939...`; Year 10 remainder = `$100,000 × (27.2 / 36.2) = $75,138.121547...`; sum = **`$100,000.00`**. Exact match (`tol < 1e-6`).

### Property-Based Verification (500 Seeded Trials)
- Deterministic Mulberry32 PRNG (`seed = 20261227`) across `balance ∈ [0, $2.5M]`, `growth ∈ [-20%, +18%]`, `income ∈ [0, $450k]`, `age ∈ [0, 114]`, `deathYear ∈ [2020, 2026]`, all 3 filing statuses, gross/taxable, and 7 state configurations.
- Verified row-level conservation, 10-year cumulative conservation (`balance + totalGrowth = totalWithdrawn`), exact Year-10 depletion (`endingBalance === 0`), post-RBD minimum compliance, tax monotonicity, global effective-rate optimality of `bestScenario`, and zero-growth convex dominance (`S3 ≤ S2 ≤ S1` across 100 trials).
- **Notable economic finding (Trial 79):** Under steep losses (`-11.55%`), large mandatory RMDs (age 77), and `7.25%` income growth, `Wait for Year 10` achieved a `0.10%` lower effective tax rate (`27.91%` vs. `28.01%`) strictly because principal losses shrunk Year-10 payouts — while losing **`$54,785`** in net after-tax wealth compared to `Equal annual` (`$658,093` vs. `$712,878`). This confirms why displaying **both** effective rate and net after-tax payout is essential.

---

## 4. Authoritative Primary Sources

- **IRS Rev. Proc. 2025-32** — 2026 Federal Income Tax Brackets & Standard Deductions
- **IRS Publication 590-B (Appendix B, Tables I & III)** — https://www.irs.gov/publications/p590b
- **Treasury Decision 10001 (July 2024 Final RMD Regulations, 26 CFR §§ 1.401(a)(9)-4, -5)** — https://www.irs.gov/retirement-plans/retirement-plan-and-ira-required-minimum-distributions-faqs
- **IRS Form 5329 (Missed RMD Penalty & Waiver)** — https://www.irs.gov/forms-pubs/about-form-5329
- **IRS IRA Contribution Limits (2026, secondary tab)** — https://www.irs.gov/retirement-plans/plan-participant-employee/retirement-topics-ira-contribution-limits
- **Illinois Department of Revenue Publication 120** — 35 ILCS 5/203(a)(2)(F) (Line 5 retirement subtraction)
- **Pennsylvania Department of Revenue** — 61 Pa. Code § 101.6 (PA PIT death-benefit exemption, separate from PA inheritance tax)
- **Mississippi Department of Revenue** — Miss. Code Ann. § 27-7-15(4)(i) (qualified retirement/death distribution exemption)


---

## 5. Precision Finance Redesign, 2027 IRS Rules & Security/Performance Audit (2026-12-27)

### Additional Authoritative IRS Sources & Release Dates
- **Tax Year 2026 Federal Brackets & Standard Deductions:** IRS Rev. Proc. 2025-32 (**released October 9, 2025**) — Single `$16,100`, MFJ `$32,200`, HOH `$24,150`.
- **Tax Year 2026 IRA Limits & Phase-Outs:** IRS Notice 2025-67 / IR-2025-111 (**released November 13, 2025**) — `$7,500` base / `$8,600` age 50+; Roth MAGI phase-outs `$153k–$168k` (Single/HOH), `$242k–$252k` (MFJ).
- **Tax Year 2027 Federal Brackets & Standard Deductions:** IRS Rev. Proc. 2026-35 / IR-2026-133 (**released November 5, 2026**) — Single `$16,600`, MFJ `$33,200`, HOH `$24,925`.
- **Tax Year 2027 IRA Limits & Phase-Outs:** IRS Notice 2026-66 / IR-2026-136 (**released November 12, 2026**) — `$7,500` base / `$8,600` age 50+; Roth MAGI phase-outs `$158k–$173k` (Single/HOH), `$250k–$260k` (MFJ).
- **Statutory RBD & Year-of-Death RMD:** IRC § 401(a)(9)(C) birth-cohort RMD ages (`70½` born before July 1, 1949; `72` July 1, 1949–1950; `73` 1951–1959; `75` 1960+); RBD is April 1 of the following calendar year; T.D. 10001 (published July 19, 2024; effective September 17, 2024); 26 CFR § 1.401(a)(9)-5(c) year-of-death RMD.

### Discrepancies Fixed in Precision Finance Pass
1. **Intermediate numeric animation inconsistency:** Removed `requestAnimationFrame` counter animation (`animateSignedValue`). All KPI cards, summary cards, charts, tables, narrative, print report, and CSV now render synchronously from a single `deepFreeze()` immutable snapshot.
2. **Balanced tradeoff presentation:** Default `$250k` case now displays both `$63,398 vs. $115,953` cumulative tax AND `$263,751 vs. $309,018` nominal uninvested net proceeds side by side in a 2×2 scorecard with neutral labels and an optional **Present-Value & After-Tax Reinvestment** toggle.
3. **Date-based RBD accuracy:** Added `getApplicableRmdAge()` and `determineOwnerRbdStatus()` date helper (`ownerBirthDate` + `ownerDeathDate`), updated RBD wording across UI, FAQ, JSON-LD, methodology, and guides, and added the Year-of-Death RMD note.
4. **Versioned Tax Years (2026 & 2027):** Added global `#select-tax-year` switcher without silently overwriting default 2026 behavior.
5. **Roth vs. Traditional & RMD guardrails:** Added `computeIraEligibility()`, `validateRothVsTradAssumptions()` (stopping invalid horizons and excess contributions `IRC § 4973`, flagging non-qualified withdrawals `<59½ / <5 yrs` and 2026 vs. 2027 MAGI phase-outs), and `validateRmdAssumptions()` (stopping under-age RMDs and younger-spouse Table II cases, showing `April 1` first-year RBD deadline vs. `December 31`).
6. **CSP & CSV hardening:** Moved all inline `<head>` theme scripts to `public/theme-init.js`, removed `onsubmit="return false;"`, moved `contact.html` script to `assets/js/main.js` (safe DOM APIs), removed `'unsafe-inline'` from `script-src` in `public/_headers`, added `COOP`/`CORP` and tightened `Permissions-Policy`, added Check #11 in `scripts/seo-check.mjs`, and added `sanitizeCsvCell()` formula-injection neutralization (preserving negative numeric strings).
7. **Precision Finance typography & mobile ergonomics:** Hero `40px` (`209.5px` height desktop, down from `328.8px`), calculator headings `19.7px` (up from `15px`), form labels `15px` (up from `13px`), body `16px`, `tabular-nums`, `>3:1` field borders, flat surfaces (no decorative gradients), non-green-only dual chart series (`#0C5B45`/`#355670` light; `#5FD3A4`/`#82B1D8` dark), stacked mobile layout, 1-year-per-card mobile view, and static non-blocking storage notice above the footer.

### Measured Timings & QA Results
- **Unit, Property & Guardrail Tests (`npm test`):** `23/23` pass in `502.2ms` (500 seeded randomized trials + 100 zero-growth convex trials + 2027 brackets + RBD date boundaries + `deepFreeze` immutability + CSV sanitization + static privacy check).
- **Engine Throughput:** `1,000` full Inherited IRA simulations in **`186.2ms` (`0.186ms/run`)**.
- **Production Build (`vite build`):** `49` modules transformed in **`712ms`** (`main.css` `79.67 kB` / `14.50 kB` gz, `main.js` `12.26 kB` / `4.43 kB` gz, `calculator.js` `100.85 kB` / `29.85 kB` gz).
- **SEO & Strict CSP Audit (`npm run seo:check`):** **`44/44` pages passed, `0` errors** (including zero executable inline `<script>` blocks and zero inline `on*=` attributes).
- **Live Browser QA (`http://localhost:4173/`):** Pass across `320×568`, `390×844`, `768×1024`, `1440×900`, and `1920×1080` (Light & Dark modes, `0` console errors, `0` CSP violations, `0` network leaks, `0` horizontal overflows, accessible tooltips with `Escape` focus return, keyboard chart navigation across all 3 calculators).
- **Deployment status:** **Local only — NOT deployed** (awaiting review).
