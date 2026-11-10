import sharp from 'sharp';

import { UnsupportedMediaTypeError } from '../../../shared/domain/errors.js';
import type { ProjectImageProcessor } from '../application/ports.js';

// Project images (PP1.6-S07, PRJ-04, PRIV-01): turned by their EXIF orientation, fitted inside
// 1600 × 1600 without enlarging (the aspect ratio kept), saved as WebP at quality 80. sharp writes
// no metadata unless asked, so EXIF and GPS data are dropped. Very large inputs are refused.

const MAX_SIDE = 1600;
/** Decompression-bomb guard: about 40 megapixels. */
const MAX_INPUT_PIXELS = 40_000_000;

export const sharpMediaProcessor: ProjectImageProcessor = {
  async processImage(input) {
    try {
      const { data, info } = await sharp(input, {
        animated: false,
        limitInputPixels: MAX_INPUT_PIXELS,
      })
        .rotate()
        .resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer({ resolveWithObject: true });
      return { body: data, width: info.width, height: info.height };
    } catch {
      throw new UnsupportedMediaTypeError(); // not decodable, or too many pixels
    }
  },
};
