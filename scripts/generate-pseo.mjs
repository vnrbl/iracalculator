/**
 * White-Hat Programmatic SEO Generator (Wave 1: 30 Data-Rich Pages)
 * Powered directly by ../assets/js/tax-data.js — zero duplicated math.
 *
 * Generates:
 * - Playbook A: /states/index.html + 15 high-demand State Inherited IRA Tax pages
 * - Playbook B: /rmd-table/index.html + 13 RMD-by-Age Reference pages (ages 73–85)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STATE_TAX_LIST,
  UNIFORM_LIFETIME_TABLE,
  runInheritedSimulation,
  runRmdSimulation
} from '../assets/js/tax-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const statesDir = path.join(rootDir, 'states');
const rmdDir = path.join(rootDir, 'rmd-table');

fs.mkdirSync(statesDir, { recursive: true });
fs.mkdirSync(rmdDir, { recursive: true });

const fmt = (n) => '$' + Math.round(n).toLocaleString('en-US');
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

// Curated factual context for Wave 1 top 15 high-demand U.S. states
const STATE_PROFILES = {
  CA: {
    rateLabel: '9.3% modeled (1%–13.3% brackets)',
    effectiveKey: 'CA',
    summary: 'California taxes inherited Traditional IRA withdrawals as ordinary income with no retirement exclusion. Because state brackets climb quickly above $68k single / $136k MFJ, a Year 10 lump sum can easily stack 9.3%–12.3% California tax on top of 32%–35% federal tax.',
    note: 'California does not conform to federal HSA tax benefits and has no estate tax, but high ordinary-income brackets make multi-year bracket smoothing especially valuable.'
  },
  TX: {
    rateLabel: '0% (No state income tax)',
    effectiveKey: 'TX',
    summary: 'Texas charges zero state income tax on inherited IRA distributions. Texas beneficiaries only owe federal ordinary-income tax — meaning the entire Year 10 tax-bomb risk comes from pushing income into higher federal brackets (24%, 32%, 35%, or 37%).',
    note: 'Texas also levies no state estate or inheritance tax. Confirm your state of residence at the time each distribution is taken.'
  },
  FL: {
    rateLabel: '0% (No state income tax)',
    effectiveKey: 'FL',
    summary: 'Florida levies no state income tax on inherited Traditional IRA payouts, retirement pensions, or investment gains. Beneficiaries only face federal ordinary-income brackets under the SECURE Act 10-year rule.',
    note: 'If a parent lived in a high-tax state like NY or CA when they passed away, Florida-resident beneficiaries are still taxed based on their own Florida residency (0% state tax).'
  },
  NY: {
    rateLabel: '6.85% modeled (4%–10.9% brackets)',
    effectiveKey: 'NY',
    summary: 'New York taxes inherited IRA withdrawals at ordinary state rates (and New York City residents pay an additional local income tax). Beneficiaries age 59½ or older may qualify for New York\u2019s $20,000 annual pension/annuity/IRA exclusion.',
    note: 'A Year 10 lump sum in New York can push combined federal + NY state (+ NYC) marginal tax rates well above 40%.'
  },
  PA: {
    rateLabel: '0% modeled (retirement exempt*)',
    effectiveKey: 'NONE',
    summary: 'Pennsylvania generally exempts qualifying retirement distributions — including many inherited IRA payouts from owners who met retirement-age conditions — from its 3.07% state income tax. However, Pennsylvania does levy a separate state inheritance tax (4.5% for direct descendants) on inherited assets.',
    note: '*Always confirm PA inheritance tax and distribution eligibility rules with a Pennsylvania CPA or estate attorney. Table below reflects 0% PA income tax.'
  },
  IL: {
    rateLabel: '0% modeled (IRA distributions exempt)',
    effectiveKey: 'NONE',
    summary: 'Illinois is one of the few states with an income tax (4.95% flat) that exempts qualified retirement plan and Traditional IRA distributions from state income tax — including properly reported inherited IRA distributions.',
    note: 'Illinois does have a state estate tax (threshold $4M). Confirm Form IL-1040 Schedule M reporting with an Illinois tax preparer.'
  },
  OH: {
    rateLabel: '2.75% modeled (low graduated)',
    effectiveKey: 'OH',
    summary: 'Ohio taxes inherited Traditional IRA withdrawals at relatively modest state rates (up to 3.125%–3.5% depending on income band, modeled here at 2.75%). Most of the Year 10 tax-bomb risk in Ohio comes from federal bracket creep.',
    note: 'Ohio has no state estate or inheritance tax. Certain municipalities tax earned income, though IRA withdrawals are generally exempt from city income tax.'
  },
  GA: {
    rateLabel: '5.19% flat rate',
    effectiveKey: 'GA',
    summary: 'Georgia taxes inherited IRA withdrawals under its flat income tax rate (modeled at 5.19% for 2026). Beneficiaries age 62+ qualify for Georgia\u2019s retirement income exclusion, which can shield a substantial portion of annual payouts when smoothed across 10 years.',
    note: 'Spreading withdrawals across multiple tax years helps Georgia heirs stay eligible for age-based exclusions and lower federal brackets.'
  },
  NC: {
    rateLabel: '3.99% flat rate',
    effectiveKey: 'NC',
    summary: 'North Carolina applies a flat income tax rate (modeled at 3.99% for 2026) to inherited Traditional IRA withdrawals with no broad IRA exclusion. While the state rate is flat, federal progressive brackets still reward spreading payouts across all 10 years.',
    note: 'North Carolina does not impose a state estate or inheritance tax.'
  },
  MI: {
    rateLabel: '4.25% flat rate',
    effectiveKey: 'MI',
    summary: 'Michigan applies a flat 4.25% state income tax to taxable inherited Traditional IRA distributions. Phase-ins of Michigan\u2019s expanded retirement income deduction may help older beneficiaries who spread payouts evenly.',
    note: 'Michigan levies no state estate or inheritance tax.'
  },
  NJ: {
    rateLabel: '6.37% modeled (1.4%–10.75%)',
    effectiveKey: 'NJ',
    summary: 'New Jersey taxes inherited IRA payouts as ordinary income (modeled at 6.37%, though top rates reach 10.75%). Importantly, New Jersey also imposes a separate state inheritance tax on certain non-lineal heirs (siblings, nieces, nephews, friends), though children and grandchildren are exempt.',
    note: 'New Jersey\u2019s retirement income exclusion phases out sharply above $150,000 of total income — making bracket smoothing critical.'
  },
  VA: {
    rateLabel: '5.75% top bracket',
    effectiveKey: 'VA',
    summary: 'Virginia applies its top marginal rate of 5.75% to taxable income above $17,000, so nearly all inherited Traditional IRA distributions face the full 5.75% state rate on top of federal ordinary-income tax.',
    note: 'Virginia has no state estate or inheritance tax, but keeping annual payouts smooth avoids pushing income into 32%+ federal brackets.'
  },
  WA: {
    rateLabel: '0% (No state income tax)',
    effectiveKey: 'WA',
    summary: 'Washington levies zero state income tax on inherited Traditional IRA withdrawals. Beneficiaries only owe federal ordinary-income taxes under the SECURE Act 10-year rule (note that Washington\u2019s 7% capital gains tax does not apply to IRA distributions).',
    note: 'Washington does impose a state estate tax on larger estates, separate from beneficiary income tax.'
  },
  AZ: {
    rateLabel: '2.5% flat rate',
    effectiveKey: 'AZ',
    summary: 'Arizona taxes inherited Traditional IRA withdrawals at a low 2.5% flat income tax rate — among the lowest of any state with an income tax. Federal bracket smoothing still accounts for the vast majority of tax savings in Arizona.',
    note: 'Arizona has no state estate or inheritance tax.'
  },
  MA: {
    rateLabel: '5.0% flat (+4% surtax >$1M)',
    effectiveKey: 'MA',
    summary: 'Massachusetts taxes inherited Traditional IRA withdrawals at a 5.0% flat rate — and adds the 4% "millionaires tax" surtax (9.0% total) on total annual income exceeding $1M. A single Year 10 liquidation of a large inherited IRA can accidentally trigger that extra 4% surtax.',
    note: 'Spreading withdrawals over 10 years is one of the simplest legal ways for Massachusetts heirs to stay under the $1M surtax threshold.'
  }
};

const WAVE_1_STATES = Object.keys(STATE_PROFILES);
const RMD_AGES = Array.from({ length: 13 }, (_, i) => 73 + i); // Ages 73..85

function pageShell({ title, description, canonical, breadcrumbs, badge, h1, meta, jsonLd, bodyHtml, navActive }) {
  const bcItems = breadcrumbs.map((b, i) =>
    i === breadcrumbs.length - 1
      ? `<li aria-current="page">${b.name}</li>`
      : `<li><a href="${b.path}">${b.name}</a></li>`
  ).join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <script>
    (function () {
      var mode = 'system';
      try {
        var saved = localStorage.getItem('ira_theme_mode');
        if (saved === 'light' || saved === 'dark') mode = saved;
      } catch (e) {}
      var systemDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)').matches : false;
      document.documentElement.setAttribute('data-theme', mode === 'system' ? (systemDark ? 'dark' : 'light') : mode);
      document.documentElement.setAttribute('data-theme-mode', mode);
    })();
  </script>
  <title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${canonical}">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <meta name="theme-color" content="#F8F6F0">
  <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="IRACALCULATOR">
  <meta property="og:url" content="${canonical}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="https://iracalculator.online/assets/og-preview.png">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${description}">
  <meta name="twitter:image" content="https://iracalculator.online/assets/og-preview.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,600;8..60,700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/assets/css/style.css">
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>
  <a class="skip-link" href="#main-content">Skip to main content</a>
  <header class="site-header">
    <div class="container header-inner">
      <a href="/" class="site-logo" aria-label="IRACALCULATOR home">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
        <span>IRA<span class="highlight">CALCULATOR</span></span>
      </a>
      <nav id="primary-nav" class="site-nav" aria-label="Primary">
        <div class="mobile-nav-header">
          <span class="mobile-nav-title">Menu</span>
          <button type="button" class="mobile-nav-close" aria-label="Close navigation">&times;</button>
        </div>
        <a href="/" class="nav-link${navActive === 'inherited' ? ' active' : ''}">Inherited IRA</a>
        <a href="/roth-vs-traditional-ira-calculator.html" class="nav-link${navActive === 'rvt' ? ' active' : ''}">Roth vs. Trad.</a>
        <a href="/rmd-calculator.html" class="nav-link${navActive === 'rmd' ? ' active' : ''}">RMD</a>
        <a href="/states/index.html" class="nav-link${navActive === 'states' ? ' active' : ''}">State taxes</a>
        <a href="/methodology.html" class="nav-link">Methodology</a>
      </nav>
      <div class="header-actions">
        <div class="theme-menu">
          <button type="button" class="theme-toggle" id="theme-toggle" aria-label="Color theme: System" aria-haspopup="true" aria-expanded="false" aria-controls="theme-popover" title="Color theme: System">
            <svg class="icon-sun" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>
            <svg class="icon-moon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
            <svg class="icon-system" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>
          </button>
          <div class="theme-popover" id="theme-popover" role="menu" aria-label="Color theme" hidden>
            <span class="theme-popover-label" aria-hidden="true">Appearance</span>
            <button type="button" class="theme-option" role="menuitemradio" data-theme-value="light" aria-checked="false"><span>Light</span><svg class="theme-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg></button>
            <button type="button" class="theme-option" role="menuitemradio" data-theme-value="dark" aria-checked="false"><span>Dark</span><svg class="theme-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg></button>
            <button type="button" class="theme-option" role="menuitemradio" data-theme-value="system" aria-checked="false"><span>System</span><svg class="theme-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg></button>
          </div>
        </div>
        <button type="button" class="mobile-menu-btn" aria-label="Open menu" aria-expanded="false" aria-controls="primary-nav">
          <svg width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
        </button>
      </div>
    </div>
  </header>
  <div class="mobile-overlay" id="mobile-overlay"></div>

  <main id="main-content">
    <header class="article-header">
      <div class="container">
        <nav class="breadcrumb-nav" aria-label="Breadcrumb"><ol class="breadcrumb-list">${bcItems}</ol></nav>
        <span class="verified-badge">${badge}</span>
        <h1 style="margin-top:0.65rem;">${h1}</h1>
        <p class="article-meta">${meta}</p>
      </div>
    </header>
    <div class="container">
      <article class="article-content">
        ${bodyHtml}
      </article>
    </div>
  </main>

  <footer class="site-footer">
    <div class="container footer-bottom">
      <p>&copy; 2026 IRACALCULATOR (iracalculator.online). All rights reserved.</p>
      <p><a href="/">Inherited IRA</a> &bull; <a href="/roth-vs-traditional-ira-calculator.html">Roth vs. Trad.</a> &bull; <a href="/rmd-calculator.html">RMD Calculator</a> &bull; <a href="/states/index.html">State Taxes</a> &bull; <a href="/rmd-table/index.html">RMD Tables</a> &bull; <a href="/methodology.html">Methodology</a></p>
    </div>
  </footer>
  <script type="module" src="/assets/js/main.js"></script>
</body>
</html>
`;
}

// =========================================================================
// PLAYBOOK A: TOP 15 STATES + HUB INDEX
// =========================================================================
const stateCards = [];
for (const code of WAVE_1_STATES) {
  const stateObj = STATE_TAX_LIST.find(s => s.code === code);
  const profile = STATE_PROFILES[code];
  const slug = `${slugify(stateObj.name)}-inherited-ira-tax.html`;
  const urlPath = `/states/${slug}`;
  const canonical = `https://iracalculator.online${urlPath}`;

  // Pre-compute 4 real worked scenarios for 2026
  const balances = [100000, 250000, 500000, 1000000];
  const rows = balances.map(bal => {
    const r = runInheritedSimulation({
      balance: bal,
      annualGrowthRate: 6.0,
      baseIncome: 120000,
      incomeGrowthRate: 2.5,
      filingStatus: 'married',
      incomeType: 'gross',
      stateRateKey: profile.effectiveKey,
      diedAfterRBD: true,
      beneficiaryAge: 45
    });
    return {
      bal,
      waitTax: r.scenario1.totalTax,
      optTax: r.bestScenario.totalTax,
      savings: r.taxSavings,
      y1: r.bestScenario.year1Withdrawal,
      stateTaxTotal: r.bestScenario.totalStateTax
    };
  });

  const sample250 = rows[1];
  stateCards.push({
    name: stateObj.name,
    code,
    rateLabel: profile.rateLabel,
    slug,
    urlPath,
    savings250: sample250.savings
  });

  const title = `${stateObj.name} Inherited IRA Tax (2026) | IRACALCULATOR`;
  const description = `2026 ${stateObj.name} inherited IRA tax (${profile.rateLabel}): compare $100k–$1M Year 10 tax-bomb vs. smoothing savings with a live calculator.`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://iracalculator.online/' },
          { '@type': 'ListItem', position: 2, name: 'State Tax Hub', item: 'https://iracalculator.online/states/index.html' },
          { '@type': 'ListItem', position: 3, name: `${stateObj.name} Inherited IRA Tax`, item: canonical }
        ]
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: `Does ${stateObj.name} tax inherited IRA withdrawals in 2026?`,
            acceptedAnswer: { '@type': 'Answer', text: profile.summary }
          },
          {
            '@type': 'Question',
            name: `How much can bracket smoothing save on a $250,000 inherited IRA in ${stateObj.name}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: `For a married beneficiary earning $120,000 gross in ${stateObj.name} (post-RBD, 6% return), bracket smoothing cuts 10-year combined tax from ${fmt(sample250.waitTax)} to ${fmt(sample250.optTax)} — saving ${fmt(sample250.savings)}.`
            }
          }
        ]
      }
    ]
  };

  const otherStates = WAVE_1_STATES.filter(c => c !== code).slice(0, 3).map(c => {
    const o = STATE_TAX_LIST.find(s => s.code === c);
    return `<a class="related-link-card" href="/states/${slugify(o.name)}-inherited-ira-tax.html"><strong>${o.name} Inherited IRA Tax</strong><span>${STATE_PROFILES[c].rateLabel}</span></a>`;
  }).join('');

  const bodyHtml = `
    <div class="quick-answer-box">
      <span class="quick-answer-label">Quick answer — ${stateObj.name} (2026)</span>
      <p>${profile.summary} On a $250,000 post-RBD inherited IRA (MFJ, $120k gross income), spreading withdrawals saves <strong>${fmt(sample250.savings)}</strong> in estimated 10-year tax compared to waiting until Year 10.</p>
    </div>

    <h2>Computed 2026 ${stateObj.name} Inherited IRA Tax Table</h2>
    <p>Assumptions: Married filing jointly, $120,000 gross income (2026 standard deduction $32,200 subtracted automatically), 6% annual investment return, original owner died at age 73 or older (annual RMDs required), beneficiary age 45, ${profile.rateLabel}.</p>
    <div class="pseo-table-wrap">
      <table class="pseo-table">
        <thead>
          <tr>
            <th>Starting balance</th>
            <th>Wait for Year 10 tax</th>
            <th>Smoothed plan tax</th>
            <th>Tax saved</th>
            <th>Year 1 payout</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `<tr>
            <td><strong>${fmt(r.bal)}</strong></td>
            <td>${fmt(r.waitTax)}</td>
            <td>${fmt(r.optTax)}</td>
            <td class="col-optimized">${fmt(r.savings)}</td>
            <td>${fmt(r.y1)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>

    <div class="calc-cta-banner">
      <div>
        <h3>Run your exact ${stateObj.name} numbers</h3>
        <p>Launch the Inherited IRA 10-Year Rule Optimizer pre-filled for ${stateObj.name} (${profile.rateLabel}).</p>
      </div>
      <a class="btn btn-primary" href="/?tab=inherited&amp;bal=250000&amp;state=${profile.effectiveKey}#calculator">Open ${stateObj.name} Calculator</a>
    </div>

    <h2>${stateObj.name} planning notes</h2>
    <p>${profile.note}</p>
    <p>All federal brackets and RMD divisors follow <a href="https://www.irs.gov/publications/p590b" target="_blank" rel="noopener noreferrer">IRS Publication 590-B</a> and our <a href="/methodology.html">2026 Methodology &amp; IRS Sources</a>. For a national comparison, read our <a href="/guides/state-tax-inherited-ira.html">50-State Inherited IRA Tax Guide</a>.</p>

    <h2>Compare other states</h2>
    <div class="related-guides-grid">
      ${otherStates}
    </div>
  `;

  fs.writeFileSync(path.join(statesDir, slug), pageShell({
    title,
    description,
    canonical,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'State Tax Hub', path: '/states/index.html' },
      { name: stateObj.name, path: urlPath }
    ],
    badge: `Verified for Tax Year 2026 · ${stateObj.code}`,
    h1: `${stateObj.name} Inherited IRA Tax Guide &amp; 2026 Calculator`,
    meta: `<span>Rate modeled: ${profile.rateLabel}</span><span>SECURE Act 2.0 (TD 10001)</span>`,
    jsonLd,
    bodyHtml,
    navActive: 'states'
  }), 'utf8');
}

// States Hub Index
fs.writeFileSync(path.join(statesDir, 'index.html'), pageShell({
  title: 'Inherited IRA Tax by State (2026) | IRACALCULATOR',
  description: 'Compare 2026 inherited IRA tax rates and pre-computed 10-year tax-bomb savings across 15 major U.S. states, including 0% tax states like Texas and Florida.',
  canonical: 'https://iracalculator.online/states/index.html',
  breadcrumbs: [
    { name: 'Home', path: '/' },
    { name: 'State Tax Hub', path: '/states/index.html' }
  ],
  badge: '2026 State Tax Reference',
  h1: 'Inherited IRA Tax by State (2026)',
  meta: `<span>${WAVE_1_STATES.length} states analyzed</span><span>Updated December 2026</span>`,
  jsonLd: {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://iracalculator.online/' },
      { '@type': 'ListItem', position: 2, name: 'State Tax Hub', item: 'https://iracalculator.online/states/index.html' }
    ]
  },
  bodyHtml: `
    <div class="quick-answer-box">
      <span class="quick-answer-label">Quick overview</span>
      <p>Your state of residence when you withdraw from an inherited Traditional IRA determines whether state income tax stacks on top of federal brackets. Select a state below for pre-computed 2026 worked examples ($100k–$1M) and a 1-click calculator link.</p>
    </div>
    <div class="pseo-grid">
      ${stateCards.map(s => `
        <a class="pseo-state-pill" href="${s.urlPath}">
          <strong>${s.name}</strong>
          <span class="pseo-rate">${s.rateLabel}</span>
          <span class="pseo-sub">$250k saves ~${fmt(s.savings250)}</span>
        </a>
      `).join('')}
    </div>
    <div class="calc-cta-banner">
      <div>
        <h3>Don't see your state?</h3>
        <p>Our main Inherited IRA optimizer includes all 50 states + DC and a custom tax rate input.</p>
      </div>
      <a class="btn btn-primary" href="/#calculator">Open Full 50-State Calculator</a>
    </div>
  `,
  navActive: 'states'
}), 'utf8');

// =========================================================================
// PLAYBOOK B: RMD BY AGE PAGES (73–85) + HUB INDEX
// =========================================================================
const ageCards = [];
for (const age of RMD_AGES) {
  const divisor = UNIFORM_LIFETIME_TABLE[age];
  const pct = (100 / divisor);
  const slug = `age-${age}.html`;
  const urlPath = `/rmd-table/${slug}`;
  const canonical = `https://iracalculator.online${urlPath}`;

  const balances = [50000, 100000, 250000, 500000, 1000000, 2000000];
  const rows = balances.map(bal => {
    const r = runRmdSimulation({ priorBalance: bal, currentAge: age, annualReturn: 5, taxRate: 22 });
    return { bal, rmd: r.year1.rmd, tax: r.year1.tax, net: r.year1.net };
  });

  ageCards.push({ age, divisor, pct, urlPath, rmd500k: rows[3].rmd });

  const prevAge = age > 73 ? age - 1 : null;
  const nextAge = age < 85 ? age + 1 : null;

  const title = `RMD at Age ${age} (2026 Factor: ${divisor.toFixed(1)}) | IRACALCULATOR`;
  const description = `At age ${age}, your IRS Table III RMD divisor is ${divisor.toFixed(1)} (${pct.toFixed(2)}% of prior Dec 31 balance). See 2026 RMD examples from $50k to $2M.`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://iracalculator.online/' },
          { '@type': 'ListItem', position: 2, name: 'RMD Table by Age', item: 'https://iracalculator.online/rmd-table/index.html' },
          { '@type': 'ListItem', position: 3, name: `Age ${age} RMD`, item: canonical }
        ]
      },
      {
        '@type': 'FAQPage',
        mainEntity: [
          {
            '@type': 'Question',
            name: `What is the RMD percentage at age ${age}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: `Under the IRS Publication 590-B Uniform Lifetime Table (Table III), the age ${age} divisor is ${divisor.toFixed(1)}, equal to ${pct.toFixed(2)}% of your prior December 31 IRA balance.`
            }
          },
          {
            '@type': 'Question',
            name: `What is the RMD on a $500,000 IRA at age ${age}?`,
            acceptedAnswer: {
              '@type': 'Answer',
              text: `On a $500,000 prior December 31 balance at age ${age}, your required minimum distribution is ${fmt(rows[3].rmd)} ($500,000 ÷ ${divisor.toFixed(1)}).`
            }
          }
        ]
      }
    ]
  };

  const bodyHtml = `
    <div class="quick-answer-box">
      <span class="quick-answer-label">Quick answer — Age ${age} (2026)</span>
      <p>At age <strong>${age}</strong>, your IRS Uniform Lifetime Table (Pub 590-B Table III) divisor is <strong>${divisor.toFixed(1)}</strong> — meaning you must withdraw <strong>${pct.toFixed(2)}%</strong> of your prior December 31 Traditional IRA balance. For a $500,000 balance, your 2026 RMD is <strong>${fmt(rows[3].rmd)}</strong>.</p>
    </div>

    <h2>2026 RMD Amounts at Age ${age} by Account Balance</h2>
    <div class="pseo-table-wrap">
      <table class="pseo-table">
        <thead>
          <tr>
            <th>Prior Dec 31 balance</th>
            <th>IRS factor</th>
            <th>Required RMD</th>
            <th>Est. tax (22%)</th>
            <th>Net payout</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `<tr>
            <td><strong>${fmt(r.bal)}</strong></td>
            <td>${divisor.toFixed(1)}</td>
            <td class="col-optimized">${fmt(r.rmd)}</td>
            <td>${fmt(r.tax)}</td>
            <td>${fmt(r.net)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>

    <div class="calc-cta-banner">
      <div>
        <h3>Calculate your exact age ${age} RMD</h3>
        <p>Enter your real December 31 balance and tax rate for a custom 10-year RMD projection.</p>
      </div>
      <a class="btn btn-primary" href="/rmd-calculator.html?tab=rmd&amp;age=${age}#calculator">Open Age ${age} RMD Calculator</a>
    </div>

    <h2>Official IRS citation</h2>
    <p>Divisor sourced from <a href="https://www.irs.gov/publications/p590b" target="_blank" rel="noopener noreferrer">IRS Publication 590-B, Table III (Uniform Lifetime Table)</a>. If you missed an RMD deadline, review penalty correction rules on <a href="https://www.irs.gov/forms-pubs/about-form-5329" target="_blank" rel="noopener noreferrer">IRS Form 5329</a>. View full formula notes on our <a href="/methodology.html">Methodology page</a>.</p>

    <div class="pseo-nav-row">
      ${prevAge ? `<a class="btn btn-outline" href="/rmd-table/age-${prevAge}.html">&larr; Age ${prevAge} RMD</a>` : '<span></span>'}
      <a class="btn btn-outline" href="/rmd-table/index.html">All ages (73–85)</a>
      ${nextAge ? `<a class="btn btn-outline" href="/rmd-table/age-${nextAge}.html">Age ${nextAge} RMD &rarr;</a>` : '<span></span>'}
    </div>
  `;

  fs.writeFileSync(path.join(rmdDir, slug), pageShell({
    title,
    description,
    canonical,
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'RMD Table by Age', path: '/rmd-table/index.html' },
      { name: `Age ${age}`, path: urlPath }
    ],
    badge: `IRS Pub 590-B Table III · Age ${age}`,
    h1: `RMD at Age ${age}: ${divisor.toFixed(1)} Factor (${pct.toFixed(2)}%)`,
    meta: `<span>Divisor: ${divisor.toFixed(1)}</span><span>Distribution rate: ${pct.toFixed(2)}%</span>`,
    jsonLd,
    bodyHtml,
    navActive: 'rmd'
  }), 'utf8');
}

// RMD Table Hub Index
fs.writeFileSync(path.join(rmdDir, 'index.html'), pageShell({
  title: 'RMD Table by Age 73–85 (2026 IRS) | IRACALCULATOR',
  description: 'Official IRS Publication 590-B Uniform Lifetime Table (Table III) RMD factors and distribution percentages for ages 73 to 85 with worked examples.',
  canonical: 'https://iracalculator.online/rmd-table/index.html',
  breadcrumbs: [
    { name: 'Home', path: '/' },
    { name: 'RMD Table by Age', path: '/rmd-table/index.html' }
  ],
  badge: 'IRS Pub 590-B Table III · 2026',
  h1: 'IRS RMD Table by Age (73–85)',
  meta: `<span>13 age reference pages</span><span>Updated December 2026</span>`,
  jsonLd: {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://iracalculator.online/' },
      { '@type': 'ListItem', position: 2, name: 'RMD Table by Age', item: 'https://iracalculator.online/rmd-table/index.html' }
    ]
  },
  bodyHtml: `
    <div class="quick-answer-box">
      <span class="quick-answer-label">How to use this table</span>
      <p>Pick your age below to see your exact IRS Uniform Lifetime Table (Table III) factor, distribution percentage, and pre-computed RMD dollar amounts from $50,000 to $2,000,000. Source: <a href="https://www.irs.gov/publications/p590b" target="_blank" rel="noopener noreferrer">IRS Publication 590-B</a>.</p>
    </div>
    <div class="pseo-grid">
      ${ageCards.map(a => `
        <a class="pseo-state-pill" href="${a.urlPath}">
          <strong>Age ${a.age} RMD</strong>
          <span class="pseo-rate">Factor ${a.divisor.toFixed(1)} (${a.pct.toFixed(2)}%)</span>
          <span class="pseo-sub">$500k balance: ${fmt(a.rmd500k)}</span>
        </a>
      `).join('')}
    </div>
    <div class="calc-cta-banner">
      <div>
        <h3>Need a custom balance or age (72–105)?</h3>
        <p>Use the interactive RMD Calculator for an exact 10-year schedule and tax estimate.</p>
      </div>
      <a class="btn btn-primary" href="/rmd-calculator.html">Open RMD Calculator</a>
    </div>
  `,
  navActive: 'rmd'
}), 'utf8');

console.log(`Generated ${stateCards.length + 1} state pages and ${ageCards.length + 1} RMD-by-age pages (${stateCards.length + ageCards.length + 2} total).`);
