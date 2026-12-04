// PORT-01 portability check (PP1.14-S06, D-597): the Prisma schema must stay portable to MySQL.
// It validates a copy with `provider = "mysql"` and fails on any error the allow-list doesn't name.
// Each allowed item names its model and schema line, a reason, and the `*.mysql.md` note that
// describes the MySQL alternative. An allowed item that no longer fails also fails the check, so the
// list stays exact. No database is needed.
// Usage: node tools/ci/check-mysql-schema.mjs [schema.prisma] [allow-list.json]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PRISMA = join(ROOT, 'node_modules/.bin/prisma');

/** The schema with its datasource switched to MySQL. */
export function asMysql(schema) {
  const switched = schema.replace(
    /(datasource\s+\w+\s*\{[^}]*provider\s*=\s*)"postgresql"/,
    '$1"mysql"',
  );
  if (switched === schema) throw new Error('no postgresql datasource found in the schema');
  return switched;
}

/** The model (or enum) each schema line belongs to, by line number (1-based). */
function blockOfLine(schema) {
  const owner = [];
  let current = '';
  schema.split('\n').forEach((line, i) => {
    const open = line.match(/^(?:model|enum|view|type)\s+(\w+)\s*\{/);
    if (open) current = open[1];
    owner[i + 1] = current;
    if (/^\}/.test(line)) current = '';
  });
  return owner;
}

/** `{ model, line, message }` for each error `prisma validate` printed. */
export function parseErrors(output, schema) {
  const text = stripVTControlCharacters(output);
  const lines = schema.split('\n');
  const owner = blockOfLine(schema);
  const errors = [];
  for (const match of text.matchAll(/error: (.+)\n\s*-->\s+.*?:(\d+)\n/g)) {
    const number = Number(match[2]);
    errors.push({
      model: owner[number] ?? '',
      line: (lines[number - 1] ?? '').trim(),
      message: match[1].trim(),
    });
  }
  return errors;
}

/** Errors not allowed, allowed items that no longer fail, and allow-list problems. */
export function compare(errors, allowList, exists = existsSync) {
  // Whitespace collapsed: `prisma format` realigns columns.
  const key = (e) => `${e.model}: ${e.line.replace(/\s+/g, ' ')}`;
  const allowed = new Map(allowList.map((a) => [key(a), a]));
  const problems = [];
  for (const a of allowList) {
    if (!a.reason || a.reason.trim().split(/\s+/).length < 3) {
      problems.push(`${key(a)}: needs a reason of 3+ words`);
    }
    if (
      !a.alternative ||
      !a.alternative.endsWith('.mysql.md') ||
      !exists(join(ROOT, a.alternative))
    ) {
      problems.push(`${key(a)}: needs "alternative", an existing *.mysql.md note`);
    }
  }
  const seen = new Set(errors.map(key));
  return {
    unexpected: errors.filter((e) => !allowed.has(key(e))),
    stale: allowList.filter((a) => !seen.has(key(a))),
    problems,
  };
}

export function validateAsMysql(schemaPath) {
  const schema = readFileSync(schemaPath, 'utf8');
  const dir = mkdtempSync(join(tmpdir(), 'mysql-schema-'));
  const copy = join(dir, 'schema.prisma');
  writeFileSync(copy, asMysql(schema));
  const run = spawnSync(PRISMA, ['validate', '--schema', copy], {
    cwd: dir, // no prisma.config.ts here, so no database URL is read
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
  const output = `${run.stdout}\n${run.stderr}`;
  return { ok: run.status === 0, errors: parseErrors(output, schema), output };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const schemaPath = process.argv[2] ?? join(ROOT, 'apps/api/prisma/schema.prisma');
  const allowPath = process.argv[3] ?? join(ROOT, 'apps/api/prisma/mysql-allow.json');
  const allowList = JSON.parse(readFileSync(allowPath, 'utf8'));
  const { ok, errors, output } = validateAsMysql(schemaPath);
  if (!ok && errors.length === 0) {
    console.error(`check-mysql-schema: prisma validate failed without readable errors:\n${output}`);
    process.exit(1);
  }
  const { unexpected, stale, problems } = compare(errors, allowList);
  const lines = [
    ...unexpected.map((e) => `  not portable: ${e.model}: ${e.line}\n    ${e.message}`),
    ...stale.map((a) => `  allowed but no longer failing (remove it): ${a.model}: ${a.line}`),
    ...problems.map((p) => `  allow-list: ${p}`),
  ];
  if (lines.length > 0) {
    console.error(
      `check-mysql-schema: the schema isn't portable to MySQL as recorded (PORT-01):\n${lines.join('\n')}\n` +
        'Avoid the PostgreSQL-only feature, or add it to apps/api/prisma/mysql-allow.json with a reason and a *.mysql.md note.',
    );
    process.exit(1);
  }
  console.log(
    `check-mysql-schema: portable to MySQL except ${allowList.length} allowed item(s), each with a note.`,
  );
}
