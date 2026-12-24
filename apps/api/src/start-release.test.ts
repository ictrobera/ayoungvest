import { describe, expect, it } from 'vitest';

// @ts-expect-error -- plain .mjs script without type declarations
import { failureFacts, migrateEnv, summarizeMigrateOutput } from '../scripts/start-release.mjs';

// The hosted start script logs migration names only, never Prisma's raw output (D-189).
describe('summarizeMigrateOutput', () => {
  it('lists applied migrations', () => {
    const out = `Datasource "db": PostgreSQL database "ayoungvest" at "db.example.test"
Applying migration \`0000_init\`
Applying migration \`0001_users\`
The following migration(s) have been applied:`;
    expect(summarizeMigrateOutput(out)).toEqual({
      applied: ['0000_init', '0001_users'],
      failed: [],
      upToDate: false,
    });
  });

  it('recognizes "no pending migrations"', () => {
    expect(summarizeMigrateOutput('No pending migrations to apply.').upToDate).toBe(true);
  });

  it('names the failed migration', () => {
    const out = `Applying migration \`0002_bad\`
Error: P3018
A migration failed to apply. New migrations cannot be applied before the error is recovered from.
Migration name: 0002_bad
Database error code: 42P07`;
    expect(summarizeMigrateOutput(out)).toMatchObject({
      applied: ['0002_bad'],
      failed: ['0002_bad'],
    });
  });

  it('names a migration reported as failed earlier (P3009)', () => {
    const out = 'Error: P3009\nThe `0003_x` migration started at 2026-10-24 12:00:00 UTC failed';
    expect(summarizeMigrateOutput(out).failed).toEqual(['0003_x']);
  });
});

// A failed run is described without Prisma's text (Y11, D-684).
describe('failureFacts', () => {
  const summary = { applied: [], failed: [], upToDate: false };
  it('reports the exit status and the Prisma code', () => {
    expect(failureFacts({ result: { status: 1, signal: null }, summary, code: 'P1001' })).toEqual({
      applied: [],
      failed: [],
      prismaCode: 'P1001',
      status: 1,
    });
  });

  it('reports a signal or a spawn error instead', () => {
    expect(failureFacts({ result: { status: null, signal: 'SIGKILL' }, summary })).toEqual({
      applied: [],
      failed: [],
      signal: 'SIGKILL',
    });
    const error = Object.assign(new Error('spawn npx EAGAIN'), { code: 'EAGAIN' });
    expect(failureFacts({ result: { status: null, signal: null, error }, summary })).toMatchObject({
      spawnError: 'EAGAIN',
    });
  });
});

// The owner's login reaches Prisma's process only, from .env.owner (D-692).
describe('migrateEnv', () => {
  const owner = { MIGRATION_DATABASE_URL: 'postgresql://youngvng_api@localhost/db' };

  it("adds .env.owner's settings to the migration's environment", () => {
    expect(migrateEnv({ PATH: '/bin' }, owner)).toEqual({ PATH: '/bin', ...owner });
  });

  it('keeps a value already set, as the drill sets the scratch database', () => {
    const drill = { MIGRATION_DATABASE_URL: 'postgresql://youngvng_api@localhost/drill' };
    expect(migrateEnv(drill, owner)).toEqual(drill);
    expect(migrateEnv(drill, {})).toEqual(drill);
  });
});
