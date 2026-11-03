import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { PageMeta } from './PageMeta';

import { buttonVariants } from '@/shared/ui/button';

/**
 * Unknown paths, legal pages before legal review, and admin pages for non-admins (PM0.3-S06, A-7).
 */
export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <section className="mx-auto max-w-xl py-12 text-center">
      <PageMeta title={t('common:notFound.title')} />
      <h1 className="text-2xl font-semibold">{t('common:notFound.title')}</h1>
      <p className="mt-2 text-muted-foreground">{t('common:notFound.text')}</p>
      <Link to="/" className={buttonVariants({ variant: 'outline', className: 'mt-6 h-11' })}>
        {t('common:actions.goHome')}
      </Link>
    </section>
  );
}
