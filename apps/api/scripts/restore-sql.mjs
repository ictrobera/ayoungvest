// The SQL of a backup, made fit to restore into a PostgreSQL that already has the public schema
// (R3, D-615; on Yegara through backup-restore.mjs, PP1.14-Y9, D-681). The public schema exists in
// every target, so its CREATE becomes IF NOT EXISTS. Lines with the column option
// `SET (pg_attver=…)`, which standard PostgreSQL doesn't know (it came from an older host's dumps,
// D-412), are dropped. Anything else passes unchanged.
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { StringDecoder } from 'node:string_decoder';
import { fileURLToPath } from 'node:url';

const ATTVER = /^ALTER TABLE ONLY \S+ ALTER COLUMN \S+ SET \(pg_attver=\d+\);$/;

/** One line of pg_restore's SQL: the line to keep, or null to drop it. */
export function cleanLine(line) {
  if (ATTVER.test(line)) return null;
  if (line === 'CREATE SCHEMA public;') return 'CREATE SCHEMA IF NOT EXISTS public;';
  return line;
}

/** A stream that applies cleanLine to each line (for Node pipelines). */
export function cleanStream() {
  let rest = '';
  // Decodes across chunks: a letter split between two (Amharic letters are 3 bytes) stays whole
  // (R1b-F1, D-627).
  const decoder = new StringDecoder('utf8');
  const emit = (stream, line) => {
    const kept = cleanLine(line);
    if (kept !== null) stream.push(`${kept}\n`);
  };
  return new Transform({
    transform(chunk, _encoding, done) {
      const lines = (rest + decoder.write(chunk)).split('\n');
      rest = lines.pop();
      for (const line of lines) emit(this, line);
      done();
    },
    flush(done) {
      rest += decoder.end();
      if (rest) emit(this, rest);
      done();
    },
  });
}

/** The backup's dump time from its file name (ayoungvest-2026-12-06T0912Z.dump[.gpg]), or null. */
export function dumpTime(fileName) {
  const m = /ayoungvest-(\d{4}-\d{2}-\d{2})T(\d{2})(\d{2})Z\.dump/.exec(fileName);
  return m ? new Date(`${m[1]}T${m[2]}:${m[3]}:00Z`) : null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await pipeline(process.stdin, cleanStream(), process.stdout);
}
