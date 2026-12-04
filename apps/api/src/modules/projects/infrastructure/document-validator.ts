import { createInflateRaw, inflateRawSync } from 'node:zlib';

import type { DocumentInspector } from '../application/ports.js';
import {
  DOCUMENT_ENTRIES_MAX,
  DOCUMENT_TYPES,
  DOCUMENT_UNPACKED_BYTES_MAX,
} from '../domain/project-media-rules.js';

// Project documents (PP1.6-S07, PRJ-04, SEC-04, A-8): a PDF by its `%PDF-` header, or an Office
// file (Word, Excel, PowerPoint) whose zip holds `[Content_Types].xml` naming the main part of
// that type. Macro-enabled files (their main part or a VBA project) are refused. The zip is read
// directly: the central directory finds the entry; only that entry is inflated, at most 1 MB.

const [PDF, DOCX, XLSX, PPTX] = DOCUMENT_TYPES;
const MAIN_PARTS: Record<string, string> = {
  [`${DOCX}`]: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml',
  [`${XLSX}`]: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml',
  [`${PPTX}`]: 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml',
};
const CONTENT_TYPES = '[Content_Types].xml';
const MAX_XML_BYTES = 1024 * 1024;

/** The bytes of one zip entry, or null when the zip is broken or the entry is missing. */
function zipEntry(zip: Buffer, wanted: string): Buffer | null {
  // End of central directory: the last 22 bytes, plus a comment of up to 65,535.
  const from = Math.max(0, zip.length - 22 - 0xffff);
  let eocd = -1;
  for (let i = zip.length - 22; i >= from; i -= 1) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = zip.readUInt16LE(eocd + 10);
  let at = zip.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n += 1) {
    if (at + 46 > zip.length || zip.readUInt32LE(at) !== 0x02014b50) return null;
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const skip = nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.subarray(at + 46, at + 46 + nameLength).toString('utf8');
    at += 46 + skip;
    if (name !== wanted) continue;
    if (local + 30 > zip.length || zip.readUInt32LE(local) !== 0x04034b50) return null;
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + size);
    if (method === 0) return data.length <= MAX_XML_BYTES ? data : null;
    if (method !== 8) return null;
    return inflateRawSync(data, { maxOutputLength: MAX_XML_BYTES });
  }
  return null;
}

type Entry = { method: number; flags: number; data: Buffer };

/** Every entry's stored bytes, from the central directory; null when it can't be read safely. */
function zipEntries(zip: Buffer): Entry[] | null {
  const from = Math.max(0, zip.length - 22 - 0xffff);
  let eocd = -1;
  for (let i = zip.length - 22; i >= from; i -= 1) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const count = zip.readUInt16LE(eocd + 10);
  let at = zip.readUInt32LE(eocd + 16);
  // Zip64 marks its real values elsewhere with 0xFFFF / 0xFFFFFFFF; Office files never need it.
  if (count === 0xffff || at === 0xffffffff) return null;
  if (count > DOCUMENT_ENTRIES_MAX) return null;
  const entries: Entry[] = [];
  for (let n = 0; n < count; n += 1) {
    if (at + 46 > zip.length || zip.readUInt32LE(at) !== 0x02014b50) return null;
    const flags = zip.readUInt16LE(at + 8);
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const local = zip.readUInt32LE(at + 42);
    if (size === 0xffffffff || local === 0xffffffff) return null;
    at += 46 + zip.readUInt16LE(at + 28) + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    if (local + 30 > zip.length || zip.readUInt32LE(local) !== 0x04034b50) return null;
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    if (start + size > zip.length) return null;
    entries.push({ method, flags, data: zip.subarray(start, start + size) });
  }
  return entries;
}

/** Inflates one entry off the main thread, counting its bytes; stops once `budget` is passed. */
function inflatedSize(data: Buffer, budget: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const inflate = createInflateRaw();
    let total = 0;
    inflate.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > budget) {
        inflate.destroy();
        resolve(total);
      }
    });
    inflate.on('end', () => resolve(total));
    inflate.on('error', reject);
    inflate.end(data);
  });
}

export const documentInspector: DocumentInspector = {
  async unpackedCheck(zip) {
    const entries = zipEntries(zip);
    if (!entries) return 'refused';
    let total = 0;
    for (const entry of entries) {
      if (entry.flags & 0x1) return 'refused'; // encrypted
      if (entry.method === 0) total += entry.data.length;
      else if (entry.method === 8) {
        try {
          total += await inflatedSize(entry.data, DOCUMENT_UNPACKED_BYTES_MAX - total);
        } catch {
          return 'refused'; // broken compression
        }
      } else return 'refused';
      if (total > DOCUMENT_UNPACKED_BYTES_MAX) return 'too_large';
    }
    return 'ok';
  },

  documentType(bytes, kind) {
    if (kind === 'pdf') return PDF;
    let xml: string;
    try {
      const entry = zipEntry(bytes, CONTENT_TYPES);
      if (!entry) return null;
      xml = entry.toString('utf8');
    } catch {
      return null; // broken compression, or over 1 MB
    }
    if (/macroEnabled|vbaProject/i.test(xml)) return null;
    const found = Object.entries(MAIN_PARTS).find(([, part]) => xml.includes(`"${part}"`));
    return found ? found[0] : null;
  },
};
