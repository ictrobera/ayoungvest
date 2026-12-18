// The web CSP allows inline scripts only by hash (PP1.14-S02, SEC-04, D-595 Q-7). This hashes every
// inline script in the built index.html and fails unless the hashes are exactly those in
// apps/web/edge/security-headers.ts, so a changed theme script can't ship with a stale policy (it
// would be blocked once the policy is enforced). Run after `vite build` (CI build job).
// Usage: node tools/ci/check-csp-hash.mjs [dist-dir]
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const INLINE_SCRIPT = /<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
const DATA_TYPE = /\btype=["']?(?:application\/(?:ld\+)?json|importmap)/i;

/** `sha256-…` of every inline script that runs (data blocks such as JSON-LD don't). */
export function inlineScriptHashes(html) {
  const hashes = [];
  for (const match of html.matchAll(INLINE_SCRIPT)) {
    if (DATA_TYPE.test(match[0].slice(0, match[0].indexOf('>')))) continue;
    hashes.push(`sha256-${createHash('sha256').update(match[1], 'utf8').digest('base64')}`);
  }
  return hashes;
}

/** Hashes in the page but not the policy (`missing`), and in the policy but not the page (`stale`). */
export function compareHashes(page, policy) {
  return {
    missing: page.filter((hash) => !policy.includes(hash)),
    stale: policy.filter((hash) => !page.includes(hash)),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = process.argv[2] ?? 'apps/web/dist';
  const index = join(dist, 'index.html');
  if (!existsSync(index)) {
    console.error(`check-csp-hash: ${index} not found; run the production build first.`);
    process.exit(1);
  }
  const { INLINE_SCRIPT_HASHES } = await import('../../apps/web/edge/security-headers.ts');
  // landing.html (LiteSpeed's `/` for visitors, PP1.14-Y5) is index.html with the landing inside.
  const pages = ['index.html', 'landing.html'].filter((name) => existsSync(join(dist, name)));
  let failed = false;
  for (const name of pages) {
    const { missing, stale } = compareHashes(
      inlineScriptHashes(readFileSync(join(dist, name), 'utf8')),
      INLINE_SCRIPT_HASHES,
    );
    if (missing.length > 0 || stale.length > 0) {
      failed = true;
      console.error(
        `check-csp-hash: the inline scripts in ${name} and the CSP hashes differ.\n` +
          missing.map((hash) => `  in the page, not the policy: '${hash}'\n`).join('') +
          stale.map((hash) => `  in the policy, not the page: '${hash}'\n`).join('') +
          'Update INLINE_SCRIPT_HASHES in apps/web/edge/security-headers.ts.',
      );
    }
  }
  if (failed) process.exit(1);
  console.log(
    `check-csp-hash: ${INLINE_SCRIPT_HASHES.length} inline script hash(es) match in ${pages.join(' and ')}.`,
  );
}
