import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { office, pdf, zip } from '../../../../test/helpers/office.js';
import {
  DOCUMENT_ENTRIES_MAX,
  DOCUMENT_TYPES,
  DOCUMENT_UNPACKED_BYTES_MAX,
} from '../domain/project-media-rules.js';

import { documentInspector } from './document-validator.js';
import { sharpMediaProcessor } from './sharp-media.processor.js';

// Project files (PP1.6-S07, PRJ-04, PRIV-01, A-8): the document check and the image re-encode.
const [PDF, DOCX, XLSX, PPTX] = DOCUMENT_TYPES;
const type = documentInspector.documentType;

describe('documentInspector', () => {
  it('knows PDFs and the three Office files by their contents', () => {
    expect(type(pdf(), 'pdf')).toBe(PDF);
    expect(type(office('docx'), 'zip')).toBe(DOCX);
    expect(type(office('xlsx'), 'zip')).toBe(XLSX);
    expect(type(office('pptx'), 'zip')).toBe(PPTX);
  });

  it('reads stored (uncompressed) entries too', () => {
    const stored = zip(
      {
        '[Content_Types].xml': `<Types><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
      },
      false,
    );
    expect(type(stored, 'zip')).toBe(DOCX);
  });

  it('[A-8] refuses macro files, plain zips and broken ones', () => {
    expect(type(office('docm'), 'zip')).toBeNull();
    expect(
      type(office('docx', { 'word/vbaProject.bin': 'x', '[x].xml': 'vbaProject' }), 'zip'),
    ).toBe(DOCX); // a part's name alone means nothing; only content types count
    const withVba = zip({
      '[Content_Types].xml': `<Types><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/></Types>`,
    });
    expect(type(withVba, 'zip')).toBeNull();
    expect(type(zip({ 'readme.txt': 'hello' }), 'zip')).toBeNull();
    expect(type(Buffer.from('PK\x03\x04 broken'), 'zip')).toBeNull();
  });
});

describe('documentInspector.unpackedCheck (PP1.14-S03, D-596)', () => {
  const check = documentInspector.unpackedCheck;
  /** The central directory's first entry header in a zip from the helper. */
  const centralAt = (buffer: Buffer) => buffer.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));

  it('accepts an ordinary Office file', async () => {
    expect(await check(office('docx'))).toBe('ok');
    expect(await check(office('xlsx', { 'xl/sheet1.xml': '<row/>'.repeat(10_000) }))).toBe('ok');
  });

  it('measures the real unpacked size: a small zip bomb is too large', async () => {
    const bomb = office('docx', { 'word/bomb.xml': '0'.repeat(DOCUMENT_UNPACKED_BYTES_MAX + 1) });
    expect(bomb.length).toBeLessThan(200_000); // tiny on disk
    expect(await check(bomb)).toBe('too_large');
  });

  it('counts the real size, not the size the zip declares', async () => {
    const bomb = office('docx', { 'word/bomb.xml': '0'.repeat(DOCUMENT_UNPACKED_BYTES_MAX + 1) });
    // Forge every declared unpacked size to 1 byte.
    let at = centralAt(bomb);
    while (at >= 0) {
      bomb.writeUInt32LE(1, at + 24);
      at = bomb.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), at + 4);
    }
    expect(await check(bomb)).toBe('too_large');
  });

  it('adds up entries: many medium ones past the limit are too large', async () => {
    const piece = '1'.repeat(11 * 1024 * 1024);
    const entries = Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`part${n}.xml`, piece]));
    expect(await check(office('pptx', entries))).toBe('too_large');
  });

  it('refuses more than 1,000 entries', async () => {
    const many = Object.fromEntries(
      Array.from({ length: DOCUMENT_ENTRIES_MAX }, (_, n) => [`p${n}.xml`, 'x']),
    );
    expect(await check(office('docx', many))).toBe('refused'); // 1,002 with the two of office()
  });

  it('refuses encrypted entries, broken compression and Zip64 markers', async () => {
    const encrypted = office('docx');
    encrypted.writeUInt16LE(1, centralAt(encrypted) + 8);
    expect(await check(encrypted)).toBe('refused');

    const broken = office('docx', { 'word/x.xml': 'hello world, hello world' });
    const local = broken.indexOf(Buffer.from('word/x.xml')) + 'word/x.xml'.length;
    broken.fill(0xff, local, local + 4);
    expect(await check(broken)).toBe('refused');

    const zip64 = office('docx');
    zip64.writeUInt16LE(0xffff, zip64.length - 22 + 10);
    expect(await check(zip64)).toBe('refused');
  });
});

describe('sharpMediaProcessor', () => {
  it('fits inside 1600 px, keeps the shape, outputs WebP without EXIF (PRIV-01)', async () => {
    const panorama = await sharp({
      create: { width: 4000, height: 1000, channels: 3, background: { r: 0, g: 128, b: 0 } },
    })
      .jpeg()
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '9/1 1/1 0/1' } })
      .toBuffer();
    const out = await sharpMediaProcessor.processImage(panorama);
    expect(out).toMatchObject({ width: 1600, height: 400 });
    const meta = await sharp(out.body).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 1600, height: 400 });
    expect(meta.exif).toBeUndefined();
  });

  it('never enlarges, and refuses what it cannot decode', async () => {
    const small = await sharp({
      create: { width: 300, height: 200, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .png()
      .toBuffer();
    expect(await sharpMediaProcessor.processImage(small)).toMatchObject({
      width: 300,
      height: 200,
    });
    await expect(sharpMediaProcessor.processImage(Buffer.from('nope'))).rejects.toMatchObject({
      code: 'UNSUPPORTED_TYPE',
    });
  });
});
