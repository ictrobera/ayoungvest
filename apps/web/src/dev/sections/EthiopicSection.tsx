import { useTranslation } from 'react-i18next';

import { Example, GallerySection } from './GallerySection';

// Ethiopic script in body and heading styles (UI-06), using only text already in the repo (D-209):
// the Amharic endonym (`vocab:language.am`, needs human review) and the font test's sample phrase.
// No new Ge'ez text. Dev-only gallery (PM0.3-S11).
const SAMPLE = 'ሰላም ዓለም'; // "hello world" in Amharic, from e2e/theme-and-fonts.spec.ts

/** Ethiopic text samples in Noto Sans Ethiopic (dev only, PM0.3-S11). */
export function EthiopicSection() {
  const { t } = useTranslation();
  return (
    <GallerySection id="ethiopic" title="Ethiopic">
      <Example title="Heading and body">
        <div lang="am" className="space-y-2">
          <p className="text-3xl font-semibold">{t('vocab:language.am')}</p>
          <p className="text-base">{SAMPLE}</p>
          <p className="text-sm text-muted-foreground">{SAMPLE}</p>
        </div>
      </Example>
    </GallerySection>
  );
}
