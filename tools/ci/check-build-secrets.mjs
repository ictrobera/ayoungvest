// No server value may reach the web build (PP1.14-S02, SEC-02, D-595 Q-6). CI sets a canary in a
// non-VITE_ variable on the build step; this fails if the canary, or the value of any secret-looking
// variable in the environment (KEY, SECRET, TOKEN, PASSWORD, DSN; VITE_ ones are public by design),
// appears anywhere in the built files. Run after `vite build` with the same environment.
// Usage: AV_BUILD_CANARY=… node tools/ci/check-build-secrets.mjs [dist-dir]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CANARY_VARIABLE = 'AV_BUILD_CANARY';
const SECRET_LIKE = /KEY|SECRET|TOKEN|PASSWORD|DSN/i;
/** Shorter values (flags, ports, "true") would match by chance. */
const MIN_LENGTH = 12;

/** The values to look for, by variable name: the canary and every secret-looking variable. */
export function watchedValues(env) {
  const watched = {};
  for (const [name, value] of Object.entries(env)) {
    if (typeof value !== 'string' || value.length < MIN_LENGTH || name.startsWith('VITE_'))
      continue;
    if (name === CANARY_VARIABLE || SECRET_LIKE.test(name)) watched[name] = value;
  }
  return watched;
}

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else yield path;
  }
}

/** Where watched values appear, as `{ file, variable }` (never the value itself). */
export function findSecrets(dist, watched) {
  const found = [];
  for (const path of walk(dist)) {
    const text = readFileSync(path).toString('latin1');
    for (const [variable, value] of Object.entries(watched)) {
      if (text.includes(value)) {
        found.push({ file: relative(dist, path).replaceAll('\\', '/'), variable });
      }
    }
  }
  return found;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = process.argv[2] ?? 'apps/web/dist';
  if (!existsSync(dist)) {
    console.error(`check-build-secrets: ${dist} not found; run the production build first.`);
    process.exit(1);
  }
  if ((process.env[CANARY_VARIABLE] ?? '').length < MIN_LENGTH) {
    console.error(
      `check-build-secrets: ${CANARY_VARIABLE} must be set (${MIN_LENGTH}+ characters) on the build and on this step.`,
    );
    process.exit(1);
  }
  const watched = watchedValues(process.env);
  const found = findSecrets(dist, watched);
  if (found.length > 0) {
    console.error(
      `check-build-secrets: server values in the web build (${found.length}):\n` +
        found.map(({ file, variable }) => `${file}  ${variable}`).join('\n'),
    );
    process.exit(1);
  }
  console.log(
    `check-build-secrets: none of ${Object.keys(watched).length} watched value(s) in the web build.`,
  );
}
