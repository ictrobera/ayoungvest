import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { strToU8, Zip, ZipDeflate, ZipPassThrough } from 'fflate';

import type { Storage } from '../../../shared/application/ports.js';
import type { ExportArchive } from '../application/data-export.service.js';
import type { ExportPart } from '../application/ports.js';

// The files of a data export (PP1.12-S04a; PRF-09; D-g, D-540): CSV tables, the README and the ZIP
// itself, written to a file entry by entry (fflate), the person's media streamed in (S04b): memory
// stays flat however large the export is.

type Cell = string | number | boolean | null;

/** One CSV cell (RFC 4180). Text that a spreadsheet would run as a formula gets a leading quote. */
function cell(value: Cell): string {
  if (value === null) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The byte-order mark, so spreadsheet apps read the file as UTF-8. */
const BOM = String.fromCharCode(0xfeff);

/** A CSV file with a header row from the keys of the rows (UTF-8 with BOM, CRLF lines). */
export function toCsv(rows: ExportPart['csv'][number]['rows']): string {
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const lines = [columns.map(cell).join(',')];
  for (const row of rows) lines.push(columns.map((c) => cell(row[c] ?? null)).join(','));
  return `${BOM}${lines.join('\r\n')}\r\n`;
}

/** The README in the ZIP: what each file holds and how other people appear (approved text). */
export function readme(input: { generatedAt: string; files: string[] }): string {
  return [
    'Your AyoungVest data',
    '====================',
    '',
    `Prepared on ${input.generatedAt} (UTC), at your request.`,
    '',
    'data.json',
    '  Everything we hold about your account, in one file, one section per part of AyoungVest',
    '  (account, profile, network, projects, posts and comments, notifications, opportunities,',
    '  reports and appeals, and your privacy requests).',
    '',
    'csv/',
    '  The main tables again as spreadsheets (UTF-8), one file per table.',
    '',
    'files/',
    '  The photos, images and documents you uploaded, as you uploaded them.',
    '',
    'Other people appear only by the name you saw on AyoungVest, never with their email or',
    'private details. "null" means someone who has left AyoungVest or a value that is not set.',
    '',
    'Files in this export:',
    ...input.files.map((file) => `  ${file}`),
    '',
  ].join('\r\n');
}

/** A ZIP written to `path` one entry at a time. */
export class ZipFileWriter {
  private readonly out;
  private readonly zip: Zip;
  private failed: Error | null = null;
  private full = false;
  readonly names: string[] = [];

  constructor(path: string) {
    this.out = createWriteStream(path);
    this.out.on('error', (error) => {
      this.failed = error;
    });
    this.zip = new Zip((error, chunk, final) => {
      if (error) {
        this.failed = error;
        return;
      }
      if (!this.out.write(chunk)) this.full = true;
      if (final) this.out.end();
    });
  }

  addText(name: string, text: string): void {
    const entry = new ZipDeflate(name, { level: 6 });
    this.zip.add(entry);
    entry.push(strToU8(text), true);
    this.names.push(name);
  }

  /** A file copied as it is (images and documents are compressed already), chunk by chunk. */
  async addStream(name: string, source: AsyncIterable<Uint8Array>): Promise<void> {
    const entry = new ZipPassThrough(name);
    this.zip.add(entry);
    for await (const chunk of source) {
      entry.push(chunk);
      if (this.full) {
        await once(this.out, 'drain');
        this.full = false;
      }
      if (this.failed) throw this.failed;
    }
    entry.push(new Uint8Array(0), true);
    this.names.push(name);
  }

  async finish(): Promise<void> {
    this.zip.end();
    if (!this.out.writableFinished) await once(this.out, 'finish');
    if (this.failed) throw this.failed;
  }
}

/** Files named in two sections are added once; unsafe characters become "_" (all systems). */
const safeName = (path: string) => path.replace(/[^A-Za-z0-9._/-]/g, '_').replace(/\.\.+/g, '.');

/**
 * The export ZIP in a temporary file (S04a; media S04b): data.json, the CSV tables, the person's
 * files, then the README. A missing file is left out (and so not listed). The caller uploads the
 * file and then calls `remove`.
 */
export function exportArchive(storage: Pick<Storage, 'getStream'>): ExportArchive {
  return async ({ exportId, generatedAt, parts }) => {
    const path = join(tmpdir(), `ayoungvest-export-${exportId}.zip`);
    const remove = () => rm(path, { force: true });
    try {
      const zip = new ZipFileWriter(path);
      const sections: Record<string, unknown> = {};
      const seen = new Set<string>();
      for (const { module, part } of parts) {
        sections[module] = part.json;
        for (const table of part.csv) {
          if (table.rows.length > 0) zip.addText(`csv/${table.name}.csv`, toCsv(table.rows));
        }
      }
      zip.addText(
        'data.json',
        `${JSON.stringify({ generatedAt: generatedAt.toISOString(), sections }, null, 2)}\n`,
      );
      for (const { part } of parts) {
        for (const file of part.files) {
          const name = safeName(file.path);
          if (seen.has(name)) continue;
          seen.add(name);
          const source = await storage.getStream({ bucket: file.bucket, key: file.key });
          if (source) await zip.addStream(name, source);
        }
      }
      zip.addText(
        'README.txt',
        readme({
          generatedAt: generatedAt.toISOString().slice(0, 16).replace('T', ' '),
          files: [...zip.names, 'README.txt'],
        }),
      );
      await zip.finish();
      return { path, remove };
    } catch (error) {
      await remove();
      throw error;
    }
  };
}
