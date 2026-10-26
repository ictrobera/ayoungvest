import {
  createResizeOptions,
  defineConfig,
  minimal2023Preset,
} from '@vite-pwa/assets-generator/config';

// Placeholder PWA icons from public/pwa-icon.svg (PM0.3-S09, D-205); `npm run pwa-icons`. The
// maskable and Apple icons are padded with the primary green instead of white, so the masked shape
// stays one colour. Green from the M0.4 palette (S44, D-219); the logo replaces it in PM0.4-S08.
const green = '#17643f';

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: {
      ...minimal2023Preset.maskable,
      resizeOptions: createResizeOptions(false, { background: green }),
    },
    apple: {
      ...minimal2023Preset.apple,
      resizeOptions: createResizeOptions(false, { background: green }),
    },
  },
  images: ['public/pwa-icon.svg'],
});
