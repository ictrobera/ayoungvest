import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { office, pdf, zip } from '../../../../test/helpers/office.js';
import { DOCUMENT_TYPES } from '../domain/project-media-rules.js';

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
