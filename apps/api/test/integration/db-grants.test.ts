import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import pg from 'pg';
import { afterAll, describe, expect, it } from 'vitest';

import { ownedBy, SAFE_SEARCH_PATH, tableHazards } from '../../scripts/db-grants-pg.mjs';
import { grant } from '../../scripts/db-grants.mjs';
import * as smoke from '../../src/shared/infrastructure/db-smoke.pg.js';
import { buildTestApp } from '../helpers/app.js';

// db:grants (D-251, D-692), as on Yegara, on the test database: the owner gives app_user the
// app's grants again (db:roles:test made them first) in one transaction, then the catalog check
// passes. Run twice, as each release runs it.
const env = {
  MIGRATION_DATABASE_URL: process.env.MIGRATION_DATABASE_URL_TEST,
  DATABASE_URL: process.env.DATABASE_URL_TEST,
};
const emptyDir = () => mkdtempSync(join(tmpdir(), 'av-db-grants-'));
const { container } = buildTestApp();
afterAll(() => container.lifecycle.shutdown());

// One object of each kind owned by app_user, as the app login could make them in `public` on
// PostgreSQL 13 (D-692); the owner (a superuser here) makes them and hands them over.
const PLANTED = [
  'function public.av_d692_f',
  'operator public.===',
  'schema av_d692',
  'table public.av_d692_t',
  'type public.av_d692_e',
];
const UNPLANT = `
  DROP SCHEMA IF EXISTS av_d692 CASCADE;
  DROP OPERATOR IF EXISTS public.=== (int, int);
  DROP FUNCTION IF EXISTS public.av_d692_f();
  DROP TABLE IF EXISTS public.av_d692_t;
  DROP TYPE IF EXISTS public.av_d692_e;`;
const PLANT = `
  CREATE SCHEMA av_d692 AUTHORIZATION app_user;
  CREATE FUNCTION public.av_d692_f() RETURNS int LANGUAGE sql AS 'SELECT 1';
  ALTER FUNCTION public.av_d692_f() OWNER TO app_user;
  CREATE OPERATOR public.=== (LEFTARG = int, RIGHTARG = int, FUNCTION = int4eq);
  ALTER OPERATOR public.=== (int, int) OWNER TO app_user;
  CREATE TABLE public.av_d692_t (x int);
  CREATE RULE av_d692_r AS ON INSERT TO public.av_d692_t DO ALSO NOTHING;
  ALTER TABLE public.av_d692_t OWNER TO app_user;
  CREATE TYPE public.av_d692_e AS ENUM ('a');
  ALTER TYPE public.av_d692_e OWNER TO app_user;`;

describe.skipIf(!env.MIGRATION_DATABASE_URL)('[D-692] db:grants', () => {
  it('lets app_user read and write rows and nothing more, the same each run', async () => {
    const first = await grant(env, { dir: emptyDir() });
    expect(first[0]).toMatch(
      /^app_user may read and write the \d+ tables of \w+; audit rows insert-only, no migration history, nothing beyond rows \(\d+ statements\)$/,
    );
    expect(await grant(env, { dir: emptyDir() })).toEqual(first);
  });

  it('warns when .env itself holds the owner URL, which the API would then load', async () => {
    const dir = emptyDir();
    writeFileSync(join(dir, '.env'), `MIGRATION_DATABASE_URL=${env.MIGRATION_DATABASE_URL}\n`);
    expect((await grant(env, { dir })).at(-1)).toMatch(
      /^warning: \.env holds MIGRATION_DATABASE_URL/,
    );
  });

  it('names what app_user owns and the rules on tables, the same as db:smoke sees them', async () => {
    const owner = new pg.Client({ connectionString: env.MIGRATION_DATABASE_URL });
    await owner.connect();
    try {
      await owner.query(SAFE_SEARCH_PATH);
      await owner.query(UNPLANT);
      await owner.query(PLANT);
      expect(await ownedBy(owner, 'app_user')).toEqual(PLANTED);
      expect((await smoke.beyondRows(container.prisma)).owned).toEqual(PLANTED);
      expect(await tableHazards(owner)).toEqual(['rule av_d692_r on public.av_d692_t']);
      const failed = grant(env, { dir: emptyDir() });
      await expect(failed).rejects.toThrow(
        `app_user owns ${PLANTED.join(', ')}: no migration runs as the owner while it does`,
      );
      await expect(failed).rejects.toThrow(
        "rule av_d692_r on public.av_d692_t: our tables have none, and a rule runs with the owner's rights",
      );
    } finally {
      await owner.query(UNPLANT);
      await owner.end();
    }
    expect((await grant(env, { dir: emptyDir() }))[0]).toMatch(/^app_user may read and write/);
  });

  it('has nothing to grant with one login for both', async () => {
    const one = {
      MIGRATION_DATABASE_URL: env.MIGRATION_DATABASE_URL,
      DATABASE_URL: env.MIGRATION_DATABASE_URL,
    };
    expect(await grant(one, { dir: emptyDir() })).toEqual([
      expect.stringMatching(/^one login \(\w+\) for the app and the migrations: nothing to grant$/),
    ]);
  });
});
