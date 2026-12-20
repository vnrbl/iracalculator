/**
 * Automated SEO CI Guardrail — runs against dist/ after `vite build`.
 * Fails with exit code 1 if any page violates SEO, schema, link, or sitemap rules.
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

for (const file of htmlFiles) {
  const rel = path.relative(distDir, file).replace(/\\/g, '/');
  const html = fs.readFileSync(file, 'utf8');
  const url = rel === 'index.html' ? `${origin}/` : `${origin}/${rel}`;
  builtUrls.add(url);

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

  // 4. Canonical check
  const canonMatch = html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i);
  if (!canonMatch || !canonMatch[1].startsWith('https://iracalculator.online/')) {
    errors.push(`[${rel}] Missing or invalid canonical tag: ${canonMatch ? canonMatch[1] : 'none'}`);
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

  // 7. Internal links check
  const hrefRegex = /href="(\/[^"#?]*)/g;
  let hrefMatch;
  while ((hrefMatch = hrefRegex.exec(html)) !== null) {
    const targetPath = hrefMatch[1];
    if (targetPath === '/') continue;
    const candidate = path.join(distDir, targetPath.replace(/^\/+/, ''));
    if (!fs.existsSync(candidate)) {
      errors.push(`[${rel}] Broken internal link: ${targetPath}`);
    }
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

// 9. Verify critical root SEO assets
for (const asset of ['robots.txt', 'llms.txt', '_headers', 'assets/og-preview.png']) {
  if (!fs.existsSync(path.join(distDir, asset))) {
    errors.push(`Missing dist/${asset}`);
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

if (errors.length > 0) {
  console.error(`\nSEO CHECK FAILED (${errors.length} issue(s)):\n`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(`\nSEO CHECK PASSED — ${htmlFiles.length} pages audited, 0 errors (titles, meta, H1, canonical, OG, JSON-LD, internal links, sitemap, robots/llms/og-preview).`);
