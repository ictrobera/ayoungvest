import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { listed, ourObjects } from '../scripts/db-grants-pg.mjs';
import { grantProblems, grantTarget, hazardProblem, ownedProblem } from '../scripts/db-grants.mjs';
import {
  envFileHasOwnerUrl,
  loadServerEnv,
  OWNER_FILE,
  ownerSettings,
} from '../scripts/server-env.mjs';

// Two logins on Yegara (D-251, D-692): the owner's URL in .env.owner, read only by the release,
// the backup and the restore; the app's login in .env; the app login's grants as the owner.
const OWNER = 'postgresql://youngvng_api:o%3Apw@localhost:5432/youngvng_ayoungvest';
const APP = 'postgresql://youngvng_app:a-pw@localhost:5432/youngvng_ayoungvest';

function folder(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'av-server-env-'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

describe('the settings files (server-env.mjs)', () => {
  it('reads .env.owner, then .env, and never replaces a value already set', () => {
    const dir = folder({
      [OWNER_FILE]: `MIGRATION_DATABASE_URL=${OWNER}\n`,
      '.env': `DATABASE_URL=${APP}\nMIGRATION_DATABASE_URL=from-dot-env\nLOG_FILE=/x\n`,
    });
    const env: Record<string, string | undefined> = { LOG_FILE: '/already' };
    loadServerEnv(env, dir);
    expect(env).toEqual({ MIGRATION_DATABASE_URL: OWNER, DATABASE_URL: APP, LOG_FILE: '/already' });
    // The drill sets the scratch database first (node --env-file=.env.drill …): it stays.
    const drill: Record<string, string | undefined> = { MIGRATION_DATABASE_URL: 'drill' };
    expect(loadServerEnv(drill, dir).MIGRATION_DATABASE_URL).toBe('drill');
  });

  it('works without .env.owner (one login, both URLs in .env) and without any file', () => {
    const dir = folder({ '.env': `DATABASE_URL=${OWNER}\nMIGRATION_DATABASE_URL=${OWNER}\n` });
    expect(loadServerEnv({}, dir)).toEqual({ DATABASE_URL: OWNER, MIGRATION_DATABASE_URL: OWNER });
    expect(ownerSettings(dir)).toEqual({});
    expect(loadServerEnv({}, folder({}))).toEqual({});
  });

  it('tells whether .env itself holds the owner URL', () => {
    expect(envFileHasOwnerUrl(folder({ '.env': `MIGRATION_DATABASE_URL=${OWNER}\n` }))).toBe(true);
    expect(envFileHasOwnerUrl(folder({ '.env': `DATABASE_URL=${APP}\n` }))).toBe(false);
    expect(envFileHasOwnerUrl(folder({}))).toBe(false);
  });
});

describe('grantTarget (db:grants)', () => {
  it('takes the owner from MIGRATION_DATABASE_URL and the app login from DATABASE_URL', () => {
    expect(grantTarget({ MIGRATION_DATABASE_URL: OWNER, DATABASE_URL: APP })).toEqual({
      ownerUrl: OWNER,
      ownerRole: 'youngvng_api',
      appRole: 'youngvng_app',
      database: 'youngvng_ayoungvest',
    });
  });

  it('takes --login before DATABASE_URL points at it (the switch)', () => {
    const target = grantTarget(
      { MIGRATION_DATABASE_URL: OWNER, DATABASE_URL: OWNER },
      'youngvng_app',
    );
    expect([target.ownerRole, target.appRole]).toEqual(['youngvng_api', 'youngvng_app']);
  });

  it('sees one login when both URLs use it, as Prisma does without MIGRATION_DATABASE_URL', () => {
    const one = grantTarget({ MIGRATION_DATABASE_URL: OWNER, DATABASE_URL: OWNER });
    expect(one.appRole).toBe(one.ownerRole);
    const onlyApp = grantTarget({ DATABASE_URL: OWNER });
    expect(onlyApp.appRole).toBe(onlyApp.ownerRole);
  });

  it('refuses a missing or non-PostgreSQL owner URL, and two different databases', () => {
    expect(() => grantTarget({})).toThrow('MIGRATION_DATABASE_URL must be a postgresql:// URL');
    expect(() => grantTarget({ MIGRATION_DATABASE_URL: 'mysql://o:p@localhost/db' })).toThrow(
      'postgresql://',
    );
    const other = APP.replace('youngvng_ayoungvest', 'youngvng_drill');
    expect(() => grantTarget({ MIGRATION_DATABASE_URL: OWNER, DATABASE_URL: other })).toThrow(
      'the same database',
    );
    expect(() => grantTarget({ MIGRATION_DATABASE_URL: OWNER })).toThrow('DATABASE_URL');
  });
});

describe('the owned-objects query (D-692)', () => {
  it('is the same in db-grants-pg.mjs (the owner) and db-smoke.pg.ts (the app login)', () => {
    const squash = (sql: string) => sql.replace(/\s+/g, ' ').trim();
    const owner = /export const ownedSql = \(roleSql\) => `\n([\s\S]*?)`;/.exec(
      readFileSync('scripts/db-grants-pg.mjs', 'utf8'),
    )?.[1];
    const app = /\$queryRaw<\{ object: string \}\[\]>`\n([\s\S]*?)`;/.exec(
      readFileSync('src/shared/infrastructure/db-smoke.pg.ts', 'utf8'),
    )?.[1];
    expect(owner).toBeDefined();
    expect(squash(app ?? '')).toBe(squash((owner ?? '').replace('${roleSql}', 'current_user')));
  });
});

describe('grantProblems (db:grants)', () => {
  const good = {
    ordinary: 75,
    writable: 75,
    beyondDml: [] as string[],
    owned: [] as string[],
    hazards: [] as string[],
    auditChangeable: false,
    migrationsReadable: false,
  };

  it('passes the app login that may only read and write rows', () => {
    expect(grantProblems(good, 'youngvng_app')).toEqual([]);
  });

  it('names every right too few or too many', () => {
    expect(
      grantProblems(
        {
          ordinary: 75,
          writable: 74,
          beyondDml: ['users'],
          owned: ['function public.f', 'table public.mine'],
          hazards: ['rule r on public.users'],
          auditChangeable: true,
          migrationsReadable: true,
        },
        'youngvng_app',
      ),
    ).toEqual([
      ownedProblem(['function public.f', 'table public.mine'], 'youngvng_app'),
      hazardProblem(['rule r on public.users']),
      "1 table(s) youngvng_app can't read and write",
      'youngvng_app may do more than read and write rows on users',
      'youngvng_app may change audit rows',
      'youngvng_app may read the migration history',
    ]);
  });

  it('says what to do about what the app login owns, and why no migration runs meanwhile (D-692)', () => {
    expect(ownedProblem(['function public.f'], 'youngvng_app')).toBe(
      'youngvng_app owns function public.f: no migration runs as the owner while it does, since ' +
        "a function or operator there could run with the owner's rights. Look at each as " +
        "youngvng_app, drop what isn't ours, and find out how it got there " +
        '(production-services.md §4h)',
    );
    expect(hazardProblem(['rule r on public.users'])).toBe(
      "rule r on public.users: our tables have none, and a rule runs with the owner's rights. " +
        'Look at each and drop it (production-services.md §4h)',
    );
  });

  it('knows our tables and enum types from the migrations, and the migration history', () => {
    const dir = mkdtempSync(join(tmpdir(), 'av-ours-'));
    for (const [name, sql] of [
      ['0000_init', 'CREATE TYPE "Role" AS ENUM (\'a\');\nCREATE TABLE "users" (\n"id" TEXT);'],
      ['0001_more', 'CREATE TABLE "sessions" ("id" TEXT);\nCREATE INDEX "x" ON "users" ("id");'],
    ]) {
      mkdirSync(join(dir, name));
      writeFileSync(join(dir, name, 'migration.sql'), sql);
    }
    writeFileSync(join(dir, 'migration_lock.toml'), 'provider = "postgresql"');
    expect(ourObjects(dir)).toEqual({
      tables: ['_prisma_migrations', 'sessions', 'users'],
      types: ['Role'],
    });
    const real = ourObjects('prisma/migrations');
    expect(real.tables).toHaveLength(78);
    expect(real.types).toHaveLength(48);
  });

  it('lists at most eight items, then how many more', () => {
    const items = Array.from({ length: 10 }, (_, i) => `t${i}`);
    expect(listed(items.slice(0, 8))).toBe('t0, t1, t2, t3, t4, t5, t6, t7');
    expect(listed(items)).toBe('t0, t1, t2, t3, t4, t5, t6, t7 and 2 more');
  });
});
