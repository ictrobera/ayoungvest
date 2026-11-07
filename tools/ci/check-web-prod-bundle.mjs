// Dev-only code must never ship (PM0.3-S06, A-3/D-199): scans the production web build for markers
// of the dev session override, the component gallery and the pseudo-locale files. Run after `vite build` (CI build job).
// Usage: node tools/ci/check-web-prod-bundle.mjs [dist-dir]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// `en-XA` alone is the pseudo-locale's name constant (allowed); its files must not be bundled.
export const DEV_MARKERS = [
  'av:dev-session',
  'VITE_DEV_SESSION',
  '__AV_DEV_ONLY__',
  'dev/components', // the component gallery route (PM0.3-S11)
  'This is a placeholder for the AyoungVest', // v0 legal drafts never ship (PP1.1-S01, D-229)
  'locales/en-XA/',
];

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (entry.name.endsWith('.js')) yield path;
  }
}

/** Markers found per file, as `{ file, marker }`, file paths relative to `dist`. */
export function findDevMarkers(dist) {
  const found = [];
  for (const path of walk(dist)) {
    const text = readFileSync(path, 'utf8');
    for (const marker of DEV_MARKERS) {
      if (text.includes(marker))
        found.push({ file: relative(dist, path).replaceAll('\\', '/'), marker });
    }
  }
  return found;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = process.argv[2] ?? 'apps/web/dist';
  if (!existsSync(dist)) {
    console.error(`check-web-prod-bundle: ${dist} not found; run the production build first.`);
    process.exit(1);
  }
  const found = findDevMarkers(dist);
  if (found.length > 0) {
    console.error(
      `check-web-prod-bundle: dev-only code in the production build (${found.length}):\n` +
        found.map(({ file, marker }) => `${file}  ${marker}`).join('\n'),
    );
    process.exit(1);
  }
  console.log('check-web-prod-bundle: no dev-only markers in the production build.');
}
