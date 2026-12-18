// Raw-SQL portability check (plan §1.4 rule 4, PORT-01; PM0.1-S04).
// Usage: node tools/ci/check-raw-sql.mjs [root ...]   (default root: apps)
// Raw SQL ($queryRaw, $executeRaw, their *Unsafe variants, Prisma.sql, Prisma.raw) is allowed
// only in infrastructure/**/*.pg.ts and *.mysql.ts files (PP1.14-Y3, D-656); each *.pg.ts needs a
// sibling *.mysql.ts (its MySQL form) or *.mysql.md (a note on it). *Unsafe calls also need a
// `raw-sql-unsafe: <reason>` comment on the same or previous line, approved in review.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';

const SOURCE = /\.(?:[cm]?[jt]s|tsx)$/;
// Test code is exempt (PM0.2-S05): `test/` folders and *.test.ts files; the generated Prisma client too.
const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage', 'test', 'generated']);
const RAW_SQL = /\$(?:queryRaw|executeRaw)(?:Unsafe)?\b|\bPrisma\.(?:sql|raw)\b/g;
const JUSTIFICATION = /raw-sql-unsafe:\s*\S/;

const roots = process.argv.slice(2);
if (roots.length === 0) roots.push('apps');

const display = (file) => relative(process.cwd(), file).replaceAll('\\', '/');
const isInfrastructure = (file) => /(?:^|\/)infrastructure\//.test(display(file));
const isPgFile = (file) => file.endsWith('.pg.ts');
const isSqlFile = (file) => isPgFile(file) || file.endsWith('.mysql.ts');

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) yield* walk(path);
    } else if (SOURCE.test(entry.name) && !/\.test\.[cm]?[jt]sx?$/.test(entry.name)) {
      yield path;
    }
  }
}

const problems = [];
const report = (file, line, message) => problems.push(`${display(file)}:${line}  ${message}`);

for (const root of roots) {
  if (!existsSync(root) || !statSync(root).isDirectory()) {
    console.error(`check-raw-sql: root path '${root}' does not exist or is not a directory.`);
    process.exit(2);
  }
  for (const file of walk(root)) {
    const allowedPlace = isInfrastructure(file) && isSqlFile(file);

    if (isSqlFile(file) && !isInfrastructure(file)) {
      report(
        file,
        1,
        'a *.pg.ts or *.mysql.ts file must live under infrastructure/. Fix: move it there.',
      );
    }
    if (allowedPlace && isPgFile(file)) {
      const stem = join(dirname(file), basename(file, '.pg.ts'));
      if (!existsSync(`${stem}.mysql.ts`) && !existsSync(`${stem}.mysql.md`)) {
        report(
          file,
          1,
          `missing sibling ${display(`${stem}.mysql.ts`)} or ${display(`${stem}.mysql.md`)}. Fix: add the MySQL form, or a note describing it (PORT-01).`,
        );
      }
    }

    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((text, i) => {
      for (const [form] of text.matchAll(RAW_SQL)) {
        if (!allowedPlace) {
          report(
            file,
            i + 1,
            `${form} is only allowed in infrastructure/**/*.pg.ts and *.mysql.ts files. Fix: move this query into such a file.`,
          );
        } else if (form.endsWith('Unsafe')) {
          const justified = JUSTIFICATION.test(text) || JUSTIFICATION.test(lines[i - 1] ?? '');
          if (!justified) {
            report(
              file,
              i + 1,
              `${form} is an SQL-injection risk. Fix: use the tagged ${form.replace('Unsafe', '')} template, or add a "// raw-sql-unsafe: <reason>" comment on the line above for review approval.`,
            );
          }
        }
      }
    });
  }
}

if (problems.length > 0) {
  console.error(`check-raw-sql: ${problems.length} problem(s)\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('check-raw-sql: no raw-SQL problems found.');
