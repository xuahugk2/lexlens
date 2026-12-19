#!/usr/bin/env node
// Dev-only diagnostic: prints lines that look like page numbers but stayed inside an Article.
// Usage (after `npm run build`): node scripts/find-stray-numbers.mjs test-data/bo-luat-hinh-su.pdf
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { extractPages } = require('../backend/dist/backend/src/text/pdf-extractor.js');
const { splitIntoUnits } = require('../backend/dist/backend/src/text/split-units.js');

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/find-stray-numbers.mjs <pdf>');
  process.exit(1);
}
const pages = await extractPages(readFileSync(file));
const STRAY = /^\s*(-\s*)?\d{1,4}(\s*-)?\s*$/;
const suspect = new Set();
for (const u of splitIntoUnits(pages)) {
  const lines = u.text.split('\n');
  lines.forEach((l, i) => {
    if (!STRAY.test(l)) return;
    for (let n = u.pageStart; n <= u.pageEnd; n++) suspect.add(n);
    console.log(`--- ${u.label} (pages ${u.pageStart}-${u.pageEnd}), line ${i + 1}`);
    for (let k = Math.max(0, i - 2); k <= Math.min(lines.length - 1, i + 2); k++)
      console.log(`${k === i ? '>>' : '  '} ${JSON.stringify(lines[k])}`);
  });
}
// the last 4 lines of the pages involved, to see what sits below the number
for (const n of [...suspect].sort((a, b) => a - b)) {
  const ls = (pages[n - 1] ?? '').split(/\r?\n/).filter((l) => l.trim());
  console.log(`page ${n} last lines:`, JSON.stringify(ls.slice(-4)));
}
if (suspect.size === 0) console.log('No stray page-number lines found.');
