import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { SharpImageProcessor } from './sharp-image.processor.js';

// Avatar processing (PP1.3-S06, PRF-07, PRIV-01). Test images are made here with sharp.
const processor = new SharpImageProcessor();
const MAX = 300 * 1024;

/** 1200×800, left half red and right half blue, marked "rotate 90° clockwise" with a GPS tag. */
async function rotatedJpegWithGps(): Promise<Buffer> {
  const left = await sharp({
    create: { width: 600, height: 800, channels: 3, background: { r: 255, g: 0, b: 0 } },
  })
    .png()
    .toBuffer();
  return sharp({
    create: { width: 1200, height: 800, channels: 3, background: { r: 0, g: 0, b: 255 } },
  })
    .composite([{ input: left, left: 0, top: 0 }])
    .jpeg()
    .withMetadata({ orientation: 6 })
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '9/1 1/1 0/1' } })
    .toBuffer();
}

async function pixel(image: Buffer, x: number, y: number) {
  const { data, info } = await sharp(image).raw().toBuffer({ resolveWithObject: true });
  const at = (y * info.width + x) * info.channels;
  return { r: data[at]!, g: data[at + 1]!, b: data[at + 2]! };
}

describe('SharpImageProcessor.processAvatar', () => {
  it('outputs a 512×512 WebP of at most 300 KB with no metadata (PRIV-01)', async () => {
    const input = await rotatedJpegWithGps();
    expect((await sharp(input).metadata()).exif).toBeDefined(); // the input does carry EXIF
    const out = await processor.processAvatar(input, MAX);
    const meta = await sharp(out).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 512, height: 512 });
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
    expect(out.length).toBeLessThanOrEqual(MAX);
  });

  it('applies the EXIF orientation before cropping', async () => {
    const out = await processor.processAvatar(await rotatedJpegWithGps(), MAX);
    // Rotated 90° clockwise, the left (red) half is now on top and the blue half below.
    const top = await pixel(out, 256, 40);
    const bottom = await pixel(out, 256, 470);
    expect(top.r).toBeGreaterThan(200);
    expect(top.b).toBeLessThan(60);
    expect(bottom.b).toBeGreaterThan(200);
    expect(bottom.r).toBeLessThan(60);
  });

  it('makes very wide and tiny images 512×512 too', async () => {
    for (const [width, height] of [
      [3000, 40],
      [1, 1],
    ] as const) {
      const input = await sharp({
        create: { width, height, channels: 3, background: { r: 10, g: 120, b: 60 } },
      })
        .png()
        .toBuffer();
      const meta = await sharp(await processor.processAvatar(input, MAX)).metadata();
      expect([meta.width, meta.height]).toEqual([512, 512]);
    }
  });

  it('refuses bytes that are not a readable image (415)', async () => {
    const fake = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(100, 7)]);
    await expect(processor.processAvatar(fake, MAX)).rejects.toMatchObject({
      code: 'UNSUPPORTED_TYPE',
    });
  });

  it('fails with IMAGE_TOO_COMPLEX instead of storing a bigger file (D-258 A-5)', async () => {
    const noise = await sharp(
      Buffer.from(Array.from({ length: 64 * 64 * 3 }, (_, i) => (i * 97) % 256)),
      {
        raw: { width: 64, height: 64, channels: 3 },
      },
    )
      .png()
      .toBuffer();
    await expect(processor.processAvatar(noise, 200)).rejects.toMatchObject({
      code: 'IMAGE_TOO_COMPLEX',
    });
  });
});
