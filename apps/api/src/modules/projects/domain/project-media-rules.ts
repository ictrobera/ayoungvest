import { limits } from '@ayoungvest/shared/limits';

// Project files (PP1.6-S02, PRJ-04, SI-03, D-295 A-8): up to 10 images and 3 documents, 10 MB
// each, judged by their bytes (S05 sniffs them). Macro-enabled Office files are refused, and
// documents are always served as downloads, never shown inline.

const p = limits.project;

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const DOCUMENT_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
] as const;
/**
 * An Office file is a zip; one that unpacks past these is refused (PP1.14-S03, D-596), so a zip
 * bomb never reaches the people who open it. Its real unpacked size is measured, not the declared.
 */
export const DOCUMENT_UNPACKED_BYTES_MAX = 50 * 1024 * 1024;
export const DOCUMENT_ENTRIES_MAX = 1_000;
/** Refused even when the bytes look like Office files (A-8). */
export const MACRO_EXTENSIONS = ['.docm', '.xlsm', '.pptm', '.dotm', '.xltm', '.potm'] as const;

export type MediaKind = 'image' | 'document';
export type MediaCheck =
  { ok: true } | { ok: false; code: 'FILE_TOO_LARGE' | 'UNSUPPORTED_TYPE' | 'MEDIA_LIMIT' };

export function checkMedia(
  kind: MediaKind,
  file: { mime: string; filename: string; sizeBytes: number },
  existing: number,
): MediaCheck {
  if (existing >= (kind === 'image' ? p.imagesMax : p.documentsMax)) {
    return { ok: false, code: 'MEDIA_LIMIT' };
  }
  if (file.sizeBytes > p.fileBytesMax) return { ok: false, code: 'FILE_TOO_LARGE' };
  const allowed: readonly string[] = kind === 'image' ? IMAGE_TYPES : DOCUMENT_TYPES;
  const name = file.filename.toLowerCase();
  if (!allowed.includes(file.mime) || MACRO_EXTENSIONS.some((ext) => name.endsWith(ext))) {
    return { ok: false, code: 'UNSUPPORTED_TYPE' };
  }
  return { ok: true };
}

/** Always a download (A-8); the name is sent ASCII-safe with the UTF-8 form alongside. */
export function downloadDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}
