/**
 * Auto-generates public/sitemap.xml from all indexable HTML pages in the repo.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const origin = 'https://iracalculator.online';
const today = new Date().toISOString().slice(0, 10);

function collectUrls() {
  const entries = [];
  const dirs = ['', 'guides', 'states', 'rmd-table'];

  for (const relDir of dirs) {
    const absDir = relDir ? path.join(rootDir, relDir) : rootDir;
    if (!fs.existsSync(absDir)) continue;

    for (const file of fs.readdirSync(absDir).sort()) {
      if (!file.endsWith('.html')) continue;
      const relPath = relDir ? `${relDir}/${file}` : file;
      let loc = `${origin}/${relPath}`;
      let priority = '0.7';
      let changefreq = 'monthly';
      let image = '';

      if (relPath === 'index.html') {
        loc = `${origin}/`;
        priority = '1.0';
        changefreq = 'weekly';
        image = `
    <image:image>
      <image:loc>${origin}/assets/og-preview.png</image:loc>
      <image:title>IRA Calculator 2026 — Inherited, Roth vs. Traditional &amp; RMD Tools</image:title>
    </image:image>`;
      } else if (['roth-vs-traditional-ira-calculator.html', 'rmd-calculator.html', 'methodology.html'].includes(relPath)) {
        priority = '0.9';
        changefreq = 'monthly';
      } else if (relDir === 'guides' || file === 'index.html') {
        priority = '0.8';
        changefreq = 'monthly';
      } else if (['privacy.html', 'terms.html', 'disclaimer.html'].includes(relPath)) {
        priority = '0.3';
        changefreq = 'yearly';
      } else if (['about.html', 'contact.html'].includes(relPath)) {
        priority = '0.5';
        changefreq = 'monthly';
      }

      entries.push({
        loc,
        priorityNum: Number(priority),
        xml: `  <url>
    <loc>${loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>${image}
  </url>`
      });
    }
  }
  entries.sort((a, b) => (b.priorityNum - a.priorityNum) || a.loc.localeCompare(b.loc));
  return entries.map(e => e.xml);
}

const entries = collectUrls();
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${entries.join('\n')}
</urlset>
`;

fs.writeFileSync(path.join(rootDir, 'public', 'sitemap.xml'), xml, 'utf8');
console.log(`Generated public/sitemap.xml with ${entries.length} URLs (lastmod: ${today}).`);
