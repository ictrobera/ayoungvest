// Starts the API for the full-stack browser tests (PP1.1-S10, D-244): builds the API once (skipped
// when E2E_SKIP_BUILD is set, as in CI after its build step), then runs dist/main.js against the
// TEST database (DATABASE_URL = DATABASE_URL_TEST), with APP_ORIGIN set to the test web server so
// the API accepts its requests and emails link back to it, and API_ORIGIN the same, so file links
// go through the web server's /api as on Yegara (one origin, PP1.14-Y5). Uploaded files go to a
// folder of their own under the system's temp folder. The API runs the background jobs itself
// (PP1.14-H1). Playwright waits for GET /api/v1/health/live, and stops this process at the end.
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const apiDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../../api');
process.chdir(apiDir);
try {
  process.loadEnvFile('.env');
} catch {
  // CI provides the variables directly.
}
if (!process.env.DATABASE_URL_TEST) {
  console.error('start-api: DATABASE_URL_TEST is not set');
  process.exit(1);
}

if (!process.env.E2E_SKIP_BUILD) {
  const build = spawnSync('npm', ['run', 'build'], { stdio: 'inherit', shell: true });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

const origin = process.env.E2E_APP_ORIGIN ?? 'http://localhost:4173';
const env = {
  ...process.env,
  DATABASE_URL: process.env.DATABASE_URL_TEST,
  APP_ORIGIN: origin,
  API_ORIGIN: origin,
  STORAGE_DIR: join(tmpdir(), 'ayoungvest-e2e-files'),
};
const children = ['dist/main.js'].map((entry) =>
  spawn(process.execPath, [entry], { stdio: 'inherit', env }),
);
const stop = () => {
  for (const child of children) child.kill();
};
for (const child of children) {
  child.on('exit', (code) => {
    stop();
    process.exit(code ?? 1);
  });
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
process.on('exit', stop);
