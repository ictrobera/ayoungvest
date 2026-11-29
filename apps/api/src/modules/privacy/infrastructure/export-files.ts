import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { strToU8, Zip, ZipDeflate } from 'fflate';

import type { ExportArchive } from '../application/data-export.service.js';
import type { ExportPart } from '../application/ports.js';

// The files of a data export (PP1.12-S04a; PRF-09; D-g, D-540): CSV tables, the README and the ZIP
// itself, written to a file entry by entry (fflate) so memory stays flat; S04b adds the media.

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
      this.out.write(chunk);
      if (final) this.out.end();
    });
  }

  addText(name: string, text: string): void {
    const entry = new ZipDeflate(name, { level: 6 });
    this.zip.add(entry);
    entry.push(strToU8(text), true);
    this.names.push(name);
  }

  async finish(): Promise<void> {
    this.zip.end();
    if (!this.out.writableFinished) await once(this.out, 'finish');
    if (this.failed) throw this.failed;
  }
}

/** The export ZIP, written through a temporary file that is removed afterwards. */
export const buildArchive: ExportArchive = async ({ exportId, generatedAt, parts }) => {
  const path = join(tmpdir(), `ayoungvest-export-${exportId}.zip`);
  try {
    const zip = new ZipFileWriter(path);
    const sections: Record<string, unknown> = {};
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
    zip.addText(
      'README.txt',
      readme({
        generatedAt: generatedAt.toISOString().slice(0, 16).replace('T', ' '),
        files: [...zip.names, 'README.txt'],
      }),
    );
    await zip.finish();
    return await readFile(path);
  } finally {
    await rm(path, { force: true });
  }
};
