// Self-test for the architecture rules (PM0.1-S04): every rule must fire on its fixture,
// allowed directions must stay clean, and the raw-SQL check must flag every raw-SQL form.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { describe, it, before } from 'node:test';

const DEPCRUISE = 'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs';
const FIXTURES = 'tools/depcruise-fixtures';
const RAW_SQL = 'tools/ci/check-raw-sql.mjs';
const RAW_SQL_FIXTURES = 'tools/raw-sql-fixtures';

// Unresolvable imports are expected in fixtures (Prisma isn't installed until M0.2; `some-sdk`
// is fake), so `not-to-unresolvable` is only asserted by its own fixture.
const UNRESOLVABLE = 'not-to-unresolvable';

const expected = {
  clean: [],
  'r1-domain-prisma': ['no-prisma-outside-infrastructure', 'domain-application-allowed-imports'],
  'r1-application-prisma': [
    'no-prisma-outside-infrastructure',
    'domain-application-allowed-imports',
  ],
  'r1-http-prisma': ['no-prisma-outside-infrastructure'],
  'r1-shared-infrastructure-ok': [],
  'r1-module-infrastructure-ok': [],
  'r1-generated-client': ['no-prisma-outside-infrastructure', 'domain-imports-only-domain'],
  'r1-generated-client-infra-ok': [],
  'domain-to-application': ['domain-imports-only-domain'],
  'domain-to-other-module-index': ['domain-imports-only-domain'],
  'domain-to-own-index': ['domain-imports-only-domain'],
  'domain-to-shared-infrastructure': ['domain-imports-only-domain'],
  'shared-domain-to-shared-application': ['domain-imports-only-domain'],
  'domain-express': ['domain-application-allowed-imports'],
  'domain-node-fs': ['domain-application-allowed-imports'],
  'domain-node-fs-promises': ['domain-application-allowed-imports'],
  'domain-new-sdk': ['domain-application-allowed-imports'],
  'application-to-infrastructure': ['application-no-infrastructure'],
  'application-to-shared-infrastructure': ['application-no-infrastructure'],
  'application-to-http': ['application-no-http'],
  'application-to-shared-http': ['application-no-http'],
  'application-express': ['domain-application-allowed-imports'],
  'application-new-sdk': ['domain-application-allowed-imports'],
  'application-node-child-process': ['domain-application-allowed-imports'],
  'infrastructure-to-http': ['infrastructure-no-http'],
  'infrastructure-to-shared-http': ['infrastructure-no-http'],
  'http-to-infrastructure': ['http-no-infrastructure'],
  'http-to-domain': ['http-no-domain'],
  'http-to-shared-domain': ['http-no-domain'],
  'r3-deep-import': ['module-public-api-only'],
  circular: ['no-circular'],
  unresolvable: [UNRESOLVABLE],
  // D-174: tests are exempt from the layer rules only.
  'tests-layer-exempt': [],
  'tests-circular': ['no-circular'],
  'tests-unresolvable': [UNRESOLVABLE],
  'tests-prisma': ['no-prisma-outside-infrastructure'],
};

function rulesByFixture(violations) {
  const map = new Map();
  for (const v of violations) {
    const rel = v.from.replaceAll('\\', '/').split(`${FIXTURES}/`)[1];
    if (!rel) continue;
    const name = rel.split('/')[0];
    if (!map.has(name)) map.set(name, new Set());
    map.get(name).add(v.rule.name);
  }
  return map;
}

describe('dependency-cruiser rules', () => {
  let byFixture;

  before(() => {
    const res = spawnSync(
      process.execPath,
      [DEPCRUISE, FIXTURES, '--config', '.dependency-cruiser.cjs', '--output-type', 'json'],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    );
    assert.ok(res.stdout, `depcruise produced no output: ${res.stderr}`);
    byFixture = rulesByFixture(JSON.parse(res.stdout).summary.violations);
  });

  for (const [fixture, rules] of Object.entries(expected)) {
    it(`${fixture} → ${rules.length ? rules.join(', ') : 'no violations'}`, () => {
      const got = [...(byFixture.get(fixture) ?? [])]
        .filter(
          (r) =>
            fixture === 'unresolvable' || fixture === 'tests-unresolvable' || r !== UNRESOLVABLE,
        )
        .sort();
      assert.deepEqual(got, [...rules].sort());
    });
  }

  it('has an expectation for every fixture folder', () => {
    for (const name of byFixture.keys()) assert.ok(name in expected, `unexpected fixture ${name}`);
  });

  it('reports no violations on the real API source', () => {
    const res = spawnSync(
      process.execPath,
      [DEPCRUISE, 'apps/api/src', '--config', '.dependency-cruiser.cjs'],
      { encoding: 'utf8' },
    );
    assert.equal(res.status, 0, res.stdout + res.stderr);
  });
});

function rawSql(fixture) {
  return spawnSync(process.execPath, [RAW_SQL, `${RAW_SQL_FIXTURES}/${fixture}`], {
    encoding: 'utf8',
  });
}

describe('check-raw-sql', () => {
  for (const fixture of ['ok', 'ok-mysql-form', 'unsafe-justified', 'test-code-exempt']) {
    it(`${fixture} passes`, () => {
      const res = rawSql(fixture);
      assert.equal(res.status, 0, res.stdout + res.stderr);
    });
  }

  const failing = {
    'not-pg-file': /repo\.ts:1 .*\$queryRaw.*\*\.pg\.ts/,
    'missing-mysql-note': /search\.pg\.ts.*search\.mysql\.ts.*search\.mysql\.md/,
    'mysql-outside-infrastructure': /application\/search\.mysql\.ts:1 .*infrastructure/,
    'mysql-unsafe-unjustified': /search\.mysql\.ts:1 .*\$queryRawUnsafe.*raw-sql-unsafe:/,
    'pg-outside-infrastructure': /application\/search\.pg\.ts:1 .*infrastructure/,
    'execute-raw-outside': /x\.ts:1 .*\$executeRaw/,
    'prisma-sql-outside': /x\.ts:2 .*Prisma\.sql/,
    'prisma-raw-outside': /x\.ts:2 .*Prisma\.raw/,
    'unsafe-unjustified': /search\.pg\.ts:1 .*\$queryRawUnsafe.*raw-sql-unsafe:/,
    'execute-unsafe-unjustified': /search\.pg\.ts:1 .*\$executeRawUnsafe.*raw-sql-unsafe:/,
    'unsafe-outside-pg': /repo\.ts:2 .*\$queryRawUnsafe.*\*\.pg\.ts/,
  };
  for (const [fixture, message] of Object.entries(failing)) {
    it(`${fixture} fails with a file:line message`, () => {
      const res = rawSql(fixture);
      assert.equal(res.status, 1, res.stdout + res.stderr);
      assert.match(res.stderr.replaceAll('\\', '/'), message);
    });
  }

  it('exits non-zero with a clear message for a missing root', () => {
    const res = spawnSync(process.execPath, [RAW_SQL, 'tools/does-not-exist'], {
      encoding: 'utf8',
    });
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /does not exist/);
  });
});
