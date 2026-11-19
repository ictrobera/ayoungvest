import { describe, expect, it } from 'vitest';

// @ts-expect-error -- plain .mjs script without type declarations
import { dropOwnerLoginInPreview, summarizeMigrateOutput } from '../scripts/start-release.mjs';

// The hosted start script logs migration names only, never Prisma's raw output (D-189).
describe('summarizeMigrateOutput', () => {
  it('lists applied migrations', () => {
    const out = `Datasource "db": PostgreSQL database "ayoungvest" at "dpg-x.frankfurt-postgres.render.com"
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

// Previews copy the live variables; the owner login never stays in one (D-386).
describe('dropOwnerLoginInPreview', () => {
  it('removes MIGRATION_DATABASE_URL in a preview only', () => {
    const preview = { IS_PULL_REQUEST: 'true', MIGRATION_DATABASE_URL: 'postgresql://owner@x/y' };
    dropOwnerLoginInPreview(preview);
    expect(preview).not.toHaveProperty('MIGRATION_DATABASE_URL');
    const live = { MIGRATION_DATABASE_URL: 'postgresql://owner@x/y' };
    dropOwnerLoginInPreview(live);
    expect(live.MIGRATION_DATABASE_URL).toBe('postgresql://owner@x/y');
  });
});
