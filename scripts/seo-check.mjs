/**
 * Automated SEO CI Guardrail — runs against dist/ after `vite build`.
 * Fails with exit code 1 if any page violates SEO, schema, link, privacy, CSP, or sitemap rules.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');
const origin = 'https://iracalculator.online';

function walkHtml(dir, out = []) {
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) walkHtml(full, out);
    else if (item.name.endsWith('.html')) out.push(full);
  }
  return out;
}

function decodeEntities(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

const errors = [];
const htmlFiles = walkHtml(distDir).sort();
const seenTitles = new Map();
const seenDescs = new Map();
const builtUrls = new Set();
const incomingLinks = new Map(); // canonicalUrl -> Set(sourceRel)

for (const file of htmlFiles) {
  const rel = path.relative(distDir, file).replace(/\\/g, '/');
  const url = rel === 'index.html' ? `${origin}/` : `${origin}/${rel}`;
  builtUrls.add(url);
  incomingLinks.set(url, new Set());
}

for (const file of htmlFiles) {
  const rel = path.relative(distDir, file).replace(/\\/g, '/');
  const html = fs.readFileSync(file, 'utf8');
  const expectedCanonical = rel === 'index.html' ? `${origin}/` : `${origin}/${rel}`;

  // 1. Title check
  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  if (!titleMatch) {
    errors.push(`[${rel}] Missing <title>`);
  } else {
    const title = decodeEntities(titleMatch[1].trim());
    if (title.length < 30 || title.length > 65) {
      errors.push(`[${rel}] <title> length ${title.length} outside 30–65: "${title}"`);
    }
    if (seenTitles.has(title)) {
      errors.push(`[${rel}] Duplicate <title> also used by ${seenTitles.get(title)}`);
    } else {
      seenTitles.set(title, rel);
    }
  }

  // 2. Meta description check
  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  if (!descMatch) {
    errors.push(`[${rel}] Missing <meta name="description">`);
  } else {
    const desc = decodeEntities(descMatch[1].trim());
    if (desc.length < 100 || desc.length > 165) {
      errors.push(`[${rel}] Meta description length ${desc.length} outside 100–165 (${desc.slice(0, 60)}...)`);
    }
    if (seenDescs.has(desc)) {
      errors.push(`[${rel}] Duplicate meta description also used by ${seenDescs.get(desc)}`);
    } else {
      seenDescs.set(desc, rel);
    }
  }

  // 3. Single H1 check
  const h1Count = (html.match(/<h1\b/gi) || []).length;
  if (h1Count !== 1) {
    errors.push(`[${rel}] Expected exactly 1 <h1>, found ${h1Count}`);
  }

  // 4. Exact self-referencing canonical check (Check #12)
  const canonMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i);
  if (!canonMatch) {
    errors.push(`[${rel}] Missing canonical tag`);
  } else if (canonMatch[1].trim() !== expectedCanonical) {
    errors.push(`[${rel}] Canonical mismatch: got "${canonMatch[1]}", expected "${expectedCanonical}"`);
  }

  // 5. Open Graph tags
  for (const prop of ['og:title', 'og:description', 'og:image']) {
    if (!new RegExp(`<meta\\s+property="${prop}"\\s+content="[^"]+"`, 'i').test(html)) {
      errors.push(`[${rel}] Missing ${prop}`);
    }
  }

  // 6. JSON-LD syntax check
  const ldRegex = /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi;
  let ldMatch;
  while ((ldMatch = ldRegex.exec(html)) !== null) {
    try {
      JSON.parse(ldMatch[1]);
    } catch (err) {
      errors.push(`[${rel}] Invalid JSON-LD: ${err.message}`);
    }
  }

  // 7. Internal links check + incoming graph (for orphan detection)
  const hrefAllRegex = /href="(\/[^"]*)"/g;
  let hrefMatch;
  while ((hrefMatch = hrefAllRegex.exec(html)) !== null) {
    const rawHref = hrefMatch[1];
    // 13. Zero balance/income query or fragment leaks
    if (/(?:[?&#])(bal|inc|balance|income)=/i.test(rawHref)) {
      errors.push(`[${rel}] Privacy leak in href (contains balance/income param): ${rawHref}`);
    }

    const targetPath = rawHref.split('#')[0].split('?')[0];
    if (targetPath === '/' || targetPath === '') {
      if (rel !== 'index.html') incomingLinks.get(`${origin}/`)?.add(rel);
      continue;
    }

    const candidate = path.join(distDir, targetPath.replace(/^\/+/, ''));
    if (!fs.existsSync(candidate)) {
      errors.push(`[${rel}] Broken internal link: ${targetPath}`);
    } else if (targetPath.endsWith('.html')) {
      const targetUrl = `${origin}${targetPath}`;
      if (targetUrl !== expectedCanonical && incomingLinks.has(targetUrl)) {
        incomingLinks.get(targetUrl).add(rel);
      }
    }
  }
}

// 14. Zero orphan pages check
for (const [url, sources] of incomingLinks.entries()) {
  if (url === `${origin}/`) continue;
  if (sources.size === 0) {
    errors.push(`[ORPHAN] Page has 0 incoming internal HTML links: ${url}`);
  }
}

// 8. Sitemap completeness check
const sitemapPath = path.join(distDir, 'sitemap.xml');
if (!fs.existsSync(sitemapPath)) {
  errors.push('Missing dist/sitemap.xml');
} else {
  const xml = fs.readFileSync(sitemapPath, 'utf8');
  const sitemapUrls = new Set([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1].trim()));
  for (const u of builtUrls) {
    if (!sitemapUrls.has(u)) errors.push(`Built page missing from sitemap.xml: ${u}`);
  }
  for (const u of sitemapUrls) {
    if (!builtUrls.has(u)) errors.push(`Stale URL in sitemap.xml not in dist/: ${u}`);
  }
}

// 9. Verify critical root SEO & security assets
for (const asset of ['robots.txt', 'llms.txt', '_headers', 'theme-init.js', 'assets/og-preview.png']) {
  if (!fs.existsSync(path.join(distDir, asset))) {
    errors.push(`Missing dist/${asset}`);
  }
}

// 11. Strict CSP guardrail: zero executable inline <script> blocks or inline on*= event handlers
for (const file of htmlFiles) {
  const rel = path.relative(distDir, file).replace(/\\/g, '/');
  const html = fs.readFileSync(file, 'utf8');
  const scriptRegex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let sm;
  while ((sm = scriptRegex.exec(html)) !== null) {
    const attrs = sm[1] || '';
    const isJsonLd = /type=["']application\/ld\+json["']/i.test(attrs);
    const hasSrc = /\bsrc=["'][^"']+["']/i.test(attrs);
    if (!isJsonLd && !hasSrc) {
      errors.push(`[${rel}] Executable inline <script> found (violates script-src 'self' CSP)`);
    }
  }
  const inlineHandler = html.match(/\bon(click|submit|change|input|load|error|mouseover|focus|blur|keydown|keyup)=/i);
  if (inlineHandler) {
    errors.push(`[${rel}] Inline event handler "${inlineHandler[0]}" found (violates CSP)`);
  }
}

// 10. Guard against invalid absolute source URLs in _redirects (Cloudflare Workers error 100324)
const redirectsPath = path.join(distDir, '_redirects');
if (fs.existsSync(redirectsPath)) {
  const lines = fs.readFileSync(redirectsPath, 'utf8').split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const source = line.split(/\s+/)[0];
    if (/^https?:\/\//i.test(source)) {
      errors.push(`[_redirects:${idx + 1}] Invalid absolute source URL "${source}" (Cloudflare Workers requires relative source paths starting with "/")`);
    }
  });
}

// 15. Verify dist/robots.txt declares Sitemap and does not block major search or AI crawlers
const robotsPath = path.join(distDir, 'robots.txt');
if (fs.existsSync(robotsPath)) {
  const robotsText = fs.readFileSync(robotsPath, 'utf8');
  if (!robotsText.includes('Sitemap: https://iracalculator.online/sitemap.xml')) {
    errors.push('[robots.txt] Missing Sitemap: https://iracalculator.online/sitemap.xml');
  }
  const requiredAllowedBots = [
    'Googlebot',
    'Bingbot',
    'GPTBot',
    'OAI-SearchBot',
    'ChatGPT-User',
    'ClaudeBot',
    'Claude-SearchBot',
    'Claude-User',
    'PerplexityBot',
    'Perplexity-User',
    'CCBot'
  ];
  const blocks = robotsText.split(/\r?\n\s*\r?\n/);
  for (const bot of requiredAllowedBots) {
    const botRe = new RegExp(`^User-agent:\\s*${bot.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\s*$`, 'im');
    const matchingBlocks = blocks.filter(b => botRe.test(b));
    if (matchingBlocks.length === 0) {
      errors.push(`[robots.txt] Missing explicit rule block for User-agent: ${bot}`);
      continue;
    }
    for (const b of matchingBlocks) {
      if (/^Disallow:\s*\/\s*$/im.test(b)) {
        errors.push(`[robots.txt] Unexpected "Disallow: /" block for User-agent: ${bot}`);
      }
      if (!/^Allow:\s*\/\s*$/im.test(b)) {
        errors.push(`[robots.txt] Missing "Allow: /" directive for User-agent: ${bot}`);
      }
    }
  }
}

// 16. Verify wrangler.json sets html_handling: "none" and every sitemap URL maps directly to a dist/ HTML file
const wranglerPath = path.join(rootDir, 'wrangler.json');
if (!fs.existsSync(wranglerPath)) {
  errors.push('[wrangler.json] Missing wrangler.json');
} else {
  try {
    const wranglerCfg = JSON.parse(fs.readFileSync(wranglerPath, 'utf8'));
    if (wranglerCfg?.assets?.html_handling !== 'none') {
      errors.push(
        `[wrangler.json] Expected assets.html_handling === "none" (got ${JSON.stringify(wranglerCfg?.assets?.html_handling)}) so .html sitemap URLs return 200 without 307 redirects`
      );
    }
  } catch (err) {
    errors.push(`[wrangler.json] Failed to parse wrangler.json: ${err.message}`);
  }
}

if (fs.existsSync(sitemapPath)) {
  const xml = fs.readFileSync(sitemapPath, 'utf8');
  const sitemapUrls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1].trim());
  for (const loc of sitemapUrls) {
    if (!loc.startsWith(origin)) {
      errors.push(`[sitemap.xml] URL does not start with ${origin}: ${loc}`);
      continue;
    }
    const rel = loc.slice(origin.length);
    if (rel === '/index.html') {
      errors.push('[sitemap.xml] Root must be listed as "/" rather than "/index.html"');
      continue;
    }
    const distFile = rel === '/' ? path.join(distDir, 'index.html') : path.join(distDir, rel.replace(/^\/+/, ''));
    if (!fs.existsSync(distFile) || !distFile.endsWith('.html')) {
      errors.push(`[sitemap.xml] URL does not map directly to an HTML asset in dist/: ${loc}`);
    }
  }
}

// 17. Verify every quoted percentage inside <main> on methodology.html & states/index.html has an inline https:// source link
for (const citedRel of ['methodology.html', 'states/index.html']) {
  const citedPath = path.join(distDir, citedRel);
  if (!fs.existsSync(citedPath)) {
    errors.push(`[${citedRel}] Missing expected page for citation check`);
    continue;
  }
  const fullHtml = fs.readFileSync(citedPath, 'utf8');
  const mainMatch = fullHtml.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (!mainMatch) {
    errors.push(`[${citedRel}] Missing <main> element for percentage citation check`);
    continue;
  }
  const mainHtml = mainMatch[1];
  const blockRegex = /<(p|li|th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let bm;
  while ((bm = blockRegex.exec(mainHtml)) !== null) {
    const tag = bm[1].toLowerCase();
    const inner = bm[2];
    const visibleText = inner.replace(/<[^>]+>/g, ' ');
    if (/\d+(?:\.\d+)?%/.test(visibleText) && !/href="https:\/\//i.test(inner)) {
      errors.push(`[${citedRel}] <${tag}> quotes percentage without inline https:// source link: "${visibleText.trim().slice(0, 80)}"`);
    }
  }
}

// 18. Verify every built page contains exactly one semantic DeveloperCredit attribution
for (const file of htmlFiles) {
  const rel = path.relative(distDir, file).replace(/\\/g, '/');
  const html = fs.readFileSync(file, 'utf8');
  const creditMatches = html.match(/data-component="developer-credit"/g) || [];
  if (creditMatches.length !== 1) {
    errors.push(`[${rel}] Expected exactly 1 data-component="developer-credit", found ${creditMatches.length}`);
    continue;
  }
  const blockMatch = html.match(/<p\b[^>]*data-component="developer-credit"[^>]*>([\s\S]*?)<\/p>/i);
  if (!blockMatch) {
    errors.push(`[${rel}] Malformed developer-credit element`);
    continue;
  }
  const block = blockMatch[1];
  const text = block.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (text !== 'Built by Vnrbl0') {
    errors.push(`[${rel}] Expected developer credit text "Built by Vnrbl0", got "${text}"`);
  }
  if (!/href="https:\/\/vnrblzero\.monster\/"/i.test(block)) {
    errors.push(`[${rel}] Developer credit missing exact href="https://vnrblzero.monster/"`);
  }
  if (!/rel="noopener noreferrer"/i.test(block)) {
    errors.push(`[${rel}] Developer credit missing rel="noopener noreferrer"`);
  }
}

if (errors.length > 0) {
  console.error(`\nSEO CHECK FAILED (${errors.length} issue(s)):\n`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`\nSEO CHECK PASSED — ${htmlFiles.length} pages audited, 0 errors (18 checks: titles, meta, H1, exact self-canonicals, OG, JSON-LD, internal links, 0 orphans, 0 balance URL leaks, strict CSP, sitemap, robots/llms/og-preview, AI crawler access, direct 200 html_handling, inline percentage citations, developer credit).`);
