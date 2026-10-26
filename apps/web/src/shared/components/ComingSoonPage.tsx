import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { PageMeta } from './PageMeta';

import { buttonVariants } from '@/shared/ui/button';

/**
 * The shared placeholder for every route a later phase implements (PM0.3-S06, D-199): the page's
 * name, "This part of AyoungVest is coming soon." (never dates) and a link home.
 */
export function ComingSoonPage({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation();
  const title = t(titleKey);
  return (
    <section className="mx-auto max-w-xl py-12 text-center">
      <PageMeta title={title} />
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-2 text-muted-foreground">{t('common:comingSoon.text')}</p>
      <Link to="/" className={buttonVariants({ variant: 'outline', className: 'mt-6 h-11' })}>
        {t('common:actions.goHome')}
      </Link>
    </section>
  );
}
