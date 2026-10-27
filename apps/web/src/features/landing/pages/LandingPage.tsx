import { NetworkIcon, RocketIcon, WrenchIcon, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ConnectedNodes, SeedToTree, SketchToPrototype } from '../illustrations/Illustrations';

import { visibleNavItems } from '@/app/nav/nav-items';
import { PageMeta } from '@/shared/components/PageMeta';
import { buttonVariants } from '@/shared/ui/button';

// The landing page (PM0.4-S52, D-226, D-227): approved text only, Logo A illustrations (S51) and
// icons (S50). Nothing here is a link except "Start building", which leads to sign-up and is
// shown only once sign-up is live (nav config, D-217); until then a status line says the platform
// is getting ready to open. No claims, numbers or investment wording.

const CARDS: { key: string; icon: LucideIcon }[] = [
  { key: 'venture', icon: RocketIcon },
  { key: 'invention', icon: WrenchIcon },
  { key: 'team', icon: NetworkIcon },
];
const STAGES = ['problem', 'idea', 'build', 'grow'] as const;
const STARTS = ['problem', 'question', 'idea', 'skill'] as const;

/** The public landing page for visitors (members are sent to Home by VisitorOnly). */
export function LandingPage() {
  const { t } = useTranslation();
  const [startBuilding] = visibleNavItems('landing');
  return (
    <div className="mx-auto max-w-5xl space-y-16 py-8 sm:py-12">
      <PageMeta />

      <section className="grid items-center gap-8 md:grid-cols-[3fr_2fr]">
        <div className="text-center md:text-left">
          <h1 className="text-3xl font-semibold tracking-tight text-balance md:text-5xl">
            {t('common:landing.hero.title')}
          </h1>
          <p className="mt-4 text-lg font-semibold text-primary md:text-xl">
            {t('common:landing.hero.tagline')}
          </p>
          <p className="mt-3 text-base text-muted-foreground md:text-lg">
            {t('common:meta.description')}
          </p>
          {startBuilding ? (
            <div className="mt-6">
              <Link to={startBuilding.path} className={buttonVariants({ size: 'lg' })}>
                {t(startBuilding.labelKey)}
              </Link>
              <p className="mt-2 text-sm text-muted-foreground">
                {t('common:landing.startBuildingHint')}
              </p>
            </div>
          ) : (
            <p className="mt-6 text-sm font-medium text-muted-foreground">
              {t('common:landing.status')}
            </p>
          )}
        </div>
        <SeedToTree className="mx-auto h-auto w-full max-w-sm" />
      </section>

      <section aria-labelledby="landing-build">
        <h2 id="landing-build" className="text-2xl font-semibold">
          {t('common:landing.build.title')}
        </h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-3">
          {CARDS.map(({ key, icon: Icon }) => (
            <li key={key} className="rounded-lg border bg-card p-5">
              <Icon className="size-6 text-primary" aria-hidden />
              <h3 className="mt-3 text-lg font-semibold">
                {t(`common:landing.build.${key}.title`)}
              </h3>
              <p className="mt-1 text-muted-foreground">{t(`common:landing.build.${key}.text`)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="landing-journey" className="grid items-center gap-8 md:grid-cols-2">
        <div>
          <h2 id="landing-journey" className="text-2xl font-semibold">
            {t('common:landing.journey.title')}
          </h2>
          <ol className="mt-6 space-y-4">
            {STAGES.map((stage, index) => (
              <li key={stage} className="flex gap-4">
                <span
                  className="flex size-8 shrink-0 items-center justify-center rounded-full border border-primary text-sm font-semibold text-primary"
                  aria-hidden
                >
                  {index + 1}
                </span>
                <div>
                  <h3 className="font-semibold">{t(`common:landing.journey.${stage}.title`)}</h3>
                  <p className="text-muted-foreground">
                    {t(`common:landing.journey.${stage}.text`)}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <SketchToPrototype className="mx-auto h-auto w-full max-w-sm" />
      </section>

      <section aria-labelledby="landing-start" className="grid items-center gap-8 md:grid-cols-2">
        <div>
          <h2 id="landing-start" className="text-2xl font-semibold">
            {t('common:landing.start.title')}
          </h2>
          <p className="mt-3 text-muted-foreground">{t('common:landing.start.intro')}</p>
          <ul className="mt-4 space-y-2">
            {STARTS.map((item) => (
              <li key={item} className="flex items-center gap-3">
                <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden />
                {t(`common:landing.start.${item}`)}
              </li>
            ))}
          </ul>
        </div>
        {/* After the text on phones; on the left from 768 px. */}
        <ConnectedNodes className="mx-auto h-auto w-full max-w-sm md:order-first" />
      </section>
    </div>
  );
}
