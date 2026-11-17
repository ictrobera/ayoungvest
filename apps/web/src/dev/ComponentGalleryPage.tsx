import { useTranslation } from 'react-i18next';

import { EthiopicSection } from './sections/EthiopicSection';
import { IllustrationsSection } from './sections/IllustrationsSection';
import { NavigationSection } from './sections/NavigationSection';
import { PickersSection } from './sections/PickersSection';
import { PostsSection } from './sections/PostsSection';
import { PrimitivesSection } from './sections/PrimitivesSection';
import { StatesSection } from './sections/StatesSection';

import { ThemeToggle } from '@/app/nav/ThemeToggle';
import { PageMeta } from '@/shared/components/PageMeta';
import { chooseLanguage } from '@/shared/i18n';
import { Button } from '@/shared/ui/button';

// The component gallery (PM0.3-S11, D-209): every shared primitive, state component and navigation
// piece on one page, with theme and `en`/`en-XA` switches. Dev and test builds only: the route is
// registered behind a build-time MODE check, and the marker below fails the production bundle scan
// (tools/ci/check-web-prod-bundle.mjs) if this code ever ships. Labels are dev tooling (no i18n).
// Foundations (tokens, type scale) arrive with the M0.4 palette and typography (S44–S46).
// The header isn't sticky: the Command example scrolls the page on load (cmdk scrolls its selected item
// into view), and a sticky header would then cover examples (axe target-size, PM0.4-S46).
const DEV_ONLY_MARKER = '__AV_DEV_ONLY__';

const SECTIONS = [
  ['primitives', 'Primitives'],
  ['states', 'States'],
  ['navigation', 'Navigation'],
  ['ethiopic', 'Ethiopic'],
  ['illustrations', 'Illustrations'],
  ['pickers', 'Profile pickers'],
  ['posts', 'Posts'],
] as const;

export function ComponentGalleryPage() {
  const { i18n } = useTranslation();
  return (
    <div data-dev-only={DEV_ONLY_MARKER} className="min-h-dvh bg-background text-foreground">
      <PageMeta title="Component gallery" />
      <header className="flex flex-wrap items-center gap-2 border-b bg-background px-4 py-2">
        <h1 className="mr-auto text-lg font-semibold">Component gallery</h1>
        <nav aria-label="Sections" className="flex flex-wrap gap-1">
          {SECTIONS.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="flex min-h-11 items-center rounded-md px-3 text-sm hover:bg-accent"
            >
              {label}
            </a>
          ))}
        </nav>
        {['en', 'en-XA'].map((code) => (
          <Button
            key={code}
            variant={i18n.language === code ? 'default' : 'outline'}
            aria-pressed={i18n.language === code}
            onClick={() => void chooseLanguage(code)}
          >
            {code}
          </Button>
        ))}
        <ThemeToggle />
      </header>
      <main id="main" tabIndex={-1} className="mx-auto max-w-5xl space-y-12 px-4 py-6">
        <PrimitivesSection />
        <StatesSection />
        <NavigationSection />
        <EthiopicSection />
        <IllustrationsSection />
        <PickersSection />
        <PostsSection />
      </main>
    </div>
  );
}
