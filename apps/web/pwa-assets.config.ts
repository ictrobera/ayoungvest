import {
  createResizeOptions,
  defineConfig,
  minimal2023Preset,
} from '@vite-pwa/assets-generator/config';

// Placeholder PWA icons from public/pwa-icon.svg (PM0.3-S09, D-205); `npm run pwa-icons`. The
// maskable and Apple icons are padded with the navy token instead of white, so the masked shape
// stays one colour. Replaced with the M0.4 logo (PM0.4-S08) and palette (S44).
const navy = '#13294b';

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: {
      ...minimal2023Preset.maskable,
      resizeOptions: createResizeOptions(false, { background: navy }),
    },
    apple: {
      ...minimal2023Preset.apple,
      resizeOptions: createResizeOptions(false, { background: navy }),
    },
  },
  images: ['public/pwa-icon.svg'],
});
