import { existsSync, readFileSync } from 'node:fs';

// First-load budget (PERF-04, D-247): the JavaScript the browser fetches for the first page, read
// from the built dist/index.html (the entry script and its modulepreload links). Chunks shared only
// between lazy pages aren't counted any more; the old glob over dist/assets/*.js counted them
// (234 kB read for a 179 kB first load, PP1.1-S12). Run after `npm run build`.

const html = 'dist/index.html';
if (!existsSync(html)) throw new Error(`size-limit: ${html} not found; run the build first`);
const files = [
  ...new Set(
    [...readFileSync(html, 'utf8').matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map(
      (m) => `dist/${m[1]}`,
    ),
  ),
];
if (files.length === 0) throw new Error('size-limit: no scripts found in dist/index.html');

export default [{ name: 'Initial JavaScript (PERF-04)', path: files, limit: '250 KB', gzip: true }];
