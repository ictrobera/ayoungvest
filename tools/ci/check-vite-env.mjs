// C-2 / SEC-02 gate (PM0.1-S06): VITE_* variables are shipped to the browser, so their names
// must not look like secrets. Usage: node tools/ci/check-vite-env.mjs [repo-root]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const VITE_NAME = /\bVITE_[A-Za-z0-9_]+\b/g;
const SECRET_LIKE = /KEY|SECRET|TOKEN|PASSWORD/i;
const SOURCE = /\.(?:[cm]?[jt]sx?)$/;

/** @param {{ file: string, text: string }[]} sources */
export function findSecretLikeViteNames(sources) {
  const found = [];
  for (const { file, text } of sources) {
    text.split(/\r?\n/).forEach((line, i) => {
      for (const [name] of line.matchAll(VITE_NAME)) {
        if (SECRET_LIKE.test(name)) found.push({ name, file, line: i + 1 });
      }
    });
  }
  return found;
}

function* walk(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(path);
    else if (SOURCE.test(entry.name)) yield path;
  }
}

function collectSources(root) {
  const web = join(root, 'apps', 'web');
  const envFiles = existsSync(web)
    ? readdirSync(web)
        .filter((n) => n.startsWith('.env'))
        .map((n) => join(web, n))
    : [];
  const paths = [
    join(root, '.env.example'),
    ...envFiles,
    join(web, 'vite.config.ts'),
    ...walk(join(web, 'src')),
  ];
  return paths
    .filter((p) => existsSync(p))
    .map((p) => ({
      file: relative(root, p).replaceAll('\\', '/'),
      text: readFileSync(p, 'utf8'),
    }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[2] ?? '.';
  const found = findSecretLikeViteNames(collectSources(root));
  if (found.length > 0) {
    console.error(
      `check-vite-env: ${found.length} secret-looking VITE_ name(s). VITE_ variables are public ` +
        '(bundled into the browser); never put secrets in them, and rename variables whose names ' +
        'contain KEY, SECRET, TOKEN or PASSWORD.\n' +
        found.map((f) => `${f.file}:${f.line}  ${f.name}`).join('\n'),
    );
    process.exit(1);
  }
  console.log('check-vite-env: no secret-looking VITE_ names found.');
}
