// Runs the local load test (PP1.14-S08, D-601): the built API against `ayoungvest_load` with every
// rate limit raised except sign-in's per-email rule, then k6 (grafana/k6 2.4.0, pinned by digest)
// with load/k6/scenarios.js. Results: the summary on screen and load/results/summary.json.
// Needs `npm run load:setup` first and the API built (`npm run build -w @ayoungvest/api`).
// Usage: npm run load:run [-- --vus 100]
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { toLoadUrl } from '../apps/api/scripts/with-load-db.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = join(root, 'apps/api');
const K6 =
  'grafana/k6:2.4.0@sha256:d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276';
const PORT = 3000;
const vus = process.argv.includes('--vus')
  ? process.argv[process.argv.indexOf('--vus') + 1]
  : '100';

try {
  process.loadEnvFile(join(apiDir, '.env'));
} catch {
  // The variables come from the environment.
}
const database = toLoadUrl(process.env.DATABASE_URL_TEST);
if (!database) {
  console.error('load:run: DATABASE_URL_TEST must be a local postgres URL.');
  process.exit(1);
}

// Every limit raised so the run measures the work, not the 429s; sign-in keeps its per-email rule
// (10 in 15 minutes) for the scenario that checks it (D-601 Q-4).
const RAISED = { windowSec: 60, max: 10_000 };
const overrides = Object.fromEntries(
  [
    'signUp',
    'passwordForgot',
    'passwordReset',
    'resendVerification',
    'post',
    'comment',
    'connectionRequest',
    'deletionLink',
    'dataRequest',
    'appeal',
    'report',
    'connectionsList',
    'likersList',
    'mentionSearch',
    'searchMember',
    'searchNewAccount',
    'searchVisitor',
    'emailInvite',
    'message',
    'ai',
    'upload',
    'health',
    'errorTest',
    'cspReport',
  ].map((name) => [
    name,
    [
      { ...RAISED, keyBy: 'ip' },
      { ...RAISED, keyBy: 'user' },
    ],
  ]),
);
overrides.signIn = [
  { windowSec: 900, max: 10, keyBy: 'email' },
  { windowSec: 900, max: 10_000, keyBy: 'ip' },
];

const api = spawn(process.execPath, ['dist/main.js'], {
  cwd: apiDir,
  stdio: ['ignore', 'ignore', 'inherit'],
  env: {
    ...process.env,
    DATABASE_URL: database,
    PORT: String(PORT),
    LOG_LEVEL: 'warn',
    WORKER_MODE: 'separate', // no job workers in this process
    RATE_LIMIT_OVERRIDES: JSON.stringify(overrides),
  },
});
const stop = () => api.kill();
process.on('exit', stop);

let up = false;
for (let i = 0; i < 60 && !up; i += 1) {
  await new Promise((r) => setTimeout(r, 1_000));
  up = await fetch(`http://localhost:${PORT}/api/v1/health/live`).then(
    (r) => r.ok,
    () => false,
  );
}
if (!up) {
  console.error('load:run: the API did not start (is port 3000 free, and the API built?).');
  process.exit(1);
}

const results = join(root, 'load/results');
mkdirSync(results, { recursive: true });
chmodSync(results, 0o777); // the k6 container writes the summary as its own user
const k6 = spawnSync(
  'docker',
  [
    'run',
    '--rm',
    '--network',
    'host',
    '-v',
    `${join(root, 'load')}:/load`,
    '-w',
    '/',
    '-e',
    `API=http://localhost:${PORT}/api/v1`,
    '-e',
    `VUS=${vus}`,
    ...(process.env.LOAD_PASSWORD ? ['-e', `LOAD_PASSWORD=${process.env.LOAD_PASSWORD}`] : []),
    K6,
    'run',
    '--quiet',
    '/load/k6/scenarios.js',
  ],
  { stdio: 'inherit' },
);
stop();
// Thresholds are reported, not gating (D-601 Q-1): k6's exit code 99 (a threshold missed) isn't a failure here.
process.exit(k6.status === 99 ? 0 : (k6.status ?? 1));
