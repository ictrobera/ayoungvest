// Runs an npm script in every workspace that defines it, or prints a clear notice when none
// does yet (PM0.1-S05: test:int arrives in M0.2, e2e in M0.3).
// Usage: node tools/ci/run-if-defined.mjs <script> "<notice>"
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const [script, notice] = process.argv.slice(2);
const defined = ['packages', 'apps']
  .filter((dir) => existsSync(dir))
  .flatMap((dir) => readdirSync(dir).map((name) => join(dir, name, 'package.json')))
  .filter((file) => existsSync(file) && JSON.parse(readFileSync(file, 'utf8')).scripts?.[script]);

if (defined.length === 0) {
  console.log(notice);
  process.exit(0);
}
const run = spawnSync('npm', ['run', script, '--workspaces', '--if-present'], {
  stdio: 'inherit',
  shell: true,
});
process.exit(run.status ?? 1);
