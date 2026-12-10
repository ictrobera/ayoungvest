import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { cleanLine, cleanStream, dumpTime } from '../../apps/api/scripts/restore-sql.mjs';

// R3 (D-615): the restore filter shared by the nightly check and `remote-db restore`.

const SQL = [
  'CREATE SCHEMA public;',
  'CREATE TABLE public.users (id uuid NOT NULL);',
  'ALTER TABLE ONLY public.users ALTER COLUMN id SET (pg_attver=1);',
  'COPY public.users (id) FROM stdin;',
  'ALTER TABLE ONLY public.users ADD CONSTRAINT users_pkey PRIMARY KEY (id);',
].join('\n');
const CLEAN = [
  'CREATE SCHEMA IF NOT EXISTS public;',
  'CREATE TABLE public.users (id uuid NOT NULL);',
  'COPY public.users (id) FROM stdin;',
  'ALTER TABLE ONLY public.users ADD CONSTRAINT users_pkey PRIMARY KEY (id);',
  '',
].join('\n');

describe('restore-sql', () => {
  it("drops Supabase's pg_attver options and keeps everything else", () => {
    assert.equal(cleanLine('ALTER TABLE ONLY public.a ALTER COLUMN b SET (pg_attver=12);'), null);
    assert.equal(
      cleanLine('ALTER TABLE ONLY public.a ALTER COLUMN b SET (n_distinct=5);'),
      'ALTER TABLE ONLY public.a ALTER COLUMN b SET (n_distinct=5);',
    );
    assert.equal(cleanLine('CREATE SCHEMA public;'), 'CREATE SCHEMA IF NOT EXISTS public;');
    assert.equal(cleanLine('x\tCREATE SCHEMA public;'), 'x\tCREATE SCHEMA public;');
  });

  it('cleans a stream split at any point', async () => {
    const chunks = [SQL.slice(0, 7), SQL.slice(7, 90), SQL.slice(90)];
    assert.equal(await text(Readable.from(chunks).pipe(cleanStream())), CLEAN);
  });

  // R1b-F1 (D-627): a letter split between two chunks came back as two replacement characters.
  it('keeps a multi-byte letter split between chunks', async () => {
    const bytes = Buffer.from("INSERT INTO t VALUES ('ሰላም');\n");
    const at = bytes.indexOf(Buffer.from('ሰ')) + 1; // inside the 3-byte letter
    const chunks = [bytes.subarray(0, at), bytes.subarray(at)];
    assert.equal(
      await text(Readable.from(chunks).pipe(cleanStream())),
      "INSERT INTO t VALUES ('ሰላም');\n",
    );
  });

  it('runs as a filter from stdin to stdout (the nightly check)', () => {
    const script = fileURLToPath(
      new URL('../../apps/api/scripts/restore-sql.mjs', import.meta.url),
    );
    const out = spawnSync(process.execPath, [script], { input: SQL, encoding: 'utf8' });
    assert.equal(out.status, 0);
    assert.equal(out.stdout, CLEAN);
  });

  it("reads the dump time from a backup's file name", () => {
    assert.equal(
      dumpTime('ayoungvest-2026-12-06T0912Z.dump.gpg')?.toISOString(),
      '2026-12-06T09:12:00.000Z',
    );
    assert.equal(
      dumpTime('C:/b/ayoungvest-2026-12-06T0912Z.dump')?.toISOString(),
      '2026-12-06T09:12:00.000Z',
    );
    assert.equal(dumpTime('other.dump.gpg'), null);
  });
});
