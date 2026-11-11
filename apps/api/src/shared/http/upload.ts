import busboy from 'busboy';
import type { RequestHandler } from 'express';

import {
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
  ValidationError,
} from '../application/errors.js';

// One-file multipart upload (PP1.3-S06, SEC-04, PRF-07; reusable by P1.6 and later). The file is
// read into memory up to `maxBytes`: one byte more → 413 FILE_TOO_LARGE. Its type is judged by
// its first bytes, never by the client's MIME type or file name: anything else → 415. PDFs and
// zip containers (Office files, checked further by the caller) were added in PP1.6-S07.

export type UploadKind = 'jpeg' | 'png' | 'webp' | 'pdf' | 'zip';

/** `filename`: the name the browser sent, for display and downloads only. */
export type UploadedFile = { buffer: Buffer; kind: UploadKind; filename: string };

/** The file kind from its magic bytes, or null. */
export function sniffImage(bytes: Buffer): UploadKind | null {
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (bytes.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) return 'zip';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return 'jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }
  const riff = bytes.subarray(0, 4).toString('latin1') === 'RIFF';
  if (riff && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

export function upload(options: {
  field: string;
  maxBytes: number;
  allowed: readonly UploadKind[];
}): RequestHandler {
  return (req, _res, next) => {
    if (!req.is('multipart/form-data')) return next(new UnsupportedMediaTypeError());
    let parser: busboy.Busboy;
    try {
      parser = busboy({
        headers: req.headers,
        defParamCharset: 'utf8', // file names as browsers send them
        limits: { files: 1, fileSize: options.maxBytes, fields: 0, parts: 1 },
      });
    } catch {
      return next(new UnsupportedMediaTypeError()); // a broken multipart header
    }
    const chunks: Buffer[] = [];
    let found = false;
    let filename = '';
    let tooLarge = false;
    parser.on('file', (name, stream, info) => {
      if (name !== options.field) return stream.resume();
      found = true;
      filename = info.filename ?? '';
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('limit', () => (tooLarge = true));
    });
    parser.on('error', () => next(new UnsupportedMediaTypeError()));
    parser.on('close', () => {
      if (tooLarge) return next(new PayloadTooLargeError('FILE_TOO_LARGE'));
      if (!found) return next(new ValidationError({ [options.field]: ['REQUIRED'] }));
      const buffer = Buffer.concat(chunks);
      const kind = sniffImage(buffer);
      if (!kind || !options.allowed.includes(kind)) return next(new UnsupportedMediaTypeError());
      req.file = { buffer, kind, filename };
      next();
    });
    req.pipe(parser);
  };
}
