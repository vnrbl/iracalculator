import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { defineConfig } from 'vite';
import { injectDeveloperCreditIntoHtml } from './assets/js/components/developer-credit.js';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

function developerCreditPlugin() {
  return {
    name: 'iracalculator-developer-credit',
    transformIndexHtml(html) {
      return injectDeveloperCreditIntoHtml(html);
    }
  };
}

function collectHtmlInputs() {
  const inputs = {};
  const dirs = ['', 'guides', 'states', 'rmd-table'];
  for (const relDir of dirs) {
    const absDir = relDir ? join(rootDir, relDir) : rootDir;
    if (!fs.existsSync(absDir)) continue;
    for (const file of fs.readdirSync(absDir)) {
      if (!file.endsWith('.html')) continue;
      const key = (relDir ? `${relDir}/${file}` : file).replace(/[^a-zA-Z0-9]+/g, '_');
      inputs[key] = resolve(absDir, file);
    }
  }
  return inputs;
}

export default defineConfig({
  plugins: [developerCreditPlugin()],
  build: {
    rollupOptions: {
      input: collectHtmlInputs()
    }
  }
});
