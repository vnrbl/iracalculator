/**
 * Reusable DeveloperCredit component for IRACALCULATOR (iracalculator.online).
 *
 * Works in both Node (Vite build/dev HTML transform, tests) and browser DOM
 * contexts with zero external dependencies, zero scripts, and zero tracking.
 */

export const DEVELOPER_CREDIT_CONFIG = Object.freeze({
  prefix: 'Built by',
  name: 'Vnrbl0',
  href: 'https://vnrblzero.monster/',
  ariaLabel: 'Vnrbl0 (opens in a new tab)',
  newTab: true
});

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveOptions(options = {}) {
  return {
    prefix: options.prefix ?? DEVELOPER_CREDIT_CONFIG.prefix,
    name: options.name ?? DEVELOPER_CREDIT_CONFIG.name,
    href: options.href ?? DEVELOPER_CREDIT_CONFIG.href,
    ariaLabel: options.ariaLabel ?? DEVELOPER_CREDIT_CONFIG.ariaLabel,
    newTab: options.newTab ?? DEVELOPER_CREDIT_CONFIG.newTab
  };
}

/**
 * Render semantic HTML markup for the DeveloperCredit signature.
 */
export function renderDeveloperCreditHtml(options = {}) {
  const cfg = resolveOptions(options);
  const targetAttrs = cfg.newTab
    ? ` target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(cfg.ariaLabel)}"`
    : '';
  const iconSvg = cfg.newTab
    ? '<svg class="developer-credit-icon" width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3.5 8.5 8.5 3.5M4.25 3.5H8.5v4.25"/></svg>'
    : '';

  return `<p class="developer-credit" data-component="developer-credit"><span class="developer-credit-prefix">${escapeHtml(cfg.prefix)}</span> <a class="developer-credit-link" href="${escapeHtml(cfg.href)}"${targetAttrs}><span class="developer-credit-name">${escapeHtml(cfg.name)}</span>${iconSvg}</a></p>`;
}

/**
 * Build the same DeveloperCredit element via safe DOM APIs (no innerHTML).
 */
export function createDeveloperCreditElement(doc = document, options = {}) {
  const cfg = resolveOptions(options);
  const p = doc.createElement('p');
  p.className = 'developer-credit';
  p.setAttribute('data-component', 'developer-credit');

  const prefixEl = doc.createElement('span');
  prefixEl.className = 'developer-credit-prefix';
  prefixEl.textContent = cfg.prefix;

  const link = doc.createElement('a');
  link.className = 'developer-credit-link';
  link.setAttribute('href', cfg.href);
  if (cfg.newTab) {
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
    link.setAttribute('aria-label', cfg.ariaLabel);
  }

  const nameEl = doc.createElement('span');
  nameEl.className = 'developer-credit-name';
  nameEl.textContent = cfg.name;
  link.appendChild(nameEl);

  if (cfg.newTab) {
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(svgNs, 'svg');
    svg.setAttribute('class', 'developer-credit-icon');
    svg.setAttribute('width', '11');
    svg.setAttribute('height', '11');
    svg.setAttribute('viewBox', '0 0 12 12');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.5');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');

    const path = doc.createElementNS(svgNs, 'path');
    path.setAttribute('d', 'M3.5 8.5 8.5 3.5M4.25 3.5H8.5v4.25');
    svg.appendChild(path);
    link.appendChild(svg);
  }

  p.appendChild(prefixEl);
  p.appendChild(doc.createTextNode(' '));
  p.appendChild(link);
  return p;
}

const FOOTER_BOTTOM_COPYRIGHT_RE = /(<div\s+class="(?:container\s+)?footer-bottom">\s*)(<p>[\s\S]*?<\/p>)/i;

/**
 * Pure, idempotent HTML transform that integrates DeveloperCredit inline beside
 * the existing copyright row inside `.footer-bottom`. Pages without a
 * `.footer-bottom` container (e.g. immersive views) are returned untouched.
 */
export function injectDeveloperCreditIntoHtml(html, options = {}) {
  if (typeof html !== 'string' || html.includes('data-component="developer-credit"')) {
    return html;
  }
  if (!FOOTER_BOTTOM_COPYRIGHT_RE.test(html)) {
    return html;
  }
  const creditHtml = renderDeveloperCreditHtml(options);
  return html.replace(
    FOOTER_BOTTOM_COPYRIGHT_RE,
    (_, openTag, copyrightParagraph) =>
      `${openTag}<div class="footer-bottom-meta">\n        ${copyrightParagraph}\n        ${creditHtml}\n      </div>`
  );
}
