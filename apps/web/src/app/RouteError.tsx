import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/ui/button';

// Minimal route error (PM0.3-S06), e.g. the lazy admin chunk failing to load while offline. S08's
// ErrorState replaces it.
export function RouteError() {
  const { t } = useTranslation();
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-12 text-center">
      <h1 className="text-2xl font-semibold">{t('common:routeError.title')}</h1>
      <Button variant="outline" className="mt-6 h-11" onClick={() => window.location.reload()}>
        {t('common:actions.retry')}
      </Button>
    </main>
  );
}
