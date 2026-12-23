// The data inventory (PP1.14-S06, PRIV-01, D-597, D-606): every model and column in the Prisma
// schema, with its type, its `///` comment, whether it holds personal data and why, written to
// docs/privacy/data-inventory.md. Purposes come from data-purposes.mjs (R2). `--check` (CI) fails
// when the committed file is out of date, or when a table has no purpose, a column the name guess
// flags isn't settled, a personal column has no purpose, or a purpose names a missing column. So a
// new table or field can't be missed. Relation fields aren't columns and are left out.
// Usage: node tools/ci/data-inventory.mjs [--check]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PURPOSES } from './data-purposes.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SCHEMA = join(ROOT, 'apps/api/prisma/schema.prisma');
const OUT = join(ROOT, 'docs/privacy/data-inventory.md');

/**
 * Field names that usually hold personal data. A guess, not a decision: every column it flags must
 * be settled in data-purposes.mjs (personal with a purpose, or in `notPersonal`).
 */
const PERSONAL =
  /email|name|phone|address|city|country|birth|gender|bio|headline|about|body|text|message|note|reason|comment|summary|title|description|avatar|photo|image|url|link|ip|userAgent|location|skill|education|experience|publication|password|token|secret|consent|answer|feedback|content|search|query/i;
const NOT_PERSONAL = /^(id|createdAt|updatedAt|position|status|kind|version)$/;

/** Models with their table and columns, in schema order. */
export function parseSchema(schema) {
  const lines = schema.split('\n');
  const blocks = [];
  let current = null;
  let doc = [];
  for (const raw of lines) {
    const line = raw.trim();
    const open = line.match(/^model\s+(\w+)\s*\{/);
    if (open) {
      current = { model: open[1], table: open[1], fields: [] };
      blocks.push(current);
      doc = [];
      continue;
    }
    if (!current) continue;
    if (line === '}') {
      current = null;
      continue;
    }
    if (line.startsWith('///')) {
      doc.push(line.replace(/^\/\/\/\s?/, ''));
      continue;
    }
    const map = line.match(/^@@map\("([^"]+)"\)/);
    if (map) current.table = map[1];
    const field = line.match(/^(\w+)\s+([\w.]+(?:\([^)]*\))?)(\[\])?(\?)?(.*)$/);
    if (field && !line.startsWith('@@') && !line.startsWith('//')) {
      const [, name, type, list, optional, rest] = field;
      const column = rest.match(/@map\("([^"]+)"\)/)?.[1] ?? name;
      current.fields.push({
        name,
        column,
        type: `${type}${list ?? ''}${optional ?? ''}`,
        baseType: type,
        relation: /@relation\b/.test(rest),
        doc: doc.join(' '),
      });
    }
    doc = [];
  }
  const models = new Set(blocks.map((b) => b.model));
  for (const block of blocks) {
    // A field whose type is another model is a relation, not a column.
    block.fields = block.fields.filter((f) => !models.has(f.baseType) && !f.relation);
  }
  return blocks;
}

export const personalGuess = (name) => !NOT_PERSONAL.test(name) && PERSONAL.test(name);

/** What's missing or stale in the purposes; empty when the inventory is complete. */
export function problems(blocks, purposes = PURPOSES) {
  const out = [];
  const models = new Set(blocks.map((b) => b.model));
  for (const name of Object.keys(purposes)) {
    if (!models.has(name)) out.push(`${name}: in data-purposes.mjs but not in the schema`);
  }
  for (const block of blocks) {
    const entry = purposes[block.model];
    if (!entry?.purpose || !entry.kept) {
      out.push(`${block.model}: no purpose or retention ("kept") in data-purposes.mjs`);
      continue;
    }
    const fields = new Set(block.fields.map((f) => f.name));
    const personal = entry.personal ?? {};
    const notPersonal = new Set(entry.notPersonal ?? []);
    for (const name of [...Object.keys(personal), ...notPersonal]) {
      if (!fields.has(name)) out.push(`${block.model}.${name}: not a column of the schema`);
    }
    for (const [name, purpose] of Object.entries(personal)) {
      if (!purpose.trim()) out.push(`${block.model}.${name}: personal with no purpose`);
      if (notPersonal.has(name)) out.push(`${block.model}.${name}: both personal and not`);
    }
    for (const f of block.fields) {
      if (personalGuess(f.name) && !(f.name in personal) && !notPersonal.has(f.name)) {
        out.push(`${block.model}.${f.name}: looks personal; settle it in data-purposes.mjs`);
      }
    }
  }
  return out;
}

const cell = (text) => text.replaceAll('|', '\\|').replace(/\s+/g, ' ').trim();

/** Where every table is held, and its copies (PP1.14-Y7, D-676; Y9, D-681; encryption.md). */
export const HOSTING = [
  '## Where the data is held',
  '',
  '- **Until the cut-over to Yegara:** the database on Supabase (Frankfurt), the API on Render (Frankfurt, nothing kept on disk), files on Cloudflare R2 (EU, not set up); encrypted backups as GitHub Actions artifacts, 30 days.',
  "- **On Yegara (the site runs there since 2026-12-17; the stand-ins go at the cut-over, Y7):** every table below and the uploaded files on one Yegara shared hosting server (PostgreSQL 13 on the same machine, D-678, and a folder outside the web root; location to confirm, C-7). Copies: our nightly backup (`pg_dump`) on the same server, encrypted, kept 30 days (D-672, D-673, D-681); Robera's weekly download of it, encrypted, kept five weeks; Yegara's own JetBackup copies (the host's retention).",
  '- **So deleted rows live on in backups** for up to 30 days on the server and five weeks in the downloaded copies. A restore brings back what changed after the backup, accounts deleted since included; `restore.md` §A4 says how those deletions are found and done again.',
  "- Outside the database: emails (the address, the name in the greeting, the links) leave through Yegara's own mail server since 2026-12-22 (PP1.14-Y10, D-683; Resend is no longer used by the live site), sent from `no-reply@youngvest.net` over TLS; the server's mail queue and logs are the host's. Error reports go to Sentry (EU, scrubbed) once its account exists; until then the live site sends none. The API's log (account IDs, shortened IPs, no emails, passwords or bodies) is a file on the same server, at most 10 MB plus one older file (D-683).",
  '',
];

export function render(blocks, purposes = PURPOSES) {
  const fieldCount = blocks.reduce((n, b) => n + b.fields.length, 0);
  const personalCount = blocks.reduce(
    (n, b) => n + b.fields.filter((f) => f.name in (purposes[b.model]?.personal ?? {})).length,
    0,
  );
  const out = [
    '# Data inventory (PRIV-01)',
    '',
    '<!-- Generated by tools/ci/data-inventory.mjs from apps/api/prisma/schema.prisma and',
    '     tools/ci/data-purposes.mjs (PP1.14-S06 and R2; D-597, D-606). Do not edit: change the',
    '     purposes in data-purposes.mjs and run the script. CI fails when this file is out of date. -->',
    '',
    `${blocks.length} tables, ${fieldCount} columns, ${personalCount} of them personal. "Personal" means the column identifies a person (an account ID, an email, an IP hash) or holds what a person wrote or chose; the other columns of a row that points at a person are covered by the table's purpose. No column holds gender or other sensitive data (PRIV-01).`,
    '',
    ...HOSTING,
  ];
  for (const block of blocks) {
    const entry = purposes[block.model] ?? {};
    const personal = entry.personal ?? {};
    out.push(
      `### ${block.model}`,
      '',
      `Table \`${block.table}\`. ${cell(entry.purpose ?? '')}`,
      '',
    );
    out.push(`Kept: ${cell(entry.kept ?? '')}`, '');
    out.push('| Field | Column | Type | Personal | Schema note | Purpose |');
    out.push('|---|---|---|---|---|---|');
    for (const f of block.fields) {
      const purpose = personal[f.name];
      out.push(
        `| \`${f.name}\` | \`${f.column}\` | ${cell(f.type)} | ${purpose === undefined ? '' : 'yes'} | ${cell(f.doc)} | ${cell(purpose ?? '')} |`,
      );
    }
    out.push('');
  }
  return out.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  const current = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  const blocks = parseSchema(readFileSync(SCHEMA, 'utf8'));
  const missing = problems(blocks);
  if (missing.length > 0) {
    console.error(`data-inventory: ${missing.length} purposes to settle (PRIV-01):`);
    for (const line of missing) console.error(`  ${line}`);
    process.exit(1);
  }
  const next = render(blocks);
  if (check) {
    if (current !== next) {
      console.error(
        'data-inventory: docs/privacy/data-inventory.md is out of date with the schema.\n' +
          'Run `node tools/ci/data-inventory.mjs` and commit the result (PRIV-01).',
      );
      process.exit(1);
    }
    console.log('data-inventory: up to date.');
  } else {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, next);
    console.log(`data-inventory: wrote ${OUT.replace(`${ROOT}/`, '')}.`);
  }
}
