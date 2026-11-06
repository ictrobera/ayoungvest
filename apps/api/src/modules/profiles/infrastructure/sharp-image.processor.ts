import sharp from 'sharp';

import { UnsupportedMediaTypeError, ValidationError } from '../../../shared/application/errors.js';
import type { ImageProcessor } from '../application/ports.js';

// Avatar processing with sharp (PP1.3-S06, PRF-07, PRIV-01, D-258): rotate by EXIF orientation,
// centre-crop to a square, 512×512 WebP, quality lowered 80 → 40 until it fits. sharp writes no
// metadata unless asked (withMetadata is never used), so EXIF, GPS and ICC data are dropped.
// Animated images use their first frame. Very large inputs are refused before decoding.

const SIZE = 512;
const QUALITIES = [80, 70, 60, 50, 40];
/** Decompression-bomb guard: about 40 megapixels. */
const MAX_INPUT_PIXELS = 40_000_000;

export class SharpImageProcessor implements ImageProcessor {
  async processAvatar(input: Buffer, maxBytes: number): Promise<Buffer> {
    let square: Buffer;
    try {
      square = await sharp(input, { animated: false, limitInputPixels: MAX_INPUT_PIXELS })
        .rotate()
        .resize(SIZE, SIZE, { fit: 'cover', position: 'centre' })
        .toBuffer();
    } catch {
      throw new UnsupportedMediaTypeError(); // not decodable, or too many pixels
    }
    for (const quality of QUALITIES) {
      const out = await sharp(square).webp({ quality }).toBuffer();
      if (out.length <= maxBytes) return out;
    }
    throw new ValidationError({ file: ['IMAGE_TOO_COMPLEX'] }, 'IMAGE_TOO_COMPLEX');
  }
}
