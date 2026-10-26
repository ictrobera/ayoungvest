import { useTranslation } from 'react-i18next';

import { PageMeta } from '@/shared/components/PageMeta';

// The interim landing (PM0.3-S10, D-207): only approved text, the wordmark and the default
// description (D-199). No links until P1.1. PM0.4-S52 replaces it with the designed landing.
export function LandingPage() {
  const { t } = useTranslation();
  return (
    <section className="mx-auto flex min-h-[60dvh] max-w-2xl flex-col items-center justify-center py-12 text-center">
      <PageMeta />
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">{t('common:appName')}</h1>
      <p className="mt-4 text-lg text-muted-foreground sm:text-xl">
        {t('common:meta.description')}
      </p>
    </section>
  );
}
