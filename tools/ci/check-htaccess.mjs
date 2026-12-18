// The web on Yegara's LiteSpeed (PP1.14-Y5, D-666): the built `.htaccess` must send exactly the
// security headers of apps/web/edge/security-headers.ts, `web-headers.json` (the headers the API
// sends with its link-preview pages) must hold the same, and the rewrites into the API must be
// exactly the API's SITE_REWRITES (apps/api/src/modules/web/site-paths.ts). Run after `vite build`
// (CI build job), like check-csp-hash.mjs.
// Usage: node tools/ci/check-htaccess.mjs [dist-dir]
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const quote = (value) => `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;

/** The problems found, as sentences; empty when the files match the sources. */
export function checkHtaccess(htaccess, headersJson, { headers, rewrites }) {
  const problems = [];
  const lines = htaccess.split('\n').map((line) => line.trim());

  const sent = lines.filter((line) => /^Header always set \S+ /.test(line));
  for (const [name, value] of Object.entries(headers)) {
    const expected = `Header always set ${name} ${quote(value)} env=!AV_API`;
    if (!sent.includes(expected))
      problems.push(`.htaccess doesn't send ${name} as the source says`);
  }
  for (const line of sent) {
    const name = line.split(' ')[3];
    if (!(name in headers)) problems.push(`.htaccess sends ${name}, which the source doesn't`);
  }

  const toApi = lines.filter((line) => /^RewriteRule \S+ \/api\//.test(line));
  const expectedRules = rewrites.map(([pattern, target]) => `RewriteRule ${pattern} ${target} [L]`);
  for (const rule of expectedRules) {
    if (!toApi.includes(rule)) problems.push(`.htaccess lacks the API's rewrite: ${rule}`);
  }
  for (const rule of toApi) {
    if (!expectedRules.includes(rule)) problems.push(`.htaccess rewrites into the API: ${rule}`);
  }

  let json = null;
  try {
    json = JSON.parse(headersJson);
  } catch {
    problems.push('web-headers.json is not JSON');
  }
  if (json !== null && JSON.stringify(json) !== JSON.stringify(headers)) {
    problems.push("web-headers.json differs from the source's headers");
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = process.argv[2] ?? 'apps/web/dist';
  const files = ['.htaccess', 'web-headers.json'].map((name) => join(dist, name));
  const missing = files.filter((file) => !existsSync(file));
  if (missing.length > 0) {
    console.error(
      `check-htaccess: ${missing.join(', ')} not found; run the production build first.`,
    );
    process.exit(1);
  }
  const { securityHeaders } = await import('../../apps/web/edge/security-headers.ts');
  const { SITE_REWRITES } = await import('../../apps/api/src/modules/web/site-paths.ts');
  const [htaccess, headersJson] = files.map((file) => readFileSync(file, 'utf8'));
  const problems = checkHtaccess(htaccess, headersJson, {
    headers: securityHeaders(),
    rewrites: SITE_REWRITES,
  });
  if (problems.length > 0) {
    console.error(
      'check-htaccess: the built .htaccess and its sources differ.\n' +
        problems.map((problem) => `  ${problem}\n`).join('') +
        'Rebuild the web app; keep apps/web/edge/htaccess.ts and the API site-paths.ts in step.',
    );
    process.exit(1);
  }
  console.log(
    `check-htaccess: ${Object.keys(securityHeaders()).length} headers and ` +
      `${SITE_REWRITES.length} API rewrites match.`,
  );
}
