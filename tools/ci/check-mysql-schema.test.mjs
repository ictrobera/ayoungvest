// Tests for the PORT-01 MySQL portability check (PP1.14-S06, D-597).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { asMysql, compare, parseErrors } from './check-mysql-schema.mjs';

const SCRIPT = join(import.meta.dirname, 'check-mysql-schema.mjs');
const SCHEMA = join(import.meta.dirname, '../../apps/api/prisma/schema.prisma');
const ALLOW = join(import.meta.dirname, '../../apps/api/prisma/mysql-allow.json');
const NOTE = 'apps/api/src/modules/search/infrastructure/search-documents.mysql.md';

describe('asMysql', () => {
  it('switches only the datasource provider', () => {
    const schema =
      'generator client {\n  provider = "prisma-client"\n}\ndatasource db {\n  provider = "postgresql"\n}\n';
    assert.match(asMysql(schema), /datasource db \{\n {2}provider = "mysql"/);
    assert.match(asMysql(schema), /provider = "prisma-client"/);
  });
});

describe('parseErrors and compare', () => {
  const schema = 'model A {\n  id String @id\n  x String @db.Uuid\n}\n';
  const output =
    'error: Native type Uuid is not supported for mysql connector.\n  -->  /tmp/schema.prisma:3\n';

  it('names the model and line of each error', () => {
    assert.deepEqual(parseErrors(output, schema), [
      {
        model: 'A',
        line: 'x String @db.Uuid',
        message: 'Native type Uuid is not supported for mysql connector.',
      },
    ]);
  });

  it('allows a listed error, ignoring spacing, and reports stale and unexplained entries', () => {
    const errors = parseErrors(output, schema);
    const ok = {
      model: 'A',
      line: 'x   String   @db.Uuid',
      reason: 'a stated good reason',
      alternative: NOTE,
    };
    assert.deepEqual(compare(errors, [ok]), { unexpected: [], stale: [], problems: [] });
    const stale = { ...ok, line: 'y String' };
    assert.equal(compare(errors, [stale]).stale.length, 1);
    assert.equal(compare(errors, [stale]).unexpected.length, 1);
    const unexplained = { ...ok, reason: 'why', alternative: 'missing.mysql.md' };
    assert.equal(compare(errors, [unexplained]).problems.length, 2);
  });
});

describe('check-mysql-schema CLI', () => {
  const run = (schemaText) => {
    const dir = mkdtempSync(join(tmpdir(), 'schema-'));
    writeFileSync(join(dir, 'schema.prisma'), schemaText);
    return spawnSync(process.execPath, [SCRIPT, join(dir, 'schema.prisma'), ALLOW], {
      encoding: 'utf8',
    });
  };
  const real = readFileSync(SCHEMA, 'utf8');

  it('passes the real schema with its allow-list', () => {
    const result = run(real);
    assert.equal(result.status, 0, result.stderr);
  });

  it('fails on a planted PostgreSQL-only field (@db.Uuid)', () => {
    const planted = real.replace(/(model AccountDeletion \{\n)/, '$1  planted String @db.Uuid\n');
    const result = run(planted);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /not portable: AccountDeletion: planted String @db\.Uuid/);
  });
});
