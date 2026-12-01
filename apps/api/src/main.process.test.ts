// Process-level checks for the bootstrap (PM0.2-S01 §8): a config error exits 1 with a readable
// message and no values; SIGTERM shuts down cleanly with exit 0 within 10 s (Linux/CI only —
// Windows can't deliver a catchable SIGTERM). The worker entry point gets the same checks
// (PM0.2-S06); with no jobs registered it needs no Redis.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';

// tsx as a loader in one process (not the tsx CLI wrapper): the CLI relays SIGTERM to a child and
// SIGKILLs it (exit 143) if the child doesn't confirm within ~60 ms, which made the SIGTERM tests
// flaky under CI load (PM0.2-S09).
const tsxLoader = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;
const mainTs = join(import.meta.dirname, 'main.ts');
const workerTs = join(import.meta.dirname, 'worker.ts');

const baseEnv = {
  APP_ENV: 'development',
  DATABASE_URL: 'postgresql://ayoungvest:ayoungvest@localhost:5432/ayoungvest',
  REDIS_URL: 'redis://localhost:6379',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_REGION: 'us-east-1',
  S3_ACCESS_KEY_ID: 'ayoungvest-local',
  S3_SECRET_ACCESS_KEY: 'ayoungvest-local-secret',
  S3_BUCKET_PUBLIC: 'av-public',
  S3_BUCKET_PRIVATE: 'av-private',
  S3_PUBLIC_BASE_URL: 'http://localhost:9000/av-public',
  S3_FORCE_PATH_STYLE: 'true',
  MAIL_PROVIDER: 'smtp',
  MAIL_SMTP_HOST: 'localhost',
  MAIL_SMTP_PORT: '1025',
  MAIL_FROM: 'AyoungVest <no-reply@localhost>',
  APP_ORIGIN: 'http://localhost:5173',
  API_ORIGIN: 'http://localhost:3000',
  SESSION_SECRET: 'change-me',
  SESSION_COOKIE_NAME: 'av_sid',
  RATE_LIMIT_PEPPER: 'change-me-rate-limit-pepper',
  IP_HASH_SALT: 'change-me-ip-hash-salt',
  PSEUDONYM_SECRET: 'change-me-pseudonym-secret',
};

function start(env: Record<string, string>, entry = mainTs) {
  const child = spawn(
    process.execPath,
    ['--import', tsxLoader, '--conditions=development', entry],
    {
      env: { PATH: process.env.PATH ?? '', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  let output = '';
  child.stdout.on('data', (d: Buffer) => (output += d.toString()));
  child.stderr.on('data', (d: Buffer) => (output += d.toString()));
  const exited = new Promise<number | null>((resolve) => child.on('exit', (code) => resolve(code)));
  return { child, exited, output: () => output };
}

async function waitForOutput(run: ReturnType<typeof start>, text: string): Promise<void> {
  const deadline = Date.now() + 20_000;
  while (!run.output().includes(text) && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 100));
  }
  expect(run.output()).toContain(text);
}

describe('main (process)', () => {
  it('exits 1 with a readable message naming the variable when config is invalid', async () => {
    const { DATABASE_URL: _omit, ...env } = baseEnv;
    void _omit;
    // Fake value used only to prove it never appears in output.
    const run = start({ ...env, PORT: '39124', SESSION_SECRET: 'Zr8Qk1-unique-secret' }); // gitleaks:allow
    expect(await run.exited).toBe(1);
    expect(run.output()).toContain('Invalid configuration');
    expect(run.output()).toContain('DATABASE_URL');
    expect(run.output()).not.toContain('Zr8Qk1');
  }, 30_000);

  it.skipIf(process.platform === 'win32')(
    'shuts down with exit 0 within 10 s on SIGTERM',
    async () => {
      const run = start({ ...baseEnv, PORT: '39123' });
      const deadline = Date.now() + 20_000;
      while (!run.output().includes('API listening') && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 100));
      }
      expect(run.output()).toContain('API listening');
      await waitForOutput(run, 'job workers run in the separate worker process');
      const sentAt = Date.now();
      run.child.kill('SIGTERM');
      expect(await run.exited).toBe(0);
      expect(Date.now() - sentAt).toBeLessThan(10_000);
    },
    40_000,
  );
});

describe('worker (process)', () => {
  it('exits 1 with a readable message when config is invalid', async () => {
    const { REDIS_URL: _omit, ...env } = baseEnv;
    void _omit;
    const run = start(env, workerTs);
    expect(await run.exited).toBe(1);
    expect(run.output()).toContain('REDIS_URL');
  }, 30_000);

  it('keeps running with no jobs registered', async () => {
    const run = start({ ...baseEnv, PORT: '39126' }, workerTs);
    await waitForOutput(run, 'worker started');
    await new Promise((r) => setTimeout(r, 2_000));
    expect(run.child.exitCode).toBeNull();
    run.child.kill();
    await run.exited;
  }, 40_000);

  it.skipIf(process.platform === 'win32')(
    'logs "worker started" with its jobs and exits 0 on SIGTERM',
    async () => {
      const run = start({ ...baseEnv, PORT: '39125' }, workerTs);
      await waitForOutput(run, 'worker started');
      expect(run.output()).toContain('"service":"worker"');
      expect(run.output()).toContain('"workerMode":"separate"');
      run.child.kill('SIGTERM');
      expect(await run.exited).toBe(0);
    },
    40_000,
  );
});
